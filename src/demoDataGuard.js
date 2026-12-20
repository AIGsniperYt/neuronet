import { normalizeTaskImportance, normalizeEssentialOverride } from "./tools/tasksModel.js";

const EXACT_COLLECTIONS = Object.freeze([
  "nodes",
  "quotes",
  "cues",
  "heaps",
  "decks",
  "subjects",
  "commitments",
  "journals",
  "learnerProfiles",
  "learningEvidence",
  "topics",
  "topicRevisionEvents",
  "examQuestions",
  "examQuestionAttempts",
  "examQuestionMarkingRevisions",
  "learningSessions",
  "schedulerPlanRevisions",
  "assessments",
  "errorLogEntries"
]);

// Reviewing a demo card legitimately changes its scheduling state. Preserve
// the old convenience path for those SRS-only changes, but compare the actual
// card content and links so an edited/deleted/added card is treated as user data.
const SRS_META_FIELDS = new Set([
  "S",
  "D",
  "U",
  "interval",
  "nextReview",
  "lastReview",
  "reviewCount",
  "expectedTime",
  "avgTime",
  "timeVariance",
  "consistency",
  "confidence",
  "lastGrade",
  "ease",
  "repetitions"
]);

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.keys(value).sort().map((key) => [key, stableValue(value[key])])
  );
}

function stableRecordSet(records, project = (record) => record) {
  return (Array.isArray(records) ? records : [])
    .map((record) => JSON.stringify(stableValue(project(record))))
    .sort();
}

function sameRecordSet(actual, expected, project) {
  const left = stableRecordSet(actual, project);
  const right = stableRecordSet(expected, project);
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function cardContent(record) {
  const { updatedAt, ...content } = record || {};
  const meta = content.meta && typeof content.meta === "object" && !Array.isArray(content.meta)
    ? { ...content.meta }
    : content.meta;
  if (meta && typeof meta === "object" && !Array.isArray(meta)) {
    for (const key of SRS_META_FIELDS) delete meta[key];
    // These fields were moved out of metadata when Cards became first-class.
    delete meta.tags;
    delete meta.hierarchyPath;
    delete meta.deckOrder;
    content.meta = meta;
  }
  // The current Card writer always supplies an empty Topic list when older
  // demo records omit the optional field.
  content.topicIds = [...new Set(
    (Array.isArray(content.topicIds) ? content.topicIds : [])
      .map((id) => String(id || "").trim())
      .filter(Boolean)
  )];
  return content;
}

function taskContent(record) {
  const { updatedAt, ...content } = record || {};
  // Match the canonical Task writer's defaults without treating those
  // automatically added fields as learner edits.
  content.importance = normalizeTaskImportance(content.importance) ?? 3;
  content.essentialOverride = normalizeEssentialOverride(content.essentialOverride);
  content.schedulerSuggestionEvents = Array.isArray(content.schedulerSuggestionEvents)
    ? content.schedulerSuggestionEvents
    : [];
  return content;
}

/**
 * Return true only when the workspace still matches the shipped demo dataset.
 * Compare user-authored content while accounting for fields that the current
 * storage writers add or refresh automatically during import and later study.
 */
export function isPristineDemoDataset(current = {}, demo = {}) {
  for (const collection of EXACT_COLLECTIONS) {
    if (!sameRecordSet(current[collection], demo[collection])) return false;
  }
  return sameRecordSet(current.cards, demo.cards, cardContent) &&
    sameRecordSet(current.tasks, demo.tasks, taskContent);
}
