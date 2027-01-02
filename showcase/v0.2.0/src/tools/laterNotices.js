// One system-message notification when a deferred task returns from Later.
// Kept in localStorage so switching tools or reloading the page does not nag.
import { pushSystemMessage } from "../systemMessages.js";
import {
  effectiveLaterUntil,
  isTaskLater,
  normalizeLaterUntil
} from "./tasksModel.js";

const NOTIFIED_KEY = "neuronet:later-return-notified:v1";

function readMap() {
  try {
    const raw = localStorage.getItem(NOTIFIED_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeMap(map) {
  try {
    localStorage.setItem(NOTIFIED_KEY, JSON.stringify(map));
  } catch {
    // Notification memory is best-effort; a blocked storage area must not break tasks.
  }
}

export function maybeNotifyReturnedLaterTasks(tasks = [], todayKey = "") {
  const list = Array.isArray(tasks) ? tasks : [];
  const map = readMap();
  let changed = false;
  const liveIds = new Set();
  for (const task of list) {
    if (!task || !task.id) continue;
    liveIds.add(String(task.id));
    const laterUntil = normalizeLaterUntil(task.laterUntil);
    if (!laterUntil || task.done === true) continue;
    if (isTaskLater(task, todayKey)) continue;
    const marker = `${laterUntil}|${effectiveLaterUntil(task)}|${String(task.dueDate || "")}`;
    if (map[task.id] === marker) continue;
    map[task.id] = marker;
    changed = true;
    const title = String(task.title || "Untitled task").trim() || "Untitled task";
    const count = Math.max(0, Math.floor(Number(task.laterCount) || 0));
    const deferred = count > 1 ? ` after ${count} deferrals` : "";
    pushSystemMessage({
      text: `"${title}" is back from Later${deferred}.`,
      dedupeKey: `later-return-${task.id}-${marker}`,
      tone: "info",
      ttlMs: 12000,
      action: {
        label: "Open Tasks",
        onClick: () => { window.__neuronetOpenTool?.("tasks"); }
      }
    });
  }
  for (const id of Object.keys(map)) {
    if (!liveIds.has(id)) {
      delete map[id];
      changed = true;
    }
  }
  if (changed) writeMap(map);
}
