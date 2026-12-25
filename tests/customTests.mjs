// tests/customTests.mjs — pure Custom Test selection (Slice 3). No IndexedDB.
import { buildCustomTestCandidates, buildCustomTestSelection, eligibleCustomTestQuestions, questionTopicIds } from "../src/tools/customTestModel.js";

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
  marks: overrides.marks ?? 10,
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
  availableMarks: overrides.availableMarks ?? 10,
  awardedMarks: overrides.awardedMarks ?? null,
  partResults: overrides.partResults || [],
  answer: "",
  attemptedAt: overrides.attemptedAt ?? 100,
  startedAt: null,
  answeredAt: null,
  markedAt: overrides.markedAt ?? overrides.attemptedAt ?? 100,
  createdAt: overrides.createdAt ?? overrides.attemptedAt ?? 100,
  updatedAt: overrides.updatedAt ?? overrides.attemptedAt ?? 100
});

export async function run() {
  const questions = [
    q({ id: "q-new-unseen", createdAt: 1, topicIds: ["t1"], priorExposure: "unseen" }),
    q({ id: "q-new-seen", createdAt: 2, topicIds: ["t1"], priorExposure: "seen" }),
    q({ id: "q-weak", createdAt: 3, topicIds: ["t2"], priorExposure: "seen", paperId: "p1" }),
    q({ id: "q-strong", createdAt: 4, topicIds: ["t2"], priorExposure: "seen", paperId: "p1" }),
    q({ id: "q-unmarked", createdAt: 5, topicIds: ["t3"], priorExposure: "seen" }),
    q({ id: "q-cold-low", createdAt: 6, topicIds: ["t3"], priorExposure: "unseen" }),
    q({ id: "q-archived", createdAt: 7, topicIds: ["t1"], archivedAt: 99 }),
    q({ id: "q-unassigned", createdAt: 8, topicIds: [], parts: [{ id: "p1", label: "a", text: "x", marks: 10, markScheme: "m", topicIds: [] }] })
  ];
  const attempts = [
    att({ id: "a-weak", questionId: "q-weak", awardedMarks: 4, availableMarks: 10, attemptedAt: 200 }),
    att({ id: "a-strong", questionId: "q-strong", awardedMarks: 9, availableMarks: 10, attemptedAt: 200 }),
    att({ id: "a-unmarked", questionId: "q-unmarked", awardedMarks: null, availableMarks: 10, attemptedAt: 200 }),
    att({ id: "a-cold-low", questionId: "q-cold-low", awardedMarks: 2, availableMarks: 10, attemptedAt: 200 }) // cold-first only low
  ];

  // eligibility + filters
  eq("eligible excludes archived", eligibleCustomTestQuestions(questions).map((x) => x.id), ["q-new-unseen","q-new-seen","q-weak","q-strong","q-unmarked","q-cold-low","q-unassigned"]);
  eq("topic filter includes part/question topic ids", eligibleCustomTestQuestions(questions, { topicId: "t2" }).map((x) => x.id), ["q-weak","q-strong"]);
  eq("paper filter works", eligibleCustomTestQuestions(questions, { paperId: "p1" }).map((x) => x.id), ["q-weak","q-strong"]);
  eq("no-paper filter works", eligibleCustomTestQuestions(questions, { paperId: "__none__" }).map((x) => x.id), ["q-new-unseen","q-new-seen","q-unmarked","q-cold-low","q-unassigned"]);
  eq("questionTopicIds merges question+part ids", questionTopicIds(q({ topicIds:["t1","t2"], parts:[{topicIds:["t2","t3"]}] })), ["t1","t2","t3"]);

  // New mode
  const newSel = buildCustomTestSelection({ questions, attempts, mode: "new", count: 10 });
  eq("new mode selects only no-attempt questions preferring unseen", newSel.items.map((i) => i.questionId), ["q-new-unseen","q-unassigned","q-new-seen"]);
  check("new reason visible", newSel.items[0].reason.includes("New"));
  check("new attempt context present", newSel.items[0].attemptContext === "No information yet");

  // Weakness mode
  const weakSel = buildCustomTestSelection({ questions, attempts, mode: "weakness", count: 10 });
  eq("weakness selects latest marked below 60% only", weakSel.items.map((i) => i.questionId), ["q-weak"]);
  check("weakness ignores unmarked and tolerates cold-first-only low", !weakSel.items.find((i) => i.questionId === "q-unmarked") && !weakSel.items.find((i) => i.questionId === "q-cold-low"));
  check("weakness reason includes pct", weakSel.items[0].reason.includes("40%"));

  // Coverage mode
  const covSel = buildCustomTestSelection({ questions, attempts, mode: "coverage", count: 10 });
  check("coverage includes unassigned bucket", covSel.items.some((i) => i.questionId === "q-unassigned" && i.reason.includes("Unassigned")));
  check("coverage dedupes questions", new Set(covSel.items.map((i) => i.questionId)).size === covSel.items.length);
  check("coverage round-robin visits multiple buckets early", covSel.items.length >= 4);

  // Mixed mode
  const mixedSel = buildCustomTestSelection({ questions, attempts, mode: "mixed", count: 10 });
  check("mixed dedupes", new Set(mixedSel.items.map((i) => i.questionId)).size === mixedSel.items.length);
  check("mixed includes new and weakness and coverage/refill", ["q-new-unseen","q-weak","q-unassigned"].every((id) => mixedSel.items.some((i) => i.questionId === id)));
  check("mixed refills remaining eligible", mixedSel.items.length === 7); // 7 eligible total
  check("mixed reason labels source", mixedSel.items.some((i) => i.reason.startsWith("Mixed (")));

  // Selected mode
  const candidates = buildCustomTestCandidates({ questions, attempts, topics: [{ id: "t1", title: "Topic 1" }], topicId: "t1" });
  eq("selected candidates list all eligible filtered questions", candidates.map((c) => c.questionId), ["q-new-unseen","q-new-seen"]);
  check("selected candidates carry topic title and attempt context", candidates[0].topicTitles[0] === "Topic 1" && candidates[0].attemptContext === "No information yet");
  const noSel = buildCustomTestSelection({ questions, attempts, mode: "selected", selectedQuestionIds: [], count: 10 });
  check("selected empty prompts selection instead of claiming no eligible questions", noSel.items.length === 0 && noSel.note.includes("Select questions"));
  const selSel = buildCustomTestSelection({ questions, attempts, mode: "selected", selectedQuestionIds: ["q-strong","q-missing","q-archived","q-weak"], count: 10 });
  eq("selected keeps only eligible selected in deterministic order", selSel.items.map((i) => i.questionId), ["q-weak","q-strong"]);
  check("selected reason visible", selSel.items.every((i) => i.reason === "Selected by you"));
  const selOver = buildCustomTestSelection({ questions, attempts, mode: "selected", selectedQuestionIds: ["q-new-unseen","q-new-seen","q-weak"], count: 2 });
  eq("selected respects count cap", selOver.items.map((i) => i.questionId), ["q-new-unseen","q-new-seen"]);
  check("selected over-cap note explains truncation", selOver.note.includes("first 2 of 3 selected"));

  // Weakness edge cases: latest marked only, unmarked ignored, cold-first-only tolerated
  const weakQ = [
    q({ id: "w-cold-then-low", priorExposure: "unseen", createdAt: 1 }),
    q({ id: "w-cold-only-low", priorExposure: "unseen", createdAt: 2 }),
    q({ id: "w-earlier-low-latest-high", priorExposure: "seen", createdAt: 3 }),
    q({ id: "w-old-low-latest-unmarked", priorExposure: "seen", createdAt: 4 })
  ];
  const weakA = [
    att({ id: "wa1", questionId: "w-cold-then-low", awardedMarks: 2, attemptedAt: 100 }),
    att({ id: "wa2", questionId: "w-cold-then-low", awardedMarks: 3, attemptedAt: 200 }),
    att({ id: "wa3", questionId: "w-cold-only-low", awardedMarks: 1, attemptedAt: 100 }),
    att({ id: "wa4", questionId: "w-earlier-low-latest-high", awardedMarks: 1, attemptedAt: 100 }),
    att({ id: "wa5", questionId: "w-earlier-low-latest-high", awardedMarks: 9, attemptedAt: 200 }),
    att({ id: "wa6", questionId: "w-old-low-latest-unmarked", awardedMarks: 2, attemptedAt: 100 }),
    att({ id: "wa7", questionId: "w-old-low-latest-unmarked", awardedMarks: null, attemptedAt: 200 })
  ];
  const weakEdge = buildCustomTestSelection({ questions: weakQ, attempts: weakA, mode: "weakness", count: 10 });
  eq("weakness uses latest marked and sorts weakest first", weakEdge.items.map((i) => i.questionId), ["w-old-low-latest-unmarked","w-cold-then-low"]);
  check("weakness tolerates cold-first-only low and ignores later strong", !weakEdge.items.some((i) => ["w-cold-only-low","w-earlier-low-latest-high"].includes(i.questionId)));
  check("weakness context ignores later unmarked attempt", weakEdge.items[0].attemptContext === "Latest marked: 2/10 (20%)");

  // Coverage: multi-topic dedupe + round-robin limit across buckets
  const multiQ = [
    q({ id: "m1", topicIds: ["a","b"], createdAt: 1 }),
    q({ id: "m2", topicIds: ["b"], createdAt: 2 }),
    q({ id: "m3", topicIds: ["a"], createdAt: 3 })
  ];
  const multiSel = buildCustomTestSelection({ questions: multiQ, attempts: [], topics: [{ id: "a", title: "A" }, { id: "b", title: "B" }], mode: "coverage", count: 10 });
  eq("coverage dedupes multi-topic questions without losing others", multiSel.items.map((i) => i.questionId), ["m1","m2","m3"]);
  const rrSel = buildCustomTestSelection({ questions: [
    q({ id: "a1", topicIds: ["a"], createdAt: 1 }), q({ id: "a2", topicIds: ["a"], createdAt: 2 }),
    q({ id: "b1", topicIds: ["b"], createdAt: 3 }), q({ id: "b2", topicIds: ["b"], createdAt: 4 })
  ], attempts: [], mode: "coverage", count: 2 });
  eq("coverage limit round-robins across topic buckets", rrSel.items.map((i) => i.questionId), ["a1","b1"]);

  // count/shortage/deterministic
  const shortSel = buildCustomTestSelection({ questions, attempts, mode: "coverage", count: 99 });
  check("shortage reported when fewer eligible than requested", shortSel.shortage === true && shortSel.requestedCount === 50 && shortSel.eligibleCount === 7 && shortSel.items.length === 7);
  check("shortage note present", shortSel.note.includes("Only 7 eligible"));
  check("selected mode does not report shortage for user-limited selection", selSel.shortage === false);
  const detA = buildCustomTestSelection({ questions, attempts, mode: "mixed", count: 10 }).items.map((i) => i.questionId);
  const detB = buildCustomTestSelection({ questions, attempts, mode: "mixed", count: 10 }).items.map((i) => i.questionId);
  eq("deterministic ordering", detA, detB);

  // dangling topic id does not crash
  const dangling = buildCustomTestSelection({ questions: [q({ id:"qd", topicIds:["missing-topic"] })], attempts: [], topics: [], mode: "coverage", count: 5 });
  check("dangling topic does not crash", dangling.items.length === 1 && dangling.items[0].topicTitles[0] === "Unassigned" || dangling.items[0].topicIds.includes("missing-topic"));

  return { passed, failed };
}
