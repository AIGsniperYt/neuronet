import assert from "node:assert/strict";
import {
  createLearningTargetPrerequisite,
  indexLearningTargetPrerequisites,
  evaluateLearningTargetPrerequisites
} from "../src/tools/learningTargetPrerequisitePolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + (error?.stack || error?.message || error)); }
}
const targets = [
  { id: "a", subjectId: "biology", status: "active" },
  { id: "b", subjectId: "biology", status: "active" },
  { id: "c", subjectId: "biology", status: "active" },
  { id: "chemistry", subjectId: "chemistry", status: "active" }
];
function edge(prerequisiteTargetId, dependentTargetId, overrides = {}) {
  return createLearningTargetPrerequisite({
    subjectId: "biology",
    prerequisiteTargetId,
    dependentTargetId,
    dimension: "retrieval",
    minimumPhase: "consolidation",
    learnerConfirmed: true,
    enforcement: "gate",
    ...overrides
  }, { now: 100 });
}
function graph(edges) { return indexLearningTargetPrerequisites(targets, edges); }

export async function run() {
  check("confirmed directed prerequisite chains and branches are indexed deterministically", () => {
    const rows = [edge("a", "c"), edge("b", "c"), edge("a", "b")];
    const first = graph(rows);
    const second = graph([...rows].reverse());
    assert.deepEqual([...first.prerequisitesById.keys()], [...second.prerequisitesById.keys()]);
    assert.deepEqual(first.byDependent.get("c").map((item) => item.prerequisiteTargetId), ["a", "b"]);
    assert.deepEqual(first.byPrerequisite.get("a").map((item) => item.dependentTargetId), ["b", "c"]);
  });

  check("self-links, missing targets, cross-subject edges and cycles fail closed", () => {
    assert.throws(() => edge("a", "a"), /own prerequisite/);
    assert.throws(() => graph([edge("missing", "b")]), /missing learning target/);
    assert.throws(() => graph([edge("a", "chemistry", { subjectId: "biology" })]), /missing learning target|declared subject/);
    assert.throws(() => graph([edge("a", "b"), edge("b", "c"), edge("c", "a")]), /contains a cycle/);
  });

  check("prerequisite identity remains stable when its threshold or enforcement is edited", () => {
    const original = edge("a", "b");
    const revised = edge("a", "b", { minimumPhase: "maintenance", enforcement: "advisory" });
    assert.equal(original.id, revised.id);
  });

  check("unconfirmed edges and malformed dimension, phase or enforcement are rejected", () => {
    assert.throws(() => createLearningTargetPrerequisite({
      subjectId: "biology", prerequisiteTargetId: "a", dependentTargetId: "b",
      dimension: "retrieval", minimumPhase: "consolidation", learnerConfirmed: false
    }), /explicitly confirmed/);
    assert.throws(() => edge("a", "b", { dimension: "mastery" }), /Unsupported prerequisite evidence dimension/);
    assert.throws(() => edge("a", "b", { minimumPhase: "acquisition" }), /must be consolidation or maintenance/);
    assert.throws(() => edge("a", "b", { enforcement: "automatic" }), /advisory or gate/);
  });

  check("advisory prerequisites explain readiness but never block eligibility", () => {
    const result = evaluateLearningTargetPrerequisites({
      graph: graph([edge("a", "b", { enforcement: "advisory" })]),
      lifecycleProfiles: new Map([["a", { dimensionProfiles: { retrieval: { phase: "acquisition", latestComparableOutcomesBySource: { memory: { evidenceId: "memory-evidence-a", classification: "not-success", occurredAt: 100 } } } } }]])
    });
    const dependent = result.results.find((row) => row.targetId === "b");
    assert.equal(dependent.eligible, true);
    assert.equal(dependent.blockerCount, 0);
    assert.equal(dependent.prerequisites[0].status, "not-yet-met");
    assert.equal(dependent.prerequisites[0].blocksEligibility, false);
  });

  check("a confirmed gate blocks only the dependent target until its required dimension reaches phase", () => {
    const result = evaluateLearningTargetPrerequisites({
      graph: graph([edge("a", "b")]),
      lifecycleProfiles: new Map([["a", { dimensionProfiles: { retrieval: {
        phase: "consolidation",
        latestComparableOutcomesBySource: {
          memory: { evidenceId: "memory-evidence-a", classification: "success", occurredAt: 100 }
        }
      } } }]])
    });
    const prerequisite = result.results.find((row) => row.targetId === "b").prerequisites[0];
    assert.equal(result.results.find((row) => row.targetId === "b").eligible, true);
    assert.equal(prerequisite.status, "met");
    assert.deepEqual(prerequisite.evidenceReferences, [{
      source: "memory",
      evidenceId: "memory-evidence-a",
      classification: "success",
      occurredAt: 100
    }]);
    assert.equal(result.results.find((row) => row.targetId === "a").eligible, true);
  });

  check("no evidence and unmarked attempts remain unknown despite the lifecycle acquisition default", () => {
    const prerequisiteGraph = graph([edge("a", "b")]);
    for (const dimensionProfile of [
      { phase: "acquisition", attemptCount: 0, latestComparableOutcomesBySource: { memory: null, "exam-question": null } },
      { phase: "acquisition", attemptCount: 2, latestComparableOutcomesBySource: { memory: null, "exam-question": null } }
    ]) {
      const result = evaluateLearningTargetPrerequisites({
        graph: prerequisiteGraph,
        lifecycleProfiles: new Map([["a", { dimensionProfiles: { retrieval: dimensionProfile } }]])
      });
      const prerequisite = result.results.find((row) => row.targetId === "b").prerequisites[0];
      assert.equal(prerequisite.status, "unknown");
      assert.equal(prerequisite.observedPhase, null);
      assert.equal(prerequisite.blocksEligibility, true);
      assert.match(prerequisite.reason, /No phase evidence is recorded/);
    }
  });

  check("comparable unsuccessful evidence is not-yet-met rather than unknown", () => {
    const result = evaluateLearningTargetPrerequisites({
      graph: graph([edge("a", "b")]),
      lifecycleProfiles: new Map([["a", { dimensionProfiles: {
        retrieval: {
          phase: "acquisition",
          attemptCount: 1,
          latestComparableOutcomesBySource: {
            memory: { evidenceId: "failed-retrieval", classification: "not-success", occurredAt: 100 },
            "exam-question": null
          }
        }
      } }]])
    });
    const prerequisite = result.results.find((row) => row.targetId === "b").prerequisites[0];
    assert.equal(prerequisite.status, "not-yet-met");
    assert.equal(prerequisite.observedPhase, "acquisition");
    assert.equal(prerequisite.evidenceReferences[0].evidenceId, "failed-retrieval");
  });

  check("multiple gates are all reported and one unmet gate keeps the target ineligible", () => {
    const result = evaluateLearningTargetPrerequisites({
      graph: graph([
        edge("a", "c", { minimumPhase: "maintenance" }),
        edge("b", "c", { minimumPhase: "consolidation" })
      ]),
      lifecycleProfiles: new Map([
        ["a", { dimensionProfiles: { retrieval: { phase: "consolidation", latestComparableOutcomesBySource: { memory: { evidenceId: "memory-evidence-a", classification: "success", occurredAt: 100 } } } } }],
        ["b", { dimensionProfiles: { retrieval: { phase: "maintenance", latestComparableOutcomesBySource: { memory: { evidenceId: "memory-evidence-b", classification: "success", occurredAt: 200 } } } } }]
      ])
    });
    const dependent = result.results.find((row) => row.targetId === "c");
    assert.equal(dependent.prerequisiteCount, 2);
    assert.equal(dependent.blockerCount, 1);
    assert.equal(dependent.eligible, false);
  });

  check("archived edges and archived targets remain historical but do not participate in readiness", () => {
    const result = evaluateLearningTargetPrerequisites({
      graph: graph([edge("a", "b", { status: "archived" })]),
      lifecycleProfiles: new Map()
    });
    assert.equal(result.results.find((row) => row.targetId === "b").prerequisiteCount, 0);
    const historical = indexLearningTargetPrerequisites(
      targets.map((target) => target.id === "a" ? { ...target, status: "archived" } : target),
      [edge("a", "b", { status: "archived" })]
    );
    assert.equal(historical.prerequisitesById.size, 1);
    assert.equal(historical.byDependent.size, 0);
  });

  check("readiness output is detached from caller records and stable under input permutations", () => {
    const edges = [edge("a", "c"), edge("b", "c", { enforcement: "advisory" })];
    const firstGraph = graph(edges);
    const first = evaluateLearningTargetPrerequisites({
      graph: firstGraph,
      lifecycleProfiles: new Map([["a", { dimensionProfiles: { retrieval: { phase: "maintenance" } } }]])
    });
    const second = evaluateLearningTargetPrerequisites({
      graph: graph([...edges].reverse()),
      lifecycleProfiles: new Map([["a", { dimensionProfiles: { retrieval: { phase: "maintenance" } } }]])
    });
    assert.deepEqual(first, second);
    edges[0].provenance.referenceId = "mutated";
    assert.notEqual(firstGraph.prerequisitesById.get(edge("a", "c").id).provenance.referenceId, "mutated");
  });

  console.log("\nLearning-target prerequisite policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
