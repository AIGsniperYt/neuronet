import assert from "node:assert/strict";
import { projectTodoEssentialWorkCandidates } from "../src/tools/todoEssentialWorkloadPolicy.js";
import { classifyEssentialWorkCandidate, parseDateOnly } from "../src/tools/essentialWorkPolicy.js";
import { buildMixedLearningSessionPlan } from "../src/tools/mixedLearningSessionPolicy.js";

const minute = 60_000;
const now = new Date(2026, 11, 16, 12, 0, 0).getTime();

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

function task(sourceId, overrides = {}) {
  return {
    sourceId,
    title: "Task " + sourceId,
    importance: 5,
    dueDate: "2026-12-16",
    dueState: "today",
    ...overrides
  };
}

export async function run() {
  check("shared date-only parser rejects impossible calendar dates", () => {
    assert.equal(parseDateOnly("2026-02-30"), null);
    assert.equal(parseDateOnly("2026-02-28"), "2026-02-28");
  });

  check("high-importance Todo tasks due today or overdue become duration-unknown workload candidates", () => {
    const result = projectTodoEssentialWorkCandidates([
      task("today"),
      task("late", { dueDate: "2026-12-14", dueState: "overdue", importance: "4" })
    ]);
    assert.equal(result.policyVersion, 2);
    assert.equal(result.sourceTaskCount, 2);
    assert.equal(result.candidateCount, 2);
    assert.deepEqual(result.candidates.map((item) => item.sourceId), ["late", "today"]);
    for (const item of result.candidates) {
      assert.equal(item.importanceState, "learner-declared");
      assert.equal(item.estimatedDurationMs, null);
      assert.equal(item.fixedInterval, null);
      assert.equal(item.mayCreateHardBlock, false);
      assert.equal(item.activity, "todo-task");
      assert.equal(item.deadlineProvenance, "canonical-todo-due-date");
    }
  });

  check("upcoming, undated, ordinary-importance and completed tasks are not promoted", () => {
    const result = projectTodoEssentialWorkCandidates([
      task("upcoming", { dueDate: "2026-12-20", dueState: "upcoming" }),
      task("undated", { dueDate: "", dueState: "unscheduled" }),
      task("ordinary", { importance: 3 }),
      task("done", { done: true, dueDate: "2026-12-14", dueState: "overdue" })
    ]);
    assert.equal(result.candidateCount, 0);
    assert.deepEqual(result.candidates, []);
  });

  check("learner overrides promote undated low-importance tasks and protect discretionary choices", () => {
    const result = projectTodoEssentialWorkCandidates([
      task("manual-essential", {
        importance: 1,
        dueDate: "",
        dueState: "unscheduled",
        essentialOverride: "essential"
      }),
      task("manual-discretionary", {
        importance: 5,
        dueDate: "2026-12-16",
        dueState: "today",
        essentialOverride: "discretionary"
      })
    ]);
    assert.equal(result.policyVersion, 2);
    assert.equal(result.candidateCount, 2);
    const byId = new Map(result.candidates.map((item) => [item.sourceId, item]));
    assert.equal(byId.get("manual-essential").essentialOverride, "essential");
    assert.equal(byId.get("manual-discretionary").essentialOverride, "discretionary");
    const essential = classifyEssentialWorkCandidate(byId.get("manual-essential"), { now });
    const discretionary = classifyEssentialWorkCandidate(byId.get("manual-discretionary"), { now });
    assert.equal(essential.classification, "essential");
    assert.equal(essential.source, "learner-override");
    assert.equal(discretionary.classification, "discretionary");
    assert.equal(discretionary.source, "learner-override");
  });

  check("learner essential override enters the unestimated floor without creating a timed session", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [],
      questions: [],
      todoTasks: [
        task("manual-essential", {
          importance: 1,
          dueDate: "",
          dueState: "unscheduled",
          essentialOverride: "essential"
        }),
        task("manual-discretionary", {
          importance: 5,
          dueDate: "2026-12-16",
          dueState: "today",
          essentialOverride: "discretionary"
        })
      ],
      selfReportedAvailableMs: 60 * minute,
      sessionTargetMs: 15 * minute,
      now
    });
    assert.equal(result.todoEssentialWorkload.candidateCount, 2);
    assert.equal(result.candidateCounts.essential, 1);
    assert.equal(result.candidateCounts.discretionary, 1);
    assert.equal(result.candidateCounts.todoEssentialUnestimated, 1);
    assert.equal(result.candidateCounts.unestimated, 2);
    assert.deepEqual(result.workloadEnvelope.unestimatedEssentialIds, [
      "todo-task:manual-essential"
    ]);
    assert.equal(result.sessions.length, 0);
  });

  check("invalid calendar dates and unknown importance do not become essential", () => {
    const result = projectTodoEssentialWorkCandidates([
      task("invalid-date", { dueDate: "2026-02-30", dueState: "overdue" }),
      task("invalid-importance", { importance: null }),
      task("fractional", { importance: 4.5 }),
      task("coerced", { importance: true })
    ]);
    assert.equal(result.candidateCount, 0);
  });

  check("duplicate source IDs are emitted once in deterministic order", () => {
    const result = projectTodoEssentialWorkCandidates([
      task("same", { title: "First" }),
      task("same", { title: "Duplicate" }),
      task("another", { importance: 5 })
    ]);
    assert.deepEqual(result.candidates.map((item) => item.sourceId), ["another", "same"]);
  });

  check("Todo essential obligations enter the shared floor as unestimated, never as executable sessions", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [],
      questions: [],
      todoTasks: [
        task("today"),
        task("overdue", { dueDate: "2026-12-15", dueState: "overdue", importance: 4 })
      ],
      selfReportedAvailableMs: 60 * minute,
      sessionTargetMs: 15 * minute,
      now
    });
    assert.equal(result.policyVersion, 8);
    assert.equal(result.todoEssentialWorkload.candidateCount, 2);
    assert.equal(result.candidateCounts.todoEssentialSignals, 2);
    assert.equal(result.candidateCounts.essential, 2);
    assert.equal(result.candidateCounts.essentialUnestimated, 2);
    assert.equal(result.workloadEnvelope.unestimatedEssentialCount, 2);
    assert.deepEqual(
      result.workloadEnvelope.unestimatedEssentialIds,
      ["todo-task:overdue", "todo-task:today"]
    );
    assert.equal(result.sessions.length, 0);
    assert.equal(result.estimatedStudyMs, 0);
    assert.equal(result.unestimated.length, 2);
    assert.ok(result.unestimated.every((item) =>
      item.activity === "todo-task" &&
      item.essential === true &&
      item.estimatedDurationMs == null
    ));
    assert.equal(result.priorityResolution.todoEssentialSignalsAffectTimedPlacement, false);
  });

  check("non-qualifying Todo work does not enter the essential floor or session candidate pool", () => {
    const result = buildMixedLearningSessionPlan({
      memoryCandidates: [{
        id: "memory-card",
        kind: "flashcard",
        estimatedDurationMs: 5 * minute,
        priorityScore: 1
      }],
      questions: [],
      todoTasks: [
        task("future", { dueDate: "2026-12-20", dueState: "upcoming" }),
        task("ordinary", { importance: 2 })
      ],
      selfReportedAvailableMs: 30 * minute,
      sessionTargetMs: 10 * minute,
      now
    });
    assert.equal(result.candidateCounts.todoEssentialSignals, 0);
    assert.equal(result.candidateCounts.essential, 0);
    assert.equal(result.todoEssentialWorkload.candidateCount, 0);
    assert.ok(result.sessions.flatMap((session) => session.items)
      .every((item) => item.activity !== "todo-task"));
    assert.equal(result.unestimated.length, 0);
  });

  console.log("\nTodo essential workload policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
