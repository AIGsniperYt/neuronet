import assert from "node:assert/strict";
import { processMemoryRetentionAttempt } from "../src/tools/retentionSessionAdapter.js";
import {
  DEFAULT_RETENTION_CALIBRATION_OPTIONS,
  createRetentionCalibrationState,
  createRetentionPrediction,
  evaluateRetentionPrediction,
  updateRetentionCalibration
} from "../src/tools/retentionCalibrationPolicy.js";
import { predictMemoryRecallProbability } from "../src/tools/retentionPredictionModel.js";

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

const day = 86400000;
const target = { kind: "card", id: "card-a" };

function memoryEvidence(id, grade, occurredAt, {
  nextReview = null,
  subjectId = "biology",
  actionType = "retrieval"
} = {}) {
  return {
    id,
    sessionId: "session-" + id,
    occurredAt,
    target: { ...target },
    action: { type: actionType },
    outcome: { grade },
    memoryAfter: { nextReview },
    context: { subjectId, studyMode: "retrieval" }
  };
}

function previousEvaluation(id, at) {
  const prediction = createRetentionPrediction({
    id,
    target,
    predictedRecallProbability: 0.2,
    predictedAt: at - 1000,
    scheduledFor: at,
    modelVersion: "memory-exponential-survival-v1",
    policyVersion: 1,
    context: { subjectId: "biology" },
    assumptions: { targetMeaning: "confident retrieval" }
  });
  return evaluateRetentionPrediction({
    prediction,
    observedRecallProbability: 1,
    observedAt: at,
    evidenceWeight: 1,
    evidenceSource: "learner-reported-memory-grade"
  });
}

export async function run() {
  check("a real Memory attempt evaluates one pending forecast and tunes the next prediction only", () => {
    let calibrationState = createRetentionCalibrationState({ target });
    for (const at of [day, 2 * day]) {
      const evaluation = previousEvaluation("warmup-" + at, at);
      calibrationState = updateRetentionCalibration(
        calibrationState,
        evaluation,
        DEFAULT_RETENTION_CALIBRATION_OPTIONS
      ).state;
    }
    assert.equal(calibrationState.effectiveObservationCount, 2);
    assert.equal(calibrationState.intervalMultiplier, 1);

    const occurredAt = 12 * day + 2000;
    const currentEvidence = memoryEvidence("attempt-current", "easy", occurredAt, {
      nextReview: 20 * day
    });
    const history = [
      memoryEvidence("history-a", "easy", 1000),
      memoryEvidence("history-b", "easy", day + 1000),
      memoryEvidence("history-c", "didnt_know", 3 * day + 1000),
      memoryEvidence("history-d", "easy", 10 * day + 1000),
      memoryEvidence("history-e", "easy", 11 * day)
    ];
    const evidence = [...history, currentEvidence];
    const pending = {
      ...createRetentionPrediction({
      id: "pending-forecast",
      target,
      predictedRecallProbability: 0.2,
      predictedAt: occurredAt - 2000,
      scheduledFor: occurredAt - 1000,
      modelVersion: "memory-exponential-survival-v1",
      policyVersion: 1,
      context: { subjectId: "biology" },
      assumptions: { targetMeaning: "confident retrieval" }
      }),
      available: true
    };

    const transition = processMemoryRetentionAttempt({
      item: { id: "memory:card-a", targetId: "card-a", activity: "memory", kind: "flashcard" },
      evidence: currentEvidence,
      memoryEvidence: evidence,
      previousPrediction: pending,
      calibrationState
    });

    assert.equal(transition.retentionEvaluation.predictionId, "pending-forecast");
    assert.equal(transition.retentionEvaluation.predictionError, 0.8);
    assert.equal(transition.retentionEvaluation.comparable, true);
    assert.equal(transition.retentionCalibrationUpdate.applied, true);
    assert.ok(transition.calibrationState.intervalMultiplier > 1);
    assert.equal(transition.retentionPrediction.available, true);
    assert.equal(transition.retentionPrediction.intervalMultiplier,
      transition.calibrationState.intervalMultiplier);
    assert.ok(transition.retentionPrediction.scheduledFor > occurredAt);

    const baseForecast = predictMemoryRecallProbability({
      target,
      evidence,
      predictedAt: occurredAt,
      scheduledFor: 20 * day,
      intervalMultiplier: 1,
      context: { subjectId: "biology", actionType: "retrieval" }
    });
    assert.ok(
      transition.retentionPrediction.predictedRecallProbability >
      baseForecast.predictedRecallProbability
    );
    assert.equal(
      transition.retentionCalibrationUpdate.parameterAfter,
      transition.retentionPrediction.intervalMultiplier
    );
  });

  check("partial Memory retrieval is mapped with provisional probability and lower evidence weight", () => {
    const occurredAt = 5 * day;
    const evidence = memoryEvidence("attempt-partial", "kinda", occurredAt, {
      nextReview: 8 * day
    });
    const pending = {
      ...createRetentionPrediction({
      id: "pending-partial",
      target,
      predictedRecallProbability: 0.8,
      predictedAt: occurredAt - 1000,
      scheduledFor: occurredAt,
      modelVersion: "memory-exponential-survival-v1",
      policyVersion: 1
      }),
      available: true
    };
    const transition = processMemoryRetentionAttempt({
      item: { id: "memory:card-a", targetId: "card-a", activity: "memory", kind: "flashcard" },
      evidence,
      memoryEvidence: [evidence],
      previousPrediction: pending,
      calibrationState: createRetentionCalibrationState({ target })
    });
    assert.equal(transition.retentionEvaluation.observedRecallProbability, 0.5);
    assert.equal(transition.retentionEvaluation.evidenceWeight, 0.5);
    assert.equal(transition.retentionPrediction.available, false);
    assert.equal(transition.retentionPrediction.reason, "no-confident-retrieval-anchor");
  });

  check("a forecast from a different retrieval context is preserved but not calibrated", () => {
    const occurredAt = 12 * day;
    const currentEvidence = memoryEvidence("attempt-context-changed", "easy", occurredAt, {
      nextReview: 16 * day,
      subjectId: "chemistry"
    });
    const pending = {
      ...createRetentionPrediction({
        id: "pending-different-context",
        target,
        predictedRecallProbability: 0.2,
        predictedAt: occurredAt - 2000,
        scheduledFor: occurredAt - 1000,
        modelVersion: "memory-exponential-survival-v1",
        policyVersion: 1,
        context: { subjectId: "biology" },
        assumptions: { contextActionType: "retrieval" }
      }),
      available: true
    };
    const state = createRetentionCalibrationState({ target });
    const transition = processMemoryRetentionAttempt({
      item: { id: "memory:card-a", targetId: "card-a", activity: "memory", kind: "flashcard" },
      evidence: currentEvidence,
      memoryEvidence: [currentEvidence],
      previousPrediction: pending,
      calibrationState: state
    });

    assert.equal(transition.retentionEvaluation.comparable, false);
    assert.equal(transition.retentionEvaluation.predictionError, null);
    assert.equal(transition.retentionEvaluation.exclusionReason, "retrieval-context-changed");
    assert.equal(transition.retentionCalibrationUpdate.applied, false);
    assert.equal(transition.calibrationState.intervalMultiplier, 1);
    assert.ok(transition.calibrationState.processedPredictionIds.includes("pending-different-context"));
  });

  check("exam activity never enters the Memory retention adapter", () => {
    const transition = processMemoryRetentionAttempt({
      item: {
        id: "exam-question:question-a",
        targetId: "question-a",
        activity: "exam-question",
        kind: "exam-question"
      },
      evidence: {
        id: "exam-attempt",
        target: { kind: "exam-question", id: "question-a" },
        outcome: { awardedMarks: 2, availableMarks: 3 }
      }
    });
    assert.equal(transition, null);
  });

  console.log("\nRetention session adapter tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
