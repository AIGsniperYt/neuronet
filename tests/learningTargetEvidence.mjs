import {
  createLearningTargetRecord,
  createPracticeTargetLink
} from "../src/tools/learningTargetModel.js";
import {
  getLearningTargetEvidenceProfile,
  projectLearningTargetEvidence
} from "../src/tools/learningTargetEvidence.js";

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
  const osmosis = createLearningTargetRecord({
    id: "biology:osmosis",
    subjectId: "biology",
    kind: "concept",
    title: "Osmosis"
  }, { now: 1 });
  const explain = createLearningTargetRecord({
    id: "biology:explain-osmosis",
    subjectId: "biology",
    kind: "skill",
    title: "Explain osmosis"
  }, { now: 1 });
  const evaluate = createLearningTargetRecord({
    id: "biology:evaluate-osmosis",
    subjectId: "biology",
    kind: "skill",
    title: "Evaluate an osmosis experiment"
  }, { now: 1 });
  const unknownDimension = createLearningTargetRecord({
    id: "biology:unclassified",
    subjectId: "biology",
    kind: "concept",
    title: "Unclassified target"
  }, { now: 1 });

  const links = [
    createPracticeTargetLink({
      targetId: osmosis.id,
      practiceItem: { kind: "memory-card", id: "osmosis-card" },
      relationship: "practises",
      dimension: "retrieval"
    }, { now: 10 }),
    createPracticeTargetLink({
      targetId: osmosis.id,
      practiceItem: { kind: "exam-question", id: "osmosis-question", contentVersion: 1 },
      relationship: "assesses",
      dimension: "application"
    }, { now: 11 }),
    createPracticeTargetLink({
      targetId: explain.id,
      practiceItem: {
        kind: "exam-question", id: "osmosis-question", partId: "a", contentVersion: 1
      },
      relationship: "assesses",
      dimension: "understanding"
    }, { now: 12 }),
    createPracticeTargetLink({
      targetId: evaluate.id,
      practiceItem: {
        kind: "exam-question", id: "osmosis-question", partId: "b", contentVersion: 1
      },
      relationship: "assesses",
      dimension: "analysis-evaluation"
    }, { now: 13 }),
    createPracticeTargetLink({
      targetId: unknownDimension.id,
      practiceItem: { kind: "exam-question", id: "unclassified-question" },
      relationship: "supports"
    }, { now: 14 })
  ];

  const memoryEvidence = [
    {
      id: "memory-attempt-1",
      occurredAt: 100,
      target: { kind: "card", id: "osmosis-card" },
      action: { type: "retrieval" },
      outcome: {
        grade: "kinda",
        responseTimeMs: 4200,
        responseTimeMsUsedForSrs: 3000,
        answerReviewDwellMs: 1100
      },
      context: { subjectId: "biology", studyMode: "review" },
      provenance: { source: "memory-review", modelVersion: "memory-srs-current" }
    },
    {
      id: "memory-unmapped",
      occurredAt: 150,
      target: { kind: "card", id: "not-linked-to-any-target" },
      action: { type: "retrieval" },
      outcome: { grade: "easy" }
    }
  ];

  const examEvidence = [
    {
      id: "exam-attempt-1",
      occurredAt: 200,
      target: { kind: "exam-question", id: "osmosis-question" },
      questionVersion: 1,
      attempt: { mode: "topic-practice", exposure: "previously-seen" },
      timing: { answeringTimeMs: 45000, markingDwellMs: 7000, plannedDurationMs: 60000 },
      outcome: {
        awardedMarks: 4,
        availableMarks: 6,
        scoreRatio: 4 / 6,
        confidence: 0.8,
        markingStatus: "self-marked",
        markingSource: "official-mark-scheme"
      },
      parts: [
        {
          partId: "a",
          awardedMarks: 1,
          availableMarks: 2,
          skillIds: ["definition"],
          lostMarkReasons: ["missing precision"]
        },
        {
          partId: "b",
          awardedMarks: 3,
          availableMarks: 4,
          skillIds: ["experimental-analysis"],
          lostMarkReasons: []
        }
      ],
      context: { subjectId: "biology", paperId: "paper-1" },
      provenance: { questionSource: "official-paper", markSchemeSource: "official-mark-scheme" },
      responseText: "This private response must not be copied into the projection.",
      reviewNotes: "These notes must not be copied either."
    },
    {
      id: "exam-unmarked",
      occurredAt: null,
      target: { kind: "exam-question", id: "unclassified-question" },
      questionVersion: 1,
      attempt: { mode: "paper-practice", exposure: "unknown" },
      timing: { answeringTimeMs: null, markingDwellMs: null, plannedDurationMs: 30000 },
      outcome: {
        awardedMarks: null,
        availableMarks: null,
        scoreRatio: null,
        confidence: null,
        markingStatus: "unmarked",
        markingSource: "unknown"
      },
      parts: []
    }
  ];

  const projection = projectLearningTargetEvidence({
    targets: [osmosis, explain, evaluate, unknownDimension],
    links,
    memoryEvidence,
    examEvidence
  });

  equal("projection retains schema and target counts",
    [projection.schemaVersion, projection.targetCount], [1, 4]);
  equal("source evidence count includes supplied but unmapped events",
    projection.sourceEvidenceCount, 4);
  equal("association observations count only explicit matched links",
    projection.associationObservationCount, 5);

  const osmosisProfile = getLearningTargetEvidenceProfile(projection, osmosis.id);
  equal("one target receives both Memory and exam evidence in separate dimensions",
    [osmosisProfile.byDimension.retrieval.length, osmosisProfile.byDimension.application.length],
    [1, 1]);
  const memoryObservation = osmosisProfile.byDimension.retrieval[0];
  equal("Memory grade and timing retain their native values",
    [
      memoryObservation.source,
      memoryObservation.nativeEvidence.grade,
      memoryObservation.nativeEvidence.responseTimeMs,
      memoryObservation.nativeEvidence.responseTimeMsUsedForSrs,
      memoryObservation.nativeEvidence.answerReviewDwellMs
    ],
    ["memory", "kinda", 4200, 3000, 1100]);
  check("Memory evidence does not invent an exam mark",
    !Object.hasOwn(memoryObservation.nativeEvidence, "marks"));
  const examObservation = osmosisProfile.byDimension.application[0];
  equal("question-level exam evidence retains marks, denominator and confidence",
    [
      examObservation.scope,
      examObservation.nativeEvidence.marks.awarded,
      examObservation.nativeEvidence.marks.available,
      examObservation.nativeEvidence.confidence
    ],
    ["question", 4, 6, 0.8]);
  equal("question-level answer and marking time stay separate",
    [
      examObservation.nativeEvidence.timing.answeringTimeMs,
      examObservation.nativeEvidence.timing.markingDwellMs
    ],
    [45000, 7000]);
  check("private response and review text are not copied into the projection",
    !JSON.stringify(examObservation).includes("This private response") &&
    !JSON.stringify(examObservation).includes("These notes"));

  const explainProfile = getLearningTargetEvidenceProfile(projection, explain.id);
  const partA = explainProfile.byDimension.understanding[0];
  equal("part A receives only its own part marks",
    [
      partA.scope,
      partA.nativeEvidence.part.partId,
      partA.nativeEvidence.part.marks.awarded,
      partA.nativeEvidence.part.marks.available,
      partA.nativeEvidence.part.skillIds
    ],
    ["question-part", "a", 1, 2, ["definition"]]);
  check("part A does not receive the whole-question mark ratio",
    !Object.hasOwn(partA.nativeEvidence, "marks"));
  check("question-level confidence is explicitly labelled as question-level",
    Object.hasOwn(partA.nativeEvidence.questionLevelSignals, "confidence") &&
    partA.nativeEvidence.questionLevelSignals.confidence === 0.8);

  const evaluateProfile = getLearningTargetEvidenceProfile(projection, evaluate.id);
  const partB = evaluateProfile.byDimension["analysis-evaluation"][0];
  equal("part B receives only its own marks and skill evidence",
    [
      partB.nativeEvidence.part.partId,
      partB.nativeEvidence.part.marks.awarded,
      partB.nativeEvidence.part.marks.available,
      partB.nativeEvidence.part.skillIds
    ],
    ["b", 3, 4, ["experimental-analysis"]]);
  equal("question-level and part-level evidence are not duplicated across scopes",
    [
      osmosisProfile.byDimension.application.length,
      explainProfile.byDimension.understanding.length,
      evaluateProfile.byDimension["analysis-evaluation"].length
    ],
    [1, 1, 1]);

  const unknownProfile = getLearningTargetEvidenceProfile(projection, unknownDimension.id);
  equal("a missing dimension remains explicitly unassigned",
    [unknownProfile.unassigned.length, unknownProfile.unassigned[0].dimension],
    [1, null]);
  equal("unmarked results remain null rather than becoming zero",
    [
      unknownProfile.unassigned[0].nativeEvidence.marks.awarded,
      unknownProfile.unassigned[0].nativeEvidence.marks.available,
      unknownProfile.unassigned[0].nativeEvidence.confidence,
      unknownProfile.unassigned[0].occurredAt
    ],
    [null, null, null, null]);
  equal("target evidence count counts source events once even when question parts are linked",
    [
      osmosisProfile.sourceEvidenceCount,
      explainProfile.sourceEvidenceCount,
      evaluateProfile.sourceEvidenceCount,
      unknownProfile.sourceEvidenceCount
    ],
    [2, 1, 1, 1]);

  const reordered = projectLearningTargetEvidence({
    targets: [unknownDimension, evaluate, explain, osmosis],
    links: [...links].reverse(),
    memoryEvidence: [...memoryEvidence].reverse(),
    examEvidence: [...examEvidence].reverse()
  });
  const orderedAgain = getLearningTargetEvidenceProfile(reordered, osmosis.id);
  equal("projection ordering is deterministic and chronological",
    osmosisProfile.byDimension.retrieval.map(x => x.id),
    orderedAgain.byDimension.retrieval.map(x => x.id));
  equal("projection records chronological observation timestamps",
    osmosisProfile.byDimension.application.map(x => x.occurredAt), [200]);

  throws("duplicate source evidence IDs are rejected", () =>
    projectLearningTargetEvidence({
      targets: [osmosis],
      links: [links[0]],
      memoryEvidence: [memoryEvidence[0], memoryEvidence[0]]
    }), /Duplicate memory evidence ID/);
  throws("invalid evidence timestamps are rejected", () =>
    projectLearningTargetEvidence({
      targets: [osmosis],
      links: [links[0]],
      memoryEvidence: [{ ...memoryEvidence[0], occurredAt: -1 }]
    }), /finite non-negative number/);
  throws("dangling target associations are rejected by the shared index", () =>
    projectLearningTargetEvidence({
      targets: [],
      links: [links[0]]
    }), /missing learning target/);

  console.log("\nShared learning-target evidence tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
