/**
 * Canonical, task-owned checklist items and learner-validated work intervals.
 *
 * Todo remains the source of truth. Children are embedded in their parent task
 * record so they sync, export and restore with that task. Timing observations
 * begin provisional and never become effort-estimation evidence until the
 * learner confirms or adjusts them.
 */

export const TASK_CHECKLIST_SCHEMA_VERSION = 1;
export const TASK_WORK_INTERVAL_POLICY_VERSION = 1;

const WORK_INTERVAL_STATES = new Set([
  "active",
  "pending-confirmation",
  "confirmed",
  "adjusted",
  "interrupted"
]);

function text(value) {
  return value == null ? "" : String(value).trim();
}

function timestamp(value, field, { optional = false } = {}) {
  if (optional && (value == null || value === "")) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new TypeError(field + " must be a finite non-negative timestamp.");
  }
  return number;
}

function positiveDuration(value, field, { optional = false } = {}) {
  if (optional && (value == null || value === "")) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    throw new TypeError(field + " must be a finite positive duration.");
  }
  return number;
}

function nonNegativeDuration(value, field, { optional = false } = {}) {
  if (optional && (value == null || value === "")) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new TypeError(field + " must be a finite non-negative duration.");
  }
  return number;
}

function requireText(value, field) {
  const normalized = text(value);
  if (!normalized) throw new TypeError(field + " is required.");
  return normalized;
}

const WORK_EVENT_TYPES = new Set(["started", "stopped", "confirmed", "adjusted", "interrupted"]);

function normalizeWorkEvent(input, intervalId, index) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("workIntervals[" + intervalId + "].events[" + index + "] must be an object.");
  }
  const type = text(input.type);
  if (!WORK_EVENT_TYPES.has(type)) {
    throw new TypeError("workIntervals[" + intervalId + "].events[" + index + "].type is unsupported.");
  }
  const event = {
    id: text(input.id) || intervalId + ":event:" + index,
    type,
    occurredAt: timestamp(input.occurredAt, "work interval event occurredAt")
  };
  if (input.rawElapsedMs != null) {
    event.rawElapsedMs = nonNegativeDuration(input.rawElapsedMs, "work interval event rawElapsedMs");
  }
  if (input.confirmedDurationMs != null) {
    event.confirmedDurationMs = positiveDuration(input.confirmedDurationMs, "work interval event confirmedDurationMs");
  }
  if (text(input.note)) event.note = text(input.note);
  if (text(input.reason)) event.reason = text(input.reason);
  return event;
}

function legacyWorkEvents(interval) {
  const events = [{
    id: interval.id + ":legacy:started",
    type: "started",
    occurredAt: interval.startedAt
  }];
  if (interval.stoppedAt !== null) {
    events.push({
      id: interval.id + ":legacy:stopped",
      type: "stopped",
      occurredAt: interval.stoppedAt,
      ...(interval.rawElapsedMs === null ? {} : { rawElapsedMs: interval.rawElapsedMs })
    });
  }
  if (interval.confirmedAt !== null) {
    events.push({
      id: interval.id + ":legacy:" + interval.status,
      type: interval.status === "adjusted" ? "adjusted" : "confirmed",
      occurredAt: interval.confirmedAt,
      confirmedDurationMs: interval.confirmedDurationMs,
      ...(interval.correctionNote ? { note: interval.correctionNote } : {})
    });
  }
  if (interval.interruptedAt !== null) {
    events.push({
      id: interval.id + ":legacy:interrupted",
      type: "interrupted",
      occurredAt: interval.interruptedAt,
      ...(interval.rawElapsedMs === null ? {} : { rawElapsedMs: interval.rawElapsedMs }),
      ...(interval.interruptionReason ? { reason: interval.interruptionReason } : {})
    });
  }
  return events;
}

function appendWorkEvent(interval, event) {
  const events = Array.isArray(interval.events) ? interval.events : [];
  return [...events, normalizeWorkEvent({
    ...event,
    id: event.id || interval.id + ":" + event.type + ":" + (events.length + 1)
  }, interval.id, events.length)];
}

function normalizeWorkInterval(input, index) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("workIntervals[" + index + "] must be an object.");
  }
  const id = requireText(input.id, "workIntervals[" + index + "].id");
  const status = text(input.status || "active");
  if (!WORK_INTERVAL_STATES.has(status)) {
    throw new TypeError("workIntervals[" + index + "].status is unsupported.");
  }
  const startedAt = timestamp(input.startedAt, "workIntervals[" + index + "].startedAt");
  const stoppedAt = timestamp(input.stoppedAt, "workIntervals[" + index + "].stoppedAt", { optional: true });
  const rawElapsedMs = input.rawElapsedMs == null
    ? null
    : nonNegativeDuration(input.rawElapsedMs, "workIntervals[" + index + "].rawElapsedMs", { optional: true });
  const confirmedDurationMs = input.confirmedDurationMs == null
    ? null
    : positiveDuration(input.confirmedDurationMs, "workIntervals[" + index + "].confirmedDurationMs", { optional: true });
  const confirmedAt = timestamp(input.confirmedAt, "workIntervals[" + index + "].confirmedAt", { optional: true });
  const interruptedAt = timestamp(input.interruptedAt, "workIntervals[" + index + "].interruptedAt", { optional: true });

  if (status === "active" && (stoppedAt !== null || confirmedDurationMs !== null)) {
    throw new TypeError("An active work interval cannot have a stop or confirmed duration.");
  }
  if (status === "pending-confirmation" && (stoppedAt === null || rawElapsedMs === null || confirmedDurationMs !== null)) {
    throw new TypeError("A pending interval requires a raw stop measurement and no confirmed duration.");
  }
  if ((status === "confirmed" || status === "adjusted") &&
      (stoppedAt === null || rawElapsedMs === null || confirmedDurationMs === null || confirmedAt === null)) {
    throw new TypeError("A confirmed interval requires raw and learner-confirmed durations.");
  }

  const interval = {
    id,
    policyVersion: Number(input.policyVersion) || TASK_WORK_INTERVAL_POLICY_VERSION,
    startedAt,
    stoppedAt,
    rawElapsedMs,
    confirmedDurationMs,
    status,
    capturedBy: text(input.capturedBy || "neuronet-task-timer"),
    confirmedAt,
    interruptedAt,
    interruptionReason: text(input.interruptionReason),
    correctionNote: text(input.correctionNote)
  };
  interval.events = Array.isArray(input.events)
    ? input.events.map((event, eventIndex) => normalizeWorkEvent(event, id, eventIndex))
    : legacyWorkEvents(interval);
  const eventSequence = interval.events.map((event) => event.type).join(",");
  const validSequences = {
    active: ["started"],
    "pending-confirmation": ["started,stopped"],
    confirmed: ["started,stopped,confirmed"],
    adjusted: ["started,stopped,adjusted"],
    interrupted: ["started,interrupted", "started,stopped,interrupted"]
  };
  if (!(validSequences[status] || []).includes(eventSequence)) {
    throw new TypeError("The work event sequence must match the interval's current status.");
  }
  if (new Set(interval.events.map((event) => event.id)).size !== interval.events.length) {
    throw new TypeError("Work interval event IDs must be unique.");
  }
  return interval;
}

export function createTaskChecklistItem(input, { now = Date.now(), id } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("A checklist item is required.");
  }
  const timestampNow = timestamp(now, "now");
  const itemId = requireText(id ?? input.id, "Checklist item id");
  const title = requireText(input.title, "Checklist item title");
  return {
    id: itemId,
    schemaVersion: TASK_CHECKLIST_SCHEMA_VERSION,
    title,
    notes: text(input.notes),
    effortGroupKey: text(input.effortGroupKey),
    done: input.done === true,
    completedAt: input.done === true
      ? timestamp(input.completedAt ?? timestampNow, "completedAt")
      : null,
    createdAt: timestamp(input.createdAt ?? timestampNow, "createdAt"),
    updatedAt: timestamp(input.updatedAt ?? timestampNow, "updatedAt"),
    workIntervals: (Array.isArray(input.workIntervals) ? input.workIntervals : [])
      .map(normalizeWorkInterval)
  };
}

export function normalizeTaskChecklist(checklist = [], { now = Date.now() } = {}) {
  if (!Array.isArray(checklist)) {
    throw new TypeError("A task checklist must be an array.");
  }
  const ids = new Set();
  let activeCount = 0;
  const normalized = checklist.map((item, index) => {
    const value = createTaskChecklistItem(item, {
      now,
      id: item?.id
    });
    if (ids.has(value.id)) throw new TypeError("Checklist item IDs must be unique.");
    ids.add(value.id);
    activeCount += value.workIntervals.filter((interval) => interval.status === "active").length;
    if (value.done && value.workIntervals.some((interval) =>
      ["active", "pending-confirmation"].includes(interval.status)
    )) {
      throw new TypeError("A completed checklist item cannot have unclosed work intervals.");
    }
    return value;
  });
  if (activeCount > 1) {
    throw new TypeError("Only one checklist work interval can be active in a task at a time.");
  }
  return normalized;
}

function updateChecklist(checklist, childId, updater, now) {
  const normalized = normalizeTaskChecklist(checklist, { now });
  let found = false;
  const updated = normalized.map((item) => {
    if (item.id !== String(childId)) return item;
    found = true;
    return updater(item);
  });
  if (!found) throw new Error("Checklist item not found: " + childId);
  return normalizeTaskChecklist(updated, { now });
}

export function addTaskChecklistItem(checklist = [], input, { now = Date.now(), id } = {}) {
  const normalized = normalizeTaskChecklist(checklist, { now });
  const item = createTaskChecklistItem(input, { now, id });
  if (normalized.some((existing) => existing.id === item.id)) {
    throw new TypeError("Checklist item IDs must be unique.");
  }
  return [...normalized, item];
}

export function updateTaskChecklistItem(checklist, childId, patch = {}, { now = Date.now() } = {}) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    throw new TypeError("A checklist item update must be an object.");
  }
  return updateChecklist(checklist, childId, (item) => {
    if (["id", "schemaVersion", "createdAt", "workIntervals"].some((key) => key in patch)) {
      throw new TypeError("Checklist identity, creation time and work history cannot be replaced.");
    }
    const next = { ...item, ...patch, id: item.id, schemaVersion: item.schemaVersion,
      createdAt: item.createdAt, workIntervals: item.workIntervals, updatedAt: timestamp(now, "now") };
    if (next.done && item.workIntervals.some((interval) =>
      ["active", "pending-confirmation"].includes(interval.status)
    )) {
      throw new Error("Stop and confirm or mark the active work interval interrupted before completing this item.");
    }
    next.completedAt = next.done ? (Number(patch.completedAt) || Number(now)) : null;
    return next;
  }, now);
}

export function startTaskChecklistWork(checklist, childId, {
  now = Date.now(),
  id
} = {}) {
  const startedAt = timestamp(now, "now");
  const intervalId = requireText(id, "Work interval id");
  const normalized = normalizeTaskChecklist(checklist, { now });
  if (normalized.some((item) => item.workIntervals.some((interval) => interval.status === "active"))) {
    throw new Error("Stop the active checklist work interval before starting another.");
  }
  return updateChecklist(normalized, childId, (item) => {
    if (item.done) throw new Error("A completed checklist item cannot be started.");
    return {
      ...item,
      updatedAt: startedAt,
      workIntervals: [...item.workIntervals, {
        id: intervalId,
        policyVersion: TASK_WORK_INTERVAL_POLICY_VERSION,
        startedAt,
        stoppedAt: null,
        rawElapsedMs: null,
        confirmedDurationMs: null,
        status: "active",
        capturedBy: "neuronet-task-timer",
        confirmedAt: null,
        interruptedAt: null,
        interruptionReason: "",
        correctionNote: "",
        events: [{
          id: intervalId + ":started",
          type: "started",
          occurredAt: startedAt
        }]
      }]
    };
  }, now);
}

export function stopTaskChecklistWork(checklist, childId, {
  intervalId = null,
  now = Date.now()
} = {}) {
  const stoppedAt = timestamp(now, "now");
  return updateChecklist(checklist, childId, (item) => {
    const index = intervalId == null
      ? item.workIntervals.findIndex((interval) => interval.status === "active")
      : item.workIntervals.findIndex((interval) =>
        interval.id === String(intervalId) && interval.status === "active"
      );
    if (index < 0) throw new Error("No active work interval exists for this checklist item.");
    const interval = item.workIntervals[index];
    if (stoppedAt < interval.startedAt) {
      throw new TypeError("A work interval cannot stop before it starts.");
    }
    const rawElapsedMs = stoppedAt - interval.startedAt;
    const workIntervals = item.workIntervals.map((entry, entryIndex) => entryIndex === index
      ? {
          ...entry,
          stoppedAt,
          rawElapsedMs,
          status: "pending-confirmation",
          events: appendWorkEvent(entry, {
            type: "stopped",
            occurredAt: stoppedAt,
            rawElapsedMs
          })
        }
      : entry);
    return { ...item, updatedAt: stoppedAt, workIntervals };
  }, now);
}

export function confirmTaskChecklistWork(checklist, childId, {
  intervalId,
  confirmedDurationMs,
  now = Date.now(),
  correctionNote = ""
} = {}) {
  const confirmedAt = timestamp(now, "now");
  const confirmedDuration = positiveDuration(confirmedDurationMs, "confirmedDurationMs");
  const targetId = requireText(intervalId, "Work interval id");
  return updateChecklist(checklist, childId, (item) => {
    let found = false;
    const workIntervals = item.workIntervals.map((interval) => {
      if (interval.id !== targetId) return interval;
      found = true;
      if (interval.status !== "pending-confirmation") {
        throw new Error("Only a stopped provisional interval can be confirmed.");
      }
      const tolerance = 1;
      const status = Math.abs(confirmedDuration - interval.rawElapsedMs) <= tolerance
        ? "confirmed"
        : "adjusted";
      return {
        ...interval,
        confirmedDurationMs: confirmedDuration,
        confirmedAt,
        status,
        correctionNote: text(correctionNote),
        events: appendWorkEvent(interval, {
          type: status,
          occurredAt: confirmedAt,
          confirmedDurationMs: confirmedDuration,
          note: text(correctionNote)
        })
      };
    });
    if (!found) throw new Error("Work interval not found: " + targetId);
    return { ...item, updatedAt: confirmedAt, workIntervals };
  }, now);
}

export function markTaskChecklistWorkInterrupted(checklist, childId, {
  intervalId = null,
  now = Date.now(),
  reason = "learner-marked-interrupted"
} = {}) {
  const interruptedAt = timestamp(now, "now");
  return updateChecklist(checklist, childId, (item) => {
    const index = intervalId == null
      ? item.workIntervals.findIndex((interval) => interval.status === "active")
      : item.workIntervals.findIndex((interval) =>
        interval.id === String(intervalId) &&
        ["active", "pending-confirmation"].includes(interval.status)
      );
    if (index < 0) {
      throw new Error("No active or provisional work interval exists to mark interrupted.");
    }
    const workIntervals = item.workIntervals.map((interval, entryIndex) => entryIndex !== index
      ? interval
      : {
          ...interval,
          stoppedAt: interval.stoppedAt ?? interruptedAt,
          status: "interrupted",
          confirmedDurationMs: null,
          confirmedAt: null,
          interruptedAt,
          interruptionReason: text(reason) || "learner-marked-interrupted",
          events: appendWorkEvent(interval, {
            type: "interrupted",
            occurredAt: interruptedAt,
            rawElapsedMs: interval.rawElapsedMs,
            reason: text(reason) || "learner-marked-interrupted"
          })
        });
    return { ...item, updatedAt: interruptedAt, workIntervals };
  }, now);
}

/**
 * On reload, an interval left active by a closed/crashed/suspended page is
 * converted to an untrusted interruption. Elapsed wall-clock time is not
 * invented as focused effort.
 */
export function recoverInterruptedTaskChecklist(checklist, { now = Date.now() } = {}) {
  const recoveredAt = timestamp(now, "now");
  return normalizeTaskChecklist(checklist, { now }).map((item) => ({
    ...item,
    workIntervals: item.workIntervals.map((interval) => interval.status !== "active"
      ? interval
      : {
          ...interval,
          status: "interrupted",
          stoppedAt: null,
          rawElapsedMs: null,
          confirmedDurationMs: null,
          confirmedAt: null,
          interruptedAt: recoveredAt,
          interruptionReason: "app-reopened-before-the-work-interval-was-stopped",
          events: appendWorkEvent(interval, {
            type: "interrupted",
            occurredAt: recoveredAt,
            reason: "app-reopened-before-the-work-interval-was-stopped"
          })
        }),
    updatedAt: item.workIntervals.some((interval) => interval.status === "active")
      ? recoveredAt
      : item.updatedAt
  }));
}

export function summarizeTaskChecklist(checklist = []) {
  const normalized = normalizeTaskChecklist(checklist);
  const total = normalized.length;
  const completed = normalized.filter((item) => item.done).length;
  const active = normalized.reduce((sum, item) =>
    sum + item.workIntervals.filter((interval) => interval.status === "active").length, 0);
  const awaitingConfirmation = normalized.reduce((sum, item) =>
    sum + item.workIntervals.filter((interval) => interval.status === "pending-confirmation").length, 0);
  const confirmedIntervals = normalized.reduce((sum, item) =>
    sum + item.workIntervals.filter((interval) => ["confirmed", "adjusted"].includes(interval.status)).length, 0);
  return {
    total,
    completed,
    remaining: total - completed,
    activeWorkIntervals: active,
    intervalsAwaitingConfirmation: awaitingConfirmation,
    confirmedWorkIntervals: confirmedIntervals,
    complete: total > 0 && completed === total
  };
}

export function canCompleteTask(task) {
  const checklist = Array.isArray(task?.checklist) ? task.checklist : [];
  if (!checklist.length) return true;
  return checklist.every((item) => item?.done === true);
}
