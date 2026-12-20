// Regression tests for current Memory policies before M1 changes.
import assert from "node:assert/strict";
import {
  DEFAULT_MEMORY_PHASE_THRESHOLDS,
  getUserLearningPhase,
  getPhaseMultiplier,
  getAdaptiveWeights,
  computeMemoryPriority,
  explainMemoryPriority,
  MEMORY_PRIORITY_POLICY_VERSION,
  selectLearningRoutePolicy,
  updateCardMemoryState,
  shouldReinsertReviewedCard
} from "../src/tools/memoryPolicy.js";

let passed = 0;
let failed = 0;
function check(name, actual, expected) {
  try {
    assert.deepEqual(actual, expected);
    passed += 1;
    console.log("[PASS] " + name);
  } catch (error) {
    failed += 1;
    console.error("[FAIL] " + name + ": " + error.message);
  }
}
function approx(name, actual, expected, epsilon = 1e-10) {
  check(name, Math.abs(actual - expected) <= epsilon, true);
}

export async function run() {
  check("unreviewed item is new", getUserLearningPhase({ reviewCount: 0 }), "new");
  check("first two reviews remain warming by default", getUserLearningPhase({ reviewCount: 2 }), "warming");
  check("early mixed outcomes enter stabilising", getUserLearningPhase({
    reviewCount: 3, recentGrades: ["easy", "kinda"], U: 0.5
  }), "stabilising");
  check("high uncertainty prevents stable classification", getUserLearningPhase({
    reviewCount: 8, recentGrades: ["easy", "easy", "easy"], easyStreak: 2, U: 0.7
  }), "stabilising");
  check("consistent easy outcomes can become stable", getUserLearningPhase({
    reviewCount: 8, recentGrades: ["easy", "easy", "easy"], easyStreak: 2, U: 0.2, S: 3
  }), "stable");
  check("mastery requires stability, easy streak and low uncertainty", getUserLearningPhase({
    reviewCount: 8, recentGrades: ["easy", "easy", "easy"], easyStreak: 3, U: 0.2, S: 8
  }), "mastered");
  check("phase can be read from a wrapped card", getUserLearningPhase({
    memoryState: { reviewCount: 1 }
  }), "warming");
  check("custom phase thresholds are respected", getUserLearningPhase(
    { reviewCount: 1 },
    { phaseThresholds: { ...DEFAULT_MEMORY_PHASE_THRESHOLDS, warmingReviews: 0 } }
  ), "stabilising");

  check("phase multipliers retain the current table", [
    getPhaseMultiplier("new"), getPhaseMultiplier("warming"), getPhaseMultiplier("stabilising"),
    getPhaseMultiplier("stable"), getPhaseMultiplier("mastered"), getPhaseMultiplier("unknown")
  ], [0.45, 0.85, 1.1, 1.35, 0.9, 1]);
  const weights = getAdaptiveWeights({
    learningSpeedFactor: 1, stabilityGainRate: 1, forgettingResistance: 1, heapSensitivity: 1
  }, "warming", 0);
  check("adaptive weights expose all current fields", Object.keys(weights).sort(), [
    "alphaEffective", "betaEffective", "gammaEffective", "heapFactor", "intervalScale", "phaseMultiplier"
  ]);
  approx("warming alpha uses current coefficient", weights.alphaEffective, 0.25 * 0.85);
  approx("warming beta uses current coefficient", weights.betaEffective, 0.2 * 0.85);
  approx("warming gamma uses current coefficient", weights.gammaEffective, 0.2 * 0.85);
  approx("empty heap keeps unit scaling", weights.intervalScale, 1);
  approx("profile weights are bounded", getAdaptiveWeights({
    learningSpeedFactor: 99, stabilityGainRate: 99, forgettingResistance: 0, heapSensitivity: 0
  }, "stable", 0).alphaEffective, 0.25 * 1.8 * 1.35 * 1.8);

  // Item-level S/D/U transition: these values pin the existing formula before M1.
  const initialMemory = {
    S: 2, D: 1, U: 0.4, expectedTime: 4, reviewCount: 2,
    consistency: 0.7, avgTime: 4, timeVariance: 0.5, confidence: 0.8,
    recentGrades: ["easy"], easyStreak: 1, interval: 0.2
  };
  const fixedWeights = {
    alphaEffective: 0.25, betaEffective: 0.2, gammaEffective: 0.2,
    intervalScale: 1
  };
  const attempt = (grade) => updateCardMemoryState(
    initialMemory,
    { grade, responseTimeMs: 4000, confidence: null, phase: "stabilising", weights: fixedWeights },
    1_000_000_000
  );
  const easyUpdate = attempt("easy");
  approx("easy retrieval increases S under the existing rule", easyUpdate.S, 2.16);
  approx("easy retrieval reduces D under the existing rule", easyUpdate.D, 0.9);
  approx("easy retrieval updates uncertainty from consistency and response speed", easyUpdate.U, 0.532);
  approx("early easy retrieval uses the current 1.05 interval multiplier", easyUpdate.interval, 1.62);
  approx("next review includes the current uncertainty factor", easyUpdate.nextReview, 1_125_075_404.8, 1e-5);
  approx("response-time average follows the existing 80/20 update", easyUpdate.avgTime, 4);
  approx("response-time variance is updated", easyUpdate.timeVariance, 0.4);
  approx("easy retrieval raises confidence", easyUpdate.confidence, 0.845);
  check("easy retrieval advances review count and streak", [easyUpdate.reviewCount, easyUpdate.easyStreak], [3, 2]);
  check("easy retrieval appends grade and classifies the new phase", [easyUpdate.recentGrades, easyUpdate.L_phase], [["easy", "easy"], "stabilising"]);

  const partialUpdate = attempt("kinda");
  approx("partial recall weakens S slightly", partialUpdate.S, 1.985);
  approx("partial recall increases D", partialUpdate.D, 1.05);
  approx("partial recall updates U", partialUpdate.U, 0.537);
  approx("partial recall produces the current early interval", partialUpdate.interval, 1.344677419354839);
  approx("partial recall lowers confidence", partialUpdate.confidence, 0.785);

  const failedUpdate = attempt("didnt_know");
  approx("failed retrieval reduces S", failedUpdate.S, 1.66);
  approx("failed retrieval increases D", failedUpdate.D, 1.1);
  approx("failed retrieval raises uncertainty", failedUpdate.U, 0.542);
  approx("failed retrieval uses the current 0.9 early interval multiplier", failedUpdate.interval, 0.93375);
  approx("failed retrieval lowers confidence", failedUpdate.confidence, 0.725);
  check("non-easy outcome resets easy streak", failedUpdate.easyStreak, 0);

  const lateUpdate = updateCardMemoryState(
    { ...initialMemory, reviewCount: 3 },
    { grade: "easy", responseTimeMs: 4000, phase: "stabilising", weights: fixedWeights },
    1_000_000_000
  );
  approx("later reviews use the performance-sensitive interval multiplier", lateUpdate.interval, 2.16);

  const fastUpdate = updateCardMemoryState(
    initialMemory,
    { grade: "easy", responseTimeMs: 1000, phase: "stabilising", weights: fixedWeights },
    1_000_000_000
  );
  const slowUpdate = updateCardMemoryState(
    initialMemory,
    { grade: "easy", responseTimeMs: 16000, phase: "stabilising", weights: fixedWeights },
    1_000_000_000
  );
  check("faster response strengthens the S update", fastUpdate.S > easyUpdate.S, true);
  check("slower response weakens the S update", slowUpdate.S < easyUpdate.S, true);
  check("S/D/U transition does not mutate source memory state", initialMemory, {
    S: 2, D: 1, U: 0.4, expectedTime: 4, reviewCount: 2,
    consistency: 0.7, avgTime: 4, timeVariance: 0.5, confidence: 0.8,
    recentGrades: ["easy"], easyStreak: 1, interval: 0.2
  });

  const now = 1_000_000_000;
  approx("due item priority uses uncertainty and warming boost",
    computeMemoryPriority({ U: 0.5, nextReview: now }, now, null, { phase: "warming", heapSize: 0 }),
    1 + 0.5 * 0.8 + 0.45);
  approx("one-day overdue item receives one day of priority",
    computeMemoryPriority({ U: 0.5, nextReview: now - 86400000 }, now, null, { phase: "stable", heapSize: 0 }),
    1 + 1 + 0.5 * 0.8);
  approx("new item without next review is comparable to due item",
    computeMemoryPriority({ U: 0.5 }, now, null, { phase: "stable", heapSize: 0 }),
    1 + 0.5 * 0.8);
  approx("highest quote priority adds eight points",
    computeMemoryPriority({ U: 0.5, nextReview: now }, now, 5, { phase: "stable", heapSize: 0 }),
    1 + 0.5 * 0.8 + 8);
  approx("heap size dampens priority by square-root logarithmic factor",
    computeMemoryPriority({ U: 0.5, nextReview: now }, now, null, { phase: "stable", heapSize: 8 }),
    (1 + 0.5 * 0.8) / Math.sqrt(Math.log(9)));
  approx("uncertainty is clamped to the unit interval",
    computeMemoryPriority({ U: 4, nextReview: now }, now, null, { phase: "stable", heapSize: 0 }),
    1.8);

  const priorityBreakdown = explainMemoryPriority(
    { U: 0.5, nextReview: now - 2 * 86400000 },
    now,
    4,
    { phase: "warming", heapSize: 8 }
  );
  approx("explainable Memory priority exactly matches the live score",
    priorityBreakdown.score,
    computeMemoryPriority({ U: 0.5, nextReview: now - 2 * 86400000 }, now, 4, { phase: "warming", heapSize: 8 }));
  approx("Memory factor contributions sum to the final score",
    priorityBreakdown.factors.reduce((sum, factor) => sum + factor.contribution, 0),
    priorityBreakdown.score);
  check("Memory priority breakdown records its version and numerical inputs", [
    priorityBreakdown.policyVersion, priorityBreakdown.inputs.overdueDays,
    priorityBreakdown.inputs.uncertainty, priorityBreakdown.inputs.phase,
    priorityBreakdown.inputs.importance, priorityBreakdown.inputs.heapSize
  ], [MEMORY_PRIORITY_POLICY_VERSION, 2, 0.5, "warming", 4, 8]);

  check("small queues use global priority route", selectLearningRoutePolicy({
    heapSize: 19, startType: "cold_start", systemState: { newCardRatio: 0.9, clusterEntropy: 2 }
  }), {
    mode: "global_srs", startType: "cold_start", heapConstruction: "global",
    samplingStrategy: "priority", aggressiveness: 0.25, interleaveRate: 0.05
  });
  check("large diverse cold-start queues use rapid sweep", selectLearningRoutePolicy({
    heapSize: 80, startType: "cold_start", systemState: { clusterEntropy: 1.01 }
  }).mode, "rapid_sweep");
  check("cold-start queues with many new cards use focused block", selectLearningRoutePolicy({
    heapSize: 40, startType: "cold_start", systemState: { newCardRatio: 0.36 }
  }).mode, "focused_block");
  check("warm-start failure signals select repair cycle", selectLearningRoutePolicy({
    heapSize: 40, startType: "warm_start", systemState: { recentFailureRate: 0.19 }
  }).mode, "repair_cycle");
  check("high mastery and low uncertainty select global SRS", selectLearningRoutePolicy({
    heapSize: 40, startType: "warm_start", systemState: { masteryRatio: 0.56, avgUncertainty: 0.41 }
  }).mode, "global_srs");
  check("unclassified middle state falls back to focused block", selectLearningRoutePolicy({
    heapSize: 40, startType: "warm_start", systemState: {}
  }).mode, "focused_block");
  check("cold-start new-card ratio strictly above 0.35 selects aggressive focused block", selectLearningRoutePolicy({
    heapSize: 40, startType: "cold_start", systemState: { newCardRatio: 0.36 }
  }).aggressiveness, 0.72);
  check("cold-start new-card ratio exactly 0.35 does not take the aggressive branch", selectLearningRoutePolicy({
    heapSize: 40, startType: "cold_start", systemState: { newCardRatio: 0.35 }
  }).aggressiveness, 0.58);
  check("warm-start new-card ratio exactly 0.6 does not take the aggressive branch", selectLearningRoutePolicy({
    heapSize: 40, startType: "warm_start", systemState: { newCardRatio: 0.6 }
  }).aggressiveness, 0.58);
  check("rapid-sweep entropy threshold is strict", selectLearningRoutePolicy({
    heapSize: 80, startType: "cold_start", systemState: { clusterEntropy: 1 }
  }).mode, "focused_block");
  check("repair-cycle thresholds are strict", selectLearningRoutePolicy({
    heapSize: 40, startType: "warm_start",
    systemState: { decayingMasteredRatio: 0.08, recentFailureRate: 0.18, instabilityScore: 0.95 }
  }).mode, "focused_block");

  const card = (U) => ({ memoryState: { U } });
  check("missing memory state is never reinserted", shouldReinsertReviewedCard({}, "didnt_know", { mode: "global_srs" }), false);
  check("manual heap never reinserts, even after failure", shouldReinsertReviewedCard(card(1), "didnt_know", { mode: "manual_heap" }), false);
  check("Scheduler-scoped items never reinsert; Scheduler owns bounded repair", shouldReinsertReviewedCard(
    card(1), "didnt_know", { mode: "global_srs", schedulerScopedItem: true }
  ), false);
  check("failed retrieval is reinserted in adaptive routes", shouldReinsertReviewedCard(card(0.9), "didnt_know", { mode: "rapid_sweep" }), true);
  check("rapid sweep does not reinsert easy low-uncertainty cards", shouldReinsertReviewedCard(card(0.65), "easy", { mode: "rapid_sweep" }), false);
  check("rapid sweep reinserts easy high-uncertainty cards", shouldReinsertReviewedCard(card(0.651), "easy", { mode: "rapid_sweep" }), true);
  check("repair cycle retains exact uncertainty threshold boundary", shouldReinsertReviewedCard(card(0.42), "easy", { mode: "repair_cycle" }), false);
  check("repair cycle reinserts above its uncertainty threshold", shouldReinsertReviewedCard(card(0.421), "easy", { mode: "repair_cycle" }), true);
  check("focused block reinserts easy cards before block completion", shouldReinsertReviewedCard(card(0.1), "easy", { mode: "focused_block" }, { focusedBlockComplete: false }), true);
  check("focused block stops reinserting easy cards after block completion", shouldReinsertReviewedCard(card(0.1), "easy", { mode: "focused_block" }, { focusedBlockComplete: true }), false);
  check("focused block always reinserts non-easy cards", shouldReinsertReviewedCard(card(0.1), "kinda", { mode: "focused_block" }, { focusedBlockComplete: true }), true);
  check("global SRS currently reinserts even easy cards", shouldReinsertReviewedCard(card(0.1), "easy", { mode: "global_srs" }), true);

  console.log("\nMemory policy regression tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await run();
  if (result.failed > 0) process.exit(1);
}
