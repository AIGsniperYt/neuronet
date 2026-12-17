import assert from "node:assert/strict";
import {
  SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION,
  createSchedulerSourceWatermarks,
  compareSchedulerSourceWatermarks
} from "../src/tools/schedulerSourceWatermarkPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  check("source watermarks are stable across record ordering and redact study content", () => {
    const first = createSchedulerSourceWatermarks({
      subjectId: "biology",
      capturedAt: 100,
      sources: {
        tasks: [
          { id: "task-b", title: "Private task title", dueDate: "2026-12-18", updatedAt: 2 },
          { id: "task-a", title: "Another private title", dueDate: "2026-12-19", updatedAt: 1 }
        ]
      }
    });
    const second = createSchedulerSourceWatermarks({
      subjectId: "biology",
      capturedAt: 200,
      sources: {
        tasks: [
          { id: "task-a", title: "Different text but same version", dueDate: "2026-12-19", updatedAt: 1 },
          { id: "task-b", title: "Different text but same version", dueDate: "2026-12-18", updatedAt: 2 }
        ]
      }
    });
    assert.equal(first.policyVersion, SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION);
    assert.deepEqual(compareSchedulerSourceWatermarks(first, second), []);
    assert.equal(JSON.stringify(first).includes("Private task title"), false);
  });

  check("learner-profile watermark ignores unrelated profile timestamps but tracks actual availability", () => {
    const snapshot = (updatedAt, startTime = "16:00", extraSetting = "light") =>
      createSchedulerSourceWatermarks({
        subjectId: "biology",
        sources: {
          learnerProfiles: [{
            id: "active-profile",
            updatedAt,
            extraSetting,
            schedulerAvailability: {
              timeZone: "Europe/London",
              policyVersion: 1,
              updatedAt,
              weeklyWindows: [{
                id: "weekday-study",
                weekday: 1,
                startTime,
                endTime: "18:00",
                confirmed: true,
                disambiguation: null
              }],
              fixedEvents: []
            }
          }]
        }
      });

    const first = snapshot(100, "16:00", "light");
    const unrelatedEdit = snapshot(200, "16:00", "dark");
    assert.deepEqual(compareSchedulerSourceWatermarks(first, unrelatedEdit), []);

    const changedAvailability = snapshot(300, "17:00", "dark");
    assert.deepEqual(compareSchedulerSourceWatermarks(first, changedAvailability), [
      { store: "learnerProfiles", previousRecordCount: 1, currentRecordCount: 1 }
    ]);
  });

  check("learner-profile fingerprints ignore unrelated preferences and timestamps", () => {
    const create = ({ updatedAt, preference, startTime = "16:00" }) =>
      createSchedulerSourceWatermarks({
        subjectId: "biology",
        sources: {
          learnerProfiles: [{
            id: "active-profile",
            updatedAt,
            preference,
            schedulerAvailability: {
              timeZone: "Europe/London",
              updatedAt,
              policyVersion: 1,
              weeklyWindows: [{
                id: "weekday-study",
                weekday: 1,
                startTime,
                endTime: "18:00",
                confirmed: true,
                disambiguation: null
              }],
              fixedEvents: []
            }
          }]
        }
      });

    const initial = create({ updatedAt: 100, preference: "compact" });
    const unrelated = create({ updatedAt: 200, preference: "comfortable" });
    assert.deepEqual(compareSchedulerSourceWatermarks(initial, unrelated), []);

    const changedAvailability = create({
      updatedAt: 300,
      preference: "comfortable",
      startTime: "17:00"
    });
    assert.deepEqual(compareSchedulerSourceWatermarks(initial, changedAvailability), [
      { store: "learnerProfiles", previousRecordCount: 1, currentRecordCount: 1 }
    ]);
  });

  check("metadata edits, additions, removals and deadline changes are detected by source", () => {
    const previous = createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: {
        tasks: [{ id: "task-a", dueDate: "2026-12-18", updatedAt: 1 }],
        cards: [{ id: "card-a", nextReview: 1000, updatedAt: 1 }]
      }
    });
    const current = createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: {
        tasks: [
          { id: "task-a", dueDate: "2026-12-20", updatedAt: 2 },
          { id: "task-b", dueDate: "2026-12-21", updatedAt: 3 }
        ],
        cards: []
      }
    });
    assert.deepEqual(compareSchedulerSourceWatermarks(previous, current), [
      { store: "cards", previousRecordCount: 1, currentRecordCount: 0 },
      { store: "tasks", previousRecordCount: 1, currentRecordCount: 2 }
    ]);
  });

  check("session status and progress changes are detected without storing event/note content", () => {
    const before = {
      id: "session-a",
      status: "ready",
      phase: "first-pass",
      createdAt: 1,
      updatedAt: 1,
      items: [{ id: "memory-a", activity: "memory", firstPass: null, repairAttempts: [] }],
      events: [{ type: "session-created", note: "private note" }]
    };
    const after = {
      ...before,
      status: "completed",
      phase: "complete",
      updatedAt: 2,
      completedAt: 2,
      items: [{
        id: "memory-a",
        activity: "memory",
        firstPass: { occurredAt: 2, outcome: "correct", confidence: 0.9 },
        repairAttempts: []
      }]
    };
    const previous = createSchedulerSourceWatermarks({
      subjectId: "biology", sources: { learningSessions: [before] }
    });
    const current = createSchedulerSourceWatermarks({
      subjectId: "biology", sources: { learningSessions: [after] }
    });
    assert.deepEqual(compareSchedulerSourceWatermarks(previous, current), [
      { store: "learningSessions", previousRecordCount: 1, currentRecordCount: 1 }
    ]);
    assert.equal(JSON.stringify(previous).includes("private note"), false);
  });

  check("a newly planned ready session can be represented identically before its first database insert", () => {
    const createdAt = 12345;
    const planned = {
      id: "new-session",
      status: "ready",
      phase: "first-pass",
      createdAt,
      updatedAt: createdAt,
      items: [{ id: "memory-a", activity: "memory", firstPass: null, repairAttempts: [] }]
    };
    const stored = {
      ...planned,
      events: [{ type: "session-created", at: createdAt, itemCount: 1 }]
    };
    const before = createSchedulerSourceWatermarks({
      subjectId: "biology", capturedAt: createdAt, sources: { learningSessions: [planned] }
    });
    const after = createSchedulerSourceWatermarks({
      subjectId: "biology", capturedAt: createdAt + 1, sources: { learningSessions: [stored] }
    });
    assert.deepEqual(compareSchedulerSourceWatermarks(before, after), []);
  });

  check("snapshots must match subject and supported policy version", () => {
    const first = createSchedulerSourceWatermarks({ subjectId: "biology" });
    const other = createSchedulerSourceWatermarks({ subjectId: "chemistry" });
    assert.throws(() => compareSchedulerSourceWatermarks(first, other), /same subject/);
    assert.throws(() => compareSchedulerSourceWatermarks(
      { ...first, policyVersion: 99 }, first
    ), /incompatible/);
  });

  check("malformed inputs fail closed", () => {
    assert.throws(() => createSchedulerSourceWatermarks({ subjectId: "" }), /subject ID is required/);
    assert.throws(() => createSchedulerSourceWatermarks({ subjectId: "biology", capturedAt: NaN }), /finite and non-negative/);
    assert.throws(() => createSchedulerSourceWatermarks({
      subjectId: "biology", sources: { tasks: {} }
    }), /must be an array/);
    assert.throws(() => compareSchedulerSourceWatermarks(null, {}), /Two Scheduler source-watermark snapshots/);
  });

  check("changing a live Todo essential override changes its source watermark", () => {
    const task = {
      id: "override-task",
      done: false,
      subjectId: "biology",
      subject: "Biology",
      dueDate: "",
      importance: 2,
      essentialOverride: null,
      checklist: [],
      schedulerSuggestionEvents: []
    };
    const before = createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: { tasks: [task] }
    });
    const after = createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: { tasks: [{ ...task, essentialOverride: "essential" }] }
    });
    assert.deepEqual(compareSchedulerSourceWatermarks(before, after), [
      { store: "tasks", previousRecordCount: 1, currentRecordCount: 1 }
    ]);

    const completedBefore = createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: { tasks: [{ ...task, done: true, essentialOverride: null }] }
    });
    const completedAfter = createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: { tasks: [{ ...task, done: true, essentialOverride: "essential" }] }
    });
    assert.deepEqual(compareSchedulerSourceWatermarks(completedBefore, completedAfter), []);
  });

  console.log("\\nScheduler source watermark policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
