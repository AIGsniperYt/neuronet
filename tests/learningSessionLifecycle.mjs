import assert from "node:assert/strict";
import {
  createLearningSession,
  startLearningSession,
  pauseLearningSession,
  resumeLearningSession,
  getNextLearningSessionItem,
  recordFirstPassOutcome,
  recordRepairOutcome,
  stopLearningSession,
  getLearningSessionProgress
} from "../src/tools/learningSessionLifecycle.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  const plannedSession = {
  index: 1,
  items: [
    { id: "memory:card-a", kind: "flashcard", estimatedDurationMs: 8000, priorityScore: 3, selectionReason: "Due retrieval." },
    { id: "memory:analysis-b", kind: "analysis", estimatedDurationMs: 90000, priorityScore: 2, selectionReason: "Weak explanation." },
    { id: "exam-question:question-c", kind: "exam-question", estimatedDurationMs: 240000, priorityScore: 4, selectionReason: "Untouched exam coverage.", contentVersion: 1 }
  ]
};

check("session manifest stores stable references and an inspectable decision snapshot, not copied learning content", () => {
  const planWithDecision = {
    ...plannedSession,
    items: plannedSession.items.map((item, index) => index === 0 ? {
      ...item,
      priorityReasons: [{ code: "memory-uncertainty", label: "High uncertainty", contribution: 0.4 }],
      decisionInputs: {
        model: "memory-priority",
        policyVersion: 1,
        uncertainty: 0.8,
        score: 1.24
      }
    } : item)
  };
  const session = createLearningSession({ id: "session-1", planSession: planWithDecision, now: 100 });
  assert.equal(session.status, "ready");
  assert.deepEqual(session.items[0].decisionInputs, {
    model: "memory-priority",
    policyVersion: 1,
    uncertainty: 0.8,
    score: 1.24
  });
  assert.equal(session.items[0].priorityReasons[0].contribution, 0.4);
  assert.equal(session.items.length, 3);
  assert.equal(session.items[0].activity, "memory");
  assert.equal(session.items[0].targetId, "card-a");
  assert.equal(session.items[2].activity, "exam-question");
  assert.equal(session.items[2].contentVersion, 1);
  assert.equal("prompt" in session.items[2], false);
  assert.equal(getNextLearningSessionItem(session), null);
});

check("first pass must cover the finite planned scope before repair begins", () => {
  let session = startLearningSession(createLearningSession({
    id: "session-2", planSession: plannedSession, now: 100
  }), { now: 110 });
  assert.equal(getNextLearningSessionItem(session).id, "memory:card-a");

  session = recordFirstPassOutcome(session, {
    itemId: "memory:card-a", outcome: "correct", confidence: 0.95, now: 120
  });
  assert.equal(session.phase, "first-pass");
  assert.equal(getNextLearningSessionItem(session).id, "memory:analysis-b");

  session = recordFirstPassOutcome(session, {
    itemId: "memory:analysis-b", outcome: "partial", confidence: 0.8, now: 130
  });
  assert.equal(session.phase, "first-pass");
  assert.equal(getNextLearningSessionItem(session).id, "exam-question:question-c");

  session = recordFirstPassOutcome(session, {
    itemId: "exam-question:question-c",
    outcome: "correct",
    confidence: 0.4,
    now: 140,
    random: () => 0
  });
  assert.equal(session.phase, "repair-sweep");
  assert.equal(session.status, "active");
  assert.deepEqual(new Set(session.repairQueue), new Set([
    "memory:analysis-b", "exam-question:question-c"
  ]));
});

check("first-pass events retain forecasts and prediction-error calibration even when the session completes", () => {
  const singleItem = {
    index: 1,
    items: [{
      id: "memory:card-retention",
      kind: "flashcard",
      activity: "memory",
      estimatedDurationMs: 9000,
      priorityScore: 1
    }]
  };
  const prediction = {
    id: "forecast-next-review",
    available: true,
    modelVersion: "memory-exponential-survival-v1",
    policyVersion: 1,
    target: { kind: "card", id: "card-retention" },
    predictedAt: 100,
    scheduledFor: 1000,
    predictedRecallProbability: 0.72,
    intervalMultiplier: 1
  };
  const evaluation = {
    predictionId: "forecast-prior-review",
    target: { kind: "card", id: "card-retention" },
    predictedRecallProbability: 0.8,
    observedRecallProbability: 1,
    observedAt: 100,
    predictionError: 0.2,
    evidenceWeight: 1,
    comparable: true
  };
  const calibrationOptions = { minimumEffectiveObservations: 3 };
  const calibrationUpdate = {
    parameterBefore: 1,
    parameterAfter: 1.01,
    adjustment: 0.01,
    applied: true,
    policyVersion: 1
  };
  const started = startLearningSession(createLearningSession({
    id: "retention-event-session",
    planSession: singleItem,
    now: 50
  }), { now: 60 });
  const completed = recordFirstPassOutcome(started, {
    itemId: "memory:card-retention",
    outcome: "correct",
    confidence: 1,
    now: 100,
    retentionPrediction: prediction,
    retentionEvaluation: evaluation,
    retentionCalibrationOptions: calibrationOptions,
    retentionCalibrationUpdate: calibrationUpdate
  });
  assert.equal(completed.status, "completed");
  const event = completed.events.find((entry) => entry.type === "first-pass-outcome-recorded");
  assert.deepEqual(event.retentionPrediction, prediction);
  assert.deepEqual(event.retentionEvaluation, evaluation);
  assert.deepEqual(event.retentionCalibrationOptions, calibrationOptions);
  assert.deepEqual(event.retentionCalibrationUpdate, calibrationUpdate);
});

check("reactivation evidence is retained as a future obligation until the lifecycle trigger is cleared", () => {
  const reactivation = {
    id: "learning-reactivation-obligation-v1|biology|trigger-1|memory-card|card-reactivation",
    targetId: "biology:osmosis",
    triggerId: "trigger-1",
    triggerType: "observed-deterioration",
    dimension: "retrieval",
    source: "memory",
    practiceItem: { kind: "memory-card", id: "card-reactivation" },
    reason: "A later retrieval was unsuccessful.",
    evidenceReferences: [
      { evidenceId: "memory-failure-1", role: "triggering-outcome" },
      { evidenceId: "memory-success-1", role: "previous-independent-success" }
    ]
  };
  const plan = {
    index: 1,
    items: [{
      id: "memory:card-reactivation",
      kind: "flashcard",
      estimatedDurationMs: 5000,
      futureObligation: true,
      reactivationObligations: [reactivation]
    }]
  };
  let session = startLearningSession(createLearningSession({
    id: "reactivation-session",
    planSession: plan,
    now: 100
  }), { now: 110 });
  session = recordFirstPassOutcome(session, {
    itemId: "memory:card-reactivation",
    outcome: "correct",
    confidence: 0.9,
    now: 120
  });
  assert.equal(session.status, "completed");
  assert.equal(session.futureObligations.length, 1);
  assert.equal(session.futureObligations[0].reactivationTriggerId, "trigger-1");
  assert.equal(session.futureObligations[0].learningTargetId, "biology:osmosis");
  assert.deepEqual(session.futureObligations[0].sourceEvidenceReferences, reactivation.evidenceReferences);
  assert.ok(session.events.some((event) => event.type === "reactivation-obligations-retained"));
});

check("stopping before a reactivation practice item is attempted preserves its trigger provenance", () => {
  const reactivation = {
    id: "reactivation-stop",
    targetId: "biology:osmosis",
    triggerId: "trigger-stop",
    dimension: "application",
    source: "exam-question",
    practiceItem: { kind: "exam-question", id: "q-stop", partId: "b", contentVersion: 2 },
    evidenceReferences: [{ evidenceId: "exam-failure-stop", role: "triggering-outcome" }],
    reason: "The mapped application dimension needs reassessment."
  };
  const session = startLearningSession(createLearningSession({
    id: "reactivation-stop-session",
    planSession: {
      index: 1,
      items: [{
        id: "exam-question:q-stop",
        kind: "exam-question",
        estimatedDurationMs: 60000,
        contentVersion: 2,
        reactivationObligations: [reactivation]
      }]
    },
    now: 100
  }), { now: 110 });
  const stopped = stopLearningSession(session, { now: 120 });
  assert.equal(stopped.futureObligations.length, 1);
  assert.equal(stopped.futureObligations[0].reactivationTriggerId, "trigger-stop");
  assert.equal(stopped.futureObligations[0].practiceItem.partId, "b");
  assert.equal(stopped.futureObligations[0].practiceItem.contentVersion, 2);
});

check("stopping after first-pass retention does not duplicate the same reactivation obligation", () => {
  const reactivation = {
    id: "reactivation-dedupe-stop",
    targetId: "biology:osmosis",
    triggerId: "trigger-dedupe-stop",
    dimension: "retrieval",
    source: "memory",
    practiceItem: { kind: "memory-card", id: "card-dedupe-stop" },
    evidenceReferences: [{ evidenceId: "failure-dedupe-stop", role: "triggering-outcome" }]
  };
  let session = startLearningSession(createLearningSession({
    id: "reactivation-dedupe-stop-session",
    planSession: {
      index: 1,
      items: [
        {
          id: "memory:card-dedupe-stop",
          kind: "flashcard",
          estimatedDurationMs: 5000,
          reactivationObligations: [reactivation]
        },
        { id: "memory:card-following", kind: "flashcard", estimatedDurationMs: 5000 }
      ]
    },
    now: 200
  }), { now: 210 });
  session = recordFirstPassOutcome(session, {
    itemId: "memory:card-dedupe-stop",
    outcome: "correct",
    confidence: 0.9,
    now: 220
  });
  assert.equal(session.futureObligations.length, 1);
  const stopped = stopLearningSession(session, { now: 230 });
  const matching = stopped.futureObligations.filter((item) =>
    item.reactivationObligationId === reactivation.id
  );
  assert.equal(matching.length, 1);
  assert.equal(stopped.futureObligations.length, 2);
});

check("a failed same-session repair does not duplicate an already-retained reactivation obligation", () => {
  const reactivation = {
    id: "reactivation-dedupe-repair",
    targetId: "biology:osmosis",
    triggerId: "trigger-dedupe-repair",
    dimension: "retrieval",
    source: "memory",
    practiceItem: { kind: "memory-card", id: "card-dedupe-repair" },
    evidenceReferences: [{ evidenceId: "failure-dedupe-repair", role: "triggering-outcome" }]
  };
  let session = startLearningSession(createLearningSession({
    id: "reactivation-dedupe-repair-session",
    planSession: {
      index: 1,
      items: [{
        id: "memory:card-dedupe-repair",
        kind: "flashcard",
        estimatedDurationMs: 5000,
        reactivationObligations: [reactivation]
      }]
    },
    now: 300
  }), { now: 310 });
  session = recordFirstPassOutcome(session, {
    itemId: "memory:card-dedupe-repair",
    outcome: "incorrect",
    confidence: 0.2,
    now: 320,
    random: () => 0
  });
  session = recordRepairOutcome(session, {
    itemId: "memory:card-dedupe-repair",
    succeeded: false,
    confidence: 0.2,
    now: 330
  });
  assert.equal(session.futureObligations.length, 1);
  assert.equal(session.futureObligations[0].reactivationObligationId, reactivation.id);
});

check("repair sweep includes partial and meaningfully uncertain correct outcomes", () => {
  let session = startLearningSession(createLearningSession({
    id: "session-3", planSession: plannedSession, now: 100
  }), { now: 110 });
  session = recordFirstPassOutcome(session, {
    itemId: "memory:card-a", outcome: "correct", confidence: 1, now: 120,
    reason: "Answered fluently."
  });
  session = recordFirstPassOutcome(session, {
    itemId: "memory:analysis-b", outcome: "partial", confidence: 0.9, now: 130
  });
  session = recordFirstPassOutcome(session, {
    itemId: "exam-question:question-c", outcome: "correct", confidence: 0.3,
    now: 140, random: () => 0
  });
  const reasons = new Map(session.items.map((item) => [item.id, item.repairReasons]));
  assert.ok(reasons.get("memory:analysis-b").includes("partial"));
  assert.ok(reasons.get("exam-question:question-c").includes("self-reported-uncertainty"));
  assert.deepEqual(reasons.get("memory:card-a"), []);
});

check("successful repair resolves an item for now without claiming mastery", () => {
  let session = startLearningSession(createLearningSession({
    id: "session-4", planSession: plannedSession, now: 100
  }), { now: 110 });
  session = recordFirstPassOutcome(session, {
    itemId: "memory:card-a", outcome: "incorrect", now: 120
  });
  session = recordFirstPassOutcome(session, {
    itemId: "memory:analysis-b", outcome: "correct", confidence: 0.95, now: 130
  });
  session = recordFirstPassOutcome(session, {
    itemId: "exam-question:question-c", outcome: "correct", confidence: 0.95, now: 140,
    random: () => 0
  });
  const repairId = getNextLearningSessionItem(session).id;
  session = recordRepairOutcome(session, {
    itemId: repairId, succeeded: true, confidence: 0.9, now: 150
  });
  const resolved = session.items.find((item) => item.id === repairId);
  assert.equal(resolved.repairStatus, "resolved-for-now");
  assert.equal(session.phase, "completed");
  assert.equal(session.status, "completed");
  assert.equal(session.futureObligations.length, 0);
});

check("one failed repair becomes a future obligation instead of looping indefinitely", () => {
  let session = startLearningSession(createLearningSession({
    id: "session-5", planSession: plannedSession, now: 100
  }), { now: 110 });
  session = recordFirstPassOutcome(session, {
    itemId: "memory:card-a", outcome: "incorrect", now: 120
  });
  session = recordFirstPassOutcome(session, {
    itemId: "memory:analysis-b", outcome: "correct", confidence: 1, now: 130
  });
  session = recordFirstPassOutcome(session, {
    itemId: "exam-question:question-c", outcome: "correct", confidence: 1, now: 140,
    random: () => 0
  });
  const repairId = getNextLearningSessionItem(session).id;
  session = recordRepairOutcome(session, { itemId: repairId, succeeded: false, now: 150 });
  assert.equal(session.phase, "completed");
  assert.equal(session.items.find((item) => item.id === repairId).repairStatus, "future-obligation");
  assert.equal(session.futureObligations[0].itemId, repairId);
  assert.equal(getLearningSessionProgress(session).completed, true);
});

check("an explicitly longer retry allowance remains bounded", () => {
  let session = startLearningSession(createLearningSession({
    id: "session-6", planSession: plannedSession, policy: { maxAdditionalAttempts: 2 }, now: 100
  }), { now: 110 });
  session = recordFirstPassOutcome(session, { itemId: "memory:card-a", outcome: "incorrect", now: 120 });
  session = recordFirstPassOutcome(session, { itemId: "memory:analysis-b", outcome: "correct", confidence: 1, now: 130 });
  session = recordFirstPassOutcome(session, {
    itemId: "exam-question:question-c", outcome: "correct", confidence: 1, now: 140,
    random: () => 0
  });
  const repairId = getNextLearningSessionItem(session).id;
  session = recordRepairOutcome(session, { itemId: repairId, succeeded: false, now: 150 });
  assert.equal(getNextLearningSessionItem(session).id, repairId);
  session = recordRepairOutcome(session, { itemId: repairId, succeeded: false, now: 160 });
  assert.equal(session.phase, "completed");
  assert.equal(session.items.find((item) => item.id === repairId).repairAttempts, 2);
  assert.equal(session.futureObligations.length, 1);
});

check("pause and resume preserve the exact current phase and next item", () => {
  let session = startLearningSession(createLearningSession({
    id: "session-7", planSession: plannedSession, now: 100
  }), { now: 110 });
  session = recordFirstPassOutcome(session, {
    itemId: "memory:card-a", outcome: "correct", confidence: 1, now: 120
  });
  const nextId = getNextLearningSessionItem(session).id;
  session = pauseLearningSession(session, { now: 130 });
  assert.equal(getNextLearningSessionItem(session), null);
  session = resumeLearningSession(session, { now: 140 });
  assert.equal(getNextLearningSessionItem(session).id, nextId);
});

check("stopping early preserves unfinished activities as future obligations", () => {
  let session = startLearningSession(createLearningSession({
    id: "session-8", planSession: plannedSession, now: 100
  }), { now: 110 });
  session = recordFirstPassOutcome(session, {
    itemId: "memory:card-a", outcome: "incorrect", now: 120
  });
  session = stopLearningSession(session, { reason: "learner-ended-session", now: 130 });
  assert.equal(session.status, "stopped");
  assert.equal(session.futureObligations.length, 3);
  assert.ok(session.futureObligations.some((item) => item.itemId === "memory:card-a"));
  assert.ok(session.futureObligations.some((item) => item.itemId === "memory:analysis-b"));
  assert.ok(session.futureObligations.some((item) => item.itemId === "exam-question:question-c"));
});

check("invalid duplicate IDs and out-of-session attempts are rejected", () => {
  assert.throws(() => createLearningSession({
    id: "bad-duplicate",
    planSession: { items: [plannedSession.items[0], plannedSession.items[0]] }
  }), /Duplicate/);
  const session = startLearningSession(createLearningSession({
    id: "session-9", planSession: plannedSession
  }));
  assert.throws(() => recordFirstPassOutcome(session, {
    itemId: "not-in-session", outcome: "correct"
  }), /not part/);
  const attempted = recordFirstPassOutcome(session, {
    itemId: "memory:card-a", outcome: "correct"
  });
  assert.throws(() => recordFirstPassOutcome(attempted, {
    itemId: "memory:card-a", outcome: "correct"
  }), /already been recorded/);
});

  console.log("\nLearning-session lifecycle tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
