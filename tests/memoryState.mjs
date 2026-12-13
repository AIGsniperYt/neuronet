// tests/memoryState.mjs — current-schema Memory state persistence checks.
import {
  getMemoryStateFromMeta,
  mergeMemoryStateIntoMeta,
  MEMORY_STATE_DEFAULTS,
  MEMORY_STATE_FIELDS
} from "../src/tools/memoryState.js";

let passed = 0;
let failed = 0;

function equal(name, actual, expected) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  if (pass) {
    passed += 1;
    console.log(`ok   ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name}\n      got  ${JSON.stringify(actual)}\n      want ${JSON.stringify(expected)}`);
  }
}

export async function run() {
  const completeState = {
    S: 8.25,
    D: 2.5,
    U: 0.21,
    interval: 3.75,
    nextReview: 1797152400000,
    lastReview: 1797066000000,
    reviewCount: 9,
    expectedTime: 6.4,
    avgTime: 5.8,
    timeVariance: 0.42,
    consistency: 0.91,
    confidence: 0.87,
    L_phase: "stable",
    easyStreak: 4,
    recentGrades: ["easy", "kinda", "easy"],
    lastGrade: "easy"
  };

  const stored = mergeMemoryStateIntoMeta(
    { source: "AQA Biology", priority: 4, keepThis: true },
    completeState
  );

  equal("all 16 current memory fields are persisted", MEMORY_STATE_FIELDS.every((field) => Object.hasOwn(stored, field)), true);
  equal("complete current memory state survives save and restore", getMemoryStateFromMeta(stored), completeState);
  equal("unrelated item metadata survives memory updates", {
    source: stored.source,
    priority: stored.priority,
    keepThis: stored.keepThis
  }, {
    source: "AQA Biology",
    priority: 4,
    keepThis: true
  });

  equal("new unreviewed items receive the canonical initial state", getMemoryStateFromMeta({}), {
    ...MEMORY_STATE_DEFAULTS,
    recentGrades: []
  });

  equal("stored metadata outside the memory schema is not loaded into learning state", Object.keys(getMemoryStateFromMeta({
    ...completeState,
    priority: 5,
    source: "lesson-notes"
  })).sort(), [...MEMORY_STATE_FIELDS].sort());

  const mutableGrades = ["easy"];
  const saved = mergeMemoryStateIntoMeta({}, { ...completeState, recentGrades: mutableGrades });
  mutableGrades.push("didnt_know");
  equal("saved grade history is not coupled to the caller's array", saved.recentGrades, ["easy"]);

  const restored = getMemoryStateFromMeta(saved);
  restored.recentGrades.push("kinda");
  equal("restored grade history is not coupled to persisted metadata", saved.recentGrades, ["easy"]);

  equal("canonical defaults cover all persisted fields", MEMORY_STATE_FIELDS.length, 16);

  console.log(`\nMemory state: ${passed} assertions passed, ${failed} failed.`);
  return { passed, failed };
}
