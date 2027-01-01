// tests/tasks.mjs — pure task-list helpers. No IndexedDB needed.
import {
  MAX_PROGRESS_TOTAL,
  MAX_SUBTASKS,
  MAX_SUBTASK_TITLE_LENGTH,
  applyProgressUpdate,
  countOpenTasks,
  countOverdueTasks,
  formatDueLabel,
  formatEstimateMinutes,
  formatFixedSlotLabel,
  formatFixedTimeRangeLabel,
  formatTaskFixedSlotLabel,
  linkHostname,
  groupTasks,

  effortLevelLabel,
  normalizeEffortLevel,
  normalizeEstimateMinutes,
  normalizeFixedSlot,
  normalizeFixedTimeRange,
  normalizeTaskFixedSlot,
  normalizePrimary,
  normalizeLaterUntil,
  normalizeLaterCount,
  laterBackoffDays,
  formatLaterBackoff,
  addDaysToDateKey,
  effectiveLaterUntil,
  isTaskLater,
  deferTaskToLater,
  restoreTaskFromLater,
  countLaterTasks,
  normalizeSubtaskTitle,
  normalizeSubtasks,
  nextIncompleteSubtask,
  normalizeTaskProgress,
  parseSubtaskImportText,
  planSubtaskImport,
  progressPercent,
  progressSummaryLabel,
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
eq("primary normalizes true", normalizePrimary(true), true);
eq("primary rejects false", normalizePrimary(false), false);
eq("primary rejects string", normalizePrimary("high"), false);
eq("primary defaults undefined", normalizePrimary(undefined), false);

// ---- Later / triage --------------------------------------------------------
eq("laterUntil accepts valid date", normalizeLaterUntil("2027-01-08"), "2027-01-08");
eq("laterUntil rejects impossible date", normalizeLaterUntil("2027-02-30"), "");
eq("laterUntil rejects junk", normalizeLaterUntil("next week"), "");
eq("laterCount normalizes negative to 0", normalizeLaterCount(-2), 0);
eq("laterCount floors and caps", normalizeLaterCount(3.9), 3);
eq("later backoff first deferral is 1 week", laterBackoffDays(1), 7);
eq("later backoff second is 2 weeks", laterBackoffDays(2), 14);
eq("later backoff third is 1 month", laterBackoffDays(3), 30);
eq("later backoff saturates at 1 month", laterBackoffDays(12), 30);
eq("later backoff labels", [formatLaterBackoff(7), formatLaterBackoff(14), formatLaterBackoff(30), formatLaterBackoff(5)], ["1 week", "2 weeks", "1 month", "5 days"]);
eq("add days across month boundary", addDaysToDateKey("2027-01-29", 7), "2027-02-05");
check("isTaskLater hides until return date", isTaskLater({ laterUntil: "2027-01-08" }, "2027-01-01") === true);
check("isTaskLater returns on return date", isTaskLater({ laterUntil: "2027-01-08" }, "2027-01-08") === false);
check("done task is never later", isTaskLater({ laterUntil: "2027-01-08", done: true }, "2027-01-01") === false);
eq("due date wins over later until", effectiveLaterUntil({ laterUntil: "2027-03-01", dueDate: "2027-01-15" }), "2027-01-15");
check("due date brings task back sooner", isTaskLater({ laterUntil: "2027-03-01", dueDate: "2027-01-02" }, "2027-01-02") === false);

const firstDefer = deferTaskToLater({ id: "t1", title: "Long project", laterCount: 0 }, "2027-01-01");
eq("first defer sets 1 week", [firstDefer.laterUntil, firstDefer.laterCount], ["2027-01-08", 1]);
const secondDefer = deferTaskToLater(firstDefer, "2027-01-08");
eq("second defer sets 2 weeks", [secondDefer.laterUntil, secondDefer.laterCount], ["2027-01-22", 2]);
const thirdDefer = deferTaskToLater(secondDefer, "2027-01-22");
eq("third defer sets 1 month", [thirdDefer.laterUntil, thirdDefer.laterCount], ["2027-02-21", 3]);
const restored = restoreTaskFromLater(thirdDefer);
eq("restore clears laterUntil", restored.laterUntil, "");
check("restore removes task from Later", isTaskLater(restored, "2027-01-22") === false);
eq("countLaterTasks counts only active deferred tasks", countLaterTasks([
  { id: "a", laterUntil: "2027-02-01" },
  { id: "b", laterUntil: "2027-01-01", laterCount: 1 },
  { id: "c", laterUntil: "2027-02-01", done: true }
], "2027-01-15"), 1);

// Later tasks are folded out of normal open/focus filters and surfaced separately.
const laterGroups = groupTasks([
  { id: "open", title: "Open task", done: false },
  { id: "today", title: "Today task", done: false, dueDate: "2027-01-15" },
  { id: "later", title: "Later task", done: false, laterUntil: "2027-02-01" }
], { filter: "open", todayKey: "2027-01-15" });
eq("open filter folds Later out", laterGroups.flatMap((g) => g.tasks.map((t) => t.id)), ["today", "open"]);
const laterFocus = groupTasks([
  { id: "primary", title: "Pin", done: false, primary: true },
  { id: "later", title: "Later pin", done: false, primary: true, laterUntil: "2027-02-01" }
], { filter: "focus", todayKey: "2027-01-15" });
eq("focus filter excludes deferred tasks", laterFocus.flatMap((g) => g.tasks.map((t) => t.id)), ["primary"]);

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
eq("next incomplete subtask skips done items", nextIncompleteSubtask(subs), subs[0]);
eq("next incomplete subtask returns null when all done", nextIncompleteSubtask(toggled), null);
eq("next incomplete subtask tolerates empty/invalid", nextIncompleteSubtask(null), null);

// ---- Time entries ----------------------------------------------------------
const te = normalizeTimeEntry({ id: "t1", minutes: 25, startedAt: 1000, endedAt: 61000, dateKey: "2026-12-22", source: "timer" });
eq("time entry normalizes valid", te, { id: "t1", minutes: 25, startedAt: 1000, endedAt: 61000, dateKey: "2026-12-22", source: "timer" });
eq("time entry drops sub-minute", normalizeTimeEntry({ minutes: 0, endedAt: 1000 }), null);
eq("time entry drops bad minutes", normalizeTimeEntry({ minutes: -5 }), null);
eq("time entry keeps subtask attribution", normalizeTimeEntry({ id: "t2", minutes: 30, dateKey: "2026-12-22", subtaskId: " s1 ", subtaskTitle: " Chapter\n one " }), {
  id: "t2", minutes: 30, startedAt: null, endedAt: null, dateKey: "2026-12-22", source: "timer", subtaskId: "s1", subtaskTitle: "Chapter one"
});
check("time entry omits empty subtask attribution", !("subtaskId" in normalizeTimeEntry({ minutes: 5, subtaskId: "  " })));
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

// ---- Subtask import parsing ------------------------------------------------
eq("subtask title normalizes CRLF and trims outer only", normalizeSubtaskTitle("  a\r\nb\r\n  "), "a\nb");
eq("subtask title keeps internal newlines and checkboxes", normalizeSubtaskTitle("  [ ] keep\n[x] this  "), "[ ] keep\n[x] this");

const ownerChecklist = `[ ] A1C9 Q14
[ ] A1C9 Q15
[ ] A1C9 Q16
[ ] A1C9 Q17
[ ] A1C9 Q18
[ ] A1C9 Q19
[ ] A1C9 Q20
[ ] A1C6 Q4
[ ] A1C6 Q5
[ ] A1C6 Q6
[ ] A1C6 Q7
[ ] A1C6 Q8
[ ] A1C6 Q9
[ ] A1C6 Q10
[ ] A1C6 Q11
[ ] A1C5 Q7
[ ] A1C5 Q8
[ ] A1C5 Q9
[ ] A1C5 Q10`;
const ownerParsed = parseSubtaskImportText(ownerChecklist);
eq("owner sample: 19 items detected", ownerParsed.totalCount, 19);
eq("owner sample: checklist kind", ownerParsed.kind, "checklist");
eq("owner sample: 0 done", ownerParsed.doneCount, 0);
eq("owner sample: first title", ownerParsed.items[0], { title: "A1C9 Q14", done: false });
eq("owner sample: last title", ownerParsed.items[18], { title: "A1C5 Q10", done: false });
check("owner sample: order preserved", ownerParsed.items.map((i) => i.title).join("|") === "A1C9 Q14|A1C9 Q15|A1C9 Q16|A1C9 Q17|A1C9 Q18|A1C9 Q19|A1C9 Q20|A1C6 Q4|A1C6 Q5|A1C6 Q6|A1C6 Q7|A1C6 Q8|A1C6 Q9|A1C6 Q10|A1C6 Q11|A1C5 Q7|A1C5 Q8|A1C5 Q9|A1C5 Q10");

const mdChecklist = "- [ ] first\n* [x] second\n+ [X] third\n1. [ ] fourth\n2) [x] fifth";
const mdParsed = parseSubtaskImportText(mdChecklist);
eq("markdown checklist kind", mdParsed.kind, "checklist");
eq("markdown checklist count", mdParsed.totalCount, 5);
eq("markdown checklist done count", mdParsed.doneCount, 3);
eq("markdown checklist items", mdParsed.items, [
  { title: "first", done: false },
  { title: "second", done: true },
  { title: "third", done: true },
  { title: "fourth", done: false },
  { title: "fifth", done: true }
]);

const mixed = "[ ] do this\njust a line\n- [x] done";
const mixedParsed = parseSubtaskImportText(mixed);
eq("mixed list kind", mixedParsed.kind, "list");
eq("mixed list count", mixedParsed.totalCount, 3);
eq("mixed list strips one marker per item and keeps titles", mixedParsed.items, [
  { title: "do this", done: false },
  { title: "just a line", done: false },
  { title: "done", done: true }
]);

const commaList = parseSubtaskImportText("milk, eggs, bread");
eq("comma list kind", commaList.kind, "list");
eq("comma list items trimmed and stripped", commaList.items, [
  { title: "milk", done: false },
  { title: "eggs", done: false },
  { title: "bread", done: false }
]);

const semicolonList = parseSubtaskImportText("algebra; physics; chemistry");
eq("semicolon list kind", semicolonList.kind, "list");
eq("semicolon list items", semicolonList.items.map((i) => i.title), ["algebra", "physics", "chemistry"]);

const mixedDelimiters = parseSubtaskImportText("A1C9 Q4, Q5; A1C6 Q4\nA1C5 Q7;");
eq("mixed delimiters split on newline, semicolon and comma", mixedDelimiters.items.map((i) => i.title), ["A1C9 Q4", "Q5", "A1C6 Q4", "A1C5 Q7"]);
eq("mixed delimiters count", mixedDelimiters.totalCount, 4);
eq("mixed delimiters kind", mixedDelimiters.kind, "list");

const bulletList = parseSubtaskImportText("- one\n* two\n+ three");
eq("bullet list kind", bulletList.kind, "list");
eq("bullet list strips marker", bulletList.items.map((i) => i.title), ["one", "two", "three"]);

const unicodeBulletList = parseSubtaskImportText("• one\n· two");
eq("unicode bullet list strips marker", unicodeBulletList.items.map((i) => i.title), ["one", "two"]);

const orderedList = parseSubtaskImportText("1. first\n2) second\n10. tenth");
eq("ordered list kind", orderedList.kind, "list");
eq("ordered list strips marker", orderedList.items.map((i) => i.title), ["first", "second", "tenth"]);

const commaBulletList = parseSubtaskImportText("1. milk, 2. eggs; 3. bread");
eq("comma/semicolon split strips per-item markers", commaBulletList.items.map((i) => i.title), ["milk", "eggs", "bread"]);

const plainProse = parseSubtaskImportText("line one\nline two\nline three");
eq("plain newline-only list stays plain", plainProse.kind, "plain");
eq("plain newline-only list keeps titles", plainProse.items.map((i) => i.title), ["line one", "line two", "line three"]);
eq("single-line comma text is detected as list", parseSubtaskImportText("hello, world").kind, "list");

eq("block title preserves delimiters and markers", parseSubtaskImportText("  - milk, eggs; bread  ").blockTitle, "- milk, eggs; bread");

const crlf = "[ ] one\r\n[x] two\r\n\r\n[ ] three\r\n";
const crlfParsed = parseSubtaskImportText(crlf);
eq("CRLF/blank lines parsed", crlfParsed.kind, "checklist");
eq("CRLF/blank lines count", crlfParsed.totalCount, 3);
eq("CRLF done mapping", crlfParsed.items.map((i) => i.done), [false, true, false]);

const single = "just one line";
const singleParsed = parseSubtaskImportText(single);
eq("single line is not bulk mode", singleParsed.kind, "single");
eq("single line total", singleParsed.totalCount, 1);

const singleChecklist = "- [ ] only one";
const singleChecklistParsed = parseSubtaskImportText(singleChecklist);
eq("single checklist line is not bulk mode", singleChecklistParsed.kind, "single");

const block = "  [ ] keep\n- [x] prefix\n\nlast line  ";
const blockParsed = parseSubtaskImportText(block);
eq("block title preserves original text CRLF-normalized outer trimmed", blockParsed.blockTitle, "[ ] keep\n- [x] prefix\n\nlast line");
eq("mixed checklist/non-checklist becomes list", blockParsed.kind, "list");

// ---- Import planning -------------------------------------------------------
const ownerPlan = planSubtaskImport(ownerParsed, 0);
eq("owner plan primary split all", ownerPlan.primary?.action, "split-all");
eq("owner plan primary label", ownerPlan.primary?.label, "Split into 19 subtasks");
eq("owner plan secondary keep block", ownerPlan.secondary?.action, "keep-block");
check("owner plan summary", ownerPlan.summary.includes("Checklist detected: 19 items, 0 done."));

const plainPlan = planSubtaskImport(plainProse, 0);
eq("plain multiline recommends keep block", plainPlan.primary?.action, "keep-block");
eq("plain multiline offers split", plainPlan.secondary?.action, "split-all");
check("plain multiline summary stays lines", plainPlan.summary.includes("Multiple lines detected: 3 lines."));

const listPlan = planSubtaskImport(commaList, 0);
eq("comma list recommends split", listPlan.primary?.action, "split-all");
eq("comma list offers keep block", listPlan.secondary?.action, "keep-block");
eq("comma list label", listPlan.primary?.label, "Split into 3 subtasks");
check("comma list summary", listPlan.summary.includes("List detected: 3 items."));
eq("list preview shows first items", listPlan.preview, "milk · eggs · bread");
check("checklist preview exists", ownerPlan.preview.startsWith("A1C9 Q14 · A1C9 Q15"));

const partialPlan = planSubtaskImport(ownerParsed, 40); // 10 slots left
eq("partial plan primary keep block when split exceeds slots", partialPlan.primary?.action, "keep-block");
eq("partial plan secondary partial split", partialPlan.secondary?.action, "split-partial");
eq("partial plan secondary label", partialPlan.secondary?.label, "Add first 10 subtasks (9 left out)");
check("partial plan summary mentions slots", partialPlan.summary.includes("10 slots available."));

const fullPlan = planSubtaskImport(ownerParsed, 50);
eq("no slots left no primary", fullPlan.primary, null);
eq("no slots left no secondary", fullPlan.secondary, null);
check("no slots left summary explains", fullPlan.summary.includes("No subtask slots left"));

const noSlotsLongBlock = planSubtaskImport({ ...ownerParsed, blockTitle: "x".repeat(4001) }, 50);
eq("no slots and long block gives no options", noSlotsLongBlock.primary, null);
eq("no slots and long block gives no secondary", noSlotsLongBlock.secondary, null);

const longBlockPlan = planSubtaskImport({ ...mixedParsed, blockTitle: "a".repeat(4001), items: mixedParsed.items, kind: "plain", totalCount: 3, doneCount: 0 }, 0);
eq("long block prefers split when valid", longBlockPlan.primary?.action, "split-all");
eq("long block hides keep block", longBlockPlan.secondary, null);
check("long block summary explains", longBlockPlan.summary.includes("4,000"));

const longItemPlan = planSubtaskImport({
  kind: "plain",
  totalCount: 2,
  doneCount: 0,
  blockTitle: "ok block",
  items: [{ title: "x".repeat(4001), done: false }, { title: "ok", done: false }]
}, 0);
eq("long split item keeps block only", longItemPlan.primary?.action, "keep-block");
eq("long split item no split secondary", longItemPlan.secondary, null);
check("long split item summary explains", longItemPlan.summary.includes("4,000"));

const longItemAndBlockPlan = planSubtaskImport({
  kind: "plain",
  totalCount: 2,
  doneCount: 0,
  blockTitle: "x".repeat(4001),
  items: [{ title: "x".repeat(4001), done: false }, { title: "ok", done: false }]
}, 0);
eq("long item and long block gives no options", longItemAndBlockPlan.primary, null);

eq("subtasks normalize preserves internal newlines", normalizeSubtasks([{ id: "s1", title: "line 1\nline 2", done: false }], () => "x")[0].title, "line 1\nline 2");
eq("subtasks normalize caps at 4000 chars", normalizeSubtasks([{ id: "s1", title: "x".repeat(5000), done: false }], () => "x")[0].title.length, MAX_SUBTASK_TITLE_LENGTH);
eq("subtasks normalize caps at 50 items", normalizeSubtasks(Array.from({ length: 60 }, (_, i) => ({ id: String(i), title: `t${i}`, done: false })), () => "x").length, MAX_SUBTASKS);

// ---- Progress normalization ------------------------------------------------
eq("progress invalid missing", normalizeTaskProgress(null), null);
eq("progress invalid total 0", normalizeTaskProgress({ unit: "pages", total: 0, done: 0 }), null);
eq("progress invalid negative total", normalizeTaskProgress({ unit: "pages", total: -1, done: 0 }), null);
eq("progress invalid total over max", normalizeTaskProgress({ unit: "pages", total: MAX_PROGRESS_TOTAL + 1, done: 0 }), null);
eq("progress invalid non-integer total", normalizeTaskProgress({ unit: "pages", total: 1.5, done: 0 }), null);
eq("progress normalizes valid", normalizeTaskProgress({ unit: " pages ", total: 300, done: 120 }), { unit: "pages", total: 300, done: 120 });
eq("progress default unit", normalizeTaskProgress({ unit: "   ", total: 10, done: 0 }), { unit: "items", total: 10, done: 0 });
eq("progress clamps done below 0", normalizeTaskProgress({ unit: "pages", total: 10, done: -5 }), { unit: "pages", total: 10, done: 0 });
eq("progress clamps done above total", normalizeTaskProgress({ unit: "pages", total: 10, done: 99 }), { unit: "pages", total: 10, done: 10 });

eq("percent 0", progressPercent({ unit: "pages", total: 300, done: 0 }), 0);
eq("percent 1/300 rounds to 1", progressPercent({ unit: "pages", total: 300, done: 1 }), 1);
eq("percent 299/300 rounds to 99", progressPercent({ unit: "pages", total: 300, done: 299 }), 99);
eq("percent 300/300 is 100", progressPercent({ unit: "pages", total: 300, done: 300 }), 100);
eq("percent invalid null", progressPercent(null), 0);
eq("progress summary label", progressSummaryLabel({ unit: "pages", total: 300, done: 120 }), "120 / 300 pages");

const base = { unit: "pages", total: 300, done: 120 };
eq("add positive", applyProgressUpdate(base, { mode: "add", amount: 30 }).progress, { unit: "pages", total: 300, done: 150 });
eq("add clamps to total", applyProgressUpdate(base, { mode: "add", amount: 999 }).progress, { unit: "pages", total: 300, done: 300 });
eq("add rejects zero", applyProgressUpdate(base, { mode: "add", amount: 0 }).invalid, true);
eq("add rejects negative", applyProgressUpdate(base, { mode: "add", amount: -1 }).invalid, true);
eq("add rejects decimal", applyProgressUpdate(base, { mode: "add", amount: 1.5 }).invalid, true);
eq("set value", applyProgressUpdate(base, { mode: "set", amount: 45 }).progress, { unit: "pages", total: 300, done: 45 });
eq("set allows 0", applyProgressUpdate(base, { mode: "set", amount: 0 }).progress, { unit: "pages", total: 300, done: 0 });
eq("set clamps above total", applyProgressUpdate(base, { mode: "set", amount: 999 }).progress, { unit: "pages", total: 300, done: 300 });
eq("set rejects negative", applyProgressUpdate(base, { mode: "set", amount: -1 }).invalid, true);
eq("set rejects decimal", applyProgressUpdate(base, { mode: "set", amount: 2.2 }).invalid, true);

return { passed, failed };
}
