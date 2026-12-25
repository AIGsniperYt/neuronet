// Pure helpers for the Exam Questions bank (Slice 1).
//
// Questions are first-class local records. They may link to canonical Topics
// (question-level and/or per-part) and to an optional shared exam paper record.
// Subject is derived from linked Topics; never stored on a question.
// `priorExposure` is stored only as "unseen" | "seen" and defaults to "unseen";
// it is never derived from attempts/activity in Slice 1.

import { collapseWhitespace } from "../subjectModel.js";
import {
  MAX_LINKED_TOPIC_IDS,
  normalizeTopicIds,
  resolveLinkedTopics,
  topicSubjectLabel
} from "./topicsModel.js";

export const MAX_QUESTION_PARTS = 20;
export const MAX_QUESTION_TEXT_LENGTH = 8000;
export const MAX_MARK_SCHEME_LENGTH = 12000;
export const MAX_SOURCE_LENGTH = 500;
export const MAX_PAPER_FIELD_LENGTH = 120;

function makeId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeText(value, maxLength = MAX_QUESTION_TEXT_LENGTH) {
  const text = String(value ?? "").replace(/\r\n?/g, "\n").trim();
  if (!text) return "";
  return text.length > maxLength ? text.slice(0, maxLength) : text;
}

function normalizeSingleLine(value, maxLength = MAX_SOURCE_LENGTH) {
  const text = collapseWhitespace(value);
  if (!text) return "";
  return text.length > maxLength ? text.slice(0, maxLength) : text;
}

function normalizePositiveMark(value) {
  const raw = typeof value === "string" ? value.trim() : value;
  if (raw === "" || raw == null) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  // Keep marks tidy (allow halves/decimals but avoid float noise).
  return Math.round(n * 1000) / 1000;
}

function normalizeNonNegativeInt(value) {
  const raw = typeof value === "string" ? value.trim() : value;
  if (raw === "" || raw == null) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n)) return null;
  return n;
}

export function normalizePriorExposure(value) {
  return value === "seen" ? "seen" : "unseen";
}

export function normalizeExamPaper(paper = {}, { now = Date.now(), createId = () => makeId("qp") } = {}) {
  const record = paper && typeof paper === "object" ? paper : {};
  const fallbackNow = Number(now) || Date.now();
  const createdRaw = Number(record.createdAt);
  const createdAt = Number.isFinite(createdRaw) && createdRaw > 0 ? Math.round(createdRaw) : fallbackNow;
  const updatedRaw = Number(record.updatedAt);
  const updatedAt = Number.isFinite(updatedRaw) && updatedRaw > 0
    ? Math.max(Math.round(updatedRaw), createdAt)
    : createdAt;
  const idRaw = String(record.id ?? "").trim();
  const year = normalizeNonNegativeInt(record.year);
  return {
    id: idRaw || String(createId() || "").trim() || makeId("qp"),
    type: "examPaper",
    examBoard: normalizeSingleLine(record.examBoard, MAX_PAPER_FIELD_LENGTH),
    qualification: normalizeSingleLine(record.qualification, MAX_PAPER_FIELD_LENGTH),
    year: year != null && year >= 1900 && year <= 2100 ? year : null,
    series: normalizeSingleLine(record.series, MAX_PAPER_FIELD_LENGTH),
    paper: normalizeSingleLine(record.paper, MAX_PAPER_FIELD_LENGTH),
    paperCode: normalizeSingleLine(record.paperCode, MAX_PAPER_FIELD_LENGTH),
    source: normalizeSingleLine(record.source, MAX_SOURCE_LENGTH),
    notes: normalizeText(record.notes, MAX_MARK_SCHEME_LENGTH),
    createdAt,
    updatedAt,
    archivedAt: Number.isFinite(Number(record.archivedAt)) && Number(record.archivedAt) > 0
      ? Math.round(Number(record.archivedAt))
      : null
  };
}

export function paperLabel(paper) {
  if (!paper || typeof paper !== "object") return "Untitled paper";
  const parts = [];
  const board = normalizeSingleLine(paper.examBoard, MAX_PAPER_FIELD_LENGTH);
  const qual = normalizeSingleLine(paper.qualification, MAX_PAPER_FIELD_LENGTH);
  const year = normalizeNonNegativeInt(paper.year);
  const series = normalizeSingleLine(paper.series, MAX_PAPER_FIELD_LENGTH);
  const name = normalizeSingleLine(paper.paper, MAX_PAPER_FIELD_LENGTH);
  const code = normalizeSingleLine(paper.paperCode, MAX_PAPER_FIELD_LENGTH);
  if (board) parts.push(board);
  if (qual) parts.push(qual);
  if (year != null) parts.push(String(year));
  if (series) parts.push(series);
  if (name) parts.push(name);
  if (code) parts.push(`(${code})`);
  const label = parts.join(" ").trim();
  return label || "Untitled paper";
}

export function paperOptionLabel(paper) {
  return paperLabel(paper);
}

export function normalizeQuestionPart(part = {}, { createId = () => makeId("part") } = {}) {
  const record = part && typeof part === "object" ? part : {};
  const text = normalizeText(record.text, MAX_QUESTION_TEXT_LENGTH);
  const marks = normalizePositiveMark(record.marks);
  if (!text || marks == null) return null;
  const idRaw = String(record.id ?? "").trim();
  return {
    id: idRaw || String(createId() || "").trim() || makeId("part"),
    label: normalizeSingleLine(record.label, 40),
    text,
    marks,
    markScheme: normalizeText(record.markScheme, MAX_MARK_SCHEME_LENGTH),
    topicIds: normalizeTopicIds(record.topicIds, { max: MAX_LINKED_TOPIC_IDS })
  };
}

export function normalizeQuestionParts(value, options = {}) {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  for (const item of list) {
    const part = normalizeQuestionPart(item, options);
    if (part) out.push(part);
    if (out.length >= MAX_QUESTION_PARTS) break;
  }
  return out;
}

export function totalMarksForParts(parts = []) {
  const sum = (Array.isArray(parts) ? parts : []).reduce((acc, part) => {
    const marks = normalizePositiveMark(part?.marks);
    return acc + (marks == null ? 0 : marks);
  }, 0);
  return Math.round(sum * 1000) / 1000;
}

export function hasAnyMarkScheme(question = {}) {
  const q = question && typeof question === "object" ? question : {};
  if (normalizeText(q.markScheme, MAX_MARK_SCHEME_LENGTH)) return true;
  const parts = Array.isArray(q.parts) ? q.parts : [];
  return parts.some((part) => normalizeText(part?.markScheme, MAX_MARK_SCHEME_LENGTH));
}

export function normalizeExamQuestion(question = {}, { now = Date.now(), createId = () => makeId("q"), partId = () => makeId("part") } = {}) {
  const record = question && typeof question === "object" ? question : {};
  const fallbackNow = Number(now) || Date.now();
  const createdRaw = Number(record.createdAt);
  const createdAt = Number.isFinite(createdRaw) && createdRaw > 0 ? Math.round(createdRaw) : fallbackNow;
  const updatedRaw = Number(record.updatedAt);
  const updatedAt = Number.isFinite(updatedRaw) && updatedRaw > 0
    ? Math.max(Math.round(updatedRaw), createdAt)
    : createdAt;
  const idRaw = String(record.id ?? "").trim();
  const parts = normalizeQuestionParts(record.parts, { createId: partId });
  const text = normalizeText(record.text, MAX_QUESTION_TEXT_LENGTH);
  const ownMarks = normalizePositiveMark(record.marks);
  const marks = parts.length > 0 ? totalMarksForParts(parts) : (ownMarks ?? 0);
  return {
    id: idRaw || String(createId() || "").trim() || makeId("q"),
    type: "examQuestion",
    text,
    marks,
    markScheme: normalizeText(record.markScheme, MAX_MARK_SCHEME_LENGTH),
    parts,
    topicIds: normalizeTopicIds(record.topicIds, { max: MAX_LINKED_TOPIC_IDS }),
    priorExposure: normalizePriorExposure(record.priorExposure),
    paperId: String(record.paperId ?? "").trim(),
    source: normalizeSingleLine(record.source, MAX_SOURCE_LENGTH),
    createdAt,
    updatedAt,
    archivedAt: Number.isFinite(Number(record.archivedAt)) && Number(record.archivedAt) > 0
      ? Math.round(Number(record.archivedAt))
      : null
  };
}

export function validateExamQuestion(question = {}) {
  const q = normalizeExamQuestion(question);
  if (!q.text && q.parts.length === 0) {
    return { ok: false, error: "Add question text or at least one part." };
  }
  if (q.parts.length === 0) {
    if (!(q.marks > 0)) return { ok: false, error: "Marks must be a positive number." };
  } else {
    const partSum = totalMarksForParts(q.parts);
    if (!(partSum > 0)) return { ok: false, error: "Add at least one valid part with marks." };
    // normalizeExamQuestion already forces marks = sum; this guards malformed inputs.
    if (Math.abs(q.marks - partSum) > 0.001) {
      return { ok: false, error: "Total marks must equal the sum of part marks." };
    }
  }
  if (!hasAnyMarkScheme(q)) {
    return { ok: false, error: "Add a mark scheme (question or part)." };
  }
  return { ok: true, value: q };
}

/** Detach a paper from questions (used before paper deletion). Returns new question objects for changed ones. */
export function detachPaperFromQuestions(questions = [], paperId = "") {
  const pid = String(paperId || "").trim();
  if (!pid) return [];
  return (Array.isArray(questions) ? questions : [])
    .filter((q) => String(q?.paperId || "").trim() === pid)
    .map((q) => ({ ...q, paperId: "", updatedAt: Date.now() }));
}

export function compareExamPapers(a, b) {
  return (Number(b?.createdAt) || 0) - (Number(a?.createdAt) || 0)
    || String(a?.id || "").localeCompare(String(b?.id || ""));
}

export function compareExamQuestions(a, b) {
  return (Number(b?.createdAt) || 0) - (Number(a?.createdAt) || 0)
    || String(a?.id || "").localeCompare(String(b?.id || ""));
}

export function sortExamPapers(papers = []) {
  return [...(papers || [])].sort(compareExamPapers);
}

export function sortExamQuestions(questions = []) {
  return [...(questions || [])].sort(compareExamQuestions);
}

function normalizeSearchText(value) {
  return String(value ?? "").toLowerCase();
}

export function questionMatchesSearch(question, query, { papersById = new Map(), topicsById = new Map() } = {}) {
  const q = normalizeSearchText(query).trim();
  if (!q) return true;
  const record = question && typeof question === "object" ? question : {};
  const haystacks = [];
  haystacks.push(record.text, record.markScheme, record.source);
  const parts = Array.isArray(record.parts) ? record.parts : [];
  for (const part of parts) {
    haystacks.push(part?.label, part?.text, part?.markScheme);
  }
  const paper = papersById.get(String(record.paperId || "").trim());
  if (paper) haystacks.push(paperLabel(paper), paper.examBoard, paper.qualification, paper.series, paper.paper, paper.paperCode, paper.source, paper.notes);
  for (const topicId of normalizeTopicIds(record.topicIds, { max: Infinity })) {
    const topic = topicsById.get(String(topicId));
    if (topic?.title) haystacks.push(topic.title);
  }
  for (const part of parts) {
    for (const topicId of normalizeTopicIds(part?.topicIds, { max: Infinity })) {
      const topic = topicsById.get(String(topicId));
      if (topic?.title) haystacks.push(topic.title);
    }
  }
  return haystacks.some((value) => normalizeSearchText(value).includes(q));
}

export function filterExamQuestions(questions = [], {
  search = "",
  topicId = "",
  paperId = "",
  exposure = "all",
  showArchived = false,
  papersById = new Map(),
  topicsById = new Map()
} = {}) {
  const topicFilter = String(topicId || "").trim();
  const paperFilter = String(paperId || "").trim();
  const exposureFilter = String(exposure || "all");
  return (Array.isArray(questions) ? questions : []).filter((question) => {
    const archived = !!question?.archivedAt;
    if (!showArchived && archived) return false;
    if (exposureFilter === "seen" && question?.priorExposure !== "seen") return false;
    if (exposureFilter === "unseen" && question?.priorExposure === "seen") return false;
    if (paperFilter === "__none__") {
      if (String(question?.paperId || "").trim()) return false;
    } else if (paperFilter) {
      if (String(question?.paperId || "").trim() !== paperFilter) return false;
    }
    if (topicFilter) {
      const qTopicIds = normalizeTopicIds(question?.topicIds, { max: Infinity });
      const partTopicIds = (Array.isArray(question?.parts) ? question.parts : [])
        .flatMap((part) => normalizeTopicIds(part?.topicIds, { max: Infinity }));
      if (!qTopicIds.includes(topicFilter) && !partTopicIds.includes(topicFilter)) return false;
    }
    if (!questionMatchesSearch(question, search, { papersById, topicsById })) return false;
    return true;
  });
}

export function groupQuestionsByPaper(questions = [], papers = []) {
  const paperList = sortExamPapers(papers);
  const byId = new Map(paperList.map((paper) => [String(paper.id), paper]));
  const groups = new Map();
  const ensure = (key, label, paper) => {
    if (!groups.has(key)) groups.set(key, { key, label, paper: paper || null, questions: [] });
    return groups.get(key);
  };
  for (const question of sortExamQuestions(questions)) {
    const pid = String(question?.paperId || "").trim();
    const paper = pid ? byId.get(pid) : null;
    if (paper) {
      ensure(pid, paperLabel(paper), paper).questions.push(question);
    } else {
      ensure("__none__", "No paper", null).questions.push(question);
    }
  }
  // Order: known papers by paper order, then No paper. Include empty paper groups? No, only groups that have questions.
  const ordered = [];
  for (const paper of paperList) {
    const g = groups.get(String(paper.id));
    if (g) ordered.push(g);
  }
  const none = groups.get("__none__");
  if (none) ordered.push(none);
  // Also include questions referencing missing papers (dangling paperId) — they ended up in __none__ above.
  return ordered;
}

export function questionDisplayTitle(question) {
  const text = normalizeText(question?.text, 200);
  if (text) return text.replace(/\s+/g, " ").slice(0, 120);
  const parts = Array.isArray(question?.parts) ? question.parts : [];
  const first = parts.find((p) => normalizeText(p?.text, 200));
  if (first) {
    const prefix = first.label ? `${first.label} ` : "";
    return `${prefix}${normalizeText(first.text, 200).replace(/\s+/g, " ")}`.slice(0, 120);
  }
  return "Untitled question";
}

export function resolveQuestionTopicTitles(question, topics = []) {
  return resolveLinkedTopics(question?.topicIds, topics)
    .map((topic) => normalizeSingleLine(topic?.title || "", 200))
    .filter(Boolean);
}

/**
 * Derive Subject labels from canonical Topic links (question-level and
 * per-part). Subject is never stored on the question; unassigned linked topics
 * contribute nothing and dangling topic IDs are ignored.
 */
export function resolveQuestionSubjectLabels(question, topics = [], subjects = []) {
  const topicList = Array.isArray(topics) ? topics : [];
  const linkedIds = [
    ...normalizeTopicIds(question?.topicIds, { max: Infinity }),
    ...(Array.isArray(question?.parts) ? question.parts : [])
      .flatMap((part) => normalizeTopicIds(part?.topicIds, { max: Infinity }))
  ];
  const labels = [];
  const seen = new Set();
  for (const topic of resolveLinkedTopics(linkedIds, topicList)) {
    const label = normalizeSingleLine(topicSubjectLabel(topic, subjects), 200);
    if (!label || label === "No subject" || seen.has(label)) continue;
    seen.add(label);
    labels.push(label);
  }
  return labels;
}
