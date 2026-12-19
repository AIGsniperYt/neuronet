import assert from "node:assert/strict";
import {
  DEFAULT_DAILY_WORKLOAD_ENVELOPE_SETTINGS,
  resolveDailyWorkloadEnvelope
} from "../src/tools/dailyWorkloadEnvelopePolicy.js";

const minute = 60_000;
const capacityBudget = {
  selfReportedAvailableMs: 10 * minute,
  historicalMedianMs: 8 * minute,
  historyDays: 6,
  suggestedStudyMs: 8.4 * minute,
  basis: "reported-availability-with-observed-capacity",
  confidence: "historical"
};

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

function candidate(id, durationMs, overrides = {}) {
  return { id, estimatedDurationMs: durationMs, ...overrides };
}

export async function run() {
  check("recommended target, essential floor and optional stretch remain separate", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget,
      candidates: [
        candidate("unfinished", 1.5 * minute, { futureObligation: true }),
        candidate("due-recommended", 5 * minute),
        candidate("extra-practice", 6 * minute)
      ]
    });
    assert.equal(result.hardAvailableMs, 10 * minute);
    assert.equal(result.capacityAnchorMs, 8 * minute);
    assert.equal(result.essentialDemandMs, 1.5 * minute);
    assert.equal(result.essentialFloorMs, 1.5 * minute);
    assert.equal(result.unmetEssentialMs, 0);
    assert.equal(result.recommendedTargetMs, 8.4 * minute);
    assert.equal(result.optionalStretchMs, 1.6 * minute);
    assert.equal(result.optionalStretchTargetMs, 10 * minute);
    assert.equal(result.optionalStretchAvailable, true);
    assert.equal(result.marginalCapacityFactorAtStretch, 0.8);
    assert.match(result.note, /must not be added to the plan/);
  });

  check("observed capacity variability dampens optional stretch without changing hard availability", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget: {
        ...capacityBudget,
        capacityVariabilityRatio: 0.5,
        capacityStabilityFactor: 2 / 3
      },
      candidates: [
        candidate("unfinished", 1.5 * minute, { futureObligation: true }),
        candidate("due-recommended", 5 * minute),
        candidate("extra-practice", 6 * minute)
      ]
    });
    assert.equal(result.capacityVariabilityRatio, 0.5);
    assert.equal(result.capacityStabilityFactor, 2 / 3);
    assert.equal(result.capacityStabilityAdjustmentApplied, true);
    assert.equal(result.hardAvailableMs, 10 * minute);
    assert.equal(result.capacityAnchorMs, 8 * minute);
    assert.equal(result.recommendedTargetMs, 8.4 * minute);
    assert.equal(result.optionalStretchMs, Math.round(8 * minute * 0.2 * 2 / 3));
    assert.ok(result.optionalStretchMs < 1.6 * minute);
    assert.ok(result.reasons.some((reason) => /damped by a stability factor/.test(reason)));
  });

  check("essential work raises the recommended target above the capacity anchor when needed", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget: {
        ...capacityBudget,
        selfReportedAvailableMs: 10 * minute,
        suggestedStudyMs: 8.4 * minute
      },
      candidates: [
        candidate("essential-deadline", 9 * minute, { essential: true }),
        candidate("optional", 1 * minute)
      ]
    });
    assert.equal(result.essentialFloorMs, 9 * minute);
    assert.equal(result.recommendedTargetMs, 9 * minute);
    assert.equal(result.unmetEssentialMs, 0);
    assert.equal(result.marginalCapacityFactorAtRecommended, 8 / 9);
    assert.equal(result.optionalStretchMs, 1 * minute);
    assert.equal(result.optionalStretchTargetMs, 10 * minute);
  });

  check("essential work beyond hard availability is exposed as a conflict rather than hidden", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget: {
        ...capacityBudget,
        selfReportedAvailableMs: 10 * minute,
        suggestedStudyMs: 8.4 * minute
      },
      candidates: [
        candidate("essential-one", 7 * minute, { essential: true }),
        candidate("essential-two", 5 * minute, { futureObligation: true })
      ]
    });
    assert.equal(result.essentialDemandMs, 12 * minute);
    assert.equal(result.essentialFloorMs, 10 * minute);
    assert.equal(result.unmetEssentialMs, 2 * minute);
    assert.equal(result.recommendedTargetMs, 10 * minute);
    assert.equal(result.optionalStretchMs, 0);
  });

  check("optional stretch is withheld without enough observed days", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget: {
        selfReportedAvailableMs: 10 * minute,
        historicalMedianMs: 8 * minute,
        historyDays: 2,
        suggestedStudyMs: 10 * minute,
        basis: "self-reported-availability"
      },
      candidates: [candidate("work", 12 * minute)]
    });
    assert.equal(result.hasReliableHistory, false);
    assert.equal(result.optionalStretchMs, 0);
    assert.equal(result.optionalStretchAvailable, false);
    assert.ok(result.reasons.some((reason) => /not enough observed days/.test(reason)));
  });

  check("low readiness reduces today's target but never lowers the essential floor", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget,
      readiness: "low",
      candidates: [
        candidate("essential", 2 * minute, { essential: true }),
        candidate("optional", 12 * minute)
      ]
    });
    assert.equal(result.capacityAnchorMs, 8 * minute);
    assert.equal(result.capacityTargetBeforeReadinessMs, 8.4 * minute);
    assert.equal(result.readinessTargetFactor, 0.8);
    assert.equal(result.readinessAdjustedCapacityTargetMs, Math.round(6.72 * minute));
    assert.equal(result.essentialFloorMs, 2 * minute);
    assert.equal(result.recommendedTargetMs, Math.round(6.72 * minute));
    assert.equal(result.optionalStretchMs, 0);
    assert.ok(result.reasons.some((reason) => /scales the discretionary target to 80%/.test(reason)));
    assert.ok(result.reasons.some((reason) => /readiness is low/.test(reason)));
  });

  check("optional stretch is withheld when the hard availability limit is unknown", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget: {
        selfReportedAvailableMs: null,
        historicalMedianMs: 8 * minute,
        historyDays: 6,
        suggestedStudyMs: 8 * minute,
        basis: "observed-capacity"
      },
      candidates: [candidate("work", 12 * minute)]
    });
    assert.equal(result.hardAvailableMs, null);
    assert.equal(result.optionalStretchMs, 0);
    assert.ok(result.reasons.some((reason) => /hard availability limit/.test(reason)));
  });

  check("the optional stretch suggestion is not calculated when the learner has not requested it", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget,
      allowOptionalStretch: false,
      candidates: [candidate("work", 12 * minute)]
    });
    assert.equal(result.optionalStretchMs, 0);
    assert.equal(result.recommendedTargetMs, 8.4 * minute);
    assert.ok(result.reasons.some((reason) => /not requested/.test(reason)));
  });

  check("marginal efficiency setting limits stretch independently of the hard time limit", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget,
      settings: { minimumStretchEfficiencyFactor: 0.9 },
      candidates: [candidate("work", 12 * minute)]
    });
    assert.equal(
      result.optionalStretchMs,
      Math.round(8 * minute * (1 / 0.9 - 1) - 0.4 * minute)
    );
    assert.ok(result.marginalCapacityFactorAtStretch >= 0.9 - 1e-9);
    assert.ok(result.optionalStretchTargetMs <= result.hardAvailableMs);
  });

  check("the envelope does not invent extra work when candidate demand is below target", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget,
      candidates: [candidate("short-day-work", 2 * minute)]
    });
    assert.equal(result.recommendedTargetMs, 8.4 * minute);
    assert.equal(result.totalCandidateDemandMs, 2 * minute);
    assert.equal(result.remainingUsefulDemandMs, 0);
    assert.equal(result.optionalStretchMs, 0);
  });

  check("unestimated items remain unknown and are not counted as minutes", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget,
      candidates: [
        candidate("estimated", 2 * minute),
        { id: "unestimated", estimatedDurationMs: null, futureObligation: true }
      ]
    });
    assert.equal(result.totalCandidateDemandMs, 2 * minute);
    assert.equal(result.unestimatedCandidateCount, 1);
    assert.equal(result.unestimatedEssentialCount, 1);
    assert.deepEqual(result.unestimatedEssentialIds, ["unestimated"]);
    assert.equal(result.essentialDemandMs, 0);
  });

  check("an essential item can be represented by either an explicit essential flag or an unfinished obligation", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget,
      candidates: [
        candidate("explicit-essential", minute, { essential: true }),
        candidate("unfinished", 2 * minute, { futureObligation: true }),
        candidate("ordinary", 5 * minute)
      ]
    });
    assert.deepEqual(result.essentialCandidateIds.sort(), ["explicit-essential", "unfinished"]);
    assert.equal(result.essentialDemandMs, 3 * minute);
  });

  check("the same inputs produce the same envelope", () => {
    const input = {
      capacityBudget,
      candidates: [
        candidate("future", 2 * minute, { futureObligation: true }),
        candidate("optional", 7 * minute)
      ]
    };
    const first = resolveDailyWorkloadEnvelope(input);
    const second = resolveDailyWorkloadEnvelope({
      capacityBudget: { ...input.capacityBudget },
      candidates: [...input.candidates].reverse()
    });
    assert.deepEqual(first, second);
  });

  check("duplicate IDs and invalid thresholds are rejected", () => {
    assert.throws(() => resolveDailyWorkloadEnvelope({
      capacityBudget,
      candidates: [candidate("duplicate", minute), candidate("duplicate", minute)]
    }), /Duplicate workload candidate ID/);
    assert.throws(() => resolveDailyWorkloadEnvelope({
      capacityBudget,
      candidates: [],
      settings: { minimumStretchEfficiencyFactor: 0 }
    }), /above zero/);
    assert.throws(() => resolveDailyWorkloadEnvelope({
      capacityBudget,
      candidates: [],
      settings: { maximumStretchCapacityRatio: 2 }
    }), /between zero and one/);
    assert.throws(() => resolveDailyWorkloadEnvelope({
      capacityBudget,
      candidates: [],
      settings: { lowReadinessTargetFactor: 0 }
    }), /above zero and at most one/);

    assert.throws(() => resolveDailyWorkloadEnvelope({
      capacityBudget,
      candidates: [candidate(" ", minute)]
    }), /stable ID/);
    assert.throws(() => resolveDailyWorkloadEnvelope({
      capacityBudget,
      candidates: [null]
    }), /must be an object/);
    assert.throws(() => resolveDailyWorkloadEnvelope({
      capacityBudget,
      candidates: [],
      settings: { minHistoryDays: 0 }
    }), /positive integer/);
  });


  check("the exact minimum history boundary is enforced", () => {
    const belowMinimum = resolveDailyWorkloadEnvelope({
      capacityBudget: {
        selfReportedAvailableMs: 10 * minute,
        historicalMedianMs: 6 * minute,
        historyDays: 3,
        suggestedStudyMs: 6 * minute,
        basis: "reported-availability-with-thin-history"
      },
      candidates: [candidate("below-minimum-work", 20 * minute)]
    });
    const atMinimum = resolveDailyWorkloadEnvelope({
      capacityBudget: {
        selfReportedAvailableMs: 10 * minute,
        historicalMedianMs: 6 * minute,
        historyDays: 4,
        suggestedStudyMs: 6 * minute,
        basis: "reported-availability-with-minimum-history"
      },
      candidates: [candidate("minimum-history-work", 20 * minute)]
    });
    assert.equal(belowMinimum.hasReliableHistory, false);
    assert.equal(belowMinimum.optionalStretchMs, 0);
    assert.equal(atMinimum.hasReliableHistory, true);
    assert.equal(atMinimum.capacityAnchorMs, 6 * minute);
    assert.equal(atMinimum.optionalStretchMs, 1.2 * minute);
  });

  check("zero availability fails closed instead of falling back to historical capacity", () => {
    assert.throws(() => resolveDailyWorkloadEnvelope({
      capacityBudget: {
        selfReportedAvailableMs: 0,
        historicalMedianMs: 8 * minute,
        historyDays: 6,
        suggestedStudyMs: 0,
        basis: "explicit-zero-availability"
      },
      candidates: [candidate("must-not-be-scheduled", 2 * minute, { essential: true })]
    }), /positive observed capacity or reported availability/);
  });

  check("invalid reported availability is not accepted as a hard ceiling", () => {
    for (const invalidAvailability of [-1, Number.NaN, "not-a-number"]) {
      const result = resolveDailyWorkloadEnvelope({
        capacityBudget: {
          selfReportedAvailableMs: invalidAvailability,
          historicalMedianMs: null,
          historyDays: 0,
          suggestedStudyMs: 8 * minute,
          basis: "provisional-fallback"
        },
        candidates: [candidate("fallback-work", 12 * minute)]
      });
      assert.equal(result.hardAvailableMs, null);
      assert.equal(result.capacityAnchorMs, 8 * minute);
      assert.equal(result.recommendedTargetMs, 8 * minute);
      assert.equal(result.optionalStretchMs, 0);
    }
  });

  check("fractional millisecond inputs use deterministic rounding at the envelope boundary", () => {
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget: {
        selfReportedAvailableMs: 10_000.5,
        historicalMedianMs: 8_000.49,
        historyDays: 6,
        suggestedStudyMs: 8_400.49,
        capacityVariabilityRatio: 0,
        capacityStabilityFactor: 1,
        basis: "observed-capacity"
      },
      candidates: [
        candidate("fractional-essential", 1_500.4, { essential: true }),
        candidate("fractional-practice", 9_000.6)
      ]
    });
    assert.equal(result.capacityAnchorMs, 8_000);
    assert.equal(result.essentialFloorMs, 1_500);
    assert.equal(result.recommendedTargetMs, 8_400);
    assert.equal(result.optionalStretchMs, 1_600);
    assert.equal(result.optionalStretchTargetMs, 10_000);
    assert.ok(result.optionalStretchTargetMs <= result.hardAvailableMs);
  });

  check("extreme finite workload inputs keep every numeric output finite and non-negative", () => {
    const maximum = Number.MAX_SAFE_INTEGER;
    const result = resolveDailyWorkloadEnvelope({
      capacityBudget: {
        selfReportedAvailableMs: maximum,
        historicalMedianMs: maximum / 2,
        historyDays: 6,
        suggestedStudyMs: maximum * 0.6,
        capacityVariabilityRatio: 0,
        capacityStabilityFactor: 1,
        basis: "extreme-valid-capacity"
      },
      candidates: [
        candidate("extreme-essential", maximum * 0.25, { essential: true }),
        candidate("extreme-discretionary", maximum * 0.75)
      ]
    });
    for (const [key, value] of Object.entries(result)) {
      if (typeof value === "number") {
        assert.ok(Number.isFinite(value), key + " must remain finite");
        assert.ok(value >= 0, key + " must remain non-negative");
      }
    }
    assert.ok(result.essentialFloorMs <= result.hardAvailableMs);
    assert.ok(result.recommendedTargetMs <= result.hardAvailableMs);
    assert.ok(result.optionalStretchTargetMs <= result.hardAvailableMs);
  });

  console.log("\nDaily workload envelope tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
