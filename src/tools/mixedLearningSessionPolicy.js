// Composition layer for one mixed learning session plan.
// Memory selection remains owned by the existing Memory policy. This module
// accepts its explainable candidates, adds scoped exam questions, then sends
// both activity types through the shared micro-session allocator.

import { resolveDailyStudyBudget, buildMicroSessionPlan } from "./microSessionPolicy.js";
import { buildExamQuestionCandidates } from "./examQuestionSelectionPolicy.js";
import { buildMemoryReviewCandidates } from "./memoryCandidatePolicy.js";
import { resolveLearningTargetPriorities } from "./learningTargetPriorityPolicy.js";
import { projectLearningTargetEvidence } from "./learningTargetEvidence.js";
import { assessLearningTargetLifecycle } from "./learningTargetLifecyclePolicy.js";
import { resolveDailyWorkloadEnvelope } from "./dailyWorkloadEnvelopePolicy.js";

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

function targetPracticeCandidate(candidate, activity, now) {
  const dueAt = candidate.dueAt ?? candidate.decisionInputs?.dueAt ?? null;
  const isDue = candidate.isDue === true ||
    (dueAt != null && Number(dueAt) <= now);
  if (activity === "exam-question") {
    const questionId = String(candidate.questionId || candidate.sourceId || "")
      .trim();
    const version = Number(candidate.questionVersion);
    if (!questionId) return null;
    return {
      id: candidate.id,
      practiceItem: {
        kind: "exam-question",
        id: questionId,
        ...(Number.isSafeInteger(version) && version > 0 ? { contentVersion: version } : {})
      },
      dueAt,
      isDue,
      futureObligation: candidate.futureObligation === true,
      userSelected: candidate.userSelected === true || candidate.decisionInputs?.learnerSelected === true,
      selectionReason: candidate.selectionReason || null,
      priorityScore: Number.isFinite(candidate.priorityScore) ? candidate.priorityScore : null,
      sourceDecision: candidate.sourceDecision || candidate.decisionInputs || null
    };
  }

  const explicit = candidate.practiceItem;
  if (explicit && typeof explicit === "object") {
    return {
      id: candidate.id,
      practiceItem: explicit,
      dueAt,
      isDue,
      futureObligation: candidate.futureObligation === true,
      userSelected: candidate.userSelected === true || candidate.decisionInputs?.learnerSelected === true,
      selectionReason: candidate.selectionReason || null,
      priorityScore: Number.isFinite(candidate.priorityScore) ? candidate.priorityScore : null,
      sourceDecision: candidate.sourceDecision || candidate.decisionInputs || null
    };
  }

  const sourceId = String(candidate.sourceId || candidate.id || "")
    .replace(/^memory:/, "").trim();
  const kindMap = {
    flashcard: "memory-card",
    card: "memory-card",
    "memory-card": "memory-card",
    analysis: "memory-analysis",
    "memory-analysis": "memory-analysis",
    quote: "memory-quote",
    "memory-quote": "memory-quote"
  };
  const practiceKind = kindMap[String(candidate.kind || "")];
  if (!sourceId || !practiceKind) return null;
  return {
    id: candidate.id,
    practiceItem: { kind: practiceKind, id: sourceId },
    dueAt,
    isDue,
    futureObligation: candidate.futureObligation === true,
    userSelected: candidate.userSelected === true || candidate.decisionInputs?.learnerSelected === true,
    selectionReason: candidate.selectionReason || null,
    priorityScore: Number.isFinite(candidate.priorityScore) ? candidate.priorityScore : null,
    sourceDecision: candidate.sourceDecision || candidate.decisionInputs || null
  };
}

function buildTargetPriorityShadow({
  targets,
  links,
  memoryCandidates,
  examCandidates,
  memoryEvidence,
  examEvidence,
  suppliedProjection,
  lifecycleProfilesByTargetId = null,
  now,
  weights,
  thresholds
}) {
  if (!targets.length) return null;
  const practiceCandidates = [
    ...memoryCandidates.map((candidate) => targetPracticeCandidate(candidate, "memory", now)),
    ...examCandidates.map((candidate) => targetPracticeCandidate(candidate, "exam-question", now))
  ].filter(Boolean);

  const evidenceProjection = suppliedProjection || projectLearningTargetEvidence({
    targets,
    links,
    memoryEvidence,
    examEvidence
  });
  const result = resolveLearningTargetPriorities({
    targets,
    links,
    evidenceProjection,
    practiceCandidates,
    lifecycleProfilesByTargetId,
    now,
    weights,
    thresholds
  });
  return {
    ...result,
    executionMode: "shadow",
    affectsSessionOrdering: false,
    candidateCount: practiceCandidates.length,
    note: "This target/action policy is diagnostic only. Existing Memory/exam selection and cross-activity ordering still determine this session until shadow comparisons are evaluated and the replacement is deliberately activated."
  };
}

function buildTargetLifecycleShadow({
  targets,
  links,
  suppliedProjection,
  reactivationSignals,
  now,
  thresholds
}) {
  if (!targets.length) return null;
  const evidenceProjection = suppliedProjection || projectLearningTargetEvidence({
    targets,
    links,
    memoryEvidence: [],
    examEvidence: []
  });
  const result = assessLearningTargetLifecycle({
    targets,
    links,
    evidenceProjection,
    reactivationSignals,
    now,
    thresholds
  });
  return {
    policyVersion: result.policyVersion,
    executionMode: "shadow",
    affectsLiveScheduling: false,
    thresholds: { ...result.thresholds },
    targetCount: result.targetCount,
    reactivationTargetCount: result.reactivationTargetCount,
    rejectedSignalCount: result.rejectedSignalCount,
    rejectedSignals: result.rejectedSignals.map((signal) => ({ ...signal })),
    profiles: result.results.map((profile) => ({
      targetId: profile.targetId,
      subjectId: profile.subjectId,
      title: profile.title,
      phase: profile.phase,
      phaseReason: profile.phaseReason,
      dimensions: [...profile.dimensions],
      dimensionProfiles: JSON.parse(JSON.stringify(profile.dimensionProfiles)),
      reactivation: JSON.parse(JSON.stringify(profile.reactivation))
    })),
    note: "Lifecycle phases and reactivation are diagnostic only. They preserve the evidence-based phase beneath any temporary reactivation flag and do not change live scheduling or SRS."
  };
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
  memoryEvidence = [],
  additionalMemoryCandidates = [],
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
  learningTargets = [],
  learningTargetLinks = [],
  learningTargetEvidenceProjection = null,
  learningTargetPriorityWeights,
  learningTargetPriorityThresholds,
  learningTargetReactivationSignals = [],
  learningTargetLifecycleThresholds,
  dailyWorkloadReadiness = "unknown",
  allowOptionalStretch = true,
  dailyWorkloadEnvelopeSettings,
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
        evidence: memoryEvidence
      })
    : null;
  const selectedMemoryCandidates = memoryCandidates == null
    ? memorySelection.candidates
    : memoryCandidates;
  const baseMemory = normalizeMemoryCandidates(selectedMemoryCandidates);
  const additionalMemory = normalizeMemoryCandidates(additionalMemoryCandidates);
  const memory = mergeMemoryCandidateSets(baseMemory, additionalMemory);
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
        futureObligationQuestionIds,
        weights: examWeights,
        thresholds: examThresholds,
        durationEstimateByQuestionId,
        now
      })
    : [];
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
  const candidates = harmonizeMixedActivityPriorities(unrankedCandidates, { examFocusBonus, futureObligationBonus });
  const workloadEnvelope = resolveDailyWorkloadEnvelope({
    capacityBudget,
    candidates,
    unestimatedCandidates: [...memory.unestimated, ...exam.unestimated],
    readiness: dailyWorkloadReadiness,
    allowOptionalStretch,
    settings: dailyWorkloadEnvelopeSettings
  });
  // The normal plan uses the recommended target. Optional stretch is recorded
  // separately and is never added to the schedule without a learner choice.
  const budget = {
    ...capacityBudget,
    capacitySuggestedStudyMs: capacityBudget.suggestedStudyMs,
    suggestedStudyMs: workloadEnvelope.recommendedTargetMs
  };
  const targetEvidenceProjection = learningTargets.length
    ? (learningTargetEvidenceProjection || projectLearningTargetEvidence({
        targets: learningTargets,
        links: learningTargetLinks,
        memoryEvidence,
        examEvidence: attempts
      }))
    : null;
  const targetLifecycleShadow = buildTargetLifecycleShadow({
    targets: learningTargets,
    links: learningTargetLinks,
    suppliedProjection: targetEvidenceProjection,
    reactivationSignals: learningTargetReactivationSignals,
    now,
    thresholds: learningTargetLifecycleThresholds
  });
  const lifecycleProfilesByTargetId = targetLifecycleShadow
    ? new Map(targetLifecycleShadow.profiles.map((profile) => [profile.targetId, profile]))
    : null;
  const targetPriorityShadow = buildTargetPriorityShadow({
    targets: learningTargets,
    links: learningTargetLinks,
    memoryCandidates: memory.scheduled,
    examCandidates: exam.scheduled,
    memoryEvidence,
    examEvidence: attempts,
    suppliedProjection: targetEvidenceProjection,
    lifecycleProfilesByTargetId,
    now,
    weights: learningTargetPriorityWeights,
    thresholds: learningTargetPriorityThresholds
  });
  const plan = buildMicroSessionPlan({
    candidates,
    dailyStudyBudgetMs: workloadEnvelope.recommendedTargetMs,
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
    policyVersion: 2,
    priorityResolution: {
      version: 1,
      method: "within-activity-percentile",
      examFocusBonus,
      futureObligationBonus,
      note: "Native policy scores are retained separately; modality ranking uses relative priority plus explicit provisional exam and unresolved-obligation adjustments. Shared target/action ranking is currently a shadow diagnostic and does not alter this plan.",
      targetAwareShadowPolicyVersion: targetPriorityShadow?.policyVersion ?? null,
      targetAwareShadowAffectsOrdering: false,
      targetLifecyclePolicyVersion: targetLifecycleShadow?.policyVersion ?? null,
      targetLifecycleAffectsScheduling: false,
      dailyWorkloadEnvelopePolicyVersion: workloadEnvelope.policyVersion,
      optionalStretchAffectsScheduling: false
    },
    targetPriorityShadow,
    targetLifecycleShadow,
    workloadEnvelope,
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
      scheduledItems: plan.scheduledItemCount,
      futureObligations: [...memory.scheduled, ...memory.unestimated]
        .filter((item) => item.futureObligation === true).length +
        examCandidates.filter((item) => item.futureObligation === true).length
    },
    scheduledByActivity,
    estimatedStudyMs: plan.estimatedStudyMs,
    dailyStudyBudgetMs: plan.dailyStudyBudgetMs,
    sessionTargetMs: plan.sessionTargetMs
  };
}
