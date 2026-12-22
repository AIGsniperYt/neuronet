import assert from "node:assert/strict";
import {
  MEMORY_RETENTION_MODEL_VERSION,
  buildMemoryRecallObservations,
  fitExponentialRecallModel,
  predictMemoryRecallProbability,
  fitExponentialRecallPosterior,
  predictMemoryRecallPosterior
} from "../src/tools/retentionPredictionModel.js";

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

const day = 86400000;
function evidence(id, targetId, grade, occurredAt, kind = "card") {
  return {
    id,
    occurredAt,
    sessionId: "session-" + id,
    target: { kind, id: targetId },
    outcome: { grade },
    context: { subjectId: "biology", studyMode: "retrieval" }
  };
}

function exampleHistory(targetId, offset = 0, kind = "card") {
  return [
    evidence(targetId + "-a", targetId, "easy", offset + 1000, kind),
    evidence(targetId + "-b", targetId, "easy", offset + day + 1000, kind),
    evidence(targetId + "-c", targetId, "didnt_know", offset + 3 * day + 1000, kind),
    evidence(targetId + "-d", targetId, "easy", offset + 10 * day + 1000, kind),
    evidence(targetId + "-e", targetId, "easy", offset + 11 * day + 1000, kind)
  ];
}

export async function run() {
  check("observation extraction distinguishes right-censored recall and interval-censored forgetting", () => {
    const rows = [
      evidence("a", "card-a", "easy", 1000),
      evidence("b", "card-a", "easy", 11000),
      evidence("c", "card-a", "didnt_know", 26000),
      evidence("d", "card-a", "didnt_know", 31000),
      evidence("e", "card-a", "easy", 41000),
      evidence("f", "card-a", "easy", 56000),
      evidence("g", "card-a", "kinda", 71000)
    ];
    const result = buildMemoryRecallObservations(rows);
    assert.equal(result.observationCount, 4);
    assert.deepEqual(result.observations.map((row) => row.type), [
      "right-censored",
      "interval-censored-failure",
      "right-censored",
      "interval-censored-failure"
    ]);
    assert.deepEqual(result.observations.map((row) =>
      row.type === "right-censored" ? row.durationMs : row.upperBoundMs
    ), [10000, 15000, 15000, 15000]);
    assert.equal(result.observations[3].weight, 0.5);
    assert.equal(result.observations[3].failureGrade, "kinda");
    assert.equal(result.exclusions.repeatedFailureInSameInterval, 1);
  });

  check("first failure before a confident-retrieval anchor is not treated as forgetting-time evidence", () => {
    const result = buildMemoryRecallObservations([
      evidence("first-fail", "card-a", "didnt_know", 1000),
      evidence("first-partial", "card-a", "kinda", 2000),
      evidence("first-success", "card-a", "easy", 3000)
    ]);
    assert.equal(result.observationCount, 0);
    assert.equal(result.exclusions.noPriorConfidentRetrieval, 2);
  });

  check("an easy retrieval after a failure starts a new interval rather than censoring across the failure", () => {
    const result = buildMemoryRecallObservations([
      evidence("anchor", "card-a", "easy", 1000),
      evidence("failure", "card-a", "didnt_know", 11000),
      evidence("recovered", "card-a", "easy", 21000),
      evidence("success-next", "card-a", "easy", 31000)
    ]);
    assert.equal(result.observationCount, 2);
    assert.equal(result.observations[0].type, "interval-censored-failure");
    assert.equal(result.observations[1].type, "right-censored");
    assert.equal(result.observations[1].durationMs, 10000);
  });

  check("different retrieval actions do not create a false continuous interval", () => {
    const rows = [
      evidence("retrieval-a", "card-context", "easy", 1000),
      evidence("retrieval-b", "card-context", "easy", day + 1000),
      {
        ...evidence("blurt-failure", "card-context", "didnt_know", 2 * day + 1000),
        action: { type: "blurt-recall" }
      },
      evidence("retrieval-c", "card-context", "easy", 3 * day + 1000)
    ];
    const result = buildMemoryRecallObservations(rows);
    assert.equal(result.observations.length, 2);
    assert.ok(result.observations.every((row) => row.type === "right-censored"));
    assert.equal(result.exclusions.noPriorConfidentRetrieval, 1);
  });

  check("peer priors do not cross subject contexts when subject provenance exists", () => {
    const targetAnchor = evidence("target-anchor", "new-card", "easy", 11 * day);
    const chemistryPeer = exampleHistory("peer-card").map((record) => ({
      ...record,
      context: { ...record.context, subjectId: "chemistry" }
    }));
    const result = predictMemoryRecallProbability({
      target: { kind: "card", id: "new-card" },
      evidence: [targetAnchor, ...chemistryPeer],
      predictedAt: 12 * day,
      scheduledFor: 13 * day
    });
    assert.equal(result.available, false);
    assert.equal(result.reason, "insufficient-pooled-recall-and-failure-evidence");
    assert.equal(result.pooledObservationCount, 0);
  });

  check("exponential survival fitting requires both successful and failed interval evidence", () => {
    const successOnly = [
      { type: "right-censored", durationMs: day, weight: 1 },
      { type: "right-censored", durationMs: 2 * day, weight: 1 },
      { type: "right-censored", durationMs: 3 * day, weight: 1 }
    ];
    assert.equal(fitExponentialRecallModel(successOnly), null);
    const failureOnly = [
      { type: "interval-censored-failure", lowerBoundMs: 0, upperBoundMs: day, weight: 1 },
      { type: "interval-censored-failure", lowerBoundMs: 0, upperBoundMs: 2 * day, weight: 1 },
      { type: "interval-censored-failure", lowerBoundMs: 0, upperBoundMs: 3 * day, weight: 1 }
    ];
    assert.equal(fitExponentialRecallModel(failureOnly), null);
  });

  check("the fitted hazard and half-life are finite and have the expected units", () => {
    const observations = [
      ...[day, day, 2 * day, 1.5 * day].map((durationMs, index) => ({
        id: "success-" + index,
        type: "right-censored", durationMs, weight: 1
      })),
      ...[0.8 * day, 1.2 * day, 1.8 * day, 2.2 * day].map((upperBoundMs, index) => ({
        id: "failure-" + index,
        type: "interval-censored-failure", lowerBoundMs: 0, upperBoundMs, weight: 1
      }))
    ];
    const model = fitExponentialRecallModel(observations);
    assert.ok(model);
    assert.equal(model.modelVersion, MEMORY_RETENTION_MODEL_VERSION);
    assert.equal(model.distribution, "exponential");
    assert.ok(model.ratePerMs > 0 && Number.isFinite(model.ratePerMs));
    assert.ok(model.halfLifeMs > 0 && Number.isFinite(model.halfLifeMs));
    assert.equal(model.rightCensoredCount, 4);
    assert.equal(model.intervalFailureCount, 4);
    assert.deepEqual(model.observationReferences, [
      "success-0", "success-1", "success-2", "success-3",
      "failure-0", "failure-1", "failure-2", "failure-3"
    ]);
    assert.ok(Math.abs(model.halfLifeMs - Math.log(2) / model.ratePerMs) < 1e-6);
  });

  check("a pooled hazard regularises sparse target evidence without discarding it", () => {
    const pooled = fitExponentialRecallModel([
      { id: "pooled-success-a", type: "right-censored", durationMs: day, weight: 1 },
      { id: "pooled-success-b", type: "right-censored", durationMs: 2 * day, weight: 1 },
      { id: "pooled-failure-a", type: "interval-censored-failure", lowerBoundMs: 0, upperBoundMs: day, weight: 1 },
      { id: "pooled-failure-b", type: "interval-censored-failure", lowerBoundMs: 0, upperBoundMs: 1.5 * day, weight: 1 }
    ]);
    const target = fitExponentialRecallModel([
      { id: "target-sparse-success", type: "right-censored", durationMs: 8 * day, weight: 1 }
    ], { priorModel: pooled });
    assert.ok(target);
    assert.equal(target.fitScope, "target-shrunk-to-pooled");
    assert.equal(target.observationCount, 1);
    assert.equal(target.priorRatePerMs, pooled.ratePerMs);
    assert.ok(target.ratePerMs > 0);
    assert.deepEqual(target.observationReferences, ["target-sparse-success"]);
    assert.deepEqual(target.priorObservationReferences, [
      "pooled-success-a", "pooled-success-b", "pooled-failure-a", "pooled-failure-b"
    ]);
  });

  check("a forecast uses only evidence available by predictedAt and falls with a longer horizon", () => {
    const history = [
      ...exampleHistory("card-a"),
      evidence("future-failure", "card-a", "didnt_know", 14 * day + 1000)
    ];
    const predictedAt = 12 * day + 1000;
    const near = predictMemoryRecallProbability({
      target: { kind: "card", id: "card-a" },
      evidence: history,
      predictedAt,
      scheduledFor: predictedAt + day
    });
    const far = predictMemoryRecallProbability({
      target: { kind: "card", id: "card-a" },
      evidence: history,
      predictedAt,
      scheduledFor: predictedAt + 2 * day
    });
    assert.equal(near.available, true);
    assert.equal(far.available, true);
    assert.ok(near.predictedRecallProbability > far.predictedRecallProbability);
    assert.ok(near.predictedRecallProbability > 0 && near.predictedRecallProbability < 1);
    assert.ok(!near.evidenceReferences.includes("future-failure"));
    assert.equal(near.assumptions.futureEvidenceExcludedAtForecastTime, true);
    assert.ok(near.halfLifeMs > 0);
  });

  check("an internal interval multiplier changes forecasts without changing the fitted base hazard", () => {
    const history = exampleHistory("card-calibrated");
    const predictedAt = 12 * day;
    const base = predictMemoryRecallProbability({
      target: { kind: "card", id: "card-calibrated" },
      evidence: history,
      predictedAt,
      scheduledFor: 14 * day,
      intervalMultiplier: 1
    });
    const lengthened = predictMemoryRecallProbability({
      target: { kind: "card", id: "card-calibrated" },
      evidence: history,
      predictedAt,
      scheduledFor: 14 * day,
      intervalMultiplier: 1.5
    });
    const shortened = predictMemoryRecallProbability({
      target: { kind: "card", id: "card-calibrated" },
      evidence: history,
      predictedAt,
      scheduledFor: 14 * day,
      intervalMultiplier: 0.75
    });
    assert.equal(lengthened.baseRatePerMs, base.baseRatePerMs);
    assert.equal(shortened.baseRatePerMs, base.baseRatePerMs);
    assert.ok(lengthened.predictedRecallProbability > base.predictedRecallProbability);
    assert.ok(base.predictedRecallProbability > shortened.predictedRecallProbability);
    assert.equal(lengthened.assumptions.doesNotModifyLiveMemorySrs, true);
  });

  check("a target without enough local history can use evidence from other targets of the same kind", () => {
    const targetHistory = evidence("new-card-anchor", "new-card", "easy", 11 * day);
    const peerHistory = exampleHistory("peer-card", 0);
    const result = predictMemoryRecallProbability({
      target: { kind: "card", id: "new-card" },
      evidence: [targetHistory, ...peerHistory],
      predictedAt: 12 * day,
      scheduledFor: 13 * day
    });
    assert.equal(result.available, true);
    assert.equal(result.fitScope, "pooled-prior");
    assert.ok(result.modelObservationReferences.length > 0);
    assert.ok(result.evidenceReferences.includes("new-card-anchor"));
  });

  check("fitted forecasts retain exact model-observation and source-evidence references", () => {
    const history = exampleHistory("card-provenance");
    const bundle = buildMemoryRecallObservations(history);
    const result = predictMemoryRecallProbability({
      target: { kind: "card", id: "card-provenance" },
      evidence: history,
      predictedAt: 12 * day,
      scheduledFor: 13 * day
    });
    assert.equal(result.available, true);
    assert.deepEqual(result.modelObservationReferences, bundle.observations.map(row => row.id));
    assert.ok(result.modelObservationReferences.every(Boolean));
    assert.ok(result.evidenceReferences.includes("card-provenance-e"));
    assert.ok(result.evidenceReferences.includes("card-provenance-c"));
  });

  check("an absent confident anchor returns unavailable rather than an invented probability", () => {
    const result = predictMemoryRecallProbability({
      target: { kind: "card", id: "card-a" },
      evidence: exampleHistory("peer-card"),
      predictedAt: 12 * day,
      scheduledFor: 13 * day
    });
    assert.equal(result.available, false);
    assert.equal(result.reason, "no-confident-retrieval-anchor");
  });

  check("an under-evidenced history does not fabricate a pooled forecast", () => {
    const result = predictMemoryRecallProbability({
      target: { kind: "card", id: "card-a" },
      evidence: [
        evidence("first", "card-a", "easy", 1000),
        evidence("second", "card-a", "didnt_know", day + 1000)
      ],
      predictedAt: day + 1000,
      scheduledFor: 2 * day
    });
    assert.equal(result.available, false);
    assert.equal(result.reason, "insufficient-pooled-recall-and-failure-evidence");
  });

  check("normalized-grid posterior reports a central credible recall interval", () => {
    const history = exampleHistory("posterior-card");
    const forecast = predictMemoryRecallPosterior({
      target: { kind: "card", id: "posterior-card" },
      evidence: history,
      predictedAt: 12 * day,
      scheduledFor: 14 * day
    });
    assert.equal(forecast.available, true);
    assert.equal(forecast.policyVersion, 1);
    assert.equal(forecast.posteriorGrid.points, 320);
    assert.equal(forecast.posteriorGrid.spacing, "evenly-spaced-log-rate");
    assert.ok(forecast.recallProbabilityP10 <= forecast.meanRecallProbability);
    assert.ok(forecast.meanRecallProbability <= forecast.recallProbabilityP90);
    assert.ok(forecast.recallProbabilityP10 >= 0 && forecast.recallProbabilityP90 <= 1);
    assert.ok(forecast.evidenceReferences.includes("posterior-card-e"));
  });

  check("posterior fitting abstains without both evidence types and the minimum effective count", () => {
    assert.equal(fitExponentialRecallPosterior([
      { type: "right-censored", durationMs: day, weight: 1 },
      { type: "interval-censored-failure", lowerBoundMs: 0, upperBoundMs: day, weight: 1 }
    ]), null);
    const posterior = fitExponentialRecallPosterior([
      { type: "right-censored", durationMs: day, weight: 1 },
      { type: "right-censored", durationMs: 2 * day, weight: 1 },
      { type: "interval-censored-failure", lowerBoundMs: 0, upperBoundMs: 1.5 * day, weight: 1 }
    ]);
    assert.ok(posterior);
    const total = posterior._grid.reduce((sum, row) => sum + row.weight, 0);
    assert.ok(Math.abs(total - 1) < 1e-12);
  });

  check("posterior grid, prior width, evidence threshold and partial weight are policy-fixed", () => {
    const history = exampleHistory("fixed-posterior-policy");
    const baseline = predictMemoryRecallPosterior({
      target: { kind: "card", id: "fixed-posterior-policy" },
      evidence: history,
      predictedAt: 12 * day,
      scheduledFor: 14 * day
    });
    const overridden = predictMemoryRecallPosterior({
      target: { kind: "card", id: "fixed-posterior-policy" },
      evidence: history,
      predictedAt: 12 * day,
      scheduledFor: 14 * day,
      options: { gridPoints: 80, refinementIterations: 20, minimumPooledEffectiveObservations: 1, priorLogSigma: 10, partialRecallWeight: 1 }
    });
    assert.deepEqual(overridden, baseline);
    assert.equal(fitExponentialRecallPosterior([
      { type: "right-censored", durationMs: day, weight: 1 },
      { type: "interval-censored-failure", lowerBoundMs: 0, upperBoundMs: day, weight: 1 }
    ], { minimumPooledEffectiveObservations: 1 }), null);
  });

  check("an item with only a confident anchor uses a qualified same-context peer prior", () => {
    const targetAnchor = evidence("posterior-target-anchor", "posterior-new", "easy", 11 * day);
    const forecast = predictMemoryRecallPosterior({
      target: { kind: "card", id: "posterior-new" },
      evidence: [targetAnchor, ...exampleHistory("posterior-peer")],
      predictedAt: 12 * day,
      scheduledFor: 13 * day
    });
    assert.equal(forecast.available, true);
    assert.equal(forecast.fitScope, "pooled-prior");
    assert.ok(forecast.pooledObservationCount >= 3);
    assert.ok(forecast.recallProbabilityP10 <= forecast.recallProbabilityP90);
  });

  check("posterior peer evidence never crosses an explicit subject boundary", () => {
    const anchor = { ...evidence("posterior-target", "posterior-isolated", "easy", 11 * day), context: { subjectId: "chemistry" } };
    const biology = exampleHistory("posterior-biology").map((row) => ({
      ...row,
      context: { ...row.context, subjectId: "biology" }
    }));
    const forecast = predictMemoryRecallPosterior({
      target: { kind: "card", id: "posterior-isolated" },
      evidence: [anchor, ...biology],
      predictedAt: 12 * day,
      scheduledFor: 13 * day
    });
    assert.equal(forecast.available, false);
    assert.equal(forecast.reason, "insufficient-target-and-pooled-recall-evidence");
  });

  console.log("\nRetention prediction model tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
