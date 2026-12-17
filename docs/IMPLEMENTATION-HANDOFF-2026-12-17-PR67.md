# NeuroNet implementation handoff — 17 December 2026

## Current worktree / PR

- Repository: `AIGsniperYt/neuronet`
- Active branch: `feature/typed-prerequisite-persistence`
- Active PR: [#67 — persist typed target prerequisites](https://github.com/AIGsniperYt/neuronet/pull/67)
- Current PR head at this handoff snapshot: `e6cde41d557d38d71d578a0cd031b5fe9bdb76cd`.
- Exact application/test code head validated by full CI: `a0167cc8e6f2a9fb853f0d3aaecc924828982e36` (the subsequent commit changed only documentation).
- Base: PR #57 branch `feature/typed-learning-prerequisites-current` at `a8b4c9282192d1c3ebe46b6a296710b08ace63ed`
- PR #67 is draft. No PR has been merged and no deployment has been made.

## Delivered in this slice

- Added IndexedDB store `learningTargetPrerequisites`, database version 27.
- Added account-local read/save/archive/delete operations.
- Writes validate canonical target endpoints, same-subject membership, explicit learner confirmation and active-graph acyclicity inside the write transaction.
- Added sync collection/outbox handling and database change events.
- Added atomic collection replacement and optional prerequisite replacement in target backup replacement.
- Prevents target deletion while any prerequisite edge, including archived history, references it.
- Added `tests/learning-target-prerequisite-storage.test.mjs`.
- Updated the five stale DB-version expectations discovered by the full IndexedDB test run.
- Updated the CI workflow to execute on this feature branch and include prerequisite syntax checks.

## Validation evidence

Owner-run on this branch before the five assertion corrections:
- `node --input-type=module --check < src/db.js`: passed.
- Targeted storage suites: 15 tests passed, 0 failed.
- `node tests/run.mjs`: 1,383 assertions passed, 0 failed.
- `node --test tests/*.test.mjs`: initially failed because five existing storage tests still asserted DB version 26 after the migration to 27. The five assertions have been updated.

GitHub Actions run for exact application/test head `a0167cc8e6f2a9fb853f0d3aaecc924828982e36`:
- Syntax check: passed.
- Zero-dependency harness: passed.
- Full IndexedDB suite: passed.
- Browser acceptance: all six configured browser journeys passed.
- Run: https://github.com/AIGsniperYt/neuronet/actions/runs/50143204956

## Cross-repository cloud-sync contract

The frontend's `learningTargetPrerequisites` outbox collection is now included in backend draft PR [#10](https://github.com/AIGsniperYt/neuronet-backend/pull/10): Worker allowlist, operation/replacement tests and release docs. Backend CI passed at `e6e9ad50640d99333ab3ab4c5abf6826ad51c1d6`. The coordinated cloud contract is 18 collections: 11 currently deployed plus 6 from frontend PR #24 and this prerequisite collection from #67. These additions are not deployed; PRs #24, #67 and backend #10 must be reviewed and released together.

## Important scope boundary

PR #67 does not yet expose prerequisite editing to learners and does not apply prerequisite gates to live Scheduler candidates. PR #57 supplies the pure model/readiness policy. The next substantive slice should connect a clear learner confirmation/editing flow to persisted edges, then integrate advisory/gate readiness into actual Scheduler candidate selection with end-to-end browser acceptance. Advisory edges must remain non-blocking; unknown evidence must not be treated as failure.

## Repository hygiene status

- Open PR queue still needs reconciliation: #24, #51, #52, #57, #61, #62, #63, #64, #66 and #67 are open at this checkpoint.
- Open issue queue still contains older product requirements and parallel-agent work items; it has not been fully triaged.
- Numerous historical/agent branches remain. They have not been deleted; the operating agreement requires owner approval before branch deletion.
- The delivery ledger remains issue #27. A dated status comment was added; the 536-item denominator was not changed.
- No parallel agent was launched from this session. Existing parallel work should be reconciled before assigning more.

## Immediate next actions

1. Confirm the exact-head GitHub Actions browser acceptance result.
2. Review and reconcile the open PR queue, including duplicate/obsolete work and review threads.
3. Triage stale issues and identify which are completed elsewhere versus genuinely open requirements.
4. Obtain owner approval for deleting confirmed obsolete branches; do not delete branches speculatively.
5. Continue the prerequisite learner workflow and Scheduler integration; do not start another disconnected policy-only slice.
