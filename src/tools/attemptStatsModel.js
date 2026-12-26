// Pure stats helpers for Exam Question attempts (Slice 4).
//
// Derived only from existing examAttempts/question records. No persistence,
// no store/schema/sync changes, no mutation of inputs.

import { attemptsForQuestion } from "./attemptsModel.js";
import { questionTopicIds } from "./customTestModel.js";
import { resolveQuestionSubjectLabels, paperLabel } from "./questionsModel.js";
import { normalizeTopicIds } from "./topicsModel.js";

function isValidTimestamp(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0;
}

function asFiniteNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function isMarkedAttempt(attempt) {
  if (!attempt || attempt.awardedMarks == null) return false;
  const available = asFiniteNumber(attempt.availableMarks);
  const awarded = asFiniteNumber(attempt.awardedMarks);
  return available != null && available > 0 && awarded != null && awarded >= 0 && awarded <= available;
}

export function attemptPercentage(attempt) {
  if (!isMarkedAttempt(attempt)) return null;
  const available = Number(attempt.availableMarks);
  const awarded = Number(attempt.awardedMarks);
  if (!(available > 0)) return null;
  return (awarded / available) * 100;
}

export function attemptDurationMs(attempt) {
  if (!attempt) return null;
  const startedAt = asFiniteNumber(attempt.startedAt);
  const answeredAt = asFiniteNumber(attempt.answeredAt);
  if (!isValidTimestamp(startedAt) || !isValidTimestamp(answeredAt)) return null;
  if (answeredAt < startedAt) return null;
  return Math.round(answeredAt - startedAt);
}

function markedSummary(attempt) {
  const pct = attemptPercentage(attempt);
  if (pct == null) return null;
  return {
    attemptId: String(attempt?.id || ""),
    awardedMarks: Number(attempt.awardedMarks),
    availableMarks: Number(attempt.availableMarks),
    pct,
    attemptedAt: isValidTimestamp(attempt?.attemptedAt) ? Number(attempt.attemptedAt) : (isValidTimestamp(attempt?.createdAt) ? Number(attempt.createdAt) : null)
  };
}

function pickBestMarked(markedAttemptsDesc) {
  let best = null;
  let bestPct = -1;
  for (const attempt of markedAttemptsDesc) { // desc = most recent first
    const pct = attemptPercentage(attempt);
    if (pct == null) continue;
    if (pct > bestPct) {
      best = attempt;
      bestPct = pct;
      // tie-break: most recent attempt; since list is desc, first seen at this pct is most recent
    }
  }
  return best;
}

export function formatDurationMs(ms) {
  if (ms == null || ms === "") return null;
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return null;
  const totalSeconds = Math.round(n / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes <= 0) return `${seconds}s`;
  if (seconds === 0) return `${minutes}m`;
  return `${minutes}m ${seconds}s`;
}

export function formatPct(pct) {
  const n = Number(pct);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatAttemptShortDate(timestamp) {
  const n = Number(timestamp);
  if (!Number.isFinite(n) || n <= 0) return null;
  try {
    return new Date(n).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  } catch {
    return null;
  }
}

export function computeQuestionAttemptStats(questionOrId, attempts = []) {
  const qid = typeof questionOrId === "object" && questionOrId !== null
    ? String(questionOrId.id || "")
    : String(questionOrId || "");
  const list = qid ? attemptsForQuestion(attempts, qid) : [];
  const totalAttempts = list.length;
  const lastAttempt = list[0] || null;
  const lastAttemptedAt = lastAttempt
    ? (isValidTimestamp(lastAttempt.attemptedAt) ? Number(lastAttempt.attemptedAt)
      : (isValidTimestamp(lastAttempt.createdAt) ? Number(lastAttempt.createdAt) : null))
    : null;

  const marked = list.filter(isMarkedAttempt);
  const markedCount = marked.length;
  const unmarkedCount = totalAttempts - markedCount;

  const latestMarked = marked[0] || null; // desc
  const bestMarked = pickBestMarked(marked);

  const percentages = marked.map((a) => attemptPercentage(a)).filter((n) => n != null);
  const averagePct = percentages.length ? (percentages.reduce((s, n) => s + n, 0) / percentages.length) : null;

  const durations = list.map((a) => attemptDurationMs(a)).filter((n) => n != null);
  const averageDurationMs = durations.length ? Math.round(durations.reduce((s, n) => s + n, 0) / durations.length) : null;

  return {
    questionId: qid,
    totalAttempts,
    markedCount,
    unmarkedCount,
    lastAttemptedAt,
    latestMarked: latestMarked ? markedSummary(latestMarked) : null,
    bestMarked: bestMarked ? markedSummary(bestMarked) : null,
    averagePct,
    averageDurationMs
  };
}

function emptyAggregate() {
  return {
    questionsTotal: 0,
    questionsAttempted: 0,
    attemptsCount: 0,
    markedCount: 0,
    unmarkedCount: 0,
    marksEarned: 0,
    marksAvailable: 0,
    accuracyPct: null,
    averageDurationMs: null,
    lastAttemptedAt: null
  };
}

function addAttemptToAggregate(agg, attempt) {
  agg.attemptsCount += 1;
  const ts = isValidTimestamp(attempt?.attemptedAt) ? Number(attempt.attemptedAt)
    : (isValidTimestamp(attempt?.createdAt) ? Number(attempt.createdAt) : null);
  if (ts != null && (agg.lastAttemptedAt == null || ts > agg.lastAttemptedAt)) agg.lastAttemptedAt = ts;

  if (isMarkedAttempt(attempt)) {
    agg.markedCount += 1;
    agg.marksEarned += Number(attempt.awardedMarks);
    agg.marksAvailable += Number(attempt.availableMarks);
  } else {
    agg.unmarkedCount += 1;
  }

  const dur = attemptDurationMs(attempt);
  if (dur != null) {
    agg._durationTotal = (agg._durationTotal || 0) + dur;
    agg._durationCount = (agg._durationCount || 0) + 1;
  }
}

function finalizeAggregate(agg) {
  const out = { ...agg };
  out.accuracyPct = out.marksAvailable > 0 ? (out.marksEarned / out.marksAvailable) * 100 : null;
  out.averageDurationMs = out._durationCount > 0 ? Math.round(out._durationTotal / out._durationCount) : null;
  delete out._durationTotal;
  delete out._durationCount;
  // keep marks tidy
  out.marksEarned = Math.round(out.marksEarned * 1000) / 1000;
  out.marksAvailable = Math.round(out.marksAvailable * 1000) / 1000;
  return out;
}

function compareBreakdownRows(a, b) {
  // Most attempted questions first, then most recent activity, then label.
  return (b.questionsAttempted - a.questionsAttempted)
    || (b.attemptsCount - a.attemptsCount)
    || ((b.lastAttemptedAt || 0) - (a.lastAttemptedAt || 0))
    || String(a.label || "").localeCompare(String(b.label || ""));
}

function buildBreakdown(map, { includeEmpty = false } = {}) {
  const rows = [];
  for (const [key, value] of map.entries()) {
    if (!includeEmpty && value.questionsTotal === 0 && value.attemptsCount === 0) continue;
    rows.push({ key, label: value.label, ...finalizeAggregate(value) });
  }
  rows.sort(compareBreakdownRows);
  return rows;
}

function ensureGroup(map, key, label) {
  if (!map.has(key)) map.set(key, { label, ...emptyAggregate() });
  return map.get(key);
}

export function computeBankAttemptStats({
  questions = [],
  attempts = [],
  topics = [],
  subjects = [],
  papers = []
} = {}) {
  const topicList = Array.isArray(topics) ? topics : [];
  const subjectList = Array.isArray(subjects) ? subjects : [];
  const paperList = Array.isArray(papers) ? papers : [];
  const papersById = new Map(paperList.map((p) => [String(p?.id || ""), p]).filter(([id]) => id));
  const topicsById = new Map(topicList.map((t) => [String(t?.id || ""), t]).filter(([id]) => id));

  const activeQuestions = (Array.isArray(questions) ? questions : []).filter((q) => q && !q.archivedAt);
  const activeQuestionIds = new Set(activeQuestions.map((q) => String(q?.id || "")).filter(Boolean));

  // Ignore orphan attempts whose question is missing from the active question set? Spec says:
  // "Ignore orphan attempts whose question is missing." (missing entirely)
  const allQuestionsById = new Map((Array.isArray(questions) ? questions : []).map((q) => [String(q?.id || ""), q]).filter(([id]) => id));
  const relevantAttempts = (Array.isArray(attempts) ? attempts : []).filter((a) => {
    const qid = String(a?.questionId || "").trim();
    return qid && allQuestionsById.has(qid) && activeQuestionIds.has(qid);
  });

  const overall = { label: "Overall", ...emptyAggregate() };
  overall.questionsTotal = activeQuestions.length;

  const byPaper = new Map();
  const byTopic = new Map();
  const bySubject = new Map();

  // Pre-seed no-paper/unassigned labels are not necessary; they'll appear if used.
  for (const question of activeQuestions) {
    const qid = String(question?.id || "");
    const qAttempts = attemptsForQuestion(relevantAttempts, qid);
    const attempted = qAttempts.length > 0;
    if (attempted) overall.questionsAttempted += 1;

    // Paper group
    const paperId = String(question?.paperId || "").trim();
    const paper = paperId ? papersById.get(paperId) : null;
    const paperKey = paper ? paperId : "__none__";
    const paperGroup = ensureGroup(byPaper, paperKey, paper ? paperLabel(paper) : "No paper");
    paperGroup.questionsTotal += 1;
    if (attempted) paperGroup.questionsAttempted += 1;

    // Topic groups (question can appear in multiple). Dangling IDs ignored.
    const rawTopicIds = questionTopicIds(question);
    const resolvedTopicIds = [];
    for (const tid of normalizeTopicIds(rawTopicIds, { max: Infinity })) {
      const topic = topicsById.get(String(tid));
      if (!topic) continue; // dangling ignored
      resolvedTopicIds.push(String(tid));
    }
    const uniqueTopicIds = [...new Set(resolvedTopicIds)];
    const topicTargets = uniqueTopicIds.length ? uniqueTopicIds : ["__unassigned__"];
    for (const tid of topicTargets) {
      const topic = tid === "__unassigned__" ? null : topicsById.get(tid);
      const g = ensureGroup(byTopic, tid, topic ? String(topic.title || "Untitled topic") : "Unassigned");
      g.questionsTotal += 1;
      if (attempted) g.questionsAttempted += 1;
    }

    // Subject groups (derived via existing helper). Dangling/unassigned topics contribute nothing.
    const subjectLabels = resolveQuestionSubjectLabels(question, topicList, subjectList);
    const subjectTargets = subjectLabels.length ? subjectLabels : ["Unassigned"];
    for (const label of subjectTargets) {
      const key = `subject:${label.toLowerCase()}`;
      const g = ensureGroup(bySubject, key, label);
      g.questionsTotal += 1;
      if (attempted) g.questionsAttempted += 1;
    }

    for (const attempt of qAttempts) {
      addAttemptToAggregate(overall, attempt);
      addAttemptToAggregate(paperGroup, attempt);
      for (const tid of topicTargets) {
        const g = byTopic.get(tid);
        if (g) addAttemptToAggregate(g, attempt);
      }
      for (const label of subjectTargets) {
        const g = bySubject.get(`subject:${label.toLowerCase()}`);
        if (g) addAttemptToAggregate(g, attempt);
      }
    }
  }

  return {
    overall: finalizeAggregate(overall),
    byPaper: buildBreakdown(byPaper),
    byTopic: buildBreakdown(byTopic),
    bySubject: buildBreakdown(bySubject),
    hasAnyAttempts: overall.attemptsCount > 0
  };
}
