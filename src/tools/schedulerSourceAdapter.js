/**
 * Read-only Scheduler projections over existing source-owned records.
 *
 * These adapters expose facts for a future rolling planner without changing
 * Todo, commitment, Timer or Mindmap records. Date-only deadlines are urgency
 * signals, recurring commitments are dated obligations rather than fixed
 * appointments, Timer history is aggregate workload context, and generic
 * Mindmap links remain associations rather than prerequisites.
 */
import { taskBucket, toDateKey, normalizeTaskImportance, normalizeEssentialOverride } from "./tasksModel.js";
import {
  activeCommitments,
  addDays,
  isDateKey,
  occursOn,
  occurrenceStatus
} from "./commitmentsModel.js";
import { normalizeTimerHistory } from "../timerEngine.js";
import { parseDateOnly } from "./essentialWorkPolicy.js";

export const SCHEDULER_SOURCE_ADAPTER_VERSION = 3;

function text(value) {
  return String(value ?? "").trim();
}

function validDateKey(value) {
  return isDateKey(value) && parseDateOnly(text(value)) !== null;
}

function requiredDateKey(value, field) {
  const key = text(value);
  if (!validDateKey(key)) throw new TypeError(field + " must be a valid local YYYY-MM-DD date key.");
  return key;
}

function subjectMatches(record, { subjectId = "", subjectKey = "", includeUnscoped = true } = {}) {
  const recordId = text(record?.subjectId);
  const recordKey = text(record?.subject).toLowerCase();
  const wantedId = text(subjectId);
  const wantedKey = text(subjectKey).toLowerCase();
  if (!wantedId && !wantedKey) return true;
  if (recordId) return Boolean(wantedId) && recordId === wantedId;
  if (recordKey) return Boolean(wantedKey) && recordKey === wantedKey;
  return includeUnscoped;
}

function scopeLabel(record) {
  return text(record?.subjectId) || text(record?.subject) ? "subject-scoped" : "global";
}

/**
 * Project open Todo tasks as date-only workload signals. A due date creates
 * urgency/feasibility information, never a clock-time block or duration.
 */
export function projectTodoTaskSignals({
  tasks = [],
  todayKey,
  subjectId = "",
  subjectKey = "",
  includeUnscoped = true
} = {}) {
  const today = requiredDateKey(todayKey, "todayKey");
  const projected = [];
  const exclusions = [];

  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (!task || typeof task !== "object" || Array.isArray(task)) {
      exclusions.push({ reason: "invalid-task-record" });
      continue;
    }
    const id = text(task.id);
    if (!id) {
      exclusions.push({ reason: "missing-task-id" });
      continue;
    }
    if (task.done === true) {
      exclusions.push({ sourceId: id, reason: "already-completed" });
      continue;
    }
    if (!subjectMatches(task, { subjectId, subjectKey, includeUnscoped })) {
      exclusions.push({ sourceId: id, reason: "outside-subject-scope" });
      continue;
    }

    const rawDueDate = text(task.dueDate);
    const dueDateValid = rawDueDate ? validDateKey(rawDueDate) : false;
    const dueDate = dueDateValid ? rawDueDate : null;
    const dueState = dueDate
      ? taskBucket({ done: false, dueDate }, today)
      : rawDueDate ? "unknown-date" : "unscheduled";
    const importance = normalizeTaskImportance(task.importance);

    projected.push({
      id: "todo-task:" + id,
      source: "todo-task",
      sourceId: id,
      title: text(task.title),
      subject: text(task.subject) || null,
      subjectId: text(task.subjectId) || null,
      coverageTopicIds: [...new Set((Array.isArray(task.topicIds) ? task.topicIds : [])
        .map((id) => text(id)).filter(Boolean))].sort(),
      scope: scopeLabel(task),
      dueDate,
      dueState,
      importance,
      essentialOverride: normalizeEssentialOverride(task.essentialOverride),
      importanceState: importance == null ? "unknown" : "learner-declared",
      temporalMeaning: "date-only-deadline",
      estimatedDurationMs: null,
      fixedInterval: null,
      mayCreateHardBlock: false
    });
  }

  projected.sort((a, b) =>
    (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31") ||
    a.sourceId.localeCompare(b.sourceId)
  );

  return {
    policyVersion: SCHEDULER_SOURCE_ADAPTER_VERSION,
    todayKey: today,
    taskCount: projected.length,
    unestimatedCount: projected.length,
    hardBlockCount: 0,
    tasks: projected,
    exclusions
  };
}

/**
 * Expand recurring commitment rules into occurrences only across an explicit
 * date window. Past uncompleted dates are not backfilled as overdue tasks.
 */
export function projectCommitmentSignals({
  commitments = [],
  todayKey,
  endDateKey,
  subjectId = "",
  subjectKey = "",
  includeUnscoped = true
} = {}) {
  const today = requiredDateKey(todayKey, "todayKey");
  const end = requiredDateKey(endDateKey, "endDateKey");
  if (end < today) throw new RangeError("endDateKey cannot be earlier than todayKey.");
  let checkedDays = 0;
  for (let dateKey = today; dateKey && dateKey <= end; dateKey = addDays(dateKey, 1)) {
    checkedDays += 1;
    if (checkedDays > 3650) {
      throw new RangeError("Commitment projection windows cannot exceed 3650 local days.");
    }
  }

  const occurrences = [];
  const exclusions = [];
  const active = activeCommitments(Array.isArray(commitments) ? commitments : [], today);

  for (const commitment of active) {
    const id = text(commitment?.id);
    if (!id) {
      exclusions.push({ reason: "missing-commitment-id" });
      continue;
    }
    if (!subjectMatches(commitment, { subjectId, subjectKey, includeUnscoped })) {
      exclusions.push({ sourceId: id, reason: "outside-subject-scope" });
      continue;
    }

    for (let dateKey = today; dateKey && dateKey <= end; dateKey = addDays(dateKey, 1)) {
      if (!occursOn(commitment, dateKey)) continue;
      const nativeStatus = occurrenceStatus(commitment, dateKey);
      occurrences.push({
        id: "commitment:" + id + ":" + dateKey,
        source: "recurring-commitment",
        sourceId: id,
        title: text(commitment.title),
        subject: text(commitment.subject) || null,
        subjectId: text(commitment.subjectId) || null,
        scope: scopeLabel(commitment),
        dateKey,
        status: dateKey > today
          ? (nativeStatus === "done" || nativeStatus === "skipped" ? nativeStatus : "scheduled")
          : nativeStatus,
        recurrence: {
          frequency: text(commitment.recurrence?.frequency),
          weekdays: Array.isArray(commitment.recurrence?.weekdays)
            ? commitment.recurrence.weekdays.map(Number).filter((day) =>
                Number.isInteger(day) && day >= 0 && day <= 6
              )
            : [],
          startDate: text(commitment.recurrence?.startDate) || null,
          endDate: text(commitment.recurrence?.endDate) || null
        },
        temporalMeaning: "dated-recurring-obligation",
        timeOfDay: null,
        estimatedDurationMs: null,
        fixedInterval: null,
        mayCreateHardBlock: false
      });
    }
  }

  occurrences.sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey) ||
    a.sourceId.localeCompare(b.sourceId)
  );

  return {
    policyVersion: SCHEDULER_SOURCE_ADAPTER_VERSION,
    startDateKey: today,
    endDateKey: end,
    occurrenceCount: occurrences.length,
    hardBlockCount: 0,
    occurrences,
    exclusions
  };
}

/**
 * Project Timer's device-local daily aggregate as a secondary workload signal.
 * It cannot attribute time to a task, learning target or individual activity.
 */
export function projectTimerWorkloadSignals({
  history,
  fromDateKey = "",
  toDateKey = ""
} = {}) {
  const from = fromDateKey ? requiredDateKey(fromDateKey, "fromDateKey") : "";
  const to = toDateKey ? requiredDateKey(toDateKey, "toDateKey") : "";
  if (from && to && to < from) throw new RangeError("toDateKey cannot be earlier than fromDateKey.");

  const normalized = normalizeTimerHistory(history);
  const days = Object.entries(normalized.days)
    .filter(([dateKey]) => validDateKey(dateKey))
    .filter(([dateKey]) => !from || dateKey >= from)
    .filter(([dateKey]) => !to || dateKey <= to)
    .map(([dateKey, value]) => ({
      dateKey,
      focusSessionCount: value.sessions,
      focusDurationMs: value.ms,
      source: "timer-daily-aggregate",
      granularity: "local-day",
      attribution: "unavailable",
      role: "context-only",
      perActivityAttribution: false,
      perTaskAttribution: false,
      fixedAvailability: false
    }))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  return {
    policyVersion: SCHEDULER_SOURCE_ADAPTER_VERSION,
    dayCount: days.length,
    totalFocusSessionCount: days.reduce((sum, day) => sum + day.focusSessionCount, 0),
    totalFocusDurationMs: days.reduce((sum, day) => sum + day.focusDurationMs, 0),
    days
  };
}

/**
 * Preserve generic Mindmap manual links as undirected associations. They are
 * intentionally not prerequisite edges and cannot block candidate eligibility.
 */
export function projectMindmapAssociations({ records = [] } = {}) {
  const rows = Array.isArray(records) ? records : [];
  const knownIds = new Set(rows.map((record) => text(record?.id)).filter(Boolean));
  const associations = new Map();
  const exclusions = [];

  for (const record of rows) {
    const sourceId = text(record?.id);
    if (!sourceId) continue;
    const links = Array.isArray(record?.meta?.manualLinks) ? record.meta.manualLinks : [];
    for (const rawTargetId of links) {
      const targetId = text(rawTargetId);
      if (!targetId || targetId === sourceId) {
        exclusions.push({
          sourceId,
          targetId: targetId || null,
          reason: targetId ? "self-link" : "empty-link"
        });
        continue;
      }
      const [left, right] = [sourceId, targetId].sort((a, b) => a.localeCompare(b));
      const key = encodeURIComponent(left) + "|" + encodeURIComponent(right);
      if (!associations.has(key)) {
        associations.set(key, {
          id: "mindmap-association:" + key,
          source: "mindmap-manual-link",
          leftId: left,
          rightId: right,
          relationship: "untyped-association",
          direction: "undirected",
          targetExists: knownIds.has(targetId),
          isPrerequisite: false,
          blocksScheduling: false
        });
      }
    }
  }

  const result = [...associations.values()].sort((a, b) => a.id.localeCompare(b.id));
  return {
    policyVersion: SCHEDULER_SOURCE_ADAPTER_VERSION,
    associationCount: result.length,
    prerequisiteCount: 0,
    associations: result,
    exclusions
  };
}

/**
 * Compose the source-native projections for a saved Scheduler planning
 * snapshot. No adapter writes to, completes or reschedules source records.
 */
export function buildSchedulerSourceSnapshot({
  tasks = [],
  commitments = [],
  timerHistory = null,
  knowledgeRecords = [],
  todayKey,
  endDateKey,
  subjectId = "",
  subjectKey = ""
} = {}) {
  return {
    policyVersion: SCHEDULER_SOURCE_ADAPTER_VERSION,
    todo: projectTodoTaskSignals({ tasks, todayKey, subjectId, subjectKey }),
    commitments: projectCommitmentSignals({
      commitments, todayKey, endDateKey, subjectId, subjectKey
    }),
    timer: projectTimerWorkloadSignals({ history: timerHistory }),
    mindmap: projectMindmapAssociations({ records: knowledgeRecords }),
    ownership: {
      todoTasks: "Todo",
      recurringCommitments: "Todo",
      timerObservations: "Timer",
      knowledgeAssociations: "Mindmap",
      learningEvidence: "Memory and Exam Questions"
    }
  };
}
