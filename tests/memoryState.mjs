// tests/memoryState.mjs — persisted Memory state round-trip and compatibility checks.
import {
  getMemoryStateFromMeta,
  mergeMemoryStateIntoMeta,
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

function check(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`ok   ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name} ${detail}`);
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
  const restored = getMemoryStateFromMeta(stored);

  equal("all persisted memory fields are represented", MEMORY_STATE_FIELDS.every((field) => Object.hasOwn(stored, field)), true);
  equal("complete memory state survives save and restore", restored, completeState);
  equal("unrelated item metadata survives memory updates", {
    source: stored.source,
    priority: stored.priority,
    keepThis: stored.keepThis
  }, {
    source: "AQA Biology",
    priority: 4,
    keepThis: true
  });

  const legacy = getMemoryStateFromMeta({
    S: 2.2,
    D: 1.3,
    U: 0.6,
    nextReview: 1797152400000,
    interval: 1.2,
    reviewCount: 2,
    recentGrades: ["kinda"]
  });
  equal("older records receive safe defaults for newer fields", legacy, {
    S: 2.2,
    D: 1.3,
    U: 0.6,
    interval: 1.2,
    nextReview: 1797152400000,
    lastReview: null,
    reviewCount: 2,
    expectedTime: 4,
    avgTime: 4,
    timeVariance: 0.7,
    consistency: 0.7,
    confidence: 0.7,
    L_phase: null,
    easyStreak: 0,
    recentGrades: ["kinda"],
    lastGrade: null
  });

  const malformed = getMemoryStateFromMeta({
    S: "not-a-number",
    D: Infinity,
    U: 5,
    interval: -2,
    nextReview: "not-a-date",
    lastReview: "2026-12-13T08:00:00.000Z",
    reviewCount: -4,
    expectedTime: 500,
    avgTime: "invalid",
    timeVariance: -1,
    consistency: 1.2,
    confidence: -0.5,
    L_phase: "unknown",
    easyStreak: -3,
    recentGrades: ["easy", "unknown", null, "kinda", "didnt_know", "easy", "easy", "easy"],
    lastGrade: "unknown"
  });
  equal("invalid and out-of-range values cannot poison memory state", malformed, {
    S: 1,
    D: 1,
    U: 1,
    interval: 0,
    nextReview: null,
    lastReview: Date.parse("2026-12-13T08:00:00.000Z"),
    reviewCount: 0,
    expectedTime: 120,
    avgTime: 120,
    timeVariance: 0,
    consistency: 1,
    confidence: 0,
    L_phase: null,
    easyStreak: 0,
    recentGrades: ["easy", "kinda", "didnt_know", "easy", "easy", "easy"],
    lastGrade: null
  });

  equal("null or non-object metadata is supported", getMemoryStateFromMeta(null), {
    S: 1,
    D: 1,
    U: 0.5,
    interval: 0,
    nextReview: null,
    lastReview: null,
    reviewCount: 0,
    expectedTime: 4,
    avgTime: 4,
    timeVariance: 0.7,
    consistency: 0.7,
    confidence: 0.7,
    L_phase: null,
    easyStreak: 0,
    recentGrades: [],
    lastGrade: null
  });

  equal("partial updates do not erase omitted persisted fields", mergeMemoryStateIntoMeta(
    { S: 2, D: 3, custom: "preserve", lastGrade: "easy" },
    { D: 4, S: undefined, lastGrade: null }
  ), {
    S: 2,
    D: 4,
    custom: "preserve",
    lastGrade: null
  });

  const mutableGrades = ["easy"];
  const copied = mergeMemoryStateIntoMeta({}, { recentGrades: mutableGrades });
  mutableGrades.push("didnt_know");
  equal("stored grade history does not share a mutable array", copied.recentGrades, ["easy"]);

  check("round-trip field list covers all 16 persisted values", MEMORY_STATE_FIELDS.length === 16);

  console.log(`\nMemory state: ${passed} assertions passed, ${failed} failed.`);
  return { passed, failed };
}
