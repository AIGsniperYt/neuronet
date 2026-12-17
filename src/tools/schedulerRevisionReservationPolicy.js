// Preserve already committed Scheduler work when a learner creates a new plan revision.
export const SCHEDULER_REVISION_RESERVATION_POLICY_VERSION = 1;

function requiredText(value, field) {
  const result = String(value ?? "").trim();
  if (!result) throw new TypeError(field + " is required.");
  return result;
}

function validDateKey(value, field) {
  const key = requiredText(value, field);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    throw new TypeError(field + " must use YYYY-MM-DD.");
  }
  const timestamp = Date.parse(key + "T00:00:00Z");
  if (!Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString().slice(0, 10) !== key) {
    throw new TypeError(field + " must be a real calendar date.");
  }
  return key;
}

function sessionSeriesKey(session, planning) {
  const reference = planning.horizonPlanRevisionRef || planning.horizonPlanRevision;
  if (reference?.seriesKey) return String(reference.seriesKey);
  // Older Scheduler sessions may predate the standalone revision reference.
  // Reconstruct only when all three source fields are explicit.
  const subjectId = String(session?.context?.subjectId || "").trim();
  const activityMode = String(planning.activityMode || "").trim();
  const examMode = String(planning.examMode || "").trim();
  return subjectId && activityMode && examMode
    ? ["scheduler", subjectId, activityMode, examMode].join(":")
    : "";
}

function sessionDateKey(planning) {
  const value = planning.planningInputs?.plannedDateKey ||
    planning.sessionPlacement?.dateKey ||
    null;
  return value == null || value === "" ? null : validDateKey(value, "Session planned date");
}

function stableItemIds(session) {
  return [...new Set((Array.isArray(session?.items) ? session.items : [])
    .map((item) => String(item?.id || "").trim())
    .filter(Boolean))].sort();
}

/**
 * Find earlier sessions that still own a place in the learner's near-term plan.
 *
 * Ready sessions in the active horizon, active/paused sessions wherever they
 * were originally planned, and completed sessions scheduled in the current
 * horizon are preserved. Stopped sessions deliberately release their items:
 * their finite future obligations are projected back into subsequent plans.
 * Missed ready sessions are released so they can be reconsidered.
 */
export function collectSchedulerRevisionReservations({
  sessions = [],
  seriesKey,
  todayDateKey,
  horizonEndDateKey,
  now = Date.now()
} = {}) {
  if (!Array.isArray(sessions)) {
    throw new TypeError("Scheduler sessions must be an array.");
  }
  const series = requiredText(seriesKey, "Scheduler revision series key");
  const today = validDateKey(todayDateKey, "Today date");
  const horizonEnd = validDateKey(horizonEndDateKey, "Horizon end date");
  if (horizonEnd < today) {
    throw new RangeError("Scheduler reservation horizon cannot end before today.");
  }
  const evaluatedAt = Number(now);
  if (!Number.isFinite(evaluatedAt) || evaluatedAt < 0) {
    throw new TypeError("Scheduler reservation time must be finite and non-negative.");
  }

  const reservations = [];
  for (const session of sessions) {
    const planning = session?.context?.planning || {};
    if (sessionSeriesKey(session, planning) !== series) continue;

    const status = String(session?.status || "");
    const dateKey = sessionDateKey(planning);
    const inHorizon = dateKey != null && dateKey >= today && dateKey <= horizonEnd;
    let reason = null;

    if (status === "active") {
      reason = "active-session";
    } else if (status === "paused") {
      reason = "paused-session";
    } else if (status === "ready" && inHorizon) {
      const slotEnd = Number(planning.sessionPlacement?.slot?.endAt);
      const missed = dateKey === today && Number.isFinite(slotEnd) &&
        slotEnd > 0 && slotEnd <= evaluatedAt;
      if (!missed) reason = "ready-session-in-horizon";
    } else if (status === "completed" && inHorizon) {
      reason = "completed-session-in-horizon";
    }

    // Stopped sessions release the reservation because their unresolved work
    // is carried by the existing future-obligation mechanism.
    if (!reason) continue;

    const itemIds = stableItemIds(session);
    if (!itemIds.length) continue;
    const reference = planning.horizonPlanRevisionRef || planning.horizonPlanRevision;
    reservations.push({
      sessionId: requiredText(session?.id, "Reserved learning-session ID"),
      revisionId: reference?.id == null ? null : String(reference.id),
      revisionNumber: Number.isSafeInteger(Number(reference?.revisionNumber))
        ? Number(reference.revisionNumber)
        : null,
      status,
      dateKey,
      itemIds,
      reason
    });
  }

  reservations.sort((left, right) =>
    String(left.dateKey || "").localeCompare(String(right.dateKey || "")) ||
    left.sessionId.localeCompare(right.sessionId)
  );

  const sessionIdsByItem = new Map();
  for (const reservation of reservations) {
    for (const itemId of reservation.itemIds) {
      const ids = sessionIdsByItem.get(itemId) || [];
      ids.push(reservation.sessionId);
      sessionIdsByItem.set(itemId, ids);
    }
  }
  const reservedItemIds = [...sessionIdsByItem.keys()].sort();
  const conflicts = [...sessionIdsByItem.entries()]
    .filter(([, sessionIds]) => sessionIds.length > 1)
    .map(([itemId, sessionIds]) => ({
      itemId,
      sessionIds: [...sessionIds].sort()
    }))
    .sort((left, right) => left.itemId.localeCompare(right.itemId));

  return {
    policyVersion: SCHEDULER_REVISION_RESERVATION_POLICY_VERSION,
    seriesKey: series,
    todayDateKey: today,
    horizonEndDateKey: horizonEnd,
    evaluatedAt,
    reservedSessionCount: reservations.length,
    reservedItemCount: reservedItemIds.length,
    reservations,
    reservedItemIds,
    conflicts
  };
}
