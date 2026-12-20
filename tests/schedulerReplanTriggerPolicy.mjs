import assert from "node:assert/strict";
import {
  SCHEDULER_REPLAN_TRIGGER_POLICY_VERSION,
  classifySchedulerReplanTrigger,
  consumeExpectedSchedulerSessionSave,
  isSchedulerRemoteSourceRefresh
} from "../src/tools/schedulerReplanTriggerPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  check("learning session lifecycle and outcome changes trigger a replan", () => {
    const trigger = classifySchedulerReplanTrigger({
      store: "learningSessions",
      type: "upsert-learning-session",
      ids: ["session-b", "session-a"]
    }, { now: 100 });
    assert.deepEqual(trigger, {
      policyVersion: SCHEDULER_REPLAN_TRIGGER_POLICY_VERSION,
      store: "learningSessions",
      type: "upsert-learning-session",
      reason: "A learning session changed or produced a new outcome.",
      recordIds: ["session-a", "session-b"],
      remote: false,
      occurredAt: 100
    });
  });

  check("evidence, marks, deadlines and learner availability changes have distinct explanations", () => {
    const cases = [
      ["learningEvidence", "New Memory learning evidence was recorded."],
      ["assessments", "An assessment date, status or Topic mapping changed."],
      ["examQuestionAttempts", "A new exam-question attempt or mark was recorded."],
      ["tasks", "A Todo task, checklist or deadline changed."],
      ["commitments", "A recurring commitment changed."],
      ["learnerProfiles", "Availability or learner settings changed."]
    ];
    for (const [store, reason] of cases) {
      assert.equal(classifySchedulerReplanTrigger({ store, type: "upsert" }, { now: 200 }).reason, reason);
    }
  });

  check("learning content and canonical Topic associations request a fresh decision", () => {
    for (const store of ["cards", "nodes", "quotes", "cues", "examQuestions", "subjects", "topics"]) {
      assert.ok(classifySchedulerReplanTrigger({ store, type: "upsert" }, { now: 300 }));
    }
  });

  check("Topic revision events infer their collection and explain the new evidence", () => {
    const trigger = classifySchedulerReplanTrigger({
      type: "upsert-topic-revision-event",
      ids: ["topic-revision-1"]
    }, { now: 251 });
    assert.equal(trigger.store, "topicRevisionEvents");
    assert.equal(trigger.reason, "A Topic revision was recorded.");
  });

  check("Topic replacement and deletion events infer their collections", () => {
    const topic = classifySchedulerReplanTrigger({
      type: "bulk-upsert-topic",
      ids: ["topic-a"]
    }, { now: 252 });
    assert.equal(topic.store, "topics");
    assert.equal(topic.reason, "Topic priority, weakness or ownership changed.");

    const deleted = classifySchedulerReplanTrigger({
      type: "delete-topic",
      ids: ["topic-a"]
    }, { now: 253 });
    assert.equal(deleted.store, "topics");

    const revisions = classifySchedulerReplanTrigger({
      type: "bulk-upsert-topic-revision-event",
      ids: ["revision-a"]
    }, { now: 254 });
    assert.equal(revisions.store, "topicRevisionEvents");
  });

  check("assessment database events infer their collection when store is omitted", () => {
    const trigger = classifySchedulerReplanTrigger({
      type: "upsert-assessment",
      ids: ["assessment-1"]
    }, { now: 250 });
    assert.equal(trigger.store, "assessments");
    assert.equal(trigger.reason, "An assessment date, status or Topic mapping changed.");
  });

  check("legacy typed database events infer their collection when store is omitted", () => {
    const task = classifySchedulerReplanTrigger({
      type: "upsert-task",
      ids: ["task-a"]
    }, { now: 350 });
    assert.equal(task.store, "tasks");
    assert.equal(task.reason, "A Todo task, checklist or deadline changed.");

    const memoryCard = classifySchedulerReplanTrigger({
      type: "upsert-card",
      ids: ["card-a"]
    }, { now: 351 });
    assert.equal(memoryCard.store, "cards");

    const quote = classifySchedulerReplanTrigger({
      type: "delete-quote",
      ids: ["quote-a"]
    }, { now: 352 });
    assert.equal(quote.store, "quotes");

    const genericUnknown = classifySchedulerReplanTrigger({
      type: "upsert",
      ids: ["unknown-a"]
    }, { now: 353 });
    assert.equal(genericUnknown, null);
  });

  check("remote sync changes are distinguished and record IDs are normalized", () => {
    const trigger = classifySchedulerReplanTrigger({
      store: "tasks",
      type: "bulk-upsert-task",
      ids: [" task-b ", "", "task-a", "task-a"],
      remote: true
    }, { now: 400 });
    assert.equal(trigger.remote, true);
    assert.deepEqual(trigger.recordIds, ["task-a", "task-b"]);
  });

  check("Scheduler revision writes and unrelated stores do not cause replan loops", () => {
    assert.equal(classifySchedulerReplanTrigger({
      store: "schedulerPlanRevisions", type: "upsert-scheduler-plan-revision"
    }, { now: 500 }), null);
    assert.equal(classifySchedulerReplanTrigger({
      store: "syncOutbox", type: "upsert"
    }, { now: 500 }), null);
    assert.equal(classifySchedulerReplanTrigger({
      store: "tasks", type: "unknown-operation"
    }, { now: 500 }), null);
  });

  check("every persisted source-watermark category has a readable replan reason", () => {
    const cases = [
      ["learningSessions", "upsert-learning-session"],
      ["learningEvidence", "bulk-upsert-learning-evidence"],
      ["examQuestionAttempts", "bulk-upsert-exam-question-attempt"],
      ["examQuestions", "upsert-exam-question"],
      ["topics", "bulk-upsert-topic"],
      ["topicRevisionEvents", "bulk-upsert-topic-revision-event"],
      ["learnerProfiles", "upsert-learner-profile"],
      ["memoryEtaHistory", "upsert"],
      ["schedulerPolicy", "upsert"],
      ["subjects", "bulk-upsert"],
      ["decks", "upsert-deck"],
      ["heaps", "upsert-heap"],
      ["tags", "upsert-tag"],
      ["tasks", "upsert-task"],
      ["commitments", "upsert-commitment"],
      ["cards", "upsert-card"],
      ["nodes", "upsert"],
      ["quotes", "upsert-quote"],
      ["cues", "upsert-cue"]
    ];
    for (const [store, type] of cases) {
      const trigger = classifySchedulerReplanTrigger({ store, type }, { now: 900 });
      assert.ok(trigger, store + " must create a reasoned trigger");
      assert.ok(trigger.reason.length > 0, store + " must have a readable reason");
    }
  });

  check("Timer history does not trigger replanning because it does not affect the plan", () => {
    assert.equal(classifySchedulerReplanTrigger({
      store: "timerHistory", type: "upsert"
    }, { now: 900 }), null);
  });

  check("remote pull and snapshot notifications request a source reload only when records changed", () => {
    assert.equal(isSchedulerRemoteSourceRefresh({
      type: "sync-pull-applied", count: 2, remote: true
    }), true);
    assert.equal(isSchedulerRemoteSourceRefresh({
      type: "sync-snapshot-applied", count: 1, remote: true
    }), true);
    assert.equal(isSchedulerRemoteSourceRefresh({
      type: "sync-pull-applied", count: 0, remote: true
    }), false);
    assert.equal(isSchedulerRemoteSourceRefresh({
      type: "sync-snapshot-applied", count: 3, remote: false
    }), false);
    assert.equal(isSchedulerRemoteSourceRefresh({
      type: "ordinary-refresh", count: 3, remote: true
    }), false);
  });

  check("only choosing the remote side of a source conflict triggers replanning", () => {
    const remote = classifySchedulerReplanTrigger({
      type: "sync-conflict-resolved",
      store: "tasks",
      ids: ["task-a"],
      remote: true
    }, { now: 901 });
    assert.equal(remote.store, "tasks");
    assert.equal(remote.remote, true);
    assert.equal(classifySchedulerReplanTrigger({
      type: "sync-conflict-resolved",
      store: "tasks",
      ids: ["task-a"],
      remote: false
    }, { now: 901 }), null);
  });

  check("legacy unscoped refresh events do not falsely stale a saved plan", () => {
    assert.equal(classifySchedulerReplanTrigger(null, { now: 600 }), null);
    assert.equal(classifySchedulerReplanTrigger({}, { now: 600 }), null);
  });

  check("malformed event details and trigger timestamps are rejected", () => {
    assert.throws(() => classifySchedulerReplanTrigger([], { now: 100 }), /must be an object/);
    assert.throws(() => classifySchedulerReplanTrigger({}, { now: NaN }), /finite and non-negative/);
    assert.equal(classifySchedulerReplanTrigger({}, { now: 100 }), null);
  });


  check("new plan session inserts are ignored once but later lifecycle updates remain actionable", () => {
    const expected = new Set(["new-session-a", "new-session-b"]);
    const first = classifySchedulerReplanTrigger({
      store: "learningSessions",
      type: "upsert-learning-session",
      ids: ["new-session-a"]
    }, { now: 700 });
    assert.equal(consumeExpectedSchedulerSessionSave(first, expected), true);
    assert.deepEqual([...expected], ["new-session-b"]);
    assert.equal(consumeExpectedSchedulerSessionSave(first, expected), false);

    const laterUpdate = classifySchedulerReplanTrigger({
      store: "learningSessions",
      type: "upsert-learning-session",
      ids: ["new-session-a"]
    }, { now: 800 });
    assert.equal(consumeExpectedSchedulerSessionSave(laterUpdate, expected), false);
  });

  check("mixed or untracked session writes are never suppressed", () => {
    const expected = new Set(["new-session-a"]);
    const mixed = {
      store: "learningSessions",
      type: "upsert-learning-session",
      recordIds: ["new-session-a", "old-session"]
    };
    assert.equal(consumeExpectedSchedulerSessionSave(mixed, expected), false);
    assert.deepEqual([...expected], ["new-session-a"]);
    assert.throws(() => consumeExpectedSchedulerSessionSave(mixed, []), /must be a Set/);
  });

  console.log("\\nScheduler replan trigger policy: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
