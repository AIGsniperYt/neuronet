import assert from "node:assert/strict";
import {
  projectCommitmentWorkload
} from "../src/tools/commitmentWorkloadPolicy.js";

const todayKey = "2026-12-16";
function occurrence(id, dateKey, status, overrides = {}) {
  return {
    id: "commitment:" + id + ":" + dateKey,
    source: "recurring-commitment",
    sourceId: id,
    title: "Commitment " + id,
    subject: "Biology",
    subjectId: "biology",
    dateKey,
    status,
    recurrence: {
      frequency: "weekly",
      weekdays: [1, 3, 5],
      startDate: "2026-12-01",
      endDate: null
    },
    temporalMeaning: "dated-recurring-obligation",
    timeOfDay: null,
    estimatedDurationMs: null,
    fixedInterval: null,
    mayCreateHardBlock: false,
    ...overrides
  };
}

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("[PASS] " + name);
  } catch (error) {
    failed += 1;
    console.error("[FAIL] " + name + ": " + error.message);
  }
}

export async function run() {
  check("only open commitment occurrences due today enter the essential obligation floor", () => {
    const result = projectCommitmentWorkload({
      todayKey,
      occurrences: [
        occurrence("due-a", todayKey, "due"),
        occurrence("due-b", todayKey, "due")
      ]
    });
    assert.equal(result.policyVersion, 1);
    assert.equal(result.dueTodayCount, 2);
    assert.equal(result.unestimatedEssentialCount, 2);
    assert.equal(result.timedPlacementCount, 0);
    assert.equal(result.hardBlockCount, 0);
    assert.ok(result.dueToday.every((item) =>
      item.essential === true &&
      item.estimatedDurationMs === null &&
      item.timeOfDay === null &&
      item.fixedInterval === null &&
      item.mayCreateHardBlock === false &&
      item.deadlineState === "today"
    ));
  });

  check("completed and explicitly skipped commitments are cleared, not counted as open obligations", () => {
    const result = projectCommitmentWorkload({
      todayKey,
      occurrences: [
        occurrence("done", todayKey, "done"),
        occurrence("skipped", todayKey, "skipped"),
        occurrence("due", todayKey, "due")
      ]
    });
    assert.equal(result.completedTodayCount, 1);
    assert.equal(result.skippedTodayCount, 1);
    assert.equal(result.dueTodayCount, 1);
    assert.deepEqual(result.dueToday.map((item) => item.sourceId), ["due"]);
  });

  check("future scheduled occurrences remain forward context and never enter today's essential floor", () => {
    const result = projectCommitmentWorkload({
      todayKey,
      occurrences: [
        occurrence("tomorrow", "2026-12-17", "scheduled"),
        occurrence("next-week", "2026-12-21", "scheduled")
      ]
    });
    assert.equal(result.dueTodayCount, 0);
    assert.equal(result.unestimatedEssentialCount, 0);
    assert.equal(result.upcomingCount, 2);
    assert.ok(result.upcoming.every((item) =>
      item.temporalMeaning === "dated-recurring-obligation" &&
      item.estimatedDurationMs === null &&
      item.timeOfDay === null &&
      item.fixedInterval === null
    ));
  });

  check("past missed dates are not invented as due occurrences", () => {
    const result = projectCommitmentWorkload({
      todayKey,
      occurrences: [
        occurrence("historical-miss", "2026-12-15", "due")
      ]
    });
    assert.equal(result.dueTodayCount, 0);
    assert.equal(result.upcomingCount, 0);
  });

  check("malformed or non-commitment source rows are ignored", () => {
    const result = projectCommitmentWorkload({
      todayKey,
      occurrences: [
        null,
        occurrence("invalid-date", "2026-02-30", "due"),
        occurrence("todo-shaped", todayKey, "due", { source: "todo-task" }),
        occurrence("not-open", todayKey, "scheduled")
      ]
    });
    assert.equal(result.dueTodayCount, 0);
    assert.equal(result.upcomingCount, 0);
  });

  check("due commitments are deterministic and duplicate open occurrence IDs are rejected", () => {
    const result = projectCommitmentWorkload({
      todayKey,
      occurrences: [
        occurrence("zeta", todayKey, "due"),
        occurrence("alpha", todayKey, "due")
      ]
    });
    assert.deepEqual(result.dueToday.map((item) => item.sourceId), ["alpha", "zeta"]);
    const duplicate = occurrence("same", todayKey, "due");
    assert.throws(() => projectCommitmentWorkload({
      todayKey,
      occurrences: [duplicate, { ...duplicate }]
    }), /Duplicate commitment occurrence ID/);
  });

  check("date validation accepts early four-digit ISO years without 1900 remapping", () => {
    const result = projectCommitmentWorkload({
      todayKey: "0099-12-31",
      occurrences: [occurrence("early-year", "0099-12-31", "due")]
    });
    assert.equal(result.dueTodayCount, 1);
    assert.equal(result.dueToday[0].dateKey, "0099-12-31");
  });

  check("date key is required and validated as a real local calendar day", () => {
    assert.throws(() => projectCommitmentWorkload({ occurrences: [] }), /todayKey is required/);
    assert.throws(() => projectCommitmentWorkload({
      todayKey: "2026-02-30",
      occurrences: []
    }), /todayKey is required/);
  });

  console.log("\nCommitment workload policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
