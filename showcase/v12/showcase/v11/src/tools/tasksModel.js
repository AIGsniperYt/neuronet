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
  // Undated tasks sink to the bottom but keep creation order between themselves.
  const aDue = a?.dueDate || "9999-12-31";
  const bDue = b?.dueDate || "9999-12-31";
  return aDue.localeCompare(bDue)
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
    if (filter === "open") return !task?.done;
    if (filter === "done") return !!task?.done;
    return true;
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

// ---- Responsibility metadata (importance / effort) -------------------------
// Importance is a stable judgement, separate from urgency (which comes from the
// due date). Estimate is active minutes of work, not elapsed wall time. Both are
// optional; missing/invalid values normalize to "unset" so older records load.

export const IMPORTANCE_OPTIONS = [
  { value: "", label: "No importance" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" }
];

export function normalizeImportance(value) {
  const raw = String(value || "").trim().toLowerCase();
  return raw === "low" || raw === "medium" || raw === "high" ? raw : "";
}

export function importanceLabel(value) {
  const normalized = normalizeImportance(value);
  if (normalized === "high") return "High";
  if (normalized === "medium") return "Medium";
  if (normalized === "low") return "Low";
  return "";
}

// Effort level = cognitive demand (how hard), separate from importance and duration.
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

export function normalizeSubtasks(value, createId = () => "") {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const title = String(item.title || "").trim();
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

export function toggleSubtaskInList(subtasks = [], subtaskId, now = Date.now()) {
  const id = String(subtaskId || "");
  if (!id) return Array.isArray(subtasks) ? subtasks : [];
  return (Array.isArray(subtasks) ? subtasks : []).map((item) => {
    if (!item || item.id !== id) return item;
    const done = !item.done;
    return { ...item, done, completedAt: done ? (Number(now) || Date.now()) : null };
  });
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
  const source = "timer";
  const id = String(value.id || "").trim() || String(createId() || "").trim();
  return { id, minutes, startedAt, endedAt, dateKey, source };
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
