import assert from "node:assert/strict";
import { buildMixedLearningSessionPlan } from "../src/tools/mixedLearningSessionPolicy.js";
import {
  createLearningTargetRecord,
  createPracticeTargetLink
} from "../src/tools/learningTargetModel.js";

let passed = 0;
let failed = 0;

const minute = 60_000;
const now = 5_000;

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

function target(id, title) {
  return createLearningTargetRecord({
    id,
    subjectId: "biology",
    kind: "concept",
    title
  }, { now: 1 });
}

function buildPlan({ selectedWeight } = {}) {
  const selectedTarget = target("biology:ablation-selected", "Explicit learner choice");
  const nativeTarget = target("biology:ablation-native", "Higher native priority");

  const candidates = [
    {
      id: "explicit-choice",
      kind: "flashcard",
      estimatedDurationMs: minute,
      priorityScore: 1,
      userSelected: true,
      selectionReason: "The learner explicitly chose this item."
    },
    {
      id: "native-priority",
      kind: "flashcard",
      estimatedDurationMs: minute,
      priorityScore: 100,
      selectionReason: "This item has the stronger activity-native priority."
    }
  ];

  const links = [
    createPracticeTargetLink({
      targetId: selectedTarget.id,
      practiceItem: { kind: "memory-card", id: "explicit-choice" },
      relationship: "supports",
      dimension: null
    }, { now: 2 }),
    createPracticeTargetLink({
      targetId: nativeTarget.id,
      practiceItem: { kind: "memory-card", id: "native-priority" },
      relationship: "supports",
      dimension: null
    }, { now: 3 })
  ];

  return buildMixedLearningSessionPlan({
    memoryCandidates: candidates,
    learningTargets: [selectedTarget, nativeTarget],
    learningTargetLinks: links,
    ...(selectedWeight === undefined
      ? {}
      : { learningTargetPriorityWeights: { userSelected: selectedWeight } }),
    selfReportedAvailableMs: 20 * minute,
    historicalDailySamples: [12, 14, 16, 15].map((value) => value * minute),
    sessionTargetMs: 5 * minute,
    now
  });
}

function getRows(plan) {
  return plan.targetPriority.candidateOrdering;
}

function getScheduledIds(plan) {
  return plan.sessions.flatMap((session) => session.items.map((item) => item.id));
}

function factor(row, name) {
  return row.factors.find((item) => item.name === name);
}

export async function run() {
  const full = buildPlan();
  const ablated = buildPlan({ selectedWeight: 0 });

  check("the learner-selection factor can override a stronger native rank in the real mixed planner", () => {
    const rows = getRows(full);
    const selected = rows.find((row) => row.candidateId === "memory:explicit-choice");
    const native = rows.find((row) => row.candidateId === "memory:native-priority");

    assert.equal(selected.priorityScore, 100);
    assert.equal(native.priorityScore, 0);
    assert.equal(selected.fit, "supporting-memory-practice");
    assert.equal(native.fit, "supporting-memory-practice");
    assert.equal(factor(selected, "userSelected").contribution, 100);
    assert.equal(factor(native, "userSelected").contribution, 0);
    assert.equal(getScheduledIds(full)[0], "memory:explicit-choice");
  });

  check("zeroing only learner-selection weight removes its ordering effect without erasing the recorded signal", () => {
    const rows = getRows(ablated);
    const selected = rows.find((row) => row.candidateId === "memory:explicit-choice");
    const native = rows.find((row) => row.candidateId === "memory:native-priority");

    assert.equal(selected.priorityScore, 0);
    assert.equal(native.priorityScore, 0);
    assert.equal(factor(selected, "userSelected").value, true);
    assert.equal(factor(selected, "userSelected").weight, 0);
    assert.equal(factor(selected, "userSelected").contribution, 0);
    assert.equal(selected.fit, native.fit);
    assert.equal(selected.fitRank, native.fitRank);
  });

  check("the ablated planner falls back to the recorded activity-native baseline, while the full policy deliberately differs", () => {
    const baselineOrder = getRows(full).slice().sort((left, right) =>
      right.activityPriorityTieBreak - left.activityPriorityTieBreak ||
      left.candidateId.localeCompare(right.candidateId)
    ).map((row) => row.candidateId);

    const fullOrder = getScheduledIds(full);
    const ablatedOrder = getScheduledIds(ablated);

    assert.deepEqual(baselineOrder, ["memory:native-priority", "memory:explicit-choice"]);
    assert.deepEqual(fullOrder, ["memory:explicit-choice", "memory:native-priority"]);
    assert.deepEqual(ablatedOrder, baselineOrder);
    assert.deepEqual(
      getRows(full).map((row) => row.candidateId),
      fullOrder
    );
    assert.deepEqual(
      getRows(ablated).map((row) => row.candidateId),
      ablatedOrder
    );
  });

  console.log("\nOperational priority weight-ablation scenarios: " + passed +
    " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
