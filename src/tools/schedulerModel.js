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
    const autoApply = value.learnedRatio.autoApply === true;
    if (focusMinutes > 0 && samples > 0) learnedRatio = { focusMinutes, breakMinutes: breakMinutesLearned, samples, updatedAt, autoApply };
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

export function defaultWorkingWindow(nowMinutes = 0) {
  const rounded = Math.ceil((Math.max(0, Math.floor(Number(nowMinutes) || 0))) / SCHEDULER_SNAP_MINUTES) * SCHEDULER_SNAP_MINUTES;
  const start = Math.min(SCHEDULER_DAY_MINUTES - SCHEDULER_SNAP_MINUTES, Math.max(8 * 60, rounded));
  const end = 22 * 60;
  return { startMinutes: start, endMinutes: Math.max(start + SCHEDULER_SNAP_MINUTES, end) };
}

export function recommendPomodoroRatio({ effortLevel = "", estimateMinutes = 0 } = {}) {
  const effort = String(effortLevel || "").trim().toLowerCase();
  if (effort === "low" || effort === "easy" || effort === "light") return { focusMinutes: 25, breakMinutes: 5, label: "25/5" };
  if (effort === "high" || effort === "hard" || effort === "heavy") return { focusMinutes: 40, breakMinutes: 10, label: "40/10" };
  const est = Math.floor(Number(estimateMinutes) || 0);
  if (est > 0 && est <= 30) return { focusMinutes: 25, breakMinutes: 5, label: "25/5" };
  if (est >= 120) return { focusMinutes: 40, breakMinutes: 10, label: "40/10" };
  return { focusMinutes: 30, breakMinutes: 5, label: "30/5" };
}

export function nextPomodoroPrompt({ intent = null, effortLevel = "", estimateMinutes = 0 } = {}) {
  const normalized = normalizeSchedulerIntent(intent) || {};
  const recommended = recommendPomodoroRatio({ effortLevel, estimateMinutes });
  const learnedFocus = Number(normalized.learnedRatio?.focusMinutes);
  const learnedBreak = Number(normalized.learnedRatio?.breakMinutes);
  const hasLearned = Number.isFinite(learnedFocus) && learnedFocus > 0 && Number.isFinite(learnedBreak) && learnedBreak >= 0;
  if (hasLearned) {
    const suggested = { focusMinutes: Math.floor(learnedFocus), breakMinutes: Math.floor(learnedBreak), label: `${Math.floor(learnedFocus)}/${Math.floor(learnedBreak)}` };
    if (normalized.learnedRatio?.autoApply === true) {
      return { mode: "auto", recommended, suggested, learned: true };
    }
    return { mode: "reuse", recommended, suggested, learned: true };
  }
  return { mode: "confirm", recommended, suggested: recommended, learned: false };
}

export function collectOccupiedIntervals({ blocks = [], anchors = [], dateKey = toDateKey() } = {}) {
  const key = normalizeSchedulerDateKey(dateKey) || toDateKey();
  const out = [];
  for (const block of Array.isArray(blocks) ? blocks : []) {
    if (!block) continue;
    const bDate = normalizeSchedulerDateKey(block.dateKey);
    if (bDate && bDate !== key) continue;
    const start = minutesFromTime(block.startTime);
    const duration = Math.max(0, Math.floor(Number(block.durationMinutes) || 0));
    const end = start + duration;
    if (Number.isFinite(start) && end > start) out.push({ start, end });
  }
  for (const anchor of Array.isArray(anchors) ? anchors : []) {
    if (!anchor) continue;
    const start = Number(anchor.startMinutes);
    const end = Number(anchor.endMinutes);
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) out.push({ start, end });
  }
  out.sort((a, b) => a.start - b.start || a.end - b.end);
  // merge
  const merged = [];
  for (const item of out) {
    const last = merged[merged.length - 1];
    if (!last || item.start > last.end) merged.push({ ...item });
    else last.end = Math.max(last.end, item.end);
  }
  return merged;
}

export function findFreeGaps({ blocks = [], anchors = [], dateKey = toDateKey(), windowStartMinutes = 0, windowEndMinutes = SCHEDULER_DAY_MINUTES } = {}) {
  const startWindow = Math.max(0, Math.min(SCHEDULER_DAY_MINUTES, Math.floor(Number(windowStartMinutes) || 0)));
  const endWindow = Math.max(startWindow, Math.min(SCHEDULER_DAY_MINUTES, Math.floor(Number(windowEndMinutes) || 0)));
  const occupied = collectOccupiedIntervals({ blocks, anchors, dateKey });
  const gaps = [];
  let cursor = startWindow;
  for (const item of occupied) {
    if (item.end <= startWindow) continue;
    if (item.start >= endWindow) break;
    const s = Math.max(startWindow, item.start);
    const e = Math.min(endWindow, item.end);
    if (s > cursor) gaps.push({ startMinutes: cursor, endMinutes: s });
    cursor = Math.max(cursor, e);
    if (cursor >= endWindow) break;
  }
  if (cursor < endWindow) gaps.push({ startMinutes: cursor, endMinutes: endWindow });
  return gaps.filter((g) => g.endMinutes > g.startMinutes);
}

export function suggestFocusSlots({
  blocks = [],
  anchors = [],
  dateKey = toDateKey(),
  nowMinutes = 0,
  windowStartMinutes,
  windowEndMinutes,
  sessionMinutes = SCHEDULER_DEFAULT_BLOCK_MINUTES,
  breakMinutes = 0,
  count = 1,
  snap = SCHEDULER_SNAP_MINUTES
} = {}) {
  const key = normalizeSchedulerDateKey(dateKey) || toDateKey();
  const win = defaultWorkingWindow(nowMinutes);
  const ws = Number.isFinite(Number(windowStartMinutes)) ? Math.max(0, Math.min(SCHEDULER_DAY_MINUTES, Math.floor(Number(windowStartMinutes)))) : win.startMinutes;
  const we = Number.isFinite(Number(windowEndMinutes)) ? Math.max(ws, Math.min(SCHEDULER_DAY_MINUTES, Math.floor(Number(windowEndMinutes)))) : win.endMinutes;
  const focusDur = Math.max(SCHEDULER_MIN_BLOCK_MINUTES, Math.floor(Number(sessionMinutes) || SCHEDULER_DEFAULT_BLOCK_MINUTES));
  const breakDur = Math.max(0, Math.floor(Number(breakMinutes) || 0));
  const total = Math.max(0, Math.floor(Number(count) || 0));
  const step = Math.max(5, Math.floor(Number(snap) || SCHEDULER_SNAP_MINUTES));
  const occupied = collectOccupiedIntervals({ blocks, anchors, dateKey: key });
  const slots = [];
  let cursor = Math.ceil(ws / step) * step;
  while (slots.length < total && cursor + focusDur <= we) {
    const end = cursor + focusDur;
    const conflict = occupied.some((item) => cursor < item.end && item.start < end) || slots.some((s) => cursor < s.endMinutes && s.startMinutes < end);
    if (!conflict) {
      slots.push({ startMinutes: cursor, endMinutes: end, startTime: timeFromMinutes(cursor), endTime: timeFromMinutes(end), durationMinutes: focusDur, kind: "focus", dateKey: key });
      cursor = end + (breakDur > 0 ? breakDur : 0);
      cursor = Math.ceil(cursor / step) * step;
      // but don't leave huge gaps? no, keep cursor moving forward; gaps handled by conflict checks
      continue;
    }
    // advance to next feasible point
    const blockers = [...occupied, ...slots.map(s => ({start:s.startMinutes,end:s.endMinutes}))].filter((item) => cursor < item.end && item.start < (cursor + focusDur));
    const next = blockers.length ? Math.max(...blockers.map((b) => b.end)) : (cursor + step);
    cursor = Math.max(cursor + step, Math.ceil(next / step) * step);
  }
  return { slots, remaining: Math.max(0, total - slots.length), windowStartMinutes: ws, windowEndMinutes: we };
}

export function buildStretchPlan({
  block = null,
  blocks = [],
  anchors = [],
  dateKey = toDateKey(),
  totalMinutes = 0,
  sessionMinutes = SCHEDULER_DEFAULT_BLOCK_MINUTES,
  breakMinutes = 0,
  snap = SCHEDULER_SNAP_MINUTES
} = {}) {
  const key = normalizeSchedulerDateKey(dateKey) || normalizeSchedulerBlock(block)?.dateKey || toDateKey();
  const base = normalizeSchedulerBlock(block);
  if (!base) return { blocksToAdd: [], breaksToAdd: [], remainingMinutes: Math.max(0, Math.floor(Number(totalMinutes) || 0)), conflict: true };
  const focusDur = Math.max(SCHEDULER_MIN_BLOCK_MINUTES, Math.floor(Number(sessionMinutes) || SCHEDULER_DEFAULT_BLOCK_MINUTES));
  const breakDur = Math.max(0, Math.floor(Number(breakMinutes) || 0));
  const targetTotal = Math.max(focusDur, Math.floor(Number(totalMinutes) || 0));
  const existing = Math.max(0, Math.floor(Number(base.durationMinutes) || 0));
  const extraNeeded = Math.max(0, targetTotal - existing);
  if (extraNeeded <= 0) return { blocksToAdd: [], breaksToAdd: [], remainingMinutes: 0, conflict: false };
  const occupied = collectOccupiedIntervals({ blocks: (Array.isArray(blocks) ? blocks : []).filter((b) => b && b.id !== base.id), anchors, dateKey: key });
  const blocksToAdd = [];
  const breaksToAdd = [];
  let remaining = extraNeeded;
  let cursor = minutesFromTime(base.startTime) + existing;
  const step = Math.max(5, Math.floor(Number(snap) || SCHEDULER_SNAP_MINUTES));
  const endWindow = SCHEDULER_DAY_MINUTES;
  // optionally insert a break before next focus segment
  while (remaining > 0 && cursor < endWindow) {
    let nextStart = cursor;
    if (breakDur > 0) {
      const breakEnd = nextStart + breakDur;
      const breakConflict = occupied.some((item) => nextStart < item.end && item.start < breakEnd) || blocksToAdd.concat(breaksToAdd).some((s) => nextStart < (minutesFromTime(s.startTime) + s.durationMinutes) && minutesFromTime(s.startTime) < breakEnd);
      if (breakConflict) {
        const blockers = [...occupied, ...blocksToAdd.map(s=>({start:minutesFromTime(s.startTime),end:minutesFromTime(s.startTime)+s.durationMinutes})), ...breaksToAdd.map(s=>({start:minutesFromTime(s.startTime),end:minutesFromTime(s.startTime)+s.durationMinutes}))].filter((item) => nextStart < item.end && item.start < breakEnd);
        const next = blockers.length ? Math.max(...blockers.map((b) => b.end)) : (nextStart + step);
        cursor = Math.max(nextStart + step, Math.ceil(next / step) * step);
        continue;
      }
      // place break
      breaksToAdd.push({ startTime: timeFromMinutes(nextStart), durationMinutes: breakDur, kind: "break", dateKey: key });
      nextStart = breakEnd;
    }
    const dur = Math.min(focusDur, remaining);
    const end = nextStart + dur;
    if (end > endWindow) { remaining = remaining; break; }
    const conflict = occupied.some((item) => nextStart < item.end && item.start < end) || blocksToAdd.concat(breaksToAdd).some((s) => nextStart < (minutesFromTime(s.startTime) + s.durationMinutes) && minutesFromTime(s.startTime) < end);
    if (conflict) {
      // rollback dangling break if we just added it
      if (breakDur > 0 && breaksToAdd.length && minutesFromTime(breaksToAdd[breaksToAdd.length-1].startTime) === cursor) {
        breaksToAdd.pop();
      }
      const blockers = [...occupied, ...blocksToAdd.map(s=>({start:minutesFromTime(s.startTime),end:minutesFromTime(s.startTime)+s.durationMinutes})), ...breaksToAdd.map(s=>({start:minutesFromTime(s.startTime),end:minutesFromTime(s.startTime)+s.durationMinutes}))].filter((item) => nextStart < item.end && item.start < end);
      const next = blockers.length ? Math.max(...blockers.map((b) => b.end)) : (nextStart + step);
      cursor = Math.max(cursor + step, Math.ceil(next / step) * step);
      continue;
    }
    blocksToAdd.push({ startTime: timeFromMinutes(nextStart), durationMinutes: dur, kind: "focus", dateKey: key });
    remaining -= dur;
    cursor = end;
  }
  return { blocksToAdd, breaksToAdd, remainingMinutes: Math.max(0, remaining), conflict: remaining > 0 };
}

export function getTimeBand(minutes) {
  const m = Math.max(0, Math.min(1439, Math.floor(Number(minutes) || 0)));
  if (m < 12 * 60) return "morning";
  if (m < 17 * 60) return "afternoon";
  if (m < 21 * 60) return "evening";
  return "night";
}

export function inferHabitTimeBands(observations = [], { minObservations = 3, recentLimit = 20 } = {}) {
  const items = (Array.isArray(observations) ? observations : [])
    .map((o) => {
      const minutes = Number(o?.minutes);
      const at = Number(o?.at || o?.timestamp || 0);
      if (!Number.isFinite(minutes)) return null;
      return { minutes: Math.max(0, Math.min(1439, Math.floor(minutes))), at: Number.isFinite(at) ? at : 0, band: getTimeBand(minutes) };
    })
    .filter(Boolean)
    .sort((a, b) => (b.at - a.at) || (a.minutes - b.minutes))
    .slice(0, Math.max(1, Math.floor(Number(recentLimit) || 20)));
  const counts = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  for (const item of items) counts[item.band] = (counts[item.band] || 0) + 1;
  const total = items.length;
  const ranked = Object.entries(counts).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (total < minObservations || ranked.length === 0) {
    return { band: null, bands: [], total, confident: false, inconsistent: total > 0, counts };
  }
  const top = ranked[0];
  const second = ranked[1] || null;
  const topRatio = top[1] / total;
  if (top[1] >= minObservations && topRatio >= 0.6) {
    return { band: top[0], bands: [top[0]], total, confident: true, inconsistent: false, counts };
  }
  if (second && top[1] >= minObservations && second[1] >= minObservations && (top[1] + second[1]) / total >= 0.75) {
    return { band: null, bands: [top[0], second[0]], total, confident: true, inconsistent: false, counts };
  }
  return { band: null, bands: [], total, confident: false, inconsistent: true, counts };
}

export function applyLearnedRatioOverride(intent = null, { defaultSessionMinutes, breakMinutes } = {}) {
  const current = normalizeSchedulerIntent(intent) || {};
  const next = { ...current };
  if (defaultSessionMinutes !== undefined) next.defaultSessionMinutes = Math.max(5, Math.min(SCHEDULER_DAY_MINUTES, Math.floor(Number(defaultSessionMinutes) || current.defaultSessionMinutes || SCHEDULER_DEFAULT_BLOCK_MINUTES)));
  if (breakMinutes !== undefined) next.breakMinutes = Math.max(0, Math.min(240, Math.floor(Number(breakMinutes) || 0)));
  if (current.learnedRatio) {
    const focusMinutes = Math.max(5, Math.floor(Number(next.defaultSessionMinutes ?? current.learnedRatio.focusMinutes ?? 30)));
    const brk = Math.max(0, Math.floor(Number(next.breakMinutes ?? current.learnedRatio.breakMinutes ?? 0)));
    const changed = focusMinutes !== Number(current.learnedRatio.focusMinutes) || brk !== Number(current.learnedRatio.breakMinutes);
    if (changed) {
      next.learnedRatio = {
        ...current.learnedRatio,
        focusMinutes,
        breakMinutes: brk,
        samples: Math.max(1, Math.floor(Number(current.learnedRatio.samples) || 1)) + 1,
        updatedAt: Date.now(),
        autoApply: current.learnedRatio.autoApply === true
      };
    } else {
      next.learnedRatio = { ...current.learnedRatio };
    }
  }
  return next;
}

export function summarizeRecentFocusByObjective({ tasks = [], commitments = [], objectives = [], fromDateKey = "", toDateKey = "" } = {}) {
  const from = normalizeSchedulerDateKey(fromDateKey) || "";
  const to = normalizeSchedulerDateKey(toDateKey) || "";
  const inRange = (key) => {
    const d = normalizeSchedulerDateKey(key);
    if (!d) return false;
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  };
  const byObjective = new Map();
  const ensure = (id, name, tier) => {
    const key = id || "";
    if (!byObjective.has(key)) byObjective.set(key, { objectiveId: key, objectiveName: name || "Uncategorised", tier: tier || "secondary", plannedSessions: 0, doneSessions: 0, plannedMinutes: 0, doneMinutes: 0 });
    return byObjective.get(key);
  };
  for (const o of Array.isArray(objectives) ? objectives : []) {
    if (!o || !o.id) continue;
    ensure(String(o.id), String(o.name || "Objective"), o.tier === "primary" ? "primary" : "secondary");
  }
  ensure("", "Uncategorised", "secondary");
  const addItem = (item) => {
    const objectiveId = String(item?.objectiveId || "");
    const obj = (objectives || []).find((o) => o && o.id === objectiveId);
    const row = ensure(objectiveId, obj?.name || "Uncategorised", obj?.tier === "primary" ? "primary" : "secondary");
    for (const block of getFocusBlocks(item)) {
      if (!inRange(block.dateKey)) continue;
      row.plannedSessions += 1;
      row.plannedMinutes += Math.max(0, Math.floor(Number(block.durationMinutes) || 0));
      if (block.done === true) {
        row.doneSessions += 1;
        row.doneMinutes += Math.max(0, Math.floor(Number(block.durationMinutes) || 0));
      }
    }
  };
  for (const t of Array.isArray(tasks) ? tasks : []) addItem(t);
  for (const c of Array.isArray(commitments) ? commitments : []) addItem(c);
  return Array.from(byObjective.values());
}

export function sessionLengthCompletionPattern({ tasks = [], commitments = [], minSamplesPerBucket = 3, toDateKey = "" } = {}) {
  const cutoff = normalizeSchedulerDateKey(toDateKey) || todayKeyLocal();
  const buckets = new Map(); // key: duration
  const add = (item) => {
    for (const block of getFocusBlocks(item)) {
      const dateKey = normalizeSchedulerDateKey(block.dateKey);
      if (dateKey && dateKey > cutoff) continue; // ignore future planned blocks
      const dur = Math.max(5, Math.floor(Number(block.durationMinutes) || 0));
      if (!buckets.has(dur)) buckets.set(dur, { minutes: dur, planned: 0, done: 0 });
      const row = buckets.get(dur);
      row.planned += 1;
      if (block.done === true) row.done += 1;
    }
  };
  for (const t of Array.isArray(tasks) ? tasks : []) add(t);
  for (const c of Array.isArray(commitments) ? commitments : []) add(c);
  const rows = Array.from(buckets.values()).map((r) => ({ ...r, rate: r.planned > 0 ? r.done / r.planned : 0 })).filter((r) => r.planned >= minSamplesPerBucket).sort((a,b)=>a.minutes-b.minutes);
  if (rows.length < 2) return { confident: false, betterMinutes: null, worseMinutes: null, rows };
  const best = rows.slice().sort((a,b)=>b.rate-a.rate || b.planned-a.planned || a.minutes-b.minutes)[0];
  const worst = rows.slice().sort((a,b)=>a.rate-b.rate || b.planned-a.planned || a.minutes-b.minutes)[0];
  if (!best || !worst || best.minutes === worst.minutes) return { confident: false, betterMinutes: null, worseMinutes: null, rows };
  if ((best.rate - worst.rate) < 0.25) return { confident: false, betterMinutes: best.minutes, worseMinutes: worst.minutes, rows };
  return { confident: true, betterMinutes: best.minutes, worseMinutes: worst.minutes, rows };
}

export function primaryObjectiveImbalance({ tasks = [], commitments = [], objectives = [], dateKey = "" } = {}) {
  const dk = normalizeSchedulerDateKey(dateKey) || todayKeyLocal();
  const primaryIds = new Set((Array.isArray(objectives) ? objectives : []).filter((o) => o && o.tier === "primary" && o.id).map((o) => String(o.id)));
  let primaryPlanned = 0, primaryDone = 0, otherPlanned = 0, otherDone = 0;
  const count = (item) => {
    const blocks = getFocusBlocks(item).filter((b) => normalizeSchedulerDateKey(b.dateKey) === dk);
    if (!blocks.length) return;
    const isPrimary = primaryIds.has(String(item?.objectiveId || ""));
    for (const b of blocks) {
      if (isPrimary) { primaryPlanned += 1; if (b.done === true) primaryDone += 1; }
      else { otherPlanned += 1; if (b.done === true) otherDone += 1; }
    }
  };
  for (const t of Array.isArray(tasks) ? tasks : []) if (!t?.done) count(t);
  for (const c of Array.isArray(commitments) ? commitments : []) count(c);
  return {
    primaryPlanned, primaryDone, otherPlanned, otherDone,
    primaryHasNoPlan: primaryPlanned === 0 && otherPlanned > 0 && primaryIds.size > 0,
    otherAhead: primaryPlanned > 0 && otherDone > primaryDone && otherPlanned > 0
  };
}
