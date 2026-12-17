import assert from "node:assert/strict";
import {
  SCHEDULER_SESSION_PLACEMENT_POLICY_VERSION,
  placeSchedulerSessionsInAvailability,
  placeSchedulerSessionsAcrossHorizon
} from "../src/tools/schedulerSessionPlacementPolicy.js";

const minute = 60_000;
const base = Date.parse("2026-12-16T09:00:00Z");
const day = (overrides = {}) => ({
  dateKey: "2026-12-16",
  availabilityDeclared: true,
  availabilityResolutionBlocked: false,
  freeIntervals: [{ startAt: base, endAt: base + 120 * minute, windowSourceIds: ["window-a"] }],
  ...overrides
});
const session = (index, durationMinutes, ids = ["item-" + index]) => ({
  index, estimatedStudyMs: durationMinutes * minute, items: ids.map((id) => ({ id }))
});

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  check("sessions are placed in chronological order inside explicit permitted intervals", () => {
    const result = placeSchedulerSessionsInAvailability({
      sessions: [session(1, 30), session(2, 45)], availabilityDay: day(), timeZone: "Europe/London"
    });
    assert.equal(result.policyVersion, SCHEDULER_SESSION_PLACEMENT_POLICY_VERSION);
    assert.equal(result.status, "all-placed");
    assert.deepEqual(result.placements.map((row) => [row.startAt, row.endAt]), [
      [base, base + 30 * minute], [base + 30 * minute, base + 75 * minute]
    ]);
    assert.deepEqual(result.placements[0].windowSourceIds, ["window-a"]);
  });

  check("fixed-event gaps remain hard boundaries and sessions are never split across them", () => {
    const result = placeSchedulerSessionsInAvailability({
      sessions: [session(1, 45), session(2, 15)],
      availabilityDay: day({ freeIntervals: [
        { startAt: base, endAt: base + 30 * minute, windowSourceIds: ["morning"] },
        { startAt: base + 60 * minute, endAt: base + 120 * minute, windowSourceIds: ["afternoon"] }
      ] }),
      timeZone: "Europe/London"
    });
    assert.equal(result.placements.length, 2);
    assert.equal(result.placements[0].startAt, base + 60 * minute);
    assert.equal(result.placements[1].startAt, base + 105 * minute);
    assert.ok(result.placements.every((row) => row.endAt <= base + 120 * minute));
  });

  check("a session that cannot fit is deferred without consuming shorter later opportunities", () => {
    const result = placeSchedulerSessionsInAvailability({
      sessions: [session(1, 70), session(2, 20)],
      availabilityDay: day({ freeIntervals: [
        { startAt: base, endAt: base + 60 * minute, windowSourceIds: ["window-a"] }
      ] }),
      timeZone: "Europe/London"
    });
    assert.equal(result.status, "partially-placed");
    assert.deepEqual(result.deferred.map((row) => [row.sessionIndex, row.reason]), [
      [1, "no-contiguous-window-long-enough"]
    ]);
    assert.equal(result.placements[0].sessionIndex, 2);
    assert.equal(result.placements[0].startAt, base);
  });

  check("today's elapsed availability is removed before any new placement", () => {
    const result = placeSchedulerSessionsInAvailability({
      sessions: [session(1, 20)], availabilityDay: day(), timeZone: "Europe/London",
      notBeforeAt: base + 15 * minute
    });
    assert.equal(result.placements[0].startAt, base + 15 * minute);
  });

  check("unknown availability never produces invented clock times", () => {
    const result = placeSchedulerSessionsInAvailability({
      sessions: [session(1, 20)], availabilityDay: day({ availabilityDeclared: false }), timeZone: "Europe/London"
    });
    assert.equal(result.status, "availability-unknown");
    assert.deepEqual(result.placements, []);
    assert.equal(result.deferred[0].reason, "weekly-availability-not-declared");
  });

  check("unresolved fixed events fail closed even when a stale free interval is supplied", () => {
    const result = placeSchedulerSessionsInAvailability({
      sessions: [session(1, 20)], availabilityDay: day({ availabilityResolutionBlocked: true }), timeZone: "Europe/London"
    });
    assert.equal(result.status, "availability-blocked");
    assert.deepEqual(result.placements, []);
  });

  check("invalid and overlapping free intervals are rejected rather than silently repaired", () => {
    assert.throws(() => placeSchedulerSessionsInAvailability({
      sessions: [], availabilityDay: day({ freeIntervals: [{ startAt: base, endAt: base }] }), timeZone: "Europe/London"
    }), /end after it starts/);
    assert.throws(() => placeSchedulerSessionsInAvailability({
      sessions: [], availabilityDay: day({ freeIntervals: [
        { startAt: base, endAt: base + 60 * minute },
        { startAt: base + 30 * minute, endAt: base + 90 * minute }
      ] }), timeZone: "Europe/London"
    }), /must not overlap/);
  });

  check("missing duration stays unplaced and source inputs are not mutated", () => {
    const input = [session(1, 20), { index: 2, estimatedStudyMs: null, items: [{ id: "unknown" }] }];
    const before = structuredClone(input);
    const snapshot = day();
    const snapshotBefore = structuredClone(snapshot);
    const result = placeSchedulerSessionsInAvailability({ sessions: input, availabilityDay: snapshot, timeZone: "Europe/London" });
    assert.deepEqual(input, before);
    assert.deepEqual(snapshot, snapshotBefore);
    assert.equal(result.deferred[0].reason, "session-duration-is-not-trustworthy");
  });


  check("finite sessions spill into the next declared day without inventing additional work", () => {
    const tomorrow = base + 24 * 60 * minute;
    const snapshot = {
      timeZone: "Europe/London",
      days: [
        {
          dateKey: "2026-12-16", availabilityDeclared: true,
          availabilityResolutionBlocked: false, hardAvailableMs: 20 * minute,
          freeIntervals: [{ startAt: base, endAt: base + 20 * minute, windowSourceIds: ["today"] }]
        },
        {
          dateKey: "2026-12-17", availabilityDeclared: true,
          availabilityResolutionBlocked: false, hardAvailableMs: 60 * minute,
          freeIntervals: [{ startAt: tomorrow, endAt: tomorrow + 60 * minute, windowSourceIds: ["tomorrow"] }]
        }
      ]
    };
    const sessions = [session(1, 20), session(2, 15), session(3, 15)];
    const result = placeSchedulerSessionsAcrossHorizon({
      sessions, availabilitySnapshot: snapshot, dailyCapacityMs: 30 * minute, notBeforeAt: base
    });
    assert.equal(result.status, "all-placed");
    assert.equal(result.placements.length, sessions.length);
    assert.deepEqual(result.placements.map((row) => row.dateKey), [
      "2026-12-16", "2026-12-17", "2026-12-17"
    ]);
    assert.deepEqual(result.placements.map((row) => row.sessionIndex), [1, 2, 3]);
    assert.equal(result.daySummaries[1].placedStudyMs, 30 * minute);
    assert.equal(result.futureDaysUsed, 1);
    assert.equal(result.capacityBasis, "today-selected-daily-budget-as-provisional-future-day-ceiling");
  });

  check("the provisional daily budget prevents overpacking future dates despite longer free windows", () => {
    const tomorrow = base + 24 * 60 * minute;
    const snapshot = {
      timeZone: "Europe/London",
      days: [
        {
          dateKey: "2026-12-16", availabilityDeclared: true,
          availabilityResolutionBlocked: false, hardAvailableMs: 60 * minute,
          freeIntervals: [{ startAt: base, endAt: base + 60 * minute }]
        },
        {
          dateKey: "2026-12-17", availabilityDeclared: true,
          availabilityResolutionBlocked: false, hardAvailableMs: 180 * minute,
          freeIntervals: [{ startAt: tomorrow, endAt: tomorrow + 180 * minute }]
        }
      ]
    };
    const result = placeSchedulerSessionsAcrossHorizon({
      sessions: [session(1, 20), session(2, 20), session(3, 20)],
      availabilitySnapshot: snapshot, dailyCapacityMs: 30 * minute, notBeforeAt: base
    });
    assert.equal(result.placements.length, 2);
    assert.deepEqual(result.placements.map((row) => [row.dateKey, row.sessionIndex]), [
      ["2026-12-16", 1], ["2026-12-17", 2]
    ]);
    assert.deepEqual(result.deferred.map((row) => [row.sessionIndex, row.reason]), [
      [3, "daily-study-capacity-exhausted"]
    ]);
    assert.ok(result.daySummaries.every((day) => day.placedStudyMs <= (day.dailyCapacityMs || 0)));
  });

  check("elapsed time is excluded on day one before a session is carried to tomorrow", () => {
    const tomorrow = base + 24 * 60 * minute;
    const snapshot = {
      timeZone: "Europe/London",
      days: [
        {
          dateKey: "2026-12-16", availabilityDeclared: true,
          availabilityResolutionBlocked: false, hardAvailableMs: 30 * minute,
          freeIntervals: [{ startAt: base, endAt: base + 30 * minute }]
        },
        {
          dateKey: "2026-12-17", availabilityDeclared: true,
          availabilityResolutionBlocked: false, hardAvailableMs: 30 * minute,
          freeIntervals: [{ startAt: tomorrow, endAt: tomorrow + 30 * minute }]
        }
      ]
    };
    const result = placeSchedulerSessionsAcrossHorizon({
      sessions: [session(1, 20)], availabilitySnapshot: snapshot,
      dailyCapacityMs: 30 * minute, notBeforeAt: base + 15 * minute
    });
    assert.equal(result.placements[0].dateKey, "2026-12-17");
    assert.equal(result.placements[0].startAt, tomorrow);
  });

  check("future unknown availability is never treated as an empty confirmed calendar", () => {
    const snapshot = {
      timeZone: "Europe/London",
      days: [
        { dateKey: "2026-12-16", availabilityDeclared: false, freeIntervals: [] },
        { dateKey: "2026-12-17", availabilityDeclared: false, freeIntervals: [] }
      ]
    };
    const result = placeSchedulerSessionsAcrossHorizon({
      sessions: [session(1, 20)], availabilitySnapshot: snapshot,
      dailyCapacityMs: 30 * minute, notBeforeAt: base
    });
    assert.equal(result.status, "availability-unknown");
    assert.deepEqual(result.placements, []);
    assert.equal(result.deferred[0].reason, "weekly-availability-not-declared");
  });

  check("unresolved confirmed events block the horizon and duplicate dates are rejected", () => {
    const snapshot = {
      timeZone: "Europe/London",
      days: [
        {
          dateKey: "2026-12-16", availabilityDeclared: true,
          availabilityResolutionBlocked: true, hardAvailableMs: 0,
          freeIntervals: [{ startAt: base, endAt: base + 60 * minute }]
        }
      ]
    };
    const result = placeSchedulerSessionsAcrossHorizon({
      sessions: [session(1, 20)], availabilitySnapshot: snapshot,
      dailyCapacityMs: 30 * minute, notBeforeAt: base
    });
    assert.equal(result.status, "availability-blocked");
    assert.deepEqual(result.placements, []);
    assert.equal(result.deferred[0].reason, "unresolved-fixed-event-time");
    assert.throws(() => placeSchedulerSessionsAcrossHorizon({
      sessions: [session(1, 20)], availabilitySnapshot: {
        timeZone: "Europe/London", days: [
          { dateKey: "2026-12-16", availabilityDeclared: false },
          { dateKey: "2026-12-16", availabilityDeclared: false }
        ]
      }, dailyCapacityMs: 30 * minute
    }), /unique local dates/);
  });


  check("horizon dates are normalised chronologically before today's elapsed-time clipping", () => {
    const tomorrow = base + 24 * 60 * minute;
    const snapshot = {
      timeZone: "Europe/London",
      days: [
        {
          dateKey: "2026-12-17", availabilityDeclared: true,
          availabilityResolutionBlocked: false, hardAvailableMs: 30 * minute,
          freeIntervals: [{ startAt: tomorrow, endAt: tomorrow + 30 * minute }]
        },
        {
          dateKey: "2026-12-16", availabilityDeclared: true,
          availabilityResolutionBlocked: false, hardAvailableMs: 45 * minute,
          freeIntervals: [{ startAt: base, endAt: base + 45 * minute }]
        }
      ]
    };
    const result = placeSchedulerSessionsAcrossHorizon({
      sessions: [session(1, 20), session(2, 20)],
      availabilitySnapshot: snapshot,
      dailyCapacityMs: 30 * minute,
      notBeforeAt: base + 15 * minute
    });
    assert.deepEqual(result.placements.map((row) => row.dateKey), [
      "2026-12-16", "2026-12-17"
    ]);
    assert.equal(result.placements[0].startAt, base + 15 * minute);
    assert.equal(result.placements[1].startAt, tomorrow);
  });

  check("an empty finite plan remains a valid no-sessions result without a daily target", () => {
    const result = placeSchedulerSessionsAcrossHorizon({
      sessions: [],
      availabilitySnapshot: {
        timeZone: "Europe/London",
        days: [{ dateKey: "2026-12-16", availabilityDeclared: false, freeIntervals: [] }]
      },
      dailyCapacityMs: 0
    });
    assert.equal(result.status, "no-sessions");
    assert.deepEqual(result.placements, []);
    assert.deepEqual(result.deferred, []);
  });

  check("invalid IANA timezone and zero daily capacity are rejected", () => {
    const snapshot = {
      timeZone: "Not/A_Timezone",
      days: [{ dateKey: "2026-12-16", availabilityDeclared: true,
        availabilityResolutionBlocked: false, hardAvailableMs: 30 * minute,
        freeIntervals: [{ startAt: base, endAt: base + 30 * minute }] }]
    };
    assert.throws(() => placeSchedulerSessionsAcrossHorizon({
      sessions: [session(1, 10)], availabilitySnapshot: snapshot,
      dailyCapacityMs: 20 * minute
    }), /recognised IANA time zone/);
    assert.throws(() => placeSchedulerSessionsAcrossHorizon({
      sessions: [session(1, 10)], availabilitySnapshot: { ...snapshot, timeZone: "Europe/London" },
      dailyCapacityMs: 0
    }), /positive duration/);
  });

  console.log("\nScheduler session placement/carry-over policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
