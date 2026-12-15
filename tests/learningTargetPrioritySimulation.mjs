import assert from "node:assert/strict";
import {
  createLearningTargetRecord,
  createPracticeTargetLink
} from "../src/tools/learningTargetModel.js";
import { projectLearningTargetEvidence } from "../src/tools/learningTargetEvidence.js";
import { harmonizeMixedActivityPriorities } from "../src/tools/mixedLearningSessionPolicy.js";
import {
  DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS,
  resolveLearningTargetPriorities
} from "../src/tools/learningTargetPriorityPolicy.js";

function target(id) {
  return createLearningTargetRecord({
    id,
    subjectId: "biology",
    kind: "concept",
    title: id
  }, { now: 1 });
}

function memoryLink(targetId, id) {
  return createPracticeTargetLink({
    targetId,
    practiceItem: { kind: "memory-card", id },
    relationship: "practises",
    dimension: "retrieval"
  }, { now: 2 });
}

function examLink(targetId, id, dimension = "application") {
  return createPracticeTargetLink({
    targetId,
    practiceItem: { kind: "exam-question", id, contentVersion: 1 },
    relationship: "assesses",
    dimension
  }, { now: 3 });
}

function candidate(id, practiceItem, overrides = {}) {
  return { id, practiceItem, ...overrides };
}

function project(targets, links, memoryEvidence = [], examEvidence = []) {
  return projectLearningTargetEvidence({ targets, links, memoryEvidence, examEvidence });
}

export async function run() {
  const now = 1_800_000_000_000;
  const retrievalTarget = target("biology:retrieval-repair");
  const applicationTarget = target("biology:application-weakness");
  const coverageTarget = target("biology:application-gap");
  const obligationTarget = target("biology:unfinished-work");
  const selectedTarget = target("biology:selected-work");
  const allTargets = [
    retrievalTarget,
    applicationTarget,
    coverageTarget,
    obligationTarget,
    selectedTarget
  ];
  const links = [
    memoryLink(retrievalTarget.id, "retrieval-card"),
    examLink(retrievalTarget.id, "retrieval-check", "understanding"),
    examLink(applicationTarget.id, "weak-application"),
    examLink(coverageTarget.id, "new-application"),
    examLink(obligationTarget.id, "unfinished-question", "understanding"),
    examLink(selectedTarget.id, "selected-question", "understanding")
  ];
  const memoryEvents = [{
    id: "retrieval-failed",
    occurredAt: now - 1000,
    target: { kind: "card", id: "retrieval-card" },
    action: { type: "retrieval" },
    outcome: { grade: "didnt_know", responseTimeMs: 4000 },
    provenance: { modelVersion: "memory-srs-current" }
  }];
  const examEvents = [{
    id: "application-low-marks",
    occurredAt: now - 900,
    target: { kind: "exam-question", id: "weak-application" },
    questionVersion: 1,
    outcome: {
      awardedMarks: 1,
      availableMarks: 4,
      scoreRatio: 0.25,
      confidence: 0.9,
      markingStatus: "self-marked",
      markingSource: "mark-scheme"
    },
    parts: []
  }, {
    id: "selected-high-marks-low-confidence",
    occurredAt: now - 800,
    target: { kind: "exam-question", id: "selected-question" },
    questionVersion: 1,
    outcome: {
      awardedMarks: 4,
      availableMarks: 4,
      scoreRatio: 1,
      confidence: 0.3,
      markingStatus: "self-marked",
      markingSource: "mark-scheme"
    },
    parts: []
  }];
  const projection = project(allTargets, links, memoryEvents, examEvents);
  const candidates = [
    candidate("memory:retrieval", { kind: "memory-card", id: "retrieval-card" }, { priorityScore: 90 }),
    candidate("exam:retrieval-check", { kind: "exam-question", id: "retrieval-check", contentVersion: 1 }, { priorityScore: 20 }),
    candidate("exam:weak-application", { kind: "exam-question", id: "weak-application", contentVersion: 1 }, { priorityScore: 10 }),
    candidate("exam:new-application", { kind: "exam-question", id: "new-application", contentVersion: 1 }, { priorityScore: 5 }),
    candidate("exam:unfinished", { kind: "exam-question", id: "unfinished-question", contentVersion: 1 }, { futureObligation: true }),
    candidate("exam:selected", { kind: "exam-question", id: "selected-question", contentVersion: 1 }, { userSelected: true }),
    candidate("unmapped", { kind: "exam-question", id: "unmapped-question", contentVersion: 1 })
  ];

  const baseline = resolveLearningTargetPriorities({
    targets: allTargets,
    links,
    evidenceProjection: projection,
    practiceCandidates: candidates,
    now
  });
  const byId = new Map(baseline.decisions.map((decision) => [decision.targetId, decision]));

  assert.equal(byId.get(retrievalTarget.id).recommendedAction.fit, "repair-independent-retrieval");
  assert.equal(byId.get(retrievalTarget.id).priorityScore, 30);
  assert.equal(byId.get(applicationTarget.id).recommendedAction.fit, "repair-application");
  assert.equal(byId.get(applicationTarget.id).priorityScore, 30);
  assert.equal(byId.get(coverageTarget.id).recommendedAction.fit, "build-application-evidence");
  assert.equal(byId.get(coverageTarget.id).priorityScore, 45);
  assert.equal(byId.get(obligationTarget.id).recommendedAction.fit, "continue-unresolved-work");
  assert.equal(byId.get(obligationTarget.id).priorityScore, 125);
  assert.equal(byId.get(selectedTarget.id).recommendedAction.fit, "verify-low-confidence");
  assert.equal(byId.get(selectedTarget.id).priorityScore, 118);
  assert.equal(baseline.unmappedCandidateCount, 1);

  for (const decision of baseline.decisions) {
    const recomputed = decision.factors.reduce((sum, factor) => sum + factor.contribution, 0);
    assert.equal(decision.priorityScore, recomputed, "factor contributions must sum to the displayed score");
    assert.ok(decision.factors.every((factor) =>
      factor.contribution >= 0 && factor.weight >= 0
    ));
  }

  const alternativeWeights = [
    { ...DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS, repairSignal: 5 },
    { ...DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS, applicationCoverageGap: 90 },
    Object.fromEntries(Object.keys(DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS).map((key) => [key, 0]))
  ];
  for (const weights of alternativeWeights) {
    const result = resolveLearningTargetPriorities({
      targets: allTargets,
      links,
      evidenceProjection: projection,
      practiceCandidates: candidates,
      now,
      weights
    });
    for (const decision of result.decisions) {
      assert.equal(
        decision.priorityScore,
        decision.factors.reduce((sum, factor) => sum + factor.contribution, 0)
      );
      assert.ok(Number.isFinite(decision.priorityScore) && decision.priorityScore >= 0);
      assert.equal(
        decision.recommendedAction?.candidateId,
        byId.get(decision.targetId).recommendedAction?.candidateId,
        "changing score weights must not silently change which action fits the target"
      );
    }
  }

  // Compare the target-aware recommendation with today's cross-activity
  // percentile rule for one meaningful disagreement. The older rule favours
  // the exam item because of its provisional exam bonus; the target rule
  // favours the Memory item because the learner just failed its retrieval.
  const divergenceTarget = target("biology:policy-comparison");
  const divergenceLinks = [
    memoryLink(divergenceTarget.id, "comparison-card"),
    examLink(divergenceTarget.id, "comparison-question", "understanding")
  ];
  const divergenceProjection = project(
    [divergenceTarget],
    divergenceLinks,
    [{
      id: "comparison-failed-memory",
      occurredAt: now - 500,
      target: { kind: "card", id: "comparison-card" },
      action: { type: "retrieval" },
      outcome: { grade: "didnt_know" }
    }]
  );
  const comparisonCandidates = [
    candidate("memory:comparison-card", { kind: "memory-card", id: "comparison-card" }, { priorityScore: 100 }),
    candidate("exam-question:comparison-question", {
      kind: "exam-question", id: "comparison-question", contentVersion: 1
    }, { priorityScore: 10 })
  ];
  const legacyOrder = harmonizeMixedActivityPriorities([
    { id: "memory:comparison-card", activity: "memory", priorityScore: 100 },
    { id: "exam-question:comparison-question", activity: "exam-question", priorityScore: 10 }
  ]).sort((left, right) => right.priorityScore - left.priorityScore ||
    left.id.localeCompare(right.id));
  const targetDecision = resolveLearningTargetPriorities({
    targets: [divergenceTarget],
    links: divergenceLinks,
    evidenceProjection: divergenceProjection,
    practiceCandidates: comparisonCandidates,
    now
  }).decisions[0];

  assert.equal(legacyOrder[0].activity, "exam-question");
  assert.equal(targetDecision.recommendedAction.activity, "memory");
  assert.equal(targetDecision.recommendedAction.fit, "repair-independent-retrieval");
  assert.ok(targetDecision.factors.find((factor) => factor.name === "repairSignal").value);

  console.log("Shared target priority simulation: 5 scenarios and 3 weight configurations passed.");
  console.log("Legacy/target-aware comparison: one explained ranking divergence recorded.");
  return { passed: 1, failed: 0 };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
