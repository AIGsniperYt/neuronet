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
import { buildCustomTestCandidates, buildCustomTestSelection, summarizeCustomTestSelection } from "./customTestModel.js";
import { computeQuestionAttemptStats, computeBankAttemptStats, formatDurationMs, formatPct, formatAttemptShortDate } from "./attemptStatsModel.js";
import { ERROR_LOG_CATEGORIES, validateErrorLogEntry, normalizeOccurredAt, occurredAtDateKey, MAX_ERROR_LOG_TOPIC_IDS } from "./errorLogModel.js";
import { buildExamMaintenanceEvent, buildCustomTestMaintenanceEvent } from "./topicMaintenance.js";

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
    addErrorLogEntry,
    getAllTopics,
    getSubjects,
    getAllNodes,
    dialog,
    escapeHtml,
    onTopicActivity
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
    exposureFilter: $("questionsExposureFilter"), showArchived: $("questionsShowArchived"), list: $("questionsList"),
    statsCard: $("questionsStatsCard"), statsBody: $("questionsStatsBody")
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
    editingPaperId: "", // inline paper edit in list
    logMistake: null // { questionId, attemptId, partId }
  };

  let statusTimer = null;
  let importStatusTimer = null;
  let attemptTimerId = null;
  let savingLogMistake = false;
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

  function makeMarkdownEditor(container, value = "", { placeholder = "Write..." } = {}) {
    if (!container) return null;
    container.innerHTML = "";
    const ed = createEditor(container, {
      value: String(value || ""),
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
      return `<label class="q-topic-pick"><input type="checkbox" data-topic-id="${esc(id)}"${selected.has(id) ? " checked" : ""}><span>${esc(topic.title || "Untitled topic")}</span></label>`;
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
      return `<label class="q-topic-pick"><input type="checkbox" data-part-topic-id="${esc(id)}"${selected.has(id) ? " checked" : ""}><span>${esc(topic.title || "Untitled topic")}</span></label>`;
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

  function logMistakePrefill(question, attempt, partId = "") {
    const qTopicIds = normalizeTopicIds(question?.topicIds, { max: MAX_ERROR_LOG_TOPIC_IDS });
    const parts = Array.isArray(question?.parts) ? question.parts : [];
    const selectedPartId = String(partId || "").trim();
    const selectedQuestionPart = selectedPartId ? parts.find((p) => String(p?.id || "") === selectedPartId) : null;
    const partTopicIds = selectedQuestionPart ? normalizeTopicIds(selectedQuestionPart.topicIds, { max: MAX_ERROR_LOG_TOPIC_IDS }) : [];
    const topicIds = normalizeTopicIds([...qTopicIds, ...partTopicIds], { max: MAX_ERROR_LOG_TOPIC_IDS });
    const topicLabels = topicIds.map((id) => {
      const t = state.topics.find((topic) => String(topic?.id || "") === String(id));
      return String(t?.title || "").trim();
    });

    // Subject derived from canonical linked topics (question + selected part).
    const topicRecords = topicIds.map((id) => state.topics.find((t) => String(t?.id || "") === String(id))).filter(Boolean);
    let subjectId = "";
    let subjectName = "";
    for (const topic of topicRecords) {
      const sid = String(topic?.subjectId || "").trim();
      const srec = sid ? state.subjects.find((s) => String(s?.id || "") === sid) : null;
      if (srec) { subjectId = String(srec.id); subjectName = String(srec.name || srec.key || "").trim(); break; }
      const sname = String(topic?.subject || "").trim();
      if (sname) { subjectName = sname; break; }
    }
    // fallback to question's derived subject labels if no topic subject record
    if (!subjectId && !subjectName) {
      const labels = resolveQuestionSubjectLabels(question, state.topics, state.subjects);
      if (labels[0]) subjectName = labels[0];
    }

    return {
      occurredAt: attempt?.attemptedAt || attempt?.createdAt || Date.now(),
      subjectId,
      subjectName,
      topicIds,
      topicLabels
    };
  }

  function renderLogMistakePanel(question, attempt) {
    const lm = state.logMistake;
    if (!lm || String(lm.questionId) !== String(question.id) || String(lm.attemptId) !== String(attempt.id)) return "";
    const attemptParts = Array.isArray(attempt?.partResults) ? attempt.partResults : [];
    const prefill = logMistakePrefill(question, attempt, lm.partId || "");
    const catOptions = ['<option value="">Select category...</option>'].concat(
      ERROR_LOG_CATEGORIES.map((c) => `<option value="${esc(c.code)}" ${lm.category===c.code?"selected":""}>${esc(c.code)} — ${esc(c.label)}</option>`)
    ).join("");
    const partOptions = attemptParts.length ? `
      <label class="q-field"><span class="q-label">Part (optional)</span>
        <select class="q-select" data-logmistake-field="partId">
          <option value="">Whole question</option>
          ${attemptParts.map((p) => `<option value="${esc(p.partId)}" ${String(lm.partId||"")===String(p.partId)?"selected":""}>${esc(p.label || "Part")} (${esc(String(p.awardedMarks == null ? "unmarked" : p.awardedMarks + "/" + p.availableMarks))})</option>`).join("")}
        </select>
      </label>` : "";

    const currentSubjectId = String((lm.subjectId ?? prefill.subjectId) || "").trim();
    const subjectOptions = ['<option value="">No subject</option>'].concat((state.subjects||[]).map((s) => {
      const id = String(s?.id || "");
      const name = String(s?.name || s?.key || "Subject");
      const sel = currentSubjectId === id ? "selected" : "";
      return `<option value="${esc(id)}" ${sel}>${esc(name)}</option>`;
    })).join("");

    const topicIds = Array.isArray(lm.topicIds) ? lm.topicIds : prefill.topicIds;
    const selectedTopics = new Set(normalizeTopicIds(topicIds, { max: MAX_ERROR_LOG_TOPIC_IDS }));
    const allTopics = Array.isArray(state.topics) ? state.topics : [];
    const visibleTopics = currentSubjectId
      ? allTopics.filter((t) => {
          const id = String(t?.id || "");
          if (selectedTopics.has(id)) return true;
          const tsid = String(t?.subjectId || "").trim();
          if (tsid) return tsid === currentSubjectId;
          const subject = (state.subjects || []).find((s) => String(s?.id || "") === currentSubjectId);
          const sname = String(subject?.name || subject?.key || "").trim().toLowerCase();
          const tname = String(t?.subject || "").trim().toLowerCase();
          return !!sname && !!tname && sname === tname;
        })
      : allTopics;
    const topicList = allTopics.length
      ? (visibleTopics.length ? visibleTopics.map((t) => {
          const id = String(t?.id || "");
          const title = String(t?.title || "Untitled topic");
          const tsid = String(t?.subjectId || "").trim();
          const subj = tsid ? (state.subjects || []).find((s) => String(s?.id || "") === tsid) : null;
          const topicSubject = String(subj ? (subj.name || subj.key || "") : (t?.subject || t?.subjectName || "")).trim();
          const subTag = (!currentSubjectId && topicSubject) ? ` <span class="q-muted">(${esc(topicSubject)})</span>` : "";
          return `<label class="q-topic-pick"><input type="checkbox" data-logmistake-topic-id="${esc(id)}" ${selectedTopics.has(id) ? "checked" : ""}><span>${esc(title)}${subTag}</span></label>`;
        }).join("") : `<div class="q-muted">No topics for this subject yet. You can save without topics, or choose a different subject.</div>`)
      : `<div class="q-muted">No topics yet.</div>`;

    return `<div class="q-attempt-panel" data-log-mistake-panel="${esc(attempt.id)}" style="margin-top:8px;">
      <h4 style="margin:0 0 8px;font-size:.95rem;">Log mistake</h4>
      <div class="q-form-grid">
        <label class="q-field"><span class="q-label">Date</span><input class="q-input" type="date" data-logmistake-field="date" value="${esc(occurredAtDateKey(lm.occurredAt || prefill.occurredAt) || todayLocalDateKey(new Date(prefill.occurredAt)))}"></label>
        <label class="q-field"><span class="q-label">Category (required)</span><select class="q-select" data-logmistake-field="category">${catOptions}</select></label>
        ${partOptions}
        <label class="q-field"><span class="q-label">Subject (optional)</span><select class="q-select" data-logmistake-field="subjectId">${subjectOptions}</select></label>
      </div>
      <div class="q-field q-field-wide" style="margin-top:8px;"><span class="q-label">What went wrong? (optional)</span><textarea class="q-textarea" data-logmistake-field="explanation" rows="3" placeholder="What mistake did you make?">${esc(lm.explanation || "")}</textarea></div>
      <div class="q-field q-field-wide" style="margin-top:8px;"><span class="q-label">Notes / correction (optional)</span><textarea class="q-textarea" data-logmistake-field="notes" rows="2" placeholder="What you learned or the correct method">${esc(lm.notes || "")}</textarea></div>
      <div class="q-field" style="margin-top:8px;"><span class="q-label">Topics (optional)</span><div class="q-checklist">${topicList}</div></div>
      <div class="q-muted" style="margin-top:8px;">Source: Exam Questions attempt (prefilled). Category alone is enough to save.</div>
      <div class="q-form-actions">
        <button type="button" class="q-btn-primary" data-action="save-log-mistake" data-attempt-id="${esc(attempt.id)}">Save to Error Log</button>
        <button type="button" class="q-btn-ghost" data-action="cancel-log-mistake">Cancel</button>
      </div>
      <div class="q-status" data-logmistake-status aria-live="polite"></div>
    </div>`;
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
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="q-btn-ghost" data-action="log-mistake" data-attempt-id="${esc(attempt.id)}">Log mistake</button>
                <button type="button" class="q-btn-ghost" data-action="edit-attempt-marks" data-attempt-id="${esc(attempt.id)}">Edit marks</button>
              </div>
            </div>
            ${answer ? `<div class="q-rendered" data-md-render="attempt-answer">${esc(answer)}</div>` : `<div class="q-muted" style="margin-top:6px;">No answer recorded.</div>`}
            ${hideScheme ? "" : `<details class="q-details"><summary>Mark scheme</summary>${renderMarkSchemesMarkup(question, "attempt")}</details>`}
            ${renderLogMistakePanel(question, attempt)}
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
        <div class="q-field q-field-wide" style="margin-top:8px;"><span class="q-label">Answer (optional)</span><div id="attemptAnswerEditor" class="q-md-editor q-md-small"></div></div>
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

  function renderQuestionStatsStrip(question) {
    const stats = computeQuestionAttemptStats(question, state.attempts);
    if (!stats.totalAttempts) return "";
    const parts = [];
    parts.push(`${stats.totalAttempts} attempt${stats.totalAttempts === 1 ? "" : "s"}`);
    if (stats.latestMarked) {
      parts.push(`Latest ${stats.latestMarked.awardedMarks}/${stats.latestMarked.availableMarks} (${formatPct(stats.latestMarked.pct)}%)`);
    } else {
      parts.push("Latest unmarked");
    }
    if (stats.bestMarked && (stats.markedCount > 1 || (stats.latestMarked && stats.bestMarked.attemptId !== stats.latestMarked.attemptId))) {
      parts.push(`Best ${stats.bestMarked.awardedMarks}/${stats.bestMarked.availableMarks} (${formatPct(stats.bestMarked.pct)}%)`);
    } else if (stats.bestMarked && stats.markedCount === 1 && stats.latestMarked && stats.bestMarked.attemptId === stats.latestMarked.attemptId) {
      // same as latest and only one marked attempt - skip duplicate
    }
    if (stats.averagePct != null && stats.markedCount > 1) {
      parts.push(`Avg ${formatPct(stats.averagePct)}%`);
    }
    const dur = formatDurationMs(stats.averageDurationMs);
    if (dur) parts.push(`Avg time ${dur}`);
    const last = formatAttemptShortDate(stats.lastAttemptedAt);
    if (last) parts.push(`Last ${last}`);
    return `<div class="q-stats-strip" aria-label="Question practice stats">${parts.map((p) => `<span class="q-stat">${esc(p)}</span>`).join("")}</div>`;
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
          ${renderQuestionStatsStrip(question)}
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

  function renderBankStats() {
    if (!el.statsCard || !el.statsBody) return;
    const bank = computeBankAttemptStats({
      questions: state.questions,
      attempts: state.attempts,
      topics: state.topics,
      subjects: state.subjects,
      papers: state.papers
    });
    if (!bank.hasAnyAttempts) {
      el.statsCard.hidden = true;
      el.statsBody.innerHTML = "";
      return;
    }
    el.statsCard.hidden = false;
    const o = bank.overall;
    const chips = [];
    chips.push({ value: `${o.questionsAttempted} / ${o.questionsTotal}`, label: "Questions attempted" });
    const attemptsLabel = `${o.markedCount} marked · ${o.unmarkedCount} unmarked`;
    chips.push({ value: String(o.attemptsCount), label: `Attempts (${attemptsLabel})` });
    if (o.marksAvailable > 0) {
      const acc = formatPct(o.accuracyPct);
      chips.push({ value: `${acc}%`, label: `Accuracy (${o.marksEarned}/${o.marksAvailable} marks)` });
    } else {
      chips.push({ value: "Unmarked", label: "Accuracy" });
    }
    const dur = formatDurationMs(o.averageDurationMs);
    if (dur) chips.push({ value: dur, label: "Avg answer time" });
    const last = formatAttemptShortDate(o.lastAttemptedAt);
    if (last) chips.push({ value: last, label: "Last attempt" });

    const chipHtml = `<div class="q-stats-chips">${chips.map((c) => `
      <div class="q-stat-chip">
        <span class="q-stat-chip-value">${esc(c.value)}</span>
        <span class="q-stat-chip-label">${esc(c.label)}</span>
      </div>`).join("")}</div>`;

    const renderRows = (rows) => {
      if (!rows.length) return `<p class="q-muted" style="margin:8px 0 0;">No data.</p>`;
      return `<div style="overflow-x:auto;-webkit-overflow-scrolling:touch;"><table class="q-stats-table">
        <thead><tr><th>Group</th><th>Attempted</th><th>Attempts</th><th>Accuracy</th><th>Avg time</th></tr></thead>
        <tbody>${rows.map((r) => {
          const attempted = `${r.questionsAttempted}/${r.questionsTotal}`;
          const attempts = `${r.attemptsCount} (${r.markedCount} marked)`;
          const acc = (r.marksAvailable > 0) ? `${formatPct(r.accuracyPct)}% (${r.marksEarned}/${r.marksAvailable})` : (r.attemptsCount ? "Unmarked" : "—");
          const avg = formatDurationMs(r.averageDurationMs) || "—";
          return `<tr>
            <td>${esc(r.label)}</td>
            <td class="q-muted-cell">${esc(attempted)}</td>
            <td class="q-muted-cell">${esc(attempts)}</td>
            <td>${esc(acc)}</td>
            <td class="q-muted-cell">${esc(avg)}</td>
          </tr>`;
        }).join("")}</tbody>
      </table></div>`;
    };

    const breakdownHtml = `
      <details class="q-stats-breakdown">
        <summary>Breakdown by paper, topic, subject</summary>
        <div style="margin-top:8px;">
          <div class="q-muted" style="margin-bottom:4px;font-weight:600;">By paper</div>
          ${renderRows(bank.byPaper)}
          <div class="q-muted" style="margin:10px 0 4px;font-weight:600;">By topic</div>
          ${renderRows(bank.byTopic)}
          <div class="q-muted" style="margin:10px 0 4px;font-weight:600;">By subject</div>
          ${renderRows(bank.bySubject)}
          <p class="q-stats-note">Questions with multiple topics or subjects appear in each matching group, so breakdown totals can overlap.</p>
        </div>
      </details>`;

    el.statsBody.innerHTML = chipHtml + breakdownHtml;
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
    renderBankStats();
    renderPaperGroups(filtered);
    mountRenderedMarkdown();
    mountActiveAttemptPanel();
    // Do not rebuild an in-progress custom test session from unrelated bank renders.
    if (ct.open && !ct.session) renderCustomTest();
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
        stopAttemptTimer();
        // Save a durable unmarked attempt before self-marking (data-loss protection).
        if (!panel.attemptId) panel.attemptId = uid("att");
        const now = Date.now();
        const isMultipart = Array.isArray(question.parts) && question.parts.length > 0;
        const payload = {
          id: panel.attemptId,
          questionId: question.id,
          availableMarks: question.marks,
          answer: panel.answerDraft,
          attemptedAt: panel.startedAt || now,
          startedAt: panel.startedAt || null,
          answeredAt: panel.answeredAt || now,
          markedAt: null,
          createdAt: panel.createdAt || now,
          updatedAt: now
        };
        if (isMultipart) {
          payload.partResults = question.parts.map((p) => ({ partId: p.id, label: p.label || "", availableMarks: p.marks, awardedMarks: null }));
        } else {
          payload.awardedMarks = null;
        }
        const validated = validateAttemptRecord(question, payload);
        if (!validated.ok) { panelStatus(validated.error, "error"); return; }
        await addExamAttempt(validated.value);
        panel.createdAt = validated.value.createdAt;
        panel.revealed = true;
        await reload();
        render();
        panelStatus("Answer saved. You can self-mark now.", "success");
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
        if (typeof onTopicActivity === "function") {
          try {
            const event = buildExamMaintenanceEvent({ attempt: validated.value, question, topics: state.topics, now: Date.now() });
            if (event) await Promise.resolve(onTopicActivity(event));
          } catch (err) {
            console.warn("[Questions] Topic maintenance hook failed:", err);
          }
        }
        return;
      }

      if (action === "save-attempt-marks") {
        const answer = panel.answerDraft != null ? panel.answerDraft : getActiveAnswerMarkdown();
        const partResults = collectPartMarkInputs(questionPartSnapshots(question), host);
        const awardedInput = host?.querySelector("#attemptAwardedMarks");
        const awardedMarks = partResults ? undefined : (awardedInput ? awardedInput.value : "");
        const now = Date.now();
        const payload = {
          id: panel.attemptId || uid("att"),
          questionId: question.id,
          availableMarks: question.marks,
          answer,
          attemptedAt: panel.startedAt || now,
          startedAt: panel.startedAt || null,
          answeredAt: panel.answeredAt || now,
          markedAt: now,
          createdAt: panel.createdAt || now,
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
        if (typeof onTopicActivity === "function") {
          try {
            const event = buildExamMaintenanceEvent({ attempt: validated.value, question, topics: state.topics, now: Date.now() });
            if (event) await Promise.resolve(onTopicActivity(event));
          } catch (err) {
            console.warn("[Questions] Topic maintenance hook failed:", err);
          }
        }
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


  // ---------- Custom tests (Slice 3) ----------
  const ct = {
    open: false,
    mode: "new",
    topicId: "",
    paperId: "",
    count: 10,
    sessionType: "practice", // practice | test
    selectedIds: new Set(),
    preview: null,
    session: null // { items, index, answers: { [qid]: { answer, revealed, awardedMarks, partMarks, flagged, skipped, savedAttemptId } }, startedAt, deadlineAt, concluded, markingIndex }
  };

  function getCustomTestEls() {
    return {
      section: document.getElementById("questionsCustomTestSection"),
      body: document.getElementById("questionsCustomTestBody"),
      btn: document.getElementById("questionsCustomTestBtn"),
      close: document.getElementById("questionsCustomTestCloseBtn")
    };
  }

  function currentSelection() {
    return buildCustomTestSelection({
      questions: state.questions,
      attempts: state.attempts,
      topics: state.topics,
      mode: ct.mode,
      topicId: ct.topicId,
      paperId: ct.paperId,
      count: ct.count,
      selectedQuestionIds: [...ct.selectedIds]
    });
  }

  function customTestTopicGroups(items) {
    const topicsById = new Map((state.topics || []).map((t) => [String(t.id), t]));
    const groups = [];
    const byKey = new Map();
    items.forEach((item, idx) => {
      const firstId = String(item.topicIds?.[0] || "");
      const key = firstId && topicsById.has(firstId) ? firstId : "__unassigned__";
      if (!byKey.has(key)) {
        const group = { key, label: key === "__unassigned__" ? "Unassigned" : (topicsById.get(key)?.title || "Untitled topic"), entries: [] };
        byKey.set(key, group);
        groups.push(group);
      }
      byKey.get(key).entries.push({ item, idx });
    });
    return groups;
  }

  function renderCustomTestPreviewList(items) {
    if (!items.length) return `<div class="q-empty">No eligible questions for this selection.</div>`;
    return customTestTopicGroups(items).map((group) => `<div class="q-group" style="margin-top:10px;">
      <h3 class="q-group-title"><span>${esc(group.label)}</span><span class="q-group-count">${group.entries.length}</span></h3>
      <div class="q-list">${group.entries.map(({ item, idx }) => renderCustomTestPreviewItem(item, idx)).join("")}</div>
    </div>`).join("");
  }

  function renderCustomTest() {
    const { section, body } = getCustomTestEls();
    if (!section || !body) return;
    section.hidden = !ct.open;
    if (!ct.open) { body.innerHTML = ""; return; }
    if (ct.session) { renderCustomTestSession(body); return; }
    ct.preview = currentSelection();
    const preview = ct.preview;
    const candidates = ct.mode === "selected"
      ? buildCustomTestCandidates({ questions: state.questions, attempts: state.attempts, topics: state.topics, topicId: ct.topicId, paperId: ct.paperId })
      : null;
    const displayedItems = candidates || preview.items;
    const topicOpts = ['<option value="">All topics</option>'].concat((state.topics || []).map((t) => `<option value="${esc(t.id)}" ${ct.topicId===String(t.id)?"selected":""}>${esc(t.title||"Untitled topic")}</option>`));
    const paperOpts = ['<option value="">All papers</option>','<option value="__none__">No paper</option>'].concat(sortExamPapers(state.papers).map((p)=>`<option value="${esc(p.id)}" ${ct.paperId===String(p.id)?"selected":""}>${esc(paperLabel(p))}</option>`));
    const modeOpt = (val,label) => `<option value="${val}" ${ct.mode===val?"selected":""}>${label}</option>`;
    const totalMarks = summarizeCustomTestSelection(preview).totalMarks;
    const summaryText = `${preview.items.length} selected · ${totalMarks} marks${preview.note ? ` · ${preview.note}` : ""}`;
    body.innerHTML = `
      <div class="q-form-grid">
        <label class="q-field"><span class="q-label">Mode</span><select id="ctMode" class="q-select">${modeOpt("new","New")}${modeOpt("weakness","Weakness")}${modeOpt("coverage","Coverage")}${modeOpt("mixed","Mixed")}${modeOpt("selected","Selected")}</select></label>
        <label class="q-field"><span class="q-label">Topic</span><select id="ctTopic" class="q-select">${topicOpts.join("")}</select></label>
        <label class="q-field"><span class="q-label">Paper</span><select id="ctPaper" class="q-select">${paperOpts.join("")}</select></label>
        <label class="q-field"><span class="q-label">Question count</span><input id="ctCount" class="q-input" type="number" min="1" max="50" value="${esc(String(ct.count))}"></label>
        <label class="q-field"><span class="q-label">Session type</span><select id="ctSessionType" class="q-select"><option value="practice" ${ct.sessionType==="practice"?"selected":""}>Practice</option><option value="test" ${ct.sessionType==="test"?"selected":""}>Test conditions</option></select></label>
      </div>
      <div class="q-form-actions">
        <button type="button" class="q-btn-primary" id="ctStartBtn"${preview.items.length ? "" : " disabled"}>Start</button>
        <button type="button" class="q-btn-ghost" id="ctRefreshBtn">Refresh preview</button>
        <span class="q-muted">${esc(summaryText)}</span>
      </div>
      <div class="q-inline-note">${ct.mode === "selected"
        ? "Tick questions to include. Selection order follows the bank's created order."
        : "Questions are grouped by primary topic below; # numbers show the test order. Practice reveals mark schemes after each question. Test conditions hide mark schemes until you conclude, use one overall countdown, and let you move/flag before concluding."}</div>
      <div id="ctPreview" style="margin-top:10px;">
        ${renderCustomTestPreviewList(displayedItems)}
      </div>
    `;
    bindCustomTestSetupEvents();
  }

  function renderCustomTestPreviewItem(item, idx) {
    const q = item.question;
    const topicLine = (item.topicTitles || ["Unassigned"]).map((t) => `<span class="q-topic-chip">${esc(t)}</span>`).join("");
    const isSelectedMode = ct.mode === "selected";
    const checked = ct.selectedIds.has(String(q.id));
    const checkbox = isSelectedMode
      ? `<label class="q-check" style="margin-right:8px;"><input type="checkbox" data-ct-select="${esc(q.id)}" ${checked ? "checked" : ""}> <span>Include</span></label>`
      : "";
    const reason = isSelectedMode ? (checked ? "Selected by you" : "Select to include") : item.reason;
    const indexLabel = isSelectedMode ? "" : `<strong>#${idx + 1}</strong> · `;
    return `<div class="q-row" style="padding:10px;">
      <div class="q-row-top">
        <div class="q-row-main">
          <div class="q-muted" style="margin-bottom:4px;">${checkbox}${indexLabel}${esc(reason)}</div>
          <div class="q-rendered" data-ct-preview-md="${esc(q.id)}"></div>
          <div class="q-row-meta"><span class="q-badge">${esc(String(q.marks||0))} marks</span><span class="q-badge">${esc(item.attemptContext || "No information yet")}</span>${topicLine}</div>
        </div>
      </div>
    </div>`;
  }

  function mountCustomTestPreviewMarkdown() {
    const { body } = getCustomTestEls();
    if (!body) return;
    const byId = new Map((state.questions || []).map((q) => [String(q.id), q]));
    for (const host of body.querySelectorAll("[data-ct-preview-md]")) {
      const q = byId.get(String(host.getAttribute("data-ct-preview-md") || ""));
      if (q) injectRendered(host, q.text || questionDisplayTitle(q));
    }
  }

  function bindCustomTestSetupEvents() {
    const { body } = getCustomTestEls();
    if (!body) return;
    body.querySelector('#ctMode')?.addEventListener('change', (e) => { ct.mode = e.target.value; if (ct.mode !== 'selected') ct.selectedIds.clear(); renderCustomTest(); });
    body.querySelector('#ctTopic')?.addEventListener('change', (e) => { ct.topicId = e.target.value; renderCustomTest(); });
    body.querySelector('#ctPaper')?.addEventListener('change', (e) => { ct.paperId = e.target.value; renderCustomTest(); });
    body.querySelector('#ctCount')?.addEventListener('change', (e) => { ct.count = Math.max(1, Math.min(50, Number(e.target.value) || 10)); renderCustomTest(); });
    body.querySelector('#ctSessionType')?.addEventListener('change', (e) => { ct.sessionType = e.target.value; });
    body.querySelector('#ctRefreshBtn')?.addEventListener('click', () => renderCustomTest());
    body.querySelector('#ctStartBtn')?.addEventListener('click', startCustomTestSession);
    body.querySelectorAll('[data-ct-select]').forEach((input) => {
      input.addEventListener('change', () => {
        const id = String(input.getAttribute('data-ct-select') || '');
        if (!id) return;
        if (input.checked) ct.selectedIds.add(id); else ct.selectedIds.delete(id);
        const preview = currentSelection();
        ct.preview = preview;
        const note = body.querySelector('.q-form-actions .q-muted');
        if (note) note.textContent = `${preview.items.length} selected · ${summarizeCustomTestSelection(preview).totalMarks} marks${preview.note ? ` · ${preview.note}` : ''}`;
        const startBtn = body.querySelector('#ctStartBtn');
        if (startBtn) startBtn.disabled = preview.items.length === 0;
      });
    });
    mountCustomTestPreviewMarkdown();
  }

  function startCustomTestSession() {
    ct.preview = currentSelection();
    const items = ct.preview.items || [];
    if (!items.length) { setStatus('No eligible questions to start this custom test.', 'error'); return; }
    const now = Date.now();
    const totalMarks = items.reduce((sum, it) => sum + (Number(it.question?.marks) || 0), 0);
    const sessionType = ct.sessionType === 'test' ? 'test' : 'practice';
    clearAttemptPanel();
    ct.session = {
      sessionId: `cts_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      items,
      index: 0,
      mode: ct.mode,
      sessionType,
      startedAt: now,
      deadlineAt: sessionType === 'test' ? now + Math.max(1, totalMarks) * 60 * 1000 : null,
      timeUp: false,
      concluded: false,
      markingIndex: 0,
      maintenanceEmitted: false,
      answers: Object.fromEntries(items.map((it) => [String(it.questionId), {
        answer: '',
        revealed: false,
        awardedMarks: '',
        partMarks: {},
        flagged: false,
        skipped: false,
        savedAttemptId: null,
        answeredAt: null,
        startedAt: null,
        cold: null,
        deadlineAt: null,
        timeUp: false,
        awardedMarksValue: null,
        savedAttempt: null
      }]))
    };
    renderCustomTest();
  }

  function startCustomTestTimer() {
    stopAttemptTimer();
    if (!ct.session || ct.session.concluded) return;
    const tick = () => {
      const session = ct.session;
      if (!session || session.concluded) { stopAttemptTimer(); return; }
      const body = getCustomTestEls().body;
      const timerEl = body?.querySelector('#ctTimer');
      const noticeEl = body?.querySelector('#ctTimeUp');
      if (session.sessionType === 'test') {
        const rem = (session.deadlineAt || 0) - Date.now();
        if (rem <= 0) {
          session.timeUp = true;
          if (timerEl) { timerEl.textContent = '0:00'; timerEl.classList.add('timeup'); }
          if (noticeEl) noticeEl.style.display = 'block';
          stopAttemptTimer();
          return;
        }
        if (timerEl) { timerEl.textContent = fmtDuration(rem); timerEl.classList.remove('timeup'); }
        return;
      }
      const item = currentCtItem();
      const ans = item ? ctAnswer(item) : null;
      if (!ans || !ans.cold || ans.revealed) { stopAttemptTimer(); return; }
      const rem = (ans.deadlineAt || 0) - Date.now();
      if (rem <= 0) {
        ans.timeUp = true;
        if (timerEl) { timerEl.textContent = '0:00'; timerEl.classList.add('timeup'); }
        if (noticeEl) noticeEl.style.display = 'block';
        stopAttemptTimer();
        return;
      }
      if (timerEl) { timerEl.textContent = fmtDuration(rem); timerEl.classList.remove('timeup'); }
    };
    tick();
    const session = ct.session;
    if (!session || session.concluded) return;
    let active = false;
    if (session.sessionType === 'test') {
      active = !session.timeUp;
    } else {
      const ans = ctAnswer(currentCtItem());
      active = !!(ans && ans.cold && !ans.revealed && !ans.timeUp);
    }
    if (active) attemptTimerId = setInterval(tick, 500);
  }

  function currentCtItem() { return ct.session?.items?.[ct.session.index] || null; }
  function ctAnswer(item) { return ct.session?.answers?.[String(item.questionId)] || null; }

  function renderCustomTestSession(body) {
    const session = ct.session;
    const item = currentCtItem();
    if (!item) { body.innerHTML = '<div class="q-empty">No test item.</div>'; return; }
    if (session.concluded) { renderCustomTestMarking(body); return; }
    const q = item.question;
    const ans = ctAnswer(item);
    const total = session.items.length;
    const pos = session.index + 1;
    const isTest = session.sessionType === 'test';
    if (!isTest && ans.startedAt == null) ans.startedAt = Date.now();
    if (!isTest && ans.cold == null) {
      ans.cold = needsColdFlow(q, attemptsForQuestion(state.attempts, q.id));
      if (ans.cold) ans.deadlineAt = ans.startedAt + Math.max(1, Number(q.marks) || 1) * 60 * 1000;
    }
    const answeredCount = session.items.filter((it) => String(session.answers[it.questionId]?.answer || '').trim()).length;
    const nav = isTest ? `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0;">
        ${session.items.map((it, i) => {
          const a = session.answers[String(it.questionId)] || {};
          const has = String(a.answer || '').trim().length > 0;
          const cls = a.flagged ? 'q-badge-archived' : (has ? 'q-badge-seen' : '');
          return `<button type="button" class="q-btn-ghost ${i===session.index?'q-btn-primary':''}" data-ct-nav="${i}" style="padding:4px 8px;"><span class="q-badge ${cls}" style="pointer-events:none;">${i+1}${a.flagged?' ⚑':''}</span></button>`;
        }).join('')}
      </div>
      <div class="q-muted" style="margin:0 0 4px;">Grid: coloured = answered, amber = flagged, plain = unanswered/skipped.</div>` : '';
    let timer;
    if (isTest) {
      const rem = Math.max(0, (session.deadlineAt || 0) - Date.now());
      const timeUp = session.timeUp || rem <= 0;
      timer = `<div>
        <div>Time left: <span id="ctTimer" class="q-timer${timeUp ? ' timeup' : ''}">${esc(fmtDuration(rem))}</span></div>
        <div id="ctTimeUp" class="q-status error" style="display:${timeUp ? 'block' : 'none'};margin:4px 0 0;">Time’s up. You can keep working, then conclude when ready.</div>
      </div>`;
    } else if (ans.cold && !ans.revealed) {
      const rem = Math.max(0, (ans.deadlineAt || 0) - Date.now());
      const timeUp = ans.timeUp || rem <= 0;
      timer = `<div>
        <div>Cold session · Time left: <span id="ctTimer" class="q-timer${timeUp ? ' timeup' : ''}">${esc(fmtDuration(rem))}</span></div>
        <div id="ctTimeUp" class="q-status error" style="display:${timeUp ? 'block' : 'none'};margin:4px 0 0;">Time’s up. You can keep writing, then reveal when ready.</div>
      </div>`;
    } else {
      timer = `<div class="q-muted">${ans.revealed ? 'Practice mode: mark scheme revealed.' : 'Practice mode: no enforced countdown.'}</div>`;
    }
    const practiceReveal = (!isTest && ans.revealed);
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;">
        <div><strong>Question ${pos} / ${total}</strong> <span class="q-muted">· ${esc(session.mode)} · ${esc(isTest ? 'Test conditions' : 'Practice')}</span></div>
        ${timer}
      </div>
      ${nav}
      <div class="q-row" style="margin-top:10px;">
        <div class="q-row-meta" style="margin-bottom:8px;"><span class="q-badge">${esc(String(q.marks||0))} marks</span>${(item.topicTitles||[]).map((t)=>`<span class="q-topic-chip">${esc(t)}</span>`).join('')}<span class="q-muted">${esc(item.reason)}</span></div>
        <div class="q-rendered" data-ct-question-md="1"></div>
        ${(q.parts||[]).length ? renderQuestionPartsReference(q) : ''}
        ${practiceReveal
          ? `<details class="q-details" open><summary>Your answer</summary><div class="q-rendered" data-ct-answer-md="1"></div></details>`
          : `<div class="q-field q-field-wide" style="margin-top:10px;"><span class="q-label">Your answer</span><div id="ctAnswerEditor" class="q-md-editor q-md-small"></div></div>`}
        ${isTest ? `
          <div class="q-form-actions">
            <button type="button" class="q-btn-ghost" id="ctPrevBtn">Back</button>
            <button type="button" class="q-btn-ghost" id="ctFlagBtn">${ans.flagged ? 'Unflag' : 'Flag for review'}</button>
            <button type="button" class="q-btn-ghost" id="ctSkipBtn">Skip</button>
            <button type="button" class="q-btn-ghost" id="ctNextBtn">Next</button>
            <button type="button" class="q-btn-primary" id="ctConcludeBtn">Conclude</button>
            <span class="q-muted">${answeredCount}/${total} answered</span>
          </div>
        ` : `
          ${practiceReveal ? `<details class="q-details" open><summary>Mark scheme</summary><div data-ct-scheme-host>${renderMarkSchemesMarkup(q, "ct")}</div></details>${renderMarkInputs(q, null)}` : ''}
          <div class="q-form-actions">
            ${!practiceReveal ? `<button type="button" class="q-btn-ghost" id="ctSkipBtn">Skip</button><button type="button" class="q-btn-primary" id="ctFinishRevealBtn">Finish & reveal mark scheme</button>` : `<button type="button" class="q-btn-primary" id="ctSaveNextBtn">Save attempt & next</button>`}
            <button type="button" class="q-btn-ghost" id="ctExitBtn">End session</button>
          </div>
          <div id="ctPanelStatus" class="q-status"></div>
        `}
      </div>
    `;

    // mount markdown
    const qHost = body.querySelector('[data-ct-question-md]');
    if (qHost) injectRendered(qHost, q.text || questionDisplayTitle(q));
    const refParts = body.querySelectorAll('.q-part-display');
    (q.parts || []).forEach((part, idx) => { const t = refParts[idx]?.querySelector('[data-md-render="part-text"]'); if (t) injectRendered(t, part.text || ''); });
    if (practiceReveal) {
      const aHost = body.querySelector('[data-ct-answer-md]');
      if (aHost) injectRendered(aHost, ans.answer || '');
      const sHost = body.querySelector('[data-ct-scheme-host]');
      if (sHost) injectMarkSchemes(sHost, q, "ct");
    }

    // mount answer editor
    destroyAttemptEditors();
    const editorHost = body.querySelector('#ctAnswerEditor');
    if (editorHost) {
      const ed = makeMarkdownEditor(editorHost, ans.answer || '', { compact: true, placeholder: 'Write your answer...' });
      attemptEditors.set('ct-answer', ed);
    }

    bindCustomTestSessionEvents();
    startCustomTestTimer();
  }

  function captureCtAnswer() {
    if (!ct.session) return;
    const item = currentCtItem();
    if (!item) return;
    const ans = ctAnswer(item);
    if (!ans) return;
    const ed = attemptEditors.get('ct-answer');
    if (ed) ans.answer = editorMarkdown(ed);
    if (String(ans.answer || '').trim() && !ans.answeredAt) ans.answeredAt = Date.now();
  }

  function ctPanelStatus(msg, kind='') {
    const node = getCustomTestEls().body?.querySelector('#ctPanelStatus');
    if (node) { node.textContent = msg || ''; node.className = `q-status${kind ? ' '+kind : ''}`; }
    else setStatus(msg, kind);
  }

  async function saveCustomTestPracticeAttempt({ mark = true } = {}) {
    const item = currentCtItem();
    const session = ct.session;
    if (!item || !session) return false;
    const q = item.question;
    const ans = ctAnswer(item);
    captureCtAnswer();
    const host = getCustomTestEls().body;
    const isMultipart = Array.isArray(q.parts) && q.parts.length > 0;
    const partResults = mark
      ? collectPartMarkInputs(q, host)
      : (isMultipart ? q.parts.map((p) => ({ partId: p.id, label: p.label || "", availableMarks: p.marks, awardedMarks: null })) : null);
    const awardedInput = host?.querySelector('#attemptAwardedMarks');
    const awardedMarks = isMultipart ? undefined : (mark ? (awardedInput ? awardedInput.value : '') : null);
    const now = Date.now();
    const payload = {
      id: ans.savedAttemptId || uid('att'),
      questionId: q.id,
      availableMarks: q.marks,
      answer: ans.answer || '',
      attemptedAt: ans.startedAt || session.startedAt || now,
      startedAt: ans.startedAt || session.startedAt || null,
      answeredAt: ans.answeredAt || now,
      markedAt: mark ? now : null,
      createdAt: ans.createdAt || now,
      updatedAt: now
    };
    if (isMultipart) payload.partResults = partResults;
    else payload.awardedMarks = awardedMarks;
    const validated = validateAttemptRecord(q, payload);
    if (!validated.ok) { ctPanelStatus(validated.error, 'error'); return false; }
    await addExamAttempt(validated.value);
    ans.savedAttemptId = validated.value.id;
    ans.createdAt = validated.value.createdAt;
    ans.savedAttempt = { ...validated.value };
    ans.awardedMarksValue = validated.value.awardedMarks == null ? '' : validated.value.awardedMarks;
    return true;
  }

  function bindCustomTestSessionEvents() {
    const body = getCustomTestEls().body;
    if (!body || !ct.session) return;
    const session = ct.session;
    const isTest = session.sessionType === 'test';

    body.querySelector('#ctPrevBtn')?.addEventListener('click', () => { captureCtAnswer(); if (session.index > 0) session.index -= 1; renderCustomTest(); });
    body.querySelector('#ctNextBtn')?.addEventListener('click', () => { captureCtAnswer(); if (session.index < session.items.length - 1) session.index += 1; renderCustomTest(); });
    body.querySelectorAll('[data-ct-nav]').forEach((btn) => btn.addEventListener('click', () => { captureCtAnswer(); session.index = Number(btn.getAttribute('data-ct-nav')) || 0; renderCustomTest(); }));
    body.querySelector('#ctFlagBtn')?.addEventListener('click', () => { const ans = ctAnswer(currentCtItem()); if (ans) ans.flagged = !ans.flagged; captureCtAnswer(); renderCustomTest(); });
    body.querySelector('#ctSkipBtn')?.addEventListener('click', async () => {
      const item = currentCtItem(); const ans = ctAnswer(item); if (ans) { captureCtAnswer(); ans.skipped = true; }
      if (isTest) { if (session.index < session.items.length - 1) session.index += 1; renderCustomTest(); }
      else { // practice skip moves next
        if (session.index < session.items.length - 1) { session.index += 1; renderCustomTest(); } else { await finishCustomTestPractice(); }
      }
    });

    if (isTest) {
      body.querySelector('#ctConcludeBtn')?.addEventListener('click', async () => {
        captureCtAnswer();
        const unanswered = session.items.filter((it) => !String(session.answers[it.questionId]?.answer || '').trim());
        if (unanswered.length > 0) {
          const ok = await dialog.confirm(`${unanswered.length} question${unanswered.length===1?'':'s'} are unanswered. Conclude anyway? Unanswered questions will not create attempts.`, "Conclude", "danger", "Keep working");
          if (!ok) return;
        }
        session.concluded = true;
        session.markingIndex = 0;
        stopAttemptTimer();
        renderCustomTest();
      });
    } else {
      let practiceBusy = false;
      const bindPracticeAction = (selector, handler) => {
        const btn = body.querySelector(selector);
        if (!btn) return;
        btn.addEventListener('click', async () => {
          if (practiceBusy) return;
          practiceBusy = true;
          btn.disabled = true;
          try { await handler(); }
          finally {
            practiceBusy = false;
            if (btn.isConnected) btn.disabled = false;
          }
        });
      };
      bindPracticeAction('#ctFinishRevealBtn', async () => {
        const item = currentCtItem(); const ans = ctAnswer(item); if (!ans || ans.revealed) return;
        try {
          captureCtAnswer();
          ans.answeredAt = ans.answeredAt || Date.now();
          if (!ans.startedAt) ans.startedAt = session.startedAt;
          const ok = await saveCustomTestPracticeAttempt({ mark: false });
          if (!ok) return;
          ans.revealed = true;
          renderCustomTest();
          ctPanelStatus('Answer saved. You can self-mark now.', 'success');
        } catch (err) { console.warn('[questions] custom test finish failed', err); ctPanelStatus(err?.message || 'Could not save attempt.', 'error'); }
      });
      bindPracticeAction('#ctSaveNextBtn', async () => {
        try {
          const ok = await saveCustomTestPracticeAttempt();
          if (!ok) return;
          if (session.index < session.items.length - 1) { session.index += 1; renderCustomTest(); }
          else { await finishCustomTestPractice(); }
        } catch (err) { console.warn('[questions] custom test save failed', err); ctPanelStatus(err?.message || 'Could not save attempt.', 'error'); }
      });
      bindPracticeAction('#ctExitBtn', async () => {
        const item = currentCtItem();
        const ans = item ? ctAnswer(item) : null;
        captureCtAnswer();
        if (ans && !ans.savedAttemptId && String(ans.answer || '').trim()) {
          const ok = await dialog.confirm("End this custom test? The current answer has not been saved as an attempt.", "End session", "danger", "Keep working");
          if (!ok) return;
        }
        await finishCustomTestPractice(true);
      });
    }
  }

  function customTestSavedItems(session) {
    const items = Array.isArray(session?.items) ? session.items : [];
    const out = [];
    for (const item of items) {
      const q = item?.question;
      const ans = session?.answers?.[String(item?.questionId || q?.id || "")];
      const saved = ans?.savedAttempt;
      if (!q || !saved || !saved.id) continue;
      out.push({ question: q, attempt: saved });
    }
    return out;
  }

  async function emitCustomTestMaintenanceEvent(session, reason = "") {
    try {
      if (!session || session.maintenanceEmitted) return false;
      if (typeof onTopicActivity !== "function") return false;
      const savedItems = customTestSavedItems(session);
      if (savedItems.length === 0) return false;
      const event = buildCustomTestMaintenanceEvent({
        sessionId: session.sessionId,
        sessionType: session.sessionType,
        startedAt: session.startedAt,
        items: savedItems
      }, { topics: state.topics });
      if (!event) return false;
      session.maintenanceEmitted = true;
      await Promise.resolve(onTopicActivity(event));
      return true;
    } catch (err) {
      console.warn("[Questions] Custom test topic maintenance hook failed:", err);
      return false;
    }
  }

  async function finishCustomTestPractice(exitedEarly = false) {
    const session = ct.session;
    if (!session) return;
    stopAttemptTimer();
    destroyAttemptEditors();
    const answered = session.items.filter((it) => session.answers[it.questionId]?.savedAttemptId).length;
    const skipped = session.items.filter((it) => session.answers[it.questionId]?.skipped && !session.answers[it.questionId]?.savedAttemptId).length;
    await emitCustomTestMaintenanceEvent(session, exitedEarly ? "practice-exit" : "practice-complete");
    ct.session = null;
    ct.open = true;
    await reload();
    render();
    setStatus(`Custom test ${exitedEarly ? 'ended' : 'complete'}. Saved ${answered} attempt${answered===1?'':'s'}${skipped ? `, skipped ${skipped}` : ''}.`, 'success');
  }

  function ctAnsweredItemsForMarking() {
    const session = ct.session;
    if (!session) return [];
    return session.items.filter((it) => {
      const a = session.answers[String(it.questionId)] || {};
      return String(a.answer || '').trim().length > 0;
    });
  }

  function renderCustomTestMarking(body) {
    const session = ct.session;
    const markItems = ctAnsweredItemsForMarking();
    if (markItems.length === 0) {
      body.innerHTML = `<div class="q-empty">No answered questions to mark. No attempts were created.</div><div class="q-form-actions"><button type="button" class="q-btn-primary" id="ctDoneBtn">Back to setup</button></div>`;
      body.querySelector('#ctDoneBtn')?.addEventListener('click', async () => { await emitCustomTestMaintenanceEvent(ct.session, 'test-no-answers'); ct.session = null; renderCustomTest(); });
      return;
    }
    if (session.markingIndex >= markItems.length) {
      // summary
      const answered = markItems.length;
      const skipped = session.items.length - answered;
      let awarded = 0; let available = 0; let anyUnmarked = false;
      for (const it of markItems) {
        const a = session.answers[String(it.questionId)] || {};
        available += Number(it.question?.marks) || 0;
        if (a.savedAttemptId && a.awardedMarksValue != null && a.awardedMarksValue !== '') awarded += Number(a.awardedMarksValue) || 0;
        else anyUnmarked = true;
      }
      body.innerHTML = `<div class="q-empty" style="text-align:left;">
        <p style="margin:0 0 6px;font-weight:600;color:var(--text-main);">Test complete</p>
        <p style="margin:0;">Answered: ${answered} · Skipped/unanswered: ${skipped} · Marks: ${awarded}/${available}${anyUnmarked ? ' (some unmarked)' : ''}</p>
      </div>
      <div class="q-form-actions"><button type="button" class="q-btn-primary" id="ctDoneBtn">Back to setup</button></div>`;
      body.querySelector('#ctDoneBtn')?.addEventListener('click', async () => { await emitCustomTestMaintenanceEvent(ct.session, 'test-done'); ct.session = null; await reload(); render(); });
      return;
    }
    const item = markItems[session.markingIndex];
    const q = item.question;
    const ans = ctAnswer(item);
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;">
        <div><strong>Marking ${session.markingIndex + 1} / ${markItems.length}</strong> <span class="q-muted">· Test conditions</span></div>
        <span class="q-muted">Answered ${markItems.length} · Skipped ${session.items.length - markItems.length}</span>
      </div>
      <div class="q-row" style="margin-top:10px;">
        <div class="q-row-meta" style="margin-bottom:8px;"><span class="q-badge">${esc(String(q.marks||0))} marks</span>${(item.topicTitles||[]).map((t)=>`<span class="q-topic-chip">${esc(t)}</span>`).join('')}</div>
        <div class="q-rendered" data-ct-question-md="1"></div>
        ${(q.parts||[]).length ? renderQuestionPartsReference(q) : ''}
        <details class="q-details" open><summary>Your answer</summary><div class="q-rendered" data-ct-answer-md="1"></div></details>
        <details class="q-details" open><summary>Mark scheme</summary><div data-ct-scheme-host>${renderMarkSchemesMarkup(q, "ct")}</div></details>
        ${renderMarkInputs(q, null)}
        <div class="q-form-actions">
          <button type="button" class="q-btn-primary" id="ctSaveMarkBtn">Save attempt & next</button>
          <button type="button" class="q-btn-ghost" id="ctUnmarkedBtn">Save unmarked & next</button>
        </div>
        <div id="ctPanelStatus" class="q-status"></div>
      </div>`;
    const qHost = body.querySelector('[data-ct-question-md]'); if (qHost) injectRendered(qHost, q.text || questionDisplayTitle(q));
    const aHost = body.querySelector('[data-ct-answer-md]'); if (aHost) injectRendered(aHost, ans.answer || '');
    const sHost = body.querySelector('[data-ct-scheme-host]'); if (sHost) injectMarkSchemes(sHost, q, "ct");
    const refParts = body.querySelectorAll('.q-part-display');
    (q.parts || []).forEach((part, idx) => { const t = refParts[idx]?.querySelector('[data-md-render="part-text"]'); if (t) injectRendered(t, part.text || ''); });

    let saving = false;
    const saveMark = async (unmarked = false) => {
      if (saving) return;
      saving = true;
      try {
        const host = getCustomTestEls().body;
        const now = Date.now();
        const payload = { questionId: q.id, availableMarks: q.marks, answer: ans.answer || '', attemptedAt: session.startedAt || now, startedAt: session.startedAt || null, answeredAt: ans.answeredAt || session.startedAt || null, markedAt: now, createdAt: now, updatedAt: now };
        if (!unmarked) {
          const partResults = collectPartMarkInputs(q, host);
          const awardedInput = host?.querySelector('#attemptAwardedMarks');
          const awardedMarks = partResults ? undefined : (awardedInput ? awardedInput.value : '');
          if (partResults) payload.partResults = partResults; else payload.awardedMarks = awardedMarks;
        }
        const validated = validateAttemptRecord(q, payload);
        if (!validated.ok) { ctPanelStatus(validated.error, 'error'); return; }
        await addExamAttempt(validated.value);
        ans.savedAttemptId = validated.value.id;
        ans.awardedMarksValue = validated.value.awardedMarks == null ? '' : validated.value.awardedMarks;
        ans.savedAttempt = { ...validated.value };
        session.markingIndex += 1;
        const doneMarking = session.markingIndex >= ctAnsweredItemsForMarking().length;
        renderCustomTest();
        if (doneMarking) {
          await emitCustomTestMaintenanceEvent(session, "test-complete");
        }
      } catch (err) { console.warn('[questions] test marking save failed', err); ctPanelStatus(err?.message || 'Could not save attempt.', 'error'); }
      finally { saving = false; }
    };
    body.querySelector('#ctSaveMarkBtn')?.addEventListener('click', () => saveMark(false));
    body.querySelector('#ctUnmarkedBtn')?.addEventListener('click', () => saveMark(true));
  }
  function bindEvents() {
    getCustomTestEls().btn?.addEventListener("click", () => {
      if (ct.open && ct.session) {
        getCustomTestEls().section?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        return;
      }
      ct.open = !ct.open;
      renderCustomTest();
      if (ct.open) getCustomTestEls().section?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    getCustomTestEls().close?.addEventListener("click", async () => {
      const session = ct.session;
      const markingInProgress = !!(session?.concluded && session.markingIndex < ctAnsweredItemsForMarking().length);
      if (session && (!session.concluded || markingInProgress)) {
        const message = session.concluded
          ? "Close this custom test? Remaining answered questions won't be saved as attempts."
          : "Close this custom test session? Unsaved in-progress answers will be lost.";
        const ok = await dialog.confirm(message, "Close", "danger", "Stay");
        if (!ok) return;
      }
      const hadSession = !!ct.session;
      if (ct.session) await emitCustomTestMaintenanceEvent(ct.session, 'panel-close');
      stopAttemptTimer();
      destroyAttemptEditors();
      ct.session = null;
      ct.open = false;
      if (hadSession) await reload();
      render();
      renderCustomTest();
    });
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

    el.list.addEventListener("change", (event) => {
      const field = event.target.closest("[data-logmistake-field]");
      if (!field || !state.logMistake) return;
      const name = String(field.getAttribute("data-logmistake-field") || "");
      if (name !== "subjectId" && name !== "partId") return;
      const panel = field.closest("[data-log-mistake-panel]");
      if (!panel) return;
      const attemptId = String(panel.getAttribute("data-log-mistake-panel") || "");
      if (String(state.logMistake.attemptId) !== attemptId) return;
      const questionId = String(state.logMistake.questionId || "");
      const question = questionById(questionId);
      const attempt = (state.attempts || []).find((a) => String(a.id) === attemptId && String(a.questionId) === questionId);
      if (!question || !attempt) return;
      // Capture current form values before re-render.
      const getVal = (n) => panel.querySelector(`[data-logmistake-field="${n}"]`)?.value ?? "";
      const selectedTopicIds = Array.from(panel.querySelectorAll('input[type="checkbox"][data-logmistake-topic-id]:checked') || []).map((i) => i.dataset.logmistakeTopicId);
      state.logMistake = {
        ...state.logMistake,
        partId: String(getVal("partId") || ""),
        category: String(getVal("category") || ""),
        explanation: String(getVal("explanation") || ""),
        notes: String(getVal("notes") || ""),
        subjectId: String(getVal("subjectId") || ""),
        occurredAt: normalizeOccurredAt(getVal("date") || "", { now: Date.now(), fallback: state.logMistake.occurredAt || Date.now() }),
        topicIds: normalizeTopicIds(selectedTopicIds, { max: MAX_ERROR_LOG_TOPIC_IDS })
      };
      if (name === "subjectId") {
        state.logMistake.subjectTouched = true;
      }
      // When part changes, add that part's topics without dropping existing selections.
      if (name === "partId") {
        const selectedPartId = String(state.logMistake.partId || "");
        const selectedPart = selectedPartId
          ? (Array.isArray(question.parts) ? question.parts : []).find((p) => String(p?.id || "") === selectedPartId)
          : null;
        const partTopicIds = selectedPart ? normalizeTopicIds(selectedPart.topicIds, { max: MAX_ERROR_LOG_TOPIC_IDS }) : [];
        state.logMistake.topicIds = normalizeTopicIds([...(state.logMistake.topicIds || []), ...partTopicIds], { max: MAX_ERROR_LOG_TOPIC_IDS });
        // If the learner has not chosen a subject themselves, take the part's prefill.
        if (!state.logMistake.subjectTouched) {
          const prefill = logMistakePrefill(question, attempt, selectedPartId);
          if (prefill.subjectId || prefill.subjectName) {
            state.logMistake.subjectId = prefill.subjectId;
            state.logMistake.subjectName = prefill.subjectName;
          }
        }
      }
      render();
      const rowEl = el.list?.querySelector(`[data-question-id="${CSS.escape(String(questionId))}"]`);
      const details = rowEl?.querySelector(".q-attempt-history");
      if (details) details.open = true;
      const newPanel = rowEl?.querySelector(`[data-log-mistake-panel="${CSS.escape(String(attemptId))}"]`);
      const focusField = newPanel?.querySelector(`[data-logmistake-field="${name}"]`);
      focusField?.focus?.({ preventScroll: true });
      newPanel?.scrollIntoView?.({ block: "nearest" });
    });

    el.list.addEventListener("click", async (event) => {
      if (ct.session) { setStatus("Finish or close the current custom test before using the bank.", "error"); return; }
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
      if (action === "cancel-log-mistake") {
        state.logMistake = null;
        render();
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
        } else if (action === "log-mistake") {
          const attemptId = String(btn.dataset.attemptId || "");
          const attempt = state.attempts.find((a) => String(a.id) === attemptId && String(a.questionId) === String(question.id));
          if (!attempt) { setStatus("Attempt not found.", "error"); return; }
          const prefill = logMistakePrefill(question, attempt, "");
          let lastSubjectId = "";
          try { lastSubjectId = String(localStorage.getItem("neuronet.errorlog.lastSubjectId") || "").trim(); } catch { lastSubjectId = ""; }
          const useSubjectId = prefill.subjectId || (lastSubjectId && (state.subjects||[]).some((s)=>String(s?.id||"")===lastSubjectId) ? lastSubjectId : "");
          const useSubject = (state.subjects||[]).find((s)=>String(s?.id||"")===useSubjectId) || null;
          state.logMistake = {
            questionId: String(question.id),
            attemptId: String(attempt.id),
            partId: "",
            category: "",
            explanation: "",
            notes: "",
            subjectId: useSubjectId,
            subjectName: useSubject ? String(useSubject.name || useSubject.key || "").trim() : prefill.subjectName,
            subjectTouched: false,
            topicIds: prefill.topicIds,
            topicLabels: prefill.topicLabels,
            occurredAt: prefill.occurredAt
          };
          // Ensure the attempt history is visible.
          render();
          // Open the attempts <details> and scroll to panel.
          const rowEl = el.list?.querySelector(`[data-question-id="${CSS.escape(String(question.id))}"]`);
          const details = rowEl?.querySelector(".q-attempt-history");
          if (details) details.open = true;
          const panel = rowEl?.querySelector(`[data-log-mistake-panel="${CSS.escape(String(attempt.id))}"]`);
          panel?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
        } else if (action === "save-log-mistake") {
          if (savingLogMistake) return;
          const attemptId = String(btn.dataset.attemptId || "");
          const attempt = state.attempts.find((a) => String(a.id) === attemptId && String(a.questionId) === String(question.id));
          if (!attempt || !state.logMistake || String(state.logMistake.attemptId) !== attemptId) { setStatus("Attempt not found.", "error"); return; }
          if (typeof addErrorLogEntry !== "function") { setStatus("Error Log is unavailable.", "error"); return; }
          savingLogMistake = true;
          btn.disabled = true;
          try {
            const host = el.list?.querySelector(`[data-log-mistake-panel="${CSS.escape(String(attemptId))}"]`);
            const statusNode = host?.querySelector("[data-logmistake-status]");
            const setLmStatus = (msg, kind="") => { if (statusNode) { statusNode.textContent = msg || ""; statusNode.className = `q-status${kind ? " "+kind : ""}`; } };
            const getVal = (name) => host?.querySelector(`[data-logmistake-field="${name}"]`)?.value ?? "";
            const partId = String(getVal("partId") || "");
            const prefill = logMistakePrefill(question, attempt, partId);
            const subjectId = String(getVal("subjectId") || "");
            const subject = (state.subjects || []).find((s) => String(s?.id || "") === subjectId) || null;
            const topicIds = normalizeTopicIds(Array.from(host?.querySelectorAll('input[type="checkbox"][data-logmistake-topic-id]:checked') || []).map((i) => i.dataset.logmistakeTopicId), { max: MAX_ERROR_LOG_TOPIC_IDS });
            const topicLabels = topicIds.map((id) => { const t = (state.topics||[]).find((topic) => String(topic?.id||"") === String(id)); return String(t?.title || "").trim(); });
            const payload = {
              type: "errorLogEntry",
              occurredAt: normalizeOccurredAt(getVal("date") || "", { now: Date.now(), fallback: prefill.occurredAt }),
              category: getVal("category") || "",
              explanation: getVal("explanation") || "",
              notes: getVal("notes") || "",
              subjectId,
              subjectName: subject ? String(subject.name || subject.key || "").trim() : "",
              topicIds,
              topicLabels,
              source: { type: "examAttempt", attemptId: String(attempt.id), questionId: String(question.id), partId: partId || null, label: "Exam Questions" }
            };
            const validated = validateErrorLogEntry(payload, { now: Date.now() });
            if (!validated.ok) { setLmStatus(validated.error, "error"); return; }
            await addErrorLogEntry(validated.value);
            try { const sid = String(payload.subjectId || "").trim(); if (sid) localStorage.setItem("neuronet.errorlog.lastSubjectId", sid); else localStorage.removeItem("neuronet.errorlog.lastSubjectId"); } catch {}
            state.logMistake = null;
            render();
            const rowEl2 = el.list?.querySelector(`[data-question-id="${CSS.escape(String(question.id))}"]`);
            const details2 = rowEl2?.querySelector(".q-attempt-history");
            if (details2) details2.open = true;
            setStatus("Mistake saved to Error Log.", "success");
          } finally {
            savingLogMistake = false;
            if (btn.isConnected) btn.disabled = false;
          }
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
    if (ct.session) { void emitCustomTestMaintenanceEvent(ct.session, 'cleanup'); }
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

  // Source navigation from Error Log (Slice B)
  const sourceQuestionId = String(context?.questionId || "").trim();
  const sourceAttemptId = String(context?.attemptId || "").trim();
  if (sourceQuestionId) {
    const q = questionById(sourceQuestionId);
    if (q) {
      state.filters.search = "";
      state.filters.topicId = "";
      state.filters.paperId = "";
      state.filters.exposure = "all";
      if (q.archivedAt) state.filters.showArchived = true;
      if (el.search) el.search.value = "";
      if (el.topicFilter) el.topicFilter.value = "";
      if (el.paperFilter) el.paperFilter.value = "";
      if (el.exposureFilter) el.exposureFilter.value = "all";
      if (el.showArchived) el.showArchived.checked = !!state.filters.showArchived;
      render();
      const rowEl = el.list?.querySelector(`[data-question-id="${CSS.escape(String(q.id))}"]`);
      if (rowEl) {
        const details = rowEl.querySelector(".q-attempt-history");
        if (details) details.open = true;
        if (sourceAttemptId) {
          const attemptEl = rowEl.querySelector(`[data-attempt-id="${CSS.escape(String(sourceAttemptId))}"]`);
          if (attemptEl) {
            attemptEl.scrollIntoView({ block: "center", behavior: "smooth" });
            attemptEl.style.outline = "2px solid rgba(var(--accent-rgb),.45)";
            attemptEl.style.outlineOffset = "4px";
            attemptEl.style.borderRadius = "8px";
            setTimeout(() => { attemptEl.style.outline = ""; attemptEl.style.outlineOffset = ""; attemptEl.style.borderRadius = ""; }, 2200);
          } else {
            rowEl.scrollIntoView({ block: "center", behavior: "smooth" });
            setStatus("Question found, but that attempt is no longer available.", "error");
          }
        } else {
          rowEl.scrollIntoView({ block: "center", behavior: "smooth" });
        }
      }
    } else {
      setStatus("Linked question could not be found.", "error");
    }
  }
}
