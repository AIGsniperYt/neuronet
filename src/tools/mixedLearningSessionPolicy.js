// Composition layer for one mixed learning session plan.
// Memory selection remains owned by the existing Memory policy. This module
// accepts its explainable candidates, adds scoped exam questions, then sends
// both activity types through the shared micro-session allocator.

import { resolveDailyStudyBudget, buildMicroSessionPlan } from "./microSessionPolicy.js";
import { buildExamQuestionCandidates } from "./examQuestionSelectionPolicy.js";
import {
  buildMemoryReviewCandidates,
  MEMORY_RETENTION_RISK_PRIORITY_POLICY_VERSION
} from "./memoryCandidatePolicy.js";
import { orderLearningCandidatesForCoverageBreadth } from "./learningCoverageBreadthPolicy.js";
import { resolveDailyWorkloadEnvelope } from "./dailyWorkloadEnvelopePolicy.js";
import { classifyEssentialWorkCandidates } from "./essentialWorkPolicy.js";
import { projectTodoEssentialWorkCandidates } from "./todoEssentialWorkloadPolicy.js";
import { projectCommitmentWorkload } from "./commitmentWorkloadPolicy.js";
import { toDateKey } from "./tasksModel.js";

function finitePositive(value) {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function finiteScore(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function normalizeMemoryCandidates(candidates = []) {
  if (!Array.isArray(candidates)) {
    throw new TypeError("memoryCandidates must be an array supplied by the Memory planner.");
  }
  const seen = new Set();
  const scheduled = [];
  const unestimated = [];

  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      throw new TypeError("Every Memory candidate must be an object.");
    }
    const sourceId = String(candidate.id || candidate.targetId || "").trim();
    if (!sourceId) {
      throw new TypeError("Every Memory candidate requires a stable id or targetId.");
    }
    if (seen.has(sourceId)) {
      throw new TypeError("Duplicate Memory candidate ID: " + sourceId);
    }
    seen.add(sourceId);

    const id = "memory:" + sourceId;
    const kind = String(candidate.kind || candidate.target?.kind || "memory-item");
    const estimate = finitePositive(candidate.estimatedDurationMs);
    const normalized = {
      ...candidate,
      id,
      sourceId,
      activity: "memory",
      kind,
      priorityScore: finiteScore(candidate.priorityScore),
      selectionReason: String(candidate.selectionReason || "Selected by the existing Memory planner.")
    };

    if (estimate === null) {
      unestimated.push({
        id,
        sourceId,
        activity: "memory",
        kind,
        reason: "duration-estimate-unavailable",
        priorityScore: normalized.priorityScore,
        reasons: Array.isArray(normalized.reasons) ? normalized.reasons.map((reason) => ({ ...reason })) : [],
        decisionInputs: normalized.decisionInputs && typeof normalized.decisionInputs === "object"
          ? JSON.parse(JSON.stringify(normalized.decisionInputs))
          : null,
        futureObligation: normalized.futureObligation === true,
        futureObligationSources: [...(normalized.futureObligationSources || [])],
        importance: normalized.importance ?? null,
        reviewCount: normalized.reviewCount ?? null,
        lastReviewAt: normalized.lastReviewAt ?? null,
        dueAt: normalized.dueAt ?? null,
        reviewDueAt: normalized.reviewDueAt ?? null,
        assessmentDate: normalized.assessmentDate ?? null,
        deadlineAt: normalized.deadlineAt ?? null,
        deadlineDate: normalized.deadlineDate ?? null,
        essential: normalized.essential === true,
        essentialOverride: normalized.essentialOverride ?? null,
        selectionReason: normalized.selectionReason
      });
    } else {
      normalized.estimatedDurationMs = estimate;
      scheduled.push(normalized);
    }
  }

  return { scheduled, unestimated };
}

function mergeMemoryCandidateSets(base, additional) {
  const scheduled = new Map(base.scheduled.map((item) => [item.id, { ...item }]));
  const unestimated = new Map(base.unestimated.map((item) => [item.id, { ...item }]));

  for (const item of additional.scheduled) {
    const current = scheduled.get(item.id);
    if (current) {
      const sources = new Set([
        ...(current.futureObligationSources || []),
        ...(item.futureObligationSources || [])
      ]);
      const previousReason = current.selectionReason;
      const previousDuration = current.estimatedDurationMs;
      const previousPriority = finiteScore(current.priorityScore);
      const previousFuture = current.futureObligation === true;
      Object.assign(current, item, {
        id: current.id,
        sourceId: current.sourceId,
        estimatedDurationMs: previousDuration || item.estimatedDurationMs,
        priorityScore: Math.max(previousPriority, finiteScore(item.priorityScore)),
        futureObligation: previousFuture || item.futureObligation === true,
        futureObligationSources: [...sources],
        selectionReason: [previousReason, item.selectionReason].filter(Boolean).join(" · ")
      });
      unestimated.delete(item.id);
      continue;
    }
    const waiting = unestimated.get(item.id);
    if (waiting) {
      scheduled.set(item.id, {
        ...waiting,
        ...item,
        futureObligation: waiting.futureObligation === true || item.futureObligation === true,
        futureObligationSources: [...new Set([
          ...(waiting.futureObligationSources || []),
          ...(item.futureObligationSources || [])
        ])],
        selectionReason: [waiting.selectionReason, item.selectionReason].filter(Boolean).join(" · ")
      });
      unestimated.delete(item.id);
    } else {
      scheduled.set(item.id, { ...item });
    }
  }

  for (const item of additional.unestimated) {
    if (scheduled.has(item.id)) {
      const current = scheduled.get(item.id);
      current.futureObligation = current.futureObligation === true || item.futureObligation === true;
      current.futureObligationSources = [...new Set([
        ...(current.futureObligationSources || []),
        ...(item.futureObligationSources || [])
      ])];
      current.selectionReason = [current.selectionReason, item.selectionReason].filter(Boolean).join(" · ");
      continue;
    }
    const current = unestimated.get(item.id);
    if (current) {
      Object.assign(current, item, {
        futureObligation: current.futureObligation === true || item.futureObligation === true,
        futureObligationSources: [...new Set([
          ...(current.futureObligationSources || []),
          ...(item.futureObligationSources || [])
        ])],
        selectionReason: [current.selectionReason, item.selectionReason].filter(Boolean).join(" · ")
      });
    } else {
      unestimated.set(item.id, { ...item });
    }
  }

  return {
    scheduled: [...scheduled.values()],
    unestimated: [...unestimated.values()]
  };
}

/**
 * The Memory S/D/U priority and Exam Question weighted score have different
 * native units. Comparing their raw numbers would make the larger numeric
 * scale win for accidental reasons.
 *
 * Convert each activity's native scores to within-activity percentile ranks,
 * then apply a small, explicit provisional strategic preference to exam
 * practice. This preserves each source policy's ordering, avoids hard modality
 * quotas, and makes the only cross-domain adjustment inspectable/calibratable.
 */
export function harmonizeMixedActivityPriorities(candidates = [], {
  examFocusBonus = 0.08,
  futureObligationBonus = 0.18
} = {}) {
  if (!Array.isArray(candidates)) throw new TypeError("candidates must be an array.");
  const bonusNumber = Number(examFocusBonus);
  if (!Number.isFinite(bonusNumber) || bonusNumber < 0 || bonusNumber > 0.25) {
    throw new TypeError("examFocusBonus must be between 0 and 0.25.");
  }
  const obligationBonus = Number(futureObligationBonus);
  if (!Number.isFinite(obligationBonus) || obligationBonus < 0 || obligationBonus > 0.4) {
    throw new TypeError("futureObligationBonus must be between 0 and 0.4.");
  }

  const groups = new Map();
  for (const candidate of candidates) {
    const activity = String(candidate?.activity || "");
    if (!["memory", "exam-question"].includes(activity)) {
      throw new TypeError("Mixed candidates require a supported activity.");
    }
    if (!groups.has(activity)) groups.set(activity, []);
    groups.get(activity).push(candidate);
  }

  const percentileById = new Map();
  for (const group of groups.values()) {
    const ordered = group.slice().sort((a, b) =>
      finiteScore(a.priorityScore) - finiteScore(b.priorityScore) ||
      String(a.id).localeCompare(String(b.id))
    );
    let start = 0;
    while (start < ordered.length) {
      let end = start + 1;
      const score = finiteScore(ordered[start].priorityScore);
      while (end < ordered.length && finiteScore(ordered[end].priorityScore) === score) end += 1;
      const rank = ordered.length <= 1
        ? 0.5
        : ((start + end - 1) / 2) / (ordered.length - 1);
      for (let index = start; index < end; index += 1) {
        percentileById.set(ordered[index].id, rank);
      }
      start = end;
    }
  }

  return candidates.map((candidate) => {
    const nativePriorityScore = finiteScore(candidate.priorityScore);
    const relativePriority = percentileById.get(candidate.id) ?? 0.5;
    const strategicAdjustment = candidate.activity === "exam-question" ? bonusNumber : 0;
    const futureObligationAdjustment = candidate.futureObligation === true ? obligationBonus : 0;
    const priorityScore = relativePriority + strategicAdjustment + futureObligationAdjustment;
    const adjustmentText = [
      strategicAdjustment > 0
        ? "Exam-practice strategic preference +" + strategicAdjustment.toFixed(2)
        : null,
      futureObligationAdjustment > 0
        ? "Future-obligation priority +" + futureObligationAdjustment.toFixed(2)
        : null
    ].filter(Boolean).join("; ") || "No cross-activity strategic adjustment";
    return {
      ...candidate,
      nativePriorityScore,
      relativePriority,
      strategicAdjustment,
      futureObligationAdjustment,
      priorityScore,
      decisionInputs: {
        ...(candidate.decisionInputs && typeof candidate.decisionInputs === "object"
          ? candidate.decisionInputs
          : {}),
        crossActivity: {
          method: "within-activity-percentile",
          nativePriorityScore,
          relativePriority,
          examFocusBonus: strategicAdjustment,
          futureObligationBonus: futureObligationAdjustment,
          finalPriorityScore: priorityScore
        }
      },
      selectionReason: [
        candidate.selectionReason,
        "Cross-activity rank " + relativePriority.toFixed(2) + "; " + adjustmentText
      ].filter(Boolean).join(" · ")
    };
  });
}

function classifyExamCandidates(candidates) {
  const scheduled = [];
  const unestimated = [];
  for (const candidate of candidates) {
    const estimate = finitePositive(candidate.estimatedDurationMs);
    if (estimate === null) {
      unestimated.push({
        id: candidate.id,
        sourceId: candidate.questionId,
        activity: "exam-question",
        kind: "exam-question",
        reason: "duration-estimate-unavailable",
        priorityScore: candidate.priorityScore,
        reasons: Array.isArray(candidate.reasons) ? candidate.reasons.map((reason) => ({ ...reason })) : [],
        decisionInputs: candidate.decisionInputs && typeof candidate.decisionInputs === "object"
          ? JSON.parse(JSON.stringify(candidate.decisionInputs))
          : null,
        futureObligation: candidate.futureObligation === true,
        importance: candidate.importance ?? null,
        assessmentDate: candidate.assessmentDate ?? null,
        deadlineAt: candidate.deadlineAt ?? null,
        deadlineDate: candidate.deadlineDate ?? null,
        essential: candidate.essential === true,
        essentialOverride: candidate.essentialOverride ?? null,
        selectionReason: candidate.selectionReason
      });
      continue;
    }
    scheduled.push({
      ...candidate,
      activity: "exam-question",
      estimatedDurationMs: estimate
    });
  }
  return { scheduled, unestimated };
}


function orderCandidatesByTopicCoverage(candidates) {
  const result = orderLearningCandidatesForCoverageBreadth(candidates.map((candidate) => ({
    candidate,
    priorityScore: Math.max(0, finiteScore(candidate.priorityScore)),
    coverageGroups: (candidate.coverageTopicIds || []).map((id) => "topic:" + String(id))
  })));
  return {
    candidates: result.ordered.map((entry, index) => ({
      ...entry.candidate,
      priorityScore: entry.adjustedPriorityScore,
      decisionOrder: index,
      decisionInputs: {
        ...(entry.candidate.decisionInputs && typeof entry.candidate.decisionInputs === "object"
          ? entry.candidate.decisionInputs : {}),
        topicCoverage: { ...entry.coverageBreadth, groups: [...entry.coverageBreadth.groups] }
      },
      selectionReason: [
        entry.candidate.selectionReason,
        entry.coverageBreadth.factor < 1
          ? "Topic coverage reduced repeated discretionary priority by a factor of " + entry.coverageBreadth.factor.toFixed(3) + "."
          : null
      ].filter(Boolean).join(" · ")
    })),
    summary: result.summary
  };
}

/**
 * Compose caller-selected Memory candidates and scoped exam-question
 * candidates into one finite micro-session plan.
 *
 * This function deliberately does not select Memory items itself, alter SRS
 * state, or make up missing per-item duration estimates. Unestimated items
 * are returned explicitly for later timing calibration.
 */
export function buildMixedLearningSessionPlan({
  memoryCandidates = null,
  memoryCards = [],
  memoryAnalyses = [],
  memoryUserProfile = {},
  memoryEtaHistory = [],
  memoryDurationEstimateByItemId = {},
  memoryEvidence = [],
  memoryRetentionCalibrationStates = null,
  // Keep experimental forecast-derived priority disabled in live Scheduler plans.
  memoryRetentionRiskWeight = 0,
  memoryIncludeRetentionForecast = false,
  memoryRetentionPredictorOptions = {},
  additionalMemoryCandidates = [],
  allMemoryCards = null,
  allMemoryAnalyses = null,
  questions = [],
  attempts = [],
  examScope = {},
  examMode = "mixed",
  dueAtByQuestion = {},
  preferredQuestionIds = [],
  futureObligationQuestionIds = [],
  examWeights,
  examThresholds,
  durationEstimateByQuestionId = {},
  selfReportedAvailableMs = null,
  historicalDailySamples = [],
  minHistoryDays = 4,
  stretchRatio = 0.2,
  sessionTargetMs,
  maxContinuousStudyMs = null,
  recoveryBreakMs = null,
  maxItemsPerSession = Infinity,
  examFocusBonus = 0.08,
  futureObligationBonus = 0.18,
  dailyWorkloadReadiness = "unknown",
  timeZone = null,
  allowOptionalStretch = true,
  includeOptionalStretch = false,
  dailyWorkloadEnvelopeSettings,
  todoTasks = [],
  commitmentOccurrences = [],
  todayKey = "",
  now = Date.now()
} = {}) {
  const memorySelection = memoryCandidates == null
    ? buildMemoryReviewCandidates({
        cards: memoryCards,
        analyses: memoryAnalyses,
        now,
        userProfile: memoryUserProfile,
        etaHistory: memoryEtaHistory,
        durationEstimateByItemId: memoryDurationEstimateByItemId,
        evidence: memoryEvidence,
        retentionCalibrationStates: memoryRetentionCalibrationStates,
        retentionRiskWeight: memoryRetentionRiskWeight,
        includeRetentionForecast: memoryIncludeRetentionForecast,
        retentionPredictorOptions: memoryRetentionPredictorOptions
      })
    : null;
  const selectedMemoryCandidates = memoryCandidates == null
    ? memorySelection.candidates
    : memoryCandidates;
  const baseMemory = normalizeMemoryCandidates(selectedMemoryCandidates);
  const additionalMemory = normalizeMemoryCandidates(additionalMemoryCandidates);
  let memory = mergeMemoryCandidateSets(baseMemory, additionalMemory);
  if (!Array.isArray(questions)) {
    throw new TypeError("questions must be an array.");
  }
  let examCandidates = questions.length
    ? buildExamQuestionCandidates({
        questions, attempts, scope: examScope, mode: examMode, dueAtByQuestion,
        preferredQuestionIds, futureObligationQuestionIds, weights: examWeights,
        thresholds: examThresholds, durationEstimateByQuestionId, now
      })
    : [];
  const topicIdsByQuestionId = new Map(questions.map((question) => [
    String(question.id),
    [...new Set([
      ...(question.context?.topicIds || []),
      ...(Array.isArray(question.parts) ? question.parts.flatMap((part) => part.topicIds || []) : [])
    ].map(String).map((id) => id.trim()).filter(Boolean))]
  ]));
  examCandidates = examCandidates.map((candidate) => ({
    ...candidate,
    coverageTopicIds: topicIdsByQuestionId.get(String(candidate.questionId || candidate.sourceId || candidate.id).replace(/^exam-question:/, "")) || []
  }));
  const exam = classifyExamCandidates(examCandidates);

  const capacityBudget = resolveDailyStudyBudget({
    selfReportedAvailableMs,
    historicalDailySamples,
    minHistoryDays,
    stretchRatio
  });
  if (finitePositive(capacityBudget.suggestedStudyMs) === null) {
    throw new TypeError("A positive self-reported or historically grounded daily study budget is required.");
  }
  if (finitePositive(sessionTargetMs) === null) {
    throw new TypeError("A positive sessionTargetMs is required.");
  }

  const unrankedCandidates = [...memory.scheduled, ...exam.scheduled];
  const harmonizedCandidates = harmonizeMixedActivityPriorities(unrankedCandidates, { examFocusBonus, futureObligationBonus });
  const todoEssentialWorkload = projectTodoEssentialWorkCandidates(todoTasks);
  const commitmentWorkload = projectCommitmentWorkload({
    occurrences: commitmentOccurrences,
    todayKey: todayKey || toDateKey(now)
  });
  const rawUnestimatedCandidates = [
    ...memory.unestimated,
    ...exam.unestimated,
    ...todoEssentialWorkload.candidates,
    ...commitmentWorkload.dueToday
  ];
  const essentialClassification = classifyEssentialWorkCandidates(
    [...harmonizedCandidates, ...rawUnestimatedCandidates],
    { now, timeZone }
  );
  const classifiedCandidates = essentialClassification.candidates.slice(0, harmonizedCandidates.length);
  const classifiedUnestimatedCandidates = essentialClassification.candidates.slice(harmonizedCandidates.length);
  const workloadEnvelope = resolveDailyWorkloadEnvelope({
    capacityBudget,
    candidates: classifiedCandidates,
    unestimatedCandidates: classifiedUnestimatedCandidates,
    readiness: dailyWorkloadReadiness,
    allowOptionalStretch,
    settings: dailyWorkloadEnvelopeSettings
  });
  // Stretch is opt-in. A request is honoured only when the envelope's
  // evidence, readiness, useful-demand and hard-availability gates all pass.
  const optionalStretchSelected = includeOptionalStretch === true &&
    workloadEnvelope.optionalStretchAvailable === true &&
    workloadEnvelope.optionalStretchMs > 0;
  const selectedWorkloadBand = optionalStretchSelected ? "optional-stretch" : "recommended";
  const selectedWorkloadTargetMs = optionalStretchSelected
    ? workloadEnvelope.optionalStretchTargetMs
    : workloadEnvelope.recommendedTargetMs;
  const budget = {
    ...capacityBudget,
    capacitySuggestedStudyMs: capacityBudget.suggestedStudyMs,
    suggestedStudyMs: selectedWorkloadTargetMs
  };
  const ordering = orderCandidatesByTopicCoverage(classifiedCandidates);
  const candidates = ordering.candidates;
  const plan = buildMicroSessionPlan({
    candidates,
    dailyStudyBudgetMs: selectedWorkloadTargetMs,
    sessionTargetMs,
    maxContinuousStudyMs,
    recoveryBreakMs,
    maxItemsPerSession
  });

  const scheduledRows = plan.sessions.flatMap((session) => session.items);
  const scheduledByActivity = scheduledRows.reduce((counts, item) => {
    const activity = item.id.startsWith("exam-question:") ? "exam-question" : "memory";
    counts[activity] = (counts[activity] || 0) + 1;
    return counts;
  }, { memory: 0, "exam-question": 0 });

  return {
    policyVersion: 8,
    priorityResolution: {
      version: 2,
      method: "within-activity-percentile-with-topic-coverage",
      fallbackMethod: "within-activity-percentile",
      examFocusBonus,
      futureObligationBonus,
      note: "Native Memory and Exam Question priorities are normalised across activities; explicit Topic associations then provide diminishing-returns coverage balancing. Essential, learner-selected and carried-forward work is protected.",
      topicCoveragePolicyVersion: ordering.summary.policyVersion,
      topicCoverageSummary: ordering.summary,
      memoryRetentionRiskPolicyVersion: MEMORY_RETENTION_RISK_PRIORITY_POLICY_VERSION,
      memoryRetentionRiskWeight,
      retentionForecastCandidateCount: memorySelection?.counts?.retentionForecastCandidates ?? 0,
      retentionAdjustedCandidateCount: memorySelection?.counts?.retentionAdjustedCandidates ?? 0,
      dailyWorkloadEnvelopePolicyVersion: workloadEnvelope.policyVersion,
      essentialWorkPolicyVersion: essentialClassification.policy.policyVersion,
      todoEssentialWorkloadPolicyVersion: todoEssentialWorkload.policyVersion,
      todoEssentialSignalsAffectWorkloadFloor: todoEssentialWorkload.candidateCount > 0,
      todoEssentialSignalsAffectTimedPlacement: false,
      commitmentWorkloadPolicyVersion: commitmentWorkload.policyVersion,
      commitmentDueTodayAffectsEssentialFloor: commitmentWorkload.dueTodayCount > 0,
      commitmentDueTodayAffectsTimedPlacement: false,
      futureCommitmentsAffectEssentialFloor: false,
      essentialClassificationAffectsWorkloadFloor: true,
      optionalStretchAffectsScheduling: optionalStretchSelected,
      optionalStretchSelected
    },
    essentialWorkPolicy: essentialClassification.policy,
    todoEssentialWorkload,
    commitmentWorkload,
    workloadEnvelope,
    selectedWorkloadBand,
    selectedWorkloadTargetMs,
    optionalStretchSelected,
    budget,
    memorySelection: memorySelection?.counts || null,
    sessions: plan.sessions,
    breaks: plan.breaks,
    deferred: plan.deferred,
    unestimated: classifiedUnestimatedCandidates,
    candidateCounts: {
      memory: selectedMemoryCandidates.length,
      examQuestions: examCandidates.length,
      scheduled: candidates.length,
      unestimated: classifiedUnestimatedCandidates.length,
      todoEssentialSignals: todoEssentialWorkload.candidateCount,
      todoEssentialUnestimated: classifiedUnestimatedCandidates.filter((item) =>
        item.activity === "todo-task" && item.essential === true
      ).length,
      commitmentOccurrencesDueToday: commitmentWorkload.dueTodayCount,
      commitmentOccurrencesCompletedToday: commitmentWorkload.completedTodayCount,
      commitmentOccurrencesSkippedToday: commitmentWorkload.skippedTodayCount,
      commitmentOccurrencesUpcoming: commitmentWorkload.upcomingCount,
      deferred: plan.deferredItemCount,
      scheduledItems: plan.scheduledItemCount,
      essential: essentialClassification.policy.counts.essential,
      discretionary: essentialClassification.policy.counts.discretionary,
      essentialUnestimated: classifiedUnestimatedCandidates.filter((item) => item.essential === true).length,
      futureObligations: [...memory.scheduled, ...memory.unestimated]
        .filter((item) => item.futureObligation === true).length +
        examCandidates.filter((item) => item.futureObligation === true).length,
    },
    scheduledByActivity,
    estimatedStudyMs: plan.estimatedStudyMs,
    dailyStudyBudgetMs: plan.dailyStudyBudgetMs,
    sessionTargetMs: plan.sessionTargetMs
  };
}
