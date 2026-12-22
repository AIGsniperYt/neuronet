import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { createExamQuestionAttemptEvidence } from "../src/tools/examQuestionEvidence.js";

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
assert.equal(db.DB_VERSION, 33);

test.before(async () => {
  await db.initDB("neuronet-topic-storage-tests");
  await db.clearTopicData();
  await db.clearSubjects();
  await db.addSubject("Biology");
});
test.after(() => db.closeDB());
test.beforeEach(async () => {
  await db.clearTopicData();
  await db.clearExamQuestionData();
  await db.clearAssessments();
  await db.clearCards();
  events.length = 0;
});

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

test("a Topic cannot be reassigned to another subject outside a subject merge", async () => {
  const source = (await db.getAllSubjects())[0];
  const target = await db.addSubject({ name: "Topic ownership target", level: "A-level" });
  const topic = await db.saveTopic({ id: "owned-topic", subjectId: source.id, title: "Cell division" });
  await assert.rejects(
    db.saveTopic({ ...topic, subjectId: target.id }),
    /cannot change subject ownership directly/
  );
  assert.equal((await db.getAllTopics()).find((row) => row.id === topic.id).subjectId, source.id);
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
    topicIds: [topic.id, topic.id],
    objectiveIds: ["osmosis", "water-potential", "osmosis"]
  });
  assert.deepEqual(saved.topicIds, [topic.id]);
  assert.deepEqual((await db.getCard(saved.id)).topicIds, [topic.id]);
  assert.deepEqual(saved.objectiveIds, ["osmosis", "water-potential"]);
  assert.deepEqual((await db.getCard(saved.id)).objectiveIds, saved.objectiveIds);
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
  await assert.rejects(db.replaceTopicData({
    topics: [topic, { ...topic, id: "duplicate-backup-topic", title: "respiration" }],
    revisionEvents: [event]
  }), /duplicate names within a subject/);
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
  const card = await db.addCard({
    id: "merge-topic-card", front: "Define an atom.", back: "The smallest unit of an element.",
    subjectId: source.id, deck: source.key, topicIds: [topic.id]
  });
  const question = await db.saveExamQuestion({
    id: "merge-topic-question", prompt: "Explain atomic structure.", totalMarks: 2,
    parts: [{ id: "part-a", prompt: "Describe the nucleus.", marks: 2, topicIds: [topic.id] }],
    context: { subjectId: source.id, topicIds: [topic.id] }
  });
  const assessment = await db.saveAssessment({
    id: "merge-topic-assessment", subjectId: source.id, title: "Atomic structure test",
    assessmentDate: "2027-01-20", topicIds: [topic.id],
    provenance: { sourceType: "learner-confirmed", sourceId: "learner-confirmed:merge-topic-assessment", confirmed: true, confirmedAt: 1766000000000 }
  });
  await db.mergeSubjects(source.id, target.id);
  const moved = (await db.getAllTopics()).find((row) => row.id === topic.id);
  assert.equal(moved.subjectId, target.id);
  assert.equal((await db.getAllTopicRevisionEvents())[0].subjectId, source.id);
  assert.equal((await db.getCard(card.id)).subjectId, target.id);
  assert.deepEqual((await db.getCard(card.id)).topicIds, [topic.id]);
  assert.equal((await db.getExamQuestion(question.id)).context.subjectId, target.id);
  assert.equal((await db.getExamQuestion(question.id)).parts[0].topicIds[0], topic.id);
  assert.equal((await db.getAssessment(assessment.id)).subjectId, target.id);
  assert.deepEqual((await db.getAssessment(assessment.id)).topicIds, [topic.id]);
  const restored = await db.replaceTopicData({ topics: [moved], revisionEvents: [event] });
  assert.deepEqual(restored, { topics: 1, revisionEvents: 1, changedTopicCount: 0, changedRevisionEventCount: 0 });
  assert.equal((await db.getAllTopicRevisionEvents())[0].topicId, topic.id);
});

test("subject merge refuses duplicate Topic names instead of creating ambiguous Topics", async () => {
  const source = (await db.getAllSubjects())[0];
  const target = await db.addSubject({ name: "Duplicate target", level: "A-level" });
  await db.saveTopic({ id: "source-duplicate-topic", subjectId: source.id, title: "Cell membranes" });
  await db.saveTopic({ id: "target-duplicate-topic", subjectId: target.id, title: "cell membranes" });
  await assert.rejects(db.mergeSubjects(source.id, target.id), /both contain a Topic named/);
  const topics = await db.getAllTopics();
  assert.equal(topics.find((row) => row.id === "source-duplicate-topic").subjectId, source.id);
  assert.equal(topics.find((row) => row.id === "target-duplicate-topic").subjectId, target.id);
});

test("deleting a subject removes its topics and their revision history", async () => {
  const subject = await db.addSubject({ name: "Physics", level: "A-level" });
  const topic = await db.saveTopic({ id: "delete-subject-topic", subjectId: subject.id, title: "Waves" });
  const event = await db.recordTopicRevision(topic.id);
  const question = await db.saveExamQuestion({
    id: "delete-subject-question", prompt: "Explain wave behaviour.", totalMarks: 2,
    parts: [{ id: "part-a", prompt: "Describe a wave.", marks: 2, topicIds: [topic.id] }],
    context: { subjectId: subject.id, topicIds: [topic.id] }
  });
  const assessment = await db.saveAssessment({
    id: "delete-subject-assessment", subjectId: subject.id, title: "Waves test",
    assessmentDate: "2027-01-20", topicIds: [topic.id],
    provenance: { sourceType: "learner-confirmed", sourceId: "learner-confirmed:delete-subject-assessment", confirmed: true, confirmedAt: 1766000000000 }
  });
  const attempt = createExamQuestionAttemptEvidence({
    attemptId: "delete-subject-attempt",
    occurredAt: 1766000000000,
    sessionId: "delete-subject-session",
    questionId: question.id,
    questionVersion: 1,
    mode: "topic-practice",
    exposure: "unknown",
    answeringTimeMs: 1000,
    markingDwellMs: 100,
    confidence: 0.5,
    awardedMarks: 1,
    availableMarks: 2,
    parts: [{ partId: "part-a", awardedMarks: 1, availableMarks: 2, topicIds: [topic.id] }],
    markingStatus: "self-marked",
    markingSource: "learner",
    context: { subjectId: subject.id, topicIds: [topic.id] }
  });
  await db.persistExamQuestionAttempt(attempt);
  await db.deleteSubject(subject.id);
  assert.equal((await db.getAllTopics()).some((row) => row.id === topic.id), false);
  assert.equal((await db.getAllTopicRevisionEvents()).some((row) => row.id === event.id), false);
  assert.equal(await db.getExamQuestion(question.id), null);
  assert.equal(await db.getAssessment(assessment.id), null);
  assert.equal((await db.getAllExamQuestionAttempts()).some((row) => row.id === attempt.id), false);
  const outbox = await db.getSyncOutbox(200);
  assert.ok(outbox.some((row) => row.collection === "topics" && row.recordId === topic.id && row.type === "delete"));
  assert.ok(outbox.some((row) => row.collection === "topicRevisionEvents" && row.recordId === event.id && row.type === "delete"));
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


