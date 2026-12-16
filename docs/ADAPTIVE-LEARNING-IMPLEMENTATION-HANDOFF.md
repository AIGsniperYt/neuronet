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

- **Latest verified code/test head:** `a020ca55e5da9e2eefef0c87762786ec3d530736`.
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
   - `tests/mixedLearningPriorityAblation.mjs`: isolates the learner-selection weight in the actual mixed planner, demonstrates the order change with the default factor, then disables only that factor and verifies a return to the activity-native baseline without deleting the recorded selection fact.
   - `tests/mixedLearningPriorityAblation.mjs`: compares the same real mixed plan with the normal learner-selection weight and with that single weight set to zero. It proves the signal changes order when enabled, remains visible as an observed fact when disabled, and that disabling it returns the plan to its native-priority baseline.
   - The existing `tests/run.mjs` already includes both test suites.

5. Documentation
   - `docs/LEARNING-ALLOCATION-ARCHITECTURE.md` now records version-2 operational ordering and the candidate-level rules.
   - `docs/TEMP-ADAPTIVE-LEARNING-IMPLEMENTATION-ROADMAP.md` now marks the branch integration accurately and retains broader evaluation as unfinished.
   - `docs/SCHEDULER-ROLLING-HORIZON-DESIGN.md` remains the detailed contract for the later rolling-horizon Scheduler; this slice does not pretend to implement task placement or a rolling plan.

## Verification status

All checks below ran against the same implementation/test commit, `dc1e1ad7311bd4793dff5ea4a6674e0d55978753`.

- **Frontend workflow #845 / run `49873044941`: passed.** The zero-dependency harness reported **1,068 assertions passed, 0 failed**. The operational integration matrix reported **2 scenarios passed, 0 failed**; the new weight-ablation suite reported **3 scenarios passed, 0 failed**. IndexedDB recovery/cross-tab tests passed, and both authenticated real-browser acceptance steps passed: account lifecycle and Learning Targets mapping.
- **Qt Linux package workflow #621 / run `49873044918`: passed.** Debian packages built and validated on Ubuntu 24.04 and Ubuntu 26.04.
- **Integration matrix:** `tests/mixedLearningPriorityScenarioMatrix.mjs` exercises the actual `buildMixedLearningSessionPlan()` path. It combines five action-specific priority signals, checks a future-dated item receives no due boost, keeps an unmapped item eligible, and compares a real plan order with its same-candidate activity-native baseline.
- **Weight ablation:** `tests/mixedLearningPriorityAblation.mjs` holds the candidates, target links and action fits constant while changing only the learner-selection weight. With the normal weight, the selected item wins despite a lower native score. With that factor set to zero, the score tie returns the actual plan to the native baseline, while the recorded learner-selection fact remains true with zero contribution.
- **What this proves:** deterministic integration and a controlled software ablation for one factor. It does not prove that the factor weights are educationally optimal or that this policy improves real learning outcomes.
- **Branch/release state:** PR #24 remains open and draft, based on unchanged `main`. No merge or deployment is claimed.

## What this does and does not deliver

**Delivered on the unmerged branch:** the shared target/action resolver controls candidate order in the mixed-session plan. Candidate-level factor scope, multi-target de-duplication, allocator tie-break preservation, per-item explanation, and saved decision provenance are covered by code and tests.

**Not yet validated or delivered:** the weights and thresholds are provisional engineering settings, not calibrated learning-science constants. The present policy still lacks the expanded matrix for topic breadth, taught/covered scope, prerequisites, deadline interactions, long histories, changing availability/capacity and ablations against simpler baselines. No claim of improved learner outcomes is justified.

The daily workload envelope's formula has not been changed in this slice. Full diminishing-return/recovery validation and the essential/recommended/stretch policy remain incomplete. The dedicated rolling Scheduler still lacks actual task placement, fixed-event/availability modelling, typed prerequisite contracts, immutable day-plan revisions and evidence-driven replanning. Experimental retention prediction remains unvalidated and must not change live SRS. The paired cloud collection work is still draft-only and live cross-device round-trip remains unverified.

## Next action — keep the slice moving

1. Do not expand the priority model using guessed inputs. First define and implement explicit data contracts for taught/covered scope, target breadth, typed prerequisites, deadlines and capacity interactions.
2. Extend the versioned integration matrix only when each signal has a trustworthy source and a clear meaning. Include longer and changing histories where those contracts exist.
3. Add broader comparisons against a simpler baseline and controlled factor ablations; preserve each scenario's expected choice, rationale, policy version and disagreement explanation.
4. Once the expanded priority gate is defensible, move to the next major integrated workstream: the daily workload controller. Avoid cosmetic Scheduler work or unrelated low-risk polish.

**Resume from this verified code/test head and its CI evidence, not by repeating the design discussion.**
