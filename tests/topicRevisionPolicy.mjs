import { classifyTopicLearningNeed, recommendTopicRevisions } from "../src/tools/topicRevisionPolicy.js";
import { summarizeTopicEvidence } from "../src/tools/topicEvidencePolicy.js";
import { createAssessmentRecord } from "../src/tools/assessmentModel.js";

let passed = 0, failed = 0;
function check(name, condition, detail = "") {
  if (condition) { passed++; console.log("ok   " + name); }
  else { failed++; console.error("FAIL " + name + " " + detail); }
}
export async function run() {
  const topics = [
    { id: "a1", subjectId: "a", title: "A1", priority: 3, status: "active", order: 0 },
    { id: "a2", subjectId: "a", title: "A2", priority: 3, status: "active", order: 1 },
    { id: "b1", subjectId: "b", title: "B1", priority: 3, status: "active", order: 0 },
    { id: "weak", subjectId: "b", title: "Weak", priority: 3, weakness: true, status: "active", order: 1 },
    { id: "priority", subjectId: "c", title: "Priority", priority: 5, status: "active", order: 0 },
    { id: "archived", subjectId: "a", title: "Archived", status: "archived" }
  ];
  const unrepairedFailure = classifyTopicLearningNeed({}, {
    latestMemoryFailureAt: 20,
    latestMemorySuccessAt: 10,
    latestExamOutcomeAt: 15,
    latestExamScoreRatio: 0.6
  });
  const laterRecall = classifyTopicLearningNeed({}, {
    latestMemoryFailureAt: 10,
    latestMemorySuccessAt: 20,
    latestExamOutcomeAt: 15,
    latestExamScoreRatio: 0.6,
    latestMemoryGrade: "easy"
  });
  check("unrepaired forgetting raises targeted repair while later confident recall resolves that signal",
    unrepairedFailure.state === "targeted-repair" && laterRecall.state === "application-practice");
  const now = 20 * 86400000;
  const events = [{ id: "e1", topicId: "a1", subjectId: "a", occurredAt: now - 86400000, provenance: "self-reported" }];
  const result = recommendTopicRevisions(topics, events, { now, limit: 5 });
  check("only active topics are recommended", result.every((item) => item.topicId !== "archived"));
  check("never-revised topics are candidates", result.some((item) => item.topicId === "a2"));
  check("weakness raises priority", result.findIndex((item) => item.topicId === "weak") < result.findIndex((item) => item.topicId === "a1"));
  check("learner-set priority raises recommendation rank", result.findIndex((item) => item.topicId === "priority") < result.findIndex((item) => item.topicId === "a1"));
  check("subject distribution avoids repeated same-subject picks", result.slice(0, 3).some((item) => item.subjectId === "a") && result.slice(0, 3).some((item) => item.subjectId === "b"));
  const upcoming = createAssessmentRecord({
    id: "biology-mock",
    subjectId: "a",
    title: "Biology mock",
    assessmentDate: "2026-12-19",
    status: "active",
    topicIds: ["a1"],
    provenance: { confirmed: true, sourceType: "learner-confirmed" }
  }, { now });
  const assessmentRanked = recommendTopicRevisions(topics, events, {
    now, limit: 5, assessments: [upcoming], todayDateKey: "2026-12-18"
  });
  check("upcoming assessment raises only explicitly mapped Topic", assessmentRanked[0]?.topicId === "a1");
  check("assessment-driven recommendation explains the urgency", assessmentRanked[0]?.reason.includes("Biology mock"));

  const memoryEvidence = [
    { occurredAt: now - 1000, context: { topicIds: ["a2"] }, outcome: { grade: "didnt_know" } },
    { occurredAt: now - 500, context: { topicIds: ["a2"] }, outcome: { grade: "easy" } }
  ];
  const examEvidence = [{
    occurredAt: now - 250,
    context: { topicIds: [] },
    outcome: { scoreRatio: null },
    parts: [{ topicIds: ["a2", "unknown"], awardedMarks: 1, availableMarks: 2 }]
  }];
  const todoTasks = [{ id: "homework-a", done: true, completedAt: now - 100, topicIds: ["a2"] }];
  const projected = summarizeTopicEvidence(topics, memoryEvidence, examEvidence, todoTasks);
  const a2Evidence = projected.find((item) => item.topicId === "a2");
  check("Topic projection combines direct Memory and question-part associations", a2Evidence?.memoryReviewCount === 2 && a2Evidence?.examAttemptCount === 1);
  check("Topic projection preserves source-specific observations", a2Evidence?.latestMemoryGrade === "easy" && a2Evidence?.latestExamScoreRatio === 0.5);
  check("linked homework completion is activity evidence, not mastery", a2Evidence?.homeworkCompletionCount === 1 && a2Evidence?.lastHomeworkAt === now - 100);
  const multiPart = summarizeTopicEvidence(topics, [], [{
    occurredAt: now,
    context: { topicIds: ["a2"] },
    outcome: { scoreRatio: 0.4 },
    parts: [
      { topicIds: ["a2"], awardedMarks: 1, availableMarks: 2 },
      { topicIds: ["a2"], awardedMarks: 3, availableMarks: 3 },
      { topicIds: ["a1"], awardedMarks: 2, availableMarks: 4 }
    ]
  }]).find((item) => item.topicId === "a2");
  check("multiple marked parts for one Topic use a mark-weighted attempt ratio rather than last-part order",
    multiPart?.examAttemptCount === 1 &&
    multiPart?.examPartOutcomeCount === 2 &&
    multiPart?.latestExamScoreRatio === 0.8);
  const questionLevel = summarizeTopicEvidence(topics, [], [{
    occurredAt: now + 1,
    context: { topicIds: ["a1"] },
    outcome: { scoreRatio: 0.75 },
    parts: []
  }]).find((item) => item.topicId === "a1");
  check("question-level score ratio remains the fallback when no Topic-specific part marks exist",
    questionLevel?.latestExamScoreRatio === 0.75);
  const unmarked = summarizeTopicEvidence(topics, [], [{
    occurredAt: now,
    context: { topicIds: ["a1"] },
    outcome: { scoreRatio: null },
    parts: []
  }]).find((item) => item.topicId === "a1");
  check("unmarked exam attempts do not become zero-mark outcomes", unmarked?.latestExamScoreRatio === null);
  check("Topic projection ignores unknown IDs", !projected.some((item) => item.topicId === "unknown"));
  const evidenceRanked = recommendTopicRevisions(topics, events, {
    now, limit: 5, memoryEvidence, examEvidence, todoTasks
  });
  const a2Recommendation = evidenceRanked.find((item) => item.topicId === "a2");
  check("Scheduler recommendation explains linked practice evidence without changing self-report counts",
    a2Recommendation?.reason.includes("2 Memory retrieval(s)") &&
    a2Recommendation?.reason.includes("1 exam attempt(s)") &&
    a2Recommendation?.reason.includes("1 linked homework completion(s) (activity, not mastery)") &&
    a2Recommendation?.reason.includes("not mastery") &&
    a2Recommendation.revisionCount === 0);
  check("recommendation exposes explanation and revision count", result.every((item) => typeof item.reason === "string" && Number.isFinite(item.revisionCount)));
  check("recommendation is bounded by requested count", result.length === 5);
  const empty = recommendTopicRevisions([], [], { now, limit: 5 });
  check("empty topic set returns no work", empty.length === 0);
  return { passed, failed };
}
