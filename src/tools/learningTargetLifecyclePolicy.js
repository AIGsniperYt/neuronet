import {
  LEARNING_EVIDENCE_DIMENSIONS,
  indexLearningTargets
} from "./learningTargetModel.js";

export const LEARNING_TARGET_LIFECYCLE_POLICY_VERSION = 2;

export const DEFAULT_LEARNING_TARGET_LIFECYCLE_THRESHOLDS = Object.freeze({
  independentSuccessScoreRatio: 0.75,
  maintenanceMinimumSuccessfulSessions: 3,
  maintenanceMinimumSpanMs: 48 * 60 * 60 * 1000
});

const PHASE_RANK = Object.freeze({
  acquisition: 0,
  consolidation: 1,
  maintenance: 2
});

const REACTIVATION_RANK = Object.freeze({
  "observed-deterioration": 0,
  "weak-prerequisite": 1,
  "validated-retention-risk": 2,
  "consequential-content-change": 3,
  "explicit-reassessment": 4
});

const EXTERNAL_SIGNAL_TYPES = new Set([
  "weak-prerequisite",
  "validated-retention-risk",
  "consequential-content-change",
  "explicit-reassessment"
]);

function requiredText(value, field) {
  const text = value == null ? "" : String(value).trim();
  if (!text) throw new TypeError(field + " is required.");
  return text;
}

function safeTimestamp(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function normalizeThresholds(input = {}) {
  const thresholds = { ...DEFAULT_LEARNING_TARGET_LIFECYCLE_THRESHOLDS };
  for (const key of Object.keys(thresholds)) {
    if (input[key] === undefined) continue;
    const number = Number(input[key]);
    if (!Number.isFinite(number) || number < 0) {
      throw new TypeError("thresholds." + key + " must be a finite non-negative number.");
    }
    if (key === "independentSuccessScoreRatio" && number > 1) {
      throw new TypeError("thresholds.independentSuccessScoreRatio must be between zero and one.");
    }
    if (key === "maintenanceMinimumSuccessfulSessions" && (!Number.isSafeInteger(number) || number < 1)) {
      throw new TypeError("thresholds.maintenanceMinimumSuccessfulSessions must be a positive integer.");
    }
    thresholds[key] = number;
  }
  return thresholds;
}

function plainObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function practiceKey(observation) {
  const item = plainObject(observation.practiceItem);
  return [
    observation.source || "",
    item.kind || "",
    item.id || "",
    item.partId || "",
    item.contentVersion == null ? "" : String(item.contentVersion)
  ].map((part) => encodeURIComponent(String(part))).join("|");
}

function uniqueAttemptGroups(observations, source) {
  const groups = new Map();
  for (const observation of observations) {
    if (observation.source !== source) continue;
    const id = requiredText(observation.evidenceId, "Evidence ID");
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(observation);
  }
  return [...groups.entries()].map(([evidenceId, rows]) => {
    const first = rows[0];
    const native = plainObject(first.nativeEvidence);
    const occurredAt = safeTimestamp(first.occurredAt);
    const sessionId = String(native.sessionId || "").trim() || null;
    const relationshipRows = rows.filter((row) =>
      row.relationship === "practises" || row.relationship === "assesses"
    );
    return {
      evidenceId,
      source,
      occurredAt,
      sessionId,
      practiceKey: practiceKey(first),
      practiceItems: [...new Map(relationshipRows.map((row) => [
        practiceKey(row),
        row.practiceItem
      ])).values()],
      rows: relationshipRows,
      nativeEvidence: native
    };
  }).filter((attempt) => attempt.rows.length > 0);
}

function examAttemptRatio(attempt) {
  const questionRows = attempt.rows.filter((row) => row.scope === "question");
  const selected = questionRows.length
    ? questionRows
    : attempt.rows.filter((row) => row.scope === "question-part");
  if (questionRows.length) {
    const marks = plainObject(questionRows[0].nativeEvidence?.marks);
    const ratio = Number(marks.scoreRatio);
    return Number.isFinite(ratio) && Number(marks.available) > 0 ? ratio : null;
  }

  const uniquePartRows = [...new Map(selected.map((row) => [
    practiceKey(row),
    row
  ])).values()];
  const parts = uniquePartRows.map((row) => plainObject(row.nativeEvidence?.part?.marks))
    .filter((marks) => Number.isFinite(Number(marks.awarded)) &&
      Number.isFinite(Number(marks.available)) && Number(marks.available) > 0);
  if (!parts.length) return null;
  const awarded = parts.reduce((sum, marks) => sum + Number(marks.awarded), 0);
  const available = parts.reduce((sum, marks) => sum + Number(marks.available), 0);
  return available > 0 ? awarded / available : null;
}

function classifyAttempt(attempt, dimension, thresholds) {
  if (attempt.source === "memory") {
    // A Memory grade is evidence of retrieval only. It cannot establish exam
    // understanding, application, transfer, retention or fluency.
    if (dimension !== "retrieval") return "not-independent";
    const actionType = String(attempt.nativeEvidence.actionType || "");
    const grade = String(attempt.nativeEvidence.grade || "");
    if (actionType !== "retrieval") return "not-independent";
    if (grade === "easy") return "success";
    if (grade === "kinda" || grade === "didnt_know") return "not-success";
    return "unknown";
  }

  const native = attempt.nativeEvidence;
  const marking = plainObject(
    native.marking || native.questionLevelSignals?.marking
  );
  const ratio = examAttemptRatio(attempt);
  if (marking.status === "unknown" || marking.status === "unmarked" || ratio === null) {
    return "unknown";
  }
  if (ratio < thresholds.independentSuccessScoreRatio) return "not-success";
  // A strong marked result on previously seen/unknown material is not proof
  // of independent first-exposure competence, but it is valid evidence that
  // the immediate repair concern has been addressed. Keep those meanings apart.
  return native.attempt?.exposure === "unseen" ? "success" : "observed-success";
}

function compareAttemptTime(left, right) {
  if (left.occurredAt == null && right.occurredAt != null) return 1;
  if (left.occurredAt != null && right.occurredAt == null) return -1;
  if (left.occurredAt != null && right.occurredAt != null && left.occurredAt !== right.occurredAt) {
    return left.occurredAt - right.occurredAt;
  }
  return left.evidenceId.localeCompare(right.evidenceId);
}

function summarizeDimension(dimension, rows, thresholds) {
  const memoryAttempts = uniqueAttemptGroups(rows, "memory");
  const examAttempts = uniqueAttemptGroups(rows, "exam-question");
  const attempts = [...memoryAttempts, ...examAttempts].sort(compareAttemptTime);

  const baseClassified = attempts.map((attempt) => ({
    ...attempt,
    classification: classifyAttempt(attempt, dimension, thresholds),
    markRatio: attempt.source === "exam-question" ? examAttemptRatio(attempt) : null
  }));

  // A later success on the same canonical practice item, source and Scheduler
  // session is a same-sitting repair when an earlier failed attempt is known.
  // It can show that the immediate repair worked, but it is not independent
  // evidence for consolidation or spaced maintenance.
  const priorFailuresBySessionPractice = new Map();
  const sessionPracticeKeys = (attempt) => (attempt.practiceItems || []).map((item) =>
    [attempt.source, attempt.sessionId, practiceKey({
      source: attempt.source,
      practiceItem: item
    })].map(encodeURIComponent).join("|")
  );
  const classified = baseClassified.map((attempt) => {
    const keys = attempt.sessionId && attempt.occurredAt !== null
      ? sessionPracticeKeys(attempt)
      : [];
    let repairAfterEvidenceId = null;
    if (["success", "observed-success"].includes(attempt.classification)) {
      for (const key of keys) {
        const priorFailure = priorFailuresBySessionPractice.get(key);
        if (priorFailure && priorFailure.occurredAt < attempt.occurredAt) {
          repairAfterEvidenceId = priorFailure.evidenceId;
          break;
        }
      }
    }
    const classifiedAttempt = repairAfterEvidenceId
      ? {
          ...attempt,
          classification: "same-session-repair-success",
          repairAfterEvidenceId
        }
      : attempt;
    if (attempt.classification === "not-success") {
      for (const key of keys) {
        priorFailuresBySessionPractice.set(key, {
          evidenceId: attempt.evidenceId,
          occurredAt: attempt.occurredAt
        });
      }
    }
    return classifiedAttempt;
  });

  const independentAttemptCount = classified.filter((attempt) =>
    attempt.classification === "success"
  ).length;
  const successful = classified.filter((attempt) =>
    attempt.classification === "success" &&
    attempt.sessionId &&
    attempt.occurredAt !== null
  );

  // A session contributes at most one success to this dimension. Multiple
  // questions or parts completed in the same session do not create fake
  // evidence of repeated success.
  const sessionSuccesses = new Map();
  for (const attempt of successful) {
    if (!sessionSuccesses.has(attempt.sessionId)) {
      sessionSuccesses.set(attempt.sessionId, {
        sessionId: attempt.sessionId,
        occurredAt: attempt.occurredAt,
        evidenceIds: [attempt.evidenceId]
      });
    } else {
      sessionSuccesses.get(attempt.sessionId).evidenceIds.push(attempt.evidenceId);
      sessionSuccesses.get(attempt.sessionId).occurredAt = Math.min(
        sessionSuccesses.get(attempt.sessionId).occurredAt,
        attempt.occurredAt
      );
    }
  }
  const orderedSessions = [...sessionSuccesses.values()]
    .sort((left, right) => left.occurredAt - right.occurredAt ||
      left.sessionId.localeCompare(right.sessionId));
  const firstSuccessAt = orderedSessions[0]?.occurredAt ?? null;
  const lastSuccessAt = orderedSessions[orderedSessions.length - 1]?.occurredAt ?? null;
  const successSpanMs = firstSuccessAt === null || lastSuccessAt === null
    ? null
    : Math.max(0, lastSuccessAt - firstSuccessAt);
  const successSessionCount = orderedSessions.length;

  const sameSessionRepairSuccessCount = classified.filter((attempt) =>
    attempt.classification === "same-session-repair-success"
  ).length;

  let phase = "acquisition";
  let phaseReason = "No independent successful retrieval or unseen marked exam attempt has been recorded for this dimension.";
  if (independentAttemptCount > 0) {
    phase = "consolidation";
    phaseReason = "Independent success has begun, but repeated success across separate sessions and time has not yet been demonstrated.";
  } else if (sameSessionRepairSuccessCount > 0) {
    phaseReason = "A same-sitting repair succeeded, but it does not count as independent learning evidence. A later separate session is needed to demonstrate consolidation.";
  }
  if (successSessionCount >= thresholds.maintenanceMinimumSuccessfulSessions &&
      successSpanMs !== null && successSpanMs >= thresholds.maintenanceMinimumSpanMs) {
    phase = "maintenance";
    phaseReason = "Independent success has been recorded in enough separate sessions and over the required time span.";
  }

  // Compare Memory outcomes with earlier Memory outcomes, and exam marks
  // with earlier exam marks. One source must never turn the other source's
  // result into a deterioration signal.
  const latestComparableBySource = {};
  const deteriorations = [];
  for (const source of ["memory", "exam-question"]) {
    const comparableOutcomes = classified
      .filter((attempt) => attempt.source === source &&
        (attempt.classification === "success" ||
          attempt.classification === "observed-success" ||
          attempt.classification === "same-session-repair-success" ||
          attempt.classification === "not-success"))
      .sort(compareAttemptTime);
    const latestComparable = comparableOutcomes[comparableOutcomes.length - 1] || null;
    latestComparableBySource[source] = latestComparable;
    if (latestComparable?.classification !== "not-success" || latestComparable.occurredAt === null) {
      continue;
    }
    const priorSuccess = comparableOutcomes.slice(0, -1).reverse().find((attempt) =>
      (attempt.classification === "success" || attempt.classification === "observed-success") &&
      attempt.occurredAt !== null &&
      attempt.occurredAt < latestComparable.occurredAt &&
      (!attempt.sessionId || !latestComparable.sessionId ||
        attempt.sessionId !== latestComparable.sessionId)
    );
    if (priorSuccess) {
      deteriorations.push({
        dimension,
        source,
        failedEvidenceId: latestComparable.evidenceId,
        previousSuccessEvidenceId: priorSuccess.evidenceId,
        occurredAt: latestComparable.occurredAt,
        practiceItems: latestComparable.practiceItems,
        reason: "A later result from this same practice format was weaker than an earlier qualifying stronger result in the same mapped dimension. This is a reason to reassess, not proof that knowledge has been forgotten."
      });
    }
  }
  const unknownSessionSuccessCount = classified.filter((attempt) =>
    attempt.classification === "success" && !attempt.sessionId
  ).length;
  const undatedSuccessObservationCount = classified.filter((attempt) =>
    attempt.classification === "success" && attempt.occurredAt === null
  ).length;
  const memoryObservationCount = attempts.filter((attempt) => attempt.source === "memory").length;
  const examAttemptCount = attempts.filter((attempt) => attempt.source === "exam-question").length;

  return {
    dimension,
    phase,
    phaseReason,
    attemptCount: attempts.length,
    memoryObservationCount,
    examAttemptCount,
    independentSuccessObservationCount: independentAttemptCount,
    sameSessionRepairSuccessCount,
    successfulSessionCount: successSessionCount,
    unknownSessionSuccessCount,
    undatedSuccessObservationCount,
    firstSuccessAt,
    lastSuccessAt,
    successSpanMs,
    maintenanceThresholds: {
      successfulSessions: thresholds.maintenanceMinimumSuccessfulSessions,
      spanMs: thresholds.maintenanceMinimumSpanMs
    },
    latestComparableOutcomesBySource: Object.fromEntries(Object.entries(latestComparableBySource)
      .map(([source, attempt]) => [source, attempt ? {
        evidenceId: attempt.evidenceId,
        classification: attempt.classification,
        occurredAt: attempt.occurredAt,
        markRatio: attempt.markRatio
      } : null])),
    deteriorations
  };
}

function validateExternalSignal(signal, targetIds) {
  if (!signal || typeof signal !== "object" || Array.isArray(signal)) {
    return { accepted: false, reason: "The reactivation signal must be an object." };
  }
  const id = String(signal.id || "").trim();
  if (!id) return { accepted: false, reason: "The reactivation signal needs a stable ID." };
  const targetId = String(signal.targetId || "").trim();
  if (!targetIds.has(targetId)) {
    return { accepted: false, reason: "The signal references a missing or inactive target." };
  }
  const type = String(signal.type || "");
  if (!EXTERNAL_SIGNAL_TYPES.has(type)) {
    return { accepted: false, reason: "Unsupported reactivation signal type." };
  }
  if (signal.resolved === true) {
    return { accepted: false, reason: "The signal is already marked as resolved." };
  }

  if (type === "weak-prerequisite") {
    const prerequisiteTargetId = String(signal.prerequisiteTargetId || "").trim();
    const prerequisitePhase = String(signal.prerequisitePhase || "");
    if (!prerequisiteTargetId || !targetIds.has(prerequisiteTargetId) ||
        !["acquisition", "consolidation"].includes(prerequisitePhase)) {
      return { accepted: false, reason: "A weak-prerequisite signal must identify an existing active prerequisite target in acquisition or consolidation." };
    }
  } else if (type === "validated-retention-risk") {
    if (signal.validated !== true || !String(signal.modelVersion || "").trim() ||
        !String(signal.validationEvidenceRef || "").trim()) {
      return { accepted: false, reason: "Retention risk is accepted only with explicit validation status, model version and validation evidence reference." };
    }
  } else if (type === "consequential-content-change") {
    if (!String(signal.changeReference || "").trim() ||
        !String(signal.description || "").trim()) {
      return { accepted: false, reason: "A consequential content change needs a reference and a short explanation." };
    }
  } else if (type === "explicit-reassessment") {
    if (!String(signal.reason || "").trim()) {
      return { accepted: false, reason: "An explicit reassessment signal needs a reason." };
    }
  }

  return {
    accepted: true,
    signal: {
      id,
      targetId,
      type,
      occurredAt: safeTimestamp(signal.occurredAt),
      reason: String(signal.reason || signal.description || type).trim(),
      sourceReference: String(
        signal.changeReference ||
        signal.validationEvidenceRef ||
        signal.prerequisiteTargetId ||
        signal.sourceReference ||
        ""
      ).trim(),
      priorityRank: REACTIVATION_RANK[type]
    }
  };
}

function leastAdvancedPhase(phases) {
  if (!phases.length) return "acquisition";
  return phases.reduce((least, current) =>
    PHASE_RANK[current] < PHASE_RANK[least] ? current : least
  , phases[0]);
}

/**
 * Derive a target's learning phase from confirmed, source-native evidence.
 *
 * Acquisition -> consolidation requires at least one independent success.
 * Consolidation -> maintenance requires independent success in three distinct
 * sessions spanning at least 48 hours by default. All cut-offs are configurable
 * and provisional. Reactivation is a temporary overlay; it does not erase the
 * underlying phase or previous successes.
 */
export function assessLearningTargetLifecycle({
  targets = [],
  links = [],
  evidenceProjection = null,
  reactivationSignals = [],
  now = Date.now(),
  thresholds: thresholdOverrides = {}
} = {}) {
  if (!Array.isArray(targets) || !Array.isArray(links) || !Array.isArray(reactivationSignals)) {
    throw new TypeError("Targets, links and reactivationSignals must be arrays.");
  }
  const currentTime = safeTimestamp(now);
  if (currentTime === null) throw new TypeError("now must be a finite non-negative timestamp.");
  const thresholds = normalizeThresholds(thresholdOverrides);
  const graph = indexLearningTargets(targets, links);
  const profiles = evidenceProjection?.profilesByTargetId instanceof Map
    ? evidenceProjection.profilesByTargetId
    : new Map();

  const dimensionsByTarget = new Map([...graph.targetsById.keys()].map((id) => [id, new Set()]));
  for (const link of links) {
    if (!["practises", "assesses"].includes(link.relationship) || !link.dimension) continue;
    dimensionsByTarget.get(link.targetId)?.add(link.dimension);
  }

  const externalByTarget = new Map([...graph.targetsById.keys()].map((id) => [id, []]));
  const rejectedSignals = [];
  const seenSignalIds = new Set();
  for (const rawSignal of reactivationSignals) {
    const validated = validateExternalSignal(rawSignal, new Set(
      [...graph.targetsById.values()]
        .filter((target) => target.status === "active")
        .map((target) => target.id)
    ));
    if (!validated.accepted) {
      rejectedSignals.push({
        id: String(rawSignal?.id || ""),
        targetId: String(rawSignal?.targetId || ""),
        reason: validated.reason
      });
      continue;
    }
    const signal = validated.signal;
    if (seenSignalIds.has(signal.id)) {
      rejectedSignals.push({
        id: signal.id,
        targetId: signal.targetId,
        reason: "Duplicate reactivation signal ID."
      });
      continue;
    }
    seenSignalIds.add(signal.id);
    externalByTarget.get(signal.targetId).push(signal);
  }

  const results = [];
  for (const target of graph.targetsById.values()) {
    if (target.status !== "active") continue;
    const profile = profiles.get(target.id) || null;
    const dimensions = [...(dimensionsByTarget.get(target.id) || [])].sort();
    const dimensionProfiles = {};
    const deteriorationSignals = [];
    for (const dimension of dimensions) {
      const rows = profile?.byDimension?.[dimension] || [];
      const summary = summarizeDimension(dimension, rows, thresholds);
      dimensionProfiles[dimension] = summary;
      deteriorationSignals.push(...summary.deteriorations);
    }
    const phase = leastAdvancedPhase(dimensions.map((dimension) => dimensionProfiles[dimension].phase));
    const triggers = [
      ...deteriorationSignals.map((signal, index) => ({
        id: [
          "reactivation-observed-deterioration-v1",
          target.id,
          signal.dimension,
          signal.failedEvidenceId
        ].map(encodeURIComponent).join("|"),
        targetId: target.id,
        type: "observed-deterioration",
        occurredAt: signal.occurredAt,
        reason: signal.reason,
        evidenceReference: signal.failedEvidenceId,
        previousSuccessEvidenceId: signal.previousSuccessEvidenceId,
        source: signal.source,
        dimension: signal.dimension,
        priorityRank: REACTIVATION_RANK["observed-deterioration"]
      })),
      ...(externalByTarget.get(target.id) || [])
    ].sort((left, right) =>
      left.priorityRank - right.priorityRank ||
      (left.occurredAt ?? Number.MAX_SAFE_INTEGER) - (right.occurredAt ?? Number.MAX_SAFE_INTEGER) ||
      left.id.localeCompare(right.id)
    );

    results.push({
      targetId: target.id,
      subjectId: target.subjectId,
      title: target.title,
      phase,
      phaseReason: dimensions.length
        ? "The overall phase is the least advanced phase among this target's explicitly mapped practice dimensions."
        : "No practice item is linked to a named evidence dimension, so the target remains in acquisition.",
      dimensions,
      dimensionProfiles,
      reactivation: {
        active: triggers.length > 0,
        temporary: true,
        returnPhase: phase,
        triggers
      }
    });
  }

  results.sort((left, right) =>
    left.subjectId.localeCompare(right.subjectId) ||
    left.title.localeCompare(right.title) ||
    left.targetId.localeCompare(right.targetId)
  );
  return {
    policyVersion: LEARNING_TARGET_LIFECYCLE_POLICY_VERSION,
    executionMode: "diagnostic",
    affectsLiveScheduling: false,
    thresholds,
    targetCount: results.length,
    reactivationTargetCount: results.filter((item) => item.reactivation.active).length,
    rejectedSignalCount: rejectedSignals.length,
    rejectedSignals,
    profilesByTargetId: new Map(results.map((item) => [item.targetId, item])),
    results
  };
}
