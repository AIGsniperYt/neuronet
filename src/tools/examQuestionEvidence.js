import { EXAM_QUESTION_MAX_SYNC_RECORD_BYTES } from "./examQuestionModel.js";

// Domain-specific evidence for exam-question attempts.
// Exam marks, marking provenance and multi-part outcomes are not Memory grades.

export const EXAM_QUESTION_EVIDENCE_VERSION = 1;
export const EXAM_QUESTION_EVIDENCE_MODEL = "exam-question-attempt-v1";
export const EXAM_QUESTION_MARKING_REVISION_MODEL = "exam-question-marking-revision-v1";

const ATTEMPT_MODES = new Set([
  "cold-first-attempt",
  "topic-practice",
  "paper-practice",
  "spaced-revisit"
]);
const EXPOSURE_STATES = new Set(["unseen", "previously-seen", "unknown"]);
const MARKING_STATES = new Set(["unmarked", "self-marked", "externally-confirmed"]);
const MARKING_SOURCES = new Set(["learner", "official-mark-scheme", "other", "unknown"]);

function finiteNonNegative(value, field) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new TypeError(field + " must be a finite non-negative number.");
  return n;
}

function optionalDuration(value, field) {
  return value == null ? null : finiteNonNegative(value, field);
}

function optionalScore(value, field) {
  if (value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 1) {
    throw new TypeError(field + " must be between 0 and 1.");
  }
  return n;
}

function boundedText(value, field, maxLength) {
  const text = value == null ? "" : String(value);
  if (text.length > maxLength) {
    throw new RangeError(field + " cannot exceed " + maxLength + " characters.");
  }
  return text;
}

function normalizeMarks(awarded, available, field = "marks") {
  if (awarded == null && available == null) return { awarded: null, available: null };
  if (available == null) throw new TypeError(field + ".available is required when marks are supplied.");
  const max = finiteNonNegative(available, field + ".available");
  const score = awarded == null ? null : finiteNonNegative(awarded, field + ".awarded");
  if (score !== null && score > max) throw new RangeError(field + ".awarded cannot exceed available marks.");
  return { awarded: score, available: max };
}

const CRITERION_OUTCOME_STATES = new Set([
  "achieved", "missed", "partial", "uncertain", "not-applicable"
]);
export const LOST_MARK_REASON_CODES = Object.freeze({
  K: "Knowledge gap",
  C: "Misunderstood concept",
  M: "Calculation, units or conversions",
  A: "Could not apply knowledge",
  P: "Practical / data interpretation",
  Q: "Misread the question",
  T: "Imprecise terminology"
});
const LOST_MARK_REASON_CODE_SET = new Set(Object.keys(LOST_MARK_REASON_CODES));
function normalizeLostMarkReasonCodes(value, field) {
  if (!Array.isArray(value)) return [];
  const codes = value.map(String).map((code) => code.trim()).filter(Boolean);
  const invalid = codes.find((code) => !LOST_MARK_REASON_CODE_SET.has(code));
  if (invalid) throw new TypeError(field + " contains unsupported reason code: " + invalid);
  return [...new Set(codes)];
}

function normalizeCriterionOutcome(outcome, index) {
  if (!outcome || typeof outcome !== "object" || Array.isArray(outcome)) {
    throw new TypeError("criterionOutcomes[" + index + "] must be an object.");
  }
  const criterionId = String(outcome.criterionId || "").trim();
  if (!criterionId) throw new TypeError("criterionOutcomes[" + index + "].criterionId is required.");
  const status = String(outcome.status || "");
  if (!CRITERION_OUTCOME_STATES.has(status)) {
    throw new TypeError("criterionOutcomes[" + index + "].status is unsupported.");
  }
  const marks = normalizeMarks(
    outcome.awardedMarks,
    outcome.availableMarks,
    "criterionOutcomes[" + index + "].marks"
  );
  if (status === "partial" && (marks.awarded === null || marks.available === null || marks.available <= 0)) {
    throw new TypeError("Partial criterion outcomes require awarded and available marks.");
  }
  if (status === "not-applicable" && (marks.awarded !== null || marks.available !== null)) {
    throw new TypeError("Not-applicable criterion outcomes cannot carry marks.");
  }
  return {
    criterionId,
    status,
    awardedMarks: marks.awarded,
    availableMarks: marks.available,
    objectiveIds: Array.isArray(outcome.objectiveIds)
      ? [...new Set(outcome.objectiveIds.map(String).map((id) => id.trim()).filter(Boolean))]
      : [],
    reason: boundedText(outcome.reason, "criterionOutcomes[" + index + "].reason", 1000)
  };
}

function normalizePart(part, index) {
  if (!part || typeof part !== "object" || Array.isArray(part)) {
    throw new TypeError("parts[" + index + "] must be an object.");
  }
  const partId = String(part.partId || "").trim();
  if (!partId) throw new TypeError("parts[" + index + "].partId is required.");
  const marks = normalizeMarks(part.awardedMarks, part.availableMarks, "parts[" + index + "].marks");
  return {
    partId,
    awardedMarks: marks.awarded,
    availableMarks: marks.available,
    objectiveIds: Array.isArray(part.objectiveIds)
      ? [...new Set(part.objectiveIds.map(String).map((id) => id.trim()).filter(Boolean))]
      : [],
    skillIds: Array.isArray(part.skillIds) ? [...new Set(part.skillIds.map(String).map(s => s.trim()).filter(Boolean))] : [],
    topicIds: Array.isArray(part.topicIds) ? [...new Set(part.topicIds.map(String).map(s => s.trim()).filter(Boolean))] : [],
    // Legacy free-text reason values remain readable; new structured codes and
    // optional explanatory notes are stored separately.
    lostMarkReasons: Array.isArray(part.lostMarkReasons)
      ? [...new Set(part.lostMarkReasons.map(String).map(s => s.trim()).filter(Boolean))]
      : [],
    lostMarkReasonCodes: normalizeLostMarkReasonCodes(part.lostMarkReasonCodes, "parts[" + index + "].lostMarkReasonCodes"),
    lostMarkReasonNote: boundedText(part.lostMarkReasonNote, "parts[" + index + "].lostMarkReasonNote", 1000)
  };
}

/**
 * Create an attempt record for one exam question.
 * Question prompt/mark-scheme content remains in the question record; the
 * learner's own response and review notes remain on this attempt event.
 */
export function createExamQuestionMarkingRevisionEvidence({
  revisionId,
  occurredAt = Date.now(),
  questionId,
  correctsAttemptId,
  questionVersion = 1,
  revisionNumber,
  supersedesRevisionId = null,
  awardedMarks,
  availableMarks,
  markingStatus = "self-marked",
  markingSource = "learner",
  correctionReason = ""
} = {}) {
  const id = String(revisionId || "").trim();
  const question = String(questionId || "").trim();
  const attemptId = String(correctsAttemptId || "").trim();
  const contentVersion = Number(questionVersion);
  const sequence = Number(revisionNumber);
  if (!id || !question || !attemptId) {
    throw new TypeError("revisionId, questionId and correctsAttemptId are required.");
  }
  if (!Number.isSafeInteger(contentVersion) || contentVersion < 1) {
    throw new TypeError("questionVersion must be a positive safe integer.");
  }
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new TypeError("revisionNumber must be a positive safe integer.");
  }
  if (!MARKING_STATES.has(markingStatus) || markingStatus === "unmarked") {
    throw new TypeError("A marking revision requires a marked markingStatus.");
  }
  if (!MARKING_SOURCES.has(markingSource) || markingSource === "unknown") {
    throw new TypeError("A marking revision requires a known markingSource.");
  }
  const marks = normalizeMarks(awardedMarks, availableMarks, "markingRevision.marks");
  if (marks.awarded === null || marks.available === null || marks.available <= 0) {
    throw new TypeError("A marking revision requires awarded and positive available marks.");
  }
  const reason = boundedText(correctionReason, "correctionReason", 2000).trim();
  if (!reason) throw new TypeError("A marking revision requires a correction reason.");
  const supersedes = supersedesRevisionId == null ? null : String(supersedesRevisionId).trim() || null;
  return {
    id,
    schemaVersion: EXAM_QUESTION_EVIDENCE_VERSION,
    modelVersion: EXAM_QUESTION_MARKING_REVISION_MODEL,
    occurredAt: finiteNonNegative(occurredAt, "occurredAt"),
    target: { kind: "exam-question", id: question },
    questionVersion: contentVersion,
    correctsAttemptId: attemptId,
    revisionNumber: sequence,
    supersedesRevisionId: supersedes,
    outcome: {
      awardedMarks: marks.awarded,
      availableMarks: marks.available,
      scoreRatio: marks.awarded / marks.available,
      markingStatus,
      markingSource
    },
    correctionReason: reason
  };
}

export function createExamQuestionAttemptEvidence({
  attemptId,
  occurredAt = Date.now(),
  sessionId,
  questionId,
  actionId = null,
  completedActionIds = [],
  questionVersion = 1,
  mode = "topic-practice",
  exposure = "unknown",
  answeringTimeMs = null,
  markingDwellMs = null,
  plannedDurationMs = null,
  confidence = null,
  awardedMarks = null,
  availableMarks = null,
  parts = [],
  criterionOutcomes = [],
  markingStatus = "unmarked",
  markingSource = "unknown",
  responseText = "",
  reviewNotes = "",
  context = {},
  provenance = {}
} = {}) {
  const id = String(attemptId || "").trim();
  const session = String(sessionId || "").trim();
  const question = String(questionId || "").trim();
  if (!id || !session || !question) {
    throw new TypeError("attemptId, sessionId and questionId are required.");
  }
  const contentVersion = Number(questionVersion);
  if (!Number.isSafeInteger(contentVersion) || contentVersion < 1) {
    throw new TypeError("questionVersion must be a positive safe integer.");
  }
  if (!ATTEMPT_MODES.has(mode)) throw new TypeError("Unsupported exam-question attempt mode.");
  if (!EXPOSURE_STATES.has(exposure)) throw new TypeError("Unsupported learner exposure state.");
  if (mode === "cold-first-attempt" && exposure !== "unseen") {
    throw new TypeError("A cold first attempt requires exposure='unseen'.");
  }
  if (!MARKING_STATES.has(markingStatus)) throw new TypeError("Unsupported markingStatus.");
  if (!MARKING_SOURCES.has(markingSource)) throw new TypeError("Unsupported markingSource.");

  const marks = normalizeMarks(awardedMarks, availableMarks);
  if (marks.awarded !== null && markingStatus === "unmarked") {
    throw new TypeError("Marked outcomes require a non-unmarked markingStatus.");
  }
  if (marks.awarded === null && markingStatus !== "unmarked") {
    throw new TypeError("A marked attempt requires awardedMarks and availableMarks.");
  }

  const normalizedParts = (Array.isArray(parts) ? parts : []).map(normalizePart);
  const normalizedCriterionOutcomes = (Array.isArray(criterionOutcomes) ? criterionOutcomes : [])
    .map(normalizeCriterionOutcome);
  const criterionIds = normalizedCriterionOutcomes.map((outcome) => outcome.criterionId);
  if (new Set(criterionIds).size !== criterionIds.length) {
    throw new TypeError("Criterion outcome IDs must be unique.");
  }
  const partIds = normalizedParts.map(part => part.partId);
  if (new Set(partIds).size !== partIds.length) throw new TypeError("Question part IDs must be unique.");

  const evidence = {
    id,
    schemaVersion: EXAM_QUESTION_EVIDENCE_VERSION,
    modelVersion: EXAM_QUESTION_EVIDENCE_MODEL,
    occurredAt: finiteNonNegative(occurredAt, "occurredAt"),
    sessionId: session,
    target: { kind: "exam-question", id: question },
    actionId: actionId == null ? null : String(actionId).trim() || null,
    completedActionIds: Array.isArray(completedActionIds)
      ? [...new Set(completedActionIds.map(String).map((value) => value.trim()).filter(Boolean))].sort()
      : [],
    questionVersion: contentVersion,
    attempt: { mode, exposure },
    timing: {
      // Active answer time only. Marking/review dwell is a separate observation.
      answeringTimeMs: optionalDuration(answeringTimeMs, "answeringTimeMs"),
      markingDwellMs: optionalDuration(markingDwellMs, "markingDwellMs"),
      // Target allocation is a planning signal, not measured answer duration.
      plannedDurationMs: optionalDuration(plannedDurationMs, "plannedDurationMs")
    },
    outcome: {
      awardedMarks: marks.awarded,
      availableMarks: marks.available,
      scoreRatio: marks.awarded === null || marks.available === 0
        ? null
        : marks.awarded / marks.available,
      confidence: optionalScore(confidence, "confidence"),
      markingStatus,
      markingSource
    },
    parts: normalizedParts,
    criterionOutcomes: normalizedCriterionOutcomes,
    responseText: boundedText(responseText, "responseText", 16000),
    reviewNotes: boundedText(reviewNotes, "reviewNotes", 4000),
    context: {
      subjectId: String(context.subjectId || ""),
      qualification: String(context.qualification || ""),
      examBoard: String(context.examBoard || ""),
      specificationRefs: Array.isArray(context.specificationRefs)
        ? [...new Set(context.specificationRefs.map(String).map(s => s.trim()).filter(Boolean))]
        : [],
      topicIds: Array.isArray(context.topicIds)
        ? [...new Set(context.topicIds.map(String).map(s => s.trim()).filter(Boolean))]
        : [],
      skillIds: Array.isArray(context.skillIds)
        ? [...new Set(context.skillIds.map(String).map(s => s.trim()).filter(Boolean))]
        : [],
      paperId: String(context.paperId || ""),
      paperAttemptId: String(context.paperAttemptId || ""),
      questionNumber: String(context.questionNumber || "")
    },
    provenance: {
      questionSource: String(provenance.questionSource || ""),
      questionSourceUrl: String(provenance.questionSourceUrl || ""),
      markSchemeSource: String(provenance.markSchemeSource || ""),
      markSchemeSourceUrl: String(provenance.markSchemeSourceUrl || "")
    }
  };
  const serializedBytes = new TextEncoder().encode(JSON.stringify(evidence)).byteLength;
  if (serializedBytes > EXAM_QUESTION_MAX_SYNC_RECORD_BYTES) {
    throw new RangeError(
      "This attempt record is too large to sync safely (" +
      Math.ceil(serializedBytes / 1024) + " KiB). Keep it below " +
      Math.floor(EXAM_QUESTION_MAX_SYNC_RECORD_BYTES / 1024) + " KiB."
    );
  }
  return evidence;
}

export function examQuestionEvidenceEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}
