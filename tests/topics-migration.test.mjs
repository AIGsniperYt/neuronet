import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "topics-migration-tests",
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
  dispatchEvent() {}
};

const db = await import("../src/db.js");

async function deleteDatabase(name) {
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Database deletion was blocked: " + name));
  });
}

function openLegacyVersion22WithoutTopics(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 22);
    request.onupgradeneeded = (event) => {
      const legacyDb = event.target.result;
      // Simulate a real v22 workspace that predates the topics store.
      // Keep existing user data stores present.
      const nodes = legacyDb.createObjectStore("nodes", { keyPath: "id" });
      nodes.createIndex("type", "type", { unique: false });
      nodes.createIndex("subject", "subject", { unique: false });
      nodes.createIndex("subjectType", ["subject", "type"], { unique: false });
      nodes.createIndex("subjectTypeNextReview", ["subject", "type", "meta.nextReview"], { unique: false });

      const subjects = legacyDb.createObjectStore("subjects", { keyPath: "id" });
      subjects.createIndex("key", "key", { unique: true });
      subjects.createIndex("keyNorm", "keyNorm", { unique: true });
      subjects.createIndex("name", "name", { unique: false });
      subjects.createIndex("level", "level", { unique: false });
      subjects.createIndex("order", "order", { unique: false });

      const cards = legacyDb.createObjectStore("cards", { keyPath: "id" });
      cards.createIndex("deck", "deck", { unique: false });
      cards.createIndex("deckId", "deckId", { unique: false });
      cards.createIndex("nextReview", "meta.nextReview", { unique: false });
      cards.createIndex("deckNextReview", ["deck", "meta.nextReview"], { unique: false });
      cards.createIndex("quoteId", "links.quoteId", { unique: false });
      cards.createIndex("order", "order", { unique: false });
      cards.createIndex("createdAt", "createdAt", { unique: false });

      legacyDb.createObjectStore("decks", { keyPath: "id" });
      legacyDb.createObjectStore("syncOutbox", { keyPath: "key" });
      legacyDb.createObjectStore("syncState", { keyPath: "key" });

      // Deliberately NO "topics" store.
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function putRecord(database, storeName, value) {
  return new Promise((resolve, reject) => {
    const tx = database.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
  });
}

function getAllRecords(database, storeName) {
  return new Promise((resolve, reject) => {
    const tx = database.transaction(storeName, "readonly");
    const request = tx.objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

test("opening a legacy v22 DB missing topics upgrades safely and preserves data", async () => {
  const name = "neuronet-topics-migration-v22-missing-store";
  db.closeDB();
  await deleteDatabase(name);

  const legacy = await openLegacyVersion22WithoutTopics(name);
  assert.equal(legacy.version, 22);
  assert.equal(legacy.objectStoreNames.contains("topics"), false);

  // Existing user data that must survive the upgrade.
  await putRecord(legacy, "subjects", {
    id: "subj_bio",
    key: "Biology (A level)",
    keyNorm: "biology::a level",
    name: "Biology",
    level: "A level",
    order: 0,
    createdAt: 100,
    updatedAt: 100
  });
  await putRecord(legacy, "nodes", {
    id: "node_1",
    type: "card",
    subject: "Biology (A level)",
    meta: { nextReview: 0 },
    createdAt: 100,
    updatedAt: 100
  });
  await putRecord(legacy, "cards", {
    id: "card_1",
    deck: "Biology (A level)",
    deckId: "deck_1",
    front: "Front",
    back: "Back",
    meta: { nextReview: 0 },
    createdAt: 100,
    updatedAt: 100
  });
  legacy.close();

  const upgraded = await db.initDB(name);
  assert.equal(upgraded.version, 23);
  assert.equal(db.DB_VERSION, 23);
  assert.equal(upgraded.objectStoreNames.contains("topics"), true);

  // Existing data preserved.
  const subjects = await getAllRecords(upgraded, "subjects");
  const nodes = await getAllRecords(upgraded, "nodes");
  const cards = await getAllRecords(upgraded, "cards");
  assert.deepEqual(subjects.map((s) => s.id), ["subj_bio"]);
  assert.equal(subjects[0].name, "Biology");
  assert.deepEqual(nodes.map((n) => n.id), ["node_1"]);
  assert.deepEqual(cards.map((c) => c.id), ["card_1"]);
  assert.equal(cards[0].front, "Front");

  // Topics store is functional after upgrade.
  const added = await db.addTopic({
    title: "Cell biology",
    subject: "Biology (A level)",
    subjectId: "subj_bio"
  });
  assert.equal(added.title, "Cell biology");
  assert.equal(added.subjectId, "subj_bio");

  const topics = await db.getAllTopics();
  assert.equal(topics.length, 1);
  assert.equal(topics[0].id, added.id);
  assert.equal(topics[0].title, "Cell biology");

  // Indexes exist (sanity: query path uses object store; at least confirm index names).
  const tx = upgraded.transaction("topics", "readonly");
  const topicStore = tx.objectStore("topics");
  assert.equal(topicStore.indexNames.contains("subjectId"), true);
  assert.equal(topicStore.indexNames.contains("subject"), true);
  assert.equal(topicStore.indexNames.contains("createdAt"), true);
  await new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  db.closeDB();
});
