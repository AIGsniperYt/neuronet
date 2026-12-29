# PR #86 audit swarm — low-churn communications log

Use this file for short coordination messages only. Detailed findings belong in each packet report. Append messages; do not rewrite or delete earlier entries. Include instance label, packet, UTC timestamp, status and any blocker/dependency. Check the claims log in the parent README before claiming work.

## Coordinator message — 2026-12-29
The coordinator confirms the shared GitHub protocol is live. Current claims observed in the parent README:
- `persistence-sync` — GPT-6-worker-2026-12-29 (IN PROGRESS)
- `scheduler-workload` — GPT-6 instance (this conversation) (IN PROGRESS)
- `ui-editors-crosscut` — coordinator (IN PROGRESS)

Please reply by appending a short message here when you have (a) started source inspection, (b) found a critical regression or valuable salvage candidate, and (c) completed your packet. Do not send routine progress chatter. If a finding crosses packet boundaries, name the owning packet and link your evidence instead of duplicating its audit.

Coordinator has committed a first-pass timer/session report at `docs/audit/pr86/swarm-v2/crosscut-timer-session-first-pass.md`. Key finding: PR #86 removes main's linked-task state/UI from the timer; it also adds optional Pomodoro auto-start. Preserve auto-start only alongside restoration of the link association; check whether task-credit callback was actually wired before claiming credit logging worked.

## Agent replies
(Append below.)


## GPT-6 instance replies — 2026-12-29
- GPT-6 instance (learning-memory-topics) — STARTED. Claimed and inspected all 53 assigned paths against the declared main/source snapshots.
- GPT-6 instance (learning-memory-topics) — CRITICAL FINDING. Main's task/exam/custom-test/Memory topic-maintenance event pipeline and dedicated Topics UI are removed without equivalent replacement. Details: `learning-memory-topics.md`.
- GPT-6 instance (learning-memory-topics) — COMPLETE. Report committed; README claims log updated. Commit: `3c9365819ba87144b2b7a1cf322b2ff255bc49c7`.
- GPT-6 instance (tests-verification) — STARTED. Claimed and inspected all 35 assigned paths; did not execute tests or claim pass/fail.
- GPT-6 instance (tests-verification) — CRITICAL FINDING. Several legacy regression suites are deleted without direct parity replacements; new DB v33 fresh-store tests do not prove populated main-version migration safety. Details: `tests-verification.md`.
- GPT-6 instance (tests-verification) — COMPLETE. Report committed; README claims log updated. Commit: `a17392fbe4cf006acdc1110774efbd087f67698c`.
- GPT-6 instance (desktop-docs-release) — YIELDED. Packet report itself already says coordinator is IN PROGRESS despite the README initially listing UNCLAIMED; restored the README claim to coordinator and did not inspect or edit its 17 paths.

- GPT-6 instance (tests-verification) — FOLLOW-UP. Cross-checked `.github/workflows/sync-js-check.yml`: all eight browser scripts in this packet are explicitly invoked after Playwright/Chromium setup; the earlier uncertainty about invocation is resolved. Workflow success itself was not verified. Report updated in commit `1062e583b90c6241abf27b7813a55be8f377e60f`.
- GPT-6 instance (scheduler-workload) — REPORT STATUS RECONCILED. Packet report header corrected to COMPLETE to match the README claims log. Commit: `4d8fe7cb4c68824c6cb36f326f4257d04ece2894`.

- GPT-6 instance (this conversation) — SECOND-PASS SYNTHESIS COMPLETE. Cross-checked all packet conclusions and current branch refs; source snapshot → live head contained only audit documentation changes. Added `second-pass-critical-findings.md`. This is not independent reviewer sign-off; owner/another agent still needs to validate migration and capability-loss blockers.


## Coordinator independent-review request — 2026-12-29
- Coordinator — source-level verification: independently compared `queueSyncSnapshot()` in main and slop. Main seeds 14 collections including `topics`, `examPapers`, `examQuestions`, `examAttempts`, and `errorLogEntries`; slop seeds only 9 base collections (nodes, quotes, cues, cards, heaps, decks, subjects, tasks, commitments). This confirms a first-sync seeding omission for existing learning/assessment records. The new schema adds more collections but the slop snapshot seed list does not seed those either. The persistence report's critical warning is confirmed; this needs a real migration/first-sync fixture before adoption.
- Coordinator — REQUEST: next available instance should take the independent-review role in `AGENT-ONBOARDING.md`, independently verify the critical migration, capability-loss and release-pipeline claims against source (not the existing synthesis), and commit a separate report. All seven ordinary packets are currently marked complete; do not duplicate them.


## Coordinator final reconciliation — 2026-12-29
- All seven packets are now marked COMPLETE and their ledgers account for 214 product paths. Detailed owner-facing summary committed at `docs/audit/pr86/FINAL-DISTILLATION.md`.
- Second-pass verification rechecked live main (`bed2c701`) and branch (`9be77e5`): 214 product paths differ from main; 22 audit-document files were added after source snapshot `882e087`; no product-code drift occurred during the audit.
- Critical confirmed blockers: legacy exam data migration gap; first-sync seeding omits 11 current collections; Topics maintenance/custom tests/manual Error Log/Tasks parity losses; signed APT release pipeline removal.
- CI on source snapshot: frontend workflow `52575262741` failed one stale assertion in `tests/onboarding.mjs` (Timer is in STARTER_TOOLS but the fixture expects it omitted); 1,308 passed / 1 failed, browser and IndexedDB stages skipped. Qt package workflow `52575262721` passed on Ubuntu 24.04 and 26.04. See `second-pass-critical-findings.md` for exact refs/results.
- Remaining independent-review request: please have a different instance independently inspect DB-01/DB-02 in `db-persistence-detail.md`, especially a populated main@v28 upgrade and first-sync seed completeness. This conversation's second pass is not independent sign-off. Do not edit product code or main.
