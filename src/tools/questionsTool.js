import { createEditor, formatSafe, renderMathWithKatex } from "../vendor/md-format/mdeditor.js";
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
  MAX_QUESTION_PARTS,
  resolveQuestionSubjectLabels
} from "./questionsModel.js";
import {
  validateExamAttempt,
  attemptsForQuestion,
  needsColdFlow,
  isColdFirstAttempt,
  attemptDisplayMarks,
  formatAttemptDate
} from "./attemptsModel.js";
import { normalizeTopicIds, resolveLinkedTopics, MAX_LINKED_TOPIC_IDS } from "./topicsModel.js";

const NEW_PAPER_VALUE = "__new_paper__";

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
    getAllExamAttempts,
    addExamAttempt,
    addExamAttempts,
    deleteExamAttempt,
    getAllTopics,
    getSubjects,
    getAllNodes,
    dialog,
    escapeHtml
  } = deps;

  const $ = (id) => document.getElementById(id);
  const esc = (value) => (typeof escapeHtml === "function"
    ? escapeHtml(value)
    : String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"));
  const uid = (p = "part") => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  const el = {
    meta: $("questionsMeta"),
    form: $("questionForm"),
    formTitle: $("questionsFormTitle"),
    paperSelect: $("questionPaperSelect"),
    newPaperFields: $("questionNewPaperFields"),
    paperBoard: $("paperBoard"), paperQualification: $("paperQualification"), paperYear: $("paperYear"),
    paperSeries: $("paperSeries"), paperName: $("paperName"), paperCode: $("paperCode"), paperSource: $("paperSource"),
    importPapersBtn: $("questionImportPapersBtn"), paperImportStatus: $("paperImportStatus"),
    questionTextEditor: $("questionTextEditor"), questionMarkSchemeEditor: $("questionMarkSchemeEditor"),
    marks: $("questionMarks"), source: $("questionSource"),
    topicList: $("questionTopicList"), topicEmpty: $("questionTopicEmpty"),
    parts: $("questionParts"), addPartBtn: $("questionAddPartBtn"),
    saveBtn: $("questionSaveBtn"), logPastBtn: $("questionLogPastBtn"), startColdBtn: $("questionStartColdBtn"),
    cancelEditBtn: $("questionCancelEditBtn"), editHint: $("questionEditHint"), status: $("questionStatus"),
    search: $("questionsSearch"), topicFilter: $("questionsTopicFilter"), paperFilter: $("questionsPaperFilter"),
    exposureFilter: $("questionsExposureFilter"), showArchived: $("questionsShowArchived"), list: $("questionsList")
  };
  if (!el.form || !el.list) return;

  const state = {
    questions: [],
    papers: [],
    topics: [],
    subjects: [],
    attempts: [],
    editingQuestionId: "",
    filters: { search: "", topicId: "", paperId: "", exposure: "all", showArchived: false },
    activeAttempt: null, // { questionId, mode: 'logPast'|'cold'|'practice'|'mark'|'editMarks', attemptId?, startedAt?, answeredAt?, deadlineAt?, timeUp? }
    editingPaperId: "" // inline paper edit in list
  };

  let statusTimer = null;
  let importStatusTimer = null;
  let attemptTimerId = null;
  const partEditors = new Map(); // partId -> {text, markScheme}
  let questionTextEditor = null;
  let questionMarkSchemeEditor = null;
  const attemptEditors = new Map(); // key -> editor

  function setStatus(message, kind = "") {
    if (!el.status) return;
    el.status.textContent = message || "";
    el.status.className = `q-status${kind ? ` ${kind}` : ""}`;
    if (statusTimer) clearTimeout(statusTimer);
    if (message) statusTimer = setTimeout(() => { if (el.status) { el.status.textContent = ""; el.status.className = "q-status"; } }, 3200);
  }
  function setImportStatus(message, kind = "") {
    if (!el.paperImportStatus) return;
    el.paperImportStatus.textContent = message || "";
    el.paperImportStatus.className = `q-status${kind ? ` ${kind}` : ""}`;
    if (importStatusTimer) clearTimeout(importStatusTimer);
    if (message) importStatusTimer = setTimeout(() => { if (el.paperImportStatus) { el.paperImportStatus.textContent = ""; el.paperImportStatus.className = "q-status"; } }, 3200);
  }

  function destroyEditor(ed) { try { ed?.destroy?.(); } catch {} }
  function destroyAllPartEditors() { for (const entry of partEditors.values()) { destroyEditor(entry.text); destroyEditor(entry.markScheme); } partEditors.clear(); }
  function destroyAttemptEditors() { for (const ed of attemptEditors.values()) destroyEditor(ed); attemptEditors.clear(); }

  function makeMarkdownEditor(container, value = "", { compact = false, placeholder = "Write..." } = {}) {
    if (!container) return null;
    container.innerHTML = "";
    const ed = createEditor(container, {
      value: String(value || ""),
      view: "split",
      toolbar: ["bold", "italic", "strike", "code", "h1", "h2", "h3", "quote", "ul", "ol", "task", "link", "codeblock", "hr"],
      taskbar: false,
      storage: false,
      softBreaks: true,
      placeholder
    });
    return ed;
  }
  function editorMarkdown(ed) { return ed?.getMarkdown?.() ?? ""; }
  function setEditorMarkdown(ed, value) { if (ed) { try { ed.setMarkdown(String(value ?? "")); } catch {} } }

  function renderMarkdown(value) {
    const md = String(value ?? "").trim();
    if (!md) return "";
    return formatSafe(md, "html", { softBreaks: true });
  }
  function injectRendered(container, value) {
    if (!container) return;
    container.innerHTML = renderMarkdown(value);
    renderMathWithKatex(container);
  }

  function injectMarkSchemes(container, question, prefix) {
    if (!container || !question) return;
    const qHost = container.querySelector(`[data-md-render="${prefix}-question-scheme"]`);
    if (qHost) injectRendered(qHost, question.markScheme || "");
    const parts = Array.isArray(question.parts) ? question.parts : [];
    container.querySelectorAll(`[data-md-render="${prefix}-part-scheme"]`).forEach((host) => {
      const part = parts[Number(host.dataset.partIndex)];
      if (part) injectRendered(host, part.markScheme || "");
    });
  }

  function todayLocalDateKey(date = new Date()) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function selectedTopicIds(container) {
    if (!container) return [];
    return normalizeTopicIds(Array.from(container.querySelectorAll('input[type="checkbox"][data-topic-id]:checked')).map((i) => i.dataset.topicId), { max: MAX_LINKED_TOPIC_IDS });
  }
  function renderTopicChecklist(container, emptyEl, selectedIds = []) {
    if (!container) return;
    const topics = Array.isArray(state.topics) ? state.topics : [];
    const selected = new Set(normalizeTopicIds(selectedIds, { max: Infinity }));
    if (!topics.length) { container.innerHTML = ""; if (emptyEl) emptyEl.hidden = false; return; }
    if (emptyEl) emptyEl.hidden = true;
    container.innerHTML = topics.map((topic) => {
      const id = String(topic.id || "");
      return `<label class="q-check"><input type="checkbox" data-topic-id="${esc(id)}"${selected.has(id) ? " checked" : ""}> <span>${esc(topic.title || "Untitled topic")}</span></label>`;
    }).join("");
  }

  function paperSelectOptions(selectedId = "") {
    const papers = sortExamPapers(state.papers);
    const opts = ['<option value="">No paper</option>'];
    for (const paper of papers) {
      const id = String(paper.id || "");
      opts.push(`<option value="${esc(id)}"${id === String(selectedId || "") ? " selected" : ""}>${esc(paperLabel(paper))}</option>`);
    }
    opts.push(`<option value="${NEW_PAPER_VALUE}"${selectedId === NEW_PAPER_VALUE ? " selected" : ""}>+ New paper…</option>`);
    return opts.join("");
  }
  function syncPaperSelect(selectedId = "") {
    if (!el.paperSelect) return;
    const val = selectedId || el.paperSelect.value || "";
    el.paperSelect.innerHTML = paperSelectOptions(val);
    if (val && Array.from(el.paperSelect.options).some((o) => o.value === val)) el.paperSelect.value = val;
    syncNewPaperFields();
  }
  function syncNewPaperFields() {
    const isNew = el.paperSelect?.value === NEW_PAPER_VALUE;
    if (el.newPaperFields) el.newPaperFields.hidden = !isNew;
  }
  function readNewPaperForm() {
    return {
      examBoard: el.paperBoard?.value || "", qualification: el.paperQualification?.value || "", year: el.paperYear?.value || "",
      series: el.paperSeries?.value || "", paper: el.paperName?.value || "", paperCode: el.paperCode?.value || "", source: el.paperSource?.value || "", notes: ""
    };
  }
  function clearNewPaperForm() {
    [el.paperBoard, el.paperQualification, el.paperYear, el.paperSeries, el.paperName, el.paperCode, el.paperSource].forEach((n) => { if (n) n.value = ""; });
  }
  function hasPaperInput(raw) {
    return [raw.examBoard, raw.qualification, raw.series, raw.paper, raw.paperCode, raw.source, raw.notes].some((v) => String(v || "").trim()) || String(raw.year || "").trim();
  }

  function paperIdentityKey(paper) {
    const code = String(paper?.paperCode || "").trim().toLowerCase();
    if (code) return `code:${code}`;
    return [
      String(paper?.examBoard || "").trim().toLowerCase(),
      String(paper?.qualification || "").trim().toLowerCase(),
      String(paper?.year ?? "").trim(),
      String(paper?.paper || "").trim().toLowerCase(),
      String(paper?.series || "").trim().toLowerCase()
    ].join("|");
  }

  async function ensurePaperForSave() {
    const selected = el.paperSelect?.value || "";
    if (!selected || selected !== NEW_PAPER_VALUE) return { paperId: selected, error: null };
    const raw = readNewPaperForm();
    if (!hasPaperInput(raw)) return { paperId: "", error: null }; // nothing filled => no paper
    const normalized = normalizeExamPaper({ ...raw, createdAt: Date.now(), updatedAt: Date.now() });
    // dedupe against existing
    const key = paperIdentityKey(normalized);
    const existing = state.papers.find((p) => paperIdentityKey(p) === key);
    if (existing) return { paperId: existing.id, error: null };
    try {
      const saved = await addExamPaper(normalized);
      await reload();
      return { paperId: saved.id, error: null };
    } catch (err) {
      return { paperId: "", error: err?.message || "Could not save paper." };
    }
  }

  function readPaperFromPastPaperNode(node) {
    const meta = node?.meta && typeof node.meta === "object" ? node.meta : {};
    return normalizeExamPaper({
      examBoard: node?.examBoard || meta.examBoard || meta.board || "",
      qualification: node?.qualification || meta.qualification || meta.qual || "",
      year: node?.year ?? meta.year ?? null,
      series: node?.series || meta.series || "",
      paper: node?.paper || meta.paper || node?.title || "",
      paperCode: node?.paperCode || meta.paperCode || meta.code || "",
      source: node?.source || meta.source || "",
      notes: node?.notes || meta.notes || ""
    });
  }

  async function importPapersFromPastPapers() {
    if (typeof getAllNodes !== "function") { setImportStatus("Past-paper import is not available.", "error"); return; }
    try {
      const nodes = await getAllNodes();
      const past = (Array.isArray(nodes) ? nodes : []).filter((n) => n && n.type === "pastpaper");
      if (!past.length) { setImportStatus("No past papers found.", ""); return; }
      const existingKeys = new Set(state.papers.map((p) => paperIdentityKey(p)));
      const toAdd = [];
      for (const node of past) {
        const paper = readPaperFromPastPaperNode(node);
        const key = paperIdentityKey(paper);
        const hasIdentity = hasPaperInput(paper) || String(paper.paperCode || "").trim();
        if (!hasIdentity) continue;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        toAdd.push(paper);
      }
      if (!toAdd.length) { setImportStatus("No new past papers to import.", ""); return; }
      await addExamPapers(toAdd);
      await reload();
      syncPaperSelect(el.paperSelect?.value || "");
      render();
      setImportStatus(`Imported ${toAdd.length} paper${toAdd.length === 1 ? "" : "s"} from Tracker past papers.`, "success");
    } catch (err) {
      console.warn("[questions] import past papers failed", err);
      setImportStatus(err?.message || "Could not import past papers.", "error");
    }
  }

  function partMarkup(part = {}, index = 0) {
    const partId = String(part.id || uid("part"));
    const topicIds = normalizeTopicIds(part.topicIds, { max: MAX_LINKED_TOPIC_IDS });
    const topics = Array.isArray(state.topics) ? state.topics : [];
    const selected = new Set(topicIds);
    const topicChecklist = topics.length ? `<div class="q-checklist">${topics.map((topic) => {
      const id = String(topic.id || "");
      return `<label class="q-check"><input type="checkbox" data-part-topic-id="${esc(id)}"${selected.has(id) ? " checked" : ""}> <span>${esc(topic.title || "Untitled topic")}</span></label>`;
    }).join("")}</div>` : `<div class="q-muted">No topics available.</div>`;
    return `<div class="q-part" data-part-id="${esc(partId)}">
      <div class="q-part-head">
        <span class="q-part-title">Part ${index + 1}</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="q-btn-ghost" data-action="toggle-part-topics">${topicIds.length ? "Hide topics" : "Part topics"}</button>
          <button type="button" class="q-btn-ghost q-btn-danger" data-action="remove-part">Remove</button>
        </div>
      </div>
      <div class="q-part-grid">
        <label class="q-field q-part-label-field"><span class="q-label">Label</span><input class="q-input" data-part-field="label" type="text" maxlength="40" placeholder="a" value="${esc(part.label || "")}"></label>
        <div class="q-field q-part-text-field"><span class="q-label">Part text</span><div class="q-md-editor q-md-small" data-part-editor="text"></div></div>
        <label class="q-field q-part-marks-field"><span class="q-label">Marks</span><input class="q-input" data-part-field="marks" type="number" min="0" step="0.5" placeholder="2" value="${part.marks == null ? "" : esc(part.marks)}"></label>
        <div class="q-field q-field-wide"><span class="q-label">Part mark scheme</span><div class="q-md-editor q-md-small" data-part-editor="markScheme"></div></div>
      </div>
      <div class="q-part-topics" data-part-topics ${topicIds.length ? "" : "hidden"} style="margin-top:8px;">
        <span class="q-label">Part topics (optional)</span>
        ${topicChecklist}
      </div>
    </div>`;
  }

  function mountPartEditors(partEl, part = {}) {
    const partId = partEl?.dataset?.partId;
    if (!partId) return;
    const textHost = partEl.querySelector('[data-part-editor="text"]');
    const schemeHost = partEl.querySelector('[data-part-editor="markScheme"]');
    const entry = {
      text: makeMarkdownEditor(textHost, part.text || "", { compact: true, placeholder: "Part question..." }),
      markScheme: makeMarkdownEditor(schemeHost, part.markScheme || "", { compact: true, placeholder: "Part mark scheme..." })
    };
    partEditors.set(partId, entry);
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
    if (count >= MAX_QUESTION_PARTS) { setStatus(`You can add up to ${MAX_QUESTION_PARTS} parts.`, "error"); return; }
    const wrapper = document.createElement("div");
    wrapper.innerHTML = partMarkup(part, count);
    const node = wrapper.firstElementChild;
    el.parts.appendChild(node);
    mountPartEditors(node, part);
    syncMarksState();
  }

  function readParts() {
    if (!el.parts) return [];
    return Array.from(el.parts.querySelectorAll(".q-part")).map((node) => {
      const get = (field) => node.querySelector(`[data-part-field="${field}"]`);
      const partId = node.dataset.partId || uid("part");
      const editors = partEditors.get(partId) || {};
      return {
        id: partId,
        label: get("label")?.value || "",
        text: editorMarkdown(editors.text),
        marks: get("marks")?.value || "",
        markScheme: editorMarkdown(editors.markScheme),
        topicIds: normalizeTopicIds(Array.from(node.querySelectorAll("input[type='checkbox'][data-part-topic-id]:checked")).map((i) => i.dataset.partTopicId), { max: MAX_LINKED_TOPIC_IDS })
      };
    });
  }

  function syncMarksState() {
    const parts = readParts();
    const hasParts = parts.length > 0;
    if (el.marks) {
      el.marks.disabled = hasParts;
      if (hasParts) {
        const total = parts.reduce((acc, p) => { const n = Number(p.marks); return acc + (Number.isFinite(n) && n > 0 ? n : 0); }, 0);
        el.marks.value = total ? String(Math.round(total * 1000) / 1000) : "";
        el.marks.placeholder = "Auto (sum of parts)";
      } else {
        el.marks.placeholder = "e.g. 4";
      }
    }
  }

  function clearAttemptPanel() {
    if (attemptTimerId) { clearInterval(attemptTimerId); attemptTimerId = null; }
    destroyAttemptEditors();
    state.activeAttempt = null;
  }

  function resetQuestionForm() {
    state.editingQuestionId = "";
    if (el.formTitle) el.formTitle.textContent = "Add question";
    if (el.saveBtn) { el.saveBtn.textContent = "Save question"; el.saveBtn.hidden = false; }
    if (el.logPastBtn) el.logPastBtn.hidden = false;
    if (el.startColdBtn) el.startColdBtn.hidden = false;
    if (el.cancelEditBtn) el.cancelEditBtn.hidden = true;
    if (el.editHint) el.editHint.textContent = "";
    el.form?.reset();
    clearNewPaperForm();
    syncPaperSelect("");
    if (el.parts) el.parts.innerHTML = "";
    destroyAllPartEditors();
    setEditorMarkdown(questionTextEditor, "");
    setEditorMarkdown(questionMarkSchemeEditor, "");
    renderTopicChecklist(el.topicList, el.topicEmpty, []);
    syncMarksState();
    setStatus("");
  }

  function startEditQuestion(question) {
    state.editingQuestionId = String(question.id);
    if (el.formTitle) el.formTitle.textContent = "Edit question";
    if (el.saveBtn) { el.saveBtn.textContent = "Update question"; el.saveBtn.hidden = false; }
    if (el.logPastBtn) el.logPastBtn.hidden = true;
    if (el.startColdBtn) el.startColdBtn.hidden = true;
    if (el.cancelEditBtn) el.cancelEditBtn.hidden = false;
    if (el.editHint) el.editHint.textContent = `Editing: ${questionDisplayTitle(question)}`;
    syncPaperSelect(question.paperId || "");
    clearNewPaperForm();
    setEditorMarkdown(questionTextEditor, question.text || "");
    setEditorMarkdown(questionMarkSchemeEditor, question.markScheme || "");
    if (el.marks) el.marks.value = question.marks == null ? "" : String(question.marks);
    if (el.source) el.source.value = question.source || "";
    renderTopicChecklist(el.topicList, el.topicEmpty, question.topicIds || []);
    if (el.parts) el.parts.innerHTML = "";
    destroyAllPartEditors();
    (Array.isArray(question.parts) ? question.parts : []).forEach((part, index) => addPart(part));
    renumberParts();
    syncMarksState();
    el.form?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  async function reload() {
    const [questions, papers, topics, subjects, attempts] = await Promise.all([
      getAllExamQuestions(),
      getAllExamPapers(),
      typeof getAllTopics === "function" ? getAllTopics() : Promise.resolve([]),
      typeof getSubjects === "function" ? getSubjects() : Promise.resolve([]),
      typeof getAllExamAttempts === "function" ? getAllExamAttempts() : Promise.resolve([])
    ]);
    state.questions = Array.isArray(questions) ? questions : [];
    state.papers = Array.isArray(papers) ? papers : [];
    state.topics = Array.isArray(topics) ? topics : [];
    state.subjects = Array.isArray(subjects) ? subjects : [];
    state.attempts = Array.isArray(attempts) ? attempts : [];
  }

  function fmtDuration(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const s = total % 60;
    const m = Math.floor(total / 60) % 60;
    const h = Math.floor(total / 3600);
    const pad = (n) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }

  function renderMeta() {
    if (!el.meta) return;
    const total = state.questions.length;
    const archived = state.questions.filter((q) => q.archivedAt).length;
    const unseen = state.questions.filter((q) => !q.archivedAt && q.priorExposure !== "seen").length;
    el.meta.textContent = `${total} question${total === 1 ? "" : "s"}${archived ? ` · ${archived} archived` : ""} · ${unseen} unseen`;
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

  function questionById(id) { return state.questions.find((q) => String(q.id) === String(id)) || null; }
  function paperById(id) { return state.papers.find((p) => String(p.id) === String(id)) || null; }

  function renderMarkSchemesMarkup(question, prefix) {
    const parts = Array.isArray(question.parts) ? question.parts : [];
    const questionScheme = String(question.markScheme || "").trim();
    const partSchemes = parts
      .map((part, index) => ({ part, index, markScheme: String(part.markScheme || "").trim() }))
      .filter((entry) => entry.markScheme);
    if (!questionScheme && !partSchemes.length) return `<div class="q-muted">No mark scheme recorded.</div>`;
    return `${questionScheme ? `<div class="q-rendered" data-md-render="${prefix}-question-scheme"></div>` : ""}
      ${partSchemes.map(({ part, index }) => `<div class="q-scheme-part">
        <div class="q-label">${esc(part.label || "Part")}</div>
        <div class="q-rendered" data-md-render="${prefix}-part-scheme" data-part-index="${index}"></div>
      </div>`).join("")}`;
  }

  function renderAttemptHistory(question, { hideScheme = false } = {}) {
    const list = attemptsForQuestion(state.attempts, question.id);
    if (!list.length) return `<div class="q-muted" style="margin-top:8px;">No attempts yet.</div>`;
    return `<details class="q-details q-attempt-history">
      <summary>Attempts (${list.length})</summary>
      <div style="margin-top:8px;">
        ${list.map((attempt) => {
          const isCold = isColdFirstAttempt(question, attempt, state.attempts);
          const answer = String(attempt.answer || "").trim();
          return `<div class="q-attempt-item" data-attempt-id="${esc(attempt.id)}">
            <div class="q-attempt-head">
              <div class="q-attempt-meta">
                <span class="q-badge ${isCold ? "q-badge-cold" : "q-badge-seen"}">${isCold ? "Cold first attempt" : "Seen"}</span>
                <span class="q-badge">${esc(attemptDisplayMarks(attempt))}</span>
                <span class="q-muted">${esc(formatAttemptDate(attempt.attemptedAt || attempt.createdAt))}</span>
              </div>
              <button type="button" class="q-btn-ghost" data-action="edit-attempt-marks" data-attempt-id="${esc(attempt.id)}">Edit marks</button>
            </div>
            ${answer ? `<div class="q-rendered" data-md-render="attempt-answer">${esc(answer)}</div>` : `<div class="q-muted" style="margin-top:6px;">No answer recorded.</div>`}
            ${hideScheme ? "" : `<details class="q-details"><summary>Mark scheme</summary>${renderMarkSchemesMarkup(question, "attempt")}</details>`}
          </div>`;
        }).join("")}
      </div>
    </details>`;
  }

  function renderAttemptPanel(question) {
    const panel = state.activeAttempt;
    if (!panel || String(panel.questionId) !== String(question.id)) return "";
    const attempts = attemptsForQuestion(state.attempts, question.id);
    const isLogPast = panel.mode === "logPast";
    const isEditMarks = panel.mode === "editMarks";
    const attempt = isEditMarks ? attempts.find((a) => String(a.id) === String(panel.attemptId)) : null;
    if (isEditMarks && !attempt) return "";

    const heading = isLogPast ? "Log past session"
      : isEditMarks ? "Edit marks"
      : (panel.revealed ? "Self-mark attempt" : (needsColdFlow(question, attempts) || panel.wasCold ? "Cold session" : "Practice attempt"));

    let body = "";
    if (isLogPast) {
      body = `
        <div class="q-form-grid">
          <label class="q-field"><span class="q-label">Attempt date</span><input id="attemptDateInput" class="q-input" type="date" value="${esc(todayLocalDateKey())}"></label>
          <div class="q-field"><span class="q-label">Question marks</span><div class="q-muted" style="padding:10px 0;">${esc(marksLabel(question))}</div></div>
        </div>
        <div class="q-field q-field-wide" style="margin-top:8px;"><span class="q-label">Answer (optional, Markdown)</span><div id="attemptAnswerEditor" class="q-md-editor q-md-small"></div></div>
        ${renderMarkInputs(question, null)}
      `;
    } else if (isEditMarks) {
      body = `
        <div class="q-muted" style="margin-bottom:8px;">Editing the same attempt. No new attempt will be created.</div>
        ${renderMarkInputs(question, attempt)}
      `;
    } else if (!panel.revealed) {
      const timerHtml = (panel.mode === "cold") ? `<div>Time left: <span id="attemptTimerDisplay" class="q-timer"></span></div>` : `<div class="q-muted">No enforced countdown. Take your time, then finish to self-mark.</div>`;
      body = `
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
          ${timerHtml}
          <div class="q-muted">Marks: ${esc(String(question.marks || 0))} (${esc(String(question.marks || 0))} min for cold session)</div>
        </div>
        <div id="attemptTimeUpNotice" class="q-status error" style="display:none;margin-top:0;margin-bottom:8px;">Time’s up. You can keep writing, then finish when you’re ready.</div>
        <div class="q-field q-field-wide"><span class="q-label">Your answer</span><div id="attemptAnswerEditor" class="q-md-editor q-md-small"></div></div>
      `;
    } else {
      body = `
        <div class="q-muted" style="margin-bottom:8px;">Mark scheme revealed. Self-mark below (blank = unmarked).</div>
        <details class="q-details" open><summary>Mark scheme</summary>${renderMarkSchemesMarkup(question, "panel")}</details>
        ${(question.parts || []).length ? `<details class="q-details"><summary>Question / parts</summary>${renderQuestionPartsReference(question)}</details>` : ""}
        ${renderMarkInputs(question, null)}
      `;
    }

    const actions = isLogPast ? `
      <button type="button" class="q-btn-primary" data-action="save-log-past">Save attempt</button>
      <button type="button" class="q-btn-ghost" data-action="cancel-attempt">Cancel</button>`
      : isEditMarks ? `
      <button type="button" class="q-btn-primary" data-action="save-edit-marks">Save marks</button>
      <button type="button" class="q-btn-ghost" data-action="cancel-attempt">Cancel</button>`
      : !panel.revealed ? `
      <button type="button" class="q-btn-primary" data-action="finish-attempt">Finish & reveal mark scheme</button>
      <button type="button" class="q-btn-ghost" data-action="cancel-attempt">Cancel</button>`
      : `
      <button type="button" class="q-btn-primary" data-action="save-attempt-marks">Save attempt</button>
      <button type="button" class="q-btn-ghost" data-action="cancel-attempt">Cancel</button>`;

    return `<div class="q-attempt-panel" data-attempt-panel="${esc(question.id)}">
      <h4>${esc(heading)}</h4>
      ${body}
      <div class="q-form-actions">${actions}</div>
      <div id="attemptPanelStatus" class="q-status" aria-live="polite"></div>
    </div>`;
  }

  function renderQuestionPartsReference(question) {
    const parts = Array.isArray(question.parts) ? question.parts : [];
    if (!parts.length) return "";
    return `<div class="q-parts-display">${parts.map((part) => `<div class="q-part-display">
      <div class="q-part-display-head"><span class="q-part-label">${esc(part.label || "Part")}</span><span class="q-badge">${esc(String(part.marks || 0))} marks</span></div>
      <div class="q-rendered" data-md-render="part-text"></div>
    </div>`).join("")}</div>`;
  }

  function renderMarkInputs(question, attempt) {
    const currentParts = Array.isArray(question.parts) ? question.parts : [];
    const snapshotParts = Array.isArray(attempt?.partResults) && attempt.partResults.length
      ? attempt.partResults
      : null;
    // Existing attempts only ever show their own snapshot structure.
    const parts = snapshotParts
      ? snapshotParts.map((part) => ({
          id: part.partId,
          label: part.label,
          marks: part.availableMarks,
          awardedMarks: part.awardedMarks
        }))
      : (attempt ? [] : currentParts);
    if (parts.length) {
      return `<div class="q-parts-display" style="margin-top:8px;">
        <div class="q-label">Part marks (blank = unmarked)</div>
        ${parts.map((part) => {
          const val = part.awardedMarks != null ? String(part.awardedMarks) : "";
          return `<label class="q-field" style="max-width:260px;"><span class="q-label">${esc(part.label || "Part")} (${esc(String(part.marks))} marks)</span>
            <input class="q-input q-mark-input" type="number" min="0" max="${esc(String(part.marks))}" step="0.5" data-attempt-part-mark="${esc(part.id)}" value="${esc(val)}" placeholder="blank"></label>`;
        }).join("")}
      </div>`;
    }
    const val = attempt && attempt.awardedMarks != null ? String(attempt.awardedMarks) : "";
    const maxMarks = attempt ? attempt.availableMarks : (question.marks || 0);
    return `<label class="q-field" style="max-width:260px;margin-top:8px;"><span class="q-label">Awarded marks (blank = unmarked)</span>
      <input id="attemptAwardedMarks" class="q-input q-mark-input" type="number" min="0" max="${esc(String(maxMarks || 0))}" step="0.5" value="${esc(val)}" placeholder="blank"></label>`;
  }

  function renderQuestion(question) {
    const archived = !!question.archivedAt;
    const exposure = normalizePriorExposure(question.priorExposure);
    const chips = topicChips(question.topicIds);
    const parts = Array.isArray(question.parts) ? question.parts : [];
    const hideSchemeForAttempt = state.activeAttempt
      && String(state.activeAttempt.questionId) === String(question.id)
      && !state.activeAttempt.revealed
      && (state.activeAttempt.mode === "cold" || state.activeAttempt.mode === "practice");
    const metaBits = [
      `<span class="q-badge ${exposure === "seen" ? "q-badge-seen" : "q-badge-unseen"}">${exposure === "seen" ? "Seen before" : "Unseen"}</span>`,
      `<span class="q-badge">${esc(marksLabel(question))}</span>`
    ];
    metaBits.push(subjectChips(question));
    if (parts.length) metaBits.push(`<span class="q-badge">${esc(parts.length)} part${parts.length === 1 ? "" : "s"}</span>`);
    if (archived) metaBits.push(`<span class="q-badge q-badge-archived">Archived</span>`);
    if (question.source) metaBits.push(`<span class="q-badge">Source: ${esc(question.source)}</span>`);

    const partsHtml = parts.length ? `<div class="q-parts-display">${parts.map((part) => {
      const pLabel = part.label || "Part";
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
        <div class="q-rendered" data-md-render="part-text"></div>
        ${pScheme && !hideSchemeForAttempt ? `<details class="q-details"><summary>Part mark scheme</summary><div class="q-rendered" data-md-render="part-scheme"></div></details>` : ""}
      </div>`;
    }).join("")}</div>` : "";

    const markScheme = String(question.markScheme || "").trim();
    return `<article class="q-row${archived ? " archived" : ""}" data-question-id="${esc(question.id)}">
      <div class="q-row-top">
        <div class="q-row-main">
          <div class="q-row-title q-rendered" data-md-render="question-text"></div>
          <div class="q-row-meta">${metaBits.join("")}${chips}</div>
        </div>
        <div class="q-row-actions">
          <button type="button" class="q-btn-ghost" data-action="attempt-question">Attempt</button>
          <button type="button" class="q-btn-ghost" data-action="log-past-question">Log past</button>
          <button type="button" class="q-btn-ghost" data-action="edit-question">Edit</button>
          <button type="button" class="q-btn-ghost" data-action="toggle-archive-question">${archived ? "Restore" : "Archive"}</button>
          <button type="button" class="q-btn-ghost q-btn-danger" data-action="delete-question">Delete</button>
        </div>
      </div>
      ${partsHtml}
      ${markScheme && !hideSchemeForAttempt ? `<details class="q-details"><summary>Mark scheme</summary><div class="q-rendered" data-md-render="markscheme"></div></details>` : ""}
      ${renderAttemptHistory(question, { hideScheme: hideSchemeForAttempt })}
      ${renderAttemptPanel(question)}
    </article>`;
  }

  function mountRenderedMarkdown() {
    if (!el.list) return;
    for (const row of el.list.querySelectorAll("[data-question-id]")) {
      const q = questionById(row.dataset.questionId);
      if (!q) continue;
      const qText = row.querySelector('[data-md-render="question-text"]');
      if (qText) injectRendered(qText, q.text || questionDisplayTitle(q));

      // Main row mark scheme (exclude attempt panel)
      const mainScheme = Array.from(row.querySelectorAll('[data-md-render="markscheme"]')).find((n) => !n.closest("[data-attempt-panel]"));
      if (mainScheme) injectRendered(mainScheme, q.markScheme || "");

      // Main row part displays (exclude attempt panel / attempt history)
      const mainPartDisplays = Array.from(row.querySelectorAll(".q-part-display")).filter((n) => !n.closest("[data-attempt-panel]"));
      (q.parts || []).forEach((part, idx) => {
        const host = mainPartDisplays[idx];
        if (!host) return;
        const t = host.querySelector('[data-md-render="part-text"]');
        if (t) injectRendered(t, part.text || "");
        const s = host.querySelector('[data-md-render="part-scheme"]');
        if (s) injectRendered(s, part.markScheme || "");
      });

      // Attempt answers and their mark scheme reference
      row.querySelectorAll('.q-attempt-item[data-attempt-id]').forEach((node) => {
        const attemptId = node.dataset.attemptId;
        const attempt = state.attempts.find((a) => String(a.id) === String(attemptId));
        const answerHost = node.querySelector('[data-md-render="attempt-answer"]');
        if (attempt && answerHost) injectRendered(answerHost, attempt.answer || "");
        injectMarkSchemes(node, q, "attempt");
      });

      // Active attempt panel rendered markdown
      const panel = row.querySelector("[data-attempt-panel]");
      if (panel && state.activeAttempt && String(state.activeAttempt.questionId) === String(q.id)) {
        injectMarkSchemes(panel, q, "panel");
        const refParts = Array.from(panel.querySelectorAll(".q-part-display"));
        (q.parts || []).forEach((part, idx) => {
          const host = refParts[idx];
          const t = host?.querySelector('[data-md-render="part-text"]');
          if (t) injectRendered(t, part.text || "");
        });
      }
    }
  }

  function renderPaperGroups(filtered) {
    const groups = groupQuestionsByPaper(filtered, state.papers);
    if (!groups.length) {
      const hasAny = state.questions.length > 0;
      el.list.innerHTML = `<div class="q-empty"><p style="margin:0 0 6px;font-weight:600;color:var(--text-main);">${hasAny ? "No questions match these filters." : "No exam questions yet."}</p><p style="margin:0;">${hasAny ? "Try clearing a filter or showing archived questions." : "Add your first question above. It stays local to this device for now."}</p></div>`;
      return;
    }
    el.list.innerHTML = groups.map((group) => {
      const isPaper = !!group.paper;
      const paper = group.paper;
      const editing = isPaper && state.editingPaperId === paper.id;
      const editForm = editing ? `
        <div class="q-paper-inline" style="margin:8px 0 10px;">
          <div class="q-form-grid">
            <label class="q-field"><span class="q-label">Exam board</span><input id="editPaperBoard" class="q-input" type="text" maxlength="120" value="${esc(paper.examBoard || "")}"></label>
            <label class="q-field"><span class="q-label">Qualification</span><input id="editPaperQualification" class="q-input" type="text" maxlength="120" value="${esc(paper.qualification || "")}"></label>
            <label class="q-field"><span class="q-label">Year</span><input id="editPaperYear" class="q-input" type="number" min="1900" max="2100" step="1" value="${paper.year != null ? esc(paper.year) : ""}"></label>
            <label class="q-field"><span class="q-label">Series</span><input id="editPaperSeries" class="q-input" type="text" maxlength="120" value="${esc(paper.series || "")}"></label>
            <label class="q-field"><span class="q-label">Paper</span><input id="editPaperName" class="q-input" type="text" maxlength="120" value="${esc(paper.paper || "")}"></label>
            <label class="q-field"><span class="q-label">Paper code</span><input id="editPaperCode" class="q-input" type="text" maxlength="120" value="${esc(paper.paperCode || "")}"></label>
            <label class="q-field q-field-wide"><span class="q-label">Paper source (optional)</span><input id="editPaperSource" class="q-input" type="text" maxlength="500" value="${esc(paper.source || "")}"></label>
          </div>
          <div class="q-form-actions">
            <button type="button" class="q-btn-primary" data-action="save-paper-edit" data-paper-id="${esc(paper.id)}">Save paper</button>
            <button type="button" class="q-btn-ghost" data-action="cancel-paper-edit">Cancel</button>
          </div>
        </div>` : "";
      return `<section class="q-group">
        <h3 class="q-group-title">
          <span>${esc(group.label)}</span>
          <span class="q-group-count">${group.questions.length}</span>
          ${isPaper ? `<span class="q-group-actions">
            <button type="button" class="q-btn-ghost" data-action="edit-paper" data-paper-id="${esc(paper.id)}">Edit</button>
            <button type="button" class="q-btn-ghost q-btn-danger" data-action="delete-paper" data-paper-id="${esc(paper.id)}">Delete</button>
          </span>` : ""}
        </h3>
        ${editForm}
        <div class="q-list">${group.questions.map(renderQuestion).join("")}</div>
      </section>`;
    }).join("");
  }

  function render() {
    if (!el.list) return;
    renderMeta();
    syncPaperSelect(el.paperSelect?.value || "");
    // filters
    const paperFilterVal = state.filters.paperId || "";
    if (el.paperFilter) {
      const opts = ['<option value="">All papers</option>', '<option value="__none__">No paper</option>'];
      for (const paper of sortExamPapers(state.papers)) opts.push(`<option value="${esc(paper.id)}">${esc(paperLabel(paper))}</option>`);
      el.paperFilter.innerHTML = opts.join("");
      el.paperFilter.value = Array.from(el.paperFilter.options).some((o) => o.value === paperFilterVal) ? paperFilterVal : "";
      state.filters.paperId = el.paperFilter.value;
    }
    if (el.topicFilter) {
      const topicVal = state.filters.topicId || "";
      const opts = ['<option value="">All topics</option>'];
      for (const topic of state.topics || []) opts.push(`<option value="${esc(topic.id)}">${esc(topic.title || "Untitled topic")}</option>`);
      el.topicFilter.innerHTML = opts.join("");
      if (Array.from(el.topicFilter.options).some((o) => o.value === topicVal)) el.topicFilter.value = topicVal; else { el.topicFilter.value = ""; state.filters.topicId = ""; }
    }
    renderTopicChecklist(el.topicList, el.topicEmpty, selectedTopicIds(el.topicList));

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
    renderPaperGroups(filtered);
    mountRenderedMarkdown();
    mountActiveAttemptPanel();
  }

  function getAttemptPanelEl(questionId) {
    return el.list?.querySelector(`[data-attempt-panel="${CSS.escape(String(questionId))}"]`) || null;
  }

  function stopAttemptTimer() {
    if (attemptTimerId) { clearInterval(attemptTimerId); attemptTimerId = null; }
  }

  function updateAttemptTimer() {
    const panel = state.activeAttempt;
    if (!panel || panel.mode !== "cold" || panel.revealed) return;
    const display = getAttemptPanelEl(panel.questionId)?.querySelector("#attemptTimerDisplay");
    if (!display) return;
    const remaining = (panel.deadlineAt || 0) - Date.now();
    if (remaining <= 0) {
      display.textContent = "0:00";
      display.classList.add("timeup");
      panel.timeUp = true;
      const notice = getAttemptPanelEl(panel.questionId)?.querySelector("#attemptTimeUpNotice");
      if (notice) notice.style.display = "block";
      stopAttemptTimer();
      return;
    }
    display.textContent = fmtDuration(remaining);
    display.classList.remove("timeup");
  }

  function mountActiveAttemptPanel() {
    const panel = state.activeAttempt;
    if (!panel) return;
    const hostPanel = getAttemptPanelEl(panel.questionId);
    if (!hostPanel) {
      if (panel.mode === "cold" && !panel.revealed) stopAttemptTimer();
      return;
    }
    // mount answer editor if present and not mounted
    const answerHost = hostPanel.querySelector("#attemptAnswerEditor");
    if (answerHost && !attemptEditors.has(`answer:${panel.questionId}:${panel.mode}:${panel.attemptId || ""}`)) {
      // clear any old attempt editors for other panels
      destroyAttemptEditors();
      const existing = panel.mode === "editMarks" ? state.attempts.find((a) => String(a.id) === String(panel.attemptId)) : null;
      const initial = panel.answerDraft != null ? panel.answerDraft : (existing?.answer || "");
      const ed = makeMarkdownEditor(answerHost, initial, { compact: true, placeholder: "Write your answer..." });
      attemptEditors.set(`answer:${panel.questionId}:${panel.mode}:${panel.attemptId || ""}`, ed);
    } else if (answerHost && attemptEditors.size === 0) {
      // shouldn't happen
    }

    if (panel.mode === "cold" && !panel.revealed) {
      stopAttemptTimer();
      updateAttemptTimer();
      if (!panel.timeUp) attemptTimerId = setInterval(updateAttemptTimer, 500);
      else updateAttemptTimer();
    }
  }

  function openAttemptPanel(questionId, mode, options = {}) {
    stopAttemptTimer();
    destroyAttemptEditors();
    const question = questionById(questionId);
    if (!question) return;
    const now = Date.now();
    if (mode === "logPast") {
      state.activeAttempt = { questionId, mode: "logPast" };
    } else if (mode === "editMarks") {
      state.activeAttempt = { questionId, mode: "editMarks", attemptId: options.attemptId };
    } else if (mode === "cold") {
      const mins = Math.max(1, Number(question.marks) || 1);
      state.activeAttempt = { questionId, mode: "cold", wasCold: true, startedAt: now, answeredAt: null, deadlineAt: now + mins * 60 * 1000, timeUp: false, revealed: false, answerDraft: "" };
    } else { // practice
      state.activeAttempt = { questionId, mode: "practice", wasCold: false, startedAt: now, answeredAt: null, revealed: false, answerDraft: "" };
    }
    render();
  }

  function getActiveAnswerMarkdown() {
    const panel = state.activeAttempt;
    if (!panel) return "";
    const ed = attemptEditors.get(`answer:${panel.questionId}:${panel.mode}:${panel.attemptId || ""}`);
    return editorMarkdown(ed);
  }

  function panelStatus(message, kind = "") {
    const panel = state.activeAttempt;
    const host = panel ? getAttemptPanelEl(panel.questionId) : null;
    const node = host?.querySelector("#attemptPanelStatus");
    if (!node) { setStatus(message, kind); return; }
    node.textContent = message || "";
    node.className = `q-status${kind ? ` ${kind}` : ""}`;
  }

  function collectPartMarkInputs(parts, host) {
    const list = Array.isArray(parts) ? parts : [];
    if (!list.length) return null;
    return list.map((part) => {
      const partId = String(part.partId ?? part.id ?? "");
      const input = host?.querySelector(`[data-attempt-part-mark="${CSS.escape(partId)}"]`);
      return {
        partId,
        label: part.label || "",
        availableMarks: part.availableMarks ?? part.marks,
        awardedMarks: input ? input.value : ""
      };
    });
  }

  function questionPartSnapshots(question) {
    return (Array.isArray(question?.parts) ? question.parts : []).map((part) => ({
      partId: part.id,
      label: part.label || "",
      availableMarks: part.marks
    }));
  }

  function validateAttemptRecord(question, payload, existingAttempt = null) {
    const base = existingAttempt ? { ...existingAttempt } : {};
    const record = {
      ...base,
      ...payload,
      id: existingAttempt?.id || payload.id,
      type: "examAttempt",
      questionId: question.id,
      availableMarks: existingAttempt?.availableMarks ?? payload.availableMarks ?? question.marks,
      createdAt: existingAttempt?.createdAt || payload.createdAt || Date.now(),
      updatedAt: Date.now()
    };
    if (!Array.isArray(record.partResults)) record.partResults = existingAttempt?.partResults || [];
    // Existing attempts validate against their own snapshots, not the current question.
    return validateExamAttempt(record, existingAttempt ? {} : { question });
  }

  function localDateToTimestamp(dateStr) {
    const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return Date.now();
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
    return Number.isNaN(d.getTime()) ? Date.now() : d.getTime();
  }

  async function handleAttemptAction(action, btn) {
    const panel = state.activeAttempt;
    const question = panel ? questionById(panel.questionId) : null;
    if (!panel || !question) return;
    const host = getAttemptPanelEl(question.id);

    try {
      if (action === "cancel-attempt") {
        clearAttemptPanel();
        render();
        return;
      }

      if (action === "finish-attempt") {
        panel.answerDraft = getActiveAnswerMarkdown();
        panel.answeredAt = Date.now();
        panel.revealed = true;
        stopAttemptTimer();
        render();
        return;
      }

      if (action === "save-log-past") {
        const dateVal = host?.querySelector("#attemptDateInput")?.value || "";
        const answer = getActiveAnswerMarkdown();
        const partResults = collectPartMarkInputs(questionPartSnapshots(question), host);
        const awardedInput = host?.querySelector("#attemptAwardedMarks");
        const awardedMarks = partResults ? undefined : (awardedInput ? awardedInput.value : "");
        const now = Date.now();
        const payload = {
          questionId: question.id,
          availableMarks: question.marks,
          answer,
          attemptedAt: localDateToTimestamp(dateVal),
          startedAt: null,
          answeredAt: null,
          markedAt: now,
          createdAt: now,
          updatedAt: now
        };
        if (partResults) payload.partResults = partResults;
        else payload.awardedMarks = awardedMarks;
        const validated = validateAttemptRecord(question, payload);
        if (!validated.ok) { panelStatus(validated.error, "error"); return; }

        // Flip question to seen only after the attempt input validates.
        if (normalizePriorExposure(question.priorExposure) !== "seen") {
          await addExamQuestion(normalizeExamQuestion({ ...question, priorExposure: "seen", updatedAt: Date.now() }));
        }
        await addExamAttempt(validated.value);
        clearAttemptPanel();
        await reload();
        render();
        setStatus("Past session logged.", "success");
        return;
      }

      if (action === "save-attempt-marks") {
        const answer = panel.answerDraft != null ? panel.answerDraft : getActiveAnswerMarkdown();
        const partResults = collectPartMarkInputs(questionPartSnapshots(question), host);
        const awardedInput = host?.querySelector("#attemptAwardedMarks");
        const awardedMarks = partResults ? undefined : (awardedInput ? awardedInput.value : "");
        const now = Date.now();
        const payload = {
          questionId: question.id,
          availableMarks: question.marks,
          answer,
          attemptedAt: panel.startedAt || now,
          startedAt: panel.startedAt || null,
          answeredAt: panel.answeredAt || now,
          markedAt: now,
          createdAt: now,
          updatedAt: now
        };
        if (partResults) payload.partResults = partResults;
        else payload.awardedMarks = awardedMarks;
        const validated = validateAttemptRecord(question, payload);
        if (!validated.ok) { panelStatus(validated.error, "error"); return; }
        await addExamAttempt(validated.value);
        clearAttemptPanel();
        await reload();
        render();
        setStatus("Attempt saved.", "success");
        return;
      }

      if (action === "save-edit-marks") {
        const existing = state.attempts.find((a) => String(a.id) === String(panel.attemptId));
        if (!existing) { panelStatus("Attempt not found.", "error"); return; }
        const snapshotParts = Array.isArray(existing.partResults) ? existing.partResults : [];
        const partResults = snapshotParts.length ? collectPartMarkInputs(snapshotParts, host) : null;
        const awardedInput = host?.querySelector("#attemptAwardedMarks");
        const awardedMarks = partResults ? undefined : (awardedInput ? awardedInput.value : "");
        const now = Date.now();
        const payload = {
          ...existing,
          partResults: partResults || existing.partResults || [],
          markedAt: now,
          updatedAt: now
        };
        if (!partResults) payload.awardedMarks = awardedMarks;
        // Keep the same id/question/date/timestamps/answer/snapshots.
        payload.id = existing.id;
        payload.questionId = existing.questionId;
        payload.createdAt = existing.createdAt;
        payload.attemptedAt = existing.attemptedAt;
        payload.startedAt = existing.startedAt;
        payload.answeredAt = existing.answeredAt;
        payload.answer = existing.answer;
        payload.availableMarks = existing.availableMarks;
        const validated = validateAttemptRecord(question, payload, existing);
        if (!validated.ok) { panelStatus(validated.error, "error"); return; }
        await addExamAttempt(validated.value);
        clearAttemptPanel();
        await reload();
        render();
        setStatus("Marks updated.", "success");
        return;
      }
    } catch (err) {
      console.warn("[questions] attempt action failed", err);
      panelStatus(err?.message || "Could not save attempt.", "error");
    }
  }

  async function saveQuestionFromForm({ mode = "save" } = {}) {
    const existing = state.editingQuestionId ? questionById(state.editingQuestionId) : null;
    const selectedPaper = el.paperSelect?.value || "";
    const creatingPaper = selectedPaper === NEW_PAPER_VALUE;
    const initialPaperId = creatingPaper ? "" : selectedPaper;

    const payload = {
      ...(existing || {}),
      id: existing?.id,
      type: "examQuestion",
      text: editorMarkdown(questionTextEditor),
      marks: el.marks?.value || "",
      markScheme: editorMarkdown(questionMarkSchemeEditor),
      parts: readParts(),
      topicIds: selectedTopicIds(el.topicList),
      priorExposure: existing ? normalizePriorExposure(existing.priorExposure) : "unseen",
      paperId: initialPaperId,
      source: el.source?.value || "",
      createdAt: existing?.createdAt || Date.now(),
      updatedAt: Date.now(),
      archivedAt: existing?.archivedAt ?? null
    };

    if (mode === "logPast" || mode === "startCold") {
      if (existing) { setStatus("Use the row actions to attempt an existing question.", "error"); return null; }
      payload.priorExposure = mode === "logPast" ? "seen" : "unseen";
    }

    const validation = validateExamQuestion(payload);
    if (!validation.ok) { setStatus(validation.error, "error"); return null; }

    try {
      let paperToKeep = initialPaperId;
      if (creatingPaper) {
        const paperResult = await ensurePaperForSave();
        if (paperResult.error) { setStatus(paperResult.error, "error"); return null; }
        paperToKeep = paperResult.paperId || "";
      }
      const saved = await addExamQuestion({ ...validation.value, paperId: paperToKeep });
      await reload();
      const savedQuestion = questionById(saved.id) || saved;
      resetQuestionForm();
      syncPaperSelect(paperToKeep);
      if (el.paperSelect) el.paperSelect.value = paperToKeep;
      render();
      if (mode === "logPast") {
        setStatus("Question saved. Log the past session below.", "success");
        openAttemptPanel(savedQuestion.id, "logPast");
      } else if (mode === "startCold") {
        setStatus("Question saved. Cold session started.", "success");
        openAttemptPanel(savedQuestion.id, "cold");
      } else {
        setStatus(existing ? "Question updated." : "Question saved.", "success");
        if (!existing && paperToKeep && el.paperSelect) el.paperSelect.value = paperToKeep;
      }
      return savedQuestion;
    } catch (err) {
      console.warn("[questions] save failed", err);
      setStatus(err?.message || "Could not save question.", "error");
      return null;
    }
  }

  function bindEvents() {
    el.form.addEventListener("submit", async (event) => { event.preventDefault(); await saveQuestionFromForm({ mode: "save" }); });
    el.logPastBtn?.addEventListener("click", async () => { await saveQuestionFromForm({ mode: "logPast" }); });
    el.startColdBtn?.addEventListener("click", async () => { await saveQuestionFromForm({ mode: "startCold" }); });
    el.cancelEditBtn?.addEventListener("click", () => { resetQuestionForm(); render(); });
    el.addPartBtn?.addEventListener("click", () => { addPart({ id: uid("part"), label: "", text: "", marks: "", markScheme: "", topicIds: [] }); });
    el.paperSelect?.addEventListener("change", () => { syncNewPaperFields(); });
    el.importPapersBtn?.addEventListener("click", importPapersFromPastPapers);

    el.parts?.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-action]");
      if (!btn) return;
      const partEl = btn.closest(".q-part");
      if (!partEl) return;
      const action = btn.dataset.action;
      if (action === "remove-part") {
        const partId = partEl.dataset.partId;
        const editors = partEditors.get(partId);
        if (editors) { destroyEditor(editors.text); destroyEditor(editors.markScheme); partEditors.delete(partId); }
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

    el.search?.addEventListener("input", () => { state.filters.search = el.search.value || ""; render(); });
    el.topicFilter?.addEventListener("change", () => { state.filters.topicId = el.topicFilter.value || ""; render(); });
    el.paperFilter?.addEventListener("change", () => { state.filters.paperId = el.paperFilter.value || ""; render(); });
    el.exposureFilter?.addEventListener("change", () => { state.filters.exposure = el.exposureFilter.value || "all"; render(); });
    el.showArchived?.addEventListener("change", () => { state.filters.showArchived = !!el.showArchived.checked; render(); });

    el.list.addEventListener("click", async (event) => {
      const btn = event.target.closest("button[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;

      // paper actions
      if (action === "edit-paper") {
        state.editingPaperId = String(btn.dataset.paperId || "");
        render();
        return;
      }
      if (action === "cancel-paper-edit") {
        state.editingPaperId = "";
        render();
        return;
      }
      if (action === "save-paper-edit") {
        const paperId = String(btn.dataset.paperId || "");
        const paper = paperById(paperId);
        if (!paper) return;
        const updated = normalizeExamPaper({
          ...paper,
          examBoard: document.getElementById("editPaperBoard")?.value || "",
          qualification: document.getElementById("editPaperQualification")?.value || "",
          year: document.getElementById("editPaperYear")?.value || "",
          series: document.getElementById("editPaperSeries")?.value || "",
          paper: document.getElementById("editPaperName")?.value || "",
          paperCode: document.getElementById("editPaperCode")?.value || "",
          source: document.getElementById("editPaperSource")?.value || "",
          notes: paper.notes || "",
          updatedAt: Date.now()
        });
        try {
          await addExamPaper(updated);
          state.editingPaperId = "";
          await reload();
          render();
          setStatus("Paper updated.", "success");
        } catch (err) {
          setStatus(err?.message || "Could not update paper.", "error");
        }
        return;
      }
      if (action === "delete-paper") {
        const paperId = String(btn.dataset.paperId || "");
        const paper = paperById(paperId);
        if (!paper) return;
        const affected = state.questions.filter((q) => String(q.paperId || "") === paperId).length;
        const confirmed = await dialog.confirm(
          `Delete paper "${paperLabel(paper)}"? ${affected ? `${affected} question${affected === 1 ? "" : "s"} will stay in the bank and be moved to “No paper”.` : "No questions use this paper."} Attempts will be kept.`,
          "Delete paper",
          "danger"
        );
        if (!confirmed) return;
        try {
          const detached = detachPaperFromQuestions(state.questions, paperId).map((q) => normalizeExamQuestion({ ...q, updatedAt: Date.now() }));
          if (detached.length) await addExamQuestions(detached);
          await deleteExamPaper(paperId);
          state.editingPaperId = "";
          await reload();
          render();
          setStatus("Paper deleted. Questions were kept.", "success");
        } catch (err) {
          setStatus(err?.message || "Could not delete paper.", "error");
        }
        return;
      }

      // attempt panel actions
      if (["cancel-attempt","finish-attempt","save-log-past","save-attempt-marks","save-edit-marks"].includes(action)) {
        await handleAttemptAction(action, btn);
        return;
      }

      // question row actions
      const row = btn.closest("[data-question-id]");
      const id = row?.dataset?.questionId;
      if (!id) return;
      const question = questionById(id);
      if (!question) return;

      try {
        if (action === "edit-question") {
          clearAttemptPanel();
          startEditQuestion(question);
          render();
        } else if (action === "attempt-question") {
          clearAttemptPanel();
          const list = attemptsForQuestion(state.attempts, question.id);
          openAttemptPanel(question.id, needsColdFlow(question, list) ? "cold" : "practice");
        } else if (action === "log-past-question") {
          clearAttemptPanel();
          openAttemptPanel(question.id, "logPast");
        } else if (action === "edit-attempt-marks") {
          const attemptId = String(btn.dataset.attemptId || "");
          if (!attemptId) return;
          clearAttemptPanel();
          openAttemptPanel(question.id, "editMarks", { attemptId });
        } else if (action === "toggle-archive-question") {
          await addExamQuestion(normalizeExamQuestion({ ...question, archivedAt: question.archivedAt ? null : Date.now(), updatedAt: Date.now() }));
          await reload();
          if (state.editingQuestionId === id) { const updated = questionById(id); if (updated) startEditQuestion(updated); }
          render();
        } else if (action === "delete-question") {
          const qAttempts = attemptsForQuestion(state.attempts, question.id);
          if (qAttempts.length > 0) {
            await dialog.alert(`This question has ${qAttempts.length} attempt${qAttempts.length === 1 ? "" : "s"}. Archive it instead to keep history.`);
            return;
          }
          const confirmed = await dialog.confirm(
            `Delete this question? This cannot be undone.\n\n"${questionDisplayTitle(question)}"`,
            "Delete",
            "danger"
          );
          if (!confirmed) return;
          await deleteExamQuestion(id);
          if (state.editingQuestionId === id) resetQuestionForm();
          if (state.activeAttempt?.questionId === id) clearAttemptPanel();
          await reload();
          render();
          setStatus("Question deleted.", "success");
        }
      } catch (err) {
        console.warn("[questions] action failed", err);
        setStatus(err?.message || "Action failed.", "error");
      }
    });
  }

  function cleanup() {
    stopAttemptTimer();
    clearAttemptPanel();
    destroyAllPartEditors();
    destroyEditor(questionTextEditor);
    destroyEditor(questionMarkSchemeEditor);
    questionTextEditor = null;
    questionMarkSchemeEditor = null;
    if (statusTimer) { clearTimeout(statusTimer); statusTimer = null; }
    if (importStatusTimer) { clearTimeout(importStatusTimer); importStatusTimer = null; }
    document.removeEventListener("keydown", onKeyDown);
    if (window.__neuronetQuestionsCleanup === cleanup) window.__neuronetQuestionsCleanup = null;
  }

  function onKeyDown(event) {
    if (event.key !== "Escape") return;
    if (state.activeAttempt) {
      const active = document.activeElement;
      const panel = getAttemptPanelEl(state.activeAttempt.questionId);
      if (panel && active && panel.contains(active)) {
        event.preventDefault();
        clearAttemptPanel();
        render();
        return;
      }
    }
    if (state.editingQuestionId) {
      const active = document.activeElement;
      if (active && el.form?.contains(active)) {
        event.preventDefault();
        resetQuestionForm();
        render();
      }
    }
  }

  document.addEventListener("keydown", onKeyDown);
  window.__neuronetQuestionsCleanup = cleanup;

  bindEvents();
  questionTextEditor = makeMarkdownEditor(el.questionTextEditor, "", { placeholder: "Write the question stem..." });
  questionMarkSchemeEditor = makeMarkdownEditor(el.questionMarkSchemeEditor, "", { placeholder: "Key points / acceptable answers..." });
  await reload();
  resetQuestionForm();
  render();
}
