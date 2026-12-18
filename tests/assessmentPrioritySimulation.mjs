import assert from "node:assert/strict";
import { createAssessmentRecord } from "../src/tools/assessmentModel.js";
import { calculateAssessmentPrioritySignal } from "../src/tools/assessmentPriorityPolicy.js";
import { DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS } from "../src/tools/learningTargetPriorityPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

const today = "2026-12-18";
const now = Date.UTC(2026, 11, 18);
function score(daysUntil) {
  const date = new Date(now + daysUntil * 86400000).toISOString().slice(0, 10);
  const assessment = createAssessmentRecord({
    id: "assessment-" + daysUntil,
    subjectId: "biology",
    title: "Biology mock",
    assessmentDate: date,
    status: "active",
    targetIds: ["biology:osmosis"],
    provenance: { confirmed: true, sourceType: "learner-confirmed" }
  }, { now });
  return calculateAssessmentPrioritySignal({
    assessments: [assessment],
    subjectId: "biology",
    targetId: "biology:osmosis",
    todayDateKey: today
  });
}

export async function run() {
  check("assessment contribution is zero at the preparation-window boundary", () => {
    assert.equal(score(28).contribution, 0);
  });

  check("two-week assessment urgency remains below existing due and application-gap factors", () => {
    const contribution = score(14).contribution;
    assert.equal(contribution, 40);
    assert.ok(contribution < DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS.applicationCoverageGap);
    assert.ok(contribution < DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS.due);
  });

  check("one-week urgency overtakes ordinary due and application-gap signals", () => {
    const contribution = score(7).contribution;
    assert.equal(contribution, 60);
    assert.ok(contribution > DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS.applicationCoverageGap);
    assert.ok(contribution > DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS.due);
  });

  check("assessment-day urgency remains below explicit learner selection and unfinished obligations", () => {
    const contribution = score(0).contribution;
    assert.equal(contribution, 80);
    assert.ok(contribution < DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS.userSelected);
    assert.ok(contribution < DEFAULT_LEARNING_TARGET_PRIORITY_WEIGHTS.futureObligation);
  });

  check("synthetic urgency curve is monotonic and bounded from 0 to 80", () => {
    const values = [28, 21, 14, 7, 3, 1, 0].map((days) => score(days).contribution);
    assert.deepEqual(values, [...values].sort((left, right) => left - right));
    assert.equal(values[0], 0);
    assert.equal(values.at(-1), 80);
  });

  return { passed, failed };
}
