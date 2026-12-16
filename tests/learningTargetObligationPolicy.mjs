import assert from "node:assert/strict";
import {
  createLearningTargetRecord,
  createPracticeTargetLink
} from "../src/tools/learningTargetModel.js";
import { buildLearningTargetReactivationObligations } from "../src/tools/learningTargetObligationPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

function target(id = "biology:osmosis") {
  return createLearningTargetRecord({
    id, subjectId: "biology", kind: "concept", title: "Osmosis"
  }, { now: 1 });
}
function link(targetId, kind, id, dimension, relationship = "practises", extra = {}) {
  return createPracticeTargetLink({
    targetId,
    practiceItem: { kind, id, ...extra },
    relationship,
    dimension
  }, { now: 2 });
}
function profile(targetId, trigger) {
  return {
    targetId,
    reactivation: { active: true, triggers: [trigger] }
  };
}

export async function run() {
  const t = target();
  const memory = link(t.id, "memory-card", "osmosis-card", "retrieval");
  const exam = link(t.id, "exam-question", "osmosis-question", "application", "assesses", {
    contentVersion: 2
  });

  check("observed Memory deterioration creates only its source- and dimension-matched practice obligation", () => {
    const trigger = {
      id: "trigger-memory-failure",
      type: "observed-deterioration",
      source: "memory",
      dimension: "retrieval",
      evidenceReference: "memory-failure-1",
      previousSuccessEvidenceId: "memory-success-1",
      occurredAt: 100,
      practiceItems: [{ kind: "memory-card", id: "osmosis-card" }],
      reason: "A later Memory retrieval was unsuccessful."
    };
    const result = buildLearningTargetReactivationObligations({
      targets: [t], links: [memory, exam], lifecycleProfiles: [profile(t.id, trigger)], now: 200
    });
    assert.equal(result.obligationCount, 1);
    assert.equal(result.obligations[0].itemId, "memory:osmosis-card");
    assert.equal(result.obligations[0].source, "memory");
    assert.deepEqual(result.obligations[0].evidenceReferences.map((row) => row.evidenceId), [
      "memory-failure-1", "memory-success-1"
    ]);
  });

  check("an application deterioration remains tied to the linked exam question and content version", () => {
    const trigger = {
      id: "trigger-exam-failure",
      type: "observed-deterioration",
      source: "exam-question",
      dimension: "application",
      evidenceReference: "exam-failure-1",
      occurredAt: 100,
      practiceItems: [{ kind: "exam-question", id: "osmosis-question", contentVersion: 2 }]
    };
    const result = buildLearningTargetReactivationObligations({
      targets: [t], links: [memory, exam], lifecycleProfiles: [profile(t.id, trigger)], now: 200
    });
    assert.equal(result.obligationCount, 1);
    assert.equal(result.obligations[0].itemId, "exam-question:osmosis-question");
    assert.equal(result.obligations[0].practiceItem.contentVersion, 2);
    assert.equal(result.obligations[0].dimension, "application");
  });

  check("an explicit reassessment signal can use all explicitly mapped supported practice formats", () => {
    const trigger = {
      id: "trigger-explicit-review",
      type: "explicit-reassessment",
      reason: "Learner requested a fresh check."
    };
    const result = buildLearningTargetReactivationObligations({
      targets: [t],
      links: [memory, exam],
      lifecycleProfiles: [profile(t.id, trigger)],
      now: 200
    });
    assert.equal(result.obligationCount, 2);
    assert.deepEqual(result.obligations.map((row) => row.itemId).sort(), [
      "exam-question:osmosis-question", "memory:osmosis-card"
    ]);
  });

  check("the same trigger and canonical practice item produce a stable deduplicated obligation", () => {
    const duplicateProfile = profile(t.id, {
      id: "trigger-repeat",
      type: "explicit-reassessment",
      reason: "Check again."
    });
    const first = buildLearningTargetReactivationObligations({
      targets: [t], links: [memory, exam], lifecycleProfiles: [duplicateProfile], now: 200
    });
    const second = buildLearningTargetReactivationObligations({
      targets: [t], links: [memory, exam], lifecycleProfiles: [duplicateProfile], now: 900
    });
    assert.equal(first.obligationCount, 2);
    assert.deepEqual(first.obligations.map((row) => row.id), second.obligations.map((row) => row.id));
  });

  check("a prior-result reference without a triggering event keeps its correct evidence role", () => {
    const result = buildLearningTargetReactivationObligations({
      targets: [t],
      links: [memory],
      lifecycleProfiles: [profile(t.id, {
        id: "trigger-prior-only",
        type: "explicit-reassessment",
        previousSuccessEvidenceId: "memory-prior-result",
        reason: "The learner requested a fresh check."
      })],
      now: 200
    });
    assert.deepEqual(result.obligations[0].evidenceReferences, [{
      evidenceId: "memory-prior-result",
      role: "previous-qualifying-result"
    }]);
  });

  check("unsupported Memory quote practice is not silently scheduled", () => {
    const quote = link(t.id, "memory-quote", "source-quote", "understanding");
    const result = buildLearningTargetReactivationObligations({
      targets: [t],
      links: [quote],
      lifecycleProfiles: [profile(t.id, {
        id: "trigger-quote",
        type: "explicit-reassessment",
        reason: "Review the source."
      })],
      now: 200
    });
    assert.equal(result.obligationCount, 0);
    assert.equal(result.exclusions.length, 1);
    assert.match(result.exclusions[0].reason, /cannot launch/);
  });

  check("inactive targets and inactive reactivation profiles produce no obligations", () => {
    const archived = target("biology:archived");
    const archivedTarget = createLearningTargetRecord({
      ...archived, status: "archived"
    }, { now: 2 });
    const result = buildLearningTargetReactivationObligations({
      targets: [archivedTarget],
      links: [],
      lifecycleProfiles: [profile(archived.id, {
        id: "trigger-archived", type: "explicit-reassessment", reason: "No longer active."
      })],
      now: 200
    });
    assert.equal(result.obligationCount, 0);
  });

  check("malformed arrays and timestamps are rejected", () => {
    assert.throws(() => buildLearningTargetReactivationObligations({
      targets: {}, links: [], lifecycleProfiles: []
    }), /must be arrays/);
    assert.throws(() => buildLearningTargetReactivationObligations({
      targets: [], links: [], lifecycleProfiles: [], now: -1
    }), /non-negative timestamp/);
  });

  console.log("\nLearning-target reactivation obligation tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
