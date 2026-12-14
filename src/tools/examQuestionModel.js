// Canonical, account-owned exam-question record model.
// Prompt and mark-scheme content live once on the question; attempts refer to
// the immutable contentVersion they were assessed against.

export const EXAM_QUESTION_RECORD_SCHEMA_VERSION = 1;

function text(value) {
  return value == null ? "" : String(value);
}

function stringList(value) {
  return [...new Set(
    (Array.isArray(value) ? value : [])
      .map((entry) => text(entry).trim())
      .filter(Boolean)
  )];
}

function finiteNonNegative(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new TypeError(field + " must be a finite non-negative number.");
  }
  return number;
}

function optionalNonNegative(value, field) {
  return value == null || value === "" ? null : finiteNonNegative(value, field);
}

function positiveVersion(value, field) {
  const version = Number(value ?? 1);
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new TypeError(field + " must be a positive safe integer.");
  }
  return version;
}

function normalizePart(part, index) {
  if (!part || typeof part !== "object" || Array.isArray(part)) {
    throw new TypeError("parts[" + index + "] must be an object.");
  }
  const id = text(part.id ?? part.partId ?? ("part-" + (index + 1))).trim();
  if (!id) throw new TypeError("parts[" + index + "].id is required.");
  return {
    id,
    label: text(part.label),
    prompt: text(part.prompt),
    marks: optionalNonNegative(part.marks, "parts[" + index + "].marks"),
    markScheme: text(part.markScheme),
    topicIds: stringList(part.topicIds),
    skillIds: stringList(part.skillIds)
  };
}

export function createExamQuestionRecord(input, { now = Date.now() } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("An exam-question record is required.");
  }

  const id = text(input.id).trim();
  if (!id) throw new TypeError("An exam-question record requires a stable id.");

  const prompt = text(input.prompt);
  if (!prompt.trim()) throw new TypeError("An exam question requires prompt content.");

  const timestamp = finiteNonNegative(now, "now");
  const createdAt = finiteNonNegative(input.createdAt ?? timestamp, "createdAt");
  const updatedAt = finiteNonNegative(input.updatedAt ?? timestamp, "updatedAt");
  const contentVersion = positiveVersion(input.contentVersion, "contentVersion");
  const totalMarks = optionalNonNegative(input.totalMarks, "totalMarks");
  const parts = (Array.isArray(input.parts) ? input.parts : []).map(normalizePart);
  const partIds = parts.map((part) => part.id);
  if (new Set(partIds).size !== partIds.length) {
    throw new TypeError("Exam-question part IDs must be unique.");
  }

  const status = text(input.status || "active");
  if (!["active", "archived"].includes(status)) {
    throw new TypeError("Exam-question status must be active or archived.");
  }

  const context = input.context && typeof input.context === "object" && !Array.isArray(input.context)
    ? input.context
    : {};
  const provenance = input.provenance && typeof input.provenance === "object" && !Array.isArray(input.provenance)
    ? input.provenance
    : {};

  return {
    id,
    schemaVersion: EXAM_QUESTION_RECORD_SCHEMA_VERSION,
    contentVersion,
    prompt,
    markScheme: text(input.markScheme),
    totalMarks,
    parts,
    context: {
      subjectId: text(context.subjectId).trim(),
      qualification: text(context.qualification).trim(),
      examBoard: text(context.examBoard).trim(),
      specificationRefs: stringList(context.specificationRefs),
      topicIds: stringList(context.topicIds),
      skillIds: stringList(context.skillIds),
      paperId: text(context.paperId).trim(),
      paperYear: text(context.paperYear).trim(),
      paperSeries: text(context.paperSeries).trim(),
      paperNumber: text(context.paperNumber).trim(),
      questionNumber: text(context.questionNumber).trim()
    },
    provenance: {
      questionSource: text(provenance.questionSource).trim(),
      questionSourceLabel: text(provenance.questionSourceLabel).trim(),
      questionSourceUrl: text(provenance.questionSourceUrl).trim(),
      markSchemeSource: text(provenance.markSchemeSource).trim(),
      markSchemeSourceLabel: text(provenance.markSchemeSourceLabel).trim(),
      markSchemeSourceUrl: text(provenance.markSchemeSourceUrl).trim()
    },
    tags: stringList(input.tags),
    status,
    createdAt,
    updatedAt
  };
}

// Only assessment-defining content increments contentVersion. Changing a tag,
// display label or taxonomy link must not invalidate an attempt's mark scheme.
export function examQuestionContentSignature(question) {
  return JSON.stringify({
    prompt: text(question?.prompt),
    markScheme: text(question?.markScheme),
    totalMarks: question?.totalMarks == null ? null : Number(question.totalMarks),
    parts: (Array.isArray(question?.parts) ? question.parts : []).map((part) => ({
      id: text(part?.id ?? part?.partId),
      label: text(part?.label),
      prompt: text(part?.prompt),
      marks: part?.marks == null ? null : Number(part.marks),
      markScheme: text(part?.markScheme)
    }))
  });
}

export function examQuestionRecordsEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}
