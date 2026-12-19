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
assert.equal(db.DB_VERSION, 29);
let subject;

function assessment(overrides = {}) {
  const id = overrides.id || "assessment-biology-1";
  return {
    id,
    subjectId: subject.id,
    title: "End of topic test",
    assessmentDate: "2027-01-20",
    status: "active",
    targetIds: ["biology:osmosis"],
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

async function seedTarget() {
  await db.saveLearningTarget({
    id: "biology:osmosis",
    subjectId: subject.id,
    kind: "concept",
    title: "Osmosis",
    status: "active"
  });
}

test.before(async () => {
  const name = "neuronet-assessment-storage-tests";
  await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 29);
    request.onupgradeneeded = () => {
      for (const store of ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"]) {
        request.result.createObjectStore(store, { keyPath: "id" });
      }
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  const upgraded = await db.initDB(name);
  for (const store of ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"]) {
    assert.equal(upgraded.objectStoreNames.contains(store), false, store + " is removed on DB upgrade");
  }
  subject = await db.addSubject("Biology");
});

test.beforeEach(async () => {
  await db.clearAssessments();
  await db.clearLearningTargetData();
  await seedTarget();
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

test("assessments persist with explicit target mapping and queue sync upserts", async () => {
  const saved = await db.saveAssessment(assessment());
  assert.equal(saved.id, "assessment-biology-1");
  assert.equal(saved.subjectId, subject.id);
  assert.deepEqual(saved.targetIds, ["biology:osmosis"]);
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

test("assessment subject and target endpoints are validated", async () => {
  await assert.rejects(db.saveAssessment(assessment({ subjectId: "missing-subject" })), /subject that does not exist/);
  await assert.rejects(db.saveAssessment(assessment({ targetIds: ["missing-target"] })), /existing legacy learning targets in the same subject/);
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
