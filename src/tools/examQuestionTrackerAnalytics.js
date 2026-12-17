// Read-only analytics over canonical exam-question and attempt records.
// This module deliberately does not mutate source records or persist projections.

function finiteNonNegative(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function attemptQuestionId(attempt) {
  return attempt?.target?.kind === "exam-question"
    ? String(attempt.target.id || "")
    : "";
}

function compareAttempts(left, right) {
  const leftTime = finiteNonNegative(left?.occurredAt);
  const rightTime = finiteNonNegative(right?.occurredAt);
  if (leftTime !== null && rightTime !== null && leftTime !== rightTime) return leftTime - rightTime;
  if (leftTime === null && rightTime !== null) return -1;
  if (leftTime !== null && rightTime === null) return 1;
  return String(left?.id || "").localeCompare(String(right?.id || ""));
}

function scoreAttempt(attempt) {
  const awarded = finiteNonNegative(attempt?.outcome?.awardedMarks);
  const available = finiteNonNegative(attempt?.outcome?.availableMarks);
  if (awarded === null || available === null || available <= 0 || awarded > available) return null;
  return { awarded, available, ratio: awarded / available };
}

function summarizeAttempts(attempts) {
  const ordered = [...attempts].sort(compareAttempts);
  const scored = ordered.map((attempt) => ({ attempt, score: scoreAttempt(attempt) }))
    .filter((entry) => entry.score !== null);
  const first = ordered[0] || null;
  const latest = ordered[ordered.length - 1] || null;
  const best = scored.reduce((current, entry) =>
    !current || entry.score.ratio > current.score.ratio ||
    (entry.score.ratio === current.score.ratio && compareAttempts(entry.attempt, current.attempt) < 0)
      ? entry : current, null);
  const awardedTotal = scored.reduce((sum, entry) => sum + entry.score.awarded, 0);
  const availableTotal = scored.reduce((sum, entry) => sum + entry.score.available, 0);
  return {
    attemptCount: ordered.length,
    firstAttempt: first,
    latestAttempt: latest,
    bestAttempt: best?.attempt || null,
    firstScore: first ? scoreAttempt(first) : null,
    latestScore: latest ? scoreAttempt(latest) : null,
    bestScore: best?.score || null,
    markedAttemptCount: scored.length,
    awardedMarksTotal: scored.length ? awardedTotal : null,
    availableMarksTotal: scored.length ? availableTotal : null,
    aggregateMarkRatio: availableTotal > 0 ? awardedTotal / availableTotal : null
  };
}

function summarizeGroup(questions, attemptsByQuestion) {
  let attemptedQuestionCount = 0;
  let attemptCount = 0;
  let markedAttemptCount = 0;
  let awardedMarksTotal = 0;
  let availableMarksTotal = 0;
  for (const question of questions) {
    const attempts = attemptsByQuestion.get(String(question.id)) || [];
    if (attempts.length) attemptedQuestionCount += 1;
    const summary = summarizeAttempts(attempts);
    attemptCount += summary.attemptCount;
    markedAttemptCount += summary.markedAttemptCount;
    if (summary.awardedMarksTotal !== null) awardedMarksTotal += summary.awardedMarksTotal;
    if (summary.availableMarksTotal !== null) availableMarksTotal += summary.availableMarksTotal;
  }
  return {
    questionCount: questions.length,
    attemptedQuestionCount,
    uniqueQuestionCoverage: questions.length ? attemptedQuestionCount / questions.length : null,
    attemptCount,
    markedAttemptCount,
    awardedMarksTotal: markedAttemptCount ? awardedMarksTotal : null,
    availableMarksTotal: markedAttemptCount ? availableMarksTotal : null,
    aggregateMarkRatio: availableMarksTotal > 0 ? awardedMarksTotal / availableMarksTotal : null
  };
}

export function buildExamQuestionTrackerAnalytics({
  questions = [],
  attempts = [],
  subjectId = null,
  topicId = null,
  includeArchived = false
} = {}) {
  const visibleQuestions = (Array.isArray(questions) ? questions : []).filter((question) => {
    if (!question || !String(question.id || "")) return false;
    if (!includeArchived && question.status === "archived") return false;
    if (subjectId && String(question.context?.subjectId || "") !== String(subjectId)) return false;
    if (topicId && !(Array.isArray(question.context?.topicIds) &&
      question.context.topicIds.map(String).includes(String(topicId)))) return false;
    return true;
  });
  const questionIds = new Set(visibleQuestions.map((question) => String(question.id)));
  const attemptsByQuestion = new Map(visibleQuestions.map((question) => [String(question.id), []]));
  for (const attempt of Array.isArray(attempts) ? attempts : []) {
    const id = attemptQuestionId(attempt);
    if (!questionIds.has(id)) continue;
    attemptsByQuestion.get(id).push(attempt);
  }

  const questionRows = visibleQuestions.map((question) => ({
    question,
    ...summarizeAttempts(attemptsByQuestion.get(String(question.id)))
  })).sort((left, right) =>
    String(left.question.context?.subjectId || "").localeCompare(String(right.question.context?.subjectId || "")) ||
    String(left.question.context?.questionNumber || "").localeCompare(String(right.question.context?.questionNumber || "")) ||
    String(left.question.id).localeCompare(String(right.question.id))
  );

  const bySubject = new Map();
  const byTopic = new Map();
  for (const question of visibleQuestions) {
    const subject = String(question.context?.subjectId || "");
    if (subject) {
      if (!bySubject.has(subject)) bySubject.set(subject, []);
      bySubject.get(subject).push(question);
    }
    for (const topic of new Set((question.context?.topicIds || []).map(String).filter(Boolean))) {
      if (!byTopic.has(topic)) byTopic.set(topic, []);
      byTopic.get(topic).push(question);
    }
  }

  return {
    ...summarizeGroup(visibleQuestions, attemptsByQuestion),
    questions: questionRows,
    subjects: [...bySubject.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, group]) => ({
      id, ...summarizeGroup(group, attemptsByQuestion)
    })),
    topics: [...byTopic.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, group]) => ({
      id, ...summarizeGroup(group, attemptsByQuestion)
    }))
  };
}
