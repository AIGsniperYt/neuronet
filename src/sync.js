import {
  getAllNodes, getAllQuotes, getAllCues, getAllCards, getAllHeaps,
  getAllDecks, getAllSubjects, getAllTopics, getAllTopicRevisionEvents, getAllTasksForSync, getAllCommitments,
  getAllLearningEvidence, getAllLearnerProfiles, getAllErrorLogEntries,
  getAllExamQuestions, getAllExamQuestionAttempts, getAllExamQuestionMarkingRevisions,
  getAllLearningSessions, getAllSchedulerPlanRevisions, getAllAssessments,
  getSyncOutbox, getSyncQueueView, acknowledgeSyncOperation, saveSyncConflict,
  applyRemoteSyncChanges, getSyncCursor, getSyncState, setSyncState,
  queueSyncSnapshot, getSyncConflicts,
  getLocalSyncReplacementBundle, getOrCreateCloudRestoreQueueToken,
  clearCloudRestoreQueueToken,
  beginSyncSnapshot, stageSyncSnapshotPage, completeSyncSnapshot,
  acquireSyncLock, renewSyncLock, releaseSyncLock, isDemoWorkspaceActive, isScratchWorkspaceActive
} from "./db.js";
import { authHeaders, getVerifiedAuthSession, assertAuthSessionCurrent } from "./auth.js";

const BACKEND = "https://neuronet-backend.onrender.com";
const PENDING_CLOUD_RESTORE_KEY = "neuronet.pending-cloud-restore.v1";

function pendingCloudRestoreAccount() {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(PENDING_CLOUD_RESTORE_KEY) || "";
  } catch {
    return null;
  }
}

function assertNoPendingCloudRestore() {
  const pending = pendingCloudRestoreAccount();
  if (pending === null) {
    throw new Error("NeuroNet cannot verify whether a cloud restore is pending. Cloud sync is paused for safety.");
  }
  if (pending) {
    throw new Error("A cloud restore for this device is still pending. Complete or retry that restore before ordinary sync or cloud replacement.");
  }
}

function markPendingCloudRestore(accountId) {
  if (typeof window === "undefined") {
    throw new Error("Cloud restore state cannot be persisted in this environment.");
  }
  const id = String(accountId || "");
  if (!id) throw new Error("A cloud restore requires an account ID.");
  const pending = pendingCloudRestoreAccount();
  if (pending === null) throw new Error("NeuroNet could not read its cloud restore recovery marker.");
  if (pending && pending !== id) {
    throw new Error("A cloud restore for another account is already pending on this device.");
  }
  try {
    window.localStorage.setItem(PENDING_CLOUD_RESTORE_KEY, id);
  } catch {
    throw new Error("NeuroNet could not save the cloud restore recovery marker. No restore was started.");
  }
}

function showPendingCloudRestoreBlocker(message) {
  if (typeof document === "undefined") return;
  const overlay = document.getElementById("loadingOverlay");
  const loadingMessage = document.getElementById("loadingMessage");
  const checkmark = document.getElementById("loadingCheckmark");
  if (!overlay || !loadingMessage) return;
  overlay.style.display = "flex";
  overlay.classList.remove("fade-out", "completed");
  loadingMessage.textContent = message + "\n\nYour cloud copy has not been changed. Complete recovery before using this workspace.";
  checkmark?.classList.remove("show");
  let actionButton = document.getElementById("pendingCloudRestoreAction");
  if (/could not finish|failed|unable/i.test(message)) {
    if (!actionButton) {
      actionButton = document.createElement("button");
      actionButton.id = "pendingCloudRestoreAction";
      actionButton.type = "button";
      actionButton.className = "btn primary";
      actionButton.style.marginTop = "8px";
      overlay.appendChild(actionButton);
    }
    actionButton.textContent = "Retry restore";
    actionButton.onclick = () => window.location.reload();
  } else {
    actionButton?.remove();
  }
}

function clearPendingCloudRestore(accountId) {
  if (typeof window === "undefined") throw new Error("Cloud restore state is unavailable.");
  const id = String(accountId || "");
  const pending = pendingCloudRestoreAccount();
  if (pending === null) throw new Error("NeuroNet could not verify its cloud restore recovery marker.");
  if (pending && pending !== id) {
    throw new Error("A cloud restore for another account remains pending on this device.");
  }
  try {
    if (pending === id) window.localStorage.removeItem(PENDING_CLOUD_RESTORE_KEY);
  } catch {
    throw new Error("The cloud restore completed, but NeuroNet could not clear its recovery marker. Reload the app to finish recovery.");
  }
}
const MAX_PULL_PAGES = 20;
const MAX_PUSH_BODY_BYTES = 360 * 1024;
const SYNC_LOCK_OWNER = crypto.randomUUID();
let activeSync = null;
export function isCloudSyncActive() { return activeSync !== null; }
function assertSyncAllowedWorkspace() {
  if (isDemoWorkspaceActive()) throw new Error("Cloud sync is disabled in the isolated sample workspace.");
  if (isScratchWorkspaceActive()) throw new Error("Cloud sync is disabled in the isolated new-learner workspace.");
}
let currentSyncStatus = null;

const BACKEND_WAKE_TIMEOUT_MS = 120_000;
const BACKEND_PROBE_TIMEOUT_MS = 12_000;
const BACKEND_READY_CACHE_MS = 20_000;
let backendReadyUntil = 0;
let backendWakePromise = null;

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function probeBackendReadiness() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BACKEND_PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(BACKEND + "/health", {
      method: "GET",
      credentials: "omit",
      cache: "no-store",
      headers: { "Accept": "application/json" },
      signal: controller.signal
    });
    const result = await response.json().catch(() => ({}));

    if (response.ok) {
      if (result.service === "neuronet-backend" &&
          result.status === "ok" &&
          result.database === "connected") {
        return { ready: true };
      }
      return { fatal: "The cloud server responded, but its readiness check returned an unexpected result." };
    }

    if (response.status === 404) {
      return { fatal: "The cloud server's readiness endpoint returned HTTP 404. Check the configured backend deployment." };
    }
    if (response.status >= 400 && response.status < 500 && response.status !== 429) {
      return { fatal: "The cloud server's readiness check was rejected (HTTP " + response.status + ")." };
    }
    return { ready: false, status: response.status };
  } catch (error) {
    return { ready: false, networkError: error?.name || "network error" };
  } finally {
    clearTimeout(timer);
  }
}

async function waitForBackendReady() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("You're offline. Your changes remain saved on this device.");
  }
  if (Date.now() < backendReadyUntil) return;
  if (backendWakePromise) return backendWakePromise;

  const wakePromise = (async () => {
    const startedAt = Date.now();
    const deadline = startedAt + BACKEND_WAKE_TIMEOUT_MS;
    let attempt = 0;
    let retryDelay = 2_500;

    emitStatus("waking", { phase: "waking", attempt: 0, elapsedMs: 0 });

    while (Date.now() < deadline) {
      attempt += 1;
      const result = await probeBackendReadiness();

      if (result.ready) {
        backendReadyUntil = Date.now() + BACKEND_READY_CACHE_MS;
        const elapsedMs = Date.now() - startedAt;
        console.info("[SYNC] Cloud backend is ready after " + Math.round(elapsedMs / 1000) + "s.");
        emitStatus("syncing", { phase: "connecting", backendReady: true, wakeElapsedMs: elapsedMs });
        return;
      }

      if (result.fatal) throw new Error(result.fatal);

      const elapsedMs = Date.now() - startedAt;
      emitStatus("waking", {
        phase: "waking",
        attempt,
        elapsedMs,
        retryInMs: retryDelay,
        lastHttpStatus: result.status || null
      });

      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) break;
      await sleep(Math.min(retryDelay, remainingMs));
      retryDelay = Math.min(retryDelay + 1_000, 8_000);
    }

    const elapsedSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    throw new Error(
      "The cloud server did not become ready after " + elapsedSeconds +
      " seconds. Render may still be starting or temporarily unavailable. " +
      "Your local changes are safe and remain queued; try synchronising again shortly."
    );
  })();

  backendWakePromise = wakePromise;
  try {
    await wakePromise;
  } finally {
    if (backendWakePromise === wakePromise) backendWakePromise = null;
  }
}

function emitStatus(status, detail = {}) {
  const event = { status, at: Date.now(), ...detail };
  currentSyncStatus = ["waking", "syncing", "snapshotting"].includes(status) ? event : null;
  if (["synced", "pending", "conflict", "error", "offline", "busy"].includes(status)) {
    setSyncState("lastSyncStatus", event).catch(() => {});
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("neuronet-sync-status", { detail: event }));
  }
}

export function getCurrentSyncStatus() {
  return currentSyncStatus;
}

const BROWSER_SYNC_LOCK_NAME = "neuronet-cloud-sync-v1";
const SYNC_LOCK_HEARTBEAT_MS = 20_000;

// Web Locks are owned by the browser, not by a JavaScript finally block. A
// hard refresh or crashed tab therefore releases the primary lock immediately.
// The IndexedDB lease remains as a request guard and fallback for older browsers.
async function withSyncLock(action) {
  const lockManager = typeof navigator !== "undefined" ? navigator.locks : null;
  if (lockManager && typeof lockManager.request === "function") {
    return lockManager.request(
      BROWSER_SYNC_LOCK_NAME,
      { mode: "exclusive", ifAvailable: true },
      async (browserLock) => {
        if (!browserLock) return { acquired: false };

        // Holding the browser lock proves no live current-version tab owns this
        // slot. Reclaim any IndexedDB lease left by a terminated/older page.
        const acquired = await acquireSyncLock(SYNC_LOCK_OWNER, { reclaim: true });
        if (!acquired) {
          throw new Error("Unable to claim the local sync lease while holding the browser lock.");
        }
        const heartbeat = setInterval(() => {
          renewSyncLock(SYNC_LOCK_OWNER).catch(() => {});
        }, SYNC_LOCK_HEARTBEAT_MS);
        try {
          return { acquired: true, value: await action() };
        } finally {
          clearInterval(heartbeat);
          try { await releaseSyncLock(SYNC_LOCK_OWNER); } catch {}
        }
      }
    );
  }

  // Older browsers use the IndexedDB lease. Keep it alive through long requests
  // and allow it to expire quickly after a tab is closed or the page crashes.
  const acquired = await acquireSyncLock(SYNC_LOCK_OWNER);
  if (!acquired) return { acquired: false };
  const heartbeat = setInterval(() => {
    renewSyncLock(SYNC_LOCK_OWNER).catch(() => {});
  }, SYNC_LOCK_HEARTBEAT_MS);
  try {
    return { acquired: true, value: await action() };
  } finally {
    clearInterval(heartbeat);
    try { await releaseSyncLock(SYNC_LOCK_OWNER); } catch {}
  }
}

async function post(path, payload = {}, requiresSyncLock = true) {
  const session = getVerifiedAuthSession(
    typeof window !== "undefined" ? window.currentUser : null
  );
  await waitForBackendReady();
  assertAuthSessionCurrent(session);

  const send = async () => {
    assertAuthSessionCurrent(session);
    if (requiresSyncLock && !await renewSyncLock(SYNC_LOCK_OWNER)) {
      throw new Error("Cloud sync lost its browser-tab lock. Your local changes remain safe; retry sync.");
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    let response;
    try {
      response = await fetch(BACKEND + "/api/sync/" + path, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }, session.token),
        credentials: "omit",
        cache: "no-store",
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    } catch (error) {
      error.retryable = true;
      throw error;
    } finally {
      clearTimeout(timer);
    }

    let text;
    try {
      text = await response.text();
    } catch (error) {
      error.retryable = true;
      throw error;
    }

    let result = {};
    try {
      result = text ? JSON.parse(text) : {};
    } catch {
      const error = new Error("Cloud sync returned an invalid response (HTTP " + response.status + ").");
      error.status = response.status;
      error.retryable = [502, 503, 504].includes(response.status);
      throw error;
    }

    if (!response.ok) {
      const error = new Error(result.error || "Cloud sync failed (HTTP " + response.status + ").");
      error.status = response.status;
      error.retryable = [502, 503, 504].includes(response.status);
      throw error;
    }
    assertAuthSessionCurrent(session);
    return result;
  };

  try {
    return await send();
  } catch (error) {
    if (!error.retryable) throw error;

    // Starting a snapshot creates a server-side lease, so do not replay that
    // request after an ambiguous network failure. Its lease expires naturally;
    // the user can safely retry the overall sync.
    if (path === "snapshot/start") throw error;

    // Other sync operations are reads or use stable operation IDs, making one
    // replay safe after the backend has recovered.
    backendReadyUntil = 0;
    await waitForBackendReady();
    return send();
  }
}

export async function getLocalSyncRecordCount() {
  const collections = await Promise.all([
    getAllNodes(), getAllQuotes(), getAllCues(), getAllCards(),
    getAllHeaps(), getAllDecks(), getAllSubjects(), getAllTopics(), getAllTopicRevisionEvents(), getAllTasksForSync(), getAllCommitments(),
    getAllLearnerProfiles(), getAllLearningEvidence(), getAllErrorLogEntries(),
    getAllExamQuestions(), getAllExamQuestionAttempts(), getAllExamQuestionMarkingRevisions(),
    getAllLearningSessions(), getAllSchedulerPlanRevisions(), getAllAssessments()
  ]);
  return collections.reduce((count, rows) => count + (rows || []).length, 0);
}

async function localRecordCount() {
  return getLocalSyncRecordCount();
}

function toWorkerOperation(operation) {
  return {
    operationId: operation.operationId,
    collection: operation.collection,
    recordId: String(operation.recordId),
    type: operation.type,
    baseVersion: Number(operation.baseVersion) || 0,
    ...(Number.isSafeInteger(operation.baseBaselineRevision)
      ? { baseBaselineRevision: operation.baseBaselineRevision }
      : {}),
    firstQueuedAt: Number(operation.firstQueuedAt || operation.queuedAt) || Date.now(),
    ...(operation.type === "upsert" ? { payload: operation.payload } : {})
  };
}

function splitBatches(operations) {
  const batches = [];
  let batch = [];
  let bytes = 2;

  for (const operation of operations) {
    const item = toWorkerOperation(operation);
    const itemBytes = new TextEncoder().encode(JSON.stringify(item)).byteLength + 1;
    if (itemBytes > MAX_PUSH_BODY_BYTES) {
      throw new Error("A pending " + operation.collection + " record is too large to synchronise.");
    }
    if (batch.length && (bytes + itemBytes > MAX_PUSH_BODY_BYTES || batch.length >= 100)) {
      batches.push(batch);
      batch = [];
      bytes = 2;
    }
    batch.push(operation);
    bytes += itemBytes;
  }
  if (batch.length) batches.push(batch);
  return batches;
}

async function pullChanges() {
  let cursor = await getSyncCursor();
  const startingCursor = cursor;
  let pulled = 0;

  for (let page = 0; page < MAX_PULL_PAGES; page += 1) {
    const result = await post("pull", { cursor, limit: 250 });
    if (result.resetRequired) {
      const error = new Error("Cloud change history has been compacted; this device needs a fresh snapshot.");
      error.resetRequired = true;
      error.baselineRevision = Number(result.baselineRevision) || 0;
      throw error;
    }
    const changes = Array.isArray(result.changes) ? result.changes : [];

    if (!changes.length) {
      if (Number.isSafeInteger(Number(result.baselineRevision)) && Number(result.baselineRevision) >= 0) {
        await setSyncState("cloudBaselineRevision", Number(result.baselineRevision));
      }
      break;
    }
    await applyRemoteSyncChanges(changes, result.nextCursor, result.baselineRevision);
    pulled += changes.length;
    emitStatus("syncing", {
      phase: "downloading",
      completed: pulled,
      total: Math.max(pulled, Number(result.revision || 0) - startingCursor)
    });
    cursor = Number(result.nextCursor) || cursor;
    if (!result.hasMore) break;
  }
  return pulled;
}


async function restoreSnapshot({ authoritative = false, queueToken = null, replacementBase = null } = {}) {
  emitStatus("snapshotting");
  const snapshot = await post("snapshot/start");
  if (!snapshot.snapshotId || !Number.isSafeInteger(Number(snapshot.revision)) || Number(snapshot.revision) < 0 ||
      !Number.isSafeInteger(Number(snapshot.baselineRevision)) || Number(snapshot.baselineRevision) < 0) {
    throw new Error("Cloud sync returned invalid snapshot metadata.");
  }

  await beginSyncSnapshot(snapshot.snapshotId, Number(snapshot.revision));
  let cursor = {};
  let pages = 0;
  let received = 0;
  let finished = false;

  try {
    while (pages < 10000) {
      const page = await post("snapshot/page", {
        snapshotId: snapshot.snapshotId,
        cursor,
        limit: 200
      });
      if (page.snapshotId !== snapshot.snapshotId ||
          Number(page.revision) !== Number(snapshot.revision) ||
          !Array.isArray(page.records)) {
        throw new Error("Cloud snapshot page did not match the active snapshot.");
      }

      await stageSyncSnapshotPage(snapshot.snapshotId, page.records);
      received += page.records.length;
      pages += 1;
      emitStatus("snapshotting", { pages, received, expected: Number(snapshot.recordCount) || null });

      if (!page.hasMore) {
        finished = true;
        break;
      }
      if (!page.nextCursor || typeof page.nextCursor.collection !== "string" ||
          typeof page.nextCursor.recordId !== "string") {
        throw new Error("Cloud snapshot pagination ended unexpectedly.");
      }
      cursor = page.nextCursor;
    }

    if (!finished) throw new Error("Cloud snapshot exceeded the maximum recovery page count.");
    const summary = await completeSyncSnapshot(
      snapshot.snapshotId,
      Number(snapshot.revision),
      Number(snapshot.lastCompactedAt) || 0,
      Number(snapshot.baselineRevision),
      { authoritative, queueToken, replacementBase }
    );
    try {
      await post("snapshot/finish", { snapshotId: snapshot.snapshotId });
    } catch {
      // Snapshot leases expire automatically; a failed cleanup request must
      // not undo a locally committed snapshot.
    }
    return { ...summary, pages, received };
  } catch (error) {
    try {
      await post("snapshot/finish", { snapshotId: snapshot.snapshotId });
    } catch {
      // An abandoned lease is bounded by its server-side expiry.
    }
    throw error;
  }
}

async function pullWithSnapshotRecovery() {
  let pulled = 0;

  // Another device may compact again while this device is downloading or
  // reconciling its snapshot. Retry a bounded number of complete baselines
  // rather than failing after the first reset race.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return pulled + await pullChanges();
    } catch (error) {
      if (!error?.resetRequired) throw error;
      const snapshot = await restoreSnapshot();
      pulled += Number(snapshot?.recordCount || 0);
    }
  }

  throw new Error(
    "Cloud history is changing faster than this device can recover. Your local data remains safe; retry synchronisation shortly."
  );
}

async function pushChanges(total = 0) {
  let pushed = 0;
  let conflicts = 0;
  let completed = 0;
  const report = (operation, outcome) => {
    completed += 1;
    emitStatus("syncing", {
      phase: "uploading",
      completed,
      total: Math.max(Number(total) || 0, completed),
      current: {
        collection: operation.collection,
        recordId: String(operation.recordId),
        type: operation.type,
        outcome
      }
    });
  };

  for (let pass = 0; pass < 20; pass += 1) {
    const pending = await getSyncOutbox(100);
    if (!pending.length) break;

    const batches = splitBatches(pending);
    let acknowledgedThisPass = 0;

    for (const batch of batches) {
      // Publish upload state before waiting for the request. Otherwise a slow
      // push looks like an idle outbox until the server sends its first reply.
      emitStatus("syncing", {
        phase: "uploading",
        completed,
        total: Math.max(Number(total) || 0, completed),
        uploading: batch.map((operation) => ({
          collection: operation.collection,
          recordId: String(operation.recordId)
        }))
      });
      const result = await post("push", { operations: batch.map(toWorkerOperation) });
      const results = Array.isArray(result.results) ? result.results : [];
      const byId = new Map(results.map((entry) => [entry.operationId, entry]));

      for (const operation of batch) {
        const outcome = byId.get(operation.operationId);
        if (!outcome) throw new Error("Cloud sync did not acknowledge an operation; it remains safely queued.");

        if (outcome.status === "applied" || outcome.status === "duplicate") {
          await acknowledgeSyncOperation(operation, outcome);
          acknowledgedThisPass += 1;
          pushed += 1;
          report(operation, "acknowledged");
          continue;
        }

        if (outcome.status === "conflict") {
          await saveSyncConflict({
            collection: operation.collection,
            recordId: String(operation.recordId),
            localOperation: operation,
            remoteChange: {
              type: outcome.currentDeleted ? "delete" : "upsert",
              payload: outcome.currentPayload || null,
              version: Number(outcome.currentVersion) || 0,
              revision: Number(outcome.currentRevision) || 0,
              operationId: outcome.currentOperationId || null,
              reason: outcome.reason || null,
              currentBaselineRevision: Number.isSafeInteger(outcome.currentBaselineRevision)
                ? outcome.currentBaselineRevision
                : null
            }
          });
          conflicts += 1;
          report(operation, "conflict");
          continue;
        }

        if (outcome.status === "idempotency_mismatch") {
          await saveSyncConflict({
            collection: operation.collection,
            recordId: String(operation.recordId),
            localOperation: operation,
            remoteChange: { type: "idempotency_mismatch", version: Number(operation.baseVersion) || 0, revision: 0 }
          });
          conflicts += 1;
          report(operation, "conflict");
          continue;
        }

        throw new Error("Unexpected cloud sync result: " + String(outcome.status));
      }
    }

    if (!acknowledgedThisPass) break;
  }
  return { pushed, conflicts };
}

async function runSyncUnlocked(user) {
  assertNoPendingCloudRestore();
  if (!user || !user.id) {
    throw new Error("The signed-in account has no stable account ID. Please sign in again.");
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    emitStatus("offline");
    throw new Error("You're offline. Your changes remain saved on this device.");
  }

  const session = getVerifiedAuthSession(user);
  const accountId = String(user.id);
  const activeAccount = await getSyncState("activeAccount");
  assertAuthSessionCurrent(session);
  if (activeAccount && activeAccount !== accountId) {
    throw new Error("This device's local NeuroNet data is associated with a different Google account. Sign back into that account before synchronising.");
  }
  if (!activeAccount) await setSyncState("activeAccount", accountId);

  emitStatus("syncing", { phase: "connecting" });
  const cloud = await post("bootstrap");
  await setSyncState("cloudBaselineRevision", Number(cloud.baselineRevision) || 0);
  const initialized = await getSyncState("initialized:" + accountId);

  if (!initialized && await localRecordCount() > 0) {
    // Existing local databases predate the outbox. Seed them once without
    // touching the journal or device-only preferences.
    await queueSyncSnapshot();
  }

  // Pull first: identical records can adopt cloud versions; differing edits
  // are preserved as conflicts instead of silently overwriting one another.
  let snapshot = null;
  const localCursor = await getSyncCursor();
  if (localCursor < Number(cloud.baselineRevision || 0)) {
    snapshot = await restoreSnapshot();
  }

  emitStatus("syncing", { phase: "downloading" });
  const pulledBefore = await pullWithSnapshotRecovery();
  const queueBeforePush = await getSyncQueueView({ pendingLimit: 1, recentLimit: 1 });
  const pushed = await pushChanges(queueBeforePush.readyCount);
  emitStatus("syncing", { phase: "finalising", completed: pushed.pushed, total: queueBeforePush.readyCount });
  const pulledAfter = await pullWithSnapshotRecovery();

  await setSyncState("initialized:" + accountId, true);

  const remaining = await getSyncOutbox(100);
  const conflicts = await getSyncConflicts();
  const localCount = await localRecordCount();
  const cloudRecordCount = Number(cloud.recordCount) || 0;
  const restoredFromSnapshot = Number(snapshot?.recordCount || 0);

  // A blank device must never report success when the server says this account
  // has live records but the pull/snapshot path delivered none.
  if (cloudRecordCount > 0 && localCount === 0 && restoredFromSnapshot === 0) {
    throw new Error(
      "The cloud account contains " + cloudRecordCount +
      " records, but this device received none. Your data has not been restored. " +
      "Check that you're signed into the same Google account and that the cloud change history is present."
    );
  }

  const summary = {
    pulled: restoredFromSnapshot + pulledBefore + pulledAfter,
    pushed: pushed.pushed,
    conflicts: conflicts.length,
    pending: remaining.length,
    cloudRevision: Number(cloud.revision) || 0,
    cloudRecordCount,
    localRecordCount: localCount,
    pullCursor: await getSyncCursor(),
    snapshotRestored: !!snapshot,
    snapshotRecords: restoredFromSnapshot
  };

  emitStatus(summary.conflicts ? "conflict" : summary.pending ? "pending" : "synced", summary);
  return summary;
}


async function runSync(user) {
  assertSyncAllowedWorkspace();
  assertNoPendingCloudRestore();
  if (!user || !user.id) {
    throw new Error("The signed-in account has no stable account ID. Please sign in again.");
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    emitStatus("offline");
    throw new Error("You're offline. Your changes remain saved on this device.");
  }

  const session = getVerifiedAuthSession(user);

  // Announce the run before waiting for Render. The UI may be opened after an
  // automatic background sync starts, so its current phase must be recoverable.
  emitStatus("syncing", { phase: "connecting" });

  // Wake and verify Render before taking the cross-tab sync lock. A cold start
  // can take about a minute, so never hold the short-lived lock while waiting.
  await waitForBackendReady();
  assertAuthSessionCurrent(session);

  const locked = await withSyncLock(async () => {
    assertAuthSessionCurrent(session);
    return runSyncUnlocked(user);
  });
  if (!locked.acquired) {
    emitStatus("busy", {
      message: "Another browser tab is already synchronising this account."
    });
    return { busy: true, pulled: 0, pushed: 0, conflicts: 0, pending: 0 };
  }
  return locked.value;
}

async function assertSyncAccount(user) {
  if (!user || !user.id) {
    throw new Error("The signed-in account has no stable account ID. Please sign in again.");
  }
  const accountId = String(user.id);
  const activeAccount = await getSyncState("activeAccount");
  if (activeAccount && activeAccount !== accountId) {
    throw new Error("This device's local NeuroNet data is associated with a different Google account. Sign back into that account before synchronising.");
  }
  if (!activeAccount) await setSyncState("activeAccount", accountId);
  return accountId;
}

function runExclusiveSyncAction(user, action, { allowPendingCloudRestore = false } = {}) {
  try { assertSyncAllowedWorkspace(); } catch (error) { return Promise.reject(error); }
  if (activeSync) {
    return Promise.reject(new Error("Another cloud sync operation is already running. Let it finish before starting recovery."));
  }
  activeSync = (async () => {
    if (!user || !user.id) {
      throw new Error("The signed-in account has no stable account ID. Please sign in again.");
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new Error("You're offline. Your local data remains safe.");
    }
    if (!allowPendingCloudRestore) assertNoPendingCloudRestore();
    const session = getVerifiedAuthSession(user);
    await waitForBackendReady();
    assertAuthSessionCurrent(session);
    const locked = await withSyncLock(async () => {
      assertAuthSessionCurrent(session);
      const accountId = await assertSyncAccount(user);
      // Recheck after acquiring the cross-tab lock: a restore may have been
      // requested while this action was waiting for the backend to wake.
      if (!allowPendingCloudRestore) assertNoPendingCloudRestore();
      return action(accountId);
    });
    if (!locked.acquired) {
      throw new Error("Another browser tab is already synchronising. Let it finish, then retry recovery.");
    }
    return locked.value;
  })()
    .catch((error) => {
      emitStatus("error", { message: error?.message || "Cloud recovery failed." });
      throw error;
    })
    .finally(() => { activeSync = null; });
  return activeSync;
}

function collectReplacementRecords(bundle) {
  const records = [];
  for (const [collection, rows] of Object.entries(bundle?.records || {})) {
    for (const record of rows || []) {
      if (!record || typeof record.id !== "string" || !record.id) {
        throw new Error("A local " + collection + " record has no valid ID. Nothing was sent to the cloud.");
      }
      records.push({ collection, recordId: String(record.id), payload: record });
    }
  }
  return records;
}

function splitReplacementBatches(records) {
  const batches = [];
  let current = [];
  let bytes = 2;
  for (const record of records) {
    const itemBytes = new TextEncoder().encode(JSON.stringify(record)).byteLength + 1;
    if (itemBytes > 420 * 1024) {
      throw new Error("A local record is too large to send as part of a full cloud replacement.");
    }
    if (current.length && (current.length >= 40 || bytes + itemBytes > 400 * 1024)) {
      batches.push(current);
      current = [];
      bytes = 2;
    }
    current.push(record);
    bytes += itemBytes;
  }
  if (current.length) batches.push(current);
  return batches;
}

async function actionSummary(accountId, extra = {}) {
  const [cloud, pending, conflicts, localCount] = await Promise.all([
    post("inspect", {}, false),
    getSyncOutbox(100),
    getSyncConflicts(),
    localRecordCount()
  ]);
  await setSyncState("initialized:" + accountId, true);
  const summary = {
    pulled: 0,
    pushed: 0,
    conflicts: conflicts.length,
    pending: pending.length,
    cloudRevision: Number(cloud.revision) || 0,
    cloudRecordCount: Number(cloud.liveRecordCount) || 0,
    localRecordCount: localCount,
    pullCursor: await getSyncCursor(),
    ...extra
  };
  emitStatus(summary.conflicts ? "conflict" : summary.pending ? "pending" : "synced", summary);
  return summary;
}

async function replaceCloudWithLocalUnlocked(accountId) {
  const cloud = await post("inspect", {}, false);
  const bundle = await getLocalSyncReplacementBundle();
  const records = collectReplacementRecords(bundle);
  const batches = splitReplacementBatches(records);
  const replacementId = crypto.randomUUID();
  let committed = false;

  try {
    await post("replacement/start", {
      replacementId,
      expectedRevision: Number(cloud.revision) || 0,
      expectedRecordCount: records.length
    });
    emitStatus("syncing", {
      phase: "replacing",
      completed: 0,
      total: records.length,
      replacement: "local-to-cloud"
    });

    let staged = 0;
    for (const batch of batches) {
      await post("replacement/stage", { replacementId, records: batch });
      staged += batch.length;
      emitStatus("syncing", {
        phase: "replacing",
        completed: staged,
        total: records.length,
        replacement: "local-to-cloud"
      });
    }

    const result = await post("replacement/finish", { replacementId });
    committed = true;

    // Drop only the queue/conflict entries captured with this exact local
    // snapshot. Edits made while replacement was uploading receive new IDs
    // and remain queued for ordinary conflict-safe sync.
    const restored = await restoreSnapshot({
      queueToken: bundle.queueToken,
      replacementBase: bundle.records
    });
    await pullWithSnapshotRecovery();
    const summary = await actionSummary(accountId, {
      replacement: true,
      checkpointId: result.checkpointId,
      checkpointCreatedAt: result.checkpointCreatedAt,
      snapshotRestored: true,
      snapshotRecords: Number(restored.recordCount) || 0
    });
    return summary;
  } catch (error) {
    if (!committed) {
      try { await post("replacement/abort", { replacementId }); } catch {}
    }
    if (committed) {
      throw new Error(
        "The cloud replacement was committed and its recovery checkpoint was saved, " +
        "but this device could not finish refreshing from the cloud: " +
        (error?.message || "unknown error") +
        ". Run ordinary Sync to bring this device up to date."
      );
    }
    throw error;
  }
}

async function restoreCloudToDeviceUnlocked(accountId) {
  const queueToken = await getOrCreateCloudRestoreQueueToken(accountId);
  emitStatus("snapshotting", { replacement: "cloud-to-local" });
  try {
    const restored = await restoreSnapshot({
      authoritative: true,
      queueToken
    });
    await pullWithSnapshotRecovery();
    return actionSummary(accountId, {
      restoredFromCloud: true,
      snapshotRestored: true,
      snapshotRecords: Number(restored.recordCount) || 0
    });
  } catch (error) {
    throw new Error(
      "The cloud copy was not changed. This device may be partly refreshed; reload NeuroNet while online to retry the cloud restore: " +
      (error?.message || "unknown error")
    );
  }
}

async function undoCloudReplacementUnlocked(accountId, checkpointId) {
  const bundle = await getLocalSyncReplacementBundle();
  const cloud = await post("inspect", {}, false);
  const checkpoint = cloud.replacementCheckpoint;
  if (!checkpoint || checkpoint.checkpointId !== checkpointId) {
    throw new Error("That recovery checkpoint is no longer the current one. Refresh Cloud Sync and inspect the latest state.");
  }

  const undo = await post("replacement/undo", {
    undoId: crypto.randomUUID(),
    checkpointId,
    expectedRevision: Number(cloud.revision) || 0
  });

  try {
    const restored = await restoreSnapshot({
      authoritative: true,
      queueToken: bundle.queueToken
    });
    await pullWithSnapshotRecovery();
    return actionSummary(accountId, {
      rollbackCompleted: true,
      snapshotRestored: true,
      snapshotRecords: Number(restored.recordCount) || 0,
      restoredCloudRecords: Number(undo.recordCount) || 0
    });
  } catch (error) {
    throw new Error(
      "The previous cloud dataset was restored and the one-step checkpoint was consumed, " +
      "but this device could not finish refreshing: " + (error?.message || "unknown error") +
      ". Run ordinary Sync to catch up."
    );
  }
}

export function forcePushLocalToCloud(user = (typeof window !== "undefined" ? window.currentUser : null)) {
  return runExclusiveSyncAction(user, replaceCloudWithLocalUnlocked);
}

export function restoreCloudToDevice(user = (typeof window !== "undefined" ? window.currentUser : null)) {
  try { assertSyncAllowedWorkspace(); } catch (error) { return Promise.reject(error); }
  if (!user || !user.id) {
    return Promise.reject(new Error("The signed-in account has no stable account ID. Please sign in again."));
  }
  if (activeSync) {
    return Promise.reject(new Error("Another cloud sync operation is already running. Let it finish before starting recovery."));
  }

  const accountId = String(user.id);
  const existingMarker = pendingCloudRestoreAccount();
  if (existingMarker && existingMarker !== accountId) {
    return Promise.reject(new Error("A cloud restore for another account is already pending on this device."));
  }
  const isRetry = existingMarker === accountId;
  try {
    // Mark the restore before any network wait so every tab immediately blocks
    // ordinary uploads and cloud replacement until this operation succeeds.
    markPendingCloudRestore(accountId);
    window.neuronetAccountReady = false;
    showPendingCloudRestoreBlocker("Restoring cloud data on this device. Keep NeuroNet open until the restore finishes...");
  } catch (error) {
    return Promise.reject(error);
  }

  // A token left behind after a successful restore is stale. A still-pending
  // marker, however, means this is a retry and must retain the original token.
  const prepareQueueToken = isRetry
    ? Promise.resolve()
    : clearCloudRestoreQueueToken(accountId);
  return prepareQueueToken.then(() => getOrCreateCloudRestoreQueueToken(accountId))
    .then(() => runExclusiveSyncAction(
      user,
      restoreCloudToDeviceUnlocked,
      { allowPendingCloudRestore: true }
    ))
    .then(async (result) => {
      // Clear the shared marker only after both the authoritative snapshot and
      // its catch-up pull have completed. The token is kept across all failures.
      await clearCloudRestoreQueueToken(accountId);
      clearPendingCloudRestore(accountId);
      return result;
    })
    .catch((error) => {
      if (typeof window !== "undefined") {
        window.neuronetAccountReady = false;
        if (pendingCloudRestoreAccount() === accountId) {
          showPendingCloudRestoreBlocker("Cloud restore could not finish: " + (error?.message || "unknown error"));
        }
      }
      throw error;
    });
}

export function undoLastCloudReplacement(
  checkpointId,
  user = (typeof window !== "undefined" ? window.currentUser : null)
) {
  return runExclusiveSyncAction(user, (accountId) => undoCloudReplacementUnlocked(accountId, checkpointId));
}

export async function getCloudSyncMetrics() {
  assertSyncAllowedWorkspace();
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("You're offline. Cloud storage metrics are unavailable.");
  }
  return post("inspect", {}, false);
}

export function syncNow(user = (typeof window !== "undefined" ? window.currentUser : null)) {
  try { assertSyncAllowedWorkspace(); } catch (error) { return Promise.reject(error); }
  if (activeSync) return activeSync;
  activeSync = runSync(user)
    .catch((error) => {
      emitStatus("error", { message: error && error.message ? error.message : "Cloud sync failed." });
      throw error;
    })
    .finally(() => { activeSync = null; });
  return activeSync;
}

export const syncLocalWithCloud = syncNow;
export const syncToCloud = syncNow;
