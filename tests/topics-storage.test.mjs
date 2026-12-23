import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const dbEvents = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "topics-storage-tests",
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
  dispatchEvent(event) { dbEvents.push(event); }
};

const db = await import("../src/db.js");

async function clearWorkspace() {
  await db.clearTopics();
  await db.clearCards();
  await db.clearDecks();
  await db.clearQuotes();
  await db.clearCues();
  await db.clearNodes();
  await db.clearSubjects();
}

test("topics are canonical local records with manual revision history and no sync outbox entries", async () => {
  await db.initDB();
  await clearWorkspace();
  assert.equal(db.DB_VERSION, 22);

  const created = await db.addTopic({
    title: "  Cell   biology ",
    subject: "Biology",
    subjectId: "subj_biology",
    revisions: [{ id: "r1", dateKey: "2026-11-09", recordedAt: 1000, source: "external" }]
  });
  assert.equal(created.type, "topic");
  assert.equal(created.title, "Cell biology");
  assert.equal(created.revisions.length, 1);
  assert.equal(created.revisions[0].source, "external");
  await assert.rejects(db.addTopic({ title: "   " }), /title/i);

  const updated = await db.addTopic({
    ...created,
    title: "Cell division",
    revisions: [
      ...created.revisions,
      { id: "r2", dateKey: "2026-11-10", recordedAt: 2000, source: "self" }
    ]
  });
  assert.equal(updated.id, created.id);
  assert.equal(updated.createdAt, created.createdAt);
  assert.equal(updated.revisions.length, 2);

  const loaded = await db.getAllTopics();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].title, "Cell division");
  assert.equal(loaded[0].revisions[0].source, "external");

  const outbox = await db.getSyncOutbox(100);
  assert.equal(outbox.some((operation) => operation.collection === "topics"), false);
  assert.equal(db.isCloudSyncRelevantChange({ type: "upsert-topic", ids: [created.id] }), false);
  assert.equal(db.isCloudSyncRelevantChange({ type: "clear", store: "topics" }), false);

  await db.addTopics([
    { id: "topic-2", title: "Ecosystems", subject: "", subjectId: "" },
    { id: "blank-topic", title: "   " }
  ]);
  assert.deepEqual((await db.getAllTopics()).map((topic) => topic.id), [created.id, "topic-2"]);

  await db.deleteTopic("topic-2");
  assert.deepEqual((await db.getAllTopics()).map((topic) => topic.id), [created.id]);
  await db.clearTopics();
  assert.deepEqual(await db.getAllTopics(), []);
});

test("subject rename, identity backfill, merge and delete keep topic links and history intact", async () => {
  await db.initDB();
  await clearWorkspace();

  const biology = await db.addSubject({ name: "Biology", level: "A-Level" });
  const maths = await db.addSubject({ name: "Maths" });
  const legacyTopic = await db.addTopic({
    title: "Genetics",
    subject: biology.key,
    revisions: [{ id: "r1", dateKey: "2026-11-09", recordedAt: 1000, source: "external" }]
  });
  assert.equal(legacyTopic.subjectId, "");

  await db.ensureSubjectIdentity();
  let topic = (await db.getAllTopics()).find((row) => row.id === legacyTopic.id);
  assert.equal(topic.subjectId, biology.id);
  assert.equal(topic.revisions.length, 1);

  await db.renameSubject(biology.id, { name: "Biological Sciences", level: "A-Level" });
  topic = (await db.getAllTopics()).find((row) => row.id === legacyTopic.id);
  assert.equal(topic.subject, "Biological Sciences (A-Level)");
  assert.equal(topic.subjectId, biology.id);
  assert.equal(topic.revisions[0].source, "external");

  await db.mergeSubjects(biology.id, maths.id);
  topic = (await db.getAllTopics()).find((row) => row.id === legacyTopic.id);
  assert.equal(topic.subject, maths.key);
  assert.equal(topic.subjectId, maths.id);
  assert.equal(topic.subject, "Maths");
  assert.equal(topic.revisions.length, 1);

  await db.addTopic({ title: "Integration", subject: maths.key, subjectId: maths.id });
  assert.equal((await db.getAllTopics()).length, 2);
  await db.deleteSubject(maths.id);
  assert.deepEqual(await db.getAllTopics(), []);
});
