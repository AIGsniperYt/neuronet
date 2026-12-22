// Interpretable baseline model for confident Memory retrieval over time.
//
// The model treats a confident "easy" retrieval as right-censored survival
// evidence (the learner still recalled at that elapsed interval). A subsequent
// "kinda" or "didnt_know" is interval-censored evidence that confident recall
// was lost sometime after the last confident retrieval and before the failure
// observation. Repeated failures in the same interval are not counted as new
// independent forgetting events.
//
// This is a deliberately simple exponential-survival baseline, not a claim
// that forgetting has a constant hazard or that self-rated grades are ground
// truth. It is pure, deterministic, inspectable and NOT connected to live SRS.

export const MEMORY_RETENTION_MODEL_VERSION = "memory-exponential-survival-v1";
export const MEMORY_RETENTION_MODEL_POLICY_VERSION = 1;
export const MEMORY_RETENTION_POSTERIOR_POLICY_VERSION = 1;
export const MEMORY_RETENTION_POSTERIOR_GRID_POINTS = 320;
export const MEMORY_RETENTION_POSTERIOR_MIN_EFFECTIVE_OBSERVATIONS = 3;
export const MEMORY_RETENTION_POSTERIOR_PRIOR_LOG_SIGMA = 0.7;
export const MEMORY_RETENTION_POSTERIOR_PARTIAL_RECALL_WEIGHT = 0.5;
export const DEFAULT_MEMORY_RETENTION_MODEL_OPTIONS = Object.freeze({
  minimumGapMs: 1000,
  partialRecallWeight: 0.5,
  minimumPooledEffectiveObservations: 3,
  priorLogSigma: 0.7,
  gridPoints: 320,
  refinementIterations: 64
});

const LOG_TWO = Math.log(2);
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

function finite(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new TypeError(field + " must be finite.");
  return number;
}

function probability(value, field) {
  const number = finite(value, field);
  if (number < 0 || number > 1) throw new RangeError(field + " must be between 0 and 1.");
  return number;
}

function normalizeTarget(target) {
  if (!target || typeof target !== "object" || Array.isArray(target)) {
    throw new TypeError("A Memory retention target is required.");
  }
  const kind = String(target.kind || "").trim();
  const id = String(target.id || "").trim();
  if (!kind || !id) throw new TypeError("A Memory retention target requires kind and id.");
  return { kind, id };
}

function normalizeOptions(input = {}) {
  const options = { ...DEFAULT_MEMORY_RETENTION_MODEL_OPTIONS, ...(input || {}) };
  options.minimumGapMs = Math.max(0, finite(options.minimumGapMs, "minimumGapMs"));
  options.partialRecallWeight = probability(options.partialRecallWeight, "partialRecallWeight");
  options.minimumPooledEffectiveObservations = Math.max(
    1,
    Math.floor(finite(options.minimumPooledEffectiveObservations, "minimumPooledEffectiveObservations"))
  );
  options.priorLogSigma = Math.max(0.05, finite(options.priorLogSigma, "priorLogSigma"));
  options.gridPoints = Math.max(80, Math.min(1200, Math.floor(finite(options.gridPoints, "gridPoints"))));
  options.refinementIterations = Math.max(20, Math.min(160, Math.floor(finite(options.refinementIterations, "refinementIterations"))));
  return options;
}

function gradeOf(record) {
  return String(record?.outcome?.grade || "");
}

function evidenceTime(record) {
  const value = Number(record?.occurredAt);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function evidenceId(record, index) {
  return String(record?.id || record?.attemptId || ("evidence-" + index));
}

/**
 * Build independent retrieval-interval observations from Memory attempt events.
 *
 * A first failure before any confident ("easy") retrieval has no known start
 * boundary and is deliberately excluded. After a failure, additional failures
 * in the same unresolved interval are also excluded until another confident
 * retrieval establishes a new anchor.
 */
export function buildMemoryRecallObservations(evidence = [], options = {}) {
  if (!Array.isArray(evidence)) throw new TypeError("evidence must be an array.");
  const config = normalizeOptions(options);
  const groups = new Map();
  const exclusions = {
    invalidTarget: 0,
    invalidTimestamp: 0,
    unsupportedGrade: 0,
    noPriorConfidentRetrieval: 0,
    repeatedFailureInSameInterval: 0,
    tooShortInterval: 0
  };

  evidence.forEach((record, index) => {
    const kind = String(record?.target?.kind || "").trim();
    const id = String(record?.target?.id || record?.targetId || "").trim();
    if (!kind || !id) {
      exclusions.invalidTarget += 1;
      return;
    }
    const occurredAt = evidenceTime(record);
    if (occurredAt === null) {
      exclusions.invalidTimestamp += 1;
      return;
    }
    const grade = gradeOf(record);
    if (!["easy", "kinda", "didnt_know"].includes(grade)) {
      exclusions.unsupportedGrade += 1;
      return;
    }
    const actionType = String(record?.action?.type || "retrieval");
    const context = {
      subjectId: String(record?.context?.subjectId || ""),
      deckId: String(record?.context?.deckId || ""),
      studyMode: String(record?.context?.studyMode || "")
    };
    const key = JSON.stringify([kind, id, context.subjectId, actionType]);
    const rows = groups.get(key) || [];
    rows.push({
      id: evidenceId(record, index),
      target: { kind, id },
      occurredAt,
      grade,
      actionType,
      context
    });
    groups.set(key, rows);
  });

  const observations = [];
  for (const rows of groups.values()) {
    rows.sort((left, right) =>
      left.occurredAt - right.occurredAt || left.id.localeCompare(right.id)
    );
    let lastConfident = null;
    let failureSinceAnchor = false;

    for (const row of rows) {
      if (row.grade === "easy") {
        // Only a clean confident retrieval cycle contributes right-censored
        // evidence. If a failure was already observed since the previous easy
        // retrieval, do not bridge across it and mislabel the interval as
        // uninterrupted successful retention.
        if (lastConfident && !failureSinceAnchor) {
          const durationMs = row.occurredAt - lastConfident.occurredAt;
          if (durationMs < config.minimumGapMs) {
            exclusions.tooShortInterval += 1;
          } else {
            observations.push({
              id: "retention-observation:" + row.target.kind + ":" + row.target.id + ":" +
                lastConfident.id + ":" + row.id,
              target: { ...row.target },
              type: "right-censored",
              durationMs,
              weight: 1,
              fromEvidenceId: lastConfident.id,
              toEvidenceId: row.id,
              fromAt: lastConfident.occurredAt,
              observedAt: row.occurredAt,
              context: { ...row.context },
              actionType: row.actionType
            });
          }
        }
        lastConfident = row;
        failureSinceAnchor = false;
        continue;
      }

      if (!lastConfident) {
        exclusions.noPriorConfidentRetrieval += 1;
        continue;
      }
      if (failureSinceAnchor) {
        exclusions.repeatedFailureInSameInterval += 1;
        continue;
      }

      const upperBoundMs = row.occurredAt - lastConfident.occurredAt;
      if (upperBoundMs < config.minimumGapMs) {
        exclusions.tooShortInterval += 1;
        failureSinceAnchor = true;
        continue;
      }
      observations.push({
        id: "retention-observation:" + row.target.kind + ":" + row.target.id + ":" +
          lastConfident.id + ":" + row.id,
        target: { ...row.target },
        type: "interval-censored-failure",
        lowerBoundMs: 0,
        upperBoundMs,
        weight: row.grade === "kinda" ? config.partialRecallWeight : 1,
        failureGrade: row.grade,
        fromEvidenceId: lastConfident.id,
        toEvidenceId: row.id,
        fromAt: lastConfident.occurredAt,
        observedAt: row.occurredAt,
        context: { ...row.context },
        actionType: row.actionType
      });
      failureSinceAnchor = true;
    }
  }

  observations.sort((left, right) =>
    left.observedAt - right.observedAt || left.id.localeCompare(right.id)
  );
  return {
    schemaVersion: 1,
    modelVersion: MEMORY_RETENTION_MODEL_VERSION,
    options: {
      minimumGapMs: config.minimumGapMs,
      partialRecallWeight: config.partialRecallWeight
    },
    observations,
    exclusions,
    evidenceCount: evidence.length,
    observationCount: observations.length
  };
}

function logOneMinusExpNegative(value) {
  // Stable log(1 - exp(-x)) for x > 0.
  if (!(value > 0)) return Number.NEGATIVE_INFINITY;
  return value <= LOG_TWO
    ? Math.log(-Math.expm1(-value))
    : Math.log1p(-Math.exp(-value));
}

function normalizeObservation(observation, index) {
  if (!observation || typeof observation !== "object" || Array.isArray(observation)) {
    throw new TypeError("Observations must be objects.");
  }
  const weight = probability(observation.weight ?? 1, "observations[" + index + "].weight");
  if (weight <= 0) return null;
  const id = String(observation.id || "").trim();
  if (observation.type === "right-censored") {
    const durationMs = finite(observation.durationMs, "observations[" + index + "].durationMs");
    if (durationMs <= 0) throw new RangeError("Right-censored duration must be positive.");
    return { id, type: observation.type, durationMs, weight };
  }
  if (observation.type === "interval-censored-failure") {
    const lowerBoundMs = finite(observation.lowerBoundMs ?? 0, "observations[" + index + "].lowerBoundMs");
    const upperBoundMs = finite(observation.upperBoundMs, "observations[" + index + "].upperBoundMs");
    if (lowerBoundMs < 0 || upperBoundMs <= lowerBoundMs) {
      throw new RangeError("An interval-censored failure needs 0 <= lowerBoundMs < upperBoundMs.");
    }
    return { id, type: observation.type, lowerBoundMs, upperBoundMs, weight };
  }
  throw new TypeError("Unsupported retention observation type: " + String(observation.type));
}

function logLikelihood(logRate, observations) {
  const rate = Math.exp(logRate);
  if (!Number.isFinite(rate) || rate <= 0) return Number.NEGATIVE_INFINITY;
  let total = 0;
  for (const observation of observations) {
    if (observation.type === "right-censored") {
      total -= observation.weight * rate * observation.durationMs;
      continue;
    }
    const width = observation.upperBoundMs - observation.lowerBoundMs;
    const x = rate * width;
    const contribution = -rate * observation.lowerBoundMs + logOneMinusExpNegative(x);
    if (!Number.isFinite(contribution)) return Number.NEGATIVE_INFINITY;
    total += observation.weight * contribution;
  }
  return total;
}

function optimiseLogRate(observations, {
  priorRate = null,
  priorLogSigma = 0.7,
  gridPoints = 320,
  refinementIterations = 64
} = {}) {
  const durations = observations.flatMap((observation) =>
    observation.type === "right-censored"
      ? [observation.durationMs]
      : [observation.lowerBoundMs, observation.upperBoundMs]
  ).filter((value) => value > 0);
  if (!durations.length) return null;

  const minimumDuration = Math.min(...durations);
  const maximumDuration = Math.max(...durations);
  let lower = Math.log(1 / (maximumDuration * 1e6));
  let upper = Math.log(100 / minimumDuration);
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || upper <= lower) return null;
  const priorLogRate = priorRate == null ? null : Math.log(priorRate);
  const objective = (logRate) => {
    const likelihood = logLikelihood(logRate, observations);
    if (!Number.isFinite(likelihood)) return likelihood;
    if (priorLogRate === null) return likelihood;
    const deviation = (logRate - priorLogRate) / priorLogSigma;
    return likelihood - 0.5 * deviation * deviation;
  };

  let bestIndex = -1;
  let bestValue = Number.NEGATIVE_INFINITY;
  const values = [];
  for (let index = 0; index < gridPoints; index += 1) {
    const x = lower + (upper - lower) * index / (gridPoints - 1);
    const value = objective(x);
    values.push(value);
    if (value > bestValue) {
      bestValue = value;
      bestIndex = index;
    }
  }
  if (bestIndex < 0 || !Number.isFinite(bestValue)) return null;

  const step = (upper - lower) / (gridPoints - 1);
  lower = Math.max(lower, lower + step * (bestIndex - 1));
  upper = Math.min(upper, lower + step * 2);
  // Golden-section maximisation in log-rate space.
  const ratio = (Math.sqrt(5) - 1) / 2;
  let left = upper - ratio * (upper - lower);
  let right = lower + ratio * (upper - lower);
  let leftValue = objective(left);
  let rightValue = objective(right);
  for (let i = 0; i < refinementIterations; i += 1) {
    if (leftValue > rightValue) {
      upper = right;
      right = left;
      rightValue = leftValue;
      left = upper - ratio * (upper - lower);
      leftValue = objective(left);
    } else {
      lower = left;
      left = right;
      leftValue = rightValue;
      right = lower + ratio * (upper - lower);
      rightValue = objective(right);
    }
  }
  const logRate = (lower + upper) / 2;
  const ratePerMs = Math.exp(logRate);
  return Number.isFinite(ratePerMs) && ratePerMs > 0
    ? { ratePerMs, logRate, logPosterior: objective(logRate) }
    : null;
}

/**
 * Fit a constant-hazard exponential survival curve.
 *
 * Right-censored observations contribute S(t); interval-censored failures
 * contribute S(L)-S(R). A target-specific fit can be regularised toward a
 * pooled model by a log-normal prior on its hazard rate. The pooled model is
 * only fitted when there is evidence of both continued recall and failure.
 */
export function fitExponentialRecallModel(observations = [], options = {}) {
  if (!Array.isArray(observations)) throw new TypeError("observations must be an array.");
  const config = normalizeOptions(options);
  const rows = observations.map(normalizeObservation).filter(Boolean);
  const right = rows.filter((row) => row.type === "right-censored");
  const failures = rows.filter((row) => row.type === "interval-censored-failure");
  const effectiveWeight = rows.reduce((sum, row) => sum + row.weight, 0);
  const priorModel = options.priorModel || null;

  if (priorModel && rows.length === 0) {
    return {
      ...priorModel,
      fitScope: "pooled-prior",
      localObservationCount: 0,
      localEffectiveWeight: 0
    };
  }
  if (!priorModel && (
    effectiveWeight < config.minimumPooledEffectiveObservations ||
    right.length === 0 ||
    failures.length === 0
  )) {
    return null;
  }
  if (priorModel && effectiveWeight <= 0) return { ...priorModel, fitScope: "pooled-prior" };

  const optimum = optimiseLogRate(rows, {
    priorRate: priorModel?.ratePerMs ?? null,
    priorLogSigma: config.priorLogSigma,
    gridPoints: config.gridPoints,
    refinementIterations: config.refinementIterations
  });
  if (!optimum) return priorModel
    ? { ...priorModel, fitScope: "pooled-prior", localObservationCount: rows.length, localEffectiveWeight: effectiveWeight }
    : null;

  const source = priorModel ? "target-shrunk-to-pooled" : "pooled";
  const evidenceLevel = effectiveWeight >= 20 ? "high"
    : effectiveWeight >= 8 ? "moderate"
      : "low";
  return {
    schemaVersion: 1,
    modelVersion: MEMORY_RETENTION_MODEL_VERSION,
    policyVersion: MEMORY_RETENTION_MODEL_POLICY_VERSION,
    distribution: "exponential",
    hazardAssumption: "constant-within-the-fitted-context",
    ratePerMs: optimum.ratePerMs,
    medianRecallTimeMs: LOG_TWO / optimum.ratePerMs,
    halfLifeMs: LOG_TWO / optimum.ratePerMs,
    logLikelihoodOrPosterior: optimum.logPosterior,
    fitScope: source,
    evidenceLevel,
    observationCount: rows.length,
    effectiveObservationWeight: effectiveWeight,
    rightCensoredCount: right.length,
    intervalFailureCount: failures.length,
    observationReferences: [...new Set(rows.map((row) => row.id).filter(Boolean))],
    priorObservationReferences: priorModel?.observationReferences || [],
    priorRatePerMs: priorModel?.ratePerMs ?? null,
    priorLogSigma: priorModel ? config.priorLogSigma : null,
    options: {
      minimumPooledEffectiveObservations: config.minimumPooledEffectiveObservations,
      partialRecallWeight: config.partialRecallWeight,
      priorLogSigma: config.priorLogSigma
    }
  };
}

/**
 * Forecast the probability of a confident Memory retrieval at scheduledFor.
 * A prior confident retrieval is required to establish the elapsed interval.
 * No probability is fabricated when there is not yet enough pooled evidence.
 */
export function predictMemoryRecallProbability({
  target,
  evidence = [],
  predictedAt = Date.now(),
  scheduledFor,
  intervalMultiplier = 1,
  context = {},
  options = {}
} = {}) {
  const requestedTarget = normalizeTarget(target);
  const forecastAt = finite(predictedAt, "predictedAt");
  const forecastFor = finite(scheduledFor, "scheduledFor");
  const calibrationMultiplier = finite(intervalMultiplier, "intervalMultiplier");
  if (forecastAt < 0 || forecastFor < forecastAt) {
    throw new RangeError("scheduledFor must not precede predictedAt.");
  }
  if (calibrationMultiplier < 0.5 || calibrationMultiplier > 2) {
    throw new RangeError("intervalMultiplier must be between 0.5 and 2.");
  }
  if (!Array.isArray(evidence)) throw new TypeError("evidence must be an array.");
  const config = normalizeOptions(options);
  // Only information available at forecast time may influence the model.
  // Future attempts are reserved for later evaluation, never leaked backwards.
  const evidenceAtForecast = evidence.filter((record) => {
    const occurredAt = evidenceTime(record);
    return occurredAt !== null && occurredAt <= forecastAt;
  });
  const bundle = buildMemoryRecallObservations(evidenceAtForecast, config);
  const targetContextRecord = evidenceAtForecast
    .filter((record) =>
      String(record?.target?.kind || "") === requestedTarget.kind &&
      String(record?.target?.id || record?.targetId || "") === requestedTarget.id &&
      evidenceTime(record) !== null &&
      evidenceTime(record) <= forecastAt
    )
    .slice()
    .sort((left, right) => evidenceTime(right) - evidenceTime(left))[0] || null;
  const contextSubjectId = String(context.subjectId || targetContextRecord?.context?.subjectId || "");
  const contextActionType = String(context.actionType || targetContextRecord?.action?.type || "retrieval");
  const targetObservations = bundle.observations.filter((row) =>
    row.target.kind === requestedTarget.kind &&
    row.target.id === requestedTarget.id &&
    (!contextSubjectId || row.context.subjectId === contextSubjectId) &&
    (!contextActionType || row.actionType === contextActionType)
  );
  const targetEvidence = evidenceAtForecast
    .filter((record) =>
      String(record?.target?.kind || "") === requestedTarget.kind &&
      String(record?.target?.id || record?.targetId || "") === requestedTarget.id &&
      gradeOf(record) === "easy" &&
      evidenceTime(record) !== null &&
      evidenceTime(record) <= forecastAt &&
      (!contextSubjectId || String(record?.context?.subjectId || "") === contextSubjectId) &&
      (!contextActionType || String(record?.action?.type || "retrieval") === contextActionType)
    )
    .slice()
    .sort((left, right) => evidenceTime(right) - evidenceTime(left));
  // Leave the current target out of its own pooled prior and, when available,
  // pool only same-kind/same-subject/same-action observations. This avoids
  // double-counting and mixing visibly different retrieval contexts.
  const peerObservations = bundle.observations.filter((row) =>
    row.target.kind === requestedTarget.kind &&
    row.target.id !== requestedTarget.id &&
    (!contextSubjectId || row.context.subjectId === contextSubjectId) &&
    (!contextActionType || row.actionType === contextActionType)
  );
  const pooledModel = fitExponentialRecallModel(peerObservations, config);
  const targetModel = fitExponentialRecallModel(targetObservations, {
    ...config,
    ...(pooledModel ? { priorModel: pooledModel } : {})
  }) || (pooledModel ? { ...pooledModel, fitScope: "pooled-prior" } : null);

  const lastConfident = targetEvidence[0] || null;

  if (!lastConfident) {
    return {
      available: false,
      reason: "no-confident-retrieval-anchor",
      modelVersion: MEMORY_RETENTION_MODEL_VERSION,
      target: requestedTarget,
      predictedAt: forecastAt,
      scheduledFor: forecastFor,
      observationCount: targetObservations.length,
      pooledModelAvailable: Boolean(pooledModel),
      exclusions: bundle.exclusions
    };
  }
  if (!targetModel) {
    return {
      available: false,
      reason: "insufficient-pooled-recall-and-failure-evidence",
      modelVersion: MEMORY_RETENTION_MODEL_VERSION,
      target: requestedTarget,
      predictedAt: forecastAt,
      scheduledFor: forecastFor,
      lastConfidentRecallAt: evidenceTime(lastConfident),
      lastConfidentEvidenceId: String(lastConfident.id || lastConfident.attemptId || ""),
      observationCount: targetObservations.length,
      pooledObservationCount: peerObservations.length,
      exclusions: bundle.exclusions
    };
  }

  const elapsedMs = forecastFor - evidenceTime(lastConfident);
  // The learned interval multiplier stretches/compresses only this experimental
  // forecast time scale. It does not alter the live Memory SRS or due dates.
  const baseRatePerMs = targetModel.ratePerMs;
  const ratePerMs = baseRatePerMs / calibrationMultiplier;
  const predictedRecallProbability = Math.exp(-ratePerMs * elapsedMs);
  const modelObservationIds = new Set([
    ...(targetModel.observationReferences || []),
    ...(targetModel.priorObservationReferences || [])
  ]);
  const modelObservations = bundle.observations.filter((row) => modelObservationIds.has(row.id));
  const evidenceReferences = [...new Set([
    String(lastConfident.id || lastConfident.attemptId || ""),
    ...modelObservations.flatMap((row) => [row.fromEvidenceId, row.toEvidenceId])
  ].filter(Boolean))];
  return {
    available: true,
    schemaVersion: 1,
    modelVersion: MEMORY_RETENTION_MODEL_VERSION,
    policyVersion: MEMORY_RETENTION_MODEL_POLICY_VERSION,
    target: requestedTarget,
    predictedAt: forecastAt,
    scheduledFor: forecastFor,
    lastConfidentRecallAt: evidenceTime(lastConfident),
    lastConfidentEvidenceId: String(lastConfident.id || lastConfident.attemptId || ""),
    elapsedSinceLastConfidentRecallMs: elapsedMs,
    predictedRecallProbability,
    baseRatePerMs,
    ratePerMs,
    baseHalfLifeMs: targetModel.halfLifeMs,
    halfLifeMs: LOG_TWO / ratePerMs,
    intervalMultiplier: calibrationMultiplier,
    fitScope: targetModel.fitScope,
    evidenceLevel: targetModel.evidenceLevel,
    targetObservationCount: targetObservations.length,
    pooledObservationCount: peerObservations.length,
    modelObservationReferences: [...modelObservationIds],
    evidenceReferences,
    assumptions: {
      distribution: "exponential",
      hazard: "constant within fitted context",
      targetMeaning: "confident Memory retrieval as reported by the learner",
      pooledAcross: "other targets of the same Memory kind, subject and retrieval action where available",
      contextSubjectId,
      contextActionType,
      partialOutcomeWeight: config.partialRecallWeight,
      futureEvidenceExcludedAtForecastTime: true,
      calibrationMultiplierApplication: "hazard-rate-divided-by-interval-multiplier",
      doesNotModifyLiveMemorySrs: true,
      modelIsProvisional: true,
      excludesRepeatedFailuresWithinOneUnresolvedForgettingInterval: true
    },
    exclusions: bundle.exclusions
  };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function posteriorQuantile(rows, probability) {
  const sorted = [...rows].sort((a, b) => a.value - b.value);
  const totalWeight = sorted.reduce((sum, row) => sum + row.weight, 0);
  const threshold = probability * totalWeight;
  let cumulative = 0;
  for (const row of sorted) {
    cumulative += row.weight;
    if (cumulative >= threshold) return row.value;
  }
  return sorted.at(-1)?.value ?? null;
}

/**
 * Fit a normalized-grid posterior for the exponential recall hazard.
 * The fixed 320-point grid spans normalized rates [1e-6, 100] in log space;
 * the time scale is the median positive observation duration. A supplied
 * pooled rate contributes a Normal(log(rate), priorLogSigma^2) log-rate prior.
 */
export function fitExponentialRecallPosterior(observations = [], options = {}) {
  if (!Array.isArray(observations)) throw new TypeError("observations must be an array.");
  const config = normalizeOptions({
    ...options,
    minimumPooledEffectiveObservations: MEMORY_RETENTION_POSTERIOR_MIN_EFFECTIVE_OBSERVATIONS,
    priorLogSigma: MEMORY_RETENTION_POSTERIOR_PRIOR_LOG_SIGMA
  });
  const rows = observations.map(normalizeObservation).filter(Boolean);
  const right = rows.filter((row) => row.type === "right-censored");
  const failures = rows.filter((row) => row.type === "interval-censored-failure");
  const effectiveWeight = rows.reduce((sum, row) => sum + row.weight, 0);
  const priorRate = options.priorRatePerMs == null ? null : finite(options.priorRatePerMs, "priorRatePerMs");
  if (priorRate !== null && priorRate <= 0) throw new RangeError("priorRatePerMs must be positive.");
  const sufficient = effectiveWeight >= config.minimumPooledEffectiveObservations && right.length > 0 && failures.length > 0;
  if (!sufficient && priorRate === null) return null;

  const scaleRows = rows.length ? rows : (Array.isArray(options.scaleObservations) ? options.scaleObservations : []);
  const durations = scaleRows.flatMap((row) => row.type === "right-censored"
    ? [row.durationMs]
    : [row.lowerBoundMs, row.upperBoundMs]).filter((value) => value > 0);
  const timeScaleMs = median(durations);
  if (timeScaleMs === null || !Number.isFinite(timeScaleMs) || timeScaleMs <= 0) return null;

  const minLogNormalizedRate = Math.log(1e-6);
  const maxLogNormalizedRate = Math.log(100);
  const logPriorRate = priorRate === null ? null : Math.log(priorRate);
  const logRows = [];
  for (let index = 0; index < MEMORY_RETENTION_POSTERIOR_GRID_POINTS; index += 1) {
    const logNormalizedRate = minLogNormalizedRate +
      (maxLogNormalizedRate - minLogNormalizedRate) * index /
        (MEMORY_RETENTION_POSTERIOR_GRID_POINTS - 1);
    const logRatePerMs = logNormalizedRate - Math.log(timeScaleMs);
    let logWeight = logLikelihood(logRatePerMs, rows);
    if (logPriorRate !== null) {
      const deviation = (logRatePerMs - logPriorRate) / config.priorLogSigma;
      logWeight -= 0.5 * deviation * deviation;
    }
    logRows.push({ logRatePerMs, logWeight });
  }
  const maximumLogWeight = Math.max(...logRows.map((row) => row.logWeight));
  if (!Number.isFinite(maximumLogWeight)) return null;
  const unnormalized = logRows.map((row) => Math.exp(row.logWeight - maximumLogWeight));
  const normalizer = unnormalized.reduce((sum, weight) => sum + weight, 0);
  if (!(normalizer > 0) || !Number.isFinite(normalizer)) return null;
  const grid = logRows.map((row, index) => ({
    ratePerMs: Math.exp(row.logRatePerMs),
    weight: unnormalized[index] / normalizer
  }));
  const posteriorMeanRatePerMs = grid.reduce((sum, row) => sum + row.ratePerMs * row.weight, 0);
  return {
    schemaVersion: 1,
    modelVersion: MEMORY_RETENTION_MODEL_VERSION,
    policyVersion: MEMORY_RETENTION_POSTERIOR_POLICY_VERSION,
    distribution: "exponential",
    fitScope: priorRate === null ? "objective-posterior" : (sufficient ? "objective-shrunk-to-pooled" : "pooled-prior"),
    available: true,
    timeScaleMs,
    grid: {
      points: MEMORY_RETENTION_POSTERIOR_GRID_POINTS,
      normalizedRateMinimum: 1e-6,
      normalizedRateMaximum: 100,
      spacing: "evenly-spaced-log-rate",
      weightsNormalized: true
    },
    posteriorMeanRatePerMs,
    posteriorMedianHalfLifeMs: LOG_TWO / posteriorQuantile(
      grid.map((row) => ({ value: row.ratePerMs, weight: row.weight })), 0.5
    ),
    effectiveObservationWeight: effectiveWeight,
    observationCount: rows.length,
    rightCensoredCount: right.length,
    intervalFailureCount: failures.length,
    priorRatePerMs: priorRate,
    priorLogSigma: priorRate === null ? null : config.priorLogSigma,
    observationReferences: [...new Set(rows.map((row) => row.id).filter(Boolean))],
    _grid: grid
  };
}

/**
 * Forecast mean and central 80% credible interval for confident recall.
 * Source due dates remain authoritative; this function only predicts recall.
 */
export function predictMemoryRecallPosterior({
  target,
  evidence = [],
  predictedAt = Date.now(),
  scheduledFor,
  intervalMultiplier = 1,
  context = {},
  options = {}
} = {}) {
  const requestedTarget = normalizeTarget(target);
  const forecastAt = finite(predictedAt, "predictedAt");
  const forecastFor = finite(scheduledFor, "scheduledFor");
  const calibrationMultiplier = finite(intervalMultiplier, "intervalMultiplier");
  if (forecastAt < 0 || forecastFor < forecastAt) throw new RangeError("scheduledFor must not precede predictedAt.");
  if (calibrationMultiplier < 0.5 || calibrationMultiplier > 2) throw new RangeError("intervalMultiplier must be between 0.5 and 2.");
  if (!Array.isArray(evidence)) throw new TypeError("evidence must be an array.");

  const eligible = evidence.filter((record) => {
    const occurredAt = evidenceTime(record);
    return occurredAt !== null && occurredAt <= forecastAt;
  });
  const posteriorOptions = {
    ...options,
    gridPoints: 320,
    refinementIterations: 64,
    minimumPooledEffectiveObservations: MEMORY_RETENTION_POSTERIOR_MIN_EFFECTIVE_OBSERVATIONS,
    priorLogSigma: MEMORY_RETENTION_POSTERIOR_PRIOR_LOG_SIGMA,
    partialRecallWeight: MEMORY_RETENTION_POSTERIOR_PARTIAL_RECALL_WEIGHT
  };
  const bundle = buildMemoryRecallObservations(eligible, posteriorOptions);
  const anchor = eligible.filter((record) =>
    String(record?.target?.kind || "") === requestedTarget.kind &&
    String(record?.target?.id || record?.targetId || "") === requestedTarget.id &&
    gradeOf(record) === "easy" && evidenceTime(record) !== null
    && (!context.subjectId || String(record?.context?.subjectId || "") === String(context.subjectId))
    && (!context.actionType || String(record?.action?.type || "retrieval") === String(context.actionType))
  ).sort((a, b) => evidenceTime(b) - evidenceTime(a))[0] || null;
  if (!anchor) {
    return { available: false, reason: "no-confident-retrieval-anchor", target: requestedTarget, predictedAt: forecastAt, scheduledFor: forecastFor };
  }

  const subjectId = String(context.subjectId || anchor?.context?.subjectId || "");
  const actionType = String(context.actionType || anchor?.action?.type || "retrieval");
  const inContext = (row) =>
    row.target.kind === requestedTarget.kind &&
    (!subjectId || row.context.subjectId === subjectId) &&
    (!actionType || row.actionType === actionType);
  const targetRows = bundle.observations.filter((row) => inContext(row) && row.target.id === requestedTarget.id);
  const peerRows = bundle.observations.filter((row) => inContext(row) && row.target.id !== requestedTarget.id);
  const pooledModel = fitExponentialRecallModel(peerRows, posteriorOptions);
  const posterior = fitExponentialRecallPosterior(targetRows, {
    ...posteriorOptions,
    scaleObservations: targetRows.length ? undefined : peerRows,
    ...(pooledModel ? { priorRatePerMs: pooledModel.ratePerMs } : {})
  });
  if (!posterior) {
    return {
      available: false,
      reason: "insufficient-target-and-pooled-recall-evidence",
      target: requestedTarget,
      predictedAt: forecastAt,
      scheduledFor: forecastFor,
      targetObservationCount: targetRows.length,
      pooledObservationCount: peerRows.length
    };
  }

  const elapsedMs = forecastFor - evidenceTime(anchor);
  const predictions = posterior._grid.map((row) => ({
    value: Math.exp(-(row.ratePerMs / calibrationMultiplier) * elapsedMs),
    weight: row.weight
  }));
  return {
    available: true,
    modelVersion: MEMORY_RETENTION_MODEL_VERSION,
    policyVersion: MEMORY_RETENTION_POSTERIOR_POLICY_VERSION,
    target: requestedTarget,
    predictedAt: forecastAt,
    scheduledFor: forecastFor,
    lastConfidentRecallAt: evidenceTime(anchor),
    lastConfidentEvidenceId: String(anchor.id || anchor.attemptId || ""),
    meanRecallProbability: predictions.reduce((sum, row) => sum + row.value * row.weight, 0),
    recallProbabilityP10: posteriorQuantile(predictions, 0.1),
    recallProbabilityP90: posteriorQuantile(predictions, 0.9),
    targetObservationCount: targetRows.length,
    pooledObservationCount: peerRows.length,
    fitScope: posterior.fitScope,
    posteriorGrid: posterior.grid,
    evidenceReferences: [...new Set([
      ...targetRows.flatMap((row) => [row.fromEvidenceId, row.toEvidenceId]),
      ...peerRows.flatMap((row) => [row.fromEvidenceId, row.toEvidenceId]),
      String(anchor.id || anchor.attemptId || "")
    ].filter(Boolean))],
    assumptions: {
      constantExponentialHazard: true,
      prior: "normal-log-rate-from-same-kind-subject-action-peer-mle",
      priorLogSigma: posterior.priorLogSigma,
      minimumEffectiveObservations: MEMORY_RETENTION_POSTERIOR_MIN_EFFECTIVE_OBSERVATIONS,
      partialRecallWeight: MEMORY_RETENTION_POSTERIOR_PARTIAL_RECALL_WEIGHT,
      requiresRightCensoredAndIntervalFailureEvidence: true,
      futureEvidenceExcludedAtForecastTime: true,
      intervalMultiplierAppliedToHazard: true,
      sourceDueDateRemainsAuthoritative: true,
      modelIsProvisional: true
    }
  };
}
