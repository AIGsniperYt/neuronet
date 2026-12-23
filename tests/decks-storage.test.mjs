import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const dbEvents = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "decks-storage-tests",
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

async function clearWorkspace() {
  await db.clearTopics();
  await db.clearCards();
  await db.clearDecks();
  await db.clearQuotes();
  await db.clearCues();
  await db.clearNodes();
  await db.clearSubjects();
}

test("deck topicId round-trips, preserves across edits, and handles missing topic links safely", async () => {
  await db.initDB();
  await clearWorkspace();

  const created = await db.addDeck({
    name: "Biology deck",
    subject: "Biology",
    subjectId: "subj_bio",
    topicId: "topic_cells"
  });
  assert.equal(created.topicId, "topic_cells");
  assert.equal(created.name, "Biology deck");
  assert.equal(created.subjectId, "subj_bio");

  const loaded = await db.getDeck(created.id);
  assert.equal(loaded.topicId, "topic_cells");

  // Edit preserves topicId when still provided and updates when changed.
  const updated = await db.addDeck({
    ...loaded,
    name: "Biology deck 2",
    topicId: "topic_dna",
    updatedAt: Date.now() + 10
  });
  assert.equal(updated.id, created.id);
  assert.equal(updated.topicId, "topic_dna");
  assert.equal(updated.name, "Biology deck 2");
  assert.equal((await db.getDeck(created.id)).topicId, "topic_dna");

  // Clearing topicId is explicit and safe.
  const cleared = await db.addDeck({ ...updated, topicId: "", updatedAt: Date.now() + 20 });
  assert.equal(cleared.topicId, "");
  assert.equal((await db.getDeck(created.id)).topicId, "");

  // Existing decks without topicId remain safe (missing field normalizes to "").
  const legacy = await db.addDeck({ name: "Legacy deck", subject: "Math" });
  assert.equal(legacy.topicId, "");
  assert.equal((await db.getDeck(legacy.id)).topicId, "");

  // Missing/stale topicId does not break deck storage.
  const stale = await db.addDeck({
    name: "Stale topic link",
    subject: "Biology",
    subjectId: "subj_bio",
    topicId: "missing-topic-id"
  });
  assert.equal(stale.topicId, "missing-topic-id");
  const staleLoaded = await db.getDeck(stale.id);
  assert.equal(staleLoaded.topicId, "missing-topic-id");
  assert.equal(staleLoaded.name, "Stale topic link");

  // Deck sync/outbox behaviour unchanged (decks remain cloud-sync relevant).
  const outbox = await db.getSyncOutbox(200);
  assert.equal(outbox.some((operation) => operation.collection === "decks"), true);
  assert.equal(db.isCloudSyncRelevantChange({ type: "upsert-deck", ids: [created.id] }), true);
});
