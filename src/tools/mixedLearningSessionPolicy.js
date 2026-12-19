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
import { estimateCardsMs } from "./sessionEta.js";
import { resolveLearningTargetPriorities } from "./learningTargetPriorityPolicy.js";
import { orderLearningCandidatesForCoverageBreadth } from "./learningCoverageBreadthPolicy.js";
import { projectLearningTargetEvidence } from "./learningTargetEvidence.js";
import { indexLearningTargets, getLinksForPracticeItem } from "./learningTargetModel.js";
import { indexLearningTargetPrerequisites, evaluateLearningTargetPrerequisites } from "./learningTargetPrerequisitePolicy.js";
import { assessLearningTargetLifecycle } from "./learningTargetLifecyclePolicy.js";
import { buildLearningTargetReactivationObligations } from "./learningTargetObligationPolicy.js";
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
      coverageTopicIds: Array.isArray(candidate.coverageTopicIds)
        ? [...new Set(candidate.coverageTopicIds.map(String).map((value) => value.trim()).filter(Boolean))].sort()
        : [],
      practiceItem: {
        kind: "exam-question",
        id: questionId,
        ...(Number.isSafeInteger(version) && version > 0 ? { contentVersion: version } : {})
      },
      dueAt,
      isDue,
      futureObligation: candidate.futureObligation === true,
        reactivationObligations: Array.isArray(candidate.reactivationObligations)
          ? JSON.parse(JSON.stringify(candidate.reactivationObligations))
          : [],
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
      coverageTopicIds: Array.isArray(candidate.coverageTopicIds)
        ? [...new Set(candidate.coverageTopicIds.map(String).map((value) => value.trim()).filter(Boolean))].sort()
        : [],
      practiceItem: explicit,
      dueAt,
      isDue,
      futureObligation: candidate.futureObligation === true,
        reactivationObligations: Array.isArray(candidate.reactivationObligations)
          ? JSON.parse(JSON.stringify(candidate.reactivationObligations))
          : [],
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
    coverageTopicIds: Array.isArray(candidate.coverageTopicIds)
      ? [...new Set(candidate.coverageTopicIds.map(String).map((value) => value.trim()).filter(Boolean))].sort()
      : [],
    practiceItem: { kind: practiceKind, id: sourceId },
    dueAt,
    isDue,
    futureObligation: candidate.futureObligation === true,
        reactivationObligations: Array.isArray(candidate.reactivationObligations)
          ? JSON.parse(JSON.stringify(candidate.reactivationObligations))
          : [],
    userSelected: candidate.userSelected === true || candidate.decisionInputs?.learnerSelected === true,
    selectionReason: candidate.selectionReason || null,
    priorityScore: Number.isFinite(candidate.priorityScore) ? candidate.priorityScore : null,
    sourceDecision: candidate.sourceDecision || candidate.decisionInputs || null
  };
}

export function applyLearningTargetPrerequisiteGates({
  candidates,
  activity,
  targets,
  links,
  prerequisites,
  lifecycleProfiles,
  now
}) {
  if (!Array.isArray(prerequisites) || prerequisites.length === 0 || !targets.length) {
    return { candidates: candidates.slice(), exclusions: [], readiness: null };
  }

  const practiceGraph = indexLearningTargets(targets, links);
  const prerequisiteGraph = indexLearningTargetPrerequisites(targets, prerequisites);
  const readiness = evaluateLearningTargetPrerequisites({
    graph: prerequisiteGraph,
    lifecycleProfiles: new Map((lifecycleProfiles || []).map((profile) => [
      profile.targetId,
      profile
    ]))
  });
  const readinessByTargetId = new Map(readiness.results.map((result) => [
    result.targetId,
    result
  ]));
  const eligible = [];
  const exclusions = [];

  for (const candidate of candidates) {
    const practice = targetPracticeCandidate(candidate, activity, now);
    if (!practice?.practiceItem) {
      eligible.push(candidate);
      continue;
    }
    const targetIds = [...new Set(getLinksForPracticeItem(
      practiceGraph,
      practice.practiceItem
    ).map((link) => link.targetId))].sort();
    const blocked = targetIds.map((targetId) => readinessByTargetId.get(targetId))
      .filter((result) => result?.eligible === false);

    // A shared practice item is still useful when at least one of its explicit
    // target associations is eligible. Gate enforcement is target-scoped.
    if (targetIds.length && blocked.length === targetIds.length) {
      exclusions.push({
        candidateId: candidate.id,
        activity,
        targetIds,
        blockers: blocked.flatMap((result) => result.prerequisites
          .filter((item) => item.blocksEligibility)
          .map((item) => ({
            prerequisiteId: item.id,
            prerequisiteTargetId: item.prerequisiteTargetId,
            dependentTargetId: item.dependentTargetId,
            dimension: item.dimension,
            requiredPhase: item.requiredPhase,
            observedPhase: item.observedPhase,
            status: item.status,
            reason: item.reason
          }))),
        reason: "Every linked learning target is blocked by an unmet confirmed prerequisite gate."
      });
    } else {
      eligible.push(candidate);
    }
  }

  return { candidates: eligible, exclusions, readiness };
}

function buildTargetPriorityDecision({
  targets,
  links,
  memoryCandidates,
  examCandidates,
  memoryEvidence,
  examEvidence,
  suppliedProjection,
  lifecycleProfilesByTargetId = null,
  assessments = [],
  todayDateKey,
  assessmentProfile,
  now,
  weights,
  thresholds
}) {
  // The shared resolver also owns unmapped-candidate signals (selected,
  // carried-forward and due work). Do not bypass it merely because the learner
  // has not created explicit Learning Targets yet.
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
    assessments,
    todayDateKey,
    assessmentProfile,
    now,
    weights,
    thresholds
  });
  return {
    ...result,
    executionMode: "operational",
    affectsSessionOrdering: true,
    candidateCount: practiceCandidates.length,
    note: "Shared target/action decisions are applied to candidate ordering after the target-level factors and matching action fits have been resolved."
  };
}


function actionSpecificPriorityFactors(decision, action, weights = {}) {
  const repairFits = new Set([
    "reactivate-target",
    "repair-independent-retrieval",
    "repair-understanding",
    "repair-retrieval-evidence",
    "repair-application",
    "repair-analysis-evaluation",
    "repair-transfer",
    "repair-retention",
    "repair-fluency"
  ]);
  const matches = {
    userSelected: action.userSelected === true,
    futureObligation: action.futureObligation === true || action.reactivationRecommended === true,
    due: action.isDue === true,
    repairSignal: repairFits.has(action.fit),
    uncertainty: action.fit === "verify-low-confidence",
    applicationCoverageGap: action.fit === "build-application-evidence"
  };
  const factors = decision.factors.map((factor) => {
    // These signals describe the target itself, not whether one particular
    // linked practice action matches an action-specific condition. Preserve
    // their contribution for every candidate linked to that target.
    if (!Object.prototype.hasOwnProperty.call(matches, factor.name)) {
      return { ...factor };
    }
    const matched = matches[factor.name] === true;
    const weight = Number(weights[factor.name] ?? factor.weight) || 0;
    return {
      ...factor,
      value: matched,
      weight,
      contribution: matched ? weight : 0,
      reason: matched && factor.name === "futureObligation" && action.reactivationRecommended
        ? "This exact practice action fulfils an active, evidence-backed reactivation obligation."
        : matched
          ? factor.reason
        : factor.value
          ? "This target-level signal does not apply to this particular practice action."
          : factor.reason
    };
  });
  return {
    factors,
    score: factors.reduce((sum, factor) => sum + factor.contribution, 0)
  };
}

function compareTargetActionMatches(left, right) {
  return (right.actionPriorityScore - left.actionPriorityScore) ||
    (left.fitRank - right.fitRank) ||
    Number(right.action.userSelected) - Number(left.action.userSelected) ||
    Number(right.action.futureObligation || right.action.reactivationRecommended) -
      Number(left.action.futureObligation || left.action.reactivationRecommended) ||
    Number(right.action.isDue) - Number(left.action.isDue) ||
    left.targetId.localeCompare(right.targetId);
}

function candidateDueAtOrBefore(candidate, now) {
  if (candidate?.isDue === true) return true;
  const value = candidate?.dueAt ?? candidate?.decisionInputs?.dueAt ?? null;
  if (value == null || value === "") return false;
  const numeric = Number(value);
  const timestamp = Number.isFinite(numeric) && numeric >= 0
    ? numeric
    : (typeof value === "string" ? Date.parse(value) : NaN);
  return Number.isFinite(timestamp) && timestamp <= now;
}

/**
 * Make the existing shared target/action resolver authoritative for the
 * mixed-session order. Target factors rank the target; that target's
 * action-fit ranking resolves which linked practice item should represent it.
 * A candidate linked to multiple targets is considered once and takes its
 * best target match. Unmapped candidates retain their own explicit selected,
 * unresolved and due signals, with the existing activity-native ranking as a
 * tie-breaker rather than a competing primary policy.
 */
function orderCandidatesByTargetPriority(candidates, targetPriority, { now = Date.now() } = {}) {
  if (!targetPriority) {
    return { candidates: candidates.slice(), targetPriority: null };
  }

  const actionMatchesByCandidateId = new Map();
  const unmappedDecisionById = new Map(
    (targetPriority.unmappedCandidateDecisions || [])
      .map((decision) => [decision.candidateId, decision])
  );
  for (const decision of targetPriority.decisions) {
    const actions = [
      decision.recommendedAction,
      ...(decision.alternatives || [])
    ].filter(Boolean);
    for (const action of actions) {
      const rows = actionMatchesByCandidateId.get(action.candidateId) || [];
      const actionPriority = actionSpecificPriorityFactors(decision, action, targetPriority.weights || {});
      rows.push({
        targetId: decision.targetId,
        targetTitle: decision.title,
        targetPriorityScore: Number(decision.priorityScore) || 0,
        actionPriorityScore: actionPriority.score,
        targetFactors: actionPriority.factors,
        action,
        fitRank: Number.isFinite(action.fitRank) ? action.fitRank : Number.MAX_SAFE_INTEGER
      });
      actionMatchesByCandidateId.set(action.candidateId, rows);
    }
  }

  const weights = targetPriority.weights || {};
  const prepared = candidates.map((candidate) => {
    const matches = (actionMatchesByCandidateId.get(candidate.id) || [])
      .slice()
      .sort(compareTargetActionMatches);
    const bestMatch = matches[0] || null;

    let priorityScore = bestMatch?.actionPriorityScore ?? 0;
    // An unmapped item gets the neutral fit rank for its own activity. It
    // remains comparable with mapped candidates on a true priority tie and
    // is then ordered by its existing activity-native score.
    let fitRank = bestMatch?.fitRank ?? (
      candidate.activity === "exam-question" ? 17 : 18
    );
    let prioritySource = bestMatch ? "linked-target-action" : "candidate-signals";
    let factors = bestMatch
      ? bestMatch.targetFactors.map((item) => ({ ...item }))
      : [];

    if (!bestMatch) {
      const unmappedDecision = unmappedDecisionById.get(candidate.id);
      factors = (unmappedDecision?.factors || []).map((item) => ({ ...item }));
      const explicitSignalScore = unmappedDecision?.priorityScore ?? 0;
      // The resolver owns selected, due and carried-forward/reactivation
      // signals. Preserve the source policy's native rank only as a fallback
      // when those shared signals genuinely tie at zero.
      priorityScore = explicitSignalScore > 0
        ? explicitSignalScore
        : Number(targetPriority.targetCount) === 0
          ? finiteScore(candidate.priorityScore)
          : 0;
    }
    const targetIds = [...new Set(matches.map((item) => item.targetId))].sort();
    const baselinePriorityScore = finiteScore(candidate.priorityScore);
    const fit = bestMatch?.action.fit ?? null;
    const fitReason = bestMatch?.action.fitReason ?? null;
    const explanation = bestMatch
      ? "Shared target priority " + priorityScore + " for “" + bestMatch.targetTitle +
        "”; best matching action: " + fit + ". " + fitReason
      : "No active explicit target link is available for this item. Its own selected, unfinished and due signals apply, with activity-native priority used as the tie-breaker.";

    return {
      candidate,
      priorityScore,
      fitRank,
      prioritySource,
      factors,
      targetIds,
      fit,
      fitReason,
      bestTargetId: bestMatch?.targetId ?? null,
      baselinePriorityScore,
      explanation
    };
  });

  const breadthOrder = orderLearningCandidatesForCoverageBreadth(prepared.map((entry) => ({
    ...entry,
    coverageGroups: entry.candidate.coverageTopicIds?.length
      ? entry.candidate.coverageTopicIds.map((id) => "topic:" + id)
      : entry.targetIds.map((id) => "target:" + id)
  })));
  const orderedPrepared = breadthOrder.ordered;

  const candidateOrdering = orderedPrepared.map((entry, index) => ({
    candidateId: entry.candidate.id,
    rank: index + 1,
    priorityScore: entry.adjustedPriorityScore,
    basePriorityScore: entry.basePriorityScore,
    prioritySource: entry.prioritySource,
    targetIds: entry.targetIds,
    coverageBreadth: entry.coverageBreadth,
    bestTargetId: entry.bestTargetId,
    fit: entry.fit,
    fitRank: entry.fitRank,
    fitReason: entry.fitReason,
    factors: entry.factors.map((item) => ({ ...item })),
    activityPriorityTieBreak: entry.baselinePriorityScore
  }));

  const orderedCandidates = orderedPrepared.map((entry, index) => {
    const candidate = entry.candidate;
    const decisionInputs = candidate.decisionInputs && typeof candidate.decisionInputs === "object"
      ? JSON.parse(JSON.stringify(candidate.decisionInputs))
      : {};
    decisionInputs.learningTargetPriority = {
      policyVersion: targetPriority.policyVersion,
      mode: "operational",
      rank: index + 1,
      score: entry.adjustedPriorityScore,
      baseScore: entry.basePriorityScore,
      source: entry.prioritySource,
      coverageBreadth: entry.coverageBreadth,
      targetIds: entry.targetIds,
      bestTargetId: entry.bestTargetId,
      fit: entry.fit,
      fitReason: entry.fitReason,
      factors: entry.factors.map((item) => ({ ...item })),
      activityPriorityTieBreak: entry.baselinePriorityScore
    };
    return {
      ...candidate,
      priorityScore: entry.adjustedPriorityScore,
      targetPriorityScore: entry.adjustedPriorityScore,
      decisionOrder: index,
      decisionInputs,
      selectionReason: [
        candidate.selectionReason,
        entry.explanation,
        entry.coverageBreadth.factor < 1
          ? "Coverage breadth reduced repeated discretionary priority in an already-covered group by a factor of " +
            entry.coverageBreadth.factor.toFixed(3) + "."
          : null
      ].filter(Boolean).join(" · ")
    };
  });

  return {
    candidates: orderedCandidates,
    targetPriority: {
      ...targetPriority,
      executionMode: "operational",
      affectsSessionOrdering: true,
      linkedCandidateCount: orderedPrepared.filter((item) => item.prioritySource === "linked-target-action").length,
      unlinkedCandidateCount: orderedPrepared.filter((item) => item.prioritySource !== "linked-target-action").length,
      orderedCandidateCount: orderedCandidates.length,
      coverageBreadth: breadthOrder.summary,
      candidateOrdering,
      note: "Shared target priority controls mixed-session ordering. After base target/action priority is resolved, a deterministic diminishing-returns coverage pass gives discretionary candidates from less-covered explicit topics/targets earlier opportunities. Essential, learner-selected and carried-forward work is protected. A candidate linked to several targets is scheduled once using its best match, never counted repeatedly. Unmapped candidates retain their own explicit signals; activity-native score remains a tie-breaker. Priority is not a mastery or competence percentage."
    }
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
    feedsReactivationObligations: true,
    note: "This lifecycle assessment does not score or directly order candidates, and it never changes live SRS. Its active evidence-backed triggers are converted by the separate obligation policy into source- and dimension-matched Scheduler actions. Those actions enter planning through the existing future-obligation path until the same lifecycle trigger clears."
  };
}

function buildReactivationMemoryCandidates({
  obligations,
  memoryCards,
  memoryAnalyses,
  durationEstimateByItemId,
  etaHistory
}) {
  const cardsById = new Map(memoryCards.map((record) => [String(record.id), record]));
  const analysesById = new Map(memoryAnalyses.map((record) => [String(record.id), record]));
  const grouped = new Map();
  for (const obligation of obligations) {
    if (obligation.activity !== "memory") continue;
    const current = grouped.get(obligation.itemId) || [];
    current.push(obligation);
    grouped.set(obligation.itemId, current);
  }

  const candidates = [];
  for (const [itemId, rows] of grouped) {
    const sourceId = itemId.startsWith("memory:") ? itemId.slice("memory:".length) : "";
    if (!sourceId) continue;
    const card = cardsById.get(sourceId) || null;
    const analysis = analysesById.get(sourceId) || null;
    if (!card && !analysis) continue;

    const supplied = durationEstimateByItemId instanceof Map
      ? durationEstimateByItemId.get(sourceId)
      : durationEstimateByItemId?.[sourceId];
    const estimatedDurationMs = finitePositive(supplied) ??
      (card ? estimateCardsMs({ cards: 1, records: etaHistory }) : null);
    const triggerIds = [...new Set(rows.map((row) => row.triggerId))].sort();
    candidates.push({
      id: sourceId,
      kind: card ? "flashcard" : "analysis",
      practiceItem: rows[0].practiceItem,
      estimatedDurationMs,
      priorityScore: 0,
      futureObligation: true,
      futureObligationSources: triggerIds,
      reactivationObligations: rows.map((row) => ({ ...row })),
      reasons: rows.map((row) => ({
        code: "learning-target-reactivation",
        label: row.reason,
        contribution: 0,
        rawContribution: 0
      })),
      decisionInputs: {
        model: "learning-target-reactivation",
        policyVersion: 1,
        targetId: rows[0].targetId,
        triggerIds,
        evidenceReferences: rows.flatMap((row) => row.evidenceReferences || []),
        durationEstimate: {
          estimatedMs: estimatedDurationMs,
          source: supplied != null ? "repeated-exact-item-history" :
            card ? "existing-card-session-pace-prior" : "unavailable"
        }
      },
      selectionReason: rows.map((row) => "Reactivation: " + row.reason).join(" · ")
    });
  }
  return candidates;
}

function attachReactivationObligations(candidates, obligations, activity) {
  const prefix = activity === "exam-question" ? "exam-question:" : "memory:";
  const grouped = new Map();
  for (const obligation of obligations) {
    if (obligation.activity !== activity) continue;
    const rows = grouped.get(obligation.itemId) || [];
    rows.push(obligation);
    grouped.set(obligation.itemId, rows);
  }
  return candidates.map((candidate) => {
    const itemId = candidate.id.startsWith(prefix)
      ? candidate.id
      : prefix + String(candidate.questionId || candidate.sourceId || candidate.id);
    const rows = grouped.get(itemId);
    if (!rows?.length) return candidate;
    const triggerIds = [...new Set(rows.map((row) => row.triggerId))].sort();
    return {
      ...candidate,
      futureObligation: true,
      futureObligationSources: [...new Set([
        ...(candidate.futureObligationSources || []),
        ...triggerIds
      ])],
      reactivationObligations: rows.map((row) => ({ ...row })),
      selectionReason: [
        candidate.selectionReason,
        ...rows.map((row) => "Reactivation: " + row.reason)
      ].filter(Boolean).join(" · "),
      decisionInputs: {
        ...(candidate.decisionInputs && typeof candidate.decisionInputs === "object"
          ? JSON.parse(JSON.stringify(candidate.decisionInputs))
          : {}),
        reactivationObligations: rows.map((row) => ({
          id: row.id,
          targetId: row.targetId,
          triggerId: row.triggerId,
          dimension: row.dimension,
          source: row.source,
          evidenceReferences: row.evidenceReferences
        }))
      }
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
        reactivationObligations: Array.isArray(candidate.reactivationObligations)
          ? JSON.parse(JSON.stringify(candidate.reactivationObligations))
          : [],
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
  memoryRetentionCalibrationStates = null,
  memoryRetentionRiskWeight = 0,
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
  learningTargets = [],
  learningTargetLinks = [],
  learningTargetPrerequisites = [],
  learningTargetEvidenceProjection = null,
  learningTargetPriorityWeights,
  learningTargetPriorityThresholds,
  assessmentRecords = [],
  assessmentPriorityProfile,
  learningTargetReactivationSignals = [],
  learningTargetLifecycleThresholds,
  dailyWorkloadReadiness = "unknown",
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
  const activeLifecycleProfiles = targetLifecycleShadow?.profiles || [];
  const reactivationObligationPolicy = targetLifecycleShadow
    ? buildLearningTargetReactivationObligations({
        targets: learningTargets,
        links: learningTargetLinks,
        lifecycleProfiles: activeLifecycleProfiles,
        questions,
        now
      })
    : {
        policyVersion: 1,
        targetCount: 0,
        triggerCount: 0,
        obligationCount: 0,
        obligations: [],
        exclusions: []
      };

  const reactivationMemoryCandidates = buildReactivationMemoryCandidates({
    obligations: reactivationObligationPolicy.obligations,
    memoryCards: Array.isArray(allMemoryCards) ? allMemoryCards : memoryCards,
    memoryAnalyses: Array.isArray(allMemoryAnalyses) ? allMemoryAnalyses : memoryAnalyses,
    durationEstimateByItemId: memoryDurationEstimateByItemId,
    etaHistory: memoryEtaHistory
  });
  if (reactivationMemoryCandidates.length) {
    const reactivationMemory = normalizeMemoryCandidates(reactivationMemoryCandidates);
    memory = mergeMemoryCandidateSets(memory, reactivationMemory);
  }

  const lifecycleQuestionIds = reactivationObligationPolicy.obligations
    .filter((item) => item.activity === "exam-question")
    .map((item) => item.practiceItem.id);
  const combinedFutureQuestionIds = [...new Set([
    ...futureObligationQuestionIds,
    ...lifecycleQuestionIds
  ])];
  let examCandidates = questions.length
    ? buildExamQuestionCandidates({
        questions,
        attempts,
        scope: examScope,
        mode: examMode,
        dueAtByQuestion,
        preferredQuestionIds,
        futureObligationQuestionIds: combinedFutureQuestionIds,
        weights: examWeights,
        thresholds: examThresholds,
        durationEstimateByQuestionId,
        now
      })
    : [];
  examCandidates = attachReactivationObligations(
    examCandidates,
    reactivationObligationPolicy.obligations,
    "exam-question"
  );

  const memoryGateResult = applyLearningTargetPrerequisiteGates({
    candidates: memory.scheduled,
    activity: "memory",
    targets: learningTargets,
    links: learningTargetLinks,
    prerequisites: learningTargetPrerequisites,
    lifecycleProfiles: activeLifecycleProfiles,
    now
  });
  memory = { ...memory, scheduled: memoryGateResult.candidates };
  const examGateResult = applyLearningTargetPrerequisiteGates({
    candidates: examCandidates,
    activity: "exam-question",
    targets: learningTargets,
    links: learningTargetLinks,
    prerequisites: learningTargetPrerequisites,
    lifecycleProfiles: activeLifecycleProfiles,
    now
  });
  examCandidates = examGateResult.candidates;
  const prerequisiteEligibility = {
    policyVersion: examGateResult.readiness?.policyVersion ??
      memoryGateResult.readiness?.policyVersion ?? null,
    evaluatedTargetCount: examGateResult.readiness?.targetCount ??
      memoryGateResult.readiness?.targetCount ?? 0,
    gatedTargetCount: examGateResult.readiness?.gatedTargetCount ??
      memoryGateResult.readiness?.gatedTargetCount ?? 0,
    exclusions: [...memoryGateResult.exclusions, ...examGateResult.exclusions],
    excludedCandidateCount: memoryGateResult.exclusions.length + examGateResult.exclusions.length,
    affectsCandidateEligibility: true
  };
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
    { now }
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
  const lifecycleProfilesByTargetId = targetLifecycleShadow
    ? new Map(targetLifecycleShadow.profiles.map((profile) => [profile.targetId, profile]))
    : null;
  const targetPriorityDecision = buildTargetPriorityDecision({
    targets: learningTargets,
    links: learningTargetLinks,
    memoryCandidates: memory.scheduled,
    examCandidates: exam.scheduled,
    memoryEvidence,
    examEvidence: attempts,
    suppliedProjection: targetEvidenceProjection,
    lifecycleProfilesByTargetId,
    assessments: assessmentRecords,
    todayDateKey: todayKey || toDateKey(now),
    assessmentProfile: assessmentPriorityProfile,
    now,
    weights: learningTargetPriorityWeights,
    thresholds: learningTargetPriorityThresholds
  });
  const ordering = orderCandidatesByTargetPriority(classifiedCandidates, targetPriorityDecision, { now });
  const candidates = ordering.candidates;
  const targetPriority = ordering.targetPriority;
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
      method: targetPriority ? "shared-target-action-priority" : "within-activity-percentile-fallback",
      fallbackMethod: "within-activity-percentile",
      examFocusBonus,
      futureObligationBonus,
      note: "The shared target/action resolver now sets the primary candidate order. Its weighted target factors rank learning targets, matching action fit resolves practice options, and the existing activity-native ranking is only a tie-breaker/fallback. Native Memory and exam scores remain separate.",
      targetPriorityPolicyVersion: targetPriority?.policyVersion ?? null,
      memoryRetentionRiskPolicyVersion: MEMORY_RETENTION_RISK_PRIORITY_POLICY_VERSION,
      memoryRetentionRiskWeight,
      retentionForecastCandidateCount: memorySelection?.counts?.retentionForecastCandidates ?? 0,
      retentionAdjustedCandidateCount: memorySelection?.counts?.retentionAdjustedCandidates ?? 0,
      targetPriorityAffectsOrdering: targetPriority?.affectsSessionOrdering === true,
      targetLinkedCandidateCount: targetPriority?.linkedCandidateCount ?? 0,
      targetLifecyclePolicyVersion: targetLifecycleShadow?.policyVersion ?? null,
      targetLifecycleAffectsScheduling: reactivationObligationPolicy.obligationCount > 0,
      targetLifecycleContributesToPriority: reactivationObligationPolicy.obligationCount > 0,
      reactivationObligationPolicyVersion: reactivationObligationPolicy.policyVersion,
      reactivationObligationsAffectCandidateEligibility: true,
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
    targetPriority,
    targetLifecycleShadow,
    prerequisiteEligibility,
    reactivationObligationPolicy,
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
      targetReactivationObligations: reactivationObligationPolicy.obligationCount,
      targetReactivationExcludedActions: reactivationObligationPolicy.exclusions.length
    },
    scheduledByActivity,
    estimatedStudyMs: plan.estimatedStudyMs,
    dailyStudyBudgetMs: plan.dailyStudyBudgetMs,
    sessionTargetMs: plan.sessionTargetMs
  };
}
