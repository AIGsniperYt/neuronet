import {
  ERROR_LOG_CATEGORIES,
  normalizeErrorLogCategory,
  validateErrorLogEntry,
  normalizeErrorLogEntry,
  sortErrorLogEntries,
  isManualErrorLogEntry,
  errorLogNeedsManualNoteWarning,
  errorLogSourceLabel,
  resolveErrorLogSubjectLabel,
  resolveErrorLogTopicLabels,
  errorLogEntryMatchesFilters,
  occurredAtDateKey,
  normalizeOccurredAt,
  MAX_ERROR_LOG_TOPIC_IDS,
  getErrorLogExamAttemptSource,
  getErrorLogMemoryCardSource,
  isErrorLogSourceAvailable
} from "./errorLogModel.js";
import { normalizeTopicIds } from "./topicsModel.js";

function toLocalDateInputValue(ts = Date.now()) {
  const d = new Date(Number(ts) || Date.now());
  if (Number.isNaN(d.getTime())) return toLocalDateInputValue(Date.now());
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatDateLabel(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return "Unknown date";
  try {
    return new Date(n).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return "Unknown date";
  }
}

function categoryLabel(code) {
  const found = ERROR_LOG_CATEGORIES.find((c) => c.code === code);
  return found ? `${found.code} · ${found.label}` : "Uncategorised";
}

function makeId(prefix = "err") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function initErrorLogTool(deps, context = {}) {
  const {
    addErrorLogEntry,
    getAllErrorLogEntries,
    deleteErrorLogEntry,
    getSubjects,
    getAllTopics,
    getAllExamQuestions,
    getAllExamAttempts,
    getAllCards,
    openTool,
    dialog,
    escapeHtml
  } = deps;

  const $ = (id) => document.getElementById(id);
  const esc = (value) => (typeof escapeHtml === "function"
    ? escapeHtml(value)
    : String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"));

  const el = {
    meta: $("errorLogMeta"),
    newBtn: $("errorLogNewBtn"),
    form: $("errorLogForm"),
    editorTitle: $("errorLogEditorTitle"),
    date: $("errorLogDate"),
    category: $("errorLogCategory"),
    explanation: $("errorLogExplanation"),
    notes: $("errorLogNotes"),
    sourceValue: $("errorLogSourceValue"),
    manualWarning: $("errorLogManualWarning"),
    subject: $("errorLogSubject"),
    topicList: $("errorLogTopicList"),
    topicEmpty: $("errorLogTopicEmpty"),
    saveBtn: $("errorLogSaveBtn"),
    cancelEditBtn: $("errorLogCancelEditBtn"),
    editHint: $("errorLogEditHint"),
    status: $("errorLogStatus"),
    filterSubject: $("errorLogFilterSubject"),
    filterTopic: $("errorLogFilterTopic"),
    filterCategory: $("errorLogFilterCategory"),
    filterSource: $("errorLogFilterSource"),
    filterUncategorised: $("errorLogFilterUncategorised"),
    filterUnassigned: $("errorLogFilterUnassigned"),
    clearFiltersBtn: $("errorLogClearFiltersBtn"),
    list: $("errorLogList")
  };
  if (!el.form || !el.list) return;

  const state = {
    entries: [],
    subjects: [],
    topics: [],
    examQuestions: [],
    examAttempts: [],
    memoryCards: [],
    editingId: "",
    editingSource: null, // preserved when editing
    selectedId: "",
    filters: { subjectId: "", topicId: "", category: "", source: "all", uncategorisedOnly: false, unassignedOnly: false }
  };

  let statusTimer = null;
  let saving = false;
  function setStatus(message, kind = "") {
    if (!el.status) return;
    el.status.textContent = message || "";
    el.status.className = `el-status${kind ? ` ${kind}` : ""}`;
    if (statusTimer) clearTimeout(statusTimer);
    if (message) statusTimer = setTimeout(() => { if (el.status) { el.status.textContent = ""; el.status.className = "el-status"; } }, 3200);
  }

  function selectedTopicIds() {
    if (!el.topicList) return [];
    return normalizeTopicIds(
      Array.from(el.topicList.querySelectorAll('input[type="checkbox"][data-topic-id]:checked')).map((i) => i.dataset.topicId),
      { max: MAX_ERROR_LOG_TOPIC_IDS }
    );
  }

  function renderCategoryOptions() {
    if (!el.category) return;
    const current = el.category.value || "";
    el.category.innerHTML = ['<option value="">Select category...</option>']
      .concat(ERROR_LOG_CATEGORIES.map((c) => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.label)}</option>`))
      .join("");
    el.category.value = current;
  }

  function renderFilterCategoryOptions() {
    if (!el.filterCategory) return;
    const current = state.filters.category || "";
    el.filterCategory.innerHTML = ['<option value="">All categories</option>']
      .concat(ERROR_LOG_CATEGORIES.map((c) => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.label)}</option>`))
      .join("");
    el.filterCategory.value = current;
  }

  function editingEntry() {
    if (!state.editingId) return null;
    return state.entries.find((entry) => String(entry.id) === String(state.editingId)) || null;
  }

  function renderSubjectOptions() {
    if (!el.subject) return;
    const editing = editingEntry();
    const liveIds = new Set(state.subjects.map((subject) => String(subject?.id || "")));
    let current = el.subject.value || "";
    let unavailableName = "";
    const editingSubjectId = String(editing?.subjectId || "");
    if (!current && editingSubjectId && !liveIds.has(editingSubjectId)) {
      current = editingSubjectId;
      unavailableName = String(editing?.subjectName || "").trim();
    }
    const options = ['<option value="">No subject</option>'];
    for (const subject of state.subjects) {
      const id = String(subject?.id || "");
      const name = String(subject?.name || subject?.key || "Subject");
      options.push(`<option value="${esc(id)}">${esc(name)}</option>`);
    }
    if (current && !liveIds.has(current)) {
      options.push(`<option value="${esc(current)}">${esc(unavailableName ? `${unavailableName} (unavailable)` : "Saved subject (unavailable)")}</option>`);
    }
    el.subject.innerHTML = options.join("");
    el.subject.value = Array.from(el.subject.options).some((o) => o.value === current) ? current : "";

    if (el.filterSubject) {
      const f = state.filters.subjectId || "";
      const fOpts = ['<option value="">All subjects</option>', '<option value="__none__">No subject</option>'];
      for (const subject of state.subjects) {
        const id = String(subject?.id || "");
        const name = String(subject?.name || subject?.key || "Subject");
        fOpts.push(`<option value="${esc(id)}">${esc(name)}</option>`);
      }
      el.filterSubject.innerHTML = fOpts.join("");
      el.filterSubject.value = Array.from(el.filterSubject.options).some((o) => o.value === f) ? f : "";
      state.filters.subjectId = el.filterSubject.value;
    }
  }

  const LAST_SUBJECT_KEY = "neuronet.errorlog.lastSubjectId";

  function loadLastSubjectId() {
    try { return String(localStorage.getItem(LAST_SUBJECT_KEY) || "").trim(); } catch { return ""; }
  }
  function saveLastSubjectId(value) {
    try {
      const v = String(value || "").trim();
      if (v) localStorage.setItem(LAST_SUBJECT_KEY, v);
      else localStorage.removeItem(LAST_SUBJECT_KEY);
    } catch { /* ignore */ }
  }

  function editingTopicLabel(id) {
    const editing = editingEntry();
    if (!editing) return "";
    const ids = normalizeTopicIds(editing.topicIds, { max: MAX_ERROR_LOG_TOPIC_IDS });
    const index = ids.indexOf(String(id));
    if (index === -1 || !Array.isArray(editing.topicLabels)) return "";
    return String(editing.topicLabels[index] || "").trim();
  }

  function topicSubjectLabel(topic) {
    const sid = String(topic?.subjectId || "").trim();
    if (sid) {
      const subject = (state.subjects || []).find((s) => String(s?.id || "") === sid);
      if (subject) return String(subject.name || subject.key || "").trim();
    }
    return String(topic?.subject || topic?.subjectName || "").trim();
  }

  function topicMatchesSubject(topic, subjectId) {
    const sid = String(subjectId || "").trim();
    if (!sid) return true;
    const topicSubjectId = String(topic?.subjectId || "").trim();
    if (topicSubjectId) return topicSubjectId === sid;
    // Fallback: name match for legacy topics without subjectId.
    const subject = (state.subjects || []).find((s) => String(s?.id || "") === sid);
    const subjectName = String(subject?.name || subject?.key || "").trim().toLowerCase();
    const topicSubjectName = String(topic?.subject || "").trim().toLowerCase();
    return !!subjectName && !!topicSubjectName && subjectName === topicSubjectName;
  }

  function renderTopicChecklist(selectedIds = []) {
    if (!el.topicList) return;
    const selected = new Set(normalizeTopicIds(selectedIds, { max: MAX_ERROR_LOG_TOPIC_IDS }));
    const allTopics = Array.isArray(state.topics) ? state.topics : [];
    const subjectId = String(el.subject?.value || "").trim();
    const liveIds = new Set(allTopics.map((topic) => String(topic?.id || "")));
    const missingSelected = [...selected].filter((id) => !liveIds.has(String(id)));
    const visibleTopics = subjectId
      ? allTopics.filter((topic) => selected.has(String(topic?.id || "")) || topicMatchesSubject(topic, subjectId))
      : allTopics;

    if (!allTopics.length && !missingSelected.length) {
      el.topicList.innerHTML = "";
      if (el.topicEmpty) { el.topicEmpty.hidden = false; el.topicEmpty.textContent = "No topics yet. You can save without topics."; }
    } else if (!visibleTopics.length && !missingSelected.length) {
      el.topicList.innerHTML = "";
      if (el.topicEmpty) { el.topicEmpty.hidden = false; el.topicEmpty.textContent = "No topics for this subject yet. You can save without topics, or choose a different subject."; }
    } else {
      if (el.topicEmpty) el.topicEmpty.hidden = true;
      const liveHtml = visibleTopics.map((topic) => {
        const id = String(topic?.id || "");
        const title = String(topic?.title || "Untitled topic");
        const topicSubject = topicSubjectLabel(topic);
        const subjectTag = (!subjectId && topicSubject)
          ? ` <span class="el-hint">(${esc(topicSubject)})</span>`
          : "";
        return `<label class="el-topic-pick"><input type="checkbox" data-topic-id="${esc(id)}"${selected.has(id) ? " checked" : ""}><span>${esc(title)}${subjectTag}</span></label>`;
      });
      const missingHtml = missingSelected.map((id) => {
        const label = editingTopicLabel(id);
        return `<label class="el-topic-pick el-topic-pick-missing" title="Topic no longer in Topics"><input type="checkbox" data-topic-id="${esc(id)}" checked><span>${esc(label ? `${label} (unavailable)` : "Unavailable topic")}</span></label>`;
      });
      el.topicList.innerHTML = liveHtml.concat(missingHtml).join("");
    }

    if (el.filterTopic) {
      const f = state.filters.topicId || "";
      const opts = ['<option value="">All topics</option>', '<option value="__none__">No topic</option>'];
      for (const topic of allTopics) {
        const id = String(topic?.id || "");
        const title = String(topic?.title || "Untitled topic");
        opts.push(`<option value="${esc(id)}">${esc(title)}</option>`);
      }
      el.filterTopic.innerHTML = opts.join("");
      el.filterTopic.value = Array.from(el.filterTopic.options).some((o) => o.value === f) ? f : "";
      state.filters.topicId = el.filterTopic.value;
    }
  }

  function currentFormSource() {
    // Slice A creates manual entries (source null). When editing, preserve existing source.
    if (state.editingId) {
      const existing = state.entries.find((e) => String(e.id) === String(state.editingId));
      return existing?.source ?? state.editingSource ?? null;
    }
    return null;
  }

  function updateSourceAndWarning() {
    const source = currentFormSource();
    const manual = !source;
    if (el.sourceValue) el.sourceValue.textContent = errorLogSourceLabel({ source });
    const showWarning = manual
      && !String(el.explanation?.value || "").trim()
      && !String(el.notes?.value || "").trim();
    if (el.manualWarning) el.manualWarning.hidden = !showWarning;
  }

  function resetForm() {
    state.editingId = "";
    state.editingSource = null;
    state.selectedId = "";
    if (el.editorTitle) el.editorTitle.textContent = "New entry";
    if (el.date) el.date.value = toLocalDateInputValue(Date.now());
    if (el.category) el.category.value = "";
    if (el.explanation) el.explanation.value = "";
    if (el.notes) el.notes.value = "";
    if (el.subject) {
      const last = loadLastSubjectId();
      const hasLast = last && Array.from(el.subject.options || []).some((o) => o.value === last);
      el.subject.value = hasLast ? last : "";
    }
    if (el.saveBtn) el.saveBtn.textContent = "Save entry";
    if (el.cancelEditBtn) el.cancelEditBtn.hidden = true;
    if (el.editHint) el.editHint.textContent = "";
    renderTopicChecklist([]);
    updateSourceAndWarning();
    setStatus("");
  }

  function loadEntryIntoForm(entry) {
    if (!entry) return;
    state.editingId = String(entry.id || "");
    state.editingSource = entry.source ?? null;
    state.selectedId = state.editingId;
    if (el.editorTitle) el.editorTitle.textContent = "Edit entry";
    if (el.date) el.date.value = occurredAtDateKey(entry.occurredAt) || toLocalDateInputValue(entry.occurredAt || Date.now());
    if (el.category) el.category.value = normalizeErrorLogCategory(entry.category) || "";
    if (el.explanation) el.explanation.value = String(entry.explanation || "");
    if (el.notes) el.notes.value = String(entry.notes || "");
    if (el.subject) el.subject.value = String(entry.subjectId || "");
    if (el.saveBtn) el.saveBtn.textContent = "Save changes";
    if (el.cancelEditBtn) el.cancelEditBtn.hidden = false;
    if (el.editHint) el.editHint.textContent = "Editing existing entry.";
    renderTopicChecklist(entry.topicIds || []);
    updateSourceAndWarning();
    setStatus("");
  }

  function entryTitle(entry) {
    const explanation = String(entry?.explanation || "").trim();
    if (explanation) return explanation;
    const notes = String(entry?.notes || "").trim();
    if (notes) return notes;
    const code = normalizeErrorLogCategory(entry?.category);
    const found = ERROR_LOG_CATEGORIES.find((c) => c.code === code);
    return found ? `${found.label} (no details yet)` : "Mistake (no details yet)";
  }

  function renderList() {
    if (!el.list) return;
    const filtered = sortErrorLogEntries(state.entries).filter((entry) => errorLogEntryMatchesFilters(entry, state.filters, { subjects: state.subjects, topics: state.topics }));
    if (!filtered.length) {
      const hasAny = state.entries.length > 0;
      el.list.innerHTML = `<div class="el-empty"><p style="margin:0 0 6px;font-weight:600;color:var(--text-main);">${hasAny ? "No entries match these filters." : "No mistakes logged yet."}</p><p style="margin:0;">${hasAny ? "Try clearing a filter." : "When something goes wrong, add a quick entry here. Category alone is enough."}</p></div>`;
      return;
    }
    const questionsById = new Map((state.examQuestions || []).map((q) => [String(q.id), q]));
    const attemptsById = new Map((state.examAttempts || []).map((a) => [String(a.id), a]));
    const cardsById = new Map((state.memoryCards || []).map((c) => [String(c.id), c]));
    el.list.innerHTML = filtered.map((entry) => {
      const subjectLabel = resolveErrorLogSubjectLabel(entry, state.subjects);
      const topicLabels = resolveErrorLogTopicLabels(entry, state.topics);
      const cat = normalizeErrorLogCategory(entry.category);
      const catDef = ERROR_LOG_CATEGORIES.find((c) => c.code === cat);
      const catText = catDef ? `${catDef.label}` : "Uncategorised";
      const selected = String(entry.id) === String(state.selectedId);
      const explanation = String(entry?.explanation || "").trim();
      const notes = String(entry?.notes || "").trim();
      const title = explanation || notes || (catDef ? `${catDef.label}` : "Mistake");
      const isPlaceholder = !explanation && !notes;
      const examSource = getErrorLogExamAttemptSource(entry);
      const memorySource = getErrorLogMemoryCardSource(entry);
      const sourceAvailable = isErrorLogSourceAvailable(entry, { questionsById, attemptsById, cardsById });
      let sourceText = errorLogSourceLabel(entry);
      if (examSource && !sourceAvailable) sourceText = `${examSource.label || "Exam Questions"} (unavailable)`;
      if (memorySource && !sourceAvailable) sourceText = `${memorySource.label || "Memory card"} (unavailable)`;
      if (!sourceAvailable && !examSource && !memorySource && String(entry?.source?.type || "") === "memoryCard") {
        sourceText = `${errorLogSourceLabel(entry)} (unavailable)`;
      }
      const context = [];
      if (subjectLabel) context.push(`<span class="el-chip">${esc(subjectLabel)}</span>`);
      for (const label of topicLabels) context.push(`<span class="el-chip">${esc(label)}</span>`);
      const canOpenSource = !!((examSource || memorySource) && sourceAvailable && typeof openTool === "function");
      return `<article class="el-row${selected ? " selected" : ""}" data-entry-id="${esc(entry.id)}" tabindex="0" role="button" aria-label="Open error log entry">
        <div class="el-row-head">
          <div class="el-row-main">
            <div class="el-row-meta">
              <span class="el-row-date">${esc(formatDateLabel(entry.occurredAt))}</span>
              <span class="el-row-cat"><span class="el-row-cat-code">${esc(cat || "?")}</span><span>${esc(catText)}</span></span>
              <span class="el-row-source">${esc(sourceText)}</span>
            </div>
            <p class="el-row-title${isPlaceholder ? " is-placeholder" : ""}">${esc(title)}${isPlaceholder ? '<span class="el-context-label"> · no details yet</span>' : ""}</p>
            ${context.length ? `<div class="el-row-context"><span class="el-context-label">Context</span>${context.join("")}</div>` : ""}
          </div>
          <div class="el-row-actions">
            ${canOpenSource ? `<button type="button" class="el-row-action" data-action="open-source" data-entry-id="${esc(entry.id)}">Open source</button>` : ""}
            <button type="button" class="el-row-delete" data-action="delete-entry" data-entry-id="${esc(entry.id)}" aria-label="Delete entry">Delete</button>
          </div>
        </div>
      </article>`;
    }).join("");
  }

  function renderMeta() {
    if (!el.meta) return;
    const count = state.entries.length;
    el.meta.textContent = `${count} entr${count === 1 ? "y" : "ies"}`;
  }

  function render() {
    renderMeta();
    renderSubjectOptions();
    renderFilterCategoryOptions();
    renderTopicChecklist(selectedTopicIds());
    renderList();
    updateSourceAndWarning();
  }

  async function reload() {
    const [entries, subjects, topics, examQuestions, examAttempts, memoryCards] = await Promise.all([
      getAllErrorLogEntries(),
      getSubjects ? getSubjects() : [],
      getAllTopics ? getAllTopics() : [],
      typeof getAllExamQuestions === "function" ? getAllExamQuestions() : [],
      typeof getAllExamAttempts === "function" ? getAllExamAttempts() : [],
      typeof getAllCards === "function" ? getAllCards() : []
    ]);
    state.entries = sortErrorLogEntries(entries || []);
    state.subjects = Array.isArray(subjects) ? subjects : [];
    state.topics = Array.isArray(topics) ? topics : [];
    state.examQuestions = Array.isArray(examQuestions) ? examQuestions : [];
    state.examAttempts = Array.isArray(examAttempts) ? examAttempts : [];
    state.memoryCards = Array.isArray(memoryCards) ? memoryCards : [];
  }

  async function saveFromForm() {
    if (saving) return;
    saving = true;
    if (el.saveBtn) el.saveBtn.disabled = true;
    try {
      const existing = state.editingId ? state.entries.find((e) => String(e.id) === String(state.editingId)) : null;
      const now = Date.now();
      const subjectId = String(el.subject?.value || "").trim();
      const subject = state.subjects.find((s) => String(s?.id || "") === subjectId) || null;
      const topicIds = selectedTopicIds();
      const existingTopicLabels = new Map();
      if (existing) {
        const existingIds = normalizeTopicIds(existing.topicIds, { max: MAX_ERROR_LOG_TOPIC_IDS });
        const labels = Array.isArray(existing.topicLabels) ? existing.topicLabels : [];
        existingIds.forEach((id, index) => {
          const label = String(labels[index] || "").trim();
          if (label) existingTopicLabels.set(String(id), label);
        });
      }
      const topicLabels = topicIds.map((id) => {
        const topic = state.topics.find((item) => String(item?.id || "") === String(id));
        if (topic) return String(topic.title || "").trim();
        return existingTopicLabels.get(String(id)) || "";
      });

      const payload = {
        ...(existing || {}),
        id: existing?.id || makeId("err"),
        type: "errorLogEntry",
        occurredAt: normalizeOccurredAt(el.date?.value || "", { now, fallback: now }),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        category: el.category?.value || "",
        explanation: el.explanation?.value || "",
        notes: el.notes?.value || "",
        subjectId,
        subjectName: subject
          ? String(subject.name || subject.key || "").trim()
          : (subjectId ? String(existing?.subjectName || "").trim() : ""),
        topicIds,
        topicLabels,
        source: existing?.source ?? null
      };

      const validated = validateErrorLogEntry(payload, { now });
      if (!validated.ok) {
        setStatus(validated.error, "error");
        return;
      }
      await addErrorLogEntry(validated.value);
      const wasEditing = !!existing;
      if (!wasEditing) saveLastSubjectId(subjectId);
      await reload();
      state.selectedId = validated.value.id;
      if (wasEditing) {
        const saved = state.entries.find((e) => String(e.id) === String(validated.value.id));
        if (saved) loadEntryIntoForm(saved); else resetForm();
        render();
        setStatus("Entry updated.", "success");
      } else {
        resetForm();
        render();
        setStatus("Entry saved.", "success");
      }
    } finally {
      saving = false;
      if (el.saveBtn) el.saveBtn.disabled = false;
    }
  }

  function onListClick(event) {
    const openBtn = event.target.closest('[data-action="open-source"]');
    if (openBtn) {
      event.preventDefault();
      event.stopPropagation();
      const id = String(openBtn.getAttribute("data-entry-id") || "");
      const entry = state.entries.find((e) => String(e.id) === id);
      const examSrc = getErrorLogExamAttemptSource(entry);
      if (examSrc && typeof openTool === "function") {
        openTool("questions", { questionId: examSrc.questionId, attemptId: examSrc.attemptId, partId: examSrc.partId || null });
        return;
      }
      const memSrc = getErrorLogMemoryCardSource(entry);
      if (memSrc && typeof openTool === "function") {
        openTool("memory", { cardId: memSrc.cardId });
      }
      return;
    }
    const deleteBtn = event.target.closest('[data-action="delete-entry"]');
    if (deleteBtn) {
      event.preventDefault();
      event.stopPropagation();
      const id = String(deleteBtn.getAttribute("data-entry-id") || "");
      void handleDelete(id);
      return;
    }
    const row = event.target.closest('[data-entry-id]');
    if (!row) return;
    const id = String(row.getAttribute("data-entry-id") || "");
    const entry = state.entries.find((e) => String(e.id) === id);
    if (entry) {
      loadEntryIntoForm(entry);
      render();
      el.form?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    }
  }

  function onListKeydown(event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target.closest('[data-entry-id]');
    if (!row || event.target.closest("button")) return;
    event.preventDefault();
    row.click();
  }

  async function handleDelete(id) {
    const entry = state.entries.find((e) => String(e.id) === String(id));
    if (!entry) return;
    const ok = await dialog.confirm("Delete this error log entry? This cannot be undone.", "Delete entry", "danger");
    if (!ok) return;
    await deleteErrorLogEntry(entry.id);
    await reload();
    if (String(state.editingId) === String(entry.id)) resetForm();
    if (String(state.selectedId) === String(entry.id)) state.selectedId = "";
    render();
    setStatus("Entry deleted.", "success");
  }

  function bindEvents() {
    el.form.addEventListener("submit", (event) => {
      event.preventDefault();
      void saveFromForm().catch((err) => {
        console.warn("[errorLog] save failed", err);
        setStatus(err?.message || "Could not save entry.", "error");
      });
    });
    el.newBtn?.addEventListener("click", () => {
      resetForm();
      render();
      document.querySelector(".el-editor-panel")?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      el.category?.focus?.({ preventScroll: true });
    });
    el.cancelEditBtn?.addEventListener("click", () => { resetForm(); render(); });
    el.explanation?.addEventListener("input", updateSourceAndWarning);
    el.notes?.addEventListener("input", updateSourceAndWarning);
    el.subject?.addEventListener("change", () => {
      if (!state.editingId) saveLastSubjectId(el.subject?.value || "");
      renderTopicChecklist(selectedTopicIds());
    });
    el.filterSubject?.addEventListener("change", () => { state.filters.subjectId = el.filterSubject.value || ""; renderList(); });
    el.filterTopic?.addEventListener("change", () => { state.filters.topicId = el.filterTopic.value || ""; renderList(); });
    el.filterCategory?.addEventListener("change", () => { state.filters.category = el.filterCategory.value || ""; renderList(); });
    el.filterSource?.addEventListener("change", () => { state.filters.source = el.filterSource.value || "all"; renderList(); });
    el.filterUncategorised?.addEventListener("change", () => { state.filters.uncategorisedOnly = !!el.filterUncategorised.checked; renderList(); });
    el.filterUnassigned?.addEventListener("change", () => { state.filters.unassignedOnly = !!el.filterUnassigned.checked; renderList(); });
    el.clearFiltersBtn?.addEventListener("click", () => {
      state.filters = { subjectId: "", topicId: "", category: "", source: "all", uncategorisedOnly: false, unassignedOnly: false };
      if (el.filterSubject) el.filterSubject.value = "";
      if (el.filterTopic) el.filterTopic.value = "";
      if (el.filterCategory) el.filterCategory.value = "";
      if (el.filterSource) el.filterSource.value = "all";
      if (el.filterUncategorised) el.filterUncategorised.checked = false;
      if (el.filterUnassigned) el.filterUnassigned.checked = false;
      renderList();
    });
    el.list.addEventListener("click", onListClick);
    el.list.addEventListener("keydown", onListKeydown);
  }

  function cleanup() {
    if (statusTimer) clearTimeout(statusTimer);
    window.__neuronetErrorLogCleanup = null;
  }

  window.__neuronetErrorLogCleanup = cleanup;

  renderCategoryOptions();
  renderFilterCategoryOptions();
  bindEvents();
  await reload();
  render();
  resetForm();
}
