import assert from "node:assert/strict";
import { collectUnresolvedSchedulerFutureObligations } from "../src/tools/schedulerFutureObligationPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

const subject = { id: "biology-id", key: "Biology" };
const scope = { subjectId: subject.id, topicIds: ["topic-a"], specificationRefs: ["spec-a"], paperId: "paper-a" };

export async function run() {
  check("unresolved Memory and Exam obligations are reconstructed with source provenance", () => {
    const result = collectUnresolvedSchedulerFutureObligations({
      subject,
      examScope: scope,
      sessions: [
        { id: "session-one", context: { subjectId: subject.id }, futureObligations: [
          { itemId: "memory:card-a", activity: "memory", createdAt: 100, reason: "Repair card" },
          { itemId: "exam-question:question-a", createdAt: 100, reason: "Redo question" }
        ] }
      ],
      cards: [{ id: "card-a", deck: "Biology" }],
      questions: [{ id: "question-a", context: {
        subjectId: subject.id, topicIds: ["topic-a"], specificationRefs: ["spec-a"], paperId: "paper-a"
      } }],
      estimateMemoryActivityDurations: () => ({ "card-a": 90_000 }),
      estimateCardsMs: () => 60_000
    });
    assert.equal(result.unresolved.length, 2);
    assert.deepEqual(result.examQuestionIds, ["question-a"]);
    assert.equal(result.memoryCandidates.length, 1);
    assert.equal(result.memoryCandidates[0].estimatedDurationMs, 60_000);
    assert.deepEqual(result.memoryCandidates[0].futureObligationSources, ["session-one"]);
    assert.equal(result.memoryCandidates[0].decisionInputs.durationEstimate.source, "default-card-prior");
    assert.equal(result.outOfScopeCount, 0);
  });

  check("duplicate obligations merge source sessions and retain the newest reason and timestamp", () => {
    const result = collectUnresolvedSchedulerFutureObligations({
      subject,
      sessions: [
        { id: "older", context: { subjectId: subject.id }, futureObligations: [
          { itemId: "memory:card-a", createdAt: 100, reason: "Old reason" }
        ] },
        { id: "newer", context: { subjectId: subject.id }, futureObligations: [
          { itemId: "memory:card-a", createdAt: 200, reason: "Latest reason" }
        ] }
      ],
      cards: [{ id: "card-a", deck: "Biology" }],
      estimateCardsMs: () => 45_000
    });
    assert.equal(result.unresolved.length, 1);
    assert.equal(result.unresolved[0].createdAt, 200);
    assert.equal(result.unresolved[0].reason, "Latest reason");
    assert.deepEqual(result.unresolved[0].sourceSessionIds, ["older", "newer"]);
    assert.deepEqual(result.memoryCandidates[0].decisionInputs.sourceSessionIds, ["older", "newer"]);
  });

  check("later successful Memory and Exam evidence satisfies obligations once per item", () => {
    const result = collectUnresolvedSchedulerFutureObligations({
      subject,
      examScope: scope,
      sessions: [
        { id: "one", context: { subjectId: subject.id }, futureObligations: [
          { itemId: "memory:card-a", createdAt: 100 },
          { itemId: "exam-question:question-a", createdAt: 100 }
        ] },
        { id: "two", context: { subjectId: subject.id }, futureObligations: [
          { itemId: "memory:card-a", createdAt: 120 }
        ] }
      ],
      cards: [{ id: "card-a", deck: "Biology" }],
      questions: [{ id: "question-a", context: { subjectId: subject.id } }],
      memoryEvidence: [{ target: { id: "card-a" }, occurredAt: 200, outcome: { grade: "easy" } }],
      questionAttempts: [{ target: { id: "question-a" }, occurredAt: 200, outcome: {
        awardedMarks: 4, availableMarks: 4, confidence: 0.8
      } }]
    });
    assert.equal(result.satisfiedCount, 2);
    assert.equal(result.unresolved.length, 0);
    assert.equal(result.memoryCandidates.length, 0);
    assert.deepEqual(result.examQuestionIds, []);
  });

  check("Exam success requires full marks and confidence threshold, and must be later", () => {
    const base = {
      subject, examScope: scope,
      sessions: [{ id: "one", context: { subjectId: subject.id }, futureObligations: [
        { itemId: "exam-question:q", createdAt: 100 }
      ] }],
      questions: [{ id: "q", context: { subjectId: subject.id } }]
    };
    const partial = collectUnresolvedSchedulerFutureObligations({
      ...base,
      questionAttempts: [{ target: { id: "q" }, occurredAt: 200, outcome: {
        awardedMarks: 3, availableMarks: 4, confidence: 0.9
      } }]
    });
    const lowConfidence = collectUnresolvedSchedulerFutureObligations({
      ...base,
      questionAttempts: [{ target: { id: "q" }, occurredAt: 200, outcome: {
        awardedMarks: 4, availableMarks: 4, confidence: 0.69
      } }]
    });
    const sameTime = collectUnresolvedSchedulerFutureObligations({
      ...base,
      questionAttempts: [{ target: { id: "q" }, occurredAt: 100, outcome: {
        awardedMarks: 4, availableMarks: 4, confidence: 0.9
      } }]
    });
    assert.equal(partial.satisfiedCount, 0);
    assert.equal(lowConfidence.satisfiedCount, 0);
    assert.equal(sameTime.satisfiedCount, 0);
    assert.deepEqual(partial.examQuestionIds, ["q"]);
  });

  check("scope filtering excludes archived, wrong-subject, wrong-topic, specification and paper records", () => {
    const questions = [
      { id: "archived", status: "archived", context: { subjectId: subject.id, topicIds: ["topic-a"], specificationRefs: ["spec-a"], paperId: "paper-a" } },
      { id: "wrong-subject", context: { subjectId: "chemistry", topicIds: ["topic-a"], specificationRefs: ["spec-a"], paperId: "paper-a" } },
      { id: "wrong-topic", context: { subjectId: subject.id, topicIds: ["topic-b"], specificationRefs: ["spec-a"], paperId: "paper-a" } },
      { id: "wrong-spec", context: { subjectId: subject.id, topicIds: ["topic-a"], specificationRefs: ["spec-b"], paperId: "paper-a" } },
      { id: "wrong-paper", context: { subjectId: subject.id, topicIds: ["topic-a"], specificationRefs: ["spec-a"], paperId: "paper-b" } }
    ];
    const result = collectUnresolvedSchedulerFutureObligations({
      subject, examScope: scope,
      sessions: questions.map((question) => ({
        id: "session-" + question.id,
        context: { subjectId: subject.id },
        futureObligations: [{ itemId: "exam-question:" + question.id, createdAt: 1 }]
      })),
      questions
    });
    assert.equal(result.unresolved.length, 0);
    assert.equal(result.outOfScopeCount, 5);
  });

  check("activity mode filters unresolved candidates without discarding satisfied evidence", () => {
    const input = {
      subject,
      sessions: [{ id: "one", context: { subjectId: subject.id }, futureObligations: [
        { itemId: "memory:card-a", createdAt: 100 },
        { itemId: "exam-question:q", createdAt: 100 }
      ] }],
      cards: [{ id: "card-a", deck: "Biology" }],
      questions: [{ id: "q", context: { subjectId: subject.id } }],
      memoryEvidence: [{ target: { id: "card-a" }, occurredAt: 200, outcome: { grade: "easy" } }]
    };
    const examOnly = collectUnresolvedSchedulerFutureObligations({ ...input, activityMode: "exam-only" });
    const memoryOnly = collectUnresolvedSchedulerFutureObligations({ ...input, activityMode: "memory-only" });
    assert.equal(examOnly.memoryCandidates.length, 0);
    assert.deepEqual(examOnly.examQuestionIds, ["q"]);
    assert.equal(examOnly.satisfiedCount, 1);
    assert.equal(memoryOnly.memoryCandidates.length, 0);
    assert.deepEqual(memoryOnly.examQuestionIds, []);
    assert.equal(memoryOnly.satisfiedCount, 1);
  });

  check("out-of-scope sessions and missing Memory records are counted, not silently queued", () => {
    const result = collectUnresolvedSchedulerFutureObligations({
      subject,
      sessions: [
        { id: "other-subject", context: { subjectId: "chemistry" }, futureObligations: [
          { itemId: "memory:card-a", createdAt: 100 }
        ] },
        { id: "missing-record", context: { subjectId: subject.id }, futureObligations: [
          { itemId: "memory:missing", createdAt: 100 }
        ] }
      ],
      cards: [{ id: "card-a", deck: "Biology" }]
    });
    assert.equal(result.unresolved.length, 0);
    assert.equal(result.outOfScopeCount, 2);
  });

  check("analysis and flashcard duration provenance remain distinct", () => {
    const result = collectUnresolvedSchedulerFutureObligations({
      subject,
      sessions: [{ id: "one", context: { subjectId: subject.id }, futureObligations: [
        { itemId: "memory:card-a", createdAt: 100 },
        { itemId: "memory:node-a", createdAt: 100 }
      ] }],
      cards: [{ id: "card-a", deck: "Biology" }],
      nodes: [{ id: "node-a", type: "analysis", subjectId: subject.id }],
      etaHistory: [{ actualMs: 100_000, graded: 2 }],
      estimateMemoryActivityDurations: () => ({ "node-a": 120_000 }),
      estimateCardsMs: () => 60_000
    });
    assert.deepEqual(result.memoryCandidates.map((item) => item.kind).sort(), ["analysis", "flashcard"]);
    assert.equal(result.memoryCandidates.find((item) => item.id === "card-a").decisionInputs.durationEstimate.source, "observed-session-pace");
    assert.equal(result.memoryCandidates.find((item) => item.id === "node-a").decisionInputs.durationEstimate.source, "repeated-exact-item-history");
  });

  check("invalid subject input fails explicitly", () => {
    assert.throws(() => collectUnresolvedSchedulerFutureObligations({ subject: null }), /stable ID and key/);
  });

  console.log("\nScheduler future-obligation tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
