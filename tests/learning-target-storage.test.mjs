import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { createExamQuestionAttemptEvidence } from "../src/tools/examQuestionEvidence.js";

const events = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "learning-target-storage-tests",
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
  dispatchEvent(event) { events.push(event); }
};

const db = await import("../src/db.js");
assert.equal(db.DB_VERSION, 29);

function target(overrides = {}) {
  return {
    id: "biology:osmosis",
    subjectId: "biology",
    kind: "concept",
    title: "Osmosis",
    description: "Water movement across a partially permeable membrane.",
    tags: ["transport"],
    status: "active",
    ...overrides
  };
}

async function question(overrides = {}) {
  return db.saveExamQuestion({
    id: "biology-question-1",
    prompt: "Explain how water moves across a partially permeable membrane.",
    totalMarks: 3,
    parts: [
      { id: "a", label: "(a)", prompt: "Define osmosis.", marks: 1 },
      { id: "b", label: "(b)", prompt: "Explain the movement of water.", marks: 2, skillIds: ["explanation"] }
    ],
    context: {
      subjectId: "biology",
      topicIds: ["membranes"],
      skillIds: ["explanation"]
    },
    ...overrides
  });
}

function link(overrides = {}) {
  return {
    targetId: "biology:osmosis",
    practiceItem: {
      kind: "exam-question",
      id: "biology-question-1",
      partId: "b",
      contentVersion: 1
    },
    relationship: "assesses",
    dimension: "application",
    provenance: { kind: "manual", referenceId: "review-session-1" },
    ...overrides
  };
}

test.before(async () => {
  await db.initDB("neuronet-learning-target-storage-tests");
  await db.clearTopicData();
  await db.clearSubjects();
  await db.addSubjects([
    { id: "biology", key: "Biology", name: "Biology", level: "", order: 0 }
  ]);
  await db.saveTopic({ id: "membranes", subjectId: "biology", title: "Membranes" });
});

test.beforeEach(async () => {
  await db.clearLearningTargetData();
  await db.clearExamQuestionData();
  events.length = 0;
});

test.after(() => {
  db.closeDB();
});

test("learning targets persist as account-owned records and queue sync upserts", async () => {
  const saved = await db.saveLearningTarget(target());
  assert.equal(saved.id, "biology:osmosis");
  assert.equal(saved.schemaVersion, 1);
  assert.equal(saved.subjectId, "biology");
  assert.deepEqual(await db.getLearningTarget(saved.id), saved);
  assert.deepEqual(await db.getAllLearningTargets(), [saved]);

  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) =>
    row.collection === "learningTargets" &&
    row.recordId === saved.id &&
    row.type === "upsert"
  ));
  assert.ok(events.some((event) =>
    event.detail?.type === "upsert-learning-target" &&
    event.detail?.ids?.includes(saved.id)
  ));
});

test("an explicit question-part association is validated, persisted and queryable both ways", async () => {
  await question();
  const savedTarget = await db.saveLearningTarget(target());
  const savedLink = await db.savePracticeTargetLink(link());

  assert.equal(savedLink.targetId, savedTarget.id);
  assert.deepEqual(savedLink.practiceItem, {
    kind: "exam-question",
    id: "biology-question-1",
    partId: "b",
    contentVersion: 1
  });
  assert.equal(savedLink.practiceItemKey.length > 0, true);
  assert.deepEqual(await db.getPracticeTargetLinksForTarget(savedTarget.id), [savedLink]);
  assert.deepEqual(await db.getPracticeTargetLinksForItem({
    kind: "exam-question",
    id: "biology-question-1",
    partId: "b",
    contentVersion: 1
  }), [savedLink]);
  assert.deepEqual(await db.getPracticeTargetsForItem({
    kind: "exam-question",
    id: "biology-question-1",
    partId: "b",
    contentVersion: 1
  }), [savedTarget]);
  assert.deepEqual(await db.getPracticeTargetLinksForExamQuestion(
    "biology-question-1", 1
  ), [savedLink]);

  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) =>
    row.collection === "learningTargetLinks" &&
    row.recordId === savedLink.id &&
    row.type === "upsert"
  ));
  assert.ok(events.some((event) =>
    event.detail?.type === "upsert-learning-target-link" &&
    event.detail?.ids?.includes(savedLink.id)
  ));
});

test("associations reject missing targets, missing practice items and invalid question parts", async () => {
  await question();
  await assert.rejects(
    db.savePracticeTargetLink(link({ targetId: "missing-target" })),
    /target must be saved/
  );

  await db.saveLearningTarget(target());
  await assert.rejects(
    db.savePracticeTargetLink(link({
      practiceItem: { kind: "exam-question", id: "missing-question", contentVersion: 1 }
    })),
    /canonical practice item must exist/
  );
  await assert.rejects(
    db.savePracticeTargetLink(link({
      practiceItem: { kind: "exam-question", id: "biology-question-1", partId: "z", contentVersion: 1 }
    })),
    /question part that does not exist/
  );
  await assert.rejects(
    db.savePracticeTargetLink(link({
      practiceItem: { kind: "exam-question", id: "biology-question-1", partId: "b", contentVersion: 2 }
    })),
    /content version that does not exist/
  );
  assert.deepEqual(await db.getAllPracticeTargetLinks(), []);
});

test("question associations remain pinned to historical content versions", async () => {
  await question();
  await db.saveLearningTarget(target());
  const historical = await db.savePracticeTargetLink(link());

  await db.saveExamQuestion({
    ...(await db.getExamQuestion("biology-question-1")),
    prompt: "Revised prompt with a changed assessment meaning."
  });
  const current = await db.getExamQuestion("biology-question-1");
  assert.equal(current.contentVersion, 2);

  const retrieved = await db.getPracticeTargetLinksForItem({
    kind: "exam-question",
    id: "biology-question-1",
    partId: "b",
    contentVersion: 1
  });
  assert.deepEqual(retrieved.map((item) => item.id), [historical.id]);
  assert.deepEqual(await db.getPracticeTargetLinksForItem({
    kind: "exam-question",
    id: "biology-question-1",
    partId: "b",
    contentVersion: 2
  }), []);
});

test("full-backup replacement is atomic and rejects dangling target links", async () => {
  await question();
  const savedTarget = await db.saveLearningTarget(target());
  const savedLink = await db.savePracticeTargetLink(link());

  const replacementTarget = target({
    title: "Water potential and osmosis",
    updatedAt: Date.now() + 1
  });
  await assert.rejects(
    db.replaceLearningTargetData({
      targets: [replacementTarget],
      links: [{ ...((({ id, ...rest }) => rest)(savedLink)), targetId: "missing-target" }]
    }),
    /references missing learning target/
  );
  assert.deepEqual(await db.getLearningTarget(savedTarget.id), savedTarget);
  assert.deepEqual(await db.getAllPracticeTargetLinks(), [savedLink]);

  const result = await db.replaceLearningTargetData({
    targets: [replacementTarget],
    links: [savedLink]
  });
  assert.equal(result.targetCount, 1);
  assert.equal(result.linkCount, 1);
  assert.equal((await db.getLearningTarget(savedTarget.id)).title, "Water potential and osmosis");
  assert.equal((await db.getAllPracticeTargetLinks()).length, 1);
});

test("deleting a target removes its associations atomically but leaves question evidence intact", async () => {
  await question();
  await db.saveLearningTarget(target());
  const savedLink = await db.savePracticeTargetLink(link());

  assert.equal(await db.deleteLearningTarget("biology:osmosis"), true);
  assert.equal(await db.getLearningTarget("biology:osmosis"), null);
  assert.deepEqual(await db.getAllPracticeTargetLinks(), []);
  assert.ok(await db.getExamQuestion("biology-question-1"));

  const outbox = await db.getSyncOutbox(200);
  assert.ok(outbox.some((row) =>
    row.collection === "learningTargets" &&
    row.recordId === "biology:osmosis" &&
    row.type === "delete"
  ));
  assert.ok(outbox.some((row) =>
    row.collection === "learningTargetLinks" &&
    row.recordId === savedLink.id &&
    row.type === "delete"
  ));
});

test("target records and associations remain isolated between local account databases", async () => {
  await db.saveLearningTarget(target());
  db.closeDB();
  await db.initDB("neuronet-learning-target-storage-other-account");
  assert.deepEqual(await db.getAllLearningTargets(), []);
  assert.deepEqual(await db.getAllPracticeTargetLinks(), []);

  db.closeDB();
  await db.initDB("neuronet-learning-target-storage-tests");
  assert.equal((await db.getLearningTarget("biology:osmosis"))?.id, "biology:osmosis");
});

test("database projection rebuilds shared target evidence from canonical source stores", async () => {
  await question();
  await db.saveLearningTarget(target());
  await db.savePracticeTargetLink(link());

  const attempt = createExamQuestionAttemptEvidence({
    attemptId: "shared-target-attempt",
    sessionId: "shared-target-session",
    questionId: "biology-question-1",
    questionVersion: 1,
    mode: "topic-practice",
    exposure: "unknown",
    answeringTimeMs: 42000,
    markingDwellMs: 5000,
    confidence: 0.75,
    awardedMarks: 2,
    availableMarks: 3,
    parts: [{
      partId: "b",
      awardedMarks: 2,
      availableMarks: 2,
      skillIds: ["explanation"]
    }],
    markingStatus: "self-marked",
    markingSource: "learner",
    context: { subjectId: "biology" }
  });
  await db.persistExamQuestionAttempt(attempt);

  const projection = await db.getLearningTargetEvidenceProjection();
  const profile = projection.profilesByTargetId.get("biology:osmosis");
  assert.ok(profile);
  assert.equal(profile.byDimension.application.length, 1);
  assert.equal(profile.byDimension.application[0].source, "exam-question");
  assert.equal(profile.byDimension.application[0].nativeEvidence.part.marks.awarded, 2);
  assert.equal(profile.byDimension.application[0].nativeEvidence.part.marks.available, 2);
  assert.equal(profile.byDimension.application[0].nativeEvidence.part.partId, "b");
  assert.equal(profile.byDimension.application[0].nativeEvidence.questionLevelSignals.confidence, 0.75);
  assert.equal(profile.byDimension.application[0].nativeEvidence.questionLevelSignals.timing.answeringTimeMs, 42000);
  assert.equal(Object.hasOwn(profile.byDimension.application[0].nativeEvidence, "marks"), false);
  assert.equal(projection.sourceEvidenceCount, 1);
});

test("clear and replacement keep target and link collections in sync", async () => {
  await question();
  await db.saveLearningTarget(target());
  await db.savePracticeTargetLink(link());
  await db.clearLearningTargetData();
  assert.deepEqual(await db.getAllLearningTargets(), []);
  assert.deepEqual(await db.getAllPracticeTargetLinks(), []);

  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) =>
    row.collection === "learningTargets" &&
    row.recordId === "biology:osmosis" &&
    row.type === "delete"
  ));
  assert.ok(outbox.some((row) =>
    row.collection === "learningTargetLinks" &&
    row.recordId === "target-link-v1|biology%3Aosmosis|exam-question%7Cbiology-question-1%7Cb%7C1|assesses|application" &&
    row.type === "delete"
  ));
});
