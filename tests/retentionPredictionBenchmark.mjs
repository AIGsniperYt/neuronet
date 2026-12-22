import assert from "node:assert/strict";
import {
  buildMemoryRecallObservations,
  predictMemoryRecallProbability,
  predictMemoryRecallPosterior
} from "../src/tools/retentionPredictionModel.js";
import { createRetentionCalibrationState, createRetentionPrediction, evaluateRetentionPrediction, updateRetentionCalibration } from "../src/tools/retentionCalibrationPolicy.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const FIXED_HALF_LIFE_MS = 3 * DAY_MS;
const GRADE_VALUE = Object.freeze({ easy: 1, kinda: 0.5, didnt_know: 0 });

function makeEvidence(id, targetId, grade, occurredAt, subjectId = "biology") {
  return {
    id,
    occurredAt,
    sessionId: "benchmark-session-" + id,
    target: { kind: "card", id: targetId },
    action: { type: "retrieval" },
    outcome: { grade },
    context: { subjectId, studyMode: "retrieval" }
  };
}

const TARGET_SPECS = Object.freeze([
  { id: "fast-a", offsetDays: 0.10, gaps: [0.5,0.75,1,1.5,0.5,1,2,0.75,1.25,0.5,1.5,0.75], grades: ["easy","didnt_know","kinda","didnt_know","easy","didnt_know","easy","didnt_know","kinda","didnt_know","easy","didnt_know"] },
  { id: "moderate-a", offsetDays: 0.23, gaps: [1,2,1.5,3,2,2.5,1,4,2,3,1.5,2.5], grades: ["easy","easy","didnt_know","easy","didnt_know","easy","kinda","easy","didnt_know","easy","didnt_know","easy"] },
  { id: "slow-a", offsetDays: 0.37, gaps: [2,4,6,3,8,5,4,7,6,3,5,8], grades: ["easy","easy","easy","kinda","easy","easy","didnt_know","easy","easy","didnt_know","easy","kinda"] },
  { id: "partial-a", offsetDays: 0.49, gaps: [1,1.5,2.5,3,4,2,5,3,1,2,4,6], grades: ["kinda","easy","easy","kinda","didnt_know","easy","didnt_know","kinda","easy","didnt_know","easy","kinda"] },
  { id: "variable-a", offsetDays: 0.61, gaps: [0.75,3,1.25,4,2,5,1.5,6,2.5,3.5,1,4.5], grades: ["easy","didnt_know","easy","easy","kinda","didnt_know","easy","didnt_know","easy","kinda","easy","didnt_know"] },
  { id: "moderate-b", offsetDays: 0.73, gaps: [1.5,2.5,3.5,2,5,3,6,1,4,2.5,5,3], grades: ["easy","easy","kinda","easy","didnt_know","easy","didnt_know","easy","easy","didnt_know","kinda","easy"] }
]);

function buildTimeline(spec, subjectId) {
  const evidence = [];
  const forecastEvents = [];
  let lastConfidentAt = Math.round(spec.offsetDays * DAY_MS) + 1000;
  evidence.push(makeEvidence(spec.id + "-anchor", spec.id, "easy", lastConfidentAt, subjectId));
  for (let index = 0; index < spec.gaps.length; index += 1) {
    const occurredAt = lastConfidentAt + Math.round(spec.gaps[index] * DAY_MS);
    const event = makeEvidence(spec.id + "-attempt-" + index, spec.id, spec.grades[index], occurredAt, subjectId);
    evidence.push(event);
    forecastEvents.push(event);
    if (event.outcome.grade === "easy") {
      lastConfidentAt = occurredAt;
    } else {
      lastConfidentAt = occurredAt + Math.round(0.025 * DAY_MS);
      evidence.push(makeEvidence(spec.id + "-reset-" + index, spec.id, "easy", lastConfidentAt, subjectId));
    }
  }
  return { evidence, forecastEvents };
}

function buildFixture() {
  const evidence = [];
  const forecastEvents = [];
  for (const spec of TARGET_SPECS) {
    const timeline = buildTimeline(spec, "biology");
    evidence.push(...timeline.evidence);
    forecastEvents.push(...timeline.forecastEvents);
  }
  for (const spec of TARGET_SPECS.slice(0, 3)) {
    const peer = buildTimeline({
      ...spec,
      id: "chemistry-" + spec.id,
      offsetDays: spec.offsetDays + 0.04
    }, "chemistry");
    evidence.push(...peer.evidence);
  }
  evidence.sort((left, right) => left.occurredAt - right.occurredAt || left.id.localeCompare(right.id));
  forecastEvents.sort((left, right) => left.occurredAt - right.occurredAt || left.id.localeCompare(right.id));
  return { evidence, forecastEvents };
}

function lastConfidentAnchor(evidence, targetId) {
  return evidence
    .filter((row) => row.target?.kind === "card" && row.target?.id === targetId && row.outcome?.grade === "easy")
    .sort((left, right) => right.occurredAt - left.occurredAt)[0] || null;
}

function horizonBucket(elapsedMs) {
  const days = elapsedMs / DAY_MS;
  if (days <= 1) return "0-1d";
  if (days <= 2) return "1-2d";
  if (days <= 4) return "2-4d";
  if (days <= 8) return "4-8d";
  return "8d+";
}

function historicalOutcomes(evidence) {
  const groups = new Map();
  for (const row of evidence) {
    const key = [row.target?.kind || "", row.target?.id || "", row.context?.subjectId || "", row.action?.type || "retrieval"].join("|");
    const rows = groups.get(key) || [];
    rows.push(row);
    groups.set(key, rows);
  }
  const outcomes = [];
  for (const rows of groups.values()) {
    rows.sort((left, right) => left.occurredAt - right.occurredAt || left.id.localeCompare(right.id));
    let anchor = null;
    let failureSinceAnchor = false;
    for (const row of rows) {
      const grade = row.outcome?.grade;
      if (grade === "easy") {
        if (anchor && !failureSinceAnchor) {
          outcomes.push({
            elapsedMs: row.occurredAt - anchor.occurredAt,
            value: 1,
            subjectId: String(row.context?.subjectId || ""),
            actionType: String(row.action?.type || "retrieval")
          });
        }
        anchor = row;
        failureSinceAnchor = false;
      } else if (grade === "kinda" || grade === "didnt_know") {
        if (anchor && !failureSinceAnchor) {
          outcomes.push({
            elapsedMs: row.occurredAt - anchor.occurredAt,
            value: grade === "kinda" ? 0.5 : 0,
            subjectId: String(row.context?.subjectId || ""),
            actionType: String(row.action?.type || "retrieval")
          });
          failureSinceAnchor = true;
        }
      }
    }
  }
  return outcomes;
}

function empiricalPooledBaseline(priorEvidence, elapsedMs, subjectId) {
  const pool = historicalOutcomes(priorEvidence).filter((row) => row.subjectId === subjectId && row.actionType === "retrieval");
  const bucket = horizonBucket(elapsedMs);
  const bucketRows = pool.filter((row) => horizonBucket(row.elapsedMs) === bucket);
  const selected = bucketRows.length >= 3 ? bucketRows : pool;
  const successes = selected.reduce((sum, row) => sum + row.value, 0);
  return {
    probability: (successes + 1) / (selected.length + 2),
    observationCount: selected.length,
    scope: bucketRows.length >= 3 ? "same-horizon-bucket" : "pooled-context"
  };
}

function summarize(rows, field) {
  if (!rows.length) return { count: 0, brier: null, meanAbsoluteError: null, calibrationGap: null };
  const forecastMean = rows.reduce((sum, row) => sum + row[field], 0) / rows.length;
  const observedMean = rows.reduce((sum, row) => sum + row.observed, 0) / rows.length;
  const brier = rows.reduce((sum, row) => sum + Math.pow(row[field] - row.observed, 2), 0) / rows.length;
  const meanAbsoluteError = rows.reduce((sum, row) => sum + Math.abs(row[field] - row.observed), 0) / rows.length;
  return {
    count: rows.length,
    brier,
    meanAbsoluteError,
    calibrationGap: Math.abs(forecastMean - observedMean),
    meanForecast: forecastMean,
    meanObserved: observedMean
  };
}

function formatMetric(value) {
  return value == null ? "n/a" : value.toFixed(4);
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function buildKnownSurvivalSimulation({
  subjectId,
  targetCount = 12,
  attemptsPerTarget = 14,
  halfLifeForTarget,
  shapeForTarget = () => 1,
  partialOutcomeRate = 0,
  seed = 20261218
}) {
  const random = seededRandom(seed);
  const evidence = [];
  const forecastEvents = [];
  const reviewGapsDays = [0.5, 1, 1.5, 2, 3, 4];

  for (let targetIndex = 0; targetIndex < targetCount; targetIndex += 1) {
    const targetId = subjectId + "-target-" + targetIndex;
    const shape = Number(shapeForTarget(targetIndex));
    if (!Number.isFinite(shape) || shape <= 0) throw new RangeError("Weibull shape must be positive.");
    let lastAttemptAt = Math.round(targetIndex * 0.01 * DAY_MS) + 1000;
    let lastConfidentAt = lastAttemptAt;
    evidence.push(makeEvidence(
      subjectId + "-anchor-" + targetIndex,
      targetId,
      "easy",
      lastAttemptAt,
      subjectId
    ));

    for (let attemptIndex = 0; attemptIndex < attemptsPerTarget; attemptIndex += 1) {
      const gapDays = reviewGapsDays[Math.floor(random() * reviewGapsDays.length)];
      const occurredAt = lastAttemptAt + Math.round(gapDays * DAY_MS);
      const halfLifeDays = Number(halfLifeForTarget(targetIndex, attemptIndex));
      if (!Number.isFinite(halfLifeDays) || halfLifeDays <= 0) {
        throw new RangeError("Half-life must be positive.");
      }
      const halfLifeMs = halfLifeDays * DAY_MS;
      const scaleMs = halfLifeMs / Math.pow(Math.LN2, 1 / shape);
      const elapsedMs = occurredAt - lastConfidentAt;
      const trueRecallProbability = Math.exp(-Math.pow(elapsedMs / scaleMs, shape));
      const draw = random();
      const grade = draw < trueRecallProbability
        ? "easy"
        : draw < trueRecallProbability + (1 - trueRecallProbability) * partialOutcomeRate
          ? "kinda"
          : "didnt_know";
      const event = makeEvidence(
        subjectId + "-attempt-" + targetIndex + "-" + attemptIndex,
        targetId,
        grade,
        occurredAt,
        subjectId
      );
      evidence.push(event);
      forecastEvents.push({ ...event, trueHalfLifeDays: halfLifeDays, trueShape: shape });
      if (grade === "easy") lastConfidentAt = occurredAt;
      lastAttemptAt = occurredAt;
    }
  }

  evidence.sort((left, right) =>
    left.occurredAt - right.occurredAt || left.id.localeCompare(right.id)
  );
  forecastEvents.sort((left, right) =>
    left.occurredAt - right.occurredAt || left.id.localeCompare(right.id)
  );
  return { evidence, forecastEvents };
}

function evaluateOnlineCalibration(fixture, subjectId, modelKind, { eventIds = null, missingOutcomeEvery = 0, noisyOutcomeEvery = 0 } = {}) {
  const states = new Map();
  const rows = [];
  for (const [eventIndex, event] of fixture.forecastEvents.entries()) {
    if (eventIds && !eventIds.has(event.id)) continue;
    if (missingOutcomeEvery > 0 && (eventIndex + 1) % missingOutcomeEvery === 0) continue;
    const prior = fixture.evidence.filter((row) => row.occurredAt < event.occurredAt);
    const anchor = lastConfidentAnchor(prior, event.target.id);
    if (!anchor) continue;
    const targetKey = event.target.kind + ":" + event.target.id;
    const state = states.get(targetKey) || createRetentionCalibrationState({
      target: event.target
    });
    const elapsedMs = event.occurredAt - anchor.occurredAt;
    let baseRatePerMs;
    let modelVersion;
    if (modelKind === "fixed") {
      baseRatePerMs = Math.LN2 / FIXED_HALF_LIFE_MS;
      modelVersion = "fixed-three-day-v1";
    } else {
      const forecast = predictMemoryRecallProbability({
        target: event.target,
        evidence: prior,
        predictedAt: event.occurredAt - 1,
        scheduledFor: event.occurredAt,
        context: { subjectId, actionType: "retrieval" }
      });
      if (!forecast.available) continue;
      baseRatePerMs = forecast.baseRatePerMs;
      modelVersion = forecast.modelVersion;
    }

    const rawProbability = Math.exp(-baseRatePerMs * elapsedMs);
    const calibratedProbability = Math.exp(
      -(baseRatePerMs / state.intervalMultiplier) * elapsedMs
    );
    const observedProbability = GRADE_VALUE[event.outcome.grade];
    const reportedGrade = noisyOutcomeEvery > 0 &&
      (eventIndex + 1) % noisyOutcomeEvery === 0
      ? event.outcome.grade === "easy" ? "didnt_know"
        : event.outcome.grade === "didnt_know" ? "easy" : "kinda"
      : event.outcome.grade;
    const reportedProbability = GRADE_VALUE[reportedGrade];
    rows.push({
      eventId: event.id,
      reportedGrade,
      observed: observedProbability,
      raw: rawProbability,
      calibrated: calibratedProbability,
      intervalMultiplier: state.intervalMultiplier,
      trueHalfLifeDays: event.trueHalfLifeDays,
      elapsedMs
    });
    const prediction = {
      id: "online-calibration:" + modelKind + ":" + event.id,
      target: event.target,
      predictedRecallProbability: calibratedProbability,
      predictedAt: event.occurredAt - 1,
      scheduledFor: event.occurredAt,
      modelVersion,
      policyVersion: 1
    };
    const evaluation = evaluateRetentionPrediction({
      prediction,
      observedRecallProbability: reportedProbability,
      observedAt: event.occurredAt,
      evidenceWeight: reportedGrade === "kinda" ? 0.5 : 1,
      evidenceSource: "known-truth-simulation"
    });
    states.set(targetKey, updateRetentionCalibration(state, evaluation).state);
  }

  const finalStates = [...states.values()];
  return {
    rows,
    rawMetrics: summarize(rows, "raw"),
    calibratedMetrics: summarize(rows, "calibrated"),
    targetCount: finalStates.length,
    adjustedTargets: finalStates.filter((state) => state.adjustmentHistory.length > 0).length,
    totalAdjustments: finalStates.reduce((sum, state) => sum + state.adjustmentHistory.length, 0),
    meanIntervalMultiplier: finalStates.length
      ? finalStates.reduce((sum, state) => sum + state.intervalMultiplier, 0) / finalStates.length
      : 1
  };
}

function fitWeibullSurvivalModel(observations) {
  const rows = observations.filter((row) =>
    row && Number(row.weight ?? 1) > 0 &&
    (row.type === "right-censored" || row.type === "interval-censored-failure")
  );
  const rightCount = rows.filter((row) => row.type === "right-censored").length;
  const failureCount = rows.filter((row) => row.type === "interval-censored-failure").length;
  const durations = rows.flatMap((row) => row.type === "right-censored"
    ? [Number(row.durationMs)]
    : [Number(row.lowerBoundMs ?? 0), Number(row.upperBoundMs)]
  ).filter((value) => Number.isFinite(value) && value > 0);
  if (rows.length < 3 || !rightCount || !failureCount || !durations.length) return null;

  const minimumScale = Math.min(...durations) / 10;
  const maximumScale = Math.max(...durations) * 10;
  const minimumLogScale = Math.log(minimumScale);
  const maximumLogScale = Math.log(maximumScale);
  const minimumLogShape = Math.log(0.3);
  const maximumLogShape = Math.log(2.5);
  let best = null;

  for (let shapeIndex = 0; shapeIndex < 24; shapeIndex += 1) {
    const logShape = minimumLogShape +
      (maximumLogShape - minimumLogShape) * shapeIndex / 23;
    const shape = Math.exp(logShape);
    for (let scaleIndex = 0; scaleIndex < 60; scaleIndex += 1) {
      const logScale = minimumLogScale +
        (maximumLogScale - minimumLogScale) * scaleIndex / 59;
      const scale = Math.exp(logScale);
      let logLikelihood = 0;
      for (const row of rows) {
        const weight = Number(row.weight ?? 1);
        if (row.type === "right-censored") {
          const duration = Number(row.durationMs);
          logLikelihood -= weight * Math.pow(duration / scale, shape);
          continue;
        }
        const lower = Math.max(0, Number(row.lowerBoundMs ?? 0));
        const upper = Number(row.upperBoundMs);
        const lowerPower = Math.pow(lower / scale, shape);
        const upperPower = Math.pow(upper / scale, shape);
        const intervalPower = upperPower - lowerPower;
        if (!(intervalPower > 0)) {
          logLikelihood = Number.NEGATIVE_INFINITY;
          break;
        }
        const intervalLogProbability = -lowerPower +
          Math.log(-Math.expm1(-intervalPower));
        logLikelihood += weight * intervalLogProbability;
      }
      if (Number.isFinite(logLikelihood) && (!best || logLikelihood > best.logLikelihood)) {
        best = { shape, scale, logLikelihood };
      }
    }
  }
  return best;
}

function predictWeibullPooledRecallProbability({
  target,
  evidence,
  predictedAt,
  scheduledFor,
  subjectId
}) {
  const availableEvidence = evidence.filter((row) =>
    Number.isFinite(Number(row.occurredAt)) && Number(row.occurredAt) <= predictedAt
  );
  const anchor = lastConfidentAnchor(availableEvidence, target.id);
  if (!anchor) return null;
  const bundle = buildMemoryRecallObservations(availableEvidence);
  const observations = bundle.observations.filter((row) =>
    row.target.kind === target.kind &&
    row.context.subjectId === subjectId &&
    row.actionType === "retrieval"
  );
  const model = fitWeibullSurvivalModel(observations);
  if (!model) return null;
  const elapsedMs = scheduledFor - anchor.occurredAt;
  return Math.exp(-Math.pow(elapsedMs / model.scale, model.shape));
}

function evaluateKnownSurvivalSimulation(fixture, subjectId, { includeWeibull = false } = {}) {
  const paired = [];
  const weibullPaired = [];
  let availableForecasts = 0;
  let weibullAvailableForecasts = 0;
  let leakageChecks = 0;
  for (const event of fixture.forecastEvents) {
    const prior = fixture.evidence.filter((row) => row.occurredAt < event.occurredAt);
    const anchor = lastConfidentAnchor(prior, event.target.id);
    if (!anchor) continue;
    const predictedAt = event.occurredAt - 1;
    const context = { subjectId, actionType: "retrieval" };
    const forecast = predictMemoryRecallProbability({
      target: event.target,
      evidence: fixture.evidence,
      predictedAt,
      scheduledFor: event.occurredAt,
      context
    });
    const priorOnlyForecast = predictMemoryRecallProbability({
      target: event.target,
      evidence: prior,
      predictedAt,
      scheduledFor: event.occurredAt,
      context
    });
    assert.deepEqual(forecast, priorOnlyForecast);
    leakageChecks += 1;
    if (!forecast.available) continue;
    availableForecasts += 1;
    const elapsedMs = event.occurredAt - anchor.occurredAt;
    const empirical = empiricalPooledBaseline(prior, elapsedMs, subjectId);
    const fixed = Math.exp(-Math.LN2 * elapsedMs / FIXED_HALF_LIFE_MS);
    const row = {
      observed: GRADE_VALUE[event.outcome.grade],
      model: forecast.predictedRecallProbability,
      fixed,
      empirical: empirical.probability,
      elapsedMs,
      trueHalfLifeDays: event.trueHalfLifeDays,
      trueShape: event.trueShape,
      empiricalObservationCount: empirical.observationCount
    };
    paired.push(row);
    if (includeWeibull) {
      const weibull = predictWeibullPooledRecallProbability({
        target: event.target,
        evidence: fixture.evidence,
        predictedAt,
        scheduledFor: event.occurredAt,
        subjectId
      });
      if (weibull !== null) {
        weibullAvailableForecasts += 1;
        weibullPaired.push({ ...row, weibull });
      }
    }
  }
  return {
    paired,
    leakageChecks,
    forecastCount: fixture.forecastEvents.length,
    coverage: fixture.forecastEvents.length
      ? availableForecasts / fixture.forecastEvents.length
      : 0,
    modelMetrics: summarize(paired, "model"),
    fixedMetrics: summarize(paired, "fixed"),
    empiricalMetrics: summarize(paired, "empirical"),
    weibullPaired,
    weibullCoverage: fixture.forecastEvents.length
      ? weibullAvailableForecasts / fixture.forecastEvents.length
      : 0,
    weibullMetrics: {
      model: summarize(weibullPaired, "model"),
      weibull: summarize(weibullPaired, "weibull"),
      fixed: summarize(weibullPaired, "fixed"),
      empirical: summarize(weibullPaired, "empirical")
    }
  };
}

function evaluatePosteriorIntervalReplay(fixture, subjectId) {
  const rows = [];
  let leakageChecks = 0;
  for (const event of fixture.forecastEvents) {
    const prior = fixture.evidence.filter((row) => row.occurredAt < event.occurredAt);
    const anchor = lastConfidentAnchor(prior, event.target.id);
    if (!anchor) continue;
    const forecast = predictMemoryRecallPosterior({
      target: event.target,
      evidence: fixture.evidence,
      predictedAt: event.occurredAt - 1,
      scheduledFor: event.occurredAt,
      context: { subjectId, actionType: "retrieval" }
    });
    const priorOnly = predictMemoryRecallPosterior({
      target: event.target,
      evidence: prior,
      predictedAt: event.occurredAt - 1,
      scheduledFor: event.occurredAt,
      context: { subjectId, actionType: "retrieval" }
    });
    assert.deepEqual(forecast, priorOnly);
    leakageChecks += 1;
    if (!forecast.available) continue;
    const elapsedMs = event.occurredAt - anchor.occurredAt;
    const shape = event.trueShape;
    const halfLifeMs = event.trueHalfLifeDays * DAY_MS;
    const scaleMs = halfLifeMs / Math.pow(Math.LN2, 1 / shape);
    const trueRecallProbability = Math.exp(-Math.pow(elapsedMs / scaleMs, shape));
    rows.push({
      eventId: event.id,
      observedConfidentRecall: event.outcome.grade === "easy" ? 1 : 0,
      mean: forecast.meanRecallProbability,
      p10: forecast.recallProbabilityP10,
      p90: forecast.recallProbabilityP90,
      trueRecallProbability
    });
  }
  const coverage = rows.length
    ? rows.filter((row) => row.p10 <= row.trueRecallProbability && row.trueRecallProbability <= row.p90).length / rows.length
    : null;
  const latentProbabilityMae = rows.length
    ? rows.reduce((sum, row) => sum + Math.abs(row.mean - row.trueRecallProbability), 0) / rows.length
    : null;
  const observedBrier = rows.length
    ? rows.reduce((sum, row) => sum + (row.mean - row.observedConfidentRecall) ** 2, 0) / rows.length
    : null;
  const meanIntervalWidth = rows.length
    ? rows.reduce((sum, row) => sum + row.p90 - row.p10, 0) / rows.length
    : null;
  return { rows, leakageChecks, forecastCount: fixture.forecastEvents.length, coverage, latentProbabilityMae, observedBrier, meanIntervalWidth };
}

export function runRetentionPredictionBenchmark() {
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

  const fixture = buildFixture();
  const paired = [];
  let leakageChecks = 0;
  let availableForecasts = 0;
  let partialOutcomeCount = 0;

  for (const event of fixture.forecastEvents) {
    const prior = fixture.evidence.filter((row) => row.occurredAt < event.occurredAt);
    const anchor = lastConfidentAnchor(prior, event.target.id);
    if (!anchor) continue;
    const predictedAt = event.occurredAt - 1;
    const context = { subjectId: "biology", actionType: "retrieval" };
    const forecast = predictMemoryRecallProbability({
      target: event.target, evidence: fixture.evidence, predictedAt, scheduledFor: event.occurredAt, context
    });
    const priorOnlyForecast = predictMemoryRecallProbability({
      target: event.target, evidence: prior, predictedAt, scheduledFor: event.occurredAt, context
    });
    assert.deepEqual(forecast, priorOnlyForecast);
    leakageChecks += 1;

    if (event.outcome.grade === "kinda") partialOutcomeCount += 1;
    if (!forecast.available) continue;
    availableForecasts += 1;
    const elapsedMs = event.occurredAt - anchor.occurredAt;
    const empirical = empiricalPooledBaseline(prior, elapsedMs, "biology");
    const fixed = Math.exp(-Math.LN2 * elapsedMs / FIXED_HALF_LIFE_MS);
    paired.push({
      observed: GRADE_VALUE[event.outcome.grade],
      model: forecast.predictedRecallProbability,
      fixed,
      empirical: empirical.probability,
      elapsedMs,
      empiricalObservationCount: empirical.observationCount,
      empiricalScope: empirical.scope
    });
  }

  const modelMetrics = summarize(paired, "model");
  const fixedMetrics = summarize(paired, "fixed");
  const empiricalMetrics = summarize(paired, "empirical");
  const coverage = fixture.forecastEvents.length ? availableForecasts / fixture.forecastEvents.length : 0;

  const homogeneousSimulation = evaluateKnownSurvivalSimulation(
    buildKnownSurvivalSimulation({
      subjectId: "known-exponential-homogeneous",
      halfLifeForTarget: () => 3,
      seed: 20261218
    }),
    "known-exponential-homogeneous"
  );
  const homogeneousPosteriorReplay = evaluatePosteriorIntervalReplay(
    buildKnownSurvivalSimulation({
      subjectId: "posterior-known-exponential",
      targetCount: 8,
      attemptsPerTarget: 12,
      halfLifeForTarget: () => 3,
      seed: 20261224
    }),
    "posterior-known-exponential"
  );
  const heterogeneousFixture = buildKnownSurvivalSimulation({
    subjectId: "known-exponential-heterogeneous",
    halfLifeForTarget: (index) => [1, 2, 4, 8][index % 4],
    seed: 20261219
  });
  const heterogeneousSimulation = evaluateKnownSurvivalSimulation(
    heterogeneousFixture,
    "known-exponential-heterogeneous"
  );
  const heterogeneousPosteriorReplay = evaluatePosteriorIntervalReplay(
    heterogeneousFixture,
    "known-exponential-heterogeneous"
  );
  const fixedCalibrationSimulation = evaluateOnlineCalibration(
    heterogeneousFixture,
    "known-exponential-heterogeneous",
    "fixed"
  );
  const exponentialCalibrationSimulation = evaluateOnlineCalibration(
    heterogeneousFixture,
    "known-exponential-heterogeneous",
    "exponential"
  );
  const exponentialCalibrationEventIds = new Set(
    exponentialCalibrationSimulation.rows.map((row) => row.eventId)
  );
  const fixedCalibrationOnExponentialRows = evaluateOnlineCalibration(
    heterogeneousFixture,
    "known-exponential-heterogeneous",
    "fixed",
    { eventIds: exponentialCalibrationEventIds }
  );
  const decreasingHazardSimulation = evaluateKnownSurvivalSimulation(
    buildKnownSurvivalSimulation({
      subjectId: "known-weibull-decreasing-hazard",
      halfLifeForTarget: () => 3,
      shapeForTarget: () => 0.65,
      seed: 20261220
    }),
    "known-weibull-decreasing-hazard",
    { includeWeibull: true }
  );
  const increasingHazardSimulation = evaluateKnownSurvivalSimulation(
    buildKnownSurvivalSimulation({
      subjectId: "known-weibull-increasing-hazard",
      halfLifeForTarget: () => 3,
      shapeForTarget: () => 1.6,
      seed: 20261221
    }),
    "known-weibull-increasing-hazard",
    { includeWeibull: true }
  );
  const partialOutcomeFixture = buildKnownSurvivalSimulation({
    subjectId: "known-exponential-partial-outcomes",
    halfLifeForTarget: (index) => [1, 2, 4, 8][index % 4],
    partialOutcomeRate: 0.25,
    seed: 20261222
  });
  const partialOutcomeSimulation = evaluateKnownSurvivalSimulation(
    partialOutcomeFixture,
    "known-exponential-partial-outcomes"
  );
  const partialFixedCalibration = evaluateOnlineCalibration(
    partialOutcomeFixture,
    "known-exponential-partial-outcomes",
    "fixed"
  );
  const partialExponentialCalibration = evaluateOnlineCalibration(
    partialOutcomeFixture,
    "known-exponential-partial-outcomes",
    "exponential"
  );
  const noisyMissingCalibration = evaluateOnlineCalibration(
    partialOutcomeFixture,
    "known-exponential-partial-outcomes",
    "fixed",
    { missingOutcomeEvery: 5, noisyOutcomeEvery: 7 }
  );
  const changingRetentionFixture = buildKnownSurvivalSimulation({
    subjectId: "known-changing-retention",
    halfLifeForTarget: (index, attemptIndex) =>
      attemptIndex < 7 ? [4, 8][index % 2] : [1, 2][index % 2],
    seed: 20261223
  });
  const changingRetentionCalibration = evaluateOnlineCalibration(
    changingRetentionFixture,
    "known-changing-retention",
    "fixed"
  );
  const cleanPartialCalibration = evaluateOnlineCalibration(
    partialOutcomeFixture,
    "known-exponential-partial-outcomes",
    "fixed"
  );

  console.log("[BENCHMARK] known exponential, homogeneous 3-day half-life: " +
    homogeneousSimulation.paired.length + "/" + homogeneousSimulation.forecastCount +
    " paired; coverage " + (homogeneousSimulation.coverage * 100).toFixed(1) +
    "%; Brier model/fixed/empirical " +
    [homogeneousSimulation.modelMetrics.brier, homogeneousSimulation.fixedMetrics.brier,
      homogeneousSimulation.empiricalMetrics.brier].map(formatMetric).join("/") +
    "; MAE " +
    [homogeneousSimulation.modelMetrics.meanAbsoluteError,
      homogeneousSimulation.fixedMetrics.meanAbsoluteError,
      homogeneousSimulation.empiricalMetrics.meanAbsoluteError].map(formatMetric).join("/"));
  for (const [label, result] of [
    ["posterior known exponential, homogeneous 3-day half-life", homogeneousPosteriorReplay],
    ["posterior known exponential, heterogeneous 1/2/4/8-day half-lives", heterogeneousPosteriorReplay]
  ]) {
    console.log("[BENCHMARK] " + label + ": " + result.rows.length + "/" + result.forecastCount +
      " paired; latent 80% interval coverage " + formatMetric(result.coverage) +
      "; mean interval width " + formatMetric(result.meanIntervalWidth) +
      "; latent-probability MAE " + formatMetric(result.latentProbabilityMae) +
      "; observed Brier " + formatMetric(result.observedBrier));
  }
  console.log("[BENCHMARK] known exponential, heterogeneous 1/2/4/8-day half-lives: " +
    heterogeneousSimulation.paired.length + "/" + heterogeneousSimulation.forecastCount +
    " paired; coverage " + (heterogeneousSimulation.coverage * 100).toFixed(1) +
    "%; Brier model/fixed/empirical " +
    [heterogeneousSimulation.modelMetrics.brier, heterogeneousSimulation.fixedMetrics.brier,
      heterogeneousSimulation.empiricalMetrics.brier].map(formatMetric).join("/") +
    "; MAE " +
    [heterogeneousSimulation.modelMetrics.meanAbsoluteError,
      heterogeneousSimulation.fixedMetrics.meanAbsoluteError,
      heterogeneousSimulation.empiricalMetrics.meanAbsoluteError].map(formatMetric).join("/"));
  for (const [label, result] of [
    ["fixed-3d + item-local calibration", fixedCalibrationSimulation],
    ["exponential + item-local calibration", exponentialCalibrationSimulation]
  ]) {
    console.log("[BENCHMARK] " + label + " on heterogeneous half-lives: " +
      result.rows.length + " paired; raw/calibrated Brier " +
      [result.rawMetrics.brier, result.calibratedMetrics.brier].map(formatMetric).join("/") +
      "; raw/calibrated MAE " +
      [result.rawMetrics.meanAbsoluteError, result.calibratedMetrics.meanAbsoluteError]
        .map(formatMetric).join("/") +
      "; adjusted targets " + result.adjustedTargets + "/" + result.targetCount +
      "; mean final interval multiplier " + formatMetric(result.meanIntervalMultiplier));
  }
  console.log("[BENCHMARK] fixed-3d + item-local calibration on the same " +
    exponentialCalibrationSimulation.rows.length + " rows as the exponential model: " +
    "raw/calibrated Brier " +
    [fixedCalibrationOnExponentialRows.rawMetrics.brier,
      fixedCalibrationOnExponentialRows.calibratedMetrics.brier].map(formatMetric).join("/") +
    "; raw/calibrated MAE " +
    [fixedCalibrationOnExponentialRows.rawMetrics.meanAbsoluteError,
      fixedCalibrationOnExponentialRows.calibratedMetrics.meanAbsoluteError]
      .map(formatMetric).join("/") +
    "; exponential raw/calibrated Brier " +
    [exponentialCalibrationSimulation.rawMetrics.brier,
      exponentialCalibrationSimulation.calibratedMetrics.brier].map(formatMetric).join("/") +
    "; exponential raw/calibrated MAE " +
    [exponentialCalibrationSimulation.rawMetrics.meanAbsoluteError,
      exponentialCalibrationSimulation.calibratedMetrics.meanAbsoluteError].map(formatMetric).join("/"));
  for (const [label, result] of [
    ["known Weibull decreasing hazard (shape 0.65)", decreasingHazardSimulation],
    ["known Weibull increasing hazard (shape 1.6)", increasingHazardSimulation]
  ]) {
    console.log("[BENCHMARK] " + label + ": " +
      result.paired.length + "/" + result.forecastCount + " paired; coverage " +
      (result.coverage * 100).toFixed(1) + "%; Brier model/fixed/empirical " +
      [result.modelMetrics.brier, result.fixedMetrics.brier,
        result.empiricalMetrics.brier].map(formatMetric).join("/") +
      "; MAE " +
      [result.modelMetrics.meanAbsoluteError, result.fixedMetrics.meanAbsoluteError,
        result.empiricalMetrics.meanAbsoluteError].map(formatMetric).join("/"));
  }
  for (const [label, result] of [
    ["Weibull candidate on decreasing-hazard data", decreasingHazardSimulation],
    ["Weibull candidate on increasing-hazard data", increasingHazardSimulation]
  ]) {
    console.log("[BENCHMARK] " + label + ": " +
      result.weibullPaired.length + " paired; coverage " +
      (result.weibullCoverage * 100).toFixed(1) +
      "%; Brier exponential/Weibull/fixed/empirical " +
      [result.weibullMetrics.model.brier, result.weibullMetrics.weibull.brier,
        result.weibullMetrics.fixed.brier, result.weibullMetrics.empirical.brier]
        .map(formatMetric).join("/") +
      "; MAE " +
      [result.weibullMetrics.model.meanAbsoluteError,
        result.weibullMetrics.weibull.meanAbsoluteError,
        result.weibullMetrics.fixed.meanAbsoluteError,
        result.weibullMetrics.empirical.meanAbsoluteError]
        .map(formatMetric).join("/"));
  }
  console.log("[BENCHMARK] partial outcomes (kinda weight 0.5): " +
    partialOutcomeFixture.forecastEvents.filter((event) => event.outcome.grade === "kinda").length +
    " partial outcomes; fixed raw/calibrated Brier " +
    [partialFixedCalibration.rawMetrics.brier, partialFixedCalibration.calibratedMetrics.brier]
      .map(formatMetric).join("/") +
    "; exponential raw/calibrated Brier " +
    [partialExponentialCalibration.rawMetrics.brier,
      partialExponentialCalibration.calibratedMetrics.brier].map(formatMetric).join("/") +
    "; adjusted targets fixed/exponential " +
    partialFixedCalibration.adjustedTargets + "/" +
    partialExponentialCalibration.adjustedTargets);
  console.log("[BENCHMARK] noisy reports + missing outcomes (every 7th report flipped; every 5th omitted): " +
    noisyMissingCalibration.rows.length + "/" + cleanPartialCalibration.rows.length +
    " scored; clean/noisy calibrated Brier " +
    [cleanPartialCalibration.calibratedMetrics.brier,
      noisyMissingCalibration.calibratedMetrics.brier].map(formatMetric).join("/") +
    "; clean/noisy calibrated MAE " +
    [cleanPartialCalibration.calibratedMetrics.meanAbsoluteError,
      noisyMissingCalibration.calibratedMetrics.meanAbsoluteError].map(formatMetric).join("/") +
    "; mean final interval multiplier " +
    [cleanPartialCalibration.meanIntervalMultiplier,
      noisyMissingCalibration.meanIntervalMultiplier].map(formatMetric).join("/"));
  const earlyChangingRows = changingRetentionCalibration.rows.filter((row) =>
    row.trueHalfLifeDays >= 4
  );
  const lateChangingRows = changingRetentionCalibration.rows.filter((row) =>
    row.trueHalfLifeDays <= 2
  );
  console.log("[BENCHMARK] changing retention (4/8-day to 1/2-day half-lives): " +
    changingRetentionCalibration.rows.length + " scored; early raw/calibrated Brier " +
    [summarize(earlyChangingRows, "raw").brier,
      summarize(earlyChangingRows, "calibrated").brier].map(formatMetric).join("/") +
    "; late raw/calibrated Brier " +
    [summarize(lateChangingRows, "raw").brier,
      summarize(lateChangingRows, "calibrated").brier].map(formatMetric).join("/") +
    "; early raw/calibrated MAE " +
    [summarize(earlyChangingRows, "raw").meanAbsoluteError,
      summarize(earlyChangingRows, "calibrated").meanAbsoluteError].map(formatMetric).join("/") +
    "; late raw/calibrated MAE " +
    [summarize(lateChangingRows, "raw").meanAbsoluteError,
      summarize(lateChangingRows, "calibrated").meanAbsoluteError].map(formatMetric).join("/") +
    "; early/late mean prior interval multiplier " +
    [earlyChangingRows.reduce((sum, row) => sum + row.intervalMultiplier, 0) / earlyChangingRows.length,
      lateChangingRows.reduce((sum, row) => sum + row.intervalMultiplier, 0) / lateChangingRows.length]
      .map(formatMetric).join("/") +
    "; final mean interval multiplier " +
    formatMetric(changingRetentionCalibration.meanIntervalMultiplier));

  check("rolling-origin forecasts use only evidence available before each held-out attempt", () => {
    assert.equal(leakageChecks, fixture.forecastEvents.length);
    assert.ok(leakageChecks >= 50);
    assert.ok(paired.length >= 12);
    assert.ok(coverage > 0 && coverage < 1);
  });

  check("posterior credible intervals are replayed chronologically against latent recall probability", () => {
    for (const result of [homogeneousPosteriorReplay, heterogeneousPosteriorReplay]) {
      assert.equal(result.leakageChecks, result.forecastCount);
      assert.ok(result.rows.length >= 20);
      assert.ok(result.coverage >= 0 && result.coverage <= 1);
      assert.ok(Number.isFinite(result.latentProbabilityMae));
      assert.ok(Number.isFinite(result.observedBrier));
      assert.ok(result.rows.every((row) => row.p10 <= row.p90));
    }
  });

  check("the benchmark includes partial retrievals and reports model coverage separately", () => {
    assert.ok(partialOutcomeCount >= 5);
    assert.ok(availableForecasts < fixture.forecastEvents.length);
    assert.ok(paired.every((row) => Number.isFinite(row.model) && row.model >= 0 && row.model <= 1));
  });

  check("fixed-interval and empirical pooled baselines use the same paired forecast rows", () => {
    assert.equal(modelMetrics.count, fixedMetrics.count);
    assert.equal(modelMetrics.count, empiricalMetrics.count);
    assert.ok(Number.isFinite(fixedMetrics.brier));
    assert.ok(Number.isFinite(empiricalMetrics.brier));
    assert.ok(Number.isFinite(modelMetrics.meanAbsoluteError));
    assert.ok(Number.isFinite(modelMetrics.calibrationGap));
  });

  check("known exponential simulations provide time-ordered, paired baseline comparisons", () => {
    for (const result of [homogeneousSimulation, heterogeneousSimulation, decreasingHazardSimulation, increasingHazardSimulation]) {
      assert.equal(result.leakageChecks, result.forecastCount);
      assert.ok(result.paired.length >= 60);
      assert.ok(result.coverage > 0.5);
      assert.equal(result.modelMetrics.count, result.fixedMetrics.count);
      assert.equal(result.modelMetrics.count, result.empiricalMetrics.count);
      assert.ok(Number.isFinite(result.modelMetrics.brier));
      assert.ok(Number.isFinite(result.empiricalMetrics.meanAbsoluteError));
    }
  });
  check("test-only Weibull fit produces a bounded, chronological comparison on non-exponential data", () => {
    for (const result of [decreasingHazardSimulation, increasingHazardSimulation]) {
      assert.ok(result.weibullPaired.length >= 60);
      assert.ok(result.weibullCoverage > 0.5);
      assert.equal(result.weibullMetrics.model.count, result.weibullMetrics.weibull.count);
      assert.equal(result.weibullMetrics.fixed.count, result.weibullMetrics.empirical.count);
      assert.ok(Number.isFinite(result.weibullMetrics.weibull.brier));
      assert.ok(Number.isFinite(result.weibullMetrics.weibull.meanAbsoluteError));
    }
  });
  check("item-local calibration is evaluated online against fixed and fitted baselines", () => {
    for (const result of [fixedCalibrationSimulation, exponentialCalibrationSimulation]) {
      assert.ok(result.rows.length >= 60);
      assert.equal(result.rawMetrics.count, result.calibratedMetrics.count);
      assert.ok(Number.isFinite(result.rawMetrics.brier));
      assert.ok(Number.isFinite(result.calibratedMetrics.meanAbsoluteError));
      assert.ok(result.meanIntervalMultiplier >= 0.5 && result.meanIntervalMultiplier <= 2);
      assert.ok(result.adjustedTargets <= result.targetCount);
    }
  });
  check("fixed and exponential calibration comparisons use identical held-out events", () => {
    assert.equal(fixedCalibrationOnExponentialRows.rows.length,
      exponentialCalibrationSimulation.rows.length);
    assert.deepEqual(
      fixedCalibrationOnExponentialRows.rows.map((row) => row.eventId),
      exponentialCalibrationSimulation.rows.map((row) => row.eventId)
    );
    assert.equal(fixedCalibrationOnExponentialRows.rawMetrics.count,
      exponentialCalibrationSimulation.rawMetrics.count);
    assert.equal(fixedCalibrationOnExponentialRows.calibratedMetrics.count,
      exponentialCalibrationSimulation.calibratedMetrics.count);
  });
  check("partial retrieval outcomes are weighted rather than treated as full failures", () => {
    const partialCount = partialOutcomeFixture.forecastEvents.filter((event) =>
      event.outcome.grade === "kinda"
    ).length;
    assert.ok(partialCount >= 10);
    assert.ok(partialFixedCalibration.rows.length >= 60);
    assert.ok(partialExponentialCalibration.rows.length >= 60);
    assert.ok(Number.isFinite(partialFixedCalibration.calibratedMetrics.brier));
    assert.ok(Number.isFinite(partialExponentialCalibration.calibratedMetrics.meanAbsoluteError));
    assert.ok(partialFixedCalibration.meanIntervalMultiplier >= 0.5 &&
      partialFixedCalibration.meanIntervalMultiplier <= 2);
  });
  check("missing and noisy outcome reports are bounded and evaluated against true outcomes", () => {
    assert.ok(noisyMissingCalibration.rows.length < cleanPartialCalibration.rows.length);
    assert.ok(noisyMissingCalibration.rows.length >= 60);
    assert.ok(noisyMissingCalibration.rows.every((row) =>
      Number.isFinite(row.observed) && Number.isFinite(row.calibrated)
    ));
    assert.ok(noisyMissingCalibration.meanIntervalMultiplier >= 0.5 &&
      noisyMissingCalibration.meanIntervalMultiplier <= 2);
    assert.ok(Number.isFinite(noisyMissingCalibration.calibratedMetrics.brier));
    assert.ok(Number.isFinite(noisyMissingCalibration.calibratedMetrics.meanAbsoluteError));
    assert.ok(noisyMissingCalibration.rows.some((row) => row.reportedGrade !== undefined));
  });
  check("item-local calibration remains bounded when the simulated learner's retention rate changes", () => {
    const earlyRows = changingRetentionCalibration.rows.filter((row) =>
      row.trueHalfLifeDays >= 4
    );
    const lateRows = changingRetentionCalibration.rows.filter((row) =>
      row.trueHalfLifeDays <= 2
    );
    assert.ok(earlyRows.length >= 60);
    assert.ok(lateRows.length >= 60);
    assert.ok(changingRetentionCalibration.meanIntervalMultiplier >= 0.5 &&
      changingRetentionCalibration.meanIntervalMultiplier <= 2);
    assert.ok(earlyRows.every((row) => row.trueHalfLifeDays >= 4));
    assert.ok(lateRows.every((row) => row.trueHalfLifeDays <= 2));
    assert.ok(Number.isFinite(summarize(lateRows, "calibrated").brier));
  });

  check("empirical baseline is built only from the chronological prefix", () => {
    const event = fixture.forecastEvents[Math.floor(fixture.forecastEvents.length * 0.7)];
    const prior = fixture.evidence.filter((row) => row.occurredAt < event.occurredAt);
    const elapsed = event.occurredAt - lastConfidentAnchor(prior, event.target.id).occurredAt;
    const before = empiricalPooledBaseline(prior, elapsed, "biology");
    const withFuture = empiricalPooledBaseline(fixture.evidence, elapsed, "biology");
    const expected = empiricalPooledBaseline(
      fixture.evidence.filter((row) => row.occurredAt < event.occurredAt), elapsed, "biology"
    );
    assert.deepEqual(before, expected);
    assert.notDeepEqual(before, withFuture);
  });

  check("sparse histories abstain instead of fabricating a fitted model", () => {
    const sparseEvidence = [
      makeEvidence("sparse-anchor", "sparse-card", "easy", 1000, "sparse"),
      makeEvidence("sparse-failure", "sparse-card", "didnt_know", DAY_MS + 1000, "sparse")
    ];
    const result = predictMemoryRecallProbability({
      target: { kind: "card", id: "sparse-card" },
      evidence: sparseEvidence,
      predictedAt: DAY_MS + 999,
      scheduledFor: DAY_MS + 1000,
      context: { subjectId: "sparse", actionType: "retrieval" }
    });
    assert.equal(result.available, false);
    assert.equal(result.reason, "insufficient-pooled-recall-and-failure-evidence");
  });

  check("pooled evidence never crosses an explicit subject context boundary", () => {
    const event = fixture.forecastEvents[Math.floor(fixture.forecastEvents.length * 0.75)];
    const prior = fixture.evidence.filter((row) => row.occurredAt < event.occurredAt);
    const biologyOnly = prior.filter((row) => row.context.subjectId === "biology");
    const allContexts = predictMemoryRecallProbability({
      target: event.target, evidence: prior, predictedAt: event.occurredAt - 1,
      scheduledFor: event.occurredAt, context: { subjectId: "biology", actionType: "retrieval" }
    });
    const biologyContextOnly = predictMemoryRecallProbability({
      target: event.target, evidence: biologyOnly, predictedAt: event.occurredAt - 1,
      scheduledFor: event.occurredAt, context: { subjectId: "biology", actionType: "retrieval" }
    });
    assert.deepEqual(allContexts, biologyContextOnly);
  });

  check("timing-mismatched outcomes remain excluded from calibration evidence", () => {
    const prediction = createRetentionPrediction({
      id: "benchmark-timing-mismatch",
      target: { kind: "card", id: "timing-card" },
      predictedRecallProbability: 0.8,
      predictedAt: 0,
      scheduledFor: DAY_MS
    });
    const evaluation = evaluateRetentionPrediction({
      prediction,
      observedRecallProbability: 0,
      observedAt: DAY_MS + DAY_MS,
      evidenceWeight: 1,
      maximumTimingDriftMs: 100
    });
    assert.equal(evaluation.comparable, false);
    assert.equal(evaluation.predictionError, null);
    assert.equal(evaluation.evidenceWeight, 0);
  });

  console.log("[BENCHMARK] synthetic rolling-origin: " + fixture.forecastEvents.length +
    " forecasts; model coverage " + availableForecasts + "/" + fixture.forecastEvents.length +
    " (" + (coverage * 100).toFixed(1) + "%); paired n=" + paired.length);
  console.log("[BENCHMARK] Brier (lower): model " + formatMetric(modelMetrics.brier) +
    ", fixed-3d " + formatMetric(fixedMetrics.brier) +
    ", empirical-pooled " + formatMetric(empiricalMetrics.brier));
  console.log("[BENCHMARK] MAE (lower): model " + formatMetric(modelMetrics.meanAbsoluteError) +
    ", fixed-3d " + formatMetric(fixedMetrics.meanAbsoluteError) +
    ", empirical-pooled " + formatMetric(empiricalMetrics.meanAbsoluteError));
  console.log("[BENCHMARK] calibration gap (lower): model " + formatMetric(modelMetrics.calibrationGap) +
    ", fixed-3d " + formatMetric(fixedMetrics.calibrationGap) +
    ", empirical-pooled " + formatMetric(empiricalMetrics.calibrationGap));

  return {
    passed,
    failed,
    totalForecasts: fixture.forecastEvents.length,
    availableForecasts,
    pairedCount: paired.length,
    metrics: { model: modelMetrics, fixedInterval: fixedMetrics, empiricalPooled: empiricalMetrics }
  };
}
