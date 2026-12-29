// Classify durable source changes that can make a saved Scheduler plan stale.
export const SCHEDULER_REPLAN_TRIGGER_POLICY_VERSION = 2;

const STORE_REASONS = Object.freeze({
  learningSessions: "A learning session changed or produced a new outcome.",
  learningEvidence: "New Memory learning evidence was recorded.",
  examQuestionAttempts: "A new exam-question attempt or mark was recorded.",
  examQuestions: "Exam-question content or scope changed.",
  assessments: "An assessment date, status or Topic mapping changed.",
  topics: "Topic priority, weakness or ownership changed.",
  topicRevisionEvents: "A Topic revision was recorded.",
  learnerProfiles: "Availability or learner settings changed.",
  subjects: "Subject organisation or identity changed.",
  tasks: "A Todo task, checklist or deadline changed.",
  commitments: "A recurring commitment changed.",
  cards: "Memory card content or review state changed.",
  decks: "Memory deck organisation changed.",
  heaps: "Memory study-heap organisation changed.",
  tags: "Study tags or topic classification changed.",
  nodes: "Memory analysis content or review state changed.",
  quotes: "A saved quote changed.",
  cues: "A saved cue changed.",
  timerHistory: "Observed learning-time history changed."
});

const STORE_BY_CHANGE_TYPE = Object.freeze({
  "upsert-quote": "quotes", "bulk-upsert-quote": "quotes", "delete-quote": "quotes",
  "upsert-cue": "cues", "bulk-upsert-cue": "cues", "delete-cue": "cues",
  "upsert-card": "cards", "bulk-upsert-card": "cards", "delete-card": "cards",
  "upsert-deck": "decks", "bulk-upsert-deck": "decks", "delete-deck": "decks",
  "upsert-heap": "heaps", "bulk-upsert-heap": "heaps", "delete-heap": "heaps",
  "upsert-tag": "tags", "delete-tag": "tags",
  "upsert-task": "tasks", "bulk-upsert-task": "tasks", "delete-task": "tasks",
  "upsert-commitment": "commitments", "bulk-upsert-commitment": "commitments", "delete-commitment": "commitments",
  "upsert-journal": "journals", "bulk-upsert-journal": "journals", "delete-journal": "journals",
  "upsert-assessment": "assessments", "bulk-upsert-assessment": "assessments", "delete-assessment": "assessments",
  "upsert-topic": "topics", "bulk-upsert-topic": "topics", "delete-topic": "topics",
  "upsert-topic-revision-event": "topicRevisionEvents", "bulk-upsert-topic-revision-event": "topicRevisionEvents", "delete-topic-revision-event": "topicRevisionEvents"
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
  "upsert-assessment", "bulk-upsert-assessment", "delete-assessment",
  "upsert-topic", "bulk-upsert-topic", "delete-topic",
  "upsert-topic-revision-event", "bulk-upsert-topic-revision-event", "delete-topic-revision-event",
  "upsert-card", "bulk-upsert-card", "delete-card",
  "upsert-quote", "bulk-upsert-quote", "delete-quote",
  "upsert-cue", "bulk-upsert-cue", "delete-cue",
  "upsert-deck", "bulk-upsert-deck", "delete-deck",
  "upsert-heap", "bulk-upsert-heap", "delete-heap",
  "upsert-tag", "delete-tag",
  "upsert-journal", "bulk-upsert-journal", "delete-journal",
  "sync-conflict-resolved"
]);

/**
 * Return a reasoned, source-scoped replan trigger or null for irrelevant writes.
 * Scheduler plan revisions themselves never make the current plan stale.
 */
export function consumeExpectedSchedulerSessionSave(trigger, expectedSessionIds) {
  if (!(expectedSessionIds instanceof Set)) {
    throw new TypeError("Expected Scheduler session IDs must be a Set.");
  }
  if (trigger?.store !== "learningSessions" ||
      trigger?.type !== "upsert-learning-session" ||
      !Array.isArray(trigger.recordIds) ||
      trigger.recordIds.length === 0) return false;
  if (!trigger.recordIds.every((id) => expectedSessionIds.has(String(id)))) return false;
  trigger.recordIds.forEach((id) => expectedSessionIds.delete(String(id)));
  return true;
}

/**
 * Remote sync notifications are aggregate refresh signals. Reload canonical
 * stores and compare watermarks rather than treating their count as a source
 * change (the payload may contain only Scheduler revision records).
 */
export function isSchedulerRemoteSourceRefresh(detail) {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return false;
  const type = String(detail.type || "").trim();
  return detail.remote === true &&
    ["sync-pull-applied", "sync-snapshot-applied"].includes(type) &&
    Number.isSafeInteger(Number(detail.count)) &&
    Number(detail.count) > 0;
}

export function classifySchedulerReplanTrigger(detail, { now = Date.now() } = {}) {
  const occurredAt = Number(now);
  if (!Number.isFinite(occurredAt) || occurredAt < 0) {
    throw new TypeError("Scheduler replan trigger time must be finite and non-negative.");
  }

  // Legacy unscoped refresh events do not identify a source mutation.
  // Ignore them rather than making every dashboard/tool refresh stale a plan.
  if (detail == null) return null;
  if (typeof detail !== "object" || Array.isArray(detail)) {
    throw new TypeError("Scheduler replan trigger detail must be an object or null.");
  }

  const type = String(detail.type || "").trim();
  // Several established DB APIs encode their collection in the event type
  // (e.g. upsert-task) and omit detail.store. Resolve those explicitly.
  const store = String(detail.store || STORE_BY_CHANGE_TYPE[type] || "").trim();
  if (!store || store === "schedulerPlanRevisions") return null;
  // Choosing the remote side of a record conflict changes canonical local
  // evidence; choosing the local side merely queues that same local copy.
  if (type === "sync-conflict-resolved" && detail.remote !== true) return null;
  if (type && !SUPPORTED_CHANGE_TYPES.has(type) &&
      !(store === "learningSessions" && type === "upsert-learning-session")) {
    return null;
  }
  const reason = STORE_REASONS[store];
  if (!reason) return null;

  const recordIds = [...new Set((Array.isArray(detail.ids) ? detail.ids : [])
    .map((value) => String(value ?? "").trim())
    .filter((id) => id !== "neuronet-journal-scratchpad-v1")
    .filter(Boolean))].sort();
  if (store === "tasks" && recordIds.length === 0 && Array.isArray(detail.ids) && detail.ids.length) return null;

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
