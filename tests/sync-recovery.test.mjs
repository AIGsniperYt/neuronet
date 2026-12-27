import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "sync-recovery-tests"
};
globalThis.document = {
  dispatchEvent() {}
};

const db = await import("../src/db.js");
const DB_VERSION = db.DB_VERSION;

async function openTestDatabase() {
  await db.initDB();
  return "neuronet-" + window.APP_VERSION;
}

async function waitForRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function updateOutboxRecord(databaseName, recordId, patch) {
  const connection = await waitForRequest(indexedDB.open(databaseName, DB_VERSION));
  try {
    await new Promise((resolve, reject) => {
      const tx = connection.transaction("syncOutbox", "readwrite");
      const store = tx.objectStore("syncOutbox");
      const key = "nodes\u001f" + recordId;
      const request = store.get(key);
      request.onsuccess = () => {
        assert.ok(request.result, "expected a pending operation for " + recordId);
        store.put({ ...request.result, ...patch });
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    connection.close();
  }
}

async function injectLegacyLocalNode(databaseName, record) {
  const connection = await waitForRequest(indexedDB.open(databaseName, DB_VERSION));
  try {
    await new Promise((resolve, reject) => {
      const tx = connection.transaction("nodes", "readwrite");
      tx.objectStore("nodes").put(record);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    connection.close();
  }
}

async function syncNode(id, text, options = {}) {
  return db.addNode({
    id,
    type: "definition",
    text,
    subject: "Biology",
    ...options
  });
}

test("incomplete cloud acknowledgements never clear the durable outbox", async () => {
  const previousVersion = window.APP_VERSION;
  window.APP_VERSION = "sync-incomplete-ack-tests";
  try {
    await openTestDatabase();
    const record = await syncNode("incomplete-cloud-ack", "Must remain queued");
    const pending = (await db.getSyncOutbox(100))
      .find((operation) => operation.recordId === record.id);
    assert.ok(pending);

    await assert.rejects(
      db.acknowledgeSyncOperation(pending, { version: 1, revision: null }),
      /incomplete acknowledgement/i
    );

    const remaining = await db.getSyncOutbox(100);
    assert.ok(remaining.some((operation) =>
      operation.recordId === record.id && operation.operationId === pending.operationId
    ));
    const queue = await db.getSyncQueueView();
    assert.equal(queue.recentlySynced.some((entry) => entry.recordId === record.id), false);
  } finally {
    window.APP_VERSION = previousVersion;
    await db.initDB();
  }
});

test("Cloud Sync queue view separates pending changes from acknowledged records", async () => {
  const previousVersion = window.APP_VERSION;
  window.APP_VERSION = "sync-queue-view-tests";
  try {
    await openTestDatabase();
    const record = await syncNode("cloud-queue-view", "Pending cloud change");
    let view = await db.getSyncQueueView();

    assert.equal(view.pendingCount, 1);
    assert.equal(view.readyCount, 1);
    assert.equal(view.pending[0].recordId, record.id);
    assert.equal(view.pending[0].status, "pending");
    assert.equal(view.acknowledgedCount, 0);

    await db.acknowledgeSyncOperation(view.pending[0], { version: 1, revision: 7 });
    view = await db.getSyncQueueView();

    assert.equal(view.pendingCount, 0);
    assert.equal(view.readyCount, 0);
    assert.equal(view.acknowledgedCount, 1);
    assert.equal(view.recentlySynced[0].recordId, record.id);
    assert.equal(view.recentlySynced[0].operationType, "upsert");
    assert.equal(view.recentlySynced[0].serverRevision, 7);
  } finally {
    window.APP_VERSION = previousVersion;
  }
});

test("IndexedDB snapshot recovery stages safely, preserves local changes and rejects stale pages", async () => {
  const databaseName = await openTestDatabase();
  const compactedAt = Date.now();
  await db.setSyncState("cloudBaselineRevision", 5);

  // A row acknowledged by the cloud should be removed if it is absent from a
  // later complete snapshot (the server has compacted its deletion marker).
  await syncNode("synced-and-removed", "Old local row");
  let queued = await db.getSyncOutbox(100);
  await db.acknowledgeSyncOperation(
    queued.find((operation) => operation.recordId === "synced-and-removed"),
    { version: 1, revision: 1 }
  );

  // A locally modified row whose remote version differs must become a
  // conflict, not be overwritten by snapshot recovery.
  await syncNode("edit-conflict", "Initial");
  queued = await db.getSyncOutbox(100);
  await db.acknowledgeSyncOperation(
    queued.find((operation) => operation.recordId === "edit-conflict"),
    { version: 1, revision: 2 }
  );
  await syncNode("edit-conflict", "Local edit");

  // An identical pending create should adopt its cloud version and clear its
  // outbox entry because no conflicting content exists.
  const identical = await syncNode("identical-pending", "Same content");

  // This represents a pre-outbox local row from an older NeuroNet release.
  await injectLegacyLocalNode(databaseName, {
    id: "legacy-untracked",
    type: "definition",
    text: "Legacy local record",
    subject: "Biology"
  });

  // Offline edits and deletes should remain pending (not become conflicts)
  // when the cloud record is still at the exact version this device knows.
  await syncNode("offline-edit", "Cloud base");
  queued = await db.getSyncOutbox(100);
  await db.acknowledgeSyncOperation(
    queued.find((operation) => operation.recordId === "offline-edit"),
    { version: 3, revision: 3 }
  );
  await syncNode("offline-edit", "Local offline edit");

  await syncNode("offline-delete", "Delete this offline");
  queued = await db.getSyncOutbox(100);
  await db.acknowledgeSyncOperation(
    queued.find((operation) => operation.recordId === "offline-delete"),
    { version: 2, revision: 4 }
  );
  await db.deleteNode("offline-delete");

  // A new local create remains safe to upload after snapshot recovery.
  await syncNode("new-local-create", "Keep this local record");

  // This old unacknowledged create could otherwise resurrect a compacted
  // deletion, so simulate an outbox row that predates the retained baseline.
  await syncNode("old-ambiguous-create", "Do not silently resurrect");
  await updateOutboxRecord(databaseName, "old-ambiguous-create", {
    queuedAt: compactedAt - 5000,
    firstQueuedAt: compactedAt - 5000,
    baseBaselineRevision: 0
  });

  const remoteRecords = [
    {
      collection: "nodes",
      recordId: "edit-conflict",
      payload: { id: "edit-conflict", type: "definition", text: "Remote edit", subject: "Biology" },
      version: 2,
      revision: 12,
      updatedAt: Date.now()
    },
    {
      collection: "nodes",
      recordId: "identical-pending",
      payload: identical,
      version: 4,
      revision: 11,
      updatedAt: Date.now()
    },
    {
      collection: "nodes",
      recordId: "remote-only",
      payload: { id: "remote-only", type: "definition", text: "From the cloud", subject: "Biology" },
      version: 3,
      revision: 9,
      updatedAt: Date.now()
    },
    {
      collection: "nodes",
      recordId: "offline-edit",
      payload: { id: "offline-edit", type: "definition", text: "Cloud base", subject: "Biology" },
      version: 3,
      revision: 3,
      updatedAt: Date.now()
    },
    {
      collection: "nodes",
      recordId: "offline-delete",
      payload: { id: "offline-delete", type: "definition", text: "Delete this offline", subject: "Biology" },
      version: 2,
      revision: 4,
      updatedAt: Date.now()
    }
  ];

  // An interrupted download must not alter live records or the pull cursor.
  await db.beginSyncSnapshot("snapshot-incomplete-0001", 10);
  await db.stageSyncSnapshotPage("snapshot-incomplete-0001", remoteRecords.slice(0, 1));
  assert.equal(
    (await db.getAllNodes()).some((record) => record.id === "remote-only"),
    false
  );
  assert.equal(await db.getSyncCursor(), 0);

  // A replacement session invalidates the old staging area and its token.
  await db.beginSyncSnapshot("snapshot-complete-0002", 10);
  await assert.rejects(
    db.stageSyncSnapshotPage("snapshot-incomplete-0001", remoteRecords),
    /aborted|inactive recovery session/i
  );

  // Staging remains separate from live records until all pages are present.
  await db.stageSyncSnapshotPage("snapshot-complete-0002", remoteRecords);
  assert.equal(
    (await db.getAllNodes()).some((record) => record.id === "remote-only"),
    false
  );

  const summary = await db.completeSyncSnapshot(
    "snapshot-complete-0002",
    10,
    compactedAt,
    5
  );

  assert.equal(summary.revision, 10);
  assert.equal(summary.recordCount, 5);
  assert.equal(summary.removed, 1);
  assert.equal(summary.queuedOrphans, 1);
  assert.equal(summary.conflicts, 2);

  const localNodes = await db.getAllNodes();
  const byId = new Map(localNodes.map((record) => [record.id, record]));
  assert.equal(byId.has("synced-and-removed"), false);
  assert.equal(byId.get("edit-conflict").text, "Local edit");
  assert.equal(byId.get("offline-edit").text, "Local offline edit");
  assert.equal(byId.has("offline-delete"), false);
  assert.equal(byId.get("identical-pending").text, "Same content");
  assert.equal(byId.get("remote-only").text, "From the cloud");
  assert.equal(byId.get("new-local-create").text, "Keep this local record");
  assert.equal(byId.get("old-ambiguous-create").text, "Do not silently resurrect");
  assert.equal(byId.has("legacy-untracked"), true);

  const outbox = await db.getSyncOutbox(100);
  const outboxIds = new Set(outbox.map((operation) => operation.recordId));
  assert.equal(outboxIds.has("identical-pending"), false);
  assert.equal(outboxIds.has("new-local-create"), true);
  assert.equal(outboxIds.has("offline-edit"), true);
  assert.equal(outboxIds.has("offline-delete"), true);
  assert.equal(outbox.find((operation) => operation.recordId === "offline-delete")?.type, "delete");
  assert.equal(outboxIds.has("legacy-untracked"), true);

  const conflicts = await db.getSyncConflicts();
  const conflictIds = new Set(conflicts.map((conflict) => conflict.recordId));
  assert.equal(conflictIds.has("edit-conflict"), true);
  assert.equal(conflictIds.has("offline-edit"), false);
  assert.equal(conflictIds.has("offline-delete"), false);
  assert.equal(conflictIds.has("old-ambiguous-create"), true);

  // Both user choices are durable: keep-local requeues against the latest
  // remote version; use-cloud replaces the local record and drops its outbox.
  await db.resolveSyncConflict("nodes", "edit-conflict", "local");
  let resolvedOutbox = await db.getSyncOutbox(100);
  const localChoice = resolvedOutbox.find((operation) => operation.recordId === "edit-conflict");
  assert.ok(localChoice);
  assert.equal(!!localChoice.blocked, false);
  assert.equal(localChoice.type, "upsert");
  assert.equal(localChoice.baseVersion, 2);
  assert.equal(localChoice.baseBaselineRevision, 5);
  assert.equal(
    (await db.getAllNodes()).find((record) => record.id === "edit-conflict").text,
    "Local edit"
  );

  await db.resolveSyncConflict("nodes", "old-ambiguous-create", "remote");
  resolvedOutbox = await db.getSyncOutbox(100);
  assert.equal(resolvedOutbox.some((operation) => operation.recordId === "old-ambiguous-create"), false);
  assert.equal((await db.getAllNodes()).some((record) => record.id === "old-ambiguous-create"), false);
  const remainingConflicts = await db.getSyncConflicts();
  assert.equal(remainingConflicts.length, 0);

  assert.equal(await db.getSyncCursor(), 10);
  assert.equal(await db.getSyncState("activeSnapshot"), null);

  // Replaying a change older than a version already present in the snapshot
  // must not roll that record back, even though the cursor advances.
  await db.applyRemoteSyncChanges([{
    revision: 11,
    collection: "nodes",
    recordId: "remote-only",
    version: 2,
    operationId: "older-remote-operation",
    type: "upsert",
    payload: { id: "remote-only", type: "definition", text: "Older state", subject: "Biology" }
  }], 11);
  assert.equal(
    (await db.getAllNodes()).find((record) => record.id === "remote-only").text,
    "From the cloud"
  );
  assert.equal(await db.getSyncCursor(), 11);

  // A genuinely newer server revision is applied normally.
  await db.applyRemoteSyncChanges([{
    revision: 12,
    collection: "nodes",
    recordId: "remote-only",
    version: 5,
    operationId: "newer-remote-operation",
    type: "upsert",
    payload: { id: "remote-only", type: "definition", text: "Latest state", subject: "Biology" }
  }], 12);
  assert.equal(
    (await db.getAllNodes()).find((record) => record.id === "remote-only").text,
    "Latest state"
  );
  assert.equal(await db.getSyncCursor(), 12);
});

test("IndexedDB sync lease serialises tabs and expires safely", async () => {
  await openTestDatabase();
  assert.equal(await db.acquireSyncLock("tab-one"), true);
  assert.equal(await db.acquireSyncLock("tab-two"), false);
  assert.equal(await db.renewSyncLock("tab-one"), true);
  assert.equal(await db.releaseSyncLock("tab-one"), true);
  assert.equal(await db.acquireSyncLock("tab-two"), true);
  assert.equal(await db.releaseSyncLock("tab-one"), false);
  assert.equal(await db.releaseSyncLock("tab-two"), true);
});

test("a refreshed tab can reclaim an unexpired lease left by a terminated tab", async () => {
  await openTestDatabase();
  assert.equal(await db.acquireSyncLock("terminated-page"), true);
  assert.equal(await db.acquireSyncLock("refreshed-page"), false);

  // The Web Lock held by the refreshed page proves the old page no longer
  // owns the browser's sync slot, so it may reclaim the persisted lease now.
  assert.equal(await db.acquireSyncLock("refreshed-page", { reclaim: true }), true);
  assert.equal(await db.renewSyncLock("terminated-page"), false);
  assert.equal(await db.releaseSyncLock("terminated-page"), false);
  assert.equal(await db.renewSyncLock("refreshed-page"), true);
  assert.equal(await db.releaseSyncLock("refreshed-page"), true);

  // A suspended tab can renew its own expired lease if no other tab has
  // claimed it in the meantime.
  await db.setSyncState("syncLock", {
    owner: "suspended-but-still-active",
    expiresAt: Date.now() - 1
  });
  assert.equal(await db.renewSyncLock("suspended-but-still-active"), true);
  assert.equal(await db.releaseSyncLock("suspended-but-still-active"), true);
});


test("replacement snapshot clears only captured queue entries atomically and preserves newer local edits", async () => {
  const previousVersion = window.APP_VERSION;
  window.APP_VERSION = "sync-replacement-queue-tests";
  try {
    await openTestDatabase();
    await db.setSyncState("cloudBaselineRevision", 7);
    const original = await syncNode("replacement-edit", "Captured local edit");
    const originalOutbox = (await db.getSyncOutbox(100))
      .find((operation) => operation.recordId === original.id);
    await db.saveSyncConflict({
      collection: "nodes",
      recordId: original.id,
      localOperation: originalOutbox,
      remoteChange: {
        type: "upsert",
        payload: { id: original.id, type: "definition", text: "Cloud edit", subject: "Biology" },
        version: 2,
        revision: 8,
        currentBaselineRevision: 7
      }
    });

    const bundle = await db.getLocalSyncReplacementBundle();
    assert.equal(bundle.records.nodes.length, 1);
    assert.equal(bundle.queueToken.outbox.length, 1);
    assert.equal(bundle.queueToken.conflicts.length, 1);

    // Simulate an edit made after the recovery action captured its local
    // dataset. Its new operation ID must survive the snapshot activation.
    await syncNode("replacement-edit", "Newer edit made during recovery");
    const createdAfterCapture = await syncNode("new-during-recovery", "Must upload after replacement");
    await db.beginSyncSnapshot("replacement-snapshot-0001", 12);
    await db.stageSyncSnapshotPage("replacement-snapshot-0001", [{
      collection: "nodes",
      recordId: "replacement-remote",
      payload: { id: "replacement-remote", type: "definition", text: "From cloud", subject: "Biology" },
      version: 1,
      revision: 12,
      updatedAt: Date.now()
    }, {
      collection: "nodes",
      recordId: "replacement-edit",
      // This is the exact pre-capture row Force Push just wrote. The newer
      // local edit should be rebased onto it, not marked as a competing edit.
      payload: bundle.records.nodes[0],
      version: 3,
      revision: 12,
      updatedAt: Date.now()
    }]);

    const summary = await db.completeSyncSnapshot(
      "replacement-snapshot-0001",
      12,
      0,
      9,
      { queueToken: bundle.queueToken, replacementBase: bundle.records }
    );
    assert.equal(summary.recordCount, 2);
    assert.equal((await db.getSyncConflicts()).length, 0);

    const currentOutbox = (await db.getSyncOutbox(100))
      .find((operation) => operation.recordId === "replacement-edit");
    assert.ok(currentOutbox, "the post-capture edit must return to the ready outbox");
    assert.notEqual(currentOutbox.operationId, originalOutbox.operationId);
    assert.equal(!!currentOutbox.blocked, false);
    assert.equal(currentOutbox.baseBaselineRevision, 9);
    assert.equal(currentOutbox.payload.text, "Newer edit made during recovery");
    const newRecordOutbox = (await db.getSyncOutbox(100))
      .find((operation) => operation.recordId === createdAfterCapture.id);
    assert.ok(newRecordOutbox, "a new record created during replacement must remain ready to upload");
    assert.equal(newRecordOutbox.baseBaselineRevision, 9);
    assert.equal((await db.getSyncConflicts()).length, 0);
    assert.equal(
      (await db.getAllNodes()).find((record) => record.id === "replacement-edit").text,
      "Newer edit made during recovery"
    );
    assert.equal(
      (await db.getAllNodes()).find((record) => record.id === createdAfterCapture.id).text,
      "Must upload after replacement"
    );
  } finally {
    window.APP_VERSION = previousVersion;
    await db.initDB();
  }
});

test("cloud restore retries preserve edits made after the first attempt", async () => {
  const previousVersion = window.APP_VERSION;
  window.APP_VERSION = "cloud-restore-retry-preservation-tests";
  try {
    await openTestDatabase();
    await db.setSyncState("cloudBaselineRevision", 4);

    const editedAfterStart = await syncNode(
      "restore-retry-edit",
      "Local version before restore"
    );
    const originalQueueToken = await db.getOrCreateCloudRestoreQueueToken("restore-account");
    const capturedOperation = originalQueueToken.outbox.find(
      (entry) => entry.key === "nodes\u001f" + editedAfterStart.id
    );
    assert.ok(capturedOperation?.operationId);

    // Model edits made after a failed first attempt. The record's outbox
    // operation gets a new ID, while a newly created record gets its own entry.
    await syncNode("restore-retry-edit", "Newer local edit after failed restore");
    const createdAfterStart = await syncNode(
      "restore-retry-new",
      "New local record after failed restore"
    );

    const retryQueueToken = await db.getOrCreateCloudRestoreQueueToken("restore-account");
    assert.deepEqual(retryQueueToken, originalQueueToken);

    await db.beginSyncSnapshot("cloud-restore-retry-snapshot", 12);
    await db.stageSyncSnapshotPage("cloud-restore-retry-snapshot", [{
      collection: "nodes",
      recordId: "cloud-only-record",
      payload: {
        id: "cloud-only-record",
        type: "definition",
        text: "Authoritative cloud version",
        subject: "Biology"
      },
      version: 1,
      revision: 12,
      updatedAt: Date.now()
    }]);

    const summary = await db.completeSyncSnapshot(
      "cloud-restore-retry-snapshot",
      12,
      0,
      4,
      { authoritative: true, queueToken: retryQueueToken }
    );
    assert.equal(summary.recordCount, 1);

    const localRows = await db.getAllNodes();
    assert.equal(
      localRows.find((record) => record.id === editedAfterStart.id)?.text,
      "Newer local edit after failed restore"
    );
    assert.equal(
      localRows.find((record) => record.id === createdAfterStart.id)?.text,
      "New local record after failed restore"
    );
    assert.equal(
      localRows.find((record) => record.id === "cloud-only-record")?.text,
      "Authoritative cloud version"
    );

    const pending = await db.getSyncOutbox(100);
    const editedOperation = pending.find((entry) => entry.recordId === editedAfterStart.id);
    const createdOperation = pending.find((entry) => entry.recordId === createdAfterStart.id);
    assert.ok(editedOperation, "the post-start edit must remain queued");
    assert.notEqual(editedOperation.operationId, capturedOperation.operationId);
    assert.ok(createdOperation, "the post-start record must remain queued");

    await db.clearCloudRestoreQueueToken("restore-account");
    assert.equal(
      await db.getSyncState("cloudRestoreQueueToken:restore-account"),
      null
    );
  } finally {
    window.APP_VERSION = previousVersion;
    await db.initDB();
  }
});


test("failed replacement snapshot commit does not clear captured sync queue entries", async () => {
  const previousVersion = window.APP_VERSION;
  window.APP_VERSION = "sync-replacement-atomicity-tests";
  try {
    await openTestDatabase();
    await db.setSyncState("cloudBaselineRevision", 3);
    const local = await syncNode("replacement-atomicity", "Preserve this local row");
    const pending = (await db.getSyncOutbox(100))
      .find((operation) => operation.recordId === local.id);
    await db.saveSyncConflict({
      collection: "nodes",
      recordId: local.id,
      localOperation: pending,
      remoteChange: {
        type: "delete",
        payload: null,
        version: 0,
        revision: 0,
        currentBaselineRevision: 3
      }
    });
    const bundle = await db.getLocalSyncReplacementBundle();

    await db.beginSyncSnapshot("replacement-snapshot-failure", 9);
    await assert.rejects(
      db.completeSyncSnapshot(
        "replacement-snapshot-failure",
        10,
        0,
        3,
        { queueToken: bundle.queueToken }
      ),
      /no longer the active recovery session/i
    );

    const queue = await db.getSyncQueueView({ pendingLimit: 100 });
    assert.ok(queue.pending.some((entry) =>
      entry.recordId === local.id && entry.operationId === pending.operationId && entry.blocked
    ));
    assert.equal((await db.getSyncConflicts()).length, 1);
    assert.equal(
      (await db.getAllNodes()).find((record) => record.id === local.id).text,
      "Preserve this local row"
    );
  } finally {
    window.APP_VERSION = previousVersion;
    await db.initDB();
  }
});

test("server baseline returned with a push conflict is persisted before keep-local resolution", async () => {
  await openTestDatabase();
  const local = await syncNode("conflict-baseline-token", "Local version");
  const pending = (await db.getSyncOutbox(100))
    .find((operation) => operation.recordId === local.id);
  assert.ok(pending);

  await db.saveSyncConflict({
    collection: "nodes",
    recordId: local.id,
    localOperation: pending,
    remoteChange: {
      type: "upsert",
      payload: { id: local.id, type: "definition", text: "Remote version", subject: "Biology" },
      version: 7,
      revision: 42,
      currentBaselineRevision: 9,
      reason: "operation-predates-compacted-baseline"
    }
  });

  assert.equal(await db.getSyncState("cloudBaselineRevision"), 9);
  await db.resolveSyncConflict("nodes", local.id, "local");
  const resolved = (await db.getSyncOutbox(10)).find((operation) => operation.recordId === local.id);
  assert.ok(resolved);
  assert.equal(resolved.blocked, undefined);
  assert.equal(resolved.baseBaselineRevision, 9);
});

test("exam/error-log collections participate in replacement bundle, remote apply, and conflict resolution", async () => {
  const previousVersion = window.APP_VERSION;
  window.APP_VERSION = "sync-exam-errorlog-recovery-tests";
  try {
    await openTestDatabase();
    await db.setSyncState("cloudBaselineRevision", 3);

    const paper = await db.addExamPaper({ id: "sync-paper-r", examBoard: "AQA" });
    const question = await db.addExamQuestion({ id: "sync-question-r", text: "Q", marks: 2, markScheme: "M", paperId: paper.id });
    const attempt = await db.addExamAttempt({ id: "sync-attempt-r", questionId: question.id, availableMarks: 2, awardedMarks: 1 });
    const err = await db.addErrorLogEntry({ id: "sync-err-r", category: "K", occurredAt: 1000, createdAt: 1000 });

    const bundle = await db.getLocalSyncReplacementBundle();
    assert.ok(Array.isArray(bundle.records.examPapers));
    assert.ok(Array.isArray(bundle.records.examQuestions));
    assert.ok(Array.isArray(bundle.records.examAttempts));
    assert.ok(Array.isArray(bundle.records.errorLogEntries));
    assert.ok(bundle.records.examPapers.some((r) => r.id === paper.id));
    assert.ok(bundle.records.examQuestions.some((r) => r.id === question.id));
    assert.ok(bundle.records.examAttempts.some((r) => r.id === attempt.id));
    assert.ok(bundle.records.errorLogEntries.some((r) => r.id === err.id));

    // Remote apply for a new collection.
    await db.applyRemoteSyncChanges([{
      collection: "errorLogEntries",
      recordId: "sync-err-remote",
      type: "upsert",
      payload: { id: "sync-err-remote", type: "errorLogEntry", category: "M", occurredAt: 2000, createdAt: 2000, updatedAt: 2000 },
      version: 1,
      revision: 4,
      updatedAt: Date.now()
    }]);
    const entries = await db.getAllErrorLogEntries();
    assert.ok(entries.some((row) => row.id === "sync-err-remote"));

    // Conflict resolution works for a new collection.
    const localOp = (await db.getSyncOutbox(100)).find((op) => op.collection === "errorLogEntries" && op.recordId === err.id);
    assert.ok(localOp, "expected pending local error-log op");
    await db.saveSyncConflict({
      collection: "errorLogEntries",
      recordId: err.id,
      localOperation: localOp,
      remoteChange: {
        type: "upsert",
        payload: { ...err, notes: "cloud note" },
        version: 2,
        revision: 4,
        currentBaselineRevision: 3
      }
    });
    const conflicts = await db.getSyncConflicts();
    assert.ok(conflicts.some((c) => c.collection === "errorLogEntries" && c.recordId === err.id));
    await db.resolveSyncConflict("errorLogEntries", err.id, "local");
    const remaining = await db.getSyncConflicts();
    assert.ok(!remaining.some((c) => c.collection === "errorLogEntries" && c.recordId === err.id));

    // Snapshot apply handles the new collections.
    await db.beginSyncSnapshot("snapshot-exam-errorlog-0001", 10);
    await db.stageSyncSnapshotPage("snapshot-exam-errorlog-0001", [
      { collection: "examPapers", recordId: "snap-paper", payload: { id: "snap-paper", examBoard: "OCR" }, version: 1, revision: 10, updatedAt: Date.now() },
      { collection: "examQuestions", recordId: "snap-question", payload: { id: "snap-question", text: "Snap Q", marks: 1, markScheme: "M" }, version: 1, revision: 10, updatedAt: Date.now() },
      { collection: "examAttempts", recordId: "snap-attempt", payload: { id: "snap-attempt", questionId: "snap-question", availableMarks: 1, awardedMarks: 1 }, version: 1, revision: 10, updatedAt: Date.now() },
      { collection: "errorLogEntries", recordId: "snap-err", payload: { id: "snap-err", type: "errorLogEntry", category: "C", occurredAt: 3000, createdAt: 3000, updatedAt: 3000 }, version: 1, revision: 10, updatedAt: Date.now() }
    ]);
    const summary = await db.completeSyncSnapshot("snapshot-exam-errorlog-0001", 10, 0, 10);
    assert.ok(summary.recordCount >= 4);
    const papers = await db.getAllExamPapers();
    const questions = await db.getAllExamQuestions();
    const attempts = await db.getAllExamAttempts();
    const errs = await db.getAllErrorLogEntries();
    assert.ok(papers.some((r) => r.id === "snap-paper"));
    assert.ok(questions.some((r) => r.id === "snap-question"));
    assert.ok(attempts.some((r) => r.id === "snap-attempt"));
    assert.ok(errs.some((r) => r.id === "snap-err"));
  } finally {
    window.APP_VERSION = previousVersion;
    await db.initDB();
  }
});
