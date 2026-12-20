// Regression tests for separate first-pass, queued-work and current-card states.
import assert from "node:assert/strict";
import { getMemorySessionProgress } from "../src/tools/sessionProgressPolicy.js";

let passed = 0;
let failed = 0;
function check(name, actual, expected) {
  try {
    assert.deepEqual(actual, expected);
    passed += 1;
    console.log("[PASS] " + name);
  } catch (error) {
    failed += 1;
    console.error("[FAIL] " + name + ": " + error.message);
  }
}

const card = (id, { graded = false, kind = "card" } = {}) => ({
  id,
  memoryKind: kind,
  review: { required: true, graded }
});
const key = (item) => item?.id ? `${item.memoryKind || "card"}:${item.id}` : null;

export async function run() {
  check("empty progress has no first-pass or queued work", getMemorySessionProgress({
    getCardQueueKey: key
  }), {
    firstPassRemainingCount: 0,
    firstPassComplete: true,
    queuedEntryCount: 0,
    queueExhausted: true,
    currentCardPending: false
  });

  check("ungraded current card remains first-pass work when the queue is empty", getMemorySessionProgress({
    currentCard: card("current"),
    getCardQueueKey: key
  }), {
    firstPassRemainingCount: 1,
    firstPassComplete: false,
    queuedEntryCount: 0,
    queueExhausted: true,
    currentCardPending: true
  });

  check("queue entries count separately from unique ungraded items", getMemorySessionProgress({
    heapItems: [{ card: card("A") }, { card: card("A") }, { card: card("B") }],
    currentCard: card("C"),
    gradedKeys: new Set(),
    getCardQueueKey: key
  }), {
    firstPassRemainingCount: 3,
    firstPassComplete: false,
    queuedEntryCount: 3,
    queueExhausted: false,
    currentCardPending: true
  });

  check("graded requeued item can coexist with first-pass completion", getMemorySessionProgress({
    heapItems: [{ card: card("A") }],
    currentCard: card("A", { graded: true }),
    gradedKeys: new Set(["card:A"]),
    getCardQueueKey: key
  }), {
    firstPassRemainingCount: 0,
    firstPassComplete: true,
    queuedEntryCount: 1,
    queueExhausted: false,
    currentCardPending: false
  });

  check("surprise-pool items contribute to first-pass coverage and queue work", getMemorySessionProgress({
    surpriseCards: [card("S1"), card("S2")],
    gradedKeys: new Set(["card:S1"]),
    getCardQueueKey: key
  }), {
    firstPassRemainingCount: 1,
    firstPassComplete: false,
    queuedEntryCount: 2,
    queueExhausted: false,
    currentCardPending: false
  });

  check("graded keys suppress repeats across heap, surprise pool and current card", getMemorySessionProgress({
    heapItems: [{ card: card("A") }],
    surpriseCards: [card("B")],
    currentCard: card("C", { graded: true }),
    gradedKeys: new Set(["card:A", "card:C"]),
    getCardQueueKey: key
  }), {
    firstPassRemainingCount: 1,
    firstPassComplete: false,
    queuedEntryCount: 2,
    queueExhausted: false,
    currentCardPending: false
  });

  check("items without stable queue keys do not fabricate first-pass identities", getMemorySessionProgress({
    heapItems: [{ card: { review: { required: true, graded: false } } }],
    getCardQueueKey: key
  }), {
    firstPassRemainingCount: 0,
    firstPassComplete: true,
    queuedEntryCount: 1,
    queueExhausted: false,
    currentCardPending: false
  });

  console.log("\nSession progress regression tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await run();
  if (result.failed > 0) process.exit(1);
}
