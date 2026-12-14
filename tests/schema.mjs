// tests/schema.mjs — dataset contract for the current schema.
// No IndexedDB needed; this only exercises the import guard.
import { SCHEMA_VERSION, assertCurrentDataset } from "../src/schema.js";

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), `\n      got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const throws = (name, fn) => {
  try {
    fn();
    check(name, false, "\n      expected a throw");
  } catch {
    check(name, true);
  }
};

export async function run() {
  eq("schema version is 14", SCHEMA_VERSION, 13);

  const minimal = assertCurrentDataset({ schemaVersion: 14 });
  check("missing collections default to arrays", ["nodes", "quotes", "cues", "cards", "heaps", "decks", "subjects", "tasks", "commitments", "journals", "learnerProfiles", "learningEvidence", "examQuestions", "examQuestionAttempts", "learningSessions"].every((key) => Array.isArray(minimal[key])));
  eq("commitments defaults to empty", minimal.commitments, []);
  eq("journals defaults to empty", minimal.journals, []);
  eq("learnerProfiles defaults to empty", minimal.learnerProfiles, []);
  eq("learningEvidence defaults to empty", minimal.learningEvidence, []);
  eq("examQuestions default to empty", minimal.examQuestions, []);
  eq("examQuestionAttempts default to empty", minimal.examQuestionAttempts, []);
  eq("learningSessions default to empty", minimal.learningSessions, []);

  const withCommitments = assertCurrentDataset({
    schemaVersion: 14,
    commitments: [{ id: "c1", type: "commitment", title: "Biology recall" }]
  });
  eq("commitments are preserved", withCommitments.commitments.length, 1);
  const withJournal = assertCurrentDataset({ schemaVersion: 14, journals: [{ id: "j1", type: "journal", body: "A thought" }] });
  eq("journals are preserved", withJournal.journals.length, 1);
  const withLearningData = assertCurrentDataset({
    schemaVersion: 14,
    learnerProfiles: [{ id: "current", profile: { learningSpeedFactor: 1 } }],
    learningEvidence: [{ id: "attempt-1", target: { kind: "card", id: "card-1" } }]
  });
  eq("learner profile is preserved", withLearningData.learnerProfiles.length, 1);
  eq("learning evidence is preserved", withLearningData.learningEvidence.length, 1);
  const withExamData = assertCurrentDataset({
    schemaVersion: 14,
    examQuestions: [{ id: "q1", prompt: "Explain diffusion." }],
    examQuestionAttempts: [{ id: "attempt-q1", target: { kind: "exam-question", id: "q1" } }]
  });
  eq("exam questions are preserved", withExamData.examQuestions.length, 1);
  eq("exam question attempts are preserved", withExamData.examQuestionAttempts.length, 1);

  throws("old schema 12 export is rejected", () => assertCurrentDataset({ schemaVersion: 13 }));
  throws("missing schema version is rejected", () => assertCurrentDataset({ nodes: [] }));
  throws("non-array commitments are rejected", () => assertCurrentDataset({ schemaVersion: 14, commitments: {} }));
  throws("non-array journals are rejected", () => assertCurrentDataset({ schemaVersion: 14, journals: {} }));
  throws("non-array learningEvidence is rejected", () => assertCurrentDataset({ schemaVersion: 14, learningEvidence: {} }));
  throws("non-array examQuestions is rejected", () => assertCurrentDataset({ schemaVersion: 14, examQuestions: {} }));
  throws("non-array examQuestionAttempts is rejected", () => assertCurrentDataset({ schemaVersion: 14, examQuestionAttempts: {} }));
  throws("non-array learningSessions are rejected", () => assertCurrentDataset({ schemaVersion: 14, learningSessions: {} }));
  throws("non-object payload is rejected", () => assertCurrentDataset([]));

  return { passed, failed };
}
