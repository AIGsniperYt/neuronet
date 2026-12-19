# Adaptive learning implementation handoff

**Last updated:** 18 December 2026 — integrated Scheduler/learning-loop candidate verified through 1,477 assertions, browser acceptance and Qt packaging
**Repository:** `AIGsniperYt/neuronet`
**Working branch:** `integration/learning-loop-stack`
**Integration vehicle:** draft PR [#76](https://github.com/AIGsniperYt/neuronet/pull/76), stacked directly on the exact current head of PR #24
**Frontend release vehicle:** draft PR [#24](https://github.com/AIGsniperYt/neuronet/pull/24)
**Companion backend:** draft PR [#10](https://github.com/AIGsniperYt/neuronet-backend/pull/10)
**Live delivery ledger:** [issue #27](https://github.com/AIGsniperYt/neuronet/issues/27) — exhaustive atomic checklist and progress record
**Safety boundary:** do not merge, deploy, alter `main`, or migrate user data without explicit owner approval.

This file is the active session handoff. The older dated checkpoints below are historical records; use the current checkpoint here and the live ledger for present status. Update this file after each substantial implementation slice and keep application/test, documentation and PR heads distinct.

## Current checkpoint — integrated Scheduler and adaptive learning stack

**Checkpoint date:** 18 December 2026.

- **Current integration branch head:** `8c7df9fd8203d63df009d98d5450ce5f0f9af310` (benchmark/test-only follow-up; no production code changed). Latest verified application/test head: `8c7df9fd8203d63df009d98d5450ce5f0f9af310`.
- **Branch relationship:** PR #76 targets PR #24's exact head `c12d99a1b26c424e8070257f31d35c3ce3a5ae1a`; comparison is **242 commits ahead, 0 behind**. PR #24 itself remains open/draft. No rebase or merge has been performed.
- **Latest exact-head verification:** frontend/browser workflow [#50334289992](https://github.com/AIGsniperYt/neuronet/actions/runs/50334289992) on the latest test head passed **1,483 assertions, 0 failures**, IndexedDB recovery/cross-tab tests and all configured browser journeys. Qt build [#50328574909](https://github.com/AIGsniperYt/neuronet/actions/runs/50328574909) passed. Qt package workflow [#50328574951](https://github.com/AIGsniperYt/neuronet/actions/runs/50328574951) built, installed and smoke-tested packages on Ubuntu 24.04 and 26.04, including Scheduler navigation.
- **Integrated capabilities represented in this candidate:** explicit Learning Targets and practice mappings; typed, learner-confirmed prerequisites and Scheduler gates; mixed Memory/Exam finite sessions; first-pass and repair outcomes; future-obligation re-entry/retirement; shared target/action priority; daily workload bands and readiness; rolling-horizon planning, immutable revisions and source-watermark-triggered replanning; Todo and recurring-commitment lifecycle handling; assessment calendar and target mapping; structured mark-scheme criteria and marking corrections; read-only Tracker exam analytics; Scheduler-to-activity return and exact target scoping.
- **Retention integration:** Memory retrieval forecasts/evaluations are stored in append-only LearningSession events, calibration is replayed in observation chronology, and the reconstructed target-local multiplier reaches Memory candidate priority. The regression verifies the forecast and priority change while live Memory SRS dates remain untouched.
- **Retention limitation:** the experimental exponential predictor still underperforms fixed three-day and empirical pooled baselines on the current synthetic rolling-origin benchmark (Brier and MAE). Treat it as provisional research/decision-trace input, not a validated personal predictor. Do not alter live SRS intervals until richer time-ordered evidence and baseline comparisons justify it.
- **Remaining high-value work:** broaden integrated learner/workload scenario evaluation and policy ablations; improve/validate the retention model; complete official assessment timetable ingestion; complete owner-operated first-use/persistence/restart acceptance on the owner's Kubuntu 26.04 machine; and, only after coordinated owner-approved release, verify live Worker round-trips, cross-device sync and account isolation.
- **Release boundary:** PR #76, PR #24 and backend PR #10 remain drafts/unmerged. No deployment, main-branch change, live cloud round-trip or data migration is claimed.

**Next implementation focus:** test model robustness under non-exponential, changing and mixed learner patterns; compare survival curves and empirical baselines across broader chronological scenarios; and expand integrated learner/workload evaluation. The predictor remains out of live SRS.

## Latest checkpoint — trusted Todo deadline edits trigger immutable replanning

**Checkpoint date:** 17 December 2026.

- **Application/test head:** `a3a62284ad960ef68036b7c0705bd38a72996e92` on `test/memory-policy-regression-baseline`. The branch/PR head now also includes documentation-only reconciliation of this handoff, the learning-allocation architecture, rolling-horizon design, test README and live issue #27 ledger; no application/test code changed after the tested application head. Frontend PR #24 remains open/draft/unmerged.
- **Trusted deadline browser acceptance:** `tests/browser/scheduler_source_watermark.py` edits the due date of an existing canonical Todo while Scheduler is open. The task's ID and count remain stable; the due-date metadata fingerprint changes; Scheduler shows **“A Todo task, checklist or deadline changed.”**; and only an explicit rebuild appends a new revision. The prior immutable revision and its task fingerprint remain unchanged.
- **Adjacent source acceptance now covered in the same browser flow:** Todo creation while Scheduler is closed; remote Todo sync while open; Timer cross-tab history; unrelated learner-profile preferences ignored; weekly availability window changes; confirmed fixed-event add/reschedule/removal; and the trusted due-date edit above. The account-lifecycle script separately verifies a real session stop and successful Memory evidence each trigger their own reasoned prompt/rebuild.
- **Exact-head verification:** frontend workflow [#50004149857](https://github.com/AIGsniperYt/neuronet/actions/runs/50004149857) passed at application/test head `a3a62284ad960ef68036b7c0705bd38a72996e92`: **1,356 assertions, 0 failures**; IndexedDB **94/94**; horizon matrix **5/5**; manifest adversarial **25/25**; revision reservation **9/9**; replan trigger **13/13**; source watermark **8/8**; all six authenticated browser scripts passed. Qt workflow [#50004149959](https://github.com/AIGsniperYt/neuronet/actions/runs/50004149959) passed Debian package builds on Ubuntu 24.04 and 26.04.
- **Agent test packets #45/#46:** manually integrated on the feature branch, test-only and without merging their stale branches. Packet #45 / PR #47 added the real-API horizon scenario matrix (5/5); packet #46 / PR #48 added browser revision-history coverage and CI wiring. Both PRs and issues were closed as completed through integration elsewhere, not as rejected work.
- **Current branch-head CI recheck:** frontend workflow [#50004508764](https://github.com/AIGsniperYt/neuronet/actions/runs/50004508764) passed on PR head 160e92cc186556875d0c482929c908f9f5e2b0ac: **1,356 assertions, 0 failures**, IndexedDB **94/94**, horizon matrix **5/5**, manifest adversarial **25/25**, revision reservation **9/9**, replan trigger **13/13**, source watermark **8/8**, and all six authenticated browser scripts passed (account lifecycle, Learning Targets, Tasks checklist, Scheduler revision history, replanning and source watermarks). Qt workflow [#50004508475](https://github.com/AIGsniperYt/neuronet/actions/runs/50004508475) passed Ubuntu 24.04 and 26.04 Debian package builds on the same PR head.
- **Live ledger:** issue #27 is reconciled to this checkpoint at **234 checked / 302 unchecked / 536 total (43.7%)**. The umbrella replanning item intentionally remains open until the remaining missed/failed/repair, obligation-retirement and override cases are accepted.
- **Source-change coverage now demonstrated:** remote pull/snapshot and remote-side conflict refresh, local/off-screen Todo changes, Timer history/cross-tab updates, actual Scheduler availability changes with unrelated profile edits ignored, fixed-event add/reschedule/removal, LearningSession first-pass/stop, Memory evidence and an existing Todo due-date edit. These produce reasoned stale-plan prompts; only an explicit learner rebuild appends a new immutable revision.
- **Remaining:** trusted deadline clearing/retirement, future obligation creation and missed/failed/repaired session outcomes, learner overrides and further churn/no-op cases still need dedicated real-browser reason assertions. Keep the append-only revision contract and learner-confirmed rebuild action.

## Previous checkpoint — stopped sessions and Memory evidence produce distinct stale-plan reasons

**Checkpoint date:** 17 December 2026.

- **Application/test head:** `28306362ae4fb67aa8cea302c1094bc67fd10277` on `test/memory-policy-regression-baseline`; frontend PR #24 remains open/draft/unmerged.
- **Production event-contract correction:** `persistMemoryAttempt()` atomically writes a target projection, immutable `learningEvidence` record and learner profile. Its completion handler previously emitted only the target card/quote/analysis change, so Scheduler could see “Memory card content or review state changed” but not the separate learning-evidence signal. It now emits both source-scoped notifications after the same transaction commits: the target store event and `upsert-learning-evidence` on `learningEvidence`. Idempotent duplicate attempts remain no-ops. Exam-question attempt persistence already emits its own attempt-store event.
- **Live stop/evidence browser acceptance:** `tests/browser/account_lifecycle.py` now stops a real active Scheduler LearningSession, asserts the reasoned LearningSession-change prompt, and rebuilds explicitly so the unresolved future obligation re-enters the next plan. It then records successful Memory evidence, asserts the separate **“New Memory learning evidence was recorded.”** reason, rebuilds explicitly again, and verifies the obligation retires after evidence. This proves that both lifecycle and learning evidence reach the visible replan UI.
- **Fixed-event coverage remains:** `tests/browser/scheduler_source_watermark.py` verifies confirmed fixed-event add, reschedule and removal, each with an explicit immutable rebuild and preserved prior snapshot.
- **Exact-head verification:** frontend workflow [#50003586896](https://github.com/AIGsniperYt/neuronet/actions/runs/50003586896) passed at head `28306362ae4fb67aa8cea302c1094bc67fd10277`: **1,356 assertions, 0 failures**; IndexedDB **94/94**; horizon matrix **5/5**; manifest adversarial **25/25**; revision reservation **9/9**; replan trigger **13/13**; source watermark **8/8**; all six authenticated browser scripts passed, including stop → obligation reintroduction → Memory evidence → retirement. Qt workflow [#50003586958](https://github.com/AIGsniperYt/neuronet/actions/runs/50003586958) passed Debian packages on Ubuntu 24.04 and 26.04.
- **Remaining:** failed/repair/missed session outcomes, trusted deadline changes, obligation creation/retirement outside the tested stop/evidence path, and learner overrides still need broader reasoned replan acceptance. Keep earlier plans immutable.

## Previous checkpoint — fixed-event add, reschedule and removal all trigger immutable replanning

**Checkpoint date:** 17 December 2026.

- **Application/test head:** `7d81fdf0a021f85ced8fc99074bed6ae4e26882f` on `test/memory-policy-regression-baseline`; frontend PR #24 remains open/draft/unmerged.
- **Confirmed fixed-event browser coverage:** the Scheduler source-watermark acceptance now adds a learner-entered, confirmed fixed event tomorrow inside an explicitly permitted weekly window, then separately reschedules it and removes it. Each mutation while Scheduler is open must show the availability-change reason; each explicit rebuild must append exactly one new immutable revision, leave the prior revision/fingerprint unchanged, and clear the stale notice. The scenario therefore checks add → reschedule → remove, not just creation.
- **End-to-end session outcome coverage remains:** the account lifecycle browser script records a real first-pass outcome on an active LearningSession while Scheduler is mounted and asserts the matching stale-plan reason.
- **Exact-head verification:** frontend workflow [#50002862811](https://github.com/AIGsniperYt/neuronet/actions/runs/50002862811) passed at head `7d81fdf0a021f85ced8fc99074bed6ae4e26882f`: **1,356 assertions, 0 failures**; IndexedDB **94/94**; horizon matrix **5/5**; manifest adversarial **25/25**; revision reservation **9/9**; replan trigger **13/13**; source watermark **8/8**; all six authenticated browser scripts passed. Qt workflow [#50002862792](https://github.com/AIGsniperYt/neuronet/actions/runs/50002862792) passed Debian packages on Ubuntu 24.04 and 26.04.
- **Remaining:** stopped/missed/repaired session outcomes, trusted deadline changes, obligation creation/retirement and learner overrides still need explicit stale-prompt browser coverage. Existing future-obligation lifecycle acceptance proves re-entry/retirement in planning but does not replace dedicated replan-notice coverage. Keep the append-only revision contract.

## Previous checkpoint — confirmed fixed-event changes trigger immutable replanning

**Checkpoint date:** 17 December 2026.

- **Application/test head:** `b92ab4895a7d70eb03e2eacb3a73c183ab4215d5` on `test/memory-policy-regression-baseline`; frontend PR #24 remains open/draft/unmerged.
- **Fixed-event browser acceptance:** `tests/browser/scheduler_source_watermark.py` now adds a real learner-entered, confirmed fixed event for tomorrow inside a declared permitted weekly window. While Scheduler remains open, the learner-profile source watermark changes, the explicit rebuild notice appears, and the learner can append a new immutable revision. The test verifies the earlier revision and fingerprint remain unchanged, the new revision records the availability-change reason, and the stale notice clears after the rebuild.
- **Earlier replanning coverage remains:** mounted LearningSession first-pass outcomes; local off-screen and remote-synced Todo changes; cross-tab Timer history updates; profile preference no-churn; and recurring availability-window edits all pass in the same browser scenario set.
- **Exact-head verification:** frontend workflow [#50002394214](https://github.com/AIGsniperYt/neuronet/actions/runs/50002394214) passed at head `b92ab4895a7d70eb03e2eacb3a73c183ab4215d5`: **1,356 assertions, 0 failures**; IndexedDB recovery/storage **94/94**; horizon matrix **5/5**; manifest adversarial **25/25**; revision reservation **9/9**; replan trigger **13/13**; source watermark **8/8**; all six authenticated browser scripts passed. Qt workflow [#50002394282](https://github.com/AIGsniperYt/neuronet/actions/runs/50002394282) passed Debian package builds on Ubuntu 24.04 and 26.04.
- **Remaining:** add comparable live browser coverage for fixed-event edits/removals, stopped/missed/repaired sessions, trusted deadlines and obligation creation/retirement. Keep source watermarks redacted, replan triggers reasoned and prior revisions append-only.

## Previous checkpoint — real LearningSession outcomes trigger Scheduler replanning

**Checkpoint date:** 17 December 2026.

- **Application/test head:** `84d1a1d5c5de063b9153dabfefc785314c92a0b2` on `test/memory-policy-regression-baseline`; frontend PR #24 remains open/draft/unmerged.
- **Live session outcome coverage:** `tests/browser/account_lifecycle.py` now completes an actual Scheduler-led Memory micro-session first-pass outcome while Scheduler is mounted, then asserts the stale-plan notice appears with the reason **“A learning session changed or produced a new outcome.”** This verifies that later LearningSession lifecycle writes are not mistaken for the one-time initial session inserts that belong to the plan.
- **Exact-head verification:** frontend workflow [#50001843471](https://github.com/AIGsniperYt/neuronet/actions/runs/50001843471) passed at head `84d1a1d5c5de063b9153dabfefc785314c92a0b2`: **1,356 assertions, 0 failures**; IndexedDB recovery/storage **94/94**; horizon matrix **5/5**; manifest adversarial **25/25**; revision reservation **9/9**; replan trigger **13/13**; source watermark **8/8**; all six authenticated browser scripts passed, including live first-pass outcome → stale-plan prompt. Qt workflow [#50001843419](https://github.com/AIGsniperYt/neuronet/actions/runs/50001843419) passed Debian package builds on Ubuntu 24.04 and 26.04.
- **Remaining boundary:** continue real-browser acceptance for stopped/missed/failed sessions, fixed-event changes, trusted deadlines and creation/retirement of future obligations. Keep the immutable revision contract and explicit learner rebuild action.

## Previous checkpoint — Scheduler trigger reconciliation, Timer history and availability no-churn

**Checkpoint date:** 17 December 2026.

- **Application/test head:** `7f12555b9107bef588626b2e4ed4dbd3460363b3` on `test/memory-policy-regression-baseline`; frontend draft PR #24 remains open/draft/unmerged.
- **Timer-history observation:** Scheduler subscribes to the timer store passed from `src/main.js`. It observes finish/change/cross-tab sync notifications, compares the current normalized history with the snapshot loaded by Scheduler, and reloads source state only when history actually changed. Ordinary ticks, timer starts, labels and preference-only changes do not trigger full source refresh. The subscription is removed on Scheduler cleanup.
- **Learner-profile no-churn:** the profile watermark now fingerprints only the Scheduler-relevant availability contract: IANA time zone, weekly windows and confirmed fixed events including local times and DST disambiguation. Profile timestamps and unrelated learner preferences are excluded. A profile database event causes a watermark comparison; it does not blindly stale the plan.
- **Build reconciliation:** after an explicit rebuild commits a new immutable revision, Scheduler reloads canonical sources and reconciles queued trigger categories against the newest saved revision's source watermarks. Triggers whose source is now represented by the newly saved revision are cleared; a different source change that arrived during the build remains queued. This prevents a duplicate/late notification from leaving the just-rebuilt plan stale.
- **Browser acceptance:** `tests/browser/scheduler_source_watermark.py` now covers local off-screen Todo changes; remote Todo application through `applyRemoteSyncChanges()` while Scheduler is open; cross-tab Timer history update; unrelated profile preference changes that must not prompt; and a real weekly availability-window change that must prompt, append a new revision, preserve the earlier watermark and clear the notice once the new source snapshot is saved.
- **Test-fixture correction:** an earlier version of the availability browser test created a Monday-only window while CI was running on Thursday. The Scheduler correctly refused to plan because no declared availability remained that day. The fixture now declares a full-day window on the current Europe/London weekday. This was a test-fixture defect, not a relaxation of the Scheduler's fail-closed availability rule.
- **Exact-head verification:** frontend workflow [#50001097701](https://github.com/AIGsniperYt/neuronet/actions/runs/50001097701) passed at head `7f12555b9107bef588626b2e4ed4dbd3460363b3`: **1,356 assertions, 0 failures**; IndexedDB recovery/storage **94/94**; horizon matrix **5/5**; manifest adversarial **25/25**; revision reservation **9/9**; replan trigger **13/13**; source watermark **8/8**; all six authenticated browser scripts passed. Qt workflow [#50001097680](https://github.com/AIGsniperYt/neuronet/actions/runs/50001097680) passed Debian package builds on Ubuntu 24.04 and 26.04.
- **Release boundary / outstanding owner decision:** frontend PR #24 and backend PR #10 remain open/draft/unmerged. The previously recorded test-only commit on `main` (`4fdaccb0d757ee211da763cb3e33dea3d310c6a9`) remains untouched pending owner approval. Its Pages workflow #49997486127 ran from that push and deployed an artifact; its log said “No showcase changes,” the showcase branch was unchanged, and the accidental commit contained only the test file. No revert has been performed.

## Previous checkpoint — remote-sync-aware Scheduler replanning

**Checkpoint date:** 17 December 2026.

- **Application/test code head:** `a629a56d584c02d0b6614774434895ebfb5d5c35` on `test/memory-policy-regression-baseline`; documentation-only update advances the branch to `fdf78a2964c019808b27abf36ca98ab33460ecc8`. Frontend draft PR #24 remains open/draft/unmerged.
- **Source coverage:** every one of the 18 source-watermark categories now has a reasoned replan trigger. The policy recognises legacy typed database events with no explicit store, remote source conflict resolution, and remote aggregate refreshes. A conflict resolved in favour of the remote record carries its collection and triggers a source check; selecting the local copy does not falsely stale the plan.
- **Live remote sync:** `sync-pull-applied` and `sync-snapshot-applied` aggregate events request a reload of canonical records. Scheduler compares the refreshed sources with the latest saved watermark and displays the same explicit rebuild prompt. The remote refresh is queued safely if a plan is currently being built; Scheduler revision sync does not itself create a replan loop.
- **Browser acceptance:** `tests/browser/scheduler_source_watermark.py` now checks both (1) a local Todo changed while Scheduler is closed, noticed on reopening, and (2) a remote Todo applied through the real `applyRemoteSyncChanges()` path while Scheduler is open, noticed without a synthetic event. Both require a learner-confirmed rebuild and verify previous immutable revisions remain unchanged.
- **Exact-head verification:** frontend workflow [#49998222034](https://github.com/AIGsniperYt/neuronet/actions/runs/49998222034) passed at head `fdf78a2964c019808b27abf36ca98ab33460ecc8`: **1,354 assertions, 0 failures**; IndexedDB recovery/storage **94/94**; Scheduler horizon matrix **5/5**; manifest adversarial **25/25**; revision reservation **9/9**; replan triggers **13/13**; source watermark **6/6**; all six authenticated Playwright browser scripts passed, including local/off-screen and remote-sync stale-plan checks. Qt workflow [#49998222185](https://github.com/AIGsniperYt/neuronet/actions/runs/49998222185) passed Debian packages on Ubuntu 24.04 and 26.04.
- **Branch-routing incident — owner decision pending:** one GitHub Contents API update omitted the explicit feature-branch argument and created commit `4fdaccb0d757ee211da763cb3e33dea3d310c6a9` on `main`. That commit changes exactly one file, `tests/schedulerReplanTriggerPolicy.mjs` (211 additions); it contains tests only and no production source changes. The exact file was copied to the intended feature branch and re-verified in PR #24. The automatic Pages workflow [#49997486127](https://github.com/AIGsniperYt/neuronet/actions/runs/49997486127) ran from that main push and deployed a Pages artifact; its log states **“No showcase changes”**, so the `showcase` branch was not changed. The test file is excluded from the assembled Pages artifact. **Do not revert or rewrite `main` without explicit owner approval.** Ask the owner whether to create a revert for this one test-only commit or leave it in place.
- **Cleanup candidates:** the integrated-but-unmerged agent branches `agent/issue-45-horizon-scenario-matrix` and `agent/issue-46-scheduler-revision-browser` remain on GitHub after PRs #47/#48 were closed as completed through manual integration. Do not delete without owner approval.
- **Release boundary:** no PR was merged. Frontend PR #24 and backend PR #10 remain open/draft/unmerged. No backend deployment or live cross-device cloud round-trip is claimed.

## Previous checkpoint — horizon scenario matrix and revision-history browser acceptance

**Checkpoint date:** 17 December 2026.

- **Application/test code head:** `55080287038aa87e6ff58807f0404b7e5a133a3c` on `test/memory-policy-regression-baseline`; frontend draft PR #24 remains open/draft/unmerged.
- **Agent packets integrated manually, not merged:** PR #47 / issue #45 contributed `tests/schedulerHorizonScenarioMatrix.mjs` and its `tests/run.mjs` registration. PR #48 / issue #46 contributed `tests/browser/scheduler_revision_history.py` plus Playwright workflow wiring. Their two new test files, runner registration, py_compile and browser invocation are now on the active branch. The workflow's existing `tests/**` path filter already covers the new test files, so no redundant path entries were copied from the agent workflow.
- **Horizon matrix:** five integrated real-policy scenarios pass (**5/5**) using `buildSchedulerAvailabilitySnapshot`, `placeSchedulerSessionsInAvailability` and `buildSchedulerHorizonDayPlans`: seven-day Europe/London spring DST; seven-day autumn repeated hour with explicit 01:30 earlier-occurrence disambiguation and fail-closed ambiguity; overlapping fixed events plus multiple weekly windows; distinct unknown/blocked/known-zero availability; and a session deferred on one day but eligible on a later valid day. Global invariants cover deterministic order, unique assignment, non-overlap, confirmed-interval containment and exact durations.
- **Revision-history browser acceptance:** `tests/browser/scheduler_revision_history.py` passes. It proves empty plans create standalone immutable revisions without a fabricated session anchor; session-producing plans link persisted LearningSession IDs and revision IDs/numbers; reload retains history; a later build does not mutate the previous snapshot; backup export includes `schedulerPlanRevisions`; and another account workspace cannot see the first account's revisions.
- **Exact-head verification:** frontend workflow [#49996684849](https://github.com/AIGsniperYt/neuronet/actions/runs/49996684849) passed **1,351 assertions, 0 failures**; IndexedDB recovery/storage suite **94/94**; horizon scenario matrix **5/5**; manifest adversarial suite **25/25**; revision reservation **9/9**; replan trigger **10/10**; source watermark policy **6/6**; all six real-browser scripts passed, including revision history, mounted replanning and off-screen source watermark detection. Qt workflow [#49996684784](https://github.com/AIGsniperYt/neuronet/actions/runs/49996684784) passed Ubuntu 24.04 and 26.04 Debian package builds.
- **Storage-test correction:** manifest source-watermark canonical ordering is retained from the policy's declared source-store order; the exact-head IndexedDB test now confirms the entire snapshot survives persistence/reload without normalisation drift.
- **Release boundary:** no agent PR was merged; no production source was changed by either packet; frontend PR #24 and backend PR #10 remain draft/unmerged; `main` is unchanged; no deployment or live cross-device cloud round-trip is claimed.

## Previous checkpoint — event-driven replanning and append-only trigger provenance (in progress)

**Checkpoint date:** 17 December 2026.

- **Application/test code head:** `3edf618d3899f88ebfde18487b936886979f34b6` on `test/memory-policy-regression-baseline`; frontend draft PR #24. Exact-head frontend workflow [#49994773338](https://github.com/AIGsniperYt/neuronet/actions/runs/49994773338) passed: **1,339 assertions, 0 failures**; IndexedDB recovery/storage suite **93 tests passed**; Scheduler replan trigger policy **10/10**, revision reservation policy **9/9**, adversarial manifest **24/24**; all three existing authenticated browser suites plus the new Scheduler replanning browser scenario passed. Qt workflow [#49994773345](https://github.com/AIGsniperYt/neuronet/actions/runs/49994773345) passed Ubuntu 24.04 and 26.04 package builds.
- **Trigger classifier:** new `src/tools/schedulerReplanTriggerPolicy.js` maps learning-session lifecycle changes, Memory learning evidence/content, exam-question attempts/content, Todo/checklist/deadline edits, recurring commitments, learner availability/profile edits, subject organisation, learning targets/links, Memory cards/decks/heaps/tags, quotes and cues into source-specific, human-readable reasons. It recognises established typed events that omit `detail.store` (for example `upsert-task`) and ignores unscoped legacy refresh events rather than falsely marking every view stale. Generic Memory node writes now include `store: "nodes"` in their DB-change events.
- **Learner-facing behaviour:** while Scheduler is open, a relevant source change produces a visible stale-plan notice and an explicit **Build updated plan** action. It never silently alters an already-presented plan. Before rebuilding, Scheduler reloads canonical records and creates a new append-only revision. The new manifest stores the exact trigger source/type/reason/record IDs/time and policy version. Existing revision IDs and snapshots remain unchanged.
- **Self-trigger guard:** the first persistence event for each newly generated session is consumed once, so a plan's own initial session inserts do not immediately mark that plan stale. Later session lifecycle changes remain actionable.
- **Tests added:** `tests/schedulerReplanTriggerPolicy.mjs` covers source classification, old typed events without store metadata, remote changes, unknown/unscoped changes and one-time suppression of initial plan-session inserts. Manifest and IndexedDB storage tests validate detached trigger provenance and persistence. `tests/browser/scheduler_replanning.py` seeds a saved plan, changes a Todo, checks the stale notice, rebuilds explicitly, then checks the previous revision still exists and the new revision contains the Todo trigger. The workflow now runs this browser test.
- **Known boundary (do not mark the full checklist item complete yet):** event notifications are observed while the Scheduler view is mounted. A learner may complete/mark/change work in another tool while Scheduler is not mounted; durable stale detection on the next Scheduler opening still needs source watermarks or an equivalent comparison against the saved revision. This is the next implementation slice.
- **Release boundary:** frontend PR #24 and backend PR #10 remain open/draft/unmerged. `main` is unchanged. No deployment or live cloud round-trip is claimed.

## Previous checkpoint — cross-revision reservation and multi-device conflict preservation

**Checkpoint date:** 17 December 2026.

- **Application/test code head:** `fe50b0e0108f7e8bdcaf1ec1e8bfc9b701203ccf` on `test/memory-policy-regression-baseline` (frontend draft PR #24). Documentation commits may advance the PR head independently.
- **Storage versions:** `SCHEMA_VERSION = 16`; IndexedDB `DB_VERSION = 26`. Version 26 upgrades existing version-25 databases by replacing the unique `[seriesKey, revisionNumber]` index with a non-unique index.
- **Cross-revision reservations:** before planning, Scheduler reloads persisted LearningSessions and reserves every still-ready session, active/paused session, and completed session scheduled inside the current horizon for the exact subject/activity series. These items are excluded from fresh Memory/Exam candidate selection across today and future days. A ready session remains reserved even after its proposed slot passes because it is still startable in saved-session history. Stopped sessions release their reservation so the existing finite future-obligation path can reintroduce unfinished work. Reservations and their policy version are retained in the immutable revision manifest; Scheduler explains why earlier work was preserved.
- **Existing duplicate commitments:** if the same item was already committed in multiple earlier sessions, the planner keeps all prior records, excludes the item from new work, and displays the conflicting session IDs in the reservation snapshot rather than silently choosing one.
- **Cross-device revision sequence conflicts:** revision IDs remain authoritative. Two offline devices may create the same per-series sequence number; version 26 now permits both immutable records to sync/restore locally. The Scheduler detects duplicate sequence numbers and displays the affected revision IDs. It does not rewrite or renumber a plan already shown. Within one IndexedDB workspace, revision creation still allocates the next known number atomically in one read/write transaction; after syncing a duplicate number, the next local revision advances beyond the maximum known number.
- **Persistence and backup:** reservation provenance is normalized and detached with the manifest, stored in `schedulerPlanRevisions`, and included in existing backup/export/import and sync-outbox flows. The collection remains account-workspace isolated.
- **Verification:** frontend workflow [#49993200815](https://github.com/AIGsniperYt/neuronet/actions/runs/49993200815) passed **1,328 assertions, 0 failures**, the complete IndexedDB recovery/cross-tab test command (**92 tests passed**), the authenticated account lifecycle, Learning Targets and Todo checklist browser acceptance stages. The revision reservation policy suite passed **9/9**; manifest adversarial suite **23/23**; tests explicitly cover duplicate sequence preservation and v25→v26 index migration. Qt workflow [#49993200810](https://github.com/AIGsniperYt/neuronet/actions/runs/49993200810) passed package builds and validation on Ubuntu 24.04 and 26.04.
- **Release boundary:** frontend PR #24 and backend PR #10 remain open/draft/unmerged. `main` is unchanged. No deployment or live cross-device cloud round-trip is claimed.

### Remaining Scheduler boundary

Event/constraint-triggered replanning is still outstanding. Session completion/failure/repair/stop, missed work, availability/fixed-event changes, trusted deadline changes and learner overrides do not yet request an updated revision automatically. The next implementation slice should capture meaningful triggers, preserve the old revision, and surface a reasoned rebuild action without silently changing a plan already presented.

## Previous checkpoint — standalone Scheduler revision persistence and integrity

**Checkpoint date:** 17 December 2026.

- **Application/test code head:** `c3707620d4bc69b481130188c23a3cd315fff30c` on `test/memory-policy-regression-baseline` (frontend draft PR #24). The live PR head is checked before every integration because agents and the owner may advance the branch concurrently.
- **Schema/storage versions:** `SCHEMA_VERSION = 16`; IndexedDB `DB_VERSION = 25`.
- **Standalone revision owner:** new account-workspace IndexedDB store `schedulerPlanRevisions`. A revision is a first-class immutable plan snapshot; an empty, deferred-only, or unestimated-only plan no longer needs a fabricated LearningSession anchor.
- **Atomic local sequence allocation:** `saveSchedulerPlanRevision(seriesKey, builder)` allocates the next revision number and inserts the snapshot in one read/write IndexedDB transaction. A unique compound `[seriesKey, revisionNumber]` index is a second integrity guard. This serialises concurrent tabs/runs that share the same local IndexedDB workspace; it does not yet define cross-device simultaneous allocation/conflict semantics.
- **Store contract:** read/list, append, explicit full-backup replacement and clear APIs are implemented. An existing revision ID cannot be rewritten. Replacement rejects duplicate IDs/series numbers and queues tombstones/upserts in the same account-owned sync path.
- **Backup and sync:** export/import includes `schedulerPlanRevisions`; the store is account-workspace isolated, appears in the generic IndexedDB sync outbox and pull/replacement machinery, and has a paired Worker allowlist entry in backend draft PR #10. The intended paired draft contract is now **17 cloud-eligible collections** (11 existing + 6 feature-branch additions). The deployed `main` contract remains 11 until both drafts are reviewed, merged and deployed together.
- **Scheduler integration:** each generated plan persists its manifest to the standalone store before its session records are saved. Session contexts keep compact revision references, not the full manifest. Scheduler loads history from the store and updates its in-memory history immediately after append, including for no-session plans.
- **Manifest integrity:** required identifiers/modes/timezone and creation metadata are validated; policy versions must be positive safe integers (availability may be null); placed session items cannot also be deferred; session-assigned items cannot be unestimated; deferred and unestimated IDs are disjoint; an unplaced session may also appear in the plan-wide deferred summary; repeated unestimated IDs are rejected; slots still require valid duration, local date and confirmed availability-window containment; same-day clock overlaps are rejected; nested snapshots are detached.
- **Focused tests:** revision-manifest adversarial suite now contains 22 cases; horizon callback suite contains 25 cases; standalone IndexedDB revision-storage tests cover empty/deferred-only persistence, eight concurrent local writes, workspace isolation/outbox upsert, immutable IDs, duplicate series-number rejection and backup replacement/restore. The workflow runs `node --test tests/*.test.mjs` as well as the zero-dependency policy runner.
- **Latest CI evidence at checkpoint:** the frontend zero-dependency policy runner passed **1,318 assertions, 0 failures** on the pre-fix attempt; its authenticated browser flow then exposed the unplaced-session/deferred-summary representation mismatch, which was corrected in code head `c3707620d4bc69b481130188c23a3cd315fff30c`. The corrected frontend workflow #49990488880 was running on current PR head `886e318b344062c1e737c585aa01541839423744` when this handoff was updated; do not claim its browser acceptance is green until it completes. Qt workflow #49989739549 passed Ubuntu 24.04 and 26.04. Backend PR #10 workflow #49989600098 passed on head `4c7bbb558c8465372a179be86cbeef02ea3bf57f`.
- **Agent work:** issues #41 and #42 produced PRs #44 and #43 respectively. Their test contributions were reviewed, adapted onto the current branch, and integrated without merging stale agent branches. Both PRs and issues are closed with comments stating **completed through integration elsewhere**, not declined. PR #40 remains closed/unmerged after its original adversarial coverage was also integrated manually. Earlier PRs #36–#39 remain completed through integration.
- **PR hygiene:** only frontend draft PR #24 and companion backend draft PR #10 remain open in their respective repositories. Agent PRs #40, #43 and #44 are closed and redundant. Three agent branches are now unused candidates for owner-approved deletion: `agent/revision-manifest-adversarial-tests`, `agent/issue-41-horizon-callback-boundaries`, and `agent/issue-42-revision-manifest-boundaries`. Do not delete them without the owner's approval.
- **Release boundary:** both feature PRs remain open/draft/unmerged; `main` is unchanged. No deployment or live cloud round-trip is claimed.

### Remaining Scheduler boundaries — keep these visible

1. Cross-revision reservation is still open: a new revision must preserve and account for active/completed work in earlier revisions, without duplicating or silently displacing it.
2. Local concurrent revision allocation is protected inside one IndexedDB workspace. Cross-device simultaneous revision creation still needs an explicit conflict/sequence policy.
3. Replanning is still user-initiated. Completion/failure/repair/stop, missed work, availability/fixed-event edits, trusted deadlines and learner overrides do not yet trigger automatic replanning.
4. Trusted assessment-date sources and typed/directed prerequisite semantics remain separate contracts. Todo due dates and untimed commitments remain date-level signals, not invented clock blocks.
5. Backend allowlist CI is green, but the paired 17-collection release is not deployed and has not passed a live cross-device round-trip.

**Next frontier:** implement cross-revision reservation and safe replan-diff handling, then meaningful event-triggered replanning. Preserve prior snapshots and active/completed work; never silently rewrite a plan already shown to the learner.

## Previous checkpoint — recurring commitment workload bridge verified
## Previous checkpoint — cross-day Todo suggestion fairness verified

## Previous checkpoint — cross-day Todo suggestion fairness verified

**Checkpoint date:** 16 December 2026.

- **Verified application/test head:** `a176f8d2d05f9718513e26d26bb29765d9c3b9dd`.
- **Frontend workflow #1008 / run [49920632649](https://github.com/AIGsniperYt/neuronet/actions/runs/49920632649): passed** — 1,214 assertions, zero failures; Task effort policy 14/14, Todo essential workload 6/6, Scheduler Todo finish policy 9/9 and Task suggestion response model 8/8. Broader mixed-planner/lifecycle suites passed; IndexedDB recovery/cross-tab and both authenticated browser acceptance flows passed.
- **Qt workflow #785 / run [49920632549](https://github.com/AIGsniperYt/neuronet/actions/runs/49920632549): passed** Debian package builds and validation on Ubuntu 24.04 and 26.04.
- **Live delivery ledger:** 200 checked / 305 unchecked / 505 total (**39.6%**), recorded in [issue #27](https://github.com/AIGsniperYt/neuronet/issues/27).
- **Progress baseline:** each response event stores the IDs of checklist children already complete at response time. Newly completed steps can be distinguished from work that was already complete when the suggestion was opened/deferred/dismissed.
- **Cooldown policy v2:** opened suppresses for two local calendar days; dismissed suppresses for three. New checklist progress after the response can re-enable the task from the next local day. Explicit deferral remains authoritative through its return date. Cooldowns are finite.
- **Fairness ranking:** among candidates with equal due-date urgency/date and equal learner-declared importance, prefer fewer response events in the preceding seven local days; if equal, prefer the longer-unseen response timestamp, followed by existing completion-proximity and stable-ID ordering. Fairness never outranks deadline urgency or importance.
- **Candidate pool:** the effort recommender may return up to 100 eligible candidates; Scheduler still displays at most two. Full canonical Task history remains the estimator evidence pool, while only current Scheduler-scope IDs may become targets.
- **Regression coverage:** response-model tests cover snapshot validity, cooldown boundaries and progress override. Scheduler policy tests cover recent-response counts and verify urgency/importance priority. Existing append-only IndexedDB response/outbox tests remain in the frontend gate.
- **Release boundary:** PR #24 remains draft/unmerged; backend PR #10 remains separate/draft; `main` is unchanged. No merge, deployment or release.

**Next frontier:** integrate recurring commitments into the daily workload model as date-level obligations, retaining recurrence/completion state and explicit unknown times/durations. Keep them separate from Todo records and learning outcomes; fixed-event/availability contracts and rolling-horizon placement follow later.


## Latest checkpoint — Scheduler suggestion responses and repeat suppression

**Checkpoint date:** 16 December 2026.

- **Live delivery ledger:** 197 checked / 305 unchecked / 502 total (**39.2%**), recorded in [issue #27](https://github.com/AIGsniperYt/neuronet/issues/27).
- **Latest application/test head:** `6188fb1a6b23508e787f51aa11bd24ffc922da0b`.
- **Frontend workflow #994 / run [49918417698](https://github.com/AIGsniperYt/neuronet/actions/runs/49918417698): passed** with **1,210 assertions, 0 failures**; Scheduler Todo finish policy 7/7 and Task suggestion response model 6/6.
- **IndexedDB suite:** **73/73 tests passed**, including Task response persistence in the canonical Task record, sync-upsert payload, append-only ordinary/bulk update checks and rejection of malformed events. Both authenticated browser acceptance flows passed.
- **Qt workflow #771 / run [49918417727](https://github.com/AIGsniperYt/neuronet/actions/runs/49918417727): passed** package builds on Ubuntu 24.04 and 26.04.
- **Canonical event model:** `src/tools/taskSuggestionResponseModel.js` defines `opened`, `deferred` and `dismissed` event types. Events retain a unique ID, timestamp, local date, plan/policy provenance, suggested duration and (for deferral) an explicit later return date.
- **Persistence/integrity:** Task normalisation retains `schedulerSuggestionEvents`; `addTask` and `addTasks` reject truncation, rewriting or erasure of existing events. The response remains inside the canonical Task record and its ordinary sync-upsert payload. This proves local persistence/outbox construction, not a live cloud round-trip.
- **Learner controls:** Scheduler now exposes “Open in Tasks”, “Defer until tomorrow” and “Dismiss today”. Opening records the response and navigates to the canonical task; Tasks expands and scrolls to it without starting work or changing completion. Defer/dismiss record an event and leave the task itself unchanged.
- **Repeat suppression:** opened/dismissed responses suppress the same task for the remainder of that local day; a deferred response suppresses it until its recorded return date. These are suggestion responses, not Memory grades, Exam marks or learning-attempt records.
- **Release boundary:** frontend PR #24 remains draft/unmerged on the feature branch; backend PR #10 remains separate/draft. `main` is unchanged; no merge, deployment or release.

**Next frontier:** validate cross-day fairness using Task progress and response history so easy finishes cannot monopolise residual capacity. Then integrate recurring commitments only from explicit source fields, and proceed to fixed-event/availability contracts and rolling-horizon planning.

## Previous checkpoint — separate Scheduler Todo finish lane

## Previous checkpoint — separate Scheduler Todo finish lane

**Checkpoint date:** 16 December 2026.

- **Live delivery ledger:** 194 checked / 305 unchecked / 499 total (**38.9%**). The separate suggestion lane and residual-budget bound are checked in [issue #27](https://github.com/AIGsniperYt/neuronet/issues/27).
- **Latest application/test head:** `e07b13aca783004ebf3188f84f39984dec62679c`.
- **Frontend workflow #977 / run [49916061440](https://github.com/AIGsniperYt/neuronet/actions/runs/49916061440): passed** with **1,202 assertions, 0 failures**; Task effort policy 14/14, Todo essential workload policy 6/6 and Scheduler Todo finish policy 5/5. IndexedDB recovery/cross-tab and both authenticated browser acceptance flows passed.
- **Qt workflow #754 / run [49916061296](https://github.com/AIGsniperYt/neuronet/actions/runs/49916061296): passed** on Ubuntu 24.04 and 26.04.
- **New policy:** `src/tools/schedulerTodoFinishPolicy.js` calls the existing `recommendTaskChecklistFinishes()` and accepts at most two parents with one or two remaining children, only when every remaining child has a reliable effort estimate. The estimator requires the explicit matching effort group/subject and at least three completed learner-confirmed/adjusted child samples; started/partial and unknown children cause abstention.
- **Correct evidence/target separation:** the Scheduler passes the full canonical `state.tasks` array as the estimator's evidence pool, while `sourceTaskIds` from the selected Scheduler snapshot restricts which open tasks can become suggestions. This avoids accidentally stripping historical completed examples when the visible target scope is narrowed.
- **Residual budget:** estimates are consumed sequentially from `max(0, selectedDailyStudyBudget - plannedLearningSessionTime)`. The lane has a two-suggestion maximum and cannot reserve more than the remaining budget.
- **Essential guard:** optional small finishes are withheld while a qualifying high-importance due/overdue Todo obligation remains unestimated. This avoids recommending convenient finishes while a recognised essential task is unresolved.
- **Presentation/ownership:** Scheduler displays a distinct “Suggested Todo finishes” section with task title, due/importance, remaining child names, estimate, sample counts, excluded anomaly count and reason. The card is not a learning session, fixed calendar slot or automatic task completion. It does not mutate Todo records or generate Memory/Exam outcomes.
- **Persistence:** policy versions, selected Task IDs and reserved duration are stored in the planning decision context when sessions are saved. Task parent/child identity and all timing history remain owned by the canonical Tasks store.
- **Interpretation boundary:** this is a bounded suggestion lane, not full task execution or rolling-horizon planning. Explicit defer/dismiss/override controls, durable suggestion-outcome evidence, cross-day anti-loop logic and recurring commitment placement remain open.
- **Release boundary:** frontend PR #24 remains open/draft, backend PR #10 remains separate/draft; `main` is unchanged. No merge, deployment or release.

**Next frontier:** add learner controls and decision history for Todo suggestions, then validate cross-day fairness so easy finishes do not monopolise spare workload. After that, integrate recurring commitments from their explicit source fields and proceed to fixed-event/availability contracts and rolling-horizon planning.

## Previous checkpoint — Todo essential workload bridge

## Previous checkpoint — Todo essential workload bridge

**Checkpoint date:** 16 December 2026.

- **Live delivery ledger:** 192 checked / 305 unchecked / 497 total (**38.6%**). The bridge and unknown-duration display items are checked in [issue #27](https://github.com/AIGsniperYt/neuronet/issues/27).
- **Latest application/test head:** `e29be3279174a3ba90554081779ab578c18ba9ac`.
- **Frontend workflow #964 / run [49914434052](https://github.com/AIGsniperYt/neuronet/actions/runs/49914434052): passed** with **1,197 assertions, 0 failures**. Todo essential workload policy 6/6; essential-work classifier 17/17; daily workload selection 5/5; mixed-session planner 21/21; Scheduler source adapter 8/8. IndexedDB recovery/cross-tab and both authenticated browser acceptance flows also passed.
- **Qt workflow #741 / run [49914434422](https://github.com/AIGsniperYt/neuronet/actions/runs/49914434422): passed** package builds on Ubuntu 24.04 and 26.04.
- **Projection policy:** new `src/tools/todoEssentialWorkloadPolicy.js` selects only open tasks with learner-declared importance 4–5, a valid canonical date-only due date, and adapter due state `today` or `overdue`. It uses the shared `HIGH_IMPORTANCE_MINIMUM` rather than introducing a second threshold.
- **Planner integration:** `src/tools/mixedLearningSessionPolicy.js` receives canonical Todo source projections, sends qualifying records through the existing essential-work classifier, and appends them only to the unestimated-candidate partition. They contribute to the essential-obligation warning/count; they contribute no estimated duration to timed work.
- **Execution boundary:** Todo actions never enter the Memory/Exam micro-session allocator and never become learning-session items. No Todo checkbox is recorded as a Memory grade or Exam mark. Scheduler renders title, due date, declared importance and reason under unestimated work, with no invented duration, start time, fixed interval or calendar block.
- **Provenance:** mixed planner version is 4; decision trace distinguishes Todo essential-work signals from timed placement. Scheduler saves the Todo policy version and candidate IDs in planning context when learning sessions are persisted. Canonical task records remain solely in Tasks.
- **Eligibility:** high importance alone is not essential; due today/overdue alone is not essential. Both learner-declared high importance and a valid urgent date must be present. Upcoming, undated, invalid, completed, unrated and low-rated tasks are excluded.
- **Regression coverage:** `tests/todoEssentialWorkloadPolicy.mjs` covers eligibility, invalid date handling, completed/unrated exclusions, deterministic output, essential classification, the no-session/no-duration invariant and the non-qualifying baseline.
- **Release boundary:** frontend PR #24 remains open/draft on the feature branch; backend PR #10 remains separate/draft; `main` is unchanged. No merge, deployment or release.
- **Independent OpenCode packets:** issues #32–#35 remain open, independent, test-only and not dispatched from this chat.

**Next frontier:** use the existing confirmed child-effort estimator to build a separate, typed Todo action suggestion lane after learning sessions. Only offer a small finish if every remaining child has a reliable estimate; unknown or partially started work stays unplaced. Do not route Todo through Memory/Exam outcomes. Then integrate explicit dated recurring commitments without inventing times, and build a rolling-horizon plan.

## Previous checkpoint — learner-declared Todo importance and Scheduler projection

**Checkpoint date:** 16 December 2026.

- **Live delivery ledger:** 189 checked / 306 unchecked / 495 total (**38.2%**). The two new atomic Todo-importance deliverables are checked in [issue #27](https://github.com/AIGsniperYt/neuronet/issues/27).
- **Latest application/test head:** `ad58f579403f799933653b12744b9a91498a0e25`.
- **Frontend workflow #950 / run [49912485474](https://github.com/AIGsniperYt/neuronet/actions/runs/49912485474): passed** with **1,191 assertions, 0 failures**. Task checklist model 14/14; Task effort policy 14/14; Scheduler source-adapter tests 8/8; daily workload selection 5/5. IndexedDB recovery/cross-tab, authenticated account lifecycle and authenticated Learning Targets browser acceptance all passed.
- **Qt workflow #727 / run [49912485406](https://github.com/AIGsniperYt/neuronet/actions/runs/49912485406): passed** Debian package builds on Ubuntu 24.04 and 26.04.
- **Canonical Todo field:** `src/tools/tasksModel.js` exports `normalizeTaskImportance()`; only explicit integer 1–5 values (or the matching single-digit form choice) are accepted. Missing, invalid and non-string/non-number coerced values stay `null`. `src/db.js` persists the normalized field in the canonical task record without introducing a second source of truth.
- **Tasks UI and triage:** `tools/tasks.html` and `src/tools/tasksTool.js` expose the optional importance selector on one-off task create/edit, hide it for recurring commitments, and show declared ratings on task rows/small-finish suggestions. Date urgency remains the primary order; importance only breaks ties within the same due-date position. It does not make a later task outrank an earlier one.
- **Scheduler source adapter v2:** `src/tools/schedulerSourceAdapter.js` projects the explicit numeric value plus `importanceState: learner-declared | unknown`. It continues to keep Todo projections read-only, with no invented duration, clock-time block or hard scheduling effect. The signal is not yet connected to Scheduler candidate priority or essential classification.
- **Interpretation boundary:** the value is the learner's own relative judgement, not an objective property and not an inference from title, subject or deadline. It is distinct from Memory's importance scale and is not automatically treated as an essential override.
- **Regression coverage:** `tests/tasks.mjs` covers valid, blank, invalid and non-coercible inputs; `tests/taskEffortPolicy.mjs` confirms date urgency precedes importance and importance breaks equal-urgency ties; `tests/schedulerSourceAdapter.mjs` verifies declared/unknown provenance and preserves non-operative date-only semantics.
- **Independent OpenCode work:** test-only issues [#32](https://github.com/AIGsniperYt/neuronet/issues/32), [#33](https://github.com/AIGsniperYt/neuronet/issues/33), [#34](https://github.com/AIGsniperYt/neuronet/issues/34) and [#35](https://github.com/AIGsniperYt/neuronet/issues/35) remain independent packets, open and ready for separate agents; they have not been dispatched from this chat.
- **Release boundary:** frontend PR #24 remains draft/unmerged on the feature branch; backend PR #10 remains separate and draft. `main` was not changed. No deployment or release.

**Next frontier:** connect only trustworthy Todo checklist actions/effort signals into Scheduler's wider workload model, preserving canonical Todo ownership. A date-only due date remains urgency, never a fixed block; unknown duration stays unknown; task importance alone must not promote work to essential. Keep Scheduler task execution distinct from Memory/Exam outcome semantics and validate all new cross-source interactions before enabling placement.

## Previous checkpoint — explicit learner-controlled workload bands

**Checkpoint date:** 16 December 2026.

- **Live delivery ledger:** 187 checked / 306 unchecked / 493 total (**37.9%**). The workload-band display and optional-stretch selection deliverables are checked in [issue #27](https://github.com/AIGsniperYt/neuronet/issues/27); the still-unimplemented fixed-commitment display item remains unchecked.
- **Latest application/test head:** `03f442a2338d06d8703829ae064fbecca06021db`. Latest documentation head before this handoff refresh: `560852870970f0ee9956cdc870c5aadd7a6e5c95` (architecture, roadmap and Scheduler design updated); this handoff commit records that checkpoint.
- **Frontend workflow #939 / run [49911000755](https://github.com/AIGsniperYt/neuronet/actions/runs/49911000755): passed** with **1,180 assertions, 0 failures**. The new workload-selection policy has 5/5 cases; Task checklist model 14/14; Task effort policy 12/12; daily-envelope policy 14/14; workload scenario matrix 10/10. IndexedDB recovery/cross-tab, authenticated account lifecycle and authenticated Learning Targets browser acceptance all passed.
- **Qt workflow #716 / run [49911000717](https://github.com/AIGsniperYt/neuronet/actions/runs/49911000717): passed** package builds on Ubuntu 24.04 and 26.04.
- **Code change:** `src/tools/mixedLearningSessionPolicy.js` now accepts `includeOptionalStretch`, default false. The learner's request is honoured only when the existing workload envelope exposes positive, available stretch. The selected workload target is then passed through the real micro-session allocator; no policy ceiling is relaxed.
- **Scheduler UI:** `tools/scheduler.html` shows the essential floor, recommended target, optional stretch and hard availability as separate values. A default-off checkbox explicitly requests stretch. The current selected target is called out separately from the hard clock-time ceiling.
- **Decision provenance:** `src/tools/schedulerTool.js` stores both the requested checkbox value and the actually selected workload band/target in each saved learning-session planning context. A rejected/unavailable request falls back to the recommended target.
- **Regression coverage:** `tests/dailyWorkloadSelectionPolicy.mjs` verifies default-off, valid selection, low-readiness rejection, stricter diminishing-efficiency rejection and insufficient useful demand. It is registered in `tests/run.mjs`.
- **Interpretation boundary:** this closes the missing choice/display plumbing; it does not calibrate the envelope's provisional capacity or diminishing-return thresholds, nor claim that the stretch band improves learning outcomes. Todo/commitment source signals still remain read-only and do not yet generate Scheduler placements.
- **Independent OpenCode work:** test-only issues [#32](https://github.com/AIGsniperYt/neuronet/issues/32), [#33](https://github.com/AIGsniperYt/neuronet/issues/33), [#34](https://github.com/AIGsniperYt/neuronet/issues/34) and [#35](https://github.com/AIGsniperYt/neuronet/issues/35) are independent packets, open and ready for separate agents; they have not been dispatched from this chat.
- **Release boundary:** frontend PR #24 remains draft/unmerged on the feature branch; backend PR #10 remains separate and draft. `main` was not changed. No deployment or release.

**Next frontier:** complete the workload decision's wider source contract and scenario validation, then connect only trustworthy Todo actions to Scheduler. A date-only due date remains an urgency signal, not a fixed time block; checklist effort estimates may inform duration only when their explicit cohort evidence is reliable, and must not make an item essential by themselves. Avoid fabricating importance, dates, durations, or calendar windows.

## Earlier checkpoint — evidence-gated Todo effort estimation and triage

**Checkpoint date:** 16 December 2026.

- **Ledger:** 185 checked / 307 unchecked / 492 total (**37.6%**). Live checklist: [issue #27](https://github.com/AIGsniperYt/neuronet/issues/27). The denominator includes the new agent acceptance tasks; do not compare raw counts without accounting for scope additions.
- **Latest feature-branch head:** `900a44bcb4c7f425f313ffe0098b316ff16072ce`.
- **Verified application/test head:** `665e5d7022091da1ba3eebe47a5361e6fe9e0668`. The later branch commit `900a44b` adds one extra test-only case for resuming a checklist child as a second interval; the recorded frontend run below predates that single new test, so rerun the frontend workflow before claiming the final test file is verified.
- **Frontend workflow #920 / run [49905439666](https://github.com/AIGsniperYt/neuronet/actions/runs/49905439666): passed** on `665e5d7`: **1,172 assertions, 0 failures**. Checklist model suite 11/11; effort policy suite 12/12; IndexedDB recovery/cross-tab passed; authenticated account lifecycle and Learning Targets browser acceptance passed.
- **Qt workflow #697 / run [49905439751](https://github.com/AIGsniperYt/neuronet/actions/runs/49905439751): passed** package builds on Ubuntu 24.04 and 26.04 for the same application head.
- **New Task checklist implementation:** `src/tools/taskChecklistModel.js` persists stable-ID children inside canonical Todo parent records. A child can be independently completed and started/stopped; multiple separate intervals may accumulate. Parent completion is enforced in Tasks UI and now also at the IndexedDB persistence boundary.
- **Work-history integrity:** each interval keeps raw elapsed wall-clock duration separate from learner-confirmed/adjusted effective duration. Start, stop, confirm/adjust and interruption are retained as append-only interval events. On reload/pagehide, an active interval becomes interrupted/uncertain; no focused duration is fabricated. The separate Timer aggregate is not used as task attribution. The IndexedDB write transaction now enforces one active child interval across the workspace and rejects stale writes that would erase prior child/interval records or truncate their appended event history. Dedicated reopen/outbox/workspace-isolation regressions from issue #32 are integrated and passed on verified head `f28fdd8`.
- **Effort estimator v1:** `src/tools/taskEffortPolicy.js` requires an explicit matching `effortGroupKey` and subject scope. Each completed child contributes one sample after summing its confirmed intervals. It requires at least three samples, uses median/MAD, flags extreme observations without deleting their source history, and abstains if too few consistent observations remain or relative dispersion exceeds the provisional 0.35 gate. It does not estimate the remaining duration of an already-started child.
- **Tasks triage v1:** `tools/tasks.html` / `src/tools/tasksTool.js` show per-child supported estimates or abstention reasons, plus at most two optional small-finish suggestions when a parent has one or two remaining children and every remaining child has a reliable estimate. Suggestions use explicit date-only urgency and completion proximity, expand the canonical task, and never mark work complete.
- **Not yet a complete Scheduler integration:** the Tasks surface now accepts an optional learner-declared minutes window and filters suggestions against the full estimated remaining effort; it does not infer calendar availability. Current workload/importance/competing-obligation context, Scheduler task placement, priority/essential integration and prevention of easy-task-only loops remain open.
- **Additional test packets completed:** [issue #32](https://github.com/AIGsniperYt/neuronet/issues/32) IndexedDB reopen/outbox/workspace-isolation tests and [issue #33](https://github.com/AIGsniperYt/neuronet/issues/33) real-browser checklist/timing acceptance are integrated and passed on verified head `f28fdd8`; their source PRs #36/#39 and issues #32/#33 are closed as completed through integration on PR #24.
- **Essential-work classifier:** still a conservative v1; canonical exam-assessment-date producers, Todo deadlines as trusted urgency inputs and a learner-facing per-item override remain open.
- **Release boundary:** frontend PR #24 and backend PR #10 remain open/draft/unmerged. No merge, deployment, release or change to `main`.

**Next large implementation frontier:** connect trustworthy Todo deadline/availability/workload inputs to Scheduler's actual rolling-horizon task placement and re-planning. Do not let checklist effort estimates become essential work by themselves; they estimate effort, while urgency/importance and learner constraints govern priority. Continue to update issue #27 and this handoff after each substantial implementation slice.

## Previous checkpoint — uncertainty-aware daily capacity

- **Implementation/test head:** `ab0ec383467e9ab2688f70bab926978d1632bf7b`.
- **Frontend workflow #869 / run [49887201832](https://github.com/AIGsniperYt/neuronet/actions/runs/49887201832): passed.** Full harness **1,121 assertions passed, 0 failed**; 15 micro-session tests, 14 daily-envelope tests, 21 mixed-session tests and 10 allocation scenarios passed. IndexedDB recovery/cross-tab and both authenticated real-browser acceptance steps passed.
- **Qt workflow #646 / run [49887201741](https://github.com/AIGsniperYt/neuronet/actions/runs/49887201741): passed** package builds on Ubuntu 24.04 and 26.04.
- Capacity estimator v2 uses median absolute deviation (MAD) over recorded productive-day samples. Relative variability = MAD / median; stability factor = 1 / (1 + relative variability).
- The stability factor dampens discretionary uplift above the median and the optional-stretch cap. It does not override reported availability, the essential floor, or learner control over stretch.
- Scheduler now explains observed spread and the applied factor, and stores estimator/envelope policy versions plus the variability inputs in the saved decision trace.
- Regression scenarios compare stable and volatile histories through the real mixed planner, verify a single extreme high day does not move the robust median, and verify a higher-capacity observation window raises the recommendation.
- **Limitation:** this is dispersion among recorded activity days, not historical availability. It does not know the reason for unusual days, infer no-activity days, or validate answer-phase time as a complete capacity proxy.
- PR #24 remains open/draft and unmerged. No release or deployment.

## Previous checkpoint — archived-target mapping guard

- **Implementation/test head:** 47ed3114180b26f205389a1772c7ebd4dd7f624f.
- **Frontend workflow #860 / run [49885874362](https://github.com/AIGsniperYt/neuronet/actions/runs/49885874362): passed.** Full harness **1,115 assertions passed, 0 failed**. IndexedDB recovery/cross-tab checks and both authenticated browser acceptance steps passed.
- The Learning Targets UI leaves archived targets visible for inspection/reactivation, but disables all new-mapping controls while one is selected and explains why.
- The form submit handler rejects archived targets, and savePracticeTargetLink() enforces active status inside its IndexedDB transaction. A stale tab/direct caller cannot bypass the UI.
- Browser acceptance verifies the disabled form, direct DB rejection, unchanged link count, no new association, and restored controls after reactivation. Existing mappings, historical attempts and canonical practice records remain intact.
- **Qt workflow #637 / run [49885874445](https://github.com/AIGsniperYt/neuronet/actions/runs/49885874445): pending final Ubuntu 24.04 job at the time of this checkpoint; Ubuntu 26.04 passed.**
- PR #24 remains open/draft and unmerged. No default-branch change, release or deployment.

## Previous checkpoint — same-session repair lifecycle evidence

- **Implementation/test commits:** lifecycle policy `65e8ccb5b86fc757a30446e35c66feffaff1b4b4`; six regression scenarios `14ba0ad039509eee8a8e843c6c1fde3b062d16a6`.
- **Policy version:** `LEARNING_TARGET_LIFECYCLE_POLICY_VERSION = 2`.
- **Frontend workflow #854 / run [49877543232](https://github.com/AIGsniperYt/neuronet/actions/runs/49877543232): passed.** Lifecycle suite: **35 passed, 0 failed**; all other zero-dependency model/schema suites, IndexedDB recovery/cross-tab tests and both authenticated browser acceptance suites passed.
- **Qt workflow #631 / run [49877543269](https://github.com/AIGsniperYt/neuronet/actions/runs/49877543269): passed** package builds on Ubuntu 24.04 and 26.04.
- Same-session success after a failed/partial attempt on the same practice item/source/session is now recorded as `same-session-repair-success`, not independent evidence. It can resolve the immediate repair concern but cannot advance lifecycle phase or count towards maintenance.
- A later qualifying success in a distinct session can begin consolidation. Distinct-session and elapsed-time requirements for maintenance remain unchanged.
- Same-session deterioration is suppressed; cross-session deterioration remains detectable. Different practice items in the same session remain independent.
- Six added scenarios cover Memory repair, delayed success, different-item isolation, same-session deterioration, Exam part repair and mixed Memory/Exam dimensions.
- This remains a diagnostic lifecycle policy; thresholds are provisional and it does not change live Memory SRS or canonical evidence.
- PR #24 remains open/draft and unmerged. Backend PR #10 remains open/draft. No release/deployment was performed.

## Previous checkpoint — essential-first daily workload allocation

The shared target/action resolver remains operational in the mixed-session planner. The latest implementation slice also closes a concrete workload-controller gap: the daily envelope could calculate an essential floor while the micro-session allocator still let a higher-scoring discretionary item run ahead of essential work.

- **Latest verified implementation/test head:** `7518bbc3be1c8d5edf18ca85e3e81a37c1a3c4e0`.
- **Frontend workflow #848 / run [49875088481](https://github.com/AIGsniperYt/neuronet/actions/runs/49875088481): passed — 1,070 assertions, 0 failed.** This includes 11 micro-session-policy cases and 9 learning-allocation scenarios, including an integrated mixed-planner test where a carried-forward obligation outranks a higher-scoring optional item under a constrained daily budget.
- **Qt workflow #625 / run [49875088592](https://github.com/AIGsniperYt/neuronet/actions/runs/49875088592): passed** package builds on Ubuntu 24.04 and 26.04 for the same implementation/test head.
- **Latest PR #24 branch head:** `18573bda79898ebc3a6f78065635419812f4c44e`. It additionally contains architecture documentation and the bounded OpenCode subagent configuration. The code/test result above is reported separately from those later commits.
- **Essential-first rule:** explicitly `essential: true` candidates and carried-forward `futureObligation: true` candidates form the first allocation tier. Existing shared priority and deterministic resolver order still rank candidates within each tier. The ordinary daily budget remains binding; excess work remains deferred; unknown duration remains unestimated.
- **Important boundary:** this protects candidates already labelled essential. It does not yet infer all important/urgent work from deadlines, target importance or other not-yet-trustworthy signals. The daily workload controller remains incomplete and its capacity/efficiency settings remain provisional.
- **Delegation:** project subagent `.opencode/agents/regression-slice.md` restricts edits to `tests/**` and denies nested subagents. Self-contained task issues [#28](https://github.com/AIGsniperYt/neuronet/issues/28) and [#29](https://github.com/AIGsniperYt/neuronet/issues/29) cover independent test-only work.
- **Live delivery ledger:** issue [#27](https://github.com/AIGsniperYt/neuronet/issues/27).
- **PR #24:** open, draft, unmerged. **Backend PR #10:** open, draft, unmerged.
- **Base:** unchanged `main`, `1f29e5b8616377085b3c3aa9dc0d9f29f3b86877`.

No live Memory SRS, canonical source records, backend deployment or release state changed in this slice.

### Current workload slice — what changed

1. `src/tools/microSessionPolicy.js`
   - Adds an explicit essential tier before the existing candidate sort.
   - Treats `essential: true` and `futureObligation: true` as essential; no other candidate is silently upgraded.
   - Retains shared priority score, resolver decision order, due-date and stable-ID tie-breaks inside each tier.
   - Carries the `essential` value into scheduled and deferred item records.

2. Tests
   - `tests/microSessionPolicy.mjs`: verifies that explicit essential items are scheduled before a higher-scoring optional item, while preserving priority within the essential tier.
   - `tests/learningAllocationSimulation.mjs`: exercises the full `buildMixedLearningSessionPlan()` path; a lower-scoring carried-forward obligation is scheduled and the higher-scoring discretionary item is deferred under a two-minute budget.
   - The full zero-dependency harness reports 1,070 passing assertions and zero failures.

3. Documentation
   - `docs/LEARNING-ALLOCATION-ARCHITECTURE.md` now describes the actual essential-first packing contract, example, unknown-duration behaviour and limits of the current essential classifier.
   - The temporary roadmap and ledger remain the detailed implementation progress sources.

### OpenCode delegation setup

Two low-risk work packets were created as [issue #28](https://github.com/AIGsniperYt/neuronet/issues/28) (source-native evidence projection tests) and [issue #29](https://github.com/AIGsniperYt/neuronet/issues/29) (Learning Targets mapping lifecycle browser acceptance). The reusable project agent is configured as a bounded subagent with test-only edit permission, a 12-step limit and no nested-agent permission. Run each task in a separate Git worktree and OpenCode session so concurrent agents cannot change branches or files in the same working directory. The primary Build agent remains the integrator and reviewer.

### Previous shared-priority slice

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

## Previous shared-priority verification

All checks below ran against the same implementation/test commit, `dc1e1ad7311bd4793dff5ea4a6674e0d55978753`.

- **Frontend workflow #845 / run `49873044941`: passed.** The zero-dependency harness reported **1,068 assertions passed, 0 failed**. The operational integration matrix reported **2 scenarios passed, 0 failed**; the new weight-ablation suite reported **3 scenarios passed, 0 failed**. IndexedDB recovery/cross-tab tests passed, and both authenticated real-browser acceptance steps passed: account lifecycle and Learning Targets mapping.
- **Qt Linux package workflow #621 / run `49873044918`: passed.** Debian packages built and validated on Ubuntu 24.04 and Ubuntu 26.04.
- **Integration matrix:** `tests/mixedLearningPriorityScenarioMatrix.mjs` exercises the actual `buildMixedLearningSessionPlan()` path. It combines five action-specific priority signals, checks a future-dated item receives no due boost, keeps an unmapped item eligible, and compares a real plan order with its same-candidate activity-native baseline.
- **Weight ablation:** `tests/mixedLearningPriorityAblation.mjs` holds the candidates, target links and action fits constant while changing only the learner-selection weight. With the normal weight, the selected item wins despite a lower native score. With that factor set to zero, the score tie returns the actual plan to the native baseline, while the recorded learner-selection fact remains true with zero contribution.
- **What this proves:** deterministic integration and a controlled software ablation for one factor. It does not prove that the factor weights are educationally optimal or that this policy improves real learning outcomes.
- **Branch/release state:** PR #24 remains open and draft, based on unchanged `main`. No merge or deployment is claimed.

## Previous shared-priority slice: what it did and did not deliver

**Delivered on the unmerged branch:** the shared target/action resolver controls candidate order in the mixed-session plan. Candidate-level factor scope, multi-target de-duplication, allocator tie-break preservation, per-item explanation, and saved decision provenance are covered by code and tests.

**Not yet validated or delivered:** the weights and thresholds are provisional engineering settings, not calibrated learning-science constants. The present policy still lacks the expanded matrix for topic breadth, taught/covered scope, prerequisites, deadline interactions, long histories, changing availability/capacity and ablations against simpler baselines. No claim of improved learner outcomes is justified.

The daily workload envelope's formula has not been changed in this slice. Full diminishing-return/recovery validation and the essential/recommended/stretch policy remain incomplete. The dedicated rolling Scheduler still lacks actual task placement, fixed-event/availability modelling, typed prerequisite contracts, immutable day-plan revisions and evidence-driven replanning. Experimental retention prediction remains unvalidated and must not change live SRS. The paired cloud collection work is still draft-only and live cross-device round-trip remains unverified.

## Latest completed slice — essential-work classifier (policy v1)

Implemented and integrated a conservative essential-work classifier before the daily envelope and packing boundary. It preserves carried-forward obligations, recognises high-importance due Memory reviews, accepts a confirmed urgent assessment/deadline date only when paired with high importance, and keeps normal due reviews / future deadlines discretionary. Missing data remains unknown. Scheduler shows and persists the decision trace. The date-based rule has no live assessment-date producer yet; the current real signal is Memory priority 4–5 plus due/overdue SRS review, alongside persisted unfinished obligations. Per-candidate override is supported at the policy boundary but not exposed as a Scheduler control. Verification: frontend workflow #887 / run 49895822730 passed **1,136 assertions, 0 failures**; essential-work policy tests passed 14/14 and Memory candidate policy tests passed 7/7. The authenticated account/Scheduler browser acceptance and Learning Targets browser acceptance both passed. Qt workflow #664 / run 49895822786 passed package builds on Ubuntu 24.04 and 26.04. Verified application/test head: `7155e6004f73fde77fc68dab591cc8d4d3d8da57`; latest branch head including subsequent documentation: `96bfbac19ba9690ca34bfc13945faa21a1494e0c`.

## Next action — validate the full workload decision

1. Build a versioned scenario matrix for under-demand, over-demand, sparse days, inconsistent availability, sustained capacity change, disrupted periods, heavy weeks, competing deadlines and essential demand beyond availability.
2. Compare simple baselines, alternative capacity estimators, diminishing-return curves and essential classification boundaries; do not treat provisional thresholds as calibrated.
3. Add trusted assessment-date/importance source contracts before connecting external deadlines or Todo items to the essential floor. Keep the current Todo adapter read-only/advisory until those contracts are explicit.
4. Continue rolling-horizon source contracts and plan placement only after the daily workload policy behaves sensibly across these scenarios.

**Resume from the latest branch commit recorded in the PR, after confirming its CI results. Do not reset to an older implementation checkpoint.**


## Historical owner direction — time-aware Todo checklist effort (16 December 2026)

This original requirement has since progressed into the Tasks implementation described in the previous checkpoint: canonical parent-owned checklist children; automatic child-attributed interval capture after explicit Start; pause/resume as separate intervals; raw elapsed duration separated from learner-confirmed/adjusted duration; interruption/reload recovery; append-only transition events; and a robust estimator that abstains on sparse, mismatched or inconsistent evidence. The Tasks surface also provides restrained, date-urgency-ordered small-finish suggestions when all remaining children have reliable estimates.

Remaining gaps are not the original flat-task design: direct storage/reopen/outbox and real-browser checklist acceptance are implemented and verified; automatic idle/focus diagnosis is not implemented and must not be approximated with keystroke/screen surveillance; anomaly prompting remains learner-confirmation-first; and Task-to-Scheduler placement/importance integration remains future work. The aggregate Timer adapter is still not a source of task attribution.


## 17 December 2026 — multi-dimension obligation integrity

- Fixed a real information-loss case in `learningTargetObligationPolicy.js`: one canonical practice item linked to the same target in multiple dimensions still creates one executable obligation, but now retains every sorted dimension and every corresponding link ID. The singular dimension is not falsely set to whichever link happened to be visited first; it remains unknown when the mapping is genuinely multi-dimensional unless the trigger explicitly identifies one dimension.
- Added regression assertions for a shared exam question linked to two targets and two dimensions on one target. Each target retains its own obligation; the multi-dimensional target has one obligation with both dimensions and both link IDs.
- This advances the ledger's overlapping-dimension lifecycle requirement. It does not claim isolated part execution or alter canonical evidence.
- Validation is pending on the updated integration head; do not mark the ledger complete until focused, full and browser checks pass.


## 17 December 2026 — coverage-breadth ranking slice (validation pending)

- Added a standalone deterministic diminishing-returns policy for already-prioritised practice candidates. It balances discretionary work across explicit question-topic groups, falling back to explicit learning-target groups; it does not infer groups from tags or titles.
- Essential, learner-selected and carried-forward work is protected. A multi-topic candidate counts towards each explicit group it covers. Base and adjusted scores plus factor/group provenance are retained in the Scheduler candidate decision trace.
- Added focused policy tests and an integrated mixed-session scenario intended to demonstrate that a large topic's second candidate yields to a first candidate from another topic when base priorities are comparable.
- The factor is provisional. Full zero-dependency and browser/Qt workflows are still running/fixing; do not mark this slice complete until the exact integration head passes and the simulation results are reviewed.

## 17 December 2026 — typed prerequisite persistence and cross-repository sync

- PR #57 defines the explicit typed, learner-confirmed prerequisite model and readiness policy.
- Frontend PR #67 adds account-local IndexedDB persistence at DB version 27, sync outbox integration, endpoint/same-subject/confirmation/DAG validation, archive/delete operations, target-deletion integrity protection, atomic backup replacement, and JSON backup export/restore.
- Exact application/test head `a0167cc8e6f2a9fb853f0d3aaecc924828982e36` passed the complete frontend GitHub Actions workflow: syntax, model/schema harness, all IndexedDB tests and all configured browser acceptance journeys. Run: https://github.com/AIGsniperYt/neuronet/actions/runs/50143204956. A later commit changed documentation only.
- The first full IndexedDB run exposed five stale DB-version assertions; all five were corrected. The owner-run zero-dependency harness passed 1,383 assertions; GitHub Actions independently passed the full IndexedDB suite after the fixes.
- Cross-repository audit found the new collection would otherwise be rejected by the backend Worker allowlist. Backend draft PR #10 now adds `learningTargetPrerequisites` to its allowlist and operation/replacement tests. Its latest workflow passed: https://github.com/AIGsniperYt/neuronet-backend/actions/runs/50142766913.
- Coordinated cloud contract is 18 collections: 11 currently deployed + 6 from frontend PR #24 + prerequisite edges from PR #67. This is still draft-only and unreleased. Frontend PRs #24/#67 and backend PR #10 must be reviewed and released together.
- Scope boundary: there is not yet a learner-facing prerequisite editor or live Scheduler candidate gating. Advisory edges remain non-blocking; only explicitly confirmed gate edges may eventually constrain eligibility. Unknown evidence must remain distinct from failure.
- PR #67 is draft and unmerged. No merge, deployment or branch deletion was performed.

## 17 December 2026 — structured mark-scheme browser regression

- PR #66's browser acceptance exposed two issues: adding a second empty criterion discarded the first draft row, and the test tried to fill a correction form while its disclosure panel was still closed.
- The criterion editor now preserves empty draft rows while adding more criteria; ordinary persistence still omits blank criteria. The browser test explicitly opens the correction disclosure before editing.
- The first two reruns failed at those precise points. A new exact-head workflow is running; do not mark PR #66 validated until the full browser workflow passes.

## 18 December 2026 — retention calibration reaches Memory priority (verified)

- Added a cross-policy regression scenario: repeated Memory retrieval outcomes pass through the retention session adapter, update the target-local interval multiplier, and feed the calibrated forecast into Memory candidate priority. The test verifies that the calibrated forecast lowers predicted recall, increases retention-risk contribution and priority relative to the uncalibrated baseline, while leaving live SRS scheduling untouched.
- The first run exposed an incorrect test assumption: the adapter evaluates its actual saved forecast, not the fixture's nominal probability. The assertion now compares the observed error against the prediction that was actually evaluated. No production behavior was changed to satisfy the test.
- Exact integration head: `27a0082dcaa73c1500823f9f0102eb538e8142fe`.
- Frontend/browser workflow [#50328074435](https://github.com/AIGsniperYt/neuronet/actions/runs/50328074435): **1,477 assertions passed, 0 failed**; IndexedDB recovery/cross-tab and all configured real-browser acceptance journeys passed.
- Qt desktop build [#50328074394](https://github.com/AIGsniperYt/neuronet/actions/runs/50328074394): passed. Qt Debian packages [#50328074419](https://github.com/AIGsniperYt/neuronet/actions/runs/50328074419): Ubuntu 24.04 and 26.04 build, install and native Scheduler-navigation smoke tests passed.
- Important model limitation remains: the synthetic rolling-origin benchmark still shows the experimental exponential predictor behind the fixed three-day and empirical pooled baselines on Brier score and MAE. Keep it provisional and explainable; do not treat it as validated personal prediction or modify live SRS dates.
- PR #76 remains draft/unmerged. PR #24 and backend PR #10 remain separate release vehicles. No merge, deployment, main-branch change, live cloud round-trip or data migration has been performed.

## 18 December 2026 — calibration replay is now part of the priority regression (verified)

- Strengthened the previous integration test to persist each adapter evaluation in the same append-only first-pass event shape used by LearningSession, replay those events through `rebuildRetentionCalibrationStates`, and pass the reconstructed Scheduler-facing target state into Memory candidate selection.
- The regression now checks replay count, zero parameter-snapshot mismatches, exact agreement between live transition state and replayed state, lower predicted recall, higher retention-risk contribution and priority, and no change to live SRS dates.
- Exact code/test head: `a927321048b51e66d56dd58d2fd5d739e599b59b`.
- Frontend/browser workflow [#50328574947](https://github.com/AIGsniperYt/neuronet/actions/runs/50328574947): **1,477 assertions passed, 0 failed**; IndexedDB recovery/cross-tab and all configured real-browser journeys passed.
- Qt desktop build [#50328574909](https://github.com/AIGsniperYt/neuronet/actions/runs/50328574909): passed. Qt Debian package workflow [#50328574951](https://github.com/AIGsniperYt/neuronet/actions/runs/50328574951): Ubuntu 24.04 and 26.04 package build, install and native Scheduler-navigation smoke tests passed.
- The experimental predictor remains provisional because the current synthetic rolling-origin benchmark still trails the fixed-interval and empirical pooled baselines on Brier score and MAE. Calibration changes only its forecast scale; live Memory SRS dates remain untouched.
- PR #76 remains draft/unmerged. No merge, deployment, main-branch change, live cloud round-trip or data migration has been performed.

## 18 December 2026 — Scheduler-launched Memory retention feedback verified in a real browser

- Added a browser acceptance journey that seeds a pending item-local retention forecast and a prepared Scheduler session, launches the exact Memory card, records an actual `didnt_know` retrieval grade, returns to the originating Scheduler session, and records the first-pass outcome.
- The browser then reads the saved LearningSession event and independently rebuilds calibration from persisted session history. It verifies that the pending forecast was evaluated against the actual retrieval, the prediction error is negative, the Memory evidence retains the originating Scheduler session ID, and replay reproduces the saved calibration state without snapshot mismatch.
- Exact test head: `f0d395cc710e3e7005d6e9e41a3b6a910d7977c4` (test-only; production code unchanged).
- Frontend workflow [#50329622154](https://github.com/AIGsniperYt/neuronet/actions/runs/50329622154): **1,477 assertions passed, 0 failed**; IndexedDB recovery/cross-tab and all configured browser journeys passed. The new Scheduler-launched Memory retention journey passed explicitly.
- The previously verified Qt build/package results remain applicable because this follow-up changes only browser acceptance tests, not application or native code.
- Next: investigate the experimental exponential predictor's weaker benchmark performance and extend integrated evaluation; do not change live Memory SRS on the strength of this synthetic benchmark.

## 18 December 2026 — known-truth retention benchmark added and passed

- Added deterministic rolling-origin simulations where the data is actually generated from known exponential forgetting curves: (1) homogeneous three-day half-life and (2) heterogeneous per-target half-lives of one, two, four and eight days. Each forecast uses only its chronological evidence prefix; paired rows are shared by the model, fixed three-day and empirical pooled baselines.
- Homogeneous scenario: 162/168 available forecasts (96.4% coverage). Brier: exponential model **0.1718**, fixed three-day **0.1650**, empirical pooled **0.3120**. MAE: **0.3179**, **0.3206**, **0.5209**, respectively.
- Heterogeneous scenario: 155/168 available forecasts (92.3% coverage). Brier: exponential model **0.1357**, fixed three-day **0.1354**, empirical pooled **0.3483**. MAE: **0.2665**, **0.2753**, **0.5390**, respectively.
- Interpretation: the predictor behaves sensibly when the data follows its exponential assumption and is much better than this simple empirical baseline in those simulations. It does not materially beat the fixed baseline, and the earlier hand-authored irregular-pattern fixture still shows it losing. The likely issue is model-family/learner-pattern fit, not evidence that the implementation is universally accurate. This is synthetic evidence only.
- Exact test head: `0c2ad1ed90994e390bf1323135bcbfe79524a8ae`. Frontend/browser workflow [#50330317841](https://github.com/AIGsniperYt/neuronet/actions/runs/50330317841): **1,478 assertions passed, 0 failed**, IndexedDB recovery/cross-tab and all configured browser journeys passed. Qt build [#50330317877](https://github.com/AIGsniperYt/neuronet/actions/runs/50330317877) and Ubuntu 24.04/26.04 package/install/native Scheduler smoke tests [#50330317831](https://github.com/AIGsniperYt/neuronet/actions/runs/50330317831) passed.
- No production prediction policy or live SRS behaviour changed. Next research: test non-exponential and changing retention patterns, learner heterogeneity, and more flexible curves against the same chronological baselines.

## 18 December 2026 — non-exponential retention-shape benchmark completed

- Extended the known-truth simulator to Weibull survival curves with shape 0.65 (decreasing hazard) and 1.6 (increasing hazard), keeping the same three-day median recall time and chronological rolling-origin comparisons.
- Decreasing-hazard Weibull: 164/168 forecasts available (97.6%). Exponential model vs fixed-3d vs empirical pooled: Brier **0.2229/0.2201/0.2991**; MAE **0.3913/0.4004/0.5067**.
- Increasing-hazard Weibull: 156/168 available (92.9%). Brier **0.0829/0.0666/0.4528**; MAE **0.1898/0.1667/0.6362**.
- The exponential model remains close to the fixed baseline and beats this simple empirical baseline, but does not beat fixed-3d on Brier in these cases. It can have slightly lower MAE while having worse Brier; retain both metrics rather than declaring a winner from one score. The results support investigating a shape-flexible survival family, not switching production behaviour.
- Exact test head: `3185dc5f80c749dcd2cfcb068978d14e71b4be4e`. Frontend/browser workflow [#50331019228](https://github.com/AIGsniperYt/neuronet/actions/runs/50331019228): **1,478 assertions passed, 0 failed**, all configured browser journeys including Scheduler-launched Memory retention feedback. Qt build [#50331019331](https://github.com/AIGsniperYt/neuronet/actions/runs/50331019331) and Ubuntu 24.04/26.04 package/install/native Scheduler smoke tests [#50331019520](https://github.com/AIGsniperYt/neuronet/actions/runs/50331019520) passed.
- No production predictor or live SRS behaviour changed. Next: evaluate a Weibull or piecewise-hazard candidate against the same fixtures, ablations and chronological baselines before considering any product integration.

## 18 December 2026 — test-only Weibull candidate evaluated; not promoted

- Added a bounded two-parameter Weibull likelihood grid as a test-only candidate, fitted from the same right-censored and interval-censored observations. It is compared on exactly the same paired chronological rows as the exponential model, fixed three-day baseline and empirical baseline.
- Decreasing-hazard Weibull data (shape 0.65): Brier exponential/Weibull/fixed/empirical **0.2229/0.2223/0.2201/0.2991**; MAE **0.3913/0.4187/0.4004/0.5067**.
- Increasing-hazard Weibull data (shape 1.6): Brier **0.0829/0.0817/0.0666/0.4528**; MAE **0.1898/0.1867/0.1667/0.6362**.
- The Weibull candidate gives only a marginal Brier improvement over exponential and worsens MAE in the decreasing-hazard case; fixed-3d remains best on Brier and MAE in these fixtures. **Do not promote the Weibull candidate into production.** More parameters alone are not an improvement.
- Exact test head: `4bde6db6538d8e74c609565222deaccdad4faaf2`. Frontend/browser workflow [#50331699375](https://github.com/AIGsniperYt/neuronet/actions/runs/50331699375): **1,479 assertions passed, 0 failed**, all configured browser journeys including Scheduler-launched Memory retention feedback. Qt build [#50331699390](https://github.com/AIGsniperYt/neuronet/actions/runs/50331699390) and Ubuntu 24.04/26.04 package/install/native Scheduler smoke tests [#50331699468](https://github.com/AIGsniperYt/neuronet/actions/runs/50331699468) passed.
- No production predictor or live SRS behaviour changed. Next research should focus on calibrated simple baselines, context pooling and uncertainty/abstention rather than adding curve parameters without a demonstrated win.

## 18 December 2026 — online calibration compared on paired learner outcomes

- Added a chronological online-calibration simulation over twelve targets with heterogeneous true half-lives (1, 2, 4 and 8 days). Each target maintains its own calibration state; each prediction is made before its held-out outcome and then updates that target's state.
- Fixed three-day baseline + item-local calibration (168 outcomes): Brier **0.1301 → 0.1275**; MAE **0.2705 → 0.2668**. All 12 targets received adjustments; mean final interval multiplier **1.0510**.
- Exponential fitted baseline + item-local calibration (155 available outcomes): Brier **0.1357 → 0.1356**; MAE **0.2665 → 0.2648**. All 12 targets received adjustments; mean final multiplier **1.0133**.
- Paired comparison on the same 155 outcomes: fixed baseline Brier **0.1354 → 0.1332**, MAE **0.2753 → 0.2722**; exponential Brier **0.1357 → 0.1356**, MAE **0.2665 → 0.2648**. Fixed + calibration has the lower Brier; exponential + calibration has the lower MAE. There is no single winner across both metrics.
- Interpretation: item-local feedback can improve both simple and fitted baselines in this controlled heterogeneous scenario, while the exponential fit needs less interval adjustment. This is synthetic evidence, not learner validation. Keep both metrics, retain uncertainty/abstention, and do not alter live SRS.
- Exact test head: `6c1ea7f5fcf0fc4ede7f079fd1ba505761dc450a`. Frontend/browser workflow [#50332929747](https://github.com/AIGsniperYt/neuronet/actions/runs/50332929747): **1,481 assertions passed, 0 failed**, all configured browser journeys including Scheduler-launched Memory retention feedback. Qt build [#50332929670](https://github.com/AIGsniperYt/neuronet/actions/runs/50332929670) and Ubuntu 24.04/26.04 package/install/native Scheduler smoke tests [#50332929809](https://github.com/AIGsniperYt/neuronet/actions/runs/50332929809) passed.
- No production predictor or live SRS behaviour changed. Next: test calibration under non-exponential patterns, noisy/partial outcomes, changing learner rates and timing drift; examine uncertainty before any interval decision.

## 18 December 2026 — partial-confidence retrieval outcomes

- Extended the synthetic chronological fixture with a controlled share of partial-confidence (`kinda`) retrieval outcomes. These are scored as probability 0.5 and contribute evidence weight 0.5, rather than being silently converted into full recall or full failure.
- In the 12-target heterogeneous 1/2/4/8-day half-life fixture, 34 partial outcomes were generated. Fixed-3d item-local calibration Brier improved **0.1417 → 0.1383**; exponential item-local calibration Brier changed **0.1285 → 0.1284**. All 12 targets received updates in both paths.
- This is a narrow synthetic robustness check, not proof that the calibration rule is optimal for real learners. It tests that partial evidence is represented proportionally and does not cause a catastrophic calibration shift. More realistic confidence noise, missing outcomes, changing retention rates and timing drift remain untested.
- Exact test head: `f2fe4f5dd5de5fc91cf969c25c343221a41d93d2`. Frontend/browser workflow [#50333603114](https://github.com/AIGsniperYt/neuronet/actions/runs/50333603114): **1,482 assertions passed, 0 failed**, all configured browser journeys including Scheduler evidence-triggered replanning, durable source watermarks, and Todo/commitment lifecycle replanning. Qt build [#50333603143](https://github.com/AIGsniperYt/neuronet/actions/runs/50333603143) and Ubuntu 24.04/26.04 package/install/native Scheduler smoke tests [#50333603160](https://github.com/AIGsniperYt/neuronet/actions/runs/50333603160) passed.
- No production predictor or live SRS behaviour changed. Next: test noisy confidence reports, missing outcomes, changing learner rates and timing drift; explicitly evaluate uncertainty/abstention before considering any live scheduling effect.

## 18 December 2026 — noisy reports and missing outcomes

- Added a deterministic stress case combining omitted outcomes (every fifth event) and noisy reports (every seventh report flips a confident `easy`/`didnt_know` label; `kinda` remains partial). Calibration updates use the reported label, while evaluation scores forecasts against the underlying simulated outcome.
- 135 of 168 potential events remained scorable after omissions. Compared with the clean partial-outcome fixture, fixed-3d item-local calibration Brier was **0.1383 clean / 0.1379 noisy+missing** and MAE **0.2980 / 0.2963**. Mean final interval multiplier was **1.0840 / 1.0833**.
- The noisy/missing case did not destabilise the bounded interval multiplier in this fixture. The slightly better scores are not evidence that noise helps; they reflect this deterministic sample and must not be over-interpreted. This is synthetic robustness evidence only, not real-learner validation.
- Exact test head: `8c7df9fd8203d63df009d98d5450ce5f0f9af310`. Frontend/browser workflows [#50334289992](https://github.com/AIGsniperYt/neuronet/actions/runs/50334289992) and [#50334296123](https://github.com/AIGsniperYt/neuronet/actions/runs/50334296123) each passed **1,483 assertions, 0 failures**, all configured browser journeys. Qt build [#50334295827](https://github.com/AIGsniperYt/neuronet/actions/runs/50334295827) and Ubuntu 24.04/26.04 package/install/native Scheduler smoke tests [#50334295739](https://github.com/AIGsniperYt/neuronet/actions/runs/50334295739) passed.
- No production predictor or live SRS behaviour changed. Next: test time-varying retention rates and delayed retrievals; add confidence intervals/abstention and evaluate whether the policy should ever defer a prediction rather than force an interval.
