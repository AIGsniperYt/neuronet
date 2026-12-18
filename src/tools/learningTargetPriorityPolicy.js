import {
  LEARNING_EVIDENCE_DIMENSIONS,
  getLinksForExamQuestion,
  getLinksForPracticeItem,
  indexLearningTargets
} from "./learningTargetModel.js";
import {
  calculateAssessmentPrioritySignal,
  DEFAULT_ASSESSMENT_PRIORITY_PROFILE
} from "./assessmentPriorityPolicy.js";

export const LEARNING_TARGET_PRIORITY_POLICY_VERSION = 3;

export const DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS = Object.freeze({
  userSelected: 100,
  futureObligation: 125,
  due: 55,
  repairSignal: 30,
  uncertainty: 18,
  applicationCoverageGap: 45,
  importance: 20,
  assessmentUrgency: 80
});

export const DEFAULT_LEARNING_TARGET_PRIORITY_THRESHOLDS = Object.freeze({
  weaknessScoreRatio: 0.75,
  lowConfidence: 0.6
});

const APPLICATION_DIMENSION = "application";

const REPAIR_FIT_BY_DIMENSION = Object.freeze({
  understanding: "repair-understanding",
  retrieval: "repair-retrieval-evidence",
  application: "repair-application",
  "analysis-evaluation": "repair-analysis-evaluation",
  transfer: "repair-transfer",
  retention: "repair-retention",
  fluency: "repair-fluency"
});

const FIT_RANK = Object.freeze({
  "continue-unresolved-work": 0,
  "reactivate-target": 1,
  "repair-independent-retrieval": 2,
  "repair-understanding": 3,
  "repair-retrieval-evidence": 4,
  "repair-application": 5,
  "repair-analysis-evaluation": 6,
  "repair-transfer": 7,
  "repair-retention": 8,
  "repair-fluency": 9,
  "verify-low-confidence": 10,
  "build-application-evidence": 11,
  "due-practice": 12,
  "acquire-exam-evidence": 13,
  "acquire-memory-retrieval": 14,
  "consolidate-exam-evidence": 15,
  "consolidate-memory-retrieval": 16,
  "exam-first-practice": 17,
  "supporting-memory-practice": 18
});

function asText(value) {
  return value == null ? "" : String(value).trim();
}

function safeTimestamp(value) {
  if (value == null || value === "") return null;
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric >= 0) return numeric;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

function normalizeWeights(input = {}) {
  const result = { ...DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS };
  for (const key of Object.keys(result)) {
    if (input[key] === undefined) continue;
    const number = Number(input[key]);
    if (!Number.isFinite(number) || number < 0) {
      throw new TypeError("weights." + key + " must be a finite non-negative number.");
    }
    result[key] = number;
  }
  return result;
}

function normalizeThresholds(input = {}) {
  const result = { ...DEFAULT_LEARNING_TARGET_PRIORITY_THRESHOLDS };
  for (const key of Object.keys(result)) {
    if (input[key] === undefined) continue;
    const number = Number(input[key]);
    if (!Number.isFinite(number) || number < 0 || number > 1) {
      throw new TypeError("thresholds." + key + " must be between zero and one.");
    }
    result[key] = number;
  }
  return result;
}

function getLatest(observations) {
  if (!Array.isArray(observations) || !observations.length) return null;
  const known = observations.filter((item) => safeTimestamp(item.occurredAt) !== null);
  if (known.length) {
    return known.reduce((latest, item) =>
      safeTimestamp(item.occurredAt) >= safeTimestamp(latest.occurredAt) ? item : latest
    );
  }
  return observations[observations.length - 1];
}

function examOutcomeRatio(observation) {
  const native = observation?.nativeEvidence || {};
  const direct = native.marks || {};
  if (Number.isFinite(direct.scoreRatio) && direct.available > 0) {
    return direct.scoreRatio;
  }
  const marks = native.part?.marks || {};
  const awarded = Number(marks.awarded);
  const available = Number(marks.available);
  if (Number.isFinite(awarded) && Number.isFinite(available) && available > 0) {
    return awarded / available;
  }
  return null;
}

function observationConfidence(observation) {
  const native = observation?.nativeEvidence || {};
  const direct = native.confidence;
  if (Number.isFinite(direct)) return direct;
  const scoped = native.questionLevelSignals?.confidence;
  return Number.isFinite(scoped) ? scoped : null;
}

function deriveTargetSignals(profile, thresholds) {
  // Memory retrieval grades and exam marks are different kinds of evidence,
  // even when both are linked to the same target dimension.
  const retrievalObservations = (profile?.byDimension?.retrieval || [])
    .filter((item) => item.source === "memory");
  const retrievalLatest = getLatest(retrievalObservations);
  const retrievalGrade = asText(retrievalLatest?.nativeEvidence?.grade);
  const retrievalRepair = !!retrievalLatest &&
    ["kinda", "didnt_know"].includes(retrievalGrade);

  const latestExamByDimension = {};
  const repairDimensions = [];
  const dimensionSignals = {};
  for (const dimension of LEARNING_EVIDENCE_DIMENSIONS) {
    const observations = (profile?.byDimension?.[dimension] || [])
      .filter((item) => item.source === "exam-question");
    const latest = getLatest(observations);
    const ratio = examOutcomeRatio(latest);
    latestExamByDimension[dimension] = latest;
    dimensionSignals[dimension] = {
      examAttemptCount: observations.length,
      hasExamAttempt: observations.length > 0,
      latestScoreRatio: ratio,
      repairSignal: ratio !== null && ratio < thresholds.weaknessScoreRatio,
      evidenceId: latest?.evidenceId || null
    };
    if (dimensionSignals[dimension].repairSignal) repairDimensions.push(dimension);
  }

  const allExamObservations = LEARNING_EVIDENCE_DIMENSIONS.flatMap((dimension) =>
    (profile?.byDimension?.[dimension] || [])
      .filter((item) => item.source === "exam-question")
  );
  const latestConfidenceObservation = getLatest(allExamObservations);
  const confidence = observationConfidence(latestConfidenceObservation);
  const confidenceDimension = latestConfidenceObservation?.dimension ?? null;
  const lowConfidence = confidence !== null && confidence < thresholds.lowConfidence;

  const hasApplicationEvidence = dimensionSignals.application.hasExamAttempt;

  return {
    thresholds: { ...thresholds },
    retrieval: {
      evidenceCount: retrievalObservations.length,
      latestGrade: retrievalLatest ? retrievalGrade || null : null,
      repairSignal: retrievalRepair,
      evidenceId: retrievalLatest?.evidenceId || null
    },
    application: {
      hasEvidence: hasApplicationEvidence,
      latestScoreRatio: dimensionSignals.application.latestScoreRatio,
      repairSignal: dimensionSignals.application.repairSignal,
      evidenceId: dimensionSignals.application.evidenceId
    },
    understanding: {
      hasEvidence: dimensionSignals.understanding.hasExamAttempt,
      latestScoreRatio: dimensionSignals.understanding.latestScoreRatio,
      repairSignal: dimensionSignals.understanding.repairSignal,
      evidenceId: dimensionSignals.understanding.evidenceId
    },
    analysisEvaluation: {
      hasEvidence: dimensionSignals["analysis-evaluation"].hasExamAttempt,
      latestScoreRatio: dimensionSignals["analysis-evaluation"].latestScoreRatio,
      repairSignal: dimensionSignals["analysis-evaluation"].repairSignal,
      evidenceId: dimensionSignals["analysis-evaluation"].evidenceId
    },
    dimensionSignals,
    confidence: {
      value: confidence,
      lowSignal: lowConfidence,
      dimension: confidenceDimension,
      evidenceId: latestConfidenceObservation?.evidenceId || null
    },
    repairSignal: retrievalRepair || repairDimensions.length > 0,
    repairDimensions,
    // An application gap means no exam-question attempt has been linked to
    // the explicit application dimension. Memory recall does not fill it.
    applicationCoverageGap: !hasApplicationEvidence
  };
}

function normalizePracticeCandidate(candidate) {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    throw new TypeError("Practice candidates must be objects.");
  }
  const id = asText(candidate.id);
  if (!id) throw new TypeError("Every practice candidate requires a stable id.");
  const practiceItem = candidate.practiceItem;
  if (!practiceItem || typeof practiceItem !== "object") {
    throw new TypeError("Practice candidate " + id + " requires a canonical practiceItem reference.");
  }
  const kind = asText(practiceItem.kind);
  const activity = kind === "exam-question" ? "exam-question" : "memory";
  const reactivationObligations = Array.isArray(candidate.reactivationObligations)
    ? JSON.parse(JSON.stringify(candidate.reactivationObligations))
    : [];
  return {
    id,
    practiceItem,
    activity,
    dueAt: safeTimestamp(candidate.dueAt),
    isDue: candidate.isDue === true,
    // A lifecycle trigger is not the same thing as unfinished session work.
    // Keep the two reasons separate so the resolver can explain the right one.
    futureObligation: (candidate.futureObligation === true ||
      candidate.hasFutureObligation === true) && reactivationObligations.length === 0,
    reactivationObligations,
    userSelected: candidate.userSelected === true,
    sourceSelectionReason: candidate.selectionReason == null ? null : String(candidate.selectionReason),
    sourcePriorityScore: Number.isFinite(candidate.priorityScore) ? candidate.priorityScore : null,
    sourceDecision: candidate.sourceDecision == null ? null : candidate.sourceDecision
  };
}

function getLinksForCandidate(graph, candidate) {
  if (candidate.activity === "exam-question" && candidate.practiceItem.partId == null) {
    // A whole-question practice action can cover targets linked to any of its
    // parts. Part-specific actions remain restricted to their own part plus
    // an applicable whole-question association.
    return getLinksForExamQuestion(graph, {
      id: candidate.practiceItem.id,
      contentVersion: candidate.practiceItem.contentVersion ?? null
    });
  }
  return getLinksForPracticeItem(graph, candidate.practiceItem);
}

function linkDimensions(links, targetId) {
  return [...new Set(links
    .filter((link) => link.targetId === targetId &&
      (link.relationship === "practises" || link.relationship === "assesses"))
    .map((link) => link.dimension)
    .filter(Boolean))].sort();
}

function buildTargetActions(target, candidateLinks, signals, now, lifecycleProfile = null) {
  return candidateLinks.map(({ candidate, links }) => {
    const targetLinks = links.filter((link) => link.targetId === target.id);
    const dimensions = linkDimensions(targetLinks, target.id);
    const linkedRetrieval = dimensions.includes("retrieval");
    const linkedApplication = dimensions.includes(APPLICATION_DIMENSION);
    const weakDimension = signals.repairDimensions.find((dimension) =>
      dimensions.includes(dimension)
    );
    const isDue = candidate.isDue || (candidate.dueAt !== null && candidate.dueAt <= now);
    const dimensionProfiles = lifecycleProfile?.dimensionProfiles || {};
    const candidateLifecycleDimensions = lifecycleProfile
      ? dimensions.filter((dimension) =>
          candidate.activity === "memory" ? dimension === "retrieval" : true
        )
      : [];
    const candidateDimensionStages = candidateLifecycleDimensions.map((dimension) => ({
      dimension,
      phase: dimensionProfiles[dimension]?.phase || "acquisition"
    }));
    const lifecycleStageRank = { acquisition: 0, consolidation: 1, maintenance: 2 };
    candidateDimensionStages.sort((left, right) =>
      lifecycleStageRank[left.phase] - lifecycleStageRank[right.phase] ||
      left.dimension.localeCompare(right.dimension)
    );
    const leastAdvancedCandidateDimension = candidateDimensionStages[0] || null;
    const activeTriggers = (lifecycleProfile?.reactivation?.triggers || []).filter((trigger) => {
      if (trigger.dimension && !dimensions.includes(trigger.dimension)) return false;
      if (trigger.source && trigger.source !== (candidate.activity === "memory" ? "memory" : "exam-question")) return false;
      return true;
    });
    const obligationTriggerIds = new Set(
      candidate.reactivationObligations.map((obligation) => String(obligation.triggerId || ""))
        .filter(Boolean)
    );
    const reactivationTriggers = obligationTriggerIds.size
      ? activeTriggers.filter((trigger) => obligationTriggerIds.has(String(trigger.id)))
      : [];
    const reactivationRecommended = reactivationTriggers.length > 0;

    let fit = null;
    let fitReason = "";
    if (reactivationRecommended) {
      fit = "reactivate-target";
      fitReason = "This practice action is retained for an active lifecycle trigger: " +
        reactivationTriggers.map((trigger) => trigger.reason).join(" · ");
    } else if (candidate.futureObligation) {
      fit = "continue-unresolved-work";
      fitReason = "This practice item is still owed from an earlier unfinished session.";
    } else if (signals.retrieval.repairSignal && candidate.activity === "memory" && linkedRetrieval) {
      fit = "repair-independent-retrieval";
      fitReason = "The latest linked Memory retrieval was partial or unsuccessful, and this item practises independent retrieval.";
    } else if (weakDimension && candidate.activity === "exam-question") {
      fit = REPAIR_FIT_BY_DIMENSION[weakDimension] || "due-practice";
      fitReason = "The latest marked exam result for the linked " + weakDimension.replace("-", " ") +
        " dimension fell below the provisional " + signals.thresholds?.weaknessScoreRatio +
        " score-ratio threshold.";
    } else if (signals.confidence.lowSignal &&
        candidate.activity === "exam-question" &&
        (signals.confidence.dimension === null ||
          dimensions.includes(signals.confidence.dimension))) {
      fit = "verify-low-confidence";
      fitReason = "The learner reported low confidence for the linked " +
        String(signals.confidence.dimension || "exam") +
        " dimension. This question can check that knowledge; low confidence is not treated as an incorrect answer.";
    } else if (signals.applicationCoverageGap && candidate.activity === "exam-question" && linkedApplication) {
      fit = "build-application-evidence";
      fitReason = "This target has no recorded application evidence, and this question is explicitly mapped as application practice.";
    } else if (isDue) {
      fit = "due-practice";
      fitReason = "This linked practice item is due now.";
    } else if (leastAdvancedCandidateDimension?.phase === "acquisition") {
      fit = candidate.activity === "exam-question"
        ? "acquire-exam-evidence"
        : "acquire-memory-retrieval";
      fitReason = "The mapped " + leastAdvancedCandidateDimension.dimension.replace("-", " ") +
        " dimension is in acquisition; this is a linked practice action that can begin collecting independent evidence.";
    } else if (leastAdvancedCandidateDimension?.phase === "consolidation") {
      fit = candidate.activity === "exam-question"
        ? "consolidate-exam-evidence"
        : "consolidate-memory-retrieval";
      fitReason = "Independent success has begun for the mapped " +
        leastAdvancedCandidateDimension.dimension.replace("-", " ") +
        " dimension; another separate session can help test whether that success is becoming reliable.";
    } else if (candidate.activity === "exam-question") {
      fit = "exam-first-practice";
      fitReason = "This is an available exam question linked to the target.";
    } else {
      fit = "supporting-memory-practice";
      fitReason = "This Memory item supports the target, but no higher-priority repair or due condition applies.";
    }

    return {
      candidateId: candidate.id,
      practiceItem: candidate.practiceItem,
      activity: candidate.activity,
      fit,
      fitReason,
      fitRank: FIT_RANK[fit],
      linkedDimensions: dimensions,
      lifecycleStage: lifecycleProfile?.phase ?? null,
      lifecycleDimensionStages: Object.fromEntries(candidateDimensionStages.map((item) =>
        [item.dimension, item.phase]
      )),
      reactivationRecommended,
      reactivationReasons: reactivationTriggers.map((trigger) => ({
        type: trigger.type,
        reason: trigger.reason,
        evidenceReference: trigger.evidenceReference ?? null,
        previousSuccessEvidenceId: trigger.previousSuccessEvidenceId ?? null
      })),
      associations: targetLinks.map((link) => ({
        id: link.id,
        relationship: link.relationship,
        dimension: link.dimension ?? null,
        practiceItem: { ...link.practiceItem },
        provenance: link.provenance?.kind ?? "unknown"
      })).sort((left, right) => left.id.localeCompare(right.id)),
      linkIds: targetLinks.map((link) => link.id).sort(),
      dueAt: candidate.dueAt,
      isDue,
      futureObligation: candidate.futureObligation,
      userSelected: candidate.userSelected,
      sourceSelectionReason: candidate.sourceSelectionReason,
      sourcePriorityScore: candidate.sourcePriorityScore,
      sourceDecision: candidate.sourceDecision
    };
  }).sort((left, right) =>
    Number(right.futureObligation) - Number(left.futureObligation) ||
    Number(right.reactivationRecommended) - Number(left.reactivationRecommended) ||
    left.fitRank - right.fitRank ||
    Number(right.userSelected) - Number(left.userSelected) ||
    Number(right.isDue) - Number(left.isDue) ||
    (left.dueAt ?? Number.MAX_SAFE_INTEGER) - (right.dueAt ?? Number.MAX_SAFE_INTEGER) ||
    left.candidateId.localeCompare(right.candidateId)
  );
}

function factor(name, value, weight, reason) {
  return { name, value: !!value, weight, contribution: value ? weight : 0, reason };
}

/**
 * Shared target/action priority resolver (operational policy v3).
 *
 * The resolver uses common semantic signals to order target opportunities.
 * It never compares raw Memory S/D/U with exam mark ratios, and it never
 * turns heterogeneous evidence into a mastery percentage. Activity-specific
 * observations only raise scoped repair/uncertainty flags; their native values
 * remain available in the returned evidence diagnostics.
 */
export function resolveLearningTargetPriorities({
  targets = [],
  links = [],
  evidenceProjection = null,
  lifecycleProfilesByTargetId = null,
  practiceCandidates = [],
  assessments = [],
  todayDateKey = null,
  assessmentProfile: assessmentProfileOverrides = {},
  now = Date.now(),
  weights: weightOverrides = {},
  thresholds: thresholdOverrides = {}
} = {}) {
  if (!Array.isArray(targets) || !Array.isArray(links) ||
      !Array.isArray(practiceCandidates) || !Array.isArray(assessments)) {
    throw new TypeError("Targets, links, practiceCandidates and assessments must be arrays.");
  }
  const currentTime = safeTimestamp(now);
  if (currentTime === null) throw new TypeError("now must be a finite non-negative timestamp.");

  const weights = normalizeWeights(weightOverrides);
  const thresholds = normalizeThresholds(thresholdOverrides);
  const assessmentProfile = {
    ...DEFAULT_ASSESSMENT_PRIORITY_PROFILE,
    ...assessmentProfileOverrides,
    maximumContribution: weights.assessmentUrgency
  };
  const resolvedTodayDateKey = todayDateKey || new Date(currentTime).toISOString().slice(0, 10);
  if (assessments.length && !todayDateKey) {
    throw new TypeError("todayDateKey is required when assessment records are supplied.");
  }
  const graph = indexLearningTargets(targets, links);
  const candidates = practiceCandidates.map((candidate) => normalizePracticeCandidate(candidate));
  const candidateIds = new Set();
  for (const candidate of candidates) {
    if (candidateIds.has(candidate.id)) {
      throw new TypeError("Duplicate practice candidate ID: " + candidate.id + ".");
    }
    candidateIds.add(candidate.id);
  }

  const profiles = evidenceProjection?.profilesByTargetId instanceof Map
    ? evidenceProjection.profilesByTargetId
    : new Map();
  const candidatesByTarget = new Map([...graph.targetsById.keys()].map((id) => [id, []]));
  let unmappedCandidateCount = 0;
  const unmappedCandidateIds = new Set();

  for (const candidate of candidates) {
    const matchedLinks = getLinksForCandidate(graph, candidate);
    if (!matchedLinks.length) {
      unmappedCandidateCount += 1;
      unmappedCandidateIds.add(candidate.id);
      continue;
    }
    for (const link of matchedLinks) {
      if (!candidatesByTarget.has(link.targetId)) continue;
      const entry = candidatesByTarget.get(link.targetId);
      if (!entry.some((item) => item.candidate.id === candidate.id)) {
        entry.push({ candidate, links: matchedLinks });
      }
    }
  }

  const decisions = [];
  const inactiveTargetCount = [...graph.targetsById.values()]
    .filter((target) => target.status !== "active").length;

  for (const target of graph.targetsById.values()) {
    if (target.status !== "active") continue;
    const options = candidatesByTarget.get(target.id) || [];
    const profile = profiles.get(target.id) || null;
    const lifecycleProfile = lifecycleProfilesByTargetId instanceof Map
      ? lifecycleProfilesByTargetId.get(target.id) || null
      : null;
    const signals = deriveTargetSignals(profile, thresholds);
    const assessmentSignal = calculateAssessmentPrioritySignal({
      assessments,
      subjectId: target.subjectId,
      targetId: target.id,
      todayDateKey: resolvedTodayDateKey,
      profile: assessmentProfile
    });
    const actions = buildTargetActions(target, options, signals, currentTime, lifecycleProfile);
    const userSelected = actions.some((action) => action.userSelected);
    const futureObligation = actions.some((action) => action.futureObligation);
    const due = actions.some((action) => action.isDue);
    const applicationActionAvailable = actions.some((action) =>
      action.activity === "exam-question" &&
      action.linkedDimensions.includes("application")
    );
    const applicationCoverageGap = signals.applicationCoverageGap && applicationActionAvailable;
    const repairActionAvailable = actions.some((action) =>
      action.fit === "reactivate-target" ||
      action.fit === "repair-independent-retrieval" ||
      action.fit.startsWith("repair-")
    );
    const confidenceActionAvailable = signals.confidence.lowSignal &&
      actions.some((action) =>
        action.activity === "exam-question" &&
        (signals.confidence.dimension === null ||
          action.linkedDimensions.includes(signals.confidence.dimension))
      );

    const importance = target.importance ?? null;
    const importanceContribution = importance === "high"
      ? weights.importance
      : importance === "normal"
        ? weights.importance * 0.5
        : 0;
    const importanceFactor = {
      name: "importance",
      value: importance,
      weight: weights.importance,
      contribution: importanceContribution,
      reason: importance === "high"
        ? "The learner explicitly marked this target as highly important."
        : importance === "normal"
          ? "The learner marked this target as normally important."
          : importance === "low"
            ? "The learner marked this target as lower priority; no importance bonus is applied."
            : "No learner-set importance is recorded; importance remains unknown."
    };
    const factors = [
      factor("userSelected", userSelected, weights.userSelected,
        userSelected ? "The learner explicitly selected this target's practice." : "No explicit learner selection is recorded."),
      factor("futureObligation", futureObligation, weights.futureObligation,
        futureObligation ? "An unfinished practice action from an earlier session is linked to this target." : "No unfinished linked obligation is recorded."),
      importanceFactor,
      factor("due", due, weights.due,
        due ? "At least one linked practice action is due now." : "No linked practice action is currently due."),
      factor("repairSignal", signals.repairSignal && repairActionAvailable, weights.repairSignal,
        signals.repairSignal && repairActionAvailable
          ? "A specific repair signal and a matching practice action are both available. The original Memory grade or exam marks remain separate."
          : signals.repairSignal
            ? "Evidence suggests a repair opportunity, but no matching practice action is currently available."
            : "No current mapped repair signal is present."),
      factor("uncertainty", confidenceActionAvailable, weights.uncertainty,
        confidenceActionAvailable
          ? "The learner reported low confidence and a linked exam question is available for verification. This is not a correctness penalty."
          : signals.confidence.lowSignal
            ? "Low confidence was recorded, but no exam question linked to that same dimension is currently available for verification."
            : "No comparable low-confidence signal is present."),
      factor("applicationCoverageGap", applicationCoverageGap, weights.applicationCoverageGap,
        applicationCoverageGap
          ? "An explicitly application-linked exam question is available, but this target has no recorded application evidence."
          : "No explicitly application-linked practice action is available, or application evidence already exists."),
      {
        name: "assessmentUrgency",
        value: assessmentSignal.urgency,
        weight: weights.assessmentUrgency,
        contribution: assessmentSignal.contribution,
        reason: assessmentSignal.reason
      }
    ];
    const priorityScore = factors.reduce((sum, item) => sum + item.contribution, 0);
    const primaryAction = actions[0] || null;

    decisions.push({
      targetId: target.id,
      subjectId: target.subjectId,
      title: target.title,
      priorityScore,
      factors,
      evidenceSignals: { ...signals, assessment: assessmentSignal },
      assessmentSignal,
      lifecycle: lifecycleProfile ? {
        phase: lifecycleProfile.phase,
        phaseReason: lifecycleProfile.phaseReason,
        dimensionPhases: Object.fromEntries(Object.entries(lifecycleProfile.dimensionProfiles || {})
          .map(([dimension, summary]) => [dimension, summary.phase])),
        reactivationActive: lifecycleProfile.reactivation?.active === true,
        reactivationTriggers: (lifecycleProfile.reactivation?.triggers || []).map((trigger) => ({
          id: trigger.id,
          type: trigger.type,
          dimension: trigger.dimension ?? null,
          reason: trigger.reason
        }))
      } : null,
      availableActionSignals: {
        repairActionAvailable,
        confidenceActionAvailable,
        applicationActionAvailable
      },
      candidateCount: actions.length,
      recommendedAction: primaryAction,
      alternatives: actions.slice(1)
    });
  }

  decisions.sort((left, right) =>
    right.priorityScore - left.priorityScore ||
    left.subjectId.localeCompare(right.subjectId) ||
    left.title.localeCompare(right.title) ||
    left.targetId.localeCompare(right.targetId)
  );

  // Candidate-level signals are resolved here as well as target-linked
  // signals. This keeps selected/due/carried-forward work under one policy,
  // including learners who have not created explicit Learning Targets yet.
  const unmappedCandidateDecisions = candidates
    .filter((candidate) => unmappedCandidateIds.has(candidate.id))
    .map((candidate) => {
      const selected = candidate.userSelected === true;
      const future = candidate.futureObligation === true ||
        candidate.reactivationObligations.length > 0;
      const due = candidate.isDue === true ||
        (candidate.dueAt !== null && candidate.dueAt <= currentTime);
      const factors = [
        factor("userSelected", selected, weights.userSelected,
          selected ? "The learner explicitly selected this practice item." : "No explicit learner selection is recorded for this item."),
        factor("futureObligation", future, weights.futureObligation,
          future ? "This item carries unfinished or evidence-backed reactivation work." : "No unfinished or reactivation obligation is recorded for this item."),
        factor("due", due, weights.due,
          due ? "This practice item is due now." : "No current due signal is recorded for this item.")
      ];
      return {
        candidateId: candidate.id,
        priorityScore: factors.reduce((sum, item) => sum + item.contribution, 0),
        nativePriorityScore: candidate.sourcePriorityScore,
        factors
      };
    });

  return {
    policyVersion: LEARNING_TARGET_PRIORITY_POLICY_VERSION,
    scoreMeaning: "decision priority only; not mastery or competence",
    weights,
    thresholds,
    assessmentProfile,
    targetCount: decisions.length,
    actionableTargetCount: decisions.filter((item) => item.recommendedAction).length,
    unmappedCandidateCount,
    unmappedCandidateDecisions,
    inactiveTargetCount,
    decisions
  };
}
