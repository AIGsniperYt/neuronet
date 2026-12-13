// Persisted Memory state conversion shared by the Memory UI and focused tests.
// Current-schema only: defaults describe a genuinely new, unreviewed item.
// Historical schema compatibility belongs in an explicit one-time data migration.

export const MEMORY_STATE_DEFAULTS = Object.freeze({
  S: 1,
  D: 1,
  U: 0.5,
  interval: 0,
  nextReview: null,
  lastReview: null,
  reviewCount: 0,
  expectedTime: 4,
  avgTime: 4,
  timeVariance: 0.7,
  consistency: 0.7,
  confidence: 0.7,
  L_phase: "new",
  easyStreak: 0,
  recentGrades: Object.freeze([]),
  lastGrade: null
});

export const MEMORY_STATE_FIELDS = Object.freeze(Object.keys(MEMORY_STATE_DEFAULTS));

export function getMemoryStateFromMeta(meta = {}) {
  const source = meta || {};
  const state = {};

  for (const field of MEMORY_STATE_FIELDS) {
    state[field] = Object.prototype.hasOwnProperty.call(source, field)
      ? source[field]
      : MEMORY_STATE_DEFAULTS[field];
  }

  state.recentGrades = [...state.recentGrades];
  return state;
}

export function mergeMemoryStateIntoMeta(existingMeta = {}, memoryState = {}) {
  return {
    ...(existingMeta || {}),
    ...memoryState,
    recentGrades: [...memoryState.recentGrades]
  };
}
