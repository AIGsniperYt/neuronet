import assert from "node:assert/strict";
import { buildMixedLearningSessionPlan } from "../src/tools/mixedLearningSessionPolicy.js";

const minute = 60_000;
const now = Date.parse("2026-12-16T12:00:00Z");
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

function candidates() {
  return [
    { id: "a", kind: "flashcard", estimatedDurationMs: 12 * minute, priorityScore: 3 },
    { id: "b", kind: "flashcard", estimatedDurationMs: 10 * minute, priorityScore: 2 },
    { id: "c", kind: "flashcard", estimatedDurationMs: 3 * minute, priorityScore: 1 }
  ];
}

function build(overrides = {}) {
  return buildMixedLearningSessionPlan({
    memoryCandidates: candidates(),
    selfReportedAvailableMs: 30 * minute,
    historicalDailySamples: [20, 20, 20, 20].map((value) => value * minute),
    sessionTargetMs: 15 * minute,
    now,
    ...overrides
  });
}

function scheduledIds(result) {
  return result.sessions.flatMap((session) => session.items.map((item) => item.id));
}

export async function run() {
  check("optional stretch is disclosed but never selected by default", () => {
    const result = build();
    assert.equal(result.workloadEnvelope.recommendedTargetMs, 22 * minute);
    assert.equal(result.workloadEnvelope.optionalStretchMs, 3 * minute);
    assert.equal(result.selectedWorkloadBand, "recommended");
    assert.equal(result.optionalStretchSelected, false);
    assert.equal(result.selectedWorkloadTargetMs, 22 * minute);
    assert.equal(result.dailyStudyBudgetMs, 22 * minute);
    assert.equal(result.priorityResolution.optionalStretchAffectsScheduling, false);
    assert.deepEqual(scheduledIds(result), ["memory:a", "memory:b"]);
    assert.ok(result.estimatedStudyMs <= result.workloadEnvelope.recommendedTargetMs);
    assert.ok(result.workloadEnvelope.optionalStretchTargetMs <= 30 * minute);
  });

  check("explicit learner opt-in selects only the evidence-gated stretch target", () => {
    const result = build({ includeOptionalStretch: true });
    assert.equal(result.selectedWorkloadBand, "optional-stretch");
    assert.equal(result.optionalStretchSelected, true);
    assert.equal(result.selectedWorkloadTargetMs, 25 * minute);
    assert.equal(result.dailyStudyBudgetMs, 25 * minute);
    assert.equal(result.budget.suggestedStudyMs, 25 * minute);
    assert.equal(result.priorityResolution.optionalStretchAffectsScheduling, true);
    assert.equal(result.priorityResolution.optionalStretchSelected, true);
    assert.deepEqual(scheduledIds(result), ["memory:a", "memory:b", "memory:c"]);
    assert.equal(result.estimatedStudyMs, 25 * minute);
    assert.ok(result.estimatedStudyMs <= result.workloadEnvelope.hardAvailableMs);
    assert.ok(result.workloadEnvelope.marginalCapacityFactorAtStretch >= 0.8);
  });

  check("low readiness rejects a requested stretch and falls back to recommended work", () => {
    const result = build({
      includeOptionalStretch: true,
      dailyWorkloadReadiness: "low"
    });
    assert.equal(result.workloadEnvelope.optionalStretchMs, 0);
    assert.equal(result.optionalStretchSelected, false);
    assert.equal(result.selectedWorkloadBand, "recommended");
    assert.equal(result.dailyStudyBudgetMs, result.workloadEnvelope.recommendedTargetMs);
    assert.equal(result.priorityResolution.optionalStretchAffectsScheduling, false);
    assert.ok(result.estimatedStudyMs <= 30 * minute);
  });

  check("a stricter efficiency boundary cannot be bypassed by learner opt-in", () => {
    const result = build({
      includeOptionalStretch: true,
      dailyWorkloadEnvelopeSettings: { minimumStretchEfficiencyFactor: 0.95 }
    });
    assert.equal(result.workloadEnvelope.optionalStretchMs, 0);
    assert.equal(result.optionalStretchSelected, false);
    assert.equal(result.selectedWorkloadBand, "recommended");
    assert.equal(result.dailyStudyBudgetMs, result.workloadEnvelope.recommendedTargetMs);
    assert.equal(result.priorityResolution.optionalStretchAffectsScheduling, false);
  });

  check("stretch is withheld when the candidate pool has no demand beyond the recommendation", () => {
    const result = build({
      memoryCandidates: [{
        id: "small",
        kind: "flashcard",
        estimatedDurationMs: 4 * minute,
        priorityScore: 1
      }],
      includeOptionalStretch: true
    });
    assert.equal(result.workloadEnvelope.remainingUsefulDemandMs, 0);
    assert.equal(result.workloadEnvelope.optionalStretchMs, 0);
    assert.equal(result.optionalStretchSelected, false);
    assert.equal(result.selectedWorkloadBand, "recommended");
    assert.equal(result.dailyStudyBudgetMs, result.workloadEnvelope.recommendedTargetMs);
    assert.equal(result.estimatedStudyMs, 4 * minute);
  });

  console.log("\nDaily workload selection policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
