// tests/run.mjs — Zero-dependency test runner.
// Runs the ExamData and tracker test suites and reports exact assertion counts.

import { run as runIdentity } from "./examdata/identity.mjs";
import { run as runBoundaries } from "./examdata/boundaries.mjs";
import { run as runDiscovery } from "./examdata/discovery.mjs";
import { run as runAcquisition } from "./examdata/acquisition.mjs";
import { run as runCourses } from "./examdata/courses.mjs";
import { run as runTrackerViewModel } from "./examdata/tracker-view-model.mjs";
import { run as runDecks } from "./decks.mjs";
import { run as runSubjects } from "./subjects.mjs";
import { run as runTasks } from "./tasks.mjs";
import { run as runCommitments } from "./commitments.mjs";
import { run as runPlan } from "./plan.mjs";
import { run as runSessionEta } from "./sessionEta.mjs";
import { run as runSchema } from "./schema.mjs";
import { run as runStudyItem } from "./studyItem.mjs";
import { run as runMemoryState } from "./memoryState.mjs";
import { run as runTags } from "./tags.mjs";
import { run as runTimer } from "./timer.mjs";
import { run as runJournal } from "./journal.mjs";
import { run as runJournalRepo } from "./journal-repo.test.mjs";
import { run as runJournalDesktopClient } from "./journal-desktop-client.test.mjs";
import { run as runTopics } from "./topics.mjs";
import { run as runTopicMaintenance } from "./topicMaintenance.mjs";
import { run as runScheduler } from "./scheduler.mjs";
import { run as runQuestions } from "./questions.mjs";
import { run as runAttempts } from "./attempts.mjs";
import { run as runCustomTests } from "./customTests.mjs";
import { run as runAttemptStats } from "./attemptStats.mjs";
import { run as runTrackerProgressModel } from "./trackerProgressModel.mjs";
import { run as runErrorLog } from "./errorLog.mjs";

async function main() {
  console.log("==================================================");
  console.log("  EXAMDATA & TRACKER HARNESS RUNNER");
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
    { name: "decks", fn: runDecks },
    { name: "subjects", fn: runSubjects },
    { name: "tasks", fn: runTasks },
    { name: "commitments", fn: runCommitments },
    { name: "plan", fn: runPlan },
    { name: "sessionEta", fn: runSessionEta },
    { name: "schema", fn: runSchema },
    { name: "studyItem", fn: runStudyItem },
    { name: "memoryState", fn: runMemoryState },
    { name: "tags", fn: runTags },
    { name: "timer", fn: runTimer },
    { name: "journal", fn: runJournal },
    { name: "journal-repo", fn: runJournalRepo },
    { name: "journal-desktop-client", fn: runJournalDesktopClient },
    { name: "topics", fn: runTopics },
    { name: "topicMaintenance", fn: runTopicMaintenance },
    { name: "scheduler", fn: runScheduler },
    { name: "questions", fn: runQuestions },
    { name: "attempts", fn: runAttempts },
    { name: "customTests", fn: runCustomTests },
    { name: "attemptStats", fn: runAttemptStats },
    { name: "trackerProgressModel", fn: runTrackerProgressModel },
    { name: "errorLog", fn: runErrorLog }
  ];

  for (const suite of suites) {
    try {
      const result = await suite.fn();
      totalPassed += result.passed || 0;
      totalFailed += result.failed || 0;
    } catch (err) {
      console.error(`\n[FAIL] Suite '${suite.name}' threw an unexpected error:`);
      console.error(err);
      totalFailed += 1;
    }
  }

  console.log("\n==================================================");
  console.log(`TOTAL RESULT: ${totalPassed} assertions PASSED, ${totalFailed} FAILED.`);
  console.log("==================================================");

  if (totalFailed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

main();
