import assert from "node:assert/strict";
import { normalizeSchedulerDecisionFactors } from "../src/tools/schedulerDecisionExplanation.js";

let passed = 0;
let failed = 0;

function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("[PASS] " + name);
  } catch (error) {
    failed += 1;
    console.error("[FAIL] " + name + ": " + error.message);
  }
}

export async function run() {
  check("decision factors keep policy-provided labels and contributions", () => {
    const input = [{
      code: "future-obligation",
      label: "Unfinished work from an earlier session",
      contribution: 125,
      rawContribution: 125
    }];
    const result = normalizeSchedulerDecisionFactors(input);
    assert.deepEqual(result, [{
      code: "future-obligation",
      label: "Unfinished work from an earlier session",
      effect: "Raised priority",
      contribution: 125,
      rawContribution: 125
    }]);
    assert.equal(input[0].contribution, 125);
  });

  check("positive, negative and zero contributions receive distinct explanations", () => {
    const result = normalizeSchedulerDecisionFactors([
      { code: "due", label: "Due review", contribution: 12 },
      { code: "breadth", label: "Coverage balancing", contribution: -4 },
      { code: "neutral", label: "No adjustment", contribution: 0 }
    ]);
    assert.deepEqual(result.map((item) => item.effect), [
      "Raised priority",
      "Lowered priority",
      "No numeric priority change"
    ]);
  });

  check("missing contribution remains explicitly unquantified", () => {
    const result = normalizeSchedulerDecisionFactors([
      { code: "unknown-evidence", label: "Evidence unavailable" }
    ]);
    assert.equal(result[0].contribution, null);
    assert.equal(result[0].rawContribution, null);
    assert.equal(result[0].effect, "Informational; no numeric contribution recorded");
  });

  check("missing labels use a readable fallback without inventing a contribution", () => {
    const result = normalizeSchedulerDecisionFactors([
      { code: "assessmentUrgency", contribution: null }
    ]);
    assert.equal(result[0].label, "Assessment Urgency");
    assert.equal(result[0].contribution, null);
  });

  check("invalid entries are ignored and missing reason arrays are safe", () => {
    assert.deepEqual(normalizeSchedulerDecisionFactors(null), []);
    assert.deepEqual(normalizeSchedulerDecisionFactors([null, "ignored", 3]), []);
  });

  check("non-finite numeric values are not surfaced as evidence", () => {
    const result = normalizeSchedulerDecisionFactors([
      { code: "bad", label: "Invalid", contribution: Number.NaN, rawContribution: Infinity }
    ]);
    assert.equal(result[0].contribution, null);
    assert.equal(result[0].rawContribution, null);
  });

  return { passed, failed };
}
