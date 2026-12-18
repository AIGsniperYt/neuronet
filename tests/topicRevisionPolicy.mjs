import { recommendTopicRevisions } from "../src/tools/topicRevisionPolicy.js";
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

  check("recommendation exposes explanation and revision count", result.every((item) => typeof item.reason === "string" && Number.isFinite(item.revisionCount)));
  check("recommendation is bounded by requested count", result.length === 5);
  const empty = recommendTopicRevisions([], [], { now, limit: 5 });
  check("empty topic set returns no work", empty.length === 0);
  return { passed, failed };
}
