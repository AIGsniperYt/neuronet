// Question/item-level temporal evidence and robust duration estimation.
// This policy reads active answering time; marking and review dwell stay separate.

export const DEFAULT_MIN_TIMING_SAMPLE_MS = 500;
export const DEFAULT_MAX_TIMING_SAMPLE_MS = 4 * 60 * 60 * 1000;

function finite(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function isTrustworthyTimingSample(value, {
  minMs = DEFAULT_MIN_TIMING_SAMPLE_MS,
  maxMs = DEFAULT_MAX_TIMING_SAMPLE_MS
} = {}) {
  const n = finite(value);
  return n !== null && n >= minMs && n <= maxMs;
}

function durationOf(sample) {
  if (typeof sample === "number") return sample;
  return sample && typeof sample === "object"
    ? sample.answeringTimeMs ?? sample.durationMs ?? sample.observedResponseTimeMs
    : null;
}

export function median(values) {
  const sorted = values.map(finite).filter(n => n !== null).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const index = (sorted.length - 1) * p;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
}

export function summarizeTimingHistory(samples = [], {
  maxSamples = 40,
  minMs = DEFAULT_MIN_TIMING_SAMPLE_MS,
  maxMs = DEFAULT_MAX_TIMING_SAMPLE_MS
} = {}) {
  const valid = (Array.isArray(samples) ? samples : [])
    .map(durationOf)
    .map(finite)
    .filter(value => value !== null && isTrustworthyTimingSample(value, { minMs, maxMs }))
    .slice(-Math.max(1, Math.floor(maxSamples)));
  const sorted = valid.slice().sort((a, b) => a - b);
  const q1 = percentile(sorted, 0.25);
  const q3 = percentile(sorted, 0.75);
  return {
    sampleCount: sorted.length,
    medianMs: median(sorted),
    q1Ms: q1,
    q3Ms: q3,
    spreadMs: q1 === null || q3 === null ? null : q3 - q1
  };
}

function blend(local, prior, priorStrength) {
  if (local.medianMs === null) return prior;
  if (prior === null) return local.medianMs;
  const localWeight = local.sampleCount / (local.sampleCount + priorStrength);
  return local.medianMs * localWeight + prior * (1 - localWeight);
}

/**
 * Hierarchical estimate: exact question → related task/skill → subject → global.
 * Sparse local histories shrink toward broader evidence instead of overreacting.
 */
/**
 * Estimate elapsed duration for Memory analysis items from their own
 * historical evidence. responseTimeMs is shown→reveal and answerReviewDwellMs
 * is reveal→grade, so their sum estimates the full shown→grade activity.
 * This is elapsed activity duration, not a claim about uninterrupted effort.
 * Require repeated exact-item observations; otherwise leave work unestimated.
 */
export function estimateMemoryActivityDurations(evidence = [], {
  targetKind = "analysis",
  minimumSamples = 2
} = {}) {
  if (!Array.isArray(evidence)) {
    throw new TypeError("evidence must be an array.");
  }
  const minimum = Math.max(1, Math.floor(Number(minimumSamples) || 2));
  const byTarget = new Map();
  for (const record of evidence) {
    if (record?.target?.kind !== targetKind || !record.target.id) continue;
    const response = finite(record.outcome?.responseTimeMs);
    const dwell = finite(record.outcome?.answerReviewDwellMs);
    if (response === null || response < DEFAULT_MIN_TIMING_SAMPLE_MS) continue;
    const elapsed = response + Math.max(0, dwell ?? 0);
    if (!isTrustworthyTimingSample(elapsed)) continue;
    const id = String(record.target.id);
    if (!byTarget.has(id)) byTarget.set(id, []);
    byTarget.get(id).push(elapsed);
  }
  const estimates = {};
  for (const [id, samples] of byTarget) {
    if (samples.length < minimum) continue;
    estimates[id] = Math.round(median(samples));
  }
  return estimates;
}

export function estimateQuestionDurationMs({
  questionSamples = [],
  relatedSamples = [],
  subjectSamples = [],
  globalSamples = [],
  priorMs = null,
  priorStrength = 3
} = {}) {
  const strength = Math.max(0.1, finite(priorStrength) ?? 3);
  const levels = [
    ["question", questionSamples],
    ["related", relatedSamples],
    ["subject", subjectSamples],
    ["global", globalSamples]
  ];
  let estimate = isTrustworthyTimingSample(priorMs) ? finite(priorMs) : null;
  let source = estimate === null ? "unavailable" : "prior";
  let sampleCount = 0;

  // Build the broad prior first, then shrink progressively toward the exact item.
  for (const [name, samples] of levels.slice().reverse()) {
    const summary = summarizeTimingHistory(samples);
    if (summary.sampleCount === 0) continue;
    estimate = blend(summary, estimate, strength);
    source = name;
    if (name === "question") sampleCount = summary.sampleCount;
  }

  const questionSummary = summarizeTimingHistory(questionSamples);
  const confidence = questionSummary.sampleCount >= 8 ? "high"
    : questionSummary.sampleCount >= 3 ? "moderate"
      : questionSummary.sampleCount > 0 ? "low" : "borrowed";
  return {
    estimatedMs: estimate === null ? null : Math.round(estimate),
    source,
    sampleCount: questionSummary.sampleCount || sampleCount,
    confidence,
    questionMedianMs: questionSummary.medianMs,
    questionSpreadMs: questionSummary.spreadMs
  };
}

/**
 * Produce an acknowledgement only from comparable repeated attempts of the
 * same question. A faster answer with a materially lower mark ratio is not
 * described as progress.
 */
export function interpretQuestionTimingChange({
  currentDurationMs,
  baselineDurations = [],
  currentScoreRatio = null,
  baselineScoreRatios = [],
  comparable = true,
  minBaselineSamples = 3,
  speedThreshold = 0.1,
  scoreTolerance = 0.03
} = {}) {
  const durations = summarizeTimingHistory(baselineDurations);
  const scores = baselineScoreRatios.map(finite).filter(n => n !== null && n >= 0 && n <= 1);
  const baselineScore = scores.length ? median(scores) : null;
  const currentTime = finite(currentDurationMs);
  const currentScore = finite(currentScoreRatio);
  const minimum = Math.max(1, Math.floor(Number(minBaselineSamples) || 3));

  if (!comparable || durations.sampleCount < minimum || currentTime === null
      || !isTrustworthyTimingSample(currentTime)) {
    return { trend: "insufficient-evidence", acknowledgement: null, baselineMs: durations.medianMs };
  }

  const faster = currentTime <= durations.medianMs * (1 - speedThreshold);
  const slower = currentTime >= durations.medianMs * (1 + speedThreshold);
  if (!faster && !slower) {
    return { trend: "similar-time", acknowledgement: null, baselineMs: durations.medianMs };
  }

  // A timing trend can be reported without marks; a performance acknowledgement cannot.
  if (currentScore === null || currentScore < 0 || currentScore > 1 || scores.length < minimum
      || baselineScore === null) {
    return {
      trend: faster ? "faster-score-unknown" : "slower-score-unknown",
      acknowledgement: null,
      baselineMs: durations.medianMs,
      baselineScore
    };
  }

  const scoreChange = currentScore - baselineScore;
  if (faster && scoreChange >= -scoreTolerance) {
    return {
      trend: "faster-without-mark-loss",
      acknowledgement: "You answered this question faster without losing marks.",
      baselineMs: durations.medianMs,
      baselineScore,
      scoreChange
    };
  }
  if (faster) {
    return {
      trend: "faster-but-lower-score",
      acknowledgement: null,
      baselineMs: durations.medianMs,
      baselineScore,
      scoreChange
    };
  }
  if (slower && scoreChange > scoreTolerance) {
    return {
      trend: "slower-with-higher-score",
      acknowledgement: "You took more time and earned more marks on this attempt.",
      baselineMs: durations.medianMs,
      baselineScore,
      scoreChange
    };
  }
  return {
    trend: slower ? "slower-without-mark-gain" : "similar-time",
    acknowledgement: null,
    baselineMs: durations.medianMs,
    baselineScore,
    scoreChange
  };
}
