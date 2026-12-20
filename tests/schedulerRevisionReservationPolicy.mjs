import assert from "node:assert/strict";
import {
  SCHEDULER_REVISION_RESERVATION_POLICY_VERSION,
  collectSchedulerRevisionReservations,
  findSchedulerRevisionSequenceConflicts
} from "../src/tools/schedulerRevisionReservationPolicy.js";

const seriesKey = "scheduler:subject-biology:both:mixed";
const todayDateKey = "2026-12-17";
const horizonEndDateKey = "2026-12-23";
const now = Date.parse("2026-12-17T10:00:00Z");

function session(id, status, dateKey, itemIds, overrides = {}) {
  return {
    id,
    status,
    items: itemIds.map((itemId) => ({ id: itemId })),
    context: {
      subjectId: "subject-biology",
      planning: {
        activityMode: "both",
        examMode: "mixed",
        horizonPlanRevisionRef: {
          id: "revision-old",
          seriesKey,
          revisionNumber: 1
        },
        planningInputs: { plannedDateKey: dateKey },
        sessionPlacement: {
          dateKey,
          slot: dateKey ? {
            startAt: Date.parse(dateKey + "T11:00:00Z"),
            endAt: Date.parse(dateKey + "T11:30:00Z")
          } : null
        }
      }
    },
    ...overrides
  };
}

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  check("active and paused sessions reserve their items even when their original date is outside the horizon", () => {
    const result = collectSchedulerRevisionReservations({
      seriesKey, todayDateKey, horizonEndDateKey, now,
      sessions: [
        session("active-old", "active", "2026-12-10", ["memory:active"]),
        session("paused-old", "paused", "2026-12-11", ["exam-question:paused"])
      ]
    });
    assert.equal(result.policyVersion, SCHEDULER_REVISION_RESERVATION_POLICY_VERSION);
    assert.deepEqual(result.reservedItemIds, ["exam-question:paused", "memory:active"]);
    assert.deepEqual(result.reservations.map((row) => row.reason), [
      "active-session", "paused-session"
    ]);
  });

  check("ready and completed sessions inside the current horizon remain reserved", () => {
    const result = collectSchedulerRevisionReservations({
      seriesKey, todayDateKey, horizonEndDateKey, now,
      sessions: [
        session("ready-today", "ready", todayDateKey, ["memory:today"]),
        session("ready-future", "ready", "2026-12-19", ["exam-question:future"]),
        session("completed-future", "completed", "2026-12-20", ["memory:completed"])
      ]
    });
    assert.deepEqual(result.reservedItemIds, [
      "exam-question:future", "memory:completed", "memory:today"
    ]);
    assert.deepEqual(result.reservations.map((row) => row.reason), [
      "ready-session",
      "ready-session",
      "completed-session-in-horizon"
    ]);
  });

  check("stopped sessions release obligations but every still-ready session remains reserved", () => {
    const result = collectSchedulerRevisionReservations({
      seriesKey, todayDateKey, horizonEndDateKey, now,
      sessions: [
        session("stopped", "stopped", todayDateKey, ["memory:stopped"]),
        session("missed", "ready", todayDateKey, ["memory:missed"], {
          context: { subjectId: "subject-biology", planning: {
            activityMode: "both", examMode: "mixed",
            horizonPlanRevisionRef: { id: "revision-old", seriesKey, revisionNumber: 1 },
            planningInputs: { plannedDateKey: todayDateKey },
            sessionPlacement: { dateKey: todayDateKey, slot: {
              startAt: Date.parse("2026-12-17T08:00:00Z"),
              endAt: Date.parse("2026-12-17T09:00:00Z")
            } }
          } }
        }),
        session("ready-past", "ready", "2026-12-16", ["memory:past"]),
        session("ready-later", "ready", "2026-12-24", ["memory:later"]),
        session("completed-past", "completed", "2026-12-16", ["memory:completed-past"])
      ]
    });
    assert.deepEqual(result.reservedItemIds, ["memory:later", "memory:missed", "memory:past"]);
    assert.equal(result.reservedSessionCount, 3);
    assert.deepEqual(result.reservations.map((row) => row.reason), [
      "ready-session", "ready-session", "ready-session"
    ]);
  });

  check("only sessions with an exact revision reference for this series are reserved", () => {
    const matching = session("matching", "paused", "2026-12-18", ["memory:matching"]);
    const otherSeries = session("other-mode", "ready", "2026-12-18", ["memory:other"]);
    otherSeries.context.planning.activityMode = "exam-only";
    otherSeries.context.planning.horizonPlanRevisionRef.seriesKey =
      "scheduler:subject-biology:exam-only:mixed";
    const otherSubject = session("other-subject", "active", "2026-12-18", ["memory:other-subject"]);
    otherSubject.context.subjectId = "subject-chemistry";
    otherSubject.context.planning.horizonPlanRevisionRef.seriesKey =
      "scheduler:subject-chemistry:both:mixed";
    const noRevisionReference = session("unversioned", "paused", "2026-12-18", ["memory:unversioned"]);
    delete noRevisionReference.context.planning.horizonPlanRevisionRef;
    const result = collectSchedulerRevisionReservations({
      seriesKey, todayDateKey, horizonEndDateKey, now,
      sessions: [matching, otherSeries, otherSubject, noRevisionReference]
    });
    assert.deepEqual(result.reservedItemIds, ["memory:matching"]);
    assert.deepEqual(result.reservations.map((row) => row.sessionId), ["matching"]);
  });

  check("duplicate committed items are reported and all implicated IDs are reserved", () => {
    const result = collectSchedulerRevisionReservations({
      seriesKey, todayDateKey, horizonEndDateKey, now,
      sessions: [
        session("active-a", "active", "2026-12-10", ["memory:duplicate"]),
        session("paused-b", "paused", "2026-12-11", ["memory:duplicate", "memory:other"])
      ]
    });
    assert.deepEqual(result.reservedItemIds, ["memory:duplicate", "memory:other"]);
    assert.deepEqual(result.conflicts, [{
      itemId: "memory:duplicate",
      sessionIds: ["active-a", "paused-b"]
    }]);
  });

  check("reservation output is deterministic and detached from caller session records", () => {
    const input = [
      session("z-session", "ready", "2026-12-20", ["memory:z"]),
      session("a-session", "ready", "2026-12-18", ["memory:a"])
    ];
    const first = collectSchedulerRevisionReservations({
      seriesKey, todayDateKey, horizonEndDateKey, now, sessions: input
    });
    const second = collectSchedulerRevisionReservations({
      seriesKey, todayDateKey, horizonEndDateKey, now, sessions: input
    });
    assert.deepEqual(first, second);
    assert.deepEqual(first.reservations.map((row) => row.sessionId), ["a-session", "z-session"]);
    assert.deepEqual(input.map((row) => row.status), ["ready", "ready"]);
  });

  check("malformed series, dates, arrays and clock timestamps are rejected", () => {
    assert.throws(() => collectSchedulerRevisionReservations({
      seriesKey: "", todayDateKey, horizonEndDateKey, sessions: []
    }), /series key is required/);
    assert.throws(() => collectSchedulerRevisionReservations({
      seriesKey, todayDateKey: "2026-02-30", horizonEndDateKey, sessions: []
    }), /real calendar date/);
    assert.throws(() => collectSchedulerRevisionReservations({
      seriesKey, todayDateKey, horizonEndDateKey: "2026-12-16", sessions: []
    }), /cannot end before today/);
    assert.throws(() => collectSchedulerRevisionReservations({
      seriesKey, todayDateKey, horizonEndDateKey, sessions: {}, now
    }), /must be an array/);
    assert.throws(() => collectSchedulerRevisionReservations({
      seriesKey, todayDateKey, horizonEndDateKey, sessions: [], now: NaN
    }), /time must be finite/);
  });


  check("cross-device duplicate revision numbers are exposed while immutable revision IDs remain distinct", () => {
    const revisions = [
      { id: "device-a-rev-1", seriesKey, revisionNumber: 1, createdAt: 100 },
      { id: "device-b-rev-1", seriesKey, revisionNumber: 1, createdAt: 120 },
      { id: "device-a-rev-2", seriesKey, revisionNumber: 2, createdAt: 200 },
      { id: "other-series-rev-1", seriesKey: "scheduler:chemistry:both:mixed", revisionNumber: 1 }
    ];
    const result = findSchedulerRevisionSequenceConflicts(revisions, seriesKey);
    assert.deepEqual(result, [{
      revisionNumber: 1,
      revisions: [
        { id: "device-a-rev-1", createdAt: 100 },
        { id: "device-b-rev-1", createdAt: 120 }
      ],
      revisionIds: ["device-a-rev-1", "device-b-rev-1"]
    }]);
  });

  check("revision conflict detection is deterministic and rejects malformed collection or series inputs", () => {
    const input = [
      { id: "z-device", seriesKey, revisionNumber: 4, createdAt: 500 },
      { id: "a-device", seriesKey, revisionNumber: 4, createdAt: 400 }
    ];
    const first = findSchedulerRevisionSequenceConflicts(input, seriesKey);
    const second = findSchedulerRevisionSequenceConflicts(input, seriesKey);
    assert.deepEqual(first, second);
    assert.deepEqual(first[0].revisionIds, ["a-device", "z-device"]);
    assert.throws(() => findSchedulerRevisionSequenceConflicts({}, seriesKey), /must be an array/);
    assert.throws(() => findSchedulerRevisionSequenceConflicts([], ""), /series key is required/);
  });

  console.log("\\nScheduler revision reservation policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
