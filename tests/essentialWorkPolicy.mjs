import assert from "node:assert/strict";
import {
  ESSENTIAL_WORK_POLICY_VERSION,
  parseDateOnly,
  classifyEssentialWorkCandidate,
  classifyEssentialWorkCandidates
} from "../src/tools/essentialWorkPolicy.js";
import { buildMixedLearningSessionPlan } from "../src/tools/mixedLearningSessionPolicy.js";
import { buildMemoryReviewCandidates } from "../src/tools/memoryCandidatePolicy.js";

const minute = 60_000;
const now = new Date(2026, 11, 16, 12, 0, 0).getTime();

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

export async function run() {
  check("date-only parser preserves early ISO years and rejects year zero/impossible dates", () => {
    assert.equal(parseDateOnly("0001-01-01"), "0001-01-01");
    assert.equal(parseDateOnly("0099-12-31"), "0099-12-31");
    assert.equal(parseDateOnly("0100-01-01"), "0100-01-01");
    assert.equal(parseDateOnly("0000-01-01"), null);
    assert.equal(parseDateOnly("2026-02-30"), null);
  });

  check("carried-forward obligations remain essential despite a discretionary override", () => {
    const result = classifyEssentialWorkCandidate({
      id: "unfinished",
      futureObligation: true,
      essentialOverride: "discretionary"
    }, { now });
    assert.equal(result.policyVersion, ESSENTIAL_WORK_POLICY_VERSION);
    assert.equal(result.essential, true);
    assert.equal(result.source, "carried-forward-obligation");
    assert.ok(result.reasonCodes.includes("unfinished-work"));
    assert.ok(result.reasons.some((reason) => /does not erase/.test(reason)));
  });

  check("high-importance Memory review becomes essential only when its review is due", () => {
    const result = classifyEssentialWorkCandidate({
      id: "important-memory",
      activity: "memory",
      importance: 5,
      dueAt: now - 2 * 86400000
    }, { now });
    assert.equal(result.essential, true);
    assert.equal(result.source, "high-importance-due-memory-review");
    assert.equal(result.importanceState, "high");
    assert.equal(result.memoryReviewDueState, "overdue");
  });

  check("a zero-valued Memory review timestamp with zero prior reviews is not overdue", () => {
    const result = classifyEssentialWorkCandidate({
      id: "zero-timestamp-new-memory",
      activity: "memory",
      importance: 5,
      dueAt: 0,
      reviewCount: 0
    }, { now });
    assert.equal(result.essential, false);
    assert.equal(result.memoryReviewDueState, "not-yet-reviewed");
  });

  check("a zero-valued Memory review timestamp with prior review evidence is overdue", () => {
    const result = classifyEssentialWorkCandidate({
      id: "zero-timestamp-reviewed-memory",
      activity: "memory",
      importance: 4,
      dueAt: 0,
      reviewCount: 1
    }, { now });
    assert.equal(result.essential, true);
    assert.equal(result.memoryReviewDueState, "overdue");
  });

  check("a zero-valued Memory timestamp without review history stays unknown", () => {
    const result = classifyEssentialWorkCandidate({
      id: "zero-timestamp-unknown-memory",
      activity: "memory",
      importance: 5,
      dueAt: 0
    }, { now });
    assert.equal(result.essential, false);
    assert.equal(result.memoryReviewDueState, "unknown");
  });

  check("canonical Memory state distinguishes new acquisition from previously reviewed due work", () => {
    const built = buildMemoryReviewCandidates({
      cards: [
        {
          id: "new-acquisition",
          priority: 5,
          meta: { nextReview: 0, reviewCount: 0 }
        },
        {
          id: "reviewed-overdue",
          priority: 5,
          meta: { nextReview: 0, reviewCount: 2 }
        }
      ],
      now
    });
    const newItem = built.candidates.find((candidate) => candidate.id === "new-acquisition");
    const reviewedItem = built.candidates.find((candidate) => candidate.id === "reviewed-overdue");
    assert.equal(newItem.decisionInputs.memoryStateSnapshot.reviewCount, 0);
    assert.equal(reviewedItem.decisionInputs.memoryStateSnapshot.reviewCount, 2);
    const newDecision = classifyEssentialWorkCandidate({ ...newItem, activity: "memory" }, { now });
    const reviewedDecision = classifyEssentialWorkCandidate({ ...reviewedItem, activity: "memory" }, { now });
    assert.equal(newDecision.essential, false);
    assert.equal(newDecision.memoryReviewDueState, "not-yet-reviewed");
    assert.equal(reviewedDecision.essential, true);
    assert.equal(reviewedDecision.memoryReviewDueState, "overdue");
  });

  check("ordinary due Memory review remains discretionary without high importance", () => {
    const result = classifyEssentialWorkCandidate({
      id: "ordinary-review",
      activity: "memory",
      importance: 3,
      dueAt: now - 86400000
    }, { now });
    assert.equal(result.essential, false);
    assert.equal(result.source, "no-confirmed-essential-signal");
    assert.ok(result.reasons.some((reason) => /does not make an item essential/.test(reason)));
  });

  check("high importance combined with a confirmed urgent deadline is essential", () => {
    const result = classifyEssentialWorkCandidate({
      id: "assessment-today",
      importance: 4,
      assessmentDate: "2026-12-16",
      assessmentDateEvidence: {
        confirmed: true,
        sourceType: "learner-confirmed",
        sourceId: "assessment:biology-mock"
      }
    }, { now });
    assert.equal(result.essential, true);
    assert.equal(result.source, "high-importance-urgent-deadline");
    assert.equal(result.deadlineState, "today");
    assert.equal(result.deadlineSource, "assessmentDate");
    assert.deepEqual(result.deadlineEvidence, {
      confirmed: true,
      sourceType: "learner-confirmed",
      sourceId: "assessment:biology-mock"
    });
  });

  check("an unverified assessment date cannot be treated as a confirmed deadline", () => {
    const result = classifyEssentialWorkCandidate({
      id: "unverified-assessment",
      importance: 5,
      assessmentDate: "2026-12-16"
    }, { now });
    assert.equal(result.essential, false);
    assert.equal(result.deadlineState, "unknown");
    assert.equal(result.deadlineSource, null);
    assert.equal(result.deadlineEvidence, null);
  });

  check("assessment dates require a valid date-only value and explicit provenance", () => {
    for (const assessmentDate of ["2026-02-30", "2026-12-16T09:00:00Z", 1797422400000]) {
      const result = classifyEssentialWorkCandidate({
        id: "invalid-assessment-" + String(assessmentDate),
        importance: 5,
        assessmentDate,
        assessmentDateEvidence: {
          confirmed: true,
          sourceType: "official",
          sourceId: "exam-board:timetable"
        }
      }, { now });
      assert.equal(result.essential, false);
      assert.equal(result.deadlineState, "unknown");
    }
  });

  check("future deadlines do not promote work into today's essential floor", () => {
    const result = classifyEssentialWorkCandidate({
      id: "assessment-future",
      importance: 5,
      deadlineDate: "2026-12-20"
    }, { now });
    assert.equal(result.essential, false);
    assert.equal(result.deadlineState, "upcoming");
  });

  check("high importance without a confirmed date remains discretionary and date-unknown", () => {
    const result = classifyEssentialWorkCandidate({
      id: "undated-high",
      importance: 5
    }, { now });
    assert.equal(result.essential, false);
    assert.equal(result.importanceState, "high");
    assert.equal(result.deadlineState, "unknown");
    assert.ok(result.reasons.some((reason) => /date remains unknown/.test(reason)));
  });

  check("missing importance and deadline remain unknown instead of being inferred", () => {
    const result = classifyEssentialWorkCandidate({ id: "unknown-signals" }, { now });
    assert.equal(result.essential, false);
    assert.equal(result.importanceState, "unknown");
    assert.equal(result.deadlineState, "unknown");
    assert.equal(result.importanceValue, null);
    assert.equal(result.deadlineValue, null);
  });

  check("an exam-question review date is not mistaken for an assessment deadline", () => {
    const result = classifyEssentialWorkCandidate({
      id: "exam-review",
      activity: "exam-question",
      importance: 5,
      dueAt: now - 86400000
    }, { now });
    assert.equal(result.essential, false);
    assert.equal(result.memoryReviewDueState, "not-applicable");
    assert.equal(result.deadlineState, "unknown");
  });

  check("learner overrides explicitly promote or retain discretionary work", () => {
    const promoted = classifyEssentialWorkCandidate({
      id: "learner-promoted",
      essentialOverride: "essential"
    }, { now });
    const kept = classifyEssentialWorkCandidate({
      id: "learner-kept-discretionary",
      futureObligation: false,
      essentialOverride: "discretionary",
      importance: 5,
      assessmentDate: "2026-12-16",
      assessmentDateEvidence: {
        confirmed: true,
        sourceType: "official",
        sourceId: "exam-board:timetable-2027"
      }
    }, { now });
    assert.equal(promoted.essential, true);
    assert.equal(promoted.source, "learner-override");
    assert.equal(kept.essential, false);
    assert.equal(kept.source, "learner-override");
    assert.throws(() => classifyEssentialWorkCandidate({
      id: "invalid-override",
      essentialOverride: "maybe"
    }, { now }), /essentialOverride must be/);
  });

  check("classification is deterministic, preserves input and returns explicit aggregate counts", () => {
    const candidates = [
      { id: "b", activity: "memory", importance: 5, dueAt: now - minute },
      { id: "a", futureObligation: true },
      { id: "c", activity: "memory", importance: 2, dueAt: now - minute }
    ];
    const before = JSON.stringify(candidates);
    const first = classifyEssentialWorkCandidates(candidates, { now });
    const second = classifyEssentialWorkCandidates(candidates.slice().reverse(), { now });
    const firstById = first.policy.decisions.slice().sort((a, b) => a.candidateId.localeCompare(b.candidateId));
    const secondById = second.policy.decisions.slice().sort((a, b) => a.candidateId.localeCompare(b.candidateId));
    assert.deepEqual(firstById, secondById);
    assert.equal(JSON.stringify(candidates), before);
    assert.equal(first.policy.counts.essential, 2);
    assert.equal(first.policy.counts.discretionary, 1);
    assert.equal(first.policy.counts.carriedForward, 1);
  });

  check("essential classification controls the real mixed-planner packing boundary", () => {
    const plan = buildMixedLearningSessionPlan({
      memoryCandidates: [
        {
          id: "high-importance-due",
          kind: "flashcard",
          estimatedDurationMs: 5 * minute,
          priorityScore: 1,
          importance: 5,
          dueAt: now - 2 * 86400000
        },
        {
          id: "ordinary-due",
          kind: "flashcard",
          estimatedDurationMs: 5 * minute,
          priorityScore: 100,
          importance: 3,
          dueAt: now - 2 * 86400000
        }
      ],
      selfReportedAvailableMs: 5 * minute,
      sessionTargetMs: 5 * minute,
      now
    });
    assert.equal(plan.essentialWorkPolicy.policyVersion, ESSENTIAL_WORK_POLICY_VERSION);
    assert.equal(plan.essentialWorkPolicy.counts.essential, 1);
    assert.equal(plan.essentialWorkPolicy.counts.discretionary, 1);
    const scheduled = plan.sessions.flatMap((session) => session.items);
    assert.deepEqual(scheduled.map((item) => item.id), ["memory:high-importance-due"]);
    assert.equal(scheduled[0].essential, true);
    assert.equal(
      scheduled[0].decisionInputs.essentialWorkClassification.source,
      "high-importance-due-memory-review"
    );
    assert.equal(plan.deferred.length, 1);
    assert.equal(plan.deferred[0].id, "memory:ordinary-due");
    assert.equal(plan.deferred[0].essential, false);
    assert.equal(plan.candidateCounts.essential, 1);
    assert.equal(plan.candidateCounts.discretionary, 1);
  });

  check("essential demand beyond hard availability remains an explicit unmet conflict", () => {
    const plan = buildMixedLearningSessionPlan({
      memoryCandidates: [
        {
          id: "essential-a",
          kind: "flashcard",
          estimatedDurationMs: 4 * minute,
          importance: 5,
          dueAt: now - minute
        },
        {
          id: "essential-b",
          kind: "flashcard",
          estimatedDurationMs: 4 * minute,
          importance: 4,
          dueAt: now - minute
        }
      ],
      selfReportedAvailableMs: 5 * minute,
      sessionTargetMs: 5 * minute,
      now
    });
    assert.equal(plan.essentialWorkPolicy.counts.essential, 2);
    assert.equal(plan.workloadEnvelope.hardAvailableMs, 5 * minute);
    assert.equal(plan.workloadEnvelope.essentialDemandMs, 8 * minute);
    assert.equal(plan.workloadEnvelope.essentialFloorMs, 5 * minute);
    assert.equal(plan.workloadEnvelope.unmetEssentialMs, 3 * minute);
    assert.equal(plan.deferred.length, 1);
    assert.equal(plan.deferred[0].essential, true);
    assert.equal(plan.deferred[0].reason, "daily-study-budget-exhausted");
  });

  check("essential work without a duration stays visible and is counted as unestimated-essential", () => {
    const plan = buildMixedLearningSessionPlan({
      memoryCandidates: [
        {
          id: "essential-unestimated",
          kind: "analysis",
          importance: 5,
          dueAt: 0,
          reviewCount: 1
        }
      ],
      selfReportedAvailableMs: 10 * minute,
      sessionTargetMs: 5 * minute,
      now
    });
    assert.equal(plan.essentialWorkPolicy.counts.essential, 1);
    assert.equal(plan.unestimated.length, 1);
    assert.equal(plan.unestimated[0].essential, true);
    assert.equal(
      plan.unestimated[0].decisionInputs.essentialWorkClassification.source,
      "high-importance-due-memory-review"
    );
    assert.equal(plan.workloadEnvelope.unestimatedEssentialCount, 1);
    assert.deepEqual(plan.workloadEnvelope.unestimatedEssentialIds, ["memory:essential-unestimated"]);
  });

  check("deadline urgency uses the Scheduler's configured time zone rather than the browser's zone", () => {
    const boundaryNow = Date.parse("2026-12-20T00:30:00Z");
    const deadlineAt = Date.parse("2026-12-20T08:00:00Z");
    const candidate = {
      id: "timezone-boundary-assessment",
      importance: 5,
      deadlineAt
    };
    const utc = classifyEssentialWorkCandidate(candidate, {
      now: boundaryNow,
      timeZone: "UTC"
    });
    const losAngeles = classifyEssentialWorkCandidate(candidate, {
      now: boundaryNow,
      timeZone: "America/Los_Angeles"
    });
    assert.equal(utc.deadlineState, "today");
    assert.equal(utc.essential, true);
    assert.equal(losAngeles.deadlineState, "upcoming");
    assert.equal(losAngeles.essential, false);
  });

  check("mixed workload planning passes its explicit time zone into essential classification", () => {
    const boundaryNow = Date.parse("2026-12-20T00:30:00Z");
    const plan = buildMixedLearningSessionPlan({
      memoryCandidates: [{
        id: "timezone-boundary-memory",
        kind: "flashcard",
        estimatedDurationMs: minute,
        importance: 5,
        deadlineAt: Date.parse("2026-12-20T08:00:00Z")
      }],
      selfReportedAvailableMs: 10 * minute,
      sessionTargetMs: 5 * minute,
      now: boundaryNow,
      timeZone: "America/Los_Angeles"
    });
    assert.equal(plan.essentialWorkPolicy.decisions[0].deadlineState, "upcoming");
    assert.equal(plan.essentialWorkPolicy.decisions[0].essential, false);
  });

  console.log("\nEssential work policy tests: " + passed + " passed, " + failed + " failed.");
  return { passed, failed };
}
