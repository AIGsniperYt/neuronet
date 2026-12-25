// Pure helpers for Exam Question attempts (Slice 2).
//
// Attempts are first-class local evidence records. Cold/seen context is derived
// from the question + attempt history (no per-attempt flag). Unmarked is null,
// never 0. 0 is a real mark.

import { collapseWhitespace } from "../subjectModel.js";

export const MAX_ANSWER_LENGTH = 20000;

function makeId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeMarkdown(value, maxLength = MAX_ANSWER_LENGTH) {
  const text = String(value ?? "").replace(/\r\n?/g, "\n").trim();
  if (!text) return "";
  return text.length > maxLength ? text.slice(0, maxLength) : text;
}

function normalizeMarkValue(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return { invalid: true };
  const rounded = Math.round(n * 1000) / 1000;
  return { value: rounded };
}

function normalizeAvailableMark(value) {
  const raw = normalizeMarkValue(value);
  if (!raw || raw.invalid) return null;
  if (raw.value <= 0) return null;
  return raw.value;
}

function normalizeTimestamp(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

export function normalizeExamAttemptPartResult(part = {}, { fallbackPart = null } = {}) {
  const record = part && typeof part === "object" ? part : {};
  const fallback = fallbackPart && typeof fallbackPart === "object" ? fallbackPart : null;
  const partId = String(record.partId ?? fallback?.partId ?? "").trim();
  if (!partId) return { error: "Part result is missing a part id." };
  const label = collapseWhitespace(record.label ?? fallback?.label ?? "").slice(0, 40);
  const available = normalizeAvailableMark(record.availableMarks ?? fallback?.availableMarks);
  if (available == null) return { error: "Part available marks must be a positive number." };
  const rawAwarded = normalizeMarkValue(record.awardedMarks);
  if (rawAwarded?.invalid) return { error: `Marks for ${label || "part"} must be a number.` };
  const awarded = rawAwarded == null ? null : rawAwarded.value;
  if (awarded != null && (awarded < 0 || awarded > available)) {
    return { error: `Marks for ${label || "part"} must be between 0 and ${available}.` };
  }
  return {
    value: {
      partId,
      label,
      availableMarks: available,
      awardedMarks: awarded
    }
  };
}

export function normalizeExamAttempt(attempt = {}, {
  now = Date.now(),
  createId = () => makeId("att"),
  question = null
} = {}) {
  const record = attempt && typeof attempt === "object" ? attempt : {};
  const fallbackNow = Number(now) || Date.now();
  const createdRaw = Number(record.createdAt);
  const createdAt = Number.isFinite(createdRaw) && createdRaw > 0 ? Math.round(createdRaw) : fallbackNow;
  const updatedRaw = Number(record.updatedAt);
  const updatedAt = Number.isFinite(updatedRaw) && updatedRaw > 0
    ? Math.max(Math.round(updatedRaw), createdAt)
    : createdAt;
  const idRaw = String(record.id ?? "").trim();
  const questionId = String(record.questionId ?? "").trim();

  const questionParts = Array.isArray(question?.parts) ? question.parts : null;
  const inputPartResults = Array.isArray(record.partResults) ? record.partResults : [];
  let partResults = [];
  let partError = null;

  if (inputPartResults.length) {
    // Stored snapshots win over the current question structure so later
    // question edits cannot rewrite historical attempts. Current question
    // parts only fill in missing fields (e.g. on initial creation).
    for (const item of inputPartResults) {
      const partId = String(item?.partId || "").trim();
      const qPart = (questionParts || []).find((p) => String(p?.id || "").trim() === partId) || null;
      const normalized = normalizeExamAttemptPartResult(item, {
        fallbackPart: qPart
          ? { partId, label: qPart.label || "", availableMarks: qPart.marks }
          : null
      });
      if (normalized.error) { partError = normalized.error; break; }
      partResults.push(normalized.value);
    }
  } else if (questionParts && questionParts.length) {
    for (const qPart of questionParts) {
      const qPartId = String(qPart?.id || "").trim();
      if (!qPartId) continue;
      const normalized = normalizeExamAttemptPartResult({ partId: qPartId }, {
        fallbackPart: {
          partId: qPartId,
          label: qPart?.label || "",
          availableMarks: qPart?.marks
        }
      });
      if (normalized.error) { partError = normalized.error; break; }
      partResults.push(normalized.value);
    }
  }

  const availableFromParts = partResults.length
    ? Math.round(partResults.reduce((sum, p) => sum + (Number(p.availableMarks) || 0), 0) * 1000) / 1000
    : null;
  const availableRaw = normalizeAvailableMark(record.availableMarks ?? question?.marks ?? availableFromParts);
  const availableMarks = availableFromParts != null ? availableFromParts : (availableRaw ?? 0);

  const rawAwarded = normalizeMarkValue(record.awardedMarks);
  let awardedMarks = rawAwarded == null ? null : (rawAwarded.invalid ? { invalid: true } : rawAwarded.value);

  if (partResults.length) {
    const allMarked = partResults.every((p) => p.awardedMarks != null);
    awardedMarks = allMarked
      ? Math.round(partResults.reduce((sum, p) => sum + (Number(p.awardedMarks) || 0), 0) * 1000) / 1000
      : null;
  }

  return {
    value: {
      id: idRaw || String(createId() || "").trim() || makeId("att"),
      type: "examAttempt",
      questionId,
      availableMarks,
      awardedMarks: (awardedMarks && typeof awardedMarks === "object" && awardedMarks.invalid) ? NaN : awardedMarks,
      partResults,
      answer: normalizeMarkdown(record.answer, MAX_ANSWER_LENGTH),
      attemptedAt: normalizeTimestamp(record.attemptedAt) ?? createdAt,
      startedAt: normalizeTimestamp(record.startedAt),
      answeredAt: normalizeTimestamp(record.answeredAt),
      markedAt: normalizeTimestamp(record.markedAt),
      createdAt,
      updatedAt
    },
    error: partError
  };
}

export function validateExamAttempt(attempt = {}, options = {}) {
  const normalized = normalizeExamAttempt(attempt, options);
  if (normalized.error) return { ok: false, error: normalized.error };
  const a = normalized.value;
  if (!a.questionId) return { ok: false, error: "Attempt is missing a question." };
  if (!(a.availableMarks > 0)) return { ok: false, error: "Available marks must be greater than zero." };
  if (Number.isNaN(a.awardedMarks)) return { ok: false, error: "Awarded marks must be a number." };
  if (a.awardedMarks != null && (a.awardedMarks < 0 || a.awardedMarks > a.availableMarks)) {
    return { ok: false, error: `Awarded marks must be between 0 and ${a.availableMarks}.` };
  }
  // part-level bounds already validated in normalization
  return { ok: true, value: a };
}

export function compareExamAttempts(a, b) {
  return (Number(b?.attemptedAt) || 0) - (Number(a?.attemptedAt) || 0)
    || (Number(b?.createdAt) || 0) - (Number(a?.createdAt) || 0)
    || String(b?.id || "").localeCompare(String(a?.id || ""));
}

export function sortExamAttempts(attempts = []) {
  return [...(Array.isArray(attempts) ? attempts : [])].sort(compareExamAttempts);
}

export function attemptsForQuestion(attempts = [], questionId = "") {
  const qid = String(questionId || "").trim();
  if (!qid) return [];
  return sortExamAttempts((Array.isArray(attempts) ? attempts : []).filter((a) => String(a?.questionId || "").trim() === qid));
}

export function isColdFirstAttempt(question, attempt, attempts = []) {
  if (String(question?.priorExposure || "unseen") === "seen") return false;
  const qid = String(question?.id || attempt?.questionId || "").trim();
  if (!qid) return false;
  const list = attemptsForQuestion(attempts, qid);
  if (!list.length) return false;
  // first attempt = earliest by attemptedAt/createdAt; sortExamAttempts is desc so last is earliest
  const earliest = list[list.length - 1];
  return String(earliest?.id || "") === String(attempt?.id || "");
}

export function needsColdFlow(question, attempts = []) {
  if (String(question?.priorExposure || "unseen") === "seen") return false;
  const qid = String(question?.id || "").trim();
  if (!qid) return false;
  return attemptsForQuestion(attempts, qid).length === 0;
}

export function attemptDisplayMarks(attempt) {
  if (!attempt || attempt.awardedMarks == null) return "Unmarked";
  return `${attempt.awardedMarks}/${attempt.availableMarks}`;
}

export function formatAttemptDate(timestamp) {
  const n = Number(timestamp);
  if (!Number.isFinite(n) || n <= 0) return "Unknown date";
  try {
    return new Date(n).toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {
    return new Date(n).toISOString();
  }
}
