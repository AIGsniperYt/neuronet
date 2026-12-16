# Adaptive learning implementation handoff

**Last updated:** 16 December 2026  
**Repository:** `AIGsniperYt/neuronet`  
**Working branch:** `test/memory-policy-regression-baseline`  
**Frontend vehicle:** draft PR #24 — `feat(learning): establish exam-first learning allocation foundations`  
**Companion backend:** draft PR #10  
**Live delivery ledger:** https://github.com/AIGsniperYt/neuronet/issues/27 — exhaustive atomic checklist and progress record.  
**Safety boundary:** do not merge, deploy, rebase, force-push or change `main` without explicit owner approval.

This file is the active session handoff. The roadmap remains the detailed temporary implementation scaffold; the architecture documents retain the durable design. Update this file after each substantial implementation slice and keep the code/test/documentation heads distinct.

## Current checkpoint

The shared target/action resolver is operational in the mixed-session planning path on the PR #24 draft branch. The priority decision is applied before the finite micro-session allocator; the allocator preserves its deterministic tie-break order.

- **Latest verified code/test head:** `a2c5e4fbcb9d3ca914e8a3b7a55f52216b26a649`.
- **Frontend workflow:** #49868631652 passed — **1,063 assertions, 0 failed**, including real-browser account lifecycle, Scheduler session and Learning Targets acceptance.
- **Qt workflow:** #49868631374 passed for Ubuntu 24.04 and 26.04 on the same code head.
- **Latest verified priority behaviour:** action-specific due/selection/unfinished/repair/confidence/application signals; multi-target candidates scheduled once using their strongest match; native fallback for unmapped candidates; allocator tie-break preservation.
- **Live delivery ledger:** issue [#27](https://github.com/AIGsniperYt/neuronet/issues/27). It is the detailed checklist to update after every substantial slice.
- **PR #24:** open, draft, unmerged. **Backend PR #10:** open, draft, unmerged.
- **Base:** unchanged `main`, `1f29e5b8616377085b3c3aa9dc0d9f29f3b86877`.

The weights are still provisional. Broader condition-matrix/baseline validation is not complete. The daily workload controller and real rolling-horizon Scheduler are still substantial unfinished work. Nothing in this priority slice changes live Memory SRS or canonical source records.

### What changed in this slice

1. `src/tools/mixedLearningSessionPolicy.js`
   - Computes the shared target/action decision from canonical target evidence and the eligible mixed candidate pool.
   - Applies candidate-specific weighted factors: explicit learner selection, unfinished-work obligation, due status, matching repair, low-confidence verification and application-evidence coverage.
   - Does not spread a target-level due/selection/repair signal indiscriminately to every linked candidate. The factor only contributes to an action that actually matches that signal.
   - If one item links to multiple targets, it is represented once in the schedule and uses its strongest matching target/action decision; duplicate links do not stack its score.
   - Mapped candidates are ordered by action-specific shared priority, then action-fit rank, then their activity-native score and deterministic tie-breaks.
   - Unmapped candidates remain eligible. Their explicit selection/unfinished/due signals are used; when target-priority/action-fit scores tie, their neutral native fit rank lets the existing activity-native score resolve the tie rather than automatically putting every unmapped item last.
   - No invented target links; no change to Memory SRS or source-native evidence.

2. `src/tools/microSessionPolicy.js`
   - Preserves the resolver's `decisionOrder` when candidate scores tie. Without this, the allocator could silently sort by due date/ID and undo the resolver's chosen fit/native tie-break.

3. `src/tools/schedulerTool.js`
   - Persists the operational target-priority decision and policy version in saved Scheduler planning context.
   - Displays shared priority for target-aware decisions and retains the legacy relative-priority wording when no target decision exists.
   - Per-item decision inputs and selection rationale travel with the scheduled/deferred session item.

4. Tests
   - `tests/mixedLearningSessionPolicy.mjs`: target-aware order controls the real mixed plan; exact due-action scoping; one item linked to multiple targets is scheduled only once; lifecycle obligations use their matching action; unmapped candidates retain native order on a true shared-score/fit tie.
   - `tests/microSessionPolicy.mjs`: allocator preserves the upstream decision order when scores tie.
   - `tests/mixedLearningPriorityScenarioMatrix.mjs`: version-1 integration matrix runs the operational resolver through `buildMixedLearningSessionPlan()`, combines unfinished/selected/due/application-gap/retrieval-repair candidates in one plan, checks exact per-action factors and scheduled order, and compares a second same-candidate case with the preserved activity-native baseline. It intentionally tests only supported signals; scope/breadth/deadline/capacity axes remain open.
   - The existing `tests/run.mjs` already includes both test suites.

5. Documentation
   - `docs/LEARNING-ALLOCATION-ARCHITECTURE.md` now records version-2 operational ordering and the candidate-level rules.
   - `docs/TEMP-ADAPTIVE-LEARNING-IMPLEMENTATION-ROADMAP.md` now marks the branch integration accurately and retains broader evaluation as unfinished.
   - `docs/SCHEDULER-ROLLING-HORIZON-DESIGN.md` remains the detailed contract for the later rolling-horizon Scheduler; this slice does not pretend to implement task placement or a rolling plan.

## Verification status

- Frontend workflow `49866899867` on code head `19594a8c1b0771f96b6abb2447a08aeb0314858f`: **passed**. The harness reported **1,059 assertions passed, 0 failed**. Browser acceptance passed authenticated startup, exam attempt/session completion, audit export, question capture, mixed Memory/Exam preview, Scheduler decision-history export, mixed micro-session completion, future-obligation re-entry/retirement, account isolation and Learning Targets behavior.
- Qt Linux package workflow `49866927842` on code head `85377d3482014899908e470d8de08cd665943d68`: **passed** for Ubuntu 24.04 and 26.04.
- Frontend workflow `49866927878` on code head `85377d3482014899908e470d8de08cd665943d68`: was **in progress** when this handoff was prepared. It includes the additional allocator tie-break assertion. Re-check its final result before treating the latest code/test head as verified.
- An earlier frontend run `49866511043` failed because the browser test expected the old text label `Relative priority` for a legacy plan with no target links. The UI now retains that label for the no-target fallback; the subsequent frontend run `49866899867` passed. This was a compatibility/display regression, not a failed priority-policy assertion.

## What this does and does not deliver

**Delivered on the unmerged branch:** the shared target/action resolver controls candidate order in the mixed-session plan. Candidate-level factor scope, multi-target de-duplication, allocator tie-break preservation, per-item explanation, and saved decision provenance are covered by code and tests.

**Not yet validated or delivered:** the weights and thresholds are provisional engineering settings, not calibrated learning-science constants. The present policy still lacks the expanded matrix for topic breadth, taught/covered scope, prerequisites, deadline interactions, long histories, changing availability/capacity and ablations against simpler baselines. No claim of improved learner outcomes is justified.

The daily workload envelope's formula has not been changed in this slice. Full diminishing-return/recovery validation and the essential/recommended/stretch policy remain incomplete. The dedicated rolling Scheduler still lacks actual task placement, fixed-event/availability modelling, typed prerequisite contracts, immutable day-plan revisions and evidence-driven replanning. Experimental retention prediction remains unvalidated and must not change live SRS. The paired cloud collection work is still draft-only and live cross-device round-trip remains unverified.

## Next action — keep the slice moving

1. Re-check current Qt packaging and the documentation-triggered checks after the last docs commits; the frontend code/test head `fedb19f` has already passed 1,061 assertions and browser acceptance.
2. Broaden the integration matrix only as trusted inputs are defined: explicit taught/covered scope, target breadth, typed prerequisites, assessment deadlines, changing availability/capacity, longer histories and low-confidence interactions. Compare multiple baselines/ablations without presenting provisional weights as calibrated.
3. Add topic breadth, taught/covered scope, deadline and changing-capacity scenarios only where the existing model has explicit trusted inputs. Do not invent weights or infer relationships from tags.
4. Keep each scenario's expected choice, rationale, policy version and baseline result inspectable. Retain the simpler baseline and explain any disagreement; do not call the weights calibrated merely because tests pass.
5. Once this priority slice has a defensible scenario matrix and regression gate, move to the next major integrated workstream: the daily workload controller. Do not drift into cosmetic Scheduler work or unrelated low-risk polish.

**Resume from the code and the failed/passing CI evidence above, not by repeating the design discussion.**
