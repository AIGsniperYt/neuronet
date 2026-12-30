// Pure scheduler helpers. No DOM, no storage, no timers.
// Scheduler is a manual exoskeleton: the owner stages and places time; the app
// only makes that plan visible. No auto-planning, reshuffling, or judgment.

import { normalizeLocalDateKey, normalizeLocalTime, toDateKey } from "./tasksModel.js";
import { commitmentsDueOn, occurrenceStatus } from "./commitmentsModel.js";

export const SCHEDULER_SNAP_MINUTES = 30;
export const SCHEDULER_MIN_BLOCK_MINUTES = 15;
export const SCHEDULER_DEFAULT_BLOCK_MINUTES = 30;
export const SCHEDULER_DAY_MINUTES = 24 * 60;
export const SCHEDULER_MAX_BLOCKS_PER_TASK = 48;

export const SCHEDULER_BLOCK_KINDS = ["focus", "break"];

export function normalizeSchedulerBlockKind(value) {
  const raw = String(value || "").trim().toLowerCase();
  return raw === "break" ? "break" : "focus";
}

export function isFocusBlock(block) {
  return normalizeSchedulerBlockKind(block?.kind) === "focus";
}

export function isBreakBlock(block) {
  return normalizeSchedulerBlockKind(block?.kind) === "break";
}

export function normalizeSchedulerIntent(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const hasAny = ["targetSessions", "defaultSessionMinutes", "breakMinutes", "autoBreaks", "learnedRatio"]
    .some((key) => value[key] !== undefined);
  if (!hasAny) return null;

  const targetSessionsRaw = Number(value.targetSessions);
  const targetSessions = Number.isFinite(targetSessionsRaw)
    ? Math.min(48, Math.max(1, Math.trunc(targetSessionsRaw)))
    : 1;

  const defaultSessionRaw = Number(value.defaultSessionMinutes);
  const defaultSessionMinutes = Number.isFinite(defaultSessionRaw) && defaultSessionRaw > 0
    ? Math.min(SCHEDULER_DAY_MINUTES, Math.max(SCHEDULER_MIN_BLOCK_MINUTES, Math.floor(defaultSessionRaw)))
    : SCHEDULER_DEFAULT_BLOCK_MINUTES;

  const breakRaw = Number(value.breakMinutes);
  const breakMinutes = Number.isFinite(breakRaw) && breakRaw >= 0
    ? Math.min(240, Math.floor(breakRaw))
    : 5;

  const autoBreaks = value.autoBreaks === true;

  let learnedRatio = null;
  if (value.learnedRatio && typeof value.learnedRatio === "object" && !Array.isArray(value.learnedRatio)) {
    const focusMinutes = Math.max(1, Math.floor(Number(value.learnedRatio.focusMinutes) || 0));
    const breakMinutesLearned = Math.max(0, Math.floor(Number(value.learnedRatio.breakMinutes) || 0));
    const samples = Math.max(0, Math.floor(Number(value.learnedRatio.samples) || 0));
    const updatedAtRaw = Number(value.learnedRatio.updatedAt);
    const updatedAt = Number.isFinite(updatedAtRaw) && updatedAtRaw > 0 ? Math.floor(updatedAtRaw) : null;
    if (samples > 0) learnedRatio = { focusMinutes, breakMinutes: breakMinutesLearned, samples, updatedAt };
  }

  return {
    targetSessions,
    defaultSessionMinutes,
    breakMinutes,
    autoBreaks,
    learnedRatio
  };
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

export function normalizeSchedulerDateKey(value) {
  return normalizeLocalDateKey(value);
}

export function normalizeSchedulerTime(value) {
  return normalizeLocalTime(value);
}

export function minutesFromTime(value) {
  const time = normalizeSchedulerTime(value);
  if (!time) return NaN;
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function timeFromMinutes(value) {
  const total = Math.max(0, Math.min(SCHEDULER_DAY_MINUTES, Math.floor(Number(value) || 0)));
  if (total >= SCHEDULER_DAY_MINUTES) return "24:00";
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function snapMinutes(value, step = SCHEDULER_SNAP_MINUTES) {
  const n = Math.max(0, Math.min(SCHEDULER_DAY_MINUTES, Number(value) || 0));
  const size = Math.max(1, Math.floor(Number(step) || SCHEDULER_SNAP_MINUTES));
  const snapped = Math.round(n / size) * size;
  return Math.max(0, Math.min(SCHEDULER_DAY_MINUTES, snapped));
}

export function minDurationForBlockKind(kind) {
  return normalizeSchedulerBlockKind(kind) === "break" ? 5 : SCHEDULER_MIN_BLOCK_MINUTES;
}

export function clampBlockStart(startMinutes, durationMinutes, snap = SCHEDULER_SNAP_MINUTES, minDuration = SCHEDULER_MIN_BLOCK_MINUTES) {
  const raw = Math.floor(Number(durationMinutes) || 0);
  const duration = Math.max(minDuration, Math.min(SCHEDULER_DAY_MINUTES, raw || minDuration));
  const maxStart = Math.max(0, SCHEDULER_DAY_MINUTES - duration);
  return Math.max(0, Math.min(maxStart, snapMinutes(startMinutes, snap)));
}

export function normalizeSchedulerDuration(value, minDuration = SCHEDULER_MIN_BLOCK_MINUTES) {
  const n = Number(value);
  if (!Number.isFinite(n) || !Object.is(n, Math.trunc(n))) return 0;
  const minutes = Math.trunc(n);
  if (minutes < minDuration || minutes > SCHEDULER_DAY_MINUTES) return 0;
  return minutes;
}

export function clampSchedulerDuration(startMinutes, durationMinutes, minDuration = SCHEDULER_MIN_BLOCK_MINUTES) {
  const start = Math.max(0, Math.min(SCHEDULER_DAY_MINUTES, Math.floor(Number(startMinutes) || 0)));
  const duration = normalizeSchedulerDuration(durationMinutes, minDuration);
  if (!duration) return 0;
  const max = Math.max(0, SCHEDULER_DAY_MINUTES - start);
  const clamped = Math.min(duration, max);
  if (clamped < minDuration) return 0;
  return clamped;
}

export function normalizeSchedulerBlock(value, { fallbackDateKey = "", createId = () => "" } = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const dateKey = normalizeSchedulerDateKey(value.dateKey) || normalizeSchedulerDateKey(fallbackDateKey);
  const startTime = normalizeSchedulerTime(value.startTime);
  if (!dateKey || !startTime) return null;
  const startMinutes = minutesFromTime(startTime);
  if (!Number.isFinite(startMinutes)) return null;
  const kind = normalizeSchedulerBlockKind(value.kind);
  const minDuration = kind === "break" ? 5 : SCHEDULER_MIN_BLOCK_MINUTES;
  const rawDuration = Number(value.durationMinutes);
  if (!Number.isFinite(rawDuration) || !Object.is(rawDuration, Math.trunc(rawDuration))) return null;
  const durationMinutes = Math.trunc(rawDuration);
  if (durationMinutes < minDuration || durationMinutes > SCHEDULER_DAY_MINUTES) return null;
  const clampedDuration = Math.min(durationMinutes, Math.max(0, SCHEDULER_DAY_MINUTES - startMinutes));
  if (clampedDuration < minDuration) return null;
  const done = value.done === true;
  const completedAt = done ? (Number(value.completedAt) || null) : null;
  const id = String(value.id || "").trim() || String(createId() || "").trim();
  if (!id) return null;
  return {
    id,
    dateKey,
    startTime: timeFromMinutes(startMinutes),
    durationMinutes: clampedDuration,
    done,
    completedAt,
    kind
  };
}

export function normalizeSchedulerBlocks(value, { fallbackDateKey = "", createId = () => "" } = {}) {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const block = normalizeSchedulerBlock(item, { fallbackDateKey, createId });
    if (!block) continue;
    if (seen.has(block.id)) continue;
    seen.add(block.id);
    out.push(block);
    if (out.length >= SCHEDULER_MAX_BLOCKS_PER_TASK) break;
  }
  return out;
}

export function normalizeTaskSchedulerFields(task = {}, { createId = () => "" } = {}) {
  const plannedDate = normalizeSchedulerDateKey(task?.plannedDate);
  const schedulerBlocks = normalizeSchedulerBlocks(task?.schedulerBlocks, { createId });
  const schedulerIntent = normalizeSchedulerIntent(task?.schedulerIntent);
  return { plannedDate, schedulerBlocks, schedulerIntent };
}

function compareSchedulerTasks(a, b) {
  const aDue = String(a?.dueDate || "9999-12-31");
  const bDue = String(b?.dueDate || "9999-12-31");
  return aDue.localeCompare(bDue)
    || (Number(a?.createdAt) || 0) - (Number(b?.createdAt) || 0)
    || String(a?.title || "").localeCompare(String(b?.title || ""), undefined, { sensitivity: "base" });
}

export function taskTodayBlocks(task, todayKey = toDateKey()) {
  const key = normalizeSchedulerDateKey(todayKey) || toDateKey();
  const { schedulerBlocks } = normalizeTaskSchedulerFields(task);
  return schedulerBlocks.filter((block) => block.dateKey === key);
}

export function isTaskPlacedToday(task, todayKey = toDateKey()) {
  return taskTodayBlocks(task, todayKey).length > 0;
}

export function isTaskPlannedToday(task, todayKey = toDateKey()) {
  const key = normalizeSchedulerDateKey(todayKey) || toDateKey();
  const { plannedDate } = normalizeTaskSchedulerFields(task);
  return plannedDate !== "" && plannedDate === key;
}

export function buildSchedulerRail(tasks = [], todayKey = toDateKey()) {
  const key = normalizeSchedulerDateKey(todayKey) || toDateKey();
  const open = (Array.isArray(tasks) ? tasks : []).filter((task) => task && typeof task === "object" && task.done !== true);
  const todayUnassigned = [];
  const allTasks = [];
  for (const task of open) {
    const placed = isTaskPlacedToday(task, key);
    if (placed) continue; // timeline owns placed tasks
    if (isTaskPlannedToday(task, key)) todayUnassigned.push(task);
    else allTasks.push(task);
  }
  todayUnassigned.sort(compareSchedulerTasks);
  allTasks.sort(compareSchedulerTasks);
  return { todayKey: key, todayUnassigned, allTasks };
}

function normalizeAnchorTimeRange(startTime, endTime) {
  const start = normalizeSchedulerTime(startTime);
  const end = normalizeSchedulerTime(endTime);
  if (start && end) {
    const s = minutesFromTime(start);
    const e = minutesFromTime(end);
    if (Number.isFinite(s) && Number.isFinite(e) && e > s) return { startMinutes: s, endMinutes: e };
    return null;
  }
  if (start) {
    const s = minutesFromTime(start);
    if (!Number.isFinite(s)) return null;
    return { startMinutes: s, endMinutes: Math.min(SCHEDULER_DAY_MINUTES, s + SCHEDULER_DEFAULT_BLOCK_MINUTES) };
  }
  if (end) {
    const e = minutesFromTime(end);
    if (!Number.isFinite(e)) return null;
    return { startMinutes: Math.max(0, e - SCHEDULER_DEFAULT_BLOCK_MINUTES), endMinutes: e };
  }
  return null;
}

function anchorFromRange({ id, kind, title, startMinutes, endMinutes, sourceId = "", done = false }) {
  if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes)) return null;
  const start = Math.max(0, Math.min(SCHEDULER_DAY_MINUTES, Math.floor(startMinutes)));
  const end = Math.max(0, Math.min(SCHEDULER_DAY_MINUTES, Math.floor(endMinutes)));
  if (end <= start) return null;
  return {
    id: String(id || ""),
    kind,
    sourceId: String(sourceId || ""),
    title: String(title || "").trim() || (kind === "commitment" ? "Commitment" : "Fixed task"),
    startMinutes: start,
    endMinutes: end,
    startTime: timeFromMinutes(start),
    endTime: timeFromMinutes(end),
    done: done === true
  };
}

export function buildSchedulerAnchors({ tasks = [], commitments = [], todayKey = toDateKey() } = {}) {
  const key = normalizeSchedulerDateKey(todayKey) || toDateKey();
  const anchors = [];

  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (!task || typeof task !== "object") continue;
    const startDate = normalizeSchedulerDateKey(task.fixedStartDate) || normalizeSchedulerDateKey(String(task.fixedStart || "").slice(0, 10));
    const endDate = normalizeSchedulerDateKey(task.fixedEndDate) || normalizeSchedulerDateKey(String(task.fixedEnd || "").slice(0, 10));
    const startTime = normalizeSchedulerTime(task.fixedStartTime) || normalizeSchedulerTime(String(task.fixedStart || "").slice(11, 16));
    const endTime = normalizeSchedulerTime(task.fixedEndTime) || normalizeSchedulerTime(String(task.fixedEnd || "").slice(11, 16));

    const hasStartTime = !!startTime;
    const hasEndTime = !!endTime;
    if (!hasStartTime && !hasEndTime) continue; // date-only slots are not fixed-time anchors

    const startsToday = startDate === key;
    const endsToday = endDate === key;
    let range = null;
    if (startsToday && endsToday && hasStartTime && hasEndTime) {
      range = normalizeAnchorTimeRange(startTime, endTime);
    } else if (startsToday && hasStartTime && (!endDate || endDate === key || endDate > key)) {
      // Starts today; if it ends later day treat as running to end of day.
      if (endDate && endDate > key) range = { startMinutes: minutesFromTime(startTime), endMinutes: SCHEDULER_DAY_MINUTES };
      else range = normalizeAnchorTimeRange(startTime, endsToday ? endTime : "");
    } else if (endsToday && hasEndTime && startDate && startDate < key) {
      range = { startMinutes: 0, endMinutes: minutesFromTime(endTime) };
    } else if (startDate && endDate && startDate < key && endDate > key) {
      range = { startMinutes: 0, endMinutes: SCHEDULER_DAY_MINUTES };
    }
    if (!range) continue;
    const anchor = anchorFromRange({
      id: `task:${String(task.id || "")}`,
      kind: "task",
      sourceId: String(task.id || ""),
      title: String(task.title || "").trim() || "Untitled task",
      startMinutes: range.startMinutes,
      endMinutes: range.endMinutes,
      done: task.done === true
    });
    if (anchor) anchors.push(anchor);
  }

  const dueCommitments = commitmentsDueOn(Array.isArray(commitments) ? commitments : [], key);
  for (const commitment of dueCommitments) {
    const recurrence = commitment?.recurrence || {};
    const startTime = normalizeSchedulerTime(recurrence.startTime);
    const endTime = normalizeSchedulerTime(recurrence.endTime);
    const range = normalizeAnchorTimeRange(startTime, endTime);
    if (!range) continue;
    const status = occurrenceStatus(commitment, key);
    const anchor = anchorFromRange({
      id: `commitment:${String(commitment.id || "")}:${key}`,
      kind: "commitment",
      sourceId: String(commitment.id || ""),
      title: String(commitment.title || "").trim() || "Untitled commitment",
      startMinutes: range.startMinutes,
      endMinutes: range.endMinutes,
      done: status === "done"
    });
    if (anchor) anchors.push(anchor);
  }

  return anchors.sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes || String(a.title).localeCompare(String(b.title)));
}

export function defaultBlockDurationForTask(task = {}) {
  const n = Math.floor(Number(task?.estimateMinutes) || 0);
  if (Number.isFinite(n) && n > 0) {
    return Math.max(SCHEDULER_MIN_BLOCK_MINUTES, Math.min(SCHEDULER_DAY_MINUTES, n));
  }
  return SCHEDULER_DEFAULT_BLOCK_MINUTES;
}

export function createSchedulerBlock({ task, dateKey = toDateKey(), startMinutes = 8 * 60, durationMinutes, kind = "focus", createId = () => "" } = {}) {
  const key = normalizeSchedulerDateKey(dateKey) || toDateKey();
  const normalizedKind = normalizeSchedulerBlockKind(kind);
  const minDuration = minDurationForBlockKind(normalizedKind);
  const wantedDuration = Number.isFinite(Number(durationMinutes))
    ? Math.floor(Number(durationMinutes))
    : (normalizedKind === "break" ? minDuration : defaultBlockDurationForTask(task));
  const safeWanted = Math.max(minDuration, Math.min(SCHEDULER_DAY_MINUTES, wantedDuration));
  const start = clampBlockStart(startMinutes, safeWanted, SCHEDULER_SNAP_MINUTES, minDuration);
  const finalDuration = clampSchedulerDuration(start, safeWanted, minDuration) || minDuration;
  const finalStart = clampBlockStart(start, finalDuration, SCHEDULER_SNAP_MINUTES, minDuration);
  const id = String(createId() || "").trim();
  if (!id) return null;
  return {
    id,
    dateKey: key,
    startTime: timeFromMinutes(finalStart),
    durationMinutes: clampSchedulerDuration(finalStart, finalDuration, minDuration) || minDuration,
    done: false,
    completedAt: null,
    kind: normalizedKind
  };
}

export function moveSchedulerBlock(block, startMinutes, snap = SCHEDULER_SNAP_MINUTES) {
  const normalized = normalizeSchedulerBlock(block);
  if (!normalized) return null;
  const minDuration = minDurationForBlockKind(normalized.kind);
  const start = clampBlockStart(startMinutes, normalized.durationMinutes, snap, minDuration);
  return { ...normalized, startTime: timeFromMinutes(start) };
}

export function resizeSchedulerBlock(block, durationMinutes) {
  const normalized = normalizeSchedulerBlock(block);
  if (!normalized) return null;
  const minDuration = minDurationForBlockKind(normalized.kind);
  const start = minutesFromTime(normalized.startTime);
  // Durations are whole minutes (so estimates such as 45m and -30/+30 steps
  // stay exact); only start positions snap to the 30-minute grid.
  const raw = Math.max(minDuration, Math.floor(Number(durationMinutes) || 0));
  const clamped = clampSchedulerDuration(start, raw, minDuration);
  if (!clamped) return normalized;
  return { ...normalized, durationMinutes: clamped };
}

export const SCHEDULER_TIMELINE_EMPTY_SLOT_PX = 22;
export const SCHEDULER_TIMELINE_BLOCK_MIN_PX = 58;
export const SCHEDULER_TIMELINE_ANCHOR_MIN_PX = 36;

// Content-aware vertical scale. Empty 30-minute rows stay compact. Rows touched
// by a block or anchor only expand enough for the item to stay readable, so a
// 30-minute block gets its own height while a long block is not stretched into
// a wall of whitespace. The map is monotonic and piecewise-linear, so drop,
// move, and now-line coordinates invert cleanly back to 30-minute slots.
export function nextAvailableSlot({
  blocks = [],
  anchors = [],
  dateKey = toDateKey(),
  nowMinutes = 0,
  durationMinutes = SCHEDULER_SNAP_MINUTES,
  snap = SCHEDULER_SNAP_MINUTES
} = {}) {
  const key = normalizeSchedulerDateKey(dateKey) || toDateKey();
  const dur = Math.max(SCHEDULER_MIN_BLOCK_MINUTES, Math.floor(Number(durationMinutes) || SCHEDULER_SNAP_MINUTES));
  const step = Math.max(5, Math.floor(Number(snap) || SCHEDULER_SNAP_MINUTES));
  const startMin = Math.max(0, Math.min(SCHEDULER_DAY_MINUTES, Math.floor(Number(nowMinutes) || 0)));
  const rounded = Math.ceil(startMin / step) * step;
  const occupied = [];
  for (const block of Array.isArray(blocks) ? blocks : []) {
    if (!block) continue;
    const bDate = normalizeSchedulerDateKey(block.dateKey);
    if (bDate && bDate !== key) continue;
    const start = minutesFromTime(block.startTime);
    const end = start + Math.max(0, Math.floor(Number(block.durationMinutes) || 0));
    if (Number.isFinite(start) && end > start) occupied.push({ start, end });
  }
  for (const anchor of Array.isArray(anchors) ? anchors : []) {
    if (!anchor) continue;
    const start = Number(anchor.startMinutes);
    const end = Number(anchor.endMinutes);
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) occupied.push({ start, end });
  }
  occupied.sort((a, b) => a.start - b.start || a.end - b.end);
  for (let start = rounded; start + dur <= SCHEDULER_DAY_MINUTES; start += step) {
    const end = start + dur;
    const conflict = occupied.some((item) => start < item.end && item.start < end);
    if (!conflict) return { startMinutes: start, endMinutes: end, startTime: timeFromMinutes(start), endTime: timeFromMinutes(end) };
  }
  return null;
}

export function buildAdaptiveTimeline(items = [], {
  emptySlotPx = SCHEDULER_TIMELINE_EMPTY_SLOT_PX,
  blockMinPx = SCHEDULER_TIMELINE_BLOCK_MIN_PX,
  anchorMinPx = SCHEDULER_TIMELINE_ANCHOR_MIN_PX
} = {}) {
  const slotMinutes = SCHEDULER_SNAP_MINUTES;
  const slotCount = SCHEDULER_DAY_MINUTES / slotMinutes;
  const occupied = new Array(slotCount).fill(false);
  const heights = new Array(slotCount).fill(Math.max(8, Number(emptySlotPx) || SCHEDULER_TIMELINE_EMPTY_SLOT_PX));

  for (const item of Array.isArray(items) ? items : []) {
    const start = Math.max(0, Math.min(SCHEDULER_DAY_MINUTES, Number(item?.startMinutes)));
    const end = Math.max(0, Math.min(SCHEDULER_DAY_MINUTES, Number(item?.endMinutes)));
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    const duration = end - start;
    const isAnchor = item?.itemType === "anchor" || item?.kind === "anchor";
    const minHeight = isAnchor
      ? Math.min(anchorMinPx, Math.max(24, duration * 1.2))
      : Math.min(blockMinPx, Math.max(30, duration * 1.9));
    const requiredPerSlot = (minHeight * slotMinutes) / duration;
    for (let i = 0; i < slotCount; i += 1) {
      const slotStart = i * slotMinutes;
      if (start < slotStart + slotMinutes && end > slotStart) {
        occupied[i] = true;
        heights[i] = Math.max(heights[i], requiredPerSlot);
      }
    }
  }

  const slotTops = [];
  let totalHeight = 0;
  for (const height of heights) {
    slotTops.push(totalHeight);
    totalHeight += height;
  }
  const minuteToPx = (minute) => {
    const clamped = Math.max(0, Math.min(SCHEDULER_DAY_MINUTES, Number(minute) || 0));
    const index = Math.min(slotCount - 1, Math.floor(clamped / slotMinutes));
    const offset = clamped - index * slotMinutes;
    return slotTops[index] + (offset / slotMinutes) * heights[index];
  };
  const slotAtPx = (y) => {
    const px = Math.max(0, Math.min(totalHeight - 0.001, Number(y) || 0));
    for (let i = 0; i < slotCount; i += 1) {
      if (px < slotTops[i] + heights[i]) return i;
    }
    return slotCount - 1;
  };
  const pxToSlotMinutes = (y) => slotAtPx(y) * slotMinutes;
  return {
    slotMinutes,
    slotCount,
    occupied,
    heights,
    slotTops,
    totalHeight,
    minuteToPx,
    slotAtPx,
    pxToSlotMinutes,
    slotStartMinutes: (index) => index * slotMinutes
  };
}

export function layoutTimelineItems(items = []) {
  const normalized = (Array.isArray(items) ? items : [])
    .map((item) => ({ ...item }))
    .filter((item) => Number.isFinite(Number(item.startMinutes)) && Number.isFinite(Number(item.endMinutes)) && Number(item.endMinutes) > Number(item.startMinutes))
    .map((item) => ({ ...item, startMinutes: Number(item.startMinutes), endMinutes: Number(item.endMinutes) }))
    .sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes || String(a.kind || "").localeCompare(String(b.kind || "")) || String(a.id || "").localeCompare(String(b.id || "")));
  const laneEnds = [];
  for (const item of normalized) {
    let lane = laneEnds.findIndex((end) => end <= item.startMinutes);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(item.endMinutes);
    } else {
      laneEnds[lane] = item.endMinutes;
    }
    item.lane = lane;
  }
  let clusterStart = 0;
  let clusterEnd = 0;
  let clusterMaxLane = -1;
  const flush = (endIndex) => {
    const count = Math.max(1, clusterMaxLane + 1);
    for (let i = clusterStart; i < endIndex; i += 1) normalized[i].laneCount = count;
  };
  for (let i = 0; i < normalized.length; i += 1) {
    const item = normalized[i];
    if (i === 0) {
      clusterStart = 0;
      clusterEnd = item.endMinutes;
      clusterMaxLane = item.lane;
      continue;
    }
    if (item.startMinutes < clusterEnd) {
      clusterEnd = Math.max(clusterEnd, item.endMinutes);
      clusterMaxLane = Math.max(clusterMaxLane, item.lane);
    } else {
      flush(i);
      clusterStart = i;
      clusterEnd = item.endMinutes;
      clusterMaxLane = item.lane;
    }
  }
  if (normalized.length) flush(normalized.length);
  return normalized;
}

export function markOverlaps(items = []) {
  const list = (Array.isArray(items) ? items : []).map((item) => ({ ...item, overlaps: false }));
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      if (a.startMinutes < b.endMinutes && b.startMinutes < a.endMinutes) {
        a.overlaps = true;
        b.overlaps = true;
      }
    }
  }
  return list;
}

export function schedulerEntryIdForBlock(blockId) {
  const id = String(blockId || "").trim();
  return id ? `scheduler-${id}` : "";
}

export function isSchedulerLogEntry(entry) {
  return !!(entry && entry.source === "scheduler" && String(entry.schedulerBlockId || "").startsWith("log:"));
}

export function schedulerLogEntries(entries = [], { dateKey = "" } = {}) {
  const key = normalizeSchedulerDateKey(dateKey);
  return (Array.isArray(entries) ? entries : []).filter((entry) => {
    if (!isSchedulerLogEntry(entry)) return false;
    if (!key) return true;
    return normalizeSchedulerDateKey(entry.dateKey) === key;
  });
}

export function buildSchedulerLogEntry({ ownerId = "", dateKey = toDateKey(), minutes = SCHEDULER_DEFAULT_BLOCK_MINUTES, logId = "" } = {}) {
  const key = normalizeSchedulerDateKey(dateKey) || toDateKey();
  const dur = normalizeSchedulerDuration(minutes, 5);
  const id = String(logId || "").trim();
  if (!id || !dur) return null;
  const schedulerBlockId = `log:${id}`;
  return {
    id: `scheduler-${schedulerBlockId}`,
    minutes: dur,
    startedAt: null,
    endedAt: null,
    dateKey: key,
    source: "scheduler",
    schedulerBlockId
  };
}

export function upsertSchedulerLogEntry(entries = [], opts = {}) {
  const entry = buildSchedulerLogEntry(opts);
  const list = Array.isArray(entries) ? entries.slice() : [];
  if (!entry) return { entries: list, changed: false, entry: null };
  const existingIndex = list.findIndex((item) => item
    && item.source === "scheduler"
    && (item.id === entry.id || String(item.schedulerBlockId || "") === entry.schedulerBlockId));
  if (existingIndex >= 0) return { entries: list, changed: false, entry: list[existingIndex] };
  list.push(entry);
  return { entries: list, changed: true, entry };
}

export function removeSchedulerLogEntry(entries = [], logId = "") {
  const blockId = `log:${String(logId || "").trim()}`;
  const list = Array.isArray(entries) ? entries : [];
  if (blockId === "log:") return { entries: list.slice(), changed: false, removed: 0 };
  const next = list.filter((item) => !(item && item.source === "scheduler" && String(item.schedulerBlockId || "") === blockId));
  return { entries: next, changed: next.length !== list.length, removed: list.length - next.length };
}

export function localDateTimeToMs(dateKey, time) {
  const key = normalizeSchedulerDateKey(dateKey);
  if (!key) return null;
  // Blocks may end exactly at midnight; normalizeLocalTime rejects 24:00, so
  // resolve it as 00:00 on the following local calendar day.
  const rawTime = String(time || "").trim();
  const isDayEnd = rawTime === "24:00";
  const t = isDayEnd ? "00:00" : normalizeSchedulerTime(rawTime);
  if (!t) return null;
  const [y, mo, d] = key.split("-").map(Number);
  const [h, m] = t.split(":").map(Number);
  const dt = new Date(y, mo - 1, d + (isDayEnd ? 1 : 0), h, m, 0, 0);
  const ms = dt.getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function buildSchedulerTimeEntry(block) {
  const normalized = normalizeSchedulerBlock(block);
  if (!normalized || !isFocusBlock(normalized)) return null;
  const startedAt = localDateTimeToMs(normalized.dateKey, normalized.startTime);
  const endMinutes = minutesFromTime(normalized.startTime) + normalized.durationMinutes;
  const endedAt = localDateTimeToMs(normalized.dateKey, timeFromMinutes(endMinutes));
  const id = schedulerEntryIdForBlock(normalized.id);
  if (!id) return null;
  return {
    id,
    minutes: normalized.durationMinutes,
    startedAt: Number.isFinite(startedAt) ? startedAt : null,
    endedAt: Number.isFinite(endedAt) ? endedAt : null,
    dateKey: normalized.dateKey,
    source: "scheduler",
    schedulerBlockId: normalized.id
  };
}

export function upsertSchedulerTimeEntry(entries = [], block) {
  const entry = buildSchedulerTimeEntry(block);
  const list = Array.isArray(entries) ? entries.slice() : [];
  if (!entry) return { entries: list, changed: false, entry: null };
  const existingIndex = list.findIndex((item) => item
    && item.source === "scheduler"
    && (item.id === entry.id || String(item.schedulerBlockId || "") === entry.schedulerBlockId));
  if (existingIndex >= 0) return { entries: list, changed: false, entry: list[existingIndex] };
  list.push(entry);
  return { entries: list, changed: true, entry };
}

export function removeSchedulerTimeEntry(entries = [], blockId) {
  const id = String(blockId || "").trim();
  const list = Array.isArray(entries) ? entries : [];
  if (!id) return { entries: list.slice(), changed: false, removed: 0 };
  const next = list.filter((item) => !(item && item.source === "scheduler" && String(item.schedulerBlockId || "") === id));
  return { entries: next, changed: next.length !== list.length, removed: list.length - next.length };
}

export function removeSchedulerTimeEntriesForBlocks(entries = [], blockIds = []) {
  const ids = new Set((Array.isArray(blockIds) ? blockIds : []).map((v) => String(v || "").trim()).filter(Boolean));
  const list = Array.isArray(entries) ? entries : [];
  if (!ids.size) return { entries: list.slice(), changed: false, removed: 0 };
  const next = list.filter((item) => !(item && item.source === "scheduler" && ids.has(String(item.schedulerBlockId || ""))));
  return { entries: next, changed: next.length !== list.length, removed: list.length - next.length };
}

export function getSchedulerBlocks(value = {}) {
  if (Array.isArray(value)) return normalizeSchedulerBlocks(value);
  return normalizeSchedulerBlocks(value?.schedulerBlocks);
}

export function getFocusBlocks(value = {}, { dateKey = "" } = {}) {
  const key = normalizeSchedulerDateKey(dateKey);
  return getSchedulerBlocks(value).filter((block) => isFocusBlock(block) && (!key || block.dateKey === key));
}

export function countFocusBlocks(value = {}, { dateKey = "", doneOnly = false } = {}) {
  return getFocusBlocks(value, { dateKey }).filter((block) => !doneOnly || block.done === true).length;
}

export function sessionProgress(item = {}, { dateKey = "" } = {}) {
  const intent = normalizeSchedulerIntent(item?.schedulerIntent);
  const targetSessions = intent?.targetSessions ?? 0;
  const focusBlocks = getFocusBlocks(item, { dateKey });
  const plannedSessions = focusBlocks.length;
  const doneBlockSessions = focusBlocks.filter((block) => block.done === true).length;
  // Logged sessions are scheduler time entries with no matching focus block.
  // They count as done progress but are not double-counted against done blocks.
  const key = normalizeSchedulerDateKey(dateKey);
  const blockIds = new Set(focusBlocks.map((b) => b.id));
  const logs = schedulerLogEntries(item?.timeEntries || [], { dateKey: key || "" });
  const loggedSessions = logs.filter((entry) => {
    const bid = String(entry.schedulerBlockId || "");
    // ignore entries that correspond to real blocks (shouldn't happen for log: ids, but be safe)
    if (bid.startsWith("log:")) return true;
    return !blockIds.has(bid);
  }).length;
  const doneSessions = doneBlockSessions + loggedSessions;
  const remainingSessions = Math.max(0, targetSessions - plannedSessions - loggedSessions);
  return {
    targetSessions,
    plannedSessions,
    doneBlockSessions,
    loggedSessions,
    doneSessions,
    remainingSessions,
    hasTarget: targetSessions > 0,
    complete: targetSessions > 0 ? doneSessions >= targetSessions : false
  };
}

export function upcomingFocusSessions(items = [], { fromDateKey = toDateKey(), limit = 20 } = {}) {
  const from = normalizeSchedulerDateKey(fromDateKey) || toDateKey();
  const out = [];
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== "object") continue;
    for (const block of getFocusBlocks(item)) {
      if (block.dateKey < from) continue;
      out.push({
        itemId: String(item.id || ""),
        itemType: String(item.type || (item.recurrence ? "commitment" : "task")),
        title: String(item.title || "").trim() || "Untitled",
        objectiveId: String(item.objectiveId || "").trim(),
        block
      });
    }
  }
  out.sort((a, b) => a.block.dateKey.localeCompare(b.block.dateKey)
    || a.block.startTime.localeCompare(b.block.startTime)
    || String(a.title).localeCompare(String(b.title)));
  return out.slice(0, Math.max(0, Math.floor(Number(limit) || 20)));
}

export function isFixedTimeCommitment(commitment = {}) {
  const recurrence = commitment?.recurrence || {};
  const start = normalizeSchedulerTime(recurrence.startTime);
  const end = normalizeSchedulerTime(recurrence.endTime);
  return !!(start || end);
}

export function isFixedTimeTaskSlot(task = {}) {
  const startTime = normalizeSchedulerTime(task?.fixedStartTime) || normalizeSchedulerTime(String(task?.fixedStart || "").slice(11, 16));
  const endTime = normalizeSchedulerTime(task?.fixedEndTime) || normalizeSchedulerTime(String(task?.fixedEnd || "").slice(11, 16));
  return !!(startTime || endTime);
}

export function separateFixedAndFlexible({ tasks = [], commitments = [], todayKey = toDateKey() } = {}) {
  const key = normalizeSchedulerDateKey(todayKey) || toDateKey();
  const fixedTasks = (Array.isArray(tasks) ? tasks : []).filter((task) => isFixedTimeTaskSlot(task));
  const flexibleTasks = (Array.isArray(tasks) ? tasks : []).filter((task) => !isFixedTimeTaskSlot(task));
  const due = commitmentsDueOn(Array.isArray(commitments) ? commitments : [], key);
  const fixedCommitments = due.filter((c) => isFixedTimeCommitment(c));
  const flexibleCommitmentOccurrences = due.filter((c) => !isFixedTimeCommitment(c)).map((commitment) => ({
    kind: "commitment-occurrence",
    id: `${String(commitment.id || "")}:${key}`,
    commitmentId: String(commitment.id || ""),
    dateKey: key,
    title: String(commitment.title || "").trim() || "Untitled commitment",
    objectiveId: String(commitment.objectiveId || "").trim(),
    commitment
  }));
  return { fixedTasks, flexibleTasks, fixedCommitments, flexibleCommitmentOccurrences };
}
