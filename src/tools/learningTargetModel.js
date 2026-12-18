/**
 * Shared, source-neutral learning-target associations.
 *
 * This is deliberately a pure model: canonical Memory and exam records remain
 * in their existing stores, and their evidence keeps its native semantics.
 * The model connects those records to stable learning objectives without
 * copying prompts, answers, mark schemes or attempt histories.
 */

export const LEARNING_TARGET_SCHEMA_VERSION = 1;

export const LEARNING_TARGET_KINDS = Object.freeze([
  "concept",
  "fact",
  "principle",
  "method",
  "procedure",
  "skill",
  "capability"
]);

export const PRACTICE_ITEM_KINDS = Object.freeze([
  "memory-card",
  "memory-quote",
  "memory-analysis",
  "exam-question"
]);

export const LEARNING_TARGET_RELATIONSHIPS = Object.freeze([
  "practises",
  "assesses",
  "supports"
]);

export const LEARNING_EVIDENCE_DIMENSIONS = Object.freeze([
  "understanding",
  "retrieval",
  "application",
  "analysis-evaluation",
  "transfer",
  "retention",
  "fluency"
]);

const TARGET_KINDS = new Set(LEARNING_TARGET_KINDS);
const PRACTICE_KINDS = new Set(PRACTICE_ITEM_KINDS);
const RELATIONSHIPS = new Set(LEARNING_TARGET_RELATIONSHIPS);
const DIMENSIONS = new Set(LEARNING_EVIDENCE_DIMENSIONS);
const LINK_ORIGINS = new Set(["manual", "taxonomy", "import"]);

function requiredText(value, field) {
  const text = value == null ? "" : String(value).trim();
  if (!text) throw new TypeError(field + " is required.");
  return text;
}

function optionalText(value) {
  return value == null ? "" : String(value).trim();
}

function finiteNonNegative(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new TypeError(field + " must be a finite non-negative number.");
  }
  return number;
}

function positiveVersion(value, field) {
  const version = Number(value);
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new TypeError(field + " must be a positive safe integer.");
  }
  return version;
}

function stringList(value) {
  return [...new Set(
    (Array.isArray(value) ? value : [])
      .map((entry) => String(entry ?? "").trim())
      .filter(Boolean)
  )].sort((left, right) => left.localeCompare(right));
}

export function createLearningTargetRecord(input, { now = Date.now() } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("A learning-target record is required.");
  }

  const id = requiredText(input.id, "Learning target id");
  const subjectId = requiredText(input.subjectId, "Learning target subjectId");
  const kind = requiredText(input.kind, "Learning target kind");
  if (!TARGET_KINDS.has(kind)) {
    throw new TypeError("Unsupported learning-target kind: " + kind + ".");
  }

  const title = requiredText(input.title, "Learning target title");
  const status = optionalText(input.status || "active");
  if (!["active", "archived"].includes(status)) {
    throw new TypeError("Learning-target status must be active or archived.");
  }
  const importance = input.importance == null || input.importance === ""
    ? null
    : optionalText(input.importance);
  if (importance !== null && !["low", "normal", "high"].includes(importance)) {
    throw new TypeError("Learning-target importance must be low, normal, high or unset.");
  }

  const timestamp = finiteNonNegative(now, "now");
  return {
    id,
    schemaVersion: LEARNING_TARGET_SCHEMA_VERSION,
    subjectId,
    kind,
    title,
    description: optionalText(input.description),
    importance,
    tags: stringList(input.tags),
    status,
    createdAt: finiteNonNegative(input.createdAt ?? timestamp, "createdAt"),
    updatedAt: finiteNonNegative(input.updatedAt ?? timestamp, "updatedAt")
  };
}

/**
 * Practice references identify canonical records, not copies. Only exam
 * questions may carry part IDs or content versions.
 */
export function createPracticeItemRef(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("A practice-item reference is required.");
  }

  const kind = requiredText(input.kind, "Practice-item kind");
  if (!PRACTICE_KINDS.has(kind)) {
    throw new TypeError("Unsupported practice-item kind: " + kind + ".");
  }

  const id = requiredText(input.id, "Practice-item id");
  const partId = optionalText(input.partId);
  const hasVersion = input.contentVersion !== undefined && input.contentVersion !== null;

  if (kind !== "exam-question" && partId) {
    throw new TypeError("Only an exam-question reference may identify a question part.");
  }
  if (kind !== "exam-question" && hasVersion) {
    throw new TypeError("Only an exam-question reference may carry a content version.");
  }

  const reference = { kind, id };
  if (partId) reference.partId = partId;
  if (hasVersion) reference.contentVersion = positiveVersion(input.contentVersion, "contentVersion");
  return reference;
}

export function practiceItemRefKey(input) {
  const reference = createPracticeItemRef(input);
  return [
    reference.kind,
    reference.id,
    reference.partId || "",
    reference.contentVersion == null ? "" : String(reference.contentVersion)
  ].map(encodeURIComponent).join("|");
}

export function learningTargetLinkId({ targetId, practiceItem, relationship, dimension = null }) {
  const target = requiredText(targetId, "Link targetId");
  const itemKey = practiceItemRefKey(practiceItem);
  const role = requiredText(relationship, "Link relationship");
  if (!RELATIONSHIPS.has(role)) {
    throw new TypeError("Unsupported learning-target relationship: " + role + ".");
  }
  const evidenceDimension = dimension == null || dimension === ""
    ? ""
    : requiredText(dimension, "Link dimension");
  if (evidenceDimension && !DIMENSIONS.has(evidenceDimension)) {
    throw new TypeError("Unsupported learning evidence dimension: " + evidenceDimension + ".");
  }
  return ["target-link-v1", target, itemKey, role, evidenceDimension]
    .map(encodeURIComponent).join("|");
}

export function createPracticeTargetLink(input, { now = Date.now() } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("A practice-to-target link is required.");
  }

  const targetId = requiredText(input.targetId, "Link targetId");
  const practiceItem = createPracticeItemRef(input.practiceItem);
  const relationship = requiredText(input.relationship, "Link relationship");
  if (!RELATIONSHIPS.has(relationship)) {
    throw new TypeError("Unsupported learning-target relationship: " + relationship + ".");
  }

  const dimension = input.dimension == null || input.dimension === ""
    ? null
    : requiredText(input.dimension, "Link dimension");
  if (dimension !== null && !DIMENSIONS.has(dimension)) {
    throw new TypeError("Unsupported learning evidence dimension: " + dimension + ".");
  }

  const provenanceInput = input.provenance && typeof input.provenance === "object" &&
    !Array.isArray(input.provenance) ? input.provenance : {};
  const provenanceKind = optionalText(provenanceInput.kind || "manual");
  if (!LINK_ORIGINS.has(provenanceKind)) {
    throw new TypeError("Link provenance kind must be manual, taxonomy or import.");
  }

  const timestamp = finiteNonNegative(now, "now");
  return {
    id: learningTargetLinkId({ targetId, practiceItem, relationship, dimension }),
    schemaVersion: LEARNING_TARGET_SCHEMA_VERSION,
    targetId,
    practiceItem,
    relationship,
    dimension,
    provenance: {
      kind: provenanceKind,
      referenceId: optionalText(provenanceInput.referenceId)
    },
    createdAt: finiteNonNegative(input.createdAt ?? timestamp, "createdAt")
  };
}

/** Translate an existing Memory evidence event without changing its meaning. */
export function memoryEvidencePracticeItemRef(evidence) {
  const target = evidence?.target || {};
  const kindMap = {
    card: "memory-card",
    quote: "memory-quote",
    analysis: "memory-analysis"
  };
  const kind = kindMap[String(target.kind || "")];
  if (!kind) throw new TypeError("Unsupported Memory evidence target kind.");
  return createPracticeItemRef({ kind, id: target.id });
}

/** Translate an existing exam attempt event, optionally to a specific part. */
export function examEvidencePracticeItemRef(evidence, partId = null) {
  const target = evidence?.target || {};
  if (target.kind !== "exam-question") {
    throw new TypeError("Exam evidence must reference an exam-question target.");
  }
  return createPracticeItemRef({
    kind: "exam-question",
    id: target.id,
    partId,
    contentVersion: evidence.questionVersion
  });
}

/**
 * Return explicit topic/skill mapping candidates from a canonical exam
 * question. These are review prompts, not confirmed target records or links.
 * In particular, a topic ID is not assumed to describe one single concept.
 */
export function buildExamQuestionTargetMappingCandidates(question) {
  if (!question || typeof question !== "object" || Array.isArray(question)) {
    throw new TypeError("An exam-question record is required.");
  }
  const questionId = requiredText(question.id, "Exam question id");
  const contentVersion = positiveVersion(question.contentVersion ?? 1, "contentVersion");
  const context = question.context && typeof question.context === "object" &&
    !Array.isArray(question.context) ? question.context : {};
  const subjectId = optionalText(context.subjectId);
  const specificationRefs = stringList(context.specificationRefs);
  const candidates = [];

  const add = ({ practiceItem, referenceKind, referenceId, sourceLocation }) => {
    const externalId = optionalText(referenceId);
    if (!externalId) return;
    const item = createPracticeItemRef(practiceItem);
    const key = [
      "learning-target-mapping-candidate-v1",
      practiceItemRefKey(item),
      referenceKind,
      externalId,
      sourceLocation
    ].map(encodeURIComponent).join("|");
    candidates.push({
      id: key,
      status: "unconfirmed",
      confirmationRequired: true,
      targetId: null,
      practiceItem: item,
      externalReference: {
        kind: referenceKind,
        id: externalId,
        subjectId,
        specificationRefs
      },
      suggestedTargetKind: referenceKind === "skill" ? "skill" : null,
      evidenceBasis: "explicit-exam-question-taxonomy-reference",
      sourceLocation
    });
  };

  const questionRef = {
    kind: "exam-question",
    id: questionId,
    contentVersion
  };
  for (const topicId of stringList(context.topicIds)) {
    add({
      practiceItem: questionRef,
      referenceKind: "topic",
      referenceId: topicId,
      sourceLocation: "question"
    });
  }
  for (const skillId of stringList(context.skillIds)) {
    add({
      practiceItem: questionRef,
      referenceKind: "skill",
      referenceId: skillId,
      sourceLocation: "question"
    });
  }

  for (const part of Array.isArray(question.parts) ? question.parts : []) {
    const partId = optionalText(part?.id ?? part?.partId);
    if (!partId) continue;
    const partRef = { ...questionRef, partId };
    for (const topicId of stringList(part.topicIds)) {
      add({
        practiceItem: partRef,
        referenceKind: "topic",
        referenceId: topicId,
        sourceLocation: "part:" + partId
      });
    }
    for (const skillId of stringList(part.skillIds)) {
      add({
        practiceItem: partRef,
        referenceKind: "skill",
        referenceId: skillId,
        sourceLocation: "part:" + partId
      });
    }
  }

  return candidates.sort((left, right) => left.id.localeCompare(right.id));
}

/** Translate an existing Memory record into its canonical practice reference. */
export function memoryRecordPracticeItemRef(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new TypeError("A Memory record is required.");
  }
  const rawKind = String(record.type || (
    record.front !== undefined || record.back !== undefined ? "card" : ""
  ));
  const kindMap = {
    card: "memory-card",
    quote: "memory-quote",
    analysis: "memory-analysis"
  };
  const kind = kindMap[rawKind];
  if (!kind) throw new TypeError("Unsupported Memory practice record kind: " + rawKind + ".");
  return createPracticeItemRef({ kind, id: record.id });
}

/**
 * Expose Memory metadata as manual-mapping context. Tags, deck paths, subject
 * labels and graph references are clues only; they never create target links.
 */
export function buildMemoryPracticeMappingContext(record) {
  const practiceItem = memoryRecordPracticeItemRef(record);
  const deckPath = Array.isArray(record.deckPath)
    ? record.deckPath.map((part) => optionalText(part)).filter(Boolean)
    : [];
  const relatedQuoteIds = [];
  if (record.type === "card" && record.links?.quoteId) {
    relatedQuoteIds.push(optionalText(record.links.quoteId));
  }
  for (const ref of Array.isArray(record.quoteRefs) ? record.quoteRefs : []) {
    if (ref?.quoteId) relatedQuoteIds.push(optionalText(ref.quoteId));
  }
  const uniqueRelatedQuoteIds = [...new Set(relatedQuoteIds.filter(Boolean))].sort();

  return {
    id: ["memory-mapping-context-v1", practiceItemRefKey(practiceItem)]
      .map(encodeURIComponent).join("|"),
    status: "unmapped",
    confirmationRequired: true,
    targetId: null,
    practiceItem,
    metadataClues: {
      subjectId: optionalText(record.subjectId),
      subjectLabel: optionalText(record.subject || record.deck),
      deckId: optionalText(record.deckId),
      deckPath,
      tags: stringList(record.tags),
      sourceRecordId: optionalText(record.link?.sourceId),
      relatedQuoteIds: uniqueRelatedQuoteIds
    },
    evidenceBasis: "memory-metadata-only"
  };
}

/**
 * Build deterministic lookup indexes. Dangling target links and duplicate
 * identities fail loudly; callers must not silently manufacture missing data.
 */
export function indexLearningTargets(targetRecords = [], linkRecords = []) {
  if (!Array.isArray(targetRecords) || !Array.isArray(linkRecords)) {
    throw new TypeError("Learning targets and links must be arrays.");
  }

  const targetsById = new Map();
  for (const source of targetRecords) {
    const target = createLearningTargetRecord(source, {
      now: source?.createdAt ?? 0
    });
    if (targetsById.has(target.id)) {
      throw new TypeError("Duplicate learning-target id: " + target.id + ".");
    }
    targetsById.set(target.id, target);
  }

  const linksById = new Map();
  const linksByTargetId = new Map();
  const linksByPracticeItemKey = new Map();

  for (const source of linkRecords) {
    const link = createPracticeTargetLink(source, {
      now: source?.createdAt ?? 0
    });
    if (!targetsById.has(link.targetId)) {
      throw new TypeError("Practice link references missing learning target: " + link.targetId + ".");
    }
    if (linksById.has(link.id)) {
      throw new TypeError("Duplicate practice-to-target link: " + link.id + ".");
    }
    linksById.set(link.id, link);

    if (!linksByTargetId.has(link.targetId)) linksByTargetId.set(link.targetId, []);
    linksByTargetId.get(link.targetId).push(link);

    const key = practiceItemRefKey(link.practiceItem);
    if (!linksByPracticeItemKey.has(key)) linksByPracticeItemKey.set(key, []);
    linksByPracticeItemKey.get(key).push(link);
  }

  const sortLinks = (items) => items.sort((left, right) => left.id.localeCompare(right.id));
  for (const items of linksByTargetId.values()) sortLinks(items);
  for (const items of linksByPracticeItemKey.values()) sortLinks(items);

  return { targetsById, linksById, linksByTargetId, linksByPracticeItemKey };
}

export function getLinksForTarget(graph, targetId) {
  return (graph?.linksByTargetId?.get(String(targetId || "")) || []).slice();
}

function matchingPracticeItemKeys(practiceItem) {
  const reference = createPracticeItemRef(practiceItem);
  const candidates = [reference];
  const add = (candidate) => {
    const key = practiceItemRefKey(candidate);
    if (!candidates.some((existing) => practiceItemRefKey(existing) === key)) {
      candidates.push(candidate);
    }
  };

  if (reference.kind === "exam-question") {
    if (reference.contentVersion != null) {
      const versionIndependent = { ...reference };
      delete versionIndependent.contentVersion;
      add(versionIndependent);
    }
    if (reference.partId) {
      const questionLevel = { ...reference };
      delete questionLevel.partId;
      add({ ...questionLevel });
      if (questionLevel.contentVersion != null) {
        delete questionLevel.contentVersion;
        add(questionLevel);
      }
    }
  }
  return candidates.map(practiceItemRefKey);
}

/**
 * Match exact associations plus safe fallbacks:
 * - a version-independent question link applies to its later content versions;
 * - a whole-question link also applies when a particular part is practised.
 * Part-specific and version-specific links never leak to sibling parts or
 * different content versions.
 */
export function getLinksForPracticeItem(graph, practiceItem) {
  const links = new Map();
  for (const key of matchingPracticeItemKeys(practiceItem)) {
    for (const link of graph?.linksByPracticeItemKey?.get(key) || []) {
      links.set(link.id, link);
    }
  }
  return [...links.values()].sort((left, right) => left.id.localeCompare(right.id));
}

/** Return all question-level and part-level associations for one question. */
export function getLinksForExamQuestion(graph, { id, contentVersion } = {}) {
  const questionId = requiredText(id, "Exam question id");
  const version = contentVersion == null ? null : positiveVersion(contentVersion, "contentVersion");
  const links = [...(graph?.linksById?.values?.() || [])].filter((link) => {
    const reference = link.practiceItem;
    if (reference.kind !== "exam-question" || reference.id !== questionId) return false;
    return version == null || reference.contentVersion == null || reference.contentVersion === version;
  });
  return links.sort((left, right) => left.id.localeCompare(right.id));
}

export function getTargetsForPracticeItem(graph, practiceItem) {
  return getLinksForPracticeItem(graph, practiceItem)
    .map((link) => graph.targetsById.get(link.targetId))
    .filter(Boolean);
}

export function learningTargetRecordsEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}
