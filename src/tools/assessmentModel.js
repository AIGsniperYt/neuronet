/**
 * Canonical, date-only assessment records.
 *
 * Assessments are distinct from Todo deadlines, availability events and study
 * sessions. Their Topic associations are explicit; subject membership alone
 * never implies that a Topic is assessed. Legacy target IDs remain readable.
 */

export const ASSESSMENT_RECORD_SCHEMA_VERSION = 1;
export const ASSESSMENT_STATUSES = Object.freeze(["active", "completed", "cancelled"]);
export const ASSESSMENT_SOURCE_TYPES = Object.freeze(["learner-confirmed", "official"]);

function requiredText(value, label, maximum = 200) {
  const text = String(value ?? "").trim();
  if (!text) throw new TypeError(label + " is required.");
  if (text.length > maximum) throw new TypeError(label + " must be " + maximum + " characters or fewer.");
  return text;
}

function finiteTimestamp(value, label) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new TypeError(label + " must be a finite non-negative timestamp.");
  }
  return number;
}

export function parseAssessmentDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day) return null;
  return value;
}

function normalizeTargetIds(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new TypeError("Assessment targetIds must be an array.");
  return [...new Set(value.map((id) => requiredText(id, "Assessment target ID", 256)))].sort();
}

function normalizeTopicIds(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new TypeError("Assessment topicIds must be an array.");
  return [...new Set(value.map((id) => requiredText(id, "Assessment topic ID", 256)))].sort();
}

function normalizeProvenance(input, id, now) {
  const value = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const sourceType = String(value.sourceType || "learner-confirmed").trim();
  if (!ASSESSMENT_SOURCE_TYPES.includes(sourceType)) {
    throw new TypeError("Assessment provenance sourceType must be learner-confirmed or official.");
  }
  if (value.confirmed !== true) {
    throw new TypeError("An assessment date must be explicitly confirmed.");
  }
  const sourceId = requiredText(value.sourceId || (
    sourceType === "learner-confirmed" ? "learner-confirmed:" + id : ""
  ), "Assessment provenance sourceId", 512);
  const provenance = {
    sourceType,
    sourceId,
    confirmed: true,
    confirmedAt: finiteTimestamp(value.confirmedAt ?? now, "Assessment confirmedAt")
  };
  if (sourceType === "official") {
    const sourceUrl = requiredText(value.sourceUrl, "Official assessment sourceUrl", 2048);
    let parsed;
    try { parsed = new URL(sourceUrl); }
    catch { throw new TypeError("Official assessment sourceUrl must be a valid HTTPS URL."); }
    if (parsed.protocol !== "https:") {
      throw new TypeError("Official assessment sourceUrl must use HTTPS.");
    }
    provenance.sourceUrl = parsed.href;
    provenance.verifiedAt = finiteTimestamp(value.verifiedAt, "Official assessment verifiedAt");
  }
  return provenance;
}

/**
 * Normalize one account-owned assessment record. This validates declared
 * provenance shape; an official producer remains responsible for verifying the
 * referenced source before setting sourceType="official".
 */
export function createAssessmentRecord(input = {}, { now = Date.now() } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("An assessment record is required.");
  }
  const timestamp = finiteTimestamp(now, "now");
  const id = requiredText(input.id, "Assessment id", 256);
  const subjectId = requiredText(input.subjectId, "Assessment subjectId", 256);
  const title = requiredText(input.title, "Assessment title", 160);
  const assessmentDate = parseAssessmentDate(input.assessmentDate);
  if (!assessmentDate) {
    throw new TypeError("Assessment assessmentDate must be a valid date-only YYYY-MM-DD value.");
  }
  const status = String(input.status || "active").trim();
  if (!ASSESSMENT_STATUSES.includes(status)) {
    throw new TypeError("Assessment status must be active, completed or cancelled.");
  }
  const notes = input.notes == null ? "" : String(input.notes);
  if (notes.length > 4000) throw new TypeError("Assessment notes must be 4000 characters or fewer.");
  const createdAt = finiteTimestamp(input.createdAt ?? timestamp, "Assessment createdAt");
  const updatedAt = finiteTimestamp(input.updatedAt ?? timestamp, "Assessment updatedAt");
  if (updatedAt < createdAt) {
    throw new TypeError("Assessment updatedAt cannot be earlier than createdAt.");
  }
  return {
    id,
    schemaVersion: ASSESSMENT_RECORD_SCHEMA_VERSION,
    subjectId,
    title,
    assessmentDate,
    status,
    topicIds: normalizeTopicIds(input.topicIds),
    // Retain legacy associations for imported records; new UI uses Topic IDs.
    targetIds: normalizeTargetIds(input.targetIds),
    notes,
    provenance: normalizeProvenance(input.provenance, id, timestamp),
    createdAt,
    updatedAt
  };
}

export function assessmentDateEvidence(record) {
  const provenance = record?.provenance || {};
  return {
    confirmed: provenance.confirmed === true,
    sourceType: String(provenance.sourceType || ""),
    sourceId: String(provenance.sourceId || "")
  };
}

export function isActiveAssessmentForTarget(record, { subjectId, targetId } = {}) {
  return record?.status === "active" &&
    String(record?.subjectId || "") === String(subjectId || "") &&
    Array.isArray(record?.targetIds) &&
    record.targetIds.includes(String(targetId || ""));
}
