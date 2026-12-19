# NeuroNet implementation handoff — 18 December 2026

## Current integration candidate

- Repository: `AIGsniperYt/neuronet`
- Integrated branch: `integration/learning-loop-stack`
- Integration PR: [#76 — assemble prerequisite and Scheduler learning loop](https://github.com/AIGsniperYt/neuronet/pull/76)
- Latest verified application/test head: `ade0a255346714165e78045b0aec6e2238807347`.
- PR #76 targets `test/memory-policy-regression-baseline`; it is still draft and unmerged.
- Frontend PR [#24](https://github.com/AIGsniperYt/neuronet/pull/24) remains the separate draft release vehicle targeting `main`. Paired backend PR [#10](https://github.com/AIGsniperYt/neuronet-backend/pull/10) is in the separate `AIGsniperYt/neuronet-backend` repository, open/draft at head `e6e9ad50640d99333ab3ab4c5abf6826ad51c1d6`; backend workflow [#50142766913](https://github.com/AIGsniperYt/neuronet-backend/actions/runs/50142766913) passed the collection-contract tests, while the deployed Render API smoke step was skipped. No merge, deployment, main-branch modification or live cloud round-trip is claimed.
- PR #76 currently contains the integrated learning-target/prerequisite, exam-question, Memory, Todo, Tracker, Scheduler and native Qt work, plus the current acceptance/evaluation additions.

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
- Todo/commitment lifecycle acceptance now covers deadline retirement and task completion, off-subject and completed-task metadata no-ops, recurring commitment add/complete/skip/undo, and the rule that recurring commitments remain date-level obligations rather than invented clock-time hard blocks.
- A materiality regression proves unrelated learner-profile preference/timestamp edits do not stale a plan, whether Scheduler is reopened or remains mounted. Actual availability changes still trigger replanning.
- A seven-day mixed-learning scenario now exercises the real mixed planner across irregular Saturday–Friday availability. It checks date-specific available capacity, short/zero windows, whole-session placement and unique item assignment.
- A second seven-day case proves future-dated Memory reviews enter only on their due local date, then remain excluded after assignment on earlier days. It exercises the real Memory candidate projection inside the mixed planner rather than a hand-authored candidate list.
- A third seven-day case puts three due Memory reviews against a ten-minute daily window. It verifies that only the work that actually fits is scheduled, and the remaining due review is reconsidered on the next available day rather than lost or duplicated.
- The complete source-watermark evidence matrix now checks every material first-pass field, privacy-preserving free-text exclusion, repair progression/resolution, future-obligation identity and retirement, and stopped-versus-completed terminal state. The suite is 13/13; the additional four cases were recovered from PR #51 after a file-level comparison showed they were missing from the integration branch.

### Native desktop
- The Qt package smoke test opens the actual Scheduler UI inside Qt WebEngine rather than stopping after homepage load.
- Smoke-test runs use Qt test-mode storage, isolated from the developer's real learner profile. The workflow asserts the Scheduler-opened result.
- The Ubuntu 26.04 amd64 package artifact is available from [workflow #50240929199](https://github.com/AIGsniperYt/neuronet/actions/runs/50240929199) as `neuronet-linux-ubuntu-26.04-amd64-deb` (artifact ID `17201562241`), expiring 1 January 2027. Package version `0.1.3`; SHA-256 `e52446cda49505815f7e7140de5164f3c55680103020c4d9a612bf0e97d12fc2`.

## Exact-head verification — `83569b77`

- Frontend workflow [#50240924683](https://github.com/AIGsniperYt/neuronet/actions/runs/50240924683): **1,439 assertions passed, 0 failed**; full IndexedDB recovery/cross-tab suite and all configured authenticated browser journeys passed.
- Scheduler horizon scenario matrix: **8/8**. The new seventh-day mixed-planner case passed against the real `buildMixedLearningSessionPlan` plus horizon placement policies.
- Scheduler policy suites include horizon day planning 25/25, adversarial revision manifest 25/25, revision reservation 9/9, replan triggers 13/13, source watermarks 13/13, source-watermark materiality 7/7 and revision diff 9/9.
- Browser acceptance passed for the mixed Memory/Exam workflow, target mapping lifecycle, failed/partial/repaired/missed session replanning, future-obligation re-entry and retirement, prerequisite gates, Todo essential-floor overrides, deadline clearing, Todo/commitment lifecycle, meaningful source changes while Scheduler was closed, account isolation and interrupted restore recovery.
- Qt desktop build [#50240929230](https://github.com/AIGsniperYt/neuronet/actions/runs/50240929230): passed.
- Qt Debian package [#50240929199](https://github.com/AIGsniperYt/neuronet/actions/runs/50240929199): Ubuntu 24.04 and 26.04 package jobs passed, including install and native Scheduler-navigation smoke tests.

### Retention predictor benchmark — synthetic, not learner evidence

The chronological benchmark is now registered in the full test harness and passed its seven checks. It performs 72 rolling-origin synthetic forecasts; the experimental model produced 69 available forecasts (95.8% coverage), scored on 69 paired rows against both a fixed three-day half-life and a same-context empirical pooled baseline.

| Measure (lower is better) | Experimental model | Fixed 3-day | Empirical pooled |
|---|---:|---:|---:|
| Brier score | 0.2372 | 0.2350 | **0.2075** |
| Mean absolute error | 0.4374 | 0.4284 | **0.4114** |
| Calibration gap | 0.0547 | 0.0577 | **0.0153** |

On this deliberately synthetic fixture, the empirical pooled baseline beats the experimental model on all three measures. This is a useful warning against assuming that the more sophisticated predictor is better. It is not evidence that the baseline is superior for real learners; the fixture and the 1/0.5/0 scoring convention are synthetic and provisional. No live SRS, due dates or Scheduler decisions were changed by this benchmark.

## Exact-head verification — `f284e8a3` (18 December 2026)

- Frontend/browser workflow [#50243767074](https://github.com/AIGsniperYt/neuronet/actions/runs/50243767074): **1,441 assertions passed, 0 failed**; IndexedDB recovery/cross-tab suite passed; every configured real-browser journey passed, including account lifecycle, structured marking, Tracker analytics, Learning Targets, Todo checklist timing, Scheduler revision history, evidence-triggered replanning, Todo/commitment lifecycle replanning and durable source-watermark changes.
- Essential-work classifier policy v2: **19/19** pure-policy checks passed. Assessment dates are now rejected unless accompanied by an explicit confirmation/provenance object (`confirmed: true`, source type `official` or `learner-confirmed`, and a non-empty stable source ID); only valid date-only `YYYY-MM-DD` values are accepted. The evidence object is retained in the decision result.
- A stale browser assertion still expected policy v1 after the deliberate version increment. The exact-head workflow exposed it; the assertion was corrected to v2 and the complete frontend/browser workflow then passed.
- Qt desktop build [#50243767084](https://github.com/AIGsniperYt/neuronet/actions/runs/50243767084): passed.
- Qt Debian package [#50243767064](https://github.com/AIGsniperYt/neuronet/actions/runs/50243767064): Ubuntu 24.04 and 26.04 package builds, installs and native Scheduler-navigation smoke tests passed.

### Assessment calendar — integrated on the current branch

- Canonical date-only assessment records now persist in IndexedDB (DB_VERSION 28) with subject ID, explicit learning-target IDs, lifecycle status and provenance. Save/restore validates both subject and target endpoints.
- Backup schema v17 exports/imports assessments. Account replacement bundles and local sync-record counts include the collection; mutations enter the generic sync outbox. The paired backend Worker feature branch adds the nineteenth collection to the allowlist and generic replacement/upsert tests.
- Scheduler now has a learner-facing calendar for creating/editing confirmed dates, explicit target mapping, notes and completed/cancelled status. Only active, confirmed, explicitly mapped assessments influence target urgency; completed, cancelled, past, unconfirmed, unmapped and out-of-window records contribute zero.
- The shared priority policy uses a provisional 28-day preparation window and maximum contribution 80. Scheduler passes assessment records into today's plan and every future horizon day. The date/status/target-mapping source watermark triggers explicit replanning; title/notes-only edits do not.
- Immutable plan revisions retain target-level priority factors and a compact assessment urgency explanation, including selected assessment ID/date and days remaining. This remains inspectable even when a day has no scheduled session.
- The browser journey now creates a mapped assessment, verifies that the existing plan becomes stale, rebuilds, and checks the persisted target urgency and source watermark. Frontend workflow [#50253603890](https://github.com/AIGsniperYt/neuronet/actions/runs/50253603890): 1,473 assertions passed, all configured browser journeys passed. Qt build [#50253603832](https://github.com/AIGsniperYt/neuronet/actions/runs/50253603832) and Ubuntu packages [#50253603782](https://github.com/AIGsniperYt/neuronet/actions/runs/50253603782) passed. Backend contract [#50253244216](https://github.com/AIGsniperYt/neuronet-backend/actions/runs/50253244216) passed.
- Still outstanding: official timetable importer/source verification, empirical calibration of the 28-day/80-point profile, and live cross-device cloud acceptance after paired frontend/backend release. No merge or deployment.

## Release and repository boundary

- PR #76 is a draft integration candidate, not a release.
- Frontend PR #24 still targets `main`; paired backend PR [#10](https://github.com/AIGsniperYt/neuronet-backend/pull/10) remains a separate draft. The sync contract must be reviewed as a pair before deployment. The backend's collection-contract test passed, but its deployed Render API smoke step was skipped; no deployed collection-contract expansion or live cross-device sync is claimed.
- Open PRs at this checkpoint: #76, #75, #74, #73, #72, #69, #68, #67, #66, #64, #63, #62, #61, #57, #52, #51 and #24. Their overlap/stack relationships still need deliberate reconciliation; do not merge or close them by inference.
- The acceptance work from #52 and benchmark work from #62 have been incorporated into #76 and verified there, but their source PRs remain open pending final diff/review reconciliation.
- PR #51's four missing session-evidence/future-obligation watermark cases were recovered and added; its policy suite is now 13/13. PR #57's older generic unknown-evidence test is superseded by stronger explicit no-evidence/unmarked-attempt and comparable-unsuccessful-evidence cases. PR #61's revision-diff behaviour and PR #63's Tracker analytics are covered by the integrated implementation/browser journeys; PR #63's suite also includes append-only correction coverage. PR #75's 22-case priority policy test file is byte-for-byte identical in #76.
- The remaining stacked implementation/acceptance slices (#64, #66, #67, #68, #69, #72, #73 and #74) are represented in #76 through the integrated Scheduler, structured marking, prerequisite storage/UI/gating, and native acceptance paths. Their source PRs have inclusion notes with test evidence; they remain open until final review and owner-approved closure.
- Open issues and historical branches have not been fully triaged. Do not delete branches speculatively.
- Delivery ledger remains issue [#27](https://github.com/AIGsniperYt/neuronet/issues/27). Its fixed 536-item denominator is unchanged.

## Next work — ordered by dependency

1. **Real local first-use acceptance:** install the Ubuntu 26.04 package on the owner's machine, sign in or use an isolated test account, create a subject/target, map Memory and Exam practice, build a Scheduler plan, complete a mixed session, inspect Tracker/history, restart the app and verify persistence. This is not replaced by the CI smoke test.
2. **Broader seven-day populations:** add realistic competing deadline and learner-capacity trajectories, missed sessions and recovery, irregular availability and horizon stability. The new matrix case verifies date-specific capacity/placement; it does not by itself validate educational outcomes.
3. **Policy evaluation:** compare current priority decisions with simple due-date/obligation and breadth/coverage baselines; retain reproducible bounded ablations. Investigate why the synthetic empirical retention baseline outperforms the current model before considering any live policy change.
4. **PR and issue reconciliation:** inspect open PR diffs/review threads against #76 and the fixed ledger; identify genuinely unique work versus already integrated duplicates. Do not close source PRs until exact inclusion and review status are confirmed.
5. **Paired cloud release gates:** owner-approved review/merge of frontend and backend, Worker deployment, live round-trip for every added collection, second-device observation, two-account isolation, offline recovery, conflict/account-switch tests, backup/restore and rollback evidence. None is complete yet.

## Non-negotiable behaviour

- Preserve canonical source records and source-native evidence.
- Unknown values remain unknown; never turn missing marks/confidence/availability into invented values.
- Saved revisions are immutable; a learner explicitly chooses to rebuild.
- Keep explanations tied to actual decision factors and retain inspectable provenance.
- No merge, deployment, main-branch change, data migration or branch deletion without explicit owner approval.


## Exact-head verification — `95a70091` (18 December 2026)

- Integrated application/test head: `95a700914e998df6c7cd1585968b72f7dd0d0dca`.
- Frontend/browser workflow [#50245802922](https://github.com/AIGsniperYt/neuronet/actions/runs/50245802922): **1,441 assertions passed, 0 failed**; IndexedDB recovery/cross-tab tests and every configured browser acceptance journey passed.
- The Scheduler replanning browser journey now includes the PR #61 legacy-revision regression: a newer revision without source watermarks must not hide the latest comparable watermark-bearing revision. The test fixture runs after the LearningSession lifecycle scenarios so its deliberately future-dated legacy timestamp cannot interfere with their latest-revision assertions.
- Qt desktop build [#50245802988](https://github.com/AIGsniperYt/neuronet/actions/runs/50245802988): passed.
- Qt Debian package [#50245802951](https://github.com/AIGsniperYt/neuronet/actions/runs/50245802951): Ubuntu 24.04 and 26.04 packages both built, installed and passed native Scheduler-navigation smoke tests.
- PR #61's underlying watermark-baseline behaviour was already present in the integrated Scheduler; this pass closed the missing browser-regression coverage. PR #64 and #73 outcome-to-plan acceptance additions and PR #74 future-obligation/Scheduler acceptance additions are represented in the integrated files. PR #75's shared priority policy and pure test file remain byte-identical; its mixed-planner integration has since evolved.
- The inspected source PRs have no unresolved inline review threads. They remain open pending the full queue reconciliation and owner-approved closure; no source PR was merged or closed.
- PR #76 remains draft/unmerged. Frontend PR #24 and backend PR #10 remain draft. No deployment, main-branch change, data migration or live cross-device sync is claimed.


## Exact-head verification — `e364ca64` (18 December 2026)

- Integrated application/test head: `e364ca64bc89f5ed82012cfc44c6b0f672d82e5a`.
- Frontend/browser workflow [#50246294151](https://github.com/AIGsniperYt/neuronet/actions/runs/50246294151): **1,446 assertions passed, 0 failed**; IndexedDB recovery/cross-tab tests and every configured browser acceptance journey passed.
- A backup-contract audit found that `src/main.js` already exported/imported both `examQuestionMarkingRevisions` and `learningTargetPrerequisites`, but `src/schema.js` did not list them among the arrays it validates/defaults. Added both to the schema collection contract and tests for defaulting, preservation and non-array rejection. `SCHEMA_VERSION` remains 16 because these fields were already emitted by schema-16 exports; this corrects validation coverage without changing the serialized shape.
- Qt desktop build [#50246294293](https://github.com/AIGsniperYt/neuronet/actions/runs/50246294293): passed.
- Qt Debian package [#50246294148](https://github.com/AIGsniperYt/neuronet/actions/runs/50246294148): Ubuntu 24.04 and 26.04 package builds, installs and native Scheduler-navigation smoke tests passed.
- Cross-repository verification: backend PR #10's actual Worker allowlist and replacement/upsert tests already include all seven new collections, including `learningTargetPrerequisites`. Its PR description and runbook had stale five/six-collection counts; these are corrected on backend PR #10's docs branch (head `4ce7122a48a487411ffde13fe6fca56ed2cd0896`). The intended paired contract is **18 collections** (11 deployed + 7 additions), not 16 or 17.
- The backend Worker code's existing validation workflow [#50142766913](https://github.com/AIGsniperYt/neuronet-backend/actions/runs/50142766913) passed on code head `e6e9ad50640d99333ab3ab4c5abf6826ad51c1d6`; the subsequent backend changes were documentation-only. The deployed Render API smoke step was skipped. No live Worker round-trip or cross-device sync is claimed.
- PR #76 remains draft/unmerged; frontend PR #24 and backend PR #10 remain draft. No merge, deployment, main-branch change or data migration has been performed.


## Assessment model and priority-policy tranche — `ade0a255` (18 December 2026)

- Application/test head: `ade0a255346714165e78045b0aec6e2238807347`.
- Frontend/browser workflow [#50247655009](https://github.com/AIGsniperYt/neuronet/actions/runs/50247655009): **1,473 assertions passed, 0 failed**; all configured browser acceptance journeys passed.
- Qt desktop build [#50247655213](https://github.com/AIGsniperYt/neuronet/actions/runs/50247655213): passed.
- Qt Debian packages [#50247655136](https://github.com/AIGsniperYt/neuronet/actions/runs/50247655136): Ubuntu 24.04 and 26.04 builds, installs and native Scheduler-navigation smoke tests passed.
- Added canonical date-only assessment model with required subject, title, explicit target IDs, active/completed/cancelled lifecycle and provenance. Official provenance requires an HTTPS source and verification timestamp; no official timetable importer is implemented.
- Added a target-scoped assessment urgency signal and connected it to the shared target-priority resolver and mixed-session planner. It applies only to confirmed active assessments explicitly linked to that target in the same subject. Completed/cancelled, past, unconfirmed, unmapped and out-of-window assessments contribute zero.
- Provisional synthetic profile: 28-day preparation window and maximum contribution 80. The scenario matrix confirms 14-day contribution 40 remains below current due/application-gap factors; 7-day contribution 60 overtakes those ordinary factors; assessment-day contribution 80 remains below learner-selected 100 and unfinished-obligation 125. This is a transparent scenario-constrained starting point, **not empirically calibrated** against observed learner outcomes.
- Important boundary: the model and shared planner policy are implemented and tested, but Scheduler does not yet have a persistent assessment collection/editor. No assessment dates are currently loaded from a calendar, no assessment source watermark/replanning trigger is active, and the new model is not yet included in backup or cloud sync.
- Next implementation tranche: IndexedDB persistence and validation, backup schema v17, generic sync outbox + backend Worker allowlist (the paired contract would grow from 18 to 19 collections), Scheduler assessment editor/list, and assessment source-watermark/replanning acceptance. Keep the backend/frontend release boundary intact; no merge or deployment.


## Learner-reported daily readiness and workload calibration — 18 December 2026

- Integrated Scheduler control for **unknown / lower / typical / better-than-usual** readiness. The learner's same-day report is distinct from the historical capacity anchor derived from completed learning activity.
- Daily workload envelope policy **v3** applies a provisional `lowReadinessTargetFactor = 0.8` to the normal suggested target on a lower-readiness day. It does not alter the longer-run observed capacity anchor; it does not reduce the explicit essential-work floor; and the hard availability ceiling remains authoritative. If essential demand exceeds the available ceiling, the unmet conflict remains visible.
- Typical/unknown readiness retains the normal recommendation. Better-than-usual readiness does **not** automatically increase the target: an extra workload band still requires an explicit learner choice and is separately capped by useful remaining work, hard availability, sufficient/stable history and the minimum-efficiency setting. Lower readiness withholds stretch.
- Changing the readiness report after a plan is built now marks the displayed plan stale and requires an explicit rebuild. The manual replan trigger is validated and retained in the append-only revision; the revision records readiness, normal and adjusted capacity targets, observed anchor, stability evidence, workload bands and human-readable reasons even when there are no timed sessions.
- Real-browser acceptance verifies the readiness control, stale-plan invalidation, explicit rebuild and persisted trigger/workload snapshot. Daily workload envelope tests: **14/14**; seven-day/daily workload scenario matrix: **17/17**; full model/schema suite: **1,468 assertions passed, 0 failed**.
- Exact integrated head: `b5c5253832c423f09ec9bb0f8b52b4ae1df849db`. Frontend/browser workflow [#50253603890](https://github.com/AIGsniperYt/neuronet/actions/runs/50253603890), Qt build [#50253603832](https://github.com/AIGsniperYt/neuronet/actions/runs/50253603832), and Qt Linux packages [#50253603782](https://github.com/AIGsniperYt/neuronet/actions/runs/50253603782) passed.
- The 0.8 factor is an initial transparent policy setting, not an empirically learned personal coefficient. It must be calibrated against actual learner outcomes before being treated as personalised. No merge or deployment.

## Superseding integration checkpoint — `225ab77e` (18 December 2026)

This section supersedes earlier checkpoint statements above wherever they describe the assessment calendar, daily readiness, or retention calibration as unimplemented. Those entries remain as historical records of the state at their respective commits.

- Current integrated application/test head: `225ab77ec11e2c43462bf172f7b21e7546f994f0`.
- Integration PR #76 remains draft and unmerged. Frontend release PR #24 and paired backend PR #10 remain separate draft release vehicles. No merge, deployment, main-branch change, or live cross-device sync is claimed.

### Assessment calendar is now a real Scheduler source

- Canonical date-only assessment records persist in IndexedDB (DB_VERSION 28), with subject scope, explicit learning-target mapping, confirmed provenance, notes, and active/completed/cancelled lifecycle.
- Assessment records are included in backup schema v17, restore validation, account replacement, local sync outbox and record counts. The paired backend Worker contract includes the nineteenth collection; backend PR #10 remains the separate release boundary and no live cloud round-trip is claimed.
- Scheduler loads assessments into today's and future-horizon planning. Only confirmed, active, future assessments explicitly mapped to a target in the same subject contribute urgency. Status/date/target changes stale the current plan and require an explicit rebuild; title/notes-only changes do not.
- The 28-day preparation window and 80-point ceiling remain provisional scenario settings, not empirically calibrated. An official timetable importer/source-verification workflow is still outstanding.

### Retention prediction and item-local calibration are now connected to Memory and Scheduler

- Memory retrieval history is converted into right-censored successful intervals and interval-censored failure observations. The predictor is explicitly provisional and keeps its evidence scope/context visible; a target without a confident-retrieval anchor returns no forecast rather than inventing one.
- At a planned Memory item's first-pass outcome, the Scheduler evaluates the prior saved forecast against the learner's grade and records the new forecast for the next SRS-proposed review. Context/time-incomparable observations are retained as excluded evidence, not used as prediction errors.
- Per-target calibration is rebuilt deterministically from immutable LearningSession events. Weighted prediction-error EWMA begins adjusting only after the configured minimum effective evidence; movement is gradual and bounded. Returning to an earlier multiplier is recorded as convergence evidence. Replays retain diagnostics for malformed events and snapshot mismatches.
- Calibrated retention risk is a bounded Scheduler priority contribution (default maximum weight 15). It does not modify Memory's stored S/D/U state or next-review timestamp. If the forecast is unavailable, its contribution is zero and the native Memory priority remains intact.
- Immutable Scheduler plan revisions now preserve each selected Memory item's forecast availability/reason, model version, retention-risk policy version, probability/risk where available, interval multiplier, calibration observation count, evidence references, and contribution to the effective priority. A browser regression verifies cold-start no-anchor behaviour and the retained policy version.
- Synthetic benchmark results remain a caution, not validation: the empirical pooled baseline previously outperformed the experimental predictor on the synthetic fixture. Do not describe the predictor as empirically superior or silently promote its settings. Evaluate it against real, consented learner evidence and simple baselines before changing its influence.

### Latest exact-head verification

- Frontend/browser workflow [#50317187490](https://github.com/AIGsniperYt/neuronet/actions/runs/50317187490): **1,476 assertions passed, 0 failed**; IndexedDB recovery/cross-tab suite and all configured real-browser journeys passed, including the Scheduler assessment, readiness, prerequisite, evidence-replanning and durable source-watermark paths.
- Qt desktop build [#50317187508](https://github.com/AIGsniperYt/neuronet/actions/runs/50317187508): passed.
- Qt Linux package [#50317187484](https://github.com/AIGsniperYt/neuronet/actions/runs/50317187484): Ubuntu 24.04 and 26.04 packages built, installed and passed the native Scheduler-navigation smoke test.
- The final acceptance still requires learner-operated first-use/persistence/restart testing on the owner's Kubuntu machine. Cloud deployment/live sync and official timetable import remain separate gates.
- The current source branch remains an integration candidate only. No source PRs were merged or closed, no deployment was performed, and no user data was migrated.
