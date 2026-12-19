import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "assessment-storage-tests",
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }
};
globalThis.CustomEvent = class {
  constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
};
const events = [];
globalThis.document = { dispatchEvent(event) { events.push(event); } };

const db = await import("../src/db.js");
assert.equal(db.DB_VERSION, 31);
let subject;

function assessment(overrides = {}) {
  const id = overrides.id || "assessment-biology-1";
  return {
    id,
    subjectId: subject.id,
    title: "End of topic test",
    assessmentDate: "2027-01-20",
    status: "active",
    topicIds: ["topic-membranes"],
    notes: "",
    provenance: {
      sourceType: "learner-confirmed",
      sourceId: "learner-confirmed:" + id,
      confirmed: true,
      confirmedAt: 1766000000000
    },
    ...overrides
  };
}

test.before(async () => {
  const name = "neuronet-assessment-storage-tests";
  await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 29);
    request.onupgradeneeded = () => {
      for (const store of ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"]) {
        request.result.createObjectStore(store, { keyPath: "id" });
      }
      const syncOutbox = request.result.createObjectStore("syncOutbox", { keyPath: "key" });
      syncOutbox.put({
        key: "learningTargets" + String.fromCharCode(31) + "target-a", collection: "learningTargets", recordId: "target-a",
        operationId: "op-target-a", type: "upsert", payload: { id: "target-a" }, queuedAt: 110
      });
      syncOutbox.put({
        key: "assessments" + String.fromCharCode(31) + "assessment-before-v30",
        collection: "assessments",
        recordId: "assessment-before-v30",
        operationId: "op-assessment-before-v30",
        type: "upsert",
        payload: {
          id: "assessment-before-v30",
          targetIds: ["biology:old-osmosis-target"],
          topicIds: ["biology:membranes"]
        },
        queuedAt: 115
      });
      request.result.createObjectStore("syncMeta", { keyPath: "key" }).put({
        key: "learningTargetLinks" + String.fromCharCode(31) + "link-a", serverVersion: 3
      });
      const syncConflicts = request.result.createObjectStore("syncConflicts", { keyPath: "key" });
      syncConflicts.put({
        key: "learningTargetPrerequisites" + String.fromCharCode(31) + "prereq-a", collection: "learningTargetPrerequisites",
        recordId: "prereq-a", updatedAt: 115
      });
      syncConflicts.put({
        key: "assessments" + String.fromCharCode(31) + "assessment-before-v30",
        collection: "assessments",
        recordId: "assessment-before-v30",
        localOperation: { type: "upsert", payload: { id: "assessment-before-v30", targetIds: ["old"], topicIds: ["biology:membranes"] } },
        remoteChange: { type: "upsert", payload: { id: "assessment-before-v30", targetIds: ["old"], topicIds: ["biology:membranes"] } },
        updatedAt: 120
      });
      const snapshotRecords = request.result.createObjectStore("syncSnapshotRecords", { keyPath: "key" });
      snapshotRecords.createIndex("snapshotId", "snapshotId", { unique: false });
      snapshotRecords.put({
        key: ["snapshot-a", "learningTargets", "target-a"].join(String.fromCharCode(31)),
        snapshotId: "snapshot-a", collection: "learningTargets", recordId: "target-a",
        payload: { id: "target-a" }, version: 1
      });
      snapshotRecords.put({
        key: ["snapshot-a", "assessments", "assessment-before-v30"].join(String.fromCharCode(31)),
        snapshotId: "snapshot-a", collection: "assessments", recordId: "assessment-before-v30",
        payload: { id: "assessment-before-v30", targetIds: ["old"], topicIds: ["biology:membranes"] },
        version: 1
      });
      const assessments = request.result.createObjectStore("assessments", { keyPath: "id" });
      assessments.createIndex("subjectId", "subjectId", { unique: false });
      assessments.createIndex("assessmentDate", "assessmentDate", { unique: false });
      assessments.createIndex("status", "status", { unique: false });
      assessments.createIndex("subjectDate", ["subjectId", "assessmentDate"], { unique: false });
      assessments.put({
        id: "assessment-before-v30",
        schemaVersion: 2,
        subjectId: "biology",
        title: "Membranes assessment",
        assessmentDate: "2027-01-20",
        status: "active",
        targetIds: ["biology:old-osmosis-target"],
        topicIds: ["biology:membranes"],
        notes: "Preserve this note.",
        provenance: { sourceType: "learner-confirmed", sourceId: "learner-confirmed:assessment-before-v30", confirmed: true, confirmedAt: 105 },
        createdAt: 100,
        updatedAt: 110
      });
      const sessionStore = request.result.createObjectStore("learningSessions", { keyPath: "id" });
      sessionStore.put({
        schemaVersion: 1,
        id: "session-before-v30",
        status: "stopped",
        phase: "stopped",
        createdAt: 100,
        updatedAt: 120,
        items: [{
          id: "memory:card-a",
          targetId: "card-a",
          activity: "memory",
          estimatedDurationMs: 60000
        }],
        events: [{ type: "session-stopped", at: 120 }],
        repairQueue: [],
        futureObligations: [{
          itemId: "memory:card-a",
          activity: "memory",
          reason: "unfinished",
          createdAt: 120,
          learningTargetId: "biology:osmosis",
          reactivationTriggerId: "trigger-a",
          reactivationObligationId: "obligation-a",
          dimension: "retrieval",
          source: "memory",
          practiceItem: { kind: "card", id: "card-a" },
          sourceEvidenceReferences: [{ id: "evidence-a" }]
        }]
      });
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  const upgraded = await db.initDB(name);
  for (const store of ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"]) {
    assert.equal(upgraded.objectStoreNames.contains(store), false, store + " is removed on DB upgrade");
  }
  const migratedSession = await db.getLearningSession("session-before-v30");
  assert.equal(migratedSession.schemaVersion, 2);
  assert.deepEqual(migratedSession.futureObligations, [{
    itemId: "memory:card-a",
    activity: "memory",
    reason: "unfinished",
    createdAt: 120
  }]);
  const migrationOutbox = await db.getSyncOutbox(100);
  assert.ok(migrationOutbox.some((row) =>
    row.collection === "learningSessions" &&
    row.recordId === "session-before-v30" &&
    row.type === "upsert" &&
    row.payload.schemaVersion === 2
  ));
  assert.equal(migrationOutbox.some((row) =>
    ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"].includes(row.collection)
  ), false, "retired target outbox operations are purged");
  const migratedConflicts = await db.getSyncConflicts();
  assert.equal(migratedConflicts.some((row) =>
    ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"].includes(row.collection)
  ), false, "retired target conflicts are purged");
  const syncMetaRows = await new Promise((resolve, reject) => {
    const tx = upgraded.transaction("syncMeta", "readonly");
    const request = tx.objectStore("syncMeta").getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
  assert.equal(syncMetaRows.some((row) => String(row.key).startsWith("learningTargetLinks" + String.fromCharCode(31))), false);
  const snapshotRows = await new Promise((resolve, reject) => {
    const tx = upgraded.transaction("syncSnapshotRecords", "readonly");
    const request = tx.objectStore("syncSnapshotRecords").getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
  assert.equal(snapshotRows.some((row) =>
    ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"].includes(row.collection)
  ), false, "retired target snapshot records are purged");
  const migratedAssessment = await db.getAssessment("assessment-before-v30");
  assert.equal(Object.prototype.hasOwnProperty.call(migratedAssessment, "targetIds"), false);
  assert.equal(migratedAssessment.schemaVersion, 3);
  assert.deepEqual(migratedAssessment.topicIds, ["biology:membranes"]);
  assert.equal(migratedAssessment.notes, "Preserve this note.");
  assert.equal(migratedAssessment.assessmentDate, "2027-01-20");
  assert.equal(migratedAssessment.provenance.sourceId, "learner-confirmed:assessment-before-v30");
  const migratedAssessmentOutbox = migrationOutbox.find((row) =>
    row.collection === "assessments" && row.recordId === "assessment-before-v30"
  );
  assert.equal(Object.prototype.hasOwnProperty.call(migratedAssessmentOutbox.payload, "targetIds"), false);
  assert.equal(migratedAssessmentOutbox.payload.schemaVersion, 3);
  assert.deepEqual(migratedAssessmentOutbox.payload.topicIds, ["biology:membranes"]);
  const migratedConflict = migratedConflicts.find((row) => row.collection === "assessments");
  assert.equal(Object.prototype.hasOwnProperty.call(migratedConflict.localOperation.payload, "targetIds"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(migratedConflict.remoteChange.payload, "targetIds"), false);
  assert.equal(migratedConflict.localOperation.payload.schemaVersion, 3);
  assert.equal(migratedConflict.remoteChange.payload.schemaVersion, 3);
  const migratedSnapshot = snapshotRows.find((row) =>
    row.collection === "assessments" && row.recordId === "assessment-before-v30"
  );
  assert.equal(Object.prototype.hasOwnProperty.call(migratedSnapshot.payload, "targetIds"), false);
  assert.equal(migratedSnapshot.payload.schemaVersion, 3);
  assert.deepEqual(migratedSnapshot.payload.topicIds, ["biology:membranes"]);
  subject = await db.addSubject("Biology");
});

test("version-30 databases also remove leftover target stores and migrate session metadata", async () => {
  db.closeDB();
  const name = "neuronet-assessment-storage-v30-migration-tests";
  await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 30);
    request.onupgradeneeded = () => {
      const database = request.result;
      for (const store of ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"]) {
        database.createObjectStore(store, { keyPath: "id" });
      }
      database.createObjectStore("syncOutbox", { keyPath: "key" });
      const sessions = database.createObjectStore("learningSessions", { keyPath: "id" });
      sessions.put({
        schemaVersion: 1,
        id: "session-before-v31",
        status: "stopped",
        phase: "stopped",
        createdAt: 100,
        updatedAt: 120,
        items: [{ id: "memory:card-a", targetId: "card-a", activity: "memory", estimatedDurationMs: 60000 }],
        events: [{ type: "session-stopped", at: 120 }],
        repairQueue: [],
        futureObligations: [{
          itemId: "memory:card-a",
          activity: "memory",
          reason: "unfinished",
          createdAt: 120,
          learningTargetId: "biology:osmosis",
          reactivationTriggerId: "trigger-a",
          dimension: "retrieval"
        }]
      });
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });

  const upgraded = await db.initDB(name);
  for (const store of ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"]) {
    assert.equal(upgraded.objectStoreNames.contains(store), false, store + " is removed from v30 databases");
  }
  const migrated = await db.getLearningSession("session-before-v31");
  assert.equal(migrated.schemaVersion, 2);
  assert.deepEqual(migrated.futureObligations, [{
    itemId: "memory:card-a",
    activity: "memory",
    reason: "unfinished",
    createdAt: 120
  }]);
  assert.ok((await db.getSyncOutbox(100)).some((row) =>
    row.collection === "learningSessions" &&
    row.recordId === "session-before-v31" &&
    row.type === "upsert" &&
    row.payload.schemaVersion === 2
  ));

  db.closeDB();
  await db.initDB("neuronet-assessment-storage-tests");
});

test.beforeEach(async () => {
  await db.clearAssessments();
  await db.saveTopic({
    id: "topic-membranes",
    subjectId: subject.id,
    title: "Membranes",
    priority: 3,
    status: "active"
  });
  events.length = 0;
});

test.after(() => db.closeDB());

test("assessments persist with canonical Topic mapping and queue sync upserts", async () => {
  const saved = await db.saveAssessment(assessment());
  assert.equal(saved.id, "assessment-biology-1");
  assert.equal(saved.subjectId, subject.id);
  assert.deepEqual(saved.topicIds, ["topic-membranes"]);
  assert.equal(saved.provenance.confirmed, true);
  assert.deepEqual(await db.getAssessment(saved.id), saved);
  assert.deepEqual(await db.getAllAssessments(), [saved]);
  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) => row.collection === "assessments" && row.recordId === saved.id && row.type === "upsert"));
  assert.ok(events.some((event) => event.detail?.type === "upsert-assessment" && event.detail?.ids?.includes(saved.id)));
  assert.equal(db.isCloudSyncRelevantChange({ type: "upsert-assessment", store: "assessments" }), true);
  const replacementBundle = await db.getLocalSyncReplacementBundle();
  assert.deepEqual(replacementBundle.records.assessments, [saved]);
});

test("assessment updates preserve identity and timestamps while allowing lifecycle changes", async () => {
  const created = await db.saveAssessment(assessment());
  const updated = await db.saveAssessment({ ...created, status: "completed" });
  assert.equal(updated.id, created.id);
  assert.equal(updated.createdAt, created.createdAt);
  assert.equal(updated.status, "completed");
  assert.ok(updated.updatedAt >= created.updatedAt);
});

test("assessment subject endpoints are validated", async () => {
  await assert.rejects(db.saveAssessment(assessment({ subjectId: "missing-subject" })), /subject that does not exist/);
});

test("assessment Topic endpoints must exist and belong to the same subject while archived history remains valid", async () => {
  await assert.rejects(db.saveAssessment(assessment({ topicIds: ["missing-topic"] })), /must reference existing Topics in the same subject/);
  await assert.rejects(db.saveAssessment(assessment({ topicIds: ["topic-membranes"], subjectId: "missing-subject" })), /subject that does not exist/);
  await db.saveTopic({
    id: "archived-topic",
    subjectId: subject.id,
    title: "Archived",
    status: "archived"
  });
  const saved = await db.saveAssessment(assessment({ topicIds: ["archived-topic"] }));
  assert.deepEqual(saved.topicIds, ["archived-topic"]);
});

test("assessment date and official provenance are validated", async () => {
  await assert.rejects(db.saveAssessment(assessment({ assessmentDate: "2027-02-30" })), /valid date-only/);
  await assert.rejects(db.saveAssessment(assessment({
    provenance: { sourceType: "official", sourceId: "school-timetable", confirmed: true, confirmedAt: 1766000000000 }
  })), /sourceUrl/);
});

test("backup replacement validates, replaces and queues assessment records", async () => {
  const first = await db.saveAssessment(assessment());
  const second = await db.saveAssessment(assessment({ id: "assessment-biology-2", title: "Mock examination", assessmentDate: "2027-02-10" }));
  const replacement = { ...first, title: "Revised end of topic test" };
  const result = await db.replaceAssessmentData({ assessments: [replacement] });
  assert.equal(result.count, 1);
  assert.equal(result.changedCount, 1);
  assert.equal(result.deletedCount, 1);
  assert.deepEqual(await db.getAllAssessments(), [replacement]);
  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) => row.collection === "assessments" && row.recordId === second.id && row.type === "delete"));
});

test("assessment deletion and clearing queue cloud tombstones", async () => {
  const saved = await db.saveAssessment(assessment());
  assert.equal(await db.deleteAssessment(saved.id), true);
  assert.equal(await db.getAssessment(saved.id), null);
  await db.saveAssessment(assessment({ id: "assessment-biology-2" }));
  await db.clearAssessments();
  assert.deepEqual(await db.getAllAssessments(), []);
  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) => row.collection === "assessments" && row.type === "delete"));
});
