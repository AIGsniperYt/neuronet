import assert from "node:assert/strict";
import { buildExamQuestionTrackerAnalytics } from "../src/tools/examQuestionTrackerAnalytics.js";

function question(id, { subjectId = "biology", topicIds = ["membranes"], status = "active" } = {}) {
  return { id, status, context: { subjectId, topicIds } };
}
function attempt(id, questionId, occurredAt, awardedMarks, availableMarks, kind = "exam-question") {
  return {
    id, occurredAt,
    target: { kind, id: questionId },
    outcome: { awardedMarks, availableMarks }
  };
}

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export function run() {
  const questions = [
    question("q1"),
    question("q2"),
    question("q3", { topicIds: ["transport"] }),
    question("q-archived", { status: "archived" }),
    question("q-other", { subjectId: "chemistry", topicIds: ["rates"] })
  ];
  const attempts = [
    attempt("q1-first", "q1", 100, 1, 4),
    attempt("q1-latest", "q1", 300, 3, 4),
    attempt("q1-middle", "q1", 200, 2, 4),
    attempt("q2-unmarked", "q2", 150, null, null),
    attempt("q3-no-marks", "q3", 250, null, null),
    attempt("q-archived-a", "q-archived", 400, 4, 4),
    attempt("wrong-kind", "q1", 500, 4, 4, "card"),
    attempt("foreign-question", "not-in-filter", 600, 4, 4)
  ];

  check("repeated attempts increase attempt count but never unique-question coverage", () => {
    const result = buildExamQuestionTrackerAnalytics({ questions, attempts });
    assert.equal(result.questionCount, 4);
    assert.equal(result.attemptedQuestionCount, 3);
    assert.equal(result.uniqueQuestionCoverage, 0.75);
    assert.equal(result.attemptCount, 5);
    assert.equal(result.questions.find((row) => row.question.id === "q1").attemptCount, 3);
  });

  check("first, latest and best are independent chronological/score selections", () => {
    const row = buildExamQuestionTrackerAnalytics({ questions, attempts }).questions
      .find((entry) => entry.question.id === "q1");
    assert.equal(row.firstAttempt.id, "q1-first");
    assert.equal(row.latestAttempt.id, "q1-latest");
    assert.equal(row.bestAttempt.id, "q1-latest");
    assert.equal(row.firstScore.ratio, 0.25);
    assert.equal(row.latestScore.ratio, 0.75);
    assert.equal(row.bestScore.ratio, 0.75);
  });

  check("unknown marks remain null and do not enter mark totals as zero", () => {
    const row = buildExamQuestionTrackerAnalytics({ questions, attempts }).questions
      .find((entry) => entry.question.id === "q2");
    assert.equal(row.firstScore, null);
    assert.equal(row.latestScore, null);
    assert.equal(row.bestScore, null);
    assert.equal(row.awardedMarksTotal, null);
    assert.equal(row.availableMarksTotal, null);
    const result = buildExamQuestionTrackerAnalytics({ questions, attempts });
    assert.equal(result.awardedMarksTotal, 6);
    assert.equal(result.availableMarksTotal, 12);
    assert.equal(result.aggregateMarkRatio, 0.5);
    assert.equal(result.markedAttemptCount, 3);
  });

  check("archived questions are excluded by default and can be included explicitly", () => {
    const active = buildExamQuestionTrackerAnalytics({ questions, attempts });
    const all = buildExamQuestionTrackerAnalytics({ questions, attempts, includeArchived: true });
    assert.equal(active.questionCount, 4);
    assert.equal(all.questionCount, 5);
    assert.equal(all.attemptedQuestionCount, 4);
  });

  check("subject and topic filters operate only on canonical question metadata", () => {
    const biology = buildExamQuestionTrackerAnalytics({ questions, attempts, subjectId: "biology" });
    assert.equal(biology.questionCount, 3);
    const transport = buildExamQuestionTrackerAnalytics({ questions, attempts, topicId: "transport" });
    assert.deepEqual(transport.questions.map((row) => row.question.id), ["q3"]);
    assert.equal(transport.subjects[0].id, "biology");
    assert.equal(transport.topics[0].id, "transport");
  });

  check("subject and topic summaries retain unique coverage separately from marks", () => {
    const result = buildExamQuestionTrackerAnalytics({ questions, attempts });
    const biology = result.subjects.find((row) => row.id === "biology");
    const membranes = result.topics.find((row) => row.id === "membranes");
    assert.equal(biology.questionCount, 3);
    assert.equal(biology.attemptedQuestionCount, 3);
    assert.equal(biology.attemptCount, 5);
    assert.equal(biology.awardedMarksTotal, 6);
    assert.equal(membranes.questionCount, 2);
    assert.equal(membranes.uniqueQuestionCoverage, 1);
  });

  check("empty or wholly unmarked scopes preserve unknown mark totals", () => {
    const empty = buildExamQuestionTrackerAnalytics({ questions: [], attempts });
    assert.equal(empty.uniqueQuestionCoverage, null);
    assert.equal(empty.awardedMarksTotal, null);
    const unmarked = buildExamQuestionTrackerAnalytics({
      questions: [question("unknown")],
      attempts: [attempt("unknown-attempt", "unknown", 1, null, null)]
    });
    assert.equal(unmarked.attemptCount, 1);
    assert.equal(unmarked.markedAttemptCount, 0);
    assert.equal(unmarked.awardedMarksTotal, null);
    assert.equal(unmarked.availableMarksTotal, null);
    assert.equal(unmarked.aggregateMarkRatio, null);
  });

  console.log("Exam-question Tracker analytics tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = run();
  if (result.failed) process.exit(1);
}
