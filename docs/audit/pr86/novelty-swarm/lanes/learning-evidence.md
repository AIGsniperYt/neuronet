# Learning evidence, repair and retention — novelty audit

**Audit date:** 2026-12-29  
**Repository:** `AIGsniperYt/neuronet`  
**Main:** `bed2c7018a5140d1b5d33d8c926ea1018c556715`  
**Product source snapshot:** `882e08759074164ba6197c502939bb0509e16f75` (the live integration branch has since advanced through audit-document commits; the product snapshot is unchanged).  
**Boundary:** information extraction only. No product code changed.

## Scope and method

Read `docs/audit/pr86/novelty-swarm/HANDOFF.md` first. Compared the audited product snapshot against live main, including source models, persistence, callers, Topic maintenance, Memory UI, and relevant tests. The integration branch's current head at inspection was `a6d80bff109484d5c3f7389faa39a076e08b26ea`; its parent is `be27a53d524d1cb9ebf8a9e38290b8e7f28f3348`. Product comparisons below use the recorded source snapshot, not later documentation commits.

### Candidate register

| Candidate | Classification | Integration evidence | Main evidence | Behavioural difference | Confidence |
|---|---|---|---|---|---|
| Content-redacted, append-only Memory learning-evidence ledger with atomic state/profile update | **NEW** | `src/learningEvidence.js`: `createMemoryAttemptEvidence`, `diffLearnerProfile`; `src/db.js`: `persistMemoryAttempt` (around lines 5354–5447) | `src/tools/memoryState.js`; `src/tools/memoryTool.js`; `src/tools/topicMaintenance.js`; main DB schema | Main stores current per-item SRS state and separate Topic-maintenance / Error Log / activity records. Branch additionally stores one immutable event per Memory grade, linking the exact target/session/time, learner-reported grade, observed and SRS-capped response times, before/after memory state, profile delta, and topic/context IDs; the target projection, event and profile are committed in one IndexedDB transaction. | High |
| Resumable mixed learning session with finite repair sweep and append-only progress | **NEW primitive; product integration UNPROVEN** | `src/tools/learningSessionLifecycle.js`: `createLearningSession`, `pauseLearningSession`, `resumeLearningSession`, `recordFirstPassOutcome`, `recordRepairOutcome`, `stopLearningSession`; `src/db.js`: `saveLearningSession` and append-only validators (around lines 6440–6705) | Main `src/tools/memoryTool.js` has an in-memory Memory session/heap and reinsert/repair routing; main has no `learningSessions` store or lifecycle equivalent in the inspected tree. | Branch models a mixed session as a stable activity manifest plus explicit first-pass, repair-sweep, pause/resume, stop and future-obligation states; durable storage prevents rewriting the manifest, prior events and recorded outcomes. However, the lifecycle is not shown wired into a live UI/controller, so do not call it a working end-to-end resumable workflow. | High for policy/storage; low for live UX |
| Exponential-survival retention model and per-item calibration | **UNPROVEN research; do not adopt as prediction or interval policy** | `src/tools/retentionPredictionModel.js`: `buildMemoryRecallObservations`, `fitExponentialRecallModel`, `predictMemoryRecallProbability`; `src/tools/retentionCalibrationPolicy.js`: `evaluateRetentionPrediction`, `updateRetentionCalibration`; `src/tools/retentionSessionAdapter.js`: `processMemoryRetentionAttempt` | Main `src/tools/memoryState.js` and `src/tools/memoryTool.js` maintain the existing S/D/U-style heuristic and next-review state; main has no independently fitted survival model. | Branch attempts to estimate confident recall from right-censored successes and interval-censored learner-reported failures, then calibrate forecast errors. The adapter explicitly leaves the live SRS next-review timestamp unchanged. There is no real-world validation, and the model's constant-hazard assumption and self-reported grade mapping are not established facts. | High that code exists; low for efficacy |

## Detailed findings

### 1. NEW — privacy-conscious Memory evidence ledger

**Integration source**
- `src/learningEvidence.js` (blob `2b143e3d6171b9569c86982d5563abe5d3192764`): `createMemoryAttemptEvidence` constructs a versioned record with a stable attempt/session/target reference, timestamp, grade, response-time measurements, memory-state snapshots, profile delta, topic IDs and provenance. The module comment explicitly says it stores no card prompt/answer text and that interpretations are learner-reported, not independently verified.
- Same file: `createLearnerProfileRecord` and `diffLearnerProfile` version the current profile and record changed fields rather than duplicating the entire profile in each event.
- `src/tools/memoryTool.js` (blob `8aa54a77b971e42c38314768efdc74fb78c6362b`), `gradeCurrentCard` (approximately lines 1500–1660): creates the evidence record from the actual Memory grade action, then awaits `persistMemoryAttempt`; it does not mark the card graded until persistence succeeds.
- `src/db.js` (blob `586a9761c274743db32cb07a0d2225dd69c7db7f`), `persistMemoryAttempt` (approximately lines 5354–5447): one IndexedDB transaction covers the target's updated memory projection, immutable evidence insertion, merged learner-profile record and corresponding sync outbox upserts. Replaying an identical attempt ID is a no-op; reusing the ID with different evidence aborts rather than overwriting history. The DB also exposes ordered evidence reads and backup replacement checks that reject conflicting payloads for an existing ID.
- `src/db.js` adds `learningEvidence` and `learnerProfiles` stores and includes them in the sync collection allowlist.

**Main comparison**
- Main `src/tools/memoryState.js` (blob `e21dd5ba4a73fde3e09484ef1c27cd156fc581f8`) defines the current per-item S/D/U, interval, next/last review, review count, phase, grade streak and recent-grade projection. `mergeMemoryStateIntoMeta` writes this state into the item's metadata; this is a current-state projection, not a complete attempt ledger.
- Main `src/tools/memoryTool.js` (blob `6a5df4f0503a6fb6e8b958d249a6e19a1b093292`), `gradeCurrentCard`, updates and persists the target's Memory state. It also has an in-memory session/heap and can create Error Log entries after non-easy grades.
- Main `src/tools/topicMaintenance.js` (blob `[main topicMaintenance blob from main tree]`), `buildMemoryMaintenanceEvent`, `buildTaskMaintenanceEvent`, `buildCustomTestMaintenanceEvent` and `buildExamMaintenanceEvent`, already attribute activity to linked Topics. Main's Topics maintenance therefore must not be misrepresented as absent.
- Main's activity events and Error Log are additional records, but they are not a versioned per-attempt Memory evidence stream containing the before/after state and profile delta. Main has no `src/learningEvidence.js`, `learnerProfiles` or `learningEvidence` store in its inspected tree.

**Exact behavioural delta and value**

The new idea is not “track revision” or “remember the last grade”; main already does both in separate forms. It is the immutable, content-redacted *observation event* that records what the learner reported, when, against which stable item and context, and which model state changed as a result. That enables later analysis/replay of learning-policy changes without retaining the underlying question or answer text. The atomic transaction avoids a misleading state where the card's SRS projection changed but its evidence/profile record did not.

**Privacy and data minimisation assessment**

This is materially better than copying prompts/answers into a generic learning log: no prompt/answer strings are present in the event schema. It is not content-free or anonymous. It retains target IDs, session IDs, subject/deck/topic IDs, study/route labels, timing and before/after memory parameters. Those are legitimate operational references but can still reveal study behaviour and must be treated as personal account data. The event also stores full memory-state snapshots, which may be more than future analytics need; consider whether the minimal sufficient record is the grade/time/context plus policy version and changed state fields. The profile delta is already a useful reduction.

**Caveats**
- The record's interpretation is explicitly derived from the learner's grade; it is not independent mastery evidence.
- `gradeCurrentCard` uses an observed flip-to-reveal duration and a capped duration passed to the existing SRS heuristic; it records answer-review dwell separately. This is useful provenance, not a validated measure of effort.
- Evidence is created for Memory grades. Do not assume the same complete ledger exists for exam attempts or every activity without checking their distinct event model.
- The current learner profile is a mutable aggregate, not an append-only history of every profile version. The evidence event's `profileDelta` helps reconstruct changes but does not replace an explicit versioned profile snapshot stream.
- The source migration/persistence audit separately identified destructive migration concerns for the new learning stores; this finding is a concept-level novelty, not a deployment recommendation.

### 2. NEW primitive — durable session state and finite repair

**Integration source**
- `src/tools/learningSessionLifecycle.js` (blob `902c01fbc448c8c04a948311d8f62946d24a550e`):
  - `createLearningSession` freezes a planned item manifest with stable activity references and estimates, without copying question/card content.
  - `pauseLearningSession` / `resumeLearningSession` explicitly transition paused/active states.
  - `recordFirstPassOutcome` accepts correct/partial/incorrect/unknown plus optional confidence, uncertainty and an explicit repair flag. It only enters repair after all first-pass outcomes are recorded.
  - `buildRepairPhase` delegates to `selectRepairSweepCandidates`; it deliberately avoids treating Topic revision activity as mastery, and avoids treating a partial exam mark as an automatic instruction to repeat the entire question.
  - `recordRepairOutcome` advances a shuffled queue and classifies success as “resolved-for-now”, not mastery. Failed repair work is requeued only within the configured finite additional-attempt limit; otherwise it becomes a future obligation.
  - `stopLearningSession` preserves unfinished work as obligations rather than marking the session successful.
- `src/tools/sessionRepairPolicy.js` (blob `7f6077a6f4972fc56fb4d1db0fb9e935fb375b42`): `selectRepairSweepCandidates` distinguishes failed/partial retrieval, explicit follow-up, self-reported confidence and model uncertainty. Missing confidence is unknown, not zero. `classifyRepairAttempt` enforces a finite cap.
- `src/db.js`: creates a `learningSessions` store (indexes for plan/status/timestamps); `normalizeLearningSessionRecord` validates stable IDs, supported activity types, queue references and record size. `assertLearningSessionManifestUnchanged`, `assertLearningSessionProgressAppendOnly` and `assertLearningSessionHistoryAppendOnly` prevent rewriting the original plan, prior outcomes/events, repair reasons, queue order and terminal records. `saveLearningSession` persists a complete snapshot and queues sync atomically.
- `tests/learningSessionLifecycle.mjs`, `tests/sessionRepairPolicy.mjs` and `tests/learning-session-storage.test.mjs` exercise policy/storage invariants. These are model/storage tests, not browser-reload or Qt-restart acceptance evidence.

**Main comparison**
- Main `src/tools/memoryTool.js` already owns a live Memory session object, session ID, current queue/heap, graded count, and card recycling/reinsertion. Its `repair_cycle` route and unstable/decaying-card selection provide repair-like behaviour within the Memory queue.
- Main `src/tools/memoryState.js` records phase, uncertainty and review state on each item.
- Main does not have a cross-activity immutable session manifest, durable session snapshots, append-only event history, pause/resume lifecycle, or explicit future-obligation queue in the inspected tree.

**Exact behavioural delta and value**

The branch's meaningful addition is the *session contract*: an immutable list of planned activities plus append-only progress, explicit resume state and a finite second-pass repair sweep. This is more auditable than a transient queue and avoids endless retry loops. The future-obligation concept is particularly useful: unfinished repair is visible as deferred work rather than silently counted as completed.

**Critical integration qualification**

This is not established as a working end-to-end product workflow. The branch has pure lifecycle functions and DB CRUD/storage enforcement, but the inspected `src/tools/memoryTool.js` caller only wires the learner profile and `persistMemoryAttempt`; it does not import or call `createLearningSession`, `saveLearningSession`, `resumeLearningSession` or `recordRepairOutcome`. The store's existence and tests prove a durable primitive, not that a learner can close/reopen the app and resume at the same item. The scheduler/session orchestration and UI wiring must be treated as incomplete until a real caller and browser/desktop restart test are shown.

### 3. Retention — technically interesting, not evidence of predictive superiority

**Integration source**
- `src/tools/retentionPredictionModel.js` (blob `fbff204257a41078e193e0e42b5571e0113832cb`): `buildMemoryRecallObservations` treats a later easy grade as right-censored recall and a subsequent partial/failed grade as interval-censored loss; repeated failures in the same unresolved interval are excluded. `fitExponentialRecallModel` fits a constant-hazard exponential survival curve. `predictMemoryRecallProbability` refuses to forecast without a prior confident retrieval and sufficient pooled evidence, and filters out evidence later than forecast time.
- `src/tools/retentionCalibrationPolicy.js` (blob `cba8528407ee58e6bcfed5eae489b49590e49093`): forecasts are evaluated only within a configured timing window; calibration waits for a minimum effective sample and bounds parameter changes. It records observation and adjustment history.
- `src/tools/retentionCalibrationHistory.js` (blob `f8a6590b253d4bf4fd57836ac4b53baa235cb233`): derived per-target calibration state can be rebuilt by replaying immutable session events, with duplicate/mismatch diagnostics.
- `src/tools/retentionSessionAdapter.js` (blob `69c7f5554288251295a6848af1cfcaebc7669085`): maps learner-reported easy/partial/failed grades to 1/0.5/0, checks context/timing comparability, and explicitly does not change the live SRS timestamp.
- `tests/retentionPredictionBenchmark.mjs` is a synthetic benchmark. It is not an external cohort, prospective validation, or proof that the forecast is calibrated for this learner.

**Main comparison**
- Main `src/tools/memoryState.js` and `src/tools/memoryTool.js` already calculate and use the current heuristic's S/D/U, confidence/uncertainty, phase and next-review state. The branch's survival predictor is not a replacement for those live behaviours.
- No equivalent survival estimator exists in main, but absence of an experimental estimator is not evidence that the branch's predictions are better.

**Verdict**

Keep the distinction between an inspectable research model and a validated product signal. The exponential model assumes constant hazard within a fitted context; a learner's grade is subjective and “kinda” is assigned a fixed 0.5 weight; sparse item-level histories depend on pooled priors. Synthetic benchmarks and deterministic tests validate implementation under chosen assumptions, not real-world recall prediction. Calibration is also self-referential if the underlying grade mapping is noisy. The adapter's explicit non-interference with SRS is a good safety boundary. Do not surface a mastery percentage, call the estimate calibrated, or alter review intervals on this evidence.

## Rejected / duplicate / trade-off findings

| Item | Classification | Reason |
|---|---|---|
| “Topic evidence” as a new Topic-maintenance capability | **ALREADY IN MAIN / PARTIAL DIFFERENCE** | Main `src/tools/topicMaintenance.js` already builds Memory, task, exam-attempt and custom-test maintenance events, with ask/auto attribution and per-topic grade/mark aggregates. Branch `src/tools/topicEvidencePolicy.js` projects source-native Memory/exam outcomes separately and labels them activity, not mastery. This separation is useful, but not a wholly new Topic evidence concept. |
| Topic-linked learning projections | **PARTIAL / UNPROVEN integration** | Branch `src/tools/topicEvidencePolicy.js` (`summarizeTopicEvidence`) links Memory and exam evidence to canonical topic IDs; `src/tools/topicRevisionPolicy.js` adds counts/latest grades/score ratios to revision recommendations while preserving last-revised history. Main already has Topic-linked maintenance and exam attempt stats by topic (`src/tools/attemptStatsModel.js`, `computeBankAttemptStats`). Branch removes/replaces main's Topics maintenance flow elsewhere, so this projection is not a reason to replace main's existing Topic contract. |
| Learner profile as mastery model | **UNPROVEN** | `src/tools/learnerProfilePolicy.js` updates generic factors using hand-set targets/weights (e.g. alpha 0.08, stability/forgetting multipliers) from each grade. Names such as `expectedTrialsToMastery` and `retentionCurveSlope` imply more empirical grounding than the inspected update rule supplies. It is a tunable heuristic, not an identified learner model or demonstrated mastery estimator. |
| “Confidence/repair state” as absent from main | **ALREADY IN MAIN in part** | Main stores confidence/uncertainty/phase in Memory item state and uses unstable-card repair routing. Branch adds explicit per-session confidence/uncertainty/needsRepair fields and a finite end-of-session sweep; only the latter is a new session-level contract. |
| Session progress counters alone | **ALREADY IN MAIN / narrow addition** | Main already tracks session graded count and queue state; branch `sessionProgressPolicy.js` distinguishes queue exhaustion from current-card pending and formal completion. This is a useful invariant, but not by itself a product-level novelty. |
| Adaptive Memory intervals via profile updates | **REGRESSION / NOT SUPERIOR** | Main's established SRS policy is already active. Branch profile adaptation largely re-parameterises hand-set heuristic targets and does not establish empirical improvement. Keep live interval behaviour separate from experimental profile signals. |

## Open questions / next inspection steps

1. Demonstrate a production caller that creates, saves, reloads and resumes a learning session after a full browser reload and a Qt host restart; current source only proves pure lifecycle + DB primitives.
2. Trace how branch Memory evidence is included in backup/restore and account sync, and verify populated-main migration preserves existing cards, topics, attempts and history. The broader persistence lane owns the destructive-migration gate.
3. Decide whether full `memoryBefore`/`memoryAfter` snapshots are necessary, or whether storing policy version + minimal state delta provides sufficient reproducibility with less personal data.
4. Obtain prospective, out-of-sample recall observations and compare against a simple baseline before considering any retention estimate or interval adjustment.
5. Verify all exam evidence is similarly content-redacted and topic-linked; do not infer that from the Memory ledger's schema.

## Final lane verdict

**One strong concept-level novelty:** immutable, content-redacted Memory attempt evidence atomically coupled to the updated item projection and learner profile.

**One useful but incomplete foundation:** durable mixed-session manifests and finite repair sweeps. It is a new policy/storage primitive, not a verified resumable UI workflow.

**No validated retention/mastery advance:** keep the survival estimator and learner-profile adaptation as quarantined research. Main's existing Memory SRS, Topic maintenance, exam attempts and activity attribution remain the live product baseline.
