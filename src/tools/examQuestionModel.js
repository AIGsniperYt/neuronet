// Canonical, account-owned exam-question record model.
// Assessment content is versioned and old versions are retained so historical
// attempts remain interpretable after the question or mark scheme is edited.

export const EXAM_QUESTION_RECORD_SCHEMA_VERSION = 1;
const CAPTURE_EXPOSURES = new Set(["unseen", "previously-seen", "unknown"]);
// Keep a deliberate safety margin below the Cloudflare Worker’s 400 KiB
// per-record ceiling so JSON metadata and sync envelopes cannot push a record
// over the remote limit.
export const EXAM_QUESTION_MAX_SYNC_RECORD_BYTES = 320 * 1024;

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

function normalizePart(part, index, { historical = false } = {}) {
  if (!part || typeof part !== "object" || Array.isArray(part)) {
    throw new TypeError("parts[" + index + "] must be an object.");
  }
  const id = text(part.id ?? part.partId ?? ("part-" + (index + 1))).trim();
  if (!id) throw new TypeError("parts[" + index + "].id is required.");
  const normalized = {
    id,
    label: text(part.label),
    prompt: text(part.prompt),
    marks: optionalNonNegative(part.marks, "parts[" + index + "].marks"),
    markScheme: text(part.markScheme),
    objectiveIds: stringList(part.objectiveIds)
  };
  if (!historical) {
    normalized.topicIds = stringList(part.topicIds);
    normalized.skillIds = stringList(part.skillIds);
  }
  return normalized;
}

const CRITERION_GROUP_TYPES = new Set([
  "independent", "alternative", "conditional", "grouped", "holistic"
]);

function normalizeMarkSchemeCriteria(criteria, parts = [], label = "markSchemeCriteria") {
  const partIds = new Set(parts.map((part) => part.id));
  const normalized = (Array.isArray(criteria) ? criteria : []).map((criterion, index) => {
    if (!criterion || typeof criterion !== "object" || Array.isArray(criterion)) {
      throw new TypeError(label + "[" + index + "] must be an object.");
    }
    const id = text(criterion.id).trim();
    const criterionText = text(criterion.text).trim();
    if (!id) throw new TypeError(label + "[" + index + "].id is required.");
    if (!criterionText) throw new TypeError(label + "[" + index + "].text is required.");
    const groupType = text(criterion.groupType || "independent");
    if (!CRITERION_GROUP_TYPES.has(groupType)) {
      throw new TypeError(label + "[" + index + "].groupType is unsupported.");
    }
    const groupId = text(criterion.groupId).trim();
    if (["alternative", "conditional", "grouped"].includes(groupType) && !groupId) {
      throw new TypeError(label + "[" + index + "].groupId is required for " + groupType + " criteria.");
    }
    const partId = text(criterion.partId).trim();
    if (partId && !partIds.has(partId)) {
      throw new TypeError(label + "[" + index + "].partId must reference an existing question part.");
    }
    return {
      id,
      text: criterionText,
      marks: optionalNonNegative(criterion.marks, label + "[" + index + "].marks"),
      partId,
      category: text(criterion.category).trim(),
      groupId,
      groupType,
      ruleText: text(criterion.ruleText).trim(),
      objectiveIds: stringList(criterion.objectiveIds)
    };
  });
  const ids = normalized.map((criterion) => criterion.id);
  if (new Set(ids).size !== ids.length) {
    throw new TypeError(label + " IDs must be unique.");
  }
  return normalized;
}

function normalizeParts(parts, label = "parts", options = {}) {
  const normalized = (Array.isArray(parts) ? parts : []).map((part, index) =>
    normalizePart(part, index, options)
  );
  const ids = normalized.map((part) => part.id);
  if (new Set(ids).size !== ids.length) {
    throw new TypeError(label + " IDs must be unique.");
  }
  return normalized;
}

function normalizeProvenance(provenance = {}) {
  return {
    questionSource: text(provenance.questionSource).trim(),
    questionSourceLabel: text(provenance.questionSourceLabel).trim(),
    questionSourceUrl: text(provenance.questionSourceUrl).trim(),
    markSchemeSource: text(provenance.markSchemeSource).trim(),
    markSchemeSourceLabel: text(provenance.markSchemeSourceLabel).trim(),
    markSchemeSourceUrl: text(provenance.markSchemeSourceUrl).trim()
  };
}

export function createExamQuestionContentSnapshot(question, version = question?.contentVersion ?? 1) {
  if (!question || typeof question !== "object" || Array.isArray(question)) {
    throw new TypeError("A question record is required to create a content snapshot.");
  }
  const parts = normalizeParts(question.parts, "historical part", { historical: true });
  const markSchemeCriteria = normalizeMarkSchemeCriteria(
    question.markSchemeCriteria, parts, "content snapshot markSchemeCriteria"
  );
  return {
    version: positiveVersion(version, "content snapshot version"),
    prompt: text(question.prompt),
    markScheme: text(question.markScheme),
    totalMarks: optionalNonNegative(question.totalMarks, "totalMarks"),
    parts,
    markSchemeCriteria,
    provenance: normalizeProvenance(question.provenance)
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
  const parts = normalizeParts(input.parts);
  const markSchemeCriteria = normalizeMarkSchemeCriteria(input.markSchemeCriteria, parts);
  const contentHistory = (Array.isArray(input.contentHistory) ? input.contentHistory : [])
    .map((snapshot, index) => {
      if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
        throw new TypeError("contentHistory[" + index + "] must be an object.");
      }
      const version = positiveVersion(snapshot.version, "contentHistory[" + index + "].version");
      if (version >= contentVersion) {
        throw new TypeError("Historical content versions must be older than the current version.");
      }
      const historicalPrompt = text(snapshot.prompt);
      if (!historicalPrompt.trim()) {
        throw new TypeError("Historical question versions require prompt content.");
      }
      const historicalParts = normalizeParts(
        snapshot.parts,
        "contentHistory[" + index + "].parts",
        { historical: true }
      );
      return {
        version,
        prompt: historicalPrompt,
        markScheme: text(snapshot.markScheme),
        totalMarks: optionalNonNegative(snapshot.totalMarks, "contentHistory[" + index + "].totalMarks"),
        parts: historicalParts,
        markSchemeCriteria: normalizeMarkSchemeCriteria(
          snapshot.markSchemeCriteria,
          historicalParts,
          "contentHistory[" + index + "].markSchemeCriteria"
        ),
        provenance: normalizeProvenance(snapshot.provenance)
      };
    });
  const historicalVersions = contentHistory.map((snapshot) => snapshot.version);
  if (new Set(historicalVersions).size !== historicalVersions.length) {
    throw new TypeError("Historical content versions must be unique.");
  }
  contentHistory.sort((left, right) => left.version - right.version);

  const status = text(input.status || "active");
  if (!["active", "archived"].includes(status)) {
    throw new TypeError("Exam-question status must be active or archived.");
  }
  const captureExposure = text(input.captureExposure || "unknown");
  if (!CAPTURE_EXPOSURES.has(captureExposure)) {
    throw new TypeError("captureExposure must be unseen, previously-seen or unknown.");
  }

  const context = input.context && typeof input.context === "object" && !Array.isArray(input.context)
    ? input.context
    : {};
  const provenance = input.provenance && typeof input.provenance === "object" && !Array.isArray(input.provenance)
    ? input.provenance
    : {};

  const record = {
    id,
    schemaVersion: EXAM_QUESTION_RECORD_SCHEMA_VERSION,
    contentVersion,
    contentHistory,
    prompt,
    markScheme: text(input.markScheme),
    totalMarks,
    parts,
    markSchemeCriteria,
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
    provenance: normalizeProvenance(provenance),
    tags: stringList(input.tags),
    captureExposure,
    status,
    createdAt,
    updatedAt
  };
  const serializedBytes = new TextEncoder().encode(JSON.stringify(record)).byteLength;
  if (serializedBytes > EXAM_QUESTION_MAX_SYNC_RECORD_BYTES) {
    throw new RangeError(
      "This question record is too large to sync safely (" +
      Math.ceil(serializedBytes / 1024) + " KiB). Keep it below " +
      Math.floor(EXAM_QUESTION_MAX_SYNC_RECORD_BYTES / 1024) +
      " KiB; store large source material externally until attachment storage is supported."
    );
  }
  return record;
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
    })),
    markSchemeCriteria: (Array.isArray(question?.markSchemeCriteria) ? question.markSchemeCriteria : [])
      .map((criterion) => ({
        id: text(criterion?.id),
        text: text(criterion?.text),
        marks: criterion?.marks == null ? null : Number(criterion.marks),
        partId: text(criterion?.partId),
        category: text(criterion?.category),
        groupId: text(criterion?.groupId),
        groupType: text(criterion?.groupType || "independent"),
        ruleText: text(criterion?.ruleText)
      }))
  });
}

export function getExamQuestionContentVersion(question, version) {
  const requested = Number(version);
  if (!Number.isSafeInteger(requested) || requested < 1) return null;
  const currentVersion = Number(question?.contentVersion || 1);
  if (requested === currentVersion) {
    return createExamQuestionContentSnapshot(question, currentVersion);
  }
  const snapshot = (Array.isArray(question?.contentHistory) ? question.contentHistory : [])
    .find((entry) => Number(entry?.version) === requested);
  return snapshot ? createExamQuestionContentSnapshot(snapshot, snapshot.version) : null;
}

export function examQuestionRecordsEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}
