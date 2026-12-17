import assert from "node:assert/strict";
import {
  createExamQuestionMarkingRevisionEvidence,
  EXAM_QUESTION_MARKING_REVISION_MODEL
} from "../src/tools/examQuestionEvidence.js";

export function run() {
  let passed = 0;
  let failed = 0;
  function check(name, fn) {
    try {
      fn();
      passed += 1;
      console.log("[PASS] " + name);
    } catch (error) {
      failed += 1;
      console.error("[FAIL] " + name + ": " + error.message);
    }
  }

  check("marking revisions preserve original-attempt linkage, version and source provenance", () => {
    const revision = createExamQuestionMarkingRevisionEvidence({
      revisionId: "revision-1",
      occurredAt: 2000,
      questionId: "question-1",
      correctsAttemptId: "attempt-1",
      questionVersion: 3,
      revisionNumber: 1,
      awardedMarks: 4,
      availableMarks: 5,
      markingStatus: "teacher-marked",
      markingSource: "official-mark-scheme",
      correctionReason: "Official scheme awards the method mark."
    });
    assert.equal(revision.modelVersion, EXAM_QUESTION_MARKING_REVISION_MODEL);
    assert.equal(revision.target.id, "question-1");
    assert.equal(revision.correctsAttemptId, "attempt-1");
    assert.equal(revision.questionVersion, 3);
    assert.equal(revision.revisionNumber, 1);
    assert.equal(revision.supersedesRevisionId, null);
    assert.equal(revision.outcome.scoreRatio, 0.8);
    assert.equal(revision.outcome.markingSource, "official-mark-scheme");
    assert.equal(revision.correctionReason, "Official scheme awards the method mark.");
  });

  check("later marking revisions explicitly supersede the previous revision", () => {
    const revision = createExamQuestionMarkingRevisionEvidence({
      revisionId: "revision-2",
      occurredAt: 3000,
      questionId: "question-1",
      correctsAttemptId: "attempt-1",
      questionVersion: 3,
      revisionNumber: 2,
      supersedesRevisionId: "revision-1",
      awardedMarks: 5,
      availableMarks: 5,
      markingStatus: "externally-confirmed",
      markingSource: "official-mark-scheme",
      correctionReason: "Second review confirms full credit."
    });
    assert.equal(revision.revisionNumber, 2);
    assert.equal(revision.supersedesRevisionId, "revision-1");
    assert.equal(revision.outcome.scoreRatio, 1);
  });

  check("marking revisions reject missing identity, unknown source, unmarked status and empty reasons", () => {
    const base = {
      revisionId: "revision-invalid",
      questionId: "question-1",
      correctsAttemptId: "attempt-1",
      revisionNumber: 1,
      awardedMarks: 1,
      availableMarks: 2,
      markingStatus: "teacher-marked",
      markingSource: "teacher",
      correctionReason: "Reason"
    };
    assert.throws(() => createExamQuestionMarkingRevisionEvidence({ ...base, revisionId: "" }), /required/);
    assert.throws(() => createExamQuestionMarkingRevisionEvidence({ ...base, markingStatus: "unmarked" }), /marked markingStatus/);
    assert.throws(() => createExamQuestionMarkingRevisionEvidence({ ...base, markingSource: "unknown" }), /known markingSource/);
    assert.throws(() => createExamQuestionMarkingRevisionEvidence({ ...base, correctionReason: " " }), /correction reason/);
  });

  check("marking revisions reject invalid sequence numbers and impossible marks", () => {
    const base = {
      revisionId: "revision-invalid-number",
      questionId: "question-1",
      correctsAttemptId: "attempt-1",
      awardedMarks: 2,
      availableMarks: 1,
      markingStatus: "teacher-marked",
      markingSource: "teacher",
      correctionReason: "Correcting a marking error."
    };
    assert.throws(() => createExamQuestionMarkingRevisionEvidence({ ...base, revisionNumber: 0 }), /positive safe integer/);
    assert.throws(() => createExamQuestionMarkingRevisionEvidence({ ...base, revisionNumber: 1 }), /cannot exceed/);
    assert.throws(() => createExamQuestionMarkingRevisionEvidence({
      ...base, awardedMarks: 0, availableMarks: 0, revisionNumber: 1
    }), /positive available marks/);
  });

  return { passed, failed };
}
