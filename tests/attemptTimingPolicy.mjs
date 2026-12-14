import assert from "node:assert/strict";
import {
  isTrustworthyTimingSample,
  summarizeTimingHistory,
  estimateQuestionDurationMs,
  interpretQuestionTimingChange,
  estimateMemoryActivityDurations
} from "../src/tools/attemptTimingPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  check("very short and implausibly long timing samples are excluded", () => {
    assert.equal(isTrustworthyTimingSample(200), false);
    assert.equal(isTrustworthyTimingSample(1000), true);
    assert.equal(isTrustworthyTimingSample(5 * 60 * 60 * 1000), false);
  });

  check("median is robust to a single long interruption", () => {
    const summary = summarizeTimingHistory([5000, 6000, 7000, 180000]);
    assert.equal(summary.medianMs, 6500);
    assert.equal(summary.sampleCount, 4);
    assert.equal(summary.q1Ms, 5750);
    assert.equal(summary.q3Ms, 50250);
  });

  check("question estimate shrinks sparse local history toward broader evidence", () => {
    const estimate = estimateQuestionDurationMs({
      questionSamples: [2000],
      subjectSamples: [9000, 10000, 11000, 12000],
      priorStrength: 3
    });
    assert.equal(estimate.source, "question");
    assert.equal(estimate.sampleCount, 1);
    assert.ok(estimate.estimatedMs > 2000);
    assert.ok(estimate.estimatedMs < 11000);
    assert.equal(estimate.confidence, "low");
  });

  check("broader history supplies an estimate when no exact-question history exists", () => {
    const estimate = estimateQuestionDurationMs({
      relatedSamples: [8000, 9000, 10000],
      subjectSamples: [11000, 12000, 13000]
    });
    assert.equal(estimate.source, "related");
    assert.equal(estimate.confidence, "borrowed");
    assert.ok(estimate.estimatedMs > 0);
  });

  check("no history and no prior produces no fabricated estimate", () => {
    const estimate = estimateQuestionDurationMs();
    assert.equal(estimate.estimatedMs, null);
    assert.equal(estimate.confidence, "borrowed");
  });

  check("faster repeated attempt with maintained marks earns a grounded acknowledgement", () => {
    const result = interpretQuestionTimingChange({
      currentDurationMs: 8000,
      baselineDurations: [10000, 11000, 10000, 12000],
      currentScoreRatio: 0.79,
      baselineScoreRatios: [0.8, 0.8, 0.82, 0.78]
    });
    assert.equal(result.trend, "faster-without-mark-loss");
    assert.match(result.acknowledgement, /faster/);
  });

  check("faster but materially lower-mark attempt is not praised as improvement", () => {
    const result = interpretQuestionTimingChange({
      currentDurationMs: 7000,
      baselineDurations: [10000, 11000, 10000],
      currentScoreRatio: 0.5,
      baselineScoreRatios: [0.8, 0.8, 0.8]
    });
    assert.equal(result.trend, "faster-but-lower-score");
    assert.equal(result.acknowledgement, null);
  });

  check("non-comparable tasks and thin histories cannot generate progress claims", () => {
    const result = interpretQuestionTimingChange({
      currentDurationMs: 7000,
      baselineDurations: [10000, 11000, 10000],
      currentScoreRatio: 0.9,
      baselineScoreRatios: [0.8, 0.8, 0.8],
      comparable: false
    });
    assert.equal(result.trend, "insufficient-evidence");
    const thin = interpretQuestionTimingChange({
      currentDurationMs: 7000,
      baselineDurations: [10000, 11000],
      currentScoreRatio: 0.9,
      baselineScoreRatios: [0.8, 0.8]
    });
    assert.equal(thin.acknowledgement, null);
  });

  check("analysis activity estimates require repeated exact-item elapsed-time evidence", () => {
    const estimates = estimateMemoryActivityDurations([
      { target: { kind: "analysis", id: "analysis-a" }, outcome: { responseTimeMs: 5000, answerReviewDwellMs: 2000 } },
      { target: { kind: "analysis", id: "analysis-a" }, outcome: { responseTimeMs: 7000, answerReviewDwellMs: 1000 } },
      { target: { kind: "analysis", id: "analysis-b" }, outcome: { responseTimeMs: 8000, answerReviewDwellMs: 2000 } },
      { target: { kind: "card", id: "card-a" }, outcome: { responseTimeMs: 4000, answerReviewDwellMs: 1000 } },
      { target: { kind: "analysis", id: "analysis-c" }, outcome: { responseTimeMs: 200, answerReviewDwellMs: 0 } }
    ]);
    assert.equal(estimates["analysis-a"], 7500);
    assert.equal(estimates["analysis-b"], undefined);
    assert.equal(estimates["analysis-c"], undefined);
    assert.equal(estimates["card-a"], undefined);
  });

  console.log("\nAttempt timing policy tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
