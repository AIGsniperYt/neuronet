import assert from "node:assert/strict";
import { createAssessmentRecord } from "../src/tools/assessmentModel.js";
import {
  calculateAssessmentPrioritySignal,
  DEFAULT_ASSESSMENT_PRIORITY_PROFILE
} from "../src/tools/assessmentPriorityPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

const now = Date.UTC(2026, 11, 18);
const todayDateKey = "2026-12-18";
function record(id, assessmentDate, overrides = {}) {
  return createAssessmentRecord({
    id,
    subjectId: "biology",
    title: id,
    assessmentDate,
    status: "active",
    topicIds: ["topic-membranes"],
    provenance: { confirmed: true, sourceType: "learner-confirmed" },
    ...overrides
  }, { now });
}
function signal(assessments, overrides = {}) {
  return calculateAssessmentPrioritySignal({
    assessments,
    subjectId: "biology",
    topicId: "topic-membranes",
    todayDateKey,
    ...overrides
  });
}


export async function run() {
  check("explicitly Topic-linked upcoming assessment produces a transparent signal", () => {
    const result = signal([record("mock", "2027-01-01")]);
    assert.equal(result.urgency, 0.5);
    assert.equal(result.contribution, 40);
    assert.equal(result.selectedAssessment.assessmentId, "mock");
    assert.match(result.reason, /14 days away/);
  });

  check("assessment urgency increases monotonically toward the assessment date", () => {
    const dates = [
      ["2027-01-15", 0],
      ["2027-01-01", 0.5],
      ["2026-12-25", 0.75],
      ["2026-12-19", 27 / 28],
      ["2026-12-18", 1]
    ];
    let previous = -1;
    for (const [date, expected] of dates) {
      const result = signal([record("assessment-" + date, date)]);
      assert.equal(result.urgency, expected);
      assert.ok(result.urgency >= previous);
      previous = result.urgency;
    }
  });

  check("same-subject assessments do not affect Topics without an explicit Topic association", () => {
    const unlinked = record("unlinked", "2026-12-19", { topicIds: [] });
    const result = signal([unlinked]);
    assert.equal(result.urgency, 0);
    assert.equal(result.contribution, 0);
    assert.equal(result.selectedAssessment, null);
  });

  check("explicit Topic associations produce a bounded assessment urgency signal", () => {
    const linked = record("topic-mock", "2026-12-25", {
      topicIds: ["topic-membranes"]
    });
    const result = signal([linked], { profile: { maximumContribution: 8 } });
    assert.equal(result.topicId, "topic-membranes");
    assert.equal(result.urgency, 0.75);
    assert.equal(result.contribution, 6);
    assert.equal(signal([linked], { topicId: "topic-transport", profile: { maximumContribution: 8 } }).contribution, 0);
  });

  check("subject mismatch, completed, cancelled, past and unconfirmed assessments contribute zero", () => {
    const valid = record("valid", "2026-12-19");
    const otherSubject = record("other-subject", "2026-12-19", { subjectId: "chemistry" });
    const completed = record("completed", "2026-12-19", { status: "completed" });
    const cancelled = record("cancelled", "2026-12-19", { status: "cancelled" });
    const past = record("past", "2026-12-17");
    const unconfirmed = {
      ...valid,
      id: "unconfirmed",
      provenance: { ...valid.provenance, confirmed: false }
    };
    const result = signal([otherSubject, completed, cancelled, past, unconfirmed]);
    assert.equal(result.contribution, 0);
    assert.equal(result.selectedAssessment, null);
  });

  check("nearest active assessment wins when several assessments map to the same Topic", () => {
    const result = signal([
      record("farther", "2027-01-01"),
      record("nearer", "2026-12-25"),
      record("same-date-later-id", "2026-12-25")
    ]);
    assert.equal(result.selectedAssessment.assessmentId, "nearer");
    assert.equal(result.urgency, 0.75);
  });

  check("preparation window and maximum contribution are configurable", () => {
    const result = signal([record("near", "2026-12-21")], {
      profile: { leadWindowDays: 14, maximumContribution: 50 }
    });
    assert.equal(result.urgency, 1 - 3 / 14);
    assert.equal(result.contribution, (1 - 3 / 14) * 50);
    assert.throws(() => signal([], { profile: { leadWindowDays: 0 } }), /between 1 and 365/);
    assert.throws(() => signal([], { profile: { maximumContribution: -1 } }), /non-negative/);
  });

  check("date ordinal preserves years below 0100 across the century boundary", () => {
    const result = calculateAssessmentPrioritySignal({
      assessments: [record("year-100", "0100-01-01")],
      subjectId: "biology",
      topicId: "topic-membranes",
      todayDateKey: "0099-12-31",
      profile: { leadWindowDays: 28, maximumContribution: 8 }
    });
    assert.equal(result.selectedAssessment.assessmentId, "year-100");
    assert.equal(result.selectedAssessment.daysUntil, 1);
    assert.equal(result.urgency, 27 / 28);
  });

  check("default profile is explicit and bounded", () => {
    assert.deepEqual(DEFAULT_ASSESSMENT_PRIORITY_PROFILE, {
      leadWindowDays: 28,
      maximumContribution: 80
    });
  });

  return { passed, failed };
}
