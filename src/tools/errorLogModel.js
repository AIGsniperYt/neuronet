// Pure helpers for the standalone Error Log (Slice A).
//
// One entry = one specific learner-authored mistake. Never auto-created.
// Category is the only required field. No DB/DOM side effects.

import { collapseWhitespace } from "../subjectModel.js";
import { normalizeTopicIds } from "./topicsModel.js";
import { normalizeLocalDateKey, toDateKey } from "./topicsModel.js";

export const ERROR_LOG_CATEGORIES = [
  { code: "K", label: "Knowledge gap" },
  { code: "C", label: "Misunderstood concept" },
  { code: "M", label: "Calculation, units or conversions" },
  { code: "A", label: "Could not apply knowledge" },
  { code: "P", label: "Practical/data interpretation" },
  { code: "Q", label: "Misread question" },
  { code: "T", label: "Imprecise terminology" }
];

export const ERROR_LOG_CATEGORY_CODES = ERROR_LOG_CATEGORIES.map((c) => c.code);
const CATEGORY_SET = new Set(ERROR_LOG_CATEGORY_CODES);

export const MAX_ERROR_LOG_TEXT_LENGTH = 4000;
export const MAX_ERROR_LOG_LABEL_LENGTH = 200;
export const MAX_ERROR_LOG_TOPIC_IDS = 50;

function makeId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeText(value, maxLength = MAX_ERROR_LOG_TEXT_LENGTH) {
  const text = String(value ?? "").replace(/\r\n?/g, "\n").trim();
  if (!text) return "";
  return text.length > maxLength ? text.slice(0, maxLength) : text;
}

function normalizeLabel(value, maxLength = MAX_ERROR_LOG_LABEL_LENGTH) {
  const text = collapseWhitespace(value);
  if (!text) return "";
  return text.length > maxLength ? text.slice(0, maxLength) : text;
}

function normalizeTimestamp(value, fallback = null) {
  const n = Number(value);
  if (Number.isFinite(n) && n > 0) return Math.round(n);
  return fallback;
}

export function normalizeErrorLogCategory(value) {
  const code = String(value ?? "").trim().toUpperCase();
  return CATEGORY_SET.has(code) ? code : "";
}

export function errorLogCategoryLabel(code) {
  const normalized = normalizeErrorLogCategory(code);
  const found = ERROR_LOG_CATEGORIES.find((c) => c.code === normalized);
  return found ? `${found.code} ${found.label}` : "";
}

export function normalizeOccurredAt(value, { now = Date.now(), fallback = null } = {}) {
  // Accept timestamp number, Date, or local YYYY-MM-DD key.
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isFinite(t) && t > 0 ? Math.round(t) : (fallback ?? (Number(now) || Date.now()));
  }
  if (typeof value === "string") {
    const raw = value.trim();
    const key = normalizeLocalDateKey(raw);
    if (key) {
      const [y, m, d] = key.split("-").map(Number);
      const dt = new Date(y, m - 1, d, 12, 0, 0, 0); // local noon avoids DST edge
      const t = dt.getTime();
      if (Number.isFinite(t) && t > 0) return Math.round(t);
    }
    // numeric string
    if (raw !== "" && Number.isFinite(Number(raw))) {
      const t = Number(raw);
      if (t > 0) return Math.round(t);
    }
  }
  const t = Number(value);
  if (Number.isFinite(t) && t > 0) return Math.round(t);
  return fallback ?? (Number(now) || Date.now());
}

export function occurredAtDateKey(value) {
  const ts = normalizeTimestamp(value, null);
  if (ts == null) return "";
  return toDateKey(ts);
}

function normalizeSource(source) {
  if (source == null) return null;
  if (typeof source !== "object" || Array.isArray(source)) return null;
  // Preserve unknown/future source objects without inventing architecture.
  // Keep a small known-label snapshot if present.
  const out = { ...source };
  if ("type" in out) out.type = normalizeLabel(out.type, 80);
  if ("id" in out) out.id = String(out.id ?? "").trim().slice(0, 200);
  if ("label" in out) out.label = normalizeLabel(out.label, MAX_ERROR_LOG_LABEL_LENGTH);
  if ("title" in out) out.title = normalizeLabel(out.title, MAX_ERROR_LOG_LABEL_LENGTH);
  // Drop empty-string type/id noise but keep object if it carries meaning.
  const hasMeaning = Object.keys(out).some((k) => {
    const v = out[k];
    if (v == null) return false;
    if (typeof v === "string") return v.trim().length > 0;
    if (typeof v === "number") return Number.isFinite(v);
    if (typeof v === "boolean") return true;
    if (typeof v === "object") return Object.keys(v).length > 0;
    return false;
  });
  return hasMeaning ? out : null;
}

export function normalizeErrorLogEntry(entry = {}, { now = Date.now(), createId = () => makeId("err") } = {}) {
  const record = entry && typeof entry === "object" && !Array.isArray(entry) ? entry : {};
  const fallbackNow = Number(now) || Date.now();
  const createdAt = normalizeTimestamp(record.createdAt, fallbackNow);
  const updatedAtRaw = normalizeTimestamp(record.updatedAt, createdAt);
  const updatedAt = Math.max(createdAt, updatedAtRaw);
  const idRaw = String(record.id ?? "").trim();

  const subjectId = String(record.subjectId ?? "").trim().slice(0, 200);
  const subjectName = normalizeLabel(record.subjectName, MAX_ERROR_LOG_LABEL_LENGTH);
  const topicIds = normalizeTopicIds(record.topicIds, { max: MAX_ERROR_LOG_TOPIC_IDS });
  const topicLabelsRaw = Array.isArray(record.topicLabels) ? record.topicLabels : [];
  // Keep label snapshots aligned to topicIds by index so a deleted topic's
  // label can still be recovered when other linked topics remain live.
  const topicLabels = topicIds.length
    ? topicIds.map((_, index) => normalizeLabel(topicLabelsRaw[index], MAX_ERROR_LOG_LABEL_LENGTH))
    : topicLabelsRaw
      .map((value) => normalizeLabel(value, MAX_ERROR_LOG_LABEL_LENGTH))
      .filter(Boolean)
      .slice(0, MAX_ERROR_LOG_TOPIC_IDS);

  return {
    id: idRaw || String(createId() || "").trim() || makeId("err"),
    type: "errorLogEntry",
    occurredAt: normalizeOccurredAt(record.occurredAt, { now: fallbackNow, fallback: createdAt }),
    createdAt,
    updatedAt,
    category: normalizeErrorLogCategory(record.category),
    explanation: normalizeText(record.explanation, MAX_ERROR_LOG_TEXT_LENGTH),
    notes: normalizeText(record.notes, MAX_ERROR_LOG_TEXT_LENGTH),
    subjectId,
    subjectName,
    topicIds,
    topicLabels,
    source: normalizeSource(record.source)
  };
}

export function validateErrorLogEntry(entry = {}, options = {}) {
  const value = normalizeErrorLogEntry(entry, options);
  if (!value.id) return { ok: false, error: "Error log entry is missing an id." };
  if (!CATEGORY_SET.has(value.category)) {
    return { ok: false, error: "Choose a category for this mistake." };
  }
  return { ok: true, value };
}

export function sortErrorLogEntries(entries = []) {
  return [...(Array.isArray(entries) ? entries : [])].sort((a, b) => {
    return (Number(b?.occurredAt) || 0) - (Number(a?.occurredAt) || 0)
      || (Number(b?.createdAt) || 0) - (Number(a?.createdAt) || 0)
      || String(b?.id || "").localeCompare(String(a?.id || ""));
  });
}

export function isManualErrorLogEntry(entry) {
  return !entry?.source;
}

export function errorLogNeedsManualNoteWarning(entry) {
  if (!isManualErrorLogEntry(entry)) return false;
  const explanation = String(entry?.explanation || "").trim();
  const notes = String(entry?.notes || "").trim();
  return !explanation && !notes;
}

export function errorLogSourceLabel(entry) {
  const source = entry?.source;
  if (!source) return "Manual entry";
  const label = normalizeLabel(source.label || source.title || "", MAX_ERROR_LOG_LABEL_LENGTH);
  if (label) return label;
  const type = normalizeLabel(source.type || "", 80);
  if (type) return `Source: ${type}`;
  return "Source unavailable";
}

export function getErrorLogExamAttemptSource(entry) {
  const source = entry?.source;
  if (!source || typeof source !== "object") return null;
  if (String(source.type || "") !== "examAttempt") return null;
  const attemptId = String(source.attemptId || "").trim();
  const questionId = String(source.questionId || "").trim();
  if (!attemptId || !questionId) return null;
  const partIdRaw = String(source.partId ?? "").trim();
  return {
    type: "examAttempt",
    attemptId,
    questionId,
    partId: partIdRaw || null,
    label: normalizeLabel(source.label || "Exam Questions", MAX_ERROR_LOG_LABEL_LENGTH) || "Exam Questions"
  };
}

const MEMORY_REVIEW_GRADES = new Set(["easy", "kinda", "didnt_know"]);

export function getErrorLogMemoryCardSource(entry) {
  const source = entry?.source;
  if (!source || typeof source !== "object") return null;
  if (String(source.type || "") !== "memoryCard") return null;
  const cardId = String(source.cardId || "").trim();
  if (!cardId) return null;
  const deckIdRaw = String(source.deckId ?? "").trim();
  const gradeRaw = String(source.reviewGrade ?? "").trim().toLowerCase();
  return {
    type: "memoryCard",
    cardId,
    deckId: deckIdRaw || null,
    label: normalizeLabel(source.label || "Memory card", MAX_ERROR_LOG_LABEL_LENGTH) || "Memory card",
    reviewedAt: normalizeTimestamp(source.reviewedAt, null),
    reviewGrade: MEMORY_REVIEW_GRADES.has(gradeRaw) ? gradeRaw : null
  };
}

export function isErrorLogSourceAvailable(entry, { questionsById = null, attemptsById = null, cardsById = null } = {}) {
  const source = entry?.source;
  if (!source) return true; // manual entry
  const exam = getErrorLogExamAttemptSource(entry);
  if (exam) {
    if (!(questionsById instanceof Map) || !(attemptsById instanceof Map)) return false;
    const question = questionsById.get(exam.questionId);
    const attempt = attemptsById.get(exam.attemptId);
    if (!question || !attempt) return false;
    if (String(attempt.questionId || "") !== String(question.id || "")) return false;
    if (exam.partId) {
      const parts = Array.isArray(attempt.partResults) ? attempt.partResults : [];
      return parts.some((p) => String(p?.partId || "") === exam.partId);
    }
    return true;
  }
  const memory = getErrorLogMemoryCardSource(entry);
  if (memory) {
    if (!(cardsById instanceof Map)) return false;
    return cardsById.has(memory.cardId);
  }
  // Unknown/future source types: cannot be opened.
  return false;
}

export function resolveErrorLogSubjectLabel(entry, subjects = []) {
  const subjectId = String(entry?.subjectId || "").trim();
  if (subjectId) {
    const match = (Array.isArray(subjects) ? subjects : []).find((s) => String(s?.id || "") === subjectId);
    if (match) {
      const name = normalizeLabel(match.name || match.key || "", MAX_ERROR_LOG_LABEL_LENGTH);
      if (name) return name;
    }
  }
  return normalizeLabel(entry?.subjectName || "", MAX_ERROR_LOG_LABEL_LENGTH);
}

export function resolveErrorLogTopicLabels(entry, topics = []) {
  const ids = normalizeTopicIds(entry?.topicIds, { max: MAX_ERROR_LOG_TOPIC_IDS });
  const topicList = Array.isArray(topics) ? topics : [];
  const byId = new Map(topicList.map((t) => [String(t?.id || ""), t]));
  const snapshots = Array.isArray(entry?.topicLabels) ? entry.topicLabels : [];
  const labels = [];
  const seen = new Set();
  const push = (raw) => {
    const label = normalizeLabel(raw, MAX_ERROR_LOG_LABEL_LENGTH);
    if (!label) return;
    const key = label.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    labels.push(label);
  };
  if (ids.length) {
    ids.forEach((id, index) => {
      const topic = byId.get(String(id));
      const live = normalizeLabel(topic?.title || "", MAX_ERROR_LOG_LABEL_LENGTH);
      if (live) push(live);
      else push(snapshots[index]);
    });
    return labels;
  }
  // Legacy snapshot-only entries (no ids).
  for (const raw of snapshots) push(raw);
  return labels;
}

export function errorLogEntryMatchesFilters(entry, filters = {}, { subjects = [], topics = [] } = {}) {
  const subjectFilter = String(filters.subjectId || "").trim();
  const topicFilter = String(filters.topicId || "").trim();
  const categoryFilter = normalizeErrorLogCategory(filters.category);
  const sourceFilter = String(filters.source || "all");
  const uncategorisedOnly = !!filters.uncategorisedOnly;
  const unassignedOnly = !!filters.unassignedOnly;

  const category = normalizeErrorLogCategory(entry?.category);
  if (uncategorisedOnly && category) return false;
  if (categoryFilter && category !== categoryFilter) return false;

  const subjectId = String(entry?.subjectId || "").trim();
  const subjectLabel = resolveErrorLogSubjectLabel(entry, subjects);
  const topicIds = normalizeTopicIds(entry?.topicIds, { max: MAX_ERROR_LOG_TOPIC_IDS });
  const topicLabels = resolveErrorLogTopicLabels(entry, topics);
  const hasSubjectContext = !!subjectId || !!subjectLabel;
  const hasTopicContext = topicIds.length > 0 || topicLabels.length > 0;

  if (subjectFilter === "__none__") {
    if (hasSubjectContext) return false;
  } else if (subjectFilter) {
    if (subjectId !== subjectFilter) return false;
  }

  if (topicFilter === "__none__") {
    if (hasTopicContext) return false;
  } else if (topicFilter) {
    if (!topicIds.includes(topicFilter)) return false;
  }

  if (unassignedOnly && (hasSubjectContext || hasTopicContext)) return false;

  const manual = isManualErrorLogEntry(entry);
  if (sourceFilter === "manual" && !manual) return false;
  if (sourceFilter === "sourced" && manual) return false;

  return true;
}
