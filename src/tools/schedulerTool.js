import { buildMixedLearningSessionPlan } from "./mixedLearningSessionPolicy.js";
import { normalizeUserLearningProfile } from "./learnerProfilePolicy.js";
import { recommendTopicRevisions } from "./topicRevisionPolicy.js";
import {
  buildTopicStudySessions,
  topicRevisionIdsCoveredBySessions,
  TOPIC_SESSION_PLANNING_POLICY_VERSION
} from "./topicSessionPlanningPolicy.js";
import { normalizeSchedulerDecisionFactors } from "./schedulerDecisionExplanation.js";
import { summarizeTopicEvidence } from "./topicEvidencePolicy.js";
import {
  MEMORY_RETENTION_RISK_PRIORITY_POLICY_VERSION
} from "./memoryCandidatePolicy.js";
import { estimateQuestionDurationMs, estimateMemoryActivityDurations } from "./attemptTimingPolicy.js";
import { estimateCardsMs, hasObservedCardPace } from "./sessionEta.js";
import {
  getRetentionCalibrationState,
  rebuildRetentionCalibrationStates
} from "./retentionCalibrationHistory.js";
import { processMemoryRetentionAttempt } from "./retentionSessionAdapter.js";
import { buildSchedulerSourceSnapshot } from "./schedulerSourceAdapter.js";
import { addDays } from "./commitmentsModel.js";
import { COMMITMENT_LOOKAHEAD_DAYS, projectCommitmentWorkload } from "./commitmentWorkloadPolicy.js";
import { projectTodoEssentialWorkCandidates } from "./todoEssentialWorkloadPolicy.js";
import { collectSchedulerRevisionReservations, findSchedulerRevisionSequenceConflicts } from "./schedulerRevisionReservationPolicy.js";
import {
  SCHEDULER_REPLAN_TRIGGER_POLICY_VERSION,
  classifySchedulerReplanTrigger,
  consumeExpectedSchedulerSessionSave,
  isSchedulerRemoteSourceRefresh
} from "./schedulerReplanTriggerPolicy.js";
import { SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION, createSchedulerSourceWatermarks, compareSchedulerSourceWatermarks } from "./schedulerSourceWatermarkPolicy.js";
import { diffSchedulerPlanRevisions } from "./schedulerRevisionDiffPolicy.js";
import { buildSchedulerTodoFinishSuggestions } from "./schedulerTodoFinishPolicy.js";
import {
  normalizeSchedulerAvailability,
  buildSchedulerAvailabilitySnapshot,
  schedulerLocalDateKeyAt,
  resolveSchedulerLocalDateTime
} from "./schedulerAvailabilityPolicy.js";
import { placeSchedulerSessionsInAvailability, buildSchedulerOwnedTimeline } from "./schedulerSessionPlacementPolicy.js";
import {
  buildSchedulerHorizonDayPlans,
  createSchedulerPlanRevisionManifest
} from "./schedulerHorizonPlanningPolicy.js";
import { appendTaskSuggestionResponseEvent } from "./taskSuggestionResponseModel.js";
import {
  createLearningSession,
  startLearningSession,
  pauseLearningSession,
  resumeLearningSession,
  getNextLearningSessionItem,
  recordFirstPassOutcome,
  recordRepairOutcome,
  stopLearningSession,
  getLearningSessionProgress
} from "./learningSessionLifecycle.js";

function summarizeSchedulerSourceSnapshot(snapshot) {
  const tasks = snapshot.todo?.tasks || [];
  const occurrences = snapshot.commitments?.occurrences || [];
  const timer = snapshot.timer || {};
  const mindmap = snapshot.mindmap || {};
  const count = (rows, key, value) => rows.filter((row) => row[key] === value).length;
  const todoEssentialWorkload = projectTodoEssentialWorkCandidates(tasks);
  const todoEssentialCount = todoEssentialWorkload.candidates.filter(
    (candidate) => candidate.essentialOverride !== "discretionary"
  ).length;
  const commitmentWorkload = projectCommitmentWorkload({
    occurrences,
    todayKey: snapshot.commitments?.startDateKey || snapshot.todo?.todayKey
  });
  return {
    policyVersion: snapshot.policyVersion,
    asOfDateKey: snapshot.todo?.todayKey || null,
    todo: {
      openTaskCount: tasks.length,
      overdueCount: count(tasks, "dueState", "overdue"),
      dueTodayCount: count(tasks, "dueState", "today"),
      upcomingCount: count(tasks, "dueState", "upcoming"),
      unscheduledCount: count(tasks, "dueState", "unscheduled"),
      unknownDateCount: count(tasks, "dueState", "unknown-date"),
      excludedCount: snapshot.todo?.exclusions?.length || 0,
      essentialWorkloadCandidateCount: todoEssentialCount,
      contributesToEssentialWorkloadFloor: todoEssentialCount > 0,
      affectsLearningCandidateOrdering: false,
      affectsTimedPlacement: false
    },
    commitments: {
      windowStartDateKey: snapshot.commitments?.startDateKey || null,
      windowEndDateKey: snapshot.commitments?.endDateKey || null,
      occurrenceCount: occurrences.length,
      dueTodayCount: count(occurrences, "status", "due"),
      scheduledCount: count(occurrences, "status", "scheduled"),
      completedCount: count(occurrences, "status", "done"),
      skippedCount: count(occurrences, "status", "skipped"),
      excludedCount: snapshot.commitments?.exclusions?.length || 0,
      dueTodayUnestimatedCount: commitmentWorkload.dueTodayCount,
      completedTodayCount: commitmentWorkload.completedTodayCount,
      skippedTodayCount: commitmentWorkload.skippedTodayCount,
      upcomingCount: commitmentWorkload.upcomingCount,
      affectsTimedPlacement: false,
      contributesToEssentialWorkloadFloor: commitmentWorkload.dueTodayCount > 0
    },
    timer: {
      dayCount: timer.dayCount || 0,
      focusSessionCount: timer.totalFocusSessionCount || 0,
      focusDurationMs: timer.totalFocusDurationMs || 0,
      attribution: "daily-aggregate-only",
      role: "context-only",
      affectsScheduling: false
    },
    mindmap: {
      workspaceAssociationCount: mindmap.associationCount || 0,
      unresolvedAssociationCount: (mindmap.associations || [])
        .filter((association) => association.targetExists === false).length,
      prerequisiteCount: mindmap.prerequisiteCount || 0,
      genericLinksArePrerequisites: false,
      affectsScheduling: false
    }
  };
}

export async function initSchedulerTool(deps = {}, context = {}) {
  const {
    getSubjects,
    getAllTopics,
    saveTopic,
    archiveTopic,
    getAllTopicRevisionEvents,
    recordTopicRevision,
    getDueCardsForDeck,
    getDueAnalysisNodesForSubject,
    getAllCards,
    getAllNodes,
    getAllDecks,
    getAllHeaps,
    getAllTags,
    getAllQuotes,
    getAllCues,
    getAllTasks,
    addTask,
    getAllCommitments,
    getTimerHistory,
    subscribeTimer,
    getAllExamQuestions,
    getAllExamQuestionAttempts,
    getAllLearningEvidence,
    getAllLearningSessions,
    getAllSchedulerPlanRevisions,
    saveSchedulerPlanRevision,
    getAllAssessments,
    saveAssessment: saveAssessmentRecord,
    saveLearningSession,
    getLearnerProfile,
    saveLearnerProfile,
    getMemoryEtaHistory,
    isDemoWorkspaceActive,
    openTool
  } = deps;
  const root = document.getElementById("schedulerTool");
  if (!root) return;
  if (typeof window.__neuronetSchedulerCleanup === "function") {
    window.__neuronetSchedulerCleanup();
  }

  const $ = (id) => root.querySelector("#" + id);
  const el = {
    subject: $("schedulerSubject"),
    topicSubject: $("schedulerSubject"),
    topicTitle: $("schedulerTopicTitle"),
    topicWeakness: $("schedulerTopicWeakness"),
    topicAdd: $("schedulerTopicAdd"),
    topicList: $("schedulerTopicList"),
    topicRecommendations: $("schedulerTopicRecommendations"),
    topicFilterSearch: $("schedulerTopicFilterSearch"),
    specificationFilterSearch: $("schedulerSpecificationFilterSearch"),
    activities: $("schedulerActivities"),
    examMode: $("schedulerExamMode"),
    topicIds: $("schedulerTopicIds"),
    specificationRefs: $("schedulerSpecificationRefs"),
    specificationRefsCustom: $("schedulerSpecificationRefsCustom"),
    paperId: $("schedulerPaperId"),
    paperIdCustom: $("schedulerPaperIdCustom"),
    available: $("schedulerAvailable"),
    target: $("schedulerTarget"),
    readiness: $("schedulerReadiness"),
    assessmentTitle: $("schedulerAssessmentTitle"),
    assessmentDate: $("schedulerAssessmentDate"),
    assessmentTopics: $("schedulerAssessmentTopics"),
    assessmentNotes: $("schedulerAssessmentNotes"),
    assessmentSave: $("schedulerAssessmentSave"),
    assessmentCancelEdit: $("schedulerAssessmentCancelEdit"),
    assessmentList: $("schedulerAssessmentList"),
    breakAfter: $("schedulerBreakAfter"),
    breakLength: $("schedulerBreakLength"),
    includeStretch: $("schedulerIncludeStretch"),
    availabilityTimeZone: $("schedulerAvailabilityTimeZone"),
    availabilityTimeZoneSummary: $("schedulerAvailabilityTimeZoneSummary"),
    manualTimeZoneDetails: $("schedulerManualTimeZone"),
    availabilitySaveTimeZone: $("schedulerAvailabilitySaveTimeZone"),
    availabilityWeekday: $("schedulerAvailabilityWeekday"),
    availabilityWindowDisambiguation: $("schedulerAvailabilityWindowDisambiguation"),
    availabilityStart: $("schedulerAvailabilityStart"),
    availabilityEnd: $("schedulerAvailabilityEnd"),
    availabilityWindowAdd: $("schedulerAvailabilityWindowAdd"),
    fixedEventTitle: $("schedulerFixedEventTitle"),
    fixedEventDate: $("schedulerFixedEventDate"),
    fixedEventStart: $("schedulerFixedEventStart"),
    fixedEventEnd: $("schedulerFixedEventEnd"),
    fixedEventDisambiguation: $("schedulerFixedEventDisambiguation"),
    fixedEventAdd: $("schedulerFixedEventAdd"),
    availabilityList: $("schedulerAvailabilityList"),
    build: $("schedulerBuild"),
    refresh: $("schedulerRefresh"),
    export: $("schedulerExport"),
    status: $("schedulerStatus"),
    replanNotice: $("schedulerReplanNotice"),
    replanReasons: $("schedulerReplanReasons"),
    replanBuild: $("schedulerReplanBuild"),
    planPanel: $("schedulerPlanPanel"),
    planningControls: $("schedulerPlanningControls"),
    calendarEmpty: $("schedulerCalendarEmpty"),
    demoAvailabilityNote: $("schedulerDemoAvailabilityNote"),
    calendarView: $("schedulerCalendarView"),
    todayAgenda: $("schedulerTodayAgenda"),
    weekAgenda: $("schedulerWeekAgenda"),
    unscheduledTopics: $("schedulerUnscheduledTopics"),
    planSummary: $("schedulerPlanSummary"),
    revisionDiff: $("schedulerRevisionDiff"),
    revisionDiffSummary: $("schedulerRevisionDiffSummary"),
    revisionDiffScope: $("schedulerRevisionDiffScope"),
    revisionDiffItems: $("schedulerRevisionDiffItems"),
    planList: $("schedulerPlanList"),
    saved: $("schedulerSavedSessions"),
    runnerPanel: $("schedulerRunnerPanel"),
    runner: $("schedulerRunner")
  };

  const state = {
    subjects: [],
    topics: [],
    topicRevisionEvents: [],
    cards: [],
    nodes: [],
    decks: [],
    heaps: [],
    tags: [],
    quotes: [],
    cues: [],
    tasks: [],
    commitments: [],
    timerHistory: null,
    questions: [],
    questionAttempts: [],
    memoryEvidence: [],
    assessments: [],
    editingAssessmentId: null,
    sessions: [],
    planRevisions: [],
    retentionCalibrationStates: new Map(),
    retentionCalibrationDiagnostics: null,
    learnerProfile: null,
    schedulerAvailability: null,
    selectedSubjectId: String(context.subjectId || ""),
    currentSessionId: null,
    contextSessionApplied: false,
    latestPlan: null,
    pendingReplanTriggers: [],
    pendingSourceChangeEvents: [],
    sourceRefreshPending: false,
    refreshingSourceState: false,
    expectedInitialSessionSaveIds: new Set(),
    replanTriggerSequence: 0,
    recordingFirstPass: false,
    recordingRepair: false,
    recordingTopicSession: false,
    buildingPlan: false,
    disposed: false
  };
  let statusClearTimer = null;
  let unsubscribeTimer = null;

  const escapeHtml = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  const list = (value) => String(value || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  // ---------------------------------------------------------------------------
  // Filter controls: read and render the subject, Topic and specification choices.
  // ---------------------------------------------------------------------------
  function selectedFilterValues(container) {
    return Array.from(container?.querySelectorAll('input[type="checkbox"]:checked') || [])
      .map((input) => String(input.value || "").trim())
      .filter(Boolean);
  }

  function renderFilterOptions(container, records, selectedValues, emptyMessage) {
    if (!container) return;
    const selected = new Set(selectedValues || []);
    if (!records.length) {
      container.innerHTML = '<p class="scheduler-empty">' + escapeHtml(emptyMessage) + '</p>';
      return;
    }

    container.innerHTML = records.map((record) => {
      const id = String(record.id || "");
      const label = String(record.label || id);
      return '<label class="scheduler-filter-option" data-filter-option data-filter-text="' +
        escapeHtml(label.toLocaleLowerCase()) + '">' +
        '<input type="checkbox" value="' + escapeHtml(id) + '"' +
        (selected.has(id) ? " checked" : "") + '>' +
        '<span>' + escapeHtml(label) + '</span></label>';
    }).join("");
  }

  function applyFilterSearch(container, searchInput) {
    const query = String(searchInput?.value || "").trim().toLocaleLowerCase();
    for (const row of container?.querySelectorAll("[data-filter-option]") || []) {
      row.hidden = Boolean(query) && !String(row.dataset.filterText || "").includes(query);
    }
  }

  const selectedValues = (select) => select
    ? [...select.selectedOptions].map((option) => String(option.value || "")).filter(Boolean)
    : [];

  const weekdayLabels = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  // ---------------------------------------------------------------------------
  // Availability settings: learner-declared study windows and fixed events.
  // ---------------------------------------------------------------------------
  function defaultSchedulerAvailability() {
    let timeZone = "UTC";
    try {
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {}
    return normalizeSchedulerAvailability({
      timeZone,
      weeklyWindows: [],
      fixedEvents: []
    });
  }

  function renderSchedulerAvailability() {
    const settings = state.schedulerAvailability || defaultSchedulerAvailability();
    let deviceTimeZone = "UTC";
    try {
      deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {}
    if (el.availabilityTimeZone) el.availabilityTimeZone.value = settings.timeZone;
    if (el.availabilityTimeZoneSummary) {
      el.availabilityTimeZoneSummary.textContent = settings.timeZone === deviceTimeZone
        ? "Using your device time zone: " + deviceTimeZone + "."
        : "Using your saved custom time zone: " + settings.timeZone + ".";
    }
    if (el.manualTimeZoneDetails) el.manualTimeZoneDetails.open = settings.timeZone !== deviceTimeZone;
    const todayKey = schedulerLocalDateKeyAt(Date.now(), settings.timeZone);
    if (el.fixedEventDate && !el.fixedEventDate.value) el.fixedEventDate.value = todayKey;
    const resolution = buildSchedulerAvailabilitySnapshot({
      availability: settings,
      startDateKey: todayKey,
      horizonDays: COMMITMENT_LOOKAHEAD_DAYS
    });
    const exclusions = new Map((resolution.exclusions || []).map((item) => [
      item.sourceId,
      item.reason
    ]));
    if (!el.availabilityList) return;
    const windows = settings.weeklyWindows.map((window) => {
      const issue = exclusions.get(window.id);
      return '<div class="scheduler-availability-item"><span><strong>Permitted weekly window</strong>' +
        escapeHtml(weekdayLabels[window.weekday] + " · " + window.startTime + "–" + window.endTime) +
        (issue ? '<em class="scheduler-availability-issue">Needs time correction: ' + escapeHtml(issue) + '</em>' : '') +
        '</span><button type="button" class="scheduler-btn subtle" data-action="remove-availability-window" data-record-id="' +
        escapeHtml(window.id) + '">Remove</button></div>';
    });
    const events = settings.fixedEvents.map((event) => {
      const issue = exclusions.get(event.id);
      return '<div class="scheduler-availability-item"><span><strong>' +
        escapeHtml(event.title) + '</strong>' +
        escapeHtml(event.dateKey + " · " + event.startTime + "–" + event.endTime + " · " + event.timeZone) +
        (issue ? '<em class="scheduler-availability-issue">Not applied as a hard block: ' + escapeHtml(issue) + '</em>' : '') +
        '</span><button type="button" class="scheduler-btn subtle" data-action="remove-fixed-event" data-record-id="' +
        escapeHtml(event.id) + '">Remove</button></div>';
    });
    el.availabilityList.innerHTML = windows.length || events.length
      ? windows.concat(events).join("")
      : '<div class="scheduler-empty">No explicit time windows or fixed events have been recorded. The existing study-minutes input remains the only availability ceiling.</div>';
  }

  async function persistSchedulerAvailability(nextValue, message) {
    if (typeof saveLearnerProfile !== "function") {
      throw new Error("Learner profile storage is unavailable; Scheduler availability was not saved.");
    }
    const next = normalizeSchedulerAvailability({
      ...nextValue,
      updatedAt: Date.now()
    });
    const profile = state.learnerProfile?.profile && typeof state.learnerProfile.profile === "object"
      ? state.learnerProfile.profile
      : {};
    const saved = await saveLearnerProfile({
      ...profile,
      schedulerAvailability: next
    });
    state.learnerProfile = saved;
    state.schedulerAvailability = next;
    renderSchedulerAvailability();
    setStatus(message || "Scheduler time constraints saved to this account.");
  }

  async function addWeeklyAvailabilityWindow() {
    const current = state.schedulerAvailability || defaultSchedulerAvailability();
    const next = {
      ...current,
      timeZone: el.availabilityTimeZone?.value || current.timeZone,
      weeklyWindows: [...current.weeklyWindows, {
        id: crypto.randomUUID(),
        weekday: Number(el.availabilityWeekday?.value),
        startTime: el.availabilityStart?.value || "",
        endTime: el.availabilityEnd?.value || "",
        disambiguation: el.availabilityWindowDisambiguation?.value || null
      }]
    };
    await persistSchedulerAvailability(next, "Weekly availability window saved to your account.");
  }

  async function addConfirmedFixedEvent() {
    const current = state.schedulerAvailability || defaultSchedulerAvailability();
    const timeZone = el.availabilityTimeZone?.value || current.timeZone;
    const next = {
      ...current,
      timeZone,
      fixedEvents: [...current.fixedEvents, {
        id: crypto.randomUUID(),
        title: el.fixedEventTitle?.value || "Fixed event",
        dateKey: el.fixedEventDate?.value || "",
        startTime: el.fixedEventStart?.value || "",
        endTime: el.fixedEventEnd?.value || "",
        timeZone,
        source: "learner-entered",
        confirmed: true,
        disambiguation: el.fixedEventDisambiguation?.value || null
      }]
    };
    await persistSchedulerAvailability(next, "Confirmed fixed event saved. It will block overlapping declared availability.");
    if (el.fixedEventTitle) el.fixedEventTitle.value = "";
  }

  async function removeSchedulerAvailabilityRecord(type, recordId) {
    const current = state.schedulerAvailability || defaultSchedulerAvailability();
    const next = type === "window"
      ? { ...current, weeklyWindows: current.weeklyWindows.filter((item) => item.id !== recordId) }
      : { ...current, fixedEvents: current.fixedEvents.filter((item) => item.id !== recordId) };
    await persistSchedulerAvailability(next, "Scheduler time constraint removed.");
  }

  // ---------------------------------------------------------------------------
  // Replanning: notice meaningful changes to the inputs of a saved plan.
  // ---------------------------------------------------------------------------
  function renderReplanNotice() {
    const reasons = [...new Set((state.pendingReplanTriggers || [])
      .map((trigger) => String(trigger.reason || "").trim())
      .filter(Boolean))];
    const subjectId = String(el.subject?.value || state.selectedSubjectId || "");
    const hasSavedPlan = Boolean(state.latestPlan?.subjectId === subjectId) ||
      (state.planRevisions || []).some((revision) => revision.subjectId === subjectId);
    const visible = Boolean(hasSavedPlan && reasons.length);
    if (el.replanNotice) el.replanNotice.hidden = !visible;
    // A stale snapshot must not remain presented as the actionable plan.
    // Restore the last saved plan only when its source snapshot is current again.
    if (el.planPanel) {
      if (visible) el.planPanel.hidden = true;
      else if (state.latestPlan?.subjectId === subjectId) el.planPanel.hidden = false;
    }
    if (el.replanReasons) {
      el.replanReasons.textContent = visible
        ? reasons.slice(0, 4).join(" ") +
          (reasons.length > 4 ? " +" + (reasons.length - 4) + " more change(s)." : "")
        : "";
    }
    if (el.replanBuild) el.replanBuild.disabled = state.buildingPlan || !visible;
  }

  async function refreshReplanAfterExternalSourceRefresh() {
    if (state.disposed) return;
    state.sourceRefreshPending = true;
    if (state.buildingPlan || state.refreshingSourceState) return;

    state.refreshingSourceState = true;
    try {
      while (state.sourceRefreshPending && !state.disposed && !state.buildingPlan) {
        state.sourceRefreshPending = false;
        await loadData();
      }
    } catch (error) {
      setStatus("Scheduler could not refresh source evidence after an external update: " + error.message, true);
    } finally {
      state.refreshingSourceState = false;
      if (state.sourceRefreshPending && !state.buildingPlan && !state.disposed) {
        void refreshReplanAfterExternalSourceRefresh();
      }
    }
  }

  function handleSchedulerTimerChange(_timerState, event = {}) {
    if (state.disposed) return;
    // Timer history is secondary context, not a scheduling input. Keep the
    // latest device-wide value for a future plan build; do not mutate the
    // current revision's captured source summary or mark that plan stale.
    if (!["finish", "change", "sync"].includes(String(event?.type || ""))) return;
    try {
      const currentHistory = typeof getTimerHistory === "function"
        ? getTimerHistory()
        : null;
      if (JSON.stringify(currentHistory) === JSON.stringify(state.timerHistory)) return;
      state.timerHistory = currentHistory || null;
    } catch (error) {
      setStatus("Scheduler could not inspect updated timer history: " + error.message, true);
    }
  }

  function handleSchedulerStorageChange(event) {
    if (state.disposed) return;
    // Memory's fallback Card-pace history is stored in localStorage rather
    // than IndexedDB. Other tabs notify us through the browser storage event.
    if (event?.key && event.key !== "neuronet:memoryEtaSessions") return;
    void refreshReplanAfterExternalSourceRefresh();
  }

  function handleSchedulerDBChange(event) {
    if (state.disposed) return;
    if (isSchedulerRemoteSourceRefresh(event?.detail)) {
      void refreshReplanAfterExternalSourceRefresh();
      return;
    }
    let trigger;
    try {
      trigger = classifySchedulerReplanTrigger(event?.detail ?? null);
    } catch (error) {
      setStatus("Scheduler could not classify a database change for replanning: " + error.message, true);
      return;
    }
    if (!trigger) return;

    // The first write of each newly generated session belongs to the revision
    // currently being built. It must not immediately stale that same revision.
    if (consumeExpectedSchedulerSessionSave(trigger, state.expectedInitialSessionSaveIds)) return;

    // A database event is only a hint that a canonical source may have changed.
    // Reload the source and queue a visible trigger only if its scheduling
    // watermark differs from the saved revision. This keeps mounted and
    // off-screen edits under the same materiality rule.
    state.pendingSourceChangeEvents.push(trigger);
    void refreshReplanAfterExternalSourceRefresh();
  }

  async function runPlanBuild() {
    const previousBuildButtonDisabled = Boolean(el.build?.disabled);
    state.buildingPlan = true;
    if (el.build) el.build.disabled = true;
    renderReplanNotice();
    const isReplan = state.pendingReplanTriggers.length > 0;
    setStatus(isReplan
      ? "Refreshing source evidence and updating your learning plan…"
      : "Refreshing source evidence and preparing your learning plan…");
    try {
      // Reload canonical records first: a plan requested after new evidence,
      // changed deadlines or availability must use the latest persisted data.
      await loadData();
      const consumedTriggers = state.pendingReplanTriggers.slice();
      await buildPlan({ replanTriggers: consumedTriggers });
      const consumedIds = new Set(consumedTriggers.map((trigger) => trigger.id));
      state.pendingReplanTriggers = state.pendingReplanTriggers.filter((trigger) =>
        !consumedIds.has(trigger.id)
      );
      // Re-read after the revision is committed. The latest source watermark
      // is authoritative for deciding whether an event remains outstanding.
      await loadData();
      reconcilePendingReplanTriggers();
    } finally {
      state.buildingPlan = false;
      state.expectedInitialSessionSaveIds.clear();
      if (el.build) el.build.disabled = previousBuildButtonDisabled;
      renderReplanNotice();
      if (state.sourceRefreshPending) await refreshReplanAfterExternalSourceRefresh();
    }
  }

  // ---------------------------------------------------------------------------
  // Shared display helpers and responses to Todo suggestions.
  // ---------------------------------------------------------------------------
  function setStatus(message, isError = false) {
    if (!el.status) return;
    if (statusClearTimer) clearTimeout(statusClearTimer);
    el.status.textContent = message || "";
    el.status.style.color = isError ? "var(--warning)" : "var(--accent)";
    if (message && !isError) {
      statusClearTimer = setTimeout(() => {
        if (!state.disposed && el.status?.isConnected) el.status.textContent = "";
      }, 4200);
    }
  }

  async function recordTodoSuggestionResponse(taskId, type, suggestion) {
    if (typeof addTask !== "function") {
      throw new Error("Task updates are unavailable; no suggestion response was recorded.");
    }
    const task = state.tasks.find((item) => String(item.id) === String(taskId));
    if (!task || task.done) {
      throw new Error("That Todo task is no longer open. Refresh the Scheduler plan.");
    }
    const at = Date.now();
    const timeZone = state.schedulerAvailability?.timeZone || defaultSchedulerAvailability().timeZone;
    const localDate = schedulerLocalDateKeyAt(at, timeZone);
    let deferredUntil = null;
    if (type === "deferred") {
      deferredUntil = addDays(localDate, 1);
    }
    const event = {
      id: crypto.randomUUID(),
      type,
      at,
      localDate,
      planId: state.latestPlan?.planId || null,
      policyVersion: state.latestPlan?.todoFinishSuggestions?.policyVersion || 1,
      suggestedDurationMs: Number(suggestion?.estimatedDurationMs) > 0
        ? Number(suggestion.estimatedDurationMs)
        : null,
      completedChildIds: (Array.isArray(task.checklist) ? task.checklist : [])
        .filter((child) => child?.done === true)
        .map((child) => String(child.id)),
      deferredUntil
    };
    const schedulerSuggestionEvents = appendTaskSuggestionResponseEvent(
      task.schedulerSuggestionEvents || [],
      event
    );
    const saved = await addTask({ ...task, schedulerSuggestionEvents });
    state.tasks = state.tasks.map((item) => item.id === saved.id ? saved : item);
    return saved;
  }

  // ---------------------------------------------------------------------------
  // Topic, subject and Assessment controls.
  // ---------------------------------------------------------------------------
  function localClockLabel(timestamp, timeZone) {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).format(new Date(timestamp));
  }

  function durationLabel(value) {
    const ms = Number(value);
    if (!Number.isFinite(ms) || ms < 0) return "Not estimated";
    const minutes = Math.round(ms / 60000);
    if (minutes < 1) return "<1 min";
    if (minutes < 60) return minutes + " min";
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest ? hours + " h " + rest + " min" : hours + " h";
  }

  function subjectFor(id) {
    return state.subjects.find((subject) => subject.id === id) || null;
  }

  function renderTopicPanel() {
    const topicTimeZone = state.schedulerAvailability?.timeZone || defaultSchedulerAvailability().timeZone;
    const topicDateFormatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: topicTimeZone,
      day: "numeric",
      month: "short",
      year: "numeric"
    });
    if (el.topicRecommendations) {
      const recommendations = recommendTopicRevisions(state.topics, state.topicRevisionEvents, {
        now: Date.now(),
        limit: 5,
        assessments: state.assessments,
        memoryEvidence: state.memoryEvidence,
        examEvidence: state.questionAttempts,
        todayDateKey: schedulerLocalDateKeyAt(Date.now(), topicTimeZone)
      });
      el.topicRecommendations.innerHTML = recommendations.length
        ? recommendations.map((item) => {
          const subject = state.subjects.find((record) => record.id === item.subjectId);
          return '<div class="scheduler-topic-recommendation"><span><strong>' +
            escapeHtml(item.title) + '</strong><small>' +
            escapeHtml(subject?.name || "Subject") + ' · ' + escapeHtml(item.reason) +
            '</small></span><button type="button" class="scheduler-btn subtle" data-action="record-topic-revision" data-topic-id="' +
            escapeHtml(item.topicId) + '">Revised</button></div>';
        }).join("")
        : '<div class="scheduler-empty">Add topics to start building a rolling revision history.</div>';
    }
    if (!el.topicSubject || !el.topicList) return;
    const selectedId = String(el.topicSubject.value || "");
    const subjectTopics = state.topics.filter((topic) =>
      topic.subjectId === selectedId && topic.status !== "archived"
    );
    const topicEvidenceById = new Map(
      summarizeTopicEvidence(state.topics, state.memoryEvidence, state.questionAttempts)
        .map((item) => [item.topicId, item])
    );
    const latestByTopic = new Map();
    for (const event of state.topicRevisionEvents) {
      const previous = latestByTopic.get(event.topicId);
      if (!previous || Number(event.occurredAt) > Number(previous.occurredAt)) {
        latestByTopic.set(event.topicId, event);
      }
    }
    el.topicList.innerHTML = subjectTopics.length ? subjectTopics.map((topic) => {
      const latest = latestByTopic.get(topic.id);
      const last = latest ? topicDateFormatter.format(new Date(Number(latest.occurredAt))) : "Not recorded yet";
      const topicEvents = state.topicRevisionEvents.filter((event) => event.topicId === topic.id);
      const count = topicEvents.length;
      const days = new Set(topicEvents.map((event) =>
        schedulerLocalDateKeyAt(Number(event.occurredAt), topicTimeZone)
      )).size;
      const evidence = topicEvidenceById.get(topic.id);
      const evidenceParts = [];
      if (evidence?.memoryReviewCount) evidenceParts.push(evidence.memoryReviewCount + ' Memory retrieval(s)');
      if (evidence?.examAttemptCount) evidenceParts.push(evidence.examAttemptCount + ' exam attempt(s)');
      const evidenceLabel = evidenceParts.length
        ? ' · Practice evidence: ' + evidenceParts.join(' · ') + ' (not a mastery rating)'
        : '';
      return '<article class="scheduler-topic-row"><div><strong>' + escapeHtml(topic.title) +
        '</strong><small>' + escapeHtml(last) + ' · ' + count + ' self-reported revision session(s) across ' + days + ' day(s)' + evidenceLabel + ' · Priority ' +
        Number(topic.priority || 3) + '/5' + (topic.weakness ? ' · Weak area' : '') +
        '</small></div><div class="scheduler-actions">' +
        '<button type="button" class="scheduler-btn primary" data-action="record-topic-revision" data-topic-id="' +
        escapeHtml(topic.id) + '">I\'ve revised this today</button>' +
        '<button type="button" class="scheduler-btn subtle" data-action="toggle-topic-weakness" data-topic-id="' +
        escapeHtml(topic.id) + '">' + (topic.weakness ? 'Clear weak flag' : 'Flag weak') + '</button>' +
        '<button type="button" class="scheduler-btn subtle" data-action="topic-priority-up" data-topic-id="' +
        escapeHtml(topic.id) + '">More</button>' +
        '<button type="button" class="scheduler-btn subtle" data-action="topic-priority-down" data-topic-id="' +
        escapeHtml(topic.id) + '">Less</button>' +
        '<button type="button" class="scheduler-btn subtle" data-action="archive-topic" data-topic-id="' +
        escapeHtml(topic.id) + '">Archive</button></div></article>';
    }).join("") : '<div class="scheduler-empty">No topics yet. Add one above; you can record revision without creating flashcards or exam questions.</div>';

  }


  async function addTopicFromForm() {
    const title = String(el.topicTitle?.value || "").trim();
    const subjectId = String(el.topicSubject?.value || "");
    if (!subjectId || !title) {
      setStatus("Choose a subject and enter a topic name.", true);
      return;
    }
    const topic = await saveTopic({
      subjectId,
      title,
      weakness: Boolean(el.topicWeakness?.checked),
      priority: el.topicWeakness?.checked ? 4 : 3
    });
    state.topics = await getAllTopics();
    if (el.topicTitle) el.topicTitle.value = "";
    if (el.topicWeakness) el.topicWeakness.checked = false;
    renderPlanningFilters();
    renderTopicPanel();
    renderAssessmentCalendar();
    setStatus('Added "' + topic.title + '" to your topics.');
  }

  async function recordTopicRevisionFromAction(topicId) {
    const event = await recordTopicRevision(topicId);
    state.topicRevisionEvents = [...state.topicRevisionEvents, event];
    renderTopicPanel();
    setStatus("Revision recorded. This confirms activity, not mastery.");
  }

  function renderSubjects() {
    if (!el.subject) return;
    el.subject.innerHTML = [
      '<option value="">Choose a subject</option>',
      ...state.subjects.map((subject) =>
        '<option value="' + escapeHtml(subject.id) + '">' +
        escapeHtml([subject.name || subject.key, subject.level].filter(Boolean).join(" · ")) +
        "</option>"
      )
    ].join("");
    el.subject.value = state.selectedSubjectId;
    renderPlanningFilters();
  }

  function renderPlanningFilters() {
    const subjectId = String(el.subject?.value || state.selectedSubjectId || "");
    const selectedTopicIds = selectedFilterValues(el.topicIds);
    const selectedSpecificationRefs = selectedFilterValues(el.specificationRefs);
    const selectedPaperId = String(el.paperId?.value || "");

    if (!subjectId) {
      renderFilterOptions(el.topicIds, [], [], "Choose a subject above to see its Topics.");
      renderFilterOptions(el.specificationRefs, [], [], "Choose a subject above to see available references.");
      if (el.paperId) el.paperId.innerHTML = '<option value="">Any available paper</option>';
      return;
    }

    const subjectTopics = state.topics.filter((topic) =>
      String(topic.subjectId) === subjectId && topic.status !== "archived"
    );
    const subjectQuestions = state.questions.filter((question) =>
      String(question.context?.subjectId || "") === subjectId && question.status !== "archived"
    );

    const topicOptions = subjectTopics
      .map((topic) => ({ id: topic.id, label: topic.title || topic.id }))
      .sort((left, right) => left.label.localeCompare(right.label));
    renderFilterOptions(
      el.topicIds,
      topicOptions,
      selectedTopicIds.filter((id) => subjectTopics.some((topic) => String(topic.id) === id)),
      "No active Topics are available for this subject. Add Topics above to use Topic-scoped exam practice."
    );

    const references = [...new Set(subjectQuestions.flatMap((question) =>
      (question.context?.specificationRefs || [])
        .map((value) => String(value).trim())
        .filter(Boolean)
    ))].sort((left, right) => left.localeCompare(right));
    renderFilterOptions(
      el.specificationRefs,
      references.map((id) => ({ id, label: id })),
      selectedSpecificationRefs.filter((id) => references.includes(id)),
      "No specification references have been recorded for this subject."
    );

    if (el.paperId) {
      const papers = new Map();
      for (const question of subjectQuestions) {
        const context = question.context || {};
        const id = String(context.paperId || "").trim();
        if (!id) continue;
        const label = [
          context.paperYear,
          context.paperSeries,
          context.paperNumber ? "Paper " + context.paperNumber : "",
          id
        ].map((part) => String(part || "").trim()).filter(Boolean).join(" · ");
        if (!papers.has(id)) papers.set(id, label);
      }

      el.paperId.innerHTML = '<option value="">Any available paper</option>' +
        [...papers].sort((left, right) => left[1].localeCompare(right[1])).map(([id, label]) =>
          '<option value="' + escapeHtml(id) + '">' + escapeHtml(label) + '</option>'
        ).join("");
      el.paperId.value = papers.has(selectedPaperId) ? selectedPaperId : "";
    }

    applyFilterSearch(el.topicIds, el.topicFilterSearch);
    applyFilterSearch(el.specificationRefs, el.specificationFilterSearch);
  }

  function renderAssessmentCalendar() {
    if (!el.assessmentList) return;
    const subject = subjectFor(el.subject?.value || state.selectedSubjectId);
    const editing = state.assessments.find((record) => record.id === state.editingAssessmentId) || null;
    const selectedTopicIds = new Set(editing
      ? (editing.topicIds || [])
      : [...(el.assessmentTopics?.selectedOptions || [])].map((option) => option.value));
    const topics = subject
      ? state.topics.filter((topic) =>
          String(topic.subjectId) === String(subject.id)
        ).sort((left, right) => String(left.title).localeCompare(String(right.title)))
      : [];
    if (el.assessmentTopics) {
      el.assessmentTopics.innerHTML = topics.length
        ? topics.map((topic) =>
            '<option value="' + escapeHtml(topic.id) + '"' +
            (selectedTopicIds.has(String(topic.id)) ? " selected" : "") +
            (topic.status === "archived" ? " disabled" : "") + ">" +
            escapeHtml((topic.title || topic.id) + (topic.status === "archived" ? " (archived)" : "")) + "</option>"
          ).join("")
        : '<option value="" disabled>Add active Topics above; archived mappings remain preserved</option>';
      el.assessmentTopics.disabled = !subject || !topics.length;
    }
    if (el.assessmentSave) {
      el.assessmentSave.disabled = !subject;
      el.assessmentSave.textContent = editing ? "Update assessment" : "Save assessment";
    }
    if (el.assessmentCancelEdit) el.assessmentCancelEdit.hidden = !editing;
    if (!subject) {
      el.assessmentList.innerHTML = '<div class="scheduler-empty">Choose a subject to view or add assessments.</div>';
      return;
    }
    const records = state.assessments.filter((record) => String(record.subjectId) === String(subject.id));
    if (!records.length) {
      el.assessmentList.innerHTML = '<div class="scheduler-empty">No assessments recorded for this subject yet.</div>';
      return;
    }
    el.assessmentList.innerHTML = records.map((record) => {
      const mapped = (record.topicIds || []).map((id) =>
        state.topics.find((topic) => String(topic.id) === String(id))?.title || id
      );
      const status = record.status === "active" ? "Active" :
        record.status === "completed" ? "Completed" : "Cancelled";
      const actions = [
        '<button type="button" class="scheduler-btn subtle" data-assessment-action="edit" data-assessment-id="' + escapeHtml(record.id) + '">Edit</button>',
        ...(record.status === "active" ? [
          '<button type="button" class="scheduler-btn subtle" data-assessment-action="complete" data-assessment-id="' + escapeHtml(record.id) + '">Mark completed</button>',
          '<button type="button" class="scheduler-btn subtle" data-assessment-action="cancel" data-assessment-id="' + escapeHtml(record.id) + '">Cancel</button>'
        ] : [])
      ].join("");
      return '<article class="scheduler-session-card">' +
        '<div class="scheduler-session-head"><strong>' + escapeHtml(record.assessmentDate) +
        ' · ' + escapeHtml(record.title) + '</strong><span>' + status + '</span></div>' +
        '<div class="scheduler-assessment-meta">' +
        (mapped.length
          ? "Topics assessed: " + escapeHtml(mapped.join(", "))
          : "No Topics mapped — date is recorded, but topic-specific urgency is not applied.") +
        '</div><div class="scheduler-actions">' + actions + '</div></article>';
    }).join("");
  }

  async function saveAssessmentFromCalendar() {
    const subject = subjectFor(el.subject?.value || state.selectedSubjectId);
    if (!subject) throw new Error("Choose a subject before adding an assessment.");
    const title = String(el.assessmentTitle?.value || "").trim();
    const assessmentDate = String(el.assessmentDate?.value || "").trim();
    if (!title) throw new Error("Enter an assessment title.");
    if (!assessmentDate) throw new Error("Choose a confirmed assessment date.");
    if (typeof saveAssessmentRecord !== "function") throw new Error("Assessment storage is unavailable.");
    const previous = state.assessments.find((record) => record.id === state.editingAssessmentId) || null;
    const id = previous?.id || "assessment-" + crypto.randomUUID();
    const now = Date.now();
    const topicIds = [...(el.assessmentTopics?.selectedOptions || [])]
      .map((option) => String(option.value || "").trim()).filter(Boolean);
    await saveAssessmentRecord({
      ...(previous || {}),
      id,
      subjectId: subject.id,
      title,
      assessmentDate,
      status: previous?.status || "active",
      topicIds,
      notes: String(el.assessmentNotes?.value || ""),
      provenance: previous?.provenance || {
        sourceType: "learner-confirmed",
        sourceId: "learner-confirmed:" + id,
        confirmed: true,
        confirmedAt: now
      }
    });
    state.editingAssessmentId = null;
    if (el.assessmentTitle) el.assessmentTitle.value = "";
    if (el.assessmentDate) el.assessmentDate.value = "";
    if (el.assessmentNotes) el.assessmentNotes.value = "";
    if (el.assessmentTopics) el.assessmentTopics.selectedIndex = -1;
    state.assessments = typeof getAllAssessments === "function" ? await getAllAssessments() : state.assessments;
    renderAssessmentCalendar();
    renderTopicPanel();
    setStatus("Assessment saved. Its confirmed date and mapped Topics can inform revision priority.");
  }

  async function updateAssessmentStatus(record, status) {
    if (typeof saveAssessmentRecord !== "function") throw new Error("Assessment storage is unavailable.");
    await saveAssessmentRecord({ ...record, status });
    state.assessments = typeof getAllAssessments === "function" ? await getAllAssessments() : state.assessments;
    renderAssessmentCalendar();
    renderTopicPanel();
    setStatus(status === "completed" ? "Assessment marked completed; its urgency contribution is removed." :
      "Assessment cancelled; its urgency contribution is removed.");
  }


  async function loadData() {
    const [
      subjects, topics, topicRevisionEvents, cards, nodes, decks, heaps, tags, quotes, cues, tasks, commitments, timerHistory,
      questions, questionAttempts, memoryEvidence, sessions, planRevisions, assessments,
      learnerProfile
    ] = await Promise.all([
      getSubjects(),
      typeof getAllTopics === "function" ? getAllTopics() : Promise.resolve([]),
      typeof getAllTopicRevisionEvents === "function" ? getAllTopicRevisionEvents() : Promise.resolve([]),
      getAllCards(),
      getAllNodes(),
      typeof getAllDecks === "function" ? getAllDecks() : Promise.resolve([]),
      typeof getAllHeaps === "function" ? getAllHeaps() : Promise.resolve([]),
      typeof getAllTags === "function" ? getAllTags() : Promise.resolve([]),
      typeof getAllQuotes === "function" ? getAllQuotes() : Promise.resolve([]),
      typeof getAllCues === "function" ? getAllCues() : Promise.resolve([]),
      typeof getAllTasks === "function" ? getAllTasks() : Promise.resolve([]),
      typeof getAllCommitments === "function" ? getAllCommitments() : Promise.resolve([]),
      typeof getTimerHistory === "function" ? Promise.resolve(getTimerHistory()) : Promise.resolve(null),
      getAllExamQuestions(),
      getAllExamQuestionAttempts(),
      getAllLearningEvidence(),
      getAllLearningSessions(),
      typeof getAllSchedulerPlanRevisions === "function" ? getAllSchedulerPlanRevisions() : Promise.resolve([]),
      typeof getAllAssessments === "function" ? getAllAssessments() : Promise.resolve([]),
      typeof getLearnerProfile === "function" ? getLearnerProfile() : Promise.resolve(null)
    ]);
    state.subjects = subjects || [];
    state.topics = topics || [];
    state.topicRevisionEvents = topicRevisionEvents || [];
    state.cards = cards || [];
    state.nodes = nodes || [];
    state.decks = decks || [];
    state.heaps = heaps || [];
    state.tags = tags || [];
    state.quotes = quotes || [];
    state.cues = cues || [];
    state.tasks = tasks || [];
    state.commitments = commitments || [];
    state.timerHistory = timerHistory || null;
    state.questions = questions || [];
    state.questionAttempts = questionAttempts || [];
    state.memoryEvidence = memoryEvidence || [];
    state.assessments = assessments || [];
    state.sessions = sessions || [];
    if (!state.contextSessionApplied && context.sessionId && state.sessions.some((session) =>
      String(session.id) === String(context.sessionId))) {
      state.currentSessionId = String(context.sessionId);
      state.contextSessionApplied = true;
    }
    state.planRevisions = planRevisions || [];
    state.learnerProfile = learnerProfile || null;
    if (el.demoAvailabilityNote) el.demoAvailabilityNote.hidden = !(typeof isDemoWorkspaceActive === "function" && isDemoWorkspaceActive());
    try {
      const storedAvailability = learnerProfile?.profile?.schedulerAvailability;
      state.schedulerAvailability = storedAvailability
        ? normalizeSchedulerAvailability(storedAvailability)
        : defaultSchedulerAvailability();
    } catch (error) {
      state.schedulerAvailability = defaultSchedulerAvailability();
      setStatus("Saved Scheduler time constraints were invalid and were not applied: " + error.message, true);
    }
    const retentionReplay = rebuildRetentionCalibrationStates(state.sessions);
    state.retentionCalibrationStates = retentionReplay.states;
    state.retentionCalibrationDiagnostics = retentionReplay.diagnostics;
    if (!state.selectedSubjectId && context.subject) {
      state.selectedSubjectId = state.subjects.find((subject) => subject.key === context.subject)?.id || "";
    }
    if (!state.selectedSubjectId && state.subjects.length === 1) {
      state.selectedSubjectId = state.subjects[0].id;
    }
    if (!state.selectedSubjectId && typeof isDemoWorkspaceActive === "function" && isDemoWorkspaceActive() && state.subjects.length) {
      state.selectedSubjectId = state.subjects[0].id;
    }
    renderSubjects();
    if (el.calendarEmpty && !state.latestPlan) {
      const selectedSubject = state.subjects.find((subject) => subject.id === state.selectedSubjectId);
      el.calendarEmpty.textContent = !state.subjects.length
        ? "Add a subject in Topics & curriculum below, then build a learning plan."
        : selectedSubject
          ? "Build a learning plan for " + (selectedSubject.name || selectedSubject.key) + " to see today's sessions and the coming week."
          : "Choose a subject and build a learning plan to see what NeuroNet recommends studying today and over the coming week.";
    }
    renderTopicPanel();
    renderPlanningFilters();
    renderAssessmentCalendar();
    renderSchedulerAvailability();
    if (el.availabilityWeekday && !el.availabilityWeekday.value) {
      const availabilityTimeZone = state.schedulerAvailability?.timeZone ||
        defaultSchedulerAvailability().timeZone;
      const todayInSchedulerZone = schedulerLocalDateKeyAt(Date.now(), availabilityTimeZone);
      el.availabilityWeekday.value = String(
        new Date(todayInSchedulerZone + "T12:00:00Z").getUTCDay()
      );
    }
    renderSavedSessions();
    renderRunner();
    try {
      await detectSavedPlanSourceChanges();
    } catch (error) {
      setStatus("Scheduler could not compare saved source watermarks: " + error.message, true);
    }
    renderReplanNotice();
  }


  // ---------------------------------------------------------------------------
  // Source records: decide what belongs in this subject's planning history.
  // ---------------------------------------------------------------------------
  function sourceBelongsToSubject(record, subject) {
    if (!record || typeof record !== "object") return true;
    const subjectIds = [
      record.subjectId,
      record.context?.subjectId,
      record.target?.subjectId,
      record.owner?.subjectId
    ].map((value) => String(value || "").trim()).filter(Boolean);
    if (subjectIds.length) return subjectIds.includes(String(subject.id));
    const subjectKeys = [
      record.subjectKey,
      record.context?.subjectKey,
      record.subject,
      record.context?.subject,
      record.deck,
      record.subjectName
    ].map((value) => String(value || "").trim().toLocaleLowerCase()).filter(Boolean);
    if (subjectKeys.length) {
      const allowed = new Set([
        String(subject.key || "").trim().toLocaleLowerCase(),
        String(subject.name || "").trim().toLocaleLowerCase()
      ].filter(Boolean));
      return subjectKeys.some((key) => allowed.has(key));
    }
    // Some sources are workspace-global by design. Keep them in the
    // fingerprint so changes to a global obligation or setting are not missed.
    return true;
  }

  function buildSchedulerSourceWatermarkSnapshot(subject, {
    plannedSessionEntries = [],
    capturedAt = Date.now(),
    memoryEtaHistory = null
  } = {}) {
    const etaHistorySnapshot = Array.isArray(memoryEtaHistory)
      ? memoryEtaHistory
      : typeof getMemoryEtaHistory === "function"
        ? getMemoryEtaHistory()
        : [];
    const scoped = (rows) => (Array.isArray(rows) ? rows : [])
      .filter((record) => sourceBelongsToSubject(record, subject));
    const subjectSessions = (state.sessions || []).filter((session) =>
      String(session?.context?.subjectId || "") === String(subject.id) ||
      String(session?.context?.subjectKey || "") === String(subject.key)
    );
    const syntheticSessions = plannedSessionEntries.map((entry) => ({
      id: String(entry.sessionId || ""),
      status: "ready",
      phase: "first-pass",
      createdAt: capturedAt,
      updatedAt: capturedAt,
      startedAt: null,
      completedAt: null,
      currentItemId: null,
      repairCursor: 0,
      repairQueue: [],
      futureObligations: [],
      items: (entry.planSession?.items || []).map((item) => ({
        id: String(item.id || ""),
        activity: String(item.activity || "memory"),
        firstPass: null,
        repairAttempts: [],
        repairStatus: "not-assessed",
        repairReasons: [],
        repairResolvedAt: null
      }))
    })).filter((session) => session.id && session.items.length);
    const subjectTopics = scoped(state.topics);
    const subjectTopicIds = new Set(subjectTopics.map((topic) => String(topic.id)));
    const subjectTopicRevisionEvents = (state.topicRevisionEvents || []).filter((event) =>
      subjectTopicIds.has(String(event?.topicId || ""))
    );
    const subjectQuestions = scoped(state.questions);
    const subjectQuestionIds = new Set(subjectQuestions.map((question) => String(question.id)));
    const subjectSessionsById = new Set(subjectSessions.map((session) => String(session.id)));
    const deckIds = new Set(scoped(state.decks).map((deck) => String(deck.id)));
    const availability = state.schedulerAvailability || defaultSchedulerAvailability();
    // Availability is a Scheduler-owned projection, not the existence or ID
    // of the shared learner-profile record. Memory may create that record on
    // the first review; representing the implicit defaults consistently keeps
    // that unrelated profile creation from making a saved plan stale.
    const memoryProfile = normalizeUserLearningProfile(
      state.learnerProfile?.profile && typeof state.learnerProfile.profile === "object"
        ? state.learnerProfile.profile
        : {}
    );
    const profileWatermark = [{
      id: "active-learner-profile",
      // Memory candidate phase/priority reads only these profile settings.
      // Use the same effective defaults as memoryPolicy so the first creation
      // of an otherwise-default profile does not falsely stale a saved plan.
      profile: {
        expectedTrialsToMastery: Number(memoryProfile.expectedTrialsToMastery || 5),
        phaseThresholds: { ...memoryProfile.phaseThresholds }
      },
      schedulerAvailability: {
        timeZone: availability.timeZone,
        policyVersion: availability.policyVersion ?? null,
        weeklyWindows: (availability.weeklyWindows || []).map((window) => ({
          id: window.id,
          weekday: window.weekday,
          startTime: window.startTime,
          endTime: window.endTime,
          confirmed: window.confirmed,
          disambiguation: window.disambiguation
        })),
        fixedEvents: (availability.fixedEvents || []).map((event) => ({
          id: event.id,
          dateKey: event.dateKey,
          startTime: event.startTime,
          endTime: event.endTime,
          timeZone: event.timeZone,
          confirmed: event.confirmed,
          source: event.source,
          disambiguation: event.disambiguation
        }))
      }
    }];

    const questionAttempts = (state.questionAttempts || []).filter((attempt) => {
      const contextSubject = String(attempt?.context?.subjectId || "").trim();
      if (contextSubject) return contextSubject === String(subject.id);
      return subjectQuestionIds.has(String(attempt?.target?.id || ""));
    });
    const learningEvidence = (state.memoryEvidence || []).filter((evidence) => {
      const contextSubject = String(evidence?.subjectId || evidence?.context?.subjectId || "").trim();
      if (contextSubject) return contextSubject === String(subject.id);
      if (evidence?.sessionId) return subjectSessionsById.has(String(evidence.sessionId));
      return sourceBelongsToSubject(evidence, subject);
    });
    const timerHistory = Array.isArray(state.timerHistory)
      ? state.timerHistory
      : state.timerHistory ? [state.timerHistory] : [];

    return createSchedulerSourceWatermarks({
      subjectId: subject.id,
      capturedAt,
      sources: {
        learningSessions: [...subjectSessions, ...syntheticSessions],
        learningEvidence,
        examQuestionAttempts: questionAttempts,
        examQuestions: subjectQuestions,
        topics: subjectTopics,
        topicRevisionEvents: subjectTopicRevisionEvents,
        assessments: scoped(state.assessments),
        learnerProfiles: profileWatermark,
        memoryEtaHistory: Array.isArray(etaHistorySnapshot) ? etaHistorySnapshot : [],
        subjects: [subject],
        decks: scoped(state.decks),
        heaps: scoped(state.heaps),
        tags: scoped(state.tags),
        tasks: scoped(state.tasks),
        commitments: scoped(state.commitments),
        cards: (state.cards || []).filter((card) =>
          sourceBelongsToSubject(card, subject) ||
          deckIds.has(String(card?.deckId || ""))
        ),
        nodes: scoped(state.nodes),
        quotes: scoped(state.quotes),
        cues: scoped(state.cues)
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Replanning: compare current inputs with the saved revision's input record.
  // ---------------------------------------------------------------------------
  function queueSchedulerReplanTrigger(trigger) {
    if (!trigger || state.disposed) return;
    const existing = (state.pendingReplanTriggers || []).find((item) =>
      item.store === trigger.store && item.reason === trigger.reason
    );
    if (existing) {
      existing.recordIds = [...new Set([
        ...(existing.recordIds || []),
        ...(trigger.recordIds || [])
      ])].sort();
      existing.remote = existing.remote && trigger.remote === true;
    } else {
      state.pendingReplanTriggers.push({
        ...trigger,
        id: "scheduler-replan-" + (++state.replanTriggerSequence)
      });
    }
    if (state.pendingReplanTriggers.length > 40) {
      state.pendingReplanTriggers.splice(0, state.pendingReplanTriggers.length - 40);
    }
    renderReplanNotice();
  }

  function latestSavedRevisionForSubject(subject) {
    return (state.planRevisions || [])
      .filter((revision) =>
        String(revision?.subjectId || "") === String(subject?.id || "") &&
        revision?.sourceWatermarks
      )
      .sort((left, right) =>
        Number(right.createdAt || 0) - Number(left.createdAt || 0) ||
        Number(right.revisionNumber || 0) - Number(left.revisionNumber || 0) ||
        String(left.id || "").localeCompare(String(right.id || ""))
      )[0] || null;
  }

  async function detectSavedPlanSourceChanges() {
    const subject = subjectFor(el.subject?.value || state.selectedSubjectId);
    if (!subject) {
      state.pendingSourceChangeEvents = [];
      return;
    }
    const latest = latestSavedRevisionForSubject(subject);
    if (!latest?.sourceWatermarks) {
      state.pendingSourceChangeEvents = [];
      return;
    }

    const observedEvents = state.pendingSourceChangeEvents.slice();
    const current = buildSchedulerSourceWatermarkSnapshot(subject);
    const changed = compareSchedulerSourceWatermarks(latest.sourceWatermarks, current);
    for (const entry of changed) {
      const matchingEvents = observedEvents.filter((trigger) => trigger.store === entry.store);
      if (matchingEvents.length) {
        matchingEvents.forEach(queueSchedulerReplanTrigger);
        continue;
      }
      // Remote aggregate sync and Timer history have no record-level event.
      // Their changed watermark still yields a reliable source-level reason.
      const trigger = classifySchedulerReplanTrigger({
        store: entry.store,
        type: "upsert",
        ids: []
      });
      if (trigger) queueSchedulerReplanTrigger(trigger);
    }
    // Notifications are only hints. Once their canonical source has been
    // compared, discard them whether they proved material or cosmetic.
    state.pendingSourceChangeEvents = [];
  }

  function reconcilePendingReplanTriggers() {
    if (!state.pendingReplanTriggers.length) {
      renderReplanNotice();
      return;
    }
    const subject = subjectFor(el.subject?.value || state.selectedSubjectId);
    if (!subject) return;
    const latest = latestSavedRevisionForSubject(subject);
    if (!latest?.sourceWatermarks) return;

    const current = buildSchedulerSourceWatermarkSnapshot(subject);
    const changedStores = new Set(
      compareSchedulerSourceWatermarks(latest.sourceWatermarks, current)
        .map((entry) => entry.store)
    );
    // A queued event is only still actionable when its source has changed
    // relative to the revision now on disk. This prevents duplicate/late
    // notifications from re-opening a prompt after a successful rebuild,
    // while retaining any source change that arrived during the build.
    state.pendingReplanTriggers = state.pendingReplanTriggers.filter((trigger) =>
      trigger.store === "scheduler-input" || changedStores.has(trigger.store)
    );
    renderReplanNotice();
  }

  // ---------------------------------------------------------------------------
  // Session lookup and explanations of saved planning decisions.
  // ---------------------------------------------------------------------------
  function sessionFor(id) {
    return state.sessions.find((session) => session.id === id) || null;
  }

  function memoryTargetForItem(item) {
    if (!item || item.activity !== "memory") return null;
    const kind = item.kind === "flashcard" ? "card" :
      item.kind === "analysis" ? "analysis" : null;
    return kind ? { kind, id: String(item.targetId) } : null;
  }

  function latestRetentionPrediction(target, beforeAt) {
    if (!target) return null;
    const candidates = [];
    const processedPredictionIds = new Set();
    for (const session of state.sessions) {
      for (const event of session.events || []) {
        const evaluatedId = String(event?.retentionEvaluation?.predictionId || "");
        if (evaluatedId) processedPredictionIds.add(evaluatedId);
      }
    }
    for (const session of state.sessions) {
      for (const event of session.events || []) {
        const forecast = event?.retentionPrediction;
        if (event?.type !== "first-pass-outcome-recorded" ||
            forecast?.available !== true ||
            !forecast.id ||
            processedPredictionIds.has(String(forecast.id)) ||
            forecast.target?.kind !== target.kind ||
            forecast.target?.id !== target.id) continue;
        const predictedAt = Number(forecast.predictedAt ?? event.at);
        const scheduledFor = Number(forecast.scheduledFor);
        if (!Number.isFinite(predictedAt) || predictedAt >= beforeAt ||
            !Number.isFinite(scheduledFor)) continue;
        candidates.push({ forecast, predictedAt, scheduledFor });
      }
    }
    candidates.sort((left, right) =>
      right.predictedAt - left.predictedAt ||
      right.scheduledFor - left.scheduledFor
    );
    return candidates[0]?.forecast || null;
  }


  function sessionTitle(session) {
    const index = session.planSessionIndex == null ? "" : " " + session.planSessionIndex;
    const subject = String(session.context?.subjectKey || "").trim();
    return (subject ? subject + " · " : "") + "Micro-session" + index;
  }

  // ---------------------------------------------------------------------------
  // Saved plan explanations: decision traces, revision changes and summaries.
  // ---------------------------------------------------------------------------
  function renderDecisionTrace(item) {
    const reasons = Array.isArray(item?.priorityReasons) ? item.priorityReasons :
      Array.isArray(item?.reasons) ? item.reasons : [];
    const factors = normalizeSchedulerDecisionFactors(reasons);
    const inputs = item?.decisionInputs;
    if (!factors.length && !inputs) return "";
    const rows = factors.length
      ? '<details class="scheduler-note"><summary>Why NeuroNet selected this</summary>' +
        '<div class="scheduler-decision-table-wrap"><table class="scheduler-decision-table">' +
        '<thead><tr><th>Factor</th><th>Effect</th><th>Contribution</th></tr></thead><tbody>' +
        factors.map((factor) =>
          '<tr><th scope="row">' + escapeHtml(factor.label) + '</th><td>' +
          escapeHtml(factor.effect) + '</td><td>' +
          escapeHtml(factor.contribution === null ? "Not quantified" : factor.contribution.toFixed(3)) +
          (factor.rawContribution === null ? "" : '<small>Raw: ' +
            escapeHtml(factor.rawContribution.toFixed(3)) + '</small>') +
          '</td></tr>'
        ).join("") +
        '</tbody></table></div></details>'
      : "";
    const snapshot = inputs
      ? '<details class="scheduler-note"><summary>Inspect full numerical decision inputs</summary>' +
        '<pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;max-height:320px;overflow:auto">' +
        escapeHtml(JSON.stringify(inputs, null, 2)) + "</pre></details>"
      : "";
    return rows + snapshot;
  }

  function renderEssentialWorkTrace(item) {
    const decision = item?.decisionInputs?.essentialWorkClassification;
    if (!decision) return "";
    const label = decision.essential === true ? "Essential" : "Discretionary";
    const reasons = Array.isArray(decision.reasons) ? decision.reasons : [];
    return '<div class="scheduler-note"><strong>' + label + '</strong> · ' +
      escapeHtml(reasons.join(" ")) + "</div>";
  }

  function revisionDiffItemLabel(itemId) {
    const id = String(itemId || "");
    if (id.startsWith("topic:")) {
      const targetId = id.slice("topic:".length);
      const topic = state.topics.find((record) => String(record.id) === targetId);
      return topic ? String(topic.title || "Topic") : "Topic (" + targetId + ")";
    }
    if (id.startsWith("exam-question:")) {
      const targetId = id.slice("exam-question:".length);
      const question = state.questions.find((record) => String(record.id) === targetId);
      return question
        ? String(question.prompt || "Exam question").replace(/\s+/g, " ").slice(0, 115)
        : "Exam question (" + targetId + ")";
    }
    if (id.startsWith("memory:")) {
      const targetId = id.slice("memory:".length);
      const card = state.cards.find((record) => String(record.id) === targetId);
      if (card) return String(card.front || "Memory card").replace(/\s+/g, " ").slice(0, 115);
      const node = state.nodes.find((record) => String(record.id) === targetId);
      return node
        ? String(node.title || node.analysis || "Analysis item").replace(/\s+/g, " ").slice(0, 115)
        : "Memory item (" + targetId + ")";
    }
    return id || "Unknown learning item";
  }

  function revisionDiffLocation(item, revision) {
    if (!item) return "not included in this revision";
    if (item.status === "deferred") {
      return "deferred" + (item.dateKey ? " for " + item.dateKey : "") +
        (item.reason ? " · " + item.reason : "");
    }
    if (item.status === "unestimated") {
      return "unestimated" + (item.reason ? " · " + item.reason : "");
    }
    if (item.dateKey) {
      let location = item.dateKey;
      if (item.slot) {
        try {
          const formatter = new Intl.DateTimeFormat("en-GB", {
            timeZone: revision?.timeZone || "UTC",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23"
          });
          location += " · " + formatter.format(new Date(item.slot.startAt)) +
            "–" + formatter.format(new Date(item.slot.endAt));
        } catch {}
      } else if (item.sessionIndex != null) {
        location += " · session " + item.sessionIndex;
      }
      return location;
    }
    return item.status || "included";
  }

  function renderRevisionDiff(diff) {
    if (!el.revisionDiff) return;
    if (!diff?.hasPreviousRevision) {
      el.revisionDiff.hidden = true;
      if (el.revisionDiffSummary) el.revisionDiffSummary.textContent = "";
      if (el.revisionDiffScope) {
        el.revisionDiffScope.hidden = true;
        el.revisionDiffScope.textContent = "";
      }
      if (el.revisionDiffItems) el.revisionDiffItems.innerHTML = "";
      return;
    }

    const counts = diff.counts || {};
    const countLabels = [
      ["added", "added"],
      ["moved", "moved"],
      ["removed", "no longer planned"],
      ["retained", "retained"],
      ["deferred", "deferred"],
      ["unestimated", "unestimated"],
      ["reintroduced", "returned to the plan"]
    ];
    const summary = countLabels
      .filter(([key]) => Number(counts[key]) > 0)
      .map(([key, label]) => Number(counts[key]) + " " + label);
    if (el.revisionDiffSummary) {
      el.revisionDiffSummary.textContent = "Compared with revision #" +
        String(diff.previousRevision?.revisionNumber ?? "—") + ": " +
        (summary.length ? summary.join(" · ") : "no item changes");
    }

    const scope = diff.scopeChanges || {};
    const scopeNotes = [];
    if (scope.activityModeChanged) scopeNotes.push("activity selection changed");
    if (scope.examModeChanged) scopeNotes.push("exam selection changed");
    if (scope.horizonChanged) scopeNotes.push("planning horizon changed");
    if (scope.seriesChanged && !scopeNotes.length) scopeNotes.push("planning series changed");
    if (el.revisionDiffScope) {
      el.revisionDiffScope.hidden = !scopeNotes.length;
      el.revisionDiffScope.textContent = scopeNotes.length
        ? "The planning scope also changed (" + scopeNotes.join(", ") +
          "); additions and omissions should be read in that context."
        : "";
    }

    const actionLabels = {
      added: "Added",
      moved: "Moved",
      removed: "No longer planned",
      retained: "Retained",
      deferred: "Deferred",
      unestimated: "Unestimated",
      reintroduced: "Returned to the plan"
    };
    const order = ["added", "moved", "removed", "retained", "deferred", "unestimated", "reintroduced"];
    const changes = Array.isArray(diff.changes) ? diff.changes : [];
    const sections = order.map((action) => {
      const rows = changes.filter((entry) => entry.action === action);
      if (!rows.length) return "";
      const visibleCount = Math.min(rows.length, 12);
      const visibleRows = rows.slice(0, visibleCount).map((entry) => {
        const label = escapeHtml(revisionDiffItemLabel(entry.itemId));
        let detail = "";
        if (action === "moved") {
          detail = revisionDiffLocation(entry.previous, diff.previousRevision) +
            " → " + revisionDiffLocation(entry.current, diff.currentRevision);
        } else if (action === "deferred" || action === "unestimated" || action === "reintroduced") {
          detail = revisionDiffLocation(entry.current, diff.currentRevision);
        } else if (action === "added") {
          detail = revisionDiffLocation(entry.current, diff.currentRevision);
        } else if (action === "removed") {
          detail = "No longer included in this plan; the canonical learning item was not deleted.";
        } else if (action === "retained") {
          detail = revisionDiffLocation(entry.current, diff.currentRevision);
        }
        return '<div class="scheduler-note"><strong>' + label + '</strong>' +
          (detail ? " · " + escapeHtml(detail) : "") + "</div>";
      }).join("");
      const remainder = rows.length > visibleCount
        ? '<div class="scheduler-note">' + (rows.length - visibleCount) +
          " more item(s)</div>"
        : "";
      return '<section class="scheduler-revision-diff-group"><strong>' +
        escapeHtml(actionLabels[action]) + " (" + rows.length + ")</strong>" +
        visibleRows + remainder + "</section>";
    }).join("");

    if (el.revisionDiffItems) el.revisionDiffItems.innerHTML = sections ||
      '<div class="scheduler-note">No item membership or placement changes.</div>';
    el.revisionDiff.hidden = false;
  }

  function itemLabel(item) {
    if (item.activity === "topic") {
      const topic = state.topics.find((record) => record.id === item.targetId);
      return topic?.title || item.topicTitle || "Topic revision";
    }
    if (item.activity === "exam-question") {
      const question = state.questions.find((record) => record.id === item.targetId);
      return question
        ? String(question.prompt || "Exam question").replace(/\\s+/g, " ").slice(0, 115)
        : "Exam question";
    }
    if (item.kind === "flashcard") {
      const card = state.cards.find((record) => record.id === item.targetId);
      return card ? String(card.front || "Memory card").replace(/\\s+/g, " ").slice(0, 115) : "Memory card";
    }
    const node = state.nodes.find((record) => record.id === item.targetId);
    return node ? String(node.title || node.analysis || "Analysis item").replace(/\\s+/g, " ").slice(0, 115) : "Analysis item";
  }

  // ---------------------------------------------------------------------------
  // Plan display: saved sessions, calendar, agenda and selected work.
  // ---------------------------------------------------------------------------
  function renderSavedSessions() {
    if (!el.saved) return;
    // Sessions created by the current plan already appear in Prepared
    // micro-sessions. Repeating them here creates duplicate Start/Continue
    // controls and makes one planned session look like two separate tasks.
    const currentPlanIsVisible = Boolean(
      el.planningControls?.open && el.planPanel && !el.planPanel.hidden
    );
    const currentPlanSessionIds = new Set(currentPlanIsVisible
      ? (state.latestPlan?.savedSessions || []).map((session) => String(session.id))
      : []
    );
    const visible = state.sessions
      .filter((session) => !currentPlanSessionIds.has(String(session.id)))
      .slice()
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
      .slice(0, 16);
    if (!visible.length) {
      el.saved.innerHTML = '<div class="scheduler-empty">No earlier sessions to resume. Your current plan is shown above.</div>';
      return;
    }
    el.saved.innerHTML = visible.map((session) => {
      const progress = getLearningSessionProgress(session);
      const next = getNextLearningSessionItem(session);
      const status = session.status.replace(/-/g, " ");
      const planning = session.context?.planning || {};
      const details = [
        progress.firstPassCompleted + "/" + session.items.length + " first pass",
        progress.repairRequired ? progress.repairCompleted + "/" + progress.repairRequired + " repairs" : "No repair items",
        session.futureObligations.length + " future obligations"
      ];
      if (planning.selfReportedAvailableMs > 0) {
        details.push(durationLabel(planning.selfReportedAvailableMs) + " originally available");
      }
      if (planning.capacityHistoryDays > 0 && planning.observedCapacityMedianMs > 0) {
        details.push(
          durationLabel(planning.observedCapacityMedianMs) +
          " observed daily median (" + planning.capacityHistoryDays + " days)"
        );
      }
      if (planning.unestimated?.length) {
        details.push(planning.unestimated.length + " unestimated in plan");
      }
      if (planning.deferred?.length) {
        details.push(planning.deferred.length + " deferred in plan");
      }
      const action = ["ready", "paused", "active"].includes(session.status)
        ? '<button type="button" class="scheduler-btn primary" data-action="resume" data-session-id="' + escapeHtml(session.id) + '">' +
          (session.status === "ready" ? "Start session" : "Continue session") + "</button>"
        : "";
      return '<article class="scheduler-session-card">' +
        '<div class="scheduler-session-head"><strong>' + escapeHtml(sessionTitle(session)) +
        '</strong><span class="scheduler-chip">' + escapeHtml(status) + "</span></div>" +
        '<div class="scheduler-summary">' + details.map((detail) =>
          '<span class="scheduler-stat">' + escapeHtml(detail) + "</span>"
        ).join("") + "</div>" +
        '<div class="scheduler-note">' +
        (next ? "Next: " + escapeHtml(itemLabel(next)) : "This session has no pending activity.") +
        (session.context?.planning?.sessionTargetMs
          ? " · Target " + escapeHtml(durationLabel(session.context.planning.sessionTargetMs))
          : "") +
        (session.context?.planning?.activityMode
          ? " · " + escapeHtml(session.context.planning.activityMode.replace(/-/g, " "))
          : "") +
        "</div>" +
        '<div class="scheduler-actions">' + action +
        '<button type="button" class="scheduler-btn subtle" data-action="view" data-session-id="' + escapeHtml(session.id) + '">View progress</button>' +
        "</div></article>";
    }).join("");
  }

  function renderLearningCalendar(plan, savedSessions) {
    if (!el.calendarView || !el.todayAgenda || !el.weekAgenda || !el.unscheduledTopics) return;
    const todayKey = plan.availabilitySnapshot?.today?.dateKey || schedulerLocalDateKeyAt(Date.now(), plan.availabilitySnapshot?.timeZone || "Europe/London");
    const timeZone = plan.sessionPlacement?.timeZone || plan.availabilitySnapshot?.timeZone || "Europe/London";
    const placements = new Map((plan.sessionPlacement?.placements || []).map((item) => [item.sessionIndex, item]));
    const savedByIndex = new Map((savedSessions || []).map((session) => [session.planSessionIndex, session]));
    const rows = (plan.sessions || []).map((session) => {
      const item = session.items?.[0] || {};
      const placement = placements.get(session.index) || null;
      const saved = savedByIndex.get(session.index) || null;
      const dateKey = placement?.dateKey || saved?.context?.planning?.planningInputs?.plannedDateKey || todayKey;
      const items = Array.isArray(session.items) ? session.items : [item];
      const activities = [...new Set(items.map((entry) =>
        entry.activity === "topic" ? "Topic revision" :
          entry.activity === "exam-question" ? "Exam practice" : "Memory review"
      ))];
      const subject = state.subjects.find((record) => record.id === plan.subjectId);
      const start = placement ? localClockLabel(placement.startAt, timeZone) : "";
      const end = placement ? localClockLabel(placement.endAt, timeZone) : "";
      // dateKey is already a calendar date in the Scheduler zone. Format
      // that date in UTC so zones east of UTC+12 cannot shift it to tomorrow.
      const dateLabel = dateKey === todayKey ? "Today" : new Intl.DateTimeFormat("en-GB", {
        timeZone: "UTC", weekday: "short", day: "numeric", month: "short"
      }).format(new Date(dateKey + "T12:00:00Z"));
      return {
        dateKey,
        startAt: placement?.startAt ?? Number.MAX_SAFE_INTEGER,
        title: items.map(itemLabel).join(" · "),
        detail: [subject?.name || "Subject", activities.join(" + ")].join(" · "),
        time: placement ? (dateKey === todayKey ? start + "–" + end : dateLabel + " · " + start + "–" + end) : "Time not assigned",
        duration: durationLabel(session.estimatedStudyMs),
        reason: items.map((entry) => String(entry.selectionReason || "")).filter(Boolean).join(" · "),
        placed: Boolean(placement),
        topicId: item.activity === "topic" ? item.targetId : null
      };
    });
    for (const recovery of plan.sessionPlacement?.recoveryBreaks || []) {
      const dateLabel = recovery.dateKey === todayKey ? "Today" : new Intl.DateTimeFormat("en-GB", {
        timeZone: "UTC", weekday: "short", day: "numeric", month: "short"
      }).format(new Date(recovery.dateKey + "T12:00:00Z"));
      const start = localClockLabel(recovery.startAt, timeZone);
      const end = localClockLabel(recovery.endAt, timeZone);
      rows.push({
        dateKey: recovery.dateKey,
        startAt: recovery.startAt,
        title: "Recovery break",
        detail: "Protected time in the planned programme",
        time: recovery.dateKey === todayKey ? start + "–" + end : dateLabel + " · " + start + "–" + end,
        duration: durationLabel(recovery.durationMs),
        reason: "",
        placed: true,
        topicId: null
      });
    }
    for (const interval of plan.sessionPlacement?.timeline || []) {
      if (interval.type !== "fixed" && interval.type !== "unallocated") continue;
      const dateLabel = interval.dateKey === todayKey ? "Today" : new Intl.DateTimeFormat("en-GB", {
        timeZone: "UTC", weekday: "short", day: "numeric", month: "short"
      }).format(new Date(interval.dateKey + "T12:00:00Z"));
      const start = localClockLabel(interval.startAt, timeZone);
      const end = localClockLabel(interval.endAt, timeZone);
      rows.push({
        dateKey: interval.dateKey,
        startAt: interval.startAt,
        title: interval.type === "fixed" ? interval.title : "Unallocated permitted time",
        detail: interval.type === "fixed"
          ? "Fixed commitment · protected"
          : "Left open; no additional work was justified",
        time: interval.dateKey === todayKey ? start + "–" + end : dateLabel + " · " + start + "–" + end,
        duration: durationLabel(interval.durationMs),
        reason: "",
        placed: true,
        topicId: null
      });
    }
    rows.sort((left, right) => left.dateKey.localeCompare(right.dateKey) || left.startAt - right.startAt || left.title.localeCompare(right.title));
    const availabilityDeclared = plan.availabilitySnapshot?.today?.availabilityDeclared === true;
    const emptyMessage = availabilityDeclared
      ? "No sessions are placed in this part of the week."
      : "No clock times are assigned yet. Add weekly availability so NeuroNet can place sessions on your calendar.";
    const renderRows = (items) => items.length ? items.map((item) =>
      '<article class="scheduler-agenda-entry"><span class="scheduler-agenda-time">' + escapeHtml(item.time) + ' · ' + escapeHtml(item.duration) + '</span><strong>' + escapeHtml(item.title) + '</strong><small>' + escapeHtml(item.detail) + (item.reason ? ' · ' + escapeHtml(item.reason) : '') + '</small></article>'
    ).join("") : '<p class="scheduler-agenda-empty">' + escapeHtml(emptyMessage) + '</p>';
    const todayRows = rows.filter((item) => item.placed && item.dateKey === todayKey);
    const futureRows = rows.filter((item) => item.placed && item.dateKey > todayKey);
    el.todayAgenda.innerHTML = renderRows(todayRows);
    el.weekAgenda.innerHTML = renderRows(futureRows);
    const unscheduledById = new Map();
    for (const item of (Array.isArray(plan.unscheduledTopics) ? plan.unscheduledTopics : [])) {
      unscheduledById.set(String(item.topicId), item);
    }
    for (const item of rows.filter((row) => !row.placed && row.topicId)) {
      if (!unscheduledById.has(String(item.topicId))) {
        unscheduledById.set(String(item.topicId), { topicId: item.topicId, title: item.title, reason: "No confirmed time slot is available yet." });
      }
    }
    const unscheduled = [...unscheduledById.values()];
    el.unscheduledTopics.innerHTML = unscheduled.length ? unscheduled.map((item) => {
      const reason = availabilityDeclared
        ? item.reason || "Not enough remaining time in this planning horizon."
        : "Add weekly availability to place this Topic on the calendar. " + (item.reason || "");
      return '<article class="scheduler-agenda-entry"><strong>' + escapeHtml(item.title || "Topic") + '</strong><small>' + escapeHtml(reason) + '</small></article>';
    }).join("") : plan.topicSessionsExcluded
      ? '<p class="scheduler-agenda-empty">Topic sessions are excluded by the selected activity mode. Choose the combined Topics + Memory + exam questions mode to schedule them.</p>'
      : state.topics.some((topic) => topic.subjectId === plan.subjectId && topic.status !== "archived")
        ? '<p class="scheduler-agenda-empty">All recommended Topics fit within this plan.</p>'
        : '<p class="scheduler-agenda-empty">No Topics are available for this subject yet. Add a Topic below or create learning material first.</p>';
    if (el.calendarEmpty) el.calendarEmpty.hidden = true;
    el.calendarView.hidden = false;
  }

  function renderPlan(plan, savedSessions) {
    renderRevisionDiff(plan.revisionDiff);
    if (!el.planPanel || !el.planSummary || !el.planList) return;
    el.planPanel.hidden = false;
    renderLearningCalendar(plan, savedSessions);
    const parts = [
      ...(plan.planRevision ? ["planning record #" + plan.planRevision.revisionNumber + " saved"] : []),
      ...(plan.topicSessionPlanning?.sessions?.length ? [plan.topicSessionPlanning.sessions.length + " Topic revision session(s) proposed for today"] : []),
      ...(plan.revisionReservations?.reservedItemCount ? [
        plan.revisionReservations.reservedItemCount + " item(s) preserved from " +
        plan.revisionReservations.reservedSessionCount + " earlier ready/active/paused/completed session(s)"
      ] : []),
      ...(plan.revisionReservations?.conflicts?.length ? [
        "warning: " + plan.revisionReservations.conflicts.length +
        " item(s) were already committed in multiple earlier sessions"
      ] : []),
      ...(plan.revisionSequenceConflicts?.length ? [
        "warning: " + plan.revisionSequenceConflicts.length +
        " concurrent planning-record conflict(s) from another device; prior decision records were retained"
      ] : []),
      ...(plan.replanTriggers?.length ? [
        "new revision requested after: " + [...new Set(plan.replanTriggers.map((trigger) => trigger.reason))].join(" ")
      ] : []),
      plan.candidateCounts.scheduledItems + " items scheduled",
      (plan.essentialWorkPolicy?.counts?.essential || 0) + " essential · " +
        (plan.essentialWorkPolicy?.counts?.discretionary || 0) + " discretionary",
      plan.sessions.length + " manageable sessions",
      "~" + durationLabel(plan.horizonEstimatedStudyMs ?? plan.estimatedStudyMs) + " planned study across horizon",
      durationLabel(plan.dailyStudyBudgetMs) + " today's selected workload target",
      plan.workloadEnvelope?.hardAvailableMs == null
        ? "hard availability not supplied"
        : durationLabel(plan.workloadEnvelope.hardAvailableMs) + " hard availability",
      plan.budget.historyDays
        ? "capacity anchored to " + plan.budget.historyDays + " observed days"
        : "capacity based on reported availability"
    ];
    if (plan.availabilitySnapshot?.availabilityDeclared) {
      parts.push(
        "permitted windows: " + durationLabel(plan.availabilitySnapshot.today.hardAvailableMs) +
        " free today · " + plan.availabilitySnapshot.timeZone
      );
    }
    if (plan.sessionPlacement?.status === "availability-unknown") {
      parts.push("clock-time slots not inferred · no weekly availability declared");
    } else if (plan.sessionPlacement && plan.sessions.length) {
      const daysUsed = new Set(plan.sessionPlacement.placements.map((row) => row.dateKey)).size;
      parts.push(plan.sessionPlacement.placements.length + " / " + plan.sessions.length +
        " sessions placed across " + daysUsed + " day(s)");
      if (plan.sessionPlacement.futureDaysUsed) {
        parts.push(plan.sessionPlacement.futureDaysUsed + " future day(s) used for carry-over");
      }
    }
    const sourceSummary = plan.sourceAdapterSummary;
    if (sourceSummary) {
      const hasContext = sourceSummary.todo.openTaskCount ||
        sourceSummary.commitments.occurrenceCount ||
        sourceSummary.timer.dayCount ||
        sourceSummary.mindmap.workspaceAssociationCount;
      if (hasContext) {
        parts.push(
          "source context: " + sourceSummary.todo.openTaskCount + " Todo tasks · " +
          sourceSummary.todo.essentialWorkloadCandidateCount +
          " Todo task signal(s) assessed under the essential-work rules or a learner override (duration unknown, not timed) · " +
          sourceSummary.commitments.dueTodayUnestimatedCount + " due commitment(s) today · " +
        sourceSummary.commitments.upcomingCount + " upcoming commitment occurrence(s) in " +
        COMMITMENT_LOOKAHEAD_DAYS + " days · " +
          sourceSummary.timer.dayCount + " Timer days · " +
          sourceSummary.mindmap.workspaceAssociationCount + " untyped Mindmap links"
        );
      }
    }
    if (plan.candidateCounts.unestimated) parts.push(plan.candidateCounts.unestimated + " without an estimate");
    if (plan.candidateCounts.todoEssentialSignals) {
      parts.push(plan.candidateCounts.todoEssentialSignals +
        " Todo task signal(s) assessed against the essential floor; " +
        plan.candidateCounts.todoEssentialUnestimated +
        " remain essential but unestimated, and none are timed");
    }
    if (plan.candidateCounts.commitmentOccurrencesDueToday) {
      parts.push(plan.candidateCounts.commitmentOccurrencesDueToday +
        " recurring commitment(s) due today · duration unknown");
    }
    if (plan.candidateCounts.commitmentOccurrencesCompletedToday) {
      parts.push(plan.candidateCounts.commitmentOccurrencesCompletedToday +
        " commitment(s) completed today");
    }
    if (plan.candidateCounts.commitmentOccurrencesSkippedToday) {
      parts.push(plan.candidateCounts.commitmentOccurrencesSkippedToday +
        " commitment(s) explicitly skipped today");
    }
    if (plan.todoFinishSuggestions?.selectedCount) {
      parts.push(plan.todoFinishSuggestions.selectedCount + " separate Todo small-finish suggestion(s) · ~" +
        durationLabel(plan.todoFinishSuggestions.reservedDurationMs));
    }
    if (plan.candidateCounts.deferred) parts.push(plan.candidateCounts.deferred + " deferred");
    el.planSummary.innerHTML = parts.map((part) =>
      '<span class="scheduler-stat">' + escapeHtml(part) + "</span>"
    ).join("");

    const byIndex = new Map(savedSessions.map((session) => [session.planSessionIndex, session]));
    const blocks = [];
    if (plan.revisionReservations?.reservations?.length) {
      const reservationRows = plan.revisionReservations.reservations.map((reservation) => {
        const dateLabel = reservation.dateKey || "date not recorded";
        const revisionLabel = reservation.revisionNumber == null
          ? "earlier session"
          : "revision #" + reservation.revisionNumber;
        return '<div class="scheduler-session-item"><strong>' +
          escapeHtml(revisionLabel + " · " + reservation.status.replace(/-/g, " ")) +
          '</strong><span>' + escapeHtml(dateLabel + " · " + reservation.itemIds.length +
            " item(s) · " + reservation.reason.replace(/-/g, " ")) + '</span></div>';
      }).join("");
      blocks.push(
        '<article class="scheduler-session-card"><div class="scheduler-session-head"><strong>Work preserved from earlier revisions</strong>' +
        '<span class="scheduler-chip">No duplicate scheduling</span></div>' +
        reservationRows +
        '<div class="scheduler-note">Ready work in this horizon, active or paused sessions, and completed work scheduled in this horizon are not silently replaced by a new plan. Stopped sessions release their items to the existing future-obligation flow. A ready session remains reserved even after its suggested slot passes. It stays available in saved sessions until stopped; completion preserves its history, and it can become eligible again after leaving the current horizon.</div></article>'
      );
    }
    const envelope = plan.workloadEnvelope;
    const availabilitySnapshot = plan.availabilitySnapshot;
    if (availabilitySnapshot?.availabilityDeclared ||
        availabilitySnapshot?.today?.fixedEventCount ||
        (availabilitySnapshot?.exclusions || []).some((item) => item.dateKey === availabilitySnapshot.today?.dateKey)) {
      const todayAvailability = availabilitySnapshot.today;
      const freeRows = (todayAvailability.freeIntervals || []).map((interval) =>
        '<div class="scheduler-session-item"><strong>' +
        escapeHtml(localClockLabel(interval.startAt, availabilitySnapshot.timeZone) + "–" +
          localClockLabel(interval.endAt, availabilitySnapshot.timeZone)) +
        '</strong><span>' + escapeHtml(durationLabel(interval.durationMs)) + " permitted</span></div>"
      ).join("");
      const fixedRows = (todayAvailability.fixedEvents || []).map((event) =>
        '<div class="scheduler-session-item"><strong>' +
        escapeHtml(event.label || "Confirmed fixed event") + '</strong><span>' +
        escapeHtml(localClockLabel(event.startAt, event.timeZone) + "–" +
          localClockLabel(event.endAt, event.timeZone)) + " · hard block</span></div>"
      ).join("");
      const warnings = [];
      if (todayAvailability.overlappingFixedEvents?.length) {
        warnings.push(todayAvailability.overlappingFixedEvents.length + " overlapping fixed-event pair(s) detected; hard blocks are unioned, not double-counted.");
      }
      const dateExclusions = (availabilitySnapshot.exclusions || [])
        .filter((item) => item.dateKey === todayAvailability.dateKey);
      if (dateExclusions.length) {
        warnings.push(dateExclusions.length + " interval(s) need a time-zone/DST correction and were not applied as availability or hard blocks.");
      }
      blocks.push(
        '<article class="scheduler-session-card"><div class="scheduler-session-head"><strong>Today&#39;s explicit time constraints</strong>' +
        '<span class="scheduler-chip">' + escapeHtml(availabilitySnapshot.timeZone) + '</span></div>' +
        (fixedRows ? '<div class="scheduler-note"><strong>Confirmed fixed events</strong></div>' + fixedRows : '') +
        (availabilitySnapshot.availabilityDeclared
          ? '<div class="scheduler-note">Permitted time after fixed-event blocks: ~' +
            escapeHtml(durationLabel(todayAvailability.hardAvailableMs)) + '. ' +
            escapeHtml(durationLabel(todayAvailability.hardBlockedMs)) + ' of the declared window is blocked.</div>' +
            (freeRows || '<div class="scheduler-empty">No permitted study interval remains today.</div>')
          : '<div class="scheduler-note">Confirmed fixed events exist, but no weekly study-availability windows are configured. The manual study-minutes ceiling remains in use because the system does not know when you are otherwise available.</div>') +
        warnings.map((warning) => '<div class="scheduler-note">' + escapeHtml(warning) + '</div>').join("") +
        '<div class="scheduler-note">Each placed session occupies one continuous interval; sessions are never split across a fixed event or unavailable gap. Every later declared date receives its own candidate selection and workload envelope; items assigned earlier in the horizon are excluded from later dates.</div></article>'
      );
    }
    const futureAvailabilityDays = (availabilitySnapshot?.days || []).slice(1);
    const futureAvailabilityRows = futureAvailabilityDays.map((day) => {
      const free = (day.freeIntervals || []).map((interval) =>
        localClockLabel(interval.startAt, availabilitySnapshot.timeZone) + "–" +
        localClockLabel(interval.endAt, availabilitySnapshot.timeZone)
      );
      const fixed = (day.fixedEvents || []).map((event) =>
        (event.label || "Fixed event") + " " +
        localClockLabel(event.startAt, availabilitySnapshot.timeZone) + "–" +
        localClockLabel(event.endAt, availabilitySnapshot.timeZone)
      );
      const detail = day.availabilityDeclared
        ? "~" + durationLabel(day.hardAvailableMs) + " permitted" +
          (free.length ? " · " + free.join(", ") : " · no free window")
        : "No weekly permitted window declared";
      return '<div class="scheduler-session-item"><strong>' +
        escapeHtml(day.dateKey) + '</strong><span>' +
        escapeHtml(detail + (fixed.length ? " · " + fixed.join("; ") : "")) +
        '</span></div>';
    }).join("");
    if (futureAvailabilityRows) {
      blocks.push(
        '<article class="scheduler-session-card"><div class="scheduler-session-head"><strong>Next six days · time availability</strong>' +
        '<span class="scheduler-chip">' + escapeHtml(availabilitySnapshot.timeZone) + '</span></div>' +
        futureAvailabilityRows +
        '<div class="scheduler-note">Each declared future date is planned independently from its own due work, current learning evidence, source records and availability. Work already assigned earlier in the horizon is excluded from later days; unknown or blocked availability never produces a plan.</div></article>'
      );
    }
    if (Array.isArray(plan.horizonDayPlans) && plan.horizonDayPlans.length > 1) {
      const dayRows = plan.horizonDayPlans.slice(1).map((day) => {
        const target = Number(day.selectedWorkloadTargetMs) > 0
          ? "~" + durationLabel(day.selectedWorkloadTargetMs) + " selected"
          : "no timed target";
        const placed = Number(day.placedSessionCount) || 0;
        const count = Number(day.plannedSessionCount) || 0;
        const essential = Number(day.workloadEnvelope?.essentialFloorMs) > 0
          ? " · " + durationLabel(day.workloadEnvelope.essentialFloorMs) + " essential floor"
          : "";
        const unestimated = Number(day.unestimatedCount) > 0
          ? " · " + day.unestimatedCount + " unestimated"
          : "";
        return '<div class="scheduler-session-item"><strong>' +
          escapeHtml(day.dateKey) + '</strong><span>' +
          escapeHtml(day.status.replace(/-/g, " ") + " · " + target +
            " · " + placed + "/" + count + " sessions placed" + essential + unestimated) +
          '</span></div>';
      }).join("");
      blocks.push(
        '<article class="scheduler-session-card"><div class="scheduler-session-head"><strong>Future-day workload plans</strong>' +
        '<span class="scheduler-session-chip">' +
          (plan.planRevision ? "Revision #" + plan.planRevision.revisionNumber + " · " : "") +
          plan.horizonDayPlans.length + ' dates</span></div>' +
        dayRows +
        '<div class="scheduler-note">Each date uses its own candidate selection and workload envelope. The current plan is a snapshot; later learning outcomes or availability changes require a new plan run.</div></article>'
      );
    }
    const revisionHistory = [...new Map((state.planRevisions || [])
      .filter((revision) => revision && revision.subjectId === plan.subjectId)
      .map((revision) => [revision.id, revision])).values()]
      .sort((left, right) => Number(right.createdAt) - Number(left.createdAt))
      .slice(0, 4);
    if (revisionHistory.length) {
      const revisionRows = revisionHistory.map((revision) => {
        const when = new Intl.DateTimeFormat("en-GB", {
          timeZone: revision.timeZone || plan.availabilitySnapshot?.timeZone || defaultSchedulerAvailability().timeZone,
          day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
        }).format(new Date(revision.createdAt));
        const sessionCount = revision.sessions?.length || 0;
        const deferredCount = revision.deferred?.length || 0;
        const unestimatedCount = revision.unestimated?.length || 0;
        return '<div class="scheduler-session-item"><strong>Revision #' +
          revision.revisionNumber + " · " + escapeHtml(when) + '</strong><span>' +
          escapeHtml(revision.todayDateKey + "–" + revision.horizonEndDateKey +
            " · " + sessionCount + " sessions · " + deferredCount + " deferred · " +
            unestimatedCount + " unestimated") + '</span></div>';
      }).join("");
      blocks.push(
        '<article class="scheduler-session-card"><div class="scheduler-session-head"><strong>Saved plan revisions</strong>' +
        '<span class="scheduler-chip">Append-only</span></div>' +
        (plan.revisionSequenceConflicts?.length
          ? '<div class="scheduler-note">Concurrent device revisions share sequence numbers: '+
            escapeHtml(plan.revisionSequenceConflicts.map((item) => "#"+item.revisionNumber+
              " ("+item.revisionIds.length+" historical planning records)").join(", "))+
            '. These plans are all retained; revision IDs distinguish them.</div>'
          : "") +
        revisionRows +
        '<div class="scheduler-note">Each revision preserves the exact plan shown at generation time. A later plan creates a new revision; it does not rewrite earlier decisions.</div></article>'
      );
    }
    if (envelope) {
      const stretchSelected = plan.optionalStretchSelected === true;
      const stretchAvailable = envelope.optionalStretchAvailable === true &&
        Number(envelope.optionalStretchMs) > 0;
      const stretchValue = stretchAvailable
        ? "+" + durationLabel(envelope.optionalStretchMs) + " · to " +
          durationLabel(envelope.optionalStretchTargetMs)
        : "Unavailable";
      const stretchState = !stretchAvailable
        ? "The evidence gate did not offer an extra workload band today."
        : stretchSelected
          ? "Explicitly selected for this plan."
          : "Available, but not selected.";
      const explanation = Array.isArray(envelope.reasons)
        ? envelope.reasons.join(" ")
        : envelope.note || "The recommended target remains the default.";
      blocks.push(
        '<div class="scheduler-note"><strong>Reported readiness today:</strong> ' +
        escapeHtml(envelope.readiness) +
        '. This informs optional stretch only; the observed capacity anchor and recommended baseline remain separate.</div>' +
        '<div class="scheduler-workload-bands" aria-label="Daily workload bands">' +
        '<article class="scheduler-workload-band' +
          (plan.selectedWorkloadBand === "essential" ? " is-selected" : "") + '">' +
          '<span>Essential floor</span><strong>' +
          escapeHtml(durationLabel(envelope.essentialFloorMs)) +
          '</strong><p>Explicit essential work and carried-forward obligations. Unmet demand is shown separately.</p></article>' +
        '<article class="scheduler-workload-band' +
          (plan.selectedWorkloadBand === "recommended" ? " is-selected" : "") + '">' +
          '<span>Recommended target</span><strong>' +
          escapeHtml(durationLabel(envelope.recommendedTargetMs)) +
          '</strong><p>The normal workload choice. Used unless eligible optional stretch is explicitly selected.</p></article>' +
        '<article class="scheduler-workload-band' +
          (stretchSelected ? " is-selected" : "") + '">' +
          '<span>Optional stretch</span><strong>' +
          escapeHtml(stretchValue) +
          '</strong><p>' + escapeHtml(stretchState) + '</p></article>' +
        '</div><div class="scheduler-note">' + escapeHtml(explanation) + '</div>'
      );
    }
    if (Number(envelope?.unmetEssentialMs) > 0) {
      blocks.push(
        '<div class="scheduler-note"><strong>Essential work exceeds available time.</strong> Estimated essential demand is ' +
        escapeHtml(durationLabel(envelope.essentialDemandMs)) + ", against a hard limit of " +
        escapeHtml(durationLabel(envelope.hardAvailableMs)) + ". The unresolved difference is " +
        escapeHtml(durationLabel(envelope.unmetEssentialMs)) +
        "; essential items that do not fit remain visibly marked rather than silently downgraded.</div>"
      );
    }
    if (Number(envelope?.unestimatedEssentialCount) > 0) {
      blocks.push(
        '<div class="scheduler-note">' + envelope.unestimatedEssentialCount +
        " essential item(s) have no trustworthy duration estimate. They are surfaced separately and are not treated as timed work.</div>"
      );
    }
    if (envelope?.hasReliableHistory && envelope.capacityVariabilityRatio != null &&
        envelope.capacityStabilityFactor != null) {
      const variationPercent = Math.round(envelope.capacityVariabilityRatio * 100);
      const stabilityFactor = Number(envelope.capacityStabilityFactor).toFixed(2);
      const explanation = envelope.capacityStabilityAdjustmentApplied
        ? "Capacity uplift and optional stretch are damped (stability factor " + stabilityFactor + ")."
        : "No variability dampening was needed for this observed history.";
      blocks.push(
        '<div class="scheduler-note">Observed productive-time spread (median absolute deviation) is ' +
        variationPercent + "% of the median. " + explanation +
        " Reported availability remains the hard ceiling.</div>"
      );
    }
    const placementBySessionIndex = new Map(
      (plan.sessionPlacement?.placements || []).map((placement) => [placement.sessionIndex, placement])
    );
    for (const session of plan.sessions) {
      const saved = byIndex.get(session.index);
      const slot = placementBySessionIndex.get(session.index) || null;
      const todayDateKey = plan.availabilitySnapshot?.today?.dateKey || plan.sessionPlacement?.dateKey;
      const slotLabel = slot
        ? " · " + (slot.dateKey === todayDateKey ? "Today " : slot.dateKey + " ") +
          localClockLabel(slot.startAt, slot.timeZone) + "–" + localClockLabel(slot.endAt, slot.timeZone)
        : "";
      const rows = session.items.map((item) => {
        const isTopic = item.activity === "topic" || String(item.id).startsWith("topic:");
        const isExam = item.activity === "exam-question" || String(item.id).startsWith("exam-question:");
        const title = itemLabel({
          activity: isTopic ? "topic" : isExam ? "exam-question" : "memory",
          kind: item.kind,
          targetId: item.targetId || (isTopic ? String(item.id).slice(6) : isExam ? String(item.id).slice(14) : String(item.id).slice(7))
        });
        const priority = Number.isFinite(Number(item.relativePriority))
          ? "Relative priority " + Number(item.relativePriority).toFixed(2)
          : "Priority " + Number(item.priorityScore || 0).toFixed(2);
        return '<div class="scheduler-session-item"><strong>' + escapeHtml(title) +
          '</strong><span>' + escapeHtml(item.kind) + " · ~" +
          escapeHtml(durationLabel(item.estimatedDurationMs)) + " · " +
          escapeHtml(priority) + "</span></div>" +
          '<div class="scheduler-note">' + escapeHtml(item.selectionReason) + "</div>" +
          renderEssentialWorkTrace(item) +
          renderDecisionTrace(item);
      }).join("");
      blocks.push(
        '<article class="scheduler-session-card">' +
        '<div class="scheduler-session-head"><strong>Session ' + session.index +
        escapeHtml(slotLabel) + " · ~" + escapeHtml(durationLabel(session.estimatedStudyMs)) +
        '</strong><span class="scheduler-chip">' + session.items.length + " items</span></div>" +
        '<div class="scheduler-session-items">' + rows + "</div>" +
        '<div class="scheduler-actions">' +
        (saved ? '<button type="button" class="scheduler-btn primary" data-action="resume" data-session-id="' + escapeHtml(saved.id) + '">Start session</button>' : "") +
        "</div></article>"
      );
      const recovery = plan.breaks.find((item) => item.afterSessionIndex === session.index);
      if (recovery) {
        const placedRecovery = (plan.sessionPlacement?.recoveryBreaks || [])
          .find((item) => item.afterSessionIndex === session.index);
        blocks.push('<div class="scheduler-break">' +
          (placedRecovery
            ? 'Scheduled recovery: ' + escapeHtml(localClockLabel(placedRecovery.startAt, placedRecovery.timeZone) + '–' +
              localClockLabel(placedRecovery.endAt, placedRecovery.timeZone)) + ' · ' +
              escapeHtml(durationLabel(placedRecovery.durationMs))
            : 'Recovery requested: ' + escapeHtml(durationLabel(recovery.recommendedDurationMs)) +
              ' · no permitted interval was available for it') + '</div>');
      }
    }
    if (plan.sessionPlacement?.deferred?.length) {
      const deferredRows = plan.sessionPlacement.deferred.map((item) =>
        '<div class="scheduler-session-item"><strong>' +
        escapeHtml((item.dateKey ? item.dateKey + " · " : "") +
          (item.sessionIndex == null ? "Unidentified session" : "Session " + item.sessionIndex)) +
        '</strong><span>' + escapeHtml(item.reason.replace(/-/g, " ")) + "</span></div>"
      ).join("");
      blocks.push(
        '<article class="scheduler-session-card"><strong>Not assigned a clock-time slot</strong>' +
        deferredRows +
        '<div class="scheduler-note">The learning work remains saved and resumable; this plan has not fabricated a time outside confirmed availability.</div></article>'
      );
    }
    if (plan.unestimated.length) {
      blocks.push('<article class="scheduler-session-card"><strong>Needs a duration estimate</strong>' +
        plan.unestimated.map((item) => {
          const isTodo = item.activity === "todo-task";
          const isCommitment = item.activity === "commitment-occurrence";
          const title = isTodo || isCommitment
            ? (item.title || (isTodo ? "Todo task" : "Recurring commitment"))
            : itemLabel({
                activity: item.activity,
                kind: item.kind,
                targetId: item.sourceId
              });
          const detail = isTodo
            ? "Todo · Importance " + item.importance + "/5 · Due " +
              item.deadlineDate + " (" + item.deadlineState + ") · duration unknown"
            : isCommitment
              ? "Recurring commitment · " + (item.cadence || "Scheduled today") +
                " · Due today · time and duration not recorded"
              : "Not packed into a timed session";
          return '<div class="scheduler-session-item"><strong>' + escapeHtml(title) +
            '</strong><span>' + escapeHtml(detail) + "</span></div>" +
            '<div class="scheduler-note">' + escapeHtml(item.selectionReason || item.reason || "No trustworthy duration estimate yet.") + "</div>" +
            renderEssentialWorkTrace(item) +
            renderDecisionTrace(item);
        }).join("") + "</article>");
    }
    const upcomingCommitments = (plan.commitmentWorkload?.upcoming || []).slice(0, 6);
    if (upcomingCommitments.length) {
      const rows = upcomingCommitments.map((item) =>
        '<div class="scheduler-session-item"><strong>' +
        escapeHtml(item.title) + '</strong><span>' +
        escapeHtml(item.dateKey + " · " + (item.cadence || "Recurring")) +
        " · time/duration not recorded</span></div>"
      ).join("");
      const more = Math.max(0, plan.commitmentWorkload.upcomingCount - upcomingCommitments.length);
      blocks.push(
        '<article class="scheduler-session-card"><div class="scheduler-session-head"><strong>Upcoming recurring commitments</strong>' +
        '<span class="scheduler-chip">' + COMMITMENT_LOOKAHEAD_DAYS + '-day date-only view</span></div>' +
        rows +
        (more ? '<div class="scheduler-note">' + more + " more occurrence(s) in this window.</div>" : "") +
        '<div class="scheduler-note">These are forward-looking responsibilities, not today\'s essential floor. No time or duration has been inferred.</div></article>'
      );
    }
        const todoFinishSuggestions = plan.todoFinishSuggestions;
    if (todoFinishSuggestions?.suggestions?.length) {
      const suggestions = todoFinishSuggestions.suggestions.map((suggestion) => {
        const detail = [
          suggestion.dueDate ? "Due " + suggestion.dueDate : "No due date",
          suggestion.importance == null ? "Importance unrated" : "Importance " + suggestion.importance + "/5",
          "~" + durationLabel(suggestion.estimatedDurationMs)
        ].join(" · ");
        const sampleCounts = suggestion.sampleCounts || [];
        const sampleDetail = sampleCounts.length
          ? "Based on " + sampleCounts.join(" / ") +
            " learner-confirmed comparable completions per remaining step."
          : "Based on learner-confirmed comparable completions.";
        const fairnessDetail = Number(suggestion.recentResponseCount) > 0
          ? "This task has " + suggestion.recentResponseCount +
            " suggestion response(s) in the last seven days."
          : "No recent suggestion responses.";
        const anomalies = (suggestion.anomalyCounts || []).reduce((sum, count) => sum + Number(count || 0), 0);
        const steps = (suggestion.remainingItems || []).map((item) =>
          escapeHtml(item.title || "Untitled checklist step") + " · ~" +
          escapeHtml(durationLabel(item.estimatedDurationMs))
        ).join(" · ");
        return '<div class="scheduler-todo-suggestion" data-task-id="' +
          escapeHtml(suggestion.taskId) + '">' +
          '<div class="scheduler-session-item"><strong>' +
          escapeHtml(suggestion.taskTitle || "Todo task") + '</strong><span>' +
          escapeHtml(detail) + '</span></div>' +
          (steps ? '<div class="scheduler-note">' + steps + '</div>' : '') +
          '<div class="scheduler-note">' + escapeHtml(suggestion.reason) + " " +
          escapeHtml(sampleDetail) + " " + escapeHtml(fairnessDetail) +
          (anomalies ? " " + anomalies + " anomalous observation(s) were excluded from the estimate." : "") +
          '</div><div class="scheduler-actions">' +
          '<button type="button" class="scheduler-btn subtle" data-action="open-todo-task" data-task-id="' +
          escapeHtml(suggestion.taskId) + '">Open in Tasks</button>' +
          '<button type="button" class="scheduler-btn subtle" data-action="defer-todo-task" data-task-id="' +
          escapeHtml(suggestion.taskId) + '">Defer until tomorrow</button>' +
          '<button type="button" class="scheduler-btn subtle" data-action="dismiss-todo-task" data-task-id="' +
          escapeHtml(suggestion.taskId) + '">Dismiss today</button></div></div>';
      }).join("");
      blocks.push(
        '<article class="scheduler-session-card"><div class="scheduler-session-head"><strong>Suggested Todo finishes</strong>' +
        '<span class="scheduler-chip">Separate from learning sessions</span></div>' +
        '<div class="scheduler-note">These reliable small-finish suggestions fit within ' +
        escapeHtml(durationLabel(todoFinishSuggestions.residualWorkloadMs)) +
        " remaining in the selected workload target after planned learning sessions. They are not calendar slots and are not completed automatically.</div>" +
        suggestions +
        '<div class="scheduler-note">Estimated Todo effort: ~' +
        escapeHtml(durationLabel(todoFinishSuggestions.reservedDurationMs)) +
        " · " + escapeHtml(durationLabel(todoFinishSuggestions.remainingWorkloadMs)) +
        " workload headroom remains.</div></article>"
      );
    } else if (todoFinishSuggestions?.withheldReason &&
        todoFinishSuggestions.scopedTaskCount > 0 &&
        todoFinishSuggestions.candidateCount === 0 &&
        todoFinishSuggestions.unestimatedEssentialTodoCount === 0) {
      blocks.push(
        '<div class="scheduler-note">' +
        escapeHtml(todoFinishSuggestions.withheldReason) +
        '</div>'
      );
    }
    if (plan.deferred.length) {
      blocks.push('<article class="scheduler-session-card"><strong>Deferred by available time</strong>' +
        plan.deferred.map((item) => {
          const isExam = String(item.id).startsWith("exam-question:");
          const targetId = String(item.id).slice(isExam ? "exam-question:".length : "memory:".length);
          const title = itemLabel({
            activity: isExam ? "exam-question" : "memory",
            kind: item.kind,
            targetId
          });
          return '<div class="scheduler-session-item"><strong>' + escapeHtml(title) +
            '</strong><span>' + escapeHtml(item.reason || "Deferred") + " · ~" +
            escapeHtml(durationLabel(item.estimatedDurationMs)) + "</span></div>" +
            '<div class="scheduler-note">' + escapeHtml(item.selectionReason || "Selected but did not fit the available study budget.") + "</div>" +
            renderEssentialWorkTrace(item) +
            renderDecisionTrace(item);
        }).join("") + "</article>");
    }
    el.planList.innerHTML = blocks.join("") || '<div class="scheduler-empty">No activities were eligible for this plan. Check the selected subject, due work and question scope.</div>';
  }

  // ---------------------------------------------------------------------------
  // Session display: show evidence and retention history for each activity.
  // ---------------------------------------------------------------------------
  function evidenceFor(item, session) {
    if (item.activity === "topic") return [];
    const source = item.activity === "exam-question"
      ? state.questionAttempts
      : state.memoryEvidence;
    return source
      .filter((record) =>
        record.sessionId === session.id &&
        record.target?.id === item.targetId
      )
      .sort((a, b) => Number(b.occurredAt || 0) - Number(a.occurredAt || 0));
  }

  function evidenceOutcome(item, evidence) {
    if (item.activity === "exam-question") {
      const ratio = Number(evidence?.outcome?.scoreRatio);
      if (Number.isFinite(ratio)) {
        if (ratio >= 1) return "correct";
        if (ratio <= 0) return "incorrect";
        return "partial";
      }
      return "unknown";
    }
    const grade = evidence?.outcome?.grade;
    return grade === "easy" ? "correct" : grade === "kinda" ? "partial" : grade === "didnt_know" ? "incorrect" : "unknown";
  }

  function itemContent(item) {
    if (item.activity === "topic") {
      const topic = state.topics.find((record) => String(record.id) === String(item.targetId));
      return {
        title: topic?.title || item.topicTitle || "Topic revision",
        body: topic?.description || "Work through this Topic using your own notes and learning materials.",
        extra: "This is a focused revision session. Completing it records revision activity, not mastery."
      };
    }
    if (item.activity === "exam-question") {
      const question = state.questions.find((record) => record.id === item.targetId);
      return {
        title: question ? "Exam question · " + (question.totalMarks == null ? "marks not set" : question.totalMarks + " marks") : "Exam question",
        body: question?.prompt || "Open the question bank to view this question.",
        extra: question?.context?.topicIds?.length ? "Topics: " + question.context.topicIds.join(", ") : ""
      };
    }
    if (item.kind === "flashcard") {
      const card = state.cards.find((record) => record.id === item.targetId);
      return {
        title: "Memory retrieval",
        body: card?.front || "Open Memory to retrieve this item.",
        extra: "The answer remains in Memory so the existing retrieval and self-rating workflow is preserved."
      };
    }
    const node = state.nodes.find((record) => record.id === item.targetId);
    return {
      title: "Analysis / explanation",
      body: node?.title || node?.analysis || "Open Memory to work on this analysis item.",
      extra: "Use the existing Memory workflow for retrieval and grading."
    };
  }

  function renderRetentionHistory(session) {
    const timeZone = session.context?.planning?.sessionPlacement?.timeZone ||
      session.context?.planning?.availabilitySummary?.timeZone ||
      state.schedulerAvailability?.timeZone ||
      defaultSchedulerAvailability().timeZone;
    const scheduledDateTime = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
    const records = (session.events || [])
      .filter((event) =>
        event.type === "first-pass-outcome-recorded" &&
        (event.retentionPrediction || event.retentionEvaluation)
      )
      .slice(-8)
      .reverse();
    if (!records.length) return "";
    const rows = records.map((event) => {
      const prediction = event.retentionPrediction;
      const evaluation = event.retentionEvaluation;
      const targetId = String(event.itemId || prediction?.target?.id || evaluation?.target?.id || "Memory item");
      const forecastText = prediction
        ? prediction.available
          ? "Forecast " + (Number(prediction.predictedRecallProbability) * 100).toFixed(1) +
            "% at " + scheduledDateTime.format(new Date(Number(prediction.scheduledFor))) +
            " · interval multiplier ×" + Number(prediction.intervalMultiplier || 1).toFixed(3) +
            " · half-life " + escapeHtml(durationLabel(prediction.halfLifeMs)) +
            " · " + escapeHtml(prediction.fitScope || "unscoped fit") +
            " · " + escapeHtml(prediction.evidenceLevel || "ungraded evidence")
          : "Forecast unavailable: " + String(prediction.reason || "insufficient evidence")
        : "No new forecast recorded";
      const evaluationText = evaluation
        ? "Prior forecast error " +
          (evaluation.predictionError == null
            ? "not comparable"
            : (Number(evaluation.predictionError) * 100).toFixed(1) + " percentage points") +
          " · evidence weight " + Number(evaluation.evidenceWeight || 0).toFixed(2)
        : "No prior forecast to evaluate";
      const update = event.retentionCalibrationUpdate;
      const updateText = update
        ? update.applied
          ? "Calibration changed " + Number(update.parameterBefore).toFixed(3) +
            " → " + Number(update.parameterAfter).toFixed(3)
          : "Calibration unchanged · " + (update.exclusionReason || "threshold not reached")
        : "No calibration update";
      const target = prediction?.target || evaluation?.target;
      const derivedState = target
        ? state.retentionCalibrationStates.get(String(target.kind) + ":" + String(target.id))
        : null;
      const derivedText = derivedState
        ? "Current item calibration ×" + Number(derivedState.intervalMultiplier).toFixed(3) +
          " · " + Number(derivedState.effectiveObservationCount || 0) + " effective observations" +
          " · error EWMA " + Number(derivedState.calibrationErrorEwma || 0).toFixed(3)
        : "";
      return '<div class="scheduler-note"><strong>' + escapeHtml(targetId) + "</strong>" +
        "<br>" + escapeHtml(forecastText) +
        "<br>" + escapeHtml(evaluationText) +
        "<br>" + escapeHtml(updateText) +
        (derivedText ? "<br>" + escapeHtml(derivedText) : "") + "</div>";
    }).join("");
    return '<details class="scheduler-note"><summary>Retention forecast and adaptation history (' +
      records.length + ")</summary>" + rows + "</details>";
  }

  function renderRunner() {
    if (!el.runnerPanel || !el.runner) return;
    const session = state.currentSessionId ? sessionFor(state.currentSessionId) : null;
    if (!session) {
      el.runnerPanel.hidden = true;
      el.runner.innerHTML = "";
      return;
    }
    el.runnerPanel.hidden = false;
    const progress = getLearningSessionProgress(session);
    const current = getNextLearningSessionItem(session);
    const head = '<div class="scheduler-session-head" data-session-id="' + escapeHtml(session.id) + '"><div><span class="scheduler-chip">' +
      escapeHtml(session.status + " · " + session.phase) +
      '</span><h2 style="margin:8px 0 0">' + escapeHtml(sessionTitle(session)) + "</h2></div>" +
      '<button type="button" class="scheduler-btn subtle" data-action="close-runner">Close</button></div>' +
      '<div class="scheduler-summary">' +
      '<span class="scheduler-stat">' + progress.firstPassCompleted + "/" + session.items.length + " first pass</span>" +
      '<span class="scheduler-stat">' + progress.repairRequired + " repair items</span>" +
      '<span class="scheduler-stat">' + progress.futureObligationCount + " future obligations</span></div>" +
      renderRetentionHistory(session);
    if (!current) {
      const nextPlan = state.sessions.find((item) =>
        item.planId === session.planId && item.planSessionIndex > session.planSessionIndex &&
        item.status === "ready"
      );
      el.runner.innerHTML = head +
        '<div class="scheduler-current-item"><h3>' +
        (session.status === "completed" ? "Session completed" : "No active learning item") +
        '</h3><p>' +
        (session.status === "completed"
          ? "This finite session is complete. Any unresolved weaknesses remain visible as future obligations; a successful same-sitting repair is not long-term mastery."
          : "There are no pending activities in this session.") +
        "</p></div>" +
        (nextPlan ? '<div class="scheduler-actions"><button type="button" class="scheduler-btn primary" data-action="resume" data-session-id="' + escapeHtml(nextPlan.id) + '">Start next prepared session</button></div>' : "") +
        '<div class="scheduler-actions"><button type="button" class="scheduler-btn subtle" data-action="refresh">Refresh progress</button></div>';
      return;
    }

    const content = itemContent(current);
    const attempts = evidenceFor(current, session);
    const firstEvidence = current.firstPass
      ? null
      : attempts[0] || null;
    const repairEvidence = current.firstPass
      ? attempts.find((record) => Number(record.occurredAt || 0) > Number(current.firstPass.occurredAt || 0)) || null
      : null;
    const canRecordFirst = current.activity === "topic" || Boolean(firstEvidence);
    const canRecordRepair = Boolean(repairEvidence);
    const activityLabel = current.activity === "topic" ? "Topic revision" : current.activity === "exam-question"
      ? "Open in Exam Questions"
      : current.kind === "flashcard" ? "Open this card in Memory" : "Open Memory";
    const openContext = current.activity === "exam-question" ? "exam" : "memory";
    const openActivityButton = current.activity === "topic" ? "" : '<button type="button" class="scheduler-btn primary" data-action="open-activity" data-item-id="' + escapeHtml(current.id) + '" data-tool="' + openContext + '">' + activityLabel + "</button>";
    const selectedOutcome = canRecordFirst ? evidenceOutcome(current, firstEvidence) : "unknown";
    const confidenceRaw = firstEvidence?.outcome?.confidence ?? firstEvidence?.confidence;
    const confidenceValue = confidenceRaw == null ? null : Number(confidenceRaw);
    const inferredConfidence = Number.isFinite(confidenceValue) && confidenceValue >= 0 && confidenceValue <= 1
      ? confidenceValue
      : null;

    el.runner.innerHTML = head +
      '<div class="scheduler-current-item"><h3>' + escapeHtml(content.title) + '</h3><p>' +
      escapeHtml(content.body) + '</p>' +
      (content.extra ? '<p class="scheduler-note">' + escapeHtml(content.extra) + "</p>" : "") +
      '<p class="scheduler-note">Selected because: ' + escapeHtml(current.selectionReason) + "</p>" +
      '<p class="scheduler-note">Priority: ' + escapeHtml(Number(current.priorityScore || 0).toFixed(2)) +
      ' from the saved planning decision; native activity score ' + escapeHtml(current.nativePriorityScore == null ? "unavailable" : Number(current.nativePriorityScore).toFixed(2)) +
      ".</p>" + renderDecisionTrace(current) + "</div>" +
      '<div class="scheduler-actions">' + openActivityButton +
      '<button type="button" class="scheduler-btn" data-action="pause">Pause session</button>' +
      '<button type="button" class="scheduler-btn subtle" data-action="stop">Stop and defer unfinished work</button>' +
      "</div>" +
      (session.phase === "first-pass"
        ? '<section class="scheduler-current-item"><h3>Record this activity</h3>' +
          (current.activity === "topic"
            ? '<p class="scheduler-note">Work through the Topic now. When you finish, record the revision session; this records activity only, not mastery.</p>' +
              '<div class="scheduler-actions"><button type="button" class="scheduler-btn primary" data-action="record-topic-session-complete">Mark topic session complete</button></div>'
            : (canRecordFirst
            ? '<p class="scheduler-note">NeuroNet found a saved attempt in this session. Confirm how it went before the controller moves on.</p>' +
              '<div class="scheduler-evidence">' +
              '<label class="scheduler-field">Outcome<select id="schedulerOutcome">' +
              ["correct","partial","incorrect","unknown"].map((value) =>
                '<option value="' + value + '"' + (value === selectedOutcome ? " selected" : "") + ">" + value + "</option>"
              ).join("") + "</select></label>" +
              '<label class="scheduler-field">Confidence<select id="schedulerConfidence">' +
              '<option value=""' + (inferredConfidence === null ? " selected" : "") + '>Not recorded</option>' +
              (inferredConfidence !== null && ![0.25,0.5,0.75,1].includes(inferredConfidence)
                ? '<option value="' + inferredConfidence + '" selected>Recorded (' + Math.round(inferredConfidence * 100) + '%)</option>'
                : '') +
              [[0.25,"Unsure"],[0.5,"Somewhat sure"],[0.75,"Confident"],[1,"Very confident"]].map(([value,label]) =>
                '<option value="' + value + '"' + (inferredConfidence === value ? " selected" : "") + ">" + label + "</option>"
              ).join("") + "</select></label>" +
              '<label class="scheduler-field">Follow-up<input id="schedulerNeedsRepair" type="checkbox" ' +
              (current.activity === "exam-question" && selectedOutcome === "partial" ? "" : "") +
              '><span>Worth revisiting</span></label></div>' +
              '<div class="scheduler-actions"><button type="button" class="scheduler-btn primary" data-action="record-first-pass">Save first-pass result</button></div>'
            : '<p class="scheduler-note">Open the activity and complete its normal retrieval/attempt workflow. Once its result is saved with this session ID, you can record the outcome here.</p>')) +
          "</section>"
        : '<section class="scheduler-current-item"><h3>Repair sweep</h3>' +
          (canRecordRepair
            ? '<p class="scheduler-note">A new attempt has been saved. Decide whether this item is resolved for now or still needs future work.</p>' +
              '<label class="scheduler-field">Repair result<select id="schedulerRepairResult"><option value="yes">Resolved for now</option><option value="no">Still needs work</option></select></label>' +
              '<div class="scheduler-actions"><button type="button" class="scheduler-btn primary" data-action="record-repair">Record repair result</button></div>'
            : '<p class="scheduler-note">Revisit this item in its source tool and save another attempt before recording the repair result.</p>') +
          "</section>");
  }

  // ---------------------------------------------------------------------------
  // Carried-forward work: keep unfinished items until later evidence resolves them.
  // ---------------------------------------------------------------------------
  function scopeContainsQuestion(question, scope) {
    if (!question || question.status === "archived") return false;
    const context = question.context || {};
    if (context.subjectId !== scope.subjectId) return false;
    if (scope.topicIds?.length) {
      const questionTopics = new Set([
        ...(context.topicIds || []),
        ...(Array.isArray(question.parts) ? question.parts.flatMap((part) => part.topicIds || []) : [])
      ].map(String));
      if (![...questionTopics].some((id) => scope.topicIds.includes(id))) return false;
    }
    if (scope.specificationRefs?.length &&
        !(context.specificationRefs || []).some((ref) => scope.specificationRefs.includes(ref))) return false;
    if (scope.paperId && String(context.paperId || "") !== String(scope.paperId)) return false;
    return true;
  }

  function hasSuccessfulEvidenceAfter(obligation, activity, targetId, currentQuestionVersion = null) {
    const createdAt = Math.max(0, Number(obligation.createdAt) || 0);
    const actionIds = [...new Set((Array.isArray(obligation.actionIds) ? obligation.actionIds : [])
      .map((id) => String(id || "").trim()).filter(Boolean))];
    if (activity === "exam-question") {
      return state.questionAttempts.some((attempt) => {
        if (String(attempt.target?.id || "") !== String(targetId) ||
            Number(attempt.occurredAt || 0) <= createdAt) return false;
        // A perfect result on older wording cannot resolve an obligation for
        // the current version of the question.
        if (currentQuestionVersion != null &&
            Math.max(1, Math.floor(Number(attempt.questionVersion) || 1)) !== currentQuestionVersion) return false;
        if (actionIds.length) {
          const marked = String(attempt?.outcome?.markingStatus || "unmarked") !== "unmarked" &&
            Number.isFinite(Number(attempt?.outcome?.awardedMarks)) &&
            Number.isFinite(Number(attempt?.outcome?.availableMarks)) && Number(attempt.outcome.availableMarks) > 0;
          return marked && actionIds.every((actionId) => (attempt.completedActionIds || []).includes(actionId));
        }
        const outcome = attempt.outcome || {};
        const awarded = Number(outcome.awardedMarks);
        const available = Number(outcome.availableMarks);
        const explicitRatio = Number(outcome.scoreRatio);
        const ratio = Number.isFinite(explicitRatio)
          ? explicitRatio
          : Number.isFinite(awarded) && Number.isFinite(available) && available > 0
            ? awarded / available
            : null;
        const confidence = Number(outcome.confidence ?? attempt.confidence);
        return ratio !== null && ratio >= 1 && ratio <= 1 &&
          Number.isFinite(confidence) && confidence >= 0.7;
      });
    }
    return state.memoryEvidence.some((attempt) => {
      if (String(attempt.target?.id || "") !== String(targetId) ||
          Number(attempt.occurredAt || 0) <= createdAt ||
          !["easy", "kinda", "didnt_know"].includes(String(attempt.outcome?.grade || "")) ||
          String(attempt.action?.type || "retrieval") !== "retrieval") return false;
      return actionIds.length
        ? actionIds.every((actionId) => (attempt.completedActionIds || []).includes(actionId))
        : attempt.outcome?.grade === "easy";
    });
  }

  function collectUnresolvedFutureObligations(subject, activityMode, examScope) {
    const includeMemory = activityMode !== "exam-only";
    const includeExam = activityMode !== "memory-only";
    const obligationsById = new Map();
    const satisfiedObligationKeys = new Set();
    let satisfiedCount = 0;
    let outOfScopeCount = 0;
    const countSatisfiedObligation = (obligation, itemId) => {
      const key = "item:" + itemId;
      if (satisfiedObligationKeys.has(key)) return;
      satisfiedObligationKeys.add(key);
      satisfiedCount += 1;
    };

    for (const session of state.sessions) {
      for (const obligation of session.futureObligations || []) {
        const itemId = String(obligation.itemId || "");
        if (!itemId) continue;
        const separator = itemId.indexOf(":");
        if (separator < 1) continue;
        const prefix = itemId.slice(0, separator);
        const targetId = itemId.slice(separator + 1);
        const activity = prefix === "exam-question" ? "exam-question" :
          prefix === "memory" ? (obligation.activity || "memory") : null;
        if (!activity) continue;

        const obligationQuestion = activity === "exam-question"
          ? state.questions.find((record) => record.id === targetId)
          : null;
        const currentQuestionVersion = obligationQuestion
          ? Math.max(1, Math.floor(Number(obligationQuestion.contentVersion) || 1))
          : null;
        if (hasSuccessfulEvidenceAfter(
          obligation,
          activity,
          targetId,
          currentQuestionVersion
        )) {
          countSatisfiedObligation(obligation, itemId);
          continue;
        }

        const sourceSubjectId = session.context?.subjectId || "";
        if (sourceSubjectId && sourceSubjectId !== subject.id) {
          outOfScopeCount += 1;
          continue;
        }

        if (activity === "exam-question") {
          if (!includeExam) continue;
          const question = obligationQuestion;
          if (!scopeContainsQuestion(question, examScope)) {
            outOfScopeCount += 1;
            continue;
          }
        } else {
          if (!includeMemory) continue;
          const card = state.cards.find((record) => record.id === targetId);
          const node = state.nodes.find((record) => record.id === targetId && record.type === "analysis");
          const memoryRecord = card || node;
          if (!memoryRecord) {
            outOfScopeCount += 1;
            continue;
          }
          if (card && String(card.deck || "") !== subject.key) {
            outOfScopeCount += 1;
            continue;
          }
          if (node && node.subjectId !== subject.id && String(node.subject || "") !== subject.key) {
            outOfScopeCount += 1;
            continue;
          }
        }

        const existing = obligationsById.get(itemId);
        const source = {
          itemId,
          activity,
          targetId,
          actionIds: Array.isArray(obligation.actionIds) ? [...new Set(obligation.actionIds.map(String))] : [],
          objectiveIds: Array.isArray(obligation.objectiveIds) ? [...new Set(obligation.objectiveIds.map(String))] : [],
          reason: String(obligation.reason || "Unresolved work from an earlier session."),
          createdAt: Number(obligation.createdAt) || 0,
          sourceSessionId: session.id,
        };
        if (!existing) {
          obligationsById.set(itemId, {
            ...source,
            sourceSessionIds: [session.id]
          });
        } else {
          existing.sourceSessionIds = [...new Set([...existing.sourceSessionIds, session.id])];
          existing.actionIds = [...new Set([...(existing.actionIds || []), ...source.actionIds])];
          existing.objectiveIds = [...new Set([...(existing.objectiveIds || []), ...source.objectiveIds])];
          if (source.createdAt > existing.createdAt) {
            existing.createdAt = source.createdAt;
            existing.reason = source.reason;
          }
        }
      }
    }

    const memoryDurationEstimates = includeMemory
      ? estimateMemoryActivityDurations(state.memoryEvidence)
      : {};
    const memoryCandidates = [];
    const examQuestionIds = [];
    const unresolved = [...obligationsById.values()];

    for (const obligation of unresolved) {
      if (obligation.activity === "exam-question") {
        examQuestionIds.push(obligation.targetId);
        continue;
      }
      const card = state.cards.find((record) => record.id === obligation.targetId);
      const node = state.nodes.find((record) => record.id === obligation.targetId && record.type === "analysis");
      const record = card || node;
      const estimatedDurationMs = card
        ? estimateCardsMs({ cards: 1, records: state.etaHistory || [] })
        : memoryDurationEstimates[obligation.targetId] ?? null;
      const durationSource = card
        ? (hasObservedCardPace(state.etaHistory || [])
          ? "observed-session-pace"
          : "default-card-prior")
        : estimatedDurationMs == null ? "unavailable" : "repeated-exact-item-history";
      memoryCandidates.push({
        id: obligation.targetId,
        kind: card ? "flashcard" : "analysis",
        activity: "memory",
        actionIds: [...(obligation.actionIds || [])],
        objectiveIds: [...new Set([...(obligation.objectiveIds || []), ...(record?.objectiveIds || [])])],
        priorityScore: 0,
        estimatedDurationMs,
        futureObligation: true,
        futureObligationSources: [
          ...obligation.sourceSessionIds,
        ],
        reasons: [{
          code: "future-obligation",
          label: "Unresolved work carried forward from an earlier learning session",
          contribution: 0,
          rawContribution: 0
        }],
        decisionInputs: {
          model: "future-obligation-requeue",
          policyVersion: 1,
          targetId: obligation.targetId,
          sourceSessionIds: [...obligation.sourceSessionIds],
          originalReason: obligation.reason,
          originalCreatedAt: obligation.createdAt,
          planningScope: {
            subjectId: subject.id,
            subjectKey: subject.key
          },
          durationEstimate: {
            estimatedMs: estimatedDurationMs,
            source: durationSource
          }
        },
        selectionReason: "Future obligation: " + obligation.reason
      });
    }

    return {
      memoryCandidates,
      examQuestionIds,
      unresolved,
      satisfiedCount,
      outOfScopeCount
    };
  }

  function collectHistoricalDailySamples({ windowDays = 30, timeZone = state.schedulerAvailability?.timeZone || defaultSchedulerAvailability().timeZone } = {}) {
    const now = Date.now();
    const cutoff = now - Math.max(1, Number(windowDays) || 30) * 86400000;
    const byDate = new Map();

    const add = (occurredAt, answeringMs, reviewMs, sessionId, activity) => {
      const timestamp = Number(occurredAt);
      // Include real work completed in either Scheduler sessions or the
      // existing standalone Memory/Exam workflows. A missing session ID cannot
      // establish that the duration belongs to a genuine learning activity.
      if (!sessionId) return;
      if (!Number.isFinite(timestamp) || timestamp < cutoff || timestamp > now + 60000) return;
      const validDuration = (value) => {
        const duration = Number(value);
        return Number.isFinite(duration) && duration >= 500 && duration <= 4 * 60 * 60 * 1000
          ? duration
          : 0;
      };
      const answer = validDuration(answeringMs);
      const review = validDuration(reviewMs);
      if (answer + review <= 0) return;

      // Capacity samples must use the same calendar boundaries as the
      // Scheduler, even when its chosen time zone differs from the browser.
      const key = schedulerLocalDateKeyAt(timestamp, timeZone);
      const sample = byDate.get(key) || {
        date: key,
        productiveStudyMs: 0,
        elapsedLearningActivityMs: 0,
        answeringMs: 0,
        reviewMs: 0,
        memoryAnsweringMs: 0,
        memoryReviewMs: 0,
        examAnsweringMs: 0,
        examReviewMs: 0,
        evidenceCount: 0
      };
      // Capacity is anchored to observed answer-phase duration only.
      // Marking/review dwell remains valuable activity evidence, but is not
      // treated as equivalent to focused answering capacity.
      sample.productiveStudyMs += answer;
      sample.elapsedLearningActivityMs += answer + review;
      sample.answeringMs += answer;
      sample.reviewMs += review;
      if (activity === "memory") {
        sample.memoryAnsweringMs += answer;
        sample.memoryReviewMs += review;
      } else {
        sample.examAnsweringMs += answer;
        sample.examReviewMs += review;
      }
      sample.evidenceCount += 1;
      byDate.set(key, sample);
    };

    for (const evidence of state.memoryEvidence) {
      const responseMs = Number(
        evidence.outcome?.responseTimeMs ??
        evidence.outcome?.observedResponseTimeMs ??
        evidence.outcome?.responseTimeMsUsedForSrs
      );
      const reviewMs = Number(evidence.outcome?.answerReviewDwellMs ?? 0);
      add(evidence.occurredAt, responseMs, reviewMs, evidence.sessionId, "memory");
    }

    for (const attempt of state.questionAttempts) {
      add(
        attempt.occurredAt,
        attempt.timing?.answeringTimeMs,
        attempt.timing?.markingDwellMs,
        attempt.sessionId,
        "exam"
      );
    }

    return [...byDate.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([, sample]) => sample);
  }

  // ---------------------------------------------------------------------------
  // Plan construction: coordinate inputs, workload, Topic work, time placement,
  // future dates, revision history and saved Learning Sessions.
  // Detailed stages are documented in docs/scheduler-algorithm-map.md.
  // ---------------------------------------------------------------------------
  async function buildPlan({ replanTriggers = [] } = {}) {
    const subject = subjectFor(el.subject?.value || state.selectedSubjectId);
    if (!subject) throw new Error("Choose a subject before preparing sessions.");
    state.selectedSubjectId = subject.id;
    const activityMode = el.activities?.value || "mixed";
    const includeMemory = activityMode !== "exam-only";
    const includeExam = activityMode !== "memory-only";
    const examMode = el.examMode?.value || "mixed";
    const revisionSeriesKey = ["scheduler", subject.id, activityMode, examMode].join(":");
    const examScope = {
      subjectId: subject.id,
      topicIds: selectedFilterValues(el.topicIds),
      specificationRefs: [...new Set([...selectedFilterValues(el.specificationRefs), ...list(el.specificationRefsCustom?.value)])],
      paperId: String(el.paperIdCustom?.value || el.paperId?.value || "").trim()
    };
    const availableMinutes = Number(el.available?.value);
    const sessionMinutes = Number(el.target?.value);
    const includeOptionalStretch = Boolean(el.includeStretch?.checked);
    if (!Number.isFinite(availableMinutes) || availableMinutes <= 0) {
      throw new Error("Enter a positive amount of available study time.");
    }
    if (!Number.isFinite(sessionMinutes) || sessionMinutes <= 0) {
      throw new Error("Enter a positive soft session target.");
    }
    const breakAfterRaw = String(el.breakAfter?.value || "").trim();
    const breakLengthRaw = String(el.breakLength?.value || "").trim();
    if (Boolean(breakAfterRaw) !== Boolean(breakLengthRaw)) {
      throw new Error("Enter both recovery-break settings, or leave both blank.");
    }
    const breakAfter = breakAfterRaw ? Number(breakAfterRaw) : null;
    const breakLength = breakLengthRaw ? Number(breakLengthRaw) : null;
    if (breakAfter !== null && (!Number.isFinite(breakAfter) || breakAfter <= 0 ||
        !Number.isFinite(breakLength) || breakLength <= 0)) {
      throw new Error("Recovery-break settings must be positive numbers.");
    }

    // Stage 1 — load the due learning work and the learner's duration history.
    const [cards, analyses, profile, etaHistory] = await Promise.all([
      includeMemory ? getDueCardsForDeck(subject.key, { limit: 999 }) : Promise.resolve([]),
      includeMemory ? getDueAnalysisNodesForSubject(subject.key, { limit: 999 }) : Promise.resolve([]),
      Promise.resolve(state.learnerProfile),
      typeof getMemoryEtaHistory === "function" ? getMemoryEtaHistory() : Promise.resolve([])
    ]);

    state.etaHistory = Array.isArray(etaHistory) ? etaHistory : [];
    // Stage 2 — establish today's local date, the planning horizon and saved reservations.
    const now = Date.now();
    const availabilityConfig = state.schedulerAvailability || defaultSchedulerAvailability();
    const todayKey = schedulerLocalDateKeyAt(now, availabilityConfig.timeZone);
    const availabilitySnapshot = buildSchedulerAvailabilitySnapshot({
      availability: availabilityConfig,
      startDateKey: todayKey,
      horizonDays: COMMITMENT_LOOKAHEAD_DAYS
    });
    const horizonEndDateKey = availabilitySnapshot.days.reduce(
      (latest, day) => day.dateKey > latest ? day.dateKey : latest,
      todayKey
    );
    // Refresh persisted sessions immediately before planning. Another Scheduler
    // tab may have started, paused, completed or stopped work since this view loaded.
    state.sessions = typeof getAllLearningSessions === "function"
      ? await getAllLearningSessions()
      : (state.sessions || []);
    state.planRevisions = typeof getAllSchedulerPlanRevisions === "function"
      ? await getAllSchedulerPlanRevisions()
      : (state.planRevisions || []);
    const revisionReservations = collectSchedulerRevisionReservations({
      sessions: state.sessions,
      seriesKey: revisionSeriesKey,
      todayDateKey: todayKey,
      horizonEndDateKey,
      now
    });
    const reservedItemIds = new Set(revisionReservations.reservedItemIds);
    const isReservedItem = (prefix, value) => {
      const raw = String(value || "").trim();
      return raw ? reservedItemIds.has(raw.startsWith(prefix) ? raw : prefix + raw) : false;
    };
    const reportedAvailableMs = availableMinutes * 60000;
    const effectiveAvailableMs = availabilitySnapshot.availabilityDeclared
      ? Math.min(reportedAvailableMs, availabilitySnapshot.today.hardAvailableMs)
      : reportedAvailableMs;
    if (availabilitySnapshot.today.availabilityResolutionBlocked) {
      throw new Error(
        "A confirmed fixed event has an ambiguous or nonexistent local time in " +
        availabilitySnapshot.timeZone + ". Resolve its time before preparing today's plan."
      );
    }
    if (availabilitySnapshot.availabilityDeclared && effectiveAvailableMs <= 0) {
      throw new Error(
        "No declared study availability remains today after confirmed fixed events. " +
        "The Scheduler will not place work outside your permitted windows."
      );
    }
    const effectiveSessionTargetMs = Math.min(sessionMinutes * 60000, effectiveAvailableMs);
    // Stage 3 — gather current Tasks, Commitments and source summaries for this subject.
    const sourceSnapshot = buildSchedulerSourceSnapshot({
      tasks: state.tasks,
      commitments: state.commitments,
      timerHistory: state.timerHistory,
      knowledgeRecords: [...state.nodes, ...state.quotes, ...state.cues, ...state.cards],
      todayKey,
      endDateKey: addDays(todayKey, COMMITMENT_LOOKAHEAD_DAYS - 1),
      subjectId: subject.id,
      subjectKey: subject.key
    });
    const sourceAdapterSummary = summarizeSchedulerSourceSnapshot(sourceSnapshot);
    const futureWork = collectUnresolvedFutureObligations(subject, activityMode, examScope);
    const eligibleCards = (cards || []).filter((record) => !isReservedItem("memory:", record.id));
    const eligibleAnalyses = (analyses || []).filter((record) => !isReservedItem("memory:", record.id));
    const eligibleQuestions = includeExam
      ? state.questions.filter((question) => !isReservedItem("exam-question:", question.id))
      : [];
    const eligibleFutureMemoryCandidates = (futureWork.memoryCandidates || []).filter((item) =>
      !isReservedItem("memory:", item?.itemId || item?.id || item?.targetId)
    );
    const eligibleFutureExamQuestionIds = (futureWork.examQuestionIds || []).filter((id) =>
      !isReservedItem("exam-question:", id)
    );
    const durationEstimates = includeExam ? questionDurationEstimates(subject.id) : {};
    const memoryDurationEstimates = includeMemory
      ? estimateMemoryActivityDurations(state.memoryEvidence)
      : {};
    const historicalDailySamples = collectHistoricalDailySamples({ timeZone: availabilitySnapshot.timeZone });
    // Stage 4 — rank Memory and Exam work and calculate today's workload target.
    const plan = buildMixedLearningSessionPlan({
      memoryCandidates: includeMemory ? null : [],
      memoryCards: eligibleCards,
      memoryAnalyses: eligibleAnalyses,
      memoryUserProfile: normalizeUserLearningProfile(profile?.profile || {}),
      memoryEtaHistory: Array.isArray(etaHistory) ? etaHistory : [],
      memoryDurationEstimateByItemId: memoryDurationEstimates,
      memoryEvidence: includeMemory ? state.memoryEvidence : [],
      memoryRetentionCalibrationStates: state.retentionCalibrationStates,
      memoryIncludeRetentionForecast: includeMemory,
      todoTasks: sourceSnapshot.todo.tasks || [],
      commitmentOccurrences: sourceSnapshot.commitments.occurrences || [],
      todayKey,
      additionalMemoryCandidates: eligibleFutureMemoryCandidates,
      allMemoryCards: includeMemory
        ? state.cards.filter((record) => String(record.deck || "") === subject.key &&
            !isReservedItem("memory:", record.id))
        : [],
      allMemoryAnalyses: includeMemory
        ? state.nodes.filter((record) => record.type === "analysis" &&
            (record.subjectId === subject.id || String(record.subject || "") === subject.key) &&
            !isReservedItem("memory:", record.id))
        : [],
      assessmentRecords: state.assessments,
      questions: eligibleQuestions,
      attempts: includeExam ? state.questionAttempts : [],
      examScope: includeExam ? examScope : {},
      examMode,
      futureObligationQuestionIds: eligibleFutureExamQuestionIds,
      durationEstimateByQuestionId: durationEstimates,
      selfReportedAvailableMs: effectiveAvailableMs,
      historicalDailySamples,
      dailyWorkloadReadiness: ["low", "normal", "good"].includes(String(el.readiness?.value || ""))
        ? String(el.readiness.value)
        : "unknown",
      includeOptionalStretch,
      sessionTargetMs: effectiveSessionTargetMs,
      maxContinuousStudyMs: breakAfter == null ? null : breakAfter * 60000,
      recoveryBreakMs: breakLength == null ? null : breakLength * 60000,
      now,
      timeZone: availabilitySnapshot.timeZone
    });
    // Stage 5 — add Topic revision only after the main learning workload is known.
    function buildTopicRevisionStage({
      topics,
      revisionEvents,
      selectedSubject,
      activityMode: selectedActivityMode,
      now: planningNow,
      todayDateKey,
      availableMs,
      selectedWorkloadTargetMs,
      dailyStudyBudgetMs,
      primaryWorkloadMs,
      reservedIds,
      sessionTargetMs,
      existingSessions,
      assessments,
      memoryEvidence,
      examEvidence,
      todoTasks
    }) {
      const recommendations = selectedActivityMode === "mixed"
        ? recommendTopicRevisions(topics, revisionEvents, {
            now: planningNow,
            limit: topics.length,
            subjectIds: [selectedSubject.id],
            assessments,
            memoryEvidence,
            examEvidence,
            todoTasks,
            todayDateKey
          })
        : [];
      const targetValue = selectedWorkloadTargetMs != null && selectedWorkloadTargetMs !== ""
        ? Number(selectedWorkloadTargetMs)
        : dailyStudyBudgetMs != null && dailyStudyBudgetMs !== ""
          ? Number(dailyStudyBudgetMs)
          : Number(availableMs);
      const targetMs = Number.isFinite(targetValue)
        ? Math.max(0, Math.min(Number(availableMs), targetValue))
        : Math.max(0, Number(availableMs) || 0);
      const budgetMs = Math.max(0, targetMs - Math.max(0, Number(primaryWorkloadMs) || 0));
      const sessionPlan = buildTopicStudySessions({
        recommendations: recommendations.map((item) => ({
          ...item,
          topic: topics.find((topic) => topic.id === item.topicId)
        })),
        existingItemIds: [...new Set([
          ...reservedIds,
          ...topicRevisionIdsCoveredBySessions(existingSessions)
        ])],
        availableMs: budgetMs,
        sessionTargetMs,
        startSessionIndex: Math.max(0, ...existingSessions.map((session) => Number(session.index) || 0)) + 1
      });
      return { recommendations, budgetMs, sessionPlan };
    }

    const topicRevisionStage = buildTopicRevisionStage({
      topics: state.topics,
      revisionEvents: state.topicRevisionEvents,
      selectedSubject: subject,
      activityMode,
      now,
      todayDateKey: todayKey,
      availableMs: effectiveAvailableMs,
      selectedWorkloadTargetMs: plan.selectedWorkloadTargetMs,
      dailyStudyBudgetMs: plan.dailyStudyBudgetMs,
      primaryWorkloadMs: plan.estimatedStudyMs,
      reservedIds: reservedItemIds,
      sessionTargetMs: effectiveSessionTargetMs,
      existingSessions: plan.sessions,
      assessments: state.assessments,
      memoryEvidence: state.memoryEvidence,
      examEvidence: state.questionAttempts,
      todoTasks: state.tasks
    });
    const {
      recommendations: topicRecommendations,
      budgetMs: topicBudgetMs,
      sessionPlan: topicSessionPlan
    } = topicRevisionStage;
    plan.topicSessionsExcluded = activityMode !== "mixed";
    plan.sessions = [...plan.sessions, ...topicSessionPlan.sessions];
    plan.estimatedStudyMs = Math.max(0, Number(plan.estimatedStudyMs) || 0) + topicSessionPlan.allocatedMs;
    plan.candidateCounts = {
      ...plan.candidateCounts,
      topicCandidates: topicRecommendations.length,
      topicSessions: topicSessionPlan.sessions.length,
      scheduledItems: Number(plan.candidateCounts.scheduledItems || 0) + topicSessionPlan.sessions.length
    };
    plan.topicSessionPlanning = topicSessionPlan;
    plan.sourceAdapterSummary = sourceAdapterSummary;
    plan.availabilitySnapshot = availabilitySnapshot;
    plan.reportedAvailableMs = reportedAvailableMs;
    plan.availabilityUsedMs = effectiveAvailableMs;
    // Stage 6 — place today's sessions inside confirmed free time.
    const todayPlacement = placeSchedulerSessionsInAvailability({
      sessions: plan.sessions,
      recoveryBreaks: plan.breaks,
      availabilityDay: availabilitySnapshot.today,
      timeZone: availabilitySnapshot.timeZone,
      notBeforeAt: now
    });
    const todayPlacedIndexes = new Set(todayPlacement.placements.map((item) => item.sessionIndex));
    const todayPlacedSessions = plan.sessions.filter((session) => todayPlacedIndexes.has(session.index));
    // Without declared clock windows, retain the legacy study-minute plan as
    // usable but explicitly unslotted work. Never invent start times.
    const todayClockAvailabilityUnknown = todayPlacement.status === "availability-unknown";
    const todaySessionsToSave = todayClockAvailabilityUnknown
      ? plan.sessions.filter((session) => !session.items.some((item) => item.activity === "topic"))
      : todayPlacedSessions;
    const todayDeferralByIndex = new Map(
      todayPlacement.deferred.map((item) => [item.sessionIndex, item])
    );
    // Memory/Exam runners support unslotted work. Topic revisions are
    // different: keep them unsaved until a permitted clock-time placement
    // exists, or a ready reservation could have no valid scheduled slot.
    const todayAssignedItemIds = todaySessionsToSave.flatMap((session) =>
      session.items.map((item) => String(item.id))
    );

    // Stage 7 — prepare later dates from their own due work and availability.
    const subjectMemoryCards = includeMemory
      ? state.cards.filter((record) => String(record.deck || "") === subject.key &&
          !isReservedItem("memory:", record.id))
      : [];
    const subjectMemoryAnalyses = includeMemory
      ? state.nodes.filter((record) => record.type === "analysis" &&
          (record.subjectId === subject.id || String(record.subject || "") === subject.key) &&
          !isReservedItem("memory:", record.id))
      : [];

    // Build one later day's work from that date's own availability and evidence.
    // This is separate from today's plan so the two time budgets cannot leak.
    function buildFutureDayPlan({ day, excludedItemIds }) {
      const excluded = new Set(excludedItemIds);
      const dayMemoryCards = subjectMemoryCards.filter((record) =>
        !excluded.has("memory:" + String(record.id))
      );
      const dayMemoryAnalyses = subjectMemoryAnalyses.filter((record) =>
        !excluded.has("memory:" + String(record.id))
      );
      const dayQuestions = includeExam
        ? eligibleQuestions.filter((question) => !excluded.has("exam-question:" + String(question.id)))
        : [];
      const dayMemoryObligations = eligibleFutureMemoryCandidates.filter((item) => {
        const rawId = String(item?.itemId || item?.id || item?.targetId || "");
        const itemId = rawId.startsWith("memory:") ? rawId : "memory:" + rawId;
        return rawId && !excluded.has(itemId);
      });
      const dayExamObligations = eligibleFutureExamQuestionIds.filter((id) => {
        const rawId = String(id || "");
        const itemId = rawId.startsWith("exam-question:")
          ? rawId
          : "exam-question:" + rawId;
        return rawId && !excluded.has(itemId);
      });
      const dayEndMatches = resolveSchedulerLocalDateTime(
        day.dateKey,
        "23:59",
        availabilitySnapshot.timeZone
      );
      if (!dayEndMatches.length) {
        return {
          sessions: [],
          breaks: [],
          deferred: [],
          unestimated: [],
          candidateCounts: {},
          dailyStudyBudgetMs: 0,
          selectedWorkloadTargetMs: 0,
          workloadEnvelope: null
        };
      }
      const dayNow = dayEndMatches[dayEndMatches.length - 1] + 59_999;
      const daySourceSnapshot = buildSchedulerSourceSnapshot({
        tasks: state.tasks,
        commitments: state.commitments,
        timerHistory: state.timerHistory,
        knowledgeRecords: [...state.nodes, ...state.quotes, ...state.cues, ...state.cards],
        todayKey: day.dateKey,
        endDateKey: day.dateKey,
        subjectId: subject.id,
        subjectKey: subject.key
      });
      const daySourceAdapterSummary = summarizeSchedulerSourceSnapshot(daySourceSnapshot);
      const dayFutureWork = {
        ...futureWork,
        memoryCandidates: dayMemoryObligations,
        examQuestionIds: dayExamObligations
      };
      const dayAvailableMs = Math.max(0, Number(day.hardAvailableMs) || 0);
      const dayPlan = buildMixedLearningSessionPlan({
        memoryCandidates: includeMemory ? null : [],
        memoryCards: dayMemoryCards,
        memoryAnalyses: dayMemoryAnalyses,
        memoryUserProfile: normalizeUserLearningProfile(profile?.profile || {}),
        memoryEtaHistory: Array.isArray(etaHistory) ? etaHistory : [],
        memoryDurationEstimateByItemId: memoryDurationEstimates,
        memoryEvidence: includeMemory ? state.memoryEvidence : [],
        memoryRetentionCalibrationStates: state.retentionCalibrationStates,
        memoryIncludeRetentionForecast: includeMemory,
        todoTasks: daySourceSnapshot.todo.tasks || [],
        commitmentOccurrences: daySourceSnapshot.commitments.occurrences || [],
        todayKey: day.dateKey,
        additionalMemoryCandidates: dayMemoryObligations,
        allMemoryCards: dayMemoryCards,
        allMemoryAnalyses: dayMemoryAnalyses,
        assessmentRecords: state.assessments,
        questions: dayQuestions,
        attempts: includeExam ? state.questionAttempts : [],
        examScope: includeExam ? examScope : {},
        examMode,
        futureObligationQuestionIds: dayExamObligations,
        durationEstimateByQuestionId: durationEstimates,
        selfReportedAvailableMs: dayAvailableMs,
        historicalDailySamples,
        includeOptionalStretch: false,
        sessionTargetMs: Math.min(sessionMinutes * 60000, dayAvailableMs),
        maxContinuousStudyMs: breakAfter == null ? null : breakAfter * 60000,
        recoveryBreakMs: breakLength == null ? null : breakLength * 60000,
        now: dayNow,
        timeZone: availabilitySnapshot.timeZone
      });
      // Use the same Topic allocation stage as today, but give it this
      // future date's own availability and workload target.
      const dayTopicRevisionStage = buildTopicRevisionStage({
        topics: state.topics,
        revisionEvents: state.topicRevisionEvents,
        selectedSubject: subject,
        activityMode,
        now: dayNow,
        todayDateKey: day.dateKey,
        availableMs: dayAvailableMs,
        selectedWorkloadTargetMs: dayPlan.selectedWorkloadTargetMs,
        dailyStudyBudgetMs: dayPlan.dailyStudyBudgetMs,
        primaryWorkloadMs: dayPlan.estimatedStudyMs,
        reservedIds: excluded,
        sessionTargetMs: Math.min(sessionMinutes * 60000, dayAvailableMs),
        existingSessions: dayPlan.sessions,
        assessments: state.assessments,
        memoryEvidence: state.memoryEvidence,
        examEvidence: state.questionAttempts
      });
      const dayTopicRecommendations = dayTopicRevisionStage.recommendations;
      const dayTopicSessionPlan = dayTopicRevisionStage.sessionPlan;
      dayPlan.sessions = [...dayPlan.sessions, ...dayTopicSessionPlan.sessions];
      dayPlan.estimatedStudyMs = Math.max(0, Number(dayPlan.estimatedStudyMs) || 0) + dayTopicSessionPlan.allocatedMs;
      dayPlan.candidateCounts = {
        ...dayPlan.candidateCounts,
        topicCandidates: dayTopicRecommendations.length,
        topicSessions: dayTopicSessionPlan.sessions.length,
        scheduledItems: Number(dayPlan.candidateCounts.scheduledItems || 0) + dayTopicSessionPlan.sessions.length
      };
      dayPlan.topicSessionPlanning = dayTopicSessionPlan;
      dayPlan.sourceSnapshot = daySourceSnapshot;
      dayPlan.sourceAdapterSummary = daySourceAdapterSummary;
      dayPlan.futureWork = dayFutureWork;
      dayPlan.reportedAvailableMs = dayAvailableMs;
      dayPlan.availabilityUsedMs = dayAvailableMs;
      dayPlan.sessionTargetMs = Math.min(sessionMinutes * 60000, dayAvailableMs);
      dayPlan.availabilitySnapshot = { ...availabilitySnapshot, today: day };
      dayPlan.plannedDateKey = day.dateKey;
      dayPlan.horizonPlanningPolicyVersion = 1;
      return dayPlan;
    }

    const horizonPlan = buildSchedulerHorizonDayPlans({
      days: availabilitySnapshot.days,
      todayDateKey: todayKey,
      initiallyAssignedItemIds: [...todayAssignedItemIds, ...revisionReservations.reservedItemIds],
      startSessionIndex: Math.max(0, ...plan.sessions.map((session) => Number(session.index) || 0)) + 1,
      buildDayPlan: buildFutureDayPlan,
      placeDaySessions: ({ day, dayPlan, sessions }) => placeSchedulerSessionsInAvailability({
        sessions,
        recoveryBreaks: dayPlan.breaks || [],
        availabilityDay: day,
        timeZone: availabilitySnapshot.timeZone
      })
    });

    // Stage 8 — combine placed sessions, deferrals and unestimated work.
    const todayPlacementByIndex = new Map(
      todayPlacement.placements.map((slot) => [slot.sessionIndex, slot])
    );
    const sessionSaveEntries = todaySessionsToSave.map((planSession) => ({
      planSession,
      dayPlan: { ...plan, sessionPlacement: todayPlacement },
      placement: todayPlacementByIndex.get(planSession.index) || null,
      deferral: todayDeferralByIndex.get(planSession.index) || null,
      dateKey: todayKey,
      availabilityDay: availabilitySnapshot.today,
      sourceSnapshot,
      sourceAdapterSummary,
      availableMs: effectiveAvailableMs
    }));
    for (const entry of horizonPlan.entries) {
      sessionSaveEntries.push({
        planSession: entry.session,
        dayPlan: entry.dayPlan,
        placement: entry.placement,
        deferral: null,
        dateKey: entry.day.dateKey,
        sourceSessionIndex: entry.sourceSessionIndex,
        availabilityDay: entry.day,
        sourceSnapshot: entry.dayPlan.sourceSnapshot,
        sourceAdapterSummary: entry.dayPlan.sourceAdapterSummary,
        availableMs: entry.day.hardAvailableMs
      });
    }

    // Stage 9 — remove anything already assigned from the visible deferred lists.
    const finalAssignedItemIds = new Set([...horizonPlan.assignedItemIds, ...todayAssignedItemIds]);
    const sessionDeferralRows = [
      ...todayPlacement.deferred.map((item) => {
        const source = plan.sessions.find((session) => session.index === item.sessionIndex);
        return {
          dateKey: todayKey,
          sessionIndex: item.sessionIndex,
          itemIds: source ? source.items.map((candidate) => String(candidate.id)) : [],
          reason: item.reason
        };
      }),
      ...horizonPlan.deferred
    ].map((item) => ({
      ...item,
      sessionIndex: item.sessionIndex ?? item.sourceSessionIndex ?? null,
      dateKey: item.dateKey || todayKey,
      itemIds: (item.itemIds || []).filter((id) => !finalAssignedItemIds.has(String(id)))
    })).filter((item) => item.itemIds.length);

    const deferredByItem = new Map();
    for (const item of [...plan.deferred, ...horizonPlan.dayPlans.flatMap(({ day, dayPlan }) =>
      (dayPlan.deferred || []).map((candidate) => ({
        ...candidate,
        dateKey: day.dateKey
      }))
    )]) {
      const id = String(item.id || item.sourceId || "");
      if (!id || finalAssignedItemIds.has(id)) continue;
      if (!deferredByItem.has(id)) deferredByItem.set(id, { ...item });
    }
    const unestimatedByItem = new Map();
    for (const item of [ ...plan.unestimated, ...horizonPlan.dayPlans.flatMap(({ dayPlan }) => dayPlan.unestimated || []) ]) {
      const id = String(item.id || item.sourceId || "");
      if (id && !finalAssignedItemIds.has(id) && !unestimatedByItem.has(id)) {
        unestimatedByItem.set(id, { ...item });
      }
    }

    const todayDaySummary = {
      dateKey: todayKey,
      status: todayPlacement.status === "availability-unknown"
        ? "availability-unknown"
        : todayPlacement.status === "availability-blocked"
          ? "availability-blocked"
          : todayPlacement.deferred.length
            ? todayPlacement.placements.length ? "partially-placed" : "none-placed"
            : "all-placed",
      hardAvailableMs: availabilitySnapshot.today.hardAvailableMs,
      dailyStudyBudgetMs: plan.dailyStudyBudgetMs,
      selectedWorkloadTargetMs: plan.selectedWorkloadTargetMs,
      candidateCounts: { ...plan.candidateCounts },
      workloadEnvelope: {
        policyVersion: plan.workloadEnvelope?.policyVersion,
        essentialDemandMs: plan.workloadEnvelope?.essentialDemandMs,
        essentialFloorMs: plan.workloadEnvelope?.essentialFloorMs,
        unmetEssentialMs: plan.workloadEnvelope?.unmetEssentialMs,
        recommendedTargetMs: plan.workloadEnvelope?.recommendedTargetMs,
        optionalStretchTargetMs: plan.workloadEnvelope?.optionalStretchTargetMs,
        optionalStretchAvailable: plan.workloadEnvelope?.optionalStretchAvailable,
        remainingUsefulDemandMs: plan.workloadEnvelope?.remainingUsefulDemandMs,
        unestimatedCandidateCount: plan.workloadEnvelope?.unestimatedCandidateCount
      },
      plannedSessionCount: plan.sessions.length,
      placedSessionCount: todayPlacement.placements.length,
      placedStudyMs: todayPlacement.placements.reduce((sum, item) => sum + item.durationMs, 0),
      unestimatedCount: plan.unestimated.length
    };
    const allSavedSessions = [
      ...todaySessionsToSave,
      ...horizonPlan.entries.map((entry) => entry.session)
    ];
    const allPlacements = [
      ...todayPlacement.placements,
      ...horizonPlan.entries.map((entry) => entry.placement)
    ];
    const allRecoveryBreaks = [
      ...(Array.isArray(todayPlacement.recoveryBreaks) ? todayPlacement.recoveryBreaks : []),
      ...(Array.isArray(horizonPlan.recoveryBreaks) ? horizonPlan.recoveryBreaks : [])
    ];
    plan.horizonDayPlans = [todayDaySummary, ...horizonPlan.daySummaries];
    plan.horizonPlanningPolicyVersion = horizonPlan.policyVersion;
    plan.horizonEstimatedStudyMs = allSavedSessions.reduce(
      (sum, session) => sum + Math.max(0, Number(session.estimatedStudyMs) || 0), 0
    );
    plan.sessions = allSavedSessions;
    plan.breaks = [
      ...plan.breaks.filter((item) => todayPlacedIndexes.has(item.afterSessionIndex)),
      ...horizonPlan.breaks
    ];
    plan.deferred = [...deferredByItem.values()];
    plan.unestimated = [...unestimatedByItem.values()];
    plan.sessionPlacement = {
      policyVersion: plan.sessionPlacement?.policyVersion ?? todayPlacement.policyVersion,
      status: todayClockAvailabilityUnknown && !allPlacements.length
        ? "availability-unknown"
        : sessionDeferralRows.length
          ? allPlacements.length ? "partially-placed" : "none-placed"
          : allPlacements.length ? "all-placed" : "no-sessions",
      dateKey: todayKey,
      timeZone: availabilitySnapshot.timeZone,
      placements: allPlacements,
      recoveryBreaks: allRecoveryBreaks,
      timeline: buildSchedulerOwnedTimeline({
        days: availabilitySnapshot.days,
        placements: allPlacements,
        recoveryBreaks: allRecoveryBreaks,
        timeZone: availabilitySnapshot.timeZone
      }),
      deferred: sessionDeferralRows,
      daySummaries: plan.horizonDayPlans,
      futureDaysUsed: new Set(allPlacements.filter((item) => item.dateKey !== todayKey)
        .map((item) => item.dateKey)).size
    };
    plan.unscheduledTopics = topicRecommendations
      .filter((item) => !finalAssignedItemIds.has("topic:" + String(item.topicId)))
      .map((item) => ({
        topicId: item.topicId,
        title: item.title,
        reason: item.reason
      }));
    plan.horizonFutureWorkloadRecomputed = true;
    const visibleTodoTaskIds = (sourceSnapshot.todo.tasks || [])
      .map((task) => String(task.sourceId));
    const residualWorkloadMs = Math.max(0,
      Number(plan.dailyStudyBudgetMs || 0) - Number(plan.estimatedStudyMs || 0));
    plan.todoFinishSuggestions = buildSchedulerTodoFinishSuggestions({
      // Keep the whole canonical Task store as the effort evidence pool.
      // sourceTaskIds filters which open tasks may be suggested, not which
      // completed records may train their comparable effort estimates.
      tasks: state.tasks,
      sourceTaskIds: visibleTodoTaskIds,
      residualWorkloadMs,
      unestimatedEssentialTodoCount: plan.candidateCounts?.todoEssentialUnestimated || 0,
      unestimatedEssentialCommitmentCount: plan.commitmentWorkload?.dueTodayCount || 0,
      todayKey,
      now,
      limit: 2
    });

    // Stage 10 — capture the complete decision record before saving the revision.
    const planId = crypto.randomUUID();
    sessionSaveEntries.forEach((entry) => { entry.sessionId = crypto.randomUUID(); });
    plan.subjectId = subject.id;
    plan.subjectKey = subject.key;
    const sourceWatermarks = buildSchedulerSourceWatermarkSnapshot(subject, {
      plannedSessionEntries: sessionSaveEntries,
      capturedAt: now,
      memoryEtaHistory: etaHistory
    });
    const summarizeMemoryRetentionDecisions = (sessions) => (sessions || [])
      .flatMap((session) => session.items || [])
      .filter((item) => item.decisionInputs?.retentionForecast)
      .map((item) => {
        const forecast = item.decisionInputs.retentionForecast;
        return {
          itemId: String(item.sourceId || item.targetId || item.id || ""),
          forecastAvailable: forecast.available === true,
          forecastReason: forecast.reason || null,
          modelVersion: forecast.modelVersion || null,
          retentionRiskPolicyVersion: item.decisionInputs.retentionRiskPolicyVersion ?? null,
          predictedRecallProbability: forecast.predictedRecallProbability ?? null,
          predictedForgettingRisk: forecast.predictedForgettingRisk ?? null,
          intervalMultiplier: forecast.intervalMultiplier ?? 1,
          calibrationObservationCount: forecast.calibrationObservationCount ?? 0,
          retentionRiskContribution: item.decisionInputs.retentionRiskContribution ?? 0,
          basePriorityScore: item.decisionInputs.basePriorityScore ?? null,
          effectivePriorityScore: item.priorityScore ?? null,
          lastConfidentRecallAt: forecast.lastConfidentRecallAt ?? null,
          halfLifeMs: forecast.halfLifeMs ?? null,
          evidenceReferences: [...(forecast.evidenceReferences || [])],
          selectionReason: String(item.selectionReason || ""),
          doesNotModifyLiveMemorySrs: true,
          modelIsProvisional: true
        };
      });

    const buildRevisionManifest = (planRevisionNumber) => createSchedulerPlanRevisionManifest({
          id: planId,
          revisionNumber: planRevisionNumber,
          seriesKey: revisionSeriesKey,
          subjectId: subject.id,
          subjectKey: subject.key,
          createdAt: now,
          todayDateKey: todayKey,
          horizonEndDateKey,
          timeZone: availabilitySnapshot.timeZone,
          planningPolicyVersion: horizonPlan.policyVersion,
          availabilityPolicyVersion: availabilitySnapshot.policyVersion,
          activityMode,
          examMode,
          status: plan.sessionPlacement.status,
          daySummaries: plan.horizonDayPlans,
          revisionReservations,
          replanTriggers,
          sourceWatermarks,
          policyVersions: {
            schedulerReplanTrigger: SCHEDULER_REPLAN_TRIGGER_POLICY_VERSION,
            schedulerSourceWatermark: SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION,
            schedulerSessionPlacement: todayPlacement.policyVersion,
            topicSessionPlanning: TOPIC_SESSION_PLANNING_POLICY_VERSION
          },
          dayPlans: [
            {
              dateKey: todayKey,
              sourceAdapterSummary,
              candidateCounts: { ...plan.candidateCounts },
              selectedItemIds: plan.sessions.flatMap((session) => session.items.map((item) => String(item.id))),
              futureObligationSummary: {
                unresolved: futureWork.unresolved.map((item) => ({ ...item })),
                satisfiedCount: futureWork.satisfiedCount,
                outOfScopeCount: futureWork.outOfScopeCount
              },
              futureObligationItemIds: plan.sessions.flatMap((session) =>
                session.items.filter((item) => item.futureObligation === true).map((item) => String(item.id))),
              excludedItemIds: [...revisionReservations.reservedItemIds],
              revisionReservationSummary: {
                policyVersion: revisionReservations.policyVersion,
                reservedSessionCount: revisionReservations.reservedSessionCount,
                reservedItemCount: revisionReservations.reservedItemCount,
                conflictCount: revisionReservations.conflicts.length
              },
              deferredItemIds: plan.deferred.map((item) => String(item.id || item.sourceId || "")).filter(Boolean),
              unestimatedItemIds: plan.unestimated.map((item) => String(item.id || item.sourceId || "")).filter(Boolean),
              memoryRetentionDecisions: summarizeMemoryRetentionDecisions(plan.sessions),
              workload: {
                selectedBand: plan.selectedWorkloadBand,
                selectedTargetMs: plan.selectedWorkloadTargetMs,
                dailyStudyBudgetMs: plan.dailyStudyBudgetMs,
                readiness: plan.workloadEnvelope?.readiness ?? "unknown",
                capacityTargetBeforeReadinessMs: plan.workloadEnvelope?.capacityTargetBeforeReadinessMs ?? null,
                readinessTargetFactor: plan.workloadEnvelope?.readinessTargetFactor ?? 1,
                readinessAdjustedCapacityTargetMs: plan.workloadEnvelope?.readinessAdjustedCapacityTargetMs ?? null,
                capacityAnchorMs: plan.workloadEnvelope?.capacityAnchorMs ?? null,
                capacityBasis: plan.workloadEnvelope?.capacityBasis ?? null,
                capacityVariabilityRatio: plan.workloadEnvelope?.capacityVariabilityRatio ?? null,
                capacityStabilityFactor: plan.workloadEnvelope?.capacityStabilityFactor ?? null,
                essentialFloorMs: plan.workloadEnvelope?.essentialFloorMs ?? 0,
                recommendedTargetMs: plan.workloadEnvelope?.recommendedTargetMs ?? 0,
                optionalStretchMs: plan.workloadEnvelope?.optionalStretchMs ?? 0,
                optionalStretchTargetMs: plan.workloadEnvelope?.optionalStretchTargetMs ?? 0,
                optionalStretchAvailable: plan.workloadEnvelope?.optionalStretchAvailable === true,
                unmetEssentialMs: plan.workloadEnvelope?.unmetEssentialMs ?? 0,
                reasons: [...(plan.workloadEnvelope?.reasons || [])]
              },
              availability: {
                declared: availabilitySnapshot.today.availabilityDeclared,
                hardAvailableMs: availabilitySnapshot.today.hardAvailableMs,
                resolutionBlocked: availabilitySnapshot.today.availabilityResolutionBlocked,
                freeIntervals: (availabilitySnapshot.today.freeIntervals || []).map((interval) => ({
                  startAt: interval.startAt,
                  endAt: interval.endAt,
                  windowSourceIds: [...(interval.windowSourceIds || [])]
                }))
              }
            },
            ...horizonPlan.dayPlans.map(({ day, dayPlan, placement }) => ({
              dateKey: day.dateKey,
              sourceAdapterSummary: dayPlan.sourceAdapterSummary,
              candidateCounts: { ...(dayPlan.candidateCounts || {}) },
              selectedItemIds: (dayPlan.sessions || []).flatMap((session) =>
                session.items.map((item) => String(item.id))),
              futureObligationSummary: {
                unresolved: (dayPlan.futureWork?.unresolved || []).map((item) => ({ ...item })),
                satisfiedCount: dayPlan.futureWork?.satisfiedCount ?? 0,
                outOfScopeCount: dayPlan.futureWork?.outOfScopeCount ?? 0
              },
              futureObligationItemIds: (dayPlan.sessions || []).flatMap((session) =>
                session.items.filter((item) => item.futureObligation === true).map((item) => String(item.id))),
              excludedItemIds: [...(dayPlan.horizonExcludedItemIds || [])],
              deferredItemIds: (dayPlan.deferred || []).map((item) =>
                String(item.id || item.sourceId || "")).filter(Boolean),
              unestimatedItemIds: (dayPlan.unestimated || []).map((item) =>
                String(item.id || item.sourceId || "")).filter(Boolean),
              memoryRetentionDecisions: summarizeMemoryRetentionDecisions(dayPlan.sessions),
              workload: {
                selectedBand: dayPlan.selectedWorkloadBand,
                selectedTargetMs: dayPlan.selectedWorkloadTargetMs,
                dailyStudyBudgetMs: dayPlan.dailyStudyBudgetMs,
                readiness: dayPlan.workloadEnvelope?.readiness ?? "unknown",
                capacityTargetBeforeReadinessMs: dayPlan.workloadEnvelope?.capacityTargetBeforeReadinessMs ?? null,
                readinessTargetFactor: dayPlan.workloadEnvelope?.readinessTargetFactor ?? 1,
                readinessAdjustedCapacityTargetMs: dayPlan.workloadEnvelope?.readinessAdjustedCapacityTargetMs ?? null,
                capacityAnchorMs: dayPlan.workloadEnvelope?.capacityAnchorMs ?? null,
                capacityBasis: dayPlan.workloadEnvelope?.capacityBasis ?? null,
                capacityVariabilityRatio: dayPlan.workloadEnvelope?.capacityVariabilityRatio ?? null,
                capacityStabilityFactor: dayPlan.workloadEnvelope?.capacityStabilityFactor ?? null,
                essentialFloorMs: dayPlan.workloadEnvelope?.essentialFloorMs ?? 0,
                recommendedTargetMs: dayPlan.workloadEnvelope?.recommendedTargetMs ?? 0,
                optionalStretchMs: dayPlan.workloadEnvelope?.optionalStretchMs ?? 0,
                optionalStretchTargetMs: dayPlan.workloadEnvelope?.optionalStretchTargetMs ?? 0,
                optionalStretchAvailable: dayPlan.workloadEnvelope?.optionalStretchAvailable === true,
                unmetEssentialMs: dayPlan.workloadEnvelope?.unmetEssentialMs ?? 0,
                reasons: [...(dayPlan.workloadEnvelope?.reasons || [])]
              },
              availability: {
                declared: day.availabilityDeclared,
                hardAvailableMs: day.hardAvailableMs,
                resolutionBlocked: day.availabilityResolutionBlocked,
                freeIntervals: (day.freeIntervals || []).map((interval) => ({
                  startAt: interval.startAt,
                  endAt: interval.endAt,
                  windowSourceIds: [...(interval.windowSourceIds || [])]
                }))
              },
              placementStatus: placement.status
            }))
          ],
          sessions: sessionSaveEntries.map((entry) => ({
            sessionId: entry.sessionId,
            sessionIndex: entry.planSession.index,
            dateKey: entry.dateKey,
            itemIds: entry.planSession.items.map((item) => String(item.id)),
            estimatedStudyMs: entry.planSession.estimatedStudyMs,
            slot: entry.placement,
            recovery: (entry.dayPlan.sessionPlacement?.recoveryBreaks || [])
              .find((item) => item.afterSessionIndex === (entry.sourceSessionIndex ?? entry.planSession.index)) || null,
            deferral: entry.deferral
          })),
          deferred: [
            ...sessionDeferralRows.map((item) => ({
              dateKey: item.dateKey,
              itemIds: [...(item.itemIds || [])],
              reason: item.reason
            })),
            ...plan.deferred.map((item) => ({
              dateKey: item.dateKey || todayKey,
              itemIds: [String(item.id || item.sourceId || "")].filter(Boolean),
              reason: item.reason || "not-selected-by-daily-policy"
            }))
          ],
          unestimated: plan.unestimated.map((item) => ({
            id: String(item.id || item.sourceId || ""),
            activity: String(item.activity || "unknown"),
            reason: String(item.reason || "duration-not-estimated")
          })).filter((item) => item.id),
          policyVersions: {
            mixedLearningSession: plan.policyVersion,
            schedulerAvailability: availabilitySnapshot.policyVersion,
            schedulerSessionPlacement: plan.sessionPlacement.policyVersion,
            schedulerHorizonPlanning: horizonPlan.policyVersion,
            schedulerRevisionReservation: revisionReservations.policyVersion,
            dailyWorkloadEnvelope: plan.workloadEnvelope?.policyVersion ?? null
          }
        });
    // Stage 11 — save the revision record, then save its Learning Sessions.
    const previousSubjectRevision = latestSavedRevisionForSubject(subject);
    const revisionManifest = typeof saveSchedulerPlanRevision === "function"
      ? await saveSchedulerPlanRevision(revisionSeriesKey, buildRevisionManifest)
      : buildRevisionManifest((state.planRevisions || []).reduce((maximum, revision) =>
          revision.seriesKey === revisionSeriesKey
            ? Math.max(maximum, Number(revision.revisionNumber) || 0)
            : maximum, 0) + 1);
    if (revisionManifest) {
      state.planRevisions = [
        revisionManifest,
        ...(state.planRevisions || []).filter((revision) => revision.id !== revisionManifest.id)
      ];
    }
    plan.revisionDiff = revisionManifest
      ? diffSchedulerPlanRevisions(previousSubjectRevision, revisionManifest)
      : null;
    plan.planRevision = revisionManifest ? {
      id: revisionManifest.id,
      seriesKey: revisionManifest.seriesKey,
      revisionNumber: revisionManifest.revisionNumber,
      createdAt: revisionManifest.createdAt
    } : null;
    plan.revisionReservations = revisionManifest?.revisionReservations || revisionReservations;
    plan.replanTriggers = revisionManifest?.replanTriggers || replanTriggers;
    plan.revisionSequenceConflicts = findSchedulerRevisionSequenceConflicts(
      state.planRevisions,
      revisionSeriesKey
    );
    const manifestAnchorSessionId = sessionSaveEntries[0]?.sessionId || null;
    state.expectedInitialSessionSaveIds = new Set(sessionSaveEntries.map((entry) => String(entry.sessionId)));
    const saved = [];
    for (const saveEntry of sessionSaveEntries) {
      try {
        const {
          planSession,
          dayPlan: sessionPlan,
          placement: sessionSlot,
          deferral: sessionDeferral,
          dateKey: sessionDateKey,
          sourceSessionIndex,
          availabilityDay: sessionAvailabilityDay,
          sourceSnapshot: sessionSourceSnapshot,
          sourceAdapterSummary: sessionSourceAdapterSummary,
          availableMs: sessionAvailableMs
        } = saveEntry;
        const session = createLearningSession({
          id: saveEntry.sessionId,
          planId,
          planSession,
          policy: { maxAdditionalAttempts: 1, includeUncertain: true },
          context: {
            subjectId: subject.id,
            subjectKey: subject.key,
            planning: {
              activityMode,
              examMode,
              examScope,
              horizonPlanRevisionRef: revisionManifest ? {
                id: revisionManifest.id,
                seriesKey: revisionManifest.seriesKey,
                revisionNumber: revisionManifest.revisionNumber,
                anchorSessionId: manifestAnchorSessionId
              } : null,
              sessionPlacement: {
                policyVersion: sessionPlan.sessionPlacement.policyVersion,
                status: sessionSlot ? "placed" : sessionDeferral ? "deferred" : "availability-unknown",
                dateKey: sessionDateKey,
                timeZone: sessionPlan.sessionPlacement.timeZone,
                slot: sessionSlot || null,
                recovery: (sessionPlan.sessionPlacement.recoveryBreaks || [])
                  .find((item) => item.afterSessionIndex === (sourceSessionIndex ?? planSession.index)) || null,
                deferred: sessionDeferral ? { ...sessionDeferral } : null
              },
              planningInputs: {
                activityMode,
                examMode,
                examScope: { ...examScope },
                reportedAvailableMinutes: sessionDateKey === todayKey ? availableMinutes : sessionAvailableMs / 60000,
                effectiveAvailableMinutes: sessionDateKey === todayKey
                  ? effectiveAvailableMs / 60000
                  : sessionAvailableMs / 60000,
                availabilityConfigured: sessionAvailabilityDay.availabilityDeclared === true,
                sessionTargetMinutes: Number(sessionPlan.sessionTargetMs || effectiveSessionTargetMs) / 60000,
                recoveryBreakAfterMinutes: breakAfter,
                recoveryBreakLengthMinutes: breakLength,
                includeOptionalStretch: sessionDateKey === todayKey ? includeOptionalStretch : false,
                plannedDateKey: sessionDateKey
              },
              policyVersions: {
                mixedLearningSession: sessionPlan.policyVersion,
                crossActivityPriority: sessionPlan.priorityResolution.version,
                memoryPriority: 1,
                examQuestionSelection: 1,
                microSessionAllocation: 1,
                dailyCapacityEstimation: sessionPlan.budget.capacityPolicyVersion ?? null,
                dailyWorkloadEnvelope: sessionPlan.workloadEnvelope?.policyVersion ?? null,
                essentialWorkClassifier: sessionPlan.essentialWorkPolicy?.policyVersion ?? null,
                todoEssentialWorkload: sessionPlan.todoEssentialWorkload?.policyVersion ?? null,
                commitmentWorkload: sessionPlan.commitmentWorkload?.policyVersion ?? null,
                schedulerTodoFinishSuggestions: sessionPlan.todoFinishSuggestions?.policyVersion ?? null,
                taskEffort: sessionPlan.todoFinishSuggestions?.effortPolicyVersion ?? null,
                learningSessionLifecycle: 1,
                memoryRetentionPrediction: 1,
                retentionCalibrationPolicy: 1,
                retentionCalibrationHistory: 1,
                memoryRetentionRiskPriority: MEMORY_RETENTION_RISK_PRIORITY_POLICY_VERSION,
                schedulerSourceAdapters: sessionSourceSnapshot.policyVersion,
                schedulerAvailability: sessionPlan.availabilitySnapshot.policyVersion,
                schedulerHorizonPlanning: sessionPlan.horizonPlanningPolicyVersion ?? plan.horizonPlanningPolicyVersion ?? null,
                schedulerRevisionReservation: revisionReservations.policyVersion
              },
              sourceAdapterSummary: JSON.parse(JSON.stringify(sessionSourceAdapterSummary)),
              todoEssentialWorkloadSummary: {
                policyVersion: sessionPlan.todoEssentialWorkload?.policyVersion ?? null,
                candidateCount: sessionPlan.todoEssentialWorkload?.candidateCount ?? 0,
                candidateIds: (sessionPlan.todoEssentialWorkload?.candidates || []).map((item) => item.id)
              },
              horizonDayPlanning: {
                policyVersion: sessionPlan.horizonPlanningPolicyVersion ?? plan.horizonPlanningPolicyVersion ?? null,
                dateKey: sessionDateKey,
                selectedWorkloadBand: sessionPlan.selectedWorkloadBand,
                selectedWorkloadTargetMs: sessionPlan.selectedWorkloadTargetMs,
                dailyStudyBudgetMs: sessionPlan.dailyStudyBudgetMs,
                candidateCounts: { ...(sessionPlan.candidateCounts || {}) },
                essentialDemandMs: sessionPlan.workloadEnvelope?.essentialDemandMs ?? 0,
                essentialFloorMs: sessionPlan.workloadEnvelope?.essentialFloorMs ?? 0,
                essentialCandidateIds: [...(sessionPlan.workloadEnvelope?.essentialCandidateIds || [])],
                unestimatedEssentialIds: [...(sessionPlan.workloadEnvelope?.unestimatedEssentialIds || [])],
                unmetEssentialMs: sessionPlan.workloadEnvelope?.unmetEssentialMs ?? 0,
                recommendedTargetMs: sessionPlan.workloadEnvelope?.recommendedTargetMs ?? 0,
                optionalStretchTargetMs: sessionPlan.workloadEnvelope?.optionalStretchTargetMs ?? 0,
                unestimatedCandidateCount: sessionPlan.workloadEnvelope?.unestimatedCandidateCount ?? 0,
                hardAvailableMs: sessionAvailableMs,
                availabilityDeclared: sessionAvailabilityDay.availabilityDeclared === true,
                availabilityResolutionBlocked: sessionAvailabilityDay.availabilityResolutionBlocked === true,
                freeIntervals: (sessionAvailabilityDay.freeIntervals || []).map((interval) => ({
                  startAt: interval.startAt,
                  endAt: interval.endAt,
                  windowSourceIds: [...(interval.windowSourceIds || [])]
                })),
                sourceAdapterSummary: JSON.parse(JSON.stringify(sessionSourceAdapterSummary))
              },
              availabilitySummary: {
                policyVersion: sessionPlan.availabilitySnapshot.policyVersion,
                timeZone: sessionPlan.availabilitySnapshot.timeZone,
                dateKey: sessionDateKey,
                availabilityDeclared: sessionAvailabilityDay.availabilityDeclared === true,
                availabilityMs: sessionAvailabilityDay.availabilityMs,
                hardBlockedMs: sessionAvailabilityDay.hardBlockedMs,
                hardAvailableMs: sessionAvailableMs,
                weeklyWindows: sessionPlan.availabilitySnapshot.today.availabilityWindows.map((interval) => ({
                  sourceId: interval.sourceId,
                  startAt: interval.startAt,
                  endAt: interval.endAt,
                  durationMs: interval.durationMs
                })),
                confirmedFixedEvents: sessionPlan.availabilitySnapshot.today.fixedEvents.map((interval) => ({
                  sourceId: interval.sourceId,
                  title: interval.label,
                  startAt: interval.startAt,
                  endAt: interval.endAt,
                  durationMs: interval.durationMs
                })),
                freeIntervals: sessionPlan.availabilitySnapshot.today.freeIntervals.map((interval) => ({
                  startAt: interval.startAt,
                  endAt: interval.endAt,
                  durationMs: interval.durationMs,
                  windowSourceIds: [...interval.windowSourceIds]
                })),
                fixedEventCount: sessionPlan.availabilitySnapshot.today.fixedEventCount,
                overlappingFixedEvents: sessionPlan.availabilitySnapshot.today.overlappingFixedEvents.map((item) => ({ ...item })),
                exclusions: sessionPlan.availabilitySnapshot.exclusions.filter((item) => item.dateKey === sessionDateKey),
                horizonDays: sessionPlan.availabilitySnapshot.horizonDays,
                horizon: sessionPlan.availabilitySnapshot.days.map((day) => ({
                  dateKey: day.dateKey,
                  availabilityDeclared: day.availabilityDeclared,
                  availabilityMs: day.availabilityMs,
                  hardBlockedMs: day.hardBlockedMs,
                  hardAvailableMs: day.hardAvailableMs,
                  weeklyWindows: day.availabilityWindows.map((interval) => ({
                    sourceId: interval.sourceId,
                    startAt: interval.startAt,
                    endAt: interval.endAt,
                    durationMs: interval.durationMs
                  })),
                  confirmedFixedEvents: day.fixedEvents.map((interval) => ({
                    sourceId: interval.sourceId,
                    title: interval.label,
                    startAt: interval.startAt,
                    endAt: interval.endAt,
                    durationMs: interval.durationMs
                  })),
                  freeIntervals: day.freeIntervals.map((interval) => ({
                    startAt: interval.startAt,
                    endAt: interval.endAt,
                    durationMs: interval.durationMs,
                    windowSourceIds: [...interval.windowSourceIds]
                  })),
                  overlappingFixedEvents: day.overlappingFixedEvents.map((item) => ({ ...item })),
                  exclusions: sessionPlan.availabilitySnapshot.exclusions.filter((item) => item.dateKey === day.dateKey)
                }))
              },
              commitmentWorkloadSummary: {
                policyVersion: sessionPlan.commitmentWorkload?.policyVersion ?? null,
                todayKey: sessionPlan.commitmentWorkload?.todayKey || sessionDateKey,
                dueTodayCount: sessionPlan.commitmentWorkload?.dueTodayCount ?? 0,
                dueTodayIds: (sessionPlan.commitmentWorkload?.dueToday || []).map((item) => item.id),
                completedTodayCount: sessionPlan.commitmentWorkload?.completedTodayCount ?? 0,
                skippedTodayCount: sessionPlan.commitmentWorkload?.skippedTodayCount ?? 0,
                upcomingCount: sessionPlan.commitmentWorkload?.upcomingCount ?? 0,
                upcomingOccurrences: (sessionPlan.commitmentWorkload?.upcoming || []).slice(0, 20).map((item) => ({
                  id: item.id,
                  sourceId: item.sourceId,
                  dateKey: item.dateKey
                })),
                horizonDays: COMMITMENT_LOOKAHEAD_DAYS
              },
              todoFinishSuggestionSummary: {
                policyVersion: sessionPlan.todoFinishSuggestions?.policyVersion ?? null,
                effortPolicyVersion: sessionPlan.todoFinishSuggestions?.effortPolicyVersion ?? null,
                selectedCount: sessionPlan.todoFinishSuggestions?.selectedCount ?? 0,
                reservedDurationMs: sessionPlan.todoFinishSuggestions?.reservedDurationMs ?? 0,
                selectedTaskIds: (sessionPlan.todoFinishSuggestions?.suggestions || []).map((item) => item.taskId)
              },
              budgetSnapshot: { ...sessionPlan.budget },
              workloadSelection: {
                readiness: sessionDateKey === todayKey
                  ? (["low", "normal", "good"].includes(String(el.readiness?.value || "")) ? String(el.readiness.value) : "unknown")
                  : "unknown",
                requestedOptionalStretch: sessionDateKey === todayKey ? includeOptionalStretch : false,
                selectedWorkloadBand: sessionPlan.selectedWorkloadBand,
                selectedTargetMs: sessionPlan.selectedWorkloadTargetMs,
                optionalStretchSelected: sessionPlan.optionalStretchSelected === true
              },
              historicalDailySamples: historicalDailySamples.map((sample) => ({ ...sample })),
              selfReportedAvailableMs: sessionPlan.reportedAvailableMs ?? sessionAvailableMs,
              observedCapacityMedianMs: sessionPlan.budget.historicalMedianMs,
              capacityHistoryDays: sessionPlan.budget.historyDays,
              capacityBasis: sessionPlan.budget.basis,
              sessionTargetMs: sessionPlan.sessionTargetMs ?? Math.min(sessionMinutes * 60000, sessionAvailableMs),
              maxContinuousStudyMs: breakAfter == null ? null : breakAfter * 60000,
              recoveryBreakMs: breakLength == null ? null : breakLength * 60000,
              policyVersion: sessionPlan.policyVersion,
              priorityResolution: { ...sessionPlan.priorityResolution },
              essentialWorkPolicy: sessionPlan.essentialWorkPolicy ? {
                policyVersion: sessionPlan.essentialWorkPolicy.policyVersion,
                method: sessionPlan.essentialWorkPolicy.method,
                highImportanceMinimum: sessionPlan.essentialWorkPolicy.highImportanceMinimum,
                deadlineUrgencyStates: [...sessionPlan.essentialWorkPolicy.deadlineUrgencyStates],
                notes: [...sessionPlan.essentialWorkPolicy.notes],
                counts: { ...sessionPlan.essentialWorkPolicy.counts },
                decisions: sessionPlan.essentialWorkPolicy.decisions.map((decision) => ({
                  candidateId: decision.candidateId,
                  classification: decision.classification,
                  essential: decision.essential,
                  source: decision.source,
                  reasonCodes: [...decision.reasonCodes],
                  reasons: [...decision.reasons],
                  importanceState: decision.importanceState,
                  importanceValue: decision.importanceValue,
                  deadlineState: decision.deadlineState,
                  deadlineSource: decision.deadlineSource,
                  deadlineValue: decision.deadlineValue,
                  memoryReviewDueState: decision.memoryReviewDueState,
                  learnerOverride: decision.learnerOverride
                }))
              } : null,
              workloadEnvelope: sessionPlan.workloadEnvelope ? {
                policyVersion: sessionPlan.workloadEnvelope.policyVersion,
                settings: { ...sessionPlan.workloadEnvelope.settings },
                readiness: sessionPlan.workloadEnvelope.readiness,
                capacityTargetBeforeReadinessMs: sessionPlan.workloadEnvelope.capacityTargetBeforeReadinessMs,
                readinessTargetFactor: sessionPlan.workloadEnvelope.readinessTargetFactor,
                readinessAdjustedCapacityTargetMs: sessionPlan.workloadEnvelope.readinessAdjustedCapacityTargetMs,
                hardAvailableMs: sessionPlan.workloadEnvelope.hardAvailableMs,
                capacityAnchorMs: sessionPlan.workloadEnvelope.capacityAnchorMs,
                capacityBasis: sessionPlan.workloadEnvelope.capacityBasis,
                historyDays: sessionPlan.workloadEnvelope.historyDays,
                hasReliableHistory: sessionPlan.workloadEnvelope.hasReliableHistory,
                capacityVariabilityRatio: sessionPlan.workloadEnvelope.capacityVariabilityRatio,
                capacityStabilityFactor: sessionPlan.workloadEnvelope.capacityStabilityFactor,
                capacityStabilityAdjustmentApplied: sessionPlan.workloadEnvelope.capacityStabilityAdjustmentApplied,
                essentialDemandMs: sessionPlan.workloadEnvelope.essentialDemandMs,
                essentialFloorMs: sessionPlan.workloadEnvelope.essentialFloorMs,
                unmetEssentialMs: sessionPlan.workloadEnvelope.unmetEssentialMs,
                essentialCandidateIds: [...sessionPlan.workloadEnvelope.essentialCandidateIds],
                recommendedTargetMs: sessionPlan.workloadEnvelope.recommendedTargetMs,
                optionalStretchMs: sessionPlan.workloadEnvelope.optionalStretchMs,
                optionalStretchTargetMs: sessionPlan.workloadEnvelope.optionalStretchTargetMs,
                optionalStretchAvailable: sessionPlan.workloadEnvelope.optionalStretchAvailable,
                totalCandidateDemandMs: sessionPlan.workloadEnvelope.totalCandidateDemandMs,
                remainingUsefulDemandMs: sessionPlan.workloadEnvelope.remainingUsefulDemandMs,
                unestimatedCandidateCount: sessionPlan.workloadEnvelope.unestimatedCandidateCount,
                unestimatedEssentialCount: sessionPlan.workloadEnvelope.unestimatedEssentialCount,
                unestimatedEssentialIds: [...sessionPlan.workloadEnvelope.unestimatedEssentialIds],
                marginalCapacityFactorAtRecommended: sessionPlan.workloadEnvelope.marginalCapacityFactorAtRecommended,
                marginalCapacityFactorAtStretch: sessionPlan.workloadEnvelope.marginalCapacityFactorAtStretch,
                note: sessionPlan.workloadEnvelope.note,
                reasons: [...sessionPlan.workloadEnvelope.reasons]
              } : null,
              candidateCounts: { ...sessionPlan.candidateCounts },
              futureObligationSummary: {
                unresolved: (sessionPlan.futureWork || futureWork).unresolved.map((item) => ({ ...item })),
                satisfiedCount: (sessionPlan.futureWork || futureWork).satisfiedCount,
                outOfScopeCount: (sessionPlan.futureWork || futureWork).outOfScopeCount
              },
              recoveryBreaks: sessionPlan.breaks.map((item) => ({ ...item })),
              unestimated: sessionPlan.unestimated.map((item) => ({ ...item })),
              deferred: sessionPlan.deferred.map((item) => ({ ...item }))
            }
          },
          now
        });
        saved.push(await saveLearningSession(session));
      } catch (error) {
        // The revision manifest is already durable, and earlier session writes
        // may also have committed. Clear IDs for writes that will never happen,
        // then reload what actually exists and explain the partial save.
        state.expectedInitialSessionSaveIds.clear();
        try {
          state.sessions = await getAllLearningSessions();
          state.planRevisions = typeof getAllSchedulerPlanRevisions === "function"
            ? await getAllSchedulerPlanRevisions()
            : [...(state.planRevisions || []), revisionManifest];
          renderSavedSessions();
          renderReplanNotice();
        } catch {}
        const message =
          "Plan revision #" + revisionManifest.revisionNumber +
          " was saved, but only " + saved.length + " of " + sessionSaveEntries.length +
          " Learning Sessions were saved. The plan is incomplete; do not start it. " +
          "Refresh the Scheduler and rebuild after checking the saved sessions. " +
          "Session construction/save error: " + String(error?.message || error);
        setStatus(message, true);
        throw new Error(message, { cause: error });
      }
    }

    // Stage 12 — refresh the view from the records that were actually saved.
    state.latestPlan = { ...plan, planId, planRevision: plan.planRevision, savedSessions: saved };
    renderReplanNotice();
    state.sessions = await getAllLearningSessions();
    state.planRevisions = typeof getAllSchedulerPlanRevisions === "function"
      ? await getAllSchedulerPlanRevisions()
      : [...(state.planRevisions || []), revisionManifest];
    renderPlan(plan, saved);
    renderSavedSessions();
    if (futureWork.unresolved.length) {
      setStatus(
        "Prepared " + saved.length + " session" + (saved.length === 1 ? "" : "s") +
        " · " + futureWork.unresolved.length + " unresolved prior obligation" +
        (futureWork.unresolved.length === 1 ? " included" : "s included") +
        (futureWork.satisfiedCount ? " · " + futureWork.satisfiedCount + " already satisfied" : "") +
        (futureWork.outOfScopeCount ? " · " + futureWork.outOfScopeCount + " outside this scope" : "")
      );
    }
    setStatus(saved.length
      ? "Prepared and saved " + saved.length + " micro-session" + (saved.length === 1 ? "." : "s.") +
        (futureWork.unresolved.length
          ? " " + futureWork.unresolved.length + " unresolved prior obligation" + (futureWork.unresolved.length === 1 ? " included." : "s included.")
          : "") +
        (futureWork.satisfiedCount ? " " + futureWork.satisfiedCount + " already satisfied." : "") +
        (futureWork.outOfScopeCount ? " " + futureWork.outOfScopeCount + " outside this scope." : "")
      : "No timed sessions were created. Unestimated work and deferrals remain visible." );
  }

  // ---------------------------------------------------------------------------
  // Planning support: estimate Exam Question durations and export explanations.
  // ---------------------------------------------------------------------------
  function questionDurationEstimates(subjectId) {
    const allSamples = state.questionAttempts
      .map((attempt) => attempt.timing?.answeringTimeMs)
      .filter((value) => Number.isFinite(Number(value)) && Number(value) > 0);
    const subjectAttempts = state.questionAttempts.filter((attempt) =>
      attempt.context?.subjectId === subjectId
    );
    const subjectSamples = subjectAttempts
      .map((attempt) => attempt.timing?.answeringTimeMs)
      .filter((value) => Number.isFinite(Number(value)) && Number(value) > 0);
    const estimates = {};
    for (const question of state.questions) {
      if (question.context?.subjectId !== subjectId) continue;
      const exact = state.questionAttempts.filter((attempt) => attempt.target?.id === question.id);
      const questionSamples = exact
        .map((attempt) => attempt.timing?.answeringTimeMs)
        .filter((value) => Number.isFinite(Number(value)) && Number(value) > 0);
      const skills = new Set(question.context?.skillIds || []);
      const relatedSamples = subjectAttempts.filter((attempt) =>
        (attempt.context?.skillIds || []).some((skill) => skills.has(skill))
      ).map((attempt) => attempt.timing?.answeringTimeMs);
      const estimate = estimateQuestionDurationMs({
        questionSamples,
        relatedSamples,
        subjectSamples,
        globalSamples: allSamples
      });
      if (estimate.estimatedMs != null) estimates[question.id] = estimate.estimatedMs;
    }
    return estimates;
  }

  async function exportDecisionTrace() {
    const [sessions, memoryEvidence, questionAttempts] = await Promise.all([
      getAllLearningSessions(),
      getAllLearningEvidence(),
      getAllExamQuestionAttempts()
    ]);
    const sessionIds = new Set(sessions.map((session) => String(session.id)));
    const linkedMemoryEvidence = (memoryEvidence || [])
      .filter((record) => sessionIds.has(String(record.sessionId)))
      .map((record) => ({
        id: record.id,
        occurredAt: record.occurredAt,
        sessionId: record.sessionId,
        target: record.target,
        action: record.action,
        outcome: record.outcome,
        memoryBefore: record.memoryBefore,
        memoryAfter: record.memoryAfter,
        profileDelta: record.profileDelta,
        context: record.context,
        interpretation: record.interpretation,
        provenance: record.provenance
      }));
    const linkedExamAttempts = (questionAttempts || [])
      .filter((record) => sessionIds.has(String(record.sessionId)))
      .map((record) => ({
        id: record.id,
        occurredAt: record.occurredAt,
        sessionId: record.sessionId,
        target: record.target,
        questionVersion: record.questionVersion,
        attempt: record.attempt,
        timing: record.timing,
        outcome: record.outcome,
        parts: record.parts,
        context: record.context,
        provenance: record.provenance
      }));
    const payload = {
      schemaVersion: 2,
      exportType: "neuronet-scheduler-decision-history",
      exportedAt: new Date().toISOString(),
      description: "Scheduler planning inputs, policy versions, item-level score factors, evidence references, session outcomes and source attempt evidence. Prompts, mark schemes, written responses and review notes are intentionally omitted; stable learning-object IDs are preserved.",
      sessionCount: sessions.length,
      evidenceCounts: {
        memoryAttempts: linkedMemoryEvidence.length,
        examAttempts: linkedExamAttempts.length
      },
      sessions,
      sourceEvidence: {
        memoryAttempts: linkedMemoryEvidence,
        examAttempts: linkedExamAttempts
      }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "neuronet-scheduler-audit-" +
      new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Exported " + sessions.length + " saved Scheduler session" +
      (sessions.length === 1 ? "." : "s."));
  }

  // ---------------------------------------------------------------------------
  // Session runner: refresh saved evidence, open activities and record outcomes.
  // ---------------------------------------------------------------------------
  async function refreshEvidenceAndSessions() {
    const [sessions, memoryEvidence, questionAttempts] = await Promise.all([
      getAllLearningSessions(),
      getAllLearningEvidence(),
      getAllExamQuestionAttempts()
    ]);
    state.sessions = sessions || [];
    state.memoryEvidence = memoryEvidence || [];
    state.questionAttempts = questionAttempts || [];
    const retentionReplay = rebuildRetentionCalibrationStates(state.sessions);
    state.retentionCalibrationStates = retentionReplay.states;
    state.retentionCalibrationDiagnostics = retentionReplay.diagnostics;
    renderSavedSessions();
    renderRunner();
  }

  // Session selection can overlap during tool re-entry: the context session
  // may still be loading when the learner chooses another saved session.
  // Only the most recent selection request may update the visible runner.
  let sessionSelectionSequence = 0;
  let explicitSessionSelectionRequested = false;

  async function selectSession(id, { start = false } = {}) {
    const selectionSequence = ++sessionSelectionSequence;
    let session = sessionFor(id);
    if (!session) {
      session = await deps.getLearningSession?.(id);
      if (selectionSequence !== sessionSelectionSequence) return;
    }
    if (!session) throw new Error("This learning session is no longer available.");
    if (selectionSequence !== sessionSelectionSequence) return;
    if (session.context?.subjectId) {
      state.selectedSubjectId = session.context.subjectId;
      if (el.subject) el.subject.value = state.selectedSubjectId;
      renderPlanningFilters();
    }
    if (start && session.status === "ready") {
      session = startLearningSession(session);
      await saveLearningSession(session);
      if (selectionSequence !== sessionSelectionSequence) return;
    } else if (start && session.status === "paused") {
      session = resumeLearningSession(session);
      await saveLearningSession(session);
      if (selectionSequence !== sessionSelectionSequence) return;
    }
    if (selectionSequence !== sessionSelectionSequence) return;
    state.currentSessionId = session.id;
    const sessions = await getAllLearningSessions();
    if (selectionSequence !== sessionSelectionSequence) return;
    state.sessions = sessions;
    renderSavedSessions();
    renderRunner();
  }

  function openCurrentActivity(item) {
    const session = sessionFor(state.currentSessionId);
    if (!session) return;
    const subject = state.subjects.find((record) => record.id === session.context?.subjectId) ||
      state.subjects.find((record) => record.id === state.selectedSubjectId) ||
      state.subjects.find((record) => record.id === state.questions.find((q) => q.id === item.targetId)?.context?.subjectId);
    const contextData = {
      subject: subject?.key,
      subjectId: subject?.id,
      sessionId: session.id
    };
    const actionContext = {
      actionIds: Array.isArray(item.actionIds) ? [...item.actionIds] : [],
      objectiveIds: Array.isArray(item.objectiveIds) ? [...item.objectiveIds] : []
    };
    if (item.activity === "exam-question") {
      openTool("exam", { ...contextData, ...actionContext, questionId: item.targetId });
    } else if (item.kind === "flashcard") {
      openTool("memory", { ...contextData, ...actionContext, cardId: item.targetId });
    } else if (item.kind === "analysis") {
      openTool("memory", { ...contextData, ...actionContext, analysisId: item.targetId });
    } else {
      openTool("memory", { ...contextData, ...actionContext });
    }
  }

  async function recordCurrentTopicSession() {
    if (state.recordingTopicSession) return;
    state.recordingTopicSession = true;
    const button = el.runner?.querySelector('[data-action="record-topic-session-complete"]');
    if (button) button.disabled = true;
    try {
      const session = sessionFor(state.currentSessionId);
      const item = session && getNextLearningSessionItem(session);
      if (!session || !item || item.activity !== "topic") return;
      const topic = state.topics.find((record) => String(record.id) === String(item.targetId));
      if (!topic) throw new Error("This Topic is no longer available. Refresh the Scheduler before continuing.");
      const event = await recordTopicRevision(topic.id);
      const next = recordFirstPassOutcome(session, {
        itemId: item.id,
        outcome: "unknown",
        confidence: null,
        uncertainty: null,
        needsRepair: false,
        reason: "Topic revision session completed; no mastery judgement was recorded.",
        now: event.occurredAt
      });
      await saveLearningSession(next);
      state.topicRevisionEvents = typeof getAllTopicRevisionEvents === "function"
        ? await getAllTopicRevisionEvents()
        : [...state.topicRevisionEvents, event];
      await refreshEvidenceAndSessions();
      renderTopicPanel();
      setStatus("Topic revision recorded. This confirms activity, not mastery.");
    } finally {
      state.recordingTopicSession = false;
    }
  }

  async function recordCurrentFirstPass() {
    // Preserve learner-entered session interpretation before refreshing the
    // source evidence; refresh re-renders the runner controls.
    const selectedOutcome = root.querySelector("#schedulerOutcome")?.value || "";
    const selectedConfidence = String(root.querySelector("#schedulerConfidence")?.value ?? "");
    const selectedNeedsRepair = Boolean(root.querySelector("#schedulerNeedsRepair")?.checked);
    await refreshEvidenceAndSessions();
    const session = sessionFor(state.currentSessionId);
    const item = session && getNextLearningSessionItem(session);
    if (!session || !item) return;
    const attempts = evidenceFor(item, session);
    const evidence = attempts[0];
    if (!evidence) throw new Error("No saved attempt from this session was found. Complete the activity first.");
    const outcome = String(selectedOutcome || evidenceOutcome(item, evidence));
    const confidenceRaw = selectedConfidence;
    const confidence = confidenceRaw === "" ? null : Number(confidenceRaw);
    const needsRepair = selectedNeedsRepair;

    const memoryTarget = memoryTargetForItem(item);
    const retentionTransition = memoryTarget
      ? processMemoryRetentionAttempt({
          item,
          evidence,
          memoryEvidence: state.memoryEvidence,
          previousPrediction: latestRetentionPrediction(
            memoryTarget,
            Number(evidence.occurredAt) || Date.now()
          ),
          calibrationState: getRetentionCalibrationState(
            { states: state.retentionCalibrationStates },
            memoryTarget
          )
        })
      : null;
    const retentionPrediction = retentionTransition?.retentionPrediction ?? null;
    const retentionEvaluation = retentionTransition?.retentionEvaluation ?? null;
    const retentionCalibrationOptions = retentionTransition?.retentionCalibrationOptions ?? null;
    const retentionCalibrationUpdate = retentionTransition?.retentionCalibrationUpdate ?? null;

    const next = recordFirstPassOutcome(session, {
      itemId: item.id,
      outcome,
      confidence,
      uncertainty: confidence === null ? null : 1 - confidence,
      needsRepair: item.activity === "exam-question" ? needsRepair : false,
      reason: needsRepair ? "Learner flagged a specific follow-up need." : null,
      retentionPrediction,
      retentionEvaluation,
      retentionCalibrationOptions,
      retentionCalibrationUpdate,
      now: Date.now()
    });
    await saveLearningSession(next);
    await refreshEvidenceAndSessions();
    const adaptationText = retentionCalibrationUpdate?.applied
      ? " Retention forecast calibration adjusted this item's future prediction scale."
      : retentionEvaluation
        ? " The prior retention forecast was evaluated; no interval adjustment was made."
        : retentionPrediction?.available
          ? " A future retention forecast was saved."
          : retentionPrediction
            ? " Retention forecast unavailable: " + retentionPrediction.reason + "."
            : "";
    setStatus("First-pass result saved. " +
      (next.phase === "repair-sweep" ? "A shuffled repair sweep is ready." : "Next activity prepared.") +
      adaptationText);
  }

  async function recordCurrentRepair() {
    const session = sessionFor(state.currentSessionId);
    const item = session && getNextLearningSessionItem(session);
    if (!session || !item) return;
    const attempts = evidenceFor(item, session);
    const evidence = attempts.find((record) =>
      Number(record.occurredAt || 0) > Number(item.firstPass?.occurredAt || 0)
    );
    if (!evidence) throw new Error("No later attempt from this session was found. Complete the repair first.");
    const result = root.querySelector("#schedulerRepairResult")?.value || "no";
    const confidenceRaw = evidence.outcome?.confidence ?? evidence.confidence;
    const confidence = confidenceRaw == null ? null : Number(confidenceRaw);
    const next = recordRepairOutcome(session, {
      itemId: item.id,
      succeeded: result === "yes",
      confidence,
      uncertainty: confidence === null ? null : 1 - confidence,
      reason: result === "yes" ? "Learner judged the repair resolved for now." : "Repair remains unresolved.",
      now: Date.now()
    });
    await saveLearningSession(next);
    await refreshEvidenceAndSessions();
    setStatus(next.status === "completed" ? "Session completed. Any remaining weaknesses are future obligations." : "Repair result saved.");
  }

  root.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    try {
      if (action === "remove-availability-window") {
        await removeSchedulerAvailabilityRecord("window", String(button.dataset.recordId || ""));
        return;
      }
      if (action === "remove-fixed-event") {
        await removeSchedulerAvailabilityRecord("event", String(button.dataset.recordId || ""));
        return;
      }
      if (["open-todo-task", "defer-todo-task", "dismiss-todo-task"].includes(action)) {
        const taskId = String(button.dataset.taskId || "");
        const suggestion = state.latestPlan?.todoFinishSuggestions?.suggestions
          ?.find((item) => String(item.taskId) === taskId);
        if (!taskId || !suggestion) {
          setStatus("That Todo suggestion is no longer part of the current plan.", true);
          return;
        }
        const responseType = action === "open-todo-task"
          ? "opened"
          : action === "defer-todo-task" ? "deferred" : "dismissed";
        await recordTodoSuggestionResponse(taskId, responseType, suggestion);
        button.closest(".scheduler-todo-suggestion")?.remove();
        if (responseType === "opened") {
          await openTool("tasks", { taskId, source: "scheduler-todo-suggestion" });
        } else if (responseType === "deferred") {
          setStatus("Todo suggestion deferred until tomorrow. The task itself was not changed.");
        } else {
          setStatus("Todo suggestion dismissed for today. The task itself was not changed.");
        }
        return;
      }
      if (action === "resume" || action === "view") {
        // A learner's explicit choice must win over the context session that
        // is automatically restored when this tool finishes loading.
        explicitSessionSelectionRequested = true;
        state.contextSessionApplied = true;
        await selectSession(button.dataset.sessionId, { start: action === "resume" });
      }
      if (action === "close-runner") {
        state.currentSessionId = null;
        renderRunner();
      }
      if (action === "refresh") await refreshEvidenceAndSessions();
      if (action === "open-activity") {
        const session = sessionFor(state.currentSessionId);
        const item = getNextLearningSessionItem(session);
        if (item) openCurrentActivity(item);
      }
      if (action === "pause") {
        const session = sessionFor(state.currentSessionId);
        if (!session) return;
        await saveLearningSession(pauseLearningSession(session));
        await refreshEvidenceAndSessions();
        setStatus("Session paused. Your progress is saved.");
      }
      if (action === "stop") {
        const session = sessionFor(state.currentSessionId);
        if (!session) return;
        await saveLearningSession(stopLearningSession(session, { reason: "learner-stopped" }));
        await refreshEvidenceAndSessions();
        setStatus("Session stopped. Unfinished work has been preserved as future obligations.");
      }
      if (action === "record-topic-revision") {
        await recordTopicRevisionFromAction(String(button.dataset.topicId || ""));
        return;
      }
      if (["toggle-topic-weakness", "topic-priority-up", "topic-priority-down"].includes(action)) {
        const topic = state.topics.find((row) => row.id === String(button.dataset.topicId || ""));
        if (!topic) {
          setStatus("That topic is no longer available.", true);
          return;
        }
        const priorityDelta = action === "topic-priority-up" ? 1 : action === "topic-priority-down" ? -1 : 0;
        await saveTopic({
          ...topic,
          weakness: action === "toggle-topic-weakness" ? !topic.weakness : topic.weakness,
          priority: Math.max(1, Math.min(5, Number(topic.priority || 3) + priorityDelta))
        });
        state.topics = await getAllTopics();
        renderTopicPanel();
        renderPlanningFilters();
        setStatus(action === "toggle-topic-weakness"
          ? "Topic weakness flag updated."
          : "Topic priority updated.");
        return;
      }
      if (action === "archive-topic") {
        await archiveTopic(String(button.dataset.topicId || ""));
        state.topics = await getAllTopics();
        renderTopicPanel();
        renderPlanningFilters();
        setStatus("Topic archived. Its revision history has been preserved.");
        return;
      }
      if (action === "record-topic-session-complete") await recordCurrentTopicSession();
      if (action === "record-first-pass") {
        if (state.recordingFirstPass) return;
        state.recordingFirstPass = true;
        button.disabled = true;
        try {
          await recordCurrentFirstPass();
        } finally {
          state.recordingFirstPass = false;
          if (button.isConnected) button.disabled = false;
        }
      }
      if (action === "record-repair") {
        if (state.recordingRepair) return;
        state.recordingRepair = true;
        button.disabled = true;
        try {
          await recordCurrentRepair();
        } finally {
          state.recordingRepair = false;
          if (button.isConnected) button.disabled = false;
        }
      }
    } catch (error) {
      setStatus(error.message || "Scheduler could not complete that action.", true);
    }
  });

  el.topicFilterSearch?.addEventListener("input", () =>
    applyFilterSearch(el.topicIds, el.topicFilterSearch)
  );
  el.specificationFilterSearch?.addEventListener("input", () =>
    applyFilterSearch(el.specificationRefs, el.specificationFilterSearch)
  );

  el.topicAdd?.addEventListener("click", async () => {
    try { await addTopicFromForm(); }
    catch (error) { setStatus(error.message || "Topic could not be added.", true); }
  });

  el.subject?.addEventListener("change", async () => {
    state.selectedSubjectId = el.subject.value;
    if (state.latestPlan?.subjectId !== state.selectedSubjectId) {
      if (el.calendarView) el.calendarView.hidden = true;
      if (el.calendarEmpty) {
        const subject = state.subjects.find((item) => item.id === state.selectedSubjectId);
        el.calendarEmpty.hidden = false;
        el.calendarEmpty.textContent = subject
          ? "The " + (subject.name || subject.key) + " plan has not been built yet. Build a learning plan to see its sessions."
          : "Choose a subject and build a plan to see what NeuroNet recommends studying today and over the coming week.";
      }
    }
    renderPlanningFilters();
    renderTopicPanel();
    state.editingAssessmentId = null;
    if (el.assessmentTitle) el.assessmentTitle.value = "";
    if (el.assessmentDate) el.assessmentDate.value = "";
    if (el.assessmentNotes) el.assessmentNotes.value = "";
    if (el.assessmentTopics) el.assessmentTopics.selectedIndex = -1;
    renderAssessmentCalendar();
    try {
      await detectSavedPlanSourceChanges();
    } catch (error) {
      setStatus("Scheduler could not compare saved source watermarks: " + error.message, true);
    }
    renderReplanNotice();
  });
  el.activities?.addEventListener("change", async () => {
    try {
      await detectSavedPlanSourceChanges();
    } catch (error) {
      setStatus("Scheduler could not compare saved source watermarks: " + error.message, true);
    }
  });
  el.examMode?.addEventListener("change", async () => {
    try {
      await detectSavedPlanSourceChanges();
    } catch (error) {
      setStatus("Scheduler could not compare saved source watermarks: " + error.message, true);
    }
  });
  el.availabilitySaveTimeZone?.addEventListener("click", async () => {
    try {
      const current = state.schedulerAvailability || defaultSchedulerAvailability();
      await persistSchedulerAvailability({
        ...current,
        timeZone: el.availabilityTimeZone?.value || current.timeZone
      }, "Scheduler time zone saved.");
    } catch (error) {
      setStatus(error.message || "Could not save Scheduler time zone.", true);
    }
  });
  el.availabilityWindowAdd?.addEventListener("click", async () => {
    try {
      await addWeeklyAvailabilityWindow();
    } catch (error) {
      setStatus(error.message || "Could not add the availability window.", true);
    }
  });
  el.fixedEventAdd?.addEventListener("click", async () => {
    try {
      await addConfirmedFixedEvent();
    } catch (error) {
      setStatus(error.message || "Could not add the fixed event.", true);
    }
  });
  el.assessmentSave?.addEventListener("click", async () => {
    try {
      await saveAssessmentFromCalendar();
    } catch (error) {
      setStatus(error.message || "Could not save the assessment.", true);
    }
  });
  el.assessmentCancelEdit?.addEventListener("click", () => {
    state.editingAssessmentId = null;
    if (el.assessmentTitle) el.assessmentTitle.value = "";
    if (el.assessmentDate) el.assessmentDate.value = "";
    if (el.assessmentNotes) el.assessmentNotes.value = "";
    if (el.assessmentTopics) el.assessmentTopics.selectedIndex = -1;
    renderAssessmentCalendar();
  });
  el.assessmentList?.addEventListener("click", async (event) => {
    const button = event.target?.closest?.("button[data-assessment-action]");
    if (!button) return;
    const record = state.assessments.find((item) => item.id === button.dataset.assessmentId);
    if (!record) return;
    try {
      const action = button.dataset.assessmentAction;
      if (action === "edit") {
        state.editingAssessmentId = record.id;
        if (el.assessmentTitle) el.assessmentTitle.value = record.title;
        if (el.assessmentDate) el.assessmentDate.value = record.assessmentDate;
        if (el.assessmentNotes) el.assessmentNotes.value = record.notes || "";
        renderAssessmentCalendar();
      } else if (action === "complete") {
        await updateAssessmentStatus(record, "completed");
      } else if (action === "cancel") {
        await updateAssessmentStatus(record, "cancelled");
      }
    } catch (error) {
      setStatus(error.message || "Could not update the assessment.", true);
    }
  });
  el.readiness?.addEventListener("change", () => {
    const subjectId = String(el.subject?.value || state.selectedSubjectId || "");
    if (!subjectId || state.latestPlan?.subjectId !== subjectId) return;
    queueSchedulerReplanTrigger({
      policyVersion: SCHEDULER_REPLAN_TRIGGER_POLICY_VERSION,
      store: "scheduler-input",
      type: "manual-input-changed",
      reason: "Today's reported study readiness changed.",
      recordIds: ["daily-readiness"],
      remote: false,
      occurredAt: Date.now()
    });
  });
  el.planningControls?.addEventListener("toggle", () => renderSavedSessions());
  el.build?.addEventListener("click", async () => {
    try {
      await runPlanBuild();
    } catch (error) {
      setStatus(error.message || "Could not prepare the learning plan.", true);
    }
  });
  el.replanBuild?.addEventListener("click", async () => {
    try {
      await runPlanBuild();
    } catch (error) {
      setStatus(error.message || "Could not prepare an updated plan.", true);
    }
  });
  el.refresh?.addEventListener("click", async () => {
    try {
      await loadData();
      setStatus("Saved sessions refreshed.");
    } catch (error) {
      setStatus(error.message || "Could not refresh saved sessions.", true);
    }
  });
  el.export?.addEventListener("click", async () => {
    try {
      el.export.disabled = true;
      await exportDecisionTrace();
    } catch (error) {
      setStatus(error.message || "Could not export Scheduler decision history.", true);
    } finally {
      if (el.export) el.export.disabled = false;
    }
  });

  document.addEventListener("db-change", handleSchedulerDBChange);
  window.addEventListener("storage", handleSchedulerStorageChange);

  try {
    await loadData();
    if (context.sessionId && !explicitSessionSelectionRequested) {
      state.contextSessionApplied = true;
      await selectSession(context.sessionId);
    } else if (!context.sessionId) {
      const resumable = state.sessions.find((session) => ["active", "paused"].includes(session.status));
      if (resumable) await selectSession(resumable.id);
      else if (typeof isDemoWorkspaceActive === "function" && isDemoWorkspaceActive() &&
          state.topics.length && !state.sessions.some((session) =>
            String(session.context?.subjectId || "") === String(state.selectedSubjectId) &&
            session.items?.some((item) => item.activity === "topic")
          )) {
        await runPlanBuild();
      }
    }
  } catch (error) {
    setStatus(error.message || "Could not load Scheduler.", true);
  }

  if (typeof subscribeTimer === "function") {
    unsubscribeTimer = subscribeTimer(handleSchedulerTimerChange);
  }

  window.__neuronetSchedulerCleanup = () => {
    state.disposed = true;
    document.removeEventListener("db-change", handleSchedulerDBChange);
    window.removeEventListener("storage", handleSchedulerStorageChange);
    if (typeof unsubscribeTimer === "function") {
      unsubscribeTimer();
      unsubscribeTimer = null;
    }
    if (statusClearTimer) clearTimeout(statusClearTimer);
  };
}
