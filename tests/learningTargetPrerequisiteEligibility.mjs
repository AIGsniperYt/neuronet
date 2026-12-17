import assert from "node:assert/strict";
import { applyLearningTargetPrerequisiteGates } from "../src/tools/mixedLearningSessionPolicy.js";
import { createLearningTargetPrerequisite } from "../src/tools/learningTargetPrerequisitePolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + (error?.stack || error?.message || error)); }
}

const targets = [
  { id: "foundation", subjectId: "biology", status: "active", kind: "concept", title: "Foundation" },
  { id: "blocked", subjectId: "biology", status: "active", kind: "concept", title: "Blocked target" },
  { id: "eligible", subjectId: "biology", status: "active", kind: "concept", title: "Eligible target" }
];
function prerequisite(overrides = {}) {
  return createLearningTargetPrerequisite({
    subjectId: "biology",
    prerequisiteTargetId: "foundation",
    dependentTargetId: "blocked",
    dimension: "retrieval",
    minimumPhase: "consolidation",
    enforcement: "gate",
    learnerConfirmed: true,
    ...overrides
  }, { now: 100 });
}
const links = [
  { targetId: "blocked", practiceItem: { kind: "memory-card", id: "blocked-card" }, relationship: "practises", dimension: "retrieval" },
  { targetId: "blocked", practiceItem: { kind: "memory-card", id: "shared-card" }, relationship: "practises", dimension: "retrieval" },
  { targetId: "eligible", practiceItem: { kind: "memory-card", id: "shared-card" }, relationship: "practises", dimension: "retrieval" }
];
const candidate = (id) => ({
  id,
  kind: "flashcard",
  practiceItem: { kind: "memory-card", id },
  estimatedDurationMs: 1000,
  priorityScore: 1
});
const acquisitionEvidence = [{
  targetId: "foundation",
  dimensionProfiles: {
    retrieval: {
      phase: "acquisition",
      latestComparableOutcomesBySource: {
        memory: { evidenceId: "evidence-1", classification: "not-success", occurredAt: 100 }
      }
    }
  }
}];

export async function run() {
  check("a gate excludes a candidate whose only linked target is blocked", () => {
    const result = applyLearningTargetPrerequisiteGates({
      candidates: [candidate("blocked-card")], activity: "memory", targets, links,
      prerequisites: [prerequisite()], lifecycleProfiles: acquisitionEvidence, now: 100
    });
    assert.equal(result.candidates.length, 0);
    assert.equal(result.exclusions.length, 1);
    assert.match(result.exclusions[0].blockers[0].reason, /required phase is consolidation/);
  });

  check("a shared practice item remains eligible through any unblocked target association", () => {
    const result = applyLearningTargetPrerequisiteGates({
      candidates: [candidate("shared-card")], activity: "memory", targets, links,
      prerequisites: [prerequisite()], lifecycleProfiles: acquisitionEvidence, now: 100
    });
    assert.deepEqual(result.candidates.map((item) => item.id), ["shared-card"]);
    assert.equal(result.exclusions.length, 0);
  });

  check("unmapped candidates remain eligible", () => {
    const result = applyLearningTargetPrerequisiteGates({
      candidates: [candidate("unmapped-card")], activity: "memory", targets, links,
      prerequisites: [prerequisite()], lifecycleProfiles: acquisitionEvidence, now: 100
    });
    assert.deepEqual(result.candidates.map((item) => item.id), ["unmapped-card"]);
    assert.equal(result.exclusions.length, 0);
  });

  check("unknown prerequisite evidence blocks a confirmed gate", () => {
    const result = applyLearningTargetPrerequisiteGates({
      candidates: [candidate("blocked-card")], activity: "memory", targets, links,
      prerequisites: [prerequisite()],
      lifecycleProfiles: [{ targetId: "foundation", dimensionProfiles: { retrieval: {
        phase: "acquisition",
        latestComparableOutcomesBySource: { memory: null, "exam-question": null }
      } } }],
      now: 100
    });
    assert.equal(result.candidates.length, 0);
    assert.equal(result.exclusions[0].blockers[0].status, "unknown");
  });

  check("advisory and archived relationships never block candidates", () => {
    for (const edge of [
      prerequisite({ enforcement: "advisory" }),
      prerequisite({ status: "archived" })
    ]) {
      const result = applyLearningTargetPrerequisiteGates({
        candidates: [candidate("blocked-card")], activity: "memory", targets, links,
        prerequisites: [edge], lifecycleProfiles: acquisitionEvidence, now: 100
      });
      assert.equal(result.candidates.length, 1);
      assert.equal(result.exclusions.length, 0);
    }
  });

  check("the configured dimension and minimum phase determine whether the gate is met", () => {
    const result = applyLearningTargetPrerequisiteGates({
      candidates: [candidate("blocked-card")], activity: "memory", targets, links,
      prerequisites: [prerequisite()],
      lifecycleProfiles: [{ targetId: "foundation", dimensionProfiles: {
        retrieval: {
          phase: "maintenance",
          latestComparableOutcomesBySource: {
            memory: { evidenceId: "evidence-maintained", classification: "success", occurredAt: 100 }
          }
        },
        understanding: { phase: "acquisition", latestComparableOutcomesBySource: {} }
      } }],
      now: 100
    });
    assert.equal(result.candidates.length, 1);
    assert.equal(result.readiness.results.find((row) => row.targetId === "blocked").eligible, true);
  });

  console.log("learningTargetPrerequisiteEligibility: " + passed + " passed, " + failed + " failed");
  if (failed) throw new Error("Learning-target prerequisite eligibility tests failed.");
}
