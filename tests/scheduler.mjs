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
  layoutTimelineItems,
  markOverlaps,
  minutesFromTime,
  moveSchedulerBlock,
  normalizeSchedulerBlock,
  normalizeSchedulerBlocks,
  normalizeTaskSchedulerFields,
  removeSchedulerTimeEntriesForBlocks,
  removeSchedulerTimeEntry,
  resizeSchedulerBlock,
  taskTodayBlocks,
  upsertSchedulerTimeEntry
} from "../src/tools/schedulerModel.js";
import { normalizeTimeEntry } from "../src/tools/tasksModel.js";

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
    assertEq(normalizeTaskSchedulerFields({}), { plannedDate: "", schedulerBlocks: [] });
    assertEq(normalizeTaskSchedulerFields({ plannedDate: "2026-99-99", schedulerBlocks: "x" }), { plannedDate: "", schedulerBlocks: [] });
    assertEq(normalizeTaskSchedulerFields({ plannedDate: "2026-12-30" }).plannedDate, "2026-12-30");
  });

  test("normalizeSchedulerBlock rejects invalid and clamps duration to day end", () => {
    // 23:50 + 30 clamps to 10 min, which is below minimum => null
    assertEq(normalizeSchedulerBlock({ id: "b1", dateKey: "2026-12-30", startTime: "23:50", durationMinutes: 30 }), null);
    assertEq(normalizeSchedulerBlock({ id: "b1", dateKey: "2026-12-30", startTime: "99:00", durationMinutes: 30 }), null);
    assertEq(normalizeSchedulerBlock({ id: "b1", dateKey: "bad", startTime: "09:00", durationMinutes: 30 }), null);
    assertEq(normalizeSchedulerBlock({ id: "b1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 0 }), null);
    const ok = normalizeSchedulerBlock({ id: "b1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30, done: true, completedAt: 123 });
    assertEq(ok, { id: "b1", dateKey: "2026-12-30", startTime: "09:00", durationMinutes: 30, done: true, completedAt: 123 });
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

  console.log(`\\nScheduler: ${passed} passed, ${failed} failed`);
  return { passed, failed, failures };
}
