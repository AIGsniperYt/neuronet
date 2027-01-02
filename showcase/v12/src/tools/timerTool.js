// Timer tool: the full-screen view over the shared timer store. The sidebar
// layout is owned by the shell controller, so choosing a mode here behaves the
// same as choosing it from the dock.
import {
  TIMER_MAX_MINUTES,
  TIMER_PRESETS,
  displayMsOf,
  formatClock,
  formatDuration,
  normalizeMinutes,
  progressOf,
  timerPhaseLabel,
  timerPrimaryLabel
} from "../timerEngine.js";
import { playTimerChime, primeTimerSound } from "../timerSound.js";
import {
  applyProgressUpdate,
  formatTrackedMinutes,
  nextIncompleteSubtask,
  normalizeSubtasks,
  normalizeTaskProgress,
  progressSummaryLabel,
  subtaskProgress,
  totalTrackedMinutes
} from "./tasksModel.js";
import { buildTaskMaintenanceEvent } from "./topicMaintenance.js";

const QUICK_MINUTES = [5, 10, 15, 25, 50];

function statusLine(state) {
  if (state.mode === "stopwatch") {
    if (state.status === "running") return "Counting up — no deadline";
    if (state.status === "paused") return "Stopwatch paused";
    return "Ready to count up";
  }
  if (state.status === "finished") {
    if (state.mode === "countdown") return "Time's up";
    if (state.phase === "focus") {
      const preset = TIMER_PRESETS.find((item) => item.id === state.presetId);
      const isLong = (preset?.rounds || 0) > 0 && state.cycleCount >= preset.rounds;
      return isLong ? "Focus complete — long break ready" : "Focus complete — break ready";
    }
    return "Break complete — focus ready";
  }
  if (state.status === "paused") return "Paused";
  if (state.status === "running") return state.phase === "break" ? "Break in progress" : "In progress";
  return "Ready";
}

export function initTimerTool({ store, onMinimise, getAllTasks, addTask, getAllTopics, onTopicActivity }) {
  const tool = document.getElementById("timerTool");
  if (!tool) return;

  const ring = document.getElementById("timerRing");
  const ringArc = document.getElementById("timerRingArc");
  const RING_CIRCUMFERENCE = 2 * Math.PI * 47;
  const phaseEl = document.getElementById("timerPhase");
  const clockEl = document.getElementById("timerClock");
  const statusEl = document.getElementById("timerStatus");
  const focusLabelEl = document.getElementById("timerFocusLabel");
  const labelInput = document.getElementById("timerLabelInput");
  const linkedEl = document.getElementById("timerLinked");
  const linkedTitleEl = document.getElementById("timerLinkedTitle");
  const linkedClearBtn = document.getElementById("timerLinkedClear");
  const linkedTaskEl = document.getElementById("timerLinkedTask");
  const linkedTaskProgressEl = document.getElementById("timerLinkedTaskProgress");
  const linkedTaskStatusEl = document.getElementById("timerLinkedTaskStatus");
  const linkedMinusBtn = document.getElementById("timerLinkedMinus");
  const linkedPlusBtn = document.getElementById("timerLinkedPlus");
  const linkedDoneBtn = document.getElementById("timerLinkedDone");
  const presetsEl = document.getElementById("timerPresets");
  const customEl = document.getElementById("timerCustom");
  const chipsEl = document.getElementById("timerChips");
  const minutesInput = document.getElementById("timerMinutes");
  const primaryBtn = document.getElementById("timerPrimary");
  const resetBtn = document.getElementById("timerReset");
  const finishBtn = document.getElementById("timerFinish");
  const cycleEl = document.getElementById("timerCycle");
  const metaEl = document.getElementById("timerMeta");
  const todayEl = document.getElementById("timerToday");
  const autoWrap = document.getElementById("timerAutoWrap");
  const autoInput = document.getElementById("timerAutoStart");
  const soundBtn = document.getElementById("timerSoundBtn");
  const soundLabel = document.getElementById("timerSoundLabel");
  const minimiseBtn = document.getElementById("timerMinimiseBtn");

  let cleaned = false;
  let unsubscribe = () => {};
  let pipsSignature = "";
  let flash = null;
  let flashTimer = null;
  let linkedTaskRecord = null;
  let linkedTaskId = "";
  let linkedTaskRequest = "";

  // ---------- presets ----------
  const presetButtons = new Map();
  for (const preset of TIMER_PRESETS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "timer-preset";
    button.dataset.preset = preset.id;
    const name = document.createElement("span");
    name.textContent = preset.name;
    const hint = document.createElement("small");
    hint.textContent = preset.hint;
    button.append(name, hint);
    button.addEventListener("click", () => {
      const minutes = preset.mode === "countdown"
        ? (normalizeMinutes(minutesInput.value) || Math.round(store.getState().durationMs / 60000) || 25)
        : undefined;
      store.configure({ presetId: preset.id, minutes });
      if (preset.mode === "countdown") minutesInput.value = String(minutes);
    });
    presetsEl?.appendChild(button);
    presetButtons.set(preset.id, button);
  }

  for (const minutes of QUICK_MINUTES) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "timer-chip";
    chip.dataset.minutes = String(minutes);
    chip.textContent = String(minutes);
    chip.title = `${minutes} minutes`;
    chip.addEventListener("click", () => {
      if (minutesInput) minutesInput.value = String(minutes);
      store.configure({ presetId: "countdown", minutes });
    });
    chipsEl?.appendChild(chip);
  }

  // ---------- flash feedback ----------
  function setFlash(text) {
    flash = { text, until: Date.now() + 4000 };
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      flash = null;
      flashTimer = null;
      render(store.getState());
    }, 4000);
    render(store.getState());
  }

  // ---------- linked task accountability ----------
  async function loadLinkedTask(linked) {
    const id = linked?.kind === "task" ? String(linked.id || "") : "";
    if (!id || typeof getAllTasks !== "function") {
      linkedTaskRecord = null;
      linkedTaskRequest = "";
      renderLinkedTask();
      return;
    }
    if (linkedTaskRequest === id) return;
    linkedTaskRequest = id;
    try {
      const tasks = await getAllTasks();
      if (linkedTaskRequest !== id) return;
      const found = (Array.isArray(tasks) ? tasks : []).find((task) => task && task.id === id) || null;
      linkedTaskRecord = found;
    } catch {
      if (linkedTaskRequest !== id) return;
      linkedTaskRecord = null;
    }
    renderLinkedTask();
  }

  function renderLinkedTask() {
    const linked = store.getState().linkedTask;
    const isTask = linked?.kind === "task";
    const record = isTask && linkedTaskRecord && linkedTaskRecord.id === linked.id ? linkedTaskRecord : null;
    if (linkedTaskEl) linkedTaskEl.hidden = !record;
    if (!record) return;
    if (linkedTaskEl) linkedTaskEl.classList.toggle("is-done", record.done === true);
    const progress = normalizeTaskProgress(record.progress);
    const subtasks = progress ? [] : normalizeSubtasks(record.subtasks, () => "");
    const tracked = formatTrackedMinutes(totalTrackedMinutes(record.timeEntries));
    if (linkedTaskProgressEl) {
      if (progress) linkedTaskProgressEl.textContent = progressSummaryLabel(progress);
      else if (subtasks.length) linkedTaskProgressEl.textContent = subtaskProgress(subtasks).label;
      else linkedTaskProgressEl.textContent = String(record.title || "").trim() || "Linked task";
    }
    if (linkedTaskStatusEl) {
      if (record.done === true) linkedTaskStatusEl.textContent = "Completed";
      else if (!progress && !subtasks.length) linkedTaskStatusEl.textContent = tracked || "No progress target";
      else if (tracked) linkedTaskStatusEl.textContent = tracked;
      else if (subtasks.length) {
        const next = nextIncompleteSubtask(subtasks);
        linkedTaskStatusEl.textContent = next ? `Next: ${next.title}` : "";
      } else linkedTaskStatusEl.textContent = "";
    }
    if (linkedMinusBtn) {
      linkedMinusBtn.hidden = !progress;
      linkedMinusBtn.disabled = !progress || progress.done <= 0 || record.done === true;
    }
    if (linkedPlusBtn) {
      linkedPlusBtn.hidden = !progress;
      linkedPlusBtn.disabled = !progress || progress.done >= progress.total || record.done === true;
    }
    if (linkedDoneBtn) {
      linkedDoneBtn.textContent = record.done === true ? "Reopen" : "Mark done";
    }
  }

  async function saveLinkedTaskPatch(patch, message) {
    const linked = store.getState().linkedTask;
    const record = linkedTaskRecord;
    if (!linked || !record || linked.kind !== "task" || linked.id !== record.id || typeof addTask !== "function") return;
    try {
      const updated = await addTask({ ...record, ...patch });
      if (store.getState().linkedTask?.id === updated.id) linkedTaskRecord = updated;
      renderLinkedTask();
      if (message) setFlash(message);
      try { window.__neuronetTasksRefresh?.(); } catch {}
      try { window.__neuronetSchedulerRefresh?.(); } catch {}
      if (updated.done === true && record.done !== true && typeof onTopicActivity === "function") {
        try {
          const topics = typeof getAllTopics === "function" ? await getAllTopics() : [];
          const event = buildTaskMaintenanceEvent(updated, { now: updated.completedAt || Date.now(), topics });
          if (event) await Promise.resolve(onTopicActivity(event));
        } catch (err) {
          console.warn("[Timer] Topic maintenance hook failed:", err);
        }
      }
    } catch {
      setFlash("Could not update task");
    }
  }

  function stepLinkedProgress(delta) {
    const record = linkedTaskRecord;
    const progress = normalizeTaskProgress(record?.progress);
    if (!record || !progress || record.done === true) return;
    const result = applyProgressUpdate(progress, { mode: "set", amount: progress.done + (delta > 0 ? 1 : -1) });
    if (!result.changed || result.invalid) return;
    const becameDone = result.progress.done === result.progress.total;
    const patch = { progress: result.progress };
    if (becameDone) {
      patch.done = true;
      patch.completedAt = record.completedAt || Date.now();
    }
    void saveLinkedTaskPatch(patch, becameDone ? "Task completed" : "Progress updated");
  }

  function toggleLinkedTaskDone() {
    const record = linkedTaskRecord;
    if (!record) return;
    const done = record.done !== true;
    void saveLinkedTaskPatch({ done, completedAt: done ? Date.now() : null }, done ? "Task completed" : "Task reopened");
  }

  // ---------- rendering ----------
  function render(state) {
    const now = Date.now();
    const running = state.status === "running";
    const stopped = state.status === "paused";
    // Setup fades away for the duration of a block and slides back when the
    // session ends. Pause keeps the focused layout so resuming is seamless.
    const focused = running || stopped;
    // Changing preset or length rebuilds the session, so keep it read-only
    // until the user resets deliberately.
    const locked = running || stopped;
    const finished = state.status === "finished";
    const clockMs = displayMsOf(state, now);

    tool.classList.toggle("is-running", running);
    tool.classList.toggle("is-paused", stopped);
    tool.classList.toggle("is-focused", focused);
    tool.classList.toggle("is-finished", finished);
    tool.dataset.status = state.status;

    const progress = state.mode === "stopwatch" ? 0 : Math.round(progressOf(state, now) * 1000) / 10;
    if (ringArc) ringArc.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - progress / 100));
    ring?.classList.toggle("is-empty", progress === 0);
    ring?.classList.toggle("is-stopwatch", state.mode === "stopwatch");
    if (phaseEl) phaseEl.textContent = timerPhaseLabel(state);
    if (clockEl) clockEl.textContent = formatClock(clockMs);
    if (focusLabelEl) {
      const showLabel = focused && Boolean(state.label);
      focusLabelEl.hidden = !showLabel;
      focusLabelEl.textContent = showLabel ? state.label : "";
    }

    const flashed = flash && now < flash.until;
    if (statusEl) {
      statusEl.textContent = flashed ? flash.text : statusLine(state);
      statusEl.dataset.tone = flashed || finished ? "accent" : "";
    }

    if (primaryBtn) {
      primaryBtn.textContent = timerPrimaryLabel(state);
      primaryBtn.disabled = false;
    }
    if (finishBtn) {
      const canFinish = state.mode === "stopwatch" && clockMs > 0;
      finishBtn.hidden = !canFinish;
      finishBtn.title = clockMs < 60 * 1000
        ? "Blocks under a minute are not logged"
        : "Log this stopwatch block and reset";
    }

    if (labelInput && document.activeElement !== labelInput && labelInput.value !== state.label) {
      labelInput.value = state.label;
    }

    const linked = state.linkedTask;
    if (linkedEl) linkedEl.hidden = !linked;
    if (linkedTitleEl) {
      if (!linked) {
        linkedTitleEl.textContent = "";
      } else if (linked.kind === "task" && linked.subtaskId) {
        const taskTitle = linked.title || "Task";
        const subtaskTitle = linked.subtaskTitle || "Subtask";
        linkedTitleEl.textContent = `${taskTitle} › ${subtaskTitle}`;
      } else {
        linkedTitleEl.textContent = linked.title || linked.id || "";
      }
    }
    const linkedLabelEl = linkedEl?.querySelector(".timer-linked-label");
    if (linkedLabelEl) {
      const isSubtask = !!(linked?.kind === "task" && linked?.subtaskId);
      const isTask = linked?.kind === "task";
      const label = !linked ? "Tracking for"
        : isSubtask ? "Tracking subtask"
        : isTask ? "Tracking task"
        : "Tracking for";
      linkedLabelEl.innerHTML = `<i class="fa-solid fa-link" aria-hidden="true"></i> ${label}`;
    }
    const nextLinkedTaskId = linked?.kind === "task" ? String(linked.id || "") : "";
    if (nextLinkedTaskId !== linkedTaskId) {
      linkedTaskId = nextLinkedTaskId;
      linkedTaskRecord = null;
      linkedTaskRequest = "";
      if (nextLinkedTaskId) void loadLinkedTask(linked);
    }
    renderLinkedTask();
    if (linkedEl) linkedEl.dataset.linkedKind = linked?.kind || "";
    if (linkedEl) linkedEl.dataset.linkedSubtask = linked?.subtaskId ? "1" : "0";

    for (const [id, button] of presetButtons) {
      button.classList.toggle("active", state.presetId === id);
      button.disabled = locked;
      button.setAttribute("aria-pressed", String(state.presetId === id));
    }

    const isCountdown = state.mode === "countdown";
    if (customEl) customEl.hidden = !isCountdown;
    if (isCountdown && minutesInput && document.activeElement !== minutesInput) {
      const minutes = Math.round(state.durationMs / 60000);
      if (minutesInput.value !== String(minutes)) minutesInput.value = String(minutes);
    }
    if (minutesInput) {
      minutesInput.disabled = locked;
      minutesInput.max = String(TIMER_MAX_MINUTES);
    }
    chipsEl?.querySelectorAll(".timer-chip").forEach((chip) => {
      const minutes = Number(chip.dataset.minutes);
      const active = isCountdown && Math.round(state.durationMs / 60000) === minutes;
      chip.classList.toggle("active", active);
      chip.disabled = locked;
      chip.setAttribute("aria-pressed", String(active));
    });

    // Round pips are pomodoro-only. Ticks must not rebuild this subtree.
    if (cycleEl) {
      const preset = TIMER_PRESETS.find((item) => item.id === state.presetId);
      const rounds = preset?.rounds || 0;
      cycleEl.hidden = state.mode !== "pomodoro" || rounds === 0;
      const filled = Math.min(state.cycleCount, rounds);
      const signature = `${state.presetId}|${filled}|${state.status === "finished"}`;
      if (cycleEl.hidden) {
        pipsSignature = "";
      } else if (signature !== pipsSignature) {
        pipsSignature = signature;
        cycleEl.innerHTML = "";
        for (let index = 0; index < rounds; index += 1) {
          const pip = document.createElement("span");
          pip.className = "timer-pip";
          if (index < filled) pip.classList.add("filled");
          if (index === filled && state.status !== "finished") pip.classList.add("current");
          cycleEl.appendChild(pip);
        }
        const caption = document.createElement("span");
        caption.textContent = `Round ${Math.min(filled + (state.status === "finished" ? 0 : 1), rounds)} of ${rounds}`;
        caption.style.marginLeft = "6px";
        cycleEl.appendChild(caption);
      }
    }

    if (metaEl) metaEl.hidden = false;

    const today = store.today();
    if (todayEl) {
      todayEl.textContent = today.sessions
        ? `Today: ${today.sessions} ${today.sessions === 1 ? "session" : "sessions"} · ${formatDuration(today.ms)}`
        : "No focus sessions today yet";
    }

    if (autoWrap) autoWrap.hidden = state.mode !== "pomodoro";
    if (autoInput) autoInput.checked = store.getSettings().autoStart;

    renderSoundButton();
  }

  // ---------- controls ----------
  primaryBtn?.addEventListener("click", () => store.toggle());
  resetBtn?.addEventListener("click", () => store.reset());

  finishBtn?.addEventListener("click", () => {
    const ms = store.finishStopwatch();
    if (ms >= 60 * 1000) setFlash(`Logged ${formatDuration(ms)}`);
    else setFlash("Not logged — under a minute");
  });

  linkedClearBtn?.addEventListener("click", () => store.clearLinkTask?.());
  linkedMinusBtn?.addEventListener("click", () => stepLinkedProgress(-1));
  linkedPlusBtn?.addEventListener("click", () => stepLinkedProgress(1));
  linkedDoneBtn?.addEventListener("click", toggleLinkedTaskDone);
  labelInput?.addEventListener("input", () => store.setLabel(labelInput.value));
  labelInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      labelInput.blur();
    }
  });

  function commitMinutes() {
    const minutes = normalizeMinutes(minutesInput?.value);
    if (!minutes) {
      minutesInput.value = String(Math.max(1, Math.round(store.getState().durationMs / 60000)));
      return;
    }
    if (minutesInput) minutesInput.value = String(minutes);
    store.configure({ presetId: "countdown", minutes });
  }

  minutesInput?.addEventListener("change", commitMinutes);
  minutesInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitMinutes();
      minutesInput.blur();
    }
  });

  soundBtn?.addEventListener("click", () => {
    const next = !store.getSettings().sound;
    if (next) {
      primeTimerSound();
      playTimerChime();
    }
    store.updateSettings({ sound: next });
  });

  autoInput?.addEventListener("change", () => {
    store.updateSettings({ autoStart: autoInput.checked });
  });

  function renderSoundButton() {
    const sound = store.getSettings().sound;
    if (soundBtn) {
      soundBtn.setAttribute("aria-pressed", String(sound));
      soundBtn.title = sound ? "Turn the finish chime off" : "Play a chime when a timer finishes";
      const icon = soundBtn.querySelector("i");
      if (icon) icon.className = `fa-solid ${sound ? "fa-volume-high" : "fa-volume-xmark"}`;
    }
    if (soundLabel) soundLabel.textContent = sound ? "Sound on" : "Sound off";
  }

  // ---------- keyboard ----------
  function handleKeydown(event) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    if (target?.closest?.("input, textarea, select, button, a, [contenteditable], [role='textbox']")) return;
    if (event.key === " " || event.code === "Space") {
      event.preventDefault();
      store.toggle();
    } else if (event.key === "r" || event.key === "R") {
      event.preventDefault();
      store.reset();
    }
  }

  document.addEventListener("keydown", handleKeydown);

  // ---------- minimise / cleanup ----------
  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    unsubscribe?.();
    document.removeEventListener("keydown", handleKeydown);
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = null;
    if (window.__neuronetTimerCleanup === cleanup) delete window.__neuronetTimerCleanup;
    if (window.__neuronetOnReturnToGlobal === returnHome) {
      window.__neuronetOnReturnToGlobal = previousReturnHome;
    }
  }

  minimiseBtn?.addEventListener("click", () => {
    cleanup();
    onMinimise?.();
  });

  const previousReturnHome = window.__neuronetOnReturnToGlobal;
  const returnHome = () => {
    previousReturnHome?.();
    cleanup();
  };
  window.__neuronetOnReturnToGlobal = returnHome;
  window.__neuronetTimerCleanup = cleanup;

  const unsubscribeStore = store.subscribe(render);
  unsubscribe = unsubscribeStore;
}
