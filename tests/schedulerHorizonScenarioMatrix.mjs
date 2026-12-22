import assert from "node:assert/strict";
import { buildSchedulerAvailabilitySnapshot } from "../src/tools/schedulerAvailabilityPolicy.js";
import { placeSchedulerSessionsInAvailability } from "../src/tools/schedulerSessionPlacementPolicy.js";
import { buildSchedulerHorizonDayPlans } from "../src/tools/schedulerHorizonPlanningPolicy.js";
import { buildMixedLearningSessionPlan } from "../src/tools/mixedLearningSessionPolicy.js";

const minute = 60_000;

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("[PASS] " + name);
  } catch (error) {
    failed += 1;
    console.error("[FAIL] " + name + ": " + (error && error.stack || error.message || error));
  }
}

function session(index, id, durationMinutes = 30) {
  return {
    index,
    estimatedStudyMs: durationMinutes * minute,
    items: [{ id }]
  };
}

function assertGlobalInvariants(result, snapshot) {
  // Deterministic date ordering.
  const dateKeys = result.daySummaries.map((d) => d.dateKey);
  assert.deepEqual([...dateKeys].sort(), dateKeys);

  // Unique item assignment across all placed entries.
  const allPlacedItemIds = result.entries.flatMap((e) => e.session.items.map((i) => i.id));
  assert.equal(new Set(allPlacedItemIds).size, allPlacedItemIds.length);

  // Entries match assignedItemIds.
  assert.deepEqual([...allPlacedItemIds].sort(), result.assignedItemIds);

  // No placement on unknown/blocked/no-time days.
  const blocked = new Set(
    result.daySummaries
      .filter((d) => ["availability-unknown", "availability-blocked", "no-permitted-time"].includes(d.status))
      .map((d) => d.dateKey)
  );
  for (const entry of result.entries) {
    assert.equal(blocked.has(entry.session.scheduledDateKey), false, "placed on blocked/unknown day " + entry.session.scheduledDateKey);
  }

  // Per-entry slot invariants.
  for (const entry of result.entries) {
    const s = entry.session;
    const p = entry.placement;
    assert.equal(p.dateKey, s.scheduledDateKey);
    assert.equal(p.endAt - p.startAt, s.estimatedStudyMs, "duration mismatch for " + s.items[0].id);
    assert.ok(Number.isFinite(p.startAt) && Number.isFinite(p.endAt));
    // Placement must fit inside one free interval of that day.
    const day = snapshot.days.find((d) => d.dateKey === p.dateKey);
    assert.ok(day, "missing snapshot day for " + p.dateKey);
    const fits = (day.freeIntervals || []).some((interval) => p.startAt >= interval.startAt && p.endAt <= interval.endAt);
    assert.equal(fits, true, "placement outside confirmed free interval for " + s.items[0].id + " on " + p.dateKey);
  }

  // No overlapping placements within same date.
  const byDate = new Map();
  for (const entry of result.entries) {
    const key = entry.session.scheduledDateKey;
    const rows = byDate.get(key) || [];
    rows.push(entry.placement);
    byDate.set(key, rows);
  }
  for (const [dateKey, rows] of byDate) {
    const sorted = [...rows].sort((a, b) => a.startAt - b.startAt);
    for (let i = 1; i < sorted.length; i += 1) {
      assert.ok(sorted[i].startAt >= sorted[i - 1].endAt, "overlap on " + dateKey);
    }
  }
}

function planWithRealPolicies({ snapshot, sessionsByDay, breaksByDay = {}, startSessionIndex = 1, todayDateKey }) {
  return buildSchedulerHorizonDayPlans({
    todayDateKey,
    days: snapshot.days,
    startSessionIndex,
    buildDayPlan: ({ day }) => {
      const sessions = (sessionsByDay[day.dateKey] || []).map((s, idx) => ({
        ...s,
        index: idx + 1
      }));
      return { sessions, breaks: breaksByDay[day.dateKey] || [] };
    },
    placeDaySessions: ({ day, dayPlan, sessions }) => {
      const placed = placeSchedulerSessionsInAvailability({
        sessions,
        recoveryBreaks: dayPlan.breaks,
        availabilityDay: day,
        timeZone: snapshot.timeZone
      });
      return {
        placements: placed.placements.map((p) => ({
          sessionIndex: p.sessionIndex,
          dateKey: p.dateKey,
          startAt: p.startAt,
          endAt: p.endAt,
          windowSourceIds: p.windowSourceIds
        })),
        deferred: placed.deferred.map((d) => ({
          sessionIndex: d.sessionIndex,
          reason: d.reason
        })),
        recoveryBreaks: placed.recoveryBreaks
      };
    }
  });
}

export async function run() {
  check("spring DST week (Europe/London) keeps deterministic 7-day ordering and valid placements", () => {
    // Europe/London springs forward 2027-03-28 01:00 -> 02:00.
    const snapshot = buildSchedulerAvailabilitySnapshot({
      availability: {
        timeZone: "Europe/London",
        weeklyWindows: [
          { id: "mon", weekday: 1, startTime: "09:00", endTime: "10:00" },
          { id: "tue", weekday: 2, startTime: "09:00", endTime: "10:00" },
          { id: "wed", weekday: 3, startTime: "09:00", endTime: "10:00" },
          { id: "thu", weekday: 4, startTime: "09:00", endTime: "10:00" },
          { id: "fri", weekday: 5, startTime: "09:00", endTime: "10:00" },
          { id: "sat", weekday: 6, startTime: "09:00", endTime: "10:00" },
          { id: "sun", weekday: 0, startTime: "09:00", endTime: "10:00" }
        ],
        fixedEvents: []
      },
      startDateKey: "2027-03-25", // Thursday
      horizonDays: 7
    });
    assert.equal(snapshot.days.length, 7);
    const result = planWithRealPolicies({
      snapshot,
      todayDateKey: "2027-03-24",
      sessionsByDay: {
        "2027-03-25": [session(1, "mem:thu", 30)],
        "2027-03-26": [session(1, "mem:fri", 30)],
        "2027-03-27": [session(1, "mem:sat", 30)],
        "2027-03-28": [session(1, "mem:sun-dst", 30)], // DST spring day
        "2027-03-29": [session(1, "mem:mon", 30)],
        "2027-03-30": [session(1, "mem:tue", 30)],
        "2027-03-31": [session(1, "mem:wed", 30)]
      }
    });
    assert.deepEqual(result.daySummaries.map((d) => d.dateKey), [
      "2027-03-25", "2027-03-26", "2027-03-27", "2027-03-28", "2027-03-29", "2027-03-30", "2027-03-31"
    ]);
    // All should place (9am window is unaffected by 01:00 jump).
    assert.equal(result.entries.length, 7);
    assertGlobalInvariants(result, snapshot);
    // DST day is placed at 09:00 local (08:00 UTC after spring forward).
    const dstEntry = result.entries.find((e) => e.session.scheduledDateKey === "2027-03-28");
    assert.ok(dstEntry);
    assert.equal(dstEntry.placement.startAt, Date.parse("2027-03-28T08:00:00Z"));
    assert.equal(dstEntry.placement.endAt, Date.parse("2027-03-28T08:30:00Z"));
  });

  check("autumn DST repeated-hour week requires disambiguation for ambiguous windows and remains deterministic", () => {
    // Europe/London falls back 2026-10-25 02:00 -> 01:00 (01:30 occurs twice).
    const snapshot = buildSchedulerAvailabilitySnapshot({
      availability: {
        timeZone: "Europe/London",
        weeklyWindows: [
          { id: "mon", weekday: 1, startTime: "09:00", endTime: "10:00" },
          { id: "tue", weekday: 2, startTime: "09:00", endTime: "10:00" },
          { id: "wed", weekday: 3, startTime: "09:00", endTime: "10:00" },
          { id: "thu", weekday: 4, startTime: "09:00", endTime: "10:00" },
          { id: "fri", weekday: 5, startTime: "09:00", endTime: "10:00" },
          { id: "sat", weekday: 6, startTime: "09:00", endTime: "10:00" },
          // Ambiguous window on DST day - explicitly disambiguated to earlier occurrence.
          { id: "sun-early", weekday: 0, startTime: "01:30", endTime: "02:00", disambiguation: "earlier" }
        ],
        fixedEvents: []
      },
      startDateKey: "2026-10-22", // Thursday
      horizonDays: 7
    });
    const result = planWithRealPolicies({
      snapshot,
      todayDateKey: "2026-10-21",
      sessionsByDay: {
        "2026-10-22": [session(1, "mem:thu", 20)],
        "2026-10-23": [session(1, "mem:fri", 20)],
        "2026-10-24": [session(1, "mem:sat", 20)],
        "2026-10-25": [session(1, "mem:sun-dst", 20)],
        "2026-10-26": [session(1, "mem:mon", 20)],
        "2026-10-27": [session(1, "mem:tue", 20)],
        "2026-10-28": [session(1, "mem:wed", 20)]
      }
    });
    assert.equal(result.entries.length, 7);
    assertGlobalInvariants(result, snapshot);
    const dstEntry = result.entries.find((e) => e.session.scheduledDateKey === "2026-10-25");
    assert.ok(dstEntry);
    // Earlier 01:30 BST = 00:30 UTC.
    assert.equal(dstEntry.placement.startAt, Date.parse("2026-10-25T00:30:00Z"));
    assert.equal(dstEntry.placement.endAt, Date.parse("2026-10-25T00:50:00Z"));

    // Without disambiguation the ambiguous window is explicitly excluded (not guessed/placed).
    const ambiguous = buildSchedulerAvailabilitySnapshot({
      availability: {
        timeZone: "Europe/London",
        weeklyWindows: [
          { id: "sun-ambiguous", weekday: 0, startTime: "01:30", endTime: "02:00" }
        ],
        fixedEvents: []
      },
      startDateKey: "2026-10-25",
      horizonDays: 1
    });
    assert.equal(ambiguous.days[0].hardAvailableMs, 0);
    assert.equal(ambiguous.days[0].availabilityDeclared, true);
    assert.ok(ambiguous.exclusions.some((e) => e.reason === "ambiguous-local-time-needs-disambiguation"));
    const blocked = planWithRealPolicies({
      snapshot: ambiguous,
      todayDateKey: "2026-10-24",
      sessionsByDay: { "2026-10-25": [session(1, "mem:blocked", 20)] }
    });
    assert.equal(blocked.entries.length, 0);
    assert.equal(blocked.daySummaries[0].status, "no-permitted-time");
    assertGlobalInvariants(blocked, ambiguous);
  });

  check("multiple weekly windows and overlapping confirmed fixed events yield only confirmed free-interval placements", () => {
    const snapshot = buildSchedulerAvailabilitySnapshot({
      availability: {
        timeZone: "Europe/London",
        weeklyWindows: [
          { id: "morning", weekday: 2, startTime: "09:00", endTime: "11:00" }, // Tuesday
          { id: "afternoon", weekday: 2, startTime: "14:00", endTime: "16:00" }
        ],
        fixedEvents: [
          { id: "meeting-a", title: "Meeting A", dateKey: "2026-12-15", startTime: "09:30", endTime: "10:15", timeZone: "Europe/London", source: "learner-entered", confirmed: true },
          { id: "meeting-b", title: "Meeting B", dateKey: "2026-12-15", startTime: "10:00", endTime: "10:30", timeZone: "Europe/London", source: "learner-entered", confirmed: true },
          { id: "lesson", title: "Lesson", dateKey: "2026-12-15", startTime: "14:30", endTime: "15:00", timeZone: "Europe/London", source: "learner-entered", confirmed: true }
        ]
      },
      startDateKey: "2026-12-15",
      horizonDays: 1
    });
    // Free intervals should be: 09:00-09:30, 10:30-11:00, 14:00-14:30, 15:00-16:00
    assert.deepEqual(snapshot.days[0].freeIntervals.map((i) => [i.startAt, i.endAt]), [
      [Date.parse("2026-12-15T09:00:00Z"), Date.parse("2026-12-15T09:30:00Z")],
      [Date.parse("2026-12-15T10:30:00Z"), Date.parse("2026-12-15T11:00:00Z")],
      [Date.parse("2026-12-15T14:00:00Z"), Date.parse("2026-12-15T14:30:00Z")],
      [Date.parse("2026-12-15T15:00:00Z"), Date.parse("2026-12-15T16:00:00Z")]
    ]);

    const result = planWithRealPolicies({
      snapshot,
      todayDateKey: "2026-12-14",
      sessionsByDay: {
        "2026-12-15": [
          session(1, "mem:1", 30), // fits 09:00-09:30
          session(2, "mem:2", 30), // fits 10:30-11:00
          session(3, "mem:3", 30), // fits 14:00-14:30
          session(4, "mem:4", 60)  // fits 15:00-16:00
        ]
      }
    });
    assert.equal(result.entries.length, 4);
    assertGlobalInvariants(result, snapshot);
    // Ensure no placement lands inside the blocked meeting/lesson periods.
    for (const entry of result.entries) {
      const { startAt, endAt } = entry.placement;
      assert.equal(startAt < Date.parse("2026-12-15T10:15:00Z") && endAt > Date.parse("2026-12-15T09:30:00Z"), false);
      assert.equal(startAt < Date.parse("2026-12-15T15:00:00Z") && endAt > Date.parse("2026-12-15T14:30:00Z"), false);
    }
  });

  check("no-window, blocked-resolution, and known-zero-availability days remain distinct and receive no guessed placements", () => {
    // Known zero-availability: windows declared for other weekdays, but not Friday.
    const knownZero = buildSchedulerAvailabilitySnapshot({
      availability: {
        timeZone: "Europe/London",
        weeklyWindows: [{ id: "mon", weekday: 1, startTime: "09:00", endTime: "10:00" }],
        fixedEvents: []
      },
      startDateKey: "2026-10-23", // Friday
      horizonDays: 1
    });
    assert.equal(knownZero.days[0].availabilityDeclared, true);
    assert.equal(knownZero.days[0].hardAvailableMs, 0);
    assert.equal(knownZero.days[0].availabilityResolutionBlocked, false);

    // Blocked local-time resolution: confirmed fixed event is ambiguous on DST fallback day.
    const blocked = buildSchedulerAvailabilitySnapshot({
      availability: {
        timeZone: "Europe/London",
        weeklyWindows: [{ id: "sun", weekday: 0, startTime: "00:30", endTime: "03:00" }],
        fixedEvents: [{
          id: "ambiguous-fixed",
          title: "Ambiguous event",
          dateKey: "2026-10-25",
          startTime: "01:30",
          endTime: "02:30",
          timeZone: "Europe/London",
          source: "learner-entered",
          confirmed: true
        }]
      },
      startDateKey: "2026-10-25",
      horizonDays: 1
    });
    assert.equal(blocked.days[0].availabilityResolutionBlocked, true);
    assert.equal(blocked.days[0].availabilityDeclared, true);

    // No declared window at all.
    const undeclared = buildSchedulerAvailabilitySnapshot({
      availability: { timeZone: "Europe/London", weeklyWindows: [], fixedEvents: [] },
      startDateKey: "2026-10-24",
      horizonDays: 1
    });
    assert.equal(undeclared.days[0].availabilityDeclared, false);
    assert.equal(undeclared.days[0].availabilityResolutionBlocked, false);
    assert.equal(undeclared.days[0].hardAvailableMs, 0);

    // Run each through the horizon planner to confirm no guessed placements and distinct statuses.
    const k0 = planWithRealPolicies({ snapshot: knownZero, todayDateKey: "2026-10-22", sessionsByDay: { "2026-10-23": [session(1, "mem:zero", 20)] } });
    const b = planWithRealPolicies({ snapshot: blocked, todayDateKey: "2026-10-24", sessionsByDay: { "2026-10-25": [session(1, "mem:blocked", 20)] } });
    const u = planWithRealPolicies({ snapshot: undeclared, todayDateKey: "2026-10-23", sessionsByDay: { "2026-10-24": [session(1, "mem:unknown", 20)] } });

    assert.equal(k0.entries.length, 0);
    assert.equal(b.entries.length, 0);
    assert.equal(u.entries.length, 0);
    assert.equal(k0.daySummaries[0].status, "no-permitted-time");
    assert.equal(b.daySummaries[0].status, "availability-blocked");
    assert.equal(u.daySummaries[0].status, "availability-unknown");
    assert.notEqual(k0.daySummaries[0].status, b.daySummaries[0].status);
    assert.notEqual(b.daySummaries[0].status, u.daySummaries[0].status);
    assert.notEqual(k0.daySummaries[0].status, u.daySummaries[0].status);

    assertGlobalInvariants(k0, knownZero);
    assertGlobalInvariants(b, blocked);
    assertGlobalInvariants(u, undeclared);
  });

  check("an unplaceable session remains eligible on a later day with a valid interval", () => {
    const snapshot = buildSchedulerAvailabilitySnapshot({
      availability: {
        timeZone: "Europe/London",
        weeklyWindows: [
          { id: "mon", weekday: 1, startTime: "09:00", endTime: "09:20" }, // too short for 30 min
          { id: "tue", weekday: 2, startTime: "09:00", endTime: "10:00" }  // enough
        ],
        fixedEvents: []
      },
      startDateKey: "2026-12-14", // Monday
      horizonDays: 2
    });
    const result = planWithRealPolicies({
      snapshot,
      todayDateKey: "2026-12-13",
      sessionsByDay: {
        "2026-12-14": [session(1, "mem:carry", 30)],
        "2026-12-15": [session(1, "mem:carry", 30)] // planner offers it again (real planner would; this simulates "remains eligible")
      }
    });
    // First day can't place it (20 min window). Second day can.
    assert.equal(result.entries.length, 1);
    assert.equal(result.entries[0].session.scheduledDateKey, "2026-12-15");
    assert.equal(result.entries[0].session.items[0].id, "mem:carry");
    assert.equal(result.deferred.length, 1);
    assert.equal(result.deferred[0].dateKey, "2026-12-14");
    assert.equal(result.deferred[0].reason, "no-contiguous-window-long-enough");
    assertGlobalInvariants(result, snapshot);
  });

  check("seven-day mixed-learning planning recalculates against irregular weekday/weekend capacity without duplicate assignment", () => {
    const snapshot = buildSchedulerAvailabilitySnapshot({
      availability: {
        timeZone: "Europe/London",
        weeklyWindows: [
          { id: "sat-short", weekday: 6, startTime: "09:00", endTime: "09:20" },
          { id: "sun-minimal", weekday: 0, startTime: "09:00", endTime: "09:10" },
          { id: "mon-medium", weekday: 1, startTime: "09:00", endTime: "09:40" },
          { id: "tue-long", weekday: 2, startTime: "09:00", endTime: "10:00" },
          { id: "wed-short", weekday: 3, startTime: "09:00", endTime: "09:20" },
          { id: "fri-medium", weekday: 5, startTime: "09:00", endTime: "09:50" }
        ],
        fixedEvents: []
      },
      startDateKey: "2026-12-19", // Saturday through Friday
      horizonDays: 7
    });
    const candidates = [
      { id: "week-card-a", kind: "flashcard", estimatedDurationMs: 15 * minute, priorityScore: 0.95, selectionReason: "High-priority retrieval." },
      { id: "week-card-b", kind: "flashcard", estimatedDurationMs: 20 * minute, priorityScore: 0.90, selectionReason: "Due retrieval." },
      { id: "week-card-c", kind: "flashcard", estimatedDurationMs: 25 * minute, priorityScore: 0.85, selectionReason: "Weak retrieval." },
      { id: "week-card-d", kind: "flashcard", estimatedDurationMs: 30 * minute, priorityScore: 0.80, selectionReason: "Maintenance retrieval." },
      { id: "week-card-e", kind: "flashcard", estimatedDurationMs: 35 * minute, priorityScore: 0.75, selectionReason: "New consolidation." }
    ];
    const result = buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-18",
      days: snapshot.days,
      buildDayPlan: ({ day, excludedItemIds }) => {
        const dayAvailableMs = Math.max(0, Number(day.hardAvailableMs) || 0);
        const availableCandidates = candidates.filter((candidate) =>
          !excludedItemIds.includes("memory:" + candidate.id)
        );
        const plan = buildMixedLearningSessionPlan({
          memoryCandidates: availableCandidates,
          selfReportedAvailableMs: dayAvailableMs,
          sessionTargetMs: dayAvailableMs,
          maxContinuousStudyMs: dayAvailableMs || null,
          includeOptionalStretch: false,
          todayKey: day.dateKey,
          now: Date.parse(day.dateKey + "T23:00:00Z")
        });
        return {
          ...plan,
          reportedAvailableMs: dayAvailableMs,
          availabilityUsedMs: dayAvailableMs
        };
      },
      placeDaySessions: ({ day, sessions }) => placeSchedulerSessionsInAvailability({
        sessions,
        availabilityDay: day,
        timeZone: snapshot.timeZone
      })
    });

    assert.equal(result.daySummaries.length, 7);
    assert.deepEqual(result.daySummaries.map((day) => day.dateKey), [
      "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22",
      "2026-12-23", "2026-12-24", "2026-12-25"
    ]);
    const byDate = new Map(result.dayPlans.map(({ day, dayPlan }) => [day.dateKey, dayPlan]));
    assert.ok((byDate.get("2026-12-19")?.reportedAvailableMs || 0) > 0);
    assert.equal(byDate.get("2026-12-20")?.reportedAvailableMs, 10 * minute);
    assert.equal(snapshot.days.find((day) => day.dateKey === "2026-12-24")?.hardAvailableMs, 0);
    assert.equal(result.daySummaries.find((day) => day.dateKey === "2026-12-24")?.status, "no-permitted-time");
    assert.ok((byDate.get("2026-12-22")?.reportedAvailableMs || 0) >
      (byDate.get("2026-12-19")?.reportedAvailableMs || 0));

    for (const { day, dayPlan } of result.dayPlans) {
      const selectedMs = Number(dayPlan.estimatedStudyMs) || 0;
      assert.ok(selectedMs <= day.hardAvailableMs,
        day.dateKey + " selected " + selectedMs + "ms for " + day.hardAvailableMs + "ms of availability");
      assert.ok(Number(dayPlan.reportedAvailableMs) === day.hardAvailableMs);
      assert.ok(Number(dayPlan.availabilityUsedMs) === day.hardAvailableMs);
    }
    assertGlobalInvariants(result, snapshot);
    assert.equal(new Set(result.assignedItemIds).size, result.assignedItemIds.length);
    assert.ok(result.assignedItemIds.length > 0, "the week should place eligible work where capacity exists");
    assert.ok(result.daySummaries.find((day) => day.dateKey === "2026-12-20").placedSessionCount === 0,
      "a 10-minute window must not receive a longer finite session");
    assert.ok(result.daySummaries.find((day) => day.dateKey === "2026-12-24").placedSessionCount === 0,
      "a day without a declared window must not receive guessed work");
  });

  check("future Memory reviews enter only on their due local date and are not duplicated across the horizon", () => {
    const snapshot = buildSchedulerAvailabilitySnapshot({
      availability: {
        timeZone: "Europe/London",
        weeklyWindows: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
          id: "daily-" + weekday,
          weekday,
          startTime: "09:00",
          endTime: "10:00"
        })),
        fixedEvents: []
      },
      startDateKey: "2026-12-19",
      horizonDays: 7
    });
    const cards = [
      {
        id: "future-review-sun",
        deck: "Biology",
        priority: 4,
        meta: { nextReview: Date.parse("2026-12-20T12:00:00Z"), reviewCount: 2, U: 0.6, recentGrades: ["easy"] }
      },
      {
        id: "future-review-tue",
        deck: "Biology",
        priority: 3,
        meta: { nextReview: Date.parse("2026-12-22T12:00:00Z"), reviewCount: 1, U: 0.7, recentGrades: ["kinda"] }
      },
      {
        id: "future-review-thu",
        deck: "Biology",
        priority: 5,
        meta: { nextReview: Date.parse("2026-12-24T12:00:00Z"), reviewCount: 3, U: 0.5, recentGrades: ["easy"] }
      }
    ];
    const durationEstimateByItemId = Object.fromEntries(cards.map((card) => [card.id, 5 * minute]));
    const result = buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-18",
      days: snapshot.days,
      buildDayPlan: ({ day, excludedItemIds }) => {
        const dayCards = cards.filter((card) => !excludedItemIds.includes("memory:" + card.id));
        return buildMixedLearningSessionPlan({
          memoryCards: dayCards,
          allMemoryCards: dayCards,
          memoryDurationEstimateByItemId: durationEstimateByItemId,
          selfReportedAvailableMs: day.hardAvailableMs,
          sessionTargetMs: 25 * minute,
          maxContinuousStudyMs: 25 * minute,
          includeOptionalStretch: false,
          todayKey: day.dateKey,
          now: Date.parse(day.dateKey + "T23:59:59Z")
        });
      },
      placeDaySessions: ({ day, sessions }) => placeSchedulerSessionsInAvailability({
        sessions,
        availabilityDay: day,
        timeZone: snapshot.timeZone
      })
    });

    const byDate = new Map(result.dayPlans.map(({ day, dayPlan }) => [
      day.dateKey,
      dayPlan.candidateCounts.memory
    ]));
    assert.deepEqual(
      [...byDate.entries()],
      [
        ["2026-12-19", 0],
        ["2026-12-20", 1],
        ["2026-12-21", 0],
        ["2026-12-22", 1],
        ["2026-12-23", 0],
        ["2026-12-24", 1],
        ["2026-12-25", 0]
      ]
    );
    assert.deepEqual(result.assignedItemIds, [
      "memory:future-review-sun",
      "memory:future-review-thu",
      "memory:future-review-tue"
    ]);
    assert.equal(result.entries.length, 3);
    assertGlobalInvariants(result, snapshot);
  });

  check("competing due Memory reviews consume only today's capacity and the remainder re-enters tomorrow", () => {
    const snapshot = buildSchedulerAvailabilitySnapshot({
      availability: {
        timeZone: "Europe/London",
        weeklyWindows: [
          { id: "sun-ten", weekday: 0, startTime: "09:00", endTime: "09:10" },
          { id: "mon-ten", weekday: 1, startTime: "09:00", endTime: "09:10" },
          { id: "tue-ten", weekday: 2, startTime: "09:00", endTime: "09:10" }
        ],
        fixedEvents: []
      },
      startDateKey: "2026-12-19",
      horizonDays: 7
    });
    const dueAt = Date.parse("2026-12-20T12:00:00Z");
    const cards = [
      { id: "competing-review-a", priority: 5, meta: { nextReview: dueAt, reviewCount: 2, U: 0.8, recentGrades: ["kinda"] } },
      { id: "competing-review-b", priority: 4, meta: { nextReview: dueAt, reviewCount: 1, U: 0.7, recentGrades: ["didnt_know"] } },
      { id: "competing-review-c", priority: 3, meta: { nextReview: dueAt, reviewCount: 3, U: 0.6, recentGrades: ["easy"] } }
    ];
    const memoryDurationEstimateByItemId = Object.fromEntries(cards.map((card) => [card.id, 5 * minute]));
    const result = buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-18",
      days: snapshot.days,
      buildDayPlan: ({ day, excludedItemIds }) => {
        const dayCards = cards.filter((card) => !excludedItemIds.includes("memory:" + card.id));
        return buildMixedLearningSessionPlan({
          memoryCards: dayCards,
          allMemoryCards: dayCards,
          memoryDurationEstimateByItemId,
          selfReportedAvailableMs: day.hardAvailableMs,
          sessionTargetMs: day.hardAvailableMs,
          maxContinuousStudyMs: day.hardAvailableMs,
          includeOptionalStretch: false,
          todayKey: day.dateKey,
          now: Date.parse(day.dateKey + "T23:59:59Z")
        });
      },
      placeDaySessions: ({ day, sessions }) => placeSchedulerSessionsInAvailability({
        sessions,
        availabilityDay: day,
        timeZone: snapshot.timeZone
      })
    });

    const summaries = new Map(result.daySummaries.map((day) => [day.dateKey, day]));
    const plans = new Map(result.dayPlans.map(({ day, dayPlan }) => [day.dateKey, dayPlan]));
    assert.equal(summaries.get("2026-12-20")?.placedSessionCount > 0, true);
    assert.equal(plans.get("2026-12-20")?.scheduledByActivity.memory, 2);
    assert.equal(summaries.get("2026-12-21")?.placedSessionCount > 0, true);
    assert.equal(plans.get("2026-12-21")?.scheduledByActivity.memory, 1);
    assert.equal(summaries.get("2026-12-22")?.placedSessionCount, 0);
    assert.equal(plans.get("2026-12-22")?.scheduledByActivity.memory, 0);
    assert.equal(result.assignedItemIds.length, 3);
    assert.equal(new Set(result.assignedItemIds).size, 3);
    assert.ok(result.entries.every((entry) => entry.session.estimatedStudyMs <= 10 * minute));
    assertGlobalInvariants(result, snapshot);
  });

  check("future horizon carries placed recovery as a dated, non-overlapping interval", () => {
    const snapshot = buildSchedulerAvailabilitySnapshot({
      availability: {
        timeZone: "Europe/London",
        weeklyWindows: [{ id: "wed", weekday: 3, startTime: "16:00", endTime: "18:00" }],
        fixedEvents: []
      },
      startDateKey: "2026-12-21",
      horizonDays: 3
    });
    const result = planWithRealPolicies({
      snapshot,
      todayDateKey: "2026-12-21",
      sessionsByDay: { "2026-12-23": [session(1, "memory:future", 30)] },
      breaksByDay: { "2026-12-23": [{ afterSessionIndex: 1, recommendedDurationMs: 15 * minute }] }
    });
    assert.equal(result.recoveryBreaks.length, 1);
    const recovery = result.recoveryBreaks[0];
    assert.equal(recovery.afterSessionIndex, result.entries[0].session.index);
    assert.equal(recovery.dateKey, "2026-12-23");
    assert.equal(recovery.endAt - recovery.startAt, 15 * minute);
    assert.equal(result.entries[0].placement.endAt, recovery.startAt);
    assertGlobalInvariants(result, snapshot);
  });

  console.log(`\nScheduler horizon scenario matrix: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
