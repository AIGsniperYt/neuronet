import { buildTopicRevisionSummary } from "./topicModel.js";
import { calculateAssessmentPrioritySignal } from "./assessmentPriorityPolicy.js";
import { summarizeTopicEvidence } from "./topicEvidencePolicy.js";

const DAY = 24 * 60 * 60 * 1000;

export function recommendTopicRevisions(topics = [], events = [], {
  now = Date.now(),
  limit = 5,
  subjectIds = null,
  assessments = [],
  memoryEvidence = [],
  examEvidence = [],
  todayDateKey = null,
  assessmentProfile = { leadWindowDays: 28, maximumContribution: 8 }
} = {}) {
  const allowed = subjectIds ? new Set(subjectIds.map(String)) : null;
  const active = (topics || []).filter((topic) =>
    topic?.status !== "archived" && (!allowed || allowed.has(String(topic.subjectId)))
  );
  const summaries = new Map(buildTopicRevisionSummary(active, events).map((item) => [item.topicId, item]));
  const evidenceByTopic = new Map(
    summarizeTopicEvidence(active, memoryEvidence, examEvidence).map((item) => [item.topicId, item])
  );
  const candidates = active.map((topic) => {
    const summary = summaries.get(topic.id);
    const evidence = evidenceByTopic.get(topic.id);
    const elapsedDays = summary?.lastRevisedAt == null
      ? null
      : Math.max(0, (now - summary.lastRevisedAt) / DAY);
    const priority = Math.max(1, Math.min(5, Number(topic.priority) || 3));
    const assessmentSignal = assessments.length
      ? calculateAssessmentPrioritySignal({
          assessments,
          subjectId: topic.subjectId,
          topicId: topic.id,
          todayDateKey: todayDateKey || new Date(now).toISOString().slice(0, 10),
          profile: assessmentProfile
        })
      : null;
    const assessmentContribution = assessmentSignal?.contribution || 0;
    const score = (elapsedDays == null ? 4 : Math.min(30, elapsedDays)) +
      (priority - 3) * 1.5 + (topic.weakness ? 4 : 0) + assessmentContribution;
    const baseReason = elapsedDays == null
      ? "Not yet recorded as revised"
      : elapsedDays < 1
        ? "Revised today"
        : `Last revised ${Math.floor(elapsedDays)} day(s) ago`;
    const evidenceParts = [];
    if (evidence?.memoryReviewCount) evidenceParts.push(evidence.memoryReviewCount + " Memory retrieval(s)");
    if (evidence?.examAttemptCount) evidenceParts.push(evidence.examAttemptCount + " exam attempt(s)");
    const evidenceReason = evidenceParts.length
      ? "Linked practice evidence: " + evidenceParts.join(" · ") + " (activity, not mastery)"
      : "";
    const reason = [
      baseReason,
      assessmentSignal?.selectedAssessment ? assessmentSignal.reason : "",
      evidenceReason
    ].filter(Boolean).join("; ");
    return { topic, summary, evidence, elapsedDays, score, reason, assessmentSignal };
  }).sort((a, b) =>
    b.score - a.score ||
    String(a.topic.subjectId).localeCompare(String(b.topic.subjectId)) ||
    Number(a.topic.order || 0) - Number(b.topic.order || 0) ||
    String(a.topic.title).localeCompare(String(b.topic.title)) ||
    String(a.topic.id).localeCompare(String(b.topic.id))
  );
  const selected = [];
  const subjectCounts = new Map();
  while (selected.length < Math.max(0, Math.floor(Number(limit) || 0)) && candidates.length) {
    candidates.sort((a, b) => {
      const adjustedA = a.score - (subjectCounts.get(a.topic.subjectId) || 0) * 2;
      const adjustedB = b.score - (subjectCounts.get(b.topic.subjectId) || 0) * 2;
      return adjustedB - adjustedA ||
        String(a.topic.subjectId).localeCompare(String(b.topic.subjectId)) ||
        Number(a.topic.order || 0) - Number(b.topic.order || 0) ||
        String(a.topic.id).localeCompare(String(b.topic.id));
    });
    const next = candidates.shift();
    selected.push({
      topicId: next.topic.id,
      subjectId: next.topic.subjectId,
      title: next.topic.title,
      score: next.score,
      reason: next.reason,
      assessmentSignal: next.assessmentSignal,
      evidenceSummary: next.evidence,
      lastRevisedAt: next.summary?.lastRevisedAt ?? null,
      revisionCount: next.summary?.revisionCount ?? 0
    });
    subjectCounts.set(next.topic.subjectId, (subjectCounts.get(next.topic.subjectId) || 0) + 1);
  }
  return selected;
}
