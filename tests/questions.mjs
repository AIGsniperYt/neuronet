// tests/questions.mjs — pure exam question bank helpers (Slice 1). No IndexedDB.
import {
  normalizeExamPaper,
  normalizeExamQuestion,
  normalizeQuestionPart,
  normalizeQuestionParts,
  normalizePriorExposure,
  validateExamQuestion,
  totalMarksForParts,
  paperLabel,
  detachPaperFromQuestions,
  questionMatchesSearch,
  filterExamQuestions,
  groupQuestionsByPaper,
  questionDisplayTitle,
  resolveQuestionTopicTitles,
  resolveQuestionSubjectLabels
} from "../src/tools/questionsModel.js";

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), `\n      got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

export async function run() {
  const now = Date.parse("2026-11-11T09:00:00Z");

  // ---- Exposure defaults
  eq("prior exposure defaults to unseen", normalizePriorExposure(undefined), "unseen");
  eq("prior exposure normalizes unknown to unseen", normalizePriorExposure("maybe"), "unseen");
  eq("prior exposure keeps seen", normalizePriorExposure("seen"), "seen");

  // ---- Paper normalization / label
  const paper = normalizeExamPaper({
    id: "qp1",
    examBoard: " AQA ",
    qualification: "GCSE",
    year: "2024",
    series: " June ",
    paper: "Paper 1",
    paperCode: "8461/1H",
    source: " PMT ",
    createdAt: now,
    updatedAt: now
  }, { now });
  eq("paper normalized", {
    id: paper.id,
    type: paper.type,
    examBoard: paper.examBoard,
    qualification: paper.qualification,
    year: paper.year,
    series: paper.series,
    paper: paper.paper,
    paperCode: paper.paperCode,
    source: paper.source
  }, {
    id: "qp1",
    type: "examPaper",
    examBoard: "AQA",
    qualification: "GCSE",
    year: 2024,
    series: "June",
    paper: "Paper 1",
    paperCode: "8461/1H",
    source: "PMT"
  });
  eq("paper label combines fields", paperLabel(paper), "AQA GCSE 2024 June Paper 1 (8461/1H)");
  eq("paper label fallback", paperLabel({}), "Untitled paper");
  eq("paper label partial", paperLabel({ examBoard: "Edexcel", year: 2023 }), "Edexcel 2023");

  // ---- Part normalization
  const part = normalizeQuestionPart({
    id: "p1",
    label: "a",
    text: " State one thing. ",
    marks: "2",
    markScheme: " Any one of... ",
    topicIds: ["t1", "t1", "", "t2"]
  }, { createId: () => "p-new" });
  eq("part normalized", part, {
    id: "p1",
    label: "a",
    text: "State one thing.",
    marks: 2,
    markScheme: "Any one of...",
    topicIds: ["t1", "t2"]
  });
  eq("part missing marks dropped", normalizeQuestionPart({ text: "x" }), null);
  eq("part missing text dropped", normalizeQuestionPart({ marks: 2 }), null);
  eq("part invalid marks dropped", normalizeQuestionPart({ text: "x", marks: 0 }), null);

  const manyParts = normalizeQuestionParts(Array.from({ length: 25 }, (_, i) => ({ id: `p${i}`, text: `P${i}`, marks: 1, markScheme: "m" })));
  eq("parts capped at 20", manyParts.length, 20);

  // ---- Question normalization / marks derivation
  const question = normalizeExamQuestion({
    id: "q1",
    text: "Explain osmosis.",
    marks: 99, // should be ignored when parts exist
    markScheme: "",
    parts: [
      { id: "p1", label: "a", text: "Define osmosis.", marks: 2, markScheme: "Water movement..." },
      { id: "p2", label: "b", text: "Give an example.", marks: 3, markScheme: "" }
    ],
    topicIds: ["t1", "t1", "t2"],
    priorExposure: "seen",
    paperId: "qp1",
    source: "Examiner report",
    createdAt: now,
    updatedAt: now
  }, { now });
  eq("question has derived total marks", question.marks, 5);
  eq("question topic ids deduped", question.topicIds, ["t1", "t2"]);
  eq("question keeps priorExposure seen", question.priorExposure, "seen");
  eq("question keeps paperId/source", { paperId: question.paperId, source: question.source }, { paperId: "qp1", source: "Examiner report" });
  eq("question part topic ids independent", question.parts[0].topicIds, []);

  const noParts = normalizeExamQuestion({ text: "Q", marks: "4", markScheme: "M", priorExposure: "wat" }, { now });
  eq("no-part question keeps marks", noParts.marks, 4);
  eq("no-part question defaults exposure", noParts.priorExposure, "unseen");

  // ---- Validation
  check("valid question passes", validateExamQuestion({ text: "Q", marks: 2, markScheme: "M" }).ok === true);
  check("missing text and parts fails", validateExamQuestion({ text: "", marks: 2, markScheme: "M" }).ok === false);
  check("missing marks fails", validateExamQuestion({ text: "Q", marks: "", markScheme: "M" }).ok === false);
  check("missing mark scheme fails", validateExamQuestion({ text: "Q", marks: 2, markScheme: "" }).ok === false);
  check("part mark scheme satisfies scheme requirement", validateExamQuestion({
    text: "Stem",
    marks: 2,
    markScheme: "",
    parts: [{ id: "p1", label: "a", text: "Part", marks: 2, markScheme: "Scheme" }]
  }).ok === true);
  check("part with missing mark scheme but question scheme is ok", validateExamQuestion({
    text: "Stem",
    markScheme: "Overall",
    parts: [{ id: "p1", label: "a", text: "Part", marks: 2, markScheme: "" }]
  }).ok === true);
  check("parts-only question (empty stem) is allowed when part has text", validateExamQuestion({
    text: "",
    markScheme: "MS",
    parts: [{ id: "p1", label: "a", text: "Part text", marks: 1, markScheme: "" }]
  }).ok === true);

  // ---- Detach paper
  const detached = detachPaperFromQuestions([
    { id: "q1", paperId: "qp1", text: "A" },
    { id: "q2", paperId: "qp2", text: "B" },
    { id: "q3", paperId: "qp1", text: "C" }
  ], "qp1");
  eq("detach returns affected questions only", detached.map((q) => q.id), ["q1", "q3"]);
  check("detached questions have empty paperId", detached.every((q) => q.paperId === ""));
  eq("detach missing paper returns empty", detachPaperFromQuestions([{ id: "q1", paperId: "qp2" }], "qp1"), []);

  // ---- Search/filter/archive
  const topics = [{ id: "t1", title: "Osmosis" }, { id: "t2", title: "Cells" }];
  const papers = [paper, { id: "qp2", examBoard: "Edexcel", qualification: "A level", year: 2023, series: "", paper: "Paper 2", paperCode: "" }];
  const questions = [
    normalizeExamQuestion({ id: "q1", text: "Explain osmosis", marks: 4, markScheme: "water potential", topicIds: ["t1"], paperId: "qp1", priorExposure: "unseen", createdAt: now }, { now }),
    normalizeExamQuestion({ id: "q2", text: "Describe cells", marks: 2, markScheme: "nucleus", topicIds: ["t2"], paperId: "qp2", priorExposure: "seen", archivedAt: now, createdAt: now - 1 }, { now }),
    normalizeExamQuestion({ id: "q3", text: "No paper", marks: 1, markScheme: "x", topicIds: [], paperId: "", priorExposure: "unseen", createdAt: now - 2 }, { now })
  ];
  const papersById = new Map(papers.map((p) => [p.id, p]));
  const topicsById = new Map(topics.map((t) => [t.id, t]));

  check("search matches question text", questionMatchesSearch(questions[0], "osmosis", { papersById, topicsById }));
  check("search matches mark scheme", questionMatchesSearch(questions[0], "potential", { papersById, topicsById }));
  check("search matches paper label/board", questionMatchesSearch(questions[0], "AQA", { papersById, topicsById }));
  check("search matches topic title", questionMatchesSearch(questions[0], "Osmosis", { papersById, topicsById }));
  check("search misses unrelated", !questionMatchesSearch(questions[0], "mitochondria", { papersById, topicsById }));

  eq("filter hides archived by default", filterExamQuestions(questions, { papersById, topicsById }).map((q) => q.id), ["q1", "q3"]);
  eq("filter can show archived", filterExamQuestions(questions, { showArchived: true, papersById, topicsById }).map((q) => q.id), ["q1", "q2", "q3"]);
  eq("filter by topic", filterExamQuestions(questions, { showArchived: true, topicId: "t2", papersById, topicsById }).map((q) => q.id), ["q2"]);
  eq("filter by paper", filterExamQuestions(questions, { showArchived: true, paperId: "qp1", papersById, topicsById }).map((q) => q.id), ["q1"]);
  eq("filter by no paper", filterExamQuestions(questions, { showArchived: true, paperId: "__none__", papersById, topicsById }).map((q) => q.id), ["q3"]);
  eq("filter by exposure unseen", filterExamQuestions(questions, { showArchived: true, exposure: "unseen", papersById, topicsById }).map((q) => q.id), ["q1", "q3"]);
  eq("filter by exposure seen", filterExamQuestions(questions, { showArchived: true, exposure: "seen", papersById, topicsById }).map((q) => q.id), ["q2"]);

  // ---- Grouping
  const groups = groupQuestionsByPaper(questions.filter(q => !q.archivedAt), papers);
  eq("groups by paper then no-paper", groups.map((g) => g.label), ["AQA GCSE 2024 June Paper 1 (8461/1H)", "No paper"]);
  eq("group counts", groups.map((g) => g.questions.length), [1, 1]);

  const dangling = groupQuestionsByPaper([normalizeExamQuestion({ id: "qx", text: "Dangling", marks: 1, markScheme: "m", paperId: "missing" }, { now })], papers);
  eq("dangling paper id falls into No paper", dangling.map((g) => g.label), ["No paper"]);

  // ---- Display / topic title resolution
  eq("question display title from text", questionDisplayTitle({ text: "Hello world" }), "Hello world");
  eq("question display title from part", questionDisplayTitle({ text: "", parts: [{ label: "a", text: "Part text" }] }), "a Part text");
  eq("resolve topic titles skips missing", resolveQuestionTopicTitles({ topicIds: ["t1", "missing", "t2"] }, topics), ["Osmosis", "Cells"]);

  // ---- Derived subject labels (never stored on the question)
  const subjectTopics = [
    { id: "t1", title: "Osmosis", subject: "biology", subjectId: "sub-bio" },
    { id: "t2", title: "Cells", subject: "biology", subjectId: "sub-bio" },
    { id: "t3", title: "Unassigned", subject: "" },
    { id: "t4", title: "Algebra", subject: "maths", subjectId: "sub-math" }
  ];
  const subjects = [
    { id: "sub-bio", key: "biology", name: "Biology", level: "A level" },
    { id: "sub-math", key: "maths", name: "Maths", level: "GCSE" }
  ];
  eq("subject labels derive from question + part topics", resolveQuestionSubjectLabels({
    topicIds: ["t1", "missing"],
    parts: [{ topicIds: ["t2", "t4"] }]
  }, subjectTopics, subjects), ["Biology · A level", "Maths · GCSE"]);
  eq("subject labels skip unassigned topics", resolveQuestionSubjectLabels({
    topicIds: ["t3"]
  }, subjectTopics, subjects), []);
  eq("subject labels tolerate no topics", resolveQuestionSubjectLabels({ topicIds: ["gone"] }, [], []), []);

  return { passed, failed };
}
