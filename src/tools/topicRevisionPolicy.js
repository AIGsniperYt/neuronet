import { buildTopicRevisionSummary } from "./topicModel.js";
import { calculateAssessmentPrioritySignal } from "./assessmentPriorityPolicy.js";
import { summarizeTopicEvidence } from "./topicEvidencePolicy.js";

const DAY = 24 * 60 * 60 * 1000;

export function classifyTopicLearningNeed(topic, evidence = {}) {
  const latestMemoryFailureAt = evidence.latestMemoryFailureAt == null
    ? Number.NaN : Number(evidence.latestMemoryFailureAt);
  const latestMemorySuccessAt = evidence.latestMemorySuccessAt == null
    ? Number.NaN : Number(evidence.latestMemorySuccessAt);
  const latestExamSuccessAt = evidence.latestExamScoreRatio != null &&
      Number(evidence.latestExamScoreRatio) >= 0.8
    ? Number(evidence.latestExamOutcomeAt)
    : null;
  const latestConfidentSuccessAt = Math.max(
    Number.isFinite(latestMemorySuccessAt) ? latestMemorySuccessAt : -1,
    Number.isFinite(latestExamSuccessAt) ? latestExamSuccessAt : -1
  );
  const unresolvedMemoryFailure = Number.isFinite(latestMemoryFailureAt) && latestMemoryFailureAt >= 0 &&
    latestMemoryFailureAt > latestConfidentSuccessAt;
  const examRatio = Number(evidence.latestExamScoreRatio);
  const hasExamOutcome = evidence.latestExamScoreRatio != null && Number.isFinite(examRatio);
  const grade = String(evidence.latestMemoryGrade || "");
  if (topic?.weakness === true || unresolvedMemoryFailure || (hasExamOutcome && examRatio < 0.5)) {
    return { state: "targeted-repair", score: 8, reason: unresolvedMemoryFailure
      ? "The latest recorded Memory failure has no later confident recall."
      : hasExamOutcome && examRatio < 0.5
        ? "Recent marked application shows a substantial Topic gap."
        : "The Topic is learner-marked as a weakness." };
  }
  if (hasExamOutcome && examRatio < 0.8 && grade === "easy") {
    return { state: "application-practice", score: 6, reason: "Recall is strong but recent marked application needs more practice." };
  }
  if (grade === "kinda" || (hasExamOutcome && examRatio < 0.8)) {
    return { state: "consolidation", score: 4, reason: "Recent evidence is partial or uneven and supports another consolidation action." };
  }
  if (Number(evidence.memoryReviewCount) > 0 || Number(evidence.examAttemptCount) > 0) {
    return { state: "maintenance-candidate", score: 1, reason: "Practice evidence exists; maintenance timing remains uncertain without a calibrated Topic retention estimate." };
  }
  return { state: "acquisition-or-consolidation", score: 2, reason: "No linked retrieval or marked application evidence is available yet." };
}

export function recommendTopicRevisions(topics = [], events = [], {
  now = Date.now(),
  limit = 5,
  subjectIds = null,
  assessments = [],
  memoryEvidence = [],
  examEvidence = [],
  todoTasks = [],
  todayDateKey = null,
  assessmentProfile = { leadWindowDays: 28, maximumContribution: 8 }
} = {}) {
  const allowed = subjectIds ? new Set(subjectIds.map(String)) : null;
  const active = (topics || []).filter((topic) =>
    topic?.status !== "archived" && (!allowed || allowed.has(String(topic.subjectId)))
  );
  const summaries = new Map(buildTopicRevisionSummary(active, events).map((item) => [item.topicId, item]));
  const evidenceByTopic = new Map(
    summarizeTopicEvidence(active, memoryEvidence, examEvidence, todoTasks).map((item) => [item.topicId, item])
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
    const learningNeed = classifyTopicLearningNeed(topic, evidence || {});
    const score = (elapsedDays == null ? 0 : Math.min(8, elapsedDays * 0.25)) +
      (priority - 3) * 1.5 + (topic.weakness ? 4 : 0) + assessmentContribution * 2;
    const adjustedScore = score + learningNeed.score;
    const baseReason = elapsedDays == null
      ? "Not yet recorded as revised"
      : elapsedDays < 1
        ? "Revised today"
        : `Last revised ${Math.floor(elapsedDays)} day(s) ago`;
    const evidenceParts = [];
    if (evidence?.memoryReviewCount) evidenceParts.push(evidence.memoryReviewCount + " Memory retrieval(s)");
    if (evidence?.examAttemptCount) evidenceParts.push(evidence.examAttemptCount + " exam attempt(s)");
    if (evidence?.homeworkCompletionCount) {
      evidenceParts.push(evidence.homeworkCompletionCount + " linked homework completion(s) (activity, not mastery)");
    }
    const evidenceReason = evidenceParts.length
      ? "Linked practice evidence: " + evidenceParts.join(" · ") + " (activity, not mastery)"
      : "";
    const reason = [
      learningNeed.reason,
      baseReason,
      assessmentSignal?.selectedAssessment ? assessmentSignal.reason : "",
      evidenceReason
    ].filter(Boolean).join("; ");
    return { topic, summary, evidence, elapsedDays, score: adjustedScore, reason, assessmentSignal, learningNeed };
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
      learningState: next.learningNeed.state,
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
