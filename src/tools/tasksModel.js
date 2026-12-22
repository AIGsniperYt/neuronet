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

// ---- Fixed time slots (local wall-clock) -----------------------------------
// A fixed slot is a commitment to be somewhere / do something at a specific
// local time. It is separate from deadline (when due), estimateMinutes (how
// long the work takes) and importance. Values are local wall-clock strings and
// must never be converted through UTC/toISOString.

export function normalizeLocalDateTime(value) {
  const raw = String(value || "").trim();
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/);
  if (!match) return "";
  const [, date, hh, mm] = match;
  const hour = Number(hh);
  const minute = Number(mm);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return "";
  const [year, month, day] = date.split("-").map(Number);
  const dt = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day || dt.getHours() !== hour || dt.getMinutes() !== minute) {
    return "";
  }
  return `${date}T${hh}:${mm}`;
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

export function normalizeFixedSlot(start, end) {
  const fixedStart = normalizeLocalDateTime(start);
  const fixedEnd = normalizeLocalDateTime(end);
  if (!fixedStart || !fixedEnd) return { fixedStart: "", fixedEnd: "" };
  if (fixedStart.slice(0, 10) !== fixedEnd.slice(0, 10)) return { fixedStart: "", fixedEnd: "" };
  if (fixedEnd.slice(11, 16) <= fixedStart.slice(11, 16)) return { fixedStart: "", fixedEnd: "" };
  return { fixedStart, fixedEnd };
}

export function normalizeFixedTimeRange(start, end) {
  const startTime = normalizeLocalTime(start);
  const endTime = normalizeLocalTime(end);
  if (!startTime || !endTime) return { startTime: "", endTime: "" };
  if (endTime <= startTime) return { startTime: "", endTime: "" };
  return { startTime, endTime };
}

export function formatFixedSlotLabel(fixedStart, fixedEnd, todayKey = toDateKey()) {
  const slot = normalizeFixedSlot(fixedStart, fixedEnd);
  if (!slot.fixedStart) return "";
  const date = slot.fixedStart.slice(0, 10);
  const startTime = slot.fixedStart.slice(11, 16);
  const endTime = slot.fixedEnd.slice(11, 16);
  const day = new Date(`${date}T00:00:00`);
  const today = new Date(`${todayKey}T00:00:00`);
  const sameYear = day.getFullYear() === today.getFullYear();
  const dateLabel = day.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" })
  });
  return `${dateLabel} ${startTime}–${endTime}`;
}

export function formatFixedTimeRangeLabel(startTime, endTime) {
  const range = normalizeFixedTimeRange(startTime, endTime);
  if (!range.startTime) return "";
  return `${range.startTime}–${range.endTime}`;
}
