import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import {
  canCompleteTask,
  confirmTaskChecklistWork,
  createTaskChecklistItem,
  markTaskChecklistWorkInterrupted,
  normalizeTaskChecklist,
  startTaskChecklistWork,
  stopTaskChecklistWork
} from "../src/tools/taskChecklistModel.js";

const events = [];
const storage = new Map();
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "task-checklist-storage-tests",
  localStorage: {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); },
    removeItem(key) { storage.delete(key); }
  }
};
globalThis.CustomEvent = class {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
  }
};
globalThis.document = {
  dispatchEvent(event) { events.push(event); }
};

const db = await import("../src/db.js");
assert.equal(db.DB_VERSION, 33);

const DB_NAME = "neuronet-task-checklist-storage-tests";
const BASE = 1_700_000_000_000;

function task(overrides = {}) {
  return {
    id: "parent-task",
    title: "Revise biology paper 1",
    createdAt: BASE,
    ...overrides
  };
}

function checklistItem(id, title, overrides = {}) {
  return createTaskChecklistItem({
    id,
    title,
    createdAt: BASE - 1_000,
    ...overrides
  }, { now: BASE - 1_000, id });
}

function activeChecklist(childId, intervalId, now) {
  let checklist = [checklistItem(childId, "Active child")];
  checklist = startTaskChecklistWork(checklist, childId, { now, id: intervalId });
  return checklist;
}

test.before(async () => {
  await db.initDB(DB_NAME);
});

test.beforeEach(async () => {
  await db.initDB(DB_NAME);
  await db.clearTasks();
  events.length = 0;
});

test.after(() => {
  db.closeDB();
});

test("a parent Todo with stable-ID checklist children persists unchanged", async () => {
  const checklist = [
    checklistItem("child-a", "Answer question 1"),
    checklistItem("child-b", "Answer question 2")
  ];
  const saved = await db.addTask(task({
    id: "parent-stable-children",
    checklist
  }));

  assert.equal(saved.type, "task");
  assert.equal(saved.checklist.length, 2);
  assert.deepEqual(saved.checklist.map((item) => item.id), ["child-a", "child-b"]);
  assert.deepEqual(await db.getAllTasks(), [saved]);
  assert.equal(
    (await db.getAllTasks()).find((record) => record.id === saved.id).checklist[0].id,
    "child-a"
  );
});

test("Todo Topic links persist as unique stable IDs", async () => {
  const saved = await db.addTask(task({
    id: "topic-linked-homework",
    topicIds: ["topic-cells", "topic-membranes", "topic-cells"]
  }));
  assert.deepEqual(saved.topicIds, ["topic-cells", "topic-membranes"]);
  assert.deepEqual((await db.getAllTasks())[0].topicIds, saved.topicIds);
});

test("Todo learning work links persist by exact stable action ID", async () => {
  const saved = await db.addTask(task({
    id: "action-backed-homework",
    backingActionIds: ["repair:memory:failure-7:objective-2", "repair:memory:failure-7:objective-2", "retrieval:memory:card:card-4:100"]
  }));
  assert.deepEqual(saved.backingActionIds, [
    "repair:memory:failure-7:objective-2",
    "retrieval:memory:card:card-4:100"
  ]);
  assert.deepEqual((await db.getAllTasks())[0].backingActionIds, saved.backingActionIds);
});

test("a parent with incomplete checklist children cannot be saved as done", async () => {
  const checklist = [
    checklistItem("child-complete", "Completed child", {
      done: true,
      completedAt: BASE - 500
    }),
    checklistItem("child-open", "Incomplete child")
  ];
  assert.equal(canCompleteTask({ checklist }), false);
  await assert.rejects(
    db.addTask(task({ id: "parent-done-invalid", done: true, checklist })),
    /A parent task cannot be completed until every checklist child is complete\./
  );
  assert.deepEqual(await db.getAllTasks(), []);
});

test("child work intervals and confirmation metadata survive a DB close and reopen", async () => {
  let checklist = [
    checklistItem("child-1", "Plan the answer"),
    checklistItem("child-2", "Write the answer")
  ];

  // child-1: confirmed, adjusted with correction note, stopped then interrupted.
  checklist = startTaskChecklistWork(checklist, "child-1", { now: BASE + 1_000, id: "c1-confirmed" });
  checklist = stopTaskChecklistWork(checklist, "child-1", { now: BASE + 61_000, intervalId: "c1-confirmed" });
  checklist = confirmTaskChecklistWork(checklist, "child-1", {
    intervalId: "c1-confirmed",
    confirmedDurationMs: 60_000,
    now: BASE + 62_000
  });

  checklist = startTaskChecklistWork(checklist, "child-1", { now: BASE + 101_000, id: "c1-adjusted" });
  checklist = stopTaskChecklistWork(checklist, "child-1", { now: BASE + 161_000, intervalId: "c1-adjusted" });
  checklist = confirmTaskChecklistWork(checklist, "child-1", {
    intervalId: "c1-adjusted",
    confirmedDurationMs: 42_000,
    now: BASE + 162_000,
    correctionNote: "A short break was included in the raw capture."
  });

  checklist = startTaskChecklistWork(checklist, "child-1", { now: BASE + 201_000, id: "c1-interrupted" });
  checklist = stopTaskChecklistWork(checklist, "child-1", { now: BASE + 231_000, intervalId: "c1-interrupted" });
  checklist = markTaskChecklistWorkInterrupted(checklist, "child-1", {
    intervalId: "c1-interrupted",
    now: BASE + 232_000,
    reason: "learner-switched-task"
  });

  // child-2: confirmed and actively interrupted (no raw elapsed time invented).
  checklist = startTaskChecklistWork(checklist, "child-2", { now: BASE + 301_000, id: "c2-confirmed" });
  checklist = stopTaskChecklistWork(checklist, "child-2", { now: BASE + 361_000, intervalId: "c2-confirmed" });
  checklist = confirmTaskChecklistWork(checklist, "child-2", {
    intervalId: "c2-confirmed",
    confirmedDurationMs: 60_000,
    now: BASE + 362_000
  });

  checklist = startTaskChecklistWork(checklist, "child-2", { now: BASE + 401_000, id: "c2-interrupted" });
  checklist = markTaskChecklistWorkInterrupted(checklist, "child-2", {
    intervalId: "c2-interrupted",
    now: BASE + 406_000,
    reason: "learner-marked-interrupted"
  });

  checklist = normalizeTaskChecklist(checklist);
  const saved = await db.addTask(task({ id: "parent-work-intervals", checklist }));

  db.closeDB();
  await db.initDB(DB_NAME);
  const reloaded = await db.getAllTasks();
  assert.deepEqual(reloaded, [saved]);
  assert.equal(reloaded[0].checklist[0].id, "child-1");
  assert.equal(reloaded[0].checklist[1].id, "child-2");

  const child1 = reloaded[0].checklist[0];
  assert.deepEqual(child1.workIntervals.map((interval) => interval.id), [
    "c1-confirmed", "c1-adjusted", "c1-interrupted"
  ]);

  const confirmed = child1.workIntervals[0];
  assert.equal(confirmed.status, "confirmed");
  assert.equal(confirmed.startedAt, BASE + 1_000);
  assert.equal(confirmed.stoppedAt, BASE + 61_000);
  assert.equal(confirmed.rawElapsedMs, 60_000);
  assert.equal(confirmed.confirmedDurationMs, 60_000);
  assert.equal(confirmed.confirmedAt, BASE + 62_000);
  assert.equal(confirmed.correctionNote, "");
  assert.deepEqual(confirmed.events.map((event) => event.type), [
    "started", "stopped", "confirmed"
  ]);
  assert.equal(confirmed.events[1].rawElapsedMs, 60_000);
  assert.equal(confirmed.events[2].confirmedDurationMs, 60_000);

  const adjusted = child1.workIntervals[1];
  assert.equal(adjusted.status, "adjusted");
  assert.equal(adjusted.rawElapsedMs, 60_000);
  assert.equal(adjusted.confirmedDurationMs, 42_000);
  assert.equal(adjusted.confirmedAt, BASE + 162_000);
  assert.equal(adjusted.correctionNote, "A short break was included in the raw capture.");
  assert.deepEqual(adjusted.events.map((event) => event.type), [
    "started", "stopped", "adjusted"
  ]);
  assert.equal(adjusted.events[2].confirmedDurationMs, 42_000);
  assert.equal(adjusted.events[2].note, "A short break was included in the raw capture.");

  const stoppedInterrupted = child1.workIntervals[2];
  assert.equal(stoppedInterrupted.status, "interrupted");
  assert.equal(stoppedInterrupted.stoppedAt, BASE + 231_000);
  assert.equal(stoppedInterrupted.rawElapsedMs, 30_000);
  assert.equal(stoppedInterrupted.confirmedDurationMs, null);
  assert.equal(stoppedInterrupted.interruptedAt, BASE + 232_000);
  assert.equal(stoppedInterrupted.interruptionReason, "learner-switched-task");
  assert.deepEqual(stoppedInterrupted.events.map((event) => event.type), [
    "started", "stopped", "interrupted"
  ]);
  assert.equal(stoppedInterrupted.events[2].reason, "learner-switched-task");
  assert.equal(stoppedInterrupted.events[2].rawElapsedMs, 30_000);

  const child2 = reloaded[0].checklist[1];
  assert.deepEqual(child2.workIntervals.map((interval) => interval.id), [
    "c2-confirmed", "c2-interrupted"
  ]);
  const activeInterrupted = child2.workIntervals[1];
  assert.equal(activeInterrupted.status, "interrupted");
  assert.equal(activeInterrupted.stoppedAt, BASE + 406_000);
  assert.equal(activeInterrupted.rawElapsedMs, null);
  assert.equal(activeInterrupted.confirmedDurationMs, null);
  assert.equal(activeInterrupted.interruptedAt, BASE + 406_000);
  assert.equal(activeInterrupted.interruptionReason, "learner-marked-interrupted");
  assert.deepEqual(activeInterrupted.events.map((event) => event.type), [
    "started", "interrupted"
  ]);
});

test("a checklist update queues the complete canonical task payload in the tasks outbox", async () => {
  const created = await db.addTask(task({
    id: "outbox-parent",
    checklist: [checklistItem("outbox-child", "Outbox child")]
  }));

  let updatedChecklist = startTaskChecklistWork(created.checklist, "outbox-child", {
    now: BASE + 1_000,
    id: "outbox-interval"
  });
  updatedChecklist = stopTaskChecklistWork(updatedChecklist, "outbox-child", {
    now: BASE + 31_000,
    intervalId: "outbox-interval"
  });
  updatedChecklist = confirmTaskChecklistWork(updatedChecklist, "outbox-child", {
    intervalId: "outbox-interval",
    confirmedDurationMs: 30_000,
    now: BASE + 32_000
  });
  const persistedAfterUpdate = await db.addTask({
    ...created,
    checklist: updatedChecklist
  });
  assert.deepEqual(await db.getAllTasks(), [persistedAfterUpdate]);

  const outbox = await db.getSyncOutbox(100);
  const taskRows = outbox.filter((row) =>
    row.collection === "tasks" && row.recordId === persistedAfterUpdate.id
  );
  assert.equal(taskRows.length, 1);
  assert.equal(taskRows[0].type, "upsert");
  assert.deepEqual(taskRows[0].payload, persistedAfterUpdate);
  assert.deepEqual(taskRows[0].payload.checklist, persistedAfterUpdate.checklist);
  assert.equal(taskRows[0].payload.checklist[0].workIntervals[0].status, "confirmed");

  assert.equal(
    outbox.some((row) => /checklist/i.test(String(row.collection || ""))),
    false,
    "checklist work history must not be duplicated into a separate sync collection"
  );
});

test("deleteTask and clearTasks follow task-store sync semantics without leaving live records", async () => {
  const first = await db.addTask(task({
    id: "delete-parent",
    title: "Delete me",
    createdAt: BASE + 1,
    checklist: [checklistItem("delete-child", "Child")]
  }));
  const second = await db.addTask(task({
    id: "clear-parent-a",
    title: "Clear me A",
    createdAt: BASE + 2
  }));
  const third = await db.addTask(task({
    id: "clear-parent-b",
    title: "Clear me B",
    createdAt: BASE + 3
  }));

  await db.deleteTask(first.id);
  const afterDelete = await db.getAllTasks();
  assert.deepEqual(afterDelete.map((record) => record.id), [second.id, third.id]);
  assert.equal(afterDelete.some((record) => record.id === first.id), false);

  const deleteOutbox = await db.getSyncOutbox(100);
  const deleteRow = deleteOutbox.find((row) =>
    row.collection === "tasks" && row.recordId === first.id
  );
  assert.ok(deleteRow);
  assert.equal(deleteRow.type, "delete");
  assert.equal(deleteRow.payload, null);

  await db.clearTasks();
  assert.deepEqual(await db.getAllTasks(), []);

  const clearedOutbox = await db.getSyncOutbox(100);
  for (const clearedId of [second.id, third.id]) {
    const row = clearedOutbox.find((entry) =>
      entry.collection === "tasks" && entry.recordId === clearedId
    );
    assert.ok(row, "clearTasks must queue a delete row for " + clearedId);
    assert.equal(row.type, "delete");
    assert.equal(row.payload, null);
  }
  assert.equal(
    clearedOutbox.some((row) =>
      row.collection === "tasks" &&
      [second.id, third.id].includes(row.recordId) &&
      row.type !== "delete"
    ),
    false
  );
});

test("tasks and their checklists remain isolated between local account workspaces", async () => {
  await db.switchDBToAccount("task-account-a");
  assert.equal(db.getCurrentDBName(), "neuronet-account-task-account-a");
  const savedA = await db.addTask(task({
    id: "account-a-task",
    createdAt: BASE + 10,
    checklist: [checklistItem("account-a-child", "Account A child")]
  }));

  await db.switchDBToAccount("task-account-b");
  assert.equal(db.getCurrentDBName(), "neuronet-account-task-account-b");
  assert.deepEqual(await db.getAllTasks(), []);
  const savedB = await db.addTask(task({
    id: "account-b-task",
    createdAt: BASE + 20,
    checklist: [checklistItem("account-b-child", "Account B child")]
  }));

  await db.switchDBToAccount("task-account-a");
  assert.deepEqual(await db.getAllTasks(), [savedA]);

  await db.switchDBToAccount("task-account-b");
  assert.deepEqual(await db.getAllTasks(), [savedB]);

  db.closeDB();
  await db.initDB(DB_NAME);
});

test("a concurrent second active checklist interval is rejected at the transaction boundary", async () => {
  const taskA = task({
    id: "active-task-a",
    createdAt: BASE + 30,
    checklist: activeChecklist("active-child-a", "active-interval-a", BASE + 30_000)
  });
  const taskB = task({
    id: "active-task-b",
    createdAt: BASE + 31,
    checklist: activeChecklist("active-child-b", "active-interval-b", BASE + 31_000)
  });

  const results = await Promise.allSettled([db.addTask(taskA), db.addTask(taskB)]);
  const fulfilled = results.filter((result) => result.status === "fulfilled");
  const rejected = results.filter((result) => result.status === "rejected");
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.match(
    rejected[0].reason.message,
    /Another checklist item is already active/
  );

  const persisted = await db.getAllTasks();
  const activeIntervals = persisted.flatMap((record) =>
    (record.checklist || []).flatMap((item) =>
      (item.workIntervals || []).filter((interval) => interval.status === "active")
    )
  );
  assert.equal(activeIntervals.length, 1);
  assert.equal(persisted.length, 1);
});

test("a stale task snapshot cannot erase events, remove children or intervals, or roll back transitions", async () => {
  let initialChecklist = [checklistItem("history-child", "History child")];
  initialChecklist = startTaskChecklistWork(initialChecklist, "history-child", {
    now: BASE + 1_000,
    id: "history-interval"
  });
  const initial = await db.addTask(task({
    id: "history-parent",
    createdAt: BASE + 40,
    checklist: initialChecklist
  }));
  const staleSnapshot = structuredClone(initial);

  // Stop first (active -> pending-confirmation) and persist that transition,
  // because the DB requires status changes to follow allowed stepwise transitions.
  const pendingChecklist = stopTaskChecklistWork(initial.checklist, "history-child", {
    now: BASE + 61_000,
    intervalId: "history-interval"
  });
  const pending = await db.addTask({ ...initial, checklist: pendingChecklist });
  assert.equal(pending.checklist[0].workIntervals[0].status, "pending-confirmation");

  const confirmedChecklist = confirmTaskChecklistWork(pending.checklist, "history-child", {
    intervalId: "history-interval",
    confirmedDurationMs: 60_000,
    now: BASE + 62_000
  });
  const confirmed = await db.addTask({ ...pending, checklist: confirmedChecklist });
  assert.equal(confirmed.checklist[0].workIntervals[0].status, "confirmed");

  await assert.rejects(db.addTask(staleSnapshot));
  assert.deepEqual(await db.getAllTasks(), [confirmed]);

  // Removing a recorded child is rejected and leaves the persisted task untouched.
  await assert.rejects(
    db.addTask({ ...confirmed, checklist: [] }),
    /A task update cannot remove an existing checklist child: history-child/
  );

  // Removing a recorded interval is rejected.
  await assert.rejects(
    db.addTask({
      ...confirmed,
      checklist: [{
        ...confirmed.checklist[0],
        workIntervals: []
      }]
    }),
    /A task update cannot remove a recorded work interval: history-interval/
  );

  // Downgrading a confirmed interval by truncating its events is rejected.
  const downgradedInterval = structuredClone(confirmed.checklist[0].workIntervals[0]);
  downgradedInterval.status = "pending-confirmation";
  downgradedInterval.confirmedDurationMs = null;
  downgradedInterval.confirmedAt = null;
  downgradedInterval.events = downgradedInterval.events.slice(0, 2);
  await assert.rejects(db.addTask({
    ...confirmed,
    checklist: [{
      ...confirmed.checklist[0],
      workIntervals: [downgradedInterval]
    }]
  }));
  assert.deepEqual(await db.getAllTasks(), [confirmed]);

});
