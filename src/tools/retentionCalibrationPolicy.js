// Item-local retention calibration from recorded prediction errors.
// This module deliberately does not invent a forgetting curve or alter the
// current Memory SRS. A caller supplies an explicit probability forecast and
// the task/temporal assumptions under which it was made.

export const RETENTION_CALIBRATION_POLICY_VERSION = 1;

export const DEFAULT_RETENTION_CALIBRATION_OPTIONS = Object.freeze({
  minimumEffectiveObservations: 3,
  ewmaAlpha: 0.25,
  learningRate: 0.08,
  maximumLogStep: 0.04,
  minimumIntervalMultiplier: 0.5,
  maximumIntervalMultiplier: 2,
  minimumErrorToAdjust: 0.05,
  maximumTimingDriftMs: 60 * 60 * 1000,
  convergenceTolerance: 0.01,
  historyLimit: 80,
  policyVersion: RETENTION_CALIBRATION_POLICY_VERSION
});

function finite(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new TypeError(field + " must be a finite number.");
  return number;
}

function probability(value, field) {
  const number = finite(value, field);
  if (number < 0 || number > 1) throw new RangeError(field + " must be between 0 and 1.");
  return number;
}

function nonNegativeTime(value, field) {
  const number = finite(value, field);
  if (number < 0) throw new RangeError(field + " must be non-negative.");
  return number;
}

function bounded(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function normalizeOptions(input = {}) {
  const options = { ...DEFAULT_RETENTION_CALIBRATION_OPTIONS, ...(input || {}) };
  options.minimumEffectiveObservations = Math.max(1, Math.floor(finite(
    options.minimumEffectiveObservations, "minimumEffectiveObservations"
  )));
  options.ewmaAlpha = bounded(probability(options.ewmaAlpha, "ewmaAlpha"), 0.01, 1);
  options.learningRate = bounded(finite(options.learningRate, "learningRate"), 0, 0.5);
  options.maximumLogStep = bounded(finite(options.maximumLogStep, "maximumLogStep"), 0, 0.1);
  options.minimumIntervalMultiplier = bounded(finite(
    options.minimumIntervalMultiplier, "minimumIntervalMultiplier"
  ), 0.1, 1);
  options.maximumIntervalMultiplier = bounded(finite(
    options.maximumIntervalMultiplier, "maximumIntervalMultiplier"
  ), 1, 5);
  options.minimumErrorToAdjust = bounded(probability(
    options.minimumErrorToAdjust, "minimumErrorToAdjust"
  ), 0, 1);
  options.maximumTimingDriftMs = Math.max(0, finite(
    options.maximumTimingDriftMs, "maximumTimingDriftMs"
  ));
  options.convergenceTolerance = bounded(finite(
    options.convergenceTolerance, "convergenceTolerance"
  ), 0.0001, 0.1);
  options.historyLimit = Math.max(1, Math.floor(finite(options.historyLimit, "historyLimit")));
  options.policyVersion = Math.max(1, Math.floor(finite(options.policyVersion, "policyVersion")));
  if (options.maximumIntervalMultiplier <= options.minimumIntervalMultiplier) {
    throw new RangeError("maximumIntervalMultiplier must exceed minimumIntervalMultiplier.");
  }
  return options;
}

function normalizeTarget(target) {
  if (!target || typeof target !== "object" || Array.isArray(target)) {
    throw new TypeError("A retention prediction target is required.");
  }
  const kind = String(target.kind || "").trim();
  const id = String(target.id || "").trim();
  if (!kind || !id) throw new TypeError("Retention prediction target requires kind and id.");
  return { kind, id };
}

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

/**
 * Store a forecast at the moment an activity is scheduled.
 * predictedRecallProbability is supplied by the caller; this module does
 * not assume the existing S/D/U state is already a validated probability.
 */
export function createRetentionPrediction({
  id,
  target,
  predictedRecallProbability,
  predictedAt = Date.now(),
  scheduledFor,
  policyVersion = RETENTION_CALIBRATION_POLICY_VERSION,
  modelVersion = "caller-supplied",
  context = {},
  assumptions = {}
} = {}) {
  const predictionId = String(id || "").trim();
  if (!predictionId) throw new TypeError("A retention prediction ID is required.");
  const expectedTime = nonNegativeTime(scheduledFor, "scheduledFor");
  const createdTime = nonNegativeTime(predictedAt, "predictedAt");
  if (expectedTime < createdTime) {
    throw new RangeError("scheduledFor cannot precede predictedAt.");
  }
  return {
    id: predictionId,
    schemaVersion: 1,
    policyVersion: Math.max(1, Math.floor(finite(policyVersion, "policyVersion"))),
    modelVersion: String(modelVersion || "caller-supplied"),
    createdAt: createdTime,
    scheduledFor: expectedTime,
    target: normalizeTarget(target),
    predictedRecallProbability: probability(
      predictedRecallProbability, "predictedRecallProbability"
    ),
    context: {
      subjectId: String(context.subjectId || ""),
      topicIds: Array.isArray(context.topicIds) ? context.topicIds.map(String) : [],
      skillIds: Array.isArray(context.skillIds) ? context.skillIds.map(String) : [],
      activity: String(context.activity || "")
    },
    assumptions: clone(assumptions || {})
  };
}

/**
 * Evaluate an observation against the forecast at its intended time.
 * Late/early observations outside the configured window are retained as
 * non-comparable evidence rather than being mislabelled as prediction errors.
 * observedRecallProbability must be mapped by the activity-specific caller.
 */
export function evaluateRetentionPrediction({
  prediction,
  observedRecallProbability,
  observedAt = Date.now(),
  evidenceWeight,
  evidenceSource = "learner-reported",
  maximumTimingDriftMs = DEFAULT_RETENTION_CALIBRATION_OPTIONS.maximumTimingDriftMs
} = {}) {
  if (!prediction || typeof prediction !== "object" || Array.isArray(prediction)) {
    throw new TypeError("A saved retention prediction is required.");
  }
  const target = normalizeTarget(prediction.target);
  const predicted = probability(
    prediction.predictedRecallProbability, "predictedRecallProbability"
  );
  const scheduledFor = nonNegativeTime(prediction.scheduledFor, "scheduledFor");
  const observedTime = nonNegativeTime(observedAt, "observedAt");
  const weight = probability(evidenceWeight, "evidenceWeight");
  const maximumDrift = Math.max(0, finite(maximumTimingDriftMs, "maximumTimingDriftMs"));
  const drift = observedTime - scheduledFor;
  const comparable = Math.abs(drift) <= maximumDrift;
  const observed = probability(observedRecallProbability, "observedRecallProbability");
  if (!Number.isFinite(weight)) throw new TypeError("evidenceWeight is required and must be between 0 and 1.");

  return {
    schemaVersion: 1,
    predictionId: String(prediction.id || ""),
    policyVersion: Number(prediction.policyVersion) || 1,
    modelVersion: String(prediction.modelVersion || "caller-supplied"),
    target,
    scheduledFor,
    observedAt: observedTime,
    timingDriftMs: drift,
    maximumTimingDriftMs: maximumDrift,
    predictedRecallProbability: predicted,
    observedRecallProbability: observed,
    predictionError: comparable ? observed - predicted : null,
    evidenceWeight: comparable ? weight : 0,
    evidenceSource: String(evidenceSource || "unknown"),
    comparable,
    exclusionReason: comparable ? null : "observation-outside-forecast-time-window"
  };
}

export function createRetentionCalibrationState({
  target,
  intervalMultiplier = 1,
  policyVersion = RETENTION_CALIBRATION_POLICY_VERSION
} = {}) {
  const multiplier = finite(intervalMultiplier, "intervalMultiplier");
  if (multiplier <= 0) throw new RangeError("intervalMultiplier must be positive.");
  return {
    schemaVersion: 1,
    policyVersion: Math.max(1, Math.floor(finite(policyVersion, "policyVersion"))),
    target: normalizeTarget(target),
    intervalMultiplier: multiplier,
    effectiveObservationCount: 0,
    comparableObservationCount: 0,
    calibrationErrorEwma: 0,
    lastUpdatedAt: null,
    processedPredictionIds: [],
    observationHistory: [],
    adjustmentHistory: [],
    convergenceEvents: []
  };
}

/**
 * Apply one weighted prediction error to one target's calibration state.
 * Adjustment begins only after enough comparable, weighted observations.
 * Every observation is retained and each parameter movement is recorded.
 */
export function updateRetentionCalibration(state, evaluation, options = {}) {
  if (!state || typeof state !== "object" || !Array.isArray(state.observationHistory)) {
    throw new TypeError("A retention calibration state is required.");
  }
  if (!evaluation || typeof evaluation !== "object" || Array.isArray(evaluation)) {
    throw new TypeError("A retention prediction evaluation is required.");
  }
  const config = normalizeOptions(options);
  const stateTarget = normalizeTarget(state.target);
  const evaluationTarget = normalizeTarget(evaluation.target);
  if (stateTarget.kind !== evaluationTarget.kind || stateTarget.id !== evaluationTarget.id) {
    throw new Error("A retention observation cannot update a different target.");
  }
  const predictionId = String(evaluation.predictionId || "").trim();
  if (!predictionId) throw new TypeError("An evaluated prediction ID is required.");
  if ((state.processedPredictionIds || []).includes(predictionId)) {
    throw new Error("This retention prediction has already been processed.");
  }

  const reportedError = evaluation.predictionError == null
    ? null
    : finite(evaluation.predictionError, "predictionError");
  const expectedError = Number(evaluation.observedRecallProbability) -
    Number(evaluation.predictedRecallProbability);
  if (reportedError !== null && Math.abs(reportedError - expectedError) > 1e-8) {
    throw new Error("Prediction error must equal observed minus predicted recall probability.");
  }
  const comparable = evaluation.comparable === true && reportedError !== null;
  const calibrationEligible = comparable && Number(evaluation.evidenceWeight) > 0;
  const observedAt = nonNegativeTime(evaluation.observedAt, "observedAt");
  const previousMultiplier = finite(state.intervalMultiplier, "intervalMultiplier");
  if (previousMultiplier <= 0) throw new RangeError("Saved intervalMultiplier must be positive.");

  const next = {
    ...state,
    target: stateTarget,
    processedPredictionIds: [...(state.processedPredictionIds || []), predictionId],
    observationHistory: [...state.observationHistory],
    adjustmentHistory: [...(state.adjustmentHistory || [])],
    convergenceEvents: [...(state.convergenceEvents || [])]
  };

  const entry = {
    predictionId,
    observedAt,
    comparable,
    calibrationEligible,
    exclusionReason: !comparable
      ? String(evaluation.exclusionReason || "observation-outside-forecast-time-window")
      : calibrationEligible ? null : "evidence-weight-is-zero",
    predictedRecallProbability: probability(
      evaluation.predictedRecallProbability, "predictedRecallProbability"
    ),
    observedRecallProbability: probability(
      evaluation.observedRecallProbability, "observedRecallProbability"
    ),
    predictionError: comparable ? reportedError : null,
    evidenceWeight: comparable ? probability(evaluation.evidenceWeight, "evidenceWeight") : 0,
    evidenceSource: String(evaluation.evidenceSource || "unknown"),
    timingDriftMs: finite(evaluation.timingDriftMs, "timingDriftMs"),
    parameterBefore: previousMultiplier,
    parameterAfter: previousMultiplier,
    adjustment: 0,
    applied: false,
    policyVersion: config.policyVersion || RETENTION_CALIBRATION_POLICY_VERSION
  };

  if (!calibrationEligible) {
    next.observationHistory.push(entry);
    next.lastUpdatedAt = observedAt;
    if (next.observationHistory.length > config.historyLimit) {
      next.observationHistory = next.observationHistory.slice(-config.historyLimit);
    }
    return { state: next, evaluation: entry };
  }

  const weight = entry.evidenceWeight;
  const weightedError = bounded(entry.predictionError, -1, 1) * weight;
  const previousEffectiveCount = Math.max(0, Number(state.effectiveObservationCount) || 0);
  const newEffectiveCount = previousEffectiveCount + weight;
  const alpha = config.ewmaAlpha * weight;
  const errorEwma = Number(state.calibrationErrorEwma || 0) +
    alpha * (bounded(entry.predictionError, -1, 1) - Number(state.calibrationErrorEwma || 0));

  next.effectiveObservationCount = newEffectiveCount;
  next.comparableObservationCount = (Number(state.comparableObservationCount) || 0) + 1;
  next.calibrationErrorEwma = errorEwma;

  let updatedMultiplier = previousMultiplier;
  if (newEffectiveCount >= config.minimumEffectiveObservations &&
      Math.abs(errorEwma) >= config.minimumErrorToAdjust &&
      config.learningRate > 0 && config.maximumLogStep > 0) {
    // Positive error means the model underestimated recall: lengthen gradually.
    // Negative error means it overestimated recall: shorten gradually.
    const logStep = bounded(
      config.learningRate * errorEwma,
      -config.maximumLogStep,
      config.maximumLogStep
    );
    updatedMultiplier = bounded(
      previousMultiplier * Math.exp(logStep),
      config.minimumIntervalMultiplier,
      config.maximumIntervalMultiplier
    );
  }

  const adjustment = updatedMultiplier - previousMultiplier;
  entry.parameterAfter = updatedMultiplier;
  entry.adjustment = adjustment;
  entry.applied = Math.abs(adjustment) > 1e-12;
  next.intervalMultiplier = updatedMultiplier;
  next.lastUpdatedAt = observedAt;
  next.observationHistory.push(entry);
  if (next.observationHistory.length > config.historyLimit) {
    next.observationHistory = next.observationHistory.slice(-config.historyLimit);
  }

  if (entry.applied) {
    const adjustmentRecord = {
      predictionId,
      occurredAt: observedAt,
      parameterBefore: previousMultiplier,
      parameterAfter: updatedMultiplier,
      adjustment,
      logStep: Math.log(updatedMultiplier / previousMultiplier),
      calibrationErrorEwma: errorEwma,
      effectiveObservationCount: newEffectiveCount,
      policyVersion: config.policyVersion || RETENTION_CALIBRATION_POLICY_VERSION
    };
    next.adjustmentHistory.push(adjustmentRecord);

    const earlierValues = next.adjustmentHistory
      .filter((record) => record.predictionId !== predictionId)
      .flatMap((record) => [
        { value: Number(record.parameterBefore), predictionId: record.predictionId },
        { value: Number(record.parameterAfter), predictionId: record.predictionId }
      ]);
    const returnedTo = earlierValues.find((record) =>
      Number.isFinite(record.value) &&
      Math.abs(record.value - updatedMultiplier) <= config.convergenceTolerance
    );
    if (returnedTo) {
      next.convergenceEvents.push({
        occurredAt: observedAt,
        predictionId,
        parameterValue: updatedMultiplier,
        revisitedAdjustmentPredictionId: returnedTo.predictionId,
        meaning: "previous-parameter-value-revisited"
      });
    }
  }

  return { state: next, evaluation: entry };
}
