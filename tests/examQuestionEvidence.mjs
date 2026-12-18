import assert from "node:assert/strict";
import {
  createExamQuestionAttemptEvidence,
  examQuestionEvidenceEqual
} from "../src/tools/examQuestionEvidence.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  const valid = {
    attemptId: "attempt-1",
    occurredAt: 2000,
    sessionId: "session-1",
    questionId: "bio-q4",
    mode: "cold-first-attempt",
    exposure: "unseen",
    answeringTimeMs: 420000,
    markingDwellMs: 38000,
    plannedDurationMs: 600000,
    confidence: 0.6,
    awardedMarks: 7,
    availableMarks: 10,
    criterionOutcomes: [
      { criterionId: "criterion-a", status: "achieved" },
      { criterionId: "criterion-b", status: "partial", awardedMarks: 1, availableMarks: 2, reason: "One step missing." }
    ],
    parts: [
      { partId: "a", awardedMarks: 3, availableMarks: 4, skillIds: ["recall"] },
      { partId: "b", awardedMarks: 4, availableMarks: 6, lostMarkReasons: ["application"], lostMarkReasonCodes: ["K", "M", "K", "invalid"], lostMarkReasonNote: "Forgot to convert units." }
    ],
    markingStatus: "self-marked",
    markingSource: "learner",
    context: {
      subjectId: "biology",
      qualification: "A-Level",
      examBoard: "AQA",
      specificationRefs: ["3.2.1", "3.2.2"],
      topicIds: ["cell-membranes"],
      skillIds: ["application"],
      paperId: "paper-2026-1",
      questionNumber: "4"
    },
    provenance: { questionSource: "uploaded-paper", markSchemeSource: "uploaded-mark-scheme" }
  };

  check("exam question attempt keeps marks, parts and temporal signals distinct", () => {
    const event = createExamQuestionAttemptEvidence(valid);
    assert.deepEqual(event.target, { kind: "exam-question", id: "bio-q4" });
    assert.equal(event.questionVersion, 1);
    assert.equal(event.outcome.awardedMarks, 7);
    assert.equal(event.outcome.availableMarks, 10);
    assert.equal(event.outcome.scoreRatio, 0.7);
    assert.equal(event.timing.answeringTimeMs, 420000);
    assert.equal(event.timing.markingDwellMs, 38000);
    assert.equal(event.timing.plannedDurationMs, 600000);
    assert.equal(event.parts.length, 2);
    assert.equal(event.criterionOutcomes.length, 2);
    assert.equal(event.criterionOutcomes[1].awardedMarks, 1);
    assert.equal(event.criterionOutcomes[1].reason, "One step missing.");
    assert.equal(event.context.specificationRefs.length, 2);
    assert.equal(event.outcome.confidence, 0.6);
    assert.equal(event.outcome.markingSource, "learner");
  });

  check("lost-mark diagnosis stores validated preset codes separately from explanatory notes", () => {
    const event = createExamQuestionAttemptEvidence(valid);
    assert.deepEqual(event.parts[1].lostMarkReasonCodes, ["K", "M"]);
    assert.equal(event.parts[1].lostMarkReasonNote, "Forgot to convert units.");
    assert.deepEqual(event.parts[1].lostMarkReasons, ["application"]);
  });

  check("whole-question lost-mark codes are validated and remain separate from part-level diagnosis", () => {
    const event = createExamQuestionAttemptEvidence({
      attemptId: "whole-reason", sessionId: "session-whole", questionId: "whole-question",
      lostMarkReasonCodes: ["Q", "T", "Q"],
      lostMarkReasonNote: "I missed the command word.",
      markingStatus: "unmarked"
    });
    assert.deepEqual(event.lostMarkReasonCodes, ["Q", "T"]);
    assert.equal(event.lostMarkReasonNote, "I missed the command word.");
    assert.deepEqual(event.parts, []);
    assert.throws(() => createExamQuestionAttemptEvidence({
      attemptId: "whole-reason-invalid", sessionId: "session-whole", questionId: "whole-question",
      lostMarkReasonCodes: ["Z"]
    }), /unsupported reason code/);
    assert.throws(() => createExamQuestionAttemptEvidence({
      attemptId: "part-reason-invalid", sessionId: "session-whole", questionId: "whole-question",
      parts: [{ partId: "a", lostMarkReasonCodes: ["Z"] }]
    }), /unsupported reason code/);
  });

  check("unknown prior exposure and unmarked attempts remain representable", () => {
    const event = createExamQuestionAttemptEvidence({
      attemptId: "attempt-2", sessionId: "session-1", questionId: "q2",
      exposure: "unknown", answeringTimeMs: null, markingStatus: "unmarked"
    });
    assert.equal(event.outcome.awardedMarks, null);
    assert.equal(event.outcome.scoreRatio, null);
    assert.equal(event.outcome.confidence, null);
    assert.equal(event.timing.answeringTimeMs, null);
  });

  check("confidence can be recorded independently of marks", () => {
    const event = createExamQuestionAttemptEvidence({
      attemptId: "attempt-2b", sessionId: "session-1", questionId: "q2",
      exposure: "unknown", markingStatus: "unmarked", confidence: 0.8
    });
    assert.equal(event.outcome.awardedMarks, null);
    assert.equal(event.outcome.availableMarks, null);
    assert.equal(event.outcome.scoreRatio, null);
    assert.equal(event.outcome.confidence, 0.8);
  });

  check("criterion outcomes preserve unknown status and reject invalid or duplicate evidence", () => {
    const unknown = createExamQuestionAttemptEvidence({
      attemptId: "criterion-unknown", sessionId: "session-criterion", questionId: "q-criterion",
      criterionOutcomes: [{ criterionId: "c1", status: "uncertain" }]
    });
    assert.equal(unknown.criterionOutcomes[0].awardedMarks, null);
    assert.throws(() => createExamQuestionAttemptEvidence({
      attemptId: "criterion-bad", sessionId: "session-criterion", questionId: "q-criterion",
      criterionOutcomes: [{ criterionId: "c1", status: "partial" }]
    }), /Partial criterion outcomes require/);
    assert.throws(() => createExamQuestionAttemptEvidence({
      attemptId: "criterion-duplicate", sessionId: "session-criterion", questionId: "q-criterion",
      criterionOutcomes: [
        { criterionId: "c1", status: "achieved" },
        { criterionId: "c1", status: "missed" }
      ]
    }), /Criterion outcome IDs must be unique/);
  });

  check("evidence is deterministic and comparable", () => {
    const first = createExamQuestionAttemptEvidence(valid);
    const second = createExamQuestionAttemptEvidence(valid);
    assert.equal(examQuestionEvidenceEqual(first, second), true);
    assert.equal(examQuestionEvidenceEqual(first, { ...second, occurredAt: 2001 }), false);
  });

  check("cold attempt requires unseen exposure", () => {
    assert.throws(() => createExamQuestionAttemptEvidence({
      ...valid, exposure: "previously-seen"
    }), /requires exposure/);
  });

  check("attempts preserve the exact positive question content version", () => {
    const event = createExamQuestionAttemptEvidence({
      ...valid, questionVersion: 4
    });
    assert.equal(event.questionVersion, 4);
    assert.throws(() => createExamQuestionAttemptEvidence({
      ...valid, questionVersion: 0
    }), /positive safe integer/);
  });

  check("awarded marks cannot exceed the maximum", () => {
    assert.throws(() => createExamQuestionAttemptEvidence({
      ...valid, awardedMarks: 11
    }), /cannot exceed/);
  });

  check("marked outcome requires a marking status and maximum", () => {
    assert.throws(() => createExamQuestionAttemptEvidence({
      ...valid, markingStatus: "unmarked"
    }), /non-unmarked/);
    assert.throws(() => createExamQuestionAttemptEvidence({
      ...valid, availableMarks: null
    }), /available is required/);
  });

  check("part identifiers must be unique", () => {
    assert.throws(() => createExamQuestionAttemptEvidence({
      ...valid, parts: [
        { partId: "a", awardedMarks: 1, availableMarks: 2 },
        { partId: "a", awardedMarks: 1, availableMarks: 2 }
      ]
    }), /unique/);
  });

  check("written responses and review notes are preserved with bounded lengths", () => {
    const event = createExamQuestionAttemptEvidence({
      ...valid,
      responseText: "The cell uses ATP to move substances against a concentration gradient.",
      reviewNotes: "I need to explain the hydrolysis link more clearly."
    });
    assert.match(event.responseText, /concentration gradient/);
    assert.match(event.reviewNotes, /hydrolysis/);
    assert.equal(createExamQuestionAttemptEvidence(valid).responseText, "");
    assert.throws(() => createExamQuestionAttemptEvidence({
      ...valid, responseText: "x".repeat(16001)
    }), /cannot exceed 16000/);
  });

  check("attempt evidence stays below the remote single-record sync limit", () => {
    assert.throws(() => createExamQuestionAttemptEvidence({
      ...valid,
      context: { topicIds: ["x".repeat(330 * 1024)] }
    }), /too large to sync safely/);
  });

  check("planned duration is optional, distinct and validated", () => {
    const event = createExamQuestionAttemptEvidence({
      ...valid, plannedDurationMs: 900000
    });
    assert.equal(event.timing.plannedDurationMs, 900000);
    assert.equal(createExamQuestionAttemptEvidence({
      ...valid, plannedDurationMs: null
    }).timing.plannedDurationMs, null);
    assert.throws(() => createExamQuestionAttemptEvidence({
      ...valid, plannedDurationMs: -1
    }), /plannedDurationMs.*non-negative/);
  });

  check("confidence and durations are validated", () => {
    assert.throws(() => createExamQuestionAttemptEvidence({ ...valid, confidence: 1.2 }), /between 0 and 1/);
    assert.throws(() => createExamQuestionAttemptEvidence({ ...valid, answeringTimeMs: -1 }), /non-negative/);
  });

  console.log("\nExam-question evidence tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
