// Compare immutable Scheduler snapshots without mutating either revision.
// The diff explains plan membership and placement, not changes to canonical
// learning records or evidence.
export const SCHEDULER_REVISION_DIFF_POLICY_VERSION = 1;

function requiredRevision(value, field) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(field + " must be a Scheduler revision object.");
  }
  return value;
}

function text(value) {
  return String(value ?? "").trim();
}

function slotOf(session) {
  const slot = session?.slot;
  if (!slot || typeof slot !== "object") return null;
  const startAt = Number(slot.startAt);
  const endAt = Number(slot.endAt);
  if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) return null;
  return { startAt, endAt };
}

function snapshotRevisionItems(revision) {
  const items = new Map();
  const add = (itemId, record) => {
    const id = text(itemId);
    if (!id) return;
    const existing = items.get(id);
    items.set(id, existing ? { ...existing, ...record } : { itemId: id, ...record });
  };

  for (const session of Array.isArray(revision.sessions) ? revision.sessions : []) {
    const dateKey = text(session?.dateKey) || null;
    const slot = slotOf(session);
    const deferralReason = text(session?.deferral?.reason) || null;
    const status = deferralReason ? "deferred" : slot ? "placed" : "scheduled";
    for (const itemId of Array.isArray(session?.itemIds) ? session.itemIds : []) {
      add(itemId, {
        status,
        dateKey,
        sessionId: text(session?.sessionId) || null,
        sessionIndex: Number.isSafeInteger(Number(session?.sessionIndex))
          ? Number(session.sessionIndex)
          : null,
        slot,
        reason: deferralReason
      });
    }
  }

  for (const entry of Array.isArray(revision.deferred) ? revision.deferred : []) {
    const dateKey = text(entry?.dateKey) || null;
    const reason = text(entry?.reason) || "Deferred by the planner.";
    for (const itemId of Array.isArray(entry?.itemIds) ? entry.itemIds : []) {
      const existing = items.get(text(itemId));
      // An unplaced session and the plan-wide deferred summary may describe
      // the same item. Merge them into one deferred item instead of counting
      // it twice.
      add(itemId, {
        ...(existing || {}),
        status: "deferred",
        dateKey: dateKey || existing?.dateKey || null,
        reason,
        sessionId: existing?.sessionId || null,
        sessionIndex: existing?.sessionIndex ?? null,
        slot: null
      });
    }
  }

  for (const entry of Array.isArray(revision.unestimated) ? revision.unestimated : []) {
    const itemId = text(entry?.id || entry?.sourceId);
    if (!itemId) continue;
    add(itemId, {
      status: "unestimated",
      dateKey: null,
      sessionId: null,
      sessionIndex: null,
      slot: null,
      reason: text(entry?.reason) || "No trustworthy duration estimate."
    });
  }

  return items;
}

function sameSlot(left, right) {
  return left?.startAt === right?.startAt && left?.endAt === right?.endAt;
}

function samePlacement(previous, current) {
  return previous.status === current.status &&
    previous.dateKey === current.dateKey &&
    previous.sessionIndex === current.sessionIndex &&
    sameSlot(previous.slot, current.slot) &&
    previous.reason === current.reason;
}

function classifyChange(previous, current) {
  if (!current) return "removed";
  // First-time deferrals/unestimated work have their own outcome categories,
  // while unchanged records in those categories remain retained.
  if (!previous) {
    if (current.status === "deferred") return "deferred";
    if (current.status === "unestimated") return "unestimated";
    return "added";
  }
  if (samePlacement(previous, current)) return "retained";
  if (current.status === "deferred") return "deferred";
  if (current.status === "unestimated") return "unestimated";
  if (["deferred", "unestimated"].includes(previous.status)) return "reintroduced";
  return "moved";
}

function compareRevisionScope(previous, current) {
  return {
    seriesChanged: text(previous.seriesKey) !== text(current.seriesKey),
    activityModeChanged: text(previous.activityMode) !== text(current.activityMode),
    examModeChanged: text(previous.examMode) !== text(current.examMode),
    horizonChanged: text(previous.todayDateKey) !== text(current.todayDateKey) ||
      text(previous.horizonEndDateKey) !== text(current.horizonEndDateKey)
  };
}

/**
 * Explain the membership/placement changes between two append-only revisions.
 * "Removed" means no longer represented in this plan; it never means the
 * canonical Memory card or exam question was deleted.
 */
export function diffSchedulerPlanRevisions(previousRevision, currentRevision) {
  const current = requiredRevision(currentRevision, "Current revision");
  if (!previousRevision) {
    return {
      policyVersion: SCHEDULER_REVISION_DIFF_POLICY_VERSION,
      hasPreviousRevision: false,
      previousRevision: null,
      currentRevision: {
        id: text(current.id),
        revisionNumber: Number(current.revisionNumber) || null
      },
      scopeChanges: null,
      counts: { added: 0, moved: 0, removed: 0, retained: 0, deferred: 0, unestimated: 0, reintroduced: 0 },
      changes: []
    };
  }

  const previous = requiredRevision(previousRevision, "Previous revision");
  if (text(previous.subjectId) !== text(current.subjectId)) {
    throw new RangeError("Scheduler revision comparisons must belong to the same subject.");
  }

  const beforeItems = snapshotRevisionItems(previous);
  const afterItems = snapshotRevisionItems(current);
  const allIds = [...new Set([...beforeItems.keys(), ...afterItems.keys()])].sort();
  const counts = {
    added: 0,
    moved: 0,
    removed: 0,
    retained: 0,
    deferred: 0,
    unestimated: 0,
    reintroduced: 0
  };
  const changes = allIds.map((itemId) => {
    const before = beforeItems.get(itemId) || null;
    const after = afterItems.get(itemId) || null;
    const action = classifyChange(before, after);
    counts[action] += 1;
    return {
      itemId,
      action,
      previous: before ? { ...before } : null,
      current: after ? { ...after } : null
    };
  });

  return {
    policyVersion: SCHEDULER_REVISION_DIFF_POLICY_VERSION,
    hasPreviousRevision: true,
    previousRevision: {
      id: text(previous.id),
      revisionNumber: Number(previous.revisionNumber) || null,
      timeZone: text(previous.timeZone) || "UTC"
    },
    currentRevision: {
      id: text(current.id),
      revisionNumber: Number(current.revisionNumber) || null,
      timeZone: text(current.timeZone) || "UTC"
    },
    scopeChanges: compareRevisionScope(previous, current),
    counts,
    changes
  };
}
