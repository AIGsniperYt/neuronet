import assert from "node:assert/strict";
import {
  normalizeTaskSuggestionResponseEvents,
  appendTaskSuggestionResponseEvent,
  isTaskSuggestionSuppressedOnDate
} from "../src/tools/taskSuggestionResponseModel.js";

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

function response(type, overrides = {}) {
  return {
    id: "response-" + type,
    type,
    at: Date.parse("2026-12-16T12:00:00Z"),
    localDate: "2026-12-16",
    planId: "plan-1",
    policyVersion: 1,
    suggestedDurationMs: 20 * 60_000,
    deferredUntil: null,
    completedChildIds: [],
    ...overrides
  };
}

export async function run() {
  check("missing history normalises to an empty array", () => {
    assert.deepEqual(normalizeTaskSuggestionResponseEvents(undefined), []);
    assert.deepEqual(normalizeTaskSuggestionResponseEvents(null), []);
  });

  check("only the explicit response event types and valid fields are accepted", () => {
    assert.equal(normalizeTaskSuggestionResponseEvents([response("opened")]).length, 1);
    assert.equal(normalizeTaskSuggestionResponseEvents([
      response("deferred", { deferredUntil: "2026-12-17" })
    ]).length, 1);
    assert.throws(() => normalizeTaskSuggestionResponseEvents([response("accepted")]), /event type is invalid/);
    assert.throws(() => normalizeTaskSuggestionResponseEvents([response("deferred")]), /later valid date/);
    assert.throws(() => normalizeTaskSuggestionResponseEvents([
      response("dismissed", { deferredUntil: "2026-12-17" })
    ]), /Only a deferred/);
  });

  check("response history requires unique IDs and ordered positive timestamps", () => {
    assert.throws(() => normalizeTaskSuggestionResponseEvents([
      response("opened"),
      response("dismissed", { at: Date.parse("2026-12-16T11:00:00Z") })
    ]), /timestamps must be positive and ordered/);
    assert.throws(() => normalizeTaskSuggestionResponseEvents([
      response("opened"),
      response("dismissed", { id: "response-opened", at: Date.parse("2026-12-16T13:00:00Z") })
    ]), /unique IDs/);
  });

  check("date validation and cooldown arithmetic preserve early ISO years", () => {
    const early = response("opened", {
      localDate: "0099-12-31",
      at: Date.parse("2026-12-16T12:00:00Z")
    });
    const task = { schedulerSuggestionEvents: [early], checklist: [] };
    assert.equal(isTaskSuggestionSuppressedOnDate(task, "0100-01-01"), true);
    assert.equal(isTaskSuggestionSuppressedOnDate(task, "0100-01-02"), false);
    assert.throws(() => normalizeTaskSuggestionResponseEvents([
      response("opened", { localDate: "0099-02-29" })
    ]), /valid local date/);
  });

  check("opened responses cool down for two days unless checklist progress occurs", () => {
    const events = [response("opened")];
    const task = { schedulerSuggestionEvents: events, checklist: [{ id: "step-a", done: false }] };
    assert.equal(isTaskSuggestionSuppressedOnDate(task, "2026-12-16"), true);
    assert.equal(isTaskSuggestionSuppressedOnDate(task, "2026-12-17"), true);
    assert.equal(isTaskSuggestionSuppressedOnDate(task, "2026-12-18"), false);
    const progressed = {
      ...task,
      checklist: [{ id: "step-a", done: false }, { id: "step-b", done: true }]
    };
    assert.equal(isTaskSuggestionSuppressedOnDate(progressed, "2026-12-17"), false);
  });

  check("dismissed responses cool down for three days unless checklist progress occurs", () => {
    const events = [response("dismissed")];
    const task = { schedulerSuggestionEvents: events, checklist: [{ id: "step-a", done: false }] };
    assert.equal(isTaskSuggestionSuppressedOnDate(task, "2026-12-17"), true);
    assert.equal(isTaskSuggestionSuppressedOnDate(task, "2026-12-18"), true);
    assert.equal(isTaskSuggestionSuppressedOnDate(task, "2026-12-19"), false);
    const progressed = {
      ...task,
      checklist: [{ id: "step-a", done: true }]
    };
    assert.equal(isTaskSuggestionSuppressedOnDate(progressed, "2026-12-17"), false);
  });

  check("deferred responses suppress until the learner-selected return date", () => {
    const events = [response("deferred", { deferredUntil: "2026-12-18" })];
    assert.equal(isTaskSuggestionSuppressedOnDate({ schedulerSuggestionEvents: events }, "2026-12-16"), true);
    assert.equal(isTaskSuggestionSuppressedOnDate({ schedulerSuggestionEvents: events }, "2026-12-17"), true);
    assert.equal(isTaskSuggestionSuppressedOnDate({ schedulerSuggestionEvents: events }, "2026-12-18"), false);
  });

  check("completed-child snapshot is normalised and validates unique child IDs", () => {
    const event = response("opened", { completedChildIds: ["child-1", "child-2"] });
    assert.deepEqual(normalizeTaskSuggestionResponseEvents([event])[0].completedChildIds, ["child-1", "child-2"]);
    assert.throws(() => normalizeTaskSuggestionResponseEvents([
      response("opened", { completedChildIds: ["child-1", "child-1"] })
    ]), /completed-child snapshot is invalid/);
  });

  check("new responses append without changing previous response evidence", () => {
    const opened = response("opened");
    const dismissed = response("dismissed", {
      id: "response-dismissed",
      at: Date.parse("2026-12-16T13:00:00Z")
    });
    const history = appendTaskSuggestionResponseEvent([opened], dismissed);
    assert.deepEqual(history[0], opened);
    assert.equal(history.length, 2);
    assert.throws(() => appendTaskSuggestionResponseEvent(history, opened), /unique IDs/);
  });

  console.log("\nTask suggestion response model: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
