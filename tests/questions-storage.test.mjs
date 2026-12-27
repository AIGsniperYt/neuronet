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
  await db.clearExamData();
  dbEvents.length = 0;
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

test("DB upgrade creates exam stores (24->25) and exam question/paper ops queue sync outbox entries", async () => {
  const name = "neuronet-questions-upgrade-24-25";
  db.closeDB();
  await deleteDb(name);

  // Simulate a version-24 database (no exam stores).
  await new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 24);
    req.onupgradeneeded = () => {
      const database = req.result;
      const nodes = database.createObjectStore("nodes", { keyPath: "id" });
      nodes.createIndex("type", "type", { unique: false });
      database.createObjectStore("syncOutbox", { keyPath: "key" });
      database.createObjectStore("syncState", { keyPath: "key" });
      // minimal stores so db.open() on 25+ still works cleanly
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

  const outbox = await readOutbox(name);
  const paperOps = outbox.filter((row) => row.collection === "examPapers" && row.recordId === paper.id);
  const questionOps = outbox.filter((row) => row.collection === "examQuestions" && row.recordId === question.id);
  assert.equal(paperOps.length, 1);
  assert.equal(paperOps[0].type, "upsert");
  assert.equal(questionOps.length, 1);
  assert.equal(questionOps[0].type, "upsert");

  // Verify stores exist in the opened DB by reading back.
  const papers = await db.getAllExamPapers();
  const questions = await db.getAllExamQuestions();
  assert.equal(papers.length, 1);
  assert.equal(questions.length, 1);
  assert.equal(questions[0].paperId, paper.id);
  assert.deepEqual(questions[0].topicIds, ["t1"]);
  await deleteDb(name);
});

test("exam question/paper CRUD, events, persistence, and sync outbox behavior", async () => {
  const name = "neuronet-questions-sync-crud";
  await freshDb(name);

  const paper = await db.addExamPaper({ id: "qp1", examBoard: "OCR", qualification: "A level", year: 2023, series: "June", paper: "Paper 2" });
  assert.equal(paper.id, "qp1");
  assert.ok(dbEvents.some((e) => e.detail?.type === "upsert-examPaper" && e.detail.ids?.includes("qp1")));
  const updatedPaper = await db.addExamPaper({ ...paper, examBoard: "AQA", updatedAt: Date.now() + 1 });
  assert.equal(updatedPaper.id, "qp1");

  let outbox = await readOutbox(name);
  const paperOps = outbox.filter((row) => row.collection === "examPapers" && row.recordId === "qp1");
  assert.equal(paperOps.length, 1, "create+update should coalesce to one outbox row");
  assert.equal(paperOps[0].type, "upsert");
  assert.equal(paperOps[0].payload.examBoard, "AQA");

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

  outbox = await readOutbox(name);
  const questionUpserts = outbox.filter((row) => row.collection === "examQuestions" && row.type === "upsert");
  assert.deepEqual(questionUpserts.map((row) => row.recordId).sort(), ["q1", "q2"]);

  await db.deleteExamQuestion("q1");
  assert.ok(dbEvents.some((e) => e.detail?.type === "delete-examQuestion" && e.detail.ids?.includes("q1")));
  questions = await db.getAllExamQuestions();
  assert.deepEqual(questions.map((q) => q.id), ["q2"]);
  outbox = await readOutbox(name);
  assert.equal(outbox.find((row) => row.collection === "examQuestions" && row.recordId === "q1")?.type, "delete");

  // Persistence across reopen.
  db.closeDB();
  await db.initDB(name);
  const reopenedQuestions = await db.getAllExamQuestions();
  const reopenedPapers = await db.getAllExamPapers();
  assert.equal(reopenedPapers.length, 1);
  assert.equal(reopenedQuestions.length, 1);
  assert.equal(reopenedQuestions[0].id, "q2");
  assert.equal(reopenedQuestions[0].marks, 3);

  // Bulk + clear.
  await db.addExamQuestions([
    { id: "q3", text: "Q3", marks: 1, markScheme: "M" },
    { id: "q4", text: "Q4", marks: 1, markScheme: "M" }
  ]);
  assert.ok(dbEvents.some((e) => e.detail?.type === "bulk-upsert-examQuestion"));
  assert.equal((await db.getAllExamQuestions()).length, 3);
  outbox = await readOutbox(name);
  const questionTombstoneBeforeClear = outbox.find((row) => row.collection === "examQuestions" && row.recordId === "q2")?.type;
  assert.equal(questionTombstoneBeforeClear, "upsert");

  await db.clearExamQuestions();
  assert.ok(dbEvents.some((e) => e.detail?.type === "clear" && e.detail.store === "examQuestions"));
  assert.equal((await db.getAllExamQuestions()).length, 0);
  outbox = await readOutbox(name);
  const clearedQuestions = outbox
    .filter((row) => row.collection === "examQuestions" && row.type === "delete")
    .map((row) => row.recordId)
    .sort();
  assert.deepEqual(clearedQuestions, ["q1", "q2", "q3", "q4"]);

  await db.addExamPapers([{ id: "qp2", examBoard: "Edexcel" }]);
  assert.ok(dbEvents.some((e) => e.detail?.type === "bulk-upsert-examPaper"));
  assert.equal((await db.getAllExamPapers()).length, 2);
  await db.deleteExamPaper("qp2");
  assert.ok(dbEvents.some((e) => e.detail?.type === "delete-examPaper"));
  outbox = await readOutbox(name);
  assert.equal(outbox.find((row) => row.collection === "examPapers" && row.recordId === "qp2")?.type, "delete");

  await db.clearExamPapers();
  assert.ok(dbEvents.some((e) => e.detail?.type === "clear" && e.detail.store === "examPapers"));
  assert.equal((await db.getAllExamPapers()).length, 0);
  outbox = await readOutbox(name);
  const paperTombstones = outbox
    .filter((row) => row.collection === "examPapers" && row.type === "delete")
    .map((row) => row.recordId)
    .sort();
  assert.deepEqual(paperTombstones, ["qp1", "qp2"]);

  await deleteDb(name);
});

test("blocked exam question delete/clear queue no tombstones and preserve guards/events", async () => {
  const name = "neuronet-questions-blocked-sync";
  await freshDb(name);

  await db.addExamQuestion({ id: "q-blocked", text: "Blocked", marks: 2, markScheme: "M" });
  await db.addExamAttempt({ id: "a-blocked", questionId: "q-blocked", availableMarks: 2, awardedMarks: 1 });
  dbEvents.length = 0;

  const before = await readOutbox(name);
  await assert.rejects(() => db.deleteExamQuestion("q-blocked"), /Archive it instead/);
  await assert.rejects(() => db.clearExamQuestions(), /Clear exam data as a whole/);
  const after = await readOutbox(name);

  const questionDeleteTombstones = after.filter((row) => row.collection === "examQuestions" && row.type === "delete");
  assert.deepEqual(questionDeleteTombstones, []);
  assert.equal(after.length, before.length, "blocked operations must not add outbox rows");
  assert.ok(!dbEvents.some((event) => event.detail?.type === "delete-examQuestion"));
  assert.ok(!dbEvents.some((event) => event.detail?.type === "clear" && event.detail?.store === "examQuestions"));
  assert.equal((await db.getAllExamQuestions()).length, 1);

  // clearExamData is the intentional whole-reset path and should queue tombstones.
  await db.clearExamData();
  const afterClearData = await readOutbox(name);
  const clearedQuestion = afterClearData.find((row) => row.collection === "examQuestions" && row.recordId === "q-blocked");
  const clearedAttempt = afterClearData.find((row) => row.collection === "examAttempts" && row.recordId === "a-blocked");
  assert.equal(clearedQuestion?.type, "delete");
  assert.equal(clearedAttempt?.type, "delete");
  assert.ok(dbEvents.some((event) => event.detail?.type === "clear" && event.detail?.store === "examQuestions"));
  assert.ok(dbEvents.some((event) => event.detail?.type === "clear" && event.detail?.store === "examAttempts"));
  assert.ok(dbEvents.some((event) => event.detail?.type === "clear" && event.detail?.store === "examPapers"));
  await deleteDb(name);
});

test("exam question/paper sync change events are relevant", async () => {
  for (const type of ["upsert-examQuestion", "bulk-upsert-examQuestion", "delete-examQuestion", "upsert-examPaper", "bulk-upsert-examPaper", "delete-examPaper"]) {
    assert.equal(db.isCloudSyncRelevantChange({ type }), true, type);
  }
  assert.equal(db.isCloudSyncRelevantChange({ type: "clear", store: "examQuestions" }), true);
  assert.equal(db.isCloudSyncRelevantChange({ type: "clear", store: "examPapers" }), true);
});
