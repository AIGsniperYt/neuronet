import {
  buildExamQuestionTargetMappingCandidates,
  buildMemoryPracticeMappingContext,
  createLearningTargetRecord,
  createPracticeItemRef,
  createPracticeTargetLink,
  examEvidencePracticeItemRef,
  getLinksForExamQuestion,
  getLinksForPracticeItem,
  getLinksForTarget,
  getTargetsForPracticeItem,
  indexLearningTargets,
  learningTargetLinkId,
  memoryEvidencePracticeItemRef,
  memoryRecordPracticeItemRef,
  practiceItemRefKey
} from "../src/tools/learningTargetModel.js";

let passed = 0;
let failed = 0;

function check(name, condition, extra = "") {
  if (condition) {
    passed += 1;
    console.log("ok   " + name);
  } else {
    failed += 1;
    console.error("FAIL " + name + " " + extra);
  }
}

function equal(name, actual, expected) {
  check(name, JSON.stringify(actual) === JSON.stringify(expected),
    "got " + JSON.stringify(actual) + " want " + JSON.stringify(expected));
}

function throws(name, fn, pattern) {
  try {
    fn();
    check(name, false, "expected an exception");
  } catch (error) {
    check(name, pattern.test(error.message), error.message);
  }
}

export async function run() {
  const target = createLearningTargetRecord({
    id: "bio:osmosis",
    subjectId: "biology",
    kind: "concept",
    title: "Osmosis",
    description: "Net movement of water across a partially permeable membrane.",
    tags: ["transport", "biology", "transport"]
  }, { now: 100 });
  equal("target preserves stable identity and subject scope", [target.id, target.subjectId], ["bio:osmosis", "biology"]);
  equal("target tags are unique and deterministically sorted", target.tags, ["biology", "transport"]);
  equal("target timestamps are explicit", [target.createdAt, target.updatedAt], [100, 100]);
  equal("target importance remains unknown unless the learner sets it", target.importance, null);
  const highImportanceTarget = createLearningTargetRecord({
    id: "bio:high-importance",
    subjectId: "biology",
    kind: "concept",
    title: "High importance",
    importance: "high"
  }, { now: 100 });
  equal("learner-set importance is preserved", highImportanceTarget.importance, "high");

  throws("target requires subject identity", () => createLearningTargetRecord({
    id: "osmosis", kind: "concept", title: "Osmosis"
  }), /subjectId is required/);
  throws("target kind is validated", () => createLearningTargetRecord({
    id: "x", subjectId: "bio", kind: "flashcard", title: "Osmosis"
  }), /Unsupported learning-target kind/);
  throws("target importance is restricted to the explicit learner scale", () => createLearningTargetRecord({
    id: "x", subjectId: "bio", kind: "concept", title: "Osmosis", importance: "urgent"
  }), /importance must be low, normal, high or unset/);

  const memoryCard = createPracticeItemRef({ kind: "memory-card", id: "card-1" });
  const examQuestion = createPracticeItemRef({
    kind: "exam-question", id: "question-1", contentVersion: 2
  });
  const examPartA = createPracticeItemRef({
    kind: "exam-question", id: "question-1", partId: "a", contentVersion: 2
  });
  equal("Memory practice references retain canonical item IDs", memoryCard, { kind: "memory-card", id: "card-1" });
  equal("exam question references retain content versions", examQuestion, {
    kind: "exam-question", id: "question-1", contentVersion: 2
  });
  equal("question-part reference remains distinct from whole question", examPartA, {
    kind: "exam-question", id: "question-1", partId: "a", contentVersion: 2
  });
  throws("Memory references cannot pretend to be question parts", () =>
    createPracticeItemRef({ kind: "memory-card", id: "card-1", partId: "a" }),
  /Only an exam-question reference may identify a question part/);
  throws("non-exam references cannot carry question versions", () =>
    createPracticeItemRef({ kind: "memory-card", id: "card-1", contentVersion: 2 }),
  /Only an exam-question reference may carry a content version/);
  throws("question content versions must be positive integers", () =>
    createPracticeItemRef({ kind: "exam-question", id: "q", contentVersion: 0 }),
  /positive safe integer/);

  const memoryLink = createPracticeTargetLink({
    targetId: target.id,
    practiceItem: memoryCard,
    relationship: "practises",
    dimension: "retrieval",
    provenance: { kind: "manual" }
  }, { now: 110 });
  const examLink = createPracticeTargetLink({
    targetId: target.id,
    practiceItem: examQuestion,
    relationship: "assesses",
    dimension: "application",
    provenance: { kind: "taxonomy", referenceId: "skill-osmosis-application" }
  }, { now: 120 });
  equal("links preserve separate activity relationships and dimensions", [
    memoryLink.relationship, memoryLink.dimension, examLink.relationship, examLink.dimension
  ], ["practises", "retrieval", "assesses", "application"]);
  check("link identity is deterministic", memoryLink.id === learningTargetLinkId({
    targetId: target.id, practiceItem: memoryCard, relationship: "practises", dimension: "retrieval"
  }));
  check("different dimensions create distinct link identities",
    memoryLink.id !== learningTargetLinkId({
      targetId: target.id, practiceItem: memoryCard, relationship: "practises", dimension: "understanding"
    }));
  throws("unknown dimensions are rejected", () => createPracticeTargetLink({
    targetId: target.id, practiceItem: memoryCard, relationship: "practises", dimension: "speed"
  }), /Unsupported learning evidence dimension/);
  throws("unknown relationship types are rejected", () => createPracticeTargetLink({
    targetId: target.id, practiceItem: memoryCard, relationship: "maybe"
  }), /Unsupported learning-target relationship/);

  const secondTarget = createLearningTargetRecord({
    id: "bio:experimental-interpretation",
    subjectId: "biology",
    kind: "skill",
    title: "Interpret experimental results"
  }, { now: 100 });
  const partLinkA = createPracticeTargetLink({
    targetId: target.id,
    practiceItem: examPartA,
    relationship: "assesses",
    dimension: "understanding"
  }, { now: 130 });
  const partLinkB = createPracticeTargetLink({
    targetId: secondTarget.id,
    practiceItem: {
      kind: "exam-question", id: "question-1", partId: "b", contentVersion: 2
    },
    relationship: "assesses",
    dimension: "analysis-evaluation"
  }, { now: 130 });
  const versionIndependentQuestionLink = createPracticeTargetLink({
    targetId: secondTarget.id,
    practiceItem: { kind: "exam-question", id: "question-1" },
    relationship: "supports"
  }, { now: 140 });

  const graph = indexLearningTargets(
    [target, secondTarget],
    [memoryLink, examLink, partLinkA, partLinkB, versionIndependentQuestionLink]
  );
  equal("one target can connect to Memory and exam practice",
    getLinksForTarget(graph, target.id).length, 3);
  equal("whole-question lookup returns whole-question associations only",
    getLinksForPracticeItem(graph, examQuestion).length, 2);
  equal("part-level lookup includes its own link and applicable question-level links",
    getLinksForPracticeItem(graph, examPartA).length, 3);
  equal("a sibling part does not inherit another part's specific link",
    getLinksForPracticeItem(graph, {
      kind: "exam-question", id: "question-1", partId: "b", contentVersion: 2
    }).length, 3);
  equal("question-level aggregation sees question and all part associations",
    getLinksForExamQuestion(graph, { id: "question-1", contentVersion: 2 })
      .map((link) => link.targetId).sort(),
    [target.id, target.id, secondTarget.id, secondTarget.id].sort());
  equal("a different content version inherits only version-independent associations",
    getLinksForExamQuestion(graph, { id: "question-1", contentVersion: 3 })
      .map((link) => link.id),
    [versionIndependentQuestionLink.id]);
  equal("practice item lookup returns target identity", getTargetsForPracticeItem(graph, memoryCard).map(x => x.id),
    [target.id]);
  equal("all targets retain independent identities", [...graph.targetsById.keys()].sort(),
    [target.id, secondTarget.id].sort());

  throws("duplicate target IDs are rejected", () =>
    indexLearningTargets([target, target], []), /Duplicate learning-target id/);
  throws("dangling links are rejected rather than silently discarded", () =>
    indexLearningTargets([target], [createPracticeTargetLink({
      targetId: "missing", practiceItem: memoryCard, relationship: "practises"
    })]), /references missing learning target/);
  throws("duplicate association IDs are rejected", () =>
    indexLearningTargets([target], [memoryLink, memoryLink]), /Duplicate practice-to-target link/);

  const mappingCandidates = buildExamQuestionTargetMappingCandidates({
    id: "question-map",
    contentVersion: 4,
    context: {
      subjectId: "biology",
      specificationRefs: ["3.1", "3.1"],
      topicIds: ["membranes", "transport"],
      skillIds: ["explanation"]
    },
    parts: [
      { id: "a", topicIds: ["osmosis"], skillIds: ["explanation"] },
      { id: "b", topicIds: ["transport"], skillIds: ["analysis"] }
    ]
  });
  equal("question mapping candidates preserve each explicit question and part taxonomy reference",
    mappingCandidates.length, 7);
  check("question mapping candidates are explicitly unconfirmed",
    mappingCandidates.every((candidate) =>
      candidate.status === "unconfirmed" && candidate.confirmationRequired && candidate.targetId === null
    ));
  check("question mapping candidates retain the exact question content version",
    mappingCandidates.every((candidate) => candidate.practiceItem.contentVersion === 4));
  check("part mapping candidates retain stable part identity",
    mappingCandidates.some((candidate) => candidate.practiceItem.partId === "a") &&
    mappingCandidates.some((candidate) => candidate.practiceItem.partId === "b"));
  check("taxonomy IDs are clues, not silently assigned evidence dimensions",
    mappingCandidates.every((candidate) => candidate.suggestedTargetKind !== "topic" &&
      candidate.practiceItem.kind === "exam-question"));
  equal("question mapping candidate IDs are deterministic",
    mappingCandidates.map((candidate) => candidate.id),
    buildExamQuestionTargetMappingCandidates({
      id: "question-map",
      contentVersion: 4,
      context: {
        subjectId: "biology",
        specificationRefs: ["3.1"],
        topicIds: ["transport", "membranes"],
        skillIds: ["explanation"]
      },
      parts: [
        { id: "a", topicIds: ["osmosis"], skillIds: ["explanation"] },
        { id: "b", topicIds: ["transport"], skillIds: ["analysis"] }
      ]
    }).map((candidate) => candidate.id));

  const memoryMapping = buildMemoryPracticeMappingContext({
    id: "card-map",
    type: "card",
    subject: "A-level Biology",
    deckId: "deck-biology",
    deck: "Biology / Cell membranes",
    deckPath: ["Biology", "Cell membranes"],
    tags: ["transport", "osmosis", "transport"],
    links: { quoteId: "quote-1" }
  });
  equal("Memory mapping context references the canonical card",
    memoryMapping.practiceItem, { kind: "memory-card", id: "card-map" });
  equal("Memory mapping context exposes metadata as clues only",
    memoryMapping.metadataClues.tags, ["osmosis", "transport"]);
  equal("Memory mapping context retains deck hierarchy and related quotes",
    [memoryMapping.metadataClues.deckPath, memoryMapping.metadataClues.relatedQuoteIds],
    [["Biology", "Cell membranes"], ["quote-1"]]);
  check("Memory metadata never creates an unconfirmed target link",
    memoryMapping.status === "unmapped" && memoryMapping.targetId === null &&
    memoryMapping.confirmationRequired);
  equal("Memory records map to a canonical practice reference",
    memoryRecordPracticeItemRef({ id: "analysis-1", type: "analysis" }),
    { kind: "memory-analysis", id: "analysis-1" });

  const memoryEvidence = { target: { kind: "card", id: "card-2" } };
  equal("Memory evidence adapts without changing its native identity",
    memoryEvidencePracticeItemRef(memoryEvidence),
    { kind: "memory-card", id: "card-2" });
  const examEvidence = {
    target: { kind: "exam-question", id: "question-2" },
    questionVersion: 3
  };
  equal("exam evidence adapts without flattening question version",
    examEvidencePracticeItemRef(examEvidence),
    { kind: "exam-question", id: "question-2", contentVersion: 3 });
  equal("exam evidence can be scoped to a part",
    examEvidencePracticeItemRef(examEvidence, "c"),
    { kind: "exam-question", id: "question-2", partId: "c", contentVersion: 3 });

  check("practice-item index keys are deterministic",
    practiceItemRefKey(examPartA) === practiceItemRefKey(createPracticeItemRef(examPartA)));
  equal("unmapped dimensions remain unknown", createPracticeTargetLink({
    targetId: target.id, practiceItem: memoryCard, relationship: "supports"
  }).dimension, null);

  console.log("\nShared learning-target model tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
