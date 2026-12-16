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

function normalizedProjection(projection) {
  return {
    schemaVersion: projection.schemaVersion,
    targetCount: projection.targetCount,
    sourceEvidenceCount: projection.sourceEvidenceCount,
    associationObservationCount: projection.associationObservationCount,
    profiles: [...projection.profilesByTargetId.entries()]
      .sort((left, right) => left[0].localeCompare(right[0]))
  };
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

  // Shared source event: one event linked to multiple targets and dimensions.
  const sharedA = createLearningTargetRecord({
    id: "biology:shared-target-a",
    subjectId: "biology",
    kind: "concept",
    title: "Shared target A"
  }, { now: 1 });
  const sharedB = createLearningTargetRecord({
    id: "biology:shared-target-b",
    subjectId: "biology",
    kind: "skill",
    title: "Shared target B"
  }, { now: 1 });
  const sharedLinks = [
    createPracticeTargetLink({
      targetId: sharedA.id,
      practiceItem: { kind: "memory-card", id: "shared-card" },
      relationship: "practises",
      dimension: "retrieval"
    }, { now: 20 }),
    createPracticeTargetLink({
      targetId: sharedA.id,
      practiceItem: { kind: "memory-card", id: "shared-card" },
      relationship: "practises",
      dimension: "fluency"
    }, { now: 21 }),
    createPracticeTargetLink({
      targetId: sharedB.id,
      practiceItem: { kind: "memory-card", id: "shared-card" },
      relationship: "supports",
      dimension: "understanding"
    }, { now: 22 })
  ];
  const sharedProjection = projectLearningTargetEvidence({
    targets: [sharedA, sharedB],
    links: sharedLinks,
    memoryEvidence: [{
      id: "memory-shared-1",
      occurredAt: 50,
      target: { kind: "card", id: "shared-card" },
      action: { type: "retrieval" },
      outcome: { grade: "easy" }
    }]
  });
  const sharedAProfile = getLearningTargetEvidenceProfile(sharedProjection, sharedA.id);
  const sharedBProfile = getLearningTargetEvidenceProfile(sharedProjection, sharedB.id);
  equal("one shared Memory event reaches every linked target and dimension",
    [
      sharedAProfile.byDimension.retrieval.length,
      sharedAProfile.byDimension.fluency.length,
      sharedBProfile.byDimension.understanding.length
    ],
    [1, 1, 1]);
  equal("each shared observation keeps the native Memory grade",
    [
      sharedAProfile.byDimension.retrieval[0].nativeEvidence.grade,
      sharedAProfile.byDimension.fluency[0].nativeEvidence.grade,
      sharedBProfile.byDimension.understanding[0].nativeEvidence.grade
    ],
    ["easy", "easy", "easy"]);
  equal("one shared event is counted once per target, not per link or dimension",
    [sharedAProfile.sourceEvidenceCount, sharedBProfile.sourceEvidenceCount],
    [1, 1]);
  equal("link observations still count every matched link",
    [
      sharedAProfile.associationObservationCount,
      sharedBProfile.associationObservationCount,
      sharedProjection.associationObservationCount
    ],
    [2, 1, 3]);
  equal("global source evidence counts the shared event once",
    sharedProjection.sourceEvidenceCount, 1);

  // Mixed part/question scopes: no mark or scope cross-contamination.
  const partATarget = createLearningTargetRecord({
    id: "biology:mixed-part-a",
    subjectId: "biology",
    kind: "skill",
    title: "Mixed part A target"
  }, { now: 1 });
  const partABothTarget = createLearningTargetRecord({
    id: "biology:mixed-part-a-both",
    subjectId: "biology",
    kind: "skill",
    title: "Mixed part A and question target"
  }, { now: 1 });
  const wholeTarget = createLearningTargetRecord({
    id: "biology:mixed-whole",
    subjectId: "biology",
    kind: "concept",
    title: "Mixed whole-question target"
  }, { now: 1 });
  const mixedLinks = [
    createPracticeTargetLink({
      targetId: partATarget.id,
      practiceItem: {
        kind: "exam-question", id: "mixed-question", partId: "a", contentVersion: 2
      },
      relationship: "assesses",
      dimension: "application"
    }, { now: 30 }),
    createPracticeTargetLink({
      targetId: partABothTarget.id,
      practiceItem: {
        kind: "exam-question", id: "mixed-question", partId: "a", contentVersion: 2
      },
      relationship: "assesses",
      dimension: "retrieval"
    }, { now: 31 }),
    createPracticeTargetLink({
      targetId: partABothTarget.id,
      practiceItem: {
        kind: "exam-question", id: "mixed-question", contentVersion: 2
      },
      relationship: "assesses",
      dimension: "transfer"
    }, { now: 32 }),
    createPracticeTargetLink({
      targetId: wholeTarget.id,
      practiceItem: {
        kind: "exam-question", id: "mixed-question", contentVersion: 2
      },
      relationship: "assesses",
      dimension: "understanding"
    }, { now: 33 })
  ];
  const mixedProjection = projectLearningTargetEvidence({
    targets: [partATarget, partABothTarget, wholeTarget],
    links: mixedLinks,
    examEvidence: [{
      id: "exam-mixed-1",
      occurredAt: 900,
      target: { kind: "exam-question", id: "mixed-question" },
      questionVersion: 2,
      attempt: { mode: "topic-practice" },
      timing: { answeringTimeMs: 30000 },
      outcome: {
        awardedMarks: 5,
        availableMarks: 10,
        scoreRatio: 0.5,
        confidence: 0.6,
        markingStatus: "self-marked",
        markingSource: "official-mark-scheme"
      },
      parts: [
        {
          partId: "a",
          awardedMarks: 2,
          availableMarks: 3,
          skillIds: ["definition"],
          lostMarkReasons: []
        },
        {
          partId: "b",
          awardedMarks: 0,
          availableMarks: 4,
          skillIds: ["analysis"],
          lostMarkReasons: ["no working"]
        }
      ]
    }]
  });
  const partATargetProfile = getLearningTargetEvidenceProfile(mixedProjection, partATarget.id);
  const partABothProfile = getLearningTargetEvidenceProfile(mixedProjection, partABothTarget.id);
  const wholeTargetProfile = getLearningTargetEvidenceProfile(mixedProjection, wholeTarget.id);
  equal("part A marks reach only the part-A links",
    [
      partATargetProfile.byDimension.application.length,
      partABothProfile.byDimension.retrieval.length,
      partABothProfile.byDimension.transfer.length,
      wholeTargetProfile.byDimension.understanding.length
    ],
    [1, 1, 1, 1]);
  const partAObservation = partATargetProfile.byDimension.application[0];
  equal("part A observation carries its own marks and part identity",
    [
      partAObservation.scope,
      partAObservation.nativeEvidence.part.partId,
      partAObservation.nativeEvidence.part.marks.awarded,
      partAObservation.nativeEvidence.part.marks.available
    ],
    ["question-part", "a", 2, 3]);
  check("part A observation does not adopt whole-question marks",
    !Object.hasOwn(partAObservation.nativeEvidence, "marks"));
  equal("part observations expose question-level confidence only as a labelled signal",
    [
      partAObservation.nativeEvidence.questionLevelSignals.confidence,
      Object.hasOwn(partAObservation.nativeEvidence, "confidence")
    ],
    [0.6, false]);
  const bothQuestionObservation = partABothProfile.byDimension.transfer[0];
  equal("a target linked to both scopes receives one observation per scope",
    [
      bothQuestionObservation.scope,
      bothQuestionObservation.nativeEvidence.marks.awarded,
      bothQuestionObservation.nativeEvidence.marks.available
    ],
    ["question", 5, 10]);
  check("whole-question observation does not carry part marks",
    !Object.hasOwn(bothQuestionObservation.nativeEvidence, "part"));
  equal("a target linked to two scopes still counts the event once",
    [partABothProfile.sourceEvidenceCount, partABothProfile.associationObservationCount],
    [1, 2]);
  const mixedObservations = [
    ...partATargetProfile.byDimension.application,
    ...partABothProfile.byDimension.retrieval,
    ...partABothProfile.byDimension.transfer,
    ...wholeTargetProfile.byDimension.understanding
  ];
  check("no observation leaks the unlinked part B",
    mixedObservations.every((observation) =>
      observation.nativeEvidence.part == null ||
      observation.nativeEvidence.part.partId !== "b"));
  equal("whole-question marks are not duplicated across part observations",
    mixedObservations.filter((observation) =>
      Object.hasOwn(observation.nativeEvidence, "marks")).length, 2);
  equal("mixed scopes count the single source event once globally",
    [
      mixedProjection.sourceEvidenceCount,
      mixedProjection.associationObservationCount,
      mixedProjection.targetCount
    ],
    [1, 4, 3]);

  // Interleaved Memory and Exam events for one target keep native meanings.
  const interleaveTarget = createLearningTargetRecord({
    id: "biology:interleaved",
    subjectId: "biology",
    kind: "skill",
    title: "Interleaved evidence target"
  }, { now: 1 });
  const interleaveLinks = [
    createPracticeTargetLink({
      targetId: interleaveTarget.id,
      practiceItem: { kind: "memory-card", id: "interleave-card" },
      relationship: "practises",
      dimension: "retention"
    }, { now: 40 }),
    createPracticeTargetLink({
      targetId: interleaveTarget.id,
      practiceItem: { kind: "exam-question", id: "interleave-question", contentVersion: 1 },
      relationship: "assesses",
      dimension: "retention"
    }, { now: 41 }),
    createPracticeTargetLink({
      targetId: interleaveTarget.id,
      practiceItem: { kind: "exam-question", id: "interleave-question", contentVersion: 1 },
      relationship: "assesses",
      dimension: "application"
    }, { now: 42 })
  ];
  const interleaveProjection = projectLearningTargetEvidence({
    targets: [interleaveTarget],
    links: interleaveLinks,
    memoryEvidence: [
      {
        id: "memory-interleave-1",
        occurredAt: 300,
        target: { kind: "card", id: "interleave-card" },
        action: { type: "retrieval" },
        outcome: { grade: "didnt_know", responseTimeMs: 5000 }
      },
      {
        id: "memory-interleave-2",
        occurredAt: 500,
        target: { kind: "card", id: "interleave-card" },
        action: { type: "retrieval" },
        outcome: { grade: "easy", responseTimeMs: 2000 }
      }
    ],
    examEvidence: [{
      id: "exam-interleave-1",
      occurredAt: 100,
      target: { kind: "exam-question", id: "interleave-question" },
      questionVersion: 1,
      attempt: { mode: "topic-practice" },
      outcome: {
        awardedMarks: 3,
        availableMarks: 4,
        scoreRatio: 0.75,
        confidence: 0.5,
        markingStatus: "self-marked",
        markingSource: "official-mark-scheme"
      },
      parts: []
    }]
  });
  const interleaveProfile = getLearningTargetEvidenceProfile(interleaveProjection, interleaveTarget.id);
  equal("Memory and exam observations share a dimension in chronological order",
    [
      interleaveProfile.byDimension.retention.map((observation) => observation.source),
      interleaveProfile.byDimension.retention.map((observation) => observation.occurredAt)
    ],
    [["exam-question", "memory", "memory"], [100, 300, 500]]);
  equal("interleaved sources keep their own native grading signals",
    [
      interleaveProfile.byDimension.retention[0].nativeEvidence.marks.awarded,
      interleaveProfile.byDimension.retention[0].nativeEvidence.marks.available,
      interleaveProfile.byDimension.retention[1].nativeEvidence.grade,
      interleaveProfile.byDimension.retention[2].nativeEvidence.grade
    ],
    [3, 4, "didnt_know", "easy"]);
  check("Memory observations do not acquire exam marks or confidence",
    interleaveProfile.byDimension.retention.slice(1).every((observation) =>
      !Object.hasOwn(observation.nativeEvidence, "marks") &&
      !Object.hasOwn(observation.nativeEvidence, "confidence")));
  check("exam observations do not acquire Memory grades",
    !Object.hasOwn(interleaveProfile.byDimension.retention[0].nativeEvidence, "grade"));
  equal("question confidence stays with the exam observation only",
    [
      interleaveProfile.byDimension.application[0].nativeEvidence.confidence,
      interleaveProfile.byDimension.retention[0].nativeEvidence.confidence
    ],
    [0.5, 0.5]);
  equal("the same exam attempt is projected into each linked dimension once",
    [
      interleaveProfile.byDimension.retention.length,
      interleaveProfile.byDimension.application.length
    ],
    [3, 1]);
  equal("interleaved sources count events once per target",
    [
      interleaveProfile.sourceEvidenceCount,
      interleaveProfile.associationObservationCount,
      interleaveProjection.sourceEvidenceCount
    ],
    [3, 4, 3]);

  // Repeated attempts: attempt history grows, unique items and events do not.
  const repeatTarget = createLearningTargetRecord({
    id: "biology:repeated",
    subjectId: "biology",
    kind: "skill",
    title: "Repeated attempts target"
  }, { now: 1 });
  const repeatLinks = [
    createPracticeTargetLink({
      targetId: repeatTarget.id,
      practiceItem: { kind: "memory-card", id: "repeat-card" },
      relationship: "practises",
      dimension: "retrieval"
    }, { now: 50 }),
    createPracticeTargetLink({
      targetId: repeatTarget.id,
      practiceItem: { kind: "memory-card", id: "repeat-card" },
      relationship: "practises",
      dimension: "fluency"
    }, { now: 51 }),
    createPracticeTargetLink({
      targetId: repeatTarget.id,
      practiceItem: { kind: "exam-question", id: "repeat-question", contentVersion: 1 },
      relationship: "assesses",
      dimension: "application"
    }, { now: 52 })
  ];
  const repeatMemory = [1, 2, 3].map((attempt) => ({
    id: "repeat-memory-" + attempt,
    occurredAt: 100 * attempt,
    target: { kind: "card", id: "repeat-card" },
    action: { type: "retrieval" },
    outcome: { grade: ["didnt_know", "kinda", "easy"][attempt - 1] }
  }));
  const repeatExam = [1, 2].map((attempt) => ({
    id: "repeat-exam-" + attempt,
    occurredAt: 300 + 100 * attempt,
    target: { kind: "exam-question", id: "repeat-question" },
    questionVersion: 1,
    attempt: { mode: "topic-practice" },
    outcome: { awardedMarks: attempt + 1, availableMarks: 5 },
    parts: []
  }));
  const repeatProjection = projectLearningTargetEvidence({
    targets: [repeatTarget],
    links: repeatLinks,
    memoryEvidence: repeatMemory,
    examEvidence: repeatExam
  });
  const repeatProfile = getLearningTargetEvidenceProfile(repeatProjection, repeatTarget.id);
  equal("repeated attempts remain distinct observations in attempt order",
    [
      repeatProfile.byDimension.retrieval.map((observation) => observation.evidenceId),
      repeatProfile.byDimension.application.map((observation) => observation.evidenceId)
    ],
    [["repeat-memory-1", "repeat-memory-2", "repeat-memory-3"],
     ["repeat-exam-1", "repeat-exam-2"]]);
  equal("repeated attempts expand observations while source events stay events",
    [
      repeatProfile.associationObservationCount,
      repeatProfile.sourceEvidenceCount,
      repeatProjection.sourceEvidenceCount,
      repeatProjection.associationObservationCount
    ],
    [8, 5, 5, 8]);
  const repeatPracticeItems = new Set([
    ...repeatProfile.byDimension.retrieval,
    ...repeatProfile.byDimension.fluency,
    ...repeatProfile.byDimension.application
  ].map((observation) => JSON.stringify(observation.practiceItem)));
  equal("repeated attempts do not multiply unique practice items",
    [repeatPracticeItems.size, repeatProfile.byDimension.retrieval.length +
      repeatProfile.byDimension.fluency.length +
      repeatProfile.byDimension.application.length],
    [2, 8]);
  equal("source evidence count equals the unique supplied event count",
    [repeatProjection.sourceEvidenceCount,
     new Set([...repeatMemory.map((event) => "memory|" + event.id),
       ...repeatExam.map((event) => "exam-question|" + event.id)]).size],
    [5, 5]);

  // Unknown dimensions, missing outcome fields and unmarked marks stay unknown.
  const unknownLinkTarget = createLearningTargetRecord({
    id: "biology:unknown-link",
    subjectId: "biology",
    kind: "concept",
    title: "Unknown-dimension target"
  }, { now: 1 });
  const missingOutcomeTarget = createLearningTargetRecord({
    id: "biology:missing-outcome",
    subjectId: "biology",
    kind: "concept",
    title: "Missing-outcome target"
  }, { now: 1 });
  const unmarkedPartTarget = createLearningTargetRecord({
    id: "biology:unmarked-part",
    subjectId: "biology",
    kind: "skill",
    title: "Unmarked-part target"
  }, { now: 1 });
  const unknownProjection = projectLearningTargetEvidence({
    targets: [unknownLinkTarget, missingOutcomeTarget, unmarkedPartTarget],
    links: [
      createPracticeTargetLink({
        targetId: unknownLinkTarget.id,
        practiceItem: { kind: "memory-card", id: "unknown-card" },
        relationship: "practises"
      }, { now: 60 }),
      createPracticeTargetLink({
        targetId: missingOutcomeTarget.id,
        practiceItem: { kind: "exam-question", id: "no-outcome-question", contentVersion: 1 },
        relationship: "assesses",
        dimension: "transfer"
      }, { now: 61 }),
      createPracticeTargetLink({
        targetId: unmarkedPartTarget.id,
        practiceItem: {
          kind: "exam-question", id: "unmarked-part-question", partId: "x", contentVersion: 1
        },
        relationship: "assesses",
        dimension: "understanding"
      }, { now: 62 })
    ],
    memoryEvidence: [{
      id: "memory-unknown-dimension",
      occurredAt: 10,
      target: { kind: "card", id: "unknown-card" },
      action: { type: "retrieval" },
      outcome: {}
    }],
    examEvidence: [
      {
        id: "exam-missing-outcome",
        occurredAt: null,
        target: { kind: "exam-question", id: "no-outcome-question" },
        questionVersion: 1,
        attempt: {},
        parts: []
      },
      {
        id: "exam-unmarked-part",
        occurredAt: 20,
        target: { kind: "exam-question", id: "unmarked-part-question" },
        questionVersion: 1,
        attempt: {},
        outcome: { markingStatus: "unmarked" },
        parts: [{ partId: "x", awardedMarks: null, availableMarks: null }]
      }
    ]
  });
  const unknownLinkProfile = getLearningTargetEvidenceProfile(unknownProjection, unknownLinkTarget.id);
  const missingOutcomeProfile = getLearningTargetEvidenceProfile(unknownProjection, missingOutcomeTarget.id);
  const unmarkedPartProfile = getLearningTargetEvidenceProfile(unknownProjection, unmarkedPartTarget.id);
  equal("a Memory link without a dimension stays unassigned",
    [
      unknownLinkProfile.unassigned.length,
      unknownLinkProfile.unassigned[0].dimension,
      unknownLinkProfile.unassigned[0].nativeEvidence.grade
    ],
    [1, null, null]);
  check("unassigned Memory evidence invents no exam marks",
    !Object.hasOwn(unknownLinkProfile.unassigned[0].nativeEvidence, "marks"));
  const missingOutcomeObservation = missingOutcomeProfile.byDimension.transfer[0];
  equal("missing outcome fields stay unknown rather than zero",
    [
      missingOutcomeObservation.nativeEvidence.marks.awarded,
      missingOutcomeObservation.nativeEvidence.marks.available,
      missingOutcomeObservation.nativeEvidence.marks.scoreRatio,
      missingOutcomeObservation.nativeEvidence.confidence,
      missingOutcomeObservation.occurredAt
    ],
    [null, null, null, null, null]);
  equal("missing marking metadata is labelled unknown",
    [
      missingOutcomeObservation.nativeEvidence.marking.status,
      missingOutcomeObservation.nativeEvidence.marking.source
    ],
    ["unknown", "unknown"]);
  const unmarkedPartObservation = unmarkedPartProfile.byDimension.understanding[0];
  equal("an unmarked part keeps null marks instead of zero",
    [
      unmarkedPartObservation.nativeEvidence.part.marks.awarded,
      unmarkedPartObservation.nativeEvidence.part.marks.available,
      unmarkedPartObservation.nativeEvidence.questionLevelSignals.confidence
    ],
    [null, null, null]);
  equal("unmarked part marking status is preserved",
    unmarkedPartObservation.nativeEvidence.questionLevelSignals.marking.status,
    "unmarked");
  equal("unknown values do not create phantom observations",
    [
      unknownProjection.sourceEvidenceCount,
      unknownProjection.associationObservationCount,
      unknownProjection.targetCount
    ],
    [3, 3, 3]);

  // Deterministic projection across input permutations and same-timestamp ties.
  const permTargetA = createLearningTargetRecord({
    id: "biology:perm-a",
    subjectId: "biology",
    kind: "concept",
    title: "Permutation target A"
  }, { now: 1 });
  const permTargetB = createLearningTargetRecord({
    id: "biology:perm-b",
    subjectId: "biology",
    kind: "skill",
    title: "Permutation target B"
  }, { now: 1 });
  const permLinks = [
    createPracticeTargetLink({
      targetId: permTargetA.id,
      practiceItem: { kind: "memory-card", id: "perm-card" },
      relationship: "practises",
      dimension: "retrieval"
    }, { now: 70 }),
    createPracticeTargetLink({
      targetId: permTargetA.id,
      practiceItem: { kind: "exam-question", id: "perm-question", contentVersion: 1 },
      relationship: "assesses",
      dimension: "retrieval"
    }, { now: 71 }),
    createPracticeTargetLink({
      targetId: permTargetA.id,
      practiceItem: { kind: "exam-question", id: "perm-question", contentVersion: 1 },
      relationship: "supports"
    }, { now: 72 }),
    createPracticeTargetLink({
      targetId: permTargetB.id,
      practiceItem: { kind: "memory-card", id: "perm-card" },
      relationship: "practises",
      dimension: "understanding"
    }, { now: 73 }),
    createPracticeTargetLink({
      targetId: permTargetB.id,
      practiceItem: { kind: "exam-question", id: "perm-question", contentVersion: 1 },
      relationship: "assesses",
      dimension: "application"
    }, { now: 74 }),
    createPracticeTargetLink({
      targetId: permTargetA.id,
      practiceItem: { kind: "memory-card", id: "perm-card" },
      relationship: "supports"
    }, { now: 75 })
  ];
  const permMemory1 = {
    id: "perm-memory-1",
    occurredAt: 100,
    target: { kind: "card", id: "perm-card" },
    action: { type: "retrieval" },
    outcome: { grade: "easy" }
  };
  const permMemory2 = {
    id: "perm-memory-2",
    occurredAt: null,
    target: { kind: "card", id: "perm-card" },
    action: { type: "retrieval" },
    outcome: { grade: "didnt_know" }
  };
  const permExam1 = {
    id: "perm-exam-1",
    occurredAt: 100,
    target: { kind: "exam-question", id: "perm-question" },
    questionVersion: 1,
    attempt: { mode: "topic-practice" },
    outcome: { awardedMarks: 1, availableMarks: 2, confidence: 0.4 },
    parts: []
  };
  const permBase = projectLearningTargetEvidence({
    targets: [permTargetA, permTargetB],
    links: permLinks,
    memoryEvidence: [permMemory1, permMemory2],
    examEvidence: [permExam1]
  });
  const permReversed = projectLearningTargetEvidence({
    targets: [permTargetB, permTargetA],
    links: [...permLinks].reverse(),
    memoryEvidence: [permMemory2, permMemory1],
    examEvidence: [permExam1]
  });
  const permRotated = projectLearningTargetEvidence({
    targets: [permTargetA, permTargetB],
    links: [permLinks[5], permLinks[2], permLinks[4], permLinks[0], permLinks[3], permLinks[1]],
    memoryEvidence: [permMemory1, permMemory2],
    examEvidence: [permExam1]
  });
  const permProfileA = getLearningTargetEvidenceProfile(permBase, permTargetA.id);
  equal("permuted input arrays project to identical profiles",
    JSON.stringify(normalizedProjection(permBase)),
    JSON.stringify(normalizedProjection(permReversed)));
  equal("a second input permutation also projects identically",
    JSON.stringify(normalizedProjection(permBase)),
    JSON.stringify(normalizedProjection(permRotated)));
  const permTimedIds = permProfileA.byDimension.retrieval
    .filter((observation) => observation.occurredAt === 100)
    .map((observation) => observation.id);
  equal("same-timestamp observations are ordered by their stable observation id",
    permTimedIds,
    [...permTimedIds].sort((left, right) => left.localeCompare(right)));
  equal("null timestamps sort after timed observations",
    permProfileA.byDimension.retrieval.map((observation) => observation.occurredAt),
    [100, 100, null]);
  equal("unassigned observations keep each source's native shape",
    [
      permProfileA.unassigned.length,
      permProfileA.unassigned.map((observation) => observation.dimension),
      permProfileA.unassigned.map((observation) => observation.occurredAt),
      new Set(permProfileA.unassigned.map((observation) => observation.source)).size,
      permProfileA.unassigned.every((observation) =>
        observation.source === "memory"
          ? !Object.hasOwn(observation.nativeEvidence, "marks")
          : Object.hasOwn(observation.nativeEvidence, "marks"))
    ],
    [3, [null, null, null], [100, 100, null], 2, true]);
  equal("permutation does not change projection counts",
    [
      permBase.targetCount,
      permBase.sourceEvidenceCount,
      permBase.associationObservationCount
    ],
    [2, 3, 9]);

  console.log("\nShared learning-target evidence tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const result = await run();
  if (result.failed) process.exit(1);
}
