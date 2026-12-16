import { taskBucket, toDateKey, normalizeTaskImportance } from "./tasksModel.js";

/**
 * Evidence-gated effort estimates for explicitly comparable Todo checklist
 * children. A completed child contributes one sample, regardless of how many
 * start/stop intervals it needed. Only learner-confirmed durations count.
 *
 * Policy thresholds are conservative starting points, not calibrated
 * probabilities. The policy abstains rather than inventing an estimate.
 */
export const TASK_EFFORT_POLICY_VERSION = 1;
export const TASK_EFFORT_MIN_COMPLETED_SAMPLES = 3;
export const TASK_EFFORT_MAX_RELATIVE_MAD = 0.35;
const MAD_NORMAL_SCALE = 1.4826;
const MODIFIED_Z_OUTLIER_LIMIT = 3.5;

function text(value) {
  return value == null ? "" : String(value).trim();
}

function median(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function medianAbsoluteDeviation(values, centre = median(values)) {
  if (!values.length || centre == null) return null;
  return median(values.map((value) => Math.abs(value - centre)));
}

function subjectScope(task) {
  const id = text(task?.subjectId);
  if (id) return "id:" + id;
  const name = text(task?.subject).toLocaleLowerCase();
  return name ? "name:" + name : "unscoped";
}

function comparableObservation(task, item) {
  if (item?.done !== true) return null;
  const intervals = Array.isArray(item.workIntervals) ? item.workIntervals : [];
  if (!intervals.length) return null;
  if (!intervals.every((interval) =>
    ["confirmed", "adjusted"].includes(interval?.status) &&
    Number.isFinite(Number(interval.confirmedDurationMs)) &&
    Number(interval.confirmedDurationMs) > 0
  )) return null;

  const durationMs = intervals.reduce((sum, interval) =>
    sum + Number(interval.confirmedDurationMs), 0);
  if (!Number.isFinite(durationMs) || durationMs <= 0) return null;

  return {
    sampleId: String(task.id) + "\u001f" + String(item.id),
    taskId: String(task.id),
    childId: String(item.id),
    durationMs,
    intervalCount: intervals.length
  };
}

function collectComparableObservations(item, tasks) {
  const groupKey = text(item?.effortGroupKey);
  if (!groupKey) return [];
  const currentTaskId = text(item?.parentTaskId);
  const currentChildId = text(item?.id);
  const currentSubjectScope = text(item?.subjectScope);
  const observations = [];

  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (!task || typeof task !== "object" || Array.isArray(task)) continue;
    if (currentSubjectScope && subjectScope(task) !== currentSubjectScope) continue;
    for (const candidate of Array.isArray(task.checklist) ? task.checklist : []) {
      if (text(candidate?.effortGroupKey) !== groupKey) continue;
      if (String(task.id) === currentTaskId && String(candidate.id) === currentChildId) continue;
      const observation = comparableObservation(task, candidate);
      if (observation) observations.push(observation);
    }
  }

  observations.sort((a, b) =>
    a.taskId.localeCompare(b.taskId) || a.childId.localeCompare(b.childId));
  return observations;
}

function abstain(reasonCode, reason, extra = {}) {
  return {
    policyVersion: TASK_EFFORT_POLICY_VERSION,
    status: "abstain",
    reasonCode,
    reason,
    estimatedDurationMs: null,
    sampleCount: 0,
    rawSampleCount: 0,
    anomalyCount: 0,
    relativeMad: null,
    observations: [],
    anomalies: [],
    ...extra
  };
}

/**
 * Estimate the whole effort for one untouched checklist child.
 *
 * Cohort definition is explicit: exact learner-supplied effortGroupKey and
 * matching subject identity. Samples are completed sibling/previous children
 * with only confirmed or learner-adjusted intervals. The target child itself
 * is excluded so an unfinished interval is never mistaken for completed work.
 */
export function estimateTaskChecklistItemEffort(item, tasks = [], {
  minSamples = TASK_EFFORT_MIN_COMPLETED_SAMPLES,
  maxRelativeMad = TASK_EFFORT_MAX_RELATIVE_MAD
} = {}) {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    return abstain("invalid-checklist-item", "A checklist item is required.");
  }
  if (item.done === true) {
    return abstain("already-complete", "Completed checklist items do not need an effort estimate.");
  }
  const groupKey = text(item.effortGroupKey);
  if (!groupKey) {
    return abstain("missing-comparable-group", "Add an explicit comparable group before estimating this step.");
  }
  if ((Array.isArray(item.workIntervals) ? item.workIntervals : []).length) {
    return abstain("item-already-started", "This step already has work history; its remaining effort is not known.");
  }

  const minimum = Math.max(3, Math.floor(Number(minSamples) || TASK_EFFORT_MIN_COMPLETED_SAMPLES));
  const maximumVariability = Number.isFinite(Number(maxRelativeMad))
    ? Math.max(0, Number(maxRelativeMad))
    : TASK_EFFORT_MAX_RELATIVE_MAD;
  const observations = collectComparableObservations(item, tasks);
  const rawValues = observations.map((entry) => entry.durationMs);
  if (rawValues.length < minimum) {
    return abstain(
      "insufficient-history",
      "Not enough completed, confirmed comparable steps yet.",
      { rawSampleCount: rawValues.length, observations }
    );
  }

  const rawMedian = median(rawValues);
  const rawMad = medianAbsoluteDeviation(rawValues, rawMedian);
  const outlierLimit = rawMad === 0
    ? 0
    : MODIFIED_Z_OUTLIER_LIMIT * MAD_NORMAL_SCALE * rawMad;
  const anomalies = [];
  const inliers = [];
  for (const observation of observations) {
    const deviation = Math.abs(observation.durationMs - rawMedian);
    const isOutlier = rawMad === 0
      ? deviation > 0
      : deviation > outlierLimit;
    (isOutlier ? anomalies : inliers).push(observation);
  }

  if (inliers.length < minimum) {
    return abstain(
      "insufficient-history-after-anomalies",
      "Unusual observations leave too few consistent samples for a safe estimate.",
      {
        rawSampleCount: observations.length,
        anomalyCount: anomalies.length,
        observations,
        anomalies
      }
    );
  }

  const values = inliers.map((entry) => entry.durationMs);
  const centre = median(values);
  const mad = medianAbsoluteDeviation(values, centre);
  const relativeMad = centre > 0 ? (MAD_NORMAL_SCALE * mad) / centre : null;
  if (relativeMad == null || relativeMad > maximumVariability) {
    return abstain(
      "inconsistent-history",
      "Comparable completion times vary too much, so NeuroNet is withholding an estimate.",
      {
        rawSampleCount: observations.length,
        sampleCount: inliers.length,
        anomalyCount: anomalies.length,
        medianAbsoluteDeviationMs: mad,
        relativeMad,
        observations,
        anomalies
      }
    );
  }

  return {
    policyVersion: TASK_EFFORT_POLICY_VERSION,
    status: "reliable",
    reasonCode: "stable-comparable-history",
    reason: "Based on stable, learner-confirmed completions in the same explicit group and subject.",
    estimatedDurationMs: Math.round(centre),
    sampleCount: inliers.length,
    rawSampleCount: observations.length,
    anomalyCount: anomalies.length,
    medianAbsoluteDeviationMs: mad,
    relativeMad,
    observations,
    anomalies
  };
}

function dueOrder(task, todayKey) {
  const bucket = taskBucket({ done: false, dueDate: task?.dueDate || "" }, todayKey);
  const rank = { overdue: 0, today: 1, upcoming: 2, none: 3 };
  return {
    rank: rank[bucket] ?? 4,
    date: text(task?.dueDate) || "9999-12-31"
  };
}

/**
 * Return at most two small-finish suggestions. A parent is suggested only
 * when one or two children remain and every remaining child has a reliable
 * estimate. This is a nudge, not a Scheduler placement or an essential-work
 * classification. An unknown availability window is never assumed.
 */
export function recommendTaskChecklistFinishes(tasks = [], {
  now = Date.now(),
  limit = 2,
  availableMs = null,
  subjectId = "",
  subject = "",
  targetTaskIds = null
} = {}) {
  const rows = Array.isArray(tasks) ? tasks : [];
  const todayKey = toDateKey(new Date(Number(now)));
  const maxSuggestions = Math.min(2, Math.max(0, Math.floor(Number(limit) || 0)));
  if (!maxSuggestions) return [];

  const requiredSubjectId = text(subjectId);
  const requiredSubject = text(subject).toLocaleLowerCase();
  const requiredTaskIds = Array.isArray(targetTaskIds)
    ? new Set(targetTaskIds.map((id) => String(id)))
    : null;
  const hasAvailability = Number.isFinite(Number(availableMs)) && Number(availableMs) > 0;
  const suggestions = [];

  for (const task of rows) {
    if (!task || typeof task !== "object" || Array.isArray(task) || task.done === true) continue;
    if (requiredTaskIds && !requiredTaskIds.has(String(task.id))) continue;
    if (requiredSubjectId && text(task.subjectId) !== requiredSubjectId) continue;
    if (!requiredSubjectId && requiredSubject && text(task.subject).toLocaleLowerCase() !== requiredSubject) continue;

    const checklist = Array.isArray(task.checklist) ? task.checklist : [];
    const remaining = checklist.filter((item) => item?.done !== true);
    if (remaining.length < 1 || remaining.length > 2) continue;

    const estimates = remaining.map((item) => ({
      item,
      estimate: estimateTaskChecklistItemEffort({
        ...item,
        parentTaskId: String(task.id),
        subjectScope: subjectScope(task)
      }, rows)
    }));
    if (estimates.some((entry) => entry.estimate.status !== "reliable")) continue;

    const estimatedDurationMs = estimates.reduce((sum, entry) =>
      sum + entry.estimate.estimatedDurationMs, 0);
    if (hasAvailability && estimatedDurationMs > Number(availableMs)) continue;

    const due = dueOrder(task, todayKey);
    const importance = normalizeTaskImportance(task.importance);
    suggestions.push({
      taskId: String(task.id),
      taskTitle: text(task.title),
      dueDate: text(task.dueDate) || null,
      importance,
      remainingCount: remaining.length,
      remainingItems: remaining.map((item) => ({
        childId: String(item.id),
        title: text(item.title),
        estimatedDurationMs: estimates.find((entry) => entry.item.id === item.id).estimate.estimatedDurationMs
      })),
      estimatedDurationMs,
      sampleCounts: estimates.map((entry) => entry.estimate.sampleCount),
      anomalyCounts: estimates.map((entry) => entry.estimate.anomalyCount),
      policyVersion: TASK_EFFORT_POLICY_VERSION,
      reason: remaining.length === 1
        ? "Only one checklist step remains, with a stable estimate from comparable completed work."
        : "Only two checklist steps remain, and both have stable estimates from comparable completed work.",
      _dueRank: due.rank,
      _dueDate: due.date,
      _createdAt: Number(task.createdAt) || 0
    });
  }

  suggestions.sort((a, b) =>
    a._dueRank - b._dueRank ||
    a._dueDate.localeCompare(b._dueDate) ||
    (b.importance ?? 0) - (a.importance ?? 0) ||
    a.remainingCount - b.remainingCount ||
    a._createdAt - b._createdAt ||
    a.taskId.localeCompare(b.taskId));

  return suggestions.slice(0, maxSuggestions).map((entry) => {
    const { _dueRank, _dueDate, _createdAt, ...suggestion } = entry;
    return suggestion;
  });
}
