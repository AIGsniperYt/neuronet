import assert from "node:assert/strict";
import {
  createLearningTargetRecord,
  createPracticeTargetLink
} from "../src/tools/learningTargetModel.js";
import { projectLearningTargetEvidence } from "../src/tools/learningTargetEvidence.js";
import { createAssessmentRecord } from "../src/tools/assessmentModel.js";
import { buildLearningTargetReactivationObligations } from "../src/tools/learningTargetObligationPolicy.js";
import {
  resolveLearningTargetPriorities,
  DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS
} from "../src/tools/learningTargetPriorityPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

const now = 1_800_000_000_000;
function target(id, overrides = {}) {
  return createLearningTargetRecord({
    id,
    subjectId: "biology",
    kind: "concept",
    title: id,
    ...overrides
  }, { now: 1 });
}
function memoryLink(targetId, id, dimension = "retrieval") {
  return createPracticeTargetLink({
    targetId,
    practiceItem: { kind: "memory-card", id },
    relationship: "practises",
    dimension
  }, { now: 2 });
}
function examLink(targetId, id, dimension = "application", partId = null) {
  return createPracticeTargetLink({
    targetId,
    practiceItem: {
      kind: "exam-question",
      id,
      ...(partId ? { partId } : {}),
      contentVersion: 1
    },
    relationship: "assesses",
    dimension
  }, { now: 3 });
}
function project(targets, links, { memory = [], exam = [] } = {}) {
  return projectLearningTargetEvidence({
    targets,
    links,
    memoryEvidence: memory,
    examEvidence: exam
  });
}
function candidate(id, practiceItem, overrides = {}) {
  return { id, practiceItem, ...overrides };
}

export async function run() {
  const osmosis = target("biology:osmosis");
  const cardLink = memoryLink(osmosis.id, "osmosis-card");
  const examQuestionLink = examLink(osmosis.id, "osmosis-question");
  const blankProjection = project([osmosis], [cardLink, examQuestionLink]);

  check("learner-set importance contributes transparently without inventing missing importance", () => {
    const targets = [
      target("importance-high", { importance: "high" }),
      target("importance-normal", { importance: "normal" }),
      target("importance-low", { importance: "low" }),
      target("importance-unknown")
    ];
    const links = targets.map((item, index) => memoryLink(item.id, "importance-card-" + index));
    const candidates = targets.map((item, index) =>
      candidate("importance-candidate-" + index, {
        kind: "memory-card", id: "importance-card-" + index
      })
    );
    const result = resolveLearningTargetPriorities({
      targets,
      links,
      practiceCandidates: candidates,
      now
    });
    assert.equal(result.policyVersion, 3);
    const decisions = new Map(result.decisions.map((item) => [item.targetId, item]));
    const contribution = (id) => decisions.get(id).factors.find((item) => item.name === "importance");
    assert.equal(contribution("importance-high").contribution, 20);
    assert.equal(contribution("importance-normal").contribution, 10);
    assert.equal(contribution("importance-low").contribution, 0);
    assert.equal(contribution("importance-unknown").contribution, 0);
    assert.equal(contribution("importance-unknown").value, null);
    assert.match(contribution("importance-unknown").reason, /remains unknown/);
    assert.deepEqual(result.decisions.map((item) => item.targetId), [
      "importance-high", "importance-normal", "importance-low", "importance-unknown"
    ]);
  });

  check("exam-first application coverage gap becomes an actionable target recommendation", () => {
    const decision = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [cardLink, examQuestionLink],
      evidenceProjection: blankProjection,
      practiceCandidates: [
        candidate("memory-card:osmosis", { kind: "memory-card", id: "osmosis-card" }),
        candidate("exam-question:osmosis", { kind: "exam-question", id: "osmosis-question", contentVersion: 1 })
      ],
      now
    }).decisions[0];
    assert.equal(decision.priorityScore, DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS.applicationCoverageGap);
    assert.equal(decision.recommendedAction.candidateId, "exam-question:osmosis");
    assert.equal(decision.recommendedAction.fit, "build-application-evidence");
    assert.equal(decision.evidenceSignals.applicationCoverageGap, true);
    assert.match(decision.factors.find((item) => item.name === "applicationCoverageGap").reason, /no recorded application evidence/);
  });

  check("confirmed assessment urgency contributes only to explicitly linked targets", () => {
    const assessment = createAssessmentRecord({
      id: "biology-mock",
      subjectId: "biology",
      title: "Biology mock",
      assessmentDate: "2026-12-25",
      status: "active",
      targetIds: [osmosis.id],
      provenance: { confirmed: true, sourceType: "learner-confirmed" }
    }, { now });
    const result = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [cardLink, examQuestionLink],
      evidenceProjection: blankProjection,
      practiceCandidates: [
        candidate("memory-card:osmosis", { kind: "memory-card", id: "osmosis-card" }),
        candidate("exam-question:osmosis", { kind: "exam-question", id: "osmosis-question", contentVersion: 1 })
      ],
      assessments: [assessment],
      todayDateKey: "2026-12-18",
      now
    });
    const decision = result.decisions[0];
    const factor = decision.factors.find((item) => item.name === "assessmentUrgency");
    assert.equal(factor.value, 0.75);
    assert.equal(factor.weight, 80);
    assert.equal(factor.contribution, 60);
    assert.equal(decision.priorityScore, 105);
    assert.equal(decision.assessmentSignal.selectedAssessment.assessmentId, "biology-mock");
    assert.match(factor.reason, /7 days away/);
  });

  check("assessment priority does not infer target mappings from subject alone", () => {
    const assessment = createAssessmentRecord({
      id: "biology-unmapped-mock",
      subjectId: "biology",
      title: "Unmapped Biology mock",
      assessmentDate: "2026-12-19",
      status: "active",
      targetIds: [],
      provenance: { confirmed: true, sourceType: "learner-confirmed" }
    }, { now });
    const result = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [cardLink, examQuestionLink],
      evidenceProjection: blankProjection,
      practiceCandidates: [
        candidate("memory-card:osmosis", { kind: "memory-card", id: "osmosis-card" }),
        candidate("exam-question:osmosis", { kind: "exam-question", id: "osmosis-question", contentVersion: 1 })
      ],
      assessments: [assessment],
      todayDateKey: "2026-12-18",
      now
    });
    const factor = result.decisions[0].factors.find((item) => item.name === "assessmentUrgency");
    assert.equal(factor.value, 0);
    assert.equal(factor.contribution, 0);
  });

  check("assessment records require an explicit local date key in the shared priority resolver", () => {
    const assessment = createAssessmentRecord({
      id: "biology-date-key-required",
      subjectId: "biology",
      title: "Biology mock",
      assessmentDate: "2026-12-25",
      targetIds: [osmosis.id],
      provenance: { confirmed: true, sourceType: "learner-confirmed" }
    }, { now });
    assert.throws(() => resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [cardLink, examQuestionLink],
      evidenceProjection: blankProjection,
      practiceCandidates: [],
      assessments: [assessment],
      now
    }), /todayDateKey is required/);
  });

  check("failed independent retrieval selects a Memory repair action without interpreting it as exam marks", () => {
    const evidence = project([osmosis], [cardLink, examQuestionLink], {
      memory: [{
        id: "memory-fail",
        occurredAt: now - 1000,
        target: { kind: "card", id: "osmosis-card" },
        action: { type: "retrieval" },
        outcome: { grade: "didnt_know", responseTimeMs: 8000 },
        provenance: { modelVersion: "memory-srs-current" }
      }]
    });
    const result = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [cardLink, examQuestionLink],
      evidenceProjection: evidence,
      practiceCandidates: [
        candidate("memory-card:osmosis", { kind: "memory-card", id: "osmosis-card" }),
        candidate("exam-question:osmosis", { kind: "exam-question", id: "osmosis-question", contentVersion: 1 })
      ],
      now
    });
    const decision = result.decisions[0];
    assert.equal(decision.evidenceSignals.retrieval.latestGrade, "didnt_know");
    assert.equal(decision.evidenceSignals.retrieval.repairSignal, true);
    assert.equal(decision.evidenceSignals.application.latestScoreRatio, null);
    assert.equal(decision.recommendedAction.fit, "repair-independent-retrieval");
    assert.equal(decision.recommendedAction.activity, "memory");
    assert.equal(decision.factors.find((item) => item.name === "repairSignal").contribution, 30);
  });

  check("low exam marks create a scoped application repair signal", () => {
    const evidence = project([osmosis], [examQuestionLink], {
      exam: [{
        id: "exam-low",
        occurredAt: now - 500,
        target: { kind: "exam-question", id: "osmosis-question" },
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
      }]
    });
    const decision = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [examQuestionLink],
      evidenceProjection: evidence,
      practiceCandidates: [
        candidate("exam-question:osmosis", { kind: "exam-question", id: "osmosis-question", contentVersion: 1 })
      ],
      now
    }).decisions[0];
    assert.equal(decision.evidenceSignals.application.latestScoreRatio, 0.25);
    assert.equal(decision.evidenceSignals.application.repairSignal, true);
    assert.equal(decision.evidenceSignals.confidence.lowSignal, false);
    assert.equal(decision.recommendedAction.fit, "repair-application");
  });

  check("high marks with low confidence trigger verification, not a correctness penalty", () => {
    const evidence = project([osmosis], [examQuestionLink], {
      exam: [{
        id: "exam-low-confidence",
        occurredAt: now - 500,
        target: { kind: "exam-question", id: "osmosis-question" },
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
      }]
    });
    const decision = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [examQuestionLink],
      evidenceProjection: evidence,
      practiceCandidates: [
        candidate("exam-question:osmosis", { kind: "exam-question", id: "osmosis-question", contentVersion: 1 })
      ],
      now
    }).decisions[0];
    assert.equal(decision.evidenceSignals.application.repairSignal, false);
    assert.equal(decision.evidenceSignals.confidence.value, 0.3);
    assert.equal(decision.evidenceSignals.confidence.lowSignal, true);
    assert.equal(decision.recommendedAction.fit, "verify-low-confidence");
    assert.equal(decision.factors.find((item) => item.name === "uncertainty").contribution, 18);
  });

  check("low confidence recommends exam verification rather than an unrelated Memory prompt", () => {
    const evidence = project([osmosis], [cardLink, examQuestionLink], {
      exam: [{
        id: "exam-low-confidence-memory-action",
        occurredAt: now - 400,
        target: { kind: "exam-question", id: "osmosis-question" },
        questionVersion: 1,
        outcome: {
          awardedMarks: 4,
          availableMarks: 4,
          scoreRatio: 1,
          confidence: 0.2,
          markingStatus: "self-marked",
          markingSource: "mark-scheme"
        },
        parts: []
      }]
    });
    const decision = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [cardLink, examQuestionLink],
      evidenceProjection: evidence,
      practiceCandidates: [
        candidate("memory-card:osmosis", { kind: "memory-card", id: "osmosis-card" })
      ],
      now
    }).decisions[0];
    assert.equal(decision.evidenceSignals.confidence.lowSignal, true);
    assert.equal(decision.recommendedAction.fit, "supporting-memory-practice");
    assert.equal(decision.recommendedAction.activity, "memory");
  });

  check("understanding coverage does not masquerade as missing application evidence", () => {
    const targetA = target("biology:understanding-only");
    const understandingLink = examLink(targetA.id, "understanding-question", "understanding");
    const result = resolveLearningTargetPriorities({
      targets: [targetA],
      links: [understandingLink],
      evidenceProjection: project([targetA], [understandingLink]),
      practiceCandidates: [
        candidate("understanding-question", {
          kind: "exam-question", id: "understanding-question", contentVersion: 1
        })
      ],
      now
    });
    const decision = result.decisions[0];
    assert.equal(decision.evidenceSignals.applicationCoverageGap, true);
    assert.equal(decision.factors.find((item) => item.name === "applicationCoverageGap").value, false);
    assert.equal(decision.recommendedAction.fit, "exam-first-practice");
  });

  check("low confidence recommends a question mapped to the same dimension that received the confidence report", () => {
    const targetA = target("biology:confidence-dimension");
    const applicationLink = examLink(targetA.id, "confidence-application", "application");
    const understandingLink = examLink(targetA.id, "confidence-understanding", "understanding");
    const evidence = project([targetA], [applicationLink, understandingLink], {
      exam: [{
        id: "confidence-application-attempt",
        occurredAt: now - 100,
        target: { kind: "exam-question", id: "confidence-application" },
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
      }]
    });
    const result = resolveLearningTargetPriorities({
      targets: [targetA],
      links: [applicationLink, understandingLink],
      evidenceProjection: evidence,
      practiceCandidates: [
        candidate("understanding-check", {
          kind: "exam-question", id: "confidence-understanding", contentVersion: 1
        }),
        candidate("application-check", {
          kind: "exam-question", id: "confidence-application", contentVersion: 1
        })
      ],
      now
    });
    const decision = result.decisions[0];
    assert.equal(decision.evidenceSignals.confidence.dimension, "application");
    assert.equal(decision.recommendedAction.candidateId, "application-check");
    assert.equal(decision.recommendedAction.fit, "verify-low-confidence");
    assert.equal(decision.alternatives[0].candidateId, "understanding-check");
    assert.equal(decision.alternatives[0].fit, "exam-first-practice");
  });

  check("unknown marks and confidence remain unknown and do not trigger fabricated weakness", () => {
    const evidence = project([osmosis], [examQuestionLink], {
      exam: [{
        id: "exam-unmarked",
        occurredAt: now - 500,
        target: { kind: "exam-question", id: "osmosis-question" },
        questionVersion: 1,
        outcome: {
          awardedMarks: null,
          availableMarks: null,
          scoreRatio: null,
          confidence: null,
          markingStatus: "unmarked",
          markingSource: "unknown"
        },
        parts: []
      }]
    });
    const decision = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [examQuestionLink],
      evidenceProjection: evidence,
      practiceCandidates: [
        candidate("exam-question:osmosis", { kind: "exam-question", id: "osmosis-question", contentVersion: 1 })
      ],
      now
    }).decisions[0];
    assert.equal(decision.evidenceSignals.application.latestScoreRatio, null);
    assert.equal(decision.evidenceSignals.application.repairSignal, false);
    assert.equal(decision.evidenceSignals.confidence.value, null);
    assert.equal(decision.evidenceSignals.confidence.lowSignal, false);
    assert.equal(decision.priorityScore, 0);
  });

  check("weak understanding evidence selects an understanding repair action, not application repair", () => {
    const targetA = target("biology:understanding-repair");
    const link = examLink(targetA.id, "understanding-repair-question", "understanding");
    const evidence = project([targetA], [link], {
      exam: [{
        id: "understanding-repair-attempt",
        occurredAt: now - 200,
        target: { kind: "exam-question", id: "understanding-repair-question" },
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
      }]
    });
    const decision = resolveLearningTargetPriorities({
      targets: [targetA],
      links: [link],
      evidenceProjection: evidence,
      practiceCandidates: [
        candidate("understanding-repair-action", {
          kind: "exam-question",
          id: "understanding-repair-question",
          contentVersion: 1
        })
      ],
      now
    }).decisions[0];
    assert.equal(decision.recommendedAction.fit, "repair-understanding");
    assert.match(decision.recommendedAction.fitReason, /understanding dimension/);
    assert.match(decision.recommendedAction.fitReason, /0.75/);
    assert.equal(decision.factors.find((item) => item.name === "repairSignal").value, true);
    assert.equal(decision.factors.find((item) => item.name === "applicationCoverageGap").value, false);
  });

  check("evidence signals only increase priority when a matching repair action is available", () => {
    const evidence = project([osmosis], [cardLink, examQuestionLink], {
      memory: [{
        id: "memory-repair-without-action",
        occurredAt: now - 200,
        target: { kind: "card", id: "osmosis-card" },
        action: { type: "retrieval" },
        outcome: { grade: "didnt_know" }
      }]
    });
    const decision = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [cardLink, examQuestionLink],
      evidenceProjection: evidence,
      practiceCandidates: [
        candidate("exam-only-action", {
          kind: "exam-question", id: "osmosis-question", contentVersion: 1
        })
      ],
      now
    }).decisions[0];
    assert.equal(decision.evidenceSignals.retrieval.repairSignal, true);
    assert.equal(decision.availableActionSignals.repairActionAvailable, false);
    assert.equal(decision.factors.find((item) => item.name === "repairSignal").value, false);
    assert.match(decision.factors.find((item) => item.name === "repairSignal").reason, /no matching practice action/);
  });

  check("low confidence does not add priority when no linked exam verification action is available", () => {
    const evidence = project([osmosis], [cardLink, examQuestionLink], {
      exam: [{
        id: "low-confidence-without-exam-action",
        occurredAt: now - 100,
        target: { kind: "exam-question", id: "osmosis-question" },
        questionVersion: 1,
        outcome: {
          awardedMarks: 4,
          availableMarks: 4,
          scoreRatio: 1,
          confidence: 0.2,
          markingStatus: "self-marked",
          markingSource: "mark-scheme"
        },
        parts: []
      }]
    });
    const decision = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [cardLink, examQuestionLink],
      evidenceProjection: evidence,
      practiceCandidates: [
        candidate("memory-only-action", { kind: "memory-card", id: "osmosis-card" })
      ],
      now
    }).decisions[0];
    assert.equal(decision.evidenceSignals.confidence.lowSignal, true);
    assert.equal(decision.availableActionSignals.confidenceActionAvailable, false);
    assert.equal(decision.factors.find((item) => item.name === "uncertainty").value, false);
    assert.equal(decision.recommendedAction.fit, "supporting-memory-practice");
  });

  check("exact score and confidence thresholds do not trigger low-evidence signals", () => {
    const evidence = project([osmosis], [examQuestionLink], {
      exam: [{
        id: "threshold-boundary-attempt",
        occurredAt: now - 100,
        target: { kind: "exam-question", id: "osmosis-question" },
        questionVersion: 1,
        outcome: {
          awardedMarks: 3,
          availableMarks: 4,
          scoreRatio: 0.75,
          confidence: 0.6,
          markingStatus: "self-marked",
          markingSource: "mark-scheme"
        },
        parts: []
      }]
    });
    const decision = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [examQuestionLink],
      evidenceProjection: evidence,
      practiceCandidates: [
        candidate("threshold-action", {
          kind: "exam-question", id: "osmosis-question", contentVersion: 1
        })
      ],
      now
    }).decisions[0];
    assert.equal(decision.evidenceSignals.application.repairSignal, false);
    assert.equal(decision.evidenceSignals.confidence.lowSignal, false);
    assert.equal(decision.recommendedAction.fit, "exam-first-practice");
  });

  check("Memory recall linked to application does not count as an exam application attempt", () => {
    const memoryApplicationLink = createPracticeTargetLink({
      targetId: osmosis.id,
      practiceItem: { kind: "memory-card", id: "osmosis-card" },
      relationship: "practises",
      dimension: "application"
    }, { now: 12 });
    const evidence = project([osmosis], [memoryApplicationLink], {
      memory: [{
        id: "memory-application-tagged",
        occurredAt: now - 100,
        target: { kind: "card", id: "osmosis-card" },
        action: { type: "retrieval" },
        outcome: { grade: "easy" }
      }]
    });
    const decision = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [memoryApplicationLink],
      evidenceProjection: evidence,
      practiceCandidates: [
        candidate("memory-application-action", { kind: "memory-card", id: "osmosis-card" })
      ],
      now
    }).decisions[0];
    assert.equal(decision.evidenceSignals.application.hasEvidence, false);
    assert.equal(decision.evidenceSignals.applicationCoverageGap, true);
    assert.equal(decision.availableActionSignals.applicationActionAvailable, false);
    assert.equal(decision.factors.find((item) => item.name === "applicationCoverageGap").value, false);
  });

  check("exam marks linked to retrieval remain exam marks, not Memory recall grades", () => {
    const targetA = target("biology:exam-retrieval");
    const link = examLink(targetA.id, "retrieval-question", "retrieval", "a");
    const evidence = project([targetA], [link], {
      exam: [{
        id: "exam-retrieval-attempt",
        occurredAt: now - 100,
        target: { kind: "exam-question", id: "retrieval-question" },
        questionVersion: 1,
        outcome: {
          awardedMarks: 1,
          availableMarks: 4,
          scoreRatio: 0.25,
          confidence: 0.8,
          markingStatus: "self-marked",
          markingSource: "mark-scheme"
        },
        parts: [{
          partId: "a",
          awardedMarks: 1,
          availableMarks: 4,
          skillIds: ["recall"]
        }]
      }]
    });
    const decision = resolveLearningTargetPriorities({
      targets: [targetA],
      links: [link],
      evidenceProjection: evidence,
      practiceCandidates: [
        candidate("retrieval-question", {
          kind: "exam-question", id: "retrieval-question", contentVersion: 1
        })
      ],
      now
    }).decisions[0];
    assert.equal(decision.evidenceSignals.retrieval.latestGrade, null);
    assert.equal(decision.evidenceSignals.dimensionSignals.retrieval.latestScoreRatio, 0.25);
    assert.ok(decision.evidenceSignals.repairDimensions.includes("retrieval"));
    assert.equal(decision.recommendedAction.fit, "repair-retrieval-evidence");
  });

  check("whole-question mapping supports parts but part mappings stay isolated", () => {
    const targetA = target("biology:whole");
    const targetB = target("biology:part-a");
    const whole = examLink(targetA.id, "multi-part-question", "application");
    const partA = examLink(targetB.id, "multi-part-question", "understanding", "a");
    const result = resolveLearningTargetPriorities({
      targets: [targetA, targetB],
      links: [whole, partA],
      evidenceProjection: project([targetA, targetB], [whole, partA]),
      practiceCandidates: [
        candidate("q-whole", { kind: "exam-question", id: "multi-part-question", contentVersion: 1 }, { userSelected: true }),
        candidate("q-part-a", { kind: "exam-question", id: "multi-part-question", partId: "a", contentVersion: 1 }),
        candidate("q-part-b", { kind: "exam-question", id: "multi-part-question", partId: "b", contentVersion: 1 }),
        candidate("q-unmapped", { kind: "exam-question", id: "not-linked-question", contentVersion: 1 })
      ],
      now
    });
    const a = result.decisions.find((item) => item.targetId === targetA.id);
    const b = result.decisions.find((item) => item.targetId === targetB.id);
    assert.deepEqual(a.alternatives.map((item) => item.candidateId).sort(), ["q-part-a", "q-part-b"]);
    assert.equal(a.recommendedAction.candidateId, "q-whole");
    assert.deepEqual(b.alternatives.map((item) => item.candidateId), ["q-part-a"]);
    assert.equal(b.recommendedAction.candidateId, "q-whole");
    assert.ok(b.recommendedAction.associations.some((association) =>
      association.practiceItem.partId === "a"
    ));
    assert.ok(b.alternatives[0].associations.some((association) =>
      association.practiceItem.partId === "a"
    ));
    assert.equal(result.unmappedCandidateCount, 1);
  });

  check("due, user-selected and future-obligation factors remain independently explainable", () => {
    const targetA = target("biology:urgent");
    const targetB = target("biology:ordinary");
    const linkA = examLink(targetA.id, "urgent-question");
    const linkB = examLink(targetB.id, "ordinary-question");
    const result = resolveLearningTargetPriorities({
      targets: [targetA, targetB],
      links: [linkA, linkB],
      evidenceProjection: project([targetA, targetB], [linkA, linkB]),
      practiceCandidates: [
        candidate("urgent", { kind: "exam-question", id: "urgent-question", contentVersion: 1 }, {
          dueAt: now - 100,
          isDue: true,
          futureObligation: true,
          userSelected: true
        }),
        candidate("ordinary", { kind: "exam-question", id: "ordinary-question", contentVersion: 1 })
      ],
      now
    });
    assert.equal(result.decisions[0].targetId, targetA.id);
    assert.equal(result.decisions[0].priorityScore, 325);
    assert.deepEqual(result.decisions[0].factors.filter((item) => item.value).map((item) => item.name),
      ["userSelected", "futureObligation", "due", "applicationCoverageGap"]);
    assert.equal(result.decisions[0].recommendedAction.fit, "continue-unresolved-work");
  });

  check("unmapped candidates receive shared selected, due and obligation decisions without targets", () => {
    const result = resolveLearningTargetPriorities({
      targets: [],
      links: [],
      practiceCandidates: [
        candidate("carried", { kind: "memory-card", id: "carried-card" }, {
          userSelected: true,
          futureObligation: true,
          dueAt: now - 100
        }),
        candidate("reactivation", { kind: "memory-card", id: "reactivation-card" }, {
          reactivationObligations: [{ id: "reactivation-trigger", dimension: "retrieval" }]
        }),
        candidate("ordinary", { kind: "exam-question", id: "ordinary-question", contentVersion: 1 })
      ],
      now
    });
    assert.equal(result.targetCount, 0);
    assert.equal(result.unmappedCandidateCount, 3);
    const carried = result.unmappedCandidateDecisions.find((item) => item.candidateId === "carried");
    assert.equal(carried.priorityScore, 280);
    assert.deepEqual(carried.factors.filter((item) => item.value).map((item) => item.name),
      ["userSelected", "futureObligation", "due"]);
    const reactivation = result.unmappedCandidateDecisions.find((item) => item.candidateId === "reactivation");
    assert.equal(reactivation.priorityScore, DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS.futureObligation);
    assert.deepEqual(reactivation.factors.filter((item) => item.value).map((item) => item.name),
      ["futureObligation"]);
    const ordinary = result.unmappedCandidateDecisions.find((item) => item.candidateId === "ordinary");
    assert.equal(ordinary.priorityScore, 0);

    const mixed = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [cardLink],
      evidenceProjection: project([osmosis], [cardLink]),
      practiceCandidates: [
        candidate("mapped-card", { kind: "memory-card", id: "osmosis-card" }),
        candidate("unmapped-obligation", { kind: "memory-card", id: "unmapped-card" }, {
          futureObligation: true
        })
      ],
      now
    });
    assert.equal(mixed.targetCount, 1);
    assert.equal(
      mixed.unmappedCandidateDecisions.find((item) => item.candidateId === "unmapped-obligation").priorityScore,
      DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS.futureObligation
    );
  });

  check("archived targets are excluded from actionable decisions and counted transparently", () => {
    const archived = target("biology:archived", { status: "archived" });
    const link = examLink(archived.id, "archived-question");
    const result = resolveLearningTargetPriorities({
      targets: [archived],
      links: [link],
      evidenceProjection: project([archived], [link]),
      practiceCandidates: [
        candidate("archived-q", { kind: "exam-question", id: "archived-question", contentVersion: 1 })
      ],
      now
    });
    assert.equal(result.targetCount, 0);
    assert.equal(result.inactiveTargetCount, 1);
    assert.equal(result.actionableTargetCount, 0);
  });

  check("resolver is deterministic and does not mutate target, links, or candidates", () => {
    const targets = [osmosis];
    const links = [cardLink, examQuestionLink];
    const candidates = [
      candidate("q", { kind: "exam-question", id: "osmosis-question", contentVersion: 1 }),
      candidate("card", { kind: "memory-card", id: "osmosis-card" })
    ];
    const before = JSON.stringify({ targets, links, candidates, blankProjection });
    const first = resolveLearningTargetPriorities({
      targets, links, evidenceProjection: blankProjection, practiceCandidates: candidates, now
    });
    const second = resolveLearningTargetPriorities({
      targets: [...targets].reverse(),
      links: [...links].reverse(),
      evidenceProjection: blankProjection,
      practiceCandidates: [...candidates].reverse(),
      now
    });
    assert.deepEqual(first, second);
    assert.equal(JSON.stringify({ targets, links, candidates, blankProjection }), before);
    assert.equal(first.scoreMeaning, "decision priority only; not mastery or competence");
  });

  check("lifecycle stage guides an available action without changing the priority score", () => {
    const lifecycleProfile = {
      targetId: osmosis.id,
      phase: "acquisition",
      phaseReason: "Application has no independent success.",
      dimensionProfiles: {
        retrieval: { phase: "maintenance" },
        application: { phase: "acquisition" }
      },
      reactivation: { active: false, triggers: [] }
    };
    const result = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [cardLink, examQuestionLink],
      evidenceProjection: blankProjection,
      lifecycleProfilesByTargetId: new Map([[osmosis.id, lifecycleProfile]]),
      practiceCandidates: [
        candidate("memory-card:osmosis", { kind: "memory-card", id: "osmosis-card" }),
        candidate("exam-question:osmosis", {
          kind: "exam-question", id: "osmosis-question", contentVersion: 1
        })
      ],
      now
    });
    const decision = result.decisions[0];
    assert.equal(decision.priorityScore, 45);
    assert.equal(decision.lifecycle.phase, "acquisition");
    assert.equal(decision.recommendedAction.candidateId, "exam-question:osmosis");
    assert.equal(decision.recommendedAction.fit, "build-application-evidence");
    assert.equal(decision.recommendedAction.lifecycleDimensionStages.application, "acquisition");
    assert.equal(decision.recommendedAction.lifecycleStage, "acquisition");
    assert.equal(decision.alternatives[0].fit, "supporting-memory-practice");
  });

  check("active reactivation elevates only the matching source and dimension action", () => {
    const lifecycleProfile = {
      targetId: osmosis.id,
      phase: "consolidation",
      phaseReason: "Independent retrieval has begun.",
      dimensionProfiles: {
        retrieval: { phase: "maintenance" },
        application: { phase: "consolidation" }
      },
      reactivation: {
        active: true,
        triggers: [{
          id: "memory-deterioration",
          type: "observed-deterioration",
          source: "memory",
          dimension: "retrieval",
          reason: "A later Memory retrieval was unsuccessful after earlier confident retrieval."
        }]
      }
    };
    const obligationPolicy = buildLearningTargetReactivationObligations({
      targets: [osmosis],
      links: [cardLink, examQuestionLink],
      lifecycleProfiles: [lifecycleProfile],
      now
    });
    const memoryObligations = obligationPolicy.obligations;
    assert.equal(obligationPolicy.obligationCount, 1);
    assert.equal(memoryObligations[0].itemId, "memory:osmosis-card");

    const result = resolveLearningTargetPriorities({
      targets: [osmosis],
      links: [cardLink, examQuestionLink],
      evidenceProjection: blankProjection,
      lifecycleProfilesByTargetId: new Map([[osmosis.id, lifecycleProfile]]),
      practiceCandidates: [
        candidate("memory-card:osmosis", { kind: "memory-card", id: "osmosis-card" }, {
          reactivationObligations: memoryObligations
        }),
        candidate("exam-question:osmosis", {
          kind: "exam-question", id: "osmosis-question", contentVersion: 1
        })
      ],
      now
    });
    const decision = result.decisions[0];
    assert.equal(decision.recommendedAction.candidateId, "memory-card:osmosis");
    assert.equal(decision.recommendedAction.fit, "reactivate-target");
    assert.equal(decision.recommendedAction.reactivationRecommended, true);
    assert.equal(decision.alternatives[0].reactivationRecommended, false);
    assert.equal(decision.alternatives[0].activity, "exam-question");
    assert.equal(decision.priorityScore, 45);
  });

  check("invalid IDs, duplicate candidate IDs and invalid parameters are rejected", () => {
    assert.throws(() => resolveLearningTargetPriorities({
      targets: [osmosis], links: [cardLink], practiceCandidates: [{ practiceItem: { kind: "memory-card", id: "osmosis-card" } }], now
    }), /stable id/);
    assert.throws(() => resolveLearningTargetPriorities({
      targets: [osmosis], links: [cardLink], practiceCandidates: [
        candidate("duplicate", { kind: "memory-card", id: "osmosis-card" }),
        candidate("duplicate", { kind: "memory-card", id: "osmosis-card" })
      ], now
    }), /Duplicate practice candidate ID/);
    assert.throws(() => resolveLearningTargetPriorities({
      targets: [osmosis], links: [cardLink], practiceCandidates: [], weights: { due: -1 }, now
    }), /finite non-negative/);
    assert.throws(() => resolveLearningTargetPriorities({
      targets: [osmosis], links: [cardLink], practiceCandidates: [], thresholds: { lowConfidence: 2 }, now
    }), /between zero and one/);
  });

  console.log("\nShared target priority policy tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
