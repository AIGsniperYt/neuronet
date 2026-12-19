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
      lastMemoryReviewAt: null,
      lastExamAttemptAt: null,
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
export function summarizeTopicEvidence(topics = [], memoryEvidence = [], examEvidence = []) {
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
      updateLatest(summary, "lastMemoryReviewAt", timestamp, "latestMemoryGrade", event?.outcome?.grade || null);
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

      if (questionTopicIds.includes(topicId) &&
          event?.outcome?.scoreRatio != null &&
          Number.isFinite(Number(event.outcome.scoreRatio)) &&
          (summary.latestExamOutcomeAt == null || timestamp >= summary.latestExamOutcomeAt)) {
        summary.latestExamOutcomeAt = timestamp;
        summary.latestExamScoreRatio = Number(event.outcome.scoreRatio);
      }
      for (const part of event?.parts || []) {
        if (!uniqueIds(part?.topicIds).includes(topicId)) continue;
        if (part.awardedMarks == null || part.availableMarks == null || Number(part.availableMarks) <= 0) continue;
        summary.examPartOutcomeCount += 1;
        if (summary.latestExamOutcomeAt == null || timestamp >= summary.latestExamOutcomeAt) {
          summary.latestExamOutcomeAt = timestamp;
          summary.latestExamScoreRatio = Number(part.awardedMarks) / Number(part.availableMarks);
        }
      }
    }
  }

  return (topics || []).map((topic) => summaries.get(String(topic.id)) || {
    topicId: String(topic.id),
    subjectId: topic.subjectId,
    memoryReviewCount: 0,
    examAttemptCount: 0,
    examPartOutcomeCount: 0,
    lastMemoryReviewAt: null,
    lastExamAttemptAt: null,
    lastEvidenceAt: null,
    latestMemoryGrade: null,
    latestExamScoreRatio: null,
    latestExamOutcomeAt: null
  });
}
