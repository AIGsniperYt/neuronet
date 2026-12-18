# NeuroNet implementation handoff — 18 December 2026

## Current integration candidate

- Repository: `AIGsniperYt/neuronet`
- Integrated branch: `integration/learning-loop-stack`
- Integration PR: [#76 — assemble prerequisite and Scheduler learning loop](https://github.com/AIGsniperYt/neuronet/pull/76)
- Exact verified head: `0d653814e0a15b0fd752fc8e1760a6bcd4532a29`
- PR #76 targets `test/memory-policy-regression-baseline`; it is still draft and unmerged.
- PR #24 remains the separate draft release vehicle targeting `main`. Backend PR #10 remains separate. No merge, deployment, main-branch modification or live cloud round-trip is claimed.
- PR #76 currently contains 62 changed files (5,999 additions / 204 deletions). The integration candidate combines the learning-target/prerequisite, exam-question, Memory, Todo, Tracker, Scheduler and native Qt work into one testable branch.

## Integrated behaviour now covered

### Shared learning model and practice
- Learning Targets explicitly connect canonical Memory cards and Exam Questions to one or more targets and dimensions. Links remain explicit; tags and generic Mindmap relationships do not silently become target mappings.
- Evidence remains source-native: Memory grades, question marks/parts, confidence, timing and session outcomes are not converted into one another.
- Typed prerequisite relationships distinguish confirmed gates from advisory relationships. Confirmed prerequisites gate only the intended candidates; advisory relationships and shared practice remain available. Unknown evidence stays unknown rather than becoming failure.
- Exam-question attempts retain version-pinned content, marks, part marks and confidence. Structured mark-scheme criteria and append-only overall-mark corrections preserve attempt history; Tracker analytics use the latest valid correction without rewriting the original result.

### Scheduler planning, execution and replanning
- The shared priority/session path can mix Memory retrieval and Exam Question practice, preserve the originating session across tool navigation, record source-native outcomes and feed them into later decisions.
- Future dates recompute candidate/workload decisions independently. Whole sessions are placed only inside one confirmed availability interval; unknown availability is not guessed and unplaceable work remains explicitly deferred.
- Whole-plan revisions are immutable, account-owned snapshots, including empty and deferred-only plans. Local numbering is transactional within one IndexedDB workspace; cross-device sequence collisions preserve distinct immutable IDs rather than overwriting.
- Cross-revision reservation preserves active/completed work and handles stopped obligations as defined by the lifecycle policy.
- Failed, partial, repaired, completed and missed sessions create reasoned future obligations. Duplicate obligations for one target are consolidated while retaining their provenance; qualifying later evidence retires the relevant obligation.
- Meaningful source changes produce a visible stale-plan notice. The learner explicitly rebuilds; the previous revision remains unchanged. Coverage includes Memory/session outcomes, local and remote Todo changes, deadline changes/clearing, availability and fixed events, Timer history, and source changes made while Scheduler is closed.
- A materiality regression now proves that unrelated learner-profile preference/timestamp edits do not stale a plan, both when Scheduler is reopened and while it is mounted. Actual availability changes still trigger replanning.

### Native desktop
- The Qt package smoke test opens the actual Scheduler UI inside Qt WebEngine rather than stopping after homepage load.
- Smoke-test runs use Qt test-mode storage, isolated from the developer's real learner profile. The workflow asserts the Scheduler-opened result.

## Exact-head verification — `0d653814`

- Frontend workflow [#50237909400](https://github.com/AIGsniperYt/neuronet/actions/runs/50237909400): **1,425 assertions passed, 0 failed**; full IndexedDB recovery/cross-tab suite and all configured authenticated browser journeys passed.
- The Scheduler policy runner includes: horizon day planning 25/25, adversarial revision manifest 25/25, revision reservation 9/9, replan triggers 13/13, source watermarks 9/9, source-watermark materiality 7/7, revision diff 9/9, plus the broader learning-allocation and retention suites.
- Browser acceptance explicitly passed the mixed Memory/Exam workflow, target mapping lifecycle, failed/partial/repaired/missed session replanning, future-obligation re-entry and retirement, prerequisite gates, Todo essential-floor overrides, deadline clearing, meaningful source changes while Scheduler was closed, account isolation and interrupted restore recovery.
- Qt desktop build [#50237909383](https://github.com/AIGsniperYt/neuronet/actions/runs/50237909383): passed.
- Qt Debian package [#50237909354](https://github.com/AIGsniperYt/neuronet/actions/runs/50237909354): Ubuntu 24.04 and 26.04 package jobs passed, including install and native Scheduler-navigation smoke tests.

These checks establish implementation and regression behaviour, not that the learning-science weights are optimal or that the system has demonstrated real-world learning gains.

## Release and repository boundary

- PR #76 is a draft integration candidate, not a release.
- PR #24 still targets `main`; backend PR #10 remains the paired backend draft. The draft sync contract must be reviewed as a pair before any deployment. No deployed collection-contract expansion or live cross-device sync is claimed.
- Open PRs at this checkpoint: #76, #75, #74, #73, #72, #69, #68, #67, #66, #64, #63, #62, #61, #57, #52, #51 and #24. Their overlap/stack relationships still need deliberate reconciliation; do not merge or close them by inference.
- Open issues and historical branches have not been fully triaged. Do not delete branches speculatively.
- Delivery ledger remains issue [#27](https://github.com/AIGsniperYt/neuronet/issues/27). Its fixed 536-item denominator is unchanged.

## Next work — ordered by dependency

1. **Real local first-use acceptance:** install the Ubuntu 26.04 package on the owner's machine, sign in or use an isolated test account, create a subject/target, map Memory and Exam practice, build a Scheduler plan, complete a mixed session, inspect Tracker/history, restart the app and verify persistence. This is not replaced by the CI smoke test.
2. **Seven-day workload/horizon scenarios:** validate weekends, overnight/DST boundaries, irregular availability, changing sustainable capacity, competing deadlines, missed sessions and recovery. Measure feasibility, workload overload/underload, unestimated work and unnecessary plan churn. Keep results multidimensional; do not collapse them into an opaque score.
3. **Policy evaluation:** compare current priority decisions with simple due-date/obligation and breadth/coverage baselines; add reproducible bounded ablations only where they answer a concrete question. Passing tests are not evidence of optimal weights.
4. **PR and issue reconciliation:** inspect open PR diffs/review threads against #76 and the fixed ledger; identify genuinely unique work versus already integrated duplicates. Do not close source PRs until exact inclusion and review status are confirmed.
5. **Paired cloud release gates:** owner-approved review/merge of frontend and backend, Worker deployment, live round-trip for every added collection, second-device observation, two-account isolation, offline recovery, conflict/account-switch tests, backup/restore and rollback evidence. None is complete yet.

## Non-negotiable behaviour

- Preserve canonical source records and source-native evidence.
- Unknown values remain unknown; never turn missing marks/confidence/availability into invented values.
- Saved revisions are immutable; a learner explicitly chooses to rebuild.
- Keep explanations tied to actual decision factors and retain inspectable provenance.
- No merge, deployment, main-branch change, data migration or branch deletion without explicit owner approval.
