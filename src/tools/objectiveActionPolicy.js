import { projectObjectiveEvidence } from "./objectiveEvidencePolicy.js";

export const OBJECTIVE_ACTION_POLICY_VERSION = 1;

function text(value) {
  return value == null ? "" : String(value).trim();
}

function list(value) {
  return Array.isArray(value)
    ? [...new Set(value.map(text).filter(Boolean))].sort((a, b) => a.localeCompare(b))
    : [];
}

function stableActionId(kind, parts) {
  return kind + ":" + parts.map((part) => encodeURIComponent(String(part))).join(":");
}

function time(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function marksRatio(awarded, available) {
  const score = Number(awarded);
  const maximum = Number(available);
  return Number.isFinite(score) && Number.isFinite(maximum) && maximum > 0 && score >= 0 && score <= maximum
    ? score / maximum
    : null;
}

function completedActionSet(events) {
  return new Set(events.flatMap((event) => list(event?.completedActionIds)));
}

/**
 * Produce stable source-backed learning actions for the transitions whose
 * source semantics are explicit today. Unknown effort/window facts stay null;
 * this generator does not allocate sessions or infer learning benefit.
 */
export function generateObjectiveActions({
  objectives = [],
  lessonEvents = [],
  memoryEvidence = [],
  examEvidence = [],
  applicationTargets = [],
  memoryReviewItems = [],
  todoTasks = [],
  now = Date.now()
} = {}) {
  const currentTime = time(now);
  if (currentTime === null) throw new TypeError("now must be a non-negative timestamp.");
  const knownObjectives = new Map((objectives || []).map((objective) => [text(objective?.id), objective]));
  if ([...knownObjectives.keys()].some((id) => !id)) throw new TypeError("Every objective requires a stable id.");
  if (knownObjectives.size !== objectives.length) throw new TypeError("Objective IDs must be unique.");

  const completedLessons = completedActionSet(lessonEvents);
  const completedMemory = completedActionSet(memoryEvidence.filter((event) =>
    ["easy", "kinda", "didnt_know"].includes(text(event?.outcome?.grade)) &&
    text(event?.action?.type || "retrieval") === "retrieval"
  ));
  const completedExam = completedActionSet(examEvidence.filter((event) => {
    const outcomeMarked = marksRatio(event?.outcome?.awardedMarks, event?.outcome?.availableMarks) !== null;
    const unitMarked = [...(event?.parts || []), ...(event?.criterionOutcomes || [])]
      .some((unit) => marksRatio(unit?.awardedMarks, unit?.availableMarks) !== null);
    return (outcomeMarked && text(event?.outcome?.markingStatus) !== "unmarked") || unitMarked;
  }));
  const todoByAction = new Map();
  for (const task of todoTasks) {
    for (const actionId of list(task?.backingActionIds)) {
      const taskIds = todoByAction.get(actionId) || [];
      taskIds.push(text(task.id));
      todoByAction.set(actionId, [...new Set(taskIds)].sort((a, b) => a.localeCompare(b)));
    }
  }

  const actions = new Map();
  const unknowns = [];
  const addAction = (action) => {
    const existing = actions.get(action.actionId);
    if (!existing) {
      actions.set(action.actionId, action);
      return;
    }
    existing.evidenceRefs = [...new Set([...existing.evidenceRefs, ...action.evidenceRefs])].sort();
  };

  for (const event of lessonEvents) {
    if (text(event?.mode) !== "new-content" && event?.newContent !== true) continue;
    const sourceId = text(event?.id || event?.sourceId);
    const occurredAt = time(event?.occurredAt);
    if (!sourceId || occurredAt === null || occurredAt > currentTime) continue;
    const objectiveIds = list(event?.objectiveIds);
    if (!objectiveIds.length) {
      unknowns.push({ sourceType: "lesson", sourceId, reason: "new-content-objective-identity-unknown" });
      continue;
    }
    for (const objectiveId of objectiveIds) {
      if (!knownObjectives.has(objectiveId)) {
        unknowns.push({ sourceType: "lesson", sourceId, objectiveId, reason: "objective-not-in-catalogue" });
        continue;
      }
      const actionId = stableActionId("reconstruction", ["lesson", sourceId, objectiveId]);
      const boundaryAt = time(event?.usefulUntilAt ?? event?.dueAt);
      addAction({
        actionId,
        kind: "reconstruction",
        objectiveIds: [objectiveId],
        source: { type: "lesson", id: sourceId },
        boundary: boundaryAt === null
          ? { type: "unknown-learning-window", at: null }
          : { type: "source-learning-window", at: boundaryAt },
        effortMs: null,
        completionRule: "source-evidence-completes-this-action-id",
        evidenceRefs: [sourceId],
        backingTodoIds: todoByAction.get(actionId) || [],
        status: completedLessons.has(actionId) ? "completed" : "open",
        unknowns: ["effort-estimate-unknown", ...(boundaryAt === null ? ["useful-window-unknown"] : [])]
      });
    }
  }

  for (const event of memoryEvidence) {
    const grade = text(event?.outcome?.grade);
    if (grade !== "kinda" && grade !== "didnt_know") continue;
    const sourceId = text(event?.id || event?.attemptId);
    const occurredAt = time(event?.occurredAt);
    if (!sourceId || occurredAt === null || occurredAt > currentTime) continue;
    const targetKind = text(event?.target?.kind || "memory");
    const targetId = text(event?.target?.id || event?.targetId);
    if (!targetId) continue;
    const objectiveIds = list(event?.objectiveIds ?? event?.context?.objectiveIds);
    if (!objectiveIds.length) {
      unknowns.push({ sourceType: "memory", sourceId, reason: "repair-objective-identity-unknown" });
      continue;
    }
    for (const objectiveId of objectiveIds) {
      if (!knownObjectives.has(objectiveId)) {
        unknowns.push({ sourceType: "memory", sourceId, objectiveId, reason: "objective-not-in-catalogue" });
        continue;
      }
      const actionId = stableActionId("repair", ["memory", sourceId, objectiveId]);
      addAction({
        actionId,
        kind: "repair-retest",
        objectiveIds: [objectiveId],
        source: { type: "memory", id: targetId, targetKind, causeEventId: sourceId },
        boundary: { type: "source-review-boundary", at: time(event?.memoryAfter?.nextReview) },
        effortMs: null,
        completionRule: "source-evidence-completes-this-action-id",
        evidenceRefs: [sourceId],
        backingTodoIds: todoByAction.get(actionId) || [],
        status: completedMemory.has(actionId) ? "completed" : "open",
        unknowns: ["effort-estimate-unknown", "repair-window-unknown-unless-source-provided"]
      });
    }
  }

  for (const event of examEvidence) {
    const sourceId = text(event?.id || event?.attemptId);
    const occurredAt = time(event?.occurredAt);
    if (!sourceId || occurredAt === null || occurredAt > currentTime) continue;
    const units = [
      ...(Array.isArray(event?.parts) ? event.parts.map((unit) => ({ ...unit, unitType: "part", unitId: text(unit?.partId) })) : []),
      ...(Array.isArray(event?.criterionOutcomes) ? event.criterionOutcomes.map((unit) => ({ ...unit, unitType: "criterion", unitId: text(unit?.criterionId) })) : [])
    ];
    const mappedFailed = units.filter((unit) => {
      if (marksRatio(unit.awardedMarks, unit.availableMarks) === null) return false;
      return Number(unit.awardedMarks) < Number(unit.availableMarks);
    });
    const objectiveIdsByUnit = new Map();
    const mappedPartObjectives = new Set(units
      .filter((unit) => unit.unitType === "part" && marksRatio(unit.awardedMarks, unit.availableMarks) !== null)
      .flatMap((unit) => list(unit.objectiveIds)));
    const effectiveFailedUnits = mappedFailed.filter((unit) =>
      unit.unitType !== "criterion" || !list(unit.objectiveIds).some((objectiveId) => mappedPartObjectives.has(objectiveId))
    );
    for (const unit of effectiveFailedUnits) {
      for (const objectiveId of list(unit.objectiveIds)) {
        if (!knownObjectives.has(objectiveId)) {
          unknowns.push({ sourceType: "exam-question", sourceId, objectiveId, reason: "objective-not-in-catalogue" });
          continue;
        }
        const refs = objectiveIdsByUnit.get(objectiveId) || [];
        refs.push({ type: unit.unitType, id: unit.unitId, awardedMarks: Number(unit.awardedMarks), availableMarks: Number(unit.availableMarks) });
        objectiveIdsByUnit.set(objectiveId, refs);
      }
    }
    for (const [objectiveId, failedUnits] of objectiveIdsByUnit) {
      const actionId = stableActionId("repair", ["exam-question", sourceId, objectiveId]);
      addAction({
        actionId,
        kind: "application-repair",
        objectiveIds: [objectiveId],
        source: { type: "exam-question", id: text(event?.target?.id), causeEventId: sourceId },
        boundary: { type: "assessment-window-unknown", at: null },
        effortMs: null,
        completionRule: "matching-marked-retest-evidence-completes-this-action-id",
        evidenceRefs: [sourceId],
        failedUnits: failedUnits.sort((a, b) => (a.type + a.id).localeCompare(b.type + b.id)),
        backingTodoIds: todoByAction.get(actionId) || [],
        status: completedExam.has(actionId) ? "completed" : "open",
        unknowns: ["effort-estimate-unknown", "assessment-window-unknown-unless-source-provided"]
      });
    }
  }

  const memoryEvidenceByTarget = new Map();
  for (const event of memoryEvidence) {
    const key = text(event?.target?.kind || "memory") + ":" + text(event?.target?.id || event?.targetId);
    if (!key.endsWith(":")) {
      const rows = memoryEvidenceByTarget.get(key) || [];
      rows.push(event);
      memoryEvidenceByTarget.set(key, rows);
    }
  }
  for (const item of memoryReviewItems) {
    const sourceId = text(item?.sourceId || item?.id);
    const targetId = text(item?.targetId || item?.id);
    const targetKind = text(item?.targetKind || item?.target?.kind || "memory");
    const dueAt = time(item?.dueAt ?? item?.nextReview);
    if (!sourceId || !targetId || dueAt === null) {
      unknowns.push({ sourceType: "memory-review", sourceId: sourceId || null, reason: "stable-source-id-or-due-boundary-unknown" });
      continue;
    }
    if (dueAt > currentTime) continue;
    const completedBySource = (memoryEvidenceByTarget.get(targetKind + ":" + targetId) || [])
      .some((event) => {
        const occurredAt = time(event?.occurredAt);
        return occurredAt !== null && occurredAt >= dueAt && occurredAt <= currentTime &&
          ["easy", "kinda", "didnt_know"].includes(text(event?.outcome?.grade)) &&
          text(event?.action?.type || "retrieval") === "retrieval";
      });
    if (completedBySource) continue;
    const actionId = stableActionId("retrieval", ["memory", targetKind, sourceId, dueAt]);
    const mappedObjectiveIds = list(item?.objectiveIds).filter((objectiveId) => {
      if (knownObjectives.has(objectiveId)) return true;
      unknowns.push({ sourceType: "memory-review", sourceId, objectiveId, reason: "objective-not-in-catalogue" });
      return false;
    });
    addAction({
      actionId,
      kind: "source-retrieval",
      objectiveIds: mappedObjectiveIds,
      source: { type: "memory", id: sourceId, targetKind, targetId },
      boundary: { type: "source-due-point", at: dueAt },
      effortMs: Number.isFinite(Number(item?.estimatedDurationMs)) && Number(item.estimatedDurationMs) > 0
        ? Number(item.estimatedDurationMs) : null,
      completionRule: "matching-memory-source-review-at-or-after-due-point",
      evidenceRefs: [sourceId],
      backingTodoIds: todoByAction.get(actionId) || [],
      status: "open",
      unknowns: Number.isFinite(Number(item?.estimatedDurationMs)) && Number(item.estimatedDurationMs) > 0
        ? [] : ["effort-estimate-unknown"]
    });
  }

  const objectiveProjection = projectObjectiveEvidence({
    objectives,
    lessonEvents,
    memoryEvidence,
    examEvidence,
    todoTasks,
    now: currentTime
  });
  const projectionByObjectiveId = new Map(objectiveProjection.objectives.map((row) => [row.objectiveId, row]));
  for (const target of applicationTargets) {
    const objectiveId = text(target?.objectiveId);
    const targetId = text(target?.sourceId || target?.assessmentId || target?.id);
    const targetProbability = Number(target?.targetProbability);
    if (!objectiveId || !targetId || !Number.isFinite(targetProbability) || targetProbability < 0 || targetProbability > 1) {
      unknowns.push({ sourceType: "application-target", sourceId: targetId || null, reason: "objective-source-or-valid-target-probability-missing" });
      continue;
    }
    if (!knownObjectives.has(objectiveId)) {
      unknowns.push({ sourceType: "application-target", sourceId: targetId, objectiveId, reason: "objective-not-in-catalogue" });
      continue;
    }
    const summary = projectionByObjectiveId.get(objectiveId)?.applicationSummary;
    if (!summary?.available) {
      unknowns.push({ sourceType: "application-target", sourceId: targetId, objectiveId, reason: "mapped-application-evidence-unavailable" });
      continue;
    }
    if (summary.posteriorP90 >= targetProbability) continue;
    const actionId = stableActionId("application", [text(target?.sourceType || "assessment"), targetId, objectiveId]);
    addAction({
      actionId,
      kind: "application-practice-feedback",
      objectiveIds: [objectiveId],
      source: { type: text(target?.sourceType || "assessment"), id: targetId },
      boundary: time(target?.dueAt) === null
        ? { type: "assessment-window-unknown", at: null }
        : { type: "assessment-boundary", at: time(target.dueAt) },
      targetProbability,
      observedApplication: {
        mean: summary.posteriorMean,
        p90: summary.posteriorP90,
        sampleCount: summary.predictionSampleCount
      },
      effortMs: null,
      completionRule: "source-marked-application-feedback-completes-this-action-id",
      evidenceRefs: objectiveProjection.objectives.find((row) => row.objectiveId === objectiveId)
        .application.map((event) => event.sourceId).sort(),
      backingTodoIds: [],
      status: completedExam.has(actionId) ? "completed" : "open",
      unknowns: ["effort-estimate-unknown", ...(time(target?.dueAt) === null ? ["assessment-window-unknown"] : [])]
    });
  }

  for (const [actionId, action] of actions) {
    action.backingTodoIds = todoByAction.get(actionId) || action.backingTodoIds;
  }
  const orderedActions = [...actions.values()].sort((a, b) =>
    (a.boundary.at ?? Number.MAX_SAFE_INTEGER) - (b.boundary.at ?? Number.MAX_SAFE_INTEGER) ||
    a.actionId.localeCompare(b.actionId)
  );
  unknowns.sort((a, b) =>
    String(a.sourceId || "").localeCompare(String(b.sourceId || "")) ||
    String(a.reason).localeCompare(String(b.reason))
  );
  return {
    policyVersion: OBJECTIVE_ACTION_POLICY_VERSION,
    asOf: currentTime,
    actions: orderedActions,
    objectiveProjection,
    unknowns
  };
}
