import assert from "node:assert/strict";
import {
  createRetentionPrediction,
  evaluateRetentionPrediction,
  updateRetentionCalibration,
  createRetentionCalibrationState
} from "../src/tools/retentionCalibrationPolicy.js";
import {
  getRetentionCalibrationState,
  rebuildRetentionCalibrationStates
} from "../src/tools/retentionCalibrationHistory.js";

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

function evaluated(id, targetId, predicted, observed, at) {
  const prediction = createRetentionPrediction({
    id,
    target: { kind: "card", id: targetId },
    predictedRecallProbability: predicted,
    predictedAt: at - 1000,
    scheduledFor: at,
    modelVersion: "memory-exponential-survival-v1",
    policyVersion: 1,
    context: { subjectId: "biology" },
    assumptions: { distribution: "exponential", targetMeaning: "confident retrieval" }
  });
  return evaluateRetentionPrediction({
    prediction,
    observedRecallProbability: observed,
    observedAt: at,
    evidenceWeight: 1,
    evidenceSource: "learner-reported-memory-grade"
  });
}

export async function run() {
  check("calibration history replays item-local adjustments from saved session events", () => {
    const options = {
      minimumEffectiveObservations: 1,
      learningRate: 0.08,
      ewmaAlpha: 0.25,
      maximumLogStep: 0.04
    };
    const target = { kind: "card", id: "card-a" };
    let state = createRetentionCalibrationState({ target });
    const events = [];
    for (const [index, observed] of [0, 0, 1, 0].entries()) {
      const evaluation = evaluated(
        "prediction-" + index,
        target.id,
        0.8,
        observed,
        10000 + index * 10000
      );
      const before = state?.intervalMultiplier ?? 1;
      const result = updateRetentionCalibration(
        state,
        evaluation,
        options
      );
      state = result.state;
      events.push({
        type: "first-pass-outcome-recorded",
        at: evaluation.observedAt,
        retentionEvaluation: evaluation,
        retentionCalibrationOptions: options,
        retentionCalibrationUpdate: {
          parameterBefore: before,
          parameterAfter: state.intervalMultiplier,
          policyVersion: evaluation.policyVersion
        }
      });
    }
    const replay = rebuildRetentionCalibrationStates([{
      id: "session-a",
      events
    }]);
    const rebuilt = getRetentionCalibrationState(replay, target);
    assert.equal(replay.diagnostics.replayedEvaluations, 4);
    assert.equal(replay.diagnostics.snapshotMismatches.length, 0);
    assert.equal(rebuilt.intervalMultiplier, state.intervalMultiplier);
    assert.equal(rebuilt.effectiveObservationCount, state.effectiveObservationCount);
    assert.deepEqual(rebuilt.adjustmentHistory, state.adjustmentHistory);
  });

  check("delayed session writes replay calibration in observation chronology", () => {
    const early = evaluated("chronological-early", "card-a", 0.9, 0, 10000);
    const late = evaluated("chronological-late", "card-a", 0.9, 1, 20000);
    const options = { minimumEffectiveObservations: 3, ewmaAlpha: 0.25 };
    let expected = createRetentionCalibrationState({
      target: { kind: "card", id: "card-a" }
    });
    expected = updateRetentionCalibration(expected, early, options).state;
    expected = updateRetentionCalibration(expected, late, options).state;

    const replay = rebuildRetentionCalibrationStates([{
      id: "delayed-session",
      events: [
        {
          type: "first-pass-outcome-recorded",
          at: 40000,
          retentionEvaluation: late,
          retentionCalibrationOptions: options
        },
        {
          type: "first-pass-outcome-recorded",
          at: 50000,
          retentionEvaluation: early,
          retentionCalibrationOptions: options
        }
      ]
    }]);
    const actual = getRetentionCalibrationState(replay, {
      kind: "card",
      id: "card-a"
    });
    assert.equal(actual.calibrationErrorEwma, expected.calibrationErrorEwma);
    assert.equal(replay.diagnostics.replayedEvaluations, 2);
  });

  check("calibration history remains isolated by target", () => {
    const targetA = evaluated("p-a", "card-a", 0.9, 0, 10000);
    const targetB = evaluated("p-b", "card-b", 0.9, 1, 10000);
    const options = { minimumEffectiveObservations: 1 };
    const replay = rebuildRetentionCalibrationStates([{
      id: "session",
      events: [
        {
          type: "first-pass-outcome-recorded",
          at: 10000,
          retentionEvaluation: targetA,
          retentionCalibrationOptions: options
        },
        {
          type: "first-pass-outcome-recorded",
          at: 10000,
          retentionEvaluation: targetB,
          retentionCalibrationOptions: options
        }
      ]
    }]);
    const a = getRetentionCalibrationState(replay, { kind: "card", id: "card-a" });
    const b = getRetentionCalibrationState(replay, { kind: "card", id: "card-b" });
    assert.equal(a.target.id, "card-a");
    assert.equal(b.target.id, "card-b");
    assert.equal(a.effectiveObservationCount, 1);
    assert.equal(b.effectiveObservationCount, 1);
    assert.notEqual(a.intervalMultiplier, b.intervalMultiplier);
  });

  check("duplicate prediction events are ignored during deterministic replay", () => {
    const evaluation = evaluated("duplicate", "card-a", 0.8, 0.2, 10000);
    const event = {
      type: "first-pass-outcome-recorded",
      at: 10000,
      retentionEvaluation: evaluation,
      retentionCalibrationOptions: { minimumEffectiveObservations: 1 }
    };
    const replay = rebuildRetentionCalibrationStates([
      { id: "session-a", events: [event] },
      { id: "session-b", events: [event] }
    ]);
    assert.equal(replay.diagnostics.replayedEvaluations, 1);
    assert.equal(replay.diagnostics.duplicatePredictions, 1);
  });

  check("malformed or unrelated session events do not create calibration state", () => {
    const replay = rebuildRetentionCalibrationStates([{
      id: "session",
      events: [
        { type: "session-started", at: 1 },
        { type: "first-pass-outcome-recorded", at: 2, itemId: "memory:card-a" },
        { type: "first-pass-outcome-recorded", at: 3, retentionEvaluation: { predictionId: "missing-target" } }
      ]
    }]);
    assert.equal(replay.states.size, 0);
    assert.equal(replay.diagnostics.replayedEvaluations, 0);
  });

  console.log("\nRetention calibration history tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}


if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
