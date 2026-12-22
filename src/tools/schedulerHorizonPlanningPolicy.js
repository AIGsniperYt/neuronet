// Date-specific rolling Scheduler plans over explicit learner availability.
import { SCHEDULER_REPLAN_TRIGGER_POLICY_VERSION } from "./schedulerReplanTriggerPolicy.js";
import { SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION, SCHEDULER_SOURCE_WATERMARK_STORES } from "./schedulerSourceWatermarkPolicy.js";

export const SCHEDULER_HORIZON_PLANNING_POLICY_VERSION = 1;

function dateKey(value) {
  const key = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) ||
      Number.isNaN(Date.parse(key + "T00:00:00Z")) ||
      new Date(Date.parse(key + "T00:00:00Z")).toISOString().slice(0, 10) !== key) {
    throw new TypeError("Every horizon day requires a valid YYYY-MM-DD dateKey.");
  }
  return key;
}

function itemIds(session) {
  return [...new Set((Array.isArray(session?.items) ? session.items : [])
    .map((item) => String(item?.id || "").trim()).filter(Boolean))];
}

/**
 * Build each future date from its own source/evidence snapshot and workload
 * envelope. The caller supplies the actual day planner and slot allocator so
 * this policy owns only horizon sequencing, de-duplication and provenance.
 *
 * Items are reserved for a later date only after a whole session obtains a
 * real contiguous slot. An unplaceable session remains eligible on later days.
 */
export function buildSchedulerHorizonDayPlans({
  days = [],
  todayDateKey,
  initiallyAssignedItemIds = [],
  startSessionIndex = 1,
  buildDayPlan,
  placeDaySessions
} = {}) {
  const today = dateKey(todayDateKey);
  if (!Array.isArray(days)) throw new TypeError("days must be an array.");
  if (typeof buildDayPlan !== "function" || typeof placeDaySessions !== "function") {
    throw new TypeError("buildDayPlan and placeDaySessions callbacks are required.");
  }
  if (!Number.isSafeInteger(startSessionIndex) || startSessionIndex < 1) {
    throw new TypeError("startSessionIndex must be a positive safe integer.");
  }

  const orderedDays = days.map((day) => ({
    ...day,
    dateKey: dateKey(day?.dateKey)
  })).sort((left, right) => left.dateKey.localeCompare(right.dateKey));
  const dateKeys = orderedDays.map((day) => day.dateKey);
  if (new Set(dateKeys).size !== dateKeys.length) {
    throw new RangeError("Horizon planning requires unique local dates.");
  }

  const assigned = new Set((Array.isArray(initiallyAssignedItemIds) ? initiallyAssignedItemIds : [])
    .map((id) => String(id || "").trim()).filter(Boolean));
  const entries = [];
  const dayPlans = [];
  const daySummaries = [];
  const deferred = [];
  const breaks = [];
  const recoveryBreaks = [];
  let nextSessionIndex = startSessionIndex;

  for (const day of orderedDays) {
    if (day.dateKey <= today) continue;
    if (day.availabilityDeclared !== true) {
      daySummaries.push({ dateKey: day.dateKey, status: "availability-unknown", plannedSessionCount: 0, placedSessionCount: 0 });
      continue;
    }
    if (day.availabilityResolutionBlocked === true) {
      daySummaries.push({ dateKey: day.dateKey, status: "availability-blocked", plannedSessionCount: 0, placedSessionCount: 0 });
      continue;
    }
    if (!(Number(day.hardAvailableMs) > 0)) {
      daySummaries.push({ dateKey: day.dateKey, status: "no-permitted-time", plannedSessionCount: 0, placedSessionCount: 0 });
      continue;
    }

    const excludedItemIds = [...assigned].sort();
    const dayPlan = buildDayPlan({ day, excludedItemIds });
    if (!dayPlan || typeof dayPlan !== "object" || !Array.isArray(dayPlan.sessions)) {
      throw new TypeError("Each future day planner must return a plan with a sessions array.");
    }
    const placement = placeDaySessions({ day, dayPlan, sessions: dayPlan.sessions });
    if (!placement || !Array.isArray(placement.placements) || !Array.isArray(placement.deferred)) {
      throw new TypeError("The day placement callback must return placements and deferred arrays.");
    }
    dayPlan.sessionPlacement = placement;
    dayPlan.availabilityDay = day;
    dayPlan.horizonExcludedItemIds = [...excludedItemIds];
    dayPlans.push({ day, dayPlan, placement });
    const sourceIndexes = new Set();
    for (const sourceSession of dayPlan.sessions) {
      if (!Number.isSafeInteger(sourceSession?.index) || sourceSession.index < 1) {
        throw new TypeError("Every planned future session requires a positive unique index.");
      }
      if (sourceIndexes.has(sourceSession.index)) {
        throw new RangeError("A future day plan repeated a session index.");
      }
      sourceIndexes.add(sourceSession.index);
    }
    const placementByIndex = new Map();
    for (const row of placement.placements) {
      if (!sourceIndexes.has(row?.sessionIndex) || placementByIndex.has(row.sessionIndex)) {
        throw new RangeError("A future-day placement must reference one unique planned session.");
      }
      const startAt = Number(row.startAt);
      const endAt = Number(row.endAt);
      if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) {
        throw new TypeError("Every future-day slot must have a finite positive interval.");
      }
      const sourceSession = dayPlan.sessions.find((candidate) => candidate.index === row.sessionIndex);
      const expectedDuration = Number(sourceSession?.estimatedStudyMs);
      if (Number.isFinite(expectedDuration) && expectedDuration > 0 && endAt - startAt !== expectedDuration) {
        throw new RangeError("A future-day slot must match its session's estimated duration.");
      }
      if (row.dateKey && row.dateKey !== day.dateKey) {
        throw new RangeError("A future-day slot must use the same local date as its plan.");
      }
      const fitsOneWindow = (day.freeIntervals || []).some((interval) =>
        startAt >= Number(interval.startAt) && endAt <= Number(interval.endAt)
      );
      if (!fitsOneWindow) {
        throw new RangeError("A future-day slot must fit inside one confirmed free interval.");
      }
      placementByIndex.set(row.sessionIndex, row);
    }
    const sortedSlots = [...placement.placements].sort((left, right) => left.startAt - right.startAt);
    for (let i = 1; i < sortedSlots.length; i += 1) {
      if (Number(sortedSlots[i].startAt) < Number(sortedSlots[i - 1].endAt)) {
        throw new RangeError("Future-day session slots must not overlap.");
      }
    }
    const deferredByIndex = new Map();
    for (const row of placement.deferred) {
      if (!sourceIndexes.has(row?.sessionIndex) || deferredByIndex.has(row.sessionIndex)) {
        throw new RangeError("A future-day deferral must reference one unique planned session.");
      }
      if (placementByIndex.has(row.sessionIndex)) {
        throw new RangeError("A planned session cannot be both placed and deferred.");
      }
      deferredByIndex.set(row.sessionIndex, row);
    }
    const plannedSessionCount = dayPlan.sessions.length;
    let placedSessionCount = 0;
    let placedStudyMs = 0;
    const remappedSessionIndexes = new Map();
    const plannedItemIds = new Set();

    for (const sourceSession of dayPlan.sessions) {
      const sourceIndex = sourceSession.index;
      const slot = placementByIndex.get(sourceIndex);
      const ids = itemIds(sourceSession);
      if (!ids.length) throw new TypeError("Every planned future session must contain stable item IDs.");
      const duplicateWithinDay = ids.find((id) => plannedItemIds.has(id));
      if (duplicateWithinDay) {
        throw new RangeError("Future day planner repeated an item within the same date: " + duplicateWithinDay);
      }
      ids.forEach((id) => plannedItemIds.add(id));
      const duplicate = ids.find((id) => assigned.has(id));
      if (duplicate) {
        throw new RangeError("Future day planner repeated an item already assigned earlier: " + duplicate);
      }
      if (!slot) {
        const reason = deferredByIndex.get(sourceIndex)?.reason || "no-contiguous-window-long-enough";
        deferred.push({
          dateKey: day.dateKey,
          sourceSessionIndex: sourceIndex,
          itemIds: ids,
          estimatedStudyMs: Number(sourceSession.estimatedStudyMs) || null,
          reason
        });
        continue;
      }
      ids.forEach((id) => assigned.add(id));
      const sessionIndex = nextSessionIndex++;
      const session = { ...sourceSession, index: sessionIndex, scheduledDateKey: day.dateKey };
      const sessionPlacement = { ...slot, sessionIndex, dateKey: day.dateKey };
      entries.push({
        session,
        placement: sessionPlacement,
        day,
        dayPlan,
        sourceSessionIndex: sourceIndex
      });
      remappedSessionIndexes.set(sourceIndex, sessionIndex);
      placedSessionCount += 1;
      placedStudyMs += Number(sourceSession.estimatedStudyMs) || 0;
    }

    for (const breakRecord of Array.isArray(dayPlan.breaks) ? dayPlan.breaks : []) {
      const remappedAfter = remappedSessionIndexes.get(breakRecord.afterSessionIndex);
      if (remappedAfter != null) {
        breaks.push({ ...breakRecord, afterSessionIndex: remappedAfter, dateKey: day.dateKey });
      }
    }
    for (const recovery of Array.isArray(placement.recoveryBreaks) ? placement.recoveryBreaks : []) {
      const remappedAfter = remappedSessionIndexes.get(recovery.afterSessionIndex);
      const startAt = Number(recovery.startAt);
      const endAt = Number(recovery.endAt);
      if (remappedAfter == null || !Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) {
        throw new RangeError("A placed recovery interval must follow a placed session and have a positive interval.");
      }
      const fitsWindow = (day.freeIntervals || []).some((interval) =>
        startAt >= Number(interval.startAt) && endAt <= Number(interval.endAt)
      );
      if (!fitsWindow) throw new RangeError("A placed recovery interval must fit inside confirmed availability.");
      recoveryBreaks.push({ ...recovery, afterSessionIndex: remappedAfter, dateKey: day.dateKey });
    }

    daySummaries.push({
      dateKey: day.dateKey,
      status: plannedSessionCount === 0
        ? Array.isArray(dayPlan.unestimated) && dayPlan.unestimated.length ? "unestimated-only" : "no-sessions"
        : placement.deferred.length
          ? placedSessionCount ? "partially-placed" : "none-placed"
          : "all-placed",
      hardAvailableMs: Number(day.hardAvailableMs),
      dailyStudyBudgetMs: Number(dayPlan.dailyStudyBudgetMs) || 0,
      selectedWorkloadTargetMs: Number(dayPlan.selectedWorkloadTargetMs) || 0,
      candidateCounts: dayPlan.candidateCounts ? { ...dayPlan.candidateCounts } : null,
      workloadEnvelope: dayPlan.workloadEnvelope ? {
        policyVersion: dayPlan.workloadEnvelope.policyVersion,
        essentialDemandMs: dayPlan.workloadEnvelope.essentialDemandMs,
        essentialFloorMs: dayPlan.workloadEnvelope.essentialFloorMs,
        unmetEssentialMs: dayPlan.workloadEnvelope.unmetEssentialMs,
        recommendedTargetMs: dayPlan.workloadEnvelope.recommendedTargetMs,
        optionalStretchTargetMs: dayPlan.workloadEnvelope.optionalStretchTargetMs,
        optionalStretchAvailable: dayPlan.workloadEnvelope.optionalStretchAvailable,
        remainingUsefulDemandMs: dayPlan.workloadEnvelope.remainingUsefulDemandMs,
        unestimatedCandidateCount: dayPlan.workloadEnvelope.unestimatedCandidateCount
      } : null,
      plannedSessionCount,
      placedSessionCount,
      placedStudyMs,
      unestimatedCount: Array.isArray(dayPlan.unestimated) ? dayPlan.unestimated.length : 0
    });
  }

  return {
    policyVersion: SCHEDULER_HORIZON_PLANNING_POLICY_VERSION,
    todayDateKey: today,
    entries,
    dayPlans,
    daySummaries,
    deferred,
    breaks,
    recoveryBreaks,
    assignedItemIds: [...assigned].sort(),
    nextSessionIndex
  };
}

/**
 * Create a compact immutable revision record for the complete planning run.
 * The scheduler stores this once on the first session in the revision; all
 * sibling sessions store the same revision reference. Session context is
 * already append-only and synced, avoiding a new cloud collection/schema.
 */
export function createSchedulerPlanRevisionManifest({
  id,
  revisionNumber,
  seriesKey,
  subjectId,
  subjectKey,
  createdAt,
  todayDateKey,
  horizonEndDateKey,
  timeZone,
  planningPolicyVersion = SCHEDULER_HORIZON_PLANNING_POLICY_VERSION,
  availabilityPolicyVersion = null,
  activityMode = "both",
  examMode = "mixed",
  status = "planned",
  daySummaries = [],
  dayPlans = [],
  sessions = [],
  deferred = [],
  unestimated = [],
  revisionReservations = null,
  replanTriggers = [],
  sourceWatermarks = null,
  policyVersions = {}
} = {}) {
  const required = (value, field) => {
    const text = String(value ?? "").trim();
    if (!text) throw new TypeError(field + " is required.");
    return text;
  };
  const recordId = required(id, "Revision ID");
  const series = required(seriesKey, "Revision series key");
  const subject = required(subjectId, "Subject ID");
  const subjectName = required(subjectKey, "Subject key");
  const timezone = required(timeZone, "IANA time zone");
  const planningVersion = Number(planningPolicyVersion);
  if (!Number.isSafeInteger(planningVersion) || planningVersion < 1) {
    throw new TypeError("Planning policy version must be a positive safe integer.");
  }
  const availabilityVersion = availabilityPolicyVersion == null ? null : Number(availabilityPolicyVersion);
  if (availabilityVersion != null &&
      (!Number.isSafeInteger(availabilityVersion) || availabilityVersion < 1)) {
    throw new TypeError("Availability policy version must be a positive safe integer or null.");
  }
  const fromDate = dateKey(todayDateKey);
  const toDate = dateKey(horizonEndDateKey);
  if (toDate < fromDate) throw new RangeError("Revision horizon end cannot precede its start.");
  if (!Number.isSafeInteger(revisionNumber) || revisionNumber < 1) {
    throw new TypeError("Revision number must be a positive safe integer.");
  }
  if (!Number.isFinite(Number(createdAt)) || Number(createdAt) < 0) {
    throw new TypeError("Revision creation time must be finite and non-negative.");
  }
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: timezone }).format(new Date(0));
  } catch {
    throw new TypeError("Revision time zone must be a recognised IANA time zone.");
  }
  if (!Array.isArray(daySummaries) || !Array.isArray(dayPlans) || !Array.isArray(sessions) ||
      !Array.isArray(deferred) || !Array.isArray(unestimated)) {
    throw new TypeError("Revision day plans, sessions and deferred lists must be arrays.");
  }

  const seenDayPlanDates = new Set();
  const normalizedDayPlans = dayPlans.map((entry) => {
    const plannedDate = dateKey(entry?.dateKey);
    if (plannedDate < fromDate || plannedDate > toDate) {
      throw new RangeError("A day-plan snapshot must be inside the declared horizon.");
    }
    if (seenDayPlanDates.has(plannedDate)) {
      throw new RangeError("A plan revision cannot repeat a day-plan date.");
    }
    seenDayPlanDates.add(plannedDate);
    return JSON.parse(JSON.stringify({ ...entry, dateKey: plannedDate }));
  });

  const dayPlanByDate = new Map(normalizedDayPlans.map((entry) => [entry.dateKey, entry]));
  const seenSessionIds = new Set();
  const seenSessionIndexes = new Set();
  const seenItemIds = new Set();
  const slotsByDate = new Map();
  const normalizedSessions = sessions.map((entry) => {
    const sessionId = required(entry?.sessionId, "Revision session ID");
    if (seenSessionIds.has(sessionId)) throw new RangeError("Revision contains a duplicate session ID.");
    seenSessionIds.add(sessionId);
    const sessionIndex = Number(entry.sessionIndex);
    if (!Number.isSafeInteger(sessionIndex) || sessionIndex < 1) {
      throw new TypeError("Every revision session requires a positive index.");
    }
    if (seenSessionIndexes.has(sessionIndex)) {
      throw new RangeError("Revision contains a duplicate session index.");
    }
    seenSessionIndexes.add(sessionIndex);
    const date = dateKey(entry.dateKey);
    if (date < fromDate || date > toDate) {
      throw new RangeError("A revision session date must be inside the declared horizon.");
    }
    const rawItemIds = (Array.isArray(entry.itemIds) ? entry.itemIds : [])
      .map((value) => String(value ?? "").trim()).filter(Boolean);
    if (new Set(rawItemIds).size !== rawItemIds.length) {
      throw new RangeError("A revision session cannot repeat an item ID.");
    }
    const itemIds = [...new Set(rawItemIds
      .map((value) => String(value ?? "").trim()).filter(Boolean))];
    if (!itemIds.length) throw new TypeError("Every revision session requires stable item IDs.");
    for (const itemId of itemIds) {
      if (seenItemIds.has(itemId)) {
        throw new RangeError("A revision cannot assign the same item to multiple sessions: " + itemId);
      }
      seenItemIds.add(itemId);
    }
    const estimatedStudyMs = Number(entry.estimatedStudyMs);
    if (!Number.isFinite(estimatedStudyMs) || estimatedStudyMs <= 0) {
      throw new TypeError("Every revision session requires a positive estimated duration.");
    }
    const slot = entry.slot == null ? null : {
      startAt: Number(entry.slot.startAt),
      endAt: Number(entry.slot.endAt),
      windowSourceIds: [...new Set((entry.slot.windowSourceIds || []).map(String))]
    };
    const recovery = entry.recovery == null ? null : {
      startAt: Number(entry.recovery.startAt),
      endAt: Number(entry.recovery.endAt),
      durationMs: Number(entry.recovery.durationMs),
      reason: required(entry.recovery.reason || "scheduled-recovery", "Recovery reason")
    };
    if (slot && (!Number.isFinite(slot.startAt) || !Number.isFinite(slot.endAt) ||
        slot.endAt <= slot.startAt || slot.endAt - slot.startAt !== estimatedStudyMs)) {
      throw new RangeError("Revision slot must match the whole estimated session duration.");
    }
    if (slot && entry.deferral) {
      throw new RangeError("A revision session cannot be both placed and deferred.");
    }
    if (slot) {
      const dayPlan = dayPlanByDate.get(date);
      const availability = dayPlan?.availability;
      if (!availability?.declared || availability.resolutionBlocked) {
        throw new RangeError("A revision slot requires declared, unblocked availability for its date.");
      }
      const fitsWindow = (availability.freeIntervals || []).some((interval) =>
        slot.startAt >= Number(interval.startAt) && slot.endAt <= Number(interval.endAt)
      );
      if (!fitsWindow) {
        throw new RangeError("A revision slot must fit inside one confirmed availability window.");
      }
      const dateSlots = slotsByDate.get(date) || [];
      dateSlots.push(slot);
      slotsByDate.set(date, dateSlots);
    }
    if (recovery) {
      if (!slot || !Number.isFinite(recovery.startAt) || !Number.isFinite(recovery.endAt) ||
          recovery.startAt !== slot.endAt || recovery.endAt <= recovery.startAt ||
          recovery.endAt - recovery.startAt !== recovery.durationMs) {
        throw new RangeError("A recovery interval must begin at its session end and match its duration.");
      }
      const dayPlan = dayPlanByDate.get(date);
      const fitsWindow = (dayPlan?.availability?.freeIntervals || []).some((interval) =>
        recovery.startAt >= Number(interval.startAt) && recovery.endAt <= Number(interval.endAt)
      );
      if (!fitsWindow) throw new RangeError("A recovery interval must fit inside confirmed availability.");
      const dateSlots = slotsByDate.get(date) || [];
      dateSlots.push(recovery);
      slotsByDate.set(date, dateSlots);
    }
    return {
      sessionId,
      sessionIndex,
      dateKey: date,
      itemIds,
      estimatedStudyMs,
      slot,
      recovery,
      deferral: entry.deferral ? {
        reason: required(entry.deferral.reason, "Session deferral reason")
      } : null
    };
  });

  for (const [date, slots] of slotsByDate) {
    slots.sort((left, right) => left.startAt - right.startAt);
    for (let index = 1; index < slots.length; index += 1) {
      if (slots[index].startAt < slots[index - 1].endAt) {
        throw new RangeError("Revision contains overlapping session slots or occupied timeline intervals on " + date + ".");
      }
    }
  }
  const normalizedDeferred = deferred.map((entry) => {
    const date = dateKey(entry?.dateKey);
    if (date < fromDate || date > toDate) {
      throw new RangeError("A deferred item date must be inside the declared horizon.");
    }
    const itemIds = [...new Set((Array.isArray(entry?.itemIds) ? entry.itemIds : [])
      .map((value) => String(value ?? "").trim()).filter(Boolean))];
    if (!itemIds.length) throw new TypeError("Every deferred entry requires stable item IDs.");
    return {
      ...JSON.parse(JSON.stringify(entry)),
      dateKey: date,
      itemIds,
      reason: required(entry.reason, "Deferred item reason")
    };
  });

  const placedItemIds = new Set(normalizedSessions
    .filter((entry) => entry.slot)
    .flatMap((entry) => entry.itemIds));
  const deferredItemIds = new Set();
  for (const entry of normalizedDeferred) {
    for (const itemId of entry.itemIds) {
      // An unplaced session can legitimately be represented both as a
      // deferred session record and in the plan-wide deferred-work summary.
      // A placed session cannot simultaneously be deferred.
      if (placedItemIds.has(itemId)) {
        throw new RangeError("A revision cannot mark an assigned session item as deferred: " + itemId);
      }
      deferredItemIds.add(itemId);
    }
  }
  const normalizedRevisionReservations = revisionReservations == null ? null : (() => {
    if (!revisionReservations || typeof revisionReservations !== "object" ||
        Array.isArray(revisionReservations)) {
      throw new TypeError("Revision reservations must be an object or null.");
    }
    const reservationPolicyVersion = Number(revisionReservations.policyVersion);
    if (!Number.isSafeInteger(reservationPolicyVersion) || reservationPolicyVersion < 1) {
      throw new TypeError("Revision reservation policy version must be a positive safe integer.");
    }
    if (String(revisionReservations.seriesKey || "") !== series) {
      throw new RangeError("Revision reservations must belong to the current Scheduler series.");
    }
    if (dateKey(revisionReservations.todayDateKey) !== fromDate ||
        dateKey(revisionReservations.horizonEndDateKey) !== toDate) {
      throw new RangeError("Revision reservation dates must match the current plan horizon.");
    }
    const evaluatedAt = Number(revisionReservations.evaluatedAt);
    if (!Number.isFinite(evaluatedAt) || evaluatedAt < 0) {
      throw new TypeError("Revision reservation evaluation time must be finite and non-negative.");
    }
    if (!Array.isArray(revisionReservations.reservations) ||
        !Array.isArray(revisionReservations.reservedItemIds) ||
        !Array.isArray(revisionReservations.conflicts)) {
      throw new TypeError("Revision reservation sessions, item IDs and conflicts must be arrays.");
    }
    const reservationIds = new Set();
    const itemIds = new Set();
    const normalizedReservations = revisionReservations.reservations.map((entry) => {
      const sessionId = required(entry?.sessionId, "Reserved session ID");
      if (reservationIds.has(sessionId)) {
        throw new RangeError("Revision reservations cannot repeat a session ID.");
      }
      reservationIds.add(sessionId);
      const statusValue = required(entry?.status, "Reserved session status");
      if (!["ready", "active", "paused", "completed"].includes(statusValue)) {
        throw new RangeError("Revision reservation has an unsupported session status.");
      }
      const reservationDate = entry.dateKey == null ? null : dateKey(entry.dateKey);
      const sourceItemIds = (Array.isArray(entry.itemIds) ? entry.itemIds : [])
        .map((value) => String(value ?? "").trim()).filter(Boolean);
      if (!sourceItemIds.length || new Set(sourceItemIds).size !== sourceItemIds.length) {
        throw new TypeError("Every revision reservation requires unique stable item IDs.");
      }
      sourceItemIds.forEach((itemId) => itemIds.add(itemId));
      const revisionNumberValue = entry.revisionNumber == null ? null : Number(entry.revisionNumber);
      if (revisionNumberValue != null &&
          (!Number.isSafeInteger(revisionNumberValue) || revisionNumberValue < 1)) {
        throw new TypeError("A reserved source revision number must be a positive safe integer or null.");
      }
      return {
        sessionId,
        revisionId: entry.revisionId == null ? null : String(entry.revisionId),
        revisionNumber: revisionNumberValue,
        status: statusValue,
        dateKey: reservationDate,
        itemIds: sourceItemIds.sort(),
        reason: required(entry.reason, "Revision reservation reason")
      };
    });
    const reservedItemIds = revisionReservations.reservedItemIds
      .map((value) => String(value ?? "").trim()).filter(Boolean);
    if (new Set(reservedItemIds).size !== reservedItemIds.length ||
        reservedItemIds.length !== itemIds.size ||
        reservedItemIds.some((itemId) => !itemIds.has(itemId))) {
      throw new RangeError("Revision reserved item IDs must exactly match the reserved session items.");
    }
    const normalizedConflicts = revisionReservations.conflicts.map((entry) => {
      const itemId = required(entry?.itemId, "Reservation conflict item ID");
      const sessionIds = (Array.isArray(entry.sessionIds) ? entry.sessionIds : [])
        .map((value) => String(value ?? "").trim()).filter(Boolean);
      if (!itemIds.has(itemId) || sessionIds.length < 2 ||
          sessionIds.some((sessionId) => !reservationIds.has(sessionId))) {
        throw new RangeError("A reservation conflict must identify one reserved item and at least two reserved sessions.");
      }
      return { itemId, sessionIds: [...new Set(sessionIds)].sort() };
    });
    const reservedSessionCount = Number(revisionReservations.reservedSessionCount);
    const reservedItemCount = Number(revisionReservations.reservedItemCount);
    if (reservedSessionCount !== normalizedReservations.length ||
        reservedItemCount !== reservedItemIds.length) {
      throw new RangeError("Revision reservation counts must match their saved records.");
    }
    return {
      policyVersion: reservationPolicyVersion,
      seriesKey: series,
      todayDateKey: fromDate,
      horizonEndDateKey: toDate,
      evaluatedAt,
      reservedSessionCount,
      reservedItemCount,
      reservations: normalizedReservations,
      reservedItemIds: [...reservedItemIds].sort(),
      conflicts: normalizedConflicts
    };
  })();
  if (!Array.isArray(replanTriggers)) {
    throw new TypeError("Revision replan triggers must be an array.");
  }
  const normalizedReplanTriggers = replanTriggers.map((entry) => {
    const policyVersion = Number(entry?.policyVersion ?? SCHEDULER_REPLAN_TRIGGER_POLICY_VERSION);
    if (!Number.isSafeInteger(policyVersion) || policyVersion < 1) {
      throw new TypeError("Replan trigger policy version must be a positive safe integer.");
    }
    const occurredAt = Number(entry?.occurredAt);
    if (!Number.isFinite(occurredAt) || occurredAt < 0) {
      throw new TypeError("Replan trigger time must be finite and non-negative.");
    }
    const store = required(entry?.store, "Replan trigger source");
    const type = required(entry?.type, "Replan trigger type");
    const reason = required(entry?.reason, "Replan trigger reason");
    const recordIds = (Array.isArray(entry.recordIds) ? entry.recordIds : [])
      .map((value) => String(value ?? "").trim()).filter(Boolean);
    if (new Set(recordIds).size !== recordIds.length) {
      throw new RangeError("A replan trigger cannot repeat a source record ID.");
    }
    return {
      policyVersion,
      store,
      type,
      reason,
      recordIds: recordIds.sort(),
      remote: entry.remote === true,
      occurredAt
    };
  });
  const normalizedSourceWatermarks = sourceWatermarks == null ? null : (() => {
    if (!sourceWatermarks || typeof sourceWatermarks !== "object" ||
        Array.isArray(sourceWatermarks)) {
      throw new TypeError("Revision source watermarks must be an object or null.");
    }
    const policyVersion = Number(sourceWatermarks.policyVersion);
    if (policyVersion !== SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION) {
      throw new RangeError("Revision source-watermark policy version is unsupported.");
    }
    if (required(sourceWatermarks.subjectId, "Source-watermark subject ID") !== subject) {
      throw new RangeError("Revision source watermarks must belong to the revision subject.");
    }
    const capturedAt = Number(sourceWatermarks.capturedAt);
    if (!Number.isFinite(capturedAt) || capturedAt < 0) {
      throw new TypeError("Source-watermark capture time must be finite and non-negative.");
    }
    if (!Array.isArray(sourceWatermarks.sources)) {
      throw new TypeError("Revision source watermarks require a sources array.");
    }
    const seenStores = new Set();
    const sources = sourceWatermarks.sources.map((entry) => {
      const store = required(entry?.store, "Source-watermark store");
      if (!SCHEDULER_SOURCE_WATERMARK_STORES.includes(store)) {
        throw new RangeError("Revision source watermark store is unsupported: " + store);
      }
      if (seenStores.has(store)) {
        throw new RangeError("Revision source watermarks cannot repeat a store.");
      }
      seenStores.add(store);
      const recordCount = Number(entry.recordCount);
      if (!Number.isSafeInteger(recordCount) || recordCount < 0) {
        throw new TypeError("Source-watermark record count must be a non-negative safe integer.");
      }
      const fingerprint = required(entry.fingerprint, "Source-watermark fingerprint");
      if (!/^[0-9a-f]{16}$/.test(fingerprint)) {
        throw new TypeError("Source-watermark fingerprint must be a 16-character lowercase hexadecimal digest.");
      }
      return { store, recordCount, fingerprint };
    }).sort((left, right) =>
      SCHEDULER_SOURCE_WATERMARK_STORES.indexOf(left.store) -
      SCHEDULER_SOURCE_WATERMARK_STORES.indexOf(right.store)
    );
    if (sources.length !== SCHEDULER_SOURCE_WATERMARK_STORES.length) {
      throw new RangeError("Revision source watermarks must include every supported source store.");
    }
    return {
      policyVersion,
      subjectId: subject,
      capturedAt,
      sources
    };
  })();
  const normalizedUnestimated = JSON.parse(JSON.stringify(unestimated));
  const unestimatedItemIds = new Set();
  for (const entry of normalizedUnestimated) {
    const itemId = String(entry?.id ?? entry?.sourceId ?? "").trim();
    if (!itemId) continue;
    if (seenItemIds.has(itemId)) {
      throw new RangeError("A revision item assigned to a session cannot also be marked unestimated: " + itemId);
    }
    if (deferredItemIds.has(itemId)) {
      throw new RangeError("A revision item cannot be both deferred and unestimated: " + itemId);
    }
    if (unestimatedItemIds.has(itemId)) {
      throw new RangeError("A revision cannot repeat an unestimated item ID: " + itemId);
    }
    unestimatedItemIds.add(itemId);
  }

  return {
    schemaVersion: 1,
    id: recordId,
    seriesKey: series,
    revisionNumber,
    subjectId: subject,
    subjectKey: subjectName,
    createdAt: Number(createdAt),
    todayDateKey: fromDate,
    horizonEndDateKey: toDate,
    timeZone: timezone,
    planningPolicyVersion: planningVersion,
    availabilityPolicyVersion: availabilityVersion,
    activityMode: required(activityMode, "Activity mode"),
    examMode: required(examMode, "Exam mode"),
    status: required(status, "Revision status"),
    policyVersions: { ...policyVersions },
    daySummaries: JSON.parse(JSON.stringify(daySummaries)),
    dayPlans: normalizedDayPlans,
    sessions: normalizedSessions,
    deferred: normalizedDeferred,
    unestimated: normalizedUnestimated,
    revisionReservations: normalizedRevisionReservations,
    replanTriggers: normalizedReplanTriggers,
    sourceWatermarks: normalizedSourceWatermarks
  };
}
