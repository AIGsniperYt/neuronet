# Release 86 — complete implementation and code-footprint audit

Status: **IN PROGRESS — no release approval implied.**

Audit target: `integration/learning-loop-stack` at `2a1ebfcae9fe67fbbe615087f91503c1c9ec4345` (release PR #86; snapshot recorded below).
Audit baseline: `main` as recorded by PR #86. Re-check both refs before every audit pass; do not rely on stale counts in chat.

## Purpose

Create a durable, file-by-file account of the campaign: what each changed file contributes, which user-visible capability it supports, what evidence verifies it, whether it is necessary, and whether it introduces duplicated abstractions, dead code, transitional compatibility, migration baggage, or unproven complexity.

This is an evidence ledger, not a justification exercise. A file is not justified merely because tests cover it or because it was part of a merged PR. Remove or consolidate code when evidence shows it is redundant and removal is safe.

## Release snapshot (revalidate before final report)

Superseded: earlier counts were stale. Use the live snapshot and paginated file inventory below.

The campaign's intermediate pruning reportedly removed at least 11,368 net lines, including the retired standalone Learning Target architecture. That historical figure must be reconstructed from commit/file evidence and must not be conflated with the final main-to-release diff.

## User-critical acceptance: fresh learner preview

The implementation currently exposes **Try as a new learner** in the profile menu. It switches to an isolated blank scratch database while retaining the saved account token and previous workspace, disables account activation/sync in scratch mode, and provides reset and return controls. Three starting approaches are present:
- Foundations / student starting out
- Efficiency / cognitive-load offload
- Research / deep work

All paths are intended to retain access to the same complete tool catalogue.

### Current test evidence

The exact-head GitHub Actions run 50541808973 failed in `tests/browser/onboarding_sample_workspace.py`.
- Fresh guest onboarding and skip: PASS.
- Existing local profile not interrupted: PASS.
- Authenticated scratch journey: the test failed at line 270 while waiting for the scratch database name to change after clicking Reset preview.
- The reset/re-onboarding/return journey is therefore **NOT VERIFIED**.
- Qt desktop build: PASS.
- Qt Linux package jobs: PASS.
- Frontend syntax/browser workflow: FAIL overall.

Do not describe scratch reset as fixed or the release as ready until the cause is fixed and the exact-head browser workflow passes.

### Required acceptance evidence

- [ ] Entry from an already authenticated account without signing out.
- [ ] New blank workspace has no account records, pinned tools, or cloud outbox operations.
- [ ] All three learner paths render and persist their selected profile.
- [ ] Advanced tools remain available through the full catalogue for every path.
- [ ] Skip, finish, reopen, reload, and revisit behave predictably.
- [ ] Reset creates a clean workspace and reliably reopens first-use onboarding.
- [ ] Return restores the exact original account database and session.
- [ ] No scratch records or outbox operations reach account storage or cloud.
- [ ] Existing sample workspace remains separate and functional.
- [ ] Exact-head browser acceptance workflow passes with no page, request, or console errors.

## File-by-file ledger

The authoritative changed-file list is the PR #86 changed-files API. Audit every returned path exactly once. For each path record:

| Field | Required evidence |
|---|---|
| Path and change type | Exact path/status from PR comparison |
| +/- lines | Per-file diff stats; note GitHub/API truncation or missing patch |
| Responsibility | Concrete behaviour, not a vague subsystem label |
| User-facing capability | Which demonstrated feature depends on it |
| Dependencies | Callers, imports, data stores, sync/export/API contracts |
| Verification | Named unit, storage, browser, packaging, or manual test |
| Necessity verdict | KEEP / SIMPLIFY / MERGE / REMOVE / INVESTIGATE |
| Bloat/compatibility risk | Duplicate logic, dead branches, legacy migration, speculative abstraction, test duplication |
| Follow-up | Exact action and evidence needed |

### Audit groups

- [ ] App shell and onboarding: `index.html`, `src/main.js`, `src/onboarding.js`, `src/systemMessages.js`, `demo-data.json`.
- [ ] Persistence, schema, account lifecycle and sync: `src/db.js`, `src/schema.js`, `src/sync.js`, plus backend contract dependencies.
- [ ] Learning evidence, Topics and assessment policies.
- [ ] Memory and retention policies; explicitly assess experimental predictor value against its baselines.
- [ ] Exam Questions, marking, attempts, selection and Tracker analytics.
- [ ] Error Log.
- [ ] Tasks, checklist, commitments and effort policies.
- [ ] Scheduler: every policy module and `schedulerTool.js`; check for needless fragmentation and duplicate policy ownership.
- [ ] Tool HTML interfaces.
- [ ] Tests: check that each suite protects a distinct invariant and that test-only scaffolding is not duplicated.
- [ ] Desktop Qt host and CI workflows.

## Required cross-cutting checks

- [ ] Reconstruct the 11k+ line pruning from actual commits and per-commit diffs.
- [ ] Verify no retired Learning Target stores, policies, UI, sync collections, migration branches or tests remain, except deliberate rejection guards where needed.
- [ ] Identify all schema migrations and justify each against the clean-baseline requirement; do not preserve compatibility solely for hypothetical legacy data.
- [ ] Trace every cloud-synced collection through frontend schema, outbox, backend allowlist and deployed backend version. Mark unpaired/unreleased paths clearly.
- [ ] Separate runtime code, tests, documentation, fixtures, generated artifacts and workflow configuration in the footprint totals.
- [ ] Reconcile per-file stats with PR aggregate totals and explain any API omissions/truncation.
- [ ] Produce a feature-to-code matrix: each substantial user-visible feature mapped to the files and tests that implement it.
- [ ] Produce a code-to-feature matrix: each changed runtime file mapped back to an actual capability or justified infrastructure responsibility.
- [ ] Report unexplained code, dead code, overlapping tests and opportunities to consolidate before approval.

## Final deliverables

1. Complete changed-file inventory with one verdict per file.
2. Feature inventory with acceptance evidence and limitations.
3. Historical pruning ledger, including the Learning Target retirement.
4. Runtime/test/docs/CI line-footprint breakdown and per-feature code-cost analysis.
5. Migration/compatibility and backend sync boundary report.
6. Exact commit graph/count and final main-to-release diff totals.
7. Release blockers, minimal remediation list, and a clear GO / NO-GO recommendation.

## Guardrails

- Do not merge PR #86, deploy, or create a v11 tag as part of this audit.
- Do not rewrite or squash the release history.
- Do not expand product scope or add speculative abstractions.
- Desktop journal-repository integration is explicitly deferred.
- Keep the fresh learner preview in scope: it is required for the user's immediate UX evaluation.
- Update this document incrementally with evidence and commit SHAs so work survives chat-context changes.


## Live audit snapshot — 2026-12-19T22:43:06.505Z

- Release PR: [#86](https://github.com/AIGsniperYt/neuronet/pull/86)
- Release head at inventory capture: `2a1ebfcae9fe67fbbe615087f91503c1c9ec4345`
- Audit branch synced to that release head, preserving the previous audit commit as a merge parent: `0c0db959b99a1d3f29444ce534bc670859e67172`
- PR #86 API aggregate: **147 files, +45269 / -564, 1939 commits**.
- Paginated files endpoint returned **147 records**; summed per-file stats are **+35855 / -563**. This does **not** reconcile with the PR aggregate. Do not treat the incomplete per-file sum as authoritative.
- Patch bodies omitted for **30** files; records with zero reported line counts: **28**. These are audit gaps until reconciled against file contents and commit diffs.

### File-category inventory

| Category | Files | Added | Modified | Reported + | Reported - | Patch omitted | Zero stats |
|---|---:|---:|---:|---:|---:|---:|---:|
| workflows | 2 | 0 | 2 | 190 | 6 | 0 | 0 |
| root/other | 2 | 0 | 2 | 169 | 2 | 0 | 0 |
| desktop | 1 | 0 | 1 | 147 | 8 | 0 | 0 |
| docs | 1 | 1 | 0 | 202 | 0 | 0 | 0 |
| source | 57 | 48 | 9 | 21417 | 465 | 2 | 0 |
| tests | 78 | 69 | 9 | 12704 | 77 | 28 | 28 |
| tool-html | 6 | 3 | 3 | 1026 | 5 | 0 | 0 |

### Complete changed-file ledger

Every changed path is listed exactly once from the paginated PR #86 files endpoint. **No file is considered audited merely because it is listed here.** The verdict stays PENDING until the actual contents, callers, contracts, tests and necessity have been examined.

| Path | API status | + | - | Patch | Verdict |
|---|---|---:|---:|---|---|
| `.github/workflows/qt-linux-package.yml` | modified | 21 | 3 | available | PENDING |
| `.github/workflows/sync-js-check.yml` | modified | 169 | 3 | available | PENDING |
| `demo-data.json` | modified | 3 | 2 | available | PENDING |
| `desktop/linux/qt/main.cpp` | modified | 147 | 8 | available | PENDING |
| `docs/phase-2-repair-plan.md` | added | 202 | 0 | available | PENDING |
| `index.html` | modified | 166 | 0 | available | PENDING |
| `src/db.js` | modified | 2515 | 44 | omitted | PENDING |
| `src/interfaceTour.js` | added | 70 | 0 | available | PENDING |
| `src/learningEvidence.js` | modified | 3 | 0 | available | PENDING |
| `src/main.js` | modified | 491 | 79 | available | PENDING |
| `src/onboarding.js` | added | 236 | 0 | available | PENDING |
| `src/schema.js` | modified | 8 | 2 | available | PENDING |
| `src/sync.js` | modified | 19 | 5 | available | PENDING |
| `src/systemMessages.js` | added | 548 | 0 | available | PENDING |
| `src/tools/assessmentModel.js` | added | 128 | 0 | available | PENDING |
| `src/tools/assessmentPriorityPolicy.js` | added | 103 | 0 | available | PENDING |
| `src/tools/attemptTimingPolicy.js` | added | 232 | 0 | available | PENDING |
| `src/tools/commitmentWorkloadPolicy.js` | added | 134 | 0 | available | PENDING |
| `src/tools/dailyWorkloadEnvelopePolicy.js` | added | 284 | 0 | available | PENDING |
| `src/tools/errorLogModel.js` | added | 93 | 0 | available | PENDING |
| `src/tools/errorLogTool.js` | added | 191 | 0 | available | PENDING |
| `src/tools/essentialWorkPolicy.js` | added | 311 | 0 | available | PENDING |
| `src/tools/examQuestionEvidence.js` | added | 323 | 0 | available | PENDING |
| `src/tools/examQuestionModel.js` | added | 299 | 0 | available | PENDING |
| `src/tools/examQuestionSelectionPolicy.js` | added | 458 | 0 | available | PENDING |
| `src/tools/examQuestionTool.js` | added | 1599 | 0 | available | PENDING |
| `src/tools/examQuestionTrackerAnalytics.js` | added | 360 | 0 | available | PENDING |
| `src/tools/learnerProfilePolicy.js` | added | 112 | 0 | available | PENDING |
| `src/tools/learningCoverageBreadthPolicy.js` | added | 142 | 0 | available | PENDING |
| `src/tools/learningSessionLifecycle.js` | added | 517 | 0 | available | PENDING |
| `src/tools/memoryCandidatePolicy.js` | added | 344 | 0 | available | PENDING |
| `src/tools/memoryPolicy.js` | added | 290 | 0 | available | PENDING |
| `src/tools/memoryQueueScopePolicy.js` | added | 13 | 0 | available | PENDING |
| `src/tools/memoryTool.js` | modified | 291 | 332 | available | PENDING |
| `src/tools/microSessionPolicy.js` | added | 273 | 0 | available | PENDING |
| `src/tools/mixedLearningSessionPolicy.js` | added | 572 | 0 | available | PENDING |
| `src/tools/retentionCalibrationHistory.js` | added | 107 | 0 | available | PENDING |
| `src/tools/retentionCalibrationPolicy.js` | added | 364 | 0 | available | PENDING |
| `src/tools/retentionPredictionModel.js` | added | 586 | 0 | available | PENDING |
| `src/tools/retentionSessionAdapter.js` | added | 183 | 0 | available | PENDING |
| `src/tools/schedulerAvailabilityPolicy.js` | added | 447 | 0 | available | PENDING |
| `src/tools/schedulerDecisionExplanation.js` | added | 46 | 0 | available | PENDING |
| `src/tools/schedulerHorizonPlanningPolicy.js` | added | 662 | 0 | available | PENDING |
| `src/tools/schedulerReplanTriggerPolicy.js` | added | 135 | 0 | available | PENDING |
| `src/tools/schedulerRevisionDiffPolicy.js` | added | 197 | 0 | available | PENDING |
| `src/tools/schedulerRevisionReservationPolicy.js` | added | 188 | 0 | available | PENDING |
| `src/tools/schedulerSessionPlacementPolicy.js` | added | 356 | 0 | available | PENDING |
| `src/tools/schedulerSourceAdapter.js` | added | 343 | 0 | available | PENDING |
| `src/tools/schedulerSourceWatermarkPolicy.js` | added | 342 | 0 | available | PENDING |
| `src/tools/schedulerTodoFinishPolicy.js` | added | 182 | 0 | available | PENDING |
| `src/tools/schedulerTool.js` | added | 4123 | 0 | omitted | PENDING |
| `src/tools/sessionProgressPolicy.js` | added | 37 | 0 | available | PENDING |
| `src/tools/sessionRepairPolicy.js` | added | 106 | 0 | available | PENDING |
| `src/tools/taskChecklistModel.js` | added | 490 | 0 | available | PENDING |
| `src/tools/taskEffortPolicy.js` | added | 308 | 0 | available | PENDING |
| `src/tools/taskSuggestionResponseModel.js` | added | 143 | 0 | available | PENDING |
| `src/tools/tasksModel.js` | modified | 20 | 0 | available | PENDING |
| `src/tools/tasksTool.js` | modified | 518 | 2 | available | PENDING |
| `src/tools/todoEssentialWorkloadPolicy.js` | added | 91 | 0 | available | PENDING |
| `src/tools/topicEvidencePolicy.js` | added | 106 | 0 | available | PENDING |
| `src/tools/topicModel.js` | added | 70 | 0 | available | PENDING |
| `src/tools/topicRevisionPolicy.js` | added | 94 | 0 | available | PENDING |
| `src/tools/trackerTool.js` | modified | 214 | 1 | available | PENDING |
| `tests/README.md` | modified | 39 | 17 | available | PENDING |
| `tests/assessment-storage.test.mjs` | added | 150 | 0 | available | PENDING |
| `tests/assessmentModel.mjs` | added | 101 | 0 | available | PENDING |
| `tests/assessmentPriorityPolicy.mjs` | added | 129 | 0 | available | PENDING |
| `tests/attemptTimingPolicy.mjs` | added | 122 | 0 | available | PENDING |
| `tests/browser/account_lifecycle.py` | modified | 1167 | 1 | available | PENDING |
| `tests/browser/error_log.py` | added | 145 | 0 | available | PENDING |
| `tests/browser/exam_question_mark_scheme_criteria.py` | added | 256 | 0 | available | PENDING |
| `tests/browser/onboarding_sample_workspace.py` | added | 566 | 0 | available | PENDING |
| `tests/browser/scheduler_obligation_source_changes.py` | added | 0 | 0 | omitted | PENDING |
| `tests/browser/scheduler_replanning.py` | added | 0 | 0 | omitted | PENDING |
| `tests/browser/scheduler_revision_history.py` | added | 0 | 0 | omitted | PENDING |
| `tests/browser/scheduler_source_watermark.py` | added | 0 | 0 | omitted | PENDING |
| `tests/browser/system_messages.py` | added | 0 | 0 | omitted | PENDING |
| `tests/browser/tasks_checklist.py` | added | 0 | 0 | omitted | PENDING |
| `tests/browser/topic_revision.py` | added | 0 | 0 | omitted | PENDING |
| `tests/browser/tracker_question_analytics.py` | added | 0 | 0 | omitted | PENDING |
| `tests/commitmentWorkloadPolicy.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/dailyWorkloadEnvelopePolicy.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/dailyWorkloadScenarioMatrix.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/dailyWorkloadSelectionPolicy.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/errorLogModel.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/essentialWorkPolicy.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/exam-question-storage.test.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/examQuestionEvidence.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/examQuestionMarkingRevision.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/examQuestionModel.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/examQuestionSelectionPolicy.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/examQuestionTrackerAnalytics.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/learnerProfilePolicy.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/learning-evidence-profile-merge.test.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/learning-evidence-storage.test.mjs` | modified | 0 | 0 | omitted | PENDING |
| `tests/learning-session-storage.test.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/learningAllocationSimulation.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/learningCoverageBreadthPolicy.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/learningEvidence.mjs` | modified | 0 | 0 | omitted | PENDING |
| `tests/learningSessionLifecycle.mjs` | added | 0 | 0 | omitted | PENDING |
| `tests/memoryCandidatePolicy.mjs` | added | 360 | 0 | available | PENDING |
| `tests/memoryPolicy.mjs` | added | 239 | 0 | available | PENDING |
| `tests/memoryQueueScopePolicy.mjs` | added | 49 | 0 | available | PENDING |
| `tests/microSessionPolicy.mjs` | added | 273 | 0 | available | PENDING |
| `tests/mixedLearningSessionPolicy.mjs` | added | 533 | 0 | available | PENDING |
| `tests/onboarding.mjs` | added | 22 | 0 | available | PENDING |
| `tests/retentionCalibrationHistory.mjs` | added | 199 | 0 | available | PENDING |
| `tests/retentionCalibrationPolicy.mjs` | added | 266 | 0 | available | PENDING |
| `tests/retentionPredictionBenchmark.mjs` | added | 959 | 0 | available | PENDING |
| `tests/retentionPredictionModel.mjs` | added | 310 | 0 | available | PENDING |
| `tests/retentionSessionAdapter.mjs` | added | 234 | 0 | available | PENDING |
| `tests/run.mjs` | modified | 107 | 10 | available | PENDING |
| `tests/scheduler-plan-revision-storage.test.mjs` | added | 263 | 0 | available | PENDING |
| `tests/schedulerAvailabilityPolicy.mjs` | added | 294 | 0 | available | PENDING |
| `tests/schedulerDecisionExplanation.mjs` | added | 81 | 0 | available | PENDING |
| `tests/schedulerHorizonPlanningPolicy.mjs` | added | 294 | 0 | available | PENDING |
| `tests/schedulerHorizonScenarioMatrix.mjs` | added | 609 | 0 | available | PENDING |
| `tests/schedulerPlanRevisionManifest.test.mjs` | added | 532 | 0 | available | PENDING |
| `tests/schedulerReplanTriggerPolicy.mjs` | modified | 44 | 4 | available | PENDING |
| `tests/schedulerRevisionDiffPolicy.mjs` | added | 179 | 0 | available | PENDING |
| `tests/schedulerRevisionReservationPolicy.mjs` | added | 215 | 0 | available | PENDING |
| `tests/schedulerSessionPlacementPolicy.mjs` | added | 323 | 0 | available | PENDING |
| `tests/schedulerSourceAdapter.mjs` | added | 235 | 0 | available | PENDING |
| `tests/schedulerSourceWatermarkMateriality.mjs` | added | 113 | 0 | available | PENDING |
| `tests/schedulerSourceWatermarkPolicy.mjs` | added | 583 | 0 | available | PENDING |
| `tests/schedulerTodoFinishPolicy.mjs` | added | 368 | 0 | available | PENDING |
| `tests/schema.mjs` | modified | 47 | 44 | available | PENDING |
| `tests/sessionProgressPolicy.mjs` | added | 117 | 0 | available | PENDING |
| `tests/sessionRepairPolicy.mjs` | added | 97 | 0 | available | PENDING |
| `tests/sync-recovery.test.mjs` | modified | 64 | 0 | available | PENDING |
| `tests/systemMessages.mjs` | added | 76 | 0 | available | PENDING |
| `tests/task-checklist-storage.test.mjs` | added | 454 | 0 | available | PENDING |
| `tests/task-suggestion-response-storage.test.mjs` | added | 168 | 0 | available | PENDING |
| `tests/taskChecklistModel.mjs` | added | 271 | 0 | available | PENDING |
| `tests/taskEffortPolicy.mjs` | added | 351 | 0 | available | PENDING |
| `tests/taskSuggestionResponseModel.mjs` | added | 120 | 0 | available | PENDING |
| `tests/tasks.mjs` | modified | 21 | 1 | available | PENDING |
| `tests/todoEssentialWorkloadPolicy.mjs` | added | 204 | 0 | available | PENDING |
| `tests/topic-storage.test.mjs` | added | 233 | 0 | available | PENDING |
| `tests/topicModel.mjs` | added | 44 | 0 | available | PENDING |
| `tests/topicRevisionPolicy.mjs` | added | 78 | 0 | available | PENDING |
| `tools/error-log.html` | added | 48 | 0 | available | PENDING |
| `tools/exam.html` | added | 392 | 0 | available | PENDING |
| `tools/memory.html` | modified | 14 | 2 | available | PENDING |
| `tools/scheduler.html` | added | 381 | 0 | available | PENDING |
| `tools/tasks.html` | modified | 143 | 2 | available | PENDING |
| `tools/tracker.html` | modified | 48 | 1 | available | PENDING |

### Audit execution rules

1. Review every new file in full; review every changed hunk in modified files and inspect surrounding callers/contracts where needed.
2. Do not infer justification from test existence, prior PR acceptance, feature labels or comments.
3. A KEEP verdict needs a concrete responsibility and a demonstrated caller/user requirement. SIMPLIFY/MERGE/REMOVE needs a safe change and regression evidence. INVESTIGATE means evidence is incomplete.
4. Tests are audited for independent invariants, meaningful assertions, realistic failure modes, duplicate coverage and maintenance cost.
5. Large or patch-omitted files must be fetched by exact path and inspected in numbered chunks. Missing patch data is not a pass.
6. Record exact file/line references, findings, decisions, and verification in the ledger. Update the target SHA whenever the release branch advances.
7. Do not edit PR #86, merge/deploy/tag it, or touch historical/showcase branches during this audit.
