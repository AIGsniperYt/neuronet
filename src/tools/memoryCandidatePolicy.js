// Read-only bridge from current Memory records to mixed-session candidates.
// Ordering reuses the existing S/D/U priority function; this module does not
// mutate memory state, alter review dates or replace the live Memory route.

import { DEFAULT_MEMORY_PHASE_THRESHOLDS, explainMemoryPriority, getUserLearningPhase } from "./memoryPolicy.js";
import { getMemoryStateFromMeta } from "./memoryState.js";
import { estimateCardsMs, hasObservedCardPace } from "./sessionEta.js";
import { predictMemoryRecallProbability } from "./retentionPredictionModel.js";

export const MEMORY_RETENTION_RISK_PRIORITY_POLICY_VERSION = 1;

function finite(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function timestamp(value) {
  if (value == null || value === "") return 0;
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function mappedEstimate(mapping, id) {
  if (mapping instanceof Map) return mapping.get(id);
  return mapping && typeof mapping === "object" ? mapping[id] : undefined;
}

function retentionCalibrationForTarget(states, target) {
  const key = String(target.kind) + ":" + String(target.id);
  if (states instanceof Map) return states.get(key) || null;
  return states && typeof states === "object" ? states[key] || null : null;
}

function forecastRetentionAtNow({ record, kind, now, evidence, calibrationStates, options }) {
  const target = { kind: kind === "card" ? "card" : "analysis", id: String(record.id) };
  const targetEvidence = (Array.isArray(evidence) ? evidence : [])
    .filter((item) => String(item?.target?.kind || "") === target.kind &&
      String(item?.target?.id || item?.targetId || "") === target.id)
    .sort((left, right) => Number(right.occurredAt || 0) - Number(left.occurredAt || 0));
  const latest = targetEvidence[0] || null;
  const calibration = retentionCalibrationForTarget(calibrationStates, target);
  const intervalMultiplier = finite(calibration?.intervalMultiplier) ?? 1;
  try {
    const forecast = predictMemoryRecallProbability({
      target,
      evidence,
      predictedAt: now,
      scheduledFor: now,
      intervalMultiplier,
      context: {
        subjectId: String(latest?.context?.subjectId || record.subjectId || ""),
        actionType: String(latest?.action?.type || "retrieval")
      },
      options
    });
    return {
      ...forecast,
      intervalMultiplier,
      calibrationObservationCount: Math.max(0, Number(calibration?.effectiveObservationCount) || 0)
    };
  } catch (error) {
    return {
      available: false,
      reason: "forecast-error:" + String(error?.message || "invalid forecast input"),
      target,
      predictedAt: now,
      scheduledFor: now,
      intervalMultiplier
    };
  }
}

function normalizeRecord(record, kind, now, heapSize, userProfile, durationEstimate, etaHistory, evidenceReferences = [], sourceEvidence = [], retentionForecast = null, retentionRiskWeight = 0) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new TypeError("Memory " + kind + " records must be objects.");
  }
  const id = String(record.id || "").trim();
  if (!id) throw new TypeError("Every Memory " + kind + " record requires a stable id.");

  const memoryState = getMemoryStateFromMeta(record.meta || {});
  const dueAt = timestamp(memoryState.nextReview);
  if (dueAt > now) return null;

  const phase = getUserLearningPhase(memoryState, userProfile);
  const importance = record.priority == null ? null : finite(record.priority);
  const priorityDecision = explainMemoryPriority(
    memoryState,
    now,
    importance,
    { phase, heapSize },
    userProfile
  );
  const basePriorityScore = priorityDecision.score;
  const predictedRecallProbability = retentionForecast?.available === true
    ? Math.max(0, Math.min(1, Number(retentionForecast.predictedRecallProbability)))
    : null;
  const retentionRisk = predictedRecallProbability === null ? null : 1 - predictedRecallProbability;
  const retentionRiskContribution = retentionRisk === null
    ? 0
    : Math.min(retentionRiskWeight, Math.max(0, retentionRisk * retentionRiskWeight));
  const priorityScore = Math.min(100, basePriorityScore + retentionRiskContribution);
  const overdueDays = dueAt > 0 ? Math.max(0, (now - dueAt) / 86400000) : 0;
  const uncertainty = Math.max(0, Math.min(1, finite(memoryState.U) ?? 0.5));
  const reasons = ["Due Memory review"];
  if (overdueDays >= 1) reasons.push(Math.floor(overdueDays) + " days overdue");
  else if (overdueDays > 0) reasons.push("Due today");
  if (Number(memoryState.reviewCount || 0) === 0) reasons.push("Not yet reviewed");
  reasons.push(phase + " phase");
  if (uncertainty >= 0.6) reasons.push("high uncertainty");
  if (importance !== null && importance >= 4) reasons.push("high importance");
  if (retentionRisk !== null && retentionRiskWeight > 0) {
    reasons.push(
      "Retention forecast predicts " + Math.round(predictedRecallProbability * 100) +
      "% confident recall now; calibrated risk adds " + retentionRiskContribution.toFixed(1) +
      " priority points."
    );
  }

  const suppliedEstimate = finite(durationEstimate);
  const targetKind = kind === "card" ? "card" : "analysis";
  const targetEvidence = (Array.isArray(sourceEvidence) ? sourceEvidence : []).filter((event) =>
    String(event?.target?.kind || "") === targetKind &&
    String(event?.target?.id || event?.targetId || "") === id
  );
  const completedActionIds = new Set(targetEvidence
    .filter((event) => ["easy", "kinda", "didnt_know"].includes(String(event?.outcome?.grade || "")) &&
      String(event?.action?.type || "retrieval") === "retrieval")
    .flatMap((event) => Array.isArray(event?.completedActionIds) ? event.completedActionIds.map(String) : []));
  const repairActionIds = targetEvidence
    .filter((event) => ["kinda", "didnt_know"].includes(String(event?.outcome?.grade || "")) &&
      String(event?.action?.type || "retrieval") === "retrieval")
    .flatMap((event) => {
      const eventId = String(event?.id || event?.attemptId || "").trim();
      const objectiveIds = Array.isArray(event?.objectiveIds)
        ? event.objectiveIds
        : event?.context?.objectiveIds;
      if (!eventId || !Array.isArray(objectiveIds)) return [];
      return [...new Set(objectiveIds.map((value) => String(value || "").trim()).filter(Boolean))]
        .map((objectiveId) => "repair:memory:" + encodeURIComponent(eventId) + ":" + encodeURIComponent(objectiveId));
    })
    .filter((actionId) => !completedActionIds.has(actionId));
  const objectiveIds = [...new Set([
    ...(Array.isArray(record.objectiveIds) ? record.objectiveIds : []),
    ...targetEvidence.flatMap((event) => Array.isArray(event?.objectiveIds)
      ? event.objectiveIds
      : Array.isArray(event?.context?.objectiveIds) ? event.context.objectiveIds : [])
  ].map((value) => String(value || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  let estimatedDurationMs = suppliedEstimate !== null && suppliedEstimate > 0
    ? suppliedEstimate
    : null;
  let durationSource = estimatedDurationMs === null ? "unavailable" : "explicit-item-estimate";

  if (kind === "card" && estimatedDurationMs === null) {
    estimatedDurationMs = estimateCardsMs({ cards: 1, records: etaHistory });
    durationSource = hasObservedCardPace(etaHistory)
      ? "observed-session-pace"
      : "default-card-prior";
  }

  return {
    id,
    targetKind,
    objectiveIds,
    actionIds: [...new Set([
      ...(dueAt <= now
        ? ["retrieval:memory:" + targetKind + ":" + encodeURIComponent(id) + ":" + dueAt]
        : []),
      ...repairActionIds
    ])].sort((a, b) => a.localeCompare(b)),
    coverageTopicIds: kind === "card"
      ? [...new Set((Array.isArray(record.topicIds) ? record.topicIds : []).map(String).map((value) => value.trim()).filter(Boolean))].sort()
      : [],
    kind: kind === "card" ? "flashcard" : "analysis",
    priorityScore,
    dueAt,
    estimatedDurationMs,
    durationSource,
    selectionReason: reasons.join("; "),
    reasons: [
      ...priorityDecision.factors.map((factor) => ({
        code: factor.code,
        label: factor.label,
        contribution: factor.contribution,
        rawContribution: factor.rawContribution
      })),
      ...(retentionRisk === null || retentionRiskWeight <= 0 ? [] : [{
        code: "retention-risk",
        label: "Predicted forgetting risk",
        contribution: retentionRiskContribution,
        rawContribution: retentionRisk * retentionRiskWeight
      }])
    ],
    decisionInputs: {
      model: "memory-priority",
      policyVersion: priorityDecision.policyVersion,
      retentionRiskPolicyVersion: MEMORY_RETENTION_RISK_PRIORITY_POLICY_VERSION,
      basePriorityScore,
      retentionRiskWeight,
      retentionRiskContribution,
      retentionForecast: retentionForecast ? {
        available: retentionForecast.available === true,
        reason: retentionForecast.reason || null,
        modelVersion: retentionForecast.modelVersion || null,
        policyVersion: retentionForecast.policyVersion || null,
        predictedRecallProbability,
        predictedForgettingRisk: retentionRisk,
        intervalMultiplier: retentionForecast.intervalMultiplier ?? 1,
        calibrationObservationCount: retentionForecast.calibrationObservationCount ?? 0,
        lastConfidentRecallAt: retentionForecast.lastConfidentRecallAt ?? null,
        elapsedSinceLastConfidentRecallMs: retentionForecast.elapsedSinceLastConfidentRecallMs ?? null,
        halfLifeMs: retentionForecast.halfLifeMs ?? null,
        fitScope: retentionForecast.fitScope || null,
        evidenceReferences: [...(retentionForecast.evidenceReferences || [])],
        doesNotModifyLiveMemorySrs: true,
        modelIsProvisional: true
      } : null,
      ...priorityDecision.inputs,
      memoryStateSnapshot: {
        nextReview: finite(memoryState.nextReview),
        S: finite(memoryState.S),
        D: finite(memoryState.D),
        U: finite(memoryState.U),
        reviewCount: finite(memoryState.reviewCount),
        recentGrades: Array.isArray(memoryState.recentGrades) ? [...memoryState.recentGrades] : [],
        easyStreak: finite(memoryState.easyStreak),
        consistency: finite(memoryState.consistency),
        confidence: finite(memoryState.confidence)
      },
      phaseSettings: {
        phaseThresholds: userProfile.phaseThresholds
          ? { ...userProfile.phaseThresholds }
          : { ...DEFAULT_MEMORY_PHASE_THRESHOLDS },
        expectedTrialsToMastery: userProfile.expectedTrialsToMastery ?? null
      },
      evidenceReferences: evidenceReferences.map((evidence) => ({
        id: String(evidence.id || ""),
        occurredAt: Number(evidence.occurredAt) || null,
        grade: String(evidence.outcome?.grade || ""),
        modelVersion: String(evidence.provenance?.modelVersion || "")
      })),
      rawScore: priorityDecision.rawScore,
      normalizationFactor: priorityDecision.normalizationFactor,
      score: priorityDecision.score,
      effectivePriorityScore: priorityScore,
      durationEstimate: {
        estimatedMs: estimatedDurationMs,
        source: durationSource
      }
    },
    memoryPhase: phase,
    uncertainty,
    overdueDays,
    importance,
    essential: record.essential === true,
    essentialOverride: record.essentialOverride ?? null,
    assessmentDate: record.assessmentDate ?? null,
    deadlineAt: record.deadlineAt ?? null,
    deadlineDate: record.deadlineDate ?? null
  };
}

/**
 * Convert due Memory cards and analysis nodes into mixed-session candidates.
 *
 * Cards use the existing session-pace estimate (or its existing cold-start
 * prior). Analysis items require an explicit item estimate until a separately
 * validated analysis-duration prior exists. Future items are ignored; their
 * review dates remain owned by the current SRS system.
 */
export function buildMemoryReviewCandidates({
  cards = [],
  analyses = [],
  now = Date.now(),
  userProfile = {},
  etaHistory = [],
  durationEstimateByItemId = {},
  evidence = [],
  evidenceLimit = 6,
  heapSize = null,
  retentionCalibrationStates = null,
  // Experimental forecast weighting stays off until it beats simple baselines.
  retentionRiskWeight = 0,
  includeRetentionForecast = false,
  retentionPredictorOptions = {}
} = {}) {
  if (!Array.isArray(cards) || !Array.isArray(analyses) || !Array.isArray(etaHistory)) {
    throw new TypeError("cards, analyses and etaHistory must be arrays.");
  }
  const all = [...cards, ...analyses];
  const ids = new Set();
  for (const record of all) {
    const id = String(record?.id || "").trim();
    if (!id) throw new TypeError("Every Memory record requires a stable id.");
    if (ids.has(id)) throw new TypeError("Duplicate Memory record ID: " + id);
    ids.add(id);
  }

  const currentTime = finite(now);
  if (currentTime === null || currentTime < 0) {
    throw new TypeError("now must be a non-negative timestamp.");
  }
  const effectiveRetentionRiskWeight = finite(retentionRiskWeight);
  if (effectiveRetentionRiskWeight === null || effectiveRetentionRiskWeight < 0 || effectiveRetentionRiskWeight > 50) {
    throw new RangeError("retentionRiskWeight must be between zero and 50.");
  }
  const effectiveHeapSize = heapSize == null
    ? all.length
    : Math.max(0, Number(heapSize) || 0);
  const evidenceByTarget = new Map();
  const limit = Math.max(1, Math.min(50, Math.floor(Number(evidenceLimit) || 6)));
  for (const record of Array.isArray(evidence) ? evidence : []) {
    const id = String(record?.target?.id || record?.targetId || "").trim();
    if (!id) continue;
    const rows = evidenceByTarget.get(id) || [];
    rows.push(record);
    evidenceByTarget.set(id, rows);
  }
  for (const rows of evidenceByTarget.values()) {
    rows.sort((left, right) => Number(right.occurredAt || 0) - Number(left.occurredAt || 0));
  }

  const candidates = [];
  const futureCount = { cards: 0, analyses: 0 };
  for (const [records, kind] of [[cards, "card"], [analyses, "analysis"]]) {
    for (const record of records) {
      const estimate = mappedEstimate(durationEstimateByItemId, record.id);
      const retentionForecast = (includeRetentionForecast === true || effectiveRetentionRiskWeight > 0)
        ? forecastRetentionAtNow({
            record,
            kind,
            now: currentTime,
            evidence,
            calibrationStates: retentionCalibrationStates,
            options: retentionPredictorOptions
          })
        : null;
      const candidate = normalizeRecord(
        record,
        kind,
        currentTime,
        effectiveHeapSize,
        userProfile,
        estimate,
        etaHistory,
        (evidenceByTarget.get(record.id) || []).slice(0, limit),
        evidenceByTarget.get(record.id) || [],
        retentionForecast,
        effectiveRetentionRiskWeight
      );
      if (!candidate) {
        futureCount[kind === "card" ? "cards" : "analyses"] += 1;
        continue;
      }
      candidates.push(candidate);
    }
  }

  candidates.sort((left, right) =>
    right.priorityScore - left.priorityScore ||
    left.dueAt - right.dueAt ||
    left.id.localeCompare(right.id)
  );

  return {
    candidates,
    counts: {
      suppliedCards: cards.length,
      suppliedAnalyses: analyses.length,
      dueCards: candidates.filter((item) => item.kind === "flashcard").length,
      dueAnalyses: candidates.filter((item) => item.kind === "analysis").length,
      futureCards: futureCount.cards,
      futureAnalyses: futureCount.analyses,
      unestimatedAnalyses: candidates.filter((item) =>
        item.kind === "analysis" && item.estimatedDurationMs == null
      ).length,
      retentionForecastCandidates: candidates.filter((item) => item.decisionInputs.retentionForecast?.available === true).length,
      retentionAdjustedCandidates: candidates.filter((item) => Number(item.decisionInputs.retentionRiskContribution) > 0).length
    }
  };
}
