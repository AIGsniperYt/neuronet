import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const dbEvents = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "scratchpad-sync-tests"
};
globalThis.CustomEvent = class {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
  }
};
globalThis.document = {
  dispatchEvent(event) {
    dbEvents.push(event.detail);
  }
};

const db = await import("../src/db.js");
const sync = await import("../src/sync.js");

async function freshDb(name) {
  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(`Blocked deleting ${name}`));
  });
  await db.initDB(name);
  dbEvents.length = 0;
  return name;
}

function scratchpad(body, updatedAt = Date.now()) {
  return {
    id: "scratchpad",
    type: "journal",
    title: "Scratchpad",
    body,
    insight: false,
    createdAt: 1,
    updatedAt,
    dateKey: "2027-01-02"
  };
}

function legacyJournal(id, body) {
  return {
    id,
    type: "journal",
    title: "Local entry",
    body,
    insight: false,
    createdAt: 1,
    updatedAt: 1,
    dateKey: "2027-01-01"
  };
}

test("journal sync events are relevant only when the scratchpad changes", () => {
  assert.equal(db.isCloudSyncRelevantChange({
    type: "upsert-journal", store: "journals", ids: ["scratchpad"]
  }), true);
  assert.equal(db.isCloudSyncRelevantChange({
    type: "upsert-journal", store: "journals", ids: ["local-entry"]
  }), false);
  assert.equal(db.isCloudSyncRelevantChange({
    type: "delete-journal", store: "journals", ids: ["scratchpad"]
  }), true);
  assert.equal(db.isCloudSyncRelevantChange({
    type: "bulk-upsert-journal", store: "journals", ids: ["local-entry", "scratchpad"]
  }), true);
  assert.equal(db.isCloudSyncRelevantChange({
    type: "bulk-upsert-journal", store: "journals", ids: ["local-entry"]
  }), false);
  assert.equal(db.isCloudSyncRelevantChange({
    type: "clear", store: "journals", hadScratchpad: true
  }), true);
  assert.equal(db.isCloudSyncRelevantChange({
    type: "clear", store: "journals", hadScratchpad: false
  }), false);
});

test("scratchpad CRUD, import, clear, replacement bundle and count sync only scratchpad", async () => {
  await freshDb("scratchpad-sync-crud");

  await db.addJournal(scratchpad("hello"));
  let outbox = await db.getSyncOutbox(100);
  let operation = outbox.find((entry) =>
    entry.collection === "journals" && entry.recordId === "scratchpad"
  );
  assert.ok(operation);
  assert.equal(operation.type, "upsert");
  assert.equal(operation.payload.body, "hello");
  assert.ok(dbEvents.some((event) =>
    event.type === "upsert-journal" &&
    event.store === "journals" &&
    event.ids?.includes("scratchpad")
  ));

  await db.addJournal(legacyJournal("local-entry", "private"));
  outbox = await db.getSyncOutbox(100);
  assert.equal(outbox.some((entry) => entry.recordId === "local-entry"), false);
  assert.equal(await sync.getLocalSyncRecordCount(), 1);

  const bundle = await db.getLocalSyncReplacementBundle();
  assert.equal(bundle.records.journals?.length, 1);
  assert.equal(bundle.records.journals[0].id, "scratchpad");
  assert.equal(bundle.records.journals[0].body, "hello");

  dbEvents.length = 0;
  await db.clearJournals();
  outbox = await db.getSyncOutbox(100);
  operation = outbox.find((entry) =>
    entry.collection === "journals" && entry.recordId === "scratchpad"
  );
  assert.equal(operation?.type, "delete");
  const clearEvent = dbEvents.find((event) =>
    event.type === "clear" && event.store === "journals"
  );
  assert.equal(clearEvent?.hadScratchpad, true);
  assert.equal(db.isCloudSyncRelevantChange(clearEvent), true);
  assert.equal((await db.getAllJournals()).length, 0);

  dbEvents.length = 0;
  await db.clearJournals();
  assert.equal(dbEvents.find((event) =>
    event.type === "clear" && event.store === "journals"
  )?.hadScratchpad, false);

  dbEvents.length = 0;
  await db.addJournals([
    scratchpad("imported"),
    legacyJournal("local-import", "private import")
  ]);
  outbox = await db.getSyncOutbox(100);
  operation = outbox.find((entry) =>
    entry.collection === "journals" && entry.recordId === "scratchpad"
  );
  assert.equal(operation?.type, "upsert");
  assert.equal(operation?.payload.body, "imported");
  const bulkEvent = dbEvents.find((event) => event.type === "bulk-upsert-journal");
  assert.ok(bulkEvent?.ids?.includes("scratchpad"));
  assert.equal(outbox.some((entry) => entry.recordId === "local-import"), false);
});

test("scratchpad snapshot reconciliation and remote changes update only the fixed record", async () => {
  const databaseName = await freshDb("scratchpad-sync-snapshot");

  await db.addJournal(scratchpad("local pending"));
  const pending = await db.getSyncOutbox(100);
  for (const operation of pending.filter((entry) => entry.collection === "journals")) {
    await db.acknowledgeSyncOperation(operation, { version: 1, revision: 2 });
  }

  await db.setSyncState("cloudBaselineRevision", 5);
  await db.beginSyncSnapshot("scratchpad-snapshot-0001", 5);
  await db.stageSyncSnapshotPage("scratchpad-snapshot-0001", [{
    collection: "journals",
    recordId: "scratchpad",
    payload: scratchpad("from cloud", 10),
    version: 2,
    revision: 5,
    updatedAt: 10
  }]);
  const summary = await db.completeSyncSnapshot("scratchpad-snapshot-0001", 5, 0, 5);
  assert.equal(summary.recordCount, 1);
  assert.equal((await db.getJournal("scratchpad")).body, "from cloud");

  await db.applyRemoteSyncChanges([{
    collection: "journals",
    recordId: "scratchpad",
    type: "upsert",
    payload: scratchpad("remote update", 20),
    version: 3,
    revision: 6,
    operationId: null
  }], 6, 6);
  assert.equal((await db.getJournal("scratchpad")).body, "remote update");

  await db.applyRemoteSyncChanges([{
    collection: "journals",
    recordId: "legacy-remote",
    type: "upsert",
    payload: legacyJournal("legacy-remote", "should be ignored"),
    version: 1,
    revision: 7,
    operationId: null
  }], 7, 7);
  assert.equal(await db.getJournal("legacy-remote"), null);

  await db.deleteJournal("scratchpad");
  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((entry) =>
    entry.collection === "journals" &&
    entry.recordId === "scratchpad" &&
    entry.type === "delete"
  ));
  await db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(databaseName);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
  });
});
