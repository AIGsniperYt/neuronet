// Topic work is planned as explicit, finite learning sessions. Durations are
// workload estimates, not claims about how long mastery takes.
export const TOPIC_SESSION_PLANNING_POLICY_VERSION = 1;
export const DEFAULT_TOPIC_SESSION_TARGET_MS = 15 * 60 * 1000;
export const MIN_TOPIC_SESSION_MS = 5 * 60 * 1000;

/** Existing Topic-linked work is a single obligation within one plan. */
export function topicRevisionIdsCoveredBySessions(sessions = []) {
  if (!Array.isArray(sessions)) throw new TypeError("Planned sessions must be an array.");
  const ids = new Set();
  for (const session of sessions) {
    for (const item of Array.isArray(session?.items) ? session.items : []) {
      const topicIds = item?.activity === "topic"
        ? [item.targetId || String(item.id || "").replace(/^topic:/, "")]
        : Array.isArray(item?.coverageTopicIds) ? item.coverageTopicIds : [];
      for (const value of topicIds) {
        const topicId = String(value || "").trim();
        if (topicId) ids.add("topic:" + topicId);
      }
    }
  }
  return [...ids].sort();
}

export function buildTopicStudySessions({
  recommendations = [],
  existingItemIds = [],
  availableMs = 0,
  sessionTargetMs = DEFAULT_TOPIC_SESSION_TARGET_MS,
  startSessionIndex = 0
} = {}) {
  if (!Array.isArray(recommendations)) throw new TypeError("Topic recommendations must be an array.");
  const budget = Number(availableMs);
  const target = Number(sessionTargetMs);
  const start = Number(startSessionIndex);
  if (!Number.isFinite(budget) || budget < 0) throw new RangeError("Topic session budget must be non-negative.");
  if (!Number.isFinite(target) || target <= 0) throw new RangeError("Topic session target must be positive.");
  if (!Number.isSafeInteger(start) || start < 0) throw new RangeError("Topic session index must be a non-negative integer.");
  const excluded = new Set((existingItemIds || []).map((value) => String(value || "")));
  const seen = new Set();
  const candidates = [];
  for (const recommendation of recommendations) {
    const topic = recommendation?.topic || recommendation;
    const topicId = String(recommendation?.topicId || topic?.id || "").trim();
    if (!topicId) continue;
    const itemId = "topic:" + topicId;
    if (excluded.has(itemId) || seen.has(topicId)) continue;
    seen.add(topicId);
    candidates.push({ recommendation, topic, topicId, itemId });
  }
  let remainingMs = budget;
  let allocatedMs = 0;
  const sessions = [];
  for (const candidate of candidates) {
    if (remainingMs < MIN_TOPIC_SESSION_MS) break;
    const durationMs = Math.min(target, remainingMs);
    const topic = candidate.topic;
    const recommendation = candidate.recommendation;
    const score = Number.isFinite(Number(recommendation.score)) ? Number(recommendation.score) : 0;
    const reason = String(recommendation.reason || "Topic has not yet been recorded as revised.");
    const item = {
      id: candidate.itemId,
      targetId: candidate.topicId,
      activity: "topic",
      kind: "topic",
      estimatedDurationMs: durationMs,
      priorityScore: score,
      nativePriorityScore: score,
      selectionReason: reason,
      topicTitle: String(topic.title || topic.name || "Topic"),
      decisionInputs: {
        policyVersion: TOPIC_SESSION_PLANNING_POLICY_VERSION,
        topicId: candidate.topicId,
        priority: Number(topic.priority || 3),
        weakness: topic.weakness === true,
        learningState: String(recommendation.learningState || "unknown"),
        evidenceSummary: recommendation.evidenceSummary ? {
          memoryReviewCount: Number(recommendation.evidenceSummary.memoryReviewCount) || 0,
          examAttemptCount: Number(recommendation.evidenceSummary.examAttemptCount) || 0,
          homeworkCompletionCount: Number(recommendation.evidenceSummary.homeworkCompletionCount) || 0,
          failedMemoryReviewCount: Number(recommendation.evidenceSummary.failedMemoryReviewCount) || 0,
          latestMemoryGrade: recommendation.evidenceSummary.latestMemoryGrade || null,
          latestExamScoreRatio: recommendation.evidenceSummary.latestExamScoreRatio ?? null,
          latestExamOutcomeAt: recommendation.evidenceSummary.latestExamOutcomeAt ?? null
        } : null,
        revisionCount: Number(recommendation.revisionCount ?? recommendation.summary?.revisionCount ?? 0),
        lastRevisedAt: recommendation.lastRevisedAt ?? recommendation.summary?.lastRevisedAt ?? null,
        durationBasis: "learner session target, capped by remaining daily workload budget",
        estimatedDurationMs: durationMs
      }
    };
    sessions.push({
      index: start + sessions.length,
      items: [item],
      estimatedStudyMs: durationMs,
      selectedWorkloadBand: "topic-revision",
      sessionTargetMs: durationMs,
      activityMode: "topic-revision"
    });
    remainingMs -= durationMs;
    allocatedMs += durationMs;
  }
  const scheduledIds = new Set(sessions.map((session) => session.items[0].targetId));
  return {
    policyVersion: TOPIC_SESSION_PLANNING_POLICY_VERSION,
    sessions,
    allocatedMs,
    remainingMs,
    scheduledTopicIds: [...scheduledIds],
    unscheduledTopicIds: candidates.filter((item) => !scheduledIds.has(item.topicId)).map((item) => item.topicId)
  };
}
