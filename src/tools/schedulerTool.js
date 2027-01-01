import {
  toDateKey,
  formatEstimateMinutes,
  compareOpenTasks,
  deferTaskToLater as buildDeferredTask,
  effectiveLaterUntil,
  formatDueLabel,
  formatLaterBackoff,
  isTaskLater,
  normalizeLaterCount,
  restoreTaskFromLater
} from "./tasksModel.js";
import { buildTaskMaintenanceEvent } from "./topicMaintenance.js";
import { occurrenceStatus, completeOccurrence, undoOccurrence } from "./commitmentsModel.js";
import { pushSystemMessage } from "../systemMessages.js";
import { maybeNotifyReturnedLaterTasks } from "./laterNotices.js";
import {
  SCHEDULER_MIN_BLOCK_MINUTES,
  SCHEDULER_SNAP_MINUTES,
  SCHEDULER_DAY_MINUTES,
  buildAdaptiveTimeline,
  buildSchedulerAnchors,
  clampBlockStart,
  createSchedulerBlock,
  defaultBlockDurationForTask,
  deriveSessionTarget,
  layoutTimelineItems,
  markOverlaps,
  minutesFromTime,
  moveSchedulerBlock,
  nextAvailableSlot,
  normalizeSchedulerBlocks,
  normalizeSchedulerDateKey,
  removeSchedulerTimeEntriesForBlocks,
  removeSchedulerTimeEntry,
  resizeSchedulerBlock,
  separateFixedAndFlexible,
  sessionProgress,
  taskTodayBlocks,
  isTaskPlacedToday,
  isFixedTimeTaskSlot,
  upsertSchedulerTimeEntry,
  upsertSchedulerLogEntry,
  removeSchedulerLogEntry,
  schedulerLogEntries,
  defaultWorkingWindow,
  suggestFocusSlots,
  nextPomodoroPrompt,
  inferHabitTimeBands,
  applyLearnedRatioOverride,
  primaryPriorityImbalance,
  summarizeRecentFocusByPriority,
  sessionLengthCompletionPattern,
  snapMinutes
} from "./schedulerModel.js";

function todayKeyLocal() {
  return toDateKey(new Date());
}

function nowMinutesLocal() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function minutesLabel(totalMinutes) {
  const mins = Math.max(0, Math.floor(Number(totalMinutes) || 0));
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatDuration(minutes) {
  const n = Math.max(0, Math.floor(Number(minutes) || 0));
  if (n < 60) return `${n}m`;
  const h = Math.floor(n / 60);
  const m = n % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function blockEndMinutes(block) {
  return minutesFromTime(block.startTime) + Math.max(0, Number(block.durationMinutes) || 0);
}

function blockIsCurrent(block, todayKey, minuteNow) {
  if (normalizeSchedulerDateKey(block?.dateKey) !== todayKey) return false;
  const start = minutesFromTime(block.startTime);
  const end = blockEndMinutes(block);
  return minuteNow >= start && minuteNow < end;
}

function blockIsPast(block, todayKey, minuteNow) {
  if (normalizeSchedulerDateKey(block?.dateKey) !== todayKey) return false;
  return blockEndMinutes(block) <= minuteNow;
}

function isTaskDone(task) {
  return task?.done === true;
}

function progressLabel(item) {
  const prog = sessionProgress(item, { dateKey: normalizeSchedulerDateKey(item?.plannedDate) || undefined });
  return prog;
}

export async function initSchedulerTool(deps, context = {}) {
  try { localStorage.removeItem("neuronet:objectives:v1"); } catch {}
  const {
    getAllTasks,
    addTask,
    getAllCommitments,
    addCommitment,
    getAllTopics,
    escapeHtml,
    onTopicActivity
  } = deps;

  const $ = (id) => document.getElementById(id);
  const el = {
    root: $("schedulerTool"),
    status: $("schedulerStatus"),
    title: $("schedulerTitle"),
    subtitle: $("schedulerSubtitle"),
    viewHome: $("schedulerViewHome"),
    viewPlan: $("schedulerViewPlan"),
    viewChoose: $("schedulerViewChoose"),
    homeView: $("schedulerHomeView"),
    chooseView: $("schedulerChooseView"),
    planView: $("schedulerPlanView"),
    chooseOpenList: $("schedulerChooseOpenList"),
    chooseTodayList: $("schedulerChooseTodayList"),
    chooseOpenCount: $("schedulerChooseOpenCount"),
    chooseTodayCount: $("schedulerChooseTodayCount"),
    chooseAnchors: $("schedulerChooseAnchors"),
    chooseLater: $("schedulerChooseLater"),
    chooseLaterList: $("schedulerChooseLaterList"),
    chooseLaterCount: $("schedulerChooseLaterCount"),
    chooseContinue: $("schedulerChooseContinue"),
    chooseGoToday: $("schedulerChooseGoToday"),
    homeList: $("schedulerHomeList"),
    homeCount: $("schedulerHomeCount"),
    planNext30: $("schedulerPlanNext30"),
    todayList: $("schedulerTodayList"),
    todayCount: $("schedulerTodayCount"),
    timeline: $("schedulerTimeline"),
    timelineWrap: $("schedulerTimelineWrap"),
    addBreakHeader: $("schedulerAddBreakHeader"),
    popover: $("schedulerPopover")
  };

  const DAY_FLOW_KEY = "neuronet:scheduler-day-flow:v1";
  const PIN_ONBOARDING_KEY = "neuronet:scheduler-pin-onboarding:v1";
  const STAGE_GUIDE_KEYS = {
    choose: "neuronet:scheduler-guide:choose:v1",
    plan: "neuronet:scheduler-guide:plan:v1",
    today: "neuronet:scheduler-guide:today:v1"
  };
  const STAGE_GUIDES = {
    choose: "Choose today: add the tasks you intend to work on, then continue to plan. Pin the work that matters most as Primary — the scheduler will favour pinned work when ordering tasks and suggesting sessions. Unpinned work stays available — use this to protect responsibilities, not to ban leisure.",
    plan: "Plan today: click a task to arm it, then click a time slot or drag it onto the timeline. Plan sessions opens its settings; breaks are optional and never count toward focus time.",
    today: "Today: work from Next up. Mark a session done when its time is used, and complete the task separately when the work itself is finished."
  };

  function readDayFlow() {
    try {
      const raw = localStorage.getItem(DAY_FLOW_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch { return null; }
  }

  function markTodayInitialized() {
    try { localStorage.setItem(DAY_FLOW_KEY, JSON.stringify({ dateKey: state.todayKey })); } catch {}
  }

  function isTodayInitialized() {
    const flow = readDayFlow();
    if (flow && flow.dateKey === state.todayKey) return true;
    if ((state.tasks || []).some((t) => !t?.done && normalizeSchedulerDateKey(t?.plannedDate) === state.todayKey)) return true;
    if ((state.tasks || []).some((t) => (t?.schedulerBlocks || []).some((b) => normalizeSchedulerDateKey(b?.dateKey) === state.todayKey))) return true;
    if ((state.commitments || []).some((c) => (c?.schedulerBlocks || []).some((b) => normalizeSchedulerDateKey(b?.dateKey) === state.todayKey))) return true;
    if ((state.tasks || []).some((t) => (t?.timeEntries || []).some((e) => e?.source === "scheduler" && String(e?.dateKey || "") === state.todayKey))) return true;
    if ((state.commitments || []).some((c) => (c?.timeEntries || []).some((e) => e?.source === "scheduler" && String(e?.dateKey || "") === state.todayKey))) return true;
    return false;
  }

  const state = {
    tasks: [],
    commitments: [],
    topics: [],
    todayKey: todayKeyLocal(),
    stage: "today",
    selectedKind: "", // "task" | "commitment-occurrence" | "block"
    selectedTaskId: "",
    selectedCommitmentId: "",
    selectedOccurrenceDateKey: "",
    selectedBlockId: "",
    placementTaskId: "",
    statusTimer: null,
    dragTaskId: "",
    dragBlockId: "",
    timelineScrolled: false,
    timelineGeometry: null,
    suggestionPreview: null,
    loggingSession: false,
    popover: null
  };

  function setStatus(message, isError = false) {
    if (!el.status) return;
    el.status.textContent = message || "";
    el.status.classList.toggle("error", !!isError);
    if (state.statusTimer) window.clearTimeout(state.statusTimer);
    state.statusTimer = window.setTimeout(() => {
      if (!el.status?.isConnected) return;
      el.status.textContent = "";
      el.status.classList.remove("error");
    }, 2600);
  }

  function taskById(taskId) {
    return state.tasks.find((task) => task && task.id === taskId) || null;
  }

  function commitmentById(commitmentId) {
    return (state.commitments || []).find((c) => c && c.id === commitmentId) || null;
  }

  function findBlockById(blockId) {
    const id = String(blockId || "");
    if (!id) return null;
    for (const task of state.tasks) {
      const blocks = normalizeSchedulerBlocks(task.schedulerBlocks);
      const block = blocks.find((item) => item.id === id);
      if (block) return { ownerType: "task", owner: task, task, commitment: null, block };
    }
    for (const commitment of (state.commitments || [])) {
      const blocks = normalizeSchedulerBlocks(commitment.schedulerBlocks);
      const block = blocks.find((item) => item.id === id);
      if (block) return { ownerType: "commitment", owner: commitment, task: null, commitment, block };
    }
    return null;
  }

  function replaceTask(updated) {
    state.tasks = state.tasks.map((task) => (task.id === updated.id ? updated : task));
  }

  function replaceCommitment(updated) {
    state.commitments = (state.commitments || []).map((c) => (c.id === updated.id ? updated : c));
  }

  async function persistOwner(ownerType, updated) {
    if (ownerType === "commitment") {
      const saved = await addCommitment(updated);
      replaceCommitment(saved);
      return saved;
    }
    const saved = await addTask(updated);
    replaceTask(saved);
    return saved;
  }

  async function refresh({ rerender = true, initStage = false } = {}) {
    const [tasks, commitments, topics] = await Promise.all([
      getAllTasks(),
      typeof getAllCommitments === "function" ? getAllCommitments() : Promise.resolve([]),
      typeof getAllTopics === "function" ? getAllTopics() : Promise.resolve([])
    ]);
    state.tasks = Array.isArray(tasks) ? tasks : [];
    state.commitments = Array.isArray(commitments) ? commitments : [];
    state.topics = Array.isArray(topics) ? topics : [];
    state.todayKey = todayKeyLocal();
    maybeNotifyReturnedLaterTasks(state.tasks, state.todayKey);
    if (initStage) {
      const hasAnything = (state.tasks || []).some((t) => t && !t.done) || (state.commitments || []).some((c) => c);
      if (isTodayInitialized() || !hasAnything) {
        setStage("today", { silent: true });
        if (isTodayInitialized()) markTodayInitialized();
      } else {
        setStage("choose", { silent: true });
      }
    }
    if (state.selectedTaskId && !taskById(state.selectedTaskId)) state.selectedTaskId = "";
    if (state.selectedBlockId && !findBlockById(state.selectedBlockId)) state.selectedBlockId = "";
    if (state.placementTaskId && !taskById(state.placementTaskId)) state.placementTaskId = "";
    if (rerender) render();
    maybePushPrimaryInsight();
  }

  function taskMetaText(task) {
    const parts = [];
    if (task.subject) parts.push(task.subject);
    if (task.dueDate) parts.push(`Due ${task.dueDate}`);
    const est = formatEstimateMinutes(task.estimateMinutes);
    if (est) parts.push(`Est ${est}`);
    return parts.join(" · ");
  }

  function progressLabelFor(item, dateKey) {
    const prog = sessionProgress(item, { dateKey: dateKey || state.todayKey });
    if (prog.hasTarget) {
      return `${prog.doneSessions}/${prog.targetSessions} done${prog.plannedSessions ? ` · ${prog.plannedSessions} planned` : ""}${prog.remainingSessions > 0 ? ` · ${prog.remainingSessions} to schedule` : ""}`;
    }
    return item?.estimateMinutes ? `${formatDuration(item.estimateMinutes)} estimate` : "No session target";
  }

  function renderTaskCard(task, { showStageAction = false, showUnstageAction = false, showPlanAction = false, showCompleteAction = false } = {}) {
    const selected = state.selectedKind === "task" && state.selectedTaskId === task.id;
    const titleRaw = String(task.title || "Untitled task");
    const title = escapeHtml(titleRaw);
    const meta = taskMetaText(task);
    const progLabel = progressLabelFor(task, state.todayKey);
    return `
      <article class="scheduler-task-card ${selected ? "is-selected" : ""}" data-task-id="${escapeHtml(task.id)}" draggable="true" tabindex="0" ${selected ? 'aria-current="true"' : ""} aria-label="Task ${title}">
        <div class="scheduler-task-head">
          <div class="scheduler-task-title" title="${escapeHtml(titleRaw)}">${title}</div>
          ${task.primary === true ? `<span class="scheduler-pill primary" title="Primary"><i class="fa-solid fa-thumbtack" aria-hidden="true"></i></span>` : ``}
        </div>
        <div class="scheduler-task-meta"><span>${escapeHtml(progLabel)}</span>${meta ? `<span>${escapeHtml(meta)}</span>` : ""}</div>
        <div class="scheduler-task-actions">
          ${showPlanAction ? `<button type="button" class="scheduler-btn primary" data-action="plan-sessions" data-task-id="${escapeHtml(task.id)}">Plan sessions</button>` : ""}
          ${showStageAction ? `<button type="button" class="scheduler-btn primary" data-action="stage-task" data-task-id="${escapeHtml(task.id)}">Add to today</button>` : ""}
          ${showCompleteAction ? `<button type="button" class="scheduler-btn icon" data-action="open-task" data-task-id="${escapeHtml(task.id)}" aria-label="Open in Tasks" title="Open in Tasks"><i class="fa-solid fa-list-check" aria-hidden="true"></i></button>` : ""}
          ${showUnstageAction ? `<button type="button" class="scheduler-btn icon" data-action="unstage-task" data-task-id="${escapeHtml(task.id)}" aria-label="Remove from today" title="Remove from today"><i class="fa-solid fa-reply" aria-hidden="true"></i></button>` : ""}
        </div>
      </article>`;
  }

  function renderRail() {
    const todayTasks = (state.tasks || []).filter((t) => t && !t.done && !isTaskLater(t, state.todayKey) && !isFixedTimeTaskSlot(t) && (normalizeSchedulerDateKey(t.plannedDate) === state.todayKey || isTaskPlacedToday(t, state.todayKey)));
    todayTasks.sort((a, b) => ((b.primary === true) - (a.primary === true)) || compareOpenTasks(a, b));
    const { flexibleCommitmentOccurrences, fixedCommitments, fixedTasks } = separateFixedAndFlexible({ tasks: state.tasks, commitments: state.commitments, todayKey: state.todayKey });
    const occs = (flexibleCommitmentOccurrences || []).slice().sort((a, b) => ((b.commitment?.primary === true) - (a.commitment?.primary === true)) || String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" }));

    if (el.todayCount) el.todayCount.textContent = String(todayTasks.length + occs.length);

    if (el.todayList) {
      const taskHtml = todayTasks.map((task) => renderTaskCard(task, { showUnstageAction: true, showPlanAction: true, showCompleteAction: true })).join("");
      const occHtml = occs.map((occ) => {
        const selected = state.selectedKind === "commitment-occurrence" && `${state.selectedCommitmentId}:${state.selectedOccurrenceDateKey}` === occ.id;
        const titleRaw = String(occ.title || "Untitled commitment");
        const title = escapeHtml(titleRaw);
        const primary = occ.commitment?.primary === true;
        const status = occurrenceStatus(occ.commitment, state.todayKey);
        const doneLabel = (status === "done" || status === "skipped") ? `<span class="scheduler-pill">Completed today</span>` : "";
        return `
          <article class="scheduler-task-card ${selected ? "is-selected" : ""}" data-home-id="${escapeHtml(occ.id)}" data-home-kind="commitment-occurrence" tabindex="0" ${selected ? 'aria-current="true"' : ""} aria-label="Commitment ${title}">
            <div class="scheduler-task-head">
              <div class="scheduler-task-title" title="${escapeHtml(titleRaw)}">${title}</div>
              ${primary ? `<span class="scheduler-pill primary" title="Primary"><i class="fa-solid fa-thumbtack" aria-hidden="true"></i></span>` : ``}
            </div>
            <div class="scheduler-task-meta"><span>Flexible commitment · due today</span>${doneLabel}</div>
            <div class="scheduler-task-actions">
              <button type="button" class="scheduler-btn primary" data-action="plan-sessions-occ" data-occ-id="${escapeHtml(occ.id)}">Plan sessions</button>
            </div>
          </article>`;
      }).join("");
      el.todayList.innerHTML = (taskHtml || occHtml)
        ? (taskHtml + occHtml)
        : `<div class="scheduler-empty">No items in today. Go to <strong>Choose tasks</strong> to add work.</div>`;
    }

    const railAnchors = $("schedulerRailAnchors");
    if (railAnchors) {
      const rows = [
        ...(fixedCommitments || []).map((c) => ({ title: c.title || "Fixed commitment", start: c.recurrence?.startTime || "", end: c.recurrence?.endTime || "", type: "commitment" })),
        ...(fixedTasks || []).filter((t) => !t.done).map((t) => ({ title: t.title || "Fixed task", start: t.fixedStartTime || "", end: t.fixedEndTime || "", type: "task" }))
      ];
      railAnchors.innerHTML = rows.length
        ? rows.map((r) => `<div class="scheduler-anchor-row"><span class="scheduler-anchor-row-main">${escapeHtml(r.title)}${r.start ? ` · ${escapeHtml(r.start)}${r.end ? `–${escapeHtml(r.end)}` : ""}` : ""}</span><span class="scheduler-pill">Fixed</span></div>`).join("")
        : `<div class="scheduler-empty">No fixed anchors today.</div>`;
    }
  }

  function getTimelineItems() {
    const anchors = buildSchedulerAnchors({ tasks: state.tasks, commitments: state.commitments, todayKey: state.todayKey })
      .map((a) => ({ ...a, itemType: "anchor" }));
    const blocks = [];
    for (const task of state.tasks) {
      if (isTaskLater(task, state.todayKey)) continue;
      for (const block of taskTodayBlocks(task, state.todayKey)) {
        const startMinutes = minutesFromTime(block.startTime);
        blocks.push({
          itemType: "block",
          id: block.id,
          ownerType: "task",
          ownerId: task.id,
          taskId: task.id,
          title: String(task.title || "").trim() || "Untitled task",
          startMinutes,
          endMinutes: startMinutes + block.durationMinutes,
          startTime: block.startTime,
          durationMinutes: block.durationMinutes,
          kind: block.kind === "break" ? "break" : "focus",
          done: block.done === true,
          taskDone: isTaskDone(task),
          completedAt: block.completedAt || null
        });
      }
    }
    for (const commitment of (state.commitments || [])) {
      for (const block of taskTodayBlocks(commitment, state.todayKey)) {
        const startMinutes = minutesFromTime(block.startTime);
        blocks.push({
          itemType: "block",
          id: block.id,
          ownerType: "commitment",
          ownerId: commitment.id,
          taskId: "",
          title: String(commitment.title || "").trim() || "Untitled commitment",
          startMinutes,
          endMinutes: startMinutes + block.durationMinutes,
          startTime: block.startTime,
          durationMinutes: block.durationMinutes,
          kind: block.kind === "break" ? "break" : "focus",
          done: block.done === true,
          taskDone: false,
          completedAt: block.completedAt || null
        });
      }
    }
    return { anchors, blocks };
  }

  function renderTimeline() {
    if (!el.timeline) return;
    const { anchors, blocks } = getTimelineItems();
    const combined = markOverlaps([...anchors, ...blocks].map((item) => ({ ...item })));
    const laidOut = layoutTimelineItems(combined);
    const byId = new Map(laidOut.map((item) => [`${item.itemType}:${item.id}`, item]));

    const nowMin = nowMinutesLocal();
    const showNow = state.todayKey === todayKeyLocal();
    const timelineGeometry = buildAdaptiveTimeline([...anchors, ...blocks]);
    state.timelineGeometry = timelineGeometry;
    const parts = [];

    for (let hour = 0; hour <= 24; hour += 1) {
      const top = timelineGeometry.minuteToPx(hour * 60);
      const endClass = hour === 24 ? " end" : "";
      parts.push(`<div class="scheduler-hour-label${endClass}" style="top:${top}px">${String(hour).padStart(2, "0")}:00</div>`);
    }

    for (let index = 0; index < timelineGeometry.slotCount; index += 1) {
      const m = timelineGeometry.slotStartMinutes(index);
      const label = `Place selected item at ${minutesLabel(m)}`;
      const top = timelineGeometry.slotTops[index];
      const height = timelineGeometry.heights[index];
      const hourClass = m % 60 === 0 ? " is-hour" : "";
      parts.push(`<button type="button" class="scheduler-slot${hourClass}" data-action="slot" data-start-minutes="${m}" style="top:${top}px;height:${height}px" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"></button>`);
    }

    for (const anchor of anchors) {
      const laid = byId.get(`anchor:${anchor.id}`) || anchor;
      const laneCount = Math.max(1, Number(laid.laneCount) || 1);
      const lane = Math.max(0, Number(laid.lane) || 0);
      const width = 100 / laneCount;
      const left = lane * width;
      const top = timelineGeometry.minuteToPx(anchor.startMinutes);
      const bottom = timelineGeometry.minuteToPx(anchor.endMinutes);
      const height = Math.max(1, bottom - top);
      const overlap = laid.overlaps ? " overlaps" : "";
      const done = anchor.done ? " is-done" : "";
      const short = height < 46 ? " is-short" : "";
      parts.push(`
        <div class="scheduler-anchor${overlap}${done}${short}" style="top:${top}px;height:${height}px;left:calc(${left}% + 2px);width:calc(${width}% - 4px);" aria-hidden="true" title="${escapeHtml(anchor.title)}">
          <div class="scheduler-block-title">${escapeHtml(anchor.title)}</div>
          <div class="scheduler-block-time">${escapeHtml(minutesLabel(anchor.startMinutes))}–${escapeHtml(minutesLabel(anchor.endMinutes))}${anchor.kind === "commitment" ? " · commitment" : " · fixed slot"}</div>
        </div>`);
    }

    for (const block of blocks) {
      const laid = byId.get(`block:${block.id}`) || block;
      const laneCount = Math.max(1, Number(laid.laneCount) || 1);
      const lane = Math.max(0, Number(laid.lane) || 0);
      const width = 100 / laneCount;
      const left = lane * width;
      const top = timelineGeometry.minuteToPx(block.startMinutes);
      const bottom = timelineGeometry.minuteToPx(block.endMinutes);
      const height = Math.max(1, bottom - top);
      const overlap = laid.overlaps ? " overlaps" : "";
      const selected = state.selectedBlockId === block.id ? " is-selected" : "";
      const done = block.done ? " is-done" : "";
      const taskDone = block.taskDone ? " is-task-done" : "";
      const current = blockIsCurrent(block, state.todayKey, nowMin) ? " is-current" : "";
      const past = (!current && blockIsPast(block, state.todayKey, nowMin)) ? " is-past" : "";
      const short = height < 46 ? " is-short" : "";
      const isBreak = block.kind === "break" ? " is-break" : "";
      const label = `${block.kind === "break" ? "Break" : "Focus"}: ${block.title}, ${minutesLabel(block.startMinutes)} to ${minutesLabel(block.endMinutes)}, ${formatDuration(block.durationMinutes)}`;
      const removeLabel = block.kind === "break" ? "Remove break" : "Remove session";
      parts.push(`
        <div role="button" tabindex="0" class="scheduler-block${selected}${done}${taskDone}${current}${past}${overlap}${short}${isBreak}" draggable="${block.done ? "false" : "true"}" data-action="select-block" data-block-id="${escapeHtml(block.id)}" data-task-id="${escapeHtml(block.taskId)}" style="top:${top}px;height:${height}px;left:calc(${left}% + 2px);width:calc(${width}% - 4px);" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
          <button type="button" class="scheduler-block-remove" data-action="remove-block" data-block-id="${escapeHtml(block.id)}" aria-label="${escapeHtml(removeLabel)}" title="${escapeHtml(removeLabel)}">×</button>
          <div class="scheduler-block-title">${escapeHtml((block.kind === "break" ? "Break · " : "") + block.title)}</div>
          <div class="scheduler-block-time">${escapeHtml(minutesLabel(block.startMinutes))}–${escapeHtml(minutesLabel(block.endMinutes))} · ${escapeHtml(formatDuration(block.durationMinutes))}</div>
          <div class="scheduler-block-badges">
            ${laid.overlaps ? `<span class="scheduler-badge conflict">Overlap</span>` : ""}
            ${block.done ? `<span class="scheduler-badge">${block.kind === "break" ? "Done" : "Logged"}</span>` : ""}
            ${block.taskDone && block.kind !== "break" ? `<span class="scheduler-badge">Task done</span>` : ""}
            ${block.kind === "break" ? `<span class="scheduler-badge">Break</span>` : ""}
          </div>
        </div>`);
    }

    const preview = state.suggestionPreview;
    const previewOnToday = preview && normalizeSchedulerDateKey(preview.dateKey) === state.todayKey && Array.isArray(preview.slots);
    if (previewOnToday) {
      preview.slots.forEach((slot, idx) => {
        if (!slot || !Number.isFinite(Number(slot.startMinutes)) || !Number.isFinite(Number(slot.endMinutes))) return;
        const top = timelineGeometry.minuteToPx(slot.startMinutes);
        const bottom = timelineGeometry.minuteToPx(slot.endMinutes);
        const height = Math.max(1, bottom - top);
        const short = height < 46 ? " is-short" : "";
        const isBreak = slot.kind === "break";
        const conflict = [...anchors, ...blocks].some((item) => slot.startMinutes < item.endMinutes && item.startMinutes < slot.endMinutes);
        const label = `Accept suggested ${isBreak ? "break" : "focus"} at ${minutesLabel(slot.startMinutes)} to ${minutesLabel(slot.endMinutes)}`;
        parts.push(`
          <button type="button" class="scheduler-block scheduler-ghost${isBreak ? " is-break" : ""}${short}${conflict ? " overlaps" : ""}" data-action="accept-suggestion" data-suggest-accept="${idx}" style="top:${top}px;height:${height}px;left:2px;width:calc(100% - 4px);" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
            <div class="scheduler-block-title">${escapeHtml((isBreak ? "Break · " : "") + "Suggested " + minutesLabel(slot.startMinutes) + "–" + minutesLabel(slot.endMinutes))}</div>
            <div class="scheduler-block-time">${escapeHtml(minutesLabel(slot.startMinutes))}–${escapeHtml(minutesLabel(slot.endMinutes))} · ${escapeHtml(formatDuration(slot.durationMinutes))}</div>
            <div class="scheduler-block-badges">
              ${conflict ? `<span class="scheduler-badge conflict">Overlap</span>` : ""}
              <span class="scheduler-badge">${isBreak ? "Suggested break" : "Suggested focus"}</span>
            </div>
          </button>`);
      });
    }

    if (showNow && nowMin >= 0 && nowMin <= SCHEDULER_DAY_MINUTES) {
      parts.push(`<div class="scheduler-now-line" style="top:${timelineGeometry.minuteToPx(nowMin)}px" aria-hidden="true"></div>`);
    }

    el.timeline.innerHTML = parts.join("");
    el.timeline.style.height = `${timelineGeometry.totalHeight}px`;
    if (!state.timelineScrolled && el.timelineWrap) {
      state.timelineScrolled = true;
      const focusMinute = showNow ? Math.max(0, nowMin - 60) : 8 * 60;
      el.timelineWrap.scrollTop = Math.max(0, timelineGeometry.minuteToPx(focusMinute) - 24);
    }
  }

  function effectiveSessionMinutes(owner) {
    const intent = (owner && owner.schedulerIntent) ? owner.schedulerIntent : null;
    const fromIntent = Number(intent?.defaultSessionMinutes);
    if (Number.isFinite(fromIntent) && fromIntent > 0) return Math.floor(fromIntent);
    const est = Number(owner?.estimateMinutes);
    if (Number.isFinite(est) && est > 0) return Math.max(SCHEDULER_MIN_BLOCK_MINUTES, Math.floor(est));
    return 30;
  }

  function popoverOwnerContext() {
    const p = state.popover;
    if (!p) return null;
    if (p.type === "task" || p.type === "occurrence") {
      if (p.ownerType === "commitment") {
        const owner = commitmentById(p.ownerId);
        if (!owner) return null;
        return { ownerType: "commitment", owner, occurrenceDateKey: p.dateKey || state.todayKey, block: null };
      }
      const owner = taskById(p.ownerId);
      if (!owner) return null;
      return { ownerType: "task", owner, occurrenceDateKey: p.dateKey || state.todayKey, block: null };
    }
    if (p.type === "session" || p.type === "break") {
      const found = findBlockById(p.blockId);
      if (!found) return null;
      return { ownerType: found.ownerType, owner: found.owner, occurrenceDateKey: found.block.dateKey, block: found.block };
    }
    if (p.type === "break-create") {
      const ownerType = p.ownerType || "task";
      const owner = ownerType === "commitment" ? commitmentById(p.ownerId) : taskById(p.ownerId);
      if (!owner) return null;
      return { ownerType, owner, occurrenceDateKey: p.dateKey || state.todayKey, block: null };
    }
    return null;
  }

  function getSelectedOwner() {
    const fromPopover = popoverOwnerContext();
    if (fromPopover) return fromPopover;
    if (state.selectedBlockId) {
      const found = findBlockById(state.selectedBlockId);
      if (found) return { ownerType: found.ownerType, owner: found.owner, block: found.block, occurrenceDateKey: found.block.dateKey };
    }
    if (state.selectedKind === "task" && state.selectedTaskId) {
      const task = taskById(state.selectedTaskId);
      if (task) return { ownerType: "task", owner: task, block: null, occurrenceDateKey: state.todayKey };
    }
    if (state.selectedKind === "commitment-occurrence" && state.selectedCommitmentId) {
      const commitment = commitmentById(state.selectedCommitmentId);
      if (commitment) return { ownerType: "commitment", owner: commitment, block: null, occurrenceDateKey: state.selectedOccurrenceDateKey || state.todayKey };
    }
    return null;
  }

  function clearSelection() {
    state.selectedKind = "";
    state.selectedTaskId = "";
    state.selectedCommitmentId = "";
    state.selectedOccurrenceDateKey = "";
    state.selectedBlockId = "";
    state.placementTaskId = "";
  }

  function isTaskSelected(taskId) {
    return state.selectedKind === "task" && String(state.selectedTaskId || "") === String(taskId || "");
  }

  function isCommitmentOccurrenceSelected(commitmentId, dateKey) {
    return state.selectedKind === "commitment-occurrence"
      && String(state.selectedCommitmentId || "") === String(commitmentId || "")
      && String(state.selectedOccurrenceDateKey || "") === String(dateKey || "");
  }

  function selectedOwnerForPlacement() {
    if (state.placementTaskId) {
      const task = taskById(state.placementTaskId);
      return task ? { ownerType: "task", ownerId: task.id } : null;
    }
    if (state.selectedKind === "task" && state.selectedTaskId) return { ownerType: "task", ownerId: state.selectedTaskId };
    if (state.selectedKind === "commitment-occurrence" && state.selectedCommitmentId) return { ownerType: "commitment", ownerId: state.selectedCommitmentId };
    return null;
  }

  async function stageTask(taskId) {
    const task = taskById(taskId);
    if (!task) return;
    if (isTaskDone(task)) { setStatus("Completed tasks are hidden from the schedule rail.", true); return; }
    try {
      const updated = await addTask({ ...task, plannedDate: state.todayKey });
      replaceTask(updated);
      setStatus("Task staged for today.");
      render();
    } catch {
      setStatus("Could not stage task.", true);
    }
  }

  async function removeOwnerFromToday(ownerType, ownerId) {
    const owner = ownerType === "commitment" ? commitmentById(ownerId) : taskById(ownerId);
    if (!owner) return;
    const todayBlocks = taskTodayBlocks(owner, state.todayKey);
    const blockIds = todayBlocks.map((b) => b.id);
    const remainingBlocks = normalizeSchedulerBlocks(owner.schedulerBlocks).filter((b) => b.dateKey !== state.todayKey);
    const { entries } = removeSchedulerTimeEntriesForBlocks(owner.timeEntries || [], blockIds);
    const cleanedEntries = entries.filter((entry) => !(entry
      && entry.source === "scheduler"
      && normalizeSchedulerDateKey(entry.dateKey) === state.todayKey));
    try {
      if (ownerType === "commitment") {
        const updated = await addCommitment({ ...owner, schedulerBlocks: remainingBlocks, timeEntries: cleanedEntries });
        replaceCommitment(updated);
      } else {
        const plannedDate = normalizeSchedulerDateKey(owner.plannedDate) === state.todayKey ? "" : (normalizeSchedulerDateKey(owner.plannedDate) || "");
        const updated = await addTask({ ...owner, plannedDate, schedulerBlocks: remainingBlocks, timeEntries: cleanedEntries });
        replaceTask(updated);
        if (state.selectedTaskId === ownerId) { state.selectedTaskId = ""; state.selectedKind = ""; }
      }
      if (state.selectedBlockId && blockIds.includes(state.selectedBlockId)) { state.selectedBlockId = ""; state.selectedKind = ""; }
      if (state.popover && (state.popover.ownerId === ownerId || (state.popover.blockId && blockIds.includes(state.popover.blockId)))) {
        closePopover({ restoreFocus: false });
      }
      setStatus("Removed from today.");
      render();
    } catch {
      setStatus("Could not remove from today.", true);
    }
  }

  async function removeTaskFromToday(taskId) {
    return removeOwnerFromToday("task", taskId);
  }

  function makeId() {
    return (typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID() : `blk-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  async function addBlockForOwner({ ownerType = "task", ownerId = "", dateKey = state.todayKey, startMinutes = 9 * 60, durationMinutes, kind = "focus", keepPopover = false, keepSelection = false } = {}) {
    const owner = ownerType === "commitment" ? commitmentById(ownerId) : taskById(ownerId);
    if (!owner) return null;
    if (ownerType === "task" && isTaskDone(owner)) { setStatus("Completed tasks cannot be scheduled.", true); return null; }
    const key = normalizeSchedulerDateKey(dateKey) || state.todayKey;
    const minDur = kind === "break" ? 5 : SCHEDULER_MIN_BLOCK_MINUTES;
    const rawDur = Number.isFinite(Number(durationMinutes)) ? Number(durationMinutes) : (kind === "break" ? Math.max(5, Number(owner?.schedulerIntent?.breakMinutes) || 5) : effectiveSessionMinutes(owner));
    const dur = Math.max(minDur, Math.floor(rawDur));
    const block = createSchedulerBlock({ task: owner, dateKey: key, startMinutes, durationMinutes: dur, kind, createId: makeId });
    if (!block) { setStatus("Could not create session.", true); return null; }
    const nextBlocks = [...normalizeSchedulerBlocks(owner.schedulerBlocks), block];
    const patch = { ...owner, schedulerBlocks: nextBlocks };
    if (ownerType === "task" && key === state.todayKey) patch.plannedDate = state.todayKey;
    try {
      await persistOwner(ownerType, patch);
      if (keepPopover || keepSelection) {
        if (!keepPopover) closePopover({ restoreFocus: false });
        setStatus(kind === "break" ? "Break added." : "Session added.");
        render();
      } else {
        closePopover({ restoreFocus: false });
        state.selectedKind = "block";
        state.selectedBlockId = block.id;
        if (ownerType === "task") { state.selectedTaskId = ""; state.placementTaskId = ""; }
        setStatus(kind === "break" ? "Break added." : "Session added.");
        render();
      }
      return block;
    } catch {
      setStatus("Could not add session.", true);
      return null;
    }
  }

  async function placeTaskAt(taskId, startMinutes, { mode = "place", keepSelection = false } = {}) {
    const task = taskById(taskId);
    if (!task) return;
    if (isTaskDone(task)) { setStatus("Completed tasks cannot be scheduled.", true); return; }
    const todayBlocks = taskTodayBlocks(task, state.todayKey);
    const existing = todayBlocks[0] || null;
    if (mode === "add-another") {
      const baseMinutes = clampBlockStart(startMinutes, effectiveSessionMinutes(task), SCHEDULER_SNAP_MINUTES);
      await addBlockForOwner({ ownerType: "task", ownerId: taskId, dateKey: state.todayKey, startMinutes: baseMinutes, durationMinutes: effectiveSessionMinutes(task), kind: "focus", keepSelection });
      return;
    }
    if (existing) {
      const moved = moveSchedulerBlock(existing, startMinutes, SCHEDULER_SNAP_MINUTES);
      if (!moved) { setStatus("Could not move session.", true); return; }
      const nextBlocks = normalizeSchedulerBlocks(task.schedulerBlocks).map((b) => (b.id === existing.id ? moved : b));
      try {
        const updated = await addTask({ ...task, plannedDate: state.todayKey, schedulerBlocks: nextBlocks });
        replaceTask(updated);
        closePopover({ restoreFocus: false });
        state.selectedTaskId = "";
        state.placementTaskId = "";
        state.selectedKind = "block";
        state.selectedBlockId = moved.id;
        setStatus("Session moved.");
        render();
      } catch {
        setStatus("Could not move session.", true);
      }
      return;
    }
    await addBlockForOwner({ ownerType: "task", ownerId: taskId, dateKey: state.todayKey, startMinutes, durationMinutes: effectiveSessionMinutes(task), kind: "focus", keepSelection });
  }

  async function moveBlock(blockId, startMinutes) {
    const found = findBlockById(blockId);
    if (!found) return;
    const { ownerType, owner, block } = found;
    if (block.done) { setStatus("Unmark the session before moving it.", true); return; }
    const moved = moveSchedulerBlock(block, startMinutes, SCHEDULER_SNAP_MINUTES);
    if (!moved) return;
    const nextBlocks = normalizeSchedulerBlocks(owner.schedulerBlocks).map((b) => (b.id === block.id ? moved : b));
    try {
      await persistOwner(ownerType, { ...owner, schedulerBlocks: nextBlocks });
      state.selectedBlockId = moved.id;
      state.selectedKind = "block";
      render();
    } catch {
      setStatus("Could not move session.", true);
    }
  }

  async function resizeBlock(blockId, durationMinutes) {
    const found = findBlockById(blockId);
    if (!found) return;
    const { ownerType, owner, block } = found;
    if (block.done) { setStatus("Unmark the session before resizing it.", true); return; }
    const resized = resizeSchedulerBlock(block, durationMinutes);
    if (!resized) return;
    const nextBlocks = normalizeSchedulerBlocks(owner.schedulerBlocks).map((b) => (b.id === block.id ? resized : b));
    try {
      await persistOwner(ownerType, { ...owner, schedulerBlocks: nextBlocks });
      state.selectedBlockId = resized.id;
      state.selectedKind = "block";
      render();
    } catch {
      setStatus("Could not resize session.", true);
    }
  }

  async function removeBlock(blockId) {
    const found = findBlockById(blockId);
    if (!found) return;
    const { ownerType, owner, block } = found;
    const nextBlocks = normalizeSchedulerBlocks(owner.schedulerBlocks).filter((b) => b.id !== block.id);
    const { entries } = removeSchedulerTimeEntry(owner.timeEntries || [], block.id);
    try {
      await persistOwner(ownerType, { ...owner, schedulerBlocks: nextBlocks, timeEntries: entries });
      if (state.selectedBlockId === blockId) { state.selectedBlockId = ""; state.selectedKind = ""; }
      if (state.popover && state.popover.blockId === blockId) closePopover({ restoreFocus: false });
      setStatus(block.kind === "break" ? "Break removed." : "Session removed.");
      render();
    } catch {
      setStatus("Could not remove session.", true);
    }
  }

  async function toggleBlockDone(blockId) {
    const found = findBlockById(blockId);
    if (!found) return;
    const { ownerType, owner, block } = found;
    if (block.kind === "break") { setStatus("Breaks are not focus sessions.", true); return; }
    const markingDone = !block.done;
    const nextBlocks = normalizeSchedulerBlocks(owner.schedulerBlocks).map((b) => {
      if (b.id !== block.id) return b;
      return { ...b, done: markingDone, completedAt: markingDone ? Date.now() : null };
    });
    let nextEntries = Array.isArray(owner.timeEntries) ? owner.timeEntries.slice() : [];
    if (markingDone) {
      const result = upsertSchedulerTimeEntry(nextEntries, { ...block, done: true });
      nextEntries = result.entries;
    } else {
      const result = removeSchedulerTimeEntry(nextEntries, block.id);
      nextEntries = result.entries;
    }
    try {
      await persistOwner(ownerType, { ...owner, schedulerBlocks: nextBlocks, timeEntries: nextEntries });
      if (state.selectedBlockId === blockId || state.popover?.blockId === blockId) {
        state.selectedBlockId = blockId;
        state.selectedKind = "block";
      }
      render();
      setStatus(markingDone ? "Session marked done. Allocated time logged." : "Session unmarked.");
    } catch {
      setStatus("Could not update session.", true);
    }
  }

  async function toggleDoneById(blockId) {
    await toggleBlockDone(blockId);
  }

  async function toggleTaskDone(taskId) {
    const task = taskById(taskId);
    if (!task) return;
    const done = !isTaskDone(task);
    const completedAt = done ? Date.now() : null;
    try {
      const updated = await addTask({ ...task, done, completedAt });
      replaceTask(updated);
      if (done && state.popover?.type === "task" && state.popover.ownerId === taskId) closePopover({ restoreFocus: false });
      render();
      setStatus(done ? "Task completed." : "Task reopened.");
      if (done && typeof onTopicActivity === "function") {
        try {
          const event = buildTaskMaintenanceEvent(updated, { now: completedAt, topics: state.topics });
          if (event) await Promise.resolve(onTopicActivity(event));
        } catch (err) {
          console.warn("[Scheduler] Topic maintenance hook failed:", err);
        }
      }
    } catch {
      setStatus("Could not update task.", true);
    }
  }

  function renderSubtitle() {
    if (!el.subtitle) return;
    if (state.stage === "choose") {
      el.subtitle.textContent = "Pick what belongs in today. Pin what matters most.";
      return;
    }
    if (state.stage === "plan") {
      el.subtitle.textContent = "Place today's sessions around fixed commitments.";
      return;
    }
    const rows = collectTodayScheduleRows();
    const focus = rows.filter((r) => r.kind === "focus");
    const remaining = focus.filter((r) => !r.done).length;
    const summary = focus.length ? `${focus.length} scheduled · ${remaining} remaining` : "Nothing scheduled yet";
    el.subtitle.textContent = `${state.todayKey} · ${summary}`;
  }

  function setStage(stage, { silent = false } = {}) {
    const next = stage === "plan" ? "plan" : (stage === "choose" ? "choose" : "today");
    if (!silent && state.stage !== next) {
      closePopover({ restoreFocus: false });
      hideSuggestionPreview();
    }
    state.stage = next;
    if (!silent) render();
  }

  function renderHeader() {
    if (el.homeView) el.homeView.style.display = state.stage === "today" ? "" : "none";
    if (el.chooseView) el.chooseView.style.display = state.stage === "choose" ? "" : "none";
    if (el.planView) el.planView.style.display = state.stage === "plan" ? "flex" : "none";
    if (el.title) el.title.textContent = state.stage === "choose" ? "Choose today" : (state.stage === "plan" ? "Plan today" : "Today");
    renderSubtitle();
    if (el.viewHome) {
      el.viewHome.style.display = state.stage === "plan" ? "" : "none";
      el.viewHome.textContent = "Done planning";
      el.viewHome.classList.toggle("active", state.stage === "today");
    }
    if (el.viewPlan) {
      el.viewPlan.style.display = state.stage === "today" ? "" : "none";
      el.viewPlan.textContent = "Edit plan";
      el.viewPlan.classList.toggle("active", state.stage === "plan");
    }
    if (el.viewChoose) {
      el.viewChoose.style.display = (state.stage === "today" || state.stage === "plan") ? "" : "none";
      el.viewChoose.textContent = state.stage === "plan" ? "← Choose" : "Choose tasks";
      el.viewChoose.classList.toggle("active", state.stage === "choose");
    }
    if (el.viewHome) el.viewHome.classList.toggle("active", state.stage === "today");
  }

  function maybeShowStageGuide() {
    const stage = state.stage;
    const key = STAGE_GUIDE_KEYS[stage];
    const text = STAGE_GUIDES[stage];
    if (!key || !text) return;
    const hasWork = (state.tasks || []).some((t) => t && !t.done) || (state.commitments || []).length > 0;
    if (!hasWork) return;
    try { if (localStorage.getItem(key) === "1") return; } catch { return; }
    try {
      localStorage.setItem(key, "1");
      if (stage === "choose") localStorage.setItem(PIN_ONBOARDING_KEY, "1");
    } catch {}
    pushSystemMessage({
      text,
      dedupeKey: `scheduler-guide-${stage}`,
      tone: "info",
      ttlMs: 0,
      action: { label: "Got it", onClick: () => {} }
    });
  }

  function maybeShowPinOnboarding() {
    if (state.stage !== "choose") return;
    try { if (localStorage.getItem(PIN_ONBOARDING_KEY) === "1") return; } catch { return; }
    const hasPins = (el.chooseView?.querySelectorAll('[data-action="toggle-primary"], [data-action="toggle-primary-choose"]').length || 0) > 0;
    if (!hasPins) return;
    try { localStorage.setItem(PIN_ONBOARDING_KEY, "1"); } catch {}
    pushSystemMessage({
      text: STAGE_GUIDES.choose,
      dedupeKey: "scheduler-guide-choose",
      tone: "info",
      ttlMs: 0,
      action: { label: "Got it", onClick: () => {} }
    });
  }

  function renderChooseCard(item) {
    const isTask = item.kind === "task";
    const titleRaw = String(item.title || (isTask ? "Untitled task" : "Untitled commitment"));
    const progLabel = isTask ? progressLabelFor(item.task, state.todayKey) : "Flexible commitment · due today";
    const primary = item.primary === true;
    const ownerId = isTask ? item.id : (item.commitment?.id || "");
    const ownerType = isTask ? "task" : "commitment";
    const pinBtn = `<button type="button" class="scheduler-pin-btn" data-action="toggle-primary" data-owner-type="${ownerType}" data-owner-id="${escapeHtml(ownerId)}" aria-pressed="${primary ? "true" : "false"}" aria-label="${primary ? "Unpin primary" : "Pin as primary"}" title="${primary ? "Unpin" : "Pin as primary"}"><i class="fa-solid fa-thumbtack" aria-hidden="true"></i></button>`;
    const moveBtn = isTask
      ? (item.inToday
          ? `<button type="button" class="scheduler-btn icon" data-action="choose-remove" data-task-id="${escapeHtml(item.id)}" aria-label="Remove from today" title="Remove from today"><i class="fa-solid fa-reply" aria-hidden="true"></i></button>`
          : `<button type="button" class="scheduler-btn primary" data-action="choose-add" data-task-id="${escapeHtml(item.id)}">Add to today</button>`)
      : "";
    return `
      <article class="scheduler-task-card" data-owner-type="${ownerType}" data-owner-id="${escapeHtml(ownerId)}" ${isTask ? `data-task-id="${escapeHtml(item.id)}"` : `data-home-id="${escapeHtml(item.id)}" data-home-kind="commitment-occurrence"`}>
        <div class="scheduler-task-head">
          <div class="scheduler-task-title" title="${escapeHtml(titleRaw)}">${escapeHtml(titleRaw)}</div>
        </div>
        <div class="scheduler-task-meta">
          ${primary ? `<span>Primary</span>` : ``}
          <span>${escapeHtml(progLabel)}</span>
          ${isTask && item.task?.dueDate ? `<span>Due ${escapeHtml(item.task.dueDate)}</span>` : ""}
        </div>
        <div class="scheduler-task-actions">${pinBtn}${moveBtn}${isTask && !item.inToday ? `<button type="button" class="scheduler-btn small" data-action="choose-later" data-task-id="${escapeHtml(item.id)}">Later</button>` : ""}</div>
      </article>`;
  }

  function renderChoose() {
    if (!el.chooseView) return;
    const openTasks = (state.tasks || []).filter((t) => t && !t.done && !isTaskLater(t, state.todayKey) && !isFixedTimeTaskSlot(t) && normalizeSchedulerDateKey(t.plannedDate) !== state.todayKey && !isTaskPlacedToday(t, state.todayKey));
    const todayTasks = (state.tasks || []).filter((t) => t && !t.done && !isTaskLater(t, state.todayKey) && !isFixedTimeTaskSlot(t) && (normalizeSchedulerDateKey(t.plannedDate) === state.todayKey || isTaskPlacedToday(t, state.todayKey)));
    const laterTasks = (state.tasks || []).filter((t) => t && !t.done && isTaskLater(t, state.todayKey));
    const { flexibleCommitmentOccurrences, fixedCommitments, fixedTasks } = separateFixedAndFlexible({ tasks: state.tasks, commitments: state.commitments, todayKey: state.todayKey });
    const sortItems = (arr) => arr.slice().sort((a, b) => ((b.primary === true) - (a.primary === true)) || String(a.dueDate || "9999-12-31").localeCompare(String(b.dueDate || "9999-12-31")) || String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" }));
    const openItems = sortItems(openTasks.map((task) => ({ kind: "task", id: task.id, title: task.title || "Untitled task", primary: task.primary === true, task, inToday: false, dueDate: task.dueDate || "" })));
    const todayTaskItems = sortItems(todayTasks.map((task) => ({ kind: "task", id: task.id, title: task.title || "Untitled task", primary: task.primary === true, task, inToday: true, dueDate: task.dueDate || "" })));
    const todayOccItems = (flexibleCommitmentOccurrences || []).map((occ) => ({ kind: "commitment-occurrence", id: occ.id, title: occ.title || "Untitled commitment", primary: occ.commitment?.primary === true, commitment: occ.commitment, inToday: true, dueDate: state.todayKey })).sort((a, b) => ((b.primary === true) - (a.primary === true)) || String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" }));

    if (el.chooseOpenCount) el.chooseOpenCount.textContent = String(openItems.length);
    if (el.chooseTodayCount) el.chooseTodayCount.textContent = String(todayTaskItems.length + todayOccItems.length);
    if (el.chooseOpenList) el.chooseOpenList.innerHTML = openItems.length ? openItems.map(renderChooseCard).join("") : `<div class="scheduler-empty">No other open tasks.</div>`;
    if (el.chooseTodayList) el.chooseTodayList.innerHTML = (todayTaskItems.length || todayOccItems.length) ? [...todayTaskItems, ...todayOccItems].map(renderChooseCard).join("") : `<div class="scheduler-empty">No tasks in today yet.</div>`;
    if (el.chooseLater) {
      el.chooseLater.hidden = laterTasks.length === 0;
      if (el.chooseLaterCount) el.chooseLaterCount.textContent = String(laterTasks.length);
      if (el.chooseLaterList) {
        el.chooseLaterList.innerHTML = laterTasks.map((task) => {
          const until = effectiveLaterUntil(task);
          const count = normalizeLaterCount(task.laterCount);
          const title = escapeHtml(String(task.title || "Untitled task"));
          return `
            <article class="scheduler-task-card" data-task-id="${escapeHtml(task.id)}">
              <div class="scheduler-task-head"><div class="scheduler-task-title" title="${title}">${title}</div></div>
              <div class="scheduler-task-meta">
                <span>Back ${escapeHtml(formatDueLabel(until, state.todayKey))}</span>
                ${count > 1 ? `<span>Deferred ${count}×</span>` : ""}
              </div>
              <div class="scheduler-task-actions">
                <button type="button" class="scheduler-btn small" data-action="restore-later" data-task-id="${escapeHtml(task.id)}">Restore</button>
                <button type="button" class="scheduler-btn small" data-action="later-again" data-task-id="${escapeHtml(task.id)}">Later again</button>
              </div>
            </article>`;
        }).join("");
      }
    }
    if (el.chooseAnchors) {
      const rows = [
        ...(fixedCommitments || []).map((c) => ({ title: c.title || "Fixed commitment", time: c.recurrence?.startTime || "", primary: c.primary === true, ownerType: "commitment", ownerId: c.id })),
        ...(fixedTasks || []).filter((t) => !t.done).map((t) => ({ title: t.title || "Fixed task", time: t.fixedStartTime || "", primary: t.primary === true, ownerType: "task", ownerId: t.id }))
      ];
      el.chooseAnchors.innerHTML = rows.length
        ? `<div style="margin-top:8px;"><div class="scheduler-section-note" style="margin-bottom:4px;">Fixed anchors today</div><div class="scheduler-anchor-list">${rows.map((r) => `<div class="scheduler-anchor-row"><span class="scheduler-anchor-row-main">${escapeHtml(r.title)}${r.time ? ` · ${escapeHtml(r.time)}` : ""}</span><button type="button" class="scheduler-pin-btn" data-action="toggle-primary" data-owner-type="${r.ownerType}" data-owner-id="${escapeHtml(r.ownerId)}" aria-pressed="${r.primary ? "true" : "false"}" aria-label="${r.primary ? "Unpin primary" : "Pin as primary"}" title="${r.primary ? "Unpin" : "Pin as primary"}"><i class="fa-solid fa-thumbtack" aria-hidden="true"></i></button></div>`).join("")}</div></div>`
        : "";
    }
    if (el.chooseContinue) {
      const hasToday = (todayTaskItems.length + todayOccItems.length) > 0;
      el.chooseContinue.disabled = !hasToday;
      el.chooseContinue.title = hasToday ? "" : "Add at least one task to today.";
    }
    maybeShowPinOnboarding();
  }

  function collectTodayScheduleRows() {
    const rows = [];
    const dateKey = state.todayKey;
    const now = nowMinutesLocal();
    const isToday = dateKey === todayKeyLocal();
    for (const anchor of buildSchedulerAnchors({ tasks: state.tasks, commitments: state.commitments, todayKey: dateKey })) {
      rows.push({
        kind: "anchor",
        id: anchor.id,
        startMinutes: anchor.startMinutes,
        endMinutes: anchor.endMinutes,
        title: anchor.title,
        meta: anchor.kind === "commitment" ? "Fixed commitment" : "Fixed task",
        done: !!anchor.done,
        isPast: isToday ? anchor.endMinutes <= now : false,
        sourceType: anchor.kind,
        sourceId: anchor.sourceId
      });
    }
    for (const task of (state.tasks || [])) {
      if (isTaskLater(task, dateKey)) continue;
      for (const block of taskTodayBlocks(task, dateKey)) {
        const startMinutes = minutesFromTime(block.startTime);
        const endMinutes = startMinutes + Math.max(0, Math.floor(Number(block.durationMinutes) || 0));
        rows.push({
          kind: block.kind === "break" ? "break" : "focus",
          id: block.id,
          block,
          ownerType: "task",
          ownerId: task.id,
          ownerTitle: task.title || "Untitled task",
          startMinutes,
          endMinutes,
          title: block.kind === "break" ? "Break" : (task.title || "Untitled task"),
          meta: block.kind === "break" ? "Break" : "Focus session",
          done: block.done === true,
          taskDone: task.done === true,
          isPast: isToday ? endMinutes <= now : false,
          primary: task.primary === true
        });
      }
    }
    for (const c of (state.commitments || [])) {
      for (const block of taskTodayBlocks(c, dateKey)) {
        const startMinutes = minutesFromTime(block.startTime);
        const endMinutes = startMinutes + Math.max(0, Math.floor(Number(block.durationMinutes) || 0));
        const status = occurrenceStatus(c, dateKey);
        rows.push({
          kind: block.kind === "break" ? "break" : "focus",
          id: block.id,
          block,
          ownerType: "commitment",
          ownerId: c.id,
          ownerTitle: c.title || "Untitled commitment",
          occurrenceDateKey: dateKey,
          occurrenceDone: status === "done" || status === "skipped",
          startMinutes,
          endMinutes,
          title: block.kind === "break" ? "Break" : (c.title || "Untitled commitment"),
          meta: block.kind === "break" ? "Break" : "Flexible commitment session",
          done: block.done === true,
          isPast: isToday ? endMinutes <= now : false,
          primary: c.primary === true
        });
      }
    }
    rows.sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes || String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" }));
    return rows;
  }

  async function completeOccurrenceFor(commitmentId, dateKey) {
    const commitment = commitmentById(commitmentId);
    if (!commitment) return;
    const key = normalizeSchedulerDateKey(dateKey) || state.todayKey;
    const status = occurrenceStatus(commitment, key);
    try {
      const updated = (status === "done" || status === "skipped") ? undoOccurrence(commitment, key) : completeOccurrence(commitment, key);
      const saved = await addCommitment(updated);
      replaceCommitment(saved);
      render();
      setStatus((status === "done" || status === "skipped") ? "Occurrence reopened." : "Occurrence completed for today.");
    } catch {
      setStatus("Could not update occurrence.", true);
    }
  }

  function renderToday() {
    const nextWrap = $("schedulerNextUp");
    const list = el.homeList;
    const rows = collectTodayScheduleRows();
    const now = nowMinutesLocal();
    const isToday = state.todayKey === todayKeyLocal();
    const focusRows = rows.filter((r) => r.kind === "focus");
    const current = isToday ? focusRows.find((r) => !r.done && r.startMinutes <= now && now < r.endMinutes) : null;
    const next = current || (isToday
      ? focusRows.find((r) => !r.done && r.endMinutes > now)
      : focusRows.find((r) => !r.done));

    if (nextWrap) {
      if (!next) {
        nextWrap.innerHTML = `
          <div class="scheduler-next-label">Next up</div>
          <div class="scheduler-next-title">No sessions planned yet.</div>
          <div class="scheduler-next-meta">Plan a focus session, or pick from today's work.</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="scheduler-btn primary" id="schedulerTodayPlanNext30">Plan next 30m</button>
            <button type="button" class="scheduler-btn" id="schedulerTodayEditPlan">Edit plan</button>
          </div>`;
        nextWrap.querySelector("#schedulerTodayPlanNext30")?.addEventListener("click", () => { void planNext30m(); });
        nextWrap.querySelector("#schedulerTodayEditPlan")?.addEventListener("click", () => { setStage("plan"); });
      } else {
        const timeLabel = `${minutesLabel(next.startMinutes)}–${minutesLabel(next.endMinutes)}`;
        nextWrap.innerHTML = `
          <div class="scheduler-next-label">${current ? "Current session" : "Next up"}</div>
          <div class="scheduler-next-title">${escapeHtml(next.title)}</div>
          <div class="scheduler-next-meta">${escapeHtml(timeLabel)} · ${escapeHtml(formatDuration(next.endMinutes - next.startMinutes))}${next.primary ? " · Primary" : ""}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="scheduler-btn primary" data-action="today-done-block" data-block-id="${escapeHtml(next.id)}">Mark session done</button>
            <button type="button" class="scheduler-btn" id="schedulerTodayEditPlan">Edit plan</button>
          </div>`;
        nextWrap.querySelector("#schedulerTodayEditPlan")?.addEventListener("click", () => { setStage("plan"); });
        nextWrap.querySelector('[data-action="today-done-block"]')?.addEventListener("click", () => { void toggleDoneById(next.id); });
      }
    }

    if (!list) return;
    if (el.homeCount) {
      const remaining = focusRows.filter((r) => !r.done).length;
      el.homeCount.textContent = rows.length ? `${rows.length} scheduled · ${remaining} remaining` : "";
    }
    if (!rows.length) {
      list.innerHTML = `<div class="scheduler-empty">Nothing scheduled yet. Use <strong>Edit plan</strong> or <strong>Plan next 30m</strong>.</div>`;
      return;
    }
    list.innerHTML = rows.map((r) => {
      const time = `${minutesLabel(r.startMinutes)}–${minutesLabel(r.endMinutes)}`;
      const pastDone = r.kind === "focus" && r.done && r.isPast;
      const pastNeutral = r.kind === "focus" && !r.done && r.isPast;
      const rowCls = ["scheduler-schedule-row",
        r.kind === "break" ? "is-break" : "",
        r.kind === "anchor" ? "is-anchor" : "",
        pastDone ? "is-past-done" : "",
        pastNeutral ? "is-past-neutral" : ""
      ].filter(Boolean).join(" ");
      const icon = r.kind === "break" ? "fa-mug-hot" : (r.kind === "anchor" ? "fa-calendar" : (r.done ? "fa-circle-check" : "fa-circle"));
      const meta = [r.meta, formatDuration(Math.max(0, r.endMinutes - r.startMinutes)), r.primary ? "Primary" : ""].filter(Boolean).join(" · ");
      let actions = "";
      if (r.kind === "focus") {
        let ownerAction = "";
        if (r.ownerType === "task") {
          ownerAction = `<button type="button" class="scheduler-btn icon" data-action="open-task" data-task-id="${escapeHtml(r.ownerId)}" aria-label="Open in Tasks" title="Open in Tasks"><i class="fa-solid fa-list-check" aria-hidden="true"></i></button>`;
        } else {
          ownerAction = `<button type="button" class="scheduler-btn small" data-action="today-complete-today" data-commitment-id="${escapeHtml(r.ownerId)}" data-date-key="${escapeHtml(state.todayKey)}">${r.occurrenceDone ? "Undo today" : "Complete today"}</button>`;
        }
        actions = `<div class="scheduler-schedule-actions">
          <button type="button" class="scheduler-btn small" data-action="today-toggle-done" data-block-id="${escapeHtml(r.id)}" title="${r.done ? "Unmark session" : "Mark session done"}">${r.done ? "Unmark session" : "Session done"}</button>
          ${ownerAction}
        </div>`;
      } else if (r.kind === "break") {
        actions = `<div class="scheduler-schedule-actions"><span class="scheduler-pill">Break</span></div>`;
      } else {
        actions = `<div class="scheduler-schedule-actions"><span class="scheduler-pill">Fixed</span></div>`;
      }
      const statusLabel = (r.kind === "focus" && !r.done && r.isPast) ? `<span class="scheduler-pill">Planned</span>` : "";
      return `
        <div class="${rowCls}">
          <div class="scheduler-schedule-time">${escapeHtml(time)}</div>
          <div class="scheduler-schedule-main">
            <div class="scheduler-schedule-title"><i class="fa-solid ${icon}" aria-hidden="true" style="margin-right:6px;color:var(--text-muted);"></i>${escapeHtml(r.title)}</div>
            <div class="scheduler-schedule-meta">${escapeHtml(meta)} ${statusLabel}</div>
          </div>
          ${actions}
        </div>`;
    }).join("");
  }

  function getHomeItems() {
    const openTasks = (state.tasks || []).filter((t) => t && !t.done && !isFixedTimeTaskSlot(t));
    const { flexibleCommitmentOccurrences } = separateFixedAndFlexible({
      tasks: state.tasks,
      commitments: state.commitments,
      todayKey: state.todayKey
    });
    const taskItems = openTasks.map((task) => ({
      kind: "task",
      id: task.id,
      title: task.title || "Untitled task",
      primary: task.primary === true,
      task,
      commitment: null,
      dueDate: task.dueDate || "",
      plannedDate: task.plannedDate || "",
      placedToday: isTaskPlacedToday(task, state.todayKey)
    }));
    const commitmentItems = (flexibleCommitmentOccurrences || [])
      .map((occ) => ({ occ, status: occurrenceStatus(occ.commitment, state.todayKey) }))
      .filter(({ status }) => status !== "done" && status !== "skipped")
      .map(({ occ }) => ({
        kind: "commitment-occurrence",
        id: occ.id,
        title: occ.title || "Untitled commitment",
        primary: occ.commitment?.primary === true,
        task: null,
        commitment: occ.commitment,
        dueDate: state.todayKey,
        plannedDate: "",
        placedToday: false
      }));
    const items = [...taskItems, ...commitmentItems];
    items.sort((a, b) => (a.primary === b.primary ? 0 : (a.primary ? -1 : 1))
      || String(a.dueDate || "9999-12-31").localeCompare(String(b.dueDate || "9999-12-31"))
      || String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" }));
    return items;
  }

  async function planNext30m() {
    if (state.selectedKind === "commitment-occurrence") {
      setStatus("Select a task to plan next 30m. Commitment sessions can be planned from Plan.", true);
      return;
    }
    const items = getHomeItems().filter((i) => i.kind === "task" && (normalizeSchedulerDateKey(i.task?.plannedDate) === state.todayKey || isTaskPlacedToday(i.task, state.todayKey)));
    const fallback = getHomeItems().filter((i) => i.kind === "task");
    const pool = items.length ? items : fallback;
    if (!pool.length) { setStatus("No open tasks to plan.", true); return; }
    let candidate = null;
    if (state.selectedKind === "task" && state.selectedTaskId) candidate = pool.find((i) => i.id === state.selectedTaskId) || null;
    if (!candidate) candidate = pool.find((i) => i.primary && !i.placedToday) || pool.find((i) => i.primary) || pool.find((i) => !i.placedToday) || pool[0];
    if (!candidate) { setStatus("No task available to plan.", true); return; }
    const anchors = buildSchedulerAnchors({ tasks: state.tasks, commitments: state.commitments, todayKey: state.todayKey });
    const todayBlocks = [];
    for (const task of state.tasks) for (const block of taskTodayBlocks(task, state.todayKey)) todayBlocks.push(block);
    for (const commitment of (state.commitments || [])) for (const block of taskTodayBlocks(commitment, state.todayKey)) todayBlocks.push(block);
    const slot = nextAvailableSlot({ blocks: todayBlocks, anchors, dateKey: state.todayKey, nowMinutes: nowMinutesLocal(), durationMinutes: 30, snap: SCHEDULER_SNAP_MINUTES });
    if (!slot) {
      setStatus("No free 30-minute slot left today. Open Edit plan to adjust.", true);
      setStage("plan");
      return;
    }
    state.selectedKind = "task";
    state.selectedTaskId = candidate.id;
    const mode = isTaskPlacedToday(candidate.task, state.todayKey) ? "add-another" : "place";
    await placeTaskAt(candidate.id, slot.startMinutes, { mode });
    setStatus(`Planned ${candidate.title} at ${slot.startTime}.`);
  }

  const INSIGHT_SUPPRESS_KEY = "neuronet:scheduler-insights:v1";

  function readInsightSuppressions() {
    try {
      const raw = localStorage.getItem(INSIGHT_SUPPRESS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
  }

  function writeInsightSuppressions(map) {
    try { localStorage.setItem(INSIGHT_SUPPRESS_KEY, JSON.stringify(map || {})); } catch {}
  }

  function insightWasShown(key) {
    if (!key) return false;
    return Boolean(readInsightSuppressions()[key]);
  }

  function markInsightShown(key) {
    if (!key) return;
    const map = readInsightSuppressions();
    map[key] = { at: Date.now(), day: state.todayKey };
    const keys = Object.keys(map);
    if (keys.length > 40) {
      keys.sort((a, b) => Number(map[a]?.at || 0) - Number(map[b]?.at || 0));
      for (const k of keys.slice(0, keys.length - 30)) delete map[k];
    }
    writeInsightSuppressions(map);
  }

  function daysAgoKey(days) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - Math.max(0, Math.floor(days)));
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function maybePushPrimaryInsight() {
    const candidates = [];
    const result = primaryPriorityImbalance({ tasks: state.tasks || [], commitments: state.commitments || [], dateKey: state.todayKey });
    if (result.primaryHasNoPlan) {
      candidates.push({
        dedupeKey: `sched-primary-none-${state.todayKey}`,
        text: "Primary work has no focus sessions planned today.",
        action: { label: "Open Plan", onClick: () => { setStage("plan"); } }
      });
    } else if (result.otherAhead) {
      candidates.push({
        dedupeKey: `sched-primary-balance-${state.todayKey}`,
        text: `Today: ${result.primaryDone}/${result.primaryPlanned} primary sessions done, ${result.otherDone}/${result.otherPlanned} other sessions done.`,
        action: { label: "Open Plan", onClick: () => { setStage("plan"); } }
      });
    }
    const from = daysAgoKey(6);
    const summary = summarizeRecentFocusByPriority({ tasks: state.tasks || [], commitments: state.commitments || [], fromDateKey: from, toDateKey: state.todayKey });
    const primaryRow = summary.find((r) => r.priority === "primary") || { plannedSessions: 0, doneSessions: 0 };
    const secondaryRow = summary.find((r) => r.priority === "secondary") || { plannedSessions: 0, doneSessions: 0 };
    const totalPlanned = primaryRow.plannedSessions + secondaryRow.plannedSessions;
    const totalDone = primaryRow.doneSessions + secondaryRow.doneSessions;
    if (totalPlanned >= 4) {
      const primaryGap = primaryRow.plannedSessions - primaryRow.doneSessions;
      const primaryRate = primaryRow.plannedSessions ? primaryRow.doneSessions / primaryRow.plannedSessions : 1;
      const secondaryRate = secondaryRow.plannedSessions ? secondaryRow.doneSessions / secondaryRow.plannedSessions : 1;
      if (primaryRow.plannedSessions >= 2 && primaryGap >= 2 && primaryRate <= 0.5 && primaryRate < secondaryRate) {
        candidates.push({
          dedupeKey: `sched-7d-primary-gap-${state.todayKey}`,
          text: `Last 7 days: ${primaryRow.doneSessions}/${primaryRow.plannedSessions} primary sessions completed, ${secondaryRow.doneSessions}/${secondaryRow.plannedSessions} other sessions completed.`,
          action: { label: "Open Plan", onClick: () => { setStage("plan"); } }
        });
      } else if ((totalPlanned - totalDone) >= 3) {
        candidates.push({
          dedupeKey: `sched-7d-total-${state.todayKey}`,
          text: `Last 7 days: ${totalDone}/${totalPlanned} planned focus sessions completed.`,
          action: { label: "Open Plan", onClick: () => { setStage("plan"); } }
        });
      }
    }
    const pattern = sessionLengthCompletionPattern({ tasks: state.tasks || [], commitments: state.commitments || [], minSamplesPerBucket: 3, toDateKey: state.todayKey });
    if (pattern.confident && pattern.betterMinutes && pattern.worseMinutes) {
      candidates.push({
        dedupeKey: `sched-session-pattern-${state.todayKey}-${pattern.betterMinutes}-${pattern.worseMinutes}`,
        text: `Recent pattern: ${pattern.betterMinutes}m sessions were completed more often than ${pattern.worseMinutes}m sessions.`,
        action: { label: "Suggest times", onClick: () => { void suggestTimesForSelection(); } }
      });
    }
    for (const c of candidates) {
      if (insightWasShown(c.dedupeKey)) continue;
      markInsightShown(c.dedupeKey);
      pushSystemMessage({ text: c.text, dedupeKey: c.dedupeKey, tone: "info", ttlMs: 12000, action: c.action });
      return;
    }
  }

  function popEl(id) {
    return document.getElementById(id);
  }

  function popValue(id) {
    const node = popEl(id);
    return node ? String(node.value ?? "") : "";
  }

  function previewTrayHtml() {
    return `
      <div id="schedulerSuggestionPreview" class="scheduler-suggestion-preview" style="display:none;">
        <div id="schedulerSuggestionNote" class="scheduler-popover-note"></div>
        <div id="schedulerSuggestionList" class="scheduler-suggestion-list"></div>
        <div class="scheduler-popover-actions" style="margin-top:8px;">
          <button type="button" class="scheduler-btn small primary" id="schedulerAcceptAllSuggestions">Accept all</button>
          <button type="button" class="scheduler-btn small" id="schedulerDismissSuggestions">Dismiss</button>
        </div>
      </div>`;
  }

  function derivedPreviewText(owner) {
    const est = Math.max(0, Math.floor(Number(owner?.estimateMinutes) || 0));
    const sessionMinutes = effectiveSessionMinutes(owner);
    if (est <= 0) return "No estimate — plan sessions ad hoc.";
    return `${formatDuration(est)} ÷ ${sessionMinutes}m → ${deriveSessionTarget(est, sessionMinutes)} session${deriveSessionTarget(est, sessionMinutes) === 1 ? "" : "s"}.`;
  }

  function hasFocusBlocksOnDate(owner, dateKey) {
    return taskTodayBlocks(owner, dateKey).some((b) => b.kind !== "break");
  }

  function planningPopoverHtml(sel) {
    const { ownerType, owner, occurrenceDateKey } = sel;
    const isCommitment = ownerType === "commitment";
    const title = String(owner?.title || (isCommitment ? "Untitled commitment" : "Untitled task"));
    const dateKey = normalizeSchedulerDateKey(occurrenceDateKey) || state.todayKey;
    const sessionMinutes = effectiveSessionMinutes(owner);
    const intent = owner?.schedulerIntent || {};
    const breakMinutes = Number.isFinite(Number(intent?.breakMinutes)) ? Math.max(0, Math.floor(Number(intent.breakMinutes))) : 0;
    const estimate = Number.isFinite(Number(owner?.estimateMinutes)) && Number(owner.estimateMinutes) > 0 ? Math.floor(Number(owner.estimateMinutes)) : "";
    const logs = schedulerLogEntries(owner.timeEntries || [], { dateKey });
    const focusBlocks = taskTodayBlocks(owner, dateKey).filter((b) => b.kind !== "break");
    const todayBlocks = taskTodayBlocks(owner, state.todayKey);
    const taskPlaced = ownerType === "task" && (isTaskPlacedToday(owner, state.todayKey) || normalizeSchedulerDateKey(owner.plannedDate) === state.todayKey);
    const canRemoveToday = ownerType === "task" ? taskPlaced : todayBlocks.length > 0;
    const occurrenceDone = isCommitment && (occurrenceStatus(owner, dateKey) === "done" || occurrenceStatus(owner, dateKey) === "skipped");
    return `
      <div class="scheduler-popover-head">
        <div>
          <h3 id="schedulerPopoverTitle">${escapeHtml(title)}</h3>
          <div class="scheduler-popover-note" style="margin-top:2px;">${escapeHtml(progressLabelFor(owner, dateKey))}</div>
        </div>
        <button type="button" class="scheduler-btn icon" id="schedulerPopoverClose" aria-label="Close">✕</button>
      </div>
      <div class="scheduler-popover-grid">
        <div class="scheduler-field">
          <label for="schedulerPlanEstimate">Estimate total (min)</label>
          <input id="schedulerPlanEstimate" type="number" min="0" step="5" value="${escapeHtml(String(estimate))}" placeholder="No estimate">
        </div>
        <div class="scheduler-field">
          <label for="schedulerPlanSessionMinutes">Session length (min)</label>
          <input id="schedulerPlanSessionMinutes" type="number" min="15" max="1440" step="5" value="${escapeHtml(String(sessionMinutes))}">
        </div>
        <div class="scheduler-field">
          <label for="schedulerBreakMinutes">Break (min)</label>
          <input id="schedulerBreakMinutes" type="number" min="0" max="240" step="5" value="${escapeHtml(String(breakMinutes))}">
        </div>
      </div>
      <div id="schedulerPlanDerived" class="scheduler-popover-note" style="margin-top:-2px;margin-bottom:10px;">${escapeHtml(derivedPreviewText(owner))}</div>
      <div class="scheduler-section-head" style="margin-top:4px;"><h2 style="font-size:0.86rem;">Add session</h2></div>
      <div class="scheduler-popover-grid">
        <div class="scheduler-field">
          <label for="schedulerPopoverDate">Date</label>
          <input id="schedulerPopoverDate" type="date" value="${escapeHtml(dateKey)}">
        </div>
        <div class="scheduler-field">
          <label for="schedulerPopoverStart">Start</label>
          <input id="schedulerPopoverStart" type="time" value="09:00">
        </div>
        <div class="scheduler-field">
          <label for="schedulerPopoverDuration">Duration (min)</label>
          <input id="schedulerPopoverDuration" type="number" min="5" step="5" value="${escapeHtml(String(sessionMinutes))}">
        </div>
      </div>
      <div class="scheduler-popover-actions" style="margin-bottom:10px;">
        <button type="button" class="scheduler-btn icon" id="schedulerAddBreak" aria-label="Add break" title="Add break"><i class="fa-solid fa-mug-hot" aria-hidden="true"></i></button>
        <button type="button" class="scheduler-btn icon" id="schedulerLogSession" aria-label="Log time" title="Log time"><i class="fa-solid fa-stopwatch" aria-hidden="true"></i></button>
        <button type="button" class="scheduler-btn icon" id="schedulerUndoLogSession" style="${logs.length ? "" : "display:none;"}" aria-label="Undo logged time" title="Undo logged time"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button>
        ${isCommitment
          ? `<button type="button" class="scheduler-btn" id="schedulerPopoverCompleteToday">${occurrenceDone ? "Undo today" : "Complete today"}</button>`
          : `<button type="button" class="scheduler-btn icon" id="schedulerPopoverOpenTask" aria-label="Open in Tasks" title="Open in Tasks"><i class="fa-solid fa-list-check" aria-hidden="true"></i></button>`}
        <button type="button" class="scheduler-btn icon" id="schedulerPopoverRemoveToday" style="${canRemoveToday ? "" : "display:none;"}" aria-label="Remove from today" title="Remove from today"><i class="fa-solid fa-reply" aria-hidden="true"></i></button>
      </div>
      <div class="scheduler-popover-actions" style="margin-bottom:10px;">
        <button type="button" class="scheduler-btn primary" id="schedulerAddSession">Add session</button>
        <button type="button" class="scheduler-btn" id="schedulerPlanNext">Plan next</button>
        <button type="button" class="scheduler-btn" id="schedulerSuggestTimes">Suggest times</button>
      </div>
      ${previewTrayHtml()}`;
  }

  function sessionPopoverHtml(found) {
    const { ownerType, owner, block } = found;
    const isBreak = block.kind === "break";
    const title = String(owner?.title || (ownerType === "commitment" ? "Untitled commitment" : "Untitled task"));
    const dateKey = normalizeSchedulerDateKey(block.dateKey) || state.todayKey;
    const locked = !isBreak && block.done === true;
    const logs = schedulerLogEntries(owner.timeEntries || [], { dateKey });
    const todayBlocks = taskTodayBlocks(owner, state.todayKey);
    const occurrenceDone = ownerType === "commitment" && (occurrenceStatus(owner, dateKey) === "done" || occurrenceStatus(owner, dateKey) === "skipped");
    const minDur = isBreak ? 5 : SCHEDULER_MIN_BLOCK_MINUTES;
    return `
      <div class="scheduler-popover-head">
        <div>
          <h3 id="schedulerPopoverTitle">${escapeHtml(isBreak ? "Break" : title)}</h3>
          <div class="scheduler-popover-note" style="margin-top:2px;">${escapeHtml(isBreak ? `Break on ${owner?.title || "today"}` : `Focus session · ${formatDuration(block.durationMinutes)}`)}${locked ? " · Logged" : ""}</div>
        </div>
        <button type="button" class="scheduler-btn icon" id="schedulerPopoverClose" aria-label="Close">✕</button>
      </div>
      <div class="scheduler-popover-grid">
        <div class="scheduler-field">
          <label for="schedulerPopoverStart">Start</label>
          <input id="schedulerPopoverStart" type="time" value="${escapeHtml(block.startTime)}" ${locked ? "disabled" : ""}>
        </div>
        <div class="scheduler-field">
          <label for="schedulerPopoverDuration">Duration (min, min ${minDur})</label>
          <input id="schedulerPopoverDuration" type="number" min="${minDur}" step="5" value="${escapeHtml(String(block.durationMinutes))}" ${locked ? "disabled" : ""}>
        </div>
      </div>
      <div class="scheduler-popover-actions" style="margin-bottom:10px;">
        <button type="button" class="scheduler-btn small" id="schedulerPopoverMinus30" ${locked ? "disabled" : ""}>−30m</button>
        <button type="button" class="scheduler-btn small" id="schedulerPopoverPlus30" ${locked ? "disabled" : ""}>+30m</button>
      </div>
      <div class="scheduler-popover-actions" style="margin-bottom:10px;">
        ${isBreak ? "" : `<button type="button" class="scheduler-btn icon" id="schedulerLogSession" aria-label="Log time" title="Log time"><i class="fa-solid fa-stopwatch" aria-hidden="true"></i></button><button type="button" class="scheduler-btn icon" id="schedulerUndoLogSession" style="${logs.length ? "" : "display:none;"}" aria-label="Undo logged time" title="Undo logged time"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button>`}
        ${ownerType === "task" && !isBreak ? `<button type="button" class="scheduler-btn icon" id="schedulerPopoverOpenTask" aria-label="Open in Tasks" title="Open in Tasks"><i class="fa-solid fa-list-check" aria-hidden="true"></i></button>` : ""}
        <button type="button" class="scheduler-btn icon" id="schedulerPopoverRemoveToday" style="${todayBlocks.length ? "" : "display:none;"}" aria-label="Remove from today" title="Remove from today"><i class="fa-solid fa-reply" aria-hidden="true"></i></button>
        <button type="button" class="scheduler-btn icon danger" id="schedulerPopoverRemoveBlock" aria-label="${isBreak ? "Remove break" : "Remove session"}" title="${isBreak ? "Remove break" : "Remove session"}"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>
      </div>
      ${isBreak ? "" : `<div class="scheduler-popover-actions">
        ${ownerType === "commitment" && !isBreak ? `<button type="button" class="scheduler-btn" id="schedulerPopoverCompleteToday">${occurrenceDone ? "Undo today" : "Complete today"}</button>` : ""}
        <button type="button" class="scheduler-btn primary" id="schedulerPopoverDone" style="${ownerType === "commitment" ? "margin-left:auto;" : ""}">${block.done ? "Unmark session" : "Mark session done"}</button>
      </div>`}
      ${isBreak ? "" : previewTrayHtml()}`;
  }

  function todayOwnerOptions() {
    const options = [];
    for (const task of state.tasks || []) {
      if (!task || task.done || isFixedTimeTaskSlot(task) || isTaskLater(task, state.todayKey)) continue;
      if (normalizeSchedulerDateKey(task.plannedDate) === state.todayKey || isTaskPlacedToday(task, state.todayKey)) {
        options.push({ ownerType: "task", id: task.id, title: task.title || "Untitled task" });
      }
    }
    const { flexibleCommitmentOccurrences } = separateFixedAndFlexible({ tasks: state.tasks, commitments: state.commitments, todayKey: state.todayKey });
    for (const occ of flexibleCommitmentOccurrences || []) {
      options.push({ ownerType: "commitment", id: occ.commitment.id, title: occ.title });
    }
    return options;
  }

  function breakCreatePopoverHtml() {
    const p = state.popover || {};
    const options = todayOwnerOptions();
    let chosen = p.ownerType && p.ownerId ? `${p.ownerType}|${p.ownerId}` : "";
    if (!chosen && options.length) chosen = `${options[0].ownerType}|${options[0].id}`;
    const nowStart = minutesLabel(snapMinutes(nowMinutesLocal(), SCHEDULER_SNAP_MINUTES));
    return `
      <div class="scheduler-popover-head">
        <div><h3 id="schedulerPopoverTitle">Add break</h3></div>
        <button type="button" class="scheduler-btn icon" id="schedulerPopoverClose" aria-label="Close">✕</button>
      </div>
      ${options.length ? `
        <div class="scheduler-field" style="margin-bottom:8px;">
          <label for="schedulerBreakOwner">Attach break to</label>
          <select id="schedulerBreakOwner" style="width:100%;font:inherit;font-size:0.86rem;padding:7px 9px;border-radius:8px;border:1px solid rgba(var(--overlay-rgb),0.16);background:rgba(var(--overlay-rgb),0.04);color:var(--text-main);">
            ${options.map((o) => `<option value="${escapeHtml(`${o.ownerType}|${o.id}`)}" ${chosen === `${o.ownerType}|${o.id}` ? "selected" : ""}>${escapeHtml(o.title)}</option>`).join("")}
          </select>
        </div>
        <div class="scheduler-popover-grid">
          <div class="scheduler-field">
            <label for="schedulerPopoverDate">Date</label>
            <input id="schedulerPopoverDate" type="date" value="${escapeHtml(state.todayKey)}">
          </div>
          <div class="scheduler-field">
            <label for="schedulerPopoverStart">Start</label>
            <input id="schedulerPopoverStart" type="time" value="${escapeHtml(nowStart)}">
          </div>
          <div class="scheduler-field">
            <label for="schedulerPopoverDuration">Duration (min, min 5)</label>
            <input id="schedulerPopoverDuration" type="number" min="5" step="5" value="5">
          </div>
        </div>
        <div class="scheduler-popover-actions">
          <button type="button" class="scheduler-btn primary" id="schedulerAddBreak">Add break</button>
        </div>` : `<div class="scheduler-popover-note">Add a task to today first, then attach a break to it.</div>`}`;
  }

  function positionPopover() {
    if (!state.popover || !el.popover) return;
    if (state.popover.position) {
      el.popover.style.left = `${state.popover.position.left}px`;
      el.popover.style.top = `${state.popover.position.top}px`;
      return;
    }
    const rect = el.popover.getBoundingClientRect();
    const vw = window.innerWidth || 1200;
    const vh = window.innerHeight || 800;
    let left = Math.max(8, (vw - rect.width) / 2);
    let top = Math.max(8, (vh - rect.height) / 2);
    const trigger = state.popover.trigger;
    if (trigger && trigger.isConnected) {
      const a = trigger.getBoundingClientRect();
      left = Math.min(Math.max(8, a.left), Math.max(8, vw - rect.width - 8));
      let candidateTop = a.bottom + 8;
      if (candidateTop + rect.height > vh - 8) candidateTop = Math.max(8, a.top - rect.height - 8);
      top = Math.min(Math.max(8, candidateTop), Math.max(8, vh - rect.height - 8));
    }
    state.popover.position = { left: Math.round(left), top: Math.round(top) };
    el.popover.style.left = `${state.popover.position.left}px`;
    el.popover.style.top = `${state.popover.position.top}px`;
  }

  function renderPopoverContent({ focusOnOpen = false } = {}) {
    const p = state.popover;
    if (!p || !el.popover) return;
    let html = "";
    if (p.type === "task" || p.type === "occurrence") {
      const sel = popoverOwnerContext();
      if (!sel) { closePopover({ restoreFocus: false }); return; }
      html = planningPopoverHtml(sel);
    } else if (p.type === "session" || p.type === "break") {
      const found = findBlockById(p.blockId);
      if (!found) { closePopover({ restoreFocus: false }); return; }
      html = sessionPopoverHtml(found);
    } else if (p.type === "break-create") {
      html = breakCreatePopoverHtml();
    } else {
      closePopover({ restoreFocus: false });
      return;
    }
    const activeId = el.popover.contains(document.activeElement) ? document.activeElement.id : "";
    el.popover.innerHTML = html;
    el.popover.hidden = false;
    el.popover.style.display = "block";
    if (state.suggestionPreview) renderSuggestionPreview();
    else hideSuggestionPreviewDom();
    if (activeId) {
      const a = popEl(activeId);
      if (a && typeof a.focus === "function") a.focus();
    } else if (focusOnOpen) {
      const first = el.popover.querySelector("input:not([disabled]), select:not([disabled]), button:not(#schedulerPopoverClose)");
      if (first && typeof first.focus === "function") first.focus();
    }
    positionPopover();
  }

  function openPopover(config, trigger = null) {
    hideSuggestionPreview();
    state.popover = { ...config, trigger: trigger || null };
    renderPopoverContent({ focusOnOpen: true });
  }

  function refindTrigger(trigger) {
    if (!trigger) return null;
    if (trigger.isConnected) return trigger;
    const id = String(trigger.id || "");
    if (id) return document.getElementById(id);
    const blockId = String(trigger.dataset?.blockId || "");
    if (blockId) return findBlockElement(blockId) || el.timeline?.querySelector(`[data-action="select-block"][data-block-id="${String(blockId).replace(/"/g, '\\"')}"]`) || null;
    if (trigger.classList?.contains("scheduler-task-card")) {
      if (trigger.dataset?.homeKind === "commitment-occurrence") {
        const [cid, dk] = splitOccId(trigger.dataset.homeId || "");
        return findRailTrigger("commitment", cid) || null;
      }
      const tid = String(trigger.dataset?.taskId || "");
      if (tid) return el.todayList?.querySelector(`.scheduler-task-card[data-task-id="${tid.replace(/"/g, '\\"')}"]`) || findRailTrigger("task", tid) || null;
    }
    if (trigger.dataset?.action === "plan-sessions" && trigger.dataset?.taskId) return findRailTrigger("task", trigger.dataset.taskId);
    if (trigger.dataset?.action === "plan-sessions-occ" && trigger.dataset?.occId) {
      const [cid] = splitOccId(trigger.dataset.occId);
      return findRailTrigger("commitment", cid);
    }
    return trigger;
  }

  function focusTrigger(trigger) {
    const target = refindTrigger(trigger);
    if (target && typeof target.focus === "function") {
      try { target.focus(); } catch {}
    }
  }

  function closePopover({ restoreFocus = true, clearPreview = true } = {}) {
    const trigger = state.popover?.trigger;
    if (clearPreview) hideSuggestionPreview();
    state.popover = null;
    if (el.popover) {
      el.popover.hidden = true;
      el.popover.style.display = "none";
      el.popover.innerHTML = "";
    }
    if (restoreFocus) focusTrigger(trigger);
  }

  function hideSuggestionPreviewDom() {
    const box = popEl("schedulerSuggestionPreview");
    if (box) box.style.display = "none";
  }

  function refreshPreviewTimeline() {
    if (state.stage === "plan" && el.timeline) renderTimeline();
  }

  function hideSuggestionPreview() {
    const hadPreview = !!state.suggestionPreview;
    state.suggestionPreview = null;
    hideSuggestionPreviewDom();
    const list = popEl("schedulerSuggestionList");
    if (list) list.innerHTML = "";
    const note = popEl("schedulerSuggestionNote");
    if (note) note.textContent = "";
    if (hadPreview) refreshPreviewTimeline();
  }

  function renderSuggestionPreview() {
    const p = state.suggestionPreview;
    const box = popEl("schedulerSuggestionPreview");
    if (!p || !box) return;
    box.style.display = "";
    const onToday = normalizeSchedulerDateKey(p.dateKey) === state.todayKey;
    const note = popEl("schedulerSuggestionNote");
    if (note) {
      const hint = onToday ? "" : ` Suggestions for ${p.dateKey}.`;
      note.textContent = `${p.note || ""}${hint}`.trim();
    }
    const list = popEl("schedulerSuggestionList");
    if (list) {
      const bandChoices = (Array.isArray(p.habitBands) && p.habitBands.length > 1)
        ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            ${p.habitBands.map((band) => `<button type="button" class="scheduler-btn small ${p.chosenBand === band ? "primary" : ""}" data-suggest-band="${escapeHtml(band)}">${escapeHtml(band[0].toUpperCase() + band.slice(1))}</button>`).join("")}
          </div>`
        : "";
      const summary = !p.slots.length ? "No suggestions." : "";
      list.innerHTML = bandChoices + (summary ? `<div class="scheduler-popover-note" style="margin-top:0;">${escapeHtml(summary)}</div>` : "");
    }
    refreshPreviewTimeline();
  }

  function ensurePomodoroRatioForOwner(ownerType, owner) {
    return (async () => {
      const prompt = nextPomodoroPrompt({ intent: owner?.schedulerIntent, effortLevel: owner?.effortLevel, estimateMinutes: owner?.estimateMinutes });
      const title = String(owner?.title || "this item").trim() || "this item";
      const sessionVal = Math.max(5, Math.floor(Number(popValue("schedulerSessionMinutes")) || Number(popValue("schedulerPlanSessionMinutes")) || prompt.recommended.focusMinutes));
      const breakVal = Math.max(0, Math.floor(Number(popValue("schedulerBreakMinutes")) || 0));
      if (prompt.mode === "auto") {
        return { focusMinutes: prompt.suggested.focusMinutes, breakMinutes: prompt.suggested.breakMinutes, owner };
      }
      if (prompt.mode === "reuse") {
        const ok = window.confirm(`Reuse ${prompt.suggested.label} for "${title}"?`);
        if (ok) {
          const intent = {
            ...(owner.schedulerIntent || {}),
            defaultSessionMinutes: prompt.suggested.focusMinutes,
            breakMinutes: prompt.suggested.breakMinutes,
            learnedRatio: {
              focusMinutes: prompt.suggested.focusMinutes,
              breakMinutes: prompt.suggested.breakMinutes,
              samples: Math.max(1, Number(owner?.schedulerIntent?.learnedRatio?.samples || 1)) + 1,
              updatedAt: Date.now(),
              autoApply: true
            }
          };
          const saved = await persistOwner(ownerType, { ...owner, schedulerIntent: intent });
          pushSystemMessage({ text: `I'll use ${prompt.suggested.label} for ${title} from now on. You can change it any time.`, dedupeKey: `scheduler-ratio-${saved.id}`, tone: "info", ttlMs: 9000 });
          return { focusMinutes: prompt.suggested.focusMinutes, breakMinutes: prompt.suggested.breakMinutes, owner: saved };
        }
        return { focusMinutes: sessionVal || prompt.recommended.focusMinutes, breakMinutes: breakVal, owner };
      }
      const ok = window.confirm(`Use ${prompt.recommended.label} focus/break rhythm for "${title}"?`);
      if (ok) {
        const intent = {
          ...(owner.schedulerIntent || {}),
          defaultSessionMinutes: prompt.recommended.focusMinutes,
          breakMinutes: prompt.recommended.breakMinutes,
          learnedRatio: {
            focusMinutes: prompt.recommended.focusMinutes,
            breakMinutes: prompt.recommended.breakMinutes,
            samples: 1,
            updatedAt: Date.now(),
            autoApply: false
          }
        };
        const saved = await persistOwner(ownerType, { ...owner, schedulerIntent: intent });
        pushSystemMessage({ text: `I'll use ${prompt.recommended.label} rhythm for ${title}. I'll ask once more before using it automatically.`, dedupeKey: `scheduler-ratio-${saved.id}`, tone: "info", ttlMs: 9000 });
        return { focusMinutes: prompt.recommended.focusMinutes, breakMinutes: prompt.recommended.breakMinutes, owner: saved };
      }
      return { focusMinutes: sessionVal || prompt.recommended.focusMinutes, breakMinutes: breakVal, owner };
    })();
  }

  function bandWindow(band, baseWin) {
    const starts = { morning: 8 * 60, afternoon: 12 * 60, evening: 17 * 60, night: 20 * 60 };
    const ends = { morning: 12 * 60, afternoon: 17 * 60, evening: 21 * 60, night: 22 * 60 };
    const start = Math.max(baseWin.startMinutes, starts[band] ?? baseWin.startMinutes);
    const end = Math.min(baseWin.endMinutes, ends[band] ?? baseWin.endMinutes);
    if (end - start < SCHEDULER_MIN_BLOCK_MINUTES) return baseWin;
    return { startMinutes: start, endMinutes: end };
  }

  function previewMatchesSelection(p) {
    if (!p) return false;
    const sel = popoverOwnerContext() || getSelectedOwner();
    if (!sel) return false;
    if (sel.ownerType !== p.ownerType || String(sel.owner?.id || "") !== String(p.ownerId || "")) return false;
    const currentDate = normalizeSchedulerDateKey(popValue("schedulerPopoverDate")) || sel.occurrenceDateKey || state.todayKey;
    return normalizeSchedulerDateKey(p.dateKey) === normalizeSchedulerDateKey(currentDate);
  }

  async function suggestTimesForSelection({ bandOverride = "" } = {}) {
    const sel = popoverOwnerContext() || getSelectedOwner();
    if (!sel) { setStatus("Select a task or commitment first.", true); return; }
    let { ownerType, owner, occurrenceDateKey } = sel;
    const dateKey = normalizeSchedulerDateKey(popValue("schedulerPopoverDate")) || occurrenceDateKey || state.todayKey;
    let sessionMinutes = Math.max(5, Math.floor(Number(popValue("schedulerSessionMinutes")) || Number(popValue("schedulerPlanSessionMinutes")) || effectiveSessionMinutes(owner) || 30));
    let breakMinutes = Math.max(0, Math.floor(Number(popValue("schedulerBreakMinutes")) || Number(owner?.schedulerIntent?.breakMinutes) || 0));
    const ratio = await ensurePomodoroRatioForOwner(ownerType, owner);
    owner = ratio.owner || owner;
    sessionMinutes = ratio.focusMinutes || sessionMinutes;
    breakMinutes = ratio.breakMinutes;
    if (popEl("schedulerSessionMinutes")) popEl("schedulerSessionMinutes").value = String(sessionMinutes);
    if (popEl("schedulerPlanSessionMinutes")) popEl("schedulerPlanSessionMinutes").value = String(sessionMinutes);
    if (popEl("schedulerBreakMinutes")) popEl("schedulerBreakMinutes").value = String(breakMinutes);
    const prog = sessionProgress(owner, { dateKey });
    const remaining = prog.hasTarget ? Math.max(1, prog.remainingSessions || (prog.targetSessions - prog.doneSessions)) : 1;
    const isToday = dateKey === todayKeyLocal();
    const baseWin = isToday ? defaultWorkingWindow(nowMinutesLocal()) : { startMinutes: 8 * 60, endMinutes: 22 * 60 };
    const today = todayKeyLocal();
    const obs = normalizeSchedulerBlocks(owner.schedulerBlocks)
      .filter((b) => b && b.kind !== "break" && normalizeSchedulerDateKey(b.dateKey) && normalizeSchedulerDateKey(b.dateKey) <= today)
      .map((b) => ({ minutes: minutesFromTime(b.startTime), at: Date.parse(String(b.dateKey || "") + "T00:00:00") || 0 }));
    const habit = inferHabitTimeBands(obs, { minObservations: 3, recentLimit: 20 });
    const bandStart = { morning: 9 * 60, afternoon: 13 * 60, evening: 18 * 60, night: 20 * 60 };
    let chosenBand = "";
    let habitNote = "";
    let habitBands = [];
    if (habit.confident && habit.band) {
      chosenBand = String(bandOverride || habit.band);
      habitNote = `Usual time: ${habit.band}.`;
    } else if (habit.confident && habit.bands.length > 1) {
      habitBands = habit.bands.slice(0, 2);
      chosenBand = String(bandOverride || habitBands[0]);
      habitNote = `Usual times: ${habitBands[0]} or ${habitBands[1]}. Pick one.`;
    }
    const win = chosenBand ? bandWindow(chosenBand, baseWin) : baseWin;
    const currentStart = String(popValue("schedulerPopoverStart") || "").trim();
    const isDefaultStart = !currentStart || currentStart === "09:00";
    if (chosenBand && popEl("schedulerPopoverStart") && (bandOverride || isDefaultStart)) {
      popEl("schedulerPopoverStart").value = minutesLabel(Math.max(win.startMinutes, bandStart[chosenBand] ?? win.startMinutes));
    }
    const blocks = [];
    for (const t of state.tasks) for (const b of taskTodayBlocks(t, dateKey)) blocks.push(b);
    for (const c of (state.commitments || [])) for (const b of taskTodayBlocks(c, dateKey)) blocks.push(b);
    const anchors = buildSchedulerAnchors({ tasks: state.tasks, commitments: state.commitments, todayKey: dateKey });
    const result = suggestFocusSlots({ blocks, anchors, dateKey, nowMinutes: nowMinutesLocal(), windowStartMinutes: win.startMinutes, windowEndMinutes: win.endMinutes, sessionMinutes, breakMinutes, count: remaining, snap: SCHEDULER_SNAP_MINUTES });
    const previewSlots = [
      ...result.slots.map((s) => ({ ...s, kind: "focus" })),
      ...(Array.isArray(result.breaks) ? result.breaks.map((b) => ({ ...b, kind: "break", startTime: minutesLabel(b.startMinutes), endTime: minutesLabel(b.endMinutes) })) : [])
    ].sort((a, b) => a.startMinutes - b.startMinutes);
    const noteParts = [];
    if (habitNote) noteParts.push(habitNote);
    if (result.remaining > 0) noteParts.push(`${result.remaining} session(s) could not fit.`);
    if (result.slots.length === 0) noteParts.push("No free space found in this window.");
    state.suggestionPreview = { ownerType, ownerId: owner.id, dateKey, slots: previewSlots, note: noteParts.join(" "), habitBands, chosenBand };
    renderSuggestionPreview();
  }

  async function acceptSuggestedSlot(index) {
    const p = state.suggestionPreview;
    if (!p) return;
    if (!previewMatchesSelection(p)) { hideSuggestionPreview(); setStatus("Suggestion no longer matches the selected item.", true); return; }
    const slot = p.slots[index];
    if (!slot) return;
    await addBlockForOwner({ ownerType: p.ownerType, ownerId: p.ownerId, dateKey: p.dateKey, startMinutes: slot.startMinutes, durationMinutes: slot.durationMinutes, kind: slot.kind || "focus", keepPopover: true });
    const cur = state.suggestionPreview;
    if (cur && cur.ownerId === p.ownerId && cur.dateKey === p.dateKey) {
      cur.slots = cur.slots.filter((_, i) => i !== index);
      if (!cur.slots.length) hideSuggestionPreview(); else renderSuggestionPreview();
    }
  }

  async function acceptAllSuggestions() {
    const p = state.suggestionPreview;
    if (!p) return;
    if (!previewMatchesSelection(p)) { hideSuggestionPreview(); setStatus("Suggestion no longer matches the selected item.", true); return; }
    const slots = p.slots.slice();
    hideSuggestionPreview();
    for (const slot of slots) {
      await addBlockForOwner({ ownerType: p.ownerType, ownerId: p.ownerId, dateKey: p.dateKey, startMinutes: slot.startMinutes, durationMinutes: slot.durationMinutes, kind: slot.kind || "focus", keepPopover: true });
    }
  }

  async function saveOwnerIntentFor(ownerType, ownerId, patch) {
    const owner = ownerType === "commitment" ? commitmentById(ownerId) : taskById(ownerId);
    if (!owner) return;
    const current = (owner.schedulerIntent && typeof owner.schedulerIntent === "object") ? owner.schedulerIntent : {};
    let nextIntent = { ...current, ...patch };
    if (current.learnedRatio && (Object.prototype.hasOwnProperty.call(patch, "defaultSessionMinutes") || Object.prototype.hasOwnProperty.call(patch, "breakMinutes"))) {
      nextIntent = applyLearnedRatioOverride(current, { defaultSessionMinutes: nextIntent.defaultSessionMinutes, breakMinutes: nextIntent.breakMinutes });
      for (const [k, v] of Object.entries(patch)) {
        if (k !== "defaultSessionMinutes" && k !== "breakMinutes") nextIntent[k] = v;
      }
    }
    for (const k of Object.keys(nextIntent)) {
      if (nextIntent[k] === null || nextIntent[k] === undefined) delete nextIntent[k];
    }
    try {
      await persistOwner(ownerType, { ...owner, schedulerIntent: nextIntent });
      render();
    } catch {
      setStatus("Could not save session settings.", true);
    }
  }

  async function saveOwnerEstimate(ownerType, ownerId, estimateMinutes) {
    const owner = ownerType === "commitment" ? commitmentById(ownerId) : taskById(ownerId);
    if (!owner) return;
    const value = Math.max(0, Math.floor(Number(estimateMinutes) || 0));
    try {
      await persistOwner(ownerType, { ...owner, estimateMinutes: value });
      render();
    } catch {
      setStatus("Could not save estimate.", true);
    }
  }

  async function planNextForSelection() {
    const sel = popoverOwnerContext() || getSelectedOwner();
    if (!sel) { setStatus("Select a task or commitment first.", true); return; }
    const dateKey = normalizeSchedulerDateKey(popValue("schedulerPopoverDate")) || sel.occurrenceDateKey || state.todayKey;
    const rawDuration = Number(popValue("schedulerPopoverDuration"));
    const duration = Math.max(SCHEDULER_MIN_BLOCK_MINUTES, Number.isFinite(rawDuration) && rawDuration > 0 ? Math.floor(rawDuration) : effectiveSessionMinutes(sel.owner));
    const blocks = [];
    for (const t of state.tasks) for (const b of taskTodayBlocks(t, dateKey)) blocks.push(b);
    for (const c of (state.commitments || [])) for (const b of taskTodayBlocks(c, dateKey)) blocks.push(b);
    const anchors = buildSchedulerAnchors({ tasks: state.tasks, commitments: state.commitments, todayKey: dateKey });
    const isToday = dateKey === todayKeyLocal();
    const slot = nextAvailableSlot({
      blocks,
      anchors,
      dateKey,
      nowMinutes: isToday ? nowMinutesLocal() : 0,
      durationMinutes: duration,
      snap: SCHEDULER_SNAP_MINUTES
    });
    if (!slot) { setStatus(`No free ${duration}-minute slot on ${dateKey}.`, true); return; }
    await addBlockForOwner({
      ownerType: sel.ownerType,
      ownerId: sel.owner.id,
      dateKey,
      startMinutes: slot.startMinutes,
      durationMinutes: duration,
      kind: "focus",
      keepPopover: state.popover?.type !== "break-create"
    });
  }

  async function addSessionFromPopover(kind = "focus") {
    const p = state.popover;
    const sel = popoverOwnerContext() || getSelectedOwner();
    if (!sel) { setStatus("Select a task or commitment first.", true); return; }
    const dateKey = normalizeSchedulerDateKey(popValue("schedulerPopoverDate")) || sel.occurrenceDateKey || state.todayKey;
    const startRaw = popValue("schedulerPopoverStart") || "09:00";
    const start = minutesFromTime(startRaw);
    if (!Number.isFinite(start)) { setStatus("Enter a valid start time.", true); return; }
    let duration;
    if (kind === "break") {
      const breakSettingRaw = (p?.type === "task" || p?.type === "occurrence") ? popValue("schedulerBreakMinutes") : "";
      const fromSetting = breakSettingRaw !== "" ? Number(breakSettingRaw) : NaN;
      const fromDuration = Number(popValue("schedulerPopoverDuration"));
      duration = Number.isFinite(fromSetting) ? fromSetting : (Number.isFinite(fromDuration) && fromDuration > 0 ? fromDuration : 5);
      duration = Math.max(5, Math.floor(duration));
    } else {
      const fromDuration = Number(popValue("schedulerPopoverDuration"));
      duration = Number.isFinite(fromDuration) && fromDuration > 0 ? Math.floor(fromDuration) : effectiveSessionMinutes(sel.owner);
      duration = Math.max(SCHEDULER_MIN_BLOCK_MINUTES, duration);
    }
    await addBlockForOwner({
      ownerType: sel.ownerType,
      ownerId: sel.owner.id,
      dateKey,
      startMinutes: start,
      durationMinutes: duration,
      kind: kind === "break" ? "break" : "focus",
      keepPopover: p?.type !== "break-create"
    });
  }

  async function addBreakFromCreate() {
    const p = state.popover;
    let ownerType = p?.ownerType || "";
    let ownerId = p?.ownerId || "";
    const selectVal = popValue("schedulerBreakOwner");
    if (selectVal && selectVal.includes("|")) {
      const idx = selectVal.indexOf("|");
      ownerType = selectVal.slice(0, idx);
      ownerId = selectVal.slice(idx + 1);
    }
    if (!ownerType || !ownerId) { setStatus("Add a task to today first, then attach a break.", true); return; }
    const dateKey = normalizeSchedulerDateKey(popValue("schedulerPopoverDate")) || state.todayKey;
    const start = minutesFromTime(popValue("schedulerPopoverStart") || minutesLabel(snapMinutes(nowMinutesLocal(), SCHEDULER_SNAP_MINUTES)));
    const duration = Math.max(5, Math.floor(Number(popValue("schedulerPopoverDuration")) || 5));
    await addBlockForOwner({ ownerType, ownerId, dateKey, startMinutes: start, durationMinutes: duration, kind: "break", keepPopover: false });
  }

  async function logSessionFromPopover() {
    if (state.loggingSession) return;
    const sel = popoverOwnerContext() || getSelectedOwner();
    if (!sel) { setStatus("Select a task or commitment first.", true); return; }
    const { ownerType, owner, occurrenceDateKey } = sel;
    const dateKey = normalizeSchedulerDateKey(popValue("schedulerPopoverDate")) || occurrenceDateKey || state.todayKey;
    const minutes = Math.max(5, Math.floor(Number(popValue("schedulerSessionMinutes")) || Number(popValue("schedulerPlanSessionMinutes")) || effectiveSessionMinutes(owner) || 30));
    const existing = schedulerLogEntries(owner.timeEntries || [], { dateKey });
    let seq = 1;
    const used = new Set(existing.map((e) => String(e.schedulerBlockId || "")));
    while (used.has(`log:${owner.id}:${dateKey}:${seq}`)) seq += 1;
    const logId = `${owner.id}:${dateKey}:${seq}`;
    const result = upsertSchedulerLogEntry(owner.timeEntries || [], { ownerId: owner.id, dateKey, minutes, logId });
    if (!result.changed) { setStatus("Session already logged."); return; }
    state.loggingSession = true;
    try {
      await persistOwner(ownerType, { ...owner, timeEntries: result.entries });
      render();
      setStatus("Session logged.");
    } catch {
      setStatus("Could not log session.", true);
    } finally {
      state.loggingSession = false;
    }
  }

  async function undoLastLogFromPopover() {
    const sel = popoverOwnerContext() || getSelectedOwner();
    if (!sel) return;
    const { ownerType, owner, occurrenceDateKey } = sel;
    const dateKey = normalizeSchedulerDateKey(popValue("schedulerPopoverDate")) || occurrenceDateKey || state.todayKey;
    const logs = schedulerLogEntries(owner.timeEntries || [], { dateKey });
    const last = logs[logs.length - 1];
    if (!last) { setStatus("No logged session to undo for this date.", true); return; }
    const blockId = String(last.schedulerBlockId || "");
    const logId = blockId.startsWith("log:") ? blockId.slice(4) : "";
    if (!logId) { setStatus("Could not undo log.", true); return; }
    const { entries, changed } = removeSchedulerLogEntry(owner.timeEntries || [], logId);
    if (!changed) { setStatus("No logged session to undo.", true); return; }
    try {
      await persistOwner(ownerType, { ...owner, timeEntries: entries });
      render();
      setStatus("Logged session removed.");
    } catch {
      setStatus("Could not undo log.", true);
    }
  }

  async function completeTodayForSelection() {
    const sel = popoverOwnerContext() || getSelectedOwner();
    if (!sel || sel.ownerType !== "commitment") return;
    const dateKey = normalizeSchedulerDateKey(popValue("schedulerPopoverDate")) || sel.occurrenceDateKey || state.todayKey;
    await completeOccurrenceFor(sel.owner.id, dateKey);
  }

  function findRailTrigger(ownerType, id) {
    if (!el.todayList) return null;
    const cards = Array.from(el.todayList.querySelectorAll(".scheduler-task-card"));
    if (ownerType === "task") {
      const card = cards.find((c) => c.dataset.taskId === id);
      return card?.querySelector('[data-action="plan-sessions"]') || card || null;
    }
    const occId = `${id}:${state.todayKey}`;
    const card = cards.find((c) => c.dataset.homeKind === "commitment-occurrence" && c.dataset.homeId === occId);
    return card?.querySelector('[data-action="plan-sessions-occ"]') || card || null;
  }

  function selectTaskCard(taskId, trigger = null, { openSettings = false } = {}) {
    const task = taskById(taskId);
    if (!task) return;
    if (!openSettings && state.selectedKind === "task" && state.selectedTaskId === taskId && !state.popover) {
      clearSelection();
      render();
      setStatus("Selection cleared.");
      return;
    }
    if (!openSettings) closePopover({ restoreFocus: false });
    clearSelection();
    state.selectedKind = "task";
    state.selectedTaskId = taskId;
    render();
    if (openSettings) {
      const freshTrigger = findRailTrigger("task", taskId) || trigger;
      openPopover({ type: "task", ownerType: "task", ownerId: taskId, dateKey: state.todayKey }, freshTrigger);
    } else {
      setStatus(`Selected ${task.title || "task"}. Click a time slot to add a session.`);
    }
  }

  function selectCommitmentOccurrenceCard(commitmentId, dateKey, trigger = null, { openSettings = false } = {}) {
    const commitment = commitmentById(commitmentId);
    if (!commitment) return;
    const dk = normalizeSchedulerDateKey(dateKey) || state.todayKey;
    if (!openSettings && state.selectedKind === "commitment-occurrence" && state.selectedCommitmentId === commitmentId && state.selectedOccurrenceDateKey === dk && !state.popover) {
      clearSelection();
      render();
      setStatus("Selection cleared.");
      return;
    }
    if (!openSettings) closePopover({ restoreFocus: false });
    clearSelection();
    state.selectedKind = "commitment-occurrence";
    state.selectedCommitmentId = commitmentId;
    state.selectedOccurrenceDateKey = dk;
    render();
    if (openSettings) {
      const freshTrigger = findRailTrigger("commitment", commitmentId) || trigger;
      openPopover({ type: "occurrence", ownerType: "commitment", ownerId: commitmentId, dateKey: dk }, freshTrigger);
    } else {
      setStatus(`Selected ${commitment.title || "commitment"}. Click a time slot to add a session.`);
    }
  }

  function splitOccId(raw) {
    const s = String(raw || "");
    const m = s.match(/^(.*):(\d{4}-\d{2}-\d{2})$/);
    return m ? [m[1], m[2]] : [s, state.todayKey];
  }

  function findBlockElement(blockId) {
    if (!el.timeline) return null;
    return Array.from(el.timeline.querySelectorAll('[data-action="select-block"]')).find((b) => b.dataset.blockId === blockId) || null;
  }

  async function handleSlotClick(startMinutes) {
    const sel = selectedOwnerForPlacement();
    if (!sel) {
      setStatus("Select a task or commitment, then click a time slot to place it.", true);
      return;
    }
    if (sel.ownerType === "commitment") {
      const commitment = commitmentById(sel.ownerId);
      const block = await addBlockForOwner({ ownerType: "commitment", ownerId: sel.ownerId, dateKey: state.todayKey, startMinutes, durationMinutes: effectiveSessionMinutes(commitment), kind: "focus", keepSelection: true });
      if (block) setStatus(`Session added at ${minutesLabel(startMinutes)}. Click another slot to add more.`);
      return;
    }
    const task = taskById(sel.ownerId);
    if (!task) return;
    const hasFocus = taskTodayBlocks(task, state.todayKey).some((b) => b.kind !== "break");
    const mode = (state.placementTaskId === sel.ownerId || hasFocus) ? "add-another" : "place";
    await placeTaskAt(sel.ownerId, startMinutes, { mode, keepSelection: true });
    setStatus(`Session added at ${minutesLabel(startMinutes)}. Click another slot to add more.`);
  }

  function onRailClick(event) {
    const btn = event.target.closest("[data-action]");
    if (btn) {
      const action = btn.dataset.action;
      const taskId = btn.dataset.taskId;
      if (action === "stage-task") { void stageTask(taskId); return; }
      if (action === "unstage-task") { void removeTaskFromToday(taskId); return; }
      if (action === "open-task") {
        if (taskId && typeof window.__neuronetOpenTool === "function") window.__neuronetOpenTool("tasks", { taskId });
        return;
      }
      if (action === "plan-sessions") {
        if (taskId) selectTaskCard(taskId, btn, { openSettings: true });
        return;
      }
      if (action === "plan-sessions-occ") {
        const [cid, dk] = splitOccId(btn.dataset.occId || "");
        selectCommitmentOccurrenceCard(cid, dk, btn, { openSettings: true });
        return;
      }
      return;
    }
    const card = event.target.closest(".scheduler-task-card");
    if (!card) return;
    if (card.dataset.homeKind === "commitment-occurrence") {
      const [cid, dk] = splitOccId(card.dataset.homeId || "");
      selectCommitmentOccurrenceCard(cid, dk, card);
      return;
    }
    const tid = card.dataset.taskId || "";
    if (tid) selectTaskCard(tid, card);
  }

  function onRailDragStart(event) {
    const card = event.target.closest("[data-task-id]");
    if (!card) return;
    const taskId = card.dataset.taskId || "";
    state.dragTaskId = taskId;
    event.dataTransfer?.setData("text/plain", taskId);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
  }

  function onRailDragEnd() {
    state.dragTaskId = "";
  }

  function onTimelineDragStart(event) {
    if (event.target.closest?.('[data-action="remove-block"]')) {
      event.preventDefault();
      return;
    }
    const blockBtn = event.target.closest?.('[data-action="select-block"]');
    if (!blockBtn) return;
    const blockId = blockBtn.dataset.blockId || "";
    const found = findBlockById(blockId);
    if (!found || found.block.done) {
      event.preventDefault();
      return;
    }
    state.dragBlockId = blockId;
    if (event.dataTransfer) {
      event.dataTransfer.setData("text/plain", `block:${blockId}`);
      event.dataTransfer.effectAllowed = "move";
    }
  }

  function onTimelineDragEnd() {
    state.dragBlockId = "";
  }

  function onTimelineDragOver(event) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  }

  function onTimelineDrop(event) {
    event.preventDefault();
    const rect = el.timeline.getBoundingClientRect();
    const yPx = Math.max(0, event.clientY - rect.top);
    const geometry = state.timelineGeometry || buildAdaptiveTimeline([]);
    const y = geometry.pxToSlotMinutes(yPx);
    const raw = event.dataTransfer?.getData("text/plain") || "";
    const blockDragId = state.dragBlockId || (raw.startsWith("block:") ? raw.slice("block:".length) : "");
    state.dragBlockId = "";
    if (blockDragId) {
      const found = findBlockById(blockDragId);
      if (!found) return;
      if (found.block.done) {
        setStatus("Unmark the session before moving it.", true);
        return;
      }
      void moveBlock(found.block.id, y);
      return;
    }
    const taskId = raw.startsWith("block:") ? "" : raw || state.dragTaskId;
    if (!taskId) return;
    const droppedTask = taskById(taskId);
    const startMinutes = clampBlockStart(y, defaultBlockDurationForTask(droppedTask), SCHEDULER_SNAP_MINUTES);
    const hasFocus = droppedTask ? taskTodayBlocks(droppedTask, state.todayKey).some((b) => b.kind !== "break") : false;
    void placeTaskAt(taskId, startMinutes, { mode: (state.placementTaskId === taskId || hasFocus) ? "add-another" : "place" });
  }

  function onTimelineClick(event) {
    const suggestionBtn = event.target.closest('[data-action="accept-suggestion"][data-suggest-accept]');
    if (suggestionBtn) {
      event.preventDefault();
      event.stopPropagation();
      void acceptSuggestedSlot(Number(suggestionBtn.dataset.suggestAccept));
      return;
    }
    const removeBtn = event.target.closest('[data-action="remove-block"]');
    if (removeBtn) {
      event.preventDefault();
      event.stopPropagation();
      void removeBlock(removeBtn.dataset.blockId || "");
      return;
    }
    const slot = event.target.closest('[data-action="slot"]');
    if (slot) {
      const startMinutes = Number(slot.dataset.startMinutes);
      void handleSlotClick(startMinutes);
      return;
    }
    const blockBtn = event.target.closest('[data-action="select-block"]');
    if (blockBtn) {
      const blockId = blockBtn.dataset.blockId;
      const found = findBlockById(blockId);
      if (!found) return;
      clearSelection();
      state.selectedKind = "block";
      state.selectedBlockId = blockId;
      render();
      const fresh = findBlockElement(blockId) || blockBtn;
      openPopover({ type: found.block.kind === "break" ? "break" : "session", blockId }, fresh);
    }
  }

  function currentPopoverBlock() {
    const p = state.popover;
    if (!p) return null;
    if (p.blockId) return findBlockById(p.blockId);
    if (state.selectedBlockId) return findBlockById(state.selectedBlockId);
    return null;
  }

  function onPopoverClick(event) {
    const btn = event.target.closest("button");
    if (!btn) return;
    const p = state.popover;
    if (btn.dataset && btn.dataset.suggestBand) { void suggestTimesForSelection({ bandOverride: String(btn.dataset.suggestBand) }); return; }
    if (btn.dataset && btn.dataset.suggestAccept !== undefined) { void acceptSuggestedSlot(Number(btn.dataset.suggestAccept)); return; }
    const id = btn.id;
    if (id === "schedulerPopoverClose") {
      const trigger = state.popover?.trigger || null;
      closePopover({ restoreFocus: false });
      clearSelection();
      render();
      focusTrigger(trigger);
      return;
    }
    if (id === "schedulerAddSession") { void addSessionFromPopover("focus"); return; }
    if (id === "schedulerPlanNext") { void planNextForSelection(); return; }
    if (id === "schedulerAddBreak") {
      if (p?.type === "break-create") void addBreakFromCreate();
      else void addSessionFromPopover("break");
      return;
    }
    if (id === "schedulerLogSession") { void logSessionFromPopover(); return; }
    if (id === "schedulerUndoLogSession") { void undoLastLogFromPopover(); return; }
    if (id === "schedulerSuggestTimes") { void suggestTimesForSelection(); return; }
    if (id === "schedulerAcceptAllSuggestions") { void acceptAllSuggestions(); return; }
    if (id === "schedulerDismissSuggestions") { hideSuggestionPreview(); return; }
    if (id === "schedulerPopoverCompleteToday") { void completeTodayForSelection(); return; }
    if (id === "schedulerPopoverOpenTask") {
      const found = currentPopoverBlock();
      let taskId = "";
      if (found && found.ownerType === "task") taskId = found.owner.id;
      else if (p?.ownerType === "task") taskId = p.ownerId;
      else if (state.selectedKind === "task") taskId = state.selectedTaskId;
      if (taskId && typeof window.__neuronetOpenTool === "function") window.__neuronetOpenTool("tasks", { taskId });
      return;
    }
    if (id === "schedulerPopoverRemoveToday") {
      const sel = popoverOwnerContext() || getSelectedOwner();
      if (sel) void removeOwnerFromToday(sel.ownerType, sel.owner.id);
      return;
    }
    if (id === "schedulerPopoverRemoveBlock") {
      const found = currentPopoverBlock();
      if (found) void removeBlock(found.block.id);
      return;
    }
    if (id === "schedulerPopoverDone") {
      const found = currentPopoverBlock();
      if (found) void toggleBlockDone(found.block.id);
      return;
    }
    if (id === "schedulerPopoverMinus30") {
      const found = currentPopoverBlock();
      if (found) void resizeBlock(found.block.id, (found.block.durationMinutes || 30) - 30);
      return;
    }
    if (id === "schedulerPopoverPlus30") {
      const found = currentPopoverBlock();
      if (found) void resizeBlock(found.block.id, (found.block.durationMinutes || 30) + 30);
      return;
    }
  }

  function onPopoverChange(event) {
    const target = event.target;
    const id = target?.id || "";
    const p = state.popover;
    if (id === "schedulerPopoverDate") {
      hideSuggestionPreview();
      return;
    }
    if (id === "schedulerPopoverStart") {
      if (p?.type === "session" || p?.type === "break") {
        const found = currentPopoverBlock();
        if (!found) return;
        const mins = minutesFromTime(target.value);
        if (!Number.isFinite(mins)) { setStatus("Enter a valid start time.", true); return; }
        void moveBlock(found.block.id, mins);
      }
      return;
    }
    if (id === "schedulerPopoverDuration") {
      if (p?.type === "session" || p?.type === "break") {
        const found = currentPopoverBlock();
        if (!found) return;
        const val = Number(target.value);
        if (!Number.isFinite(val)) { setStatus("Enter a valid duration.", true); return; }
        void resizeBlock(found.block.id, Math.floor(val));
      }
      return;
    }
    if (id === "schedulerPlanEstimate") {
      const sel = popoverOwnerContext();
      if (!sel) return;
      void saveOwnerEstimate(sel.ownerType, sel.owner.id, target.value);
      return;
    }
    if (id === "schedulerPlanSessionMinutes") {
      const sel = popoverOwnerContext();
      if (!sel) return;
      const raw = Number(target.value);
      if (!Number.isFinite(raw)) return;
      const n = Math.max(15, Math.min(1440, Math.floor(raw)));
      void saveOwnerIntentFor(sel.ownerType, sel.owner.id, { defaultSessionMinutes: n });
      return;
    }
    if (id === "schedulerBreakMinutes") {
      const sel = popoverOwnerContext();
      if (!sel) return;
      const raw = String(target.value ?? "");
      const n = raw === "" ? 0 : Math.floor(Number(raw));
      if (!Number.isFinite(n)) return;
      const clamped = Math.max(0, Math.min(240, n));
      void saveOwnerIntentFor(sel.ownerType, sel.owner.id, { breakMinutes: clamped });
      return;
    }
    if (id === "schedulerSessionMinutes") {
      const planInput = popEl("schedulerPlanSessionMinutes");
      const raw = Number(target.value);
      if (planInput && Number.isFinite(raw) && raw > 0) planInput.value = String(Math.floor(raw));
      return;
    }
  }

  function render() {
    if (!el.root?.isConnected) return;
    renderHeader();
    maybeShowStageGuide();
    if (state.stage === "choose") {
      renderChoose();
      if (el.todayList) el.todayList.innerHTML = "";
      if (el.homeList) el.homeList.innerHTML = "";
    } else if (state.stage === "today") {
      renderToday();
      if (el.chooseOpenList) el.chooseOpenList.innerHTML = "";
      if (el.chooseTodayList) el.chooseTodayList.innerHTML = "";
      if (el.chooseAnchors) el.chooseAnchors.innerHTML = "";
      if (el.todayList) el.todayList.innerHTML = "";
    } else {
      renderRail();
      renderTimeline();
      if (el.chooseOpenList) el.chooseOpenList.innerHTML = "";
      if (el.chooseTodayList) el.chooseTodayList.innerHTML = "";
      if (el.chooseAnchors) el.chooseAnchors.innerHTML = "";
      if (el.homeList) el.homeList.innerHTML = "";
    }
    if (state.popover) renderPopoverContent();
  }

  async function deferTaskFromScheduler(task) {
    const todayKey = state.todayKey;
    const deferred = buildDeferredTask(task, todayKey);
    const count = normalizeLaterCount(deferred.laterCount);
    const days = laterBackoffDaysForScheduler(count);
    try {
      const updated = await addTask(deferred);
      replaceTask(updated);
      render();
      const returnDate = effectiveLaterUntil(updated);
      const dueSooner = returnDate && updated.laterUntil && returnDate < updated.laterUntil;
      const returnLabel = returnDate ? formatDueLabel(returnDate, todayKey) : formatLaterBackoff(days);
      setStatus(dueSooner
        ? `Moved to Later — its due date brings it back ${returnLabel}.`
        : `Moved to Later — back in ${formatLaterBackoff(days)} (${returnLabel}).`);
      pushSystemMessage({
        text: dueSooner
          ? `"${updated.title || "Task"}" moved to Later; its due date brings it back ${returnLabel}.`
          : `"${updated.title || "Task"}" moved to Later — back in ${formatLaterBackoff(days)}.`,
        dedupeKey: `later-defer-${updated.id}-${updated.laterUntil}`,
        tone: "info",
        ttlMs: 9000
      });
    } catch {
      setStatus("Could not move task to Later.", true);
    }
  }

  function laterBackoffDaysForScheduler(count) {
    const n = Math.max(1, normalizeLaterCount(count));
    return n <= 1 ? 7 : (n === 2 ? 14 : 30);
  }

  async function restoreTaskFromLaterInScheduler(task) {
    try {
      const updated = await addTask(restoreTaskFromLater(task));
      replaceTask(updated);
      render();
      setStatus("Restored from Later.");
    } catch {
      setStatus("Could not restore the task.", true);
    }
  }

  async function onChooseClick(event) {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === "choose-add") {
      const task = taskById(btn.dataset.taskId);
      if (task) await stageTask(task.id);
      return;
    }
    if (action === "choose-remove") {
      await removeTaskFromToday(btn.dataset.taskId);
      return;
    }
    if (action === "choose-later" || action === "later-again") {
      const task = taskById(btn.dataset.taskId);
      if (task) await deferTaskFromScheduler(task);
      return;
    }
    if (action === "restore-later") {
      const task = taskById(btn.dataset.taskId);
      if (task) await restoreTaskFromLaterInScheduler(task);
      return;
    }
    if (action === "toggle-primary" || action === "toggle-primary-choose") {
      const ownerType = btn.dataset.ownerType;
      const id = btn.dataset.ownerId;
      if (ownerType === "task") {
        const task = taskById(id);
        if (task) {
          const updated = await addTask({ ...task, primary: task.primary !== true });
          replaceTask(updated);
          render();
        }
      } else if (ownerType === "commitment") {
        const c = commitmentById(id);
        if (c) {
          const updated = await addCommitment({ ...c, primary: c.primary !== true });
          replaceCommitment(updated);
          render();
        }
      }
    }
  }

  function onTodayListClick(event) {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === "today-toggle-done") {
      event.preventDefault();
      event.stopPropagation();
      void toggleDoneById(btn.dataset.blockId || "");
      return;
    }
    if (action === "open-task") {
      event.preventDefault();
      event.stopPropagation();
      const taskId = btn.dataset.taskId || "";
      if (taskId && typeof window.__neuronetOpenTool === "function") window.__neuronetOpenTool("tasks", { taskId });
      return;
    }
    if (action === "today-complete-today") {
      event.preventDefault();
      event.stopPropagation();
      void completeOccurrenceFor(btn.dataset.commitmentId || "", btn.dataset.dateKey || state.todayKey);
    }
  }

  // Header and stage navigation
  el.viewHome?.addEventListener("click", () => { setStage("today"); });
  el.viewPlan?.addEventListener("click", () => { setStage("plan"); });
  el.viewChoose?.addEventListener("click", () => { setStage("choose"); });
  el.chooseContinue?.addEventListener("click", () => { markTodayInitialized(); setStage("plan"); });
  el.chooseGoToday?.addEventListener("click", () => { markTodayInitialized(); setStage("today"); });
  el.planNext30?.addEventListener("click", () => { void planNext30m(); });
  el.addBreakHeader?.addEventListener("click", () => {
    const sel = getSelectedOwner();
    const options = todayOwnerOptions();
    let ownerType = "";
    let ownerId = "";
    if (sel && options.some((o) => o.ownerType === sel.ownerType && o.id === sel.owner.id)) {
      ownerType = sel.ownerType;
      ownerId = sel.owner.id;
    } else if (options.length) {
      ownerType = options[0].ownerType;
      ownerId = options[0].id;
    }
    openPopover({ type: "break-create", ownerType, ownerId, dateKey: state.todayKey }, el.addBreakHeader);
  });

  el.chooseOpenList?.addEventListener("click", (e) => { void onChooseClick(e); });
  el.chooseTodayList?.addEventListener("click", (e) => { void onChooseClick(e); });
  el.chooseLaterList?.addEventListener("click", (e) => { void onChooseClick(e); });
  el.todayList?.addEventListener("click", onRailClick);
  el.todayList?.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target?.matches?.(".scheduler-task-card")) {
      event.preventDefault();
      event.target.click();
    }
  });
  el.todayList?.addEventListener("dragstart", onRailDragStart);
  el.todayList?.addEventListener("dragend", onRailDragEnd);
  el.timeline?.addEventListener("dragstart", onTimelineDragStart);
  el.timeline?.addEventListener("dragend", onTimelineDragEnd);
  el.timeline?.addEventListener("dragover", onTimelineDragOver);
  el.timeline?.addEventListener("drop", onTimelineDrop);
  el.timeline?.addEventListener("click", onTimelineClick);
  el.popover?.addEventListener("click", onPopoverClick);
  el.popover?.addEventListener("change", onPopoverChange);
  el.homeList?.addEventListener("click", onTodayListClick);

  function onDocumentPointerDown(event) {
    if (!state.popover || !el.popover) return;
    if (el.popover.contains(event.target)) return;
    closePopover({ restoreFocus: false });
  }

  function onKeyDown(event) {
    const targetTag = String(event.target?.tagName || "").toLowerCase();
    const typing = targetTag === "input" || targetTag === "textarea" || targetTag === "select" || event.target?.isContentEditable;
    if (!typing && (event.key === "Delete" || event.key === "Backspace") && state.selectedBlockId) {
      event.preventDefault();
      void removeBlock(state.selectedBlockId);
      return;
    }
    if (!typing && (event.key === "Enter" || event.key === " ") && event.target?.matches?.('[data-action="select-block"]')) {
      event.preventDefault();
      const blockId = event.target.dataset.blockId || "";
      const found = findBlockById(blockId);
      if (!found) return;
      clearSelection();
      state.selectedKind = "block";
      state.selectedBlockId = blockId;
      render();
      const fresh = findBlockElement(blockId) || event.target;
      openPopover({ type: found.block.kind === "break" ? "break" : "session", blockId }, fresh);
      return;
    }
    if (event.key === "Escape") {
      if (state.popover) {
        const trigger = state.popover?.trigger || null;
        closePopover({ restoreFocus: false });
        clearSelection();
        render();
        focusTrigger(trigger);
        return;
      }
      if (state.placementTaskId || state.selectedTaskId || state.selectedCommitmentId || state.selectedBlockId) {
        clearSelection();
        render();
        setStatus("Selection cleared.");
      }
    }
  }
  document.addEventListener("pointerdown", onDocumentPointerDown);
  document.addEventListener("keydown", onKeyDown);

  const nowTimer = window.setInterval(() => {
    if (!el.root?.isConnected) return;
    if (state.stage === "today") renderToday();
    else if (state.stage === "plan") {
      renderTimeline();
      if (state.popover) renderPopoverContent();
    }
  }, 60000);

  window.__neuronetSchedulerRefresh = () => { void refresh(); };
  window.__neuronetSchedulerCleanup = () => {
    document.removeEventListener("pointerdown", onDocumentPointerDown);
    document.removeEventListener("keydown", onKeyDown);
    window.clearInterval(nowTimer);
    if (state.statusTimer) window.clearTimeout(state.statusTimer);
    try { delete window.__neuronetSchedulerRefresh; } catch { window.__neuronetSchedulerRefresh = undefined; }
    try { delete window.__neuronetSchedulerCleanup; } catch { window.__neuronetSchedulerCleanup = undefined; }
  };

  await refresh({ initStage: true });
}
