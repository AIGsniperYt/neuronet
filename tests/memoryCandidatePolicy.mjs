import assert from "node:assert/strict";
import { buildMemoryReviewCandidates } from "../src/tools/memoryCandidatePolicy.js";
import { processMemoryRetentionAttempt } from "../src/tools/retentionSessionAdapter.js";
import {
  createRetentionCalibrationState,
  createRetentionPrediction
} from "../src/tools/retentionCalibrationPolicy.js";
import { rebuildRetentionCalibrationStates } from "../src/tools/retentionCalibrationHistory.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

function retentionHistory(targetId) {
  const day = 86400000;
  const row = (suffix, grade, occurredAt) => ({
    id: targetId + "-" + suffix,
    occurredAt,
    sessionId: "session-" + targetId + "-" + suffix,
    target: { kind: "card", id: targetId },
    action: { type: "retrieval" },
    outcome: { grade },
    context: { subjectId: "biology", studyMode: "retrieval" }
  });
  return [
    row("a", "easy", 1000),
    row("b", "easy", day + 1000),
    row("c", "didnt_know", 3 * day + 1000),
    row("d", "easy", 10 * day + 1000),
    row("e", "easy", 11 * day + 1000)
  ];
}

export async function run() {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.parse("2026-12-14T12:00:00Z");

  check("due cards reuse existing S/D/U priority and observed session pace", () => {
    const cards = [
      {
        id: "card-old-weak",
        objectiveIds: ["osmosis", "water-potential", "osmosis"],
        priority: 5,
        meta: {
          nextReview: now - 8 * day,
          U: 0.9,
          S: 0.5,
          D: 3,
          reviewCount: 2,
          recentGrades: ["didnt_know"]
        }
      },
      {
        id: "card-recent-stable",
        priority: 2,
        meta: {
          nextReview: now - 1000,
          U: 0.1,
          S: 20,
          D: 1,
          reviewCount: 8,
          easyStreak: 4,
          recentGrades: ["easy", "easy", "easy"]
        }
      }
    ];
    const etaHistory = [{ actualMs: 60000, graded: 6 }];
    const before = JSON.stringify(cards);
    const result = buildMemoryReviewCandidates({
      cards,
      now,
      etaHistory,
      evidence: [{
        id: "memory-evidence-old-weak",
        occurredAt: now - day,
        target: { kind: "card", id: "card-old-weak" },
        outcome: { grade: "didnt_know" },
        provenance: { modelVersion: "memory-srs-current" }
      }]
    });
    assert.equal(JSON.stringify(cards), before, "candidate construction must be read-only");
    assert.deepEqual(result.candidates.map((item) => item.id), ["card-old-weak", "card-recent-stable"]);
    assert.equal(result.candidates[0].priorityScore > result.candidates[1].priorityScore, true);
    assert.equal(result.candidates[0].estimatedDurationMs, 10000);
    assert.equal(result.candidates[0].durationSource, "observed-session-pace");
    assert.deepEqual(result.candidates[0].objectiveIds, ["osmosis", "water-potential"]);
    assert.deepEqual(result.candidates[0].actionIds, [
      "retrieval:memory:card:card-old-weak:" + (now - 8 * day)
    ]);
    assert.equal(result.candidates[0].decisionInputs.model, "memory-priority");
    assert.equal(result.candidates[0].decisionInputs.overdueDays, 8);
    assert.equal(result.candidates[0].decisionInputs.uncertainty, 0.9);
    assert.equal(result.candidates[0].decisionInputs.memoryStateSnapshot.U, 0.9);
    assert.equal(result.candidates[0].decisionInputs.memoryStateSnapshot.reviewCount, 2);
    assert.equal(result.candidates[0].decisionInputs.phaseSettings.phaseThresholds.warmingReviews, 2);
    assert.equal(result.candidates[0].decisionInputs.evidenceReferences[0].id, "memory-evidence-old-weak");
    assert.equal(result.candidates[0].decisionInputs.evidenceReferences[0].grade, "didnt_know");
    assert.equal(result.candidates[0].decisionInputs.score, result.candidates[0].priorityScore);
    assert.ok(result.candidates[0].reasons.some((reason) => reason.code === "uncertainty"));
    assert.ok(Math.abs(result.candidates[0].reasons.reduce((sum, reason) => sum + reason.contribution, 0) -
      result.candidates[0].priorityScore) < 1e-10);
    assert.match(result.candidates[0].selectionReason, /8 days overdue/);
    assert.match(result.candidates[0].selectionReason, /high uncertainty/);
    assert.equal(result.counts.dueCards, 2);
  });

  check("retention forecasts remain auditable when priority weighting is disabled", () => {
    const retentionNow = 12 * day + 1000;
    const candidate = buildMemoryReviewCandidates({
      cards: [{ id: "audit-only-retention-card", subjectId: "biology", meta: {
        nextReview: retentionNow - 1000, U: 0.2, S: 5, D: 2, reviewCount: 5
      } }],
      now: retentionNow,
      retentionRiskWeight: 0,
      includeRetentionForecast: true
    }).candidates[0];
    assert.equal(candidate.decisionInputs.retentionForecast.available, false);
    assert.equal(candidate.decisionInputs.retentionForecast.reason, "no-confident-retrieval-anchor");
    assert.equal(candidate.decisionInputs.retentionRiskWeight, 0);
    assert.equal(candidate.decisionInputs.retentionRiskContribution, 0);
    assert.equal(candidate.priorityScore, candidate.decisionInputs.basePriorityScore);
    assert.equal(candidate.decisionInputs.retentionForecast.doesNotModifyLiveMemorySrs, true);
  });

  check("due Memory candidates carry explicit objective repair IDs until source evidence completes them", () => {
    const now = 10 * day;
    const failure = {
      id: "objective-failure",
      occurredAt: now - day,
      target: { kind: "card", id: "objective-card" },
      action: { type: "retrieval" },
      outcome: { grade: "didnt_know" },
      context: { objectiveIds: ["O7"] }
    };
    const card = {
      id: "objective-card",
      objectiveIds: ["O7"],
      meta: { nextReview: now - 1000, reviewCount: 1 }
    };
    const build = (evidence) => buildMemoryReviewCandidates({
      cards: [card], now, evidence, durationEstimateByItemId: { "objective-card": 60000 }
    }).candidates[0];
    const open = build([failure]);
    assert.deepEqual(open.objectiveIds, ["O7"]);
    assert.deepEqual(open.actionIds.sort(), [
      "repair:memory:objective-failure:O7",
      "retrieval:memory:card:objective-card:" + (now - 1000)
    ].sort());
    const completed = build([failure, {
      id: "objective-retest",
      occurredAt: now,
      target: { kind: "card", id: "objective-card" },
      action: { type: "retrieval" },
      outcome: { grade: "easy" },
      context: { objectiveIds: ["O7"] },
      completedActionIds: ["repair:memory:objective-failure:O7"]
    }]);
    assert.ok(!completed.actionIds.includes("repair:memory:objective-failure:O7"));
  });

  check("calibrated recall risk increases priority when the learned interval multiplier shortens", () => {
    const retentionNow = 12 * day + 1000;
    const cards = [{
      id: "risk-card",
      meta: { nextReview: retentionNow - 1000, U: 0.2, S: 5, D: 2, reviewCount: 5 }
    }];
    const evidence = retentionHistory("risk-card");
    const build = (intervalMultiplier) => buildMemoryReviewCandidates({
      cards,
      now: retentionNow,
      evidence,
      retentionRiskWeight: 15,
      retentionCalibrationStates: new Map([[
        "card:risk-card", { intervalMultiplier, effectiveObservationCount: 4 }
      ]])
    }).candidates[0];
    const shortened = build(0.5);
    const lengthened = build(2);
    assert.equal(shortened.decisionInputs.retentionForecast.available, true);
    assert.equal(shortened.decisionInputs.retentionForecast.intervalMultiplier, 0.5);
    assert.equal(shortened.decisionInputs.retentionForecast.doesNotModifyLiveMemorySrs, true);
    assert.ok(shortened.decisionInputs.retentionRiskContribution > 0);
    assert.ok(shortened.decisionInputs.retentionForecast.predictedRecallProbability <
      lengthened.decisionInputs.retentionForecast.predictedRecallProbability);
    assert.ok(shortened.priorityScore > lengthened.priorityScore);
    assert.ok(shortened.selectionReason.includes("Retention forecast predicts"));
  });

  check("a recorded retrieval outcome calibrates the next Scheduler-facing Memory priority", () => {
    const target = { kind: "card", id: "calibration-integration-card" };
    const subjectId = "biology";
    const evidence = retentionHistory(target.id);
    let calibrationState = createRetentionCalibrationState({ target });
    const calibrationEvents = [];
    let previousPrediction = createRetentionPrediction({
      id: "calibration-integration-pending-0",
      target,
      predictedRecallProbability: 0.9,
      predictedAt: 11 * day,
      scheduledFor: 12 * day,
      modelVersion: "memory-exponential-survival-v1",
      context: { subjectId },
      assumptions: { contextSubjectId: subjectId, contextActionType: "retrieval" }
    });
    previousPrediction.available = true;

    for (let index = 0; index < 3; index += 1) {
      const occurredAt = (12 + index) * day;
      const attempt = {
        id: "calibration-integration-attempt-" + index,
        sessionId: "calibration-integration-session-" + index,
        occurredAt,
        target,
        action: { type: "retrieval" },
        outcome: { grade: "didnt_know" },
        memoryAfter: { nextReview: occurredAt + day },
        context: { subjectId, studyMode: "retrieval" }
      };
      evidence.push(attempt);
      const transition = processMemoryRetentionAttempt({
        item: {
          id: "memory:" + target.id,
          targetId: target.id,
          activity: "memory",
          kind: "flashcard"
        },
        evidence: attempt,
        memoryEvidence: evidence,
        previousPrediction,
        calibrationState
      });
      assert.equal(transition.retentionEvaluation?.comparable, true);
      assert.equal(
        transition.retentionEvaluation?.predictionError,
        -previousPrediction.predictedRecallProbability
      );
      assert.ok(transition.retentionEvaluation.predictionError < 0,
        "a failed retrieval must show that recall was overestimated");
      calibrationEvents.push({
        type: "first-pass-outcome-recorded",
        at: occurredAt,
        retentionEvaluation: transition.retentionEvaluation,
        retentionCalibrationOptions: transition.retentionCalibrationOptions,
        retentionCalibrationUpdate: transition.retentionCalibrationUpdate
      });
      calibrationState = transition.calibrationState;
      previousPrediction = transition.retentionPrediction;
    }

    const replay = rebuildRetentionCalibrationStates([{ id: "calibration-integration-session", events: calibrationEvents }]);
    const schedulerCalibrationState = replay.states.get("card:" + target.id);
    assert.equal(replay.diagnostics.replayedEvaluations, 3);
    assert.equal(replay.diagnostics.snapshotMismatches.length, 0);
    assert.equal(schedulerCalibrationState.intervalMultiplier, calibrationState.intervalMultiplier);
    assert.equal(schedulerCalibrationState.effectiveObservationCount, calibrationState.effectiveObservationCount);
    assert.equal(calibrationState.effectiveObservationCount, 3);
    assert.ok(calibrationState.intervalMultiplier < 1,
      "repeated overestimated recall should shorten the forecast interval");

    const now = 16 * day;
    const cards = [{
      id: target.id,
      meta: { nextReview: now - 1000, U: 0.2, S: 5, D: 2, reviewCount: 5 }
    }];
    const baseline = buildMemoryReviewCandidates({
      cards,
      now,
      evidence,
      retentionRiskWeight: 15
    }).candidates[0];
    const calibrated = buildMemoryReviewCandidates({
      cards,
      now,
      evidence,
      retentionRiskWeight: 15,
      retentionCalibrationStates: new Map([["card:" + target.id, schedulerCalibrationState]])
    }).candidates[0];

    assert.equal(calibrated.decisionInputs.retentionForecast.available, true);
    assert.equal(calibrated.decisionInputs.retentionForecast.intervalMultiplier,
      schedulerCalibrationState.intervalMultiplier);
    assert.ok(calibrated.decisionInputs.retentionForecast.predictedRecallProbability <
      baseline.decisionInputs.retentionForecast.predictedRecallProbability);
    assert.ok(calibrated.decisionInputs.retentionRiskContribution >
      baseline.decisionInputs.retentionRiskContribution);
    assert.ok(calibrated.priorityScore > baseline.priorityScore);
    assert.equal(calibrated.decisionInputs.retentionForecast.doesNotModifyLiveMemorySrs, true);
  });

  check("unavailable retention forecasts leave native Memory priority unchanged", () => {
    const retentionNow = 12 * day + 1000;
    const result = buildMemoryReviewCandidates({
      cards: [{ id: "sparse-card", meta: { nextReview: retentionNow - 1000, U: 0.2 } }],
      now: retentionNow,
      evidence: [retentionHistory("sparse-card")[0]],
      retentionRiskWeight: 15
    });
    const candidate = result.candidates[0];
    assert.equal(candidate.decisionInputs.retentionForecast.available, false);
    assert.equal(candidate.decisionInputs.retentionRiskContribution, 0);
    assert.equal(candidate.priorityScore, candidate.decisionInputs.basePriorityScore);
    assert.equal(result.counts.retentionAdjustedCandidates, 0);
  });

  check("Memory candidates retain canonical Topic coverage for mixed-session balancing", () => {
    const result = buildMemoryReviewCandidates({
      cards: [{ id: "topic-card", topicIds: ["topic-b", "topic-a", "topic-a"], meta: {} }],
      now
    });
    assert.deepEqual(result.candidates[0].coverageTopicIds, ["topic-a", "topic-b"]);
  });

  check("new cards without a review date remain eligible and use the existing cold-start prior", () => {
    const result = buildMemoryReviewCandidates({
      cards: [{ id: "new-card", meta: {} }],
      now
    });
    assert.equal(result.candidates.length, 1);
    assert.equal(result.candidates[0].memoryPhase, "new");
    assert.equal(result.candidates[0].estimatedDurationMs, 9000);
    assert.equal(result.candidates[0].durationSource, "default-card-prior");
    assert.match(result.candidates[0].selectionReason, /Not yet reviewed/);
  });

  check("future reviews are excluded without changing their stored review dates", () => {
    const futureCard = {
      id: "future-card",
      meta: { nextReview: now + 3 * day, U: 0.9 }
    };
    const result = buildMemoryReviewCandidates({ cards: [futureCard], now });
    assert.equal(result.candidates.length, 0);
    assert.equal(result.counts.futureCards, 1);
    assert.equal(futureCard.meta.nextReview, now + 3 * day);
  });

  check("analysis items share the existing Memory urgency but need a suitable duration estimate", () => {
    const analyses = [
      {
        id: "analysis-1",
        priority: 4,
        meta: { nextReview: now - day, U: 0.7, reviewCount: 3 }
      },
      {
        id: "analysis-2",
        meta: { nextReview: now - day, U: 0.6, reviewCount: 2 }
      }
    ];
    const result = buildMemoryReviewCandidates({
      analyses,
      now,
      durationEstimateByItemId: { "analysis-1": 4 * 60 * 1000 }
    });
    assert.equal(result.counts.dueAnalyses, 2);
    assert.equal(result.candidates[0].id, "analysis-1");
    assert.equal(result.candidates[0].estimatedDurationMs, 4 * 60 * 1000);
    assert.equal(result.candidates[1].estimatedDurationMs, null);
    assert.equal(result.candidates[1].durationSource, "unavailable");
    assert.equal(result.counts.unestimatedAnalyses, 1);
  });

  check("Memory source records pass through explicit essential and deadline inputs without inference", () => {
    const result = buildMemoryReviewCandidates({
      cards: [{
        id: "explicit-planning-signals",
        priority: 4,
        essential: true,
        essentialOverride: "discretionary",
        assessmentDate: "2026-12-16",
        deadlineAt: 1797440000000,
        deadlineDate: "2026-12-16",
        meta: { nextReview: now - day }
      }],
      now
    });
    const candidate = result.candidates[0];
    assert.equal(candidate.importance, 4);
    assert.equal(candidate.essential, true);
    assert.equal(candidate.essentialOverride, "discretionary");
    assert.equal(candidate.assessmentDate, "2026-12-16");
    assert.equal(candidate.deadlineAt, 1797440000000);
    assert.equal(candidate.deadlineDate, "2026-12-16");
  });

  check("candidate IDs are unique across Memory item kinds", () => {
    assert.throws(() => buildMemoryReviewCandidates({
      cards: [{ id: "duplicate" }],
      analyses: [{ id: "duplicate" }],
      now
    }), /Duplicate Memory record ID/);
  });

  check("missing IDs and invalid timestamps are rejected", () => {
    assert.throws(() => buildMemoryReviewCandidates({
      cards: [{ meta: {} }],
      now
    }), /stable id/);
    assert.throws(() => buildMemoryReviewCandidates({
      cards: [],
      analyses: [],
      now: -1
    }), /non-negative timestamp/);
    assert.throws(() => buildMemoryReviewCandidates({
      cards: [],
      analyses: {},
      now
    }), /must be arrays/);
  });

  check("duration provenance matches legacy zero-graded Card pace samples", () => {
    const result = buildMemoryReviewCandidates({
      cards: [{
        id: "legacy-zero-graded-pace",
        priority: 2,
        meta: { nextReview: now - day, U: 0.4, S: 5, D: 2, reviewCount: 1 }
      }],
      now,
      etaHistory: [{ actualMs: 60000, graded: 0, cards: 6 }]
    });
    assert.equal(result.candidates[0].estimatedDurationMs, 10000);
    assert.equal(result.candidates[0].durationSource, "observed-session-pace");
  });

  console.log("\nMemory candidate policy tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
