import assert from "node:assert/strict";
import { scopeMemoryQueueToSchedulerItem } from "../src/tools/memoryQueueScopePolicy.js";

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

export async function run() {
  const cards = [
    { id: "card-a" },
    { record: { id: "analysis-b" } },
    { id: "card-c" }
  ];

  check("standalone Memory keeps its supplied queue",
    scopeMemoryQueueToSchedulerItem(cards),
    cards
  );
  check("Scheduler Memory keeps only its exact target",
    scopeMemoryQueueToSchedulerItem(cards, { sessionId: "session-1", targetId: "analysis-b" }),
    [cards[1]]
  );
  check("Scheduler context without a target fails closed",
    scopeMemoryQueueToSchedulerItem(cards, { sessionId: "session-1" }),
    []
  );
  check("missing Scheduler target does not widen to the subject queue",
    scopeMemoryQueueToSchedulerItem(cards, { sessionId: "session-1", targetId: "deleted-target" }),
    []
  );
  check("Scheduler target comparison normalizes identifiers",
    scopeMemoryQueueToSchedulerItem([{ record: { id: 42 } }], { sessionId: "session-1", targetId: "42" }).length,
    1
  );

  console.log(`Memory queue scope: ${passed} passed, ${failed} failed.`);
  if (failed) throw new Error("Memory queue scope policy tests failed.");
  return { passed, failed };
}
