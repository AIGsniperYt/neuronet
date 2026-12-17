import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const emitted = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "memory-evidence-profile-merge-tests",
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
  dispatchEvent(event) { emitted.push(event); }
};

const db = await import("../src/db.js");
const { createMemoryAttemptEvidence } = await import("../src/learningEvidence.js");

test.before(async () => {
  await db.initDB("neuronet-memory-evidence-profile-merge-tests");
});

test.after(() => {
  db.closeDB();
});

test("Memory evidence saves merge Memory learning factors without erasing Scheduler availability", async () => {
  const availability = {
    timeZone: "Europe/London",
    policyVersion: 1,
    weeklyWindows: [{
      id: "biology-monday",
      weekday: 1,
      startTime: "16:00",
      endTime: "18:00",
      confirmed: true,
      disambiguation: null
    }],
    fixedEvents: [{
      id: "dentist",
      dateKey: "2026-12-21",
      startTime: "10:00",
      endTime: "11:00",
      timeZone: "Europe/London",
      confirmed: true,
      source: "learner-entered",
      disambiguation: null
    }]
  };
  await db.saveLearnerProfile({
    learningSpeedFactor: 1,
    noiseTolerance: 0.65,
    schedulerAvailability: availability,
    retainedExtension: { version: 3, enabled: true }
  });

  const card = await db.addCard({
    id: "memory-profile-merge-card",
    front: "What is active transport?",
    back: "Movement against a concentration gradient using energy.",
    deck: "Biology",
    tags: ["transport"],
    meta: { nextReview: 1000, U: 0.4, S: 0.5, D: 2, reviewCount: 1 }
  });
  const updatedCard = {
    ...card,
    meta: { ...card.meta, nextReview: 5000, reviewCount: 2, recentGrades: ["easy"] }
  };
  const memoryProfile = {
    learningSpeedFactor: 1.12,
    noiseTolerance: 0.7,
    stabilityGainRate: 1.04,
    updatedAt: 2000
  };
  const evidence = createMemoryAttemptEvidence({
    attemptId: "memory-profile-merge-attempt",
    occurredAt: 2000,
    sessionId: "memory-profile-merge-session",
    targetKind: "card",
    targetId: card.id,
    grade: "easy",
    observedResponseTimeMs: 5000,
    responseTimeMsUsedForSrs: 5000,
    answerReviewDwellMs: 1000,
    memoryBefore: card.meta,
    memoryAfter: updatedCard.meta,
    profileBefore: { learningSpeedFactor: 1 },
    profileAfter: memoryProfile,
    context: { subjectId: "biology-id" }
  });

  const saved = await db.persistMemoryAttempt({
    targetKind: "card",
    targetRecord: updatedCard,
    evidence,
    learnerProfile: memoryProfile
  });
  assert.equal(saved.duplicate, false);

  const afterMemory = await db.getLearnerProfile();
  assert.deepEqual(afterMemory.profile.schedulerAvailability, availability);
  assert.deepEqual(afterMemory.profile.retainedExtension, { version: 3, enabled: true });
  assert.equal(afterMemory.profile.learningSpeedFactor, 1.12);
  assert.equal(afterMemory.profile.noiseTolerance, 0.7);
  assert.equal(afterMemory.profile.stabilityGainRate, 1.04);
  assert.ok(await db.getAllLearningEvidence().then((rows) =>
    rows.some((row) => row.id === evidence.id)
  ));

  // A replay of the same immutable attempt remains a no-op even if another
  // writer has since changed the Scheduler-owned part of the profile.
  const laterAvailability = {
    ...availability,
    weeklyWindows: [{
      ...availability.weeklyWindows[0],
      startTime: "17:00"
    }]
  };
  await db.saveLearnerProfile({
    ...afterMemory.profile,
    schedulerAvailability: laterAvailability
  });
  const replay = await db.persistMemoryAttempt({
    targetKind: "card",
    targetRecord: updatedCard,
    evidence,
    learnerProfile: memoryProfile
  });
  assert.equal(replay.duplicate, true);
  const afterReplay = await db.getLearnerProfile();
  assert.deepEqual(afterReplay.profile.schedulerAvailability, laterAvailability);
  assert.equal(afterReplay.profile.learningSpeedFactor, 1.12);

  assert.ok(emitted.some((event) =>
    event.detail?.type === "upsert-learning-evidence" &&
    event.detail?.ids?.includes(evidence.id)
  ));
});
