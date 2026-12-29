# Audit packet: learning-memory-topics

**Status: COMPLETE — GPT-6 instance (learning-memory-topics).**  
**Comparison:** `main@bed2c7018a5140d1b5d33d8c926ea1018c556715` → `integration/learning-loop-stack@882e08759074164ba6197c502939bb0509e16f75`.  
**Scope:** all 53 assigned paths. Product code was not modified by this audit.

## Executive verdict

The packet contains two distinct strands that should not be conflated:

1. **Topic maintenance is a real regression in this branch.** Main already had a canonical Topics tool with manual revision history *and* optional/automatic maintenance events from completed tasks, exam attempts/custom-test sessions, and Memory sessions. The branch removes that integration layer and its prior test coverage, replacing it with a smaller, subject-owned topic record and self-reported revision-event model. It also makes subject association mandatory. The result is not a faithful replacement for the user's intended “last revised” maintenance system.
2. **The Memory/learning research is potentially valuable, but is an experimental policy layer, not a validated replacement for live SRS.** The branch usefully extracts the existing Memory heuristic, records privacy-conscious evidence, builds mixed Memory/exam micro-sessions, and prototypes recall prediction/calibration. Several modules explicitly say they do not change live SRS. Preserve these as a quarantined research/deferred layer; do not merge the whole stack or let experimental scores silently control revision intervals.

The strongest reusable ideas are: immutable learner-reported evidence with provenance; explicit separation of activity from mastery; a resumable first-pass/repair lifecycle; short-session allocation with availability as a hard ceiling; within-activity percentile normalisation before comparing unlike priorities; topic-coverage balancing; and a censored-observation survival baseline with per-item calibration. All need integration and empirical validation before operational use.

## High-confidence findings

### LMT-1 — Topic maintenance capability loss (critical; restore/adapt)

Main's `topicMaintenance.js` implemented task/exam/Memory activity builders, linked-topic filtering, ask/auto preferences, deterministic activity IDs, deduplication, and revision-origin evidence. Main's `topicsModel.js` normalised topics and revisions, retained revision history, and exposed maintenance evidence summaries/removal helpers. `topicsTool.js` exposed topic creation/editing, subject filtering, manual revision recording, and maintenance provenance/outcome labels. The old system deliberately distinguished manual revision from auto-maintenance and did not claim either meant mastery.

The branch removes `topicMaintenance.js`, `topicsModel.js`, `topicsTool.js`, and `tools/topics.html`; the new `topicModel.js` only creates subject-owned topic records and learner-reported revision events. `topicRevisionPolicy.js` recommends revisions using elapsed time, priority, weakness, assessment proximity and linked practice evidence, but the practice evidence is explicitly activity-only. There is no equivalent task/exam/Memory completion-to-revision event pipeline or ask/auto preference layer in this packet. The new model's mandatory `subjectId` also rejects unassigned topics that main allowed.

**User effect:** revision history can stop reflecting real work completed inside NeuroNet; students must self-report or may miss maintenance updates. This directly weakens the intended topic backlog/last-revised maintenance feature.  
**Recommendation:** restore the old Topics model/tool and maintenance event builders as the baseline. Adapt new topic-level evidence/recommendation policies as a separate advisory layer. Keep manual external revision available. Do not treat a Memory/exam attempt as proof that a whole topic was revised or mastered.

### LMT-2 — Revision policy is advisory and under-calibrated (high)

`topicRevisionPolicy.js` combines elapsed days, topic priority, weakness, assessment urgency, and evidence counts. It emits reasons and diversifies recommendations by subject. Good explainability. However the score mixes raw day counts, arbitrary priority offsets, and assessment contribution; it is a ranking heuristic, not a calibrated probability or spaced-repetition interval. It uses UTC `toISOString().slice(0,10)` for its default assessment date while topic event summaries derive local calendar days, creating a potential near-midnight date-boundary mismatch. The caller must supply a consistent local date key.

**Recommendation:** keep as an explainable “suggest what to revisit” ranking only, make local date semantics consistent, and tune weights against real revision outcomes before allowing it to schedule automatically.

### LMT-3 — Evidence design is privacy-conscious, but still self-reported (high)

`src/learningEvidence.js` stores grades, timings, before/after Memory state, profile delta, context IDs and model provenance without card prompt/answer text. Grade interpretation explicitly identifies the source as learner-reported. This is a sound event-ledger shape. It records both observed response time and the bounded time used by SRS, which is valuable for later analysis. However the event captures mutable before/after snapshots and a top-level profile delta; consumers must not interpret these as independently verified ability or causal model effects.

`topicEvidencePolicy.js` projects Memory/exam activity onto explicitly linked topic IDs and labels it activity, not mastery. That distinction is correct. The Memory evidence builder only sees topic IDs in the event context; missing or stale links mean evidence is not attributed.

**Recommendation:** keep the provenance contract and privacy minimisation. Preserve raw events immutably, document the self-report limitation, and make topic association explicit and auditable.

### LMT-4 — Mixed sessions and repair sweep are useful architecture, not live product parity (high)

`learningSessionLifecycle.js` defines a bounded resumable state machine (ready/active/paused/completed/stopped), tracks first-pass outcomes, repair attempts and future obligations, and keeps activity outcomes separate. `sessionRepairPolicy.js` selects incorrect/partial/explicit-follow-up and optional uncertainty candidates for a finite repair sweep. `sessionProgressPolicy.js` correctly distinguishes first-pass completion, queue exhaustion, and an in-flight current item.

`mixedLearningSessionPolicy.js` composes Memory and scoped exam-question candidates. It avoids comparing native priority scores directly by converting them to within-activity percentile ranks, then applies explicit provisional exam/future-obligation bonuses. It makes missing duration estimates visible instead of inventing them. It also feeds explicit topic IDs into the coverage-breadth ranking. These are strong, inspectable design decisions.

**Risk:** the fixed bonuses (exam +0.08, future obligation +0.18) and coverage factor (1/\sqrt{1+n}) are policy choices without demonstrated calibration. Percentiles depend on the candidate pool: adding/removing candidates can change a candidate's cross-activity position even when its own evidence is unchanged. A finite session state machine does not by itself prove browser/Qt persistence, resume behaviour or a complete user-facing workflow. The lifecycle and repair modules describe a pure foundation; integration must be checked elsewhere.

**Recommendation:** keep/adapt the pure policies for later integration. Retain user control over scope and session length; log why items were selected/deferred. Validate pool-sensitivity, interruption/resume, duplicate outcomes, and future-obligation lifecycle before shipping.

### LMT-5 — Retention predictor is research, not a replacement SRS (high)

`retentionPredictionModel.js` implements an interpretable exponential-survival baseline. Confident “easy” recall is treated as right-censored evidence; subsequent partial/failure is interval-censored, and repeated failures inside one unresolved interval are not counted as independent events. The code itself acknowledges constant-hazard limitations and self-rated grades are not ground truth. `retentionCalibrationPolicy.js`, `retentionSessionAdapter.js`, and `retentionCalibrationHistory.js` add forecast evaluation, bounded per-item interval multipliers, event replay and snapshot diagnostics. `memoryCandidatePolicy.js` can add forecast risk to candidate priority but does not itself alter live SRS state.

**Risks:** exponential survival assumes a constant hazard; a tiny or biased set of learner-reported observations can be misleading. Calibration options and bounds are hand-selected. Replay correctness depends on immutable, complete session events and deterministic event ordering. The model's output should not be presented as an objective probability of a learner's ability.

**Recommendation:** defer as an opt-in research branch behind feature flags. Keep forecast, evaluation and calibration provenance. Require minimum evidence, baseline comparisons, calibration plots, subgroup/context checks and rollback before using forecasts to change intervals.

### LMT-6 — Learner profile adapts many coupled parameters (medium/high)

`learnerProfilePolicy.js` extracts the existing heuristic's defaults/normalisation/update logic. It adjusts learning speed, stability gain, forgetting resistance, noise tolerance, expected trials, repetition range, heap sensitivity and phase thresholds from grade, timing, stability change and heap size. The extraction comment says it preserves pre-M1 behaviour. This is useful for regression isolation, but the targets and smoothing coefficients are heuristic and several parameters are updated from the same small observation, making them coupled and hard to interpret.

**Recommendation:** preserve the extraction/regression tests, but do not equate a profile update with validated personalisation. Prefer fewer independently interpretable parameters until outcome data supports the extra degrees of freedom.

### LMT-7 — Memory queue scoping is safely fail-closed (medium)

`memoryQueueScopePolicy.js` leaves standalone queues unchanged, restricts scheduler-launched queues to the exact target, and returns an empty queue if a scheduler session lacks a target. This is a good isolation boundary. The adapter depends on callers supplying the right target identity.

**Recommendation:** keep, with integration tests for card/analysis/quote IDs and stale scheduler context.

## Per-path accounting

All 53 assigned paths were checked at the stated source or baseline ref. File-level disposition follows.

### Source additions/modifications (21 paths)

| Path | Purpose / observed delta | Recommendation |
|---|---|---|
| `src/learningEvidence.js` | Versioned, prompt-free learner-reported Memory event and learner-profile delta. | **KEEP / adapt** immutable evidence contract. |
| `src/tools/learnerProfilePolicy.js` | Extracts current profile defaults, clamps and heuristic updates. | **KEEP / defer** experimental tuning; regression baseline only. |
| `src/tools/learningCoverageBreadthPolicy.js` | Diminishing-return ordering over explicit topic groups; protects essential/selected/carried work. | **KEEP / adapt** ranking-only; calibrate factor. |
| `src/tools/learningSessionLifecycle.js` | Resumable mixed-session state machine, first-pass and repair outcomes, obligations. | **DEFER** until persistence/UI integration is verified. |
| `src/tools/memoryCandidatePolicy.js` | Read-only projection of due Memory records into explainable candidates; optional retention-risk adjustment. | **KEEP / defer** do not replace live queue. |
| `src/tools/memoryPolicy.js` | Extracted phase, priority, route, state-update and reinsertion rules. | **KEEP** as regression-tested baseline extraction. |
| `src/tools/memoryQueueScopePolicy.js` | Exact-target scheduler scoping; fail-closed missing target. | **KEEP**. |
| `src/tools/memoryTool.js` | Integrates evidence/profile/error-log writes and session progress into existing Memory UI. | **ADAPT** preserve current Memory UX; audit DB persistence and completion hooks before adoption. |
| `src/tools/microSessionPolicy.js` | Daily availability estimate and finite micro-session packing/recovery breaks. | **KEEP / defer** policy prototype; validate with real workload. |
| `src/tools/mixedLearningSessionPolicy.js` | Composes Memory, exam, todo/commitment signals into one workload/session plan. | **DEFER** large orchestration layer; reuse narrow pure policies. |
| `src/tools/retentionCalibrationHistory.js` | Replays prediction evaluations into derived per-target calibration state. | **DEFER** research ledger/cache; preserve replay diagnostics. |
| `src/tools/retentionCalibrationPolicy.js` | Forecast records, evaluation and bounded per-item calibration. | **DEFER** until statistically validated. |
| `src/tools/retentionPredictionModel.js` | Exponential-survival recall forecast from censored retrieval intervals. | **DEFER** research baseline only. |
| `src/tools/retentionSessionAdapter.js` | Bridges Memory session evidence to forecast evaluation/calibration. | **DEFER** with predictor; test event/context matching. |
| `src/tools/sessionProgressPolicy.js` | Separates pending first pass, queue exhaustion and current-card state. | **KEEP / adapt** useful invariant. |
| `src/tools/sessionRepairPolicy.js` | Finite repair sweep for missed/partial/uncertain items. | **KEEP / defer** useful policy; verify no endless requeue. |
| `src/tools/topicEvidencePolicy.js` | Projects explicitly linked Memory/exam evidence to topic activity summaries. | **KEEP / adapt** activity-only, never mastery. |
| `src/tools/topicModel.js` | New required-subject topic record plus learner-reported revision events. | **ADAPT / reject as replacement** restore optional subject and old history contract. |
| `src/tools/topicRevisionPolicy.js` | Explainable topic recommendation score with assessment/evidence signals. | **KEEP / defer** advisory ranking only; fix date semantics/calibrate. |
| `src/tools/topicSessionPlanningPolicy.js` | Topic-linked session planning bridge. | **ADAPT** retain explicit association; ensure it does not infer coverage from subject alone. |
| `tools/memory.html` | Memory UI markup updated for scheduler return/launch and related controls. | **ADAPT** verify every control's JS handler, accessibility and standalone mode. |

### Removed baseline paths (10 paths)

| Path | Main capability removed | Finding / recommendation |
|---|---|---|
| `src/tools/topicMaintenance.js` | Task/exam/Memory event builders, ask/auto preferences, linked-topic filtering, activity dedupe and explanatory messages. | **RESTORE** or port intact; no equivalent in new topic model. |
| `src/tools/topicsModel.js` | Canonical topic normalisation, manual revisions, maintenance origins/evidence, filtering, history and summaries. | **RESTORE/adapt**; new topic model is a different schema and narrower contract. |
| `src/tools/topicsTool.js` | User-facing topic CRUD, subject filter, revision history and manual/auto origin presentation. | **RESTORE/adapt**; new scheduler panel is not equivalent standalone Topics workflow. |
| `tests/e2e_topics_evidence.mjs` | E2E coverage of task/exam/Memory evidence flowing into topics. | **RESTORE/adapt** after maintenance flow returns. |
| `tests/e2e_topics_maintenance_slice2.mjs` | E2E coverage for custom-test session maintenance. | **RESTORE/adapt**; especially important because custom tests are user-required. |
| `tests/e2e_topics_maintenance.mjs` | E2E coverage for topic maintenance workflow. | **RESTORE/adapt**. |
| `tests/tasks-topics-storage.test.mjs` | Combined task/topic storage integration contract. | **RESTORE/adapt**; replace only if equivalent task-topic persistence coverage exists. |
| `tests/topicMaintenance.mjs` | Unit coverage for event builders/preferences/dedupe and topic attribution. | **RESTORE/adapt**. |
| `tests/topics-storage.test.mjs` | Prior topic storage/subject lifecycle and legacy schema behaviour. | **REPLACE with migration parity**, not simply delete; new test coverage does not prove legacy compatibility. |
| `tests/topics.mjs` | Prior topic model and manual/maintenance history contract. | **RESTORE/adapt** with explicit old→new contract tests. |

### New/modified tests and UI (22 paths)

| Path | Coverage observed | Recommendation |
|---|---|---|
| `tests/browser/topic_revision.py` | Browser flow creates a subject/topic from Scheduler and exercises revision recommendation workflow. | **KEEP / extend** task, Memory, exam and custom-test completion paths. |
| `tests/learnerProfilePolicy.mjs` | Profile defaults, normalization and update regression. | **KEEP**. |
| `tests/learningCoverageBreadthPolicy.mjs` | Coverage ordering, protected candidates and invalid inputs. | **KEEP**; add adversarial tie/pool-size tests. |
| `tests/learningEvidence.mjs` | Event/profile-delta validation and timing fields. | **KEEP**; test privacy and immutable persistence. |
| `tests/learningSessionLifecycle.mjs` | Start/pause/resume/first-pass/repair/stop lifecycle. | **KEEP**; add durable reload/replay integration. |
| `tests/memoryCandidatePolicy.mjs` | Candidate projection and optional retention calibration. | **KEEP**; add no-evidence and model-disabled parity. |
| `tests/memoryPolicy.mjs` | Existing Memory heuristic regression. | **KEEP**. |
| `tests/memoryQueueScopePolicy.mjs` | Standalone vs scheduler-scoped queue behaviour. | **KEEP**. |
| `tests/microSessionPolicy.mjs` | Availability budget, estimates, breaks and allocation constraints. | **KEEP**; scenario tests are not real-world validation. |
| `tests/mixedLearningSessionPolicy.mjs` | Mixed Memory/exam planning, priorities, workload and topic coverage. | **KEEP**; test percentile sensitivity and omitted candidate pools. |
| `tests/retentionCalibrationHistory.mjs` | Replay ordering, duplicate predictions and snapshot diagnostics. | **KEEP**; add persistence corruption/rebuild cases. |
| `tests/retentionCalibrationPolicy.mjs` | Forecast/evaluation/update constraints and bounded calibration. | **KEEP**; no evidence of statistical validity. |
| `tests/retentionPredictionBenchmark.mjs` | Synthetic benchmark of retention predictor. | **KEEP as research benchmark**; synthetic performance is not external validity. |
| `tests/retentionPredictionModel.mjs` | Censoring, interval observations and prediction model edge cases. | **KEEP**. |
| `tests/retentionSessionAdapter.mjs` | Session-to-calibration bridge and matching assumptions. | **KEEP**; add event replay integration. |
| `tests/sessionProgressPolicy.mjs` | First-pass and queue progress invariants. | **KEEP**. |
| `tests/sessionRepairPolicy.mjs` | Repair selection and uncertainty handling. | **KEEP**; test repeated failure termination. |
| `tests/topic-storage.test.mjs` | New DB v33 topic store, subject ownership, uniqueness, sync outbox and event/evidence persistence. | **KEEP / extend** with upgrade from actual main DB and preservation of old revisions. |
| `tests/topicModel.mjs` | Subject-owned topic and revision-event normalisation. | **KEEP / adapt** add optional/unassigned subject parity if requirement retained. |
| `tests/topicRevisionPolicy.mjs` | Recommendation ordering and reason signals. | **KEEP**; add timezone-boundary tests. |
| `tests/topicSessionPlanningPolicy.mjs` | Topic-aware session planning. | **KEEP**; verify actual UI integration. |
| `tools/memory.html` | Modified Memory launchpad/session UI. | **ADAPT**; see source-path register above. |

## Cross-cutting dependencies and integration checks

- The new learning stack relies on source-native Memory cards/analysis, exam question evidence, explicit topic links, task/commitment projections and scheduler workload policies. It is not an isolated “SRS tool”.
- `learningEvidence.js` is imported by Memory; the new retention adapter depends on its event schema. Schema/version changes need explicit compatibility handling.
- `topicRevisionPolicy.js` depends on assessment priority and topic evidence policies. Topic revision events and exam/Memory evidence are different streams and should remain distinguishable in UI.
- The removed Topics model imported subject utilities and the old custom-test/question/attempt models. Its removal therefore also removed direct maintenance attribution for custom tests; this is not replaced by the new subject-owned topic model.
- The packet's `topic-storage.test.mjs` asserts DB version 33 and topic account-data sync. The previous main topic tests exercised DB v28 and legacy topic records. The storage test does not, by itself, prove that existing users' v28 topic history is losslessly migrated.
- The packet's own test `topics-storage.test.mjs` (new spelling) demonstrates that a legacy v23 database's learnerProfiles/learningEvidence stores and outbox entries are removed during upgrade. That is an explicit discard of those experimental records in that migration fixture, not a preservation strategy. This overlaps the persistence-sync packet; reconcile with its finding before any rollout.
- No test in this packet establishes that the new learning-session lifecycle is durably resumed after browser reload or native Qt restart. Pure policy tests do not prove end-to-end product wiring.

## Prioritised salvage plan

1. **Restore Topics maintenance parity first:** bring back the old manual topic workflow and task/exam/Memory/custom-test event attribution. Keep the user's ability to record external revision. Make automatic attribution opt-in and explain exactly what activity is credited.
2. **Keep explicit topic evidence and recommendations separate:** use the new evidence summaries as advisory context, not as a replacement for last-revised records or a mastery score.
3. **Preserve the learning research as deferred work:** retain immutable event contracts, extracted Memory policies, session lifecycle, micro-session allocator, and survival/calibration prototype in a clearly quarantined module/branch. No silent changes to live SRS intervals.
4. **Validate before integrating:** real DB migration from main's current version; durable session resume; Qt/browser wiring; event dedupe/idempotency; timezone consistency; real learner outcome calibration; and explicit feature flags/rollback.

## Unresolved questions

- Does the source DB migration preserve the existing main topic records, revision histories, subject references and pending sync operations without loss? The new packet tests do not demonstrate an actual main@v28 fixture; persistence-sync owns the broader DB migration audit.
- Are the new learner profile/evidence records intentionally being discarded by the source migration, or is there a supported export/archive path? The assigned test explicitly models their deletion.
- Are topic revision events created for all intended activities in the live browser and Qt hosts, or is the new model currently only self-reported? This packet found no replacement for the old maintenance builders.
- Is the survival predictor intended to remain advisory, or eventually influence review intervals? Treat it as advisory until calibration and validation criteria are agreed.

## Confidence

High for the topic maintenance regression and the distinction between activity evidence and mastery: directly supported by the removed main implementation and new source contracts. Medium for full end-to-end integration status: this packet's scope did not include all DB, scheduler, UI-host or desktop files; those are assigned to other packets.
