import { dialog } from "./dialog.js";
import { compareSubjectRecords, subjectOptionLabel } from "../subjectModel.js";
import {
  TASK_BUCKETS,
  MAX_SUBTASKS,
  MAX_SUBTASK_TITLE_LENGTH,
  MAX_PROGRESS_TOTAL,
  applyProgressUpdate,
  compareOpenTasks,
  countOpenTasks,
  countOverdueTasks,
  formatDueLabel,
  formatEstimateMinutes,
  formatFixedTimeRangeLabel,
  formatTaskFixedSlotLabel,
  groupTasks,
  normalizeEffortLevel,
  effortLevelLabel,
  normalizeEstimateMinutes,
  normalizeSubtasks,
  normalizeSubtaskTitle,
  nextIncompleteSubtask,
  normalizeTaskProgress,
  normalizeTaskFixedSlot,
  normalizeFixedTimeRange,
  normalizeLinks,
  normalizeLinkUrl,
  normalizeNotes,
  linkHostname,
  parseSubtaskImportText,
  planSubtaskImport,
  progressPercent,
  progressSummaryLabel,
  subtaskProgress,
  toggleSubtaskInList,
  totalTrackedMinutes,
  formatTrackedMinutes,
  estimateSuggestionForRecord,
  formatEstimateSuggestion,
  taskBucket,
  toDateKey,
  countLaterTasks,
  deferTaskToLater as buildDeferredTask,
  effectiveLaterUntil,
  formatLaterBackoff,
  isTaskLater,
  laterBackoffDays,
  normalizeLaterCount,
  restoreTaskFromLater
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
import { pushSystemMessage } from "../systemMessages.js";
import { maybeNotifyReturnedLaterTasks } from "./laterNotices.js";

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
    quickPrimary: $("tasksQuickPrimary"),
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
    quickSubtasksHint: $("tasksQuickSubtasksHint"),
    quickChecklistMode: $("tasksQuickChecklistMode"),
    quickProgressMode: $("tasksQuickProgressMode"),
    quickProgressUnit: $("tasksQuickProgressUnit"),
    quickProgressTotal: $("tasksQuickProgressTotal"),
    quickSubtaskImportPanel: $("tasksQuickSubtaskImportPanel"),
    progressDialog: $("tasksProgressDialog"),
    progressDialogTitle: $("tasksProgressDialogTitle"),
    progressDialogSummary: $("tasksProgressDialogSummary"),
    progressDialogInput: $("tasksProgressDialogInput"),
    progressDialogInputLabel: $("tasksProgressDialogInputLabel"),
    progressDialogConfirm: $("tasksProgressDialogConfirm"),
    progressDialogCancel: $("tasksProgressDialogCancel"),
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
    later: $("tasksLater"),
    laterList: $("tasksLaterList"),
    laterCount: $("tasksLaterCount"),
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
    quickSubtaskMode: "checklist",
    pendingSubtaskImport: null,
    quickProgress: null,
    quickTopicIds: [],
    progressDialogTaskId: null,
    progressDialogMode: "add",
    selectedTaskId: ""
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

  function startTimerFor(kind, record, subtask = null) {
    const store = window.__neuronetTimerStore;
    if (!store?.linkTask || !record?.id) {
      setStatus("Timer is not available.", true);
      return;
    }
    const subtaskId = String(subtask?.id || "").trim();
    const subtaskTitle = normalizeSubtaskTitle(subtask?.title || "");
    const link = {
      kind,
      id: record.id,
      title: String(record.title || "").trim()
    };
    if (kind === "task" && subtaskId) {
      link.subtaskId = subtaskId;
      link.subtaskTitle = subtaskTitle;
    }
    store.linkTask(link, { prefillLabel: true });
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

  function resizeSubtaskTitleInput(input) {
    if (!input || input.tagName !== "TEXTAREA") return;
    input.style.height = "auto";
    input.style.height = `${Math.max(28, input.scrollHeight)}px`;
  }

  function renderQuickSubtasks() {
    if (!el.quickSubtasksList) return;
    const items = normalizeSubtasks(state.quickSubtasks, makeLinkId);
    state.quickSubtasks = items;
    if (!items.length) { el.quickSubtasksList.innerHTML = ""; return; }
    el.quickSubtasksList.innerHTML = items.map((item) => {
      const title = String(item.title || "");
      const multiline = title.includes("\n");
      const field = multiline
        ? `<textarea class="tasks-subtask-title-input" rows="1" maxlength="${MAX_SUBTASK_TITLE_LENGTH}" aria-label="Subtask title" data-quick-subtask-title>${escapeHtml(title)}</textarea>`
        : `<input type="text" value="${escapeHtml(title)}" maxlength="${MAX_SUBTASK_TITLE_LENGTH}" aria-label="Subtask title" data-quick-subtask-title>`;
      return `
      <div class="tasks-subtask-row" data-subtask-id="${escapeHtml(item.id)}">
        ${field}
        <button type="button" class="tasks-subtask-remove" data-subtask-action="remove-quick-subtask" aria-label="Remove subtask">Remove</button>
      </div>
    `;
    }).join("");
    el.quickSubtasksList.querySelectorAll("textarea[data-quick-subtask-title]").forEach(resizeSubtaskTitleInput);
  }

  function clearPendingSubtaskImport({ focusInput = false } = {}) {
    const had = !!state.pendingSubtaskImport;
    state.pendingSubtaskImport = null;
    if (had) renderSubtaskImportPanel();
    if (el.quickSubtaskImportPanel && !state.pendingSubtaskImport) {
      el.quickSubtaskImportPanel.hidden = true;
      el.quickSubtaskImportPanel.innerHTML = "";
    }
    if (focusInput) el.quickSubtaskInput?.focus();
  }

  function renderSubtaskImportPanel() {
    if (!el.quickSubtaskImportPanel) return;
    const pending = state.pendingSubtaskImport;
    if (!pending) {
      el.quickSubtaskImportPanel.hidden = true;
      el.quickSubtaskImportPanel.innerHTML = "";
      return;
    }
    const plan = pending.plan || {};
    const buttons = [];
    if (plan.primary) {
      buttons.push(`<button type="button" class="tasks-add-btn" data-import-action="${escapeHtml(plan.primary.action)}">${escapeHtml(plan.primary.label)}</button>`);
    }
    if (plan.secondary) {
      buttons.push(`<button type="button" class="tasks-ghost-btn" data-import-action="${escapeHtml(plan.secondary.action)}">${escapeHtml(plan.secondary.label)}</button>`);
    }
    buttons.push(`<button type="button" class="tasks-ghost-btn" data-import-action="cancel">Cancel</button>`);
    el.quickSubtaskImportPanel.hidden = false;
    el.quickSubtaskImportPanel.innerHTML = `
      <p class="tasks-import-summary" id="tasksQuickSubtaskImportSummary"></p>
      <p class="tasks-import-preview" id="tasksQuickSubtaskImportPreview" hidden></p>
      <div class="tasks-import-actions">${buttons.join("")}</div>
    `;
    const summaryEl = el.quickSubtaskImportPanel.querySelector("#tasksQuickSubtaskImportSummary");
    if (summaryEl) summaryEl.textContent = String(plan.summary || "");
    const previewEl = el.quickSubtaskImportPanel.querySelector("#tasksQuickSubtaskImportPreview");
    if (previewEl) {
      const preview = String(plan.preview || "");
      previewEl.textContent = preview;
      previewEl.hidden = !preview;
    }
  }

  function applySubtaskImport(action) {
    const pending = state.pendingSubtaskImport;
    if (!pending) return;
    const plan = pending.plan || {};
    const pick = (id) => (plan.primary?.action === id ? plan.primary : (plan.secondary?.action === id ? plan.secondary : null));
    const option = pick(action);
    if (!option || option.disabled) return;

    const items = Array.isArray(plan.items) ? plan.items : [];
    const blockTitle = String(plan.blockTitle || "");
    const now = Date.now();

    if (action === "keep-block") {
      if (state.quickSubtasks.length >= MAX_SUBTASKS) {
        setStatus(`Up to ${MAX_SUBTASKS} subtasks per task.`, true);
        return;
      }
      if (!blockTitle) { setStatus("Nothing to add.", true); return; }
      if (blockTitle.length > MAX_SUBTASK_TITLE_LENGTH) {
        setStatus(`Subtask is too long (max ${MAX_SUBTASK_TITLE_LENGTH.toLocaleString()} characters).`, true);
        return;
      }
      state.quickSubtasks = normalizeSubtasks([
        ...state.quickSubtasks,
        { id: makeLinkId(), title: blockTitle, done: false, completedAt: null }
      ], makeLinkId);
      state.pendingSubtaskImport = null;
      renderSubtaskImportPanel();
      renderQuickSubtasks();
      el.quickSubtaskInput?.focus();
      setStatus("Subtask added.");
      return;
    }

    if (action === "split-all" || action === "split-partial") {
      const count = action === "split-partial" ? Math.max(0, Number(option.count) || 0) : items.length;
      const selected = items.slice(0, count);
      if (!selected.length) { setStatus("No subtasks to add.", true); return; }
      const remainingSlots = Math.max(0, MAX_SUBTASKS - state.quickSubtasks.length);
      if (selected.length > remainingSlots) {
        setStatus(`Only ${remainingSlots} subtask slot${remainingSlots === 1 ? "" : "s"} left.`, true);
        return;
      }
      const tooLong = selected.find((item) => normalizeSubtaskTitle(item?.title || "").length > MAX_SUBTASK_TITLE_LENGTH);
      if (tooLong) {
        setStatus(`A subtask is too long (max ${MAX_SUBTASK_TITLE_LENGTH.toLocaleString()} characters).`, true);
        return;
      }
      const additions = selected.map((item) => ({
        id: makeLinkId(),
        title: normalizeSubtaskTitle(item.title),
        done: item.done === true,
        completedAt: item.done === true ? now : null
      }));
      if (additions.some((item) => !item.title)) {
        setStatus("Could not add an empty subtask.", true);
        return;
      }
      state.quickSubtasks = normalizeSubtasks([...state.quickSubtasks, ...additions], makeLinkId);
      const leftOut = Math.max(0, items.length - selected.length);
      state.pendingSubtaskImport = null;
      renderSubtaskImportPanel();
      renderQuickSubtasks();
      el.quickSubtaskInput?.focus();
      setStatus(leftOut > 0
        ? `Added ${selected.length} subtasks (${leftOut} left out).`
        : `Added ${selected.length} subtasks.`);
    }
  }

  function hasQuickChecklistData() {
    const hasSubtasks = normalizeSubtasks(state.quickSubtasks, makeLinkId).length > 0;
    const hasInput = String(el.quickSubtaskInput?.value || "").trim().length > 0;
    return hasSubtasks || hasInput || !!state.pendingSubtaskImport;
  }

  function hasQuickProgressData() {
    const unit = String(el.quickProgressUnit?.value || "").trim();
    const totalRaw = String(el.quickProgressTotal?.value || "").trim();
    const done = Number(state.quickProgress?.done || 0);
    return !!unit || !!totalRaw || (Number.isFinite(done) && done > 0);
  }

  function syncQuickSubtaskModeUi() {
    const mode = state.quickSubtaskMode === "progress" ? "progress" : "checklist";
    state.quickSubtaskMode = mode;
    if (el.quickChecklistMode) el.quickChecklistMode.hidden = mode !== "checklist";
    if (el.quickProgressMode) el.quickProgressMode.hidden = mode !== "progress";
    if (el.quickSubtasksHint) {
      el.quickSubtasksHint.textContent = mode === "progress"
        ? "Set a target you can update as you go."
        : "Break a task into small steps.";
    }
    el.quickSubtasksBlock?.querySelectorAll("[data-subtask-mode]").forEach((btn) => {
      const active = btn.dataset.subtaskMode === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  async function setQuickSubtaskMode(nextMode, { confirmIfNeeded = true } = {}) {
    const mode = nextMode === "progress" ? "progress" : "checklist";
    if (mode === state.quickSubtaskMode) {
      syncQuickSubtaskModeUi();
      return true;
    }

    if (confirmIfNeeded) {
      if (mode === "progress" && hasQuickChecklistData()) {
        const ok = await dialog.confirm("Switch to repeated progress? This will clear the checklist subtasks.", "Switch mode", "danger");
        if (!ok) { syncQuickSubtaskModeUi(); return false; }
        state.quickSubtasks = [];
        if (el.quickSubtaskInput) el.quickSubtaskInput.value = "";
        state.pendingSubtaskImport = null;
        renderSubtaskImportPanel();
        renderQuickSubtasks();
      }
      if (mode === "checklist" && hasQuickProgressData()) {
        const ok = await dialog.confirm("Switch to checklist? This will clear the repeated progress target.", "Switch mode", "danger");
        if (!ok) { syncQuickSubtaskModeUi(); return false; }
        state.quickProgress = null;
        if (el.quickProgressUnit) el.quickProgressUnit.value = "";
        if (el.quickProgressTotal) el.quickProgressTotal.value = "";
      }
    } else {
      if (mode === "progress") {
        state.quickSubtasks = [];
        if (el.quickSubtaskInput) el.quickSubtaskInput.value = "";
        state.pendingSubtaskImport = null;
        renderSubtaskImportPanel();
        renderQuickSubtasks();
      } else {
        state.quickProgress = null;
        if (el.quickProgressUnit) el.quickProgressUnit.value = "";
        if (el.quickProgressTotal) el.quickProgressTotal.value = "";
      }
    }

    state.quickSubtaskMode = mode;
    state.pendingSubtaskImport = null;
    renderSubtaskImportPanel();
    syncQuickSubtaskModeUi();
    return true;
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
    if (on) {
      syncFixedMode();
      el.quickSubtasksList?.querySelectorAll("textarea[data-quick-subtask-title]").forEach(resizeSubtaskTitleInput);
    }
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
    if (recurring) clearPendingSubtaskImport();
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
    if (el.quickPrimary) el.quickPrimary.checked = false;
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
    state.quickSubtaskMode = "checklist";
    state.pendingSubtaskImport = null;
    state.quickProgress = null;
    if (el.quickProgressUnit) el.quickProgressUnit.value = "";
    if (el.quickProgressTotal) el.quickProgressTotal.value = "";
    renderSubtaskImportPanel();
    syncQuickSubtaskModeUi();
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
    if (el.quickPrimary) el.quickPrimary.checked = commitment.primary === true;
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
    state.quickSubtaskMode = "checklist";
    state.pendingSubtaskImport = null;
    state.quickProgress = null;
    if (el.quickProgressUnit) el.quickProgressUnit.value = "";
    if (el.quickProgressTotal) el.quickProgressTotal.value = "";
    renderSubtaskImportPanel();
    syncQuickSubtaskModeUi();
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
    if (el.quickPrimary) el.quickPrimary.checked = task.primary === true;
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
    state.pendingSubtaskImport = null;
    renderSubtaskImportPanel();

    const normalizedProgress = normalizeTaskProgress(task.progress);
    state.quickProgress = normalizedProgress ? { ...normalizedProgress } : null;
    state.quickSubtaskMode = normalizedProgress ? "progress" : "checklist";
    if (el.quickProgressUnit) el.quickProgressUnit.value = normalizedProgress?.unit || "";
    if (el.quickProgressTotal) el.quickProgressTotal.value = normalizedProgress ? String(normalizedProgress.total) : "";
    syncQuickSubtaskModeUi();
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
    const primary = el.quickPrimary?.checked === true;
    const effortLevel = normalizeEffortLevel(el.quickEffort?.value || "");
    const estimateMinutes = normalizeEstimateMinutes(el.quickEstimate?.value);
    const notes = normalizeNotes(el.quickNotes?.value || "");
    const links = normalizeLinks(state.quickLinks, makeLinkId);
    const subtaskMode = state.quickSubtaskMode === "progress" ? "progress" : "checklist";
    let subtasks = [];
    let progress = null;
    if (mode === "none") {
      if (subtaskMode === "progress") {
        const unitRaw = String(el.quickProgressUnit?.value || "").trim();
        const totalRaw = String(el.quickProgressTotal?.value || "").trim();
        if (!totalRaw) {
          setStatus("Set a target number for repeated progress.", true);
          el.quickProgressTotal?.focus();
          return;
        }
        const totalNum = Number(totalRaw);
        if (!Number.isFinite(totalNum) || !Object.is(totalNum, Math.trunc(totalNum)) || Math.trunc(totalNum) < 1 || Math.trunc(totalNum) > MAX_PROGRESS_TOTAL) {
          setStatus(`Target must be a whole number from 1 to ${MAX_PROGRESS_TOTAL.toLocaleString()}.`, true);
          el.quickProgressTotal?.focus();
          return;
        }
        const total = Math.trunc(totalNum);
        const existingDone = Math.max(0, Math.floor(Number(state.quickProgress?.done) || 0));
        progress = normalizeTaskProgress({
          unit: unitRaw,
          total,
          done: Math.min(total, existingDone)
        });
        if (!progress) {
          setStatus("Could not save that progress target.", true);
          el.quickProgressTotal?.focus();
          return;
        }
        subtasks = [];
      } else {
        subtasks = normalizeSubtasks(state.quickSubtasks, makeLinkId);
        progress = null;
      }
    } else {
      subtasks = [];
      progress = null;
    }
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
          primary,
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
        const priorProgress = normalizeTaskProgress(editingTask.progress);
        const progressComplete = !!(progress && progress.done === progress.total);
        // A task reopened while holding 100% progress must stay open across
        // unrelated edits; only a transition into completion auto-completes.
        const wasCompleteAtTarget = !!(priorProgress && priorProgress.done === priorProgress.total);
        const becameDone = progressComplete && !wasCompleteAtTarget && !editingTask.done;
        const updated = await addTask({
          ...editingTask,
          title,
          dueDate: String(el.quickDue?.value || ""),
          primary,
          effortLevel,
          estimateMinutes,
          fixedStartDate: fixedSlot.fixedStartDate,
          fixedStartTime: fixedSlot.fixedStartTime,
          fixedEndDate: fixedSlot.fixedEndDate,
          fixedEndTime: fixedSlot.fixedEndTime,
          notes,
          links,
          subtasks,
          progress,
          done: becameDone ? true : !!editingTask.done,
          completedAt: becameDone ? Date.now() : (editingTask.completedAt || null),
          subject,
          subjectId: record?.id || "",
          topicIds,
        });
        replaceTask(updated);
        resetQuickForm();
        render();
        if (becameDone && typeof onTopicActivity === "function") {
          try {
            const event = buildTaskMaintenanceEvent(updated, { now: updated.completedAt || Date.now(), topics: state.topics });
            if (event) await Promise.resolve(onTopicActivity(event));
          } catch (err) {
            console.warn("[Tasks] Topic maintenance hook failed:", err);
          }
        }
        setStatus(becameDone ? "Task completed." : "Task updated.");
        return;
      }

      if (mode === "none") {
        const task = await addTask({
          title,
          dueDate: String(el.quickDue?.value || ""),
          primary,
          effortLevel,
          estimateMinutes,
          fixedStartDate: fixedSlot.fixedStartDate,
          fixedStartTime: fixedSlot.fixedStartTime,
          fixedEndDate: fixedSlot.fixedEndDate,
          fixedEndTime: fixedSlot.fixedEndTime,
          notes,
          links,
          subtasks,
          progress,
          subject,
          subjectId: record?.id || "",
          topicIds,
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
        primary,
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
      : state.filter === "focus"
        ? "Nothing in focus."
        : state.subjectFilter
          ? "Nothing here for this subject."
          : hasTasks
            ? "Nothing open."
            : "No tasks yet.";
    const hint = state.filter === "done"
      ? "Finish a task and it will appear here."
      : state.filter === "focus"
        ? "Pin a task with the thumbtack, or give it a due date for today/overdue."
        : hasTasks
          ? "Completed tasks are under Done."
          : "Add one above, or set a repeat for something you do every week.";
    return `<div class="tasks-empty">
      <i class="fa-solid fa-list-check" aria-hidden="true"></i>
      <p>${escapeHtml(message)}</p>
      <span>${escapeHtml(hint)}</span>
    </div>`;
  }

  function renderTask(task, todayKey, { later = false } = {}) {
    const bucket = taskBucket(task, todayKey);
    const subject = subjectLabelFor(task);
    const due = formatDueLabel(task.dueDate, todayKey);
    const laterUntil = effectiveLaterUntil(task);
    const laterCount = normalizeLaterCount(task.laterCount);
    const laterLabel = later && laterUntil ? formatDueLabel(laterUntil, todayKey) : "";
    const effort = effortLevelLabel(task.effortLevel);
    const estimate = formatEstimateMinutes(task.estimateMinutes);
    const estimateHint = !task.done ? formatEstimateSuggestion(estimateSuggestionForRecord(task)) : "";
    const fixedSlot = formatTaskFixedSlotLabel(task, todayKey);
    const tracked = formatTrackedMinutes(totalTrackedMinutes(task.timeEntries));
    const isSelected = state.selectedTaskId === task.id;
    const linked = window.__neuronetTimerStore?.getState?.().linkedTask;
    const isWorkingNow = linked?.kind === "task" && String(linked.id || "") === String(task.id);
    const topicChips = resolveLinkedTopics(task.topicIds, state.topics)
      .map((topic) => {
        const title = String(topic.title || "").trim() || "Untitled topic";
        return `<span class="task-chip topic" title="${escapeHtml(title)}"><i class="fa-solid fa-tag" aria-hidden="true"></i>${escapeHtml(title)}</span>`;
      })
      .join("");
    const chips = [
      subject ? `<span class="task-chip subject">${escapeHtml(subject)}</span>` : "",
      topicChips,
      isWorkingNow ? `<span class="task-chip focus-now"><i class="fa-solid fa-crosshairs" aria-hidden="true"></i>Working now</span>` : "",
      task.primary === true ? `<span class="task-chip primary"><i class="fa-solid fa-thumbtack" aria-hidden="true"></i>Primary</span>` : "",
      laterLabel ? `<span class="task-chip later"><i class="fa-solid fa-clock" aria-hidden="true"></i>Back ${escapeHtml(laterLabel)}</span>` : "",
      later && laterCount > 0 ? `<span class="task-chip later-count">Deferred ${laterCount}×</span>` : "",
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

    const taskProgress = normalizeTaskProgress(task.progress);
    const subtasks = taskProgress ? [] : normalizeSubtasks(task.subtasks, makeLinkId);
    const subtaskProg = subtaskProgress(subtasks);
    const progressPct = taskProgress ? progressPercent(taskProgress) : 0;
    const progressRadius = 13;
    const progressCircumference = 2 * Math.PI * progressRadius;
    const progressRatio = taskProgress ? taskProgress.done / taskProgress.total : 0;
    const progressOffset = progressCircumference - progressRatio * progressCircumference;
    const progressText = taskProgress ? progressSummaryLabel(taskProgress) : "";
    const progressActionLabel = taskProgress
      ? `Log progress for ${task.title}: ${taskProgress.done} of ${taskProgress.total} ${taskProgress.unit}, ${progressPct}%`
      : "";
    const progressAriaText = taskProgress ? `${progressText}, ${progressPct}%` : "";
    const progressStepLabel = (delta) => taskProgress
      ? `${delta > 0 ? "Increase" : "Decrease"} progress for ${task.title} by 1 ${taskProgress.unit}`
      : "";
    const progressHtml = taskProgress
      ? `<div class="task-progress">
          <button type="button" class="task-progress-open" data-action="log-progress" aria-label="${escapeHtml(progressActionLabel)}" title="Log progress">
            <span class="task-progress-ring" role="progressbar" aria-valuemin="0" aria-valuemax="${taskProgress.total}" aria-valuenow="${taskProgress.done}" aria-valuetext="${escapeHtml(progressAriaText)}">
              <svg class="task-progress-ring-svg" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
                <circle class="task-progress-ring-track" cx="16" cy="16" r="${progressRadius}"></circle>
                <circle class="task-progress-ring-fill" cx="16" cy="16" r="${progressRadius}" style="stroke-dasharray:${progressCircumference.toFixed(2)};stroke-dashoffset:${progressOffset.toFixed(2)}"></circle>
                <text class="task-progress-ring-text" x="16" y="16">${progressPct}</text>
              </svg>
            </span>
            <span class="task-progress-text">${escapeHtml(progressText)}</span>
          </button>
          <span class="task-progress-stepper" role="group" aria-label="Quick progress">
            <button type="button" class="task-progress-step" data-action="progress-step" data-progress-delta="-1" aria-label="${escapeHtml(progressStepLabel(-1))}" title="−1"${taskProgress.done <= 0 ? " disabled" : ""}>−1</button>
            <button type="button" class="task-progress-step" data-action="progress-step" data-progress-delta="1" aria-label="${escapeHtml(progressStepLabel(1))}" title="+1"${taskProgress.done >= taskProgress.total ? " disabled" : ""}>+1</button>
          </span>
          <button type="button" class="tasks-link-btn task-progress-log" data-action="log-progress" aria-label="${escapeHtml(progressActionLabel)}">Log progress</button>
        </div>`
      : "";

    const subtasksHtml = subtasks.length
      ? `<div class="task-subtasks">
          <div class="task-subtasks-progress">${escapeHtml(subtaskProg.label)}</div>
          ${subtasks.map((item) => `
            <label class="task-subtask-item${item.done ? " done" : ""}">
              <input type="checkbox" data-subtask-toggle="${escapeHtml(item.id)}" ${item.done ? "checked" : ""} aria-label="${escapeHtml(item.title)}">
              <span>${escapeHtml(item.title)}</span>
            </label>
          `).join("")}
        </div>`
      : "";

    return `<article class="task-row${task.done ? " done" : ""}${isSelected ? " is-selected" : ""}${isWorkingNow ? " is-working" : ""}" data-task-id="${escapeHtml(task.id)}" tabindex="0">
      <button type="button" class="task-check" data-action="toggle" aria-label="${task.done ? "Mark incomplete" : "Mark complete"}" aria-pressed="${task.done}">
        <i class="fa-solid fa-check" aria-hidden="true"></i>
      </button>
      <div class="task-body">
        <button type="button" class="task-title-btn" data-action="edit" title="Edit task">${escapeHtml(task.title)}</button>
        ${chips ? `<div class="task-meta">${chips}</div>` : ""}
        ${estimateHint ? `<p class="task-estimate-hint"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i><span>${escapeHtml(estimateHint)}</span></p>` : ""}
        ${notes ? `<p class="task-notes">${escapeHtml(notes)}</p>` : ""}
        ${linksHtml}
        ${progressHtml}
        ${subtasksHtml}
        ${isSelected && !task.done && !later ? `
          <div class="task-focus-bar" aria-label="Task actions">
            <button type="button" class="task-focus-btn primary" data-action="start-timer-task"><i class="fa-solid fa-crosshairs" aria-hidden="true"></i>${isWorkingNow ? "Working now" : "Work on now"}</button>
            <button type="button" class="task-focus-btn" data-action="toggle-primary-task" aria-pressed="${task.primary === true ? "true" : "false"}"><i class="fa-solid fa-thumbtack" aria-hidden="true"></i>${task.primary === true ? "Pinned to Focus" : "Pin to Focus"}</button>
            <button type="button" class="task-focus-btn" data-action="edit"><i class="fa-solid fa-pen" aria-hidden="true"></i>Edit</button>
          </div>` : ""}
      </div>
      <div class="task-row-actions">
        ${later ? `
          <button type="button" class="task-icon-btn" data-action="restore-later" title="Restore from Later" aria-label="Restore ${escapeHtml(task.title)} from Later"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button>
          <button type="button" class="task-icon-btn" data-action="later-again" title="Push later again" aria-label="Defer ${escapeHtml(task.title)} again"><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button>
        ` : `
          <button type="button" class="task-icon-btn" data-action="toggle-primary-task" title="${task.primary === true ? "Unpin (secondary)" : "Pin as primary"}" aria-label="${task.primary === true ? "Unpin primary" : "Pin as primary"}" aria-pressed="${task.primary === true ? "true" : "false"}"><i class="fa-solid fa-thumbtack" aria-hidden="true"></i></button>
          <button type="button" class="task-icon-btn" data-action="start-timer-task" title="Work on now" aria-label="Work on now: ${escapeHtml(task.title)}"><i class="fa-solid fa-crosshairs" aria-hidden="true"></i></button>
          <button type="button" class="task-icon-btn" data-action="later-task" title="Move to Later" aria-label="Move ${escapeHtml(task.title)} to Later"><i class="fa-solid fa-clock" aria-hidden="true"></i></button>
        `}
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
    const effort = effortLevelLabel(commitment.effortLevel);
    const estimate = formatEstimateMinutes(commitment.estimateMinutes);
    const estimateHint = !done ? formatEstimateSuggestion(estimateSuggestionForRecord(commitment)) : "";
    const tracked = formatTrackedMinutes(totalTrackedMinutes(commitment.timeEntries));
    const fixedTime = formatFixedTimeRangeLabel(commitment.recurrence?.startTime, commitment.recurrence?.endTime);
    const chips = [
      subject ? `<span class="task-chip subject">${escapeHtml(subject)}</span>` : "",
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
        <button type="button" class="task-icon-btn" data-action="toggle-primary-commitment" title="${commitment.primary === true ? "Unpin (secondary)" : "Pin as primary"}" aria-label="${commitment.primary === true ? "Unpin primary" : "Pin as primary"}" aria-pressed="${commitment.primary === true ? "true" : "false"}"><i class="fa-solid fa-thumbtack" aria-hidden="true"></i></button>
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
    const effort = effortLevelLabel(commitment.effortLevel);
    const estimate = formatEstimateMinutes(commitment.estimateMinutes);
    const fixedTime = formatFixedTimeRangeLabel(commitment.recurrence?.startTime, commitment.recurrence?.endTime);

    const tracked = formatTrackedMinutes(totalTrackedMinutes(commitment.timeEntries));
    const chips = [
      subject ? `<span class="task-chip subject">${escapeHtml(subject)}</span>` : "",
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
        if (state.filter === "open" || state.filter === "focus") return row.status === "due";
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

  function renderLater(todayKey) {
    if (!el.later || !el.laterList) return;
    const subject = state.subjectFilter;
    const laterTasks = state.filter === "done"
      ? []
      : state.tasks
        .filter((task) => task && isTaskLater(task, todayKey))
        .filter((task) => !subject || task.subject === subject)
        .sort(compareOpenTasks);
    el.later.hidden = laterTasks.length === 0;
    if (el.laterCount) el.laterCount.textContent = String(laterTasks.length);
    el.laterList.innerHTML = laterTasks.map((task) => renderTask(task, todayKey, { later: true })).join("");
  }

  function render() {
    if (!el.list) return;
    const todayKey = toDateKey();
    const groups = mergedGroups(todayKey);
    const openCount = countOpenTasks(state.tasks);
    const overdueCount = countOverdueTasks(state.tasks, todayKey);
    const laterCount = countLaterTasks(state.tasks, todayKey);
    const dueRepeats = countDueCommitments(state.commitments, todayKey);

    if (el.meta) {
      const parts = [];
      if (openCount) parts.push(`${openCount} open`);
      if (dueRepeats) parts.push(`${dueRepeats} repeat${dueRepeats === 1 ? "" : "s"} today`);
      if (overdueCount) parts.push(`${overdueCount} overdue`);
      if (laterCount) parts.push(`${laterCount} in Later`);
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

    renderLater(todayKey);
    renderRecurring(todayKey);
  }

  // ---- Task actions --------------------------------------------------------
  async function deferTaskRow(task) {
    const todayKey = toDateKey();
    const deferred = buildDeferredTask(task, todayKey);
    const count = normalizeLaterCount(deferred.laterCount);
    const days = laterBackoffDays(count);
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

  async function restoreLaterRow(task) {
    try {
      const updated = await addTask(restoreTaskFromLater(task));
      replaceTask(updated);
      render();
      setStatus("Restored from Later.");
    } catch {
      setStatus("Could not restore the task.", true);
    }
  }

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
    if (action === "toggle-primary-commitment") {
      return addCommitment({ ...commitment, primary: commitment.primary !== true }).then((updated) => {
        state.commitments = state.commitments.map((item) => item.id === updated.id ? updated : item);
        render();
      }).catch(() => setStatus("Could not update priority.", true));
    }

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

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === "function") return window.CSS.escape(String(value));
    return String(value).replace(/[^a-zA-Z0-9_\-]/g, (ch) => `\\${ch}`);
  }

  function closeProgressDialog({ restoreFocus = true } = {}) {
    if (!el.progressDialog) return;
    const wasOpen = el.progressDialog.style.display !== "none";
    el.progressDialog.style.display = "none";
    el.progressDialog.setAttribute("aria-hidden", "true");
    const taskId = state.progressDialogTaskId;
    state.progressDialogTaskId = null;
    if (restoreFocus && wasOpen && taskId) {
      const row = el.list?.querySelector(`[data-task-id="${cssEscape(taskId)}"] [data-action="log-progress"]`);
      row?.focus?.();
    }
  }

  function syncProgressDialogUi(task) {
    const progress = normalizeTaskProgress(task?.progress);
    if (!progress || !el.progressDialog) return;
    const pct = progressPercent(progress);
    const unit = progress.unit;
    const mode = state.progressDialogMode === "set" ? "set" : "add";
    state.progressDialogMode = mode;
    if (el.progressDialogTitle) el.progressDialogTitle.textContent = "Log progress";
    if (el.progressDialogSummary) {
      el.progressDialogSummary.textContent = `${task.title} — ${progress.done} / ${progress.total} ${unit} · ${pct}%.`;
    }
    if (el.progressDialogInputLabel) {
      el.progressDialogInputLabel.textContent = mode === "set"
        ? `Total ${unit} completed`
        : `How many more ${unit}?`;
    }
    if (el.progressDialogInput) {
      el.progressDialogInput.min = mode === "set" ? "0" : "1";
      el.progressDialogInput.max = String(progress.total);
      el.progressDialogInput.step = "1";
      el.progressDialogInput.value = "";
      el.progressDialogInput.placeholder = mode === "set" ? String(progress.done) : "1";
    }
    el.progressDialog.querySelectorAll("[data-progress-mode]").forEach((btn) => {
      const active = btn.dataset.progressMode === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function openProgressDialog(task) {
    const current = state.tasks.find((item) => item.id === task?.id) || task;
    const progress = normalizeTaskProgress(current?.progress);
    if (!progress || !el.progressDialog) return;
    state.progressDialogTaskId = current.id;
    state.progressDialogMode = "add";
    syncProgressDialogUi(current);
    el.progressDialog.style.display = "flex";
    el.progressDialog.setAttribute("aria-hidden", "false");
    setTimeout(() => {
      el.progressDialogInput?.focus();
      el.progressDialogInput?.select?.();
    }, 0);
  }

  async function saveProgressUpdate(task, result, { announce = true, focusRestore = "progress", focusStepDelta = 0 } = {}) {
    if (!task || !result || result.invalid || !result.progress) return false;
    const nextProgress = result.progress;
    const nextDone = nextProgress.done;
    const becameDone = nextDone === nextProgress.total && !task.done;
    const patch = {
      ...task,
      progress: nextProgress,
      done: (nextDone === nextProgress.total) ? true : !!task.done,
      completedAt: (nextDone === nextProgress.total) ? (task.completedAt || Date.now()) : (task.completedAt || null)
    };
    try {
      const updated = await addTask(patch);
      replaceTask(updated);
      render();
      if (focusRestore) {
        const focusTarget = focusRestore === "step"
          ? (el.list?.querySelector(`[data-task-id="${cssEscape(updated.id)}"] [data-progress-delta="${focusStepDelta}"]:not([disabled])`)
            || el.list?.querySelector(`[data-task-id="${cssEscape(updated.id)}"] .task-progress-step:not([disabled])`)
            || el.list?.querySelector(`[data-task-id="${cssEscape(updated.id)}"] [data-action="log-progress"]`))
          : (el.list?.querySelector(`[data-task-id="${cssEscape(updated.id)}"] [data-action="log-progress"]`)
            || el.list?.querySelector(`[data-task-id="${cssEscape(updated.id)}"] [data-action="edit"]`));
        focusTarget?.focus?.();
      }
      if (becameDone && typeof onTopicActivity === "function") {
        try {
          const event = buildTaskMaintenanceEvent(updated, { now: updated.completedAt || Date.now(), topics: state.topics });
          if (event) await Promise.resolve(onTopicActivity(event));
        } catch (err) {
          console.warn("[Tasks] Topic maintenance hook failed:", err);
        }
      }
      if (announce) setStatus(becameDone ? "Task completed." : "Progress updated.");
      return true;
    } catch {
      setStatus("Could not update progress.", true);
      return false;
    }
  }

  async function stepTaskProgress(task, delta) {
    const step = delta > 0 ? 1 : -1;
    // Read the latest stored record so rapid clicks accumulate correctly.
    const current = state.tasks.find((item) => item.id === task.id) || task;
    const currentProgress = normalizeTaskProgress(current.progress);
    if (!currentProgress) return;
    const result = applyProgressUpdate(currentProgress, { mode: "set", amount: currentProgress.done + step });
    if (!result.changed) return;
    await saveProgressUpdate(current, result, { focusRestore: "step", focusStepDelta: step });
  }

  async function applyProgressDialog() {
    const taskId = state.progressDialogTaskId;
    const task = state.tasks.find((item) => item.id === taskId);
    const progress = normalizeTaskProgress(task?.progress);
    if (!task || !progress) { closeProgressDialog(); return; }

    const raw = String(el.progressDialogInput?.value ?? "").trim();
    if (!raw) {
      setStatus(state.progressDialogMode === "set" ? "Enter a number." : "Enter a positive number.", true);
      el.progressDialogInput?.focus();
      return;
    }
    const mode = state.progressDialogMode === "set" ? "set" : "add";
    const result = applyProgressUpdate(progress, { mode, amount: Number(raw) });
    if (result.invalid) {
      setStatus(result.reason || "Enter a whole number.", true);
      el.progressDialogInput?.focus();
      return;
    }

    closeProgressDialog({ restoreFocus: false });
    await saveProgressUpdate(task, result, { focusRestore: "progress" });
  }

  // ---- Events --------------------------------------------------------------
  el.quickAdd?.addEventListener("submit", addFromQuickForm);
  el.quickSubject?.addEventListener("change", () => {
    syncQuickTopicPicker({ preserveSelection: true });
  });
  el.quickCancelEdit?.addEventListener("click", () => { resetQuickForm(); render(); });
  el.quickCancelEditBtn?.addEventListener("click", () => { resetQuickForm(); render(); });
  el.quickAdd?.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (state.pendingSubtaskImport) {
      event.preventDefault();
      clearPendingSubtaskImport({ focusInput: true });
      return;
    }
    if (!state.editingCommitmentId && !state.editingTaskId) return;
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
    const title = normalizeSubtaskTitle(el.quickSubtaskInput?.value || "");
    if (!title) { el.quickSubtaskInput?.focus(); return; }
    if (title.length > MAX_SUBTASK_TITLE_LENGTH) {
      setStatus(`Subtask is too long (max ${MAX_SUBTASK_TITLE_LENGTH.toLocaleString()} characters).`, true);
      return;
    }
    if (state.quickSubtasks.length >= MAX_SUBTASKS) { setStatus(`Up to ${MAX_SUBTASKS} subtasks per task.`, true); return; }
    state.quickSubtasks = normalizeSubtasks([...state.quickSubtasks, { id: makeLinkId(), title, done: false, completedAt: null }], makeLinkId);
    if (el.quickSubtaskInput) el.quickSubtaskInput.value = "";
    clearPendingSubtaskImport();
    renderQuickSubtasks();
  });

  el.quickSubtaskInput?.addEventListener("paste", (event) => {
    const text = event.clipboardData?.getData("text/plain") ?? "";
    const parsed = parseSubtaskImportText(text);
    if (parsed.kind === "single") return;
    event.preventDefault();
    const plan = planSubtaskImport(parsed, state.quickSubtasks.length);
    state.pendingSubtaskImport = { parsed, plan, rawText: text };
    renderSubtaskImportPanel();
  });

  el.quickSubtaskInput?.addEventListener("input", () => {
    if (state.pendingSubtaskImport) clearPendingSubtaskImport();
  });

  el.quickSubtaskImportPanel?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-import-action]");
    if (!btn) return;
    const action = String(btn.dataset.importAction || "");
    if (action === "cancel") {
      clearPendingSubtaskImport({ focusInput: true });
      return;
    }
    applySubtaskImport(action);
  });

  el.quickSubtasksBlock?.querySelectorAll("[data-subtask-mode]").forEach((btn) => {
    btn.addEventListener("click", () => { void setQuickSubtaskMode(btn.dataset.subtaskMode); });
  });

  el.quickSubtaskInput?.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.pendingSubtaskImport) {
      event.preventDefault();
      event.stopPropagation();
      clearPendingSubtaskImport({ focusInput: true });
      return;
    }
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
    if (input.tagName === "TEXTAREA") resizeSubtaskTitleInput(input);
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

  const WORK_ON_NOW_HINT_KEY = "neuronet:tasks-work-on-now-hint:v1";
  function maybeShowWorkOnNowHint() {
    try { if (localStorage.getItem(WORK_ON_NOW_HINT_KEY) === "1") return; } catch { return; }
    try { localStorage.setItem(WORK_ON_NOW_HINT_KEY, "1"); } catch {}
    pushSystemMessage({
      text: "Work on now opens the Timer and links this task, so your focused time is tracked.",
      dedupeKey: "tasks-work-on-now-hint",
      tone: "info",
      sticky: true
    });
  }
  el.list.addEventListener("pointerover", (event) => {
    const btn = event.target.closest('[data-action="start-timer-task"]');
    if (!btn) return;
    maybeShowWorkOnNowHint();
  });
  el.list.addEventListener("focusin", (event) => {
    const btn = event.target.closest('[data-action="start-timer-task"]');
    if (!btn) return;
    maybeShowWorkOnNowHint();
  });

  el.list.addEventListener("click", (event) => {
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) {
      const row = event.target.closest("[data-task-id]");
      if (!row || event.target.closest("input,textarea,select,a,label")) return;
      const taskId = row.dataset.taskId || "";
      if (!taskId) return;
      state.selectedTaskId = state.selectedTaskId === taskId ? "" : taskId;
      render();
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
    else if (action === "toggle-primary-task") {
      addTask({ ...task, primary: task.primary !== true }).then((updated) => {
        replaceTask(updated);
        render();
      }).catch(() => setStatus("Could not update priority.", true));
    }
    else if (action === "start-timer-task") {
      const subtasks = normalizeTaskProgress(task.progress) ? [] : normalizeSubtasks(task.subtasks, makeLinkId);
      state.selectedTaskId = task.id;
      startTimerFor("task", task, nextIncompleteSubtask(subtasks));
      render();
    }
    else if (action === "log-progress") openProgressDialog(task);
    else if (action === "progress-step") { void stepTaskProgress(task, Number(actionEl.dataset.progressDelta) || 0); }
    else if (action === "later-task" || action === "later-again") { void deferTaskRow(task); }
    else if (action === "restore-later") { void restoreLaterRow(task); }
    else if (action === "edit") {
      beginEditTask(task);
    } else if (action === "delete") {
      deleteTaskRow(task);
    }
  });

  el.laterList?.addEventListener("click", (event) => {
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) return;
    const row = actionEl.closest("[data-task-id]");
    if (!row) return;
    const task = state.tasks.find((item) => item.id === row.dataset.taskId);
    if (!task) return;
    const action = actionEl.dataset.action;
    if (action === "restore-later") void restoreLaterRow(task);
    else if (action === "later-again") void deferTaskRow(task);
    else if (action === "delete") deleteTaskRow(task);
    else if (action === "edit") beginEditTask(task);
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

  el.progressDialog?.addEventListener("click", (event) => {
    if (event.target === el.progressDialog) { closeProgressDialog(); return; }
    const modeBtn = event.target.closest("[data-progress-mode]");
    if (modeBtn) {
      state.progressDialogMode = modeBtn.dataset.progressMode === "set" ? "set" : "add";
      const task = state.tasks.find((item) => item.id === state.progressDialogTaskId);
      if (task) syncProgressDialogUi(task);
      el.progressDialogInput?.focus();
      return;
    }
  });
  el.progressDialogCancel?.addEventListener("click", () => closeProgressDialog());
  el.progressDialogConfirm?.addEventListener("click", () => { void applyProgressDialog(); });
  el.progressDialogInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void applyProgressDialog();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeProgressDialog();
    }
  });
  el.progressDialog?.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeProgressDialog();
    }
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
    maybeNotifyReturnedLaterTasks(state.tasks, toDateKey());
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
    maybeNotifyReturnedLaterTasks(state.tasks, toDateKey());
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
