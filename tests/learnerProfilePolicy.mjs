// Regression tests for the current learner-profile heuristic before M1 changes.
import assert from "node:assert/strict";
import {
  createDefaultUserLearningProfile,
  normalizeUserLearningProfile,
  updateUserLearningModel
} from "../src/tools/learnerProfilePolicy.js";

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
function rounded(value) {
  if (Array.isArray(value)) return value.map(rounded);
  if (typeof value === "number") return Number(value.toFixed(10));
  return value;
}

export async function run() {
  const defaults = createDefaultUserLearningProfile(1234);
  check("default learner profile retains all baseline values", defaults, {
    learningSpeedFactor: 1,
    retentionCurveSlope: 1,
    noiseTolerance: 0.65,
    stabilityGainRate: 1,
    forgettingResistance: 1,
    optimalRepetitionRange: [3, 5],
    expectedTrialsToMastery: 5,
    heapSensitivity: 1,
    baseRetentionStrength: 1,
    phaseThresholds: {
      warmingReviews: 2,
      stabilisingReviews: 5,
      stableUncertainty: 0.32,
      masteredStability: 8,
      masteredEasyStreak: 3
    },
    phaseDistributionHistory: {},
    updatedAt: 1234
  });

  check("normalisation supplies omitted defaults", normalizeUserLearningProfile({ updatedAt: 99 }), {
    ...createDefaultUserLearningProfile(0),
    updatedAt: 99
  });
  const partial = normalizeUserLearningProfile({
    learningSpeedFactor: 1.4,
    phaseThresholds: { warmingReviews: 3, customThreshold: 7 },
    phaseDistributionHistory: { warming: 4 },
    customFlag: "retained"
  }, createDefaultUserLearningProfile(42));
  check("normalisation deep-merges profile threshold and history maps", partial.phaseThresholds, {
    warmingReviews: 3, stabilisingReviews: 5, stableUncertainty: 0.32,
    masteredStability: 8, masteredEasyStreak: 3, customThreshold: 7
  });
  check("normalisation retains existing phase counts", partial.phaseDistributionHistory, { warming: 4 });
  check("normalisation preserves unrelated profile fields", partial.customFlag, "retained");
  check("normalisation preserves a valid learner factor", partial.learningSpeedFactor, 1.4);

  const extreme = normalizeUserLearningProfile({
    learningSpeedFactor: 99,
    retentionCurveSlope: -10,
    noiseTolerance: -10,
    stabilityGainRate: 99,
    forgettingResistance: -10,
    expectedTrialsToMastery: 99,
    heapSensitivity: 99,
    baseRetentionStrength: -10,
    optimalRepetitionRange: [99, -10]
  }, createDefaultUserLearningProfile(7));
  check("normalisation clamps all scalar profile bounds", [
    extreme.learningSpeedFactor, extreme.retentionCurveSlope, extreme.noiseTolerance,
    extreme.stabilityGainRate, extreme.forgettingResistance, extreme.expectedTrialsToMastery,
    extreme.heapSensitivity, extreme.baseRetentionStrength
  ], [1.8, 0.5, 0.25, 1.8, 0.5, 12, 1.8, 0.5]);
  check("normalisation repairs an inverted repetition range after clamping", extreme.optimalRepetitionRange, [8, 9]);
  check("non-array repetition ranges fall back to defaults", normalizeUserLearningProfile({
    optimalRepetitionRange: "invalid"
  }, createDefaultUserLearningProfile(8)).optimalRepetitionRange, [3, 5]);
  const invalidNumbers = normalizeUserLearningProfile({
    learningSpeedFactor: "not-a-number",
    expectedTrialsToMastery: null
  }, createDefaultUserLearningProfile(8));
  check("invalid numeric profile values retain existing minimum fallback", [
    invalidNumbers.learningSpeedFactor, invalidNumbers.expectedTrialsToMastery
  ], [0.45, 2]);

  const easyInput = {
    learningSpeedFactor: 1,
    stabilityGainRate: 1,
    forgettingResistance: 1,
    noiseTolerance: 0.65,
    expectedTrialsToMastery: 5,
    heapSensitivity: 1,
    phaseDistributionHistory: { stable: 2 }
  };
  const easyBefore = structuredClone(easyInput);
  const easy = updateUserLearningModel(easyInput, {
    previousMemoryState: { S: 2, expectedTime: 4, reviewCount: 2 },
    updatedMemoryState: { S: 3, reviewCount: 4, L_phase: "stable" },
    grade: "easy",
    responseTimeMs: 1000,
    heapSize: 5,
    updatedAt: 12345
  });
  check("successful early retrieval moves current learner factors as expected", rounded([
    easy.learningSpeedFactor, easy.stabilityGainRate, easy.forgettingResistance,
    easy.noiseTolerance, easy.expectedTrialsToMastery, easy.heapSensitivity,
    easy.optimalRepetitionRange, easy.phaseDistributionHistory.stable, easy.updatedAt
  ]), [1.0144, 1.0084, 1.0048, 0.659, 4.9, 0.99, [4, 7], 3, 12345]);
  approx("successful profile update recalculates uncertainty threshold", easy.phaseThresholds.stableUncertainty, 0.3518);
  approx("successful profile update recalculates mastery stability threshold", easy.phaseThresholds.masteredStability, 6.94);
  check("profile update does not mutate its input", easyInput, easyBefore);

  const failedProfile = updateUserLearningModel({}, {
    previousMemoryState: { S: 4, expectedTime: 4, reviewCount: 5 },
    updatedMemoryState: { S: 4, reviewCount: 6, L_phase: "stabilising" },
    grade: "didnt_know",
    responseTimeMs: 9000,
    heapSize: 120,
    updatedAt: 12345
  });
  check("repeated failure follows the existing conservative learner-factor path", rounded([
    failedProfile.learningSpeedFactor, failedProfile.stabilityGainRate, failedProfile.forgettingResistance,
    failedProfile.noiseTolerance, failedProfile.expectedTrialsToMastery, failedProfile.heapSensitivity,
    failedProfile.phaseDistributionHistory.stabilising
  ]), [0.992, 0.9944, 0.994, 0.647, 5.3, 1.01, 1]);
  check("failed retrieval preserves its supplied event timestamp", failedProfile.updatedAt, 12345);

  const uncertain = updateUserLearningModel({}, {
    previousMemoryState: { S: 1, expectedTime: 4, reviewCount: 3 },
    updatedMemoryState: { S: 2, reviewCount: 4, L_phase: "warming" },
    grade: "kinda",
    responseTimeMs: 4000,
    heapSize: 20,
    updatedAt: 12345
  });
  check("partial retrieval retains the current neutral-speed and noise path", rounded([
    uncertain.learningSpeedFactor, uncertain.stabilityGainRate, uncertain.forgettingResistance,
    uncertain.noiseTolerance, uncertain.expectedTrialsToMastery, uncertain.heapSensitivity,
    uncertain.phaseDistributionHistory.warming
  ]), [1, 1.0084, 1, 0.653, 5.1, 1, 1]);

  const queueUpdate = (heapSize) => updateUserLearningModel({}, {
    updatedMemoryState: { reviewCount: 1, L_phase: "new" },
    grade: "kinda", heapSize, updatedAt: 1
  });
  check("heap sensitivity uses the strict low-queue threshold", [
    queueUpdate(19).heapSensitivity, queueUpdate(20).heapSensitivity
  ], [0.99, 1]);
  check("heap sensitivity uses the strict high-queue threshold", [
    queueUpdate(100).heapSensitivity, queueUpdate(101).heapSensitivity
  ], [1, 1.01]);

  console.log("\nLearner profile regression tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await run();
  if (result.failed > 0) process.exit(1);
}
