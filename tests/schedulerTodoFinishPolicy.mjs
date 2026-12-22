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
  effortGroupKey = group,
  ...extra
} = {}) {
  return {
    id,
    title: "Todo " + id,
    subjectId: "biology",
    dueDate,
    importance,
    done: false,
    ...extra,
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

  check("an explicitly discretionary Todo signal does not block small-finish suggestions", () => {
    const tasks = [
      ...historyTasks(),
      candidateTask("eligible-discretionary", { essentialOverride: "discretionary" })
    ];
    const result = buildSchedulerTodoFinishSuggestions({
      tasks,
      sourceTaskIds: ["eligible-discretionary"],
      residualWorkloadMs: minute(25),
      unestimatedEssentialTodoCount: 0,
      now
    });
    assert.equal(result.selectedCount, 1);
    assert.equal(result.suggestions[0].taskId, "eligible-discretionary");
  });

  check("optional Todo finishes are withheld while a due recurring commitment remains unestimated", () => {
    const tasks = [...historyTasks(), candidateTask("eligible")];
    const result = buildSchedulerTodoFinishSuggestions({
      tasks,
      sourceTaskIds: ["eligible"],
      residualWorkloadMs: minute(30),
      unestimatedEssentialCommitmentCount: 1,
      now
    });
    assert.equal(result.selectedCount, 0);
    assert.equal(result.unestimatedEssentialCommitmentCount, 1);
    assert.deepEqual(result.suggestions, []);
    assert.ok(result.withheldReason.includes("recurring commitment scheduled for today"));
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

  check("opened and dismissed suggestions are suppressed only for the current local day", () => {
    const tasks = [
      ...historyTasks(),
      candidateTask("opened", {
        schedulerSuggestionEvents: [{
          id: "opened-event",
          type: "opened",
          at: now,
          localDate: "2026-12-16",
          planId: "plan-1",
          policyVersion: 1,
          suggestedDurationMs: minute(20),
          deferredUntil: null
        }]
      }),
      candidateTask("dismissed", {
        schedulerSuggestionEvents: [{
          id: "dismissed-event",
          type: "dismissed",
          at: now,
          localDate: "2026-12-16",
          planId: "plan-1",
          policyVersion: 1,
          suggestedDurationMs: minute(20),
          deferredUntil: null
        }]
      })
    ];
    const today = buildSchedulerTodoFinishSuggestions({
      tasks,
      sourceTaskIds: ["opened", "dismissed"],
      residualWorkloadMs: minute(25),
      now
    });
    assert.equal(today.suppressedTaskCount, 2);
    assert.equal(today.selectedCount, 0);
    const tomorrow = buildSchedulerTodoFinishSuggestions({
      tasks,
      sourceTaskIds: ["opened", "dismissed"],
      residualWorkloadMs: minute(25),
      now: new Date(2026, 11, 17, 12, 0, 0).getTime()
    });
    assert.equal(tomorrow.suppressedTaskCount, 2);
    assert.equal(tomorrow.selectedCount, 0);

    const openedCooldownComplete = buildSchedulerTodoFinishSuggestions({
      tasks,
      sourceTaskIds: ["opened", "dismissed"],
      residualWorkloadMs: minute(25),
      now: new Date(2026, 11, 18, 12, 0, 0).getTime()
    });
    assert.equal(openedCooldownComplete.suppressedTaskCount, 1);
    assert.equal(openedCooldownComplete.selectedCount, 1);
    assert.equal(openedCooldownComplete.suggestions[0].taskId, "opened");

    const bothCooldownsComplete = buildSchedulerTodoFinishSuggestions({
      tasks,
      sourceTaskIds: ["opened", "dismissed"],
      residualWorkloadMs: minute(45),
      now: new Date(2026, 11, 19, 12, 0, 0).getTime()
    });
    assert.equal(bothCooldownsComplete.suppressedTaskCount, 0);
    assert.equal(bothCooldownsComplete.selectedCount, 2);
  });

  check("deferred suggestions stay suppressed until the explicit return date", () => {
    const tasks = [
      ...historyTasks(),
      candidateTask("deferred", {
        schedulerSuggestionEvents: [{
          id: "deferred-event",
          type: "deferred",
          at: now,
          localDate: "2026-12-16",
          planId: "plan-1",
          policyVersion: 1,
          suggestedDurationMs: minute(20),
          deferredUntil: "2026-12-18"
        }]
      })
    ];
    const tomorrow = buildSchedulerTodoFinishSuggestions({
      tasks,
      sourceTaskIds: ["deferred"],
      residualWorkloadMs: minute(25),
      now: new Date(2026, 11, 17, 12, 0, 0).getTime()
    });
    assert.equal(tomorrow.suppressedTaskCount, 1);
    assert.equal(tomorrow.selectedCount, 0);
    const returnDay = buildSchedulerTodoFinishSuggestions({
      tasks,
      sourceTaskIds: ["deferred"],
      residualWorkloadMs: minute(25),
      now: new Date(2026, 11, 18, 12, 0, 0).getTime()
    });
    assert.equal(returnDay.suppressedTaskCount, 0);
    assert.equal(returnDay.selectedCount, 1);
  });

  check("recent response fairness counts days correctly across the 0099-to-0100 boundary", () => {
    const result = buildSchedulerTodoFinishSuggestions({
      tasks: [
        ...historyTasks(),
        candidateTask("early-boundary", {
          dueDate: "0100-01-03",
          schedulerSuggestionEvents: [{
            id: "early-response",
            type: "dismissed",
            at: 1,
            localDate: "0099-12-27",
            planId: "prior-plan",
            policyVersion: 1,
            suggestedDurationMs: minute(20),
            deferredUntil: null,
            completedChildIds: []
          }]
        })
      ],
      sourceTaskIds: ["early-boundary"],
      residualWorkloadMs: minute(25),
      todayKey: "0100-01-02",
      now
    });
    assert.equal(result.suggestions[0].recentResponseCount, 1);
  });

  check("equally urgent and important finishes favour tasks with fewer recent responses", () => {
    const repeatedResponses = [
      ["2026-12-10", "repeat-1"],
      ["2026-12-11", "repeat-2"],
      ["2026-12-13", "repeat-3"]
    ].map(([localDate, id], index) => ({
      id,
      type: "dismissed",
      at: Date.parse(localDate + "T12:00:00Z") + index,
      localDate,
      planId: "older-plan-" + index,
      policyVersion: 1,
      suggestedDurationMs: minute(20),
      deferredUntil: null,
      completedChildIds: []
    }));
    const result = buildSchedulerTodoFinishSuggestions({
      tasks: [
        ...historyTasks(),
        candidateTask("a-repeated", {
          dueDate: "2026-12-17",
          importance: 4,
          schedulerSuggestionEvents: repeatedResponses
        }),
        candidateTask("z-fresh", { dueDate: "2026-12-17", importance: 4 })
      ],
      sourceTaskIds: ["a-repeated", "z-fresh"],
      residualWorkloadMs: minute(45),
      now
    });
    assert.equal(result.candidateCount, 2);
    assert.equal(result.selectedCount, 2);
    assert.deepEqual(result.suggestions.map((item) => item.taskId), ["z-fresh", "a-repeated"]);
    assert.deepEqual(result.suggestions.map((item) => item.recentResponseCount), [0, 3]);
  });

  check("deadline urgency and learner importance remain ahead of response-history fairness", () => {
    const repeated = [{
      id: "dismissed-recently",
      type: "dismissed",
      at: Date.parse("2026-12-13T12:00:00Z"),
      localDate: "2026-12-13",
      planId: "prior-plan",
      policyVersion: 1,
      suggestedDurationMs: minute(20),
      deferredUntil: null,
      completedChildIds: []
    }];
    const result = buildSchedulerTodoFinishSuggestions({
      tasks: [
        ...historyTasks(),
        candidateTask("low-priority-overdue", {
          dueDate: "2026-12-15",
          importance: 3,
          schedulerSuggestionEvents: repeated
        }),
        candidateTask("high-priority-tomorrow", {
          dueDate: "2026-12-17",
          importance: 5,
          schedulerSuggestionEvents: repeated
        })
      ],
      sourceTaskIds: ["low-priority-overdue", "high-priority-tomorrow"],
      residualWorkloadMs: minute(45),
      now
    });
    assert.deepEqual(result.suggestions.map((item) => item.taskId), [
      "low-priority-overdue",
      "high-priority-tomorrow"
    ]);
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
