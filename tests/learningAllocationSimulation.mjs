import assert from "node:assert/strict";
import { buildMixedLearningSessionPlan } from "../src/tools/mixedLearningSessionPolicy.js";
import {
  createLearningSession,
  startLearningSession,
  recordFirstPassOutcome,
  getLearningSessionProgress
} from "../src/tools/learningSessionLifecycle.js";

const minute = 60_000;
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

function planFor({
  memory = [],
  questions = [],
  availability = 30,
  target = 8,
  breakAfter = null,
  breakLength = null,
  examMode = "mixed",
  examFocusBonus = 0.08,
  historicalDailySamples = [],
  minHistoryDays = 4,
  stretchRatio = 0.2
} = {}) {
  return buildMixedLearningSessionPlan({
    memoryCandidates: memory,
    questions,
    examScope: questions.length ? {
      subjectId: "biology",
      topicIds: ["membranes"]
    } : {},
    examMode,
    durationEstimateByQuestionId: Object.fromEntries(
      questions.map((question) => [question.id, question.estimatedDurationMs])
    ),
    selfReportedAvailableMs: availability * minute,
    historicalDailySamples,
    minHistoryDays,
    stretchRatio,
    sessionTargetMs: target * minute,
    maxContinuousStudyMs: breakAfter == null ? null : breakAfter * minute,
    recoveryBreakMs: breakLength == null ? null : breakLength * minute,
    examFocusBonus,
    now: 1_000_000
  });
}

const examBank = [
  {
    id: "q-coverage-1",
    prompt: "Explain active transport.",
    contentVersion: 1,
    totalMarks: 4,
    estimatedDurationMs: 5 * minute,
    context: {
      subjectId: "biology",
      topicIds: ["membranes"],
      specificationRefs: ["3.1.4"],
      skillIds: ["explanation"]
    },
    status: "active"
  },
  {
    id: "q-coverage-2",
    prompt: "Interpret a membrane transport graph.",
    contentVersion: 1,
    totalMarks: 3,
    estimatedDurationMs: 4 * minute,
    context: {
      subjectId: "biology",
      topicIds: ["membranes"],
      specificationRefs: ["3.1.4"],
      skillIds: ["interpretation"]
    },
    status: "active"
  }
];

export async function run() {
  check("exam-focused learner receives exam application as a first-class scheduled activity", () => {
  const result = planFor({
    memory: [
      { id: "secure-card", kind: "flashcard", estimatedDurationMs: 2 * minute, priorityScore: 900, selectionReason: "Secure retrieval." },
      { id: "weak-card", kind: "flashcard", estimatedDurationMs: 2 * minute, priorityScore: 10, selectionReason: "Minor Memory gap." }
    ],
    questions: examBank,
    availability: 18,
    target: 7
  });

  assert.ok(result.scheduledByActivity["exam-question"] >= 1, result);
  assert.ok(result.scheduledByActivity.memory >= 1, result);
  const scheduled = result.sessions.flatMap((session) => session.items);
  assert.ok(scheduled.some((item) => item.id === "exam-question:q-coverage-1"));
  assert.ok(scheduled.every((item) => item.selectionReason.includes("Cross-activity rank")));
  assert.ok(scheduled.some((item) => item.activity === "exam-question" && item.strategicAdjustment > 0));
});

check("strong Memory and weak application are compared without raw-score scale domination", () => {
  const result = planFor({
    memory: [
      { id: "memory-dominant-native-score", kind: "flashcard", estimatedDurationMs: minute, priorityScore: 50_000, selectionReason: "High S/D/U priority." },
      { id: "memory-secure", kind: "flashcard", estimatedDurationMs: minute, priorityScore: 1, selectionReason: "Secure." }
    ],
    questions: examBank,
    availability: 20,
    target: 10,
    examFocusBonus: 0
  });

  const items = result.sessions.flatMap((session) => session.items);
  const memoryTop = items.find((item) => item.id === "memory:memory-dominant-native-score");
  const examItems = items.filter((item) => item.activity === "exam-question");
  assert.ok(memoryTop.nativePriorityScore > 1000);
  assert.ok(memoryTop.priorityScore <= 1);
  assert.ok(examItems.every((item) => item.relativePriority >= 0));
  assert.ok(examItems.every((item) => item.relativePriority <= 1));
  assert.ok(examItems.every((item) => item.strategicAdjustment === 0));
});

check("limited availability stays a hard ceiling and leaves excess work explicitly deferred", () => {
  const result = planFor({
    memory: [
      { id: "a", kind: "flashcard", estimatedDurationMs: 4 * minute, priorityScore: 4, selectionReason: "A." },
      { id: "b", kind: "analysis", estimatedDurationMs: 4 * minute, priorityScore: 3, selectionReason: "B." },
      { id: "c", kind: "flashcard", estimatedDurationMs: 4 * minute, priorityScore: 2, selectionReason: "C." }
    ],
    availability: 6,
    target: 4
  });

  assert.ok(result.estimatedStudyMs <= 6 * minute);
  assert.equal(result.candidateCounts.scheduledItems, 1);
  assert.equal(result.deferred.length, 2);
  assert.equal(result.candidateCounts.deferred, 2);
});

check("the integrated planner places an unfinished essential obligation ahead of a higher-scoring optional item", () => {
  const result = planFor({
    memory: [
      {
        id: "optional-high-score",
        kind: "flashcard",
        estimatedDurationMs: 2 * minute,
        priorityScore: 1000,
        selectionReason: "Optional practice."
      },
      {
        id: "unfinished-essential",
        kind: "analysis",
        estimatedDurationMs: 2 * minute,
        priorityScore: 1,
        futureObligation: true,
        selectionReason: "Carried forward unfinished work."
      }
    ],
    availability: 2,
    target: 2
  });

  const scheduled = result.sessions.flatMap((session) => session.items);
  assert.deepEqual(scheduled.map((item) => item.id), [
    "memory:unfinished-essential"
  ]);
  assert.equal(scheduled[0].futureObligation, true);
  assert.deepEqual(result.deferred.map((item) => item.id), [
    "memory:optional-high-score"
  ]);
  assert.equal(result.deferred[0].reason, "daily-study-budget-exhausted");
});

check("more availability permits additional useful sessions without changing item identity", () => {
  const memory = [1, 2, 3, 4, 5].map((index) => ({
    id: "item-" + index,
    kind: index % 2 ? "flashcard" : "analysis",
    estimatedDurationMs: 4 * minute,
    priorityScore: 6 - index,
    selectionReason: "Synthetic learner workload."
  }));
  const shortDay = planFor({ memory, availability: 5, target: 4 });
  const longerDay = planFor({ memory, availability: 20, target: 4 });

  assert.ok(longerDay.candidateCounts.scheduledItems > shortDay.candidateCounts.scheduledItems);
  assert.ok(longerDay.sessions.length >= shortDay.sessions.length);
  const scheduledIds = longerDay.sessions.flatMap((session) => session.items.map((item) => item.id));
  assert.equal(new Set(scheduledIds).size, scheduledIds.length);
});

check("recovery is recommended only after sustained work when another session follows", () => {
  const result = planFor({
    memory: [1, 2, 3].map((index) => ({
      id: "break-" + index,
      kind: "flashcard",
      estimatedDurationMs: 4 * minute,
      priorityScore: 4 - index,
      selectionReason: "Recovery simulation."
    })),
    availability: 20,
    target: 4,
    breakAfter: 8,
    breakLength: 5
  });

  assert.equal(result.sessions.length, 3);
  assert.deepEqual(result.breaks.map((item) => item.afterSessionIndex), [2]);
  assert.equal(result.breaks[0].recommendedDurationMs, 5 * minute);
});

check("unestimated work remains visible and is never assigned a fabricated duration", () => {
  const result = planFor({
    memory: [
      { id: "timed", kind: "flashcard", estimatedDurationMs: 2 * minute, priorityScore: 4, selectionReason: "Observed pace." },
      { id: "unknown", kind: "analysis", estimatedDurationMs: null, priorityScore: 3, selectionReason: "No repeated exact-item timing." }
    ],
    availability: 10,
    target: 5
  });

  assert.equal(result.candidateCounts.scheduledItems, 1);
  assert.equal(result.unestimated.length, 1);
  assert.equal(result.unestimated[0].sourceId, "unknown");
  assert.equal(result.unestimated[0].reason, "duration-estimate-unavailable");
});

check("session lifecycle preserves first-pass coverage and schedules uncertainty repair in a synthetic learner", () => {
  const plan = planFor({
    memory: [
      { id: "confident", kind: "flashcard", estimatedDurationMs: 2 * minute, priorityScore: 3, selectionReason: "Retrieval." },
      { id: "uncertain", kind: "analysis", estimatedDurationMs: 3 * minute, priorityScore: 2, selectionReason: "Explanation." }
    ],
    availability: 10,
    target: 8
  });
  const firstSession = plan.sessions[0];
  let session = createLearningSession({
    id: "simulation-session",
    planSession: firstSession,
    now: 100
  });
  session = startLearningSession(session, { now: 110 });

  for (const item of firstSession.items) {
    session = recordFirstPassOutcome(session, {
      itemId: item.id,
      outcome: item.id === "memory:uncertain" ? "correct" : "correct",
      confidence: item.id === "memory:uncertain" ? 0.3 : 0.95,
      now: 120
    });
  }

  const progress = getLearningSessionProgress(session);
  assert.equal(progress.firstPassComplete, true);
  assert.equal(session.phase, "repair-sweep");
  assert.deepEqual(session.repairQueue, ["memory:uncertain"]);
});

check("plan generation is deterministic for identical evidence, scope and timestamp", () => {
  const args = {
    memory: [
      { id: "det-a", kind: "flashcard", estimatedDurationMs: 3 * minute, priorityScore: 9, selectionReason: "A." },
      { id: "det-b", kind: "analysis", estimatedDurationMs: 2 * minute, priorityScore: 4, selectionReason: "B." }
    ],
    questions: examBank,
    availability: 12,
    target: 5
  };
  const first = planFor(args);
  const second = planFor(args);
  const signature = (plan) => JSON.stringify(plan.sessions.map((session) => ({
    index: session.index,
    items: session.items.map((item) => ({
      id: item.id,
      priorityScore: item.priorityScore,
      estimatedDurationMs: item.estimatedDurationMs
    }))
  })));
  assert.equal(signature(first), signature(second));
});

  check("the integrated workload envelope dampens recommended capacity uplift when observed days are volatile", () => {
    const memory = Array.from({ length: 6 }, (_, index) => ({
      id: "capacity-sample-" + index,
      kind: "flashcard",
      estimatedDurationMs: 10 * minute,
      priorityScore: 10 - index,
      selectionReason: "Finite practice candidate."
    }));
    const stable = planFor({
      memory,
      availability: 60,
      target: 10,
      historicalDailySamples: [30, 30, 30, 30].map(value => ({ productiveStudyMs: value * minute }))
    });
    const volatile = planFor({
      memory,
      availability: 60,
      target: 10,
      historicalDailySamples: [15, 45, 15, 45].map(value => ({ productiveStudyMs: value * minute }))
    });

    assert.equal(stable.budget.capacityPolicyVersion, 2);
    assert.equal(stable.budget.capacityVariabilityRatio, 0);
    assert.equal(stable.budget.capacityStabilityFactor, 1);
    assert.equal(volatile.budget.capacityVariabilityRatio, 0.5);
    assert.equal(volatile.budget.capacityStabilityFactor, 2 / 3);
    assert.equal(stable.workloadEnvelope.capacityStabilityFactor, 1);
    assert.equal(volatile.workloadEnvelope.capacityStabilityAdjustmentApplied, true);
    assert.equal(stable.workloadEnvelope.hardAvailableMs, 60 * minute);
    assert.equal(volatile.workloadEnvelope.hardAvailableMs, 60 * minute);
    assert.equal(stable.workloadEnvelope.recommendedTargetMs, 36 * minute);
    assert.equal(volatile.workloadEnvelope.recommendedTargetMs, 34 * minute);
    assert.ok(volatile.workloadEnvelope.reasons.some((reason) => /damped by a stability factor/.test(reason)));
  });

  console.log("\nLearning-allocation scenario simulations: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
