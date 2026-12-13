// Pure learner-profile defaults, normalisation and adaptation.
// These functions preserve the pre-M1 heuristic exactly; they make the current
// profile behaviour independently testable before any calibration redesign.

import { DEFAULT_MEMORY_PHASE_THRESHOLDS } from "./memoryPolicy.js";

function clampNumber(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function createDefaultUserLearningProfile(updatedAt = Date.now()) {
  return {
    learningSpeedFactor: 1,
    retentionCurveSlope: 1,
    noiseTolerance: 0.65,
    stabilityGainRate: 1,
    forgettingResistance: 1,
    optimalRepetitionRange: [3, 5],
    expectedTrialsToMastery: 5,
    heapSensitivity: 1,
    baseRetentionStrength: 1,
    phaseThresholds: { ...DEFAULT_MEMORY_PHASE_THRESHOLDS },
    phaseDistributionHistory: {},
    updatedAt
  };
}

export function normalizeUserLearningProfile(
  profile = {},
  defaults = createDefaultUserLearningProfile()
) {
  const merged = {
    ...defaults,
    ...profile,
    phaseThresholds: {
      ...defaults.phaseThresholds,
      ...(profile.phaseThresholds || {})
    },
    phaseDistributionHistory: {
      ...defaults.phaseDistributionHistory,
      ...(profile.phaseDistributionHistory || {})
    }
  };
  merged.learningSpeedFactor = clampNumber(Number(merged.learningSpeedFactor), 0.45, 1.8);
  merged.retentionCurveSlope = clampNumber(Number(merged.retentionCurveSlope), 0.5, 1.8);
  merged.noiseTolerance = clampNumber(Number(merged.noiseTolerance), 0.25, 0.95);
  merged.stabilityGainRate = clampNumber(Number(merged.stabilityGainRate), 0.5, 1.8);
  merged.forgettingResistance = clampNumber(Number(merged.forgettingResistance), 0.5, 1.8);
  merged.expectedTrialsToMastery = clampNumber(Number(merged.expectedTrialsToMastery), 2, 12);
  merged.heapSensitivity = clampNumber(Number(merged.heapSensitivity), 0.45, 1.8);
  merged.baseRetentionStrength = clampNumber(Number(merged.baseRetentionStrength), 0.5, 2);
  if (!Array.isArray(merged.optimalRepetitionRange)) {
    merged.optimalRepetitionRange = defaults.optimalRepetitionRange;
  }
  merged.optimalRepetitionRange = [
    clampNumber(Number(merged.optimalRepetitionRange[0]), 2, 8),
    clampNumber(Number(merged.optimalRepetitionRange[1]), 3, 14)
  ];
  if (merged.optimalRepetitionRange[1] < merged.optimalRepetitionRange[0]) {
    merged.optimalRepetitionRange[1] = merged.optimalRepetitionRange[0] + 1;
  }
  return merged;
}

export function updateUserLearningModel(userProfile, outcome = {}) {
  const profile = normalizeUserLearningProfile(userProfile);
  const previous = outcome.previousMemoryState || {};
  const updated = outcome.updatedMemoryState || {};
  const gradeNorm = outcome.grade === "easy" ? 1 : outcome.grade === "kinda" ? 0 : -1;
  const expectedSeconds = clampNumber(Number(previous.expectedTime ?? 4), 1, 120);
  const actualSeconds = clampNumber(Number(outcome.responseTimeMs ?? 4000) / 1000, 0.2, 240);
  const timeEffect = 1 / (1 + Math.exp(2 * ((actualSeconds / expectedSeconds) - 1)));
  const stabilityDelta = Number(updated.S || 0) - Number(previous.S || 0);
  const alpha = 0.08;

  const speedTarget = gradeNorm > 0 && timeEffect > 0.5 ? 1.18 : gradeNorm < 0 && (previous.reviewCount || 0) >= 3 ? 0.9 : 1;
  profile.learningSpeedFactor = clampNumber(profile.learningSpeedFactor * (1 - alpha) + speedTarget * alpha, 0.45, 1.8);

  const stabilityTarget = stabilityDelta > 0 ? 1.12 : gradeNorm < 0 ? 0.92 : 1;
  profile.stabilityGainRate = clampNumber(profile.stabilityGainRate * 0.93 + stabilityTarget * 0.07, 0.5, 1.8);

  const forgettingTarget = gradeNorm < 0 && (previous.reviewCount || 0) >= 3 ? 0.9 : gradeNorm > 0 ? 1.08 : 1;
  profile.forgettingResistance = clampNumber(profile.forgettingResistance * 0.94 + forgettingTarget * 0.06, 0.5, 1.8);

  const noiseTarget = (previous.reviewCount || 0) < 3 ? 0.8 : outcome.grade === "kinda" ? 0.7 : 0.6;
  profile.noiseTolerance = clampNumber(profile.noiseTolerance * 0.94 + noiseTarget * 0.06, 0.25, 0.95);

  const mastered = updated.L_phase === "mastered" || updated.L_phase === "stable";
  const trialsTarget = mastered ? clampNumber(Number(updated.reviewCount || profile.expectedTrialsToMastery), 2, 12) : clampNumber(Number(updated.reviewCount || 1) + 2, 2, 12);
  profile.expectedTrialsToMastery = clampNumber(profile.expectedTrialsToMastery * 0.9 + trialsTarget * 0.1, 2, 12);
  profile.optimalRepetitionRange = [
    clampNumber(Math.round(profile.expectedTrialsToMastery - 1), 2, 8),
    clampNumber(Math.round(profile.expectedTrialsToMastery + 2), 3, 14)
  ];

  const heapTarget = outcome.heapSize > 100 ? 1.2 : outcome.heapSize < 20 ? 0.8 : 1;
  profile.heapSensitivity = clampNumber(profile.heapSensitivity * 0.95 + heapTarget * 0.05, 0.45, 1.8);

  const phase = updated.L_phase || outcome.phase || "new";
  profile.phaseDistributionHistory[phase] = (profile.phaseDistributionHistory[phase] || 0) + 1;
  profile.phaseThresholds = {
    ...profile.phaseThresholds,
    warmingReviews: clampNumber(Math.round(Math.min(3, Math.max(1, profile.expectedTrialsToMastery * 0.35))), 1, 3),
    stabilisingReviews: clampNumber(Math.round(profile.expectedTrialsToMastery), 3, 8),
    stableUncertainty: clampNumber(0.35 + (profile.noiseTolerance - 0.65) * 0.2, 0.25, 0.5),
    masteredStability: clampNumber(7 + (profile.expectedTrialsToMastery - 5) * 0.6, 5, 12),
    masteredEasyStreak: clampNumber(Math.round(profile.expectedTrialsToMastery / 2), 2, 5)
  };
  profile.updatedAt = Number(outcome.updatedAt) || Date.now();
  return normalizeUserLearningProfile(profile);
}
