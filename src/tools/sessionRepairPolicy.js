// Finite first-pass → repair-sweep → future-obligation policy.
// This is a pure policy foundation; it does not yet change the live Memory queue.

export const DEFAULT_REPAIR_POLICY = Object.freeze({
  includeUncertain: true,
  uncertaintyThreshold: 0.55,
  maxAdditionalAttempts: 1
});

function confidence(value) {
  // Missing confidence is unknown, not a reported value of zero.
  if (value == null || (typeof value === "string" && value.trim() === "")) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : null;
}

function outcomeOf(item) {
  if (item?.correctness) return item.correctness;
  if (item?.grade === "didnt_know") return "incorrect";
  if (item?.grade === "kinda") return "partial";
  if (item?.grade === "easy") return "correct";
  return "unknown";
}

/**
 * Select items for a shuffled end-of-first-pass repair sweep.
 * Failed/partial retrieval and meaningful uncertainty are separate reasons.
 * For marks-based questions, the caller should classify a repair need from
 * the relevant parts/skills; a non-perfect percentage alone is not enough.
 */
export function selectRepairSweepCandidates(items = [], {
  includeUncertain = DEFAULT_REPAIR_POLICY.includeUncertain,
  uncertaintyThreshold = DEFAULT_REPAIR_POLICY.uncertaintyThreshold,
  random = Math.random
} = {}) {
  const parsedThreshold = Number(uncertaintyThreshold);
  const threshold = Number.isFinite(parsedThreshold)
    ? Math.max(0, Math.min(1, parsedThreshold))
    : DEFAULT_REPAIR_POLICY.uncertaintyThreshold;
  const seen = new Set();
  const candidates = [];

  for (const item of Array.isArray(items) ? items : []) {
    const id = String(item?.id || item?.targetId || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const result = outcomeOf(item);
    const reasons = [];
    if (result === "incorrect") reasons.push("missed");
    else if (result === "partial") reasons.push("partial");
    if (item.needsRepair === true && !reasons.includes("explicit-follow-up")) {
      reasons.push("explicit-follow-up");
    }

    const reportedConfidence = confidence(item.confidence);
    const modelUncertainty = confidence(item.uncertainty);
    if (includeUncertain && reportedConfidence !== null && reportedConfidence <= threshold) {
      reasons.push("self-reported-uncertainty");
    }
    if (includeUncertain && modelUncertainty !== null && modelUncertainty >= threshold) {
      reasons.push("model-uncertainty");
    }

    if (reasons.length) candidates.push({ ...item, id, repairReasons: [...new Set(reasons)] });
  }

  // Fisher–Yates keeps the sweep order independent of priority/first-pass order.
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const draw = Number(random());
    const j = Math.max(0, Math.min(i, Math.floor((Number.isFinite(draw) ? draw : 0) * (i + 1))));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  return candidates;
}

/**
 * additionalAttempts is the number of repair attempts already completed,
 * including the attempt whose result is being classified.
 */
export function classifyRepairAttempt({
  succeeded = false,
  additionalAttempts = 0,
  maxAdditionalAttempts = DEFAULT_REPAIR_POLICY.maxAdditionalAttempts
} = {}) {
  const attempts = Math.max(0, Math.floor(Number(additionalAttempts) || 0));
  const limit = Math.max(0, Math.floor(Number(maxAdditionalAttempts) || 0));
  if (succeeded) return { disposition: "resolved-for-now", additionalAttempts: attempts };
  if (attempts < limit) {
    return { disposition: "another-repair-opportunity", additionalAttempts: attempts };
  }
  return {
    disposition: "future-obligation",
    additionalAttempts: attempts,
    reason: "in-session-repair-limit-reached"
  };
}

export function getSessionLearningPhase({
  firstPassComplete = false,
  repairItemsRemaining = 0,
  currentItemPhase = null
} = {}) {
  if (!firstPassComplete || currentItemPhase === "first-pass") return "first-pass";
  if (Number(repairItemsRemaining) > 0 || currentItemPhase === "repair-sweep") return "repair-sweep";
  return "completed";
}
