import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const dbEvents = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "error-log-storage-tests",
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }
};
globalThis.CustomEvent = class { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } };
globalThis.document = { dispatchEvent(event) { dbEvents.push(event); } };

const db = await import("../src/db.js");

async function freshDb(name) {
  db.closeDB();
  await db.initDB(name);
  await db.clearErrorLogEntries();
  dbEvents.length = 0;
  return name;
}

async function deleteDb(name) {
  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(`Blocked: ${name}`));
  });
}

function syncOutboxCountRaw(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains("syncOutbox")) { database.close(); resolve(0); return; }
      const tx = database.transaction("syncOutbox", "readonly");
      const getAll = tx.objectStore("syncOutbox").getAll();
      getAll.onsuccess = () => { const rows = getAll.result || []; database.close(); resolve(rows.length); };
      getAll.onerror = () => { const err = getAll.error; database.close(); reject(err); };
    };
  });
}

test("DB_VERSION is 28 and errorLogEntries store/indexes exist", async () => {
  const name = "neuronet-errorlog-upgrade";
  db.closeDB();
  await new Promise((resolve, reject) => { const req = indexedDB.deleteDatabase(name); req.onsuccess = resolve; req.onerror = () => reject(req.error); });

  await db.initDB(name);
  assert.equal(db.DB_VERSION, 28);

  const req = indexedDB.open(name);
  const database = await new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
  assert.ok(database.objectStoreNames.contains("errorLogEntries"));
  const tx = database.transaction("errorLogEntries", "readonly");
  const store = tx.objectStore("errorLogEntries");
  for (const idx of ["occurredAt", "createdAt", "category", "subjectId"]) {
    assert.ok(store.indexNames.contains(idx), `missing index ${idx}`);
  }
  database.close();
  await deleteDb(name);
});

test("upgrading a v27 database missing errorLogEntries creates the store and preserves data", async () => {
  const name = "neuronet-errorlog-legacy-v27";
  db.closeDB();
  await deleteDb(name);

  const legacy = await new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 27);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("nodes", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    await new Promise((resolve, reject) => {
      const tx = legacy.transaction("nodes", "readwrite");
      tx.objectStore("nodes").put({ id: "node_keep", type: "card", front: "Kept" });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    legacy.close();
  }

  const upgraded = await db.initDB(name);
  assert.equal(upgraded.version, 28);
  assert.ok(upgraded.objectStoreNames.contains("errorLogEntries"));
  const nodes = await db.getAllNodes();
  assert.deepEqual(nodes.map((node) => node.id), ["node_keep"]);
  const saved = await db.addErrorLogEntry({ category: "K", occurredAt: 2000, createdAt: 2000, updatedAt: 2000 });
  assert.equal(saved.category, "K");
  await deleteDb(name);
});

async function readOutbox(name) {
  const req = indexedDB.open(name);
  const database = await new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
  if (!database.objectStoreNames.contains("syncOutbox")) { database.close(); return []; }
  const tx = database.transaction("syncOutbox", "readonly");
  const rows = await new Promise((resolve, reject) => {
    const getAll = tx.objectStore("syncOutbox").getAll();
    getAll.onsuccess = () => resolve(getAll.result || []);
    getAll.onerror = () => reject(getAll.error);
  });
  database.close();
  return rows;
}

test("error log CRUD queues sync outbox entries and emits local events", async () => {
  const name = "neuronet-errorlog-crud";
  await freshDb(name);

  // category-only save works
  const saved = await db.addErrorLogEntry({ category: "K", occurredAt: 1000, createdAt: 1000, updatedAt: 1000 });
  assert.equal(saved.category, "K");
  assert.equal(saved.type, "errorLogEntry");
  assert.equal(saved.source, null);
  assert.ok(saved.id.startsWith("err-") || typeof saved.id === "string");
  assert.ok(dbEvents.some((e) => e.detail?.type === "upsert-errorLogEntry" && e.detail.ids?.includes(saved.id)));

  let outbox = await readOutbox(name);
  let savedOps = outbox.filter((row) => row.collection === "errorLogEntries" && row.recordId === saved.id);
  assert.equal(savedOps.length, 1);
  assert.equal(savedOps[0].type, "upsert");

  // update in place coalesces
  const updated = await db.addErrorLogEntry({ ...saved, explanation: "I mixed up terms", notes: "Use precise definition", updatedAt: 1010 });
  assert.equal(updated.id, saved.id);
  assert.equal(updated.createdAt, saved.createdAt);
  assert.equal(updated.explanation, "I mixed up terms");

  outbox = await readOutbox(name);
  savedOps = outbox.filter((row) => row.collection === "errorLogEntries" && row.recordId === saved.id);
  assert.equal(savedOps.length, 1, "update should coalesce to one outbox row");
  assert.equal(savedOps[0].type, "upsert");
  assert.equal(savedOps[0].payload.explanation, "I mixed up terms");

  const all = await db.getAllErrorLogEntries();
  assert.equal(all.length, 1);
  assert.equal(all[0].notes, "Use precise definition");

  // bulk add
  const bulk = await db.addErrorLogEntries([
    { id: "e2", category: "M", occurredAt: 2000, createdAt: 2000 },
    { id: "e3", category: "Q", occurredAt: 3000, createdAt: 3000, subjectId: "s1", topicIds: ["t1"] }
  ]);
  assert.equal(bulk.length, 2);
  assert.ok(dbEvents.some((e) => e.detail?.type === "bulk-upsert-errorLogEntry"));

  outbox = await readOutbox(name);
  const bulkUpserts = outbox.filter((row) => row.collection === "errorLogEntries" && row.type === "upsert");
  assert.deepEqual(bulkUpserts.map((row) => row.recordId).sort(), ["e2", "e3", saved.id].sort());

  const sorted = await db.getAllErrorLogEntries();
  assert.deepEqual(sorted.map((e) => e.id), ["e3", "e2", saved.id]); // newest occurredAt first

  // delete
  await db.deleteErrorLogEntry("e2");
  assert.ok(dbEvents.some((e) => e.detail?.type === "delete-errorLogEntry" && e.detail.ids?.includes("e2")));
  assert.equal((await db.getAllErrorLogEntries()).length, 2);
  outbox = await readOutbox(name);
  const e2Op = outbox.find((row) => row.collection === "errorLogEntries" && row.recordId === "e2");
  assert.equal(e2Op?.type, "delete");

  // clear
  await db.clearErrorLogEntries();
  assert.ok(dbEvents.some((e) => e.detail?.type === "clear" && e.detail.store === "errorLogEntries"));
  assert.equal((await db.getAllErrorLogEntries()).length, 0);

  outbox = await readOutbox(name);
  const tombstones = outbox.filter((row) => row.collection === "errorLogEntries" && row.type === "delete").map((row) => row.recordId).sort();
  assert.deepEqual(tombstones, ["e2", "e3", saved.id].sort());
  await deleteDb(name);
});

test("error log rejects invalid category, preserves source, and invalid saves queue nothing", async () => {
  const name = "neuronet-errorlog-validation";
  await freshDb(name);

  await assert.rejects(() => db.addErrorLogEntry({ explanation: "no category" }), /category/i);
  await assert.rejects(() => db.addErrorLogEntry({ category: "Z" }), /category/i);

  let outbox = await readOutbox(name);
  assert.equal(outbox.length, 0, "validation failures must not queue sync outbox entries");

  const withSource = await db.addErrorLogEntry({
    category: "C",
    source: { type: "futureSource", id: "x1", label: "Future source" },
    explanation: "concept mixup"
  });
  assert.deepEqual(withSource.source, { type: "futureSource", id: "x1", label: "Future source" });

  outbox = await readOutbox(name);
  const sourceOps = outbox.filter((row) => row.collection === "errorLogEntries" && row.recordId === withSource.id);
  assert.equal(sourceOps.length, 1);
  assert.equal(sourceOps[0].type, "upsert");

  for (const type of ["upsert-errorLogEntry", "bulk-upsert-errorLogEntry", "delete-errorLogEntry"]) {
    assert.equal(db.isCloudSyncRelevantChange({ type }), true, type);
  }
  assert.equal(db.isCloudSyncRelevantChange({ type: "clear", store: "errorLogEntries" }), true);
  await deleteDb(name);
});
