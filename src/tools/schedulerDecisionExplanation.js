function optionalFiniteNumber(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function humaniseDecisionCode(value) {
  const words = String(value || "decision factor")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_]+/g, " ")
    .trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Decision factor";
}

/**
 * Convert policy reason records into a stable, presentation-ready explanation.
 * The policy remains the source of truth: this helper labels the actual
 * contribution and never recalculates or changes a score.
 */
export function normalizeSchedulerDecisionFactors(reasons = []) {
  if (!Array.isArray(reasons)) return [];

  return reasons
    .filter((reason) => reason && typeof reason === "object" && !Array.isArray(reason))
    .map((reason) => {
      const contribution = optionalFiniteNumber(reason.contribution);
      const rawContribution = optionalFiniteNumber(reason.rawContribution);
      const label = String(reason.label || "").trim() ||
        humaniseDecisionCode(reason.code);
      const effect = contribution === null
        ? "Informational; no numeric contribution recorded"
        : contribution > 0
          ? "Raised priority"
          : contribution < 0
            ? "Lowered priority"
            : "No numeric priority change";

      return {
        code: String(reason.code || "").trim(),
        label,
        effect,
        contribution,
        rawContribution
      };
    });
}
