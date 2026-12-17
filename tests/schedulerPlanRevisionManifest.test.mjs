import assert from "node:assert/strict";
import { createSchedulerPlanRevisionManifest } from "../src/tools/schedulerHorizonPlanningPolicy.js";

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

function base(overrides = {}) {
  return {
    id: "revision-1",
    revisionNumber: 1,
    seriesKey: "subject:biology:2026-12-16",
    subjectId: "subject-biology",
    subjectKey: "biology",
    createdAt: 1000,
    todayDateKey: "2026-12-16",
    horizonEndDateKey: "2026-12-22",
    timeZone: "Europe/London",
    planningPolicyVersion: 1,
    availabilityPolicyVersion: 1,
    activityMode: "both",
    examMode: "mixed",
    status: "planned",
    daySummaries: [],
    dayPlans: [],
    sessions: [],
    deferred: [],
    unestimated: [],
    policyVersions: { schedulerHorizonPlanning: 1 },
    ...overrides
  };
}

function session(overrides = {}) {
  return {
    sessionId: "session-a",
    sessionIndex: 1,
    dateKey: "2026-12-17",
    itemIds: ["memory:card-a"],
    estimatedStudyMs: 20 * minute,
    slot: null,
    deferral: null,
    ...overrides
  };
}

export async function run() {
  check("empty plan is preserved with no sessions, deferred work, or unestimated work", () => {
    const manifest = createSchedulerPlanRevisionManifest(base());
    assert.deepEqual(manifest.sessions, []);
    assert.deepEqual(manifest.deferred, []);
    assert.deepEqual(manifest.unestimated, []);
    assert.deepEqual(manifest.dayPlans, []);
    assert.deepEqual(manifest.daySummaries, []);
    assert.equal(manifest.status, "planned");
  });

  check("unknown availability / no-placement day summaries are preserved as snapshots", () => {
    const manifest = createSchedulerPlanRevisionManifest(base({
      daySummaries: [
        { dateKey: "2026-12-17", status: "availability-unknown", plannedSessionCount: 0, placedSessionCount: 0 },
        { dateKey: "2026-12-18", status: "availability-blocked", plannedSessionCount: 0, placedSessionCount: 0 },
        { dateKey: "2026-12-19", status: "no-permitted-time", plannedSessionCount: 0, placedSessionCount: 0 }
      ],
      dayPlans: [
        { dateKey: "2026-12-17", candidateCounts: { memory: 0, exam: 0 }, selectedItemIds: [], deferredItemIds: [], unestimatedItemIds: [], availability: { declared: false } }
      ]
    }));
    assert.deepEqual(manifest.daySummaries.map((d) => d.status), [
      "availability-unknown", "availability-blocked", "no-permitted-time"
    ]);
    assert.equal(manifest.dayPlans[0].availability.declared, false);
  });

  check("deferred and unestimated work are preserved in the revision snapshot", () => {
    const deferred = [
      { dateKey: "2026-12-18", itemIds: ["memory:card-b"], reason: "no-contiguous-window-long-enough" },
      { dateKey: "2026-12-19", itemIds: ["exam-question:q-1"], reason: "no-contiguous-window-long-enough" }
    ];
    const unestimated = [
      { id: "memory:card-c", activity: "memory" },
      { id: "todo:task-a", activity: "todo-task" }
    ];
    const manifest = createSchedulerPlanRevisionManifest(base({ deferred, unestimated }));
    assert.deepEqual(manifest.deferred, deferred);
    assert.deepEqual(manifest.unestimated, unestimated);
  });

  check("duplicate session IDs are rejected", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [
        session({ sessionId: "dup", itemIds: ["memory:a"] }),
        session({ sessionId: "dup", sessionIndex: 2, itemIds: ["memory:b"] })
      ]
    })), /duplicate session ID/);
  });

  check("duplicate learning-item assignments across sessions are rejected", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [
        session({ sessionId: "s1", sessionIndex: 1, itemIds: ["memory:card-a"] }),
        session({ sessionId: "s2", sessionIndex: 2, itemIds: ["memory:card-a"] })
      ]
    })), /same item/);
  });

  check("duplicate learning-item assignments within one session are rejected", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [session({ itemIds: ["memory:card-a", "memory:card-a"] })]
    })), /repeat an item ID/);
  });

  check("invalid session date is rejected", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [session({ dateKey: "2026-2-17" })]
    })), /valid YYYY-MM-DD/);
  });

  check("session date outside the declared horizon is rejected", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [session({ dateKey: "2026-12-23" })]
    })), /inside the declared horizon/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [session({ dateKey: "2026-12-15" })]
    })), /inside the declared horizon/);
  });

  check("invalid horizon dates and inverted horizon are rejected", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      todayDateKey: "not-a-date"
    })), /valid YYYY-MM-DD/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      horizonEndDateKey: "2026-12-00"
    })), /valid YYYY-MM-DD/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      todayDateKey: "2026-12-16",
      horizonEndDateKey: "2026-12-15"
    })), /cannot precede/);
  });

  check("incorrectly sized clock slot is rejected (slot must match whole estimated duration)", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [session({
        estimatedStudyMs: 20 * minute,
        slot: { startAt: Date.parse("2026-12-17T09:00:00Z"), endAt: Date.parse("2026-12-17T09:10:00Z"), windowSourceIds: ["w"] }
      })]
    })), /whole estimated session duration/);
  });

  check("slot with non-positive or non-finite interval is rejected", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [session({
        estimatedStudyMs: 20 * minute,
        slot: { startAt: 100, endAt: 100, windowSourceIds: [] }
      })]
    })), /whole estimated session duration/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [session({
        estimatedStudyMs: 20 * minute,
        slot: { startAt: Number.NaN, endAt: 100, windowSourceIds: [] }
      })]
    })), /whole estimated session duration/);
  });

  check("overlapping clock slots across sessions are rejected", () => {
    const startAt = Date.parse("2026-12-17T09:00:00Z");
    const endAt = Date.parse("2026-12-17T10:00:00Z");
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      dayPlans: [{
        dateKey: "2026-12-17",
        availability: {
          declared: true,
          resolutionBlocked: false,
          freeIntervals: [{ startAt, endAt, windowSourceIds: ["window-a"] }]
        }
      }],
      sessions: [
        session({
          sessionId: "s1",
          sessionIndex: 1,
          itemIds: ["memory:a"],
          slot: { startAt, endAt: startAt + 20 * minute, windowSourceIds: ["window-a"] }
        }),
        session({
          sessionId: "s2",
          sessionIndex: 2,
          itemIds: ["memory:b"],
          slot: {
            startAt: startAt + 10 * minute,
            endAt: startAt + 30 * minute,
            windowSourceIds: ["window-a"]
          }
        })
      ]
    })), /overlapping session slots/);
  });

  check("manifest snapshots are detached from caller mutations (revision immutability by snapshot)", () => {
    const daySummaries = [{ dateKey: "2026-12-17", status: "all-placed", plannedSessionCount: 1, placedSessionCount: 1 }];
    const dayPlans = [{ dateKey: "2026-12-17", selectedItemIds: ["memory:a"] }];
    const deferred = [{ dateKey: "2026-12-18", itemIds: ["memory:b"], reason: "no-contiguous-window-long-enough" }];
    const unestimated = [{ id: "memory:c", activity: "memory" }];
    const policyVersions = { schedulerHorizonPlanning: 1 };
    const manifest = createSchedulerPlanRevisionManifest(base({
      sessions: [session()],
      daySummaries,
      dayPlans,
      deferred,
      unestimated,
      policyVersions
    }));

    // Mutate caller-owned inputs after creation.
    daySummaries[0].status = "mutated";
    dayPlans[0].selectedItemIds.push("memory:injected");
    deferred[0].reason = "mutated";
    unestimated[0].id = "mutated";
    policyVersions.schedulerHorizonPlanning = 999;

    assert.equal(manifest.daySummaries[0].status, "all-placed");
    assert.deepEqual(manifest.dayPlans[0].selectedItemIds, ["memory:a"]);
    assert.equal(manifest.deferred[0].reason, "no-contiguous-window-long-enough");
    assert.equal(manifest.unestimated[0].id, "memory:c");
    assert.equal(manifest.policyVersions.schedulerHorizonPlanning, 1);
  });

  check("returned manifest arrays are plain snapshots (mutating them does not affect a freshly built manifest)", () => {
    const input = base({ sessions: [session()], deferred: [{ dateKey: "2026-12-18", itemIds: ["memory:b"], reason: "x" }] });
    const m1 = createSchedulerPlanRevisionManifest(input);
    m1.sessions.push({ bogus: true });
    m1.deferred[0].reason = "changed";
    const m2 = createSchedulerPlanRevisionManifest(input);
    assert.equal(m2.sessions.length, 1);
    assert.equal(m2.deferred[0].reason, "x");
  });

  check("revision metadata validation: missing/invalid fields are rejected", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ id: "" })), /Revision ID is required/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ revisionNumber: 0 })), /positive safe integer/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ revisionNumber: 1.2 })), /positive safe integer/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ createdAt: -1 })), /finite and non-negative/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ timeZone: "Mars/Olympus" })), /recognised IANA time zone/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ sessions: {} })), /must be arrays/);
  });

  check("session without stable item IDs is rejected", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [session({ itemIds: [] })]
    })), /stable item IDs/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [session({ itemIds: ["", "  "] })]
    })), /stable item IDs/);
  });

  check("empty required strings are rejected (series/subject/time zone/mode/status)", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ seriesKey: "   " })), /Revision series key is required/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ subjectId: "" })), /Subject ID is required/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ subjectKey: "" })), /Subject key is required/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ timeZone: " " })), /IANA time zone/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ activityMode: "" })), /Activity mode is required/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ examMode: "" })), /Exam mode is required/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ status: "" })), /Revision status is required/);
  });

  check("invalid creation metadata boundaries are rejected (NaN/Infinity/negative createdAt, non-integer revisionNumber)", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ createdAt: Number.NaN })), /finite and non-negative/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ createdAt: Number.POSITIVE_INFINITY })), /finite and non-negative/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ createdAt: -0.1 })), /finite and non-negative/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ revisionNumber: -1 })), /positive safe integer/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ revisionNumber: Number.MAX_SAFE_INTEGER + 1 })), /positive safe integer/);
  });

  check("invalid policy version numbers are preserved as NaN/null only per contract (numeric coercion is explicit)", () => {
    // The builder coerces planningPolicyVersion via Number() and availabilityPolicyVersion via Number() when non-null.
    // Adversarial inputs should not silently become meaningful versions.
    const nanPlanning = createSchedulerPlanRevisionManifest(base({ planningPolicyVersion: "not-a-number" }));
    assert.equal(Number.isNaN(nanPlanning.planningPolicyVersion), true);

    const nanAvailability = createSchedulerPlanRevisionManifest(base({ availabilityPolicyVersion: "bad" }));
    assert.equal(Number.isNaN(nanAvailability.availabilityPolicyVersion), true);

    const nullAvailability = createSchedulerPlanRevisionManifest(base({ availabilityPolicyVersion: null }));
    assert.equal(nullAvailability.availabilityPolicyVersion, null);
  });

  check("nested slot/windowSourceIds snapshot is detached from caller mutation after construction", () => {
    const slot = { startAt: Date.parse("2026-12-17T09:00:00Z"), endAt: Date.parse("2026-12-17T09:20:00Z"), windowSourceIds: ["window-a"] };
    const sessions = [session({ slot })];
    const manifest = createSchedulerPlanRevisionManifest(base({ sessions }));

    // Mutate original nested objects after construction.
    slot.windowSourceIds.push("window-injected");
    slot.startAt = 1;
    sessions[0].slot.windowSourceIds.push("window-injected-2");
    sessions[0].itemIds.push("memory:injected");

    assert.deepEqual(manifest.sessions[0].slot.windowSourceIds, ["window-a"]);
    assert.equal(manifest.sessions[0].slot.startAt, Date.parse("2026-12-17T09:00:00Z"));
    assert.deepEqual(manifest.sessions[0].itemIds, ["memory:card-a"]);
  });

  check("nested dayPlan availability/provenance snapshots are detached from caller mutation after construction", () => {
    const dayPlans = [{
      dateKey: "2026-12-17",
      selectedItemIds: ["memory:a"],
      availability: { declared: true, hardAvailableMs: 3600000, freeIntervals: [{ startAt: 1, endAt: 2 }] },
      workload: { selectedTargetMs: 1200000, reasons: ["original"] },
      provenance: { source: "planner", nested: { keep: true } }
    }];
    const manifest = createSchedulerPlanRevisionManifest(base({ dayPlans }));

    dayPlans[0].availability.declared = false;
    dayPlans[0].availability.freeIntervals[0].startAt = 999;
    dayPlans[0].workload.reasons.push("mutated");
    dayPlans[0].provenance.nested.keep = false;

    assert.equal(manifest.dayPlans[0].availability.declared, true);
    assert.equal(manifest.dayPlans[0].availability.freeIntervals[0].startAt, 1);
    assert.deepEqual(manifest.dayPlans[0].workload.reasons, ["original"]);
    assert.equal(manifest.dayPlans[0].provenance.nested.keep, true);
  });

  check("scheduled assignments cannot also be deferred or unestimated", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [session({ itemIds: ["memory:card-a"] })],
      deferred: [{ dateKey: "2026-12-18", itemIds: ["memory:card-a"], reason: "no-contiguous-window-long-enough" }]
    })), /cannot be deferred when assigned to a placed session/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: [session({ itemIds: ["memory:card-a"] })],
      unestimated: [{ id: "memory:card-a", activity: "memory" }]
    })), /cannot also be marked unestimated/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      deferred: [{ dateKey: "2026-12-18", itemIds: ["memory:card-b"], reason: "no-contiguous-window-long-enough" }],
      unestimated: [{ id: "memory:card-b", activity: "memory" }]
    })), /cannot be both deferred and unestimated/);
  });


  check("empty required strings are rejected (series/subject/time zone/mode/status)", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ seriesKey: "   " })), /Revision series key is required/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ subjectId: "" })), /Subject ID is required/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ subjectKey: "" })), /Subject key is required/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ timeZone: " " })), /IANA time zone/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ activityMode: "" })), /Activity mode is required/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ examMode: "" })), /Exam mode is required/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ status: "" })), /Revision status is required/);
  });

  check("invalid creation metadata boundaries are rejected (NaN/Infinity/negative createdAt, non-integer revisionNumber)", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ createdAt: Number.NaN })), /finite and non-negative/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ createdAt: Number.POSITIVE_INFINITY })), /finite and non-negative/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ createdAt: -0.1 })), /finite and non-negative/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ revisionNumber: -1 })), /positive safe integer/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ revisionNumber: Number.MAX_SAFE_INTEGER + 1 })), /positive safe integer/);
  });

  check("nested slot/windowSourceIds snapshot is detached from caller mutation after construction", () => {
    const slot = { startAt: Date.parse("2026-12-17T09:00:00Z"), endAt: Date.parse("2026-12-17T09:20:00Z"), windowSourceIds: ["window-a"] };
    const sessions = [session({ slot })];
    const manifest = createSchedulerPlanRevisionManifest(base({ sessions }));

    // Mutate original nested objects after construction.
    slot.windowSourceIds.push("window-injected");
    slot.startAt = 1;
    sessions[0].slot.windowSourceIds.push("window-injected-2");
    sessions[0].itemIds.push("memory:injected");

    assert.deepEqual(manifest.sessions[0].slot.windowSourceIds, ["window-a"]);
    assert.equal(manifest.sessions[0].slot.startAt, Date.parse("2026-12-17T09:00:00Z"));
    assert.deepEqual(manifest.sessions[0].itemIds, ["memory:card-a"]);
  });

  check("nested dayPlan availability/provenance snapshots are detached from caller mutation after construction", () => {
    const dayPlans = [{
      dateKey: "2026-12-17",
      selectedItemIds: ["memory:a"],
      availability: { declared: true, hardAvailableMs: 3600000, freeIntervals: [{ startAt: 1, endAt: 2 }] },
      workload: { selectedTargetMs: 1200000, reasons: ["original"] },
      provenance: { source: "planner", nested: { keep: true } }
    }];
    const manifest = createSchedulerPlanRevisionManifest(base({ dayPlans }));

    dayPlans[0].availability.declared = false;
    dayPlans[0].availability.freeIntervals[0].startAt = 999;
    dayPlans[0].workload.reasons.push("mutated");
    dayPlans[0].provenance.nested.keep = false;

    assert.equal(manifest.dayPlans[0].availability.declared, true);
    assert.equal(manifest.dayPlans[0].availability.freeIntervals[0].startAt, 1);
    assert.deepEqual(manifest.dayPlans[0].workload.reasons, ["original"]);
    assert.equal(manifest.dayPlans[0].provenance.nested.keep, true);
  });

  check("invalid policy version numbers are rejected instead of becoming NaN", () => {
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ planningPolicyVersion: "not-a-number" })),
      /Planning policy version must be a positive safe integer/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ availabilityPolicyVersion: "bad" })),
      /Availability policy version must be a positive safe integer or null/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({ planningPolicyVersion: 0 })),
      /Planning policy version must be a positive safe integer/);
    const nullableAvailability = createSchedulerPlanRevisionManifest(base({ availabilityPolicyVersion: null }));
    assert.equal(nullableAvailability.availabilityPolicyVersion, null);
  });

  check("scheduled, deferred and unestimated item assignments cannot overlap", () => {
    const scheduled = [session({ itemIds: ["memory:card-a"] })];
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: scheduled,
      deferred: [{ dateKey: "2026-12-18", itemIds: ["memory:card-a"], reason: "not-placed" }]
    })), /assigned session item as deferred/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      sessions: scheduled,
      unestimated: [{ id: "memory:card-a", activity: "memory" }]
    })), /assigned or deferred item as unestimated/);
    assert.throws(() => createSchedulerPlanRevisionManifest(base({
      deferred: [{ dateKey: "2026-12-18", itemIds: ["memory:card-b"], reason: "not-placed" }],
      unestimated: [{ id: "memory:card-b", activity: "memory" }]
    })), /assigned or deferred item as unestimated/);
  });

  console.log(`\nScheduler plan revision manifest (adversarial): ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
