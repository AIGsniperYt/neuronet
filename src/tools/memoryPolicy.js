// Pure Memory policy functions extracted from memoryTool.js.
// Keep these policies deterministic and independently testable. This extraction
// intentionally preserves the pre-M1 behaviour; changes to learning behaviour
// should be proposed and validated separately.

export const DEFAULT_MEMORY_PHASE_THRESHOLDS = Object.freeze({
  warmingReviews: 2,
  stabilisingReviews: 5,
  stableUncertainty: 0.32,
  masteredStability: 8,
  masteredEasyStreak: 3
});

function clampNumber(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function getUserLearningPhase(cardOrMemoryState, userProfile = {}) {
  const ms = cardOrMemoryState?.memoryState || cardOrMemoryState || {};
  const reviewCount = Number(ms.reviewCount || 0);
  const recentGrades = Array.isArray(ms.recentGrades) ? ms.recentGrades : [];
  const easyCount = recentGrades.filter((grade) => grade === "easy").length;
  const gradeVariety = new Set(recentGrades).size;
  const easyStreak = Number(ms.easyStreak || 0);
  const thresholds = userProfile.phaseThresholds || DEFAULT_MEMORY_PHASE_THRESHOLDS;

  if (reviewCount === 0) return "new";
  if (reviewCount <= thresholds.warmingReviews) return "warming";
  if (
    Number(ms.S || 0) >= thresholds.masteredStability
    && easyStreak >= thresholds.masteredEasyStreak
    && Number(ms.U ?? 1) < thresholds.stableUncertainty
  ) {
    return "mastered";
  }
  if (
    (easyCount >= Math.max(2, recentGrades.length - 1) && Number(ms.U ?? 1) <= thresholds.stableUncertainty)
    || easyStreak >= thresholds.masteredEasyStreak
  ) {
    return "stable";
  }
  if (
    reviewCount <= Math.max(thresholds.stabilisingReviews, Math.round(userProfile.expectedTrialsToMastery || 5))
    || gradeVariety > 1
  ) {
    return "stabilising";
  }
  return Number(ms.U ?? 1) <= thresholds.stableUncertainty ? "stable" : "stabilising";
}

export function getPhaseMultiplier(phase) {
  switch (phase) {
    case "new": return 0.45;
    case "warming": return 0.85;
    case "stabilising": return 1.1;
    case "stable": return 1.35;
    case "mastered": return 0.9;
    default: return 1;
  }
}

export function getAdaptiveWeights(userProfile = {}, phase, heapSize = 0) {
  const heapFactor = Math.max(1, Math.log((heapSize || 0) + 1));
  const phaseMultiplier = getPhaseMultiplier(phase);
  const learningSpeed = clampNumber(Number(userProfile.learningSpeedFactor || 1), 0.45, 1.8);
  const stabilityGain = clampNumber(Number(userProfile.stabilityGainRate || 1), 0.5, 1.8);
  const forgettingResistance = clampNumber(Number(userProfile.forgettingResistance || 1), 0.5, 1.8);
  const heapSensitivity = clampNumber(Number(userProfile.heapSensitivity || 1), 0.45, 1.8);

  return {
    alphaEffective: 0.25 * learningSpeed * phaseMultiplier * stabilityGain,
    betaEffective: 0.2 * learningSpeed * phaseMultiplier,
    gammaEffective: 0.2 * phaseMultiplier / forgettingResistance,
    heapFactor,
    phaseMultiplier,
    intervalScale: 1 / Math.max(1, heapFactor * heapSensitivity)
  };
}

export const MEMORY_PRIORITY_POLICY_VERSION = 1;

/**
 * Return the exact components used by the existing Memory priority score.
 * This is descriptive, not a new prioritisation policy: computeMemoryPriority
 * delegates to it so the displayed factor contributions and live score cannot
 * drift apart.
 */
export function explainMemoryPriority(memoryState = {}, nowMs = Date.now(), quotePriority = null, context = {}, userProfile = {}) {
  let overdueDays;
  if (Number.isFinite(Number(memoryState.nextReview)) && memoryState.nextReview > 0) {
    overdueDays = (nowMs - Number(memoryState.nextReview)) / 86400000;
  } else {
    overdueDays = 0;
  }
  const uncertainty = clampNumber(Number(memoryState.U ?? 0.5), 0, 1);
  const phase = context.phase || getUserLearningPhase(memoryState, userProfile);
  const heapSize = Number(context.heapSize ?? 0);
  const heapFactor = Math.max(1, Math.log(heapSize + 1));
  const normalizationFactor = Math.sqrt(heapFactor);
  const phaseBoost = phase === "new" ? 0.6
    : phase === "warming" ? 0.45
      : phase === "stabilising" ? 0.3
        : phase === "mastered" ? -0.4
          : 0;
  const priority = quotePriority === null || quotePriority === undefined
    ? null
    : clampNumber(Number(quotePriority), 1, 5);
  const components = [
    { code: "base", label: "Baseline priority", rawContribution: 1 },
    { code: "overdue", label: "Time overdue", rawContribution: overdueDays },
    { code: "uncertainty", label: "Memory uncertainty", rawContribution: uncertainty * 0.8 },
    { code: "learning-phase", label: "Learning phase adjustment", rawContribution: phaseBoost },
    ...(priority === null ? [] : [{
      code: "importance",
      label: "Learner-assigned importance",
      rawContribution: (priority - 1) * 2
    }])
  ];
  const rawScore = components.reduce((sum, component) => sum + component.rawContribution, 0);
  return {
    policyVersion: MEMORY_PRIORITY_POLICY_VERSION,
    score: rawScore / normalizationFactor,
    rawScore,
    normalizationFactor,
    inputs: {
      overdueDays,
      uncertainty,
      phase,
      phaseBoost,
      importance: priority,
      heapSize,
      heapFactor
    },
    factors: components.map((component) => ({
      ...component,
      contribution: component.rawContribution / normalizationFactor
    }))
  };
}

export function computeMemoryPriority(memoryState = {}, nowMs = Date.now(), quotePriority = null, context = {}, userProfile = {}) {
  return explainMemoryPriority(memoryState, nowMs, quotePriority, context, userProfile).score;
}

// Return policy settings only. memoryTool.js still builds the route scope from
// live system-state summaries.
export function selectLearningRoutePolicy({ systemState = {}, startType = "cold_start", heapSize = 0 } = {}) {
  let mode = "global_srs";
  let heapConstruction = "global";
  let samplingStrategy = "mixed";
  let aggressiveness = 0.35;
  let interleaveRate = 0.08;

  if (heapSize < 20) {
    mode = "global_srs";
    heapConstruction = "global";
    samplingStrategy = "priority";
    aggressiveness = 0.25;
    interleaveRate = 0.05;
  } else if (startType === "cold_start" && heapSize >= 80 && systemState.clusterEntropy > 1) {
    mode = "rapid_sweep";
    heapConstruction = "sampled";
    samplingStrategy = "stratified";
    aggressiveness = 0.55;
    interleaveRate = 0.12;
  } else if (systemState.newCardRatio > 0.6 || (startType === "cold_start" && systemState.newCardRatio > 0.35)) {
    mode = "focused_block";
    heapConstruction = "local";
    samplingStrategy = "mixed";
    aggressiveness = 0.72;
    interleaveRate = 0.15;
  } else if (
    startType === "warm_start"
    && (systemState.decayingMasteredRatio > 0.08
      || systemState.recentFailureRate > 0.18
      || systemState.instabilityScore > 0.95)
  ) {
    mode = "repair_cycle";
    heapConstruction = "clustered";
    samplingStrategy = "uncertainty";
    aggressiveness = 0.62;
    interleaveRate = 0.22;
  } else if (systemState.masteryRatio > 0.55 && systemState.avgUncertainty < 0.42) {
    mode = "global_srs";
    heapConstruction = "global";
    samplingStrategy = "priority";
    aggressiveness = 0.3;
    interleaveRate = 0.08;
  } else {
    mode = "focused_block";
    heapConstruction = "local";
    samplingStrategy = "mixed";
    aggressiveness = 0.58;
    interleaveRate = 0.16;
  }

  return { mode, startType, heapConstruction, samplingStrategy, aggressiveness, interleaveRate };
}

export function shouldReinsertReviewedCard(card, grade, route, { focusedBlockComplete = false } = {}) {
  if (!card?.memoryState) return false;
  // Manual heaps and Scheduler-scoped activities are finite by contract.
  // The Scheduler owns bounded repair/requeueing for its item; Memory must not
  // silently turn one scheduled item into an unbounded standalone SRS queue.
  if (route?.mode === "manual_heap" || route?.schedulerScopedItem === true) return false;
  if (grade === "didnt_know") return true;
  if (route?.mode === "rapid_sweep") return grade !== "easy" || Number(card.memoryState.U ?? 1) > 0.65;
  if (route?.mode === "repair_cycle") return grade !== "easy" || Number(card.memoryState.U ?? 1) > 0.42;
  if (route?.mode === "focused_block") return grade !== "easy" || !focusedBlockComplete;
  return true;
}


// Current item-level S/D/U transition. Extracted unchanged from the Memory UI
// so its mathematics can be regression-tested before M1 calibration.
export function updateCardMemoryState(
  memoryState,
  { grade, responseTimeMs, confidence, phase = null, weights = null },
  nowMs,
  { userProfile = {}, heapSize = 0 } = {}
) {
    const gradeNorm = grade === "easy" ? 1 : grade === "kinda" ? 0 : -1;
    const gradeAbs = Math.abs(gradeNorm);
    const effectivePhase = phase || getUserLearningPhase(memoryState, userProfile);
    const adaptiveWeights = weights || getAdaptiveWeights(userProfile, effectivePhase, heapSize);

    const expectedSeconds = clampNumber(Number(memoryState.expectedTime ?? 4), 1, 120);
    const actualSeconds = clampNumber(Number(responseTimeMs ?? 4000) / 1000, 0.2, 240);

    const TF = actualSeconds / expectedSeconds;
    const T_effect = 1 / (1 + Math.exp(2 * (TF - 1)));

    let S = memoryState.S;
    S = S * (1 + adaptiveWeights.alphaEffective * gradeNorm * T_effect) - 0.15 * (1 - T_effect) * (gradeAbs + 0.2);
    S = clampNumber(S, 0.1, 1000);

    let D = memoryState.D;
    D = D * (1 - adaptiveWeights.betaEffective * gradeNorm * T_effect) + 0.1 * (1 - gradeAbs) * (1 - T_effect);
    D = clampNumber(D, 0.1, 1000);

    let consistency = clampNumber(memoryState.consistency ?? 0.7, 0, 1);
    consistency = clampNumber(consistency + 0.05 * gradeNorm * T_effect - 0.02 * (1 - T_effect), 0, 1);

    let U = memoryState.U;
    U = U + adaptiveWeights.gammaEffective * (1 - consistency) + 0.15 * (1 - T_effect);
    U = clampNumber(U, 0, 1);

    const I_base = S / (D + 0.5);
    const earlyLearningGate = Number(memoryState.reviewCount || 0) < 3;
    const earlyMultiplier = earlyLearningGate ? (gradeNorm < 0 ? 0.9 : 1.05) : (1 + 0.8 * gradeNorm * T_effect);
    let intervalDays = I_base * earlyMultiplier * adaptiveWeights.intervalScale;
    intervalDays = clampNumber(intervalDays, 0.1, 365);

    const intervalMs = intervalDays * 86400000;
    const uncertaintyFactor = 1 - 0.2 * U;
    const nextReview = nowMs + intervalMs * uncertaintyFactor;

    const avgTimePrev = clampNumber(Number(memoryState.avgTime ?? expectedSeconds), 0.2, 240);
    const avgTime = clampNumber(avgTimePrev * 0.8 + actualSeconds * 0.2, 0.2, 240);
    const timeVariancePrev = clampNumber(Number(memoryState.timeVariance ?? 0.7), 0, 1000);
    const timeVariance = clampNumber(timeVariancePrev * 0.8 + Math.pow(actualSeconds - avgTime, 2) * 0.2, 0, 1000);

    const reviewCount = (memoryState.reviewCount ?? 0) + 1;
    const confidenceBase = confidence ?? memoryState.confidence ?? 0.7;
    const confidenceOut = clampNumber(confidenceBase + 0.06 * gradeNorm - 0.03 * (1 - T_effect), 0, 1);
    const recentGrades = [...(Array.isArray(memoryState.recentGrades) ? memoryState.recentGrades : []), grade].slice(-6);
    const easyStreak = grade === "easy" ? Number(memoryState.easyStreak || 0) + 1 : 0;
    const L_phase = getUserLearningPhase({ ...memoryState, S, U, reviewCount, recentGrades, easyStreak }, userProfile);

    return {
      ...memoryState,
      S,
      D,
      U,
      interval: intervalDays,
      nextReview,
      lastReview: nowMs,
      reviewCount,
      avgTime,
      timeVariance,
      consistency,
      confidence: confidenceOut,
      L_phase,
      easyStreak,
      recentGrades,
      lastGrade: grade
    };
  }

