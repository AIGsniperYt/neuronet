const uniqueIds = (values) => [...new Set(
  (Array.isArray(values) ? values : [])
    .map((value) => String(value || "").trim())
    .filter(Boolean)
)];

function ensureSummary(topicId, subjectId, summaries) {
  if (!summaries.has(topicId)) {
    summaries.set(topicId, {
      topicId,
      subjectId,
      memoryReviewCount: 0,
      examAttemptCount: 0,
      examPartOutcomeCount: 0,
      homeworkCompletionCount: 0,
      failedMemoryReviewCount: 0,
      lastMemoryReviewAt: null,
      lastExamAttemptAt: null,
      lastHomeworkAt: null,
      latestMemoryFailureAt: null,
      latestMemorySuccessAt: null,
      lastEvidenceAt: null,
      latestMemoryGrade: null,
      latestExamScoreRatio: null,
      latestExamOutcomeAt: null
    });
  }
  return summaries.get(topicId);
}

function updateLatest(summary, field, timestamp, valueField, value) {
  if (summary[field] == null || timestamp >= summary[field]) {
    summary[field] = timestamp;
    if (valueField) summary[valueField] = value;
  }
}

/**
 * Projects source-native practice evidence onto canonical Topics.
 *
 * This deliberately reports activity and recorded outcomes, not mastery.
 * Learner-reported Memory grades and exam marks remain separate observations;
 * self-reported "I revised this" events are not inputs to this projection.
 */
export function summarizeTopicEvidence(topics = [], memoryEvidence = [], examEvidence = [], todoTasks = []) {
  const topicById = new Map((topics || []).map((topic) => [String(topic.id), topic]));
  const summaries = new Map();

  for (const event of memoryEvidence || []) {
    const timestamp = Number(event?.occurredAt);
    if (!Number.isFinite(timestamp) || timestamp < 0) continue;
    for (const topicId of uniqueIds(event?.context?.topicIds)) {
      const topic = topicById.get(topicId);
      if (!topic) continue;
      const summary = ensureSummary(topicId, topic.subjectId, summaries);
      summary.memoryReviewCount += 1;
      const grade = String(event?.outcome?.grade || "");
      updateLatest(summary, "lastMemoryReviewAt", timestamp, "latestMemoryGrade", grade || null);
      if (grade === "didnt_know") {
        summary.failedMemoryReviewCount += 1;
        summary.latestMemoryFailureAt = Math.max(summary.latestMemoryFailureAt ?? 0, timestamp);
      } else if (grade === "easy") {
        summary.latestMemorySuccessAt = Math.max(summary.latestMemorySuccessAt ?? 0, timestamp);
      }
      summary.lastEvidenceAt = Math.max(summary.lastEvidenceAt ?? 0, timestamp);
    }
  }

  for (const event of examEvidence || []) {
    const timestamp = Number(event?.occurredAt);
    if (!Number.isFinite(timestamp) || timestamp < 0) continue;
    const questionTopicIds = uniqueIds(event?.context?.topicIds);
    const partTopicIds = new Set();
    for (const part of event?.parts || []) {
      for (const topicId of uniqueIds(part?.topicIds)) partTopicIds.add(topicId);
    }
    const linkedIds = new Set([...questionTopicIds, ...partTopicIds]);
    for (const topicId of linkedIds) {
      const topic = topicById.get(topicId);
      if (!topic) continue;
      const summary = ensureSummary(topicId, topic.subjectId, summaries);
      summary.examAttemptCount += 1;
      updateLatest(summary, "lastExamAttemptAt", timestamp, null, null);
      summary.lastEvidenceAt = Math.max(summary.lastEvidenceAt ?? 0, timestamp);

      const partOutcomes = [];
      for (const part of event?.parts || []) {
        if (!uniqueIds(part?.topicIds).includes(topicId)) continue;
        if (part.awardedMarks == null || part.availableMarks == null) continue;
        const awardedMarks = Number(part.awardedMarks);
        const availableMarks = Number(part.availableMarks);
        if (!Number.isFinite(awardedMarks) ||
            !Number.isFinite(availableMarks) ||
            availableMarks <= 0) continue;
        partOutcomes.push({ awardedMarks, availableMarks });
      }
      summary.examPartOutcomeCount += partOutcomes.length;

      // When several marked parts map to one Topic in the same attempt, use
      // their combined marks rather than letting the last part overwrite the
      // Topic's score according to source-array order.
      const partAwardedMarks = partOutcomes.reduce((total, part) => total + part.awardedMarks, 0);
      const partAvailableMarks = partOutcomes.reduce((total, part) => total + part.availableMarks, 0);
      const scoreRatio = partOutcomes.length
        ? partAwardedMarks / partAvailableMarks
        : questionTopicIds.includes(topicId) &&
            event?.outcome?.scoreRatio != null &&
            Number.isFinite(Number(event.outcome.scoreRatio))
          ? Number(event.outcome.scoreRatio)
          : null;

      if (scoreRatio !== null &&
          (summary.latestExamOutcomeAt == null || timestamp >= summary.latestExamOutcomeAt)) {
        summary.latestExamOutcomeAt = timestamp;
        summary.latestExamScoreRatio = scoreRatio;
      }
    }
  }

  // Task completion is recorded as topic-linked activity only. Without an
  // explicit retrieval/application outcome it never changes mastery evidence.
  for (const task of todoTasks || []) {
    if (task?.done !== true) continue;
    const timestamp = Number(task.completedAt);
    if (!Number.isFinite(timestamp) || timestamp < 0) continue;
    for (const topicId of uniqueIds(task.topicIds)) {
      const topic = topicById.get(topicId);
      if (!topic) continue;
      const summary = ensureSummary(topicId, topic.subjectId, summaries);
      summary.homeworkCompletionCount += 1;
      summary.lastHomeworkAt = Math.max(summary.lastHomeworkAt ?? 0, timestamp);
      summary.lastEvidenceAt = Math.max(summary.lastEvidenceAt ?? 0, timestamp);
    }
  }

  return (topics || []).map((topic) => summaries.get(String(topic.id)) || {
    topicId: String(topic.id),
    subjectId: topic.subjectId,
    memoryReviewCount: 0,
    examAttemptCount: 0,
    examPartOutcomeCount: 0,
    homeworkCompletionCount: 0,
    failedMemoryReviewCount: 0,
    lastMemoryReviewAt: null,
    lastExamAttemptAt: null,
    lastHomeworkAt: null,
    latestMemoryFailureAt: null,
    latestMemorySuccessAt: null,
    lastEvidenceAt: null,
    latestMemoryGrade: null,
    latestExamScoreRatio: null,
    latestExamOutcomeAt: null
  });
}
