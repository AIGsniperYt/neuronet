// Place finite Scheduler learning sessions inside explicitly permitted clock-time intervals.
// This is a placement layer only: it never invents availability or splits a session.

export const SCHEDULER_SESSION_PLACEMENT_POLICY_VERSION = 2;

/** Build the owned portion of the dated timeline from confirmed day snapshots. */
export function buildSchedulerOwnedTimeline({ days = [], placements = [], recoveryBreaks = [], timeZone = null } = {}) {
  if (!Array.isArray(days) || !Array.isArray(placements) || !Array.isArray(recoveryBreaks)) {
    throw new TypeError("days, placements and recoveryBreaks must be arrays.");
  }
  const rows = [
    ...placements.map((item) => ({ type: "work", ...item })),
    ...recoveryBreaks.map((item) => ({ type: "recovery", ...item }))
  ];
  const validRows = rows.map((row) => {
    const startAt = Number(row.startAt);
    const endAt = Number(row.endAt);
    if (!row.dateKey || !Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) {
      throw new TypeError("Every owned timeline row requires a date and positive interval.");
    }
    return { ...row, startAt, endAt, timeZone: row.timeZone || timeZone };
  });
  const dayByKey = new Map();
  for (const day of days) {
    const dayKey = String(day?.dateKey || "");
    if (!dayKey || dayByKey.has(dayKey)) throw new TypeError("Timeline day dates must be present and unique.");
    dayByKey.set(dayKey, day);
  }
  for (const row of validRows) {
    const day = dayByKey.get(row.dateKey);
    if (!day || day.availabilityDeclared !== true || day.availabilityResolutionBlocked === true) {
      throw new RangeError("Placed work and recovery require declared, unblocked availability for their date.");
    }
    const fitsWindow = (day.freeIntervals || []).some((interval) =>
      row.startAt >= Number(interval.startAt) && row.endAt <= Number(interval.endAt)
    );
    if (!fitsWindow) throw new RangeError("Placed work and recovery must fit inside confirmed availability.");
  }
  const timeline = [...validRows];
  for (const day of days) {
    const dayKey = String(day?.dateKey || "");
    if (!dayKey) throw new TypeError("Every timeline day requires a dateKey.");
    const fixed = (Array.isArray(day.fixedEvents) ? day.fixedEvents : [])
      .map((event, index) => {
        const startAt = Number(event?.startAt);
        const endAt = Number(event?.endAt);
        if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) {
          throw new TypeError("Fixed timeline event " + index + " requires a positive interval.");
        }
        return { startAt, endAt, title: event.label || "Fixed event", sourceId: event.sourceId };
      })
      .sort((left, right) => left.startAt - right.startAt);
    const mergedFixed = [];
    for (const event of fixed) {
      const previous = mergedFixed[mergedFixed.length - 1];
      if (previous && event.startAt <= previous.endAt) {
        previous.endAt = Math.max(previous.endAt, event.endAt);
        previous.sourceIds.push(event.sourceId);
        previous.titles.push(event.title);
      } else {
        mergedFixed.push({ startAt: event.startAt, endAt: event.endAt, sourceIds: [event.sourceId], titles: [event.title] });
      }
    }
    for (const event of mergedFixed) timeline.push({
      type: "fixed",
      dateKey: dayKey,
      timeZone: day.timeZone || timeZone,
      startAt: event.startAt,
      endAt: event.endAt,
      durationMs: event.endAt - event.startAt,
      sourceIds: event.sourceIds.filter(Boolean),
      title: [...new Set(event.titles)].join(" / ")
    });
    const occupied = validRows.filter((row) => row.dateKey === dayKey)
      .sort((left, right) => left.startAt - right.startAt);
    for (const interval of Array.isArray(day.freeIntervals) ? day.freeIntervals : []) {
      let cursor = Number(interval.startAt);
      const endAt = Number(interval.endAt);
      if (!Number.isFinite(cursor) || !Number.isFinite(endAt) || endAt <= cursor) continue;
      for (const row of occupied) {
        if (row.endAt <= cursor || row.startAt >= endAt) continue;
        if (row.startAt > cursor) timeline.push({
          type: "unallocated", dateKey: dayKey, timeZone: day.timeZone || timeZone,
          startAt: cursor, endAt: Math.min(row.startAt, endAt),
          durationMs: Math.min(row.startAt, endAt) - cursor,
          windowSourceIds: [...(interval.windowSourceIds || [])]
        });
        cursor = Math.max(cursor, row.endAt);
        if (cursor >= endAt) break;
      }
      if (cursor < endAt) timeline.push({
        type: "unallocated", dateKey: dayKey, timeZone: day.timeZone || timeZone,
        startAt: cursor, endAt, durationMs: endAt - cursor,
        windowSourceIds: [...(interval.windowSourceIds || [])]
      });
    }
  }
  timeline.sort((left, right) => String(left.dateKey).localeCompare(String(right.dateKey)) || left.startAt - right.startAt || left.endAt - right.endAt);
  for (let index = 1; index < timeline.length; index += 1) {
    const previous = timeline[index - 1];
    const current = timeline[index];
    if (previous.dateKey === current.dateKey && current.startAt < previous.endAt) {
      throw new RangeError("Owned Scheduler timeline intervals overlap.");
    }
  }
  return timeline;
}

function finiteTimestamp(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new TypeError(field + " must be a finite non-negative timestamp.");
  }
  return number;
}
function positiveDuration(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}
function stableId(value, field) {
  const result = String(value ?? "").trim();
  if (!result) throw new TypeError(field + " is required.");
  return result;
}

/**
 * Assign whole micro-sessions to the earliest remaining permitted interval
 * that can contain each session in full. Session order is preserved among
 * placed sessions. An unplaceable long session does not consume or erase a
 * shorter later opportunity; it remains explicitly deferred instead.
 *
 * notBeforeAt is used for today's plan so an elapsed part of a declared window
 * cannot be scheduled in the past. Recovery breaks remain advisory.
 */
export function placeSchedulerSessionsInAvailability({
  sessions = [],
  recoveryBreaks = [],
  availabilityDay,
  timeZone,
  notBeforeAt = null
} = {}) {
  if (!Array.isArray(sessions)) throw new TypeError("sessions must be an array.");
  if (!availabilityDay || typeof availabilityDay !== "object" || Array.isArray(availabilityDay)) {
    throw new TypeError("An availabilityDay snapshot is required.");
  }
  const dateKey = stableId(availabilityDay.dateKey, "Availability dateKey");
  const zone = stableId(timeZone, "IANA time zone");
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone }).format(new Date(0));
  } catch {
    throw new TypeError("timeZone must be a recognised IANA time zone.");
  }
  const threshold = notBeforeAt == null ? 0 : finiteTimestamp(notBeforeAt, "notBeforeAt");
  if (!Array.isArray(recoveryBreaks)) throw new TypeError("recoveryBreaks must be an array.");
  const breakBySession = new Map();
  for (const record of recoveryBreaks) {
    const sessionIndex = Number(record?.afterSessionIndex);
    const durationMs = positiveDuration(record?.recommendedDurationMs);
    if (!Number.isSafeInteger(sessionIndex) || sessionIndex < 1 || durationMs === null) {
      throw new TypeError("Every recovery break requires a positive session index and duration.");
    }
    if (breakBySession.has(sessionIndex)) throw new RangeError("A session can have at most one recovery break.");
    breakBySession.set(sessionIndex, { durationMs, reason: String(record.reason || "scheduled-recovery") });
  }

  const deferredFor = (session, reason) => ({
    sessionIndex: Number.isSafeInteger(session?.index) ? session.index : null,
    estimatedStudyMs: positiveDuration(session?.estimatedStudyMs),
    itemIds: Array.isArray(session?.items) ? session.items.map((item) => String(item?.id || "")).filter(Boolean) : [],
    reason
  });

  if (!availabilityDay.availabilityDeclared) {
    return {
      policyVersion: SCHEDULER_SESSION_PLACEMENT_POLICY_VERSION,
      status: "availability-unknown",
      dateKey, timeZone: zone, placements: [],
      deferred: sessions.map((session) => deferredFor(session, "weekly-availability-not-declared")),
      recoveryBreaks: [],
      timeline: []
    };
  }
  if (availabilityDay.availabilityResolutionBlocked) {
    return {
      policyVersion: SCHEDULER_SESSION_PLACEMENT_POLICY_VERSION,
      status: "availability-blocked",
      dateKey, timeZone: zone, placements: [],
      deferred: sessions.map((session) => deferredFor(session, "unresolved-fixed-event-time")),
      recoveryBreaks: [],
      timeline: []
    };
  }

  const intervals = (Array.isArray(availabilityDay.freeIntervals) ? availabilityDay.freeIntervals : [])
    .map((interval, index) => {
      const startAt = finiteTimestamp(interval?.startAt, "freeIntervals[" + index + "].startAt");
      const endAt = finiteTimestamp(interval?.endAt, "freeIntervals[" + index + "].endAt");
      if (endAt <= startAt) throw new RangeError("Every free interval must end after it starts.");
      return {
        startAt: Math.max(startAt, threshold),
        endAt,
        windowSourceIds: [...new Set((Array.isArray(interval?.windowSourceIds) ? interval.windowSourceIds : []).map(String).filter(Boolean))]
      };
    })
    .filter((interval) => interval.endAt > interval.startAt)
    .sort((left, right) => left.startAt - right.startAt || left.endAt - right.endAt);

  for (let index = 1; index < intervals.length; index += 1) {
    if (intervals[index].startAt < intervals[index - 1].endAt) {
      throw new RangeError("Free availability intervals must not overlap.");
    }
  }

  const placements = [];
  const deferred = [];
  const placedRecoveryBreaks = [];
  let earliestIntervalIndex = 0;
  let nextAvailableAt = intervals[0]?.startAt ?? null;

  for (const session of sessions) {
    const durationMs = positiveDuration(session?.estimatedStudyMs);
    if (durationMs === null) {
      deferred.push(deferredFor(session, "session-duration-is-not-trustworthy"));
      continue;
    }
    const sessionIndex = Number.isSafeInteger(session?.index) ? session.index : placements.length + deferred.length + 1;
    let placed = false;
    let recoveryBlocked = false;
    for (let intervalIndex = earliestIntervalIndex; intervalIndex < intervals.length; intervalIndex += 1) {
      const interval = intervals[intervalIndex];
      const startAt = Math.max(interval.startAt, intervalIndex === earliestIntervalIndex ? (nextAvailableAt ?? interval.startAt) : interval.startAt);
      const endAt = startAt + durationMs;
      const recovery = breakBySession.get(sessionIndex);
      const recoveryEndAt = endAt + (recovery?.durationMs || 0);
      if (recovery && endAt <= interval.endAt && recoveryEndAt > interval.endAt) recoveryBlocked = true;
      if (recoveryEndAt > interval.endAt) continue;
      placements.push({
        sessionIndex, dateKey, timeZone: zone, startAt, endAt, durationMs,
        itemIds: Array.isArray(session.items) ? session.items.map((item) => String(item?.id || "")).filter(Boolean) : [],
        windowSourceIds: [...interval.windowSourceIds]
      });
      earliestIntervalIndex = intervalIndex;
      nextAvailableAt = recoveryEndAt;
      if (recovery) placedRecoveryBreaks.push({
        afterSessionIndex: sessionIndex,
        dateKey,
        timeZone: zone,
        startAt: endAt,
        endAt: recoveryEndAt,
        durationMs: recovery.durationMs,
        reason: recovery.reason,
        windowSourceIds: [...interval.windowSourceIds]
      });
      placed = true;
      break;
    }
    if (!placed) {
      deferred.push(deferredFor(session, recoveryBlocked
        ? "session-and-required-recovery-do-not-fit-one-permitted-window"
        : intervals.length ? "no-contiguous-window-long-enough" : "no-remaining-permitted-window"));
    }
  }

  return {
    policyVersion: SCHEDULER_SESSION_PLACEMENT_POLICY_VERSION,
    status: deferred.length ? placements.length ? "partially-placed" : "none-placed" : "all-placed",
    dateKey,
    timeZone: zone,
    placements,
    deferred,
    recoveryBreaks: placedRecoveryBreaks,
    timeline: [
      ...placements.map((row) => ({ type: "work", ...row })),
      ...placedRecoveryBreaks.map((row) => ({ type: "recovery", ...row }))
    ].sort((left, right) => left.startAt - right.startAt || left.endAt - right.endAt)
  };
}

