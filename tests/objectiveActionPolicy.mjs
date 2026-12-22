import assert from "node:assert/strict";
import { generateObjectiveActions } from "../src/tools/objectiveActionPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

const objectives = [{ id: "O7", subjectId: "biology", topicIds: ["cells"] }];
const baseInputs = {
  objectives,
  now: 100,
  lessonEvents: [
    { id: "lesson-new", occurredAt: 10, mode: "new-content", objectiveIds: ["O7"], usefulUntilAt: 200 },
    { id: "lesson-topic-only", occurredAt: 11, mode: "new-content", topicIds: ["cells"] }
  ],
  memoryEvidence: [
    { id: "failure-1", occurredAt: 20, target: { kind: "card", id: "card-fail" }, context: { objectiveIds: ["O7"] }, outcome: { grade: "didnt_know" }, memoryAfter: { nextReview: 150 } },
    { id: "unrelated-success", occurredAt: 30, target: { kind: "card", id: "card-other" }, context: { objectiveIds: ["O7"] }, outcome: { grade: "easy" } },
    { id: "source-review", occurredAt: 50, target: { kind: "card", id: "card-due" }, outcome: { grade: "easy" } }
  ],
  examEvidence: [{
    id: "exam-failure", occurredAt: 35, target: { kind: "exam-question", id: "question-7" }, questionVersion: 1,
    outcome: { scoreRatio: 0.5, markingStatus: "self-marked", markingSource: "learner" },
    parts: [{ partId: "part-a", awardedMarks: 1, availableMarks: 2, objectiveIds: ["O7"] }],
    criterionOutcomes: [{ criterionId: "criterion-a", status: "missed", awardedMarks: 0, availableMarks: 1, objectiveIds: ["O7"] }]
  }],
  memoryReviewItems: [
    { id: "card-due", targetKind: "card", targetId: "card-due", dueAt: 40, estimatedDurationMs: 120000, objectiveIds: ["O7"] },
    { id: "card-open", targetKind: "card", targetId: "card-open", dueAt: 30, objectiveIds: ["O7"] },
    { id: "card-unknown-due", targetKind: "card", targetId: "card-unknown-due", dueAt: null }
  ],
  todoTasks: [
    { id: "task-backed", done: true, backingActionIds: ["retrieval:memory:card:card-open:30"] }
  ]
};

export async function run() {
  const result = generateObjectiveActions(baseInputs);
  const reconstructionId = "reconstruction:lesson:lesson-new:O7";
  const repairId = "repair:memory:failure-1:O7";
  const retrievalId = "retrieval:memory:card:card-open:30";

  check("only explicitly identified new content creates a bounded reconstruction action", () => {
    const action = result.actions.find((row) => row.actionId === reconstructionId);
    assert.ok(action);
    assert.equal(action.kind, "reconstruction");
    assert.equal(action.boundary.at, 200);
    assert.equal(action.effortMs, null);
    assert.ok(result.unknowns.some((row) => row.sourceId === "lesson-topic-only"));
  });
  check("a mapped Memory failure creates one stable repair action and a separate source review boundary", () => {
    const action = result.actions.find((row) => row.actionId === repairId);
    assert.ok(action);
    assert.equal(action.kind, "repair-retest");
    assert.equal(action.boundary.at, 150);
    assert.deepEqual(action.evidenceRefs, ["failure-1"]);
    assert.equal(action.status, "open");
  });
  check("mapped Exam failures create one repair per source event/objective without double-counting criteria", () => {
    const examRepairs = result.actions.filter((row) => row.kind === "application-repair");
    assert.equal(examRepairs.length, 1);
    assert.equal(examRepairs[0].actionId, "repair:exam-question:exam-failure:O7");
    assert.deepEqual(examRepairs[0].failedUnits, [
      { type: "part", id: "part-a", awardedMarks: 1, availableMarks: 2 }
    ]);
    assert.equal(examRepairs[0].boundary.at, null);
  });
  check("a due Memory item becomes one source-backed action and a later source review closes it", () => {
    assert.ok(!result.actions.some((row) => row.source.id === "card-due"));
    const action = result.actions.find((row) => row.actionId === retrievalId);
    assert.ok(action);
    assert.equal(action.kind, "source-retrieval");
    assert.equal(action.boundary.at, 30);
    assert.equal(action.effortMs, null);
    assert.deepEqual(action.backingTodoIds, ["task-backed"]);
    assert.ok(action.unknowns.includes("effort-estimate-unknown"));
  });
  check("Todo completion and unrelated success do not close a learning repair", () => {
    const again = generateObjectiveActions(baseInputs);
    assert.equal(again.actions.find((row) => row.actionId === repairId).status, "open");
    assert.equal(again.actions.find((row) => row.actionId === retrievalId).status, "open");
  });
  check("only evidence naming the exact action ID closes reconstruction or repair", () => {
    const completed = generateObjectiveActions({
      ...baseInputs,
      now: 100,
      memoryEvidence: [
        ...baseInputs.memoryEvidence,
        { id: "repair-retest", occurredAt: 60, target: { kind: "card", id: "card-fail" }, context: { objectiveIds: ["O7"] }, outcome: { grade: "easy" }, completedActionIds: [repairId] }
      ],
      examEvidence: [
        ...baseInputs.examEvidence,
        { id: "exam-retest", occurredAt: 61, target: { kind: "exam-question", id: "question-7" },
          outcome: { awardedMarks: 2, availableMarks: 2, markingStatus: "self-marked", markingSource: "learner" },
          parts: [{ partId: "part-a", awardedMarks: 2, availableMarks: 2, objectiveIds: ["O7"] }],
          completedActionIds: ["repair:exam-question:exam-failure:O7"] }
      ],
      lessonEvents: [
        ...baseInputs.lessonEvents,
        { id: "reconstruction-evidence", occurredAt: 70, mode: "reconstruction", objectiveIds: ["O7"], completedActionIds: [reconstructionId] }
      ]
    });
    assert.equal(completed.actions.find((row) => row.actionId === repairId).status, "completed");
    assert.equal(completed.actions.find((row) => row.actionId === "repair:exam-question:exam-failure:O7").status, "completed");
    assert.equal(completed.actions.find((row) => row.actionId === reconstructionId).status, "completed");
  });
  check("weak mapped application creates work only against an explicit target, while an adequate interval does not", () => {
    const input = {
      objectives: [{ id: "O7" }],
      now: 100,
      examEvidence: [
        { id: "app-a", occurredAt: 10, target: { id: "q-a" }, questionVersion: 1,
          outcome: { markingStatus: "self-marked", markingSource: "learner" },
          parts: [{ partId: "a", awardedMarks: 0, availableMarks: 2, objectiveIds: ["O7"] }] },
        { id: "app-b", occurredAt: 20, target: { id: "q-b" }, questionVersion: 1,
          outcome: { markingStatus: "self-marked", markingSource: "learner" },
          parts: [{ partId: "b", awardedMarks: 0, availableMarks: 2, objectiveIds: ["O7"] }] }
      ],
      applicationTargets: [{ sourceType: "assessment", sourceId: "mock-bio", objectiveId: "O7", targetProbability: 0.8, dueAt: 500 }]
    };
    const weak = generateObjectiveActions(input).actions.find((row) => row.kind === "application-practice-feedback");
    assert.ok(weak);
    assert.equal(weak.actionId, "application:assessment:mock-bio:O7");
    assert.ok(weak.observedApplication.p90 < 0.8);
    assert.equal(weak.boundary.at, 500);
    const noTarget = generateObjectiveActions({ ...input, applicationTargets: [] });
    assert.ok(!noTarget.actions.some((row) => row.kind === "application-practice-feedback"));
    const adequate = generateObjectiveActions({
      ...input,
      examEvidence: ["c", "d", "e", "f"].map((id, index) => ({
        id: "app-" + id, occurredAt: 30 + index, target: { id: "q-" + id }, questionVersion: 1,
        outcome: { markingStatus: "self-marked", markingSource: "learner" },
        parts: [{ partId: id, awardedMarks: 2, availableMarks: 2, objectiveIds: ["O7"] }]
      }))
    });
    assert.ok(!adequate.actions.some((row) => row.kind === "application-practice-feedback"));
  });
  check("missing source boundaries remain visible and do not invent review actions", () => {
    assert.ok(result.unknowns.some((row) => row.sourceId === "card-unknown-due"));
    assert.ok(!result.actions.some((row) => row.source?.id === "card-unknown-due"));
  });
  check("action generation is deterministic and IDs survive ordinary replanning", () => {
    const second = generateObjectiveActions(baseInputs);
    assert.deepEqual(result.actions, second.actions);
    assert.deepEqual(result.actions.map((row) => row.actionId), [
      "retrieval:memory:card:card-open:30",
      repairId,
      reconstructionId,
      "repair:exam-question:exam-failure:O7"
    ]);
  });

  console.log("\nObjective action policy tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await run();
  if (result.failed) process.exit(1);
}
