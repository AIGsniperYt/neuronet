// Explainable candidate construction for the account-owned exam-question bank.
// This policy ranks only explicitly scoped content. It does not invent review
// dates, infer that an unrecorded question is unseen, or turn marks into SRS grades.

export const EXAM_QUESTION_SELECTION_POLICY_VERSION = 1;

const DEFAULT_WEIGHTS = Object.freeze({
  coverage: 45,
  newContentVersion: 30,
  due: 55,
  weakness: 30,
  uncertainty: 18,
  skillGap: 22,
  userSelected: 100,
  futureObligation: 125
});

const DEFAULT_THRESHOLDS = Object.freeze({
  weaknessScoreRatio: 0.75,
  lowConfidence: 0.6
});

const MODES = new Set(["mixed", "coverage", "weakness", "due", "selected"]);

function asText(value) {
  return value == null ? "" : String(value).trim();
}

function stringSet(value) {
  return new Set(
    (Array.isArray(value) ? value : [])
      .map(asText)
      .filter(Boolean)
  );
}

function intersects(left, right) {
  if (!right.size) return true;
  for (const value of left) if (right.has(value)) return true;
  return false;
}

function timestamp(value) {
  if (value == null || value === "") return null;
  const numeric = typeof value === "number" ? value : Number(value);
  if (Number.isFinite(numeric) && numeric >= 0) return numeric;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

function marksRatio(awarded, available) {
  const score = Number(awarded);
  const maximum = Number(available);
  return Number.isFinite(score) && Number.isFinite(maximum) && maximum > 0 && score >= 0 && score <= maximum
    ? score / maximum
    : null;
}

function mappingValue(mapping, id) {
  if (mapping instanceof Map) return mapping.get(id);
  return mapping && typeof mapping === "object" ? mapping[id] : undefined;
}

function normalizeWeights(input = {}) {
  const weights = { ...DEFAULT_WEIGHTS };
  for (const key of Object.keys(DEFAULT_WEIGHTS)) {
    if (input[key] === undefined) continue;
    const value = Number(input[key]);
    if (!Number.isFinite(value) || value < 0) {
      throw new TypeError("weights." + key + " must be a finite non-negative number.");
    }
    weights[key] = value;
  }
  return weights;
}

function normalizeThresholds(input = {}) {
  const thresholds = { ...DEFAULT_THRESHOLDS };
  for (const key of Object.keys(DEFAULT_THRESHOLDS)) {
    if (input[key] === undefined) continue;
    const value = Number(input[key]);
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new TypeError("thresholds." + key + " must be between 0 and 1.");
    }
    thresholds[key] = value;
  }
  return thresholds;
}

function normalizeScope(scope = {}) {
  if (!scope || typeof scope !== "object" || Array.isArray(scope)) {
    throw new TypeError("scope must be an object.");
  }
  const normalized = {
    questionIds: stringSet(scope.questionIds),
    subjectId: asText(scope.subjectId),
    qualification: asText(scope.qualification),
    examBoard: asText(scope.examBoard),
    specificationRefs: stringSet(scope.specificationRefs),
    topicIds: stringSet(scope.topicIds),
    skillIds: stringSet(scope.skillIds),
    paperIds: stringSet(scope.paperIds)
  };
  if (scope.paperId) normalized.paperIds.add(asText(scope.paperId));

  const hasFiniteScope =
    normalized.questionIds.size > 0 ||
    !!normalized.subjectId ||
    !!normalized.qualification ||
    !!normalized.examBoard ||
    normalized.specificationRefs.size > 0 ||
    normalized.topicIds.size > 0 ||
    normalized.skillIds.size > 0 ||
    normalized.paperIds.size > 0;
  if (!hasFiniteScope && scope.allowUnscoped !== true) {
    throw new TypeError("A finite taught-content scope is required. Set allowUnscoped only for an explicit whole-bank request.");
  }
  return normalized;
}

function questionIdsForScope(question) {
  const context = question.context || {};
  const topicIds = stringSet(context.topicIds);
  const skillIds = stringSet(context.skillIds);
  for (const part of Array.isArray(question.parts) ? question.parts : []) {
    for (const id of Array.isArray(part.topicIds) ? part.topicIds : []) topicIds.add(asText(id));
    for (const id of Array.isArray(part.skillIds) ? part.skillIds : []) skillIds.add(asText(id));
  }
  return { topicIds, skillIds };
}

function questionMatchesScope(question, scope) {
  const context = question.context || {};
  if (scope.questionIds.size && !scope.questionIds.has(asText(question.id))) return false;
  if (scope.subjectId && asText(context.subjectId) !== scope.subjectId) return false;
  if (scope.qualification && asText(context.qualification) !== scope.qualification) return false;
  if (scope.examBoard && asText(context.examBoard) !== scope.examBoard) return false;
  if (scope.paperIds.size && !scope.paperIds.has(asText(context.paperId))) return false;
  if (scope.specificationRefs.size &&
      !intersects(stringSet(context.specificationRefs), scope.specificationRefs)) return false;

  const links = questionIdsForScope(question);
  if (scope.topicIds.size && !intersects(links.topicIds, scope.topicIds)) return false;
  if (scope.skillIds.size && !intersects(links.skillIds, scope.skillIds)) return false;
  return true;
}

function calculateRecentSignals(attempts, questionVersion, recentAttemptLimit) {
  const currentVersionAttempts = attempts
    .filter((attempt) => Number(attempt?.questionVersion || 1) === questionVersion)
    .sort((a, b) => Number(b.occurredAt || 0) - Number(a.occurredAt || 0));
  const recent = currentVersionAttempts.slice(0, recentAttemptLimit);
  const marked = recent.filter((attempt) =>
    attempt?.outcome?.awardedMarks != null &&
    attempt?.outcome?.availableMarks != null &&
    Number.isFinite(Number(attempt.outcome.awardedMarks)) &&
    Number.isFinite(Number(attempt.outcome.availableMarks)) &&
    Number(attempt.outcome.availableMarks) > 0
  );

  const availableMarks = marked.reduce((sum, attempt) => sum + Number(attempt.outcome.availableMarks), 0);
  const awardedMarks = marked.reduce((sum, attempt) => sum + Number(attempt.outcome.awardedMarks), 0);
  const recentScoreRatio = availableMarks > 0 ? awardedMarks / availableMarks : null;

  const confidences = recent
    .map((attempt) => attempt?.outcome?.confidence)
    .filter((value) => Number.isFinite(Number(value)) && value != null)
    .map(Number);
  const recentConfidence = confidences.length
    ? confidences.reduce((sum, value) => sum + value, 0) / confidences.length
    : null;

  const skillTotals = new Map();
  for (const attempt of recent) {
    for (const part of Array.isArray(attempt.parts) ? attempt.parts : []) {
      const skillIds = stringSet(part.skillIds);
      if (!skillIds.size) continue;
      const partAvailable = Number(part.availableMarks);
      const partAwarded = part.awardedMarks == null ? NaN : Number(part.awardedMarks);
      const hasMarks = part.availableMarks != null && Number.isFinite(partAvailable) && partAvailable > 0;
      const gap = hasMarks && Number.isFinite(partAwarded)
        ? Math.max(0, Math.min(1, (partAvailable - partAwarded) / partAvailable))
        : (Array.isArray(part.lostMarkReasons) && part.lostMarkReasons.length ? 1 : null);
      if (gap == null) continue;
      for (const skillId of skillIds) {
        const previous = skillTotals.get(skillId) || { gapTotal: 0, observations: 0 };
        previous.gapTotal += gap;
        previous.observations += 1;
        skillTotals.set(skillId, previous);
      }
    }
  }

  const skillGaps = [...skillTotals.entries()]
    .map(([id, value]) => ({
      id,
      gap: value.observations ? value.gapTotal / value.observations : 0
    }))
    .sort((a, b) => b.gap - a.gap || a.id.localeCompare(b.id));
  const weakSkillIds = skillGaps.filter((skill) => skill.gap > 0).map((skill) => skill.id);
  const meanSkillGap = skillGaps.length
    ? skillGaps.reduce((sum, skill) => sum + skill.gap, 0) / skillGaps.length
    : 0;

  return {
    currentVersionAttempts,
    recent,
    recentScoreRatio,
    recentConfidence,
    weakSkillIds,
    meanSkillGap
  };
}

function openMappedRepairActionIds(attempts, questionVersion) {
  const completed = new Set((attempts || [])
    .filter((attempt) => {
      const outcomeMarked = String(attempt?.outcome?.markingStatus || "unmarked") !== "unmarked" &&
        Number.isFinite(Number(attempt?.outcome?.awardedMarks)) &&
        Number.isFinite(Number(attempt?.outcome?.availableMarks)) && Number(attempt.outcome.availableMarks) > 0;
      const unitMarked = [...(attempt?.parts || []), ...(attempt?.criterionOutcomes || [])]
        .some((unit) => marksRatio(unit?.awardedMarks, unit?.availableMarks) !== null);
      return outcomeMarked || unitMarked;
    })
    .flatMap((attempt) => Array.isArray(attempt?.completedActionIds) ? attempt.completedActionIds.map(asText) : []));
  const actionIds = new Set();
  for (const attempt of attempts || []) {
    if (Number(attempt?.questionVersion || 1) !== questionVersion) continue;
    const attemptId = asText(attempt.id || attempt.attemptId);
    if (!attemptId) continue;
    const parts = Array.isArray(attempt.parts) ? attempt.parts : [];
    const criteria = Array.isArray(attempt.criterionOutcomes) ? attempt.criterionOutcomes : [];
    const mappedPartObjectives = new Set(parts
      .filter((part) => marksRatio(part?.awardedMarks, part?.availableMarks) !== null)
      .flatMap((part) => Array.isArray(part.objectiveIds) ? part.objectiveIds.map(asText) : []));
    const failedUnits = [
      ...parts.filter((part) => {
        const ratio = marksRatio(part?.awardedMarks, part?.availableMarks);
        return ratio !== null && ratio < 1;
      }),
      ...criteria.filter((criterion) => {
        const ratio = marksRatio(criterion?.awardedMarks, criterion?.availableMarks);
        return ratio !== null && ratio < 1 &&
          !((criterion.objectiveIds || []).some((id) => mappedPartObjectives.has(asText(id))));
      })
    ];
    for (const objectiveId of [...new Set(failedUnits.flatMap((unit) =>
      Array.isArray(unit.objectiveIds) ? unit.objectiveIds.map(asText) : []
    ).filter(Boolean))]) {
      const actionId = "repair:exam-question:" + encodeURIComponent(attemptId) + ":" + encodeURIComponent(objectiveId);
      if (!completed.has(actionId)) actionIds.add(actionId);
    }
  }
  return [...actionIds].sort((a, b) => a.localeCompare(b));
}

function contribution(weight, ratio, label, code, reasons) {
  const value = weight * Math.max(0, Math.min(1, ratio));
  if (value > 0) reasons.push({ code, label, contribution: value });
  return value;
}

/**
 * Build ranked candidates from a finite selected scope.
 *
 * dueAtByQuestion is supplied by the planner and is never inferred here.
 * Candidate duration estimates are also left to attemptTimingPolicy/the caller.
 */
export function buildExamQuestionCandidates({
  questions = [],
  attempts = [],
  scope = {},
  mode = "mixed",
  now = Date.now(),
  dueAtByQuestion = {},
  preferredQuestionIds = [],
  futureObligationQuestionIds = [],
  weights: weightInput = {},
  thresholds: thresholdInput = {},
  recentAttemptLimit = 3,
  durationEstimateByQuestionId = {}
} = {}) {
  if (!MODES.has(mode)) throw new TypeError("Unsupported exam-question selection mode.");
  const currentTime = timestamp(now);
  if (currentTime == null) throw new TypeError("now must be a valid non-negative timestamp.");
  const limit = Number(recentAttemptLimit);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    throw new TypeError("recentAttemptLimit must be a safe integer between 1 and 50.");
  }

  const selectedScope = normalizeScope(scope);
  const weights = normalizeWeights(weightInput);
  const thresholds = normalizeThresholds(thresholdInput);
  const preferred = stringSet(preferredQuestionIds);
  const futureObligations = stringSet(futureObligationQuestionIds);
  const attemptsByQuestion = new Map();

  for (const attempt of Array.isArray(attempts) ? attempts : []) {
    const id = attempt?.target?.kind === "exam-question" ? asText(attempt.target.id) : "";
    if (!id) continue;
    const group = attemptsByQuestion.get(id) || [];
    group.push(attempt);
    attemptsByQuestion.set(id, group);
  }

  const seenIds = new Set();
  const candidates = [];
  for (const question of Array.isArray(questions) ? questions : []) {
    const id = asText(question?.id);
    if (!id) continue;
    if (seenIds.has(id)) throw new TypeError("Duplicate exam-question ID in candidate input: " + id);
    seenIds.add(id);
    if (question.status === "archived" || !questionMatchesScope(question, selectedScope)) continue;

    const questionVersion = Math.max(1, Math.floor(Number(question.contentVersion) || 1));
    const questionAttempts = (attemptsByQuestion.get(id) || [])
      .slice()
      .sort((a, b) => Number(b.occurredAt || 0) - Number(a.occurredAt || 0));
    const signals = calculateRecentSignals(questionAttempts, questionVersion, limit);
    const actionIds = openMappedRepairActionIds(questionAttempts, questionVersion);
    const hasMappedRepair = actionIds.length > 0;
    const hasAnyAttempt = questionAttempts.length > 0;
    const hasCurrentVersionAttempt = signals.currentVersionAttempts.length > 0;
    const isCoverage = !hasAnyAttempt || !hasCurrentVersionAttempt;
    const isNewContentVersion = hasAnyAttempt && !hasCurrentVersionAttempt;
    const isSelected = preferred.has(id);
    const isFutureObligation = futureObligations.has(id);
    const dueAt = timestamp(mappingValue(dueAtByQuestion, id));
    const isDue = dueAt != null && dueAt <= currentTime;

    const reasons = [];
    let priorityScore = 0;
    if (!hasAnyAttempt) {
      priorityScore += weights.coverage;
      reasons.push({ code: "not-yet-attempted", label: "Not yet attempted in NeuroNet", contribution: weights.coverage });
    } else if (isNewContentVersion) {
      priorityScore += weights.newContentVersion;
      reasons.push({ code: "new-content-version", label: "Question content has changed since the last attempt", contribution: weights.newContentVersion });
    }
    if (isDue) {
      priorityScore += weights.due;
      reasons.push({ code: "explicitly-due", label: "Review date supplied by the planner has arrived", contribution: weights.due });
    }
    if (signals.recentScoreRatio != null &&
        signals.recentScoreRatio < thresholds.weaknessScoreRatio) {
      const gap = (thresholds.weaknessScoreRatio - signals.recentScoreRatio) /
        Math.max(thresholds.weaknessScoreRatio, 0.000001);
      priorityScore += contribution(
        weights.weakness,
        gap,
        "Recent marked attempts show a knowledge or application gap",
        "recent-mark-loss",
        reasons
      );
    }
    if (signals.recentConfidence != null &&
        signals.recentConfidence < thresholds.lowConfidence) {
      const gap = (thresholds.lowConfidence - signals.recentConfidence) /
        Math.max(thresholds.lowConfidence, 0.000001);
      priorityScore += contribution(
        weights.uncertainty,
        gap,
        "Recent attempts carry low reported confidence",
        "low-confidence",
        reasons
      );
    }
    if (signals.meanSkillGap > 0) {
      priorityScore += contribution(
        weights.skillGap,
        signals.meanSkillGap,
        "Part-level evidence identifies a skill gap",
        "skill-gap",
        reasons
      );
    }
    if (isSelected) {
      priorityScore += weights.userSelected;
      reasons.push({ code: "user-selected", label: "Selected by the learner", contribution: weights.userSelected });
    }
    if (isFutureObligation) {
      priorityScore += weights.futureObligation;
      reasons.push({ code: "future-obligation", label: "Unresolved from a previous learning session", contribution: weights.futureObligation });
    }
    if (hasMappedRepair) {
      priorityScore += weights.futureObligation;
      reasons.push({ code: "objective-repair", label: "Mapped objective repair/retest remains open", contribution: weights.futureObligation });
    }

    const hasWeakness = signals.recentScoreRatio != null &&
      signals.recentScoreRatio < thresholds.weaknessScoreRatio ||
      signals.recentConfidence != null &&
      signals.recentConfidence < thresholds.lowConfidence ||
      signals.meanSkillGap > 0;

    const eligible =
      mode === "mixed" ? (isCoverage || isDue || hasWeakness || isSelected || hasMappedRepair) :
      mode === "coverage" ? (isCoverage || isSelected) :
      mode === "weakness" ? (hasWeakness || isSelected || isFutureObligation || hasMappedRepair) :
      mode === "due" ? (isDue || isSelected || isFutureObligation || hasMappedRepair) :
      isSelected || isFutureObligation || hasMappedRepair;
    if (!eligible && !isFutureObligation) continue;

    const historyLast = questionAttempts[0] || null;
    const latestCurrent = signals.currentVersionAttempts[0] || null;
    const rawDuration = mappingValue(durationEstimateByQuestionId, id);
    const durationNumber = rawDuration == null ? null : Number(rawDuration);
    const suppliedDuration = Number.isFinite(durationNumber) && durationNumber > 0
      ? durationNumber
      : null;
    const reasonText = reasons.map((reason) => reason.label).join("; ");
    const coverageTopicIds = [...questionIdsForScope(question).topicIds].sort();
    const objectiveIds = [...new Set([
      ...(Array.isArray(question.parts) ? question.parts.flatMap((part) => part.objectiveIds || []) : []),
      ...(Array.isArray(question.markSchemeCriteria) ? question.markSchemeCriteria.flatMap((criterion) => criterion.objectiveIds || []) : [])
    ].map(asText).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    candidates.push({
      coverageTopicIds,
      objectiveIds,
      actionIds,
      id: "exam-question:" + id,
      kind: "exam-question",
      futureObligation: isFutureObligation,
      questionId: id,
      questionVersion,
      priorityScore,
      selectionReason: reasonText || "Selected by the requested practice mode",
      reasons,
      decisionInputs: {
        model: "exam-question-selection",
        policyVersion: EXAM_QUESTION_SELECTION_POLICY_VERSION,
        mode,
        scope: {
          questionIds: [...selectedScope.questionIds],
          subjectId: selectedScope.subjectId,
          qualification: selectedScope.qualification,
          examBoard: selectedScope.examBoard,
          specificationRefs: [...selectedScope.specificationRefs],
          topicIds: [...selectedScope.topicIds],
          skillIds: [...selectedScope.skillIds],
          paperIds: [...selectedScope.paperIds]
        },
        questionVersion,
        coverageTopicIds,
        attemptCount: questionAttempts.length,
        currentVersionAttemptCount: signals.currentVersionAttempts.length,
        recentScoreRatio: signals.recentScoreRatio,
        recentConfidence: signals.recentConfidence,
        weakSkillIds: [...signals.weakSkillIds],
        meanSkillGap: signals.meanSkillGap,
        evidenceReferences: signals.recent.map((attempt) => ({
          id: String(attempt.id || ""),
          occurredAt: Number(attempt.occurredAt) || null,
          questionVersion: Number(attempt.questionVersion) || 1,
          awardedMarks: attempt.outcome?.awardedMarks == null ? null : Number(attempt.outcome.awardedMarks),
          availableMarks: attempt.outcome?.availableMarks == null ? null : Number(attempt.outcome.availableMarks),
          confidence: attempt.outcome?.confidence == null ? null : Number(attempt.outcome.confidence),
          markingStatus: String(attempt.outcome?.markingStatus || "unknown"),
          parts: (Array.isArray(attempt.parts) ? attempt.parts : []).map((part) => ({
            partId: String(part.partId || ""),
            awardedMarks: part.awardedMarks == null ? null : Number(part.awardedMarks),
            availableMarks: part.availableMarks == null ? null : Number(part.availableMarks),
            skillIds: Array.isArray(part.skillIds) ? [...part.skillIds] : [],
            lostMarkReasons: Array.isArray(part.lostMarkReasons) ? [...part.lostMarkReasons] : []
          }))
        })),
        attemptHistoryReferences: questionAttempts.slice(0, limit).map((attempt) => ({
          id: String(attempt.id || ""),
          occurredAt: Number(attempt.occurredAt) || null,
          questionVersion: Number(attempt.questionVersion) || 1,
          markingStatus: String(attempt.outcome?.markingStatus || "unknown")
        })),
        coverage: isCoverage,
        changedContentVersion: isNewContentVersion,
        dueAt,
        learnerSelected: isSelected,
        futureObligation: isFutureObligation,
        weights: { ...weights },
        thresholds: { ...thresholds },
        factors: reasons.map((reason) => ({ ...reason })),
        score: priorityScore,
        durationEstimateMs: suppliedDuration
      },
      exposureState: hasAnyAttempt ? "previously-seen" : "unknown",
      coverageState: !hasAnyAttempt
        ? "never-attempted"
        : isNewContentVersion
          ? "new-content-version"
          : "current-version-attempted",
      attemptCount: questionAttempts.length,
      currentVersionAttemptCount: signals.currentVersionAttempts.length,
      lastAttemptAt: historyLast ? timestamp(historyLast.occurredAt) : null,
      latestCurrentVersionAttemptAt: latestCurrent ? timestamp(latestCurrent.occurredAt) : null,
      recentScoreRatio: signals.recentScoreRatio,
      recentConfidence: signals.recentConfidence,
      weakSkillIds: signals.weakSkillIds,
      dueAt,
      estimatedDurationMs: suppliedDuration
    });
  }

  candidates.sort((a, b) =>
    b.priorityScore - a.priorityScore ||
    (a.dueAt ?? Number.POSITIVE_INFINITY) - (b.dueAt ?? Number.POSITIVE_INFINITY) ||
    (a.lastAttemptAt ?? 0) - (b.lastAttemptAt ?? 0) ||
    a.questionId.localeCompare(b.questionId)
  );
  return candidates;
}

export function getExamQuestionSelectionDefaults() {
  return {
    weights: { ...DEFAULT_WEIGHTS },
    thresholds: { ...DEFAULT_THRESHOLDS },
    recentAttemptLimit: 3
  };
}
