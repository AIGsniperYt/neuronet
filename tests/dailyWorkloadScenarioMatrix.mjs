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

function plan({
  candidates = [],
  availabilityMinutes = 60,
  historicalMinutes = [],
  sessionMinutes = 10,
  readiness = "unknown",
  allowOptionalStretch = true
} = {}) {
  return buildMixedLearningSessionPlan({
    memoryCandidates: candidates,
    selfReportedAvailableMs: availabilityMinutes * minute,
    historicalDailySamples: historicalMinutes.map((productiveStudyMinutes) =>
      productiveStudyMinutes * minute
    ),
    sessionTargetMs: sessionMinutes * minute,
    dailyWorkloadReadiness: readiness,
    allowOptionalStretch,
    now
  });
}

function memory(id, durationMinutes, overrides = {}) {
  return {
    id,
    kind: "flashcard",
    estimatedDurationMs: durationMinutes == null ? null : durationMinutes * minute,
    priorityScore: 1,
    selectionReason: "Scenario-matrix synthetic candidate.",
    ...overrides
  };
}

function scheduledItems(result) {
  return result.sessions.flatMap((session) => session.items);
}

function assertHardInvariants(result, availabilityMinutes) {
  const items = scheduledItems(result);
  const ids = items.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, "a candidate must not be scheduled twice");
  assert.ok(result.estimatedStudyMs <= availabilityMinutes * minute,
    "scheduled study must remain below the hard availability ceiling");
  assert.ok(result.estimatedStudyMs <= result.dailyStudyBudgetMs,
    "scheduled study must remain below the recommended planning budget");
  assert.ok(result.workloadEnvelope.recommendedTargetMs <= availabilityMinutes * minute,
    "the recommended target must remain below reported availability");
  assert.ok(result.workloadEnvelope.optionalStretchTargetMs <= availabilityMinutes * minute,
    "optional stretch must remain below reported availability");
}

export async function run() {
  const results = {};

  check("sparse demand creates no synthetic work and no false essential floor", () => {
    const result = plan({
      candidates: [memory("one-small-task", 4, { importance: 2, dueAt: now - minute })],
      availabilityMinutes: 60,
      historicalMinutes: [30, 30, 30, 30],
      sessionMinutes: 10
    });
    results.sparse = result;
    assert.equal(result.essentialWorkPolicy.counts.essential, 0);
    assert.equal(result.workloadEnvelope.essentialFloorMs, 0);
    assert.equal(result.candidateCounts.scheduledItems, 1);
    assert.equal(result.estimatedStudyMs, 4 * minute);
    assert.equal(result.workloadEnvelope.totalCandidateDemandMs, 4 * minute);
    assert.equal(result.workloadEnvelope.remainingUsefulDemandMs, 0);
    assertHardInvariants(result, 60);
  });

  check("an empty day remains empty rather than filling available time with invented activities", () => {
    const result = plan({
      candidates: [],
      availabilityMinutes: 45,
      historicalMinutes: [25, 25, 25, 25],
      sessionMinutes: 10
    });
    results.empty = result;
    assert.equal(result.essentialWorkPolicy.counts.essential, 0);
    assert.equal(result.candidateCounts.scheduledItems, 0);
    assert.deepEqual(result.sessions, []);
    assert.equal(result.estimatedStudyMs, 0);
    assert.equal(result.workloadEnvelope.essentialFloorMs, 0);
    assertHardInvariants(result, 45);
  });

  check("stable capacity produces a larger recommendation than equally centred volatile history", () => {
    const candidates = [1, 2, 3, 4].map((index) =>
      memory("stable-or-volatile-" + index, 30, { priorityScore: 5 - index })
    );
    const stable = plan({
      candidates,
      availabilityMinutes: 120,
      historicalMinutes: [30, 30, 30, 30],
      sessionMinutes: 10
    });
    const volatile = plan({
      candidates,
      availabilityMinutes: 120,
      historicalMinutes: [10, 50, 10, 50],
      sessionMinutes: 10
    });
    results.stable = stable;
    results.volatile = volatile;
    assert.equal(stable.budget.historicalMedianMs, 30 * minute);
    assert.equal(volatile.budget.historicalMedianMs, 30 * minute);
    assert.equal(stable.budget.capacityVariabilityRatio, 0);
    assert.equal(volatile.budget.capacityVariabilityRatio, 2 / 3);
    assert.ok(stable.dailyStudyBudgetMs > volatile.dailyStudyBudgetMs);
    assert.ok(stable.workloadEnvelope.optionalStretchMs > volatile.workloadEnvelope.optionalStretchMs);
    assertHardInvariants(stable, 120);
    assertHardInvariants(volatile, 120);
  });

  check("reported time below historical capacity remains the hard ceiling", () => {
    const result = plan({
      candidates: [
        memory("low-availability-a", 10),
        memory("low-availability-b", 10)
      ],
      availabilityMinutes: 12,
      historicalMinutes: [60, 60, 60, 60],
      sessionMinutes: 5
    });
    results.lowAvailability = result;
    assert.equal(result.dailyStudyBudgetMs, 12 * minute);
    assert.equal(result.budget.selfReportedAvailableMs, 12 * minute);
    assert.equal(result.workloadEnvelope.hardAvailableMs, 12 * minute);
    assert.ok(result.estimatedStudyMs <= 12 * minute);
    assert.equal(result.deferred.length, 1);
    assertHardInvariants(result, 12);
  });

  check("essential obligations outrank optional work even when optional native priority is higher", () => {
    const result = plan({
      candidates: [
        memory("optional-high-score", 1, { priorityScore: 100_000, importance: 1 }),
        memory("essential-a", 15, {
          priorityScore: 1,
          importance: 5,
          dueAt: now - 86400000,
          reviewCount: 3
        }),
        memory("essential-b", 15, {
          priorityScore: 0.5,
          importance: 4,
          dueAt: now - 86400000,
          reviewCount: 2
        })
      ],
      availabilityMinutes: 20,
      sessionMinutes: 10
    });
    results.overload = result;
    assert.equal(result.essentialWorkPolicy.counts.essential, 2);
    assert.equal(result.workloadEnvelope.essentialDemandMs, 30 * minute);
    assert.equal(result.workloadEnvelope.essentialFloorMs, 20 * minute);
    assert.equal(result.workloadEnvelope.unmetEssentialMs, 10 * minute);
    assert.equal(result.workloadEnvelope.recommendedTargetMs, 20 * minute);
    assert.ok(scheduledItems(result).every((item) => item.essential));
    assert.ok(result.deferred.some((item) => item.id === "memory:essential-b" && item.essential));
    assert.ok(result.deferred.some((item) => item.id === "memory:optional-high-score" && !item.essential));
    assert.ok(result.deferred.every((item) => item.id !== "memory:optional-high-score" ||
      !scheduledItems(result).some((scheduled) => scheduled.id === item.id)));
    assertHardInvariants(result, 20);
  });

  check("high-importance acquisition without prior review remains discretionary", () => {
    const result = plan({
      candidates: [
        memory("new-important-item", 6, {
          importance: 5,
          dueAt: 0,
          reviewCount: 0
        })
      ],
      availabilityMinutes: 30,
      sessionMinutes: 10
    });
    results.acquisition = result;
    const decision = result.essentialWorkPolicy.decisions.find((item) =>
      item.candidateId === "memory:new-important-item"
    );
    assert.equal(decision.essential, false);
    assert.equal(decision.memoryReviewDueState, "not-yet-reviewed");
    assert.equal(result.workloadEnvelope.essentialFloorMs, 0);
    assert.equal(scheduledItems(result).length, 1);
    assertHardInvariants(result, 30);
  });

  check("essential work with unknown duration stays visible without a fabricated time", () => {
    const result = plan({
      candidates: [
        memory("essential-without-duration", null, {
          importance: 5,
          dueAt: now - 86400000,
          reviewCount: 1
        }),
        memory("timed-discretionary", 5, { importance: 2 })
      ],
      availabilityMinutes: 20,
      sessionMinutes: 10
    });
    results.unestimatedEssential = result;
    assert.equal(result.essentialWorkPolicy.counts.essential, 1);
    assert.equal(result.workloadEnvelope.unestimatedEssentialCount, 1);
    assert.deepEqual(result.workloadEnvelope.unestimatedEssentialIds, [
      "memory:essential-without-duration"
    ]);
    assert.equal(result.unestimated.length, 1);
    assert.equal(result.unestimated[0].essential, true);
    assert.ok(!scheduledItems(result).some((item) =>
      item.id === "memory:essential-without-duration"
    ));
    assertHardInvariants(result, 20);
  });

  check("low readiness blocks optional stretch without reducing the essential floor", () => {
    const candidates = [
      memory("essential-today", 25, {
        importance: 5,
        dueAt: now - minute,
        reviewCount: 2
      }),
      memory("optional-practice-a", 25, { importance: 2 }),
      memory("optional-practice-b", 25, { importance: 2 })
    ];
    const rested = plan({
      candidates,
      availabilityMinutes: 90,
      historicalMinutes: [30, 30, 30, 30],
      sessionMinutes: 10,
      readiness: "normal"
    });
    const lowReadiness = plan({
      candidates,
      availabilityMinutes: 90,
      historicalMinutes: [30, 30, 30, 30],
      sessionMinutes: 10,
      readiness: "low"
    });
    results.lowReadiness = lowReadiness;
    assert.equal(lowReadiness.workloadEnvelope.essentialFloorMs, 25 * minute);
    assert.equal(lowReadiness.workloadEnvelope.optionalStretchMs, 0);
    assert.ok(rested.workloadEnvelope.optionalStretchMs > 0);
    assert.equal(lowReadiness.workloadEnvelope.recommendedTargetMs,
      rested.workloadEnvelope.recommendedTargetMs);
    assert.ok(lowReadiness.workloadEnvelope.reasons.some((reason) =>
      /readiness is low/.test(reason)
    ));
    assertHardInvariants(lowReadiness, 90);
  });

  check("thin capacity history falls back to reported availability and withholds stretch", () => {
    const result = plan({
      candidates: [
        memory("thin-history-work", 18, { importance: 2 })
      ],
      availabilityMinutes: 25,
      historicalMinutes: [18, 55],
      sessionMinutes: 10
    });
    results.thinHistory = result;
    assert.equal(result.budget.confidence, "self-reported");
    assert.equal(result.workloadEnvelope.hasReliableHistory, false);
    assert.equal(result.workloadEnvelope.optionalStretchMs, 0);
    assert.equal(result.budget.suggestedStudyMs, 25 * minute);
    assertHardInvariants(result, 25);
  });

  check("the same scenario inputs produce identical classifications, envelopes and placements", () => {
    const candidates = [
      memory("deterministic-essential", 8, {
        importance: 5,
        dueAt: now - 86400000,
        reviewCount: 1
      }),
      memory("deterministic-optional", 12, { importance: 2 })
    ];
    const args = {
      candidates,
      availabilityMinutes: 30,
      historicalMinutes: [20, 30, 25, 35],
      sessionMinutes: 10
    };
    const first = plan(args);
    const second = plan(args);
    const signature = (result) => ({
      essential: result.essentialWorkPolicy.decisions.map((item) => ({
        id: item.candidateId,
        essential: item.essential,
        source: item.source,
        reasons: item.reasonCodes
      })),
      envelope: {
        floor: result.workloadEnvelope.essentialFloorMs,
        recommended: result.workloadEnvelope.recommendedTargetMs,
        stretch: result.workloadEnvelope.optionalStretchMs,
        unmet: result.workloadEnvelope.unmetEssentialMs
      },
      sessions: result.sessions.map((session) => ({
        items: session.items.map((item) => item.id),
        duration: session.estimatedStudyMs
      })),
      deferred: result.deferred.map((item) => item.id)
    });
    assert.deepEqual(signature(first), signature(second));
  });

  console.log("\nDaily workload scenario matrix: " + passed + " passed, " + failed + " failed.");
  console.log("Matrix records " + Object.keys(results).length + " scenario outputs for inspection.");
  return { passed, failed };
}
