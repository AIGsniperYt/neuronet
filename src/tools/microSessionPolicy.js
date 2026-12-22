// Explainable daily allocation into small, finite learning sessions.
// Candidate priority is supplied by the wider learning planner; this module
// packs mixed learning activities without assuming that every item is a card.

export const DAILY_CAPACITY_ESTIMATION_POLICY_VERSION = 2;

function median(sortedValues) {
  if (!sortedValues.length) return null;
  const middle = Math.floor(sortedValues.length / 2);
  return sortedValues.length % 2
    ? sortedValues[middle]
    : (sortedValues[middle - 1] + sortedValues[middle]) / 2;
}

function finiteNonNegative(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function isEssentialCandidate(item) {
  // The essential floor is an allocation guarantee, not merely a reported
  // duration total. Carried-forward obligations are essential by policy.
  return item?.essential === true || item?.futureObligation === true;
}

function candidateOrder(a, b) {
  const aEssential = isEssentialCandidate(a);
  const bEssential = isEssentialCandidate(b);
  if (aEssential !== bEssential) return aEssential ? -1 : 1;

  // Preserve shared priority ordering within the essential and discretionary
  // tiers. Essential status is a tier boundary, not another numeric bonus.
  const scoreDelta = (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0);
  if (scoreDelta) return scoreDelta;
  // Preserve the resolver's deterministic tie-breaks through this allocator.
  const aDecisionOrder = Number.isSafeInteger(a.decisionOrder) ? a.decisionOrder : Infinity;
  const bDecisionOrder = Number.isSafeInteger(b.decisionOrder) ? b.decisionOrder : Infinity;
  if (aDecisionOrder !== bDecisionOrder) return aDecisionOrder - bDecisionOrder;
  const aDue = a.dueAt == null || a.dueAt === "" ? Infinity : Number(a.dueAt);
  const bDue = b.dueAt == null || b.dueAt === "" ? Infinity : Number(b.dueAt);
  const normalizedADue = Number.isFinite(aDue) ? aDue : Infinity;
  const normalizedBDue = Number.isFinite(bDue) ? bDue : Infinity;
  if (normalizedADue !== normalizedBDue) return normalizedADue - normalizedBDue;
  return String(a.id).localeCompare(String(b.id));
}

/**
 * Use self-reported availability as the hard ceiling and observed typical
 * productive time as a soft anchor. stretchRatio is deliberately configurable.
 */
export function resolveDailyStudyBudget({
  selfReportedAvailableMs = null,
  historicalDailySamples = [],
  minHistoryDays = 4,
  stretchRatio = 0.2
} = {}) {
  const reported = finiteNonNegative(selfReportedAvailableMs);
  const validHistory = (Array.isArray(historicalDailySamples) ? historicalDailySamples : [])
    .map(sample => finiteNonNegative(typeof sample === "number" ? sample : sample?.productiveStudyMs))
    .filter(value => value !== null && value > 0);
  const sorted = validHistory.slice().sort((a, b) => a - b);
  const historicalMedian = median(sorted);
  const historicalMedianAbsoluteDeviation = historicalMedian === null
    ? null
    : median(sorted.map((value) => Math.abs(value - historicalMedian)).sort((a, b) => a - b));
  const capacityVariabilityRatio = historicalMedian > 0 && historicalMedianAbsoluteDeviation !== null
    ? historicalMedianAbsoluteDeviation / historicalMedian
    : null;
  const requiredHistory = Math.max(1, Math.floor(Number(minHistoryDays) || 4));
  const enoughHistory = sorted.length >= requiredHistory;
  const capacityStabilityFactor = enoughHistory && capacityVariabilityRatio !== null
    ? 1 / (1 + capacityVariabilityRatio)
    : null;
  const parsedStretch = Number(stretchRatio);
  const stretch = Number.isFinite(parsedStretch) ? Math.max(0, Math.min(1, parsedStretch)) : 0.2;
  // The MAD-based stability factor only tempers the discretionary uplift above
  // the robust median. It never overrides reported availability or the later
  // essential-work floor.
  const effectiveStretchRatio = enoughHistory
    ? stretch * (capacityStabilityFactor ?? 1)
    : stretch;

  let suggestedStudyMs = null;
  let basis = "unavailable";
  if (reported !== null && enoughHistory && historicalMedian !== null) {
    suggestedStudyMs = Math.min(
      reported,
      historicalMedian + (reported - Math.min(reported, historicalMedian)) * effectiveStretchRatio
    );
    basis = "reported-availability-with-observed-capacity";
  } else if (reported !== null) {
    suggestedStudyMs = reported;
    basis = "self-reported-availability";
  } else if (enoughHistory && historicalMedian !== null) {
    suggestedStudyMs = historicalMedian;
    basis = "observed-capacity";
  }

  return {
    capacityPolicyVersion: DAILY_CAPACITY_ESTIMATION_POLICY_VERSION,
    selfReportedAvailableMs: reported,
    historicalMedianMs: historicalMedian,
    historicalMedianAbsoluteDeviationMs: historicalMedianAbsoluteDeviation,
    capacityVariabilityRatio,
    capacityStabilityFactor,
    effectiveStretchRatio: enoughHistory ? effectiveStretchRatio : null,
    historyDays: sorted.length,
    suggestedStudyMs: suggestedStudyMs === null ? null : Math.round(suggestedStudyMs),
    basis,
    confidence: enoughHistory ? "historical" : reported !== null ? "self-reported" : "insufficient"
  };
}

/**
 * Allocate candidates into ordered micro-sessions.
 * Durations are study time only; recovery breaks do not consume the study budget.
 * Items exceeding the daily budget are deferred, never silently discarded.
 */
export function buildMicroSessionPlan({
  candidates = [],
  dailyStudyBudgetMs,
  sessionTargetMs,
  maxContinuousStudyMs = null,
  recoveryBreakMs = null,
  maxItemsPerSession = Infinity
} = {}) {
  const budget = finiteNonNegative(dailyStudyBudgetMs);
  const target = finiteNonNegative(sessionTargetMs);
  if (budget === null || target === null || budget <= 0 || target <= 0) {
    throw new TypeError("Positive dailyStudyBudgetMs and sessionTargetMs are required.");
  }

  const seen = new Set();
  const ordered = (Array.isArray(candidates) ? candidates : [])
    .filter(item => item && String(item.id || "").trim())
    .filter(item => {
      const id = String(item.id).trim();
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .filter(item => finiteNonNegative(item.estimatedDurationMs) !== null
      && Number(item.estimatedDurationMs) > 0)
    .slice()
    .sort(candidateOrder);

  const sessions = [];
  const deferred = [];
  let sessionItems = [];
  let sessionMs = 0;
  let totalStudyMs = 0;
  const itemLimit = Number.isFinite(Number(maxItemsPerSession))
    ? Math.max(1, Math.floor(Number(maxItemsPerSession)))
    : Infinity;

  const closeSession = () => {
    if (!sessionItems.length) return;
    sessions.push({
      index: sessions.length + 1,
      items: sessionItems,
      estimatedStudyMs: sessionMs,
      overTarget: sessionMs > target
    });
    totalStudyMs += sessionMs;
    sessionItems = [];
    sessionMs = 0;
  };

  for (const item of ordered) {
    const duration = Number(item.estimatedDurationMs);
    if (totalStudyMs + sessionMs + duration > budget) {
      deferred.push({
        id: String(item.id),
        reason: "daily-study-budget-exhausted",
        activity: String(item.activity || (String(item.id).startsWith("exam-question:") ? "exam-question" : "memory")),
        kind: String(item.kind || "learning-item"),
        estimatedDurationMs: duration,
        priorityScore: Number(item.priorityScore) || 0,
        decisionOrder: Number.isSafeInteger(item.decisionOrder) ? item.decisionOrder : null,
        nativePriorityScore: Number.isFinite(Number(item.nativePriorityScore)) ? Number(item.nativePriorityScore) : null,
        relativePriority: Number.isFinite(Number(item.relativePriority)) ? Number(item.relativePriority) : null,
        strategicAdjustment: Number.isFinite(Number(item.strategicAdjustment)) ? Number(item.strategicAdjustment) : 0,
        essential: isEssentialCandidate(item),
        futureObligation: item.futureObligation === true,
        reactivationObligations: Array.isArray(item.reactivationObligations)
          ? JSON.parse(JSON.stringify(item.reactivationObligations))
          : [],
        priorityReasons: Array.isArray(item.reasons) ? item.reasons.map((reason) => ({ ...reason })) : [],
        decisionInputs: item.decisionInputs && typeof item.decisionInputs === "object"
          ? JSON.parse(JSON.stringify(item.decisionInputs))
          : null,
        selectionReason: String(item.selectionReason || "Selected by the learning planner.")
      });
      continue;
    }

    const wouldExceedTarget = sessionItems.length > 0
      && (sessionMs + duration > target || sessionItems.length >= itemLimit);
    if (wouldExceedTarget) closeSession();

    sessionItems.push({
      id: String(item.id),
      sourceId: item.sourceId == null ? null : String(item.sourceId),
      actionIds: Array.isArray(item.actionIds) ? [...new Set(item.actionIds.map(String).map((id) => id.trim()).filter(Boolean))].sort() : [],
      objectiveIds: Array.isArray(item.objectiveIds) ? [...new Set(item.objectiveIds.map(String).map((id) => id.trim()).filter(Boolean))].sort() : [],
      activity: String(item.activity || (String(item.id).startsWith("exam-question:") ? "exam-question" : "memory")),
      kind: String(item.kind || "learning-item"),
      estimatedDurationMs: duration,
      priorityScore: Number(item.priorityScore) || 0,
      decisionOrder: Number.isSafeInteger(item.decisionOrder) ? item.decisionOrder : null,
      nativePriorityScore: Number.isFinite(Number(item.nativePriorityScore)) ? Number(item.nativePriorityScore) : null,
      relativePriority: Number.isFinite(Number(item.relativePriority)) ? Number(item.relativePriority) : null,
      strategicAdjustment: Number.isFinite(Number(item.strategicAdjustment)) ? Number(item.strategicAdjustment) : 0,
      essential: isEssentialCandidate(item),
      futureObligation: item.futureObligation === true,
      reactivationObligations: Array.isArray(item.reactivationObligations)
        ? JSON.parse(JSON.stringify(item.reactivationObligations))
        : [],
      futureObligationAdjustment: Number.isFinite(Number(item.futureObligationAdjustment)) ? Number(item.futureObligationAdjustment) : 0,
      futureObligationSources: Array.isArray(item.futureObligationSources) ? [...new Set(item.futureObligationSources.map(String))] : [],
      priorityReasons: Array.isArray(item.reasons) ? item.reasons.map((reason) => ({
        code: String(reason.code || ""),
        label: String(reason.label || ""),
        contribution: Number.isFinite(Number(reason.contribution)) ? Number(reason.contribution) : null,
        rawContribution: Number.isFinite(Number(reason.rawContribution)) ? Number(reason.rawContribution) : null
      })) : [],
      decisionInputs: item.decisionInputs && typeof item.decisionInputs === "object"
        ? JSON.parse(JSON.stringify(item.decisionInputs))
        : null,
      selectionReason: String(item.selectionReason || "Selected by the learning planner.")
    });
    sessionMs += duration;

    // An item longer than the target is allowed as its own finite session.
    if (sessionMs >= target || sessionItems.length >= itemLimit) closeSession();
  }
  closeSession();

  const breakLimit = finiteNonNegative(maxContinuousStudyMs);
  const breakDuration = finiteNonNegative(recoveryBreakMs);
  const breaks = [];
  if (breakLimit !== null && breakLimit > 0 && breakDuration !== null && breakDuration > 0) {
    let activeSinceBreak = 0;
    for (let i = 0; i < sessions.length - 1; i += 1) {
      activeSinceBreak += sessions[i].estimatedStudyMs;
      if (activeSinceBreak >= breakLimit) {
        breaks.push({
          afterSessionIndex: sessions[i].index,
          recommendedDurationMs: breakDuration,
          reason: "sustained-study-recovery"
        });
        activeSinceBreak = 0;
      }
    }
  }

  return {
    sessions,
    breaks,
    deferred,
    scheduledItemCount: sessions.reduce((sum, session) => sum + session.items.length, 0),
    deferredItemCount: deferred.length,
    estimatedStudyMs: totalStudyMs,
    dailyStudyBudgetMs: budget,
    sessionTargetMs: target
  };
}

export function resolveRecoveryBreak({ recommended = false, override = null } = {}) {
  if (!recommended) return { action: "continue", overrideRecorded: false };
  if (override === "continue") return { action: "continue", overrideRecorded: true };
  if (override === "skip") return { action: "skip-break", overrideRecorded: true };
  return { action: "take-break", overrideRecorded: false };
}
