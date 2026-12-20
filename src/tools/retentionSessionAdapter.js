// Pure bridge between Memory evidence, the experimental recall predictor
// and item-local prediction-error calibration. It does not touch live SRS.

import { predictMemoryRecallProbability } from "./retentionPredictionModel.js";
import {
  DEFAULT_RETENTION_CALIBRATION_OPTIONS,
  evaluateRetentionPrediction,
  updateRetentionCalibration,
  createRetentionCalibrationState
} from "./retentionCalibrationPolicy.js";

function normalizeTarget(item, evidence) {
  if (!item || item.activity !== "memory") return null;
  const id = String(item.targetId || "").trim();
  if (!id) return null;
  const evidenceKind = String(evidence?.target?.kind || "");
  const itemKind = item.kind === "flashcard" ? "card" :
    item.kind === "analysis" ? "analysis" : evidenceKind;
  const kind = ["card", "analysis", "quote"].includes(evidenceKind)
    ? evidenceKind
    : itemKind;
  if (!kind) return null;
  if (evidence?.target?.id && String(evidence.target.id) !== id) {
    throw new TypeError("Memory evidence target does not match the scheduled item.");
  }
  return { kind, id };
}

function observedOutcome(evidence) {
  const grade = String(evidence?.outcome?.grade || "");
  if (grade === "easy") return { probability: 1, weight: 1 };
  if (grade === "kinda") return { probability: 0.5, weight: 0.5 };
  if (grade === "didnt_know") return { probability: 0, weight: 1 };
  return null;
}

function predictionContextMatchesEvidence(prediction, evidence) {
  const assumptions = prediction?.assumptions || {};
  const context = prediction?.context || {};
  const has = (record, key) => Object.prototype.hasOwnProperty.call(record, key);
  const evidenceSubjectId = String(evidence?.context?.subjectId || "");
  const evidenceActionType = String(evidence?.action?.type || "retrieval");

  const forecastHasSubject = has(assumptions, "contextSubjectId") || has(context, "subjectId");
  if (forecastHasSubject) {
    const forecastSubjectId = has(assumptions, "contextSubjectId")
      ? String(assumptions.contextSubjectId || "")
      : String(context.subjectId || "");
    if (forecastSubjectId !== evidenceSubjectId) return false;
  }

  const forecastHasAction = has(assumptions, "contextActionType") || has(context, "actionType");
  if (forecastHasAction) {
    const forecastActionType = has(assumptions, "contextActionType")
      ? String(assumptions.contextActionType || "retrieval")
      : String(context.actionType || "retrieval");
    if (forecastActionType !== evidenceActionType) return false;
  }
  return true;
}

function unavailablePrediction(target, evidence, id, reason, intervalMultiplier) {
  return {
    id,
    available: false,
    reason,
    modelVersion: "memory-exponential-survival-v1",
    target,
    predictedAt: Number(evidence?.occurredAt) || Date.now(),
    scheduledFor: Number.isFinite(Number(evidence?.memoryAfter?.nextReview))
      ? Number(evidence.memoryAfter.nextReview)
      : null,
    intervalMultiplier
  };
}

/**
 * Evaluate the last due-time forecast (if one is pending), update the target's
 * calibration state, then forecast the target's next SRS-proposed retrieval.
 *
 * The next-review timestamp is read from Memory's recorded post-attempt state.
 * The model output is audit/prediction only: it never changes that SRS timestamp.
 */
export function processMemoryRetentionAttempt({
  item,
  evidence,
  memoryEvidence = [],
  previousPrediction = null,
  calibrationState = null,
  calibrationOptions = DEFAULT_RETENTION_CALIBRATION_OPTIONS,
  predictorOptions = {},
  predictionId = null
} = {}) {
  const target = normalizeTarget(item, evidence);
  if (!target) return null;
  if (!Array.isArray(memoryEvidence)) {
    throw new TypeError("memoryEvidence must be an array.");
  }

  const options = { ...calibrationOptions };
  let nextCalibrationState = calibrationState || createRetentionCalibrationState({ target });
  let retentionEvaluation = null;
  let retentionCalibrationUpdate = null;

  const observed = observedOutcome(evidence);
  const previousMatches = previousPrediction?.available === true &&
    previousPrediction.target?.kind === target.kind &&
    previousPrediction.target?.id === target.id;
  if (previousMatches && observed) {
    const evaluation = evaluateRetentionPrediction({
      prediction: previousPrediction,
      observedRecallProbability: observed.probability,
      observedAt: Number(evidence.occurredAt) || Date.now(),
      evidenceWeight: observed.weight,
      evidenceSource: "learner-reported-memory-grade",
      maximumTimingDriftMs: options.maximumTimingDriftMs
    });
    retentionEvaluation = predictionContextMatchesEvidence(previousPrediction, evidence)
      ? evaluation
      : {
          ...evaluation,
          comparable: false,
          predictionError: null,
          exclusionReason: "retrieval-context-changed"
        };
    const update = updateRetentionCalibration(
      nextCalibrationState,
      retentionEvaluation,
      options
    );
    nextCalibrationState = update.state;
    retentionCalibrationUpdate = {
      parameterBefore: update.evaluation.parameterBefore,
      parameterAfter: update.evaluation.parameterAfter,
      adjustment: update.evaluation.adjustment,
      applied: update.evaluation.applied,
      calibrationErrorEwma: update.state.calibrationErrorEwma,
      effectiveObservationCount: update.state.effectiveObservationCount,
      policyVersion: update.evaluation.policyVersion,
      exclusionReason: update.evaluation.exclusionReason
    };
  }

  const forecastAt = Number(evidence?.occurredAt);
  const nextReviewAt = Number(evidence?.memoryAfter?.nextReview);
  const id = String(predictionId || (
    "retention-prediction:" + target.kind + ":" + target.id + ":" +
    String(evidence?.id || evidence?.attemptId || forecastAt)
  ));
  let retentionPrediction;
  if (!Number.isFinite(forecastAt) || !Number.isFinite(nextReviewAt) || nextReviewAt <= forecastAt) {
    retentionPrediction = unavailablePrediction(
      target,
      evidence,
      id,
      "next-review-time-unavailable",
      nextCalibrationState.intervalMultiplier
    );
  } else {
    const forecast = predictMemoryRecallProbability({
      target,
      evidence: memoryEvidence,
      predictedAt: forecastAt,
      scheduledFor: nextReviewAt,
      intervalMultiplier: nextCalibrationState.intervalMultiplier,
      context: {
        subjectId: String(evidence?.context?.subjectId || ""),
        actionType: String(evidence?.action?.type || "retrieval")
      },
      options: predictorOptions
    });
    retentionPrediction = { ...forecast, id };
  }

  return {
    target,
    retentionPrediction,
    retentionEvaluation,
    retentionCalibrationOptions: options,
    retentionCalibrationUpdate,
    calibrationState: nextCalibrationState
  };
}
