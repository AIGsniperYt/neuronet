# P1 — Memory, retrieval and learning evidence

**Agent:** P1 — Memory, retrieval and learning evidence  
**Source SHA inspected:** `094214941db94d7a61c83104617d78cf279b15f0`  
**Current main SHA inspected:** `94073ec0d82ebee50da175dda1c016df60bdce73`  
**Date:** 2026-12-30

## Executive finding

PR #24 contains a real, runtime-wired Memory evidence pipeline that is materially beyond current `main`: each graded retrieval can atomically persist the updated item state, an immutable attempt record and a merged workspace learner profile. The record distinguishes observed response time, the bounded time used by the existing S/D/U scheduler, and answer-review dwell; it also records the learner-reported grade and curriculum context without copying card prompt/answer text. A profile updater feeds selected learner-level parameters back into the existing Memory S/D/U policy, so this part is not merely telemetry. PR #24 also adds a resumable, event-backed Scheduler micro-session with first-pass and bounded repair phases, plus a retention forecast/calibration experiment that is called from the Scheduler runtime. Crucially, the predictor and calibration do **not** change Memory's actual SRS due dates; the multiplier changes the experimental forecast scale and is also used by Scheduler candidate prioritisation. Current `main` retains the existing Memory/S-D-U review behaviour but does not contain these evidence, learner-profile-policy, retention-model or learning-session modules; its DB is still schema version 28. The strongest product knowledge is the atomic evidence capture and the distinction between learner report, model state and later evaluation. The personalised profile is a coarse heuristic, while the retention model is provisional machinery with no demonstrated real-world predictive benefit; the Scheduler lifecycle is substantial and should be considered separately against NeuroNet's current Scheduler direction rather than adopted wholesale.

## Scope inspected

- **Source paths:** `src/learningEvidence.js`; `src/tools/memoryTool.js`; `src/tools/memoryPolicy.js`; `src/tools/memoryCandidatePolicy.js`; `src/tools/memoryQueueScopePolicy.js`; `src/tools/learnerProfilePolicy.js`; `src/tools/learningSessionLifecycle.js`; `src/tools/sessionProgressPolicy.js`; `src/tools/sessionRepairPolicy.js`; `src/tools/retentionCalibrationHistory.js`; `src/tools/retentionCalibrationPolicy.js`; `src/tools/retentionPredictionModel.js`; `src/tools/retentionSessionAdapter.js`; `src/tools/schedulerTool.js`; `src/db.js`; `src/main.js`.
- **Main paths:** `src/tools/memoryTool.js`; `src/db.js`; `src/main.js`. `src/tools/schedulerTool.js` and the P1 evidence/profile/prediction modules are absent from the inspected main commit.
- **Important call paths:** Memory grade controls → `gradeCurrentCard` → S/D/U update + profile update → evidence construction → `persistMemoryAttempt` transaction; Scheduler opens a single Memory target with its learning-session ID → Memory persists evidence under that session → Scheduler records first-pass outcome and retention evaluation → session snapshot persisted → replayed calibration feeds subsequent Scheduler planning.

## Findings

### F1 — Atomic, typed Memory attempt evidence is genuinely new and runtime-wired

- **Source evidence:** `src/learningEvidence.js:69-147` defines `createMemoryAttemptEvidence`. It validates attempt/session/target identity and grade; records target kind/id, action type, grade, observed response time, bounded SRS response time, reveal-to-grade dwell, before/after memory state, profile delta, subject/deck/topic/study/route context, and learner-reported interpretation/provenance. Its comments explicitly avoid storing prompt/answer text and distinguish a learner's grade from independently verified ability. `src/tools/memoryTool.js:1534-1632` is the live path: the grade buttons call `gradeCurrentCard`; it updates Memory state and profile, builds evidence, then awaits `persistMemoryAttempt`. On persistence failure it does not mark the card graded and asks the learner to retry. `src/db.js:5210-5304` commits target projection, evidence and profile in one IndexedDB transaction, rejects conflicting duplicate attempt IDs, treats exact replays as no-ops, and queues all three for sync. `src/db.js:317` includes the evidence/profile collections in sync collections.
- **Runtime status:** Live and wired by source call path. The app was not launched in a browser during this audit, so this is static runtime-wiring verification, not an observed end-to-end user session.
- **Main comparison:** Current `src/tools/memoryTool.js` retains the existing review grading and S/D/U memory-state progression, but has no evidence/profile imports or `persistMemoryAttempt` call. Current `src/db.js` is schema version 28 and lacks the evidence/profile stores and transaction API present in the source snapshot (source DB version is 33).
- **Novelty:** New relative to current main. The S/D/U memory-state update itself is not new; the durable, typed evidence around each transition is.
- **Learner/product value:** High. It makes a review explainable and auditable, preserves the actual observation separately from the bounded value used by the heuristic, supports later error analysis and topic association, and avoids losing a review when its evidence write fails.
- **Cost and risks:** Adds schema, sync, backup/import and conflict-handling obligations. Grade values remain learner self-report, not independently scored correctness. The evidence captures profile deltas and full before/after memory state, so it is richer than the minimum needed for a basic revision history.
- **Recommendation:** **ACCEPT FOR INDEPENDENT REIMPLEMENTATION** — preserve the evidence semantics and atomicity as product requirements, not this implementation.
- **Confidence:** High.

### F2 — Learner profile affects live Memory policy, but much of its schema is unused or weakly grounded

- **Source evidence:** `src/tools/learnerProfilePolicy.js:12-111` creates, normalises and updates a profile. `src/tools/memoryTool.js:109-120` loads the active workspace profile; `1572-1579` updates it on each grade; `1626-1631` persists it with the attempt. `src/tools/memoryPolicy.js:34-55` consumes learning-speed, stability-gain, forgetting-resistance and heap-sensitivity values in adaptive weights; `memoryPolicy.js:16-31` uses phase thresholds and expected trials when assigning a learning phase. The profile updater derives these values from grade, response time, stability change, review count and heap size.
- **Runtime status:** Live and wired for the parameters read by `getAdaptiveWeights` and `getUserLearningPhase`. Profile defaults/normalisation/updating are not merely tests. The policy remains a deterministic heuristic, not a statistically validated learner model.
- **Main comparison:** Current main continues to update S/D/U memory state but does not load, update or persist this learner profile; the profile policy and evidence stores are absent.
- **Novelty:** New relative to main. It personalises existing interval/phase calculations, but does not establish a separate or superior learning model.
- **Learner/product value:** Moderate. A bounded adjustment based on repeated observed outcomes may improve fit over one universal set of constants, and the profile is account/workspace scoped. The useful principle is that adaptation should be explainable and attached to observed evidence.
- **Cost and risks:** Several fields are decorative or currently unconsumed by the live policy: `retentionCurveSlope`, `baseRetentionStrength` and `optimalRepetitionRange` are stored/updated but are not read by the S/D/U transition; `noiseTolerance` is used indirectly when deriving a phase threshold, rather than as an independent measured quantity. The same grade and response-time signal already changes S/D/U state and then changes profile weights, so the policy can compound a single self-reported observation. The labels “learning speed” and “forgetting resistance” imply stronger measurement than the heuristic supports.
- **Recommendation:** **DEFER** — retain the concept of a small, inspectable learner adjustment only if later evidence shows that it improves actual recall. Do not preserve the current field inventory or claim these factors are measured learner traits.
- **Confidence:** High.

### F3 — Retention prediction and calibration are connected to Scheduler, but explicitly do not control Memory due dates

- **Source evidence:** `src/tools/retentionPredictionModel.js:356-587` builds recall observations, fits a constant-hazard exponential model and predicts confident retrieval probability using only evidence available at forecast time. It requires a confident-recall anchor and sufficient pooled recall/failure evidence; otherwise it returns an unavailable reason rather than inventing a probability. `src/tools/retentionCalibrationPolicy.js:84-364` evaluates forecasts against learner-reported outcomes, excludes observations outside a timing window, prevents duplicate prediction processing and only adjusts after a minimum effective evidence threshold. `src/tools/retentionSessionAdapter.js:84-183` connects the prior prediction, current Memory grade and next SRS-proposed timestamp. Its comments and returned assumptions state that it never changes the live SRS timestamp. `src/tools/retentionCalibrationHistory.js:1-107` deterministically rebuilds per-target calibration from immutable session events. The runtime call is `src/tools/schedulerTool.js:3760-3812`: after finding the saved Memory evidence for the current Scheduler item, it calls `processMemoryRetentionAttempt`, stores prediction/evaluation/calibration details in the first-pass event, then persists the session. The replayed calibration is loaded at `schedulerTool.js:989-1032`; candidate planning receives the evidence and calibration state at `2734-2737` and `2871-2874`.
- **Runtime status:** Live and wired through Scheduler first-pass recording and subsequent planning. Prediction is unavailable until evidence thresholds are met. The model is experimental and no independent field validation was established.
- **Main comparison:** Current main has neither Scheduler's learning-session runtime nor the predictor/calibration modules. It retains the Memory due-date heuristic but has no equivalent probability forecast or calibration history.
- **Novelty:** New relative to main. Importantly, the new model is not a replacement for the existing S/D/U SRS and does not alter its `nextReview` value.
- **Learner/product value:** Potentially useful as a planning signal: the system can express uncertainty about expected recall and avoid presenting a fabricated forecast when evidence is insufficient. Prediction error can be audited over time.
- **Cost and risks:** The exponential constant-hazard assumption is a strong simplification. Grades map to recall probabilities (easy=1, kinda=0.5, didn't-know=0), which are convenient but not objective measurements. Per-item calibration needs repeated comparable due-time observations; sparse data will often produce unavailable forecasts or low-confidence fits. The benchmark and unit tests establish model behaviour under synthetic/test cases, not predictive quality for a real learner. Do not describe the interval multiplier as changing Memory review intervals: it only scales the forecast and its Scheduler risk calculation.
- **Recommendation:** **DEFER** — preserve the distinction between forecast, observed outcome and calibration as a design lesson. Do not prioritise this model until a concrete Scheduler decision needs it and its forecast quality can be evaluated against real outcomes.
- **Confidence:** High on call wiring and non-interference with SRS; low on learner benefit/predictive accuracy.

### F4 — Bounded first-pass/repair session lifecycle is a real Scheduler workflow, not a generic SRS

- **Source evidence:** `src/tools/learningSessionLifecycle.js:128-518` implements creation, start/pause/resume, first-pass recording, repair-sweep construction, repair outcomes, stop handling and progress accounting. `src/tools/sessionRepairPolicy.js:31-107` selects incorrect/uncertain/explicitly flagged candidates and bounds additional attempts. The lifecycle deliberately treats successful repair as “resolved-for-now”, not long-term mastery; stopped or unfinished work becomes a future obligation. `src/tools/schedulerTool.js:3302-3568` creates and persists planned sessions; `3716-3812` resumes them, opens their activity, finds the associated Memory evidence, and records first-pass outcomes; `3814-3848` records repairs and persists updated sessions. `src/tools/memoryTool.js:91-92, 2126, 3033-3051` binds a Memory launch to the Scheduler session ID and scopes the queue to the single scheduled target. `src/db.js:703-709, 6297-6488, 6491-6631` creates the session store and enforces manifest immutability, append-only progress/events and terminal immutability.
- **Runtime status:** Live and wired through the source Scheduler and Memory entry points. Storage and lifecycle policy are not tests-only.
- **Main comparison:** Current main has no `src/tools/schedulerTool.js`, learning-session lifecycle module or `learningSessions` DB store; its DB schema is version 28. The existing standalone Memory queue is still present.
- **Novelty:** New relative to main. This is a bounded execution and evidence-capture workflow, not a generic spaced-repetition engine.
- **Learner/product value:** Meaningful where Scheduler needs a reliable record of what was attempted, what the learner reported, what needs another pass, and what remains unfinished. It prevents a partial or stopped session from being silently counted as completed.
- **Cost and risks:** It creates a second layer of session state alongside Memory's own queue/session state and requires careful coordination between Scheduler item identity, Memory target identity and evidence session IDs. The session-level confidence/outcome is still learner-entered; it must not be confused with independently marked exam performance. This is substantial product architecture and should not be treated as a small Memory feature.
- **Recommendation:** **DEFER** — keep the bounded first-pass/repair/future-obligation semantics as candidate requirements for the Scheduler being developed independently. Do not adopt this lifecycle or its architecture wholesale.
- **Confidence:** High.

### F5 — Retention-risk candidate ranking is an integration point, not evidence that the predictor should own revision scheduling

- **Source evidence:** `src/tools/memoryCandidatePolicy.js:1-345` adapts Memory records into Scheduler candidates, obtains forecasts through `predictMemoryRecallProbability`, reads item-local calibration, and contributes a configurable retention-risk priority. `src/tools/schedulerTool.js:2734-2737, 2871-2874` passes evidence, calibration states and the risk weight into planning.
- **Runtime status:** Live as part of source Scheduler planning. It does not write Memory state or due dates.
- **Main comparison:** Absent from current main with the rest of the Scheduler/prediction stack.
- **Novelty:** New relative to main, but its useful novelty is the integration seam: Memory evidence can inform a wider workload planner without turning Memory into the owner of the schedule.
- **Learner/product value:** Potentially useful if reliable recall risk is one input among topic neglect, deadlines, importance, workload and available time.
- **Cost and risks:** A fixed default risk weight and an unvalidated forecast can distort candidate ordering. The current implementation is tied to this Scheduler's candidate model and should not be treated as a transferable policy.
- **Recommendation:** **DEFER** — retain the integration principle only; the owner’s Scheduler should decide whether any recall-risk estimate is sufficiently trustworthy to influence ordering.
- **Confidence:** Medium.

## Missing, misleading or unproven claims

- The evidence ledger records learner-reported grades, not independently verified correctness. The evidence model explicitly labels its interpretation source as `learner-reported-grade` (`src/learningEvidence.js:96-137`).
- Memory's grade controls do not capture an independent numeric confidence judgement; the three grades are the self-assessment. Scheduler session confidence is a separate user-entered value (`src/tools/learningSessionLifecycle.js:303-372`).
- A prediction is not always available. The model requires a confident-retrieval anchor and sufficient pooled observations containing both continued recall and failures (`src/tools/retentionPredictionModel.js:429-550`).
- Calibration does not alter the Memory SRS interval. The next review is read from `memoryAfter.nextReview`, and the predictor documents that its multiplier only changes the forecast time scale (`src/tools/retentionSessionAdapter.js:145-183`; `retentionPredictionModel.js:550-580`).
- Passing policy/storage tests does not establish end-to-end runtime operation or useful prediction accuracy. Relevant tests include `tests/learningEvidence.mjs`, `tests/learning-evidence-storage.test.mjs`, `tests/learnerProfilePolicy.mjs`, `tests/learningSessionLifecycle.mjs`, `tests/retentionPredictionModel.mjs`, `tests/retentionCalibrationPolicy.mjs` and `tests/retentionPredictionBenchmark.mjs`. They are contract/synthetic evidence, not proof of learner outcomes.
- The source profile schema contains fields that are not consumed by the live S/D/U policy (see F2); field presence must not be presented as active adaptation.

## Regressions and unnecessary complexity

- The profile's numerous named factors risk creating false precision. A handful of bounded heuristics are being labelled as learning speed, noise tolerance and forgetting resistance without an independent measurement model.
- The same grade/time observation affects the item S/D/U state and the profile that sets future S/D/U weights. This feedback may be useful, but can also compound noisy self-report; no evidence inspected establishes that it improves recall.
- The retention model, calibration replay, history diagnostics, benchmark and Scheduler candidate-risk weighting form a large experimental subsystem. Its non-interference with live SRS is a positive safety boundary, but the subsystem should remain optional/deferred until its forecast changes a concrete planning decision and proves useful.
- Memory and Scheduler each maintain session state. The explicit Scheduler session ID and one-target queue scope are necessary integration constraints, not reasons to create two competing session owners in future work.

## Cross-lane referrals

- **P2 — Topics / curriculum:** Evidence captures `topicIds` for card attempts (`src/learningEvidence.js:115-122`; populated from card topic IDs in `src/tools/memoryTool.js:1608-1618`). P2 should assess whether topic associations are canonical, current and useful for topic maintenance.
- **P3 — Exam Questions / Tracker:** Scheduler first-pass outcomes distinguish partial exam outcomes and explicit repair needs; exam marking evidence remains owned by the exam-question attempt model (`src/tools/learningSessionLifecycle.js:218-302`). P3 should assess whether this boundary preserves marking detail without duplicating it.
- **P4 — Scheduler / workload:** The learning-session lifecycle, retention-risk candidate ranking and memory activity bridge are Scheduler-owned integrations. P4 should compare the constraints with the current Scheduler direction; this report does not propose a competing Scheduler design.
- **P6 — Persistence / ecosystem:** The atomic multi-store transaction, immutable evidence, learner-profile merge, sync outbox and append-only session persistence are persistence/sync concerns; P6 should independently assess account isolation, cloud conflict behaviour and import/export durability.

## Questions requiring owner decision

- None required to complete this audit. Whether to retain a learner-profile heuristic or ever use probabilistic recall forecasts to influence planning is a later product-priority decision, not a prerequisite for understanding the evidence found here.

## Verification limitations

- Source inspection was pinned to `094214941db94d7a61c83104617d78cf279b15f0`. Current main was resolved through GitHub compare to `94073ec0d82ebee50da175dda1c016df60bdce73`; no assumption was made that PR #24's historical base is today's main.
- Runtime status means that production entry points and call paths are present in the source tree. The application was not launched, and no real learner dataset or live prediction-quality evaluation was available.
- Tests were inspected by their names/contracts as supporting evidence; this audit did not run the test suite or treat test success as runtime proof.
- No product code, tests, workflows, schemas or other agents’ reports were modified. This report is the only intended file change.
