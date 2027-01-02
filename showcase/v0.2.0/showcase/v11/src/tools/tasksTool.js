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
  estimateSuggestionForRecord,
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
import {
  filterTopicIdsForSubject,
  normalizeTopicIds,
  resolveLinkedTopics,
  resolveTopicSubjectRecord,
  topicsForAssociationScope
} from "./topicsModel.js";
import { buildTaskMaintenanceEvent } from "./topicMaintenance.js";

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
    getAllTopics,
    escapeHtml,
    onTopicActivity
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
    quickTopicField: $("tasksQuickTopicField"),
    quickTopicList: $("tasksQuickTopicList"),
    quickTopicEmpty: $("tasksQuickTopicEmpty"),
    quickSubmitLabel: $("tasksQuickSubmitLabel"),
    quickSubmitBtn: $("tasksQuickSubmitBtn"),
    quickSubmitIcon: $("tasksQuickSubmitIcon"),
    quickCancelEditBtn: $("tasksQuickCancelEditBtn"),
    quickEditBanner: $("tasksQuickEditBanner"),
    quickEditLabel: $("tasksQuickEditLabel"),
    quickCancelEdit: $("tasksQuickCancelEdit"),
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
    topics: [],
    filter: "open",
    subjectFilter: String(context.subject || ""),
    editingTaskId: null,
    editingCommitmentId: null,
    quickLinks: [],
    quickSubtasks: [],
    quickTopicIds: []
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

  function subjectRecordForKey(key) {
    const value = String(key || "");
    if (!value) return null;
    return state.subjects.find((item) => item.key === value) || null;
  }

  function availableTopicsForSubjectKey(subjectKey) {
    const record = subjectRecordForKey(subjectKey);
    return topicsForAssociationScope(state.topics, {
      subjectId: record?.id || "",
      subjectKey: record?.key || subjectKey || ""
    });
  }

  function readCheckedTopicIds(container) {
    if (!container) return [];
    return normalizeTopicIds(
      [...container.querySelectorAll('input[type="checkbox"][data-topic-id]:checked')]
        .map((input) => input.dataset.topicId)
    );
  }

  function renderTopicPicker(container, emptyEl, { subjectKey = "", selectedTopicIds = [] } = {}) {
    if (!container) return [];
    const available = availableTopicsForSubjectKey(subjectKey);
    const selected = new Set(normalizeTopicIds(selectedTopicIds));
    const pruned = available
      .map((topic) => String(topic.id || "").trim())
      .filter((id) => selected.has(id));
    if (!available.length) {
      container.innerHTML = "";
      if (emptyEl) {
        emptyEl.hidden = false;
        emptyEl.textContent = String(subjectKey || "").trim()
          ? "No topics for this subject yet."
          : "No topics yet.";
      }
      return [];
    }
    if (emptyEl) {
      emptyEl.hidden = true;
      emptyEl.textContent = "";
    }
    container.innerHTML = available.map((topic) => {
      const id = String(topic.id || "").trim();
      const checked = selected.has(id) ? " checked" : "";
      const title = escapeHtml(String(topic.title || "").trim() || "Untitled topic");
      return `<label class="tasks-topic-option"><input type="checkbox" data-topic-id="${escapeHtml(id)}"${checked}><span>${title}</span></label>`;
    }).join("");
    return pruned;
  }

  function syncQuickTopicPicker({ preserveSelection = true } = {}) {
    if (!el.quickTopicField) return;
    const recurring = String(el.quickRepeat?.value || "none") !== "none";
    const editingCommitment = !!state.editingCommitmentId;
    const show = !recurring && !editingCommitment;
    el.quickTopicField.hidden = !show;
    if (!show) {
      if (el.quickTopicList) {
        const current = readCheckedTopicIds(el.quickTopicList);
        if (current.length) state.quickTopicIds = current;
        el.quickTopicList.innerHTML = "";
      }
      if (el.quickTopicEmpty) { el.quickTopicEmpty.hidden = true; el.quickTopicEmpty.textContent = ""; }
      return;
    }
    const subjectKey = String(el.quickSubject?.value || "");
    const hasRenderedOptions = !!el.quickTopicList?.querySelector("[data-topic-id]");
    const selected = preserveSelection
      ? (hasRenderedOptions ? readCheckedTopicIds(el.quickTopicList) : normalizeTopicIds(state.quickTopicIds))
      : normalizeTopicIds(state.quickTopicIds);
    state.quickTopicIds = renderTopicPicker(el.quickTopicList, el.quickTopicEmpty, {
      subjectKey,
      selectedTopicIds: selected
    });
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
    let value = (mode === "daily" || mode === "weekly") ? mode : "none";
    if (state.editingCommitmentId && value === "none") value = "daily";
    if (state.editingTaskId) value = "none";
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
    const editingCommitment = !!state.editingCommitmentId;
    const editingTask = !!state.editingTaskId;
    const editing = editingCommitment || editingTask;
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
    if (el.quickSubmitLabel) el.quickSubmitLabel.textContent = editing ? "Save changes" : (recurring ? "Add repeat" : "Add task");
    if (el.quickSubmitIcon) el.quickSubmitIcon.className = editing ? "fa-solid fa-check" : "fa-solid fa-plus";
    if (el.quickTitle) {
      el.quickTitle.placeholder = editingCommitment
        ? "Repeat name"
        : (editingTask ? "Task name" : (recurring ? "Add a repeat — e.g. Biology recall" : "Add a task — e.g. Finish Macbeth essay"));
    }
    if (seed && mode === "weekly" && el.quickWeekdays && !readWeekdays(el.quickWeekdays).length) {
      seedWeekday(el.quickWeekdays, toDateKey());
    }
    syncFixedMode();
    syncQuickTopicPicker();
  }

  function setQuickEditMode(editing) {
    const kind = !editing ? "" : (editing.kind === "task" ? "task" : "commitment");
    const title = String(editing?.title || "").trim() || (kind === "task" ? "Untitled" : "Untitled");
    const active = !!kind;
    if (el.quickEditBanner) el.quickEditBanner.hidden = !active;
    if (el.quickCancelEditBtn) el.quickCancelEditBtn.hidden = !active;
    el.quickAdd?.classList.toggle("is-editing", active);
    if (el.quickEditLabel) {
      if (kind === "task") el.quickEditLabel.textContent = `Editing task: ${title}`;
      else if (kind === "commitment") el.quickEditLabel.textContent = `Editing repeat: ${title}`;
      else el.quickEditLabel.textContent = "Editing";
    }
    el.quickAdd?.querySelectorAll('[data-repeat="none"]').forEach((btn) => {
      const disabled = kind === "commitment";
      btn.disabled = disabled;
      btn.setAttribute("aria-disabled", String(disabled));
    });
    el.quickAdd?.querySelectorAll('[data-repeat="daily"], [data-repeat="weekly"]').forEach((btn) => {
      const disabled = kind === "task";
      btn.disabled = disabled;
      btn.setAttribute("aria-disabled", String(disabled));
    });
  }

  function resetQuickForm({ focusTitle = true } = {}) {
    state.editingTaskId = null;
    state.editingCommitmentId = null;
    clearQuickLegacySubjectOptions();
    setQuickEditMode(null);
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
    state.quickTopicIds = [];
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
    // updateQuickRepeatUi syncs the picker from the DOM first; clear that
    // restored selection so a reset form never keeps the previous task's topics.
    state.quickTopicIds = [];
    syncQuickTopicPicker({ preserveSelection: false });
    if (focusTitle) el.quickTitle?.focus();
  }

  function beginEditCommitment(commitment) {
    if (!commitment) return;
    state.editingTaskId = null;
    state.editingCommitmentId = commitment.id;
    setQuickEditMode(commitment);
    if (el.quickTitle) el.quickTitle.value = String(commitment.title || "");
    if (el.quickSubject) el.quickSubject.value = String(commitment.subject || "");
    if (el.quickImportance) el.quickImportance.value = normalizeImportance(commitment.importance);
    if (el.quickEffort) el.quickEffort.value = normalizeEffortLevel(commitment.effortLevel);
    if (el.quickEstimate) el.quickEstimate.value = normalizeEstimateMinutes(commitment.estimateMinutes) || "";
    if (el.quickEnd) el.quickEnd.value = String(commitment.recurrence?.endDate || "");
    if (el.quickNotes) el.quickNotes.value = String(commitment.notes || "");
    if (el.quickLinkLabel) el.quickLinkLabel.value = "";
    if (el.quickLinkUrl) el.quickLinkUrl.value = "";
    state.quickLinks = normalizeLinks(commitment.links, makeLinkId);
    renderLinksEditor(el.quickLinksList, state.quickLinks, "remove-quick-link");
    if (el.quickSubtaskInput) el.quickSubtaskInput.value = "";
    state.quickSubtasks = [];
    state.quickTopicIds = [];
    renderQuickSubtasks();

    const frequency = commitment.recurrence?.frequency === "weekly" ? "weekly" : "daily";
    setQuickRepeat(frequency);
    if (el.quickWeekdays) {
      el.quickWeekdays.querySelectorAll(".tasks-weekday").forEach((chip) => setChipActive(chip, false));
      for (const day of (commitment.recurrence?.weekdays || [])) {
        const chip = el.quickWeekdays.querySelector(`[data-weekday="${Number(day)}"]`);
        if (chip) setChipActive(chip, true);
      }
      if (frequency === "weekly" && !readWeekdays(el.quickWeekdays).length) seedWeekday(el.quickWeekdays, toDateKey());
    }
    clearQuickFixedInputs();
    if (el.quickFixedStartTime) el.quickFixedStartTime.value = String(commitment.recurrence?.startTime || "");
    if (el.quickFixedEndTime) el.quickFixedEndTime.value = String(commitment.recurrence?.endTime || "");

    setMoreOpen(true);
    updateQuickRepeatUi();
    render();
    el.quickAdd?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    el.quickTitle?.focus();
  }

  function clearQuickLegacySubjectOptions() {
    if (!el.quickSubject) return;
    [...el.quickSubject.options].forEach((opt) => {
      if (opt.dataset.legacySubject === "1") opt.remove();
    });
  }

  function ensureQuickSubjectOption(subjectKey) {
    const key = String(subjectKey || "");
    if (!el.quickSubject || !key) return;
    const exists = [...el.quickSubject.options].some((opt) => opt.value === key);
    if (exists) return;
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = key;
    opt.dataset.legacySubject = "1";
    el.quickSubject.appendChild(opt);
  }

  function beginEditTask(task) {
    if (!task) return;
    state.editingCommitmentId = null;
    state.editingTaskId = task.id;
    setQuickEditMode({ kind: "task", title: task.title || "Untitled" });

    const subjectRecord = resolveTopicSubjectRecord(task, state.subjects);
    const subjectKey = String(subjectRecord?.key || task.subject || "").trim();
    if (el.quickTitle) el.quickTitle.value = String(task.title || "");
    clearQuickLegacySubjectOptions();
    ensureQuickSubjectOption(subjectKey);
    if (el.quickSubject) el.quickSubject.value = subjectKey;
    if (el.quickDue) el.quickDue.value = String(task.dueDate || "");
    if (el.quickImportance) el.quickImportance.value = normalizeImportance(task.importance);
    if (el.quickEffort) el.quickEffort.value = normalizeEffortLevel(task.effortLevel);
    if (el.quickEstimate) el.quickEstimate.value = normalizeEstimateMinutes(task.estimateMinutes) || "";
    if (el.quickEnd) el.quickEnd.value = "";
    if (el.quickNotes) el.quickNotes.value = String(task.notes || "");
    if (el.quickLinkLabel) el.quickLinkLabel.value = "";
    if (el.quickLinkUrl) el.quickLinkUrl.value = "";
    state.quickLinks = normalizeLinks(task.links, makeLinkId);
    renderLinksEditor(el.quickLinksList, state.quickLinks, "remove-quick-link");
    if (el.quickSubtaskInput) el.quickSubtaskInput.value = "";
    state.quickSubtasks = normalizeSubtasks(task.subtasks, makeLinkId);
    renderQuickSubtasks();

    clearQuickFixedInputs();
    const fixedSlot = normalizeTaskFixedSlot(task);
    if (el.quickFixedStartDate) el.quickFixedStartDate.value = fixedSlot.fixedStartDate;
    if (el.quickFixedStartTimeOnce) el.quickFixedStartTimeOnce.value = fixedSlot.fixedStartTime;
    if (el.quickFixedEndDate) el.quickFixedEndDate.value = fixedSlot.fixedEndDate;
    if (el.quickFixedEndTimeOnce) el.quickFixedEndTimeOnce.value = fixedSlot.fixedEndTime;

    setQuickRepeat("none");
    if (el.quickWeekdays) {
      el.quickWeekdays.querySelectorAll(".tasks-weekday").forEach((chip) => setChipActive(chip, false));
    }
    setMoreOpen(true);
    // setQuickRepeat syncs the picker from the previous DOM state, so apply the
    // task's canonical selections after that and re-render without preserving.
    state.quickTopicIds = filterTopicIdsForSubject(task.topicIds, state.topics, {
      subjectId: subjectRecord?.id || task.subjectId || "",
      subjectKey
    });
    syncQuickTopicPicker({ preserveSelection: false });
    updateQuickRepeatUi();
    render();
    el.quickAdd?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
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
    const topicIds = mode === "none"
      ? filterTopicIdsForSubject(readCheckedTopicIds(el.quickTopicList), state.topics, { subjectId: record?.id || "", subjectKey: subject })
      : [];
    const editingExisting = state.editingCommitmentId
      ? state.commitments.find((item) => item.id === state.editingCommitmentId)
      : null;
    const repeatStartDate = editingExisting?.recurrence?.startDate || todayKey;

    if (mode === "weekly" && !readWeekdays(el.quickWeekdays).length) {
      setStatus("Pick at least one repeat day.", true);
      return;
    }
    const endDate = String(el.quickEnd?.value || "");
    if (mode !== "none" && endDate && endDate < repeatStartDate) {
      setStatus(state.editingCommitmentId ? "The repeat cannot end before it starts." : "The repeat cannot end before today.", true);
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
      if (state.editingCommitmentId) {
        if (mode === "none") {
          setStatus("A repeat needs a repeat schedule.", true);
          return;
        }
        if (!editingExisting) {
          setStatus("That repeat no longer exists.", true);
          resetQuickForm();
          render();
          return;
        }
        const updated = await addCommitment({
          ...editingExisting,
          title,
          subject,
          subjectId: record?.id || "",
          importance,
          effortLevel,
          estimateMinutes,
          notes,
          links,
          recurrence: {
            ...(editingExisting.recurrence || {}),
            frequency: mode,
            weekdays: mode === "weekly" ? readWeekdays(el.quickWeekdays) : [],
            startDate: repeatStartDate,
            endDate,
            startTime: fixedRange.startTime,
            endTime: fixedRange.endTime
          }
        });
        replaceCommitment(updated);
        resetQuickForm();
        render();
        setStatus("Repeat updated.");
        return;
      }

      if (state.editingTaskId) {
        const editingTask = state.tasks.find((item) => item.id === state.editingTaskId);
        if (!editingTask) {
          setStatus("That task no longer exists.", true);
          resetQuickForm();
          render();
          return;
        }
        const updated = await addTask({
          ...editingTask,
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
          subjectId: record?.id || "",
          topicIds
        });
        replaceTask(updated);
        resetQuickForm();
        render();
        setStatus("Task updated.");
        return;
      }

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
          subjectId: record?.id || "",
          topicIds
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
      setStatus(
        state.editingCommitmentId
          ? "Could not save the repeat."
          : state.editingTaskId
            ? "Could not save the task."
            : (mode === "none" ? "Could not add the task." : "Could not add the repeat."),
        true
      );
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
    const bucket = taskBucket(task, todayKey);
    const subject = subjectLabelFor(task);
    const due = formatDueLabel(task.dueDate, todayKey);
    const importance = importanceLabel(task.importance);
    const effort = effortLevelLabel(task.effortLevel);
    const estimate = formatEstimateMinutes(task.estimateMinutes);
    const estimateHint = !task.done ? formatEstimateSuggestion(estimateSuggestionForRecord(task)) : "";
    const fixedSlot = formatTaskFixedSlotLabel(task, todayKey);
    const tracked = formatTrackedMinutes(totalTrackedMinutes(task.timeEntries));
    const topicChips = resolveLinkedTopics(task.topicIds, state.topics)
      .map((topic) => {
        const title = String(topic.title || "").trim() || "Untitled topic";
        return `<span class="task-chip topic" title="${escapeHtml(title)}"><i class="fa-solid fa-tag" aria-hidden="true"></i>${escapeHtml(title)}</span>`;
      })
      .join("");
    const chips = [
      subject ? `<span class="task-chip subject">${escapeHtml(subject)}</span>` : "",
      topicChips,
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
        ${estimateHint ? `<p class="task-estimate-hint"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i><span>${escapeHtml(estimateHint)}</span></p>` : ""}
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
    const estimateHint = !done ? formatEstimateSuggestion(estimateSuggestionForRecord(commitment)) : "";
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
        ${estimateHint ? `<p class="task-estimate-hint"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i><span>${escapeHtml(estimateHint)}</span></p>` : ""}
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
  function renderCommitmentCard(commitment, todayKey) {
    const isEditing = state.editingCommitmentId === commitment.id;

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
    actions.push(`<button type="button" class="tasks-ghost-btn" data-action="${isEditing ? "cancel-commitment" : "edit-commitment"}"><i class="fa-solid ${isEditing ? "fa-xmark" : "fa-pen"}" aria-hidden="true"></i> ${isEditing ? "Cancel edit" : "Edit"}</button>`);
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

    return `<article class="commitment-card${archived ? " paused" : ""}${isEditing ? " editing" : ""}" data-commitment-id="${escapeHtml(commitment.id)}">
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

    renderRecurring(todayKey);
  }

  // ---- Task actions --------------------------------------------------------
  async function toggleTask(task) {
    const done = !task.done;
    const completedAt = done ? Date.now() : null;
    try {
      const updated = await addTask({ ...task, done, completedAt });
      replaceTask(updated);
      render();
      setStatus(done ? "Task completed." : "Task reopened.");
      if (done && typeof onTopicActivity === "function") {
        try {
          const event = buildTaskMaintenanceEvent(updated, { now: completedAt, topics: state.topics });
          if (event) await Promise.resolve(onTopicActivity(event));
        } catch (err) {
          console.warn("[Tasks] Topic maintenance hook failed:", err);
        }
      }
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
      if (state.editingTaskId === task.id) resetQuickForm({ focusTitle: false });
      render();
      setStatus("Task deleted.");
    } catch {
      setStatus("Could not delete the task.", true);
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
      if (state.editingCommitmentId === commitment.id) resetQuickForm({ focusTitle: false });
      render();
      setStatus("Repeat deleted.");
    } catch {
      setStatus("Could not delete the repeat.", true);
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
      beginEditCommitment(commitment);
    } else if (action === "cancel-commitment") {
      resetQuickForm();
      render();
    }
    return Promise.resolve();
  }

  // ---- Events --------------------------------------------------------------
  el.quickAdd?.addEventListener("submit", addFromQuickForm);
  el.quickSubject?.addEventListener("change", () => {
    syncQuickTopicPicker({ preserveSelection: true });
  });
  el.quickCancelEdit?.addEventListener("click", () => { resetQuickForm(); render(); });
  el.quickCancelEditBtn?.addEventListener("click", () => { resetQuickForm(); render(); });
  el.quickAdd?.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || (!state.editingCommitmentId && !state.editingTaskId)) return;
    event.preventDefault();
    resetQuickForm();
    render();
  });

  el.quickAdd?.querySelector(".tasks-repeat-pills")?.addEventListener("click", (event) => {
    const pill = event.target.closest("[data-repeat]");
    if (!pill || pill.disabled) return;
    if (state.editingCommitmentId && pill.dataset.repeat === "none") return;
    if (state.editingTaskId && pill.dataset.repeat !== "none") return;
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
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) return;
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
      beginEditTask(task);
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


  el.recurringList?.addEventListener("click", (event) => {
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) return;
    const card = actionEl.closest("[data-commitment-id]");
    if (!card) return;
    handleCommitmentAction(actionEl.dataset.action, card.dataset.commitmentId);
  });

  el.recurringList?.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !state.editingCommitmentId) return;
    event.preventDefault();
    resetQuickForm();
    render();
  });

  async function reload() {
    const [tasks, commitments, subjects, topics] = await Promise.all([
      getAllTasks(),
      getAllCommitments(),
      getSubjects(),
      typeof getAllTopics === "function" ? getAllTopics().catch(() => []) : Promise.resolve([])
    ]);
    state.tasks = tasks || [];
    state.commitments = commitments || [];
    state.subjects = (subjects || []).slice().sort(compareSubjectRecords);
    state.topics = Array.isArray(topics) ? topics : [];
    if (state.subjectFilter && !state.subjects.some((item) => item.key === state.subjectFilter)) {
      state.subjectFilter = "";
    }
    if (el.filterSubject) {
      el.filterSubject.innerHTML = subjectOptions("", "All subjects");
      el.filterSubject.value = state.subjectFilter;
    }
    // Do not rebuild an open edit form underneath the user; its save uses
    // the refreshed record, so timer-logged time still survives the save.
    if (state.editingTaskId || state.editingCommitmentId) return;
    if (el.quickSubject) {
      el.quickSubject.innerHTML = subjectOptions(state.subjectFilter);
      el.quickSubject.value = state.subjectFilter;
    }
    syncQuickTopicPicker();
    render();
  }

  window.__neuronetTasksRefresh = () => {
    if (!el.list?.isConnected) return;
    void reload().catch(() => {});
  };

  try {
    const [tasks, commitments, subjects, topics] = await Promise.all([
      getAllTasks(),
      getAllCommitments(),
      getSubjects(),
      typeof getAllTopics === "function" ? getAllTopics().catch(() => []) : Promise.resolve([])
    ]);
    state.tasks = tasks || [];
    state.commitments = commitments || [];
    state.subjects = (subjects || []).slice().sort(compareSubjectRecords);
    state.topics = Array.isArray(topics) ? topics : [];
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
    syncQuickTopicPicker({ preserveSelection: false });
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
