# Frontend verification

NeuroNet is a static browser application. The maintained verification is split into pure-policy tests, IndexedDB/storage tests, real-browser acceptance tests, and the Qt desktop packaging workflow.

## Primary checks

- `node tests/run.mjs` — zero-dependency policy harness covering ExamData/Tracker, Topics, assessments, Memory, Exam Questions, Tasks, commitments, workload, Scheduler, learning-session lifecycle, retention calibration, Error Log, system messages and onboarding.
- `node --test tests/*.test.mjs` — IndexedDB storage, backup/restore, account isolation, immutable evidence, sync-outbox and conflict/recovery tests.
- The `Frontend sync syntax checks` GitHub Actions workflow runs module syntax checks, the two Node test groups and the real-browser acceptance scripts below.
- The `Qt Linux desktop package` workflow builds and smoke-tests the Linux desktop package on its supported Ubuntu runners.

## Policy and model coverage

| Area | Main suites | What they protect |
| --- | --- | --- |
| Topics and assessments | `topicModel`, `topicRevisionPolicy`, `assessmentModel`, `assessmentPriorityPolicy`, `learningCoverageBreadthPolicy` | Canonical subject-owned Topics, append-only revision evidence, confirmed assessment dates, explicit Topic links and coverage balancing. |
| Objective learning evidence | `objectiveEvidencePolicy`, `objectiveActionPolicy` | Explicit objective mappings, stable reconstruction/repair/retrieval actions, source-confirmed completion and exact Todo action references. These policies are not yet integrated into Scheduler allocation. |
| Exam Questions | `examQuestionModel`, `examQuestionEvidence`, `examQuestionMarkingRevision`, `examQuestionSelectionPolicy`, `examQuestionTrackerAnalytics`, `attemptTimingPolicy` | Versioned prompts/mark schemes, structured parts and criteria, immutable attempts, marks/confidence/timing, scoped selection and Tracker projections. |
| Memory and learner profile | `memoryState`, `memoryPolicy`, `memoryCandidatePolicy`, `learnerProfilePolicy`, `memoryQueueScopePolicy` | Existing S/D/U behaviour, review-state transitions, scoped candidate selection and bounded learner-profile updates. |
| Retention experiment | `retentionPredictionModel`, `retentionCalibrationPolicy`, `retentionCalibrationHistory`, `retentionSessionAdapter`, `retentionPredictionBenchmark` | Time-ordered forecasts, censored evidence, context boundaries, fixed-grid posterior intervals, online calibration and rolling-origin replay. The new posterior interval undercovers in the current synthetic replay and must not drive scheduling. |
| Workload and mixed sessions | `dailyWorkloadEnvelopePolicy`, `dailyWorkloadScenarioMatrix`, `dailyWorkloadSelectionPolicy`, `essentialWorkPolicy`, `microSessionPolicy`, `mixedLearningSessionPolicy`, `learningAllocationSimulation` | Hard availability ceilings, essential obligations, optional stretch, capacity uncertainty, mixed Memory/Exam allocation and deterministic scenario behaviour. |
| Scheduler | `schedulerAvailabilityPolicy`, `schedulerSessionPlacementPolicy`, `schedulerHorizonPlanningPolicy`, `schedulerPlanRevisionManifest`, `schedulerHorizonScenarioMatrix`, `schedulerSourceAdapter`, `schedulerSourceWatermarkPolicy`, `schedulerSourceWatermarkMateriality`, `schedulerReplanTriggerPolicy`, `schedulerRevisionReservationPolicy`, `schedulerRevisionDiffPolicy`, `schedulerDecisionExplanation` | Time zones/DST, confirmed free intervals, rolling multi-day placement, source freshness, explicit replanning, immutable revisions, cross-device sequence collisions and readable decision reasons. |
| Tasks and commitments | `taskChecklistModel`, `taskEffortPolicy`, `taskSuggestionResponseModel`, `todoEssentialWorkloadPolicy`, `schedulerTodoFinishPolicy`, `commitmentWorkloadPolicy` | Checklist/work-interval evidence, robust effort estimates, learner-confirmed suggestions, recurring obligations and bounded small-finish triage. |
| Session lifecycle and persistence | `learningSessionLifecycle`, `sessionProgressPolicy`, `sessionRepairPolicy`, `learningEvidence` | Finite first pass, uncertainty repair, pause/resume/stop, future obligations and append-only learning evidence. |
| UX and integrity | `errorLogModel`, `systemMessages`, `onboarding`, `schema`, `sync-recovery` | Source-linked mistakes, contextual guidance, all learner starting paths, current export schema and offline/outbox recovery. |

## Real-browser acceptance

The browser suite exercises full application behaviour rather than isolated policy functions:

- `account_lifecycle.py` — sign-in, account workspace isolation, exam capture/attempts, mixed sessions, reload/pause/resume, recovery and account data boundaries.
- `onboarding_sample_workspace.py` — first-use onboarding, all three learner starting approaches, full tool-catalogue availability, authenticated scratch preview, reload persistence, reset, return to the original account and sample-workspace isolation.
- `exam_question_mark_scheme_criteria.py` and `tracker_question_analytics.py` — structured marking and question-level analytics.
- `topic_revision.py` — Topic revision history and evidence.
- `error_log.py` — source-linked mistake capture and review.
- `tasks_checklist.py` — checklist work, timing and triage.
- `scheduler_obligation_source_changes.py`, `scheduler_replanning.py`, `scheduler_revision_history.py` and `scheduler_source_watermark.py` — source changes, immutable replanning, revision history and off-screen/remote freshness.
- `system_messages.py` — contextual guidance and message controls.

Run the browser scripts with the Python/Playwright environment used by the GitHub Actions workflow. The repository does not declare a Node package manifest or a production build/lint/typecheck command; CI performs explicit syntax checks instead.

## Release boundaries

- Learning Targets and their standalone stores, policies, sync collections and tests are retired. Topics are the sole curricular structure; the export validator rejects retired Learning Target collections.
- New account-owned collections require the matching backend Worker allowlist release. Until backend PR #10 is merged and deployed, do not claim cross-device cloud sync for the new collections.
- The retention predictor is experimental and must not be described as a validated improvement.
- Journals remain in the existing browser IndexedDB implementation. Desktop journal-repository integration is a separate future feature, not part of this release.
