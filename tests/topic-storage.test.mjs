import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const events = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "topic-storage-tests",
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }
};
globalThis.CustomEvent = class {
  constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
};
globalThis.document = { dispatchEvent(event) { events.push(event); } };

const db = await import("../src/db.js");
assert.equal(db.DB_VERSION, 32);

test.before(async () => {
  await db.initDB("neuronet-topic-storage-tests");
  await db.clearTopicData();
  await db.clearSubjects();
  await db.addSubject("Biology");
});
test.after(() => db.closeDB());
test.beforeEach(async () => { await db.clearTopicData(); events.length = 0; });

test("topics are subject-owned canonical records and sync as account data", async () => {
  const subject = (await db.getAllSubjects())[0];
  const topic = await db.saveTopic({ id: "biology:membranes", subjectId: subject.id, title: "Membranes" });
  assert.equal(topic.subjectId, subject.id);
  assert.deepEqual(await db.getTopicsForSubject(subject.id), [topic]);
  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) => row.collection === "topics" && row.recordId === topic.id && row.type === "upsert"));
  assert.ok(events.some((event) => event.detail?.type === "bulk-upsert" && event.detail?.store === "topics"));
});

test("topic names are unique within a subject and subject endpoints are validated", async () => {
  const subject = (await db.getAllSubjects())[0];
  await db.saveTopic({ id: "topic-1", subjectId: subject.id, title: "Membranes" });
  await assert.rejects(db.saveTopic({ id: "topic-2", subjectId: subject.id, title: "membranes" }), /already exists/);
  await assert.rejects(db.saveTopic({ id: "topic-3", subjectId: "missing", title: "Transport" }), /existing subject/);
});

test("Memory cards persist Topic associations and reject missing or cross-subject Topics", async () => {
  const subject = (await db.getAllSubjects())[0];
  const otherSubject = await db.addSubject({ name: "Physics", level: "A-level" });
  const topic = await db.saveTopic({ id: "memory-topic", subjectId: subject.id, title: "Membranes" });
  const otherTopic = await db.saveTopic({ id: "physics-topic", subjectId: otherSubject.id, title: "Waves" });
  const saved = await db.addCard({
    id: "topic-linked-card",
    front: "What is a membrane?",
    back: "A selectively permeable boundary.",
    subjectId: subject.id,
    deck: subject.key,
    topicIds: [topic.id, topic.id]
  });
  assert.deepEqual(saved.topicIds, [topic.id]);
  assert.deepEqual((await db.getCard(saved.id)).topicIds, [topic.id]);
  await assert.rejects(db.addCard({
    id: "missing-topic-card", front: "Q", back: "A", subjectId: subject.id,
    topicIds: ["does-not-exist"]
  }), /missing topic/);
  await assert.rejects(db.addCard({
    id: "cross-subject-topic-card", front: "Q", back: "A", subjectId: subject.id,
    topicIds: [otherTopic.id]
  }), /different subject/);
});

test("one-action revision capture is timestamped, append-only and queryable", async () => {
  const subject = (await db.getAllSubjects())[0];
  const topic = await db.saveTopic({ id: "revision-topic", subjectId: subject.id, title: "Transport" });
  const event = await db.recordTopicRevision(topic.id, { occurredAt: 123456, note: "Textbook review" });
  assert.equal(event.occurredAt, 123456);
  assert.equal(event.provenance, "self-reported");
  assert.equal(event.topicId, topic.id);
  assert.deepEqual(await db.getAllTopicRevisionEvents(), [event]);
  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) => row.collection === "topicRevisionEvents" && row.recordId === event.id && row.type === "upsert"));
  await assert.rejects(db.recordTopicRevision("missing-topic"), /unavailable|archived/);
});

test("archiving preserves topic revision history and excludes the topic from active lists", async () => {
  const subject = (await db.getAllSubjects())[0];
  const topic = await db.saveTopic({ id: "archive-topic", subjectId: subject.id, title: "Cell cycle" });
  const event = await db.recordTopicRevision(topic.id);
  await db.archiveTopic(topic.id);
  assert.deepEqual(await db.getTopicsForSubject(subject.id), []);
  assert.deepEqual(await db.getTopicsForSubject(subject.id, { includeArchived: true }).then((rows) => rows.map((row) => row.status)), ["archived"]);
  assert.deepEqual(await db.getAllTopicRevisionEvents(), [event]);
});

test("backup replacement rejects dangling events and preserves prior data on validation failure", async () => {
  const subject = (await db.getAllSubjects())[0];
  const topic = await db.saveTopic({ id: "backup-topic", subjectId: subject.id, title: "Respiration" });
  const event = await db.recordTopicRevision(topic.id, { occurredAt: 99 });
  await assert.rejects(db.replaceTopicData({
    topics: [topic],
    revisionEvents: [{ ...event, topicId: "missing" }]
  }), /missing topic/);
  assert.deepEqual(await db.getAllTopics(), [topic]);
  assert.deepEqual(await db.getAllTopicRevisionEvents(), [event]);
  const replacement = { ...topic, title: "Cellular respiration" };
  const result = await db.replaceTopicData({ topics: [replacement], revisionEvents: [event] });
  assert.deepEqual(result, { topics: 1, revisionEvents: 1, changedTopicCount: 1, changedRevisionEventCount: 0 });
  assert.equal((await db.getAllTopics())[0].title, "Cellular respiration");
});

test("subject merges move topic ownership without rewriting revision provenance", async () => {
  const source = (await db.getAllSubjects())[0];
  const target = await db.addSubject({ name: "Chemistry", level: "A-level" });
  const topic = await db.saveTopic({ id: "merge-topic", subjectId: source.id, title: "Atomic structure" });
  const event = await db.recordTopicRevision(topic.id, { occurredAt: 500 });
  await db.mergeSubjects(source.id, target.id);
  const moved = (await db.getAllTopics()).find((row) => row.id === topic.id);
  assert.equal(moved.subjectId, target.id);
  assert.equal((await db.getAllTopicRevisionEvents())[0].subjectId, source.id);
  const restored = await db.replaceTopicData({ topics: [moved], revisionEvents: [event] });
  assert.deepEqual(restored, { topics: 1, revisionEvents: 1, changedTopicCount: 0, changedRevisionEventCount: 0 });
  assert.equal((await db.getAllTopicRevisionEvents())[0].topicId, topic.id);
});

test("deleting a subject removes its topics and their revision history", async () => {
  const subject = await db.addSubject({ name: "Physics", level: "A-level" });
  const topic = await db.saveTopic({ id: "delete-subject-topic", subjectId: subject.id, title: "Waves" });
  const event = await db.recordTopicRevision(topic.id);
  await db.deleteSubject(subject.id);
  assert.equal((await db.getAllTopics()).some((row) => row.id === topic.id), false);
  assert.equal((await db.getAllTopicRevisionEvents()).some((row) => row.id === event.id), false);
  const outbox = await db.getSyncOutbox(200);
  assert.ok(outbox.some((row) => row.collection === "topics" && row.recordId === topic.id && row.type === "delete"));
  assert.ok(outbox.some((row) => row.collection === "topicRevisionEvents" && row.recordId === event.id && row.type === "delete"));
});

test("upgrading preserves existing stores and records, including retired experiment stores", async () => {
  const name = "neuronet-topic-storage-preserve-old-stores";
  db.closeDB();

  const legacy = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 31);
    request.onupgradeneeded = () => {
      const database = request.result;
      for (const storeName of ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"]) {
        if (!database.objectStoreNames.contains(storeName)) {
          database.createObjectStore(storeName, { keyPath: "id" });
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const write = legacy.transaction(
    ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"],
    "readwrite"
  );
  write.objectStore("learningTargets").put({ id: "old-target", title: "Preserve this record" });
  write.objectStore("learningTargetLinks").put({ id: "old-link", targetId: "old-target" });
  write.objectStore("learningTargetPrerequisites").put({ id: "old-edge", dependentTargetId: "old-target" });
  await new Promise((resolve, reject) => {
    write.oncomplete = resolve;
    write.onerror = () => reject(write.error);
    write.onabort = () => reject(write.error || new Error("Legacy-store fixture write aborted."));
  });
  legacy.close();

  await db.initDB(name);
  const check = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => {
      const database = request.result;
      const required = ["topics", "topicRevisionEvents"];
      const preserved = ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"];
      const transaction = database.transaction(preserved, "readonly");
      const requests = preserved.map((storeName) => transaction.objectStore(storeName).getAll());
      transaction.oncomplete = () => {
        resolve({
          stores: Array.from(database.objectStoreNames),
          rows: requests.map((item) => item.result),
          requiredStoresCreated: required.every((storeName) => database.objectStoreNames.contains(storeName))
        });
        database.close();
      };
      transaction.onerror = () => { database.close(); reject(transaction.error); };
    };
    request.onerror = () => reject(request.error);
  });

  assert.equal(check.requiredStoresCreated, true);
  assert.ok(["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"].every(
    (storeName) => check.stores.includes(storeName)
  ));
  assert.deepEqual(check.rows, [
    [{ id: "old-target", title: "Preserve this record" }],
    [{ id: "old-link", targetId: "old-target" }],
    [{ id: "old-edge", dependentTargetId: "old-target" }]
  ]);

  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Test database cleanup was blocked."));
  });
  await db.initDB("neuronet-topic-storage-tests");
});

test("topic records and revision history remain isolated between local workspaces", async () => {
  const subject = (await db.getAllSubjects())[0];
  const topic = await db.saveTopic({ id: "account-topic", subjectId: subject.id, title: "Genetics" });
  await db.recordTopicRevision(topic.id);
  db.closeDB();
  await db.initDB("neuronet-topic-storage-other-account");
  assert.deepEqual(await db.getAllTopics(), []);
  assert.deepEqual(await db.getAllTopicRevisionEvents(), []);
  db.closeDB();
  await db.initDB("neuronet-topic-storage-tests");
  assert.equal((await db.getAllTopics())[0].id, topic.id);
});


