# Release 86 — complete implementation and code-footprint audit

Status: **IN PROGRESS — no release approval implied.**

Audit target: `integration/learning-loop-stack` at `0c96f9767dd252a3993d96353357dbc14da2da62` (release PR #86).
Audit baseline: `main` as recorded by PR #86. Re-check both refs before every audit pass; do not rely on stale counts in chat.

## Purpose

Create a durable, file-by-file account of the campaign: what each changed file contributes, which user-visible capability it supports, what evidence verifies it, whether it is necessary, and whether it introduces duplicated abstractions, dead code, transitional compatibility, migration baggage, or unproven complexity.

This is an evidence ledger, not a justification exercise. A file is not justified merely because tests cover it or because it was part of a merged PR. Remove or consolidate code when evidence shows it is redundant and removal is safe.

## Release snapshot (revalidate before final report)

PR #86 currently reports 1,913 commits, 145 changed files, +44,890 / -564 lines. These are PR aggregate values and may change as the release branch advances. Preserve all original commits; no squash or history rewrite.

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
