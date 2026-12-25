import {
  normalizeExamQuestion,
  normalizeExamPaper,
  validateExamQuestion,
  paperLabel,
  questionDisplayTitle,
  filterExamQuestions,
  groupQuestionsByPaper,
  normalizePriorExposure,
  detachPaperFromQuestions,
  sortExamPapers,
  resolveQuestionSubjectLabels,
  MAX_QUESTION_PARTS
} from "./questionsModel.js";
import { normalizeTopicIds, resolveLinkedTopics, MAX_LINKED_TOPIC_IDS } from "./topicsModel.js";

export async function initQuestionsTool(deps, context = {}) {
  const {
    getAllExamQuestions,
    addExamQuestion,
    addExamQuestions,
    deleteExamQuestion,
    getAllExamPapers,
    addExamPaper,
    addExamPapers,
    deleteExamPaper,
    getAllTopics,
    getSubjects,
    dialog,
    escapeHtml
  } = deps;

  const $ = (id) => document.getElementById(id);
  const esc = (value) => (typeof escapeHtml === "function"
    ? escapeHtml(value)
    : String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"));
  const uid = () => `part-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  const el = {
    meta: $("questionsMeta"),
    form: $("questionForm"),
    formTitle: $("questionsFormTitle"),
    paperSelect: $("questionPaperSelect"),
    managePapersToggle: $("questionManagePapersToggle"),
    paperFields: $("questionPaperFields"),
    paperBoard: $("paperBoard"),
    paperQualification: $("paperQualification"),
    paperYear: $("paperYear"),
    paperSeries: $("paperSeries"),
    paperName: $("paperName"),
    paperCode: $("paperCode"),
    paperSource: $("paperSource"),
    paperSaveBtn: $("paperSaveBtn"),
    paperNewBtn: $("paperNewBtn"),
    paperDeleteBtn: $("paperDeleteBtn"),
    paperEditHint: $("paperEditHint"),
    paperStatus: $("paperStatus"),
    text: $("questionText"),
    marks: $("questionMarks"),
    source: $("questionSource"),
    markScheme: $("questionMarkScheme"),
    topicList: $("questionTopicList"),
    topicEmpty: $("questionTopicEmpty"),
    parts: $("questionParts"),
    addPartBtn: $("questionAddPartBtn"),
    saveBtn: $("questionSaveBtn"),
    cancelEditBtn: $("questionCancelEditBtn"),
    editHint: $("questionEditHint"),
    status: $("questionStatus"),
    search: $("questionsSearch"),
    topicFilter: $("questionsTopicFilter"),
    paperFilter: $("questionsPaperFilter"),
    exposureFilter: $("questionsExposureFilter"),
    showArchived: $("questionsShowArchived"),
    list: $("questionsList")
  };
  if (!el.form || !el.list) return;

  const state = {
    questions: [],
    papers: [],
    topics: [],
    subjects: [],
    editingQuestionId: "",
    editingPaperId: "",
    filters: { search: "", topicId: "", paperId: "", exposure: "all", showArchived: false }
  };

  let statusTimer = null;
  let paperStatusTimer = null;
  function setStatus(message, kind = "") {
    if (!el.status) return;
    el.status.textContent = message || "";
    el.status.className = `q-status${kind ? ` ${kind}` : ""}`;
    if (statusTimer) clearTimeout(statusTimer);
    if (message) statusTimer = setTimeout(() => { if (el.status) { el.status.textContent = ""; el.status.className = "q-status"; } }, 3200);
  }
  function setPaperStatus(message, kind = "") {
    if (!el.paperStatus) return;
    el.paperStatus.textContent = message || "";
    el.paperStatus.className = `q-status${kind ? ` ${kind}` : ""}`;
    if (paperStatusTimer) clearTimeout(paperStatusTimer);
    if (message) paperStatusTimer = setTimeout(() => { if (el.paperStatus) { el.paperStatus.textContent = ""; el.paperStatus.className = "q-status"; } }, 3200);
  }

  function selectedTopicIds(container) {
    if (!container) return [];
    return normalizeTopicIds(
      Array.from(container.querySelectorAll('input[type="checkbox"][data-topic-id]:checked'))
        .map((input) => input.dataset.topicId),
      { max: MAX_LINKED_TOPIC_IDS }
    );
  }

  function renderTopicChecklist(container, emptyEl, selectedIds = [], { namePrefix = "qtopic" } = {}) {
    if (!container) return;
    const topics = Array.isArray(state.topics) ? state.topics : [];
    const selected = new Set(normalizeTopicIds(selectedIds, { max: Infinity }));
    if (!topics.length) {
      container.innerHTML = "";
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;
    container.innerHTML = topics.map((topic) => {
      const id = String(topic.id || "");
      const checked = selected.has(id) ? " checked" : "";
      const label = esc(topic.title || "Untitled topic");
      return `<label class="q-check"><input type="checkbox" data-topic-id="${esc(id)}" name="${esc(namePrefix)}"${checked}> <span>${label}</span></label>`;
    }).join("");
  }

  function paperSelectOptions(selectedId = "") {
    const papers = sortExamPapers(state.papers);
    const opts = ['<option value="">No paper</option>'];
    for (const paper of papers) {
      const id = String(paper.id || "");
      const sel = id === String(selectedId || "") ? " selected" : "";
      opts.push(`<option value="${esc(id)}"${sel}>${esc(paperLabel(paper))}</option>`);
    }
    return opts.join("");
  }

  function syncPaperSelect(selectedId = "") {
    if (!el.paperSelect) return;
    el.paperSelect.innerHTML = paperSelectOptions(selectedId);
  }

  function syncPaperFilter() {
    if (!el.paperFilter) return;
    const current = String(state.filters.paperId || "");
    const opts = ['<option value="">All papers</option>', '<option value="__none__">No paper</option>'];
    for (const paper of sortExamPapers(state.papers)) {
      const id = String(paper.id || "");
      opts.push(`<option value="${esc(id)}">${esc(paperLabel(paper))}</option>`);
    }
    el.paperFilter.innerHTML = opts.join("");
    el.paperFilter.value = opts.some((o) => o.includes(`value="${esc(current)}"`)) ? current : "";
    if (el.paperFilter.value !== current) state.filters.paperId = el.paperFilter.value;
  }

  function syncTopicFilter() {
    if (!el.topicFilter) return;
    const current = String(state.filters.topicId || "");
    const opts = ['<option value="">All topics</option>'];
    for (const topic of state.topics || []) {
      const id = String(topic.id || "");
      opts.push(`<option value="${esc(id)}">${esc(topic.title || "Untitled topic")}</option>`);
    }
    el.topicFilter.innerHTML = opts.join("");
    if (Array.from(el.topicFilter.options).some((o) => o.value === current)) el.topicFilter.value = current;
    else { el.topicFilter.value = ""; state.filters.topicId = ""; }
  }

  function readPaperForm() {
    return {
      examBoard: el.paperBoard?.value || "",
      qualification: el.paperQualification?.value || "",
      year: el.paperYear?.value || "",
      series: el.paperSeries?.value || "",
      paper: el.paperName?.value || "",
      paperCode: el.paperCode?.value || "",
      source: el.paperSource?.value || ""
      // notes are not edited here; spreading the existing paper preserves them.
    };
  }

  function fillPaperForm(paper) {
    if (el.paperBoard) el.paperBoard.value = paper?.examBoard || "";
    if (el.paperQualification) el.paperQualification.value = paper?.qualification || "";
    if (el.paperYear) el.paperYear.value = paper?.year != null ? String(paper.year) : "";
    if (el.paperSeries) el.paperSeries.value = paper?.series || "";
    if (el.paperName) el.paperName.value = paper?.paper || "";
    if (el.paperCode) el.paperCode.value = paper?.paperCode || "";
    if (el.paperSource) el.paperSource.value = paper?.source || "";
  }

  function clearPaperForm() {
    state.editingPaperId = "";
    fillPaperForm(null);
    if (el.paperEditHint) el.paperEditHint.textContent = "New paper details (save to add).";
    if (el.paperDeleteBtn) el.paperDeleteBtn.hidden = true;
  }

  function loadPaperIntoForm(paperId) {
    const paper = state.papers.find((p) => String(p.id) === String(paperId));
    if (!paper) {
      clearPaperForm();
      return;
    }
    state.editingPaperId = paper.id;
    fillPaperForm(paper);
    if (el.paperEditHint) el.paperEditHint.textContent = `Editing paper: ${paperLabel(paper)}`;
    if (el.paperDeleteBtn) el.paperDeleteBtn.hidden = false;
  }

  function paperPartTopicChecklist(partId, selectedIds = []) {
    const topics = Array.isArray(state.topics) ? state.topics : [];
    if (!topics.length) return `<div class="q-muted">No topics available.</div>`;
    const selected = new Set(normalizeTopicIds(selectedIds, { max: Infinity }));
    return `<div class="q-checklist">${topics.map((topic) => {
      const id = String(topic.id || "");
      const checked = selected.has(id) ? " checked" : "";
      return `<label class="q-check"><input type="checkbox" data-part-topic-id="${esc(id)}"${checked}> <span>${esc(topic.title || "Untitled topic")}</span></label>`;
    }).join("")}</div>`;
  }

  function partMarkup(part = {}, index = 0) {
    const partId = String(part.id || uid());
    const label = esc(part.label || "");
    const text = esc(part.text || "");
    const marks = part.marks == null || part.marks === "" ? "" : esc(part.marks);
    const markScheme = esc(part.markScheme || "");
    const topicIds = normalizeTopicIds(part.topicIds, { max: MAX_LINKED_TOPIC_IDS });
    const hasTopics = topicIds.length > 0;
    return `<div class="q-part" data-part-id="${esc(partId)}">
      <div class="q-part-head">
        <span class="q-part-title">Part ${index + 1}</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="q-btn-ghost" data-action="toggle-part-topics">${hasTopics ? "Hide topics" : "Part topics"}</button>
          <button type="button" class="q-btn-ghost q-btn-danger" data-action="remove-part">Remove</button>
        </div>
      </div>
      <div class="q-part-grid">
        <label class="q-field q-part-label-field"><span class="q-label">Label</span><input class="q-input" data-part-field="label" type="text" maxlength="40" placeholder="a" value="${label}"></label>
        <label class="q-field q-part-text-field"><span class="q-label">Part text</span><textarea class="q-textarea" data-part-field="text" rows="2" placeholder="Part question...">${text}</textarea></label>
        <label class="q-field q-part-marks-field"><span class="q-label">Marks</span><input class="q-input" data-part-field="marks" type="number" min="0" step="0.5" placeholder="2" value="${marks}"></label>
        <label class="q-field q-field-wide"><span class="q-label">Mark scheme</span><textarea class="q-textarea" data-part-field="markScheme" rows="3" placeholder="Part mark scheme...">${markScheme}</textarea></label>
      </div>
      <div class="q-part-topics" data-part-topics ${hasTopics ? "" : "hidden"} style="margin-top:8px;">
        <span class="q-label">Part topics (optional)</span>
        ${paperPartTopicChecklist(partId, topicIds)}
      </div>
    </div>`;
  }

  function renumberParts() {
    if (!el.parts) return;
    Array.from(el.parts.querySelectorAll(".q-part")).forEach((node, index) => {
      const title = node.querySelector(".q-part-title");
      if (title) title.textContent = `Part ${index + 1}`;
    });
  }

  function addPart(part = {}) {
    if (!el.parts) return;
    const count = el.parts.querySelectorAll(".q-part").length;
    if (count >= MAX_QUESTION_PARTS) {
      setStatus(`You can add up to ${MAX_QUESTION_PARTS} parts.`, "error");
      return;
    }
    el.parts.insertAdjacentHTML("beforeend", partMarkup(part, count));
    syncMarksState();
  }

  function readParts() {
    if (!el.parts) return [];
    return Array.from(el.parts.querySelectorAll(".q-part")).map((node) => {
      const get = (field) => node.querySelector(`[data-part-field="${field}"]`);
      return {
        id: node.dataset.partId || uid(),
        label: get("label")?.value || "",
        text: get("text")?.value || "",
        marks: get("marks")?.value || "",
        markScheme: get("markScheme")?.value || "",
        topicIds: normalizeTopicIds(
          Array.from(node.querySelectorAll("input[type='checkbox'][data-part-topic-id]:checked")).map((i) => i.dataset.partTopicId),
          { max: MAX_LINKED_TOPIC_IDS }
        )
      };
    });
  }

  function syncMarksState() {
    const parts = readParts();
    const hasParts = parts.length > 0;
    if (el.marks) {
      el.marks.disabled = hasParts;
      if (hasParts) {
        const total = parts.reduce((acc, p) => {
          const n = Number(p.marks);
          return acc + (Number.isFinite(n) && n > 0 ? n : 0);
        }, 0);
        el.marks.value = total ? String(Math.round(total * 1000) / 1000) : "";
        el.marks.placeholder = "Auto (sum of parts)";
      } else {
        el.marks.placeholder = "e.g. 4";
      }
    }
  }

  function resetQuestionForm() {
    state.editingQuestionId = "";
    if (el.formTitle) el.formTitle.textContent = "Add question";
    if (el.saveBtn) el.saveBtn.textContent = "Save question";
    if (el.cancelEditBtn) el.cancelEditBtn.hidden = true;
    if (el.editHint) el.editHint.textContent = "";
    el.form?.reset();
    if (el.paperFields) el.paperFields.hidden = true;
    clearPaperForm();
    if (el.parts) el.parts.innerHTML = "";
    renderTopicChecklist(el.topicList, el.topicEmpty, [], { namePrefix: "qtopic" });
    syncMarksState();
    setStatus("");
  }

  function startEditQuestion(question) {
    state.editingQuestionId = String(question.id);
    if (el.formTitle) el.formTitle.textContent = "Edit question";
    if (el.saveBtn) el.saveBtn.textContent = "Update question";
    if (el.cancelEditBtn) el.cancelEditBtn.hidden = false;
    if (el.editHint) el.editHint.textContent = `Editing: ${questionDisplayTitle(question)}`;
    if (el.paperSelect) el.paperSelect.value = String(question.paperId || "");
    if (el.text) el.text.value = question.text || "";
    if (el.marks) el.marks.value = question.marks == null ? "" : String(question.marks);
    if (el.source) el.source.value = question.source || "";
    if (el.markScheme) el.markScheme.value = question.markScheme || "";
    renderTopicChecklist(el.topicList, el.topicEmpty, question.topicIds || [], { namePrefix: "qtopic" });
    if (el.parts) {
      el.parts.innerHTML = "";
      (Array.isArray(question.parts) ? question.parts : []).forEach((part, index) => {
        el.parts.insertAdjacentHTML("beforeend", partMarkup(part, index));
      });
    }
    syncMarksState();
    if (el.managePapersToggle?.checked && question.paperId) loadPaperIntoForm(question.paperId);
    el.form?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    el.text?.focus();
  }

  async function reload() {
    const [questions, papers, topics, subjects] = await Promise.all([
      getAllExamQuestions(),
      getAllExamPapers(),
      typeof getAllTopics === "function" ? getAllTopics() : Promise.resolve([]),
      typeof getSubjects === "function" ? getSubjects() : Promise.resolve([])
    ]);
    state.questions = Array.isArray(questions) ? questions : [];
    state.papers = Array.isArray(papers) ? papers : [];
    state.topics = Array.isArray(topics) ? topics : [];
    state.subjects = Array.isArray(subjects) ? subjects : [];
  }

  function renderMeta() {
    if (!el.meta) return;
    const total = state.questions.length;
    const archived = state.questions.filter((q) => q.archivedAt).length;
    const unseen = state.questions.filter((q) => !q.archivedAt && q.priorExposure !== "seen").length;
    const parts = [];
    parts.push(`${total} question${total === 1 ? "" : "s"}`);
    if (archived) parts.push(`${archived} archived`);
    parts.push(`${unseen} unseen`);
    el.meta.textContent = parts.join(" · ");
  }

  function topicChips(topicIds) {
    const topics = resolveLinkedTopics(topicIds, state.topics);
    if (!topics.length) return "";
    return topics.map((topic) => `<span class="q-topic-chip">${esc(topic.title || "Untitled topic")}</span>`).join("");
  }

  function subjectChips(question) {
    const labels = resolveQuestionSubjectLabels(question, state.topics, state.subjects);
    if (!labels.length) return "";
    return labels.map((label) => `<span class="q-subject-chip">${esc(label)}</span>`).join("");
  }

  function marksLabel(question) {
    const n = Number(question?.marks);
    if (!Number.isFinite(n) || n <= 0) return "No marks";
    return `${n} mark${n === 1 ? "" : "s"}`;
  }

  function partSummary(question) {
    const count = Array.isArray(question?.parts) ? question.parts.length : 0;
    if (!count) return "";
    return `${count} part${count === 1 ? "" : "s"}`;
  }

  function renderQuestion(question) {
    const archived = !!question.archivedAt;
    const exposure = normalizePriorExposure(question.priorExposure);
    const chips = topicChips(question.topicIds);
    const parts = Array.isArray(question.parts) ? question.parts : [];
    const partCount = partSummary(question);
    const metaBits = [
      `<span class="q-badge ${exposure === "seen" ? "q-badge-seen" : "q-badge-unseen"}">${exposure === "seen" ? "Seen before" : "Unseen"}</span>`,
      `<span class="q-badge">${esc(marksLabel(question))}</span>`
    ];
    metaBits.push(subjectChips(question));
    if (partCount) metaBits.push(`<span class="q-badge">${esc(partCount)}</span>`);
    if (archived) metaBits.push(`<span class="q-badge q-badge-archived">Archived</span>`);
    if (question.source) metaBits.push(`<span class="q-badge">Source: ${esc(question.source)}</span>`);

    const partsHtml = parts.length ? `<div class="q-parts-display">${parts.map((part) => {
      const pLabel = part.label ? `${part.label}` : "Part";
      const pMarks = Number(part.marks);
      const pMarkText = Number.isFinite(pMarks) && pMarks > 0 ? `${pMarks} mark${pMarks === 1 ? "" : "s"}` : "";
      const pTopics = topicChips(part.topicIds);
      const pScheme = String(part.markScheme || "").trim();
      return `<div class="q-part-display">
        <div class="q-part-display-head">
          <span class="q-part-label">${esc(pLabel)}</span>
          ${pMarkText ? `<span class="q-badge">${esc(pMarkText)}</span>` : ""}
          ${pTopics}
        </div>
        <div style="white-space:pre-wrap;word-break:break-word;font-size:var(--text-sm,0.87rem);line-height:1.45;">${esc(part.text || "")}</div>
        ${pScheme ? `<details class="q-details"><summary>Part mark scheme</summary><div class="q-markscheme">${esc(pScheme)}</div></details>` : ""}
      </div>`;
    }).join("")}</div>` : "";

    const markScheme = String(question.markScheme || "").trim();
    return `<article class="q-row${archived ? " archived" : ""}" data-question-id="${esc(question.id)}">
      <div class="q-row-top">
        <div class="q-row-main">
          <p class="q-row-title">${esc(question.text || questionDisplayTitle(question))}</p>
          <div class="q-row-meta">
            ${metaBits.join("")}
            ${chips}
          </div>
        </div>
        <div class="q-row-actions">
          <button type="button" class="q-btn-ghost" data-action="edit-question">Edit</button>
          <button type="button" class="q-btn-ghost" data-action="toggle-archive-question">${archived ? "Restore" : "Archive"}</button>
          <button type="button" class="q-btn-ghost q-btn-danger" data-action="delete-question">Delete</button>
        </div>
      </div>
      ${partsHtml}
      ${markScheme ? `<details class="q-details"><summary>Mark scheme</summary><div class="q-markscheme">${esc(markScheme)}</div></details>` : ""}
    </article>`;
  }

  function render() {
    if (!el.list) return;
    renderMeta();
    syncPaperSelect(el.paperSelect ? el.paperSelect.value : "");
    syncPaperFilter();
    syncTopicFilter();
    renderTopicChecklist(el.topicList, el.topicEmpty, selectedTopicIds(el.topicList), { namePrefix: "qtopic" });

    const papersById = new Map(state.papers.map((p) => [String(p.id), p]));
    const topicsById = new Map(state.topics.map((t) => [String(t.id), t]));
    const filtered = filterExamQuestions(state.questions, {
      search: state.filters.search,
      topicId: state.filters.topicId,
      paperId: state.filters.paperId,
      exposure: state.filters.exposure,
      showArchived: state.filters.showArchived,
      papersById,
      topicsById
    });
    const groups = groupQuestionsByPaper(filtered, state.papers);

    if (!groups.length) {
      const hasAny = state.questions.length > 0;
      el.list.innerHTML = `<div class="q-empty">
        <p style="margin:0 0 6px;font-weight:600;color:var(--text-main);">${hasAny ? "No questions match these filters." : "No exam questions yet."}</p>
        <p style="margin:0;">${hasAny ? "Try clearing a filter or showing archived questions." : "Add your first question above. It stays local to this device for now."}</p>
      </div>`;
      return;
    }

    el.list.innerHTML = groups.map((group) => `
      <section class="q-group">
        <h3 class="q-group-title">${esc(group.label)} <span class="q-group-count">${group.questions.length}</span></h3>
        <div class="q-list">
          ${group.questions.map(renderQuestion).join("")}
        </div>
      </section>
    `).join("");
  }

  async function persistQuestionFromForm(event) {
    event.preventDefault();
    const existing = state.editingQuestionId ? state.questions.find((q) => String(q.id) === String(state.editingQuestionId)) : null;
    const payload = {
      ...(existing || {}),
      id: existing?.id,
      type: "examQuestion",
      text: el.text?.value || "",
      marks: el.marks?.value || "",
      markScheme: el.markScheme?.value || "",
      parts: readParts(),
      topicIds: selectedTopicIds(el.topicList),
      priorExposure: existing ? normalizePriorExposure(existing.priorExposure) : "unseen",
      paperId: el.paperSelect?.value || "",
      source: el.source?.value || "",
      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now(),
      archivedAt: existing?.archivedAt ?? null
    };

    const validation = validateExamQuestion(payload);
    if (!validation.ok) {
      setStatus(validation.error, "error");
      return;
    }

    try {
      await addExamQuestion(validation.value);
      await reload();
      resetQuestionForm();
      // Keep the paper selection as a convenience when adding several
      // questions from the same paper.
      syncPaperSelect(payload.paperId || "");
      if (el.paperSelect) el.paperSelect.value = payload.paperId || "";
      render();
      setStatus(existing ? "Question updated." : "Question saved.", "success");
    } catch (err) {
      console.warn("[questions] save failed", err);
      setStatus(err?.message || "Could not save question.", "error");
    }
  }

  async function handlePaperSave() {
    const raw = readPaperForm();
    const existing = state.editingPaperId ? state.papers.find((p) => String(p.id) === String(state.editingPaperId)) : null;
    const record = normalizeExamPaper({
      ...(existing || {}),
      ...raw,
      id: existing?.id,
      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now(),
      archivedAt: existing?.archivedAt ?? null
    });
    // Require at least some identifying info? The spec allows optional fields; but an all-empty paper is useless.
    const hasIdentity = [record.examBoard, record.qualification, record.series, record.paper, record.paperCode, record.source, record.notes].some(Boolean) || record.year != null;
    if (!hasIdentity) {
      setPaperStatus("Add at least one paper detail before saving.", "error");
      return;
    }
    try {
      await addExamPaper(record);
      await reload();
      syncPaperSelect(record.id);
      if (el.paperSelect) el.paperSelect.value = record.id;
      loadPaperIntoForm(record.id);
      render();
      setPaperStatus(existing ? "Paper updated." : "Paper saved.", "success");
    } catch (err) {
      console.warn("[questions] paper save failed", err);
      setPaperStatus(err?.message || "Could not save paper.", "error");
    }
  }

  async function handlePaperDelete() {
    const paperId = String(state.editingPaperId || el.paperSelect?.value || "");
    const paper = state.papers.find((p) => String(p.id) === paperId);
    if (!paper) {
      setPaperStatus("Select a paper to delete.", "error");
      return;
    }
    const affected = state.questions.filter((q) => String(q.paperId || "") === paperId).length;
    const confirmed = await dialog.confirm(
      `Delete paper "${paperLabel(paper)}"? ${affected ? `${affected} question${affected === 1 ? "" : "s"} will stay in the bank and be moved to “No paper”.` : "No questions use this paper."}`,
      "Delete paper",
      "danger"
    );
    if (!confirmed) return;
    try {
      const detached = detachPaperFromQuestions(state.questions, paperId)
        .map((q) => normalizeExamQuestion({ ...q, updatedAt: Date.now() }));
      if (detached.length) await addExamQuestions(detached);
      await deleteExamPaper(paperId);
      await reload();
      clearPaperForm();
      syncPaperSelect("");
      if (el.paperSelect) el.paperSelect.value = "";
      render();
      setPaperStatus("Paper deleted. Questions were kept.", "success");
    } catch (err) {
      console.warn("[questions] paper delete failed", err);
      setPaperStatus(err?.message || "Could not delete paper.", "error");
    }
  }

  function bindEvents() {
    el.form.addEventListener("submit", persistQuestionFromForm);

    el.cancelEditBtn?.addEventListener("click", () => {
      resetQuestionForm();
      render();
    });

    el.addPartBtn?.addEventListener("click", () => {
      addPart({ id: uid(), label: "", text: "", marks: "", markScheme: "", topicIds: [] });
    });

    el.parts?.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-action]");
      if (!btn) return;
      const partEl = btn.closest(".q-part");
      if (!partEl) return;
      const action = btn.dataset.action;
      if (action === "remove-part") {
        partEl.remove();
        renumberParts();
        syncMarksState();
      } else if (action === "toggle-part-topics") {
        const box = partEl.querySelector("[data-part-topics]");
        if (!box) return;
        box.hidden = !box.hidden;
        btn.textContent = box.hidden ? "Part topics" : "Hide topics";
      }
    });

    el.parts?.addEventListener("input", (event) => {
      const target = event.target;
      if (target && target.matches && target.matches('[data-part-field="marks"]')) syncMarksState();
    });

    el.managePapersToggle?.addEventListener("change", () => {
      const on = !!el.managePapersToggle.checked;
      if (el.paperFields) el.paperFields.hidden = !on;
      if (on) {
        const selected = el.paperSelect?.value || "";
        if (selected) loadPaperIntoForm(selected);
        else clearPaperForm();
      }
    });

    el.paperSelect?.addEventListener("change", () => {
      if (el.managePapersToggle?.checked) {
        const selected = el.paperSelect.value || "";
        if (selected) loadPaperIntoForm(selected);
        else clearPaperForm();
      }
    });

    el.paperSaveBtn?.addEventListener("click", handlePaperSave);
    el.paperNewBtn?.addEventListener("click", () => {
      if (el.paperSelect) el.paperSelect.value = "";
      clearPaperForm();
      setPaperStatus("");
      el.paperBoard?.focus();
    });
    el.paperDeleteBtn?.addEventListener("click", handlePaperDelete);

    el.search?.addEventListener("input", () => { state.filters.search = el.search.value || ""; render(); });
    el.topicFilter?.addEventListener("change", () => { state.filters.topicId = el.topicFilter.value || ""; render(); });
    el.paperFilter?.addEventListener("change", () => { state.filters.paperId = el.paperFilter.value || ""; render(); });
    el.exposureFilter?.addEventListener("change", () => { state.filters.exposure = el.exposureFilter.value || "all"; render(); });
    el.showArchived?.addEventListener("change", () => { state.filters.showArchived = !!el.showArchived.checked; render(); });

    el.list.addEventListener("click", async (event) => {
      const btn = event.target.closest("button[data-action]");
      if (!btn) return;
      const row = btn.closest("[data-question-id]");
      const id = row?.dataset?.questionId;
      if (!id) return;
      const question = state.questions.find((q) => String(q.id) === String(id));
      if (!question) return;
      const action = btn.dataset.action;
      try {
        if (action === "edit-question") {
          startEditQuestion(question);
        } else if (action === "toggle-archive-question") {
          await addExamQuestion(normalizeExamQuestion({
            ...question,
            archivedAt: question.archivedAt ? null : Date.now(),
            updatedAt: Date.now()
          }));
          await reload();
          if (state.editingQuestionId === id) {
            const updated = state.questions.find((q) => String(q.id) === String(id));
            if (updated) startEditQuestion(updated);
          }
          render();
        } else if (action === "delete-question") {
          const confirmed = await dialog.confirm(
            `Delete this question? This cannot be undone.\n\n"${questionDisplayTitle(question)}"`,
            "Delete",
            "danger"
          );
          if (!confirmed) return;
          await deleteExamQuestion(id);
          if (state.editingQuestionId === id) resetQuestionForm();
          await reload();
          render();
          setStatus("Question deleted.", "success");
        }
      } catch (err) {
        console.warn("[questions] action failed", err);
        setStatus(err?.message || "Action failed.", "error");
      }
    });

    // Keep the listener on the form so it disappears with the tool fragment
    // instead of accumulating on document across tool switches.
    el.form.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !state.editingQuestionId) return;
      event.preventDefault();
      resetQuestionForm();
      render();
    });
  }

  bindEvents();
  await reload();
  clearPaperForm();
  resetQuestionForm();
  render();
}
