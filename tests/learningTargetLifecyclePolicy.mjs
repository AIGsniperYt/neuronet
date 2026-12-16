import assert from "node:assert/strict";
import {
  createLearningTargetRecord,
  createPracticeTargetLink
} from "../src/tools/learningTargetModel.js";
import { projectLearningTargetEvidence } from "../src/tools/learningTargetEvidence.js";
import {
  assessLearningTargetLifecycle,
  DEFAULT_LEARNING_TARGET_LIFECYCLE_THRESHOLDS
} from "../src/tools/learningTargetLifecyclePolicy.js";

const hour = 60 * 60 * 1000;
const day = 24 * hour;
const base = 1_800_000_000_000;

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

function target(id, overrides = {}) {
  return createLearningTargetRecord({
    id,
    subjectId: "biology",
    kind: "concept",
    title: id,
    ...overrides
  }, { now: 1 });
}

function memoryLink(targetId, id, dimension = "retrieval", relationship = "practises") {
  return createPracticeTargetLink({
    targetId,
    practiceItem: { kind: "memory-card", id },
    relationship,
    dimension
  }, { now: 2 });
}

function examLink(targetId, id, dimension = "application", partId = null, relationship = "assesses") {
  return createPracticeTargetLink({
    targetId,
    practiceItem: {
      kind: "exam-question",
      id,
      ...(partId ? { partId } : {}),
      contentVersion: 1
    },
    relationship,
    dimension
  }, { now: 3 });
}

function memoryEvent(id, sessionId, occurredAt, targetId, grade = "easy", overrides = {}) {
  return {
    id,
    occurredAt,
    sessionId,
    target: { kind: "card", id: targetId },
    action: { type: "retrieval" },
    outcome: {
      grade,
      responseTimeMs: 4000,
      responseTimeMsUsedForSrs: 4000,
      answerReviewDwellMs: 1000
    },
    context: { subjectId: "biology" },
    provenance: { modelVersion: "memory-srs-current" },
    ...overrides
  };
}

function examEvent(id, sessionId, occurredAt, questionId, {
  exposure = "unseen",
  awardedMarks = 4,
  availableMarks = 4,
  markingStatus = "self-marked",
  questionVersion = 1,
  parts = []
} = {}) {
  return {
    id,
    occurredAt,
    sessionId,
    target: { kind: "exam-question", id: questionId },
    questionVersion,
    attempt: { mode: "topic-practice", exposure },
    timing: { answeringTimeMs: 30000, markingDwellMs: 5000 },
    outcome: {
      awardedMarks,
      availableMarks,
      scoreRatio: awardedMarks == null || availableMarks == null || availableMarks === 0
        ? null
        : awardedMarks / availableMarks,
      confidence: 0.8,
      markingStatus,
      markingSource: "mark-scheme"
    },
    parts,
    context: { subjectId: "biology" },
    provenance: { questionSource: "test-fixture" }
  };
}

function evaluate(targets, links, memoryEvidence = [], examEvidence = [], reactivationSignals = [], options = {}) {
  const projection = projectLearningTargetEvidence({
    targets,
    links,
    memoryEvidence,
    examEvidence
  });
  return assessLearningTargetLifecycle({
    targets,
    links,
    evidenceProjection: projection,
    reactivationSignals,
    now: options.now ?? base + 10 * day,
    thresholds: options.thresholds
  });
}

function profile(result, targetId) {
  const row = result.profilesByTargetId.get(targetId);
  assert.ok(row, "expected target lifecycle profile for " + targetId);
  return row;
}

export async function run() {
  const acquisition = target("biology:acquisition");
  const retrieval = target("biology:retrieval");
  const application = target("biology:application");
  const exam = target("biology:exam-success");
  const targets = [acquisition, retrieval, application, exam];
  const links = [
    memoryLink(retrieval.id, "retrieval-card"),
    memoryLink(application.id, "application-card", "application"),
    examLink(application.id, "application-question", "application"),
    examLink(exam.id, "exam-question", "application")
  ];

  check("no independent evidence leaves a target in acquisition", () => {
    const result = evaluate([acquisition], []);
    const row = profile(result, acquisition.id);
    assert.equal(row.phase, "acquisition");
    assert.deepEqual(row.dimensions, []);
    assert.equal(row.reactivation.active, false);
    assert.match(row.phaseReason, /No practice item is linked/);
  });

  check("one confident Memory retrieval moves only retrieval into consolidation", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [memoryEvent("memory-easy-1", "session-1", base, "retrieval-card")]
    );
    const row = profile(result, retrieval.id);
    assert.equal(row.phase, "consolidation");
    assert.equal(row.dimensionProfiles.retrieval.phase, "consolidation");
    assert.equal(row.dimensionProfiles.retrieval.successfulSessionCount, 1);
    assert.equal(row.dimensionProfiles.retrieval.independentSuccessObservationCount, 1);
  });

  check("multiple successes in one session count as one successful session", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [
        memoryEvent("memory-same-session-a", "same-session", base, "retrieval-card"),
        memoryEvent("memory-same-session-b", "same-session", base + 2 * day, "retrieval-card")
      ]
    );
    const row = profile(result, retrieval.id);
    assert.equal(row.phase, "consolidation");
    assert.equal(row.dimensionProfiles.retrieval.independentSuccessObservationCount, 2);
    assert.equal(row.dimensionProfiles.retrieval.successfulSessionCount, 1);
    assert.equal(row.dimensionProfiles.retrieval.successSpanMs, 0);
  });

  check("three independent successes in distinct sessions across 48 hours reach maintenance", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [
        memoryEvent("memory-spaced-1", "session-a", base, "retrieval-card"),
        memoryEvent("memory-spaced-2", "session-b", base + day, "retrieval-card"),
        memoryEvent("memory-spaced-3", "session-c", base + 2 * day, "retrieval-card")
      ]
    );
    const row = profile(result, retrieval.id);
    assert.equal(row.phase, "maintenance");
    assert.equal(row.dimensionProfiles.retrieval.successfulSessionCount, 3);
    assert.equal(row.dimensionProfiles.retrieval.successSpanMs, 2 * day);
  });

  check("three successful sessions inside too short a period remain in consolidation", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [
        memoryEvent("memory-close-1", "close-a", base, "retrieval-card"),
        memoryEvent("memory-close-2", "close-b", base + 2 * hour, "retrieval-card"),
        memoryEvent("memory-close-3", "close-c", base + 4 * hour, "retrieval-card")
      ]
    );
    assert.equal(profile(result, retrieval.id).phase, "consolidation");
    assert.equal(profile(result, retrieval.id).dimensionProfiles.retrieval.successfulSessionCount, 3);
    assert.equal(profile(result, retrieval.id).dimensionProfiles.retrieval.successSpanMs, 4 * hour);
  });

  check("two successes across a long period remain consolidation until the session count is met", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [
        memoryEvent("memory-two-1", "two-a", base, "retrieval-card"),
        memoryEvent("memory-two-2", "two-b", base + 5 * day, "retrieval-card")
      ]
    );
    assert.equal(profile(result, retrieval.id).phase, "consolidation");
    assert.equal(profile(result, retrieval.id).dimensionProfiles.retrieval.successfulSessionCount, 2);
  });

  check("a confident Memory grade on a non-retrieval action does not establish independent retrieval", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [memoryEvent("recognition-easy", "recognition-session", base, "retrieval-card", "easy", {
        action: { type: "recognition" }
      })]
    );
    const dimension = profile(result, retrieval.id).dimensionProfiles.retrieval;
    assert.equal(dimension.phase, "acquisition");
    assert.equal(dimension.successfulSessionCount, 0);
    assert.equal(dimension.independentSuccessObservationCount, 0);
  });

  check("an exam question succeeds independently only when it was unseen and marked", () => {
    const result = evaluate(
      [exam],
      [links[3]],
      [],
      [examEvent("exam-unseen-success", "exam-session-1", base, "exam-question")]
    );
    const row = profile(result, exam.id);
    assert.equal(row.phase, "consolidation");
    assert.equal(row.dimensionProfiles.application.successfulSessionCount, 1);
  });

  check("previously seen and unknown-exposure exam attempts do not count as independent success", () => {
    const result = evaluate(
      [exam],
      [links[3]],
      [],
      [
        examEvent("exam-seen", "seen-session", base, "exam-question", { exposure: "previously-seen" }),
        examEvent("exam-unknown-exposure", "unknown-session", base + day, "exam-question", { exposure: "unknown" })
      ]
    );
    const dimension = profile(result, exam.id).dimensionProfiles.application;
    assert.equal(dimension.phase, "acquisition");
    assert.equal(dimension.successfulSessionCount, 0);
    assert.equal(dimension.independentSuccessObservationCount, 0);
  });

  check("a strong previously-seen exam result can resolve reactivation without counting as independent first-exposure success", () => {
    const result = evaluate(
      [exam],
      [links[3]],
      [],
      [
        examEvent("seen-prior-strong", "seen-session-1", base, "exam-question", {
          exposure: "previously-seen", awardedMarks: 4, availableMarks: 4
        }),
        examEvent("seen-later-weak", "seen-session-2", base + day, "exam-question", {
          exposure: "previously-seen", awardedMarks: 1, availableMarks: 4
        }),
        examEvent("seen-repair-strong", "seen-session-3", base + 2 * day, "exam-question", {
          exposure: "previously-seen", awardedMarks: 3, availableMarks: 4
        })
      ]
    );
    const row = profile(result, exam.id);
    const dimension = row.dimensionProfiles.application;
    assert.equal(dimension.phase, "acquisition");
    assert.equal(dimension.independentSuccessObservationCount, 0);
    assert.equal(row.reactivation.active, false);
    assert.equal(dimension.latestComparableOutcomesBySource["exam-question"].classification, "observed-success");
  });

  check("unmarked and below-threshold exam outcomes are not independent successes", () => {
    const result = evaluate(
      [exam],
      [links[3]],
      [],
      [
        examEvent("exam-unmarked", "unmarked-session", base, "exam-question", {
          awardedMarks: null,
          availableMarks: null,
          markingStatus: "unmarked"
        }),
        examEvent("exam-low", "low-session", base + day, "exam-question", {
          awardedMarks: 2,
          availableMarks: 4
        })
      ]
    );
    const dimension = profile(result, exam.id).dimensionProfiles.application;
    assert.equal(dimension.phase, "acquisition");
    assert.equal(dimension.successfulSessionCount, 0);
  });

  check("part-linked exam marks can establish success without treating them as whole-question marks", () => {
    const partTarget = target("biology:part-assessed");
    const partLink = examLink(partTarget.id, "part-question", "application", "b");
    const result = evaluate(
      [partTarget],
      [partLink],
      [],
      [examEvent("part-success", "part-session", base, "part-question", {
        awardedMarks: 1,
        availableMarks: 4,
        parts: [{
          partId: "b",
          awardedMarks: 3,
          availableMarks: 4,
          skillIds: ["application"]
        }]
      })]
    );
    const dimension = profile(result, partTarget.id).dimensionProfiles.application;
    assert.equal(dimension.phase, "consolidation");
    assert.equal(dimension.independentSuccessObservationCount, 1);
    assert.equal(dimension.successfulSessionCount, 1);
  });

  check("multiple parts from one attempt do not create multiple successes", () => {
    const partTarget = target("biology:multi-part-one-session");
    const partA = examLink(partTarget.id, "multi-part-question", "application", "a");
    const duplicatePartALink = examLink(partTarget.id, "multi-part-question", "application", "a", "practises");
    const partB = examLink(partTarget.id, "multi-part-question", "application", "b");
    const result = evaluate(
      [partTarget],
      [partA, duplicatePartALink, partB],
      [],
      [examEvent("multi-part-attempt", "multi-part-session", base, "multi-part-question", {
        parts: [
          { partId: "a", awardedMarks: 4, availableMarks: 4 },
          { partId: "b", awardedMarks: 3, availableMarks: 4 }
        ]
      })]
    );
    const dimension = profile(result, partTarget.id).dimensionProfiles.application;
    assert.equal(dimension.attemptCount, 1);
    assert.equal(dimension.independentSuccessObservationCount, 1);
    assert.equal(dimension.successfulSessionCount, 1);
  });

  check("a target with retrieval and application links stays at its least advanced dimension", () => {
    const retrievalLink = memoryLink(application.id, "application-card", "retrieval");
    const result = evaluate(
      [application],
      [retrievalLink, links[2]],
      [
        memoryEvent("app-target-memory-1", "app-session-1", base, "application-card"),
        memoryEvent("app-target-memory-2", "app-session-2", base + day, "application-card"),
        memoryEvent("app-target-memory-3", "app-session-3", base + 2 * day, "application-card")
      ],
      []
    );
    const row = profile(result, application.id);
    assert.equal(row.dimensionProfiles.retrieval.phase, "maintenance");
    assert.equal(row.dimensionProfiles.application.phase, "acquisition");
    assert.equal(row.phase, "acquisition");
    assert.equal(row.dimensionProfiles.application.successfulSessionCount, 0);
  });

  check("a supporting-only link does not establish an assessed lifecycle dimension", () => {
    const supportTarget = target("biology:support-only");
    const supportLink = examLink(supportTarget.id, "support-question", "application", null, "supports");
    const result = evaluate(
      [supportTarget],
      [supportLink],
      [],
      [examEvent("support-attempt", "support-session", base, "support-question")]
    );
    const row = profile(result, supportTarget.id);
    assert.deepEqual(row.dimensions, []);
    assert.equal(row.phase, "acquisition");
  });

  check("a later weaker Memory retrieval temporarily reactivates a maintained target", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [
        memoryEvent("reactivate-easy-1", "reactivate-a", base, "retrieval-card"),
        memoryEvent("reactivate-easy-2", "reactivate-b", base + day, "retrieval-card"),
        memoryEvent("reactivate-easy-3", "reactivate-c", base + 2 * day, "retrieval-card"),
        memoryEvent("reactivate-failure", "reactivate-d", base + 3 * day, "retrieval-card", "didnt_know")
      ]
    );
    const row = profile(result, retrieval.id);
    assert.equal(row.phase, "maintenance");
    assert.equal(row.reactivation.active, true);
    assert.equal(row.reactivation.temporary, true);
    assert.equal(row.reactivation.returnPhase, "maintenance");
    assert.equal(row.reactivation.triggers[0].type, "observed-deterioration");
    assert.equal(row.reactivation.triggers[0].previousSuccessEvidenceId, "reactivate-easy-3");
  });

  check("later successful retrieval clears the observed-deterioration overlay without erasing history", () => {
    const events = [
      memoryEvent("reactivate-clear-easy-1", "clear-a", base, "retrieval-card"),
      memoryEvent("reactivate-clear-easy-2", "clear-b", base + day, "retrieval-card"),
      memoryEvent("reactivate-clear-easy-3", "clear-c", base + 2 * day, "retrieval-card"),
      memoryEvent("reactivate-clear-failure", "clear-d", base + 3 * day, "retrieval-card", "didnt_know"),
      memoryEvent("reactivate-clear-repair", "clear-e", base + 4 * day, "retrieval-card", "easy")
    ];
    const result = evaluate([retrieval], [links[0]], events);
    const row = profile(result, retrieval.id);
    assert.equal(row.phase, "maintenance");
    assert.equal(row.reactivation.active, false);
    assert.equal(row.dimensionProfiles.retrieval.successfulSessionCount, 4);
    assert.equal(row.dimensionProfiles.retrieval.attemptCount, 5);
  });

  check("an exam failure cannot be compared with a previous Memory success", () => {
    const mixedTarget = target("biology:source-specific-reactivation");
    const memory = memoryLink(mixedTarget.id, "source-memory-card");
    const examQuestion = examLink(mixedTarget.id, "source-exam-question", "retrieval");
    const result = evaluate(
      [mixedTarget],
      [memory, examQuestion],
      [memoryEvent("source-memory-easy", "source-memory-session", base, "source-memory-card")],
      [examEvent("source-exam-low", "source-exam-session", base + day, "source-exam-question", {
        awardedMarks: 1,
        availableMarks: 4
      })]
    );
    assert.equal(profile(result, mixedTarget.id).reactivation.active, false);
  });

  check("an unvalidated experimental retention forecast cannot trigger reactivation", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [memoryEvent("forecast-memory", "forecast-session", base, "retrieval-card")],
      [],
      [{
        id: "unvalidated-retention-risk",
        targetId: retrieval.id,
        type: "validated-retention-risk",
        validated: false,
        modelVersion: "memory-exponential-survival-v1",
        validationEvidenceRef: "experimental-forecast-only",
        reason: "Experimental estimate is below the suggested boundary."
      }]
    );
    const row = profile(result, retrieval.id);
    assert.equal(row.reactivation.active, false);
    assert.equal(result.rejectedSignals.length, 1);
    assert.match(result.rejectedSignals[0].reason, /only with explicit validation status/);
  });

  check("validated retention risk requires a model version and validation evidence reference", () => {
    const accepted = evaluate([retrieval], [links[0]], [], [], [{
      id: "validated-risk",
      targetId: retrieval.id,
      type: "validated-retention-risk",
      validated: true,
      modelVersion: "validated-retention-v2",
      validationEvidenceRef: "evaluation-batch-2026-01",
      occurredAt: base,
      reason: "A validated forecast indicates elevated retention risk."
    }]);
    assert.equal(profile(accepted, retrieval.id).reactivation.active, true);
    assert.equal(profile(accepted, retrieval.id).reactivation.triggers[0].type, "validated-retention-risk");
  });

  check("a weak prerequisite creates a trigger only when that prerequisite is a known active target needing work", () => {
    const prerequisite = target("biology:prerequisite");
    const dependent = target("biology:dependent");
    const result = evaluate(
      [prerequisite, dependent],
      [],
      [],
      [],
      [{
        id: "weak-prerequisite-trigger",
        targetId: dependent.id,
        type: "weak-prerequisite",
        prerequisiteTargetId: prerequisite.id,
        prerequisitePhase: "consolidation",
        reason: "A required prerequisite remains in consolidation."
      }]
    );
    assert.equal(profile(result, dependent.id).reactivation.active, true);
    assert.equal(profile(result, dependent.id).reactivation.triggers[0].type, "weak-prerequisite");
  });

  check("a weak-prerequisite signal is rejected when its prerequisite target is missing", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [],
      [],
      [{
        id: "missing-prerequisite",
        targetId: retrieval.id,
        type: "weak-prerequisite",
        prerequisiteTargetId: "biology:does-not-exist",
        prerequisitePhase: "acquisition"
      }]
    );
    assert.equal(profile(result, retrieval.id).reactivation.active, false);
    assert.equal(result.rejectedSignals.length, 1);
    assert.match(result.rejectedSignals[0].reason, /existing active prerequisite target/);
  });

  check("consequential content changes require a reference and explanation", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [],
      [],
      [{
        id: "content-change-trigger",
        targetId: retrieval.id,
        type: "consequential-content-change",
        changeReference: "question-version-3",
        description: "A correction changes the intended meaning of this target."
      }]
    );
    assert.equal(profile(result, retrieval.id).reactivation.active, true);
  });

  check("generic tag changes are not valid reactivation triggers", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [],
      [],
      [{
        id: "tag-change-trigger",
        targetId: retrieval.id,
        type: "tag-change",
        reason: "A tag was added."
      }]
    );
    assert.equal(profile(result, retrieval.id).reactivation.active, false);
    assert.equal(result.rejectedSignals.length, 1);
  });

  check("resolved and duplicate external signals are not activated twice", () => {
    const signals = [{
      id: "explicit-review",
      targetId: retrieval.id,
      type: "explicit-reassessment",
      reason: "The learner requested a fresh check."
    }, {
      id: "already-resolved",
      targetId: retrieval.id,
      type: "explicit-reassessment",
      reason: "A previous check is complete.",
      resolved: true
    }, {
      id: "explicit-review",
      targetId: retrieval.id,
      type: "explicit-reassessment",
      reason: "Duplicate signal."
    }];
    const result = evaluate([retrieval], [links[0]], [], [], signals);
    const row = profile(result, retrieval.id);
    assert.equal(row.reactivation.triggers.length, 1);
    assert.equal(row.reactivation.triggers[0].id, "explicit-review");
    assert.equal(result.rejectedSignals.length, 2);
  });

  check("a missing session identity cannot be counted as repeated durable success", () => {
    const events = [
      memoryEvent("no-session-1", "known-a", base, "retrieval-card"),
      { ...memoryEvent("no-session-2", "known-b", base + day, "retrieval-card"), sessionId: "" },
      memoryEvent("no-session-3", "known-c", base + 2 * day, "retrieval-card")
    ];
    const result = evaluate([retrieval], [links[0]], events);
    const dimension = profile(result, retrieval.id).dimensionProfiles.retrieval;
    assert.equal(dimension.successfulSessionCount, 2);
    assert.equal(dimension.unknownSessionSuccessCount, 1);
    assert.equal(dimension.phase, "consolidation");
  });

  check("a recorded independent success begins consolidation even when session or date details are missing", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [memoryEvent("success-without-session-date", "", null, "retrieval-card")]
    );
    const dimension = profile(result, retrieval.id).dimensionProfiles.retrieval;
    assert.equal(dimension.phase, "consolidation");
    assert.equal(dimension.independentSuccessObservationCount, 1);
    assert.equal(dimension.successfulSessionCount, 0);
    assert.equal(dimension.unknownSessionSuccessCount, 1);
    assert.equal(dimension.undatedSuccessObservationCount, 1);
    assert.equal(dimension.successSpanMs, null);
  });

  check("lifecycle policy is deterministic and does not mutate evidence, links or thresholds", () => {
    const targets = [retrieval];
    const linksInput = [links[0]];
    const events = [
      memoryEvent("deterministic-1", "det-a", base, "retrieval-card"),
      memoryEvent("deterministic-2", "det-b", base + day, "retrieval-card"),
      memoryEvent("deterministic-3", "det-c", base + 2 * day, "retrieval-card")
    ];
    const before = JSON.stringify({ targets, linksInput, events });
    const first = evaluate(targets, linksInput, events);
    const second = evaluate(
      [...targets].reverse(),
      [...linksInput].reverse(),
      [...events].reverse()
    );
    assert.deepEqual(first.results, second.results);
    assert.equal(JSON.stringify({ targets, linksInput, events }), before);
  });

  check("thresholds are configurable and invalid values are rejected", () => {
    const custom = evaluate(
      [retrieval],
      [links[0]],
      [memoryEvent("custom-threshold", "custom-session", base, "retrieval-card")],
      [],
      [],
      { thresholds: { maintenanceMinimumSuccessfulSessions: 1, maintenanceMinimumSpanMs: 0 } }
    );
    assert.equal(profile(custom, retrieval.id).phase, "maintenance");
    assert.equal(custom.executionMode, "diagnostic");
    assert.equal(custom.affectsLiveScheduling, false);
    assert.equal(DEFAULT_LEARNING_TARGET_LIFECYCLE_THRESHOLDS.maintenanceMinimumSuccessfulSessions, 3);
    assert.throws(() => assessLearningTargetLifecycle({
      targets: [retrieval], links: [], thresholds: { independentSuccessScoreRatio: 2 }
    }), /between zero and one/);
  });

  check("same-sitting Memory repair resolves the immediate miss but does not begin consolidation", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [
        memoryEvent("same-sitting-missed", "same-sitting", base, "retrieval-card", "didnt_know"),
        memoryEvent("same-sitting-repair", "same-sitting", base + 60_000, "retrieval-card", "easy")
      ]
    );
    const dimension = profile(result, retrieval.id).dimensionProfiles.retrieval;
    assert.equal(dimension.phase, "acquisition");
    assert.equal(dimension.independentSuccessObservationCount, 0);
    assert.equal(dimension.sameSessionRepairSuccessCount, 1);
    assert.equal(dimension.successfulSessionCount, 0);
    assert.equal(dimension.latestComparableOutcomesBySource.memory.classification, "same-session-repair-success");
    assert.match(dimension.phaseReason, /later separate session/);
    assert.equal(profile(result, retrieval.id).reactivation.active, false);
  });

  check("a later separate-session retrieval can begin consolidation after a same-sitting repair", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [
        memoryEvent("delayed-repair-miss", "repair-session", base, "retrieval-card", "didnt_know"),
        memoryEvent("delayed-repair-success", "repair-session", base + 60_000, "retrieval-card", "easy"),
        memoryEvent("delayed-independent-success", "later-session", base + day, "retrieval-card", "easy")
      ]
    );
    const dimension = profile(result, retrieval.id).dimensionProfiles.retrieval;
    assert.equal(dimension.phase, "consolidation");
    assert.equal(dimension.independentSuccessObservationCount, 1);
    assert.equal(dimension.sameSessionRepairSuccessCount, 1);
    assert.equal(dimension.successfulSessionCount, 1);
    assert.equal(dimension.firstSuccessAt, base + day);
  });

  check("a failed different Memory item does not misclassify a new item's success as repair", () => {
    const secondLink = memoryLink(retrieval.id, "second-retrieval-card");
    const result = evaluate(
      [retrieval],
      [links[0], secondLink],
      [
        memoryEvent("different-item-miss", "multi-item-session", base, "retrieval-card", "didnt_know"),
        memoryEvent("different-item-success", "multi-item-session", base + 60_000, "second-retrieval-card", "easy")
      ]
    );
    const dimension = profile(result, retrieval.id).dimensionProfiles.retrieval;
    assert.equal(dimension.phase, "consolidation");
    assert.equal(dimension.independentSuccessObservationCount, 1);
    assert.equal(dimension.sameSessionRepairSuccessCount, 0);
    assert.equal(dimension.successfulSessionCount, 1);
  });

  check("a same-sitting Memory fluctuation does not create a deterioration trigger", () => {
    const result = evaluate(
      [retrieval],
      [links[0]],
      [
        memoryEvent("same-sitting-first-success", "same-session-fluctuation", base, "retrieval-card", "easy"),
        memoryEvent("same-sitting-later-miss", "same-session-fluctuation", base + 60_000, "retrieval-card", "didnt_know")
      ]
    );
    const row = profile(result, retrieval.id);
    const dimension = row.dimensionProfiles.retrieval;
    assert.equal(dimension.phase, "consolidation");
    assert.equal(dimension.deteriorations.length, 0);
    assert.equal(row.reactivation.active, false);
  });

  check("same-sitting repair of a marked exam question part does not count as independent application", () => {
    const partTarget = target("biology:part-repair");
    const partLink = examLink(partTarget.id, "part-repair-question", "application", "b");
    const makePartEvent = (id, occurredAt, exposure, awardedMarks) => examEvent(
      id,
      "part-repair-session",
      occurredAt,
      "part-repair-question",
      {
        exposure,
        parts: [{ partId: "b", awardedMarks, availableMarks: 4 }]
      }
    );
    const result = evaluate(
      [partTarget],
      [partLink],
      [],
      [
        makePartEvent("part-first-miss", base, "unseen", 1),
        makePartEvent("part-same-sitting-repair", base + 60_000, "previously-seen", 4)
      ]
    );
    const dimension = profile(result, partTarget.id).dimensionProfiles.application;
    assert.equal(dimension.phase, "acquisition");
    assert.equal(dimension.independentSuccessObservationCount, 0);
    assert.equal(dimension.sameSessionRepairSuccessCount, 1);
    assert.equal(dimension.successfulSessionCount, 0);
    assert.equal(dimension.latestComparableOutcomesBySource["exam-question"].classification, "same-session-repair-success");
  });

  check("Memory repair and an unseen Exam success remain separate across target dimensions", () => {
    const mixedTarget = target("biology:mixed-repair-dimensions");
    const mixedLinks = [
      memoryLink(mixedTarget.id, "mixed-repair-card", "retrieval"),
      examLink(mixedTarget.id, "mixed-repair-question", "application")
    ];
    const result = evaluate(
      [mixedTarget],
      mixedLinks,
      [
        memoryEvent("mixed-memory-miss", "mixed-scheduler-session", base, "mixed-repair-card", "didnt_know"),
        memoryEvent("mixed-memory-repair", "mixed-scheduler-session", base + 60_000, "mixed-repair-card", "easy")
      ],
      [
        examEvent("mixed-exam-unseen-success", "mixed-scheduler-session", base + 120_000, "mixed-repair-question")
      ]
    );
    const row = profile(result, mixedTarget.id);
    assert.equal(row.dimensionProfiles.retrieval.phase, "acquisition");
    assert.equal(row.dimensionProfiles.retrieval.sameSessionRepairSuccessCount, 1);
    assert.equal(row.dimensionProfiles.application.phase, "consolidation");
    assert.equal(row.dimensionProfiles.application.independentSuccessObservationCount, 1);
    assert.equal(row.phase, "acquisition");
  });

  console.log("\nShared learning-target lifecycle tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
