// Typed, privacy-conscious evidence records for Memory attempts.
//
// The event stores the learner's observed outcome and the model state that
// changed because of it. It deliberately stores no card prompt/answer text.
// Interpretations are derived from the learner's grade and must not be
// presented as an independently verified assessment of ability.

export const LEARNING_EVIDENCE_SCHEMA_VERSION = 1;
export const MEMORY_EVIDENCE_MODEL_VERSION = "memory-srs-current";

const GRADE_INTERPRETATIONS = Object.freeze({
  easy: {
    label: "Confident recall",
    sentence: "You marked this as a confident recall."
  },
  kinda: {
    label: "Partial recall",
    sentence: "You marked this as partial recall."
  },
  didnt_know: {
    label: "Recall not achieved",
    sentence: "You marked this as not recalled; NeuroNet will treat it as a repair need."
  }
});

function finiteNonNegative(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new TypeError(field + " must be a finite non-negative number.");
  }
  return number;
}

function clonePlain(value) {
  if (value == null) return value ?? null;
  return JSON.parse(JSON.stringify(value));
}

export function diffLearnerProfile(before = {}, after = {}) {
  const previous = before && typeof before === "object" ? before : {};
  const next = after && typeof after === "object" ? after : {};
  const keys = [...new Set([...Object.keys(previous), ...Object.keys(next)])].sort();
  const changes = {};
  for (const key of keys) {
    const beforeValue = previous[key] ?? null;
    const afterValue = next[key] ?? null;
    if (JSON.stringify(beforeValue) === JSON.stringify(afterValue)) continue;
    changes[key] = {
      before: clonePlain(beforeValue),
      after: clonePlain(afterValue)
    };
  }
  return changes;
}

export function createLearnerProfileRecord(profile, { updatedAt = Date.now() } = {}) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
    throw new TypeError("A learner profile object is required.");
  }
  return {
    id: "current",
    schemaVersion: 1,
    modelVersion: MEMORY_EVIDENCE_MODEL_VERSION,
    updatedAt: finiteNonNegative(updatedAt, "updatedAt"),
    profile: clonePlain(profile)
  };
}

export function createMemoryAttemptEvidence({
  attemptId,
  occurredAt = Date.now(),
  sessionId,
  targetKind,
  targetId,
  actionId = null,
  completedActionIds = [],
  actionType = "retrieval",
  grade,
  observedResponseTimeMs,
  responseTimeMsUsedForSrs,
  answerReviewDwellMs,
  memoryBefore,
  memoryAfter,
  profileBefore,
  profileAfter,
  context = {}
} = {}) {
  const id = String(attemptId || "").trim();
  const session = String(sessionId || "").trim();
  const kind = String(targetKind || "").trim();
  const target = String(targetId || "").trim();
  if (!id || !session || !target) {
    throw new TypeError("attemptId, sessionId and targetId are required.");
  }
  if (!["card", "quote", "analysis"].includes(kind)) {
    throw new TypeError("targetKind must be card, quote or analysis.");
  }
  if (!Object.hasOwn(GRADE_INTERPRETATIONS, grade)) {
    throw new TypeError("grade must be easy, kinda or didnt_know.");
  }

  const interpretation = GRADE_INTERPRETATIONS[grade];
  const profileDelta = diffLearnerProfile(profileBefore, profileAfter);
  return {
    id,
    schemaVersion: LEARNING_EVIDENCE_SCHEMA_VERSION,
    occurredAt: finiteNonNegative(occurredAt, "occurredAt"),
    sessionId: session,
    target: { kind, id: target },
    targetId: target,
    actionId: actionId == null ? null : String(actionId).trim() || null,
    completedActionIds: Array.isArray(completedActionIds)
      ? [...new Set(completedActionIds.map(String).map((value) => value.trim()).filter(Boolean))].sort()
      : [],
    action: { type: String(actionType || "retrieval") },
    outcome: {
      grade,
      // observedResponseTimeMs is shown -> answer reveal (uncapped measurement).
      responseTimeMs: finiteNonNegative(observedResponseTimeMs, "observedResponseTimeMs"),
      // This is the bounded value actually passed to the current SRS heuristic.
      responseTimeMsUsedForSrs: finiteNonNegative(responseTimeMsUsedForSrs, "responseTimeMsUsedForSrs"),
      // Time from answer reveal -> grade selection; not treated as pure effort.
      answerReviewDwellMs: finiteNonNegative(answerReviewDwellMs, "answerReviewDwellMs")
    },
    memoryBefore: clonePlain(memoryBefore || {}),
    memoryAfter: clonePlain(memoryAfter || {}),
    profileDelta,
    context: {
      subjectId: String(context.subjectId || ""),
      deckId: String(context.deckId || ""),
      topicIds: Array.isArray(context.topicIds)
        ? [...new Set(context.topicIds.map(String).map((id) => id.trim()).filter(Boolean))]
        : [],
      objectiveIds: Array.isArray(context.objectiveIds)
        ? [...new Set(context.objectiveIds.map(String).map((id) => id.trim()).filter(Boolean))]
        : [],
      studyMode: String(context.studyMode || ""),
      routeMode: String(context.routeMode || ""),
      activeQueueSize: Math.max(0, Math.floor(Number(context.activeQueueSize) || 0))
    },
    interpretation: {
      label: interpretation.label,
      sentence: interpretation.sentence,
      source: "learner-reported-grade"
    },
    provenance: {
      source: "memory-review",
      modelVersion: MEMORY_EVIDENCE_MODEL_VERSION
    }
  };
}

export function evidenceRecordsEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}
