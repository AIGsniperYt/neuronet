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
  check("Topic metadata and revision history are included in source watermarks", () => {
    assert.equal(SCHEDULER_SOURCE_WATERMARK_POLICY_VERSION, 6);
  });
  check("older source fingerprint versions request one safe rebuild instead of failing comparison", () => {
    const previous = createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: { cards: [{ id: "card-a", nextReview: 100 }] }
    });
    previous.policyVersion = 5;
    const current = createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: { cards: [{ id: "card-a", nextReview: 100 }] }
    });
    assert.deepEqual(compareSchedulerSourceWatermarks(previous, current), [
      { store: "schedulerPolicy", previousRecordCount: 1, currentRecordCount: 1 }
    ]);
  });

  check("non-scheduling Timer history is excluded from plan source watermarks", () => {
    const snapshot = createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: { timerHistory: [{ id: "timer-1", durationMs: 60_000 }] }
    });
    assert.equal(snapshot.sources.some((source) => source.store === "timerHistory"), false);
  });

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

  check("assessment watermarks track dates, status and Topic mappings while redacting title and notes", () => {
    const assessment = {
      id: "assessment-1",
      subjectId: "biology",
      title: "Private assessment title",
      assessmentDate: "2027-01-20",
      status: "active",
      topicIds: ["topic-membranes"],
      notes: "Private assessment notes",
      provenance: { sourceType: "learner-confirmed", confirmed: true }
    };
    const watermark = (record) => createSchedulerSourceWatermarks({
      subjectId: "biology", sources: { assessments: [record] }
    });
    const original = watermark(assessment);
    const privateEdit = watermark({ ...assessment, title: "Different private title", notes: "Different private notes" });
    assert.deepEqual(compareSchedulerSourceWatermarks(original, privateEdit), []);
    assert.equal(JSON.stringify(original).includes("Private assessment"), false);
    assert.deepEqual(compareSchedulerSourceWatermarks(original, watermark({
      ...assessment, assessmentDate: "2027-01-21"
    })), [{ store: "assessments", previousRecordCount: 1, currentRecordCount: 1 }]);
    assert.deepEqual(compareSchedulerSourceWatermarks(original, watermark({
      ...assessment, topicIds: []
    })), [{ store: "assessments", previousRecordCount: 1, currentRecordCount: 1 }]);
    assert.deepEqual(compareSchedulerSourceWatermarks(original, watermark({
      ...assessment, status: "completed"
    })), [{ store: "assessments", previousRecordCount: 1, currentRecordCount: 1 }]);
  });

  check("Topic priority and lifecycle changes are detected while labels and revision notes stay private", () => {
    const topic = {
      id: "topic-membranes",
      subjectId: "biology",
      title: "Cell membranes",
      priority: 3,
      weakness: false,
      status: "active"
    };
    const watermark = (record) => createSchedulerSourceWatermarks({
      subjectId: "biology", sources: { topics: [record] }
    });
    const original = watermark(topic);
    const renamed = watermark({ ...topic, title: "Different private Topic label" });
    assert.deepEqual(compareSchedulerSourceWatermarks(original, renamed), [
      { store: "topics", previousRecordCount: 1, currentRecordCount: 1 }
    ]);
    assert.equal(JSON.stringify(original).includes("Cell membranes"), false);
    assert.equal(JSON.stringify(renamed).includes("Different private Topic label"), false);
    assert.deepEqual(compareSchedulerSourceWatermarks(original, watermark({
      ...topic, priority: 5
    })), [{ store: "topics", previousRecordCount: 1, currentRecordCount: 1 }]);
    assert.deepEqual(compareSchedulerSourceWatermarks(original, watermark({
      ...topic, status: "archived"
    })), [{ store: "topics", previousRecordCount: 1, currentRecordCount: 1 }]);

    const event = {
      id: "topic-revision-1",
      topicId: topic.id,
      subjectId: topic.subjectId,
      occurredAt: 100,
      source: "learner-reported",
      provenance: "self-reported",
      note: "Private revision note"
    };
    const eventWatermark = (record) => createSchedulerSourceWatermarks({
      subjectId: "biology", sources: { topicRevisionEvents: [record] }
    });
    const eventOriginal = eventWatermark(event);
    assert.deepEqual(compareSchedulerSourceWatermarks(eventOriginal, eventWatermark({
      ...event, note: "Different private note"
    })), []);
    assert.deepEqual(compareSchedulerSourceWatermarks(eventOriginal, eventWatermark({
      ...event, occurredAt: 200
    })), [{ store: "topicRevisionEvents", previousRecordCount: 1, currentRecordCount: 1 }]);
    assert.equal(JSON.stringify(eventOriginal).includes("Private revision note"), false);
  });

  check("older saved plans become stale when Topic watermark categories are first introduced", () => {
    const previous = createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: { tasks: [{ id: "task-a", dueDate: "2027-01-20" }] }
    });
    previous.sources = previous.sources.filter((row) =>
      row.store !== "topics" && row.store !== "topicRevisionEvents"
    );
    const current = createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: {
        tasks: [{ id: "task-a", dueDate: "2027-01-20" }],
        topics: [{ id: "topic-a", subjectId: "biology", title: "Cell membranes", priority: 3 }],
        topicRevisionEvents: [{ id: "revision-a", topicId: "topic-a", subjectId: "biology", occurredAt: 100 }]
      }
    });
    assert.deepEqual(compareSchedulerSourceWatermarks(previous, current), [
      { store: "topicRevisionEvents", previousRecordCount: 0, currentRecordCount: 1 },
      { store: "topics", previousRecordCount: 0, currentRecordCount: 1 }
    ]);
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

  check("learner-profile watermarks include the Memory phase settings that change Scheduler priority", () => {
    const create = ({ warmingReviews = 2, expectedTrialsToMastery = 5, learningSpeedFactor = 1 }) =>
      createSchedulerSourceWatermarks({
        subjectId: "biology",
        sources: {
          learnerProfiles: [{
            id: "active-profile",
            profile: {
              expectedTrialsToMastery,
              learningSpeedFactor,
              phaseThresholds: {
                warmingReviews,
                stabilisingReviews: 5,
                stableUncertainty: 0.32,
                masteredStability: 8,
                masteredEasyStreak: 3
              }
            },
            schedulerAvailability: {
              timeZone: "Europe/London",
              weeklyWindows: [],
              fixedEvents: []
            }
          }]
        }
      });

    const initial = create({});
    const unrelatedSrsSetting = create({ learningSpeedFactor: 1.2 });
    assert.deepEqual(compareSchedulerSourceWatermarks(initial, unrelatedSrsSetting), []);

    const changedPhaseThreshold = create({ warmingReviews: 3 });
    assert.deepEqual(compareSchedulerSourceWatermarks(initial, changedPhaseThreshold), [
      { store: "learnerProfiles", previousRecordCount: 1, currentRecordCount: 1 }
    ]);

    const changedExpectedTrials = create({ expectedTrialsToMastery: 7 });
    assert.deepEqual(compareSchedulerSourceWatermarks(initial, changedExpectedTrials), [
      { store: "learnerProfiles", previousRecordCount: 1, currentRecordCount: 1 }
    ]);
  });

  check("Memory Card pace watermark tracks only the effective fallback duration inputs", () => {
    const create = (records) => createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: { memoryEtaHistory: records }
    });
    const first = create([{ actualMs: 60_000, graded: 6, cards: 6, predictedMs: 55_000 }]);
    const changedPredictionOnly = create([{ actualMs: 60_000, graded: 6, cards: 6, predictedMs: 50_000 }]);
    assert.deepEqual(compareSchedulerSourceWatermarks(first, changedPredictionOnly), []);

    const legacyZeroGraded = create([{ actualMs: 60_000, graded: 0, cards: 6 }]);
    const positiveGraded = create([{ actualMs: 60_000, graded: 6, cards: 6 }]);
    assert.deepEqual(compareSchedulerSourceWatermarks(legacyZeroGraded, positiveGraded), []);

    const changedPace = create([{ actualMs: 120_000, graded: 6, cards: 6 }]);
    assert.deepEqual(compareSchedulerSourceWatermarks(first, changedPace), [
      { store: "memoryEtaHistory", previousRecordCount: 1, currentRecordCount: 1 }
    ]);
    assert.equal(JSON.stringify(first).includes("predictedMs"), false);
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

  check("snapshots must match subject and unsupported current versions fail closed", () => {
    const first = createSchedulerSourceWatermarks({ subjectId: "biology" });
    const other = createSchedulerSourceWatermarks({ subjectId: "chemistry" });
    assert.throws(() => compareSchedulerSourceWatermarks(first, other), /same subject/);
    assert.throws(() => compareSchedulerSourceWatermarks(
      { ...first, policyVersion: 99 }, first
    ), /saved plan uses a newer Scheduler source-watermark policy/);
    assert.throws(() => compareSchedulerSourceWatermarks(
      first, { ...first, policyVersion: 99 }
    ), /current Scheduler source-watermark policy version is unsupported/);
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

  check("session watermark tracks each material first-pass evidence field without persisting private text", () => {
    const session = (overrides = {}) => ({
      id: "session-evidence",
      status: "active",
      phase: "first-pass",
      createdAt: 1,
      startedAt: 2,
      completedAt: null,
      currentItemId: "memory:target-a",
      repairCursor: 0,
      repairQueue: [],
      futureObligations: [],
      items: [{
        id: "memory:target-a",
        activity: "memory",
        firstPass: {
          occurredAt: 10,
          outcome: "incorrect",
          confidence: 0.4,
          uncertainty: 0.6,
          needsRepair: true,
          reason: "PRIVATE_REASON_BASE"
        },
        repairStatus: "queued",
        repairReasons: ["incorrect"],
        repairAttempts: 0,
        repairResolvedAt: null
      }],
      events: [{ type: "first-pass-outcome-recorded", details: "PRIVATE_EVENT_BASE" }],
      ...overrides
    });
    const snapshot = (record) => createSchedulerSourceWatermarks({
      subjectId: "biology",
      sources: { learningSessions: [record] }
    });
    const changed = (before, after) => {
      assert.deepEqual(compareSchedulerSourceWatermarks(snapshot(before), snapshot(after)), [
        { store: "learningSessions", previousRecordCount: 1, currentRecordCount: 1 }
      ]);
    };

    const base = session();
    changed(base, session({ items: [{
      ...base.items[0], firstPass: { ...base.items[0].firstPass, outcome: "partial" }
    }] }));
    changed(base, session({ items: [{
      ...base.items[0], firstPass: { ...base.items[0].firstPass, confidence: 0.8 }
    }] }));
    changed(base, session({ items: [{
      ...base.items[0], firstPass: { ...base.items[0].firstPass, uncertainty: 0.2 }
    }] }));
    changed(base, session({ items: [{
      ...base.items[0], firstPass: { ...base.items[0].firstPass, needsRepair: false }
    }] }));

    const privateEdit = session({
      items: [{
        ...base.items[0],
        firstPass: { ...base.items[0].firstPass, reason: "PRIVATE_REASON_CHANGED" }
      }],
      events: [{ type: "first-pass-outcome-recorded", details: "PRIVATE_EVENT_CHANGED" }]
    });
    assert.deepEqual(compareSchedulerSourceWatermarks(snapshot(base), snapshot(privateEdit)), []);
    const persisted = JSON.stringify(snapshot(base));
    assert.equal(persisted.includes("PRIVATE_REASON_BASE"), false);
    assert.equal(persisted.includes("PRIVATE_EVENT_BASE"), false);
  });

  check("session watermark tracks repair-sweep entry, attempt progression and resolution", () => {
    const firstPass = {
      id: "session-repair",
      status: "active",
      phase: "first-pass",
      createdAt: 1,
      startedAt: 2,
      currentItemId: "exam-question:q1",
      repairCursor: 0,
      repairQueue: [],
      futureObligations: [],
      items: [{
        id: "exam-question:q1",
        activity: "exam-question",
        firstPass: {
          occurredAt: 10, outcome: "partial", confidence: 0.5,
          uncertainty: 0.5, needsRepair: true
        },
        repairStatus: "queued",
        repairReasons: ["explicit-repair"],
        repairAttempts: 0,
        repairResolvedAt: null
      }]
    };
    const repair = {
      ...firstPass,
      phase: "repair-sweep",
      repairQueue: ["exam-question:q1"],
      items: [{ ...firstPass.items[0], repairStatus: "queued" }]
    };
    const attempted = {
      ...repair,
      repairCursor: 1,
      currentItemId: "exam-question:q1",
      items: [{ ...repair.items[0], repairAttempts: 1 }]
    };
    const resolved = {
      ...attempted,
      phase: "completed",
      status: "completed",
      completedAt: 50,
      items: [{
        ...attempted.items[0],
        repairStatus: "resolved-for-now",
        repairResolvedAt: 50
      }]
    };
    const watermark = (record) => createSchedulerSourceWatermarks({
      subjectId: "biology", sources: { learningSessions: [record] }
    });
    const expected = [{ store: "learningSessions", previousRecordCount: 1, currentRecordCount: 1 }];
    assert.deepEqual(compareSchedulerSourceWatermarks(watermark(firstPass), watermark(repair)), expected);
    assert.deepEqual(compareSchedulerSourceWatermarks(watermark(repair), watermark(attempted)), expected);
    assert.deepEqual(compareSchedulerSourceWatermarks(watermark(attempted), watermark(resolved)), expected);
  });

  check("future-obligation watermark preserves item, activity and reason identity across add/change/retirement", () => {
    const base = {
      id: "session-obligation",
      status: "stopped",
      phase: "first-pass",
      createdAt: 1,
      items: [{
        id: "memory:target-a", activity: "memory", firstPass: null,
        repairStatus: "future-obligation", repairAttempts: 1
      }],
      repairQueue: [],
      repairCursor: 0,
      futureObligations: []
    };
    const obligation = {
      itemId: "memory:target-a",
      activity: "memory",
      reason: "repair-attempt-limit",
      createdAt: 20
    };
    const added = { ...base, futureObligations: [obligation] };
    const changedIdentity = {
      ...base,
      futureObligations: [{
        ...obligation,
        itemId: "exam-question:q2",
        activity: "exam-question",
        reason: "explicit-repair-needed"
      }]
    };
    const retired = { ...base, futureObligations: [] };
    const watermark = (record) => createSchedulerSourceWatermarks({
      subjectId: "biology", sources: { learningSessions: [record] }
    });
    const expected = [{ store: "learningSessions", previousRecordCount: 1, currentRecordCount: 1 }];
    assert.deepEqual(compareSchedulerSourceWatermarks(watermark(base), watermark(added)), expected);
    assert.deepEqual(compareSchedulerSourceWatermarks(watermark(added), watermark(changedIdentity)), expected);
    assert.deepEqual(compareSchedulerSourceWatermarks(watermark(added), watermark(retired)), expected);

    const privateReasonEdit = {
      ...added,
      futureObligations: [{
        ...obligation,
        reason: "This is private free text with changed wording"
      }]
    };
    assert.deepEqual(compareSchedulerSourceWatermarks(watermark({
      ...base,
      futureObligations: [{ ...obligation, reason: "This is private free text with original wording" }]
    }), watermark(privateReasonEdit)), []);
    assert.equal(JSON.stringify(watermark(privateReasonEdit)).includes("PRIVATE_FREE_TEXT"), false);
  });

  check("stopped and completed sessions remain distinguishable, including unresolved versus resolved work", () => {
    const stopped = {
      id: "session-terminal",
      status: "stopped",
      phase: "first-pass",
      createdAt: 1,
      startedAt: 2,
      completedAt: null,
      repairCursor: 0,
      repairQueue: [],
      futureObligations: [{
        itemId: "memory:target-a",
        activity: "memory",
        reason: "unfinished-first-pass",
        createdAt: 30
      }],
      items: [{
        id: "memory:target-a",
        activity: "memory",
        firstPass: null,
        repairStatus: "future-obligation",
        repairAttempts: 0
      }]
    };
    const completed = {
      ...stopped,
      status: "completed",
      phase: "completed",
      completedAt: 40,
      futureObligations: [],
      items: [{
        ...stopped.items[0],
        firstPass: {
          occurredAt: 10, outcome: "correct", confidence: 0.9,
          uncertainty: 0.1, needsRepair: false
        },
        repairStatus: "not-required"
      }]
    };
    const watermark = (record) => createSchedulerSourceWatermarks({
      subjectId: "biology", sources: { learningSessions: [record] }
    });
    assert.deepEqual(compareSchedulerSourceWatermarks(watermark(stopped), watermark(completed)), [
      { store: "learningSessions", previousRecordCount: 1, currentRecordCount: 1 }
    ]);
  });

  console.log("\\nScheduler source watermark policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
