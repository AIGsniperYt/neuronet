// Persisted Memory state conversion shared by the Memory UI and focused tests.
// Keep this module pure: it must not depend on the DOM, IndexedDB or session state.

const VALID_GRADES = new Set(["easy", "kinda", "didnt_know"]);
const VALID_PHASES = new Set(["new", "warming", "stabilising", "stable", "mastered"]);

export const MEMORY_STATE_FIELDS = Object.freeze([
  "S",
  "D",
  "U",
  "interval",
  "nextReview",
  "lastReview",
  "reviewCount",
  "expectedTime",
  "avgTime",
  "timeVariance",
  "consistency",
  "confidence",
  "L_phase",
  "easyStreak",
  "recentGrades",
  "lastGrade"
]);

function finiteNumber(value, fallback, min, max) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string" && value.trim() === "") return fallback;

  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function nonNegativeInteger(value, fallback = 0) {
  return Math.floor(finiteNumber(value, fallback, 0, Number.MAX_SAFE_INTEGER));
}

function timestamp(value) {
  if (value === null || value === undefined || value === "") return null;

  if (value instanceof Date) {
    const milliseconds = value.getTime();
    return Number.isFinite(milliseconds) && milliseconds > 0 ? milliseconds : null;
  }

  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric > 0) return numeric;

  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  return null;
}

function grade(value) {
  return VALID_GRADES.has(value) ? value : null;
}

function phase(value) {
  return VALID_PHASES.has(value) ? value : null;
}

export function getMemoryStateFromMeta(meta = {}) {
  const source = meta && typeof meta === "object" ? meta : {};
  const expectedTime = finiteNumber(source.expectedTime, 4, 1, 120);
  const recentGrades = Array.isArray(source.recentGrades)
    ? source.recentGrades.filter((entry) => VALID_GRADES.has(entry)).slice(-6)
    : [];

  return {
    S: finiteNumber(source.S, 1, 0.1, 1000),
    D: finiteNumber(source.D, 1, 0.1, 1000),
    U: finiteNumber(source.U, 0.5, 0, 1),
    interval: finiteNumber(source.interval, 0, 0, 365),
    nextReview: timestamp(source.nextReview),
    lastReview: timestamp(source.lastReview),
    reviewCount: nonNegativeInteger(source.reviewCount),
    expectedTime,
    avgTime: finiteNumber(source.avgTime, expectedTime, 0.2, 240),
    timeVariance: finiteNumber(source.timeVariance, 0.7, 0, 1000),
    consistency: finiteNumber(source.consistency, 0.7, 0, 1),
    confidence: finiteNumber(source.confidence, 0.7, 0, 1),
    L_phase: phase(source.L_phase),
    easyStreak: nonNegativeInteger(source.easyStreak),
    recentGrades,
    lastGrade: grade(source.lastGrade)
  };
}

export function mergeMemoryStateIntoMeta(existingMeta = {}, memoryState = {}) {
  const nextMeta = {
    ...(existingMeta && typeof existingMeta === "object" ? existingMeta : {})
  };
  const source = memoryState && typeof memoryState === "object" ? memoryState : {};

  for (const field of MEMORY_STATE_FIELDS) {
    // Undefined means "not supplied"; null remains a meaningful explicit reset.
    if (!Object.prototype.hasOwnProperty.call(source, field) || source[field] === undefined) {
      continue;
    }

    nextMeta[field] = Array.isArray(source[field]) ? [...source[field]] : source[field];
  }

  return nextMeta;
}
