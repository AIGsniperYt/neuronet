// tests/tasks.mjs — pure task-list helpers. No IndexedDB needed.
import {
  countOpenTasks,
  countOverdueTasks,
  formatDueLabel,
  formatEstimateMinutes,
  formatFixedSlotLabel,
  formatFixedTimeRangeLabel,
  groupTasks,
  importanceLabel,
  normalizeEstimateMinutes,
  normalizeFixedSlot,
  normalizeFixedTimeRange,
  normalizeImportance,
  taskBucket,
  toDateKey
} from "../src/tools/tasksModel.js";

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), `\n      got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

export async function run() {
const today = "2026-11-11";

// ---- Date keys -------------------------------------------------------------
eq("local date key pads month and day", toDateKey(new Date(2026, 10, 5)), "2026-11-05");
eq("date key is stable at midnight", toDateKey(new Date(2026, 0, 1, 0, 0, 0)), "2026-01-01");
eq("date key stays local just before midnight", toDateKey(new Date(2026, 10, 12, 23, 59, 59)), "2026-11-12");
eq("date key rolls over after local midnight", toDateKey(new Date(2026, 10, 13, 0, 0, 1)), "2026-11-13");

const tasks = [
  { id: "undated", title: "Undated", dueDate: "", done: false, createdAt: 50, subject: "Biology" },
  { id: "later", title: "Later", dueDate: "2026-11-20", done: false, createdAt: 20, subject: "Biology" },
  { id: "today", title: "Today", dueDate: "2026-11-11", done: false, createdAt: 30, subject: "Chemistry" },
  { id: "overdue", title: "Overdue", dueDate: "2026-11-01", done: false, createdAt: 40, subject: "Biology" },
  { id: "done-old", title: "Done old", dueDate: "2026-11-02", done: true, completedAt: 100, updatedAt: 100, subject: "Biology" },
  { id: "done-new", title: "Done new", dueDate: "2026-11-03", done: true, completedAt: 200, updatedAt: 200, subject: "Chemistry" }
];

// ---- Buckets ---------------------------------------------------------------
eq("past date is overdue", taskBucket(tasks[3], today), "overdue");
eq("same date is today", taskBucket(tasks[2], today), "today");
eq("future date is upcoming", taskBucket(tasks[1], today), "upcoming");
eq("missing date is undated", taskBucket(tasks[0], today), "none");
eq("done wins over due date", taskBucket(tasks[4], today), "done");

// ---- Grouping and ordering -------------------------------------------------
const open = groupTasks(tasks, { filter: "open", todayKey: today });
eq("open filter drops done and keeps bucket order", open.map((g) => g.id), ["overdue", "today", "upcoming", "none"]);
eq("open tasks sort by due date then creation", open.flatMap((g) => g.tasks.map((t) => t.id)), ["overdue", "today", "later", "undated"]);

const done = groupTasks(tasks, { filter: "done", todayKey: today });
eq("done filter has one bucket", done.map((g) => g.id), ["done"]);
eq("done tasks sort newest completion first", done[0].tasks.map((t) => t.id), ["done-new", "done-old"]);

const all = groupTasks(tasks, { filter: "all", todayKey: today });
eq("all filter still ends with done", all.map((g) => g.id), ["overdue", "today", "upcoming", "none", "done"]);

// ---- Subject scoping -------------------------------------------------------
const biology = groupTasks(tasks, { filter: "all", subject: "Biology", todayKey: today });
eq("subject filter keeps only that subject", biology.flatMap((g) => g.tasks.map((t) => t.id)), ["overdue", "later", "undated", "done-old"]);
eq("unknown subject is empty", groupTasks(tasks, { filter: "all", subject: "Physics", todayKey: today }), []);

// ---- Labels and counts -----------------------------------------------------
eq("today label", formatDueLabel("2026-11-11", today), "Today");
eq("tomorrow label", formatDueLabel("2026-11-12", today), "Tomorrow");
eq("yesterday label", formatDueLabel("2026-11-10", today), "Yesterday");
check("absolute label is not empty", formatDueLabel("2026-12-01", today).length > 0);
eq("blank due date has no label", formatDueLabel("", today), "");

eq("open count excludes done", countOpenTasks(tasks), 4);
eq("overdue count excludes done and undated", countOverdueTasks(tasks, today), 1);

// ---- Responsibility metadata helpers ---------------------------------------
eq("importance normalizes valid values", normalizeImportance("high"), "high");
eq("importance normalizes case/space", normalizeImportance("  MEDIUM "), "medium");
eq("importance normalizes low", normalizeImportance("low"), "low");
eq("importance rejects unknown", normalizeImportance("urgent"), "");
eq("importance defaults empty", normalizeImportance(undefined), "");
eq("importance rejects numeric junk", normalizeImportance(2), "");

eq("importance label high", importanceLabel("high"), "High");
eq("importance label medium", importanceLabel("medium"), "Medium");
eq("importance label low", importanceLabel("low"), "Low");
eq("importance label empty", importanceLabel(""), "");
eq("importance label invalid", importanceLabel("nope"), "");

eq("estimate normalizes positive integer", normalizeEstimateMinutes(30), 30);
eq("estimate normalizes string number", normalizeEstimateMinutes("45"), 45);
eq("estimate floors decimals", normalizeEstimateMinutes(30.9), 30);
eq("estimate rejects zero", normalizeEstimateMinutes(0), 0);
eq("estimate rejects negative", normalizeEstimateMinutes(-10), 0);
eq("estimate rejects NaN", normalizeEstimateMinutes("abc"), 0);
eq("estimate rejects empty", normalizeEstimateMinutes(""), 0);
eq("estimate rejects undefined", normalizeEstimateMinutes(undefined), 0);

eq("format estimate minutes", formatEstimateMinutes(30), "30 min");
eq("format estimate one hour", formatEstimateMinutes(60), "1h");
eq("format estimate hours and minutes", formatEstimateMinutes(90), "1h 30m");
eq("format estimate large", formatEstimateMinutes(125), "2h 5m");
eq("format estimate zero is empty", formatEstimateMinutes(0), "");
eq("format estimate invalid is empty", formatEstimateMinutes("nope"), "");

// ---- Fixed time slots ------------------------------------------------------
eq("fixed slot normalizes valid same-day range", normalizeFixedSlot("2026-12-22T17:45", "2026-12-22T18:45"), { fixedStart: "2026-12-22T17:45", fixedEnd: "2026-12-22T18:45" });
eq("fixed slot rejects missing end", normalizeFixedSlot("2026-12-22T17:45", ""), { fixedStart: "", fixedEnd: "" });
eq("fixed slot rejects missing start", normalizeFixedSlot("", "2026-12-22T18:45"), { fixedStart: "", fixedEnd: "" });
eq("fixed slot rejects end before start", normalizeFixedSlot("2026-12-22T18:45", "2026-12-22T17:45"), { fixedStart: "", fixedEnd: "" });
eq("fixed slot rejects equal start/end", normalizeFixedSlot("2026-12-22T17:45", "2026-12-22T17:45"), { fixedStart: "", fixedEnd: "" });
eq("fixed slot rejects cross-day range", normalizeFixedSlot("2026-12-22T23:30", "2026-12-23T00:30"), { fixedStart: "", fixedEnd: "" });
eq("fixed slot rejects invalid format", normalizeFixedSlot("22/12/2026 17:45", "22/12/2026 18:45"), { fixedStart: "", fixedEnd: "" });
eq("fixed slot rejects invalid time", normalizeFixedSlot("2026-12-22T24:00", "2026-12-22T25:00"), { fixedStart: "", fixedEnd: "" });
eq("fixed slot rejects invalid date", normalizeFixedSlot("2026-02-30T09:00", "2026-02-30T10:00"), { fixedStart: "", fixedEnd: "" });

eq("fixed time range normalizes valid range", normalizeFixedTimeRange("17:45", "18:45"), { startTime: "17:45", endTime: "18:45" });
eq("fixed time range rejects missing end", normalizeFixedTimeRange("17:45", ""), { startTime: "", endTime: "" });
eq("fixed time range rejects missing start", normalizeFixedTimeRange("", "18:45"), { startTime: "", endTime: "" });
eq("fixed time range rejects end before start", normalizeFixedTimeRange("18:45", "17:45"), { startTime: "", endTime: "" });
eq("fixed time range rejects equal", normalizeFixedTimeRange("17:45", "17:45"), { startTime: "", endTime: "" });
eq("fixed time range rejects invalid format", normalizeFixedTimeRange("5:45 PM", "6:45 PM"), { startTime: "", endTime: "" });

const slotLabel = formatFixedSlotLabel("2026-12-22T17:45", "2026-12-22T18:45", "2026-12-22");
check("fixed slot label includes time range", slotLabel.includes("17:45") && slotLabel.includes("18:45") && slotLabel.includes("–"));
check("fixed slot label includes day", slotLabel.includes("22"));
eq("fixed slot label empty when invalid", formatFixedSlotLabel("2026-12-22T18:45", "2026-12-22T17:45", "2026-12-22"), "");
eq("fixed time range label formats", formatFixedTimeRangeLabel("17:45", "18:45"), "17:45–18:45");
eq("fixed time range label empty when invalid", formatFixedTimeRangeLabel("", "18:45"), "");

return { passed, failed };
}
