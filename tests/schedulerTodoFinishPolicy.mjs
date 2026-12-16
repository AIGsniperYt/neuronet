import assert from "node:assert/strict";
import {
  SCHEDULER_TODO_FINISH_POLICY_VERSION,
  buildSchedulerTodoFinishSuggestions
} from "../src/tools/schedulerTodoFinishPolicy.js";

const minute = (value) => value * 60_000;
const now = new Date(2026, 11, 16, 12, 0, 0).getTime();
const group = "biology-paper-1-four-mark";

function historyTasks(durations = [20, 20, 20]) {
  return durations.map((duration, index) => ({
    id: "history-task-" + index,
    subjectId: "biology",
    checklist: [{
      id: "completed-" + index,
      effortGroupKey: group,
      done: true,
      workIntervals: [{
        id: "interval-" + index,
        startedAt: index * 1000,
        stoppedAt: index * 1000 + minute(duration),
        rawElapsedMs: minute(duration),
        confirmedDurationMs: minute(duration),
        confirmedAt: index * 1000 + minute(duration) + 1,
        status: "confirmed",
        events: []
      }]
    }]
  }));
}

function candidateTask(id, {
  dueDate = "2026-12-17",
  importance = 3,
  remainingCount = 1,
  effortGroupKey = group
} = {}) {
  return {
    id,
    title: "Todo " + id,
    subjectId: "biology",
    dueDate,
    importance,
    done: false,
    checklist: Array.from({ length: remainingCount }, (_, index) => ({
      id: id + "-remaining-" + index,
      title: "Remaining step " + (index + 1),
      effortGroupKey,
      done: false,
      workIntervals: []
    }))
  };
}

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

export async function run() {
  check("only scoped small finishes with fully reliable effort enter the separate lane", () => {
    const tasks = [
      ...historyTasks(),
      candidateTask("eligible"),
      candidateTask("out-of-scope")
    ];
    const result = buildSchedulerTodoFinishSuggestions({
      tasks,
      sourceTaskIds: ["eligible"],
      residualWorkloadMs: minute(25),
      now
    });
    assert.equal(result.policyVersion, SCHEDULER_TODO_FINISH_POLICY_VERSION);
    assert.equal(result.effortPolicyVersion, 1);
    assert.equal(result.scopedTaskCount, 1);
    assert.equal(result.candidateCount, 1);
    assert.equal(result.selectedCount, 1);
    assert.equal(result.suggestions[0].taskId, "eligible");
    assert.equal(result.suggestions[0].estimatedDurationMs, minute(20));
    assert.equal(result.suggestions[0].sampleCounts[0], 3);
    assert.equal(result.suggestions[0].remainingItems.length, 1);
    assert.equal(result.reservedDurationMs, minute(20));
    assert.equal(result.remainingWorkloadMs, minute(5));
  });

  check("multiple suggestions never exceed the combined residual workload budget", () => {
    const tasks = [
      ...historyTasks(),
      candidateTask("first", { dueDate: "2026-12-17", importance: 4 }),
      candidateTask("second", { dueDate: "2026-12-18", importance: 5 })
    ];
    const result = buildSchedulerTodoFinishSuggestions({
      tasks,
      sourceTaskIds: ["first", "second"],
      residualWorkloadMs: minute(30),
      now,
      limit: 2
    });
    assert.equal(result.candidateCount, 2);
    assert.equal(result.selectedCount, 1);
    assert.equal(result.suggestions[0].taskId, "first");
    assert.equal(result.reservedDurationMs, minute(20));
    assert.equal(result.remainingWorkloadMs, minute(10));
    assert.ok(result.reservedDurationMs <= result.residualWorkloadMs);
  });

  check("reliable estimates are not surfaced while an urgent essential Todo remains unestimated", () => {
    const tasks = [...historyTasks(), candidateTask("eligible")];
    const result = buildSchedulerTodoFinishSuggestions({
      tasks,
      sourceTaskIds: ["eligible"],
      residualWorkloadMs: minute(30),
      unestimatedEssentialTodoCount: 1,
      now
    });
    assert.equal(result.selectedCount, 0);
    assert.deepEqual(result.suggestions, []);
    assert.ok(result.withheldReason.includes("high-importance due/overdue Todo obligation"));
  });

  check("unknown or partially started remaining work is withheld by the effort estimator", () => {
    const tasks = [
      ...historyTasks(),
      candidateTask("unknown", { effortGroupKey: "no-comparable-history" }),
      {
        ...candidateTask("started"),
        checklist: [{
          id: "started-child",
          title: "Already started",
          effortGroupKey: group,
          done: false,
          workIntervals: [{
            id: "active",
            startedAt: 1000,
            stoppedAt: null,
            rawElapsedMs: null,
            confirmedDurationMs: null,
            status: "active"
          }]
        }]
      }
    ];
    const result = buildSchedulerTodoFinishSuggestions({
      tasks,
      sourceTaskIds: ["unknown", "started"],
      residualWorkloadMs: minute(60),
      now
    });
    assert.equal(result.selectedCount, 0);
    assert.deepEqual(result.suggestions, []);
  });

  check("no residual budget, no source-scope match and limit zero produce no suggestions", () => {
    const tasks = [...historyTasks(), candidateTask("eligible")];
    const none = buildSchedulerTodoFinishSuggestions({
      tasks, sourceTaskIds: ["eligible"], residualWorkloadMs: 0, now
    });
    const outOfScope = buildSchedulerTodoFinishSuggestions({
      tasks, sourceTaskIds: ["other"], residualWorkloadMs: minute(30), now
    });
    const limitZero = buildSchedulerTodoFinishSuggestions({
      tasks, sourceTaskIds: ["eligible"], residualWorkloadMs: minute(30), limit: 0, now
    });
    assert.equal(none.selectedCount, 0);
    assert.equal(outOfScope.selectedCount, 0);
    assert.equal(limitZero.selectedCount, 0);
  });

  console.log("\nScheduler Todo finish policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
