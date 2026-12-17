# Frontend tests

## Maintained checks

- \`node tests/run.mjs\` — zero-dependency ExamData, Tracker, model/schema, Memory and learning-allocation policy regression harness.
- \`node tests/memoryPolicy.mjs\` — Memory phase, weighting, priority, route-selection and re-queue policy regression checks.
- \`node tests/learnerProfilePolicy.mjs\` — learner-profile defaults, normalisation and current adaptation heuristic regression checks.
- \`node tests/sessionProgressPolicy.mjs\` — first-pass coverage, queued work and current-card progress regression checks.
- \`node tests/examQuestionEvidence.mjs\` — exam-question attempt evidence, marks, parts, timing, version references and provenance validation.
- \`node tests/examQuestionModel.mjs\` — question-record validation, content-version history and assessment-content signatures.
- \`node tests/examQuestionSelectionPolicy.mjs\` — finite-scope coverage, planner-supplied due dates, recent-mark/skill signals and explainable candidate ranking.
- \`node tests/learningTargetModel.mjs\` — shared target records, many-to-many practice links, question/part/version lookup rules, and explicitly unconfirmed Memory/exam mapping candidates.
- \`node tests/learningTargetEvidence.mjs\` — read-only target-level projection of Memory grades and question/part marks, retaining source-native confidence, timing, provenance and unknowns.
- \`node tests/learningTargetPrioritySimulation.mjs\` — five learner situations, three weight configurations, factor-sum checks and a comparison with the current exam-bonus ranking.
- node tests/learningTargetLifecyclePolicy.mjs — per-dimension acquisition/consolidation/maintenance, distinct-session and time-span rules, exam exposure and mark checks, source-specific deterioration and temporary reactivation triggers.
- node tests/learningTargetPriorityPolicy.mjs — lifecycle-aware action fit, source/dimension-matched reactivation, and proof that lifecycle context does not change the factor-based priority score.
- \`node --test tests/exam-question-storage.test.mjs\` — IndexedDB question/attempt persistence, immutability, version pinning, account isolation and backup replacement.
- \`node --test tests/learning-target-storage.test.mjs\` — persisted target/link records, canonical question-part/version validation, backup replacement, deletion, account isolation, sync outbox behaviour and database-backed target evidence projection.
- `python tests/browser/learning_targets.py` — real-browser target creation, explicit Memory/question-part mapping, native evidence dimensions and deletion without source-data loss.
- \`python tests/browser/account_lifecycle.py\` — real-browser account lifecycle, exam capture/timed attempt/marking, Scheduler exam-only and mixed Memory sessions, reload/pause/resume, Scheduler stop-to-future-obligation reallocation, outcome export, account isolation and interrupted-restore recovery. It also verifies a stopped session creates an explicit replan prompt and a later Memory attempt emits its distinct learning-evidence event/replan before the unresolved obligation is retired.
- `node tests/taskChecklistModel.mjs` — checklist child identity/completion, work-interval lifecycle, learner confirmation, interruption recovery and append-only timing events.
- `node tests/dailyWorkloadSelectionPolicy.mjs` — recommended workload remains the default; explicit stretch opt-in is honoured only when readiness, evidence, useful demand, hard availability and diminishing-efficiency gates pass.
- `node tests/todoEssentialWorkloadPolicy.mjs` — explicit high-importance Todo tasks due today/overdue enter the shared essential check as duration-unknown obligations; non-qualifying tasks stay out, and Todo work never enters Memory/Exam timed sessions.
- `node tests/schedulerTodoFinishPolicy.mjs` — reliable, confirmed small Todo finishes use only residual selected-workload budget; urgency and importance remain primary, while equal-priority candidates are ranked by fewer recent responses to reduce repetitive/easy-task loops.
- `node tests/taskSuggestionResponseModel.mjs` — append-only `opened`, `deferred` and `dismissed` Task suggestion responses; checklist-progress-aware cooldowns, explicit defer-until dates and repeat suppression rules.
- `node tests/commitmentWorkloadPolicy.mjs` — today-due recurring commitments enter the essential floor as unestimated obligations; completed/skipped are cleared, future occurrences stay context-only, and no duration/time block is inferred.
- `node tests/schedulerAvailabilityPolicy.mjs` — validated learner-declared weekly availability windows and confirmed one-off fixed events; tests timezone/DST resolution, overlap union/subtraction, explicit unknown states and hard-block boundaries.
- `node tests/schedulerSessionPlacementPolicy.mjs` — indivisible whole-session placement across explicitly declared availability dates; preserves chronological order, hard gaps, per-day caps, elapsed-time exclusion, source provenance and unknown/fail-closed states. The current carry-over stage moves only sessions already selected by today's daily workload plan and uses today's target as a provisional future-day cap.
- `node tests/schedulerHorizonPlanningPolicy.mjs` — date-specific future-day planning coordination: re-run candidate/workload builder per declared day, exclude successfully assigned items from later dates, retain unplaced candidates for retry, skip unknown/blocked days, preserve globally unique session IDs and reject duplicates.
- `node tests/schedulerHorizonScenarioMatrix.mjs` — integrated seven-day Europe/London spring/autumn DST, repeated-hour disambiguation, overlapping fixed events, multi-window placement, unknown/blocked/zero-availability day distinctions and later-day carry-over; asserts global deterministic placement invariants.
- `node tests/schedulerRevisionReservationPolicy.mjs` — preserve ready/active/paused and in-horizon completed work across plan revisions; detect duplicate item commitments and cross-device duplicate revision sequence numbers without dropping immutable plans.
- `node tests/schedulerReplanTriggerPolicy.mjs` — classify session outcomes, Memory/Exam evidence, Todo deadlines, commitments, availability/profile, learning content and target changes into reasoned replan prompts; ensure initial plan-session inserts are suppressed only once. It also enforces reason coverage for all 18 source-watermark categories, handles remote pull/snapshot refreshes by reloading canonical data, and treats remote-side conflict resolution as a source change.
- `node tests/schedulerSourceWatermarkPolicy.mjs` — capture compact content-redacted fingerprints and detect per-source changes made while Scheduler is not mounted, including learning-session status/progress.
- `python tests/browser/scheduler_source_watermark.py` — create a real plan, detect local off-screen and remote Todo changes, observe cross-tab Timer history, ignore unrelated learner-profile preference edits, and detect weekly-window plus confirmed fixed-event add/reschedule/removal, and edits to an existing trusted Todo due date changes; verify each requires an explicit rebuild and all previous immutable revisions remain unchanged.
- `node tests/schedulerPlanRevisionManifest.test.mjs` — adversarial whole-plan revision snapshots: empty/unknown states, deferred/unestimated work, identity and item uniqueness, date/horizon bounds, full-duration slots, same-day overlap rejection, metadata and caller-mutation isolation.
- `node --test tests/scheduler-plan-revision-storage.test.mjs` — account-workspace isolation, empty/deferred-only revision persistence, concurrent revision-number allocation, sync-outbox upserts, immutable revision IDs and backup replacement/restore.
- The horizon planner suite also checks malformed callback placement/deferral indexes, placed-plus-deferred rejection, wrong-local-date/invalid intervals and caller-input mutation isolation. The manifest suite validates required metadata, policy-version bounds, nested snapshot detachment and disjoint scheduled/deferred/unestimated item dispositions.
- `node --test tests/task-checklist-storage.test.mjs` — parent/child checklist persistence, work-interval history, sync outbox, account separation, concurrent timer exclusion and stale-snapshot protection.
- `python tests/browser/tasks_checklist.py` — real-browser checklist timing, confirmation, interruption recovery and available-window Todo suggestion acceptance.
- `python tests/browser/scheduler_replanning.py` — real-browser stale-plan notice after a Todo change, with the original immutable revision verified unchanged. The account lifecycle browser flow also verifies a stopped session and later Memory evidence each require their own explicit replan prompt before the future obligation is reintroduced/retired.
- `python tests/browser/scheduler_revision_history.py` — real-browser standalone empty revision, session/revision identity linkage, reload/history immutability, backup export and account-workspace isolation.
- `node tests/taskEffortPolicy.mjs` — explicit comparison cohorts, median/MAD effort estimates, anomaly retention, estimate abstention and small-finish triage recommendations.
- \`node tests/attemptTimingPolicy.mjs\` — robust question-duration estimates and evidence-gated progress interpretation.
- \`node tests/sessionRepairPolicy.mjs\` — first-pass repair selection, uncertainty inclusion and bounded follow-up.
- \`node tests/microSessionPolicy.mjs\` — mixed-activity daily allocation, capacity and recovery-break policies.
- \`node tests/memoryCandidatePolicy.mjs\` — read-only due Memory candidates using existing S/D/U priorities and observed card-pace history.
- \`node tests/mixedLearningSessionPolicy.mjs\` — compose Memory-selected candidates and scoped exam questions into one bounded, explainable session plan.
- \`node tests/boundary_conformance.mjs\` — resolution, exact-year, manual, projection, and tier behavior.
- \`node tests/boundary_identity.mjs\` — exact request identity and key validation.
- \`node tests/boundary_integration.mjs\` — deterministic published-value conversion to canonical records and repository decisions; no network calls.
- \`node tests/demo_data_fixture.mjs\` — integration against the committed tracker export.
- \`node tests/examdata_phase_bc.mjs\` — migration, scheduling, series ambiguity, and blank-series behavior.
- \`node tests/examdata_papers.mjs\` — paper record and planning behavior.
- \`node tests/preview_test.mjs\` — legacy boundary preview behavior.
- \`node tests/gcse_boundary_golden_suite.mjs\` — real-value parser golden fixtures and zero-fabrication identity checks; \`LIVE=1\` refetches the real board PDFs instead of cached text.
- \`node tests/e2e_tracker.mjs\` — real-browser Tracker + Scraper smoke test (offline; \`LIVE=1\` adds a live Pearson Jun 2024 refetch). Requires a Chrome/Chromium binary (\`CHROME_PATH\`, default \`/usr/bin/google-chrome\`) and \`puppeteer-core\`; the repo deliberately has no package.json, so run it on a machine that provides both.

The frontend has no production build, lint, or typecheck script; Pages publishes the static tree directly.

The maintained official-PDF acquisition path currently supports exact AQA and Pearson GCSE boundary rows. OCR, A-Level, and AS ingestion fail closed until a source/parser path is independently verified. The adjacent \`uk-exam-engine\` package is not imported by this frontend runtime.

## Retired suites

\`examdata_spec.mjs\` and \`examdata_live.mjs\` were removed on 2026-10-12. Both imported \`acquirePearson\` from the former ExamData facade, which is not part of the maintained API. The spec suite also injected arbitrary parsers and synthetic source bytes, so its former green results were not evidence of official-source acquisition. The current offline suite explicitly verifies fail-closed acquisition, and the golden/parser and E2E checks cover retained behaviors.

There is **not yet a maintained live-network acceptance suite** for real board acquisition. Add one only with explicit opt-in, isolated storage, source URL/hash assertions, and real PDF/XLSX parsing; never restore the old synthetic fallback behavior.

## Learning-allocation policy scope

- `node tests/learningSessionLifecycle.mjs` — finite, resumable mixed-session first pass, uncertainty-aware shuffled repair, bounded retries and future obligations.
- `node tests/learningAllocationSimulation.mjs` — deterministic synthetic learner scenarios for exam/Memory balance, availability, session distribution, recovery, uncertainty repair, unestimated work and reproducibility.
- `node tests/retentionPredictionModel.mjs` — Memory retrieval evidence mapped into right-/interval-censored observations, context-conditioned exponential survival fitting, forecast-time leakage prevention and evidence-gated recall probabilities.
- `node tests/retentionCalibrationPolicy.mjs` — forecast/outcome matching, timing-window exclusions, evidence weighting, bounded item-local interval calibration and convergence audit records.
- `node tests/retentionCalibrationHistory.mjs` — deterministic rebuild of per-item calibration from append-only session events, duplicate suppression, target isolation and observation-time ordering.
- `node tests/retentionSessionAdapter.mjs` — end-to-end pure transition from Memory outcome to prior-forecast evaluation, bounded parameter update and next-review forecast; exam activities are excluded.

The retention forecast is an experimental, deterministic baseline: it assumes a constant exponential forgetting hazard, treats learner-reported `easy` as confident retrieval, maps `kinda` to a provisional 0.5 recall value with 0.5 evidence weight, and maps `didnt_know` to 0. It pools only across other targets of the same Memory kind, subject and retrieval action where provenance exists, and shrinks item estimates toward that pooled rate. Scheduler records a forecast for Memory's next proposed review time, evaluates it at a later attempt, replays item-local calibration from immutable session events in observed-time order, and applies the tuned multiplier to future experimental forecasts only. It does not modify live review dates/SRS and has not been validated against a longitudinal learner dataset.

The learning-allocation suites cover pure policies, IndexedDB persistence and Scheduler browser acceptance. Exam-question capture/attempt, scoped question selection, and a dedicated Scheduler v1 are integrated. Scheduler v1 creates executable mixed/exam-only/Memory-only micro-sessions, preserves them across reload, supports pause/resume/stop, and reintroduces unresolved obligations into later scoped plans. It is distinct from Today and is not yet the full rolling-horizon daily planner. The existing standalone Memory queue/session behaviour has not been replaced by Scheduler lifecycle policy. PDF/image attachments, retrospective historical-attempt import, full-paper workflows, richer part/skill repair, fixed calendar/deadline/Todo/Timer/Mindmap inputs and automatic whole-day replanning remain future work. The backend Worker allowlist is in draft PR #10; no deployed cloud round-trip is claimed. See \`docs/LEARNING-ALLOCATION-ARCHITECTURE.md\` for the boundaries and remaining integration.
