import assert from "node:assert/strict";
import { isPristineDemoDataset } from "../src/demoDataGuard.js";

const collections = [
  "nodes", "quotes", "cues", "heaps", "decks", "subjects", "tasks",
  "commitments", "journals", "learnerProfiles", "learningEvidence", "topics",
  "topicRevisionEvents", "examQuestions", "examQuestionAttempts",
  "examQuestionMarkingRevisions", "learningSessions", "schedulerPlanRevisions",
  "assessments", "errorLogEntries"
];

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

const demo = Object.fromEntries(collections.map((key) => [key, []]));
demo.nodes = [{ id: "demo-node", title: "Demo source" }];
demo.quotes = [{ id: "demo-quote", text: "Demo quote" }];
demo.cues = [];
demo.heaps = [{ id: "demo-heap", name: "Demo heap" }];
demo.decks = [{ id: "demo-deck", name: "Demo deck" }];
demo.subjects = [{ id: "demo-subject", name: "Biology", keyNorm: "biology" }];
demo.tasks = [{ id: "demo-task", title: "Demo task", done: false }];
demo.cards = [{
  id: "demo-card",
  front: "Question",
  back: "Answer",
  deck: "Demo deck",
  tags: ["Demo"],
  updatedAt: 100,
  meta: {
    S: 1,
    D: 2,
    U: 0.5,
    interval: 3,
    nextReview: 200,
    lastReview: 150,
    reviewCount: 2,
    expectedTime: 4,
    avgTime: 5,
    timeVariance: 1,
    consistency: 0.8,
    confidence: 0.9,
    lastGrade: "easy",
    ease: 2.5,
    repetitions: 2,
    analysisNodeIds: ["demo-node"]
  }
}];

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("[PASS] " + name);
  } catch (error) {
    failed += 1;
    console.error("[FAIL] " + name + ": " + error.message);
  }
}

export async function run() {
  check("the unchanged shipped demo dataset is recognised as pristine", () => {
    assert.equal(isPristineDemoDataset(clone(demo), demo), true);
  });

  check("studying demo cards may change SRS metadata without triggering the full-delete path", () => {
    const current = clone(demo);
    current.cards[0].updatedAt = 999;
    current.cards[0].meta.S = 4;
    current.cards[0].meta.nextReview = 800;
    current.cards[0].meta.reviewCount = 3;
    current.cards[0].meta.lastGrade = "easy";
    assert.equal(isPristineDemoDataset(current, demo), true);
  });

  check("editing card content or links makes the workspace non-pristine", () => {
    const current = clone(demo);
    current.cards[0].back = "A learner-edited answer";
    assert.equal(isPristineDemoDataset(current, demo), false);
    const linked = clone(demo);
    linked.cards[0].meta.analysisNodeIds = ["different-node"];
    assert.equal(isPristineDemoDataset(linked, demo), false);
  });

  check("canonical storage defaults and mutation timestamps do not make imported demo records look edited", () => {
    const current = clone(demo);
    current.cards[0].topicIds = [];
    current.cards[0].meta = {
      ...current.cards[0].meta,
      nextReview: current.cards[0].meta.nextReview,
      interval: current.cards[0].meta.interval,
      ease: current.cards[0].meta.ease,
      repetitions: current.cards[0].meta.repetitions,
      confidence: current.cards[0].meta.confidence
    };
    current.tasks[0].updatedAt = 999;
    current.tasks[0].importance = 3;
    current.tasks[0].essentialOverride = null;
    current.tasks[0].schedulerSuggestionEvents = [];
    assert.equal(isPristineDemoDataset(current, demo), true);

    const changedTopic = clone(demo);
    changedTopic.cards[0].topicIds = ["topic-added-by-learner"];
    assert.equal(isPristineDemoDataset(changedTopic, demo), false);

    const changedImportance = clone(demo);
    changedImportance.tasks[0].importance = 4;
    assert.equal(isPristineDemoDataset(changedImportance, demo), false);
  });

  check("editing or adding a Task makes the workspace non-pristine", () => {
    const edited = clone(demo);
    edited.tasks[0].done = true;
    assert.equal(isPristineDemoDataset(edited, demo), false);
    const added = clone(demo);
    added.tasks.push({ id: "learner-task", title: "My task" });
    assert.equal(isPristineDemoDataset(added, demo), false);
  });

  check("every additional user-owned collection blocks the pristine-demo shortcut", () => {
    for (const collection of collections) {
      const current = clone(demo);
      current[collection].push({ id: "learner-record-" + collection });
      assert.equal(
        isPristineDemoDataset(current, demo),
        false,
        collection + " must prevent the demo-only deletion path"
      );
    }
  });

  check("deleting or changing a demo subject/deck/heap/source is not treated as pristine", () => {
    for (const collection of ["nodes", "quotes", "heaps", "decks", "subjects"]) {
      const current = clone(demo);
      current[collection][0].name = "Changed";
      assert.equal(isPristineDemoDataset(current, demo), false, collection);
    }
  });

  console.log("\nDemo data deletion guard: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
