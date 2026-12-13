// Regression tests for current Memory policies before M1 changes.
import assert from "node:assert/strict";
import {
  DEFAULT_MEMORY_PHASE_THRESHOLDS,
  getUserLearningPhase,
  getPhaseMultiplier,
  getAdaptiveWeights,
  computeMemoryPriority,
  selectLearningRoutePolicy,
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
