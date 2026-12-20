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
assert.equal(db.DB_VERSION, 33);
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
    const request = indexedDB.open(name, 31);
    request.onupgradeneeded = () => {
      const database = request.result;
      const fixtures = [
        ["learningTargets", { id: "old-target", title: "Retired experiment record" }],
        ["learningTargetLinks", { id: "old-link", targetId: "old-target" }],
        ["learningTargetPrerequisites", { id: "old-edge", dependentTargetId: "old-target" }]
      ];
      for (const [storeName, record] of fixtures) {
        database.createObjectStore(storeName, { keyPath: "id" }).put(record);
      }
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });

  const database = await db.initDB(name);
  const retiredStores = ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"];
  assert.ok(retiredStores.every((storeName) => database.objectStoreNames.contains(storeName)));
  const preserved = await new Promise((resolve, reject) => {
    const transaction = database.transaction(retiredStores, "readonly");
    const requests = retiredStores.map((storeName) => transaction.objectStore(storeName).getAll());
    transaction.oncomplete = () => resolve(requests.map((request) => request.result));
    transaction.onerror = () => reject(transaction.error);
  });
  assert.deepEqual(preserved, [
    [{ id: "old-target", title: "Retired experiment record" }],
    [{ id: "old-link", targetId: "old-target" }],
    [{ id: "old-edge", dependentTargetId: "old-target" }]
  ]);
  assert.equal(database.objectStoreNames.contains("topics"), true);
  assert.equal(database.objectStoreNames.contains("topicRevisionEvents"), true);
  assert.equal(database.objectStoreNames.contains("syncState"), true);
  subject = await db.addSubject("Biology");
  await db.saveTopic({ id: "topic-membranes", subjectId: subject.id, title: "Membranes" });
});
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
