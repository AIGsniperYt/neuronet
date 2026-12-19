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
      availabilityMinutes: 45,
      historicalMinutes: [30, 30, 30, 30],
      sessionMinutes: 10
    });
    const volatile = plan({
      candidates,
      availabilityMinutes: 45,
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
    assertHardInvariants(stable, 45);
    assertHardInvariants(volatile, 45);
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
        memory("optional-high-score", 6, { priorityScore: 100_000, importance: 1 }),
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

  check("low readiness reduces today's recommended work while preserving the essential floor", () => {
    const candidates = [
      memory("essential-today", 5, {
        importance: 5,
        dueAt: now - minute,
        reviewCount: 2
      }),
      memory("optional-practice-a", 10, { importance: 2 }),
      memory("optional-practice-b", 10, { importance: 2 })
    ];
    const rested = plan({
      candidates,
      availabilityMinutes: 25,
      historicalMinutes: [20, 20, 20, 20],
      sessionMinutes: 10,
      readiness: "normal"
    });
    const lowReadiness = plan({
      candidates,
      availabilityMinutes: 25,
      historicalMinutes: [20, 20, 20, 20],
      sessionMinutes: 10,
      readiness: "low"
    });
    results.lowReadiness = lowReadiness;
    assert.equal(lowReadiness.workloadEnvelope.essentialFloorMs, 5 * minute);
    assert.equal(lowReadiness.workloadEnvelope.optionalStretchMs, 0);
    assert.ok(rested.workloadEnvelope.optionalStretchMs > 0);
    assert.equal(lowReadiness.workloadEnvelope.capacityAnchorMs, 20 * minute);
    assert.equal(lowReadiness.workloadEnvelope.recommendedTargetMs,
      Math.max(5 * minute, Math.round(rested.workloadEnvelope.recommendedTargetMs * 0.8)));
    assert.ok(lowReadiness.workloadEnvelope.recommendedTargetMs <
      rested.workloadEnvelope.recommendedTargetMs);
    assert.ok(lowReadiness.workloadEnvelope.reasons.some((reason) =>
      /readiness is low/.test(reason)
    ));
    assertHardInvariants(lowReadiness, 25);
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

  check("short, medium and long availability days all cap study at the reported ceiling", () => {
    const candidates = [1, 2, 3, 4, 5, 6, 7, 8].map((index) =>
      memory("availability-demand-" + index, 10, { importance: 2 })
    );
    const day = (availabilityMinutes) => plan({
      candidates,
      availabilityMinutes,
      historicalMinutes: [50, 50, 50, 50],
      sessionMinutes: 10
    });
    const shortDay = day(20);
    const mediumDay = day(60);
    const longDay = day(100);
    results.shortAvailability = shortDay;
    results.mediumAvailability = mediumDay;
    results.longAvailability = longDay;
    const expected = [
      [20, 20, 0, 20, 20],
      [60, 52, 8, 60, 50],
      [100, 60, 2.5, 62.5, 60]
    ];
    for (const [availabilityMinutes, recommendedMinutes, stretchMinutes,
      stretchTargetMinutes, estimatedMinutes] of expected) {
      const result = availabilityMinutes === 20 ? shortDay :
        availabilityMinutes === 60 ? mediumDay : longDay;
      assert.equal(result.workloadEnvelope.hardAvailableMs, availabilityMinutes * minute);
      assert.equal(result.budget.selfReportedAvailableMs, availabilityMinutes * minute);
      assert.equal(result.workloadEnvelope.recommendedTargetMs, recommendedMinutes * minute);
      assert.equal(result.workloadEnvelope.optionalStretchMs, stretchMinutes * minute);
      assert.equal(result.workloadEnvelope.optionalStretchTargetMs,
        stretchTargetMinutes * minute);
      assert.equal(result.dailyStudyBudgetMs, recommendedMinutes * minute);
      assert.equal(result.estimatedStudyMs, estimatedMinutes * minute);
      assert.ok(result.estimatedStudyMs <= availabilityMinutes * minute);
      assert.ok(result.workloadEnvelope.recommendedTargetMs <= availabilityMinutes * minute);
      assert.ok(result.workloadEnvelope.optionalStretchTargetMs <= availabilityMinutes * minute);
      assert.ok(result.dailyStudyBudgetMs <= availabilityMinutes * minute);
      assertHardInvariants(result, availabilityMinutes);
    }
    assert.ok(mediumDay.workloadEnvelope.optionalStretchMs > 0);
    assert.ok(longDay.workloadEnvelope.optionalStretchMs > 0);
  });

  check("two low days in a stable history window do not pull the robust median down", () => {
    const result = plan({
      candidates: [1, 2, 3, 4].map((index) =>
        memory("disrupted-window-" + index, 15, { importance: 2 })
      ),
      availabilityMinutes: 60,
      historicalMinutes: [30, 32, 30, 10, 12],
      sessionMinutes: 10
    });
    results.disruptedHistory = result;
    assert.equal(result.budget.historicalMedianMs, 30 * minute);
    assert.ok(result.budget.historicalMedianMs > (114 / 5) * minute,
      "the robust median must stay above the arithmetic mean pulled down by two low days");
    assert.equal(result.budget.historicalMedianAbsoluteDeviationMs, 2 * minute);
    assert.equal(result.budget.capacityVariabilityRatio, 1 / 15);
    assert.equal(result.budget.capacityStabilityFactor, 15 / 16);
    assert.equal(result.budget.suggestedStudyMs, 35.625 * minute);
    assert.equal(result.workloadEnvelope.capacityVariabilityRatio, 1 / 15);
    assert.equal(result.workloadEnvelope.capacityStabilityFactor, 15 / 16);
    assert.equal(result.workloadEnvelope.capacityStabilityAdjustmentApplied, true);
    assert.equal(result.workloadEnvelope.recommendedTargetMs, 35.625 * minute);
    assert.equal(result.workloadEnvelope.optionalStretchMs, 1.875 * minute);
    const variabilityReason = result.workloadEnvelope.reasons.find((reason) =>
      /^Observed daily productive time varies:/.test(reason)
    );
    assert.equal(
      variabilityReason,
      "Observed daily productive time varies: the median absolute deviation is 7% of the median. Capacity uplift and optional stretch are damped by a stability factor of 0.94."
    );
    assert.ok(result.workloadEnvelope.reasons.every((reason) =>
      !/(because|due to|caused|sick|illness|travel|sleep|stress|unusual)/i.test(reason)
    ), "reasons must not claim knowledge of why the low days occurred");
    assertHardInvariants(result, 60);
  });

  check("sustained higher capacity in a later window raises the recommendation", () => {
    const candidates = [1, 2, 3, 4, 5, 6, 7, 8].map((index) =>
      memory("capacity-window-" + index, 10, { importance: 2 })
    );
    const earlier = plan({
      candidates,
      availabilityMinutes: 60,
      historicalMinutes: [20, 20, 20, 20],
      sessionMinutes: 10
    });
    const later = plan({
      candidates,
      availabilityMinutes: 60,
      historicalMinutes: [40, 40, 40, 40],
      sessionMinutes: 10
    });
    results.lowerCapacityWindow = earlier;
    results.higherCapacityWindow = later;
    assert.equal(earlier.budget.historicalMedianMs, 20 * minute);
    assert.equal(earlier.workloadEnvelope.capacityAnchorMs, 20 * minute);
    assert.equal(earlier.budget.suggestedStudyMs, 28 * minute);
    assert.equal(earlier.budget.capacitySuggestedStudyMs, 28 * minute);
    assert.equal(earlier.workloadEnvelope.recommendedTargetMs, 28 * minute);
    assert.equal(earlier.workloadEnvelope.optionalStretchMs, 0);
    assert.equal(earlier.dailyStudyBudgetMs, 28 * minute);
    assert.equal(earlier.estimatedStudyMs, 20 * minute);
    assert.equal(later.budget.historicalMedianMs, 40 * minute);
    assert.equal(later.workloadEnvelope.capacityAnchorMs, 40 * minute);
    assert.equal(later.budget.suggestedStudyMs, 44 * minute);
    assert.equal(later.budget.capacitySuggestedStudyMs, 44 * minute);
    assert.equal(later.workloadEnvelope.recommendedTargetMs, 44 * minute);
    assert.equal(later.workloadEnvelope.optionalStretchMs, 6 * minute);
    assert.equal(later.workloadEnvelope.optionalStretchTargetMs, 50 * minute);
    assert.equal(later.dailyStudyBudgetMs, 44 * minute);
    assert.equal(later.estimatedStudyMs, 40 * minute);
    assert.ok(later.workloadEnvelope.recommendedTargetMs >
      earlier.workloadEnvelope.recommendedTargetMs);
    assert.ok(later.dailyStudyBudgetMs > earlier.dailyStudyBudgetMs);
    assertHardInvariants(earlier, 60);
    assertHardInvariants(later, 60);
  });

  check("boom/bust history dampens stretch with the same centred history and availability", () => {
    const candidates = [1, 2, 3, 4, 5, 6].map((index) =>
      memory("boom-bust-" + index, 10, { importance: 2 })
    );
    const stable = plan({
      candidates,
      availabilityMinutes: 40,
      historicalMinutes: [30, 30, 30, 30],
      sessionMinutes: 10
    });
    const boomBust = plan({
      candidates,
      availabilityMinutes: 40,
      historicalMinutes: [10, 20, 40, 50],
      sessionMinutes: 10
    });
    results.stableCentredHistory = stable;
    results.boomBustHistory = boomBust;
    assert.equal(stable.budget.historicalMedianMs, 30 * minute);
    assert.equal(boomBust.budget.historicalMedianMs, 30 * minute);
    assert.equal(stable.budget.capacityVariabilityRatio, 0);
    assert.equal(boomBust.budget.capacityVariabilityRatio, 0.5);
    assert.equal(boomBust.budget.historicalMedianAbsoluteDeviationMs, 15 * minute);
    assert.equal(stable.budget.capacityStabilityFactor, 1);
    assert.equal(boomBust.budget.capacityStabilityFactor, 2 / 3);
    assert.equal(stable.budget.effectiveStretchRatio, 0.2);
    assert.equal(boomBust.budget.effectiveStretchRatio, 0.2 * (2 / 3));
    assert.equal(stable.budget.selfReportedAvailableMs, 40 * minute);
    assert.equal(boomBust.budget.selfReportedAvailableMs, 40 * minute);
    assert.equal(stable.workloadEnvelope.hardAvailableMs, 40 * minute);
    assert.equal(boomBust.workloadEnvelope.hardAvailableMs, 40 * minute);
    assert.equal(stable.workloadEnvelope.recommendedTargetMs, 32 * minute);
    assert.equal(boomBust.workloadEnvelope.recommendedTargetMs, 1880000);
    assert.equal(stable.workloadEnvelope.optionalStretchMs, 330000);
    assert.equal(boomBust.workloadEnvelope.optionalStretchMs, 240000);
    assert.equal(stable.workloadEnvelope.optionalStretchTargetMs, 2250000);
    assert.equal(boomBust.workloadEnvelope.optionalStretchTargetMs, 2120000);
    assert.equal(stable.budget.suggestedStudyMs, 32 * minute);
    assert.equal(boomBust.budget.suggestedStudyMs, 1880000);
    assert.ok(stable.workloadEnvelope.optionalStretchMs >
      boomBust.workloadEnvelope.optionalStretchMs);
    assert.ok(stable.workloadEnvelope.optionalStretchTargetMs >
      boomBust.workloadEnvelope.optionalStretchTargetMs);
    assert.ok(boomBust.workloadEnvelope.optionalStretchTargetMs <= 40 * minute);
    assertHardInvariants(stable, 40);
    assertHardInvariants(boomBust, 40);
  });

  check("no essential demand stays floorless while excess essential demand surfaces the exact unmet amount", () => {
    const noEssential = plan({
      candidates: [
        memory("discretionary-a", 15),
        memory("discretionary-b", 15)
      ],
      availabilityMinutes: 25,
      historicalMinutes: [20, 20, 20, 20],
      sessionMinutes: 10
    });
    const essentialBeyondAvailability = plan({
      candidates: [
        memory("essential-over-a", 20, {
          importance: 5,
          dueAt: now - 86400000,
          reviewCount: 1
        }),
        memory("essential-over-b", 15, {
          importance: 5,
          dueAt: now - 86400000,
          reviewCount: 2
        })
      ],
      availabilityMinutes: 25,
      historicalMinutes: [20, 20, 20, 20],
      sessionMinutes: 10
    });
    results.noEssentialDemand = noEssential;
    results.excessEssentialDemand = essentialBeyondAvailability;
    assert.equal(noEssential.essentialWorkPolicy.counts.essential, 0);
    assert.equal(noEssential.workloadEnvelope.essentialDemandMs, 0);
    assert.equal(noEssential.workloadEnvelope.essentialFloorMs, 0);
    assert.equal(noEssential.workloadEnvelope.unmetEssentialMs, 0);
    assert.deepEqual(noEssential.workloadEnvelope.essentialCandidateIds, []);
    assert.equal(noEssential.workloadEnvelope.recommendedTargetMs, 21 * minute);
    assert.equal(essentialBeyondAvailability.essentialWorkPolicy.counts.essential, 2);
    assert.equal(essentialBeyondAvailability.workloadEnvelope.essentialDemandMs, 35 * minute);
    assert.equal(essentialBeyondAvailability.workloadEnvelope.essentialFloorMs, 25 * minute);
    assert.equal(essentialBeyondAvailability.workloadEnvelope.unmetEssentialMs, 10 * minute);
    assert.equal(essentialBeyondAvailability.workloadEnvelope.recommendedTargetMs, 25 * minute);
    assert.equal(essentialBeyondAvailability.estimatedStudyMs, 20 * minute);
    assert.deepEqual(
      essentialBeyondAvailability.sessions.flatMap((session) => session.items.map((item) => item.id)),
      ["memory:essential-over-a"]
    );
    assert.deepEqual(
      essentialBeyondAvailability.deferred.map((item) => item.id),
      ["memory:essential-over-b"]
    );
    assert.ok(essentialBeyondAvailability.workloadEnvelope.reasons.some((reason) =>
      /unresolved conflict/.test(reason)
    ));
    assertHardInvariants(noEssential, 25);
    assertHardInvariants(essentialBeyondAvailability, 25);
  });

  check("unestimated essential work alone creates no timed session and no essential floor", () => {
    const result = plan({
      candidates: [
        memory("essential-without-time", null, {
          importance: 5,
          dueAt: now - 86400000,
          reviewCount: 1
        })
      ],
      availabilityMinutes: 30,
      historicalMinutes: [20, 20, 20, 20],
      sessionMinutes: 10
    });
    results.unestimatedEssentialOnly = result;
    assert.deepEqual(result.sessions, []);
    assert.deepEqual(scheduledItems(result), []);
    assert.deepEqual(result.deferred, []);
    assert.equal(result.candidateCounts.scheduledItems, 0);
    assert.equal(result.estimatedStudyMs, 0);
    assert.equal(result.workloadEnvelope.essentialDemandMs, 0);
    assert.equal(result.workloadEnvelope.essentialFloorMs, 0);
    assert.equal(result.workloadEnvelope.unmetEssentialMs, 0);
    assert.equal(result.workloadEnvelope.unestimatedEssentialCount, 1);
    assert.deepEqual(result.workloadEnvelope.unestimatedEssentialIds, [
      "memory:essential-without-time"
    ]);
    assert.equal(result.unestimated.length, 1);
    assert.equal(result.unestimated[0].id, "memory:essential-without-time");
    assert.equal(result.unestimated[0].essential, true);
    assertHardInvariants(result, 30);
  });

  check("low readiness reduces today's discretionary target without changing the essential floor or historical anchor", () => {
    const candidates = [
      memory("readiness-essential", 5, {
        importance: 5,
        dueAt: now - minute,
        reviewCount: 2
      }),
      memory("readiness-optional-a", 10, { importance: 2 }),
      memory("readiness-optional-b", 10, { importance: 2 }),
      memory("readiness-optional-c", 10, { importance: 2 }),
      memory("readiness-optional-d", 10, { importance: 2 })
    ];
    const baseline = plan({
      candidates,
      availabilityMinutes: 30,
      historicalMinutes: [20, 20, 20, 20],
      sessionMinutes: 10,
      readiness: "normal",
      allowOptionalStretch: true
    });
    const lowReadiness = plan({
      candidates,
      availabilityMinutes: 30,
      historicalMinutes: [20, 20, 20, 20],
      sessionMinutes: 10,
      readiness: "low",
      allowOptionalStretch: true
    });
    const stretchDeclined = plan({
      candidates,
      availabilityMinutes: 30,
      historicalMinutes: [20, 20, 20, 20],
      sessionMinutes: 10,
      readiness: "normal",
      allowOptionalStretch: false
    });
    results.readinessBaseline = baseline;
    results.readinessLow = lowReadiness;
    results.readinessStretchDeclined = stretchDeclined;
    assert.equal(baseline.workloadEnvelope.essentialFloorMs, 5 * minute);
    assert.equal(lowReadiness.workloadEnvelope.essentialFloorMs, 5 * minute);
    assert.equal(stretchDeclined.workloadEnvelope.essentialFloorMs, 5 * minute);
    assert.equal(baseline.workloadEnvelope.recommendedTargetMs, 22 * minute);
    assert.equal(baseline.dailyStudyBudgetMs, 22 * minute);
    assert.equal(lowReadiness.workloadEnvelope.capacityAnchorMs, 20 * minute);
    assert.equal(lowReadiness.workloadEnvelope.capacityTargetBeforeReadinessMs, 22 * minute);
    assert.equal(lowReadiness.workloadEnvelope.readinessTargetFactor, 0.8);
    assert.equal(lowReadiness.workloadEnvelope.recommendedTargetMs, Math.round(17.6 * minute));
    assert.equal(lowReadiness.dailyStudyBudgetMs, Math.round(17.6 * minute));
    assert.equal(stretchDeclined.workloadEnvelope.recommendedTargetMs, 22 * minute);
    assert.equal(stretchDeclined.dailyStudyBudgetMs, 22 * minute);
    assert.equal(baseline.workloadEnvelope.optionalStretchMs, 3 * minute);
    assert.equal(baseline.workloadEnvelope.optionalStretchTargetMs, 25 * minute);
    assert.equal(baseline.workloadEnvelope.optionalStretchAvailable, true);
    assert.equal(lowReadiness.workloadEnvelope.optionalStretchMs, 0);
    assert.equal(lowReadiness.workloadEnvelope.optionalStretchTargetMs, Math.round(17.6 * minute));
    assert.equal(lowReadiness.workloadEnvelope.optionalStretchAvailable, false);
    assert.ok(lowReadiness.workloadEnvelope.reasons.includes(
      "Optional stretch is withheld because learner readiness is low."
    ));
    assert.equal(stretchDeclined.workloadEnvelope.optionalStretchMs, 0);
    assert.equal(stretchDeclined.workloadEnvelope.optionalStretchTargetMs, 22 * minute);
    assert.equal(stretchDeclined.workloadEnvelope.optionalStretchAvailable, false);
    assert.ok(stretchDeclined.workloadEnvelope.reasons.includes(
      "Optional stretch was not requested by the caller."
    ));
    assertHardInvariants(baseline, 30);
    assertHardInvariants(lowReadiness, 30);
    assertHardInvariants(stretchDeclined, 30);
  });

  console.log("\nDaily workload scenario matrix: " + passed + " passed, " + failed + " failed.");
  console.log("Matrix records " + Object.keys(results).length + " scenario outputs for inspection.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
