import { LOST_MARK_REASON_CODES } from "./examQuestionEvidence.js";

function validNonNegative(value) {
  return value != null && Number.isFinite(Number(value)) && Number(value) >= 0
    ? Number(value)
    : null;
}

function compareAttempts(left, right) {
  return left.occurredAt - right.occurredAt || left.id.localeCompare(right.id);
}

function revisionsForAttempt(attempt, revisions) {
  const attemptId = String(attempt?.id || "").trim();
  const questionId = attempt?.target?.kind === "exam-question"
    ? String(attempt.target.id || "").trim()
    : "";
  const questionVersion = Number(attempt?.questionVersion);
  if (!attemptId || !questionId || !Number.isSafeInteger(questionVersion)) return [];

  return revisions.filter((revision) =>
    String(revision?.correctsAttemptId || "") === attemptId &&
    revision?.target?.kind === "exam-question" &&
    String(revision.target.id || "") === questionId &&
    Number(revision.questionVersion) === questionVersion &&
    Number.isSafeInteger(Number(revision.revisionNumber)) &&
    Number(revision.revisionNumber) > 0 &&
    validNonNegative(revision?.outcome?.awardedMarks) !== null &&
    validNonNegative(revision?.outcome?.availableMarks) > 0 &&
    validNonNegative(revision?.outcome?.awardedMarks) <= validNonNegative(revision?.outcome?.availableMarks)
  ).sort((left, right) =>
    Number(left.revisionNumber) - Number(right.revisionNumber) ||
    Number(left.occurredAt || 0) - Number(right.occurredAt || 0) ||
    String(left.id || "").localeCompare(String(right.id || ""))
  );
}

function attemptProjection(attempt, revision = null, revisionCount = 0) {
  const occurredAt = validNonNegative(attempt?.occurredAt);
  const originalAwarded = validNonNegative(attempt?.outcome?.awardedMarks);
  const originalAvailable = validNonNegative(attempt?.outcome?.availableMarks);
  const effectiveOutcome = revision?.outcome || attempt?.outcome || {};
  const awarded = validNonNegative(effectiveOutcome.awardedMarks);
  const available = validNonNegative(effectiveOutcome.availableMarks);
  const hasMarks = awarded !== null && available !== null && awarded <= available;
  const hasOriginalMarks = originalAwarded !== null && originalAvailable !== null &&
    originalAwarded <= originalAvailable;
  const answeringTimeMs = validNonNegative(attempt?.timing?.answeringTimeMs);
  return {
    id: String(attempt?.id || ""),
    occurredAt,
    questionVersion: Number.isSafeInteger(Number(attempt?.questionVersion))
      ? Number(attempt.questionVersion)
      : null,
    awardedMarks: hasMarks ? awarded : null,
    availableMarks: hasMarks ? available : null,
    scoreRatio: hasMarks && available > 0 ? awarded / available : null,
    originalAwardedMarks: hasOriginalMarks ? originalAwarded : null,
    originalAvailableMarks: hasOriginalMarks ? originalAvailable : null,
    answeringTimeMs,
    corrected: Boolean(revision),
    correctionRevisionNumber: revision ? Number(revision.revisionNumber) : null,
    correctionRevisionCount: revisionCount,
    correctionReason: revision ? String(revision.correctionReason || "") : "",
    markingStatus: effectiveOutcome.markingStatus || "unmarked",
    markingSource: effectiveOutcome.markingSource || "unknown",
    // Criterion outcomes belong to the immutable attempt. Overall-mark
    // corrections do not silently rewrite criterion judgements.
    criterionOutcomes: Array.isArray(attempt?.criterionOutcomes)
      ? attempt.criterionOutcomes.filter((item) => item && typeof item === "object").map((item) => ({
          criterionId: String(item.criterionId || ""),
          status: String(item.status || ""),
          awardedMarks: validNonNegative(item.awardedMarks),
          availableMarks: validNonNegative(item.availableMarks)
        })).filter((item) => item.criterionId)
      : [],
    lostMarkReasonCodes: Array.isArray(attempt?.lostMarkReasonCodes)
      ? [...new Set(attempt.lostMarkReasonCodes.map(String).filter((code) => Object.hasOwn(LOST_MARK_REASON_CODES, code)))]
      : [],
    lostMarkReasonNote: String(attempt?.lostMarkReasonNote || ""),
    partOutcomes: Array.isArray(attempt?.parts)
      ? attempt.parts.filter((item) => item && typeof item === "object").map((item) => ({
          partId: String(item.partId || ""),
          lostMarkReasonCodes: Array.isArray(item.lostMarkReasonCodes)
            ? [...new Set(item.lostMarkReasonCodes.map(String).filter((code) => Object.hasOwn(LOST_MARK_REASON_CODES, code)))]
            : [],
          lostMarkReasonNote: String(item.lostMarkReasonNote || "")
        })).filter((item) => item.partId)
      : []
  };
}

function sumMarks(attempts) {
  let awarded = 0;
  let available = 0;
  let markedAttemptCount = 0;
  for (const attempt of attempts) {
    if (attempt.awardedMarks === null || attempt.availableMarks === null || attempt.availableMarks <= 0) continue;
    awarded += attempt.awardedMarks;
    available += attempt.availableMarks;
    markedAttemptCount += 1;
  }
  return {
    awarded,
    available,
    markedAttemptCount,
    scoreRatio: available > 0 ? awarded / available : null
  };
}

function criteriaForVersion(question, version) {
  const currentVersion = Number(question?.contentVersion || 1);
  if (Number(version) === currentVersion) {
    return Array.isArray(question?.markSchemeCriteria) ? question.markSchemeCriteria : [];
  }
  const snapshot = (Array.isArray(question?.contentHistory) ? question.contentHistory : [])
    .find((item) => Number(item?.version) === Number(version));
  return Array.isArray(snapshot?.markSchemeCriteria) ? snapshot.markSchemeCriteria : [];
}

function summarizeCriterionDiagnostics(question, attempts) {
  const groups = new Map();
  for (const attempt of attempts) {
    const version = attempt.questionVersion;
    if (!Number.isSafeInteger(version)) continue;
    const definitions = criteriaForVersion(question, version);
    const definitionsById = new Map(definitions.map((item) => [String(item.id), item]));
    for (const outcome of attempt.criterionOutcomes || []) {
      const definition = definitionsById.get(outcome.criterionId);
      // Ignore orphaned IDs rather than inventing a criterion label or
      // associating an outcome with a different content version.
      if (!definition || outcome.status === "not-applicable") continue;
      const key = version + ":" + outcome.criterionId;
      const current = groups.get(key) || {
        id: outcome.criterionId,
        contentVersion: version,
        text: String(definition.text || ""),
        category: String(definition.category || ""),
        attemptCount: 0,
        achievedCount: 0,
        missedCount: 0,
        partialCount: 0,
        uncertainCount: 0,
        awardedMarks: 0,
        availableMarks: 0,
        markedCount: 0
      };
      current.attemptCount += 1;
      if (outcome.status === "achieved") current.achievedCount += 1;
      else if (outcome.status === "missed") current.missedCount += 1;
      else if (outcome.status === "partial") current.partialCount += 1;
      else if (outcome.status === "uncertain") current.uncertainCount += 1;
      if (outcome.awardedMarks !== null && outcome.availableMarks !== null &&
          outcome.availableMarks > 0 && outcome.awardedMarks <= outcome.availableMarks) {
        current.awardedMarks += outcome.awardedMarks;
        current.availableMarks += outcome.availableMarks;
        current.markedCount += 1;
      }
      groups.set(key, current);
    }
  }
  return [...groups.values()].map((item) => ({
    ...item,
    achievedRate: item.attemptCount
      ? item.achievedCount / item.attemptCount
      : null,
    marksRatio: item.availableMarks > 0
      ? item.awardedMarks / item.availableMarks
      : null
  })).sort((left, right) =>
    left.contentVersion - right.contentVersion ||
    left.text.localeCompare(right.text) ||
    left.id.localeCompare(right.id)
  );
}

function summarizeLostMarkReasons(attempts) {
  const counts = new Map();
  for (const attempt of attempts) {
    const codeSelections = [
      ...(attempt.lostMarkReasonCodes || []),
      ...(attempt.partOutcomes || []).flatMap((part) => part.lostMarkReasonCodes || [])
    ];
    for (const code of codeSelections) {
      const current = counts.get(code) || { code, label: LOST_MARK_REASON_CODES[code], occurrences: 0, attemptIds: new Set() };
      current.occurrences += 1;
      current.attemptIds.add(attempt.id);
      counts.set(code, current);
    }
  }
  return [...counts.values()].map((item) => ({
    code: item.code,
    label: item.label,
    occurrences: item.occurrences,
    attemptCount: item.attemptIds.size
  })).sort((left, right) =>
    right.occurrences - left.occurrences || left.code.localeCompare(right.code)
  );
}

function summarizeQuestion(question, attempts) {
  const ordered = attempts
    .filter((attempt) => attempt.id && attempt.occurredAt !== null)
    .sort(compareAttempts);
  const first = ordered[0] || null;
  const latest = ordered[ordered.length - 1] || null;
  // Content versions can change the prompt, mark scheme and denominator. Compare
  // best scores only within the latest attempted version, never across revisions.
  const bestVersion = latest?.questionVersion ?? null;
  let best = null;
  for (const attempt of ordered) {
    if (attempt.scoreRatio === null) continue;
    if (bestVersion !== null && attempt.questionVersion !== bestVersion) continue;
    if (!best || attempt.scoreRatio > best.scoreRatio ||
        (attempt.scoreRatio === best.scoreRatio && compareAttempts(best, attempt) < 0)) {
      best = attempt;
    }
  }
  const timed = ordered.filter((attempt) => attempt.answeringTimeMs !== null);
  const marked = ordered.filter((attempt) =>
    attempt.awardedMarks !== null && attempt.availableMarks !== null
  );
  const corrected = ordered.filter((attempt) => attempt.corrected);
  return {
    questionId: String(question.id),
    subjectId: String(question.context?.subjectId || ""),
    topicIds: [...new Set((Array.isArray(question.context?.topicIds) ? question.context.topicIds : [])
      .map(String).map((value) => value.trim()).filter(Boolean))],
    attemptCount: ordered.length,
    correctedAttemptCount: corrected.length,
    correctionRevisionCount: corrected.reduce((sum, attempt) => sum + attempt.correctionRevisionCount, 0),
    first,
    latest,
    best,
    marks: sumMarks(marked),
    timedAttemptCount: timed.length,
    totalAnsweringTimeMs: timed.reduce((sum, attempt) => sum + attempt.answeringTimeMs, 0),
    meanAnsweringTimeMs: timed.length
      ? timed.reduce((sum, attempt) => sum + attempt.answeringTimeMs, 0) / timed.length
      : null,
    criterionDiagnostics: summarizeCriterionDiagnostics(question, ordered),
    lostMarkReasonDiagnostics: summarizeLostMarkReasons(ordered),
    _attempts: ordered
  };
}

function summarizeGroup(key, questionRows) {
  const attemptCount = questionRows.reduce((sum, row) => sum + row.attemptCount, 0);
  const attemptedQuestionCount = questionRows.filter((row) => row.attemptCount > 0).length;
  const allAttempts = questionRows.flatMap((row) => row._attempts);
  const marks = sumMarks(allAttempts);
  const timedAttempts = allAttempts.filter((attempt) => attempt.answeringTimeMs !== null);
  return {
    id: key,
    questionCount: questionRows.length,
    attemptedQuestionCount,
    coverageRatio: questionRows.length ? attemptedQuestionCount / questionRows.length : null,
    attemptCount,
    correctedAttemptCount: allAttempts.filter((attempt) => attempt.corrected).length,
    correctionRevisionCount: allAttempts.reduce((sum, attempt) => sum + attempt.correctionRevisionCount, 0),
    marks,
    timedAttemptCount: timedAttempts.length,
    meanAnsweringTimeMs: timedAttempts.length
      ? timedAttempts.reduce((sum, attempt) => sum + attempt.answeringTimeMs, 0) / timedAttempts.length
      : null
  };
}

/**
 * Read-only Tracker projection over canonical exam-question, attempt and marking-revision records.
 * A correction changes the effective mark for its original attempt; it never becomes
 * another attempt and never changes the immutable source attempt.
 */
export function buildExamQuestionTrackerAnalytics({
  questions = [],
  attempts = [],
  markingRevisions = [],
  subjectId = null
} = {}) {
  if (!Array.isArray(questions) || !Array.isArray(attempts) || !Array.isArray(markingRevisions)) {
    throw new TypeError("questions, attempts and markingRevisions must be arrays.");
  }
  const activeQuestions = questions.filter((question) =>
    question && String(question.id || "").trim() && question.status !== "archived" &&
    (!subjectId || String(question.context?.subjectId || "") === String(subjectId))
  );
  const activeIds = new Set(activeQuestions.map((question) => String(question.id)));
  const attemptsByQuestion = new Map(activeQuestions.map((question) => [String(question.id), []]));
  const seenAttemptIds = new Set();
  const revisionsByAttempt = new Map();

  for (const revision of markingRevisions) {
    const attemptId = String(revision?.correctsAttemptId || "").trim();
    const questionId = revision?.target?.kind === "exam-question"
      ? String(revision.target.id || "").trim()
      : "";
    if (!attemptId || !activeIds.has(questionId)) continue;
    const list = revisionsByAttempt.get(attemptId) || [];
    list.push(revision);
    revisionsByAttempt.set(attemptId, list);
  }

  for (const attempt of attempts) {
    const id = String(attempt?.id || "").trim();
    const questionId = attempt?.target?.kind === "exam-question"
      ? String(attempt.target.id || "").trim()
      : "";
    if (!id || !activeIds.has(questionId) || seenAttemptIds.has(id)) continue;
    seenAttemptIds.add(id);
    const revisions = revisionsForAttempt(attempt, revisionsByAttempt.get(id) || []);
    const revision = revisions[revisions.length - 1] || null;
    attemptsByQuestion.get(questionId).push(
      attemptProjection(attempt, revision, revisions.length)
    );
  }

  const internalRows = activeQuestions.map((question) => summarizeQuestion(
    question,
    attemptsByQuestion.get(String(question.id)) || []
  ));
  const questionRows = internalRows.map(({ _attempts, ...row }) => ({
    ...row,
    title: String(activeQuestions.find((question) => String(question.id) === row.questionId)?.context?.questionNumber
      ? "Q" + activeQuestions.find((question) => String(question.id) === row.questionId).context.questionNumber
      : String(activeQuestions.find((question) => String(question.id) === row.questionId)?.prompt || "")
        .trim().split("\n")[0].slice(0, 90) || "Untitled question")
  })).sort((left, right) => left.title.localeCompare(right.title) || left.questionId.localeCompare(right.questionId));

  const subjectGroups = new Map();
  for (const row of internalRows) {
    const key = row.subjectId || "unassigned";
    const list = subjectGroups.get(key) || [];
    list.push(row);
    subjectGroups.set(key, list);
  }
  const topicGroups = new Map();
  for (const row of internalRows) {
    for (const topicId of row.topicIds) {
      const list = topicGroups.get(topicId) || [];
      list.push(row);
      topicGroups.set(topicId, list);
    }
  }
  const subjects = [...subjectGroups.entries()]
    .map(([key, rows]) => summarizeGroup(key, rows))
    .sort((left, right) => left.id.localeCompare(right.id));
  const topics = [...topicGroups.entries()]
    .map(([key, rows]) => summarizeGroup(key, rows))
    .sort((left, right) => left.id.localeCompare(right.id));
  const overall = summarizeGroup("all", internalRows);

  return {
    questionCount: activeQuestions.length,
    attemptedQuestionCount: overall.attemptedQuestionCount,
    coverageRatio: overall.coverageRatio,
    attemptCount: overall.attemptCount,
    correctedAttemptCount: overall.correctedAttemptCount,
    correctionRevisionCount: overall.correctionRevisionCount,
    marks: overall.marks,
    timedAttemptCount: overall.timedAttemptCount,
    meanAnsweringTimeMs: overall.meanAnsweringTimeMs,
    lostMarkReasonDiagnostics: summarizeLostMarkReasons(internalRows.flatMap((row) => row._attempts)),
    subjects,
    topics,
    questions: questionRows
  };
}
