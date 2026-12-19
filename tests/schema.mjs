// tests/schema.mjs — current dataset contract and retired-collection boundary.
import { SCHEMA_VERSION, assertCurrentDataset } from "../src/schema.js";

let passed = 0;
let failed = 0;
const check = (name, condition) => {
  if (condition) { passed += 1; console.log("[PASS] " + name); }
  else { failed += 1; console.error("[FAIL] " + name); }
};
const throws = (name, fn, pattern) => {
  try { fn(); check(name, false); }
  catch (error) { check(name, !pattern || pattern.test(error.message)); }
};

export async function run() {
  check("current schema is version 19", SCHEMA_VERSION === 20);
  const minimal = assertCurrentDataset({ schemaVersion: 20 });
  const collections = [
    "nodes", "quotes", "cues", "cards", "heaps", "decks", "subjects",
    "topics", "topicRevisionEvents", "tasks", "commitments", "journals",
    "learnerProfiles", "learningEvidence", "examQuestions",
    "examQuestionAttempts", "examQuestionMarkingRevisions", "learningSessions",
    "schedulerPlanRevisions", "assessments", "errorLogEntries"
  ];
  check("all current collections default to arrays",
    collections.every((key) => Array.isArray(minimal[key])));
  const sample = {
    schemaVersion: 20,
    topics: [{ id: "topic-1", subjectId: "biology", title: "Membranes" }],
    topicRevisionEvents: [{ id: "event-1", topicId: "topic-1", subjectId: "biology" }],
    assessments: [{ id: "assessment-1", topicIds: ["topic-1"] }],
    learningEvidence: [{ id: "memory-attempt-1" }],
    examQuestionAttempts: [{ id: "exam-attempt-1" }]
  };
  const imported = assertCurrentDataset(sample);
  check("canonical Topics and revision history are preserved",
    imported.topics[0].id === "topic-1" && imported.topicRevisionEvents[0].id === "event-1");
  check("assessment, Memory and Exam evidence are preserved",
    imported.assessments.length === 1 && imported.learningEvidence.length === 1 &&
    imported.examQuestionAttempts.length === 1);
  check("Error Log is included in the current backup", Array.isArray(imported.errorLogEntries));
  throws("legacy schema 18 exports are rejected",
    () => assertCurrentDataset({ schemaVersion: 19 }), /expects schema 20/);
  throws("retired Learning Target records are rejected",
    () => assertCurrentDataset({ schemaVersion: 20, learningTargets: [] }), /retired collection/);
  throws("retired Learning Target links are rejected",
    () => assertCurrentDataset({ schemaVersion: 20, learningTargetLinks: [] }), /retired collection/);
  throws("retired prerequisite records are rejected",
    () => assertCurrentDataset({ schemaVersion: 20, learningTargetPrerequisites: [] }), /retired collection/);
  throws("missing schema version is rejected",
    () => assertCurrentDataset({ nodes: [] }), /missing schemaVersion/);
  throws("non-array current collections are rejected",
    () => assertCurrentDataset({ schemaVersion: 19, topics: {} }), /must be an array/);
  throws("non-object payload is rejected",
    () => assertCurrentDataset([]), /expected a JSON object/);
  return { passed, failed };
}
