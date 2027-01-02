// Pure helpers for Custom Test selection (Slice 3).
//
// Builds transparent, deterministic question sets from the local bank.
// No mastery inference, no timing analytics, no persistence.

import { normalizeTopicIds, resolveLinkedTopics } from "./topicsModel.js";
import { attemptsForQuestion, isColdFirstAttempt } from "./attemptsModel.js";

export const CUSTOM_TEST_MODES = ["new", "weakness", "coverage", "mixed", "selected"];
export const DEFAULT_CUSTOM_TEST_COUNT = 10;
export const MAX_CUSTOM_TEST_COUNT = 50;

function clampCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_CUSTOM_TEST_COUNT;
  return Math.min(MAX_CUSTOM_TEST_COUNT, Math.max(1, Math.round(n)));
}

export function questionTopicIds(question) {
  const ids = [...normalizeTopicIds(question?.topicIds, { max: Infinity })];
  const seen = new Set(ids);
  for (const part of Array.isArray(question?.parts) ? question.parts : []) {
    for (const id of normalizeTopicIds(part?.topicIds, { max: Infinity })) {
      if (seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

export function questionMatchesTopicFilter(question, topicId = "") {
  const wanted = String(topicId || "").trim();
  if (!wanted) return true;
  return questionTopicIds(question).includes(wanted);
}

export function eligibleCustomTestQuestions(questions = [], { topicId = "", paperId = "" } = {}) {
  const paperFilter = String(paperId || "").trim();
  return (Array.isArray(questions) ? questions : []).filter((q) => {
    if (!q || q.archivedAt) return false;
    if (paperFilter === "__none__") {
      if (String(q.paperId || "").trim()) return false;
    } else if (paperFilter) {
      if (String(q.paperId || "").trim() !== paperFilter) return false;
    }
    if (!questionMatchesTopicFilter(q, topicId)) return false;
    return true;
  });
}

function markedAttemptsForQuestion(question, attempts = []) {
  return attemptsForQuestion(attempts, question?.id).filter((a) => a && a.awardedMarks != null && Number.isFinite(Number(a.availableMarks)) && Number(a.availableMarks) > 0);
}

export function latestMarkedAttempt(question, attempts = []) {
  const marked = markedAttemptsForQuestion(question, attempts);
  return marked.length ? marked[0] : null; // attemptsForQuestion is desc
}

export function attemptContextLabel(question, attempts = []) {
  const latest = latestMarkedAttempt(question, attempts);
  if (!latest) return "No information yet";
  const pct = Math.round((Number(latest.awardedMarks) / Number(latest.availableMarks)) * 100);
  return `Latest marked: ${latest.awardedMarks}/${latest.availableMarks} (${pct}%)`;
}

function isWeakQuestion(question, attempts = []) {
  const marked = markedAttemptsForQuestion(question, attempts);
  if (!marked.length) return { weak: false, ratio: null };
  const latest = marked[0];
  const ratio = Number(latest.awardedMarks) / Number(latest.availableMarks);
  if (!(ratio < 0.6)) return { weak: false, ratio };

  // Tolerate cold-first-only lows: if the only marked attempt is the cold-first attempt, do not flag.
  if (marked.length === 1 && isColdFirstAttempt(question, latest, attemptsForQuestion(attempts, question?.id))) {
    return { weak: false, ratio, toleratedColdFirstOnly: true };
  }
  return { weak: true, ratio };
}

function stableQuestionId(q) { return String(q?.id || ""); }
function byCreatedAsc(a, b) {
  return (Number(a?.createdAt) || 0) - (Number(b?.createdAt) || 0) || stableQuestionId(a).localeCompare(stableQuestionId(b));
}

function topicBuckets(questions = [], topicFilter = "") {
  const wanted = String(topicFilter || "").trim();
  const buckets = new Map();
  const ensure = (key, label) => {
    if (!buckets.has(key)) buckets.set(key, { key, label, questions: [] });
    return buckets.get(key);
  };
  for (const q of questions) {
    const ids = questionTopicIds(q);
    const matching = wanted ? (ids.includes(wanted) ? [wanted] : []) : ids;
    if (!matching.length) {
      ensure("__unassigned__", "Unassigned").questions.push(q);
      continue;
    }
    for (const id of matching) {
      ensure(id, id).questions.push(q);
    }
  }
  // stable order: named topic ids sorted, unassigned last
  const entries = [...buckets.values()];
  entries.sort((a, b) => {
    if (a.key === "__unassigned__") return 1;
    if (b.key === "__unassigned__") return -1;
    return a.key.localeCompare(b.key);
  });
  for (const b of entries) b.questions.sort(byCreatedAsc);
  return entries;
}

function uniqueById(list = []) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const id = stableQuestionId(item?.question || item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(item);
  }
  return out;
}

function questionContext(question, attempts, topicsById) {
  const ids = questionTopicIds(question);
  const topicTitles = ids.map((id) => topicsById.get(String(id))?.title).filter(Boolean);
  return {
    attemptContext: attemptContextLabel(question, attempts),
    topicTitles: topicTitles.length ? topicTitles : ["Unassigned"],
    topicIds: ids
  };
}

export function buildCustomTestCandidates({
  questions = [],
  attempts = [],
  topics = [],
  topicId = "",
  paperId = ""
} = {}) {
  const topicsById = new Map((Array.isArray(topics) ? topics : []).map((t) => [String(t.id), t]));
  return eligibleCustomTestQuestions(questions, { topicId, paperId })
    .sort(byCreatedAsc)
    .map((q) => ({
      questionId: stableQuestionId(q),
      question: q,
      reason: "Select to include",
      ...questionContext(q, attempts, topicsById)
    }));
}

export function buildCustomTestSelection({
  questions = [],
  attempts = [],
  topics = [],
  mode = "new",
  topicId = "",
  paperId = "",
  count = DEFAULT_CUSTOM_TEST_COUNT,
  selectedQuestionIds = []
} = {}) {
  const normalizedMode = CUSTOM_TEST_MODES.includes(mode) ? mode : "new";
  const limit = clampCount(count);
  const eligible = eligibleCustomTestQuestions(questions, { topicId, paperId }).sort(byCreatedAsc);
  const topicsById = new Map((Array.isArray(topics) ? topics : []).map((t) => [String(t.id), t]));

  const makeItem = (q, reason, modeSource = normalizedMode) => ({
    questionId: stableQuestionId(q),
    question: q,
    mode: modeSource,
    reason,
    ...questionContext(q, attempts, topicsById)
  });

  let pool = [];
  const selectedSet = new Set((Array.isArray(selectedQuestionIds) ? selectedQuestionIds : []).map((id) => String(id)));

  if (normalizedMode === "selected") {
    pool = eligible.filter((q) => selectedSet.has(stableQuestionId(q))).map((q) => makeItem(q, "Selected by you", "selected"));
  } else if (normalizedMode === "new") {
    pool = eligible
      .filter((q) => attemptsForQuestion(attempts, q.id).length === 0)
      .sort((a, b) => {
        const aUnseen = normalizeExposure(a.priorExposure) === "unseen";
        const bUnseen = normalizeExposure(b.priorExposure) === "unseen";
        return Number(bUnseen) - Number(aUnseen) || byCreatedAsc(a, b);
      })
      .map((q) => makeItem(q, normalizeExposure(q.priorExposure) === "unseen" ? "New / unseen (no attempts yet)" : "New to this app (no attempts yet)", "new"));
  } else if (normalizedMode === "weakness") {
    pool = eligible
      .map((q) => ({ q, ...isWeakQuestion(q, attempts) }))
      .filter((entry) => entry.weak)
      .sort((a, b) => (a.ratio - b.ratio) || byCreatedAsc(a.q, b.q))
      .map((entry) => {
        const pct = Math.round((entry.ratio || 0) * 100);
        return makeItem(entry.q, `Weakness: latest marked ${pct}% (below 60%)`, "weakness");
      });
  } else if (normalizedMode === "coverage") {
    const buckets = topicBuckets(eligible, topicId);
    const indices = new Map(buckets.map((b) => [b.key, 0]));
    const seenCoverage = new Set();
    let added = true;
    while (added && pool.length < eligible.length) {
      added = false;
      for (const bucket of buckets) {
        let idx = indices.get(bucket.key) || 0;
        let q = null;
        while (idx < bucket.questions.length) {
          const candidate = bucket.questions[idx++];
          const candidateId = stableQuestionId(candidate);
          if (seenCoverage.has(candidateId)) continue;
          q = candidate;
          seenCoverage.add(candidateId);
          break;
        }
        indices.set(bucket.key, idx);
        if (!q) continue;
        pool.push(makeItem(q, `Coverage: ${bucket.key === "__unassigned__" ? "Unassigned topic" : `Topic bucket ${topicsById.get(bucket.key)?.title || bucket.key}`}`, "coverage"));
        added = true;
      }
    }
  } else if (normalizedMode === "mixed") {
    const newPool = buildCustomTestSelection({ questions: eligible, attempts, topics, mode: "new", topicId: "", paperId: "", count: MAX_CUSTOM_TEST_COUNT }).items;
    const weakPool = buildCustomTestSelection({ questions: eligible, attempts, topics, mode: "weakness", topicId: "", paperId: "", count: MAX_CUSTOM_TEST_COUNT }).items;
    const covPool = buildCustomTestSelection({ questions: eligible, attempts, topics, mode: "coverage", topicId: "", paperId: "", count: MAX_CUSTOM_TEST_COUNT }).items;
    const sources = [newPool, weakPool, covPool];
    const sourceNames = ["new", "weakness", "coverage"];
    const idx = [0, 0, 0];
    const seen = new Set();
    let progress = true;
    while (progress && pool.length < eligible.length) {
      progress = false;
      for (let i = 0; i < sources.length; i += 1) {
        while (idx[i] < sources[i].length && seen.has(sources[i][idx[i]].questionId)) idx[i] += 1;
        if (idx[i] >= sources[i].length) continue;
        const item = sources[i][idx[i]++];
        seen.add(item.questionId);
        pool.push({ ...item, mode: "mixed", reason: `Mixed (${sourceNames[i]}): ${item.reason}` });
        progress = true;
      }
    }
    // refill with any remaining eligible not present
    for (const q of eligible) {
      const id = stableQuestionId(q);
      if (seen.has(id)) continue;
      seen.add(id);
      pool.push(makeItem(q, "Mixed: fill remaining eligible question", "mixed"));
    }
  }

  const deduped = uniqueById(pool);
  const selected = deduped.slice(0, limit);
  const shortage = normalizedMode !== "selected" && limit > eligible.length;
  let note = "";
  if (normalizedMode === "selected") {
    if (!selected.length) note = "Select questions below to build this test.";
    else if (deduped.length > limit) note = `Using the first ${limit} of ${deduped.length} selected questions (max ${limit}).`;
  } else if (shortage) {
    note = `Only ${eligible.length} eligible question${eligible.length === 1 ? "" : "s"} available; using all eligible.`;
  } else if (selected.length < limit) {
    note = `Only ${selected.length} question${selected.length === 1 ? "" : "s"} matched this mode.`;
  }

  return {
    mode: normalizedMode,
    topicId: String(topicId || "").trim(),
    paperId: String(paperId || "").trim(),
    requestedCount: limit,
    eligibleCount: eligible.length,
    shortage,
    note,
    items: selected
  };
}

function normalizeExposure(value) {
  return value === "seen" ? "seen" : "unseen";
}

export function summarizeCustomTestSelection(selection) {
  const items = Array.isArray(selection?.items) ? selection.items : [];
  const totalMarks = items.reduce((sum, item) => sum + (Number(item?.question?.marks) || 0), 0);
  return { count: items.length, totalMarks: Math.round(totalMarks * 1000) / 1000 };
}
