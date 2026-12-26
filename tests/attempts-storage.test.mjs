import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const dbEvents = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "attempts-storage-tests",
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }
};
globalThis.CustomEvent = class { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } };
globalThis.document = { dispatchEvent(event) { dbEvents.push(event); } };

const db = await import("../src/db.js");

async function freshDb(name) {
  db.closeDB();
  await db.initDB(name);
  await db.clearExamAttempts();
  await db.clearExamQuestions();
  await db.clearExamPapers();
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

test("DB upgrade creates examAttempts (25->26) and exam ops produce zero syncOutbox rows", async () => {
  const name = "neuronet-attempts-upgrade-25-26";
  db.closeDB();
  await new Promise((resolve, reject) => { const req = indexedDB.deleteDatabase(name); req.onsuccess = resolve; req.onerror = () => reject(req.error); });

  await new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 25);
    req.onupgradeneeded = () => {
      const database = req.result;
      database.createObjectStore("syncOutbox", { keyPath: "opId" });
      database.createObjectStore("syncState", { keyPath: "key" });
      for (const store of ["nodes","quotes","cues","cards","decks","heaps","subjects","tasks","commitments","journals","topics","activityEvents","examPapers","examQuestions"]) {
        if (!database.objectStoreNames.contains(store)) database.createObjectStore(store, { keyPath: "id" });
      }
    };
    req.onsuccess = () => { req.result.close(); resolve(); };
    req.onerror = () => reject(req.error);
  });

  await db.initDB(name);
  const paper = await db.addExamPaper({ id: "qp1", examBoard: "AQA" });
  const question = await db.addExamQuestion({ id: "q1", text: "Q", marks: 2, markScheme: "M", paperId: paper.id });
  const attempt = await db.addExamAttempt({ id: "a1", questionId: question.id, availableMarks: 2, awardedMarks: 1, answer: "hi", attemptedAt: Date.now(), createdAt: Date.now() });
  assert.equal(attempt.awardedMarks, 1);

  const attempts = await db.getAllExamAttempts();
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].id, "a1");

  await assert.rejects(
    () => db.addExamAttempt({ id: "bad", questionId: question.id, availableMarks: 2, awardedMarks: 3 }),
    /between 0 and 2/
  );
  await assert.rejects(() => db.deleteExamQuestion(question.id), /attempts/i);
  assert.equal((await db.getAllExamQuestions()).length, 1);

  const outboxCount = await syncOutboxCountRaw(name);
  assert.equal(outboxCount, 0, "exam attempt/question/paper ops must not queue sync outbox entries");
  await deleteDb(name);
});

test("exam attempt CRUD, correction updates in place, events, reopen persistence", async () => {
  const name = "neuronet-attempts-crud";
  await freshDb(name);

  await db.addExamQuestion({ id: "q1", text: "Q", marks: 4, markScheme: "M", parts: [{ id: "p1", label: "a", text: "A", marks: 1, markScheme: "m" }, { id: "p2", label: "b", text: "B", marks: 3, markScheme: "m" }] });
  const created = await db.addExamAttempt({
    id: "a1", questionId: "q1", availableMarks: 4, awardedMarks: null,
    partResults: [{ partId: "p1", label: "a", availableMarks: 1, awardedMarks: null }, { partId: "p2", label: "b", availableMarks: 3, awardedMarks: null }],
    answer: "first", attemptedAt: 1000, startedAt: 1000, answeredAt: 1100, markedAt: null, createdAt: 1000, updatedAt: 1000
  });
  assert.equal(created.awardedMarks, null);
  assert.ok(dbEvents.some((e) => e.detail?.type === "upsert-examAttempt" && e.detail.ids?.includes("a1")));

  // Correction: same attempt id updated in place.
  const corrected = await db.addExamAttempt({
    ...created,
    partResults: [{ partId: "p1", label: "a", availableMarks: 1, awardedMarks: 0 }, { partId: "p2", label: "b", availableMarks: 3, awardedMarks: 2 }],
    awardedMarks: 2,
    markedAt: 2000,
    updatedAt: 2000
  });
  assert.equal(corrected.id, "a1");
  assert.equal(corrected.createdAt, 1000);
  assert.equal(corrected.attemptedAt, 1000);
  assert.equal(corrected.awardedMarks, 2);

  let all = await db.getAllExamAttempts();
  assert.equal(all.length, 1, "correction must not create a new attempt");
  assert.equal(all[0].awardedMarks, 2);

  // Later question edits must not rewrite stored attempt snapshots.
  await db.addExamQuestion({ id: "q1", text: "Q changed", marks: 9, markScheme: "M" });
  await db.addExamAttempt({
    ...corrected,
    partResults: [{ partId: "p1", label: "a", availableMarks: 1, awardedMarks: 1 }, { partId: "p2", label: "b", availableMarks: 3, awardedMarks: 3 }],
    updatedAt: 2500
  });
  const snapshotted = (await db.getAllExamAttempts())[0];
  assert.deepEqual(snapshotted.partResults.map((p) => [p.partId, p.availableMarks, p.awardedMarks]), [["p1", 1, 1], ["p2", 3, 3]]);
  assert.equal(snapshotted.availableMarks, 4);
  assert.equal(snapshotted.awardedMarks, 4);

  await db.addExamAttempts([{ id: "a2", questionId: "q1", availableMarks: 4, awardedMarks: 4, attemptedAt: 3000, createdAt: 3000 }]);
  assert.ok(dbEvents.some((e) => e.detail?.type === "bulk-upsert-examAttempt"));
  all = await db.getAllExamAttempts();
  assert.equal(all.length, 2);

  await db.deleteExamAttempt("a2");
  assert.ok(dbEvents.some((e) => e.detail?.type === "delete-examAttempt"));
  assert.equal((await db.getAllExamAttempts()).length, 1);

  db.closeDB();
  await db.initDB(name);
  const reopened = await db.getAllExamAttempts();
  assert.equal(reopened.length, 1);
  assert.equal(reopened[0].id, "a1");
  assert.equal(reopened[0].awardedMarks, 4);

  await db.clearExamAttempts();
  assert.ok(dbEvents.some((e) => e.detail?.type === "clear" && e.detail.store === "examAttempts"));
  assert.equal((await db.getAllExamAttempts()).length, 0);
  assert.equal(await syncOutboxCountRaw(name), 0);
  await deleteDb(name);
});
test("clearExamQuestions is blocked while attempts exist; clearExamData clears together intentionally", async () => {
  const name = "neuronet-attempts-clear-protection";
  await freshDb(name);

  await db.addExamQuestion({ id: "q1", text: "Q", marks: 2, markScheme: "M" });
  await db.addExamAttempt({ id: "a1", questionId: "q1", availableMarks: 2, awardedMarks: null, answer: "draft", attemptedAt: 1000, createdAt: 1000, updatedAt: 1000 });

  await assert.rejects(() => db.clearExamQuestions(), /Cannot clear questions while attempts exist/);
  assert.equal((await db.getAllExamQuestions()).length, 1);
  assert.equal((await db.getAllExamAttempts()).length, 1);

  await db.clearExamData();
  assert.equal((await db.getAllExamQuestions()).length, 0);
  assert.equal((await db.getAllExamPapers()).length, 0);
  assert.equal((await db.getAllExamAttempts()).length, 0);

  await deleteDb(name);
});
