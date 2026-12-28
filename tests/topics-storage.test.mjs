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
    outbox.put({ key: "learner-profile-current", collection: "learnerProfiles", recordId: "current" });
    outbox.put({ key: "learning-evidence-attempt-1", collection: "learningEvidence", recordId: "attempt-1" });
    outbox.put({ key: "card-record-1", collection: "cards", recordId: "card-1" });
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

test("topics are canonical records and queue synced outbox operations", async () => {
  const name = "neuronet-topics-sync-outbox";
  db.closeDB();
  await db.initDB(name);
  await clearWorkspace();
  assert.equal(db.DB_VERSION, 28);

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

  // The second upsert for the same record coalesces in the outbox.
  let outbox = await db.getSyncOutbox(100);
  const topicOps = outbox.filter((operation) => operation.collection === "topics");
  assert.equal(topicOps.length, 1);
  assert.equal(topicOps[0].collection, "topics");
  assert.equal(topicOps[0].recordId, created.id);
  assert.equal(topicOps[0].type, "upsert");
  assert.equal(topicOps[0].payload.title, "Cell division");
  assert.equal(topicOps[0].payload.revisions.length, 2);

  assert.equal(db.isCloudSyncRelevantChange({ type: "upsert-topic", ids: [created.id] }), true);
  assert.equal(db.isCloudSyncRelevantChange({ type: "bulk-upsert-topic", ids: [created.id] }), true);
  assert.equal(db.isCloudSyncRelevantChange({ type: "delete-topic", ids: [created.id] }), true);
  assert.equal(db.isCloudSyncRelevantChange({ type: "clear", store: "topics" }), true);

  await db.addTopics([
    { id: "topic-2", title: "Ecosystems", subject: "", subjectId: "" },
    { id: "blank-topic", title: "   " }
  ]);
  assert.deepEqual((await db.getAllTopics()).map((topic) => topic.id), [created.id, "topic-2"]);

  outbox = await db.getSyncOutbox(100);
  const topic2Upsert = outbox.find((operation) => operation.collection === "topics" && operation.recordId === "topic-2");
  assert.equal(topic2Upsert?.type, "upsert");
  assert.equal(topic2Upsert?.payload.title, "Ecosystems");

  // Edits must never create records in the nodes store.
  assert.deepEqual(await db.getAllNodes(), []);

  await db.deleteTopic("topic-2");
  outbox = await db.getSyncOutbox(100);
  const topic2Delete = outbox.find((operation) => operation.collection === "topics" && operation.recordId === "topic-2");
  assert.equal(topic2Delete?.type, "delete");
  assert.equal(topic2Delete?.payload, null);

  await db.clearTopics();
  outbox = await db.getSyncOutbox(200);
  const createdAfterClear = outbox.find((operation) => operation.collection === "topics" && operation.recordId === created.id);
  assert.equal(createdAfterClear?.type, "delete");
  assert.deepEqual(await db.getAllTopics(), []);

  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Topics sync outbox test database deletion was blocked"));
  });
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

test("editing a topic preserves id/history/createdAt and syncs as an upsert (not a node)", async () => {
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

  const outbox = await db.getSyncOutbox(200);
  const topicOps = outbox.filter((operation) => operation.collection === "topics" && operation.recordId === created.id);
  assert.equal(topicOps.length, 1);
  assert.equal(topicOps[0].type, "upsert");
  assert.equal(topicOps[0].payload.title, "Cell division");
  assert.deepEqual(topicOps[0].payload.revisions.map((r) => r.id), ["r1", "r2"]);

  // No topic write leaked into nodes.
  const nodes = await db.getAllNodes();
  assert.equal(nodes.some((node) => node.id === created.id), false);

  // Untouched topic still exists.
  const remaining = await db.getAllTopics();
  assert.equal(remaining.some((topic) => topic.id === untouched.id), true);
});

test("topics participate in replacement bundles and remote sync apply", async () => {
  const name = "neuronet-topics-sync-contract";
  db.closeDB();
  await db.initDB(name);
  await clearWorkspace();

  const local = await db.addTopic({
    id: "topic-local",
    title: "Local topic",
    subject: "Biology",
    revisions: [{ id: "r1", dateKey: "2026-11-09", recordedAt: 1000 }]
  });
  assert.equal(local.id, "topic-local");

  const bundle = await db.getLocalSyncReplacementBundle();
  assert.equal(Array.isArray(bundle.records.topics), true);
  assert.equal(bundle.records.topics.some((record) => record.id === "topic-local"), true);
  assert.equal(bundle.queueToken.outbox.some((operation) => String(operation.key || "").includes("topic-local")), true);

  // Remote upsert applies.
  await db.applyRemoteSyncChanges([{
    revision: 1,
    collection: "topics",
    recordId: "topic-remote",
    version: 1,
    operationId: "op-topic-remote-1",
    type: "upsert",
    payload: { id: "topic-remote", type: "topic", title: "Remote topic", subject: "Maths", subjectId: "", revisions: [], createdAt: 1, updatedAt: 1 }
  }], 1);
  const afterUpsert = await db.getAllTopics();
  assert.equal(afterUpsert.some((topic) => topic.id === "topic-remote" && topic.title === "Remote topic"), true);

  // Remote delete applies.
  await db.applyRemoteSyncChanges([{
    revision: 2,
    collection: "topics",
    recordId: "topic-remote",
    version: 2,
    operationId: "op-topic-remote-2",
    type: "delete",
    payload: null
  }], 2);
  const afterDelete = await db.getAllTopics();
  assert.equal(afterDelete.some((topic) => topic.id === "topic-remote"), false);
  // Local topic preserved.
  assert.equal(afterDelete.some((topic) => topic.id === "topic-local"), true);

  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Topics sync test database deletion was blocked"));
  });
});

test("topic maintenance origin survives add/get and sync payload shape", async () => {
  const name = "neuronet-topics-maintenance-origin";
  db.closeDB();
  await db.initDB(name);
  await clearWorkspace();

  const origin = { kind: "exam", activityId: "examAttempt:a1", label: "Question 1", occurredAt: 1700000000000, evidence: { attemptId: "a1", questionId: "q1", marked: true, awardedMarks: 4, availableMarks: 6 } };
  const created = await db.addTopic({
    title: "Cells",
    subject: "Biology",
    revisions: [
      { id: "m1", dateKey: "2026-11-01", recordedAt: 1000 },
      { id: "a1", dateKey: "2026-11-14", recordedAt: 2000, origin }
    ]
  });
  assert.equal(created.revisions[0].origin, undefined);
  assert.deepEqual(created.revisions[1].origin, origin);

  const loaded = (await db.getAllTopics())[0];
  assert.deepEqual(loaded.revisions[1].origin, origin);

  const outbox = await db.getSyncOutbox(100);
  const topicOp = outbox.find((operation) => operation.collection === "topics" && operation.recordId === created.id);
  assert.ok(topicOp);
  assert.deepEqual(topicOp.payload.revisions[1].origin, origin);

  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Blocked"));
  });
});

test("memory and custom-test topic maintenance origins survive add/get and sync payload", async () => {
  const name = "neuronet-topics-maintenance-origin-slice2";
  db.closeDB();
  await db.initDB(name);
  await clearWorkspace();

  const memOrigin = { kind: "memory", activityId: "memorySession:s1", label: "Memory session", occurredAt: 1700000000000, evidence: { sessionId: "s1", cards: 3, grades: { easy: 1, kinda: 1, didnt_know: 1 } } };
  const ctOrigin = { kind: "exam", activityId: "examSession:ct1", label: "Custom test · Practice", occurredAt: 1700000001000, evidence: { sessionId: "ct1", sessionType: "practice", attempts: 2, marked: 1, unmarked: 1, awardedMarks: 4, availableMarks: 6 } };
  const created = await db.addTopic({
    title: "Cells",
    subject: "Biology",
    revisions: [
      { id: "m1", dateKey: "2026-11-01", recordedAt: 1000 },
      { id: "a1", dateKey: "2026-11-14", recordedAt: 2000, origin: memOrigin },
      { id: "a2", dateKey: "2026-11-14", recordedAt: 3000, origin: ctOrigin }
    ]
  });
  assert.deepEqual(created.revisions[1].origin, memOrigin);
  assert.deepEqual(created.revisions[2].origin, ctOrigin);

  const loaded = (await db.getAllTopics())[0];
  assert.deepEqual(loaded.revisions[1].origin, memOrigin);
  assert.deepEqual(loaded.revisions[2].origin, ctOrigin);

  const outbox = await db.getSyncOutbox(100);
  const topicOp = outbox.find((operation) => operation.collection === "topics" && operation.recordId === created.id);
  assert.ok(topicOp);
  assert.deepEqual(topicOp.payload.revisions[1].origin, memOrigin);
  assert.deepEqual(topicOp.payload.revisions[2].origin, ctOrigin);

  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Blocked"));
  });
});
