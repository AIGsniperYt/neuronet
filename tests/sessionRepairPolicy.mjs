import assert from "node:assert/strict";
import {
  selectRepairSweepCandidates,
  classifyRepairAttempt,
  getSessionLearningPhase
} from "../src/tools/sessionRepairPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  const candidates = [
    { id: "wrong", grade: "didnt_know" },
    { id: "partial", grade: "kinda" },
    { id: "uncertain", grade: "easy", confidence: 0.4 },
    { id: "model-uncertain", correctness: "correct", uncertainty: 0.8 },
    { id: "secure", grade: "easy", confidence: 0.95, uncertainty: 0.1 },
    { id: "not-assessed" }
  ];

  check("repair sweep includes missed, partial and meaningfully uncertain items", () => {
    const selected = selectRepairSweepCandidates(candidates, { random: () => 0 });
    const ids = selected.map(item => item.id).sort();
    assert.deepEqual(ids, ["model-uncertain", "partial", "uncertain", "wrong"]);
    assert.ok(selected.find(item => item.id === "wrong").repairReasons.includes("missed"));
    assert.ok(selected.find(item => item.id === "uncertain").repairReasons.includes("self-reported-uncertainty"));
  });

  check("uncertainty can be excluded independently of correctness", () => {
    const selected = selectRepairSweepCandidates(candidates, {
      includeUncertain: false, random: () => 0
    });
    assert.deepEqual(selected.map(item => item.id).sort(), ["partial", "wrong"]);
  });

  check("missing confidence is not misread as explicit uncertainty", () => {
    const selected = selectRepairSweepCandidates([
      { id: "missing", correctness: "correct", confidence: null, uncertainty: null },
      { id: "blank", correctness: "correct", confidence: "", uncertainty: "" },
      { id: "whitespace", correctness: "correct", confidence: "   ", uncertainty: "\t" },
      { id: "explicit-zero", correctness: "correct", confidence: 0, uncertainty: null },
      { id: "certain", correctness: "correct", confidence: 1, uncertainty: 0 }
    ], { random: () => 0 });
    assert.deepEqual(selected.map(item => item.id), ["explicit-zero"]);
    assert.ok(selected[0].repairReasons.includes("self-reported-uncertainty"));
  });

  check("duplicate targets enter the sweep only once", () => {
    const selected = selectRepairSweepCandidates([
      { id: "same", grade: "didnt_know" },
      { id: "same", grade: "easy", confidence: 0.2 }
    ], { random: () => 0 });
    assert.equal(selected.length, 1);
  });

  check("repair success resolves the item for now", () => {
    assert.deepEqual(classifyRepairAttempt({ succeeded: true, additionalAttempts: 1 }), {
      disposition: "resolved-for-now", additionalAttempts: 1
    });
  });

  check("one failed repair attempt becomes a future obligation by default", () => {
    const result = classifyRepairAttempt({ succeeded: false, additionalAttempts: 1 });
    assert.equal(result.disposition, "future-obligation");
    assert.equal(result.reason, "in-session-repair-limit-reached");
  });

  check("an explicitly larger repair allowance remains bounded", () => {
    assert.equal(classifyRepairAttempt({
      succeeded: false, additionalAttempts: 1, maxAdditionalAttempts: 2
    }).disposition, "another-repair-opportunity");
    assert.equal(classifyRepairAttempt({
      succeeded: false, additionalAttempts: 2, maxAdditionalAttempts: 2
    }).disposition, "future-obligation");
  });

  check("session transitions from coverage to repair sweep and then completion", () => {
    assert.equal(getSessionLearningPhase({ firstPassComplete: false }), "first-pass");
    assert.equal(getSessionLearningPhase({ firstPassComplete: true, repairItemsRemaining: 2 }), "repair-sweep");
    assert.equal(getSessionLearningPhase({ firstPassComplete: true, repairItemsRemaining: 0 }), "completed");
    assert.equal(getSessionLearningPhase({
      firstPassComplete: true, repairItemsRemaining: 0, currentItemPhase: "repair-sweep"
    }), "repair-sweep");
  });

  console.log("\nSession repair policy tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
