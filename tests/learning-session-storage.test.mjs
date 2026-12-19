import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const events = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "learning-session-storage-tests",
  localStorage: {
    getItem() { return null; },
    setItem() {},
    removeItem() {}
  }
};
globalThis.CustomEvent = class {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
  }
};
globalThis.document = {
  dispatchEvent(event) { events.push(event); }
};

const db = await import("../src/db.js");
assert.equal(db.DB_VERSION, 33);

function session(overrides = {}) {
  return {
    schemaVersion: 1,
    id: "session-biology-1",
    planId: "daily-plan-1",
    planSessionIndex: 1,
    status: "active",
    phase: "first-pass",
    createdAt: 100,
    updatedAt: 100,
    startedAt: 100,
    completedAt: null,
    policy: {
      includeUncertain: true,
      uncertaintyThreshold: 0.55,
      maxAdditionalAttempts: 1
    },
    estimatedStudyMs: 180000,
    items: [{
      id: "exam-question:question-1",
      targetId: "question-1",
      activity: "exam-question",
      kind: "exam-question",
      order: 0,
      estimatedDurationMs: 180000,
      priorityScore: 4,
      selectionReason: "Untouched exam coverage.",
      contentVersion: 1,
      firstPass: null,
      repairAttempts: 0,
      repairStatus: "not-assessed",
      repairReasons: [],
      // Older sessions may still contain this retired optional field. The
      // Topic-first lifecycle ignores it without invalidating useful progress.
      reactivationObligations: [{ targetId: "retired-target", triggerId: "old-trigger" }]
    }],
    repairQueue: [],
    repairCursor: 0,
    futureObligations: [],
    currentItemId: null,
    events: [{ type: "session-created", at: 100, itemCount: 1 }],
    ...overrides
  };
}

test.before(async () => {
  await db.initDB("neuronet-learning-session-storage-tests");
  await db.clearLearningSessions();
});

test.beforeEach(async () => {
  await db.clearLearningSessions();
});

test.after(() => {
  db.closeDB();
});

test("session snapshots persist by account and queue an ordinary sync upsert", async () => {
  const saved = await db.saveLearningSession(session());
  assert.equal(saved.id, "session-biology-1");
  assert.deepEqual(await db.getLearningSession(saved.id), saved);
  assert.deepEqual(await db.getAllLearningSessions(), [saved]);

  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) =>
    row.collection === "learningSessions" &&
    row.recordId === saved.id &&
    row.type === "upsert"
  ));
  assert.ok(events.some((event) =>
    event.detail?.type === "upsert-learning-session" &&
    event.detail?.ids?.includes(saved.id)
  ));
});

test("Topic revision activities persist as a supported learning-session type", async () => {
  const topicSession = session({
    id: "session-topic-revision",
    items: [{
      id: "topic:bio-cells",
      targetId: "bio-cells",
      activity: "topic",
      kind: "topic",
      order: 0,
      estimatedDurationMs: 15 * 60_000,
      priorityScore: 4,
      selectionReason: "Topic has not yet been recorded as revised.",
      contentVersion: null,
      firstPass: null,
      repairAttempts: 0,
      repairStatus: "not-assessed",
      repairReasons: []
    }]
  });

  const saved = await db.saveLearningSession(topicSession);
  assert.equal(saved.items[0].activity, "topic");
  assert.deepEqual(await db.getLearningSession(saved.id), saved);
  assert.ok((await db.getSyncOutbox(100)).some((row) =>
    row.collection === "learningSessions" &&
    row.recordId === saved.id &&
    row.type === "upsert"
  ));

  await assert.rejects(db.saveLearningSession(session({
    id: "session-unsupported-activity",
    items: [{ ...topicSession.items[0], id: "unsupported:item", activity: "unsupported" }]
  })), /Unsupported learning-session activity/);
});

test("saving progress appends events and cannot rewrite existing history", async () => {
  const original = session();
  await db.saveLearningSession(original);

  const continued = {
    ...original,
    updatedAt: 200,
    currentItemId: "exam-question:question-1",
    events: [...original.events, {
      type: "first-pass-outcome-recorded",
      at: 200,
      itemId: "exam-question:question-1",
      outcome: "partial"
    }]
  };
  await db.saveLearningSession(continued);
  assert.deepEqual(await db.getLearningSession(original.id), continued);

  const rewritten = {
    ...continued,
    updatedAt: 300,
    events: [
      { ...continued.events[0], type: "fabricated-session-event" },
      ...continued.events.slice(1)
    ]
  };
  await assert.rejects(db.saveLearningSession(rewritten), /cannot be edited or reordered/);

  const truncated = {
    ...continued,
    updatedAt: 300,
    events: continued.events.slice(0, 1)
  };
  await assert.rejects(db.saveLearningSession(truncated), /append-only/);

  const silentMutation = {
    ...continued,
    updatedAt: 300,
    currentItemId: "a-different-item"
  };
  await assert.rejects(db.saveLearningSession(silentMutation), /must append an audit event/);
});

test("a saved horizon plan revision is synced and remains immutable with its session context", async () => {
  const revision = {
    schemaVersion: 1,
    id: "revision-biology-1",
    seriesKey: "scheduler:biology:both:mixed",
    revisionNumber: 1,
    subjectId: "biology",
    subjectKey: "biology",
    createdAt: 100,
    todayDateKey: "2026-12-16",
    horizonEndDateKey: "2026-12-22",
    timeZone: "Europe/London",
    sessions: [{ sessionId: "session-biology-1", sessionIndex: 1, dateKey: "2026-12-17",
      itemIds: ["exam-question:question-1"], estimatedStudyMs: 180000, slot: null, deferral: null }],
    daySummaries: [{ dateKey: "2026-12-17", status: "all-placed", placedSessionCount: 1 }]
  };
  const original = session({
    context: {
      subjectId: "biology",
      planning: {
        horizonPlanRevisionRef: {
          id: revision.id,
          seriesKey: revision.seriesKey,
          revisionNumber: revision.revisionNumber,
          anchorSessionId: "session-biology-1"
        },
        horizonPlanRevision: revision
      }
    }
  });
  const saved = await db.saveLearningSession(original);
  assert.deepEqual(saved.context.planning.horizonPlanRevision, revision);
  assert.ok((await db.getSyncOutbox(100)).some((row) =>
    row.collection === "learningSessions" && row.recordId === saved.id && row.type === "upsert"
  ));

  const rewritten = {
    ...saved,
    updatedAt: 200,
    events: [...saved.events, { type: "test-audit-update", at: 200 }],
    context: {
      ...saved.context,
      planning: {
        ...saved.context.planning,
        horizonPlanRevision: { ...revision, revisionNumber: 99 }
      }
    }
  };
  await assert.rejects(db.saveLearningSession(rewritten), /planning field cannot be rewritten: context/);
  assert.deepEqual(await db.getLearningSession(saved.id), saved);
});

test("saved planning context and numerical decision traces cannot be rewritten", async () => {
  const original = session({
    context: {
      subjectId: "biology",
      planning: {
        activityMode: "mixed",
        budgetSnapshot: { suggestedStudyMs: 1200000, basis: "observed-capacity" }
      }
    },
    items: [{
      ...session().items[0],
      priorityReasons: [{
        code: "recent-mark-loss",
        label: "Recent marks",
        contribution: 0.3,
        rawContribution: 12
      }],
      decisionInputs: {
        model: "exam-question-selection",
        policyVersion: 1,
        score: 12,
        evidenceReferences: [{ id: "attempt-1", questionVersion: 2 }]
      }
    }]
  });
  await db.saveLearningSession(original);

  const appendAuditEvent = (patch) => ({
    ...original,
    ...patch,
    updatedAt: 200,
    events: [...original.events, { type: "test-audit-update", at: 200 }]
  });

  await assert.rejects(db.saveLearningSession(appendAuditEvent({
    context: {
      ...original.context,
      planning: {
        ...original.context.planning,
        budgetSnapshot: { suggestedStudyMs: 9999999, basis: "invented" }
      }
    }
  })), /planning field cannot be rewritten: context/);

  await assert.rejects(db.saveLearningSession(appendAuditEvent({
    items: [{
      ...original.items[0],
      decisionInputs: { ...original.items[0].decisionInputs, score: 999 }
    }]
  })), /decision field cannot be rewritten: exam-question:question-1.decisionInputs/);

  await assert.rejects(db.saveLearningSession(appendAuditEvent({
    items: [{
      ...original.items[0],
      priorityReasons: [{
        code: "different-factor",
        label: "Rewritten reason",
        contribution: 999
      }]
    }]
  })), /decision field cannot be rewritten: exam-question:question-1.priorityReasons/);

  assert.deepEqual(await db.getLearningSession(original.id), original);
});

test("recorded learning outcomes cannot be edited after they are appended", async () => {
  const original = session();
  await db.saveLearningSession(original);

  const recorded = {
    ...original,
    updatedAt: 200,
    items: [{
      ...original.items[0],
      firstPass: {
        outcome: "partial",
        confidence: 0.5,
        uncertainty: 0.5,
        needsRepair: false,
        reason: null,
        occurredAt: 200
      }
    }],
    events: [...original.events, {
      type: "first-pass-outcome-recorded",
      at: 200,
      itemId: original.items[0].id,
      outcome: "partial"
    }]
  };
  await db.saveLearningSession(recorded);

  const rewritten = {
    ...recorded,
    updatedAt: 300,
    items: [{
      ...recorded.items[0],
      firstPass: { ...recorded.items[0].firstPass, outcome: "correct" }
    }],
    events: [...recorded.events, { type: "attempt-corrected", at: 300 }]
  };
  await assert.rejects(db.saveLearningSession(rewritten), /first-pass outcome cannot be rewritten/);
  assert.deepEqual(await db.getLearningSession(original.id), recorded);
});

test("completed sessions cannot be reopened or changed to another terminal state", async () => {
  const original = session();
  await db.saveLearningSession(original);
  const completed = {
    ...original,
    status: "completed",
    phase: "completed",
    updatedAt: 200,
    completedAt: 200,
    events: [...original.events, { type: "session-completed", at: 200 }]
  };
  await db.saveLearningSession(completed);

  await assert.rejects(db.saveLearningSession({
    ...completed,
    status: "active",
    phase: "first-pass",
    updatedAt: 300,
    completedAt: null,
    events: [...completed.events, { type: "session-reopened", at: 300 }]
  }), /immutable/);
});

test("replacement snapshots append new sessions and explicitly remove omitted sessions", async () => {
  const first = session();
  await db.saveLearningSession(first);
  const second = session({
    id: "session-chemistry-1",
    planId: "daily-plan-2",
    createdAt: 300,
    updatedAt: 300,
    startedAt: 300,
    items: [{
      id: "memory:card-chem-1",
      targetId: "card-chem-1",
      activity: "memory",
      kind: "flashcard",
      order: 0,
      estimatedDurationMs: 9000,
      priorityScore: 2,
      selectionReason: "Due retrieval.",
      contentVersion: null,
      firstPass: null,
      repairAttempts: 0,
      repairStatus: "not-assessed",
      repairReasons: []
    }],
    events: [{ type: "session-created", at: 300, itemCount: 1 }]
  });

  assert.equal(await db.replaceLearningSessions([first, second]), 2);
  assert.equal((await db.getAllLearningSessions()).length, 2);
  assert.equal(await db.replaceLearningSessions([second]), 1);
  assert.equal(await db.getLearningSession(first.id), null);
  assert.deepEqual(await db.getLearningSession(second.id), second);
});

test("learning-session records are rejected when malformed or oversized", async () => {
  await assert.rejects(db.saveLearningSession({
    ...session(),
    id: ""
  }), /valid ID/);

  await assert.rejects(db.saveLearningSession({
    ...session(),
    items: []
  }), /at least one item/);

  await assert.rejects(db.saveLearningSession({
    ...session(),
    items: [{
      ...session().items[0],
      estimatedDurationMs: 0
    }]
  }), /positive duration/);

  await assert.rejects(db.saveLearningSession({
    ...session(),
    events: [{ type: "no timestamp" }]
  }), /type and timestamp/);
});

test("learning sessions remain isolated between independent local workspaces", async () => {
  await db.clearLearningSessions();
  const saved = session({ id: "session-account-a" });
  await db.saveLearningSession(saved);

  db.closeDB();
  await db.initDB("neuronet-learning-session-storage-account-b");
  assert.equal(await db.getLearningSession(saved.id), null);

  db.closeDB();
  await db.initDB("neuronet-learning-session-storage-tests");
  assert.deepEqual(await db.getLearningSession(saved.id), saved);
});

test("an interrupted session/outbox transaction rolls back the whole snapshot", async () => {
  const original = session();
  await db.saveLearningSession(original);
  const outboxBefore = await db.getSyncOutbox(100);
  const next = {
    ...original,
    updatedAt: 200,
    currentItemId: "exam-question:question-1",
    events: [...original.events, {
      type: "first-pass-outcome-recorded",
      at: 200,
      itemId: "exam-question:question-1",
      outcome: "partial"
    }]
  };

  const probeRequest = indexedDB.open("neuronet-learning-session-storage-tests");
  const probeDb = await new Promise((resolve, reject) => {
    probeRequest.onsuccess = () => resolve(probeRequest.result);
    probeRequest.onerror = () => reject(probeRequest.error);
  });
  const probeTransaction = probeDb.transaction(["syncOutbox"], "readwrite");
  const objectStorePrototype = Object.getPrototypeOf(probeTransaction.objectStore("syncOutbox"));
  probeTransaction.abort();

  const originalPut = objectStorePrototype.put;
  let interrupted = false;
  objectStorePrototype.put = function (value, ...args) {
    const request = originalPut.call(this, value, ...args);
    if (!interrupted && value?.collection === "learningSessions" &&
        value?.recordId === original.id) {
      interrupted = true;
      this.transaction.abort();
    }
    return request;
  };

  try {
    await assert.rejects(db.saveLearningSession(next));
  } finally {
    objectStorePrototype.put = originalPut;
    probeDb.close();
  }

  assert.equal(interrupted, true, "the test must interrupt the actual session sync write");
  assert.deepEqual(await db.getLearningSession(original.id), original);
  assert.deepEqual(await db.getSyncOutbox(100), outboxBefore);
});
