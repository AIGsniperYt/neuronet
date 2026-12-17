import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const events = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "learning-target-prerequisite-storage-tests",
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }
};
globalThis.CustomEvent = class {
  constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
};
globalThis.document = { dispatchEvent(event) { events.push(event); } };

const db = await import("../src/db.js");

function target(id, subjectId = "biology") {
  return { id, subjectId, kind: "concept", title: id, status: "active" };
}
function edge(prerequisiteTargetId, dependentTargetId, overrides = {}) {
  return {
    subjectId: "biology",
    prerequisiteTargetId,
    dependentTargetId,
    dimension: "retrieval",
    minimumPhase: "consolidation",
    enforcement: "advisory",
    learnerConfirmed: true,
    provenance: { kind: "manual", referenceId: "learner-confirmation" },
    ...overrides
  };
}

test.before(async () => {
  await db.initDB("neuronet-learning-target-prerequisite-storage-tests");
});
test.beforeEach(async () => {
  await db.clearLearningTargetData();
  events.length = 0;
});
test.after(() => db.closeDB());

test("confirmed prerequisite edges persist, query by endpoint and queue cloud sync", async () => {
  await db.saveLearningTarget(target("foundation"));
  await db.saveLearningTarget(target("advanced"));
  const saved = await db.saveLearningTargetPrerequisite(edge("foundation", "advanced"));
  assert.equal(saved.learnerConfirmed, true);
  assert.equal(saved.schemaVersion, 1);
  assert.equal(saved.id, "target-prerequisite-v1|biology|foundation|advanced|retrieval");
  assert.deepEqual(await db.getAllLearningTargetPrerequisites(), [saved]);
  assert.deepEqual(await db.getLearningTargetPrerequisitesForTarget("foundation"), [saved]);
  assert.deepEqual(await db.getLearningTargetPrerequisitesForTarget("advanced"), [saved]);

  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) =>
    row.collection === "learningTargetPrerequisites" &&
    row.recordId === saved.id && row.type === "upsert"
  ));
  assert.ok(events.some((event) =>
    event.detail?.type === "upsert-learning-target-prerequisite" &&
    event.detail?.ids?.includes(saved.id)
  ));
});

test("save rejects missing, cross-subject, unconfirmed and cyclic prerequisites atomically", async () => {
  await db.saveLearningTarget(target("a"));
  await db.saveLearningTarget(target("b"));
  await db.saveLearningTarget(target("chem", "chemistry"));
  await assert.rejects(db.saveLearningTargetPrerequisite(edge("missing", "b")), /missing learning target/);
  await assert.rejects(db.saveLearningTargetPrerequisite(edge("a", "chem")), /declared subject/);
  await assert.rejects(db.saveLearningTargetPrerequisite(edge("a", "b", { learnerConfirmed: false })), /explicitly confirmed/);

  await db.saveLearningTargetPrerequisite(edge("a", "b"));
  await assert.rejects(db.saveLearningTargetPrerequisite(edge("b", "a")), /contains a cycle/);
  assert.equal((await db.getAllLearningTargetPrerequisites()).length, 1);
});

test("archiving preserves history but removes the active dependency; deletion is explicit", async () => {
  await db.saveLearningTarget(target("a"));
  await db.saveLearningTarget(target("b"));
  const saved = await db.saveLearningTargetPrerequisite(edge("a", "b", { enforcement: "gate" }));
  const archived = await db.archiveLearningTargetPrerequisite(saved.id);
  assert.equal(archived.status, "archived");
  assert.equal((await db.getAllLearningTargetPrerequisites()).length, 1);
  await assert.rejects(db.deleteLearningTarget("a"), /prerequisite relationships reference it/);
  assert.equal(await db.deleteLearningTargetPrerequisite(saved.id), true);
  assert.equal(await db.deleteLearningTarget("a"), true);
  assert.deepEqual(await db.getAllLearningTargetPrerequisites(), []);
});

test("backup replacement validates prerequisite graphs and rolls back invalid data", async () => {
  const a = target("a");
  const b = target("b");
  await db.saveLearningTarget(a);
  await db.saveLearningTarget(b);
  const saved = await db.saveLearningTargetPrerequisite(edge("a", "b"));

  await assert.rejects(db.replaceLearningTargetPrerequisiteData([
    { ...edge("missing", "b"), id: "wrong-id" }
  ]), /stable relationship identity|missing learning target/);
  assert.deepEqual(await db.getAllLearningTargetPrerequisites(), [saved]);

  const replacement = edge("a", "b", { minimumPhase: "maintenance", enforcement: "gate" });
  const result = await db.replaceLearningTargetPrerequisiteData([replacement]);
  assert.equal(result.prerequisiteCount, 1);
  const current = (await db.getAllLearningTargetPrerequisites())[0];
  assert.equal(current.minimumPhase, "maintenance");
  assert.equal(current.enforcement, "gate");
});

test("full target backup can replace prerequisite records in the same transaction", async () => {
  const a = target("a");
  const b = target("b");
  await db.saveLearningTarget(a);
  await db.saveLearningTarget(b);
  await db.saveLearningTargetPrerequisite(edge("a", "b"));
  const result = await db.replaceLearningTargetData({
    targets: [a, b],
    links: [],
    prerequisites: []
  });
  assert.equal(result.prerequisiteCount, 0);
  assert.deepEqual(await db.getAllLearningTargetPrerequisites(), []);
});

test("clear and account isolation include prerequisite records", async () => {
  await db.saveLearningTarget(target("a"));
  await db.saveLearningTarget(target("b"));
  await db.saveLearningTargetPrerequisite(edge("a", "b"));
  db.closeDB();
  await db.initDB("neuronet-learning-target-prerequisite-other-account");
  assert.deepEqual(await db.getAllLearningTargetPrerequisites(), []);
  db.closeDB();
  await db.initDB("neuronet-learning-target-prerequisite-storage-tests");
  assert.equal((await db.getAllLearningTargetPrerequisites()).length, 1);
  await db.clearLearningTargetData();
  assert.deepEqual(await db.getAllLearningTargetPrerequisites(), []);
  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) =>
    row.collection === "learningTargetPrerequisites" &&
    row.type === "delete"
  ));
});
