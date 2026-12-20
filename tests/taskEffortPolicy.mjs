import assert from "node:assert/strict";
import {
  TASK_EFFORT_MAX_RELATIVE_MAD,
  TASK_EFFORT_MIN_COMPLETED_SAMPLES,
  estimateTaskChecklistItemEffort,
  recommendTaskChecklistFinishes
} from "../src/tools/taskEffortPolicy.js";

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

const minute = (value) => value * 60_000;

function completedChild(id, durations, {
  group = "biology-paper-1-four-mark",
  subjectId = "biology",
  status = "confirmed"
} = {}) {
  return {
    id,
    title: "Completed comparable step",
    effortGroupKey: group,
    done: true,
    workIntervals: durations.map((duration, index) => ({
      id: id + "-interval-" + index,
      startedAt: index * 1000,
      stoppedAt: (index * 1000) + minute(duration),
      rawElapsedMs: minute(duration),
      confirmedDurationMs: minute(duration),
      confirmedAt: (index * 1000) + minute(duration) + 1,
      status,
      events: []
    }))
  };
}

function candidateChild(id, {
  group = "biology-paper-1-four-mark",
  started = false
} = {}) {
  return {
    id,
    title: "Remaining question " + id,
    effortGroupKey: group,
    done: false,
    workIntervals: started ? [{
      id: id + "-active",
      startedAt: 1000,
      stoppedAt: null,
      rawElapsedMs: null,
      confirmedDurationMs: null,
      status: "active"
    }] : []
  };
}

function historyTasks(durations = [20, 20, 20], { group, subjectId } = {}) {
  return durations.map((duration, index) => ({
    id: "history-task-" + index,
    title: "Previous worksheet " + index,
    subjectId: subjectId || "biology",
    subject: "Biology",
    done: true,
    createdAt: index + 1,
    checklist: [completedChild("history-child-" + index, [duration], {
      group: group || "biology-paper-1-four-mark",
      subjectId: subjectId || "biology"
    })]
  }));
}

export async function run() {
  check("minimum history threshold is explicit and conservative", () => {
    assert.equal(TASK_EFFORT_MIN_COMPLETED_SAMPLES, 3);
    assert.ok(TASK_EFFORT_MAX_RELATIVE_MAD > 0);
  });

  check("fewer than three confirmed comparable children produces no estimate", () => {
    const tasks = historyTasks([20, 21]);
    const result = estimateTaskChecklistItemEffort({
      ...candidateChild("next"),
      parentTaskId: "new-task",
      subjectScope: "id:biology"
    }, tasks);
    assert.equal(result.status, "abstain");
    assert.equal(result.reasonCode, "insufficient-history");
    assert.equal(result.estimatedDurationMs, null);
    assert.equal(result.rawSampleCount, 2);
  });

  check("stable confirmed child history estimates from the median", () => {
    const tasks = historyTasks([19, 20, 21, 20]);
    const result = estimateTaskChecklistItemEffort({
      ...candidateChild("next"),
      parentTaskId: "new-task",
      subjectScope: "id:biology"
    }, tasks);
    assert.equal(result.status, "reliable");
    assert.equal(result.estimatedDurationMs, minute(20));
    assert.equal(result.sampleCount, 4);
    assert.equal(result.relativeMad <= TASK_EFFORT_MAX_RELATIVE_MAD, true);
  });

  check("multiple intervals from one completed child form one aggregated sample", () => {
    const tasks = [
      { id: "one", subjectId: "biology", checklist: [completedChild("child-one", [10, 10])] },
      { id: "two", subjectId: "biology", checklist: [completedChild("child-two", [20])] },
      { id: "three", subjectId: "biology", checklist: [completedChild("child-three", [20])] }
    ];
    const result = estimateTaskChecklistItemEffort({
      ...candidateChild("next"),
      parentTaskId: "new-task",
      subjectScope: "id:biology"
    }, tasks);
    assert.equal(result.status, "reliable");
    assert.equal(result.sampleCount, 3);
    assert.equal(result.estimatedDurationMs, minute(20));
    assert.equal(result.observations.find((item) => item.childId === "child-one").intervalCount, 2);
  });

  check("a single extreme observation is flagged and retained without dominating the estimate", () => {
    const tasks = historyTasks([20, 20, 21, 19, 300]);
    const result = estimateTaskChecklistItemEffort({
      ...candidateChild("next"),
      parentTaskId: "new-task",
      subjectScope: "id:biology"
    }, tasks);
    assert.equal(result.status, "reliable");
    assert.equal(result.estimatedDurationMs, minute(20));
    assert.equal(result.anomalyCount, 1);
    assert.equal(result.anomalies[0].durationMs, minute(300));
    assert.equal(result.observations.length, 5, "the unusual observation is retained in the audit result");
  });

  check("history that remains highly variable causes explicit abstention", () => {
    const tasks = historyTasks([10, 20, 30, 50, 60]);
    const result = estimateTaskChecklistItemEffort({
      ...candidateChild("next"),
      parentTaskId: "new-task",
      subjectScope: "id:biology"
    }, tasks);
    assert.equal(result.status, "abstain");
    assert.equal(result.reasonCode, "inconsistent-history");
    assert.equal(result.estimatedDurationMs, null);
    assert.ok(result.relativeMad > TASK_EFFORT_MAX_RELATIVE_MAD);
  });

  check("anomalies that leave too few clean examples do not produce an estimate", () => {
    const tasks = historyTasks([20, 20, 300]);
    const result = estimateTaskChecklistItemEffort({
      ...candidateChild("next"),
      parentTaskId: "new-task",
      subjectScope: "id:biology"
    }, tasks);
    assert.equal(result.status, "abstain");
    assert.equal(result.reasonCode, "insufficient-history-after-anomalies");
    assert.equal(result.anomalyCount, 1);
    assert.equal(result.estimatedDurationMs, null);
  });

  check("pending, interrupted and active work intervals never enter effort evidence", () => {
    const tasks = [
      { id: "one", subjectId: "biology", checklist: [completedChild("confirmed", [20])] },
      { id: "two", subjectId: "biology", checklist: [completedChild("pending", [20], { status: "pending-confirmation" })] },
      { id: "three", subjectId: "biology", checklist: [completedChild("interrupted", [20], { status: "interrupted" })] },
      { id: "four", subjectId: "biology", checklist: [candidateChild("active", { started: true })] }
    ];
    const result = estimateTaskChecklistItemEffort({
      ...candidateChild("next"),
      parentTaskId: "new-task",
      subjectScope: "id:biology"
    }, tasks);
    assert.equal(result.status, "abstain");
    assert.equal(result.rawSampleCount, 1);
    assert.equal(result.reasonCode, "insufficient-history");
  });

  check("a child already started abstains rather than estimating its unknown remaining work", () => {
    const tasks = historyTasks([20, 20, 20]);
    const result = estimateTaskChecklistItemEffort({
      ...candidateChild("next", { started: true }),
      parentTaskId: "new-task",
      subjectScope: "id:biology"
    }, tasks);
    assert.equal(result.status, "abstain");
    assert.equal(result.reasonCode, "item-already-started");
  });

  check("missing comparison groups and cross-subject histories are not guessed", () => {
    const tasks = [
      ...historyTasks([20, 20, 20]),
      ...historyTasks([2, 2, 2], { subjectId: "chemistry" })
    ];
    const missing = estimateTaskChecklistItemEffort({
      ...candidateChild("ungrouped", { group: "" }),
      effortGroupKey: "",
      parentTaskId: "new-task",
      subjectScope: "id:biology"
    }, tasks);
    const scoped = estimateTaskChecklistItemEffort({
      ...candidateChild("next"),
      parentTaskId: "new-task",
      subjectScope: "id:biology"
    }, tasks);
    assert.equal(missing.reasonCode, "missing-comparable-group");
    assert.equal(scoped.status, "reliable");
    assert.equal(scoped.sampleCount, 3);
    assert.equal(scoped.estimatedDurationMs, minute(20));
  });

  check("one-step and two-step nearly completed tasks become bounded, explainable nudges", () => {
    const history = historyTasks([20, 20, 20]);
    const tasks = [
      ...history,
      {
        id: "two-left",
        title: "Biology questions",
        subjectId: "biology",
        subject: "Biology",
        dueDate: "2026-12-20",
        createdAt: 20,
        checklist: [completedChild("two-done", [20]), candidateChild("two-a"), candidateChild("two-b")]
      },
      {
        id: "one-left",
        title: "Membrane worksheet",
        subjectId: "biology",
        subject: "Biology",
        dueDate: "2026-12-17",
        createdAt: 10,
        checklist: [completedChild("one-done", [20]), candidateChild("one-a")]
      },
      {
        id: "too-many-left",
        title: "Long worksheet",
        subjectId: "biology",
        subject: "Biology",
        checklist: [candidateChild("many-a"), candidateChild("many-b"), candidateChild("many-c")]
      }
    ];
    const result = recommendTaskChecklistFinishes(tasks, {
      now: new Date("2026-12-16T12:00:00Z").getTime(),
      limit: 2
    });
    assert.deepEqual(result.map((item) => item.taskId), ["one-left", "two-left"]);
    assert.equal(result[0].remainingCount, 1);
    assert.equal(result[0].estimatedDurationMs, minute(20));
    assert.equal(result[1].remainingCount, 2);
    assert.equal(result[1].estimatedDurationMs, minute(40));
    assert.match(result[0].reason, /one checklist step remains/);
  });

  check("learner-declared importance breaks ties between equally urgent finishes", () => {
    const tasks = [
      ...historyTasks([20, 20, 20]),
      {
        id: "lower-importance",
        title: "Lower importance",
        subjectId: "biology",
        dueDate: "2026-12-17",
        importance: 2,
        checklist: [candidateChild("lower-left")]
      },
      {
        id: "higher-importance",
        title: "Higher importance",
        subjectId: "biology",
        dueDate: "2026-12-17",
        importance: 5,
        checklist: [candidateChild("higher-left")]
      }
    ];
    const result = recommendTaskChecklistFinishes(tasks, {
      now: new Date("2026-12-16T12:00:00Z").getTime(),
      limit: 2
    });
    assert.deepEqual(result.map((item) => item.taskId), ["higher-importance", "lower-importance"]);
    assert.deepEqual(result.map((item) => item.importance), [5, 2]);
  });

  check("date urgency remains ahead of importance across different due dates", () => {
    const tasks = [
      ...historyTasks([20, 20, 20]),
      {
        id: "high-later",
        title: "Important later",
        subjectId: "biology",
        dueDate: "2026-12-20",
        importance: 5,
        checklist: [candidateChild("later-left")]
      },
      {
        id: "low-sooner",
        title: "Less important but due sooner",
        subjectId: "biology",
        dueDate: "2026-12-17",
        importance: 1,
        checklist: [candidateChild("sooner-left")]
      }
    ];
    const result = recommendTaskChecklistFinishes(tasks, {
      now: new Date("2026-12-16T12:00:00Z").getTime(),
      limit: 2
    });
    assert.deepEqual(result.map((item) => item.taskId), ["low-sooner", "high-later"]);
  });

  check("a suggestion must fit a known available-time window and unknown work is not forced", () => {
    const tasks = [
      ...historyTasks([20, 20, 20]),
      {
        id: "finish",
        title: "Finish the set",
        subjectId: "biology",
        subject: "Biology",
        checklist: [candidateChild("last")]
      },
      {
        id: "unknown",
        title: "Unclassified task",
        subjectId: "biology",
        subject: "Biology",
        checklist: [candidateChild("unknown-child", { group: "unseen-group" })]
      }
    ];
    const tooShort = recommendTaskChecklistFinishes(tasks, {
      now: new Date("2026-12-16T12:00:00Z").getTime(),
      availableMs: minute(10)
    });
    const sufficient = recommendTaskChecklistFinishes(tasks, {
      now: new Date("2026-12-16T12:00:00Z").getTime(),
      availableMs: minute(25)
    });
    assert.deepEqual(tooShort, []);
    assert.deepEqual(sufficient.map((item) => item.taskId), ["finish"]);
  });

  console.log("\nTask effort policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
