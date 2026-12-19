import assert from "node:assert/strict";
import { orderLearningCandidatesForCoverageBreadth } from "../src/tools/learningCoverageBreadthPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}
function entry(id, priorityScore, coverageGroups, overrides = {}) {
  return {
    candidate: { id, ...overrides },
    priorityScore,
    fitRank: 10,
    coverageGroups
  };
}

export async function run() {
  check("first candidate from each explicit topic is reached before repeated equal-priority work", () => {
    const result = orderLearningCandidatesForCoverageBreadth([
      entry("topic-a-1", 100, ["topic:a"]),
      entry("topic-a-2", 100, ["topic:a"]),
      entry("topic-a-3", 100, ["topic:a"]),
      entry("topic-b-1", 100, ["topic:b"])
    ]);
    assert.deepEqual(result.ordered.map((row) => row.candidateId), [
      "topic-a-1", "topic-b-1", "topic-a-2", "topic-a-3"
    ]);
    assert.equal(result.ordered[2].coverageBreadth.factor, 1 / Math.sqrt(2));
    assert.equal(result.summary.groupCount, 2);
  });

  check("higher priority still wins when its advantage exceeds the diminishing breadth factor", () => {
    const result = orderLearningCandidatesForCoverageBreadth([
      entry("a-urgent", 140, ["topic:a"]),
      entry("a-repeat", 120, ["topic:a"]),
      entry("b-normal", 70, ["topic:b"])
    ]);
    assert.deepEqual(result.ordered.map((row) => row.candidateId), [
      "a-urgent", "a-repeat", "b-normal"
    ]);
  });

  check("essential, learner-selected and carried-forward work is never breadth-demoted", () => {
    const result = orderLearningCandidatesForCoverageBreadth([
      entry("a-first", 100, ["target:a"]),
      entry("a-essential", 90, ["target:a"], { essential: true }),
      entry("a-selected", 80, ["target:a"], { userSelected: true }),
      entry("a-obligation", 70, ["target:a"], { futureObligation: true }),
      entry("b-normal", 60, ["target:b"])
    ]);
    const byId = new Map(result.ordered.map((row) => [row.candidateId, row]));
    assert.equal(byId.get("a-essential").coverageBreadth.factor, 1);
    assert.equal(byId.get("a-selected").coverageBreadth.factor, 1);
    assert.equal(byId.get("a-obligation").coverageBreadth.factor, 1);
    assert.equal(byId.get("a-essential").coverageBreadth.protected, true);
  });

  check("a candidate covering multiple explicit groups contributes to all of them", () => {
    const result = orderLearningCandidatesForCoverageBreadth([
      entry("cross-topic", 100, ["topic:a", "topic:b"]),
      entry("topic-a-repeat", 100, ["topic:a"]),
      entry("topic-b-repeat", 100, ["topic:b"]),
      entry("topic-c", 100, ["topic:c"])
    ]);
    assert.deepEqual(result.ordered.map((row) => row.candidateId), [
      "cross-topic", "topic-c", "topic-a-repeat", "topic-b-repeat"
    ]);
    assert.deepEqual(result.summary.groupCoverageCounts, {
      "topic:a": 2, "topic:b": 2, "topic:c": 1
    });
  });

  check("ungrouped candidates remain neutral rather than receiving inferred topic membership", () => {
    const result = orderLearningCandidatesForCoverageBreadth([
      entry("unmapped-a", 100, []),
      entry("unmapped-b", 100, []),
      entry("topic-a-1", 100, ["topic:a"]),
      entry("topic-a-2", 100, ["topic:a"])
    ]);
    assert.equal(result.ordered.find((row) => row.candidateId === "unmapped-a").coverageBreadth.factor, 1);
    assert.equal(result.ordered.find((row) => row.candidateId === "unmapped-b").coverageBreadth.factor, 1);
  });

  check("ordering is deterministic, preserves base scores and does not mutate inputs", () => {
    const input = [
      entry("a1", 90, ["target:a"]),
      entry("a2", 90, ["target:a"]),
      entry("b1", 90, ["target:b"])
    ];
    const before = JSON.stringify(input);
    const first = orderLearningCandidatesForCoverageBreadth(input);
    const second = orderLearningCandidatesForCoverageBreadth(input.slice().reverse());
    assert.deepEqual(first.ordered.map((row) => row.candidateId), second.ordered.map((row) => row.candidateId));
    assert.equal(first.ordered[0].basePriorityScore, 90);
    assert.equal(JSON.stringify(input), before);
  });

  check("malformed groups, duplicate IDs and invalid scores fail closed", () => {
    assert.throws(() => orderLearningCandidatesForCoverageBreadth([
      entry("bad", 10, "topic:a")
    ]), /coverageGroups must be an array/);
    assert.throws(() => orderLearningCandidatesForCoverageBreadth([
      entry("same", 10, []), entry("same", 10, [])
    ]), /Duplicate coverage-breadth candidate ID/);
    assert.throws(() => orderLearningCandidatesForCoverageBreadth([
      entry("bad-score", -1, [])
    ]), /finite non-negative/);
  });

  console.log("\nLearning coverage-breadth policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
