import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const dbEvents = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "questions-storage-tests",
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

async function freshDb(name) {
  db.closeDB();
  await db.initDB(name);
  await db.clearExamQuestions();
  await db.clearExamPapers();
  return name;
}

async function deleteDb(name) {
  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(`Test database deletion was blocked: ${name}`));
  });
}

function syncOutboxCountRaw(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains("syncOutbox")) {
        database.close();
        resolve(0);
        return;
      }
      const tx = database.transaction("syncOutbox", "readonly");
      const getAll = tx.objectStore("syncOutbox").getAll();
      getAll.onsuccess = () => {
        const rows = getAll.result || [];
        database.close();
        resolve(rows.length);
      };
      getAll.onerror = () => { const err = getAll.error; database.close(); reject(err); };
    };
  });
}

test("DB upgrade creates exam stores (24->25) and exam ops do not touch syncOutbox", async () => {
  const name = "neuronet-questions-upgrade-24-25";
  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
  });

  // Simulate a version-24 database (no exam stores).
  await new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 24);
    req.onupgradeneeded = () => {
      const database = req.result;
      const nodes = database.createObjectStore("nodes", { keyPath: "id" });
      nodes.createIndex("type", "type", { unique: false });
      database.createObjectStore("syncOutbox", { keyPath: "opId" });
      database.createObjectStore("syncState", { keyPath: "key" });
      // minimal stores so db.open() on 25 still works cleanly
      database.createObjectStore("topics", { keyPath: "id" });
      database.createObjectStore("tasks", { keyPath: "id" });
      database.createObjectStore("commitments", { keyPath: "id" });
      database.createObjectStore("subjects", { keyPath: "id" });
      database.createObjectStore("quotes", { keyPath: "id" });
      database.createObjectStore("cues", { keyPath: "id" });
      database.createObjectStore("cards", { keyPath: "id" });
      database.createObjectStore("decks", { keyPath: "id" });
      database.createObjectStore("heaps", { keyPath: "id" });
      database.createObjectStore("journals", { keyPath: "id" });
      database.createObjectStore("activityEvents", { keyPath: "id" });
    };
    req.onsuccess = () => { req.result.close(); resolve(); };
    req.onerror = () => reject(req.error);
  });

  await db.initDB(name);
  const paper = await db.addExamPaper({ examBoard: "AQA", qualification: "GCSE", year: 2024, series: "June", paper: "Paper 1" });
  const question = await db.addExamQuestion({
    text: "Define osmosis.",
    marks: 2,
    markScheme: "Movement of water...",
    paperId: paper.id,
    topicIds: ["t1"]
  });
  assert.equal(question.priorExposure, "unseen");

  const outboxCount = await syncOutboxCountRaw(name);
  assert.equal(outboxCount, 0, "exam operations must not queue sync outbox entries");

  // Verify stores exist in the opened DB by reading back.
  const papers = await db.getAllExamPapers();
  const questions = await db.getAllExamQuestions();
  assert.equal(papers.length, 1);
  assert.equal(questions.length, 1);

  await deleteDb(name);
});

test("exam question/paper CRUD, clear, events, and persistence across reopen", async () => {
  const name = "neuronet-questions-crud";
  await freshDb(name);
  dbEvents.length = 0;

  const paper = await db.addExamPaper({ id: "qp1", examBoard: "OCR", qualification: "A level", year: 2023, series: "June", paper: "Paper 2" });
  assert.equal(paper.id, "qp1");
  assert.ok(dbEvents.some((e) => e.detail?.type === "upsert-examPaper" && e.detail.ids?.includes("qp1")));

  const q1 = await db.addExamQuestion({
    id: "q1",
    text: "Question 1",
    marks: 4,
    markScheme: "Scheme 1",
    paperId: "qp1",
    topicIds: ["t1", "t1", "t2"]
  });
  assert.deepEqual(q1.topicIds, ["t1", "t2"]);
  assert.equal(q1.priorExposure, "unseen");
  assert.ok(dbEvents.some((e) => e.detail?.type === "upsert-examQuestion" && e.detail.ids?.includes("q1")));

  const q2 = await db.addExamQuestion({
    id: "q2",
    text: "",
    marks: 0,
    markScheme: "Overall",
    parts: [
      { id: "p1", label: "a", text: "Part A", marks: 1, markScheme: "" },
      { id: "p2", label: "b", text: "Part B", marks: 2, markScheme: "B scheme" }
    ],
    paperId: "qp1",
    priorExposure: "seen"
  });
  assert.equal(q2.marks, 3);
  assert.equal(q2.parts.length, 2);
  assert.equal(q2.priorExposure, "seen");

  let questions = await db.getAllExamQuestions();
  let papers = await db.getAllExamPapers();
  assert.equal(questions.length, 2);
  assert.equal(papers.length, 1);

  await db.deleteExamQuestion("q1");
  assert.ok(dbEvents.some((e) => e.detail?.type === "delete-examQuestion" && e.detail.ids?.includes("q1")));
  questions = await db.getAllExamQuestions();
  assert.deepEqual(questions.map((q) => q.id), ["q2"]);

  // Persistence across reopen
  db.closeDB();
  await db.initDB(name);
  const reopenedQuestions = await db.getAllExamQuestions();
  const reopenedPapers = await db.getAllExamPapers();
  assert.equal(reopenedPapers.length, 1);
  assert.equal(reopenedQuestions.length, 1);
  assert.equal(reopenedQuestions[0].id, "q2");
  assert.equal(reopenedQuestions[0].marks, 3);

  // Bulk + clear
  await db.addExamQuestions([
    { id: "q3", text: "Q3", marks: 1, markScheme: "M" },
    { id: "q4", text: "Q4", marks: 1, markScheme: "M" }
  ]);
  assert.ok(dbEvents.some((e) => e.detail?.type === "bulk-upsert-examQuestion"));
  assert.equal((await db.getAllExamQuestions()).length, 3);

  await db.clearExamQuestions();
  assert.ok(dbEvents.some((e) => e.detail?.type === "clear" && e.detail.store === "examQuestions"));
  assert.equal((await db.getAllExamQuestions()).length, 0);

  await db.addExamPapers([{ id: "qp2", examBoard: "Edexcel" }]);
  assert.ok(dbEvents.some((e) => e.detail?.type === "bulk-upsert-examPaper"));
  assert.equal((await db.getAllExamPapers()).length, 2); // qp1 + qp2
  await db.deleteExamPaper("qp2");
  assert.ok(dbEvents.some((e) => e.detail?.type === "delete-examPaper"));
  await db.clearExamPapers();
  assert.ok(dbEvents.some((e) => e.detail?.type === "clear" && e.detail.store === "examPapers"));
  assert.equal((await db.getAllExamPapers()).length, 0);

  const outboxCount = await syncOutboxCountRaw(name);
  assert.equal(outboxCount, 0, "exam operations must not queue sync outbox entries");

  await deleteDb(name);
});
