import { computeQuestionAttemptStats, computeBankAttemptStats, formatDurationMs, formatPct } from "../src/tools/attemptStatsModel.js";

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
  markedAt: overrides.markedAt ?? (overrides.awardedMarks != null ? overrides.attemptedAt ?? 100 : null),
  createdAt: overrides.createdAt ?? overrides.attemptedAt ?? 100,
  updatedAt: overrides.updatedAt ?? overrides.attemptedAt ?? 100
});

export async function run() {
  // no attempts
  {
    const s = computeQuestionAttemptStats(q({ id: "q1" }), []);
    eq("no attempts total", s.totalAttempts, 0);
    eq("no attempts marked", s.markedCount, 0);
    eq("no attempts last", s.lastAttemptedAt, null);
    eq("no attempts latest", s.latestMarked, null);
    eq("no attempts best", s.bestMarked, null);
    eq("no attempts avg pct", s.averagePct, null);
    eq("no attempts avg duration", s.averageDurationMs, null);
  }

  // unmarked only != 0
  {
    const attempts = [
      att({ id: "a1", questionId: "q1", awardedMarks: null, availableMarks: 6, attemptedAt: 1000, startedAt: 100, answeredAt: 160 })
    ];
    const s = computeQuestionAttemptStats("q1", attempts);
    eq("unmarked only total", s.totalAttempts, 1);
    eq("unmarked only marked count", s.markedCount, 0);
    eq("unmarked only unmarked count", s.unmarkedCount, 1);
    eq("unmarked only latest marked null", s.latestMarked, null);
    eq("unmarked only best null", s.bestMarked, null);
    eq("unmarked only avg pct null", s.averagePct, null);
    check("unmarked only last date present", s.lastAttemptedAt === 1000);
    check("unmarked only duration still counted (unmarked != no timing)", s.averageDurationMs === 60);
  }

  // mixed marked/unmarked + latest vs best + tie-break
  {
    const attempts = [
      att({ id: "a-latest-unmarked", questionId: "q1", awardedMarks: null, availableMarks: 10, attemptedAt: 4000 }),
      att({ id: "a-latest-marked", questionId: "q1", awardedMarks: 6, availableMarks: 10, attemptedAt: 3000, startedAt: 1000, answeredAt: 1120000 }), // 18m40s? no, 1120000-1000
      att({ id: "a-best-old", questionId: "q1", awardedMarks: 8, availableMarks: 10, attemptedAt: 2000, startedAt: 2000, answeredAt: 8000 }),
      att({ id: "a-best-recent-tie", questionId: "q1", awardedMarks: 4, availableMarks: 5, attemptedAt: 2500, startedAt: 100, answeredAt: 700 }), // 80% tie with best-old
    ];
    const s = computeQuestionAttemptStats("q1", attempts);
    eq("mixed total", s.totalAttempts, 4);
    eq("mixed marked", s.markedCount, 3);
    eq("mixed unmarked", s.unmarkedCount, 1);
    check("latest marked is most recent marked", s.latestMarked.attemptId === "a-latest-marked" && s.latestMarked.pct === 60);
    check("best uses highest pct, tie-break recent", s.bestMarked.attemptId === "a-best-recent-tie" && s.bestMarked.pct === 80);
    check("last attempted includes unmarked", s.lastAttemptedAt === 4000);
    check("avg pct across marked only", Math.abs(s.averagePct - ((60 + 80 + 80) / 3)) < 0.0001);
  }

  // multipart snapshot totals and partial/unmarked handling
  {
    const multipart = q({ id: "qm", parts: [{ id: "p1", label: "a", marks: 2 }, { id: "p2", label: "b", marks: 3 }] });
    const attempts = [
      att({
        id: "am1", questionId: "qm", availableMarks: 5, awardedMarks: 4, attemptedAt: 2000,
        partResults: [
          { partId: "p1", label: "a", availableMarks: 2, awardedMarks: 2 },
          { partId: "p2", label: "b", availableMarks: 3, awardedMarks: 2 }
        ]
      }),
      att({
        id: "am-partial", questionId: "qm", availableMarks: 5, awardedMarks: null, attemptedAt: 1500,
        partResults: [
          { partId: "p1", label: "a", availableMarks: 2, awardedMarks: 1 },
          { partId: "p2", label: "b", availableMarks: 3, awardedMarks: null }
        ]
      })
    ];
    const s = computeQuestionAttemptStats(multipart, attempts);
    eq("multipart total includes partial", s.totalAttempts, 2);
    eq("multipart marked count excludes partial", s.markedCount, 1);
    check("multipart latest marked uses snapshot total", s.latestMarked.awardedMarks === 4 && s.latestMarked.availableMarks === 5 && s.latestMarked.pct === 80);
  }

  // invalid/negative/missing duration exclusion; log-past without timings must not show 0
  {
    const attempts = [
      att({ id: "a-logpast", questionId: "q1", awardedMarks: 2, availableMarks: 4, attemptedAt: 1000, startedAt: null, answeredAt: null }),
      att({ id: "a-neg", questionId: "q1", awardedMarks: 2, availableMarks: 4, attemptedAt: 900, startedAt: 5000, answeredAt: 4000 }),
      att({ id: "a-missing", questionId: "q1", awardedMarks: 2, availableMarks: 4, attemptedAt: 800, startedAt: 5000, answeredAt: null }),
      att({ id: "a-valid", questionId: "q1", awardedMarks: 2, availableMarks: 4, attemptedAt: 700, startedAt: 1000, answeredAt: 61000 })
    ];
    const s = computeQuestionAttemptStats("q1", attempts);
    check("invalid durations excluded", s.averageDurationMs === 60000);
    check("formatDurationMs null for missing", formatDurationMs(null) === null);
    check("formatDurationMs formats minutes/seconds", formatDurationMs(130000) === "2m 10s");
    check("formatDurationMs formats seconds", formatDurationMs(45000) === "45s");
    check("formatPct trims", formatPct(33.3333) === "33.3" && formatPct(75) === "75");
  }

  // bank-wide aggregation + unassigned/dangling/archived/orphan/mutation
  {
    const topics = [
      { id: "t1", title: "Algebra", subject: "Maths", subjectId: "" },
      { id: "t2", title: "Geometry", subject: "Maths", subjectId: "" }
    ];
    const subjects = [];
    const papers = [{ id: "p1", examBoard: "AQA", year: 2024, paper: "Paper 1" }];
    const questions = [
      q({ id: "q1", paperId: "p1", topicIds: ["t1", "missing-topic"], marks: 10 }), // dangling ignored, valid t1 remains
      q({ id: "q2", paperId: "p1", topicIds: ["t1", "t2"], marks: 10 }), // overlaps topics
      q({ id: "q3", paperId: "", topicIds: [], marks: 5 }), // no paper, unassigned topic/subject
      q({ id: "q4", paperId: "p1", topicIds: ["t2"], marks: 5, archivedAt: 9999 }), // archived excluded
    ];
    const attempts = [
      att({ id: "a1", questionId: "q1", availableMarks: 10, awardedMarks: 7, attemptedAt: 1000, startedAt: 100, answeredAt: 6100 }),
      att({ id: "a2", questionId: "q1", availableMarks: 10, awardedMarks: null, attemptedAt: 2000 }), // unmarked latest for q1
      att({ id: "a3", questionId: "q2", availableMarks: 10, awardedMarks: 5, attemptedAt: 3000, startedAt: 100, answeredAt: 10100 }),
      att({ id: "a4", questionId: "q4", availableMarks: 5, awardedMarks: 5, attemptedAt: 4000 }), // archived question -> excluded
      att({ id: "a-orphan", questionId: "missing-q", availableMarks: 5, awardedMarks: 5, attemptedAt: 5000 }) // orphan -> excluded
    ];
    const beforeQ = JSON.stringify(questions);
    const beforeA = JSON.stringify(attempts);
    const bank = computeBankAttemptStats({ questions, attempts, topics, subjects, papers });

    check("bank excludes archived and orphan", bank.overall.attemptsCount === 3);
    eq("bank questions total active only", bank.overall.questionsTotal, 3);
    eq("bank questions attempted", bank.overall.questionsAttempted, 2);
    eq("bank marked/unmarked counts", [bank.overall.markedCount, bank.overall.unmarkedCount], [2, 1]);
    check("bank marks earned/available", bank.overall.marksEarned === 12 && bank.overall.marksAvailable === 20);
    check("bank accuracy pct", Math.abs(bank.overall.accuracyPct - 60) < 0.0001);
    check("bank avg duration from valid only", bank.overall.averageDurationMs === 8000);
    check("bank last attempted includes unmarked and excludes archived/orphan", bank.overall.lastAttemptedAt === 3000);

    const paperRows = bank.byPaper;
    check("paper breakdown includes AQA and No paper", paperRows.some((r) => r.key === "p1") && paperRows.some((r) => r.key === "__none__"));
    const p1 = paperRows.find((r) => r.key === "p1");
    const none = paperRows.find((r) => r.key === "__none__");
    eq("paper p1 counts", [p1.questionsTotal, p1.questionsAttempted, p1.attemptsCount], [2, 2, 3]);
    eq("no paper counts", [none.questionsTotal, none.questionsAttempted, none.attemptsCount], [1, 0, 0]);

    const topicKeys = bank.byTopic.map((r) => r.key).sort();
    check("dangling topic ignored and real topics present", topicKeys.includes("t1") && topicKeys.includes("t2") && !topicKeys.includes("missing-topic"));
    check("unassigned topic present", topicKeys.includes("__unassigned__"));
    const t1 = bank.byTopic.find((r) => r.key === "t1");
    check("topic overlap counted in both groups", t1.questionsTotal === 2 && t1.attemptsCount === 3); // q1 has 2 attempts, q2 has 1

    const subjLabels = bank.bySubject.map((r) => r.label).sort();
    check("subject derived from topics and unassigned present", subjLabels.includes("Maths") && subjLabels.includes("Unassigned"));

    check("no mutation questions", JSON.stringify(questions) === beforeQ);
    check("no mutation attempts", JSON.stringify(attempts) === beforeA);

    // deterministic
    const bank2 = computeBankAttemptStats({ questions, attempts, topics, subjects, papers });
    eq("deterministic bank output", bank, bank2);
  }

  // no-attempts bank
  {
    const bank = computeBankAttemptStats({ questions: [q({ id: "q1" })], attempts: [], topics: [], subjects: [], papers: [] });
    check("bank hasAnyAttempts false", bank.hasAnyAttempts === false);
    eq("bank no attempts accuracy null", bank.overall.accuracyPct, null);
  }

  return { passed, failed };
}
