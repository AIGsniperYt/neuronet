import { computeTrackerProgress } from "../src/tools/trackerProgressModel.js";

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), `\n      got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

const q = (overrides = {}) => ({
  id: overrides.id || "q1",
  type: "examQuestion",
  text: overrides.text || "Question",
  marks: overrides.marks ?? 4,
  markScheme: "ms",
  parts: overrides.parts || [],
  topicIds: overrides.topicIds || [],
  priorExposure: overrides.priorExposure || "unseen",
  paperId: overrides.paperId || "",
  createdAt: overrides.createdAt ?? 1,
  updatedAt: overrides.updatedAt ?? 1,
  archivedAt: overrides.archivedAt ?? null
});
const paper = (overrides = {}) => ({
  id: overrides.id || "p1",
  type: "examPaper",
  examBoard: overrides.examBoard || "AQA",
  qualification: overrides.qualification || "A-Level",
  subject: overrides.subject || "Biology",
  year: overrides.year ?? 2024,
  series: overrides.series || "June",
  paper: overrides.paper || "Paper 1",
  ...overrides
});
const att = (overrides = {}) => ({
  id: overrides.id || "a1",
  type: "examAttempt",
  questionId: overrides.questionId || "q1",
  availableMarks: overrides.availableMarks ?? 4,
  awardedMarks: overrides.awardedMarks ?? null,
  partResults: overrides.partResults || [],
  answer: "",
  attemptedAt: overrides.attemptedAt ?? 100,
  startedAt: overrides.startedAt ?? null,
  answeredAt: overrides.answeredAt ?? null,
  markedAt: overrides.markedAt ?? (overrides.awardedMarks != null ? (overrides.attemptedAt ?? 100) : null),
  createdAt: overrides.createdAt ?? (overrides.attemptedAt ?? 100),
  updatedAt: overrides.updatedAt ?? (overrides.attemptedAt ?? 100)
});
const err = (overrides = {}) => ({
  id: overrides.id || "e1",
  type: "errorLogEntry",
  category: overrides.category || "K",
  occurredAt: overrides.occurredAt ?? 100,
  createdAt: overrides.createdAt ?? 100,
  updatedAt: overrides.updatedAt ?? 100,
  source: overrides.source ?? null,
  ...overrides
});

export function run() {
  console.log("=== trackerProgressModel ===");

  // Empty model
  {
    const m = computeTrackerProgress();
    eq("empty questions total", m.summary.questionsTotal, 0);
    eq("empty attempted", m.summary.questionsAttempted, 0);
    eq("empty marked", m.summary.questionsMarked, 0);
    eq("empty attempts", m.summary.attemptsCount, 0);
    eq("empty accuracy null", m.summary.accuracyPct, null);
    eq("empty avg duration null", m.summary.averageDurationMs, null);
    eq("empty coverage null", m.summary.coveragePct, null);
    eq("empty errors", m.summary.errorsTotal, 0);
    eq("empty rows", m.questions, []);
    eq("empty papers", m.byPaper, []);
    check("empty error breakdown has all categories", m.errorBreakdown.length === 7 && m.errorBreakdown.every((r) => r.count === 0));
    eq("empty insights", m.insights, []);
  }

  // Unique coverage, repeated attempts, archived/orphan exclusion.
  {
    const m = computeTrackerProgress({
      questions: [
        q({ id: "q1", text: "Q1" }),
        q({ id: "q2", text: "Q2" }),
        q({ id: "q3", text: "Q3 archived", archivedAt: 999 })
      ],
      attempts: [
        att({ id: "a1", questionId: "q1", attemptedAt: 100, awardedMarks: 2, availableMarks: 4 }),
        att({ id: "a2", questionId: "q1", attemptedAt: 200, awardedMarks: 3, availableMarks: 4 }),
        att({ id: "a3", questionId: "missing", attemptedAt: 300, awardedMarks: 1, availableMarks: 2 })
      ]
    });
    eq("unique coverage total active only", m.summary.questionsTotal, 2);
    eq("unique coverage attempted once", m.summary.questionsAttempted, 1);
    eq("all attempts counted", m.summary.attemptsCount, 2);
    eq("marked attempts counted", m.summary.markedCount, 2);
    check("archived question excluded", !m.questions.some((row) => row.questionId === "q3"));
    check("orphan attempt ignored", m.questions.every((row) => row.questionId !== "missing"));
  }

  // First/latest/best distinct + average distinct.
  {
    const m = computeTrackerProgress({
      questions: [q({ id: "q1", text: "Q1", marks: 10 })],
      attempts: [
        att({ id: "a1", questionId: "q1", attemptedAt: 100, availableMarks: 10, awardedMarks: 4 }), // 40%
        att({ id: "a2", questionId: "q1", attemptedAt: 200, availableMarks: 10, awardedMarks: 9 }), // 90% best
        att({ id: "a3", questionId: "q1", attemptedAt: 300, availableMarks: 10, awardedMarks: 6 })  // 60% latest
      ]
    });
    const row = m.questions[0];
    eq("first attemptedAt", row.firstAttemptedAt, 100);
    eq("latest attemptedAt", row.latestAttemptedAt, 300);
    eq("latest marked pct", row.latestMarked.pct, 60);
    eq("best marked pct", row.bestMarked.pct, 90);
    eq("best marked attempt id", row.bestMarked.attemptId, "a2");
    eq("latest marked attempt id", row.latestMarked.attemptId, "a3");
    eq("average pct distinct", row.averagePct, (40 + 90 + 60) / 3);
    eq("heatmap uses latest marked", row.heatmapPct, 60);
    eq("band from_60_to_79", row.band, "from_60_to_79");
  }

  // Unmarked attempt != 0, no accuracy, neutral band.
  {
    const m = computeTrackerProgress({
      questions: [q({ id: "q1", text: "Q1" })],
      attempts: [
        att({ id: "a1", questionId: "q1", attemptedAt: 100, awardedMarks: null, availableMarks: 4 })
      ]
    });
    eq("unmarked counted as attempt", m.summary.attemptsCount, 1);
    eq("unmarked count", m.summary.unmarkedCount, 1);
    eq("marked count zero", m.summary.markedCount, 0);
    eq("accuracy null when unmarked only", m.summary.accuracyPct, null);
    eq("marks earned zero", m.summary.marksEarned, 0);
    eq("marks available zero", m.summary.marksAvailable, 0);
    const row = m.questions[0];
    eq("row unmarked band", row.band, "unmarked");
    eq("row heatmap null", row.heatmapPct, null);
    eq("row latestMarked null", row.latestMarked, null);
    eq("questionsAttempted includes unmarked", m.summary.questionsAttempted, 1);
    eq("questionsMarked excludes unmarked-only", m.summary.questionsMarked, 0);
  }

  // Multipart snapshot marks preserved; later question edit does not change attempt pct/score.
  {
    const question = q({
      id: "q1",
      text: "Multipart",
      marks: 10, // later edited total (should not affect snapshot)
      parts: [
        { id: "p1", label: "a", marks: 6, markScheme: "" },
        { id: "p2", label: "b", marks: 4, markScheme: "" }
      ]
    });
    const attempt = att({
      id: "a1",
      questionId: "q1",
      attemptedAt: 100,
      availableMarks: 5, // snapshot total (different from current question)
      awardedMarks: 3,
      partResults: [
        { partId: "p1", label: "a", availableMarks: 2, awardedMarks: 1 },
        { partId: "p2", label: "b", availableMarks: 3, awardedMarks: 2 }
      ]
    });
    const m = computeTrackerProgress({ questions: [question], attempts: [attempt] });
    const row = m.questions[0];
    eq("snapshot pct uses attempt marks", row.latestMarked.pct, 60);
    eq("snapshot awarded", row.latestMarked.awardedMarks, 3);
    eq("snapshot available", row.latestMarked.availableMarks, 5);
    eq("summary accuracy uses attempt snapshot", m.summary.accuracyPct, 60);
    eq("summary marks available snapshot", m.summary.marksAvailable, 5);
  }

  // Duration excludes missing/invalid timestamps.
  {
    const m = computeTrackerProgress({
      questions: [q({ id: "q1" })],
      attempts: [
        att({ id: "a1", questionId: "q1", attemptedAt: 100, startedAt: 100, answeredAt: 70000, awardedMarks: 1, availableMarks: 2 }), // 69s
        att({ id: "a2", questionId: "q1", attemptedAt: 200, startedAt: null, answeredAt: 500, awardedMarks: 1, availableMarks: 2 }),
        att({ id: "a3", questionId: "q1", attemptedAt: 300, startedAt: 500, answeredAt: 100, awardedMarks: 1, availableMarks: 2 }) // invalid (end before start)
      ]
    });
    eq("average duration only valid", m.questions[0].averageDurationMs, 69900);
    eq("summary average duration only valid", m.summary.averageDurationMs, 69900);
  }

  // Error linkage + category order + linked/not-linked counts.
  {
    const m = computeTrackerProgress({
      questions: [q({ id: "q1", text: "Q1" }), q({ id: "q2", text: "Q2" })],
      attempts: [att({ id: "a1", questionId: "q1", attemptedAt: 100, awardedMarks: 1, availableMarks: 2 })],
      errorLogEntries: [
        err({ id: "e1", category: "K", source: { type: "examAttempt", attemptId: "a1", questionId: "q1" } }),
        err({ id: "e2", category: "K", source: { type: "examAttempt", attemptId: "a-missing", questionId: "q1" } }), // linked to question by source questionId even if attempt missing; question exists
        err({ id: "e3", category: "Q", source: { type: "examAttempt", attemptId: "a1", questionId: "q2" } }), // different question
        err({ id: "e4", category: "M", source: { type: "memoryCard", cardId: "c1" } }), // manual/memory => not linked to exam question
        err({ id: "e5", category: "C", source: null }), // manual
        err({ id: "e6", category: "T", source: { type: "examAttempt", attemptId: "a1" } }) // malformed exam source (no questionId) => not counted as linked
      ]
    });
    const q1 = m.questions.find((row) => row.questionId === "q1");
    const q2 = m.questions.find((row) => row.questionId === "q2");
    eq("q1 linked error count", q1.errorCount, 2);
    eq("q2 linked error count", q2.errorCount, 1);
    eq("summary total errors includes all", m.summary.errorsTotal, 6);
    // linked-to-exam-attempt means getErrorLogExamAttemptSource returns non-null.
    // e1,e2,e3 are valid examAttempt sources; e6 is malformed (missing questionId) so getErrorLogExamAttemptSource returns null.
    eq("summary linked exam attempts count", m.summary.errorsLinkedToExamAttempts, 3);
    eq("summary not linked count", m.summary.errorsNotLinkedToExamAttempts, 3);
    const codes = m.errorBreakdown.map((row) => row.code);
    eq("error breakdown fixed order", codes, ["K", "C", "M", "A", "P", "Q", "T"]);
    eq("K count", m.errorBreakdown.find((r) => r.code === "K").count, 2);
    eq("C count", m.errorBreakdown.find((r) => r.code === "C").count, 1);
    eq("M count", m.errorBreakdown.find((r) => r.code === "M").count, 1);
    eq("Q count", m.errorBreakdown.find((r) => r.code === "Q").count, 1);
    eq("T count", m.errorBreakdown.find((r) => r.code === "T").count, 1);
    eq("A count zero", m.errorBreakdown.find((r) => r.code === "A").count, 0);
  }

  // byPaper ordering, No paper last, dangling topics/papers ignored safely.
  {
    const m = computeTrackerProgress({
      questions: [
        q({ id: "q1", text: "A", paperId: "p2", topicIds: ["t1", "missing-topic"] }),
        q({ id: "q2", text: "B", paperId: "", topicIds: ["missing-topic"] }),
        q({ id: "q3", text: "C", paperId: "p1" }),
        q({ id: "q4", text: "D", paperId: "missing-paper" })
      ],
      attempts: [att({ id: "a1", questionId: "q1", attemptedAt: 100, availableMarks: 2, awardedMarks: 1 })],
      papers: [
        paper({ id: "p1", examBoard: "AQA", subject: "Biology", year: 2023, series: "June", paper: "Paper 1" }),
        paper({ id: "p2", examBoard: "AQA", subject: "Biology", year: 2024, series: "June", paper: "Paper 1" })
      ],
      topics: [{ id: "t1", title: "Cells", subjectId: "s1" }],
      subjects: [{ id: "s1", key: "biology", name: "Biology" }]
    });
    eq("paper group order deterministic with No paper last", m.byPaper.map((g) => g.paperLabel), ["AQA A-Level 2023 June Paper 1", "AQA A-Level 2024 June Paper 1", "No paper"]);
    const q1 = m.questions.find((row) => row.questionId === "q1");
    eq("dangling topic ignored", q1.topicLabels, ["Cells"]);
    eq("dangling topic id filtered", q1.topicIds, ["t1"]);
    eq("subject labels resolved from canonical topic", q1.subjectLabels, ["Biology"]);
    const q2 = m.questions.find((row) => row.questionId === "q2");
    eq("no paper label", q2.paperLabel, "No paper");
    const q4 = m.questions.find((row) => row.questionId === "q4");
    eq("dangling paper falls under No paper", q4.paperLabel, "No paper");
    eq("dangling paper id cleared", q4.paperId, "");
    const noPaperGroup = m.byPaper.find((g) => g.paperId === "");
    check("dangling and unlinked papers share one No paper group", noPaperGroup && noPaperGroup.questionsTotal === 2);
  }

  // Insights deterministic, capped, factual, no mastery language.
  {
    const m = computeTrackerProgress({
      questions: [
        q({ id: "q1", text: "Weak 1", topicIds: ["t1"] }),
        q({ id: "q2", text: "Weak 2", topicIds: ["t1"] }),
        q({ id: "q3", text: "Weak 3", topicIds: ["t1"] }),
        q({ id: "q4", text: "Weak 4", topicIds: ["t1"] }),
        q({ id: "q5", text: "Never", topicIds: ["t1"] })
      ],
      attempts: [
        att({ id: "a1", questionId: "q1", attemptedAt: 100, availableMarks: 10, awardedMarks: 1 }), // 10%
        att({ id: "a2", questionId: "q2", attemptedAt: 100, availableMarks: 10, awardedMarks: 2 }), // 20%
        att({ id: "a3", questionId: "q3", attemptedAt: 100, availableMarks: 10, awardedMarks: 3 }), // 30%
        att({ id: "a4", questionId: "q4", attemptedAt: 100, availableMarks: 10, awardedMarks: 4 }), // 40%
        att({ id: "a5", questionId: "q1", attemptedAt: 200, availableMarks: 10, awardedMarks: null }) // unmarked
      ],
      topics: [{ id: "t1", title: "Cells" }],
      errorLogEntries: [
        err({ id: "e1", category: "K" }),
        err({ id: "e2", category: "K" }),
        err({ id: "e3", category: "Q" })
      ]
    });
    check("insights capped to 5", m.insights.length <= 5);
    check("has coverage gap insight", m.insights.some((i) => i.kind === "coverage_gap" && i.title.includes("1 active question")));
    check("has unmarked insight", m.insights.some((i) => i.kind === "unmarked_attempts" && i.title.includes("1 unmarked attempt")));
    const weak = m.insights.find((i) => i.kind === "weak_latest");
    check("has weak insight", !!weak);
    check("weak insight capped to 3", weak.questionIds.length === 3);
    eq("weak insight lowest first", weak.questionIds, ["q1", "q2", "q3"]);
    check("has topic gap insight", m.insights.some((i) => i.kind === "topic_coverage_gap" && /Cells/.test(i.title) && /1 of 5/.test(i.detail)));
    check("has error category insight", m.insights.some((i) => i.kind === "error_category" && i.title.includes("K")));
    const allText = JSON.stringify(m.insights).toLowerCase();
    check("no mastery language", !/mastered|ready|predicted|learned/.test(allText));
  }

  console.log(`=== trackerProgressModel: ${passed} passed, ${failed} failed ===`);
  return { passed, failed };
}
