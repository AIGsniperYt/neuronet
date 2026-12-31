import {
  SCHEDULER_MIN_BLOCK_MINUTES,
  SCHEDULER_TIMELINE_EMPTY_SLOT_PX,
  buildAdaptiveTimeline,
  buildSchedulerAnchors,
  buildSchedulerRail,
  buildSchedulerTimeEntry,
  clampBlockStart,
  createSchedulerBlock,
  defaultBlockDurationForTask,
  nextAvailableSlot,
  getFocusBlocks,
  isBreakBlock,
  isFocusBlock,
  layoutTimelineItems,
  markOverlaps,
  minutesFromTime,
  moveSchedulerBlock,
  normalizeSchedulerBlock,
  normalizeSchedulerBlocks,
  normalizeSchedulerIntent,
  normalizeTaskSchedulerFields,
  removeSchedulerTimeEntriesForBlocks,
  removeSchedulerTimeEntry,
  resizeSchedulerBlock,
  separateFixedAndFlexible,
  sessionProgress,
  taskTodayBlocks,
  upcomingFocusSessions,
  upsertSchedulerLogEntry,
  removeSchedulerLogEntry,
  schedulerLogEntries,
  suggestFocusSlots,
  buildStretchPlan,
  recommendPomodoroRatio,
  nextPomodoroPrompt,
  findFreeGaps,
  getTimeBand,
  inferHabitTimeBands,
  applyLearnedRatioOverride,
  summarizeRecentFocusByObjective,
  sessionLengthCompletionPattern,
  primaryObjectiveImbalance,
  upsertSchedulerTimeEntry
} from "../src/tools/schedulerModel.js";
import { normalizeTimeEntry } from "../src/tools/tasksModel.js";
import {
  createObjective,
  groupItemsByObjective,
  normalizeObjectives,
  removeObjective,
  resolveObjectiveId,
  updateObjective
} from "../src/tools/objectivesModel.js";

export function run() {
  let passed = 0;
  let failed = 0;
  const failures = [];

  function test(name, fn) {
    try { fn(); passed++; }
    catch (e) { failed++; failures.push({ name, error: e.message }); console.log("  FAIL " + name + ": " + e.message); }
  }
  function assert(cond, msg) { if (!cond) throw new Error(msg || "Assertion failed"); }
  function assertEq(actual, expected, msg) {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a !== b) throw new Error((msg || "assertEq") + "\n  expected: " + b + "\n  actual:   " + a);
  }

  console.log("--- Scheduler model ---");

  test("normalizeTaskSchedulerFields defaults missing/invalid safely", () => {
    assertEq(normalizeTaskSchedulerFields({}), { plannedDate: "", schedulerBlocks: [], schedulerIntent: null });
    assertEq(normalizeTaskSchedulerFields({ plannedDate: "2026-99-99", schedulerBlocks: "x" }), { plannedDate: "", schedulerBlocks: [], schedulerIntent: null });
    assertEq(normalizeTaskSchedulerFields({ plannedDate: "2026-12-30" }).plannedDate, "2026-12-30");
  });

  test("normalizeSchedulerBlock rejects invalid and clamps duration to day end", () => {
    // 23:50 + 30 clamps to 10 min, which is below minimum => null
    assertEq(normalizeSchedulerBlock({ id: "b1", dateKey: "2026-12-30", startTime: "23:50", durationMinutes: 30 }), null);
    assertEq(normalizeSchedulerBlock({ id: "b1", dateKey: "2026-12-30", startTime: "99:00", durationMinutes: 30 }), null);
    assertEq(normalizeSchedulerBlock({ id: "b1", dateKey: "bad", startTime: "09:00", durationMinutes: 30 }), null);
    assertEq(normalizeSchedulerBlock({ id: "b1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 0 }), null);
    const ok = normalizeSchedulerBlock({ id: "b1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30, done: true, completedAt: 123 });
    assertEq(ok, { id: "b1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30, done: true, completedAt: 123, kind: "focus" });
  });

  test("normalizeSchedulerBlocks dedupes ids and ignores malformed entries", () => {
    const blocks = normalizeSchedulerBlocks([
      { id: "a", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30 },
      { id: "a", dateKey: "2026-12-30", startTime: "10:00", durationMinutes: 30 },
      { id: "b", dateKey: "2026-12-30", startTime: "bad", durationMinutes: 30 },
      null
    ]);
    assertEq(blocks.map((b) => b.id), ["a"]);
  });

  test("defaultBlockDurationForTask uses positive estimate else 30", () => {
    assertEq(defaultBlockDurationForTask({ estimateMinutes: 45 }), 45);
    assertEq(defaultBlockDurationForTask({ estimateMinutes: 0 }), 30);
    assertEq(defaultBlockDurationForTask({}), 30);
    assertEq(defaultBlockDurationForTask({ estimateMinutes: -5 }), 30);
  });

  test("create/move/resize snap to 30 minutes and clamp to day", () => {
    const task = { id: "t1", estimateMinutes: 45 };
    const block = createSchedulerBlock({ task, dateKey: "2026-12-30", startMinutes: 610, createId: () => "b1" }); // 10:10
    assertEq(block.startTime, "10:00");
    assertEq(block.durationMinutes, 45);
    assertEq(block.dateKey, "2026-12-30");

    const moved = moveSchedulerBlock(block, 23 * 60 + 50); // near end, snaps to 24:00 then clamps to fit 45m
    assertEq(moved.startTime, "23:15");
    const movedLate = moveSchedulerBlock({ ...block, durationMinutes: 60 }, 23 * 60 + 40);
    assertEq(movedLate.startTime, "23:00");

    const resized = resizeSchedulerBlock(block, 90);
    assertEq(resized.durationMinutes, 90);
    const resizedSmall = resizeSchedulerBlock(block, 10);
    assertEq(resizedSmall.durationMinutes, SCHEDULER_MIN_BLOCK_MINUTES);
    // Durations stay exact whole minutes for +/-30 controls and 45m estimates.
    assertEq(resizeSchedulerBlock(block, 45).durationMinutes, 45);
    assertEq(resizeSchedulerBlock({ ...block, durationMinutes: 15 }, 45).durationMinutes, 45);
    assertEq(resizeSchedulerBlock({ ...block, durationMinutes: 75 }, 45).durationMinutes, 45);
  });

  test("buildSchedulerRail: all open tasks visible, staged separated, placed excluded, completed hidden", () => {
    const tasks = [
      { id: "a", title: "A", done: false, dueDate: "2026-12-31", plannedDate: "2026-12-30", schedulerBlocks: [] },
      { id: "b", title: "B", done: false, dueDate: "", plannedDate: "", schedulerBlocks: [] },
      { id: "c", title: "C", done: false, dueDate: "2026-12-29", plannedDate: "2026-12-30", schedulerBlocks: [{ id: "x", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30 }] },
      { id: "d", title: "D", done: true, dueDate: "2026-12-30", plannedDate: "2026-12-30", schedulerBlocks: [] },
      { id: "e", title: "E", done: false, dueDate: "2026-12-30", plannedDate: "2026-12-29", schedulerBlocks: [] } // stale planned date ignored
    ];
    const rail = buildSchedulerRail(tasks, "2026-12-30");
    assertEq(rail.todayUnassigned.map((t) => t.id), ["a"]);
    assertEq(rail.allTasks.map((t) => t.id), ["e", "b"]); // e is open, stale plannedDate not today, unplaced; b no due date
    assert(!rail.allTasks.find((t) => t.id === "c"), "placed task excluded");
    assert(!rail.allTasks.find((t) => t.id === "d"), "completed hidden");
  });

  test("taskTodayBlocks ignores other dates", () => {
    const task = { schedulerBlocks: [
      { id: "1", dateKey: "2026-12-29", startTime: "09:00", durationMinutes: 30 },
      { id: "2", dateKey: "2026-12-30", startTime: "10:00", durationMinutes: 30 }
    ] };
    assertEq(taskTodayBlocks(task, "2026-12-30").map((b) => b.id), ["2"]);
  });

  test("buildSchedulerAnchors includes fixed-time task slots and due commitments with time", () => {
    const anchors = buildSchedulerAnchors({
      todayKey: "2026-12-30",
      tasks: [
        { id: "t1", title: "Lecture", fixedStartDate: "2026-12-30", fixedStartTime: "09:00", fixedEndDate: "2026-12-30", fixedEndTime: "10:00" },
        { id: "t2", title: "No time", fixedStartDate: "2026-12-30", fixedStartTime: "", fixedEndDate: "2026-12-30", fixedEndTime: "" },
        { id: "t3", title: "Other day", fixedStartDate: "2026-12-31", fixedStartTime: "09:00", fixedEndDate: "2026-12-31", fixedEndTime: "10:00" }
      ],
      commitments: [
        { id: "c1", title: "Practice", recurrence: { frequency: "daily", startDate: "", endDate: "", startTime: "18:00", endTime: "18:30", weekdays: [] }, completions: {} },
        { id: "c2", title: "No time", recurrence: { frequency: "daily", startDate: "", endDate: "", startTime: "", endTime: "", weekdays: [] }, completions: {} }
      ]
    });
    assertEq(anchors.map((a) => a.id), ["task:t1", "commitment:c1:2026-12-30"]);
    assertEq(anchors[0].startMinutes, 540);
    assertEq(anchors[0].endMinutes, 600);
    assertEq(anchors[1].startMinutes, 1080);
  });

  test("markOverlaps flags overlaps without mutation", () => {
    const items = [
      { id: "a", startMinutes: 540, endMinutes: 600 },
      { id: "b", startMinutes: 570, endMinutes: 630 },
      { id: "c", startMinutes: 630, endMinutes: 660 }
    ];
    const marked = markOverlaps(items);
    assertEq(marked.map((i) => i.overlaps), [true, true, false]);
    assertEq(items.map((i) => i.overlaps), [undefined, undefined, undefined]);
  });

  test("layoutTimelineItems gives deterministic lanes for overlaps", () => {
    const laid = layoutTimelineItems([
      { id: "b", startMinutes: 600, endMinutes: 660 },
      { id: "a", startMinutes: 600, endMinutes: 630 },
      { id: "c", startMinutes: 630, endMinutes: 700 }
    ]);
    assert(laid.every((item) => Number.isInteger(item.lane) && item.lane >= 0), "lanes assigned");
    assert(laid.every((item) => item.laneCount >= 2), "overlapping cluster has laneCount");
    // no same-lane overlap
    for (let i = 0; i < laid.length; i += 1) {
      for (let j = i + 1; j < laid.length; j += 1) {
        if (laid[i].lane !== laid[j].lane) continue;
        const overlap = laid[i].startMinutes < laid[j].endMinutes && laid[j].startMinutes < laid[i].endMinutes;
        assert(!overlap, "same lane items must not overlap");
      }
    }
  });

  test("buildAdaptiveTimeline keeps empty slots compact and sizes blocks to content", () => {
    const empty = buildAdaptiveTimeline([]);
    assertEq(empty.totalHeight, 48 * SCHEDULER_TIMELINE_EMPTY_SLOT_PX);
    assert(empty.heights.every((h) => h === SCHEDULER_TIMELINE_EMPTY_SLOT_PX), "empty day uses compact rows");
    assertEq(empty.pxToSlotMinutes(empty.minuteToPx(540)), 540);

    const withBlock = buildAdaptiveTimeline([
      { itemType: "block", id: "b1", startMinutes: 540, endMinutes: 600 } // 60m at 09:00
    ]);
    assertEq(withBlock.occupied[17], false);
    assertEq(withBlock.occupied[18], true);
    assertEq(withBlock.occupied[19], true);
    assertEq(withBlock.occupied[20], false);
    const blockHeight = withBlock.minuteToPx(600) - withBlock.minuteToPx(540);
    assert(blockHeight >= 57 && blockHeight <= 59, "60m block gets readable height, not 2.5px/min: " + blockHeight);
    assert(withBlock.totalHeight < 48 * 22 + 16, "only touched rows expand");
    assertEq(withBlock.pxToSlotMinutes(withBlock.minuteToPx(570)), 570);

    const longBlock = buildAdaptiveTimeline([
      { itemType: "block", id: "long", startMinutes: 540, endMinutes: 780 } // 4h
    ]);
    const longHeight = longBlock.minuteToPx(780) - longBlock.minuteToPx(540);
    assert(longHeight < 200, "long block stays compact instead of stretching proportionally: " + longHeight);
    assert(longHeight > 57, "long block still readable");

    const shortBlock = buildAdaptiveTimeline([
      { itemType: "block", id: "short", startMinutes: 540, endMinutes: 555 } // 15m
    ]);
    const shortHeight = shortBlock.minuteToPx(555) - shortBlock.minuteToPx(540);
    assert(shortHeight >= 29 && shortHeight <= 31, "15m block takes only its own row share: " + shortHeight);

    const withAnchor = buildAdaptiveTimeline([
      { itemType: "anchor", id: "a1", startMinutes: 1080, endMinutes: 1110 }
    ]);
    const anchorHeight = withAnchor.minuteToPx(1110) - withAnchor.minuteToPx(1080);
    assert(anchorHeight < blockHeight, "anchors need less height than focus blocks");
    assert(anchorHeight >= 35 && anchorHeight <= 37, "anchor remains readable: " + anchorHeight);
  });

  test("scheduler time entry is deterministic and deduped per block", () => {
    const block = { id: "blk1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30, done: true, completedAt: 1 };
    const entry = buildSchedulerTimeEntry(block);
    assertEq(entry.id, "scheduler-blk1");
    assertEq(entry.source, "scheduler");
    assertEq(entry.schedulerBlockId, "blk1");
    assertEq(entry.minutes, 30);
    assertEq(entry.dateKey, "2026-12-30");
    assert(Number.isFinite(entry.startedAt), "startedAt set");
    assert(Number.isFinite(entry.endedAt), "endedAt set");
    assertEq(entry.endedAt - entry.startedAt, 30 * 60 * 1000);

    const once = upsertSchedulerTimeEntry([], block);
    assertEq(once.changed, true);
    const twice = upsertSchedulerTimeEntry(once.entries, block);
    assertEq(twice.changed, false);
    assertEq(twice.entries.length, 1);
  });

  test("scheduler time entry resolves a block ending at 24:00 locally", () => {
    const entry = buildSchedulerTimeEntry({ id: "late", dateKey: "2026-12-30", startTime: "23:30", durationMinutes: 30 });
    assert(Number.isFinite(entry.startedAt), "startedAt set");
    assert(Number.isFinite(entry.endedAt), "endedAt set for midnight boundary");
    assertEq(entry.endedAt - entry.startedAt, 30 * 60 * 1000);
    const endDate = new Date(entry.endedAt);
    assertEq([endDate.getFullYear(), endDate.getMonth() + 1, endDate.getDate(), endDate.getHours(), endDate.getMinutes()], [2026, 12, 31, 0, 0]);
  });

  test("upsertSchedulerTimeEntry does not treat an unrelated timer entry id as existing scheduler entry", () => {
    const block = { id: "blk1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30 };
    const timer = { id: "scheduler-blk1", minutes: 20, startedAt: 1, endedAt: 2, dateKey: "2026-12-30", source: "timer" };
    const result = upsertSchedulerTimeEntry([timer], block);
    assertEq(result.changed, true);
    assertEq(result.entries.length, 2);
    assertEq(result.entries[0].source, "timer");
    assertEq(result.entries[1].source, "scheduler");
  });

  test("removeSchedulerTimeEntry removes only matching scheduler entry", () => {
    const block = { id: "blk1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30 };
    const { entries } = upsertSchedulerTimeEntry([
      { id: "t1", minutes: 25, startedAt: 1, endedAt: 2, dateKey: "2026-12-30", source: "timer" },
      { id: "scheduler-other", minutes: 15, startedAt: 1, endedAt: 2, dateKey: "2026-12-30", source: "scheduler", schedulerBlockId: "other" }
    ], block);
    assertEq(entries.length, 3);
    const removed = removeSchedulerTimeEntry(entries, "blk1");
    assertEq(removed.changed, true);
    assertEq(removed.entries.length, 2);
    assert(removed.entries.some((e) => e.id === "t1"), "timer entry preserved");
    assert(removed.entries.some((e) => e.schedulerBlockId === "other"), "other scheduler entry preserved");
  });

  test("removeSchedulerTimeEntriesForBlocks removes only listed scheduler entries", () => {
    const entries = [
      { id: "t1", minutes: 25, startedAt: 1, endedAt: 2, dateKey: "2026-12-30", source: "timer" },
      { id: "scheduler-a", minutes: 15, startedAt: 1, endedAt: 2, dateKey: "2026-12-30", source: "scheduler", schedulerBlockId: "a" },
      { id: "scheduler-b", minutes: 15, startedAt: 1, endedAt: 2, dateKey: "2026-12-30", source: "scheduler", schedulerBlockId: "b" }
    ];
    const removed = removeSchedulerTimeEntriesForBlocks(entries, ["a", "b"]);
    assertEq(removed.entries.length, 1);
    assertEq(removed.entries[0].id, "t1");
  });

  test("normalizeTimeEntry accepts scheduler source and preserves schedulerBlockId", () => {
    const e = normalizeTimeEntry({ id: "scheduler-blk1", minutes: 30, dateKey: "2026-12-30", source: "scheduler", schedulerBlockId: "blk1", startedAt: 1, endedAt: 2 });
    assertEq(e.source, "scheduler");
    assertEq(e.schedulerBlockId, "blk1");
    const timer = normalizeTimeEntry({ id: "x", minutes: 10, dateKey: "2026-12-30", source: "weird" });
    assertEq(timer.source, "timer");
    assertEq(timer.schedulerBlockId, undefined);
  });

  test("break blocks can be created/moved/resized at 5-14 minutes (kind-aware min)", () => {
    const created = createSchedulerBlock({ dateKey: "2026-12-30", startMinutes: 540, durationMinutes: 5, kind: "break", createId: () => "brk1" });
    assertEq(created.durationMinutes, 5);
    assertEq(created.kind, "break");
    const resized = resizeSchedulerBlock(created, 10);
    assertEq(resized.durationMinutes, 10);
    const resizedTooSmall = resizeSchedulerBlock(created, 2);
    assertEq(resizedTooSmall.durationMinutes, 5);
    const moved = moveSchedulerBlock({ ...created, startTime: "23:40", durationMinutes: 10 }, 23 * 60 + 58);
    assertEq(moved.startTime, "23:50"); // snapped to 00:00 then clamped to fit 10 min
    assertEq(moved.durationMinutes, 10);
    const nearMidnight = createSchedulerBlock({ dateKey: "2026-12-30", startMinutes: 23 * 60 + 58, durationMinutes: 10, kind: "break", createId: () => "brk2" });
    assertEq(nearMidnight.startTime, "23:50");
    assertEq(nearMidnight.durationMinutes, 10);
  });

  test("block kind defaults to focus and break is classified", () => {
    const focus = normalizeSchedulerBlock({ id: "b1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30 });
    assertEq(focus.kind, "focus");
    assertEq(isFocusBlock(focus), true);
    assertEq(isBreakBlock(focus), false);
    const brk = normalizeSchedulerBlock({ id: "b2", dateKey: "2026-12-30", startTime: "09:30", durationMinutes: 10, kind: "break" });
    assertEq(brk.kind, "break");
    assertEq(isBreakBlock(brk), true);
  });

  test("break blocks never produce scheduler time entries", () => {
    const brk = { id: "brk1", dateKey: "2026-12-30", startTime: "09:30", durationMinutes: 10, kind: "break", done: true };
    assertEq(buildSchedulerTimeEntry(brk), null);
    const upsert = upsertSchedulerTimeEntry([{ id: "t1", minutes: 25, startedAt: 1, endedAt: 2, dateKey: "2026-12-30", source: "timer" }], brk);
    assertEq(upsert.changed, false);
    assertEq(upsert.entries.length, 1);
  });

  test("normalizeSchedulerIntent is tolerant and bounded", () => {
    assertEq(normalizeSchedulerIntent(null), null);
    assertEq(normalizeSchedulerIntent({}), null);
    const intent = normalizeSchedulerIntent({ targetSessions: 99, defaultSessionMinutes: 30, breakMinutes: 5, autoBreaks: true, learnedRatio: { focusMinutes: 25, breakMinutes: 5, samples: 4, updatedAt: 100 } });
    assertEq(intent.targetSessions, 48);
    assertEq(intent.defaultSessionMinutes, 30);
    assertEq(intent.breakMinutes, 5);
    assertEq(intent.autoBreaks, true);
    assertEq(intent.learnedRatio.samples, 4);
    const bad = normalizeSchedulerIntent({ targetSessions: 0, defaultSessionMinutes: 0, breakMinutes: -1, autoBreaks: false, learnedRatio: { samples: 0 } });
    assertEq(bad.targetSessions, 1);
    assertEq(bad.defaultSessionMinutes, 30);
    assertEq(bad.breakMinutes, 5);
    assertEq(bad.learnedRatio, null);
  });

  test("normalizeTaskSchedulerFields preserves intent and block kind", () => {
    const out = normalizeTaskSchedulerFields({
      plannedDate: "2026-12-30",
      schedulerIntent: { targetSessions: 3, defaultSessionMinutes: 45, breakMinutes: 10, autoBreaks: true },
      schedulerBlocks: [
        { id: "f1", dateKey: "2026-12-31", startTime: "10:00", durationMinutes: 45, kind: "focus" },
        { id: "b1", dateKey: "2026-12-31", startTime: "10:45", durationMinutes: 10, kind: "break" }
      ]
    });
    assertEq(out.schedulerIntent.targetSessions, 3);
    assertEq(out.schedulerBlocks[0].kind, "focus");
    assertEq(out.schedulerBlocks[1].kind, "break");
    assertEq(out.schedulerBlocks[1].dateKey, "2026-12-31");
  });

  test("sessionProgress counts focus blocks only and respects target", () => {
    const item = {
      schedulerIntent: { targetSessions: 3, defaultSessionMinutes: 30, breakMinutes: 5, autoBreaks: false },
      schedulerBlocks: [
        { id: "f1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30, kind: "focus", done: true, completedAt: 1 },
        { id: "b1", dateKey: "2026-12-30", startTime: "09:30", durationMinutes: 5, kind: "break", done: true, completedAt: 1 },
        { id: "f2", dateKey: "2026-12-31", startTime: "09:00", durationMinutes: 30, kind: "focus", done: false }
      ]
    };
    assertEq(sessionProgress(item), { targetSessions: 3, plannedSessions: 2, doneBlockSessions: 1, loggedSessions: 0, doneSessions: 1, remainingSessions: 1, hasTarget: true, complete: false });
    assertEq(getFocusBlocks(item, { dateKey: "2026-12-30" }).length, 1);
  });

  test("upcomingFocusSessions spans multiple dates and excludes breaks", () => {
    const items = [
      { id: "t1", title: "Task 1", schedulerBlocks: [
        { id: "b1", dateKey: "2026-12-29", startTime: "09:00", durationMinutes: 30, kind: "focus" },
        { id: "b2", dateKey: "2026-12-30", startTime: "11:00", durationMinutes: 30, kind: "focus" },
        { id: "brk", dateKey: "2026-12-30", startTime: "11:30", durationMinutes: 5, kind: "break" }
      ] },
      { id: "c1", title: "Commitment 1", recurrence: { frequency: "daily" }, schedulerBlocks: [
        { id: "cblk", dateKey: "2026-12-30", startTime: "08:00", durationMinutes: 30, kind: "focus" }
      ] }
    ];
    const upcoming = upcomingFocusSessions(items, { fromDateKey: "2026-12-30", limit: 10 });
    assertEq(upcoming.map((x) => x.block.id), ["cblk", "b2"]);
  });

  test("logged session progress counts log entries without double-counting done focus blocks", () => {
    const base = {
      schedulerIntent: { targetSessions: 4 },
      schedulerBlocks: [
        { id: "f1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30, kind: "focus", done: true, completedAt: 1 }
      ],
      timeEntries: [
        { id: "scheduler-f1", source: "scheduler", schedulerBlockId: "f1", minutes: 30, dateKey: "2026-12-30" }
      ]
    };
    const p1 = sessionProgress(base, { dateKey: "2026-12-30" });
    assertEq(p1.doneBlockSessions, 1);
    assertEq(p1.loggedSessions, 0);
    assertEq(p1.doneSessions, 1);

    const logged = upsertSchedulerLogEntry(base.timeEntries, { ownerId: "t1", dateKey: "2026-12-30", minutes: 30, logId: "log1" });
    assert(logged.changed === true);
    const logged2 = upsertSchedulerLogEntry(logged.entries, { ownerId: "t1", dateKey: "2026-12-30", minutes: 30, logId: "log1" });
    assert(logged2.changed === false); // dedupe

    const item2 = { ...base, timeEntries: logged.entries };
    const p2 = sessionProgress(item2, { dateKey: "2026-12-30" });
    assertEq(p2.doneBlockSessions, 1);
    assertEq(p2.loggedSessions, 1);
    assertEq(p2.doneSessions, 2);
    assertEq(p2.remainingSessions, 2);

    const removed = removeSchedulerLogEntry(item2.timeEntries, "log1");
    assert(removed.changed === true);
    const p3 = sessionProgress({ ...item2, timeEntries: removed.entries }, { dateKey: "2026-12-30" });
    assertEq(p3.loggedSessions, 0);
    assertEq(p3.doneSessions, 1);
  });

  test("scheduler log helpers are date-scoped and ignore non-log scheduler entries", () => {
    const entries = [
      { id: "scheduler-f1", source: "scheduler", schedulerBlockId: "f1", minutes: 30, dateKey: "2026-12-30" },
      { id: "scheduler-log:log:1", source: "scheduler", schedulerBlockId: "log:1", minutes: 25, dateKey: "2026-12-30" },
      { id: "scheduler-log:log:2", source: "scheduler", schedulerBlockId: "log:2", minutes: 25, dateKey: "2026-12-31" },
      { id: "timer-1", source: "timer", minutes: 10, dateKey: "2026-12-30" }
    ];
    const today = schedulerLogEntries(entries, { dateKey: "2026-12-30" });
    assertEq(today.map((e) => e.schedulerBlockId), ["log:1"]);
  });

  test("commitment blocks can be normalized and counted like task blocks", () => {
    const commitment = {
      schedulerIntent: { targetSessions: 2 },
      schedulerBlocks: [
        { id: "c1", dateKey: "2026-12-30", startTime: "07:00", durationMinutes: 30, kind: "focus", done: false },
        { id: "c2", dateKey: "2026-12-31", startTime: "07:00", durationMinutes: 30, kind: "focus", done: true }
      ]
    };
    assertEq(getFocusBlocks(commitment).length, 2);
    assertEq(getFocusBlocks(commitment, { dateKey: "2026-12-30" }).length, 1);
    const prog = sessionProgress(commitment, { dateKey: "2026-12-31" });
    assertEq(prog.doneSessions, 1);
    assertEq(prog.targetSessions, 2);
  });

  test("suggestFocusSlots finds gaps and respects anchors/blocks/breaks", () => {
    const result = suggestFocusSlots({
      dateKey: "2026-12-30",
      nowMinutes: 8 * 60,
      windowStartMinutes: 8 * 60,
      windowEndMinutes: 12 * 60,
      sessionMinutes: 30,
      breakMinutes: 5,
      count: 3,
      blocks: [{ dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30, kind: "focus" }],
      anchors: [{ startMinutes: 10 * 60, endMinutes: 10 * 60 + 30 }]
    });
    assertEq(result.slots.length, 3);
    assertEq(result.remaining, 0);
    assertEq(result.slots[0].startTime, "08:00");
    // 08:30 + 5min break snaps to grid, 09:00 conflicts with existing block, so next free is 09:30
    assertEq(result.slots[1].startTime, "09:30");
    assertEq(result.slots[2].startTime, "10:30");
    const occ = [...result.slots.map(s=>({start:s.startMinutes,end:s.endMinutes})), {start:9*60,end:9*60+30}, {start:10*60,end:10*60+30}];
    for (let i=0;i<occ.length;i++) for (let j=i+1;j<occ.length;j++) assert(!(occ[i].start < occ[j].end && occ[j].start < occ[i].end));
  });

  test("suggestFocusSlots reports remaining when no space", () => {
    const result = suggestFocusSlots({
      dateKey: "2026-12-30",
      nowMinutes: 8 * 60,
      windowStartMinutes: 8 * 60,
      windowEndMinutes: 9 * 60,
      sessionMinutes: 30,
      breakMinutes: 0,
      count: 3,
      blocks: [],
      anchors: []
    });
    assertEq(result.slots.length, 2);
    assertEq(result.remaining, 1);
  });

  test("buildStretchPlan creates additional focus blocks and breaks in free gap", () => {
    const plan = buildStretchPlan({
      block: { id: "b1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30, kind: "focus", done: false },
      blocks: [{ id: "b1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30, kind: "focus", done: false }],
      anchors: [],
      dateKey: "2026-12-30",
      totalMinutes: 90,
      sessionMinutes: 30,
      breakMinutes: 5
    });
    assertEq(plan.remainingMinutes, 0);
    assertEq(plan.conflict, false);
    assertEq(plan.blocksToAdd.length, 2);
    assertEq(plan.breaksToAdd.length, 2);
    assertEq(plan.blocksToAdd[0].startTime, "09:35");
  });

  test("recommendPomodoroRatio and nextPomodoroPrompt state transitions", () => {
    assertEq(recommendPomodoroRatio({ effortLevel: "low" }).label, "25/5");
    assertEq(recommendPomodoroRatio({ effortLevel: "high" }).label, "40/10");
    assertEq(recommendPomodoroRatio({ effortLevel: "medium" }).label, "30/5");
    const first = nextPomodoroPrompt({ intent: null, effortLevel: "high" });
    assertEq(first.mode, "confirm");
    assertEq(first.suggested.label, "40/10");
    const learned = nextPomodoroPrompt({ intent: { learnedRatio: { focusMinutes: 30, breakMinutes: 5, samples: 1, autoApply: false } }, effortLevel: "high" });
    assertEq(learned.mode, "reuse");
    assertEq(learned.suggested.label, "30/5");
    const auto = nextPomodoroPrompt({ intent: { learnedRatio: { focusMinutes: 30, breakMinutes: 5, samples: 2, autoApply: true } }, effortLevel: "high" });
    assertEq(auto.mode, "auto");
    assertEq(auto.suggested.label, "30/5");
    // decline keeps asking (learned but autoApply false)
    const declined = nextPomodoroPrompt({ intent: { learnedRatio: { focusMinutes: 25, breakMinutes: 5, samples: 1, autoApply: false } }, effortLevel: "high" });
    assertEq(declined.mode, "reuse");
  });

  test("summarizeRecentFocusByObjective includes tasks and commitments for focus blocks in range", () => {
    const rows = summarizeRecentFocusByObjective({
      objectives: [{id:"o1", name:"Primary", tier:"primary"}],
      tasks: [{ objectiveId:"o1", schedulerBlocks:[{id:"t1", dateKey:"2026-12-29", startTime:"09:00", durationMinutes:30, kind:"focus", done:true},{id:"t2", dateKey:"2026-12-30", startTime:"09:00", durationMinutes:60, kind:"focus", done:false}]}],
      commitments: [{ objectiveId:"o1", schedulerBlocks:[{id:"c1", dateKey:"2026-12-30", startTime:"10:00", durationMinutes:30, kind:"focus", done:false}]}],
      fromDateKey:"2026-12-29", toDateKey:"2026-12-30"
    });
    const p = rows.find(r=>r.objectiveId==="o1");
    assertEq(p.plannedSessions, 3);
    assertEq(p.doneSessions, 1);
    assertEq(p.plannedMinutes, 120);
  });

  test("sessionLengthCompletionPattern detects materially better shorter sessions", () => {
    const tasks = [{ schedulerBlocks:[
      {id:"a",dateKey:"2026-12-30",startTime:"09:00",durationMinutes:30,kind:"focus",done:true},
      {id:"b",dateKey:"2026-12-30",startTime:"10:00",durationMinutes:30,kind:"focus",done:true},
      {id:"c",dateKey:"2026-12-30",startTime:"11:00",durationMinutes:30,kind:"focus",done:false},
      {id:"d",dateKey:"2026-12-30",startTime:"12:00",durationMinutes:60,kind:"focus",done:false},
      {id:"e",dateKey:"2026-12-30",startTime:"13:00",durationMinutes:60,kind:"focus",done:false},
      {id:"f",dateKey:"2026-12-30",startTime:"14:00",durationMinutes:60,kind:"focus",done:true},
    ]}];
    const out = sessionLengthCompletionPattern({ tasks, minSamplesPerBucket: 3, toDateKey: "2026-12-30" });
    assertEq(out.confident, true);
    assertEq(out.betterMinutes, 30);
    assertEq(out.worseMinutes, 60);
  });

  test("sessionLengthCompletionPattern ignores future planned blocks", () => {
    const tasks = [{ schedulerBlocks:[
      {id:"a",dateKey:"2026-12-29",startTime:"09:00",durationMinutes:30,kind:"focus",done:true},
      {id:"b",dateKey:"2026-12-29",startTime:"10:00",durationMinutes:30,kind:"focus",done:true},
      {id:"c",dateKey:"2026-12-29",startTime:"11:00",durationMinutes:30,kind:"focus",done:false},
      {id:"d",dateKey:"2026-12-29",startTime:"12:00",durationMinutes:60,kind:"focus",done:false},
      {id:"e",dateKey:"2026-12-29",startTime:"13:00",durationMinutes:60,kind:"focus",done:false},
      {id:"f",dateKey:"2026-12-29",startTime:"14:00",durationMinutes:60,kind:"focus",done:true},
      // Future planned blocks must not count as incomplete evidence.
      {id:"z1",dateKey:"2027-01-05",startTime:"09:00",durationMinutes:30,kind:"focus",done:false},
      {id:"z2",dateKey:"2027-01-05",startTime:"10:00",durationMinutes:30,kind:"focus",done:false},
      {id:"z3",dateKey:"2027-01-05",startTime:"11:00",durationMinutes:30,kind:"focus",done:false},
    ]}];
    const out = sessionLengthCompletionPattern({ tasks, minSamplesPerBucket: 3, toDateKey: "2026-12-30" });
    assertEq(out.confident, true);
    assertEq(out.betterMinutes, 30);
    assertEq(out.worseMinutes, 60);
  });

  test("primaryObjectiveImbalance includes commitments and all primary objectives", () => {
    const objectives = [{id:"p1",name:"P1",tier:"primary"},{id:"p2",name:"P2",tier:"primary"},{id:"s1",name:"S1",tier:"secondary"}];
    const tasks = [
      { id:"t1", objectiveId:"p1", done:false, schedulerBlocks:[{id:"b1",dateKey:"2026-12-31",startTime:"09:00",durationMinutes:30,kind:"focus",done:false}] },
      { id:"t2", objectiveId:"s1", done:false, schedulerBlocks:[{id:"b2",dateKey:"2026-12-31",startTime:"10:00",durationMinutes:30,kind:"focus",done:true}] },
    ];
    const commitments = [
      { id:"c1", objectiveId:"p2", schedulerBlocks:[{id:"b3",dateKey:"2026-12-31",startTime:"11:00",durationMinutes:30,kind:"focus",done:false}] }
    ];
    const out = primaryObjectiveImbalance({ tasks, commitments, objectives, dateKey:"2026-12-31" });
    assertEq(out.primaryPlanned, 2);
    assertEq(out.primaryDone, 0);
    assertEq(out.otherPlanned, 1);
    assertEq(out.otherDone, 1);
    assertEq(out.otherAhead, true);
    assertEq(out.primaryHasNoPlan, false);
  });

  test("applyLearnedRatioOverride updates learned ratio and preserves autoApply", () => {
    const base = { targetSessions: 2, defaultSessionMinutes: 30, breakMinutes: 5, autoBreaks: false, learnedRatio: { focusMinutes: 30, breakMinutes: 5, samples: 2, updatedAt: 10, autoApply: true } };
    const next = applyLearnedRatioOverride(base, { defaultSessionMinutes: 25, breakMinutes: 10 });
    assertEq(next.learnedRatio.focusMinutes, 25);
    assertEq(next.learnedRatio.breakMinutes, 10);
    assertEq(next.learnedRatio.samples, 3);
    assertEq(next.learnedRatio.autoApply, true);
    const unchanged = applyLearnedRatioOverride(base, { defaultSessionMinutes: 30, breakMinutes: 5 });
    assertEq(unchanged.learnedRatio.samples, 2);
  });

  test("normalizeSchedulerIntent learnedRatio autoApply round-trip and tolerance", () => {
    const a = normalizeSchedulerIntent({ targetSessions: 2, defaultSessionMinutes: 30, breakMinutes: 5, autoBreaks: false, learnedRatio: { focusMinutes: 25, breakMinutes: 5, samples: 2, updatedAt: 10, autoApply: true } });
    assertEq(a.learnedRatio.autoApply, true);
    assertEq(a.learnedRatio.focusMinutes, 25);
    const b = normalizeSchedulerIntent({ learnedRatio: { focusMinutes: 30, breakMinutes: 5, samples: 1, autoApply: false } });
    assertEq(b.learnedRatio.autoApply, false);
    const legacy = normalizeSchedulerIntent({ learnedRatio: { focusMinutes: 30, breakMinutes: 5, samples: 1 } });
    assertEq(legacy.learnedRatio.autoApply, false);
    const bad = normalizeSchedulerIntent({ learnedRatio: { focusMinutes: "x", breakMinutes: null, samples: 0 } });
    assertEq(bad.learnedRatio, null);
    const malformed = normalizeSchedulerIntent({ learnedRatio: "bad" });
    assertEq(malformed.learnedRatio, null);
  });

  test("inferHabitTimeBands finds strong single band after evidence threshold", () => {
    const out = inferHabitTimeBands([
      { minutes: 9*60, at: 5 },
      { minutes: 10*60, at: 4 },
      { minutes: 8*60+30, at: 3 },
      { minutes: 11*60, at: 2 },
    ], { minObservations: 3 });
    assertEq(out.band, "morning");
    assertEq(out.confident, true);
  });

  test("inferHabitTimeBands returns two options for bimodal habits and no claim when weak", () => {
    const bimodal = inferHabitTimeBands([
      { minutes: 15*60, at: 6 }, // afternoon
      { minutes: 16*60, at: 5 },
      { minutes: 19*60, at: 4 }, // evening
      { minutes: 20*60, at: 3 },
      { minutes: 18*60, at: 2 },
      { minutes: 14*60, at: 1 },
    ], { minObservations: 3 });
    assertEq(bimodal.band, null);
    assertEq(bimodal.bands.includes("afternoon"), true);
    assertEq(bimodal.bands.includes("evening"), true);
    const weak = inferHabitTimeBands([{minutes:9*60, at:1},{minutes:15*60, at:2}], { minObservations: 3 });
    assertEq(weak.confident, false);
    assertEq(weak.band, null);
  });

  test("two rapid identical log actions dedupe by deterministic logId and undo removes only that entry", () => {
    const entries = [];
    const a = upsertSchedulerLogEntry(entries, { ownerId: "t1", dateKey: "2026-12-30", minutes: 30, logId: "t1:2026-12-30:1" });
    const b = upsertSchedulerLogEntry(a.entries, { ownerId: "t1", dateKey: "2026-12-30", minutes: 30, logId: "t1:2026-12-30:1" });
    assert(a.changed === true);
    assert(b.changed === false);
    assertEq(b.entries.length, 1);
    const removed = removeSchedulerLogEntry(b.entries, "t1:2026-12-30:1");
    assert(removed.changed === true);
    assertEq(removed.entries.length, 0);
  });

  test("objectives normalize, sort primary-first, and group uncategorised fallback", () => {
    const objectives = normalizeObjectives([
      { id: "s", name: "Secondary", tier: "secondary" },
      { id: "p", name: "Primary", tier: "primary" },
      { id: "p2", name: "Alpha", tier: "primary" }
    ]);
    assertEq(objectives.map((o) => o.id), ["p2", "p", "s"]);
    const resolvedMissing = resolveObjectiveId("missing", objectives);
    assertEq(resolvedMissing, "");
    const groups = groupItemsByObjective([
      { id: "t1", title: "A", objectiveId: "s" },
      { id: "t2", title: "B", objectiveId: "missing" },
      { id: "t3", title: "C", objectiveId: "p" }
    ], objectives);
    assertEq(groups.map((g) => g.objective.name), ["Primary", "Secondary", "Uncategorised"]);
    assertEq(groups[0].items.map((i) => i.id), ["t3"]);
    assertEq(groups[2].items.map((i) => i.id), ["t2"]);
  });

  test("objective CRUD helpers keep updates and remove cleanly", () => {
    const created = createObjective({ name: "Study", tier: "primary" }, []);
    assertEq(created.objectives.length, 1);
    const renamed = updateObjective(created.objectives[0].id, { name: "Deep Study", tier: "secondary" }, created.objectives);
    assertEq(renamed[0].name, "Deep Study");
    assertEq(renamed[0].tier, "secondary");
    const removed = removeObjective(created.objectives[0].id, renamed);
    assertEq(removed.length, 0);
  });

  test("nextAvailableSlot finds free slot and skips occupied/anchors", () => {
    const slot = nextAvailableSlot({
      dateKey: "2026-12-30",
      nowMinutes: 9 * 60 + 10,
      durationMinutes: 30,
      blocks: [{ dateKey: "2026-12-30", startTime: "09:30", durationMinutes: 30 }],
      anchors: [{ startMinutes: 10 * 60, endMinutes: 10 * 60 + 30 }]
    });
    assertEq(slot.startTime, "10:30");
    assertEq(slot.endTime, "11:00");
    const none = nextAvailableSlot({ dateKey: "2026-12-30", nowMinutes: 23 * 60 + 50, durationMinutes: 30, blocks: [], anchors: [] });
    assertEq(none, null);
  });

  test("separateFixedAndFlexible splits anchors and flexible due commitments", () => {
    const result = separateFixedAndFlexible({
      todayKey: "2026-12-30",
      tasks: [
        { id: "t1", title: "Fixed", fixedStartDate: "2026-12-30", fixedStartTime: "09:00", fixedEndDate: "2026-12-30", fixedEndTime: "10:00" },
        { id: "t2", title: "Flexible" }
      ],
      commitments: [
        { id: "c1", title: "Fixed commitment", recurrence: { frequency: "daily", startDate: "", endDate: "", startTime: "18:00", endTime: "18:30", weekdays: [] }, completions: {} },
        { id: "c2", title: "Flexible commitment", recurrence: { frequency: "daily", startDate: "", endDate: "", startTime: "", endTime: "", weekdays: [] }, completions: {} }
      ]
    });
    assertEq(result.fixedTasks.map((t) => t.id), ["t1"]);
    assertEq(result.flexibleTasks.map((t) => t.id), ["t2"]);
    assertEq(result.fixedCommitments.map((c) => c.id), ["c1"]);
    assertEq(result.flexibleCommitmentOccurrences.map((c) => c.commitmentId), ["c2"]);
  });

  console.log(`\nScheduler: ${passed} passed, ${failed} failed`);
  return { passed, failed, failures };
}
