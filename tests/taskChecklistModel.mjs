import assert from "node:assert/strict";
import {
  TASK_CHECKLIST_SCHEMA_VERSION,
  addTaskChecklistItem,
  canCompleteTask,
  confirmTaskChecklistWork,
  createTaskChecklistItem,
  markTaskChecklistWorkInterrupted,
  normalizeTaskChecklist,
  recoverInterruptedTaskChecklist,
  startTaskChecklistWork,
  stopTaskChecklistWork,
  summarizeTaskChecklist,
  updateTaskChecklistItem
} from "../src/tools/taskChecklistModel.js";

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
  check("a checklist child has stable identity and independent completion state", () => {
    const item = createTaskChecklistItem({
      id: "child-1",
      title: "Finish question one",
      effortGroupKey: "biology-paper-1-four-mark-explanations"
    }, { now: 100 });
    assert.equal(item.schemaVersion, TASK_CHECKLIST_SCHEMA_VERSION);
    assert.equal(item.id, "child-1");
    assert.equal(item.done, false);
    assert.equal(item.effortGroupKey, "biology-paper-1-four-mark-explanations");
    const completed = updateTaskChecklistItem([item], item.id, { done: true }, { now: 200 });
    assert.equal(completed[0].done, true);
    assert.equal(completed[0].completedAt, 200);
    assert.equal(item.done, false, "updates must not mutate the original record");
  });

  check("parent completion remains blocked until every checklist child is complete", () => {
    const task = {
      id: "parent",
      done: true,
      checklist: [
        { id: "a", title: "First", done: true },
        { id: "b", title: "Second", done: false }
      ]
    };
    assert.equal(canCompleteTask({ ...task, done: false }), false);
    assert.equal(canCompleteTask({ ...task, checklist: task.checklist.map((item) => ({ ...item, done: true })) }), true);
    assert.equal(canCompleteTask({ id: "legacy-task", done: false }), true);
  });

  check("start and stop captures a provisional raw duration without confirming it", () => {
    let checklist = [createTaskChecklistItem({
      id: "child",
      title: "Complete a worksheet section"
    }, { now: 100 })];
    checklist = startTaskChecklistWork(checklist, "child", { now: 1_000, id: "work-1" });
    assert.equal(checklist[0].workIntervals[0].status, "active");
    checklist = stopTaskChecklistWork(checklist, "child", { now: 13_000, intervalId: "work-1" });
    const interval = checklist[0].workIntervals[0];
    assert.equal(interval.status, "pending-confirmation");
    assert.equal(interval.rawElapsedMs, 12_000);
    assert.equal(interval.confirmedDurationMs, null);
    assert.equal(interval.confirmedAt, null);
    assert.equal(summarizeTaskChecklist(checklist).intervalsAwaitingConfirmation, 1);
  });

  check("the learner can confirm the captured duration", () => {
    let checklist = [{ id: "child", title: "Read the source", workIntervals: [] }];
    checklist = startTaskChecklistWork(checklist, "child", { now: 1_000, id: "work-2" });
    checklist = stopTaskChecklistWork(checklist, "child", { now: 61_000, intervalId: "work-2" });
    checklist = confirmTaskChecklistWork(checklist, "child", {
      intervalId: "work-2",
      confirmedDurationMs: 60_000,
      now: 62_000
    });
    const interval = checklist[0].workIntervals[0];
    assert.equal(interval.status, "confirmed");
    assert.equal(interval.rawElapsedMs, 60_000);
    assert.equal(interval.confirmedDurationMs, 60_000);
    assert.equal(interval.confirmedAt, 62_000);
    assert.equal(summarizeTaskChecklist(checklist).confirmedWorkIntervals, 1);
  });

  check("a learner adjustment is stored separately from the raw observation", () => {
    let checklist = [{ id: "child", title: "Solve a problem", workIntervals: [] }];
    checklist = startTaskChecklistWork(checklist, "child", { now: 5_000, id: "work-3" });
    checklist = stopTaskChecklistWork(checklist, "child", { now: 65_000, intervalId: "work-3" });
    checklist = confirmTaskChecklistWork(checklist, "child", {
      intervalId: "work-3",
      confirmedDurationMs: 42_000,
      now: 66_000,
      correctionNote: "A short interruption was included in the raw capture."
    });
    const interval = checklist[0].workIntervals[0];
    assert.equal(interval.status, "adjusted");
    assert.equal(interval.rawElapsedMs, 60_000);
    assert.equal(interval.confirmedDurationMs, 42_000);
    assert.equal(interval.correctionNote, "A short interruption was included in the raw capture.");
    assert.deepEqual(interval.events.map((event) => event.type), [
      "started", "stopped", "adjusted"
    ]);
    assert.equal(interval.events[1].rawElapsedMs, 60_000);
    assert.equal(interval.events[2].confirmedDurationMs, 42_000);
    assert.equal(interval.events[2].note, "A short interruption was included in the raw capture.");
    assert.deepEqual(
      normalizeTaskChecklist(checklist)[0].workIntervals[0].events,
      interval.events,
      "normalising a saved interval must not rewrite its event history"
    );
  });

  check("resuming a child creates a second interval without rewriting the first", () => {
    let checklist = [{ id: "child", title: "Complete a multi-part question", workIntervals: [] }];
    checklist = startTaskChecklistWork(checklist, "child", { now: 1_000, id: "first-interval" });
    checklist = stopTaskChecklistWork(checklist, "child", { now: 11_000, intervalId: "first-interval" });
    checklist = confirmTaskChecklistWork(checklist, "child", {
      intervalId: "first-interval",
      confirmedDurationMs: 9_000,
      now: 12_000
    });
    const firstEvents = checklist[0].workIntervals[0].events;
    checklist = startTaskChecklistWork(checklist, "child", { now: 20_000, id: "second-interval" });
    checklist = stopTaskChecklistWork(checklist, "child", { now: 35_000, intervalId: "second-interval" });
    assert.equal(checklist[0].workIntervals.length, 2);
    assert.deepEqual(checklist[0].workIntervals[0].events, firstEvents);
    assert.equal(checklist[0].workIntervals[0].confirmedDurationMs, 9_000);
    assert.equal(checklist[0].workIntervals[1].rawElapsedMs, 15_000);
    assert.deepEqual(checklist[0].workIntervals[1].events.map((event) => event.type), [
      "started", "stopped"
    ]);
  });

  check("zero-length raw observations can be retained but cannot be confirmed as effort", () => {
    let checklist = [{ id: "child", title: "Very short action", workIntervals: [] }];
    checklist = startTaskChecklistWork(checklist, "child", { now: 5_000, id: "work-zero" });
    checklist = stopTaskChecklistWork(checklist, "child", { now: 5_000, intervalId: "work-zero" });
    assert.equal(checklist[0].workIntervals[0].rawElapsedMs, 0);
    assert.equal(checklist[0].workIntervals[0].status, "pending-confirmation");
    assert.throws(() => confirmTaskChecklistWork(checklist, "child", {
      intervalId: "work-zero",
      confirmedDurationMs: 0,
      now: 5_001
    }), /finite positive duration/);
  });

  check("an interruption remains in history but cannot carry a confirmed duration", () => {
    let checklist = [{ id: "child", title: "Interrupted work", workIntervals: [] }];
    checklist = startTaskChecklistWork(checklist, "child", { now: 1_000, id: "work-4" });
    checklist = stopTaskChecklistWork(checklist, "child", { now: 20_000, intervalId: "work-4" });
    checklist = markTaskChecklistWorkInterrupted(checklist, "child", {
      intervalId: "work-4",
      now: 21_000,
      reason: "Task was interrupted."
    });
    const interval = checklist[0].workIntervals[0];
    assert.equal(interval.status, "interrupted");
    assert.equal(interval.rawElapsedMs, 19_000);
    assert.equal(interval.confirmedDurationMs, null);
    assert.equal(interval.interruptionReason, "Task was interrupted.");
    assert.deepEqual(interval.events.map((event) => event.type), [
      "started", "stopped", "interrupted"
    ]);
    assert.equal(interval.events[2].reason, "Task was interrupted.");
  });

  check("an active interval left over after reload is recovered as interrupted, not estimated", () => {
    let checklist = [{ id: "child", title: "Reloaded work", workIntervals: [] }];
    checklist = startTaskChecklistWork(checklist, "child", { now: 1_000, id: "work-5" });
    const recovered = recoverInterruptedTaskChecklist(checklist, { now: 90_000 });
    const interval = recovered[0].workIntervals[0];
    assert.equal(interval.status, "interrupted");
    assert.equal(interval.stoppedAt, null);
    assert.equal(interval.rawElapsedMs, null);
    assert.equal(interval.confirmedDurationMs, null);
    assert.equal(interval.interruptedAt, 90_000);
    assert.match(interval.interruptionReason, /app-reopened/);
    assert.deepEqual(interval.events.map((event) => event.type), ["started", "interrupted"]);
    assert.equal(checklist[0].workIntervals[0].status, "active");
  });

  check("only one child work interval may be active in the same parent task", () => {
    const checklist = [
      { id: "a", title: "A", workIntervals: [] },
      { id: "b", title: "B", workIntervals: [] }
    ];
    const active = startTaskChecklistWork(checklist, "a", { now: 1_000, id: "active-a" });
    assert.throws(() => startTaskChecklistWork(active, "b", {
      now: 2_000,
      id: "active-b"
    }), /Stop the active checklist work interval/);
  });

  check("completed children and active/pending children cannot be completed inconsistently", () => {
    assert.throws(() => startTaskChecklistWork([
      { id: "done", title: "Finished", done: true, workIntervals: [] }
    ], "done", { now: 1_000, id: "bad-start" }), /completed checklist item/);

    let checklist = [{ id: "active", title: "Still working", workIntervals: [] }];
    checklist = startTaskChecklistWork(checklist, "active", { now: 1_000, id: "active-now" });
    assert.throws(() => updateTaskChecklistItem(checklist, "active", { done: true }, { now: 2_000 }),
      /Stop and confirm/);
    checklist = stopTaskChecklistWork(checklist, "active", { now: 3_000 });
    assert.throws(() => updateTaskChecklistItem(checklist, "active", { done: true }, { now: 4_000 }),
      /Stop and confirm/);
  });

  check("invalid and duplicate child/work IDs and multiple active timers are rejected", () => {
    assert.throws(() => normalizeTaskChecklist([
      { id: "same", title: "A" },
      { id: "same", title: "B" }
    ]), /unique/);
    assert.throws(() => normalizeTaskChecklist([
      { id: "a", title: "A", workIntervals: [{ id: "active-1", startedAt: 1, status: "active" }] },
      { id: "b", title: "B", workIntervals: [{ id: "active-2", startedAt: 2, status: "active" }] }
    ]), /Only one checklist work interval/);
    assert.throws(() => normalizeTaskChecklist([{ id: "missing-title", title: "" }]), /title is required/);
  });

  check("a persisted work-interval status must agree with its final event", () => {
    assert.throws(() => normalizeTaskChecklist([{
      id: "child",
      title: "Inconsistent history",
      workIntervals: [{
        id: "bad-history",
        startedAt: 1_000,
        stoppedAt: null,
        rawElapsedMs: null,
        confirmedDurationMs: null,
        status: "active",
        events: [
          { id: "bad-start", type: "started", occurredAt: 1_000 },
          { id: "bad-stop", type: "stopped", occurredAt: 2_000, rawElapsedMs: 1_000 }
        ]
      }]
    }]), /work event sequence must match/);
  });

  check("work-interval event IDs must be unique", () => {
    assert.throws(() => normalizeTaskChecklist([{
      id: "child",
      title: "Duplicate events",
      workIntervals: [{
        id: "duplicate-history",
        startedAt: 1_000,
        stoppedAt: null,
        rawElapsedMs: null,
        confirmedDurationMs: null,
        status: "interrupted",
        interruptedAt: 2_000,
        interruptionReason: "duplicate-event-test",
        events: [
          { id: "same-event", type: "started", occurredAt: 1_000 },
          { id: "same-event", type: "interrupted", occurredAt: 2_000, reason: "duplicate-event-test" }
        ]
      }]
    }]), /event IDs must be unique/);
  });

  console.log("\nTask checklist model: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
