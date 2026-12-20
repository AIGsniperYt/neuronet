// Place finite Scheduler learning sessions inside explicitly permitted clock-time intervals.
// This is a placement layer only: it never invents availability or splits a session.

export const SCHEDULER_SESSION_PLACEMENT_POLICY_VERSION = 1;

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
      deferred: sessions.map((session) => deferredFor(session, "weekly-availability-not-declared"))
    };
  }
  if (availabilityDay.availabilityResolutionBlocked) {
    return {
      policyVersion: SCHEDULER_SESSION_PLACEMENT_POLICY_VERSION,
      status: "availability-blocked",
      dateKey, timeZone: zone, placements: [],
      deferred: sessions.map((session) => deferredFor(session, "unresolved-fixed-event-time"))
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
    for (let intervalIndex = earliestIntervalIndex; intervalIndex < intervals.length; intervalIndex += 1) {
      const interval = intervals[intervalIndex];
      const startAt = Math.max(interval.startAt, intervalIndex === earliestIntervalIndex ? (nextAvailableAt ?? interval.startAt) : interval.startAt);
      const endAt = startAt + durationMs;
      if (endAt > interval.endAt) continue;
      placements.push({
        sessionIndex, dateKey, timeZone: zone, startAt, endAt, durationMs,
        itemIds: Array.isArray(session.items) ? session.items.map((item) => String(item?.id || "")).filter(Boolean) : [],
        windowSourceIds: [...interval.windowSourceIds]
      });
      earliestIntervalIndex = intervalIndex;
      nextAvailableAt = endAt;
      placed = true;
      break;
    }
    if (!placed) {
      deferred.push(deferredFor(session, intervals.length ? "no-contiguous-window-long-enough" : "no-remaining-permitted-window"));
    }
  }

  return {
    policyVersion: SCHEDULER_SESSION_PLACEMENT_POLICY_VERSION,
    status: deferred.length ? placements.length ? "partially-placed" : "none-placed" : "all-placed",
    dateKey, timeZone: zone, placements, deferred
  };
}

/**
 * Place today's already-selected finite sessions over the explicit availability
 * horizon. This is carry-over placement, not a generator of extra future work.
 * Each date receives the same current selected daily-budget ceiling, tightened
 * by that date's hard permitted time. Future capacity must be treated as a
 * provisional bound until each day's workload envelope is recomputed.
 */
