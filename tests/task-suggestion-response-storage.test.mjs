import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const events = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "task-suggestion-response-storage-tests",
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
  dispatchEvent(event) { events.push(event); }
};

const db = await import("../src/db.js");

function task(overrides = {}) {
  return {
    id: "todo-task-response-1",
    title: "Revise Biology notes",
    subject: "biology",
    subjectId: "biology-id",
    done: false,
    createdAt: 100,
    ...overrides
  };
}

function response(overrides = {}) {
  return {
    id: "scheduler-response-1",
    type: "opened",
    at: 200,
    localDate: "2026-12-16",
    planId: "scheduler-plan-1",
    policyVersion: 1,
    suggestedDurationMs: 20 * 60_000,
    deferredUntil: null,
    completedChildIds: [],
    ...overrides
  };
}

test.before(async () => {
  await db.initDB("neuronet-task-suggestion-response-storage-tests");
  await db.clearTasks();
});

test.beforeEach(async () => {
  await db.clearTasks();
});

test.after(() => {
  db.closeDB();
});

test("Task suggestion responses persist with the canonical Task and queue a sync upsert", async () => {
  const original = await db.addTask(task());
  const saved = await db.addTask({
    ...original,
    schedulerSuggestionEvents: [response()]
  });

  assert.equal(saved.schedulerSuggestionEvents.length, 1);
  assert.equal((await db.getAllTasks())[0].schedulerSuggestionEvents[0].type, "opened");

  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) =>
    row.collection === "tasks" &&
    row.recordId === original.id &&
    row.type === "upsert" &&
    row.payload?.schedulerSuggestionEvents?.length === 1
  ));
  assert.ok(events.some((event) =>
    event.detail?.type === "upsert-task" &&
    event.detail?.ids?.includes(original.id)
  ));
});

test("Task suggestion response events are append-only across ordinary updates", async () => {
  const original = await db.addTask(task());
  const opened = response();
  const first = await db.addTask({
    ...original,
    schedulerSuggestionEvents: [opened]
  });
  const deferred = response({
    id: "scheduler-response-2",
    type: "deferred",
    at: 300,
    deferredUntil: "2026-12-17"
  });
  const second = await db.addTask({
    ...first,
    title: "Revised Biology notes",
    schedulerSuggestionEvents: [opened, deferred]
  });
  assert.deepEqual(
    (await db.getAllTasks())[0].schedulerSuggestionEvents,
    [opened, deferred]
  );

  await assert.rejects(
    db.addTask({ ...original, title: "Stale task update" }),
    /cannot replace or erase Scheduler suggestion-response history/
  );
  await assert.rejects(
    db.addTask({
      ...second,
      schedulerSuggestionEvents: [{
        ...opened,
        type: "dismissed"
      }, deferred]
    }),
    /cannot replace or erase Scheduler suggestion-response history/
  );
  await assert.rejects(
    db.addTask({
      ...second,
      schedulerSuggestionEvents: [opened]
    }),
    /cannot replace or erase Scheduler suggestion-response history/
  );
  assert.deepEqual((await db.getAllTasks())[0].schedulerSuggestionEvents, [opened, deferred]);
});

test("bulk Task updates cannot erase or rewrite suggestion response events", async () => {
  const original = await db.addTask(task());
  const opened = response();
  const saved = await db.addTask({
    ...original,
    schedulerSuggestionEvents: [opened]
  });
  await assert.rejects(
    db.addTasks([{ ...original, title: "Stale bulk snapshot" }]),
    /cannot replace or erase Scheduler suggestion-response history/
  );
  assert.deepEqual((await db.getAllTasks())[0].schedulerSuggestionEvents, saved.schedulerSuggestionEvents);
});

test("malformed Task suggestion response events are rejected before storage", async () => {
  await assert.rejects(
    db.addTask({
      ...task(),
      schedulerSuggestionEvents: [response({ type: "invented-response" })]
    }),
    /event type is invalid/
  );
  await assert.rejects(
    db.addTask({
      ...task(),
      schedulerSuggestionEvents: [
        response({ type: "deferred", deferredUntil: "2026-12-16" })
      ]
    }),
    /later valid date/
  );
});
