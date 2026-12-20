import assert from "node:assert/strict";
import { collectSchedulerHistoricalDailySamples } from "../src/tools/schedulerHistoricalCapacityPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  const day = new Date(2026, 11, 20, 12, 0, 0).getTime();
  const minute = 60_000;

  check("Memory and Exam evidence aggregate into one local-day capacity sample", () => {
    const result = collectSchedulerHistoricalDailySamples({
      now: day,
      memoryEvidence: [{
        sessionId: "memory-session",
        occurredAt: day - minute,
        outcome: { responseTimeMs: 2 * minute, answerReviewDwellMs: 30_000 }
      }],
      questionAttempts: [{
        sessionId: "exam-session",
        occurredAt: day - 30_000,
        timing: { answeringTimeMs: 3 * minute, markingDwellMs: minute }
      }]
    });
    assert.equal(result.length, 1);
    assert.equal(result[0].productiveStudyMs, 5 * minute);
    assert.equal(result[0].elapsedLearningActivityMs, 6.5 * minute);
    assert.equal(result[0].memoryAnsweringMs, 2 * minute);
    assert.equal(result[0].memoryReviewMs, 30_000);
    assert.equal(result[0].examAnsweringMs, 3 * minute);
    assert.equal(result[0].examReviewMs, minute);
    assert.equal(result[0].evidenceCount, 2);
  });

  check("evidence without a session ID cannot influence observed capacity", () => {
    const result = collectSchedulerHistoricalDailySamples({
      now: day,
      memoryEvidence: [{
        occurredAt: day - minute,
        outcome: { responseTimeMs: 10 * minute }
      }],
      questionAttempts: [{
        occurredAt: day - minute,
        timing: { answeringTimeMs: 10 * minute }
      }]
    });
    assert.deepEqual(result, []);
  });

  check("review-only evidence is retained as activity but contributes zero productive capacity", () => {
    const result = collectSchedulerHistoricalDailySamples({
      now: day,
      memoryEvidence: [{
        sessionId: "review-only",
        occurredAt: day - minute,
        outcome: { answerReviewDwellMs: minute }
      }]
    });
    assert.equal(result.length, 1);
    assert.equal(result[0].productiveStudyMs, 0);
    assert.equal(result[0].elapsedLearningActivityMs, minute);
    assert.equal(result[0].evidenceCount, 1);
  });

  check("invalid, out-of-window and implausibly long durations are excluded", () => {
    const result = collectSchedulerHistoricalDailySamples({
      now: day,
      windowDays: 2,
      memoryEvidence: [
        { sessionId: "old", occurredAt: day - 3 * 86400000, outcome: { responseTimeMs: minute } },
        { sessionId: "future", occurredAt: day + 120_001, outcome: { responseTimeMs: minute } },
        { sessionId: "too-long", occurredAt: day, outcome: { responseTimeMs: 5 * 60 * minute } },
        { sessionId: "too-short", occurredAt: day, outcome: { responseTimeMs: 200 } },
        { sessionId: "valid", occurredAt: day, outcome: { responseTimeMs: minute } }
      ]
    });
    assert.equal(result.length, 1);
    assert.equal(result[0].productiveStudyMs, minute);
    assert.equal(result[0].evidenceCount, 1);
  });

  check("the fallback Memory response-time fields remain supported", () => {
    const result = collectSchedulerHistoricalDailySamples({
      now: day,
      memoryEvidence: [
        { sessionId: "observed", occurredAt: day, outcome: { observedResponseTimeMs: minute } },
        { sessionId: "srs", occurredAt: day, outcome: { responseTimeMsUsedForSrs: 2 * minute } }
      ]
    });
    assert.equal(result.length, 1);
    assert.equal(result[0].productiveStudyMs, 3 * minute);
  });

  check("samples are chronologically ordered and inputs are not mutated", () => {
    const memoryEvidence = [
      { sessionId: "later", occurredAt: day, outcome: { responseTimeMs: minute } },
      { sessionId: "earlier", occurredAt: day - 86400000, outcome: { responseTimeMs: 2 * minute } }
    ];
    const before = JSON.stringify(memoryEvidence);
    const result = collectSchedulerHistoricalDailySamples({ now: day, memoryEvidence });
    assert.ok(result[0].date < result[1].date);
    assert.equal(JSON.stringify(memoryEvidence), before);
  });

  check("invalid injected clock is rejected", () => {
    assert.throws(() => collectSchedulerHistoricalDailySamples({ now: Number.NaN }), /finite timestamp/);
  });

  console.log("\nScheduler historical capacity tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
