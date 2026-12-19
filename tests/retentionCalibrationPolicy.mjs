import assert from "node:assert/strict";
import {
  RETENTION_CALIBRATION_POLICY_VERSION,
  createRetentionPrediction,
  evaluateRetentionPrediction,
  createRetentionCalibrationState,
  updateRetentionCalibration
} from "../src/tools/retentionCalibrationPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

function prediction(id, probability = 0.8, scheduledFor = 1000) {
  return createRetentionPrediction({
    id,
    target: { kind: "card", id: "card-a" },
    predictedRecallProbability: probability,
    predictedAt: 100,
    scheduledFor,
    policyVersion: RETENTION_CALIBRATION_POLICY_VERSION,
    modelVersion: "synthetic-forecast-v1",
    context: { subjectId: "biology", topicIds: ["transport"], skillIds: ["recall"] },
    assumptions: { basis: "explicit caller forecast", intervalMs: 900 }
  });
}

function observation(id, predicted, observed, {
  scheduledFor = 1000,
  observedAt = scheduledFor,
  evidenceWeight = 1,
  maximumTimingDriftMs = 60 * 60 * 1000,
  evidenceSource = "synthetic-learner"
} = {}) {
  const forecast = prediction(id, predicted, scheduledFor);
  return evaluateRetentionPrediction({
    prediction: forecast,
    observedRecallProbability: observed,
    observedAt,
    evidenceWeight,
    evidenceSource,
    maximumTimingDriftMs
  });
}

export async function run() {
  check("forecast stores prediction time, target, probability, context and assumptions", () => {
  const forecast = prediction("forecast-1", 0.82, 2000);
  assert.equal(forecast.id, "forecast-1");
  assert.equal(forecast.predictedRecallProbability, 0.82);
  assert.equal(forecast.target.id, "card-a");
  assert.equal(forecast.scheduledFor, 2000);
  assert.equal(forecast.context.subjectId, "biology");
  assert.equal(forecast.assumptions.intervalMs, 900);
  assert.equal(forecast.modelVersion, "synthetic-forecast-v1");
});

check("invalid forecast probabilities, timestamps and targets are rejected", () => {
  assert.throws(() => createRetentionPrediction({
    id: "bad-p",
    target: { kind: "card", id: "card-a" },
    predictedRecallProbability: 1.2,
    predictedAt: 10,
    scheduledFor: 20
  }), /between 0 and 1/);
  assert.throws(() => createRetentionPrediction({
    id: "bad-time",
    target: { kind: "card", id: "card-a" },
    predictedRecallProbability: 0.8,
    predictedAt: 20,
    scheduledFor: 10
  }), /cannot precede/);
  assert.throws(() => createRetentionPrediction({
    id: "bad-target",
    target: { kind: "card", id: "" },
    predictedRecallProbability: 0.8,
    predictedAt: 10,
    scheduledFor: 20
  }), /kind and id/);
});

check("observed outcomes are compared with the saved probability at the scheduled time", () => {
  const evaluated = observation("forecast-2", 0.8, 0.4, {
    scheduledFor: 1000,
    observedAt: 1100,
    maximumTimingDriftMs: 200
  });
  assert.equal(evaluated.comparable, true);
  assert.equal(evaluated.predictionError, -0.4);
  assert.equal(evaluated.timingDriftMs, 100);
  assert.equal(evaluated.evidenceWeight, 1);
});

check("late or early retrieval outside the forecast window is retained but excluded from calibration", () => {
  const evaluated = observation("forecast-late", 0.9, 0, {
    scheduledFor: 1000,
    observedAt: 5000,
    maximumTimingDriftMs: 100
  });
  assert.equal(evaluated.comparable, false);
  assert.equal(evaluated.predictionError, null);
  assert.equal(evaluated.evidenceWeight, 0);
  assert.equal(evaluated.exclusionReason, "observation-outside-forecast-time-window");
});

check("one unusual failure cannot change the interval multiplier", () => {
  const start = createRetentionCalibrationState({
    target: { kind: "card", id: "card-a" }
  });
  const update = updateRetentionCalibration(start, observation("one-failure", 0.95, 0));
  assert.equal(update.state.intervalMultiplier, 1);
  assert.equal(update.evaluation.applied, false);
  assert.equal(update.state.effectiveObservationCount, 1);
  assert.equal(update.state.observationHistory.length, 1);
  assert.equal(update.state.adjustmentHistory.length, 0);
});

check("repeated overestimation gradually shortens the item-local interval", () => {
  let state = createRetentionCalibrationState({
    target: { kind: "card", id: "card-a" }
  });
  const multipliers = [];
  for (let index = 1; index <= 8; index += 1) {
    const result = updateRetentionCalibration(
      state,
      observation("over-" + index, 0.9, 0, { evidenceWeight: 1 }),
      { minimumEffectiveObservations: 3 }
    );
    state = result.state;
    multipliers.push(state.intervalMultiplier);
  }
  assert.equal(multipliers[0], 1);
  assert.equal(multipliers[1], 1);
  assert.ok(multipliers[2] < 1);
  assert.ok(multipliers[7] < multipliers[2]);
  assert.ok(multipliers.every((value, index) =>
    index === 0 || value <= multipliers[index - 1]
  ));
  assert.ok(state.intervalMultiplier >= 0.5);
  assert.equal(state.adjustmentHistory.length, 6);
});

check("repeated underestimation lengthens the item-local interval cautiously", () => {
  let state = createRetentionCalibrationState({
    target: { kind: "analysis", id: "analysis-a" }
  });
  for (let index = 1; index <= 8; index += 1) {
    state = updateRetentionCalibration(
      state,
      {
        ...observation("under-" + index, 0.2, 1, { evidenceWeight: 1 }),
        target: { kind: "analysis", id: "analysis-a" }
      },
      { minimumEffectiveObservations: 3 }
    ).state;
  }
  assert.ok(state.intervalMultiplier > 1);
  assert.ok(state.intervalMultiplier <= 2);
});

check("low-quality evidence contributes proportionally and delays calibration", () => {
  let state = createRetentionCalibrationState({
    target: { kind: "card", id: "card-a" }
  });
  for (let index = 1; index <= 5; index += 1) {
    state = updateRetentionCalibration(
      state,
      observation("low-weight-" + index, 0.95, 0, { evidenceWeight: 0.2 })
    ).state;
  }
  assert.equal(state.effectiveObservationCount, 1);
  assert.equal(state.intervalMultiplier, 1);
  assert.equal(state.adjustmentHistory.length, 0);
});

check("each update is bounded and global interval limits are respected", () => {
  let state = createRetentionCalibrationState({
    target: { kind: "card", id: "card-a" },
    intervalMultiplier: 1.98
  });
  for (let index = 1; index <= 12; index += 1) {
    const before = state.intervalMultiplier;
    state = updateRetentionCalibration(
      state,
      observation("bound-" + index, 0.1, 1, { evidenceWeight: 1 }),
      {
        minimumEffectiveObservations: 1,
        learningRate: 0.5,
        maximumLogStep: 0.02,
        maximumIntervalMultiplier: 2
      }
    ).state;
    assert.ok(state.intervalMultiplier <= 2);
    assert.ok(Math.abs(Math.log(state.intervalMultiplier / before)) <= 0.0200001);
  }
});

check("duplicate prediction events and cross-target updates are rejected", () => {
  let state = createRetentionCalibrationState({
    target: { kind: "card", id: "card-a" }
  });
  const evaluated = observation("duplicate-id", 0.9, 0.2);
  state = updateRetentionCalibration(state, evaluated).state;
  assert.throws(() => updateRetentionCalibration(state, evaluated), /already been processed/);
  assert.throws(() => updateRetentionCalibration(
    state,
    { ...evaluated, predictionId: "other-target", target: { kind: "card", id: "card-b" } }
  ), /different target/);
});

check("returning near a previously visited parameter is recorded as possible convergence", () => {
  const base = createRetentionCalibrationState({
    target: { kind: "card", id: "card-a" },
    intervalMultiplier: 1.05
  });
  const state = {
    ...base,
    effectiveObservationCount: 3,
    comparableObservationCount: 3,
    calibrationErrorEwma: 0,
    adjustmentHistory: [{
      predictionId: "earlier-adjustment",
      parameterBefore: 1,
      parameterAfter: 1.04
    }]
  };
  const evaluated = observation("convergence-return", 0.9, 0, { evidenceWeight: 1 });
  const result = updateRetentionCalibration(state, evaluated, {
    minimumEffectiveObservations: 1,
    learningRate: 0.0425,
    ewmaAlpha: 0.25,
    convergenceTolerance: 0.002
  });
  assert.ok(Math.abs(result.state.intervalMultiplier - 1.04) <= 0.002);
  assert.equal(result.state.convergenceEvents.length, 1);
  assert.equal(result.state.convergenceEvents[0].revisitedAdjustmentPredictionId, "earlier-adjustment");
});

check("non-comparable outcomes are stored without moving the parameter", () => {
  let state = createRetentionCalibrationState({
    target: { kind: "card", id: "card-a" }
  });
  const evaluated = observation("outside-window", 0.9, 0, {
    observedAt: 10_000,
    scheduledFor: 1000,
    maximumTimingDriftMs: 10
  });
  const result = updateRetentionCalibration(state, evaluated);
  state = result.state;
  assert.equal(state.intervalMultiplier, 1);
  assert.equal(state.comparableObservationCount, 0);
  assert.equal(state.observationHistory.length, 1);
  assert.equal(state.processedPredictionIds[0], "outside-window");
});

  console.log("\nRetention calibration policy tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
