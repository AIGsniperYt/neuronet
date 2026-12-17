import assert from "node:assert/strict";
import {
  resolveDailyStudyBudget,
  buildMicroSessionPlan,
  resolveRecoveryBreak
} from "../src/tools/microSessionPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  const minute = 60 * 1000;

  check("self-reported availability is the hard ceiling and history is a soft anchor", () => {
    const budget = resolveDailyStudyBudget({
      selfReportedAvailableMs: 60 * minute,
      historicalDailySamples: [30, 40, 50, 60].map(value => ({ productiveStudyMs: value * minute })),
      stretchRatio: 0.25
    });
    assert.equal(budget.selfReportedAvailableMs, 60 * minute);
    assert.equal(budget.historicalMedianMs, 45 * minute);
    assert.equal(budget.historicalMedianAbsoluteDeviationMs, 10 * minute);
    assert.equal(budget.capacityVariabilityRatio, 10 / 45);
    assert.equal(budget.capacityStabilityFactor, 1 / (1 + 10 / 45));
    assert.equal(budget.effectiveStretchRatio, 0.25 / (1 + 10 / 45));
    assert.equal(budget.suggestedStudyMs, Math.round((45 + 15 * (0.25 / (1 + 10 / 45))) * minute));
    assert.equal(budget.basis, "reported-availability-with-observed-capacity");
  });

  check("thin history does not pretend to know typical capacity", () => {
    const budget = resolveDailyStudyBudget({
      selfReportedAvailableMs: 25 * minute,
      historicalDailySamples: [10, 30].map(value => value * minute)
    });
    assert.equal(budget.suggestedStudyMs, 25 * minute);
    assert.equal(budget.confidence, "self-reported");
  });

  check("without a self-report, enough history can provide a provisional target", () => {
    const budget = resolveDailyStudyBudget({
      historicalDailySamples: [20, 30, 40, 50].map(value => value * minute)
    });
    assert.equal(budget.suggestedStudyMs, 35 * minute);
    assert.equal(budget.basis, "observed-capacity");
  });

  check("volatile observed days dampen the discretionary uplift above the historical median", () => {
    const budget = resolveDailyStudyBudget({
      selfReportedAvailableMs: 60 * minute,
      historicalDailySamples: [15, 45, 15, 45].map(value => value * minute),
      stretchRatio: 0.2
    });
    assert.equal(budget.capacityPolicyVersion, 2);
    assert.equal(budget.historicalMedianMs, 30 * minute);
    assert.equal(budget.historicalMedianAbsoluteDeviationMs, 15 * minute);
    assert.equal(budget.capacityVariabilityRatio, 0.5);
    assert.equal(budget.capacityStabilityFactor, 2 / 3);
    assert.equal(budget.effectiveStretchRatio, 0.2 * 2 / 3);
    assert.equal(budget.suggestedStudyMs, 34 * minute);
  });

  check("one extreme day does not distort the robust capacity variability estimate", () => {
    const budget = resolveDailyStudyBudget({
      selfReportedAvailableMs: 60 * minute,
      historicalDailySamples: [30, 30, 30, 180].map(value => value * minute),
      stretchRatio: 0.2
    });
    assert.equal(budget.historicalMedianMs, 30 * minute);
    assert.equal(budget.historicalMedianAbsoluteDeviationMs, 0);
    assert.equal(budget.capacityVariabilityRatio, 0);
    assert.equal(budget.capacityStabilityFactor, 1);
    assert.equal(budget.suggestedStudyMs, 36 * minute);
  });

  check("a sustained higher-capacity history gradually raises the recommendation", () => {
    const earlier = resolveDailyStudyBudget({
      selfReportedAvailableMs: 60 * minute,
      historicalDailySamples: [20, 30, 40, 50].map(value => value * minute)
    });
    const later = resolveDailyStudyBudget({
      selfReportedAvailableMs: 60 * minute,
      historicalDailySamples: [40, 50, 60, 70].map(value => value * minute)
    });
    assert.ok(later.suggestedStudyMs > earlier.suggestedStudyMs);
    assert.ok(later.historicalMedianMs > earlier.historicalMedianMs);
    assert.ok(later.suggestedStudyMs <= 60 * minute);
  });

  check("reported availability below the historical median remains the hard ceiling under variability", () => {
    const budget = resolveDailyStudyBudget({
      selfReportedAvailableMs: 20 * minute,
      historicalDailySamples: [15, 45, 15, 45].map(value => value * minute)
    });
    assert.equal(budget.historicalMedianMs, 30 * minute);
    assert.equal(budget.capacityStabilityFactor, 2 / 3);
    assert.equal(budget.suggestedStudyMs, 20 * minute);
  });

  check("mixed flashcard and exam-question candidates form small ordered sessions", () => {
    const plan = buildMicroSessionPlan({
      dailyStudyBudgetMs: 23 * minute,
      sessionTargetMs: 12 * minute,
      maxContinuousStudyMs: 12 * minute,
      recoveryBreakMs: 5 * minute,
      candidates: [
        { id: "card-a", kind: "flashcard", estimatedDurationMs: 6 * minute, priorityScore: 4, selectionReason: "Due retrieval." },
        { id: "question-b", kind: "exam-question", estimatedDurationMs: 7 * minute, priorityScore: 3, selectionReason: "Weak application skill." },
        { id: "card-c", kind: "flashcard", estimatedDurationMs: 5 * minute, priorityScore: 2 },
        { id: "question-d", kind: "exam-question", estimatedDurationMs: 5 * minute, priorityScore: 1 }
      ]
    });
    assert.equal(plan.scheduledItemCount, 4);
    assert.equal(plan.sessions.length, 3);
    assert.deepEqual(plan.sessions[0].items.map(item => item.id), ["card-a"]);
    assert.deepEqual(plan.sessions[1].items.map(item => item.id), ["question-b", "card-c"]);
    assert.equal(plan.breaks.length, 1);
    assert.equal(plan.breaks[0].afterSessionIndex, 2);
    assert.equal(plan.estimatedStudyMs, 23 * minute);
  });

  check("session allocation preserves upstream decision order when candidate scores tie", () => {
    const plan = buildMicroSessionPlan({
      dailyStudyBudgetMs: 10 * minute,
      sessionTargetMs: 10 * minute,
      candidates: [
        {
          id: "lower-fit-rank",
          estimatedDurationMs: minute,
          priorityScore: 45,
          decisionOrder: 1,
          dueAt: 1000
        },
        {
          id: "best-fit-rank",
          estimatedDurationMs: minute,
          priorityScore: 45,
          decisionOrder: 0,
          dueAt: 9000
        }
      ]
    });
    assert.deepEqual(plan.sessions[0].items.map((item) => item.id), [
      "best-fit-rank",
      "lower-fit-rank"
    ]);
    assert.deepEqual(plan.sessions[0].items.map((item) => item.decisionOrder), [0, 1]);
  });

  check("essential floor work is allocated before discretionary work without disturbing priority within either tier", () => {
    const plan = buildMicroSessionPlan({
      dailyStudyBudgetMs: 4 * minute,
      sessionTargetMs: 2 * minute,
      candidates: [
        {
          id: "optional-high-score",
          estimatedDurationMs: 2 * minute,
          priorityScore: 1000
        },
        {
          id: "unfinished-obligation",
          estimatedDurationMs: 2 * minute,
          priorityScore: 1,
          futureObligation: true
        },
        {
          id: "explicit-essential",
          estimatedDurationMs: 2 * minute,
          priorityScore: 2,
          essential: true
        }
      ]
    });

    const scheduled = plan.sessions.flatMap((session) => session.items);
    assert.deepEqual(scheduled.map((item) => item.id), [
      "explicit-essential",
      "unfinished-obligation"
    ]);
    assert.ok(scheduled.every((item) => item.essential === true));
    assert.equal(scheduled[1].futureObligation, true);
    assert.deepEqual(plan.deferred.map((item) => item.id), ["optional-high-score"]);
    assert.equal(plan.deferred[0].essential, false);
  });

  check("session allocation preserves the numerical decision trace for each selected activity", () => {
    const decisionInputs = {
      model: "exam-question-selection",
      policyVersion: 1,
      recentScoreRatio: 0.5,
      factors: [{ code: "recent-mark-loss", contribution: 15 }]
    };
    const plan = buildMicroSessionPlan({
      dailyStudyBudgetMs: 10 * minute,
      sessionTargetMs: 10 * minute,
      candidates: [{
        id: "exam-question:trace",
        activity: "exam-question",
        kind: "exam-question",
        estimatedDurationMs: 3 * minute,
        priorityScore: 15,
        reasons: [{ code: "recent-mark-loss", label: "Recent marks", contribution: 15, rawContribution: 15 }],
        decisionInputs
      }]
    });
    const item = plan.sessions[0].items[0];
    assert.deepEqual(item.decisionInputs, decisionInputs);
    assert.equal(item.priorityReasons[0].rawContribution, 15);
  });

  check("oversized item may form its own session when it fits the daily budget", () => {
    const plan = buildMicroSessionPlan({
      dailyStudyBudgetMs: 20 * minute,
      sessionTargetMs: 10 * minute,
      candidates: [{ id: "long-question", kind: "exam-question", estimatedDurationMs: 15 * minute }]
    });
    assert.equal(plan.sessions.length, 1);
    assert.equal(plan.sessions[0].overTarget, true);
  });

  check("items beyond the daily budget are deferred with an explicit reason", () => {
    const plan = buildMicroSessionPlan({
      dailyStudyBudgetMs: 5 * minute,
      sessionTargetMs: 5 * minute,
      candidates: [
        { id: "first", estimatedDurationMs: 4 * minute, priorityScore: 2 },
        { id: "second", estimatedDurationMs: 3 * minute, priorityScore: 1 }
      ]
    });
    assert.equal(plan.scheduledItemCount, 1);
    assert.equal(plan.deferred.length, 1);
    assert.equal(plan.deferred[0].id, "second");
    assert.equal(plan.deferred[0].reason, "daily-study-budget-exhausted");
    assert.equal(plan.deferred[0].priorityScore, 1);
    assert.equal(plan.deferred[0].estimatedDurationMs, 3 * minute);
  });

  check("duplicates are removed and invalid-duration items are not scheduled", () => {
    const plan = buildMicroSessionPlan({
      dailyStudyBudgetMs: 10 * minute,
      sessionTargetMs: 10 * minute,
      candidates: [
        { id: "same", estimatedDurationMs: 2 * minute },
        { id: "same", estimatedDurationMs: 3 * minute },
        { id: "unknown-time", estimatedDurationMs: null }
      ]
    });
    assert.equal(plan.scheduledItemCount, 1);
  });

  check("recovery can be overridden and the override is recorded", () => {
    assert.deepEqual(resolveRecoveryBreak({ recommended: true }), {
      action: "take-break", overrideRecorded: false
    });
    assert.deepEqual(resolveRecoveryBreak({ recommended: true, override: "continue" }), {
      action: "continue", overrideRecorded: true
    });
    assert.deepEqual(resolveRecoveryBreak({ recommended: false, override: "continue" }), {
      action: "continue", overrideRecorded: false
    });
  });

  console.log("\nMicro-session policy tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
