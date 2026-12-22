import assert from "node:assert/strict";
import {
  createLearnerProfileRecord,
  createMemoryAttemptEvidence,
  diffLearnerProfile,
  evidenceRecordsEqual
} from "../src/learningEvidence.js";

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

const before = {
  learningSpeedFactor: 1,
  phaseThresholds: { stableUncertainty: 0.32 },
  phaseDistributionHistory: { warming: 4 }
};
const after = {
  learningSpeedFactor: 1.02,
  phaseThresholds: { stableUncertainty: 0.32 },
  phaseDistributionHistory: { warming: 5 }
};

export async function run() {
check("profile delta preserves only changed top-level values", () => {
  const delta = diffLearnerProfile(before, after);
  assert.deepEqual(Object.keys(delta), ["learningSpeedFactor", "phaseDistributionHistory"]);
  assert.deepEqual(delta.learningSpeedFactor, { before: 1, after: 1.02 });
  assert.deepEqual(delta.phaseDistributionHistory, {
    before: { warming: 4 },
    after: { warming: 5 }
  });
});

check("learner profile record has a stable account-workspace key", () => {
  const record = createLearnerProfileRecord(after, { updatedAt: 1234 });
  assert.equal(record.id, "current");
  assert.equal(record.schemaVersion, 1);
  assert.equal(record.updatedAt, 1234);
  assert.equal(record.profile.learningSpeedFactor, 1.02);
});

check("attempt evidence records typed outcome, exact timing semantics and interpretation", () => {
  const event = createMemoryAttemptEvidence({
    attemptId: "attempt-1",
    occurredAt: 2000,
    sessionId: "session-1",
    targetKind: "card",
    targetId: "card-1",
    actionId: "repair:memory:failure-1:osmosis",
    completedActionIds: ["repair:memory:failure-1:osmosis", "repair:memory:failure-1:osmosis"],
    grade: "didnt_know",
    observedResponseTimeMs: 520000,
    responseTimeMsUsedForSrs: 240000,
    answerReviewDwellMs: 8300,
    memoryBefore: { S: 2, U: 0.4, reviewCount: 3 },
    memoryAfter: { S: 0.8, U: 0.7, reviewCount: 4 },
    profileBefore: before,
    profileAfter: after,
    context: {
      subjectId: "biology",
      deckId: "membranes",
      topicIds: ["topic-membranes", "topic-membranes"],
      objectiveIds: ["osmosis", "osmosis", "water-potential"],
      studyMode: "card-learning",
      routeMode: "repair_cycle",
      activeQueueSize: 12
    }
  });
  assert.equal(event.id, "attempt-1");
  assert.deepEqual(event.target, { kind: "card", id: "card-1" });
  assert.equal(event.actionId, "repair:memory:failure-1:osmosis");
  assert.deepEqual(event.completedActionIds, ["repair:memory:failure-1:osmosis"]);
  assert.equal(event.outcome.responseTimeMs, 520000);
  assert.equal(event.outcome.responseTimeMsUsedForSrs, 240000);
  assert.equal(event.outcome.answerReviewDwellMs, 8300);
  assert.equal(event.context.routeMode, "repair_cycle");
  assert.deepEqual(event.context.topicIds, ["topic-membranes"]);
  assert.deepEqual(event.context.objectiveIds, ["osmosis", "water-potential"]);
  assert.equal(event.interpretation.source, "learner-reported-grade");
  assert.match(event.interpretation.sentence, /not recalled/);
  assert.equal(event.provenance.source, "memory-review");
});

check("same attempt payload is idempotently comparable", () => {
  const input = {
    attemptId: "attempt-2",
    occurredAt: 2000,
    sessionId: "session-1",
    targetKind: "quote",
    targetId: "quote-1",
    grade: "easy",
    observedResponseTimeMs: 1200,
    responseTimeMsUsedForSrs: 1200,
    answerReviewDwellMs: 4000
  };
  const first = createMemoryAttemptEvidence(input);
  const replay = createMemoryAttemptEvidence(input);
  assert.equal(evidenceRecordsEqual(first, replay), true);
  assert.equal(evidenceRecordsEqual(first, { ...replay, occurredAt: 2001 }), false);
});

check("invalid target types, grades and timing are rejected", () => {
  const base = {
    attemptId: "attempt-3",
    sessionId: "session-1",
    targetKind: "card",
    targetId: "card-1",
    grade: "easy",
    observedResponseTimeMs: 100,
    responseTimeMsUsedForSrs: 100,
    answerReviewDwellMs: 100
  };
  assert.throws(() => createMemoryAttemptEvidence({ ...base, targetKind: "task" }), /targetKind/);
  assert.throws(() => createMemoryAttemptEvidence({ ...base, grade: "maybe" }), /grade/);
  assert.throws(() => createMemoryAttemptEvidence({ ...base, observedResponseTimeMs: -1 }), /non-negative/);
});

console.log("\nEvidence contract tests: " + passed + " passed, " + failed + " failed.");
return { passed, failed };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await run();
  if (result.failed > 0) process.exit(1);
}
