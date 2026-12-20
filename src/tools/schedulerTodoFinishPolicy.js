import {
  TASK_EFFORT_POLICY_VERSION,
  recommendTaskChecklistFinishes
} from "./taskEffortPolicy.js";
import { normalizeTaskSuggestionResponseEvents, isTaskSuggestionSuppressedOnDate, isValidTaskDateKey } from "./taskSuggestionResponseModel.js";
import { toDateKey } from "./tasksModel.js";

export const SCHEDULER_TODO_FINISH_POLICY_VERSION = 3;

function dateKeyDistance(fromKey, toKey) {
  if (!isValidTaskDateKey(fromKey) || !isValidTaskDateKey(toKey)) return null;
  const fromUtc = Date.parse(fromKey + "T00:00:00.000Z");
  const toUtc = Date.parse(toKey + "T00:00:00.000Z");
  if (!Number.isFinite(fromUtc) || !Number.isFinite(toUtc)) return null;
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

function recentResponseSummary(task, schedulerDateKey) {
  const events = normalizeTaskSuggestionResponseEvents(task?.schedulerSuggestionEvents || []);
  const recent = events.filter((event) => {
    const age = dateKeyDistance(event.localDate, schedulerDateKey);
    return age != null && age >= 0 && age <= 6;
  });
  return {
    recentResponseCount: recent.length,
    lastResponseAt: events.length ? events[events.length - 1].at : 0
  };
}

function candidateUrgency(candidate, schedulerDateKey) {
  if (!isValidTaskDateKey(candidate.dueDate)) return { rank: 3, date: "9999-12-31" };
  if (candidate.dueDate < schedulerDateKey) return { rank: 0, date: candidate.dueDate };
  if (candidate.dueDate === schedulerDateKey) return { rank: 1, date: candidate.dueDate };
  return { rank: 2, date: candidate.dueDate };
}

function compareFairnessCandidates(a, b, schedulerDateKey) {
  const urgencyA = candidateUrgency(a, schedulerDateKey);
  const urgencyB = candidateUrgency(b, schedulerDateKey);
  return urgencyA.rank - urgencyB.rank ||
    urgencyA.date.localeCompare(urgencyB.date) ||
    (b.importance ?? 0) - (a.importance ?? 0) ||
    a.recentResponseCount - b.recentResponseCount ||
    a.lastResponseAt - b.lastResponseAt ||
    a.remainingCount - b.remainingCount ||
    a.taskId.localeCompare(b.taskId);
}

/**
 * Create a distinct suggestion lane for reliable small Todo finishes.
 * Suggestions consume only the unused portion of the selected daily workload
 * target after planned learning sessions. They are never learning-session
 * items, time slots, or automatic task completions.
 */
export function buildSchedulerTodoFinishSuggestions({
  tasks = [],
  sourceTaskIds = [],
  residualWorkloadMs = 0,
  unestimatedEssentialTodoCount = 0,
  unestimatedEssentialCommitmentCount = 0,
  todayKey = "",
  now = Date.now(),
  limit = 2
} = {}) {
  if (!Array.isArray(tasks)) {
    throw new TypeError("Todo finish tasks must be an array.");
  }
  if (!Array.isArray(sourceTaskIds)) {
    throw new TypeError("Todo finish sourceTaskIds must be an array.");
  }

  const allowedIds = new Set(sourceTaskIds.map((id) => String(id)));
  const scopedTasks = tasks.filter((task) =>
    task && typeof task === "object" && !Array.isArray(task) &&
    allowedIds.has(String(task.id))
  );
  const scopedTaskCount = scopedTasks.length;
  const schedulerDateKey = todayKey || toDateKey(now);
  if (!isValidTaskDateKey(schedulerDateKey)) {
    throw new TypeError("A valid Scheduler local date is required for Todo finish suggestions.");
  }
  const eligibleTaskIds = scopedTasks
    .filter((task) => !isTaskSuggestionSuppressedOnDate(task, schedulerDateKey))
    .map((task) => String(task.id));
  const suppressedTaskCount = scopedTaskCount - eligibleTaskIds.length;
  const budgetMs = Number.isFinite(Number(residualWorkloadMs))
    ? Math.max(0, Number(residualWorkloadMs))
    : 0;
  const maxSuggestions = Math.min(2, Math.max(0, Math.floor(Number(limit) || 0)));

  const empty = (reason) => ({
    policyVersion: SCHEDULER_TODO_FINISH_POLICY_VERSION,
    effortPolicyVersion: TASK_EFFORT_POLICY_VERSION,
    scopedTaskCount,
    suppressedTaskCount,
    candidateCount: 0,
    selectedCount: 0,
    unestimatedEssentialTodoCount: Math.max(0, Number(unestimatedEssentialTodoCount) || 0),
    unestimatedEssentialCommitmentCount: Math.max(0, Number(unestimatedEssentialCommitmentCount) || 0),
    residualWorkloadMs: budgetMs,
    reservedDurationMs: 0,
    remainingWorkloadMs: budgetMs,
    suggestions: [],
    withheldReason: reason
  });

  if (unestimatedEssentialTodoCount > 0 || unestimatedEssentialCommitmentCount > 0) {
    const reasons = [];
    if (unestimatedEssentialTodoCount > 0) reasons.push("a high-importance due/overdue Todo obligation");
    if (unestimatedEssentialCommitmentCount > 0) reasons.push("a recurring commitment scheduled for today");
    return empty(
      "Optional Todo finishes are withheld while " + reasons.join(" and ") +
      " remain as unestimated essential obligation(s)."
    );
  }
  if (budgetMs <= 0) {
    return empty(
      "No residual workload budget remains after the planned learning sessions."
    );
  }
  if (!maxSuggestions || !scopedTaskCount) {
    return empty("No in-scope open Todo tasks are available for small-finish suggestions.");
  }
  if (!eligibleTaskIds.length) {
    return {
      ...empty("All in-scope Todo suggestions have already been opened, deferred or dismissed for this date."),
      candidateCount: 0
    };
  }

  const candidates = recommendTaskChecklistFinishes(tasks, {
    now,
    limit: Math.min(100, eligibleTaskIds.length),
    availableMs: budgetMs,
    targetTaskIds: eligibleTaskIds
  }).map((candidate) => {
    const sourceTask = scopedTasks.find((task) => String(task.id) === candidate.taskId);
    return {
      ...candidate,
      ...recentResponseSummary(sourceTask, schedulerDateKey)
    };
  }).sort((a, b) => compareFairnessCandidates(a, b, schedulerDateKey));

  let remainingWorkloadMs = budgetMs;
  let reservedDurationMs = 0;
  const suggestions = [];

  for (const candidate of candidates) {
    if (suggestions.length >= maxSuggestions) break;
    const durationMs = Number(candidate.estimatedDurationMs);
    if (!Number.isFinite(durationMs) || durationMs <= 0 ||
        durationMs > remainingWorkloadMs) continue;

    const suggestion = {
      ...candidate,
      sequence: suggestions.length + 1,
      selectionReason:
        "Fits the remaining " + Math.round(remainingWorkloadMs / 60000) +
        " minutes of the selected daily workload target using stable, learner-confirmed estimates."
    };
    suggestions.push(suggestion);
    reservedDurationMs += durationMs;
    remainingWorkloadMs -= durationMs;
  }

  return {
    policyVersion: SCHEDULER_TODO_FINISH_POLICY_VERSION,
    effortPolicyVersion: TASK_EFFORT_POLICY_VERSION,
    scopedTaskCount,
    suppressedTaskCount,
    candidateCount: candidates.length,
    selectedCount: suggestions.length,
    unestimatedEssentialTodoCount: Math.max(0, Number(unestimatedEssentialTodoCount) || 0),
    unestimatedEssentialCommitmentCount: Math.max(0, Number(unestimatedEssentialCommitmentCount) || 0),
    residualWorkloadMs: budgetMs,
    reservedDurationMs,
    remainingWorkloadMs,
    suggestions,
    withheldReason: suggestions.length
      ? null
      : "No small finish with a complete, reliable estimate fits the remaining workload budget."
  };
}
