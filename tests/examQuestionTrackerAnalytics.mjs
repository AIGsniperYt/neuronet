import assert from "node:assert/strict";
import { buildExamQuestionTrackerAnalytics } from "../src/tools/examQuestionTrackerAnalytics.js";

export function run() {

const questions = [
  { id: "q1", prompt: "Active transport", context: { subjectId: "bio", topicIds: ["membrane", "transport"], questionNumber: "1" }, status: "active" },
  { id: "q2", prompt: "Osmosis", context: { subjectId: "bio", topicIds: ["membrane"], questionNumber: "2" }, status: "active" },
  { id: "q3", prompt: "Algebra", context: { subjectId: "maths", topicIds: ["equations"] }, status: "active" },
  { id: "q4", prompt: "Archived", context: { subjectId: "bio", topicIds: ["membrane"] }, status: "archived" },
  { id: "q5", prompt: "Unassigned", context: { topicIds: [] }, status: "active" }
];
const attempts = [
  { id: "a1", questionVersion: 1, occurredAt: 100, target: { kind: "exam-question", id: "q1" }, outcome: { awardedMarks: 2, availableMarks: 4 }, timing: { answeringTimeMs: 60000 } },
  { id: "a2", questionVersion: 1, occurredAt: 200, target: { kind: "exam-question", id: "q1" }, outcome: { awardedMarks: 3, availableMarks: 4 }, timing: { answeringTimeMs: null } },
  { id: "a3", questionVersion: 1, occurredAt: 300, target: { kind: "exam-question", id: "q1" }, outcome: { awardedMarks: null, availableMarks: null }, timing: { answeringTimeMs: 90000 } },
  { id: "a4", questionVersion: 1, occurredAt: 150, target: { kind: "exam-question", id: "q2" }, outcome: { awardedMarks: 0, availableMarks: 0 }, timing: { answeringTimeMs: null } },
  { id: "a5", questionVersion: 1, occurredAt: 180, target: { kind: "exam-question", id: "q4" }, outcome: { awardedMarks: 8, availableMarks: 10 }, timing: { answeringTimeMs: 30000 } },
  { id: "a6", questionVersion: 1, occurredAt: 190, target: { kind: "memory-card", id: "q1" }, outcome: { awardedMarks: 99, availableMarks: 100 } },
  { id: "a7", questionVersion: 1, occurredAt: 250, target: { kind: "exam-question", id: "q1" }, outcome: { awardedMarks: 4, availableMarks: 4 }, timing: { answeringTimeMs: 120000 } }
];

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

const result = buildExamQuestionTrackerAnalytics({ questions, attempts });
check("repeated attempts increase attempt count but never unique-question coverage", () => {
  assert.equal(result.questionCount, 4);
  assert.equal(result.attemptedQuestionCount, 2);
  assert.equal(result.attemptCount, 5);
  assert.equal(result.coverageRatio, 0.5);
});
check("first, latest and best are distinct and best uses comparable marked outcomes", () => {
  const row = result.questions.find((item) => item.questionId === "q1");
  assert.equal(row.first.id, "a1");
  assert.equal(row.latest.id, "a3");
  assert.equal(row.best.id, "a7");
  assert.equal(row.best.scoreRatio, 1);
});
check("marks totals include only recorded marks and remain separate from coverage", () => {
  assert.deepEqual(result.marks, { awarded: 9, available: 12, markedAttemptCount: 3, scoreRatio: 0.75 });
  assert.equal(result.attemptedQuestionCount, 2);
});
check("unknown marks and zero-denominator marks are not converted into zero scores", () => {
  const row = result.questions.find((item) => item.questionId === "q2");
  assert.equal(row.marks.markedAttemptCount, 0);
  assert.equal(row.marks.scoreRatio, null);
  assert.equal(row.best, null);
});
check("unknown timing is excluded from timing aggregates rather than treated as zero", () => {
  assert.equal(result.timedAttemptCount, 3);
  assert.equal(result.meanAnsweringTimeMs, 90000);
  const q1 = result.questions.find((item) => item.questionId === "q1");
  assert.equal(q1.timedAttemptCount, 3);
  assert.equal(q1.meanAnsweringTimeMs, 90000);
});
check("subject and topic views aggregate canonical links and preserve overlapping topic coverage", () => {
  const biology = result.subjects.find((item) => item.id === "bio");
  assert.equal(biology.questionCount, 2);
  assert.equal(biology.attemptedQuestionCount, 2);
  assert.equal(biology.attemptCount, 5);
  const membrane = result.topics.find((item) => item.id === "membrane");
  assert.equal(membrane.questionCount, 2);
  assert.equal(membrane.attemptedQuestionCount, 2);
  const transport = result.topics.find((item) => item.id === "transport");
  assert.equal(transport.questionCount, 1);
  assert.equal(transport.attemptCount, 4);
});
check("archived questions and unrelated attempt targets are excluded from active aggregates", () => {
  assert.equal(result.questions.some((item) => item.questionId === "q4"), false);
  assert.equal(result.attemptCount, 5);
});
check("subject scoping follows canonical subject IDs and keeps missing links unassigned", () => {
  const scoped = buildExamQuestionTrackerAnalytics({ questions, attempts, subjectId: "bio" });
  assert.equal(scoped.questionCount, 2);
  assert.equal(scoped.attemptedQuestionCount, 2);
  assert.equal(scoped.questions.some((item) => item.questionId === "q5"), false);
  const unassigned = result.subjects.find((item) => item.id === "unassigned");
  assert.equal(unassigned.questionCount, 1);
});
check("duplicate attempt IDs are counted once deterministically", () => {
  const duplicate = buildExamQuestionTrackerAnalytics({
    questions: [questions[0]], attempts: [attempts[0], { ...attempts[1], id: "a1" }]
  });
  assert.equal(duplicate.attemptCount, 1);
  assert.equal(duplicate.questions[0].first.id, "a1");
});
check("best attempts are compared only within the latest attempted content version", () => {
  const versioned = buildExamQuestionTrackerAnalytics({
    questions: [{ id: "versioned", prompt: "Revised question", contentVersion: 2, status: "active", context: {} }],
    attempts: [
      { id: "v1-best", occurredAt: 100, questionVersion: 1, target: { kind: "exam-question", id: "versioned" },
        outcome: { awardedMarks: 10, availableMarks: 10 }, timing: {} },
      { id: "v2-latest", occurredAt: 200, questionVersion: 2, target: { kind: "exam-question", id: "versioned" },
        outcome: { awardedMarks: 1, availableMarks: 2 }, timing: {} }
    ]
  });
  const row = versioned.questions[0];
  assert.equal(row.first.id, "v1-best");
  assert.equal(row.latest.id, "v2-latest");
  assert.equal(row.best.id, "v2-latest");
});
check("empty inputs return explicit zero coverage without inventing marks or timing", () => {
  const empty = buildExamQuestionTrackerAnalytics();
  assert.equal(empty.questionCount, 0);
  assert.equal(empty.attemptedQuestionCount, 0);
  assert.equal(empty.coverageRatio, null);
  assert.equal(empty.marks.markedAttemptCount, 0);
  assert.equal(empty.meanAnsweringTimeMs, null);
});

check("latest append-only correction supplies effective marks without creating another attempt", () => {
  const original = {
    id: "corrected-attempt",
    questionVersion: 1,
    occurredAt: 100,
    target: { kind: "exam-question", id: "q1" },
    outcome: { awardedMarks: 1, availableMarks: 4, markingStatus: "self-marked", markingSource: "learner" },
    timing: { answeringTimeMs: 45000 }
  };
  const revision = (id, revisionNumber, awardedMarks, occurredAt) => ({
    id,
    correctsAttemptId: original.id,
    target: { kind: "exam-question", id: "q1" },
    questionVersion: 1,
    revisionNumber,
    occurredAt,
    correctionReason: "Rechecked the official mark scheme.",
    outcome: {
      awardedMarks,
      availableMarks: 4,
      markingStatus: "self-marked",
      markingSource: "official-mark-scheme"
    }
  });
  const corrected = buildExamQuestionTrackerAnalytics({
    questions: [questions[0]],
    attempts: [original],
    markingRevisions: [
      revision("correction-1", 1, 2, 200),
      revision("correction-2", 2, 4, 300),
      { ...revision("wrong-question", 3, 0, 400), target: { kind: "exam-question", id: "q2" } },
      { ...revision("wrong-version", 4, 0, 500), questionVersion: 2 }
    ]
  });
  const row = corrected.questions[0];
  assert.equal(corrected.attemptCount, 1);
  assert.equal(corrected.correctedAttemptCount, 1);
  assert.equal(corrected.correctionRevisionCount, 2);
  assert.deepEqual(corrected.marks, { awarded: 4, available: 4, markedAttemptCount: 1, scoreRatio: 1 });
  assert.equal(row.first.id, "corrected-attempt");
  assert.equal(row.latest.awardedMarks, 4);
  assert.equal(row.latest.originalAwardedMarks, 1);
  assert.equal(row.latest.correctionRevisionNumber, 2);
  assert.equal(row.latest.correctionReason, "Rechecked the official mark scheme.");
  assert.equal(original.outcome.awardedMarks, 1, "the original attempt must remain immutable");
});

check("criterion diagnostics aggregate only explicitly recorded outcomes against the matching content version", () => {
  const diagnostic = buildExamQuestionTrackerAnalytics({
    questions: [{
      id: "criteria-q",
      prompt: "Explain the process",
      contentVersion: 2,
      status: "active",
      context: { subjectId: "bio" },
      contentHistory: [{
        version: 1,
        prompt: "Old prompt",
        markSchemeCriteria: [{ id: "old-point", text: "Old criterion", category: "knowledge" }]
      }],
      markSchemeCriteria: [
        { id: "point-a", text: "Identifies the mechanism", category: "knowledge" },
        { id: "point-b", text: "Explains the consequence", category: "application" }
      ]
    }],
    attempts: [
      {
        id: "criteria-a1", occurredAt: 100, questionVersion: 2,
        target: { kind: "exam-question", id: "criteria-q" },
        outcome: { awardedMarks: 2, availableMarks: 4 },
        criterionOutcomes: [
          { criterionId: "point-a", status: "achieved", awardedMarks: 1, availableMarks: 1 },
          { criterionId: "point-b", status: "missed" },
          { criterionId: "orphan", status: "achieved" }
        ]
      },
      {
        id: "criteria-a2", occurredAt: 200, questionVersion: 2,
        target: { kind: "exam-question", id: "criteria-q" },
        outcome: { awardedMarks: 3, availableMarks: 4 },
        criterionOutcomes: [
          { criterionId: "point-a", status: "partial", awardedMarks: 1, availableMarks: 2 },
          { criterionId: "point-b", status: "uncertain" },
          { criterionId: "not-applicable", status: "not-applicable" }
        ]
      },
      {
        id: "criteria-old", occurredAt: 50, questionVersion: 1,
        target: { kind: "exam-question", id: "criteria-q" },
        outcome: { awardedMarks: 1, availableMarks: 2 },
        criterionOutcomes: [
          { criterionId: "old-point", status: "achieved" }
        ]
      }
    ]
  });
  const rows = diagnostic.questions[0].criterionDiagnostics;
  const pointA = rows.find((item) => item.id === "point-a");
  const pointB = rows.find((item) => item.id === "point-b");
  const oldPoint = rows.find((item) => item.id === "old-point");
  assert.equal(rows.length, 3);
  assert.equal(pointA.attemptCount, 2);
  assert.equal(pointA.achievedCount, 1);
  assert.equal(pointA.partialCount, 1);
  assert.equal(pointA.awardedMarks, 2);
  assert.equal(pointA.availableMarks, 3);
  assert.equal(pointA.marksRatio, 2 / 3);
  assert.equal(pointB.missedCount, 1);
  assert.equal(pointB.uncertainCount, 1);
  assert.equal(pointB.achievedRate, 0);
  assert.equal(oldPoint.contentVersion, 1);
  assert.equal(oldPoint.text, "Old criterion");
  assert.equal(rows.some((item) => item.id === "orphan" || item.id === "not-applicable"), false);
});

check("lost-mark reason diagnostics count learner-selected codes without inferring missing causes", () => {
  const diagnostic = buildExamQuestionTrackerAnalytics({
    questions: [{
      id: "lost-reason-q",
      prompt: "Calculate the result",
      status: "active",
      context: { subjectId: "chemistry", topicIds: ["calculations"] }
    }],
    attempts: [
      {
        id: "lost-a1", occurredAt: 100, questionVersion: 1,
        target: { kind: "exam-question", id: "lost-reason-q" },
        outcome: { awardedMarks: 2, availableMarks: 4 },
        parts: [{
          partId: "a",
          lostMarkReasonCodes: ["K", "M"],
          lostMarkReasonNote: "Forgot unit conversion."
        }]
      },
      {
        id: "lost-a2", occurredAt: 200, questionVersion: 1,
        target: { kind: "exam-question", id: "lost-reason-q" },
        outcome: { awardedMarks: 3, availableMarks: 4 },
        parts: [{ partId: "a", lostMarkReasonCodes: ["M", "Q"] }]
      },
      {
        id: "lost-a3", occurredAt: 300, questionVersion: 1,
        target: { kind: "exam-question", id: "lost-reason-q" },
        outcome: { awardedMarks: 4, availableMarks: 4 },
        lostMarkReasonCodes: ["C"]
      }
    ]
  });
  const rows = diagnostic.questions[0].lostMarkReasonDiagnostics;
  assert.deepEqual(diagnostic.lostMarkReasonDiagnostics, [
    { code: "M", label: "Calculation, units or conversions", occurrences: 2, attemptCount: 2 },
    { code: "C", label: "Misunderstood concept", occurrences: 1, attemptCount: 1 },
    { code: "K", label: "Knowledge gap", occurrences: 1, attemptCount: 1 },
    { code: "Q", label: "Misread the question", occurrences: 1, attemptCount: 1 }
  ]);
  assert.deepEqual(rows, [
    { code: "M", label: "Calculation, units or conversions", occurrences: 2, attemptCount: 2 },
    { code: "K", label: "Knowledge gap", occurrences: 1, attemptCount: 1 },
    { code: "Q", label: "Misread the question", occurrences: 1, attemptCount: 1 },
    { code: "C", label: "Misunderstood concept", occurrences: 1, attemptCount: 1 }
  ]);
});

console.log("\nExam question Tracker analytics tests: " + passed + " passed, " + failed + " failed.");
return { passed, failed };
}
