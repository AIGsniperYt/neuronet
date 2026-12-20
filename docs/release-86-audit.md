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


## Historical inventory snapshot — 2026-12-19T22:43:06.505Z

- Release PR: [#86](https://github.com/AIGsniperYt/neuronet/pull/86)
- Release head at inventory capture: `2a1ebfcae9fe67fbbe615087f91503c1c9ec4345`
- Audit branch synced to that release head, preserving the previous audit commit as a merge parent: `0c0db959b99a1d3f29444ce534bc670859e67172`
- PR #86 API aggregate: **147 files, +45269 / -564, 1939 commits**.
- Paginated files endpoint returned **147 records**; summed per-file stats are **+35855 / -563**. This does **not** reconcile with the PR aggregate. Do not treat the incomplete per-file sum as authoritative.
- Patch bodies omitted for **30** files; records with zero reported line counts: **28**. These are audit gaps until reconciled against file contents and commit diffs.

## Current inventory refresh — 2026-12-20

- Current PR #86 head: `66ab002518c860030c2d9e9a24af410cf19374e6`; PR remains open and unmerged.
- Current PR API aggregate: **150 files, +46490 / -565**.
- Paginated files endpoint: **150 unique paths**. Per-file API statistics sum to **+36425 / -564**; this still does not reconcile with the PR aggregate, so the aggregate remains authoritative and the ~10,065-addition gap is explicitly unresolved.
- Current file-category counts: workflows 2; root/other 2; desktop 1; docs 2; source 58; tests 79; tool HTML 6.
- Current per-file response: **29 patches omitted**, **27 files with zero reported additions/deletions**. These remain audit gaps until source content, callers and tests are inspected.
- The earlier ledger contained 149 unique paths. The missing `docs/phase-2-local-agent-handoff.md` row has now been added with an explicit INVESTIGATE verdict. The complete ledger now contains all 150 current PR paths exactly once.

### File-category inventory

| Category | Files | Added | Modified | Reported + | Reported - | Patch omitted | Zero stats |
|---|---:|---:|---:|---:|---:|---:|---:|
| workflows | 2 | 0 | 2 | 190 | 6 | 0 | 0 |
| root/other | 2 | 0 | 2 | 170 | 3 | 0 | 0 |
| desktop | 1 | 0 | 1 | 147 | 8 | 0 | 0 |
| docs | 2 | 2 | 0 | 472 | 0 | 0 | 0 |
| source | 58 | 49 | 9 | 21781 | 465 | 2 | 0 |
| tests | 79 | 70 | 9 | 12574 | 77 | 27 | 27 |
| tool-html | 6 | 3 | 3 | 1091 | 5 | 0 | 0 |

### Complete changed-file ledger

Every changed path is listed exactly once from the paginated PR #86 files endpoint. **No file is considered audited merely because it is listed here.** The verdict stays PENDING until the actual contents, callers, contracts, tests and necessity have been examined.

| Path | API status | + | - | Patch | Verdict |
|---|---|---:|---:|---|---|
| `tests/topicSessionPlanningPolicy.mjs` | added | 48 | 0 | available | **KEEP** — focused test of budget, stable identity, indexing, unscheduled work, de-duplication and invalid budgets. |
| `src/tools/topicSessionPlanningPolicy.js` | added | 84 | 0 | available | **KEEP** — live Scheduler producer builds finite stable-ID Topic sessions, respects remaining budget and reports unscheduled Topics. |
| `.github/workflows/qt-linux-package.yml` | modified | 21 | 3 | available | **KEEP / VERIFICATION PENDING** — builds the native package on supported Ubuntu runners, installs it, launches the packaged app under Xvfb and verifies frontend load plus real Scheduler navigation; both matrix legs exposed the smoke-test readiness race fixed in Batch AO. |
| `.github/workflows/sync-js-check.yml` | modified | 169 | 3 | available | **FIX / KEEP** — runs syntax, model/schema, IndexedDB and browser acceptance suites; replaced an incomplete 102-entry path allow-list with concise source/test globs and added the audit ledger path so audit-document commits receive exact-head verification. |
| `demo-data.json` | modified | 3 | 2 | available | **KEEP** — shipped demo dataset is loaded through `assertCurrentDataset`; schema 20 and an explicit empty `errorLogEntries` collection keep it compatible with the strict current export contract. It is distinct from the onboarding sample seeded in `main.js`. |
| `desktop/linux/qt/main.cpp` | modified | 147 | 8 | available | **FIX / KEEP — VERIFICATION PENDING** — `--smoke-test` uses isolated Qt test paths and normal onboarding/catalogue navigation; now waits for the frontend loading overlay to clear, verifies Scheduler visibility and allows 60 seconds for cold startup instead of clicking controls before their handlers are ready. |
| `docs/phase-2-local-agent-handoff.md` | added | 307 | 0 | available | **INVESTIGATE** — contains valuable Phase 2 intent, constraints and handoff evidence, but references an earlier verified head and explicitly conflicts with README's private-documentation policy; keep for continuity during repair, then move to private docs or obtain explicit public-repo approval before merge. |
| `docs/phase-2-repair-plan.md` | added | 202 | 0 | available | **INVESTIGATE** — useful repair scope, but stale baseline/status and conflicts with README's private-doc policy; decide whether to keep, refresh or remove from release. |
| `index.html` | modified | 166 | 0 | available | **KEEP / REVIEW OPEN** — new selectors match the advanced-workspace disclosure, scratch banner, tool-browser entry, and system-message controller; responsive system-message placement and reduced-motion rules are present. Continue visual/layout audit. |
| `src/db.js` | modified | 2515 | 44 | omitted | **KEEP / REVIEW OPEN** — reviewed Error Log, immutable Exam Question attempts/marking chains and atomic attempt+Error Log writes, Topic/assessment CRUD and backup reconciliation, append-only LearningSession manifests/events, Scheduler revision allocation/immutability and sync outbox mutations. Removed one tautological session item-ID re-check. Cross-store Topic/Exam Question association validation still occurs outside the final write transaction and merits a focused concurrency decision; the oversized omitted diff remains a review limitation. |
| `src/interfaceTour.js` | added | 71 | 0 | available | **KEEP** — current implementation has a live onboarding caller; browser coverage exercises five-step completion, back, Escape, replay and focus restoration. Visual review at all viewport sizes remains open. |
| `src/learningEvidence.js` | modified | 3 | 0 | available | **KEEP** — normalises and de-duplicates explicit Topic IDs on Memory evidence, enabling the live Topic evidence projection without conflating Memory grades with Topic mastery. |
| `src/main.js` | modified | 491 | 79 | available | **FIX / KEEP — REVIEW OPEN** — live wiring for onboarding, system messages, Exam Questions, Error Log, Scheduler, sample curriculum and isolated workspaces; removed unused `deleteAssessment` import. Demo reload preserves the prior account/guest DB; sample upgrades preserve explicit availability provenance; destructive demo detection now checks all user-owned collections before allowing the shortcut. Continue full changed-section review. |
| `src/onboarding.js` | added | 237 | 0 | available | **SIMPLIFY** — removed unreachable tool-card CSS, unused `defaultStarterToolIds`/`STARTER_TOOLS`, and duplicate helper-only tests; canonical learner-path selection and catalogue flows preserved. |
| `src/schema.js` | modified | 8 | 2 | available | **KEEP** — schema 20 enumerates every new export collection and rejects retired Learning Target collections; `tests/schema.mjs` covers the current backup contract. |
| `src/sync.js` | modified | 19 | 5 | available | **KEEP / REVIEW LATER FOR SCALE** — adds all new cloud-owned collections to record counts and blocks sync/restore/metrics in sample and scratch workspaces; journal data remains local. DB event-type audit found no missing trigger for any cloud-synced collection. Full session/revision history currently syncs; monitor cloud growth before adding compaction or pruning. |
| `src/systemMessages.js` | added | 548 | 0 | available | **SIMPLIFY / KEEP** — removed the write-only `expiresAt` property (three writes, zero reads); timeout handle remains the sole expiry mechanism. The workspace-scoped guidance controller has live Scheduler callers and browser lifecycle/controls tests. |
| `src/tools/assessmentModel.js` | added | 133 | 0 | available | **SIMPLIFY / KEEP** — assessment-specific API now delegates to the shared strict date-only parser; year 0001–9999, year-zero rejection and impossible-date behaviour remain covered. |
| `src/tools/assessmentPriorityPolicy.js` | added | 104 | 0 | available | **FIX / CALIBRATION OPEN** — corrected a second early-ISO-year bug in dateOrdinal; caller still caps live Topic contribution at 8 while default 80 remains explicitly provisional and uncalibrated. |
| `src/tools/attemptTimingPolicy.js` | added | 232 | 0 | available | **KEEP / INVESTIGATE** — live question- and analysis-duration estimators are used by Exam Questions/Scheduler. `interpretQuestionTimingChange` is tested but has no production caller; retain as the explicitly requested optional faster/stronger feedback hook, but do not claim that feedback is currently surfaced. |
| `src/tools/commitmentWorkloadPolicy.js` | added | 134 | 0 | available | **SIMPLIFY / KEEP** — called by Scheduler; projects recurring obligations without inventing duration or hard time blocks; now reuses the canonical date-only parser rather than duplicating calendar validation. |
| `src/tools/dailyWorkloadEnvelopePolicy.js` | added | 284 | 0 | available | **KEEP** — live Scheduler workload envelope; combines essential floor, available capacity, optional stretch and history-based estimates without inventing hard blocks. |
| `src/tools/errorLogModel.js` | added | 93 | 0 | available | **KEEP** — canonical bounded Error Log entry model validates source/target kinds, existing mistake taxonomy, timestamps and Topic links; exam attempts produce separate per-part/category entries. Unit, IndexedDB and browser workflows cover creation, editing, deletion and backup. |
| `src/tools/errorLogTool.js` | added | 191 | 0 | available | **KEEP** — live Error Log UI has subject/Topic/category/source filters, safe escaped rendering, edit and delete flows, and source-context navigation; browser acceptance covers filtering, editing, deletion and navigation. |
| `src/tools/essentialWorkPolicy.js` | added | 311 | 0 | available | **FIX / KEEP** — canonical parser now validates ISO calendar dates without local `Date(year,...)` remapping; reused by Todo, commitment and assessment date paths. Core essential-work classifier remains the source of truth. |
| `src/tools/examQuestionEvidence.js` | added | 327 | 0 | available | **FIX** — marks and timing are correctly separated, but marked 0/0 evidence produced a null score; now scored outcomes require a positive denominator. |
| `src/tools/examQuestionModel.js` | added | 300 | 0 | available | **SIMPLIFY / KEEP** — versioned question snapshots are required for attempt interpretation; historical parts are normalized once and reused when validating criteria, removing duplicate work without changing the snapshot contract. Version gaps remain allowed only when no stored attempt references the missing snapshot. |
| `src/tools/examQuestionSelectionPolicy.js` | added | 458 | 0 | available | **KEEP** — live Exam Questions candidate ranking and filtering; separate from record normalisation and mark interpretation, with focused policy tests. |
| `src/tools/examQuestionTool.js` | added | 1599 | 0 | available | **KEEP** — live Exam Questions UI, attempt capture, marking revisions, content-version handling, timing and Error Log integration; mounted by `main.js`. |
| `src/tools/examQuestionTrackerAnalytics.js` | added | 360 | 0 | available | **KEEP** — live Tracker projection for exam attempts, topic/part performance and lost-mark reasons; imported by `trackerTool.js` and covered by unit/browser tests. |
| `src/tools/learnerProfilePolicy.js` | added | 112 | 0 | available | **SIMPLIFY / KEEP** — live Memory profile normalizer and learner-factor update; removed three profile fields (`retentionCurveSlope`, `baseRetentionStrength`, `optimalRepetitionRange`) with no production readers. Legacy values remain preserved as unknown metadata, but are no longer created or updated. |
| `src/tools/learningCoverageBreadthPolicy.js` | added | 142 | 0 | available | **KEEP** — imported by mixed-session policy; adds explicit-Topic coverage diversification while preserving base scores and protecting essential/selected/obligation work. |
| `src/tools/learningSessionLifecycle.js` | added | 517 | 0 | available | **KEEP** — Topic completion now explicitly records `unknown`, not `correct`; no mastery/retrieval repair/Memory obligation is inferred, and lifecycle tests assert this. |
| `src/tools/memoryCandidatePolicy.js` | added | 344 | 0 | available | **FIX / KEEP** — live Scheduler producer for due card/analysis candidates and explainable Memory priority. Risk contribution is supported as an opt-in experiment, but Scheduler now leaves the weight at the policy default of zero pending benchmark improvement. |
| `src/tools/memoryPolicy.js` | added | 290 | 0 | available | **KEEP** — live Memory S/D/U transition, phase classification, priority explanation and route policy; regression tests pin exact pre-M1 coefficients and outputs. |
| `src/tools/memoryQueueScopePolicy.js` | added | 13 | 0 | available | **KEEP** — Memory tool uses it to scope Scheduler-launched queues to the exact target and fail closed when the target is missing; five focused tests. |
| `src/tools/memoryTool.js` | modified | 291 | 332 | available | **FIX / KEEP — REVIEW OPEN** — policy extraction, explicit Topic associations, Error Log capture and Scheduler exact-target scoping are live. Added a fail-closed explanation for deleted scheduled analysis targets, matching the existing card path; broader changed-section review continues. |
| `src/tools/microSessionPolicy.js` | added | 273 | 0 | available | **KEEP** — live finite daily budget, mixed-activity session packing and recovery-break policy; separate from Memory retrieval mathematics and used by the mixed-session composer. |
| `src/tools/mixedLearningSessionPolicy.js` | added | 572 | 0 | available | **KEEP / EXPERIMENTAL BOUNDARY** — live composition of Memory candidates, scoped exam questions, Topic coverage, essential obligations and finite micro-sessions; retention-risk priority remains explicitly disabled by default. |
| `src/tools/retentionCalibrationHistory.js` | added | 107 | 0 | available | **KEEP / EXPERIMENTAL** — deterministic replay of retention observations reconstructs item-local calibration state; used by the session adapter and history tests, not the live SRS interval. |
| `src/tools/retentionCalibrationPolicy.js` | added | 364 | 0 | available | **KEEP / EXPERIMENTAL** — gradual, bounded item-local calibration consumes observed recall outcomes and confidence; it adjusts the forecast model only and does not alter `nextReview`. |
| `src/tools/retentionPredictionModel.js` | added | 586 | 0 | available | **KEEP / EXPERIMENTAL** — produces forecast probabilities and evaluation evidence; explicit module contract prevents it from changing live SRS scheduling. Benchmark remains below simple baselines, so it must not be promoted to production scheduling. |
| `src/tools/retentionSessionAdapter.js` | added | 183 | 0 | available | **KEEP / EXPERIMENTAL** — bridges Scheduler Memory session outcomes into forecast evaluation and deterministic calibration replay; it does not change SRS timestamps. |
| `src/tools/schedulerAvailabilityPolicy.js` | added | 447 | 0 | available | **FIX / KEEP** — live local-time and availability normalisation, DST-aware conversion and slot snapshots; now shares strict date-only validation and handles years 0001–0099 without `Date.UTC` remapping. Separate from session placement and horizon orchestration. |
| `src/tools/schedulerDecisionExplanation.js` | added | 46 | 0 | available | **KEEP** — Scheduler uses it to label policy-provided contributions without recalculating scores; six focused tests cover signs, missing values and malformed entries. |
| `src/tools/schedulerHorizonPlanningPolicy.js` | added | 662 | 0 | available | **KEEP** — live multi-day plan orchestration and immutable revision-manifest construction; consumes trigger/watermark policy versions and delegates slot placement. |
| `src/tools/schedulerReplanTriggerPolicy.js` | added | 135 | 0 | available | **KEEP** — live classification of expected session saves, remote refreshes and material source changes; separate from diff calculation and source watermark comparison. |
| `src/tools/schedulerRevisionDiffPolicy.js` | added | 197 | 0 | available | **KEEP** — live semantic diff between Scheduler plan revisions; consumed by Scheduler history UI and distinct from reservation/trigger policies. |
| `src/tools/schedulerRevisionReservationPolicy.js` | added | 188 | 0 | available | **KEEP** — live reservation collection and sequence-conflict detection for re-planning; distinct from session placement and manifest generation. |
| `src/tools/schedulerSessionPlacementPolicy.js` | added | 356 | 0 | available | **KEEP** — live single-day and horizon-wide session placement; consumes availability snapshots and prevents overlapping/over-capacity placements. |
| `src/tools/schedulerSourceAdapter.js` | added | 343 | 0 | available | **FIX / KEEP** — live normalisation of Todo, commitment, timer and mind-map source signals into Scheduler candidates; now uses canonical date-only validation rather than a local Date round-trip that rejected early ISO years. Distinct from source-watermark materiality. |
| `src/tools/schedulerSourceWatermarkPolicy.js` | added | 342 | 0 | available | **KEEP** — live per-source watermarks and materiality comparison prevent unrelated/no-op changes from causing replans; tested independently and consumed by horizon manifests. |
| `src/tools/schedulerTodoFinishPolicy.js` | added | 182 | 0 | available | **FIX / KEEP** — live post-session Todo finish suggestions and response suppression; now uses ISO UTC day arithmetic rather than `Date.UTC`'s 0–99 year remapping. Does not convert obligations into timed blocks. |
| `src/tools/schedulerTool.js` | added | 4320 | 0 | omitted | **SIMPLIFY / FIX** — removed 37-line shadowed duplicate `questionDurationEstimates()` declaration; removed both explicit retention-risk weight 15 overrides so provisional predictor evidence no longer affects live candidate ranking. Latest upstream Scheduler changes preserved. |
| `src/tools/sessionProgressPolicy.js` | added | 37 | 0 | available | **KEEP** — Memory tool uses it to distinguish first-pass completion, queued-entry exhaustion and in-flight current-card work; seven focused tests. |
| `src/tools/sessionRepairPolicy.js` | added | 106 | 0 | available | **KEEP / LIVE** — imported by `learningSessionLifecycle.js` to select the finite end-of-first-pass repair sweep and classify the bounded additional attempt into resolved/another-opportunity/future-obligation outcomes; Scheduler invokes that lifecycle. |
| `src/tools/taskChecklistModel.js` | added | 490 | 0 | available | **KEEP** — canonical embedded checklist and learner-validated work-interval state machine; provisional elapsed time is not treated as effort evidence until confirmed/adjusted. `tasksTool` and DB normalisation/append-only validation call it directly. |
| `src/tools/taskEffortPolicy.js` | added | 308 | 0 | available | **KEEP** — live Tasks/Scheduler recommendation uses explicit learner-supplied comparable groups, completed children and learner-confirmed intervals; robust median/MAD policy abstains on sparse or inconsistent evidence rather than inventing durations. |
| `src/tools/taskSuggestionResponseModel.js` | added | 143 | 0 | available | **FIX / KEEP** — Scheduler uses append-only response history to suppress repeated Todo suggestions; now reuses the shared date-only parser and avoids `Date.UTC` remapping for years 0001–0099. |
| `src/tools/tasksModel.js` | modified | 20 | 0 | available | **KEEP** — shared local-date bucketing, ordering, explicit importance and essential override helpers are consumed by Tasks and effort policies; pure unit tests cover date boundaries, grouping and unknown-value semantics. |
| `src/tools/tasksTool.js` | modified | 518 | 2 | available | **KEEP** — live Tasks UI for Todo/checklist lifecycle, recurring commitments, work timing, learner corrections and Scheduler integration; browser acceptance covers the distinct flows. |
| `src/tools/todoEssentialWorkloadPolicy.js` | added | 91 | 0 | available | **KEEP / SIMPLIFY** — live Scheduler caller projects only qualifying open Todo obligations with unknown duration; reuses canonical date parser and keeps obligations out of timed sessions. |
| `src/tools/topicEvidencePolicy.js` | added | 106 | 0 | available | **FIX / KEEP** — live Scheduler projection; same-attempt parts mapped to one Topic now aggregate by awarded/available marks, with question-level ratio fallback when no Topic-specific part marks exist. |
| `src/tools/topicModel.js` | added | 70 | 0 | available | **KEEP / TIDY** — canonical Topic identity/revision-event model; no mastery field. Revision-day calculation uses local wall-clock day, so confirm timezone semantics before using it for cross-device analytics. |
| `src/tools/topicRevisionPolicy.js` | added | 94 | 0 | available | **KEEP** — called by Scheduler; ranks unrecorded/older revision, learner priority/weakness, explicitly mapped upcoming assessments and linked practice evidence, with subject spread and explanations. |
| `src/tools/trackerTool.js` | modified | 214 | 1 | available | **KEEP** — live Tracker UI now consumes exam-question analytics alongside existing subject/course data; browser test verifies the new projection without duplicating the analytics model. |
| `tests/README.md` | modified | 39 | 17 | available | **KEEP** — accurately documents the maintained model, IndexedDB, Playwright and Qt verification layers, their coverage and release boundaries; explicitly labels retention predictor experimental. |
| `tests/assessment-storage.test.mjs` | added | 150 | 0 | available | **KEEP** — verifies Assessment CRUD, strict date/provenance validation, Topic association integrity and atomic backup replacement. |
| `tests/assessmentModel.mjs` | added | 104 | 0 | available | **KEEP / EXTEND** — provenance, explicit Topic association, leap-date and invalid-input tests; early-year cases now protect the shared parser through the assessment API. |
| `tests/assessmentPriorityPolicy.mjs` | added | 130 | 0 | available | **KEEP / EXTEND** — tests explicit associations, urgency monotonicity, status/provenance gates, tie-breaking, profile bounds and the 0099→0100 calendar boundary. |
| `tests/attemptTimingPolicy.mjs` | added | 122 | 0 | available | **KEEP** — protects trustworthy timing samples, hierarchical duration estimation, response-time bounds and the optional timing-change interpretation hook. |
| `tests/browser/account_lifecycle.py` | modified | 1167 | 1 | available | **FIX / KEEP** — shared `open_tool()` waits for the asynchronously launched first-use tour before tool interaction; added failure-only activation diagnostics (readiness flags, active DB, token presence boolean, backend paths and browser errors) after two intermittent timeouts. The next run passed with the original 45-second assertion unchanged. |
| `tests/browser/error_log.py` | added | 145 | 0 | available | **KEEP** — real-browser Error Log creation, filtering, editing/deletion and exam/memory-origin evidence flows. |
| `tests/browser/exam_question_mark_scheme_criteria.py` | added | 256 | 0 | available | **KEEP** — real-browser structured mark-scheme criteria, alternative groups, awarded marks and marking revision behaviour. |
| `tests/browser/onboarding_sample_workspace.py` | added | 557 | 0 | available | **FIX / KEEP — VERIFICATION PENDING** — test now waits for the explicit initial-sync success signal before snapshotting the account outbox and proves the real record reached the backend; strict outbox equality and sample-isolation assertions remain. |
| `tests/browser/scheduler_obligation_source_changes.py` | added | 0 | 0 | omitted | **KEEP** — verifies Todo/commitment source changes replan only when material and preserve session obligations. |
| `tests/browser/scheduler_replanning.py` | added | 0 | 0 | omitted | **KEEP / EXTEND — VERIFICATION PENDING** — existing deleted-card isolation scenario now also exercises a deleted analysis target; asserts no unrelated Memory items leak and both session records remain exact. |
| `tests/browser/scheduler_revision_history.py` | added | 0 | 0 | omitted | **KEEP** — exercises user-visible Scheduler revision history, semantic diffs and saved plan inspection. |
| `tests/browser/scheduler_source_watermark.py` | added | 0 | 0 | omitted | **KEEP** — verifies durable source watermarks across reloads and no-op/materiality boundaries in a real browser. |
| `tests/browser/system_messages.py` | added | 0 | 0 | omitted | **KEEP** — verifies actionable Topic guidance, persistent dismissal, pause/resume, auto-expiry, disable/enable, safe text rendering and bounded stack; 278 lines fetched. |
| `tests/browser/tasks_checklist.py` | added | 0 | 0 | omitted | **KEEP** — exercises checklist completion, work timing, interruption/recovery and learner-confirmed duration correction. |
| `tests/browser/topic_revision.py` | added | 0 | 0 | omitted | **KEEP** — 314-line live user journey covers Topic CRUD/priority/weakness/revision, mapped assessments, Memory and Exam associations, reload and workspace persistence; actual source fetched. |
| `tests/browser/tracker_question_analytics.py` | added | 0 | 0 | omitted | **KEEP** — verifies the new Exam Question analytics projection in Tracker with real persisted attempts and marks. |
| `tests/commitmentWorkloadPolicy.mjs` | added | 0 | 0 | omitted | **KEEP / EXTEND** — protects open/done/skipped/future commitment semantics, no invented time/duration, deterministic ordering and now the 0099 calendar boundary; 155 lines fetched. |
| `tests/dailyWorkloadEnvelopePolicy.mjs` | added | 0 | 0 | omitted | **KEEP / EXTEND** — 20 tests cover target/floor/stretch separation, variability, readiness, opt-in gates, unknown duration, duplicates, invalid thresholds and finite outputs. |
| `tests/dailyWorkloadScenarioMatrix.mjs` | added | 0 | 0 | omitted | **KEEP** — scenario matrix checks capacity boundaries, overload and mixed obligation combinations beyond individual unit cases. |
| `tests/dailyWorkloadSelectionPolicy.mjs` | added | 0 | 0 | omitted | **KEEP** — tests candidate selection and ordering under the finite workload envelope. |
| `tests/errorLogModel.mjs` | added | 0 | 0 | omitted | **KEEP** — direct model coverage for Memory and Exam Question source links, taxonomy validation, inherited Topic/subject/part context and separate IDs per recorded mistake. |
| `tests/essentialWorkPolicy.mjs` | added | 0 | 0 | omitted | **KEEP / EXTEND** — existing workload-floor semantics plus direct tests for valid early ISO years, year-zero rejection and impossible dates in the shared parser. |
| `tests/exam-question-storage.test.mjs` | added | 0 | 0 | omitted | **KEEP** — IndexedDB storage contract for question records, immutable attempts and backup replacement. |
| `tests/examQuestionEvidence.mjs` | added | 219 | 0 | available | **KEEP / EXTEND** — comprehensive attempt/marking/timing/provenance tests; added zero-denominator rejection for overall and part marks. |
| `tests/examQuestionMarkingRevision.mjs` | added | 0 | 0 | omitted | **KEEP** — protects append-only marking revisions, corrected marks and historical attempt interpretation. |
| `tests/examQuestionModel.mjs` | added | 0 | 0 | omitted | **KEEP** — tests question normalisation, version history, provenance, criteria links and malformed snapshot rejection. |
| `tests/examQuestionSelectionPolicy.mjs` | added | 0 | 0 | omitted | **KEEP** — protects question eligibility, subject/Topic association, prioritisation and deterministic selection. |
| `tests/examQuestionTrackerAnalytics.mjs` | added | 0 | 0 | omitted | **KEEP** — protects score/part aggregation, Topic evidence, lost-mark reasons and separation of attempted versus unattempted questions. |
| `tests/learnerProfilePolicy.mjs` | added | 0 | 0 | omitted | **KEEP** — tests default profile, deep merge, scalar bounds, null/invalid handling, gradual factor updates and input immutability. |
| `tests/learning-evidence-profile-merge.test.mjs` | added | 0 | 0 | omitted | **KEEP** — protects learner-profile merge semantics and prevents profile state loss during sync reconciliation. |
| `tests/learning-evidence-storage.test.mjs` | modified | 0 | 0 | omitted | **KEEP** — extends IndexedDB evidence persistence tests for explicit Topic associations and profile/session data. |
| `tests/learning-session-storage.test.mjs` | added | 0 | 0 | omitted | **KEEP / RESOLVED IN RELEASE BASE** — current integration already includes Topic-session save/read and sync-upsert coverage; audit branch no longer duplicates it. |
| `tests/learningAllocationSimulation.mjs` | added | 0 | 0 | omitted | **KEEP / EXPERIMENTAL VALIDATION** — deterministic simulation compares finite allocation behaviour across learner/workload scenarios; it is not a production runtime module. |
| `tests/learningCoverageBreadthPolicy.mjs` | added | 120 | 0 | omitted | **KEEP / FIXED** — meaningful coverage cases; was absent from `tests/run.mjs`, now wired into the standard harness on the audit branch. |
| `tests/learningEvidence.mjs` | modified | 0 | 0 | omitted | **KEEP** — extends evidence projection tests for source-specific Memory/Exam events and Topic association without inferred mastery. |
| `tests/learningSessionLifecycle.mjs` | added | 0 | 0 | omitted | **KEEP** — lifecycle tests include Topic completion without mastery/retrieval repair and stopping without a Memory obligation. |
| `tests/memoryCandidatePolicy.mjs` | added | 360 | 0 | available | **KEEP** — protects due/future candidate filtering, explainable S/D/U ordering, item-local forecast evaluation and explicitly opt-in risk weighting. |
| `tests/memoryPolicy.mjs` | added | 239 | 0 | available | **KEEP** — pins exact current phase thresholds, S/D/U transition math, interval multipliers, priority contributions and bounded reinsertion behaviour. |
| `tests/memoryQueueScopePolicy.mjs` | added | 49 | 0 | available | **KEEP** — five distinct queue-scope invariants protect standalone behaviour and fail-closed Scheduler targeting. |
| `tests/microSessionPolicy.mjs` | added | 273 | 0 | available | **KEEP** — covers availability ceilings, historical capacity estimates, essential-first packing, finite session limits and recovery-break decisions. |
| `tests/mixedLearningSessionPolicy.mjs` | added | 533 | 0 | available | **KEEP** — covers mixed Memory/Exam planning, topic coverage, workload floors, recurring commitments, unknown-duration obligations and optional stretch. |
| `tests/onboarding.mjs` | added | 22 | 0 | available | **SIMPLIFY / KEEP** — removed duplicate helper-only assertions; canonical path defaults and missing-tool filtering remain tested. |
| `tests/retentionCalibrationHistory.mjs` | added | 199 | 0 | available | **KEEP** — protects deterministic replay, source ordering, malformed-event rejection and item-local state reconstruction. |
| `tests/retentionCalibrationPolicy.mjs` | added | 266 | 0 | available | **KEEP** — tests bounded updates, gradual convergence, confidence weighting and separation from live SRS intervals. |
| `tests/retentionPredictionBenchmark.mjs` | added | 959 | 0 | available | **KEEP / EXPERIMENTAL EVIDENCE** — compares the predictor against fixed and pooled baselines; its negative result is important release evidence, not a claim of model superiority. |
| `tests/retentionPredictionModel.mjs` | added | 310 | 0 | available | **KEEP** — protects calibration inputs, prediction bounds, uncertainty handling and no-live-SRS mutation. |
| `tests/retentionSessionAdapter.mjs` | added | 234 | 0 | available | **KEEP** — verifies session-event mapping, item-local forecast evaluation and replay determinism. |
| `tests/run.mjs` | modified | 109 | 10 | available | **FIX** — added missing coverage-breadth suite; runner now reports 1,331 assertions passing. |
| `tests/scheduler-plan-revision-storage.test.mjs` | added | 263 | 0 | available | **KEEP** — IndexedDB persistence, sequence collisions, immutable manifests and replacement semantics for Scheduler plan revisions. |
| `tests/schedulerAvailabilityPolicy.mjs` | added | 294 | 0 | available | **KEEP / EXTEND** — covers local-time conversion, DST spring/autumn transitions, invalid dates, blocked windows, zero availability and the 0099 UTC wall-clock resolution boundary. |
| `tests/schedulerDecisionExplanation.mjs` | added | 81 | 0 | available | **KEEP** — six cases protect policy-contribution explanation, unknown values and safe fallbacks. |
| `tests/schedulerHorizonPlanningPolicy.mjs` | added | 294 | 0 | available | **KEEP** — protects multi-day plan construction, source snapshots, revision manifests and bounded horizon behaviour. |
| `tests/schedulerHorizonScenarioMatrix.mjs` | added | 609 | 0 | available | **KEEP** — broad scenario matrix for DST, unavailable days, commitments, overload, blocked windows and replan edge cases. |
| `tests/schedulerPlanRevisionManifest.test.mjs` | added | 532 | 0 | available | **KEEP** — unit contract for stable plan manifests, source evidence, revision provenance and bounded diff payloads. |
| `tests/schedulerReplanTriggerPolicy.mjs` | modified | 44 | 4 | available | **KEEP** — protects trigger classification and guards against replanning on expected session saves or irrelevant remote refreshes. |
| `tests/schedulerRevisionDiffPolicy.mjs` | added | 179 | 0 | available | **KEEP** — tests semantic revision diffs, unchanged/changed items and stable identifiers. |
| `tests/schedulerRevisionReservationPolicy.mjs` | added | 215 | 0 | available | **KEEP** — tests reservation collection, conflict detection and deterministic sequence handling. |
| `tests/schedulerSessionPlacementPolicy.mjs` | added | 323 | 0 | available | **KEEP** — covers non-overlap, capacity constraints, placement order and cross-horizon scheduling. |
| `tests/schedulerSourceAdapter.mjs` | added | 235 | 0 | available | **KEEP / EXTEND** — tests source projection for Todo, commitments, timer workload and mind-map associations, including valid and impossible early-year due dates. |
| `tests/schedulerSourceWatermarkMateriality.mjs` | added | 113 | 0 | available | **KEEP** — focused tests for material versus irrelevant source mutations. |
| `tests/schedulerSourceWatermarkPolicy.mjs` | added | 583 | 0 | available | **KEEP** — protects source-specific watermarks, event identity, idempotence and replan materiality. |
| `tests/schedulerTodoFinishPolicy.mjs` | added | 368 | 0 | available | **KEEP / EXTEND** — tests finish suggestions, learner responses, suppression windows, idempotent lifecycle behaviour and response fairness across the 0099→0100 boundary. |
| `tests/schema.mjs` | modified | 47 | 44 | available | **KEEP** — verifies schema 20 required collections, strict current dataset shape and rejection of retired Learning Target collections. |
| `tests/sessionProgressPolicy.mjs` | added | 117 | 0 | available | **KEEP** — seven cases distinguish queue exhaustion, unique first-pass work, graded requeues, surprise-pool and current-card states. |
| `tests/sessionRepairPolicy.mjs` | added | 97 | 0 | available | **KEEP** — direct tests for the finite repair-sweep selection and bounded retry classification used by the live learning-session lifecycle. |
| `tests/sync-recovery.test.mjs` | modified | 64 | 0 | available | **KEEP** — extends sync recovery/outbox tests for new cloud-owned collections and isolated-workspace restrictions. |
| `tests/systemMessages.mjs` | added | 76 | 0 | available | **KEEP** — pure message validation, priority, cooldown and rate-limit tests; browser integration is in `tests/browser/system_messages.py`. |
| `tests/task-checklist-storage.test.mjs` | added | 454 | 0 | available | **KEEP** — IndexedDB checklist invariants, stable child IDs, timing event history and interruption/recovery state. |
| `tests/task-suggestion-response-storage.test.mjs` | added | 168 | 0 | available | **KEEP** — persistence/idempotence for learner responses and date-scoped suppression of Scheduler Todo suggestions. |
| `tests/taskChecklistModel.mjs` | added | 271 | 0 | available | **KEEP** — exercises stable child identity, completion gate, provisional timing, learner confirmation/correction, interruption and recovery, append-only events and summary projection. |
| `tests/taskEffortPolicy.mjs` | added | 351 | 0 | available | **KEEP** — tests minimum sample threshold, comparable cohort scoping, median estimate, multi-interval aggregation, outlier retention and explicit abstention under variability. |
| `tests/taskSuggestionResponseModel.mjs` | added | 120 | 0 | available | **KEEP / EXTEND** — protects append-only opened/deferred/dismissed response semantics, progress-sensitive cooldowns and now the 0099→0100 date boundary. |
| `tests/tasks.mjs` | modified | 21 | 1 | available | **KEEP** — covers task bucketing, ordering, local date keys, explicit importance/essential override and unknown-value behaviour. |
| `tests/todoEssentialWorkloadPolicy.mjs` | added | 204 | 0 | available | **KEEP** — covers qualification, exclusions, learner overrides, invalid dates, deterministic de-duplication and separation from timed sessions; now directly tests the shared date parser. |
| `tests/topic-storage.test.mjs` | added | 233 | 0 | available | **KEEP** — broad storage/sync/merge/isolation suite; subject-merge test explicitly protects historical revision provenance. |
| `tests/topicModel.mjs` | added | 44 | 0 | available | **KEEP / EXTEND** — covers identity, bounded priority, self-report semantics, timestamps and revision-day summary; add invalid timestamp/ timezone-edge cases if revisionDays becomes a key scheduling input. |
| `tests/topicRevisionPolicy.mjs` | added | 78 | 0 | available | **KEEP / EXTEND** — covers active filtering, priority, weakness, mapped assessments, source-specific evidence and no mastery inference; now covers mark-weighted same-Topic multi-part aggregation and question-level fallback. |
| `tools/error-log.html` | added | 48 | 0 | available | **KEEP** — live Error Log template consumed by `errorLogTool.js`; fields and actions have matching controller references. |
| `tools/exam.html` | added | 392 | 0 | available | **KEEP** — live Exam Questions template consumed by `examQuestionTool.js`; question, attempt and marking controls map to controller selectors. |
| `tools/memory.html` | modified | 14 | 2 | available | **KEEP** — live Memory template; Scheduler target-missing notice, session return and mistake-capture controls are consumed by `memoryTool.js`. |
| `tools/scheduler.html` | added | 381 | 0 | available | **KEEP** — live Scheduler template for planning, saved sessions, revision history and decision explanations; controller selectors have production callers. |
| `tools/tasks.html` | modified | 143 | 2 | available | **KEEP** — live Tasks template for checklist timing, commitments, Todo completion and correction flows; consumed by `tasksTool.js`. |
| `tools/tracker.html` | modified | 48 | 1 | available | **KEEP** — live Tracker template; the new exam analytics section is populated by `trackerTool.js` using the separate analytics model. |

### Audit execution rules

1. Review every new file in full; review every changed hunk in modified files and inspect surrounding callers/contracts where needed.
2. Do not infer justification from test existence, prior PR acceptance, feature labels or comments.
3. A KEEP verdict needs a concrete responsibility and a demonstrated caller/user requirement. SIMPLIFY/MERGE/REMOVE needs a safe change and regression evidence. INVESTIGATE means evidence is incomplete.
4. Tests are audited for independent invariants, meaningful assertions, realistic failure modes, duplicate coverage and maintenance cost.
5. Large or patch-omitted files must be fetched by exact path and inspected in numbered chunks. Missing patch data is not a pass.
6. Record exact file/line references, findings, decisions, and verification in the ledger. Update the target SHA whenever the release branch advances.
7. Do not edit PR #86, merge/deploy/tag it, or touch historical/showcase branches during this audit.


## Batch A — onboarding, guidance and timing (reviewed 2026-12-19T22:47:37.073Z)

### Release snapshot
- PR #86 head at the start of this batch: `fd5ea64e39f00e002d1afa74ddb77f67ef64f4c9` (re-fetch before the next write; the branch is moving).
- PR #86 API aggregate at this snapshot: 149 files, +45524 / -564.
- Audit PR #87 head before this batch: `cbba76c84aa692c28b27bdb6f80669b80c0e57cb`.
- Source edits in this batch exist only on `audit/release-86-complete-file-inventory`; PR #86 was not modified.

### File verdicts

| File | Verdict | Evidence and decision |
|---|---|---|
| `src/onboarding.js` | **SIMPLIFY** | The setup UI emits persona buttons with `data-persona`, tool launch buttons with `data-open-tool`, and theme/mode controls. It does not emit any `data-select` control or individual `.nn-onboard-tool` cards. The `data-select` click branch and its tool-grid/tool-card CSS were unreachable. Removed those remnants only; kept persona selection, path-specific starter pins, theme controls, finish/skip flow, sample workspace, catalogue, and tool-open/pin/unpin behaviour. Browser tests exercise persona-specific pins and full catalogue availability. Exact-head CI is still required after the audit branch change. |
| `src/interfaceTour.js` | **KEEP** | The onboarding controller has one live caller; five steps target the workspace, catalogue, subjects, active tool and profile. Per-database state supports skip/completion/replay; code includes a missing-target fallback, Escape dismissal and guarded focus restoration. Browser coverage now exercises five-step completion, back, Escape, replay and focus restoration. The global key listener is installed once for the app-lifetime controller; no repeated mount path exists. Visual review and a dedicated missing-target browser case remain optional polish, not blockers to necessity. |
| `tests/onboarding.mjs` | **KEEP** | Pure-helper tests cover database-scoped setup state, starter pins, all three persona paths, unknown/missing tool filtering, malformed selection, and whether first-use setup should interrupt an existing workspace. They do not exercise DOM rendering or tour lifecycle. |
| `tests/browser/onboarding_sample_workspace.py` | **KEEP / FIXED RACE** | Covers guest skip, local-profile non-interruption, authenticated scratch entry, persona selection, catalogue availability, scratch reset, account return and sample isolation. The test now waits for initial sync success before snapshotting the account outbox and verifies the real record reached the backend; the strict isolation assertion remains. Its length reflects distinct end-to-end lifecycle stages, not duplicate fixtures. |
| `src/tools/attemptTimingPolicy.js` | **KEEP / INVESTIGATE** | Live estimators are called by Exam Questions and Scheduler. `interpretQuestionTimingChange` is only referenced by its tests; it matches the requested optional speed/score feedback idea but is not currently surfaced. Keep the policy hook pending a deliberate UI integration decision; do not treat it as delivered functionality. The hierarchy JSDoc was moved to the question estimator; no runtime behaviour changed. |
| `src/systemMessages.js` | **SIMPLIFY / KEEP** | One workspace-scoped controller is created by `main.js`; Scheduler publishes evidence-based guidance. Unit and browser tests cover priority/capacity, cooldown/rate limits, scope, action focus, persistent dismissal, pause/resume, automatic pause expiry, disable/enable, safe text rendering and stable-ID refresh. The unused write-only `expiresAt` field was removed; timeout handles own expiry. |
| `tests/systemMessages.mjs` | **KEEP** | Pure-policy tests cover normalization, invalid input, stable-ID refresh, cooldown, source frequency, priority eviction and suppression. Browser coverage is in `tests/browser/system_messages.py`; no duplicate test harness is needed. |
| `src/tools/topicEvidencePolicy.js` | **FIX / KEEP** | Live Scheduler projection; Memory grades and exam attempt/part marks remain separate sources, and same-attempt parts for one Topic now use a mark-weighted aggregate with question-level fallback. No mastery field is inferred. |
| `docs/phase-2-repair-plan.md` | **INVESTIGATE** | Contains useful bounded repair scope and observed root causes, but cites a stale baseline SHA and stale checkboxes (tour code/tests are now present). Root README says documentation/architecture notes are deliberately kept private. User explicitly requested durable audit records in this repository, so `docs/release-86-audit.md` is a deliberate exception; do not assume that request makes every internal planning document suitable for the release tree. Refresh, relocate or remove this file after checking whether its work remains active. |

### Cleanup applied on the audit branch

- `src/onboarding.js`: deleted the unused `data-select` event path, unused `.nn-onboard-tool`/tool-group styling and now-unreferenced tool-grid responsive selector. No rendered user control was removed because none existed.
- `src/tools/attemptTimingPolicy.js`: corrected the misplaced JSDoc attachment. No executable statements changed.
- These edits are not yet considered verified until the audit PR's exact-head workflow results are inspected.

### Remaining evidence gaps from this batch

- Tour lifecycle/keyboard/replay/fallback behaviour needs browser tests or a deliberate decision to keep the tour minimal.
- The claim that system guidance is useful must be validated against actual callers and user experience; a large controller is not justified by policy tests alone.
- Check whether the onboarding wizard's persona/tool selection wording accurately describes the control the learner actually receives.
- Inspect `src/main.js` call sites that construct/publish system messages and the demo/scratch scope transitions before final verdict.


## Batch B — contextual guidance, obligations and timing call graph (reviewed 2026-12-19T22:48:09.535Z)

- Release head at batch start: `81fa61056a7b6a061b208843f753bc278edaba21`; aggregate PR totals: 149 files, +45547 / -564. Audit head before batch: `0daa7d87193c1d67fc82574218a2f61633e8f75b`.
- `src/main.js` constructs the guidance controller once on DOMContentLoaded (around line 3675), exposes it for browser integration, and triggers one evidence-based Scheduler Topic starter message when the selected workspace has subjects but no active Topic. The message action scrolls to and focuses the relevant Topic field.
- `tests/browser/system_messages.py` is substantial integration coverage, not just a smoke check: it tests Scheduler guidance and action focus, workspace-persistent dismissal, pause/resume, pause auto-expiry under a controlled timer, disable/enable, plain-text rendering, max-four stack, priority eviction and stable-ID refresh. This supports KEEP for the controller; its 549-line size is not automatically bloat when its behaviours are actually called and verified.
- `src/tools/attemptTimingPolicy.js` is not orphaned: `src/tools/examQuestionTool.js` imports `estimateQuestionDurationMs` for the question practice queue, while `src/tools/schedulerTool.js` imports that estimator and `estimateMemoryActivityDurations`. Scheduler calls the question estimator in its question-duration pipeline and analysis-duration estimates in two planning paths. The policy bridges actual evidence to estimated workload.
- `src/tools/commitmentWorkloadPolicy.js` is imported by `schedulerTool.js`; the shared seven-day lookahead is used by availability horizon, recurring commitment projection, upcoming-commitment UI and session metadata. It deliberately leaves unknown duration/time unknown, so it does not duplicate Todo timed placement.
- No runtime simplification is justified yet for the system-message controller, timing estimator, or commitment projector. Keep their behaviours while checking parameter semantics and tests; do not merge modules solely to reduce file count.


## Batch C — Scheduler duplicate-definition audit (reviewed 2026-12-19T22:48:59.539Z)

- Release head at batch start: `bb5b3c2aa0bd12268d361b9875bea00e29be18aa`; audit head before sync: `5a07937f1e5ea44bf4100b2eca69d596d0149300`.
- `src/tools/schedulerTool.js` originally contained two same-scope function declarations named `questionDurationEstimates(subjectId)` at lines 940 and 3716. The function is called once from the plan-building path (original line 2776). In JavaScript's function declaration instantiation, the later same-scope declaration supplies the binding; the earlier 37-line implementation was unreachable and could never be selected by that call.
- Removed only the earlier 37-line declaration from the audit branch. The later implementation and the call site are unchanged. This eliminates dead code without changing runtime behaviour or the selected implementation.
- Re-scanned all function declarations in the resulting `schedulerTool.js`: no duplicate named function declarations remain.
- Verification still required: exact-head syntax/CI plus Scheduler scenario/browser suite. This is not yet a behaviour sign-off.


## Batch D — test-harness inclusion audit (reviewed 2026-12-19T22:50:10.289Z)

- Release head at batch start: `19f2885c8f16db9663355e6472bc55d7fb7b565a`; audit head before sync: `7f517a2f2e4815ecdf1c2b497fd07a592b82dec9`.
- `src/tools/learningCoverageBreadthPolicy.js` is not standalone decoration: `mixedLearningSessionPolicy.js` imports and invokes it while ordering candidates. It applies a diminishing ranking factor to repeat discretionary work from already-covered explicit Topics, without changing base scores or demoting essential, learner-selected or carried-forward work.
- `tests/learningCoverageBreadthPolicy.mjs` includes distinct tests for equal-priority breadth, genuine priority advantages, protected work, multi-group candidates, ungrouped neutrality, deterministic ordering/non-mutation and malformed input.
- The suite's `run()` export was not imported or registered by `tests/run.mjs`. Workflow `.github/workflows/sync-js-check.yml` invokes `node tests/run.mjs`; it does not separately execute this file. The test file has a direct-execution guard, but no evidence showed a workflow calling it directly. Therefore the README's claim that this policy is covered by the maintained runner was false at the release baseline.
- Audit-branch fix: added one import and one suite entry to `tests/run.mjs`. No policy logic changed. Verification awaits exact-head CI.


## Batch E — CI diagnosis and fresh-workspace tour handling (reviewed 2026-12-19T22:56:56.157Z)

- Release PR #86 head used for this review snapshot: `6d43a04b9fec96c87818bc2dadd8df4ae3f75b1a`; PR aggregate: 149 files, +45769 / -564. Audit PR #87 head before this note: `852ad52bd4f04829b29a906622d62cd1e74aa31a`.
- The standard policy runner now includes `learningCoverageBreadthPolicy.mjs`; in workflow run `50550434005` it reports **1,331 assertions passed, 0 failed** (9 more than the prior 1,322-assertion run).
- The browser workflow then failed in `tests/browser/account_lifecycle.py`: the first-use tour is launched asynchronously in the `finally()` after account activation, after `assert_ready()` can already return. The earlier dismissal placed directly after `assert_ready()` ran too early; the test log still showed the tour panel intercepting the Exam Questions save button.
- Corrected the test setup by moving the dismissal into the shared `open_tool()` helper, after its onboarding-skip handling and initial workspace settling. When the non-hidden tour exists, the helper clicks its explicit Skip control and waits for the tour root to become `aria-hidden=true` before clicking a tool. This keeps the first-use tour intact and lets unrelated account-lifecycle scenarios proceed through the intended UI.
- The earlier tour INVESTIGATE verdict is superseded by the current five-step browser journey: completion, back, Escape, replay and focus restoration are exercised. The missing-target fallback is implemented and code-reviewed, though it does not have a dedicated browser assertion.
- The fresh test workflow from the corrected helper must pass on the latest audit head before browser coverage can be signed off. Earlier CI failures remain documented as historical evidence; do not report the browser suite as green until the latest run completes.
- The audit branch is kept on the exact release head via merge-preserving sync commits. The audit PR diff should contain only this ledger and the explicitly listed six file-level audit changes; verify with compare before each new batch.


## Batch F — Topic session persistence contract (reviewed 2026-12-19)

- Release PR #86 snapshot: `e3810b4fe036694769d92a80f381b1b141beed9f`; aggregate 149 changed files, +45840 / -564.
- CI progressed after the delayed-tour helper was moved: the browser test no longer failed on the Exam Questions button. It reached Scheduler planning and failed with `Unsupported learning-session activity: topic` when the session snapshot was persisted.
- Root cause was verified across producer, lifecycle and storage:
  - `topicSessionPlanningPolicy.js` emits stable `topic:<id>` items with `activity: "topic"`, bounded duration and explicit Topic revision metadata.
  - `schedulerTool.js` appends those Topic sessions to the daily plan, renders a Topic-specific runner action, records a Topic revision event and submits a first-pass outcome of `unknown` without claiming mastery.
  - `learningSessionLifecycle.js` accepts explicit Topic activities, excludes them from retrieval repair and does not turn unfinished Topic work into Memory reactivation obligations. Its existing pure tests cover completion and stopping.
  - `db.js::normalizeLearningSessionRecord` contradicted this contract: its allow-list accepted only `memory` and `exam-question`, rejecting a valid planner-produced Topic activity.
- Audit finding was subsequently incorporated into the moving release branch itself: current integration now allows `activity: "topic"` in the persistence normalizer and its `tests/learning-session-storage.test.mjs` contains Topic session save/read/sync-upsert coverage. Those two changes are therefore not duplicated in PR #87; the ledger records them as resolved in the release base. Unknown activity types remain rejected.
- This is an integration-contract defect, not justified complexity. The Topic planner and lifecycle module have real callers and explicit semantics; the persistence validator had simply not kept up with the new activity.
- Exact-head CI is still required to verify the storage regression and full browser journey. Do not mark this issue resolved until the latest frontend workflow passes.
- Audit branch sync commits preserve this review as an overlay on the moving release head. Continue comparing the PR diff to the release base before each batch.

## Batch G — canonical Topic domain, evidence projection and storage integrity (reviewed 2026-12-19)

- PR #86 release head snapshot: `3974f25bd365aba8428cf2992383c3d463f94f63`.
- Ledger reconciliation identified exactly two missing new-file rows in the earlier table: `src/tools/topicSessionPlanningPolicy.js` and `tests/topicSessionPlanningPolicy.mjs`. Both have now been inserted. The table is being checked mechanically against every added path; no added file should be absent.
- `topicModel.js` is a compact canonical model: stable identity, subject ownership, learner-controlled priority/weakness, active/archive state and timestamped self-reported revision events. It intentionally contains no mastery or outcome field. `topicRevisionPolicy.js` consumes the summary and assessment signal; `schedulerTool.js` is its live caller.
- `topicEvidencePolicy.js` is also live via Scheduler. It projects Memory retrieval grades and Exam attempt/part marks independently onto canonical Topics, filters unknown IDs, ignores invalid timestamps and labels the result as activity rather than mastery. It does not rewrite self-reported revision counts.
- Review concern: for each Exam event, a Topic can be linked at question level and through multiple parts. The projection currently updates `latestExamScoreRatio` for each matching part at the same attempt timestamp; if multiple parts map to the same Topic, the last part in source order wins. This is not yet proven wrong because the intended aggregate (latest part, average, or question-level outcome) is unspecified; keep INVESTIGATE and add a deterministic same-Topic multi-part test after deciding the contract.
- `topicRevisionPolicy.js` has a real Scheduler call path and distinct decision inputs: elapsed time since self-reported revision, learner-set priority, weakness, explicitly linked upcoming assessments and associated practice evidence. Its iterative subject penalty is a diversification rule, not a second evidence model.
- `topic-storage.test.mjs` and `topic_revision.py` supply complementary coverage: the former tests storage contracts/transactions/sync/merge/deletion/isolation, while the browser test exercises the learner journey through Scheduler, Memory and Exam capture and a reload.
- A proposed backup rule requiring every revision event's historical subjectId to equal the Topic's current owner was rejected and reverted after CI exposed a valid subject-merge case: Topic ownership moves, but old events intentionally retain their original subject provenance. The existing test `subject merges move topic ownership without rewriting revision provenance` is the correct contract. Do not apply current-owner equality to historical event rows.
- `topicSessionPlanningPolicy.js` and its test are now explicitly accounted for as well; these files were previously present in the inventory but missing their ledger rows.

### Batch G correction

- CI run `50551577803` passed the 1,332-assertion pure policy runner but failed IndexedDB subtest 107: `subject merges move topic ownership without rewriting revision provenance`. The failure was caused by the audit's temporary event-subject/current-owner equality rule, not by the Topic feature.
- Reverted that rule and removed its incorrect regression assertion. The valid storage contract remains: a revision event must reference an existing Topic; its `subjectId` is historical provenance and can differ from the Topic's current subject after an explicit subject merge.
- Kept the separate persistence fix that accepts `activity: "topic"` in learning sessions. That allow-list change does not rewrite Topic event provenance.


### Batch H — release-base reconciliation

- Latest checked release head: `9bb0505c5637f5fa4775d7c87ce45ba98f610fd3`.
- The release branch now contains both Topic activity persistence changes: the allow-list entry and Topic-session save/read/sync-upsert regression test. These were previously carried in the audit branch, but retaining them as duplicate audit diffs would be unnecessary baggage. The audit branch will now use the release versions of `src/db.js` and `tests/learning-session-storage.test.mjs` unchanged.
- Latest Scheduler and account-browser changes were also rebased from the current release files before the audit overlay was refreshed. Only the shadowed 37-line Scheduler declaration and the targeted tour-dismissal helper are retained on the audit side.


## Batch I — current Scheduler activity-mode changes preserved

- Re-anchoring found eight subsequent release commits, including explicit Memory-only / Exam-only Scheduler mode handling and clearer combined-mode Topic explanations. These changes were preserved by rebuilding the Scheduler cleanup from the newest release file, not copying the older audit file.
- On the newest checked Scheduler file, `questionDurationEstimates(subjectId)` still appeared twice in the same scope. The first 37-line declaration remained shadowed by the later declaration. Only that first block was removed; current explicit activity-mode filtering, Topic summaries and decision-detail copy remain from the release head.
- The release branch also independently incorporated the `topic` persistence allow-list and Topic-session storage regression; PR #87 no longer carries duplicate changes to those files.
- Reconfirm exact-head frontend CI after this sync; previous failed runs include the invalid historical-provenance rule that has since been removed. A failed prior run is not a pass for the current head.


## Batch J — assessment and Exam Question evidence invariants

- Assessment records are genuinely date-only, require explicit provenance confirmation, deduplicate/sort Topic IDs and constrain official provenance URLs to HTTPS. The policy consumes only active, upcoming, confirmed assessments explicitly linked to the exact Topic; it never infers assessed Topics from subject membership.
- `parseAssessmentDate` had a JavaScript edge case: `Date.UTC` interprets integer years 0–99 as 1900–1999. It therefore rejected otherwise valid four-digit dates such as `0001-01-01` and `0099-12-31`. Replaced construction with `setUTCFullYear` and added boundary tests; year `0000` remains invalid.
- `assessmentPriorityPolicy` default `maximumContribution: 80` is explicitly documented as provisional. Its current live Topic revision caller overrides it with `{ leadWindowDays: 28, maximumContribution: 8 }`. Keep the tunable profile and decision explanation; do not present 80 as calibrated evidence. Calibration against observed outcomes remains open.
- `examQuestionModel.js` maintains immutable question content versions so historic attempts remain interpretable. On save, edits to assessment-defining content append the previous snapshot; taxonomy/display-only changes do not increment the version. Backup replacement and marking-revision validation reject attempts/revisions whose referenced version is absent. Missing unreferenced historical version numbers are permitted; do not impose contiguity without a requirement.
- The historical snapshot mapper previously called `normalizeParts(snapshot.parts, ...)` twice for the same snapshot. It now constructs `historicalParts` once and reuses the normalized array for mark-scheme criterion validation, avoiding duplicate allocation/validation.
- `examQuestionEvidence.normalizeMarks` permitted `awardedMarks: 0, availableMarks: 0`; a marked attempt then recorded `scoreRatio: null` despite a marked status. The form allows zero in the denominator input, so this was reachable. The validator now rejects scored marks with a non-positive denominator, covering overall and part outcomes. Unmarked evidence still carries null marks, and zero-score outcomes with a positive denominator remain valid.
- The evidence model keeps active answer time, marking/review dwell, and planned allocation distinct. These represent different quantities and are not redundant fields; the Exam UI records them at separate points.

## Batch K — scoring denominators and calendar-date parsing

- Latest release head reviewed for this batch: `b78daeeaf38de025083125eec33ac2d50dbecc61`.
- `examQuestionEvidence.normalizeMarks` accepted `awardedMarks: 0` with `availableMarks: 0`. This made a marked attempt appear scored while its derived `scoreRatio` was null. The form accepts zero in the denominator field, so the invalid state is reachable. Scored overall and part marks now require a positive denominator; unmarked outcomes and zero marks out of a positive maximum remain valid.
- Regression coverage checks both an overall `0/0` result and a part-level `0/0` outcome. The existing marking-revision test deliberately checks for the phrase `positive available marks`; the validation error retains that established wording so the new shared guard does not break the older contract.
- `assessmentModel.parseAssessmentDate` used `Date.UTC(year, month - 1, day)`, whose special treatment of years 0–99 made otherwise valid four-digit dates in `0001–0099` fail round-trip validation. It now uses `setUTCFullYear`; tests cover `0001-01-01`, `0099-12-31`, and rejection of `0000-01-01`.
- Assessment priority remains transparently tunable: the default maximum contribution is provisional, and its current Topic-policy caller supplies a smaller maximum of 8 over a 28-day lead window. Do not overfit or present this coefficient as empirically calibrated.
- The first exact-head run before the final wording correction recorded 1,332 assertions passed and one failure: the pre-existing marking-revision message matcher. No behavioural regression was observed in the other policy suites. The latest branch must be rerun before declaring the harness green.

## Batch L — Topic completion is not mastery

- Latest release commit changed `recordFirstPassOutcome` for `activity: "topic"` from a synthetic `correct` result to `unknown`, with an explicit comment that revision records activity only and provides no recall/mastery evidence.
- This preserves the intended distinction across the stack: Topic revision gets a completion event, but it does not count as a correct retrieval, does not create a Memory repair obligation, and does not inflate correctness statistics. The existing lifecycle test asserts `firstPass.outcome === "unknown"`, an empty repair queue and no future Memory obligations.
- The audit branch deliberately does not reimplement this release-side fix; it will inherit the latest lifecycle file on re-anchor.


## Batch M — interface tour re-audit against current release head (2026-12-20)

- Current release PR #86 head re-fetched: `4beabb0b7002e10d855c55a62464ddad480e768c` (149 changed files; +46,253 / -565). Earlier audit snapshots are historical and must not be treated as current.
- Re-fetched `src/interfaceTour.js`, `src/onboarding.js`, `src/main.js` and `tests/browser/onboarding_sample_workspace.py` from the current integration branch rather than relying on the older audit-branch copies.
- **`src/interfaceTour.js` verdict: KEEP.** It has a concrete caller through the onboarding controller; per-database state; five live navigation targets; missing-target fallback; skip/back/finish; replay; Escape dismissal; and guarded focus restoration. The current release implementation also avoids restoring focus to a detached/hidden element and accepts an explicit return-focus target for the profile-menu replay action.
- **Browser evidence:** `onboarding_sample_workspace.py` exercises the complete five-step path, back navigation, completion state, focus restoration to `#browseToolsBtn`, Escape dismissal, explicit replay from the profile menu and focus restoration to `#sidebarProfile`. The tour is also exercised in the authenticated scratch onboarding journey. This closes the earlier ledger gap for the tour's core lifecycle; it does not establish manual visual inspection at every viewport.
- **`src/onboarding.js` tour integration verdict: KEEP.** It creates one controller per app lifetime, mounts it once, scopes completion to the active database name, offers it after first-use setup, and exposes deliberate replay. Scratch/demo switching closes or re-offers the tour in the relevant workspace. The tour is not a separate duplicate onboarding wizard; it is the post-setup workspace orientation.
- No tour code change is proposed. The earlier INVESTIGATE verdict is superseded by this current-head source and browser-test evidence.
- **Branch freshness blocker:** PR #87's audit branch is not yet reconciled with the moving release head. A direct compare reports 97 commits ahead and 77 behind; its diff must be re-anchored before any further source edits or verification claims. Preserve this ledger history, but do not treat old branch copies as current.


## Batch N — remove orphaned onboarding tool-card styles (2026-12-20)

- Audited the current release implementation, not the historical audit copy. Current `src/onboarding.js` has 238 lines at the reviewed snapshot.
- **Confirmed dead selectors:** `.nn-onboard-tool-grid`, `.nn-onboard-tool`, `.nn-onboard-tool-group` and `.nn-onboard-tool-icon` appeared only in the onboarding stylesheet. The current render paths generate theme buttons, learner-path cards, starter-pin chips, workflow links and catalogue cards; they do not generate any of those old tool-card classes. The current `toolPicker()` renders `.nn-onboard-path` and `.nn-onboard-starter-chip`, not the retired per-tool card grid.
- Removed the dead selectors from the shared grid rule, button rule, tool-group/icon rules and responsive grid rule. Preserved `.nn-onboard-theme-grid`, `.nn-onboard-theme`, `.nn-onboard-flow` and all live path/starter/catalogue styles.
- This is a CSS-only deletion: no DOM, event, persona, selected-pin, persistence, onboarding completion or catalogue logic changed. The existing `tests/browser/onboarding_sample_workspace.py` exercises all three learner paths, starter pins, full catalogue availability and the complete setup journey.
- Audit branch commit: `8dfd5c5eb33377a40ebe312cac4d3c9668fbb39e`; changed file: `src/onboarding.js`. The current audit diff is expected to contain this one source cleanup plus the ledger.
- **Verification status: PENDING.** No Actions run is currently associated with this exact commit (checked both pull_request and push events). Do not call this cleanup CI-verified until the exact-head browser/syntax workflow runs and passes.
- No other onboarding changes are included in this batch.


## Re-anchor checkpoint — 2026-12-20T08:19Z

- PR #86 advanced one commit during this audit, from `4beabb0b7002e10d855c55a62464ddad480e768c` to `3ebb051a474103cb2eb0534dc9051bf1fd3b998e`. The new release commit changes only the Topic Revision browser test's Memory launch path; it does not touch the audited onboarding stylesheet.
- Rebuilt the audit branch tree on the new release head and preserved the previous audit branch head as the second parent. The CSS cleanup was reapplied to the freshly fetched release file, not copied from a stale branch file.
- The only intended source diff remains the four dead onboarding selector groups removed in Batch N. The ledger is the only added file.
- Exact-head workflow verification remains pending; the GitHub Actions runs query returned no runs for the prior audit commit. Re-check after this re-anchor and do not imply test success.


## Batch O — remove duplicate starter-tool helper (2026-12-20)

- Current-source search found no production call sites for `defaultStarterToolIds`; repository code search returned zero matches, and `src/main.js` imports only `createOnboarding`. Its sole remaining consumer was `tests/onboarding.mjs`.
- The helper and its `STARTER_TOOLS` constant duplicated the canonical foundations path list: both returned Tasks, Memory and Exam Questions. Production onboarding already derives starter pins through `learnerPathToolIds()` and `LEARNER_PATHS`; the duplicate helper was not part of the runtime flow.
- Removed the unused exported helper and constant. Removed two tests that only exercised the duplicate helper; replaced the missing-tools assertion with a test of the production `learnerPathToolIds("foundations", ...)` filtering contract. Existing foundations-path test continues to protect the exact starter set.
- Confirmed the onboarding suite remains in the standard runner: `tests/run.mjs` imports/registers `onboarding.mjs` (lines 73 and 153), and `.github/workflows/sync-js-check.yml` runs `node tests/run.mjs` (line 213).
- Changed files: `src/onboarding.js`, `tests/onboarding.mjs`. Audit branch commits: `4e218951314df9922ad9a383c6af12e06f4b7d06` and `d00a5551409053f2692b55d5925c2f63d9185f99`.
- This is a small API/code deletion with a replacement assertion on the canonical production helper. No learner-visible behaviour changes.
- **Verification status: PENDING.** The exact audit head has no associated Actions run yet; do not call the change CI-verified.

## Batch P — consolidate Todo date validation with the canonical essential-work parser (2026-12-20)

- `todoEssentialWorkloadPolicy.js` duplicated the strict YYYY-MM-DD calendar-date validator already implemented by `essentialWorkPolicy.js::parseDateOnly`. Both used the same local-date construction and year/month/day round-trip check.
- The Todo projection imported `HIGH_IMPORTANCE_MINIMUM` from that same policy module already, so reusing its parser introduces no new dependency direction or module.
- Exported the existing pure `parseDateOnly` helper and changed Todo projection to parse the due date once per task, then reuse the canonical result for eligibility, provenance and deadline-state fields. Removed the duplicate 11-line validator and three repeated validations. Net Todo module reduction is 10 lines after adding the parsed value; the shared policy gains one export keyword.
- Existing tests cover valid due-today/overdue candidates, upcoming/undated exclusions, invalid calendar dates, unknown importance and learner overrides. Both `essentialWorkPolicy` and `todoEssentialWorkloadPolicy` suites are registered in the standard test runner.
- No candidate semantics change: invalid dates remain unknown; only valid due dates plus qualifying learner-declared importance or explicit overrides enter the essential-work check.
- Current release advanced to `6ff3b7e370960daf3bfdb9706e2aa2828cfbf022` during the audit (one unrelated Scheduler browser-test selector change). The following re-anchor preserves all audited changes and the prior ledger history.
- **Verification status: PENDING** exact-head frontend workflow; no CI pass is claimed yet.



## Batch Q — small policy modules and contextual guidance necessity revalidation (2026-12-20)

### Small policy modules

- `memoryQueueScopePolicy.js` — **KEEP.** The Memory tool calls it at `memoryTool.js:3038` when launched from a Scheduler item. It returns the supplied queue unchanged for standalone Memory, but in Scheduler context filters to the exact target and fails closed when the target is missing. Five focused tests cover standalone preservation, exact target scoping, missing target, deleted target and identifier normalization; the suite is registered in `tests/run.mjs`.
- `sessionProgressPolicy.js` — **KEEP.** The Memory tool calls it at `memoryTool.js:2378`. It deliberately reports three separate facts: unique first-pass work remaining, queued-entry exhaustion, and an in-flight current-card obligation. Seven tests protect edge cases including a current card after queue exhaustion, duplicate queue entries, graded requeues, surprise-pool items and missing stable IDs. This is not redundant with the Memory tool's queue length because those quantities have different meanings.
- `schedulerDecisionExplanation.js` — **KEEP.** Scheduler calls it at `schedulerTool.js:1339` to convert policy-provided reasons into display-ready factors. It does not recalculate scores; it preserves actual contributions and marks missing contributions as informational. Six focused tests cover positive/negative/zero/unknown contributions, fallback labels and malformed values; registered in the standard runner.
- `todoEssentialWorkloadPolicy.js` — **KEEP / SIMPLIFIED IN BATCH P.** Scheduler calls it at `schedulerTool.js:62`. It projects only open Todo tasks with qualifying learner-declared importance/deadline or explicit learner override into the essential-work check, while retaining unknown duration and refusing to create hard blocks or executable learning sessions. Eight tests cover qualification, exclusions, override, invalid dates, de-duplication and separation from timed sessions.

These small files are not fragmentation for its own sake: each isolates a pure decision contract with a concrete production caller and distinct regression suite. No further inlining is justified by file size alone.

### Contextual system messages

- `src/systemMessages.js` — **KEEP.** Current app construction in `src/main.js:3714` creates one workspace-scoped controller; the current Scheduler caller publishes evidence-based first-Topic guidance at `main.js:3741`. The controller owns persistence, cooldown/rate limits, expiry, priority replacement, quiet/pause/disable preferences, action handling and safe text rendering.
- `tests/browser/system_messages.py` is not a superficial smoke test. Its single end-to-end journey verifies the actual Scheduler guidance and action focus, persistent dismissal across reload, pause/resume, automatic pause expiry using a controlled clock, disable/enable, literal HTML-safe rendering, maximum four-card capacity, priority eviction and stable-ID refresh. `tests/systemMessages.mjs` separately covers pure normalization, suppression and stack policy.
- Although the controller is larger than its current single Scheduler publisher, its behaviours are live, user-facing, workspace-scoped and tested. No safe simplification has been proven in this pass; keep rather than deleting capabilities simply because there is one current publisher.

## Batch R — refreshed release inventory and footprint reconciliation (2026-12-20)

- Current PR #86 head checked: `6ff3b7e370960daf3bfdb9706e2aa2828cfbf022`; GitHub PR aggregate: **149 files, +46,253 / -565**.
- The complete changed-file ledger contains **150 unique paths**, exactly matching the current paginated PR files endpoint: no missing or stale path.
- Paginated files API reports a per-file stat sum of **+36,190 / -564** and omits patch bodies for **30** files. **28** test files have zero reported line stats; the other two patch-omitted files (`src/db.js`, `src/tools/schedulerTool.js`) have non-zero stats.
- Retrieved all 28 test files from the current release head. The 26 newly added files contain **9,981** source lines. The two modified files were compared line-by-line against `main`: `tests/learning-evidence-storage.test.mjs` adds 84/deletes 1, and `tests/learningEvidence.mjs` adds 2/deletes 0. Reconstructed omitted test delta: **+10,067 / -1**.
- Adding that reconstruction to the API's per-file stat sum yields **+46,257 / -565**, four additions above the PR aggregate. The deletion total reconciles exactly. The four-line addition residual remains unexplained; do not silently force the totals to match. This is likely an API/aggregate discrepancy, but it remains an evidence gap until the raw comparison can account for it.
- The original per-file sum is incomplete, not a reliable measure of actual code footprint. Keep runtime/test/docs/CI categories separate in the final report; do not treat the aggregate +46k as runtime implementation.

## Re-anchor and CI investigation — 2026-12-20T08:26Z

- PR #86 advanced to `66ab002518c860030c2d9e9a24af410cf19374e6` through two documentation-only Phase 2 handoff/status commits; the audited runtime files are unchanged.
- Rebuilt the audit branch tree on that release head, preserving prior audit history as the second parent. Reapplied all current audit diffs to freshly fetched release files.
- **Onboarding browser test is intermittently failing on unchanged release code.** On head `6ff3b7e370960daf3bfdb9706e2aa2828cfbf022`, run `50601335423` passed all 21 steps, but run `50601341879` failed at `tests/browser/onboarding_sample_workspace.py:434`: the real account's pending `syncOutbox` changed from three real-account operations to empty during sample-workspace entry. Earlier audit-head run `50601225488` failed at the same assertion.
- The test requires the real account outbox to remain byte-for-byte unchanged across sample entry and later sample mutations. A legitimate background sync could drain the outbox while preserving account isolation; the assertion conflates outbox draining with cross-workspace contamination. Conversely, data loss is not ruled out because the failing diagnostic did not show whether the operations reached the backend.
- Added `backend.push_batches` and `backend.request_paths` to the failure diagnostic only, so the next exact-head run can distinguish legitimate push from lost operations. No production sync behaviour or acceptance condition changed.
- The user has explicitly reassigned this wider release audit to this agent in the current conversation; this supersedes the historical handoff text assigning it elsewhere.
- **Verification status:** prior head `6ff3b7e` has both a passing and a failing frontend run. Treat onboarding isolation as unresolved until the backend evidence is inspected.



## Batch S — test the shared parser contract and instrument the onboarding outbox race (2026-12-20)

- Added a direct assertion to `tests/todoEssentialWorkloadPolicy.mjs` that the now-shared `parseDateOnly` API accepts a real calendar date and rejects an impossible date. This protects the newly shared contract directly, in addition to the existing end-to-end Todo candidate tests.
- The onboarding browser failure has now been confirmed as **intermittent**, not a single one-off: on the same integration head `6ff3b7e`, frontend run `50601335423` passed all 21 steps while run `50601341879` failed at the same outbox-equality assertion. A separate audit-head run `50601225488` failed at the same assertion.
- The failure shows three account-owned outbox operations before sample entry and an empty outbox after entry. It does not yet show whether those operations were successfully pushed to the backend. The test's strict equality check is therefore not a sufficient isolation proof: it can fail on a legitimate sync, but simply removing it could conceal data loss.
- Added backend push-batch and request-path diagnostics to the failing assertion. The next run must establish whether the real account record/subject operations reached the backend and whether any sample-only operation entered a push. The existing test already separately checks that sample-only IDs do not appear in the backend push batches.
- The audit branch's current diff now contains seven paths: the audit ledger; onboarding CSS/helper cleanup; shared date-parser consolidation and direct test; and the diagnostic-only browser-test assertion context.
- No production sync behaviour was changed. No assertion was weakened. The isolation question remains OPEN until backend evidence is available.
- Current audit head: `7a51468f99eb5cb9259a374e702946d30c88bbb3`; current release head: `66ab002518c860030c2d9e9a24af410cf19374e6`; direct compare shows zero commits behind.
- No GitHub Actions run is associated with the current audit head. Do not claim exact-head verification.



## Batch T — correct same-attempt Topic evidence aggregation (2026-12-20)

- Reopened the earlier `topicEvidencePolicy.js` INVESTIGATE finding. Confirmed production caller: `schedulerTool.js:676` builds Topic evidence summaries; `topicRevisionPolicy.js` returns those summaries to Scheduler.
- The projection counted multiple marked exam parts for a Topic, but assigned `latestExamScoreRatio` inside the part loop. If two or more parts in the same attempt mapped to one Topic, each had the same attempt timestamp and the final array element overwrote the prior result. The output therefore depended on part order, not the total marks earned for that Topic.
- Corrected the event-level projection: collect valid Topic-linked part outcomes, sum awarded marks and available marks, then calculate one mark-weighted ratio for that attempt. When no Topic-specific marked parts exist, retain the question-level score ratio as the fallback. Invalid/non-finite marks and non-positive denominators are ignored.
- `examAttemptCount` remains one per Topic per attempt; `examPartOutcomeCount` remains the number of valid Topic-linked marked parts. Memory grades and exam marks remain separate evidence, and no mastery inference was introduced.
- Added two regression cases in `tests/topicRevisionPolicy.mjs`: (1) two parts for one Topic aggregate to 4/5 = 0.8 rather than taking the last part's 3/3 = 1.0, even when the question-level ratio is 0.4; (2) question-level ratio remains the fallback when no Topic-specific part marks exist.
- The existing Topic evidence test suite is registered in the standard runner. No new abstraction or persistence field was introduced.
- Changed files: `src/tools/topicEvidencePolicy.js`, `tests/topicRevisionPolicy.mjs`. Current release head remained `66ab002518c860030c2d9e9a24af410cf19374e6`; audit branch is zero commits behind.
- **Verification status: PENDING.** No exact-head Actions run is available for the current audit branch. The new tests have been committed but are not yet claimed as executed.



## Batch U — fix early-year date arithmetic in assessment priority (2026-12-20)

- Revalidated the already-fixed `assessmentModel.parseAssessmentDate` contract against its downstream consumer, `assessmentPriorityPolicy.dateOrdinal`.
- Found the same JavaScript year-0-to-99 remapping bug in the priority policy: after strict parsing accepted a valid four-digit date such as `0099-12-31`, `Date.UTC(year, ...)` silently interpreted year 0099 as 1999. A valid assessment on `0100-01-01` was therefore calculated as hundreds of thousands of days in the past rather than one day after 0099-12-31.
- Replaced the unsafe numeric `Date.UTC` construction with ISO UTC parsing of the already validated date key. This preserves literal four-digit years and avoids duplicating date validation.
- Added a regression test crossing the 0099→0100 boundary: an assessment on 0100-01-01 relative to 0099-12-31 must be selected with `daysUntil === 1` and urgency `27/28`.
- The live Topic revision caller still supplies `maximumContribution: 8`; the standalone default of 80 remains explicitly provisional and uncalibrated. No weight tuning was attempted.
- Changed files: `src/tools/assessmentPriorityPolicy.js`, `tests/assessmentPriorityPolicy.mjs`. Current release head remains `66ab002518c860030c2d9e9a24af410cf19374e6`; audit branch remains zero commits behind.
- **Verification status: PENDING** exact-head test execution.



## Batch V — complete the early-ISO-year fix across the assessment date pipeline (2026-12-20)

- The first downstream fix in Batch U exposed an upstream dependency: `assessmentPriorityPolicy.dateOrdinal` correctly switched to ISO UTC parsing, but `assessmentModel.parseAssessmentDate` still rejected years 0001–0099 before the date could reach it. The earlier ledger statement that the parser already supported these years was incorrect for the current release base; this revalidation corrected the claim and the source.
- Replaced `Date.UTC(year, month - 1, day)` validation with strict ISO UTC parsing of the four-digit date key, followed by an exact `toISOString().slice(0, 10)` round-trip. The existing explicit year >= 1 and month/day range checks remain. This supports years 0001–9999, rejects year zero, and rejects impossible dates without the 1900 remapping.
- Added direct model tests for 0001-01-01, 0099-12-31, 0100-01-01 and rejection of 0000-01-01. The Batch U priority-policy test now exercises the 0099-12-31 → 0100-01-01 boundary end-to-end through assessment creation and urgency calculation.
- This closes the entire date-only pipeline rather than fixing only its final arithmetic consumer.
- Changed files: `src/tools/assessmentModel.js`, `tests/assessmentModel.mjs`, plus Batch U's `assessmentPriorityPolicy.js` and `tests/assessmentPriorityPolicy.mjs`.
- Current release head remains `66ab002518c860030c2d9e9a24af410cf19374e6`; audit branch remains zero commits behind.
- **Verification status: PENDING** exact-head execution. The test code is present and registered, but no run is claimed.



## Batch W — null/blank optional Topic values must use defaults (2026-12-20)

- Re-audited `src/tools/topicModel.js` against its live persistence callers in `db.js` and Scheduler. Found that the shared `finite(value, fallback)` helper treated `null`, `""` and whitespace-only strings as numeric zero because JavaScript's `Number(null)` and `Number("")` both equal zero.
- This silently converted an omitted/null Topic priority to the minimum priority 1 instead of the documented/default priority 3, and null/blank created/updated/revision timestamps to Unix epoch zero instead of the caller-supplied `now`.
- Updated the shared helper to use its fallback for nullish and blank-string values, while preserving numeric values and numeric strings. Non-finite values continue to use the fallback.
- Added direct regression coverage for null Topic priority, null/blank Topic timestamps, and null/blank revision timestamps. The explicit `now` option makes the expected fallback deterministic.
- No storage schema or caller changes were needed; all affected normalization paths share this helper.
- Changed files: `src/tools/topicModel.js`, `tests/topicModel.mjs`.
- Previous exact-head CI: audit head `1bf5a335e6277347d810e40226974209e211487e` passed the full `sync-js-check` job, including zero-dependency model/schema tests, IndexedDB tests, and all Playwright browser workflows. Qt Linux packages for Ubuntu 24.04 and 26.04 also passed. This verifies the previous head only; Batch W is **pending exact-head CI**.


## Batch X — verify workspace boundaries, dataset compatibility and persistence wiring (2026-12-20)

- Refreshed the release inventory against PR #86's live paginated files endpoint: **150 unique paths**, not the earlier 147/149 snapshots. The complete changed-file ledger now includes the previously missing `docs/phase-2-local-agent-handoff.md`. Current PR aggregate is +46,490/-565; per-file sums remain +36,425/-564, with 29 omitted patches and 27 zero-stat records. The unresolved aggregate discrepancy is retained explicitly.
- Audited `src/main.js` onboarding/demo setup and workspace switching. The sample seed is additive: stable Topic/card/task/question IDs prevent duplicate insertion; retired curated Topic IDs are archived rather than deleting arbitrary learner content; demo availability is marked `demo-default`; and the seed does not overwrite learner-edited availability or pins.
- Traced the reload concern: `initDB(nameOverride)` does not persist its override to `ACTIVE_DB_NAME_KEY`. Entering the sample therefore leaves the prior account/guest database selection intact; after reload the app opens the prior workspace, while the demo database remains saved separately. The authenticated browser test explicitly reloads from sample, checks account restoration, re-enters sample and verifies its edits persist. No production change was justified.
- Audited `demo-data.json`, `src/schema.js` and the strict loader: the shipped JSON demo dataset is separate from the onboarding sample. It is upgraded to schema 20 and includes the new empty Error Log collection so `assertCurrentDataset` accepts it. The schema contract enumerates Topics, revision events, exam questions/attempts/marking revisions, sessions, Scheduler plan revisions, assessments and Error Log, and rejects retired Learning Target collections.
- Audited `src/learningEvidence.js`: Memory evidence now stores a deduplicated explicit `context.topicIds` list. This feeds Topic evidence projection without creating an inferred mastery field.
- Audited `src/sync.js`: all new cloud-owned collections are included in local record counts; sample and scratch workspaces are rejected by the central sync, restore, force-push and metrics entry points. Journals remain deliberately outside cloud sync, matching the existing personal-data boundary.
- Audited the new `index.html` selectors against `main.js` and `systemMessages.js`: advanced workspace actions, scratch banner, Browse Tools entry and system-message root/styles have corresponding live consumers. Responsive system-message placement and reduced-motion support are present; visual review remains open.
- Reviewed Topic and Assessment persistence paths in `db.js`: Topic IDs/names/subject ownership and revision-event references are validated; backup replacement uses one transaction for Topics + revision events and queues sync mutations in that transaction. Assessment saves validate subject and Topic associations inside a multi-store transaction. The rest of this 2,515-line changed file remains under review; it is not yet a full KEEP sign-off.
- Documentation finding: `phase-2-repair-plan.md` and `phase-2-local-agent-handoff.md` contain valuable repair intent/continuity but the repository README says internal documentation should remain private. Keep them available while work is active; before merge, move them to the user's private documentation location or obtain an explicit decision to publish them.
- Previous audit head `1bf5a335e6277347d810e40226974209e211487e` passed the complete frontend workflow (model/schema suites, IndexedDB tests and all browser workflows) and both Qt package builds. The current head after Batch W and the inventory refresh has fresh checks running; no pass is claimed until they complete.



## Batch Y — remove write-only system-message expiry state (2026-12-20)

- Re-audited all 549 lines of `src/systemMessages.js` against its unit suite and `tests/browser/system_messages.py`.
- Confirmed the controller's scope switching, local preference persistence, priority/capacity selection, per-message cooldown, per-source frequency limits, quiet periods, accessible status/card rendering, action handling, dismissal, expiry timers and destroy lifecycle all have distinct responsibilities or test coverage. The Scheduler and onboarding integration provide live producers.
- Found `expiresAt` was assigned when scheduling expiry and initialised on both new-entry paths, but was never read anywhere in the module and was not part of the public state/API. The actual expiry mechanism is the stored timeout handle and `ttlMs`.
- Removed the dead property and its three writes. No timing, persistence, rendering, or public API behaviour changed; no new abstraction was added.
- Changed file: `src/systemMessages.js`. This is a source-level bloat cut supported by complete reference search, not a speculative cleanup.
- Exact-head verification is pending for this and the latest inventory/documentation commits.



## Batch Z — unify date-only validation across workload and assessment policies (2026-12-20)

- A cross-file audit of Scheduler workload policies found a second copy of strict date-only validation in `commitmentWorkloadPolicy.js`, using `new Date(year, month - 1, day)`. Like the earlier assessment parser, JavaScript remaps years 0001–0099 to 1901–1999, so valid four-digit dates in that range were rejected.
- The shared `essentialWorkPolicy.parseDateOnly` also used the same local Date constructor. Corrected it to validate the exact ISO date key using UTC parsing and an exact ISO round-trip; year zero and impossible dates remain rejected. Date-only keys are returned unchanged, preserving their local-calendar meaning.
- Exported parser is now the single implementation used by Todo workload, recurring commitment workload and assessment records. `assessmentModel.parseAssessmentDate` remains as the domain-facing API but delegates to the shared parser. `commitmentWorkloadPolicy.validDateKey` now delegates instead of maintaining its own calendar validator.
- Added direct shared-parser tests for 0001, 0099, 0100, year zero and an impossible February date; added a commitment-workload test proving a 0099 date is accepted. Existing assessment tests continue to exercise the same behaviour through the assessment API.
- This removes duplicate date validation and fixes the same year-remapping defect consistently across all current consumers. No new utility file or abstraction was added.
- Changed files: `src/tools/essentialWorkPolicy.js`, `src/tools/commitmentWorkloadPolicy.js`, `src/tools/assessmentModel.js`, `tests/essentialWorkPolicy.mjs`, `tests/commitmentWorkloadPolicy.mjs`.
- Exact-head CI is pending; do not claim this batch verified until the frontend test workflow completes.



## Batch AA — remove an unused application import (2026-12-20)

- Ran a reference-count audit over the changed application entry point `src/main.js`. `deleteAssessment` appeared exactly once, in the database import list; it was not passed to any tool, called by any event handler, or otherwise referenced.
- The database API remains available and its persistence test remains intact; only the dead application import was removed. No runtime behaviour changes.
- Repeated the same import-reference check across the major changed tool modules (`examQuestionTool`, `memoryTool`, `errorLogTool`, `trackerTool`, `tasksTool`, `schedulerTool`, `onboarding`, `systemMessages`): no additional unused named imports were found.
- Changed file: `src/main.js`. Exact-head CI is pending.



## Batch AB — remove the onboarding outbox test race without weakening isolation (2026-12-20)

- The intermittent failure showed three real-account outbox operations before sample entry and an empty outbox immediately after. The previous assertion interpreted any difference as cross-workspace mutation, but did not wait for the account's initial sync to finish or prove where the operations went.
- Traced the lifecycle in `activateAuthenticatedAccount()`: `window.neuronetAccountReady` is set **before** `syncAfterLogin()` completes; the test's `assert_ready()` waits only for account readiness. After returning from scratch via reload, it therefore captured the account outbox while the initial sync could still be running.
- Updated the browser test to wait for `window.neuronetInitialSyncSucceeded === true` after `assert_ready()`, before taking the outbox snapshot or switching to sample. It also asserts that the real account record appears in the mock backend's accepted push batches.
- The existing strict before/after outbox equality assertion remains unchanged, as do the checks that sample-only IDs never enter real account records or backend pushes. This fixes the test's synchronization contract and strengthens proof of real-data preservation; no production sync behaviour was altered.
- Changed file: `tests/browser/onboarding_sample_workspace.py`. **Exact-head verification pending.** If the strengthened test fails, the diagnostics still include backend push batches and request paths.



## Batch AC — fail closed visibly for deleted Scheduler analysis targets (2026-12-20)

- Reviewed the Scheduler→Memory launch contract. Scheduler creates Memory candidates for both flashcards and analysis nodes; `openCurrentActivity()` passes `cardId` for flashcards and `analysisId` for analysis.
- The existing stale-target guard in `memoryTool.js` set `schedulerTargetMissing` for a deleted card, but not for a deleted analysis node. The analysis branch simply skipped loading a queue when `contextSessionId` was present. This did not widen the queue, but it left the learner without the explicit stale-target explanation already provided for cards.
- Added the same fail-closed missing-target state to the Scheduler-launched analysis branch and generalized the UI copy from “card” to “Memory item”. The generic queue is never loaded.
- Extended the existing browser scenario in `tests/browser/scheduler_replanning.py`: it now creates a planned analysis item, deletes its source, resumes the exact session and verifies the explanatory state, absence of unrelated Memory content, and preservation of the exact session item. The existing deleted-card and separate prepared-card checks remain.
- This closes a real source-type asymmetry without introducing a new policy abstraction or changing standalone Memory behaviour.
- Changed files: `src/tools/memoryTool.js`, `tests/browser/scheduler_replanning.py`. Exact-head verification pending.



- Follow-up edge case: the stale-target renderer originally ran after the generic “select a subject” guard. If both the Topic/subject context and the planned analysis source had disappeared, the stale-target explanation could be hidden. Moved the explicit Scheduler-target guard ahead of the generic subject prompt so the saved-session recovery path is always shown first.


## Batch AD — make frontend CI trigger for every relevant source change (2026-12-20)

- Compared PR #86's 150 changed paths against the `sync-js-check.yml` push/pull-request path filters. The workflow used a 102-entry explicit allow-list and omitted **24 changed source/assets**, including `interfaceTour.js`, the commitment/essential-work parsers, several Scheduler policies, Task modules, the retention model, `tools/tasks.html` and `demo-data.json`.
- Because the workflow only runs when a changed path matches, a future source-only edit to any omitted file could bypass the syntax, model, IndexedDB and browser acceptance suites. Relying on a paired test edit is not a safe CI contract.
- Replaced the duplicated explicit path lists with broad, bounded globs: `src/**`, `tools/**`, `tests/**`, `scripts/**`, `index.html`, `demo-data.json` and the workflow itself. Branch filters remain unchanged; native desktop packaging continues to be covered by its separate Qt workflow.
- This removes a large maintenance list and closes the missing-trigger gap. No test command or production code was removed.
- Changed file: `.github/workflows/sync-js-check.yml`. Exact-head workflow verification pending.



## Batch AE — remove a tautological learning-session storage check (2026-12-20)

- Re-audited the new append-only learning-session storage normalizer in `src/db.js`.
- The normalizer first validates every `record.items` entry and inserts its stable ID into `itemIds`. It then checked membership for the concatenation of `record.repairQueue` **and every ID just inserted from `record.items`**. The second half of that loop could never fail and repeated work without enforcing an additional invariant.
- Restricted the membership check to `record.repairQueue`, which is the only untrusted list that can reference an item outside the session. Item identity validation remains unchanged.
- Changed file: `src/db.js`. No schema or persisted data behaviour changed; the existing repair-queue membership check remains intact.



## Batch AF — avoid normalizing historical exam parts twice (2026-12-20)

- Audited the versioned exam-question model and its historical content snapshot path.
- Each `contentHistory` entry called `normalizeParts(snapshot.parts, ...)` once to build the stored historical parts and a second time with identical inputs solely to validate `markSchemeCriteria` part links.
- The normalized array is deterministic and immutable within this projection. Stored it once in `historicalParts` and passed the same result to both the snapshot and criteria validator.
- This removes duplicate work without changing the content-version contract, historical payload shape or validation rules.
- Changed file: `src/tools/examQuestionModel.js`.



- First full browser run after Batch AC passed all 1,316 model/schema assertions and the account, onboarding/sample isolation, system-message, Tracker, Error Log, Topic revision, Todo timing and Scheduler revision-history browser scenarios. The evidence-triggered Scheduler scenario reached the existing deleted-card assertion and failed only because that assertion still expected the old word “card” after the UI copy was correctly generalized to “Memory item”; no runtime or isolation assertion failed before that point.
- Updated that stale expected string. The same scenario will now continue into the new deleted-analysis target case on the next exact-head run.


## Batch AG — retain retention forecasting as a bounded experiment, not live SRS (2026-12-20)

- Traced the retention subsystem's full production path: `schedulerTool.js` calls `processMemoryRetentionAttempt`; `retentionSessionAdapter.js` maps Scheduler Memory outcomes into prediction evaluation and calibration; `retentionCalibrationHistory.js` deterministically reconstructs per-item state from source events.
- The module contract explicitly says the predictor is **not connected to live SRS**. It records forecast evaluation and item-local calibration only; it does not alter Memory's `nextReview` timestamp or the current S/D/U transition.
- This separation is correct for the present evidence. The prior benchmark found the experimental predictor slightly worse than the fixed three-day baseline (Brier 0.2372 / MAE 0.4374 versus 0.2350 / 0.4284), while the pooled baseline performed better (0.2075 / 0.4114). It would be unfaithful and unsafe to let this model drive scheduling before it beats simple baselines on representative evidence.
- Keep the predictor, calibration and benchmark as an isolated research track. Do not merge the forecast into the live SRS interval calculation or market it as an adaptive schedule improvement. The long benchmark test is valuable because it preserves the negative result and comparison methodology.
- No source change made in this batch: the experimental boundary is explicit and the current code respects it.



## Batch AH — cross-check every database change event against cloud-sync triggers (2026-12-20)

- Extracted every literal `emitDBChange({ type: ... })` event in `src/db.js` and compared it with `SYNC_DB_CHANGE_TYPES` plus the `SYNC_COLLECTIONS` allow-list.
- All emitted change types for cloud-owned collections have a corresponding trigger: Topics/revision events, assessments, Exam Questions/attempts, Error Log entries, learning evidence/profiles, learning sessions, Scheduler plan revisions, Tasks, Commitments and the pre-existing synced collections.
- The unlisted events are intentional boundaries: tags are not a cloud-owned collection; journal mutations are deliberately local; remote pull/snapshot events are not re-enqueued as local edits. `isCloudSyncRelevantChange` also rejects isolated workspaces and remote events.
- Confirmed the user-facing DB-change listener in `main.js` calls `scheduleCloudSync()` only for events accepted by this central predicate. No missing sync trigger was found.
- Storage/scale note: the current allow-list syncs full learning-session and Scheduler-plan-revision history. This is consistent with the current audit/export goal and no periodic sync is introduced, but long-term cloud growth should be measured before deciding on a compressed/incremental cloud subset. Keep full local history.



## Batch AI — ensure the audit ledger itself receives exact-head CI (2026-12-20)

- The full test run is code-oriented, so the new broad path filters intentionally exclude ordinary documentation. However, this PR's durable audit ledger is itself part of the deliverable and is updated as evidence is collected.
- Added only `docs/release-86-audit.md` to the frontend workflow's push and pull-request path filters. This lets the final audit-ledger commit receive a fresh run without making every documentation edit trigger the full suite.
- No test commands or production code changed. This is a narrowly scoped verification trigger for the audit artifact.



## Batch AJ — remove an unused retention-risk default constant (2026-12-20)

- Traced `buildMemoryReviewCandidates()` from `memoryCandidatePolicy.js` through `mixedLearningSessionPolicy.js` into Scheduler. The policy default is **0**, but the first call-site review missed two explicit Scheduler overrides of **15**. Those overrides are removed in Batch AN; do not use the original conclusion as evidence that the predictor was previously isolated from candidate ranking.
- The exported `DEFAULT_MEMORY_RETENTION_RISK_WEIGHT = 15` constant had no callers, no tests and no use as the function default. It contradicted the actual zero-weight contract and could invite accidental promotion of the experimental predictor.
- Removed the unused constant. Kept the explicit policy-version constant used by Scheduler diagnostics and kept the optional, bounded non-zero weight parameter for controlled experiments.
- This makes the live boundary clearer: forecast evaluation/calibration is recorded, but default Memory candidate ranking remains the existing explainable S/D/U priority.
- Changed file: `src/tools/memoryCandidatePolicy.js`. Exact-head CI pending.



## Batch AK — repair the next exact-head Scheduler acceptance failure (2026-12-20)

- Retrieved the complete failing frontend workflow log for audit head `ffab4ad9a40cb18c82ed10a4831810362d95d31c`.
- All 1,316 zero-dependency model/schema assertions passed. IndexedDB recovery/cross-tab locking passed. The account lifecycle, onboarding/sample isolation (including the strengthened outbox synchronization), contextual system messages, Tracker analytics, Error Log, Topic revision, Todo timing and Scheduler revision-history browser scenarios all passed.
- The Scheduler evidence-triggered replanning browser scenario then failed at one stale expected UI string: it still expected `No other cards have been loaded.`, while the already-updated Memory UI correctly rendered `No other Memory items have been loaded.`. The deleted-card stale-target explanation itself was present; the failure was in the assertion text, not the runtime behaviour.
- Updated the one assertion to match the current generalized Memory wording. The same browser scenario continues after this assertion into the deleted-analysis target test, which has not yet been reached in a passing run.
- No production code changed in this batch. Exact-head CI must rerun before treating the Scheduler stale-target work as verified.



- Added concise comments at both policy boundaries to make the zero-weight default intentional: forecast-derived priority is experimental and stays disabled in live Scheduler plans until it beats simple baselines. This prevents a future maintainer from treating zero as an accidental omission.
- The audit change therefore touches `memoryCandidatePolicy.js` and `mixedLearningSessionPolicy.js` for the opt-in boundary, in addition to removing the unused constant.



## Batch AL — remove the remaining early-year bug in Task suggestion cooldowns (2026-12-20)

- Cross-checked the Task suggestion response model after the shared date-parser consolidation and found one remaining copy of the same defect: `isValidTaskDateKey` used `new Date(year, month - 1, day)`, while `dateKeyDistance` used `Date.UTC(year, ...)`. Both remap years 0001–0099.
- This affects persisted Scheduler response validation and opened/dismissed cooldown arithmetic. For example, a response dated 0099-12-31 could be misclassified when checking whether the two-/three-day cooldown has elapsed at the 0100 boundary.
- Replaced the local validator with the shared `parseDateOnly` implementation. Replaced `Date.UTC` ordinal arithmetic with ISO UTC parsing of the already-validated date keys, including finite-result checks.
- Added regression coverage for the 0099-12-31 → 0100-01-01 → 0100-01-02 cooldown boundary and rejection of an impossible 0099 leap date.
- The Task suggestion model remains a distinct append-only response-history contract; only its date validation/arithmetic was consolidated. No schema or cooldown policy changed.
- Changed files: `src/tools/taskSuggestionResponseModel.js`, `tests/taskSuggestionResponseModel.mjs`. Exact-head CI pending.



## Batch AK — distinguish live Memory policies from unintegrated repair groundwork (2026-12-20)

- Re-audited the Memory policy stack and its production call graph. `memoryPolicy.js` supplies the current S/D/U transition, phase classification, explainable priority and route policy to Memory; `learnerProfilePolicy.js` supplies the current pre-M1 profile normalisation/adaptation; `memoryCandidatePolicy.js` bridges due cards/analyses into Scheduler; `microSessionPolicy.js` allocates finite sessions; and `mixedLearningSessionPolicy.js` composes Memory, Exam Questions, Topics, essential obligations and workload constraints.
- The module boundaries are distinct and each has a live caller plus focused regression coverage. The current S/D/U and learner-profile heuristics are explicitly pinned as pre-M1 behaviour; no algorithm redesign was attempted in this audit batch.
- `sessionRepairPolicy.js` is consumed by `learningSessionLifecycle.js`, which is in turn imported and invoked by `schedulerTool.js`. It is part of the live first-pass → repair-sweep → bounded retry/future-obligation path; the earlier direct-import-only check missed this transitive production caller.
- The retention risk-weight path is opt-in and defaults to zero in both the candidate builder and mixed-session composer. The Scheduler does not pass a non-zero value; forecast evaluation does not alter live S/D/U or candidate priority.
- Changed ledger verdicts only; no further production logic changes in this batch.



## Batch AM — validate the Task checklist, effort and Error Log boundaries (2026-12-20)

- Traced `taskChecklistModel.js` into both `tasksTool.js` and the database normalizer. Checklist children are embedded in the parent Todo record; the DB checks stable child IDs and preserves work-interval event history when updating. Start/stop observations remain provisional until learner confirmation or correction, and interruptions/recovery are explicit states.
- Traced `taskEffortPolicy.js` through the live Tasks recommendation path. Estimates require an explicit learner-supplied `effortGroupKey`, matching subject scope, completed comparable children and confirmed/adjusted durations. Multiple intervals within one child are aggregated into one sample. Sparse or high-variability histories cause abstention; raw observations and anomalies remain inspectable. The policy is not silently treating elapsed wall-clock time as confirmed effort.
- Rechecked `tasksModel.js`: it contains shared pure list/date/importance helpers rather than a second task persistence model. Task due dates remain local date-only keys, and importance/essential overrides preserve unknown values rather than inferring urgency from text.
- Traced Error Log creation from Memory attempts and Exam Question attempt parts through `errorLogModel.js`, DB storage and the dedicated UI. Exam-part mistakes retain their part, target, subject/Topic context and category; each distinct reason receives a stable separate ID. The UI escapes dynamic text and supports filters, edit and delete. Unit, IndexedDB and browser tests cover these contracts.
- No additional source changes were justified in this group. These modules are not redundant merely because they are relatively small or separately tested: they own distinct data contracts consumed by the live Tasks, Scheduler and Error Log flows.



## Batch AL — remove inert learner-profile parameters with no consumers (2026-12-20)

- Searched all production consumers of the learner profile: `memoryPolicy.js`, `memoryTool.js`, `schedulerTool.js`, `retentionPredictionModel.js`, `retentionCalibrationPolicy.js`, `retentionSessionAdapter.js`, `trackerTool.js` and `dataObservatory.js`.
- Three fields were created, clamped and/or updated by `learnerProfilePolicy.js` but had **no production reads anywhere**: `retentionCurveSlope`, `baseRetentionStrength` and `optimalRepetitionRange`. The retention predictor does not consume them either. They were inert knobs and an unused derived repetition range, not adjustable parameters in the live algorithm.
- Removed these fields from new defaults, normalisation and per-attempt updates, and removed tests that asserted their inert values. Active factors remain unchanged: learning speed, noise tolerance, stability gain, forgetting resistance, expected trials to mastery, heap sensitivity and phase thresholds.
- Existing stored values are not destructively deleted: the normalizer preserves unknown fields through its existing spread behaviour, but no longer creates, clamps or updates these three legacy keys.
- This makes the profile smaller and avoids presenting unused values as active learner adaptations. The current pre-M1 heuristic remains otherwise byte-for-byte equivalent in its active calculations.
- Changed files: `src/tools/learnerProfilePolicy.js`, `tests/learnerProfilePolicy.mjs`. Exact-head CI pending.



## Batch AN — remove the unvalidated retention predictor from live Scheduler priority (2026-12-20)

- Reopened Batch AJ rather than accepting its initial call-site conclusion. A direct audit of both Scheduler plan-building paths found that `schedulerTool.js` explicitly passed `memoryRetentionRiskWeight: DEFAULT_MEMORY_RETENTION_RISK_WEIGHT` at two call sites. The default policy weight of zero therefore did **not** describe the live configuration; the exported constant set the actual weight to 15.
- This meant the experimental recall predictor was already adding up to 15 points of forgetting-risk contribution to Memory candidate ranking, even though it did not modify the core S/D/U transition or `nextReview` date. The previous ledger statement that it had no live priority effect was incorrect and is corrected above.
- The benchmark recorded in Batch AG showed the experimental predictor slightly worse than the fixed three-day baseline (Brier 0.2372 / MAE 0.4374 versus 0.2350 / 0.4284), with a better pooled baseline. That is insufficient evidence to influence the live Scheduler ranking.
- Removed the Scheduler's import of the default weight and both explicit weight overrides. The candidate policy's own default of zero now applies. Kept the policy-version import and the forecast/evaluation/calibration evidence path so the experiment remains inspectable and can be deliberately reintroduced only after it demonstrates improvement.
- The earlier Batch AJ removal of the exported weight constant is now safe: all production call sites have been removed, and the Scheduler no longer imports the missing named export. This avoids an ESM module-linking failure.
- Changed file: `src/tools/schedulerTool.js` (in addition to Batch AJ's `memoryCandidatePolicy.js`).
- Exact-head CI pending. The latest run that predates this correction cannot verify the final Scheduler module graph.



## Batch AO — verify and remove the second Scheduler retention-weight override (2026-12-20)

- Re-read the entire `schedulerTool.js` after Batch AN instead of relying on the expected replacement count. One second call site used deeper indentation and remained after the first edit.
- Removed that remaining `memoryRetentionRiskWeight: DEFAULT_MEMORY_RETENTION_RISK_WEIGHT` property. Rechecked the whole file: no reference to the removed constant or any explicit retention-risk weight remains in Scheduler.
- Scheduler now leaves both the primary and per-day mixed-session candidate builds at the `buildMixedLearningSessionPlan` default of zero. The forecast/evaluation data remains available for audit, but it cannot add candidate priority points.
- This is a correction to Batch AN's completion statement: the second override is removed in this follow-up commit, not the first Batch AN commit.
- Changed file: `src/tools/schedulerTool.js`. Exact-head CI pending.



## Batch AM — verify the remaining live Scheduler, Exam and Task policy boundaries (2026-12-20)

- Traced each Scheduler policy module into `schedulerTool.js`. Availability/timezone conversion, session placement, horizon orchestration, source adaptation, watermark materiality, replan-trigger classification, revision diffing, reservation conflict detection and Todo finish suggestions are distinct steps in the live plan lifecycle. No unused named imports or duplicate production caller were found.
- The associated unit/scenario suites are registered in the standard model runner; browser acceptance separately covers Scheduler revision history, source-watermark persistence and Todo/commitment lifecycle replanning. The large horizon scenario matrix is not a duplicate of unit tests: it exercises cross-policy combinations and DST/availability edge cases.
- Traced `examQuestionSelectionPolicy.js` into the live Exam Questions tool and `examQuestionTrackerAnalytics.js` into Tracker. Selection, immutable attempt/marking evidence and Tracker aggregation are separate responsibilities. The real-browser marking criteria and Tracker analytics scenarios protect the UI path.
- Traced `tasksTool.js` and `trackerTool.js` to their single `main.js` mounts. The Task tool owns checklist/commitment timing interactions; the Tracker tool consumes the separate analytics projection. Both have browser acceptance.
- These modules are retained as KEEP: each has a live caller, a distinct contract and focused tests. No production changes were necessary in this batch.


## Batch AN — close the remaining test and template inventory with caller/runner evidence (2026-12-20)

- Reviewed the remaining storage, model and browser test paths against `tests/run.mjs`, `sync-js-check.yml` and the browser workflow. Each test is registered or explicitly invoked by the frontend CI job; no orphan test file or duplicate browser harness was found.
- Storage tests cover separate contracts: Assessment associations, Exam Question immutable attempts/marking revisions, learning-evidence/profile merge, Scheduler plan revision persistence, schema shape, sync recovery, Task checklist timing and Task suggestion response idempotence.
- Browser tests cover distinct user journeys: Error Log, structured Exam Question marking, Scheduler obligation-source changes, revision history, durable source watermarks, Task checklist timing and Tracker question analytics. The onboarding/Scheduler browser tests were separately extended in earlier batches.
- Reviewed the six changed tool templates against their controller modules. Each is loaded by the corresponding `main.js` tool mount and its new controls have matching selector/callback references. No orphan template or duplicated control was found.
- The deterministic learning-allocation simulation remains a test-only validation artefact; it is not shipped as runtime logic and provides scenario evidence for the finite workload policy.
- These remaining test/template paths are KEEP. No production changes were required in this batch.


## Batch AP — finish the Scheduler date-validation and day-arithmetic audit (2026-12-20)

- Found three more early-ISO-year edge cases in Scheduler-facing source projections:
  - `schedulerAvailabilityPolicy.js` used local `new Date(year, month - 1, day)` validation and `Date.UTC(year, ...)` for wall-clock conversion.
  - `schedulerSourceAdapter.js` used a local Date parse/round-trip that could reject year 0001–0099.
  - `schedulerTodoFinishPolicy.js` used `Date.UTC` to calculate the age of prior responses for fairness ordering.
- Replaced availability/source validation with the shared strict `parseDateOnly` contract. The availability converter now builds UTC timestamps with `setUTCFullYear`/`setUTCHours`, preserving literal years below 100 for both the target wall-clock and the offset-projection calculations. Removed the now-unused local date regex.
- Replaced Todo-finish response-age arithmetic with ISO UTC date parsing after the existing strict validation. No fairness weights, cooldown lengths, availability windows, DST disambiguation or scheduling policy thresholds changed.
- Added tests for 0099-12-31 in availability wall-clock resolution (UTC), Todo source due-date projection across 0100-01-01, and recent-response fairness age across the 0099→0100 boundary.
- This is a consistent correctness fix across date-only Scheduler inputs; the separate time-zone conversion still owns IANA/DST semantics.
- Changed files: `src/tools/schedulerAvailabilityPolicy.js`, `tests/schedulerAvailabilityPolicy.mjs`, `src/tools/schedulerSourceAdapter.js`, `tests/schedulerSourceAdapter.mjs`, `src/tools/schedulerTodoFinishPolicy.js`, `tests/schedulerTodoFinishPolicy.mjs`.
- Exact-head CI pending.



## Batch AQ — verify workload-envelope and Scheduler composition contracts (2026-12-20)

- Traced `dailyWorkloadEnvelopePolicy.js` through `mixedLearningSessionPolicy.js`: it is the live owner of recommended target, essential floor and optional stretch bands. It does not manufacture extra demand, does not treat unestimated items as zero-minute tasks, respects hard reported availability, and only exposes stretch when history/readiness/useful-demand/availability gates pass. The 20-case suite covers the boundary conditions; no duplicate envelope logic was found in the caller.
- Rechecked the Scheduler composition boundary after Batch AN/AO: `mixedLearningSessionPolicy.js` keeps retention-risk weighting at zero by default; `schedulerTool.js` no longer passes a non-zero override in either the primary-day or per-day planning path. The policy version and forecast evidence remain available for decision provenance, but the provisional predictor cannot alter candidate ranking.
- The availability/source-adapter/Todo-finish date fixes in Batch AP are isolated to validation and ordinal arithmetic. The tests retain the existing DST, learner-confirmed hard-block, source-ownership, response-suppression and fairness semantics.
- No further source changes were made in this batch. The daily envelope and the Scheduler orchestration/policy modules have separate responsibilities and are not redundant.
- Exact-head CI pending.



## Batch AR — correct the repair-policy call graph and necessity verdict (2026-12-20)

- Reopened the earlier `sessionRepairPolicy.js` “not wired” finding after inspecting the complete production call graph rather than only searching direct imports from `memoryTool.js` and `schedulerTool.js`.
- `learningSessionLifecycle.js` imports and invokes both `selectRepairSweepCandidates` and `classifyRepairAttempt`; `schedulerTool.js` imports and invokes the lifecycle. The policy therefore participates in the live first-pass → repair-sweep → bounded additional attempt → future-obligation flow.
- Corrected the ledger's false “not wired / not user-visible” conclusion and changed the source/test verdicts to KEEP / LIVE. Its separate module is justified: it owns the selection/classification rules while the lifecycle owns session state transitions and persistence.
- This is an audit correction only; no code changed.



## Batch AS — complete the main persistence-path review and record remaining race boundary (2026-12-20)

- Reviewed the changed persistence paths in `db.js` beyond the earlier Topic/Assessment pass:
  - Memory attempts commit the target projection, immutable evidence and merged learner profile in one IndexedDB transaction; exact duplicate evidence is a no-op and cannot restore stale target/profile state.
  - Error Log records are editable by design; full-backup replacement reconciles adds/updates/deletes and queues the corresponding sync mutations.
  - Exam Question attempts are immutable/idempotent, validate current question content version and criterion outcomes, and atomically add generated Error Log entries. Marking corrections are separate immutable events with a chronological, contiguous supersession chain.
  - Full Exam Question replacement validates included question/version/criterion references and marking chains before transactional reconciliation; existing event IDs cannot be rewritten.
  - LearningSession storage validates the stable manifest, positive item durations, append-only event history, first-pass outcomes, repair progression, future obligations and terminal immutability. Explicit full replacement is the only path that removes omitted sessions.
  - Scheduler plan revisions allocate their per-series sequence inside a serialized IndexedDB write transaction and enforce immutable existing revision IDs during backup replacement.
  - Topic revision events are written with the Topic record in a transaction; Topic and Assessment backup replacement validates references and reconciles both record sets. Assessment save validates subject and Topic endpoints in its multi-store transaction.
- Confirmed the Batch AE removal in the session normalizer is present on the audit branch: membership validation now checks only the untrusted repairQueue; it no longer repeats the tautological membership check for item IDs immediately after inserting those IDs into the same Set.
- Remaining review caveat: `saveExamQuestion` and `saveTopic` validate some cross-store associations through separate reads before their write transaction; backup replacement also validates referenced subject/topic sets before its final write transaction. This leaves a theoretical cross-tab delete/modify race. The existing single-user UI paths and acceptance tests do not exercise that concurrency. Do not silently claim strict relational atomicity for these two paths; decide whether the additional transaction complexity is warranted before calling the DB audit closed.
- No further DB source edit was made in this batch. The distinct persistence helpers have separate immutability, transaction, or restore semantics; no safe broad consolidation was evident.



## Batch AT — preserve explicit learner availability provenance during sample upgrades (2026-12-20)

- Re-audited `seedOnboardingDemoWorkspace()` against the stated additive-upgrade rule. The existing upgrade check compared sample window IDs/times but did not require missing provenance; a learner-declared window that happened to match the original sample hours could therefore be relabelled `demo-default`.
- This would not change the window's times, but it would silently rewrite who supplied the availability. The `source` field is semantically important because Scheduler distinguishes learner-declared availability from illustrative sample defaults.
- Tightened the migration condition: only a matching legacy window whose `source` is absent/null is upgraded to `demo-default`. Existing `learner-declared` and `demo-default` values are preserved exactly.
- New sample profiles still receive the explicit demo-default source from the seed constant. Edited sample windows remain unchanged because their values no longer match the legacy defaults.
- Changed file: `src/main.js`. The current browser acceptance test verifies fresh sample provenance and workspace isolation; a dedicated re-entry regression for an explicit learner-declared window remains desirable and is recorded as a test gap. Exact-head CI pending.



## Batch AO — make the Qt package smoke test wait for the actual frontend-ready state (2026-12-20)

- The latest native packaging run failed on both Ubuntu 24.04 and 26.04. Logs showed the smoke test repeatedly clicking “Browse all tools” but never reaching Scheduler; the app itself did not report a frontend load failure.
- Traced the race: Qt's `loadFinished` event only proves the HTML document loaded. `main.js` still performs IndexedDB initialisation, schema/backfill work and event-handler setup before hiding `#loadingOverlay`. The smoke test began clicking the static browse button before this asynchronous startup completed, so it could dispatch clicks before the catalogue handler was attached.
- Added an explicit readiness gate: wait until the loading overlay's computed display is `none` before touching onboarding, pinned tools or the catalogue. Scheduler success now requires the actual tool element to be visible, not merely present in the DOM.
- Increased the cold-start budget from 30 to 60 seconds and made the timeout message describe the required interactive state. This does not bypass onboarding or directly inject Scheduler; navigation still uses the same user-facing catalogue.
- Changed file: `desktop/linux/qt/main.cpp`. Both Qt matrix legs must pass on the next run before this fix is considered verified.



## Batch AU — add state-level diagnostics to the deleted-analysis Scheduler acceptance case (2026-12-20)

- The next Scheduler browser run passed all 1,318 model/schema assertions and the IndexedDB suites, then passed the deleted-card stale-target scenario and the surrounding replanning/retention scenarios.
- It failed when opening the separately prepared deleted-analysis session: the saved-session row was present and the runner panel was visible, but the expected `open-activity` button for `memory:scheduler-deleted-planned-analysis` was absent. This is not the same stale-copy assertion fixed in Batch AK.
- Added a bounded failure diagnostic to the browser test that captures the persisted session's status/phase/current item and the rendered runner text/HTML before asserting the missing action. This will distinguish a lifecycle/state-selection defect from an item rendering or activity-kind defect.
- No production code changed in this batch. Do not weaken the acceptance assertion; the deleted analysis must fail closed just like a deleted card and must never load unrelated Memory items.


## Batch AO verification update — Qt matrix green (2026-12-20)

- The revised native smoke test passed on **both Ubuntu 24.04 and Ubuntu 26.04**: Debian package build, install-layout validation, packaged executable launch under Xvfb and actual Scheduler navigation all succeeded.
- The full frontend run on code commit `a8b1148a22c2b614473661bf23a42d077c19cfbd` has passed syntax, model/schema, IndexedDB recovery, structured marking, account lifecycle, onboarding/sample isolation, system messages, Tracker analytics, Error Log, Topic revision, Todo checklist timing and Scheduler revision-history browser scenarios. The evidence-triggered Scheduler replanning scenario (including the new deleted-analysis target case) is currently running; Todo/commitment lifecycle and source-watermark browser scenarios remain queued.
- The onboarding isolation test now passes with the initial-sync readiness wait and backend acknowledgement assertion; the account lifecycle test also passed on this run with the original readiness timeout.



## Batch AV — prevent user data from taking the pristine-demo deletion shortcut (2026-12-20)

- Audited the complete destructive path behind `deleteAllData()`. The prior `isOnDemoData()` check compared exact nodes/quotes/cues, card IDs, assessments and Error Log count only. It ignored the shipped demo's existing Task collection and user-owned data in Topics/revision events, commitments, journals, profiles, learning evidence, Exam Questions/attempts/marking revisions, LearningSessions and Scheduler plan revisions. Editing a demo Task or adding one of those records could therefore still classify the workspace as "pristine demo" and bypass the full danger-zone confirmation/backup flow before `wipeDatabase()` erased everything.
- Replaced the narrow positional check with a pure `isPristineDemoDataset(current, demo)` guard. It compares all shipped/user-owned collections as stable, order-independent record sets; collections absent from the shipped dataset must remain empty. Subject, deck, heap and Task edits are now detected as well.
- Preserved the intentional exception for studying shipped demo cards: known SRS metadata and card `updatedAt` may change without blocking the easy path, but card content, links, tags, identity or count changes make the workspace non-pristine.
- `deleteAllData()` now loads every relevant collection before deciding which confirmation flow to show. The actual wipe remains unchanged and still clears all stores.
- Added `tests/demoDataGuard.mjs` and registered it in `tests/run.mjs`. Coverage includes pristine data, SRS-only changes, edited card content/links, Task edits/additions and an added record in every other protected collection.
- This is a data-loss prevention fix, not a cosmetic prompt change. A false negative merely shows the safer full confirmation path; a false positive could have erased learner records without the expected warning.
- Changed files: `src/demoDataGuard.js`, `tests/demoDataGuard.mjs`, `src/main.js`, `tests/run.mjs`. Exact-head CI pending.


## Batch AW — make the deleted-analysis diagnostic wait for asynchronous session selection (2026-12-20)

- The first diagnostic version used a synchronous locator count immediately after clicking the saved-session button. The resulting snapshot showed the persisted analysis session already active but the runner still rendering the prior card session; this was captured before the delegated async click handler had necessarily finished its subsequent state refresh/render.
- Corrected the diagnostic to wait up to 15 seconds for the exact analysis `open-activity` control, then capture the persisted session and rendered runner only if that wait genuinely times out. This preserves the acceptance assertion while avoiding a false failure from observing an in-flight UI transition.
- No production code changed. The next exact-head browser run will establish whether the original five-second failure was merely a slow IndexedDB/UI transition or a genuine state-selection defect.


## Batch AX — make the returned Scheduler session a one-time default (2026-12-20)

- The deleted-analysis browser case exposed a real state-selection defect. After returning from Memory, Scheduler displayed its saved sessions; selecting the separately prepared analysis session correctly persisted its active state, but the runner later reverted to the original card session.
- The root cause was loadData() reapplying context.sessionId on every refresh. Saving/resuming a session emits a database-change event; the resulting Scheduler refresh therefore reset the learner's explicit selection to the return-context session.
- A sequence guard alone and an explicit-selection flag alone were insufficient. The final fix makes context restoration a one-time default via state.contextSessionApplied; explicit view/resume consumes that default, and the sequence guard prevents overlapping asynchronous selections from overwriting the latest request.
- The existing browser acceptance remains strict: the deleted analysis must fail closed, expose no unrelated Memory item, and leave prepared sessions intact. No assertion was weakened.
- Changed file: src/tools/schedulerTool.js.
- Exact-head browser verification: deleted card and deleted analysis source scenario passed on code head 276e16f1f48ad38c7c72e8577cbf2af305c4dfe3 (frontend run 50613211102).

## Batch AY — preserve retention forecasts without allowing them to affect live priority (2026-12-20)

- Batch AN/AO correctly removed the live Scheduler's default 15-point experimental retention-risk weight because the benchmark did not beat simple baselines. That also unintentionally disabled forecast generation: buildMemoryReviewCandidates() only calculated a forecast when the weight was greater than zero.
- The Scheduler revision manifest still requires forecast provenance for later evaluation/calibration, even when the forecast must not influence ranking. Added a separate explicit includeRetentionForecast / memoryIncludeRetentionForecast switch. Scheduler requests forecasts for due Memory candidates while the priority weight remains zero.
- The resulting forecast is retained in the decision trace, including unavailable reasons such as no-confident-retrieval-anchor; retentionRiskContribution remains zero and native Memory priority/SRS dates remain unchanged.
- Added direct candidate-policy and mixed-session tests proving that forecast evidence is available for audit at zero weight without affecting the priority score. The real-browser Topic/Assessment retention assertion now passes.
- Changed files: src/tools/memoryCandidatePolicy.js, src/tools/mixedLearningSessionPolicy.js, src/tools/schedulerTool.js, tests/memoryCandidatePolicy.mjs, tests/mixedLearningSessionPolicy.mjs.
- Exact-head verification: 12 Memory candidate tests and 18 mixed-session tests passed; the Scheduler evidence-triggered browser scenario passed on code head 276e16f1f48ad38c7c72e8577cbf2af305c4dfe3.

## Batch AZ — clear local activity history during full workspace deletion (2026-12-20)

- The destructive wipeDatabase() path cleared learner content, journals and timer data but omitted the local-only activityEvents store. Those events feed Scheduler historical-capacity estimates, so they could survive a full wipe and influence a newly created workspace.
- Wired the existing tested clearActivityEvents() helper into the full wipe. It clears the events and resets the local tracking/pruning timestamps; it does not create cloud tombstones because activity events are intentionally local-only.
- Updated both demo and full-delete confirmation copy to disclose that local activity history is cleared. Activity events remain outside the pristine-demo content comparison because ordinary study activity on shipped demo cards is derivative usage history, not learner-authored source content; the wipe still removes it.
- The existing data-insights test already verifies that the helper removes all events and resets tracking metadata.
- Changed file: src/main.js.
- Exact-head syntax, model, IndexedDB and browser verification passed on head 276e16f1f48ad38c7c72e8577cbf2af305c4dfe3.

## Batch BA — exact-head verification and onboarding isolation closure (2026-12-20)

- Exact audit head: 276e16f1f48ad38c7c72e8577cbf2af305c4dfe3.
- Frontend workflow run 50613211102: success. Browser module syntax passed; model/schema runner reported 1,326 assertions passed, 0 failed; adversarial Scheduler revision-manifest suite reported 25 passed, 0 failed; IndexedDB recovery/cross-tab locking passed; all configured browser workflows passed, including account lifecycle, onboarding/sample isolation, contextual messages, Tracker, Error Log, Topic revision, Todo, Scheduler revision history, evidence-triggered replanning, Todo/commitment lifecycle and source watermarks.
- Qt desktop build run 50613211104: success.
- Qt Linux package run 50613211106: success on both Ubuntu 24.04 and Ubuntu 26.04, including packaged executable smoke tests and Scheduler navigation.
- The onboarding/sample isolation failure is resolved rather than dismissed as flaky. The browser test now waits for window.neuronetInitialSyncSucceeded, verifies the real account's pending record appears in backend push batches, verifies scratch-only IDs never appear in a cloud push, and confirms the real account outbox is unchanged after sample activation. The same exact-head run passed this test and account lifecycle.
- PR #87 currently targets release head 66ab002518c860030c2d9e9a24af410cf19374e6; audit branch is zero commits behind and GitHub reports it mergeable. PR #87 has 45 changed paths (+1,683/-287). This is verification, not merge approval.

## Batch BB — reconcile the complete PR #86 footprint (2026-12-20)

- PR #86's current head is 66ab002518c860030c2d9e9a24af410cf19374e6; the paginated files endpoint contains 150 unique paths, matching the complete inventory in this ledger. GitHub's aggregate is +46,490/-565.
- The per-file API sum is +36,425/-564. Its 27 zero-stat records comprise 26 added test files (9,981 lines) plus the modified tests/learning-evidence-storage.test.mjs (+84/-1). tests/learningEvidence.mjs (+2/0) is already included in the per-file sum. The two other patch-omitted files, src/db.js and src/tools/schedulerTool.js, have non-zero API stats already included in that sum.
- Reconstructed omitted delta is therefore +10,065/-1; adding it to the per-file sum gives +46,490/-565 exactly. The four-addition discrepancy recorded in Batch R belonged to the earlier PR head and is superseded. There is no remaining aggregate/per-file discrepancy at the current head.

## Batch BC — explicit residuals and release boundary (2026-12-20)

- The persistence audit found a theoretical cross-tab association race: saveTopic / saveExamQuestion and some replacement paths validate related Subject/Topic records in reads separate from their final write transaction. A concurrent deletion from another tab/device could leave a dangling reference. Fully eliminating it would require coordinated multi-store validation and atomic cascade changes across Subject, Topic, Exam Question and Assessment persistence; this was not expanded into a broad late-stage refactor. Do not claim strict relational atomicity for these paths; keep this as an explicit follow-up.
- The client-side sync/outbox/snapshot/restore implementation and workspace guards were audited. The deployed backend implementation is hosted outside this repository and is not available here, so server-side transaction/version semantics cannot be independently verified from this audit.
- UI templates, selectors, callbacks, responsive CSS and reduced-motion handling received code-level review; a separate visual review on target screen sizes has not been performed.
- The repository is public. The Phase 2 repair/handoff documents remain committed because the user requested durable project documentation; no deletion or relocation was made. Their continued public publication is an explicit user decision to make before merging.
- No merge, deploy, release or tag was performed. PR #87 remains a review boundary; only the user can approve merging.


## Batch BD — revalidate audit base and challenge the derived-tag hypothesis (2026-12-20)

- Re-fetched both pull requests and compared their actual refs. PR #86's current head and PR #87's base are both `66ab002518c860030c2d9e9a24af410cf19374e6`. PR #87's audit branch is 220 commits ahead and zero behind that base. **No rebase was needed**; forcing one would have added risk without incorporating newer release-candidate code.
- Reconciled PR #87's live aggregate: 45 changed paths, **+1,734 / -287**. The PR description's earlier +1,683 figure is stale. Current audit head after this review is `6775738df05b5df565ca01bd2d4e6bd5d9d6b1c3`; compared with the previous verified head `2cf705af5ae2a2549552d90974f9e76abe4519f3`, it is seven commits ahead but has **zero changed files**. The intervening tag-guard experiment was fully reverted; no net runtime/test change remains.
- Challenged an apparent omission in `isPristineDemoDataset`: the standalone `tags` store is not independently compared. Inspection showed that this store is a **derived index**, not canonical learner data. `collectTagTitles` reconstructs it from tags embedded in Nodes, Quotes and Cards; startup `syncTagStoreFromData` rebuilds it when inconsistent; Mindmap writes the canonical tag onto the item after creating the index entry. Those canonical records are already compared by the guard. The shipped `demo-data.json` has no `tags` collection, so comparing the derived index against an absent export field would incorrectly classify an otherwise pristine demo workspace as modified. The proposed inclusion was therefore rejected and reverted. This is a documented false positive, not a product defect.
- Rechecked cross-store validation in `db.js`. `saveAssessment` performs Subject and Topic reads inside its final multi-store write transaction, providing the correct atomic pattern. In contrast, `saveExamQuestion` validates Topic associations before opening its write transaction; `saveTopic` reads its Subject and existing Topics before writing; and the corresponding full-replacement paths validate some references before their final transaction. These leave the previously documented theoretical cross-tab race. No partial patch was made: closing it properly requires coordinated transaction/cascade semantics across saves, backup replacement, subject deletion and subject merge, not merely moving one read into one transaction.
- Inspected the full workspace deletion path. `wipeDatabase` clears the stores through a sequence of separate transactions, each of which queues its own cloud deletion tombstones; timer state/history is in localStorage and activity events are local-only. This means the overall wipe is not one atomic operation: interruption can leave a partially cleared local workspace. This is now an explicit reliability question to resolve against the required cloud-tombstone and local-state semantics; no broad rewrite was attempted during this audit pass.
- Reconfirmed a documentation-policy conflict. The public README says documentation and architecture notes are deliberately kept private, but PR #86 includes `docs/phase-2-local-agent-handoff.md` and `docs/phase-2-repair-plan.md`; PR #87 also adds the audit ledger. PR #86's description says private planning/handoff artifacts were removed, which is not true of those two current changed paths. Keep the audit evidence durable for now, but do not treat the public placement as approved. Resolve the repository-policy conflict before merging either PR.
- Verification boundary: the previous exact-head frontend and Qt workflows passed at `2cf705af5ae2a2549552d90974f9e76abe4519f3`. The exploratory commits were reverted to the identical source/test tree, so they do not change that code evidence. No new workflow run was reported for the documentation-only audit update; do not claim a fresh exact-head run.


## Batch BE — distinguish delivered capabilities from research and unfinished hooks (2026-12-20)

This pass checks the feature claims against actual production call paths, rather than treating the existence of a policy module or its tests as proof that the learner receives the capability.

| Capability | What the current code actually delivers | Boundary / not yet delivered |
|---|---|---|
| Memory review and S/D/U adaptation | `memoryPolicy.js` calculates the active S/D/U transition, learner-profile-adjusted weights, phase and the live `nextReview` value. Scheduler candidate selection consumes the active Memory policy. | The coefficients and profile heuristic are pre-M1 and regression-pinned; they are not yet calibrated from representative learner outcomes. |
| Retention forecasting/calibration | `retentionPredictionModel.js`, `retentionCalibrationPolicy.js`, history replay and `retentionSessionAdapter.js` produce forecasts, evaluate due-time observations and update item-local forecast calibration. Scheduler now records forecast provenance even at zero priority weight. | This experiment **does not change live S/D/U or `nextReview`**. The benchmark did not beat simple baselines. It must not be represented as adaptive SRS interval improvement. |
| Question and Memory duration estimates | `attemptTimingPolicy.js` provides robust, bounded estimates; Exam Questions and Scheduler use the question/analysis duration estimators. Sparse evidence abstains or borrows from broader history with confidence labels. | `interpretQuestionTimingChange` has tests but no production caller in the Exam Question, Scheduler, Tracker or app-shell paths inspected. No faster/stronger learner acknowledgement is currently surfaced. Keep this classified as an unintegrated hook, not a delivered user feature. |
| Topic revision recommendations | Topic revision history, explicit assessment associations and Memory/Exam activity feed transparent Topic recommendations; Topic session completion records activity. | Topic activity is deliberately **not mastery evidence**. A completed Topic session remains `unknown` for retrieval correctness. |
| Assessment urgency | Only confirmed, active, explicitly Topic-linked assessments inside the configured preparation window contribute. The generic policy default is 80, while the live Topic revision caller deliberately supplies a bounded contribution of 8. | The 8-point live setting is provisional and not calibrated against real learner outcomes. The distinct generic default is intentional, not the live Scheduler weight. |
| Task effort estimates | Confirmed/adjusted work intervals and explicit comparable groups feed robust estimates; sparse or inconsistent samples cause abstention. | A running timer or elapsed wall-clock time alone is not treated as confirmed effort. This is a deliberate evidence constraint. |
| Scheduler planning | Mixed Memory/Exam/Topic composition, workload envelope, declared availability, DST-aware placement, source watermarks, replanning and immutable revisions are connected in the live Scheduler. | Priority weights, envelope thresholds and capacity heuristics still need calibration against actual learner histories. Explanations expose policy contributions; they do not make provisional values empirically validated. |
| Fresh learner preview | Scratch workspace isolation, reset/return paths and the three learner-starting approaches have automated browser coverage. | The user has not yet completed the required owner-operated UX acceptance. Automated success is not a substitute for that gate. |
| Cloud sync of new records | Frontend outbox, snapshots, restore and workspace guards include the new collections. | Backend Worker PR #10 remains unreleased; end-to-end cloud round-trip is not yet a delivered release capability. |
| Native desktop | Qt Linux packaging and the actual packaged-app smoke navigation have passed on the two configured Ubuntu versions. | Desktop journal-repository integration is deferred; do not imply the browser journal has migrated to the local repository. |

- This matrix is a feature-truth statement, not a line-count judgement. It separates live capability, bounded experiment, provisional policy and external release dependency.
- The important gap is retention adaptation: the active S/D/U scheduler does adapt using its existing factors, but the newer retention predictor/calibrator is not yet allowed to alter review intervals. That boundary is deliberate given current benchmark results, not an implementation success to overclaim.
- The timing acknowledgement helper is similarly not a user-visible feature yet. Its estimate functions are live and useful; the acknowledgement function remains an unintegrated optional hook and should not be described in onboarding or release notes until wired and accepted.


## Batch BF — keep device-wide Timer data out of demo-workspace deletion (2026-12-20)

- Traced the Timer store end to end. `timerEngine.js` persists state, settings and a 60-day focus history in device-wide localStorage keys; it is deliberately not part of an IndexedDB workspace. Scheduler reads that aggregate through `getTimerHistory`.
- Found a real scope mismatch in the delete path: both the pristine-demo shortcut and the full workspace wipe called the same `wipeDatabase()`, which unconditionally called `timerStore.clearData()`. Deleting re-importable demo records could therefore erase Timer state/history belonging to the device generally, not just that demo workspace.
- Changed `wipeDatabase` to accept an explicit `clearDeviceTimerData` option. Demo-only deletion leaves it false and preserves device-wide Timer state/history; the typed, full-delete path passes true and still clears it. Updated both confirmation messages to distinguish workspace activity history from device-wide Timer data.
- Added a browser regression to `tests/browser/onboarding_sample_workspace.py`: import the shipped demo dataset, seed a known device Timer history, delete the pristine demo workspace through the real profile UI, and verify the workspace records disappear while Timer history remains unchanged.
- Also corrected an inaccurate comment/confirmation claim: `activityEvents` are workspace-local and support activity summaries/data insights; the Scheduler's current historical capacity samples are built from Memory evidence and Exam Question attempts, not from `activityEvents` or Timer history. Timer aggregates are included in source provenance/watermarks and their changes intentionally trigger a visible replan notice, but `projectTimerWorkloadSignals` is marked `affectsScheduling: false`; they do not currently change the workload envelope or candidate placement.
- Keep the Timer provenance path for now because it is explicitly tested and preserves a record of changed context. Do not describe Timer history as an active capacity estimator until the policy actually consumes it.
- Verification status: source and browser regression are committed to the audit branch. No new exact-head workflow result has been reported for these changes; CI/browser verification remains pending. The previous green run does not cover this new deletion-path change.


## Batch BG — justify the largest persistence and Scheduler footprints; reconcile release metadata (2026-12-20)

### Persistence boundary: `src/db.js`

- Compared the exact PR #86 base and head versions: `db.js` grows from **5,054 to 7,525 lines** (+2,471) and adds **50 exported persistence/workspace operations**, with no removed exports.
- Those exports group into real data contracts rather than 50 unrelated utilities: workspace isolation/reset and pinned-tool handling (8); Error Log CRUD/replacement (5); Exam Question, immutable attempts/marking revisions and replacement (13); Learning Session lifecycle/storage (5); Scheduler plan revision history (5); Topic/revision history (8); Assessment calendar and replacement (6).
- These operations are required because the feature set now persists distinct records, enforces immutable histories, coordinates sync outbox writes, and supports backup replacement and workspace isolation. Explicit per-domain entry points are not dead code merely because they share the same IndexedDB boundary.
- The module is nevertheless a maintenance hotspot. Its central role is justified by transaction coordination; a future split should preserve one transaction/sync contract and be driven by clearer domain ownership, not by moving functions into files for appearance. No arbitrary extraction was made.

### Scheduler orchestration: `src/tools/schedulerTool.js`

- The new file is **4,331 lines / about 216 KB**, with 103 function declarations and imports from the distinct policy modules. It owns the Scheduler UI, data loading, Topic/assessment panels, source snapshots, revision history, explanations, learning-session runner, replanning and plan persistence. It is not 4,331 lines of duplicated scheduling mathematics.
- The policy responsibilities are already separated into dedicated modules for availability, placement, horizon planning, workload, candidate composition, source adaptation, watermarks, replan triggers, revision diffs/reservations, Todo finish suggestions and learning-session lifecycle.
- The main maintainability hotspot is the large `buildPlan` orchestration path (roughly 1,000 lines), which coordinates today's plan, multi-day horizon, obligations, reservations, manifests and persistence. Its stages are functionally distinct, but no defect has yet justified a risky release-time rewrite. Record a post-acceptance refactor candidate: split only at real pipeline boundaries, preserve the existing manifest and scenario tests, and compare decision output before/after. Do not remove planning stages merely to shorten this file.

### PR #86 metadata integrity

- The live PR API says PR #86 is based on `4fdaccb`, head `66ab002`, **150 files, +46,490 / -565**, and 2,112 commits ahead by direct comparison. Its description still reports head `460395c`, 145 files, +44,938 / -564 and 1,923 commits. The description is stale.
- Addition/deletion totals also disagree across GitHub surfaces: PR aggregate +46,490 / -565; paginated per-file statistics sum to +36,425 / -564; compare-commit file statistics sum to +24,883 / -500. The full 150-path inventory is reconciled, but these API line totals are not. Do not present any one of these totals as a proven count of necessary code. The audit is based on actual file purpose, call paths, contracts and verification, not an arbitrary line target.
- PR #86's body also says the private planning/handoff artifacts were removed, while the two Phase 2 documents remain in its current changed-file list. This is a separate accuracy/policy issue, not a code-pruning opportunity.


## Batch BH — include Exam Question history in the full workspace wipe (2026-12-20)

- Traced the full delete path against every canonical collection in `isPristineDemoDataset`. It fetched Exam Questions, attempts and marking revisions to decide whether the workspace was pristine, but `wipeDatabase` did not call the existing `clearExamQuestionData` operation. A full delete could therefore leave the question bank and its assessment history behind.
- Added the missing `clearExamQuestionData` import and invoked it in the full workspace wipe. The existing DB operation clears the `examQuestions` store and the shared `examQuestionAttempts` event store; the latter contains both immutable attempt events and marking-revision events distinguished by model version. Both cloud collections receive deletion tombstones.
- Updated the full-delete confirmation to name the Exam Question bank, immutable attempts and marking corrections explicitly.
- Extended the real-browser workspace lifecycle test: after verifying demo-only deletion preserves device Timer state/history, it creates a real Exam Question, persists an immutable attempt and a marking correction, enters the full typed-delete flow, and asserts that the question, attempt and correction projections are all empty and device Timer history is cleared.
- This is a genuine data-integrity defect, not a refactor or line-count change. It was found by comparing the destructive operation against the complete canonical data inventory.
- Verification status: the production fix and browser regression are committed, and the browser test is explicitly invoked by `.github/workflows/sync-js-check.yml`. No new exact-head workflow result is available yet; do not mark this fix verified until that workflow runs successfully.


## Batch BI — close the full-delete path against the complete Exam Question contract (2026-12-20)

- Rechecked the implementation after adding the missing wipe call. Exam Question attempts and marking corrections are intentionally stored in the same append-only `examQuestionAttempts` IndexedDB event store, distinguished by model version; `getAllExamQuestionAttempts` and `getAllExamQuestionMarkingRevisions` are separate typed projections over that one store. The existing `clearExamQuestionData` correctly clears both logical event types and their cloud tombstones, so no second physical store or duplicate clear function is needed.
- Confirmed `main.js` now imports the existing `clearExamQuestionData` export; the first patch initially added the call before the import and was corrected before finalizing the audit change.
- Strengthened the browser fixture to persist a real question, a valid attempt and a later official-mark-scheme correction before entering the typed full-delete flow. The fixture uses the same model constructors and provenance values as the storage tests.
- This avoids a superficial test that merely checks an empty question bank: it verifies the two immutable event projections are also removed. The existing storage suite separately verifies that the clear operation queues tombstones for both physical collections.
- Current verification remains pending because no new GitHub Actions run has been reported for the latest audit head.


## Batch BJ — make workspace deletion scope truthful (2026-12-20)

- Compared the wipe operation against every IndexedDB object store. All canonical learning/content collections are now cleared through their domain clear operations: Nodes, Quotes, Cues, Cards, Tags, Heaps, Decks, Subjects, Tasks, Commitments, Topics and Topic revision events, Learning Evidence/Profile/Sessions, Exam Questions plus attempt/marking events, Scheduler revisions, Assessments, Error Log, Journals and workspace Activity Events.
- The remaining stores are intentionally retained: `pinnedTools` is workspace UI configuration; `syncOutbox`, `syncState`, `syncMeta`, `syncConflicts` and `syncSnapshotRecords` preserve deletion tombstones and cloud reconciliation state. Other saved account/scratch workspaces are separate IndexedDB databases and are not touched by the active-workspace wipe.
- Found that the old dialog said it deleted "everything from this browser" even though it only wipes the active workspace, preserves other workspaces and pinned-tool preferences, and preserves cloud-only records not present locally. The operation also clears device-wide Timer state/history on explicit full deletion.
- Reworded the gate, optional backup prompt, final warning, typed confirmation and success toast to state the actual scope: learning data in the active workspace is deleted; other workspaces, pinned-tool preferences and account sign-in remain; cloud-only records not present in the workspace are not erased. The demo-only path separately preserves device Timer state/history.
- Extended the browser acceptance to assert the scope disclosures as well as the actual data deletion. This is a correctness and user-consent improvement, not a cosmetic copy edit.
- Verification remains pending at the current audit head; the workflow explicitly compiles and runs this browser test.


## Batch BK — report partial workspace-wipe failures instead of silently dropping them (2026-12-20)

- The destructive-delete button previously invoked async `deleteAllData()` without awaiting or catching its promise. Any failure while loading the demo baseline, downloading the optional backup or clearing one of the sequential IndexedDB collections became an unhandled rejection with no reliable user-facing explanation.
- Because each domain clear commits its own transaction to preserve the correct per-collection sync tombstones, a later clear can fail after earlier collections have already been cleared. The overall wipe is not atomic.
- Changed the click handler to await the operation, log the failure and show an explicit alert explaining that deletion may be incomplete, some collections may already be cleared, and the learner should inspect/retry or restore from backup. This does not pretend to make the multi-transaction wipe atomic; it makes its failure mode visible.
- This is a reliability safeguard around an existing destructive workflow. The deeper atomic-wipe question remains open because combining all stores into one transaction must preserve the outbox/tombstone semantics and avoid an oversized transaction.
- Verification remains pending at the current audit head.


## Batch BL — document the Timer's device-wide boundary across scratch/account workspaces (2026-12-20)

- Confirmed `createTimerStore` uses device-wide localStorage, not the active IndexedDB database. Timer state/history is therefore shared while moving between account, sample and scratch workspaces.
- Scheduler includes the Timer aggregate in its source snapshot and source watermark; the browser acceptance deliberately verifies that a Timer-history change creates a provenance/replan update. However the summary marks Timer as `affectsScheduling: false`, and the current `collectHistoricalDailySamples` capacity inputs come from Memory evidence and Exam Question attempts, not Timer history.
- Consequence: Timer use during scratch preview can update the device-wide Timer history and may cause the account Scheduler to record a new source-watermark/replan revision, but it does not currently alter the account plan's workload envelope or candidate placement. This is shared device context, not a scratch IndexedDB record or cloud outbox write.
- No code change made: Timer is explicitly designed as device UI state. Keep this boundary visible in owner-operated scratch-preview acceptance. If the desired product contract is strict per-workspace Timer isolation, the history store—not merely its Scheduler watermark—must be scoped by workspace in a separate, tested design change.


## Batch BM — extract historical capacity evidence projection from Scheduler orchestration (2026-12-20)

- The historical daily-capacity collector was a self-contained transformation over two evidence streams (Memory evidence and Exam Question attempts), but lived as a nested function inside `initSchedulerTool` in `schedulerTool.js`. It read UI-controller state directly, making its evidence rules harder to test independently and adding another domain responsibility to the already large UI/orchestration module.
- Extracted the transformation to `schedulerHistoricalCapacityPolicy.js`. Its inputs are now explicit (`memoryEvidence`, `questionAttempts`, `windowDays`, and an injectable `now`), and its output remains the same sorted local-day sample structure consumed by the workload policy.
- Preserved existing semantics: only evidence with a session ID is attributable; timestamps are bounded to the rolling window and one-minute future tolerance; answer/review durations are independently validated; answer-phase time alone contributes to productive capacity; review dwell remains separately visible; Memory and Exam evidence aggregate by local calendar day.
- Added isolated tests for combined daily aggregation, missing session IDs, review-only evidence, time/duration rejection, fallback Memory duration fields, ordering, input immutability and invalid clocks. Registered the suite in `tests/run.mjs` and added syntax checks to the frontend workflow.
- This is a justified modularisation because it removes a pure policy calculation from DOM lifecycle orchestration and gives it a direct regression surface. It does not alter the Scheduler's capacity model or thresholds.
- Verification boundary: the files and test registrations are committed to the audit branch, but no local runtime or CI execution has yet been performed for this new head. Treat the suite as authored, not passed, until exact-head Actions results are available.


## Batch BN — Scheduler audit: future Topic revision capacity incorrectly capped by today's input (2026-12-20)

- **User-visible contract:** `tools/scheduler.html` labels the numeric control “Time available today (minutes)” (line 151). The explanatory copy says future dates are independently planned from their own due work, learning evidence and daily capacity history (line 272).
- **Observed implementation:** `src/tools/schedulerTool.js`, inside `buildPlan`, builds each future date from `day.hardAvailableMs` and a fresh `buildMixedLearningSessionPlan`. However, its separate Topic-revision budget also took `Math.min(..., availableMinutes * 60000, ...)`, reusing today's form value as a cap on every future date.
- **Why this is wrong:** the same future-day callback already computes that date's own workload target and capacity. The extra cap applied only to Topic revision, not to the Memory/Exam plan. A learner entering 30 minutes for today could therefore receive at most 30 minutes of Topic revision on a later day with a confirmed 90-minute window, even where that later day's own workload target allowed more. This contradicted the label and the independently planned future-day model.
- **Repair:** removed the today's-input cap from future Topic budgeting. The future budget now uses the future day's hard availability and its own selected workload target, falling back to that day's daily budget and then hard availability. Today's budget is unchanged.
- **Pseudocode correction:** future Topic budget = `max(0, min(futureDayHardAvailability, futureDaySelectedTarget) - futureDayPrimaryWorkload)`. Today's entered minutes do not appear in that calculation.
- **Verification boundary:** code and documentation are committed to the audit branch. No exact-head CI/browser run has yet been observed. Do not call this regression verified until the workflow runs or an appropriate browser integration scenario passes.
- **Scope:** this is a concrete planning correctness repair. It does not change prioritisation weights, capacity estimation, candidate ranking or the wider horizon algorithm.


## Batch BO — Scheduler plan persistence is not atomic across revision and sessions (2026-12-20)

- **Observed sequence:** `src/tools/schedulerTool.js` builds a revision manifest, awaits `saveSchedulerPlanRevision`, then loops through `sessionSaveEntries` and awaits `saveLearningSession` for each session.
- **Storage guarantees:** `src/db.js` saves a revision in a transaction on `schedulerPlanRevisions`; each Learning Session is separately saved in a transaction on `learningSessions`. Each individual operation is atomic, but the combined plan build is not.
- **Failure consequence:** if a session save fails after the revision is committed, the revision may describe session IDs that are missing, and earlier sessions in the loop may already have been committed. A first-session failure can leave a revision with no saved sessions.
- **Why this matters:** the Scheduler treats the revision as the durable explanation of the complete plan and uses revision reservations to avoid duplicate assignments. A partially saved plan can therefore be both incomplete for the learner and misleading to later planning.
- **Required design:** one database operation should validate the revision and all sessions, allocate the revision number, save both record types and queue their sync writes in one IndexedDB transaction spanning `schedulerPlanRevisions`, `learningSessions` and the sync outbox store. Any failure should abort the whole operation. Preserve session append-only checks and the unique series/revision index.
- **Not repaired yet:** this requires a coordinated storage API and caller changes. Do not patch with compensating deletes; they cannot reliably undo sync tombstones or concurrent tab activity.
- **Documentation:** added the issue and intended transaction pseudocode to `docs/scheduler-algorithm-map.md`. Until repaired, partial plan persistence is an explicit Scheduler correctness risk.
- **Verification:** source-level tracing only. No failure-injection or exact-head CI verification has been run for this finding.


## Batch BP — essential deadline classification ignored the Scheduler time zone (2026-12-20)

- **Observed behaviour:** `essentialWorkPolicy.js` converted timestamp deadlines and the current time to calendar dates with JavaScript's local `Date#getFullYear/getMonth/getDate`. It did not accept a time zone.
- **Conflicting source of truth:** the Scheduler has an explicit learner-selected IANA time zone and uses it for its availability calendar and local planning dates. `buildPlan` already computes `todayKey` in that configured zone.
- **Failure case:** at 00:30 UTC on 20 December, an 08:00 UTC deadline is “today” in UTC but still “upcoming” in America/Los_Angeles (where the current local date is 19 December). The old essential-work rule could classify the same record differently from the Scheduler's selected calendar, depending on the browser computer's time zone.
- **Repair:** essential-work date classification now accepts an optional IANA `timeZone`, formats both the current timestamp and timestamp deadlines in that zone, and rejects invalid explicit zones. `buildMixedLearningSessionPlan` passes the zone through to classification; Scheduler passes its configured zone for both today's plan and each future-day plan. Callers that omit it retain local-time behaviour.
- **Meaningful coverage:** added a timezone-boundary regression at the essential-work policy level and a mixed-planner integration assertion that the explicit zone reaches the decision.
- **Verification boundary:** tests are authored and registered through the existing essential-work suite. No exact-head CI or local runtime result is available yet.
- **User-facing impact:** essential-work floor classification now agrees with the date displayed by the Scheduler when the learner has selected a time zone different from the browser's system zone.


## Batch BQ — clarify Scheduler features that do and do not compete for timed capacity (2026-12-20)

- Traced the live composition in `mixedLearningSessionPolicy.js`, `learningCoverageBreadthPolicy.js`, and `schedulerTool.js`.
- Memory and Exam Questions are the only candidate types in the main mixed candidate ranking and micro-session allocator.
- Topic revision recommendations are built after that plan and receive only the remaining workload budget. They do not compete directly with Memory/Exam candidates.
- Todo Tasks and due Commitment occurrences contribute to essential-workload calculations, but the source adapter explicitly reports `affectsTimedPlacement: false`; they are not turned into timed Scheduler sessions. Todo finish suggestions are generated separately after the plan from residual workload.
- Timer history appears in the source snapshot and can affect revision provenance/replan detection, but its source summary says `affectsScheduling: false`.
- These are not automatically bugs: they may be deliberate scope boundaries. They are, however, important distinctions between “considered by the Scheduler” and “given a place in the timetable”. The algorithm map now states them directly and records the product decisions that remain open.
- Also documented the actual mixed ranking sequence: within-activity percentile ranks, +0.08 Exam preference, +0.18 carried-forward preference, diminishing Topic coverage for discretionary candidates, essential-first allocation and finite session packing. The numerical preferences are explicit but not yet proven optimal.
- No behaviour change in this batch. No extra tests added: this is a feature-truth and product-design finding.


## Batch BR — Timer history caused false Scheduler replans and unnecessary full source reloads (2026-12-20)

- **Contradiction:** the source adapter summary explicitly described Timer as secondary context with `affectsScheduling: false`, but Timer history was still included in Scheduler source watermarks and had a replan-trigger reason.
- **Observed path:** Timer finish/change/sync events called `refreshReplanAfterExternalSourceRefresh`, which reloaded every Scheduler source. The subsequent watermark comparison treated changed Timer history as a reason to hide the current plan and offer a rebuild, despite Timer history not affecting the workload target, candidate ranking or placement.
- **Why this was wrong:** a source change should stale a plan only when that source can change the plan's decisions. Timer history is not currently such a source. It is device-wide secondary context, so the old behaviour could prompt needless rebuilds and reload unrelated records after an ordinary Timer session.
- **Repair:** removed `timerHistory` from the source-watermark categories and removed its replan reason. The Timer event handler now updates only `state.timerHistory` when the normalized history actually changes; it no longer reloads all Scheduler sources or marks the plan stale.
- **Coverage:** added a source-watermark assertion that Timer history is excluded and a replan-policy assertion that Timer writes do not produce a trigger. The existing event handler change is covered by the same source boundary but still needs browser-level verification.
- **Product boundary:** Timer remains visible as secondary source context in a newly built plan. It is not treated as learning-time capacity evidence or a reason to rebuild an existing plan.
- **Verification:** tests are authored and registered; no exact-head workflow result yet.


## Batch BS — make Scheduler planning stages readable inside the controller (2026-12-20)

- Added plain-language section headings throughout `schedulerTool.js` to group availability, replanning, source records, revision explanations, plan display, carried-forward work, plan construction and session execution.
- Added ordered stage labels inside `buildPlan` so the full flow can be read from loading evidence through workload calculation, Topic allocation, today's placement, future dates, reconciliation, provenance and persistence.
- Extracted the 137-line future-day callback into a named nested function, `buildFutureDayPlan`. It remains inside `buildPlan` so its dependencies stay visible and no artificial module boundary is introduced.
- The extraction is intended to be behaviour-preserving; the actual future Topic budget correction is separately documented in Batch BN.
- Updated `docs/scheduler-algorithm-map.md` to connect the pseudocode to the current named functions and explain the internal stage order.
- No test suite was added solely for this organisation change. Exact-head CI syntax and full test results remain the verification requirement.


## Batch BT — historical capacity grouped evidence by the browser time zone, not the Scheduler calendar (2026-12-20)

- **Observed behaviour:** `collectHistoricalDailySamples` grouped Memory and Exam answering durations with `Date#getFullYear/getMonth/getDate`, which uses the browser computer's local time zone.
- **Conflict:** the Scheduler has its own explicit IANA time zone and uses it to determine the current local date, availability windows and future planning days.
- **Consequence:** evidence near midnight could be assigned to a different day from the Scheduler's calendar. That changes the daily totals used to calculate the historical median and variability, and can therefore change the workload target.
- **Repair:** the collector now accepts the configured time zone and uses `schedulerLocalDateKeyAt` for each evidence timestamp. `buildPlan` passes `availabilitySnapshot.timeZone`.
- **Verification:** source-level change only; exact-head CI has not yet covered this commit. Existing availability-policy tests cover IANA local-date conversion, but no dedicated browser test has yet asserted the full evidence-to-capacity grouping path.


## Batch BU — successful old-version Exam Question attempt could retire current-version unfinished work (2026-12-20)

- **Observed behaviour:** `hasSuccessfulEvidenceAfter` retired an Exam Question future obligation when any later attempt for the same question ID achieved full marks with confidence at least 0.7. It did not compare the attempt's `questionVersion` with the question's current `contentVersion`.
- **Why this matters:** the Exam Question selection policy already distinguishes content versions and treats a changed question as new coverage. The obligation logic could therefore disagree with the selection logic: a perfect attempt on old wording could remove an unfinished obligation after the question had been edited.
- **Repair:** the obligation collector now finds the current question record and passes its content version into the success check. A later attempt only resolves the obligation when its recorded version matches the current version, in addition to the existing timestamp, full-marks and confidence requirements. If the question record no longer exists, the previous success behaviour remains.
- **Documentation:** added plain-language pseudocode to `docs/scheduler-algorithm-map.md`.
- **Verification:** source-level change only. The existing browser future-obligation scenario covers Memory requeue/retirement, not this Exam Question version boundary; a dedicated browser scenario remains outstanding.


## Batch BV — onboarding deletion failure: initial race hypothesis rejected (2026-12-20)

- **CI evidence:** the frontend workflow passed browser syntax, zero-dependency model/schema suites, IndexedDB recovery/cross-tab locking, structured mark-scheme browser coverage and account-lifecycle browser coverage. It then failed in `onboarding_sample_workspace.py` before the Scheduler browser suites could run.
- **Initial hypothesis:** the test might have been observing demo import before it completed. The test was changed to wait for the explicit “Demo data imported” toast, but the failure persisted. That means the import-wait change alone did not fix the issue.
- **Further diagnosis:** the demo guard compared imported Cards and Tasks byte-for-byte against the shipped JSON. The current Card writer adds an empty `topicIds` list when older demo records omit it; it also removes deprecated metadata fields. The Task writer refreshes `updatedAt` and adds canonical defaults for importance, essential override and suggestion history. Those are storage normalisations, not learner edits, but the old guard treated them as changes.
- **Repair:** `demoDataGuard.js` now compares Cards after applying those known canonical defaults and compares Tasks while ignoring mutation timestamps and normalising their defaults. Actual changes to card content/links, task content, checklist state, importance or suggestion responses still make the workspace non-pristine. The browser test retains the import-completion wait; temporary diagnostic logging has been removed.
- **Verification:** this repair and the revised guard tests have not yet received an exact-head workflow result. The failed run's later Scheduler browser tests were skipped, so Scheduler browser verification remains outstanding.


## Batch BW — demo deletion guard now compares imported Cards and Tasks after canonical storage defaults (2026-12-20)

- **Root cause confirmed:** the browser test showed the full-delete prompt for an imported demo dataset. The guard compared raw demo JSON with records after the DB normalisers had run. Card writes add an empty `topicIds` array and remove deprecated metadata fields; Task writes refresh `updatedAt` and add default `importance`, `essentialOverride` and `schedulerSuggestionEvents` fields. Those normalisations caused false “user data” classifications.
- **Repair:** Card comparison now treats an omitted Topic list as an empty list and ignores the deprecated metadata fields that the writer removes. Task comparison uses the canonical defaults from `tasksModel.js` and ignores the mutation timestamp. The task collection was removed from the raw exact-record loop and is compared through this semantic projection instead.
- **Safety:** meaningful learner changes remain protected: altered card prompts/answers/links/tags/Topics and altered task title, deadline, completion, checklist, importance, override or suggestion history still make the workspace non-pristine. Added tasks still fail the record-count comparison.
- **Coverage:** added a focused guard regression showing that a demo record remains pristine after the normal storage defaults are applied. Existing tests still verify that actual card/task edits and added records block the demo-only shortcut.
- **Test flow:** the browser test now waits for the import-completion toast before asserting the deletion path, preventing a transient pre-import state from satisfying the check.
- **Verification:** exact-head CI is still outstanding. The previous browser run failed at this assertion before Scheduler browser checks could execute.


## Batch BX — Topic recommendation panel used a different calendar from the Scheduler plan (2026-12-20)

- **Observed behaviour:** the main plan and future-day Topic recommendations already passed their explicit `todayDateKey` in the Scheduler's configured time zone. The separate Topic recommendation panel passed `toDateKey(Date.now())`, which uses the browser computer's local date.
- **Consequence:** with a non-system Scheduler time zone, assessment urgency in the Topic panel could disagree with the same Topic's assessment contribution during plan construction.
- **Repair:** the panel now uses `schedulerLocalDateKeyAt` with the saved Scheduler time zone, falling back to the same default availability zone used elsewhere.
- **Verification:** source-level change; no dedicated UI test yet. The shared date conversion is already covered by availability-policy tests.


## Batch BY — Scheduler date labels and default weekday now follow the selected time zone (2026-12-20)

- Extended the time-zone consistency review beyond the ranking logic. The Topic history list previously grouped revision events and displayed their dates using the browser's local time zone. Saved revision timestamps and retention forecast dates did the same.
- The availability weekday default also used `new Date().getDay()`, which could preselect the wrong weekday when the Scheduler's chosen time zone was on the previous or next calendar day.
- **Repairs:** Topic revision dates and distinct-day counts now use the Scheduler calendar; saved revision timestamps use the revision's time zone (falling back to the current Scheduler zone); retention forecast timestamps use the session's saved planning time zone; the initial weekday selection is derived from today's date in the Scheduler zone.
- This keeps the calendar, assessment urgency, capacity grouping, deadline classification and visible history on one consistent local calendar.
- No new tests added for each display field. Shared local-date conversion is covered by availability-policy tests; visual acceptance remains outstanding.


## Batch BZ — partial Scheduler plan saves are now reported and reloaded (2026-12-20)

- The underlying persistence boundary remains non-atomic: the revision manifest is committed first, then Learning Sessions are saved one at a time.
- Added failure handling around each session write. If one fails, the Scheduler reloads the sessions and revision records that actually committed, refreshes the saved-session display and replan notice, and reports the exact number of saved sessions out of the intended total.
- The error explicitly says the plan is incomplete and should not be started; it tells the learner to refresh and rebuild after checking the saved sessions. The original save error is preserved as the cause.
- This does not pretend to provide atomicity or delete already committed records. The proper all-or-nothing multi-store transaction remains an open storage repair, but a partial plan is no longer silently presented as though nothing was saved.
- No failure-injection test was added yet. The error path needs a deliberate browser/storage failure scenario before it can be called verified.


## Batch CA — future calendar labels could shift a day in UTC+13 and UTC+14 (2026-12-20)

- **Observed behaviour:** the calendar already held a date key resolved in the Scheduler's chosen time zone, but then formatted a noon-UTC timestamp using that same zone. In UTC+13/UTC+14, noon UTC is already the next local date, so the label could display tomorrow for a session stored under today's date key.
- **Repair:** date-only labels are now formatted in UTC from the date key itself. Timestamp-to-clock conversions still use the selected Scheduler time zone.
- **Why this distinction matters:** a date key is already a calendar date, not an instant. Converting it through a time zone a second time can move it to another day.
- **Verification:** source-level correction; no dedicated UI test yet. DST/time-zone conversion coverage exists in the availability policy suite.


## Batch CB — no obvious dead Scheduler functions to remove (2026-12-20)

- A static in-file reference scan of `schedulerTool.js` found 68 function declarations. Every nested function had at least one in-file reference; the only single-reference result was the exported `initSchedulerTool` entry point, which is called by the application from another module.
- This is not a proof that every branch is useful, but it provides no evidence for deleting whole functions merely to reduce the controller's size.
- Removed the now-unused `toDateKey` import after the Topic panel was moved to the Scheduler's explicit time zone. The import scan found no other unused named imports.
- The next meaningful simplification must come from clarifying stage ownership, removing duplicated decisions, or correcting a mismatch between the documented algorithm and implementation—not pruning functions by line count.


## Batch CC — name the Topic revision allocation stage inside Scheduler orchestration (2026-12-20)

- Extracted the Topic recommendation and residual-budget calculation from the main `buildPlan` body into a named nested function, `buildTopicRevisionStage`.
- The helper has explicit inputs: selected subject/activity mode, Topic records and revision history, practice/Assessment evidence, today's date, available minutes, the primary Memory/Exam workload already allocated, reserved item IDs and session target.
- It returns three explicit outputs: Topic recommendations, the remaining Topic budget and the resulting Topic sessions. The caller then adds those sessions to the main plan and updates the plan summary.
- The helper also treats a genuine zero workload target as zero rather than accidentally falling back through JavaScript's truthy `||` chain. Missing/invalid targets use the documented fallback.
- This is a meaningful internal boundary: Topic revision is a separate second-stage allocation, not part of the Memory/Exam candidate ranking. Naming the stage makes that product decision visible rather than disguising it as one unified optimiser.
- No separate module or extra test suite was introduced. Existing Topic recommendation and Topic session policy tests remain the policy-level coverage; exact-head CI is still pending.


## Batch CD — remove misleading Timer “capacity signal” label (2026-12-20)

- The Timer source adapter labelled its daily aggregate `secondaryCapacitySignalOnly: true`, while the same record stated `affectsScheduling: false` and the Scheduler did not use Timer history in its capacity calculation.
- That label implied a future or indirect capacity role that the implementation did not have.
- Replaced it with the plain `role: "context-only"` in the daily aggregate and revision summary. Updated the source-adapter assertion to check the actual role.
- This does not change scheduling behaviour or remove Timer history from informational summaries; it makes the recorded meaning faithful to the current implementation.


## Batch CE — today and future dates now share the same Topic allocation logic (2026-12-20)

- The first internal extraction left a second copy of the Topic recommendation and residual-budget calculation inside `buildFutureDayPlan`. That meant today's and future-day Topic planning could drift apart again.
- Reused `buildTopicRevisionStage` for both paths. The caller supplies the date, available minutes, workload target, already allocated primary work, reserved item IDs and session target for that specific day.
- The shared function now owns recommendation generation, residual-budget calculation and Topic-session creation for every day. The day-specific caller only adds the returned sessions and updates that day's summary.
- This is not a line-count exercise: it removes two implementations of the same decision and guarantees that future-day Topic allocation uses the same rules as today's, with different inputs.
- No new module or separate test suite was added. Existing Topic recommendation/session policy tests remain the underlying policy coverage; exact-head CI is still outstanding.


### Batch CB follow-up — after the named planning stages

- Repeated the in-file reference scan after adding `buildTopicRevisionStage` and `buildFutureDayPlan`: 69 function declarations, with no unreferenced nested function. The only one-occurrence declaration is the exported `initSchedulerTool` entry point.
- A simple declaration/reference scan also found no plausible unused local constants; its only apparent result was the `$` DOM lookup helper, which the scanner's word-boundary expression does not recognise.
- This reinforces the earlier conclusion: the Scheduler's maintainability problem is concentration of responsibilities and a long orchestration path, not a collection of obviously dead functions.


## Batch CF — Topic-only plans started their first session at index 1 (2026-12-20)

- **Observed behaviour:** the shared Topic allocation stage chose the next session index with `Math.max(0, ...existingIndexes) + 1`. When the main Memory/Exam plan contained no sessions, the maximum was still forced to zero, so the first Topic session was assigned index 1 rather than 0.
- **Consequence:** a plan containing only Topic revision could show a gap in its session numbering.
- **Repair:** the baseline is now `-1`, so an empty session list produces index 0, while an existing list still produces the next index after its highest session.
- The Topic session policy already accepts an explicit start index; no new module or broad test suite was needed. The caller boundary still needs exact-head browser verification.


### Batch BZ follow-up — catch session-construction failures as well as write failures

- The first recovery wrapper covered `saveLearningSession`, but the large `createLearningSession` provenance object was still constructed before entering the `try` block. A malformed save entry could therefore fail after earlier sessions had committed without reaching the partial-save warning.
- Moved the whole per-session operation—save-entry unpacking, session construction and database write—inside the same failure boundary.
- The warning now identifies a session construction/save error and still reloads actual persisted state, clears unfulfilled expected-save IDs and reports the exact saved count.


## Batch BS — retracted initial finding: Topic exclusion is intentional (2026-12-20)

- **Initial interpretation:** a source-only review treated the unknown-availability filter in `schedulerTool.js` as an accidental omission and changed it in commit `833c0b20fe86501909190d257fd218c9a4ee29d0` to save Topic sessions without clock slots.
- **Contradictory author-intent evidence found:** the existing `tests/browser/topic_revision.py` explicitly states that Topic sessions must not be saved when weekly availability is undeclared because they would become stranded ready reservations. It asserts the Topic remains in `#schedulerUnscheduledTopics` and that no Topic Learning Session exists. After the learner declares weekly availability, the same Topic must become a placed, persisted session.
- **Conclusion:** the initial fix was wrong. It inferred that all activity types should share Memory/Exam's unslotted rule, but the Topic workflow deliberately requires a real clock slot before creating a Learning Session. The existing acceptance test is stronger evidence of author intent than the source-only assumption.
- **Correction:** commit `a25e4cddc13b0c48aa3513ea12948536b1357a5b` restored the Topic exclusion. The code comment now explains that Memory/Exam can remain usable as unslotted work, while Topic revisions remain in the unscheduled list until a real permitted slot exists.
- **Retained improvements:** `todayAssignedItemIds` is derived from sessions actually saved, and `allSavedSessions` replaces the misleading `allPlacedSessions` name because Memory/Exam sessions can be saved without clock placements.
- **Verification:** the existing `topic_revision.py` test already covers the intended unknown-availability and declared-availability paths. It must pass on the exact current PR head; it was not reached in the earlier frontend runs because account-lifecycle failed first.
- **Audit lesson:** a plausible symmetry argument is not proof of intended behaviour. Existing acceptance tests and user-facing rationale must be checked before changing an exception that looks inconsistent.


## Scheduler documentation audit — live orchestration trace (2026-12-20)

**Work completed**

- Re-read the existing Scheduler algorithm map and checked its main claims against the live `buildPlan` controller at the audit head.
- Inventoried the Scheduler's policy/supporting modules by exported API and dependencies.
- Added a module responsibility map and explicit audit coverage checklist to `docs/scheduler-algorithm-map.md`.
- Added a detailed pseudocode translation of the live controller: control validation, source loading, time-zone capacity, reservations, source projections, mixed Memory/Exam planning, residual Topic allocation, today's placement, future-day planning, reconciliation, revision/session persistence and refresh.
- Recorded boundaries that could otherwise be misrepresented: Topic is not part of the common Memory/Exam ranking; future dates require declared availability and real slots; today's unknown-availability Memory/Exam sessions can be unslotted while Topic revisions remain unscheduled until a real slot exists; optional stretch is disabled for future days.
- Recorded the distinction between Learning Session repair-result recording and the separate repair-sweep selection policy, which is not yet wired into the live Memory queue.
- Recorded that the retention adapter is experimental and does not itself alter live SRS, and that the decision-explanation module normalises factors rather than making ranking decisions.

**New product/design questions**

1. Should future dates with unknown availability support unslotted work, or should future planning remain clock-window-dependent? Current code chooses the latter. This is a product rule to decide, not an automatic refactor.
2. Should Topic revision compete in one common ranking with Memory and Exam Questions, or is residual-budget allocation intentional? Current code chooses residual allocation.
3. Should future-day optional stretch remain disabled, or should the learner's stretch choice apply across the whole horizon? Current code disables it on future dates.

**Status update:** this was accurate when the initial orchestration trace was written. Subsequent audit batches now cover candidate ranking and workload policies, availability/time-zone placement, source adapters and replan triggers, Topic allocation, Learning Session lifecycle, revision comparison/reservations and database persistence. The first-party caller audit is now complete. The obsolete across-horizon placement export and its tests were removed after a repository-wide search; the evidence is recorded below. The Scheduler algorithm map now traces the live planning path and distinguishes implemented behaviour from product gaps.

**Remaining work:** obtain current-head browser acceptance results, reconcile any failures, and finish any remaining documentation mismatches. The unresolved product questions and multi-record atomicity limits remain explicitly documented.

## Scheduler policy audit — ranking and workload calculations (2026-12-20)

**Source reviewed:** `mixedLearningSessionPolicy.js`, `dailyWorkloadEnvelopePolicy.js`, `microSessionPolicy.js`, `learningCoverageBreadthPolicy.js`, `essentialWorkPolicy.js`, and the candidate-policy interfaces they consume.

**Documentation added:** `docs/scheduler-algorithm-map.md` now explains the actual percentile conversion, fixed cross-activity bonuses, Topic-coverage diminishing factor, essential classification rules, two-stage capacity uplift, optional stretch gates, finite session packing and deferral semantics.

**Notable source-trace findings**

- The shared ranking is a sequence of policies, not a single optimiser: within-activity percentiles → fixed Exam/future-obligation bonuses → Topic coverage balancing → essential-first session packing.
- Topic coverage only acts on explicit Topic links and does not measure mastery.
- Essential classification is conservative; due status alone is insufficient, and carried-forward obligations cannot be erased by a discretionary override.
- Capacity has two distinct uplift mechanisms: a provisional historical-to-reported capacity adjustment and a separately selected optional stretch band. Their combined effect needs evaluation and clear user-facing wording.
- The Scheduler calculates experimental Memory retention forecasts when Memory is enabled even though the retention-risk weight is zero. The forecast does not affect live candidate priority or SRS, but it is saved as the prediction anchor consumed by later first-pass evaluation and calibration replay. Its predictive quality remains experimental; do not remove the event path as dead computation or promote it into live SRS without new evidence.
- The final micro-session allocator silently drops duplicate IDs after the first occurrence, while upstream policies generally reject duplicates. Need trace all callers before deciding whether to make this boundary fail loudly.

**No production code changed in this batch.** The purpose was to establish faithful pseudocode and identify design decisions before editing implementation.

**Next:** trace the Memory and Exam candidate scoring inputs and explainers; inspect availability/placement invariants; then source watermarks/replan triggers, persistence, and full Learning Session transitions. Do not mark a policy complete merely because its top-level formula has been documented.


## Scheduler audit continuation — candidate policy source trace (20 December 2026)

**Reviewed on audit branch head before this documentation commit:** `c05bc9d8a5f9a673a190ce53056e2f37c720916c`.

**Files source-traced:** `memoryCandidatePolicy.js`, `memoryPolicy.js`, `memoryState.js`, `examQuestionSelectionPolicy.js`, `mixedLearningSessionPolicy.js`, `learningSessionLifecycle.js`, and the Scheduler's `buildMixedLearningSessionPlan` call sites for today and future dates.

**Documentation added:** `docs/scheduler-algorithm-map.md` now records Memory eligibility, phase and priority formula, duration-estimate behaviour, Exam finite-scope matching, content-version handling, recent mark/confidence/skill signals, default weights and mode eligibility, cross-activity percentile conversion, fixed bonuses, and the current UI scope actually supplied.

### Findings

1. **Memory priority is reused, not replaced.** The candidate bridge reads current metadata state, excludes future-due items, applies the existing phase-aware priority formula and leaves the stored S/D/U state unchanged. Cards can use observed pace or the existing cold-start prior; Analyses without explicit duration estimates remain unestimated.
2. **Retention forecast work is not unused.** The Scheduler calculates forecasts with zero ranking weight. Tracing the downstream first-pass path shows that saved predictions are later evaluated against subsequent retrieval evidence and used to rebuild calibration state. Forecast-derived ranking remains disabled, but the prediction itself is a calibration anchor. Do not remove it as “dead computation” without redesigning that evaluation path.
3. **Exam score and eligibility are distinct.** A question can have a score but still be excluded by the chosen practice mode. Carried-forward obligations are the explicit exception. The policy's supported qualification/exam-board scope dimensions are not populated by the current Scheduler call; current UI scope is subject + Topic + specification + paper.
4. **Mark and skill aggregation differ.** Recent overall mark ratio is weighted by available marks. Skill gaps are averaged per linked-part observation, then averaged across skills; this is not mark-weighted. Record this as a deliberate policy question for evidence-based calibration rather than changing it speculatively.
5. **Cross-activity scores are relative to the current candidate set.** Percentile ranking preserves each activity's internal order but does not give absolute urgency across different planning runs. Exam +0.08 and future-obligation +0.18 are fixed strategic bonuses, not learned parameters.

### Exact-head workflow result

At audit head `c05bc9d8a5f9a673a190ce53056e2f37c720916c` (20 December 2026):
- Qt desktop build: **PASS**.
- Qt Linux desktop package: **PASS**.
- Frontend sync syntax/model/schema/IndexedDB/mark-scheme stages: **PASS**.
- Frontend workflow then **FAILED** in `tests/browser/account_lifecycle.py`, during the Exam Question attempt-history journey. The preview reported both expected Memory and Exam activities and the test confirmed both were saved in ready sessions, but the runner's `[data-action="open-activity"]` control did not appear before the 30-second timeout. The remaining browser suites, including Scheduler acceptance, were skipped.
- This is a distinct current blocker from the earlier onboarding/sample-workspace failure recorded in the PR body. Do not describe the current frontend workflow as green. The next step is to inspect the runner resume/render transition and test wait condition, then rerun the exact head.

**Verification boundary:** policy source tracing and documentation are complete for this slice; the broader Scheduler audit is not complete. No production code was changed in this slice.


## Scheduler audit continuation — availability and runner verification (20 December 2026)

**Source review:** `schedulerAvailabilityPolicy.js`, `schedulerSessionPlacementPolicy.js`, `schedulerHorizonPlanningPolicy.js`, their focused test files, and the live imports/call sites in `schedulerTool.js`.

### Confirmed behaviour documented

- Weekly availability is a permitted-time declaration; only learner-entered, confirmed fixed events are hard blocks.
- Wall-clock resolution uses the configured IANA zone. DST gaps are excluded; repeated times require explicit earlier/later selection.
- Overlapping windows and blocks are unioned before subtraction. Unresolved confirmed fixed events fail closed for the date.
- Placement schedules whole sessions only, never splits them, clips elapsed time for today's plan and preserves deferrals with reasons.
- Future dates are independently replanned with their own workload/capacity, and successfully placed item IDs are reserved across the horizon. Unplaceable items remain eligible later.
- The live Scheduler uses the single-day placement function plus `buildSchedulerHorizonDayPlans`; it does not use the older `placeSchedulerSessionsAcrossHorizon` export. The latter is currently absent from `schedulerTool.js` imports/calls and appears to be a superseded parallel path. A repository-wide caller audit is still required before removing it and its tests.

### Current frontend failure: root cause and repair

The exact-head account-lifecycle failure was not evidence that the mixed planner failed to save candidates. The browser log showed the mixed preview contained the expected Memory Card and Exam Question, and the test confirmed both activity kinds were saved in ready Learning Sessions.

The first repair added a stable `data-session-id` marker to the runner header and made the test wait for the exact selected session. On the next exact-head run, that identity wait succeeded, but the following `open-activity` wait still failed. Tracing the test query exposed the actual fixture error: it selected **every ready Learning Session in the workspace**, including sessions left by earlier account-lifecycle scenarios. Topic sessions intentionally have no `open-activity` button, so the test could select an unrelated ready Topic session and wait for a control that should not exist.

**Repair committed:**
- `schedulerTool.js` exposes the displayed session ID on the runner header. This gives the UI/test a reliable identity marker.
- `tests/browser/account_lifecycle.py` now filters ready sessions to the exact Memory Card and Exam Question IDs created by the mixed-plan fixture, then waits for the matching session header and its activity control.

The confirmed defect was test-fixture isolation, not mixed planning or the Topic runner. The header identity marker remains a useful synchronisation guarantee.

### Exact-head verification status

- The correction is committed on PR #87; latest known head at this note: `309939afcfb0c8e85796d100d6b325e86f9749d1`.
- A workflow lookup for that exact commit returned no runs. The current-head frontend workflow is therefore **not verified**; do not infer success from the previous commit or from the focused test source.
- The earlier exact-head run had Qt desktop build and Qt Linux package PASS, but frontend FAIL; those successful package results belong to the earlier head only.
- The Scheduler-focused browser suites were skipped after the account-lifecycle failure. The focused pure-policy tests were inspected but not executed in this environment.

**Historical next step, now completed:** source-watermark/replan-trigger and session lifecycle/persistence audits were carried out in the subsequent sections. The across-horizon caller search is also complete and the obsolete export has been removed. The remaining validation task is a current-head browser workflow.


## Scheduler audit continuation — watermark omissions and replan integrity (20 December 2026)

**Reviewed:** `schedulerSourceWatermarkPolicy.js`, `schedulerReplanTriggerPolicy.js`, `schedulerSourceAdapter.js`, `schedulerTool.js`, `memoryCandidatePolicy.js`, `memoryPolicy.js`, `sessionEta.js`, `attemptTimingPolicy.js`, `memoryTool.js`, and the `main.js` dependency wiring.

### Confirmed omission 1 — Memory phase settings were absent from the learner-profile watermark

The Memory candidate path reads `profile.phaseThresholds` and `profile.expectedTrialsToMastery` through `getUserLearningPhase`. These settings change the phase label and therefore the existing Memory priority score. The learner-profile watermark previously contained Scheduler availability only, so a learner could change those Memory settings without making an existing Scheduler plan stale.

**Repair:** the profile watermark now records the effective phase thresholds and expected-trials value, using the same defaults as Memory when the profile has not yet been created. Unrelated profile preferences and timestamps remain excluded. Added pure-policy tests for changes to both decision inputs and for ignoring unrelated learning-speed settings.

### Confirmed omission 2 — local Card pace history was an untracked planning input

Memory stores up to 12 ETA session records in localStorage under `neuronet:memoryEtaSessions`. The Scheduler reads them through `getMemoryEtaHistory`. When a Card has no explicit duration estimate, `memoryCandidatePolicy.js` uses `estimateCardsMs` to derive a per-card duration from this history (or the cold-start prior). That estimate changes session packing and time-slot placement.

The saved revision watermark did not include this localStorage input, and no IndexedDB `db-change` event is emitted when Memory writes it. Therefore the saved plan could remain labelled current after its fallback Card-duration estimate had changed.

**Repair:**
- Added a redacted `memoryEtaHistory` watermark category containing only the effective per-card pace values and the observed-pace flag; it does not persist the raw ETA records.
- Added a readable replan reason for changed pace history.
- The plan's watermark uses the same ETA-history snapshot that was supplied to the candidate builder, avoiding a mismatch if history changes during plan construction.
- Added a browser `storage` listener for changes to this localStorage key in another tab, with cleanup on Scheduler teardown. Same-tab Memory-to-Scheduler navigation reads the current history during Scheduler load.
- Added source-watermark and replan-trigger tests.

### Replan-system design observations

- Canonical watermark comparison, rather than raw event notifications, is the correct materiality gate. Cosmetic changes are discarded; remote sync aggregates trigger a reload but are not treated as proof of a scheduling change.
- First inserts of newly planned Learning Sessions are suppressed exactly once. Later lifecycle updates remain actionable.
- Timer history is explicitly context-only and is refreshed without invalidating the plan.
- Mindmap manual associations are also marked `affectsScheduling: false`, but their source records are fingerprinted and can currently make the plan stale. This appears to refresh the saved source summary rather than alter selection or placement. It is documented as a simplification question; no speculative change was made.
- Historical note, superseded by the completed caller audit below: `placeSchedulerSessionsAcrossHorizon` was a legacy export with no production caller. It has since been removed together with its obsolete tests.

### Verification boundary

The pure-policy tests were committed but had not yet been executed at the time of this historical note. The initial hypothesis that the runner failure was caused by a stale-visible panel was incomplete: the session-ID marker is useful, but the confirmed test defect was selecting every ready session in the workspace, including unrelated sessions. The fixture now filters by its own Memory/Exam target IDs. Later, the account-lifecycle browser test passed on head `d811b18`; the workflow then failed in the unrelated onboarding delete-all test before later Scheduler browser suites ran. The delete-all test's wait was corrected, but no new workflow has executed that correction or the current code cut.


### Follow-up corrections within the watermark/lifecycle slice

- The first profile-watermark repair captured the relevant fields but still passed the raw stored profile to the Scheduler candidate builder. Memory itself calls `normalizeUserLearningProfile`, which merges partial phase-threshold objects with defaults and clamps the profile values. The Scheduler now calls that same normaliser before candidate scoring and when creating its fingerprint. This removes a real possibility that Memory and Scheduler classify the same item into different learning phases when stored profile data is partial or legacy-shaped.
- The local Card-pace fingerprint is captured from the exact `etaHistory` array used for that plan's candidate estimates, rather than rereading localStorage at the end of planning. This avoids saving a fingerprint for pace data that the plan did not actually use if another tab updates history during a build.
- First-pass and repair outcome buttons now have in-flight guards and are disabled while their save path runs. This prevents rapid repeated clicks from launching concurrent read/modify/write operations against the same Learning Session. The original control is re-enabled if the operation fails before the runner re-renders; a newly rendered control is unaffected.


## Scheduler audit continuation — Learning Session lifecycle and storage integrity (20 December 2026)

**Reviewed:** `learningSessionLifecycle.js`, `sessionRepairPolicy.js`, `sessionProgressPolicy.js`, `schedulerRevisionReservationPolicy.js`, the runner/controller paths in `schedulerTool.js`, and the Learning Session / Scheduler revision storage functions and append-only assertions in `db.js`.

### Documented end-to-end lifecycle

The algorithm map now describes:
- immutable activity manifest and decision snapshot versus mutable progress;
- ready/active/paused/completed/stopped states and first-pass/repair phases;
- evidence-gated first-pass recording and the activity-specific outcome mapping;
- the exact repair-sweep selection rules, uncertainty thresholds, shuffled order and finite retry limit;
- Topic activity as unknown/non-mastery evidence;
- early-stop obligations and later evidence required to retire them;
- revision-number allocation, append-only session storage and partial multi-record save behaviour.

### Confirmed persistence guarantees

- Revision numbers are allocated atomically per series in a single IndexedDB transaction. The unique series/revision index prevents local duplicate allocation. Separate devices can still produce the same number; the app keeps both immutable IDs and reports a conflict.
- Each session save is one transaction. The database prevents edits to its original plan/decision manifest, rewrites to recorded first-pass outcomes, truncation/reordering of repair queues and obligations, mutation of final repair dispositions, or edits to prior event-history entries. Every state change must append an event. Terminal sessions are immutable.
- Reservations are derived from actual saved sessions, not just the revision manifest. Ready, active and paused sessions reserve their items; completed sessions reserve only while their planned date remains in the current horizon; stopped sessions release reservations because obligations are re-queued separately.

### Confirmed limitation: multi-record atomicity

The revision manifest is saved before its Learning Sessions, and each session is saved in a separate transaction. A mid-loop failure can therefore leave an immutable manifest with only some referenced sessions persisted. The UI correctly reports the partial count and warns not to start the incomplete plan; the missing sessions are not reserved because reservation policy reads actual session records. A later rebuild can reselect the unpersisted items.

Topic revision completion has another two-write boundary: the Topic revision event is persisted before the Learning Session outcome. A failure between writes can leave the Topic marked revised while the session remains unfinished. These are genuine atomicity gaps; do not claim transaction-level all-or-nothing behaviour. A future repair must coordinate the stores or implement explicit retry/compensation semantics rather than merely reorder writes.

### Additional lifecycle safeguard

The first-pass and repair controls previously had no in-flight guard. A rapid double-click could start concurrent refresh/read/modify/write paths for the same session. The controller now disables each outcome button and ignores repeated clicks until its save path finishes; the control is restored if an error occurs before a rerender. This is a defensive UI safeguard; it has not yet received an exact-head browser run.

### Behavioural boundaries worth preserving

- The pure lifecycle exposes the next first-pass item, but does not itself reject an out-of-order first-pass item ID; the browser controller always obtains the next item from the lifecycle before recording. Repair order is enforced inside the pure lifecycle.
- Exam partial marks alone do not automatically trigger a full-question repair; the learner must explicitly flag follow-up, while confidence/uncertainty can independently select it.
- Memory obligations are retired by later `easy` evidence. Exam obligations require a perfect current-version attempt and confidence ≥0.7. Neither is a long-term mastery certificate.
- The repair policy is used by Learning Sessions. It does not replace or directly mutate the live Memory SRS queue.


### Source-fingerprint version compatibility

The watermark contract changed when Memory profile inputs and local Card-pace history were added. The source policy is now version 6. Older saved revisions previously caused `compareSchedulerSourceWatermarks` to throw on a version mismatch, which would leave them uncheckable. Comparison now returns one explicit `schedulerPolicy` change so an older plan can be rebuilt once; a revision from a newer app version fails closed to prevent silent downgrade. The new revision then carries the current contract. A focused migration test and replan-reason test were added.


## Scheduler audit continuation — source adapters and Todo finish lane (20 December 2026)

**Reviewed:** `schedulerSourceAdapter.js`, `schedulerTodoFinishPolicy.js`, `taskEffortPolicy.js` call boundary, and the Scheduler's source-summary/selection call sites.

The algorithm map now records the precise boundaries:
- Todo tasks are date-only urgency/workload signals. They have no invented duration or clock interval and never create a hard block.
- Recurring Commitments are expanded over the explicit horizon. Past uncompleted dates are not backfilled; occurrences have no time-of-day or duration and cannot block a slot.
- Timer data is device-local daily aggregate context with no task/activity attribution, so it does not change scheduling.
- Mindmap links are undirected and untyped; missing targets remain visible as unresolved associations, but no association is a prerequisite or scheduling gate.
- The optional Todo finish lane is separate from learning sessions, consumes only residual workload, is capped at two suggestions, and is withheld while essential Todo/Commitment work is unestimated. Suggestions require reliable checklist estimates and never complete a task automatically.

No production change was made in this slice. The source adapter boundaries are consistent with the current code; the open question remains whether context-only Mindmap association changes should invalidate a plan or only refresh its provenance summary.


## Scheduler audit continuation — Topic revision stage (20 December 2026)

**Reviewed:** `topicRevisionPolicy.js`, `topicSessionPlanningPolicy.js`, `topicEvidencePolicy.js`, and the live residual-budget call path.

The algorithm map now documents the exact Topic score (recency 0–30 or 4 if never revised; priority adjustment ±3; weakness +4; assessment contribution), the iterative −2 same-subject diversity adjustment, default five-topic recommendation cap, and the separate 15-minute-per-topic allocator with a 5-minute minimum residual threshold.

**Confirmed boundaries:** Topic revision is appended after Memory/Exam work and uses only residual daily workload. It does not compete in the shared percentile ranking, update Memory S/D/U, or claim mastery from activity evidence. The allocator excludes already assigned Topic IDs, never splits a Topic session, and reports unscheduled IDs.

**Design questions recorded, not changed:** there is no same-day cooldown if weakness/priority/assessment still makes a just-revised Topic competitive; and Topic remains a residual-budget lane rather than a peer in the shared Memory/Exam selection. Both are product decisions, not obvious implementation defects.


## Scheduler audit continuation — revision comparison and reservation semantics (20 December 2026)

**Reviewed:** `schedulerRevisionDiffPolicy.js`, `schedulerRevisionReservationPolicy.js`, and their use in the saved-plan UI.

The algorithm map now distinguishes the two policies:
- Revision diff reports item membership and placement changes only. It does not compare score/factor/duration/decision-input deltas. “Retained” therefore means retained placement under that limited definition, not identical underlying decision evidence.
- The scope summary currently names revision series, activity mode, Exam mode and horizon. Fine-grained Exam filters, readiness, capacity, availability and time-zone changes are not individually surfaced as scope flags.
- Reservation is based on actual saved Learning Sessions: ready/active/paused reserve items; completed sessions reserve only inside the current horizon; stopped sessions release items because their unresolved Memory/Exam work is carried as obligations.
- Reservation series are scoped by subject + activity mode + Exam mode. Cross-device revision-number collisions are surfaced as conflicts rather than resolved by overwriting immutable revisions.

**Design question:** whether the revision diff should expose decision-input/score/duration changes and more granular scope changes. The current implementation's limited purpose is clear in its module contract; do not expand it into a full decision diff without defining the user-facing comparison contract first.


**Call-site cross-check:** the first normalisation edit covered today's candidate build but left the future-day build passing the raw profile. A second source trace found and corrected that asymmetry. Both today's and each future day's `buildMixedLearningSessionPlan` call now receive `normalizeUserLearningProfile(profile?.profile || {})`; the saved watermark uses the same normalised values.


## CI follow-up — exact-head results and corrected account-lifecycle fixture (20 December 2026)

- At head `8af457633560b1bf678eb3fe475d69153b9be23b`, Qt desktop build passed, but the frontend zero-dependency suite reported one failure: an old assertion still expected source-watermark version mismatch to throw. The other 1,333 assertions passed. The assertion was updated to match the new migration contract and to verify that an unsupported *current* version still fails closed.
- At head `ee15f67bfc4bb07e20cf977b2fbb5eff45cfc0f7`, the frontend zero-dependency suite passed, IndexedDB recovery/cross-tab locking passed, and structured mark-scheme browser tests passed. The account-lifecycle browser test then failed. Qt desktop build and Linux package both passed.
- The account-lifecycle failure was traced to the test selecting all ready sessions in the workspace rather than the sessions created by its mixed-plan fixture. It could therefore select an older Topic session, which correctly has no `open-activity` control. The test now filters ready sessions by the exact fixture Card and Exam Question IDs and asserts that the selected activity set is exactly Memory + Exam. It deliberately does not assume a fixed session count: the planner may pack both items into one session or separate sessions depending on their estimated durations. The runner header's `data-session-id` marker verifies the exact selected session before interaction.
- Latest test-fixture correction head: `de86a7bbc2c04572ad12d02b707dc2336d68e6b9`. Workflow lookup at the time of this note returned no run yet. All Scheduler browser acceptance suites remain unverified until the account-lifecycle test passes and the workflow proceeds through the later steps.

The source-watermark policy migration tests and new profile/ETA watermark tests passed in the zero-dependency suite at `ee15f67`; the browser tests for durable watermarks and evidence-triggered replanning were skipped because the account-lifecycle step failed first.


### Account-lifecycle follow-up after fixture isolation

At head `de86a7bbc2c04572ad12d02b707dc2336d68e6b9`, the mixed-session fixture filter worked: the test reached its new assertions and the runner's exact-session and `open-activity` waits no longer timed out. The remaining failure was an assertion I added that incorrectly required exactly two saved sessions. The actual saved plan validly packed the Memory Card and Exam Question into one session because their current estimated durations fit together. The fixed count was an invalid test assumption, not a Scheduler defect.

That count assertion has been removed. The test still requires the fixture to contain exactly the expected activity set (Memory + Exam Question) and filters out unrelated ready sessions. New test head: `87b65bc2f8894a31c29e95187ec59358ee04bbb1`; CI is pending.


### Unrelated CI blocker — delete-all test wait was too early

The onboarding browser test checked that Exam Question IndexedDB stores were empty, then immediately read device-local Timer history. The real `wipeDatabase` sequence clears IndexedDB stores first and calls `timerStore.clearData()` afterwards. The database predicate could therefore pass before the Timer clear had run. The failure was a test synchronisation race, not evidence that Timer data survived deletion.

The test now waits for both the Exam Question stores and the Timer history to be empty before asserting full deletion. This is test-only and does not change Scheduler or deletion behaviour. The Scheduler acceptance tests remain pending until the workflow reaches them.


## Current Scheduler audit checkpoint (20 December 2026)

- Latest code/test head assessed in this checkpoint: `89e249e3ce5a5784b34408fee70fb0c152b2e949`; base: `66ab002518c860030c2d9e9a24af410cf19374e6`. The later commits in this checkpoint update audit documentation only.
- The mistaken unslotted Topic persistence change was reverted in `a25e4cddc13b0c48aa3513ea12948536b1357a5b`. Current code preserves the existing acceptance contract: Memory/Exam may be unslotted; Topic sessions require a real permitted placement. The proven-dead across-horizon placement export and its obsolete tests were removed in `995975b79e2acae9572d009bd8510a8fc32d773a` and `ab0e88eaf9ec351206584e9e5b72c280a99a1508`.
- The mixed-plan account-lifecycle fixture now selects only its own Memory/Exam items and no longer assumes a fixed session count. The latest observed frontend run at `d811b18` passed that browser test.
- The onboarding delete-all test now waits for both IndexedDB and Timer history to clear. This correction is not yet executed in a new workflow.
- On `d811b18`, Qt desktop build and Qt Linux package passed. Frontend failed at the onboarding Timer-clear wait; Scheduler browser suites later in the workflow were skipped.
- GitHub Actions has no run for code/test head `ab0de660`; the later audit-log commit is documentation-only and also has no run. The latest commits were made through the connected GitHub integration and did not trigger a new run. Do not claim current-head CI success.
- **Remaining to finish Scheduler audit:** obtain exact-head browser results for `topic_revision.py`, `scheduler_replanning.py`, `scheduler_source_watermark.py` and the remaining Scheduler browser scenarios; then reconcile any failures. Verified: JSON backup includes full Learning Session records, preserving `decisionInputs`; the in-app UI remains factor-level. Product questions and multi-record atomicity gaps remain documented rather than silently changed.


## Explainability audit — stored provenance versus visible explanation (20 December 2026)

**Reviewed:** `schedulerDecisionExplanation.js` and `renderDecisionTrace` in `schedulerTool.js`.

The UI displays human-readable factor labels, effects/contributions and the selection/defer reason. The explanation helper translates those factors; it does not calculate or change ranking. Full `decisionInputs` snapshots are stored on saved session items, but this renderer does not expose those raw input values or intermediate calculations. The JSON backup does preserve them: `exportDatabaseJson()` includes the full `getAllLearningSessions()` records without a projection that drops `decisionInputs`.

This is a confirmed product/documentation boundary: current explainability is factor-level, not a complete input-by-input explanation. The algorithm map now says so explicitly. A learner-facing provenance inspector would be a separate requirement; do not claim that storing the snapshot already makes it inspectable.


### Availability/DST semantics clarified

The availability explanation now distinguishes weekly windows from confirmed fixed events. A nonexistent or unresolved ambiguous weekly window is excluded while other valid windows may still be used. A repeated local time requires explicit `earlier`/`later` disambiguation. A confirmed fixed event whose local time cannot be resolved blocks all free intervals for that day, because it could overlap any permitted window. This is more precise than the earlier shorthand that any ambiguous/nonexistent constraint stops planning.


## Caller audit — legacy across-horizon placement algorithm removed (20 December 2026)

The caller search is now complete across first-party source and tests:
- all 85 `src/tools/**/*.js` / `.mjs` modules were searched;
- all 18 first-party root `src/**/*.js` modules were searched;
- all eight JavaScript/Python code files outside `src/` and `tests/` were searched;
- the ten remaining `src` files are vendored third-party libraries and were excluded;
- all 112 JavaScript/ES-module/Python test files were searched.

The only references to `placeSchedulerSessionsAcrossHorizon` were its own definition and its dedicated tests in `tests/schedulerSessionPlacementPolicy.mjs`. The live `schedulerTool.js` calls only `placeSchedulerSessionsInAvailability`; the horizon planner rebuilds each future date independently from its own availability, workload and eligible candidates. The old export represented a superseded model that placed today's sessions across later dates using today's capacity as a provisional future-day ceiling.

**Removed:** the 8,230-character production function plus its stale JSDoc comment, and 8,303 characters of tests for that obsolete model. The eight tests for live single-day placement remain. Future-day planning continues to be tested by `schedulerHorizonPlanningPolicy` and `schedulerHorizonScenarioMatrix`. This cut is supported by a complete first-party caller search, not an assumption based on the function's name.


## Card pace provenance mismatch corrected (20 December 2026)

`estimateCardsMs` already treated a history row as valid when `actualMs > 0` and the count was positive, using `graded` when positive and otherwise falling back to `cards`. The Scheduler's separate `durationSource` label used nullish coalescing, so a legacy row with `graded: 0` and `cards: 6` affected the actual estimate but was labelled `default-card-prior`.

The logic now shares `hasObservedCardPace` from `sessionEta.js`, so the provenance label uses the exact same sample-validity rule as the estimator. Added both helper-level and Memory-candidate regression tests. No priority, duration formula or SRS behaviour changed; this corrects the explanation of which duration source was used.


The same mismatch existed in `projectMemoryEtaRecord`: its effective per-card duration used the graded-to-card fallback, but its `hasObservedPace` flag used nullish coalescing. That flag now derives from the same finite positive per-card sample used for the projected duration. A watermark regression test proves that `graded: 0, cards: 6` and `graded: 6, cards: 6` produce the same effective pace fingerprint.

The carried-forward Memory-obligation path in `schedulerTool.js` had a third copy of the old nullish-coalescing check. It now uses `hasObservedCardPace` too, so ordinary candidates, requeued obligations and the source watermark agree on the same valid pace samples.


## Full-delete Timer persistence hardening (20 December 2026)

The frontend browser workflow passed account lifecycle but failed the onboarding full-delete scenario: after the UI reported completion and the test observed the Timer history empty in memory, a subsequent read returned the original persisted history (`2 sessions / 600,000 ms`). This proves the existing wait did not establish durable deletion; the exact underlying browser-storage failure mode is not yet proven.

The old `timerStore.clearData()` reset in-memory history and used the general best-effort `writeJSON` helper to write an empty object. That helper intentionally swallows storage exceptions so ordinary Timer operation is not interrupted. For a destructive delete, silently swallowing a persistence failure is the wrong contract.

**Repair:** `clearData()` now removes the persisted Timer history and state keys directly when the storage adapter supports `removeItem`. A removal error is surfaced to the existing delete-all error handler instead of reporting successful deletion. In-memory Timer state is only reset after the persisted keys have been removed successfully, so a failed delete does not make the current UI pretend that the data is gone. Timer settings remain untouched. The fallback for minimal storage adapters without `removeItem` retains the previous best-effort writes.

**Regression coverage:** `tests/timer.mjs` asserts that clearing history removes the persisted history key, resets the in-memory summary and preserves device preferences. A failing storage adapter must also cause deletion to throw while retaining the in-memory history. The onboarding browser test continues to wait for both IndexedDB deletion and empty Timer history.

**Verification boundary:** this repair is not yet verified on an exact-head workflow. The previous run also confirms the mixed-plan account-lifecycle test now passes. Scheduler browser suites remain blocked behind the onboarding step until the new deletion path passes.


## Source-watermark self-write handling verified (20 December 2026)

The revision's source watermark is captured before the revision/session writes, but `buildSchedulerSourceWatermarkSnapshot` receives `plannedSessionEntries` and creates synthetic ready/first-pass session projections. These are fingerprinted alongside existing sessions so the newly saved sessions do not immediately make their own revision stale on the next reload. The same call receives the exact Card-pace history snapshot used by planning, avoiding a mismatch between the estimate and its recorded source fingerprint.


## Scheduler watermark acceptance: stale Timer-history expectation corrected (20 December 2026)

The reordered browser workflow reached the Scheduler suites. The following passed on the run before the watermark test stopped it:
- Topic revision workflow, including unknown availability and later valid placement.
- Scheduler revision history.
- Evidence-triggered replanning.
- Todo and recurring-commitment lifecycle replanning.

The remaining failure was in `scheduler_source_watermark.py`, not the live Scheduler: the test expected a Timer-history change to create a new revision and a visible replan notice. The current implementation deliberately excludes Timer history from the 19 scheduling-source watermarks. Timer history is secondary context only; `handleSchedulerTimerChange` refreshes that in-memory context without changing candidate ranking, workload or placement and without staling a plan. This is also documented in the Scheduler module map and the source comment.

**Test correction:** the browser scenario now asserts that Timer history is absent from the watermark-store list, that a cross-tab Timer update refreshes the Timer snapshot, and that the revision count and replan notice remain unchanged. All later expected revision counts have been reduced by one because the intentionally unnecessary Timer-triggered revision is no longer created. This preserves the intended distinction between scheduling inputs and contextual information.

**Verification:** the corrected Scheduler watermark browser scenario has not yet completed on the exact current head.


### Context fingerprint decision: Mindmap links versus Timer history

A follow-up trace resolved the apparent inconsistency between two context-only sources. Mindmap associations do not affect candidate eligibility or placement, but their summary is shown in the plan summary and copied into the immutable revision's day-plan record. Replanning after a Mindmap change refreshes that recorded, user-visible context without mutating the prior revision. The source fingerprint is therefore retained as provenance, not treated as a scheduling factor.

Timer history is different: it is device-wide secondary context, refreshed in the Scheduler's in-memory value for future plan builds and deliberately excluded from revision watermarks. The current revision retains the source summary captured when it was created; a Timer update neither mutates that history nor creates a new plan revision. The browser test verifies that behaviour.


### Timer deletion diagnosis corrected after instrumentation (20 December 2026)

The first full browser run after the `clearData()` hardening still failed. New instrumentation proves the problem is earlier than storage persistence: the browser test successfully wrapped the active global Timer store's `clearData` method, but the marker was absent after full deletion. The stored history and state keys also remained unchanged. Therefore the full-delete path did **not** call that global store's `clearData()` method in this run; the storage-removal implementation itself has not yet been exercised by the failing scenario.

The previous note's storage-write explanation was a plausible risk in the old implementation, not the confirmed root cause. Do not treat the hardening as the fix for this browser failure. The latest test also instruments `Storage.prototype.removeItem` to distinguish whether a different Timer store instance is being cleared. Next step is to trace why `wipeDatabase({ clearDeviceTimerData: true })` does not reach the active Timer store in the browser, then repair the actual call path and verify both markers.


### Scheduler acceptance milestone — all Scheduler browser suites passed (20 December 2026)

At code/test head `e229b23e48bbeef4d4c107e69622cd302e433d79`, the frontend workflow passed the complete Scheduler browser sequence:
- Topic revision workflow.
- Scheduler revision history.
- Evidence-triggered replanning.
- Todo and recurring Commitment lifecycle replanning.
- Durable source-watermark comparison and offscreen source changes.
- Todo checklist timing.

The earlier steps in the same workflow also passed structured mark-scheme criteria and account lifecycle. The workflow then stopped in the unrelated onboarding/full-delete scenario. Subsequent commits have only added diagnostics and documentation around that remaining deletion failure; the Scheduler production logic and acceptance scenarios have not changed since this successful Scheduler sequence.

**Scheduler audit status:** source/specification trace and focused browser acceptance are complete. Remaining PR verification is for the wider frontend suite and full-delete path, not an unresolved Scheduler acceptance failure.


The latest diagnostic run narrows this further: `wipeDatabase` is entered with `clearDeviceTimerData: true`, and its lexical Timer store is the same object as `window.__neuronetTimerStore`. The Timer clear call is nevertheless not reached. This rules out a wrong flag and a split Timer-store instance. A new step-by-step trace records the last successful IndexedDB/local-data clear and the exact failing operation before the Timer stage.


### Scheduler acceptance re-run — all Scheduler browser scenarios passed (20 December 2026)

At code/test head `1279eabe0a11e44446a11d368f281a87075628fe`, GitHub Actions run `50665337073` executed the complete frontend sequence. The following Scheduler-relevant browser tests all passed in that run:

- Topic revision workflow.
- Scheduler revision history.
- Evidence-triggered replanning, including deleted/stale source handling.
- Todo and recurring Commitment lifecycle replanning.
- Durable source-watermark comparison, including changes while the Scheduler was offscreen.
- Todo checklist timing.

The same run also passed the zero-dependency model/schema suite (1,332 assertions), IndexedDB recovery/cross-tab locking, structured mark-scheme criteria and account lifecycle. It then failed later in the separate onboarding/sample-workspace deletion scenario. The failure occurred after the Scheduler acceptance steps; it does not invalidate those completed Scheduler results, but the overall frontend workflow remains red. Qt desktop build and Linux package workflows passed on the same code/test head.

This supersedes the earlier checkpoint saying the Scheduler browser tests were still pending. The current Scheduler audit now has source/specification tracing plus focused policy tests and a full set of Scheduler browser acceptance passes. Remaining Scheduler work is limited to the documented design/consistency decisions below; the outstanding workflow failure belongs to onboarding/full-delete, outside the Scheduler scope.


### Final Scheduler lifecycle consistency finding

A final pass over `learningSessionLifecycle.js`, `sessionRepairPolicy.js`, `recordCurrentTopicSession()` and the IndexedDB writers refined the documented lifecycle:

- The pure lifecycle permits stopping a session from **ready**, **active** or **paused** state (unless already completed/stopped). The algorithm map's state diagram now shows all legal stop paths; this was a documentation omission, not a code defect.
- Topic completion is a two-write operation. `recordTopicRevision()` commits a new random-ID event first; `saveLearningSession()` then commits the Learning Session outcome in a separate transaction. If the second write fails, the Topic event remains. Retrying the UI action currently creates another event ID, so the same intended session completion can inflate revision history. This is a concrete idempotency defect to address with a stable operation/event ID or coordinated transaction plus failure-injection coverage.
- The lifecycle, storage and controller remain separate enforcement layers. The pure state machine validates phase/status transitions; the database protects immutable manifests and append-only event history but does not independently enforce every legal state transition. Browser callers must continue to use the lifecycle functions rather than treating a raw database write as a valid transition.

This finding is recorded as an unresolved integrity issue, not patched speculatively during the documentation-first audit.
