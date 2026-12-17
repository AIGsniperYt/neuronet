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
    markingSource: effectiveOutcome.markingSource || "unknown"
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
    subjects,
    topics,
    questions: questionRows
  };
}
