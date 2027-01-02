// Pure derived model for Tracker Progress view (read-only).
// No DOM, DB, persistence, side effects, or new dependencies.

import {
  isMarkedAttempt,
  attemptPercentage,
  attemptDurationMs,
  formatDurationMs,
  formatPct,
  formatAttemptShortDate
} from "./attemptStatsModel.js";
import { attemptsForQuestion } from "./attemptsModel.js";
import { questionDisplayTitle, resolveQuestionSubjectLabels, paperLabel } from "./questionsModel.js";
import { questionTopicIds } from "./customTestModel.js";
import { normalizeTopicIds } from "./topicsModel.js";
import { ERROR_LOG_CATEGORIES, getErrorLogExamAttemptSource } from "./errorLogModel.js";

export { formatDurationMs, formatPct, formatAttemptShortDate };

function asTimestamp(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function attemptTime(attempt) {
  return asTimestamp(attempt?.attemptedAt) ?? asTimestamp(attempt?.createdAt);
}

function compareStrings(a, b) {
  return String(a || "").localeCompare(String(b || ""));
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function heatmapBand(pct, { hasAttempts, hasMarked }) {
  if (!hasAttempts) return "unattempted";
  if (!hasMarked || pct == null) return "unmarked";
  if (pct < 60) return "below_60";
  if (pct < 80) return "from_60_to_79";
  return "from_80";
}

function buildTopicLabelMap(topics = []) {
  const map = new Map();
  for (const topic of Array.isArray(topics) ? topics : []) {
    const id = String(topic?.id || "").trim();
    if (!id) continue;
    const label = String(topic?.title || topic?.name || topic?.label || "").trim();
    if (label) map.set(id, label);
  }
  return map;
}

function resolveTopicLabels(question, topicLabelMap) {
  const ids = normalizeTopicIds(questionTopicIds(question) || [], { max: 50 });
  const labels = [];
  const seen = new Set();
  for (const id of ids) {
    const label = topicLabelMap.get(id);
    if (!label) continue; // ignore dangling
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    labels.push(label);
  }
  return { topicIds: ids.filter((id) => topicLabelMap.has(id)), topicLabels: labels };
}

function compareQuestions(a, b) {
  // Deterministic: paper label, then question title, then question id.
  return compareStrings(a.paperLabel, b.paperLabel)
    || compareStrings(a.title, b.title)
    || compareStrings(a.questionId, b.questionId);
}

function average(values) {
  if (!values.length) return null;
  return values.reduce((sum, n) => sum + n, 0) / values.length;
}

function sum(values) {
  return values.reduce((total, n) => total + n, 0);
}

function buildQuestionRow(question, attempts, papersById, topicLabelMap, topicList, subjects, errorCountByQuestionId) {
  const qid = String(question?.id || "");
  const list = attemptsForQuestion(attempts, qid);
  const totalAttempts = list.length;
  const marked = list.filter(isMarkedAttempt);
  const unmarkedCount = totalAttempts - marked.length;
  const percentages = marked.map((a) => attemptPercentage(a)).filter((n) => n != null);
  const durations = list.map((a) => attemptDurationMs(a)).filter((n) => n != null);

  const firstAttempt = list.length ? list[list.length - 1] : null;
  const latestAttempt = list.length ? list[0] : null;
  const latestMarkedAttempt = marked.length ? marked[0] : null;

  let bestMarkedAttempt = null;
  let bestPct = -1;
  for (const attempt of marked) { // desc => first seen at pct is most recent tie
    const pct = attemptPercentage(attempt);
    if (pct == null) continue;
    if (pct > bestPct) {
      bestPct = pct;
      bestMarkedAttempt = attempt;
    }
  }

  const latestMarkedPct = latestMarkedAttempt ? attemptPercentage(latestMarkedAttempt) : null;
  const bestMarkedPct = bestMarkedAttempt ? attemptPercentage(bestMarkedAttempt) : null;
  const firstAttemptedAt = attemptTime(firstAttempt);
  const latestAttemptedAt = attemptTime(latestAttempt);

  const rawPaperId = String(question?.paperId || "").trim();
  const paper = rawPaperId ? papersById.get(rawPaperId) || null : null;
  const paperId = paper ? rawPaperId : "";
  const pLabel = paper ? (paperLabel(paper) || "Untitled paper") : "No paper";
  const subjectLabels = resolveQuestionSubjectLabels(question, topicList, Array.isArray(subjects) ? subjects : []) || [];
  const { topicIds, topicLabels } = resolveTopicLabels(question, topicLabelMap);

  return {
    questionId: qid,
    title: questionDisplayTitle(question) || "Untitled question",
    paperId,
    paperLabel: pLabel,
    subjectLabels,
    topicIds,
    topicLabels,
    totalAttempts,
    markedCount: marked.length,
    unmarkedCount,
    firstAttemptedAt,
    latestAttemptedAt,
    latestMarked: latestMarkedAttempt ? {
      attemptId: String(latestMarkedAttempt.id || ""),
      awardedMarks: Number(latestMarkedAttempt.awardedMarks),
      availableMarks: Number(latestMarkedAttempt.availableMarks),
      pct: latestMarkedPct,
      attemptedAt: attemptTime(latestMarkedAttempt)
    } : null,
    bestMarked: bestMarkedAttempt ? {
      attemptId: String(bestMarkedAttempt.id || ""),
      awardedMarks: Number(bestMarkedAttempt.awardedMarks),
      availableMarks: Number(bestMarkedAttempt.availableMarks),
      pct: bestMarkedPct,
      attemptedAt: attemptTime(bestMarkedAttempt)
    } : null,
    averagePct: percentages.length ? average(percentages) : null,
    averageDurationMs: durations.length ? Math.round(average(durations)) : null,
    heatmapPct: latestMarkedPct,
    band: heatmapBand(latestMarkedPct, { hasAttempts: totalAttempts > 0, hasMarked: marked.length > 0 }),
    errorCount: Number(errorCountByQuestionId.get(qid) || 0)
  };
}

function buildSummary(questionRows, attemptsForActiveQuestions, errorLogEntries) {
  const questionsTotal = questionRows.length;
  const questionsAttempted = questionRows.filter((q) => q.totalAttempts > 0).length;
  const questionsMarked = questionRows.filter((q) => q.markedCount > 0).length;
  const attemptsCount = attemptsForActiveQuestions.length;
  const markedAttempts = attemptsForActiveQuestions.filter(isMarkedAttempt);
  const markedCount = markedAttempts.length;
  const unmarkedCount = attemptsCount - markedCount;
  const marksEarned = sum(markedAttempts.map((a) => Number(a.awardedMarks) || 0));
  const marksAvailable = sum(markedAttempts.map((a) => Number(a.availableMarks) || 0));
  const durations = attemptsForActiveQuestions.map((a) => attemptDurationMs(a)).filter((n) => n != null);
  const lastAttemptedAt = questionRows.reduce((max, q) => Math.max(max, q.latestAttemptedAt || 0), 0) || null;

  const entries = Array.isArray(errorLogEntries) ? errorLogEntries : [];
  let errorsLinkedToExamAttempts = 0;
  for (const entry of entries) {
    if (getErrorLogExamAttemptSource(entry)) errorsLinkedToExamAttempts += 1;
  }
  const errorsTotal = entries.length;

  return {
    questionsTotal,
    questionsAttempted,
    questionsMarked,
    attemptsCount,
    markedCount,
    unmarkedCount,
    marksEarned: Math.round(marksEarned * 1000) / 1000,
    marksAvailable: Math.round(marksAvailable * 1000) / 1000,
    accuracyPct: marksAvailable > 0 ? (marksEarned / marksAvailable) * 100 : null,
    averageDurationMs: durations.length ? Math.round(average(durations)) : null,
    lastAttemptedAt,
    errorsTotal,
    errorsLinkedToExamAttempts,
    errorsNotLinkedToExamAttempts: errorsTotal - errorsLinkedToExamAttempts,
    coveragePct: questionsTotal > 0 ? (questionsAttempted / questionsTotal) * 100 : null
  };
}

function buildPaperGroupsFinal(questionRows, attemptsByQuestionId) {
  const byKey = new Map();
  for (const q of questionRows) {
    const key = q.paperId || "__no_paper__";
    if (!byKey.has(key)) {
      byKey.set(key, {
        paperId: q.paperId || "",
        paperLabel: q.paperLabel || "No paper",
        questions: [],
        questionsTotal: 0,
        questionsAttempted: 0,
        questionsMarked: 0,
        attemptsCount: 0,
        markedCount: 0,
        unmarkedCount: 0,
        marksEarned: 0,
        marksAvailable: 0,
        accuracyPct: null,
        coveragePct: null
      });
    }
    const group = byKey.get(key);
    group.questions.push(q);
    group.questionsTotal += 1;
    if (q.totalAttempts > 0) group.questionsAttempted += 1;
    if (q.markedCount > 0) group.questionsMarked += 1;
    group.attemptsCount += q.totalAttempts;
    group.markedCount += q.markedCount;
    group.unmarkedCount += q.unmarkedCount;

    const list = attemptsByQuestionId.get(q.questionId) || [];
    for (const attempt of list) {
      if (!isMarkedAttempt(attempt)) continue;
      group.marksEarned += Number(attempt.awardedMarks) || 0;
      group.marksAvailable += Number(attempt.availableMarks) || 0;
    }
  }

  const groups = [...byKey.values()].map((group) => {
    group.questions.sort(compareQuestions);
    group.marksEarned = Math.round(group.marksEarned * 1000) / 1000;
    group.marksAvailable = Math.round(group.marksAvailable * 1000) / 1000;
    group.accuracyPct = group.marksAvailable > 0 ? (group.marksEarned / group.marksAvailable) * 100 : null;
    group.coveragePct = group.questionsTotal > 0 ? (group.questionsAttempted / group.questionsTotal) * 100 : null;
    return group;
  });

  groups.sort((a, b) => {
    const aNo = !a.paperId;
    const bNo = !b.paperId;
    if (aNo !== bNo) return aNo ? 1 : -1; // No paper last
    return compareStrings(a.paperLabel, b.paperLabel) || compareStrings(a.paperId, b.paperId);
  });
  return groups;
}

function buildErrorBreakdown(errorLogEntries) {
  const entries = Array.isArray(errorLogEntries) ? errorLogEntries : [];
  const counts = new Map();
  for (const cat of ERROR_LOG_CATEGORIES) counts.set(cat.code, 0);
  for (const entry of entries) {
    const code = String(entry?.category || "").trim().toUpperCase();
    if (!counts.has(code)) continue;
    counts.set(code, (counts.get(code) || 0) + 1);
  }
  return ERROR_LOG_CATEGORIES.map((cat) => ({
    code: cat.code,
    label: cat.label,
    count: Number(counts.get(cat.code) || 0)
  }));
}

function buildInsights(questionRows, summary, errorBreakdown, topicLabelMap) {
  const insights = [];
  const push = (item) => {
    if (insights.length >= 5) return;
    insights.push(item);
  };

  const neverAttempted = questionRows.filter((q) => q.totalAttempts === 0);
  if (neverAttempted.length > 0) {
    const examples = neverAttempted.slice(0, 3).map((q) => q.title);
    push({
      kind: "coverage_gap",
      title: `${neverAttempted.length} active question${neverAttempted.length === 1 ? "" : "s"} never attempted`,
      detail: examples.length
        ? `Not attempted yet: ${examples.join(", ")}${neverAttempted.length > examples.length ? ", ..." : "."}`
        : "No attempts recorded for these questions yet.",
      questionIds: neverAttempted.map((q) => q.questionId)
    });
  }

  if (summary.unmarkedCount > 0) {
    const affected = questionRows.filter((q) => q.unmarkedCount > 0).map((q) => q.questionId);
    push({
      kind: "unmarked_attempts",
      title: `${summary.unmarkedCount} unmarked attempt${summary.unmarkedCount === 1 ? "" : "s"} need marking`,
      detail: "Unmarked attempts are not counted as accuracy. Mark them before reading accuracy figures.",
      questionIds: affected
    });
  }

  const weakLatest = questionRows
    .filter((q) => q.latestMarked && typeof q.latestMarked.pct === "number" && q.latestMarked.pct < 60)
    .sort((a, b) => (a.latestMarked.pct - b.latestMarked.pct)
      || ((b.latestMarked.attemptedAt || 0) - (a.latestMarked.attemptedAt || 0))
      || compareStrings(a.title, b.title)
      || compareStrings(a.questionId, b.questionId))
    .slice(0, 3);
  if (weakLatest.length > 0) {
    push({
      kind: "weak_latest",
      title: "Lowest latest-marked questions (below 60%)",
      detail: weakLatest.map((q) => `${q.title}: ${formatPct(q.latestMarked.pct)}%`).join("; "),
      questionIds: weakLatest.map((q) => q.questionId)
    });
  }

  // Topic coverage gap from topic-linked active questions (highest unattempted count; ignore dangling topics).
  const topicAgg = new Map();
  for (const q of questionRows) {
    const seen = new Set();
    for (const topicId of q.topicIds || []) {
      if (seen.has(topicId)) continue;
      seen.add(topicId);
      const label = topicLabelMap.get(topicId);
      if (!label) continue; // dangling ignored
      if (!topicAgg.has(topicId)) topicAgg.set(topicId, { topicId, label, total: 0, attempted: 0, unattempted: 0 });
      const row = topicAgg.get(topicId);
      row.total += 1;
      if (q.totalAttempts > 0) row.attempted += 1;
      else row.unattempted += 1;
    }
  }
  const topicGaps = [...topicAgg.values()]
    .filter((row) => row.unattempted > 0)
    .sort((a, b) => (b.unattempted - a.unattempted)
      || (b.total - a.total)
      || compareStrings(a.label, b.label)
      || compareStrings(a.topicId, b.topicId));
  if (topicGaps.length > 0) {
    const top = topicGaps[0];
    push({
      kind: "topic_coverage_gap",
      title: `Topic coverage gap: ${top.label}`,
      detail: `${top.unattempted} of ${top.total} topic-linked active question${top.total === 1 ? "" : "s"} not attempted yet in this topic.`,
      questionIds: []
    });
  }

  const topError = [...(Array.isArray(errorBreakdown) ? errorBreakdown : [])]
    .filter((row) => row.count > 0)
    .sort((a, b) => (b.count - a.count) || compareStrings(a.code, b.code))[0];
  if (topError) {
    push({
      kind: "error_category",
      title: `Most frequent recorded error category: ${topError.code}`,
      detail: `${topError.label} (${topError.count} recorded entr${topError.count === 1 ? "y" : "ies"}).`,
      questionIds: []
    });
  }

  return insights.slice(0, 5);
}

export function computeTrackerProgress({
  questions = [],
  attempts = [],
  papers = [],
  topics = [],
  subjects = [],
  errorLogEntries = [],
  now = Date.now() // accepted for deterministic interface; not used for scoring
} = {}) {
  void now;
  const questionList = Array.isArray(questions) ? questions : [];
  const attemptList = Array.isArray(attempts) ? attempts : [];
  const paperList = Array.isArray(papers) ? papers : [];
  const subjectList = Array.isArray(subjects) ? subjects : [];
  const topicList = Array.isArray(topics) ? topics : [];
  const topicLabelMap = buildTopicLabelMap(topicList);

  const activeQuestions = questionList.filter((q) => q && !q.archivedAt && String(q.id || "").trim());
  const activeIds = new Set(activeQuestions.map((q) => String(q.id || "")));

  // Ignore orphan attempts whose question is missing.
  const attemptsForActive = attemptList.filter((a) => {
    const qid = String(a?.questionId || "").trim();
    return qid && activeIds.has(qid);
  });

  // Build per-question attempt index for paper aggregation.
  const attemptsByQuestionId = new Map();
  for (const attempt of attemptsForActive) {
    const qid = String(attempt.questionId || "").trim();
    if (!attemptsByQuestionId.has(qid)) attemptsByQuestionId.set(qid, []);
    attemptsByQuestionId.get(qid).push(attempt);
  }

  const papersById = new Map(paperList.map((p) => [String(p?.id || ""), p]).filter(([id]) => id));

  // Error linkage: only examAttempt source matching an active question.
  const errorCountByQuestionId = new Map();
  for (const entry of Array.isArray(errorLogEntries) ? errorLogEntries : []) {
    const exam = getErrorLogExamAttemptSource(entry);
    if (!exam) continue;
    if (!activeIds.has(exam.questionId)) continue;
    errorCountByQuestionId.set(exam.questionId, (errorCountByQuestionId.get(exam.questionId) || 0) + 1);
  }

  const questionRows = activeQuestions
    .map((question) => buildQuestionRow(question, attemptsForActive, papersById, topicLabelMap, topicList, subjectList, errorCountByQuestionId))
    .sort(compareQuestions);

  const summary = buildSummary(questionRows, attemptsForActive, errorLogEntries);
  const byPaper = buildPaperGroupsFinal(questionRows, attemptsByQuestionId);
  const errorBreakdown = buildErrorBreakdown(errorLogEntries);
  const insights = buildInsights(questionRows, summary, errorBreakdown, topicLabelMap);

  return {
    summary,
    questions: questionRows,
    byPaper,
    errorBreakdown,
    insights
  };
}
