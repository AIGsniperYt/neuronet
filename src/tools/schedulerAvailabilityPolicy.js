import { addDays, weekdayOf } from "./commitmentsModel.js";
import { parseDateOnly } from "./essentialWorkPolicy.js";

export const SCHEDULER_AVAILABILITY_POLICY_VERSION = 1;
export const MAX_SCHEDULER_AVAILABILITY_WINDOWS = 42;
export const MAX_SCHEDULER_FIXED_EVENTS = 500;

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_KEY = /^([01]\d|2[0-3]):([0-5]\d)$/;

function text(value) {
  return value == null ? "" : String(value).trim();
}

export function isValidSchedulerDateKey(value) {
  return parseDateOnly(text(value)) !== null;
}

function assertTimeKey(value, field) {
  const time = text(value);
  if (!TIME_KEY.test(time)) {
    throw new TypeError(field + " must use 24-hour HH:mm format.");
  }
  return time;
}

function assertTimeZone(value) {
  const timeZone = text(value);
  if (!timeZone) throw new TypeError("An explicit IANA time zone is required.");
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone }).format(new Date(0));
  } catch {
    throw new TypeError("The Scheduler time zone is not a recognised IANA zone.");
  }
  return timeZone;
}

function makeId(value, field) {
  const id = text(value);
  if (!id || id.length > 128) {
    throw new TypeError(field + " requires a non-empty ID of at most 128 characters.");
  }
  return id;
}

function normaliseWindow(record, index) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new TypeError("Availability window " + index + " is invalid.");
  }
  const weekday = Number(record.weekday);
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
    throw new TypeError("Availability window weekday must be 0 (Sunday) to 6 (Saturday).");
  }
  const startTime = assertTimeKey(record.startTime, "Availability window startTime");
  const endTime = assertTimeKey(record.endTime, "Availability window endTime");
  if (endTime <= startTime) {
    throw new RangeError("Availability windows must start and end on the same local day, with end after start.");
  }
  return {
    id: makeId(record.id, "Availability window"),
    weekday,
    startTime,
    endTime,
    source: record.source === "demo-default" ? "demo-default" : "learner-declared",
    confirmed: true,
    disambiguation: ["earlier", "later"].includes(record.disambiguation)
      ? record.disambiguation
      : null
  };
}

function normaliseFixedEvent(record, index, defaultTimeZone) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new TypeError("Fixed event " + index + " is invalid.");
  }
  const dateKey = text(record.dateKey);
  if (!isValidSchedulerDateKey(dateKey)) {
    throw new TypeError("Fixed event dateKey must be a valid local YYYY-MM-DD date.");
  }
  const startTime = assertTimeKey(record.startTime, "Fixed event startTime");
  const endTime = assertTimeKey(record.endTime, "Fixed event endTime");
  if (endTime <= startTime) {
    throw new RangeError("Fixed events must start and end on the same local day, with end after start.");
  }
  if (record.confirmed !== true || record.source !== "learner-entered") {
    throw new TypeError("Only explicitly learner-entered and confirmed fixed events may create hard blocks.");
  }
  const timeZone = assertTimeZone(record.timeZone || defaultTimeZone);
  if (timeZone !== defaultTimeZone) {
    throw new TypeError("Fixed event time zone must match the Scheduler availability time zone. Remove or re-enter fixed events after changing the Scheduler time zone.");
  }
  return {
    id: makeId(record.id, "Fixed event"),
    title: text(record.title).slice(0, 160) || "Fixed event",
    dateKey,
    startTime,
    endTime,
    timeZone,
    source: "learner-entered",
    confirmed: true,
    disambiguation: ["earlier", "later"].includes(record.disambiguation)
      ? record.disambiguation
      : null
  };
}

/**
 * Canonical, account-scoped Scheduler time configuration. Availability
 * windows are learner-declared permitted study intervals. Fixed events are
 * learner-confirmed hard blocks. No imported or model-generated item can
 * become a hard block through this contract.
 */
export function normalizeSchedulerAvailability(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("Scheduler availability settings must be an object.");
  }
  const timeZone = assertTimeZone(value.timeZone);
  const windows = Array.isArray(value.weeklyWindows) ? value.weeklyWindows : [];
  const events = Array.isArray(value.fixedEvents) ? value.fixedEvents : [];
  if (windows.length > MAX_SCHEDULER_AVAILABILITY_WINDOWS) {
    throw new RangeError("Scheduler availability supports at most " + MAX_SCHEDULER_AVAILABILITY_WINDOWS + " weekly windows.");
  }
  if (events.length > MAX_SCHEDULER_FIXED_EVENTS) {
    throw new RangeError("Scheduler availability supports at most " + MAX_SCHEDULER_FIXED_EVENTS + " fixed events.");
  }

  const weeklyWindows = windows.map(normaliseWindow);
  const fixedEvents = events.map((event, index) =>
    normaliseFixedEvent(event, index, timeZone)
  );
  const ids = new Set();
  for (const item of [...weeklyWindows, ...fixedEvents]) {
    if (ids.has(item.id)) throw new TypeError("Scheduler availability IDs must be unique.");
    ids.add(item.id);
  }

  return {
    policyVersion: SCHEDULER_AVAILABILITY_POLICY_VERSION,
    timeZone,
    weeklyWindows,
    fixedEvents,
    updatedAt: Number.isFinite(Number(value.updatedAt)) && Number(value.updatedAt) > 0
      ? Number(value.updatedAt)
      : null
  };
}

export function schedulerLocalDateKeyAt(timestamp = Date.now(), timeZone) {
  const value = Number(timestamp);
  if (!Number.isFinite(value)) {
    throw new TypeError("A finite timestamp is required to resolve the Scheduler local date.");
  }
  const zone = assertTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value])
  );
  return values.year + "-" + values.month + "-" + values.day;
}

function localPartsAt(timestamp, timeZone) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(timestamp))
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)])
  );
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second
  };
}

function utcTimestampFromParts(year, month, day, hour = 0, minute = 0, second = 0) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  return date.getTime();
}

function localPartsEqual(left, right) {
  return left.year === right.year &&
    left.month === right.month &&
    left.day === right.day &&
    left.hour === right.hour &&
    left.minute === right.minute &&
    left.second === 0;
}

/**
 * Resolve a wall-clock time in an IANA zone without relying on the machine's
 * own time zone. DST gaps return no match; repeated clock times return two.
 */
export function resolveSchedulerLocalDateTime(dateKey, timeKey, timeZone) {
  if (!isValidSchedulerDateKey(dateKey)) {
    throw new TypeError("A valid local date key is required.");
  }
  const time = assertTimeKey(timeKey, "Local time");
  const zone = assertTimeZone(timeZone);
  const [year, month, day] = dateKey.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const desired = { year, month, day, hour, minute, second: 0 };
  const targetAsUtc = utcTimestampFromParts(year, month, day, hour, minute, 0);
  const offsets = new Set();

  for (let hours = -36; hours <= 36; hours += 3) {
    const sample = targetAsUtc + hours * 60 * 60 * 1000;
    const parts = localPartsAt(sample, zone);
    const representedAsUtc = utcTimestampFromParts(
      parts.year, parts.month, parts.day,
      parts.hour, parts.minute, parts.second
    );
    offsets.add(representedAsUtc - sample);
  }

  const matches = new Set();
  for (const offset of offsets) {
    const candidate = targetAsUtc - offset;
    if (localPartsEqual(localPartsAt(candidate, zone), desired)) {
      matches.add(candidate);
    }
  }
  return [...matches].sort((a, b) => a - b);
}

function resolveInterval(dateKey, startTime, endTime, timeZone, disambiguation, sourceId, label = "") {
  const starts = resolveSchedulerLocalDateTime(dateKey, startTime, timeZone);
  const ends = resolveSchedulerLocalDateTime(dateKey, endTime, timeZone);
  if (!starts.length || !ends.length) {
    return { interval: null, exclusion: { sourceId, reason: "nonexistent-local-time" } };
  }
  if (starts.length > 1 || ends.length > 1) {
    if (!["earlier", "later"].includes(disambiguation)) {
      return { interval: null, exclusion: { sourceId, reason: "ambiguous-local-time-needs-disambiguation" } };
    }
  }
  const choose = (matches) => matches.length === 1
    ? matches[0]
    : disambiguation === "later" ? matches[matches.length - 1] : matches[0];
  const startAt = choose(starts);
  const endAt = choose(ends);
  if (endAt <= startAt) {
    return { interval: null, exclusion: { sourceId, reason: "resolved-end-not-after-start" } };
  }
  return {
    interval: {
      sourceId,
      label: text(label),
      dateKey,
      startTime,
      endTime,
      timeZone,
      startAt,
      endAt,
      durationMs: endAt - startAt
    },
    exclusion: null
  };
}

function mergeIntervals(intervals) {
  const sorted = intervals.slice().sort((a, b) => a.startAt - b.startAt || a.endAt - b.endAt);
  const merged = [];
  for (const interval of sorted) {
    const current = merged[merged.length - 1];
    if (!current || interval.startAt > current.endAt) {
      merged.push({
        startAt: interval.startAt,
        endAt: interval.endAt,
        sourceIds: [interval.sourceId]
      });
    } else {
      current.endAt = Math.max(current.endAt, interval.endAt);
      current.sourceIds.push(interval.sourceId);
    }
  }
  return merged.map((interval) => ({
    ...interval,
    durationMs: interval.endAt - interval.startAt,
    sourceIds: [...new Set(interval.sourceIds)].sort()
  }));
}

function findOverlaps(events) {
  const sorted = events.slice().sort((a, b) => a.startAt - b.startAt);
  const overlaps = [];
  for (let left = 0; left < sorted.length; left += 1) {
    for (let right = left + 1; right < sorted.length; right += 1) {
      if (sorted[right].startAt >= sorted[left].endAt) break;
      overlaps.push({
        leftId: sorted[left].sourceId,
        rightId: sorted[right].sourceId,
        startAt: Math.max(sorted[left].startAt, sorted[right].startAt),
        endAt: Math.min(sorted[left].endAt, sorted[right].endAt)
      });
    }
  }
  return overlaps;
}

function subtractBlocks(windows, blocks) {
  const free = [];
  for (const window of windows) {
    let cursor = window.startAt;
    for (const block of blocks) {
      if (block.endAt <= cursor || block.startAt >= window.endAt) continue;
      if (block.startAt > cursor) {
        free.push({
          startAt: cursor,
          endAt: Math.min(block.startAt, window.endAt),
          windowSourceIds: window.sourceIds
        });
      }
      cursor = Math.max(cursor, block.endAt);
      if (cursor >= window.endAt) break;
    }
    if (cursor < window.endAt) {
      free.push({
        startAt: cursor,
        endAt: window.endAt,
        windowSourceIds: window.sourceIds
      });
    }
  }
  return free.map((interval, index) => ({
    id: "free:" + index,
    ...interval,
    durationMs: interval.endAt - interval.startAt
  }));
}

/**
 * Build a read-only time-availability snapshot. Weekly windows define when
 * study may be placed. Confirmed fixed events subtract from those windows.
 * The result is a hard duration ceiling; actual activity-to-slot placement is
 * a later Scheduler stage.
 */
export function buildSchedulerAvailabilitySnapshot({
  availability = {},
  startDateKey,
  horizonDays = 7
} = {}) {
  if (!isValidSchedulerDateKey(startDateKey)) {
    throw new TypeError("A valid local startDateKey is required.");
  }
  const days = Number(horizonDays);
  if (!Number.isInteger(days) || days < 1 || days > 31) {
    throw new RangeError("Scheduler availability horizon must be 1–31 local days.");
  }
  const config = normalizeSchedulerAvailability(availability);
  const exclusions = [];
  const dayRows = [];

  for (let offset = 0; offset < days; offset += 1) {
    const dateKey = addDays(startDateKey, offset);
    const weekday = weekdayOf(dateKey);
    const windows = [];
    const blocks = [];
    let unresolvedFixedEventCount = 0;
    for (const record of config.weeklyWindows.filter((item) => item.weekday === weekday)) {
      const result = resolveInterval(
        dateKey, record.startTime, record.endTime, config.timeZone,
        record.disambiguation, record.id, "Weekly availability"
      );
      if (result.interval) windows.push(result.interval);
      else exclusions.push({ ...result.exclusion, dateKey, type: "availability-window" });
    }
    for (const record of config.fixedEvents.filter((item) => item.dateKey === dateKey)) {
      const result = resolveInterval(
        record.dateKey, record.startTime, record.endTime, record.timeZone,
        record.disambiguation, record.id, record.title
      );
      if (result.interval) blocks.push(result.interval);
      else {
        unresolvedFixedEventCount += 1;
        exclusions.push({ ...result.exclusion, dateKey, type: "fixed-event" });
      }
    }

    const mergedWindows = mergeIntervals(windows);
    const mergedBlocks = mergeIntervals(blocks);
    const calculatedFreeIntervals = subtractBlocks(mergedWindows, mergedBlocks);
    // A confirmed but unresolved fixed event could overlap any remaining
    // permitted interval. Do not expose any interval as free until the learner
    // corrects the nonexistent/ambiguous local time.
    const availabilityResolutionBlocked = config.weeklyWindows.length > 0 &&
      unresolvedFixedEventCount > 0;
    const freeIntervals = availabilityResolutionBlocked ? [] : calculatedFreeIntervals;
    const windowMs = mergedWindows.reduce((sum, item) => sum + item.durationMs, 0);
    const calculatedFreeMs = freeIntervals.reduce((sum, item) => sum + item.durationMs, 0);
    const freeMs = availabilityResolutionBlocked ? 0 : calculatedFreeMs;
    const blockedWithinAvailabilityMs = availabilityResolutionBlocked
      ? null
      : Math.max(0, windowMs - freeMs);

    dayRows.push({
      dateKey,
      weekday,
      availabilityDeclared: config.weeklyWindows.length > 0,
      windowCount: windows.length,
      fixedEventCount: blocks.length,
      availabilityWindows: windows,
      fixedEvents: blocks,
      overlappingFixedEvents: findOverlaps(blocks),
      freeIntervals,
      availabilityMs: windowMs,
      hardBlockedMs: blockedWithinAvailabilityMs,
      hardAvailableMs: freeMs,
      unresolvedFixedEventCount,
      availabilityResolutionBlocked,
      hasKnownAvailability: config.weeklyWindows.length > 0
    });
  }

  const today = dayRows[0];
  return {
    policyVersion: SCHEDULER_AVAILABILITY_POLICY_VERSION,
    timeZone: config.timeZone,
    startDateKey,
    endDateKey: dayRows[dayRows.length - 1].dateKey,
    horizonDays: days,
    weeklyWindowCount: config.weeklyWindows.length,
    fixedEventCount: config.fixedEvents.length,
    availabilityDeclared: config.weeklyWindows.length > 0,
    today,
    days: dayRows,
    exclusions
  };
}
