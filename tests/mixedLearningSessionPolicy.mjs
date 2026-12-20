import assert from "node:assert/strict";
import { createAssessmentRecord } from "../src/tools/assessmentModel.js";
import { buildMixedLearningSessionPlan, harmonizeMixedActivityPriorities } from "../src/tools/mixedLearningSessionPolicy.js";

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

  check("mixed planning records retention forecasts without weighting them into priority", () => {
    const now = 12 * 86400000 + 1000;
    const result = buildMixedLearningSessionPlan({
      memoryCards: [{
        id: "audit-only-mixed-retention-card",
        subjectId: "biology",
        meta: { nextReview: now - 1000, U: 0.2, S: 5, D: 2, reviewCount: 5 }
      }],
      memoryRetentionRiskWeight: 0,
      memoryIncludeRetentionForecast: true,
      selfReportedAvailableMs: 10 * minute,
      sessionTargetMs: 5 * minute,
      now
    });
    const item = result.sessions.flatMap((session) => session.items)
      .find((candidate) => candidate.sourceId === "audit-only-mixed-retention-card");
    assert.ok(item);
    assert.equal(item.decisionInputs.retentionForecast.reason, "no-confident-retrieval-anchor");
    assert.equal(item.decisionInputs.retentionRiskWeight, 0);
    assert.equal(item.decisionInputs.retentionRiskContribution, 0);
    assert.equal(result.priorityResolution.memoryRetentionRiskWeight, 0);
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

  check("Memory candidates carry direct Topic coverage into mixed-session balancing", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [
        { id: "memory-topic-a", kind: "flashcard", coverageTopicIds: ["topic-a"], estimatedDurationMs: minute, priorityScore: 30 },
        { id: "memory-topic-b", kind: "flashcard", coverageTopicIds: ["topic-b"], estimatedDurationMs: minute, priorityScore: 30 },
        { id: "memory-topic-a2", kind: "flashcard", coverageTopicIds: ["topic-a"], estimatedDurationMs: minute, priorityScore: 30 }
      ],
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 3 * minute,
      now: 5000
    });
    const rows = result.sessions.flatMap((session) => session.items);
    assert.deepEqual(rows[0].decisionInputs.topicCoverage.groups, ["topic:topic-a"]);
    assert.deepEqual(rows[1].decisionInputs.topicCoverage.groups, ["topic:topic-b"]);
  });

  check("Topic coverage balancing works without Learning Target records or links", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [
        { id: "topic-only-a1", kind: "flashcard", coverageTopicIds: ["topic-only-a"], estimatedDurationMs: minute, priorityScore: 30 },
        { id: "topic-only-b", kind: "flashcard", coverageTopicIds: ["topic-only-b"], estimatedDurationMs: minute, priorityScore: 30 },
        { id: "topic-only-a2", kind: "flashcard", coverageTopicIds: ["topic-only-a"], estimatedDurationMs: minute, priorityScore: 30 }
      ],
      selfReportedAvailableMs: availability,
      historicalDailySamples: history,
      sessionTargetMs: 3 * minute,
      now: 5000
    });
    const rows = result.sessions.flatMap((session) => session.items);
    assert.deepEqual(rows[0].decisionInputs.topicCoverage.groups, ["topic:topic-only-a"]);
    assert.deepEqual(rows[1].decisionInputs.topicCoverage.groups, ["topic:topic-only-b"]);
  });

  check("coverage breadth interleaves explicit exam topics without demoting essential or learner-selected work", () => {
    const questionIds = ["a1", "a2", "b1"];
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
      selfReportedAvailableMs: 5 * minute,
      historicalDailySamples: history,
      sessionTargetMs: 5 * minute,
      now: 5000
    });
    const ordering = result.sessions.flatMap((session) => session.items);
    assert.deepEqual(ordering.map((row) => row.id), [
      "exam-question:a1", "exam-question:b1", "exam-question:a2"
    ]);
    assert.deepEqual(ordering[0].decisionInputs.topicCoverage.groups, ["topic:topic-a"]);
    assert.equal(ordering[0].decisionInputs.topicCoverage.basePriorityScore, 0.58);
    assert.equal(ordering[2].decisionInputs.topicCoverage.basePriorityScore, 0.58);
    assert.ok(ordering[2].decisionInputs.topicCoverage.adjustedPriorityScore < ordering[2].decisionInputs.topicCoverage.basePriorityScore);
    assert.equal(result.priorityResolution.topicCoverageSummary.groupCount, 2);
    assert.equal(result.priorityResolution.topicCoverageSummary.rebalancedCandidateCount, 1);
    const selected = result.sessions.flatMap((session) => session.items);
    assert.deepEqual(selected.map((item) => item.id), ordering.map((row) => row.id));
    assert.ok(selected[2].selectionReason.includes("Topic coverage reduced repeated discretionary priority"));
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
