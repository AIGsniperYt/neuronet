import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const dbEvents = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "sync-scheduling-tests"
};
globalThis.CustomEvent = class {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
  }
};
globalThis.document = {
  dispatchEvent(event) {
    dbEvents.push(event.detail);
  }
};

const db = await import("../src/db.js");
await db.initDB();

function subject(id, key) {
  const now = Date.now();
  return {
    id,
    key,
    keyNorm: key.toLowerCase(),
    name: key,
    level: "A-level",
    order: 0,
    createdAt: now,
    updatedAt: now
  };
}

test("only cloud-backed database changes schedule cloud sync", () => {
  assert.equal(db.isCloudSyncRelevantChange({ type: "upsert" }), true);
  assert.equal(db.isCloudSyncRelevantChange({
    type: "bulk-upsert",
    store: "subjects"
  }), true);
  assert.equal(db.isCloudSyncRelevantChange({
    type: "clear",
    store: "commitments"
  }), true);
  assert.equal(db.isCloudSyncRelevantChange({
    type: "sync-conflict-resolved"
  }), true);
  assert.equal(db.isCloudSyncRelevantChange({ type: "upsert-journal" }), false);
  assert.equal(db.isCloudSyncRelevantChange({ type: "bulk-upsert-journal" }), false);
  assert.equal(db.isCloudSyncRelevantChange({ type: "upsert-tag" }), false);
  assert.equal(db.isCloudSyncRelevantChange({
    type: "clear",
    store: "journals"
  }), false);
  assert.equal(db.isCloudSyncRelevantChange({
    type: "bulk-upsert",
    store: "journals"
  }), false);
  assert.equal(db.isCloudSyncRelevantChange({
    type: "upsert",
    remote: true
  }), false);
});

test("bulk subject writes emit a cloud-sync-relevant database event", async () => {
  dbEvents.length = 0;
  const record = subject("subject-bulk-event", "biology");
  await db.addSubjects([record]);

  assert.ok(dbEvents.some((event) =>
    event.type === "bulk-upsert" &&
    event.store === "subjects" &&
    event.ids?.includes(record.id)
  ));

  const pending = await db.getSyncOutbox(100);
  assert.ok(pending.some((operation) =>
    operation.collection === "subjects" &&
    operation.recordId === record.id &&
    operation.type === "upsert"
  ));
});

test("clearing subjects emits an event and queues their tombstones", async () => {
  dbEvents.length = 0;
  const record = subject("subject-clear-event", "chemistry");
  await db.addSubjects([record]);
  dbEvents.length = 0;

  await db.clearSubjects();

  assert.ok(dbEvents.some((event) =>
    event.type === "clear" && event.store === "subjects"
  ));

  const pending = await db.getSyncOutbox(100);
  assert.ok(pending.some((operation) =>
    operation.collection === "subjects" &&
    operation.recordId === record.id &&
    operation.type === "delete"
  ));
});

test("deleting an otherwise-empty subject still emits a sync event", async () => {
  dbEvents.length = 0;
  const record = subject("subject-delete-event", "physics");
  await db.addSubjects([record]);
  dbEvents.length = 0;

  await db.deleteSubject(record.id);

  assert.ok(dbEvents.some((event) =>
    event.type === "delete" &&
    event.store === "subjects" &&
    event.ids?.includes(record.id)
  ));

  const pending = await db.getSyncOutbox(100);
  assert.ok(pending.some((operation) =>
    operation.collection === "subjects" &&
    operation.recordId === record.id &&
    operation.type === "delete"
  ));
});

test("merging an otherwise-empty subject still emits its deletion event", async () => {
  dbEvents.length = 0;
  const source = subject("subject-merge-source", "biology");
  const target = subject("subject-merge-target", "chemistry");
  await db.addSubjects([source, target]);
  dbEvents.length = 0;

  await db.mergeSubjects(source.id, target.id);

  assert.ok(dbEvents.some((event) =>
    event.type === "delete" &&
    event.store === "subjects" &&
    event.ids?.includes(source.id)
  ));

  const pending = await db.getSyncOutbox(100);
  assert.ok(pending.some((operation) =>
    operation.collection === "subjects" &&
    operation.recordId === source.id &&
    operation.type === "delete"
  ));
});

test("new exam/error-log change events are cloud-sync relevant", () => {
  for (const type of [
    "upsert-examPaper", "bulk-upsert-examPaper", "delete-examPaper",
    "upsert-examQuestion", "bulk-upsert-examQuestion", "delete-examQuestion",
    "upsert-examAttempt", "bulk-upsert-examAttempt", "delete-examAttempt",
    "upsert-errorLogEntry", "bulk-upsert-errorLogEntry", "delete-errorLogEntry"
  ]) {
    assert.equal(db.isCloudSyncRelevantChange({ type }), true, type);
  }
  for (const store of ["examPapers", "examQuestions", "examAttempts", "errorLogEntries"]) {
    assert.equal(db.isCloudSyncRelevantChange({ type: "clear", store }), true, store);
  }
});

test("local sync record count includes exam and error-log collections", async () => {
  const sync = await import("../src/sync.js");
  await db.addExamPaper({ id: "sync-paper-1", examBoard: "AQA" });
  await db.addExamQuestion({ id: "sync-question-1", text: "Q", marks: 1, markScheme: "M" });
  await db.addExamAttempt({ id: "sync-attempt-1", questionId: "sync-question-1", availableMarks: 1, awardedMarks: 1 });
  await db.addErrorLogEntry({ id: "sync-err-1", category: "K", occurredAt: 1, createdAt: 1 });
  const count = await sync.getLocalSyncRecordCount();
  assert.ok(count >= 4);
});
