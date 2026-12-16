import { formatCadence } from "./commitmentsModel.js";

export const COMMITMENT_WORKLOAD_POLICY_VERSION = 1;

function text(value) {
  return value == null ? "" : String(value).trim();
}

function validDateKey(value) {
  const key = text(value);
  const match = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(key);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day;
}

/**
 * Convert today's open, user-authored recurring commitment occurrences into
 * unestimated essential obligations. Future dates are context only; completed
 * and explicitly skipped dates do not contribute to today's floor.
 *
 * Commitments have no authored time-of-day or duration, so this policy never
 * creates a timed item or hard calendar block.
 */
export function projectCommitmentWorkload({ occurrences = [], todayKey } = {}) {
  if (!Array.isArray(occurrences)) {
    throw new TypeError("Commitment workload occurrences must be an array.");
  }
  if (!validDateKey(todayKey)) {
    throw new TypeError("A valid local todayKey is required for commitment workload projection.");
  }

  const dueToday = [];
  const seen = new Set();
  const upcoming = [];
  let completedTodayCount = 0;
  let skippedTodayCount = 0;

  for (const occurrence of occurrences) {
    if (!occurrence || typeof occurrence !== "object" || Array.isArray(occurrence)) continue;
    if (occurrence.source !== "recurring-commitment") continue;
    const id = text(occurrence.id);
    const sourceId = text(occurrence.sourceId);
    const dateKey = text(occurrence.dateKey);
    if (!id || !sourceId || !validDateKey(dateKey)) continue;

    if (dateKey === todayKey) {
      if (occurrence.status === "done") {
        completedTodayCount += 1;
        continue;
      }
      if (occurrence.status === "skipped") {
        skippedTodayCount += 1;
        continue;
      }
      if (occurrence.status !== "due") continue;
      if (seen.has(id)) {
        throw new TypeError("Duplicate commitment occurrence ID: " + id + ".");
      }
      seen.add(id);
      dueToday.push({
        id,
        source: "recurring-commitment",
        sourceId,
        title: text(occurrence.title) || "Untitled commitment",
        subject: text(occurrence.subject) || null,
        subjectId: text(occurrence.subjectId) || null,
        activity: "commitment-occurrence",
        kind: "commitment-occurrence",
        dateKey,
        deadlineDate: dateKey,
        deadlineState: "today",
        status: "due",
        cadence: formatCadence(occurrence.recurrence),
        recurrence: occurrence.recurrence ? { ...occurrence.recurrence } : null,
        temporalMeaning: "dated-recurring-obligation",
        essential: true,
        essentialSource: "user-authored-recurring-commitment",
        estimatedDurationMs: null,
        timeOfDay: null,
        fixedInterval: null,
        mayCreateHardBlock: false,
        selectionReason:
          "This recurring responsibility is explicitly scheduled for today and remains open. Its duration and time of day are unknown, so it counts as an unestimated obligation but is not placed in a timed learning session."
      });
      continue;
    }

    if (dateKey > todayKey && occurrence.status === "scheduled") {
      upcoming.push({
        id,
        sourceId,
        title: text(occurrence.title) || "Untitled commitment",
        subject: text(occurrence.subject) || null,
        subjectId: text(occurrence.subjectId) || null,
        dateKey,
        cadence: formatCadence(occurrence.recurrence),
        temporalMeaning: "dated-recurring-obligation",
        timeOfDay: null,
        estimatedDurationMs: null,
        fixedInterval: null,
        mayCreateHardBlock: false
      });
    }
  }

  dueToday.sort((a, b) =>
    a.title.localeCompare(b.title) || a.sourceId.localeCompare(b.sourceId)
  );
  upcoming.sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey) ||
    a.title.localeCompare(b.title) ||
    a.sourceId.localeCompare(b.sourceId)
  );

  const scheduledTodayCount = dueToday.length + completedTodayCount + skippedTodayCount;
  return {
    policyVersion: COMMITMENT_WORKLOAD_POLICY_VERSION,
    todayKey,
    dueTodayCount: dueToday.length,
    completedTodayCount,
    skippedTodayCount,
    upcomingCount: upcoming.length,
    occurrenceCount: occurrences.length,
    hardBlockCount: 0,
    timedPlacementCount: 0,
    unestimatedEssentialCount: dueToday.length,
    dueToday,
    upcoming
  };
}
