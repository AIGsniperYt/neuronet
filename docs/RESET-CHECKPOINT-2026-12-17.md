# NeuroNet reset checkpoint — 17 December 2026

**Purpose:** establish one verified restart point after the 17 December scope/process reset. This is a factual snapshot, not a new roadmap.

## Owner direction now in force

Read and follow [DEVELOPMENT-OPERATING-AGREEMENT.md](./DEVELOPMENT-OPERATING-AGREEMENT.md).

In short:
- Freeze scope and stop growing the 536-item ledger except for genuine missing requirements.
- Separate the first genuinely usable integrated release from later evaluation, cloud and optional tracks.
- Measure delivery by working end-to-end capabilities, not checkbox counts.
- Audit test overlap before adding more tests indiscriminately.
- Rebase, review and validate existing PRs rather than leaving parallel work opaque.
- Keep parallel agents on independent, bounded work; the integration lead owns shared algorithms and integration.
- Explain meaningful engineering blockers and decisions to the owner. The owner is a fellow developer and can provide design judgement/resources.
- Do the implementation; do not make the owner supervise routine progress.
- No merge, deployment, changes to `main`, force-push or branch deletion without explicit owner approval.

## Verified repository position at reset

- Repository: `AIGsniperYt/neuronet`.
- Default branch: `main`.
- `main` remains at `1f29e5b8616377085b3c3aa9dc0d9f29f3b86877` as the base recorded by the current integration PR. No merge of the integration branch has occurred.
- Main integration branch: `test/memory-policy-regression-baseline`.
- Current integration head: `119c8a87a21bc341278b3f7eef9e667b7d859187`.
- Main integration vehicle: [draft PR #24](https://github.com/AIGsniperYt/neuronet/pull/24), open, draft, unmerged.
- This reset checkpoint and operating agreement are documentation-only commits on the integration branch; they do not add application behaviour.
- Live ledger: [issue #27](https://github.com/AIGsniperYt/neuronet/issues/27) reports **235 checked / 301 unchecked / 536 total (43.8%)**. Freeze that denominator. Do not treat 536 as the first-release acceptance target.
- Historical caution: an earlier accidental test-only commit to `main` triggered GitHub Pages. It is documented in the implementation handoff. Do not rewrite or revert that history without owner approval.

## What exists today — high-level reality check

The unmerged integration branch contains substantial executable foundations: canonical Exam Question and attempt records; question selection and evidence; shared Learning Targets and explicit links; target evidence/lifecycle projections; mixed Memory/exam session allocation; resumable session manifests and obligations; Scheduler planning/revision/source-change machinery; workload and priority policies; experimental retention prediction; and the surrounding browser/model/IndexedDB tests.

This is **not yet a completed integrated learning system**. In particular, the repository's own completion definition still requires a coherent end-to-end taught-scope → shared targets/evidence → sensible priority → workload → actionable Scheduler plan → learner execution/outcomes → adaptive next decision loop, plus appropriate validation. Do not confuse the existence of modules or passing isolated suites with that integrated capability.

The exact first-release boundary is to be recovered from the existing requirements and implementation—not expanded into another design exercise. Later cloud round-trip/release, broad scientific evaluation, and optional product tracks must not silently block a useful local integrated release unless a specific dependency proves otherwise.

## Open PR inventory at reset

All of these are unmerged. Their branch state was checked against integration head `119c8a8`.

| PR | Work | State against current integration head | Reset action |
|---|---|---|---|
| #24 | Main integrated learning branch | Open, draft, unmerged; this is the current integration head | Keep as integration vehicle; do not merge without approval |
| #51 | Scheduler session-evidence watermark tests | Diverged by one integration-only commit; its single test-only commit is otherwise isolated | Rebase/refresh, rerun exact-head CI, then integrate or close as completed |
| #52 | Todo/commitment lifecycle browser acceptance | Diverged by one integration-only commit; isolated workflow + browser test | Rebase/refresh, rerun exact-head CI, then integrate or close as completed |
| #57 | Typed learning prerequisites | 16 commits behind integration; isolated policy/tests/docs, but contract and overlap need review | Rebase carefully; review against current lifecycle semantics; validate before integration |
| #61 | Historical Scheduler revision comparison | Diverged by one integration-only commit; tiny production diff | Add the requested focused legacy-watermark regression, refresh and validate |
| #62 | Retention predictor baseline benchmark | Diverged by one integration-only commit; benchmark/doc/test only | Preserve the negative result; address interval-censored evidence and report actual metrics before acceptance |
| #63 | Tracker question analytics | Diverged by one integration-only commit | Duplicate competing implementation of the same issue as #65; compare and consolidate, do not integrate both |
| #65 | Tracker question analytics | One commit ahead of current integration head; rebased directly onto `119c8a8` | Preferred current candidate for review, subject to exact-head CI and model/browser review |

### Important corrections

- PRs #63 and #65 both implement issue #58 and overlap the same Tracker UI, analytics module, browser test, docs and test-runner wiring. They are competing implementations, not two independent deliverables. #65 is based directly on the current integration head and its author comment reports exact-head CI running; #63 is stale. Compare their actual behaviour and validation, select one, and preserve the other branch until owner approval for cleanup.
- The current PR #10 is a **merged Qt account-choice dialog** PR, not the old backend companion described in earlier handoff text. That old PR #10 reference is stale and must not be used as evidence of current backend readiness. Locate the actual backend branch/PR only if cloud work becomes a first-release dependency.
- #51 and #52 previously had passing CI on the older `110bfdc` base. That is useful evidence, but it is not exact-head validation against the current integration head.
- No open PR in this inventory has been merged as part of this reset. No branch has been deleted.

## What to do with other chats/agents

The assistant cannot terminate other ChatGPT conversations or stop their external agents from this conversation. The owner can tell those chats to **stop making new commits, stop opening issues/PRs, and report their current branch, commit, PR, uncommitted work and test status**. Do not delete their branches or close their PRs during the reset. Harvest their work, then either integrate it deliberately or leave it parked. Refresh/restart chats from this checkpoint and the operating agreement so they share one source of truth.

## Restart sequence — execution, not another planning phase

1. **Pause new feature slices briefly.** No new issues/PRs or checklist additions while the existing work is reconciled.
2. **Reconcile the PR queue.** Review #51/#52/#57/#61/#62/#63/#65; refresh only the branches worth keeping; resolve the duplicate #63/#65; rerun exact-head validation. Preserve branches until the owner approves cleanup.
3. **Audit the integration branch.** Identify test duplication by contract and actual overlap; do not remove tests merely to reduce LOC. Record only concrete redundant cases and their replacement coverage.
4. **Establish the first usable integrated path.** Use existing architecture/requirements to identify the smallest end-to-end learning loop currently missing. Do not create another 500-item plan. The next substantive implementation slice must deliver a visible, working capability through the real application path.
5. **Resume parallelism only where independent.** Agents take isolated tasks with exact acceptance criteria; the integrator owns shared production policies, integration and end-to-end validation.
6. **Report capability-level progress.** For each slice: what a learner can now do that they could not do before; what exact commit was tested; what remains; and any owner decision needed.

## Immediate next action

Start with PR reconciliation and a compact audit of the current integrated user journey. Then select the highest-leverage missing end-to-end capability and implement it. Do not spend the next session re-explaining the roadmap or increasing the checkbox denominator.

**Reset principle:** the project is not being restarted from scratch. Preserve the real work already done, stop the process drift, make the current state legible, and continue from the verified integration head.
