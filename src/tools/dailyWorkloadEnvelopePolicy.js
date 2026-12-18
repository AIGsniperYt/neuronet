export const DAILY_WORKLOAD_ENVELOPE_POLICY_VERSION = 2;

export const DEFAULT_DAILY_WORKLOAD_ENVELOPE_SETTINGS = Object.freeze({
  minHistoryDays: 4,
  maximumStretchCapacityRatio: 0.2,
  minimumStretchEfficiencyFactor: 0.8,
  lowReadinessTargetFactor: 0.8
});

function finiteNonNegative(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function finitePositive(value) {
  const number = finiteNonNegative(value);
  return number !== null && number > 0 ? number : null;
}

function normalizeSettings(input = {}) {
  const settings = { ...DEFAULT_DAILY_WORKLOAD_ENVELOPE_SETTINGS };
  for (const key of Object.keys(settings)) {
    if (input[key] === undefined) continue;
    const number = Number(input[key]);
    if (!Number.isFinite(number) || number < 0) {
      throw new TypeError("settings." + key + " must be finite and non-negative.");
    }
    if (key === "minHistoryDays" && (!Number.isSafeInteger(number) || number < 1)) {
      throw new TypeError("settings.minHistoryDays must be a positive integer.");
    }
    if (key === "maximumStretchCapacityRatio" && number > 1) {
      throw new TypeError("settings.maximumStretchCapacityRatio must be between zero and one.");
    }
    if ((key === "minimumStretchEfficiencyFactor" || key === "lowReadinessTargetFactor") &&
        (number <= 0 || number > 1)) {
      throw new TypeError("settings." + key + " must be above zero and at most one.");
    }
    settings[key] = number;
  }
  return settings;
}

function diminishingCapacityFactor(capacityAnchorMs, workloadMs) {
  if (!capacityAnchorMs || !workloadMs || workloadMs <= capacityAnchorMs) return 1;
  return Math.max(0, Math.min(1, capacityAnchorMs / workloadMs));
}

/**
 * Create three daily workload levels without turning every available minute
 * into a requirement.
 *
 * The recommended level is the normal planning budget. The stretch level is
 * only an optional extra suggestion; callers must not schedule it unless the
 * learner explicitly chooses it.
 */
export function resolveDailyWorkloadEnvelope({
  capacityBudget,
  candidates = [],
  unestimatedCandidates = [],
  readiness = "unknown",
  allowOptionalStretch = true,
  settings: settingOverrides = {}
} = {}) {
  if (!capacityBudget || typeof capacityBudget !== "object" || Array.isArray(capacityBudget)) {
    throw new TypeError("capacityBudget is required.");
  }
  if (!Array.isArray(candidates) || !Array.isArray(unestimatedCandidates)) {
    throw new TypeError("candidates and unestimatedCandidates must be arrays.");
  }
  const settings = normalizeSettings(settingOverrides);
  const normalizedReadiness = ["low", "normal", "good"].includes(String(readiness))
    ? String(readiness)
    : "unknown";

  const seen = new Set();
  const validCandidates = [];
  let unestimatedCandidateCount = 0;
  const unestimatedEssentialIds = [];
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      throw new TypeError("Every workload candidate must be an object.");
    }
    const id = String(candidate.id || "").trim();
    if (!id) throw new TypeError("Every workload candidate requires a stable ID.");
    if (seen.has(id)) throw new TypeError("Duplicate workload candidate ID: " + id + ".");
    seen.add(id);
    const duration = finitePositive(candidate.estimatedDurationMs);
    if (duration === null) {
      unestimatedCandidateCount += 1;
      if (candidate.essential === true || candidate.futureObligation === true) {
        unestimatedEssentialIds.push(id);
      }
      continue;
    }
    validCandidates.push({
      id,
      durationMs: duration,
      essential: candidate.essential === true || candidate.futureObligation === true,
      futureObligation: candidate.futureObligation === true
    });
  }

  for (const candidate of unestimatedCandidates) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      throw new TypeError("Every unestimated workload candidate must be an object.");
    }
    const id = String(candidate.id || "").trim();
    if (!id) throw new TypeError("Every unestimated workload candidate requires a stable ID.");
    if (seen.has(id)) throw new TypeError("Duplicate workload candidate ID: " + id + ".");
    seen.add(id);
    if (candidate.essential === true || candidate.futureObligation === true) {
      if (!unestimatedEssentialIds.includes(id)) unestimatedEssentialIds.push(id);
    }
  }
  const totalCandidateDemandMs = validCandidates.reduce((sum, item) => sum + item.durationMs, 0);
  const essentialCandidateIds = validCandidates.filter((item) => item.essential).map((item) => item.id);
  const essentialDemandMs = validCandidates
    .filter((item) => item.essential)
    .reduce((sum, item) => sum + item.durationMs, 0);

  const reportedAvailabilityMs = finitePositive(capacityBudget.selfReportedAvailableMs);
  const historicalMedianMs = finitePositive(capacityBudget.historicalMedianMs);
  const historyDays = Math.max(0, Math.floor(Number(capacityBudget.historyDays) || 0));
  const hasReliableHistory = historyDays >= settings.minHistoryDays && historicalMedianMs !== null;
  const suppliedStabilityFactor = finiteNonNegative(capacityBudget.capacityStabilityFactor);
  const capacityStabilityFactor = hasReliableHistory && suppliedStabilityFactor !== null
    ? Math.max(0, Math.min(1, suppliedStabilityFactor))
    : null;
  const capacityVariabilityRatio = finiteNonNegative(capacityBudget.capacityVariabilityRatio);
  const capacityAnchorMs = hasReliableHistory
    ? historicalMedianMs
    : finitePositive(capacityBudget.suggestedStudyMs);
  const planningLimitMs = reportedAvailabilityMs ?? finitePositive(capacityBudget.suggestedStudyMs);

  if (capacityAnchorMs === null || planningLimitMs === null) {
    throw new TypeError("A positive observed capacity or reported availability is required.");
  }

  const essentialFloorMs = Math.min(essentialDemandMs, planningLimitMs);
  const unmetEssentialMs = Math.max(0, essentialDemandMs - essentialFloorMs);
  const baseCapacityTargetMs = finitePositive(capacityBudget.suggestedStudyMs) ?? capacityAnchorMs;
  // A low-readiness report reduces today's discretionary target while leaving
  // the learner's longer-run capacity anchor untouched. Essential work remains
  // a visible floor, not a reason to silently demand more than today's capacity.
  const readinessTargetFactor = normalizedReadiness === "low"
    ? settings.lowReadinessTargetFactor
    : 1;
  const readinessAdjustedCapacityTargetMs = baseCapacityTargetMs * readinessTargetFactor;
  // The envelope is a daily target, not a promise that the current
  // candidate pool contains enough worthwhile work to fill it. The session
  // planner will schedule only available items and leave the rest unused.
  const recommendedTargetMs = Math.min(
    planningLimitMs,
    Math.max(essentialFloorMs, readinessAdjustedCapacityTargetMs)
  );

  const recommendedMs = Math.max(0, Math.round(recommendedTargetMs));
  const floorMs = Math.max(0, Math.round(essentialFloorMs));
  const recommendedMarginalFactor = diminishingCapacityFactor(
    capacityAnchorMs,
    recommendedMs
  );

  const remainingUsefulDemandMs = Math.max(0, totalCandidateDemandMs - recommendedTargetMs);
  const hardHeadroomMs = reportedAvailabilityMs === null
    ? 0
    : Math.max(0, reportedAvailabilityMs - recommendedTargetMs);
  // Missing stability data preserves legacy behaviour; current callers supply
  // the MAD-based factor whenever sufficient historical days exist.
  const stretchCapMs = hasReliableHistory
    ? capacityAnchorMs * settings.maximumStretchCapacityRatio * (capacityStabilityFactor ?? 1)
    : 0;
  const efficiencyCapMs = settings.minimumStretchEfficiencyFactor >= 1
    ? 0
    : capacityAnchorMs * (
        1 / settings.minimumStretchEfficiencyFactor - 1
      );
  const remainingEfficiencyHeadroomMs = Math.max(
    0,
    capacityAnchorMs + efficiencyCapMs - recommendedTargetMs
  );
  const readinessAllowsStretch = normalizedReadiness !== "low";
  const stretchIsAvailable = allowOptionalStretch === true &&
    hasReliableHistory &&
    reportedAvailabilityMs !== null &&
    readinessAllowsStretch &&
    remainingUsefulDemandMs > 0 &&
    hardHeadroomMs > 0;

  const optionalStretchMs = stretchIsAvailable
    ? Math.max(0, Math.round(Math.min(
        remainingUsefulDemandMs,
        hardHeadroomMs,
        stretchCapMs,
        remainingEfficiencyHeadroomMs
      )))
    : 0;
  const optionalStretchTargetMs = recommendedMs + optionalStretchMs;
  const stretchMarginalFactor = diminishingCapacityFactor(
    capacityAnchorMs,
    optionalStretchTargetMs
  );

  const reasons = [];
  if (essentialDemandMs > 0) {
    reasons.push("The essential floor includes explicitly essential items and unfinished work carried forward from earlier sessions.");
  } else {
    reasons.push("No item is currently marked as essential or carried forward as unfinished work.");
  }
  if (unmetEssentialMs > 0) {
    reasons.push("Estimated essential work exceeds the available planning limit; the difference is shown as an unresolved conflict rather than hidden.");
  }
  if (unestimatedEssentialIds.length > 0) {
    reasons.push("Some essential or unfinished work has no usable duration estimate, so its required time cannot be included in the floor.");
  }
  if (normalizedReadiness === "low") {
    reasons.push(
      "Today's low-readiness report scales the discretionary target to " +
      Math.round(readinessTargetFactor * 100) +
      "% of the normal capacity estimate; the essential floor and hard availability limit still apply."
    );
  } else if (normalizedReadiness === "good") {
    reasons.push("Today's good-readiness report does not automatically raise the recommended target; extra work remains opt-in through the separately capped stretch band.");
  }
  if (hasReliableHistory) {
    reasons.push("The observed historical median is used as a soft capacity anchor, not as a hard limit.");
    if (capacityVariabilityRatio !== null && capacityStabilityFactor !== null &&
        capacityVariabilityRatio > 0) {
      reasons.push(
        "Observed daily productive time varies: the median absolute deviation is " +
        Math.round(capacityVariabilityRatio * 100) +
        "% of the median. Capacity uplift and optional stretch are damped by a stability factor of " +
        capacityStabilityFactor.toFixed(2) + "."
      );
    }
  } else {
    reasons.push("There are not enough observed days to estimate typical productive capacity; the budget falls back to the current reported or provisional amount.");
  }
  if (!stretchIsAvailable) {
    if (!allowOptionalStretch) reasons.push("Optional stretch was not requested by the caller.");
    else if (!hasReliableHistory) reasons.push("Optional stretch is withheld until enough observed days exist.");
    else if (reportedAvailabilityMs === null) reasons.push("Optional stretch is withheld because a hard availability limit was not supplied.");
    else if (!readinessAllowsStretch) reasons.push("Optional stretch is withheld because learner readiness is low.");
    else if (remainingUsefulDemandMs <= 0) reasons.push("There is no remaining useful work to fill an optional stretch.");
    else reasons.push("There is no remaining hard availability for an optional stretch.");
  } else if (optionalStretchMs > 0) {
    reasons.push("The stretch suggestion is capped by remaining useful work, hard availability, the capacity ratio and the minimum efficiency setting. It is never scheduled automatically.");
  }

  return {
    policyVersion: DAILY_WORKLOAD_ENVELOPE_POLICY_VERSION,
    settings,
    readiness: normalizedReadiness,
    hardAvailableMs: reportedAvailabilityMs,
    capacityAnchorMs: Math.round(capacityAnchorMs),
    capacityBasis: hasReliableHistory ? "observed-historical-median" : String(capacityBudget.basis || "reported-or-provisional"),
    historyDays,
    hasReliableHistory,
    capacityVariabilityRatio,
    capacityStabilityFactor,
    capacityStabilityAdjustmentApplied: capacityStabilityFactor !== null && capacityStabilityFactor < 1,
    essentialDemandMs: Math.round(essentialDemandMs),
    essentialFloorMs: floorMs,
    unmetEssentialMs: Math.round(unmetEssentialMs),
    essentialCandidateIds,
    capacityTargetBeforeReadinessMs: Math.round(baseCapacityTargetMs),
    readinessTargetFactor,
    readinessAdjustedCapacityTargetMs: Math.round(readinessAdjustedCapacityTargetMs),
    recommendedTargetMs: recommendedMs,
    optionalStretchMs,
    optionalStretchTargetMs,
    optionalStretchAvailable: optionalStretchMs > 0,
    totalCandidateDemandMs: Math.round(totalCandidateDemandMs),
    remainingUsefulDemandMs: Math.round(remainingUsefulDemandMs),
    unestimatedCandidateCount: unestimatedCandidateCount + unestimatedCandidates.length,
    unestimatedEssentialCount: unestimatedEssentialIds.length,
    unestimatedEssentialIds,
    marginalCapacityFactorAtRecommended: recommendedMarginalFactor,
    marginalCapacityFactorAtStretch: stretchMarginalFactor,
    note: "The recommended target is the active planning budget. Optional stretch is a separate suggestion and must not be added to the plan unless the learner explicitly chooses it.",
    reasons
  };
}
