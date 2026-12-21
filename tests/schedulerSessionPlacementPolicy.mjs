import assert from "node:assert/strict";
import {
  SCHEDULER_SESSION_PLACEMENT_POLICY_VERSION,
  buildSchedulerOwnedTimeline,
  placeSchedulerSessionsInAvailability,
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

  check("recovery is a real timeline interval and consumes permitted clock time", () => {
    const result = placeSchedulerSessionsInAvailability({
      sessions: [session(1, 30), session(2, 20)],
      recoveryBreaks: [{ afterSessionIndex: 1, recommendedDurationMs: 10 * minute, reason: "sustained-study-recovery" }],
      availabilityDay: day(), timeZone: "Europe/London"
    });
    assert.deepEqual(result.timeline.map((row) => [row.type, row.startAt, row.endAt]), [
      ["work", base, base + 30 * minute],
      ["recovery", base + 30 * minute, base + 40 * minute],
      ["work", base + 40 * minute, base + 60 * minute]
    ]);
    assert.equal(result.recoveryBreaks[0].durationMs, 10 * minute);
  });

  check("a session is deferred when its required recovery cannot fit before the window ends", () => {
    const result = placeSchedulerSessionsInAvailability({
      sessions: [session(1, 30)],
      recoveryBreaks: [{ afterSessionIndex: 1, recommendedDurationMs: 10 * minute }],
      availabilityDay: day({ freeIntervals: [
        { startAt: base, endAt: base + 35 * minute, windowSourceIds: ["window-a"] }
      ] }),
      timeZone: "Europe/London"
    });
    assert.equal(result.placements.length, 0);
    assert.equal(result.recoveryBreaks.length, 0);
    assert.equal(result.deferred[0].reason, "session-and-required-recovery-do-not-fit-one-permitted-window");
  });

  check("owned timeline includes fixed blocks, placed recovery and deliberately unallocated permitted time", () => {
    const programmeStart = base + 7 * 60 * minute;
    const result = buildSchedulerOwnedTimeline({
      timeZone: "Europe/London",
      days: [{
        dateKey: "2026-12-16",
        availabilityDeclared: true,
        availabilityResolutionBlocked: false,
        freeIntervals: [
          { startAt: programmeStart, endAt: programmeStart + 60 * minute, windowSourceIds: ["window-a"] },
          { startAt: programmeStart + 80 * minute, endAt: programmeStart + 240 * minute, windowSourceIds: ["window-a"] }
        ],
        fixedEvents: [
          { sourceId: "event-a", label: "Lesson", startAt: programmeStart + 60 * minute, endAt: programmeStart + 75 * minute },
          { sourceId: "event-b", label: "Travel", startAt: programmeStart + 70 * minute, endAt: programmeStart + 80 * minute }
        ]
      }],
      placements: [{ dateKey: "2026-12-16", startAt: programmeStart, endAt: programmeStart + 30 * minute, durationMs: 30 * minute }],
      recoveryBreaks: [{ dateKey: "2026-12-16", startAt: programmeStart + 30 * minute, endAt: programmeStart + 40 * minute, durationMs: 10 * minute }]
    });
    assert.deepEqual(result.map((row) => row.type), ["work", "recovery", "unallocated", "fixed", "unallocated"]);
    assert.equal(result.reduce((sum, row) => sum + row.durationMs, 0), 240 * minute);
    assert.equal(result[2].durationMs, 20 * minute);
    assert.equal(result[3].endAt - result[3].startAt, 20 * minute);
    assert.deepEqual(result[3].sourceIds, ["event-a", "event-b"]);
    assert.ok(result.every((row) => row.timeZone === "Europe/London"));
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


  console.log("\nScheduler session placement policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
