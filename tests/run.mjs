// tests/run.mjs — Zero-dependency test runner.
// Runs ExamData, Tracker, Memory and learning-allocation policy suites.

import { run as runIdentity } from "./examdata/identity.mjs";
import { run as runBoundaries } from "./examdata/boundaries.mjs";
import { run as runDiscovery } from "./examdata/discovery.mjs";
import { run as runAcquisition } from "./examdata/acquisition.mjs";
import { run as runCourses } from "./examdata/courses.mjs";
import { run as runTrackerViewModel } from "./examdata/tracker-view-model.mjs";
import { run as runExamQuestionTrackerAnalytics } from "./examQuestionTrackerAnalytics.mjs";
import { run as runDecks } from "./decks.mjs";
import { run as runSubjects } from "./subjects.mjs";
import { run as runTasks } from "./tasks.mjs";
import { run as runTaskChecklistModel } from "./taskChecklistModel.mjs";
import { run as runTaskEffortPolicy } from "./taskEffortPolicy.mjs";
import { run as runCommitments } from "./commitments.mjs";
import { run as runPlan } from "./plan.mjs";
import { run as runSessionEta } from "./sessionEta.mjs";
import { run as runSchema } from "./schema.mjs";
import { run as runAssessmentModel } from "./assessmentModel.mjs";
import { run as runAssessmentPriorityPolicy } from "./assessmentPriorityPolicy.mjs";
import { run as runAssessmentPrioritySimulation } from "./assessmentPrioritySimulation.mjs";
import { run as runStudyItem } from "./studyItem.mjs";
import { run as runTopicModel } from "./topicModel.mjs";
import { run as runTopicRevisionPolicy } from "./topicRevisionPolicy.mjs";
import { run as runLearningTargetModel } from "./learningTargetModel.mjs";
import { run as runLearningTargetEvidence } from "./learningTargetEvidence.mjs";
import { run as runLearningTargetPriorityPolicy } from "./learningTargetPriorityPolicy.mjs";
import { run as runLearningTargetPrioritySimulation } from "./learningTargetPrioritySimulation.mjs";
import { run as runLearningTargetLifecyclePolicy } from "./learningTargetLifecyclePolicy.mjs";
import { run as runLearningTargetPrerequisitePolicy } from "./learningTargetPrerequisitePolicy.mjs";
import { run as runLearningTargetPrerequisiteEligibility } from "./learningTargetPrerequisiteEligibility.mjs";
import { run as runLearningTargetObligationPolicy } from "./learningTargetObligationPolicy.mjs";
import { run as runDailyWorkloadEnvelope } from "./dailyWorkloadEnvelopePolicy.mjs";
import { run as runDailyWorkloadScenarioMatrix } from "./dailyWorkloadScenarioMatrix.mjs";
import { run as runDailyWorkloadSelectionPolicy } from "./dailyWorkloadSelectionPolicy.mjs";
import { run as runTodoEssentialWorkloadPolicy } from "./todoEssentialWorkloadPolicy.mjs";
import { run as runSchedulerTodoFinishPolicy } from "./schedulerTodoFinishPolicy.mjs";
import { run as runTaskSuggestionResponseModel } from "./taskSuggestionResponseModel.mjs";
import { run as runCommitmentWorkloadPolicy } from "./commitmentWorkloadPolicy.mjs";
import { run as runSchedulerAvailabilityPolicy } from "./schedulerAvailabilityPolicy.mjs";
import { run as runSchedulerSessionPlacementPolicy } from "./schedulerSessionPlacementPolicy.mjs";
import { run as runSchedulerHorizonPlanningPolicy } from "./schedulerHorizonPlanningPolicy.mjs";
import { run as runSchedulerPlanRevisionManifest } from "./schedulerPlanRevisionManifest.test.mjs";
import { run as runSchedulerRevisionReservationPolicy } from "./schedulerRevisionReservationPolicy.mjs";
import { run as runSchedulerReplanTriggerPolicy } from "./schedulerReplanTriggerPolicy.mjs";
import { run as runSchedulerSourceWatermarkPolicy } from "./schedulerSourceWatermarkPolicy.mjs";
import { run as runSchedulerSourceWatermarkMateriality } from "./schedulerSourceWatermarkMateriality.mjs";
import { run as runSchedulerRevisionDiffPolicy } from "./schedulerRevisionDiffPolicy.mjs";
import { run as runSchedulerHorizonScenarioMatrix } from "./schedulerHorizonScenarioMatrix.mjs";
import { run as runEssentialWorkPolicy } from "./essentialWorkPolicy.mjs";
import { run as runMemoryState } from "./memoryState.mjs";
import { run as runMemoryPolicy } from "./memoryPolicy.mjs";
import { run as runMemoryQueueScopePolicy } from "./memoryQueueScopePolicy.mjs";
import { run as runLearnerProfilePolicy } from "./learnerProfilePolicy.mjs";
import { run as runSessionProgressPolicy } from "./sessionProgressPolicy.mjs";
import { run as runLearningEvidence } from "./learningEvidence.mjs";
import { run as runExamQuestionEvidence } from "./examQuestionEvidence.mjs";
import { run as runExamQuestionMarkingRevision } from "./examQuestionMarkingRevision.mjs";
import { run as runExamQuestionModel } from "./examQuestionModel.mjs";
import { run as runExamQuestionSelectionPolicy } from "./examQuestionSelectionPolicy.mjs";
import { run as runAttemptTimingPolicy } from "./attemptTimingPolicy.mjs";
import { run as runSessionRepairPolicy } from "./sessionRepairPolicy.mjs";
import { run as runMicroSessionPolicy } from "./microSessionPolicy.mjs";
import { run as runMemoryCandidatePolicy } from "./memoryCandidatePolicy.mjs";
import { run as runMixedLearningSessionPolicy } from "./mixedLearningSessionPolicy.mjs";
import { run as runMixedLearningPriorityScenarioMatrix } from "./mixedLearningPriorityScenarioMatrix.mjs";
import { run as runMixedLearningPriorityAblation } from "./mixedLearningPriorityAblation.mjs";
import { run as runLearningSessionLifecycle } from "./learningSessionLifecycle.mjs";
import { run as runSchedulerSourceAdapter } from "./schedulerSourceAdapter.mjs";
import { run as runLearningAllocationSimulation } from "./learningAllocationSimulation.mjs";
import { run as runRetentionCalibrationPolicy } from "./retentionCalibrationPolicy.mjs";
import { run as runRetentionPredictionModel } from "./retentionPredictionModel.mjs";
import { runRetentionPredictionBenchmark } from "./retentionPredictionBenchmark.mjs";
import { run as runRetentionCalibrationHistory } from "./retentionCalibrationHistory.mjs";
import { run as runRetentionSessionAdapter } from "./retentionSessionAdapter.mjs";
import { run as runTags } from "./tags.mjs";
import { run as runTimer } from "./timer.mjs";
import { run as runJournal } from "./journal.mjs";
import { run as runOnboarding } from "./onboarding.mjs";
import { run as runSystemMessages } from "./systemMessages.mjs";

async function main() {
  console.log("==================================================");
  console.log("  EXAMDATA & LEARNING POLICY HARNESS");
  console.log("==================================================\n");

  let totalPassed = 0;
  let totalFailed = 0;

  const suites = [
    { name: "identity", fn: runIdentity },
    { name: "boundaries", fn: runBoundaries },
    { name: "discovery", fn: runDiscovery },
    { name: "acquisition", fn: runAcquisition },
    { name: "courses", fn: runCourses },
    { name: "tracker-view-model", fn: runTrackerViewModel },
    { name: "examQuestionTrackerAnalytics", fn: runExamQuestionTrackerAnalytics },
    { name: "decks", fn: runDecks },
    { name: "subjects", fn: runSubjects },
    { name: "tasks", fn: runTasks },
    { name: "taskChecklistModel", fn: runTaskChecklistModel },
    { name: "taskEffortPolicy", fn: runTaskEffortPolicy },
    { name: "commitments", fn: runCommitments },
    { name: "plan", fn: runPlan },
    { name: "sessionEta", fn: runSessionEta },
    { name: "schema", fn: runSchema },
    { name: "assessmentModel", fn: runAssessmentModel },
    { name: "assessmentPriorityPolicy", fn: runAssessmentPriorityPolicy },
    { name: "assessmentPrioritySimulation", fn: runAssessmentPrioritySimulation },
    { name: "studyItem", fn: runStudyItem },
    { name: "topicModel", fn: runTopicModel },
    { name: "topicRevisionPolicy", fn: runTopicRevisionPolicy },
    { name: "learningTargetModel", fn: runLearningTargetModel },
    { name: "learningTargetEvidence", fn: runLearningTargetEvidence },
    { name: "learningTargetPriorityPolicy", fn: runLearningTargetPriorityPolicy },
    { name: "learningTargetPrioritySimulation", fn: runLearningTargetPrioritySimulation },
    { name: "learningTargetLifecyclePolicy", fn: runLearningTargetLifecyclePolicy },
    { name: "learningTargetPrerequisitePolicy", fn: runLearningTargetPrerequisitePolicy },
    { name: "learningTargetPrerequisiteEligibility", fn: runLearningTargetPrerequisiteEligibility },
    { name: "learningTargetObligationPolicy", fn: runLearningTargetObligationPolicy },
    { name: "dailyWorkloadEnvelope", fn: runDailyWorkloadEnvelope },
    { name: "dailyWorkloadScenarioMatrix", fn: runDailyWorkloadScenarioMatrix },
    { name: "dailyWorkloadSelectionPolicy", fn: runDailyWorkloadSelectionPolicy },
    { name: "todoEssentialWorkloadPolicy", fn: runTodoEssentialWorkloadPolicy },
    { name: "schedulerTodoFinishPolicy", fn: runSchedulerTodoFinishPolicy },
    { name: "taskSuggestionResponseModel", fn: runTaskSuggestionResponseModel },
    { name: "commitmentWorkloadPolicy", fn: runCommitmentWorkloadPolicy },
    { name: "schedulerAvailabilityPolicy", fn: runSchedulerAvailabilityPolicy },
    { name: "schedulerSessionPlacementPolicy", fn: runSchedulerSessionPlacementPolicy },
    { name: "schedulerHorizonPlanningPolicy", fn: runSchedulerHorizonPlanningPolicy },
    { name: "schedulerPlanRevisionManifest", fn: runSchedulerPlanRevisionManifest },
    { name: "schedulerRevisionReservationPolicy", fn: runSchedulerRevisionReservationPolicy },
    { name: "schedulerReplanTriggerPolicy", fn: runSchedulerReplanTriggerPolicy },
    { name: "schedulerSourceWatermarkPolicy", fn: runSchedulerSourceWatermarkPolicy },
    { name: "schedulerSourceWatermarkMateriality", fn: runSchedulerSourceWatermarkMateriality },
    { name: "schedulerRevisionDiffPolicy", fn: runSchedulerRevisionDiffPolicy },
    { name: "schedulerHorizonScenarioMatrix", fn: runSchedulerHorizonScenarioMatrix },
    { name: "essentialWorkPolicy", fn: runEssentialWorkPolicy },
    { name: "memoryState", fn: runMemoryState },
    { name: "memoryPolicy", fn: runMemoryPolicy },
    { name: "memoryQueueScopePolicy", fn: runMemoryQueueScopePolicy },
    { name: "learnerProfilePolicy", fn: runLearnerProfilePolicy },
    { name: "sessionProgressPolicy", fn: runSessionProgressPolicy },
    { name: "learningEvidence", fn: runLearningEvidence },
    { name: "examQuestionEvidence", fn: runExamQuestionEvidence },
    { name: "examQuestionMarkingRevision", fn: runExamQuestionMarkingRevision },
    { name: "examQuestionModel", fn: runExamQuestionModel },
    { name: "examQuestionSelectionPolicy", fn: runExamQuestionSelectionPolicy },
    { name: "attemptTimingPolicy", fn: runAttemptTimingPolicy },
    { name: "sessionRepairPolicy", fn: runSessionRepairPolicy },
    { name: "microSessionPolicy", fn: runMicroSessionPolicy },
    { name: "memoryCandidatePolicy", fn: runMemoryCandidatePolicy },
    { name: "mixedLearningSessionPolicy", fn: runMixedLearningSessionPolicy },
    { name: "mixedLearningPriorityScenarioMatrix", fn: runMixedLearningPriorityScenarioMatrix },
    { name: "mixedLearningPriorityAblation", fn: runMixedLearningPriorityAblation },
    { name: "learningSessionLifecycle", fn: runLearningSessionLifecycle },
    { name: "schedulerSourceAdapter", fn: runSchedulerSourceAdapter },
    { name: "learningAllocationSimulation", fn: runLearningAllocationSimulation },
    { name: "retentionCalibrationPolicy", fn: runRetentionCalibrationPolicy },
    { name: "retentionPredictionModel", fn: runRetentionPredictionModel },
    { name: "retentionPredictionBenchmark", fn: runRetentionPredictionBenchmark },
    { name: "retentionCalibrationHistory", fn: runRetentionCalibrationHistory },
    { name: "retentionSessionAdapter", fn: runRetentionSessionAdapter },
    { name: "tags", fn: runTags },
    { name: "timer", fn: runTimer },
    { name: "journal", fn: runJournal },
    { name: "onboarding", fn: runOnboarding },
    { name: "systemMessages", fn: runSystemMessages }
  ];

  for (const suite of suites) {
    try {
      const result = await suite.fn();
      totalPassed += result.passed || 0;
      totalFailed += result.failed || 0;
    } catch (err) {
      console.error("\n[FAIL] Suite '" + suite.name + "' threw an unexpected error:");
      console.error(err);
      totalFailed += 1;
    }
  }

  console.log("\n==================================================");
  console.log("TOTAL RESULT: " + totalPassed + " assertions PASSED, " + totalFailed + " FAILED.");
  console.log("==================================================");

  if (totalFailed > 0) process.exit(1);
  else process.exit(0);
}

main();
