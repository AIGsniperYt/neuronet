import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { createMemoryAttemptEvidence } from "../src/learningEvidence.js";
import { createErrorLogEntry } from "../src/tools/errorLogModel.js";

const dbEvents = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "learning-evidence-storage-tests",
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
  dispatchEvent(event) { dbEvents.push(event); }
};

const db = await import("../src/db.js");
const DB_VERSION = db.DB_VERSION;

const initialMemory = { S: 1, D: 1, U: 0.5, interval: 0, reviewCount: 0, L_phase: "new" };
const learnedMemory = { S: 1.4, D: 0.95, U: 0.42, interval: 0.2, reviewCount: 1, L_phase: "warming" };
const profileBefore = { learningSpeedFactor: 1, forgettingResistance: 1, updatedAt: 900 };
const profileAfter = { learningSpeedFactor: 1.01, forgettingResistance: 1, updatedAt: 1000 };

function cardRecord(id = "card-evidence-1", memory = learnedMemory) {
  return {
    id,
    type: "card",
    front: "A private prompt",
    back: "A private answer",
    deck: "Biology",
    meta: { ...memory },
    updatedAt: 1000
  };
}

function evidenceRecord({
  id = "attempt-evidence-1",
  targetId = "card-evidence-1",
  grade = "easy",
  occurredAt = 1000
} = {}) {
  return createMemoryAttemptEvidence({
    attemptId: id,
    occurredAt,
    sessionId: "session-evidence-1",
    targetKind: "card",
    targetId,
    actionType: "retrieval",
    grade,
    observedResponseTimeMs: 1800,
    responseTimeMsUsedForSrs: 1800,
    answerReviewDwellMs: 3200,
    memoryBefore: initialMemory,
    memoryAfter: learnedMemory,
    profileBefore,
    profileAfter,
    context: {
      subjectId: "biology",
      deckId: "membranes",
      studyMode: "card-learning",
      routeMode: "focused_block",
      activeQueueSize: 8
    }
  });
}

async function waitForDelete(name) {
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Database deletion was blocked: " + name));
  });
}

test("the completed attempt atomically persists current card, profile, evidence and sync operations", async () => {
  await db.initDB();
  assert.equal(DB_VERSION, 33);

  const evidence = evidenceRecord();
  const targetRecord = cardRecord();
  await db.persistMemoryAttempt({
    targetKind: "card",
    targetRecord,
    evidence,
    learnerProfile: profileAfter
  });

  const [storedCard, storedProfile, attempts, outbox] = await Promise.all([
    db.getCard(targetRecord.id),
    db.getLearnerProfile(),
    db.getAllLearningEvidence(),
    db.getSyncOutbox(100)
  ]);

  assert.equal(storedCard.id, targetRecord.id);
  assert.equal(storedCard.meta.S, learnedMemory.S);
  assert.equal(storedCard.front, "A private prompt");
  assert.deepEqual(storedProfile.profile, profileAfter);
  assert.equal(attempts.length, 1);
  assert.deepEqual(attempts[0], evidence);

  const expectedKeys = new Set([
    "cards\u001f" + targetRecord.id,
    "learnerProfiles\u001fcurrent",
    "learningEvidence\u001f" + evidence.id
  ]);
  for (const operation of outbox) {
    expectedKeys.delete(operation.collection + "\u001f" + operation.recordId);
  }
  assert.equal(expectedKeys.size, 0, "all three records should enter the existing sync outbox");
  assert.ok(dbEvents.some((event) => event.detail?.type === "upsert-card"));

  // Evidence deliberately stores references and learning signals, not the
  // study prompt or answer text. The content remains on the canonical card.
  assert.equal(JSON.stringify(attempts[0]).includes("A private prompt"), false);
  assert.equal(JSON.stringify(attempts[0]).includes("A private answer"), false);
});

test("Error Log entries can be edited, restored and deleted", async () => {
  const entry = createErrorLogEntry({
    id: "error-log-storage-1",
    sourceKind: "memory",
    sourceAttemptId: "memory-attempt-storage-1",
    sessionId: "session-storage-1",
    targetKind: "card",
    targetId: "card-evidence-1",
    subjectId: "biology",
    topicIds: ["topic-membranes"],
    categoryCode: "K",
    description: "I could not recall the definition.",
    occurredAt: 2000
  });
  await db.saveErrorLogEntry(entry);
  assert.equal((await db.getAllErrorLogEntries()).length, 1);
  assert.ok((await db.getSyncOutbox(100)).some((row) =>
    row.collection === "errorLogEntries" && row.recordId === entry.id && row.type === "upsert"
  ));

  await db.saveErrorLogEntry({
    ...entry,
    categoryCode: "C",
    notes: "Corrected after reviewing the explanation.",
    updatedAt: 3000
  });
  const edited = (await db.getAllErrorLogEntries())[0];
  assert.equal(edited.categoryCode, "C");
  assert.match(edited.notes, /Corrected/);

  await db.replaceErrorLogEntries([{ ...edited, description: "Updated wording." }]);
  assert.equal((await db.getAllErrorLogEntries())[0].description, "Updated wording.");
  await db.deleteErrorLogEntry(entry.id);
  assert.deepEqual(await db.getAllErrorLogEntries(), []);
  assert.ok((await db.getSyncOutbox(100)).some((row) =>
    row.collection === "errorLogEntries" && row.recordId === entry.id && row.type === "delete"
  ));
});

test("Scheduler availability settings persist in the account profile and ordinary sync payload", async () => {
  const schedulerAvailability = {
    policyVersion: 1,
    timeZone: "Europe/London",
    weeklyWindows: [{
      id: "availability-window-1",
      weekday: 3,
      startTime: "16:00",
      endTime: "19:00",
      source: "learner-declared",
      confirmed: true
    }],
    fixedEvents: [{
      id: "fixed-event-1",
      title: "Chemistry lesson",
      dateKey: "2026-12-16",
      startTime: "09:00",
      endTime: "10:00",
      timeZone: "Europe/London",
      source: "learner-entered",
      confirmed: true,
      disambiguation: null
    }]
  };
  const saved = await db.saveLearnerProfile({
    ...profileAfter,
    schedulerAvailability
  });
  assert.deepEqual(saved.profile.schedulerAvailability, schedulerAvailability);
  assert.deepEqual(
    (await db.getLearnerProfile()).profile.schedulerAvailability,
    schedulerAvailability
  );

  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) =>
    row.collection === "learnerProfiles" &&
    row.recordId === "current" &&
    row.type === "upsert" &&
    row.payload?.profile?.schedulerAvailability?.fixedEvents?.[0]?.id === "fixed-event-1"
  ));
});

test("replaying an identical attempt is idempotent and a conflicting replay rolls back", async () => {
  const evidence = evidenceRecord();
  const targetRecord = cardRecord();
  await db.persistMemoryAttempt({
    targetKind: "card",
    targetRecord,
    evidence,
    learnerProfile: profileAfter
  });

  // Simulate a newer attempt/projection. Replaying an old attempt ID must
  // not roll either current state backwards.
  const newerCard = cardRecord("card-evidence-1", { ...learnedMemory, S: 2.2 });
  await db.addCard(newerCard);
  const newerProfile = { learningSpeedFactor: 1.2, forgettingResistance: 1.1, updatedAt: 2000 };
  await db.saveLearnerProfile(newerProfile);

  const replayResult = await db.persistMemoryAttempt({
    targetKind: "card",
    targetRecord,
    evidence,
    learnerProfile: profileAfter
  });
  assert.equal(replayResult.duplicate, true);
  assert.equal((await db.getAllLearningEvidence()).filter((row) => row.id === evidence.id).length, 1);
  assert.equal((await db.getCard(targetRecord.id)).meta.S, 2.2);
  assert.deepEqual((await db.getLearnerProfile()).profile, newerProfile);

  const changedEvidence = evidenceRecord({ grade: "didnt_know" });
  const changedTarget = cardRecord("card-evidence-1", { ...learnedMemory, S: 99 });
  await assert.rejects(
    db.persistMemoryAttempt({
      targetKind: "card",
      targetRecord: changedTarget,
      evidence: changedEvidence,
      learnerProfile: { learningSpeedFactor: 1.5 }
    }),
    /different evidence/
  );

  assert.equal((await db.getCard(targetRecord.id)).meta.S, 2.2);
  assert.deepEqual((await db.getLearnerProfile()).profile, newerProfile);
  assert.equal((await db.getAllLearningEvidence()).length, 1);
});

test("profile and evidence follow the owned local workspace but never leak into another account", async () => {
  // Isolate this workspace-migration scenario from evidence written by the
  // earlier atomicity/replay tests in this same test database.
  await db.clearLearningEvidence();
  await db.clearLearnerProfiles();
  const evidence = evidenceRecord({
    id: "attempt-account-isolation",
    targetId: "card-account-isolation"
  });
  await db.persistMemoryAttempt({
    targetKind: "card",
    targetRecord: cardRecord("card-account-isolation"),
    evidence,
    learnerProfile: profileAfter
  });

  await db.switchDBToAccount("evidence-user-a", { claimCurrentWorkspace: true });
  assert.equal((await db.getLearnerProfile()).profile.learningSpeedFactor, 1.01);
  assert.equal((await db.getAllLearningEvidence()).length, 1);

  await db.switchDBToAccount("evidence-user-b");
  assert.equal(await db.getLearnerProfile(), null);
  assert.deepEqual(await db.getAllLearningEvidence(), []);

  await db.switchDBToAccount("evidence-user-a");
  assert.equal((await db.getLearnerProfile()).profile.learningSpeedFactor, 1.01);
  assert.equal((await db.getAllLearningEvidence())[0].id, evidence.id);
});

test("full deletion clears local learning history and queues cloud tombstones", async () => {
  await db.clearLearningEvidence();
  await db.clearLearnerProfiles();
  assert.deepEqual(await db.getAllLearningEvidence(), []);
  assert.equal(await db.getLearnerProfile(), null);

  const pending = await db.getSyncOutbox(100);
  assert.ok(pending.some((operation) =>
    operation.collection === "learningEvidence" && operation.type === "delete"
  ));
  assert.ok(pending.some((operation) =>
    operation.collection === "learnerProfiles" && operation.type === "delete"
  ));
});

test.after(async () => {
  db.closeDB();
  for (const name of [
    "neuronet-learning-evidence-storage-tests",
    "neuronet-account-evidence-user-a",
    "neuronet-account-evidence-user-b"
  ]) {
    await waitForDelete(name);
  }
});
