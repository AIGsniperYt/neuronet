import assert from "node:assert/strict";
import {
  buildSchedulerHorizonDayPlans,
  createSchedulerPlanRevisionManifest
} from "../src/tools/schedulerHorizonPlanningPolicy.js";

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
    assert.deepEqual(result.dayPlans[0].dayPlan.horizonExcludedItemIds, ["memory:today"]);
    assert.ok(result.dayPlans[1].dayPlan.horizonExcludedItemIds.includes("memory:a"));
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


  check("plan revision manifests retain stable session references, day workloads and policy provenance", () => {
    const manifest = createSchedulerPlanRevisionManifest({
      id: "revision-2",
      revisionNumber: 2,
      seriesKey: "subject-biology:2026-12-16",
      subjectId: "subject-biology",
      subjectKey: "biology",
      createdAt: 1234,
      todayDateKey: "2026-12-16",
      horizonEndDateKey: "2026-12-22",
      timeZone: "Europe/London",
      planningPolicyVersion: 1,
      availabilityPolicyVersion: 1,
      activityMode: "both",
      examMode: "mixed",
      daySummaries: [{ dateKey: "2026-12-17", status: "all-placed", selectedWorkloadTargetMs: 30 * minute }],
      dayPlans: [{
        dateKey: "2026-12-17",
        candidateCounts: { memory: 2, exam: 1 },
        selectedItemIds: ["memory:card-a", "exam-question:q-a"],
        deferredItemIds: ["memory:card-b"],
        unestimatedItemIds: ["todo:task-a"],
        workload: { selectedTargetMs: 30 * minute },
        availability: { declared: true, hardAvailableMs: 60 * minute,
          freeIntervals: [{ startAt: 1000, endAt: 1000 + 60 * minute }] }
      }],
      sessions: [{
        sessionId: "session-a",
        sessionIndex: 3,
        dateKey: "2026-12-17",
        itemIds: ["memory:card-a", "exam-question:q-a"],
        estimatedStudyMs: 20 * minute,
        slot: { startAt: 1000, endAt: 1000 + 20 * minute, windowSourceIds: ["window-a"] },
        deferral: null
      }],
      deferred: [{ dateKey: "2026-12-18", itemIds: ["memory:card-b"], reason: "no-contiguous-window-long-enough" }],
      unestimated: [{ id: "todo:task-a", activity: "todo-task" }],
      policyVersions: { mixedLearningSession: 1, schedulerHorizonPlanning: 1 }
    });
    assert.equal(manifest.schemaVersion, 1);
    assert.equal(manifest.revisionNumber, 2);
    assert.equal(manifest.sessions[0].dateKey, "2026-12-17");
    assert.equal(manifest.sessions[0].slot.endAt - manifest.sessions[0].slot.startAt, 20 * minute);
    assert.deepEqual(manifest.policyVersions, { mixedLearningSession: 1, schedulerHorizonPlanning: 1 });
    assert.equal("questionText" in manifest.sessions[0], false);
    assert.deepEqual(manifest.deferred[0].itemIds, ["memory:card-b"]);
    assert.equal(manifest.dayPlans[0].candidateCounts.exam, 1);
    assert.deepEqual(manifest.dayPlans[0].selectedItemIds, ["memory:card-a", "exam-question:q-a"]);
    assert.equal(manifest.dayPlans[0].availability.hardAvailableMs, 60 * minute);
  });

  check("plan revision manifests reject duplicate session/item IDs and inconsistent slots", () => {
    const base = {
      id: "revision-invalid", revisionNumber: 1, seriesKey: "s", subjectId: "b", subjectKey: "biology",
      createdAt: 100, todayDateKey: "2026-12-16", horizonEndDateKey: "2026-12-22",
      timeZone: "Europe/London",
      sessions: [{ sessionId: "session-a", sessionIndex: 1, dateKey: "2026-12-17",
        itemIds: ["memory:card-a"], estimatedStudyMs: 20 * minute }]
    };
    assert.throws(() => createSchedulerPlanRevisionManifest({
      ...base, sessions: [base.sessions[0], { ...base.sessions[0], sessionId: "session-b", sessionIndex: 2 }]
    }), /same item/);
    assert.throws(() => createSchedulerPlanRevisionManifest({
      ...base, sessions: [{ ...base.sessions[0], slot: { startAt: 100, endAt: 100 + 10 * minute } }]
    }), /whole estimated session duration/);
    assert.throws(() => createSchedulerPlanRevisionManifest({
      ...base, revisionNumber: 0
    }), /positive safe integer/);
  });

  check("plan revision manifest requires session slots to fit confirmed free intervals", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest({
      id: "revision-slot-window", revisionNumber: 1, seriesKey: "s", subjectId: "b", subjectKey: "biology",
      createdAt: 100, todayDateKey: "2026-12-16", horizonEndDateKey: "2026-12-22",
      timeZone: "Europe/London",
      dayPlans: [{
        dateKey: "2026-12-17",
        availability: { declared: true, resolutionBlocked: false,
          freeIntervals: [{ startAt: 1000, endAt: 1000 + 20 * minute }] }
      }],
      sessions: [{ sessionId: "session-outside-window", sessionIndex: 1, dateKey: "2026-12-17",
        itemIds: ["memory:outside"], estimatedStudyMs: 20 * minute,
        slot: { startAt: 1000 + 30 * minute, endAt: 1000 + 50 * minute } }]
    }), /confirmed availability window/);
  });

  check("plan revision manifest rejects duplicate indexes, overlapping slots and invalid deferred dates", () => {
    const base = {
      id: "revision-invariants", revisionNumber: 1, seriesKey: "s", subjectId: "b", subjectKey: "biology",
      createdAt: 100, todayDateKey: "2026-12-16", horizonEndDateKey: "2026-12-22",
      timeZone: "Europe/London",
      dayPlans: [{
        dateKey: "2026-12-17",
        availability: { declared: true, resolutionBlocked: false,
          freeIntervals: [{ startAt: 1000, endAt: 1000 + 60 * minute }] }
      }],
      sessions: [
        { sessionId: "session-a", sessionIndex: 1, dateKey: "2026-12-17",
          itemIds: ["memory:a"], estimatedStudyMs: 20 * minute,
          slot: { startAt: 1000, endAt: 1000 + 20 * minute } },
        { sessionId: "session-b", sessionIndex: 2, dateKey: "2026-12-17",
          itemIds: ["memory:b"], estimatedStudyMs: 20 * minute,
          slot: { startAt: 1000 + 10 * minute, endAt: 1000 + 30 * minute } }
      ]
    };
    assert.throws(() => createSchedulerPlanRevisionManifest({
      ...base,
      sessions: [base.sessions[0], { ...base.sessions[1], sessionIndex: 1 }]
    }), /duplicate session index/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base), /overlapping session slots/);
    assert.throws(() => createSchedulerPlanRevisionManifest({
      ...base,
      sessions: [base.sessions[0]],
      deferred: [{ dateKey: "2026-12-23", itemIds: ["memory:c"], reason: "not-fit" }]
    }), /inside the declared horizon/);
  });

  check("plan revision manifest rejects duplicate or out-of-horizon day snapshots", () => {
    const base = {
      id: "revision-days", revisionNumber: 1, seriesKey: "s", subjectId: "b", subjectKey: "biology",
      createdAt: 100, todayDateKey: "2026-12-16", horizonEndDateKey: "2026-12-22",
      timeZone: "Europe/London",
      dayPlans: [{ dateKey: "2026-12-17", selectedItemIds: ["memory:a"] }]
    };
    assert.throws(() => createSchedulerPlanRevisionManifest({
      ...base,
      dayPlans: [...base.dayPlans, ...base.dayPlans]
    }), /repeat a day-plan date/);
    assert.throws(() => createSchedulerPlanRevisionManifest({
      ...base,
      dayPlans: [{ dateKey: "2026-12-23" }]
    }), /inside the declared horizon/);
  });

  check("plan revision manifest rejects dates outside its declared horizon", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest({
      id: "revision-outside", revisionNumber: 1, seriesKey: "s", subjectId: "b", subjectKey: "biology",
      createdAt: 100, todayDateKey: "2026-12-16", horizonEndDateKey: "2026-12-22",
      timeZone: "Europe/London",
      sessions: [{ sessionId: "session-outside", sessionIndex: 1, dateKey: "2026-12-23",
        itemIds: ["memory:card-a"], estimatedStudyMs: 20 * minute }]
    }), /inside the declared horizon/);
  });

  check("placement referencing an unknown session index is rejected", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:known")] }),
      placeDaySessions: ({ day: d }) => ({
        placements: [{
          sessionIndex: 99,
          dateKey: d.dateKey,
          startAt: Date.parse(d.dateKey + "T09:00:00Z"),
          endAt: Date.parse(d.dateKey + "T09:20:00Z")
        }],
        deferred: []
      })
    }), /reference one unique planned session/);
  });

  check("two placements referring to the same session index are rejected", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:dup-place")] }),
      placeDaySessions: ({ day: d }) => ({
        placements: [
          { sessionIndex: 1, dateKey: d.dateKey, startAt: Date.parse(d.dateKey + "T09:00:00Z"), endAt: Date.parse(d.dateKey + "T09:20:00Z") },
          { sessionIndex: 1, dateKey: d.dateKey, startAt: Date.parse(d.dateKey + "T09:20:00Z"), endAt: Date.parse(d.dateKey + "T09:40:00Z") }
        ],
        deferred: []
      })
    }), /reference one unique planned session/);
  });

  check("a session both placed and explicitly deferred is rejected", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:both")] }),
      placeDaySessions: ({ day: d }) => ({
        placements: [{
          sessionIndex: 1,
          dateKey: d.dateKey,
          startAt: Date.parse(d.dateKey + "T09:00:00Z"),
          endAt: Date.parse(d.dateKey + "T09:20:00Z")
        }],
        deferred: [{ sessionIndex: 1, reason: "no-contiguous-window-long-enough" }]
      })
    }), /both placed and deferred/);
  });

  check("deferral referencing unknown or repeated session index is rejected", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17", { placeCount: 0 })],
      buildDayPlan: () => ({ sessions: [session(1, "memory:known")] }),
      placeDaySessions: () => ({
        placements: [],
        deferred: [{ sessionIndex: 77, reason: "no-contiguous-window-long-enough" }]
      })
    }), /deferral must reference one unique planned session/);

    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17", { placeCount: 0 })],
      buildDayPlan: () => ({ sessions: [session(1, "memory:known")] }),
      placeDaySessions: () => ({
        placements: [],
        deferred: [
          { sessionIndex: 1, reason: "no-contiguous-window-long-enough" },
          { sessionIndex: 1, reason: "no-contiguous-window-long-enough" }
        ]
      })
    }), /deferral must reference one unique planned session/);
  });

  check("malformed/non-positive or wrong-local-date placement is rejected", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:bad-interval")] }),
      placeDaySessions: ({ day: d }) => ({
        placements: [{
          sessionIndex: 1,
          dateKey: d.dateKey,
          startAt: 100,
          endAt: 100
        }],
        deferred: []
      })
    }), /finite positive interval/);

    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:wrong-date")] }),
      placeDaySessions: () => ({
        placements: [{
          sessionIndex: 1,
          dateKey: "2026-12-18",
          startAt: Date.parse("2026-12-17T09:00:00Z"),
          endAt: Date.parse("2026-12-17T09:20:00Z")
        }],
        deferred: []
      })
    }), /same local date/);
  });

  check("caller's days array and initially assigned IDs are not mutated by planning", () => {
    const days = [day("2026-12-18"), day("2026-12-17")];
    const initiallyAssignedItemIds = ["memory:today", "memory:carry"];
    const daysSnapshot = JSON.parse(JSON.stringify(days));
    const assignedSnapshot = [...initiallyAssignedItemIds];
    const result = buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days,
      initiallyAssignedItemIds,
      buildDayPlan: ({ excludedItemIds }) => {
        // Defensive: mutate the array passed to callback to simulate a bad caller.
        excludedItemIds.push("memory:mutated");
        return { sessions: [session(1, "memory:new-" + excludedItemIds.length)] };
      },
      placeDaySessions: placement
    });
    assert.deepEqual(days, daysSnapshot);
    assert.deepEqual(initiallyAssignedItemIds, assignedSnapshot);
    // Planning result should reflect only genuinely assigned items (not the caller mutation).
    assert.ok(result.assignedItemIds.includes("memory:today"));
    assert.ok(result.assignedItemIds.includes("memory:carry"));
    assert.equal(result.assignedItemIds.includes("memory:mutated"), false);
  });


  check("placement referencing an unknown session index is rejected", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:known")] }),
      placeDaySessions: ({ day: d }) => ({
        placements: [{
          sessionIndex: 99,
          dateKey: d.dateKey,
          startAt: Date.parse(d.dateKey + "T09:00:00Z"),
          endAt: Date.parse(d.dateKey + "T09:20:00Z")
        }],
        deferred: []
      })
    }), /reference one unique planned session/);
  });

  check("two placements referring to the same session index are rejected", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:dup-place")] }),
      placeDaySessions: ({ day: d }) => ({
        placements: [
          { sessionIndex: 1, dateKey: d.dateKey, startAt: Date.parse(d.dateKey + "T09:00:00Z"), endAt: Date.parse(d.dateKey + "T09:20:00Z") },
          { sessionIndex: 1, dateKey: d.dateKey, startAt: Date.parse(d.dateKey + "T09:20:00Z"), endAt: Date.parse(d.dateKey + "T09:40:00Z") }
        ],
        deferred: []
      })
    }), /reference one unique planned session/);
  });

  check("a session both placed and explicitly deferred is rejected", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:both")] }),
      placeDaySessions: ({ day: d }) => ({
        placements: [{
          sessionIndex: 1,
          dateKey: d.dateKey,
          startAt: Date.parse(d.dateKey + "T09:00:00Z"),
          endAt: Date.parse(d.dateKey + "T09:20:00Z")
        }],
        deferred: [{ sessionIndex: 1, reason: "no-contiguous-window-long-enough" }]
      })
    }), /both placed and deferred/);
  });

  check("deferral referencing unknown or repeated session index is rejected", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17", { placeCount: 0 })],
      buildDayPlan: () => ({ sessions: [session(1, "memory:known")] }),
      placeDaySessions: () => ({
        placements: [],
        deferred: [{ sessionIndex: 77, reason: "no-contiguous-window-long-enough" }]
      })
    }), /deferral must reference one unique planned session/);

    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17", { placeCount: 0 })],
      buildDayPlan: () => ({ sessions: [session(1, "memory:known")] }),
      placeDaySessions: () => ({
        placements: [],
        deferred: [
          { sessionIndex: 1, reason: "no-contiguous-window-long-enough" },
          { sessionIndex: 1, reason: "no-contiguous-window-long-enough" }
        ]
      })
    }), /deferral must reference one unique planned session/);
  });

  check("malformed/non-positive or wrong-local-date placement is rejected", () => {
    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:bad-interval")] }),
      placeDaySessions: ({ day: d }) => ({
        placements: [{
          sessionIndex: 1,
          dateKey: d.dateKey,
          startAt: 100,
          endAt: 100
        }],
        deferred: []
      })
    }), /finite positive interval/);

    assert.throws(() => buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days: [day("2026-12-17")],
      buildDayPlan: () => ({ sessions: [session(1, "memory:wrong-date")] }),
      placeDaySessions: () => ({
        placements: [{
          sessionIndex: 1,
          dateKey: "2026-12-18",
          startAt: Date.parse("2026-12-17T09:00:00Z"),
          endAt: Date.parse("2026-12-17T09:20:00Z")
        }],
        deferred: []
      })
    }), /same local date/);
  });

  check("caller's days array and initially assigned IDs are not mutated by planning", () => {
    const days = [day("2026-12-18"), day("2026-12-17")];
    const initiallyAssignedItemIds = ["memory:today", "memory:carry"];
    const daysSnapshot = JSON.parse(JSON.stringify(days));
    const assignedSnapshot = [...initiallyAssignedItemIds];
    const result = buildSchedulerHorizonDayPlans({
      todayDateKey: "2026-12-16",
      days,
      initiallyAssignedItemIds,
      buildDayPlan: ({ excludedItemIds }) => {
        // Defensive: mutate the array passed to callback to simulate a bad caller.
        excludedItemIds.push("memory:mutated");
        return { sessions: [session(1, "memory:new-" + excludedItemIds.length)] };
      },
      placeDaySessions: placement
    });
    assert.deepEqual(days, daysSnapshot);
    assert.deepEqual(initiallyAssignedItemIds, assignedSnapshot);
    // Planning result should reflect only genuinely assigned items (not the caller mutation).
    assert.ok(result.assignedItemIds.includes("memory:today"));
    assert.ok(result.assignedItemIds.includes("memory:carry"));
    assert.equal(result.assignedItemIds.includes("memory:mutated"), false);
  });

  console.log("\nScheduler horizon day-planning policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
