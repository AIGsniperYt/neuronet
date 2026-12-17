import { HIGH_IMPORTANCE_MINIMUM } from "./essentialWorkPolicy.js";
import { normalizeTaskImportance, normalizeEssentialOverride } from "./tasksModel.js";

export const TODO_ESSENTIAL_WORKLOAD_POLICY_VERSION = 2;

function text(value) {
  return value == null ? "" : String(value).trim();
}

function validDateKey(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(value));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day;
}

/**
 * Select open Todo tasks that need an explicit decision in the essential-work
 * policy: either a learner override, or high learner-declared importance paired
 * with a valid due date that is already due today or overdue.
 *
 * These candidates deliberately have no duration and are never packed into
 * Memory/Exam learning sessions. The shared classifier decides whether each
 * signal is essential or discretionary; only essential items enter the floor.
 */
export function projectTodoEssentialWorkCandidates(tasks = []) {
  if (!Array.isArray(tasks)) {
    throw new TypeError("Todo workload tasks must be an array.");
  }

  const candidates = [];
  const seen = new Set();
  for (const task of tasks) {
    if (!task || typeof task !== "object" || Array.isArray(task)) continue;
    const sourceId = text(task.sourceId);
    const importance = normalizeTaskImportance(task.importance);
    const dueDate = text(task.dueDate);
    const dueState = text(task.dueState);
    const essentialOverride = normalizeEssentialOverride(task.essentialOverride);
    if (!sourceId || task.done === true) continue;
    const hasUrgentImportanceAndDeadline = importance != null &&
      importance >= HIGH_IMPORTANCE_MINIMUM &&
      validDateKey(dueDate) && ["overdue", "today"].includes(dueState);
    if (!hasUrgentImportanceAndDeadline && !essentialOverride) continue;

    const id = "todo-task:" + sourceId;
    if (seen.has(id)) continue;
    seen.add(id);
    candidates.push({
      id,
      source: "Todo",
      sourceId,
      title: text(task.title) || "Untitled Todo task",
      activity: "todo-task",
      kind: "todo-task",
      importance,
      importanceState: importance == null ? "unknown" : "learner-declared",
      essentialOverride,
      deadlineDate: validDateKey(dueDate) ? dueDate : null,
      deadlineProvenance: validDateKey(dueDate) ? "canonical-todo-due-date" : null,
      deadlineState: validDateKey(dueDate) ? dueState : "unknown",
      estimatedDurationMs: null,
      fixedInterval: null,
      mayCreateHardBlock: false,
      selectionReason: essentialOverride === "essential"
        ? "The learner explicitly promoted this Todo task into the essential floor. Its duration is unknown, so it is not placed in a timed session."
        : essentialOverride === "discretionary"
          ? "The learner explicitly kept this Todo task outside the essential floor."
          : "This open Todo task has learner-declared high importance and a date-only due date that is " +
            dueState + ". It is included in the essential-work check, but its duration is unknown so it is not placed in a timed session."
    });
  }

  candidates.sort((a, b) =>
    (a.deadlineDate || "9999-12-31").localeCompare(b.deadlineDate || "9999-12-31") ||
    b.importance - a.importance ||
    a.sourceId.localeCompare(b.sourceId)
  );

  return {
    policyVersion: TODO_ESSENTIAL_WORKLOAD_POLICY_VERSION,
    sourceTaskCount: tasks.length,
    candidateCount: candidates.length,
    candidates
  };
}
