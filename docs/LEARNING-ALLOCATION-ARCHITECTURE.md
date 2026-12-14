# Learning allocation, temporal evidence and exam practice

**Status:** PR #24 now contains first-pass question evidence, a dedicated Scheduler v1 surface, an executable finite mixed-session controller, account-owned resumable session storage, cross-activity priority normalisation and browser-tested reload/resume. The full rolling-horizon Scheduler, mature capacity calibration, retention prediction-error learning, attachments/full-paper ingestion and live cloud round-trip remain outstanding. Changes are on a draft feature branch; no merge or deployment is claimed.  
**Date:** 2026-12-14

## 1. Product scope

NeuroNet is a learning system, not a flashcard scheduler. Exam-question practice is a first-class activity from the beginning because exam performance requires more than factual recall: application, calculation, interpretation, explanation, analysis, evaluation and working under exam conditions all matter.

Flashcards remain useful for compact retrieval and consolidation. They are one activity type among several, alongside exam questions, multi-part questions, full-paper attempts, topic practice and other learning objects.

The planner must be activity-aware without being activity-exclusive. A question, card or other learning target can be selected for a session, but its outcome must retain the meaning appropriate to that activity.

## 2. Exam-question records and evidence

**src/tools/examQuestionModel.js** defines the canonical question record stored in the learner's main account workspace. **src/tools/examQuestionEvidence.js** defines the separate attempt event. The existing **src/tools/examData** subsystem remains the shared exam-course, paper and grade-boundary metadata layer; it is not the user's personal question bank.

A question record owns its prompt, original mark scheme, total marks, optional parts, tags, source provenance and links to subject/specification/topic/skills/paper. The prompt and mark scheme are stored once on the question rather than copied into every attempt.

Assessment-defining edits increment `contentVersion`. Earlier versions retain their prompt, mark scheme, marks and part structure in `contentHistory`. Each attempt refers to the exact content version it was assessed against. Taxonomy and tag edits do not increment the content version because they do not change what the learner was asked to answer.

The two account-scoped IndexedDB stores are `examQuestions` and `examQuestionAttempts`. Their indexes support subject/paper/status filtering and question/session/time history. Saving a question and appending an attempt uses the existing sync outbox conventions. Attempt appends are idempotent by ID and immutable; stale question views are rejected rather than silently recording against a newer version. Each question record, retained content history and individual attempt event is capped at 320 KiB to remain safely below the Cloudflare Worker’s 400 KiB per-record limit. Large source material should remain externally referenced until attachment storage is designed; an oversized local record is rejected before it can create a permanently unsyncable outbox item.

Each event identifies:
- The question and attempt, plus the study session.
- Whether this was a cold first attempt, topic practice, paper practice or spaced revisit.
- Whether the learner reports the question as unseen, previously seen or unknown.
- Marks awarded and available, with the denominator retained.
- Optional question-part marks, skill links and lost-mark reasons.
- Learner-reported confidence.
- Active answering duration, separate from time spent marking/reviewing.
- Marking status/source and question / mark-scheme provenance.
- Subject, qualification, exam board, specification, topic, skill and paper context.

The event deliberately does not copy the prompt, answer or mark-scheme text; those belong in the question and source records. Nor does it convert marks into a Memory grade. A 7/10 exam response is not equivalent to a particular flashcard recall grade.

The first learner-facing surface is **tools/exam.html**, initialised by **src/tools/examQuestionTool.js**. It supports manual question capture/editing, optional part structures and part mark schemes, source labels/URLs, subject and specification metadata, archive/restore, mark-scheme reveal, attempt marking and a per-question attempt history. The answer and marking timers are explicitly separate. Attempts can be recorded unmarked, optional part marks are retained with their skill links, and each attempt can preserve the learner's written response and post-marking review notes. The real-browser lifecycle suite exercises capture, scoped coverage refresh, both timers, response/notes persistence, and content-version edits. It also builds an explicit-scope practice list by topic IDs, specification references or paper ID, with mixed/coverage/weakness modes and a visible explanation for each candidate. The list refreshes after an attempt or assessment-content edit; a question whose content version changes can re-enter coverage.

This is a usable first pass, not the finished exam workflow: it does not ingest PDF/image attachments or source ranges, handle full-paper attempts as a single structured object, or support teacher-marking workflows beyond recording their provenance. Attachment ingestion and full-paper workflows require additional models and UI. The persistence layer supports local account isolation, backup/export and restore, IndexedDB snapshots and local sync-outbox queuing.

The Cloudflare Worker allowlist change and its unit coverage are in the separate draft backend PR #10. The backend code accepts the new collection names on that branch, but neither PR is merged/deployed and a live remote cloud round-trip is not claimed.

### Scoped exam-question candidate selection

**src/tools/examQuestionSelectionPolicy.js** turns the saved question bank and attempt history into explainable planner candidates. It accepts a finite scope (subject, specification, topic, skill, paper or explicit question IDs); whole-bank selection must be explicitly requested. Archived questions are excluded.

The first policy supports mixed, coverage, weakness, due-only and learner-selected modes. It distinguishes never-attempted questions from previously-seen questions whose content version has since changed. No NeuroNet attempt is recorded as unknown exposure, not proof that a learner has never encountered the question.

Recent marked attempts provide an aggregate marks ratio; confidence remains learner-reported; and part-level mark loss can identify weak skill links. Unmarked attempts are not treated as zero marks. Due dates and duration estimates are supplied by the wider planner/caller: this module does not invent a spaced-review date or estimate time from marks.

Each candidate exposes component reasons and score contributions, current question version, coverage/exposure state, recent evidence and optional duration. Initial weights and thresholds are configurable starting heuristics, not validated learner-specific parameters. They require scenario simulation and later calibration against real learner outcomes before being treated as an optimal policy. The candidate shape is compatible with the mixed micro-session allocator, and a test covers exam questions and flashcards in the same plan. Selection is not yet wired into the live Today/Memory workflow.

### Important interpretation rules

- An unmarked attempt can be recorded without inventing a score.
- A previously attempted question must not be represented as a cold first exposure.
- The marks denominator is preserved; a raw mark total is not meaningful without it.
- Part-level evidence is optional and does not force every mark scheme into checkboxes.
- A learner's confidence remains learner-reported evidence, not verified competence.
- Marking provenance distinguishes self-marking from teacher or other external confirmation.
- Missing history stays unknown; it is not reconstructed from guesses.

## 3. Temporal evidence and question-level duration

The new module **src/tools/attemptTimingPolicy.js** provides a reusable timing policy.

For an exam question, NeuroNet records active answering duration separately from marking dwell, feedback reading and other review time. The cold-capture workflow also records an editable planned target (initially one minute per mark); planned time is a separate planning signal, not a substitute for measured answering duration. For a flashcard, existing Memory response-time and card-duration meanings must not be silently redefined; the new policy is a parallel foundation, not permission to change the current Memory/SuperProgram signals.

Duration estimates use a hierarchy:

1. Repeated attempts at the exact same question.
2. Related questions or the same assessed skill.
3. The subject.
4. Global learner history.
5. An explicit prior, if available.

Medians and interquartile ranges are preferred to a simple mean because occasional interruptions and unusually long attempts can distort averages. Sparse exact-question evidence is shrunk towards broader evidence rather than trusted immediately.

A progress acknowledgement needs stronger evidence than a faster stopwatch reading. The initial policy requires several comparable baseline attempts and mark-ratio evidence. Faster with maintained marks can be recognised; faster with materially lower marks is not described as improvement. Slower with a stronger mark can also be recognised as a meaningful trade-off. If the tasks or conditions are not comparable, the system should stay quiet.

This is a per-learner estimate. A question's marks or generic difficulty may inform a prior, but neither is a substitute for observed duration.

### Retention prediction-error calibration — pure foundation only

**src/tools/retentionCalibrationPolicy.js** now provides a separate, testable calibration engine for a future predictor. It deliberately requires a caller-supplied recall probability and records its forecast time, target, item context, model/policy version and assumptions. It does not claim that existing Memory S/D/U values are already calibrated probabilities.

When an activity outcome is evaluated, the policy:
- checks whether the observation occurred within the configured window around the forecast time; late/early observations outside that window remain recorded but are not treated as comparable prediction errors;
- accepts an activity-mapped observed recall probability and explicit evidence-quality weight rather than imposing a generic conversion from marks or Memory grades;
- maintains a weighted, smoothed prediction-error estimate for the specific target;
- waits for sufficient effective evidence before adjusting an item-local interval multiplier;
- bounds each adjustment and the multiplier range, and records prior/new values, evidence, source, time and policy version;
- records when a parameter value is revisited, which may indicate convergence rather than regression.

This is an independent policy foundation with synthetic tests for overestimation, underestimation, weak evidence, timing mismatch, bounded updates and convergence. It is **not yet integrated into Memory scheduling**: a grounded forecast model, forecast persistence at scheduling time, activity-specific outcome mapping and interval-censored forgetting evidence still need to be designed and evaluated. Existing SRS formulas and live scheduling remain unchanged until that work is validated.

## 4. Finite session repair

The new module **src/tools/sessionRepairPolicy.js** separates three stages:

1. **First-pass coverage:** complete the selected scope without letting one difficult item monopolise the session.
2. **Repair sweep:** revisit items that were missed, partially retrieved, explicitly flagged for follow-up, or accompanied by meaningful reported/modelled uncertainty. Shuffle the sweep rather than replaying the original order.
3. **Future obligations:** if an item remains unresolved after its bounded in-session repair opportunity, carry it into future planning instead of repeatedly looping over it now.

The default pure policy allows one additional repair attempt in the same sitting. That number is configurable and must be evaluated against varied learner scenarios before it is wired into the live workflow.

Uncertainty and correctness are separate signals. A correct but uncertain response may deserve another check. A correct and confident response usually does not. Slow answering by itself does not prove uncertainty.

For marks-based questions, a less-than-perfect score is not automatically enough to add the whole question to the repair sweep. The caller should use question-part / skill diagnostics or an explicit repair judgement; a minor mark loss should not trigger needless full-question repetition by default.

A successful repair releases the item from the current sweep, not into a claim of mastery. It remains eligible for later spaced retrieval and transfer/application practice.

## 5. Daily allocation into micro-sessions

The new module **src/tools/microSessionPolicy.js** is the first pure allocation foundation.

The daily plan is the overall workload objective. It is distributed into multiple small sessions rather than one compulsory block. A learner should be able to complete a useful session and stop, while NeuroNet keeps the remaining priorities ready for later.

The policy:
- Uses learner-reported available time as the hard ceiling when supplied.
- Uses a robust historical median of productive study time as a soft capacity anchor after sufficient history exists.
- Exposes a configurable stretch ratio so the system can encourage gradual growth without treating past capacity as a permanent limit.
- Packs mixed learning activities by a priority score supplied by the wider planner.
- Preserves the selection reason for every item.
- Keeps session targets as explicit policy inputs rather than pretending one universal session duration is correct.
- Allows one large/complex exam question to form its own session when it fits the daily budget.
- Defers items that do not fit the available study budget with an explicit reason instead of silently dropping them.

The allocator does not create calendar appointments or claim to know when the learner will be online. It returns an ordered set of ready-to-start sessions. A future availability-aware planner can place those sessions into suitable windows without changing the meaning of the learning plan.

### Recovery breaks

Break time is separate from productive study time. The policy can recommend a recovery break after a configured sustained-study threshold, and the recommendation can be overridden. An override is an explicit decision to continue, not evidence that the break was unnecessary.

The current pure policy only creates boundaries when the break threshold and duration are supplied. It does not hard-code a universal work/rest ratio. That keeps the recovery rule testable and configurable while real workload evidence is gathered.

Hydration, walking and stepping away from the desk are suggestions for the break experience, not additional tasks that the learner must complete to earn progress.

## 6. What the simulations must protect

The new tests exercise these invariants:

- A question attempt retains marks, denominators, parts, confidence, timing and marking provenance separately.
- Only content within an explicit scope can become an exam-question candidate; an unscoped whole-bank request is deliberate.
- Never-attempted-in-NeuroNet remains exposure-unknown; edited question content is eligible for coverage again.
- Unmarked question attempts do not become fabricated zero-mark weakness evidence.
- Recent mark, confidence, part-skill, due-date and learner-selected reasons remain inspectable.
- Due dates and duration estimates are caller-provided; the selection policy does not invent either.
- Marking/review dwell never contaminates active answering time.
- A median duration estimate is robust to a single long interruption.
- Sparse per-question timing is pulled toward broader learner history.
- A speed acknowledgement cannot celebrate faster work when comparable mark performance materially declines.
- Failed, partial and uncertain material can enter a shuffled repair sweep.
- Duplicate targets are repaired once per sweep.
- The repair process terminates and unresolved items become future obligations.
- Both flashcards and exam questions can appear in one daily allocation.
- More available study time can yield more sessions, while the reported availability remains the hard cap.
- Breaks sit between sessions, are not counted as study time and can be overridden.
- Items that do not fit remain visible as deferred work.

## 7. Current integration boundary

PR #24 contains an end-to-end first implementation slice across Memory and exam-question practice.

### Dedicated Scheduler v1

**tools/scheduler.html** and **src/tools/schedulerTool.js** provide a separate first-party Scheduler surface. It is not Today or Launchpad. The learner can:
- select a subject and choose Memory + exam questions, Memory-only or exam-only activity;
- select mixed-priority, coverage or weakness-led exam practice;
- narrow exam questions by topic IDs, specification references or paper ID;
- state available clock time and a soft micro-session target;
- optionally request a recovery break after sustained study;
- build a plan of small sessions and inspect unestimated/deferred work;
- start, pause, resume, stop and inspect a saved session.

The subject is the finite default scope; optional topic/specification/paper constraints narrow the exam-question bank further. The Scheduler does not currently infer what the learner has been taught from a calendar or syllabus-completion model. Until those relationships are connected, it works from the question bank and the scope the learner selects.

The current mixed-session preview inside Exam Questions remains an interim, read-only composition surface. It is not the Scheduler UI. The existing Launchpad Today panel remains a task/commitment and due-review summary; it is not the learning orchestrator.

### Cross-activity priority and timing

Memory candidate ordering continues to use the existing S/D/U policy; exam-question selection keeps its activity-specific coverage, due, weakness, confidence and part/skill signals. Their native numeric scores are not directly comparable. **src/tools/mixedLearningSessionPolicy.js** therefore converts them to within-activity percentile ranks before comparing them across modalities. Exam practice receives a small explicit provisional preference (currently +0.08), not a fixed quota. Each session item preserves its native score, relative rank, adjustment and rationale. This is a transparent starting policy, not a validated optimal balance; it must be evaluated and calibrated against real outcomes.

Timing keeps each activity's evidence meaning:
- Exam questions use hierarchical exact-question → related-skill → subject → global learner history estimates, based on active answering duration; marking dwell remains separate.
- Memory flashcards continue using the existing observed session-pace estimate.
- Memory analysis items can receive an exact-item duration estimate after repeated trustworthy observations, calculated from the observed shown-to-reveal and reveal-to-grade elapsed components. This is an elapsed activity estimate, not a claim about uninterrupted effort.
- Items without sufficiently reliable estimates remain visible as unestimated rather than receiving invented durations.

### Executable finite session controller

**src/tools/learningSessionLifecycle.js** now provides a testable state machine:
1. A finite first pass covers every item in the selected micro-session.
2. A shuffled repair sweep includes incorrect retrieval, partial outcomes where the activity warrants a retry, and meaningfully uncertain responses.
3. Exam questions with partial marks are not automatically repeated wholesale; repair can be explicitly requested based on the learner's interpretation of part/skill evidence.
4. Retries are bounded (initial default: one additional attempt); unresolved work becomes an explicit future obligation.
5. Successful same-session repair is only “resolved for now”, not durable mastery.
6. Sessions can be paused, resumed or deliberately stopped; unfinished work and repair needs not yet reached are preserved.

The Scheduler opens the exact selected flashcard, analysis item or exam question in its owning tool and passes the session ID through. Memory evidence and exam-attempt evidence retain their native record semantics; the Scheduler associates them by session ID and target ID. The learner confirms the first-pass/repair interpretation in Scheduler after the source tool saves the attempt. This avoids fabricating a generic grade for a multi-mark question.

Unresolved future obligations are also fed back into later plans. Scheduler gathers them from prior stopped/completed sessions, deduplicates by stable learning-object ID, filters them against the selected subject and exam scope, and gives them an explicit provisional priority adjustment. A Memory obligation can be included even when its ordinary SRS due date is later; an exam obligation is reintroduced through the exam-question selector. Obligations remain visible when a trustworthy duration estimate is unavailable. A later successful Memory retrieval (easy grade) or a confident full-mark exam attempt can retire the old obligation; merely scheduling or attempting it unsuccessfully cannot. Source session IDs and the original reason are retained.

### Persistence, export and sync boundary

The frontend has a separate account-owned `learningSessions` IndexedDB collection (database version 23). A session record stores stable learning-object references, subject/planning context, current phase/status, per-item progress, future obligations and an append-only event history. Existing event records cannot be rewritten; each state change must append an audit event; terminal sessions are immutable. Records are size-limited and included in the normal sync outbox and backup/export/restore path.

The real-browser account lifecycle suite exercises Scheduler plan creation, saved session state, starting a session, full-page reload and restoration of the in-flight learning item. It also exercises the cold question capture/attempt flow and the read-only mixed preview. Pure policy and IndexedDB suites cover lifecycle transitions, repair limits, history immutability, backup replacement and workspace isolation.

The Cloudflare Worker's allowlist and tests now include `learningSessions` on backend draft PR #10. Neither frontend PR #24 nor backend PR #10 is merged or deployed; a live remote sync round-trip is not claimed.

### What Scheduler v1 is not yet

This is a usable first execution slice, not the completed rolling-horizon learning-allocation system. Remaining integration includes:
- fixed events, assessments, deadlines and availability contracts from Todo/calendar sources;
- Timer interruption/context and complete actual-duration observations;
- Mindmap prerequisites and relationship-driven acquisition/reactivation;
- empirical daily productive-capacity samples (the current Scheduler uses learner-reported availability as its hard clock-time ceiling; it does not yet apply validated historical-capacity calibration);
- replanning a persistent daily plan as work, deadlines and new evidence change;
- automatic next-session sequencing with a complete durable plan manifest, including days where all work is unestimated;
- more detailed skill/part-level exam repair and whole-paper practice;
- a fully integrated Tracker/decision-trace surface and retention prediction-error calibration.

The priority resolver, Scheduler allocator and learning-session controller remain logically separate. Scheduler coordinates; it must not take ownership of the underlying question/card/analysis/task records. The long-term Scheduler will consume canonical tasks/commitments from Todo, learning obligations from Memory/assessment, observed timing/context from Timer, and topic/prerequisite links from Mindmap.

## 8. Explainability, evaluation and developer-supervised improvement

NeuroNet has two distinct improvement loops. They must cooperate, but they must not be conflated.

### 8.1 Learner-level adaptation inside the application

This is the runtime loop: observe the learner's evidence, update learner/item estimates within the active policy, and use those estimates to improve future selection, scheduling and feedback. Its scope is the learner and the evidence available to the application. It must remain bounded, evidence-weighted and attributable to explicit policy versions. Runtime adaptation is not permission for the application to silently rewrite its own underlying algorithms.

### 8.2 Developer-level improvement of NeuroNet itself

This is an external review and engineering loop. The owner brings expert human-learner intuition; an external frontier AI model can contribute broad technical, scientific and reasoning knowledge. Together, reviewers inspect NeuroNet's actual decision records and outcomes to judge:
- what the system handled well and should preserve;
- where its assumptions, estimates, priorities or explanations were weak;
- whether a result reflects a genuine policy weakness, sparse/noisy evidence, an implementation defect or an unresolved product trade-off;
- what should be changed, what should be tested first, and what should deliberately remain unchanged.

The reviewers are not assumed to run inside the NeuroNet application. The app's job is to make its behaviour sufficiently inspectable and reproducible for this developer process. Human judgement and AI analysis are inputs to engineering review, not unquestionable ground truth. Any proposed change needs an explicit rationale and evidence; the owner retains control over product direction and consequential policy decisions.

### 8.3 Evidence needed for a meaningful audit

For important decisions, retain enough decision-time context to reconstruct the actual path: source evidence and evidence quality; learner/item estimates and uncertainty; candidate factors and their contributions; policy/model versions and relevant parameters; scope, constraints and exclusions; selected, deferred or rejected candidates; timing/capacity assumptions; and the explanation shown to the learner. Preserve links to resulting outcomes so reviewers can assess both the decision and what happened afterwards.

The explanation must be generated from the inputs and path actually used, not written as a plausible justification after the fact. Distinguish observed facts, learner reports, model estimates, policy interpretations and reviewer opinions. Preserve unknowns rather than filling gaps with inference.

The earlier “chess engine” comparison is the guiding interaction: reviewers should be able to inspect NeuroNet's choice alongside the owner's independent judgement, understand disagreements, and decide whether the system or the human reference has the better-supported view. This is a comparison aid, not an assumption that either side is always correct.

### 8.4 Turning reviews into durable improvements

A useful developer review should leave an inspectable trail from a concrete decision/outcome to a finding, proposed change, test case or simulation, and eventual implementation decision. Successful behaviour and known limitations matter too: retain good policies rather than changing them merely to demonstrate activity. Where a weakness is reproducible, capture it as a regression/scenario test before or alongside the fix. Compare candidate changes with existing behaviour and simpler baselines where appropriate.

Developer review findings must remain distinct from learner evidence. A developer's opinion that a decision was poor must not be written as though the learner failed a retrieval attempt; it is evidence about the quality of NeuroNet, not about the learner's knowledge.

### 8.5 Current implementation boundary

The current Scheduler preserves per-session item priority traces, policy versions, timing estimates, planning constraints and selection rationale. The pure retention-calibration foundation preserves forecast and adjustment provenance. These are useful foundations, not yet a complete inspectable/exportable learner-level decision history or a developer evaluation workbench. Replayable end-to-end decision traces, durable review findings, comparison reports and the integrated evaluation workflow remain future work.

## 9. Storage growth and cloud retention (deferred)

NeuroNet should preserve complete local learning history for now. Rich attempt events are valuable for auditability, longitudinal analysis, calibration and reconstructing why the planner made a decision. Text-only question prompts and attempts are expected to be relatively small, but growth should be measured rather than guessed.

The future scaling issue is tracked in [#26](https://github.com/AIGsniperYt/neuronet/issues/26). It is deliberately deferred until actual database growth, record sizes, sync payloads, backup duration and provider quotas show that optimisation is needed.

Keep these concerns distinct:

- **Incremental backup/sync** sends only changes since a known cursor or snapshot. It reduces repeated transfer and snapshot work; it does not reduce the remote data retained.
- **Compression** reduces bytes transferred or stored, at the cost of CPU, latency and implementation complexity. Benchmark representative JSON before selecting a codec or compression boundary.
- **Cloud compaction/retention** changes what the remote service keeps. Later designs may retain recent raw events and versioned summaries for older periods while preserving the complete local archive and export.
- **Persisted learner state** can hold compact, reusable estimates and decision parameters so every session does not need to re-derive them from the full history. Summaries must retain policy/version provenance and remain rebuildable from their source evidence.

Do not truncate local evidence, impose a cloud retention cap or add compression pre-emptively. If optimisation becomes necessary, measure collection growth and per-record size first, then compare incremental transfer, transport compression, storage compression and remote archival separately. Preserve event identity, time ranges, account isolation, deletion/restore behaviour and user export.

## 8. Explainability, evaluation and the two improvement loops

NeuroNet is intended to be an inspectable, deterministic learning engine whose behaviour can be evaluated and improved rather than a black box that emits study recommendations.

The owner's chess-engine analogy is an important design reference: a chess engine such as Stockfish can search positions and tune the evaluation weights within an objective and feature vocabulary supplied by its designers. It can improve how it combines and weights known factors through repeated evaluation/self-play, but it does not thereby discover the complete theory of chess or independently decide which new strategic concepts should exist. NeuroNet should follow the analogous separation, without assuming chess-engine algorithms can be copied literally.

### In-application adaptation

The running application observes an individual learner and updates supported learner-specific estimates/parameters from evidence. Examples include item-local retention calibration, uncertainty estimates, duration estimates and learner-capacity estimates. Such adaptation must be:
- deterministic/reproducible where the same version, inputs and evidence are supplied;
- bounded, gradual and explicit about the parameters it is permitted to change;
- based on activity-appropriate evidence, not a forced universal score;
- versioned, with before/after values, evidence references, update reason and policy version retained;
- reversible or rebuildable from retained evidence wherever practical;
- evaluated against baselines and held-out/future observations to detect overfitting and harmful drift.

This loop optimises within a developer-defined model: its objective, factors, relationships, constraints and permitted parameter ranges. It must not silently invent new objectives or claim that parameter tuning alone discovers missing learning theory.

### Developer-led model improvement

A separate improvement loop belongs to the developers. It uses the accumulated decision and outcome record to inspect whether the model's current concepts, factors, objectives, relationships and constraints are sufficient. The owner contributes expert-learner judgement and lived learning experience; an AI research/analysis assistant can contribute relevant scientific knowledge, alternative hypotheses, scrutiny and test design. Neither is treated as infallible ground truth.

This loop may decide to retain the model, retune existing weights, change a factor's definition, introduce/remove a factor, alter relationships, revise constraints or replace a policy. Such structural changes are deliberate, reviewed model changes with a new version and regression/simulation coverage; they are not spontaneous in-app adaptation.

### Decision and evidence record

To make both loops possible, important planner/adaptation decisions should be inspectable after the fact. The record should identify, as applicable:
- decision and target IDs, timestamp, learner/account scope and context;
- candidate set, eligibility/exclusion and constraints;
- input evidence references and the observed/predicted values used;
- model, policy, objective and parameter-set versions;
- factor contributions, weights, normalisation and any strategic adjustments;
- chosen action, alternatives/deferred items and the reason for selection;
- prediction made, expected outcome/time horizon and uncertainty;
- subsequent outcome evidence, comparability/quality assessment and prediction error;
- parameter changes, prior/new values, update rule and provenance;
- developer review, hypothesis, experiment, decision and resulting model version.

The exact record schema should be designed around real decisions and storage measurements rather than logging every intermediate computation indiscriminately. Preserve the ability to reconstruct why an important decision happened. Separate immutable learner evidence from derived estimates and policy outputs. Avoid claiming a decision is explainable merely because it has a prose label; retain the numerical contributions and source evidence needed to audit it.

### Evaluation discipline

Use deterministic scenario simulations and regression tests for known invariants; compare policy versions against baselines; inspect prediction calibration and downstream learning outcomes over time; and retain negative as well as positive findings. Distinguish correlation from causation, comparable from incomparable attempts, and same-session repair from durable retention or transfer. A proposed factor or weight change should state its hypothesis, expected benefit, risks, affected scenarios and evidence that would make us keep or revert it.

The objective is not to make the algorithm endlessly complex. It is to make its decisions useful, empirically inspectable and improvable, while keeping the model comprehensible to the learner and developers.
