import assert from "node:assert/strict";
import {
  buildSchedulerSourceSnapshot,
  projectCommitmentSignals,
  projectMindmapAssociations,
  projectTimerWorkloadSignals,
  projectTodoTaskSignals
} from "../src/tools/schedulerSourceAdapter.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  const todayKey = "2026-12-16";
  const tomorrowKey = "2026-12-17";
  const tasks = [
    { id: "task-overdue", title: "Finish notes", dueDate: "2026-12-15", importance: 5, subjectId: "biology", topicIds: ["topic-b", "topic-a", "topic-a"] },
    { id: "task-today", title: "Submit worksheet", dueDate: todayKey, subject: "Biology" },
    { id: "task-future", title: "Read chapter", dueDate: tomorrowKey, importance: 7, subject: "biology" },
    { id: "task-unscheduled", title: "Organise folder", subject: "", essentialOverride: "essential" },
    { id: "task-invalid-date", title: "Check date", dueDate: "tomorrow" },
    { id: "task-completed", title: "Already done", dueDate: todayKey, done: true, subject: "biology" },
    { id: "task-other-subject", title: "Chemistry", dueDate: todayKey, subjectId: "chemistry" }
  ];

  check("Todo projection accepts valid early ISO dates and rejects impossible ones", () => {
    const result = projectTodoTaskSignals({
      tasks: [
        { id: "early-date", title: "Early date", dueDate: "0099-12-31" },
        { id: "bad-early-date", title: "Invalid date", dueDate: "0099-02-29" }
      ],
      todayKey: "0100-01-01"
    });
    assert.equal(result.tasks.find((item) => item.sourceId === "early-date").dueState, "overdue");
    assert.equal(result.tasks.find((item) => item.sourceId === "bad-early-date").dueState, "unknown-date");
  });

  check("Todo tasks preserve date-only urgency without inventing time or duration", () => {
    const result = projectTodoTaskSignals({
      tasks,
      todayKey,
      subjectId: "biology",
      subjectKey: "Biology"
    });
    assert.equal(result.taskCount, 5);
    assert.equal(result.hardBlockCount, 0);
    const byId = new Map(result.tasks.map((item) => [item.sourceId, item]));
    assert.equal(byId.get("task-overdue").dueState, "overdue");
    assert.equal(byId.get("task-overdue").importance, 5);
    assert.equal(byId.get("task-overdue").importanceState, "learner-declared");
    assert.deepEqual(byId.get("task-overdue").coverageTopicIds, ["topic-a", "topic-b"]);
    assert.equal(byId.get("task-future").importance, null);
    assert.equal(byId.get("task-future").importanceState, "unknown");
    assert.equal(byId.get("task-today").dueState, "today");
    assert.equal(byId.get("task-future").dueState, "upcoming");
    assert.equal(byId.get("task-unscheduled").dueState, "unscheduled");
    assert.equal(byId.get("task-unscheduled").essentialOverride, "essential");
    assert.equal(byId.get("task-invalid-date").dueState, "unknown-date");
    assert.equal(byId.get("task-overdue").temporalMeaning, "date-only-deadline");
    assert.equal(byId.get("task-overdue").estimatedDurationMs, null);
    assert.equal(byId.get("task-overdue").fixedInterval, null);
    assert.equal(byId.get("task-overdue").mayCreateHardBlock, false);
    assert.ok(result.exclusions.some((item) => item.sourceId === "task-completed"));
    assert.ok(result.exclusions.some((item) => item.sourceId === "task-other-subject"));
  });

  check("Todo projection does not mutate source tasks", () => {
    const snapshot = JSON.stringify(tasks);
    projectTodoTaskSignals({
      tasks,
      todayKey,
      subjectId: "biology",
      subjectKey: "biology"
    });
    assert.equal(JSON.stringify(tasks), snapshot);
  });

  const commitments = [{
    id: "commitment-daily",
    title: "Biology study group",
    subject: "Biology",
    subjectId: "biology",
    recurrence: {
      frequency: "daily",
      weekdays: [],
      startDate: "2026-12-14",
      endDate: "2026-12-18"
    },
    completions: {
      [todayKey]: { completedAt: 1000, via: "manual" },
      [tomorrowKey]: { skipped: true, at: 1100 },
      "2026-12-15": { skipped: true, at: 900 }
    }
  }, {
    id: "commitment-weekly",
    title: "Weekly club",
    subjectId: "biology",
    recurrence: {
      frequency: "weekly",
      weekdays: [3, 5],
      startDate: todayKey,
      endDate: "2026-12-25"
    },
    completions: {}
  }, {
    id: "commitment-other",
    title: "Chemistry club",
    subjectId: "chemistry",
    recurrence: { frequency: "daily", startDate: todayKey },
    completions: {}
  }, {
    id: "commitment-archived",
    title: "Old routine",
    subjectId: "biology",
    archivedAt: 1,
    recurrence: { frequency: "daily", startDate: todayKey },
    completions: {}
  }];

  check("recurring commitments expand only within the explicit date window", () => {
    const result = projectCommitmentSignals({
      commitments,
      todayKey,
      endDateKey: "2026-12-18",
      subjectId: "biology",
      subjectKey: "Biology"
    });
    const daily = result.occurrences.filter((item) => item.sourceId === "commitment-daily");
    assert.deepEqual(daily.map((item) => item.dateKey), [
      "2026-12-16", "2026-12-17", "2026-12-18"
    ]);
    assert.equal(daily[0].status, "done");
    assert.equal(daily[1].status, "skipped");
    assert.equal(daily[2].status, "scheduled");
    assert.ok(!result.occurrences.some((item) => item.dateKey < todayKey));
    assert.ok(!result.occurrences.some((item) => item.sourceId === "commitment-other"));
    assert.ok(!result.occurrences.some((item) => item.sourceId === "commitment-archived"));
    assert.equal(result.hardBlockCount, 0);
    assert.equal(daily[1].temporalMeaning, "dated-recurring-obligation");
    assert.equal(daily[1].timeOfDay, null);
    assert.equal(daily[1].estimatedDurationMs, null);
    assert.equal(daily[1].fixedInterval, null);
    assert.equal(daily[1].mayCreateHardBlock, false);
  });

  check("commitment skipped state is preserved and missing past days are not backfilled", () => {
    const result = projectCommitmentSignals({
      commitments,
      todayKey,
      endDateKey: "2026-12-17",
      subjectId: "biology",
      subjectKey: "Biology"
    });
    const daily = result.occurrences.filter((item) => item.sourceId === "commitment-daily");
    assert.equal(daily.length, 2);
    assert.equal(daily[0].status, "done");
    assert.equal(daily[1].status, "skipped");
  });

  check("commitment projections reject an implicit or reversed horizon", () => {
    assert.throws(() => projectCommitmentSignals({ commitments, todayKey }), /endDateKey/);
    assert.throws(() => projectCommitmentSignals({
      commitments,
      todayKey,
      endDateKey: "2026-12-15"
    }), /earlier/);
  });

  check("Timer history remains a daily aggregate, never per-task or fixed-availability evidence", () => {
    const history = {
      days: {
        "2026-12-14": { sessions: 2, ms: 3600000 },
        "2026-12-15": { sessions: 1, ms: 1800000 },
        "2026-12-16": { sessions: "bad", ms: -20 },
        "invalid": { sessions: 5, ms: 5000000 }
      }
    };
    const result = projectTimerWorkloadSignals({
      history,
      fromDateKey: "2026-12-14",
      toDateKey: "2026-12-15"
    });
    assert.equal(result.dayCount, 2);
    assert.equal(result.totalFocusSessionCount, 3);
    assert.equal(result.totalFocusDurationMs, 5400000);
    assert.equal(result.days[0].granularity, "local-day");
    assert.equal(result.days[0].attribution, "unavailable");
    assert.equal(result.days[0].role, "context-only");
    assert.equal(result.days[0].perActivityAttribution, false);
    assert.equal(result.days[0].perTaskAttribution, false);
    assert.equal(result.days[0].fixedAvailability, false);
    assert.equal(JSON.stringify(history).includes("2026-12-16"), true);
  });

  check("Mindmap manual links are deduplicated as undirected associations, never prerequisites", () => {
    const records = [
      { id: "node-a", meta: { manualLinks: ["node-b", "missing-node", "node-a"] } },
      { id: "node-b", meta: { manualLinks: ["node-a"] } }
    ];
    const snapshot = JSON.stringify(records);
    const result = projectMindmapAssociations({ records });
    assert.equal(result.associationCount, 2);
    assert.equal(result.prerequisiteCount, 0);
    const pair = result.associations.find((item) =>
      item.leftId === "node-a" && item.rightId === "node-b"
    );
    const unresolved = result.associations.find((item) =>
      item.leftId === "missing-node" || item.rightId === "missing-node"
    );
    assert.ok(pair);
    assert.equal(pair.direction, "undirected");
    assert.equal(pair.relationship, "untyped-association");
    assert.equal(pair.isPrerequisite, false);
    assert.equal(pair.blocksScheduling, false);
    assert.equal(unresolved.targetExists, false);
    assert.equal(JSON.stringify(records), snapshot);
  });

  check("combined Scheduler source snapshot keeps ownership boundaries visible", () => {
    const result = buildSchedulerSourceSnapshot({
      tasks: [{ id: "global-task", title: "Read", dueDate: tomorrowKey }],
      commitments: [{
        id: "global-repeat",
        title: "Practice",
        recurrence: { frequency: "daily", startDate: todayKey },
        completions: {}
      }],
      timerHistory: { days: { [todayKey]: { sessions: 1, ms: 1500000 } } },
      knowledgeRecords: [{ id: "a", meta: { manualLinks: ["b"] } }],
      todayKey,
      endDateKey: tomorrowKey
    });
    assert.equal(result.policyVersion, 3);
    assert.equal(result.todo.tasks[0].source, "todo-task");
    assert.equal(result.commitments.occurrences[0].source, "recurring-commitment");
    assert.equal(result.timer.days[0].source, "timer-daily-aggregate");
    assert.equal(result.mindmap.associations[0].source, "mindmap-manual-link");
    assert.equal(result.ownership.todoTasks, "Todo");
    assert.equal(result.ownership.learningEvidence, "Memory and Exam Questions");
  });

  console.log("\nScheduler source-adapter tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
