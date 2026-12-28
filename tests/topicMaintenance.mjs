// tests/topicMaintenance.mjs — pure topic maintenance helpers.
import {
  TOPIC_MAINTENANCE_PREFS_KEY,
  defaultTopicMaintenancePrefs,
  readTopicMaintenancePrefs,
  writeTopicMaintenancePrefs,
  setTopicMaintenanceMode,
  buildTaskMaintenanceEvent,
  buildExamMaintenanceEvent,
  buildMemoryMaintenanceEvent,
  buildCustomTestMaintenanceEvent,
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
  eq("default prefs ask", defaultTopicMaintenancePrefs(), { task: "ask", exam: "ask", memory: "ask" });
  eq("read missing prefs defaults", readTopicMaintenancePrefs(memoryStorage()), { task: "ask", exam: "ask", memory: "ask" });
  eq("read corrupt prefs defaults", readTopicMaintenancePrefs(memoryStorage({ [TOPIC_MAINTENANCE_PREFS_KEY]: "{nope" })), { task: "ask", exam: "ask", memory: "ask" });
  eq("read malformed prefs normalized", readTopicMaintenancePrefs(memoryStorage({ [TOPIC_MAINTENANCE_PREFS_KEY]: JSON.stringify({ task: "auto", exam: "wat" }) })), { task: "auto", exam: "ask", memory: "ask" });
  eq("old prefs without memory default memory to ask", readTopicMaintenancePrefs(memoryStorage({ [TOPIC_MAINTENANCE_PREFS_KEY]: JSON.stringify({ task: "auto", exam: "auto" }) })), { task: "auto", exam: "auto", memory: "ask" });
  eq("read unavailable storage defaults", readTopicMaintenancePrefs(null), { task: "ask", exam: "ask", memory: "ask" });

  const store = memoryStorage();
  const w1 = writeTopicMaintenancePrefs({ task: "auto", exam: "ask" }, store);
  eq("write prefs returns normalized", w1.prefs, { task: "auto", exam: "ask", memory: "ask" });
  check("write prefs ok", w1.ok === true);
  eq("read written prefs", readTopicMaintenancePrefs(store), { task: "auto", exam: "ask", memory: "ask" });
  const w2 = setTopicMaintenanceMode("exam", "auto", store);
  eq("set mode per kind independent", w2.prefs, { task: "auto", exam: "auto", memory: "ask" });
  const w3 = setTopicMaintenanceMode("task", "ask", store);
  eq("set mode keeps other kind", w3.prefs, { task: "ask", exam: "auto", memory: "ask" });
  const w4 = setTopicMaintenanceMode("memory", "auto", store);
  eq("memory mode independent", w4.prefs, { task: "ask", exam: "auto", memory: "auto" });
  const broken = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); } };
  eq("broken storage read defaults", readTopicMaintenancePrefs(broken), { task: "ask", exam: "ask", memory: "ask" });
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

  // Memory event builder
  const decks = [
    { id: "d1", topicId: "t1" },
    { id: "d2", topicId: "t2" },
    { id: "d3", topicId: "missing" }, // dangling topic
    { id: "d4", topicId: "" }, // unlinked
    { id: "d5" } // missing topicId
  ];
  const memEvent = buildMemoryMaintenanceEvent({
    sessionId: "s1",
    occurredAt: 5000,
    cards: [
      { cardId: "c1", deckId: "d1", grade: "easy" },
      { cardId: "c2", deckId: "d1", grade: "kinda" },
      { cardId: "c3", deckId: "d2", grade: "didnt_know" },
      { cardId: "c1", deckId: "d1", grade: "didnt_know" }, // requeued: latest grade wins
      { cardId: "c4", deckId: "d3", grade: "easy" }, // dangling topic
      { cardId: "c5", deckId: "d4", grade: "easy" }, // unlinked topicId
      { cardId: "c8", deckId: "d5", grade: "easy" }, // missing topicId
      { cardId: "c6", deckId: "missingDeck", grade: "easy" },
      { cardId: "", deckId: "d1", grade: "easy" },
      { cardId: "c7", deckId: "d1", grade: "bad" }
    ]
  }, { decks, topics });
  eq("memory event kind", memEvent.kind, "memory");
  eq("memory event activityId", memEvent.activityId, "memorySession:s1");
  eq("memory event occurredAt", memEvent.occurredAt, 5000);
  eq("memory event label", memEvent.label, "Memory session");
  eq("memory event topic ids", memEvent.topicIds, ["t1", "t2"]);
  eq("memory event per-topic evidence for t1", memEvent.topicEvidence["t1"], { sessionId: "s1", cards: 2, grades: { easy: 0, kinda: 1, didnt_know: 1 } });
  eq("memory event per-topic evidence for t2", memEvent.topicEvidence["t2"], { sessionId: "s1", cards: 1, grades: { easy: 0, kinda: 0, didnt_know: 1 } });
  check("memory event has no shared evidence field", !("evidence" in memEvent));
  check("memory event null when no linked cards", buildMemoryMaintenanceEvent({ sessionId: "s2", cards: [{ cardId: "c1", deckId: "d4", grade: "easy" }] }, { decks, topics }) === null);
  check("memory event null when deck topicId is empty string", buildMemoryMaintenanceEvent({ sessionId: "s2b", cards: [{ cardId: "c1", deckId: "d4", grade: "easy" }] }, { decks: [{ id: "d4", topicId: "" }], topics }) === null);
  check("memory event null when deck topicId missing", buildMemoryMaintenanceEvent({ sessionId: "s2c", cards: [{ cardId: "c1", deckId: "d5", grade: "easy" }] }, { decks: [{ id: "d5" }], topics }) === null);

  // Custom test event builder
  const qA = { id: "qA", text: "A", topicIds: ["t1"], parts: [] };
  const qB = { id: "qB", text: "B", topicIds: ["t2"], parts: [{ id: "p1", topicIds: ["t1"] }] };
  const ctEvent = buildCustomTestMaintenanceEvent({
    sessionId: "ct1",
    sessionType: "practice",
    startedAt: 8000,
    items: [
      { question: qA, attempt: { id: "a1", questionId: "qA", availableMarks: 6, awardedMarks: 4 } },
      { question: qB, attempt: { id: "a2", questionId: "qB", availableMarks: 4, awardedMarks: null, markedAt: null } },
      { question: { id: "qC", text: "C", topicIds: ["missing"] }, attempt: { id: "a3", questionId: "qC", availableMarks: 2, awardedMarks: 1 } }
    ]
  }, { topics });
  eq("custom test kind exam", ctEvent.kind, "exam");
  eq("custom test activityId", ctEvent.activityId, "examSession:ct1");
  eq("custom test occurredAt", ctEvent.occurredAt, 8000);
  eq("custom test practice label", ctEvent.label, "Custom test · Practice");
  eq("custom test topic ids", ctEvent.topicIds, ["t1", "t2"]);
  eq("custom test t1 evidence aggregates both linked attempts", ctEvent.topicEvidence["t1"], { sessionId: "ct1", sessionType: "practice", attempts: 2, marked: 1, unmarked: 1, awardedMarks: 4, availableMarks: 6 });
  eq("custom test t2 evidence", ctEvent.topicEvidence["t2"], { sessionId: "ct1", sessionType: "practice", attempts: 1, marked: 0, unmarked: 1, awardedMarks: null, availableMarks: null });
  check("custom test no shared evidence field", !("evidence" in ctEvent));

  const ctTest = buildCustomTestMaintenanceEvent({ sessionId: "ct2", sessionType: "test", startedAt: 9000, items: [{ question: qA, attempt: { id: "a4", questionId: "qA", availableMarks: 6, awardedMarks: 5 } }] }, { topics });
  eq("custom test conditions label", ctTest.label, "Custom test · Test conditions");
  check("custom test no saved attempts => null", buildCustomTestMaintenanceEvent({ sessionId: "ct3", sessionType: "practice", startedAt: 1, items: [] }, { topics }) === null);
  check("custom test no linked topics => null", buildCustomTestMaintenanceEvent({ sessionId: "ct4", sessionType: "practice", startedAt: 1, items: [{ question: { id: "qX", topicIds: ["missing"] }, attempt: { id: "a5", questionId: "qX", availableMarks: 1, awardedMarks: 1 } }] }, { topics }) === null);

  // Messages
  const memAsk = buildAskMessage(memEvent, [{ title: "Cells" }]);
  check("memory ask message", memAsk.includes("from this Memory session?"));
  check("memory auto message", buildAutoMessage(memEvent, [{ title: "Cells" }]).includes("from this Memory session."));
  check("custom test ask message", buildAskMessage(ctEvent, [{ title: "Cells" }]).includes("from this custom test session?"));
  check("custom test auto message", buildAutoMessage(ctEvent, [{ title: "Cells" }]).includes("from this custom test session."));

  console.log(`=== topicMaintenance: ${passed} passed, ${failed} failed ===`);
  return { passed, failed };
}
