import {
  TASK_EFFORT_POLICY_VERSION,
  recommendTaskChecklistFinishes
} from "./taskEffortPolicy.js";
import { isTaskSuggestionSuppressedOnDate } from "./taskSuggestionResponseModel.js";
import { toDateKey } from "./tasksModel.js";

export const SCHEDULER_TODO_FINISH_POLICY_VERSION = 1;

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
  const todayKey = toDateKey(now);
  const eligibleTaskIds = scopedTasks
    .filter((task) => !isTaskSuggestionSuppressedOnDate(task, todayKey))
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
    residualWorkloadMs: budgetMs,
    reservedDurationMs: 0,
    remainingWorkloadMs: budgetMs,
    suggestions: [],
    withheldReason: reason
  });

  if (unestimatedEssentialTodoCount > 0) {
    return empty(
      "Optional Todo finishes are withheld while a high-importance due/overdue Todo obligation still has no trustworthy duration estimate."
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
    limit: maxSuggestions,
    availableMs: budgetMs,
    targetTaskIds: eligibleTaskIds
  });
  let remainingWorkloadMs = budgetMs;
  let reservedDurationMs = 0;
  const suggestions = [];

  for (const candidate of candidates) {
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
    residualWorkloadMs: budgetMs,
    reservedDurationMs,
    remainingWorkloadMs,
    suggestions,
    withheldReason: suggestions.length
      ? null
      : "No small finish with a complete, reliable estimate fits the remaining workload budget."
  };
}
