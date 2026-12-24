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

test("database upgrade removes deferred learner stores and their queued writes", async () => {
  const name = "neuronet-adaptive-learning-cleanup-migration";
  db.closeDB();

  const legacy = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 23);
    request.onupgradeneeded = () => {
      const database = request.result;
      database.createObjectStore("learnerProfiles", { keyPath: "id" });
      database.createObjectStore("learningEvidence", { keyPath: "id" });
      database.createObjectStore("syncOutbox", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  await new Promise((resolve, reject) => {
    const tx = legacy.transaction("syncOutbox", "readwrite");
    const outbox = tx.objectStore("syncOutbox");
    outbox.put({ key: "learnerProfiles\\u001fcurrent", collection: "learnerProfiles", recordId: "current" });
    outbox.put({ key: "learningEvidence\\u001fattempt-1", collection: "learningEvidence", recordId: "attempt-1" });
    outbox.put({ key: "cards\\u001fcard-1", collection: "cards", recordId: "card-1" });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  legacy.close();

  const upgraded = await db.initDB(name);
  assert.equal(upgraded.objectStoreNames.contains("learnerProfiles"), false);
  assert.equal(upgraded.objectStoreNames.contains("learningEvidence"), false);
  const remaining = await db.getSyncOutbox(100);
  assert.deepEqual(remaining.map((operation) => operation.collection), ["cards"]);

  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Migration test database deletion was blocked"));
  });
});

test("topics are canonical local records with manual revision history and no sync outbox entries", async () => {
  await db.initDB();
  await clearWorkspace();
  assert.equal(db.DB_VERSION, 24);

  const created = await db.addTopic({
    title: "  Cell   biology ",
    subject: "Biology",
    subjectId: "subj_biology",
    revisions: [{ id: "r1", dateKey: "2026-11-09", recordedAt: 1000 }]
  });
  assert.equal(created.type, "topic");
  assert.equal(created.title, "Cell biology");
  assert.equal(created.revisions.length, 1);
  assert.equal(created.revisions[0].dateKey, "2026-11-09");
  assert.equal("source" in created.revisions[0], false);
  await assert.rejects(db.addTopic({ title: "   " }), /title/i);

  const updated = await db.addTopic({
    ...created,
    title: "Cell division",
    revisions: [
      ...created.revisions,
      { id: "r2", dateKey: "2026-11-10", recordedAt: 2000 }
    ]
  });
  assert.equal(updated.id, created.id);
  assert.equal(updated.createdAt, created.createdAt);
  assert.equal(updated.revisions.length, 2);

  const loaded = await db.getAllTopics();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].title, "Cell division");
  assert.equal(loaded[0].revisions[0].dateKey, "2026-11-09");
  assert.equal("source" in loaded[0].revisions[0], false);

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

test("subject rename, merge and delete keep topic links and history intact", async () => {
  await db.initDB();
  await clearWorkspace();

  const biology = await db.addSubject({ name: "Biology", level: "A-Level" });
  const maths = await db.addSubject({ name: "Maths" });
  const topicRecord = await db.addTopic({
    title: "Genetics",
    subject: biology.key,
    subjectId: biology.id,
    revisions: [{ id: "r1", dateKey: "2026-11-09", recordedAt: 1000 }]
  });
  assert.equal(topicRecord.subjectId, biology.id);
  assert.equal(topicRecord.revisions.length, 1);

  await db.renameSubject(biology.id, { name: "Biological Sciences", level: "A-Level" });
  let topic = (await db.getAllTopics()).find((row) => row.id === topicRecord.id);
  assert.equal(topic.subject, "Biological Sciences (A-Level)");
  assert.equal(topic.subjectId, biology.id);
  assert.equal(topic.revisions[0].dateKey, "2026-11-09");

  await db.mergeSubjects(biology.id, maths.id);
  topic = (await db.getAllTopics()).find((row) => row.id === topicRecord.id);
  assert.equal(topic.subject, maths.key);
  assert.equal(topic.subjectId, maths.id);
  assert.equal(topic.subject, "Maths");
  assert.equal(topic.revisions.length, 1);

  await db.addTopic({ title: "Integration", subject: maths.key, subjectId: maths.id });
  assert.equal((await db.getAllTopics()).length, 2);
  await db.deleteSubject(maths.id);
  assert.deepEqual(await db.getAllTopics(), []);
});

test("editing and deleting a topic preserves local-only history semantics", async () => {
  await db.initDB();
  await clearWorkspace();

  const biology = await db.addSubject({ name: "Biology", level: "A-Level" });
  const maths = await db.addSubject({ name: "Maths" });
  const created = await db.addTopic({
    title: "Cell biology",
    subject: biology.key,
    subjectId: biology.id,
    revisions: [
      { id: "r1", dateKey: "2026-11-09", recordedAt: 1000 },
      { id: "r2", dateKey: "2026-11-10", recordedAt: 2000 }
    ]
  });
  const untouched = await db.addTopic({ title: "Keep me", subject: maths.key, subjectId: maths.id });

  const edited = await db.addTopic({
    ...created,
    title: "Cell division",
    subject: maths.key,
    subjectId: maths.id,
    updatedAt: Date.now()
  });
  assert.equal(edited.id, created.id);
  assert.equal(edited.title, "Cell division");
  assert.equal(edited.subject, maths.key);
  assert.equal(edited.subjectId, maths.id);
  assert.equal(edited.createdAt, created.createdAt);
  assert.deepEqual(edited.revisions.map((r) => r.id), ["r1", "r2"]);

  await db.deleteTopic(created.id);
  const remaining = await db.getAllTopics();
  assert.deepEqual(remaining.map((topic) => topic.id), [untouched.id]);
  assert.equal(remaining[0].title, "Keep me");

  const outbox = await db.getSyncOutbox(200);
  assert.equal(outbox.some((operation) => operation.collection === "topics"), false);
  assert.equal(db.isCloudSyncRelevantChange({ type: "upsert-topic", ids: [created.id] }), false);
  assert.equal(db.isCloudSyncRelevantChange({ type: "delete-topic", ids: [created.id] }), false);
});
