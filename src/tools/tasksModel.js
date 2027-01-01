// Pure task-list helpers shared by the Tasks tool and its tests.
// Tasks are date-only: a due date is a local YYYY-MM-DD key, never a timestamp,
// so "today" cannot drift with the time of day or timezone.

export const TASK_BUCKETS = [
  { id: "overdue", label: "Overdue" },
  { id: "today", label: "Today" },
  { id: "upcoming", label: "Upcoming" },
  { id: "none", label: "No due date" },
  { id: "done", label: "Done" }
];

export function toDateKey(date = new Date()) {
  const value = date instanceof Date ? date : new Date(date);
  const pad = (part) => String(part).padStart(2, "0");
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

export function taskBucket(task, todayKey = toDateKey()) {
  if (task?.done) return "done";
  const dueDate = String(task?.dueDate || "");
  if (!dueDate) return "none";
  if (dueDate < todayKey) return "overdue";
  if (dueDate === todayKey) return "today";
  return "upcoming";
}

export function compareOpenTasks(a, b) {
  // Primary-pinned work sorts first, then existing due-date/created/title ordering.
  const aPrimary = a?.primary === true ? 0 : 1;
  const bPrimary = b?.primary === true ? 0 : 1;
  // Undated tasks sink to the bottom but keep creation order between themselves.
  const aDue = a?.dueDate || "9999-12-31";
  const bDue = b?.dueDate || "9999-12-31";
  return aPrimary - bPrimary
    || aDue.localeCompare(bDue)
    || (Number(a?.createdAt) || 0) - (Number(b?.createdAt) || 0)
    || String(a?.title || "").localeCompare(String(b?.title || ""), undefined, { sensitivity: "base" });
}

export function compareDoneTasks(a, b) {
  return (Number(b?.completedAt) || 0) - (Number(a?.completedAt) || 0)
    || (Number(b?.updatedAt) || 0) - (Number(a?.updatedAt) || 0);
}

export function groupTasks(tasks = [], { filter = "all", subject = "", todayKey = toDateKey() } = {}) {
  const visible = (tasks || []).filter((task) => {
    if (subject && task?.subject !== subject) return false;
    const later = isTaskLater(task, todayKey);
    if (filter === "open") return !task?.done && !later;
    if (filter === "focus") {
      if (task?.done || later) return false;
      const bucket = taskBucket(task, todayKey);
      return task?.primary === true || bucket === "today" || bucket === "overdue";
    }
    if (filter === "done") return !!task?.done;
    // "all" shows active work, with deferred tasks folded into their own Later section.
    return !later;
  });

  const buckets = new Map(TASK_BUCKETS.map((bucket) => [bucket.id, []]));
  for (const task of visible) {
    buckets.get(taskBucket(task, todayKey)).push(task);
  }
  for (const [id, list] of buckets) {
    list.sort(id === "done" ? compareDoneTasks : compareOpenTasks);
  }
  return TASK_BUCKETS
    .map((bucket) => ({ ...bucket, tasks: buckets.get(bucket.id) }))
    .filter((bucket) => bucket.tasks.length > 0);
}

export function formatDueLabel(dueDate, todayKey = toDateKey()) {
  if (!dueDate) return "";
  if (dueDate === todayKey) return "Today";
  const today = new Date(`${todayKey}T00:00:00`);
  const due = new Date(`${dueDate}T00:00:00`);
  const days = Math.round((due - today) / 86400000);
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  return due.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(due.getFullYear() === today.getFullYear() ? {} : { year: "numeric" })
  });
}

export function countOpenTasks(tasks = []) {
  return (tasks || []).filter((task) => !task?.done).length;
}

export function countOverdueTasks(tasks = [], todayKey = toDateKey()) {
  return (tasks || []).filter((task) => !task?.done && task?.dueDate && task.dueDate < todayKey).length;
}

export function normalizePrimary(value) {
  return value === true;
}

// ---- Later / triage --------------------------------------------------------
// A deferred task is intentionally out of sight until its return date. The
// fields are additive and optional on stored tasks: laterUntil is a local
// YYYY-MM-DD key, laterCount tracks repeated deferrals for backoff.

export const LATER_BACKOFF_DAYS = [7, 14, 30];

export function normalizeLaterUntil(value) {
  const raw = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return "";
  const [year, month, day] = raw.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return "";
  return raw;
}

export function normalizeLaterCount(value) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(999, n);
}

export function addDaysToDateKey(dateKey, days, fallbackDate = new Date()) {
  const base = normalizeLaterUntil(dateKey) || toDateKey(fallbackDate);
  const [year, month, day] = base.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + Math.floor(Number(days) || 0));
  return toDateKey(date);
}

export function laterBackoffDays(count) {
  const index = Math.min(LATER_BACKOFF_DAYS.length - 1, Math.max(0, normalizeLaterCount(count) - 1));
  return LATER_BACKOFF_DAYS[index];
}

export function formatLaterBackoff(days) {
  const n = Math.max(1, Math.floor(Number(days) || 7));
  if (n === 7) return "1 week";
  if (n === 14) return "2 weeks";
  if (n === 30 || n === 31) return "1 month";
  return n % 7 === 0 ? `${n / 7} weeks` : `${n} day${n === 1 ? "" : "s"}`;
}

// A due date always wins over Later: the task returns by its deadline so a
// long deferral can never hide a deadline that arrives sooner.
export function effectiveLaterUntil(task = {}) {
  const later = normalizeLaterUntil(task?.laterUntil);
  const due = normalizeLaterUntil(task?.dueDate);
  if (later && due) return later < due ? later : due;
  return later || due || "";
}

export function isTaskLater(task = {}, todayKey = toDateKey()) {
  if (!task || task.done === true) return false;
  if (!normalizeLaterUntil(task.laterUntil)) return false;
  const until = effectiveLaterUntil(task);
  if (!until) return false;
  const today = normalizeLaterUntil(todayKey) || toDateKey();
  return today < until;
}

export function deferTaskToLater(task = {}, todayKey = toDateKey()) {
  const count = normalizeLaterCount(task.laterCount) + 1;
  const days = laterBackoffDays(count);
  const today = normalizeLaterUntil(todayKey) || toDateKey();
  return {
    ...task,
    laterUntil: addDaysToDateKey(today, days),
    laterCount: count
  };
}

export function restoreTaskFromLater(task = {}) {
  return { ...task, laterUntil: "" };
}

export function countLaterTasks(tasks = [], todayKey = toDateKey()) {
  return (tasks || []).filter((task) => isTaskLater(task, todayKey)).length;
}

// Generic label helper kept for non-task/commitment consumers (e.g. mindmap node metadata).
export function importanceLabel(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "high") return "High";
  if (raw === "medium") return "Medium";
  if (raw === "low") return "Low";
  return "";
}

// ---- Responsibility metadata (effort / estimate) -------------------------
// Estimate is active minutes of work, not elapsed wall time. Optional; missing/
// invalid values normalize to "unset" so older records load cleanly.

// Effort level = cognitive demand (how hard), separate from priority and duration.
export function normalizeEffortLevel(value) {
  const raw = String(value || "").trim().toLowerCase();
  return raw === "low" || raw === "medium" || raw === "high" ? raw : "";
}

export function effortLevelLabel(value) {
  const normalized = normalizeEffortLevel(value);
  if (normalized === "high") return "High effort";
  if (normalized === "medium") return "Medium effort";
  if (normalized === "low") return "Low effort";
  return "";
}

export function normalizeEstimateMinutes(value) {
  if (value === "" || value === null || value === undefined) return 0;
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n;
}

export function formatEstimateMinutes(value) {
  const minutes = normalizeEstimateMinutes(value);
  if (!minutes) return "";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

// ---- Notes and links (optional, shared responsibility metadata) -----------

export const MAX_NOTES_LENGTH = 4000;
export const MAX_LINKS = 10;

export function normalizeNotes(value) {
  const text = String(value ?? "").replace(/\r\n?/g, "\n").trim();
  if (!text) return "";
  return text.length > MAX_NOTES_LENGTH ? text.slice(0, MAX_NOTES_LENGTH) : text;
}

export function normalizeLinkUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  let url;
  try {
    url = new URL(raw);
  } catch {
    return "";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "";
  return url.toString();
}

export function linkHostname(url) {
  const safe = normalizeLinkUrl(url);
  if (!safe) return "";
  try {
    return new URL(safe).hostname.replace(/^www\./i, "");
  } catch {
    return safe;
  }
}

export function normalizeLinks(value, createId = () => "") {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const url = normalizeLinkUrl(item.url);
    if (!url) continue;
    const idRaw = String(item.id || "").trim();
    const id = idRaw || String(createId() || "").trim();
    const label = String(item.label || "").trim() || linkHostname(url) || url;
    out.push({ id, label, url });
    if (out.length >= MAX_LINKS) break;
  }
  return out;
}

// ---- Subtasks (one-off tasks only) ----------------------------------------

export const MAX_SUBTASKS = 50;
export const MAX_SUBTASK_TITLE_LENGTH = 4000;

export function normalizeSubtaskTitle(value) {
  return String(value ?? "").replace(/\r\n?/g, "\n").trim();
}

export function normalizeSubtasks(value, createId = () => "") {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const title = normalizeSubtaskTitle(item.title).slice(0, MAX_SUBTASK_TITLE_LENGTH);
    if (!title) continue;
    const id = String(item.id || "").trim() || String(createId() || "").trim();
    const done = item.done === true;
    const completedAt = done ? (Number(item.completedAt) || Date.now()) : null;
    out.push({ id, title, done, completedAt });
    if (out.length >= MAX_SUBTASKS) break;
  }
  return out;
}

export function subtaskProgress(subtasks = []) {
  const list = Array.isArray(subtasks) ? subtasks : [];
  const total = list.length;
  const done = list.filter((item) => item && item.done === true).length;
  return { done, total, label: total ? `${done}/${total} done` : "" };
}

export function nextIncompleteSubtask(subtasks = []) {
  const list = Array.isArray(subtasks) ? subtasks : [];
  return list.find((item) => item && item.done !== true) || null;
}

export function toggleSubtaskInList(subtasks = [], subtaskId, now = Date.now()) {
  const id = String(subtaskId || "");
  if (!id) return Array.isArray(subtasks) ? subtasks : [];
  return (Array.isArray(subtasks) ? subtasks : []).map((item) => {
    if (!item || item.id !== id) return item;
    const done = !item.done;
    return { ...item, done, completedAt: done ? (Number(now) || Date.now()) : null };
  });
}

const LIST_MARKER_RE = /^(?:[-*+•·]|\d+[.)])\s+/;
const CHECKLIST_ITEM_RE = /^(?:(?:[-*+•·]|\d+[.)])\s+)?\[([ xX])\](?:\s+(.*))?$/;

function parseSubtaskImportItem(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const checkbox = text.match(CHECKLIST_ITEM_RE);
  if (checkbox) {
    return {
      title: String(checkbox[2] || "").trim(),
      done: checkbox[1].toLowerCase() === "x",
      checklist: true,
      marked: true
    };
  }
  const marker = text.match(LIST_MARKER_RE);
  if (marker) {
    return {
      title: text.slice(marker[0].length).trim(),
      done: false,
      checklist: false,
      marked: true
    };
  }
  return { title: text, done: false, checklist: false, marked: false };
}

export function parseSubtaskImportText(rawText) {
  const text = String(rawText ?? "").replace(/\r\n?/g, "\n");
  const blockTitle = text.trim();
  const rawItems = [];
  let usedDelimiter = false;
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/[;,]/);
    if (parts.length > 1) usedDelimiter = true;
    for (const part of parts) {
      const item = parseSubtaskImportItem(part);
      if (item) rawItems.push(item);
    }
  }

  if (rawItems.length <= 1) {
    return { kind: "single", totalCount: rawItems.length, doneCount: 0, items: [], blockTitle };
  }

  const items = rawItems.map((item) => ({ title: item.title, done: item.done }));
  const doneCount = items.filter((item) => item.done).length;
  const allChecklist = rawItems.every((item) => item.checklist);
  const anyMarked = rawItems.some((item) => item.marked);
  const isStructuredList = usedDelimiter || anyMarked;
  const kind = allChecklist ? "checklist" : (isStructuredList ? "list" : "plain");

  return {
    kind,
    totalCount: items.length,
    doneCount,
    items,
    blockTitle
  };
}

function subtaskImportTitleTooLong(title) {
  return normalizeSubtaskTitle(title).length > MAX_SUBTASK_TITLE_LENGTH;
}

export function planSubtaskImport(parsed, currentCount = 0) {
  const kind = parsed?.kind === "checklist" ? "checklist" : (parsed?.kind === "list" ? "list" : "plain");
  const items = Array.isArray(parsed?.items) ? parsed.items : [];
  const total = Math.max(0, Number(parsed?.totalCount) || items.length);
  const doneCount = Math.max(0, Number(parsed?.doneCount) || 0);
  const rawBlockTitle = String(parsed?.blockTitle ?? "").replace(/\r\n?/g, "\n").trim();
  const remaining = Math.max(0, MAX_SUBTASKS - Math.max(0, Math.floor(Number(currentCount) || 0)));

  const blockTooLong = rawBlockTitle.length > MAX_SUBTASK_TITLE_LENGTH;
  const blockEmpty = rawBlockTitle.length === 0;
  const blockValid = !blockEmpty && !blockTooLong && remaining >= 1;
  const splitItemTooLong = items.some((item) => subtaskImportTitleTooLong(item?.title ?? ""));
  const splitHasEmptyTitle = items.some((item) => !normalizeSubtaskTitle(item?.title ?? ""));
  const allFit = total > 0 && total <= remaining;
  const noneFit = remaining <= 0;
  const partialFit = !noneFit && !allFit && remaining > 0;
  const splitAllValid = allFit && !splitItemTooLong && !splitHasEmptyTitle;
  const splitPartialCount = partialFit ? remaining : 0;
  const splitPartialValid = splitPartialCount > 0
    && !items.slice(0, splitPartialCount).some((item) => subtaskImportTitleTooLong(item?.title ?? "") || !normalizeSubtaskTitle(item?.title ?? ""));

  const summaryParts = [];
  if (kind === "checklist") {
    summaryParts.push(`Checklist detected: ${total} items, ${doneCount} done.`);
  } else if (kind === "list") {
    summaryParts.push(`List detected: ${total} items${doneCount ? `, ${doneCount} done` : ""}.`);
  } else {
    summaryParts.push(`Multiple lines detected: ${total} lines.`);
  }
  if (noneFit) summaryParts.push(`No subtask slots left (${MAX_SUBTASKS} max).`);
  else if (partialFit) summaryParts.push(`${remaining} slot${remaining === 1 ? "" : "s"} available.`);
  if (blockTooLong) summaryParts.push(`Block is over ${MAX_SUBTASK_TITLE_LENGTH.toLocaleString()} characters.`);
  if (splitItemTooLong) summaryParts.push(`Some split items are over ${MAX_SUBTASK_TITLE_LENGTH.toLocaleString()} characters.`);

  const makeOption = (opt) => ({ disabled: false, reason: "", ...opt });
  const splitAllOption = makeOption({ id: "split-all", action: "split-all", label: `Split into ${total} subtasks`, count: total });
  const keepBlockOption = makeOption({ id: "keep-block", action: "keep-block", label: "Keep as one block", count: 1 });
  const splitPartialOption = makeOption({ id: "split-partial", action: "split-partial", label: `Add first ${splitPartialCount} subtasks (${total - splitPartialCount} left out)`, count: splitPartialCount });

  if (!splitAllValid) {
    splitAllOption.disabled = true;
    if (noneFit) splitAllOption.reason = "No subtask slots left.";
    else if (partialFit) splitAllOption.reason = "Not enough subtask slots.";
    else if (splitItemTooLong) splitAllOption.reason = "An item is too long.";
    else if (splitHasEmptyTitle) splitAllOption.reason = "An item is empty.";
    else splitAllOption.reason = "Cannot split these lines.";
  }
  if (!blockValid) {
    keepBlockOption.disabled = true;
    if (blockTooLong) keepBlockOption.reason = "Block is too long.";
    else if (blockEmpty) keepBlockOption.reason = "Block is empty.";
    else keepBlockOption.reason = "No subtask slots left.";
  }
  if (!splitPartialValid) {
    splitPartialOption.disabled = true;
    if (splitPartialCount <= 0) splitPartialOption.reason = "No subtask slots left.";
    else splitPartialOption.reason = "Some items are too long.";
  }

  let primary = null;
  let secondary = null;

  if (kind === "checklist" || kind === "list") {
    if (allFit) { primary = splitAllOption; secondary = keepBlockOption; }
    else { primary = blockValid ? keepBlockOption : (splitPartialValid ? splitPartialOption : null); secondary = (primary?.id === "keep-block" && splitPartialValid) ? splitPartialOption : null; }
  } else {
    if (allFit) { primary = keepBlockOption; secondary = splitAllOption; }
    else { primary = blockValid ? keepBlockOption : (splitPartialValid ? splitPartialOption : null); secondary = (primary?.id === "keep-block" && splitPartialValid) ? splitPartialOption : null; }
  }

  if (blockTooLong) {
    if (splitAllValid) { primary = splitAllOption; secondary = null; }
    else if (splitPartialValid) { primary = splitPartialOption; secondary = null; }
    else { primary = null; secondary = null; }
  }
  if (splitItemTooLong && !blockTooLong) {
    if (blockValid) { primary = keepBlockOption; secondary = null; }
    else { primary = null; secondary = null; }
  }
  if (noneFit && blockTooLong) { primary = null; secondary = null; }
  if (noneFit && !blockTooLong) { primary = blockValid ? keepBlockOption : null; secondary = null; }

  if (primary?.disabled) primary = null;
  if (secondary?.disabled) secondary = null;
  if (primary && secondary && primary.id === secondary.id) secondary = null;

  const previewTitles = items.slice(0, 4).map((item) => {
    const oneLine = normalizeSubtaskTitle(item?.title ?? "").replace(/\s+/g, " ");
    return oneLine.length > 60 ? `${oneLine.slice(0, 57)}...` : oneLine;
  });
  const previewExtra = Math.max(0, items.length - previewTitles.length);
  const preview = previewTitles.length
    ? `${previewTitles.join(" · ")}${previewExtra ? ` · +${previewExtra} more` : ""}`
    : "";

  return {
    kind,
    totalCount: total,
    doneCount,
    remaining,
    blockTitle: rawBlockTitle,
    items,
    preview,
    summary: summaryParts.join(" "),
    primary,
    secondary
  };
}

// ---- Repeated progress (one-off tasks only) -------------------------------

export const MAX_PROGRESS_UNIT_LENGTH = 24;
export const MAX_PROGRESS_TOTAL = 1000000;

export function normalizeProgressUnit(value) {
  const raw = String(value ?? "").trim().slice(0, MAX_PROGRESS_UNIT_LENGTH);
  return raw || "items";
}

export function normalizeTaskProgress(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const totalRaw = Number(value.total);
  if (!Number.isFinite(totalRaw) || !Object.is(totalRaw, Math.trunc(totalRaw))) return null;
  const total = Math.trunc(totalRaw);
  if (total < 1 || total > MAX_PROGRESS_TOTAL) return null;
  const doneRaw = Number(value.done);
  const done = Number.isFinite(doneRaw) && Object.is(doneRaw, Math.trunc(doneRaw))
    ? Math.min(total, Math.max(0, Math.trunc(doneRaw)))
    : (Number.isFinite(doneRaw) ? Math.min(total, Math.max(0, Math.floor(doneRaw))) : 0);
  return {
    unit: normalizeProgressUnit(value.unit),
    total,
    done
  };
}

export function progressPercent(progress) {
  const p = normalizeTaskProgress(progress);
  if (!p) return 0;
  if (p.done <= 0) return 0;
  if (p.done >= p.total) return 100;
  return Math.min(99, Math.max(1, Math.round((p.done / p.total) * 100)));
}

export function progressSummaryLabel(progress) {
  const p = normalizeTaskProgress(progress);
  if (!p) return "";
  return `${p.done} / ${p.total} ${p.unit}`;
}

export function applyProgressUpdate(progress, { mode = "add", amount = 0 } = {}) {
  const p = normalizeTaskProgress(progress);
  if (!p) return { progress: null, changed: false, invalid: true, reason: "No progress target." };
  const raw = Number(amount);
  if (!Number.isFinite(raw) || !Object.is(raw, Math.trunc(raw))) {
    return { progress: p, changed: false, invalid: true, reason: "Enter a whole number." };
  }
  const value = Math.trunc(raw);
  if (mode === "set") {
    if (value < 0) return { progress: p, changed: false, invalid: true, reason: "Enter 0 or more." };
    const nextDone = Math.min(p.total, Math.max(0, value));
    return { progress: { ...p, done: nextDone }, changed: nextDone !== p.done, invalid: false, reason: "" };
  }
  // add
  if (value < 1) return { progress: p, changed: false, invalid: true, reason: "Enter a positive whole number." };
  const nextDone = Math.min(p.total, Math.max(0, p.done + value));
  return { progress: { ...p, done: nextDone }, changed: nextDone !== p.done, invalid: false, reason: "" };
}

// ---- Actual time tracking (timer-logged) ----------------------------------

export const MAX_TIME_ENTRIES = 200;

export function normalizeTimeEntry(value, createId = () => "", fallbackDateKey = "") {
  if (!value || typeof value !== "object") return null;
  const minutes = Math.max(0, Math.floor(Number(value.minutes) || 0));
  if (minutes < 1) return null;
  const timestampOf = (raw) => {
    if (raw === null || raw === undefined || raw === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.round(n) : null;
  };
  const startedAt = timestampOf(value.startedAt);
  const endedAt = timestampOf(value.endedAt);
  let dateKey = normalizeLocalDateKey(value.dateKey);
  if (!dateKey && Number.isFinite(startedAt)) dateKey = toDateKey(startedAt);
  if (!dateKey && Number.isFinite(endedAt)) dateKey = toDateKey(endedAt);
  if (!dateKey) dateKey = normalizeLocalDateKey(fallbackDateKey) || toDateKey();
  const sourceRaw = String(value.source || "").trim().toLowerCase();
  const source = sourceRaw === "scheduler" ? "scheduler" : "timer";
  const id = String(value.id || "").trim() || String(createId() || "").trim();
  const entry = { id, minutes, startedAt, endedAt, dateKey, source };
  if (source === "scheduler") {
    const schedulerBlockId = String(value.schedulerBlockId || "").trim();
    if (schedulerBlockId) entry.schedulerBlockId = schedulerBlockId;
  }
  const subtaskId = String(value.subtaskId || "").trim();
  if (subtaskId) {
    entry.subtaskId = subtaskId;
    const subtaskTitle = String(value.subtaskTitle || "").replace(/\s+/g, " ").trim().slice(0, 200);
    if (subtaskTitle) entry.subtaskTitle = subtaskTitle;
  }
  return entry;
}

export function normalizeTimeEntries(value, createId = () => "", fallbackDateKey = "") {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  for (const item of list) {
    const entry = normalizeTimeEntry(item, createId, fallbackDateKey);
    if (!entry) continue;
    out.push(entry);
    if (out.length >= MAX_TIME_ENTRIES) break;
  }
  return out;
}

export function totalTrackedMinutes(entries = []) {
  const list = Array.isArray(entries) ? entries : [];
  let total = 0;
  for (const item of list) {
    const minutes = Math.max(0, Math.floor(Number(item?.minutes) || 0));
    if (minutes >= 1) total += minutes;
  }
  return total;
}

export function formatTrackedMinutes(value) {
  const minutes = Math.max(0, Math.floor(Number(value) || 0));
  if (minutes < 1) return "";
  if (minutes < 60) return `${minutes} min tracked`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m tracked` : `${hours}h tracked`;
}

export const DEFAULT_ESTIMATE_SUGGESTION_SESSIONS = 2;

export function suggestedEstimateMinutes(entries = [], { maxSamples = 10 } = {}) {
  const valid = (Array.isArray(entries) ? entries : [])
    .map((item) => Math.max(0, Math.floor(Number(item?.minutes) || 0)))
    .filter((m) => m >= 1);
  if (!valid.length) return { minutes: 0, count: 0 };
  const cap = Math.max(1, Math.floor(Number(maxSamples) || 10));
  const sample = valid.slice(-cap);
  const avg = sample.reduce((sum, m) => sum + m, 0) / sample.length;
  return { minutes: Math.max(1, Math.round(avg)), count: sample.length };
}

// Only surface a learned estimate when the user did not set one themselves.
// A single session is too noisy to call a usual amount, so wait for a couple.
export function estimateSuggestionForRecord(record = {}, {
  maxSamples = 10,
  minSessions = DEFAULT_ESTIMATE_SUGGESTION_SESSIONS
} = {}) {
  if (normalizeEstimateMinutes(record?.estimateMinutes) > 0) return { minutes: 0, count: 0 };
  const summary = suggestedEstimateMinutes(record?.timeEntries, { maxSamples });
  const minimum = Math.max(1, Math.floor(Number(minSessions) || DEFAULT_ESTIMATE_SUGGESTION_SESSIONS));
  return summary.count >= minimum ? summary : { minutes: 0, count: 0 };
}

export function formatEstimateSuggestion(summary = {}) {
  const minutes = Math.max(0, Math.floor(Number(summary?.minutes) || 0));
  const count = Math.max(0, Math.floor(Number(summary?.count) || 0));
  if (!minutes || !count) return "";
  const label = count === 1 ? "1 session" : `${count} sessions`;
  return `Usually about ${minutes} min (${label})`;
}

export function addTimeEntry(entries = [], entry = {}, createId = () => "", fallbackDateKey = "") {
  const normalized = normalizeTimeEntry(entry, createId, fallbackDateKey);
  const base = normalizeTimeEntries(entries, createId, fallbackDateKey);
  if (!normalized) return base;
  if (normalized.id && base.some((item) => item.id === normalized.id)) return base;
  const next = [...base, normalized];
  return next.length > MAX_TIME_ENTRIES ? next.slice(next.length - MAX_TIME_ENTRIES) : next;
}

// ---- Fixed time slots (local wall-clock) -----------------------------------
// A fixed slot is a commitment to be somewhere / do something at a specific
// local time. It is separate from deadline (when due), estimateMinutes (how
// long the work takes) and importance. Values are local wall-clock strings and
// must never be converted through UTC/toISOString.

export function normalizeLocalDateKey(value) {
  const raw = String(value || "").trim();
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (!match) return "";
  const [year, month, day] = match[1].split("-").map(Number);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) return "";
  return match[1];
}

export function normalizeLocalDateTime(value) {
  const raw = String(value || "").trim();
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/);
  if (!match) return "";
  const [, date, hh, mm] = match;
  const hour = Number(hh);
  const minute = Number(mm);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return "";
  const dateKey = normalizeLocalDateKey(date);
  if (!dateKey) return "";
  return `${dateKey}T${hh}:${mm}`;
}

export function normalizeLocalTime(value) {
  const raw = String(value || "").trim();
  const match = raw.match(/^(\d{2}):(\d{2})$/);
  if (!match) return "";
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return "";
  return `${match[1]}:${match[2]}`;
}

// Flexible one-off fixed slot. Any anchored combination is allowed:
// start only, end only, both; date-only or date+time.
// Rules: time requires its date; if both ends are set, end must be after start.
export function normalizeTaskFixedSlot(record = {}) {
  const hasNew = ["fixedStartDate", "fixedStartTime", "fixedEndDate", "fixedEndTime"]
    .some((key) => record?.[key] !== undefined);

  let startDate = normalizeLocalDateKey(record?.fixedStartDate);
  let startTime = normalizeLocalTime(record?.fixedStartTime);
  let endDate = normalizeLocalDateKey(record?.fixedEndDate);
  let endTime = normalizeLocalTime(record?.fixedEndTime);

  // Backward compat: old fixedStart/fixedEnd "YYYY-MM-DDTHH:mm".
  if (!hasNew) {
    const oldStart = normalizeLocalDateTime(record?.fixedStart);
    const oldEnd = normalizeLocalDateTime(record?.fixedEnd);
    if (oldStart) { startDate = oldStart.slice(0, 10); startTime = oldStart.slice(11, 16); }
    if (oldEnd) { endDate = oldEnd.slice(0, 10); endTime = oldEnd.slice(11, 16); }
  }

  if (!startDate) startTime = "";
  if (!endDate) endTime = "";

  if (startDate && endDate) {
    if (startTime && endTime) {
      if (`${endDate}T${endTime}` <= `${startDate}T${startTime}`) {
        endDate = ""; endTime = "";
      }
    } else if (endDate < startDate) {
      endDate = ""; endTime = "";
    }
  }

  return { fixedStartDate: startDate, fixedStartTime: startTime, fixedEndDate: endDate, fixedEndTime: endTime };
}

// Backward-compat alias for old call sites.
export function normalizeFixedSlot(start, end) {
  const slot = normalizeTaskFixedSlot({ fixedStart: start, fixedEnd: end });
  const fixedStart = (slot.fixedStartDate && slot.fixedStartTime) ? `${slot.fixedStartDate}T${slot.fixedStartTime}` : "";
  const fixedEnd = (slot.fixedEndDate && slot.fixedEndTime) ? `${slot.fixedEndDate}T${slot.fixedEndTime}` : "";
  return { fixedStart, fixedEnd };
}

export function normalizeFixedTimeRange(start, end) {
  const startTime = normalizeLocalTime(start);
  const endTime = normalizeLocalTime(end);
  if (!startTime && !endTime) return { startTime: "", endTime: "" };
  // allow one side only (anchored by recurrence dates)
  if (startTime && endTime && endTime <= startTime) return { startTime: "", endTime: "" };
  return { startTime, endTime };
}

function formatDateLabel(dateKey, todayKey = toDateKey()) {
  const key = normalizeLocalDateKey(dateKey);
  if (!key) return "";
  const day = new Date(`${key}T00:00:00`);
  const today = new Date(`${normalizeLocalDateKey(todayKey) || toDateKey()}T00:00:00`);
  const sameYear = day.getFullYear() === today.getFullYear();
  return day.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" })
  });
}

export function formatTaskFixedSlotLabel(slotOrStart, maybeEnd, maybeTodayKey = toDateKey()) {
  // Backward compat: (fixedStart, fixedEnd, todayKey)
  let slot;
  let todayKey = maybeTodayKey;
  if (slotOrStart && typeof slotOrStart === "object" && !Array.isArray(slotOrStart)) {
    slot = normalizeTaskFixedSlot(slotOrStart);
    todayKey = typeof maybeEnd === "string" ? maybeEnd : toDateKey();
  } else {
    slot = normalizeTaskFixedSlot({ fixedStart: slotOrStart, fixedEnd: maybeEnd });
  }
  const { fixedStartDate, fixedStartTime, fixedEndDate, fixedEndTime } = slot;
  if (!fixedStartDate && !fixedEndDate) return "";

  const startDateLabel = formatDateLabel(fixedStartDate, todayKey);
  const endDateLabel = formatDateLabel(fixedEndDate, todayKey);
  const start = [startDateLabel, fixedStartTime].filter(Boolean).join(" ");
  const end = [endDateLabel, fixedEndTime].filter(Boolean).join(" ");

  if (start && end) {
    if (fixedStartDate && fixedStartDate === fixedEndDate) {
      if (fixedStartTime && fixedEndTime) return `${startDateLabel} ${fixedStartTime}–${fixedEndTime}`;
      if (fixedStartTime) return `${startDateLabel} ${fixedStartTime}`;
      if (fixedEndTime) return `${startDateLabel} until ${fixedEndTime}`;
      return startDateLabel;
    }
    return `${start} → ${end}`;
  }
  if (start) return fixedStartTime ? start : `${start} (start)`;
  if (end) return fixedEndTime ? `Until ${end}` : `Until ${endDateLabel}`;
  return "";
}

// Backward-compat alias.
export function formatFixedSlotLabel(fixedStart, fixedEnd, todayKey = toDateKey()) {
  return formatTaskFixedSlotLabel({ fixedStart, fixedEnd }, todayKey);
}

export function formatFixedTimeRangeLabel(startTime, endTime) {
  const range = normalizeFixedTimeRange(startTime, endTime);
  if (range.startTime && range.endTime) return `${range.startTime}–${range.endTime}`;
  if (range.startTime) return `From ${range.startTime}`;
  if (range.endTime) return `Until ${range.endTime}`;
  return "";
}
