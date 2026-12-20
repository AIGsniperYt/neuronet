import assert from "node:assert/strict";
import {
  ASSESSMENT_RECORD_SCHEMA_VERSION,
  createAssessmentRecord,
  parseAssessmentDate,
  assessmentDateEvidence
} from "../src/tools/assessmentModel.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

const now = 1_800_000_000_000;
function assessment(overrides = {}) {
  return createAssessmentRecord({
    id: "assessment-biology-mock",
    subjectId: "biology",
    title: "Biology mock examination",
    assessmentDate: "2027-01-15",
    status: "active",
    topicIds: ["topic-transport", "topic-membrane"],
    provenance: { confirmed: true, sourceType: "learner-confirmed" },
    ...overrides
  }, { now });
}

export async function run() {
  check("valid learner-confirmed assessment is normalized as a date-only subject record", () => {
    const result = assessment();
    assert.equal(result.schemaVersion, ASSESSMENT_RECORD_SCHEMA_VERSION);
    assert.equal(result.assessmentDate, "2027-01-15");
    assert.equal(result.subjectId, "biology");
    assert.deepEqual(result.topicIds, ["topic-membrane", "topic-transport"]);
    assert.deepEqual(assessmentDateEvidence(result), {
      confirmed: true,
      sourceType: "learner-confirmed",
      sourceId: "learner-confirmed:assessment-biology-mock"
    });
  });

  check("date-only parser preserves early four-digit years and rejects year zero", () => {
    assert.equal(parseAssessmentDate("0001-01-01"), "0001-01-01");
    assert.equal(parseAssessmentDate("0099-12-31"), "0099-12-31");
    assert.equal(parseAssessmentDate("0100-01-01"), "0100-01-01");
    assert.equal(parseAssessmentDate("0000-01-01"), null);
  });

  check("date-only parser accepts leap days and rejects impossible or timestamp values", () => {
    assert.equal(parseAssessmentDate("2028-02-29"), "2028-02-29");
    for (const value of ["2027-02-29", "2027-04-31", "2027-13-01", "2027-01-15T09:00:00Z", 1800000000000, "15/01/2027"]) {
      assert.equal(parseAssessmentDate(value), null, String(value));
    }
  });

  check("assessment title, subject, date and status are mandatory and validated", () => {
    assert.throws(() => assessment({ subjectId: "" }), /subjectId is required/);
    assert.throws(() => assessment({ title: " " }), /title is required/);
    assert.throws(() => assessment({ assessmentDate: "2027-02-30" }), /valid date-only/);
    assert.throws(() => assessment({ status: "postponed" }), /status must be active, completed or cancelled/);
  });

  check("Topic associations are explicit, deduplicated and validated without inferring associations from subject membership", () => {
    const result = assessment({ topicIds: ["topic-b", "topic-a", "topic-b"] });
    assert.deepEqual(result.topicIds, ["topic-a", "topic-b"]);
    assert.deepEqual(assessment({ topicIds: [] }).topicIds, []);
    assert.throws(() => assessment({ topicIds: "topic-a" }), /topicIds must be an array/);
  });

  check("official provenance requires an HTTPS source and explicit verification timestamp", () => {
    const official = assessment({
      provenance: {
        confirmed: true,
        sourceType: "official",
        sourceId: "exam-board:biology:summer-2027",
        sourceUrl: "https://example.edu/examinations/biology",
        verifiedAt: now
      }
    });
    assert.equal(official.provenance.sourceType, "official");
    assert.throws(() => assessment({
      provenance: {
        confirmed: true,
        sourceType: "official",
        sourceId: "exam-board:biology:summer-2027",
        sourceUrl: "http://example.edu/examinations/biology",
        verifiedAt: now
      }
    }), /must use HTTPS/);
    assert.throws(() => assessment({
      provenance: {
        confirmed: true,
        sourceType: "official",
        sourceId: "exam-board:biology:summer-2027",
        sourceUrl: "https://example.edu/examinations/biology"
      }
    }), /verifiedAt/);
  });

  check("unconfirmed assessment dates and malformed Topic associations are rejected", () => {
    assert.throws(() => assessment({ provenance: { confirmed: false, sourceType: "learner-confirmed" } }), /explicitly confirmed/);
    assert.throws(() => assessment({ notes: "x".repeat(4001) }), /notes must be 4000/);
  });

  return { passed, failed };
}
