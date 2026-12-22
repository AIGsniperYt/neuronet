import assert from "node:assert/strict";
import { projectObjectiveEvidence } from "../src/tools/objectiveEvidencePolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  const objectives = [
    { id: "O7", subjectId: "biology", topicIds: ["membranes"] },
    { id: "O8", subjectId: "biology", topicIds: ["membranes"] }
  ];
  const result = projectObjectiveEvidence({
    objectives,
    now: 1000,
    lessonEvents: [
      { id: "lesson-1", occurredAt: 10, mode: "exposure", topicIds: ["membranes"] },
      { id: "lesson-2", occurredAt: 20, mode: "reconstruction", objectiveIds: ["O7"] }
    ],
    memoryEvidence: [
      { id: "memory-fail", occurredAt: 30, target: { kind: "card", id: "card-7" }, context: { topicIds: ["membranes"] }, outcome: { grade: "didnt_know" }, objectiveIds: ["O7"] },
      { id: "memory-success-other", occurredAt: 40, target: { kind: "card", id: "card-8" }, outcome: { grade: "easy" }, context: { objectiveIds: ["O8"] } }
    ],
    examEvidence: [{
      id: "exam-1", occurredAt: 50, target: { kind: "exam-question", id: "q-1" }, questionVersion: 2,
      outcome: { scoreRatio: 1 },
      parts: [
        { partId: "a", awardedMarks: 1, availableMarks: 2, objectiveIds: ["O7"] },
        { partId: "b", awardedMarks: 3, availableMarks: 3, objectiveIds: ["O7"] },
        { partId: "c", awardedMarks: 0, availableMarks: 2, objectiveIds: ["O8"] }
      ]
    }],
    todoTasks: [
      { id: "parent-task", done: true, completedAt: 60, objectiveIds: ["O7"] },
      { id: "missing-time", done: true, completedAt: null, objectiveIds: ["O7"] },
      { id: "future-task", done: true, completedAt: 2000, objectiveIds: ["O7"] }
    ]
  });

  check("Topic membership does not infer a lesson objective mapping", () => {
    assert.equal(result.objectives.find((row) => row.objectiveId === "O7").exposure.length, 0);
    assert.ok(result.unmapped.some((row) => row.sourceId === "lesson-1"));
  });
  check("lesson reconstruction and Memory outcomes attach only to explicit objective IDs", () => {
    const o7 = result.objectives.find((row) => row.objectiveId === "O7");
    const o8 = result.objectives.find((row) => row.objectiveId === "O8");
    assert.equal(o7.reconstruction[0].sourceId, "lesson-2");
    assert.equal(o7.retrieval[0].grade, "didnt_know");
    assert.equal(o8.retrieval[0].grade, "easy");
  });
  check("a success on another objective and parent Todo completion do not erase a mapped failure", () => {
    const o7 = result.objectives.find((row) => row.objectiveId === "O7");
    assert.equal(o7.retrieval.length, 1);
    assert.equal(o7.retrieval[0].grade, "didnt_know");
    assert.equal(o7.todoActivity.length, 1);
  });
  check("Exam application aggregates mapped part marks and ignores question-level score leakage", () => {
    const o7 = result.objectives.find((row) => row.objectiveId === "O7");
    const o8 = result.objectives.find((row) => row.objectiveId === "O8");
    assert.equal(o7.application[0].scoreRatio, 4 / 5);
    assert.equal(o7.application[0].sampleUnitCount, 2);
    assert.equal(o8.application[0].scoreRatio, 0);
    assert.equal(o7.application[0].questionVersion, 2);
  });
  check("fractional Beta summary uses one latest sample for repeated identical question/version evidence", () => {
    const summary = projectObjectiveEvidence({
      objectives: [{ id: "O9" }],
      now: 100,
      examEvidence: [
        { id: "attempt-old", occurredAt: 10, target: { id: "q9" }, questionVersion: 1,
          outcome: { markingStatus: "self-marked", markingSource: "learner" },
          parts: [{ partId: "a", awardedMarks: 0, availableMarks: 1, objectiveIds: ["O9"] }] },
        { id: "attempt-new", occurredAt: 20, target: { id: "q9" }, questionVersion: 1,
          outcome: { markingStatus: "externally-confirmed", markingSource: "official-mark-scheme" },
          parts: [{ partId: "a", awardedMarks: 1, availableMarks: 1, objectiveIds: ["O9"] }] },
        { id: "attempt-v2", occurredAt: 30, target: { id: "q9" }, questionVersion: 2,
          outcome: { markingStatus: "self-marked", markingSource: "learner" },
          parts: [{ partId: "a", awardedMarks: 1, availableMarks: 2, objectiveIds: ["O9"] }] }
      ]
    }).objectives[0];
    assert.equal(summary.application.length, 3);
    assert.equal(summary.applicationSummary.observedAttemptCount, 3);
    assert.equal(summary.applicationSummary.predictionSampleCount, 2);
    assert.equal(summary.applicationSummary.excludedDependentAttemptCount, 1);
    assert.equal(summary.applicationSummary.alpha, 2.5);
    assert.equal(summary.applicationSummary.beta, 1.5);
    assert.ok(summary.applicationSummary.posteriorP10 < summary.applicationSummary.posteriorMean);
    assert.ok(summary.applicationSummary.posteriorMean < summary.applicationSummary.posteriorP90);
    assert.equal(summary.applicationSummary.intervalMethod, "beta-inverse-cdf-bisection");
    assert.equal(summary.application[1].markingStatus, "externally-confirmed");
    assert.equal(summary.application[1].markingSource, "official-mark-scheme");
  });
  check("unmarked mapped Exam attempts remain in history without becoming zero-mark evidence", () => {
    const summary = projectObjectiveEvidence({
      objectives: [{ id: "O10" }],
      now: 100,
      examEvidence: [{
        id: "unmarked-attempt", occurredAt: 10, target: { id: "q10" }, questionVersion: 1,
        outcome: { scoreRatio: null, markingStatus: "unmarked", markingSource: "unknown" },
        parts: [{ partId: "a", objectiveIds: ["O10"] }]
      }]
    }).objectives[0];
    assert.equal(summary.applicationHistory.length, 1);
    assert.equal(summary.applicationHistory[0].scored, false);
    assert.equal(summary.application.length, 0);
    assert.equal(summary.applicationSummary.available, false);
    assert.equal(summary.applicationSummary.alpha, 1);
    assert.equal(summary.applicationSummary.beta, 1);
    assert.ok(Math.abs(summary.applicationSummary.posteriorP10 - 0.1) < 1e-10);
    assert.ok(Math.abs(summary.applicationSummary.posteriorP90 - 0.9) < 1e-10);
  });
  check("future events are excluded and same inputs produce deterministic projections", () => {
    const second = projectObjectiveEvidence({
      objectives, now: 1000,
      memoryEvidence: [{ id: "future", occurredAt: 1001, outcome: { grade: "didnt_know" }, objectiveIds: ["O7"] }]
    });
    assert.equal(second.objectives[0].retrieval.length, 0);
    assert.deepEqual(result, projectObjectiveEvidence({
      objectives, now: 1000,
      lessonEvents: [
        { id: "lesson-1", occurredAt: 10, mode: "exposure", topicIds: ["membranes"] },
        { id: "lesson-2", occurredAt: 20, mode: "reconstruction", objectiveIds: ["O7"] }
      ],
      memoryEvidence: [
        { id: "memory-fail", occurredAt: 30, target: { kind: "card", id: "card-7" }, context: { topicIds: ["membranes"] }, outcome: { grade: "didnt_know" }, objectiveIds: ["O7"] },
        { id: "memory-success-other", occurredAt: 40, target: { kind: "card", id: "card-8" }, outcome: { grade: "easy" }, context: { objectiveIds: ["O8"] } }
      ],
      examEvidence: [{
        id: "exam-1", occurredAt: 50, target: { kind: "exam-question", id: "q-1" }, questionVersion: 2,
        outcome: { scoreRatio: 1 },
        parts: [
          { partId: "a", awardedMarks: 1, availableMarks: 2, objectiveIds: ["O7"] },
          { partId: "b", awardedMarks: 3, availableMarks: 3, objectiveIds: ["O7"] },
          { partId: "c", awardedMarks: 0, availableMarks: 2, objectiveIds: ["O8"] }
        ]
      }],
      todoTasks: [
        { id: "parent-task", done: true, completedAt: 60, objectiveIds: ["O7"] },
        { id: "missing-time", done: true, completedAt: null, objectiveIds: ["O7"] },
        { id: "future-task", done: true, completedAt: 2000, objectiveIds: ["O7"] }
      ]
    }));
  });
  check("unknown objective IDs are exposed rather than attached by name or Topic", () => {
    const unknown = projectObjectiveEvidence({
      objectives,
      now: 10,
      memoryEvidence: [{ id: "mystery", occurredAt: 5, objectiveIds: ["missing"], outcome: { grade: "easy" } }]
    });
    assert.deepEqual(unknown.unknownObjectiveIds, ["missing"]);
    assert.ok(unknown.unmapped.some((row) => row.sourceId === "mystery"));
  });
  check("objective catalogue rejects missing and duplicate identities", () => {
    assert.throws(() => projectObjectiveEvidence({ objectives: [{ title: "No ID" }] }), /stable id/);
    assert.throws(() => projectObjectiveEvidence({ objectives: [{ id: "same" }, { id: "same" }] }), /Duplicate objective ID/);
  });

  console.log("\nObjective evidence policy tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await run();
  if (result.failed) process.exit(1);
}
