import { createErrorLogEntry, createErrorLogEntriesFromExamAttempt } from "../src/tools/errorLogModel.js";

let passed = 0, failed = 0;
const check = (name, condition) => {
  if (condition) { passed += 1; console.log("[PASS] " + name); }
  else { failed += 1; console.error("[FAIL] " + name); }
};
const throws = (name, fn) => {
  try { fn(); check(name, false); } catch { check(name, true); }
};

export async function run() {
  const entry = createErrorLogEntry({
    id: "memory-error-1", sourceKind: "memory", sourceAttemptId: "memory-attempt-1",
    sessionId: "session-1", targetKind: "card", targetId: "card-1",
    subjectId: "biology", topicIds: ["topic-1", "topic-1"], categoryCode: "K",
    description: "Forgot the definition.", occurredAt: 10
  });
  check("Memory mistake keeps its source and learning context",
    entry.sourceAttemptId === "memory-attempt-1" && entry.targetId === "card-1" &&
    entry.topicIds.length === 1 && entry.categoryCode === "K");
  throws("entries require a source attempt", () => createErrorLogEntry({
    id: "bad", sourceKind: "memory", targetKind: "card", targetId: "card-1"
  }));
  throws("entries reject categories outside the existing taxonomy", () => createErrorLogEntry({
    id: "bad-code", sourceKind: "memory", sourceAttemptId: "attempt", targetKind: "card",
    targetId: "card-1", categoryCode: "Z"
  }));

  const question = {
    id: "question-1", prompt: "Explain diffusion.",
    context: { subjectId: "biology", topicIds: ["topic-main"] },
    parts: [{ id: "a", label: "(a)" }, { id: "b", label: "(b)" }]
  };
  const rows = createErrorLogEntriesFromExamAttempt({
    id: "exam-attempt-1", occurredAt: 20, sessionId: "exam-session-1",
    target: { kind: "exam-question", id: "question-1" }, context: { subjectId: "biology" },
    parts: [
      { partId: "a", topicIds: ["topic-a"], lostMarkReasonCodes: ["K", "M"], lostMarkReasonNote: "Show the substitution." },
      { partId: "b", lostMarkReasonCodes: [], lostMarkReasonNote: "Mention the concentration gradient." }
    ]
  }, question);
  check("each exam reason becomes a separate linked entry", rows.length === 3);
  check("exam entries inherit subject, Topic, part and question details",
    rows[0].subjectId === "biology" && rows[0].topicIds[0] === "topic-a" &&
    rows[0].partLabel === "(a)" && rows[0].targetLabel === question.prompt);
  check("a written reason can be logged without a category",
    rows[2].categoryCode === null && rows[2].description.includes("concentration"));
  check("two categories from one attempt have separate IDs",
    rows[0].id !== rows[1].id && rows[0].sourceAttemptId === rows[1].sourceAttemptId);
  return { passed, failed };
}
