# Phase 2 — Repair, simplification and intent audit

Status: **ACTIVE — repair work; not release approval.**

Target: PR #86, branch `integration/learning-loop-stack`.
Baseline checked: `460395cf4895b6aa7103bf933ec25fe2d13c0340` (2026-12-19).
PR #86 is open and unmerged. Do not merge, deploy, tag or release without explicit user authorisation.

## Documentation visibility constraint

The repository README says documentation and architecture notes are kept private outside this public repository. This Phase 2 plan is currently stored on the PR branch to provide durable execution continuity, as explicitly requested, but that conflicts with the repository's stated documentation policy. Keep PR #86 unmerged; before any merge/release, either move this plan and its progress ledger to a private durable location or obtain the user's explicit decision to retain it in the public repository. Do not silently change the README policy.

## Purpose

Phase 1 assembled a large learning-loop implementation. Phase 2 is the deliberate repair campaign: correct user-visible defects, remove unnecessary complexity, and identify logical errors that ordinary tests and clean console output do not catch.

The user's observed behaviour and intended product semantics are the acceptance authority. A passing test is evidence about the tested case, not proof that the feature is correct. Code is not justified merely because it exists, is covered by tests, or arrived in an earlier merged change.

This phase must correct both:
1. **Functional defects:** features that fail, mislead, or behave differently from their intended purpose.
2. **Implementation bloat and drift:** unnecessary abstractions, duplicated state/policies, speculative infrastructure, excessive UI, redundant compatibility paths, dead code and complexity that does not earn its maintenance cost.

## Non-negotiable working rules

1. **Stay inside the reported scope.** No unrelated features, opportunistic redesigns, speculative enhancements, journal integration, decorative dashboards or checklist expansion.
2. **One bounded issue at a time.** State the observed defect, trace the responsible code/data flow, define the intended behaviour, make the smallest coherent repair, add a regression test, verify, and close the item.
3. **Trace semantics, not just syntax.** Follow data from creation through persistence, scheduling, rendering and user action. Inspect assumptions, defaults, state transitions, time zones, empty states and failure paths.
4. **Tests are necessary, not sufficient.** Challenge whether tests encode the correct user intent. Add scenario/browser tests for semantic behaviour and manually inspect rendered interaction where possible.
5. **Do not invent UX or policy.** Preserve established user decisions. Ask one focused question only when a material product decision cannot be derived from prior instructions.
6. **No silent scope changes.** If investigation uncovers adjacent work, record it as deferred unless it blocks the current acceptance condition.
7. **No claims without evidence.** Distinguish implemented, test-passed, browser-verified, manually inspected and unresolved. Do not claim local execution when only remote GitHub evidence is available.
8. **Keep durable records.** Update this document as work progresses and maintain the separate file-by-file audit in `docs/release-86-audit.md`.
9. **Preserve user control.** PR #86 remains unmerged and unreleased until explicit approval.

## Fixed repair sequence

### 0. Establish and preserve the baseline

- [x] Re-fetch PR #86 and record its current head and status.
- [ ] Re-fetch before each write batch; never edit against a stale head.
- [ ] Map each reported issue to the responsible implementation and existing tests.
- [ ] Record existing CI state and known failures before attributing later results to repairs.

### 1. Fresh-learner onboarding and tool discovery

**Observed defect:** setup screens explain concepts but then leave the learner to discover the interface alone. Current starter-tool selection is not deliberate.

Required behaviour:
- Replace the inadequate static explanation with a real, dismissible guided tour of the actual workspace and navigation.
- Tour must work for ordinary account workspaces, scratch preview and sample/demo workspace.
- Support skip, dismissal, completion, replay and reload without blocking normal use.
- Preserve the three learner approaches: foundations, efficiency/cognitive offload, research/deep work. They change examples and suggested pins, never engine/tool access.
- Choose a minimal, defensible starter pin set. All tools remain accessible in the catalogue.
- Explain only what is useful; avoid another large setup questionnaire.

Acceptance:
- A fresh learner can locate the main navigation, catalogue and relevant tools after one guided pass.
- Tour dismissal/replay is reliable and does not repeatedly interrupt returning users.
- All three paths retain the same complete tool catalogue and core capabilities.
- Existing account state and demo/scratch state remain isolated.

### 2. Compact lost-mark / error classification

**Observed defect:** classification is an oversized, visually broken modal that adds friction to routine review.

Required behaviour:
- Replace it with compact letter-only controls for the existing codes: K, C, M, A, P, Q, T.
- Keep selection fast and close to review controls; optional expansion reveals the full descriptions.
- Do not change code meanings, persisted values or validation semantics.
- Keep the one-sentence explanation:
  > Error Logs turn mistakes from Memory and exam practice into searchable evidence, helping you spot recurring weaknesses and direct your next revision session.
- Preserve the existing seven-row description table and do not add verbose explanations of self-evident labels.
- Remove the oversized modal interaction rather than merely restyling it if the modal is no longer needed.
- Fix sizing, positioning, opacity and responsive behaviour in the replacement.

Acceptance:
- Each existing code can be selected, persisted, reopened and inspected correctly.
- Routine classification takes minimal interaction and remains optional where it is optional today.
- Expanded definitions are available on demand.
- No oversized, translucent, top-left modal remains in the review path.

### 3. Scheduler: make the learning plan real and legible

**Observed defect:** Topic recommendations and timed practice sessions are separate systems. Sample Biology data does not produce an understandable, actionable time-based plan. The current interface foregrounds configuration rather than the plan.

Required investigation before implementation:
- Trace subject/Topic schema and persistence.
- Trace demo import and scratch-workspace isolation.
- Trace all Scheduler candidate sources, eligibility rules, planner constraints, availability and session lifecycle.
- Identify precisely why existing sample Biology records do not yield a useful schedule.
- Separate actual architectural causes from presentation defects.

Required behaviour:
- Connect Topic-based revision directly to time-slotted learning sessions; learners must not need to create many cards or exam questions before Scheduler can plan Topic work.
- Provide a prepared, clearly labelled illustrative demo curriculum for **AQA AS Biology and AQA AS Chemistry**, limited to approximately the first half of the academic year's content. Do not imply full-specification coverage or invent specification identifiers.
- Demo Topics must be immediately usable as learning/revision targets.
- Primary view: a clear **Today** agenda, an **upcoming week/calendar**, and Topics/work that remain **unscheduled**.
- Planned entries show understandable times, subjects, Topics and reasons.
- Show what NeuroNet proposes and why; let the learner inspect and adjust the plan.
- No graphs or decorative metrics.
- Availability, assessment dates, filters and detailed constraints remain secondary controls, not the main experience.
- Never fabricate availability for a real account. If demo availability is required, keep it explicitly within the isolated demo workspace.
- Empty or blocked states must explain the specific missing input and how to resolve it.

Acceptance:
- A first-time learner opening Scheduler can immediately understand what to study, when and why.
- A demo learner can start work from the prepared AS Biology/Chemistry Topics without first creating cards or questions.
- Topic candidates appear in the actual time-based plan, not only in a disconnected recommendation list.
- The agenda, week view, unscheduled work, replanning and session lifecycle remain consistent after edits, completion, skip, reset and reload.
- Real-user availability and demo defaults never leak across workspaces.

### 4. Relocate the scratch/Playground entry point

**Observed defect:** the profile menu permanently foregrounds a rarely used, one-time testing feature.

Required behaviour:
- Move “Try as a new learner” one or two interaction layers deeper (for example, workspace settings/advanced preview), not remove it.
- Preserve authenticated account session, scratch isolation, sync suppression, reset and exact return-to-account behaviour.
- Preserve discoverability for deliberate onboarding testing.

Acceptance:
- It no longer dominates the profile menu.
- Preview, reset, onboarding and return all continue to work without contaminating account data or cloud outbox.

### 5. Phase-wide logical and bloat audit

After the user-reported repairs, inspect the PR #86 implementation for drift and complexity that undermine the intended product. This is not permission for indiscriminate refactoring.

For each changed file, use the ledger in `docs/release-86-audit.md`. In particular:
- Verify that each policy/model is actually needed by a user-visible behaviour.
- Find duplicated rules, competing sources of truth, unnecessary adapters and overlapping state machines.
- Inspect compatibility and migration paths for real supported data requirements; remove speculative legacy support where safe.
- Challenge tests that merely mirror implementation assumptions.
- Look for features that technically pass tests but produce semantically wrong or confusing results.
- Prefer consolidation/removal over adding another abstraction to patch an abstraction.
- Preserve explainability and user-visible provenance where it is part of the product intent; do not add audit machinery that does not help learners or maintainers.

This audit must not delay the four explicit repairs above with unrelated cleanup. Record non-blocking findings and resolve them in bounded batches after the learner-facing path works.

## Verification standard

For each repair, record:
- Observed behaviour and reproduction conditions.
- Intended behaviour in plain language.
- Root cause and relevant data/control flow.
- Files changed and why each change is necessary.
- Regression tests added/changed.
- Exact CI workflow/run and head SHA tested.
- Browser/manual verification, if available.
- Remaining limitations and whether the issue is actually closed.

A green unit suite alone does not close a user-visible issue. Where browser/manual testing is unavailable, say so explicitly and leave the relevant acceptance item open.

## Initial forensic findings (baseline `460395cf4895b6aa7103bf933ec25fe2d13c0340`)

These are confirmed source/data observations, not inferred fixes:

- `src/onboarding.js` implements a four-step setup wizard (appearance, path/tool selection, static learning-loop explanation, optional demo). It does **not** implement an interactive workspace tour. The static step links to tools but does not point out live interface controls.
- The starter pins are hard-coded as Tasks, Memory, Exam Questions and Scheduler, while each persona preselects a much larger, inconsistent set. The tool catalogue remains available to all paths. The starter selection therefore needs simplification and a clear rationale, not capability restrictions.
- `src/main.js` owns the isolated onboarding sample seed. At baseline it created one Biology subject, three Memory cards, one task and one exam question, but no Topics. The legacy `demo-data.json` import is not the intended onboarding sample and is not part of this repair. Phase 2 changes the actual isolated seed in `src/main.js`, not the old import.
- `src/tools/schedulerTool.js` loads Topics and renders recommendations, but `buildPlan()` selects a single subject and builds candidates from due Memory cards, Analysis nodes, exam questions and obligations. Topic recommendations are not candidate items in the timed planner. The default availability has no declared weekly windows, so the current engine explicitly refuses to infer clock-time slots. The existing UI shows this distinction in a technically accurate but user-hostile way.
- `tools/scheduler.html` places Topic recommendations and saved sessions side by side, then hides the focused planner and the availability/assessment controls in disclosures. There is no primary Today agenda or calendar/week view for Topic sessions.
- Memory review opens a dynamically generated `<dialog>` up to 560px wide with seven full-text checkbox rows, a description textarea and a second submit action after the learner has already graded the card. This is the intrusive interaction the user reported.
- Exam Question attempt entry repeats the seven full labels beside every question part, producing a large repeated form. The stored reason codes are the same K/C/M/A/P/Q/T contract.
- `index.html` places “Try as a new learner” directly in the always-used profile dropdown. `src/main.js` wires it to the scratch-workspace lifecycle; relocation must preserve this handler and lifecycle.
- Scratch preview and sample demo are separate workspace mechanisms. Their isolation/reset/return behaviour is already covered by browser tests and must be preserved while first-use guidance is added.

### Current repair state

- [x] Durable Phase 2 plan created and committed.
- [x] PR #86 re-fetched; initial baseline recorded.
- [x] Root causes identified for the missing Scheduler output and intrusive Memory error prompt.
- [x] Correct the actual isolated onboarding demo seed: add AQA AS Biology (6 first-half Topics) and Chemistry (6 first-half Topics), with stable IDs/descriptions; retain existing starter cards/task/question and link the Biology cards/question to the relevant Topic. Bump the isolated seed marker to v3 so existing sample users receive the corrected seed on next entry/reset.
- [x] Extend the sample-workspace browser test to assert both subjects and all 12 active Topics survive initial seed and reset; account/scratch isolation assertions remain intact.
- [x] Guided tour implementation and browser coverage (exact-head verification pending).
- [x] Minimal persona-specific starter pins and catalogue access.
- [x] Compact shared error-code interaction across Memory and Exam Questions.
- [x] Topic-first Scheduler plan and curated first-half AS demo curriculum.
- [x] Playground entry-point relocation with scratch isolation preserved.
- [ ] Exact-head browser/CI verification and complete file audit.

## Phase 2 implementation log (2026-12-19)

The following implementation work is now present on the PR #86 branch. It is **not yet closed** until exact-head CI and browser verification succeed.

- **Onboarding:** added `src/interfaceTour.js`, a five-step, dismissible, replayable tour keyed to the active workspace database. It highlights the workspace navigation, catalogue, subject control, active tool area and profile/settings. It is offered after onboarding or on first entry to an existing workspace; scratch and sample workspaces keep independent tour state. The tour is non-modal and does not block tools.
- **Starter pins:** foundations starts with Tasks, Memory and Exam Questions; efficiency adds Scheduler to that core learning loop, while Tracker and Error Log remain discoverable in the catalogue; research starts with Analysis, Mindmap, Journal and Tasks. The onboarding picker shows only that path's curated starter pins, lets the learner toggle them, and states that the full catalogue remains available. Tests were updated for these defaults.
- **Playground:** moved “Try as a new learner” into an expandable “Advanced workspace actions” section and added a direct “Replay interface tour” entry. The summary click is prevented from closing the profile menu before the nested action can be used. A browser assertion now checks the nested placement and menu behaviour.
- **Demo curriculum:** corrected the actual seed in `src/main.js`, not the legacy import file. The isolated sample now seeds Biology and Chemistry subjects, 9 Biology Topics and 12 Chemistry Topics, stable Topic IDs/descriptions, the existing three Biology Memory cards/task/question, and explicit sample-only Europe/London availability windows (weekdays 16:00–21:00, weekends 10:00–18:00). Seed marker advanced to v3 and old sample workspaces are migrated additively: missing curriculum/profile defaults are added, later demo-seeded Topics are archived rather than deleted, and existing learner-created Topics, card progress, tasks, questions, availability and chosen pins are preserved.
- **Topic planning:** added `topicSessionPlanningPolicy.js` with finite-budget, deduplicated, stable Topic session candidates. Scheduler now adds Topic sessions to today's plan and future-day horizon, renders Topic session content in its runner, and records completion as a Topic revision event without claiming mastery. Stopped unfinished Topic sessions are not misclassified as Memory future obligations. A lifecycle regression test and policy test were added.
- **Persistence integration defect found by browser CI:** the local learning-session validator still allowed only `memory` and `exam-question`, so a Topic session failed when saved even though the planner and lifecycle accepted it. Added `topic` to the persistence contract and a storage/outbox regression test. This is an example of why isolated policy tests were insufficient.
- **Activity-filter logic found by browser CI:** Topic sessions were initially appended even when the learner explicitly selected Exam-only, violating the existing control. Topic sessions now participate in the combined Topics + Memory + exam-questions mode only; Memory-only and Exam-only remain strict. The primary mode label and unscheduled state explain this distinction.
- **Availability/replan semantics:** unslotted Topic candidates are no longer persisted as ready sessions when a real workspace has no declared availability. They remain in Not yet scheduled, so adding availability can place them on a later plan instead of leaving them permanently reserved without a calendar slot. Browser coverage verifies this empty-state path.
- **Demo provenance:** sample weekly windows are now persisted as `demo-default`, not mislabeled as learner-entered availability. They remain usable for the isolated demonstration, while the visible note explicitly states they are illustrative and not the learner’s real schedule.
- **Mastery semantics:** the lifecycle initially marked a completed Topic revision as `correct` solely to keep it out of the repair sweep. That could be mistaken for evidence of mastery. It now records `unknown` and still creates no retrieval repair; the session records activity, not recall success.
- **First bloat removal:** the Scheduler contained two same-scope `questionDurationEstimates(subjectId)` declarations. The earlier 37-line declaration was shadowed by the later one and could never be called; removed only that dead block. The active estimator and its call site are unchanged. A declaration scan now finds exactly one copy.
- **Import cleanup:** consolidated two separate `memoryPolicy.js` imports in `memoryTool.js` into one declaration. No symbols or behaviour changed.
- **Test-harness audit:** the new `learningCoverageBreadthPolicy.mjs` suite existed but was not imported by `tests/run.mjs`, so CI could pass without executing it. Wired it into the main zero-dependency runner; the test inventory now distinguishes runner suites from the separate `node --test` storage suites. The same audit found `schedulerPlanRevisionManifest.test.mjs` was invoked by both `tests/run.mjs` and `node --test tests/*.test.mjs`; removed the duplicate runner invocation so it executes once under its dedicated harness. A follow-up inventory confirms every changed non-`.test.mjs` suite (except the runner itself) is wired into `tests/run.mjs`, and no `.test.mjs` suite is double-imported.
- **Scheduler presentation:** promoted subject, daily time budget and the plan action to the primary view. Added Today, Coming up and Not yet scheduled columns, plus a visible disclosure explaining the sample-only availability. The Scheduler automatically builds an initial Topic plan when the selected sample subject has no Topic sessions yet, including migrated sample workspaces that already contain older Memory/Exam sessions. Real workspaces do not receive fabricated availability or automatic plans.
- **Error classification:** Memory's oversized mistake dialog is replaced with a compact, opaque, centred letter-only selector with optional expanded definitions and optional notes. Exam-question reason controls now show only the letter tags and one shared expandable definition table per attempt form. Existing K/C/M/A/P/Q/T meanings and stored codes are unchanged.

- **Demo migration safety:** the first v2 implementation would have deleted an existing sample database when upgrading the seed marker. That would have erased learner edits. It was replaced with additive migration. The v3 curriculum narrows the demo to six first-half Topics per subject and archives the later v2 demo Topics by their reserved stable IDs, preserving revision history and all learner-created records.

### Verification state

- Browser coverage was extended for first-use tour progression/dismissal, sample Topic seed/reset, Scheduler cold-start Topic sessions, and nested Playground placement.
- `tests/topicSessionPlanningPolicy.mjs` was added to the zero-dependency test runner.
- The latest exact-head CI run is pending at the time of this log. No browser pass or full release verification is claimed yet.
- Remaining work: fix any CI/browser failures; inspect actual Scheduler output and time placement; verify all three learner paths, tour replay, error-code persistence, sample reset/isolation and real-account empty states; then complete the file-by-file logical/bloat audit.

## Progress ledger

| Sequence | Status | Evidence / next action |
|---|---|---|
| Baseline | TRACKED | Initial baseline `460395cf4895b6aa7103bf933ec25fe2d13c0340`; working head `782e9203bff30fe14c7021a8add246fdbd254c7a`. Re-fetch before every write batch. |
| Onboarding / starter tools | IMPLEMENTED — VERIFY | Guided tour, replay, skip, Escape, focus restoration and minimal persona pins implemented; browser CI currently verifying. |
| Compact error classification | IMPLEMENTED — VERIFY | Memory and Exam Question selectors use seven letter codes, optional definitions and compact layout; persistence/browser verification pending. |
| Scheduler | IMPLEMENTED — VERIFY | First-half AQA AS curriculum, Topic sessions, real availability semantics, Today/week/unscheduled agenda and session lifecycle implemented; browser CI currently verifying. |
| Playground relocation | IMPLEMENTED — VERIFY | Preview is nested under advanced workspace actions; browser isolation and menu test included in current run. |
| Logical/bloat audit | IN PROGRESS | 149 changed files. Source scan found no orphan modules; removed one shadowed estimator and duplicate import, wired a missing test suite, removed duplicate test execution. Continue per-file KEEP/SIMPLIFY/MERGE/REMOVE/INVESTIGATE audit. |
| Release decision | BLOCKED | Requires all critical acceptance items and explicit user authorisation. |

## Deferred / out of scope

- New product capabilities not required by the listed repairs.
- Full A-level specifications or additional subjects in demo curriculum.
- Maths demo curriculum.
- Journal integrations or new capture workflows.
- Graphs, vanity metrics, decorative dashboards.
- Rebuilding unrelated subsystems merely for architectural neatness.
- Merge, deployment, release and tagging.

## Completion definition

Phase 2 is complete only when the four explicit learner-facing repairs satisfy their acceptance conditions, the relevant exact-head tests and browser journeys pass, the release audit has a defensible KEEP/SIMPLIFY/MERGE/REMOVE/INVESTIGATE verdict for every changed file, and unresolved defects/limitations are reported plainly. Completion of this phase is not itself permission to merge or release.
