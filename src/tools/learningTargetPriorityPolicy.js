import {
  getLinksForExamQuestion,
  getLinksForPracticeItem,
  indexLearningTargets
} from "./learningTargetModel.js";

export const LEARNING_TARGET_PRIORITY_POLICY_VERSION = 1;

export const DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS = Object.freeze({
  userSelected: 100,
  futureObligation: 125,
  due: 55,
  repairSignal: 30,
  uncertainty: 18,
  applicationCoverageGap: 45
});

export const DEFAULT_LEARNING_TARGET_PRIORITY_THRESHOLDS = Object.freeze({
  weaknessScoreRatio: 0.75,
  lowConfidence: 0.6
});

const APPLICATION_DIMENSIONS = Object.freeze([
  "understanding",
  "application",
  "analysis-evaluation"
]);

const FIT_RANK = Object.freeze({
  "continue-unresolved-work": 0,
  "repair-independent-retrieval": 1,
  "repair-understanding": 2,
  "repair-application": 3,
  "repair-analysis-evaluation": 4,
  "verify-low-confidence": 5,
  "build-application-evidence": 6,
  "due-practice": 7,
  "exam-first-practice": 8,
  "supporting-memory-practice": 9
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
  const retrievalLatest = getLatest(profile?.byDimension?.retrieval);
  const retrievalGrade = asText(retrievalLatest?.nativeEvidence?.grade);
  const retrievalRepair = !!retrievalLatest &&
    ["kinda", "didnt_know"].includes(retrievalGrade);

  const applicationLatestByDimension = {};
  const repairDimensions = [];
  for (const dimension of APPLICATION_DIMENSIONS) {
    const latest = getLatest(profile?.byDimension?.[dimension]);
    applicationLatestByDimension[dimension] = latest;
    if (!latest || latest.source !== "exam-question") continue;
    const ratio = examOutcomeRatio(latest);
    if (ratio !== null && ratio < thresholds.weaknessScoreRatio) {
      repairDimensions.push(dimension);
    }
  }

  const allExamObservations = APPLICATION_DIMENSIONS.flatMap((dimension) =>
    profile?.byDimension?.[dimension] || []
  );
  const latestConfidenceObservation = getLatest(allExamObservations);
  const confidence = observationConfidence(latestConfidenceObservation);
  const lowConfidence = confidence !== null && confidence < thresholds.lowConfidence;

  const hasApplicationEvidence = (profile?.byDimension?.application || []).length > 0;
  const hasUnderstandingEvidence = (profile?.byDimension?.understanding || []).length > 0;
  const hasAnalysisEvidence = (profile?.byDimension?.["analysis-evaluation"] || []).length > 0;

  return {
    thresholds: { ...thresholds },
    retrieval: {
      evidenceCount: profile?.byDimension?.retrieval?.length || 0,
      latestGrade: retrievalLatest ? retrievalGrade || null : null,
      repairSignal: retrievalRepair,
      evidenceId: retrievalLatest?.evidenceId || null
    },
    application: {
      hasEvidence: hasApplicationEvidence,
      latestScoreRatio: examOutcomeRatio(applicationLatestByDimension.application),
      repairSignal: repairDimensions.includes("application"),
      evidenceId: applicationLatestByDimension.application?.evidenceId || null
    },
    understanding: {
      hasEvidence: hasUnderstandingEvidence,
      latestScoreRatio: examOutcomeRatio(applicationLatestByDimension.understanding),
      repairSignal: repairDimensions.includes("understanding"),
      evidenceId: applicationLatestByDimension.understanding?.evidenceId || null
    },
    analysisEvaluation: {
      hasEvidence: hasAnalysisEvidence,
      latestScoreRatio: examOutcomeRatio(applicationLatestByDimension["analysis-evaluation"]),
      repairSignal: repairDimensions.includes("analysis-evaluation"),
      evidenceId: applicationLatestByDimension["analysis-evaluation"]?.evidenceId || null
    },
    confidence: {
      value: confidence,
      lowSignal: lowConfidence,
      evidenceId: latestConfidenceObservation?.evidenceId || null
    },
    repairSignal: retrievalRepair || repairDimensions.length > 0,
    repairDimensions,
    // No application evidence is a coverage gap only when an explicitly
    // application-linked exam action is currently available.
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
  return {
    id,
    practiceItem,
    activity,
    dueAt: safeTimestamp(candidate.dueAt),
    isDue: candidate.isDue === true,
    futureObligation: candidate.futureObligation === true ||
      candidate.hasFutureObligation === true,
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
    .filter((link) => link.targetId === targetId)
    .map((link) => link.dimension)
    .filter(Boolean))].sort();
}

function buildTargetActions(target, candidateLinks, signals, now) {
  return candidateLinks.map(({ candidate, links }) => {
    const targetLinks = links.filter((link) => link.targetId === target.id);
    const dimensions = linkDimensions(targetLinks, target.id);
    const linkedRetrieval = dimensions.includes("retrieval");
    const linkedApplication = dimensions.includes("application");
    const weakDimension = dimensions.find((dimension) =>
      signals.repairDimensions.includes(dimension)
    );
    const isDue = candidate.isDue || (candidate.dueAt !== null && candidate.dueAt <= now);

    let fit = null;
    let fitReason = "";
    if (candidate.futureObligation) {
      fit = "continue-unresolved-work";
      fitReason = "This practice item is still owed from an earlier unfinished session.";
    } else if (signals.retrieval.repairSignal && candidate.activity === "memory" && linkedRetrieval) {
      fit = "repair-independent-retrieval";
      fitReason = "The latest linked Memory retrieval was partial or unsuccessful, and this item practises independent retrieval.";
    } else if (weakDimension && candidate.activity === "exam-question") {
      fit = weakDimension === "understanding"
        ? "repair-understanding"
        : weakDimension === "application"
          ? "repair-application"
          : "repair-analysis-evaluation";
      fitReason = "The latest marked result for the linked " + weakDimension.replace("-", " ") +
        " dimension fell below the provisional " + signals.thresholds?.weaknessScoreRatio +
        " score-ratio threshold.";
    } else if (signals.confidence.lowSignal && candidate.activity === "exam-question") {
      fit = "verify-low-confidence";
      fitReason = "The learner reported low confidence on an exam attempt. This question can check that knowledge; low confidence is not treated as an incorrect answer.";
    } else if (signals.applicationCoverageGap && candidate.activity === "exam-question" && linkedApplication) {
      fit = "build-application-evidence";
      fitReason = "This target has no recorded application evidence, and this question is explicitly mapped as application practice.";
    } else if (isDue) {
      fit = "due-practice";
      fitReason = "This linked practice item is due now.";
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
 * Shared target/action priority resolver (shadow policy v1).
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
  practiceCandidates = [],
  now = Date.now(),
  weights: weightOverrides = {},
  thresholds: thresholdOverrides = {}
} = {}) {
  if (!Array.isArray(targets) || !Array.isArray(links) || !Array.isArray(practiceCandidates)) {
    throw new TypeError("Targets, links and practiceCandidates must be arrays.");
  }
  const currentTime = safeTimestamp(now);
  if (currentTime === null) throw new TypeError("now must be a finite non-negative timestamp.");

  const weights = normalizeWeights(weightOverrides);
  const thresholds = normalizeThresholds(thresholdOverrides);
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

  for (const candidate of candidates) {
    const matchedLinks = getLinksForCandidate(graph, candidate);
    if (!matchedLinks.length) {
      unmappedCandidateCount += 1;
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
    const signals = deriveTargetSignals(profile, thresholds);
    const actions = buildTargetActions(target, options, signals, currentTime);
    const userSelected = actions.some((action) => action.userSelected);
    const futureObligation = actions.some((action) => action.futureObligation);
    const due = actions.some((action) => action.isDue);
    const applicationActionAvailable = actions.some((action) =>
      action.activity === "exam-question" &&
      action.linkedDimensions.includes("application")
    );
    const applicationCoverageGap = signals.applicationCoverageGap && applicationActionAvailable;
    const repairActionAvailable = actions.some((action) =>
      action.fit === "repair-independent-retrieval" ||
      action.fit === "repair-understanding" ||
      action.fit === "repair-application" ||
      action.fit === "repair-analysis-evaluation"
    );
    const confidenceActionAvailable = signals.confidence.lowSignal &&
      actions.some((action) => action.activity === "exam-question");

    const factors = [
      factor("userSelected", userSelected, weights.userSelected,
        userSelected ? "The learner explicitly selected this target's practice." : "No explicit learner selection is recorded."),
      factor("futureObligation", futureObligation, weights.futureObligation,
        futureObligation ? "An unfinished practice action from an earlier session is linked to this target." : "No unfinished linked obligation is recorded."),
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
            ? "Low confidence was recorded, but no linked exam question is currently available for verification."
            : "No comparable low-confidence signal is present."),
      factor("applicationCoverageGap", applicationCoverageGap, weights.applicationCoverageGap,
        applicationCoverageGap
          ? "An explicitly application-linked exam question is available, but this target has no recorded application evidence."
          : "No explicitly application-linked practice action is available, or application evidence already exists.")
    ];
    const priorityScore = factors.reduce((sum, item) => sum + item.contribution, 0);
    const primaryAction = actions[0] || null;

    decisions.push({
      targetId: target.id,
      subjectId: target.subjectId,
      title: target.title,
      priorityScore,
      factors,
      evidenceSignals: signals,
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

  return {
    policyVersion: LEARNING_TARGET_PRIORITY_POLICY_VERSION,
    scoreMeaning: "decision priority only; not mastery or competence",
    weights,
    thresholds,
    targetCount: decisions.length,
    actionableTargetCount: decisions.filter((item) => item.recommendedAction).length,
    unmappedCandidateCount,
    inactiveTargetCount,
    decisions
  };
}
