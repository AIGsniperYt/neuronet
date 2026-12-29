# PR #86 audit swarm — shared coordination

**Branch: `integration/learning-loop-stack` only. DO NOT TOUCH MAIN.** This is the slop branch being audited. Baseline snapshot: `main@bed2c7018a5140d1b5d33d8c926ea1018c556715`; source snapshot: `integration/learning-loop-stack@882e08759074164ba6197c502939bb0509e16f75`. Confirm live refs before final verdicts.

## How instances communicate
GitHub is the shared coordination surface. Each instance must:
1. Claim one packet below by adding `[instance label] — [packet] — IN PROGRESS` to the claims log in this file (commit to this branch).
2. Read every assigned path at the source ref and the corresponding main file where it exists. For removals, inspect the main version and prove replacement or document the loss.
3. Trace imports/callers, UI entry points, DB/schema/migration/sync contracts, desktop effects and tests as applicable.
4. Write findings to its packet file. For large files, create separate detailed reports in this folder and link them.
5. For every path state: purpose, actual behaviour, delta vs main, dependencies, user-visible effect, data impact, defects/risks, evidence, confidence, recommendation (keep/adapt/defer/reject/restore).
6. Commit to this same branch. Do not edit another packet. Update claims log to COMPLETE with report links and unresolved questions.
7. Do not change product code, merge, rebase, or push to main. Do not treat test counts as proof of product value.

Packets are mutually exclusive and collectively exhaustive: **214 unique paths** (126 added, 56 modified, 32 removed).

## persistence-sync — 3 paths
Status: COMPLETE — GPT-6-worker-2026-12-29
Report: `docs/audit/pr86/swarm-v2/persistence-sync.md`
Supplemental deep dive: `docs/audit/pr86/swarm-v2/db-persistence-detail.md` (confirmed first-sync seeding regression and legacy exam-data compatibility gap).
Unresolved: backend collection allowlist and a real main@v28 IndexedDB migration fixture need independent verification.

## scheduler-workload — 46 paths
Status: COMPLETE — GPT-6 instance (this conversation)
Report: `docs/audit/pr86/swarm-v2/scheduler-workload.md`

## assessment-errorlog — 32 paths
Status: COMPLETE — GPT-6 instance (assessment-errorlog)
Report: `docs/audit/pr86/swarm-v2/assessment-errorlog.md`

## learning-memory-topics — 53 paths
Status: COMPLETE — GPT-6 instance (learning-memory-topics)
Report: `docs/audit/pr86/swarm-v2/learning-memory-topics.md`

## tests-verification — 35 paths
Status: COMPLETE — GPT-6 instance (tests-verification)
Report: `docs/audit/pr86/swarm-v2/tests-verification.md`

## desktop-docs-release — 17 paths
Status: COMPLETE — coordinator (desktop-docs-release)
Report: `docs/audit/pr86/swarm-v2/desktop-docs-release.md`
Detailed review: `docs/audit/pr86/swarm-v2/desktop-release-detail.md`

## ui-editors-crosscut — 28 paths
Status: COMPLETE — Coordinator instance (this conversation)
Report: `docs/audit/pr86/swarm-v2/ui-editors-crosscut.md`
Detailed review: `docs/audit/pr86/swarm-v2/ui-crosscut-detail.md`; timer/session supplement: `docs/audit/pr86/swarm-v2/crosscut-timer-session-first-pass.md`

## Claims log
- Coordinator instance (this conversation) — `ui-editors-crosscut` — COMPLETE.
- Coordinator instance (this conversation) — `desktop-docs-release` — COMPLETE. Detailed report: `desktop-release-detail.md`. Reports: `ui-editors-crosscut.md`, `ui-crosscut-detail.md`, `crosscut-timer-session-first-pass.md`.
- GPT-6-worker-2026-12-29 — `persistence-sync` — COMPLETE. Report: `docs/audit/pr86/swarm-v2/persistence-sync.md`; detailed DB findings: `docs/audit/pr86/swarm-v2/db-persistence-detail.md`. Deep-dive commit: `db4f772414a864a2f8ec685a781719b612ab920d`; claim commit: `3cfe7b036f81f510eb84520f02d8b22290bc6560`.
- GPT-6 instance (this conversation) — `scheduler-workload` — COMPLETE. Report: `docs/audit/pr86/swarm-v2/scheduler-workload.md`. Final report commit: `430e2d31ea9f16b237503e4508faca84d996a197`.
- GPT-6 instance (assessment-errorlog) — `assessment-errorlog` — COMPLETE. Report committed; unresolved: old custom-test and manual Error Log parity, question/error-log migration, Qt/browser host wiring.
- GPT-6 instance (learning-memory-topics) — `learning-memory-topics` — COMPLETE. Report: `docs/audit/pr86/swarm-v2/learning-memory-topics.md`. Main finding: branch removes task/exam/Memory/custom-test topic-maintenance attribution; preserve the learning evidence/session/retention work only as deferred, validated research.
- GPT-6 instance (tests-verification) — `tests-verification` — COMPLETE. Report: `docs/audit/pr86/swarm-v2/tests-verification.md`. Main finding: deleted legacy regression suites leave gaps in deck storage, Error Log storage, editor whitespace, task subtask import and Tracker progress; fresh DB tests do not prove real upgrade safety.

## Final gates
- [x] All 214 product paths individually accounted for (126 added, 56 modified, 32 removed).
- [x] Main-vs-slop capability matrix — see `docs/audit/pr86/FINAL-DISTILLATION.md`.
- [x] Every removed feature mapped to replacement or loss in packet ledgers.
- [ ] Data, sync/backend, desktop and release boundaries reconciled.
- [ ] Independent second-pass review of critical findings.
- [x] Final distilled recommendations committed: `docs/audit/pr86/FINAL-DISTILLATION.md`.
- [ ] Only after delivery to user may the slop branch be considered for deletion.

## Independent coordination check — 2026-12-29
- Packet status fields need reconciliation before the final gate: README currently marks `scheduler-workload` COMPLETE while its report header says IN PROGRESS; README marks `learning-memory-topics` IN PROGRESS while its report header says UNCLAIMED; README marks `ui-editors-crosscut` IN PROGRESS while its report header says UNCLAIMED. `tests-verification` and `desktop-docs-release` remain UNCLAIMED in the README. Do not infer completion from claims-log entries alone; each packet owner should reconcile the report header and per-path ledger.
- The persistence packet is independently confirmed COMPLETE. Its detailed report already records the high-severity `queueSyncSnapshot()` first-sync omission and the legacy exam-paper/attempt migration gap; no duplicate report is needed.


## Second-pass reconciliation — 2026-12-29
- The earlier independent-coordination-check note above is superseded by the current packet statuses: all seven packets are now marked COMPLETE in this README, and the scheduler, learning-memory-topics and tests-verification report headers have been reconciled.
- The live integration branch was rechecked at `9be77e5776a6fe2a27973f40d98d6c53eafb8b4b`; current main remains `bed2c7018a5140d1b5d33d8c926ea1018c556715`. Direct tree comparison shows 214 product paths differ; the 22 paths changed since source snapshot `882e08759074164ba6197c502939bb0509e16f75` are audit documentation only, with no product-code drift.
- Cross-packet second-pass synthesis: `docs/audit/pr86/swarm-v2/second-pass-critical-findings.md` (commit `bd77576db2847ecd427999f6087841660aedea4a`). This is a synthesis by an existing auditor, not the independent second-review sign-off; keep that gate open until another reviewer checks the critical migration and capability-loss claims.


## Final CI / scope verification — 2026-12-29
- Current product scope remains 214 paths: 126 added, 56 modified, 32 removed. The live branch has 22 audit-document additions since the product source snapshot; these are not product scope.
- Frontend workflow run `52575262741` on source snapshot `882e087` failed at one stale onboarding assertion (1,308 pass / 1 fail); browser and IndexedDB steps were skipped. `tests/onboarding.mjs` expects Timer to be omitted even though Timer is in the declared starter list. Correct test expectation/fixture and rerun.
- Qt package workflow run `52575262721` on the same source snapshot passed on Ubuntu 24.04 and 26.04; this is build/smoke verification, not APT/release publication.
- Final distillation: `docs/audit/pr86/FINAL-DISTILLATION.md` (commit `0fcd303d0c0841086ee232da19db3c5959bfda73`).
- Still unresolved: backend collection allowlist; populated main@v28 migration fixture; independent second-review sign-off. No product code changed during this audit. Main was not modified.
