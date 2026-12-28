// tests/topicMaintenance.mjs — pure topic maintenance helpers.
import {
  TOPIC_MAINTENANCE_PREFS_KEY,
  defaultTopicMaintenancePrefs,
  readTopicMaintenancePrefs,
  writeTopicMaintenancePrefs,
  setTopicMaintenanceMode,
  buildTaskMaintenanceEvent,
  buildExamMaintenanceEvent,
  buildAskMessage,
  buildAutoMessage
} from "../src/tools/topicMaintenance.js";

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), `\n      got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
    dump() { return Object.fromEntries(map.entries()); }
  };
}

export async function run() {
  // Prefs
  eq("default prefs ask", defaultTopicMaintenancePrefs(), { task: "ask", exam: "ask" });
  eq("read missing prefs defaults", readTopicMaintenancePrefs(memoryStorage()), { task: "ask", exam: "ask" });
  eq("read corrupt prefs defaults", readTopicMaintenancePrefs(memoryStorage({ [TOPIC_MAINTENANCE_PREFS_KEY]: "{nope" })), { task: "ask", exam: "ask" });
  eq("read malformed prefs normalized", readTopicMaintenancePrefs(memoryStorage({ [TOPIC_MAINTENANCE_PREFS_KEY]: JSON.stringify({ task: "auto", exam: "wat" }) })), { task: "auto", exam: "ask" });
  eq("read unavailable storage defaults", readTopicMaintenancePrefs(null), { task: "ask", exam: "ask" });

  const store = memoryStorage();
  const w1 = writeTopicMaintenancePrefs({ task: "auto", exam: "ask" }, store);
  eq("write prefs returns normalized", w1.prefs, { task: "auto", exam: "ask" });
  check("write prefs ok", w1.ok === true);
  eq("read written prefs", readTopicMaintenancePrefs(store), { task: "auto", exam: "ask" });
  const w2 = setTopicMaintenanceMode("exam", "auto", store);
  eq("set mode per kind independent", w2.prefs, { task: "auto", exam: "auto" });
  const w3 = setTopicMaintenanceMode("task", "ask", store);
  eq("set mode keeps other kind", w3.prefs, { task: "ask", exam: "auto" });
  const broken = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); } };
  eq("broken storage read defaults", readTopicMaintenancePrefs(broken), { task: "ask", exam: "ask" });
  check("broken storage write fails safely", writeTopicMaintenancePrefs({ task: "auto", exam: "ask" }, broken).ok === false);

  // Task event builder
  const topics = [{ id: "t1", title: "Cells" }, { id: "t2", title: "Enzymes" }];
  const taskEvent = buildTaskMaintenanceEvent({ id: "task1", title: "  Read   cells  ", completedAt: 1000, topicIds: ["t1", "t2", "t1", "missing"] }, { now: 2000, topics });
  eq("task event kind", taskEvent.kind, "task");
  eq("task event activityId deterministic", taskEvent.activityId, "task:task1:1000");
  eq("task event occurredAt uses completedAt", taskEvent.occurredAt, 1000);
  eq("task event label trimmed", taskEvent.label, "Read cells");
  eq("task event dedupes/filters topic ids", taskEvent.topicIds, ["t1", "t2"]);
  eq("task event evidence", taskEvent.evidence, { taskId: "task1" });

  check("task event null when no topics", buildTaskMaintenanceEvent({ id: "task1", title: "X", completedAt: 1000, topicIds: [] }, { topics }) === null);
  check("task event null when only dangling topics", buildTaskMaintenanceEvent({ id: "task1", title: "X", completedAt: 1000, topicIds: ["missing"] }, { topics }) === null);

  // Exam event builder
  const question = { id: "q1", text: "Describe osmosis", topicIds: ["t1", "missing"], parts: [] };
  const markedAttempt = { id: "a1", questionId: "q1", attemptedAt: 5000, createdAt: 4000, availableMarks: 6, awardedMarks: 4 };
  const examEvent = buildExamMaintenanceEvent({ attempt: markedAttempt, question, topics, now: 9000 });
  eq("exam event kind", examEvent.kind, "exam");
  eq("exam event activityId", examEvent.activityId, "examAttempt:a1");
  eq("exam event occurredAt uses attemptedAt", examEvent.occurredAt, 5000);
  eq("exam event label from question title", examEvent.label, "Describe osmosis");
  eq("exam event topic ids filtered", examEvent.topicIds, ["t1"]);
  eq("exam event marked evidence", examEvent.evidence, { attemptId: "a1", questionId: "q1", marked: true, awardedMarks: 4, availableMarks: 6 });

  const unmarkedAttempt = { id: "a2", questionId: "q1", attemptedAt: null, createdAt: 7000, availableMarks: 6, awardedMarks: null };
  const unmarkedEvent = buildExamMaintenanceEvent({ attempt: unmarkedAttempt, question, topics, now: 9000 });
  eq("unmarked uses createdAt fallback", unmarkedEvent.occurredAt, 7000);
  eq("unmarked evidence keeps null marks", unmarkedEvent.evidence, { attemptId: "a2", questionId: "q1", marked: false, awardedMarks: null, availableMarks: 6 });

  const partQuestion = { id: "q2", text: "Big question", topicIds: ["t1"], parts: [{ id: "p1", topicIds: ["t2"] }] };
  const partEvent = buildExamMaintenanceEvent({ attempt: { id: "a3", questionId: "q2", attemptedAt: 8000, availableMarks: 2, awardedMarks: 1 }, question: partQuestion, topics, now: 9000 });
  eq("exam event includes question and part topic ids deduped", partEvent.topicIds, ["t1", "t2"]);

  // Messages
  const msgTopics = [{ title: "Cells" }, { title: "Enzymes" }, { title: "DNA" }, { title: "ATP" }];
  check("ask task message groups topics", buildAskMessage(taskEvent, msgTopics).includes("and 1 more") && buildAskMessage(taskEvent, msgTopics).includes("from this task"));
  check("ask exam message names kind", buildAskMessage(examEvent, [{ title: "Cells" }]).includes("from this exam attempt"));
  check("auto task message", buildAutoMessage(taskEvent, [{ title: "Cells" }]).startsWith("Auto-added topic maintenance for"));

  console.log(`=== topicMaintenance: ${passed} passed, ${failed} failed ===`);
  return { passed, failed };
}
