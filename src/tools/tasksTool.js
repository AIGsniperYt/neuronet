import { dialog } from "./dialog.js";
import { compareSubjectRecords, subjectOptionLabel } from "../subjectModel.js";
import {
  TASK_BUCKETS,
  countOpenTasks,
  countOverdueTasks,
  formatDueLabel,
  formatEstimateMinutes,
  formatFixedTimeRangeLabel,
  formatTaskFixedSlotLabel,
  groupTasks,
  importanceLabel,
  normalizeEffortLevel,
  effortLevelLabel,
  normalizeEstimateMinutes,
  normalizeTaskFixedSlot,
  normalizeFixedTimeRange,
  normalizeImportance,
  normalizeLinks,
  normalizeLinkUrl,
  normalizeNotes,
  linkHostname,
  normalizeSubtasks,
  subtaskProgress,
  toggleSubtaskInList,
  totalTrackedMinutes,
  formatTrackedMinutes,
  suggestedEstimateMinutes,
  formatEstimateSuggestion,
  taskBucket,
  toDateKey
} from "./tasksModel.js";
import {
  WEEKDAY_LABELS,
  WEEKDAY_ORDER,
  activeCommitments,
  compareCommitments,
  completeOccurrence,
  countDueCommitments,
  formatCadence,
  nextOccurrenceLabel,
  occurrenceStatus,
  skipOccurrence,
  summarizeCommitment,
  summarizeWeek,
  undoOccurrence,
  weekdayOf
} from "./commitmentsModel.js";

// Local-first task board. The Classroom button is deliberately a disabled
// placeholder: OAuth and coursework import belong to a later backend pass, and
// this tool must stay useful offline in the meantime.
//
// One-off tasks and recurring commitments share this page but not a store. The
// quick-add Repeat control routes a form submission to the commitment store;
// the list below merges today's commitment occurrences back into Today/Done so
// the user never has to think about the split.
export async function initTasksTool(deps, context = {}) {
  const {
    getAllTasks,
    addTask,
    deleteTask,
    getAllCommitments,
    addCommitment,
    deleteCommitment,
    getSubjects,
    escapeHtml
  } = deps;
  const $ = (id) => document.getElementById(id);

  const el = {
    meta: $("tasksMeta"),
    quickAdd: $("tasksQuickAdd"),
    quickTitle: $("tasksQuickTitle"),
    quickRepeat: $("tasksQuickRepeat"),
    quickDue: $("tasksQuickDue"),
    quickImportance: $("tasksQuickImportance"),
    quickEffort: $("tasksQuickEffort"),
    quickEstimate: $("tasksQuickEstimate"),
    quickDueWrap: $("tasksQuickDueWrap"),
    quickEndWrap: $("tasksQuickEndWrap"),
    quickSubject: $("tasksQuickSubject"),
    quickMoreToggle: $("tasksQuickMoreToggle"),
    quickMore: $("tasksQuickMore"),
    quickFixedOnce: $("tasksQuickFixedOnce"),
    quickFixedRepeat: $("tasksQuickFixedRepeat"),
    quickFixedStartDate: $("tasksQuickFixedStartDate"),
    quickFixedEndDate: $("tasksQuickFixedEndDate"),
    quickFixedStartTimeOnce: $("tasksQuickFixedStartTimeOnce"),
    quickFixedEndTimeOnce: $("tasksQuickFixedEndTimeOnce"),
    quickFixedStartTime: $("tasksQuickFixedStartTime"),
    quickFixedEndTime: $("tasksQuickFixedEndTime"),
    quickFixedHint: $("tasksQuickFixedHint"),
    quickNotes: $("tasksQuickNotes"),
    quickLinksList: $("tasksQuickLinksList"),
    quickLinkLabel: $("tasksQuickLinkLabel"),
    quickLinkUrl: $("tasksQuickLinkUrl"),
    quickLinkAdd: $("tasksQuickLinkAdd"),
    quickSubtasksList: $("tasksQuickSubtasksList"),
    quickSubtaskInput: $("tasksQuickSubtaskInput"),
    quickSubtaskAdd: $("tasksQuickSubtaskAdd"),
    quickSubtasksBlock: $("tasksQuickSubtasksBlock"),
    quickSubmitLabel: $("tasksQuickSubmitLabel"),
    quickRepeatOptions: $("tasksQuickRepeatOptions"),
    quickWeekdays: $("tasksQuickWeekdays"),
    quickEnd: $("tasksQuickEnd"),
    quickRepeatHint: $("tasksQuickRepeatHint"),
    filters: $("tasksFilters"),
    filterSubject: $("tasksSubjectFilter"),
    status: $("tasksStatus"),
    list: $("tasksList"),
    recurring: $("tasksRecurring"),
    recurringList: $("tasksRecurringList"),
    recurringCount: $("tasksRecurringCount")
  };
  if (!el.list) return;

  const state = {
    tasks: [],
    commitments: [],
    subjects: [],
    filter: "open",
    subjectFilter: String(context.subject || ""),
    editingTaskId: null,
    editingCommitmentId: null,
    quickLinks: [],
    quickSubtasks: [],
    editingTaskLinks: [],
    editingCommitmentLinks: []
  };
  let statusTimer = null;

  function setStatus(message, isError = false) {
    if (!el.status) return;
    el.status.textContent = message;
    el.status.classList.toggle("error", isError);
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      if (!el.status?.isConnected) return;
      el.status.textContent = "";
      el.status.classList.remove("error");
    }, 2600);
  }

  function startTimerFor(kind, record) {
    const store = window.__neuronetTimerStore;
    if (!store?.linkTask || !record?.id) {
      setStatus("Timer is not available.", true);
      return;
    }
    store.linkTask({ kind, id: record.id, title: String(record.title || "").trim() }, { prefillLabel: true });
    if (typeof window.__neuronetOpenTool === "function") window.__neuronetOpenTool("timer");
  }

  function subjectOptions(selectedKey = "", placeholder = "No subject") {
    const options = [`<option value=""${selectedKey ? "" : " selected"}>${escapeHtml(placeholder)}</option>`];
    for (const record of state.subjects) {
      const key = String(record.key || "");
      options.push(
        `<option value="${escapeHtml(key)}"${key === selectedKey ? " selected" : ""}>${escapeHtml(subjectOptionLabel(record))}</option>`
      );
    }
    return options.join("");
  }

  function subjectLabelFor(record) {
    const subject = state.subjects.find((item) => (
      (record.subjectId && item.id === record.subjectId)
      || (record.subject && item.key === record.subject)
    ));
    return subject ? subjectOptionLabel(subject) : String(record.subject || "");
  }

  function replaceTask(updated) {
    const index = state.tasks.findIndex((task) => task.id === updated.id);
    if (index === -1) state.tasks.push(updated);
    else state.tasks[index] = updated;
  }

  function replaceCommitment(updated) {
    const index = state.commitments.findIndex((commitment) => commitment.id === updated.id);
    if (index === -1) state.commitments.push(updated);
    else state.commitments[index] = updated;
  }

  // ---- Weekday chips -------------------------------------------------------
  // Kept as plain buttons rather than inputs so a click never submits the form.
  // The active class is the source of truth when a form is saved.
  function weekdayChips(selected = []) {
    const days = new Set((selected || []).map(Number));
    return WEEKDAY_ORDER.map((day) => {
      const active = days.has(day);
      return `<button type="button" class="tasks-weekday${active ? " active" : ""}" data-weekday="${day}" aria-pressed="${active}" aria-label="${WEEKDAY_LABELS[day]}">${WEEKDAY_LABELS[day]}</button>`;
    }).join("");
  }

  function setChipActive(chip, active) {
    if (!chip) return;
    chip.classList.toggle("active", active);
    chip.setAttribute("aria-pressed", String(active));
  }

  function toggleChip(chip) {
    if (!chip) return;
    setChipActive(chip, !chip.classList.contains("active"));
  }

  function readWeekdays(container) {
    if (!container) return [];
    return [...container.querySelectorAll(".tasks-weekday.active")]
      .map((chip) => Number(chip.dataset.weekday))
      .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6);
  }

  function seedWeekday(container, dateKey) {
    if (!container) return;
    const day = weekdayOf(dateKey);
    setChipActive(container.querySelector(`[data-weekday="${day}"]`), true);
  }

  function makeLinkId() {
    return (typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID() : `link-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function renderLinksEditor(container, links, removeAction) {
    if (!container) return;
    const safe = normalizeLinks(links, makeLinkId);
    if (!safe.length) { container.innerHTML = ""; return; }
    container.innerHTML = safe.map((link) => {
      const url = escapeHtml(link.url);
      const label = escapeHtml(link.label || linkHostname(link.url) || link.url);
      const host = escapeHtml(linkHostname(link.url));
      return `<div class="tasks-link-row">
        <a href="${url}" target="_blank" rel="noopener noreferrer" title="${url}">${label}</a>
        <span class="tasks-link-url">${host}</span>
        <button type="button" class="tasks-link-remove" data-link-action="${escapeHtml(removeAction)}" data-link-id="${escapeHtml(link.id)}" aria-label="Remove link">Remove</button>
      </div>`;
    }).join("");
  }

  function renderQuickSubtasks() {
    if (!el.quickSubtasksList) return;
    const items = normalizeSubtasks(state.quickSubtasks, makeLinkId);
    state.quickSubtasks = items;
    if (!items.length) { el.quickSubtasksList.innerHTML = ""; return; }
    el.quickSubtasksList.innerHTML = items.map((item) => `
      <div class="tasks-subtask-row" data-subtask-id="${escapeHtml(item.id)}">
        <input type="text" value="${escapeHtml(item.title)}" maxlength="200" aria-label="Subtask title" data-quick-subtask-title>
        <button type="button" class="tasks-subtask-remove" data-subtask-action="remove-quick-subtask" aria-label="Remove subtask">Remove</button>
      </div>
    `).join("");
  }

  function addLinkFromInputs(labelInput, urlInput, list) {
    const url = normalizeLinkUrl(urlInput?.value || "");
    if (!url) {
      setStatus("Enter a valid http(s) link.", true);
      urlInput?.focus();
      return null;
    }
    const next = normalizeLinks([...(list || []), {
      id: makeLinkId(),
      label: String(labelInput?.value || "").trim(),
      url
    }], makeLinkId);
    if (next.length === (list || []).length) {
      setStatus("Could not add that link.", true);
      return null;
    }
    if (labelInput) labelInput.value = "";
    if (urlInput) urlInput.value = "";
    return next;
  }

  // ---- More options / fixed time slot (optional) --------------------------
  function syncFixedMode() {
    const recurring = String(el.quickRepeat?.value || "none") !== "none";
    if (el.quickDueWrap) el.quickDueWrap.hidden = recurring;
    if (el.quickSubtasksBlock) el.quickSubtasksBlock.hidden = recurring;
    if (el.quickFixedOnce) el.quickFixedOnce.hidden = recurring;
    if (el.quickFixedRepeat) el.quickFixedRepeat.hidden = !recurring;
    if (el.quickFixedHint) {
      el.quickFixedHint.textContent = recurring
        ? "Optional. Start and/or end time for each occurrence."
        : "Optional. Add any start/end date or time you know.";
    }
  }

  function setMoreOpen(open) {
    const on = !!open;
    if (el.quickMore) el.quickMore.hidden = !on;
    el.quickMoreToggle?.classList.toggle("active", on);
    el.quickMoreToggle?.setAttribute("aria-pressed", String(on));
    el.quickMoreToggle?.setAttribute("aria-expanded", String(on));
    if (on) syncFixedMode();
  }

  function clearQuickFixedInputs() {
    if (el.quickFixedStartDate) el.quickFixedStartDate.value = "";
    if (el.quickFixedStartTimeOnce) el.quickFixedStartTimeOnce.value = "";
    if (el.quickFixedEndDate) el.quickFixedEndDate.value = "";
    if (el.quickFixedEndTimeOnce) el.quickFixedEndTimeOnce.value = "";
    if (el.quickFixedStartTime) el.quickFixedStartTime.value = "";
    if (el.quickFixedEndTime) el.quickFixedEndTime.value = "";
  }

  function setQuickRepeat(mode) {
    const value = (mode === "daily" || mode === "weekly") ? mode : "none";
    if (el.quickRepeat) el.quickRepeat.value = value;
    el.quickAdd?.querySelectorAll("[data-repeat]").forEach((btn) => {
      const active = btn.dataset.repeat === value;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    updateQuickRepeatUi({ seed: true });
  }

  // ---- Quick add -----------------------------------------------------------
  function updateQuickRepeatUi({ seed = false } = {}) {
    const mode = String(el.quickRepeat?.value || "none");
    const recurring = mode !== "none";
    el.quickAdd?.classList.toggle("recurring", recurring);
    if (el.quickDueWrap) el.quickDueWrap.hidden = recurring;
    else if (el.quickDue) el.quickDue.hidden = recurring;
    if (el.quickEndWrap) el.quickEndWrap.hidden = !recurring;
    if (el.quickRepeatOptions) el.quickRepeatOptions.hidden = mode !== "weekly";
    if (el.quickWeekdays) el.quickWeekdays.hidden = mode !== "weekly";
    if (el.quickRepeatHint) {
      el.quickRepeatHint.textContent = mode === "weekly"
        ? "Pick the days this repeats."
        : "";
    }
    if (el.quickSubmitLabel) el.quickSubmitLabel.textContent = recurring ? "Add repeat" : "Add task";
    if (el.quickTitle) {
      el.quickTitle.placeholder = recurring
        ? "Add a repeat — e.g. Biology recall"
        : "Add a task — e.g. Finish Macbeth essay";
    }
    if (seed && mode === "weekly" && el.quickWeekdays && !readWeekdays(el.quickWeekdays).length) {
      seedWeekday(el.quickWeekdays, toDateKey());
    }
    syncFixedMode();
  }

  function resetQuickForm() {
    if (el.quickTitle) el.quickTitle.value = "";
    if (el.quickDue) el.quickDue.value = "";
    if (el.quickImportance) el.quickImportance.value = "";
    if (el.quickEffort) el.quickEffort.value = "";
    if (el.quickEstimate) el.quickEstimate.value = "";
    if (el.quickEnd) el.quickEnd.value = "";
    if (el.quickNotes) el.quickNotes.value = "";
    if (el.quickLinkLabel) el.quickLinkLabel.value = "";
    if (el.quickLinkUrl) el.quickLinkUrl.value = "";
    state.quickLinks = [];
    renderLinksEditor(el.quickLinksList, state.quickLinks, "remove-quick-link");
    if (el.quickSubtaskInput) el.quickSubtaskInput.value = "";
    state.quickSubtasks = [];
    renderQuickSubtasks();
    if (el.quickRepeat) el.quickRepeat.value = "none";
    el.quickAdd?.querySelectorAll("[data-repeat]").forEach((btn) => {
      const active = btn.dataset.repeat === "none";
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    clearQuickFixedInputs();
    setMoreOpen(false);
    el.quickWeekdays?.querySelectorAll(".tasks-weekday").forEach((chip) => setChipActive(chip, false));
    updateQuickRepeatUi();
    el.quickTitle?.focus();
  }

  function keepNewRecordVisible(subject) {
    // A done-only filter or a different subject scope would otherwise swallow
    // the row the user just created.
    if (state.filter === "done") state.filter = "open";
    if (state.subjectFilter && state.subjectFilter !== subject) state.subjectFilter = "";
    if (el.filterSubject) el.filterSubject.value = state.subjectFilter;
  }

  async function addFromQuickForm(event) {
    event.preventDefault();
    const title = String(el.quickTitle?.value || "").trim();
    if (!title) {
      setStatus("Give it a name first.", true);
      el.quickTitle?.focus();
      return;
    }
    const subject = String(el.quickSubject?.value || "");
    const record = state.subjects.find((item) => item.key === subject);
    const todayKey = toDateKey();
    const mode = String(el.quickRepeat?.value || "none");
    const importance = normalizeImportance(el.quickImportance?.value || "");
    const effortLevel = normalizeEffortLevel(el.quickEffort?.value || "");
    const estimateMinutes = normalizeEstimateMinutes(el.quickEstimate?.value);
    const notes = normalizeNotes(el.quickNotes?.value || "");
    const links = normalizeLinks(state.quickLinks, makeLinkId);
    const subtasks = normalizeSubtasks(state.quickSubtasks, makeLinkId);

    if (mode === "weekly" && !readWeekdays(el.quickWeekdays).length) {
      setStatus("Pick at least one repeat day.", true);
      return;
    }
    const endDate = String(el.quickEnd?.value || "");
    if (mode !== "none" && endDate && endDate < todayKey) {
      setStatus("The repeat cannot end before today.", true);
      return;
    }

    // Fixed slot (optional): flexible anchored slot.
    let fixedSlot = { fixedStartDate: "", fixedStartTime: "", fixedEndDate: "", fixedEndTime: "" };
    let fixedRange = { startTime: "", endTime: "" };
    if (mode === "none") {
      const rawStartDate = String(el.quickFixedStartDate?.value || "").trim();
      const rawStartTime = String(el.quickFixedStartTimeOnce?.value || "").trim();
      const rawEndDate = String(el.quickFixedEndDate?.value || "").trim();
      const rawEndTime = String(el.quickFixedEndTimeOnce?.value || "").trim();
      if (rawStartDate || rawStartTime || rawEndDate || rawEndTime) {
        if ((rawStartTime && !rawStartDate) || (rawEndTime && !rawEndDate)) {
          setStatus("A fixed time needs its date.", true);
          return;
        }
        fixedSlot = normalizeTaskFixedSlot({
          fixedStartDate: rawStartDate,
          fixedStartTime: rawStartTime,
          fixedEndDate: rawEndDate,
          fixedEndTime: rawEndTime
        });
        if ((rawEndDate && !fixedSlot.fixedEndDate) || (rawStartDate && !fixedSlot.fixedStartDate)) {
          setStatus("Fixed slot end must be after start.", true);
          return;
        }
      }
    } else {
      const rawStartTime = String(el.quickFixedStartTime?.value || "").trim();
      const rawEndTime = String(el.quickFixedEndTime?.value || "").trim();
      if (rawStartTime || rawEndTime) {
        fixedRange = normalizeFixedTimeRange(rawStartTime, rawEndTime);
        if (!fixedRange.startTime && !fixedRange.endTime) {
          setStatus("Fixed time needs a valid time.", true);
          return;
        }
        if (rawStartTime && rawEndTime && fixedRange.startTime && !fixedRange.endTime) {
          setStatus("Fixed end time must be after start time.", true);
          return;
        }
      }
    }

    try {
      if (mode === "none") {
        const task = await addTask({
          title,
          dueDate: String(el.quickDue?.value || ""),
          importance,
          effortLevel,
          estimateMinutes,
          fixedStartDate: fixedSlot.fixedStartDate,
          fixedStartTime: fixedSlot.fixedStartTime,
          fixedEndDate: fixedSlot.fixedEndDate,
          fixedEndTime: fixedSlot.fixedEndTime,
          notes,
          links,
          subtasks,
          subject,
          subjectId: record?.id || ""
        });
        state.tasks.push(task);
        keepNewRecordVisible(task.subject);
        resetQuickForm();
        render();
        setStatus("Task added.");
        return;
      }

      const commitment = await addCommitment({
        title,
        subject,
        subjectId: record?.id || "",
        importance,
        effortLevel,
        estimateMinutes,
        notes,
        links,
        recurrence: {
          frequency: mode,
          weekdays: mode === "weekly" ? readWeekdays(el.quickWeekdays) : [],
          startDate: todayKey,
          endDate,
          startTime: fixedRange.startTime,
          endTime: fixedRange.endTime
        }
      });
      state.commitments.push(commitment);
      keepNewRecordVisible(commitment.subject);
      resetQuickForm();
      // Open the management section so the new repeat is visibly created.
      if (el.recurring) el.recurring.open = true;
      render();
      setStatus("Repeat added.");
    } catch {
      setStatus(mode === "none" ? "Could not add the task." : "Could not add the repeat.", true);
    }
  }

  // ---- Task rows -----------------------------------------------------------
  function emptyMarkup() {
    const hasTasks = state.tasks.length > 0;
    const message = state.filter === "done"
      ? "No completed tasks yet."
      : state.subjectFilter
        ? "Nothing here for this subject."
        : hasTasks
          ? "Nothing open."
          : "No tasks yet.";
    const hint = state.filter === "done"
      ? "Finish a task and it will appear here."
      : hasTasks
        ? "Completed tasks are under Done."
        : "Add one above, or set a repeat for something you do every week.";
    return `<div class="tasks-empty">
      <i class="fa-solid fa-list-check" aria-hidden="true"></i>
      <p>${escapeHtml(message)}</p>
      <span>${escapeHtml(hint)}</span>
    </div>`;
  }

  function renderTask(task, todayKey) {
    if (state.editingTaskId === task.id) {
      const importance = normalizeImportance(task.importance);
      const effortLevel = normalizeEffortLevel(task.effortLevel);
      const estimateMinutes = normalizeEstimateMinutes(task.estimateMinutes);
      const fixedSlot = normalizeTaskFixedSlot(task);
      const estimateSuggestion = suggestedEstimateMinutes(task.timeEntries);
      const estimateSuggestionText = formatEstimateSuggestion(estimateSuggestion);
      const showUseEstimateSuggestion = estimateSuggestion.minutes > 0 && estimateSuggestion.minutes !== estimateMinutes;
      return `<article class="task-row task-row-editing" data-task-id="${escapeHtml(task.id)}">
        <form class="task-edit-form" data-task-id="${escapeHtml(task.id)}">
          <input class="tasks-field task-edit-title" name="title" type="text" maxlength="200" value="${escapeHtml(task.title)}" aria-label="Task title">
          <div class="task-edit-fields">
            <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
              <span class="tasks-more-label">Due date</span>
              <input class="tasks-field" name="dueDate" type="date" value="${escapeHtml(task.dueDate || "")}" aria-label="Due date">
            </label>
            <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
              <span class="tasks-more-label">Importance</span>
              <select class="tasks-field" name="importance" aria-label="Importance">
                <option value=""${importance === "" ? " selected" : ""}>Not set</option>
                <option value="low"${importance === "low" ? " selected" : ""}>Low</option>
                <option value="medium"${importance === "medium" ? " selected" : ""}>Medium</option>
                <option value="high"${importance === "high" ? " selected" : ""}>High</option>
              </select>
            </label>
            <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
              <span class="tasks-more-label">Effort level</span>
              <select class="tasks-field" name="effortLevel" aria-label="Effort level">
                <option value=""${effortLevel === "" ? " selected" : ""}>Not set</option>
                <option value="low"${effortLevel === "low" ? " selected" : ""}>Low effort</option>
                <option value="medium"${effortLevel === "medium" ? " selected" : ""}>Medium effort</option>
                <option value="high"${effortLevel === "high" ? " selected" : ""}>High effort</option>
              </select>
            </label>
            <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
              <span class="tasks-more-label">Duration (min)</span>
              <div class="tasks-estimate-field">
                <input class="tasks-field" name="estimateMinutes" type="number" min="1" step="1" inputmode="numeric" placeholder="Minutes" value="${estimateMinutes || ""}" aria-label="Estimated duration in minutes">
                <span class="tasks-estimate-suffix" aria-hidden="true">min</span>
              </div>
              ${estimateSuggestionText ? `<div class="tasks-estimate-suggestion">
                <span>${escapeHtml(estimateSuggestionText)}</span>
                ${showUseEstimateSuggestion ? `<button type="button" class="tasks-link-btn" data-action="use-estimate-suggestion" data-suggest-minutes="${estimateSuggestion.minutes}">Use ${estimateSuggestion.minutes} min</button>` : ""}
              </div>` : ""}
            </label>
            <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
              <span class="tasks-more-label">Subject</span>
              <select class="tasks-field" name="subject" aria-label="Subject">${subjectOptions(task.subject)}</select>
            </label>
            <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
              <span class="tasks-more-label">Start date</span>
              <input class="tasks-field" name="fixedStartDate" type="date" value="${escapeHtml(fixedSlot.fixedStartDate)}" aria-label="Fixed start date">
            </label>
            <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
              <span class="tasks-more-label">Start time</span>
              <input class="tasks-field" name="fixedStartTimeOnce" type="time" value="${escapeHtml(fixedSlot.fixedStartTime)}" aria-label="Fixed start time">
            </label>
            <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
              <span class="tasks-more-label">End date</span>
              <input class="tasks-field" name="fixedEndDate" type="date" value="${escapeHtml(fixedSlot.fixedEndDate)}" aria-label="Fixed end date">
            </label>
            <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
              <span class="tasks-more-label">End time</span>
              <input class="tasks-field" name="fixedEndTimeOnce" type="time" value="${escapeHtml(fixedSlot.fixedEndTime)}" aria-label="Fixed end time">
            </label>
            <div class="task-edit-actions">
              <button type="submit" class="tasks-add-btn">Save</button>
              <button type="button" class="tasks-ghost-btn" data-action="cancel">Cancel</button>
            </div>
          </div>
          <div class="tasks-more-links">
            <div class="tasks-more-fixed-head">
              <span class="tasks-more-label">Subtasks</span>
              <span class="tasks-repeat-hint">Small steps for this task.</span>
            </div>
            <div class="tasks-subtasks-list" data-edit-subtasks="task">${normalizeSubtasks(task.subtasks, makeLinkId).map((item) => `
              <div class="tasks-subtask-row" data-subtask-id="${escapeHtml(item.id)}" data-subtask-done="${item.done ? "1" : "0"}" data-subtask-completed-at="${Number(item.completedAt) || 0}">
                <input type="checkbox" ${item.done ? "checked" : ""} data-edit-subtask-check aria-label="Subtask done">
                <input type="text" value="${escapeHtml(item.title)}" maxlength="200" aria-label="Subtask title" data-edit-subtask-title>
                <button type="button" class="tasks-subtask-remove" data-subtask-action="remove-edit-subtask" aria-label="Remove subtask">Remove</button>
              </div>
            `).join("")}</div>
            <div class="tasks-subtask-add">
              <input class="tasks-field" type="text" maxlength="200" placeholder="Add a subtask..." aria-label="Subtask title" data-edit-subtask-input>
              <button type="button" class="tasks-ghost-btn" data-subtask-action="add-edit-subtask">Add subtask</button>
            </div>
          </div>
          <label class="tasks-more-field" style="margin-top:8px;">
            <span class="tasks-more-label">Notes</span>
            <textarea class="tasks-field tasks-notes-input" name="notes" rows="3" maxlength="4000" placeholder="Add a note..." aria-label="Notes">${escapeHtml(String(task.notes || ""))}</textarea>
          </label>
          <div class="tasks-more-links">
            <div class="tasks-more-fixed-head">
              <span class="tasks-more-label">Links</span>
              <span class="tasks-repeat-hint">Add a source (https://).</span>
            </div>
            <div class="tasks-links-list" data-edit-links="task">${(normalizeLinks(task.links, makeLinkId)).map((link) => {
              const url = escapeHtml(link.url);
              const label = escapeHtml(link.label || linkHostname(link.url) || link.url);
              return `<div class="tasks-link-row" data-link-id="${escapeHtml(link.id)}" data-link-label="${escapeHtml(link.label || "")}" data-link-url="${url}">
                <a href="${url}" target="_blank" rel="noopener noreferrer" title="${url}">${label}</a>
                <button type="button" class="tasks-link-remove" data-link-action="remove-edit-link" aria-label="Remove link">Remove</button>
              </div>`;
            }).join("")}</div>
            <div class="tasks-link-add">
              <input class="tasks-field" type="text" maxlength="120" placeholder="Label (optional)" aria-label="Link label" data-edit-link-label>
              <input class="tasks-field" type="url" maxlength="2000" placeholder="https://..." aria-label="Link URL" data-edit-link-url>
              <button type="button" class="tasks-ghost-btn" data-link-action="add-edit-link">Add link</button>
            </div>
          </div>
        </form>
      </article>`;
    }

    const bucket = taskBucket(task, todayKey);
    const subject = subjectLabelFor(task);
    const due = formatDueLabel(task.dueDate, todayKey);
    const importance = importanceLabel(task.importance);
    const effort = effortLevelLabel(task.effortLevel);
    const estimate = formatEstimateMinutes(task.estimateMinutes);
    const fixedSlot = formatTaskFixedSlotLabel(task, todayKey);
    const tracked = formatTrackedMinutes(totalTrackedMinutes(task.timeEntries));
    const chips = [
      subject ? `<span class="task-chip subject">${escapeHtml(subject)}</span>` : "",
      importance ? `<span class="task-chip importance-${escapeHtml(normalizeImportance(task.importance))}">${escapeHtml(importance)}</span>` : "",
      effort ? `<span class="task-chip effort">${escapeHtml(effort)}</span>` : "",
      estimate ? `<span class="task-chip estimate"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i>${escapeHtml(estimate)}</span>` : "",
      tracked ? `<span class="task-chip tracked"><i class="fa-solid fa-stopwatch" aria-hidden="true"></i>${escapeHtml(tracked)}</span>` : "",
      fixedSlot ? `<span class="task-chip fixed-slot"><i class="fa-solid fa-clock" aria-hidden="true"></i>${escapeHtml(fixedSlot)}</span>` : "",
      due ? `<span class="task-chip task-due${bucket === "overdue" ? " overdue" : ""}"><i class="fa-solid fa-calendar-day" aria-hidden="true"></i>${escapeHtml(due)}</span>` : "",
      task.source === "classroom" ? `<span class="task-chip classroom">Classroom</span>` : ""
    ].filter(Boolean).join("");
    const notes = normalizeNotes(task.notes);
    const links = normalizeLinks(task.links, makeLinkId).filter((l) => normalizeLinkUrl(l.url));
    const linksHtml = links.length
      ? `<div class="task-links">${links.map((link) => {
          const url = escapeHtml(link.url);
          const label = escapeHtml(link.label || linkHostname(link.url) || link.url);
          return `<a class="task-link" href="${url}" target="_blank" rel="noopener noreferrer" title="${url}"><i class="fa-solid fa-link" aria-hidden="true"></i><span>${label}</span></a>`;
        }).join("")}</div>`
      : "";
    const subtasks = normalizeSubtasks(task.subtasks, makeLinkId);
    const progress = subtaskProgress(subtasks);
    const subtasksHtml = subtasks.length
      ? `<div class="task-subtasks">
          <div class="task-subtasks-progress">${escapeHtml(progress.label)}</div>
          ${subtasks.map((item) => `
            <label class="task-subtask-item${item.done ? " done" : ""}">
              <input type="checkbox" data-subtask-toggle="${escapeHtml(item.id)}" ${item.done ? "checked" : ""} aria-label="${escapeHtml(item.title)}">
              <span>${escapeHtml(item.title)}</span>
            </label>
          `).join("")}
        </div>`
      : "";

    return `<article class="task-row${task.done ? " done" : ""}" data-task-id="${escapeHtml(task.id)}">
      <button type="button" class="task-check" data-action="toggle" aria-label="${task.done ? "Mark incomplete" : "Mark complete"}" aria-pressed="${task.done}">
        <i class="fa-solid fa-check" aria-hidden="true"></i>
      </button>
      <div class="task-body">
        <button type="button" class="task-title-btn" data-action="edit" title="Edit task">${escapeHtml(task.title)}</button>
        ${chips ? `<div class="task-meta">${chips}</div>` : ""}
        ${notes ? `<p class="task-notes">${escapeHtml(notes)}</p>` : ""}
        ${linksHtml}
        ${subtasksHtml}
      </div>
      <div class="task-row-actions">
        <button type="button" class="task-icon-btn" data-action="start-timer-task" title="Start timer" aria-label="Start timer for ${escapeHtml(task.title)}"><i class="fa-solid fa-stopwatch" aria-hidden="true"></i></button>
        <button type="button" class="task-icon-btn" data-action="edit" title="Edit task" aria-label="Edit ${escapeHtml(task.title)}"><i class="fa-solid fa-pen" aria-hidden="true"></i></button>
        <button type="button" class="task-icon-btn danger" data-action="delete" title="Delete task" aria-label="Delete ${escapeHtml(task.title)}"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>
      </div>
    </article>`;
  }

  // ---- Commitment rows in the combined Today/Done list ---------------------
  function renderCommitmentRow(commitment, status) {
    const subject = subjectLabelFor(commitment);
    const done = status === "done";
    const dueLabel = done ? "Done today" : "Due today";
    const importance = importanceLabel(commitment.importance);
    const effort = effortLevelLabel(commitment.effortLevel);
    const estimate = formatEstimateMinutes(commitment.estimateMinutes);
    const tracked = formatTrackedMinutes(totalTrackedMinutes(commitment.timeEntries));
    const fixedTime = formatFixedTimeRangeLabel(commitment.recurrence?.startTime, commitment.recurrence?.endTime);
    const chips = [
      subject ? `<span class="task-chip subject">${escapeHtml(subject)}</span>` : "",
      importance ? `<span class="task-chip importance-${escapeHtml(normalizeImportance(commitment.importance))}">${escapeHtml(importance)}</span>` : "",
      effort ? `<span class="task-chip effort">${escapeHtml(effort)}</span>` : "",
      estimate ? `<span class="task-chip estimate"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i>${escapeHtml(estimate)}</span>` : "",
      tracked ? `<span class="task-chip tracked"><i class="fa-solid fa-stopwatch" aria-hidden="true"></i>${escapeHtml(tracked)}</span>` : "",
      fixedTime ? `<span class="task-chip fixed-slot"><i class="fa-solid fa-clock" aria-hidden="true"></i>${escapeHtml(fixedTime)}</span>` : "",
      `<span class="task-chip repeat"><i class="fa-solid fa-rotate" aria-hidden="true"></i>${escapeHtml(formatCadence(commitment.recurrence))}</span>`,
      `<span class="task-chip ${done ? "done" : ""}">${escapeHtml(dueLabel)}</span>`
    ].filter(Boolean).join("");
    const notes = normalizeNotes(commitment.notes);
    const links = normalizeLinks(commitment.links, makeLinkId).filter((l) => normalizeLinkUrl(l.url));
    const linksHtml = links.length
      ? `<div class="task-links">${links.map((link) => {
          const url = escapeHtml(link.url);
          const label = escapeHtml(link.label || linkHostname(link.url) || link.url);
          return `<a class="task-link" href="${url}" target="_blank" rel="noopener noreferrer" title="${url}"><i class="fa-solid fa-link" aria-hidden="true"></i><span>${label}</span></a>`;
        }).join("")}</div>`
      : "";

    return `<article class="task-row commitment-row${done ? " done" : ""}" data-commitment-id="${escapeHtml(commitment.id)}">
      <button type="button" class="task-check" data-action="toggle-commitment" aria-label="${done ? "Undo today's completion" : "Mark done for today"}" aria-pressed="${done}">
        <i class="fa-solid fa-check" aria-hidden="true"></i>
      </button>
      <div class="task-body">
        <span class="task-title-static">${escapeHtml(commitment.title)}</span>
        ${chips ? `<div class="task-meta">${chips}</div>` : ""}
        ${notes ? `<p class="task-notes">${escapeHtml(notes)}</p>` : ""}
        ${linksHtml}
      </div>
      <div class="task-row-actions">
        <button type="button" class="task-icon-btn" data-action="start-timer-commitment" title="Start timer" aria-label="Start timer for ${escapeHtml(commitment.title)}"><i class="fa-solid fa-stopwatch" aria-hidden="true"></i></button>
        ${done ? "" : `<button type="button" class="task-icon-btn" data-action="skip-commitment" title="Skip today" aria-label="Skip ${escapeHtml(commitment.title)} today"><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button>`}
      </div>
    </article>`;
  }

  // ---- Recurring management cards -----------------------------------------
  function renderCommitmentEdit(commitment) {
    const recurrence = commitment.recurrence || {};
    const frequency = recurrence.frequency === "weekly" ? "weekly" : "daily";
    const importance = normalizeImportance(commitment.importance);
    const effortLevel = normalizeEffortLevel(commitment.effortLevel);
    const estimateMinutes = normalizeEstimateMinutes(commitment.estimateMinutes);
    const fixedStartTime = String(recurrence.startTime || "");
    const fixedEndTime = String(recurrence.endTime || "");
    const estimateSuggestion = suggestedEstimateMinutes(commitment.timeEntries);
    const estimateSuggestionText = formatEstimateSuggestion(estimateSuggestion);
    const showUseEstimateSuggestion = estimateSuggestion.minutes > 0 && estimateSuggestion.minutes !== estimateMinutes;
    return `<article class="commitment-card" data-commitment-id="${escapeHtml(commitment.id)}">
      <form class="task-edit-form task-edit-form-commitment commitment-edit-form" data-commitment-id="${escapeHtml(commitment.id)}">
        <input class="tasks-field task-edit-title commitment-edit-title" name="title" type="text" maxlength="200" value="${escapeHtml(commitment.title)}" aria-label="Commitment title">
        <div class="task-edit-fields">
          <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
            <span class="tasks-more-label">Repeats</span>
            <select class="tasks-field" name="repeat" data-commitment-repeat aria-label="Repeats">
              <option value="daily"${frequency === "daily" ? " selected" : ""}>Every day</option>
              <option value="weekly"${frequency === "weekly" ? " selected" : ""}>Chosen days</option>
            </select>
          </label>
          <div class="tasks-weekdays" data-commitment-weekdays${frequency === "weekly" ? "" : " hidden"}>
            ${weekdayChips(recurrence.weekdays || [])}
          </div>
          <label class="tasks-until">
            <span>Until</span>
            <input class="tasks-field" name="endDate" type="date" value="${escapeHtml(recurrence.endDate || "")}" aria-label="Repeat until">
          </label>
          <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
            <span class="tasks-more-label">Importance</span>
            <select class="tasks-field" name="importance" aria-label="Importance">
              <option value=""${importance === "" ? " selected" : ""}>Not set</option>
              <option value="low"${importance === "low" ? " selected" : ""}>Low</option>
              <option value="medium"${importance === "medium" ? " selected" : ""}>Medium</option>
              <option value="high"${importance === "high" ? " selected" : ""}>High</option>
            </select>
          </label>
          <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
            <span class="tasks-more-label">Effort level</span>
            <select class="tasks-field" name="effortLevel" aria-label="Effort level">
              <option value=""${effortLevel === "" ? " selected" : ""}>Not set</option>
              <option value="low"${effortLevel === "low" ? " selected" : ""}>Low effort</option>
              <option value="medium"${effortLevel === "medium" ? " selected" : ""}>Medium effort</option>
              <option value="high"${effortLevel === "high" ? " selected" : ""}>High effort</option>
            </select>
          </label>
          <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
            <span class="tasks-more-label">Duration (min)</span>
            <div class="tasks-estimate-field">
              <input class="tasks-field" name="estimateMinutes" type="number" min="1" step="1" inputmode="numeric" placeholder="Minutes" value="${estimateMinutes || ""}" aria-label="Estimated duration in minutes">
              <span class="tasks-estimate-suffix" aria-hidden="true">min</span>
            </div>
            ${estimateSuggestionText ? `<div class="tasks-estimate-suggestion">
              <span>${escapeHtml(estimateSuggestionText)}</span>
              ${showUseEstimateSuggestion ? `<button type="button" class="tasks-link-btn" data-action="use-estimate-suggestion" data-suggest-minutes="${estimateSuggestion.minutes}">Use ${estimateSuggestion.minutes} min</button>` : ""}
            </div>` : ""}
          </label>
          <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
            <span class="tasks-more-label">Fixed start</span>
            <input class="tasks-field" name="fixedStartTime" type="time" value="${escapeHtml(fixedStartTime)}" aria-label="Fixed start time">
          </label>
          <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
            <span class="tasks-more-label">Fixed end</span>
            <input class="tasks-field" name="fixedEndTime" type="time" value="${escapeHtml(fixedEndTime)}" aria-label="Fixed end time">
          </label>
          <label class="tasks-more-field tasks-more-field-inline task-edit-labeled">
            <span class="tasks-more-label">Subject</span>
            <select class="tasks-field" name="subject" aria-label="Subject">${subjectOptions(commitment.subject)}</select>
          </label>
          <div class="task-edit-actions">
            <button type="submit" class="tasks-add-btn">Save</button>
            <button type="button" class="tasks-ghost-btn" data-action="cancel-commitment">Cancel</button>
          </div>
        </div>
        <label class="tasks-more-field" style="margin-top:8px;">
          <span class="tasks-more-label">Notes</span>
          <textarea class="tasks-field tasks-notes-input" name="notes" rows="3" maxlength="4000" placeholder="Add a note..." aria-label="Notes">${escapeHtml(String(commitment.notes || ""))}</textarea>
        </label>
        <div class="tasks-more-links">
          <div class="tasks-more-fixed-head">
            <span class="tasks-more-label">Links</span>
            <span class="tasks-repeat-hint">Add a source (https://).</span>
          </div>
          <div class="tasks-links-list" data-edit-links="commitment">${(normalizeLinks(commitment.links, makeLinkId)).map((link) => {
            const url = escapeHtml(link.url);
            const label = escapeHtml(link.label || linkHostname(link.url) || link.url);
            return `<div class="tasks-link-row" data-link-id="${escapeHtml(link.id)}" data-link-label="${escapeHtml(link.label || "")}" data-link-url="${url}">
              <a href="${url}" target="_blank" rel="noopener noreferrer" title="${url}">${label}</a>
              <button type="button" class="tasks-link-remove" data-link-action="remove-edit-link" aria-label="Remove link">Remove</button>
            </div>`;
          }).join("")}</div>
          <div class="tasks-link-add">
            <input class="tasks-field" type="text" maxlength="120" placeholder="Label (optional)" aria-label="Link label" data-edit-link-label>
            <input class="tasks-field" type="url" maxlength="2000" placeholder="https://..." aria-label="Link URL" data-edit-link-url>
            <button type="button" class="tasks-ghost-btn" data-link-action="add-edit-link">Add link</button>
          </div>
        </div>
      </form>
    </article>`;
  }

  function renderCommitmentCard(commitment, todayKey) {
    if (state.editingCommitmentId === commitment.id) return renderCommitmentEdit(commitment);

    const archived = !!commitment.archivedAt;
    const status = occurrenceStatus(commitment, todayKey);
    const week = summarizeWeek(commitment, todayKey);
    const rolling = summarizeCommitment(commitment, { todayKey, windowDays: 28 });
    const subject = subjectLabelFor(commitment);
    const importance = importanceLabel(commitment.importance);
    const effort = effortLevelLabel(commitment.effortLevel);
    const estimate = formatEstimateMinutes(commitment.estimateMinutes);
    const fixedTime = formatFixedTimeRangeLabel(commitment.recurrence?.startTime, commitment.recurrence?.endTime);

    const tracked = formatTrackedMinutes(totalTrackedMinutes(commitment.timeEntries));
    const chips = [
      subject ? `<span class="task-chip subject">${escapeHtml(subject)}</span>` : "",
      importance ? `<span class="task-chip importance-${escapeHtml(normalizeImportance(commitment.importance))}">${escapeHtml(importance)}</span>` : "",
      effort ? `<span class="task-chip effort">${escapeHtml(effort)}</span>` : "",
      estimate ? `<span class="task-chip estimate"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i>${escapeHtml(estimate)}</span>` : "",
      tracked ? `<span class="task-chip tracked"><i class="fa-solid fa-stopwatch" aria-hidden="true"></i>${escapeHtml(tracked)}</span>` : "",
      fixedTime ? `<span class="task-chip fixed-slot"><i class="fa-solid fa-clock" aria-hidden="true"></i>${escapeHtml(fixedTime)}</span>` : "",
      `<span class="task-chip repeat">${escapeHtml(formatCadence(commitment.recurrence))}</span>`,
      archived ? `<span class="task-chip paused">Paused</span>` : "",
      status === "done" ? `<span class="task-chip done">Done today</span>` : "",
      status === "skipped" ? `<span class="task-chip skipped">Skipped today</span>` : ""
    ].filter(Boolean).join("");

    const neverDone = !rolling.lastCompletedDate;
    const weekLabel = week.scheduled <= 1
      ? (week.completed > 0 ? "Done this week" : (week.missed > 0 ? "Missed this week" : (neverDone ? "" : "Not done this week")))
      : `${week.completed} of ${week.scheduled} this week`;
    const showMissed = week.scheduled > 1 && week.missed > 0;
    const stats = [
      `<span>Next: ${escapeHtml(nextOccurrenceLabel(commitment, todayKey))}</span>`,
      weekLabel ? `<span>${escapeHtml(weekLabel)}</span>` : "",
      showMissed ? `<span class="commitment-missed">${week.missed} missed</span>` : "",
      neverDone
        ? `<span>Not done yet</span>`
        : `<span>Last done ${escapeHtml(formatDueLabel(rolling.lastCompletedDate, todayKey))}</span>`
    ].filter(Boolean).join("");

    const actions = [];
    if (!archived && status === "due") {
      actions.push(`<button type="button" class="tasks-ghost-btn" data-action="complete-commitment"><i class="fa-solid fa-check" aria-hidden="true"></i> Done</button>`);
      actions.push(`<button type="button" class="tasks-ghost-btn" data-action="skip-commitment">Skip today</button>`);
    } else if (!archived && (status === "done" || status === "skipped")) {
      actions.push(`<button type="button" class="tasks-ghost-btn" data-action="undo-commitment">Undo</button>`);
    }
    actions.push(`<button type="button" class="tasks-ghost-btn" data-action="start-timer-commitment"><i class="fa-solid fa-stopwatch" aria-hidden="true"></i> Timer</button>`);
    actions.push(`<button type="button" class="tasks-ghost-btn" data-action="edit-commitment"><i class="fa-solid fa-pen" aria-hidden="true"></i> Edit</button>`);
    actions.push(`<button type="button" class="tasks-ghost-btn" data-action="archive-commitment">${archived ? "Resume" : "Pause"}</button>`);
    actions.push(`<button type="button" class="tasks-ghost-btn danger" data-action="delete-commitment"><i class="fa-solid fa-trash" aria-hidden="true"></i> Delete</button>`);

    const notes = normalizeNotes(commitment.notes);
    const links = normalizeLinks(commitment.links, makeLinkId).filter((l) => normalizeLinkUrl(l.url));
    const linksHtml = links.length
      ? `<div class="task-links">${links.map((link) => {
          const url = escapeHtml(link.url);
          const label = escapeHtml(link.label || linkHostname(link.url) || link.url);
          return `<a class="task-link" href="${url}" target="_blank" rel="noopener noreferrer" title="${url}"><i class="fa-solid fa-link" aria-hidden="true"></i><span>${label}</span></a>`;
        }).join("")}</div>`
      : "";

    return `<article class="commitment-card${archived ? " paused" : ""}" data-commitment-id="${escapeHtml(commitment.id)}">
      <div class="commitment-card-main">
        <div class="commitment-card-head">
          <h3>${escapeHtml(commitment.title)}</h3>
          ${chips}
        </div>
        ${notes ? `<p class="task-notes">${escapeHtml(notes)}</p>` : ""}
        ${linksHtml}
        <div class="commitment-card-stats">${stats}</div>
      </div>
      <div class="commitment-card-actions">${actions.join("")}</div>
    </article>`;
  }

  function renderRecurring(todayKey) {
    if (!el.recurringList) return;
    if (el.recurringCount) {
      el.recurringCount.textContent = String(activeCommitments(state.commitments, todayKey).length);
    }
    const ordered = state.commitments.slice().sort((a, b) => (
      Number(!!a.archivedAt) - Number(!!b.archivedAt)
      || compareCommitments(a, b)
    ));
    el.recurringList.innerHTML = ordered.length
      ? ordered.map((commitment) => renderCommitmentCard(commitment, todayKey)).join("")
      : `<p class="tasks-recurring-empty">No repeats yet. Choose Every day or Chosen days above to add one.</p>`;

    if (state.editingCommitmentId) {
      if (el.recurring) el.recurring.open = true;
      const input = el.recurringList.querySelector(".commitment-edit-title");
      if (input) {
        input.focus();
        input.select();
      }
    }
  }

  // ---- Combined list -------------------------------------------------------
  function mergedGroups(todayKey) {
    const groups = groupTasks(state.tasks, {
      filter: state.filter,
      subject: state.subjectFilter,
      todayKey
    }).map((group) => ({ ...group, commitments: [] }));
    const byId = new Map(groups.map((group) => [group.id, group]));
    const ensureGroup = (id) => {
      if (!byId.has(id)) {
        const bucket = TASK_BUCKETS.find((item) => item.id === id);
        if (bucket) byId.set(id, { ...bucket, tasks: [], commitments: [] });
      }
      return byId.get(id);
    };

    const rows = state.commitments
      .filter((commitment) => !commitment.archivedAt)
      .filter((commitment) => !state.subjectFilter || commitment.subject === state.subjectFilter)
      .map((commitment) => ({ commitment, status: occurrenceStatus(commitment, todayKey) }))
      .filter((row) => row.status === "due" || row.status === "done")
      .filter((row) => {
        if (state.filter === "open") return row.status === "due";
        if (state.filter === "done") return row.status === "done";
        return true;
      })
      .sort((a, b) => compareCommitments(a.commitment, b.commitment));

    for (const row of rows) {
      ensureGroup(row.status === "due" ? "today" : "done")
        .commitments.push(row.commitment);
    }

    return TASK_BUCKETS
      .map((bucket) => byId.get(bucket.id))
      .filter(Boolean)
      .filter((group) => group.tasks.length || group.commitments.length);
  }

  function render() {
    if (!el.list) return;
    const todayKey = toDateKey();
    const groups = mergedGroups(todayKey);
    const openCount = countOpenTasks(state.tasks);
    const overdueCount = countOverdueTasks(state.tasks, todayKey);
    const dueRepeats = countDueCommitments(state.commitments, todayKey);

    if (el.meta) {
      const parts = [];
      if (openCount) parts.push(`${openCount} open`);
      if (dueRepeats) parts.push(`${dueRepeats} repeat${dueRepeats === 1 ? "" : "s"} today`);
      if (overdueCount) parts.push(`${overdueCount} overdue`);
      el.meta.textContent = parts.length ? parts.join(" · ") : "All clear";
    }
    el.filters?.querySelectorAll("[data-filter]").forEach((button) => {
      const active = button.dataset.filter === state.filter;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    if (el.filterSubject && el.filterSubject.value !== state.subjectFilter) {
      el.filterSubject.value = state.subjectFilter;
    }

    el.list.innerHTML = groups.length
      ? groups.map((group) => {
          const rows = [
            ...group.commitments.map((commitment) => renderCommitmentRow(commitment, group.id === "done" ? "done" : "due")),
            ...group.tasks.map((task) => renderTask(task, todayKey))
          ].join("");
          return `<section class="tasks-group">
            <h2 class="tasks-group-title ${group.id}">${group.label}<span class="tasks-group-count">${group.tasks.length + group.commitments.length}</span></h2>
            <div class="tasks-group-list">${rows}</div>
          </section>`;
        }).join("")
      : emptyMarkup();

    if (state.editingTaskId) {
      const input = el.list.querySelector(".task-edit-title");
      if (input) {
        input.focus();
        input.select();
      }
    }

    renderRecurring(todayKey);
  }

  // ---- Task actions --------------------------------------------------------
  async function toggleTask(task) {
    const done = !task.done;
    try {
      const updated = await addTask({ ...task, done, completedAt: done ? Date.now() : null });
      replaceTask(updated);
      render();
      setStatus(done ? "Task completed." : "Task reopened.");
    } catch {
      setStatus("Could not update the task.", true);
    }
  }

  async function deleteTaskRow(task) {
    const ok = await dialog.confirm(`Delete "${task.title}"?`, "Delete", "danger");
    if (!ok) return;
    try {
      await deleteTask(task.id);
      state.tasks = state.tasks.filter((item) => item.id !== task.id);
      if (state.editingTaskId === task.id) state.editingTaskId = null;
      render();
      setStatus("Task deleted.");
    } catch {
      setStatus("Could not delete the task.", true);
    }
  }

  async function saveTaskRow(form) {
    const task = state.tasks.find((item) => item.id === form.dataset.taskId);
    if (!task) return;
    const data = new FormData(form);
    const title = String(data.get("title") || "").trim();
    if (!title) {
      setStatus("Give the task a name first.", true);
      form.querySelector('[name="title"]')?.focus();
      return;
    }
    const rawFixedStartDate = String(data.get("fixedStartDate") || "").trim();
    const rawFixedStartTime = String(data.get("fixedStartTimeOnce") || "").trim();
    const rawFixedEndDate = String(data.get("fixedEndDate") || "").trim();
    const rawFixedEndTime = String(data.get("fixedEndTimeOnce") || "").trim();
    let fixedSlot = { fixedStartDate: "", fixedStartTime: "", fixedEndDate: "", fixedEndTime: "" };
    if (rawFixedStartDate || rawFixedStartTime || rawFixedEndDate || rawFixedEndTime) {
      if ((rawFixedStartTime && !rawFixedStartDate) || (rawFixedEndTime && !rawFixedEndDate)) {
        setStatus("A fixed time needs its date.", true);
        return;
      }
      fixedSlot = normalizeTaskFixedSlot({
        fixedStartDate: rawFixedStartDate,
        fixedStartTime: rawFixedStartTime,
        fixedEndDate: rawFixedEndDate,
        fixedEndTime: rawFixedEndTime
      });
      if ((rawFixedEndDate && !fixedSlot.fixedEndDate) || (rawFixedStartDate && !fixedSlot.fixedStartDate)) {
        setStatus("Fixed slot end must be after start.", true);
        return;
      }
    }
    const subject = String(data.get("subject") || "");
    const record = state.subjects.find((item) => item.key === subject);
    const notes = normalizeNotes(data.get("notes"));
    const links = normalizeLinks([...form.querySelectorAll("[data-edit-links] .tasks-link-row")].map((row) => ({
      id: row.dataset.linkId || makeLinkId(),
      label: row.dataset.linkLabel || "",
      url: row.dataset.linkUrl || ""
    })), makeLinkId);
    const subtasks = normalizeSubtasks([...form.querySelectorAll("[data-edit-subtasks] .tasks-subtask-row")].map((row) => {
      const titleInput = row.querySelector("[data-edit-subtask-title]");
      const check = row.querySelector("[data-edit-subtask-check]");
      const done = !!check?.checked;
      return {
        id: row.dataset.subtaskId || makeLinkId(),
        title: String(titleInput?.value || ""),
        done,
        completedAt: done ? (Number(row.dataset.subtaskCompletedAt) || Date.now()) : null
      };
    }), makeLinkId);
    try {
      const updated = await addTask({
        ...task,
        title,
        dueDate: String(data.get("dueDate") || ""),
        importance: normalizeImportance(data.get("importance")),
        effortLevel: normalizeEffortLevel(data.get("effortLevel")),
        estimateMinutes: normalizeEstimateMinutes(data.get("estimateMinutes")),
        fixedStartDate: fixedSlot.fixedStartDate,
        fixedStartTime: fixedSlot.fixedStartTime,
        fixedEndDate: fixedSlot.fixedEndDate,
        fixedEndTime: fixedSlot.fixedEndTime,
        notes,
        links,
        subtasks,
        subject,
        subjectId: record?.id || ""
      });
      replaceTask(updated);
      state.editingTaskId = null;
      render();
      setStatus("Task updated.");
    } catch {
      setStatus("Could not save the task.", true);
    }
  }

  // ---- Commitment actions --------------------------------------------------
  async function completeCommitmentRow(commitment) {
    try {
      const updated = await addCommitment(completeOccurrence(commitment, toDateKey()));
      replaceCommitment(updated);
      render();
      setStatus("Done for today.");
    } catch {
      setStatus("Could not update the repeat.", true);
    }
  }

  async function skipCommitmentRow(commitment) {
    try {
      const updated = await addCommitment(skipOccurrence(commitment, toDateKey()));
      replaceCommitment(updated);
      render();
      setStatus("Skipped today. It will be back next time.");
    } catch {
      setStatus("Could not skip the repeat.", true);
    }
  }

  async function undoCommitmentRow(commitment) {
    try {
      const updated = await addCommitment(undoOccurrence(commitment, toDateKey()));
      replaceCommitment(updated);
      render();
      setStatus("Reopened for today.");
    } catch {
      setStatus("Could not reopen the repeat.", true);
    }
  }

  async function toggleArchiveCommitment(commitment) {
    try {
      const updated = await addCommitment({
        ...commitment,
        archivedAt: commitment.archivedAt ? null : Date.now()
      });
      replaceCommitment(updated);
      render();
      setStatus(updated.archivedAt ? "Repeat paused." : "Repeat resumed.");
    } catch {
      setStatus("Could not update the repeat.", true);
    }
  }

  async function deleteCommitmentRow(commitment) {
    const ok = await dialog.confirm(
      `Delete "${commitment.title}"? Its completion history will be lost. Pause it instead if you only want to stop it.`,
      "Delete",
      "danger"
    );
    if (!ok) return;
    try {
      await deleteCommitment(commitment.id);
      state.commitments = state.commitments.filter((item) => item.id !== commitment.id);
      if (state.editingCommitmentId === commitment.id) state.editingCommitmentId = null;
      render();
      setStatus("Repeat deleted.");
    } catch {
      setStatus("Could not delete the repeat.", true);
    }
  }

  async function saveCommitmentRow(form) {
    const commitment = state.commitments.find((item) => item.id === form.dataset.commitmentId);
    if (!commitment) return;
    const data = new FormData(form);
    const title = String(data.get("title") || "").trim();
    if (!title) {
      setStatus("Give the repeat a name first.", true);
      form.querySelector('[name="title"]')?.focus();
      return;
    }

    const frequency = String(data.get("repeat") || "daily") === "weekly" ? "weekly" : "daily";
    const weekdays = frequency === "weekly"
      ? readWeekdays(form.querySelector("[data-commitment-weekdays]"))
      : [];
    if (frequency === "weekly" && !weekdays.length) {
      setStatus("Pick at least one repeat day.", true);
      return;
    }

    const rawStartTime = String(data.get("fixedStartTime") || "").trim();
    const rawEndTime = String(data.get("fixedEndTime") || "").trim();
    let startTime = "";
    let endTime = "";
    if (rawStartTime || rawEndTime) {
      const range = normalizeFixedTimeRange(rawStartTime, rawEndTime);
      if (!range.startTime && !range.endTime) {
        setStatus("Fixed time needs a valid time.", true);
        return;
      }
      if (rawStartTime && rawEndTime && !range.endTime) {
        setStatus("Fixed end time must be after start time.", true);
        return;
      }
      startTime = range.startTime;
      endTime = range.endTime;
    }

    const recurrence = {
      ...commitment.recurrence,
      frequency,
      weekdays,
      endDate: String(data.get("endDate") || ""),
      startTime,
      endTime
    };
    if (!recurrence.startDate) recurrence.startDate = toDateKey();
    if (recurrence.endDate && recurrence.endDate < recurrence.startDate) {
      setStatus("The repeat cannot end before it starts.", true);
      return;
    }

    const subject = String(data.get("subject") || "");
    const record = state.subjects.find((item) => item.key === subject);
    const notes = normalizeNotes(data.get("notes"));
    const links = normalizeLinks([...form.querySelectorAll("[data-edit-links] .tasks-link-row")].map((row) => ({
      id: row.dataset.linkId || makeLinkId(),
      label: row.dataset.linkLabel || "",
      url: row.dataset.linkUrl || ""
    })), makeLinkId);
    try {
      const updated = await addCommitment({
        ...commitment,
        title,
        subject,
        subjectId: record?.id || "",
        importance: normalizeImportance(data.get("importance")),
        effortLevel: normalizeEffortLevel(data.get("effortLevel")),
        estimateMinutes: normalizeEstimateMinutes(data.get("estimateMinutes")),
        notes,
        links,
        recurrence
      });
      replaceCommitment(updated);
      state.editingCommitmentId = null;
      render();
      setStatus("Repeat updated.");
    } catch {
      setStatus("Could not save the repeat.", true);
    }
  }

  function handleCommitmentAction(action, commitmentId) {
    const commitment = state.commitments.find((item) => item.id === commitmentId);
    if (!commitment) return Promise.resolve();

    if (action === "complete-commitment") return completeCommitmentRow(commitment);
    if (action === "skip-commitment") return skipCommitmentRow(commitment);
    if (action === "undo-commitment") return undoCommitmentRow(commitment);
    if (action === "toggle-commitment") {
      const status = occurrenceStatus(commitment, toDateKey());
      return status === "done" || status === "skipped"
        ? undoCommitmentRow(commitment)
        : completeCommitmentRow(commitment);
    }
    if (action === "archive-commitment") return toggleArchiveCommitment(commitment);
    if (action === "delete-commitment") return deleteCommitmentRow(commitment);
    if (action === "start-timer-commitment") { startTimerFor("commitment", commitment); return Promise.resolve(); }
    if (action === "edit-commitment") {
      state.editingTaskId = null;
      state.editingCommitmentId = commitment.id;
      render();
    } else if (action === "cancel-commitment") {
      state.editingCommitmentId = null;
      render();
    }
    return Promise.resolve();
  }

  // ---- Events --------------------------------------------------------------
  el.quickAdd?.addEventListener("submit", addFromQuickForm);

  el.quickAdd?.querySelector(".tasks-repeat-pills")?.addEventListener("click", (event) => {
    const pill = event.target.closest("[data-repeat]");
    if (!pill) return;
    setQuickRepeat(pill.dataset.repeat || "none");
  });

  el.quickMoreToggle?.addEventListener("click", () => {
    setMoreOpen(!!el.quickMore?.hidden);
  });

  el.quickLinkAdd?.addEventListener("click", () => {
    const next = addLinkFromInputs(el.quickLinkLabel, el.quickLinkUrl, state.quickLinks);
    if (!next) return;
    state.quickLinks = next;
    renderLinksEditor(el.quickLinksList, state.quickLinks, "remove-quick-link");
  });

  el.quickLinksList?.addEventListener("click", (event) => {
    const btn = event.target.closest('[data-link-action="remove-quick-link"]');
    if (!btn) return;
    state.quickLinks = state.quickLinks.filter((link) => link.id !== btn.dataset.linkId);
    renderLinksEditor(el.quickLinksList, state.quickLinks, "remove-quick-link");
  });

  el.quickSubtaskAdd?.addEventListener("click", () => {
    const title = String(el.quickSubtaskInput?.value || "").trim();
    if (!title) { el.quickSubtaskInput?.focus(); return; }
    if (state.quickSubtasks.length >= 50) { setStatus("Up to 50 subtasks per task.", true); return; }
    state.quickSubtasks = normalizeSubtasks([...state.quickSubtasks, { id: makeLinkId(), title, done: false, completedAt: null }], makeLinkId);
    if (el.quickSubtaskInput) el.quickSubtaskInput.value = "";
    renderQuickSubtasks();
  });

  el.quickSubtaskInput?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    el.quickSubtaskAdd?.click();
  });

  el.quickSubtasksList?.addEventListener("click", (event) => {
    const btn = event.target.closest('[data-subtask-action="remove-quick-subtask"]');
    if (!btn) return;
    const row = btn.closest("[data-subtask-id]");
    state.quickSubtasks = state.quickSubtasks.filter((item) => item.id !== row?.dataset.subtaskId);
    renderQuickSubtasks();
  });

  el.quickSubtasksList?.addEventListener("input", (event) => {
    const input = event.target.closest("[data-quick-subtask-title]");
    if (!input) return;
    const row = input.closest("[data-subtask-id]");
    const id = row?.dataset.subtaskId;
    state.quickSubtasks = state.quickSubtasks.map((item) => item.id === id ? { ...item, title: input.value } : item);
  });

  el.quickWeekdays?.addEventListener("click", (event) => {
    const chip = event.target.closest(".tasks-weekday");
    if (chip) toggleChip(chip);
  });

  el.filters?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter]");
    if (!button) return;
    state.filter = button.dataset.filter || "all";
    render();
  });

  el.filterSubject?.addEventListener("change", () => {
    state.subjectFilter = el.filterSubject.value || "";
    render();
  });

  el.list.addEventListener("click", (event) => {
    const subtaskAction = event.target.closest("[data-subtask-action]");
    if (subtaskAction) {
      if (subtaskAction.dataset.subtaskAction === "remove-edit-subtask") {
        subtaskAction.closest(".tasks-subtask-row")?.remove();
        return;
      }
      if (subtaskAction.dataset.subtaskAction === "add-edit-subtask") {
        const form = subtaskAction.closest("form");
        if (!form) return;
        const input = form.querySelector("[data-edit-subtask-input]");
        const title = String(input?.value || "").trim();
        if (!title) { input?.focus(); return; }
        const list = form.querySelector("[data-edit-subtasks]");
        if (!list) return;
        if (list.querySelectorAll(".tasks-subtask-row").length >= 50) { setStatus("Up to 50 subtasks per task.", true); return; }
        const row = document.createElement("div");
        row.className = "tasks-subtask-row";
        row.dataset.subtaskId = makeLinkId();
        row.dataset.subtaskDone = "0";
        row.dataset.subtaskCompletedAt = "0";
        row.innerHTML = `<input type="checkbox" data-edit-subtask-check aria-label="Subtask done">
          <input type="text" value="${escapeHtml(title)}" maxlength="200" aria-label="Subtask title" data-edit-subtask-title>
          <button type="button" class="tasks-subtask-remove" data-subtask-action="remove-edit-subtask" aria-label="Remove subtask">Remove</button>`;
        list.appendChild(row);
        if (input) input.value = "";
        return;
      }
    }
    const linkAction = event.target.closest("[data-link-action]");
    if (linkAction) {
      if (linkAction.dataset.linkAction === "remove-edit-link") {
        linkAction.closest(".tasks-link-row")?.remove();
        return;
      }
      if (linkAction.dataset.linkAction === "add-edit-link") {
        const form = linkAction.closest("form");
        if (!form) return;
        const labelInput = form.querySelector("[data-edit-link-label]");
        const urlInput = form.querySelector("[data-edit-link-url]");
        const url = normalizeLinkUrl(urlInput?.value || "");
        if (!url) { setStatus("Enter a valid http(s) link.", true); urlInput?.focus(); return; }
        const list = form.querySelector("[data-edit-links]");
        if (!list) return;
        const existing = [...list.querySelectorAll(".tasks-link-row")].length;
        if (existing >= 10) { setStatus("Up to 10 links per task.", true); return; }
        const label = String(labelInput?.value || "").trim() || linkHostname(url) || url;
        const row = document.createElement("div");
        row.className = "tasks-link-row";
        row.dataset.linkId = makeLinkId();
        row.dataset.linkLabel = String(labelInput?.value || "").trim();
        row.dataset.linkUrl = url;
        row.innerHTML = `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(url)}">${escapeHtml(label)}</a>
          <button type="button" class="tasks-link-remove" data-link-action="remove-edit-link" aria-label="Remove link">Remove</button>`;
        list.appendChild(row);
        if (labelInput) labelInput.value = "";
        if (urlInput) urlInput.value = "";
        return;
      }
    }
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) return;
    if (actionEl.dataset.action === "use-estimate-suggestion") {
      const form = actionEl.closest("form");
      const input = form?.querySelector('input[name="estimateMinutes"]');
      if (input) input.value = String(Math.max(1, Math.floor(Number(actionEl.dataset.suggestMinutes) || 0)) || "");
      return;
    }

    const commitmentRow = actionEl.closest("[data-commitment-id]");
    if (commitmentRow) {
      handleCommitmentAction(actionEl.dataset.action, commitmentRow.dataset.commitmentId);
      return;
    }

    const row = actionEl.closest("[data-task-id]");
    if (!row) return;
    const task = state.tasks.find((item) => item.id === row.dataset.taskId);
    if (!task) return;

    const action = actionEl.dataset.action;
    if (action === "toggle") toggleTask(task);
    else if (action === "start-timer-task") startTimerFor("task", task);
    else if (action === "edit") {
      state.editingCommitmentId = null;
      state.editingTaskId = task.id;
      render();
    } else if (action === "cancel") {
      state.editingTaskId = null;
      render();
    } else if (action === "delete") {
      deleteTaskRow(task);
    }
  });

  el.list.addEventListener("change", async (event) => {
    const checkbox = event.target.closest("[data-subtask-toggle]");
    if (!checkbox) return;
    const row = checkbox.closest("[data-task-id]");
    const task = state.tasks.find((item) => item.id === row?.dataset.taskId);
    if (!task) return;
    const subtasks = toggleSubtaskInList(normalizeSubtasks(task.subtasks, makeLinkId), checkbox.dataset.subtaskToggle);
    try {
      const updated = await addTask({ ...task, subtasks });
      replaceTask(updated);
      render();
    } catch {
      setStatus("Could not update the subtask.", true);
      render();
    }
  });

  el.list.addEventListener("submit", (event) => {
    const form = event.target.closest(".task-edit-form");
    if (!form) return;
    event.preventDefault();
    saveTaskRow(form);
  });

  el.list.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !state.editingTaskId) return;
    event.preventDefault();
    state.editingTaskId = null;
    render();
  });

  el.recurringList?.addEventListener("click", (event) => {
    const chip = event.target.closest(".tasks-weekday");
    if (chip) {
      toggleChip(chip);
      return;
    }
    const linkAction = event.target.closest("[data-link-action]");
    if (linkAction) {
      if (linkAction.dataset.linkAction === "remove-edit-link") {
        linkAction.closest(".tasks-link-row")?.remove();
        return;
      }
      if (linkAction.dataset.linkAction === "add-edit-link") {
        const form = linkAction.closest("form");
        if (!form) return;
        const labelInput = form.querySelector("[data-edit-link-label]");
        const urlInput = form.querySelector("[data-edit-link-url]");
        const url = normalizeLinkUrl(urlInput?.value || "");
        if (!url) { setStatus("Enter a valid http(s) link.", true); urlInput?.focus(); return; }
        const list = form.querySelector("[data-edit-links]");
        if (!list) return;
        const existing = [...list.querySelectorAll(".tasks-link-row")].length;
        if (existing >= 10) { setStatus("Up to 10 links per task.", true); return; }
        const label = String(labelInput?.value || "").trim() || linkHostname(url) || url;
        const row = document.createElement("div");
        row.className = "tasks-link-row";
        row.dataset.linkId = makeLinkId();
        row.dataset.linkLabel = String(labelInput?.value || "").trim();
        row.dataset.linkUrl = url;
        row.innerHTML = `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(url)}">${escapeHtml(label)}</a>
          <button type="button" class="tasks-link-remove" data-link-action="remove-edit-link" aria-label="Remove link">Remove</button>`;
        list.appendChild(row);
        if (labelInput) labelInput.value = "";
        if (urlInput) urlInput.value = "";
        return;
      }
    }
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) return;
    if (actionEl.dataset.action === "use-estimate-suggestion") {
      const form = actionEl.closest("form");
      const input = form?.querySelector('input[name="estimateMinutes"]');
      if (input) input.value = String(Math.max(1, Math.floor(Number(actionEl.dataset.suggestMinutes) || 0)) || "");
      return;
    }
    const card = actionEl.closest("[data-commitment-id]");
    if (!card) return;
    handleCommitmentAction(actionEl.dataset.action, card.dataset.commitmentId);
  });

  el.recurringList?.addEventListener("change", (event) => {
    const select = event.target.closest("[data-commitment-repeat]");
    if (!select) return;
    const form = select.closest("form");
    const chips = form?.querySelector("[data-commitment-weekdays]");
    if (!chips) return;
    chips.hidden = select.value !== "weekly";
    if (select.value === "weekly" && !readWeekdays(chips).length) {
      seedWeekday(chips, toDateKey());
    }
  });

  el.recurringList?.addEventListener("submit", (event) => {
    const form = event.target.closest(".commitment-edit-form");
    if (!form) return;
    event.preventDefault();
    saveCommitmentRow(form);
  });

  el.recurringList?.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !state.editingCommitmentId) return;
    event.preventDefault();
    state.editingCommitmentId = null;
    render();
  });

  async function reload() {
    const [tasks, commitments, subjects] = await Promise.all([
      getAllTasks(),
      getAllCommitments(),
      getSubjects()
    ]);
    state.tasks = tasks || [];
    state.commitments = commitments || [];
    state.subjects = (subjects || []).slice().sort(compareSubjectRecords);
    if (state.subjectFilter && !state.subjects.some((item) => item.key === state.subjectFilter)) {
      state.subjectFilter = "";
    }
    if (el.quickSubject) {
      el.quickSubject.innerHTML = subjectOptions(state.subjectFilter);
      el.quickSubject.value = state.subjectFilter;
    }
    if (el.filterSubject) {
      el.filterSubject.innerHTML = subjectOptions("", "All subjects");
      el.filterSubject.value = state.subjectFilter;
    }
    // Do not rebuild an open edit form underneath the user; its save uses
    // the refreshed record, so timer-logged time still survives the save.
    if (state.editingTaskId || state.editingCommitmentId) return;
    render();
  }

  window.__neuronetTasksRefresh = () => {
    if (!el.list?.isConnected) return;
    void reload().catch(() => {});
  };

  try {
    const [tasks, commitments, subjects] = await Promise.all([
      getAllTasks(),
      getAllCommitments(),
      getSubjects()
    ]);
    state.tasks = tasks || [];
    state.commitments = commitments || [];
    state.subjects = (subjects || []).slice().sort(compareSubjectRecords);
    if (state.subjectFilter && !state.subjects.some((item) => item.key === state.subjectFilter)) {
      state.subjectFilter = "";
    }
    if (el.quickSubject) {
      el.quickSubject.innerHTML = subjectOptions(state.subjectFilter);
      el.quickSubject.value = state.subjectFilter;
    }
    if (el.filterSubject) {
      el.filterSubject.innerHTML = subjectOptions("", "All subjects");
      el.filterSubject.value = state.subjectFilter;
    }
    if (el.quickWeekdays) el.quickWeekdays.innerHTML = weekdayChips([]);
    updateQuickRepeatUi();
    render();
    if (context.intent === "habit") {
      setQuickRepeat("weekly");
      if (el.recurring) el.recurring.open = true;
      el.quickTitle?.focus();
    } else if (context.intent === "task") {
      el.quickTitle?.focus();
    }
  } catch {
    setStatus("Could not load tasks.", true);
  }
}
