# PR #86 — final distillation for the NeuroNet owner

**Decision: selective salvage only. Do not merge this branch as a replacement for main.** The branch contains valuable components, but it also removes important existing workflows and introduces serious data/sync compatibility gaps. The audit covered all 214 product paths against current main; see the packet reports in `docs/audit/pr86/swarm-v2/` for evidence.

**Compared:** current main `bed2c7018a5140d1b5d33d8c926ea1018c556715`; product source snapshot `882e08759074164ba6197c502939bb0509e16f75`. The branch's later commits during this audit added documentation only; no product paths changed. The current branch is 58 commits behind main and the PR reports mergeable=false.

## 1. Do not adopt until these blockers are resolved

### A. Protect existing user data and first sync

1. **Legacy exam migration is not implemented.** Main's `examPapers` and `examAttempts` are absent from the new backup/sync contract. The reused `examQuestions` store also has a different record shape (`text` → `prompt`, parts similarly changed). Old rows can remain physically in IndexedDB while becoming inaccessible through new accessors and omitted from backup/sync. A DB version bump is not a migration.
2. **First-account sync seeding is incomplete.** Main seeded 14 collections. Branch's `queueSyncSnapshot()` seeds only nine, while `getLocalSyncRecordCount()` counts 20. It therefore misses 11 existing/current collections on first sync, including Topics, Topic revision events, Error Log, exam-question records/attempts, learning evidence/sessions, scheduler revisions and assessments. The sync flow can then mark the account initialized, preventing the one-time seed from running again.
3. **Backup compatibility is broken by design but lacks a migration route.** Main export schema v18 is rejected by branch schema v20; no conversion is supplied. Explicitly choose between a tested importer and an honest one-time export bridge. Do not tell users to re-export from a build they may no longer be able to use.
4. **Backend acceptance is unverified.** The frontend names new sync collections, but this audit could not independently verify the deployed backend's allowlist and snapshot semantics. Treat end-to-end cloud sync for new collections as unproven.

**Required:** use a populated main@v28 database fixture; migrate old records transactionally; verify backup/export/restore and first sync for a workspace containing only each collection type; preserve legacy rows until conversion is verified.

### B. Restore product capabilities that the branch removes

- **Topics:** main had a dedicated Topics tool, manual revision history, and optional/automatic maintenance attribution from Tasks, Exam Questions/custom tests and Memory. The branch removes that system and replaces it with self-reported topic revision events. Restore the canonical Topics workflow and activity attribution. Keep activity evidence distinct from mastery.
- **Custom Tests:** preserve the existing fixed-count, user-directed custom-test generator and its modes. New exam practice-selection modes are not demonstrated parity.
- **Manual Error Log:** preserve learner-authored entries and K/C/M/A/P/Q/T categories. Source-linked mistakes should be additive, not the only way to create an entry.
- **Tasks:** preserve the old task record contract and UI. Branch changes importance from `low|medium|high` to numeric 1–5 without a demonstrated mapping, does not migrate `subtasks` to `checklist`, and drops notes, links, effort/duration estimates, time tracking, progress units, fixed slots/ranges, rich subtask editing/import and topic-maintenance integration.
- **Whole-day Scheduler:** the new Scheduler is a subject-scoped learning-plan generator, not the user's required whole-day adaptive scheduler. It does not jointly place all flexible work, homework, personal projects and rests around fixed events. Do not merge its large orchestration as a finished scheduler.
- **Mindmap:** restore Topic, Task and Commitment nodes/inspectors/navigation; it should remain a lens on shared records.
- **Timer:** restore linked-task/commitment association. Optional Pomodoro auto-start is a useful addition, but must not replace task context. Automatic credit logging also needs explicit callback wiring and honest elapsed-time semantics.
- **Tracker:** question analytics are useful, but should coexist with the generic tracker-progress model, not replace it.
- **Journal:** keep the desktop Markdown repository, but restore a useful browser-only multi-entry journal or IndexedDB fallback. A single 100 KB scratchpad is quick capture, not browser Journal parity.
- **Markdown editor:** retain essential formatting tools, host theme integration and help. Make soft-break defaults explicit and test round-trip compatibility.

### C. Restore desktop distribution

The branch deletes the signed APT repository/installer/release pipeline, package-upgrade/profile-preservation validation and README installation instructions. The new CI builds temporary Debian artifacts and smoke-tests the executable; it does not publish a supported install/update channel.

Restore tag/version validation, signed APT index verification and publication, the pinned-key installer, release publication, profile-preserving upgrade test, Pages APT assembly and concise end-user install/update instructions. Keep the new Qt smoke test. Restore immutable GitHub Action pins.

## 2. High-value components worth salvaging

### Shared data and persistence
- Stable subject IDs as an additive identity layer, retaining readable subject names.
- Account-scoped local workspaces, ownership checks and isolated scratch/demo workspaces.
- Atomic IndexedDB mutation + outbox writes, conflict-preserving reconciliation, snapshot staging and explicit restore/undo flows — after fixing first-sync seeding and validating backend contracts.
- Immutable question-content versions, attempt snapshots and append-only marking revisions — after a lossless legacy migration.
- Explicit assessment records with date-only semantics and Topic links, provided official-source provenance is verified by the producer.

### Scheduler building blocks, not the current Scheduler
- Explicit availability windows and fixed-event subtraction, including daylight-saving ambiguity handling.
- Daily workload envelopes and conservative essential-work classification.
- Finite session placement, transparent deferral, future-day candidate regeneration and explicit replan reasons.
- Immutable plan revisions and reservation of started/committed work.
- Content-redacted source watermarks and source-native adapters: scheduler should read shared data without owning Tasks/Timer/Mindmap records.
- Robust capacity estimates based on median/MAD, with declared availability as a hard ceiling; micro-sessions and recovery breaks.
- Task checklist work intervals, effort estimates and finite suggestion-response history as additions to the existing Tasks model.

The policies are useful inputs to a future whole-day scheduler. The current subject-by-subject UI/orchestrator is not the target product.

### Learning research — defer, don't ship as live SRS
- Privacy-conscious learner-reported evidence that stores provenance/timing without card prompt/answer text.
- Resumable session lifecycle, explicit first-pass/repair state, finite repair sweep and honest progress distinctions.
- Topic-linked activity projections and explainable revision recommendations, explicitly not mastery scores.
- Mixed Memory/exam candidate composition using within-activity percentile ranks rather than comparing unrelated raw priority scales.
- Exponential-survival recall prediction and per-item calibration as a research baseline only.

Do not let the learner profile or retention predictor silently change live review intervals. Self-reported grades are not ground truth; calibration, evidence thresholds, baseline comparisons and rollback criteria are still required.

### UI and desktop additions
- Isolated onboarding/sample workspace with real example data and safe return/reset.
- Stable subject identity migration.
- Dismissible system messages with expiry/cooldown/deduplication.
- Narrow Qt Markdown filesystem bridge: selected-folder scope, relative Markdown paths, traversal/symlink rejection, size limits and atomic writes. Add adversarial path and external-edit conflict tests before adoption.

## 3. Verification status — do not overstate

On the audited source snapshot `882e087`:
- Frontend CI syntax step passed, but the Node model/schema runner ended **1,308 passed / 1 failed**. The failure is a stale test expectation in `tests/onboarding.mjs`: the fixture supplies Timer, which is intentionally part of the starter tools, but expects it to be omitted. Browser and IndexedDB stages were skipped after that failure. Correct the assertion/fixture, then rerun the full workflow.
- Qt package CI passed on Ubuntu 24.04 and 26.04. This verifies build/package smoke tests only; it does not restore release publishing.
- Deleted tests leave gaps for deck storage, Error Log storage/outbox, editor whitespace, Tasks subtask import/progress and Tracker progress aggregation.
- Fresh DB v33 tests do not prove migration of a populated main DB. Synthetic policy tests do not validate real scheduler/retention outcomes.

## 4. Recommended manual implementation order

1. **Data safety first:** explicit legacy DB/export conversion, complete first-sync seed, backend allowlist verification and real upgrade fixtures.
2. **Restore canonical product contracts:** Topics maintenance, Custom Tests, manual Error Log, Tasks compatibility, Mindmap links, Timer↔Task, Tracker progress and browser Journal.
3. **Restore distribution:** signed APT/release workflow and install/update documentation.
4. **Selectively integrate small policies:** subject IDs, source adapters, workload envelopes, micro-session allocation, checklist estimates, immutable assessment evidence and system messages.
5. **Keep adaptive learning quarantined:** revisit only after the core shared data model and whole-day scheduler are stable, with hand-worked maths, baselines and empirical validation.

## 5. Audit scope and confidence

Seven packets account for all 214 product paths: persistence/sync 3; scheduler/workload 46; assessment/Error Log 32; learning/Memory/Topics 53; tests/verification 35; desktop/docs/release 17; UI/editors/cross-cutting 28. The 22 additional changed paths since the source snapshot are audit documentation only.

The reports are a source-level audit. I independently rechecked the highest-risk first-sync omission, source-snapshot/tree integrity, CI result and several major UI/release removals. No product code was changed. Backend allowlisting, real populated-database migration and native filesystem adversarial testing remain unresolved. This is a coordinator second pass, not an independent reviewer sign-off.
