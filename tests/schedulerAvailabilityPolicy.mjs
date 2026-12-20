import assert from "node:assert/strict";
import {
  SCHEDULER_AVAILABILITY_POLICY_VERSION,
  normalizeSchedulerAvailability,
  resolveSchedulerLocalDateTime,
  schedulerLocalDateKeyAt,
  buildSchedulerAvailabilitySnapshot
} from "../src/tools/schedulerAvailabilityPolicy.js";

const today = "2026-12-16"; // Wednesday
const id = (value) => "availability-" + value;

function config(overrides = {}) {
  return {
    timeZone: "Europe/London",
    weeklyWindows: [{
      id: id("wed"),
      weekday: 3,
      startTime: "09:00",
      endTime: "12:00"
    }],
    fixedEvents: [],
    ...overrides
  };
}

function fixedEvent(eventId, overrides = {}) {
  return {
    id: id(eventId),
    title: "Fixed event " + eventId,
    dateKey: today,
    startTime: "10:00",
    endTime: "10:30",
    timeZone: "Europe/London",
    source: "learner-entered",
    confirmed: true,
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
  check("Scheduler date validation and wall-clock resolution preserve early ISO years", () => {
    assert.deepEqual(
      resolveSchedulerLocalDateTime("0099-12-31", "09:30", "UTC"),
      [Date.parse("0099-12-31T09:30:00.000Z")]
    );
  });

  check("the Scheduler local date follows the configured IANA zone at UTC day boundaries", () => {
    const instant = Date.parse("2026-12-16T00:30:00Z");
    assert.equal(schedulerLocalDateKeyAt(instant, "Europe/London"), "2026-12-16");
    assert.equal(schedulerLocalDateKeyAt(instant, "America/Los_Angeles"), "2026-12-15");
    assert.equal(schedulerLocalDateKeyAt(instant, "Asia/Tokyo"), "2026-12-16");
  });

  check("sample weekly windows retain demo-default provenance without pretending they were learner-entered", () => {
    const result = normalizeSchedulerAvailability(config({
      weeklyWindows: [{
        id: id("demo"),
        weekday: 3,
        startTime: "16:00",
        endTime: "21:00",
        source: "demo-default"
      }]
    }));
    assert.equal(result.weeklyWindows[0].source, "demo-default");
    assert.equal(result.weeklyWindows[0].confirmed, true);
  });

  check("configuration normalises weekly windows and only learner-confirmed fixed events", () => {
    const result = normalizeSchedulerAvailability(config({
      fixedEvents: [fixedEvent("one")]
    }));
    assert.equal(result.policyVersion, SCHEDULER_AVAILABILITY_POLICY_VERSION);
    assert.equal(result.timeZone, "Europe/London");
    assert.equal(result.weeklyWindows.length, 1);
    assert.equal(result.fixedEvents.length, 1);
    assert.equal(result.fixedEvents[0].confirmed, true);
    assert.equal(result.fixedEvents[0].source, "learner-entered");
  });

  check("unconfirmed or imported items cannot create hard fixed-event blocks", () => {
    assert.throws(() => normalizeSchedulerAvailability(config({
      fixedEvents: [fixedEvent("unconfirmed", { confirmed: false })]
    })), /explicitly learner-entered and confirmed/);
    assert.throws(() => normalizeSchedulerAvailability(config({
      fixedEvents: [fixedEvent("imported", { source: "calendar-import" })]
    })), /explicitly learner-entered and confirmed/);
  });

  check("invalid timezone, date, time, overnight windows and duplicate IDs are rejected", () => {
    assert.throws(() => normalizeSchedulerAvailability(config({ timeZone: "Mars/Olympus" })), /recognised IANA zone/);
    assert.throws(() => normalizeSchedulerAvailability(config({
      fixedEvents: [fixedEvent("bad-date", { dateKey: "2026-02-30" })]
    })), /valid local YYYY-MM-DD/);
    assert.throws(() => normalizeSchedulerAvailability(config({
      weeklyWindows: [{ id: id("bad-time"), weekday: 3, startTime: "9am", endTime: "12:00" }]
    })), /HH:mm/);
    assert.throws(() => normalizeSchedulerAvailability(config({
      weeklyWindows: [{ id: id("overnight"), weekday: 3, startTime: "22:00", endTime: "02:00" }]
    })), /same local day/);
    assert.throws(() => normalizeSchedulerAvailability(config({
      fixedEvents: [fixedEvent("wed")]
    })), /IDs must be unique/);
  });

  check("a confirmed fixed event subtracts from a weekly availability window", () => {
    const result = buildSchedulerAvailabilitySnapshot({
      availability: config({ fixedEvents: [fixedEvent("lesson")] }),
      startDateKey: today,
      horizonDays: 1
    });
    assert.equal(result.policyVersion, 1);
    assert.equal(result.availabilityDeclared, true);
    assert.equal(result.today.availabilityMs, 3 * 60 * 60_000);
    assert.equal(result.today.hardBlockedMs, 30 * 60_000);
    assert.equal(result.today.hardAvailableMs, 150 * 60_000);
    assert.deepEqual(result.today.freeIntervals.map((item) => item.durationMs), [
      60 * 60_000,
      90 * 60_000
    ]);
  });

  check("overlapping availability windows and hard events are unioned without double-counting", () => {
    const result = buildSchedulerAvailabilitySnapshot({
      availability: config({
        weeklyWindows: [
          { id: id("first"), weekday: 3, startTime: "09:00", endTime: "11:00" },
          { id: id("second"), weekday: 3, startTime: "10:00", endTime: "12:00" }
        ],
        fixedEvents: [
          fixedEvent("lesson-a", { startTime: "10:00", endTime: "10:45" }),
          fixedEvent("lesson-b", { startTime: "10:30", endTime: "11:00" })
        ]
      }),
      startDateKey: today,
      horizonDays: 1
    });
    assert.equal(result.today.availabilityMs, 3 * 60 * 60_000);
    assert.equal(result.today.hardAvailableMs, 120 * 60_000);
    assert.equal(result.today.hardBlockedMs, 60 * 60_000);
    assert.equal(result.today.overlappingFixedEvents.length, 1);
    assert.deepEqual(result.today.overlappingFixedEvents[0], {
      leftId: id("lesson-a"),
      rightId: id("lesson-b"),
      startAt: Date.parse("2026-12-16T10:30:00Z"),
      endAt: Date.parse("2026-12-16T10:45:00Z")
    });
  });

  check("fixed events outside declared windows are visible but do not reduce permitted time", () => {
    const result = buildSchedulerAvailabilitySnapshot({
      availability: config({
        fixedEvents: [fixedEvent("evening", { startTime: "18:00", endTime: "19:00" })]
      }),
      startDateKey: today,
      horizonDays: 1
    });
    assert.equal(result.today.fixedEventCount, 1);
    assert.equal(result.today.hardBlockedMs, 0);
    assert.equal(result.today.hardAvailableMs, 3 * 60 * 60_000);
  });

  check("weekly windows are projected across their matching weekdays only", () => {
    const result = buildSchedulerAvailabilitySnapshot({
      availability: config(),
      startDateKey: today,
      horizonDays: 3
    });
    assert.deepEqual(result.days.map((day) => day.dateKey), [
      "2026-12-16", "2026-12-17", "2026-12-18"
    ]);
    assert.deepEqual(result.days.map((day) => day.hardAvailableMs), [
      3 * 60 * 60_000, 0, 0
    ]);
    assert.equal(result.endDateKey, "2026-12-18");
  });

  check("no configured windows remains explicitly undeclared instead of implying zero free time", () => {
    const result = buildSchedulerAvailabilitySnapshot({
      availability: config({ weeklyWindows: [] }),
      startDateKey: today,
      horizonDays: 1
    });
    assert.equal(result.availabilityDeclared, false);
    assert.equal(result.today.hasKnownAvailability, false);
    assert.equal(result.today.hardAvailableMs, 0);
  });

  check("DST spring gaps are rejected and do not create hard blocks", () => {
    const gap = resolveSchedulerLocalDateTime("2027-03-28", "01:30", "Europe/London");
    assert.deepEqual(gap, []);
    const result = buildSchedulerAvailabilitySnapshot({
      availability: config({
        weeklyWindows: [{
          id: id("dst-gap"),
          weekday: 0,
          startTime: "01:30",
          endTime: "02:30"
        }]
      }),
      startDateKey: "2027-03-28",
      horizonDays: 1
    });
    assert.equal(result.today.hardAvailableMs, 0);
    assert.equal(result.exclusions[0].reason, "nonexistent-local-time");
  });

  check("an unresolved confirmed fixed event fails closed for that day's permitted windows", () => {
    const result = buildSchedulerAvailabilitySnapshot({
      availability: config({
        weeklyWindows: [{
          id: id("sunday-window"),
          weekday: 0,
          startTime: "00:30",
          endTime: "03:00"
        }],
        fixedEvents: [fixedEvent("ambiguous-hard-block", {
          dateKey: "2026-10-25",
          startTime: "01:30",
          endTime: "02:30"
        })]
      }),
      startDateKey: "2026-10-25",
      horizonDays: 1
    });
    assert.equal(result.today.unresolvedFixedEventCount, 1);
    assert.equal(result.today.availabilityResolutionBlocked, true);
    assert.equal(result.today.hardAvailableMs, 0);
    assert.equal(result.today.hardBlockedMs, null);
    assert.deepEqual(result.today.freeIntervals, []);
  });

  check("a learner-selected repeated-time occurrence restores the confirmed fixed-event subtraction", () => {
    const result = buildSchedulerAvailabilitySnapshot({
      availability: config({
        weeklyWindows: [{
          id: id("sunday-window"),
          weekday: 0,
          startTime: "00:30",
          endTime: "03:00"
        }],
        fixedEvents: [fixedEvent("ambiguous-hard-block", {
          dateKey: "2026-10-25",
          startTime: "01:30",
          endTime: "02:30",
          disambiguation: "later"
        })]
      }),
      startDateKey: "2026-10-25",
      horizonDays: 1
    });
    assert.equal(result.today.unresolvedFixedEventCount, 0);
    assert.equal(result.today.availabilityResolutionBlocked, false);
    assert.ok(result.today.hardAvailableMs > 0);
    assert.equal(result.today.hardBlockedMs, 60 * 60_000);
  });

  check("fixed events must share the Scheduler availability timezone", () => {
    assert.throws(() => normalizeSchedulerAvailability(config({
      fixedEvents: [fixedEvent("other-zone", { timeZone: "America/Los_Angeles" })]
    })), /must match the Scheduler availability time zone/);
  });

  check("DST repeated times require explicit earlier/later disambiguation", () => {
    const repeated = resolveSchedulerLocalDateTime("2026-10-25", "01:30", "Europe/London");
    assert.equal(repeated.length, 2);
    const configWithAmbiguous = config({
      weeklyWindows: [{
        id: id("ambiguous"),
        weekday: 0,
        startTime: "01:30",
        endTime: "02:30"
      }]
    });
    const excluded = buildSchedulerAvailabilitySnapshot({
      availability: configWithAmbiguous,
      startDateKey: "2026-10-25",
      horizonDays: 1
    });
    assert.equal(excluded.today.hardAvailableMs, 0);
    assert.equal(excluded.exclusions[0].reason, "ambiguous-local-time-needs-disambiguation");

    const chosen = buildSchedulerAvailabilitySnapshot({
      availability: config({
        weeklyWindows: [{
          id: id("ambiguous"),
          weekday: 0,
          startTime: "01:30",
          endTime: "02:30",
          disambiguation: "later"
        }]
      }),
      startDateKey: "2026-10-25",
      horizonDays: 1
    });
    assert.ok(chosen.today.hardAvailableMs > 0);
  });

  console.log("\\nScheduler availability policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
