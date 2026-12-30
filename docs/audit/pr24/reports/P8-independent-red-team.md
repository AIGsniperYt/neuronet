# P8 — Independent red-team review

**Agent:** P8 — Independent red-team reviewer  
**Source SHA inspected:** `094214941db94d7a61c83104617d78cf279b15f0`  
**Current main SHA inspected:** `94073ec0d82ebee50da175dda1c016df60bdce73`  
**Date:** 2026-12-30

## Executive finding

All seven lane submissions are present as open PRs #101–#107, each targeting `audit/pr24-distillation` and each changing one report file. None is merged at the time of this review; their report content was read from the respective PR head branches. The pinned source commit exists and current `main` still resolves to the SHA used by all seven reports.

The lane reports are generally evidence-led and unusually careful about distinguishing live call paths from test-only helpers, learner self-report from verified performance, and product concepts from implementation code. Their main conclusions are directionally consistent: preserve selected evidence, Topic, assessment, Scheduler and persistence constraints as product knowledge; do not port PR #24's implementation; retain the stronger current-main Tasks/custom-test/navigation foundations; defer speculative learner-profile and retention-prediction machinery.

This pass found several corrections the coordinator should make before treating the reports as reconciled. P5 understates the actual Scheduler runtime wiring for essential-work classification and Todo suggestion-response history. P4 identifies a real unsafe comparator, but its executive wording makes the defect sound reachable for ordinary future obligations even though the supported session lifecycle creates unique item IDs and at most one obligation per item. P7 overlooks one concrete production system-message trigger. P3's part-only Topic omission in Tracker analytics is independently confirmed. The coordination ledger itself is stale and currently contradicts the seven submitted PRs.

No finding below recommends transferring PR #24 implementation code. Recommendations concern only the accuracy and scope of the extracted product knowledge.

## Scope and independent checks

- Read the audit `README.md`, `COORDINATION.md`, `REPORT-TEMPLATE.md`, and all seven packet definitions on `audit/pr24-distillation`.
- Read reports P1–P7 from the head branches of PRs [#101](https://github.com/AIGsniperYt/neuronet/pull/101), [#102](https://github.com/AIGsniperYt/neuronet/pull/102), [#103](https://github.com/AIGsniperYt/neuronet/pull/103), [#104](https://github.com/AIGsniperYt/neuronet/pull/104), [#105](https://github.com/AIGsniperYt/neuronet/pull/105), [#106](https://github.com/AIGsniperYt/neuronet/pull/106), and [#107](https://github.com/AIGsniperYt/neuronet/pull/107).
- Independently fetched the pinned source files and current-main equivalents for the challenged claims below.
- Confirmed the repository's current `main` branch SHA is `94073ec0d82ebee50da175dda1c016df60bdce73`; confirmed the pinned source commit `094214941db94d7a61c83104617d78cf279b15f0` exists.
- Static source review only. I did not run the app, execute the test suites, conduct a live cloud round-trip, or benchmark learner outcomes.

## Findings

### F1 — Coordination ledger and README status are stale

- **Original claim / location:** `docs/audit/pr24/COORDINATION.md` lists P1–P7 as `Unassigned / NOT STARTED`, with no report PRs. `docs/audit/pr24/README.md` says, “No agent has been dispatched by this repository setup.”
- **Independent evidence:** PRs #101–#107 are all open, each has a distinct P1–P7 report path, each changes one file, and each targets `audit/pr24-distillation`. The seven report contents are available from their respective head branches.
- **Classification:** **CONTRADICTED**.
- **Correction:** Update the ledger to record all seven packets as **SUBMITTED**, with their PR numbers and report paths. Do not mark them accepted merely because the PRs are open; the README correctly says that open/merged status alone is not acceptance. Remove or qualify the stale “No agent has been dispatched” status note.
- **Why it matters:** The ledger is the coordination source of truth. Leaving all lanes as NOT STARTED makes the audit appear incomplete and can cause duplicate dispatch or missed reconciliation.

### F2 — P5 understates runtime wiring for essential-work classification

- **Original claim / location:** P5 report, F5 (“Essential-work classification distinguishes obligation from timed placement”), says the pure policy modules exist but their complete consumer-to-Scheduler runtime call path was not established, and therefore classifies the runtime as incomplete or uncertain.
- **Independent evidence:** The pinned `src/tools/mixedLearningSessionPolicy.js:14-16` imports `classifyEssentialWorkCandidates`, `projectTodoEssentialWorkCandidates`, and `projectCommitmentWorkload`. At lines 447–455 it calls the Todo and Commitment projections, combines their unestimated candidates with learning candidates, and passes the combined set to essential-work classification. At lines 520–533 it returns the policy versions, workload signals and classification. The pinned `src/tools/schedulerTool.js` calls `buildMixedLearningSessionPlan` with `todoTasks` and `commitmentOccurrences` during plan construction (the planning path described in P4, around lines 2773–2806).
- **Classification:** **CONTRADICTED** on runtime uncertainty; the policy is consumed by the Scheduler plan path.
- **Correction:** Change the runtime status to **live and wired**. Keep the separate caveat that the chosen essential-work rules and their learner-visible consequences need worked scenarios and owner calibration. Runtime wiring is not proof that the classification is desirable.
- **Why it matters:** Treating a wired workload policy as detached helper code understates the actual product surface and obscures which Scheduler decisions consume the Task/Commitment records.

### F3 — P5 misses the live Scheduler suggestion-response UI and event-writing path

- **Original claim / location:** P5 report, F6 (“Suggestion-response history adds cooldown and fairness inputs”), says the Tasks UI does not expose opened/deferred/dismissed response controls and that the full Scheduler consumer and event-writing call path were not verified.
- **Independent evidence:** In the pinned `src/tools/schedulerTool.js`, `recordTodoSuggestionResponse` at lines 577–613 builds an event, appends it with `appendTaskSuggestionResponseEvent`, persists the updated canonical Task through `addTask`, and refreshes Scheduler task state. The plan builder calls `buildSchedulerTodoFinishSuggestions` at lines 3049–3061. The Scheduler click handler at lines 3866–3885 handles `open-todo-task`, `defer-todo-task`, and `dismiss-todo-task`, records the corresponding event, and then opens the Task or reports the deferral/dismissal.
- **Classification:** **CONTRADICTED** on the missing Scheduler consumer/event path; **PARTIALLY SUPPORTED** only if the statement is narrowly limited to the Tasks tool itself not owning those controls.
- **Correction:** Describe the response controls as Scheduler UI, not Tasks UI. Mark the response history as live and wired in the source Scheduler. P5's product-value caution can remain: whether durable response history is worth keeping is a separate owner decision, and “opened” means the learner deliberately clicked the suggestion's open action, not merely navigated to a Task elsewhere.
- **Why it matters:** The current report risks rejecting or deferring a feature on the basis of an incorrect runtime-completeness assessment.

### F4 — P4's watermark comparator defect is real but its stated reachability is overstated

- **Original claim / location:** P4 report, executive finding and F6 (“Source-watermark projection contains a concrete future-obligation crash”), characterise future obligations as capable of making watermark projection throw.
- **Independent evidence:** Pinned `src/tools/schedulerSourceWatermarkPolicy.js:82-94` maps obligations into objects containing `itemId`, `activity`, and `reasonCode`, then sorts by `itemId`, `obligationId`, and `reasonCode`. No `obligationId` is created, so the second comparator term will throw if two projected obligations have equal `itemId`. However, pinned `src/tools/learningSessionLifecycle.js:42-49` rejects duplicate session item IDs when a session is created. `stopLearningSession` (lines 452–496) appends at most one future obligation for each item, and a stopped session is terminal. Thus ordinary sessions produced by the supported lifecycle have unique obligation item IDs.
- **Classification:** **PARTIALLY SUPPORTED**.
- **Correction:** Keep the comparator defect as a defensive-integrity finding, but narrow its impact: it is reachable for duplicate/malformed future-obligation records, not for every ordinary non-empty future-obligation list generated by the normal session lifecycle. The lifecycle's `assertSession` checks that the obligations field is an array but does not independently validate uniqueness, so malformed or externally altered persisted data remains a plausible failure case. Recommend a total comparator and an explicit duplicate-obligation test in the independent implementation; do not describe this as an observed runtime crash.
- **Why it matters:** The source defect should not be discarded, but its severity and likely frequency must not be inflated.

### F5 — P3 correctly identifies the part-only Topic omission in Tracker analytics

- **Original claim / location:** P3 report, F4, says source Tracker topic aggregation reads only `question.context.topicIds` and omits Topic IDs attached solely to question parts.
- **Independent evidence:** Pinned `src/tools/examQuestionModel.js:58-61` normalizes `part.topicIds`; pinned `src/tools/examQuestionTrackerAnalytics.js:219-222` builds each question's Tracker `topicIds` exclusively from `question.context.topicIds`. Current main's `src/tools/customTestModel.js:7-15` exports `questionTopicIds`, which unions question-level and part-level Topic IDs, and current `src/tools/attemptStatsModel.js` uses that helper when grouping topic coverage.
- **Classification:** **CONFIRMED**.
- **Correction:** Retain P3's finding. In the owner-facing extraction, make the requirement explicit: any question-level Topic projection used for Tracker coverage must include both question-level and part-level associations, deduplicate them, and ignore dangling IDs when resolving canonical Topics. This is a data-attribution requirement, not a reason to copy the source analytics implementation.
- **Why it matters:** A question bank can correctly use part-level Topic links for selection while silently under-reporting those same links in analytics. That breaks consistency between what the learner practises and what Tracker says they have covered.

### F6 — P7 overlooks one concrete production system-message trigger

- **Original claim / location:** P7 report, F4 and “Missing, misleading or unproven claims”, says the source shell imports the system-message controller but that a complete, useful set of production triggers and user-visible outcomes was not established; trigger coverage is treated as unverified.
- **Independent evidence:** Pinned `src/main.js:3560-3600` constructs `createSystemMessages`, listens for `neuronet-tool-changed`, and publishes a workspace-scoped, non-blocking “Start with a topic” message when Scheduler opens and the selected subject/workspace has no active Topics. It includes a direct action to reach the Topic panel and a 24-hour cooldown.
- **Classification:** **PARTIALLY SUPPORTED**.
- **Correction:** Record this one verified production trigger and its narrow condition. Keep P7's wider conclusion: this is not evidence of a broad, validated guidance programme, measured learner benefit, or multiple useful triggers. The controller's policy surface remains much larger than the one trigger established here.
- **Why it matters:** The distinction is between “one concrete trigger exists” and “the overall guidance engine is proven useful”; the report should not collapse those into a binary wired/unwired judgement.

### F7 — P6's IndexedDB and export-version compatibility warning is confirmed

- **Original claim / location:** P6 report, F6, says source DB version 33 / export schema 20 versus current main DB version 28 / schema 18 creates a branch-switch compatibility hazard.
- **Independent evidence:** Pinned source `src/db.js` declares `DB_VERSION = 33`; current main `src/db.js` declares `DB_VERSION = 28`. Pinned source `src/schema.js` declares `SCHEMA_VERSION = 20`; current main `src/schema.js` declares `SCHEMA_VERSION = 18`. Both builds use the same `neuronet` / `neuronet-account-…` database naming convention. IndexedDB cannot satisfy a request to open an existing database at a lower version; it raises `VersionError`. Both export validators also reject a schema version other than their exact expected version.
- **Classification:** **CONFIRMED**.
- **Correction:** Retain this as a real operational warning, but state the precondition: it affects switching between these builds while reusing the same browser/Qt WebEngine profile and database name. It does not imply that data is automatically deleted. The user needs an explicit profile/database isolation or supported migration strategy before opening both builds against the same workspace.
- **Why it matters:** This is a practical developer/owner workflow risk even though the source branch is being audited only for information extraction.

## Cross-lane reconciliation

1. **Topic maintenance is not mastery.** P2, P5 and P7 are aligned on the important distinction: manual revision self-report, linked Task completion, Memory retrieval and Exam attempts are different evidence sources. The final synthesis should not compress them into one “last revised = mastery” signal. Preserve provenance and only attribute activity through explicit canonical Topic links.
2. **Tasks and Scheduler have separate ownership.** Current main's Task model already includes estimates, time entries, subtasks/progress, fixed date/time fields and Topic associations. P4/P5 correctly warn against treating PR #24's narrower date-only adapter as the current canonical model. The owner's Scheduler should consume existing Task facts without duplicating their ownership or inventing duration.
3. **Assessment evidence must remain distinct from Memory self-report.** P1 and P3 correctly preserve different outcome semantics. A Scheduler session interpretation must not overwrite the canonical Exam attempt or be treated as an independently marked result.
4. **Local persistence is not cloud proof.** P6's caution applies across all lanes: a frontend allowlist, mocked fetch, successful local transaction or package smoke test is not evidence of deployed Worker acceptance or second-device recovery.
5. **Tests establish bounded invariants, not learner benefit.** No lane report should promote a synthetic benchmark, policy test count or successful seeded browser journey into evidence that a recommendation improves learning.

## Corrections required before the coordinator's extraction report

1. Update `COORDINATION.md`: record P1–P7 as submitted with PR numbers and report paths; keep acceptance/revision verdicts pending.
2. Correct P5 F5: essential-work classification and Todo/Commitment workload projection are consumed by the mixed-session Scheduler plan.
3. Correct P5 F6: the Scheduler has live suggestion rendering, open/defer/dismiss controls, event append and Task persistence. Retain the question of whether this machinery is worth the complexity as a product decision.
4. Narrow P4 F6 to a duplicate/malformed-obligation comparator failure, not a generic crash from any future obligation.
5. Retain P3 F4's part-only Topic aggregation omission as a confirmed Tracker consistency gap.
6. Amend P7 F4 to record the one verified Scheduler empty-Topic guidance trigger, while keeping the lack of efficacy evidence and broad-trigger coverage explicit.
7. Retain P6 F6 with its same-profile/same-database precondition and clarify that the failure is an IndexedDB open-version error, not automatic data loss.
8. Do not begin the final owner-facing extraction roadmap until the seven lane reports are reviewed and the above factual corrections are incorporated. Do not merge, close or delete any lane PR/branch as part of this red-team pass.

## Verification limitations

- This was an independent static red-team review of the seven submitted reports and the specific production paths cited above. It was not a complete second audit of every line in PR #24.
- I did not run browser journeys, policy suites, migrations, cloud sync, backend Worker tests, or desktop upgrade tests.
- The P4 comparator failure was reasoned from the code and lifecycle invariants; I did not reproduce it against a persisted malformed session.
- No product code, tests, schemas, workflows, coordination files, or other lane reports were modified. This report is the only intended change.
