import { LOST_MARK_REASON_CODES } from "./examQuestionEvidence.js";

export const ERROR_LOG_SCHEMA_VERSION = 1;

const text = (value, max = 4000) => String(value ?? "").trim().slice(0, max);
const uniqueIds = (values) => [...new Set(
  (Array.isArray(values) ? values : []).map((value) => text(value, 160)).filter(Boolean)
)];

export function createErrorLogEntry(input = {}) {
  const id = text(input.id, 240);
  const sourceKind = text(input.sourceKind, 40);
  const sourceAttemptId = text(input.sourceAttemptId, 240);
  const targetKind = text(input.targetKind, 40);
  const targetId = text(input.targetId, 240);
  if (!id || !sourceAttemptId || !targetId) {
    throw new TypeError("An Error Log entry needs an ID, source attempt and learning item.");
  }
  if (!["memory", "exam-question"].includes(sourceKind)) {
    throw new TypeError("Error Log source must be Memory or an exam question.");
  }
  if (sourceKind === "exam-question" && targetKind !== "exam-question") {
    throw new TypeError("An exam-question mistake must link to its exam question.");
  }
  if (sourceKind === "memory" && !["card", "quote", "analysis"].includes(targetKind)) {
    throw new TypeError("A Memory mistake must link to a card, quote or analysis item.");
  }

  const categoryCode = input.categoryCode == null || input.categoryCode === ""
    ? null : text(input.categoryCode, 1).toUpperCase();
  if (categoryCode && !Object.hasOwn(LOST_MARK_REASON_CODES, categoryCode)) {
    throw new TypeError("Choose one of the existing Error Log categories.");
  }

  const occurredAt = Number(input.occurredAt ?? Date.now());
  const createdAt = Number(input.createdAt ?? occurredAt);
  const updatedAt = Number(input.updatedAt ?? createdAt);
  if (![occurredAt, createdAt, updatedAt].every((value) => Number.isFinite(value) && value >= 0)) {
    throw new TypeError("Error Log dates must be valid timestamps.");
  }

  return {
    id, schemaVersion: ERROR_LOG_SCHEMA_VERSION, occurredAt, createdAt, updatedAt,
    sourceKind, sourceAttemptId, sessionId: text(input.sessionId, 240),
    targetKind, targetId, partId: text(input.partId, 160),
    partLabel: text(input.partLabel, 240), subjectId: text(input.subjectId, 160),
    subjectLabel: text(input.subjectLabel, 160), topicIds: uniqueIds(input.topicIds),
    targetLabel: text(input.targetLabel, 500), categoryCode,
    description: text(input.description), notes: text(input.notes)
  };
}

export function createErrorLogEntriesFromExamAttempt(attempt, question) {
  if (!attempt?.id || !question?.id || attempt.target?.id !== question.id) return [];
  const parts = Array.isArray(attempt.parts) ? attempt.parts : [];
  const questionParts = new Map((Array.isArray(question.parts) ? question.parts : [])
    .map((part) => [String(part.id), part]));
  const entries = [];

  for (const part of parts) {
    const partId = text(part?.partId, 160);
    if (!partId) continue;
    const codes = [...new Set(
      (Array.isArray(part.lostMarkReasonCodes) ? part.lostMarkReasonCodes : [])
        .map((code) => text(code, 1).toUpperCase())
        .filter((code) => Object.hasOwn(LOST_MARK_REASON_CODES, code))
    )];
    const note = text(part.lostMarkReasonNote);
    if (!codes.length && !note) continue;

    const sourcePart = questionParts.get(partId);
    const topicIds = uniqueIds(part.topicIds?.length
      ? part.topicIds : (attempt.context?.topicIds || question.context?.topicIds || []));
    const shared = {
      occurredAt: attempt.occurredAt, createdAt: attempt.occurredAt, updatedAt: attempt.occurredAt,
      sourceKind: "exam-question", sourceAttemptId: attempt.id, sessionId: attempt.sessionId,
      targetKind: "exam-question", targetId: question.id, partId,
      partLabel: sourcePart?.label || partId,
      subjectId: attempt.context?.subjectId || question.context?.subjectId || "",
      topicIds, targetLabel: String(question.prompt || "Exam question").trim().slice(0, 500),
      description: note
    };

    for (const code of (codes.length ? codes : [null])) {
      entries.push(createErrorLogEntry({
        ...shared,
        id: "exam-" + encodeURIComponent(attempt.id) + "-" + encodeURIComponent(partId) + "-" + (code || "note"),
        categoryCode: code
      }));
    }
  }
  return entries;
}
