// tests/schema.mjs — dataset contract for the current schema.
// No IndexedDB needed; this only exercises the import guard.
import { SCHEMA_VERSION, assertCurrentDataset } from "../src/schema.js";

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), `\n      got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const throws = (name, fn) => {
  try {
    fn();
    check(name, false, "\n      expected a throw");
  } catch {
    check(name, true);
  }
};

export async function run() {
  eq("schema version is 18", SCHEMA_VERSION, 18);

  const minimal = assertCurrentDataset({ schemaVersion: 18 });
  check("missing collections default to arrays", ["nodes", "quotes", "cues", "cards", "heaps", "decks", "subjects", "topics", "topicRevisionEvents", "tasks", "commitments", "journals", "learnerProfiles", "learningEvidence", "examQuestions", "examQuestionAttempts", "examQuestionMarkingRevisions", "learningSessions", "schedulerPlanRevisions", "learningTargets", "learningTargetLinks", "learningTargetPrerequisites", "assessments"].every((key) => Array.isArray(minimal[key])));
  eq("commitments defaults to empty", minimal.commitments, []);
  eq("journals defaults to empty", minimal.journals, []);
  eq("learnerProfiles defaults to empty", minimal.learnerProfiles, []);
  eq("learningEvidence defaults to empty", minimal.learningEvidence, []);
  eq("examQuestions default to empty", minimal.examQuestions, []);
  eq("examQuestionAttempts default to empty", minimal.examQuestionAttempts, []);
  eq("examQuestionMarkingRevisions default to empty", minimal.examQuestionMarkingRevisions, []);
  eq("learningSessions default to empty", minimal.learningSessions, []);
  eq("schedulerPlanRevisions default to empty", minimal.schedulerPlanRevisions, []);
  eq("learningTargets default to empty", minimal.learningTargets, []);
  eq("learningTargetLinks default to empty", minimal.learningTargetLinks, []);
  eq("learningTargetPrerequisites default to empty", minimal.learningTargetPrerequisites, []);
  eq("assessments default to empty", minimal.assessments, []);
  eq("topics default to empty", minimal.topics, []);
  eq("topic revision events default to empty", minimal.topicRevisionEvents, []);

  const withCommitments = assertCurrentDataset({
    schemaVersion: 18,
    commitments: [{ id: "c1", type: "commitment", title: "Biology recall" }]
  });
  eq("commitments are preserved", withCommitments.commitments.length, 1);
  const withJournal = assertCurrentDataset({ schemaVersion: 18, journals: [{ id: "j1", type: "journal", body: "A thought" }] });
  eq("journals are preserved", withJournal.journals.length, 1);
  const withLearningData = assertCurrentDataset({
    schemaVersion: 18,
    learnerProfiles: [{ id: "current", profile: { learningSpeedFactor: 1 } }],
    learningEvidence: [{ id: "attempt-1", target: { kind: "card", id: "card-1" } }]
  });
  eq("learner profile is preserved", withLearningData.learnerProfiles.length, 1);
  eq("learning evidence is preserved", withLearningData.learningEvidence.length, 1);
  const withExamData = assertCurrentDataset({
    schemaVersion: 18,
    examQuestions: [{ id: "q1", prompt: "Explain diffusion." }],
    examQuestionAttempts: [{ id: "attempt-q1", target: { kind: "exam-question", id: "q1" } }]
  });
  eq("exam questions are preserved", withExamData.examQuestions.length, 1);
  eq("exam question attempts are preserved", withExamData.examQuestionAttempts.length, 1);
  const withMarkingRevisions = assertCurrentDataset({ schemaVersion: 18, examQuestionMarkingRevisions: [{ id: "mark-revision-1", attemptId: "attempt-q1", awardedMarks: 4 }] });
  eq("exam question marking revisions are preserved", withMarkingRevisions.examQuestionMarkingRevisions.length, 1);
  const withSharedTargets = assertCurrentDataset({
    schemaVersion: 18,
    learningTargets: [{ id: "biology:osmosis", subjectId: "biology", kind: "concept", title: "Osmosis" }],
    learningTargetLinks: [{ id: "link-1", targetId: "biology:osmosis", practiceItem: { kind: "exam-question", id: "q1" } }],
    learningTargetPrerequisites: [{ id: "prerequisite-1", subjectId: "biology", prerequisiteTargetId: "biology:foundation", dependentTargetId: "biology:osmosis" }]
  });
  eq("learning targets are preserved", withSharedTargets.learningTargets.length, 1);
  eq("learning-target links are preserved", withSharedTargets.learningTargetLinks.length, 1);
  eq("learning-target prerequisites are preserved", withSharedTargets.learningTargetPrerequisites.length, 1);
  const withSchedulerRevisions = assertCurrentDataset({ schemaVersion: 18, schedulerPlanRevisions: [{ id: "revision-1", revisionNumber: 1 }] });
  eq("Scheduler plan revisions are preserved", withSchedulerRevisions.schedulerPlanRevisions.length, 1);
  const withAssessments = assertCurrentDataset({ schemaVersion: 18, assessments: [{ id: "assessment-1", assessmentDate: "2027-01-20" }] });
  const withTopics = assertCurrentDataset({ schemaVersion: 18, topics: [{ id: "topic-1", subjectId: "biology", title: "Membranes" }], topicRevisionEvents: [{ id: "revision-1", topicId: "topic-1", subjectId: "biology", occurredAt: 1 }] });
  eq("topics are preserved", withTopics.topics.length, 1);
  eq("topic revision events are preserved", withTopics.topicRevisionEvents.length, 1);
  eq("assessments are preserved", withAssessments.assessments.length, 1);

  throws("old schema 12 export is rejected", () => assertCurrentDataset({ schemaVersion: 13 }));
  throws("missing schema version is rejected", () => assertCurrentDataset({ nodes: [] }));
  throws("non-array commitments are rejected", () => assertCurrentDataset({ schemaVersion: 18, commitments: {} }));
  throws("non-array journals are rejected", () => assertCurrentDataset({ schemaVersion: 18, journals: {} }));
  throws("non-array learningEvidence is rejected", () => assertCurrentDataset({ schemaVersion: 18, learningEvidence: {} }));
  throws("non-array examQuestions is rejected", () => assertCurrentDataset({ schemaVersion: 18, examQuestions: {} }));
  throws("non-array examQuestionAttempts is rejected", () => assertCurrentDataset({ schemaVersion: 18, examQuestionAttempts: {} }));
  throws("non-array learningSessions are rejected", () => assertCurrentDataset({ schemaVersion: 18, learningSessions: {} }));
  throws("non-array learningTargets are rejected", () => assertCurrentDataset({ schemaVersion: 18, learningTargets: {} }));
  throws("non-array learningTargetLinks are rejected", () => assertCurrentDataset({ schemaVersion: 18, learningTargetLinks: {} }));
  throws("non-array learningTargetPrerequisites are rejected", () => assertCurrentDataset({ schemaVersion: 18, learningTargetPrerequisites: {} }));
  throws("non-array assessments are rejected", () => assertCurrentDataset({ schemaVersion: 18, assessments: {} }));
  throws("non-array topics are rejected", () => assertCurrentDataset({ schemaVersion: 18, topics: {} }));
  throws("non-array topic revision events are rejected", () => assertCurrentDataset({ schemaVersion: 18, topicRevisionEvents: {} }));
  throws("non-array schedulerPlanRevisions are rejected", () => assertCurrentDataset({ schemaVersion: 18, schedulerPlanRevisions: {} }));
  throws("non-object payload is rejected", () => assertCurrentDataset([]));

  return { passed, failed };
}
