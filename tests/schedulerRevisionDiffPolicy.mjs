import assert from "node:assert/strict";
import { diffSchedulerPlanRevisions } from "../src/tools/schedulerRevisionDiffPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + (error?.stack || error?.message || error)); }
}
function revision(overrides = {}) {
  return {
    id: "revision-a",
    revisionNumber: 1,
    subjectId: "biology",
    subjectKey: "Biology",
    seriesKey: "scheduler:biology:mixed:mixed",
    activityMode: "mixed",
    examMode: "mixed",
    todayDateKey: "2026-12-17",
    horizonEndDateKey: "2026-12-23",
    sessions: [],
    deferred: [],
    unestimated: [],
    ...overrides
  };
}
function session(sessionId, itemIds, overrides = {}) {
  return {
    sessionId,
    sessionIndex: 1,
    dateKey: "2026-12-18",
    itemIds,
    estimatedStudyMs: 600000,
    slot: { startAt: 1000, endAt: 601000, windowSourceIds: ["window-a"] },
    deferral: null,
    ...overrides
  };
}

export async function run() {
  check("first revision has no fabricated predecessor or item changes", () => {
    const diff = diffSchedulerPlanRevisions(null, revision());
    assert.equal(diff.hasPreviousRevision, false);
    assert.deepEqual(diff.changes, []);
    assert.deepEqual(diff.counts, {
      added: 0, moved: 0, removed: 0, retained: 0,
      deferred: 0, unestimated: 0, reintroduced: 0
    });
  });

  check("unchanged placed items are retained while unestimated work stays explicit", () => {
    const before = revision({
      sessions: [session("session-a", ["memory:card-a", "exam-question:q1"])],
      unestimated: [{ id: "memory:node-a", activity: "memory", reason: "duration unknown" }]
    });
    const after = revision({
      id: "revision-b", revisionNumber: 2,
      sessions: [session("session-a", ["memory:card-a", "exam-question:q1"])],
      unestimated: [{ id: "memory:node-a", activity: "memory", reason: "duration unknown" }]
    });
    const diff = diffSchedulerPlanRevisions(before, after);
    assert.equal(diff.counts.retained, 2);
    assert.equal(diff.counts.unestimated, 1);
    assert.equal(diff.changes.length, 3);
    assert.ok(diff.changes.filter((entry) => entry.itemId !== "memory:node-a")
      .every((entry) => entry.action === "retained"));
    assert.equal(diff.changes.find((entry) => entry.itemId === "memory:node-a").action, "unestimated");
  });

  check("date, session or clock-slot changes are reported as moved", () => {
    const before = revision({
      sessions: [session("session-a", ["memory:card-a"])]
    });
    const after = revision({
      id: "revision-b", revisionNumber: 2,
      sessions: [session("session-b", ["memory:card-a"], {
        sessionIndex: 2,
        dateKey: "2026-12-20",
        slot: { startAt: 9000, endAt: 609000, windowSourceIds: ["window-b"] }
      })]
    });
    const diff = diffSchedulerPlanRevisions(before, after);
    assert.equal(diff.counts.moved, 1);
    assert.equal(diff.changes[0].previous.dateKey, "2026-12-18");
    assert.equal(diff.changes[0].current.dateKey, "2026-12-20");
  });

  check("new and no-longer-planned items are reported without implying source deletion", () => {
    const before = revision({
      sessions: [session("session-a", ["memory:retained", "memory:no-longer-planned"])]
    });
    const after = revision({
      id: "revision-b", revisionNumber: 2,
      sessions: [session("session-b", ["memory:retained", "memory:new"])]
    });
    const diff = diffSchedulerPlanRevisions(before, after);
    assert.equal(diff.counts.retained, 1);
    assert.equal(diff.counts.added, 1);
    assert.equal(diff.counts.removed, 1);
    const removed = diff.changes.find((entry) => entry.itemId === "memory:no-longer-planned");
    assert.equal(removed.action, "removed");
    assert.equal(removed.current, null);
  });

  check("deferred summary is merged with an unplaced session and never double-counted", () => {
    const before = revision({
      sessions: [session("session-a", ["memory:card-a"], {
        slot: null,
        deferral: { reason: "availability-unknown" }
      })],
      deferred: [{
        dateKey: "2026-12-18",
        itemIds: ["memory:card-a"],
        reason: "availability-unknown"
      }]
    });
    const after = revision({
      id: "revision-b", revisionNumber: 2,
      sessions: [session("session-b", ["memory:card-a"])]
    });
    const diff = diffSchedulerPlanRevisions(before, after);
    assert.equal(diff.changes.length, 1);
    assert.equal(diff.counts.reintroduced, 1);
    assert.equal(diff.changes[0].previous.status, "deferred");
    assert.equal(diff.changes[0].current.status, "placed");
  });

  check("new deferral and unestimated work retain explicit reasons", () => {
    const before = revision({
      sessions: [session("session-a", ["memory:card-a"])]
    });
    const after = revision({
      id: "revision-b", revisionNumber: 2,
      deferred: [{ dateKey: "2026-12-19", itemIds: ["memory:card-a"], reason: "no-window" }],
      unestimated: [{ id: "memory:node-a", activity: "memory", reason: "no-duration-evidence" }]
    });
    const diff = diffSchedulerPlanRevisions(before, after);
    assert.equal(diff.counts.deferred, 1);
    assert.equal(diff.counts.unestimated, 1);
    assert.equal(diff.changes.find((row) => row.itemId === "memory:card-a").current.reason, "no-window");
    assert.equal(diff.changes.find((row) => row.itemId === "memory:node-a").current.reason, "no-duration-evidence");
  });

  check("a changed selection mode is disclosed alongside item changes", () => {
    const before = revision({ sessions: [session("session-a", ["memory:card-a"])] });
    const after = revision({
      id: "revision-b", revisionNumber: 2, activityMode: "exam-only",
      seriesKey: "scheduler:biology:exam-only:mixed",
      sessions: [session("session-b", ["exam-question:q1"])]
    });
    const diff = diffSchedulerPlanRevisions(before, after);
    assert.equal(diff.scopeChanges.activityModeChanged, true);
    assert.equal(diff.scopeChanges.seriesChanged, true);
    assert.equal(diff.counts.added, 1);
    assert.equal(diff.counts.removed, 1);
  });

  check("different subjects and malformed revision inputs fail closed", () => {
    assert.throws(() => diffSchedulerPlanRevisions(revision(), revision({ subjectId: "chemistry" })),
      /same subject/);
    assert.throws(() => diffSchedulerPlanRevisions(null, null), /Current revision/);
  });

  check("comparison is read-only and does not mutate earlier snapshots", () => {
    const before = revision({
      sessions: [session("session-a", ["memory:card-a"])],
      deferred: [{ dateKey: "2026-12-19", itemIds: ["memory:card-b"], reason: "no-window" }]
    });
    const after = revision({
      id: "revision-b", revisionNumber: 2,
      sessions: [session("session-b", ["memory:card-a", "memory:card-c"])]
    });
    const beforeCopy = JSON.stringify(before);
    const afterCopy = JSON.stringify(after);
    diffSchedulerPlanRevisions(before, after);
    assert.equal(JSON.stringify(before), beforeCopy);
    assert.equal(JSON.stringify(after), afterCopy);
  });

  console.log("\\nScheduler revision diff policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
