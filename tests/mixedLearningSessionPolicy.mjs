import assert from "node:assert/strict";
import {
  buildMixedLearningSessionPlan,
  harmonizeMixedActivityPriorities
} from "../src/tools/mixedLearningSessionPolicy.js";
import {
  createLearningTargetRecord,
  createPracticeTargetLink
} from "../src/tools/learningTargetModel.js";
import { createAssessmentRecord } from "../src/tools/assessmentModel.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  const minute = 60 * 1000;
  const availability = 30 * minute;
  const history = [20, 24, 22, 26].map((value) => value * minute);

  check("Memory and scoped exam questions enter one explainable session plan", () => {
    const memoryCandidates = [
      {
        id: "card-1",
        kind: "flashcard",
        estimatedDurationMs: 3 * minute,
        priorityScore: 40,
        selectionReason: "Due Memory retrieval."
      }
    ];
    const questions = [{
      id: "bio-q1",
      prompt: "Explain active transport.",
      contentVersion: 1,
      totalMarks: 4,
      context: {
        subjectId: "biology",
        topicIds: ["membranes"],
        specificationRefs: ["3.1.4"],
        skillIds: ["explanation"]
      },
      status: "active"
    }];
    const before = JSON.stringify({ memoryCandidates, questions });
    const result = buildMixedLearningSessionPlan({
      memoryCandidates,
      questions,
      examScope: { subjectId: "biology", topicIds: ["membranes"] },
      durationEstimateByQuestionId: { "bio-q1": 4 * minute },
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 5 * minute,
      maxContinuousStudyMs: 5 * minute,
      recoveryBreakMs: 5 * minute,
      now: 5000
    });
    const after = JSON.stringify({ memoryCandidates, questions });
    assert.equal(before, after, "planning must not mutate its source records");
    assert.equal(result.candidateCounts.memory, 1);
    assert.equal(result.candidateCounts.examQuestions, 1);
    assert.equal(result.scheduledByActivity.memory, 1);
    assert.equal(result.scheduledByActivity["exam-question"], 1);
    assert.equal(result.estimatedStudyMs, 7 * minute);
    const ids = result.sessions.flatMap((session) => session.items.map((item) => item.id));
    assert.ok(ids.includes("memory:card-1"));
    assert.ok(ids.includes("exam-question:bio-q1"));
    assert.ok(result.sessions.every((session) => session.items.every((item) => item.selectionReason)));
  });

  check("mixed Scheduler planning applies calibrated retention risk and keeps SRS dates unchanged", () => {
    const day = 86400000;
    const now = 12 * day + 1000;
    const targetId = "retention-due-card";
    const evidence = [
      ["a", "easy", 1000],
      ["b", "easy", day + 1000],
      ["c", "didnt_know", 3 * day + 1000],
      ["d", "easy", 10 * day + 1000],
      ["e", "easy", 11 * day + 1000]
    ].map(([suffix, grade, occurredAt]) => ({
      id: targetId + "-" + suffix,
      occurredAt,
      sessionId: "retention-session-" + suffix,
      target: { kind: "card", id: targetId },
      action: { type: "retrieval" },
      outcome: { grade },
      context: { subjectId: "biology", studyMode: "retrieval" }
    }));
    const originalNextReview = now - 1;
    const result = buildMixedLearningSessionPlan({
      memoryCards: [{
        id: targetId,
        subjectId: "biology",
        meta: { nextReview: originalNextReview, U: 0.2, S: 5, D: 2, reviewCount: 5 }
      }],
      memoryEvidence: evidence,
      memoryRetentionCalibrationStates: new Map([[
        "card:" + targetId, { intervalMultiplier: 0.5, effectiveObservationCount: 4 }
      ]]),
      memoryRetentionRiskWeight: 15,
      selfReportedAvailableMs: 10 * minute,
      sessionTargetMs: 5 * minute,
      now
    });
    const item = result.sessions.flatMap((session) => session.items)
      .find((candidate) => candidate.sourceId === targetId);
    assert.equal(result.memorySelection.retentionForecastCandidates, 1);
    assert.equal(result.memorySelection.retentionAdjustedCandidates, 1);
    assert.equal(result.priorityResolution.memoryRetentionRiskWeight, 15);
    assert.equal(item.decisionInputs.retentionForecast.available, true);
    assert.equal(item.decisionInputs.retentionForecast.intervalMultiplier, 0.5);
    assert.equal(item.decisionInputs.retentionForecast.doesNotModifyLiveMemorySrs, true);
    assert.equal(result.sessions[0].items[0].decisionInputs.memoryStateSnapshot.nextReview, originalNextReview);
  });

  check("mixed planning can derive due Memory candidates from existing records without changing SRS", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCards: [
        {
          id: "due-card",
          priority: 4,
          meta: { nextReview: 0, U: 0.7, reviewCount: 2 }
        }
      ],
      memoryAnalyses: [
        {
          id: "due-analysis",
          meta: { nextReview: 0, U: 0.8, reviewCount: 1 }
        }
      ],
      memoryEtaHistory: [{ actualMs: 60000, graded: 6 }],
      selfReportedAvailableMs: 10 * minute,
      sessionTargetMs: 5 * minute,
      now: 5000
    });
    assert.equal(result.memorySelection.dueCards, 1);
    assert.equal(result.memorySelection.dueAnalyses, 1);
    assert.equal(result.memorySelection.unestimatedAnalyses, 1);
    assert.equal(result.candidateCounts.memory, 2);
    assert.equal(result.scheduledByActivity.memory, 1);
    assert.equal(result.unestimated[0].id, "memory:due-analysis");
    const scheduled = result.sessions.flatMap((session) => session.items);
    assert.equal(scheduled[0].id, "memory:due-card");
  });

  check("cross-activity ranking normalises incompatible native score scales and gives exam practice a visible provisional preference", () => {
    const ranked = harmonizeMixedActivityPriorities([
      { id: "memory:high-native", activity: "memory", priorityScore: 999, selectionReason: "High Memory priority." },
      { id: "exam-question:lower-native", activity: "exam-question", priorityScore: 1, selectionReason: "Exam coverage." }
    ]);
    const memory = ranked.find((item) => item.activity === "memory");
    const exam = ranked.find((item) => item.activity === "exam-question");
    assert.equal(memory.relativePriority, 0.5);
    assert.equal(exam.relativePriority, 0.5);
    assert.equal(memory.priorityScore, 0.5);
    assert.equal(exam.priorityScore, 0.58);
    assert.equal(memory.nativePriorityScore, 999);
    assert.equal(exam.nativePriorityScore, 1);
    assert.match(exam.selectionReason, /Exam-practice strategic preference/);
    assert.throws(() => harmonizeMixedActivityPriorities([], { examFocusBonus: 0.5 }), /between 0 and 0.25/);
  });

  check("Memory candidates keep the caller's ordering rationale and priority", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [{
        id: "weak-card",
        kind: "flashcard",
        estimatedDurationMs: minute,
        priorityScore: 99,
        selectionReason: "High-importance and weak recall."
      }],
      selfReportedAvailableMs: 5 * minute,
      sessionTargetMs: 5 * minute
    });
    const item = result.sessions[0].items[0];
    assert.equal(item.id, "memory:weak-card");
    assert.equal(item.nativePriorityScore, 99);
    assert.equal(item.priorityScore, 0.5);
    assert.match(item.selectionReason, /High-importance and weak recall/);
    assert.match(item.selectionReason, /Cross-activity rank/);
  });

  check("unestimated items stay visible rather than silently disappearing", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [{
        id: "unknown-card",
        kind: "flashcard",
        estimatedDurationMs: null,
        priorityScore: 80,
        selectionReason: "Due but duration not calibrated."
      }],
      questions: [{
        id: "bio-q2",
        prompt: "Discuss membranes.",
        contentVersion: 1,
        context: { subjectId: "biology", topicIds: ["membranes"] }
      }],
      examScope: { subjectId: "biology", topicIds: ["membranes"] },
      selfReportedAvailableMs: 20 * minute,
      sessionTargetMs: 10 * minute
    });
    assert.equal(result.candidateCounts.unestimated, 2);
    assert.deepEqual(result.unestimated.map((item) => item.id).sort(), [
      "exam-question:bio-q2",
      "memory:unknown-card"
    ]);
    assert.equal(result.candidateCounts.scheduled, 0);
    assert.equal(result.sessions.length, 0);
  });

  check("question scope remains finite when exam questions are included", () => {
    assert.throws(() => buildMixedLearningSessionPlan({
      memoryCandidates: [],
      questions: [{
        id: "q1", prompt: "Question", contentVersion: 1, context: {}
      }],
      examScope: {},
      selfReportedAvailableMs: 5 * minute,
      sessionTargetMs: minute
    }), /finite taught-content scope/);
  });

  check("a Memory-only plan does not require a redundant exam scope", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [{
        id: "analysis-1",
        kind: "analysis",
        estimatedDurationMs: 2 * minute,
        priorityScore: 5
      }],
      selfReportedAvailableMs: 5 * minute,
      sessionTargetMs: 5 * minute
    });
    assert.equal(result.candidateCounts.examQuestions, 0);
    assert.equal(result.scheduledByActivity.memory, 1);
  });

  check("daily availability remains a hard cap while volatile history tempers its uplift", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [
        { id: "card-a", estimatedDurationMs: 6 * minute, priorityScore: 5 },
        { id: "card-b", estimatedDurationMs: 6 * minute, priorityScore: 4 }
      ],
      selfReportedAvailableMs: 10 * minute,
      historicalDailySamples: [5, 6, 7, 8].map((value) => value * minute),
      stretchRatio: 0.2,
      sessionTargetMs: 6 * minute
    });
    assert.equal(result.dailyStudyBudgetMs, Math.round((6.5 + 3.5 * (0.2 / (1 + 1 / 6.5))) * minute));
    assert.equal(result.budget.capacityVariabilityRatio, 1 / 6.5);
    assert.equal(result.budget.capacityStabilityFactor, 1 / (1 + 1 / 6.5));
    assert.ok(result.dailyStudyBudgetMs <= 10 * minute);
    assert.equal(result.scheduledByActivity.memory, 1);
    assert.equal(result.deferred.length, 1);
    assert.equal(result.deferred[0].reason, "daily-study-budget-exhausted");
  });

  check("invalid candidate sets and missing study budgets are rejected", () => {
    assert.throws(() => buildMixedLearningSessionPlan({
      memoryCandidates: [{ kind: "flashcard" }],
      selfReportedAvailableMs: minute,
      sessionTargetMs: minute
    }), /stable id/);
    assert.throws(() => buildMixedLearningSessionPlan({
      memoryCandidates: [],
      selfReportedAvailableMs: null,
      sessionTargetMs: minute
    }), /positive self-reported or historically grounded/);
    assert.throws(() => buildMixedLearningSessionPlan({
      memoryCandidates: [],
      selfReportedAvailableMs: minute,
      sessionTargetMs: 0
    }), /positive sessionTargetMs/);
    assert.throws(() => buildMixedLearningSessionPlan({
      memoryCandidates: [{ id: "same", estimatedDurationMs: minute }, { id: "same", estimatedDurationMs: minute }],
      selfReportedAvailableMs: 5 * minute,
      sessionTargetMs: 5 * minute
    }), /Duplicate Memory candidate ID/);
    assert.throws(() => buildMixedLearningSessionPlan({
      memoryCandidates: [null],
      selfReportedAvailableMs: minute,
      sessionTargetMs: minute
    }), /must be an object/);
  });

  check("unresolved Memory and exam obligations re-enter later plans with explicit priority metadata", () => {
    const plan = buildMixedLearningSessionPlan({
      memoryCandidates: [],
      additionalMemoryCandidates: [{
        id: "analysis-obligation-1",
        kind: "analysis",
        activity: "memory",
        estimatedDurationMs: 120000,
        priorityScore: 0,
        futureObligation: true,
        futureObligationSources: ["stopped-session-1"],
        selectionReason: "Future obligation: unresolved explanation."
      }],
      questions: [{
        id: "question-obligation-1",
        prompt: "Explain active transport.",
        status: "active",
        totalMarks: 4,
        context: { subjectId: "biology", topicIds: ["membranes"] }
      }],
      attempts: [],
      examScope: { subjectId: "biology", topicIds: ["membranes"] },
      futureObligationQuestionIds: ["question-obligation-1"],
      durationEstimateByQuestionId: { "question-obligation-1": 180000 },
      selfReportedAvailableMs: 600000,
      sessionTargetMs: 600000,
      now: Date.now()
    });
    const scheduled = plan.sessions.flatMap((session) => session.items);
    const memory = scheduled.find((item) => item.id === "memory:analysis-obligation-1");
    const exam = scheduled.find((item) => item.id === "exam-question:question-obligation-1");
    assert.ok(memory, plan);
    assert.ok(exam, plan);
    assert.equal(memory.futureObligation, true);
    assert.equal(exam.futureObligation, true);
    assert.ok(memory.futureObligationAdjustment > 0);
    assert.ok(exam.futureObligationAdjustment > 0);
    assert.match(memory.selectionReason, /Future obligation/);
    assert.match(exam.selectionReason, /Unresolved from a previous learning session/);
    assert.equal(plan.candidateCounts.futureObligations, 2);
  });

  check("shared target/action priority now controls mixed-session ordering", () => {
    const target = createLearningTargetRecord({
      id: "biology:osmosis-shadow",
      subjectId: "biology",
      kind: "concept",
      title: "Osmosis"
    }, { now: 1 });
    const links = [
      createPracticeTargetLink({
        targetId: target.id,
        practiceItem: { kind: "memory-card", id: "shadow-card" },
        relationship: "practises",
        dimension: "retrieval"
      }, { now: 2 }),
      createPracticeTargetLink({
        targetId: target.id,
        practiceItem: { kind: "exam-question", id: "shadow-question", contentVersion: 1 },
        relationship: "assesses",
        dimension: "application"
      }, { now: 3 })
    ];
    const assessment = createAssessmentRecord({
      id: "biology-mock",
      subjectId: "biology",
      title: "Biology mock",
      assessmentDate: "2026-12-25",
      status: "active",
      targetIds: [target.id],
      provenance: { confirmed: true, sourceType: "learner-confirmed" }
    }, { now: 5000 });
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [
        {
          id: "shadow-card",
          kind: "flashcard",
          estimatedDurationMs: 2 * minute,
          priorityScore: 100,
          selectionReason: "High native Memory priority."
        },
        {
          id: "unmapped-card",
          kind: "flashcard",
          estimatedDurationMs: 2 * minute,
          priorityScore: 1,
          selectionReason: "Lower native Memory priority."
        }
      ],
      questions: [{
        id: "shadow-question",
        prompt: "Explain osmosis.",
        contentVersion: 1,
        totalMarks: 3,
        context: { subjectId: "biology", topicIds: ["membranes"] },
        status: "active"
      }],
      examScope: { subjectId: "biology", topicIds: ["membranes"] },
      durationEstimateByQuestionId: { "shadow-question": 2 * minute },
      learningTargets: [target],
      learningTargetLinks: links,
      assessmentRecords: [assessment],
      todayKey: "2026-12-18",
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 6 * minute,
      now: 5000
    });

    assert.ok(result.targetPriority);
    assert.equal(result.targetPriority.executionMode, "operational");
    assert.equal(result.targetPriority.affectsSessionOrdering, true);
    assert.equal(result.targetPriority.candidateCount, 3);
    assert.equal(result.targetPriority.targetCount, 1);
    const decision = result.targetPriority.decisions[0];
    assert.equal(decision.priorityScore, 105);
    assert.equal(decision.assessmentSignal.urgency, 0.75);
    assert.equal(decision.assessmentSignal.contribution, 60);
    assert.equal(decision.recommendedAction.candidateId, "exam-question:shadow-question");
    assert.equal(decision.recommendedAction.fit, "build-application-evidence");
    assert.match(decision.recommendedAction.fitReason, /no recorded application evidence/);
    assert.ok(decision.recommendedAction.associations.some((association) =>
      association.dimension === "application"
    ));
    assert.ok(Number.isFinite(decision.recommendedAction.sourcePriorityScore));
    assert.ok(decision.recommendedAction.sourceSelectionReason);
    assert.ok(result.targetPriority.note.includes("diminishing-returns coverage pass"));
    assert.equal(decision.alternatives[0].activity, "memory");
    assert.ok(decision.factors.every((factor) => factor.reason && Number.isFinite(factor.contribution)));

    assert.equal(result.priorityResolution.method, "shared-target-action-priority");
    assert.equal(result.priorityResolution.targetPriorityAffectsOrdering, true);
    const actualOrder = result.sessions.flatMap((session) => session.items.map((item) => item.id));
    assert.equal(actualOrder[0], "exam-question:shadow-question");
    assert.equal(actualOrder[1], "memory:shadow-card");
    assert.equal(actualOrder[2], "memory:unmapped-card");
    assert.equal(result.targetPriority.candidateOrdering[0].candidateId, actualOrder[0]);
  });

  check("Memory candidates carry direct Topic coverage into mixed-session balancing", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [
        { id: "memory-topic-a", kind: "flashcard", coverageTopicIds: ["topic-a"], estimatedDurationMs: minute, priorityScore: 30 },
        { id: "memory-topic-b", kind: "flashcard", coverageTopicIds: ["topic-b"], estimatedDurationMs: minute, priorityScore: 30 },
        { id: "memory-topic-a2", kind: "flashcard", coverageTopicIds: ["topic-a"], estimatedDurationMs: minute, priorityScore: 30 }
      ],
      // Even when legacy Learning Targets exist but these cards have no
      // target links, direct canonical Topic coverage remains the tie-breaker.
      learningTargets: [createLearningTargetRecord({
        id: "biology:topic-coverage-anchor",
        subjectId: "biology",
        kind: "concept",
        title: "Topic coverage anchor"
      }, { now: 1 })],
      learningTargetLinks: [],
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 3 * minute,
      now: 5000
    });
    const rows = result.targetPriority.candidateOrdering;
    assert.deepEqual(rows[0].coverageBreadth.groups, ["topic:topic-a"]);
    assert.deepEqual(rows[1].coverageBreadth.groups, ["topic:topic-b"]);
  });

  check("Topic coverage balancing works without Learning Target records or links", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [
        { id: "topic-only-a1", kind: "flashcard", coverageTopicIds: ["topic-only-a"], estimatedDurationMs: minute, priorityScore: 30 },
        { id: "topic-only-b", kind: "flashcard", coverageTopicIds: ["topic-only-b"], estimatedDurationMs: minute, priorityScore: 30 },
        { id: "topic-only-a2", kind: "flashcard", coverageTopicIds: ["topic-only-a"], estimatedDurationMs: minute, priorityScore: 30 }
      ],
      learningTargets: [],
      learningTargetLinks: [],
      learningTargetPrerequisites: [],
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 3 * minute,
      now: 5000
    });
    const rows = result.targetPriority.candidateOrdering;
    assert.deepEqual(rows[0].coverageBreadth.groups, ["topic:topic-only-a"]);
    assert.deepEqual(rows[1].coverageBreadth.groups, ["topic:topic-only-b"]);
  });

  check("coverage breadth interleaves explicit exam topics without demoting essential or learner-selected work", () => {
    const topicA = createLearningTargetRecord({
      id: "biology:topic-a-target",
      subjectId: "biology",
      kind: "concept",
      title: "Topic A"
    }, { now: 1 });
    const topicB = createLearningTargetRecord({
      id: "biology:topic-b-target",
      subjectId: "biology",
      kind: "concept",
      title: "Topic B"
    }, { now: 1 });
    const questionIds = ["a1", "a2", "b1"];
    const links = [
      ...["a1", "a2"].map((id) => createPracticeTargetLink({
        targetId: topicA.id,
        practiceItem: { kind: "exam-question", id, contentVersion: 1 },
        relationship: "assesses",
        dimension: "application"
      }, { now: 2 })),
      createPracticeTargetLink({
        targetId: topicB.id,
        practiceItem: { kind: "exam-question", id: "b1", contentVersion: 1 },
        relationship: "assesses",
        dimension: "application"
      }, { now: 3 })
    ];
    const result = buildMixedLearningSessionPlan({
      questions: questionIds.map((id) => ({
        id,
        prompt: "Explain the process.",
        contentVersion: 1,
        totalMarks: 2,
        context: {
          subjectId: "biology",
          topicIds: [id.startsWith("a") ? "topic-a" : "topic-b"]
        },
        status: "active"
      })),
      examScope: { subjectId: "biology" },
      durationEstimateByQuestionId: {
        a1: minute, a2: minute, b1: minute
      },
      learningTargets: [topicA, topicB],
      learningTargetLinks: links,
      selfReportedAvailableMs: 5 * minute,
      historicalDailySamples: history,
      sessionTargetMs: 5 * minute,
      now: 5000
    });
    const ordering = result.targetPriority.candidateOrdering;
    assert.deepEqual(ordering.map((row) => row.candidateId), [
      "exam-question:a1", "exam-question:b1", "exam-question:a2"
    ]);
    assert.deepEqual(ordering[0].coverageBreadth.groups, ["topic:topic-a"]);
    assert.equal(ordering[0].basePriorityScore, 45);
    assert.equal(ordering[2].basePriorityScore, 45);
    assert.ok(ordering[2].priorityScore < ordering[2].basePriorityScore);
    assert.equal(result.targetPriority.coverageBreadth.groupCount, 2);
    assert.equal(result.targetPriority.coverageBreadth.rebalancedCandidateCount, 1);
    const selected = result.sessions.flatMap((session) => session.items);
    assert.deepEqual(selected.map((item) => item.id), ordering.map((row) => row.candidateId));
    assert.ok(selected[2].selectionReason.includes("Coverage breadth reduced repeated discretionary priority"));
  });

  check("unmapped candidates retain native activity order when shared priority ties", () => {
    const target = createLearningTargetRecord({
      id: "biology:native-fallback-tie",
      subjectId: "biology",
      kind: "concept",
      title: "Membrane transport"
    }, { now: 1 });
    const link = createPracticeTargetLink({
      targetId: target.id,
      practiceItem: { kind: "memory-card", id: "mapped-fallback-card" },
      relationship: "supports",
      dimension: null
    }, { now: 2 });
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [
        {
          id: "mapped-fallback-card",
          kind: "flashcard",
          estimatedDurationMs: minute,
          priorityScore: 1,
          selectionReason: "Mapped but no stronger target signal."
        },
        {
          id: "unmapped-fallback-card",
          kind: "flashcard",
          estimatedDurationMs: minute,
          priorityScore: 100,
          selectionReason: "Higher native Memory priority."
        }
      ],
      learningTargets: [target],
      learningTargetLinks: [link],
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 5 * minute,
      now: 5000
    });
    const rows = result.targetPriority.candidateOrdering;
    const mapped = rows.find((row) => row.candidateId === "memory:mapped-fallback-card");
    const unmapped = rows.find((row) => row.candidateId === "memory:unmapped-fallback-card");
    assert.equal(mapped.priorityScore, 0);
    assert.equal(unmapped.priorityScore, 0);
    assert.equal(mapped.fit, "supporting-memory-practice");
    assert.equal(mapped.fitRank, 18);
    assert.equal(unmapped.fitRank, 18);
    assert.ok(unmapped.activityPriorityTieBreak > mapped.activityPriorityTieBreak);
    const actualOrder = result.sessions.flatMap((session) => session.items.map((item) => item.id));
    assert.equal(actualOrder[0], "memory:unmapped-fallback-card");
    assert.equal(actualOrder[1], "memory:mapped-fallback-card");
  });

  check("explicit learner selection and unfinished work drive their exact mapped actions", () => {
    const selectedTarget = createLearningTargetRecord({
      id: "biology:explicit-selection",
      subjectId: "biology",
      kind: "concept",
      title: "Cell membranes"
    }, { now: 1 });
    const selectedLinks = ["selected-card", "ordinary-card"].map((id, index) =>
      createPracticeTargetLink({
        targetId: selectedTarget.id,
        practiceItem: { kind: "memory-card", id },
        relationship: "supports",
        dimension: null
      }, { now: index + 2 })
    );
    const selectedPlan = buildMixedLearningSessionPlan({
      memoryCandidates: [
        { id: "selected-card", kind: "flashcard", estimatedDurationMs: minute, userSelected: true },
        { id: "ordinary-card", kind: "flashcard", estimatedDurationMs: minute }
      ],
      learningTargets: [selectedTarget],
      learningTargetLinks: selectedLinks,
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 5 * minute,
      now: 5000
    });
    const selectedRows = selectedPlan.targetPriority.candidateOrdering;
    const selected = selectedRows.find((row) => row.candidateId === "memory:selected-card");
    const ordinary = selectedRows.find((row) => row.candidateId === "memory:ordinary-card");
    assert.equal(selected.factors.find((factor) => factor.name === "userSelected").contribution, 100);
    assert.equal(ordinary.factors.find((factor) => factor.name === "userSelected").contribution, 0);
    assert.equal(selectedPlan.sessions.flatMap((session) => session.items)[0].id, "memory:selected-card");

    const obligationTarget = createLearningTargetRecord({
      id: "biology:unfinished-action",
      subjectId: "biology",
      kind: "concept",
      title: "Active transport"
    }, { now: 10 });
    const obligationLinks = ["owed-card", "ordinary-card"].map((id, index) =>
      createPracticeTargetLink({
        targetId: obligationTarget.id,
        practiceItem: { kind: "memory-card", id },
        relationship: "supports",
        dimension: null
      }, { now: index + 11 })
    );
    const obligationPlan = buildMixedLearningSessionPlan({
      memoryCandidates: [
        { id: "owed-card", kind: "flashcard", estimatedDurationMs: minute, futureObligation: true },
        { id: "ordinary-card", kind: "flashcard", estimatedDurationMs: minute }
      ],
      learningTargets: [obligationTarget],
      learningTargetLinks: obligationLinks,
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 5 * minute,
      now: 5000
    });
    const obligationRows = obligationPlan.targetPriority.candidateOrdering;
    const owed = obligationRows.find((row) => row.candidateId === "memory:owed-card");
    const notOwed = obligationRows.find((row) => row.candidateId === "memory:ordinary-card");
    assert.equal(owed.factors.find((factor) => factor.name === "futureObligation").contribution, 125);
    assert.equal(notOwed.factors.find((factor) => factor.name === "futureObligation").contribution, 0);
    assert.equal(obligationPlan.sessions.flatMap((session) => session.items)[0].id, "memory:owed-card");
  });

  check("low-confidence and application-gap priority remain scoped to their mapped exam dimensions", () => {
    const confidenceTarget = createLearningTargetRecord({
      id: "biology:confidence-understanding-target",
      subjectId: "biology",
      kind: "concept",
      title: "Membrane transport understanding"
    }, { now: 1 });
    const applicationTarget = createLearningTargetRecord({
      id: "biology:application-evidence-target",
      subjectId: "biology",
      kind: "concept",
      title: "Membrane transport application"
    }, { now: 2 });
    const confidenceLink = createPracticeTargetLink({
      targetId: confidenceTarget.id,
      practiceItem: { kind: "exam-question", id: "confidence-understanding", contentVersion: 1 },
      relationship: "assesses",
      dimension: "understanding"
    }, { now: 3 });
    const applicationLink = createPracticeTargetLink({
      targetId: applicationTarget.id,
      practiceItem: { kind: "exam-question", id: "application-gap-check", contentVersion: 1 },
      relationship: "assesses",
      dimension: "application"
    }, { now: 4 });
    const questions = ["confidence-understanding", "application-gap-check"].map((id) => ({
      id,
      prompt: "Explain membrane transport.",
      contentVersion: 1,
      totalMarks: 4,
      context: { subjectId: "biology", topicIds: ["membranes"] },
      status: "active"
    }));
    const attempts = [{
      id: "low-confidence-understanding-attempt",
      occurredAt: 4000,
      target: { kind: "exam-question", id: "confidence-understanding" },
      questionVersion: 1,
      outcome: {
        awardedMarks: 4,
        availableMarks: 4,
        scoreRatio: 1,
        confidence: 0.3,
        markingStatus: "self-marked",
        markingSource: "mark-scheme"
      },
      parts: []
    }];
    const result = buildMixedLearningSessionPlan({
      questions,
      attempts,
      preferredQuestionIds: ["confidence-understanding"],
      examScope: { subjectId: "biology", topicIds: ["membranes"] },
      durationEstimateByQuestionId: {
        "confidence-understanding": minute,
        "application-gap-check": minute
      },
      learningTargets: [confidenceTarget, applicationTarget],
      learningTargetLinks: [confidenceLink, applicationLink],
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 5 * minute,
      now: 5000
    });
    const rows = result.targetPriority.candidateOrdering;
    const confidence = rows.find((row) => row.candidateId === "exam-question:confidence-understanding");
    const application = rows.find((row) => row.candidateId === "exam-question:application-gap-check");
    assert.ok(confidence, "the explicitly selected confidence question must remain in the candidate pool");
    assert.ok(application, "the application question must remain eligible");
    assert.equal(confidence.bestTargetId, confidenceTarget.id);
    assert.equal(application.bestTargetId, applicationTarget.id);
    assert.equal(confidence.factors.find((factor) => factor.name === "uncertainty").contribution, 18);
    assert.equal(application.factors.find((factor) => factor.name === "uncertainty").contribution, 0);
    assert.equal(confidence.factors.find((factor) => factor.name === "applicationCoverageGap").contribution, 0);
    assert.equal(application.factors.find((factor) => factor.name === "applicationCoverageGap").contribution, 45);
  });

  check("due priority applies only to the exact due action, not every action linked to its target", () => {
    const target = createLearningTargetRecord({
      id: "biology:action-specific-due",
      subjectId: "biology",
      kind: "concept",
      title: "Active transport"
    }, { now: 1 });
    const dueLink = createPracticeTargetLink({
      targetId: target.id,
      practiceItem: { kind: "memory-card", id: "due-action-card" },
      relationship: "practises",
      dimension: "retrieval"
    }, { now: 2 });
    const laterLink = createPracticeTargetLink({
      targetId: target.id,
      practiceItem: { kind: "memory-card", id: "later-action-card" },
      relationship: "practises",
      dimension: "retrieval"
    }, { now: 3 });
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [
        {
          id: "due-action-card",
          kind: "flashcard",
          estimatedDurationMs: minute,
          dueAt: 1000,
          priorityScore: 1,
          selectionReason: "Due card."
        },
        {
          id: "later-action-card",
          kind: "flashcard",
          estimatedDurationMs: minute,
          dueAt: 9999999999999,
          priorityScore: 999,
          selectionReason: "Not-yet-due card."
        }
      ],
      learningTargets: [target],
      learningTargetLinks: [dueLink, laterLink],
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 5 * minute,
      now: 5000
    });
    const rows = result.targetPriority.candidateOrdering;
    const due = rows.find((row) => row.candidateId === "memory:due-action-card");
    const later = rows.find((row) => row.candidateId === "memory:later-action-card");
    assert.equal(due.priorityScore, 55);
    assert.equal(later.priorityScore, 0);
    assert.equal(due.factors.find((factor) => factor.name === "due").value, true);
    assert.equal(later.factors.find((factor) => factor.name === "due").value, false);
    const actualOrder = result.sessions.flatMap((session) => session.items.map((item) => item.id));
    assert.equal(actualOrder[0], "memory:due-action-card");
  });

  check("a practice item linked to several targets is ranked once using its strongest matching action", () => {
    const firstTarget = createLearningTargetRecord({
      id: "biology:shared-target-a",
      subjectId: "biology",
      kind: "concept",
      title: "Osmosis"
    }, { now: 1 });
    const secondTarget = createLearningTargetRecord({
      id: "biology:shared-target-b",
      subjectId: "biology",
      kind: "concept",
      title: "Water potential"
    }, { now: 2 });
    const links = [firstTarget, secondTarget].map((target, index) =>
      createPracticeTargetLink({
        targetId: target.id,
        practiceItem: { kind: "memory-card", id: "shared-memory-card" },
        relationship: "practises",
        dimension: "retrieval"
      }, { now: index + 3 })
    );
    const memoryEvidence = [{
      id: "shared-memory-failure",
      occurredAt: 4000,
      target: { kind: "card", id: "shared-memory-card" },
      action: { type: "retrieval" },
      outcome: { grade: "didnt_know" }
    }];
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [{
        id: "shared-memory-card",
        kind: "flashcard",
        estimatedDurationMs: minute,
        priorityScore: 10
      }],
      memoryEvidence,
      learningTargets: [firstTarget, secondTarget],
      learningTargetLinks: links,
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 5 * minute,
      now: 5000
    });
    const scheduled = result.sessions.flatMap((session) => session.items);
    assert.deepEqual(scheduled.map((item) => item.id), ["memory:shared-memory-card"]);
    assert.equal(result.targetPriority.candidateOrdering.length, 1);
    assert.deepEqual(
      result.targetPriority.candidateOrdering[0].targetIds.sort(),
      [firstTarget.id, secondTarget.id].sort()
    );
    assert.equal(result.targetPriority.candidateOrdering[0].priorityScore, 30);
  });

  check("Scheduler applies evidence-backed lifecycle reactivation through the shared candidate priority", () => {
    const now = Date.now();
    const target = createLearningTargetRecord({
      id: "biology:lifecycle-shadow",
      subjectId: "biology",
      kind: "concept",
      title: "Osmosis"
    }, { now: 1 });
    const links = [
      createPracticeTargetLink({
        targetId: target.id,
        practiceItem: { kind: "memory-card", id: "lifecycle-shadow-card" },
        relationship: "practises",
        dimension: "retrieval"
      }, { now: 2 }),
      createPracticeTargetLink({
        targetId: target.id,
        practiceItem: {
          kind: "exam-question",
          id: "lifecycle-shadow-question",
          contentVersion: 1
        },
        relationship: "assesses",
        dimension: "application"
      }, { now: 3 })
    ];
    const lifecycleMemory = [
      {
        id: "lifecycle-success-1",
        occurredAt: now - 3 * 24 * 60 * 60 * 1000,
        sessionId: "lifecycle-session-a",
        target: { kind: "card", id: "lifecycle-shadow-card" },
        action: { type: "retrieval" },
        outcome: { grade: "easy" }
      },
      {
        id: "lifecycle-success-2",
        occurredAt: now - 2 * 24 * 60 * 60 * 1000,
        sessionId: "lifecycle-session-b",
        target: { kind: "card", id: "lifecycle-shadow-card" },
        action: { type: "retrieval" },
        outcome: { grade: "easy" }
      },
      {
        id: "lifecycle-success-3",
        occurredAt: now - 1 * 24 * 60 * 60 * 1000,
        sessionId: "lifecycle-session-c",
        target: { kind: "card", id: "lifecycle-shadow-card" },
        action: { type: "retrieval" },
        outcome: { grade: "easy" }
      },
      {
        id: "lifecycle-recent-failure",
        occurredAt: now - 1000,
        sessionId: "lifecycle-session-d",
        target: { kind: "card", id: "lifecycle-shadow-card" },
        action: { type: "retrieval" },
        outcome: { grade: "didnt_know" }
      }
    ];
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [{
        id: "lifecycle-shadow-card",
        kind: "flashcard",
        estimatedDurationMs: 2 * minute,
        priorityScore: 50,
        selectionReason: "Due Memory retrieval."
      }],
      questions: [{
        id: "lifecycle-shadow-question",
        prompt: "Explain osmosis.",
        contentVersion: 1,
        totalMarks: 2,
        context: { subjectId: "biology", topicIds: ["membranes"] },
        status: "active"
      }],
      attempts: [],
      memoryEvidence: lifecycleMemory,
      allMemoryCards: [{
        id: "lifecycle-shadow-card",
        front: "Explain osmosis.",
        back: "Water moves across a partially permeable membrane.",
        deck: "Biology"
      }],
      examScope: { subjectId: "biology", topicIds: ["membranes"] },
      durationEstimateByQuestionId: { "lifecycle-shadow-question": 2 * minute },
      learningTargets: [target],
      learningTargetLinks: links,
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 4 * minute,
      now
    });

    const lifecycle = result.targetLifecycleShadow;
    assert.ok(lifecycle);
    assert.equal(lifecycle.executionMode, "shadow");
    assert.equal(lifecycle.affectsLiveScheduling, false);
    assert.equal(lifecycle.targetCount, 1);
    assert.equal(lifecycle.reactivationTargetCount, 1);
    assert.match(lifecycle.note, /does not score or directly order candidates/);
    assert.equal(lifecycle.feedsReactivationObligations, true);
    const row = lifecycle.profiles[0];
    assert.equal(row.phase, "acquisition");
    assert.equal(row.dimensionProfiles.retrieval.phase, "maintenance");
    assert.equal(row.dimensionProfiles.application.phase, "acquisition");
    assert.equal(row.reactivation.active, true);
    assert.equal(row.reactivation.returnPhase, "acquisition");
    assert.ok(row.reactivation.triggers.some((trigger) =>
      trigger.type === "observed-deterioration"
    ));
    const targetDecision = result.targetPriority.decisions[0];
    assert.equal(targetDecision.lifecycle.phase, "acquisition");
    assert.equal(targetDecision.recommendedAction.candidateId, "memory:lifecycle-shadow-card");
    assert.equal(targetDecision.recommendedAction.fit, "reactivate-target");
    assert.equal(targetDecision.recommendedAction.reactivationRecommended, true);

    assert.equal(result.priorityResolution.method, "shared-target-action-priority");
    assert.equal(result.priorityResolution.targetLifecycleAffectsScheduling, true);
    assert.equal(result.priorityResolution.targetLifecycleContributesToPriority, true);
    assert.equal(result.priorityResolution.reactivationObligationsAffectCandidateEligibility, true);
    assert.ok(result.sessions.length > 0);
  });

  check("confirmed target reactivation adds and prioritises only the matched Memory practice action", () => {
    const target = createLearningTargetRecord({
      id: "biology:reactivation-plan-target",
      subjectId: "biology",
      kind: "concept",
      title: "Active transport"
    }, { now: 1 });
    const link = createPracticeTargetLink({
      targetId: target.id,
      practiceItem: { kind: "memory-card", id: "reactivation-plan-card" },
      relationship: "practises",
      dimension: "retrieval"
    }, { now: 2 });
    const memoryEvidence = [{
      id: "reactivation-plan-success",
      occurredAt: 1000,
      sessionId: "reactivation-session-1",
      target: { kind: "card", id: "reactivation-plan-card" },
      action: { type: "retrieval" },
      outcome: { grade: "easy" },
      context: { subjectId: "biology" }
    }, {
      id: "reactivation-plan-failure",
      occurredAt: 2000,
      sessionId: "reactivation-session-2",
      target: { kind: "card", id: "reactivation-plan-card" },
      action: { type: "retrieval" },
      outcome: { grade: "didnt_know" },
      context: { subjectId: "biology" }
    }];
    const card = {
      id: "reactivation-plan-card",
      front: "Explain active transport.",
      back: "Movement against a concentration gradient using energy.",
      deck: "Biology",
      meta: { nextReview: 9999999999999 }
    };
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [],
      memoryCards: [],
      allMemoryCards: [card],
      memoryAnalyses: [],
      allMemoryAnalyses: [],
      memoryDurationEstimateByItemId: { "reactivation-plan-card": 2 * minute },
      memoryEvidence,
      learningTargets: [target],
      learningTargetLinks: [link],
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 4 * minute,
      now: 3000
    });

    assert.equal(result.reactivationObligationPolicy.obligationCount, 1);
    const scheduled = result.sessions.flatMap((session) => session.items);
    assert.equal(scheduled.length, 1);
    assert.equal(scheduled[0].id, "memory:reactivation-plan-card");
    assert.equal(scheduled[0].futureObligation, true);
    assert.equal(scheduled[0].reactivationObligations.length, 1);
    assert.equal(scheduled[0].reactivationObligations[0].targetId, target.id);
    assert.equal(scheduled[0].reactivationObligations[0].triggerType, "observed-deterioration");
    assert.equal(scheduled[0].reactivationObligations[0].evidenceReferences[0].evidenceId, "reactivation-plan-failure");
    assert.equal(result.targetPriority.decisions[0].recommendedAction.fit, "reactivate-target");
    assert.equal(result.targetPriority.decisions[0].recommendedAction.reactivationRecommended, true);
    assert.equal(result.targetPriority.decisions[0].recommendedAction.reactivationReasons.length, 1);
  });

  check("exam-part reactivation creates a version-pinned and prioritised question obligation rather than a Memory repair", () => {
    const target = createLearningTargetRecord({
      id: "biology:application-part-target",
      subjectId: "biology",
      kind: "skill",
      title: "Apply osmosis"
    }, { now: 1 });
    const link = createPracticeTargetLink({
      targetId: target.id,
      practiceItem: {
        kind: "exam-question",
        id: "osmosis-part-question",
        partId: "part-b",
        contentVersion: 2
      },
      relationship: "assesses",
      dimension: "application"
    }, { now: 2 });
    const question = {
      id: "osmosis-part-question",
      prompt: "A cell is placed in a solution. Explain the change.",
      contentVersion: 2,
      totalMarks: 4,
      parts: [{ id: "part-b", prompt: "Explain the movement of water.", marks: 2 }],
      context: { subjectId: "biology", topicIds: ["membranes"] },
      status: "active"
    };
    const attempt = (id, occurredAt, sessionId, awardedMarks, exposure) => ({
      id,
      occurredAt,
      sessionId,
      target: { kind: "exam-question", id: question.id },
      questionVersion: 2,
      attempt: { mode: "topic-practice", exposure },
      timing: { answeringTimeMs: 30000, markingDwellMs: 5000 },
      outcome: {
        awardedMarks,
        availableMarks: 2,
        scoreRatio: awardedMarks / 2,
        confidence: 0.8,
        markingStatus: "self-marked",
        markingSource: "mark-scheme"
      },
      parts: [{
        partId: "part-b",
        awardedMarks,
        availableMarks: 2,
        skillIds: [],
        lostMarkReasons: []
      }],
      context: { subjectId: "biology" },
      provenance: { questionSource: "test-fixture" }
    });
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [],
      questions: [question],
      attempts: [
        attempt("osmosis-part-success", 1000, "exam-success-session", 2, "unseen"),
        attempt("osmosis-part-failure", 2000, "exam-failure-session", 1, "previously-seen")
      ],
      examScope: { subjectId: "biology", topicIds: ["membranes"] },
      examMode: "due",
      durationEstimateByQuestionId: { [question.id]: 2 * minute },
      learningTargets: [target],
      learningTargetLinks: [link],
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 4 * minute,
      now: 3000
    });
    assert.equal(result.reactivationObligationPolicy.obligationCount, 1);
    const scheduled = result.sessions.flatMap((session) => session.items);
    assert.equal(scheduled.length, 1);
    assert.equal(scheduled[0].id, "exam-question:" + question.id);
    assert.equal(scheduled[0].activity, "exam-question");
    assert.equal(scheduled[0].futureObligation, true);
    assert.equal(scheduled[0].reactivationObligations.length, 1);
    assert.equal(scheduled[0].reactivationObligations[0].dimension, "application");
    assert.equal(scheduled[0].reactivationObligations[0].practiceItem.partId, "part-b");
    assert.equal(scheduled[0].reactivationObligations[0].practiceItem.contentVersion, 2);
    assert.equal(result.targetPriority.decisions[0].recommendedAction.fit, "reactivate-target");
    assert.equal(result.targetPriority.decisions[0].recommendedAction.reactivationRecommended, true);
  });

  check("Scheduler uses the recommended workload target while keeping optional stretch outside the active plan", () => {
    const futureWork = [{
      id: "essential-work",
      kind: "flashcard",
      estimatedDurationMs: 8 * minute,
      priorityScore: 90,
      futureObligation: true,
      selectionReason: "Unfinished essential work."
    }, {
      id: "additional-work",
      kind: "flashcard",
      estimatedDurationMs: 4 * minute,
      priorityScore: 10,
      selectionReason: "Additional useful practice."
    }];
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: futureWork,
      selfReportedAvailableMs: 10 * minute,
      historicalDailySamples: [6, 6, 6, 6].map((value) => value * minute),
      sessionTargetMs: 5 * minute,
      now: 5000
    });
    assert.equal(result.workloadEnvelope.essentialFloorMs, 8 * minute);
    assert.equal(result.workloadEnvelope.recommendedTargetMs, 8 * minute);
    assert.equal(result.workloadEnvelope.optionalStretchMs, 0);
    assert.equal(result.dailyStudyBudgetMs, 8 * minute);
    assert.ok(result.estimatedStudyMs <= result.workloadEnvelope.recommendedTargetMs);
    assert.equal(result.priorityResolution.optionalStretchAffectsScheduling, false);
  });

  check("Scheduler can show optional stretch while planning only the recommended target", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [{
        id: "work-one",
        kind: "flashcard",
        estimatedDurationMs: 7 * minute,
        priorityScore: 40
      }, {
        id: "work-two",
        kind: "flashcard",
        estimatedDurationMs: 5 * minute,
        priorityScore: 20
      }],
      selfReportedAvailableMs: 10 * minute,
      historicalDailySamples: [8, 8, 8, 8].map((value) => value * minute),
      sessionTargetMs: 5 * minute,
      now: 5000
    });
    assert.equal(result.workloadEnvelope.recommendedTargetMs, 8.4 * minute);
    assert.equal(result.workloadEnvelope.optionalStretchMs, 1.6 * minute);
    assert.equal(result.workloadEnvelope.optionalStretchAvailable, true);
    assert.equal(result.dailyStudyBudgetMs, 8.4 * minute);
    assert.ok(result.estimatedStudyMs <= 8.4 * minute);
    assert.equal(result.priorityResolution.optionalStretchAffectsScheduling, false);
  });

  check("due recurring commitments enter the unestimated essential floor but never timed learning sessions", () => {
    const todayKey = "2026-12-16";
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [{
        id: "memory-card",
        kind: "flashcard",
        estimatedDurationMs: 5 * minute,
        priorityScore: 10
      }],
      questions: [],
      commitmentOccurrences: [{
        id: "commitment:daily:2026-12-16",
        source: "recurring-commitment",
        sourceId: "daily",
        title: "Biology study group",
        subjectId: "biology",
        dateKey: todayKey,
        status: "due",
        recurrence: { frequency: "daily", weekdays: [], startDate: "2026-12-01", endDate: null },
        timeOfDay: null,
        estimatedDurationMs: null,
        fixedInterval: null,
        mayCreateHardBlock: false
      }, {
        id: "commitment:future:2026-12-17",
        source: "recurring-commitment",
        sourceId: "future",
        title: "Tomorrow club",
        dateKey: "2026-12-17",
        status: "scheduled",
        recurrence: { frequency: "weekly", weekdays: [4], startDate: "2026-12-01", endDate: null }
      }, {
        id: "commitment:done:2026-12-16",
        source: "recurring-commitment",
        sourceId: "done",
        title: "Completed today",
        dateKey: todayKey,
        status: "done"
      }, {
        id: "commitment:skipped:2026-12-16",
        source: "recurring-commitment",
        sourceId: "skipped",
        title: "Skipped today",
        dateKey: todayKey,
        status: "skipped"
      }],
      todayKey,
      selfReportedAvailableMs: 30 * minute,
      sessionTargetMs: 10 * minute,
      now: new Date(2026, 11, 16, 12, 0, 0).getTime()
    });

    assert.equal(result.policyVersion, 8);
    assert.equal(result.commitmentWorkload.dueTodayCount, 1);
    assert.equal(result.commitmentWorkload.completedTodayCount, 1);
    assert.equal(result.commitmentWorkload.skippedTodayCount, 1);
    assert.equal(result.commitmentWorkload.upcomingCount, 1);
    assert.equal(result.candidateCounts.commitmentOccurrencesDueToday, 1);
    assert.equal(result.candidateCounts.essential, 1);
    assert.equal(result.candidateCounts.essentialUnestimated, 1);
    assert.equal(result.workloadEnvelope.unestimatedEssentialCount, 1);
    assert.equal(result.commitmentWorkload.timedPlacementCount, 0);
    assert.equal(result.sessions.flatMap((session) => session.items)
      .some((item) => item.activity === "commitment-occurrence"), false);
    const commitment = result.unestimated.find((item) => item.activity === "commitment-occurrence");
    assert.ok(commitment);
    assert.equal(commitment.essential, true);
    assert.equal(commitment.estimatedDurationMs, null);
    assert.equal(commitment.deadlineState, "today");
    assert.equal(commitment.selectionReason.includes("duration and time of day are unknown"), true);
    assert.ok(result.sessions.flatMap((session) => session.items)
      .every((item) => item.activity !== "commitment-occurrence"));
  });

  console.log("\nMixed learning session policy tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
