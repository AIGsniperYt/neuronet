import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { createExamQuestionAttemptEvidence } from "../src/tools/examQuestionEvidence.js";

const dbEvents = [];
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "exam-question-storage-tests",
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
assert.equal(db.DB_VERSION, 33);

test.before(async () => {
  await db.initDB();
  await db.clearTopicData();
  await db.clearSubjects();
  await db.addSubjects([
    { id: "biology", key: "Biology", name: "Biology", level: "", order: 0 },
    { id: "physics", key: "Physics", name: "Physics", level: "", order: 1 }
  ]);
  await db.saveTopic({ id: "membranes", subjectId: "biology", title: "Membranes" });
  await db.saveTopic({ id: "transport-new", subjectId: "biology", title: "Transport" });
  await db.saveTopic({ id: "physics-waves", subjectId: "physics", title: "Waves" });
});

function question(overrides = {}) {
  return {
    id: "question-bio-1",
    prompt: "Explain how active transport works.",
    markScheme: "Uses ATP; moves against the concentration gradient.",
    totalMarks: 3,
    parts: [
      { id: "a", label: "(a)", prompt: "Define active transport.", marks: 1, markScheme: "Movement against a gradient.", topicIds: ["membranes"] },
      { id: "b", label: "(b)", prompt: "Explain the role of ATP.", marks: 2, markScheme: "ATP supplies energy." }
    ],
    context: {
      subjectId: "biology",
      qualification: "A-level",
      examBoard: "AQA",
      specificationRefs: ["3.1.4"],
      topicIds: ["membranes"],
      skillIds: ["explanation"],
      paperId: "aqa-bio-paper-1",
      paperYear: "2025",
      paperNumber: "1",
      questionNumber: "4"
    },
    provenance: {
      questionSource: "uploaded-paper",
      questionSourceLabel: "Biology Paper 1",
      markSchemeSource: "official-mark-scheme",
      markSchemeSourceLabel: "Official mark scheme"
    },
    tags: ["transport", "exam"],
    ...overrides
  };
}

function attempt({
  id = "attempt-bio-1",
  questionId = "question-bio-1",
  questionVersion = 1,
  awardedMarks = 2,
  occurredAt = 2000,
  responseText = "",
  reviewNotes = "",
  plannedDurationMs = null,
  mode = "topic-practice",
  exposure = "unknown"
} = {}) {
  return createExamQuestionAttemptEvidence({
    attemptId: id,
    occurredAt,
    sessionId: "session-bio-1",
    questionId,
    questionVersion,
    mode,
    exposure,
    answeringTimeMs: 245000,
    markingDwellMs: 31000,
    plannedDurationMs,
    confidence: 0.65,
    awardedMarks,
    availableMarks: 3,
    parts: [
      { partId: "a", awardedMarks: 1, availableMarks: 1, skillIds: ["recall"], topicIds: ["membranes"] },
      { partId: "b", awardedMarks: awardedMarks - 1, availableMarks: 2, lostMarkReasons: ["incomplete-explanation"] }
    ],
    markingStatus: "self-marked",
    markingSource: "learner",
    responseText,
    reviewNotes,
    context: {
      subjectId: "biology",
      qualification: "A-level",
      examBoard: "AQA",
      topicIds: ["membranes"],
      skillIds: ["explanation"],
      paperId: "aqa-bio-paper-1",
      questionNumber: "4"
    },
    provenance: {
      questionSource: "uploaded-paper",
      markSchemeSource: "official-mark-scheme"
    }
  });
}

async function deleteDatabase(name) {
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve(true);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Database deletion was blocked: " + name));
  });
}

test("question bank stores canonical content, metadata and a subject index", async () => {
  await db.clearExamQuestionData();
  const saved = await db.saveExamQuestion(question());
  assert.equal(saved.id, "question-bio-1");
  assert.equal(saved.contentVersion, 1);
  assert.equal(saved.prompt, question().prompt);
  assert.equal(saved.markScheme, question().markScheme);
  assert.equal(saved.parts.length, 2);
  assert.deepEqual(saved.parts[0].topicIds, ["membranes"]);
  assert.deepEqual(saved.context.topicIds, ["membranes"]);
  assert.equal(saved.context.paperId, "aqa-bio-paper-1");
  assert.deepEqual(saved.contentHistory, []);

  assert.deepEqual(await db.getExamQuestion(saved.id), saved);
  assert.deepEqual(await db.getExamQuestionsForSubject("biology"), [saved]);
  assert.deepEqual(await db.getExamQuestionsForSubject("biology", { includeArchived: true }), [saved]);

  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) =>
    row.collection === "examQuestions" && row.recordId === saved.id && row.type === "upsert"
  ));
  assert.ok(dbEvents.some((event) => event.detail?.type === "upsert-exam-question"));
});

test("question Topic links must exist in the same subject, including on edits", async () => {
  await db.clearExamQuestionData();
  await assert.rejects(db.saveExamQuestion(question({
    id: "missing-topic-question",
    context: { ...question().context, topicIds: ["not-a-topic"] }
  })), /missing Topic/);
  await assert.rejects(db.saveExamQuestion(question({
    id: "cross-subject-topic-question",
    parts: [{ id: "a", label: "(a)", prompt: "Define waves.", marks: 1, topicIds: ["physics-waves"] }],
    context: { ...question().context, topicIds: [] }
  })), /belong to its question's subject/);

  const existing = await db.saveExamQuestion(question({
    id: "editable-topic-question"
  }));
  const edited = await db.saveExamQuestion({
    ...existing,
    context: { ...existing.context, topicIds: [] },
    parts: [{ ...existing.parts[0], topicIds: [] }]
  });
  assert.deepEqual(edited.context.topicIds, []);
  assert.deepEqual(edited.parts[0].topicIds, []);

  await assert.rejects(db.saveExamQuestion({
    ...edited,
    context: { ...edited.context, topicIds: ["not-a-topic"] }
  }), /missing Topic/);
});

test("metadata edits retain the content version while assessment edits create history", async () => {
  await db.clearExamQuestionData();
  const original = await db.saveExamQuestion(question());
  const metadataOnly = await db.saveExamQuestion({
    ...original,
    tags: ["revision"],
    context: { ...original.context, topicIds: ["transport-new"] }
  });
  assert.equal(metadataOnly.contentVersion, 1);
  assert.deepEqual(metadataOnly.contentHistory, []);

  const revised = await db.saveExamQuestion({
    ...metadataOnly,
    prompt: "Explain how active transport uses ATP.",
    markScheme: "ATP hydrolysis provides energy for transport against a gradient."
  });
  assert.equal(revised.contentVersion, 2);
  assert.equal(revised.createdAt, original.createdAt);
  assert.equal(revised.contentHistory.length, 1);
  assert.equal(revised.contentHistory[0].version, 1);
  assert.equal(revised.contentHistory[0].prompt, original.prompt);
  assert.equal(revised.contentHistory[0].markScheme, original.markScheme);
  assert.equal(revised.contentHistory[0].provenance.markSchemeSource, "official-mark-scheme");

  const stableMetadata = await db.saveExamQuestion({
    ...revised,
    context: { ...revised.context, skillIds: ["application"] }
  });
  assert.equal(stableMetadata.contentVersion, 2);
  assert.equal(stableMetadata.contentHistory.length, 1);
});

test("attempts are atomic, immutable, version-pinned and stored separately from Memory evidence", async () => {
  await db.clearExamQuestionData();
  const saved = await db.saveExamQuestion(question());
  const evidence = attempt({
    plannedDurationMs: 180000,
    responseText: "ATP hydrolysis releases energy for transport against a gradient.",
    reviewNotes: "Explain how the transport protein uses that energy."
  });
  const first = await db.persistExamQuestionAttempt(evidence);
  assert.equal(first.duplicate, false);
  assert.equal(first.evidence.questionVersion, 1);
  assert.equal(first.evidence.outcome.scoreRatio, 2 / 3);
  assert.equal(first.evidence.timing.answeringTimeMs, 245000);
  assert.equal(first.evidence.timing.markingDwellMs, 31000);
  assert.equal(first.evidence.timing.plannedDurationMs, 180000);
  assert.equal(first.evidence.parts.length, 2);
  assert.deepEqual(first.evidence.parts[0].topicIds, ["membranes"]);
  assert.match(first.evidence.responseText, /ATP hydrolysis/);
  assert.match(first.evidence.reviewNotes, /transport protein/);

  const replay = await db.persistExamQuestionAttempt(evidence);
  assert.equal(replay.duplicate, true);
  assert.equal((await db.getExamQuestionAttemptsForQuestion(saved.id)).length, 1);
  assert.deepEqual(await db.getAllLearningEvidence(), []);

  await assert.rejects(
    db.persistExamQuestionAttempt(attempt({ awardedMarks: 1 })),
    /different evidence/
  );
  assert.equal((await db.getExamQuestionAttemptsForQuestion(saved.id))[0].outcome.awardedMarks, 2);

  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) =>
    row.collection === "examQuestionAttempts" && row.recordId === evidence.id && row.type === "upsert"
  ));
  assert.ok(outbox.some((row) =>
    row.collection === "examQuestions" && row.recordId === saved.id
  ));
});

test("cold first-attempt mode is accepted only before any prior attempt", async () => {
  await db.clearExamQuestionData();
  const saved = await db.saveExamQuestion(question());
  const cold = attempt({
    id: "cold-first",
    questionId: saved.id,
    mode: "cold-first-attempt",
    exposure: "unseen"
  });
  const first = await db.persistExamQuestionAttempt(cold);
  assert.equal(first.duplicate, false);

  await assert.rejects(
    db.persistExamQuestionAttempt(attempt({
      id: "cold-second",
      questionId: saved.id,
      mode: "cold-first-attempt",
      exposure: "unseen"
    })),
    /cannot be recorded after this question already has a NeuroNet attempt/
  );

  const regular = await db.persistExamQuestionAttempt(attempt({
    id: "later-practice",
    questionId: saved.id,
    mode: "topic-practice",
    exposure: "previously-seen",
    occurredAt: 3000
  }));
  assert.equal(regular.duplicate, false);
  assert.equal((await db.getExamQuestionAttemptsForQuestion(saved.id)).length, 2);
});

test("historical attempts remain readable after edits; stale question views cannot append", async () => {
  await db.clearExamQuestionData();
  const original = await db.saveExamQuestion(question());
  const firstAttempt = attempt({ id: "attempt-version-1", questionVersion: original.contentVersion });
  await db.persistExamQuestionAttempt(firstAttempt);

  const revised = await db.saveExamQuestion({
    ...original,
    prompt: "Describe the role of ATP in active transport."
  });
  assert.equal(revised.contentVersion, 2);
  assert.equal(revised.contentHistory[0].prompt, original.prompt);
  assert.equal(revised.contentHistory[0].markScheme, original.markScheme);

  const replayAfterEdit = await db.persistExamQuestionAttempt(firstAttempt);
  assert.equal(replayAfterEdit.duplicate, true, "a retry remains idempotent after the question is edited");

  await assert.rejects(
    db.persistExamQuestionAttempt(attempt({
      id: "attempt-from-stale-view",
      questionVersion: 1
    })),
    /question changed after it was opened/
  );

  await db.persistExamQuestionAttempt(attempt({
    id: "attempt-version-2",
    questionVersion: 2,
    awardedMarks: 3,
    occurredAt: 3000
  }));
  const attempts = await db.getExamQuestionAttemptsForQuestion(original.id);
  assert.deepEqual(attempts.map((row) => row.questionVersion), [1, 2]);
  assert.equal(attempts[0].outcome.awardedMarks, 2);
});

test("backup replacement validates references and never rewrites an existing attempt", async () => {
  await db.clearExamQuestionData();
  await db.clearExamQuestionData();
  const record = question({
    contentVersion: 2,
    contentHistory: [{
      version: 1,
      prompt: "Original question wording.",
      markScheme: "Original mark scheme.",
      totalMarks: 3,
      parts: []
    }]
  });
  const historicalAttempt = attempt({
    id: "attempt-import-history",
    questionVersion: 1,
    responseText: "Original submitted response.",
    reviewNotes: "Original review note."
  });

  await assert.rejects(
    db.replaceExamQuestionData({ questions: [], attempts: [historicalAttempt] }),
    /missing from the imported question bank/
  );
  await assert.rejects(
    db.replaceExamQuestionData({
      questions: [{ ...record, contentHistory: [] }],
      attempts: [historicalAttempt]
    }),
    /content version missing/
  );
  await assert.rejects(
    db.replaceExamQuestionData({
      questions: [question({ context: { ...record.context, topicIds: ["missing-topic"] } })]
    }),
    /missing Topic/
  );
  await assert.rejects(
    db.replaceExamQuestionData({
      questions: [question({ context: { ...record.context, subjectId: "physics" } })]
    }),
    /must belong to its question's subject/
  );

  const result = await db.replaceExamQuestionData({
    questions: [record],
    attempts: [historicalAttempt]
  });
  assert.equal(result.questionCount, 1);
  assert.equal(result.attemptCount, 1);
  const restoredAttempt = (await db.getExamQuestionAttemptsForQuestion(record.id))[0];
  assert.equal(restoredAttempt.questionVersion, 1);
  assert.equal(restoredAttempt.responseText, "Original submitted response.");
  assert.equal(restoredAttempt.reviewNotes, "Original review note.");

  await assert.rejects(
    db.replaceExamQuestionData({
      questions: [record],
      attempts: [attempt({ id: historicalAttempt.id, awardedMarks: 1, questionVersion: 1 })]
    }),
    /conflicts with immutable exam-question (?:attempt|event)/
  );
  assert.equal((await db.getExamQuestionAttemptsForQuestion(record.id))[0].outcome.awardedMarks, 2);
});

test("archiving preserves question records and their attempt history", async () => {
  await db.clearExamQuestionData();
  await db.clearExamQuestionData();
  const saved = await db.saveExamQuestion(question());
  await db.persistExamQuestionAttempt(attempt({ id: "attempt-before-archive" }));
  const archived = await db.archiveExamQuestion(saved.id);
  assert.equal(archived.status, "archived");
  assert.deepEqual(await db.getExamQuestionsForSubject("biology"), []);
  assert.equal((await db.getExamQuestionsForSubject("biology", { includeArchived: true })).length, 1);
  assert.equal((await db.getExamQuestionAttemptsForQuestion(saved.id)).length, 1);
});

test("question bank and attempt history follow account workspace isolation", async () => {
  await db.clearExamQuestionData();
  await db.clearExamQuestionData();
  const saved = await db.saveExamQuestion(question({ id: "account-question" }));
  await db.persistExamQuestionAttempt(attempt({
    id: "account-attempt",
    questionId: saved.id
  }));

  await db.switchDBToAccount("question-user-a", { claimCurrentWorkspace: true });
  assert.equal((await db.getExamQuestion("account-question")).id, "account-question");
  assert.equal((await db.getAllExamQuestionAttempts()).length, 1);

  await db.switchDBToAccount("question-user-b");
  assert.equal(await db.getExamQuestion("account-question"), null);
  assert.deepEqual(await db.getAllExamQuestionAttempts(), []);

  await db.switchDBToAccount("question-user-a");
  assert.equal((await db.getExamQuestion("account-question")).id, "account-question");
  assert.equal((await db.getAllExamQuestionAttempts())[0].id, "account-attempt");
});

test("saving an exam attempt creates separate linked Error Log entries exactly once", async () => {
  await db.clearExamQuestionData();
  await db.clearErrorLogEntries();
  const saved = await db.saveExamQuestion(question());
  const evidence = createExamQuestionAttemptEvidence({
    attemptId: "error-log-linked-attempt",
    occurredAt: 9000,
    sessionId: "error-log-linked-session",
    questionId: saved.id,
    questionVersion: saved.contentVersion,
    mode: "topic-practice",
    exposure: "previously-seen",
    answeringTimeMs: 120000,
    markingDwellMs: 15000,
    confidence: 0.7,
    awardedMarks: 0,
    availableMarks: 3,
    parts: [
      {
        partId: "a", awardedMarks: 0, availableMarks: 1,
        topicIds: ["membranes"], lostMarkReasonCodes: ["K", "M"],
        lostMarkReasonNote: "I could not recall the mechanism or calculate the units."
      },
      {
        partId: "b", awardedMarks: 0, availableMarks: 2,
        lostMarkReasonCodes: ["Q"], lostMarkReasonNote: "I missed what the question asked."
      }
    ],
    markingStatus: "self-marked",
    markingSource: "learner",
    context: { subjectId: "biology", topicIds: ["membranes"] },
    provenance: { questionSource: "uploaded-paper", markSchemeSource: "official-mark-scheme" }
  });

  const first = await db.persistExamQuestionAttempt(evidence);
  assert.equal(first.duplicate, false);
  const entries = await db.getAllErrorLogEntries();
  assert.equal(entries.length, 3);
  const knowledge = entries.find((entry) => entry.categoryCode === "K");
  const calculation = entries.find((entry) => entry.categoryCode === "M");
  const misread = entries.find((entry) => entry.categoryCode === "Q");
  assert.ok(knowledge && calculation && misread);
  assert.notEqual(knowledge.id, calculation.id);
  assert.equal(knowledge.sourceAttemptId, evidence.id);
  assert.equal(knowledge.sessionId, evidence.sessionId);
  assert.equal(knowledge.targetId, saved.id);
  assert.equal(knowledge.partLabel, "(a)");
  assert.deepEqual(knowledge.topicIds, ["membranes"]);
  assert.match(calculation.description, /calculate the units/);
  assert.equal(misread.partLabel, "(b)");
  assert.match(misread.description, /what the question asked/);
  const errorOutbox = (await db.getSyncOutbox(200)).filter((row) =>
    row.collection === "errorLogEntries" && row.recordId && row.type === "upsert"
  );
  assert.equal(errorOutbox.filter((row) => row.recordId.startsWith("exam-") && row.recordId.includes("error-log-linked-attempt")).length, 3);

  const replay = await db.persistExamQuestionAttempt(evidence);
  assert.equal(replay.duplicate, true);
  assert.equal((await db.getAllErrorLogEntries()).length, 3);
  await db.clearErrorLogEntries();
});

test("clearing question data queues cloud tombstones for both collections", async () => {
  await db.clearExamQuestionData();
  const outbox = await db.getSyncOutbox(100);
  assert.ok(outbox.some((row) =>
    row.collection === "examQuestions" && row.type === "delete"
  ));
  assert.ok(outbox.some((row) =>
    row.collection === "examQuestionAttempts" && row.type === "delete"
  ));
});

test.after(async () => {
  db.closeDB();
  for (const name of [
    "neuronet-exam-question-storage-tests",
    "neuronet-account-question-user-a",
    "neuronet-account-question-user-b"
  ]) {
    await deleteDatabase(name);
  }
});
