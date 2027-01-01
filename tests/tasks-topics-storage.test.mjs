import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const dbEvents = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "tasks-topics-storage-tests",
  localStorage: {
    getItem() { return null; },
    setItem() {},
    removeItem() {}
  }
};
globalThis.CustomEvent = class {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
  }
};
globalThis.document = {
  dispatchEvent(event) { dbEvents.push(event); }
};

const { SCHEMA_VERSION } = await import("../src/schema.js");
const db = await import("../src/db.js");

async function clearWorkspace() {
  await db.clearTasks();
  await db.clearTopics();
  await db.clearSubjects();
  await db.clearCards();
  await db.clearDecks();
  await db.clearQuotes();
  await db.clearCues();
  await db.clearNodes();
}

async function freshDb(name) {
  db.closeDB();
  await db.initDB(name);
  await clearWorkspace();
  return name;
}

async function deleteDb(name) {
  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(`Test database deletion was blocked: ${name}`));
  });
}

test("task topicIds persist, normalize, and travel in sync outbox payloads", async () => {
  const name = "neuronet-task-topicids-outbox";
  await freshDb(name);

  const created = await db.addTask({
    title: "Read chapter 1",
    subject: "Biology",
    subjectId: "sub-bio",
    topicIds: [" topic-1 ", "topic-2", "topic-1", "", "topic-3"]
  });

  assert.deepEqual(created.topicIds, ["topic-1", "topic-2", "topic-3"]);

  const loaded = await db.getAllTasks();
  assert.equal(loaded.length, 1);
  assert.deepEqual(loaded[0].topicIds, ["topic-1", "topic-2", "topic-3"]);

  const outbox = await db.getSyncOutbox(100);
  const taskOp = outbox.find((operation) => operation.collection === "tasks" && operation.recordId === created.id);
  assert.ok(taskOp, "task upsert should be queued");
  assert.equal(taskOp.type, "upsert");
  assert.deepEqual(taskOp.payload.topicIds, ["topic-1", "topic-2", "topic-3"]);

  await deleteDb(name);
});

test("task later fields persist, normalize, and survive spread edits", async () => {
  const name = "neuronet-task-later-outbox";
  await freshDb(name);

  const created = await db.addTask({
    title: "Long horizon project",
    laterUntil: "2027-02-01",
    laterCount: 2
  });
  assert.equal(created.laterUntil, "2027-02-01");
  assert.equal(created.laterCount, 2);

  const loaded = (await db.getAllTasks()).find((task) => task.id === created.id);
  assert.equal(loaded.laterUntil, "2027-02-01");
  assert.equal(loaded.laterCount, 2);

  const outbox = await db.getSyncOutbox(100);
  const taskOp = outbox.find((operation) => operation.collection === "tasks" && operation.recordId === created.id);
  assert.ok(taskOp, "task upsert should be queued");
  assert.equal(taskOp.payload.laterUntil, "2027-02-01");
  assert.equal(taskOp.payload.laterCount, 2);

  const edited = await db.addTask({ ...loaded, title: "Renamed", laterUntil: "not-a-date", laterCount: -5 });
  assert.equal(edited.laterUntil, "");
  assert.equal(edited.laterCount, 0);
  assert.equal(edited.title, "Renamed");

  await deleteDb(name);
});

test("task edits preserve topicIds when spread and allow explicit updates", async () => {
  const name = "neuronet-task-topicids-preserve";
  await freshDb(name);

  const created = await db.addTask({
    title: "Essay plan",
    subject: "Biology",
    subjectId: "sub-bio",
    topicIds: ["topic-1", "topic-2"]
  });

  // Typical UI edit path: spread existing task, change fields, pass topicIds explicitly.
  const edited = await db.addTask({
    ...created,
    title: "Essay plan v2",
    topicIds: ["topic-2"]
  });
  assert.deepEqual(edited.topicIds, ["topic-2"]);

  // Toggle/done-style path spreads task and does not mention topicIds; normalization preserves it.
  const toggled = await db.addTask({ ...edited, done: true, completedAt: 1234 });
  assert.equal(toggled.done, true);
  assert.deepEqual(toggled.topicIds, ["topic-2"]);

  const loaded = (await db.getAllTasks()).find((task) => task.id === created.id);
  assert.deepEqual(loaded.topicIds, ["topic-2"]);
  assert.equal(loaded.title, "Essay plan v2");
  assert.equal(loaded.done, true);

  await deleteDb(name);
});

test("task topicIds survive local replacement bundle/restore and remote apply round-trip; dangling deleted topics are safe", async () => {
  const name = "neuronet-task-topicids-roundtrip";
  await freshDb(name);

  const topic = await db.addTopic({ id: "topic-live", title: "Cells", subject: "Biology", subjectId: "sub-bio" });
  const task = await db.addTask({
    id: "task-1",
    title: "Revise cells",
    subject: "Biology",
    subjectId: "sub-bio",
    topicIds: [topic.id, "topic-deleted"]
  });

  // Local replacement bundle carries the task record as-is (including topicIds).
  const bundle = await db.getLocalSyncReplacementBundle();
  const bundledTask = bundle.records.tasks.find((record) => record.id === "task-1");
  assert.ok(bundledTask);
  assert.deepEqual(bundledTask.topicIds, ["topic-live", "topic-deleted"]);

  // Delete the linked topic (dangling reference) - task remains loadable with topicIds intact.
  await db.deleteTopic("topic-live");
  const afterTopicDelete = (await db.getAllTasks()).find((record) => record.id === "task-1");
  assert.deepEqual(afterTopicDelete.topicIds, ["topic-live", "topic-deleted"]);

  // Remote upsert applies and preserves topicIds.
  await db.applyRemoteSyncChanges([{
    revision: 1,
    collection: "tasks",
    recordId: "task-remote",
    version: 1,
    operationId: "op-task-remote-1",
    type: "upsert",
    payload: {
      id: "task-remote",
      type: "task",
      title: "Remote linked task",
      subject: "Biology",
      subjectId: "sub-bio",
      topicIds: ["topic-live", "topic-missing"],
      done: false,
      createdAt: 1,
      updatedAt: 1
    }
  }], 1);
  const remote = (await db.getAllTasks()).find((record) => record.id === "task-remote");
  assert.ok(remote);
  assert.deepEqual(remote.topicIds, ["topic-live", "topic-missing"]);

  // Remote delete applies normally.
  await db.applyRemoteSyncChanges([{
    revision: 2,
    collection: "tasks",
    recordId: "task-remote",
    version: 2,
    operationId: "op-task-remote-2",
    type: "delete",
    payload: null
  }], 2);
  const afterDelete = await db.getAllTasks();
  assert.equal(afterDelete.some((record) => record.id === "task-remote"), false);
  assert.equal(afterDelete.some((record) => record.id === "task-1"), true);

  await deleteDb(name);
});

test("task timer entries preserve subtask attribution through add/get/spread and sync outbox", async () => {
  const name = "neuronet-task-time-attribution-roundtrip";
  await freshDb(name);

  const created = await db.addTask({
    title: "Essay",
    subtasks: [{ id: "sub-1", title: "Intro", done: false }],
    timeEntries: [
      {
        id: "entry-attributed",
        minutes: 25,
        startedAt: 1000,
        endedAt: 1501000,
        dateKey: "2026-12-30",
        source: "timer",
        subtaskId: " sub-1 ",
        subtaskTitle: " Intro\n paragraph "
      },
      {
        id: "entry-plain",
        minutes: 10,
        startedAt: 2000,
        endedAt: 602000,
        dateKey: "2026-12-30",
        source: "timer"
      }
    ]
  });

  assert.deepEqual(created.timeEntries[0], {
    id: "entry-attributed",
    minutes: 25,
    startedAt: 1000,
    endedAt: 1501000,
    dateKey: "2026-12-30",
    source: "timer",
    subtaskId: "sub-1",
    subtaskTitle: "Intro paragraph"
  });
  assert.equal("subtaskId" in created.timeEntries[1], false);

  const loaded = (await db.getAllTasks()).find((task) => task.id === created.id);
  assert.deepEqual(loaded.timeEntries[0].subtaskId, "sub-1");
  assert.deepEqual(loaded.timeEntries[0].subtaskTitle, "Intro paragraph");

  const edited = await db.addTask({ ...loaded, title: "Essay draft" });
  assert.equal(edited.timeEntries[0].subtaskId, "sub-1");
  assert.equal(edited.timeEntries[0].subtaskTitle, "Intro paragraph");

  const outbox = await db.getSyncOutbox(100);
  const taskOp = outbox.find((operation) => operation.collection === "tasks" && operation.recordId === created.id);
  assert.ok(taskOp, "task upsert should be queued");
  assert.equal(taskOp.payload.timeEntries[0].subtaskId, "sub-1");
  assert.equal(taskOp.payload.timeEntries[0].subtaskTitle, "Intro paragraph");

  await deleteDb(name);
});

test("task progress field round-trips through add/get/spread/edit and sync outbox", async () => {
  const name = "neuronet-task-progress-roundtrip";
  await freshDb(name);

  const created = await db.addTask({
    title: "Read book",
    subject: "Biology",
    subjectId: "sub-bio",
    progress: { unit: "pages", total: 300, done: 120 }
  });

  assert.deepEqual(created.progress, { unit: "pages", total: 300, done: 120 });

  const loaded = (await db.getAllTasks()).find((task) => task.id === created.id);
  assert.ok(loaded);
  assert.deepEqual(loaded.progress, { unit: "pages", total: 300, done: 120 });

  // edit/spread path preserves and allows explicit update
  const edited = await db.addTask({
    ...loaded,
    title: "Read book (edited)",
    progress: { unit: "pages", total: 300, done: 145 }
  });
  assert.deepEqual(edited.progress, { unit: "pages", total: 300, done: 145 });

  const toggled = await db.addTask({ ...edited, done: true, completedAt: 1234 });
  assert.deepEqual(toggled.progress, { unit: "pages", total: 300, done: 145 });

  const outbox = await db.getSyncOutbox(100);
  const taskOp = outbox.find((operation) => operation.collection === "tasks" && operation.recordId === created.id);
  assert.ok(taskOp, "task upsert should be queued");
  assert.deepEqual(taskOp.payload.progress, { unit: "pages", total: 300, done: 145 });

  await deleteDb(name);
});

test("task scheduler fields and scheduler time entries round-trip through storage/sync and versions unchanged", async () => {
  const name = "neuronet-task-scheduler-roundtrip";
  await freshDb(name);

  assert.equal(db.DB_VERSION, 28);
  assert.equal(SCHEMA_VERSION, 18);

  const created = await db.addTask({
    title: "Read chapter",
    subject: "Biology",
    subjectId: "sub-bio",
    plannedDate: "2026-12-30",
    schedulerBlocks: [
      {
        id: "blk-1",
        dateKey: "2026-12-30",
        startTime: "09:00",
        durationMinutes: 30,
        done: false,
        completedAt: null
      }
    ],
    timeEntries: [
      {
        id: "timer-1",
        minutes: 25,
        startedAt: 1000,
        endedAt: 1501000,
        dateKey: "2026-12-30",
        source: "timer"
      },
      {
        id: "scheduler-blk-1",
        minutes: 30,
        startedAt: 2000,
        endedAt: 3800000,
        dateKey: "2026-12-30",
        source: "scheduler",
        schedulerBlockId: "blk-1"
      }
    ]
  });

  assert.equal(created.plannedDate, "2026-12-30");
  assert.deepEqual(created.schedulerBlocks, [
    { id: "blk-1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30, done: false, completedAt: null, kind: "focus" }
  ]);
  assert.equal(created.timeEntries[1].source, "scheduler");
  assert.equal(created.timeEntries[1].schedulerBlockId, "blk-1");

  const loaded = (await db.getAllTasks()).find((task) => task.id === created.id);
  assert.ok(loaded);
  assert.equal(loaded.plannedDate, "2026-12-30");
  assert.equal(loaded.schedulerBlocks[0].id, "blk-1");
  assert.equal(loaded.timeEntries[0].source, "timer");
  assert.equal(loaded.timeEntries[1].source, "scheduler");
  assert.equal(loaded.timeEntries[1].schedulerBlockId, "blk-1");

  // spread edit preserves scheduler fields
  const edited = await db.addTask({
    ...loaded,
    title: "Read chapter (edited)",
    schedulerBlocks: [
      { ...loaded.schedulerBlocks[0], done: true, completedAt: 999 }
    ]
  });
  assert.equal(edited.plannedDate, "2026-12-30");
  assert.equal(edited.schedulerBlocks[0].done, true);
  assert.equal(edited.schedulerBlocks[0].completedAt, 999);
  assert.equal(edited.timeEntries[1].schedulerBlockId, "blk-1");

  const outbox = await db.getSyncOutbox(200);
  const taskOp = outbox.find((operation) => operation.collection === "tasks" && operation.recordId === created.id);
  assert.ok(taskOp, "task upsert should be queued");
  assert.equal(taskOp.payload.plannedDate, "2026-12-30");
  assert.equal(taskOp.payload.schedulerBlocks[0].id, "blk-1");
  assert.equal(taskOp.payload.timeEntries[1].source, "scheduler");
  assert.equal(taskOp.payload.timeEntries[1].schedulerBlockId, "blk-1");

  const bundle = await db.getLocalSyncReplacementBundle();
  const bundledTask = bundle.records.tasks.find((record) => record.id === created.id);
  assert.ok(bundledTask, "export/replacement bundle carries the task");
  assert.equal(bundledTask.plannedDate, "2026-12-30");
  assert.equal(bundledTask.schedulerBlocks[0].id, "blk-1");
  assert.equal(bundledTask.timeEntries[1].source, "scheduler");

  await db.applyRemoteSyncChanges([{
    revision: 1,
    collection: "tasks",
    recordId: "task-scheduler-remote",
    version: 1,
    operationId: "op-task-scheduler-remote-1",
    type: "upsert",
    payload: {
      id: "task-scheduler-remote",
      type: "task",
      title: "Remote scheduled task",
      plannedDate: "2026-12-30",
      schedulerBlocks: [{ id: "remote-blk", dateKey: "2026-12-30", startTime: "11:00", durationMinutes: 15, done: true, completedAt: 777 }],
      timeEntries: [{ id: "scheduler-remote-blk", minutes: 15, startedAt: 1000, endedAt: 901000, dateKey: "2026-12-30", source: "scheduler", schedulerBlockId: "remote-blk" }],
      done: false,
      createdAt: 1,
      updatedAt: 1
    }
  }], 1);
  const remote = (await db.getAllTasks()).find((record) => record.id === "task-scheduler-remote");
  assert.ok(remote, "remote scheduler task applied");
  assert.equal(remote.plannedDate, "2026-12-30");
  assert.equal(remote.schedulerBlocks[0].id, "remote-blk");
  assert.equal(remote.schedulerBlocks[0].done, true);
  assert.equal(remote.timeEntries[0].source, "scheduler");
  assert.equal(remote.timeEntries[0].schedulerBlockId, "remote-blk");

  await deleteDb(name);
});

test("commitment primary/schedulerIntent/schedulerBlocks round-trip through storage/sync and breaks stay non-credit", async () => {
  const name = "neuronet-commitment-scheduler-roundtrip";
  await freshDb(name);

  const created = await db.addCommitment({
    title: "Journal",
    subject: "Life",
    primary: true,
    objectiveId: "obj-1",
    importance: "high",
    schedulerIntent: { targetSessions: 2, defaultSessionMinutes: 20, breakMinutes: 5, autoBreaks: false },
    schedulerBlocks: [
      { id: "cblk-1", dateKey: "2026-12-30", startTime: "08:00", durationMinutes: 20, kind: "focus", done: false, completedAt: null },
      { id: "cblk-break", dateKey: "2026-12-30", startTime: "08:20", durationMinutes: 5, kind: "break", done: true, completedAt: 123 }
    ],
    timeEntries: [
      { id: "scheduler-cblk-1", minutes: 20, startedAt: 1000, endedAt: 1201000, dateKey: "2026-12-30", source: "scheduler", schedulerBlockId: "cblk-1" }
    ],
    recurrence: { frequency: "daily", weekdays: [], startDate: "", endDate: "", startTime: "", endTime: "" }
  });

  assert.equal(created.primary, true);
  assert.equal(created.objectiveId, undefined);
  assert.equal(created.importance, undefined);
  assert.equal(created.schedulerIntent.targetSessions, undefined);
  assert.equal(created.schedulerIntent.defaultSessionMinutes, 20);
  assert.equal(created.schedulerBlocks[0].kind, "focus");
  assert.equal(created.schedulerBlocks[1].kind, "break");

  const loaded = (await db.getAllCommitments()).find((c) => c.id === created.id);
  assert.ok(loaded);
  assert.equal(loaded.primary, true);
  assert.equal(loaded.objectiveId, undefined);
  assert.equal(loaded.importance, undefined);
  assert.equal(loaded.schedulerBlocks[1].kind, "break");
  assert.equal(loaded.timeEntries[0].schedulerBlockId, "cblk-1");

  const edited = await db.addCommitment({ ...loaded, primary: false, objectiveId: "obj-2", importance: "low" });
  assert.equal(edited.primary, false);
  assert.equal(edited.objectiveId, undefined);
  assert.equal(edited.importance, undefined);
  assert.equal(edited.schedulerBlocks[0].dateKey, "2026-12-30");

  const outbox = await db.getSyncOutbox(200);
  const op = outbox.find((operation) => operation.collection === "commitments" && operation.recordId === created.id);
  assert.ok(op, "commitment upsert should be queued");
  assert.equal(op.payload.primary, false);
  assert.equal(op.payload.objectiveId, undefined);
  assert.equal(op.payload.importance, undefined);
  assert.equal(op.payload.schedulerIntent.targetSessions, undefined);
  assert.equal(op.payload.schedulerBlocks[1].kind, "break");
  assert.equal(op.payload.schedulerIntent.defaultSessionMinutes, 20);

  await deleteDb(name);
});
