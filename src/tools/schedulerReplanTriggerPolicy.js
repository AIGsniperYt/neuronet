// Classify durable source changes that can make a saved Scheduler plan stale.
export const SCHEDULER_REPLAN_TRIGGER_POLICY_VERSION = 1;

const STORE_REASONS = Object.freeze({
  learningSessions: "A learning session changed or produced a new outcome.",
  learningEvidence: "New Memory learning evidence was recorded.",
  examQuestionAttempts: "A new exam-question attempt or mark was recorded.",
  examQuestions: "Exam-question content or scope changed.",
  learningTargets: "A learning target changed.",
  learningTargetLinks: "A learning-target association changed.",
  learnerProfiles: "Availability or learner settings changed.",
  tasks: "A Todo task, checklist or deadline changed.",
  commitments: "A recurring commitment changed.",
  cards: "Memory card content or review state changed.",
  nodes: "Memory analysis content or review state changed.",
  quotes: "A saved quote changed.",
  cues: "A saved cue changed.",
  timerHistory: "Observed learning-time history changed."
});

const SUPPORTED_CHANGE_TYPES = new Set([
  "upsert", "bulk-upsert", "delete", "clear",
  "upsert-task", "bulk-upsert-task", "delete-task",
  "upsert-commitment", "bulk-upsert-commitment", "delete-commitment",
  "upsert-learner-profile",
  "upsert-learning-session", "bulk-upsert-learning-session",
  "upsert-learning-evidence", "bulk-upsert-learning-evidence",
  "upsert-exam-question", "bulk-upsert-exam-question", "delete-exam-question",
  "upsert-exam-question-attempt", "bulk-upsert-exam-question-attempt",
  "upsert-learning-target", "bulk-upsert-learning-target", "delete-learning-target",
  "upsert-learning-target-link", "bulk-upsert-learning-target-link", "delete-learning-target-link",
  "upsert-card", "bulk-upsert-card", "delete-card",
  "upsert-quote", "bulk-upsert-quote", "delete-quote",
  "upsert-cue", "bulk-upsert-cue", "delete-cue"
]);

/**
 * Return a reasoned, source-scoped replan trigger or null for irrelevant writes.
 * Scheduler plan revisions themselves never make the current plan stale.
 */
export function classifySchedulerReplanTrigger(detail, { now = Date.now() } = {}) {
  const occurredAt = Number(now);
  if (!Number.isFinite(occurredAt) || occurredAt < 0) {
    throw new TypeError("Scheduler replan trigger time must be finite and non-negative.");
  }

  if (detail == null) {
    return {
      policyVersion: SCHEDULER_REPLAN_TRIGGER_POLICY_VERSION,
      store: "external",
      type: "database-refresh",
      reason: "The database was refreshed outside this Scheduler view.",
      recordIds: [],
      remote: true,
      occurredAt
    };
  }
  if (typeof detail !== "object" || Array.isArray(detail)) {
    throw new TypeError("Scheduler replan trigger detail must be an object or null.");
  }

  const store = String(detail.store || "").trim();
  const type = String(detail.type || "").trim();
  if (!store || store === "schedulerPlanRevisions") return null;
  if (type && !SUPPORTED_CHANGE_TYPES.has(type) &&
      !(store === "learningSessions" && type === "upsert-learning-session")) {
    return null;
  }
  const reason = STORE_REASONS[store];
  if (!reason) return null;

  const recordIds = [...new Set((Array.isArray(detail.ids) ? detail.ids : [])
    .map((value) => String(value ?? "").trim())
    .filter(Boolean))].sort();

  return {
    policyVersion: SCHEDULER_REPLAN_TRIGGER_POLICY_VERSION,
    store,
    type: type || "changed",
    reason,
    recordIds,
    remote: detail.remote === true,
    occurredAt
  };
}
