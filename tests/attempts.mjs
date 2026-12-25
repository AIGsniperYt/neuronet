// tests/attempts.mjs — pure exam attempt helpers (Slice 2). No IndexedDB.
import {
  normalizeExamAttempt,
  validateExamAttempt,
  sortExamAttempts,
  attemptsForQuestion,
  needsColdFlow,
  isColdFirstAttempt
} from "../src/tools/attemptsModel.js";

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), `\n      got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

export async function run() {
  const now = Date.parse("2026-12-25T09:00:00Z");
  const question = {
    id: "q1",
    priorExposure: "unseen",
    marks: 4,
    parts: [
      { id: "p1", label: "a", marks: 1 },
      { id: "p2", label: "b", marks: 3 }
    ]
  };

  // normalization / unmarked vs 0
  const unmarked = normalizeExamAttempt({
    id: "a1", questionId: "q1", availableMarks: 4, awardedMarks: "", answer: "  hello\nworld  ", attemptedAt: now, createdAt: now
  }, { now }).value;
  eq("blank awardedMarks normalizes to null", unmarked.awardedMarks, null);
  eq("answer markdown preserved/trimmed", unmarked.answer, "hello\nworld");

  const zero = validateExamAttempt({ id: "a2", questionId: "q1", availableMarks: 4, awardedMarks: 0, attemptedAt: now, createdAt: now }, { now });
  check("zero is a real mark", zero.ok === true && zero.value.awardedMarks === 0);

  const outOfRange = validateExamAttempt({ id: "a3", questionId: "q1", availableMarks: 4, awardedMarks: 5, attemptedAt: now, createdAt: now }, { now });
  check("out-of-range awarded marks rejected", outOfRange.ok === false);

  // part results derivation and bounds
  const partial = validateExamAttempt({
    id: "a4", questionId: "q1", attemptedAt: now, createdAt: now,
    partResults: [
      { partId: "p1", awardedMarks: 1 },
      { partId: "p2", awardedMarks: "" }
    ]
  }, { now, question });
  check("partial part marks keep total null", partial.ok === true && partial.value.awardedMarks === null);
  eq("part snapshots kept", partial.value.partResults.map((p) => [p.partId, p.availableMarks, p.awardedMarks]), [["p1", 1, 1], ["p2", 3, null]]);

  const full = validateExamAttempt({
    id: "a5", questionId: "q1", attemptedAt: now, createdAt: now,
    partResults: [
      { partId: "p1", awardedMarks: 0 },
      { partId: "p2", awardedMarks: 2 }
    ]
  }, { now, question });
  check("all-part marks sum total", full.ok === true && full.value.awardedMarks === 2);

  const badPart = validateExamAttempt({
    id: "a6", questionId: "q1", attemptedAt: now, createdAt: now,
    partResults: [
      { partId: "p1", awardedMarks: 2 }, // > 1
      { partId: "p2", awardedMarks: 1 }
    ]
  }, { now, question });
  check("part out-of-range rejected", badPart.ok === false);

  // historical snapshots survive later question edits
  const editedQuestion = {
    id: "q1",
    marks: 9,
    parts: [
      { id: "p2", label: "b", marks: 7 },
      { id: "p3", label: "c", marks: 2 }
    ]
  };
  const historical = validateExamAttempt({
    id: "a9", questionId: "q1", attemptedAt: now, createdAt: now,
    partResults: [
      { partId: "p1", label: "a", availableMarks: 1, awardedMarks: 1 },
      { partId: "p2", label: "b", availableMarks: 3, awardedMarks: 2 }
    ]
  }, { now, question: editedQuestion });
  eq("historical snapshot parts kept", historical.value.partResults.map((p) => [p.partId, p.availableMarks, p.awardedMarks]), [["p1", 1, 1], ["p2", 3, 2]]);
  eq("historical snapshot total kept", [historical.value.availableMarks, historical.value.awardedMarks], [4, 3]);

  // cold/seen derivation
  const attempts = [
    { id: "a-old", questionId: "q1", attemptedAt: now - 1000, createdAt: now - 1000, availableMarks: 4, awardedMarks: null, partResults: [] },
    { id: "a-new", questionId: "q1", attemptedAt: now, createdAt: now, availableMarks: 4, awardedMarks: 3, partResults: [] }
  ];
  check("needsColdFlow true for unseen with no attempts", needsColdFlow({ id: "q1", priorExposure: "unseen" }, []) === true);
  check("needsColdFlow false when attempt exists", needsColdFlow({ id: "q1", priorExposure: "unseen" }, attempts) === false);
  check("needsColdFlow false for seen question", needsColdFlow({ id: "q1", priorExposure: "seen" }, []) === false);
  check("first attempt is cold-first for unseen question", isColdFirstAttempt(question, attempts[0], attempts) === true);
  check("later attempt is not cold-first", isColdFirstAttempt(question, attempts[1], attempts) === false);
  check("seen question never cold-first", isColdFirstAttempt({ ...question, priorExposure: "seen" }, attempts[0], attempts) === false);

  // sorting/filtering
  const sorted = sortExamAttempts(attempts);
  eq("sorted desc by attemptedAt", sorted.map((a) => a.id), ["a-new", "a-old"]);
  eq("attemptsForQuestion filters", attemptsForQuestion([{ ...attempts[0] }, { ...attempts[1], questionId: "q2" }], "q1").map((a) => a.id), ["a-old"]);

  return { passed, failed };
}
