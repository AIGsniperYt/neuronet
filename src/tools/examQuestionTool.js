import { createExamQuestionAttemptEvidence, createExamQuestionMarkingRevisionEvidence, LOST_MARK_REASON_CODES } from "./examQuestionEvidence.js";
import { getExamQuestionContentVersion } from "./examQuestionModel.js";
import { buildExamQuestionCandidates } from "./examQuestionSelectionPolicy.js";
import { estimateQuestionDurationMs } from "./attemptTimingPolicy.js";
import { buildMixedLearningSessionPlan } from "./mixedLearningSessionPolicy.js";

// First local-first question-bank surface. Question content is saved once; each
// attempt is appended separately and pinned to the exact content version shown.
export async function initExamQuestionTool(deps = {}, context = {}) {
  const {
    getAllExamQuestions,
    getAllExamQuestionAttempts,
    getAllExamQuestionMarkingRevisions = async () => [],
    saveExamQuestion,
    archiveExamQuestion,
    persistExamQuestionAttempt,
    persistExamQuestionMarkingRevision,
    getSubjects,
    getAllTopics = async () => [],
    getDueCardsForDeck,
    getDueAnalysisNodesForSubject,
    getLearnerProfile,
    getMemoryEtaHistory
  } = deps;
  const root = document.getElementById("examQuestionTool");
  if (!root) return;

  const $ = (id) => root.querySelector("#" + id);
  const returnToScheduler = $("eqReturnScheduler");
  if (returnToScheduler) {
    returnToScheduler.hidden = !context.sessionId;
    if (context.sessionId) {
      returnToScheduler.addEventListener("click", () => {
        window.dispatchEvent(new CustomEvent("neuronet-open-tool", {
          detail: {
            tool: "scheduler",
            subject: context.subject,
            sessionId: context.sessionId
          }
        }));
      });
    }
  }
  const el = {
    count: $("eqCount"),
    search: $("eqSearch"),
    subjectFilter: $("eqSubjectFilter"),
    archivedFilter: $("eqArchivedFilter"),
    add: $("eqAddQuestion"),
    list: $("eqQuestionList"),
    detail: $("eqDetail"),
    editor: $("eqEditor"),
    editorForm: $("eqEditorForm"),
    editorTitle: $("eqEditorTitle"),
    prompt: $("eqPrompt"),
    scheme: $("eqMarkScheme"),
    totalMarks: $("eqTotalMarks"),
    captureExposure: $("eqInitialExposure"),
    saveStartCold: $("eqSaveStartCold"),
    subject: $("eqSubject"),
    topicIds: $("eqTopicIds"),
    parts: $("eqParts"),
    criteria: $("eqCriteria"),
    status: $("eqStatus"),
    attemptForm: $("eqAttemptForm"),
    attemptMode: $("eqAttemptMode"),
    exposure: $("eqExposure"),
    markingStatus: $("eqMarkingStatus"),
    markingSource: $("eqMarkingSource"),
    awardedMarks: $("eqAwardedMarks"),
    availableMarks: $("eqAvailableMarks"),
    confidence: $("eqConfidence"),
    plannedDuration: $("eqPlannedDuration"),
    answerTimer: $("eqAnswerTimer"),
    markingTimer: $("eqMarkingTimer"),
    practiceMode: $("eqPracticeMode"),
    scopeTopics: $("eqScopeTopics"),
    scopeSpecs: $("eqScopeSpecs"),
    scopePaperId: $("eqScopePaperId"),
    buildPractice: $("eqBuildPracticeQueue"),
    clearPractice: $("eqClearPracticeQueue"),
    practiceSummary: $("eqPracticeSummary"),
    practiceList: $("eqPracticeList"),
    mixedContentMode: $("eqMixedContentMode"),
    studyAvailableMinutes: $("eqStudyAvailableMinutes"),
    studySessionMinutes: $("eqStudySessionMinutes"),
    studyBreakAfterMinutes: $("eqStudyBreakAfterMinutes"),
    studyBreakMinutes: $("eqStudyBreakMinutes"),
    buildMixedPlan: $("eqBuildMixedPlan"),
    clearMixedPlan: $("eqClearMixedPlan"),
    mixedPlanSummary: $("eqMixedPlanSummary"),
    mixedPlanList: $("eqMixedPlanList")
  };

  const state = {
    questions: [],
    attempts: [],
    markingRevisions: [],
    subjects: [],
    topics: [],
    selectedId: null,
    editingId: null,
    query: "",
    subjectFilter: String(context.subjectId || ""),
    includeArchived: false,
    sessionId: String(context.sessionId || crypto.randomUUID()),
    answerStartedAt: null,
    answeringTimeMs: null,
    markingStartedAt: null,
    markingDwellMs: null,
    practiceQueue: null,
    practiceConfig: null,
    mixedPlan: null,
    mixedMemoryRecords: [],
    questionTimingDetails: {},
    disposed: false
  };
  let statusTimer = null;
  const elapsedTimer = setInterval(() => {
    if (state.answerStartedAt != null || state.markingStartedAt != null) renderAttemptTiming();
  }, 1000);

  const esc = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  const list = (value) => String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const selectedValues = (select) => select
    ? [...select.selectedOptions].map((option) => String(option.value || "")).filter(Boolean)
    : [];

  function topicOptionsHtml(subjectId, selectedIds = []) {
    const selected = new Set((selectedIds || []).map(String));
    const activeTopics = (state.topics || []).filter((topic) =>
      String(topic.subjectId) === String(subjectId || "") &&
      (topic.status !== "archived" || selected.has(String(topic.id)))
    );
    const options = activeTopics.map((topic) =>
      '<option value="' + esc(topic.id) + '"' +
      (selected.has(String(topic.id)) ? " selected" : "") + ">" +
      esc(topic.title) + (topic.status === "archived" ? " (archived)" : "") + "</option>"
    );
    return options.join("");
  }

  function renderTopicSelect(select, subjectId, selectedIds = []) {
    if (!select) return;
    select.innerHTML = topicOptionsHtml(subjectId, selectedIds);
    select.disabled = select.options.length === 0;
  }

  function renderScopeTopicOptions(selectedIds = []) {
    if (!el.scopeTopics) return;
    const selected = new Set((selectedIds || []).map(String));
    const topics = (state.topics || []).filter((topic) =>
      String(topic.subjectId) === String(state.subjectFilter || "") &&
      topic.status !== "archived"
    ).sort((left, right) => String(left.title).localeCompare(String(right.title)));
    el.scopeTopics.innerHTML = topics.map((topic) =>
      '<option value="' + esc(topic.id) + '"' +
      (selected.has(String(topic.id)) ? " selected" : "") + ">" +
      esc(topic.title || topic.id) + "</option>"
    ).join("");
    el.scopeTopics.disabled = !state.subjectFilter || topics.length === 0;
    const hint = document.getElementById("eqScopeTopicsHelp");
    if (hint) hint.textContent = !state.subjectFilter
      ? "Choose a subject filter first."
      : topics.length
        ? "Select one or more Topics to keep this practice list focused."
        : "No active Topics exist for this subject yet.";
  }

  const formatDate = (value) => {
    const date = new Date(Number(value));
    return Number.isNaN(date.getTime())
      ? "Date unavailable"
      : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  };

  const durationLabel = (value) => {
    if (!Number.isFinite(Number(value)) || value == null) return "Not recorded";
    const seconds = Math.max(0, Math.round(Number(value) / 1000));
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return minutes ? minutes + "m " + remainder + "s" : seconds + "s";
  };

  function setStatus(message, isError = false) {
    if (!el.status) return;
    if (statusTimer) clearTimeout(statusTimer);
    el.status.textContent = message || "";
    el.status.classList.toggle("error", isError);
    if (message) {
      statusTimer = setTimeout(() => {
        if (!state.disposed && el.status?.isConnected) {
          el.status.textContent = "";
          el.status.classList.remove("error");
        }
      }, 3200);
    }
  }

  function updateColdStartAvailability() {
    if (!el.saveStartCold) return;
    const marks = Number(el.totalMarks?.value);
    const eligible = !state.editingId
      && el.captureExposure?.value === "unseen"
      && Number.isFinite(marks)
      && marks > 0;
    el.saveStartCold.disabled = !eligible;
    el.saveStartCold.title = eligible
      ? "Save this unseen question and start its timed first attempt."
      : "Choose 'No — this is genuinely new to me' and enter the available marks first.";
  }

  function subjectLabel(subjectId) {
    const subject = state.subjects.find((item) => item.id === subjectId);
    return subject?.name || subject?.key || "";
  }

  function questionTitle(question) {
    const number = question.context?.questionNumber;
    const paper = question.context?.paperNumber;
    const prefix = [paper ? "Paper " + paper : "", number ? "Q" + number : ""].filter(Boolean).join(" · ");
    const firstLine = String(question.prompt || "").trim().split("\n")[0].slice(0, 72);
    return prefix ? prefix + " — " + firstLine : firstLine || "Untitled question";
  }

  function resetAttemptTiming() {
    state.answerStartedAt = null;
    state.answeringTimeMs = null;
    state.markingStartedAt = null;
    state.markingDwellMs = null;
    updateTimerButtons();
    renderAttemptTiming();
  }

  function renderAttemptTiming() {
    const answering = state.answerStartedAt == null
      ? state.answeringTimeMs == null ? "Not recorded" : durationLabel(state.answeringTimeMs)
      : durationLabel(Date.now() - state.answerStartedAt) + " · running";
    const marking = state.markingStartedAt == null
      ? state.markingDwellMs == null ? "Not recorded" : durationLabel(state.markingDwellMs)
      : durationLabel(Date.now() - state.markingStartedAt) + " · running";
    if (el.answerTimer) el.answerTimer.textContent = answering;
    if (el.markingTimer) el.markingTimer.textContent = marking;
  }

  function updateTimerButtons() {
    const answerButton = el.detail?.querySelector('[data-action="answer-timer"]');
    const markingButton = el.detail?.querySelector('[data-action="marking-timer"]');
    if (answerButton) {
      answerButton.textContent = state.answerStartedAt == null ? "Start answer timer" : "Finish answering";
    }
    if (markingButton) {
      markingButton.textContent = state.markingStartedAt == null ? "Start marking timer" : "Finish marking";
    }
  }

  function renderSubjects() {
    const selectedTopicIds = selectedValues(el.scopeTopics);
    const options = [
      '<option value="">All subjects</option>',
      ...state.subjects.map((subject) =>
        '<option value="' + esc(subject.id) + '">' + esc(subject.name || subject.key) + "</option>"
      )
    ];
    if (el.subjectFilter) {
      el.subjectFilter.innerHTML = options.join("");
      el.subjectFilter.value = state.subjectFilter;
    }
    if (el.subject) {
      el.subject.innerHTML = [
        '<option value="">No subject linked</option>',
        ...state.subjects.map((subject) =>
          '<option value="' + esc(subject.id) + '">' + esc(subject.name || subject.key) + "</option>"
        )
      ].join("");
    }
    renderScopeTopicOptions(selectedTopicIds);
  }

  function visibleQuestions() {
    const query = state.query.toLowerCase();
    return state.questions.filter((question) => {
      if (!state.includeArchived && question.status === "archived") return false;
      if (state.subjectFilter && question.context?.subjectId !== state.subjectFilter) return false;
      if (!query) return true;
      const searchable = [
        question.prompt,
        question.markScheme,
        question.context?.questionNumber,
        question.context?.paperId,
        question.context?.topicIds?.join(" "),
        question.tags?.join(" ")
      ].join(" ").toLowerCase();
      return searchable.includes(query);
    }).sort((a, b) =>
      Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0)
    );
  }

  function renderList() {
    const questions = visibleQuestions();
    if (el.count) {
      const active = state.questions.filter((question) => question.status !== "archived").length;
      el.count.textContent = active + " active · " + state.questions.length + " total";
    }
    if (!el.list) return;
    if (!questions.length) {
      el.list.innerHTML = '<div class="eq-empty">' +
        (state.questions.length ? "No questions match this filter." : "Your question bank is empty. Add a question to begin.") +
        "</div>";
      return;
    }
    el.list.innerHTML = questions.map((question) => {
      const selected = question.id === state.selectedId ? " selected" : "";
      const context = [
        subjectLabel(question.context?.subjectId),
        question.context?.examBoard,
        question.context?.paperYear
      ].filter(Boolean).join(" · ");
      return `
        <button type="button" class="eq-question-row${selected}" data-question-id="${esc(question.id)}">
          <span class="eq-question-row-title">${esc(questionTitle(question))}</span>
          <span class="eq-question-row-meta">${esc(context || "No subject metadata")}</span>
          <span class="eq-question-row-meta">${Number(question.totalMarks) > 0 ? esc(question.totalMarks + " marks") + " · " : ""}v${esc(question.contentVersion || 1)}${question.status === "archived" ? " · archived" : ""}</span>
        </button>
      `;
    }).join("");
  }

  function questionSkillSet(question) {
    const skills = new Set((question?.context?.skillIds || []).map(String).filter(Boolean));
    for (const part of Array.isArray(question?.parts) ? question.parts : []) {
      for (const skill of Array.isArray(part.skillIds) ? part.skillIds : []) skills.add(String(skill));
    }
    return skills;
  }

  function attemptSkillSet(attempt) {
    const skills = new Set((attempt?.context?.skillIds || []).map(String).filter(Boolean));
    for (const part of Array.isArray(attempt?.parts) ? attempt.parts : []) {
      for (const skill of Array.isArray(part.skillIds) ? part.skillIds : []) skills.add(String(skill));
    }
    return skills;
  }

  function answerDurationSample(attempt) {
    const value = attempt?.timing?.answeringTimeMs;
    return value == null ? null : Number(value);
  }

  function buildQuestionDurationEstimates(subjectIdFallback = "") {
    const globalSamples = state.attempts
      .map(answerDurationSample)
      .filter((value) => Number.isFinite(value) && value > 0);
    const estimates = {};
    const details = {};

    for (const question of state.questions) {
      const questionId = String(question.id);
      const subjectId = String(question.context?.subjectId || subjectIdFallback || "");
      const skills = questionSkillSet(question);
      const matchingSubject = state.attempts.filter((attempt) =>
        subjectId && String(attempt.context?.subjectId || "") === subjectId
      );
      const questionSamples = state.attempts
        .filter((attempt) =>
          attempt.target?.kind === "exam-question" &&
          attempt.target.id === questionId &&
          Number(attempt.questionVersion || 1) === Number(question.contentVersion || 1)
        )
        .map(answerDurationSample)
        .filter((value) => Number.isFinite(value) && value > 0);
      const relatedSamples = skills.size
        ? matchingSubject.filter((attempt) => {
            if (attempt.target?.id === questionId) return false;
            const attemptSkills = attemptSkillSet(attempt);
            return [...skills].some((skill) => attemptSkills.has(skill));
          }).map(answerDurationSample).filter((value) => Number.isFinite(value) && value > 0)
        : [];
      const subjectSamples = matchingSubject
        .map(answerDurationSample)
        .filter((value) => Number.isFinite(value) && value > 0);
      const hasPriorNeuroNetAttempt = state.attempts.some((attempt) =>
        attempt.target?.kind === "exam-question" && attempt.target.id === questionId
      );
      const priorMarks = question.captureExposure === "unseen" && !hasPriorNeuroNetAttempt
        ? Number(question.totalMarks)
        : NaN;
      const priorMs = Number.isFinite(priorMarks) && priorMarks > 0
        ? priorMarks * 60 * 1000
        : null;
      const estimate = estimateQuestionDurationMs({
        questionSamples,
        relatedSamples,
        subjectSamples,
        globalSamples,
        priorMs
      });
      details[questionId] = estimate;
      if (estimate.estimatedMs != null) estimates[questionId] = estimate.estimatedMs;
    }

    state.questionTimingDetails = details;
    return estimates;
  }

  function clearMixedSessionPreview() {
    state.mixedPlan = null;
    state.mixedMemoryRecords = [];
    if (el.mixedPlanSummary) el.mixedPlanSummary.textContent = "";
    if (el.mixedPlanList) el.mixedPlanList.innerHTML = "";
  }

  function renderPracticeQueue() {
    if (!el.practiceList) return;
    const candidates = Array.isArray(state.practiceQueue) ? state.practiceQueue : [];
    if (!state.practiceConfig) {
      el.practiceList.innerHTML = "";
      if (el.practiceSummary) el.practiceSummary.textContent = "";
      return;
    }
    if (!candidates.length) {
      el.practiceList.innerHTML = '<div class="eq-empty">No questions in this scope currently match the selected practice mode.</div>';
      return;
    }
    el.practiceList.innerHTML = candidates.map((candidate, index) => {
      const question = state.questions.find((item) => item.id === candidate.questionId);
      if (!question) return "";
      const stateLabel = candidate.coverageState === "never-attempted"
        ? "Not yet attempted"
        : candidate.coverageState === "new-content-version"
          ? "Question content changed"
          : candidate.dueAt != null
            ? "Review due"
            : "Weakness / uncertainty signal";
      const duration = candidate.estimatedDurationMs == null
        ? "No reliable time estimate yet"
        : "~" + durationLabel(candidate.estimatedDurationMs);
      return `
        <button type="button" class="eq-practice-item" data-practice-question-id="${esc(candidate.questionId)}">
          <strong>${index + 1}. ${esc(questionTitle(question))}</strong>
          <span>${esc(stateLabel)} · v${esc(candidate.questionVersion)} · ${esc(duration)}</span>
          <span class="eq-practice-reason">${esc(candidate.selectionReason)}</span>
        </button>
      `;
    }).join("");
  }

  function buildPracticeQueue({ silent = false, useStored = false } = {}) {
    clearMixedSessionPreview();
    const selected = useStored && state.practiceConfig ? state.practiceConfig : {
      mode: el.practiceMode?.value || "mixed",
      subjectId: state.subjectFilter,
      topicIds: selectedValues(el.scopeTopics),
      specificationRefs: list(el.scopeSpecs?.value),
      paperId: String(el.scopePaperId?.value || "").trim()
    };
    if (!selected.topicIds.length && !selected.specificationRefs.length && !selected.paperId) {
      if (el.practiceSummary) {
        el.practiceSummary.textContent = "Add at least one topic, specification reference or paper ID to keep this list within a finite scope.";
      }
      if (!silent) setStatus("Choose a topic, specification reference or paper before building a practice list.", true);
      return false;
    }

    try {
      const durationEstimateByQuestionId = buildQuestionDurationEstimates(selected.subjectId || "");
      const candidates = buildExamQuestionCandidates({
        questions: state.questions,
        attempts: state.attempts,
        scope: {
          subjectId: selected.subjectId || "",
          topicIds: selected.topicIds,
          specificationRefs: selected.specificationRefs,
          paperId: selected.paperId
        },
        mode: selected.mode,
        durationEstimateByQuestionId,
        now: Date.now()
      });
      state.practiceConfig = {
        mode: selected.mode,
        subjectId: selected.subjectId || "",
        topicIds: [...selected.topicIds],
        specificationRefs: [...selected.specificationRefs],
        paperId: selected.paperId
      };
      state.practiceQueue = candidates;
      if (el.practiceSummary) {
        const subject = subjectLabel(state.practiceConfig.subjectId);
        const parts = [
          subject,
          selected.topicIds.length ? "topics: " + selected.topicIds.join(", ") : "",
          selected.specificationRefs.length ? "spec: " + selected.specificationRefs.join(", ") : "",
          selected.paperId ? "paper: " + selected.paperId : ""
        ].filter(Boolean);
        el.practiceSummary.textContent = candidates.length
          ? candidates.length + " question" + (candidates.length === 1 ? "" : "s") + " · " + parts.join(" · ")
          : "No questions in this scope currently match the selected practice mode.";
      }
      renderPracticeQueue();
      return true;
    } catch (error) {
      state.practiceQueue = null;
      renderPracticeQueue();
      if (el.practiceSummary) el.practiceSummary.textContent = error.message || "Could not build this practice list.";
      if (!silent) setStatus(error.message || "Could not build this practice list.", true);
      return false;
    }
  }

  function memoryItemLabel(id) {
    const record = state.mixedMemoryRecords.find((item) => String(item.id) === String(id));
    if (!record) return "Memory item";
    const isAnalysis = record.type === "analysis";
    const raw = isAnalysis
      ? (record.title || record.analysis || "Analysis item")
      : (typeof record.front === "string" ? record.front : (record.title || "Flashcard"));
    return String(raw).replace(/\\s+/g, " ").trim().slice(0, 110) || "Memory item";
  }

  function mixedPlanItemLabel(item) {
    if (item.id.startsWith("exam-question:")) {
      const questionId = item.id.slice("exam-question:".length);
      const question = state.questions.find((record) => record.id === questionId);
      return question ? questionTitle(question) : "Exam question";
    }
    return memoryItemLabel(item.id.slice("memory:".length));
  }

  function mixedEssentialDescription(item) {
    const decision = item?.decisionInputs?.essentialWorkClassification;
    if (!decision) return "";
    const label = decision.essential === true ? "Essential" : "Discretionary";
    const reasons = Array.isArray(decision.reasons) ? decision.reasons.join(" ") : "";
    return '<p><strong>' + label + '</strong> · ' + esc(reasons) + "</p>";
  }

  function renderMixedSessionPreview() {
    if (!el.mixedPlanList || !el.mixedPlanSummary) return;
    const plan = state.mixedPlan;
    if (!plan) {
      el.mixedPlanSummary.textContent = "";
      el.mixedPlanList.innerHTML = "";
      return;
    }

    const minuteLabel = (value) => durationLabel(value);
    const sessionCount = plan.sessions.length;
    const parts = [
      plan.candidateCounts.scheduledItems + " items scheduled",
      (plan.essentialWorkPolicy?.counts?.essential || 0) + " essential · " +
        (plan.essentialWorkPolicy?.counts?.discretionary || 0) + " discretionary",
      sessionCount + " " + (sessionCount === 1 ? "session" : "sessions"),
      "~" + minuteLabel(plan.estimatedStudyMs) + " study",
      "from " + minuteLabel(plan.dailyStudyBudgetMs) + " available"
    ];
    if (plan.candidateCounts.unestimated) {
      parts.push(plan.candidateCounts.unestimated + " without a time estimate");
    }
    if (plan.candidateCounts.deferred) {
      parts.push(plan.candidateCounts.deferred + " deferred");
    }
    el.mixedPlanSummary.textContent = parts.join(" · ");

    const sections = [];
    for (const session of plan.sessions) {
      const rows = session.items.map((item) => `
        <div class="eq-session-entry">
          <strong>${esc(mixedPlanItemLabel(item))}</strong>
          <span>${esc(item.kind)} · ~${esc(minuteLabel(item.estimatedDurationMs))}</span>
          <p>${esc(item.selectionReason)}</p>
          ${mixedEssentialDescription(item)}
        </div>
      `).join("");
      const warning = session.overTarget
        ? '<p class="eq-session-warning">This item exceeds the soft session target; it is kept as one self-contained activity.</p>'
        : "";
      sections.push(`
        <section class="eq-session-block">
          <h4>Session ${session.index} · ~${esc(minuteLabel(session.estimatedStudyMs))}</h4>
          ${warning}
          ${rows}
        </section>
      `);
    }

    if (plan.breaks.length) {
      sections.push(`
        <section class="eq-session-block">
          <h4>Suggested recovery</h4>
          ${plan.breaks.map((item) => `<div class="eq-session-entry"><strong>After session ${item.afterSessionIndex}</strong><span>~${esc(minuteLabel(item.recommendedDurationMs))} break · sustained-study recovery</span></div>`).join("")}
        </section>
      `);
    }

    if (plan.unestimated.length) {
      sections.push(`
        <section class="eq-session-block">
          <h4>Needs a duration estimate · not packed into sessions</h4>
          ${plan.unestimated.map((item) => `
            <div class="eq-session-entry">
              <strong>${esc(item.activity === "exam-question"
                ? mixedPlanItemLabel({ id: item.id })
                : memoryItemLabel(item.sourceId))}</strong>
              <span>${esc(item.activity)} · no trustworthy per-item duration yet</span>
              <p>${esc(item.selectionReason || item.reason)}</p>
              ${mixedEssentialDescription(item)}
            </div>
          `).join("")}
        </section>
      `);
    }

    if (plan.deferred.length) {
      sections.push(`
        <section class="eq-session-block">
          <h4>Deferred by available time</h4>
          ${plan.deferred.map((item) => `
            <div class="eq-session-entry">
              <strong>${esc(item.id.startsWith("exam-question:")
                ? mixedPlanItemLabel({ id: item.id })
                : memoryItemLabel(item.id.replace(/^memory:/, "")))}</strong>
              <span>Deferred · remaining daily study budget is insufficient</span>
              ${mixedEssentialDescription(item)}
            </div>
          `).join("")}
        </section>
      `);
    }

    if (!sections.length) {
      sections.push('<div class="eq-empty">No selected activities have reliable duration estimates yet.</div>');
    }
    el.mixedPlanList.innerHTML = sections.join("");
  }

  async function buildMixedSessionPreview() {
    try {
      // Give the learner immediate feedback while local history and candidate
      // estimates are being collected. The build itself is asynchronous.
      if (el.mixedPlanSummary) el.mixedPlanSummary.textContent = "Building mixed session…";
      if (el.mixedPlanList) el.mixedPlanList.innerHTML = "";
      setStatus("Building mixed study session…");

      const includeExamQuestions = el.mixedContentMode?.value !== "memory-only";
      if (includeExamQuestions && !state.practiceConfig && !buildPracticeQueue()) return;
      const selected = includeExamQuestions
        ? state.practiceConfig
        : {
            subjectId: state.subjectFilter,
            topicIds: [],
            specificationRefs: [],
            paperId: "",
            mode: "mixed"
          };
      if (!selected?.subjectId) {
        throw new Error("Choose a subject in the filter before building a study session.");
      }
      const subject = state.subjects.find((record) => record.id === selected.subjectId);
      if (!subject) throw new Error("The selected subject is no longer available.");

      const availableMinutes = Number(el.studyAvailableMinutes?.value);
      const sessionMinutes = Number(el.studySessionMinutes?.value);
      if (!Number.isFinite(availableMinutes) || availableMinutes <= 0) {
        throw new Error("Enter the study time you have available in minutes.");
      }
      if (!Number.isFinite(sessionMinutes) || sessionMinutes <= 0) {
        throw new Error("Enter a positive soft session target in minutes.");
      }

      const breakAfterRaw = String(el.studyBreakAfterMinutes?.value || "").trim();
      const breakLengthRaw = String(el.studyBreakMinutes?.value || "").trim();
      if (Boolean(breakAfterRaw) !== Boolean(breakLengthRaw)) {
        throw new Error("Enter both break settings, or leave both blank.");
      }
      const breakAfterMinutes = breakAfterRaw ? Number(breakAfterRaw) : null;
      const breakLengthMinutes = breakLengthRaw ? Number(breakLengthRaw) : null;
      if (breakAfterMinutes !== null &&
          (!Number.isFinite(breakAfterMinutes) || breakAfterMinutes <= 0 ||
           !Number.isFinite(breakLengthMinutes) || breakLengthMinutes <= 0)) {
        throw new Error("Break settings must be positive numbers of minutes.");
      }

      const [cards, analyses, profileRecord, etaHistory] = await Promise.all([
        getDueCardsForDeck(subject.key, { limit: 999 }),
        getDueAnalysisNodesForSubject(subject.key, { limit: 999 }),
        typeof getLearnerProfile === "function" ? getLearnerProfile() : Promise.resolve(null),
        typeof getMemoryEtaHistory === "function" ? getMemoryEtaHistory() : Promise.resolve([])
      ]);
      const durationEstimateByQuestionId = includeExamQuestions
        ? buildQuestionDurationEstimates(selected.subjectId)
        : {};
      const plan = buildMixedLearningSessionPlan({
        memoryCards: cards || [],
        memoryAnalyses: analyses || [],
        memoryUserProfile: profileRecord?.profile || {},
        memoryEtaHistory: Array.isArray(etaHistory) ? etaHistory : [],
        questions: includeExamQuestions ? state.questions : [],
        attempts: includeExamQuestions ? state.attempts : [],
        examScope: includeExamQuestions ? {
          subjectId: selected.subjectId,
          topicIds: selected.topicIds,
          specificationRefs: selected.specificationRefs,
          paperId: selected.paperId
        } : {},
        examMode: selected.mode,
        durationEstimateByQuestionId,
        selfReportedAvailableMs: availableMinutes * 60000,
        sessionTargetMs: sessionMinutes * 60000,
        maxContinuousStudyMs: breakAfterMinutes == null ? null : breakAfterMinutes * 60000,
        recoveryBreakMs: breakLengthMinutes == null ? null : breakLengthMinutes * 60000,
        now: Date.now()
      });

      state.mixedMemoryRecords = [...(cards || []), ...(analyses || [])];
      state.mixedPlan = plan;
      renderMixedSessionPreview();
      setStatus("Mixed study session preview built.");
    } catch (error) {
      clearMixedSessionPreview();
      setStatus(error.message || "Could not build the mixed study session.", true);
    }
  }

  function currentQuestion() {
    return state.questions.find((question) => question.id === state.selectedId) || null;
  }

  function renderDetail() {
    const question = currentQuestion();
    if (!el.detail) return;
    if (!question) {
      el.detail.innerHTML = '<div class="eq-empty-detail"><i class="fa-solid fa-file-circle-question" aria-hidden="true"></i><h2>Select a question</h2><p>Choose a saved exam question or add a new one.</p></div>';
      return;
    }

    const metadata = [
      subjectLabel(question.context?.subjectId),
      question.context?.qualification,
      question.context?.examBoard,
      question.context?.paperYear,
      question.context?.paperSeries,
      question.context?.paperId ? "Paper " + question.context.paperId : "",
      question.context?.questionNumber ? "Question " + question.context.questionNumber : ""
    ].filter(Boolean);
    const topics = Array.isArray(question.context?.topicIds) ? question.context.topicIds : [];
    const skills = Array.isArray(question.context?.skillIds) ? question.context.skillIds : [];
    const parts = Array.isArray(question.parts) ? question.parts : [];
    const criteria = Array.isArray(question.markSchemeCriteria) ? question.markSchemeCriteria : [];
    const attempts = state.attempts
      .filter((attempt) => attempt.target?.id === question.id)
      .sort((a, b) => Number(b.occurredAt || 0) - Number(a.occurredAt || 0));
    const attemptExposure = attempts.length > 0
      ? "previously-seen"
      : (question.captureExposure || "unknown");
    const coldFirstEligible = attempts.length === 0 && attemptExposure === "unseen";

    el.detail.innerHTML = `
      <div class="eq-detail-header">
        <div>
          <p class="eq-eyebrow">${esc(metadata.join(" · ") || "Exam question")}</p>
          <h2>${esc(questionTitle(question))}</h2>
          <p class="eq-detail-sub">${esc(question.totalMarks == null ? "Marks not set" : question.totalMarks + " marks")} · content v${esc(question.contentVersion || 1)} · added ${esc(formatDate(question.createdAt))}</p>
        </div>
        <div class="eq-detail-actions">
          <button type="button" class="eq-btn" data-action="edit">Edit</button>
          ${question.status === "archived" ? '<button type="button" class="eq-btn" data-action="restore">Restore</button>' : '<button type="button" class="eq-btn subtle" data-action="archive">Archive</button>'}
        </div>
      </div>
      <section class="eq-content-block">
        <h3>Question</h3>
        <div class="eq-question-content">${esc(question.prompt)}</div>
        ${parts.length ? '<div class="eq-parts">' + parts.map((part, index) => `
          <div class="eq-part">
            <div class="eq-part-heading">${esc(part.label || "(" + (index + 1) + ")")} ${part.marks == null ? "" : "· " + esc(part.marks) + " marks"}</div>
            <div class="eq-question-content">${esc(part.prompt)}</div>
          </div>`).join("") + "</div>" : ""}
      </section>
      <details class="eq-mark-scheme">
        <summary>Reveal mark scheme</summary>
        <div class="eq-question-content">${esc(question.markScheme || "No mark scheme saved yet.")}</div>
        ${parts.some((part) => part.markScheme) ? '<div class="eq-parts">' + parts.map((part) => part.markScheme ? '<div class="eq-part"><strong>' + esc(part.label || "Part") + '</strong><div class="eq-question-content">' + esc(part.markScheme) + "</div></div>" : "").join("") + "</div>" : ""}
      </details>
      ${criteria.length ? '<section class="eq-structured-criteria"><h3>Structured criteria</h3><p>Optional learner-authored breakdown. The original mark scheme above remains authoritative; these criteria do not calculate the overall score.</p>' +
        criteria.map((criterion) => {
          const part = parts.find((item) => item.id === criterion.partId);
          const group = criterion.groupType && criterion.groupType !== "independent"
            ? criterion.groupType + (criterion.groupId ? " · " + criterion.groupId : "")
            : "";
          return '<div class="eq-criterion-view"><strong>' + esc(criterion.text) + '</strong>' +
            (criterion.marks == null ? "" : '<span>' + esc(criterion.marks) + ' marks</span>') +
            (part ? '<span>' + esc(part.label || "Part") + '</span>' : "") +
            (criterion.category ? '<span>' + esc(criterion.category) + '</span>' : "") +
            (group ? '<span>' + esc(group) + '</span>' : "") +
            (criterion.ruleText ? '<p>' + esc(criterion.ruleText) + '</p>' : "") +
            '</div>';
        }).join("") + '</section>' : ""}
      <div class="eq-meta-grid">
        ${topics.length ? '<div><span>Topics</span><strong>' + esc(topics.join(", ")) + "</strong></div>" : ""}
        ${skills.length ? '<div><span>Skills</span><strong>' + esc(skills.join(", ")) + "</strong></div>" : ""}
        ${question.provenance?.questionSourceLabel ? '<div><span>Question source</span><strong>' + esc(question.provenance.questionSourceLabel) + "</strong></div>" : ""}
        ${question.provenance?.markSchemeSourceLabel ? '<div><span>Mark scheme source</span><strong>' + esc(question.provenance.markSchemeSourceLabel) + "</strong></div>" : ""}
      </div>
      <section class="eq-attempt-section">
        <div class="eq-section-heading"><div><h3>Attempt this question</h3><p>Answer time and marking time are recorded separately.</p></div></div>
        <div class="eq-timing-row">
          <div><span>Answering</span><strong id="eqAnswerTimer">${esc(state.answeringTimeMs == null ? "Not recorded" : durationLabel(state.answeringTimeMs))}</strong></div>
          <button type="button" class="eq-btn" data-action="answer-timer">${state.answerStartedAt == null ? "Start answer timer" : "Finish answering"}</button>
          <div><span>Marking / review</span><strong id="eqMarkingTimer">${esc(state.markingDwellMs == null ? "Not recorded" : durationLabel(state.markingDwellMs))}</strong></div>
          <button type="button" class="eq-btn" data-action="marking-timer">${state.markingStartedAt == null ? "Start marking timer" : "Finish marking"}</button>
        </div>
        <form id="eqAttemptForm" class="eq-attempt-form">
          <label class="eq-editor-field">Your response
            <textarea name="responseText" rows="5" placeholder="Write or paste your answer here. This response is saved with this attempt."></textarea>
          </label>
          <label class="eq-editor-field">Review notes
            <textarea name="reviewNotes" rows="3" placeholder="What did you miss? What will you change or revisit?"></textarea>
          </label>
          <div class="eq-form-grid">
            <label>Practice mode
              <select id="eqAttemptMode" name="mode">
                <option value="cold-first-attempt" ${coldFirstEligible ? "" : "disabled"} ${coldFirstEligible ? "selected" : ""}>${attempts.length ? "Cold first attempt (already attempted)" : coldFirstEligible ? "Cold first attempt" : "Cold first attempt (requires unseen exposure)"}</option>
                <option value="topic-practice" ${coldFirstEligible ? "" : "selected"}>Topic practice</option>
                <option value="paper-practice">Paper practice</option>
                <option value="spaced-revisit">Spaced revisit</option>
              </select>
            </label>
            <label>Prior exposure
              <select id="eqExposure" name="exposure">
                <option value="unknown" ${attemptExposure === "unknown" ? "selected" : ""}>Unknown</option>
                <option value="unseen" ${attemptExposure === "unseen" ? "selected" : ""}>Not seen before</option>
                <option value="previously-seen" ${attemptExposure === "previously-seen" ? "selected" : ""}>Seen before</option>
              </select>
            </label>
            <label>Marking status
              <select id="eqMarkingStatus" name="markingStatus">
                <option value="self-marked" selected>Self-marked</option>
                <option value="externally-confirmed">Externally confirmed</option>
                <option value="unmarked">Not marked yet</option>
              </select>
            </label>
            <label>Marking source
              <select id="eqMarkingSource" name="markingSource">
                <option value="learner" selected>Myself</option>
                <option value="official-mark-scheme">Official mark scheme</option>
                <option value="other">Other</option>
                <option value="unknown">Unknown</option>
              </select>
            </label>
            <label>Marks awarded
              <input id="eqAwardedMarks" name="awardedMarks" type="number" min="0" step="0.5" placeholder="e.g. 5">
            </label>
            <label>Available marks
              <input id="eqAvailableMarks" name="availableMarks" type="number" min="0" step="0.5" value="${question.totalMarks == null ? "" : esc(question.totalMarks)}" placeholder="Total marks">
            </label>
            <label>Planned time (minutes)
              <input id="eqPlannedDuration" name="plannedDurationMinutes" type="number" min="0.5" step="0.5" value="${coldFirstEligible && question.totalMarks != null ? esc(question.totalMarks) : ""}" placeholder="Adjust the time target">
              <small>Initial guide for a cold first attempt: one minute per mark. Adjust it to suit the question.</small>
            </label>
            <label>Confidence before checking the mark scheme
              <select id="eqConfidence" name="confidence">
                <option value="" selected>Not recorded</option>
                <option value="0.25">Low</option>
                <option value="0.5">Moderate</option>
                <option value="0.75">High</option>
                <option value="1">Very high</option>
              </select>
              <small>How sure did you feel when you finished answering? Record it before checking the mark scheme where possible; leave it unrecorded rather than guess.</small>
            </label>
          </div>
          ${parts.length ? '<div class="eq-attempt-parts"><h4>Optional part marks and lost-mark diagnosis</h4><p>Select the reason(s) that best explain marks lost. Add a short note only when the preset codes need clarification.</p><p class="eq-lost-reason-explainer">Error Logs turn mistakes from Memory and exam practice into searchable evidence, helping you spot recurring weaknesses and direct your next revision session.</p>' +
            '<details class="eq-lost-reason-help"><summary>Show error-code definitions</summary><table><tbody>' +
              Object.entries(LOST_MARK_REASON_CODES).map(([code,label]) => '<tr><th scope="row">' + code + '</th><td>' + esc(label) + '</td></tr>').join("") +
            '</tbody></table></details>' + parts.map((part, index) =>
            '<div class="eq-part-mark-row">' +
              '<span>' + esc(part.label || "Part " + (index + 1)) + (part.marks == null ? "" : " / " + esc(part.marks)) + '</span>' +
              '<input type="number" step="0.5" min="0" max="' + (part.marks == null ? "" : esc(part.marks)) + '" data-attempt-part="' + esc(part.id) + '" placeholder="Awarded" ' + (part.marks == null ? "disabled" : "") + '>' +
              '<div class="eq-lost-reason-pills">' +
                Object.keys(LOST_MARK_REASON_CODES).map((code) =>
                  '<label class="eq-lost-reason-pill"><input type="checkbox" data-attempt-reason-code="' + esc(part.id) + '" value="' + code + '" aria-label="' + esc(LOST_MARK_REASON_CODES[code]) + '"><span><strong>' + code + '</strong></span></label>'
                ).join("") +
              '</div>' +

              '<input type="text" data-attempt-reason-note="' + esc(part.id) + '" placeholder="Additional detail (optional)" aria-label="Additional lost-mark detail for ' + esc(part.label || "part " + (index + 1)) + '">' +
            '</div>'
          ).join("") + "</div>" : ""}
          ${criteria.length ? '<div class="eq-attempt-criteria"><h4>Optional criterion evidence</h4><p>Leave criteria unrecorded when unsure. These notes do not replace the overall marks awarded.</p>' +
            criteria.map((criterion) => {
              const part = parts.find((item) => item.id === criterion.partId);
              const group = criterion.groupType && criterion.groupType !== "independent"
                ? criterion.groupType + (criterion.groupId ? " · " + criterion.groupId : "")
                : "";
              return '<div class="eq-criterion-attempt" data-attempt-criterion="' + esc(criterion.id) + '">' +
                '<div><strong>' + esc(criterion.text) + '</strong>' +
                (criterion.marks == null ? "" : '<span>' + esc(criterion.marks) + ' marks</span>') +
                (part ? '<span>' + esc(part.label || "Part") + '</span>' : "") +
                (group ? '<span>' + esc(group) + '</span>' : "") +
                (criterion.ruleText ? '<small>' + esc(criterion.ruleText) + '</small>' : "") + '</div>' +
                '<select data-criterion-status="' + esc(criterion.id) + '" aria-label="Outcome for ' + esc(criterion.text) + '">' +
                '<option value="">Not recorded</option><option value="achieved">Achieved</option><option value="missed">Missed</option>' +
                '<option value="partial">Partial</option><option value="uncertain">Uncertain</option><option value="not-applicable">Not applicable</option></select>' +
                (criterion.marks == null ? "" : '<input type="number" min="0" max="' + esc(criterion.marks) + '" step="0.5" data-criterion-awarded="' + esc(criterion.id) + '" placeholder="Marks earned" aria-label="Marks earned for ' + esc(criterion.text) + '">') +
                '<input type="text" data-criterion-reason="' + esc(criterion.id) + '" placeholder="Optional reason / note" aria-label="Reason for ' + esc(criterion.text) + '">' +
                '</div>';
            }).join("") + '</div>' : ""}
          <div class="eq-attempt-actions">
            <button type="submit" class="eq-btn primary">Save attempt</button>
            <button type="button" class="eq-btn subtle" data-action="reset-timers">Reset timings</button>
          </div>
        </form>
      </section>
      <section class="eq-history-section">
        <div class="eq-section-heading"><div><h3>Attempt history</h3><p>${attempts.length} recorded ${attempts.length === 1 ? "attempt" : "attempts"}</p></div></div>
        <div id="eqAttemptHistory">
          ${attempts.length ? attempts.map((attempt) => {
            const outcome = attempt.outcome || {};
            const revisions = state.markingRevisions
              .filter((revision) => revision.correctsAttemptId === attempt.id)
              .sort((left, right) => Number(left.revisionNumber) - Number(right.revisionNumber));
            const latestRevision = revisions[revisions.length - 1] || null;
            const effectiveOutcome = latestRevision?.outcome || outcome;
            const score = effectiveOutcome.awardedMarks == null || effectiveOutcome.availableMarks == null
              ? "Unmarked"
              : effectiveOutcome.awardedMarks + " / " + effectiveOutcome.availableMarks + " marks";
            const ratio = effectiveOutcome.scoreRatio == null ? "" : " · " + Math.round(effectiveOutcome.scoreRatio * 100) + "%";
            const originalScore = outcome.awardedMarks == null || outcome.availableMarks == null
              ? "Unmarked" : outcome.awardedMarks + " / " + outcome.availableMarks + " marks";
            const correctionSummary = latestRevision
              ? '<span>Corrected from original ' + esc(originalScore) + ' · revision #' + esc(latestRevision.revisionNumber) +
                ' · ' + esc(effectiveOutcome.markingStatus) + ' / ' + esc(effectiveOutcome.markingSource) + '</span>'
              : "";
            const response = String(attempt.responseText || "");
            const notes = String(attempt.reviewNotes || "");
            const savedText = response || notes
              ? '<details class="eq-attempt-response"><summary>View response and review notes</summary>' +
                (response ? '<div><strong>Response</strong><p>' + esc(response) + '</p></div>' : "") +
                (notes ? '<div><strong>Review notes</strong><p>' + esc(notes) + '</p></div>' : "") +
                '</details>'
              : "";
            const version = getExamQuestionContentVersion(question, attempt.questionVersion);
            const criterionDefinitions = version?.markSchemeCriteria || [];
            const criterionHistory = (Array.isArray(attempt.criterionOutcomes) ? attempt.criterionOutcomes : [])
              .map((outcome) => {
                const definition = criterionDefinitions.find((item) => item.id === outcome.criterionId);
                const label = definition?.text || outcome.criterionId;
                const status = outcome.status === "not-applicable" ? "Not applicable" :
                  outcome.status.charAt(0).toUpperCase() + outcome.status.slice(1);
                const marks = outcome.awardedMarks == null || outcome.availableMarks == null
                  ? "" : " · " + outcome.awardedMarks + "/" + outcome.availableMarks;
                const reason = outcome.reason ? " · " + outcome.reason : "";
                return '<li><strong>' + esc(label) + '</strong> — ' + esc(status + marks + reason) + '</li>';
              }).join("");
            const criterionHistoryHtml = criterionHistory
              ? '<details class="eq-attempt-response"><summary>View criterion evidence</summary><ul>' + criterionHistory + '</ul></details>'
              : "";
            const correctionHistoryHtml = revisions.length
              ? '<details class="eq-attempt-response"><summary>Marking revision history (' + revisions.length + ')</summary>' +
                '<p>Original attempt: ' + esc(originalScore) + ' · ' + esc(outcome.markingStatus || "unmarked") + ' / ' + esc(outcome.markingSource || "unknown") + '</p>' +
                revisions.map((revision) => '<p>Revision #' + esc(revision.revisionNumber) + ': ' +
                  esc(revision.outcome.awardedMarks + ' / ' + revision.outcome.availableMarks + ' marks') +
                  ' · ' + esc(revision.outcome.markingStatus) + ' / ' + esc(revision.outcome.markingSource) +
                  ' · ' + esc(formatDate(revision.occurredAt)) + '<br>' + esc(revision.correctionReason) + '</p>').join("") +
                '</details>'
              : "";
            const correctionFormHtml = typeof persistExamQuestionMarkingRevision === "function"
              ? '<details class="eq-marking-correction"><summary>Correct marking</summary>' +
                '<form data-marking-correction-form data-attempt-id="' + esc(attempt.id) + '">' +
                  '<p>Append a new marking revision. The original attempt and any earlier revisions remain unchanged.</p>' +
                  '<div class="eq-form-grid">' +
                    '<label>Marks awarded<input type="number" name="awardedMarks" min="0" step="0.5" required value="' +
                      (effectiveOutcome.awardedMarks == null ? "" : esc(effectiveOutcome.awardedMarks)) + '"></label>' +
                    '<label>Available marks<input type="number" name="availableMarks" min="0.5" step="0.5" required value="' +
                      esc(effectiveOutcome.availableMarks ?? version?.totalMarks ?? question.totalMarks ?? "") + '"></label>' +
                    '<label>Marking status<select name="markingStatus" required>' +
                      ['self-marked','externally-confirmed'].map((value) =>
                        '<option value="' + value + '"' + ((effectiveOutcome.markingStatus === value || ((!effectiveOutcome.markingStatus || effectiveOutcome.markingStatus === "unmarked") && value === "self-marked")) ? " selected" : "") + '>' + value + '</option>'
                      ).join("") + '</select></label>' +
                    '<label>Marking source<select name="markingSource" required>' +
                      ['learner','official-mark-scheme','other'].map((value) =>
                        '<option value="' + value + '"' + ((effectiveOutcome.markingSource === value || ((!effectiveOutcome.markingSource || effectiveOutcome.markingSource === "unknown") && value === "learner")) ? " selected" : "") + '>' + value + '</option>'
                      ).join("") + '</select></label>' +
                  '</div>' +
                  '<label>Why is this being corrected?<textarea name="correctionReason" rows="2" required placeholder="Explain the marking correction and its source."></textarea></label>' +
                  '<button type="submit" class="eq-btn">Save correction revision</button>' +
                '</form></details>'
              : "";
            const planned = attempt.timing?.plannedDurationMs == null
              ? ""
              : '<span>Target ' + esc(durationLabel(attempt.timing.plannedDurationMs)) + '</span>';
            return '<div class="eq-history-row"><div><strong>' + esc(score + ratio) + '</strong><span>' + esc(attempt.attempt?.mode || "Practice") + ' · ' + esc(formatDate(attempt.occurredAt)) + '</span>' + correctionSummary + savedText + criterionHistoryHtml + correctionHistoryHtml + correctionFormHtml + '</div><div><span>Answer ' + esc(durationLabel(attempt.timing?.answeringTimeMs)) + '</span>' + planned + '<span>Mark ' + esc(durationLabel(attempt.timing?.markingDwellMs)) + '</span></div></div>';
          }).join("") : '<div class="eq-empty">No attempts recorded yet.</div>'}
        </div>
      </section>
    `;

    el.attemptForm = $("eqAttemptForm");
    el.attemptMode = $("eqAttemptMode");
    el.exposure = $("eqExposure");
    el.markingStatus = $("eqMarkingStatus");
    el.markingSource = $("eqMarkingSource");
    el.awardedMarks = $("eqAwardedMarks");
    el.availableMarks = $("eqAvailableMarks");
    el.confidence = $("eqConfidence");
    el.plannedDuration = $("eqPlannedDuration");
    el.answerTimer = $("eqAnswerTimer");
    el.markingTimer = $("eqMarkingTimer");
    bindDetailActions(question);
  }

  function bindDetailActions(question) {
    el.detail.querySelectorAll("[data-action]").forEach((button) => {
      button.addEventListener("click", async () => {
        const action = button.dataset.action;
        if (action === "edit") openEditor(question);
        if (action === "archive") {
          if (!confirm("Archive this question? Its attempts will be preserved.")) return;
          try {
            await archiveExamQuestion(question.id);
            await reload();
            if (state.practiceConfig) buildPracticeQueue({ silent: true, useStored: true });
            render();
            setStatus("Question archived.");
          } catch (error) { setStatus(error.message || "Could not archive question.", true); }
        }
        if (action === "restore") {
          try {
            await saveExamQuestion({ ...question, status: "active" });
            await reload();
            render();
            setStatus("Question restored.");
          } catch (error) { setStatus(error.message || "Could not restore question.", true); }
        }
        if (action === "answer-timer") {
          if (state.answerStartedAt == null) {
            if (state.markingStartedAt != null) {
              state.markingDwellMs = Math.max(0, Date.now() - state.markingStartedAt);
              state.markingStartedAt = null;
            }
            state.answerStartedAt = Date.now();
            state.answeringTimeMs = null;
          } else {
            state.answeringTimeMs = Math.max(0, Date.now() - state.answerStartedAt);
            state.answerStartedAt = null;
          }
          updateTimerButtons();
          renderAttemptTiming();
        }
        if (action === "marking-timer") {
          if (state.markingStartedAt == null) {
            if (state.answerStartedAt != null) {
              state.answeringTimeMs = Math.max(0, Date.now() - state.answerStartedAt);
              state.answerStartedAt = null;
            }
            state.markingStartedAt = Date.now();
            state.markingDwellMs = null;
          } else {
            state.markingDwellMs = Math.max(0, Date.now() - state.markingStartedAt);
            state.markingStartedAt = null;
          }
          updateTimerButtons();
          renderAttemptTiming();
        }
        if (action === "reset-timers") {
          resetAttemptTiming();
        }
      });
    });
    el.attemptForm?.addEventListener("change", (event) => {
      if (event.target === el.attemptMode && el.exposure) {
        if (el.attemptMode.value === "cold-first-attempt") el.exposure.value = "unseen";
      }
      if (event.target === el.markingStatus) {
        const unmarked = el.markingStatus.value === "unmarked";
        if (el.awardedMarks) el.awardedMarks.disabled = unmarked;
        if (el.availableMarks) el.availableMarks.disabled = unmarked;
        const suggestedSource = {
          "self-marked": "learner",
          "externally-confirmed": "official-mark-scheme",
          "unmarked": "unknown"
        }[el.markingStatus.value];
        if (suggestedSource && el.markingSource) el.markingSource.value = suggestedSource;
      }
    });
    el.attemptForm?.addEventListener("submit", saveAttempt);
    el.detail.querySelectorAll("[data-marking-correction-form]").forEach((form) => {
      form.addEventListener("submit", saveMarkingCorrection);
    });
  }

  async function saveMarkingCorrection(event) {
    event.preventDefault();
    if (typeof persistExamQuestionMarkingRevision !== "function") return;
    const form = event.currentTarget;
    const attemptId = String(form.dataset.attemptId || "");
    const attempt = state.attempts.find((row) => row.id === attemptId);
    if (!attempt) {
      setStatus("The original attempt is no longer available. Refresh the question before correcting it.", true);
      return;
    }
    const question = state.questions.find((row) => row.id === attempt.target?.id);
    if (!question) {
      setStatus("The question for this attempt is no longer available.", true);
      return;
    }
    try {
      const formData = new FormData(form);
      const awardedMarks = Number(formData.get("awardedMarks"));
      const availableMarks = Number(formData.get("availableMarks"));
      const revisions = state.markingRevisions
        .filter((revision) => revision.correctsAttemptId === attempt.id)
        .sort((left, right) => Number(left.revisionNumber) - Number(right.revisionNumber));
      const previous = revisions[revisions.length - 1] || null;
      const occurredAt = Math.max(Date.now(), Number(previous?.occurredAt || attempt.occurredAt) + 1);
      const revision = createExamQuestionMarkingRevisionEvidence({
        revisionId: crypto.randomUUID(),
        occurredAt,
        questionId: question.id,
        correctsAttemptId: attempt.id,
        questionVersion: attempt.questionVersion,
        revisionNumber: revisions.length + 1,
        supersedesRevisionId: previous?.id || null,
        awardedMarks,
        availableMarks,
        markingStatus: String(formData.get("markingStatus") || ""),
        markingSource: String(formData.get("markingSource") || ""),
        correctionReason: String(formData.get("correctionReason") || "")
      });
      await persistExamQuestionMarkingRevision(revision);
      await reload();
      const refreshedQuestion = state.questions.find((row) => row.id === question.id);
      if (refreshedQuestion) renderDetail(refreshedQuestion);
      setStatus("Saved marking correction revision #" + revision.revisionNumber + ". The original attempt remains unchanged.");
    } catch (error) {
      setStatus(error.message || "Could not save marking correction.", true);
    }
  }

  async function saveAttempt(event) {
    event.preventDefault();
    const attemptForm = event.currentTarget;
    const question = currentQuestion();
    if (!question) return;
    try {
      const form = new FormData(attemptForm);
      let answeringTimeMs = state.answeringTimeMs;
      if (state.answerStartedAt != null) answeringTimeMs = Math.max(0, Date.now() - state.answerStartedAt);
      let markingDwellMs = state.markingDwellMs;
      if (state.markingStartedAt != null) markingDwellMs = Math.max(0, Date.now() - state.markingStartedAt);

      const plannedMinutesRaw = String(form.get("plannedDurationMinutes") || "").trim();
      const plannedMinutes = plannedMinutesRaw === "" ? null : Number(plannedMinutesRaw);
      if (plannedMinutes !== null && (!Number.isFinite(plannedMinutes) || plannedMinutes <= 0)) {
        throw new Error("Planned time must be a positive number of minutes.");
      }
      const plannedDurationMs = plannedMinutes === null ? null : Math.round(plannedMinutes * 60000);
      const markedStatus = String(form.get("markingStatus") || "unmarked");
      const awardedRaw = String(form.get("awardedMarks") || "").trim();
      const availableRaw = String(form.get("availableMarks") || "").trim();
      if (markedStatus !== "unmarked" && (!awardedRaw || !availableRaw)) {
        throw new Error("Enter both marks awarded and available marks, or choose 'Not marked yet'.");
      }
      if (markedStatus === "unmarked" && (awardedRaw || availableRaw)) {
        throw new Error("Choose a marking status before saving entered marks.");
      }
      const hasMarks = markedStatus !== "unmarked" && awardedRaw !== "" && availableRaw !== "";
      const criterionOutcomes = [];
      el.attemptForm.querySelectorAll("[data-criterion-status]").forEach((input) => {
        const criterionId = input.dataset.criterionStatus;
        const status = String(input.value || "");
        const awardedInput = el.attemptForm.querySelector('[data-criterion-awarded="' + CSS.escape(criterionId) + '"]');
        const awardedRaw = String(awardedInput?.value || "").trim();
        const reasonInput = el.attemptForm.querySelector('[data-criterion-reason="' + CSS.escape(criterionId) + '"]');
        const reason = String(reasonInput?.value || "").trim();
        if (!status && !awardedRaw && !reason) return;
        if (!status) throw new Error("Choose a criterion outcome before saving its marks or note.");
        const definition = (question.markSchemeCriteria || []).find((item) => item.id === criterionId);
        if (awardedRaw && definition?.marks == null) {
          throw new Error("A criterion needs an available mark value before recording marks earned.");
        }
        if (awardedRaw && Number(awardedRaw) > Number(definition.marks)) {
          throw new Error("Criterion marks earned cannot exceed its available marks.");
        }
        if (status === "partial" && !awardedRaw) {
          throw new Error("Enter the marks earned for a partial criterion outcome.");
        }
        criterionOutcomes.push({
          criterionId,
          status,
          awardedMarks: awardedRaw ? Number(awardedRaw) : null,
          availableMarks: awardedRaw ? Number(definition.marks) : null,
          objectiveIds: definition.objectiveIds || [],
          reason
        });
      });

      const partRows = [];
      el.attemptForm.querySelectorAll("[data-attempt-part]").forEach((input) => {
        const value = String(input.value || "").trim();
        const partId = input.dataset.attemptPart;
        const lostMarkReasonCodes = [...el.attemptForm.querySelectorAll('[data-attempt-reason-code="' + CSS.escape(partId) + '"]:checked')]
          .map((checkbox) => checkbox.value);
        const reasonNote = String(el.attemptForm.querySelector('[data-attempt-reason-note="' + CSS.escape(partId) + '"]')?.value || "").trim();
        if (!value && !lostMarkReasonCodes.length && !reasonNote) return;
        const part = (question.parts || []).find((item) => item.id === partId);
        if (!part) return;
        partRows.push({
          partId: part.id,
          awardedMarks: value ? Number(value) : null,
          availableMarks: part.marks,
          objectiveIds: part.objectiveIds || [],
          skillIds: part.skillIds || [],
          topicIds: part.topicIds || [],
          lostMarkReasonCodes,
          lostMarkReasonNote: reasonNote
        });
      });

      const evidence = createExamQuestionAttemptEvidence({
        attemptId: crypto.randomUUID(),
        occurredAt: Date.now(),
        sessionId: state.sessionId,
        questionId: question.id,
        completedActionIds: Array.isArray(context.actionIds) ? context.actionIds : [],
        questionVersion: question.contentVersion,
        mode: form.get("mode"),
        exposure: form.get("exposure"),
        answeringTimeMs,
        markingDwellMs,
        plannedDurationMs,
        confidence: form.get("confidence") === "" ? null : Number(form.get("confidence")),
        awardedMarks: hasMarks ? Number(awardedRaw) : null,
        availableMarks: hasMarks ? Number(availableRaw) : null,
        parts: partRows,
        criterionOutcomes,
        responseText: form.get("responseText"),
        reviewNotes: form.get("reviewNotes"),
        markingStatus: hasMarks ? markedStatus : "unmarked",
        markingSource: hasMarks ? String(form.get("markingSource") || "unknown") : "unknown",
        context: question.context,
        provenance: question.provenance
      });
      await persistExamQuestionAttempt(evidence);
      await reload();
      if (state.practiceConfig) buildPracticeQueue({ silent: true, useStored: true });
      resetAttemptTiming();
      render();
      setStatus("Attempt saved.");
    } catch (error) {
      setStatus(error.message || "Could not save attempt.", true);
    }
  }

  function renderPartEditor(parts = []) {
    if (!el.parts) return;
    const rows = parts.map((part, index) => `
      <div class="eq-editor-part" data-part-row data-part-id="${esc(part.id || "")}">
        <div class="eq-part-editor-heading"><strong>Part ${index + 1}</strong><button type="button" class="eq-btn subtle" data-remove-part>Remove</button></div>
        <div class="eq-form-grid">
          <label>Label<input name="partLabel" data-part-label value="${esc(part.label || "")}" placeholder="(a)"></label>
          <label>Marks<input name="partMarks" data-part-marks type="number" min="0" step="0.5" value="${part.marks == null ? "" : esc(part.marks)}"></label>
        </div>
        <label>Part prompt<textarea data-part-prompt rows="2" placeholder="Enter the part prompt">${esc(part.prompt || "")}</textarea></label>
        <label>Part mark scheme<textarea data-part-scheme rows="2" placeholder="Optional part mark scheme">${esc(part.markScheme || "")}</textarea></label>
        <div class="eq-form-grid">
          <label>Topics<select data-part-topics multiple size="3" aria-label="Topics for part ${index + 1}">${topicOptionsHtml(el.subject?.value, part.topicIds || [])}</select></label>
          <label>Skill IDs<input data-part-skills value="${esc((part.skillIds || []).join(", "))}" placeholder="comma-separated"></label>
          <label>Learning objective IDs<input data-part-objectives value="${esc((part.objectiveIds || []).join(", "))}" placeholder="stable IDs; explicit mapping"></label>
        </div>
      </div>
    `).join("");
    el.parts.innerHTML = rows || '<p class="eq-helper">No parts added. A single-question format works just as well.</p>';
  }

  function readPartEditor() {
    return [...el.parts.querySelectorAll("[data-part-row]")].map((row) => {
      const input = (selector) => row.querySelector(selector)?.value || "";
      return {
        id: row.dataset.partId || crypto.randomUUID(),
        label: input("[data-part-label]"),
        prompt: input("[data-part-prompt]"),
        marks: input("[data-part-marks]") === "" ? null : Number(input("[data-part-marks]")),
        markScheme: input("[data-part-scheme]"),
        topicIds: selectedValues(row.querySelector("[data-part-topics]")),
        skillIds: list(input("[data-part-skills]")),
        objectiveIds: list(input("[data-part-objectives]"))
      };
    }).filter((part) => part.prompt.trim() || part.markScheme.trim() || part.label.trim());
  }

  function readCriterionEditor({ includeEmpty = false } = {}) {
    if (!el.criteria) return [];
    return [...el.criteria.querySelectorAll("[data-criterion-row]")].map((row) => {
      const input = (selector) => row.querySelector(selector)?.value || "";
      const marks = input("[data-criterion-marks]");
      return {
        id: row.dataset.criterionId || crypto.randomUUID(),
        text: input("[data-criterion-text]").trim(),
        marks: marks === "" ? null : Number(marks),
        partId: input("[data-criterion-part]"),
        category: input("[data-criterion-category]").trim(),
        groupId: input("[data-criterion-group-id]").trim(),
        groupType: input("[data-criterion-group-type]") || "independent",
        ruleText: input("[data-criterion-rule]").trim(),
        objectiveIds: list(input("[data-criterion-objectives]"))
      };
    }).filter((criterion) => includeEmpty || criterion.text);
  }

  function renderCriterionEditor(criteria = [], parts = []) {
    if (!el.criteria) return;
    const partOptions = ['<option value="">Whole question</option>',
      ...parts.map((part, index) => '<option value="' + esc(part.id) + '">' +
        esc(part.label || "Part " + (index + 1)) + '</option>')
    ];
    const rows = criteria.map((criterion, index) => {
      const missingPart = criterion.partId && !parts.some((part) => part.id === criterion.partId);
      const options = missingPart
        ? [...partOptions, '<option value="' + esc(criterion.partId) + '">Missing part: ' + esc(criterion.partId) + '</option>']
        : partOptions;
      return '<div class="eq-criterion-editor" data-criterion-row data-criterion-id="' + esc(criterion.id || crypto.randomUUID()) + '">' +
        '<div class="eq-part-editor-heading"><strong>Criterion ' + (index + 1) + '</strong><button type="button" class="eq-btn subtle" data-remove-criterion>Remove</button></div>' +
        '<label>Criterion text<textarea rows="2" data-criterion-text placeholder="One independently assessable point or requirement">' + esc(criterion.text || "") + '</textarea></label>' +
        '<div class="eq-form-grid">' +
          '<label>Marks<input type="number" min="0" step="0.5" data-criterion-marks value="' + (criterion.marks == null ? "" : esc(criterion.marks)) + '" placeholder="Optional"></label>' +
          '<label>Part<select data-criterion-part>' + options.join("") + '</select></label>' +
          '<label>Category<input data-criterion-category value="' + esc(criterion.category || "") + '" placeholder="Knowledge, method, application…"></label>' +
          '<label>Learning objective IDs<input data-criterion-objectives value="' + esc((criterion.objectiveIds || []).join(", ")) + '" placeholder="stable IDs; explicit mapping"></label>' +
          '<label>Rule type<select data-criterion-group-type>' +
            ['independent','alternative','conditional','grouped','holistic'].map((type) =>
              '<option value="' + type + '"' + ((criterion.groupType || "independent") === type ? " selected" : "") + '>' + type + '</option>'
            ).join("") + '</select></label>' +
          '<label>Group ID<input data-criterion-group-id value="' + esc(criterion.groupId || "") + '" placeholder="Required for grouped rules"></label>' +
        '</div>' +
        '<label>Rule / interpretation notes<textarea rows="2" data-criterion-rule placeholder="Explain alternatives, dependencies, or holistic judgement">' + esc(criterion.ruleText || "") + '</textarea></label>' +
      '</div>';
    }).join("");
    el.criteria.innerHTML = rows || '<p class="eq-helper">No structured criteria. The original mark scheme remains available as written; add criteria only when a checklist is a faithful representation.</p>';
    el.criteria.querySelectorAll("[data-criterion-part]").forEach((select, index) => {
      const criterion = criteria[index];
      if (criterion?.partId) select.value = criterion.partId;
    });
  }

  function openEditor(question = null) {
    resetAttemptTiming();
    state.editingId = question?.id || null;
    el.editorTitle.textContent = question ? "Edit question" : "Add an exam question";
    el.detail.hidden = true;
    el.editor.hidden = false;
    const form = el.editorForm;
    form.reset();
    const set = (name, value) => {
      const field = form.elements.namedItem(name);
      if (field) field.value = value == null ? "" : String(value);
    };
    set("prompt", question?.prompt || "");
    set("markScheme", question?.markScheme || "");
    set("totalMarks", question?.totalMarks ?? "");
    set("initialExposure", question?.captureExposure || "unknown");
    if (el.saveStartCold) el.saveStartCold.hidden = !!question;
    set("subjectId", question?.context?.subjectId || state.subjectFilter || "");
    set("qualification", question?.context?.qualification || "A-level");
    set("examBoard", question?.context?.examBoard || "");
    set("specificationRefs", (question?.context?.specificationRefs || []).join(", "));
    set("skillIds", (question?.context?.skillIds || []).join(", "));
    set("paperId", question?.context?.paperId || "");
    set("paperYear", question?.context?.paperYear || "");
    set("paperSeries", question?.context?.paperSeries || "");
    set("paperNumber", question?.context?.paperNumber || "");
    set("questionNumber", question?.context?.questionNumber || "");
    set("tags", (question?.tags || []).join(", "));
    set("questionSourceLabel", question?.provenance?.questionSourceLabel || "");
    set("questionSourceUrl", question?.provenance?.questionSourceUrl || "");
    set("markSchemeSourceLabel", question?.provenance?.markSchemeSourceLabel || "");
    set("markSchemeSourceUrl", question?.provenance?.markSchemeSourceUrl || "");
    el.subject.value = question?.context?.subjectId || state.subjectFilter || "";
    renderTopicSelect(el.topicIds, el.subject.value, question?.context?.topicIds || []);
    renderPartEditor(question?.parts || []);
    renderCriterionEditor(question?.markSchemeCriteria || [], question?.parts || []);
    updateColdStartAvailability();
  }

  function closeEditor() {
    el.editor.hidden = true;
    el.detail.hidden = false;
    state.editingId = null;
  }

  async function saveQuestion(event) {
    event.preventDefault();
    const form = new FormData(el.editorForm);
    const existing = state.questions.find((question) => question.id === state.editingId);
    const initialExposure = String(form.get("initialExposure") || "unknown");
    const startColdAttempt = !existing && event.submitter?.value === "start-cold";
    const totalMarksRaw = String(form.get("totalMarks") || "").trim();
    const totalMarks = totalMarksRaw === "" ? null : Number(totalMarksRaw);
    if (startColdAttempt && (initialExposure !== "unseen" || !Number.isFinite(totalMarks) || totalMarks <= 0)) {
      setStatus("A timed first attempt requires an explicitly unseen question and its available marks.", true);
      return;
    }
    const partRows = readPartEditor();
    const markSchemeCriteria = readCriterionEditor();

    try {
      const saved = await saveExamQuestion({
        ...(existing || {}),
        id: state.editingId || undefined,
        prompt: String(form.get("prompt") || ""),
        markScheme: String(form.get("markScheme") || ""),
        totalMarks,
        captureExposure: initialExposure,
        parts: partRows,
        markSchemeCriteria,
        context: {
          subjectId: String(form.get("subjectId") || ""),
          qualification: String(form.get("qualification") || ""),
          examBoard: String(form.get("examBoard") || ""),
          specificationRefs: list(form.get("specificationRefs")),
          topicIds: selectedValues(el.topicIds),
          skillIds: list(form.get("skillIds")),
          paperId: String(form.get("paperId") || ""),
          paperYear: String(form.get("paperYear") || ""),
          paperSeries: String(form.get("paperSeries") || ""),
          paperNumber: String(form.get("paperNumber") || ""),
          questionNumber: String(form.get("questionNumber") || "")
        },
        provenance: {
          questionSource: "user-captured",
          questionSourceLabel: String(form.get("questionSourceLabel") || ""),
          questionSourceUrl: String(form.get("questionSourceUrl") || ""),
          markSchemeSource: String(form.get("markSchemeSourceLabel") || ""),
          markSchemeSourceLabel: String(form.get("markSchemeSourceLabel") || ""),
          markSchemeSourceUrl: String(form.get("markSchemeSourceUrl") || "")
        },
        tags: list(form.get("tags")),
        status: existing?.status || "active"
      });
      state.selectedId = saved.id;
      await reload();
      if (state.practiceConfig) buildPracticeQueue({ silent: true, useStored: true });
      closeEditor();
      render();
      // Exposure is learner-supplied capture context, not inferred from upload.
      if (el.exposure) el.exposure.value = initialExposure;
      if (startColdAttempt) {
        state.answerStartedAt = Date.now();
        state.answeringTimeMs = null;
        renderDetail();
        if (el.attemptMode) el.attemptMode.value = "cold-first-attempt";
        if (el.exposure) el.exposure.value = "unseen";
        renderAttemptTiming();
        setStatus("Question saved. Your timed first attempt has started.");
      } else {
        setStatus(existing ? "Question updated." : "Question saved.");
      }
    } catch (error) {
      setStatus(error.message || "Could not save question.", true);
    }
  }

  function render() {
    renderList();
    renderPracticeQueue();
    renderDetail();
    renderAttemptTiming();
  }

  async function reload() {
    const [questions, attempts, markingRevisions] = await Promise.all([
      getAllExamQuestions(),
      getAllExamQuestionAttempts(),
      getAllExamQuestionMarkingRevisions()
    ]);
    state.questions = questions || [];
    state.attempts = attempts || [];
    state.markingRevisions = markingRevisions || [];
    if (context.questionId && state.questions.some((question) => question.id === context.questionId)) {
      state.selectedId = context.questionId;
    } else if (!state.selectedId || !state.questions.some((question) => question.id === state.selectedId)) {
      state.selectedId = visibleQuestions()[0]?.id || null;
    }
  }

  el.add?.addEventListener("click", () => openEditor());
  el.buildPractice?.addEventListener("click", () => buildPracticeQueue());
  el.buildMixedPlan?.addEventListener("click", buildMixedSessionPreview);
  el.clearMixedPlan?.addEventListener("click", clearMixedSessionPreview);
  el.clearPractice?.addEventListener("click", () => {
    state.practiceQueue = null;
    state.practiceConfig = null;
    clearMixedSessionPreview();
    renderPracticeQueue();
    if (el.scopeTopics) el.scopeTopics.selectedIndex = -1;
    if (el.scopeSpecs) el.scopeSpecs.value = "";
    if (el.scopePaperId) el.scopePaperId.value = "";
  });
  el.practiceList?.addEventListener("click", (event) => {
    const row = event.target.closest("[data-practice-question-id]");
    if (!row) return;
    state.selectedId = row.dataset.practiceQuestionId;
    resetAttemptTiming();
    render();
  });
  el.search?.addEventListener("input", () => {
    state.query = el.search.value.trim();
    renderList();
  });
  el.subjectFilter?.addEventListener("change", () => {
    state.subjectFilter = el.subjectFilter.value;
    state.selectedId = null;
    renderScopeTopicOptions([]);
    if (state.practiceConfig) {
      state.practiceConfig.subjectId = state.subjectFilter;
      state.practiceConfig.topicIds = [];
      buildPracticeQueue({ silent: true, useStored: true });
    }
    render();
  });
  el.archivedFilter?.addEventListener("change", () => {
    state.includeArchived = el.archivedFilter.checked;
    state.selectedId = null;
    render();
  });
  el.list?.addEventListener("click", (event) => {
    const row = event.target.closest("[data-question-id]");
    if (!row) return;
    state.selectedId = row.dataset.questionId;
    resetAttemptTiming();
    render();
  });
  el.editorForm?.addEventListener("submit", saveQuestion);
  el.captureExposure?.addEventListener("change", updateColdStartAvailability);
  el.totalMarks?.addEventListener("input", updateColdStartAvailability);
  el.subject?.addEventListener("change", () => {
    renderTopicSelect(el.topicIds, el.subject.value, []);
    const parts = readPartEditor().map((part) => ({ ...part, topicIds: [] }));
    renderPartEditor(parts);
  });
  el.editor?.addEventListener("click", (event) => {
    if (event.target.closest("[data-cancel-editor]")) {
      closeEditor();
      render();
    }
  });
  el.editorForm?.addEventListener("click", (event) => {
    if (event.target.closest("[data-add-part]")) {
      const current = readPartEditor();
      current.push({ id: crypto.randomUUID() });
      renderPartEditor(current);
      renderCriterionEditor(readCriterionEditor(), current);
      const rows = el.parts.querySelectorAll("[data-part-row]");
      if (rows.length) rows[rows.length - 1].querySelector("[data-part-prompt]")?.focus();
    }
    if (event.target.closest("[data-add-criterion]")) {
      const current = readCriterionEditor({ includeEmpty: true });
      current.push({ id: crypto.randomUUID(), groupType: "independent" });
      renderCriterionEditor(current, readPartEditor());
      const rows = el.criteria.querySelectorAll("[data-criterion-row]");
      if (rows.length) rows[rows.length - 1].querySelector("[data-criterion-text]")?.focus();
    }
    const removeCriterion = event.target.closest("[data-remove-criterion]");
    if (removeCriterion) removeCriterion.closest("[data-criterion-row]")?.remove();
    const remove = event.target.closest("[data-remove-part]");
    if (remove) {
      const row = remove.closest("[data-part-row]");
      row?.remove();
      renderCriterionEditor(readCriterionEditor(), readPartEditor());
    }
  });
  try {
    const [subjects, topics] = await Promise.all([getSubjects(), getAllTopics()]);
    state.subjects = subjects || [];
    state.topics = topics || [];
    if (!state.subjectFilter && context.subject) {
      state.subjectFilter = state.subjects.find((subject) => subject.key === context.subject)?.id || "";
    }
    renderSubjects();
    await reload();
    if (context.questionId && state.questions.some((question) => question.id === context.questionId)) {
      state.selectedId = context.questionId;
    }
    render();
    if (context.subjectId) {
      state.subjectFilter = context.subjectId;
      el.subjectFilter.value = context.subjectId;
      render();
    } else if (context.intent === "new-question") {
      openEditor();
    }
  } catch (error) {
    setStatus(error.message || "Could not load the question bank.", true);
  }

  window.__neuronetExamQuestionCleanup = () => {
    state.disposed = true;
    if (statusTimer) clearTimeout(statusTimer);
    clearInterval(elapsedTimer);
  };
}
