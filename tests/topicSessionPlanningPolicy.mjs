import {
  buildTopicStudySessions,
  topicRevisionIdsCoveredBySessions,
  DEFAULT_TOPIC_SESSION_TARGET_MS
} from "../src/tools/topicSessionPlanningPolicy.js";

let passed = 0;
let failed = 0;
const check = (name, condition) => {
  if (condition) { passed += 1; console.log("ok   " + name); }
  else { failed += 1; console.log("FAIL " + name); }
};

export function run() {
  const recommendations = [
    { topicId: "bio-1", topic: { id: "bio-1", title: "Cells", priority: 4, weakness: true }, score: 8, reason: "Not revised", revisionCount: 2, lastRevisedAt: 123 },
    { topicId: "bio-2", topic: { id: "bio-2", title: "Membranes", priority: 3 }, score: 6, reason: "Weak area" },
    { topicId: "bio-3", topic: { id: "bio-3", title: "Enzymes", priority: 2 }, score: 4, reason: "Older revision" }
  ];
  const plan = buildTopicStudySessions({
    recommendations,
    availableMs: 30 * 60_000,
    sessionTargetMs: 15 * 60_000,
    startSessionIndex: 2
  });
  check("topic sessions fit the finite workload budget", plan.allocatedMs === 30 * 60_000 && plan.sessions.length === 2);
  check("each session contains one stable topic target", plan.sessions.every((session) => session.items.length === 1 && session.items[0].activity === "topic"));
  check("session indexes continue from the supplied starting index", plan.sessions.map((session) => session.index).join(",") === "2,3");
  check("remaining topics are reported as unscheduled", plan.unscheduledTopicIds.join(",") === "bio-3");
  check("topic sessions use the requested target duration", plan.sessions.every((session) => session.estimatedStudyMs === 15 * 60_000));
  check("session decision snapshot retains Topic priority, weakness and revision history", plan.sessions[0].items[0].decisionInputs.priority === 4 && plan.sessions[0].items[0].decisionInputs.weakness === true && plan.sessions[0].items[0].decisionInputs.revisionCount === 2 && plan.sessions[0].items[0].decisionInputs.lastRevisedAt === 123);

  const reserved = buildTopicStudySessions({
    recommendations,
    existingItemIds: ["topic:bio-1"],
    availableMs: 10 * 60_000,
    sessionTargetMs: DEFAULT_TOPIC_SESSION_TARGET_MS
  });
  check("already committed topics are not duplicated", reserved.scheduledTopicIds.join(",") === "bio-2");
  check("selected Memory and exam activity excludes duplicate generic Topic revision work", topicRevisionIdsCoveredBySessions([
    { items: [{ id: "memory:one", coverageTopicIds: ["bio-1", "bio-2"] }] },
    { items: [{ id: "exam-question:q1", coverageTopicIds: ["bio-2"] }] }
  ]).join(",") === "topic:bio-1,topic:bio-2");
  check("Topic-native sessions also reserve their own canonical Topic IDs", topicRevisionIdsCoveredBySessions([
    { items: [{ id: "topic:bio-3", activity: "topic", targetId: "bio-3" }] }
  ]).join(",") === "topic:bio-3");
  check("a short remaining window creates one shorter session, not an overrun", reserved.allocatedMs === 10 * 60_000 && reserved.sessions[0].estimatedStudyMs === 10 * 60_000);

  const tooShort = buildTopicStudySessions({ recommendations, availableMs: 4 * 60_000 });
  check("sub-minimum time does not create an unusable session", tooShort.sessions.length === 0 && tooShort.allocatedMs === 0);
  check("duplicate topic recommendations are de-duplicated", buildTopicStudySessions({
    recommendations: [recommendations[0], recommendations[0]],
    availableMs: 30 * 60_000
  }).sessions.length === 1);
  let invalidBudget = false;
  try { buildTopicStudySessions({ recommendations, availableMs: -1 }); } catch { invalidBudget = true; }
  check("negative workload budget is rejected", invalidBudget);
  return { passed, failed };
}
