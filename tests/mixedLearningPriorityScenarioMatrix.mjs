import assert from "node:assert/strict";
import {
  buildMixedLearningSessionPlan,
  harmonizeMixedActivityPriorities
} from "../src/tools/mixedLearningSessionPolicy.js";
import {
  createLearningTargetRecord,
  createPracticeTargetLink
} from "../src/tools/learningTargetModel.js";

export const SHARED_TARGET_PRIORITY_INTEGRATION_MATRIX_VERSION = 1;

const minute = 60_000;
const now = 5_000;
const availability = 20 * minute;
const history = [20, 24, 22, 26].map((value) => value * minute);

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

function target(id, title) {
  return createLearningTargetRecord({
    id,
    subjectId: "biology",
    kind: "concept",
    title
  }, { now: 1 });
}

function memoryLink(targetId, id, dimension = null, relationship = "supports", createdAt = 2) {
  return createPracticeTargetLink({
    targetId,
    practiceItem: { kind: "memory-card", id },
    relationship,
    dimension
  }, { now: createdAt });
}

function examLink(targetId, id, dimension, createdAt = 3) {
  return createPracticeTargetLink({
    targetId,
    practiceItem: { kind: "exam-question", id, contentVersion: 1 },
    relationship: "assesses",
    dimension
  }, { now: createdAt });
}

function question(id) {
  return {
    id,
    prompt: "Explain the relevant membrane transport process.",
    contentVersion: 1,
    totalMarks: 4,
    context: { subjectId: "biology", topicIds: ["membranes"] },
    status: "active"
  };
}

function makePlan({
  memoryCandidates = [],
  questions = [],
  attempts = [],
  memoryEvidence = [],
  learningTargets = [],
  learningTargetLinks = [],
  preferredQuestionIds = []
} = {}) {
  return buildMixedLearningSessionPlan({
    memoryCandidates,
    questions,
    attempts,
    memoryEvidence,
    preferredQuestionIds,
    examScope: { subjectId: "biology", topicIds: ["membranes"] },
    examMode: "mixed",
    durationEstimateByQuestionId: Object.fromEntries(
      questions.map((item) => [item.id, minute])
    ),
    learningTargets,
    learningTargetLinks,
    selfReportedAvailableMs: availability,
    historicalDailySamples: history,
    sessionTargetMs: 10 * minute,
    now
  });
}

function factor(row, name) {
  return row.factors.find((item) => item.name === name);
}

export async function run() {
  check("matrix v" + SHARED_TARGET_PRIORITY_INTEGRATION_MATRIX_VERSION +
    " — candidate-specific signals combine correctly in one real mixed plan", () => {
    const unfinished = target("biology:matrix-unfinished", "Unfinished transport practice");
    const selected = target("biology:matrix-selected", "Learner-selected practice");
    const due = target("biology:matrix-due", "Due retrieval practice");
    const repair = target("biology:matrix-repair", "Retrieval repair");
    const application = target("biology:matrix-application", "Application evidence");

    const targets = [unfinished, selected, due, repair, application];
    const links = [
      memoryLink(unfinished.id, "unfinished-card"),
      memoryLink(selected.id, "selected-card"),
      memoryLink(due.id, "due-card", "retrieval", "practises", 4),
      memoryLink(due.id, "later-card", "retrieval", "practises", 5),
      memoryLink(repair.id, "repair-card", "retrieval", "practises", 6),
      examLink(application.id, "application-gap-question", "application", 7)
    ];

    const result = makePlan({
      memoryCandidates: [
        {
          id: "unfinished-card",
          kind: "flashcard",
          estimatedDurationMs: minute,
          priorityScore: 1,
          futureObligation: true
        },
        {
          id: "selected-card",
          kind: "flashcard",
          estimatedDurationMs: minute,
          priorityScore: 2,
          userSelected: true
        },
        {
          id: "due-card",
          kind: "flashcard",
          estimatedDurationMs: minute,
          priorityScore: 3,
          dueAt: 1_000
        },
        {
          id: "later-card",
          kind: "flashcard",
          estimatedDurationMs: minute,
          priorityScore: 9_000,
          dueAt: 9_000_000
        },
        {
          id: "repair-card",
          kind: "flashcard",
          estimatedDurationMs: minute,
          priorityScore: 8_000
        },
        {
          id: "unmapped-card",
          kind: "flashcard",
          estimatedDurationMs: minute,
          priorityScore: 100_000
        }
      ],
      questions: [question("application-gap-question")],
      memoryEvidence: [{
        id: "matrix-retrieval-failure",
        occurredAt: 4_000,
        target: { kind: "card", id: "repair-card" },
        action: { type: "retrieval" },
        outcome: { grade: "didnt_know" }
      }],
      learningTargets: targets,
      learningTargetLinks: links
    });

    // Version 3 adds the explicit learner-set target-importance contribution.
    assert.equal(result.targetPriority.policyVersion, 3);
    assert.equal(result.targetPriority.executionMode, "operational");
    assert.equal(result.targetPriority.affectsSessionOrdering, true);

    const rows = result.targetPriority.candidateOrdering;
    const expected = [
      ["memory:unfinished-card", 125, "continue-unresolved-work"],
      ["memory:selected-card", 100, "supporting-memory-practice"],
      ["memory:due-card", 55, "due-practice"],
      ["exam-question:application-gap-question", 45, "build-application-evidence"],
      ["memory:repair-card", 30, "repair-independent-retrieval"]
    ];
    assert.deepEqual(
      rows.slice(0, expected.length).map((row) =>
        [row.candidateId, row.priorityScore, row.fit]
      ),
      expected
    );

    const byId = new Map(rows.map((row) => [row.candidateId, row]));
    assert.equal(factor(byId.get("memory:unfinished-card"), "futureObligation").contribution, 125);
    assert.equal(factor(byId.get("memory:selected-card"), "userSelected").contribution, 100);
    assert.equal(factor(byId.get("memory:due-card"), "due").contribution, 55);
    assert.equal(factor(byId.get("memory:later-card"), "due").contribution, 0);
    assert.equal(factor(byId.get("exam-question:application-gap-question"), "applicationCoverageGap").contribution, 45);
    assert.equal(factor(byId.get("memory:repair-card"), "repairSignal").contribution, 30);
    assert.equal(byId.get("memory:unmapped-card").priorityScore, 0);
    assert.equal(byId.get("memory:unmapped-card").prioritySource, "candidate-signals");

    const scheduledIds = result.sessions.flatMap((session) =>
      session.items.map((item) => item.id)
    );
    assert.deepEqual(scheduledIds.slice(0, expected.length), expected.map((row) => row[0]));
  });

  check("learner-set target importance reaches the actual mixed-session ordering", () => {
    const targets = [
      createLearningTargetRecord({
        id: "biology:importance-high", subjectId: "biology", kind: "concept",
        title: "High importance", importance: "high"
      }, { now: 1 }),
      createLearningTargetRecord({
        id: "biology:importance-normal", subjectId: "biology", kind: "concept",
        title: "Normal importance", importance: "normal"
      }, { now: 1 }),
      createLearningTargetRecord({
        id: "biology:importance-low", subjectId: "biology", kind: "concept",
        title: "Low importance", importance: "low"
      }, { now: 1 }),
      createLearningTargetRecord({
        id: "biology:importance-unknown", subjectId: "biology", kind: "concept",
        title: "Unknown importance"
      }, { now: 1 })
    ];
    const links = targets.map((item, index) =>
      memoryLink(item.id, "importance-plan-card-" + index)
    );
    const memoryCandidates = targets.map((item, index) => ({
      id: "importance-plan-card-" + index,
      kind: "flashcard",
      estimatedDurationMs: minute,
      priorityScore: index + 1
    }));
    const result = makePlan({
      memoryCandidates,
      learningTargets: targets,
      learningTargetLinks: links
    });
    const rows = result.targetPriority.candidateOrdering;
    assert.deepEqual(rows.map((row) => [row.candidateId, row.priorityScore]), [
      ["memory:importance-plan-card-0", 20],
      ["memory:importance-plan-card-1", 10],
      ["memory:importance-plan-card-2", 0],
      ["memory:importance-plan-card-3", 0]
    ]);
    const plannedIds = result.sessions.flatMap((session) =>
      session.items.map((item) => item.id)
    );
    assert.deepEqual(plannedIds, rows.map((row) => row.candidateId));
  });

  check("same-candidate comparison records when shared evidence reverses the activity-native baseline", () => {
    const shared = target("biology:matrix-baseline-divergence", "Membrane transport retrieval");
    const links = [
      memoryLink(shared.id, "comparison-card", "retrieval", "practises", 2),
      examLink(shared.id, "comparison-question", "understanding", 3)
    ];
    const result = makePlan({
      memoryCandidates: [{
        id: "comparison-card",
        kind: "flashcard",
        estimatedDurationMs: minute,
        priorityScore: 100
      }],
      questions: [question("comparison-question")],
      memoryEvidence: [{
        id: "comparison-retrieval-failure",
        occurredAt: 4_000,
        target: { kind: "card", id: "comparison-card" },
        action: { type: "retrieval" },
        outcome: { grade: "didnt_know" }
      }],
      learningTargets: [shared],
      learningTargetLinks: links
    });

    const rows = result.targetPriority.candidateOrdering;
    const memory = rows.find((row) => row.candidateId === "memory:comparison-card");
    const exam = rows.find((row) => row.candidateId === "exam-question:comparison-question");
    assert.equal(memory.priorityScore, 30);
    assert.equal(memory.fit, "repair-independent-retrieval");
    assert.equal(exam.priorityScore, 0);
    assert.equal(exam.fit, "acquire-exam-evidence");

    const activityNativeBaseline = rows.slice().sort((left, right) =>
      right.activityPriorityTieBreak - left.activityPriorityTieBreak ||
      left.candidateId.localeCompare(right.candidateId)
    );
    const actualPlanOrder = result.sessions.flatMap((session) =>
      session.items.map((item) => item.id)
    );
    assert.equal(activityNativeBaseline[0].candidateId, "exam-question:comparison-question");
    assert.equal(actualPlanOrder[0], "memory:comparison-card");
    assert.notDeepEqual(actualPlanOrder, activityNativeBaseline.map((row) => row.candidateId));
  });

  console.log("\nShared target/action mixed-session scenario matrix v" +
    SHARED_TARGET_PRIORITY_INTEGRATION_MATRIX_VERSION + ": " +
    passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
