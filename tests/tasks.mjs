// tests/tasks.mjs — pure task-list helpers. No IndexedDB needed.
import {
  countOpenTasks,
  countOverdueTasks,
  formatDueLabel,
  formatEstimateMinutes,
  formatFixedSlotLabel,
  formatFixedTimeRangeLabel,
  formatTaskFixedSlotLabel,
  linkHostname,
  groupTasks,
  importanceLabel,
  effortLevelLabel,
  normalizeEffortLevel,
  normalizeEstimateMinutes,
  normalizeFixedSlot,
  normalizeFixedTimeRange,
  normalizeTaskFixedSlot,
  normalizeImportance,
  normalizeSubtasks,
  subtaskProgress,
  toggleSubtaskInList,
  normalizeTimeEntry,
  normalizeTimeEntries,
  totalTrackedMinutes,
  formatTrackedMinutes,
  addTimeEntry,
  suggestedEstimateMinutes,
  estimateSuggestionForRecord,
  formatEstimateSuggestion,
  normalizeLinks,
  normalizeLinkUrl,
  normalizeNotes,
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

eq("effort normalizes valid values", normalizeEffortLevel("high"), "high");
eq("effort normalizes case/space", normalizeEffortLevel("  medium "), "medium");
eq("effort normalizes low", normalizeEffortLevel("low"), "low");
eq("effort rejects unknown", normalizeEffortLevel("hard"), "");
eq("effort defaults empty", normalizeEffortLevel(undefined), "");

eq("effort label high", effortLevelLabel("high"), "High effort");
eq("effort label medium", effortLevelLabel("medium"), "Medium effort");
eq("effort label low", effortLevelLabel("low"), "Low effort");
eq("effort label empty", effortLevelLabel(""), "");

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
eq("fixed slot normalizes valid same-day range", normalizeTaskFixedSlot({ fixedStartDate: "2026-12-22", fixedStartTime: "17:45", fixedEndDate: "2026-12-22", fixedEndTime: "18:45" }), { fixedStartDate: "2026-12-22", fixedStartTime: "17:45", fixedEndDate: "2026-12-22", fixedEndTime: "18:45" });
eq("fixed slot allows start only", normalizeTaskFixedSlot({ fixedStartDate: "2026-12-22", fixedStartTime: "17:45" }), { fixedStartDate: "2026-12-22", fixedStartTime: "17:45", fixedEndDate: "", fixedEndTime: "" });
eq("fixed slot allows end only", normalizeTaskFixedSlot({ fixedEndDate: "2026-12-22", fixedEndTime: "18:45" }), { fixedStartDate: "", fixedStartTime: "", fixedEndDate: "2026-12-22", fixedEndTime: "18:45" });
eq("fixed slot allows date-only range", normalizeTaskFixedSlot({ fixedStartDate: "2026-12-22", fixedEndDate: "2026-12-25" }), { fixedStartDate: "2026-12-22", fixedStartTime: "", fixedEndDate: "2026-12-25", fixedEndTime: "" });
eq("fixed slot allows cross-day range", normalizeTaskFixedSlot({ fixedStartDate: "2026-12-22", fixedStartTime: "23:30", fixedEndDate: "2026-12-23", fixedEndTime: "00:30" }), { fixedStartDate: "2026-12-22", fixedStartTime: "23:30", fixedEndDate: "2026-12-23", fixedEndTime: "00:30" });
eq("fixed slot rejects end before start", normalizeTaskFixedSlot({ fixedStartDate: "2026-12-22", fixedStartTime: "18:45", fixedEndDate: "2026-12-22", fixedEndTime: "17:45" }), { fixedStartDate: "2026-12-22", fixedStartTime: "18:45", fixedEndDate: "", fixedEndTime: "" });
eq("fixed slot drops time without date", normalizeTaskFixedSlot({ fixedStartTime: "17:45", fixedEndTime: "18:45" }), { fixedStartDate: "", fixedStartTime: "", fixedEndDate: "", fixedEndTime: "" });
eq("fixed slot rejects invalid calendar date", normalizeTaskFixedSlot({ fixedStartDate: "2026-02-30", fixedStartTime: "17:45" }), { fixedStartDate: "", fixedStartTime: "", fixedEndDate: "", fixedEndTime: "" });
eq("fixed slot rejects invalid time", normalizeTaskFixedSlot({ fixedStartDate: "2026-12-22", fixedStartTime: "25:00" }), { fixedStartDate: "2026-12-22", fixedStartTime: "", fixedEndDate: "", fixedEndTime: "" });
eq("fixed slot backward compat old datetime pair", normalizeTaskFixedSlot({ fixedStart: "2026-12-22T17:45", fixedEnd: "2026-12-22T18:45" }), { fixedStartDate: "2026-12-22", fixedStartTime: "17:45", fixedEndDate: "2026-12-22", fixedEndTime: "18:45" });

eq("fixed time range normalizes valid range", normalizeFixedTimeRange("17:45", "18:45"), { startTime: "17:45", endTime: "18:45" });
eq("fixed time range allows start only", normalizeFixedTimeRange("17:45", ""), { startTime: "17:45", endTime: "" });
eq("fixed time range allows end only", normalizeFixedTimeRange("", "18:45"), { startTime: "", endTime: "18:45" });
eq("fixed time range rejects end before start", normalizeFixedTimeRange("18:45", "17:45"), { startTime: "", endTime: "" });
eq("fixed time range rejects equal", normalizeFixedTimeRange("17:45", "17:45"), { startTime: "", endTime: "" });

const slotLabel = formatTaskFixedSlotLabel({ fixedStartDate: "2026-12-22", fixedStartTime: "17:45", fixedEndDate: "2026-12-22", fixedEndTime: "18:45" }, "2026-12-22");
check("fixed slot label includes time range", slotLabel.includes("17:45") && slotLabel.includes("18:45") && slotLabel.includes("–"));
check("fixed slot label includes day", slotLabel.includes("22"));
eq("fixed slot label empty when invalid", formatTaskFixedSlotLabel({}), "");
eq("fixed time range label formats", formatFixedTimeRangeLabel("17:45", "18:45"), "17:45–18:45");
eq("fixed time range label start only", formatFixedTimeRangeLabel("17:45", ""), "From 17:45");

// ---- Notes and links -------------------------------------------------------
eq("notes normalize trims and keeps newlines", normalizeNotes("  hello\nworld  "), "hello\nworld");
eq("notes normalize empty", normalizeNotes("   "), "");
eq("notes normalize caps length", normalizeNotes("a".repeat(5000)).length, 4000);

eq("link url accepts https", normalizeLinkUrl("https://example.com/path?q=1"), "https://example.com/path?q=1");
eq("link url accepts http", normalizeLinkUrl("http://example.com"), "http://example.com/");
eq("link url rejects javascript", normalizeLinkUrl("javascript:alert(1)"), "");
eq("link url rejects data", normalizeLinkUrl("data:text/html,hi"), "");
eq("link url rejects empty", normalizeLinkUrl(""), "");
eq("link url rejects malformed", normalizeLinkUrl("not a url"), "");

eq("link hostname", linkHostname("https://www.example.com/a"), "example.com");

const links = normalizeLinks([
  { id: "keep", label: "Docs", url: "https://example.com/docs" },
  { id: "", label: "", url: "https://www.wikipedia.org/wiki/Test" },
  { label: "bad", url: "javascript:alert(1)" },
  null,
  { label: "ftp", url: "ftp://example.com" }
], () => "gen-1");
eq("links keep valid and drop invalid", links.length, 2);
eq("links preserve id", links[0].id, "keep");
eq("links generate id when missing", links[1].id, "gen-1");
eq("links default label from hostname", links[1].label, "wikipedia.org");
eq("links preserve label", links[0].label, "Docs");

const capped = normalizeLinks(Array.from({ length: 12 }, (_, i) => ({ id: String(i), url: `https://example.com/${i}` })), () => "x");
eq("links capped at 10", capped.length, 10);

// ---- Subtasks --------------------------------------------------------------
const subs = normalizeSubtasks([
  { id: "a", title: "Read chapter", done: false, completedAt: null },
  { id: "", title: "  Make notes  ", done: true, completedAt: 123 },
  { id: "bad", title: "   ", done: false },
  null
], () => "gen-sub");
eq("subtasks normalize/drop/trim", subs.map((s) => ({ id: s.id, title: s.title, done: s.done })), [
  { id: "a", title: "Read chapter", done: false },
  { id: "gen-sub", title: "Make notes", done: true }
]);
check("subtask done keeps completedAt", subs[1].completedAt === 123);
check("subtask open clears completedAt", subs[0].completedAt === null);

const toggled = toggleSubtaskInList(subs, "a", 999);
eq("toggle subtask flips done", toggled[0].done, true);
eq("toggle subtask sets completedAt", toggled[0].completedAt, 999);
eq("toggle subtask preserves others", toggled[1].done, true);
const toggledBack = toggleSubtaskInList(toggled, "a", 1000);
eq("toggle subtask back clears completedAt", toggledBack[0].completedAt, null);

eq("subtask progress empty", subtaskProgress([]), { done: 0, total: 0, label: "" });
eq("subtask progress counts", subtaskProgress(toggled), { done: 2, total: 2, label: "2/2 done" });
eq("subtask progress partial", subtaskProgress(subs), { done: 1, total: 2, label: "1/2 done" });

// ---- Time entries ----------------------------------------------------------
const te = normalizeTimeEntry({ id: "t1", minutes: 25, startedAt: 1000, endedAt: 61000, dateKey: "2026-12-22", source: "timer" });
eq("time entry normalizes valid", te, { id: "t1", minutes: 25, startedAt: 1000, endedAt: 61000, dateKey: "2026-12-22", source: "timer" });
eq("time entry drops sub-minute", normalizeTimeEntry({ minutes: 0, endedAt: 1000 }), null);
eq("time entry drops bad minutes", normalizeTimeEntry({ minutes: -5 }), null);
const derived = normalizeTimeEntry({ minutes: 10, endedAt: Date.now() });
check("time entry derives dateKey from endedAt", /^\d{4}-\d{2}-\d{2}$/.test(derived?.dateKey || ""));
check("time entry rounds minutes down", normalizeTimeEntry({ minutes: 10.9, dateKey: "2026-12-22" }).minutes === 10);
check("time entry source normalized to timer", normalizeTimeEntry({ minutes: 5, dateKey: "2026-12-22", source: "manual" }).source === "timer");
const missingAnchors = normalizeTimeEntry({ minutes: 5, startedAt: null, endedAt: "", dateKey: "2026-02-31" });
eq("time entry rejects invalid calendar date and uses today", missingAnchors?.dateKey, toDateKey());
check("time entry keeps empty timestamps null", missingAnchors?.startedAt === null && missingAnchors?.endedAt === null);

const entries = normalizeTimeEntries([
  { id: "a", minutes: 30, dateKey: "2026-12-22" },
  { id: "b", minutes: 0, dateKey: "2026-12-22" },
  { minutes: 15, dateKey: "2026-12-21" },
  null
], () => "gen-time");
eq("time entries normalize/drop", entries.length, 2);
eq("time entries keep id", entries[0].id, "a");
eq("time entries generate id", entries[1].id, "gen-time");
eq("total tracked minutes", totalTrackedMinutes(entries), 45);
eq("total tracked minutes ignores junk", totalTrackedMinutes([{minutes:1},{minutes:"x"},{minutes:2}]), 3);
eq("format tracked minutes small", formatTrackedMinutes(45), "45 min tracked");
eq("format tracked minutes hour", formatTrackedMinutes(90), "1h 30m tracked");
eq("format tracked minutes exact hour", formatTrackedMinutes(120), "2h tracked");
eq("format tracked minutes empty", formatTrackedMinutes(0), "");

const added = addTimeEntry(entries, { id: "c", minutes: 10, dateKey: "2026-12-23" }, () => "x");
eq("addTimeEntry appends", added.length, 3);
eq("addTimeEntry preserves total", totalTrackedMinutes(added), 55);
const dup = addTimeEntry(added, { id: "c", minutes: 10, dateKey: "2026-12-23" }, () => "x");
eq("addTimeEntry avoids duplicate id", dup.length, 3);

// ---- Estimate suggestion ---------------------------------------------------
eq("suggestion empty", suggestedEstimateMinutes([]), { minutes: 0, count: 0 });
eq("suggestion invalid entries ignored", suggestedEstimateMinutes([{minutes:0},{minutes:-1},{minutes:"x"},null]), { minutes: 0, count: 0 });
eq("suggestion single entry", suggestedEstimateMinutes([{minutes:25}]), { minutes: 25, count: 1 });
eq("suggestion averages recent entries", suggestedEstimateMinutes([{minutes:20},{minutes:30},{minutes:40}]), { minutes: 30, count: 3 });
eq("suggestion rounds half up", suggestedEstimateMinutes([{minutes:20},{minutes:25}]), { minutes: 23, count: 2 }); // avg 22.5 -> 23 (Math.round)
eq("suggestion caps to recent 10 by default", suggestedEstimateMinutes([10,10,10,30,30,30,30,30,30,30,30,30,30].map((minutes)=>({minutes}))), { minutes: 30, count: 10 });
eq("suggestion respects maxSamples", suggestedEstimateMinutes([{minutes:10},{minutes:20},{minutes:30}], { maxSamples: 2 }), { minutes: 25, count: 2 });
eq("suggestion ignores invalid in mix", suggestedEstimateMinutes([{minutes:20},{minutes:null},{minutes:40},{minutes:0}]), { minutes: 30, count: 2 });
eq("suggestion format empty", formatEstimateSuggestion({minutes:0,count:0}), "");
eq("suggestion format singular", formatEstimateSuggestion({minutes:25,count:1}), "Usually about 25 min (1 session)");
eq("suggestion format plural", formatEstimateSuggestion({minutes:30,count:3}), "Usually about 30 min (3 sessions)");
eq("record suggestion empty without history", estimateSuggestionForRecord({ estimateMinutes: 0, timeEntries: [] }), { minutes: 0, count: 0 });
eq("record suggestion requires two sessions", estimateSuggestionForRecord({ timeEntries: [{minutes:25}] }), { minutes: 0, count: 0 });
eq("record suggestion appears after two sessions", estimateSuggestionForRecord({ timeEntries: [{minutes:20},{minutes:40}] }), { minutes: 30, count: 2 });
eq("record suggestion hidden when user set estimate", estimateSuggestionForRecord({ estimateMinutes: 15, timeEntries: [{minutes:20},{minutes:40}] }), { minutes: 0, count: 0 });
eq("record suggestion ignores invalid entries for threshold", estimateSuggestionForRecord({ timeEntries: [{minutes:30},{minutes:0},{minutes:null},{minutes:50}] }), { minutes: 40, count: 2 });
eq("record suggestion respects recent sample cap", estimateSuggestionForRecord({ timeEntries: [10,10,40,40].map((minutes)=>({minutes})), }, { maxSamples: 2 }), { minutes: 40, count: 2 });
eq("record suggestion respects minSessions", estimateSuggestionForRecord({ timeEntries: [{minutes:30}] }, { minSessions: 1 }), { minutes: 30, count: 1 });

return { passed, failed };
}
