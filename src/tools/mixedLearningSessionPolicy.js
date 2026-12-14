// Composition layer for one mixed learning session plan.
// Memory selection remains owned by the existing Memory policy. This module
// accepts its explainable candidates, adds scoped exam questions, then sends
// both activity types through the shared micro-session allocator.

import { resolveDailyStudyBudget, buildMicroSessionPlan } from "./microSessionPolicy.js";
import { buildExamQuestionCandidates } from "./examQuestionSelectionPolicy.js";
import { buildMemoryReviewCandidates } from "./memoryCandidatePolicy.js";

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
        selectionReason: normalized.selectionReason
      });
    } else {
      normalized.estimatedDurationMs = estimate;
      scheduled.push(normalized);
    }
  }

  return { scheduled, unestimated };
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
  questions = [],
  attempts = [],
  examScope = {},
  examMode = "mixed",
  dueAtByQuestion = {},
  preferredQuestionIds = [],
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
  now = Date.now()
} = {}) {
  const memorySelection = memoryCandidates == null
    ? buildMemoryReviewCandidates({
        cards: memoryCards,
        analyses: memoryAnalyses,
        now,
        userProfile: memoryUserProfile,
        etaHistory: memoryEtaHistory,
        durationEstimateByItemId: memoryDurationEstimateByItemId
      })
    : null;
  const selectedMemoryCandidates = memoryCandidates == null
    ? memorySelection.candidates
    : memoryCandidates;
  const memory = normalizeMemoryCandidates(selectedMemoryCandidates);
  if (!Array.isArray(questions)) {
    throw new TypeError("questions must be an array.");
  }
  const examCandidates = questions.length
    ? buildExamQuestionCandidates({
        questions,
        attempts,
        scope: examScope,
        mode: examMode,
        dueAtByQuestion,
        preferredQuestionIds,
        weights: examWeights,
        thresholds: examThresholds,
        durationEstimateByQuestionId,
        now
      })
    : [];
  const exam = classifyExamCandidates(examCandidates);

  const budget = resolveDailyStudyBudget({
    selfReportedAvailableMs,
    historicalDailySamples,
    minHistoryDays,
    stretchRatio
  });
  if (finitePositive(budget.suggestedStudyMs) === null) {
    throw new TypeError("A positive self-reported or historically grounded daily study budget is required.");
  }
  if (finitePositive(sessionTargetMs) === null) {
    throw new TypeError("A positive sessionTargetMs is required.");
  }

  const candidates = [...memory.scheduled, ...exam.scheduled];
  const plan = buildMicroSessionPlan({
    candidates,
    dailyStudyBudgetMs: budget.suggestedStudyMs,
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
    policyVersion: 1,
    budget,
    memorySelection: memorySelection?.counts || null,
    sessions: plan.sessions,
    breaks: plan.breaks,
    deferred: plan.deferred,
    unestimated: [...memory.unestimated, ...exam.unestimated],
    candidateCounts: {
      memory: selectedMemoryCandidates.length,
      examQuestions: examCandidates.length,
      scheduled: candidates.length,
      unestimated: memory.unestimated.length + exam.unestimated.length,
      deferred: plan.deferredItemCount,
      scheduledItems: plan.scheduledItemCount
    },
    scheduledByActivity,
    estimatedStudyMs: plan.estimatedStudyMs,
    dailyStudyBudgetMs: plan.dailyStudyBudgetMs,
    sessionTargetMs: plan.sessionTargetMs
  };
}
