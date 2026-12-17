function validNonNegative(value) {
  return value != null && Number.isFinite(Number(value)) && Number(value) >= 0
    ? Number(value)
    : null;
}

function compareAttempts(left, right) {
  return left.occurredAt - right.occurredAt || left.id.localeCompare(right.id);
}

function attemptProjection(attempt) {
  const occurredAt = validNonNegative(attempt?.occurredAt);
  const awarded = validNonNegative(attempt?.outcome?.awardedMarks);
  const available = validNonNegative(attempt?.outcome?.availableMarks);
  const hasMarks = awarded !== null && available !== null && awarded <= available;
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
    answeringTimeMs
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
  const ordered = attempts.map(attemptProjection)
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
  return {
    questionId: String(question.id),
    subjectId: String(question.context?.subjectId || ""),
    topicIds: [...new Set((Array.isArray(question.context?.topicIds) ? question.context.topicIds : [])
      .map(String).map((value) => value.trim()).filter(Boolean))],
    attemptCount: ordered.length,
    first,
    latest,
    best,
    marks: sumMarks(marked),
    timedAttemptCount: timed.length,
    totalAnsweringTimeMs: timed.reduce((sum, attempt) => sum + attempt.answeringTimeMs, 0),
    meanAnsweringTimeMs: timed.length
      ? timed.reduce((sum, attempt) => sum + attempt.answeringTimeMs, 0) / timed.length
      : null
  };
}

function summarizeGroup(key, questionRows) {
  const attemptCount = questionRows.reduce((sum, row) => sum + row.attemptCount, 0);
  const attemptedQuestionCount = questionRows.filter((row) => row.attemptCount > 0).length;
  const allAttempts = questionRows.flatMap((row) => row._attempts).map(attemptProjection);
  const marks = sumMarks(allAttempts);
  const timedAttempts = allAttempts.filter((attempt) => attempt.answeringTimeMs !== null);
  return {
    id: key,
    questionCount: questionRows.length,
    attemptedQuestionCount,
    coverageRatio: questionRows.length ? attemptedQuestionCount / questionRows.length : null,
    attemptCount,
    marks,
    timedAttemptCount: timedAttempts.length,
    meanAnsweringTimeMs: timedAttempts.length
      ? timedAttempts.reduce((sum, attempt) => sum + attempt.answeringTimeMs, 0) / timedAttempts.length
      : null
  };
}

/**
 * Read-only Tracker projection over canonical exam-question and attempt records.
 * Inputs are expected to come from the active workspace's account-scoped DB APIs.
 * Archived questions are intentionally excluded from active coverage and their
 * historical attempts are not counted in active subject/topic aggregates.
 */
export function buildExamQuestionTrackerAnalytics({
  questions = [],
  attempts = [],
  subjectId = null
} = {}) {
  if (!Array.isArray(questions) || !Array.isArray(attempts)) {
    throw new TypeError("questions and attempts must be arrays.");
  }
  const activeQuestions = questions.filter((question) =>
    question && String(question.id || "").trim() && question.status !== "archived" &&
    (!subjectId || String(question.context?.subjectId || "") === String(subjectId))
  );
  const activeIds = new Set(activeQuestions.map((question) => String(question.id)));
  const attemptsByQuestion = new Map(activeQuestions.map((question) => [String(question.id), []]));
  const seenAttemptIds = new Set();

  for (const attempt of attempts) {
    const id = String(attempt?.id || "").trim();
    const questionId = attempt?.target?.kind === "exam-question"
      ? String(attempt.target.id || "").trim()
      : "";
    if (!id || !activeIds.has(questionId) || seenAttemptIds.has(id)) continue;
    seenAttemptIds.add(id);
    attemptsByQuestion.get(questionId).push(attempt);
  }

  const questionRows = activeQuestions.map((question) => {
    const row = summarizeQuestion(question, attemptsByQuestion.get(String(question.id)) || []);
    return {
      ...row,
      title: String(question.context?.questionNumber
        ? "Q" + question.context.questionNumber
        : String(question.prompt || "").trim().split("\n")[0].slice(0, 90) || "Untitled question")
    };
  }).sort((left, right) => left.title.localeCompare(right.title) || left.questionId.localeCompare(right.questionId));

  const internalRows = questionRows.map((row) => ({
    ...row,
    _attempts: attemptsByQuestion.get(row.questionId) || []
  }));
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
    marks: overall.marks,
    timedAttemptCount: overall.timedAttemptCount,
    meanAnsweringTimeMs: overall.meanAnsweringTimeMs,
    subjects,
    topics,
    questions: questionRows
  };
}
