import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { createSchedulerPlanRevisionManifest } from "../src/tools/schedulerHorizonPlanningPolicy.js";
import { createSchedulerSourceWatermarks } from "../src/tools/schedulerSourceWatermarkPolicy.js";

const events = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "scheduler-plan-revision-storage-tests",
  localStorage: {
    getItem() { return null; },
    setItem() {},
    removeItem() {}
  }
};
globalThis.CustomEvent = class {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
  }
};
globalThis.document = {
  dispatchEvent(event) { events.push(event); }
};

const db = await import("../src/db.js");
assert.equal(db.DB_VERSION, 32);

function revision(revisionNumber, overrides = {}) {
  return {
    schemaVersion: 1,
    id: "revision-" + revisionNumber,
    seriesKey: "scheduler:biology:both:mixed",
    revisionNumber,
    subjectId: "subject-biology",
    subjectKey: "biology",
    createdAt: revisionNumber * 1000,
    todayDateKey: "2026-12-17",
    horizonEndDateKey: "2026-12-23",
    timeZone: "Europe/London",
    planningPolicyVersion: 1,
    availabilityPolicyVersion: 1,
    activityMode: "both",
    examMode: "mixed",
    status: "no-sessions",
    daySummaries: [{ dateKey: "2026-12-18", status: "no-sessions", plannedSessionCount: 0 }],
    dayPlans: [],
    sessions: [],
    deferred: [],
    unestimated: [],
    policyVersions: { schedulerHorizonPlanning: 1 },
    ...overrides
  };
}

test.before(async () => {
  await db.initDB("neuronet-scheduler-plan-revision-storage-tests");
  await db.clearSchedulerPlanRevisions();
});

test.beforeEach(async () => {
  await db.clearSchedulerPlanRevisions();
});

test.after(() => {
  db.closeDB();
});

test("empty and deferred-only revisions persist without a LearningSession anchor", async () => {
  const saved = await db.saveSchedulerPlanRevision(
    revision(1).seriesKey,
    (next) => revision(next, {
      deferred: [{ dateKey: "2026-12-18", itemIds: ["memory:unplaced"], reason: "no-contiguous-window-long-enough" }],
      unestimated: [{ id: "todo:unknown", activity: "todo-task", reason: "duration-not-estimated" }]
    })
  );

  assert.equal(saved.revisionNumber, 1);
  assert.deepEqual(saved.sessions, []);
  assert.equal(saved.deferred[0].itemIds[0], "memory:unplaced");
  assert.equal(saved.unestimated[0].id, "todo:unknown");
  assert.deepEqual(await db.getSchedulerPlanRevision(saved.id), saved);
  assert.deepEqual(await db.getAllSchedulerPlanRevisions(), [saved]);
});


test("revision reservation provenance survives IndexedDB append and reload", async () => {
  const base = revision(1);
  const revisionReservations = {
    policyVersion: 1,
    seriesKey: base.seriesKey,
    todayDateKey: base.todayDateKey,
    horizonEndDateKey: base.horizonEndDateKey,
    evaluatedAt: 1700000000000,
    reservedSessionCount: 1,
    reservedItemCount: 1,
    reservations: [{
      sessionId: "prior-session",
      revisionId: "prior-revision",
      revisionNumber: 2,
      status: "paused",
      dateKey: "2026-12-16",
      itemIds: ["memory:reserved-card"],
      reason: "paused-session"
    }],
    reservedItemIds: ["memory:reserved-card"],
    conflicts: []
  };
  const saved = await db.saveSchedulerPlanRevision(base.seriesKey, (next) =>
    revision(next, { revisionReservations })
  );
  assert.deepEqual(saved.revisionReservations, revisionReservations);
  assert.deepEqual((await db.getSchedulerPlanRevision(saved.id)).revisionReservations,
    revisionReservations);
});


test("replan trigger provenance survives immutable revision persistence and reload", async () => {
  const base = revision(1);
  const replanTriggers = [{
    policyVersion: 1,
    store: "examQuestionAttempts",
    type: "upsert-exam-question-attempt",
    reason: "A new exam-question attempt or mark was recorded.",
    recordIds: ["attempt-a"],
    remote: true,
    occurredAt: 1700000000000
  }];
  const saved = await db.saveSchedulerPlanRevision(base.seriesKey, (next) =>
    revision(next, { replanTriggers })
  );
  assert.deepEqual(saved.replanTriggers, replanTriggers);
  assert.deepEqual((await db.getSchedulerPlanRevision(saved.id)).replanTriggers, replanTriggers);
});

test("source watermarks survive immutable revision persistence and reload", async () => {
  const base = revision(1);
  const sourceWatermarks = createSchedulerSourceWatermarks({
    subjectId: base.subjectId,
    capturedAt: 1700000000000,
    sources: {
      tasks: [{ id: "task-source", dueDate: "2026-12-18", updatedAt: 100 }]
    }
  });
  const saved = await db.saveSchedulerPlanRevision(base.seriesKey, (next) =>
    revision(next, { sourceWatermarks })
  );
  assert.deepEqual(saved.sourceWatermarks, sourceWatermarks);
  assert.deepEqual((await db.getSchedulerPlanRevision(saved.id)).sourceWatermarks,
    sourceWatermarks);
});

test("revision numbering is allocated atomically for concurrent writes in one workspace", async () => {
  const seriesKey = "scheduler:biology:both:mixed";
  const saved = await Promise.all(Array.from({ length: 8 }, (_, index) =>
    db.saveSchedulerPlanRevision(seriesKey, (next) => revision(next, {
      id: "parallel-" + index,
      createdAt: 10_000 + index
    }))
  ));

  assert.deepEqual(saved.map((item) => item.revisionNumber).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
  const records = await db.getAllSchedulerPlanRevisions();
  assert.equal(records.length, 8);
  assert.equal(new Set(records.map((item) => item.revisionNumber)).size, 8);
});

test("revision records are account-workspace isolated and produce a sync upsert", async () => {
  const saved = await db.saveSchedulerPlanRevision(
    "scheduler:biology:both:mixed",
    (next) => revision(next)
  );
  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) =>
    row.collection === "schedulerPlanRevisions" &&
    row.recordId === saved.id &&
    row.type === "upsert"
  ));
  assert.ok(events.some((event) =>
    event.detail?.type === "upsert-scheduler-plan-revision" &&
    event.detail?.ids?.includes(saved.id)
  ));

  db.closeDB();
  await db.initDB("neuronet-scheduler-plan-revision-storage-account-b");
  assert.equal(await db.getSchedulerPlanRevision(saved.id), null);
  assert.deepEqual(await db.getAllSchedulerPlanRevisions(), []);

  db.closeDB();
  await db.initDB("neuronet-scheduler-plan-revision-storage-tests");
  assert.deepEqual(await db.getSchedulerPlanRevision(saved.id), saved);
});

test("existing immutable revision IDs cannot be rewritten by backup replacement", async () => {
  const saved = await db.saveSchedulerPlanRevision(
    "scheduler:biology:both:mixed",
    (next) => revision(next)
  );
  await assert.rejects(db.replaceSchedulerPlanRevisions([
    { ...saved, status: "silently-rewritten" }
  ]), /immutable/);
  assert.deepEqual(await db.getSchedulerPlanRevision(saved.id), saved);
});

test("cross-device duplicate sequence numbers survive backup replacement without rewriting either revision", async () => {
  const first = revision(1, { id: "device-a-revision-1", createdAt: 1000 });
  const second = revision(1, { id: "device-b-revision-1", createdAt: 1100 });
  assert.equal(await db.replaceSchedulerPlanRevisions([first, second]), 2);
  const records = await db.getAllSchedulerPlanRevisions();
  assert.equal(records.length, 2);
  assert.deepEqual(records.map((row) => row.id).sort(), [
    "device-a-revision-1", "device-b-revision-1"
  ]);
  assert.deepEqual(records.map((row) => row.revisionNumber), [1, 1]);
  assert.equal(await db.saveSchedulerPlanRevision(first.seriesKey, (next) =>
    revision(next, { id: "after-conflict" })).then((row) => row.revisionNumber), 2);
});

test("database upgrade replaces the old unique series-number index with a non-unique index", async () => {
  const legacyName = "neuronet-scheduler-plan-revision-legacy-v25";
  await new Promise((resolve, reject) => {
    const request = indexedDB.open(legacyName, 25);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("schedulerPlanRevisions", { keyPath: "id" });
      store.createIndex("seriesRevision", ["seriesKey", "revisionNumber"], { unique: true });
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });

  db.closeDB();
  await db.initDB(legacyName);
  const first = revision(1, { id: "legacy-device-a" });
  const second = revision(1, { id: "legacy-device-b" });
  assert.equal(await db.replaceSchedulerPlanRevisions([first, second]), 2);
  const records = await db.getAllSchedulerPlanRevisions();
  assert.equal(records.length, 2);
  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(legacyName);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Legacy test database deletion was blocked."));
  });
  await db.initDB("neuronet-scheduler-plan-revision-storage-tests");
});

test("explicit backup replacement removes omitted revisions and restores new snapshots", async () => {
  const first = await db.saveSchedulerPlanRevision(
    "scheduler:biology:both:mixed",
    (next) => revision(next)
  );
  const replacement = revision(1, {
    id: "restored-revision",
    seriesKey: "scheduler:chemistry:both:mixed",
    subjectId: "subject-chemistry",
    subjectKey: "chemistry"
  });
  assert.equal(await db.replaceSchedulerPlanRevisions([replacement]), 1);
  assert.equal(await db.getSchedulerPlanRevision(first.id), null);
  assert.deepEqual(await db.getAllSchedulerPlanRevisions(), [createSchedulerPlanRevisionManifest(replacement)]);
});
