# PR #86 cross-packet second-pass review

**Reviewer:** GPT-6 instance (this conversation), 2026-12-29  
**Purpose:** cross-check the completed packet reports for consistency, shared root causes, and release-blocking decisions. This is a second-pass synthesis by an existing auditor, **not an independent reviewer sign-off**.  
**Baseline:** `main@bed2c7018a5140d1b5d33d8c926ea1018c556715`.  
**Source:** `integration/learning-loop-stack@882e08759074164ba6197c502939bb0509e16f75`.  
**Live refs checked:** main still points at the baseline; the live integration branch was at `342e0694a666862a4e898c7d0a0b9edfb87955a8`. Comparing source snapshot to live head shows only audit documentation files changed after the source snapshot; no product-code paths changed during the audit.

## Second-pass verdict

The packet reports are directionally consistent. The branch is not a safe drop-in replacement for main. It contains several worthwhile isolated components, but the most serious issues are coupled: data-contract replacement, removal of existing product capabilities, incomplete UI parity, and removal of the established desktop release channel.

The audit's most important recommendation is therefore **selective salvage, not wholesale merge**. Keep the branch available as a reference until the owner has made explicit decisions for every removed capability and data collection.

## Confirmed cross-packet blockers

### 1. Legacy exam data contract is not safely replaced — RELEASE BLOCKER

Persistence and assessment reports agree that main's `examPapers` / `examAttempts` records are not mapped losslessly into the new question/evidence model. The branch uses `examQuestions` and `examQuestionAttempts`, while the backup/sync collection contract omits the old paper and attempt collections. The inspected IndexedDB upgrade path does not establish a conversion of old paper/attempt records. Physical object-store survival is not enough: records omitted from backup/sync can become effectively inaccessible or unsafeguarded.

**Required before adoption:** define the canonical old→new mapping; preserve paper metadata, question grouping, attempts, answers, marks and correction history; migrate in one verified transaction; test a populated main@v28 fixture through upgrade, backup, restore and account sync. If a field has no safe mapping, retain the original record in an explicit legacy archive instead of silently dropping it.

### 2. Existing Topics maintenance is removed — PRODUCT BLOCKER

The learning-memory and UI reports agree: main had a dedicated Topics tool with manual revision history and task/exam/custom-test/Memory maintenance attribution. The branch removes the old model/tool/page and replaces them with a smaller subject-owned topic plus self-reported revision events. The new evidence projection is useful but explicitly describes activity, not mastery, and does not recreate the old task/exam/Memory maintenance event flow.

**Required before adoption:** restore the dedicated Topics experience and old manual revision contract; restore ask/auto maintenance attribution for supported activity types; preserve external self-revision; keep evidence-based recommendations as a separate advisory signal. Do not require every topic to have a subject if main allowed unassigned topics.

### 3. Custom Tests and manual Error Log are not parity-preserved — PRODUCT BLOCKER

The assessment report confirms removal of the existing Custom Tests implementation and flexible learner-authored Error Log. The new exam practice modes do not establish fixed-size custom-test parity. Source-linked Error Log events are valuable, but requiring an in-app source attempt excludes mistakes the learner notices elsewhere.

**Required before adoption:** preserve fixed-count custom tests using the question bank and existing attempt history; preserve manual Error Log creation with the existing K/C/M/A/P/Q/T categories and optional source/topic context. Auto-generated evidence should be additive, not the only entry path.

### 4. Tasks/Scheduler contract is materially narrower — PRODUCT BLOCKER

The scheduler report confirms the branch's Tasks model is not backward-compatible with main's richer task shape. Existing importance values (`low|medium|high`) do not map to the new numeric scale; existing `subtasks` are not shown being migrated to `checklist`; several task fields and workflows are removed. The Scheduler itself is a subject-scoped learning-plan builder, not the whole-day adaptive workload scheduler described in the user's requirements. It does not schedule all flexible tasks/rest across the day or jointly optimise multiple subjects.

**Required before adoption:** preserve the existing task model and UI; add checklist/effort as optional fields rather than replacing subtasks and established task semantics. Rework Scheduler around whole-day fixed/flexible work and rest, with explicit “what / why / now” output. Do not merge the current large scheduler orchestration as finished functionality.

### 5. Desktop distribution is removed despite a valuable native Journal bridge — RELEASE BLOCKER

The desktop report identifies a strong, narrowly scoped Qt Markdown filesystem bridge with canonical root checks, relative paths, symlink/traversal rejection, Markdown-only operations, file-size limits and atomic writes. It also confirms the branch removes main's signed APT repository, installer, package upgrade/profile-preservation validation and release publication pipeline. The package build smoke test is not a replacement for end-user installation/update delivery.

**Required before adoption:** restore the signed APT/release pipeline, pinned signing-key installer, upgrade/profile-preservation test, Pages repository assembly and end-user installation instructions. Keep the new native bridge narrow and add adversarial path, external-edit conflict and move-failure tests. Browser fallback is currently only a small scratchpad, not parity with the old multi-entry Journal.

### 6. Mindmap, editor and timer integrations need owner decisions

The UI report confirms Mindmap loses Topic/Task/Commitment inspectors and navigation; the editor loses parts of its toolbar/theme/help/palette surface; Journal moves from browser IndexedDB multi-entry storage to a desktop repository plus scratchpad; and timer/task association is removed while optional Pomodoro auto-start is added. These are user-facing capability changes, not internal refactors.

**Required before adoption:** decide and document the intended Journal storage contract; restore Mindmap cross-tool integrations; retain essential editor controls/help and run the deleted whitespace regression; restore timer↔task linking before claiming task credit or retaining auto-start as an optional enhancement.

## Positive components to salvage

- Account-scoped workspaces and isolated sample onboarding, subject to verified migration/restore/sync safety.
- Durable outbox mutations and conflict-preserving sync principles, after collection allowlists and first-sync seeding are verified.
- Stable subject IDs as an additive identity layer, retaining readable labels.
- Content-versioned exam questions and immutable attempt/marking-revision evidence, after legacy data conversion.
- Explicit assessments and transparent assessment urgency signals, with verified official-source provenance and calibrated weights.
- Privacy-conscious learner-reported Memory evidence, clearly labelled as self-report.
- Mixed-session lifecycle, finite repair sweep, micro-session allocation, coverage balancing and retention predictor as deferred research; no automatic SRS interval changes until independently validated.
- Task checklist/effort estimates and suggestion-response history as additions to the existing Tasks model.
- Qt Journal bridge as a constrained native capability, with the release channel restored.
- Dismissible system messages and onboarding sample workspace, with account isolation and accessibility verified.

## Test and evidence quality

The tests-verification report was updated after directly inspecting `.github/workflows/sync-js-check.yml`: all eight browser tests in that packet are explicitly invoked, alongside the Node model runner and IndexedDB suite. This resolves the question of intended invocation, but does not prove the workflow has passed.

The deleted regression suites still leave specific gaps: deck storage, Error Log storage/outbox, Markdown whitespace, Tasks subtask import/progress and Tracker progress aggregation. New DB v33 fresh-store tests do not replace a populated main-version migration fixture. Synthetic scheduler/retention simulations establish behaviour under chosen inputs, not real-world efficacy.

## Reconciliation order

1. **Data safety:** legacy exam/topic/error-log/task/journal records, migrations, backup and sync.
2. **Capability parity:** custom tests, manual Error Log, Topics maintenance, Tasks, Mindmap, editor, Timer↔Task and Journal storage.
3. **Distribution:** signed APT/release pipeline and native upgrade preservation.
4. **Selective integration:** bring across small, well-bounded models/policies only after the above contracts are stable.
5. **Validation:** populated migration fixtures, browser/Qt acceptance, and real outcome evidence for adaptive policies.

## Gate status

- All packet path counts sum to 214 and the shared README currently marks all seven packets COMPLETE.
- The reports are committed to the audit branch; source/product code has not been modified by this reviewer.
- This document is a second-pass cross-packet synthesis, not an independent sign-off. Keep the separate independent-review gate open until another agent or the owner checks the critical migration and capability-loss claims.
- The final owner-facing distillation remains a separate deliverable.


## Final live-ref and CI verification — 2026-12-29

### Ref integrity and exact scope

- Current `main`: `bed2c7018a5140d1b5d33d8c926ea1018c556715`.
- Current `integration/learning-loop-stack`: `9be77e5776a6fe2a27973f40d98d6c53eafb8b4b`.
- Original product-source snapshot: `882e08759074164ba6197c502939bb0509e16f75`.
- The source snapshot's tree was `927796015b625b65ef01771cfd2f27787d13c03a`; current branch tree is `3d051f7cf4e939d5654cd23eaed88ddc6b6a9e50`.
- Direct current-main/current-branch tree comparison: 236 differing paths = 148 added, 56 modified, 32 removed. Of the 148 added paths, 22 are audit-document additions since the source snapshot. Excluding those audit-only additions leaves the original **214 product paths: 126 added, 56 modified, 32 removed**.
- Comparing the source snapshot tree to current branch tree shows exactly 22 changed paths, all under `docs/audit/pr86/`; no product-code paths changed during the audit. The 214-path product audit therefore remains anchored to the original source snapshot.
- The PR's recorded base SHA is `03ca9e99ae714790ac1e2601ecf3739f4b752605`, while current main is `bed2c7018a5140d1b5d33d8c926ea1018c556715`. Current PR #86 is open and reports mergeable=false. Direct comparison of current main to current branch is divergent: branch is 2,173 commits ahead and 58 behind, with merge base `4fdaccb0d757ee211da763cb3e33dea3d310c6a9`. This is another reason not to treat the PR's old base metadata or GitHub's PR file list as the audit scope; the direct tree comparison against current main is authoritative for this review.

### Actual Actions results on the audited product snapshot

The current source snapshot `882e087` has two directly relevant workflow runs:

- **Frontend sync syntax checks:** run `52575262741`, completed **failure**. Browser module syntax passed. The zero-dependency model/schema runner produced **1,308 assertions passed and 1 failed**. The only failure is `tests/onboarding.mjs`, “missing starter tools are omitted”. The implementation's `STARTER_TOOLS` is `tasks, memory, exam, timer`; `defaultStarterToolIds()` correctly filters that list against available definitions. The test supplies definitions `memory,timer` but expects only `memory`, so it incorrectly expects an available starter tool (Timer) to be omitted. The correct expected result for that fixture is `[memory, timer]`, or the fixture should omit Timer if it intends to test missing tools. This is a stale test assertion, not evidence of a production onboarding defect.
- Because that Node step failed, the subsequent IndexedDB and all browser E2E steps in that run were skipped. Therefore the 882e087 source snapshot does **not** have a green full frontend workflow.
- **Qt Linux desktop package:** run `52575262721`, completed **success** on Ubuntu 24.04 and 26.04. This proves the branch can build/package and smoke-test the executable in CI. It does not restore or validate the removed signed APT publication/release pipeline.

Older successful Phase-2 run IDs cited in the branch's handoff/repair docs are from earlier heads and are not a substitute for verification of `882e087`. Audit docs committed after the source snapshot did not change product code or retrigger the path-filtered workflows.

### Corrected interpretation

- Test report's deleted-suite gaps remain valid.
- Add the one stale onboarding assertion as a separate test-maintenance defect; do not misclassify it as a product regression.
- Do not describe the current branch's frontend workflow as passing. Syntax passed; one unit/model assertion failed; IndexedDB/browser stages were skipped.
- Qt build success is real but narrow; the release pipeline remains removed.
- The source/product audit remains complete at 214 paths. Independent reviewer sign-off is still outstanding; this second pass is a coordinator cross-check, not a separate reviewer.
