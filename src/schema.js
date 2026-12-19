/**
 * schema.js — the current NeuroNet dataset contract.
 *
 * Markdown-first is the canonical format. The app no longer rewrites old
 * exports on import: a backup must be current. Keeping this guard tiny is
 * deliberate — the JSON is user-owned data, so the app validates the shape and
 * loads it exactly as written.
 */

export const SCHEMA_VERSION = 20;

// journals: personal reflective entries (STUB — IndexedDB today, planned
// migration to user-owned PC/file storage later). Exported with the dataset so
// they survive browser resets and travel with the user's JSON backup.
const COLLECTIONS = ["nodes", "quotes", "cues", "cards", "heaps", "decks", "subjects", "topics", "topicRevisionEvents", "tasks", "commitments", "journals", "learnerProfiles", "learningEvidence", "examQuestions", "examQuestionAttempts", "examQuestionMarkingRevisions", "learningSessions", "schedulerPlanRevisions", "assessments", "errorLogEntries"];

export function assertCurrentDataset(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Invalid NeuroNet export: expected a JSON object.");
  }

  const version = Number(payload.schemaVersion);
  if (!Number.isFinite(version)) {
    throw new Error("Invalid NeuroNet export: missing schemaVersion.");
  }
  if (version !== SCHEMA_VERSION) {
    throw new Error(
      `This export uses schema ${version}, but this build expects schema ${SCHEMA_VERSION}. ` +
      "Re-export it from an up-to-date NeuroNet build."
    );
  }

  for (const retiredKey of ["learningTargets", "learningTargetLinks", "learningTargetPrerequisites"]) {
    if (Object.prototype.hasOwnProperty.call(payload, retiredKey)) {
      throw new Error(`Invalid NeuroNet export: "${retiredKey}" is a retired collection and is not accepted by schema ${SCHEMA_VERSION}.`);
    }
  }

  const dataset = { ...payload };
  for (const key of COLLECTIONS) {
    if (payload[key] !== undefined && !Array.isArray(payload[key])) {
      throw new Error(`Invalid NeuroNet export: "${key}" must be an array.`);
    }
    dataset[key] = payload[key] || [];
  }
  return dataset;
}
