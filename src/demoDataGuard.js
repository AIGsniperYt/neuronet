const EXACT_COLLECTIONS = Object.freeze([
  "nodes",
  "quotes",
  "cues",
  "tags",
  "heaps",
  "decks",
  "subjects",
  "tasks",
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
    content.meta = meta;
  }
  return content;
}

/**
 * Return true only when the workspace still matches the shipped demo dataset.
 * All user-authored collections are compared; only known SRS card metadata
 * and card updatedAt are allowed to differ after studying the demo cards.
 */
export function isPristineDemoDataset(current = {}, demo = {}) {
  for (const collection of EXACT_COLLECTIONS) {
    if (!sameRecordSet(current[collection], demo[collection])) return false;
  }
  return sameRecordSet(current.cards, demo.cards, cardContent);
}
