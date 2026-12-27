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
  eq("schema version is 18", SCHEMA_VERSION, 18);

  const minimal = assertCurrentDataset({ schemaVersion: 18 });
  check("missing collections default to arrays", ["nodes", "quotes", "cues", "cards", "heaps", "decks", "subjects", "tasks", "commitments", "journals", "topics", "examQuestions", "examPapers", "examAttempts", "errorLogEntries"].every((key) => Array.isArray(minimal[key])));
  eq("commitments defaults to empty", minimal.commitments, []);
  eq("journals defaults to empty", minimal.journals, []);
  eq("topics defaults to empty", minimal.topics, []);
  eq("examQuestions defaults to empty", minimal.examQuestions, []);
  eq("examPapers defaults to empty", minimal.examPapers, []);
  eq("examAttempts defaults to empty", minimal.examAttempts, []);
  eq("errorLogEntries defaults to empty", minimal.errorLogEntries, []);

  const withCommitments = assertCurrentDataset({
    schemaVersion: 18,
    commitments: [{ id: "c1", type: "commitment", title: "Biology recall" }]
  });
  eq("commitments are preserved", withCommitments.commitments.length, 1);
  const withJournal = assertCurrentDataset({ schemaVersion: 18, journals: [{ id: "j1", type: "journal", body: "A thought" }] });
  eq("journals are preserved", withJournal.journals.length, 1);
  const withTopics = assertCurrentDataset({
    schemaVersion: 18,
    topics: [{ id: "t1", type: "topic", title: "Cell biology", revisions: [] }]
  });
  eq("topics are preserved", withTopics.topics.length, 1);
  const withExam = assertCurrentDataset({
    schemaVersion: 18,
    examPapers: [{ id: "qp1", type: "examPaper", examBoard: "AQA" }],
    examQuestions: [{ id: "q1", type: "examQuestion", text: "Explain X", marks: 2, markScheme: "..." }],
    examAttempts: [{ id: "a1", type: "examAttempt", questionId: "q1", availableMarks: 2 }]
  });
  eq("examPapers are preserved", withExam.examPapers.length, 1);
  eq("examQuestions are preserved", withExam.examQuestions.length, 1);
  eq("examAttempts are preserved", withExam.examAttempts.length, 1);
  const withErrorLog = assertCurrentDataset({
    schemaVersion: 18,
    errorLogEntries: [{ id: "e1", type: "errorLogEntry", category: "K" }]
  });
  eq("errorLogEntries are preserved", withErrorLog.errorLogEntries.length, 1);

  throws("old schema 17 export is rejected", () => assertCurrentDataset({ schemaVersion: 17 }));
  throws("missing schema version is rejected", () => assertCurrentDataset({ nodes: [] }));
  throws("non-array commitments are rejected", () => assertCurrentDataset({ schemaVersion: 18, commitments: {} }));
  throws("non-array journals are rejected", () => assertCurrentDataset({ schemaVersion: 18, journals: {} }));
  throws("non-array topics are rejected", () => assertCurrentDataset({ schemaVersion: 18, topics: {} }));
  throws("non-array examQuestions are rejected", () => assertCurrentDataset({ schemaVersion: 18, examQuestions: {} }));
  throws("non-array examPapers are rejected", () => assertCurrentDataset({ schemaVersion: 18, examPapers: {} }));
  throws("non-array examAttempts are rejected", () => assertCurrentDataset({ schemaVersion: 18, examAttempts: {} }));
  throws("non-array errorLogEntries are rejected", () => assertCurrentDataset({ schemaVersion: 18, errorLogEntries: {} }));
  throws("non-object payload is rejected", () => assertCurrentDataset([]));

  return { passed, failed };
}
