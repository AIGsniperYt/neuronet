import assert from "node:assert/strict";
import { buildSchedulerHorizonDayPlans } from "../src/tools/schedulerHorizonPlanningPolicy.js";

const minute = 60_000;
const day = (dateKey, overrides = {}) => ({
  dateKey, availabilityDeclared: true, availabilityResolutionBlocked: false,
  hardAvailableMs: 60 * minute, freeIntervals: [{ startAt: Date.parse(dateKey + "T09:00:00Z"), endAt: Date.parse(dateKey + "T10:00:00Z"), windowSourceIds: [dateKey] }],
  ...overrides
});
const session = (index, id, duration = 20) => ({
  index, estimatedStudyMs: duration * minute, items: [{ id }]
});
const placement = ({ day: d, sessions }) => ({
  placements: sessions.slice(0, d.placeCount ?? sessions.length).map((s) => ({
    sessionIndex: s.index, dateKey: d.dateKey,
    startAt: Date.parse(d.dateKey + "T09:00:00Z"),
    endAt: Date.parse(d.dateKey + "T09:00:00Z") + s.estimatedStudyMs,
    windowSourceIds: [d.dateKey]
  })),
  deferred: sessions.slice(d.placeCount ?? sessions.length).map((s) => ({
    sessionIndex: s.index, reason: "no-contiguous-window-long-enough"
  }))
});

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  check("each future date gets a fresh plan with earlier placed item IDs excluded", () => {
    const calls = [];
    const result = buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-18"), day("2026-12-17")],
      initiallyAssignedItemIds: ["memory:today"],
      startSessionIndex: 4,
      buildDayPlan: ({ day: d, excludedItemIds }) => {
        calls.push({ dateKey: d.dateKey, excludedItemIds });
        const available = ["memory:a", "memory:b", "memory:c"]
          .filter((id) => !excludedItemIds.includes(id));
        return { sessions: available.length ? [session(1, available[0])] : [], dailyStudyBudgetMs: 30 * minute, selectedWorkloadTargetMs: 25 * minute };
      },
      placeDaySessions: placement
    });
    assert.deepEqual(calls.map((x) => x.dateKey), ["2026-12-17", "2026-12-18"]);
    assert.deepEqual(calls[0].excludedItemIds, ["memory:today"]);
    assert.ok(calls[1].excludedItemIds.includes("memory:a"));
    assert.deepEqual(result.entries.map((x) => [x.session.index, x.session.scheduledDateKey, x.session.items[0].id]), [
      [4, "2026-12-17", "memory:a"], [5, "2026-12-18", "memory:b"]
    ]);
  });

  check("unknown, blocked and zero-availability dates are not passed to a planner", () => {
    let calls = 0;
    const result = buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [
        day("2026-12-17", { availabilityDeclared: false }),
        day("2026-12-18", { availabilityResolutionBlocked: true }),
        day("2026-12-19", { hardAvailableMs: 0 })
      ],
      buildDayPlan: () => { calls += 1; return { sessions: [] }; },
      placeDaySessions: placement
    });
    assert.equal(calls, 0);
    assert.deepEqual(result.daySummaries.map((x) => x.status), [
      "availability-unknown", "availability-blocked", "no-permitted-time"
    ]);
  });

  check("an unplaceable session remains eligible and can be placed on a later date", () => {
    const calls = [];
    const result = buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17", { placeCount: 0 }), day("2026-12-18")],
      buildDayPlan: ({ day: d, excludedItemIds }) => {
        calls.push({ dateKey: d.dateKey, excludedItemIds });
        return { sessions: [session(1, "memory:carry")] };
      },
      placeDaySessions: placement
    });
    assert.equal(result.entries.length, 1);
    assert.equal(result.entries[0].session.scheduledDateKey, "2026-12-18");
    assert.ok(!calls[1].excludedItemIds.includes("memory:carry"));
    assert.deepEqual(result.deferred.map((x) => x.dateKey), ["2026-12-17"]);
  });

  check("session indexes are remapped across dates and recovery breaks follow their placed session", () => {
    const result = buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17"), day("2026-12-18")],
      startSessionIndex: 8,
      buildDayPlan: ({ day: d }) => ({
        sessions: [session(1, "memory:" + d.dateKey)],
        breaks: [{ afterSessionIndex: 1, recommendedDurationMs: 5 * minute }]
      }),
      placeDaySessions: placement
    });
    assert.deepEqual(result.entries.map((entry) => entry.session.index), [8, 9]);
    assert.deepEqual(result.breaks.map((item) => item.afterSessionIndex), [8, 9]);
    assert.deepEqual(result.breaks.map((item) => item.dateKey), ["2026-12-17", "2026-12-18"]);
  });

  check("future slots outside confirmed free intervals are rejected", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:outside")] }),
      placeDaySessions: ({ day: d, sessions }) => ({
        placements: [{
          sessionIndex: sessions[0].index,
          dateKey: d.dateKey,
          startAt: Date.parse(d.dateKey + "T10:00:00Z"),
          endAt: Date.parse(d.dateKey + "T10:20:00Z")
        }],
        deferred: []
      })
    }), /confirmed free interval/);
  });

  check("overlapping slots and slots shorter than their session estimates are rejected", () => {
    const makePlan = () => ({ sessions: [session(1, "memory:a"), session(2, "memory:b")] });
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: makePlan,
      placeDaySessions: ({ day: d, sessions }) => ({
        placements: sessions.map((s) => ({
          sessionIndex: s.index, dateKey: d.dateKey,
          startAt: Date.parse(d.dateKey + "T09:00:00Z"),
          endAt: Date.parse(d.dateKey + "T09:20:00Z")
        })),
        deferred: []
      })
    }), /must not overlap/);
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:short")] }),
      placeDaySessions: ({ day: d, sessions }) => ({
        placements: [{
          sessionIndex: sessions[0].index, dateKey: d.dateKey,
          startAt: Date.parse(d.dateKey + "T09:00:00Z"),
          endAt: Date.parse(d.dateKey + "T09:15:00Z")
        }],
        deferred: []
      })
    }), /match its session's estimated duration/);
  });

  check("a repeated candidate from a defective day planner is rejected", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17"), day("2026-12-18")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:repeat")] }),
      placeDaySessions: placement
    }), /repeated an item already assigned/);
  });

  check("duplicate candidate items within one future day are rejected even when unplaced", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17", { placeCount: 0 })],
      buildDayPlan: () => ({
        sessions: [session(1, "memory:duplicate"), session(2, "memory:duplicate")]
      }),
      placeDaySessions: placement
    }), /within the same date/);
  });

  check("dates are unique and ordered and every planned session has stable item IDs", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17"), day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [] }),
      placeDaySessions: placement
    }), /unique local dates/);
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "")] }),
      placeDaySessions: placement
    }), /stable item IDs/);
  });

  console.log("\nScheduler horizon day-planning policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
