import { toDateKey, formatEstimateMinutes } from "./tasksModel.js";
import { buildTaskMaintenanceEvent } from "./topicMaintenance.js";
import { occurrenceStatus, completeOccurrence, undoOccurrence } from "./commitmentsModel.js";
import { pushSystemMessage } from "../systemMessages.js";
import {
  SCHEDULER_MIN_BLOCK_MINUTES,
  SCHEDULER_SNAP_MINUTES,
  SCHEDULER_DAY_MINUTES,
  buildAdaptiveTimeline,
  buildSchedulerAnchors,
  buildSchedulerRail,
  clampBlockStart,
  createSchedulerBlock,
  defaultBlockDurationForTask,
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
  upcomingFocusSessions,
  upsertSchedulerTimeEntry,
  upsertSchedulerLogEntry,
  removeSchedulerLogEntry,
  schedulerLogEntries,
  defaultWorkingWindow,
  suggestFocusSlots,
  buildStretchPlan,
  recommendPomodoroRatio,
  nextPomodoroPrompt,
  collectOccupiedIntervals,
  getTimeBand,
  inferHabitTimeBands,
  applyLearnedRatioOverride,
  primaryObjectiveImbalance,
  summarizeRecentFocusByObjective,
  sessionLengthCompletionPattern
} from "./schedulerModel.js";
import {
  loadObjectives,
  saveObjectives,
  createObjective,
  updateObjective,
  removeObjective,
  normalizeObjectiveName,
  groupItemsByObjective,
  normalizeObjectives
} from "./objectivesModel.js";

function cssEscape(value) {
  if (window.CSS && typeof window.CSS.escape === "function") return window.CSS.escape(value);
  return String(value).replace(/[^a-zA-Z0-9_\-]/g, "\\$&");
}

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

// Adaptive timeline geometry is computed per render: occupied 30-minute rows
// expand to fit readable blocks; empty rows stay compact.

export async function initSchedulerTool(deps, context = {}) {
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
    meta: $("schedulerMeta"),
    status: $("schedulerStatus"),
    title: $("schedulerTitle"),
    subtitle: $("schedulerSubtitle"),
    manageObjectives: $("schedulerManageObjectives"),
    primaryPrompt: $("schedulerPrimaryPrompt"),
    objectivesSection: $("schedulerObjectivesSection"),
    scaffoldSystemMessage: $("schedulerScaffoldSystemMessage"),
    viewHome: $("schedulerViewHome"),
    viewPlan: $("schedulerViewPlan"),
    homeView: $("schedulerHomeView"),
    planView: $("schedulerPlanView"),
    homeList: $("schedulerHomeList"),
    homeCount: $("schedulerHomeCount"),
    planNext30: $("schedulerPlanNext30"),
    upcomingList: $("schedulerUpcomingList"),
    upcomingCount: $("schedulerUpcomingCount"),
    objectivesList: $("schedulerObjectivesList"),
    objectivesCount: $("schedulerObjectivesCount"),
    objectiveName: $("schedulerObjectiveName"),
    objectiveTier: $("schedulerObjectiveTier"),
    objectiveAdd: $("schedulerObjectiveAdd"),
    todayList: $("schedulerTodayList"),
    allList: $("schedulerAllList"),
    todayCount: $("schedulerTodayCount"),
    allCount: $("schedulerAllCount"),
    timeline: $("schedulerTimeline"),
    timelineWrap: $("schedulerTimelineWrap"),
    timelineHint: $("schedulerTimelineHint"),
    popover: $("schedulerBlockPopover"),
    popoverEmpty: $("schedulerPopoverEmpty"),
    popoverBody: $("schedulerPopoverBody"),
    popoverTitle: $("schedulerPopoverTitle"),
    popoverSummary: $("schedulerInspectorSummary"),
    popoverDate: $("schedulerPopoverDate"),
    popoverStart: $("schedulerPopoverStart"),
    popoverDuration: $("schedulerPopoverDuration"),
    popoverMinus30: $("schedulerPopoverMinus30"),
    popoverPlus30: $("schedulerPopoverPlus30"),
    popoverDone: $("schedulerPopoverDone"),
    popoverCompleteTask: $("schedulerPopoverCompleteTask"),
    popoverCompleteToday: $("schedulerPopoverCompleteToday"),
    popoverAddAnother: $("schedulerPopoverAddAnother"),
    popoverAddSession: $("schedulerAddSession"),
    popoverAddBreak: $("schedulerAddBreak"),
    popoverLogSession: $("schedulerLogSession"),
    popoverUndoLogSession: $("schedulerUndoLogSession"),
    popoverSuggestTimes: $("schedulerSuggestTimes"),
    popoverStretch: $("schedulerStretch"),
    suggestionPreview: $("schedulerSuggestionPreview"),
    suggestionList: $("schedulerSuggestionList"),
    suggestionNote: $("schedulerSuggestionNote"),
    acceptAllSuggestions: $("schedulerAcceptAllSuggestions"),
    dismissSuggestions: $("schedulerDismissSuggestions"),
    popoverUndoLogSession: $("schedulerUndoLogSession"),
    popoverRemoveBlock: $("schedulerPopoverRemoveBlock"),
    popoverRemoveToday: $("schedulerPopoverRemoveToday"),
    popoverClose: $("schedulerPopoverClose"),
    popoverNote: $("schedulerPopoverNote"),
    targetCustom: $("schedulerTargetCustom"),
    sessionMinutes: $("schedulerSessionMinutes"),
    breakMinutes: $("schedulerBreakMinutes")
  };

  const state = {
    tasks: [],
    commitments: [],
    topics: [],
    objectives: loadObjectives(),
    todayKey: todayKeyLocal(),
    view: "home",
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
    suggestionPreview: null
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

  async function refresh({ rerender = true } = {}) {
    const [tasks, commitments, topics] = await Promise.all([
      getAllTasks(),
      typeof getAllCommitments === "function" ? getAllCommitments() : Promise.resolve([]),
      typeof getAllTopics === "function" ? getAllTopics() : Promise.resolve([])
    ]);
    state.tasks = Array.isArray(tasks) ? tasks : [];
    state.commitments = Array.isArray(commitments) ? commitments : [];
    state.topics = Array.isArray(topics) ? topics : [];
    state.todayKey = todayKeyLocal();
    if (state.selectedTaskId && !taskById(state.selectedTaskId)) state.selectedTaskId = "";
    if (state.selectedBlockId && !findBlockById(state.selectedBlockId)) state.selectedBlockId = "";
    if (state.placementTaskId && !taskById(state.placementTaskId)) state.placementTaskId = "";
    if (rerender) render();
    // Deterministic insight trigger (not inside render): once per day/key, suppressed after first show.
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

  function renderTaskCard(task, { showStageAction = false, showUnstageAction = false } = {}) {
    const selected = state.selectedTaskId === task.id;
    const titleRaw = String(task.title || "Untitled task");
    const title = escapeHtml(titleRaw);
    const meta = taskMetaText(task);
    const estimate = Math.max(SCHEDULER_MIN_BLOCK_MINUTES, defaultBlockDurationForTask(task));
    return `
      <article class="scheduler-task-card ${selected ? "is-selected" : ""}" data-task-id="${escapeHtml(task.id)}" draggable="true" tabindex="0" ${selected ? 'aria-current="true"' : ""} aria-label="Task ${title}">
        <div class="scheduler-task-head">
          <div class="scheduler-task-title" title="${escapeHtml(titleRaw)}">${title}</div>
          ${selected ? `<span class="scheduler-selected-pill">Selected</span>` : ""}
        </div>
        ${meta ? `<div class="scheduler-task-meta"><span>${escapeHtml(meta)}</span></div>` : ""}
        <div class="scheduler-task-actions">
          ${showStageAction ? `<button type="button" class="scheduler-btn primary" data-action="stage-task" data-task-id="${escapeHtml(task.id)}">Add to today</button>` : ""}
          ${showUnstageAction ? `<button type="button" class="scheduler-btn" data-action="unstage-task" data-task-id="${escapeHtml(task.id)}">Remove from today</button>` : ""}
          <button type="button" class="scheduler-btn" data-action="select-task" data-task-id="${escapeHtml(task.id)}">${selected ? "Selected for placement" : "Select for slot"}</button>
        </div>
        <div class="scheduler-task-meta"><span>Default block: ${escapeHtml(formatDuration(estimate))}</span></div>
      </article>`;
  }

  function renderRail() {
    const { todayUnassigned, allTasks } = buildSchedulerRail(state.tasks, state.todayKey);
    if (el.todayCount) el.todayCount.textContent = String(todayUnassigned.length);
    if (el.allCount) el.allCount.textContent = String(allTasks.length);

    if (el.todayList) {
      el.todayList.innerHTML = todayUnassigned.length
        ? todayUnassigned.map((task) => renderTaskCard(task, { showUnstageAction: true })).join("")
        : `<div class="scheduler-empty">No unassigned tasks staged for today. Stage a task from the list below, then place it on the timeline.</div>`;
    }
    if (el.allList) {
      el.allList.innerHTML = allTasks.length
        ? allTasks.map((task) => renderTaskCard(task, { showStageAction: true })).join("")
        : `<div class="scheduler-empty">No other open tasks. All open tasks appear here for triage.</div>`;
    }
  }

  function getTimelineItems() {
    const anchors = buildSchedulerAnchors({ tasks: state.tasks, commitments: state.commitments, todayKey: state.todayKey })
      .map((a) => ({ ...a, itemType: "anchor" }));
    const blocks = [];
    for (const task of state.tasks) {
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
      const label = `Place selected task at ${minutesLabel(m)}`;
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
      parts.push(`
        <button type="button" class="scheduler-block${selected}${done}${taskDone}${current}${past}${overlap}${short}${isBreak}" draggable="${block.done ? "false" : "true"}" data-action="select-block" data-block-id="${escapeHtml(block.id)}" data-task-id="${escapeHtml(block.taskId)}" style="top:${top}px;height:${height}px;left:calc(${left}% + 2px);width:calc(${width}% - 4px);" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
          <div class="scheduler-block-title">${escapeHtml((block.kind === "break" ? "Break · " : "") + block.title)}</div>
          <div class="scheduler-block-time">${escapeHtml(minutesLabel(block.startMinutes))}–${escapeHtml(minutesLabel(block.endMinutes))} · ${escapeHtml(formatDuration(block.durationMinutes))}</div>
          <div class="scheduler-block-badges">
            ${laid.overlaps ? `<span class="scheduler-badge conflict">Overlap</span>` : ""}
            ${block.done ? `<span class="scheduler-badge">${block.kind === "break" ? "Done" : "Logged"}</span>` : ""}
            ${block.taskDone && block.kind !== "break" ? `<span class="scheduler-badge">Task done</span>` : ""}
            ${block.kind === "break" ? `<span class="scheduler-badge">Break</span>` : ""}
          </div>
        </button>`);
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

  function setInspectorEmpty(message = "Select a task or block to plan a session.") {
    state.inspectorKey = "";
    state.inspectorIdentityKey = "";
    hideSuggestionPreview();
    if (el.popoverTitle) el.popoverTitle.textContent = "Plan / Inspector";
    if (el.popoverEmpty) { el.popoverEmpty.style.display = ""; el.popoverEmpty.textContent = message; }
    if (el.popoverBody) el.popoverBody.style.display = "none";
  }

  function setInspectorBodyVisible() {
    if (el.popoverEmpty) el.popoverEmpty.style.display = "none";
    if (el.popoverBody) el.popoverBody.style.display = "";
  }

  function getSelectedOwner() {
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

  function ownerLabel(ownerType) {
    return ownerType === "commitment" ? "commitment" : "task";
  }

  function effectiveSessionMinutes(owner) {
    const intent = (owner && owner.schedulerIntent) ? owner.schedulerIntent : null;
    const fromIntent = Number(intent?.defaultSessionMinutes);
    if (Number.isFinite(fromIntent) && fromIntent > 0) return Math.floor(fromIntent);
    const est = Number(owner?.estimateMinutes);
    if (Number.isFinite(est) && est > 0) return Math.max(SCHEDULER_MIN_BLOCK_MINUTES, Math.floor(est));
    return SCHEDULER_DEFAULT_BLOCK_MINUTES;
  }

  function renderInspector() {
    const sel = getSelectedOwner();
    if (!sel) { setInspectorEmpty(); return; }
    const { ownerType, owner, block, occurrenceDateKey } = sel;
    const isCommitment = ownerType === "commitment";
    const title = String(owner?.title || (isCommitment ? "Untitled commitment" : "Untitled task"));
    setInspectorBodyVisible();
    if (el.popoverTitle) el.popoverTitle.textContent = title;

    const intent = owner?.schedulerIntent || {};
    const target = Number(intent?.targetSessions) > 0 ? Math.floor(Number(intent.targetSessions)) : 0;
    const sessionMinutes = effectiveSessionMinutes(owner);
    const breakMinutes = Number.isFinite(Number(intent?.breakMinutes)) ? Math.max(0, Math.floor(Number(intent.breakMinutes))) : 0;
    const prog = sessionProgress(owner, { dateKey: occurrenceDateKey || state.todayKey });
    const doneCount = prog.doneSessions;
    const targetCount = prog.targetSessions;
    const nextSessionNum = targetCount > 0 ? Math.min(targetCount, doneCount + 1) : (doneCount + 1);

    if (el.targetCustom) el.targetCustom.value = target > 0 ? String(target) : "";
    if (el.sessionMinutes) el.sessionMinutes.value = String(sessionMinutes);
    if (el.breakMinutes) el.breakMinutes.value = String(breakMinutes);
    el.root?.querySelectorAll('[data-target-preset]').forEach((btn) => {
      const n = Number(btn.dataset.targetPreset);
      btn.classList.toggle('primary', targetCount > 0 && n === targetCount);
    });

    const dateKey = normalizeSchedulerDateKey(block?.dateKey || occurrenceDateKey || state.todayKey) || state.todayKey;
    const identityKey = block ? `block:${block.id}` : (ownerType === "commitment" ? `occ:${owner.id}:${occurrenceDateKey || state.todayKey}` : `task:${owner.id}`);
    const selKey = block ? `block:${block.id}:${block.startTime}:${block.durationMinutes}:${block.done ? 1 : 0}` : identityKey;
    const selectionChanged = state.inspectorKey !== selKey;
    const identityChanged = state.inspectorIdentityKey !== identityKey;
    state.inspectorKey = selKey;
    state.inspectorIdentityKey = identityKey;
    if (identityChanged) hideSuggestionPreview();
    if (el.popoverDate && (selectionChanged || block)) el.popoverDate.value = dateKey;
    if (el.popoverStart && (selectionChanged || block)) el.popoverStart.value = block?.startTime || "09:00";
    if (el.popoverDuration && (selectionChanged || block)) el.popoverDuration.value = String(block?.durationMinutes || sessionMinutes);

    const locked = !!(block && block.done === true);
    if (el.popoverStart) el.popoverStart.disabled = locked;
    if (el.popoverDuration) el.popoverDuration.disabled = locked;
    if (el.popoverMinus30) el.popoverMinus30.disabled = locked;
    if (el.popoverPlus30) el.popoverPlus30.disabled = locked;

    if (el.popoverSummary) {
      if (targetCount > 0) {
        el.popoverSummary.textContent = `Session ${nextSessionNum} of ${targetCount} · ${doneCount}/${targetCount} done`;
      } else {
        el.popoverSummary.textContent = doneCount > 0 ? `${doneCount} session${doneCount === 1 ? "" : "s"} logged` : "Set a session target, then add or log sessions.";
      }
    }

    // Buttons
    const logEntries = schedulerLogEntries(owner.timeEntries || [], { dateKey });
    if (el.popoverUndoLogSession) {
      el.popoverUndoLogSession.style.display = logEntries.length ? "" : "none";
    }

    const focusBlocksForDate = taskTodayBlocks(owner, dateKey).filter((b) => b.kind !== "break");
    const hasStretchTarget = block ? block.kind !== "break" : focusBlocksForDate.length > 0;
    if (el.popoverStretch) {
      el.popoverStretch.style.display = hasStretchTarget ? "" : "none";
    }

    if (el.popoverDone) {
      el.popoverDone.style.display = block ? "" : "none";
      if (block) el.popoverDone.textContent = block.done ? "Unmark block done" : "Mark block done";
    }
    if (el.popoverCompleteTask) {
      el.popoverCompleteTask.style.display = !isCommitment ? "" : "none";
      if (!isCommitment) el.popoverCompleteTask.textContent = isTaskDone(owner) ? "Reopen task" : "Complete task";
    }
    if (el.popoverCompleteToday) {
      const show = isCommitment;
      el.popoverCompleteToday.style.display = show ? "" : "none";
      if (show) {
        const status = occurrenceStatus(owner, dateKey);
        el.popoverCompleteToday.textContent = (status === "done" || status === "skipped") ? "Undo today" : "Complete today";
      }
    }
    if (el.popoverRemoveBlock) el.popoverRemoveBlock.style.display = block ? "" : "none";
    if (el.popoverRemoveToday) el.popoverRemoveToday.style.display = (ownerType === "task" && isTaskPlacedToday(owner, state.todayKey)) || (ownerType === "commitment" && taskTodayBlocks(owner, state.todayKey).length > 0) ? "" : "none";
    if (el.popoverAddAnother) el.popoverAddAnother.style.display = block ? "" : "none";

    if (el.popoverNote) {
      const parts = [];
      if (block) parts.push(`Selected ${block.kind === "break" ? "break" : "focus"} block ${block.startTime}–${minutesLabel(blockEndMinutes(block))} (${formatDuration(block.durationMinutes)}).`);
      if (block?.done) parts.push("Logged. Unmark before moving or resizing.");
      if (!block) parts.push(`Add a session on any date, or log a flexible session without a clock block.`);
      if (isCommitment) parts.push(`Commitment occurrence: ${dateKey}.`);
      el.popoverNote.textContent = parts.join(" ");
    }
  }

  function openBlockPopover(blockId) {
    state.selectedBlockId = String(blockId || "");
    const found = findBlockById(state.selectedBlockId);
    if (!found) { closeBlockPopover(); return; }
    state.selectedKind = "block";
    renderInspector();
  }

  function closeBlockPopover() {
    state.selectedBlockId = "";
    el.popover?.classList.remove("has-selection");
    if (state.selectedKind === "block") state.selectedKind = "";
    renderInspector();
  }

  function syncPopoverIfOpen() {
    renderInspector();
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
    try {
      if (ownerType === "commitment") {
        const updated = await addCommitment({ ...owner, schedulerBlocks: remainingBlocks, timeEntries: entries });
        replaceCommitment(updated);
      } else {
        const plannedDate = normalizeSchedulerDateKey(owner.plannedDate) === state.todayKey ? "" : (normalizeSchedulerDateKey(owner.plannedDate) || "");
        const updated = await addTask({ ...owner, plannedDate, schedulerBlocks: remainingBlocks, timeEntries: entries });
        replaceTask(updated);
        if (state.selectedTaskId === ownerId) { state.selectedTaskId = ""; state.selectedKind = ""; }
      }
      if (state.selectedBlockId && blockIds.includes(state.selectedBlockId)) { state.selectedBlockId = ""; state.selectedKind = ""; }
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

  async function addBlockForOwner({ ownerType = "task", ownerId = "", dateKey = state.todayKey, startMinutes = 9 * 60, durationMinutes, kind = "focus" } = {}) {
    const owner = ownerType === "commitment" ? commitmentById(ownerId) : taskById(ownerId);
    if (!owner) return null;
    if (ownerType === "task" && isTaskDone(owner)) { setStatus("Completed tasks cannot be scheduled.", true); return null; }
    const key = normalizeSchedulerDateKey(dateKey) || state.todayKey;
    const dur = Number.isFinite(Number(durationMinutes)) ? Number(durationMinutes) : (kind === "break" ? Math.max(5, Number(owner?.schedulerIntent?.breakMinutes) || 5) : effectiveSessionMinutes(owner));
    const block = createSchedulerBlock({ task: owner, dateKey: key, startMinutes, durationMinutes: dur, kind, createId: makeId });
    if (!block) { setStatus("Could not create block.", true); return null; }
    const nextBlocks = [...normalizeSchedulerBlocks(owner.schedulerBlocks), block];
    const patch = { ...owner, schedulerBlocks: nextBlocks };
    if (ownerType === "task" && key === state.todayKey) patch.plannedDate = state.todayKey;
    try {
      await persistOwner(ownerType, patch);
      state.selectedKind = "block";
      state.selectedBlockId = block.id;
      if (ownerType === "task") { state.selectedTaskId = ""; state.placementTaskId = ""; }
      setStatus(kind === "break" ? "Break added." : "Session added.");
      render();
      return block;
    } catch {
      setStatus("Could not add session.", true);
      return null;
    }
  }

  async function placeTaskAt(taskId, startMinutes, { mode = "place" } = {}) {
    const task = taskById(taskId);
    if (!task) return;
    if (isTaskDone(task)) { setStatus("Completed tasks cannot be scheduled.", true); return; }
    const todayBlocks = taskTodayBlocks(task, state.todayKey);
    const existing = todayBlocks[0] || null;
    if (mode === "add-another") {
      const baseMinutes = clampBlockStart(startMinutes, effectiveSessionMinutes(task), SCHEDULER_SNAP_MINUTES);
      await addBlockForOwner({ ownerType: "task", ownerId: taskId, dateKey: state.todayKey, startMinutes: baseMinutes, durationMinutes: effectiveSessionMinutes(task), kind: "focus" });
      return;
    }

    if (existing) {
      const moved = moveSchedulerBlock(existing, startMinutes, SCHEDULER_SNAP_MINUTES);
      if (!moved) { setStatus("Could not move block.", true); return; }
      const nextBlocks = normalizeSchedulerBlocks(task.schedulerBlocks).map((b) => (b.id === existing.id ? moved : b));
      try {
        const updated = await addTask({ ...task, plannedDate: state.todayKey, schedulerBlocks: nextBlocks });
        replaceTask(updated);
        state.selectedTaskId = "";
        state.placementTaskId = "";
        state.selectedKind = "block";
        state.selectedBlockId = moved.id;
        setStatus("Focus block moved.");
        render();
      } catch {
        setStatus("Could not move block.", true);
      }
      return;
    }

    await addBlockForOwner({ ownerType: "task", ownerId: taskId, dateKey: state.todayKey, startMinutes, durationMinutes: effectiveSessionMinutes(task), kind: "focus" });
  }

  async function moveBlock(blockId, startMinutes) {
    const found = findBlockById(blockId);
    if (!found) return;
    const { ownerType, owner, block } = found;
    if (block.done) { setStatus("Unmark the block before moving it.", true); return; }
    const moved = moveSchedulerBlock(block, startMinutes, SCHEDULER_SNAP_MINUTES);
    if (!moved) return;
    const nextBlocks = normalizeSchedulerBlocks(owner.schedulerBlocks).map((b) => (b.id === block.id ? moved : b));
    try {
      await persistOwner(ownerType, { ...owner, schedulerBlocks: nextBlocks });
      state.selectedBlockId = moved.id;
      state.selectedKind = "block";
      render();
    } catch {
      setStatus("Could not move block.", true);
    }
  }

  async function resizeBlock(blockId, durationMinutes) {
    const found = findBlockById(blockId);
    if (!found) return;
    const { ownerType, owner, block } = found;
    if (block.done) { setStatus("Unmark the block before resizing it.", true); return; }
    const resized = resizeSchedulerBlock(block, durationMinutes);
    if (!resized) return;
    const nextBlocks = normalizeSchedulerBlocks(owner.schedulerBlocks).map((b) => (b.id === block.id ? resized : b));
    try {
      await persistOwner(ownerType, { ...owner, schedulerBlocks: nextBlocks });
      state.selectedBlockId = resized.id;
      state.selectedKind = "block";
      render();
    } catch {
      setStatus("Could not resize block.", true);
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
      setStatus("Block removed.");
      render();
    } catch {
      setStatus("Could not remove block.", true);
    }
  }

  function selectedTaskForPlacement() {
    const id = state.placementTaskId || (state.selectedKind === "task" ? state.selectedTaskId : "");
    return id ? taskById(id) : null;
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

  async function handleSlotClick(startMinutes) {
    const sel = selectedOwnerForPlacement();
    if (!sel) {
      setStatus("Select a task or commitment, then click a time slot to place it.", true);
      return;
    }
    if (sel.ownerType === "commitment") {
      await addBlockForOwner({ ownerType: "commitment", ownerId: sel.ownerId, dateKey: state.todayKey, startMinutes, durationMinutes: effectiveSessionMinutes(commitmentById(sel.ownerId)), kind: "focus" });
      return;
    }
    const mode = state.placementTaskId ? "add-another" : "place";
    await placeTaskAt(sel.ownerId, startMinutes, { mode });
  }

  function onRailClick(event) {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const taskId = btn.dataset.taskId;
    if (action === "stage-task") { void stageTask(taskId); return; }
    if (action === "unstage-task") { void removeTaskFromToday(taskId); return; }
    if (action === "select-task") {
      const next = (state.selectedKind === "task" && state.selectedTaskId === taskId) ? "" : String(taskId || "");
      state.selectedKind = next ? "task" : "";
      state.selectedTaskId = next;
      state.selectedCommitmentId = "";
      state.selectedOccurrenceDateKey = "";
      state.placementTaskId = "";
      render();
      if (state.selectedTaskId) setStatus("Task selected. Click a timeline slot to place a focus block.");
      return;
    }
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
    // rect is already relative to the scroll viewport, so clientY - rect.top
    // is timeline-local pixels; adding wrap.scrollTop would double-count.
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
        setStatus("Unmark the block before moving it.", true);
        return;
      }
      void moveBlock(found.block.id, y);
      return;
    }
    const taskId = raw.startsWith("block:") ? "" : raw || state.dragTaskId;
    if (!taskId) return;
    const startMinutes = clampBlockStart(y, defaultBlockDurationForTask(taskById(taskId)), SCHEDULER_SNAP_MINUTES);
    void placeTaskAt(taskId, startMinutes, { mode: state.placementTaskId === taskId ? "add-another" : "place" });
  }

  function onTimelineClick(event) {
    const slot = event.target.closest('[data-action="slot"]');
    if (slot) {
      const startMinutes = Number(slot.dataset.startMinutes);
      void handleSlotClick(startMinutes);
      return;
    }
    const blockBtn = event.target.closest('[data-action="select-block"]');
    if (blockBtn) {
      const blockId = blockBtn.dataset.blockId;
      state.selectedTaskId = "";
      state.selectedKind = "block";
      state.selectedCommitmentId = "";
      state.selectedOccurrenceDateKey = "";
      openBlockPopover(blockId);
      render();
      return;
    }
  }

  function onPopoverClick(event) {
    const preset = event.target.closest("[data-target-preset]");
    if (preset) {
      const n = Math.floor(Number(preset.dataset.targetPreset));
      if (n >= 1 && n <= 48) {
        if (el.targetCustom) el.targetCustom.value = String(n);
        void saveOwnerIntent({ targetSessions: n });
      }
      return;
    }
    const btn = event.target.closest("button[data-action], button");
    if (!btn) return;
    const id = state.selectedBlockId;
    if (btn === el.popoverClose) {
      state.selectedTaskId = "";
      state.selectedKind = "";
      state.selectedCommitmentId = "";
      state.selectedOccurrenceDateKey = "";
      state.selectedBlockId = "";
      render();
      return;
    }
    if (btn === el.popoverAddSession) { void addSessionFromInspector("focus"); return; }
    if (btn === el.popoverAddBreak) { void addSessionFromInspector("break"); return; }
    if (btn === el.popoverLogSession) { void logSessionFromInspector(); return; }
    if (btn === el.popoverUndoLogSession) { void undoLastLogFromInspector(); return; }
    if (btn === el.popoverCompleteToday) { void completeTodayForSelection(); return; }
    if (btn === el.popoverSuggestTimes) { void suggestTimesForSelection(); return; }
    if (btn === el.popoverStretch) { void stretchSelected(); return; }
    if (btn === el.acceptAllSuggestions) { void acceptAllSuggestions(); return; }
    if (btn === el.dismissSuggestions) { hideSuggestionPreview(); return; }
    if (btn.dataset && btn.dataset.suggestBand) { void suggestTimesForSelection({ bandOverride: String(btn.dataset.suggestBand) }); return; }
    if (btn.dataset && btn.dataset.suggestAccept !== undefined) { void acceptSuggestedSlot(Number(btn.dataset.suggestAccept)); return; }

    if (btn === el.popoverRemoveBlock) { if (id) void removeBlock(id); return; }
    if (btn === el.popoverRemoveToday) {
      const found = findBlockById(id);
      if (found) { void removeOwnerFromToday(found.ownerType, found.owner.id); return; }
      const sel = getSelectedOwner();
      if (sel) { void removeOwnerFromToday(sel.ownerType, sel.owner.id); return; }
      return;
    }
    if (btn === el.popoverMinus30) {
      const found = findBlockById(id);
      if (!found) return;
      void resizeBlock(id, (found.block.durationMinutes || 30) - 30);
      return;
    }
    if (btn === el.popoverPlus30) {
      const found = findBlockById(id);
      if (!found) return;
      void resizeBlock(id, (found.block.durationMinutes || 30) + 30);
      return;
    }
    if (btn === el.popoverAddAnother) {
      const found = findBlockById(id);
      if (!found) return;
      const end = blockEndMinutes(found.block);
      const duration = found.block.kind === "break" ? Math.max(5, Number(found.owner?.schedulerIntent?.breakMinutes) || 5) : effectiveSessionMinutes(found.owner);
      const suggestedStart = clampBlockStart(end, duration, SCHEDULER_SNAP_MINUTES);
      void addBlockForOwner({ ownerType: found.ownerType, ownerId: found.owner.id, dateKey: found.block.dateKey, startMinutes: suggestedStart, durationMinutes: duration, kind: found.block.kind || "focus" });
      return;
    }
    if (btn === el.popoverDone) { if (id) void toggleBlockDone(id); return; }
    if (btn === el.popoverCompleteTask) {
      const found = findBlockById(id);
      if (found && found.ownerType === "task") { void toggleTaskDone(found.owner.id); return; }
      if (state.selectedKind === "task" && state.selectedTaskId) { void toggleTaskDone(state.selectedTaskId); return; }
      return;
    }
  }

  function onPopoverStartChange() {
    const found = findBlockById(state.selectedBlockId);
    if (!found) return;
    const mins = minutesFromTime(el.popoverStart?.value || "");
    if (!Number.isFinite(mins)) { setStatus("Enter a valid start time.", true); return; }
    void moveBlock(found.block.id, mins);
  }

  function onPopoverDurationChange() {
    const found = findBlockById(state.selectedBlockId);
    if (!found) return;
    const val = Number(el.popoverDuration?.value);
    if (!Number.isFinite(val)) { setStatus("Enter a valid duration.", true); return; }
    void resizeBlock(found.block.id, Math.floor(val));
  }

  async function toggleBlockDone(blockId) {
    const found = findBlockById(blockId);
    if (!found) return;
    const { ownerType, owner, block } = found;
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
      state.selectedBlockId = blockId;
      state.selectedKind = "block";
      render();
      setStatus(markingDone ? "Block logged." : "Block unmarked.");
    } catch {
      setStatus("Could not update block.", true);
    }
  }

  async function toggleTaskDone(taskId) {
    const task = taskById(taskId);
    if (!task) return;
    const done = !isTaskDone(task);
    const completedAt = done ? Date.now() : null;
    try {
      const updated = await addTask({ ...task, done, completedAt });
      replaceTask(updated);
      if (state.selectedBlockId) {
        const found = findBlockById(state.selectedBlockId);
        if (found) openBlockPopover(state.selectedBlockId);
      }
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

  function hasPrimaryObjective() {
    return (state.objectives || []).some((o) => o && o.tier === "primary");
  }

  function renderSubtitle() {
    const primary = hasPrimaryObjective();
    if (el.subtitle) {
      el.subtitle.textContent = state.view === "home"
        ? `${state.todayKey} · ${primary ? primaryProgressSummary() : "No primary objective set."}`
        : "Place focus blocks with care. The timeline is the deeper view.";
    }
    if (el.primaryPrompt) {
      el.primaryPrompt.hidden = !(state.view === "home" && !primary);
    }
  }

  function focusObjectives() {
    if (state.view !== "home") {
      setView("home");
      render();
    }
    requestAnimationFrame(() => {
      el.objectivesSection?.scrollIntoView?.({ block: "center", behavior: "smooth" });
      el.objectiveName?.focus?.();
    });
  }

  function setView(view) {
    hideSuggestionPreview();
    state.view = view === "plan" ? "plan" : "home";
    if (el.homeView) el.homeView.style.display = state.view === "home" ? "" : "none";
    if (el.planView) el.planView.style.display = state.view === "plan" ? "flex" : "none";
    el.viewHome?.classList.toggle("active", state.view === "home");
    el.viewPlan?.classList.toggle("active", state.view === "plan");
    if (el.title) el.title.textContent = state.view === "home" ? "Today" : "Plan day";
    renderSubtitle();
    if (state.view === "plan") renderTimeline();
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
      objectiveId: String(task.objectiveId || ""),
      task,
      commitment: null,
      dueDate: task.dueDate || "",
      plannedDate: task.plannedDate || "",
      placedToday: isTaskPlacedToday(task, state.todayKey)
    }));
    const commitmentItems = (flexibleCommitmentOccurrences || [])
      .map((occ) => {
        const status = occurrenceStatus(occ.commitment, state.todayKey);
        return { occ, status };
      })
      .filter(({ status }) => status !== "done" && status !== "skipped")
      .map(({ occ, status }) => ({
        kind: "commitment-occurrence",
        id: occ.id,
        title: occ.title || "Untitled commitment",
        objectiveId: String(occ.objectiveId || ""),
        task: null,
        commitment: occ.commitment,
        occurrenceStatus: status,
        dueDate: state.todayKey,
        plannedDate: "",
        placedToday: false
      }));
    return [...taskItems, ...commitmentItems];
  }

  function primaryProgressSummary() {
    const primaryIds = new Set((state.objectives || []).filter((o) => o.tier === "primary").map((o) => o.id));
    if (!primaryIds.size) return "No primary objective set.";
    let done = 0;
    let planned = 0;
    for (const task of state.tasks || []) {
      if (!task || task.done) continue;
      if (!primaryIds.has(String(task.objectiveId || ""))) continue;
      const focus = (task.schedulerBlocks || []).filter((b) => b && b.kind !== "break" && b.dateKey === state.todayKey);
      planned += focus.length;
      done += focus.filter((b) => b.done).length;
    }
    return planned > 0 ? `Primary today: ${done}/${planned} focus sessions done` : "Primary objectives set.";
  }

  function renderUpcoming() {
    if (!el.upcomingList) return;
    const items = upcomingFocusSessions(state.tasks || [], { fromDateKey: state.todayKey, limit: 12 });
    // include commitment blocks too
    const commitmentSessions = upcomingFocusSessions((state.commitments || []).map((c) => ({ ...c, title: c.title })), { fromDateKey: state.todayKey, limit: 12 });
    // include anchors
    const anchors = buildSchedulerAnchors({ tasks: state.tasks, commitments: state.commitments, todayKey: state.todayKey }).map((a) => ({
      kind: "anchor",
      dateKey: state.todayKey,
      startTime: minutesLabel(a.startMinutes),
      endTime: minutesLabel(a.endMinutes),
      title: a.title,
      meta: a.kind === "commitment" ? "Fixed commitment" : "Fixed task"
    }));
    // future anchors are not expanded; upcoming focus sessions already support future dates.
    const merged = [
      ...anchors.map((a) => ({ sortKey: `${a.dateKey}T${a.startTime}`, html: `
        <div class="scheduler-upcoming-item">
          <div class="scheduler-upcoming-time">${escapeHtml(a.dateKey)} ${escapeHtml(a.startTime)}–${escapeHtml(a.endTime)}</div>
          <div class="scheduler-upcoming-title">${escapeHtml(a.title)}</div>
          <div class="scheduler-upcoming-meta">${escapeHtml(a.meta)}</div>
        </div>` })),
      ...items.map((s) => ({ sortKey: `${s.block.dateKey}T${s.block.startTime}`, html: `
        <div class="scheduler-upcoming-item">
          <div class="scheduler-upcoming-time">${escapeHtml(s.block.dateKey)} ${escapeHtml(s.block.startTime)} · ${escapeHtml(formatDuration(s.block.durationMinutes))}</div>
          <div class="scheduler-upcoming-title">${escapeHtml(s.title)}</div>
          <div class="scheduler-upcoming-meta">${escapeHtml(s.block.done ? "Done" : "Planned")} · ${escapeHtml(s.itemType || "task")}</div>
        </div>` })),
      ...commitmentSessions.map((s) => ({ sortKey: `${s.block.dateKey}T${s.block.startTime}`, html: `
        <div class="scheduler-upcoming-item">
          <div class="scheduler-upcoming-time">${escapeHtml(s.block.dateKey)} ${escapeHtml(s.block.startTime)} · ${escapeHtml(formatDuration(s.block.durationMinutes))}</div>
          <div class="scheduler-upcoming-title">${escapeHtml(s.title)}</div>
          <div class="scheduler-upcoming-meta">${escapeHtml(s.block.done ? "Done" : "Planned")} · commitment</div>
        </div>` }))
    ].sort((a,b) => a.sortKey.localeCompare(b.sortKey)).slice(0, 12);

    if (el.upcomingCount) el.upcomingCount.textContent = String(merged.length);
    el.upcomingList.innerHTML = merged.length ? merged.map((m) => m.html).join("") : `<div class="scheduler-empty">No upcoming sessions or anchors.</div>`;
  }

  function renderHome() {
    if (!el.homeList) return;
    const items = getHomeItems();
    if (el.homeCount) el.homeCount.textContent = String(items.length);
    const groups = groupItemsByObjective(items, state.objectives, { getObjectiveId: (item) => item.objectiveId });
    if (!groups.length) {
      el.homeList.innerHTML = `<div class="scheduler-empty">No open tasks or flexible commitments due today.</div>`;
      return;
    }
    el.homeList.innerHTML = groups.map((group) => {
      const isPrimary = group.objective?.tier === "primary";
      const isFallback = !group.objective || group.objective.isFallback === true;
      const label = isFallback ? "Other work" : (group.objective?.name || "Other work");
      const tierPill = isFallback
        ? ""
        : `<span class="scheduler-pill ${isPrimary ? "primary" : ""}">${isPrimary ? "Primary" : "Secondary"}</span>`;
      const cards = group.items.map((item) => {
        if (item.kind === "commitment-occurrence") {
          const selected = state.selectedKind === "commitment-occurrence" && `${state.selectedCommitmentId}:${state.selectedOccurrenceDateKey}` === item.id;
          const titleRaw = String(item.title || "Untitled commitment");
          return `
            <article class="scheduler-task-card ${selected ? "is-selected" : ""}" data-home-id="${escapeHtml(item.id)}" data-home-kind="commitment-occurrence" ${selected ? 'aria-current="true"' : ""}>
              <div class="scheduler-task-head">
                <div class="scheduler-task-title" title="${escapeHtml(titleRaw)}">${escapeHtml(titleRaw)}</div>
                ${selected ? `<span class="scheduler-selected-pill">Selected</span>` : ""}
              </div>
              <div class="scheduler-task-meta"><span>Flexible commitment · due today</span></div>
              <div class="scheduler-task-actions">
                <button type="button" class="scheduler-btn ${selected ? "primary" : ""}" data-action="select-home" data-home-id="${escapeHtml(item.id)}" data-home-kind="commitment-occurrence">${selected ? "Selected" : "Select"}</button>
              </div>
            </article>`;
        }
        const task = item.task;
        const selected = state.selectedTaskId === task.id;
        const prog = sessionProgress(task, { dateKey: state.todayKey });
        const progLabel = prog.hasTarget ? `${prog.doneSessions}/${prog.targetSessions} sessions${prog.remainingSessions > 0 ? ` · ${prog.remainingSessions} left` : ""}` : (task.estimateMinutes ? `${formatDuration(task.estimateMinutes)} estimate` : "No session target");
        const titleRaw = String(task.title || "Untitled task");
        return `
          <article class="scheduler-task-card ${selected ? "is-selected" : ""}" data-task-id="${escapeHtml(task.id)}" ${selected ? 'aria-current="true"' : ""}>
            <div class="scheduler-task-head">
              <div class="scheduler-task-title" title="${escapeHtml(titleRaw)}">${escapeHtml(titleRaw)}</div>
              ${selected ? `<span class="scheduler-selected-pill">Selected</span>` : ""}
            </div>
            <div class="scheduler-task-meta">
              <span>${escapeHtml(progLabel)}</span>
              ${task.dueDate ? `<span>Due ${escapeHtml(task.dueDate)}</span>` : `<span>No due date</span>`}
              ${item.placedToday ? `<span>Scheduled today</span>` : ``}
            </div>
            <div class="scheduler-task-actions">
              <button type="button" class="scheduler-btn ${selected ? "primary" : ""}" data-action="select-home" data-home-id="${escapeHtml(task.id)}" data-home-kind="task">${selected ? "Selected" : "Select"}</button>
              <button type="button" class="scheduler-btn" data-action="plan-day-for" data-task-id="${escapeHtml(task.id)}">Plan day</button>
            </div>
          </article>`;
      }).join("");
      return `
        <div class="scheduler-group">
          <div class="scheduler-group-title"><span>${escapeHtml(label)}</span>${tierPill}</div>
          <div class="scheduler-task-list">${cards}</div>
        </div>`;
    }).join("");
  }

  async function planNext30m() {
    if (state.selectedKind === "commitment-occurrence") {
      setStatus("Select a task to plan next 30m. Commitment sessions can be added in Plan day (Slice 4).", true);
      return;
    }
    const items = getHomeItems().filter((i) => i.kind === "task");
    if (!items.length) { setStatus("No open tasks to plan.", true); return; }
    // bias: selected task, else primary objective tasks, else any
    const primaryIds = new Set((state.objectives || []).filter((o) => o.tier === "primary").map((o) => o.id));
    let candidate = null;
    if (state.selectedKind === "task" && state.selectedTaskId) candidate = items.find((i) => i.id === state.selectedTaskId) || null;
    if (!candidate) candidate = items.find((i) => primaryIds.has(String(i.objectiveId || "")) && !i.placedToday) || items.find((i) => primaryIds.has(String(i.objectiveId || ""))) || items.find((i) => !i.placedToday) || items[0];
    if (!candidate) { setStatus("No task available to plan.", true); return; }
    const anchors = buildSchedulerAnchors({ tasks: state.tasks, commitments: state.commitments, todayKey: state.todayKey });
    const todayBlocks = [];
    for (const task of state.tasks) for (const block of taskTodayBlocks(task, state.todayKey)) todayBlocks.push(block);
    for (const commitment of (state.commitments || [])) for (const block of taskTodayBlocks(commitment, state.todayKey)) todayBlocks.push(block);
    const slot = nextAvailableSlot({ blocks: todayBlocks, anchors, dateKey: state.todayKey, nowMinutes: nowMinutesLocal(), durationMinutes: 30, snap: SCHEDULER_SNAP_MINUTES });
    if (!slot) {
      setStatus("No free 30-minute slot left today. Open Plan day to adjust.", true);
      setView("plan");
      render();
      return;
    }
    state.selectedTaskId = candidate.id;
    const mode = isTaskPlacedToday(candidate.task, state.todayKey) ? "add-another" : "place";
    await placeTaskAt(candidate.id, slot.startMinutes, { mode });
    setStatus(`Planned ${candidate.title} at ${slot.startTime}.`);
  }

  function renderObjectives() {
    if (!el.objectivesList) return;
    const objectives = state.objectives || [];
    if (el.objectivesCount) el.objectivesCount.textContent = String(objectives.length);
    if (!objectives.length) {
      el.objectivesList.innerHTML = `<div class="scheduler-empty" style="padding:8px;">No objectives yet. Add one to group work.</div>`;
      return;
    }
    el.objectivesList.innerHTML = objectives.map((obj) => `
      <div class="scheduler-task-card" style="padding:8px;gap:6px;">
        <div class="scheduler-task-title" style="font-size:0.84rem;">${escapeHtml(obj.name)}</div>
        <div class="scheduler-task-meta"><span>${obj.tier === "primary" ? "Primary" : "Secondary"}</span></div>
        <div class="scheduler-task-actions">
          <button type="button" class="scheduler-btn small" data-obj-action="toggle-tier" data-obj-id="${escapeHtml(obj.id)}">${obj.tier === "primary" ? "Make secondary" : "Make primary"}</button>
          <button type="button" class="scheduler-btn small" data-obj-action="rename" data-obj-id="${escapeHtml(obj.id)}">Rename</button>
          <button type="button" class="scheduler-btn small" data-obj-action="delete" data-obj-id="${escapeHtml(obj.id)}">Remove</button>
        </div>
      </div>`).join("");
  }

  async function clearObjectiveAssignments(objectiveId) {
    const id = String(objectiveId || "").trim();
    if (!id) return;
    const taskUpdates = state.tasks.filter((t) => String(t?.objectiveId || "") === id);
    for (const task of taskUpdates) {
      try {
        const updated = await addTask({ ...task, objectiveId: "" });
        replaceTask(updated);
      } catch {}
    }
    if (typeof addCommitment === "function") {
      const commitmentUpdates = state.commitments.filter((c) => String(c?.objectiveId || "") === id);
      for (const commitment of commitmentUpdates) {
        try {
          const updated = await addCommitment({ ...commitment, objectiveId: "" });
          state.commitments = state.commitments.map((c) => c.id === updated.id ? updated : c);
        } catch {}
      }
    }
  }

  async function handleObjectiveAction(action, objectiveId) {
    const id = String(objectiveId || "").trim();
    const objectives = state.objectives || [];
    const obj = objectives.find((item) => item.id === id);
    if (!obj) return;
    if (action === "toggle-tier") {
      state.objectives = saveObjectives(updateObjective(id, { tier: obj.tier === "primary" ? "secondary" : "primary" }, objectives));
      renderObjectives();
      renderMeta();
      renderSubtitle();
      return;
    }
    if (action === "rename") {
      const nextName = window.prompt("Rename objective", obj.name);
      if (nextName == null) return;
      const name = normalizeObjectiveName(nextName);
      if (!name) { setStatus("Objective name cannot be empty.", true); return; }
      state.objectives = saveObjectives(updateObjective(id, { name }, objectives));
      renderObjectives();
      return;
    }
    if (action === "delete") {
      const ok = window.confirm(`Remove objective "${obj.name}"? Tasks and commitments will remain and move to Uncategorised.`);
      if (!ok) return;
      state.objectives = saveObjectives(removeObjective(id, objectives));
      await clearObjectiveAssignments(id);
      renderObjectives();
      renderMeta();
      renderSubtitle();
      setStatus("Objective removed.");
    }
  }

  function addObjectiveFromInput() {
    const name = normalizeObjectiveName(el.objectiveName?.value || "");
    const tier = el.objectiveTier?.value === "primary" ? "primary" : "secondary";
    if (!name) { setStatus("Objective name cannot be empty.", true); return; }
    const result = createObjective({ name, tier }, state.objectives || []);
    state.objectives = saveObjectives(result.objectives);
    if (el.objectiveName) el.objectiveName.value = "";
    renderObjectives();
    renderMeta();
    renderSubtitle();
    setStatus("Objective added.");
  }

  function renderMeta() {
    if (!el.meta) return;
    const { todayUnassigned, allTasks } = buildSchedulerRail(state.tasks, state.todayKey);
    const placedCount = state.tasks.filter((task) => taskTodayBlocks(task, state.todayKey).length > 0).length;
    el.meta.textContent = `${placedCount} placed · ${todayUnassigned.length} staged · ${allTasks.length + todayUnassigned.length} open for triage`;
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
    const map = readInsightSuppressions();
    return Boolean(map[key]);
  }

  function markInsightShown(key) {
    if (!key) return;
    const map = readInsightSuppressions();
    map[key] = { at: Date.now(), day: state.todayKey };
    // keep small
    const keys = Object.keys(map);
    if (keys.length > 40) {
      keys.sort((a,b)=>Number(map[a]?.at||0)-Number(map[b]?.at||0));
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
    // Deterministic, once-per-day-per-insight-key, suppressed after first show (dismiss or timeout).
    const candidates = [];
    const result = primaryObjectiveImbalance({ tasks: state.tasks || [], commitments: state.commitments || [], objectives: state.objectives || [], dateKey: state.todayKey });
    const primaryNames = (state.objectives || []).filter((o) => o && o.tier === "primary").map((o) => o.name).filter(Boolean);
    const primaryLabel = primaryNames.length === 1 ? `"${primaryNames[0]}"` : (primaryNames.length > 1 ? "primary objectives" : "Primary objective");

    if (result.primaryHasNoPlan) {
      candidates.push({
        dedupeKey: `sched-primary-none-${state.todayKey}`,
        text: `${primaryLabel} has no focus blocks planned today.`,
        action: { label: "Open Plan", onClick: () => { setView("plan"); render(); } }
      });
    } else if (result.otherAhead) {
      candidates.push({
        dedupeKey: `sched-primary-balance-${state.todayKey}`,
        text: `Today: ${result.primaryDone}/${result.primaryPlanned} primary focus sessions done, ${result.otherDone}/${result.otherPlanned} on other objectives.`,
        action: { label: "Open Plan", onClick: () => { setView("plan"); render(); } }
      });
    }

    // 7-day planned vs completed by objective (focus only, includes commitments)
    const from = daysAgoKey(6);
    const summary = summarizeRecentFocusByObjective({ tasks: state.tasks || [], commitments: state.commitments || [], objectives: state.objectives || [], fromDateKey: from, toDateKey: state.todayKey });
    const withPlan = summary.filter((r) => r.plannedSessions > 0);
    const totalPlanned = withPlan.reduce((s,r)=>s+r.plannedSessions,0);
    const totalDone = withPlan.reduce((s,r)=>s+r.doneSessions,0);
    if (totalPlanned >= 4) {
      // find most behind objective
      const behind = withPlan
        .map((r) => ({ ...r, gap: r.plannedSessions - r.doneSessions, rate: r.plannedSessions ? r.doneSessions / r.plannedSessions : 1 }))
        .sort((a,b)=> (b.gap - a.gap) || (a.rate - b.rate))[0];
      if (behind && behind.gap >= 2 && behind.rate <= 0.5) {
        candidates.push({
          dedupeKey: `sched-7d-gap-${state.todayKey}-${behind.objectiveId || "none"}`,
          text: `Last 7 days: ${behind.doneSessions}/${behind.plannedSessions} focus sessions completed for ${behind.objectiveName}.`,
          action: { label: "Open Plan", onClick: () => { setView("plan"); render(); } }
        });
      } else if ((totalPlanned - totalDone) >= 3) {
        candidates.push({
          dedupeKey: `sched-7d-total-${state.todayKey}`,
          text: `Last 7 days: ${totalDone}/${totalPlanned} planned focus sessions completed across objectives.`,
          action: { label: "Open Plan", onClick: () => { setView("plan"); render(); } }
        });
      }
    }

    // session-length completion pattern
    const pattern = sessionLengthCompletionPattern({ tasks: state.tasks || [], commitments: state.commitments || [], minSamplesPerBucket: 3, toDateKey: state.todayKey });
    if (pattern.confident && pattern.betterMinutes && pattern.worseMinutes) {
      candidates.push({
        dedupeKey: `sched-session-pattern-${state.todayKey}-${pattern.betterMinutes}-${pattern.worseMinutes}`,
        text: `Recent pattern: ${pattern.betterMinutes}m sessions were completed more often than ${pattern.worseMinutes}m sessions.`,
        action: { label: "Suggest times", onClick: () => { void suggestTimesForSelection(); } }
      });
    }

    // one at a time: first not-yet-shown
    for (const c of candidates) {
      if (insightWasShown(c.dedupeKey)) continue;
      markInsightShown(c.dedupeKey);
      pushSystemMessage({ text: c.text, dedupeKey: c.dedupeKey, tone: "info", ttlMs: 12000, action: c.action });
      return;
    }
  }

  function render() {
    if (!el.root?.isConnected) return;
    renderObjectives();
    renderMeta();
    renderSubtitle();
    if (el.title) el.title.textContent = state.view === "home" ? "Today" : "Plan day";
    if (el.homeView) el.homeView.style.display = state.view === "home" ? "" : "none";
    if (el.planView) el.planView.style.display = state.view === "plan" ? "flex" : "none";
    el.viewHome?.classList.toggle("active", state.view === "home");
    el.viewPlan?.classList.toggle("active", state.view === "plan");
    renderHome();
    renderUpcoming();
    renderRail();
    renderTimeline();
    if (el.popoverDone) el.popoverDone.style.display = "";
    if (el.popoverCompleteTask) el.popoverCompleteTask.style.display = "";
    if (el.popoverAddAnother) el.popoverAddAnother.style.display = "";
    syncPopoverIfOpen();
  }

  async function saveOwnerIntent(patch) {
    const sel = getSelectedOwner();
    if (!sel) return;
    const { ownerType, owner } = sel;
    const current = (owner && owner.schedulerIntent && typeof owner.schedulerIntent === "object") ? owner.schedulerIntent : {};
    let nextIntent = { ...current, ...patch };
    if (current.learnedRatio && (Object.prototype.hasOwnProperty.call(patch, "defaultSessionMinutes") || Object.prototype.hasOwnProperty.call(patch, "breakMinutes"))) {
      nextIntent = applyLearnedRatioOverride(current, { defaultSessionMinutes: nextIntent.defaultSessionMinutes, breakMinutes: nextIntent.breakMinutes });
      // preserve any other patched fields
      for (const [k,v] of Object.entries(patch)) { if (k !== "defaultSessionMinutes" && k !== "breakMinutes") nextIntent[k] = v; }
    }
    for (const k of Object.keys(nextIntent)) { if (nextIntent[k] === null || nextIntent[k] === undefined) delete nextIntent[k]; }
    try {
      await persistOwner(ownerType, { ...owner, schedulerIntent: nextIntent });
      render();
    } catch {
      setStatus("Could not save session settings.", true);
    }
  }

  async function addSessionFromInspector(kind = "focus") {
    const sel = getSelectedOwner();
    if (!sel) { setStatus("Select a task or commitment first.", true); return; }
    const { ownerType, owner } = sel;
    const dateKey = normalizeSchedulerDateKey(el.popoverDate?.value || "") || (state.selectedOccurrenceDateKey || state.todayKey);
    const start = minutesFromTime(el.popoverStart?.value || "09:00");
    const duration = Math.max(5, Math.floor(Number(el.popoverDuration?.value) || effectiveSessionMinutes(owner)));
    const actualKind = kind === "break" ? "break" : "focus";
    const dur = actualKind === "break" ? Math.max(5, Math.floor(Number(el.breakMinutes?.value) || duration || 5)) : duration;
    await addBlockForOwner({ ownerType, ownerId: owner.id, dateKey, startMinutes: start, durationMinutes: dur, kind: actualKind });
  }

  async function logSessionFromInspector() {
    if (state.loggingSession) return;
    const sel = getSelectedOwner();
    if (!sel) { setStatus("Select a task or commitment first.", true); return; }
    const { ownerType, owner, occurrenceDateKey } = sel;
    const dateKey = normalizeSchedulerDateKey(el.popoverDate?.value || "") || occurrenceDateKey || state.todayKey;
    const minutes = Math.max(5, Math.floor(Number(el.sessionMinutes?.value) || effectiveSessionMinutes(owner) || 30));
    // Deterministic per-owner/date sequence: next unused index.
    // Rapid double-clicks are guarded by state.loggingSession; deterministic ID also dedupes.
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

  async function undoLastLogFromInspector() {
    const sel = getSelectedOwner();
    if (!sel) return;
    const { ownerType, owner, occurrenceDateKey } = sel;
    const dateKey = normalizeSchedulerDateKey(el.popoverDate?.value || "") || occurrenceDateKey || state.todayKey;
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
    const sel = getSelectedOwner();
    if (!sel || sel.ownerType !== "commitment") return;
    const commitment = sel.owner;
    const dateKey = normalizeSchedulerDateKey(el.popoverDate?.value || "") || sel.occurrenceDateKey || state.todayKey;
    const status = occurrenceStatus(commitment, dateKey);
    try {
      const updated = (status === "done" || status === "skipped") ? undoOccurrence(commitment, dateKey) : completeOccurrence(commitment, dateKey);
      const saved = await addCommitment(updated);
      replaceCommitment(saved);
      render();
      setStatus((status === "done" || status === "skipped") ? "Occurrence reopened." : "Occurrence completed for today.");
    } catch {
      setStatus("Could not update occurrence.", true);
    }
  }

  function getSuggestionContext() {
    const sel = getSelectedOwner();
    if (!sel) return null;
    const { ownerType, owner, occurrenceDateKey } = sel;
    const dateKey = normalizeSchedulerDateKey(el.popoverDate?.value || "") || occurrenceDateKey || state.todayKey;
    const sessionMinutes = Math.max(5, Math.floor(Number(el.sessionMinutes?.value) || effectiveSessionMinutes(owner) || 30));
    const breakMinutes = Math.max(0, Math.floor(Number(el.breakMinutes?.value) || Number(owner?.schedulerIntent?.breakMinutes) || 0));
    const target = Math.max(1, Math.floor(Number(owner?.schedulerIntent?.targetSessions) || 1));
    const done = sessionProgress(owner, { dateKey }).doneSessions;
    const remaining = Math.max(1, target - done);
    return { ownerType, owner, dateKey, sessionMinutes, breakMinutes, remaining, target };
  }

  async function ensurePomodoroRatioForOwner(ownerType, owner) {
    const prompt = nextPomodoroPrompt({ intent: owner?.schedulerIntent, effortLevel: owner?.effortLevel, estimateMinutes: owner?.estimateMinutes });
    const title = String(owner?.title || "this item").trim() || "this item";
    if (prompt.mode === "auto") {
      // Auto-apply learned ratio (no dialog). User can still override session/break inputs.
      return { focusMinutes: prompt.suggested.focusMinutes, breakMinutes: prompt.suggested.breakMinutes, owner };
    }
    if (prompt.mode === "reuse") {
      const ok = window.confirm(`Reuse ${prompt.suggested.label} for "${title}"?`);
      if (ok) {
        const intent = { ...(owner.schedulerIntent || {}), defaultSessionMinutes: prompt.suggested.focusMinutes, breakMinutes: prompt.suggested.breakMinutes, learnedRatio: { focusMinutes: prompt.suggested.focusMinutes, breakMinutes: prompt.suggested.breakMinutes, samples: Math.max(1, Number(owner?.schedulerIntent?.learnedRatio?.samples || 1)) + 1, updatedAt: Date.now(), autoApply: true } };
        const saved = await persistOwner(ownerType, { ...owner, schedulerIntent: intent });
        pushSystemMessage({ text: `I'll use ${prompt.suggested.label} for ${title} from now on. You can change it any time.`, dedupeKey: `scheduler-ratio-${saved.id}`, tone: "info", ttlMs: 9000 });
        return { focusMinutes: prompt.suggested.focusMinutes, breakMinutes: prompt.suggested.breakMinutes, owner: saved };
      }
      return { focusMinutes: Math.max(5, Math.floor(Number(el.sessionMinutes?.value) || prompt.recommended.focusMinutes)), breakMinutes: Math.max(0, Math.floor(Number(el.breakMinutes?.value) || prompt.recommended.breakMinutes)), owner };
    }
    const ok = window.confirm(`Use ${prompt.recommended.label} focus/break rhythm for "${title}"?`);
    if (ok) {
      const intent = { ...(owner.schedulerIntent || {}), defaultSessionMinutes: prompt.recommended.focusMinutes, breakMinutes: prompt.recommended.breakMinutes, learnedRatio: { focusMinutes: prompt.recommended.focusMinutes, breakMinutes: prompt.recommended.breakMinutes, samples: 1, updatedAt: Date.now(), autoApply: false } };
      const saved = await persistOwner(ownerType, { ...owner, schedulerIntent: intent });
      pushSystemMessage({ text: `Saved ${prompt.recommended.label} for ${title}. I'll ask once more before using it automatically.`, dedupeKey: `scheduler-ratio-${saved.id}`, tone: "info", ttlMs: 9000 });
      return { focusMinutes: prompt.recommended.focusMinutes, breakMinutes: prompt.recommended.breakMinutes, owner: saved };
    }
    return { focusMinutes: Math.max(5, Math.floor(Number(el.sessionMinutes?.value) || prompt.recommended.focusMinutes)), breakMinutes: Math.max(0, Math.floor(Number(el.breakMinutes?.value) || prompt.recommended.breakMinutes)), owner };
  }

  function hideSuggestionPreview() {
    state.suggestionPreview = null;
    if (el.suggestionPreview) el.suggestionPreview.style.display = "none";
    if (el.suggestionList) el.suggestionList.innerHTML = "";
    if (el.suggestionNote) el.suggestionNote.textContent = "";
  }

  function renderSuggestionPreview() {
    const p = state.suggestionPreview;
    if (!p || !el.suggestionPreview) { hideSuggestionPreview(); return; }
    el.suggestionPreview.style.display = "";
    if (el.suggestionNote) el.suggestionNote.textContent = p.note || "";
    if (el.suggestionList) {
      const bandChoices = (Array.isArray(p.habitBands) && p.habitBands.length > 1)
        ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            ${p.habitBands.map((band) => `<button type="button" class="scheduler-btn small ${p.chosenBand===band?"primary":""}" data-suggest-band="${escapeHtml(band)}">${escapeHtml(band[0].toUpperCase()+band.slice(1))}</button>`).join("")}
          </div>`
        : "";
      const slotsHtml = p.slots.map((s, idx) => `
        <div style="display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 8px;border:1px solid rgba(var(--overlay-rgb),0.1);border-radius:8px;">
          <span style="font-size:0.8rem;">${escapeHtml(s.startTime)}–${escapeHtml(s.endTime)} · ${escapeHtml(formatDuration(s.durationMinutes))}${s.kind==="break"?" · break":""}</span>
          <button type="button" class="scheduler-btn small" data-suggest-accept="${idx}">Accept</button>
        </div>`).join("") || `<div class="scheduler-popover-note">No suggestions.</div>`;
      el.suggestionList.innerHTML = bandChoices + slotsHtml;
    }
  }

  function bandWindow(band, baseWin) {
    const starts = { morning: 8 * 60, afternoon: 12 * 60, evening: 17 * 60, night: 20 * 60 };
    const ends = { morning: 12 * 60, afternoon: 17 * 60, evening: 21 * 60, night: 22 * 60 };
    const start = Math.max(baseWin.startMinutes, starts[band] ?? baseWin.startMinutes);
    const end = Math.min(baseWin.endMinutes, ends[band] ?? baseWin.endMinutes);
    if (end - start < SCHEDULER_MIN_BLOCK_MINUTES) return baseWin;
    return { startMinutes: start, endMinutes: end };
  }

  async function suggestTimesForSelection({ bandOverride = "" } = {}) {
    const ctx = getSuggestionContext();
    if (!ctx) { setStatus("Select a task or commitment first.", true); return; }
    let { ownerType, owner, dateKey, sessionMinutes, breakMinutes, remaining } = ctx;
    const ratio = await ensurePomodoroRatioForOwner(ownerType, owner);
    owner = ratio.owner || owner;
    sessionMinutes = ratio.focusMinutes || sessionMinutes;
    breakMinutes = ratio.breakMinutes;
    if (el.sessionMinutes) el.sessionMinutes.value = String(sessionMinutes);
    if (el.breakMinutes) el.breakMinutes.value = String(breakMinutes);
    const isToday = dateKey === todayKeyLocal();
    const baseWin = isToday ? defaultWorkingWindow(nowMinutesLocal()) : { startMinutes: 8 * 60, endMinutes: 22 * 60 };
    const today = todayKeyLocal();
    const obs = normalizeSchedulerBlocks(owner.schedulerBlocks)
      .filter((b)=>b && b.kind!=='break' && normalizeSchedulerDateKey(b.dateKey) && normalizeSchedulerDateKey(b.dateKey) <= today)
      .map((b)=>({ minutes: minutesFromTime(b.startTime), at: Date.parse(String(b.dateKey||'')+'T00:00:00') || 0 }));
    const habit = inferHabitTimeBands(obs, { minObservations: 3, recentLimit: 20 });
    const bandStart = { morning: 9*60, afternoon: 13*60, evening: 18*60, night: 20*60 };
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
    const currentStart = String(el.popoverStart?.value || "").trim();
    const isDefaultStart = !currentStart || currentStart === "09:00";
    if (chosenBand && el.popoverStart && (bandOverride || isDefaultStart)) {
      el.popoverStart.value = minutesLabel(Math.max(win.startMinutes, bandStart[chosenBand] ?? win.startMinutes));
    }
    const blocks = [];
    for (const t of state.tasks) for (const b of taskTodayBlocks(t, dateKey)) blocks.push(b);
    for (const c of (state.commitments || [])) for (const b of taskTodayBlocks(c, dateKey)) blocks.push(b);
    const anchors = buildSchedulerAnchors({ tasks: state.tasks, commitments: state.commitments, todayKey: dateKey });
    const result = suggestFocusSlots({ blocks, anchors, dateKey, nowMinutes: nowMinutesLocal(), windowStartMinutes: win.startMinutes, windowEndMinutes: win.endMinutes, sessionMinutes, breakMinutes, count: remaining, snap: SCHEDULER_SNAP_MINUTES });
    const previewSlots = [];
    for (let i = 0; i < result.slots.length; i++) {
      const s = result.slots[i];
      previewSlots.push({ ...s, kind: "focus" });
      if (breakMinutes > 0 && i < result.slots.length - 1) {
        const bStart = s.endMinutes;
        const bEnd = bStart + breakMinutes;
        if (bEnd <= result.windowEndMinutes) previewSlots.push({ dateKey, startMinutes: bStart, endMinutes: bEnd, startTime: minutesLabel(bStart), endTime: minutesLabel(bEnd), durationMinutes: breakMinutes, kind: "break" });
      }
    }
    const noteParts = [`Window ${minutesLabel(result.windowStartMinutes)}–${minutesLabel(result.windowEndMinutes)}. ${result.slots.length} focus slot(s) suggested.`];
    if (habitNote) noteParts.push(habitNote);
    if (result.remaining > 0) noteParts.push(`${result.remaining} session(s) could not fit. No existing blocks were moved.`);
    if (result.slots.length === 0) noteParts.push("No free space found in this window.");
    state.suggestionPreview = { ownerType, ownerId: owner.id, dateKey, slots: previewSlots, note: noteParts.join(" "), habitBands, chosenBand };
    renderSuggestionPreview();
  }

  function previewMatchesSelection(p) {
    if (!p) return false;
    const sel = getSelectedOwner();
    if (!sel) return false;
    if (sel.ownerType !== p.ownerType || String(sel.owner?.id || "") !== String(p.ownerId || "")) return false;
    const currentDate = normalizeSchedulerDateKey(el.popoverDate?.value || "") || sel.occurrenceDateKey || state.todayKey;
    if (normalizeSchedulerDateKey(p.dateKey) !== normalizeSchedulerDateKey(currentDate)) return false;
    return true;
  }

  async function acceptSuggestedSlot(index) {
    const p = state.suggestionPreview;
    if (!p) return;
    if (!previewMatchesSelection(p)) { hideSuggestionPreview(); setStatus("Suggestion no longer matches the selected item.", true); return; }
    const slot = p.slots[index];
    if (!slot) return;
    await addBlockForOwner({ ownerType: p.ownerType, ownerId: p.ownerId, dateKey: p.dateKey, startMinutes: slot.startMinutes, durationMinutes: slot.durationMinutes, kind: slot.kind || "focus" });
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
      await addBlockForOwner({ ownerType: p.ownerType, ownerId: p.ownerId, dateKey: p.dateKey, startMinutes: slot.startMinutes, durationMinutes: slot.durationMinutes, kind: slot.kind || "focus" });
    }
  }

  async function stretchSelected() {
    const sel = getSelectedOwner();
    if (!sel) { setStatus("Select a task or commitment first.", true); return; }
    const { ownerType, owner, block, occurrenceDateKey } = sel;
    let baseBlock = block;
    if (!baseBlock) {
      // use last today block if any
      const day = normalizeSchedulerDateKey(el.popoverDate?.value || "") || occurrenceDateKey || state.todayKey;
      const blocks = taskTodayBlocks(owner, day).filter((b) => b.kind !== "break");
      baseBlock = blocks[blocks.length - 1] || null;
    }
    if (!baseBlock) { setStatus("Select a focus block to stretch, or add a session first.", true); return; }
    const totalStr = window.prompt("Total minutes for this focus (e.g. 90):", String(Math.max((baseBlock.durationMinutes || 30) * 3, 90)));
    if (totalStr == null) return;
    const totalMinutes = Math.max(5, Math.floor(Number(totalStr) || 0));
    const ratio = await ensurePomodoroRatioForOwner(ownerType, owner);
    const useOwner = ratio.owner || owner;
    const sessionMinutes = ratio.focusMinutes || effectiveSessionMinutes(useOwner);
    const breakMinutes = ratio.breakMinutes;
    const dateKey = baseBlock.dateKey || state.todayKey;
    const dayBlocks = [];
    for (const t of state.tasks) for (const b of taskTodayBlocks(t, dateKey)) dayBlocks.push(b);
    for (const c of (state.commitments || [])) for (const b of taskTodayBlocks(c, dateKey)) dayBlocks.push(b);
    const anchors = buildSchedulerAnchors({ tasks: state.tasks, commitments: state.commitments, todayKey: dateKey });
    const plan = buildStretchPlan({ block: baseBlock, blocks: dayBlocks, anchors, dateKey, totalMinutes, sessionMinutes, breakMinutes, snap: SCHEDULER_SNAP_MINUTES });
    if (!plan.blocksToAdd.length && !plan.breaksToAdd.length) { setStatus("Nothing to add. The selected block already meets that total.", true); return; }
    // preview
    const previewSlots = [];
    // interleave by start time
    const all = [...plan.breaksToAdd.map((b) => ({ ...b, kind: "break" })), ...plan.blocksToAdd.map((b) => ({ ...b, kind: "focus" }))];
    all.sort((a,b)=>minutesFromTime(a.startTime)-minutesFromTime(b.startTime));
    for (const b of all) previewSlots.push({ dateKey, startMinutes: minutesFromTime(b.startTime), endMinutes: minutesFromTime(b.startTime) + b.durationMinutes, startTime: b.startTime, endTime: minutesLabel(minutesFromTime(b.startTime)+b.durationMinutes), durationMinutes: b.durationMinutes, kind: b.kind });
    const note = plan.conflict ? `Some sessions did not fit (${plan.remainingMinutes} min remaining). No existing blocks were moved.` : `Stretch plan: ${plan.blocksToAdd.length} focus block(s)${plan.breaksToAdd.length ? ` and ${plan.breaksToAdd.length} break(s)` : ""}.`;
    state.suggestionPreview = { ownerType, ownerId: useOwner.id, dateKey, slots: previewSlots, note };
    renderSuggestionPreview();
    if (plan.conflict) setStatus("Stretch plan has conflicts/remaining time. Review preview.", true);
  }

  // Events
  el.viewHome?.addEventListener("click", () => { setView("home"); render(); });
  el.viewPlan?.addEventListener("click", () => { setView("plan"); render(); });
  el.planNext30?.addEventListener("click", () => { void planNext30m(); });
  el.homeList?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === "select-home") {
      const id = btn.dataset.homeId || "";
      const kind = btn.dataset.homeKind || "task";
      const wasSelected = state.selectedKind === kind && (kind === "task" ? state.selectedTaskId === id : (state.selectedCommitmentId + ":" + state.selectedOccurrenceDateKey) === id);
      state.selectedBlockId = "";
      closeBlockPopover();
      if (wasSelected) {
        state.selectedKind = "";
        state.selectedTaskId = "";
        state.selectedCommitmentId = "";
        state.selectedOccurrenceDateKey = "";
        render();
        return;
      }
      state.selectedKind = kind;
      if (kind === "commitment-occurrence") {
        const [cid, ...rest] = id.split(":");
        state.selectedCommitmentId = cid || "";
        state.selectedOccurrenceDateKey = rest.join(":") || state.todayKey;
        state.selectedTaskId = "";
        render();
        setStatus("Commitment selected. Open Plan day to place a session (Slice 4).");
      } else {
        state.selectedTaskId = id;
        state.selectedCommitmentId = "";
        state.selectedOccurrenceDateKey = "";
        render();
        setStatus("Task selected. Use Plan next 30m or open Plan day.");
      }
      return;
    }
    if (action === "plan-day-for") {
      const id = btn.dataset.taskId || "";
      if (id) { state.selectedKind = "task"; state.selectedTaskId = id; state.selectedCommitmentId = ""; state.selectedOccurrenceDateKey = ""; }
      setView("plan");
      render();
      return;
    }
  });
  // TEMPORARY SCAFFOLD: lets the owner repeatedly preview system-message toasts.
  // Remove this handler, the button markup, and the element reference when styling is approved.
  let scaffoldToastCount = 0;
  const SCAFFOLD_SYSTEM_MESSAGES = [
    { text: "Primary objective has no focus blocks planned today.", action: "Open Plan" },
    { text: "Last 7 days: 3/7 planned focus sessions completed for Mathematics.", action: "Open Plan" },
    { text: "Recent pattern: 25m sessions were completed more often than 50m sessions.", action: "Suggest times" },
    { text: "A system notice with an error tone for contrast testing.", tone: "error" }
  ];
  el.scaffoldSystemMessage?.addEventListener("click", () => {
    const sample = SCAFFOLD_SYSTEM_MESSAGES[scaffoldToastCount % SCAFFOLD_SYSTEM_MESSAGES.length];
    scaffoldToastCount += 1;
    const action = sample.action
      ? {
          label: sample.action,
          onClick: () => {
            if (sample.action === "Suggest times") void suggestTimesForSelection();
            else { setView("plan"); render(); }
          }
        }
      : undefined;
    pushSystemMessage({
      text: sample.text,
      dedupeKey: `scheduler-scaffold-${Date.now()}-${scaffoldToastCount}`,
      tone: sample.tone || "info",
      ttlMs: 20000,
      action
    });
  });
  el.manageObjectives?.addEventListener("click", focusObjectives);
  el.primaryPrompt?.addEventListener("click", focusObjectives);
  el.objectiveAdd?.addEventListener("click", addObjectiveFromInput);
  el.objectiveName?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); addObjectiveFromInput(); }
  });
  el.objectivesList?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-obj-action]");
    if (!btn) return;
    void handleObjectiveAction(btn.dataset.objAction, btn.dataset.objId);
  });
  el.todayList?.addEventListener("click", onRailClick);
  el.allList?.addEventListener("click", onRailClick);
  el.todayList?.addEventListener("dragstart", onRailDragStart);
  el.allList?.addEventListener("dragstart", onRailDragStart);
  el.todayList?.addEventListener("dragend", onRailDragEnd);
  el.allList?.addEventListener("dragend", onRailDragEnd);
  el.timeline?.addEventListener("dragstart", onTimelineDragStart);
  el.timeline?.addEventListener("dragend", onTimelineDragEnd);
  el.timeline?.addEventListener("dragover", onTimelineDragOver);
  el.timeline?.addEventListener("drop", onTimelineDrop);
  el.timeline?.addEventListener("click", onTimelineClick);
  el.popover?.addEventListener("click", onPopoverClick);
  el.popoverStart?.addEventListener("change", onPopoverStartChange);
  el.popoverDuration?.addEventListener("change", onPopoverDurationChange);
  el.popoverDate?.addEventListener("change", () => { hideSuggestionPreview(); });
  el.targetCustom?.addEventListener("change", () => {
    const n = Math.floor(Number(el.targetCustom?.value));
    if (Number.isFinite(n) && n >= 1 && n <= 48) void saveOwnerIntent({ targetSessions: n });
  });
  el.sessionMinutes?.addEventListener("change", () => {
    const n = Math.floor(Number(el.sessionMinutes?.value));
    if (Number.isFinite(n) && n >= 5 && n <= 720) void saveOwnerIntent({ defaultSessionMinutes: n });
  });
  el.breakMinutes?.addEventListener("change", () => {
    const raw = String(el.breakMinutes?.value ?? "");
    const n = raw === "" ? 0 : Math.floor(Number(raw));
    if (Number.isFinite(n) && n >= 0 && n <= 180) void saveOwnerIntent({ breakMinutes: n });
  });

  function onKeyDown(event) {
    if (event.key === "Escape") {
      if (state.placementTaskId || state.selectedTaskId || state.selectedCommitmentId) {
        state.placementTaskId = "";
        state.selectedTaskId = "";
        state.selectedKind = "";
        state.selectedCommitmentId = "";
        state.selectedOccurrenceDateKey = "";
        render();
        setStatus("Selection cleared.");
        return;
      }
      if (state.selectedBlockId) {
        state.selectedBlockId = "";
        state.selectedKind = "";
        render();
      }
    }
  }
  document.addEventListener("keydown", onKeyDown);

  const nowTimer = window.setInterval(() => {
    if (!el.root?.isConnected) return;
    // refresh current-time line / past state
    renderTimeline();
    syncPopoverIfOpen();
  }, 60000);

  window.__neuronetSchedulerRefresh = () => { void refresh(); };
  window.__neuronetSchedulerCleanup = () => {
    document.removeEventListener("keydown", onKeyDown);
    window.clearInterval(nowTimer);
    if (state.statusTimer) window.clearTimeout(state.statusTimer);
    try { delete window.__neuronetSchedulerRefresh; } catch { window.__neuronetSchedulerRefresh = undefined; }
    try { delete window.__neuronetSchedulerCleanup; } catch { window.__neuronetSchedulerCleanup = undefined; }
  };

  await refresh();
}
