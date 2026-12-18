import { assessmentDateEvidence, parseAssessmentDate } from "./assessmentModel.js";

export const ASSESSMENT_PRIORITY_POLICY_VERSION = 1;
// Provisional, transparent defaults constrained by the synthetic scenario matrix
// below; they are not yet calibrated against observed learner outcomes.
export const DEFAULT_ASSESSMENT_PRIORITY_PROFILE = Object.freeze({
  leadWindowDays: 28,
  maximumContribution: 80
});

function dateOrdinal(value, label) {
  const key = parseAssessmentDate(value);
  if (!key) throw new TypeError(label + " must be a valid date-only YYYY-MM-DD value.");
  const [year, month, day] = key.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

function normalizeProfile(input = {}) {
  const leadWindowDays = input.leadWindowDays ?? DEFAULT_ASSESSMENT_PRIORITY_PROFILE.leadWindowDays;
  const maximumContribution = input.maximumContribution ?? DEFAULT_ASSESSMENT_PRIORITY_PROFILE.maximumContribution;
  if (!Number.isInteger(leadWindowDays) || leadWindowDays < 1 || leadWindowDays > 365) {
    throw new TypeError("leadWindowDays must be an integer between 1 and 365.");
  }
  if (!Number.isFinite(maximumContribution) || maximumContribution < 0) {
    throw new TypeError("maximumContribution must be a finite non-negative number.");
  }
  return { leadWindowDays, maximumContribution };
}

/**
 * Return the strongest explicit upcoming-assessment signal for one Topic or
 * legacy learning target. No association is inferred from subject membership:
 * the corresponding topicIds/targetIds must contain the exact ID. Completed,
 * cancelled, past, unconfirmed and out-of-window assessments contribute zero.
 */
export function calculateAssessmentPrioritySignal({
  assessments = [],
  subjectId,
  targetId = null,
  topicId = null,
  todayDateKey,
  profile = {}
} = {}) {
  if (!Array.isArray(assessments)) throw new TypeError("assessments must be an array.");
  const subject = String(subjectId || "").trim();
  const target = String(targetId || "").trim();
  const topic = String(topicId || "").trim();
  if (!subject || (!target && !topic)) {
    throw new TypeError("subjectId and either targetId or topicId are required.");
  }
  const settings = normalizeProfile(profile);
  const today = dateOrdinal(todayDateKey, "todayDateKey");
  let selected = null;

  for (const assessment of assessments) {
    if (!assessment || typeof assessment !== "object" || Array.isArray(assessment)) continue;
    if (assessment.status !== "active" ||
        String(assessment.subjectId || "") !== subject) continue;
    const associations = topic ? assessment.topicIds : assessment.targetIds;
    if (!Array.isArray(associations) || !associations.includes(topic || target)) continue;
    const evidence = assessmentDateEvidence(assessment);
    if (evidence.confirmed !== true ||
        !["official", "learner-confirmed"].includes(evidence.sourceType) ||
        !evidence.sourceId.trim()) continue;
    const date = parseAssessmentDate(assessment.assessmentDate);
    if (!date) continue;
    const daysUntil = dateOrdinal(date, "assessmentDate") - today;
    if (daysUntil < 0 || daysUntil > settings.leadWindowDays) continue;
    const urgency = Math.max(0, Math.min(1, 1 - daysUntil / settings.leadWindowDays));
    if (urgency <= 0) continue;
    const candidate = {
      assessmentId: String(assessment.id || ""),
      title: String(assessment.title || "Assessment"),
      assessmentDate: date,
      daysUntil,
      urgency
    };
    if (!selected ||
        candidate.urgency > selected.urgency ||
        (candidate.urgency === selected.urgency &&
          (candidate.assessmentDate.localeCompare(selected.assessmentDate) < 0 ||
           (candidate.assessmentDate === selected.assessmentDate &&
            candidate.assessmentId.localeCompare(selected.assessmentId) < 0)))) {
      selected = candidate;
    }
  }

  const urgency = selected?.urgency || 0;
  const contribution = urgency * settings.maximumContribution;
  return {
    policyVersion: ASSESSMENT_PRIORITY_POLICY_VERSION,
    subjectId: subject,
    targetId: target || null,
    topicId: topic || null,
    leadWindowDays: settings.leadWindowDays,
    maximumContribution: settings.maximumContribution,
    urgency,
    contribution,
    selectedAssessment: selected,
    reason: selected
      ? "Explicitly linked to " + selected.title + " on " + selected.assessmentDate +
        " (" + selected.daysUntil + " days away); urgency is " +
        Math.round(selected.urgency * 100) + "% of the configured assessment factor."
      : "No confirmed, active, explicitly linked assessment falls within the preparation window."
  };
}
