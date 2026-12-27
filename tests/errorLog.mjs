import {
  ERROR_LOG_CATEGORIES,
  normalizeErrorLogEntry,
  validateErrorLogEntry,
  sortErrorLogEntries,
  isManualErrorLogEntry,
  errorLogNeedsManualNoteWarning,
  errorLogSourceLabel,
  resolveErrorLogSubjectLabel,
  resolveErrorLogTopicLabels,
  errorLogEntryMatchesFilters,
  occurredAtDateKey
} from "../src/tools/errorLogModel.js";

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), `\n      got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

export async function run() {
  eq("taxonomy fixed order/codes", ERROR_LOG_CATEGORIES.map((c) => c.code), ["K","C","M","A","P","Q","T"]);
  eq("taxonomy labels", ERROR_LOG_CATEGORIES.map((c) => c.label), [
    "Knowledge gap",
    "Misunderstood concept",
    "Calculation, units or conversions",
    "Could not apply knowledge",
    "Practical/data interpretation",
    "Misread question",
    "Imprecise terminology"
  ]);

  // category-only save works
  const min = validateErrorLogEntry({ category: "K" }, { now: 1000 });
  check("category-only validates", min.ok === true);
  check("category-only has defaults", min.value.category === "K" && min.value.explanation === "" && min.value.notes === "" && min.value.source === null && min.value.subjectId === "" && min.value.topicIds.length === 0);
  check("category-only timestamps defaulted", min.value.createdAt === 1000 && min.value.updatedAt === 1000 && min.value.occurredAt === 1000);

  // validation
  const bad = validateErrorLogEntry({ category: "" });
  check("missing category rejected", bad.ok === false && /category/i.test(bad.error));
  const bad2 = validateErrorLogEntry({ category: "Z" });
  check("unknown category rejected", bad2.ok === false);

  // normalization preserves fields
  const full = normalizeErrorLogEntry({
    id: "err-1",
    category: "q",
    explanation: "  misread axis  ",
    notes: " check units ",
    subjectId: "sub1",
    subjectName: " Physics ",
    topicIds: ["t1", "t1", "t2"],
    topicLabels: ["Forces", " Forces "],
    occurredAt: "2026-12-25",
    createdAt: 100,
    updatedAt: 200,
    source: null
  }, { now: 999 });
  eq("normalizes category uppercase", full.category, "Q");
  eq("normalizes text", [full.explanation, full.notes], ["misread axis", "check units"]);
  eq("normalizes subject snapshot", [full.subjectId, full.subjectName], ["sub1", "Physics"]);
  eq("normalizes topic ids deduped", full.topicIds, ["t1", "t2"]);
  eq("keeps topic label snapshots aligned by index", full.topicLabels, ["Forces", "Forces"]);
  check("occurredAt date key from date string", occurredAtDateKey(full.occurredAt) === "2026-12-25");
  check("source null preserved", full.source === null);

  // source/manual preservation
  check("manual when no source", isManualErrorLogEntry({ source: null }) === true);
  const sourced = { source: { type: "examQuestion", id: "q1", label: "Q1" } };
  check("not manual when source exists", isManualErrorLogEntry(sourced) === false);
  eq("source label manual", errorLogSourceLabel({ source: null }), "Manual entry");
  eq("source label uses label", errorLogSourceLabel(sourced), "Q1");
  eq("source label unavailable fallback", errorLogSourceLabel({ source: { foo: "bar" } }), "Source unavailable");
  const preserved = normalizeErrorLogEntry({ category: "K", source: { type: "futureThing", id: "x", label: "Future", extra: 1 } });
  check("future source object preserved", preserved.source && preserved.source.type === "futureThing" && preserved.source.extra === 1 && preserved.source.label === "Future");

  // manual warning
  check("warning when manual and no text", errorLogNeedsManualNoteWarning({ source: null, explanation: "", notes: "" }) === true);
  check("no warning when explanation exists", errorLogNeedsManualNoteWarning({ source: null, explanation: "x", notes: "" }) === false);
  check("no warning when notes exist", errorLogNeedsManualNoteWarning({ source: null, explanation: "", notes: "x" }) === false);
  check("no warning when source attached", errorLogNeedsManualNoteWarning({ source: { type: "x" }, explanation: "", notes: "" }) === false);

  // sort newest-first
  const sorted = sortErrorLogEntries([
    { id: "a", occurredAt: 100, createdAt: 100 },
    { id: "b", occurredAt: 200, createdAt: 100 },
    { id: "c", occurredAt: 200, createdAt: 150 },
  ]);
  eq("sort by occurredAt desc then createdAt desc", sorted.map((e) => e.id), ["c","b","a"]);

  // context resolution
  const subjects = [{ id: "s1", name: "Biology" }];
  const topics = [{ id: "t1", title: "Cells" }];
  const entry = { subjectId: "s1", subjectName: "Old bio", topicIds: ["t1", "missing"], topicLabels: ["Old topic"] };
  eq("subject label resolves live", resolveErrorLogSubjectLabel(entry, subjects), "Biology");
  eq("topic labels resolve live, dangling without snapshot ignored", resolveErrorLogTopicLabels(entry, topics), ["Cells"]);
  eq("deleted topic falls back to its snapshot alongside live topics", resolveErrorLogTopicLabels({ topicIds: ["t1", "gone"], topicLabels: ["Cells", "Deleted topic"] }, topics), ["Cells", "Deleted topic"]);
  eq("subject fallback to snapshot", resolveErrorLogSubjectLabel({ subjectId: "gone", subjectName: "Snapshot" }, subjects), "Snapshot");
  eq("topic fallback to snapshots when no live", resolveErrorLogTopicLabels({ topicIds: ["missing"], topicLabels: ["Snap A"] }, topics), ["Snap A"]);

  // filters
  const entries = [
    { id: "e1", category: "K", subjectId: "s1", topicIds: ["t1"], source: null },
    { id: "e2", category: "M", subjectId: "", topicIds: [], source: { type: "examQuestion", id: "q1" } },
    { id: "e3", category: "", subjectId: "", topicIds: [], source: null }
  ];
  check("filter by subject", errorLogEntryMatchesFilters(entries[0], { subjectId: "s1" }, { subjects, topics }) === true);
  check("filter by subject none", errorLogEntryMatchesFilters(entries[1], { subjectId: "__none__" }, { subjects, topics }) === true);
  check("filter by topic", errorLogEntryMatchesFilters(entries[0], { topicId: "t1" }, { subjects, topics }) === true);
  check("filter by category", errorLogEntryMatchesFilters(entries[1], { category: "M" }, { subjects, topics }) === true);
  check("filter manual", errorLogEntryMatchesFilters(entries[0], { source: "manual" }, { subjects, topics }) === true);
  check("filter sourced", errorLogEntryMatchesFilters(entries[1], { source: "sourced" }, { subjects, topics }) === true);
  check("filter uncategorised", errorLogEntryMatchesFilters(entries[2], { uncategorisedOnly: true }, { subjects, topics }) === true);
  check("filter unassigned", errorLogEntryMatchesFilters(entries[1], { unassignedOnly: true }, { subjects, topics }) === true);
  check("unassigned excludes assigned", errorLogEntryMatchesFilters(entries[0], { unassignedOnly: true }, { subjects, topics }) === false);

  // Slice B: exam attempt source helpers
  const srcEntry = {
    category: "K",
    source: { type: "examAttempt", attemptId: "a1", questionId: "q1", partId: "p2", label: "Exam Questions" }
  };
  const examSrc = (await import("../src/tools/errorLogModel.js")).getErrorLogExamAttemptSource(srcEntry);
  check("exam source parsed", examSrc && examSrc.attemptId === "a1" && examSrc.questionId === "q1" && examSrc.partId === "p2");
  const noPart = (await import("../src/tools/errorLogModel.js")).getErrorLogExamAttemptSource({ source: { type: "examAttempt", attemptId: "a1", questionId: "q1" } });
  check("exam source partId null when missing", noPart && noPart.partId === null);
  check("non-exam source returns null", (await import("../src/tools/errorLogModel.js")).getErrorLogExamAttemptSource({ source: { type: "other" } }) === null);

  const { isErrorLogSourceAvailable } = await import("../src/tools/errorLogModel.js");
  const questionsById = new Map([["q1", { id: "q1" }]]);
  const attemptsById = new Map([["a1", { id: "a1", questionId: "q1", partResults: [{ partId: "p2" }] }]]);
  check("source available when question+attempt+part exist", isErrorLogSourceAvailable(srcEntry, { questionsById, attemptsById }) === true);
  check("source unavailable when attempt missing", isErrorLogSourceAvailable(srcEntry, { questionsById, attemptsById: new Map() }) === false);
  check("source unavailable when question missing", isErrorLogSourceAvailable(srcEntry, { questionsById: new Map([["q2",{id:"q2"}]]), attemptsById }) === false);
  check("source unavailable when part missing", isErrorLogSourceAvailable(srcEntry, { questionsById, attemptsById: new Map([["a1", { id: "a1", questionId: "q1", partResults: [{ partId: "p9" }] }]]) }) === false);
  check("manual entry source considered available", isErrorLogSourceAvailable({ source: null }, { questionsById, attemptsById }) === true);
  check("unknown source type unavailable", isErrorLogSourceAvailable({ source: { type: "memory", id: "x" } }, { questionsById, attemptsById }) === false);

  // source preserved through normalize
  const normalized = normalizeErrorLogEntry({ category: "C", source: { type: "examAttempt", attemptId: "a1", questionId: "q1", partId: null, label: "Exam Questions" } });
  check("exam source preserved by normalize", normalized.source && normalized.source.type === "examAttempt" && normalized.source.attemptId === "a1" && normalized.source.questionId === "q1");

  // Slice C: memory card source helpers
  const { getErrorLogMemoryCardSource } = await import("../src/tools/errorLogModel.js");
  const memEntry = { category: "K", source: { type: "memoryCard", cardId: "card-1", deckId: "deck-1", label: "Memory card" } };
  const memSrc = getErrorLogMemoryCardSource(memEntry);
  check("memory source parsed", memSrc && memSrc.cardId === "card-1" && memSrc.deckId === "deck-1" && memSrc.label === "Memory card");
  const memNoDeck = getErrorLogMemoryCardSource({ source: { type: "memoryCard", cardId: "card-2" } });
  check("memory source deckId null when missing", memNoDeck && memNoDeck.cardId === "card-2" && memNoDeck.deckId === null);
  check("memory source malformed missing cardId returns null", getErrorLogMemoryCardSource({ source: { type: "memoryCard", deckId: "deck-1" } }) === null);
  check("memory source wrong type returns null", getErrorLogMemoryCardSource({ source: { type: "examAttempt", cardId: "card-1" } }) === null);

  const cardsById = new Map([["card-1", { id: "card-1" }]]);
  check("memory source available when card exists", isErrorLogSourceAvailable(memEntry, { questionsById, attemptsById, cardsById }) === true);
  check("memory source unavailable when card missing", isErrorLogSourceAvailable(memEntry, { questionsById, attemptsById, cardsById: new Map() }) === false);
  check("memory source unavailable when cardsById not a map", isErrorLogSourceAvailable(memEntry, { questionsById, attemptsById }) === false);
  check("unknown/future source still unavailable", isErrorLogSourceAvailable({ source: { type: "mystery", id: "x" } }, { questionsById, attemptsById, cardsById }) === false);
  check("manual entry still available with cards context", isErrorLogSourceAvailable({ source: null }, { questionsById, attemptsById, cardsById }) === true);

  const normalizedMem = normalizeErrorLogEntry({ category: "A", source: { type: "memoryCard", cardId: "card-1", deckId: "deck-1", label: "Memory card" } });
  check("memory source preserved by normalize", normalizedMem.source && normalizedMem.source.type === "memoryCard" && normalizedMem.source.cardId === "card-1");

  const memReviewedEntry = {
    category: "K",
    source: {
      type: "memoryCard",
      cardId: "card-1",
      deckId: "deck-1",
      label: "Memory card",
      reviewedAt: 1700000000123,
      reviewGrade: "didnt_know"
    }
  };
  const memReviewed = getErrorLogMemoryCardSource(memReviewedEntry);
  check("memory source preserves review timestamp and native grade", memReviewed && memReviewed.reviewedAt === 1700000000123 && memReviewed.reviewGrade === "didnt_know");
  const memGradeCase = getErrorLogMemoryCardSource({ source: { type: "memoryCard", cardId: "card-1", reviewGrade: " Kinda " } });
  check("memory source normalizes native grade", memGradeCase && memGradeCase.reviewGrade === "kinda");
  const memInvalidReview = getErrorLogMemoryCardSource({ source: { type: "memoryCard", cardId: "card-1", reviewedAt: "not-a-time", reviewGrade: "perfect" } });
  check("memory source ignores invalid review context", memInvalidReview && memInvalidReview.reviewedAt === null && memInvalidReview.reviewGrade === null);
  const normalizedMemReviewed = normalizeErrorLogEntry(memReviewedEntry);
  check("memory source review context preserved by normalize", normalizedMemReviewed.source && normalizedMemReviewed.source.reviewedAt === 1700000000123 && normalizedMemReviewed.source.reviewGrade === "didnt_know");

  return { passed, failed };
}
