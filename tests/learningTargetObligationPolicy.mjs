import assert from "node:assert/strict";
import {
  createLearningTargetRecord,
  createPracticeTargetLink
} from "../src/tools/learningTargetModel.js";
import { buildLearningTargetReactivationObligations } from "../src/tools/learningTargetObligationPolicy.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("[PASS] " + name); }
  catch (error) { failed += 1; console.error("[FAIL] " + name + ": " + error.message); }
}

function target(id = "biology:osmosis") {
  return createLearningTargetRecord({
    id, subjectId: "biology", kind: "concept", title: "Osmosis"
  }, { now: 1 });
}
function link(targetId, kind, id, dimension, relationship = "practises", extra = {}) {
  return createPracticeTargetLink({
    targetId,
    practiceItem: { kind, id, ...extra },
    relationship,
    dimension
  }, { now: 2 });
}
function profile(targetId, trigger) {
  return {
    targetId,
    reactivation: { active: true, triggers: [trigger] }
  };
}

export async function run() {
  const t = target();
  const memory = link(t.id, "memory-card", "osmosis-card", "retrieval");
  const exam = link(t.id, "exam-question", "osmosis-question", "application", "assesses", {
    contentVersion: 2
  });

  check("observed Memory deterioration creates only its source- and dimension-matched practice obligation", () => {
    const trigger = {
      id: "trigger-memory-failure",
      type: "observed-deterioration",
      source: "memory",
      dimension: "retrieval",
      evidenceReference: "memory-failure-1",
      previousSuccessEvidenceId: "memory-success-1",
      occurredAt: 100,
      practiceItems: [{ kind: "memory-card", id: "osmosis-card" }],
      reason: "A later Memory retrieval was unsuccessful."
    };
    const result = buildLearningTargetReactivationObligations({
      targets: [t], links: [memory, exam], lifecycleProfiles: [profile(t.id, trigger)], now: 200
    });
    assert.equal(result.obligationCount, 1);
    assert.equal(result.obligations[0].itemId, "memory:osmosis-card");
    assert.equal(result.obligations[0].source, "memory");
    assert.deepEqual(result.obligations[0].evidenceReferences.map((row) => row.evidenceId), [
      "memory-failure-1", "memory-success-1"
    ]);
  });

  check("an application deterioration remains tied to the linked exam question and content version", () => {
    const trigger = {
      id: "trigger-exam-failure",
      type: "observed-deterioration",
      source: "exam-question",
      dimension: "application",
      evidenceReference: "exam-failure-1",
      occurredAt: 100,
      practiceItems: [{ kind: "exam-question", id: "osmosis-question", contentVersion: 2 }]
    };
    const result = buildLearningTargetReactivationObligations({
      targets: [t], links: [memory, exam], lifecycleProfiles: [profile(t.id, trigger)], now: 200
    });
    assert.equal(result.obligationCount, 1);
    assert.equal(result.obligations[0].itemId, "exam-question:osmosis-question");
    assert.equal(result.obligations[0].practiceItem.contentVersion, 2);
    assert.equal(result.obligations[0].dimension, "application");
  });

  check("an explicit reassessment signal can use all explicitly mapped supported practice formats", () => {
    const trigger = {
      id: "trigger-explicit-review",
      type: "explicit-reassessment",
      reason: "Learner requested a fresh check."
    };
    const result = buildLearningTargetReactivationObligations({
      targets: [t],
      links: [memory, exam],
      lifecycleProfiles: [profile(t.id, trigger)],
      now: 200
    });
    assert.equal(result.obligationCount, 2);
    assert.deepEqual(result.obligations.map((row) => row.itemId).sort(), [
      "exam-question:osmosis-question", "memory:osmosis-card"
    ]);
  });

  check("the same trigger and canonical practice item produce a stable deduplicated obligation", () => {
    const duplicateProfile = profile(t.id, {
      id: "trigger-repeat",
      type: "explicit-reassessment",
      reason: "Check again."
    });
    const first = buildLearningTargetReactivationObligations({
      targets: [t], links: [memory, exam], lifecycleProfiles: [duplicateProfile], now: 200
    });
    const second = buildLearningTargetReactivationObligations({
      targets: [t], links: [memory, exam], lifecycleProfiles: [duplicateProfile], now: 900
    });
    assert.equal(first.obligationCount, 2);
    assert.deepEqual(first.obligations.map((row) => row.id), second.obligations.map((row) => row.id));
  });

  check("a prior-result reference without a triggering event keeps its correct evidence role", () => {
    const result = buildLearningTargetReactivationObligations({
      targets: [t],
      links: [memory],
      lifecycleProfiles: [profile(t.id, {
        id: "trigger-prior-only",
        type: "explicit-reassessment",
        previousSuccessEvidenceId: "memory-prior-result",
        reason: "The learner requested a fresh check."
      })],
      now: 200
    });
    assert.deepEqual(result.obligations[0].evidenceReferences, [{
      evidenceId: "memory-prior-result",
      role: "previous-qualifying-result"
    }]);
  });

  check("unsupported Memory quote practice is not silently scheduled", () => {
    const quote = link(t.id, "memory-quote", "source-quote", "understanding");
    const result = buildLearningTargetReactivationObligations({
      targets: [t],
      links: [quote],
      lifecycleProfiles: [profile(t.id, {
        id: "trigger-quote",
        type: "explicit-reassessment",
        reason: "Review the source."
      })],
      now: 200
    });
    assert.equal(result.obligationCount, 0);
    assert.equal(result.exclusions.length, 1);
    assert.match(result.exclusions[0].reason, /cannot launch/);
  });

  check("a resolved trigger is excluded even inside an otherwise active lifecycle profile", () => {
    const t = target("biology:resolved-trigger");
    const memoryLink = link(t.id, "memory-card", "resolved-card", "retrieval");
    const result = buildLearningTargetReactivationObligations({
      targets: [t],
      links: [memoryLink],
      lifecycleProfiles: [profile(t.id, {
        id: "trigger-already-resolved",
        type: "explicit-reassessment",
        reason: "This trigger has already been addressed.",
        resolved: true
      })],
      now: 200
    });
    assert.equal(result.obligationCount, 0);
    assert.equal(result.obligations.length, 0);
    assert.ok(result.exclusions.some((row) => /already resolved/i.test(row.reason)));
  });

  check("inactive targets and inactive reactivation profiles produce no obligations", () => {
    const archived = target("biology:archived");
    const archivedTarget = createLearningTargetRecord({
      ...archived, status: "archived"
    }, { now: 2 });
    const result = buildLearningTargetReactivationObligations({
      targets: [archivedTarget],
      links: [],
      lifecycleProfiles: [profile(archived.id, {
        id: "trigger-archived", type: "explicit-reassessment", reason: "No longer active."
      })],
      now: 200
    });
    assert.equal(result.obligationCount, 0);
  });

  check("malformed arrays and timestamps are rejected", () => {
    assert.throws(() => buildLearningTargetReactivationObligations({
      targets: {}, links: [], lifecycleProfiles: []
    }), /must be arrays/);
    assert.throws(() => buildLearningTargetReactivationObligations({
      targets: [], links: [], lifecycleProfiles: [], now: -1
    }), /non-negative timestamp/);
  });


  check("one explicit trigger linked to multiple targets creates one obligation per applicable target without cross-target leakage", () => {
    const tA = createLearningTargetRecord({ id: "biology:osmosis", subjectId: "biology", kind: "concept", title: "Osmosis" }, { now: 1 });
    const tB = createLearningTargetRecord({ id: "biology:diffusion", subjectId: "biology", kind: "concept", title: "Diffusion" }, { now: 1 });
    const tC = createLearningTargetRecord({ id: "biology:inactive", subjectId: "biology", kind: "concept", title: "Inactive", status: "archived" }, { now: 1 });
    const sharedCard = { kind: "memory-card", id: "shared-card" };
    const links = [
      createPracticeTargetLink({ targetId: tA.id, practiceItem: sharedCard, relationship: "practises", dimension: "retrieval" }, { now: 2 }),
      createPracticeTargetLink({ targetId: tB.id, practiceItem: { kind: "memory-card", id: "diffusion-card" }, relationship: "practises", dimension: "retrieval" }, { now: 2 }),
      // tC is archived and must not receive obligations even if a link existed.
      createPracticeTargetLink({ targetId: tC.id, practiceItem: { kind: "memory-card", id: "inactive-card" }, relationship: "practises", dimension: "retrieval" }, { now: 2 })
    ];
    const trigger = { id: "trigger-shared", type: "explicit-reassessment", reason: "Fresh check." };
    const result = buildLearningTargetReactivationObligations({
      targets: [tA, tB, tC],
      links,
      lifecycleProfiles: [profile(tA.id, trigger), profile(tB.id, trigger), profile(tC.id, trigger)],
      now: 200
    });
    assert.equal(result.obligationCount, 2);
    const byTarget = new Map(result.obligations.map((row) => [row.targetId, row]));
    assert.ok(byTarget.has(tA.id));
    assert.ok(byTarget.has(tB.id));
    assert.equal(byTarget.has(tC.id), false);
    assert.equal(byTarget.get(tA.id).itemId, "memory:shared-card");
    assert.equal(byTarget.get(tB.id).itemId, "memory:diffusion-card");
    // No cross-target leakage: each obligation references only its own target.
    for (const row of result.obligations) {
      assert.equal(row.triggerId, "trigger-shared");
      assert.ok(row.targetId === tA.id || row.targetId === tB.id);
    }
  });

  check("one practice item linked to multiple targets/dimensions stays deduplicated within each target while preserving distinct target obligations", () => {
    const tA = createLearningTargetRecord({ id: "biology:osmosis", subjectId: "biology", kind: "concept", title: "Osmosis" }, { now: 1 });
    const tB = createLearningTargetRecord({ id: "biology:water-potential", subjectId: "biology", kind: "concept", title: "Water potential" }, { now: 1 });
    const sharedExam = { kind: "exam-question", id: "q-shared", contentVersion: 1 };
    const links = [
      createPracticeTargetLink({ targetId: tA.id, practiceItem: sharedExam, relationship: "assesses", dimension: "application" }, { now: 2 }),
      // Same item linked to a different target is a distinct obligation (different target).
      createPracticeTargetLink({ targetId: tB.id, practiceItem: sharedExam, relationship: "assesses", dimension: "application" }, { now: 2 }),
      // Same item, different dimension on same target: represented as a separate link but same canonical item key;
      // dedup is by item key within trigger, so only one obligation for the same itemId/part/version.
      createPracticeTargetLink({ targetId: tA.id, practiceItem: sharedExam, relationship: "assesses", dimension: "analysis-evaluation" }, { now: 4 })
    ];
    const trigger = { id: "trigger-dedup", type: "explicit-reassessment", reason: "Check." };
    const result = buildLearningTargetReactivationObligations({
      targets: [tA, tB],
      links,
      lifecycleProfiles: [profile(tA.id, trigger), profile(tB.id, trigger)],
      now: 200
    });
    const aRows = result.obligations.filter((row) => row.targetId === tA.id);
    const bRows = result.obligations.filter((row) => row.targetId === tB.id);
    assert.equal(aRows.length, 1, "same canonical practice item must be deduplicated within target");
    assert.equal(bRows.length, 1, "distinct target must keep its own obligation");
    assert.equal(aRows[0].itemId, "exam-question:q-shared");
    assert.equal(bRows[0].itemId, "exam-question:q-shared");
    assert.notEqual(aRows[0].id, bRows[0].id);
    assert.equal(aRows[0].dimension, null, "multi-dimension obligation must not misrepresent one dimension as the only one");
    assert.deepEqual(aRows[0].dimensions, ["analysis-evaluation", "application"]);
    assert.equal(aRows[0].linkIds.length, 2);
    assert.deepEqual(aRows[0].linkIds, aRows[0].linkIds.slice().sort());
    assert.deepEqual(bRows[0].dimensions, ["application"]);
    assert.equal(bRows[0].linkIds.length, 1);
  });

  check("mixed Memory and Exam evidence creates only source-/dimension-matched obligations (no cross-source diagnosis)", () => {
    const t = target("biology:mixed");
    const memory = link(t.id, "memory-card", "mixed-card", "retrieval");
    const exam = link(t.id, "exam-question", "mixed-question", "application", "assesses", { contentVersion: 1 });
    const memoryTrigger = {
      id: "trigger-memory-only",
      type: "observed-deterioration",
      source: "memory",
      dimension: "retrieval",
      evidenceReference: "mem-fail-1",
      occurredAt: 100,
      practiceItems: [{ kind: "memory-card", id: "mixed-card" }],
      reason: "Memory retrieval failed."
    };
    const examTrigger = {
      id: "trigger-exam-only",
      type: "observed-deterioration",
      source: "exam-question",
      dimension: "application",
      evidenceReference: "exam-fail-1",
      occurredAt: 101,
      practiceItems: [{ kind: "exam-question", id: "mixed-question", contentVersion: 1 }],
      reason: "Exam application failed."
    };
    const result = buildLearningTargetReactivationObligations({
      targets: [t], links: [memory, exam],
      lifecycleProfiles: [{ targetId: t.id, reactivation: { active: true, triggers: [memoryTrigger, examTrigger] } }],
      now: 200
    });
    assert.equal(result.obligationCount, 2);
    const mem = result.obligations.find((row) => row.triggerId === "trigger-memory-only");
    const ex = result.obligations.find((row) => row.triggerId === "trigger-exam-only");
    assert.equal(mem.source, "memory");
    assert.equal(mem.activity, "memory");
    assert.equal(mem.itemId, "memory:mixed-card");
    assert.deepEqual(mem.evidenceReferences.map((r) => r.evidenceId), ["mem-fail-1"]);
    assert.equal(ex.source, "exam-question");
    assert.equal(ex.activity, "exam-question");
    assert.equal(ex.itemId, "exam-question:mixed-question");
    assert.equal(ex.practiceItem.contentVersion, 1);
    assert.deepEqual(ex.evidenceReferences.map((r) => r.evidenceId), ["exam-fail-1"]);
    // A Memory trigger must not produce an exam obligation and vice versa.
    assert.ok(!result.obligations.some((row) => row.triggerId === "trigger-memory-only" && row.activity !== "memory"));
    assert.ok(!result.obligations.some((row) => row.triggerId === "trigger-exam-only" && row.activity !== "exam-question"));
  });

  check("multi-part exam question triggers remain pinned to the exact part and content version", () => {
    const t = target("biology:parts");
    const partA = createPracticeTargetLink({
      targetId: t.id,
      practiceItem: { kind: "exam-question", id: "q-multi", partId: "a", contentVersion: 3 },
      relationship: "assesses",
      dimension: "application"
    }, { now: 2 });
    const partB = createPracticeTargetLink({
      targetId: t.id,
      practiceItem: { kind: "exam-question", id: "q-multi", partId: "b", contentVersion: 3 },
      relationship: "assesses",
      dimension: "analysis-evaluation"
    }, { now: 2 });
    const trigger = {
      id: "trigger-part-a",
      type: "observed-deterioration",
      source: "exam-question",
      dimension: "application",
      evidenceReference: "exam-part-a-fail",
      occurredAt: 100,
      practiceItems: [{ kind: "exam-question", id: "q-multi", partId: "a", contentVersion: 3 }],
      reason: "Part (a) was weak."
    };
    const result = buildLearningTargetReactivationObligations({
      targets: [t], links: [partA, partB], lifecycleProfiles: [profile(t.id, trigger)], now: 200
    });
    assert.equal(result.obligationCount, 1);
    assert.equal(result.obligations[0].practiceItem.partId, "a");
    assert.equal(result.obligations[0].practiceItem.contentVersion, 3);
    assert.equal(result.obligations[0].dimension, "application");
    assert.ok(!result.obligations.some((row) => row.practiceItem.partId === "b"));
  });

  check("changed question version or non-matching mapping does not invent an obligation for a mismatched version", () => {
    const t = target("biology:versioned");
    const staleLink = createPracticeTargetLink({
      targetId: t.id,
      practiceItem: { kind: "exam-question", id: "q-versioned", contentVersion: 1 },
      relationship: "assesses",
      dimension: "application"
    }, { now: 2 });
    // Question has moved to version 2; link still points at version 1.
    const questionV2 = { id: "q-versioned", contentVersion: 2 };
    const trigger = {
      id: "trigger-old-version",
      type: "observed-deterioration",
      source: "exam-question",
      dimension: "application",
      evidenceReference: "exam-old-fail",
      occurredAt: 100,
      practiceItems: [{ kind: "exam-question", id: "q-versioned", contentVersion: 1 }],
      reason: "Old-version diagnosis."
    };
    const result = buildLearningTargetReactivationObligations({
      targets: [t], links: [staleLink], questions: [questionV2],
      lifecycleProfiles: [profile(t.id, trigger)], now: 200
    });
    assert.equal(result.obligationCount, 0);
    assert.ok(result.exclusions.some((row) => /older question content version/i.test(row.reason)));
    // The trigger provenance is still present in the profile input (we did not mutate it).
    assert.equal(trigger.practiceItems[0].contentVersion, 1);
  });

  check("unknown, unsupported, inactive or missing-trigger-id sources fail closed without guessed work", () => {
    const t = target("biology:failclosed");
    const unsupported = createPracticeTargetLink({
      targetId: t.id,
      practiceItem: { kind: "memory-quote", id: "quote-1" },
      relationship: "practises",
      dimension: "understanding"
    }, { now: 2 });
    const supported = createPracticeTargetLink({
      targetId: t.id,
      practiceItem: { kind: "memory-card", id: "card-ok" },
      relationship: "practises",
      dimension: "retrieval"
    }, { now: 2 });
    const result = buildLearningTargetReactivationObligations({
      targets: [t],
      links: [unsupported, supported],
      lifecycleProfiles: [{
        targetId: t.id,
        reactivation: {
          active: true,
          triggers: [
            { type: "explicit-reassessment", reason: "Missing id" }, // no stable id
            { id: "trigger-unsupported", type: "explicit-reassessment", dimension: "understanding", reason: "Unsupported kind" },
            { id: "trigger-ok", type: "explicit-reassessment", dimension: "retrieval", reason: "Supported" }
          ]
        }
      }],
      now: 200
    });
    // Only the supported, well-identified trigger produces work.
    assert.equal(result.obligationCount, 1);
    assert.equal(result.obligations[0].triggerId, "trigger-ok");
    assert.ok(result.exclusions.some((row) => /no stable ID/i.test(row.reason)));
    assert.ok(result.exclusions.some((row) => /cannot launch|No supported, explicitly mapped/i.test(row.reason)));

    // Inactive profile fails closed.
    const inactive = buildLearningTargetReactivationObligations({
      targets: [t], links: [supported],
      lifecycleProfiles: [{ targetId: t.id, reactivation: { active: false, triggers: [{ id: "x", type: "explicit-reassessment" }] } }],
      now: 200
    });
    assert.equal(inactive.obligationCount, 0);
  });

  check("repeated evaluation is deterministic and stable-ID deduplication remains correct for interleaved triggers", () => {
    const tA = createLearningTargetRecord({ id: "biology:a", subjectId: "biology", kind: "concept", title: "A" }, { now: 1 });
    const tB = createLearningTargetRecord({ id: "biology:b", subjectId: "biology", kind: "concept", title: "B" }, { now: 1 });
    const links = [
      createPracticeTargetLink({ targetId: tA.id, practiceItem: { kind: "memory-card", id: "card-a" }, relationship: "practises", dimension: "retrieval" }, { now: 2 }),
      createPracticeTargetLink({ targetId: tB.id, practiceItem: { kind: "memory-card", id: "card-b" }, relationship: "practises", dimension: "retrieval" }, { now: 2 })
    ];
    const profiles = [
      { targetId: tA.id, reactivation: { active: true, triggers: [
        { id: "t1", type: "explicit-reassessment", reason: "one" },
        { id: "t2", type: "explicit-reassessment", reason: "two" }
      ] } },
      { targetId: tB.id, reactivation: { active: true, triggers: [
        { id: "t1", type: "explicit-reassessment", reason: "one" }
      ] } }
    ];
    const first = buildLearningTargetReactivationObligations({ targets: [tA, tB], links, lifecycleProfiles: profiles, now: 200 });
    const second = buildLearningTargetReactivationObligations({ targets: [tB, tA], links: [...links].reverse(), lifecycleProfiles: [...profiles].reverse(), now: 999 });
    assert.deepEqual(first.obligations.map((r) => r.id), second.obligations.map((r) => r.id));
    assert.deepEqual(first.obligations.map((r) => r.itemId), second.obligations.map((r) => r.itemId));
    // Interleaved triggers for different targets produce distinct stable obligations (3 total).
    assert.equal(first.obligationCount, 3);
    const ids = new Set(first.obligations.map((r) => r.id));
    assert.equal(ids.size, 3);
  });
  console.log("\nLearning-target reactivation obligation tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
