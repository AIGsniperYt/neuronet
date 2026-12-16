// A bounded, resumable state machine for one mixed learning micro-session.
// It operates on stable activity references from the planner, never copies the
// underlying question/card content, and deliberately keeps activity outcomes
// distinct. Persistence and UI execution are separate integration layers.

import {
  selectRepairSweepCandidates,
  classifyRepairAttempt
} from "./sessionRepairPolicy.js";

export const LEARNING_SESSION_SCHEMA_VERSION = 1;
export const DEFAULT_LEARNING_SESSION_POLICY = Object.freeze({
  includeUncertain: true,
  uncertaintyThreshold: 0.55,
  maxAdditionalAttempts: 1
});

const OUTCOMES = new Set(["correct", "partial", "incorrect", "unknown"]);
const STATUSES = new Set(["ready", "active", "paused", "completed", "stopped"]);

function requiredText(value, field) {
  const result = String(value ?? "").trim();
  if (!result) throw new TypeError(field + " is required.");
  return result;
}

function finiteTime(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

function optionalProbability(value, field) {
  if (value == null || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1) {
    throw new TypeError(field + " must be between 0 and 1.");
  }
  return number;
}

function activityFromId(id, explicitActivity) {
  if (explicitActivity) return String(explicitActivity);
  if (id.startsWith("memory:")) return "memory";
  if (id.startsWith("exam-question:")) return "exam-question";
  throw new TypeError("A session item must identify its learning activity.");
}

function normalizePlanItem(item, index) {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    throw new TypeError("Every planned session item must be an object.");
  }
  const id = requiredText(item.id || item.targetId, "Session item ID");
  const activity = activityFromId(id, item.activity);
  const estimatedDurationMs = Number(item.estimatedDurationMs);
  if (!Number.isFinite(estimatedDurationMs) || estimatedDurationMs <= 0) {
    throw new TypeError("Every executable session item requires a positive duration estimate.");
  }
  return {
    id,
    targetId: id.startsWith("memory:")
      ? id.slice("memory:".length)
      : id.startsWith("exam-question:")
        ? id.slice("exam-question:".length)
        : requiredText(item.targetId, "Target ID"),
    activity,
    kind: String(item.kind || activity),
    order: index,
    estimatedDurationMs,
    priorityScore: Number.isFinite(Number(item.priorityScore)) ? Number(item.priorityScore) : 0,
    nativePriorityScore: Number.isFinite(Number(item.nativePriorityScore)) ? Number(item.nativePriorityScore) : null,
    relativePriority: Number.isFinite(Number(item.relativePriority)) ? Number(item.relativePriority) : null,
    strategicAdjustment: Number.isFinite(Number(item.strategicAdjustment)) ? Number(item.strategicAdjustment) : 0,
    futureObligation: item.futureObligation === true,
    reactivationObligations: Array.isArray(item.reactivationObligations)
      ? JSON.parse(JSON.stringify(item.reactivationObligations))
      : [],
    futureObligationAdjustment: Number.isFinite(Number(item.futureObligationAdjustment)) ? Number(item.futureObligationAdjustment) : 0,
    futureObligationSources: Array.isArray(item.futureObligationSources) ? [...new Set(item.futureObligationSources.map(String))] : [],
    priorityReasons: Array.isArray(item.priorityReasons) ? item.priorityReasons.map((reason) => ({ ...reason })) : [],
    decisionInputs: item.decisionInputs && typeof item.decisionInputs === "object"
      ? JSON.parse(JSON.stringify(item.decisionInputs))
      : null,
    selectionReason: String(item.selectionReason || "Selected by the learning planner."),
    contentVersion: item.contentVersion == null ? null : Number(item.contentVersion),
    firstPass: null,
    repairAttempts: 0,
    repairStatus: "not-assessed",
    repairReasons: []
  };
}

function futureObligationForItem(item, reason, at, reactivation = null) {
  const obligation = {
    itemId: item.id,
    activity: item.activity,
    reason,
    createdAt: at
  };
  if (reactivation) {
    obligation.learningTargetId = reactivation.targetId;
    obligation.reactivationTriggerId = reactivation.triggerId;
    obligation.reactivationObligationId = reactivation.id;
    obligation.dimension = reactivation.dimension ?? null;
    obligation.source = reactivation.source ?? null;
    obligation.practiceItem = reactivation.practiceItem
      ? { ...reactivation.practiceItem }
      : null;
    obligation.sourceEvidenceReferences = Array.isArray(reactivation.evidenceReferences)
      ? JSON.parse(JSON.stringify(reactivation.evidenceReferences))
      : [];
  }
  return obligation;
}

function reactivationObligationKey(obligation) {
  if (!obligation?.reactivationTriggerId) return null;
  return String(obligation.reactivationObligationId ||
    [obligation.learningTargetId || "", obligation.reactivationTriggerId, obligation.itemId || ""].join("|"));
}

function appendReactivationObligation(obligations, item, reason, at, reactivation) {
  const next = futureObligationForItem(item, reason, at, reactivation);
  const key = reactivationObligationKey(next);
  if (!key || obligations.some((existing) => reactivationObligationKey(existing) === key)) {
    return obligations;
  }
  return [...obligations, next];
}

function appendEvent(session, type, at, details = {}) {
  return {
    ...session,
    updatedAt: at,
    events: [...session.events, { type, at, ...details }]
  };
}

function assertSession(session) {
  if (!session || typeof session !== "object" || Array.isArray(session)) {
    throw new TypeError("A learning-session record is required.");
  }
  if (session.schemaVersion !== LEARNING_SESSION_SCHEMA_VERSION) {
    throw new TypeError("Unsupported learning-session schema version.");
  }
  if (!STATUSES.has(session.status)) throw new TypeError("Invalid learning-session status.");
  if (!Array.isArray(session.items) || !session.items.length) {
    throw new TypeError("A learning session must contain at least one item.");
  }
  if (!Array.isArray(session.events) || !Array.isArray(session.repairQueue) ||
      !Array.isArray(session.futureObligations)) {
    throw new TypeError("Learning-session history and queues must be arrays.");
  }
  return session;
}

/**
 * Create the immutable activity manifest and mutable execution snapshot for
 * one micro-session from buildMixedLearningSessionPlan(...).sessions[n].
 */
export function createLearningSession({
  id,
  planId = null,
  planSession,
  policy = {},
  context = {},
  now = Date.now()
} = {}) {
  const sessionId = requiredText(id, "Learning-session ID");
  const timestamp = finiteTime(now, Date.now());
  const plannedItems = Array.isArray(planSession?.items) ? planSession.items : [];
  if (!plannedItems.length) throw new TypeError("A non-empty planned micro-session is required.");
  const items = plannedItems.map(normalizePlanItem);
  const ids = new Set();
  for (const item of items) {
    if (ids.has(item.id)) throw new TypeError("Duplicate learning-session item ID: " + item.id);
    ids.add(item.id);
  }

  const maxAdditionalAttempts = Number(policy.maxAdditionalAttempts ??
    DEFAULT_LEARNING_SESSION_POLICY.maxAdditionalAttempts);
  if (!Number.isInteger(maxAdditionalAttempts) || maxAdditionalAttempts < 0 || maxAdditionalAttempts > 5) {
    throw new TypeError("maxAdditionalAttempts must be an integer between 0 and 5.");
  }
  const thresholdValue = Number(policy.uncertaintyThreshold ??
    DEFAULT_LEARNING_SESSION_POLICY.uncertaintyThreshold);
  if (!Number.isFinite(thresholdValue) || thresholdValue < 0 || thresholdValue > 1) {
    throw new TypeError("uncertaintyThreshold must be between 0 and 1.");
  }

  return {
    schemaVersion: LEARNING_SESSION_SCHEMA_VERSION,
    id: sessionId,
    planId: planId == null ? null : String(planId),
    planSessionIndex: Number.isInteger(planSession?.index) ? planSession.index : null,
    context: {
      subjectId: String(context.subjectId || ""),
      subjectKey: String(context.subjectKey || ""),
      planning: context.planning && typeof context.planning === "object"
        ? { ...context.planning }
        : null
    },
    status: "ready",
    phase: "first-pass",
    createdAt: timestamp,
    updatedAt: timestamp,
    startedAt: null,
    completedAt: null,
    policy: {
      includeUncertain: policy.includeUncertain ??
        DEFAULT_LEARNING_SESSION_POLICY.includeUncertain,
      uncertaintyThreshold: thresholdValue,
      maxAdditionalAttempts
    },
    estimatedStudyMs: items.reduce((sum, item) => sum + item.estimatedDurationMs, 0),
    items,
    repairQueue: [],
    repairCursor: 0,
    futureObligations: [],
    currentItemId: null,
    events: [{
      type: "session-created",
      at: timestamp,
      itemCount: items.length,
      policyVersion: LEARNING_SESSION_SCHEMA_VERSION
    }]
  };
}

export function startLearningSession(session, { now = Date.now() } = {}) {
  assertSession(session);
  if (session.status !== "ready") throw new Error("Only a ready learning session can be started.");
  const timestamp = finiteTime(now, Date.now());
  return appendEvent({
    ...session,
    status: "active",
    startedAt: timestamp
  }, "session-started", timestamp);
}

export function pauseLearningSession(session, { now = Date.now() } = {}) {
  assertSession(session);
  if (session.status !== "active") throw new Error("Only an active learning session can be paused.");
  const timestamp = finiteTime(now, Date.now());
  return appendEvent({ ...session, status: "paused" }, "session-paused", timestamp, {
    phase: session.phase,
    currentItemId: session.currentItemId
  });
}

export function resumeLearningSession(session, { now = Date.now() } = {}) {
  assertSession(session);
  if (session.status !== "paused") throw new Error("Only a paused learning session can be resumed.");
  const timestamp = finiteTime(now, Date.now());
  return appendEvent({ ...session, status: "active" }, "session-resumed", timestamp, {
    phase: session.phase,
    currentItemId: session.currentItemId
  });
}

export function getNextLearningSessionItem(session) {
  assertSession(session);
  if (session.status !== "active") return null;
  if (session.phase === "first-pass") {
    return session.items.find((item) => item.firstPass === null) || null;
  }
  if (session.phase === "repair-sweep") {
    const id = session.repairQueue[session.repairCursor];
    return id ? session.items.find((item) => item.id === id) || null : null;
  }
  return null;
}

function buildRepairPhase(session, at, random) {
  const candidates = session.items.map((item) => ({
    id: item.id,
    // A partial exam mark is diagnostic evidence, not an automatic command to
    // repeat the entire question. The learner/controller must explicitly flag
    // a repair need (ideally tied to a part or skill) before it enters the sweep.
    correctness: item.activity === "exam-question" &&
      item.firstPass.outcome === "partial" && !item.firstPass.needsRepair
        ? "correct"
        : item.firstPass.outcome,
    confidence: item.firstPass.confidence,
    uncertainty: item.firstPass.uncertainty,
    needsRepair: item.firstPass.needsRepair
  }));
  const selected = selectRepairSweepCandidates(candidates, {
    includeUncertain: session.policy.includeUncertain,
    uncertaintyThreshold: session.policy.uncertaintyThreshold,
    random
  });
  const selectedById = new Map(selected.map((item) => [item.id, item.repairReasons]));
  const items = session.items.map((item) => {
    const reasons = selectedById.get(item.id) || [];
    return {
      ...item,
      repairStatus: reasons.length
        ? (session.policy.maxAdditionalAttempts > 0 ? "queued" : "future-obligation")
        : "not-required",
      repairReasons: reasons
    };
  });
  const repairQueue = session.policy.maxAdditionalAttempts > 0
    ? selected.map((item) => item.id)
    : [];
  const futureObligations = session.policy.maxAdditionalAttempts > 0
    ? session.futureObligations
    : selected
        .filter((item) => !(items.find((entry) => entry.id === item.id)?.reactivationObligations || []).length)
        .map((item) => ({
          itemId: item.id,
          activity: items.find((entry) => entry.id === item.id)?.activity,
          reason: "repair-attempt-limit-is-zero",
          createdAt: at
        }));
  const noRepairWork = repairQueue.length === 0;
  return appendEvent({
    ...session,
    items,
    phase: noRepairWork ? "completed" : "repair-sweep",
    status: noRepairWork ? "completed" : "active",
    completedAt: noRepairWork ? at : null,
    repairQueue,
    repairCursor: 0,
    futureObligations
  }, noRepairWork ? "session-completed" : "repair-sweep-started", at, {
    repairItemIds: repairQueue,
    futureObligationCount: futureObligations.length
  });
}

/**
 * Record the first-pass outcome for one planned activity. Exam marks/part-skill
 * evidence stays in examQuestionAttempts; callers supply only the repair
 * interpretation needed here. Non-perfect marks alone do not force repetition.
 */
export function recordFirstPassOutcome(session, {
  itemId,
  outcome,
  confidence = null,
  uncertainty = null,
  needsRepair = false,
  reason = null,
  retentionPrediction = null,
  retentionEvaluation = null,
  retentionCalibrationOptions = null,
  retentionCalibrationUpdate = null,
  now = Date.now(),
  random = Math.random
} = {}) {
  assertSession(session);
  if (session.status !== "active" || session.phase !== "first-pass") {
    throw new Error("First-pass outcomes can only be recorded during the first-pass phase.");
  }
  const id = requiredText(itemId, "Session item ID");
  const itemIndex = session.items.findIndex((item) => item.id === id);
  if (itemIndex < 0) throw new Error("The item is not part of this learning session.");
  if (session.items[itemIndex].firstPass !== null) {
    throw new Error("This item's first-pass outcome has already been recorded.");
  }
  if (!OUTCOMES.has(outcome)) throw new TypeError("Invalid first-pass outcome.");
  if (typeof needsRepair !== "boolean") throw new TypeError("needsRepair must be boolean.");
  const timestamp = finiteTime(now, Date.now());
  const result = {
    outcome,
    confidence: optionalProbability(confidence, "confidence"),
    uncertainty: optionalProbability(uncertainty, "uncertainty"),
    needsRepair,
    reason: reason == null ? null : String(reason),
    occurredAt: timestamp
  };
  const items = session.items.slice();
  items[itemIndex] = { ...items[itemIndex], firstPass: result };
  const next = appendEvent({
    ...session,
    items,
    currentItemId: id
  }, "first-pass-outcome-recorded", timestamp, {
    itemId: id,
    activity: items[itemIndex].activity,
    outcome,
    needsRepair,
    ...(retentionPrediction && typeof retentionPrediction === "object"
      ? { retentionPrediction: JSON.parse(JSON.stringify(retentionPrediction)) }
      : {}),
    ...(retentionEvaluation && typeof retentionEvaluation === "object"
      ? { retentionEvaluation: JSON.parse(JSON.stringify(retentionEvaluation)) }
      : {}),
    ...(retentionCalibrationOptions && typeof retentionCalibrationOptions === "object"
      ? { retentionCalibrationOptions: JSON.parse(JSON.stringify(retentionCalibrationOptions)) }
      : {}),
    ...(retentionCalibrationUpdate && typeof retentionCalibrationUpdate === "object"
      ? { retentionCalibrationUpdate: JSON.parse(JSON.stringify(retentionCalibrationUpdate)) }
      : {})
  });
  const reactivationObligations = items[itemIndex].reactivationObligations || [];
  let withReactivationObligations = next;
  if (reactivationObligations.length) {
    let futureObligations = next.futureObligations.slice();
    for (const obligation of reactivationObligations) {
      futureObligations = appendReactivationObligation(
        futureObligations,
        items[itemIndex],
        "learning-target-reactivation",
        timestamp,
        obligation
      );
    }
    withReactivationObligations = appendEvent({
      ...next,
      futureObligations
    }, "reactivation-obligations-retained", timestamp, {
      itemId: id,
      reactivationTriggerIds: reactivationObligations.map((item) => item.triggerId)
    });
  }
  if (items.every((item) => item.firstPass !== null)) {
    return buildRepairPhase(withReactivationObligations, timestamp, random);
  }
  return withReactivationObligations;
}

/**
 * Record one shuffled repair attempt. A successful repair is only
 * "resolved-for-now"; it does not declare long-term mastery.
 */
export function recordRepairOutcome(session, {
  itemId,
  succeeded,
  confidence = null,
  uncertainty = null,
  reason = null,
  now = Date.now()
} = {}) {
  assertSession(session);
  if (session.status !== "active" || session.phase !== "repair-sweep") {
    throw new Error("Repair outcomes can only be recorded during the repair-sweep phase.");
  }
  const id = requiredText(itemId, "Session item ID");
  const expectedId = session.repairQueue[session.repairCursor];
  if (!expectedId || expectedId !== id) {
    throw new Error("Repair items must be attempted in the selected shuffled order.");
  }
  if (typeof succeeded !== "boolean") throw new TypeError("succeeded must be boolean.");
  const itemIndex = session.items.findIndex((item) => item.id === id);
  if (itemIndex < 0) throw new Error("The repair item is not part of this session.");
  const timestamp = finiteTime(now, Date.now());
  const attempts = session.items[itemIndex].repairAttempts + 1;
  const classification = classifyRepairAttempt({
    succeeded,
    additionalAttempts: attempts,
    maxAdditionalAttempts: session.policy.maxAdditionalAttempts
  });
  const items = session.items.slice();
  items[itemIndex] = {
    ...items[itemIndex],
    repairAttempts: attempts,
    repairStatus: classification.disposition === "resolved-for-now"
      ? "resolved-for-now"
      : classification.disposition === "future-obligation"
        ? "future-obligation"
        : "queued"
  };
  const repairQueue = session.repairQueue.slice();
  const repairCursor = session.repairCursor + 1;
  const futureObligations = session.futureObligations.slice();
  if (classification.disposition === "another-repair-opportunity") {
    repairQueue.push(id);
  } else if (
    classification.disposition === "future-obligation" &&
    !(items[itemIndex].reactivationObligations || []).length
  ) {
    futureObligations.push({
      itemId: id,
      activity: items[itemIndex].activity,
      reason: classification.reason,
      createdAt: timestamp
    });
  }

  const next = appendEvent({
    ...session,
    items,
    repairQueue,
    repairCursor,
    futureObligations,
    currentItemId: id
  }, "repair-outcome-recorded", timestamp, {
    itemId: id,
    succeeded,
    disposition: classification.disposition,
    confidence: optionalProbability(confidence, "confidence"),
    uncertainty: optionalProbability(uncertainty, "uncertainty"),
    reason: reason == null ? null : String(reason)
  });
  const repairComplete = repairCursor >= repairQueue.length;
  if (!repairComplete) return next;
  return appendEvent({
    ...next,
    phase: "completed",
    status: "completed",
    completedAt: timestamp
  }, "session-completed", timestamp, {
    futureObligationCount: futureObligations.length
  });
}

/**
 * Stop deliberately while retaining unfinished work as explicit obligations.
 * This is not represented as a successful session completion.
 */
export function stopLearningSession(session, {
  reason = "learner-stopped",
  now = Date.now()
} = {}) {
  assertSession(session);
  if (session.status === "completed" || session.status === "stopped") {
    throw new Error("This learning session is already terminal.");
  }
  const timestamp = finiteTime(now, Date.now());
  const futureObligations = session.futureObligations.slice();
  for (const item of session.items) {
    const reactivation = item.reactivationObligations || [];
    if (reactivation.length) {
      const reason = item.firstPass === null
        ? "first-pass-not-completed"
        : item.repairStatus === "queued"
          ? "repair-sweep-not-completed"
          : "learning-target-reactivation";
      for (const obligation of reactivation) {
        const next = appendReactivationObligation(
          futureObligations,
          item,
          reason,
          timestamp,
          obligation
        );
        if (next !== futureObligations) {
          futureObligations.splice(0, futureObligations.length, ...next);
        }
      }
      continue;
    }

    let reason = null;
    if (item.firstPass === null) {
      reason = "first-pass-not-completed";
    } else if (item.repairStatus === "queued") {
      reason = "repair-sweep-not-completed";
    } else if (
      item.repairStatus === "not-assessed" &&
      (
        item.firstPass.needsRepair ||
        item.firstPass.outcome === "incorrect" ||
        item.firstPass.outcome === "partial" ||
        (item.firstPass.confidence != null &&
          item.firstPass.confidence <= session.policy.uncertaintyThreshold) ||
        (item.firstPass.uncertainty != null &&
          item.firstPass.uncertainty >= session.policy.uncertaintyThreshold)
      )
    ) {
      reason = "repair-sweep-not-reached";
    }
    if (reason) futureObligations.push(futureObligationForItem(item, reason, timestamp));
  }
  return appendEvent({
    ...session,
    status: "stopped",
    phase: "stopped",
    stoppedAt: timestamp,
    futureObligations,
    currentItemId: null
  }, "session-stopped", timestamp, { reason: String(reason) });
}

export function getLearningSessionProgress(session) {
  assertSession(session);
  const firstPassCompleted = session.items.filter((item) => item.firstPass !== null).length;
  const repairRequired = session.items.filter((item) => item.repairReasons.length > 0).length;
  const repairsCompleted = session.items.filter((item) =>
    item.repairStatus === "resolved-for-now" || item.repairStatus === "future-obligation"
  ).length;
  return {
    status: session.status,
    phase: session.phase,
    firstPassCompleted,
    firstPassRemaining: session.items.length - firstPassCompleted,
    firstPassComplete: firstPassCompleted === session.items.length,
    repairRequired,
    repairCompleted: repairsCompleted,
    repairRemaining: Math.max(0, repairRequired - repairsCompleted),
    futureObligationCount: session.futureObligations.length,
    completed: session.status === "completed"
  };
}
