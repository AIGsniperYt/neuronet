import assert from "node:assert/strict";
import { createExamQuestionRecord } from "../src/tools/examQuestionModel.js";
import { createExamQuestionAttemptEvidence } from "../src/tools/examQuestionEvidence.js";
import { buildExamQuestionCandidates } from "../src/tools/examQuestionSelectionPolicy.js";
import { buildMicroSessionPlan } from "../src/tools/microSessionPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

function question(id, overrides = {}) {
  return createExamQuestionRecord({
    id,
    prompt: "Explain a biological process.",
    markScheme: "A suitable explanation.",
    totalMarks: 3,
    parts: [
      { id: "a", prompt: "State a fact.", marks: 1, topicIds: ["membranes"], skillIds: ["recall"] },
      { id: "b", prompt: "Explain the process.", marks: 2, topicIds: ["transport"], skillIds: ["explanation"] }
    ],
    context: {
      subjectId: "biology",
      qualification: "A-level",
      examBoard: "AQA",
      specificationRefs: ["3.1.4"],
      topicIds: ["membranes"],
      skillIds: ["recall", "explanation"],
      paperId: "bio-paper-1"
    },
    ...overrides
  }, { now: 1000 });
}

function attempt({
  id = "attempt-1",
  questionId,
  questionVersion = 1,
  occurredAt = 2000,
  awardedMarks = 1,
  availableMarks = 3,
  confidence = 0.5,
  parts = []
} = {}) {
  const isMarked = awardedMarks != null && availableMarks != null;
  return createExamQuestionAttemptEvidence({
    attemptId: id,
    occurredAt,
    sessionId: "session-1",
    questionId,
    questionVersion,
    mode: "topic-practice",
    exposure: "unknown",
    answeringTimeMs: 180000,
    markingDwellMs: 30000,
    confidence,
    awardedMarks,
    availableMarks,
    parts,
    markingStatus: isMarked ? "self-marked" : "unmarked",
    markingSource: isMarked ? "learner" : "unknown",
    context: {
      subjectId: "biology",
      examBoard: "AQA",
      topicIds: ["membranes"],
      skillIds: ["recall", "explanation"]
    }
  });
}

export async function run() {
  check("a finite scope is required unless a whole-bank request is explicit", () => {
    assert.throws(() => buildExamQuestionCandidates({ questions: [question("q1")] }), /finite taught-content scope/);
    assert.equal(buildExamQuestionCandidates({
      questions: [question("q1")],
      scope: { allowUnscoped: true }
    }).length, 1);
    assert.throws(() => buildExamQuestionCandidates({
      questions: [question("q1")],
      scope: null
    }), /scope must be an object/);
  });

  check("unattempted questions are surfaced within scope without claiming they are unseen", () => {
    const result = buildExamQuestionCandidates({
      questions: [
        question("q1"),
        question("q2", { context: { subjectId: "chemistry", topicIds: ["bonding"] } }),
        question("q3", { status: "archived" })
      ],
      scope: { subjectId: "biology", topicIds: ["membranes"] },
      now: 5000
    });
    assert.deepEqual(result.map((candidate) => candidate.questionId), ["q1"]);
    assert.equal(result[0].coverageState, "never-attempted");
    assert.equal(result[0].exposureState, "unknown");
    assert.equal(result[0].priorityScore, 45);
    assert.match(result[0].selectionReason, /Not yet attempted/);
  });

  check("scope can be narrowed by paper, specification and linked part topics", () => {
    const byPaper = buildExamQuestionCandidates({
      questions: [question("q1"), question("q2", { context: { ...question("temp").context, paperId: "bio-paper-2" } })],
      scope: { subjectId: "biology", paperId: "bio-paper-1", specificationRefs: ["3.1.4"], topicIds: ["transport"] }
    });
    assert.deepEqual(byPaper.map((candidate) => candidate.questionId), ["q1"]);
  });

  check("planner-provided due dates affect priority but future dates are not due", () => {
    const result = buildExamQuestionCandidates({
      questions: [question("due-now"), question("later")],
      attempts: [
        attempt({ id: "due-attempt", questionId: "due-now", awardedMarks: 3, availableMarks: 3, confidence: 0.9 }),
        attempt({ id: "later-attempt", questionId: "later", awardedMarks: 3, availableMarks: 3, confidence: 0.9 })
      ],
      scope: { subjectId: "biology" },
      now: Date.parse("2026-12-14T12:00:00Z"),
      dueAtByQuestion: {
        "due-now": "2026-12-14T11:00:00Z",
        later: "2026-12-20T11:00:00Z"
      },
      mode: "due"
    });
    assert.deepEqual(result.map((candidate) => candidate.questionId), ["due-now"]);
    assert.equal(result[0].dueAt, Date.parse("2026-12-14T11:00:00Z"));
    assert.deepEqual(result[0].reasons.map((reason) => reason.code), ["explicitly-due"]);
  });

  check("recent marks, confidence and part-level skill gaps create inspectable weakness signals", () => {
    const weak = question("weak");
    const strong = question("strong");
    const results = buildExamQuestionCandidates({
      questions: [weak, strong],
      attempts: [
        attempt({
          id: "weak-attempt",
          questionId: "weak",
          awardedMarks: 1,
          availableMarks: 3,
          confidence: 0.3,
          parts: [
            { partId: "b", awardedMarks: 0, availableMarks: 2, skillIds: ["explanation"], lostMarkReasons: ["missing-link"] }
          ]
        }),
        attempt({
          id: "strong-attempt",
          questionId: "strong",
          awardedMarks: 3,
          availableMarks: 3,
          confidence: 0.95,
          parts: [
            { partId: "b", awardedMarks: 2, availableMarks: 2, skillIds: ["explanation"] }
          ]
        })
      ],
      scope: { subjectId: "biology", topicIds: ["membranes"] },
      mode: "weakness"
    });
    assert.deepEqual(results.map((candidate) => candidate.questionId), ["weak"]);
    assert.equal(results[0].recentScoreRatio, 1 / 3);
    assert.equal(results[0].recentConfidence, 0.3);
    assert.equal(results[0].decisionInputs.model, "exam-question-selection");
    assert.equal(results[0].decisionInputs.recentScoreRatio, 1 / 3);
    assert.equal(results[0].decisionInputs.recentConfidence, 0.3);
    assert.equal(results[0].decisionInputs.evidenceReferences[0].id, "weak-attempt");
    assert.equal(results[0].decisionInputs.evidenceReferences[0].parts[0].skillIds[0], "explanation");
    assert.equal(results[0].decisionInputs.scope.subjectId, "biology");
    assert.equal(results[0].decisionInputs.score, results[0].priorityScore);
    assert.ok(results[0].decisionInputs.factors.some((factor) => factor.code === "recent-mark-loss"));
    assert.ok(Math.abs(results[0].decisionInputs.factors.reduce((sum, factor) => sum + factor.contribution, 0) -
      results[0].priorityScore) < 1e-10);
    assert.ok(results[0].weakSkillIds.includes("explanation"));
    assert.ok(results[0].reasons.some((reason) => reason.code === "recent-mark-loss"));
    assert.ok(results[0].reasons.some((reason) => reason.code === "low-confidence"));
    assert.ok(results[0].reasons.some((reason) => reason.code === "skill-gap"));
  });

  check("question candidates carry exact mapped repair IDs and stop carrying them after source-confirmed completion", () => {
    const mappedQuestion = question("mapped-repair", {
      totalMarks: 10,
      parts: [
        { id: "part-a", prompt: "Explain a process.", marks: 2, objectiveIds: ["O7"] },
        { id: "part-b", prompt: "Apply the process.", marks: 8 }
      ]
    });
    const failed = attempt({
      id: "mapped-failure",
      questionId: mappedQuestion.id,
      awardedMarks: 8,
      availableMarks: 10,
      parts: [
        { partId: "part-a", awardedMarks: 0, availableMarks: 2, objectiveIds: ["O7"] },
        { partId: "part-b", awardedMarks: 8, availableMarks: 8 }
      ]
    });
    const open = buildExamQuestionCandidates({
      questions: [mappedQuestion],
      attempts: [failed],
      scope: { subjectId: "biology" },
      mode: "mixed"
    })[0];
    assert.equal(open.recentScoreRatio, 0.8);
    const actionId = "repair:exam-question:mapped-failure:O7";
    assert.deepEqual(open.objectiveIds, ["O7"]);
    assert.deepEqual(open.actionIds, [actionId]);
    const unmarkedCompletion = attempt({
      id: "unmarked-retest",
      questionId: mappedQuestion.id,
      occurredAt: 2500,
      awardedMarks: null,
      availableMarks: null,
      confidence: null,
      parts: [{ partId: "part-a", awardedMarks: null, availableMarks: null, objectiveIds: ["O7"] }]
    });
    unmarkedCompletion.completedActionIds = [actionId];
    const stillOpen = buildExamQuestionCandidates({
      questions: [mappedQuestion],
      attempts: [failed, unmarkedCompletion],
      scope: { subjectId: "biology" },
      mode: "mixed"
    })[0];
    assert.deepEqual(stillOpen.actionIds, [actionId]);
    const retested = attempt({
      id: "mapped-retest",
      questionId: mappedQuestion.id,
      occurredAt: 3000,
      awardedMarks: 10,
      availableMarks: 10,
      confidence: 0.95,
      parts: [
        { partId: "part-a", awardedMarks: 2, availableMarks: 2, objectiveIds: ["O7"] },
        { partId: "part-b", awardedMarks: 8, availableMarks: 8 }
      ]
    });
    retested.completedActionIds = [actionId];
    const closed = buildExamQuestionCandidates({
      questions: [mappedQuestion],
      attempts: [failed, retested],
      scope: { subjectId: "biology" },
      mode: "mixed"
    });
    assert.deepEqual(closed, []);
  });

  check("unmarked attempts do not masquerade as zero-mark failures", () => {
    const result = buildExamQuestionCandidates({
      questions: [question("unmarked")],
      attempts: [attempt({
        id: "unmarked-attempt",
        questionId: "unmarked",
        awardedMarks: null,
        availableMarks: null,
        confidence: null,
        parts: [{ partId: "b", awardedMarks: null, availableMarks: null, skillIds: ["explanation"] }]
      })],
      scope: { subjectId: "biology" },
      mode: "weakness"
    });
    assert.deepEqual(result, []);
  });

  check("a new content version returns to coverage without misclassifying previous exposure", () => {
    const edited = question("edited", { contentVersion: 2 });
    const result = buildExamQuestionCandidates({
      questions: [edited],
      attempts: [attempt({
        id: "old-version-attempt",
        questionId: "edited",
        questionVersion: 1,
        awardedMarks: 0,
        availableMarks: 3,
        occurredAt: 3000
      })],
      scope: { subjectId: "biology" },
      mode: "coverage"
    });
    assert.equal(result.length, 1);
    assert.equal(result[0].coverageState, "new-content-version");
    assert.equal(result[0].exposureState, "previously-seen");
    assert.equal(result[0].currentVersionAttemptCount, 0);
    assert.equal(result[0].decisionInputs.attemptHistoryReferences[0].id, "old-version-attempt");
    assert.equal(result[0].decisionInputs.attemptHistoryReferences[0].questionVersion, 1);
    assert.ok(result[0].reasons.some((reason) => reason.code === "new-content-version"));
  });

  check("learner-selected questions are retained and caller duration estimates are passed through", () => {
    const result = buildExamQuestionCandidates({
      questions: [question("selected"), question("other")],
      scope: { subjectId: "biology" },
      mode: "selected",
      preferredQuestionIds: ["selected"],
      durationEstimateByQuestionId: { selected: 275000 }
    });
    assert.equal(result.length, 1);
    assert.equal(result[0].questionId, "selected");
    assert.equal(result[0].estimatedDurationMs, 275000);
    assert.ok(result[0].reasons.some((reason) => reason.code === "user-selected"));
  });

  check("weights and thresholds are tunable and candidates sort deterministically", () => {
    const results = buildExamQuestionCandidates({
      questions: [question("z"), question("a")],
      scope: { subjectId: "biology" },
      weights: { coverage: 12 },
      thresholds: { weaknessScoreRatio: 0.8 }
    });
    assert.deepEqual(results.map((candidate) => candidate.questionId), ["a", "z"]);
    assert.equal(results[0].priorityScore, 12);
    assert.throws(() => buildExamQuestionCandidates({
      questions: [],
      scope: { subjectId: "biology" },
      weights: { coverage: -1 }
    }), /finite non-negative number/);
    assert.throws(() => buildExamQuestionCandidates({
      questions: [],
      scope: { subjectId: "biology" },
      thresholds: { lowConfidence: 1.1 }
    }), /between 0 and 1/);
    assert.throws(() => buildExamQuestionCandidates({
      questions: [],
      scope: { subjectId: "biology" },
      recentAttemptLimit: 0
    }), /between 1 and 50/);
  });

  check("exam-question candidates compose with flashcards in the mixed micro-session allocator", () => {
    const exam = buildExamQuestionCandidates({
      questions: [question("exam-q1")],
      scope: { subjectId: "biology" },
      now: 5000,
      dueAtByQuestion: { "exam-q1": 4000 },
      durationEstimateByQuestionId: { "exam-q1": 4 * 60 * 1000 }
    });
    const plan = buildMicroSessionPlan({
      dailyStudyBudgetMs: 10 * 60 * 1000,
      sessionTargetMs: 10 * 60 * 1000,
      candidates: [
        ...exam,
        {
          id: "card:biology-cell-membrane",
          kind: "flashcard",
          estimatedDurationMs: 4 * 60 * 1000,
          priorityScore: 50,
          selectionReason: "Due compact retrieval."
        }
      ]
    });
    assert.equal(plan.scheduledItemCount, 2);
    const scheduled = plan.sessions.flatMap((session) => session.items);
    assert.deepEqual(scheduled.map((item) => item.kind).sort(), ["exam-question", "flashcard"]);
    assert.ok(scheduled.some((item) => item.id === "exam-question:exam-q1"));
    assert.ok(scheduled.some((item) => item.id === "card:biology-cell-membrane"));
  });

  check("explicit action/objective identity survives the micro-session allocation boundary", () => {
    const plan = buildMicroSessionPlan({
      dailyStudyBudgetMs: 120000,
      sessionTargetMs: 120000,
      candidates: [{
        id: "exam-question:mapped-question",
        kind: "exam-question",
        activity: "exam-question",
        estimatedDurationMs: 60000,
        priorityScore: 1,
        objectiveIds: ["O7"],
        actionIds: ["repair:exam-question:attempt-7:O7"]
      }]
    });
    const item = plan.sessions[0].items[0];
    assert.deepEqual(item.objectiveIds, ["O7"]);
    assert.deepEqual(item.actionIds, ["repair:exam-question:attempt-7:O7"]);
  });

  check("duplicate question IDs are rejected instead of double-counted", () => {
    assert.throws(() => buildExamQuestionCandidates({
      questions: [question("same"), question("same")],
      scope: { subjectId: "biology" }
    }), /Duplicate exam-question ID/);
  });

  console.log("\nExam-question selection policy tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
