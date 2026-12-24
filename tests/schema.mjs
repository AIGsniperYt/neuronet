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
  eq("schema version is 15", SCHEMA_VERSION, 15);

  const minimal = assertCurrentDataset({ schemaVersion: 15 });
  check("missing collections default to arrays", ["nodes", "quotes", "cues", "cards", "heaps", "decks", "subjects", "tasks", "commitments", "journals", "topics"].every((key) => Array.isArray(minimal[key])));
  eq("commitments defaults to empty", minimal.commitments, []);
  eq("journals defaults to empty", minimal.journals, []);
  eq("topics defaults to empty", minimal.topics, []);

  const withCommitments = assertCurrentDataset({
    schemaVersion: 15,
    commitments: [{ id: "c1", type: "commitment", title: "Biology recall" }]
  });
  eq("commitments are preserved", withCommitments.commitments.length, 1);
  const withJournal = assertCurrentDataset({ schemaVersion: 15, journals: [{ id: "j1", type: "journal", body: "A thought" }] });
  eq("journals are preserved", withJournal.journals.length, 1);
  const withTopics = assertCurrentDataset({
    schemaVersion: 15,
    topics: [{ id: "t1", type: "topic", title: "Cell biology", revisions: [] }]
  });
  eq("topics are preserved", withTopics.topics.length, 1);

  throws("old schema 14 export is rejected", () => assertCurrentDataset({ schemaVersion: 14 }));
  throws("missing schema version is rejected", () => assertCurrentDataset({ nodes: [] }));
  throws("non-array commitments are rejected", () => assertCurrentDataset({ schemaVersion: 15, commitments: {} }));
  throws("non-array journals are rejected", () => assertCurrentDataset({ schemaVersion: 15, journals: {} }));
  throws("non-array topics are rejected", () => assertCurrentDataset({ schemaVersion: 15, topics: {} }));
  throws("non-object payload is rejected", () => assertCurrentDataset([]));

  return { passed, failed };
}
