import { normalizeTopic, createTopicRevisionEvent, buildTopicRevisionSummary } from "../src/tools/topicModel.js";

let passed = 0, failed = 0;
function check(name, condition) {
  if (condition) { passed++; console.log("ok   " + name); }
  else { failed++; console.error("FAIL " + name); }
}
function throws(name, fn, pattern) {
  try { fn(); check(name, false); }
  catch (error) { check(name, pattern.test(error.message)); }
}
export async function run() {
  const topic = normalizeTopic({
    id: "bio:membranes", subjectId: "biology", title: "Membranes",
    priority: 9, weakness: true, createdAt: 10
  }, { now: 20 });
  check("topic identity and subject are stable", topic.id === "bio:membranes" && topic.subjectId === "biology");
  check("topic priority is bounded", topic.priority === 5);
  check("topic weakness is learner-owned", topic.weakness === true);
  check("topic is independent of learning evidence", topic.status === "active" && !("mastery" in topic));
  check("topic timestamps are retained", topic.createdAt === 10 && topic.updatedAt === 20);
  const defaultedTopic = normalizeTopic({
    subjectId: "biology", title: "Transport", priority: null,
    createdAt: null, updatedAt: ""
  }, { now: 30 });
  check("null or blank optional topic fields use defaults rather than coercing to zero",
    defaultedTopic.priority === 3 && defaultedTopic.createdAt === 30 && defaultedTopic.updatedAt === 30);
  throws("topic requires a subject", () => normalizeTopic({ title: "Membranes" }), /belong to a subject/);
  throws("topic requires a title", () => normalizeTopic({ subjectId: "biology" }), /title is required/);
  const archived = normalizeTopic({ ...topic, status: "archived" }, { now: 30 });
  check("topic archive state is explicit", archived.status === "archived");

  const event = createTopicRevisionEvent({
    id: "event-1", topicId: topic.id, subjectId: topic.subjectId, occurredAt: 100
  }, { now: 110 });
  check("revision event records self-reported activity", event.provenance === "self-reported" && event.source === "learner-reported");
  check("revision event preserves occurrence time", event.occurredAt === 100);
  const defaultedEvent = createTopicRevisionEvent({
    topicId: topic.id, subjectId: topic.subjectId, occurredAt: null, createdAt: ""
  }, { now: 220 });
  check("null or blank optional revision timestamps default to the supplied current time",
    defaultedEvent.occurredAt === 220 && defaultedEvent.createdAt === 220);
  check("revision event does not claim mastery", !("outcome" in event) && !("mastery" in event));
  throws("revision event requires topic identity", () => createTopicRevisionEvent({ subjectId: "biology" }), /identify its topic/);
  const sameDayEvent = createTopicRevisionEvent({
    id: "event-2", topicId: topic.id, subjectId: topic.subjectId, occurredAt: 200
  }, { now: 210 });
  const nextDayEvent = createTopicRevisionEvent({
    id: "event-3", topicId: topic.id, subjectId: topic.subjectId, occurredAt: 86400100
  }, { now: 86400200 });
  const summary = buildTopicRevisionSummary([topic], [event, sameDayEvent, nextDayEvent]);
  check("revision summary links latest event to topic", summary[0].lastRevisedAt === 86400100 && summary[0].revisionCount === 3);
  check("revision summary distinguishes sessions from distinct study days", summary[0].revisionDays === 2);
  return { passed, failed };
}
