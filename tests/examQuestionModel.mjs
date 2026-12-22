import assert from "node:assert/strict";
import {
  createExamQuestionRecord,
  getExamQuestionContentVersion,
  examQuestionContentSignature,
  examQuestionRecordsEqual
} from "../src/tools/examQuestionModel.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

export async function run() {
  const input = {
    id: "bio-q4",
    prompt: "Explain **how** active transport works.",
    markScheme: "Uses ATP; moves against the concentration gradient.",
    totalMarks: 3,
    markSchemeCriteria: [
      { id: "criterion-1", text: "Names ATP", marks: 1, partId: "b", category: "knowledge", objectiveIds: ["energy-transfer", "energy-transfer"] },
      { id: "criterion-2", text: "Explains an alternative route", marks: 2, groupId: "alternatives", groupType: "alternative", ruleText: "Accept either explanation." }
    ],
    parts: [
      { id: "a", label: "(a)", prompt: "Define active transport.", marks: 1, markScheme: "Movement against gradient." },
      { id: "b", label: "(b)", prompt: "Explain the role of ATP.", marks: 2, skillIds: ["explanation"], objectiveIds: ["energy-transfer", "atp-role"] }
    ],
    context: {
      subjectId: "biology",
      qualification: "A-level",
      examBoard: "AQA",
      specificationRefs: ["3.1", "3.1", "3.2"],
      topicIds: ["membranes"],
      skillIds: ["explanation"],
      paperId: "aqa-bio-2025-p1",
      paperYear: "2025",
      paperNumber: "1",
      questionNumber: "4"
    },
    provenance: {
      questionSource: "uploaded-paper",
      questionSourceLabel: "Biology Paper 1",
      markSchemeSource: "official-mark-scheme"
    },
    tags: ["transport", "transport", "exam"]
  };

  check("question records preserve prompt, mark scheme, part structure and exam context", () => {
    const record = createExamQuestionRecord(input, { now: 1000 });
    assert.equal(record.prompt, input.prompt);
    assert.equal(record.markScheme, input.markScheme);
    assert.equal(record.parts.length, 2);
    assert.equal(record.parts[1].marks, 2);
    assert.equal(record.markSchemeCriteria.length, 2);
    assert.equal(record.markSchemeCriteria[1].groupType, "alternative");
    assert.equal(record.markSchemeCriteria[0].partId, "b");
    assert.deepEqual(record.parts[1].objectiveIds, ["energy-transfer", "atp-role"]);
    assert.deepEqual(record.markSchemeCriteria[0].objectiveIds, ["energy-transfer"]);
    assert.equal(record.context.paperId, "aqa-bio-2025-p1");
    assert.deepEqual(record.context.specificationRefs, ["3.1", "3.2"]);
    assert.deepEqual(record.tags, ["transport", "exam"]);
    assert.equal(record.contentVersion, 1);
    assert.equal(record.captureExposure, "unknown");
    assert.equal(createExamQuestionRecord({
      id: "q-previously-seen", prompt: "Describe a process.", captureExposure: "previously-seen"
    }).captureExposure, "previously-seen");
    assert.equal(record.createdAt, 1000);
    assert.equal(record.updatedAt, 1000);
  });

  check("question prompt is required but a mark scheme may be added later", () => {
    const record = createExamQuestionRecord({ id: "q-empty-ms", prompt: "Describe osmosis." }, { now: 20 });
    assert.equal(record.markScheme, "");
    assert.throws(() => createExamQuestionRecord({ id: "q-empty", prompt: "  " }), /prompt content/);
  });

  check("capture exposure only accepts unseen, previously-seen or unknown", () => {
    assert.throws(() => createExamQuestionRecord({
      id: "q-invalid-exposure", prompt: "Question", captureExposure: "maybe"
    }), /captureExposure must be unseen, previously-seen or unknown/);
  });

  check("part identifiers must be unique", () => {
    assert.throws(() => createExamQuestionRecord({
      id: "q-duplicate-parts",
      prompt: "Question",
      parts: [{ id: "a" }, { id: "a" }]
    }), /parts IDs must be unique/);
  });

  check("marks and content versions reject invalid values", () => {
    assert.throws(() => createExamQuestionRecord({
      id: "q-invalid-marks", prompt: "Question", totalMarks: -1
    }), /non-negative/);
    assert.throws(() => createExamQuestionRecord({
      id: "q-invalid-version", prompt: "Question", contentVersion: 0
    }), /positive safe integer/);
  });

  check("structured criteria preserve multiple marks, part links and explicit group rules", () => {
    const record = createExamQuestionRecord(input, { now: 1000 });
    assert.equal(record.markSchemeCriteria[0].marks, 1);
    assert.equal(record.markSchemeCriteria[0].partId, "b");
    assert.equal(record.markSchemeCriteria[1].groupType, "alternative");
    assert.equal(record.markSchemeCriteria[1].groupId, "alternatives");
    assert.equal(record.markSchemeCriteria[1].ruleText, "Accept either explanation.");
  });

  check("structured criteria reject duplicate IDs, missing text, invalid groups and unknown part links", () => {
    assert.throws(() => createExamQuestionRecord({
      id: "q-empty-criterion", prompt: "Question",
      markSchemeCriteria: [{ id: "c1", text: " " }]
    }), /text is required/);
    assert.throws(() => createExamQuestionRecord({
      id: "q-duplicate-criterion", prompt: "Question",
      markSchemeCriteria: [{ id: "c1", text: "First" }, { id: "c1", text: "Second" }]
    }), /IDs must be unique/);
    assert.throws(() => createExamQuestionRecord({
      id: "q-group-without-id", prompt: "Question",
      markSchemeCriteria: [{ id: "c1", text: "Alternative", groupType: "alternative" }]
    }), /groupId is required/);
    assert.throws(() => createExamQuestionRecord({
      id: "q-unknown-part", prompt: "Question",
      markSchemeCriteria: [{ id: "c1", text: "Part criterion", partId: "missing" }]
    }), /existing question part/);
  });

  check("only active and archived question states are accepted", () => {
    assert.equal(createExamQuestionRecord({ id: "q-archived", prompt: "Q", status: "archived" }).status, "archived");
    assert.throws(() => createExamQuestionRecord({
      id: "q-invalid-status", prompt: "Q", status: "deleted"
    }), /active or archived/);
  });

  check("assessment content signature ignores metadata but detects prompt and mark-scheme edits", () => {
    const first = createExamQuestionRecord(input, { now: 1000 });
    const metadataEdit = createExamQuestionRecord({
      ...input, tags: ["new-tag"], context: { ...input.context, topicIds: ["new-topic"] }
    }, { now: 2000 });
    assert.equal(examQuestionContentSignature(first), examQuestionContentSignature(metadataEdit));
    const promptEdit = createExamQuestionRecord({ ...input, prompt: "Different wording." }, { now: 2000 });
    assert.notEqual(examQuestionContentSignature(first), examQuestionContentSignature(promptEdit));
    const schemeEdit = createExamQuestionRecord({ ...input, markScheme: "Different criteria." }, { now: 2000 });
    assert.notEqual(examQuestionContentSignature(first), examQuestionContentSignature(schemeEdit));
    const criteriaEdit = createExamQuestionRecord({
      ...input,
      markSchemeCriteria: input.markSchemeCriteria.map((criterion, index) =>
        index === 0 ? { ...criterion, text: "Names ATP and explains why." } : criterion)
    }, { now: 2000 });
    assert.notEqual(examQuestionContentSignature(first), examQuestionContentSignature(criteriaEdit));
  });

  check("historical assessment snapshots remain addressable after edits", () => {
    const current = createExamQuestionRecord({
      ...input,
      contentVersion: 2,
      contentHistory: [{
        version: 1,
        prompt: input.prompt,
        markScheme: input.markScheme,
        totalMarks: input.totalMarks,
        parts: input.parts,
        markSchemeCriteria: input.markSchemeCriteria,
        provenance: input.provenance
      }],
      prompt: "Revised prompt.",
      markScheme: "Revised mark scheme."
    }, { now: 2000 });
    assert.equal(getExamQuestionContentVersion(current, 1).prompt, input.prompt);
    assert.equal(getExamQuestionContentVersion(current, 1).markScheme, input.markScheme);
    assert.deepEqual(getExamQuestionContentVersion(current, 1).markSchemeCriteria, createExamQuestionRecord(input).markSchemeCriteria);
    assert.equal(getExamQuestionContentVersion(current, 2).prompt, "Revised prompt.");
    assert.equal(getExamQuestionContentVersion(current, 3), null);
    assert.throws(() => createExamQuestionRecord({
      ...current,
      contentHistory: [...current.contentHistory, current.contentHistory[0]]
    }), /must be unique/);
  });

  check("question and retained version history stay below the remote single-record sync limit", () => {
    const oversizedText = "x".repeat(330 * 1024);
    assert.throws(() => createExamQuestionRecord({
      id: "q-too-large",
      prompt: oversizedText
    }), /too large to sync safely/);
    assert.throws(() => createExamQuestionRecord({
      id: "q-history-too-large",
      contentVersion: 2,
      prompt: "Current prompt.",
      contentHistory: [{
        version: 1,
        prompt: oversizedText
      }]
    }), /too large to sync safely/);
  });

  check("record equality is deterministic", () => {
    const first = createExamQuestionRecord(input, { now: 1000 });
    const second = createExamQuestionRecord(input, { now: 1000 });
    assert.equal(examQuestionRecordsEqual(first, second), true);
    assert.equal(examQuestionRecordsEqual(first, { ...second, status: "archived" }), false);
  });

  console.log("\nExam-question model tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
