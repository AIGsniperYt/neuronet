import { createSubjectRecord, parseSubjectName, subjectKey, subjectKeyMatches, migrateSubjectIdentity, compareSubjectRecords } from "./subjectModel.js";
import { createLearnerProfileRecord } from "./learningEvidence.js";
import {
  createExamQuestionRecord,
  createExamQuestionContentSnapshot,
  getExamQuestionContentVersion,
  examQuestionContentSignature,
  examQuestionRecordsEqual
} from "./tools/examQuestionModel.js";
import {
  createExamQuestionAttemptEvidence,
  createExamQuestionMarkingRevisionEvidence,
  EXAM_QUESTION_EVIDENCE_MODEL,
  EXAM_QUESTION_MARKING_REVISION_MODEL,
  examQuestionEvidenceEqual
} from "./tools/examQuestionEvidence.js";
import {
  createLearningTargetRecord,
  createPracticeTargetLink,
  indexLearningTargets,
  getLinksForPracticeItem,
  getLinksForExamQuestion,
  getTargetsForPracticeItem,
  practiceItemRefKey
} from "./tools/learningTargetModel.js";
import { projectLearningTargetEvidence } from "./tools/learningTargetEvidence.js";
import { assessLearningTargetLifecycle } from "./tools/learningTargetLifecyclePolicy.js";
import { canCompleteTask, normalizeTaskChecklist } from "./tools/taskChecklistModel.js";
import { normalizeTaskImportance, normalizeEssentialOverride } from "./tools/tasksModel.js";
import { normalizeTaskSuggestionResponseEvents } from "./tools/taskSuggestionResponseModel.js";
import { createSchedulerPlanRevisionManifest } from "./tools/schedulerHorizonPlanningPolicy.js";
import { normalizeTopic, createTopicRevisionEvent } from "./tools/topicModel.js";
import { createLearningTargetPrerequisite, indexLearningTargetPrerequisites } from "./tools/learningTargetPrerequisitePolicy.js";
import { createAssessmentRecord } from "./tools/assessmentModel.js";

let db;
let activeDBName = null;

export const DB_VERSION = 29;
const LEGACY_DB_NAME = "neuronet";
export const ACTIVE_DB_NAME_KEY = "neuronet.active-db-name.v1";
export const ONBOARDING_DEMO_DB_NAME = "neuronet-onboarding-demo-v1";
function getDBName() {
  if (window.DEMO_MODE) return `neuronet-${window.APP_VERSION}`;
  try {
    const remembered = window.localStorage.getItem(ACTIVE_DB_NAME_KEY);
    if (typeof remembered === "string" &&
        /^(?:neuronet|neuronet-account-[A-Za-z0-9_-]{1,128}|neuronet-guest-[A-Za-z0-9_-]{1,128})$/.test(remembered)) {
      return remembered;
    }
  } catch {}
  return LEGACY_DB_NAME;
}

export function getAccountDatabaseName(accountId) {
  const id = String(accountId || "").trim();
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
    throw new Error("A valid stable NeuroNet account ID is required for its local workspace.");
  }
  return `neuronet-account-${id}`;
}

export function getCurrentDBName() {
  return activeDBName || getDBName();
}
export function isDemoWorkspaceActive() {
  return activeDBName === ONBOARDING_DEMO_DB_NAME;
}

export function closeDB() {
  if (db) {
    try { db.close(); } catch {}
  }
  db = null;
  activeDBName = null;
}

function persistActiveDBName(name) {
  try { window.localStorage.setItem(ACTIVE_DB_NAME_KEY, name); } catch {}
}

function databaseStateValue(database, key) {
  return new Promise((resolve, reject) => {
    if (!database?.objectStoreNames.contains("syncState")) return resolve(null);
    const tx = database.transaction("syncState", "readonly");
    const request = tx.objectStore("syncState").get(String(key));
    request.onsuccess = () => resolve(request.result?.value ?? null);
    request.onerror = () => reject(request.error || tx.error);
  });
}

function databaseHasUserData(database) {
  const names = Array.from(database?.objectStoreNames || [])
    .filter((name) => name !== "syncState");
  if (!names.length) return Promise.resolve(false);
  return new Promise((resolve, reject) => {
    const tx = database.transaction(names, "readonly");
    let found = false;
    for (const name of names) {
      const request = tx.objectStore(name).count();
      request.onsuccess = () => { if (request.result > 0) found = true; };
      request.onerror = () => reject(request.error || tx.error);
    }
    tx.oncomplete = () => resolve(found);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Unable to inspect the local workspace."));
  });
}

// Public check used by account activation before choosing whether an
// unowned local workspace needs to be claimed. Sync metadata alone does not
// count as user data; actual records in any other object store do.
export function hasCurrentWorkspaceData() {
  return db ? databaseHasUserData(db) : Promise.resolve(false);
}

function snapshotDatabase(database) {
  const names = Array.from(database?.objectStoreNames || []);
  if (!names.length) return Promise.resolve({});
  return new Promise((resolve, reject) => {
    const tx = database.transaction(names, "readonly");
    const snapshot = {};
    for (const name of names) {
      const store = tx.objectStore(name);
      const values = store.getAll();
      const keys = store.getAllKeys();
      values.onerror = () => reject(values.error || tx.error);
      keys.onerror = () => reject(keys.error || tx.error);
      snapshot[name] = { keyPath: store.keyPath, values, keys };
    }
    tx.oncomplete = () => {
      const result = {};
      for (const [name, data] of Object.entries(snapshot)) {
        result[name] = {
          keyPath: data.keyPath,
          rows: (data.values.result || [])
            .map((value, index) => ({ value, key: data.keys.result?.[index] }))
            // A sync lock belongs to the running browser process, not the
            // account's portable data. Never carry an active lease into a
            // freshly partitioned workspace.
            .filter((row) => !(name === "syncState" && row.value?.key === "syncLock"))
        };
      }
      resolve(result);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Unable to read the current local workspace."));
  });
}

function restoreDatabaseSnapshot(snapshot, migrationMetadata = null) {
  const names = Object.keys(snapshot || []).filter((name) => db?.objectStoreNames.contains(name));
  if (migrationMetadata && db?.objectStoreNames.contains("syncState") && !names.includes("syncState")) {
    names.push("syncState");
  }
  if (!names.length) return Promise.resolve(0);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, "readwrite");
    let restored = 0;
    for (const name of names) {
      const store = tx.objectStore(name);
      for (const row of snapshot[name]?.rows || []) {
        if (store.keyPath === null) store.put(row.value, row.key);
        else store.put(row.value);
        restored += 1;
      }
    }
    // Data and its ownership/completion markers commit together. A crash or
    // quota error therefore cannot leave a copied workspace looking unclaimed.
    if (migrationMetadata) {
      const state = tx.objectStore("syncState");
      const now = Date.now();
      for (const [key, value] of Object.entries(migrationMetadata)) {
        state.put({ key, value, updatedAt: now });
      }
    }
    tx.oncomplete = () => resolve(restored);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Workspace migration was rolled back."));
  });
}

function writeDatabaseState(database, key, value) {
  return new Promise((resolve, reject) => {
    if (!database?.objectStoreNames.contains("syncState")) return reject(new Error("Workspace state is unavailable."));
    const tx = database.transaction("syncState", "readwrite");
    tx.objectStore("syncState").put({ key: String(key), value, updatedAt: Date.now() });
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Unable to update workspace metadata."));
  });
}

function deleteDatabase(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve(true);
    request.onerror = () => reject(request.error || new Error(`Unable to delete local database ${name}.`));
    request.onblocked = () => reject(new Error("Another NeuroNet tab is still using this local database. Close it, then try again."));
  });
}
export async function deleteOnboardingDemoWorkspace() {
  if (isDemoWorkspaceActive()) closeDB();
  await deleteDatabase(ONBOARDING_DEMO_DB_NAME);
  return true;
}

export async function switchDBToAccount(accountId, {
  claimCurrentWorkspace = false,
  assertSessionCurrent = null
} = {}) {
  const assertCurrent = typeof assertSessionCurrent === "function"
    ? assertSessionCurrent
    : () => {};
  assertCurrent();
  const targetName = getAccountDatabaseName(accountId);
  if (!db) throw new Error("The local NeuroNet workspace has not been opened yet.");
  if (activeDBName === targetName) {
    const owner = await databaseStateValue(db, "activeAccount");
    assertCurrent();
    if (owner && owner !== String(accountId)) throw new Error("This local database is marked as belonging to another account.");
    if (!owner) await writeDatabaseState(db, "activeAccount", String(accountId));
    assertCurrent();
    persistActiveDBName(targetName);
    return { changed: false, migrated: false, databaseName: targetName };
  }

  const sourceName = activeDBName || getDBName();
  const sourceOwner = await databaseStateValue(db, "activeAccount");
  const sourceHasData = await databaseHasUserData(db);
  const shouldMigrateOwnedLegacy = sourceName === LEGACY_DB_NAME && !!sourceOwner;
  const shouldClaimLocal = !sourceOwner && sourceHasData && claimCurrentWorkspace;
  const migrationOwner = shouldMigrateOwnedLegacy ? String(sourceOwner) :
    shouldClaimLocal ? String(accountId) : null;
  const snapshot = migrationOwner ? await snapshotDatabase(db) : null;
  assertCurrent();

  closeDB();
  let migrated = false;
  let migrationSource = null;

  try {
    // A legacy shared database is copied into its recorded owner's partition
    // before another account is opened. The original is left intact until the
    // copy has completed and is recorded in the destination.
    if (snapshot && migrationOwner) {
      const migrationName = getAccountDatabaseName(migrationOwner);
      await initDB(migrationName);
      const priorSource = await databaseStateValue(db, "legacyMigrationSource");
      const priorCompletion = await databaseStateValue(db, "legacyMigrationCompletedAt");
      const targetHasData = await databaseHasUserData(db);
      if (priorSource) {
        if (priorSource !== sourceName || !priorCompletion) {
          throw new Error("This account workspace has an incomplete or unrelated migration record. Both local workspaces have been preserved; resolve the existing workspace before linking again.");
        }
        migrated = true;
        migrationSource = sourceName;
      } else {
        if (targetHasData) {
          throw new Error("The account workspace already contains local data. NeuroNet has not merged or overwritten either workspace. Export or move the existing data before linking this browser's data.");
        }
        await restoreDatabaseSnapshot(snapshot, {
          activeAccount: migrationOwner,
          legacyMigrationSource: sourceName,
          legacyMigrationCompletedAt: Date.now()
        });
        assertCurrent();
        migrated = true;
        migrationSource = sourceName;
      }
    }

    if (activeDBName !== targetName) await initDB(targetName);
    const targetOwner = await databaseStateValue(db, "activeAccount");
    assertCurrent();
    if (targetOwner && targetOwner !== String(accountId)) {
      throw new Error("The requested local workspace is already associated with a different account.");
    }
    if (!targetOwner && await databaseHasUserData(db)) {
      throw new Error("The requested account workspace already contains unowned local data. NeuroNet has preserved it rather than silently claiming or merging it.");
    }
    if (!targetOwner) await writeDatabaseState(db, "activeAccount", String(accountId));
    assertCurrent();
    persistActiveDBName(targetName);
    return { changed: true, migrated, migrationSource, databaseName: targetName };
  } catch (error) {
    // Do not overwrite another tab's newer workspace selection while restoring
    // this operation's source after an interrupted or stale account switch.
    const selectedName = getDBName();
    closeDB();
    await initDB(sourceName).catch(() => {});
    if (selectedName === sourceName) persistActiveDBName(sourceName);
    throw error;
  }
}

export async function deleteCurrentAccountDatabase(accountId) {
  const expectedName = getAccountDatabaseName(accountId);
  if (activeDBName !== expectedName) throw new Error("Refusing to delete a workspace that is not the signed-in account's database.");
  const owner = await databaseStateValue(db, "activeAccount");
  if (owner && owner !== String(accountId)) throw new Error("Refusing to delete a workspace owned by another account.");
  const migrationSource = await databaseStateValue(db, "legacyMigrationSource");
  closeDB();
  await deleteDatabase(expectedName);
  if (typeof migrationSource === "string" && migrationSource === LEGACY_DB_NAME) {
    await deleteDatabase(migrationSource).catch(() => false);
  }
  let deviceId = "local";
  try { deviceId = window.localStorage.getItem("neuronet.device-id.v1") || "local"; } catch {}
  const guestName = `neuronet-guest-${String(deviceId).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 128) || "local"}`;
  persistActiveDBName(guestName);
  await initDB(guestName);
  return { deleted: expectedName, guestDatabase: guestName };
}

// Decks are canonical folders inside a subject. Cards point at one deck via
// deckId; the legacy `card.deck` string remains the subject owner until the
// UI move is complete. Heaps are a separate, non-owning study layer.
export const UNSORTED_DECK_NAME = "Unsorted";

function emitDBChange(detail) {
  if (typeof document !== "undefined") {
    document.dispatchEvent(new CustomEvent("db-change", { detail }));
  }
}

const SYNC_COLLECTIONS = new Set(["nodes","quotes","cues","cards","heaps","decks","subjects","topics","topicRevisionEvents","tasks","commitments","learnerProfiles","learningEvidence","examQuestions","examQuestionAttempts","learningSessions","schedulerPlanRevisions","learningTargets","learningTargetLinks","learningTargetPrerequisites","assessments"]);
const SYNC_DB_CHANGE_TYPES = new Set([
  "upsert", "bulk-upsert", "delete",
  "upsert-quote", "bulk-upsert-quote", "delete-quote",
  "upsert-cue", "bulk-upsert-cue", "delete-cue",
  "upsert-card", "bulk-upsert-card", "delete-card",
  "upsert-deck", "bulk-upsert-deck", "delete-deck",
  "upsert-heap", "bulk-upsert-heap", "delete-heap",
  "upsert-task", "bulk-upsert-task", "delete-task",
  "upsert-commitment", "bulk-upsert-commitment", "delete-commitment",
  "upsert-learning-evidence", "bulk-upsert-learning-evidence", "upsert-learner-profile",
  "upsert-exam-question", "bulk-upsert-exam-question", "delete-exam-question",
  "upsert-exam-question-attempt", "bulk-upsert-exam-question-attempt",
  "upsert-learning-session", "bulk-upsert-learning-session",
  "upsert-scheduler-plan-revision", "bulk-upsert-scheduler-plan-revision",
  "upsert-learning-target", "bulk-upsert-learning-target", "delete-learning-target",
  "upsert-learning-target-link", "bulk-upsert-learning-target-link", "delete-learning-target-link",
  "upsert-learning-target-prerequisite", "bulk-upsert-learning-target-prerequisite", "delete-learning-target-prerequisite",
  "upsert-topic", "bulk-upsert-topic", "delete-topic", "upsert-topic-revision-event", "bulk-upsert-topic-revision-event", "delete-topic-revision-event",
  "upsert-assessment", "bulk-upsert-assessment", "delete-assessment",
  "sync-conflict-resolved"
]);

export function isCloudSyncRelevantChange(detail) {
  if (isDemoWorkspaceActive() || !detail || detail.remote) return false;
  if (detail.type === "clear") return SYNC_COLLECTIONS.has(detail.store);
  if (!SYNC_DB_CHANGE_TYPES.has(detail.type)) return false;
  return !detail.store || SYNC_COLLECTIONS.has(detail.store);
}
function syncRecordKey(collection, recordId) { return collection + "\u001f" + String(recordId); }
function mutationTransaction(storeName) {
  const names = Array.isArray(storeName) ? storeName : [storeName];
  const stores = new Set(names);
  if (names.some((name) => SYNC_COLLECTIONS.has(name))) {
    stores.add("syncOutbox");
    stores.add("syncState");
  }
  if (names.some((name) => name === "cards" || name === "tasks")) stores.add("activityEvents");
  return db.transaction([...stores], "readwrite");
}

function localActivityDay(timestamp = Date.now()) {
  const date = new Date(Number(timestamp) || Date.now());
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

const ACTIVITY_RETENTION_DAYS = 90;
const ACTIVITY_PRUNE_INTERVAL_MS = 24 * 60 * 60 * 1000;

const activityPruneScheduledTransactions = new WeakSet();

function pruneActivityEventsInTransaction(tx, now = Date.now()) {
  // Bulk card/task writes can queue many activity events in one transaction.
  // Schedule at most one retention scan for that transaction.
  if (activityPruneScheduledTransactions.has(tx)) return;
  activityPruneScheduledTransactions.add(tx);
  const state = tx.objectStore("syncState");
  const lastPrune = state.get("activityLastPrunedAt");
  lastPrune.onsuccess = () => {
    const previous = Number(lastPrune.result?.value || 0);
    if (previous > 0 && now - previous < ACTIVITY_PRUNE_INTERVAL_MS) return;

    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - ACTIVITY_RETENTION_DAYS);
    const cutoffDay = localActivityDay(cutoff.getTime());
    if (typeof IDBKeyRange !== "undefined") {
      const cursorRequest = tx.objectStore("activityEvents")
        .index("day")
        .openCursor(IDBKeyRange.upperBound(cutoffDay, true));
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) return;
        cursor.delete();
        cursor.continue();
      };
    }

    state.put({
      key: "activityLastPrunedAt",
      value: now,
      updatedAt: now
    });
  };
}

function queueActivityEvent(tx, kind, recordId, timestamp = Date.now(), uniquePerRecordDay = true) {
  const occurredAt = Number(timestamp) || Date.now();
  const day = localActivityDay(occurredAt);
  const id = uniquePerRecordDay
    ? JSON.stringify([day, kind, String(recordId)])
    : crypto.randomUUID();
  tx.objectStore("activityEvents").put({
    id,
    day,
    kind,
    recordId: String(recordId),
    occurredAt,
    timezoneOffsetMinutes: new Date(occurredAt).getTimezoneOffset()
  });
  pruneActivityEventsInTransaction(tx);
}

export function pruneActivityEvents() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("activityEvents") ||
        !db.objectStoreNames.contains("syncState")) return resolve(0);
    const tx = db.transaction(["activityEvents", "syncState"], "readwrite");
    pruneActivityEventsInTransaction(tx);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Activity retention transaction aborted"));
  });
}

function cardContentChanged(previous, next) {
  const signature = (record) => ({
    front: String(record?.front || ""),
    back: String(record?.back || ""),
    tags: [...(Array.isArray(record?.tags) ? record.tags : [])].map(String).sort(),
    links: stableSyncValue(record?.links || {})
  });
  return JSON.stringify(signature(previous)) !== JSON.stringify(signature(next));
}
function queueSyncUpsert(tx, collection, record) {
  if (isDemoWorkspaceActive() || !SYNC_COLLECTIONS.has(collection) || !record?.id) return;
  const recordId = String(record.id);
  const key = syncRecordKey(collection, recordId);
  const store = tx.objectStore("syncOutbox");
  const existing = store.get(key);
  const baseline = tx.objectStore("syncState").get("cloudBaselineRevision");
  let existingReady = false;
  let baselineReady = false;
  const write = () => {
    if (!existingReady || !baselineReady) return;
    const previous = existing.result;
    store.put({
      key,
      collection,
      recordId,
      operationId: crypto.randomUUID(),
      type: "upsert",
      payload: record,
      queuedAt: Date.now(),
      firstQueuedAt: Number(previous?.firstQueuedAt || previous?.queuedAt) || Date.now(),
      baseBaselineRevision: Number.isSafeInteger(previous?.baseBaselineRevision)
        ? previous.baseBaselineRevision
        : Number(baseline.result?.value) || 0,
      ...(previous?.blocked ? { blocked: true } : {})
    });
  };
  existing.onsuccess = () => { existingReady = true; write(); };
  baseline.onsuccess = () => { baselineReady = true; write(); };
}
function queueSyncDelete(tx, collection, recordId) {
  if (isDemoWorkspaceActive() || !SYNC_COLLECTIONS.has(collection) || recordId == null) return;
  const id = String(recordId);
  const key = syncRecordKey(collection, id);
  const store = tx.objectStore("syncOutbox");
  const existing = store.get(key);
  const baseline = tx.objectStore("syncState").get("cloudBaselineRevision");
  let existingReady = false;
  let baselineReady = false;
  const write = () => {
    if (!existingReady || !baselineReady) return;
    const previous = existing.result;
    store.put({
      key,
      collection,
      recordId: id,
      operationId: crypto.randomUUID(),
      type: "delete",
      payload: null,
      queuedAt: Date.now(),
      firstQueuedAt: Number(previous?.firstQueuedAt || previous?.queuedAt) || Date.now(),
      baseBaselineRevision: Number.isSafeInteger(previous?.baseBaselineRevision)
        ? previous.baseBaselineRevision
        : Number(baseline.result?.value) || 0,
      ...(previous?.blocked ? { blocked: true } : {})
    });
  };
  existing.onsuccess = () => { existingReady = true; write(); };
  baseline.onsuccess = () => { baselineReady = true; write(); };
}
function queueSyncClear(tx, collection, recordStore) {
  if (isDemoWorkspaceActive() || !SYNC_COLLECTIONS.has(collection)) return;
  const request = recordStore.getAll();
  request.onsuccess = () => { for (const record of request.result || []) queueSyncDelete(tx, collection, record.id); };
}

export function initDB(nameOverride = null) {
  const requestedName = typeof nameOverride === "string" && nameOverride
    ? nameOverride
    : getDBName();
  if (db && activeDBName === requestedName) return Promise.resolve(db);
  if (db && activeDBName !== requestedName) closeDB();

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(requestedName, DB_VERSION);

    request.onupgradeneeded = (e) => {
      db = e.target.result;
      const tx = e.target.transaction;

      const ensureNodeIndexes = (nodeStore) => {
        if (!nodeStore.indexNames.contains("type")) {
          nodeStore.createIndex("type", "type", { unique: false });
        }
        if (!nodeStore.indexNames.contains("subject")) {
          nodeStore.createIndex("subject", "subject", { unique: false });
        }
        if (!nodeStore.indexNames.contains("subjectType")) {
          nodeStore.createIndex("subjectType", ["subject", "type"], { unique: false });
        }
        if (!nodeStore.indexNames.contains("subjectTypeNextReview")) {
          nodeStore.createIndex("subjectTypeNextReview", ["subject", "type", "meta.nextReview"], { unique: false });
        }
      };

      const ensureQuoteIndexes = (quoteStore) => {
        if (!quoteStore.indexNames.contains("subject")) {
          quoteStore.createIndex("subject", "subject", { unique: false });
        }
        if (!quoteStore.indexNames.contains("sourceId")) {
          quoteStore.createIndex("sourceId", "link.sourceId", { unique: false });
        }
        if (!quoteStore.indexNames.contains("subjectSource")) {
          quoteStore.createIndex("subjectSource", ["subject", "link.sourceId"], { unique: false });
        }
        if (!quoteStore.indexNames.contains("subjectNextReview")) {
          quoteStore.createIndex("subjectNextReview", ["subject", "meta.nextReview"], { unique: false });
        }
      };

      if (!db.objectStoreNames.contains("nodes")) {
        const nodeStore = db.createObjectStore("nodes", { keyPath: "id" });
        ensureNodeIndexes(nodeStore);
      } else if (tx) {
        ensureNodeIndexes(tx.objectStore("nodes"));
      }

      if (!db.objectStoreNames.contains("quotes")) {
        const quoteStore = db.createObjectStore("quotes", { keyPath: "id" });
        ensureQuoteIndexes(quoteStore);
      } else if (tx) {
        ensureQuoteIndexes(tx.objectStore("quotes"));
      }

      if (!db.objectStoreNames.contains("pinnedTools")) {
        const pinnedStore = db.createObjectStore("pinnedTools", { keyPath: "toolId" });
        pinnedStore.createIndex("position", "position", { unique: false });
      }

      if (!db.objectStoreNames.contains("cues")) {
        const cueStore = db.createObjectStore("cues", { keyPath: "id" });
        cueStore.createIndex("subject", "subject", { unique: false });
        cueStore.createIndex("quoteId", "quoteId", { unique: false });
        cueStore.createIndex("analysisId", "analysisId", { unique: false });
      }

      if (!db.objectStoreNames.contains("tags")) {
        const tagStore = db.createObjectStore("tags", { keyPath: "id" });
        tagStore.createIndex("title", "title", { unique: true });
      }

      const ensureCardIndexes = (cardStore) => {
        if (!cardStore.indexNames.contains("deck")) {
          cardStore.createIndex("deck", "deck", { unique: false });
        }
        if (!cardStore.indexNames.contains("deckId")) {
          cardStore.createIndex("deckId", "deckId", { unique: false });
        }
        if (!cardStore.indexNames.contains("nextReview")) {
          cardStore.createIndex("nextReview", "meta.nextReview", { unique: false });
        }
        if (!cardStore.indexNames.contains("deckNextReview")) {
          cardStore.createIndex("deckNextReview", ["deck", "meta.nextReview"], { unique: false });
        }
        if (!cardStore.indexNames.contains("quoteId")) {
          cardStore.createIndex("quoteId", "links.quoteId", { unique: false });
        }
        if (!cardStore.indexNames.contains("order")) {
          cardStore.createIndex("order", "order", { unique: false });
        }
        if (!cardStore.indexNames.contains("createdAt")) {
          cardStore.createIndex("createdAt", "createdAt", { unique: false });
        }
      };

      if (!db.objectStoreNames.contains("cards")) {
        const cardStore = db.createObjectStore("cards", { keyPath: "id" });
        ensureCardIndexes(cardStore);
      } else if (tx) {
        ensureCardIndexes(tx.objectStore("cards"));
      }

      if (!db.objectStoreNames.contains("decks")) {
        const deckStore = db.createObjectStore("decks", { keyPath: "id" });
        deckStore.createIndex("subject", "subject", { unique: false });
        deckStore.createIndex("parentId", "parentId", { unique: false });
        deckStore.createIndex("createdAt", "createdAt", { unique: false });
      }

      for (const storeName of ["nodes", "quotes", "cues", "decks", "cards"]) {
        if (db.objectStoreNames.contains(storeName)) {
          const store = tx.objectStore(storeName);
          if (!store.indexNames.contains("subjectId")) store.createIndex("subjectId", "subjectId", { unique: false });
        }
      }

      if (!db.objectStoreNames.contains("subjects")) {
        const subjectsStore = db.createObjectStore("subjects", { keyPath: "id" });
        subjectsStore.createIndex("key", "key", { unique: true });
        subjectsStore.createIndex("keyNorm", "keyNorm", { unique: true });
        subjectsStore.createIndex("name", "name", { unique: false });
        subjectsStore.createIndex("level", "level", { unique: false });
        subjectsStore.createIndex("order", "order", { unique: false });
        // Existing subject rows are rebuilt at startup by
        // ensureSubjectIdentity(), so this store starts empty on an upgrade.
      }

      if (!db.objectStoreNames.contains("heaps")) {
        const heapStore = db.createObjectStore("heaps", { keyPath: "id" });
        heapStore.createIndex("updatedAt", "updatedAt", { unique: false });
      }

      if (!db.objectStoreNames.contains("tasks")) {
        const taskStore = db.createObjectStore("tasks", { keyPath: "id" });
        taskStore.createIndex("done", "done", { unique: false });
        taskStore.createIndex("dueDate", "dueDate", { unique: false });
        taskStore.createIndex("subjectId", "subjectId", { unique: false });
        taskStore.createIndex("createdAt", "createdAt", { unique: false });
      }

      if (!db.objectStoreNames.contains("commitments")) {
        const commitmentStore = db.createObjectStore("commitments", { keyPath: "id" });
        commitmentStore.createIndex("subjectId", "subjectId", { unique: false });
        commitmentStore.createIndex("createdAt", "createdAt", { unique: false });
      }

      // STUB: personal journal entries live in IndexedDB for now. The planned
      // storage overhaul moves user-owned data to the PC/file system; keep this
      // store thin and replace the journal accessors (not the UI) when it lands.
      if (!db.objectStoreNames.contains("journals")) {
        const journalStore = db.createObjectStore("journals", { keyPath: "id" });
        journalStore.createIndex("createdAt", "createdAt", { unique: false });
        journalStore.createIndex("updatedAt", "updatedAt", { unique: false });
        journalStore.createIndex("insight", "insight", { unique: false });
      }
      if (!db.objectStoreNames.contains("activityEvents")) {
        const activityStore = db.createObjectStore("activityEvents", { keyPath: "id" });
        activityStore.createIndex("day", "day", { unique: false });
        activityStore.createIndex("kind", "kind", { unique: false });
        activityStore.createIndex("occurredAt", "occurredAt", { unique: false });
      }
      if (!db.objectStoreNames.contains("learningEvidence")) {
        const evidenceStore = db.createObjectStore("learningEvidence", { keyPath: "id" });
        evidenceStore.createIndex("occurredAt", "occurredAt", { unique: false });
        evidenceStore.createIndex("sessionId", "sessionId", { unique: false });
        evidenceStore.createIndex("targetId", "targetId", { unique: false });
      }
      if (!db.objectStoreNames.contains("learnerProfiles")) {
        db.createObjectStore("learnerProfiles", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("examQuestions")) {
        const questionStore = db.createObjectStore("examQuestions", { keyPath: "id" });
        questionStore.createIndex("subjectId", "context.subjectId", { unique: false });
        questionStore.createIndex("paperId", "context.paperId", { unique: false });
        questionStore.createIndex("status", "status", { unique: false });
        questionStore.createIndex("updatedAt", "updatedAt", { unique: false });
        questionStore.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains("examQuestionAttempts")) {
        const attemptStore = db.createObjectStore("examQuestionAttempts", { keyPath: "id" });
        attemptStore.createIndex("questionId", "target.id", { unique: false });
        attemptStore.createIndex("occurredAt", "occurredAt", { unique: false });
        attemptStore.createIndex("sessionId", "sessionId", { unique: false });
        attemptStore.createIndex("mode", "attempt.mode", { unique: false });
      }
      if (!db.objectStoreNames.contains("learningSessions")) {
        const sessionStore = db.createObjectStore("learningSessions", { keyPath: "id" });
        sessionStore.createIndex("planId", "planId", { unique: false });
        sessionStore.createIndex("status", "status", { unique: false });
        sessionStore.createIndex("updatedAt", "updatedAt", { unique: false });
        sessionStore.createIndex("createdAt", "createdAt", { unique: false });
      }
      const revisionStore = db.objectStoreNames.contains("schedulerPlanRevisions")
        ? tx.objectStore("schedulerPlanRevisions")
        : db.createObjectStore("schedulerPlanRevisions", { keyPath: "id" });
      // Revision IDs are authoritative across devices. Two offline replicas may
      // legitimately create the same per-series sequence number; keep both and
      // surface that collision to the learner rather than rejecting one snapshot.
      if (revisionStore.indexNames.contains("seriesRevision")) {
        if (revisionStore.index("seriesRevision").unique) {
          revisionStore.deleteIndex("seriesRevision");
          revisionStore.createIndex("seriesRevision", ["seriesKey", "revisionNumber"], { unique: false });
        }
      } else {
        revisionStore.createIndex("seriesRevision", ["seriesKey", "revisionNumber"], { unique: false });
      }
      if (!revisionStore.indexNames.contains("subjectCreatedAt")) {
        revisionStore.createIndex("subjectCreatedAt", ["subjectId", "createdAt"], { unique: false });
      }
      if (!revisionStore.indexNames.contains("createdAt")) {
        revisionStore.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains("topics")) {
        const topicStore = db.createObjectStore("topics", { keyPath: "id" });
        topicStore.createIndex("subjectId", "subjectId", { unique: false });
        topicStore.createIndex("status", "status", { unique: false });
        topicStore.createIndex("subjectStatus", ["subjectId", "status"], { unique: false });
        topicStore.createIndex("updatedAt", "updatedAt", { unique: false });
      }
      if (!db.objectStoreNames.contains("topicRevisionEvents")) {
        const eventStore = db.createObjectStore("topicRevisionEvents", { keyPath: "id" });
        eventStore.createIndex("topicId", "topicId", { unique: false });
        eventStore.createIndex("subjectId", "subjectId", { unique: false });
        eventStore.createIndex("occurredAt", "occurredAt", { unique: false });
        eventStore.createIndex("topicOccurredAt", ["topicId", "occurredAt"], { unique: false });
      }
      if (!db.objectStoreNames.contains("learningTargets")) {
        const targetStore = db.createObjectStore("learningTargets", { keyPath: "id" });
        targetStore.createIndex("subjectId", "subjectId", { unique: false });
        targetStore.createIndex("kind", "kind", { unique: false });
        targetStore.createIndex("status", "status", { unique: false });
        targetStore.createIndex("updatedAt", "updatedAt", { unique: false });
      }
      if (!db.objectStoreNames.contains("learningTargetLinks")) {
        const linkStore = db.createObjectStore("learningTargetLinks", { keyPath: "id" });
        linkStore.createIndex("targetId", "targetId", { unique: false });
        linkStore.createIndex("practiceItemKey", "practiceItemKey", { unique: false });
        linkStore.createIndex("relationship", "relationship", { unique: false });
        linkStore.createIndex("dimension", "dimension", { unique: false });
        linkStore.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains("learningTargetPrerequisites")) {
        const prerequisiteStore = db.createObjectStore("learningTargetPrerequisites", { keyPath: "id" });
        prerequisiteStore.createIndex("subjectId", "subjectId", { unique: false });
        prerequisiteStore.createIndex("prerequisiteTargetId", "prerequisiteTargetId", { unique: false });
        prerequisiteStore.createIndex("dependentTargetId", "dependentTargetId", { unique: false });
        prerequisiteStore.createIndex("status", "status", { unique: false });
        prerequisiteStore.createIndex("updatedAt", "updatedAt", { unique: false });
      }
      if (!db.objectStoreNames.contains("assessments")) {
        const assessmentStore = db.createObjectStore("assessments", { keyPath: "id" });
        assessmentStore.createIndex("subjectId", "subjectId", { unique: false });
        assessmentStore.createIndex("assessmentDate", "assessmentDate", { unique: false });
        assessmentStore.createIndex("status", "status", { unique: false });
        assessmentStore.createIndex("subjectDate", ["subjectId", "assessmentDate"], { unique: false });
      }
      if (!db.objectStoreNames.contains("syncOutbox")) db.createObjectStore("syncOutbox", { keyPath: "key" });
      if (!db.objectStoreNames.contains("syncMeta")) db.createObjectStore("syncMeta", { keyPath: "key" });
      if (!db.objectStoreNames.contains("syncState")) db.createObjectStore("syncState", { keyPath: "key" });
      if (!db.objectStoreNames.contains("syncConflicts")) db.createObjectStore("syncConflicts", { keyPath: "key" });
      if (!db.objectStoreNames.contains("syncSnapshotRecords")) {
        const snapshotStore = db.createObjectStore("syncSnapshotRecords", { keyPath: "key" });
        snapshotStore.createIndex("snapshotId", "snapshotId", { unique: false });
      }
    };

    request.onsuccess = (e) => {
      db = e.target.result;
      activeDBName = requestedName;
      db.onversionchange = () => {
        const opened = db;
        try { opened?.close(); } catch {}
        if (db === opened) {
          db = null;
          activeDBName = null;
        }
      };
      if (!db.objectStoreNames.contains("syncState")) {
        resolve(db);
        return;
      }
      const tx = db.transaction("syncState", "readwrite");
      const state = tx.objectStore("syncState");
      const trackingRequest = state.get("activityTrackingStartedAt");
      trackingRequest.onsuccess = () => {
        if (!trackingRequest.result) {
          const startedAt = Date.now();
          state.put({
            key: "activityTrackingStartedAt",
            value: startedAt,
            updatedAt: startedAt
          });
        }
      };
      tx.oncomplete = () => resolve(db);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Unable to initialise activity tracking metadata"));
    };

    request.onerror = (e) => {
        console.error("IndexedDB failed:", e);
        reject(request.error || e);
    };
    request.onblocked = () => {
      console.warn("[WORKSPACE] Database opening is waiting for another NeuroNet tab to release its connection.");
    };
  });
}

export function addNode(node) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const record = {
      ...node,
      id: node.id || crypto.randomUUID()
    };
    if (record.type === "analysis" || record.type === "cue") promoteStudyPriority(record);
    promoteTags(record);

    const tx = mutationTransaction("nodes");
    const store = tx.objectStore("nodes");
    queueSyncUpsert(tx, "nodes", record);
    const req = store.put(record);

    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert", store: "nodes", ids: [record.id] });
      resolve(record);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function addNodes(nodes) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const records = (nodes || []).map((node) => {
      const record = {
        ...node,
        id: node.id || crypto.randomUUID()
      };
      if (record.type === "analysis" || record.type === "cue") promoteStudyPriority(record);
      promoteTags(record);
      return record;
    });

    const tx = mutationTransaction("nodes");
    const store = tx.objectStore("nodes");

    for (const record of records) {
      store.put(record);
      queueSyncUpsert(tx, "nodes", record);
    }

    tx.oncomplete = () => {
      emitDBChange({ type: "bulk-upsert", store: "nodes", ids: records.map((record) => record.id) });
      resolve(records);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getAllNodes() {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("nodes", "readonly");
    const req = tx.objectStore("nodes").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

// ========== MEMORY (DUE QUERIES) ==========

export function getDueQuotesForSubject(subject, { now = Date.now(), limit = 200 } = {}) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("quotes", "readonly");
    const store = tx.objectStore("quotes");

    let index;
    try {
      index = store.index("subjectNextReview");
    } catch (error) {
      // Fallback: scan subject quotes once
      const subjectIndex = store.index("subject");
      const reqAll = subjectIndex.getAll(subject);
      reqAll.onsuccess = () => {
        const all = reqAll.result || [];
        const due = all.filter((q) => (q?.meta?.nextReview ?? 0) <= now);
        resolve(due.slice(0, limit));
      };
      reqAll.onerror = () => reject(reqAll.error);
      tx.onerror = () => reject(tx.error);
      return;
    }

    const range = IDBKeyRange.bound([subject, 0], [subject, now]);
    const results = [];
    const req = index.openCursor(range);

    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (!cursor || results.length >= limit) {
        resolve(results);
        return;
      }
      results.push(cursor.value);
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getDueAnalysisNodesForSubject(subject, { now = Date.now(), limit = 200 } = {}) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("nodes", "readonly");
    const store = tx.objectStore("nodes");

    let index;
    try {
      index = store.index("subjectTypeNextReview");
    } catch (error) {
      // Fallback: scan analyses for subject once
      getAnalysisNodesForSubject(subject).then((nodes) => {
        const due = (nodes || []).filter((n) => (n?.meta?.nextReview ?? 0) <= now);
        resolve(due.slice(0, limit));
      }).catch(reject);
      return;
    }

    const range = IDBKeyRange.bound([subject, "analysis", 0], [subject, "analysis", now]);
    const results = [];
    const req = index.openCursor(range);

    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (!cursor || results.length >= limit) {
        resolve(results);
        return;
      }
      results.push(cursor.value);
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getNode(id) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }
    if (id == null || id === "") {
      resolve(null);
      return;
    }

    const tx = db.transaction("nodes", "readonly");
    const req = tx.objectStore("nodes").get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function deleteNode(id) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = mutationTransaction("nodes");
    const store = tx.objectStore("nodes");
    queueSyncDelete(tx, "nodes", id);
    const req = store.delete(id);

    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "delete", store: "nodes", ids: [id] });
      resolve(id);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function clearNodes() {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = mutationTransaction("nodes");
    const store = tx.objectStore("nodes");
    queueSyncClear(tx, "nodes", store);
    const req = store.clear();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "nodes" });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ========== QUOTE STORE OPERATIONS ==========

/**
 * Add or update a quote node
 */
export function addQuote(quote) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const record = {
      ...quote,
      id: quote.id || crypto.randomUUID(),
      type: "quote",
      priority: Number.isFinite(Number(quote.priority)) ? Math.min(5, Math.max(1, Number(quote.priority))) : 3
    };
    promoteTags(record);

    const tx = mutationTransaction("quotes");
    const store = tx.objectStore("quotes");
    queueSyncUpsert(tx, "quotes", record);
    const req = store.put(record);

    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-quote", ids: [record.id] });
      resolve(record);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * Add multiple quotes
 */
export function addQuotes(quotes) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const records = (quotes || []).map((quote) => ({
      ...quote,
      id: quote.id || crypto.randomUUID(),
      type: "quote"
    }));
    records.forEach(promoteTags);

    const tx = mutationTransaction("quotes");
    const store = tx.objectStore("quotes");

    for (const record of records) {
      store.put(record);
      queueSyncUpsert(tx, "quotes", record);
    }

    tx.oncomplete = () => {
      emitDBChange({ type: "bulk-upsert-quote", ids: records.map((r) => r.id) });
      resolve(records);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * Get all quotes
 */
export function getAllQuotes() {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("quotes", "readonly");
    const req = tx.objectStore("quotes").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Get quote by ID
 */
export function getQuote(id) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("quotes", "readonly");
    const req = tx.objectStore("quotes").get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Get all quotes for a source
 */
export function getQuotesForSource(sourceId) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("quotes", "readonly");
    const store = tx.objectStore("quotes");
    const index = store.index("sourceId");
    const req = index.getAll(sourceId);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Get all quotes for a subject
 */
export function getQuotesForSubject(subject) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("quotes", "readonly");
    const store = tx.objectStore("quotes");
    const index = store.index("subject");
    const req = index.getAll(subject);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Delete a quote
 */
export function deleteQuote(id) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = mutationTransaction("quotes");
    const store = tx.objectStore("quotes");
    queueSyncDelete(tx, "quotes", id);
    const req = store.delete(id);

    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "delete-quote", ids: [id] });
      resolve(id);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function clearQuotes() {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = mutationTransaction("quotes");
    const store = tx.objectStore("quotes");
    queueSyncClear(tx, "quotes", store);
    const req = store.clear();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "quotes" });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ========== QUOTE SEARCH & DUPLICATE DETECTION ==========

/**
 * Find an existing quote by sourceId + start + end position
 * Used to prevent duplicate quote nodes for the same text position
 */
export async function findExistingQuote(sourceId, start, end) {
  const quotes = await getQuotesForSource(sourceId);
  return quotes.find(q =>
    Number(q.link?.start) === Number(start) &&
    Number(q.link?.end) === Number(end)
  ) || null;
}

/**
 * Find an existing quote by its text content and source (fuzzy match)
 */
export async function findExistingQuoteByText(sourceId, quoteText) {
  if (!quoteText) return null;
  const quotes = await getQuotesForSource(sourceId);
  const normalized = (text) => text?.toLowerCase().replace(/\s+/g, " ").trim() || "";
  const target = normalized(quoteText);

  return quotes.find(q => normalized(q.quote) === target) || null;
}

// ========== ANALYSIS NODES (stored in nodes) ==========

/**
 * Get all analysis nodes for a subject
 */
export function getAnalysisNodesForSubject(subject) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("nodes", "readonly");
    const store = tx.objectStore("nodes");

    let index;
    try {
      index = store.index("subjectType");
    } catch (error) {
      // Fallback for older DBs: scan all nodes once
      getAllNodes()
        .then((nodes) => resolve((nodes || []).filter((n) => n.type === "analysis" && n.subject === subject)))
        .catch(reject);
      return;
    }

    const req = index.getAll(IDBKeyRange.only([subject, "analysis"]));
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

// ========== BIDIRECTIONAL LINKING UTILITIES ==========

/**
 * Add analysis ID to a quote's analysisNodeIds
 */
export async function linkAnalysisToQuote(quoteId, analysisId) {
  const quote = await getQuote(quoteId);
  if (!quote) throw new Error(`Quote ${quoteId} not found`);

  if (!quote.meta) quote.meta = {};
  if (!quote.meta.analysisNodeIds) quote.meta.analysisNodeIds = [];

  if (!quote.meta.analysisNodeIds.includes(analysisId)) {
    quote.meta.analysisNodeIds.push(analysisId);
  }
  quote.updatedAt = Date.now();

  // Also update analysis.quoteRefs to maintain bidirectional consistency
  const analysis = await getNode(analysisId);
  if (analysis) {
    if (!analysis.quoteRefs) analysis.quoteRefs = [];
    if (!analysis.quoteRefs.some(ref => ref.quoteId === quoteId)) {
      // FIX: Include all necessary fields from quote node, not just basic info
      const priority = quote.priority ? Math.min(5, Math.max(1, Math.round(Number(quote.priority)))) : 3;
      analysis.quoteRefs.push({
        quoteId: quote.id,
        section: quote.section || "",
        quote: quote.quote || "",
        sourceId: quote.link?.sourceId,
        start: Number.isFinite(Number(quote.link?.start)) ? Number(quote.link.start) : undefined,
        end: Number.isFinite(Number(quote.link?.end)) ? Number(quote.link.end) : undefined,
        priority
      });
      analysis.updatedAt = Date.now();
      await addNode(analysis);
    }
  }

  return addQuote(quote);
}

/**
 * Remove analysis ID from a quote's analysisNodeIds
 */
export async function unlinkAnalysisFromQuote(quoteId, analysisId) {
  const quote = await getQuote(quoteId);
  if (!quote) throw new Error(`Quote ${quoteId} not found`);

  if (quote.meta?.analysisNodeIds) {
    quote.meta.analysisNodeIds = quote.meta.analysisNodeIds.filter(id => id !== analysisId);
  }
  quote.updatedAt = Date.now();

  // Also update analysis.quoteRefs to maintain bidirectional consistency
  const analysis = await getNode(analysisId);
  if (analysis && analysis.quoteRefs) {
    analysis.quoteRefs = analysis.quoteRefs.filter(ref => ref.quoteId !== quoteId);
    analysis.updatedAt = Date.now();
    await addNode(analysis);
  }

  return addQuote(quote);
}

/**
 * Get all analysis nodes that reference a quote
 */
export async function getAnalysesReferencingQuote(quoteId) {
  const allNodes = await getAllNodes();
  const quote = await getQuote(quoteId);

  // Get analysis IDs from both sides of the relationship
  const idsFromQuoteMeta = new Set(quote?.meta?.analysisNodeIds || []);

  // Check quoteRefs in analysis nodes
  const idsFromQuoteRefs = new Set();
  const analysesWithRefs = allNodes.filter(node =>
    node.type === "analysis" &&
    node.quoteRefs?.some(ref => {
      if (ref.quoteId === quoteId) {
        idsFromQuoteRefs.add(node.id);
        return true;
      }
      return false;
    })
  );

  // Merge both sets of IDs
  const allAnalysisIds = new Set([...idsFromQuoteMeta, ...idsFromQuoteRefs]);

  // Return full analysis nodes
  return allNodes.filter(node =>
    node.type === "analysis" && allAnalysisIds.has(node.id)
  );
}

/**
 * Get all quotes referenced by an analysis node
 */
export async function getQuotesReferencedByAnalysis(analysisId) {
  const analysis = await getNode(analysisId);
  if (!analysis || !analysis.quoteRefs) return [];

  const quotes = [];
  for (const ref of analysis.quoteRefs) {
    const quote = await getQuote(ref.quoteId);
    if (quote) quotes.push(quote);
  }
  return quotes;
}

// ========== CUE STORE OPERATIONS ==========

function cueStoreExists() {
  return db && db.objectStoreNames.contains("cues");
}

export function addCue(cue) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }
    if (!cueStoreExists()) {
      reject(new Error("Cues store not available"));
      return;
    }

    const record = {
      ...cue,
      id: cue.id || crypto.randomUUID(),
      type: "cue",
      createdAt: cue.createdAt || Date.now(),
      updatedAt: cue.updatedAt || Date.now()
    };
    promoteStudyPriority(record);
    promoteTags(record);

    const tx = mutationTransaction("cues");
    const store = tx.objectStore("cues");
    queueSyncUpsert(tx, "cues", record);
    const req = store.put(record);

    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-cue", ids: [record.id] });
      resolve(record);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function addCues(cues) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }
    if (!cueStoreExists()) {
      resolve([]);
      return;
    }

    const records = (cues || []).map((cue) => {
      const record = {
        ...cue,
        id: cue.id || crypto.randomUUID(),
        type: "cue"
      };
      promoteStudyPriority(record);
      promoteTags(record);
      return record;
    });

    const tx = mutationTransaction("cues");
    const store = tx.objectStore("cues");

    for (const record of records) {
      store.put(record);
      queueSyncUpsert(tx, "cues", record);
    }

    tx.oncomplete = () => {
      emitDBChange({ type: "bulk-upsert-cue", ids: records.map((r) => r.id) });
      resolve(records);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getAllCues() {
  return new Promise((resolve, reject) => {
    if (!db || !cueStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("cues", "readonly");
    const req = tx.objectStore("cues").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getCue(id) {
  return new Promise((resolve, reject) => {
    if (!db || !cueStoreExists()) {
      resolve(null);
      return;
    }

    const tx = db.transaction("cues", "readonly");
    const req = tx.objectStore("cues").get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function deleteCue(id) {
  return new Promise((resolve, reject) => {
    if (!db || !cueStoreExists()) {
      resolve(id);
      return;
    }

    const tx = mutationTransaction("cues");
    const store = tx.objectStore("cues");
    queueSyncDelete(tx, "cues", id);
    const req = store.delete(id);

    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "delete-cue", ids: [id] });
      resolve(id);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function clearCues() {
  return new Promise((resolve, reject) => {
    if (!db || !cueStoreExists()) {
      resolve();
      return;
    }

    const tx = mutationTransaction("cues");
    const store = tx.objectStore("cues");
    queueSyncClear(tx, "cues", store);
    const req = store.clear();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "cues" });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getCuesForQuote(quoteId) {
  return new Promise((resolve, reject) => {
    if (!db || !cueStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("cues", "readonly");
    const store = tx.objectStore("cues");
    const index = store.index("quoteId");
    const req = index.getAll(quoteId);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getCuesForAnalysis(analysisId) {
  return new Promise((resolve, reject) => {
    if (!db || !cueStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("cues", "readonly");
    const store = tx.objectStore("cues");
    const index = store.index("analysisId");
    const req = index.getAll(analysisId);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getCuesForSubject(subject) {
  return new Promise((resolve, reject) => {
    if (!db || !cueStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("cues", "readonly");
    const store = tx.objectStore("cues");
    const index = store.index("subject");
    const req = index.getAll(subject);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function updateCueLinks(cueId, quoteId, analysisId) {
  return new Promise((resolve, reject) => {
    if (!db || !cueStoreExists()) {
      reject(new Error("Cues store not available"));
      return;
    }

    const tx = mutationTransaction("cues");
    const store = tx.objectStore("cues");
    const req = store.get(cueId);

    req.onsuccess = () => {
      const cue = req.result;
      if (!cue) {
        reject(new Error(`Cue ${cueId} not found`));
        return;
      }
      cue.quoteId = quoteId;
      cue.analysisId = analysisId || null;
      cue.updatedAt = Date.now();
      store.put(cue);
      queueSyncUpsert(tx, "cues", cue);
      tx.oncomplete = () => {
        emitDBChange({ type: "upsert-cue", ids: [cueId] });
        resolve(cue);
      };
    };
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ========== CARD STORE OPERATIONS ==========
//
// Cards are the unit of study. A card owns its front/back, deck/topic, tags,
// priority, stable order, and SRS state. It may link to a legacy quote/cue or
// analysis, but those links are optional context; they do not create the card.

function cardStoreExists() {
  return db && db.objectStoreNames.contains("cards");
}

function normalizeDeckPath(card = {}) {
  const rawPath = Array.isArray(card.deckPath)
    ? card.deckPath
    : Array.isArray(card.meta?.hierarchyPath)
      ? card.meta.hierarchyPath
      : [];
  let deckPath = rawPath
    .map((part) => String(part || "").trim())
    .filter(Boolean);
  let deck = String(card.deck || card.subject || deckPath[0] || "").trim();
  if (!deck && deckPath.length > 0) deck = deckPath[0];
  if (deck && deckPath[0] !== deck) {
    deckPath = [deck, ...deckPath.filter((part) => part !== deck)];
  }
  if (!deckPath.length && deck) deckPath = [deck];
  return { deck, deckPath };
}

function normalizeCardTags(tags = []) {
  return [...new Set(
    (Array.isArray(tags) ? tags : [])
      .map((tag) => String(tag || "").trim())
      .filter(Boolean)
  )];
}

// Schema 10: explicit importance is a first-class field on analyses and cues,
// the same way it already is on cards and quotes. A missing value means
// "inherit from links", so nothing is defaulted here — inventing a 3 would
// make every inherited item look manually rated.
function normalizeStudyPriority(value) {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(5, Math.max(1, Math.round(n)));
}

function promoteStudyPriority(record) {
  const priority = normalizeStudyPriority(record.priority ?? record.meta?.priority);
  if (priority) record.priority = priority;
  else delete record.priority;
  if (record.meta && typeof record.meta === "object" && "priority" in record.meta) {
    const meta = { ...record.meta };
    delete meta.priority;
    record.meta = meta;
  }
  return record;
}

// Tags are a first-class field on every study record, not metadata. Cards were
// normalized first; this folds the older `meta.tags` location in for nodes,
// quotes and cues so there is exactly one place to read and write them.
export function promoteTags(record) {
  if (!record || typeof record !== "object") return record;
  const merged = [
    ...(Array.isArray(record.tags) ? record.tags : []),
    ...(Array.isArray(record.meta?.tags) ? record.meta.tags : [])
  ];
  const tags = [...new Set(merged.map((tag) => String(tag || "").trim()).filter(Boolean))];
  if (tags.length) record.tags = tags;
  else delete record.tags;
  if (record.meta && typeof record.meta === "object" && "tags" in record.meta) {
    const meta = { ...record.meta };
    delete meta.tags;
    record.meta = meta;
  }
  return record;
}

function normalizeCardRecord(card = {}) {
  const now = Date.now();
  const { deck, deckPath } = normalizeDeckPath(card);
  const meta = { ...(card.meta || {}) };
  // These fields moved out of metadata when cards became first-class.
  delete meta.tags;
  delete meta.hierarchyPath;
  delete meta.deckOrder;
  if (!Number.isFinite(Number(meta.nextReview))) meta.nextReview = 0;
  if (!Number.isFinite(Number(meta.interval))) meta.interval = 1;
  if (!Number.isFinite(Number(meta.ease))) meta.ease = 2.5;
  if (!Number.isFinite(Number(meta.repetitions))) meta.repetitions = 0;
  if (!Number.isFinite(Number(meta.confidence))) meta.confidence = 0.8;

  const priority = Number.isFinite(Number(card.priority))
    ? Math.min(5, Math.max(1, Number(card.priority)))
    : 3;
  const order = Number.isFinite(Number(card.order)) ? Number(card.order) : now;
  const tags = normalizeCardTags([
    ...(Array.isArray(card.tags) ? card.tags : []),
    ...(Array.isArray(card.meta?.tags) ? card.meta.tags : [])
  ]);
  const topicIds = [...new Set(
    (Array.isArray(card.topicIds) ? card.topicIds : [])
      .map((id) => String(id || "").trim())
      .filter(Boolean)
  )];

  const links = {};
  if (card.links && typeof card.links === "object") {
    for (const key of ["quoteId", "cueId", "analysisId", "nodeId", "sourceId"]) {
      if (card.links[key]) links[key] = card.links[key];
    }
  }

  return {
    ...card,
    id: card.id || crypto.randomUUID(),
    type: "card",
    front: String(card.front || "").trim(),
    back: String(card.back || "").trim(),
    deck,
    // Canonical folder. `deck` above is the subject string and is kept for
    // legacy readers until the deck UI ships.
    deckId: card.deckId ? String(card.deckId) : null,
    deckPath,
    tags,
    topicIds,
    priority,
    order,
    meta,
    links,
    origin: card.origin || "manual",
    createdAt: Number(card.createdAt) || now,
    updatedAt: Number(card.updatedAt) || now
  };
}

async function validateCardTopicAssociations(record) {
  const topicIds = Array.isArray(record?.topicIds) ? record.topicIds : [];
  if (!topicIds.length) return;
  const subjectId = String(record.subjectId || "").trim();
  if (!subjectId) throw new Error("Topic-linked Memory cards must belong to a subject.");
  const topics = await getAllTopics();
  const byId = new Map(topics.map((topic) => [String(topic.id), topic]));
  for (const topicId of topicIds) {
    const topic = byId.get(String(topicId));
    if (!topic) throw new Error(`Memory card references missing topic: ${topicId}`);
    if (String(topic.subjectId) !== subjectId) {
      throw new Error(`Memory card topic ${topicId} belongs to a different subject.`);
    }
  }
}

export async function addCard(card, options = {}) {
  if (!db || !cardStoreExists()) {
    throw new Error("Cards store not available");
  }

  const record = normalizeCardRecord(card);
  if (!record.front || !record.back) {
    throw new Error("Card requires both a front and a back");
  }
  await assignDeckIdsToCards([record]);
  await validateCardTopicAssociations(record);

  return new Promise((resolve, reject) => {
    const tx = mutationTransaction("cards");
    const store = tx.objectStore("cards");
    const existing = store.get(record.id);
    existing.onsuccess = () => {
      if (!existing.result) queueActivityEvent(tx, "card-created", record.id);
      else if (cardContentChanged(existing.result, record)) queueActivityEvent(tx, "card-revised", record.id);
      if (options.activity === "review") queueActivityEvent(tx, "card-reviewed", record.id, Date.now(), false);
    };
    queueSyncUpsert(tx, "cards", record);
    const req = store.put(record);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-card", ids: [record.id] });
      resolve(record);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function addCards(cards) {
  if (!db || !cardStoreExists()) {
    return [];
  }

  const records = (cards || [])
    .map(normalizeCardRecord)
    .filter((record) => record.front && record.back);

  if (records.length === 0) {
    return [];
  }
  await assignDeckIdsToCards(records);
  await Promise.all(records.map(validateCardTopicAssociations));

  return new Promise((resolve, reject) => {
    const tx = mutationTransaction("cards");
    const store = tx.objectStore("cards");
    for (const record of records) {
      const existing = store.get(record.id);
      existing.onsuccess = () => {
        if (!existing.result) queueActivityEvent(tx, "card-created", record.id);
        else if (cardContentChanged(existing.result, record)) queueActivityEvent(tx, "card-revised", record.id);
      };
      store.put(record);
      queueSyncUpsert(tx, "cards", record);
    }

    tx.oncomplete = () => {
      emitDBChange({ type: "bulk-upsert-card", ids: records.map((record) => record.id) });
      resolve(records);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getAllCards() {
  return new Promise((resolve, reject) => {
    if (!db || !cardStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("cards", "readonly");
    const req = tx.objectStore("cards").getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getCard(id) {
  return new Promise((resolve, reject) => {
    if (!db || !cardStoreExists()) {
      resolve(null);
      return;
    }

    const tx = db.transaction("cards", "readonly");
    const req = tx.objectStore("cards").get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getCardsForDeck(deck) {
  return new Promise((resolve, reject) => {
    if (!db || !cardStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("cards", "readonly");
    const store = tx.objectStore("cards");
    const req = store.index("deck").getAll(deck);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getDueCardsForDeck(deck, { now = Date.now(), limit = 200 } = {}) {
  return new Promise((resolve, reject) => {
    if (!db || !cardStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("cards", "readonly");
    const store = tx.objectStore("cards");

    const scanDeck = () => {
      const reqAll = store.index("deck").getAll(deck);
      reqAll.onsuccess = () => {
        const due = (reqAll.result || []).filter((card) => (card?.meta?.nextReview ?? 0) <= now);
        resolve(due.slice(0, limit));
      };
      reqAll.onerror = () => reject(reqAll.error);
      tx.onerror = () => reject(tx.error);
    };

    let index;
    try {
      index = store.index("deckNextReview");
    } catch (error) {
      scanDeck();
      return;
    }

    const range = IDBKeyRange.bound([deck, 0], [deck, now]);
    const results = [];
    const req = index.openCursor(range);
    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (!cursor || results.length >= limit) {
        resolve(results);
        return;
      }
      results.push(cursor.value);
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getCardsForQuote(quoteId) {
  return new Promise((resolve, reject) => {
    if (!db || !cardStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("cards", "readonly");
    const req = tx.objectStore("cards").index("quoteId").getAll(quoteId);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function deleteCard(id) {
  return new Promise((resolve, reject) => {
    if (!db || !cardStoreExists()) {
      resolve(id);
      return;
    }

    const tx = mutationTransaction("cards");
    queueSyncDelete(tx, "cards", id);
    const req = tx.objectStore("cards").delete(id);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "delete-card", ids: [id] });
      resolve(id);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function deleteCardsForDeck(deck) {
  const cards = await getCardsForDeck(deck);
  for (const card of cards) {
    await deleteCard(card.id);
  }
  return cards.length;
}

export function clearCards() {
  return new Promise((resolve, reject) => {
    if (!db || !cardStoreExists()) {
      resolve();
      return;
    }

    const tx = mutationTransaction("cards");
    const store = tx.objectStore("cards");
    queueSyncClear(tx, "cards", store);
    const req = store.clear();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "cards" });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getCardsForDeckId(deckId) {
  return new Promise((resolve, reject) => {
    if (!db || !cardStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("cards", "readonly");
    const req = tx.objectStore("cards").index("deckId").getAll(deckId);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

// ========== DECKS ==========
//
// A deck is a canonical, nestable folder inside a subject. It owns cards by
// reference (`card.deckId`); cards are never copied into decks. Heaps are a
// separate, non-owning study layer.
//
// The legacy `card.deck` string still carries the subject name. During the
// transition, cards without a deckId are collected into an "Unsorted" deck for
// their subject so navigation has a home for every card.

function deckStoreExists() {
  return db && db.objectStoreNames.contains("decks");
}

function normalizeDeckRecord(deck = {}) {
  const now = Date.now();
  const id = deck.id ? String(deck.id) : crypto.randomUUID();
  const parentId = deck.parentId && String(deck.parentId) !== id
    ? String(deck.parentId)
    : null;
  return {
    ...deck,
    id,
    type: "deck",
    name: String(deck.name || "").trim() || "Untitled Deck",
    subject: String(deck.subject || "").trim(),
    parentId,
    createdAt: Number(deck.createdAt) || now,
    updatedAt: Number(deck.updatedAt) || now
  };
}

export function addDeck(deck) {
  return new Promise((resolve, reject) => {
    if (!db || !deckStoreExists()) {
      reject(new Error("Decks store not available"));
      return;
    }

    const record = normalizeDeckRecord(deck);
    const tx = mutationTransaction("decks");
    queueSyncUpsert(tx, "decks", record);
    const req = tx.objectStore("decks").put(record);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-deck", ids: [record.id] });
      resolve(record);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function addDecks(decks) {
  return new Promise((resolve, reject) => {
    if (!db || !deckStoreExists()) {
      resolve([]);
      return;
    }

    const records = (decks || []).map(normalizeDeckRecord);
    if (records.length === 0) {
      resolve([]);
      return;
    }

    const tx = mutationTransaction("decks");
    const store = tx.objectStore("decks");
    for (const record of records) {
      store.put(record);
      queueSyncUpsert(tx, "decks", record);
    }

    tx.oncomplete = () => {
      emitDBChange({ type: "bulk-upsert-deck", ids: records.map((record) => record.id) });
      resolve(records);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getAllDecks() {
  return new Promise((resolve, reject) => {
    if (!db || !deckStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("decks", "readonly");
    const req = tx.objectStore("decks").getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getDeck(id) {
  return new Promise((resolve, reject) => {
    if (!db || !deckStoreExists()) {
      resolve(null);
      return;
    }

    const tx = db.transaction("decks", "readonly");
    const req = tx.objectStore("decks").get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getDecksForSubject(subject) {
  return new Promise((resolve, reject) => {
    if (!db || !deckStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("decks", "readonly");
    const req = tx.objectStore("decks").index("subject").getAll(String(subject || "").trim());
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function deleteDeckRecord(id) {
  return new Promise((resolve, reject) => {
    if (!db || !deckStoreExists()) {
      resolve(id);
      return;
    }

    const tx = mutationTransaction("decks");
    queueSyncDelete(tx, "decks", id);
    const req = tx.objectStore("decks").delete(id);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "delete-deck", ids: [id] });
      resolve(id);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function clearDecks() {
  return new Promise((resolve, reject) => {
    if (!db || !deckStoreExists()) {
      resolve();
      return;
    }

    const tx = mutationTransaction("decks");
    const store = tx.objectStore("decks");
    queueSyncClear(tx, "decks", store);
    const req = store.clear();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "decks" });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function findOrCreateUnsortedDeck(subject, subjectId = "") {
  const normalizedSubject = String(subject || "").trim();
  const decks = await getAllDecks().catch(() => []);
  const existing = decks.find((deck) => (
    !deck.parentId
    && deck.name === UNSORTED_DECK_NAME
    && (subjectId ? deck.subjectId === subjectId : String(deck.subject || "").trim() === normalizedSubject)
  ));
  if (existing) return existing;

  return addDeck({
    name: UNSORTED_DECK_NAME,
    subject: normalizedSubject,
    subjectId: subjectId || undefined,
    parentId: null
  });
}

async function assignDeckIdsToCards(cards) {
  if (!cards.length) return;
  const decks = await getAllDecks().catch(() => []);
  const knownDeckIds = new Set(decks.map((deck) => deck.id));
  const unsortedBySubject = new Map();
  for (const deck of decks) {
    if (!deck.parentId && deck.name === UNSORTED_DECK_NAME) {
      unsortedBySubject.set(String(deck.subject || "").trim(), deck.id);
    }
  }

  for (const card of cards) {
    if (card.deckId && knownDeckIds.has(card.deckId)) continue;
    const subject = String(card.deck || "").trim();
    let deckId = unsortedBySubject.get(subject);
    if (!deckId) {
      try {
        const created = await findOrCreateUnsortedDeck(subject);
        deckId = created.id;
        knownDeckIds.add(deckId);
        unsortedBySubject.set(subject, deckId);
      } catch (error) {
        console.warn("[DECKS] could not assign an Unsorted deck:", error);
        deckId = null;
      }
    }
    card.deckId = deckId || null;
  }
}

// Backfill deck membership for cards written before decks existed. Idempotent:
// cards with a live deckId are left untouched.
export async function ensureDeckMembership() {
  const cards = await getAllCards();
  const missingIds = new Set(cards.filter((card) => !card.deckId).map((card) => card.id));
  if (!missingIds.size) return { cardsAssigned: 0, decksCreated: 0 };

  const deckCountBefore = (await getAllDecks().catch(() => [])).length;
  await assignDeckIdsToCards(cards);
  const changed = cards.filter((card) => missingIds.has(card.id) && card.deckId);
  if (changed.length) await addCards(changed);
  const deckCountAfter = (await getAllDecks().catch(() => [])).length;
  return { cardsAssigned: changed.length, decksCreated: deckCountAfter - deckCountBefore };
}

// Pure tree helpers. Kept in this module so every surface (Library, Memory,
// Mindmap) builds the same forest from the same records.

export function sortDecksByCreated(decks = [], direction = "desc") {
  const sign = direction === "asc" ? 1 : -1;
  return [...decks].sort((a, b) => {
    const createdDiff = (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
    if (createdDiff !== 0) return createdDiff * sign;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
}

export function buildDeckForest(decks = [], { direction = "desc" } = {}) {
  const nodes = sortDecksByCreated(decks, direction).map((deck) => ({
    ...deck,
    children: []
  }));
  const byId = new Map(nodes.map((node) => [node.id, node]));

  // Break cycles before attaching. A malformed parent chain must not swallow
  // every deck in the subject.
  for (const node of nodes) {
    let parentId = node.parentId;
    const seen = new Set([node.id]);
    while (parentId && byId.has(parentId)) {
      if (seen.has(parentId)) {
        node.parentId = null;
        break;
      }
      seen.add(parentId);
      parentId = byId.get(parentId).parentId;
    }
  }

  const roots = [];
  for (const node of nodes) {
    const parent = node.parentId ? byId.get(node.parentId) : null;
    if (parent && parent !== node) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

export function flattenDeckTree(forest = []) {
  const out = [];
  const walk = (nodes, depth) => {
    for (const node of nodes) {
      out.push({ ...node, depth });
      walk(node.children || [], depth + 1);
    }
  };
  walk(forest, 0);
  return out;
}

export function getDeckDescendantIds(decks = [], deckId) {
  const id = String(deckId || "");
  if (!id) return [];
  // A deck that is not in the store has no descendants. Without this guard a
  // missing id would be echoed back with any decks whose parentId matches it.
  if (!decks.some((deck) => String(deck.id) === id)) return [];
  const childMap = new Map();
  for (const deck of decks) {
    const parentId = deck.parentId ? String(deck.parentId) : "";
    if (!parentId) continue;
    if (!childMap.has(parentId)) childMap.set(parentId, []);
    childMap.get(parentId).push(deck.id);
  }
  const out = [];
  const seen = new Set();
  const walk = (current) => {
    if (seen.has(current)) return;
    seen.add(current);
    out.push(current);
    for (const child of childMap.get(current) || []) walk(child);
  };
  walk(id);
  return out;
}

export function groupDecksBySubject(decks = [], { direction = "desc", subjectsByKey } = {}) {
  const groups = new Map();
  for (const deck of decks) {
    const subject = String(deck.subject || "").trim();
    if (!groups.has(subject)) groups.set(subject, []);
    groups.get(subject).push(deck);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, groupDecks]) => {
      const record = subjectsByKey?.get?.(key) || subjectsByKey?.[key];
      return {
        key,
        subjectId: record?.id || groupDecks[0]?.subjectId || "",
        subject: record?.name || key,
        level: record?.level || "",
        decks: buildDeckForest(groupDecks, { direction })
      };
    });
}

// ========== DECK DELETION ==========
//
// Deleting a deck is never silent. The caller confirms one of two modes:
//   move   - cards move to the parent deck (or the subject's Unsorted deck when
//            the deck is a root). Direct subdecks are reparented, so the subtree
//            survives.
//   delete - the whole subtree and every card inside it are removed.
//
// `describeDeckDeletion` is pure so the confirmation copy and the destructive
// operation always agree on the counts.

export function getDeckPath(decks = [], deckId) {
  const id = String(deckId || "");
  if (!id) return [];
  const byId = new Map(decks.map((deck) => [String(deck.id), deck]));
  const path = [];
  const seen = new Set();
  let current = byId.get(id);
  while (current && !seen.has(String(current.id))) {
    seen.add(String(current.id));
    path.unshift(String(current.name || ""));
    current = current.parentId ? byId.get(String(current.parentId)) : null;
  }
  return path;
}

export function describeDeckDeletion(decks = [], cards = [], deckId) {
  const id = String(deckId || "");
  const deck = decks.find((item) => String(item.id) === id);
  if (!deck) return null;

  const descendantDeckIds = getDeckDescendantIds(decks, id);
  const subtreeIds = new Set(descendantDeckIds);
  const subtreeCards = cards.filter((card) => subtreeIds.has(String(card.deckId || "")));
  const directCards = cards.filter((card) => String(card.deckId || "") === id);
  const childDecks = decks.filter((item) => String(item.parentId || "") === id);
  const parent = deck.parentId
    ? decks.find((item) => String(item.id) === String(deck.parentId)) || null
    : null;

  return {
    deck,
    parent,
    childDecks,
    directCards,
    subtreeCards,
    descendantDeckIds,
    counts: {
      directCards: directCards.length,
      subtreeCards: subtreeCards.length,
      childDecks: childDecks.length,
      decks: descendantDeckIds.length
    }
  };
}

export async function deleteDeck(deckId, { mode = "move" } = {}) {
  const id = String(deckId || "");
  if (!id) throw new Error("Deck id is required");

  const [decks, cards] = await Promise.all([getAllDecks(), getAllCards()]);
  const plan = describeDeckDeletion(decks, cards, id);
  if (!plan) throw new Error("Deck not found");
  if (plan.deck.name === UNSORTED_DECK_NAME && !plan.deck.parentId) {
    throw new Error("The Unsorted deck cannot be deleted");
  }

  if (mode === "delete") {
    for (const card of plan.subtreeCards) {
      await deleteCard(card.id);
    }
    for (const deck of [...plan.descendantDeckIds].reverse()) {
      await deleteDeckRecord(deck);
    }
    return { mode, deletedCards: plan.subtreeCards.length, deletedDecks: plan.descendantDeckIds.length };
  }

  const target = plan.parent || await findOrCreateUnsortedDeck(plan.deck.subject);
  const targetPath = getDeckPath(decks, target.id);
  const now = Date.now();

  for (const child of plan.childDecks) {
    await addDeck({
      ...child,
      parentId: plan.parent ? target.id : null,
      updatedAt: now
    });
  }

  if (plan.directCards.length) {
    await addCards(plan.directCards.map((card) => ({
      ...card,
      deckId: target.id,
      deckPath: targetPath.length ? targetPath : [plan.deck.subject, target.name].filter(Boolean),
      updatedAt: now
    })));
  }

  await deleteDeckRecord(id);
  return { mode, movedCards: plan.directCards.length, movedDecks: plan.childDecks.length };
}

// ========== HEAPS ==========
//
// A heap is metadata only: a named, ordered list of card IDs. It is not a
// deck, tag, or copy of card content. Card records remain the source of truth;
// IDs that no longer resolve are skipped by consumers.

function heapStoreExists() {
  return db && db.objectStoreNames.contains("heaps");
}

function normalizeHeapRecord(heap = {}) {
  const now = Date.now();
  const seen = new Set();
  const cardIds = [];
  for (const rawId of Array.isArray(heap.cardIds) ? heap.cardIds : []) {
    const id = String(rawId || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    cardIds.push(id);
  }

  return {
    ...heap,
    id: heap.id || crypto.randomUUID(),
    type: "heap",
    name: String(heap.name || "").trim() || "Untitled Heap",
    cardIds,
    createdAt: Number(heap.createdAt) || now,
    updatedAt: Number(heap.updatedAt) || now
  };
}

export function addHeap(heap) {
  return new Promise((resolve, reject) => {
    if (!db || !heapStoreExists()) {
      reject(new Error("Heaps store not available"));
      return;
    }

    const record = normalizeHeapRecord(heap);
    const tx = mutationTransaction("heaps");
    queueSyncUpsert(tx, "heaps", record);
    const req = tx.objectStore("heaps").put(record);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-heap", ids: [record.id] });
      resolve(record);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function addHeaps(heaps) {
  return new Promise((resolve, reject) => {
    if (!db || !heapStoreExists()) {
      resolve([]);
      return;
    }

    const records = (heaps || []).map(normalizeHeapRecord);
    if (records.length === 0) {
      resolve([]);
      return;
    }

    const tx = mutationTransaction("heaps");
    const store = tx.objectStore("heaps");
    for (const record of records) {
      store.put(record);
      queueSyncUpsert(tx, "heaps", record);
    }
    tx.oncomplete = () => {
      emitDBChange({ type: "bulk-upsert-heap", ids: records.map((record) => record.id) });
      resolve(records);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getAllHeaps() {
  return new Promise((resolve, reject) => {
    if (!db || !heapStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("heaps", "readonly");
    const req = tx.objectStore("heaps").getAll();
    req.onsuccess = () => {
      const heaps = req.result || [];
      heaps.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
      resolve(heaps);
    };
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getHeap(id) {
  return new Promise((resolve, reject) => {
    if (!db || !heapStoreExists()) {
      resolve(null);
      return;
    }

    const tx = db.transaction("heaps", "readonly");
    const req = tx.objectStore("heaps").get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function deleteHeap(id) {
  return new Promise((resolve, reject) => {
    if (!db || !heapStoreExists()) {
      resolve(id);
      return;
    }

    const tx = mutationTransaction("heaps");
    queueSyncDelete(tx, "heaps", id);
    const req = tx.objectStore("heaps").delete(id);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "delete-heap", ids: [id] });
      resolve(id);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function clearHeaps() {
  return new Promise((resolve, reject) => {
    if (!db || !heapStoreExists()) {
      resolve();
      return;
    }

    const tx = mutationTransaction("heaps");
    const store = tx.objectStore("heaps");
    queueSyncClear(tx, "heaps", store);
    const req = store.clear();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "heaps" });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ========== PINNED TOOLS ==========

export async function getPinnedTools() {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("pinnedTools", "readonly");
    const req = tx.objectStore("pinnedTools").getAll();
    req.onsuccess = () => {
      const tools = req.result || [];
      tools.sort((a, b) => (a.position || 0) - (b.position || 0));
      resolve(tools);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function pinTool(toolId) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("pinnedTools", "readwrite");
    const store = tx.objectStore("pinnedTools");

    store.get(toolId).onsuccess = (e) => {
      const existing = e.target.result;
      if (existing) {
        resolve(existing);
        return;
      }

      store.getAll().onsuccess = (getAllReq) => {
        const allTools = getAllReq.target.result || [];
        const maxPosition = allTools.reduce((max, t) => Math.max(max, t.position || 0), 0);

        const record = {
          toolId,
          position: maxPosition + 1,
          createdAt: Date.now()
        };
        store.put(record);
        tx.oncomplete = () => resolve(record);
      };
    };

    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function unpinTool(toolId) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("pinnedTools", "readwrite");
    const store = tx.objectStore("pinnedTools");
    const req = store.delete(toolId);

    req.onsuccess = () => resolve(toolId);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function isToolPinned(toolId) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("pinnedTools", "readonly");
    const req = tx.objectStore("pinnedTools").get(toolId);
    req.onsuccess = () => resolve(!!req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function setPinnedToolsOrder(toolIds) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error("IndexedDB is not initialized"));
      return;
    }

    const tx = db.transaction("pinnedTools", "readwrite");
    const store = tx.objectStore("pinnedTools");

    toolIds.forEach((toolId, index) => {
      store.get(toolId).onsuccess = (e) => {
        const existing = e.target.result;
        if (existing) {
          existing.position = index + 1;
          store.put(existing);
        }
      };
    });

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ========== SUBJECTS ==========

function readAll(storeName) {
  return new Promise((resolve, reject) => { const tx = db.transaction(storeName, "readonly"); const req = tx.objectStore(storeName).getAll(); req.onsuccess = () => resolve(req.result || []); req.onerror = () => reject(req.error); });
}
function writeRows(storeName, rows, mode = "readwrite") {
  return new Promise((resolve, reject) => {
    const tx = mode === "readwrite" && SYNC_COLLECTIONS.has(storeName)
      ? mutationTransaction(storeName)
      : db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    for (const row of rows) {
      store.put(row);
      queueSyncUpsert(tx, storeName, row);
    }
    tx.oncomplete = () => {
      if (rows.length && SYNC_COLLECTIONS.has(storeName)) {
        emitDBChange({ type: "bulk-upsert", store: storeName, ids: rows.map((row) => row.id) });
      }
      resolve(rows);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export async function getAllSubjects() { return (await readAll("subjects")).sort(compareSubjectRecords); }
export async function getSubject(id) { const all = await getAllSubjects(); return all.find((s) => s.id === id) || null; }
export async function getSubjectByKey(key) { const all = await getAllSubjects(); return all.find((s) => subjectKeyMatches(s.key, key)) || null; }
export async function resolveSubject(idOrKey) { return await getSubject(idOrKey) || await getSubjectByKey(idOrKey); }
export async function getSubjects() { return getAllSubjects(); }
export async function addSubjects(records = []) { return writeRows("subjects", records.map((record) => ({ ...record, keyNorm: String(record.key || "").trim().toLocaleLowerCase() }))); }
export async function clearSubjects() {
  return new Promise((resolve, reject) => {
    const tx = mutationTransaction("subjects");
    const store = tx.objectStore("subjects");
    queueSyncClear(tx, "subjects", store);
    store.clear();
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "subjects" });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export async function addSubject(nameOrOptions) {
  const parsed = typeof nameOrOptions === "string" ? parseSubjectName(nameOrOptions) : { name: nameOrOptions?.name || "", level: nameOrOptions?.level || "" };
  const key = subjectKey(parsed.name, parsed.level); if (!key) throw new Error("Subject name is required");
  const existing = await getSubjectByKey(key); if (existing) return existing;
  // Subject order is global (setSubjectOrder rewrites every row), so append
  // after the highest existing order. Counting rows in the same level would
  // collide after a delete or with imported non-contiguous orders.
  const order = (await getAllSubjects()).reduce((max, subject) => Math.max(max, Number(subject.order) || 0), -1) + 1;
  const now = Date.now(); const record = { ...createSubjectRecord({ ...parsed, key, order }), id: `subj_${crypto.randomUUID()}`, createdAt: now, updatedAt: now };
  await addSubjects([record]);
  await addNode({ id: `subject-${record.id}`, type: "subject", subject: key, subjectId: record.id, name: record.name, level: record.level, createdAt: now, updatedAt: now });
  try { await findOrCreateUnsortedDeck(key, record.id); } catch (error) { console.warn("[DECKS] could not create Unsorted deck for subject:", error); }
  return record;
}
export async function setSubjectOrder(orderedIds = []) { const records = await getAllSubjects(); const byId = new Map(records.map((s) => [s.id, s])); await addSubjects(orderedIds.map((id, order) => byId.has(id) ? { ...byId.get(id), order, updatedAt: Date.now() } : null).filter(Boolean)); }
export async function renameSubject(idOrKey, newNameOrOptions) {
  const record = await resolveSubject(idOrKey); if (!record) return null;
  const next = typeof newNameOrOptions === "string" ? { ...record, ...parseSubjectName(newNameOrOptions) } : { ...record, name: newNameOrOptions?.name ?? record.name, level: newNameOrOptions?.level ?? record.level };
  const nextKey = subjectKey(next.name, next.level); const other = await getSubjectByKey(nextKey);
  if (other && other.id !== record.id) { const error = new Error("A subject with this name and level already exists"); error.code = "SUBJECT_KEY_EXISTS"; throw error; }
  const now = Date.now(); const updated = { ...record, name: next.name, level: next.level, key: nextKey, updatedAt: now }; await addSubjects([updated]);
  const [nodes, quotes, cues, cards, decks] = await Promise.all([getAllNodes(), getAllQuotes(), getAllCues(), getAllCards(), getAllDecks()]);
  await Promise.all([
    addNodes(nodes.filter((r) => r.subjectId === record.id || (!r.subjectId && subjectKeyMatches(r.subject, record.key))).map((r) => {
      const subjectNode = r.type === "subject";
      return {
        ...r,
        subjectId: record.id,
        subject: nextKey,
        ...(subjectNode ? { name: next.name, title: next.name, level: next.level } : {}),
        meta: r.meta?.hierarchyPath ? { ...r.meta, hierarchyPath: [nextKey, ...r.meta.hierarchyPath.slice(1)] } : r.meta,
        updatedAt: now
      };
    })),
    addQuotes(quotes.filter((r) => r.subjectId === record.id || (!r.subjectId && subjectKeyMatches(r.subject, record.key))).map((r) => ({ ...r, subjectId: record.id, subject: nextKey, meta: r.meta?.hierarchyPath ? { ...r.meta, hierarchyPath: [nextKey, ...r.meta.hierarchyPath.slice(1)] } : r.meta, updatedAt: now }))),
    addCues(cues.filter((r) => r.subjectId === record.id || (!r.subjectId && subjectKeyMatches(r.subject, record.key))).map((r) => ({ ...r, subjectId: record.id, subject: nextKey, updatedAt: now }))),
    addCards(cards.filter((r) => r.subjectId === record.id || (!r.subjectId && subjectKeyMatches(r.deck, record.key))).map((r) => ({ ...r, subjectId: record.id, deck: r.deck === record.key ? nextKey : r.deck, deckPath: (r.deckPath || []).map((v, i) => i === 0 && v === record.key ? nextKey : v), updatedAt: now }))),
    addDecks(decks.filter((r) => r.subjectId === record.id || (!r.subjectId && subjectKeyMatches(r.subject, record.key))).map((r) => ({ ...r, subjectId: record.id, subject: nextKey, updatedAt: now })))
  ]); return updated;
}
export async function setSubjectLevel(id, level) { const subject = await getSubject(id); return subject ? renameSubject(id, { name: subject.name, level }) : null; }
export async function deleteSubject(idOrKey) {
  const subject = await resolveSubject(idOrKey); if (!subject) return null; const key = subject.key;
  const [nodes, quotes, cues, cards, decks] = await Promise.all([getAllNodes(), getAllQuotes(), getAllCues(), getAllCards(), getAllDecks()]);
  await deleteTopicsForSubject(subject.id);
  await Promise.all([
    ...cards.filter((r) => r.subjectId === subject.id || (!r.subjectId && subjectKeyMatches(r.deck, key))).map((r) => deleteCard(r.id)),
    ...decks.filter((r) => r.subjectId === subject.id || (!r.subjectId && subjectKeyMatches(r.subject, key))).map((r) => deleteDeckRecord(r.id)),
    ...nodes.filter((r) => r.subjectId === subject.id || (!r.subjectId && subjectKeyMatches(r.subject, key))).map((r) => deleteNode(r.id)),
    ...quotes.filter((r) => r.subjectId === subject.id || (!r.subjectId && subjectKeyMatches(r.subject, key))).map((r) => deleteQuote(r.id)),
    ...cues.filter((r) => r.subjectId === subject.id || (!r.subjectId && subjectKeyMatches(r.subject, key))).map((r) => deleteCue(r.id))
  ]);
  await new Promise((resolve, reject) => {
    const tx = mutationTransaction("subjects");
    queueSyncDelete(tx, "subjects", subject.id);
    tx.objectStore("subjects").delete(subject.id);
    tx.oncomplete = () => {
      emitDBChange({ type: "delete", store: "subjects", ids: [subject.id] });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  return subject;
}
export async function mergeSubjects(sourceId, targetId) {
  const source = await resolveSubject(sourceId); const target = await resolveSubject(targetId); if (!source || !target || source.id === target.id) return target;
  const [nodes, quotes, cues, cards, decks] = await Promise.all([getAllNodes(), getAllQuotes(), getAllCues(), getAllCards(), getAllDecks()]);
  const sourceUnsorted = decks.find((d) => d.subjectId === source.id && !d.parentId && d.name === UNSORTED_DECK_NAME);
  const targetUnsorted = decks.find((d) => d.subjectId === target.id && !d.parentId && d.name === UNSORTED_DECK_NAME);
  await Promise.all([
    addNodes(nodes.filter((r) => r.subjectId === source.id || (!r.subjectId && r.subject === source.key)).map((r) => {
      const subjectNode = r.type === "subject";
      return {
        ...r,
        subjectId: target.id,
        subject: target.key,
        ...(subjectNode ? { name: target.name, title: target.name, level: target.level } : {}),
        meta: r.meta?.hierarchyPath ? { ...r.meta, hierarchyPath: [target.key, ...r.meta.hierarchyPath.slice(1)] } : r.meta
      };
    })),
    addQuotes(quotes.filter((r) => r.subjectId === source.id || (!r.subjectId && r.subject === source.key)).map((r) => ({ ...r, subjectId: target.id, subject: target.key, meta: r.meta?.hierarchyPath ? { ...r.meta, hierarchyPath: [target.key, ...r.meta.hierarchyPath.slice(1)] } : r.meta }))),
    addCues(cues.filter((r) => r.subjectId === source.id || (!r.subjectId && r.subject === source.key)).map((r) => ({ ...r, subjectId: target.id, subject: target.key }))),
    addCards(cards.filter((r) => r.subjectId === source.id || (!r.subjectId && r.deck === source.key)).map((r) => ({ ...r, subjectId: target.id, deck: target.key, deckPath: (r.deckPath || []).map((v, i) => i === 0 && v === source.key ? target.key : v) }))),
    addDecks(decks.filter((r) => r.subjectId === source.id || (!r.subjectId && r.subject === source.key)).map((r) => ({ ...r, subjectId: target.id, subject: target.key })))
  ]);
  await moveTopicsForSubjectMerge(source.id, target.id);
  // Both subjects usually have a root "Unsorted" deck. After the move they
  // would appear as two identical roots in Memory, so fold the source one into
  // the target's deck and keep every card.
  if (sourceUnsorted && targetUnsorted && sourceUnsorted.id !== targetUnsorted.id) {
    const now = Date.now();
    const orphanCards = (await getAllCards()).filter((card) => card.deckId === sourceUnsorted.id);
    if (orphanCards.length) await addCards(orphanCards.map((card) => ({ ...card, deckId: targetUnsorted.id, deckPath: [target.key, targetUnsorted.name], updatedAt: now })));
    const childDecks = (await getAllDecks()).filter((deck) => deck.parentId === sourceUnsorted.id);
    for (const child of childDecks) await addDeck({ ...child, parentId: targetUnsorted.id, updatedAt: now });
    await deleteDeckRecord(sourceUnsorted.id);
  }
  await new Promise((resolve, reject) => {
    const tx = mutationTransaction("subjects");
    queueSyncDelete(tx, "subjects", source.id);
    tx.objectStore("subjects").delete(source.id);
    tx.oncomplete = () => {
      emitDBChange({ type: "delete", store: "subjects", ids: [source.id] });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  const node = (await getAllNodes()).find((r) => r.id === `subject-${source.id}`); if (node) await deleteNode(node.id); return target;
}
export async function ensureSubjectIdentity() {
  const [subjects, nodes, quotes, cues, cards, decks] = await Promise.all([getAllSubjects(), getAllNodes(), getAllQuotes(), getAllCues(), getAllCards(), getAllDecks()]);
  const migrated = migrateSubjectIdentity({ nodes, quotes, cues, cards, decks }); const byKey = new Map(subjects.map((s) => [s.key.toLocaleLowerCase(), s]));
  for (const candidate of migrated.subjects) if (!byKey.has(candidate.key.toLocaleLowerCase())) { const s = { ...candidate, id: `subj_${crypto.randomUUID()}`, createdAt: Date.now(), updatedAt: Date.now() }; await addSubjects([s]); byKey.set(s.key.toLocaleLowerCase(), s); }
  const idByKey = new Map([...byKey.values()].map((s) => [s.key.toLocaleLowerCase(), s.id]));
  for (const [store, rows, owner] of [["nodes", nodes, "subject"], ["quotes", quotes, "subject"], ["cues", cues, "subject"], ["cards", cards, "deck"], ["decks", decks, "subject"]]) { const changed = rows.map((r) => { const k = String(r[owner] || r.meta?.hierarchyPath?.[0] || r.deckPath?.[0] || "").trim(); const id = r.subjectId || idByKey.get(k.toLocaleLowerCase()); return id && id !== r.subjectId ? { ...r, subjectId: id } : null; }).filter(Boolean); if (changed.length) await writeRows(store, changed); }

  // Subject rows are the source of truth for display name and level; subject
  // nodes are the compatibility projection other tools index. Keep them synced
  // so old databases and imported datasets gain level metadata in place.
  const allSubjects = await getAllSubjects();
  const currentNodes = await getAllNodes();
  const subjectNodesById = new Map(
    currentNodes.filter((n) => n && n.type === "subject" && n.subjectId).map((n) => [n.subjectId, n])
  );
  const synced = [];
  for (const subject of allSubjects) {
    const node = subjectNodesById.get(subject.id);
    if (!node) {
      await addNode({
        id: `subject-${subject.id}`, type: "subject", subject: subject.key, subjectId: subject.id,
        name: subject.name, level: subject.level, createdAt: subject.createdAt, updatedAt: subject.updatedAt
      });
      continue;
    }
    if (node.subject !== subject.key || node.name !== subject.name || node.level !== subject.level) {
      synced.push({ ...node, subject: subject.key, name: subject.name, level: subject.level, updatedAt: Date.now() });
    }
  }
  if (synced.length) await addNodes(synced);
  return getAllSubjects();
}
export async function getQuotesForSubjectId(id) { return (await getAllQuotes()).filter((r) => r.subjectId === id); }
export async function getAnalysisNodesForSubjectId(id) { return (await getAllNodes()).filter((r) => r.subjectId === id && r.type === "analysis"); }
export async function getDueQuotesForSubjectId(id, options) { const { now = Date.now(), limit = 200 } = options || {}; return (await getQuotesForSubjectId(id)).filter((r) => Number(r.meta?.nextReview || 0) <= now).slice(0, limit); }
export async function getDueAnalysisNodesForSubjectId(id, options) { const { now = Date.now(), limit = 200 } = options || {}; return (await getAnalysisNodesForSubjectId(id)).filter((r) => Number(r.meta?.nextReview || 0) <= now).slice(0, limit); }
export async function getCuesForSubjectId(id) { return (await getAllCues()).filter((r) => r.subjectId === id); }
export async function getDecksForSubjectId(id) { return (await getAllDecks()).filter((r) => r.subjectId === id); }
export async function getCardsForSubjectId(id) { return (await getAllCards()).filter((r) => r.subjectId === id); }
export async function getDueCardsForSubjectId(id, options) { const { now = Date.now(), limit = 200 } = options || {}; return (await getCardsForSubjectId(id)).filter((r) => Number(r.meta?.nextReview || 0) <= now).slice(0, limit); }

// ========== TAGS ==========

function tagStoreExists() {
  return db && db.objectStoreNames.contains("tags");
}

export function addTag(tag) {
  return new Promise((resolve, reject) => {
    if (!db || !tagStoreExists()) {
      reject(new Error("Tags store not available"));
      return;
    }

    const record = {
      ...tag,
      id: tag.id || `tag-${tag.title.toLowerCase().replace(/\s+/g, "-")}`,
      type: "tag",
      createdAt: tag.createdAt || Date.now(),
      updatedAt: tag.updatedAt || Date.now()
    };

    const tx = db.transaction("tags", "readwrite");
    const store = tx.objectStore("tags");
    const req = store.put(record);

    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-tag", ids: [record.id] });
      resolve(record);
    };
    tx.onerror = () => reject(tx.error);
  });
}

export function getAllTags() {
  return new Promise((resolve, reject) => {
    if (!db || !tagStoreExists()) {
      resolve([]);
      return;
    }
    const tx = db.transaction("tags", "readonly");
    const req = tx.objectStore("tags").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function deleteTag(id) {
  return new Promise((resolve, reject) => {
    if (!db || !tagStoreExists()) {
      reject(new Error("Tags store not available"));
      return;
    }
    const tx = db.transaction("tags", "readwrite");
    const store = tx.objectStore("tags");
    store.delete(id);
    tx.oncomplete = () => {
      emitDBChange({ type: "delete-tag", ids: [id] });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export function clearTags() {
  return new Promise((resolve, reject) => {
    if (!db || !tagStoreExists()) {
      resolve();
      return;
    }

    const tx = db.transaction("tags", "readwrite");
    const req = tx.objectStore("tags").clear();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "tags" });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ========== SSS (Semantic Search System) ENGINE ==========

function escapeHtmlForDB(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Resolves the precise start and end indices of a quote in a source text.
 * Falls back to semantic anchoring if the original indices are invalid.
 */
export function resolveQuoteInSource(quoteNode, sourceNode) {
  if (!quoteNode || !sourceNode) return null;

  const sourceText = sourceNode.contentText || "";
  const quoteText = quoteNode.quote || "";
  const originalStart = Number(quoteNode.link?.start ?? -1);
  const originalEnd = Number(quoteNode.link?.end ?? -1);

  // Support both nested context and direct prefix/suffix
  const prefix = quoteNode.link?.prefix || quoteNode.link?.context?.prefix || "";
  const suffix = quoteNode.link?.suffix || quoteNode.link?.context?.suffix || "";

  if (!quoteText) return null;

  const matchesExactly = (text, start, end) => {
    if (start >= 0 && end <= text.length && end > start) {
      return text.substring(start, end).trim() === quoteText.trim();
    }
    return false;
  };

  // 1. Try exact original position in sourceText
  if (matchesExactly(sourceText, originalStart, originalEnd)) {
    return { start: originalStart, end: originalEnd };
  }

  // 2. Semantic Search using prefix and suffix in sourceText
  if (prefix || suffix) {
    const searchString = `${prefix}${quoteText}${suffix}`;
    let matchIdx = sourceText.indexOf(searchString);

    if (matchIdx !== -1) {
      const newStart = matchIdx + prefix.length;
      return { start: newStart, end: newStart + quoteText.length };
    }
  } else if (matchesExactly(sourceText, originalStart, originalEnd)) {
     return { start: originalStart, end: originalEnd };
  }

  // 3. Fallback to basic text search (find closest match to original start)
  let bestStart = -1;
  let minDiff = Infinity;
  let currentIdx = sourceText.indexOf(quoteText);

  while (currentIdx !== -1) {
    const diff = Math.abs(currentIdx - Math.max(0, originalStart));
    if (diff < minDiff) {
      minDiff = diff;
      bestStart = currentIdx;
    }
    currentIdx = sourceText.indexOf(quoteText, currentIdx + 1);
  }

  if (bestStart !== -1) {
    return { start: bestStart, end: bestStart + quoteText.length };
  }

  return null;
}

/**
 * Extracts rich HTML formatting from a source document using SSS.
 * Falls back to correctly formatted plain text with <br> tags.
 */
export function getFormattedQuote(quoteNode, sourceNode) {
  const quoteText = quoteNode.quote || "";

  const formatFallback = (text) => {
    return escapeHtmlForDB(text).replace(/\n/g, "<br>");
  };

  if (!sourceNode || !sourceNode.contentHtml) {
    return formatFallback(quoteText);
  }

  const temp = document.createElement("div");
  temp.innerHTML = sourceNode.contentHtml;
  const visualText = temp.textContent || "";

  const prefix = quoteNode.link?.prefix || quoteNode.link?.context?.prefix || "";
  const suffix = quoteNode.link?.suffix || quoteNode.link?.context?.suffix || "";

  // Helper to find offsets in visual text (textContent)
  const resolveVisualOffsets = () => {
    const stripped = (s) => s.replace(/\s+/g, "").toLowerCase();
    const quoteKey = stripped(quoteText);
    // 1. Trust the stored link window first. Migrations and the source
    //    editor re-anchor every quote against THIS document's textContent
    //    (sourceNode.contentText is exactly this rendered html's textContent),
    //    so link.start/end give the true character range. For a glued legacy
    //    quote such as "Third WitchThere to meet with Macbeth." that window is
    //    the bold name, its newline and the quote in one clean slice.
    const os = Number(quoteNode.link?.start ?? -1);
    const oe = Number(quoteNode.link?.end ?? -1);
    if (quoteKey && os >= 0 && oe > os && oe <= visualText.length) {
      const sliceKey = stripped(visualText.substring(os, oe));
      // Accept when the window is exactly the quote, or the quote is embedded
      // in it (a glued legacy quote's window = name + newline + quote).
      if (sliceKey === quoteKey || sliceKey.includes(quoteKey)) {
        return { start: os, end: oe };
      }
    }
    // 2. Try fingerprint
    if (prefix || suffix) {
      const searchString = `${prefix}${quoteText}${suffix}`;
      const idx = visualText.indexOf(searchString);
      if (idx !== -1) {
        return { start: idx + prefix.length, end: idx + prefix.length + quoteText.length };
      }
    }
    // 3. Try raw quote
    const rawIdx = visualText.indexOf(quoteText);
    if (rawIdx !== -1) {
       return { start: rawIdx, end: rawIdx + quoteText.length };
    }
    // 4. Fall back to the DB semantic search
    const dbResolved = resolveQuoteInSource(quoteNode, sourceNode);
    return dbResolved;
  };

  const resolved = resolveVisualOffsets();

  if (!resolved) {
    return formatFallback(quoteText);
  }

  let { start, end } = resolved;

  // CRITICAL: Trim leading/trailing whitespace from indices to avoid gaps in cards
  while (start < end && /\s/.test(visualText[start])) start++;
  while (end > start && /\s/.test(visualText[end - 1])) end--;

  // Extract with basic textContent walker (standard indexing)
  let currentPos = 0;
  const parts = [];
  let lastNodeWasBlock = false;
  const blockTags = new Set(["P", "DIV", "BLOCKQUOTE", "H1", "H2", "H3", "UL", "OL", "LI", "BR"]);

  function walk(node) {
    if (currentPos >= end) return;

    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.nodeValue || "";
      const nodeStart = currentPos;
      const nodeEnd = currentPos + text.length;

      if (nodeEnd > start && nodeStart < end) {
        // If we just entered a block and have previous content, add a break
        if (lastNodeWasBlock && parts.length > 0) {
           parts.push("<br>");
           lastNodeWasBlock = false;
        }

        const sliceStart = Math.max(0, start - nodeStart);
        const sliceEnd = Math.min(text.length, end - nodeStart);
        const slice = text.slice(sliceStart, sliceEnd);

        let parent = node.parentElement;
        let hasBold = false;
        let hasItalic = false;
        while (parent && parent !== temp) {
          const tag = parent.tagName?.toUpperCase();
          if (tag === "B" || tag === "STRONG") hasBold = true;
          if (tag === "I" || tag === "EM") hasItalic = true;
          parent = parent.parentElement;
        }

        let formatted = escapeHtmlForDB(slice);
        if (hasBold) formatted = `<strong>${formatted}</strong>`;
        if (hasItalic) formatted = `<em>${formatted}</em>`;
        parts.push(formatted);
      }
      currentPos = nodeEnd;
      lastNodeWasBlock = false;
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const tag = node.tagName.toUpperCase();
      const isBlock = blockTags.has(tag);

      if (isBlock && currentPos >= start && currentPos < end && parts.length > 0) {
        lastNodeWasBlock = true;
      }

      for (const child of node.childNodes) {
        walk(child);
      }

      // Also check after children for block closure if it helps
      if (isBlock && currentPos >= start && currentPos < end) {
        lastNodeWasBlock = true;
      }
    }
  }

  walk(temp);

  // Join and trim leading/trailing breaks/whitespace
  let result = parts.join("");

  // Clean up: remove leading/trailing <br> tags and excess whitespace,
  // and collapse the walker's duplicate <br>s at block boundaries (the
  // reader emits leading/trailing newlines inside each block element) so
  // "Name<br>\n<br>\n<br>quote" renders as clean "Name<br>quote".
  result = result.replace(/^(<br>|\s)+/gi, "").replace(/(<br>|\s)+$/gi, "");
  result = result.replace(/(<br>\s*)+/gi, "<br>");

  if (!result.trim()) {
     return formatFallback(quoteText);
   }
  return result;
}

// ========== TASKS ==========
//
// Tasks are a standalone todo layer, not nodes: they must never leak into the
// mindmap, analysis counts or study queues. `subject` mirrors the key used by
// other records so a task can follow a renamed subject; `subjectId` is the
// stable identity when available. `source` is reserved for the future Google
// Classroom import ("classroom") versus tasks created here ("local").

function taskStoreExists() {
  return db && db.objectStoreNames.contains("tasks");
}

function normalizeTaskRecord(task = {}) {
  const now = Date.now();
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(task.dueDate || "")) ? String(task.dueDate) : "";
  const done = !!task.done;
  const checklist = task.checklist == null
    ? undefined
    : normalizeTaskChecklist(task.checklist, { now });
  if (done && checklist?.length && !canCompleteTask({ checklist })) {
    throw new Error("A parent task cannot be completed until every checklist child is complete.");
  }
  return {
    ...task,
    ...(checklist === undefined ? {} : { checklist }),
    id: task.id || crypto.randomUUID(),
    type: "task",
    title: String(task.title || "").trim(),
    notes: String(task.notes || "").trim(),
    subject: String(task.subject || "").trim(),
    subjectId: String(task.subjectId || "").trim(),
    importance: normalizeTaskImportance(task.importance),
    essentialOverride: normalizeEssentialOverride(task.essentialOverride),
    schedulerSuggestionEvents: normalizeTaskSuggestionResponseEvents(task.schedulerSuggestionEvents),
    dueDate,
    done,
    completedAt: done ? (Number(task.completedAt) || now) : null,
    source: task.source === "classroom" ? "classroom" : "local",
    createdAt: Number(task.createdAt) || now,
    updatedAt: now
  };
}

function taskHasActiveChecklistWork(task) {
  return (Array.isArray(task?.checklist) ? task.checklist : [])
    .some((item) => (Array.isArray(item?.workIntervals) ? item.workIntervals : [])
      .some((interval) => interval?.status === "active"));
}

function validateTaskChecklistHistoryTransition(existingTask, nextTask) {
  const previousChecklist = normalizeTaskChecklist(existingTask?.checklist || []);
  if (!previousChecklist.length) return;

  if (!Array.isArray(nextTask?.checklist)) {
    throw new Error("A task update cannot omit an existing checklist and its work history.");
  }
  const nextChecklist = normalizeTaskChecklist(nextTask.checklist);
  for (const previousItem of previousChecklist) {
    const nextItem = nextChecklist.find((item) => item.id === previousItem.id);
    if (!nextItem) {
      throw new Error("A task update cannot remove an existing checklist child: " + previousItem.id);
    }
    for (const previousInterval of previousItem.workIntervals) {
      const nextInterval = nextItem.workIntervals.find((interval) => interval.id === previousInterval.id);
      if (!nextInterval) {
        throw new Error("A task update cannot remove a recorded work interval: " + previousInterval.id);
      }

      const previousEvents = Array.isArray(previousInterval.events) ? previousInterval.events : [];
      const nextEvents = Array.isArray(nextInterval.events) ? nextInterval.events : [];
      if (nextEvents.length < previousEvents.length ||
          previousEvents.some((event, index) => JSON.stringify(event) !== JSON.stringify(nextEvents[index]))) {
        throw new Error("A stale task update cannot replace or erase checklist work-history events.");
      }

      const allowedStatuses = {
        active: ["active", "pending-confirmation", "interrupted"],
        "pending-confirmation": ["pending-confirmation", "confirmed", "adjusted", "interrupted"],
        confirmed: ["confirmed"],
        adjusted: ["adjusted"],
        interrupted: ["interrupted"]
      };
      if (!(allowedStatuses[previousInterval.status] || []).includes(nextInterval.status)) {
        throw new Error("The checklist work interval has an invalid status transition.");
      }
      if (previousInterval.status !== nextInterval.status) {
        const lastEvent = nextEvents[nextEvents.length - 1];
        const requiredEvent = {
          "pending-confirmation": "stopped",
          confirmed: "confirmed",
          adjusted: "adjusted",
          interrupted: "interrupted"
        }[nextInterval.status];
        if (!lastEvent || lastEvent.type !== requiredEvent) {
          throw new Error("A checklist work-state change requires its matching appended event.");
        }
      }
    }
  }
}

function validateTaskSuggestionResponseHistoryTransition(existingTask, nextTask) {
  const previousEvents = normalizeTaskSuggestionResponseEvents(
    existingTask?.schedulerSuggestionEvents || []
  );
  const nextEvents = normalizeTaskSuggestionResponseEvents(
    nextTask?.schedulerSuggestionEvents || []
  );
  if (nextEvents.length < previousEvents.length ||
      previousEvents.some((event, index) =>
        JSON.stringify(event) !== JSON.stringify(nextEvents[index]))) {
    throw new Error("A stale task update cannot replace or erase Scheduler suggestion-response history.");
  }
}

export function addTask(task) {
  return new Promise((resolve, reject) => {
    if (!db || !taskStoreExists()) {
      reject(new Error("Tasks store not available"));
      return;
    }

    let record;
    try {
      record = normalizeTaskRecord(task);
    } catch (error) {
      reject(error);
      return;
    }
    const tx = mutationTransaction("tasks");
    const store = tx.objectStore("tasks");
    let taskWriteError = null;
    const abortTaskWrite = (error) => {
      taskWriteError = error;
      try { tx.abort(); } catch {}
    };

    if (taskHasActiveChecklistWork(record)) {
      const activeTasks = store.getAll();
      activeTasks.onsuccess = () => {
        const conflict = (activeTasks.result || []).find((savedTask) =>
          savedTask.id !== record.id && taskHasActiveChecklistWork(savedTask));
        if (conflict) {
          abortTaskWrite(new Error("Another checklist item is already active in this workspace. Stop it before starting a different one."));
        }
      };
    }

    const existing = store.get(record.id);
    existing.onsuccess = () => {
      if (existing.result) {
        try {
          validateTaskChecklistHistoryTransition(existing.result, record);
          validateTaskSuggestionResponseHistoryTransition(existing.result, record);
        } catch (error) {
          abortTaskWrite(error);
          return;
        }
        if (!existing.result.done && record.done) {
          queueActivityEvent(tx, "task-completed", record.id);
        }
      }
    };
    queueSyncUpsert(tx, "tasks", record);
    const req = store.put(record);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-task", ids: [record.id] });
      resolve(record);
    };
    tx.onerror = () => reject(taskWriteError || tx.error);
    tx.onabort = () => reject(taskWriteError || tx.error);
  });
}

export function addTasks(tasks) {
  return new Promise((resolve, reject) => {
    if (!db || !taskStoreExists()) {
      resolve([]);
      return;
    }

    let records;
    try {
      records = (tasks || []).map(normalizeTaskRecord);
    } catch (error) {
      reject(error);
      return;
    }
    if (records.length === 0) {
      resolve([]);
      return;
    }

    const activeRecords = records.filter(taskHasActiveChecklistWork);
    if (activeRecords.length > 1) {
      reject(new Error("A workspace can have only one active checklist work interval."));
      return;
    }

    const tx = mutationTransaction("tasks");
    const store = tx.objectStore("tasks");
    let taskWriteError = null;
    const abortTaskWrite = (error) => {
      taskWriteError = error;
      try { tx.abort(); } catch {}
    };
    const recordIds = new Set(records.map((record) => record.id));

    if (activeRecords.length === 1) {
      const activeTasks = store.getAll();
      activeTasks.onsuccess = () => {
        const conflict = (activeTasks.result || []).find((savedTask) =>
          !recordIds.has(savedTask.id) && taskHasActiveChecklistWork(savedTask));
        if (conflict) {
          abortTaskWrite(new Error("Another checklist item is already active outside this bulk task update."));
        }
      };
    }

    for (const record of records) {
      const existing = store.get(record.id);
      existing.onsuccess = () => {
        if (existing.result) {
          try {
            validateTaskChecklistHistoryTransition(existing.result, record);
            validateTaskSuggestionResponseHistoryTransition(existing.result, record);
          } catch (error) {
            abortTaskWrite(error);
            return;
          }
          if (!existing.result.done && record.done) {
            queueActivityEvent(tx, "task-completed", record.id);
          }
        }
      };
      store.put(record);
      queueSyncUpsert(tx, "tasks", record);
    }
    tx.oncomplete = () => {
      emitDBChange({ type: "bulk-upsert-task", ids: records.map((record) => record.id) });
      resolve(records);
    };
    tx.onerror = () => reject(taskWriteError || tx.error);
    tx.onabort = () => reject(taskWriteError || tx.error);
  });
}

export function getAllTasks() {
  return new Promise((resolve, reject) => {
    if (!db || !taskStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("tasks", "readonly");
    const req = tx.objectStore("tasks").getAll();
    req.onsuccess = () => {
      const tasks = req.result || [];
      tasks.sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
      resolve(tasks);
    };
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function deleteTask(id) {
  return new Promise((resolve, reject) => {
    if (!db || !taskStoreExists()) {
      resolve(id);
      return;
    }

    const tx = mutationTransaction("tasks");
    queueSyncDelete(tx, "tasks", id);
    const req = tx.objectStore("tasks").delete(id);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "delete-task", ids: [id] });
      resolve(id);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function clearTasks() {
  return new Promise((resolve, reject) => {
    if (!db || !taskStoreExists()) {
      resolve();
      return;
    }

    const tx = mutationTransaction("tasks");
    const store = tx.objectStore("tasks");
    queueSyncClear(tx, "tasks", store);
    const req = store.clear();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "tasks" });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ========== COMMITMENTS ==========
//
// A commitment is a recurring responsibility, not a task with a repeat flag.
// It has no single `done` state or due date; completion is recorded per local
// date in `completions`. Occurrences are derived from `recurrence`, so there
// are no generated daily records to clean up.

function commitmentStoreExists() {
  return db && db.objectStoreNames.contains("commitments");
}

function normalizeCommitmentRecord(commitment = {}) {
  const now = Date.now();
  const dateKey = (value) => (
    /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : ""
  );
  const recurrence = commitment.recurrence || {};
  const frequency = recurrence.frequency === "weekly" ? "weekly" : "daily";
  const weekdays = [...new Set(
    (Array.isArray(recurrence.weekdays) ? recurrence.weekdays : [])
      .map(Number)
      .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
  )].sort((a, b) => a - b);

  const completions = {};
  for (const [key, value] of Object.entries(commitment.completions || {})) {
    if (!dateKey(key) || !value || typeof value !== "object") continue;
    if (value.skipped) {
      completions[key] = { skipped: true, at: Number(value.at) || now };
    } else if (Number.isFinite(Number(value.completedAt)) && Number(value.completedAt) > 0) {
      completions[key] = {
        completedAt: Number(value.completedAt),
        via: value.via === "memory" ? "memory" : "manual"
      };
    }
  }

  return {
    ...commitment,
    id: commitment.id || crypto.randomUUID(),
    type: "commitment",
    title: String(commitment.title || "").trim(),
    notes: String(commitment.notes || "").trim(),
    subject: String(commitment.subject || "").trim(),
    subjectId: String(commitment.subjectId || "").trim(),
    recurrence: {
      frequency,
      weekdays: frequency === "weekly" ? weekdays : [],
      startDate: dateKey(recurrence.startDate),
      endDate: dateKey(recurrence.endDate)
    },
    completions,
    archivedAt: Number(commitment.archivedAt) || null,
    createdAt: Number(commitment.createdAt) || now,
    updatedAt: now
  };
}

export function addCommitment(commitment) {
  return new Promise((resolve, reject) => {
    if (!db || !commitmentStoreExists()) {
      reject(new Error("Commitments store not available"));
      return;
    }

    const record = normalizeCommitmentRecord(commitment);
    const tx = mutationTransaction("commitments");
    queueSyncUpsert(tx, "commitments", record);
    const req = tx.objectStore("commitments").put(record);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-commitment", ids: [record.id] });
      resolve(record);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function addCommitments(commitments) {
  return new Promise((resolve, reject) => {
    if (!db || !commitmentStoreExists()) {
      resolve([]);
      return;
    }

    const records = (commitments || []).map(normalizeCommitmentRecord);
    if (records.length === 0) {
      resolve([]);
      return;
    }

    const tx = mutationTransaction("commitments");
    const store = tx.objectStore("commitments");
    for (const record of records) {
      store.put(record);
      queueSyncUpsert(tx, "commitments", record);
    }
    tx.oncomplete = () => {
      emitDBChange({ type: "bulk-upsert-commitment", ids: records.map((record) => record.id) });
      resolve(records);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getAllCommitments() {
  return new Promise((resolve, reject) => {
    if (!db || !commitmentStoreExists()) {
      resolve([]);
      return;
    }

    const tx = db.transaction("commitments", "readonly");
    const req = tx.objectStore("commitments").getAll();
    req.onsuccess = () => {
      const commitments = req.result || [];
      commitments.sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
      resolve(commitments);
    };
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function deleteCommitment(id) {
  return new Promise((resolve, reject) => {
    if (!db || !commitmentStoreExists()) {
      resolve(id);
      return;
    }

    const tx = mutationTransaction("commitments");
    queueSyncDelete(tx, "commitments", id);
    const req = tx.objectStore("commitments").delete(id);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "delete-commitment", ids: [id] });
      resolve(id);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function clearCommitments() {
  return new Promise((resolve, reject) => {
    if (!db || !commitmentStoreExists()) {
      resolve();
      return;
    }

    const tx = mutationTransaction("commitments");
    const store = tx.objectStore("commitments");
    queueSyncClear(tx, "commitments", store);
    const req = store.clear();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "commitments" });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ---------------------------------------------------------------------------
// Journal — STUB storage
// Personal reflective entries (psychological/philosophical/self-optimisation),
// stored in IndexedDB today. This is intentionally a thin persistence layer:
// the planned PC/file-system storage overhaul should replace these accessors,
// not the Journal tool's UI or its entry shape.
// ---------------------------------------------------------------------------

function journalStoreExists() {
  return db && db.objectStoreNames.contains("journals");
}

function normalizeJournalEntry(record = {}) {
  const now = Date.now();
  const createdAt = Number(record.createdAt) || now;
  const updatedAt = Number(record.updatedAt) || createdAt;
  const body = typeof record.body === "string" ? record.body : String(record.content || record.text || "");
  const date = new Date(createdAt);
  const dateKey = Number.isNaN(date.getTime())
    ? ""
    : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return {
    id: String(record.id || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `journal-${now}-${Math.random().toString(36).slice(2, 8)}`)),
    type: "journal",
    title: String(record.title || "").trim(),
    body,
    insight: record.insight === true,
    createdAt,
    updatedAt: Math.max(updatedAt, createdAt),
    dateKey
  };
}

export function addJournal(entry) {
  return new Promise((resolve, reject) => {
    if (!db || !journalStoreExists()) {
      reject(new Error("Journals store not available"));
      return;
    }
    const record = normalizeJournalEntry(entry);
    const tx = db.transaction("journals", "readwrite");
    tx.objectStore("journals").put(record);
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-journal", ids: [record.id] });
      resolve(record);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function addJournals(entries) {
  return new Promise((resolve, reject) => {
    if (!db || !journalStoreExists()) {
      resolve([]);
      return;
    }
    const records = (entries || []).map(normalizeJournalEntry);
    if (records.length === 0) {
      resolve([]);
      return;
    }
    const tx = db.transaction("journals", "readwrite");
    const store = tx.objectStore("journals");
    for (const record of records) store.put(record);
    tx.oncomplete = () => {
      emitDBChange({ type: "bulk-upsert-journal", ids: records.map((record) => record.id) });
      resolve(records);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getJournal(id) {
  return new Promise((resolve, reject) => {
    if (!db || !journalStoreExists()) {
      resolve(null);
      return;
    }
    const tx = db.transaction("journals", "readonly");
    const req = tx.objectStore("journals").get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export function getAllJournals() {
  return new Promise((resolve, reject) => {
    if (!db || !journalStoreExists()) {
      resolve([]);
      return;
    }
    const tx = db.transaction("journals", "readonly");
    const req = tx.objectStore("journals").getAll();
    req.onsuccess = () => {
      const journals = (req.result || []).map(normalizeJournalEntry);
      journals.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
      resolve(journals);
    };
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function deleteJournal(id) {
  return new Promise((resolve, reject) => {
    if (!db || !journalStoreExists()) {
      resolve(id);
      return;
    }
    const tx = db.transaction("journals", "readwrite");
    tx.objectStore("journals").delete(id);
    tx.oncomplete = () => {
      emitDBChange({ type: "delete-journal", ids: [id] });
      resolve(id);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function clearJournals() {
  return new Promise((resolve, reject) => {
    if (!db || !journalStoreExists()) {
      resolve();
      return;
    }
    const tx = db.transaction("journals", "readwrite");
    tx.objectStore("journals").clear();
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "journals" });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}


// ========== LOCAL ACTIVITY EVENTS ==========

// Events contain metadata only: a day, action type and record ID. They never
// copy card text, task titles, notes or other learning content.
export function getActivityEvents({ sinceDay = "" } = {}) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("activityEvents")) return resolve([]);
    const tx = db.transaction("activityEvents", "readonly");
    const store = tx.objectStore("activityEvents");
    const request = sinceDay && typeof IDBKeyRange !== "undefined"
      ? store.index("day").getAll(IDBKeyRange.lowerBound(String(sinceDay)))
      : store.getAll();
    request.onsuccess = () => {
      const events = (request.result || [])
        .filter((event) => !sinceDay || String(event.day) >= String(sinceDay))
        .sort((left, right) => Number(left.occurredAt || 0) - Number(right.occurredAt || 0));
      resolve(events);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function clearActivityEvents() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("activityEvents")) return resolve(0);
    const tx = db.transaction(["activityEvents", "syncState"], "readwrite");
    const events = tx.objectStore("activityEvents");
    const countRequest = events.count();
    let removed = 0;
    countRequest.onsuccess = () => { removed = Number(countRequest.result || 0); };
    events.clear();
    const startedAt = Date.now();
    tx.objectStore("syncState").put({
      key: "activityTrackingStartedAt",
      value: startedAt,
      updatedAt: startedAt
    });
    tx.objectStore("syncState").put({
      key: "activityLastPrunedAt",
      value: startedAt,
      updatedAt: startedAt
    });
    tx.oncomplete = () => resolve(removed);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ========== CLOUD SYNC STATE ==========

export function getSyncOverview() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncOutbox") ||
        !db.objectStoreNames.contains("syncConflicts") ||
        !db.objectStoreNames.contains("syncState")) {
      return resolve({
        pending: 0,
        ready: 0,
        blocked: 0,
        conflicts: 0,
        cursor: 0,
        lastSnapshot: null,
        activeSnapshot: null
      });
    }
    const tx = db.transaction(["syncOutbox", "syncConflicts", "syncState"], "readonly");
    const outboxRequest = tx.objectStore("syncOutbox").getAll();
    const conflictsRequest = tx.objectStore("syncConflicts").getAll();
    const stateRequest = tx.objectStore("syncState").getAll();
    const result = { pending: 0, ready: 0, blocked: 0, conflicts: 0, cursor: 0, lastSnapshot: null, activeSnapshot: null };
    outboxRequest.onsuccess = () => {
      const operations = outboxRequest.result || [];
      result.pending = operations.length;
      result.blocked = operations.filter((operation) => !!operation.blocked).length;
      result.ready = result.pending - result.blocked;
    };
    conflictsRequest.onsuccess = () => {
      result.conflicts = (conflictsRequest.result || []).length;
    };
    stateRequest.onsuccess = () => {
      const state = new Map((stateRequest.result || []).map((item) => [item.key, item.value]));
      result.cursor = Number(state.get("pullCursor") || 0);
      result.lastSnapshot = state.get("lastSnapshot") || null;
      result.activeSnapshot = state.get("activeSnapshot") || null;
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getSyncOutbox(limit = 100) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncOutbox")) return reject(new Error("Sync outbox is unavailable"));
    const tx = db.transaction(["syncOutbox", "syncMeta"], "readonly");
    const outbox = tx.objectStore("syncOutbox");
    const meta = tx.objectStore("syncMeta");
    const request = outbox.getAll();
    let operations = [];
    request.onsuccess = () => {
      operations = (request.result || [])
        .filter((operation) => !operation.blocked)
        .sort((a, b) => Number(a.queuedAt || 0) - Number(b.queuedAt || 0))
        .slice(0, Math.max(1, Math.min(100, Number(limit) || 100)));
      for (const operation of operations) {
        const metaRequest = meta.get(syncRecordKey(operation.collection, operation.recordId));
        metaRequest.onsuccess = () => {
          operation.baseVersion = Number(metaRequest.result?.serverVersion || 0);
        };
      }
    };
    tx.oncomplete = () => resolve(operations);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getSyncQueueView({ pendingLimit = 100, recentLimit = 40 } = {}) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncOutbox") ||
        !db.objectStoreNames.contains("syncMeta") ||
        !db.objectStoreNames.contains("syncState")) {
      return reject(new Error("Cloud sync storage is unavailable"));
    }

    const names = ["syncOutbox", "syncMeta", "syncState"];
    if (db.objectStoreNames.contains("syncConflicts")) names.push("syncConflicts");
    const tx = db.transaction(names, "readonly");
    const requests = {
      outbox: tx.objectStore("syncOutbox").getAll(),
      meta: tx.objectStore("syncMeta").getAll(),
      state: tx.objectStore("syncState").getAll(),
      conflicts: names.includes("syncConflicts")
        ? tx.objectStore("syncConflicts").getAll()
        : null
    };
    const rows = { outbox: [], meta: [], state: [], conflicts: [] };

    for (const [key, request] of Object.entries(requests)) {
      if (!request) continue;
      request.onsuccess = () => { rows[key] = request.result || []; };
      request.onerror = () => reject(request.error);
    }

    tx.oncomplete = () => {
      const state = new Map(rows.state.map((entry) => [entry.key, entry.value]));
      const metaByKey = new Map(rows.meta.map((entry) => [entry.key, entry]));
      const conflictKeys = new Set(rows.conflicts.map((entry) => entry.key));
      const allPending = rows.outbox
        .map((operation) => {
          const meta = metaByKey.get(operation.key);
          const blocked = !!operation.blocked || conflictKeys.has(operation.key);
          return {
            collection: String(operation.collection || ""),
            recordId: String(operation.recordId || ""),
            type: operation.type === "delete" ? "delete" : "upsert",
            operationId: String(operation.operationId || ""),
            queuedAt: Number(operation.queuedAt) || 0,
            firstQueuedAt: Number(operation.firstQueuedAt || operation.queuedAt) || 0,
            baseVersion: Number(meta?.serverVersion) || 0,
            blocked,
            status: blocked ? "conflict" : "pending"
          };
        })
        .sort((a, b) => a.queuedAt - b.queuedAt);

      const pendingKeys = new Set(allPending.map((entry) => entry.collection + "\u001f" + entry.recordId));
      const recentlySynced = rows.meta
        .filter((entry) => entry && entry.collection && entry.recordId &&
          !pendingKeys.has(String(entry.collection) + "\u001f" + String(entry.recordId)))
        .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
        .map((entry) => ({
          collection: String(entry.collection),
          recordId: String(entry.recordId),
          operationType: entry.operationType === "delete" ? "delete" : "upsert",
          serverVersion: Number(entry.serverVersion) || 0,
          serverRevision: Number(entry.serverRevision) || 0,
          updatedAt: Number(entry.updatedAt) || 0
        }));

      resolve({
        pending: allPending.slice(0, Math.max(1, Math.min(200, Number(pendingLimit) || 100))),
        pendingCount: allPending.length,
        readyCount: allPending.filter((entry) => !entry.blocked).length,
        blockedCount: allPending.filter((entry) => entry.blocked).length,
        acknowledgedCount: recentlySynced.length,
        recentlySynced: recentlySynced.slice(0, Math.max(1, Math.min(100, Number(recentLimit) || 40))),
        conflictCount: rows.conflicts.length,
        conflicts: rows.conflicts.map((entry) => ({
          collection: String(entry.collection || ""),
          recordId: String(entry.recordId || ""),
          updatedAt: Number(entry.updatedAt) || 0
        })),
        lastSyncStatus: state.get("lastSyncStatus") || null,
        pullCursor: Number(state.get("pullCursor") || 0),
        cloudBaselineRevision: Number(state.get("cloudBaselineRevision") || 0),
        lastSnapshot: state.get("lastSnapshot") || null
      });
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Unable to read the cloud sync queue"));
  });
}

export function acknowledgeSyncOperation(operation, result) {
  return new Promise((resolve, reject) => {
    if (!db || !operation || !result) return reject(new Error("Invalid sync acknowledgement"));
    const key = syncRecordKey(operation.collection, operation.recordId);
    const tx = db.transaction(["syncOutbox", "syncMeta"], "readwrite");
    const outbox = tx.objectStore("syncOutbox");
    const meta = tx.objectStore("syncMeta");
    let validationError = null;
    const pendingRequest = outbox.get(key);
    pendingRequest.onsuccess = () => {
      const version = Number(result.version);
      const revision = Number(result.revision);
      // A record write is not a successful sync until the server has also
      // committed its revision/change event and idempotency receipt. Never
      // remove the local outbox entry for an incomplete server acknowledgement.
      if (!Number.isSafeInteger(version) || version < 1 ||
          !Number.isSafeInteger(revision) || revision < 1) {
        validationError = new Error("Cloud sync returned an incomplete acknowledgement; the operation remains queued.");
        tx.abort();
        return;
      }
      if (pendingRequest.result?.operationId === operation.operationId) outbox.delete(key);
      meta.put({
        key,
        collection: operation.collection,
        recordId: String(operation.recordId),
        serverVersion: version,
        serverRevision: revision,
        operationId: String(operation.operationId || ""),
        operationType: operation.type === "delete" ? "delete" : "upsert",
        updatedAt: Date.now()
      });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(validationError || tx.error);
    tx.onabort = () => reject(validationError || tx.error || new Error("Cloud acknowledgement transaction aborted"));
  });
}

export function saveSyncConflict(conflict) {
  return new Promise((resolve, reject) => {
    if (!db || !conflict?.collection || !conflict?.recordId) return reject(new Error("Invalid sync conflict"));
    const key = syncRecordKey(conflict.collection, conflict.recordId);
    const tx = db.transaction(["syncConflicts", "syncOutbox", "syncState"], "readwrite");
    const pendingStore = tx.objectStore("syncOutbox");
    const pendingRequest = pendingStore.get(key);
    pendingRequest.onsuccess = () => {
      if (pendingRequest.result) {
        pendingStore.put({ ...pendingRequest.result, blocked: true });
      }
      const baselineRevision = Number(conflict.remoteChange?.currentBaselineRevision);
      if (Number.isSafeInteger(baselineRevision) && baselineRevision >= 0) {
        tx.objectStore("syncState").put({
          key: "cloudBaselineRevision",
          value: baselineRevision,
          updatedAt: Date.now()
        });
      }
      tx.objectStore("syncConflicts").put({ ...conflict, key, updatedAt: Date.now() });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getSyncConflicts() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncConflicts")) return resolve([]);
    const tx = db.transaction("syncConflicts", "readonly");
    const request = tx.objectStore("syncConflicts").getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export function getLocalSyncReplacementBundle() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncOutbox") ||
        !db.objectStoreNames.contains("syncConflicts")) {
      return reject(new Error("Cloud replacement storage is unavailable"));
    }
    const collections = [...SYNC_COLLECTIONS];
    const tx = db.transaction([...collections, "syncOutbox", "syncConflicts"], "readonly");
    const requests = new Map();
    for (const collection of collections) {
      requests.set(collection, tx.objectStore(collection).getAll());
    }
    requests.set("outbox", tx.objectStore("syncOutbox").getAll());
    requests.set("conflicts", tx.objectStore("syncConflicts").getAll());

    const result = { records: {}, queueToken: { outbox: [], conflicts: [] } };
    for (const [key, request] of requests) {
      request.onsuccess = () => {
        const rows = request.result || [];
        if (key === "outbox") {
          result.queueToken.outbox = rows.map((entry) => ({
            key: entry.key,
            operationId: String(entry.operationId || "")
          }));
        } else if (key === "conflicts") {
          result.queueToken.conflicts = rows.map((entry) => ({
            key: entry.key,
            operationId: String(entry.localOperation?.operationId || ""),
            updatedAt: Number(entry.updatedAt) || 0
          }));
        } else {
          result.records[key] = rows;
        }
      };
      request.onerror = () => reject(request.error);
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Unable to capture the local replacement dataset"));
  });
}

// A cloud-authoritative restore may be retried after a partial download. Keep
// the original pre-restore queue identity in IndexedDB so retries clear only
// operations that existed before the first attempt; later edits remain queued.
const CLOUD_RESTORE_QUEUE_TOKEN_PREFIX = "cloudRestoreQueueToken:";

export function getOrCreateCloudRestoreQueueToken(accountId) {
  const id = String(accountId || "");
  if (!id) return Promise.reject(new Error("A cloud restore requires an account ID."));
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncOutbox") ||
        !db.objectStoreNames.contains("syncConflicts") ||
        !db.objectStoreNames.contains("syncState")) {
      reject(new Error("Cloud restore recovery storage is unavailable"));
      return;
    }

    const key = CLOUD_RESTORE_QUEUE_TOKEN_PREFIX + id;
    const tx = db.transaction(["syncOutbox", "syncConflicts", "syncState"], "readwrite");
    const state = tx.objectStore("syncState");
    let token = null;
    let failed = false;
    const existingRequest = state.get(key);

    existingRequest.onsuccess = () => {
      const existing = existingRequest.result?.value;
      if (existing && Array.isArray(existing.outbox) && Array.isArray(existing.conflicts)) {
        token = existing;
        return;
      }

      const outboxRequest = tx.objectStore("syncOutbox").getAll();
      const conflictsRequest = tx.objectStore("syncConflicts").getAll();
      let remaining = 2;
      const finishCapture = () => {
        remaining -= 1;
        if (remaining !== 0 || failed) return;
        token = {
          outbox: outboxRequest.result.map((entry) => ({
            key: entry.key,
            operationId: String(entry.operationId || "")
          })),
          conflicts: conflictsRequest.result.map((entry) => ({
            key: entry.key,
            operationId: String(entry.localOperation?.operationId || ""),
            updatedAt: Number(entry.updatedAt) || 0
          }))
        };
        state.put({ key, value: token, updatedAt: Date.now() });
      };
      for (const request of [outboxRequest, conflictsRequest]) {
        request.onsuccess = finishCapture;
        request.onerror = () => {
          failed = true;
          reject(request.error || new Error("Unable to capture the cloud restore queue."));
        };
      }
    };
    existingRequest.onerror = () => {
      failed = true;
      reject(existingRequest.error || new Error("Unable to read the cloud restore recovery token."));
    };
    tx.oncomplete = () => {
      if (!failed) resolve(token);
    };
    tx.onerror = () => reject(tx.error || new Error("Unable to save the cloud restore recovery token."));
    tx.onabort = () => reject(tx.error || new Error("Cloud restore recovery token transaction aborted."));
  });
}

export function clearCloudRestoreQueueToken(accountId) {
  const id = String(accountId || "");
  if (!id) return Promise.reject(new Error("A cloud restore requires an account ID."));
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncState")) {
      reject(new Error("Cloud restore recovery storage is unavailable"));
      return;
    }
    const tx = db.transaction("syncState", "readwrite");
    tx.objectStore("syncState").delete(CLOUD_RESTORE_QUEUE_TOKEN_PREFIX + id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Cloud restore recovery token cleanup aborted."));
  });
}

export function resolveSyncConflict(collection, recordId, choice) {
  if (choice !== "local" && choice !== "remote") {
    return Promise.reject(new Error("Choice must be local or remote"));
  }
  return new Promise((resolve, reject) => {
    if (!db || !SYNC_COLLECTIONS.has(collection)) return reject(new Error("Unsupported sync collection"));
    const key = syncRecordKey(collection, recordId);
    const tx = db.transaction([collection, "syncOutbox", "syncMeta", "syncConflicts", "syncState"], "readwrite");
    const records = tx.objectStore(collection);
    const outbox = tx.objectStore("syncOutbox");
    const meta = tx.objectStore("syncMeta");
    const conflicts = tx.objectStore("syncConflicts");
    const syncState = tx.objectStore("syncState");
    const request = conflicts.get(key);

    request.onsuccess = () => {
      const conflict = request.result;
      if (!conflict) return;
      const remote = conflict.remoteChange || {};
      if (choice === "remote") {
        if (remote.type === "delete") records.delete(String(recordId));
        else if (remote.payload) records.put(remote.payload);
        outbox.delete(key);
      } else {
        const currentRequest = records.get(String(recordId));
        currentRequest.onsuccess = () => {
          const current = currentRequest.result;
          const baselineRequest = syncState.get("cloudBaselineRevision");
          baselineRequest.onsuccess = () => {
            outbox.put({
              key,
              collection,
              recordId: String(recordId),
              operationId: crypto.randomUUID(),
              type: current ? "upsert" : "delete",
              payload: current || null,
              queuedAt: Date.now(),
              // Choosing the local copy explicitly rebases it on the latest
              // server baseline observed by this device.
              firstQueuedAt: Date.now(),
              baseBaselineRevision: Number(baselineRequest.result?.value) || 0
            });
          };
        };
      }
      const version = Number(remote.version || remote.currentVersion);
      const revision = Number(remote.revision || 0);
      if (Number.isSafeInteger(version) && version >= 0) {
        meta.put({
          key,
          collection,
          recordId: String(recordId),
          serverVersion: version,
          serverRevision: Number.isSafeInteger(revision) ? revision : 0,
          updatedAt: Date.now()
        });
      }
      conflicts.delete(key);
    };

    tx.oncomplete = () => {
      emitDBChange({ type: "sync-conflict-resolved", store: collection, ids: [String(recordId)], remote: choice === "remote" });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function stableSyncValue(value) {
  if (Array.isArray(value)) return value.map(stableSyncValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, stableSyncValue(value[key])])
    );
  }
  return value;
}

function syncPayloadsEqual(left, right) {
  return JSON.stringify(stableSyncValue(left)) === JSON.stringify(stableSyncValue(right));
}

export function applyRemoteSyncChanges(changes = [], nextCursor = 0, baselineRevision = null) {
  return new Promise((resolve, reject) => {
    if (!db || !Array.isArray(changes)) return reject(new Error("Invalid remote changes"));

    // A page can contain multiple revisions of one record. Only the latest
    // state for each record matters; applying intermediate revisions in the
    // same transaction creates competing reads against the same outbox row.
    const latestByRecord = new Map();
    for (const change of changes) {
      if (!SYNC_COLLECTIONS.has(change.collection) || change.recordId == null) continue;
      const key = syncRecordKey(change.collection, change.recordId);
      const previous = latestByRecord.get(key);
      if (!previous || Number(change.revision) >= Number(previous.revision)) {
        latestByRecord.set(key, change);
      }
    }
    const valid = [...latestByRecord.values()].sort(
      (left, right) => Number(left.revision) - Number(right.revision)
    );
    const stores = [...new Set([...valid.map((change) => change.collection), "syncOutbox", "syncMeta", "syncConflicts", "syncState"])];
    const tx = db.transaction(stores, "readwrite");
    const outbox = tx.objectStore("syncOutbox");
    const meta = tx.objectStore("syncMeta");
    const conflicts = tx.objectStore("syncConflicts");

    const syncState = tx.objectStore("syncState");
    syncState.put({
      key: "pullCursor",
      value: Number(nextCursor) || 0,
      updatedAt: Date.now()
    });
    if (Number.isSafeInteger(Number(baselineRevision)) && Number(baselineRevision) >= 0) {
      syncState.put({
        key: "cloudBaselineRevision",
        value: Number(baselineRevision),
        updatedAt: Date.now()
      });
    }

    for (const change of valid) {
      const key = syncRecordKey(change.collection, change.recordId);
      const pendingRequest = outbox.get(key);
      const metaRequest = meta.get(key);
      let pendingReady = false;
      let metaReady = false;
      let pending = null;
      let currentMeta = null;
      const applyWhenReady = () => {
        if (!pendingReady || !metaReady) return;
        const incomingVersion = Number(change.version) || 0;
        // A snapshot may already contain a record newer than this change page.
        // Never roll that record back while replaying changes after the snapshot
        // revision; the cursor can still advance because the newer state is local.
        if (Number(currentMeta?.serverVersion || 0) >= incomingVersion) return;
        const localRecords = tx.objectStore(change.collection);

        if (pending) {
          const equal = pending.type === change.type &&
            (change.type === "delete" || syncPayloadsEqual(pending.payload, change.payload));
          if (equal) {
            outbox.delete(key);
            meta.put({
              key,
              collection: change.collection,
              recordId: String(change.recordId),
              serverVersion: Number(change.version) || 0,
              serverRevision: Number(change.revision) || 0,
              updatedAt: Date.now()
            });
          } else {
            outbox.put({ ...pending, blocked: true });
            conflicts.put({
              key,
              collection: change.collection,
              recordId: String(change.recordId),
              localOperation: pending,
              remoteChange: change,
              updatedAt: Date.now()
            });
          }
          meta.put({
            key,
            collection: change.collection,
            recordId: String(change.recordId),
            serverVersion: Number(change.version) || 0,
            serverRevision: Number(change.revision) || 0,
            updatedAt: Date.now()
          });
          return;
        }

        if (change.type === "delete") localRecords.delete(String(change.recordId));
        else if (change.type === "upsert" && change.payload) localRecords.put(change.payload);
        meta.put({
          key,
          collection: change.collection,
          recordId: String(change.recordId),
          serverVersion: Number(change.version) || 0,
          serverRevision: Number(change.revision) || 0,
          updatedAt: Date.now()
        });
      };
      pendingRequest.onsuccess = () => {
        pending = pendingRequest.result || null;
        pendingReady = true;
        applyWhenReady();
      };
      metaRequest.onsuccess = () => {
        currentMeta = metaRequest.result || null;
        metaReady = true;
        applyWhenReady();
      };
    }

    tx.oncomplete = () => {
      if (valid.length) emitDBChange({ type: "sync-pull-applied", count: valid.length, remote: true });
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getSyncCursor() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncState")) return resolve(0);
    const tx = db.transaction("syncState", "readonly");
    const request = tx.objectStore("syncState").get("pullCursor");
    request.onsuccess = () => resolve(Number(request.result?.value) || 0);
    request.onerror = () => reject(request.error);
  });
}


export function beginSyncSnapshot(snapshotId, revision) {
  if (typeof snapshotId !== "string" || !snapshotId || !Number.isSafeInteger(Number(revision)) || Number(revision) < 0) {
    return Promise.reject(new Error("Invalid cloud snapshot metadata"));
  }
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncSnapshotRecords")) {
      return reject(new Error("Snapshot staging is unavailable; reload NeuroNet to update its local database."));
    }
    const tx = db.transaction(["syncSnapshotRecords", "syncState"], "readwrite");
    tx.objectStore("syncSnapshotRecords").clear();
    tx.objectStore("syncState").put({
      key: "activeSnapshot",
      value: { snapshotId, revision: Number(revision), startedAt: Date.now() },
      updatedAt: Date.now()
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function stageSyncSnapshotPage(snapshotId, records = []) {
  if (typeof snapshotId !== "string" || !snapshotId || !Array.isArray(records)) {
    return Promise.reject(new Error("Invalid cloud snapshot page"));
  }
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncSnapshotRecords")) {
      return reject(new Error("Snapshot staging is unavailable"));
    }
    const tx = db.transaction(["syncSnapshotRecords", "syncState"], "readwrite");
    const store = tx.objectStore("syncSnapshotRecords");
    let abortReason = null;
    const activeRequest = tx.objectStore("syncState").get("activeSnapshot");
    activeRequest.onsuccess = () => {
      const active = activeRequest.result?.value;
      if (active?.snapshotId !== snapshotId) {
        abortReason = new Error("Snapshot page belongs to an inactive recovery session");
        tx.abort();
        return;
      }
    };
    for (const record of records) {
      if (!record || !SYNC_COLLECTIONS.has(record.collection) ||
          typeof record.recordId !== "string" || !record.recordId ||
          !record.payload || String(record.payload.id) !== record.recordId ||
          !Number.isSafeInteger(Number(record.version)) || Number(record.version) < 1) {
        tx.abort();
        return reject(new Error("Cloud snapshot contained an invalid record"));
      }
      const key = snapshotId + "\u001e" + syncRecordKey(record.collection, record.recordId);
      store.put({
        key,
        snapshotId,
        collection: record.collection,
        recordId: record.recordId,
        payload: record.payload,
        version: Number(record.version),
        revision: Number(record.revision) || 0,
        updatedAt: Number(record.updatedAt) || Date.now()
      });
    }
    tx.oncomplete = () => resolve(records.length);
    tx.onerror = () => reject(abortReason || tx.error || new Error("Snapshot staging transaction failed"));
    tx.onabort = () => reject(abortReason || tx.error || new Error("Snapshot staging transaction aborted"));
  });
}

export function completeSyncSnapshot(snapshotId, revision, compactedAt = 0, baselineRevision = 0, options = {}) {
  const authoritative = options?.authoritative === true;
  const queueToken = options?.queueToken || null;
  const replacementBase = options?.replacementBase || null;
  if (queueToken && (!Array.isArray(queueToken.outbox) || !Array.isArray(queueToken.conflicts))) {
    return Promise.reject(new Error("Invalid sync replacement queue token"));
  }
  const snapshotRevision = Number(revision);
  const snapshotCompactedAt = Number(compactedAt) || 0;
  const snapshotBaselineRevision = Number(baselineRevision) || 0;
  if (typeof snapshotId !== "string" || !snapshotId ||
      !Number.isSafeInteger(snapshotRevision) || snapshotRevision < 0) {
    return Promise.reject(new Error("Invalid cloud snapshot completion"));
  }

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncSnapshotRecords")) {
      return reject(new Error("Snapshot staging is unavailable"));
    }
    const names = [...SYNC_COLLECTIONS];
    const stores = [
      ...names, "syncOutbox", "syncMeta", "syncConflicts",
      "syncState", "syncSnapshotRecords"
    ];
    const tx = db.transaction(stores, "readwrite");
    // Snapshot-discovered local-only records are newly queued during this
    // transaction, so make the captured server baseline visible to their
    // queue helpers before any reconciliation callbacks run. The write rolls
    // back automatically if the snapshot is incomplete or reconciliation fails.
    tx.objectStore("syncState").put({
      key: "cloudBaselineRevision",
      value: snapshotBaselineRevision,
      updatedAt: Date.now()
    });
    const data = { local: {} };
    let remaining = names.length + 5;
    let failed = false;
    let snapshotSummary = null;

    const failRequest = (request) => {
      request.onerror = () => {
        failed = true;
        reject(request.error || new Error("Unable to read local data for snapshot recovery"));
      };
    };
    const accept = (key, request) => {
      failRequest(request);
      request.onsuccess = () => {
        data[key] = request.result || [];
        remaining -= 1;
        if (remaining === 0 && !failed) reconcile();
      };
    };

    names.forEach((collection) => {
      const request = tx.objectStore(collection).getAll();
      failRequest(request);
      request.onsuccess = () => {
        data.local[collection] = request.result || [];
        remaining -= 1;
        if (remaining === 0 && !failed) reconcile();
      };
    });
    accept("outbox", tx.objectStore("syncOutbox").getAll());
    accept("meta", tx.objectStore("syncMeta").getAll());
    accept("conflicts", tx.objectStore("syncConflicts").getAll());
    accept("remote", tx.objectStore("syncSnapshotRecords").index("snapshotId").getAll(snapshotId));
    accept("activeSnapshot", tx.objectStore("syncState").get("activeSnapshot"));

    function reconcile() {
      try {
        if (data.activeSnapshot?.value?.snapshotId !== snapshotId ||
            Number(data.activeSnapshot?.value?.revision) !== snapshotRevision) {
          throw new Error("This cloud snapshot is no longer the active recovery session.");
        }
        const outbox = tx.objectStore("syncOutbox");
        const meta = tx.objectStore("syncMeta");
        const conflicts = tx.objectStore("syncConflicts");
        const state = tx.objectStore("syncState");
        const staging = tx.objectStore("syncSnapshotRecords");

        // Conflict cleanup and snapshot activation share this transaction.
        // If validation or reconciliation aborts, captured outbox entries remain.
        if (queueToken) {
          const outboxTokens = new Map(queueToken.outbox
            .filter((entry) => entry?.key && entry?.operationId)
            .map((entry) => [entry.key, String(entry.operationId)]));
          const conflictTokens = new Map(queueToken.conflicts
            .filter((entry) => entry?.key)
            .map((entry) => [entry.key, entry]));
          const clearedConflictKeys = new Set();
          data.conflicts = data.conflicts.filter((entry) => {
            const token = conflictTokens.get(entry.key);
            if (!token) return true;
            const sameOperation = token.operationId
              ? String(entry.localOperation?.operationId || "") === token.operationId
              : Number(entry.updatedAt || 0) === Number(token.updatedAt || 0);
            if (sameOperation) {
              conflicts.delete(entry.key);
              clearedConflictKeys.add(entry.key);
              return false;
            }
            return true;
          });
          data.outbox = data.outbox.flatMap((entry) => {
            const expectedOperationId = outboxTokens.get(entry.key);
            if (expectedOperationId && String(entry.operationId || "") === expectedOperationId) {
              outbox.delete(entry.key);
              return [];
            }
            // An edit made after capture replaces the blocked operation with
            // a new ID. Once its captured conflict is removed, let the new edit
            // re-enter ordinary sync; a genuinely changed cloud copy will
            // still produce a fresh conflict during the reconciliation below.
            if (clearedConflictKeys.has(entry.key) && entry.blocked) {
              const unblocked = { ...entry };
              delete unblocked.blocked;
              outbox.put(unblocked);
              return [unblocked];
            }
            return [entry];
          });
        }

        const pendingByKey = new Map(data.outbox.map((item) => [item.key, item]));
        const metaByKey = new Map(data.meta.map((item) => [item.key, item]));
        const conflictByKey = new Map(data.conflicts.map((item) => [item.key, item]));
        const replacementBaseByKey = new Map();
        if (replacementBase && typeof replacementBase === "object") {
          for (const [collection, rows] of Object.entries(replacementBase)) {
            if (!SYNC_COLLECTIONS.has(collection) || !Array.isArray(rows)) continue;
            for (const record of rows) {
              if (record?.id != null) replacementBaseByKey.set(syncRecordKey(collection, record.id), record);
            }
          }
        }
        const capturedOutboxOperationByKey = new Map((queueToken?.outbox || [])
          .filter((entry) => entry?.key && entry?.operationId)
          .map((entry) => [entry.key, String(entry.operationId)]));
        const localByKey = new Map();

        for (const collection of names) {
          for (const record of data.local[collection]) {
            localByKey.set(syncRecordKey(collection, record.id), { collection, record });
          }
        }

        const remoteByKey = new Map();
        for (const record of data.remote) {
          remoteByKey.set(syncRecordKey(record.collection, record.recordId), record);
        }

        const writeMeta = (key, collection, recordId, serverVersion, serverRevision) => {
          meta.put({
            key,
            collection,
            recordId: String(recordId),
            serverVersion: Number(serverVersion) || 0,
            serverRevision: Number(serverRevision) || 0,
            updatedAt: Date.now()
          });
        };
        const remoteChangeFor = (record) => ({
          type: "upsert",
          payload: record.payload,
          version: record.version,
          revision: record.revision || snapshotRevision,
          operationId: null
        });
        const deletedRemoteChange = () => ({
          type: "delete",
          payload: null,
          version: 0,
          revision: snapshotRevision,
          operationId: null
        });
        let applied = 0;
        let queuedOrphans = 0;
        let conflictCount = 0;
        let removed = 0;

        for (const [key, remote] of remoteByKey) {
          const collection = remote.collection;
          const recordId = remote.recordId;
          const recordStore = tx.objectStore(collection);
          const pending = pendingByKey.get(key);
          const existingConflict = conflictByKey.get(key);
          const recordRevision = Number(remote.revision) || snapshotRevision;

          if (pending) {
            const matches = pending.type === "upsert" &&
              syncPayloadsEqual(pending.payload, remote.payload);
            if (matches) {
              recordStore.put(remote.payload);
              outbox.delete(key);
              conflicts.delete(key);
              pendingByKey.delete(key);
              conflictByKey.delete(key);
            } else {
              // The snapshot can safely retain an offline edit/delete when
              // the cloud record is still exactly at the version this device
              // last acknowledged. A different version means another device
              // changed it and requires an explicit conflict decision.
              const knownVersion = Number(metaByKey.get(key)?.serverVersion || 0);
              const remoteVersion = Number(remote.version || 0);
              const remoteUnchangedSinceLocalBase = knownVersion > 0 &&
                remoteVersion === knownVersion;
              // During a Force Push, this device's own replacement changes
              // server versions. If the remote row still equals the exact
              // pre-capture dataset that was force-pushed, a newer local edit
              // is based on that data, not on a competing device's write.
              const remoteMatchesReplacementBase = replacementBaseByKey.has(key) &&
                syncPayloadsEqual(replacementBaseByKey.get(key), remote.payload);
              if ((remoteUnchangedSinceLocalBase || remoteMatchesReplacementBase) && !existingConflict) {
                outbox.put({
                  ...pending,
                  blocked: false,
                  ...(remoteMatchesReplacementBase
                    ? { baseBaselineRevision: snapshotBaselineRevision }
                    : {})
                });
                conflicts.delete(key);
                conflictByKey.delete(key);
              } else {
                outbox.put({ ...pending, blocked: true });
                conflicts.put({
                  ...(existingConflict || {}),
                  key,
                  collection,
                  recordId,
                  localOperation: pending,
                  remoteChange: remoteChangeFor(remote),
                  updatedAt: Date.now()
                });
                conflictCount += 1;
              }
            }
          } else if (existingConflict) {
            conflicts.put({
              ...existingConflict,
              remoteChange: remoteChangeFor(remote),
              updatedAt: Date.now()
            });
            conflictCount += 1;
          } else {
            recordStore.put(remote.payload);
          }

          writeMeta(key, collection, recordId, remote.version, recordRevision);
          applied += 1;
        }

        // Local records missing from the cloud baseline are only discarded
        // when local metadata proves they were previously synced. Untracked
        // local data is preserved and queued instead of guessed away.
        for (const [key, local] of localByKey) {
          if (remoteByKey.has(key) || pendingByKey.has(key)) continue;
          const recordMeta = metaByKey.get(key);
          const existingConflict = conflictByKey.get(key);
          const recordStore = tx.objectStore(local.collection);
          if (existingConflict) {
            conflicts.put({
              ...existingConflict,
              remoteChange: deletedRemoteChange(),
              updatedAt: Date.now()
            });
            writeMeta(key, local.collection, local.record.id, 0, snapshotRevision);
            conflictCount += 1;
          } else if (authoritative || Number(recordMeta?.serverVersion || 0) > 0) {
            // In explicit cloud-authoritative recovery, unqueued local-only
            // records are discarded too. New edits made during the download
            // have an outbox row and are skipped above, so they remain safe.
            recordStore.delete(String(local.record.id));
            writeMeta(key, local.collection, local.record.id, 0, snapshotRevision);
            removed += 1;
          } else {
            queueSyncUpsert(tx, local.collection, local.record);
            queuedOrphans += 1;
          }
        }

        // Outbox entries can survive even if their local row was deleted by an
        // older app version or a partially completed import. Preserve payloads
        // and convert stale edits into explicit remote-deletion conflicts.
        for (const [key, pending] of pendingByKey) {
          if (remoteByKey.has(key)) continue;
          const recordMeta = metaByKey.get(key);
          const existingConflict = conflictByKey.get(key);
          const recordStore = tx.objectStore(pending.collection);

          if (pending.type === "delete") {
            outbox.delete(key);
            conflicts.delete(key);
            recordStore.delete(String(pending.recordId));
            writeMeta(key, pending.collection, pending.recordId, 0, snapshotRevision);
          } else {
            const firstQueuedAt = Number(pending.firstQueuedAt || pending.queuedAt) || 0;
            const operationBaseline = Number.isSafeInteger(pending.baseBaselineRevision)
              ? pending.baseBaselineRevision
              : null;
            const predatesCompaction = operationBaseline !== null
              ? operationBaseline < snapshotBaselineRevision
              : snapshotBaselineRevision > 0 ||
                (snapshotCompactedAt > 0 && firstQueuedAt > 0 &&
                  firstQueuedAt <= snapshotCompactedAt);
            const capturedOperationId = capturedOutboxOperationByKey.get(key);
            const newRecordCreatedAfterForcePushCapture = !!replacementBase && !!queueToken &&
              !replacementBaseByKey.has(key) &&
              (!capturedOperationId || capturedOperationId !== String(pending.operationId || ""));
            if (newRecordCreatedAfterForcePushCapture && !existingConflict &&
                Number(recordMeta?.serverVersion || 0) === 0) {
              // A new local row created after the Force Push capture is
              // intentionally outside the replacement dataset. The snapshot
              // proves no cloud row exists, so rebase the create on this
              // snapshot's baseline instead of calling it a stale conflict.
              if (pending.payload) recordStore.put(pending.payload);
              const rebased = {
                ...pending,
                blocked: false,
                baseBaselineRevision: snapshotBaselineRevision
              };
              outbox.put(rebased);
              writeMeta(key, pending.collection, pending.recordId, 0, snapshotRevision);
            } else if (Number(recordMeta?.serverVersion || 0) > 0 || existingConflict || predatesCompaction) {
              if (pending.payload) recordStore.put(pending.payload);
              outbox.put({ ...pending, blocked: true });
              conflicts.put({
                ...(existingConflict || {}),
                key,
                collection: pending.collection,
                recordId: String(pending.recordId),
                localOperation: pending,
                remoteChange: {
                  ...deletedRemoteChange(),
                  reason: predatesCompaction && !existingConflict
                    ? "pending-operation-predates-compacted-baseline"
                    : "record-absent-from-cloud-snapshot"
                },
                updatedAt: Date.now()
              });
              writeMeta(key, pending.collection, pending.recordId, 0, snapshotRevision);
              conflictCount += 1;
            } else {
              if (pending.payload) recordStore.put(pending.payload);
              writeMeta(key, pending.collection, pending.recordId, 0, snapshotRevision);
            }
          }

        }

        for (const record of data.remote) staging.delete(record.key);
        state.put({
          key: "pullCursor",
          value: snapshotRevision,
          updatedAt: Date.now()
        });
        state.delete("activeSnapshot");
        state.put({
          key: "lastSnapshot",
          value: {
            revision: snapshotRevision,
            compactedAt: snapshotCompactedAt,
            completedAt: Date.now(),
            recordCount: data.remote.length
          },
          updatedAt: Date.now()
        });

        snapshotSummary = {
          applied,
          removed,
          queuedOrphans,
          conflicts: conflictCount,
          recordCount: data.remote.length,
          revision: snapshotRevision,
          compactedAt: snapshotCompactedAt
        };
      } catch (error) {
        failed = true;
        try { tx.abort(); } catch {}
        reject(error);
      }
    }

    tx.oncomplete = () => {
      emitDBChange({
        type: "sync-snapshot-applied",
        count: snapshotSummary?.recordCount || 0,
        remote: true
      });
      resolve(snapshotSummary || { revision: snapshotRevision });
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Snapshot reconciliation transaction aborted"));
  });
}

export function queueSyncSnapshot() {
  return Promise.all([
    getAllNodes(), getAllQuotes(), getAllCues(), getAllCards(),
    getAllHeaps(), getAllDecks(), getAllSubjects(), getAllTasks(), getAllCommitments()
  ]).then((collections) => {
    const names = ["nodes", "quotes", "cues", "cards", "heaps", "decks", "subjects", "tasks", "commitments"];
    const tx = db.transaction([...names, "syncOutbox", "syncState"], "readwrite");
    const outbox = tx.objectStore("syncOutbox");
    for (let i = 0; i < names.length; i += 1) {
      for (const record of collections[i] || []) {
        const recordId = String(record.id);
        const key = syncRecordKey(names[i], recordId);
        const existing = outbox.get(key);
        existing.onsuccess = () => {
          // Snapshot seeding is idempotent: never replace an operation that
          // may already have reached the server but whose acknowledgement was
          // lost. The ordinary mutation path is responsible for newer edits.
          if (!existing.result) queueSyncUpsert(tx, names[i], record);
        };
      }
    }
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(collections.reduce((sum, rows) => sum + rows.length, 0));
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  });
}



// Web Locks are the primary tab-aware lock. This IndexedDB lease is the
// persisted fallback and a compatibility marker for requests already in flight.
const SYNC_LOCK_TTL_MS = 90 * 1000;

export function acquireSyncLock(owner, { reclaim = false } = {}) {
  if (typeof owner !== "string" || !owner) return Promise.reject(new Error("A sync lock owner is required"));
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncState")) return reject(new Error("Sync state is unavailable"));
    const tx = db.transaction("syncState", "readwrite");
    const store = tx.objectStore("syncState");
    const request = store.get("syncLock");
    let acquired = false;
    request.onsuccess = () => {
      const now = Date.now();
      const current = request.result?.value;
      // `reclaim` is only used while holding the origin-wide Web Lock. That
      // proves no current version of the app owns the sync slot, so a lease
      // left behind by a terminated page can be replaced immediately.
      if (reclaim || !current || Number(current.expiresAt || 0) <= now || current.owner === owner) {
        store.put({
          key: "syncLock",
          value: { owner, expiresAt: now + SYNC_LOCK_TTL_MS },
          updatedAt: now
        });
        acquired = true;
      }
    };
    tx.oncomplete = () => resolve(acquired);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function renewSyncLock(owner) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncState")) return resolve(false);
    const tx = db.transaction("syncState", "readwrite");
    const store = tx.objectStore("syncState");
    const request = store.get("syncLock");
    let renewed = false;
    request.onsuccess = () => {
      const current = request.result?.value;
      const now = Date.now();
      // Expiry lets another tab take over, but it does not invalidate an
      // owner that is still present. If this tab was suspended, it may renew
      // after waking provided nobody has replaced its owner token.
      if (current?.owner === owner) {
        store.put({
          key: "syncLock",
          value: { owner, expiresAt: now + SYNC_LOCK_TTL_MS },
          updatedAt: now
        });
        renewed = true;
      }
    };
    tx.oncomplete = () => resolve(renewed);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function releaseSyncLock(owner) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("syncState")) return resolve(false);
    const tx = db.transaction("syncState", "readwrite");
    const store = tx.objectStore("syncState");
    const request = store.get("syncLock");
    let released = false;
    request.onsuccess = () => {
      if (request.result?.value?.owner === owner) {
        store.delete("syncLock");
        released = true;
      }
    };
    tx.oncomplete = () => resolve(released);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getSyncState(key) {
  return new Promise((resolve,reject)=>{
    if(!db||!db.objectStoreNames.contains("syncState"))return resolve(null);
    const tx=db.transaction("syncState","readonly");
    const request=tx.objectStore("syncState").get(String(key));
    request.onsuccess=()=>resolve(request.result?.value ?? null);
    request.onerror=()=>reject(request.error);
  });
}

export function setSyncState(key,value) {
  return new Promise((resolve,reject)=>{
    if(!db||!db.objectStoreNames.contains("syncState"))return reject(new Error("Sync state store is unavailable"));
    const tx=db.transaction("syncState","readwrite");
    tx.objectStore("syncState").put({key:String(key),value,updatedAt:Date.now()});
    tx.oncomplete=()=>resolve(value);
    tx.onerror=()=>reject(tx.error);
    tx.onabort=()=>reject(tx.error);
  });
}


// ---------------------------------------------------------------------------
// Learning evidence and account-scoped learner profile
// ---------------------------------------------------------------------------

function learnerProfileRecord(profile, updatedAt = Date.now()) {
  return createLearnerProfileRecord(profile, { updatedAt });
}

export function getLearnerProfile() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learnerProfiles")) return resolve(null);
    const tx = db.transaction("learnerProfiles", "readonly");
    const request = tx.objectStore("learnerProfiles").get("current");
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getAllLearnerProfiles() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learnerProfiles")) return resolve([]);
    const tx = db.transaction("learnerProfiles", "readonly");
    const request = tx.objectStore("learnerProfiles").getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function saveLearnerProfile(profile) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
    return Promise.reject(new TypeError("A learner profile object is required."));
  }
  const record = learnerProfileRecord(profile);
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learnerProfiles")) {
      return reject(new Error("Learner profile storage is unavailable"));
    }
    const tx = mutationTransaction("learnerProfiles");
    tx.objectStore("learnerProfiles").put(record);
    queueSyncUpsert(tx, "learnerProfiles", record);
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-learner-profile", store: "learnerProfiles", ids: [record.id] });
      resolve(record);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function getAllLearningEvidence() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningEvidence")) return resolve([]);
    const tx = db.transaction("learningEvidence", "readonly");
    const request = tx.objectStore("learningEvidence").getAll();
    request.onsuccess = () => {
      const rows = request.result || [];
      rows.sort((a, b) => Number(a.occurredAt || 0) - Number(b.occurredAt || 0));
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function clearLearningEvidence() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningEvidence")) return resolve(0);
    const tx = mutationTransaction("learningEvidence");
    const store = tx.objectStore("learningEvidence");
    queueSyncClear(tx, "learningEvidence", store);
    const request = store.clear();
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "learningEvidence" });
      resolve(true);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function clearLearnerProfiles() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learnerProfiles")) return resolve(0);
    const tx = mutationTransaction("learnerProfiles");
    const store = tx.objectStore("learnerProfiles");
    queueSyncClear(tx, "learnerProfiles", store);
    const request = store.clear();
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "learnerProfiles" });
      resolve(true);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function recordsEqual(left, right) {
  return JSON.stringify(stableSyncValue(left)) === JSON.stringify(stableSyncValue(right));
}

/**
 * Commit one completed Memory attempt as an atomic local change:
 * updated target projection + immutable evidence + current learner profile.
 * Cloud delivery remains asynchronous through the normal sync outbox.
 */
export function persistMemoryAttempt({ targetKind, targetRecord, evidence, learnerProfile } = {}) {
  const collectionByKind = { card: "cards", quote: "quotes", analysis: "nodes" };
  const collection = collectionByKind[String(targetKind || "")];
  if (!collection || !targetRecord?.id || !evidence?.id || !learnerProfile ||
      String(evidence.target?.id || "") !== String(targetRecord.id) ||
      String(evidence.target?.kind || "") !== String(targetKind)) {
    return Promise.reject(new TypeError("Target, evidence and learner profile must be valid and refer to the same learning item."));
  }
  if (!db || !db.objectStoreNames.contains("learningEvidence") ||
      !db.objectStoreNames.contains("learnerProfiles")) {
    return Promise.reject(new Error("Learning evidence storage is unavailable"));
  }

  return new Promise((resolve, reject) => {
    const tx = mutationTransaction([collection, "learningEvidence", "learnerProfiles"]);
    const targetStore = tx.objectStore(collection);
    const evidenceStore = tx.objectStore("learningEvidence");
    const profileStore = tx.objectStore("learnerProfiles");
    let profileRecord = null;
    let abortReason = null;
    let duplicate = false;

    const existingEvidence = evidenceStore.get(String(evidence.id));
    existingEvidence.onsuccess = () => {
      const previous = existingEvidence.result;
      if (previous) {
        if (!recordsEqual(previous, evidence)) {
          abortReason = new Error("This attempt ID already exists with different evidence; the attempt was not overwritten.");
          try { tx.abort(); } catch {}
          return;
        }
        // An exact replay is a true no-op. In particular, it must not restore
        // an older card/profile projection over more recent learning updates.
        duplicate = true;
        return;
      }

      // Memory and Scheduler share one account-owned learner-profile record,
      // but each owns separate fields. Merge inside this transaction so a
      // Memory review cannot erase Scheduler availability (or other profile
      // extensions), and so concurrent writers observe the committed record.
      const existingProfile = profileStore.get("current");
      existingProfile.onsuccess = () => {
        const priorProfile = existingProfile.result?.profile &&
          typeof existingProfile.result.profile === "object" &&
          !Array.isArray(existingProfile.result.profile)
          ? existingProfile.result.profile
          : {};
        const mergedProfile = { ...priorProfile, ...learnerProfile };
        profileRecord = learnerProfileRecord(mergedProfile, learnerProfile.updatedAt);

        evidenceStore.add(evidence);
        queueSyncUpsert(tx, "learningEvidence", evidence);
        targetStore.put(targetRecord);
        queueSyncUpsert(tx, collection, targetRecord);
        profileStore.put(profileRecord);
        queueSyncUpsert(tx, "learnerProfiles", profileRecord);
        if (collection === "cards") {
          queueActivityEvent(tx, "card-reviewed", targetRecord.id, Number(evidence.occurredAt) || Date.now(), false);
        }
      };
      existingProfile.onerror = () => {
        abortReason = existingProfile.error || new Error("Unable to read the existing learner profile.");
        try { tx.abort(); } catch {}
      };
    };
    existingEvidence.onerror = () => {
      abortReason = existingEvidence.error || new Error("Unable to check duplicate learning evidence.");
      try { tx.abort(); } catch {}
    };

    tx.oncomplete = () => {
      if (!duplicate) {
        const type = collection === "cards"
          ? "upsert-card"
          : collection === "quotes"
            ? "upsert-quote"
            : "upsert";
        // The transaction commits multiple canonical source records. Emit
        // one scoped notification for the target projection and one for the
        // immutable evidence record so Scheduler and other subscribers can
        // distinguish review-state changes from new learning evidence.
        emitDBChange({ type, store: collection, ids: [targetRecord.id] });
        emitDBChange({
          type: "upsert-learning-evidence",
          store: "learningEvidence",
          ids: [evidence.id]
        });
      }
      resolve({ duplicate, targetRecord, profileRecord, evidence });
    };
    tx.onerror = () => reject(abortReason || tx.error);
    tx.onabort = () => reject(abortReason || tx.error || new Error("Memory attempt transaction was aborted."));
  });
}

/**
 * Full-backup restore path. Existing evidence is not silently rewritten:
 * matching IDs must have identical payloads; missing rows are appended and
 * rows absent from the imported full dataset are removed as part of the
 * explicit workspace replacement operation.
 */
export function replaceLearningEvidence(records = []) {
  const incoming = Array.isArray(records) ? records : [];
  const byId = new Map();
  for (const record of incoming) {
    const id = String(record?.id || "");
    if (!id) return Promise.reject(new TypeError("Every learning evidence record requires an id."));
    if (byId.has(id)) return Promise.reject(new Error("Duplicate learning evidence ID in import: " + id));
    byId.set(id, record);
  }
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningEvidence")) {
      return reject(new Error("Learning evidence storage is unavailable"));
    }
    const tx = mutationTransaction("learningEvidence");
    const store = tx.objectStore("learningEvidence");
    const request = store.getAll();
    let abortReason = null;
    request.onsuccess = () => {
      const existing = new Map((request.result || []).map((record) => [String(record.id), record]));
      for (const [id, record] of existing) {
        if (!byId.has(id)) {
          store.delete(id);
          queueSyncDelete(tx, "learningEvidence", id);
        } else if (!recordsEqual(record, byId.get(id))) {
          abortReason = new Error("Imported learning evidence conflicts with an existing immutable attempt: " + id);
          try { tx.abort(); } catch {}
          return;
        }
      }
      for (const [id, record] of byId) {
        if (existing.has(id)) continue;
        store.add(record);
        queueSyncUpsert(tx, "learningEvidence", record);
      }
    };
    request.onerror = () => {
      abortReason = request.error || new Error("Unable to inspect existing learning evidence.");
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      emitDBChange({ type: "bulk-upsert-learning-evidence", store: "learningEvidence", ids: [...byId.keys()] });
      resolve(byId.size);
    };
    tx.onerror = () => reject(abortReason || tx.error);
    tx.onabort = () => reject(abortReason || tx.error || new Error("Learning evidence restore was aborted."));
  });
}

export function replaceLearnerProfiles(records = []) {
  const incoming = Array.isArray(records) ? records : [];
  const byId = new Map();
  for (const record of incoming) {
    const id = String(record?.id || "");
    if (!id) return Promise.reject(new TypeError("Every learner profile record requires an id."));
    if (byId.has(id)) return Promise.reject(new Error("Duplicate learner profile ID in import: " + id));
    byId.set(id, record);
  }
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learnerProfiles")) {
      return reject(new Error("Learner profile storage is unavailable"));
    }
    const tx = mutationTransaction("learnerProfiles");
    const store = tx.objectStore("learnerProfiles");
    const request = store.getAll();
    request.onsuccess = () => {
      const existing = new Map((request.result || []).map((record) => [String(record.id), record]));
      for (const id of existing.keys()) {
        if (!byId.has(id)) {
          store.delete(id);
          queueSyncDelete(tx, "learnerProfiles", id);
        }
      }
      for (const [id, record] of byId) {
        store.put(record);
        queueSyncUpsert(tx, "learnerProfiles", record);
      }
    };
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-learner-profile", store: "learnerProfiles", ids: [...byId.keys()] });
      resolve(byId.size);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}


// ---------------------------------------------------------------------------
// First-class exam-question bank and immutable attempt history
// ---------------------------------------------------------------------------

function normalizeStoredExamQuestionAttempt(record) {
  if (!record || record.target?.kind !== "exam-question" || !record.target?.id) {
    throw new TypeError("An exam-question attempt must reference an exam-question record.");
  }
  return createExamQuestionAttemptEvidence({
    attemptId: record.id,
    occurredAt: record.occurredAt,
    sessionId: record.sessionId,
    questionId: record.target.id,
    questionVersion: record.questionVersion,
    mode: record.attempt?.mode,
    exposure: record.attempt?.exposure,
    answeringTimeMs: record.timing?.answeringTimeMs,
    markingDwellMs: record.timing?.markingDwellMs,
    plannedDurationMs: record.timing?.plannedDurationMs,
    confidence: record.outcome?.confidence,
    awardedMarks: record.outcome?.awardedMarks,
    availableMarks: record.outcome?.availableMarks,
    parts: record.parts,
    criterionOutcomes: record.criterionOutcomes,
    markingStatus: record.outcome?.markingStatus,
    markingSource: record.outcome?.markingSource,
    responseText: record.responseText,
    reviewNotes: record.reviewNotes,
    context: record.context,
    provenance: record.provenance
  });
}

function normalizeStoredExamQuestionMarkingRevision(record) {
  if (!record || record.modelVersion !== EXAM_QUESTION_MARKING_REVISION_MODEL ||
      record.target?.kind !== "exam-question" || !record.target?.id) {
    throw new TypeError("A marking revision must reference an exam-question record.");
  }
  return createExamQuestionMarkingRevisionEvidence({
    revisionId: record.id,
    occurredAt: record.occurredAt,
    questionId: record.target.id,
    correctsAttemptId: record.correctsAttemptId,
    questionVersion: record.questionVersion,
    revisionNumber: record.revisionNumber,
    supersedesRevisionId: record.supersedesRevisionId,
    awardedMarks: record.outcome?.awardedMarks,
    availableMarks: record.outcome?.availableMarks,
    markingStatus: record.outcome?.markingStatus,
    markingSource: record.outcome?.markingSource,
    correctionReason: record.correctionReason
  });
}

function validateExamQuestionMarkingRevision(question, attempt, revision) {
  if (!attempt || attempt.modelVersion !== EXAM_QUESTION_EVIDENCE_MODEL ||
      attempt.id !== revision.correctsAttemptId || attempt.target?.id !== revision.target.id) {
    throw new Error("A marking revision must reference an existing attempt for the same question.");
  }
  if (Number(attempt.questionVersion) !== Number(revision.questionVersion)) {
    throw new Error("A marking revision must use the original attempt's question content version.");
  }
  const version = getExamQuestionContentVersion(question, attempt.questionVersion);
  if (!version) {
    throw new Error("A marking revision references a missing question content version.");
  }
  const expectedAvailable = attempt.outcome?.availableMarks ?? version.totalMarks;
  if (expectedAvailable != null && Number(revision.outcome.availableMarks) !== Number(expectedAvailable)) {
    throw new Error("A marking revision must preserve the attempt's available-mark denominator.");
  }
}

function validateExamQuestionMarkingRevisionChain(attempt, revisions) {
  const ordered = [...revisions].sort((left, right) =>
    Number(left.revisionNumber) - Number(right.revisionNumber) ||
    Number(left.occurredAt) - Number(right.occurredAt) ||
    String(left.id).localeCompare(String(right.id))
  );
  let previous = null;
  for (let index = 0; index < ordered.length; index += 1) {
    const revision = ordered[index];
    if (revision.correctsAttemptId !== attempt.id) {
      throw new Error("A marking revision chain contains an event for a different attempt.");
    }
    if (revision.revisionNumber !== index + 1) {
      throw new Error("Marking revision numbers must be contiguous and start at one.");
    }
    if ((revision.supersedesRevisionId || null) !== (previous?.id || null)) {
      throw new Error("Each marking revision must supersede the immediately previous revision.");
    }
    if (revision.occurredAt < Number(attempt.occurredAt) ||
        (previous && revision.occurredAt <= Number(previous.occurredAt))) {
      throw new Error("Marking revisions must be chronological after the original attempt.");
    }
    previous = revision;
  }
  return ordered;
}

function validateExamQuestionCriterionOutcomes(question, attempt) {
  const version = getExamQuestionContentVersion(question, attempt.questionVersion);
  if (!version) {
    throw new Error("Attempt " + attempt.id + " references a missing question content version.");
  }
  const definitions = new Map((version.markSchemeCriteria || []).map((criterion) => [criterion.id, criterion]));
  for (const outcome of attempt.criterionOutcomes || []) {
    const criterion = definitions.get(outcome.criterionId);
    if (!criterion) {
      throw new Error("Attempt " + attempt.id + " references a criterion missing from question version " + attempt.questionVersion + ".");
    }
    if (outcome.availableMarks !== null &&
        (criterion.marks === null || Number(outcome.availableMarks) !== Number(criterion.marks))) {
      throw new Error("Criterion outcome marks must match the criterion's available marks in its question version.");
    }
  }
}

function uniqueRecordsById(records, createRecord, label) {
  const result = [];
  const ids = new Set();
  for (const input of Array.isArray(records) ? records : []) {
    const record = createRecord(input);
    if (ids.has(record.id)) throw new Error("Duplicate " + label + " ID: " + record.id);
    ids.add(record.id);
    result.push(record);
  }
  return result;
}

export function getAllExamQuestions() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("examQuestions")) return resolve([]);
    const tx = db.transaction("examQuestions", "readonly");
    const request = tx.objectStore("examQuestions").getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getExamQuestion(id) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("examQuestions")) return resolve(null);
    const tx = db.transaction("examQuestions", "readonly");
    const request = tx.objectStore("examQuestions").get(String(id || ""));
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getExamQuestionsForSubject(subjectId, { includeArchived = false } = {}) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("examQuestions")) return resolve([]);
    const tx = db.transaction("examQuestions", "readonly");
    const request = tx.objectStore("examQuestions").index("subjectId").getAll(String(subjectId || ""));
    request.onsuccess = () => {
      const rows = request.result || [];
      resolve(includeArchived ? rows : rows.filter((row) => row.status !== "archived"));
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Save one editable question record. The content version increments only when
 * prompt, mark scheme, marks or part assessment content changes; taxonomy and
 * display metadata edits do not invalidate existing attempt references.
 */
async function validateExamQuestionTopicAssociations(candidate, previous = null) {
  const subjectId = String(candidate?.context?.subjectId || "").trim();
  const previousSubjectId = String(previous?.context?.subjectId || "").trim();
  const preserveLegacyIds = previous && previousSubjectId === subjectId;
  const previousIds = new Set([
    ...(previous?.context?.topicIds || []),
    ...(previous?.parts || []).flatMap((part) => part.topicIds || [])
  ].map((value) => String(value || "").trim()).filter(Boolean));
  const candidateIds = new Set([
    ...(candidate?.context?.topicIds || []),
    ...(candidate?.parts || []).flatMap((part) => part.topicIds || [])
  ].map((value) => String(value || "").trim()).filter(Boolean));
  if (!candidateIds.size) return;

  const topics = await getAllTopics();
  const byId = new Map(topics.map((topic) => [String(topic.id), topic]));
  for (const topicId of candidateIds) {
    const topic = byId.get(topicId);
    if (!topic) {
      // Older question records may contain free-text or otherwise unmapped
      // IDs. Preserve an unchanged historical value so the learner can still
      // see and remove it, but never accept it as a newly-created association.
      if (preserveLegacyIds && previousIds.has(topicId)) continue;
      throw new Error("Exam question references a missing Topic: " + topicId);
    }
    if (!subjectId || String(topic.subjectId) !== subjectId) {
      throw new Error("Exam question Topic " + topicId + " must belong to its question's subject.");
    }
  }
}

/**
 * Save one editable question record. The content version increments only when
 * prompt, mark scheme, marks or part assessment content changes; taxonomy and
 * display metadata edits do not invalidate existing attempt references.
 */
export async function saveExamQuestion(question = {}) {
  const id = String(question?.id || "").trim() || crypto.randomUUID();
  const now = Date.now();
  let candidate;
  try {
    candidate = createExamQuestionRecord({ ...question, id, updatedAt: now }, { now });
  } catch (error) {
    return Promise.reject(error);
  }

  if (!db || !db.objectStoreNames.contains("examQuestions")) {
    throw new Error("Exam-question storage is unavailable.");
  }
  const previousRecord = await getExamQuestion(id);
  await validateExamQuestionTopicAssociations(candidate, previousRecord);

  return new Promise((resolve, reject) => {
    const tx = mutationTransaction("examQuestions");
    const store = tx.objectStore("examQuestions");
    const request = store.get(id);
    let saved = null;
    let failure = null;

    request.onsuccess = () => {
      const previous = request.result || null;
      const changed = previous &&
        examQuestionContentSignature(previous) !== examQuestionContentSignature(candidate);
      const previousVersion = Math.max(1, Math.floor(Number(previous?.contentVersion) || 1));
      try {
        saved = createExamQuestionRecord({
          ...candidate,
          createdAt: previous?.createdAt ?? candidate.createdAt,
          contentVersion: previous
            ? previousVersion + (changed ? 1 : 0)
            : candidate.contentVersion,
          contentHistory: previous
            ? [
                ...(Array.isArray(previous.contentHistory) ? previous.contentHistory : []),
                ...(changed ? [createExamQuestionContentSnapshot(previous, previousVersion)] : [])
              ]
            : candidate.contentHistory,
          updatedAt: now
        }, { now });
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch {}
        return;
      }
      store.put(saved);
      queueSyncUpsert(tx, "examQuestions", saved);
    };
    request.onerror = () => {
      failure = request.error || new Error("Unable to read the existing exam question.");
      try { tx.abort(); } catch {}
    };

    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-exam-question", store: "examQuestions", ids: [id] });
      resolve(saved);
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Exam-question save was aborted."));
  });
}

export async function archiveExamQuestion(id) {
  const existing = await getExamQuestion(id);
  if (!existing) return null;
  if (existing.status === "archived") return existing;
  return saveExamQuestion({ ...existing, status: "archived" });
}

export function getAllExamQuestionAttempts() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("examQuestionAttempts")) return resolve([]);
    const tx = db.transaction("examQuestionAttempts", "readonly");
    const request = tx.objectStore("examQuestionAttempts").getAll();
    request.onsuccess = () => {
      const rows = (request.result || []).filter((row) => row.modelVersion === EXAM_QUESTION_EVIDENCE_MODEL);
      rows.sort((left, right) => Number(left.occurredAt || 0) - Number(right.occurredAt || 0));
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getExamQuestionAttemptsForQuestion(questionId) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("examQuestionAttempts")) return resolve([]);
    const tx = db.transaction("examQuestionAttempts", "readonly");
    const request = tx.objectStore("examQuestionAttempts").index("questionId").getAll(String(questionId || ""));
    request.onsuccess = () => {
      const rows = (request.result || []).filter((row) => row.modelVersion === EXAM_QUESTION_EVIDENCE_MODEL);
      rows.sort((left, right) => Number(left.occurredAt || 0) - Number(right.occurredAt || 0));
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getAllExamQuestionMarkingRevisions() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("examQuestionAttempts")) return resolve([]);
    const tx = db.transaction("examQuestionAttempts", "readonly");
    const request = tx.objectStore("examQuestionAttempts").getAll();
    request.onsuccess = () => {
      const rows = (request.result || []).filter((row) => row.modelVersion === EXAM_QUESTION_MARKING_REVISION_MODEL);
      rows.sort((left, right) =>
        Number(left.occurredAt || 0) - Number(right.occurredAt || 0) ||
        Number(left.revisionNumber || 0) - Number(right.revisionNumber || 0)
      );
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getExamQuestionMarkingRevisionsForAttempt(attemptId) {
  const revisions = await getAllExamQuestionMarkingRevisions();
  return revisions
    .filter((revision) => revision.correctsAttemptId === String(attemptId || ""))
    .sort((left, right) => Number(left.revisionNumber) - Number(right.revisionNumber));
}

/**
 * Append one immutable attempt. A write is accepted only when its question
 * exists and the event references the question's current contentVersion.
 */
export function persistExamQuestionAttempt(attemptEvidence) {
  let evidence;
  try {
    evidence = normalizeStoredExamQuestionAttempt(attemptEvidence);
  } catch (error) {
    return Promise.reject(error);
  }

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("examQuestions") ||
        !db.objectStoreNames.contains("examQuestionAttempts")) {
      return reject(new Error("Exam-question attempt storage is unavailable."));
    }
    const tx = mutationTransaction(["examQuestions", "examQuestionAttempts"]);
    const questionRequest = tx.objectStore("examQuestions").get(evidence.target.id);
    const attemptStore = tx.objectStore("examQuestionAttempts");
    const existingRequest = attemptStore.get(evidence.id);
    const priorAttemptsRequest = attemptStore.index("questionId").getAll(evidence.target.id);
    let questionReady = false;
    let existingReady = false;
    let priorAttemptsReady = false;
    let question = null;
    let existing = null;
    let priorAttempts = [];
    let duplicate = false;
    let failure = null;

    const commitWhenReady = () => {
      if (!questionReady || !existingReady || !priorAttemptsReady || failure) return;
      if (!question) {
        failure = new Error("The exam question must be saved before recording an attempt.");
        try { tx.abort(); } catch {}
        return;
      }
      // A retry of an already committed event remains idempotent even if the
      // editable question has since advanced to a newer content version.
      if (existing) {
        if (!examQuestionEvidenceEqual(existing, evidence)) {
          failure = new Error("This exam-question attempt ID already exists with different evidence; the attempt was not overwritten.");
          try { tx.abort(); } catch {}
          return;
        }
        duplicate = true;
        return;
      }
      if (evidence.attempt.mode === "cold-first-attempt" && priorAttempts.length > 0) {
        failure = new Error("A cold first attempt cannot be recorded after this question already has a NeuroNet attempt.");
        try { tx.abort(); } catch {}
        return;
      }
      if (Number(question.contentVersion || 1) !== evidence.questionVersion) {
        failure = new Error("This question changed after it was opened. Refresh it before recording a new attempt.");
        try { tx.abort(); } catch {}
        return;
      }
      try {
        validateExamQuestionCriterionOutcomes(question, evidence);
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch {}
        return;
      }

      attemptStore.add(evidence);
      queueSyncUpsert(tx, "examQuestionAttempts", evidence);
    };

    questionRequest.onsuccess = () => {
      question = questionRequest.result || null;
      questionReady = true;
      commitWhenReady();
    };
    questionRequest.onerror = () => {
      failure = questionRequest.error || new Error("Unable to verify the exam question.");
      try { tx.abort(); } catch {}
    };
    existingRequest.onsuccess = () => {
      existing = existingRequest.result || null;
      existingReady = true;
      commitWhenReady();
    };
    existingRequest.onerror = () => {
      failure = existingRequest.error || new Error("Unable to check for a duplicate exam-question attempt.");
      try { tx.abort(); } catch {}
    };
    priorAttemptsRequest.onsuccess = () => {
      priorAttempts = (priorAttemptsRequest.result || []).filter((row) => row.modelVersion === EXAM_QUESTION_EVIDENCE_MODEL);
      priorAttemptsReady = true;
      commitWhenReady();
    };
    priorAttemptsRequest.onerror = () => {
      failure = priorAttemptsRequest.error || new Error("Unable to check prior question attempts.");
      try { tx.abort(); } catch {}
    };

    tx.oncomplete = () => {
      if (!duplicate) {
        emitDBChange({
          type: "upsert-exam-question-attempt",
          store: "examQuestionAttempts",
          ids: [evidence.id]
        });
      }
      resolve({ duplicate, evidence });
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Exam-question attempt was aborted."));
  });
}

/**
 * Append one immutable marking correction. The original attempt is never
 * edited; revisions form a validated, chronological chain in the same synced
 * event collection.
 */
export function persistExamQuestionMarkingRevision(revisionInput) {
  let revision;
  try {
    revision = normalizeStoredExamQuestionMarkingRevision(revisionInput);
  } catch (error) {
    return Promise.reject(error);
  }

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("examQuestions") ||
        !db.objectStoreNames.contains("examQuestionAttempts")) {
      return reject(new Error("Exam-question marking revision storage is unavailable."));
    }
    const tx = mutationTransaction(["examQuestions", "examQuestionAttempts"]);
    const questionStore = tx.objectStore("examQuestions");
    const eventStore = tx.objectStore("examQuestionAttempts");
    const questionRequest = questionStore.get(revision.target.id);
    const attemptRequest = eventStore.get(revision.correctsAttemptId);
    const existingRequest = eventStore.get(revision.id);
    const revisionsRequest = eventStore.index("questionId").getAll(revision.target.id);
    let questionReady = false;
    let attemptReady = false;
    let existingReady = false;
    let revisionsReady = false;
    let question = null;
    let attempt = null;
    let existing = null;
    let priorRevisions = [];
    let duplicate = false;
    let failure = null;

    const commitWhenReady = () => {
      if (!questionReady || !attemptReady || !existingReady || !revisionsReady || failure) return;
      if (!question) {
        failure = new Error("The exam question must exist before correcting its marking.");
        try { tx.abort(); } catch {}
        return;
      }
      if (existing) {
        if (!examQuestionEvidenceEqual(existing, revision)) {
          failure = new Error("This marking revision ID already exists with different evidence; no event was overwritten.");
          try { tx.abort(); } catch {}
          return;
        }
        duplicate = true;
        return;
      }
      if (!attempt || attempt.modelVersion !== EXAM_QUESTION_EVIDENCE_MODEL) {
        failure = new Error("A marking revision must reference an existing immutable attempt.");
        try { tx.abort(); } catch {}
        return;
      }
      try {
        validateExamQuestionMarkingRevision(question, attempt, revision);
        priorRevisions = validateExamQuestionMarkingRevisionChain(
          attempt,
          priorRevisions.filter((row) =>
            row.modelVersion === EXAM_QUESTION_MARKING_REVISION_MODEL &&
            row.correctsAttemptId === attempt.id
          )
        );
        const previous = priorRevisions[priorRevisions.length - 1] || null;
        if (revision.revisionNumber !== priorRevisions.length + 1 ||
            (revision.supersedesRevisionId || null) !== (previous?.id || null)) {
          throw new Error("This marking revision is stale. Refresh the attempt's correction history and try again.");
        }
        if (revision.occurredAt < Number(attempt.occurredAt) ||
            (previous && revision.occurredAt <= Number(previous.occurredAt))) {
          throw new Error("A marking revision must be later than the attempt and previous correction.");
        }
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch {}
        return;
      }
      eventStore.add(revision);
      queueSyncUpsert(tx, "examQuestionAttempts", revision);
    };

    questionRequest.onsuccess = () => {
      question = questionRequest.result || null;
      questionReady = true;
      commitWhenReady();
    };
    questionRequest.onerror = () => {
      failure = questionRequest.error || new Error("Unable to load the exam question.");
      try { tx.abort(); } catch {}
    };
    attemptRequest.onsuccess = () => {
      attempt = attemptRequest.result || null;
      attemptReady = true;
      commitWhenReady();
    };
    attemptRequest.onerror = () => {
      failure = attemptRequest.error || new Error("Unable to load the original attempt.");
      try { tx.abort(); } catch {}
    };
    existingRequest.onsuccess = () => {
      existing = existingRequest.result || null;
      existingReady = true;
      commitWhenReady();
    };
    existingRequest.onerror = () => {
      failure = existingRequest.error || new Error("Unable to check for a duplicate marking revision.");
      try { tx.abort(); } catch {}
    };
    revisionsRequest.onsuccess = () => {
      priorRevisions = revisionsRequest.result || [];
      revisionsReady = true;
      commitWhenReady();
    };
    revisionsRequest.onerror = () => {
      failure = revisionsRequest.error || new Error("Unable to load marking revision history.");
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      emitDBChange({
        type: "upsert-exam-question-attempt",
        store: "examQuestionAttempts",
        id: revision.id,
        record: revision,
        duplicate
      });
      resolve({ revision, duplicate });
    };
    tx.onerror = () => reject(failure || tx.error || new Error("Marking revision transaction failed."));
    tx.onabort = () => reject(failure || tx.error || new Error("Marking revision was aborted."));
  });
}

/**
 * Explicit full-backup replacement for the two related collections. Questions
 * are editable, but an existing attempt ID remains immutable. Attempts must
 * point to an included question and matching contentVersion.
 */
export function replaceExamQuestionData({ questions = [], attempts = [], markingRevisions = [] } = {}) {
  let questionRows;
  let attemptRows;
  let revisionRows;
  try {
    questionRows = uniqueRecordsById(
      questions,
      (record) => createExamQuestionRecord(record),
      "exam-question"
    );
    attemptRows = uniqueRecordsById(
      attempts,
      normalizeStoredExamQuestionAttempt,
      "exam-question attempt"
    );
    revisionRows = uniqueRecordsById(
      markingRevisions,
      normalizeStoredExamQuestionMarkingRevision,
      "exam-question marking revision"
    );
    const questionById = new Map(questionRows.map((record) => [record.id, record]));
    const attemptById = new Map(attemptRows.map((record) => [record.id, record]));
    for (const attempt of attemptRows) {
      const question = questionById.get(attempt.target.id);
      if (!question) throw new Error("Attempt " + attempt.id + " references a question missing from the imported question bank.");
      if (!getExamQuestionContentVersion(question, attempt.questionVersion)) {
        throw new Error("Attempt " + attempt.id + " references a question content version missing from its record.");
      }
      validateExamQuestionCriterionOutcomes(question, attempt);
    }
    const revisionsByAttempt = new Map();
    for (const revision of revisionRows) {
      const question = questionById.get(revision.target.id);
      const attempt = attemptById.get(revision.correctsAttemptId);
      if (!question) throw new Error("Marking revision " + revision.id + " references a question missing from the imported question bank.");
      if (!attempt) throw new Error("Marking revision " + revision.id + " references an attempt missing from the imported attempt history.");
      validateExamQuestionMarkingRevision(question, attempt, revision);
      const rows = revisionsByAttempt.get(attempt.id) || [];
      rows.push(revision);
      revisionsByAttempt.set(attempt.id, rows);
    }
    for (const [attemptId, revisions] of revisionsByAttempt) {
      validateExamQuestionMarkingRevisionChain(attemptById.get(attemptId), revisions);
    }
  } catch (error) {
    return Promise.reject(error);
  }

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("examQuestions") ||
        !db.objectStoreNames.contains("examQuestionAttempts")) {
      return reject(new Error("Exam-question backup storage is unavailable."));
    }
    const tx = mutationTransaction(["examQuestions", "examQuestionAttempts"]);
    const questionStore = tx.objectStore("examQuestions");
    const eventStore = tx.objectStore("examQuestionAttempts");
    const questionRead = questionStore.getAll();
    const eventRead = eventStore.getAll();
    let questionReadDone = false;
    let eventReadDone = false;
    let failure = null;
    const changedQuestionIds = [];
    const changedEventIds = [];
    const nextEvents = [...attemptRows, ...revisionRows];

    const reconcile = () => {
      if (!questionReadDone || !eventReadDone || failure) return;
      const existingQuestions = new Map((questionRead.result || []).map((row) => [String(row.id), row]));
      const existingEvents = new Map((eventRead.result || []).map((row) => [String(row.id), row]));
      const nextQuestions = new Map(questionRows.map((row) => [row.id, row]));
      const nextEventMap = new Map(nextEvents.map((row) => [row.id, row]));

      for (const [id, previous] of existingEvents) {
        const next = nextEventMap.get(id);
        if (next && !examQuestionEvidenceEqual(previous, next)) {
          failure = new Error("Imported data conflicts with immutable exam-question event: " + id);
          try { tx.abort(); } catch {}
          return;
        }
      }

      for (const [id] of existingQuestions) {
        if (nextQuestions.has(id)) continue;
        questionStore.delete(id);
        queueSyncDelete(tx, "examQuestions", id);
        changedQuestionIds.push(id);
      }
      for (const [id, record] of nextQuestions) {
        const previous = existingQuestions.get(id);
        if (previous && examQuestionRecordsEqual(previous, record)) continue;
        questionStore.put(record);
        queueSyncUpsert(tx, "examQuestions", record);
        changedQuestionIds.push(id);
      }

      for (const [id] of existingEvents) {
        if (nextEventMap.has(id)) continue;
        eventStore.delete(id);
        queueSyncDelete(tx, "examQuestionAttempts", id);
        changedEventIds.push(id);
      }
      for (const [id, record] of nextEventMap) {
        if (existingEvents.has(id)) continue;
        eventStore.add(record);
        queueSyncUpsert(tx, "examQuestionAttempts", record);
        changedEventIds.push(id);
      }
    };

    questionRead.onsuccess = () => {
      questionReadDone = true;
      reconcile();
    };
    questionRead.onerror = () => {
      failure = questionRead.error || new Error("Unable to inspect the existing question bank.");
      try { tx.abort(); } catch {}
    };
    eventRead.onsuccess = () => {
      eventReadDone = true;
      reconcile();
    };
    eventRead.onerror = () => {
      failure = eventRead.error || new Error("Unable to inspect existing exam-question events.");
      try { tx.abort(); } catch {}
    };

    tx.oncomplete = () => {
      if (changedQuestionIds.length) {
        emitDBChange({
          type: "bulk-upsert-exam-question",
          store: "examQuestions",
          ids: [...new Set(changedQuestionIds)]
        });
      }
      if (changedEventIds.length) {
        emitDBChange({
          type: "bulk-upsert-exam-question-attempt",
          store: "examQuestionAttempts",
          ids: [...new Set(changedEventIds)]
        });
      }
      resolve({
        questionCount: questionRows.length,
        attemptCount: attemptRows.length,
        markingRevisionCount: revisionRows.length,
        changedQuestionCount: new Set(changedQuestionIds).size,
        changedAttemptCount: new Set(changedEventIds).size,
        changedAttemptEventCount: new Set(changedEventIds).size
      });
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Exam-question backup replacement was aborted."));
  });
}

export function clearExamQuestionData() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("examQuestions") ||
        !db.objectStoreNames.contains("examQuestionAttempts")) return resolve(0);
    const tx = mutationTransaction(["examQuestions", "examQuestionAttempts"]);
    const questions = tx.objectStore("examQuestions");
    const attempts = tx.objectStore("examQuestionAttempts");
    queueSyncClear(tx, "examQuestions", questions);
    queueSyncClear(tx, "examQuestionAttempts", attempts);
    questions.clear();
    attempts.clear();
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "examQuestions" });
      emitDBChange({ type: "clear", store: "examQuestionAttempts" });
      resolve(true);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Exam-question data clear was aborted."));
  });
}


// ---------------------------------------------------------------------------
// Resumable learning-session snapshots
// ---------------------------------------------------------------------------

const LEARNING_SESSION_STORE_SCHEMA = 1;
const LEARNING_SESSION_TERMINAL_STATUSES = new Set(["completed", "stopped"]);
const MAX_LEARNING_SESSION_RECORD_BYTES = 320 * 1024;

function normalizeLearningSessionRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new TypeError("A learning-session record must be an object.");
  }
  const id = String(record.id || "").trim();
  if (!id || id.length > 128) throw new TypeError("A learning-session record requires a valid ID.");
  if (Number(record.schemaVersion) !== LEARNING_SESSION_STORE_SCHEMA) {
    throw new TypeError("Unsupported learning-session record schema.");
  }
  const statuses = new Set(["ready", "active", "paused", "completed", "stopped"]);
  if (!statuses.has(record.status)) throw new TypeError("Invalid learning-session status.");
  if (!["first-pass", "repair-sweep", "completed", "stopped"].includes(record.phase)) {
    throw new TypeError("Invalid learning-session phase.");
  }
  if (!Array.isArray(record.items) || record.items.length < 1) {
    throw new TypeError("A learning session must contain at least one item.");
  }
  if (!Array.isArray(record.events) || !Array.isArray(record.repairQueue) ||
      !Array.isArray(record.futureObligations)) {
    throw new TypeError("Learning-session events and queues must be arrays.");
  }
  const itemIds = new Set();
  for (const item of record.items) {
    if (!item || typeof item !== "object" || Array.isArray(item) ||
        typeof item.id !== "string" || !item.id.trim()) {
      throw new TypeError("Every learning-session item requires a stable ID.");
    }
    if (itemIds.has(item.id)) throw new TypeError("Duplicate learning-session item ID: " + item.id);
    itemIds.add(item.id);
    if (!["memory", "exam-question"].includes(item.activity)) {
      throw new TypeError("Unsupported learning-session activity: " + item.activity);
    }
    if (!Number.isFinite(Number(item.estimatedDurationMs)) || Number(item.estimatedDurationMs) <= 0) {
      throw new TypeError("Every learning-session item requires a positive duration estimate.");
    }
  }
  for (const idValue of [...record.repairQueue, ...record.items.map((item) => item.id)]) {
    if (!itemIds.has(idValue)) throw new TypeError("A learning-session queue references an item outside the session.");
  }
  for (const event of record.events) {
    if (!event || typeof event !== "object" || typeof event.type !== "string" ||
        !Number.isFinite(Number(event.at)) || Number(event.at) < 0) {
      throw new TypeError("Every learning-session event requires a type and timestamp.");
    }
  }
  const normalized = {
    ...record,
    id,
    createdAt: Number(record.createdAt),
    updatedAt: Number(record.updatedAt),
    items: record.items,
    events: record.events,
    repairQueue: record.repairQueue,
    futureObligations: record.futureObligations
  };
  if (!Number.isFinite(normalized.createdAt) || normalized.createdAt < 0 ||
      !Number.isFinite(normalized.updatedAt) || normalized.updatedAt < normalized.createdAt) {
    throw new TypeError("Learning-session timestamps are invalid.");
  }
  const bytes = new TextEncoder().encode(JSON.stringify(normalized)).byteLength;
  if (bytes > MAX_LEARNING_SESSION_RECORD_BYTES) {
    throw new RangeError("This learning-session record exceeds the 320 KiB storage limit.");
  }
  return normalized;
}

const LEARNING_SESSION_IMMUTABLE_ITEM_FIELDS = Object.freeze([
  "id",
  "targetId",
  "activity",
  "kind",
  "order",
  "estimatedDurationMs",
  "priorityScore",
  "nativePriorityScore",
  "relativePriority",
  "strategicAdjustment",
  "futureObligation",
  "futureObligationAdjustment",
  "futureObligationSources",
  "priorityReasons",
  "decisionInputs",
  "selectionReason",
  "contentVersion"
]);

function assertLearningSessionManifestUnchanged(previous, next) {
  const immutableSessionFields = [
    "planId",
    "planSessionIndex",
    "context",
    "policy",
    "estimatedStudyMs"
  ];
  for (const field of immutableSessionFields) {
    if (JSON.stringify(previous[field] ?? null) !== JSON.stringify(next[field] ?? null)) {
      throw new Error("A saved learning-session planning field cannot be rewritten: " + field + ".");
    }
  }
  if (previous.items.length !== next.items.length) {
    throw new Error("A saved learning-session manifest cannot add or remove items.");
  }
  for (let index = 0; index < previous.items.length; index += 1) {
    const before = previous.items[index];
    const after = next.items[index];
    for (const field of LEARNING_SESSION_IMMUTABLE_ITEM_FIELDS) {
      if (JSON.stringify(before[field] ?? null) !== JSON.stringify(after[field] ?? null)) {
        throw new Error(
          "A saved learning-session decision field cannot be rewritten: " +
          String(before.id || index) + "." + field + "."
        );
      }
    }
  }
}

function assertLearningSessionProgressAppendOnly(previous, next) {
  for (let index = 0; index < previous.items.length; index += 1) {
    const before = previous.items[index];
    const after = next.items[index];
    if (before.firstPass != null &&
        JSON.stringify(before.firstPass) !== JSON.stringify(after.firstPass)) {
      throw new Error("A recorded first-pass outcome cannot be rewritten: " + before.id + ".");
    }
    if (Number(after.repairAttempts || 0) < Number(before.repairAttempts || 0)) {
      throw new Error("Learning-session repair attempts cannot move backwards: " + before.id + ".");
    }
    if (Array.isArray(before.repairReasons) && before.repairReasons.length > 0 &&
        JSON.stringify(before.repairReasons) !== JSON.stringify(after.repairReasons)) {
      throw new Error("Recorded repair reasons cannot be rewritten: " + before.id + ".");
    }
    if (["resolved-for-now", "future-obligation", "not-required"].includes(before.repairStatus) &&
        before.repairStatus !== after.repairStatus) {
      throw new Error("A final repair disposition cannot be rewritten: " + before.id + ".");
    }
  }

  if (next.repairCursor < previous.repairCursor) {
    throw new Error("A learning-session repair cursor cannot move backwards.");
  }
  if (next.repairQueue.length < previous.repairQueue.length) {
    throw new Error("A learning-session repair queue cannot be truncated.");
  }
  for (let index = 0; index < previous.repairQueue.length; index += 1) {
    if (previous.repairQueue[index] !== next.repairQueue[index]) {
      throw new Error("Existing repair-queue order cannot be rewritten.");
    }
  }
  if (next.futureObligations.length < previous.futureObligations.length) {
    throw new Error("Learning-session future obligations cannot be removed or truncated.");
  }
  for (let index = 0; index < previous.futureObligations.length; index += 1) {
    if (JSON.stringify(previous.futureObligations[index]) !== JSON.stringify(next.futureObligations[index])) {
      throw new Error("Existing future obligations cannot be rewritten or reordered.");
    }
  }

  for (const field of ["startedAt", "completedAt", "stoppedAt"]) {
    if (previous[field] != null && Number(previous[field]) !== Number(next[field])) {
      throw new Error("A saved learning-session timestamp cannot be rewritten: " + field + ".");
    }
  }
}

function assertLearningSessionHistoryAppendOnly(previous, next) {
  if (Number(previous.schemaVersion) !== Number(next.schemaVersion)) {
    throw new Error("A saved learning session cannot change schema version.");
  }
  if (Number(previous.createdAt) !== Number(next.createdAt)) {
    throw new Error("A saved learning session cannot change its creation time.");
  }
  if (LEARNING_SESSION_TERMINAL_STATUSES.has(previous.status) &&
      JSON.stringify(previous) !== JSON.stringify(next)) {
    throw new Error("A completed or stopped learning session is immutable.");
  }
  assertLearningSessionManifestUnchanged(previous, next);
  assertLearningSessionProgressAppendOnly(previous, next);
  if (Number(next.updatedAt) < Number(previous.updatedAt)) {
    throw new Error("A learning-session update cannot move backwards in time.");
  }
  if (next.events.length < previous.events.length) {
    throw new Error("Learning-session event history is append-only.");
  }
  for (let index = 0; index < previous.events.length; index += 1) {
    if (JSON.stringify(previous.events[index]) !== JSON.stringify(next.events[index])) {
      throw new Error("Existing learning-session events cannot be edited or reordered.");
    }
  }
  if (JSON.stringify(previous) !== JSON.stringify(next) &&
      next.events.length === previous.events.length) {
    throw new Error("Every learning-session state change must append an audit event.");
  }
}

/** Read one account-owned resumable session snapshot. */
export function getLearningSession(id) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningSessions")) return resolve(null);
    const tx = db.transaction("learningSessions", "readonly");
    const request = tx.objectStore("learningSessions").get(String(id || ""));
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

/** Return session snapshots, most recently updated first. */
export function getAllLearningSessions() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningSessions")) return resolve([]);
    const tx = db.transaction("learningSessions", "readonly");
    const request = tx.objectStore("learningSessions").getAll();
    request.onsuccess = () => {
      const rows = request.result || [];
      rows.sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Persist the complete current session snapshot. The event history is an
 * append-only audit trail; this operation may advance state but cannot rewrite
 * previously recorded events.
 */
export function saveLearningSession(sessionRecord) {
  let record;
  try {
    record = normalizeLearningSessionRecord(sessionRecord);
  } catch (error) {
    return Promise.reject(error);
  }

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningSessions")) {
      return reject(new Error("Learning-session storage is unavailable."));
    }
    const tx = mutationTransaction("learningSessions");
    const store = tx.objectStore("learningSessions");
    const request = store.get(record.id);
    let failure = null;
    request.onsuccess = () => {
      const previous = request.result || null;
      if (previous) {
        try {
          assertLearningSessionHistoryAppendOnly(previous, record);
        } catch (error) {
          failure = error;
          try { tx.abort(); } catch {}
          return;
        }
      }
      store.put(record);
      queueSyncUpsert(tx, "learningSessions", record);
    };
    request.onerror = () => {
      failure = request.error || new Error("Unable to inspect the existing learning session.");
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-learning-session", store: "learningSessions", ids: [record.id] });
      resolve(record);
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Learning-session save was aborted."));
  });
}

/**
 * Explicit full-backup replacement for session snapshots. Existing events with
 * matching session IDs must remain byte-for-byte identical prefixes. Sessions
 * missing from the replacement are removed because the user explicitly chose
 * to replace the full local dataset.
 */
export function replaceLearningSessions(sessions = []) {
  let rows;
  try {
    rows = uniqueRecordsById(sessions, normalizeLearningSessionRecord, "learning session");
  } catch (error) {
    return Promise.reject(error);
  }
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningSessions")) {
      return reject(new Error("Learning-session backup storage is unavailable."));
    }
    const tx = mutationTransaction("learningSessions");
    const store = tx.objectStore("learningSessions");
    const read = store.getAll();
    let failure = null;
    read.onsuccess = () => {
      const existing = new Map((read.result || []).map((item) => [item.id, item]));
      const next = new Map(rows.map((item) => [item.id, item]));
      for (const [id, previous] of existing) {
        const replacement = next.get(id);
        if (replacement) {
          try {
            assertLearningSessionHistoryAppendOnly(previous, replacement);
          } catch (error) {
            failure = error;
            try { tx.abort(); } catch {}
            return;
          }
        } else {
          store.delete(id);
          queueSyncDelete(tx, "learningSessions", id);
        }
      }
      for (const [id, replacement] of next) {
        if (existing.has(id)) continue;
        store.add(replacement);
        queueSyncUpsert(tx, "learningSessions", replacement);
      }
      for (const [id, replacement] of next) {
        const previous = existing.get(id);
        if (!previous || JSON.stringify(previous) === JSON.stringify(replacement)) continue;
        store.put(replacement);
        queueSyncUpsert(tx, "learningSessions", replacement);
      }
    };
    read.onerror = () => {
      failure = read.error || new Error("Unable to inspect existing learning sessions.");
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      emitDBChange({
        type: "bulk-upsert-learning-session",
        store: "learningSessions",
        ids: rows.map((item) => item.id)
      });
      resolve(rows.length);
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Learning-session backup replacement was aborted."));
  });
}

export function clearLearningSessions() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningSessions")) return resolve(0);
    const tx = mutationTransaction("learningSessions");
    const store = tx.objectStore("learningSessions");
    queueSyncClear(tx, "learningSessions", store);
    store.clear();
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "learningSessions" });
      resolve(true);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Learning-session clear was aborted."));
  });
}


/** Normalize a plan revision through the same pure contract used by Scheduler. */
function normalizeStoredSchedulerPlanRevision(input) {
  return createSchedulerPlanRevisionManifest({
    id: input?.id,
    revisionNumber: input?.revisionNumber,
    seriesKey: input?.seriesKey,
    subjectId: input?.subjectId,
    subjectKey: input?.subjectKey,
    createdAt: input?.createdAt,
    todayDateKey: input?.todayDateKey,
    horizonEndDateKey: input?.horizonEndDateKey,
    timeZone: input?.timeZone,
    planningPolicyVersion: input?.planningPolicyVersion,
    availabilityPolicyVersion: input?.availabilityPolicyVersion,
    activityMode: input?.activityMode,
    examMode: input?.examMode,
    status: input?.status,
    daySummaries: input?.daySummaries || [],
    dayPlans: input?.dayPlans || [],
    sessions: input?.sessions || [],
    deferred: input?.deferred || [],
    unestimated: input?.unestimated || [],
    revisionReservations: input?.revisionReservations ?? null,
    replanTriggers: input?.replanTriggers || [],
    sourceWatermarks: input?.sourceWatermarks ?? null,
    policyVersions: input?.policyVersions || {}
  });
}

/** Return canonical plan revisions, newest first. */
export function getAllSchedulerPlanRevisions() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("schedulerPlanRevisions")) return resolve([]);
    const tx = db.transaction("schedulerPlanRevisions", "readonly");
    const request = tx.objectStore("schedulerPlanRevisions").getAll();
    request.onsuccess = () => {
      const rows = request.result || [];
      rows.sort((left, right) =>
        Number(right.createdAt || 0) - Number(left.createdAt || 0) ||
        Number(right.revisionNumber || 0) - Number(left.revisionNumber || 0) ||
        String(left.id || "").localeCompare(String(right.id || ""))
      );
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

/** Read one immutable revision from the current account-owned workspace. */
export function getSchedulerPlanRevision(id) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("schedulerPlanRevisions")) return resolve(null);
    const tx = db.transaction("schedulerPlanRevisions", "readonly");
    const request = tx.objectStore("schedulerPlanRevisions").get(String(id || ""));
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Atomically allocate the next revision number for a series and append its
 * immutable snapshot. Readwrite transactions on this store serialize across
 * tabs sharing the same IndexedDB workspace; the unique compound index is a
 * second line of defence against duplicate local revision numbers.
 *
 * The builder must be synchronous because IndexedDB transactions cannot be
 * kept alive across arbitrary asynchronous work.
 */
export function saveSchedulerPlanRevision(seriesKey, buildRecord) {
  const series = String(seriesKey || "").trim();
  if (!series) return Promise.reject(new TypeError("A Scheduler revision series key is required."));
  if (typeof buildRecord !== "function") {
    return Promise.reject(new TypeError("A synchronous Scheduler revision builder is required."));
  }

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("schedulerPlanRevisions")) {
      return reject(new Error("Scheduler plan revision storage is unavailable."));
    }
    const tx = mutationTransaction("schedulerPlanRevisions");
    const store = tx.objectStore("schedulerPlanRevisions");
    const range = IDBKeyRange.bound([series, 0], [series, Number.MAX_SAFE_INTEGER]);
    const read = store.index("seriesRevision").getAll(range);
    let record = null;
    let failure = null;
    read.onsuccess = () => {
      try {
        const previousMaximum = (read.result || []).reduce(
          (maximum, row) => Math.max(maximum, Number(row.revisionNumber) || 0),
          0
        );
        const nextRevisionNumber = previousMaximum + 1;
        record = normalizeStoredSchedulerPlanRevision(buildRecord(nextRevisionNumber));
        if (record.seriesKey !== series || record.revisionNumber !== nextRevisionNumber) {
          throw new Error("The Scheduler revision builder must preserve its series and allocated revision number.");
        }
        store.add(record);
        queueSyncUpsert(tx, "schedulerPlanRevisions", record);
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch {}
      }
    };
    read.onerror = () => {
      failure = read.error || new Error("Unable to allocate a Scheduler plan revision number.");
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      emitDBChange({
        type: "upsert-scheduler-plan-revision",
        store: "schedulerPlanRevisions",
        ids: [record.id]
      });
      resolve(record);
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Scheduler plan revision save was aborted."));
  });
}

/** Explicit full-backup replacement; an existing revision ID cannot be rewritten. */
export function replaceSchedulerPlanRevisions(revisions = []) {
  let rows;
  try {
    if (!Array.isArray(revisions)) throw new TypeError("Scheduler plan revisions must be an array.");
    rows = revisions.map(normalizeStoredSchedulerPlanRevision);
    const ids = new Set();
    for (const row of rows) {
      if (ids.has(row.id)) throw new RangeError("Scheduler plan revision backup contains a duplicate ID.");
      ids.add(row.id);
    }
  } catch (error) {
    return Promise.reject(error);
  }

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("schedulerPlanRevisions")) {
      return reject(new Error("Scheduler plan revision backup storage is unavailable."));
    }
    const tx = mutationTransaction("schedulerPlanRevisions");
    const store = tx.objectStore("schedulerPlanRevisions");
    const read = store.getAll();
    let failure = null;
    read.onsuccess = () => {
      const existing = new Map((read.result || []).map((item) => [item.id, item]));
      const next = new Map(rows.map((item) => [item.id, item]));
      for (const [id, previous] of existing) {
        const replacement = next.get(id);
        if (replacement && JSON.stringify(previous) !== JSON.stringify(replacement)) {
          failure = new Error("An existing Scheduler plan revision is immutable and cannot be rewritten.");
          try { tx.abort(); } catch {}
          return;
        }
        if (!replacement) {
          store.delete(id);
          queueSyncDelete(tx, "schedulerPlanRevisions", id);
        }
      }
      for (const [id, replacement] of next) {
        if (existing.has(id)) continue;
        store.add(replacement);
        queueSyncUpsert(tx, "schedulerPlanRevisions", replacement);
      }
    };
    read.onerror = () => {
      failure = read.error || new Error("Unable to inspect existing Scheduler plan revisions.");
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      emitDBChange({
        type: "bulk-upsert-scheduler-plan-revision",
        store: "schedulerPlanRevisions",
        ids: rows.map((item) => item.id)
      });
      resolve(rows.length);
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Scheduler plan revision replacement was aborted."));
  });
}

export function clearSchedulerPlanRevisions() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("schedulerPlanRevisions")) return resolve(0);
    const tx = mutationTransaction("schedulerPlanRevisions");
    const store = tx.objectStore("schedulerPlanRevisions");
    queueSyncClear(tx, "schedulerPlanRevisions", store);
    store.clear();
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "schedulerPlanRevisions" });
      resolve(true);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Scheduler plan revision clear was aborted."));
  });
}

// ---------------------------------------------------------------------------
// Shared learning targets and canonical practice-item associations
// ---------------------------------------------------------------------------

function normalizeStoredLearningTarget(input, { now = Date.now() } = {}) {
  return createLearningTargetRecord(input, { now });
}

function normalizeStoredLearningTargetPrerequisite(input, { now = Date.now() } = {}) {
  const edge = createLearningTargetPrerequisite(input, { now });
  if (input?.id != null && String(input.id) !== edge.id) {
    throw new TypeError("A learning-target prerequisite ID must match its stable relationship identity.");
  }
  return edge;
}

function normalizeStoredPracticeTargetLink(input, { now = Date.now() } = {}) {
  const link = createPracticeTargetLink(input, { now });
  if (input?.id != null && String(input.id) !== link.id) {
    throw new TypeError("A practice-to-target link ID must match its stable association identity.");
  }
  return {
    ...link,
    practiceItemKey: practiceItemRefKey(link.practiceItem)
  };
}

function practiceItemStoreName(reference) {
  switch (reference?.kind) {
    case "memory-card": return "cards";
    case "memory-quote": return "quotes";
    case "memory-analysis": return "nodes";
    case "exam-question": return "examQuestions";
    default: throw new TypeError("Unsupported canonical practice-item kind.");
  }
}

function validatePracticeItemSource(reference, sourceRecord) {
  if (!sourceRecord) {
    throw new Error("The canonical practice item must exist before it can be linked to a learning target.");
  }
  if (reference.kind === "memory-analysis" && sourceRecord.type !== "analysis") {
    throw new Error("A Memory analysis link must reference a canonical analysis record.");
  }
  if (reference.kind === "exam-question") {
    const version = reference.contentVersion == null
      ? Math.max(1, Math.floor(Number(sourceRecord.contentVersion) || 1))
      : reference.contentVersion;
    const content = getExamQuestionContentVersion(sourceRecord, version);
    if (!content) {
      throw new Error("The practice link references an exam-question content version that does not exist.");
    }
    if (reference.partId && !(Array.isArray(content.parts) ? content.parts : [])
      .some((part) => String(part?.id || "") === reference.partId)) {
      throw new Error("The practice link references a question part that does not exist in that content version.");
    }
  }
  return true;
}

export async function getAllTopics() {
  const rows = await readAll("topics");
  return rows.sort((a, b) =>
    String(a.subjectId).localeCompare(String(b.subjectId)) ||
    Number(a.order || 0) - Number(b.order || 0) ||
    String(a.title).localeCompare(String(b.title)) ||
    String(a.id).localeCompare(String(b.id))
  );
}

export async function getTopicsForSubject(subjectId, { includeArchived = false } = {}) {
  const id = String(subjectId || "");
  return (await getAllTopics()).filter((topic) =>
    topic.subjectId === id && (includeArchived || topic.status !== "archived")
  );
}

export async function saveTopic(input = {}) {
  const subjectId = String(input.subjectId || "").trim();
  const subject = await getSubject(subjectId);
  if (!subject) throw new Error("Choose an existing subject for this topic.");
  const existing = await getAllTopics();
  const candidate = normalizeTopic({
    ...input,
    subjectId,
    order: input.order ?? existing.filter((topic) => topic.subjectId === subjectId).length
  });
  const previous = existing.find((topic) => topic.id === candidate.id);
  const duplicate = existing.find((topic) =>
    topic.id !== candidate.id &&
    topic.subjectId === subjectId &&
    topic.title.toLocaleLowerCase() === candidate.title.toLocaleLowerCase() &&
    (!previous || topic.title.toLocaleLowerCase() !== previous.title.toLocaleLowerCase())
  );
  if (duplicate) throw new Error("A topic with this name already exists in the subject.");
  const saved = { ...candidate, createdAt: previous?.createdAt ?? candidate.createdAt, updatedAt: Date.now() };
  await writeRows("topics", [saved]);
  return saved;
}

export async function archiveTopic(topicId) {
  const topic = (await getAllTopics()).find((row) => row.id === String(topicId || ""));
  if (!topic) return null;
  return saveTopic({ ...topic, status: "archived" });
}

export async function getAllTopicRevisionEvents() {
  const rows = await readAll("topicRevisionEvents");
  return rows.sort((a, b) =>
    Number(a.occurredAt) - Number(b.occurredAt) ||
    String(a.id).localeCompare(String(b.id))
  );
}

export async function recordTopicRevision(topicId, details = {}) {
  const id = String(topicId || "").trim();
  if (!id) throw new Error("Choose a topic before recording revision.");
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("topics") ||
        !db.objectStoreNames.contains("topicRevisionEvents")) {
      return reject(new Error("Topic revision storage is unavailable."));
    }
    const tx = mutationTransaction(["topics", "topicRevisionEvents"]);
    const topicRequest = tx.objectStore("topics").get(id);
    let event = null;
    let failure = null;
    topicRequest.onsuccess = () => {
      const topic = topicRequest.result;
      if (!topic || topic.status === "archived") {
        failure = new Error("This topic is unavailable or archived.");
        try { tx.abort(); } catch {}
        return;
      }
      try {
        event = createTopicRevisionEvent({
          topicId: topic.id,
          subjectId: topic.subjectId,
          occurredAt: details.occurredAt,
          note: details.note
        });
        tx.objectStore("topicRevisionEvents").add(event);
        queueSyncUpsert(tx, "topicRevisionEvents", event);
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch {}
      }
    };
    topicRequest.onerror = () => {
      failure = topicRequest.error || new Error("Unable to load the selected topic.");
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      emitDBChange({ type: "upsert-topic-revision-event", store: "topicRevisionEvents", ids: [event.id] });
      resolve(event);
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Topic revision could not be recorded."));
  });
}

export async function replaceTopicData({ topics = [], revisionEvents = [] } = {}) {
  let topicRows;
  let eventRows;
  try {
    topicRows = uniqueRecordsById(
      topics,
      (record) => {
        if (!record?.id) throw new Error("Topic backup records must have stable IDs.");
        return normalizeTopic(record, { now: Number(record?.createdAt) || 0 });
      },
      "topic"
    );
    eventRows = uniqueRecordsById(
      revisionEvents,
      (record) => {
        if (!record?.id) throw new Error("Topic revision backup records must have stable IDs.");
        return createTopicRevisionEvent(record, { now: Number(record?.createdAt) || 0 });
      },
      "topic revision event"
    );
    const topicIds = new Set(topicRows.map((topic) => topic.id));
    for (const event of eventRows) {
      if (!topicIds.has(event.topicId)) {
        throw new Error("Topic revision " + event.id + " references a missing topic.");
      }
    }
  } catch (error) {
    return Promise.reject(error);
  }

  return (async () => {
    const subjectIds = new Set((await getAllSubjects()).map((subject) => subject.id));
    for (const topic of topicRows) {
      if (!subjectIds.has(topic.subjectId)) {
        throw new Error("Topic " + topic.id + " references a missing subject.");
      }
    }

    return new Promise((resolve, reject) => {
      if (!db || !db.objectStoreNames.contains("topics") ||
          !db.objectStoreNames.contains("topicRevisionEvents")) {
        return reject(new Error("Topic backup storage is unavailable."));
      }
      const tx = mutationTransaction(["topics", "topicRevisionEvents"]);
      const topicStore = tx.objectStore("topics");
      const eventStore = tx.objectStore("topicRevisionEvents");
      const topicRead = topicStore.getAll();
      const eventRead = eventStore.getAll();
      let topicsReady = false;
      let eventsReady = false;
      let failure = null;
      const changedTopicIds = [];
      const deletedTopicIds = [];
      const changedEventIds = [];
      const deletedEventIds = [];

      const reconcile = () => {
        if (!topicsReady || !eventsReady || failure) return;
        const existingTopics = new Map((topicRead.result || []).map((row) => [row.id, row]));
        const existingEvents = new Map((eventRead.result || []).map((row) => [row.id, row]));
        const nextTopics = new Map(topicRows.map((row) => [row.id, row]));
        const nextEvents = new Map(eventRows.map((row) => [row.id, row]));

        for (const [id] of existingEvents) {
          if (nextEvents.has(id)) continue;
          eventStore.delete(id);
          queueSyncDelete(tx, "topicRevisionEvents", id);
          deletedEventIds.push(id);
        }
        for (const [id, row] of nextEvents) {
          const previous = existingEvents.get(id);
          if (previous && JSON.stringify(previous) === JSON.stringify(row)) continue;
          eventStore.put(row);
          queueSyncUpsert(tx, "topicRevisionEvents", row);
          changedEventIds.push(id);
        }
        for (const [id] of existingTopics) {
          if (nextTopics.has(id)) continue;
          topicStore.delete(id);
          queueSyncDelete(tx, "topics", id);
          deletedTopicIds.push(id);
        }
        for (const [id, row] of nextTopics) {
          const previous = existingTopics.get(id);
          if (previous && JSON.stringify(previous) === JSON.stringify(row)) continue;
          topicStore.put(row);
          queueSyncUpsert(tx, "topics", row);
          changedTopicIds.push(id);
        }
      };

      topicRead.onsuccess = () => { topicsReady = true; reconcile(); };
      eventRead.onsuccess = () => { eventsReady = true; reconcile(); };
      topicRead.onerror = () => {
        failure = topicRead.error || new Error("Unable to inspect existing topics.");
        try { tx.abort(); } catch {}
      };
      eventRead.onerror = () => {
        failure = eventRead.error || new Error("Unable to inspect existing topic revision history.");
        try { tx.abort(); } catch {}
      };

      tx.oncomplete = () => {
        if (changedTopicIds.length) emitDBChange({
          type: "bulk-upsert-topic",
          store: "topics",
          ids: [...new Set(changedTopicIds)]
        });
        if (deletedTopicIds.length) emitDBChange({
          type: "delete-topic",
          store: "topics",
          ids: [...new Set(deletedTopicIds)]
        });
        if (changedEventIds.length) emitDBChange({
          type: "bulk-upsert-topic-revision-event",
          store: "topicRevisionEvents",
          ids: [...new Set(changedEventIds)]
        });
        if (deletedEventIds.length) emitDBChange({
          type: "delete-topic-revision-event",
          store: "topicRevisionEvents",
          ids: [...new Set(deletedEventIds)]
        });
        resolve({
          topics: topicRows.length,
          revisionEvents: eventRows.length,
          changedTopicCount: new Set(changedTopicIds).size,
          changedRevisionEventCount: new Set(changedEventIds).size
        });
      };
      tx.onerror = () => reject(failure || tx.error);
      tx.onabort = () => reject(failure || tx.error || new Error("Topic backup replacement was aborted."));
    });
  })();
}

async function moveTopicsForSubjectMerge(sourceSubjectId, targetSubjectId) {
  const topics = (await getAllTopics()).filter((topic) => topic.subjectId === sourceSubjectId);
  if (!topics.length) return 0;
  // Revision events retain the subject that owned the topic when the learner
  // reported that revision. Topic ownership moves; historical provenance does not.
  await writeRows("topics", topics.map((topic) => ({
    ...topic,
    subjectId: targetSubjectId,
    updatedAt: Date.now()
  })));
  return topics.length;
}

async function deleteTopicsForSubject(subjectId) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("topics") ||
        !db.objectStoreNames.contains("topicRevisionEvents")) return resolve(0);
    const tx = mutationTransaction(["topics", "topicRevisionEvents"]);
    const topicsStore = tx.objectStore("topics");
    const eventsStore = tx.objectStore("topicRevisionEvents");
    const topicsRequest = topicsStore.index("subjectId").getAll(subjectId);
    const eventsRequest = eventsStore.getAll();
    let topicsReady = false;
    let eventsReady = false;
    let count = 0;
    const apply = () => {
      if (!topicsReady || !eventsReady) return;
      const topics = topicsRequest.result || [];
      const events = eventsRequest.result || [];
      const topicIds = new Set(topics.map((topic) => topic.id));
      for (const event of events) {
        if (!topicIds.has(event.topicId)) continue;
        eventsStore.delete(event.id);
        queueSyncDelete(tx, "topicRevisionEvents", event.id);
      }
      for (const topic of topics) {
        topicsStore.delete(topic.id);
        queueSyncDelete(tx, "topics", topic.id);
      }
      count = topics.length;
    };
    topicsRequest.onsuccess = () => { topicsReady = true; apply(); };
    eventsRequest.onsuccess = () => { eventsReady = true; apply(); };
    topicsRequest.onerror = eventsRequest.onerror = () => {
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      if (count) {
        emitDBChange({ type: "clear", store: "topics" });
        emitDBChange({ type: "clear", store: "topicRevisionEvents" });
      }
      resolve(count);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Unable to remove the subject's topics."));
  });
}

export async function clearTopicData() {
  for (const storeName of ["topicRevisionEvents", "topics"]) {
    await new Promise((resolve, reject) => {
      if (!db || !db.objectStoreNames.contains(storeName)) return resolve();
      const tx = mutationTransaction(storeName);
      const store = tx.objectStore(storeName);
      queueSyncClear(tx, storeName, store);
      store.clear();
      tx.oncomplete = () => {
        emitDBChange({ type: "clear", store: storeName });
        resolve();
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
}

export function getAllLearningTargets() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargets")) return resolve([]);
    const tx = db.transaction("learningTargets", "readonly");
    const request = tx.objectStore("learningTargets").getAll();
    request.onsuccess = () => {
      const rows = request.result || [];
      rows.sort((left, right) =>
        String(left.subjectId).localeCompare(String(right.subjectId)) ||
        String(left.title).localeCompare(String(right.title)) ||
        String(left.id).localeCompare(String(right.id))
      );
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getLearningTarget(id) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargets")) return resolve(null);
    const tx = db.transaction("learningTargets", "readonly");
    const request = tx.objectStore("learningTargets").get(String(id || ""));
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getAllLearningTargetPrerequisites() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargetPrerequisites")) return resolve([]);
    const tx = db.transaction("learningTargetPrerequisites", "readonly");
    const request = tx.objectStore("learningTargetPrerequisites").getAll();
    request.onsuccess = () => {
      const rows = request.result || [];
      rows.sort((left, right) =>
        String(left.subjectId).localeCompare(String(right.subjectId)) ||
        String(left.dependentTargetId).localeCompare(String(right.dependentTargetId)) ||
        String(left.id).localeCompare(String(right.id))
      );
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getLearningTargetPrerequisitesForTarget(targetId) {
  const id = String(targetId || "").trim();
  if (!id) return [];
  const rows = await getAllLearningTargetPrerequisites();
  return rows.filter((edge) =>
    edge.prerequisiteTargetId === id || edge.dependentTargetId === id
  );
}

/** Save a learner-confirmed edge only after validating the complete subject DAG. */
export function saveLearningTargetPrerequisite(input = {}) {
  const now = Date.now();
  let candidate;
  try { candidate = normalizeStoredLearningTargetPrerequisite(input, { now }); }
  catch (error) { return Promise.reject(error); }

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargets") ||
        !db.objectStoreNames.contains("learningTargetPrerequisites")) {
      return reject(new Error("Learning-target prerequisite storage is unavailable."));
    }
    const tx = mutationTransaction(["learningTargets", "learningTargetPrerequisites"]);
    const targetsStore = tx.objectStore("learningTargets");
    const prerequisitesStore = tx.objectStore("learningTargetPrerequisites");
    const targetsRequest = targetsStore.getAll();
    const prerequisitesRequest = prerequisitesStore.getAll();
    let targetsReady = false;
    let prerequisitesReady = false;
    let previous = null;
    let saved = null;
    let changed = false;
    let failure = null;

    const commitWhenReady = () => {
      if (!targetsReady || !prerequisitesReady || failure) return;
      try {
        const targetRows = targetsRequest.result || [];
        previous = (prerequisitesRequest.result || []).find((edge) => edge.id === candidate.id) || null;
        saved = normalizeStoredLearningTargetPrerequisite({
          ...candidate,
          createdAt: previous?.createdAt ?? candidate.createdAt,
          updatedAt: now
        }, { now });
        const nextEdges = (prerequisitesRequest.result || [])
          .filter((edge) => edge.id !== saved.id);
        indexLearningTargetPrerequisites(targetRows, [...nextEdges, saved]);
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch {}
        return;
      }
      if (previous && JSON.stringify({ ...previous, updatedAt: null }) ===
          JSON.stringify({ ...saved, updatedAt: null })) {
        saved = previous;
        return;
      }
      prerequisitesStore.put(saved);
      queueSyncUpsert(tx, "learningTargetPrerequisites", saved);
      changed = true;
    };

    targetsRequest.onsuccess = () => { targetsReady = true; commitWhenReady(); };
    prerequisitesRequest.onsuccess = () => { prerequisitesReady = true; commitWhenReady(); };
    targetsRequest.onerror = prerequisitesRequest.onerror = () => {
      failure = targetsRequest.error || prerequisitesRequest.error ||
        new Error("Unable to validate learning-target prerequisite endpoints.");
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      if (changed) emitDBChange({
        type: "upsert-learning-target-prerequisite",
        store: "learningTargetPrerequisites",
        ids: [saved.id]
      });
      resolve(saved);
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error ||
      new Error("Learning-target prerequisite save was aborted."));
  });
}

/** Remove an edge explicitly; archive is preferable when preserving learner history. */
export function deleteLearningTargetPrerequisite(id) {
  const edgeId = String(id || "").trim();
  if (!edgeId) return Promise.resolve(false);
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargetPrerequisites")) return resolve(false);
    const tx = mutationTransaction("learningTargetPrerequisites");
    const store = tx.objectStore("learningTargetPrerequisites");
    const request = store.get(edgeId);
    let removed = false;
    request.onsuccess = () => {
      if (!request.result) return;
      store.delete(edgeId);
      queueSyncDelete(tx, "learningTargetPrerequisites", edgeId);
      removed = true;
    };
    request.onerror = () => { try { tx.abort(); } catch {} };
    tx.oncomplete = () => {
      if (removed) emitDBChange({
        type: "delete-learning-target-prerequisite",
        store: "learningTargetPrerequisites",
        ids: [edgeId]
      });
      resolve(removed);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Learning-target prerequisite deletion was aborted."));
  });
}

/** Atomically replace the prerequisite collection after validating all endpoints and DAG constraints. */
export function replaceLearningTargetPrerequisiteData(prerequisites = []) {
  let rows;
  try {
    rows = uniqueRecordsById(
      prerequisites,
      (record) => normalizeStoredLearningTargetPrerequisite(record, { now: record?.createdAt ?? 0 }),
      "learning-target prerequisite"
    );
  } catch (error) { return Promise.reject(error); }

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargets") ||
        !db.objectStoreNames.contains("learningTargetPrerequisites")) {
      return reject(new Error("Learning-target prerequisite backup storage is unavailable."));
    }
    const tx = mutationTransaction(["learningTargets", "learningTargetPrerequisites"]);
    const targetsRequest = tx.objectStore("learningTargets").getAll();
    const store = tx.objectStore("learningTargetPrerequisites");
    const existingRequest = store.getAll();
    let targetsReady = false;
    let existingReady = false;
    let failure = null;
    const changedIds = [];
    const deletedIds = [];

    const reconcile = () => {
      if (!targetsReady || !existingReady || failure) return;
      try { indexLearningTargetPrerequisites(targetsRequest.result || [], rows); }
      catch (error) { failure = error; try { tx.abort(); } catch {} return; }
      const existing = new Map((existingRequest.result || []).map((row) => [row.id, row]));
      const next = new Map(rows.map((row) => [row.id, row]));
      for (const [id] of existing) {
        if (next.has(id)) continue;
        store.delete(id);
        queueSyncDelete(tx, "learningTargetPrerequisites", id);
        deletedIds.push(id);
      }
      for (const [id, row] of next) {
        if (existing.has(id) && JSON.stringify(existing.get(id)) === JSON.stringify(row)) continue;
        store.put(row);
        queueSyncUpsert(tx, "learningTargetPrerequisites", row);
        changedIds.push(id);
      }
    };
    targetsRequest.onsuccess = () => { targetsReady = true; reconcile(); };
    existingRequest.onsuccess = () => { existingReady = true; reconcile(); };
    targetsRequest.onerror = existingRequest.onerror = () => {
      failure = targetsRequest.error || existingRequest.error ||
        new Error("Unable to inspect prerequisite backup endpoints.");
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      if (changedIds.length) emitDBChange({
        type: "bulk-upsert-learning-target-prerequisite",
        store: "learningTargetPrerequisites",
        ids: [...new Set(changedIds)]
      });
      if (deletedIds.length) emitDBChange({
        type: "delete-learning-target-prerequisite",
        store: "learningTargetPrerequisites",
        ids: [...new Set(deletedIds)]
      });
      resolve({
        prerequisiteCount: rows.length,
        changedPrerequisiteCount: new Set(changedIds).size,
        deletedPrerequisiteCount: new Set(deletedIds).size
      });
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error ||
      new Error("Learning-target prerequisite backup replacement was aborted."));
  });
}

/** Archive an edge without deleting its confirmation/provenance history. */
export async function archiveLearningTargetPrerequisite(id) {
  const edgeId = String(id || "").trim();
  if (!edgeId) return null;
  const existing = (await getAllLearningTargetPrerequisites()).find((edge) => edge.id === edgeId);
  if (!existing) return null;
  return saveLearningTargetPrerequisite({ ...existing, status: "archived" });
}

export function getAllPracticeTargetLinks() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargetLinks")) return resolve([]);
    const tx = db.transaction("learningTargetLinks", "readonly");
    const request = tx.objectStore("learningTargetLinks").getAll();
    request.onsuccess = () => {
      const rows = request.result || [];
      rows.sort((left, right) => String(left.id).localeCompare(String(right.id)));
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getPracticeTargetLinksForTarget(targetId) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargetLinks")) return resolve([]);
    const tx = db.transaction("learningTargetLinks", "readonly");
    const request = tx.objectStore("learningTargetLinks").index("targetId").getAll(String(targetId || ""));
    request.onsuccess = () => {
      const rows = request.result || [];
      rows.sort((left, right) => String(left.id).localeCompare(String(right.id)));
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Return applicable whole-question/part associations. The pure model handles
 * exact, version-independent and whole-question-to-part fallback semantics.
 */
export async function getPracticeTargetLinksForItem(practiceItem) {
  const [targets, links] = await Promise.all([
    getAllLearningTargets(),
    getAllPracticeTargetLinks()
  ]);
  const graph = indexLearningTargets(targets, links);
  const matchingIds = new Set(getLinksForPracticeItem(graph, practiceItem).map((link) => link.id));
  return links.filter((link) => matchingIds.has(link.id));
}

export async function getPracticeTargetsForItem(practiceItem) {
  const [targets, links] = await Promise.all([
    getAllLearningTargets(),
    getAllPracticeTargetLinks()
  ]);
  const graph = indexLearningTargets(targets, links);
  return getTargetsForPracticeItem(graph, practiceItem);
}

/**
 * Rebuild shared target evidence from canonical event stores on demand.
 * No derived profile is persisted, so source history remains authoritative.
 */
export async function getLearningTargetEvidenceProjection() {
  const [targets, links, memoryEvidence, examEvidence] = await Promise.all([
    getAllLearningTargets(),
    getAllPracticeTargetLinks(),
    getAllLearningEvidence(),
    getAllExamQuestionAttempts()
  ]);
  return projectLearningTargetEvidence({
    targets,
    links,
    memoryEvidence,
    examEvidence
  });
}

/**
 * Rebuild the diagnostic lifecycle view from canonical targets and attempts.
 * No phase is persisted and this does not change scheduling or live SRS.
 */
export async function getLearningTargetLifecycleProjection({
  reactivationSignals = [],
  thresholds = {}
} = {}) {
  const [targets, links, evidenceProjection] = await Promise.all([
    getAllLearningTargets(),
    getAllPracticeTargetLinks(),
    getLearningTargetEvidenceProjection()
  ]);
  return assessLearningTargetLifecycle({
    targets,
    links,
    evidenceProjection,
    reactivationSignals,
    thresholds
  });
}

export async function getPracticeTargetLinksForExamQuestion(questionId, contentVersion = null) {
  const [targets, links] = await Promise.all([
    getAllLearningTargets(),
    getAllPracticeTargetLinks()
  ]);
  const graph = indexLearningTargets(targets, links);
  const matchingIds = new Set(
    getLinksForExamQuestion(graph, { id: questionId, contentVersion }).map((link) => link.id)
  );
  return links.filter((link) => matchingIds.has(link.id));
}

/** Save or update one canonical learning target. Its identity never changes. */
export function saveLearningTarget(input = {}) {
  const id = String(input?.id || "").trim();
  if (!id) return Promise.reject(new TypeError("A learning target requires a stable ID."));
  const now = Date.now();

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargets")) {
      return reject(new Error("Learning-target storage is unavailable."));
    }
    const tx = mutationTransaction("learningTargets");
    const store = tx.objectStore("learningTargets");
    const request = store.get(id);
    let saved = null;
    let failure = null;
    request.onsuccess = () => {
      const previous = request.result || null;
      try {
        saved = normalizeStoredLearningTarget({
          ...input,
          id,
          createdAt: previous?.createdAt ?? input.createdAt ?? now,
          updatedAt: now
        }, { now });
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch {}
        return;
      }
      if (previous && JSON.stringify({ ...previous, updatedAt: null }) ===
          JSON.stringify({ ...saved, updatedAt: null })) {
        saved = previous;
        return;
      }
      store.put(saved);
      queueSyncUpsert(tx, "learningTargets", saved);
    };
    request.onerror = () => {
      failure = request.error || new Error("Unable to inspect the existing learning target.");
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      if (saved && (!request.result || saved !== request.result)) {
        emitDBChange({ type: "upsert-learning-target", store: "learningTargets", ids: [id] });
      }
      resolve(saved);
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Learning-target save was aborted."));
  });
}

/** Create or update one explicit mapping after validating both canonical endpoints. */
export function savePracticeTargetLink(input = {}) {
  let link;
  try {
    link = normalizeStoredPracticeTargetLink(input);
  } catch (error) {
    return Promise.reject(error);
  }

  const sourceStoreName = practiceItemStoreName(link.practiceItem);
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargets") ||
        !db.objectStoreNames.contains("learningTargetLinks") ||
        !db.objectStoreNames.contains(sourceStoreName)) {
      return reject(new Error("Learning-target association storage is unavailable."));
    }
    const tx = mutationTransaction(["learningTargets", "learningTargetLinks", sourceStoreName]);
    const targetRequest = tx.objectStore("learningTargets").get(link.targetId);
    const sourceRequest = tx.objectStore(sourceStoreName).get(link.practiceItem.id);
    const existingRequest = tx.objectStore("learningTargetLinks").get(link.id);
    let targetReady = false;
    let sourceReady = false;
    let existingReady = false;
    let target = null;
    let source = null;
    let previous = null;
    let saved = null;
    let changed = false;
    let failure = null;

    const commitWhenReady = () => {
      if (!targetReady || !sourceReady || !existingReady || failure) return;
      if (!target) {
        failure = new Error("The learning target must be saved before adding a practice association.");
        try { tx.abort(); } catch {}
        return;
      }
      if (target.status !== "active") {
        failure = new Error("Archived learning targets cannot receive new practice associations. Reactivate the target first.");
        try { tx.abort(); } catch {}
        return;
      }
      try {
        validatePracticeItemSource(link.practiceItem, source);
        saved = normalizeStoredPracticeTargetLink({
          ...link,
          createdAt: previous?.createdAt ?? link.createdAt
        });
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch {}
        return;
      }
      if (previous && JSON.stringify(previous) === JSON.stringify(saved)) {
        saved = previous;
        return;
      }
      tx.objectStore("learningTargetLinks").put(saved);
      queueSyncUpsert(tx, "learningTargetLinks", saved);
      changed = true;
    };

    targetRequest.onsuccess = () => {
      target = targetRequest.result || null;
      targetReady = true;
      commitWhenReady();
    };
    sourceRequest.onsuccess = () => {
      source = sourceRequest.result || null;
      sourceReady = true;
      commitWhenReady();
    };
    existingRequest.onsuccess = () => {
      previous = existingRequest.result || null;
      existingReady = true;
      commitWhenReady();
    };
    for (const [request, message] of [
      [targetRequest, "Unable to read the learning target."],
      [sourceRequest, "Unable to read the canonical practice item."],
      [existingRequest, "Unable to inspect the existing practice association."]
    ]) {
      request.onerror = () => {
        failure = request.error || new Error(message);
        try { tx.abort(); } catch {}
      };
    }

    tx.oncomplete = () => {
      if (changed) emitDBChange({
        type: "upsert-learning-target-link",
        store: "learningTargetLinks",
        ids: [saved.id]
      });
      resolve(saved);
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Practice-to-target association save was aborted."));
  });
}

export function deletePracticeTargetLink(id) {
  const linkId = String(id || "").trim();
  if (!linkId) return Promise.resolve(false);
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargetLinks")) return resolve(false);
    const tx = mutationTransaction("learningTargetLinks");
    const store = tx.objectStore("learningTargetLinks");
    const request = store.get(linkId);
    let removed = false;
    request.onsuccess = () => {
      if (!request.result) return;
      store.delete(linkId);
      queueSyncDelete(tx, "learningTargetLinks", linkId);
      removed = true;
    };
    request.onerror = () => {
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      if (removed) emitDBChange({
        type: "delete-learning-target-link",
        store: "learningTargetLinks",
        ids: [linkId]
      });
      resolve(removed);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Practice-to-target association deletion was aborted."));
  });
}

/** Delete a target and all its links atomically; source learning evidence remains untouched. */
export function deleteLearningTarget(id) {
  const targetId = String(id || "").trim();
  if (!targetId) return Promise.resolve(false);
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargets") ||
        !db.objectStoreNames.contains("learningTargetLinks") ||
        !db.objectStoreNames.contains("learningTargetPrerequisites")) return resolve(false);
    const tx = mutationTransaction(["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"]);
    const targets = tx.objectStore("learningTargets");
    const links = tx.objectStore("learningTargetLinks");
    const prerequisites = tx.objectStore("learningTargetPrerequisites");
    const targetRequest = targets.get(targetId);
    const linkRequest = links.index("targetId").getAll(targetId);
    const prerequisiteRequest = prerequisites.getAll();
    let targetReady = false;
    let linksReady = false;
    let prerequisitesReady = false;
    let exists = false;
    let failure = null;

    const removeWhenReady = () => {
      if (!targetReady || !linksReady || !prerequisitesReady || failure || !exists) return;
      const dependentEdges = (prerequisiteRequest.result || []).filter((edge) =>
        edge.prerequisiteTargetId === targetId || edge.dependentTargetId === targetId
      );
      if (dependentEdges.length) {
        failure = new Error("Cannot delete a learning target while prerequisite relationships reference it. Remove those relationships first to preserve graph integrity.");
        try { tx.abort(); } catch {}
        return;
      }
      targets.delete(targetId);
      queueSyncDelete(tx, "learningTargets", targetId);
      for (const link of linkRequest.result || []) {
        links.delete(link.id);
        queueSyncDelete(tx, "learningTargetLinks", link.id);
      }
    };
    targetRequest.onsuccess = () => {
      exists = !!targetRequest.result;
      targetReady = true;
      removeWhenReady();
    };
    linkRequest.onsuccess = () => { linksReady = true; removeWhenReady(); };
    prerequisiteRequest.onsuccess = () => { prerequisitesReady = true; removeWhenReady(); };
    targetRequest.onerror = linkRequest.onerror = prerequisiteRequest.onerror = () => {
      failure = targetRequest.error || linkRequest.error || prerequisiteRequest.error ||
        new Error("Unable to inspect learning-target records.");
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      if (exists) {
        emitDBChange({ type: "delete-learning-target", store: "learningTargets", ids: [targetId] });
        const linkIds = (linkRequest.result || []).map((link) => link.id);
        if (linkIds.length) emitDBChange({
          type: "delete-learning-target-link",
          store: "learningTargetLinks",
          ids: linkIds
        });
      }
      resolve(exists);
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Learning-target deletion was aborted."));
  });
}

/**
 * Atomically replace the target/link portion of a full backup. Canonical
 * Memory and exam records remain in their own collections. Links are checked
 * against targets, but historical links to now-deleted practice records are
 * retained as references rather than silently discarded.
 */
export function replaceLearningTargetData({ targets = [], links = [], prerequisites = null } = {}) {
  let targetRows;
  let linkRows;
  let prerequisiteRows = null;
  try {
    targetRows = uniqueRecordsById(
      targets,
      (record) => normalizeStoredLearningTarget(record, { now: record?.createdAt ?? 0 }),
      "learning target"
    );
    linkRows = uniqueRecordsById(
      links,
      (record) => normalizeStoredPracticeTargetLink(record, { now: record?.createdAt ?? 0 }),
      "learning-target link"
    );
    indexLearningTargets(targetRows, linkRows);
    if (prerequisites !== null) {
      prerequisiteRows = uniqueRecordsById(
        prerequisites,
        (record) => normalizeStoredLearningTargetPrerequisite(record, { now: record?.createdAt ?? 0 }),
        "learning-target prerequisite"
      );
      indexLearningTargetPrerequisites(targetRows, prerequisiteRows);
    }
  } catch (error) {
    return Promise.reject(error);
  }

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargets") ||
        !db.objectStoreNames.contains("learningTargetLinks") ||
        !db.objectStoreNames.contains("learningTargetPrerequisites")) {
      return reject(new Error("Learning-target backup storage is unavailable."));
    }
    const tx = mutationTransaction(["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"]);
    const targetStore = tx.objectStore("learningTargets");
    const linkStore = tx.objectStore("learningTargetLinks");
    const prerequisiteStore = tx.objectStore("learningTargetPrerequisites");
    const targetRead = targetStore.getAll();
    const linkRead = linkStore.getAll();
    const prerequisiteRead = prerequisiteStore.getAll();
    let targetsReady = false;
    let linksReady = false;
    let prerequisitesReady = false;
    let failure = null;
    const changedTargetIds = [];
    const changedLinkIds = [];
    const changedPrerequisiteIds = [];
    const deletedPrerequisiteIds = [];

    const reconcile = () => {
      if (!targetsReady || !linksReady || !prerequisitesReady || failure) return;
      const existingTargets = new Map((targetRead.result || []).map((row) => [row.id, row]));
      const existingLinks = new Map((linkRead.result || []).map((row) => [row.id, row]));
      const nextPrerequisiteRows = prerequisiteRows === null
        ? (prerequisiteRead.result || [])
        : prerequisiteRows;
      try { indexLearningTargetPrerequisites(targetRows, nextPrerequisiteRows); }
      catch (error) { failure = error; try { tx.abort(); } catch {} return; }
      const nextTargets = new Map(targetRows.map((row) => [row.id, row]));
      const nextLinks = new Map(linkRows.map((row) => [row.id, row]));
      const existingPrerequisites = new Map((prerequisiteRead.result || []).map((row) => [row.id, row]));
      const nextPrerequisites = new Map(nextPrerequisiteRows.map((row) => [row.id, row]));

      for (const [id] of existingLinks) {
        if (nextLinks.has(id)) continue;
        linkStore.delete(id);
        queueSyncDelete(tx, "learningTargetLinks", id);
        changedLinkIds.push(id);
      }
      for (const [id, row] of nextLinks) {
        const previous = existingLinks.get(id);
        if (previous && JSON.stringify(previous) === JSON.stringify(row)) continue;
        linkStore.put(row);
        queueSyncUpsert(tx, "learningTargetLinks", row);
        changedLinkIds.push(id);
      }
      if (prerequisiteRows !== null) {
        for (const [id] of existingPrerequisites) {
          if (nextPrerequisites.has(id)) continue;
          prerequisiteStore.delete(id);
          queueSyncDelete(tx, "learningTargetPrerequisites", id);
          deletedPrerequisiteIds.push(id);
        }
        for (const [id, row] of nextPrerequisites) {
          if (existingPrerequisites.has(id) && JSON.stringify(existingPrerequisites.get(id)) === JSON.stringify(row)) continue;
          prerequisiteStore.put(row);
          queueSyncUpsert(tx, "learningTargetPrerequisites", row);
          changedPrerequisiteIds.push(id);
        }
      }
      for (const [id] of existingTargets) {
        if (nextTargets.has(id)) continue;
        targetStore.delete(id);
        queueSyncDelete(tx, "learningTargets", id);
        changedTargetIds.push(id);
      }
      for (const [id, row] of nextTargets) {
        const previous = existingTargets.get(id);
        if (previous && JSON.stringify(previous) === JSON.stringify(row)) continue;
        targetStore.put(row);
        queueSyncUpsert(tx, "learningTargets", row);
        changedTargetIds.push(id);
      }
    };

    targetRead.onsuccess = () => { targetsReady = true; reconcile(); };
    linkRead.onsuccess = () => { linksReady = true; reconcile(); };
    prerequisiteRead.onsuccess = () => { prerequisitesReady = true; reconcile(); };
    targetRead.onerror = () => {
      failure = targetRead.error || new Error("Unable to inspect existing learning targets.");
      try { tx.abort(); } catch {}
    };
    prerequisiteRead.onerror = () => {
      failure = prerequisiteRead.error || new Error("Unable to inspect existing learning-target prerequisites.");
      try { tx.abort(); } catch {}
    };
    linkRead.onerror = () => {
      failure = linkRead.error || new Error("Unable to inspect existing practice-to-target links.");
      try { tx.abort(); } catch {}
    };

    tx.oncomplete = () => {
      if (changedTargetIds.length) emitDBChange({
        type: "bulk-upsert-learning-target",
        store: "learningTargets",
        ids: [...new Set(changedTargetIds)]
      });
      if (changedLinkIds.length) emitDBChange({
        type: "bulk-upsert-learning-target-link",
        store: "learningTargetLinks",
        ids: [...new Set(changedLinkIds)]
      });
      if (changedPrerequisiteIds.length) emitDBChange({
        type: "bulk-upsert-learning-target-prerequisite",
        store: "learningTargetPrerequisites",
        ids: [...new Set(changedPrerequisiteIds)]
      });
      if (deletedPrerequisiteIds.length) emitDBChange({
        type: "delete-learning-target-prerequisite",
        store: "learningTargetPrerequisites",
        ids: [...new Set(deletedPrerequisiteIds)]
      });
      resolve({
        targetCount: targetRows.length,
        linkCount: linkRows.length,
        prerequisiteCount: prerequisiteRows === null ? (prerequisiteRead.result || []).length : prerequisiteRows.length,
        changedTargetCount: new Set(changedTargetIds).size,
        changedLinkCount: new Set(changedLinkIds).size
      });
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Learning-target backup replacement was aborted."));
  });
}

export function clearLearningTargetData() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("learningTargets") ||
        !db.objectStoreNames.contains("learningTargetLinks") ||
        !db.objectStoreNames.contains("learningTargetPrerequisites")) return resolve(0);
    const tx = mutationTransaction(["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"]);
    const targets = tx.objectStore("learningTargets");
    const links = tx.objectStore("learningTargetLinks");
    const prerequisites = tx.objectStore("learningTargetPrerequisites");
    queueSyncClear(tx, "learningTargets", targets);
    queueSyncClear(tx, "learningTargetLinks", links);
    queueSyncClear(tx, "learningTargetPrerequisites", prerequisites);
    targets.clear();
    links.clear();
    prerequisites.clear();
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "learningTargets" });
      emitDBChange({ type: "clear", store: "learningTargetLinks" });
      emitDBChange({ type: "clear", store: "learningTargetPrerequisites" });
      resolve(true);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Learning-target data clear was aborted."));
  });
}


// ---------------------------------------------------------------------------
// Canonical assessment calendar records
// ---------------------------------------------------------------------------

function normalizeStoredAssessment(input, { now = Date.now() } = {}) {
  return createAssessmentRecord(input, { now });
}

function validateAssessmentAssociations(records, subjects, targets, topics = []) {
  const subjectById = new Map((subjects || []).map((row) => [String(row.id), row]));
  const targetById = new Map((targets || []).map((row) => [String(row.id), row]));
  const topicById = new Map((topics || []).map((row) => [String(row.id), row]));
  for (const record of records) {
    if (!subjectById.has(record.subjectId)) {
      throw new Error("Assessment " + record.id + " references a subject that does not exist.");
    }
    for (const targetId of record.targetIds) {
      const target = targetById.get(targetId);
      if (!target || String(target.subjectId) !== record.subjectId) {
        throw new Error("Assessment " + record.id + " must reference existing legacy learning targets in the same subject.");
      }
    }
    for (const topicId of record.topicIds || []) {
      const topic = topicById.get(topicId);
      if (!topic || String(topic.subjectId) !== record.subjectId) {
        throw new Error("Assessment " + record.id + " must reference existing Topics in the same subject.");
      }
    }
  }
}

export function getAllAssessments() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("assessments")) return resolve([]);
    const tx = db.transaction("assessments", "readonly");
    const request = tx.objectStore("assessments").getAll();
    request.onsuccess = () => {
      const rows = request.result || [];
      rows.sort((left, right) =>
        String(left.assessmentDate).localeCompare(String(right.assessmentDate)) ||
        String(left.subjectId).localeCompare(String(right.subjectId)) ||
        String(left.title).localeCompare(String(right.title)) ||
        String(left.id).localeCompare(String(right.id))
      );
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

export function getAssessment(id) {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("assessments")) return resolve(null);
    const tx = db.transaction("assessments", "readonly");
    const request = tx.objectStore("assessments").get(String(id || ""));
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
    tx.onerror = () => reject(tx.error);
  });
}

/** Save a confirmed assessment and validate subject, Topic and legacy target endpoints atomically. */
export function saveAssessment(input = {}) {
  const now = Date.now();
  let candidate;
  try { candidate = normalizeStoredAssessment(input, { now }); }
  catch (error) { return Promise.reject(error); }

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("assessments") ||
        !db.objectStoreNames.contains("subjects") ||
        !db.objectStoreNames.contains("topics") ||
        !db.objectStoreNames.contains("learningTargets")) {
      return reject(new Error("Assessment calendar storage is unavailable."));
    }
    const tx = mutationTransaction(["assessments", "subjects", "topics", "learningTargets"]);
    const store = tx.objectStore("assessments");
    const existingRequest = store.get(candidate.id);
    const subjectRequest = tx.objectStore("subjects").get(candidate.subjectId);
    const targetRequests = candidate.targetIds.map((id) => tx.objectStore("learningTargets").get(id));
    const topicRequests = (candidate.topicIds || []).map((id) => tx.objectStore("topics").get(id));
    let existingReady = false;
    let subjectReady = false;
    let targetsReady = targetRequests.length === 0;
    let topicsReady = topicRequests.length === 0;
    let previous = null;
    let saved = null;
    let failure = null;

    const finish = () => {
      if (!existingReady || !subjectReady || !targetsReady || !topicsReady || failure) return;
      try {
        validateAssessmentAssociations(
          [candidate],
          subjectRequest.result ? [subjectRequest.result] : [],
          targetRequests.map((request) => request.result).filter(Boolean),
          topicRequests.map((request) => request.result).filter(Boolean)
        );
        saved = normalizeStoredAssessment({
          ...candidate,
          createdAt: previous?.createdAt ?? candidate.createdAt,
          updatedAt: now
        }, { now });
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch {}
        return;
      }
      if (previous && JSON.stringify({ ...previous, updatedAt: null }) ===
          JSON.stringify({ ...saved, updatedAt: null })) {
        saved = previous;
        return;
      }
      store.put(saved);
      queueSyncUpsert(tx, "assessments", saved);
    };

    existingRequest.onsuccess = () => {
      previous = existingRequest.result || null;
      existingReady = true;
      finish();
    };
    subjectRequest.onsuccess = () => {
      subjectReady = true;
      finish();
    };
    targetRequests.forEach((request) => {
      request.onsuccess = () => {
        request.ready = true;
        if (targetRequests.every((item) => item.ready)) {
          targetsReady = true;
          finish();
        }
      };
    });
    topicRequests.forEach((request) => {
      request.onsuccess = () => {
        request.ready = true;
        if (topicRequests.every((item) => item.ready)) {
          topicsReady = true;
          finish();
        }
      };
    });

    for (const request of [existingRequest, subjectRequest, ...targetRequests, ...topicRequests]) {
      request.onerror = () => {
        failure = request.error || new Error("Unable to validate assessment calendar associations.");
        try { tx.abort(); } catch {}
      };
    }
    // Empty association lists are ready immediately; finish after handlers are attached.
    finish();

    tx.oncomplete = () => {
      if (saved && (!previous || saved !== previous)) {
        emitDBChange({ type: "upsert-assessment", store: "assessments", ids: [saved.id] });
      }
      resolve(saved);
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Assessment save was aborted."));
  });
}

export function deleteAssessment(id) {
  const recordId = String(id || "").trim();
  if (!recordId) return Promise.resolve(false);
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("assessments")) return resolve(false);
    const tx = mutationTransaction("assessments");
    const store = tx.objectStore("assessments");
    const request = store.get(recordId);
    let removed = false;
    request.onsuccess = () => {
      if (!request.result) return;
      store.delete(recordId);
      queueSyncDelete(tx, "assessments", recordId);
      removed = true;
    };
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => {
      if (removed) emitDBChange({ type: "delete-assessment", store: "assessments", ids: [recordId] });
      resolve(removed);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Assessment delete was aborted."));
  });
}

export async function replaceAssessmentData({ assessments = [] } = {}) {
  let rows;
  try {
    rows = uniqueRecordsById(
      assessments,
      (record) => normalizeStoredAssessment(record, { now: record?.createdAt ?? 0 }),
      "assessment"
    );
    const [subjects, targets, topics] = await Promise.all([
      getAllSubjects(), getAllLearningTargets(), getAllTopics()
    ]);
    validateAssessmentAssociations(rows, subjects, targets, topics);
  } catch (error) {
    throw error;
  }

  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("assessments")) {
      return reject(new Error("Assessment backup storage is unavailable."));
    }
    const tx = mutationTransaction("assessments");
    const store = tx.objectStore("assessments");
    const read = store.getAll();
    let failure = null;
    const changed = [];
    const deleted = [];
    read.onsuccess = () => {
      const existing = new Map((read.result || []).map((row) => [row.id, row]));
      const next = new Map(rows.map((row) => [row.id, row]));
      for (const [id] of existing) {
        if (next.has(id)) continue;
        store.delete(id);
        queueSyncDelete(tx, "assessments", id);
        deleted.push(id);
      }
      for (const [id, row] of next) {
        const previous = existing.get(id);
        if (previous && JSON.stringify(previous) === JSON.stringify(row)) continue;
        store.put(row);
        queueSyncUpsert(tx, "assessments", row);
        changed.push(id);
      }
    };
    read.onerror = () => {
      failure = read.error || new Error("Unable to inspect existing assessments.");
      try { tx.abort(); } catch {}
    };
    tx.oncomplete = () => {
      if (changed.length) emitDBChange({ type: "bulk-upsert-assessment", store: "assessments", ids: [...new Set(changed)] });
      if (deleted.length) emitDBChange({ type: "delete-assessment", store: "assessments", ids: [...new Set(deleted)] });
      resolve({ count: rows.length, changedCount: new Set(changed).size, deletedCount: new Set(deleted).size });
    };
    tx.onerror = () => reject(failure || tx.error);
    tx.onabort = () => reject(failure || tx.error || new Error("Assessment backup replacement was aborted."));
  });
}

export function clearAssessments() {
  return new Promise((resolve, reject) => {
    if (!db || !db.objectStoreNames.contains("assessments")) return resolve(0);
    const tx = mutationTransaction("assessments");
    const store = tx.objectStore("assessments");
    queueSyncClear(tx, "assessments", store);
    store.clear();
    tx.oncomplete = () => {
      emitDBChange({ type: "clear", store: "assessments" });
      resolve(true);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Assessment clear was aborted."));
  });
}

