# Learning allocation, temporal evidence and exam practice

> **Architecture correction — 19 December 2026:** This document records earlier design exploration, not the current implementation contract. The standalone Learning Target entity and its association, lifecycle, priority and prerequisite subsystems have been retired. Canonical Topics are the only curricular structure. Memory and Exam Questions carry direct Topic associations; their source-native evidence, Topic revision history, Topic evidence summary, assessment-to-Topic mapping and Topic-based coverage balancing remain. Scheduler priority comes from the existing Memory/Exam candidate policies, cross-activity normalisation, essential-work rules and explicit Topic coverage. Do not revive Learning Target stores, sync collections, APIs or policy modules based on the historical sections below. Reactivation and prerequisite gating are not currently implemented as separate Topic features.


**Status:** Frontend draft PR #24 contains the exam-first learning foundation, date-specific multi-day candidate/workload recomputation, confirmed-window placement and an append-only Scheduler revision store. The account-owned schedulerPlanRevisions collection supports empty/deferred-only plans without a LearningSession anchor, participates in backup/export/restore and sync outbox paths, and uses atomic same-workspace numbering; concurrent offline-device sequence collisions preserve immutable revision IDs and are surfaced rather than overwritten. Schema version is 16 and IndexedDB version is 26. Scheduler now observes meaningful canonical source changes and raises reasoned stale-plan notices; the learner explicitly rebuilds to append a new revision, so already-shown plans are never silently rewritten. Current real-browser coverage includes first-pass/stopped sessions, Memory evidence, local/off-screen/remote Todo changes, Timer history, actual availability changes, fixed-event add/reschedule/removal and trusted Todo due-date edits. Frontend PR #24 and backend PR #10 remain drafts; no live backend deployment or cross-device cloud round-trip is claimed. Latest branch head is 160e92cc186556875d0c482929c908f9f5e2b0ac (application/test head a3a62284ad960ef68036b7c0705bd38a72996e92). Frontend workflow #50004508764 passed 1,356 assertions, 0 failures with all six browser scripts; Qt workflow #50004508475 passed Ubuntu 24.04 and 26.04.
**Date:** 2026-12-17

## 0. How developer documentation should explain NeuroNet

**The algorithms may be sophisticated; the explanations should be easy to follow.** Developer documentation is for understanding and maintaining the system, not for proving how technical its author can sound. Precision and readability are both requirements. Do not remove important distinctions to make a description shorter; explain those distinctions in ordinary language.

Use these rules whenever documenting a policy, model, data contract, implementation or design decision:

1. **Lead with the plain-English meaning.** Say what the part of NeuroNet does and why it exists before introducing internal names, equations or implementation details.
2. **Use a technical term only when it adds precision.** Define it the first time it appears, in the same paragraph. Prefer “the latest recorded result” to “terminal observation”, “items waiting to be practised” to “obligation queue”, and “the information available when the decision was made” to “decision-time context”, unless the technical term is genuinely needed.
3. **Explain the actual rule, not just its label.** For a policy, show its inputs, conditions, outcome and reason. A table with “When this happens / NeuroNet does this / Why” is often clearer than several dense paragraphs.
4. **Use a small concrete example.** Show realistic Memory and exam examples where they clarify the rule. Explain what the example demonstrates and what it does *not* prove.
5. **Keep different kinds of information distinct.** Label observed results, learner-reported confidence, model estimates, policy decisions and developer opinions. Never describe an estimate as a fact or a confidence rating as correctness.
6. **Explain numbers fully.** State units, the meaning of a score, how a threshold is used, whether a weight is provisional or validated, and what happens at the boundary. Never present unexplained constants as though they were scientific truths.
7. **Describe missing information honestly.** Say “unknown” or “not recorded” where appropriate. Explain what the system does when evidence is missing; do not quietly substitute zero, an average or an invented default.
8. **Separate the idea from the current implementation.** Mark each important behaviour as *designed*, *implemented*, *tested*, *empirically validated* or *deployed*. A passing software test proves that code follows a rule; it does not prove that the rule is educationally optimal.
9. **Make limitations visible.** Say what the rule does not consider yet, what it assumes, where it may be wrong and what evidence would justify changing it.
10. **Keep paragraphs focused.** One main idea per paragraph. Use headings, short lists, tables, diagrams and a small glossary when they genuinely make the logic easier to navigate. Do not replace an explanation with unexplained abbreviations or a wall of terminology.

A useful standard for every important algorithm section is:

- **Purpose:** what problem this part solves.
- **Inputs:** what information it reads, including what can be missing.
- **Rule:** the conditions and calculations, in the order they are applied.
- **Result:** what NeuroNet returns or changes.
- **Example:** one ordinary scenario and its outcome.
- **Boundaries:** what it does not infer or decide.
- **Evidence and status:** tests, validation and deployment state, clearly separated.

Custom analogies are welcome when they illuminate the idea. State where an analogy stops matching the real system; an analogy must never replace the actual rule. The goal is faithful understanding, not watered-down logic and not academic-sounding prose.

## 1. Product scope

NeuroNet is fundamentally an **exam-practice and learning-performance system**. It was not conceived as a conventional flashcard app with exam questions added later. The default learning philosophy is to put effort into answering questions, applying knowledge, diagnosing lost marks and improving performance. Compact Memory/recall prompts are supporting methods when they genuinely help acquire, repair or consolidate the knowledge needed to answer questions.

A flashcard-like item and an exam question are not competing kinds of learning. They are different practice formats and evidence sources that serve the same underlying learning targets. An exam question may be a sophisticated learning unit with marks, parts, skills, timing, paper/year, exposure and mark-scheme metadata; a short retrieval prompt may isolate one component of the same target for efficient repair or consolidation.

The planner should ask **what knowledge or skill needs attention, and which practice action is most useful?** It must not make the learner's objective depend on whether a record happens to live in the Memory or Exam Questions tool.

Preserve activity-specific evidence meanings: a mark ratio is not a Memory grade, confidence is not correctness, and short retrieval success does not prove unfamiliar-context application. Storage can remain normalised into separate canonical records; the learning and planning logic should reason coherently across them.

The shared learning model should be able to distinguish, where evidence supports it:
- understanding and conceptual completeness;
- independent retrieval;
- application and multi-step execution;
- analysis/evaluation;
- transfer to unfamiliar contexts;
- reliability over time / retention;
- fluency and answering efficiency.

These dimensions must not be collapsed into one oversimplified mastery score. One exam question may contribute evidence about several skills; one learning target may be practised through several questions and, where useful, a compact Memory prompt. The source tool remains the owner of original questions, mark schemes, prompts and attempt events; a shared target/interpretation layer connects them without duplicating content or erasing provenance.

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
- Marks and learner-reported confidence are complementary signals and should be invited together wherever practical. Neither is a substitute for the other: marked attempts may have missing confidence, and unmarked/external attempts may still carry confidence.
- Marks describe observed performance; confidence describes how sure the learner felt. Store them separately and do not collapse them into one score. Timing is a third independent signal.
- Confidence should normally be collected immediately after answering and before mark-scheme/feedback reveal. Missing confidence stays unknown; it must never be silently prefilled as moderate or inferred from marks.
- A learner's confidence remains learner-reported evidence, not verified competence. A single attempt does not diagnose overconfidence or underconfidence; interpret patterns across repeated comparable attempts.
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

### Retention prediction and the in-application adaptation loop — experimental integration

**src/tools/retentionPredictionModel.js** supplies an interpretable recall-forecast baseline. It derives survival observations from Memory evidence without relabelling S/D/U as probabilities:
- a learner-reported `easy` retrieval after a previous confident retrieval is right-censored evidence: recall still succeeded at that elapsed interval;
- a subsequent `kinda` or `didnt_know` is interval-censored evidence that confident retrieval was lost sometime between the last confident retrieval and the observed failure;
- repeated failures in the same unresolved interval are not counted as independent forgetting events; a later confident retrieval establishes the next interval anchor;
- an item-specific exponential survival rate is fitted from these observations and, where peer evidence exists, regularised toward a pooled rate from other targets with the same Memory kind, subject and retrieval action where that context is known;
- the forecast is (P(\text{confident retrieval at }t)=e^{-\lambda t}), with a constant-hazard assumption. Partial `kinda` evidence currently maps to a provisional recall value of 0.5 and evidence weight of 0.5.

The model only uses evidence available at forecast time, requires a previous confident-retrieval anchor and sufficient successful/failure evidence, and returns unavailable rather than fabricating a probability when those conditions are not met. Observation IDs are preserved through the fitting normaliser, so forecast provenance links to the exact fitted interval observations and then to the underlying attempt IDs; deterministic tests assert both target-local and pooled references. It records model version, evidence references, half-life, rate, context/pooling scope and assumptions. It is a baseline to challenge against more flexible survival curves and real learner trajectories, not a validated final forgetting law.

**src/tools/retentionSessionAdapter.js** connects this model to the Scheduler's Memory first-pass event:
1. It finds the most recent available, not-yet-evaluated forecast for that target.
2. It compares the forecast with the next actual Memory grade at the observed retrieval time. The current provisional mapping is `easy → 1.0`, `kinda → 0.5`, and `didnt_know → 0.0`, with explicit evidence weights of 1.0, 0.5 and 1.0 respectively. Evidence is calibration-comparable only when its observed time is within the configured one-hour window and its subject/retrieval-action context matches the forecast; mismatches remain recorded with an exclusion reason and cannot tune the item parameter.
3. It updates the target-local calibration state only when the evaluation is comparable and sufficient effective evidence has accumulated.
4. It creates a new forecast for the next review time proposed by Memory's existing post-attempt state (`memoryAfter.nextReview`), using the updated item-local interval multiplier.

The forecast, prior evaluation, calibration options and before/after parameter summary are stored in the same append-only first-pass event. This ensures the record exists even when the last item completes the session and terminal records become immutable. Scheduler displays the forecast/evaluation/update history in an expandable section and includes it in JSON decision-history export. **src/tools/retentionCalibrationHistory.js** deterministically rebuilds item-local state from saved session events in observed-time order, so the derived calibration state is reconstructable rather than an opaque cache.

The calibration multiplier changes the *next experimental forecast's time scale only*. It does not alter the live Memory SRS interval or due date. The exponential constant-hazard assumption, grade-to-probability mapping, partial-recall weight, one-hour timing comparability window and context pooling remain provisional. A missing confidence/uncertainty value is not treated as zero: only explicit measured/reported uncertainty can trigger the uncertainty branch of the repair policy. This is the first usable in-app parameter-adaptation loop, not a validated memory model. Longer-term evaluation, alternative survival curves, broader learner/context factors and developer-led model improvements remain essential.

## 4. Finite session repair

The new module **src/tools/sessionRepairPolicy.js** separates three stages:

1. **First-pass coverage:** complete the selected scope without letting one difficult item monopolise the session.
2. **Repair sweep:** revisit items that were missed, partially retrieved, explicitly flagged for follow-up, or accompanied by meaningful reported/modelled uncertainty. Shuffle the sweep rather than replaying the original order.
3. **Future obligations:** if an item remains unresolved after its bounded in-session repair opportunity, carry it into future planning instead of repeatedly looping over it now.

The default pure policy allows one additional repair attempt in the same sitting. That number is configurable and must be evaluated against varied learner scenarios before it is wired into the live workflow.

Uncertainty and correctness are separate signals. A correct but uncertain response may deserve another check. A correct and confident response usually does not. Slow answering by itself does not prove uncertainty.

For marks-based questions, a less-than-perfect score is not automatically enough to add the whole question to the repair sweep. The caller should use question-part / skill diagnostics or an explicit repair judgement; a minor mark loss should not trigger needless full-question repetition by default.

A successful repair releases the item from the current sweep, not into a claim of mastery. It remains eligible for later spaced retrieval and transfer/application practice.

## 5. Daily workload envelope and micro-sessions

The current **src/tools/microSessionPolicy.js** is the first pure allocation foundation. It establishes that the day's workload is the wider objective and that this work should be distributed across several finite sessions. The complete design must preserve both levels: a sensible daily amount of work and the smaller sessions that make that work manageable.

### Three daily workload bands

The rolling planner should communicate three related bands:

1. **Essential floor:** the highest-consequence work that should not keep being displaced. This is not a moral minimum or a promise that everything can always fit. When infeasible, show the conflict and available trade-offs rather than hide work or blame the learner.
2. **Recommended target:** the system's best estimate of a worthwhile, sustainable day's learning, based on importance, weakness, deadlines, retention needs, breadth, available time and observed productive capacity.
3. **Optional stretch:** additional valuable work that may be worthwhile when the learner has capacity and the expected benefit remains meaningful. It is not an instruction to fill all remaining free time.

These are recommendations, not rigid quotas or universal minute counts. Available clock time and productive capacity are separate inputs. Availability is a hard constraint; historical productive capacity is a soft, revisable estimate. Unknown duration remains unknown, and mixed activities must not be reduced to a misleading count of cards.

The planner must account for **diminishing returns**. Extra work should not be prescribed merely because clock time remains. The value of another session depends on likely learning benefit, urgency, remaining coverage, quality of recent performance, sustainable capacity, recovery and opportunity cost. Exact curves and thresholds must be explored with scenario simulations and later learner evidence.

### Distributing the daily workload

The daily envelope is divided into multiple small, concentrated sessions rather than one compulsory hour-long block or one enormous task list. Session duration should fit the learning action and observed learner patterns; there is no universal fixed session length and no requirement that every session be identical.

- Each session has a finite, understandable purpose and stopping point.
- Completing one session is meaningful progress; the learner can stop there without losing the remaining plan.
- The next sensible session should be ready, so the learner does not have to reconstruct the priority decision every time they return.
- The day's remaining work is reconsidered when new evidence, interruptions, availability changes or completed work materially alter the plan.
- Session boundaries are not automatically recovery breaks. Recovery is a separate recommendation based on sustained work and available evidence.
- More free time creates an opportunity to consider more work, not an automatic obligation to prescribe it.

### Current pure-policy behaviour

The preliminary daily envelope in `src/tools/dailyWorkloadEnvelopePolicy.js` separates the estimated essential floor, recommended planning budget and optional stretch. It uses self-reported availability as a hard ceiling when supplied and historical productive time as a provisional soft capacity anchor. Optional stretch is computed separately and is not added to the normal plan automatically.

Scheduler now renders these three bands distinctly and reports the hard availability ceiling beside the selected workload target. The recommended target remains the default. An explicitly unchecked-by-default learner control requests optional stretch; `buildMixedLearningSessionPlan()` honours that request only when the envelope itself exposes a positive optional stretch after its history, readiness, useful-demand, diminishing-efficiency and hard-availability gates. The selected band/target and original learner choice are stored in the saved session planning context. A rejected/unavailable request falls back to the recommended target without relaxing any policy bound. This closes the control/UI gap, not the broader validation of the provisional envelope formula.

**Observed-capacity uncertainty (policy v2):** when the minimum history threshold is met, `resolveDailyStudyBudget()` calculates the historical median and median absolute deviation (MAD) of observed productive-day samples. It derives a dimensionless variability ratio `MAD / median` and a stability factor `1 / (1 + MAD / median)`. The factor is 1 for zero observed dispersion and decreases as typical day-to-day dispersion increases. It is not a probability or a calibrated confidence interval.

The factor multiplies the discretionary stretch ratio used to move the recommendation from the historical median towards a higher self-reported availability. The daily envelope also multiplies its optional-stretch cap by the same factor. This deliberately tempers extrapolation from volatile observations. It does **not** change the supplied availability ceiling, the median capacity anchor, or the rule that essential demand can raise the recommended floor within the available limit. Optional stretch remains separate and is never scheduled automatically. If there is not enough history, the factor remains unknown and the existing self-report/provisional fallback is retained.

MAD gives an isolated extreme day less influence than a range or standard-deviation measure: a single unusually long day does not by itself pull the median upward. As higher productive days become the sustained majority of the observed window, the median and recommendation can rise. The current evidence source is observed answer-phase duration on days with recorded learning activity; it does not know about unrecorded days off, the learner's historical availability on those days, or why a day was unusually short/long. It therefore tempers the use of observed data but does not yet solve availability inference, unusual multi-day disruption or validate answer-phase time as a complete capacity proxy.

The session packer in `src/tools/microSessionPolicy.js` now enforces the essential floor at the allocation boundary:

1. A candidate is in the essential tier only when it is explicitly marked `essential: true` or is carried forward with `futureObligation: true`.
2. Essential candidates are ordered before discretionary candidates even when a discretionary item has a higher raw/native priority score.
3. Within each tier, the existing shared priority score, resolver decision order, due-date and stable-ID tie-breaks continue to apply.
4. The ordinary daily budget and item-duration constraints still apply. Essential work that cannot fit remains deferred and the envelope reports an unmet essential-duration conflict; an item with no trustworthy duration remains unestimated rather than being packed using an invented time.
5. The selected/deferred records preserve the essential flag so the decision remains inspectable.

For example, when a two-minute unfinished obligation and a two-minute optional item compete for a two-minute day, the obligation is packed first even if the optional item's activity-native score is higher. The optional item is explicitly deferred.

This enforces the floor for items that upstream policy has already identified as essential; it does **not** yet decide that every important, urgent or deadline-sensitive candidate should be essential. That classifier still needs explicit trustworthy inputs. The envelope itself is preliminary, not the completed workload controller: uncertainty-aware capacity adaptation, deadline/importance interactions, sustained-load and recovery modelling, diminishing-return simulation and longitudinal validation remain unfinished. These rules are deterministic engineering behaviour, not evidence that the provisional capacity settings are educationally optimal.

Verification: frontend workflow #848 / run `49875088481` passed **1,070 assertions, 0 failed**, including both the allocator-level essential-first regression and an integrated `buildMixedLearningSessionPlan()` scenario; Qt workflow #625 / run `49875088592` passed Ubuntu 24.04 and 26.04 package builds on the same implementation head `7518bbc3be1c8d5edf18ca85e3e81a37c1a3c4e0`.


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
- configure an IANA timezone, recurring weekly permitted-study windows and learner-entered confirmed one-off fixed events;
- build a plan of small sessions, inspect unestimated/deferred work and see a local clock-time slot for every session that fits a confirmed free interval;
- see an explicit unplaced reason when an interval is too short or availability is unknown;
- start, pause, resume, stop and inspect a saved session.

The subject is the finite default scope; optional topic/specification/paper constraints narrow the exam-question bank further. The Scheduler does not currently infer what the learner has been taught from a calendar or syllabus-completion model. Until those relationships are connected, it works from the question bank and the scope the learner selects.

The current mixed-session preview inside Exam Questions remains an interim, read-only composition surface. It is not the Scheduler UI. The existing Launchpad Today panel remains a task/commitment and due-review summary; it is not the learning orchestrator.

### Todo importance — explicit learner input, advisory Scheduler projection

Todo tasks now have an optional 1–5 importance field. It is an explicit learner judgement: blank, invalid, fractional, boolean or otherwise non-choice values remain unknown. The value is normalised in `tasksModel.js` and stored in the canonical task record by `normalizeTaskRecord()`; Scheduler does not copy or own the task.

The Tasks surface lets the learner set or edit the value on one-off tasks. Recurring commitments do not receive this task-importance field. Task rows and small-finish suggestions disclose a supplied rating. In triage, date urgency remains primary: overdue/today/upcoming/undated position and the actual due-date order are considered before importance. Importance is only a tie-break between tasks at the same due-date position; it cannot make a later deadline outrank an earlier one.

Scheduler source-adapter v2 includes the numeric `importance` and `importanceState` (`learner-declared` or `unknown`) in its read-only Todo projection. A separate, narrow policy now consumes the projection for essential-work classification only when the task is open, importance is at least 4, the canonical date-only due date is valid and the adapter marks it due today/overdue. The candidate is unestimated and cannot become a fixed interval or timed study item. Importance alone still does not make a task essential, and it must not be conflated with Memory's distinct importance scale.

Verification for the Todo-importance-only slice was frontend #950 (1,191 assertions) and Qt #727. The subsequent essential-workload integration is verified on `e29be3279174a3ba90554081779ab578c18ba9ac`: frontend workflow #964 passed 1,197 assertions with zero failures; Qt workflow #741 passed Ubuntu 24.04 and 26.04 package builds.

### Separate Scheduler Todo finish-suggestion lane — 16 December 2026

`src/tools/schedulerTodoFinishPolicy.js` creates a bounded suggestion lane after the mixed learning-session allocator has produced the planned sessions. It reuses `recommendTaskChecklistFinishes()`; it does not create a second effort estimator. The existing estimator only returns a recommendation when a parent has one or two remaining checklist children and every child has a reliable estimate from at least three completed comparable learner-confirmed/adjusted histories. Explicit effort-group identity and matching subject scope remain mandatory. A partly-started child, unknown group, sparse history, inconsistent sample or anomalous history that leaves too few clean examples results in abstention.

Target scope and evidence scope are deliberately different. Scheduler passes all canonical task records as the estimator's evidence pool, while the `sourceTaskIds` list from the current Scheduler Todo projection restricts which open tasks can be suggested. This preserves historical comparison data without allowing out-of-scope tasks to become targets.

The lane receives only the residual of the selected daily workload target after planned learning-session time. Suggestions are selected sequentially; no more than two are returned and their combined estimates cannot exceed the residual budget. If any high-importance due/overdue Todo obligation remains unestimated, the lane withholds discretionary small finishes and explains why.

The Scheduler displays a distinct “Suggested Todo finishes” section with task, date, learner-declared importance, remaining child steps, duration estimate, comparable sample counts and excluded anomaly counts. They do not appear among Memory/Exam session items, are not fixed calendar slots, do not mark checklist children complete and do not generate Learning/Exam outcome evidence. The planning context retains the suggestion/effort policy versions, selected task IDs and reserved duration; Tasks remains the canonical owner.

This slice is a suggestion-only bounded lane, not task execution or a rolling planner. It still needs explicit learner defer/dismiss/override controls, append-only suggestion-outcome evidence, cross-day anti-loop/fairness and workload simulations for interactions with competing tasks.

Verification on application/test head `e07b13aca783004ebf3188f84f39984dec62679c`: frontend workflow #977 passed 1,202 assertions with zero failures (Task effort 14/14, Todo essential workload 6/6, Scheduler Todo finish 5/5), and Qt workflow #754 passed Ubuntu 24.04 and 26.04 package builds.

### Todo essential-workload bridge — urgent high-importance signals, unestimated only

`src/tools/todoEssentialWorkloadPolicy.js` is a narrow adapter from the canonical Todo projection into the daily essential-work classifier. It requires all of the following: an open Todo task, a valid explicit date-only due date, adapter state `today` or `overdue`, and a learner-declared importance at or above the existing shared high-importance threshold (4/5). The date comes from the canonical Todo task; no inferred assessment date is substituted.

The policy emits stable `todo-task:<sourceId>` candidates with source/task identity, title, importance provenance and deadline provenance. Duration is explicitly `null`; there is no fixed interval or hard-block capability. The mixed planner appends these candidates only to its unestimated partition before running the shared essential classifier. The workload envelope therefore counts them as unestimated essential obligations and explains that their required time is unknown, but it cannot count fabricated minutes toward the essential duration floor.

Scheduler renders each candidate separately with its due date, importance and reason. Todo candidates never enter the Memory/Exam micro-session allocator, never become learning-session items, and never pass through Memory-grade or Exam-mark outcome functions. Planning context records the Todo workload policy version and candidate IDs; the canonical task remains owned by Tasks. The mixed plan policy is version 4.

Upcoming, undated, invalid-date, completed, low-importance or unrated tasks do not enter this bridge. The threshold is reused from the shared essential classifier; due date alone or importance alone never promotes a task.

Verification on application/test head `e29be3279174a3ba90554081779ab578c18ba9ac`: frontend workflow #964 passed 1,197 assertions with zero failures (Todo essential workload 6/6, essential classifier 17/17, mixed planner 21/21); Qt workflow #741 passed Ubuntu 24.04 and 26.04 package builds. This is an essential-obligation signal, not Todo task execution or timed placement.

### Scheduler suggestion-response evidence — append-only Task events

Scheduler's Todo suggestion lane now has three explicit learner responses: `opened`, `deferred` and `dismissed`. The action is scoped to a suggestion from the current saved/generated plan; it does not modify the task's completion state or child checklist.

Each response is appended to the canonical Task as an item in `schedulerSuggestionEvents`. Events have a unique ID, event type, positive ordered timestamp, local date, originating plan ID when available, suggestion-policy version, suggested duration when known and a return date only for deferral. A deferral currently means “defer until tomorrow”; dismissal and opening suppress the suggestion for that local day. After the recorded return date, the task may become eligible again.

The response history is normalised by `taskSuggestionResponseModel.js`; malformed event types, duplicate IDs, invalid dates, unordered timestamps and invalid deferral dates are rejected. IndexedDB `addTask` and `addTasks` enforce exact prefix preservation of existing response events, preventing a stale Task snapshot from truncating or rewriting this history. Because the events are embedded in the canonical Task, the normal Task upsert/outbox includes them. This verifies the local record and sync payload; a live remote round-trip has not been proven by this slice.

“Open in Tasks” records an `opened` event, then passes the canonical Task ID to the Tasks tool. Tasks removes filters as needed, expands the parent and scrolls to it, without starting a timer or changing completion. Defer/dismiss write their event and leave the task itself unchanged. These events are not learning attempts, Memory grades, Exam marks or LearningSession outcomes.

Suppression policy: latest opened/dismissed response suppresses that task for the same local date only; latest deferred response suppresses it until its explicit later return date. This prevents immediate repeat suggestions but is not yet a cross-day fairness policy. A task may be suggested again the next day even if the learner opened or dismissed it, unless they deferred it. Later work must connect real Task progress and repeated history to fairness without making the lane permanently hide unfinished work.

Verification on `6188fb1a6b23508e787f51aa11bd24ffc922da0b`: frontend workflow #994 passed 1,210 assertions with zero failures; Task response model 6/6, Scheduler finish policy 7/7, IndexedDB 73/73 including Task event append-only/outbox checks; Qt workflow #771 passed Ubuntu 24.04 and 26.04 package builds.

### Cross-day fairness for Todo suggestions — policy v2 (verified 16 December 2026)

The Scheduler's Todo finish lane now uses both **progress since the last response** and **recent response history** to reduce repetitive suggestions.

Each response event stores `completedChildIds`, the canonical checklist children already complete at the moment the learner opens, defers or dismisses the suggestion. Opened tasks receive a two-local-day cool-down; dismissed tasks receive a three-local-day cool-down. If a child that was incomplete at response time is completed afterward, the task can return from the following local day. Deferral remains authoritative through its explicitly recorded return date. These rules are finite and never permanently hide an unfinished task.

Among candidate tasks with equal due-date urgency/date and equal explicit importance, policy v2 prefers the task with fewer opened/deferred/dismissed responses in the preceding seven local days. If counts tie, older response history wins, followed by the pre-existing completion-proximity and stable-ID tie-breaks. Due-date urgency and learner-declared importance remain ahead of this fairness adjustment.

The Scheduler can ask the underlying effort recommender for a bounded candidate pool of up to 100, rank that pool for fairness, and still exposes no more than two suggestions. Candidate targeting remains restricted to the current Scheduler source scope while all canonical completed Task records remain available as the estimator's evidence pool.

Tests added in `tests/taskSuggestionResponseModel.mjs` cover completed-child snapshots, cooldown boundaries and progress overrides. `tests/schedulerTodoFinishPolicy.mjs` covers seven-day response frequency and proves that urgency/importance outrank fairness. The append-only Task response storage/outbox tests remain part of the validation gate.

**Verified:** application/test head `a176f8d2d05f9718513e26d26bb29765d9c3b9dd`; frontend workflow #1008 / run [49920632649](https://github.com/AIGsniperYt/neuronet/actions/runs/49920632649) passed 1,214 assertions with zero failures (Scheduler Todo finish policy 9/9; response model 8/8; IndexedDB and both authenticated browser flows passed). Qt workflow #785 / run [49920632549](https://github.com/AIGsniperYt/neuronet/actions/runs/49920632549) passed Ubuntu 24.04 and 26.04 package builds. The live ledger is 200/505 (39.6%); the three fairness deliverables are checked in issue #27.

### Recurring commitment workload bridge — due today as unestimated obligations

The existing daily dashboard treats today's recurring commitments as part of the learner's required set. The Scheduler now brings that same daily responsibility into its shared essential-work view while preserving the separate Commitments model.

`src/tools/schedulerSourceAdapter.js` expands canonical daily/weekly recurrence rules across an explicit seven-local-day window, scoped by the selected subject as before. The projection retains each occurrence's source ID, date, recurrence/cadence and status. Its horizon begins today; it does not manufacture overdue occurrences for historical missed days.

`src/tools/commitmentWorkloadPolicy.js` applies the daily rule:
- An occurrence with status `due` on today's local date is an open commitment and enters the shared essential-work classifier as an unestimated obligation.
- An occurrence marked `done` or `skipped` today is already cleared and does not enter the floor.
- A future occurrence with status `scheduled` remains forward-looking context. It is previewed in a separate seven-day list and does not contribute to today's essential floor.
- Historical missed dates are not generated or backfilled.

A due commitment is considered part of the essential daily set because it is a user-authored recurring responsibility and is already included in the existing daily dashboard's required count. It has no known duration or time-of-day in the current model. The Scheduler therefore adds no minutes to the essential duration floor, but reports the open commitment under unestimated essentials. It never becomes a Memory/Exam session item, clock-time placement, fixed interval or hard calendar block.

The Scheduler source summary reports due, completed, skipped and upcoming occurrences. Saved planning context records the commitment workload policy version, due occurrence IDs, cleared counts, the upcoming count and a bounded list of upcoming occurrence IDs/dates. Canonical commitments stay in the Commitments store; the Scheduler does not create Task copies or mutate completion. The separate Todo small-finish lane is withheld while a due commitment remains unestimated, so optional checklist work does not leapfrog a current required responsibility.

Verification on application/test head `7e3557cf3c36c67fabfe35028404d2da8db2c582`: frontend workflow #1021 passed 1,223 assertions, zero failures (commitment workload policy 7/7, Todo finish gate 10/10, mixed planner 22/22); IndexedDB suite 73/73 and both authenticated browser acceptance flows passed. Qt workflow #798 passed Ubuntu 24.04 and 26.04 package builds.

This is a date-level obligation bridge, not calendar scheduling. Explicit fixed-event and availability records—including timezone, recurrence exceptions, overlap and hard/soft constraints—must be designed before any commitment or task is placed into a clock-time interval.

### Cross-format priority: transitional implementation, shared target model as the destination

The current implementation still has source-specific Memory and exam-question selection policies. Their native measurements are not interchangeable, so **src/tools/mixedLearningSessionPolicy.js** currently compares within-activity percentile ranks and applies a small explicit provisional exam-practice preference (+0.08). This is useful transitional plumbing for mixed sessions, not the final product philosophy.

The intended design is not "Memory versus exam questions". It is one learner/knowledge model that evaluates the target and the evidence available about it, then chooses the most useful practice action. A target may be practised by an exam question, a question part, a short retrieval prompt or another suitable activity. The system should:
- maintain shared target-level dimensions where evidence can support them;
- preserve source-specific observations and uncertainty rather than converting every outcome into one fake common grade;
- use adapters to interpret marks, confidence, Memory outcomes, part/skill evidence and timing in their correct contexts;
- choose a suitable action for the target, not grant arbitrary priority merely because it belongs to one tool;
- keep exam-practice-first author intent explicit in the policy objective, rather than relying indefinitely on a blanket +0.08 bonus.

Every decision remains deterministic and inspectable: policy version, factors, weights, thresholds, evidence references, exclusions, constraints and final action must be recoverable. Initial weights and score mappings remain provisional; simulation and longitudinal evaluation should establish whether they serve the intended learning outcomes.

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

The frontend has a separate account-owned `learningSessions` IndexedDB collection (database version 23). A session record stores stable learning-object references, immutable planning context and numerical decision traces, current phase/status, per-item progress, future obligations and an append-only event history. Existing event records cannot be rewritten; selected/deferred decision-time fields cannot be rewritten; first-pass outcomes cannot be retroactively edited; repair progress and future obligations are monotonic; terminal sessions are immutable. Every state change must append an audit event. Records are size-limited and included in the normal sync outbox and backup/export/restore path.

The real-browser account lifecycle suite exercises Scheduler plan creation, saved session state, starting a session, full-page reload and restoration of the in-flight learning item. It also exercises the cold question capture/attempt flow and the read-only mixed preview. Pure policy and IndexedDB suites cover lifecycle transitions, repair limits, history immutability, backup replacement and workspace isolation.

The real-browser acceptance suite covers complete multi-item Memory sessions, Scheduler-led exam attempts retaining marks/confidence and returning outcomes to the controller, historical capacity samples in saved planning context, reload recovery, pause/resume without losing the current item, the learner-facing Stop action creating future obligations, later scoped reallocation/retirement and portable JSON decision-history export. On implementation code head `c818084b1c1cab67b002bbd56eecbedb0cd1e31b`, frontend workflow #49600198628 passed the model/schema, IndexedDB recovery/cross-tab and browser acceptance stages; both Qt package builds (Ubuntu 24.04 and 26.04) in workflow #49600198607 also passed.

The Cloudflare Worker's allowlist and tests now include `learningSessions` on backend draft PR #10. Neither frontend PR #24 nor backend PR #10 is merged or deployed; a live remote sync round-trip is not claimed.

### What Scheduler v1 is not yet

This is a usable first execution slice, not the completed rolling-horizon learning-allocation system. Remaining integration includes:
- broader external calendar integration, event recurrence/cancellation exceptions, assessment dates/deadlines and typed prerequisites; the initial native weekly-availability/confirmed-one-off-event contract and finite multi-day carry-over placement are implemented, but there is no separate future-day candidate selection or recalculated workload envelope;
- Timer interruption/context and complete actual-duration observations;
- Mindmap prerequisites and relationship-driven acquisition/reactivation;
- historical capacity validation: v1 aggregates daily Memory answer/review and exam answer/marking durations separately. Only answer-phase time contributes to the provisional productive-capacity anchor; review/marking dwell remains visible but does not inflate that estimate. The median is used after four observed days, with self-reported availability as a hard ceiling. This is a measurable proxy, not yet a validated cognitive-capacity model; evaluate its interpretation, minimum-history rule and stretch behaviour longitudinally;
- replanning a persistent daily plan as work, deadlines and new evidence change;
- automatic next-session sequencing with a complete durable plan manifest, including days where all work is unestimated;
- more detailed skill/part-level exam repair and whole-paper practice;
- full Tracker and learner-level longitudinal analytics, broader candidate/constraint audit and policy replay; the current per-session numerical trace and JSON export are a foundation, not a completed developer evaluation workbench;
- empirical validation and controlled production use of retention prediction: the experimental exponential-survival predictor and item-local calibration loop are integrated into Scheduler, with timing/context-mismatched outcomes excluded from parameter updates. It does not alter live SRS intervals or due dates; validate against longitudinal learner outcomes and compare alternative survival models before any rollout.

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

The Scheduler now preserves per-item Memory and exam score decompositions, source attempt references, content versions, cross-activity normalisation/adjustments, estimated-duration source, planning inputs, policy versions, capacity-history samples, deferred/unestimated explanations and lifecycle events. The **Export decision history** control downloads saved session snapshots as JSON. Storage validation protects immutable planning inputs and score traces, first-pass outcomes, prior repair reasons, queue order and future-obligation history from silent rewriting. This is a portable per-session audit record, not yet a full learner-level decision-history system: it does not retain every out-of-scope/ineligible exam candidate, provide automated policy replay, or offer a dedicated developer review workbench. The Scheduler-integrated experimental retention predictor also retains forecast, evaluation, context/timing exclusion and parameter-adjustment provenance, but it is not a validated model and has no live SRS influence. Durable review findings, policy-version comparisons, broader evaluation reports and the integrated learner-level audit surface remain future work.

## 9. Storage growth and cloud retention (deferred)

NeuroNet should preserve complete local learning history for now. Rich attempt events are valuable for auditability, longitudinal analysis, calibration and reconstructing why the planner made a decision. Text-only question prompts and attempts are expected to be relatively small, but growth should be measured rather than guessed.

The future scaling issue is tracked in [#26](https://github.com/AIGsniperYt/neuronet/issues/26). It is deliberately deferred until actual database growth, record sizes, sync payloads, backup duration and provider quotas show that optimisation is needed.

Keep these concerns distinct:

- **Incremental backup/sync** sends only changes since a known cursor or snapshot. It reduces repeated transfer and snapshot work; it does not reduce the remote data retained.
- **Compression** reduces bytes transferred or stored, at the cost of CPU, latency and implementation complexity. Benchmark representative JSON before selecting a codec or compression boundary.
- **Cloud compaction/retention** changes what the remote service keeps. Later designs may retain recent raw events and versioned summaries for older periods while preserving the complete local archive and export.
- **Persisted learner state** can hold compact, reusable estimates and decision parameters so every session does not need to re-derive them from the full history. Summaries must retain policy/version provenance and remain rebuildable from their source evidence.

Do not truncate local evidence, impose a cloud retention cap or add compression pre-emptively. If optimisation becomes necessary, measure collection growth and per-record size first, then compare incremental transfer, transport compression, storage compression and remote archival separately. Preserve event identity, time ranges, account isolation, deletion/restore behaviour and user export.

## 9.1 Current implementation gap: shared learning targets

The shared learning-target foundation is implemented on frontend draft PR #24. It includes stable target records, canonical Memory/exam references, explicit many-to-many links, question-part and content-version handling, account-owned IndexedDB stores (learningTargets and learningTargetLinks), backup/import, account isolation and sync-outbox support. Backend draft PR #10 adds the paired Worker allowlist entries; the intended release has sixteen eligible sync collections, but neither PR is merged or deployed and the new collections have not yet passed a live cloud round-trip.

A read-only evidence projection rebuilds target profiles from canonical Memory and exam attempts whenever needed. It keeps Memory grades separate from exam marks, question marks separate from part marks, and confidence/timing/provenance separate from correctness. The Learning Targets tool creates and archives targets and lets the learner explicitly map canonical practice items. Its browser acceptance proves that deleting target links does not delete original content or attempts.

The shared target/action resolver is now connected to the actual mixed-session ordering path on the draft feature branch. It reads source-native target evidence, ranks each eligible practice candidate against its explicitly linked target/action fit, and supplies the primary candidate order to the micro-session allocator. A candidate linked to several targets is scheduled once and uses its strongest matching target/action decision; its priority is never inflated by adding the same item repeatedly. User selection, unfinished-work, due, repair, low-confidence and application-coverage factors apply only to the particular candidate action they describe. Unmapped candidates remain eligible and use their own explicit selection/obligation/due signals, with the previous activity-native ordering retained as a fallback/tie-breaker. The lifecycle assessment itself remains diagnostic; its source-/dimension-/practice-matched obligations make the exact action eligible and influence that action's priority. Memory SRS and canonical source records remain untouched. The integration is still on an unmerged draft PR, and its initial weights require broader scenario validation before release.

src/tools/studyItem.js remains the Memory/graph presentation model; it is not the shared learner model. src/tools/learningTargetModel.js defines target and association records, src/db.js stores them, src/tools/learningTargetEvidence.js rebuilds their evidence profiles, and src/tools/learningTargetPriorityPolicy.js makes the first shared target/action decisions. src/tools/learningTargetsTool.js is the explicit mapping interface. Topic/skill IDs and Memory metadata remain clues until the learner confirms a link.

Do not "unify" this by flattening records into generic cards or forcing all outcomes into one grade. The target model and evidence projection now exist, and the first shared decision policy now controls mixed-session ordering on the feature branch. The work ahead is to expand the policy's scope/breadth/importance/prerequisite/capacity reasoning, test the integrated ordering against meaningful scenarios and simpler baselines, and calibrate only from defensible evidence. The old activity-native score is no longer the primary cross-activity decision when mapped targets are available, but remains a fallback/tie-breaker. Keep source records and attempt events canonical in their existing tools.

The target model already supports both directions: one target can be practised through several formats, and one question or part can link to more than one target. The operational ordering slice now exercises these relationships in Scheduler tests, including a candidate shared by multiple targets and candidate-specific due handling. The remaining acceptance work is broader scenario coverage, replay against simpler/previous policies and real learner histories before considering the policy validated for release.


### First implementation tranche — bounded contract and source audit (15 December 2026)

The code audit confirms the following existing contracts:

- src/tools/studyItem.js is a read-only Memory/graph presentation model. It currently understands Memory cards, quotes, cues, analyses, sources and past-paper-style records; it is not a canonical learning-target registry.
- Memory attempt evidence (src/learningEvidence.js) identifies the reviewed Memory object through target.kind and target.id. It preserves the learner-reported grade, observed response time, SRS-used duration, review dwell, before/after Memory state and context. It deliberately does not copy prompt/answer content.
- Exam questions (src/tools/examQuestionModel.js) have stable question IDs, versioned assessment content, subject/specification/topic/skill context and stable part IDs. Current and part-level skill/topic references are explicit strings, not yet links to first-class shared target records.
- Exam attempt evidence (src/tools/examQuestionEvidence.js) preserves question ID/version, marks and denominator, confidence, answer/marking durations, part-level outcomes, skill references and provenance. Those observations must remain exam evidence; they must not be rewritten as Memory grades.
- At the start of the implementation audit there was no canonical target registry or persisted practice-to-target association layer. The new target model now supplies that registry and explicit associations; it does not repurpose studyItem.js, Mindmap's generic links or free-text tags as though they already provided the contract.

The next read-only mapping-candidate adapters are also in place. Exam question context exposes question-level and part-level topic/skill IDs as version-aware, explicitly unconfirmed candidates. Memory records expose stable practice references plus subject/deck hierarchy, tags and linked-quote clues for manual mapping. These are not target assignments: candidate records have no target ID, and the adapters never create association links.

The first code tranche established a **pure, deterministic target and association model**, independently testable without IndexedDB or UI dependencies. The next persistence increment has now added the account-owned records. The contract remains intentionally small:

1. A target has a stable ID, subject scope, kind (concept, fact, principle, method, procedure, skill or capability), title, optional description/tags and active/archive status.
2. A practice reference points to a canonical Memory card/quote/analysis or an exam question. An exam reference may additionally identify a stable question part and content version.
3. An association connects one target to one practice reference, with an explicit relationship (practises, assesses or supports), an optional evidence dimension and provenance (manual, taxonomy or import).
4. Associations are many-to-many. One target can use several practice formats; one question and its parts can connect to several targets.
5. Missing dimensions remain unknown. No association is inferred merely from matching tags, names or generic Mindmap links.
6. Helpers adapt existing Memory/exam evidence references without changing source records or evidence semantics. Lookup indexes reject duplicate IDs and dangling target references rather than silently discarding them.

**What this tranche deliberately does not do:** no content duplication; no common marks/grades/mastery score; no automatic semantic diagnosis; no assumption that every Memory card maps to a target; no interpretation of tags as target links; no Mindmap prerequisite changes; no automatic mappings. Derived target profiles are computed on demand from canonical event stores, not stored as a second evidence history. Frontend workflow #49656956094 passed model/schema, IndexedDB recovery/cross-tab, account lifecycle and Learning Targets browser acceptance on code head `46c86d891b022234467ac523154ad794a3af8852`; Qt workflow #49656956072 passed Ubuntu 24.04 and 26.04.

**Bounded delivery sequence:**

- A. Pure target/link schema, canonical reference adapters, deterministic lookup indexes and zero-dependency tests.
- B. Read-only adapters that expose explicit existing exam topic/skill and Memory metadata as mapping candidates, never silently confirmed associations.
- C. [x] Persist confirmed targets/links with account isolation, backup/restore and sync outbox support; paired Worker allowlist change is implemented on backend draft PR #10.
- D. [x] Build a read-only, on-demand target evidence projection, preserving source-native outcomes, question/part scope, confidence, timing, provenance and unknowns; do not persist duplicated derived profiles.
- E. [x] Connect the projection to a confirmed-mapping workflow through the Learning Targets tool.
- F. [x] Connect shared target evidence to the target/action priority resolver and evidence-driven lifecycle/reactivation rules. The read-only lifecycle policy now feeds `learningTargetObligationPolicy.js`, which creates deterministic, explicitly mapped obligations; Scheduler preserves their provenance in existing session history and retires them when the exact trigger clears.

Each step must be accepted by tests before the next widens the integration surface. The first tranche is intentionally a model-and-test change, not another UI feature or a new database migration.


### Shared target/action priority — learner-set importance added (version 3)

**Purpose**

The first resolver answers two questions for every active target with available practice:
1. How much attention does this target deserve compared with other targets?
2. Which currently available practice item best fits that target, and why?

It does not decide when the item should be studied. The Scheduler still controls session length, timing and workload.

**What it reads**

- Active learning targets and their confirmed practice links.
- The current Memory candidates and exam-question candidates selected for the Scheduler's scope.
- The on-demand evidence profile for each target.
- Current due dates, confirmed assessment records explicitly mapped to the target, learner-set target importance, explicit learner selections and unfinished work carried forward from earlier sessions.
- A fixed policy version, configurable weights and two provisional thresholds.

A candidate with no confirmed target link is counted as unmapped by this policy. It is not deleted or excluded from the existing Scheduler; it simply has no target-level decision yet.

**How the evidence is interpreted**

| Evidence found | Meaning used by this policy | What it must not be confused with |
|---|---|---|
| Latest Memory retrieval is "kinda" or "didnt_know" | A Memory retrieval repair opportunity | Exam marks or proof that a whole topic is weak |
| Latest marked exam result for a linked dimension is below 0.75 of available marks | A possible repair opportunity in that exact dimension | A universal mastery percentage |
| Latest recorded exam confidence is below 0.60 | A reason to verify the same mapped dimension with another linked exam question | An incorrect answer, low marks or a reason to practise an unrelated dimension |
| No exam attempt is linked to the application dimension, but an application-linked question is available | An opportunity to gather the first application attempt | Evidence that application ability is poor |
| A linked item is due | A due practice opportunity | Proof of forgetting by itself |
| A linked item is marked as unfinished work from an earlier session | Work that should be carried forward | A new learner weakness |
| A candidate is explicitly selected by the learner | A learner preference that raises the target's priority | A guarantee that this candidate must always be the next item |
| The learner assigns target importance | An optional planning preference, kept separate from evidence and deadlines | A mastery judgement, correctness signal or automatically inferred importance |

The 0.75 mark-ratio and 0.60 confidence cut-offs are **provisional engineering settings**, not research-established boundaries. The comparison is strict: a score ratio of exactly 0.75 is not below 0.75, and confidence of exactly 0.60 is not below 0.60. Missing marks and missing confidence remain unknown.

The policy checks the latest available exam result separately for each target dimension. It does not average different dimensions together. Low confidence is also tied to the dimension where it was recorded: it can raise the verification factor only when a linked exam question for that same dimension is available. Memory grades are read only from Memory events; exam marks are read only from exam events. For example, a Memory card linked to the application dimension does not count as an exam application attempt. An exam question linked to retrieval can provide a marked exam result in that dimension, but it does not become a Memory recall grade.

**How the target priority score is calculated**

Each factor exposes its own value, weight, contribution and reason. Boolean factors contribute their weight when their condition is true; importance contributes 0, half-weight or full-weight; assessment urgency contributes the bounded value calculated by its separate policy. The displayed target score is the sum of those contributions.

| Factor | Default weight | Contribution rule |
|---|---:|---|
| Learner selected | 100 | At least one linked candidate was explicitly selected |
| Unfinished work | 125 | A linked practice item is still owed from an earlier session |
| Due | 55 | At least one linked practice item is due now |
| Repair opportunity | 30 | A relevant source-native repair signal and a matching practice action are both available |
| Low confidence | 18 | Low confidence was recorded and a linked exam question for that same dimension is available to verify it |
| Application coverage gap | 45 | No exam attempt is linked to application, and an application-linked exam question is available |
| Learner-set importance | 20 | The learner marks the target as normal (10 points) or high (20 points); low and unset add no points |
| Assessment urgency | 80 maximum | A confirmed, active assessment is explicitly mapped to this target and falls within the configured preparation window |

Importance is optional and learner-controlled. Existing targets with no importance value remain unknown and receive no importance contribution. The scale is deliberately coarse: low adds 0, normal adds half the weight, high adds the full weight. Changing importance does not change evidence, lifecycle phase, due dates or assessment records. Assessment urgency is not a free-form importance setting: it is calculated only from confirmed assessment records explicitly linked to the target.\n\nThese numbers are weights in a decision score. They are not marks, percentages, minutes or estimates of mastery. The software can prove that it applies the values consistently; it cannot prove that the chosen values lead to better learning. They must be compared with simpler policies and adjusted only when results justify it.

**How the practice action is chosen**

Within each target, candidates are ranked by the following fit order. A candidate's source reason and original source score are also retained so the new policy can be compared with the old one.

| Order | Recommended action | When it applies |
|---:|---|---|
| 1 | Continue unfinished work | The item is carried forward from an unfinished session |
| 2 | Revisit an active reactivation | The reactivation reason matches this item's source and mapped dimension; general external reassessment signals may apply to all linked practice |
| 3 | Repair a specific weakness | A linked Memory retrieval was partial/unsuccessful, or the latest marked exam result for this dimension is below the provisional threshold |
| 4 | Verify low confidence | Confidence is low and a linked exam question is available |
| 5 | Gather application evidence | No application attempt exists and a question is explicitly linked to application |
| 6 | Do due practice | The linked item is due |
| 7 | Build evidence during acquisition | The item's mapped dimension has no qualifying independent success yet |
| 8 | Strengthen evidence during consolidation | Independent success has begun, but the maintenance requirement has not yet been met |
| 9 | Prefer exam practice | The linked exam question is available and no higher fit applies |
| 10 | Use supporting Memory practice | The linked Memory item is available and no higher fit applies |

The seven dimensions—understanding, retrieval, application, analysis/evaluation, transfer, retention and fluency—keep their own exam outcomes. A weak result in understanding recommends an understanding repair; it is not relabelled as an application problem.

The resolver also reads the lifecycle assessment for the target. It uses the stage for the **particular dimension linked to the candidate**, not a blanket target-wide stage. A Memory action can build or strengthen retrieval evidence; an exam action can do the same for its own linked exam dimension. A target may therefore be in acquisition overall because application is still new, while its Memory retrieval action is already in maintenance.

These stage-based action labels are used only after unfinished work, matched reactivation, specific repair, confidence checking, application coverage and due status have been considered. They do not add another number to the target priority score. The score is the sum of the eight explicit factors above; lifecycle affects which action fits, not how many points the target receives.

A source- and dimension-specific reactivation signal promotes only a candidate from the matching source and dimension. For example, a failed Memory retrieval can promote the linked Memory retrieval item without automatically promoting an unrelated exam question. The action record keeps the reactivation reason and the underlying lifecycle stage so the decision can be inspected.

A whole-question candidate can be matched to associations on any of its question parts, because the question contains those parts. A candidate for one specific part can use that part's own association and an applicable whole-question association, but it cannot inherit a link belonging to a sibling part. Content-version links remain tied to the version they describe.

When two actions have the same fit, the policy uses learner selection, due status, due date and then stable ID to break ties. Target decisions are sorted by total factor score, then subject, title and stable target ID. These tie-breaks make the same inputs produce the same output.

**Worked example**

Suppose a target has:
- one Memory card linked to independent retrieval;
- one exam question linked to application;
- a latest Memory grade of "didnt_know";
- no application attempt yet.

The available Memory card matches the retrieval repair, so the repair factor contributes 30. The exam question is also a possible way to gather application evidence, so the application-gap factor contributes 45. The target receives 75 points, and its best-fitting action is the Memory retrieval repair. The exam question remains an alternative.

This does not mean Memory is always preferred to exam practice. It means the current evidence gives a concrete retrieval repair reason, while the application question remains available to gather another kind of evidence. If the learner has not mapped the item to the relevant dimension, the policy cannot make that claim.

**Operational ordering and saved explanations — provisional branch integration**

The shared resolver now controls the mixed candidate order in Scheduler on this feature branch. The order is applied before micro-session allocation, and the allocator preserves the resolver's deterministic tie-break order when scores are equal. Each saved session item carries the decision policy version, rank, action score, target IDs, selected target/action fit, factor-level reasons and the activity-native score retained as a tie-breaker. The saved plan context also records the target decisions, their evidence profiles, weights, thresholds, lifecycle context and reactivation obligations.

The candidate-level ordering rules are:

1. Build the eligible pool through the existing Memory selector, scoped exam-question selector and explicit future-obligation path. This step does not invent candidate durations or widen the learner's selected scope.
2. For every candidate, consider only active targets connected by explicit confirmed links and the resolver's eligible action matches. Each target's relevant factor weights are applied to that particular action: a due date boosts the due item, a learner selection boosts the selected item, a reactivation reason boosts its matched source-/dimension-specific action, and a repair/uncertainty/application-gap signal boosts only an action that fits that signal.
3. If one candidate is linked to several targets, use its strongest matching target/action result and retain all relevant target references; do not sum duplicate target scores or schedule the same candidate more than once.
4. Rank the candidate by its action-specific shared score, then action-fit rank, then the existing activity-native score and deterministic due-date/ID tie-breaks. An unmapped candidate is not discarded: its explicit learner-selection, unfinished-work and due signals form its fallback score, with the old activity ranking only resolving ties.
5. Pass this order unchanged to the finite micro-session allocator. Items without trustworthy duration estimates remain visible but unplaced; daily availability remains the hard ceiling; the workload-envelope calculation is unchanged by this priority activation.



### Coverage breadth — provisional ranking adjustment v1

A candidate's base target/action priority is now followed by a separate coverage-breadth pass. The pass uses only explicit canonical topic IDs from an exam question (including its parts); when no explicit topic metadata exists, it uses the candidate's explicitly linked learning-target IDs. It never groups by matching tags, title text or guessed subject similarity. A candidate linked to several explicit groups contributes to all of them.

The pass repeatedly selects the highest adjusted candidate score. For a discretionary candidate, its base priority is multiplied by `1 / sqrt(1 + n)`, where `n` is the smallest prior selection count among the explicit groups that candidate covers. This gives a candidate that can cover a less-represented topic/target an opportunity before NeuroNet repeatedly selects more items from a group already represented. Essential work, learner-selected work and carried-forward obligations are protected from this adjustment. Candidates without explicit groups remain neutral rather than receiving invented taxonomy.

The base score, adjusted score, groups, prior coverage count and factor are retained in the candidate's decision trace. This is a deterministic ranking heuristic, not a mastery score or evidence that one topic is more important. Its factor is provisional and must be challenged through imbalanced-topic scenarios, urgency/essential-work cases and baseline comparisons before any claim of educational benefit.

This is a real operational integration on the draft branch, not a claim that the initial weights are scientifically optimal. The previous within-activity percentile comparison and provisional exam preference are retained only for fallback/tie-breaking; they no longer overrule a mapped candidate's shared target/action score. The lifecycle stage assessment remains a diagnostic input to action fit, while exact reactivation obligations affect eligibility and their matching action. The branch is not merged or deployed. The broader scenario matrix, longer histories, baseline/ablation comparisons and real learner validation remain release gates; a mismatch between policies remains a review finding, not proof that either policy is correct.

**What version 1 does not yet cover**

- Target importance and prerequisites are not yet part of the target model or score.
- The resolver does not yet balance breadth across a large topic, taught/covered scope or the learner's chosen topic scope independently of the Scheduler's candidate filters.
- It does not yet account for the full retention forecast, forgetting risk or the daily cognitive-capacity model.
- It uses the latest marked result for each dimension; it does not yet require a repeated pattern before suggesting repair.
- It uses the diagnostic lifecycle result to describe each mapped dimension's phase and guide action fit. Active reactivation triggers now become stable, source- and dimension-matched Scheduler obligations; they do not rewrite the underlying phase or the source evidence.
- The weights and thresholds have not been validated against learner outcomes.

The scenario and weight-sensitivity tests are software simulations. They check the rules, boundaries and repeatability; they are not empirical evidence that this policy improves exam results.



### First shared target lifecycle policy — diagnostic version 1

**Purpose**

The lifecycle policy describes how far the learner has progressed with each learning target, and whether there is a reason to revisit something that had previously worked. It reads the target's existing evidence; it does not create new marks, Memory grades or attempt records.

It reports one of three main stages for each mapped dimension:

| Stage | Meaning | What moves a dimension into it |
|---|---|---|
| Acquisition | There is not yet a qualifying independent success for this dimension. | This is the starting stage, and it remains until there is a qualifying success. |
| Consolidation | Independent success has begun, but repeated success over time is not yet established. | At least one qualifying success has been recorded. |
| Maintenance | Independent success has been repeated across separate sessions and enough time. | By default, at least three successful sessions spanning at least 48 hours. |

The word **independent** has a specific meaning in this first policy. For Memory, it means a retrieval action that the learner graded as "easy" (confident recall). For exam practice, it means a marked result on a question recorded as unseen, with a score ratio at or above the provisional 0.75 threshold. These are operational rules for this version, not a claim that either measure proves complete mastery.

**How Memory and exam evidence count**

| Recorded evidence | How this policy treats it |
|---|---|
| Memory retrieval graded "easy" | One independent retrieval success, but only for the retrieval dimension. |
| Memory retrieval graded "kinda" or "didnt_know" | Not a success. It can trigger reactivation if an earlier independent Memory retrieval had succeeded. |
| Memory action that was not a retrieval | Does not establish independent retrieval. |
| Exam question recorded as unseen, marked and at/above 0.75 | One independent success for the question's explicitly mapped dimension. |
| Exam question recorded as previously seen or with unknown exposure | Practice evidence, but not independent success in this version. |

A strong, marked result at or above 0.75 on previously seen or unknown-exposure material is separately classified as **observed success**. It can clear an immediate exam reactivation concern, but it does not count as independent first-exposure success, does not advance the dimension's acquisition/consolidation/maintenance evidence, and does not turn unknown exposure into unseen exposure. This separates “the repair concern has been addressed” from “independent competence has been demonstrated.”
| Unmarked exam attempt or missing marks | Unknown; it does not become zero or a success. |
| Exam part linked to a target | Uses that part's own marks. When several mapped parts belong to the same attempt and dimension, their marks are considered together for that one attempt. |
| Several questions or parts completed in one session | At most one successful session is counted for a given target dimension. |

A Memory card linked to the application dimension cannot prove exam application. Likewise, an exam mark linked to retrieval remains an exam mark; it does not become a Memory grade. The policy keeps the two sources separate even when they support the same target.

Only links marked "practises" or "assesses" with an explicit evidence dimension define a dimension that the lifecycle assesses. A "supports" link does not, by itself, prove the learner can perform that skill. A link with no dimension stays unclassified. If no dimension is mapped, the target remains in acquisition rather than guessing what the item teaches.

**How the overall target stage is chosen**

A target can have more than one mapped dimension. For example, an osmosis target might have Memory retrieval practice and exam application questions. Each dimension gets its own stage. The overall target stage is the least advanced of its mapped dimensions.

That means a target can have maintenance-level retrieval evidence while its overall stage remains acquisition because application has not yet been demonstrated. This is intentional: good recall must not quietly certify the ability to apply knowledge in an exam question.

Maintenance is calculated separately for every mapped dimension. The default requirement is:

- at least **three distinct sessions** with a qualifying independent success;
- the earliest and latest of those session successes must be at least **48 hours apart**;
- multiple successful attempts or question parts in one session count as one session;
- missing session IDs or timestamps are not guessed; without enough dated, distinct sessions, the dimension remains in consolidation.

The default exam success threshold of 0.75, three-session requirement and 48-hour span are **provisional engineering settings**. They are not validated learning-science constants. They are configurable in the pure policy so simulations can test alternative values. Software tests prove the rules are applied consistently; they do not prove that these values are optimal for a real learner.

**Reactivation is a temporary overlay**

Reactivation is not a fourth permanent stage and does not erase the previous stage. The policy reports the current evidence-based stage and, separately, whether there is a reason to revisit the target.

The first policy can raise a reactivation signal when:
- a later Memory retrieval is partial or unsuccessful after an earlier confident retrieval in the same mapped dimension;
- a later marked exam result is below the provisional threshold after an earlier independent exam success in that dimension and source;
- an external, explicit signal identifies a weak prerequisite that is itself in acquisition or consolidation;
- an external signal describes a consequential content change and provides a reference;
- a learner explicitly requests reassessment;
- a retention-risk signal is supplied with an explicit validated status, model version and reference to the validation evidence.

A Memory result is compared only with earlier Memory results, and an exam result only with earlier exam results. A weaker exam mark cannot be compared with a previous Memory grade.

The current retention predictor is experimental and not validated, so its forecasts cannot trigger reactivation by default. The policy rejects a retention-risk signal unless the caller supplies the required validation evidence. A generic tag change or ordinary association is not a reactivation reason.

A reactivation report includes its reason and evidence references, while retaining the phase that would apply after the temporary repair. Later evidence is assessed again from the complete history; prior successes are never deleted. Explicit external signals can be marked resolved by their source. A later successful result can clear an evidence-derived deterioration signal.

**Lifecycle-to-obligation integration — implementation version 1**

The lifecycle assessment remains a read-only projection of canonical Memory and exam evidence. It does not write learner history or store a second copy of mastery state. A separate deterministic policy converts active triggers into concrete practice obligations.

1. **Identify the trigger.** Every trigger has a stable ID. An observed-deterioration trigger identifies the failed evidence event, the earlier independent success, the mapped dimension, the source format and the practice reference(s) that produced the comparison.
2. **Match the permitted action.** The policy considers only active targets and explicitly confirmed links whose relationship is `practises` or `assesses`. A source-specific trigger can only select that source; a dimension-specific trigger can only select that dimension. If the trigger identifies exact practice references, those references constrain the action. External target-level reassessment signals may use all eligible links for that target, but never infer a mapping.
3. **Preserve canonical identity.** Memory cards and analysis items become Memory candidates; exam references become question candidates. Exam part IDs and content versions remain attached to the obligation. A link pinned to an older question version is not silently applied to the current version. Unsupported Memory quote practice is reported as an exclusion rather than being converted into a different item.
4. **Deduplicate deterministically without discarding mapping meaning.** The obligation ID is derived from target, trigger and canonical practice reference. Rebuilding the same trigger produces the same ID. Multiple triggers for one item remain separate obligations, while a single trigger creates one obligation per canonical item and target. If that item is explicitly linked to several dimensions for the same target, the obligation preserves the sorted set of all applicable dimensions and all corresponding link IDs; its singular `dimension` is left unknown unless the trigger itself names one or only one mapped dimension applies. This prevents duplicate practice while retaining the full mapping. Session persistence is idempotent too: recording first-pass evidence, later failing a bounded repair, or stopping the same session must not append the same trigger obligation more than once.
5. **Make the action eligible and prioritise it.** Matched Memory candidates are added to the mixed plan even when they are not currently due; matched exam questions enter through the existing future-obligation eligibility path. The operational shared target/action resolver then orders the exact matched candidate using its evidence-backed obligation and action fit. The lifecycle assessment itself remains diagnostic; the matched obligation is executable.
6. **Persist the reason through execution.** The micro-session manifest retains each reactivation obligation. When the learner records the first-pass result or stops the session, the session's future-obligation history stores the trigger ID, target, dimension, source, practice reference and source-evidence references. No new database collection is needed; this extends the existing account-owned `learningSessions` record.
7. **Retire by the original condition.** On a later planning pass, Scheduler rebuilds the lifecycle profile from current canonical evidence. A lifecycle obligation is satisfied only when its exact trigger ID is no longer active. A later confident Memory retrieval clears a retrieval deterioration trigger. A later marked exam result at or above the provisional 0.75 threshold can clear the immediate reactivation concern even when the question was previously seen; that result does **not** count as independent first-exposure success for acquisition/consolidation/maintenance. The old obligation remains in the immutable session history as a satisfied historical record.

This closes the previous gap between a diagnostic lifecycle flag and an executable, resumable Scheduler action. It does not make reactivation a permanent fourth phase, erase past successes or failures, alter Memory SRS, or treat an experimental retention forecast as validated.

**Current integration boundaries**

- The exam part and version are preserved in the obligation, but the current executable activity still opens the canonical question. A dedicated part-level repair/marking workflow remains to be built; this implementation must not claim that the UI executes an isolated part.
- Only currently supported Memory cards/analysis items and exam questions can be launched. Other practice kinds remain explicit exclusions.
- Observed deterioration is wired into the live obligation path. The pure lifecycle policy accepts external prerequisite/content-change/explicit-reassessment signals, but their durable source records and user-facing authoring flows are not yet connected to Scheduler.
- Repeated evidence, exact lifecycle thresholds and the 0.75 exam repair threshold remain provisional and require broader scenario/historical validation.
- The operational target/action resolver currently uses its initial provisional factors. Importance, breadth, explicit taught/covered scope, prerequisites, validated retention risk and capacity interactions remain incomplete. The old activity-native cross-activity ranking is retained only as fallback/tie-breaker, not as the primary order for mapped target actions.
- The lifecycle stage remains rebuilt from source evidence on demand; no duplicate lifecycle state store exists.


## 10. Owner clarifications — 15 December 2026

### Exam-first purpose and one shared learning model

NeuroNet is fundamentally an exam-practice and learning-performance system. It was never intended to be a conventional flashcard app with exam questions added later. Exam questions are the default learning format and primary performance objective. Compact Memory/recall prompts are supporting methods when they help acquire, repair or consolidate the knowledge needed to answer questions.

The underlying object of interest is the knowledge, concept, method, procedure or skill the learner needs to understand and use. Exam questions, question parts, recall prompts and worked examples are different ways to exercise or observe that underlying target. The planning system should reason across these formats through one shared target/evidence model, then choose the most useful practice action. It should not make the learner's objective depend on which tool stores a record.

Keep source evidence truthful: a mark ratio is not a Memory grade, confidence is not correctness, and short retrieval success does not prove unfamiliar-context application. The records and interfaces may remain normalised by source, but the learning and planning logic should be coherent across them. Current separate source policies and within-activity percentile comparison are transitional plumbing, not the final philosophy. A provisional exam-practice bonus must not substitute for modelling the actual exam-first objective.

Shared target dimensions may include understanding, independent retrieval, application, analysis/evaluation, transfer, retention/reliability and fluency. Preserve an evidence profile rather than forcing every target into one universal mastery number. One exam question may provide evidence about several skills; one skill may be practised through several questions and, where useful, a compact recall prompt.

### Marks and confidence are complementary inputs

Invite both marks and learner-reported confidence on the same question attempt wherever practical. They are complementary observations, not mutually exclusive alternatives. Store them separately so either can be unknown without discarding the other.

- Marks describe observed performance against the question/mark scheme, retaining the denominator, parts and marking provenance.
- Confidence describes how sure the learner felt about their answer. It is subjective metacognitive evidence, not verified competence.
- Answering time is a third, separate signal. Speed must not silently raise confidence or compensate for lost marks.
- An unmarked attempt may still carry confidence; a marked attempt may have no confidence. Neither requires the other.
- Missing confidence remains unknown (null), never zero, moderate or an inferred value.
- Do not combine marks and confidence into one score or let confidence erase the observed mark.

Useful cases include strong marks/high confidence, strong marks/low confidence, weak marks/high confidence and weak marks/low confidence. They may imply different follow-up actions, but one attempt is not enough to diagnose overconfidence, underconfidence or a stable misconception. Calibration should be assessed over repeated comparable attempts. Where possible, ask for confidence immediately after answering and before revealing the mark scheme or feedback. For external/retrospective attempts, preserve that confidence is recalled rather than contemporaneously measured.

### Daily workload and smaller sessions are both required

The daily plan must represent the overall amount of learning worth doing, not just a queue of small sessions. At the same time, NeuroNet should distribute that work into manageable, concentrated, finite sessions rather than prescribing one long hour-sized block.

Use three provisional workload bands: an essential floor (the most consequential work that should not keep being displaced), a recommended target (the best estimate of a worthwhile sustainable day), and optional stretch (additional work when expected benefit and capacity justify it). These are recommendations, not rigid quotas or universal minute counts. If the essential floor cannot fit, expose the conflict and trade-offs; do not hide work or blame the learner.

Availability is a hard temporal constraint; productive capacity is a soft, revisable estimate. More free clock time creates an opportunity, not an automatic obligation to fill it. Model diminishing returns so extra work is recommended only while its likely benefit remains meaningful relative to workload, performance, recovery and opportunity cost. Exact thresholds and curves require simulations and observed evidence.

Each small session should have a finite purpose and meaningful stopping point. Completing one session is real progress; the next sensible session should be ready, and remaining work should be reconsidered when material new evidence or constraints appear. Session boundaries are not automatically recovery breaks.

### Exam tests and paper assembly

Support standalone full-paper attempts and custom tests assembled from existing canonical question records. The first test-builder milestone should select trusted saved questions by paper/year, tags, topic/specification, skills, weakness, priority or today's recommended coverage. A collection of questions tagged to a particular past paper should be assemblable into a paper-like assessment.

The test manifest should retain stable question IDs, exact content versions, order, marks, source/paper provenance and reasons for inclusion. It should reference canonical questions rather than duplicate prompt/mark-scheme content into a second bank. Assessments may be attempted in NeuroNet, printed/exported and completed on paper, or completed elsewhere and recorded later. Unknown timings, dates, marks or part-level diagnoses remain unknown.

Automatically assembling a test from existing questions is distinct from generating new questions. Reliable assembly comes first. Generated questions must never be represented as official past-paper questions, and their content/marking guidance must be checked before influencing learner evidence.

Semantic diagnosis of written responses against nuanced mark schemes is difficult and should not block the core product. Use explicit part marks, skill links, learner-entered lost-mark reasons and teacher/external marking where available. Do not infer the exact misconception from an overall score alone. Any future machine-suggested diagnosis should be labelled as a suggestion and confirmed before becoming learner evidence.

### Deterministic policy and benchmarking NeuroNet

Use a deterministic, chess-engine-style approach: explicit rules and condition matrices, inspectable factors, tunable weights, stable outputs for the same inputs and policy version, systematic scenario tests and bounded parameter sweeps. Explore meaningful ranges, edge cases and interactions; do not claim every possible learner state can be exhaustively brute-forced or replace transparent policy with an opaque AI judgement.

Build a versioned benchmark suite for NeuroNet itself using deterministic scenario cases, varied synthetic learner/workload profiles and suitable time-ordered historical examples. Compare policy versions on decision quality, priority alignment, coverage, deadline feasibility, overload/underload, stability and replanning churn, prediction calibration and explanation fidelity. Keep multiple metrics visible rather than hiding trade-offs in one aggregate score. Developer findings about system quality must remain separate from learner-performance evidence.

### Deployment visibility

The dedicated Scheduler exists on frontend PR #24's feature branch. The deployed application follows main, so the live app does not show Scheduler until the branch is reviewed, merged and deployed with the necessary backend changes. This is a branch/deployment boundary, not evidence that the tool implementation is missing.

These clarifications supersede any interpretation of Memory and exam questions as competing learning objectives. They do not authorise merging, deployment, changes to main or live SRS changes.

## Essential-work classification (policy v1, 16 December 2026)

The daily essential floor is now driven by a dedicated deterministic classifier (src/tools/essentialWorkPolicy.js) before the workload envelope and micro-session allocator. Its job is deliberately narrower than general priority ranking: it decides whether the candidate belongs inside the protected essential tier, not whether it is the most valuable learning activity overall.

The classifier uses only explicit signals:

- An unresolved item carried forward from an earlier learning session remains essential.
- An existing explicit essential source label, or an explicit essentialOverride supplied by a caller, is honoured. A persisted unfinished-work obligation takes precedence over a later discretionary override so it cannot silently disappear.
- Memory's existing learner-assigned importance scale treats 4–5 as high. A high-importance Memory item whose SRS review is due/overdue is essential; an ordinary due review is not.
- A high-importance candidate paired with a confirmed assessment date or canonical task deadline that is today or overdue is essential. For `assessmentDate`, the caller must also provide `assessmentDateEvidence` with `confirmed: true`, `sourceType: official | learner-confirmed`, and a non-empty stable `sourceId`. Assessment dates must be valid `YYYY-MM-DD` calendar dates; timestamps and malformed dates remain unknown. A future date alone does not qualify.

A generic dueAt is not treated as an assessment deadline: for exam questions it can represent a planner review date, which is not equivalent to an externally confirmed assessment date. The live Scheduler path currently supplies the high-importance Memory + due-review signal, saved future obligations, high-importance due/overdue Todo obligations as unestimated essentials, and open due-today recurring commitments as unestimated essentials. Todo and commitment records still do not become Memory/Exam learning candidates or timed session items. Canonical exam-question records do not yet collect assessment dates. The date-based rule is available only to producers that satisfy the explicit provenance contract; it is not presented as a timed-placement capability. The classifier validates the declared evidence shape, not the external source itself: an `official` producer must independently verify its source before emitting the confirmed record, while a learner-entered date becomes eligible only after explicit learner confirmation. No canonical Exam Questions timetable producer or assessment-date editor is integrated yet, so ordinary question review dates cannot activate this rule.

Missing/invalid importance and dates remain unknown. Missing values never become low importance, a due date, or an essential label. The pure policy supports explicit caller overrides (essentialOverride: essential | discretionary); the Scheduler does not yet expose a per-candidate override control. The rule does not combine numeric priority scores or create arbitrary urgency cutoffs.

The classification, source, rule codes, reason text, and signal states are attached to each candidate, included in the essential-floor counts, shown for scheduled/deferred/unestimated work in Scheduler, and saved with the policy version and plan decision trace. The existing allocator still resolves essential work first and preserves shared priority ordering within each tier. When essential demand exceeds hard availability, the existing workload envelope continues to expose the unmet amount rather than pretending it fits.

**Limitations:** importance threshold 4 is inherited from the established Memory UI band, not newly calibrated. The assessment-date rule awaits a trusted source field/producer; forgetting risk, weakness, deadlines across full assessment calendars, prerequisites and competing-deadline trade-offs remain part of the wider shared-priority work. A classification is a transparent scheduling decision, not proof that the activity is objectively necessary or educationally optimal.




### Assessment-date evidence gate — 18 December 2026

The essential-work classifier no longer treats a bare `assessmentDate` property as trustworthy. It accepts an assessment date only when the producer supplies explicit confirmation and provenance (`sourceType` is `official` or `learner-confirmed`, with a stable non-empty `sourceId`) and the value is a valid date-only calendar key. It rejects timestamp-shaped values and impossible dates rather than timezone-shifting or guessing. Unverified assessment dates remain unknown and cannot promote high-importance work into the essential floor.

This is a defensive consumer-side contract, not an assessment calendar implementation. It does not fetch or verify exam-board timetables, create assessment records, infer dates from paper metadata, or yet add assessment deadlines to general candidate priority, future-day workload recomputation or session placement. Those require a canonical producer and end-to-end acceptance. Existing canonical Todo deadline handling and Memory SRS review dates retain their separate meanings.

## Time-aware Todo decomposition and effort evidence — product direction recorded 16 December 2026

The Tasks tool now has a first implemented checklist/timing layer on the feature branch. A Todo parent record can embed independently completable children with stable IDs. A child can be started and stopped; each interval is stored against that child, and the learner must confirm, adjust or mark the captured wall-clock observation interrupted before it becomes effort evidence. Reload recovery marks a still-active interval interrupted rather than inventing focused time. This is canonical Tasks-owned data stored inside the parent task record and synced as part of the existing `tasks` collection. The separate Timer remains an aggregate workload signal and is not used to attribute time to a Todo item. The estimator/triage behaviour described below is a later implementation slice and must not be confused with the existing Scheduler's read-only Todo adapter.

### Canonical task structure and independent progress

A Todo may optionally become a parent task with an ordered or otherwise explicitly arranged checklist of smaller, independently actionable child items. Child items need stable IDs and their own completion, deferral and work-session state. They should remain attached to the canonical parent rather than being copied into separate unrelated tasks. The parent remains open while required children remain incomplete; completion/omission rules must be explicit so a learner can finish a parent directly without silently discarding unfinished child work. A child can be scheduled or worked on without forcing the learner to start its siblings.

The Tasks tool remains the owner of Todo and checklist records. Scheduler may consume read-only projections and recommend an actionable child, but it must not create duplicate task records or silently change their completion state.

### Work-session evidence

A learner should be able to start, pause, resume and stop work against an individual task/checklist child. Record append-only events or session records with stable item references and timestamps. Distinguish active focused work from elapsed wall-clock time, pauses, breaks and known interruptions. A pause is not task completion; an unfinished child remains available for later work. Several separate work intervals may contribute to the same child's accumulated effort without erasing the individual observations.

Timer integration should preserve Timer's own session semantics and avoid double-counting aggregate focus time. Task-attributed intervals should only be claimed when the learner explicitly starts/attributes them to that task or an equivalently trustworthy event source identifies the item. Do not infer attribution from temporal overlap alone.

### Robust effort estimation and automatic abstention

Use observed completed work intervals from comparable tasks, not arbitrary global averages. Candidate evidence cohorts may include repeated instances of the same checklist template or explicitly comparable task types with matching context (for example, activity kind, subject/topic and comparable scope/size). Do not pool unrelated items merely because their titles look similar. Preserve provenance, sample count and cohort definition.

Use a robust centre such as the median. Track dispersion (for example median absolute deviation and a relative variability measure where the median is safely above zero), sample sufficiency and anomaly frequency. The estimate is eligible only when there is enough comparable evidence and the observed spread is acceptably stable. Thresholds and minimum sample requirements must be scenario-tested and calibrated, not guessed into the product. When observations are inconsistent, too sparse, context-mismatched or dominated by unusual sessions, the estimator must abstain: show that duration is currently unpredictable/unestimated and do not produce a misleading point estimate. Anomalies should be retained and explained, not silently deleted; a single outlier should not automatically redefine typical duration.

A displayed estimate should distinguish the observed median from uncertainty/reliability and actual remaining work. Historical time to complete the whole parent cannot automatically be reused as the estimate for one remaining child. Estimate the remaining children from comparable child-level evidence, then aggregate them only when the items are separately estimable. A task with one or two predictable items left may therefore produce a useful small-effort recommendation; an inconsistent task should not.

### Triage recommendations

The Tasks/Todo triage experience may surface one or a small number of suitable next actions, such as “two checklist items remain; comparable attempts typically take about 20 minutes”. Recommendation should combine effort fit with explicit urgency/deadlines, importance, available time, current workload and learner choice. It must not become an “always pick the easiest task” loop: preserve important/urgent work and show why a small item is being suggested (for example, it fits a short available window or closes a nearly completed parent). The learner remains free to start, defer, skip or override; a recommendation never marks work complete.

### Required scenario coverage

Test parent/child completion and independent execution; one and two items remaining; no time history; very small and zero-duration samples; consistent/repeated sessions; interrupted and paused sessions; isolated long/short anomalies; multi-modal or highly variable times; mismatched subject/task types; changed task scope; incomplete work; and estimates that should be withheld. Also test that triage does not over-recommend easy items at the expense of urgent obligations, and that task-attributed time never duplicates Timer aggregates.

This direction complements, but does not collapse into, the learning workload controller. Essential/recommended/stretch decides how much learning work is worthwhile; task-level effort estimation predicts the effort of an individual actionable Todo child; triage selects which eligible work to offer next. These responsibilities should share evidence carefully without treating their outputs as interchangeable.


### Automatic capture with learner validation (additional owner refinement, 16 December 2026)

The system should do the measuring once the learner starts a specific task/checklist child; the learner should not need to run a separate stopwatch or type durations manually. Capture every task-linked interval automatically, not just intervals already suspected to be anomalous:

- On explicit Start, record the child ID, session ID and a monotonic start point. Automatically close an interval on explicit Stop/Pause, task switch, or a recoverable interruption boundary. Resume creates another interval; it does not rewrite the previous one.
- Capture raw elapsed duration and available focus/idle/visibility diagnostics separately. An elapsed interval is not automatically proof of focused work. Do not inspect keystrokes, screen contents or unrelated applications to infer productivity. Any optional idle/foreground signal must be minimal, transparent and permissioned.
- Every new observation begins provisional. Present a small confirmation/edit step at the end (for example, “NeuroNet recorded 17 minutes — accurate?”). The learner can confirm, adjust the measured duration, or mark the interval interrupted/mixed/invalid. Confirmation should be lightweight and should not turn the feature into manual time entry.
- Preserve the original raw measurement and append corrections/confirmation events; never overwrite or erase the history of what the system observed. Store the learner-confirmed effective duration separately, together with the confirmation actor/time and correction reason where provided.
- Until confirmed, an observation must not train the effort estimator. Suspicious cases (long idle spans, app/process interruption, device sleep, overlapping sessions, zero/implausible intervals, abrupt outliers or a changed task scope) remain flagged for explicit review and must not silently enter a reliable sample. All observations still remain visible as provisional history.
- Initially confirm all captured intervals so the user can calibrate trust. A later, evidence-backed preference may reduce prompts for routine stable intervals while continuing to require review for anomalies. Never silently switch to trusting every observation merely because a few samples agree.
- If the app closes/crashes or the device sleeps, close the observation as interrupted/uncertain on recovery; do not pretend the task ran continuously. A task switch should stop or pause the current child interval and ask how to handle a mixed transition if attribution is ambiguous.

The estimator should consume learner-confirmed effective durations by default. A correction is legitimate evidence about the measurement, not a negative learner-behaviour signal. Report both observed and learner-confirmed history so anomalies, systematic timer drift and estimation reliability can be diagnosed.


### Implemented first slice — checklist timing, effort estimation and triage

The following is now implemented on frontend feature PR #24; it is not yet merged or released.

**Canonical checklist and lifecycle**
- Each parent Todo may embed a checklist array. Child records carry stable IDs, title/notes, an optional learner-supplied `effortGroupKey`, independent completion state and their own `workIntervals`.
- Parent completion is blocked by the Tasks UI and by `normalizeTaskRecord()` at the IndexedDB persistence boundary until every child is complete. Direct DB callers cannot bypass this invariant.
- The IndexedDB read-write transaction also enforces one active checklist interval across the whole Tasks workspace. Starting a different task in the UI closes the previous interval first; if two tabs race, the later active write is rejected. Writes based on stale task snapshots are rejected when they would remove an existing child/interval, truncate append-only events or skip an allowed interval-state transition.
- A learner explicitly starts a child. NeuroNet stores an active interval; Stop stores the raw wall-clock duration as provisional. The learner can confirm the duration, adjust the effective duration, or mark the interval interrupted/mixed. Reload/pagehide recovery does not convert the elapsed wall-clock gap into focused time.
- Each interval retains an event sequence for start, stop, confirmation/adjustment and interruption. The raw wall-clock measurement is retained separately from the learner-confirmed effective duration. Multiple intervals on a child are aggregated only when estimating the completed child as a whole.
- Children remain embedded in the canonical parent task so the existing task sync/export ownership boundary is preserved. Timer aggregates are not copied into task effort history.
- The current UI has explicit Start/Stop rather than a separate stopwatch. Resuming work starts another interval after the previous interval is stopped; stopping never completes the child.

**Effort estimator policy v1**
- A learner must explicitly give the child an `effortGroupKey`. NeuroNet matches exact group key and subject identity; it does not infer comparability from similar titles.
- A sample is one *completed child*, not one timer interval. Every interval contributing to that child must be learner-confirmed or adjusted. The child sample is the sum of those confirmed interval durations.
- The estimator requires at least three completed comparable children. It uses the median and median absolute deviation (MAD). An observation whose modified deviation exceeds 3.5 scaled MAD units is flagged as an anomaly and retained in the returned/source history, but excluded from the estimate.
- At least three consistent samples must remain, and scaled MAD divided by the median must be no greater than 0.35. These are versioned provisional engineering gates, not calibrated probabilities or claims of scientific confidence.
- The estimator abstains when the group is missing, there are too few confirmed samples, the candidate child has already started, the remaining history is too variable, or anomaly review leaves too few usable samples. It never subtracts elapsed time to guess the remaining duration of a partly completed child.

**Tasks triage nudge v1**
- The Tasks surface displays at most two optional “small finish opportunities” when a parent has one or two remaining children and every remaining child has a reliable estimate.
- The suggestion shows the parent, remaining steps, summed estimate, comparable-sample count and any unusual samples retained but excluded. Selecting Review expands the canonical task; it does not mutate progress.
- Suggestions are ordered by explicit date-only urgency (overdue, due today, upcoming, undated); importance is used only as a tie-break when due urgency/date is equal, ahead of remaining child count and stable tie-breaks. They do not yet consume a live current-workload signal. The Tasks UI supplies an optional learner-declared minutes ceiling and the full estimated remaining effort must fit it. This remains a completion nudge, not a Scheduler task allocator or essential-work classifier.

**Current limitations and next integration**
- The effort group is optional and learner-supplied. No automatic semantic matching of task descriptions/templates is claimed.
- The v1 estimator excludes all in-progress children rather than guessing remaining effort. A child with a prior interrupted/provisional interval also cannot be estimated until its history is resolved and it is completed.
- The estimator thresholds require broader scenario validation and tuning before being considered calibrated. The current 3-sample and 0.35 variability gates are explicit provisional policy constants.
- The Tasks UI includes an optional learner-declared minutes window and filters suggestions so the complete estimated remaining work fits. It also stores optional learner-declared importance, used only after date urgency as a same-deadline triage tie-break. Scheduler consumes high-importance due/overdue obligations as unestimated essentials and offers separate small-finish suggestions from residual workload budget using the confirmed-effort estimator. Open/defer/dismiss actions now append response events to the canonical Task and suppress immediate repeats. Cross-day fairness, outcome-aware rescheduling, response undo, full task execution, recurring commitment placement and rolling replanning remain open.
- IndexedDB reopen/outbox persistence and dedicated real-browser checklist lifecycle acceptance were delivered as test-only PRs #36/#39 for issues #32/#33. Their branches were 90 commits behind, so their reviewed tests were manually integrated rather than merged. They passed the exact integrated frontend run #49931587271 (IndexedDB 82/82; all three browser flows); source PRs #36/#39 and issues #32/#33 are closed as completed through integration on PR #24.

## 16 December 2026 — finite multi-day Scheduler carry-over and agent-test integration

The Scheduler now has a first real temporal placement layer. The learner profile owns a validated native availability configuration: an IANA timezone, recurring weekly study windows, and one-off fixed events that must be both learner-entered and explicitly confirmed. The existing availability policy resolves local times to instants, subtracts confirmed hard blocks, handles overlapping intervals without double-counting, rejects nonexistent DST times, requires a choice for repeated DST times, and fails closed when a hard event is unresolved.

The Scheduler now separates horizon coordination from the date-specific learning policy. Today's plan is built as before; each later declared date calls the existing mixed-learning planner again with that date as its planning date, that date's hard available minutes, its own due/source snapshot and the learner's retained evidence/history. The same priority resolver, Memory and Exam candidate selectors, essential/recommended/stretch workload envelope and micro-session allocator are reused; no duplicate future-only priority formula was introduced.

Previously assigned item IDs are excluded from later dates. A session is reserved only when it obtains a valid contiguous slot; a session that cannot fit remains eligible for a later date. Unknown, blocked or zero-permitted-time dates are represented as such and never passed to a speculative day planner. Every slot is checked against one confirmed free interval, must match the entire estimated session duration, must not overlap another slot on the same date, and retains the date/time/window provenance. Sessions are never split across fixed events or gaps.

The Scheduler now displays date-by-date workload summaries and persists a compact revision manifest. The manifest records date-specific source-adapter summaries, candidate counts, selected and previously excluded item IDs, deferred/unestimated item IDs, workload bands/targets, hard availability and exact free intervals, plus each saved session's ID, item IDs, date, estimated duration, slot/deferral and policy versions. The full snapshot is stored on the first LearningSession in a revision; sibling sessions retain a stable revision reference. This reuses the existing append-only LearningSession store, IndexedDB sync outbox and cloud collection, rather than adding a second database collection. Scheduler displays recent revision history without rewriting previous snapshots.

This is now a genuine date-specific planning pass with independently recomputed later-day candidates/workloads and confirmed-window placement. The standalone revision store records even empty/deferred-only plans; same-workspace revision allocation is atomic, while separate offline devices may preserve duplicate sequence numbers without losing immutable IDs. Cross-revision reservation protects active/paused/completed work and exposes collisions. Meaningful source changes now raise a reasoned stale-plan notice; rebuilding remains an explicit learner action and appends a new immutable revision. The remaining gaps are broader missed/failed/repaired-session, obligation-creation/retirement and learner-override scenarios, plus churn/no-op validation, trusted assessment-date producers and typed prerequisites.

The six delivered agent packets were reviewed and their test-only work manually integrated into the active feature branch:
- PR #36 / issue #32: IndexedDB close/reopen, checklist payload/outbox, workspace isolation and stale-snapshot regressions.
- PR #37 / issue #34: 17-scenario actual mixed-planner daily-workload matrix.
- PR #38 / issue #35: multi-target reactivation-obligation coverage plus resolved-trigger fail-closed test.
- PR #39 / issue #33: authenticated Playwright checklist timing/confirmation/interruption acceptance.
- PR #40: adversarial plan-revision manifest tests. Its stale-base observation about overlapping sessions was real on its original base; the active branch already had a cross-session overlap guard, and the integrated test now supplies a valid availability snapshot and requires the exact overlap rejection.

The agent branches were behind the active implementation, so test files were reviewed and integrated manually rather than merging stale histories. On application/test head `34f7f53445abccdeab5168da1acf1387c8f94066`, frontend workflow #49986608220 passed **1,299 assertions / 0 failures**, IndexedDB **84/84**, all three authenticated browser flows, daily-workload matrix **17/17**, reactivation obligations **16/16**, session placement **16/16**, horizon planning **15/15** and adversarial manifest tests **16/16**. Qt workflow #49986608213 passed Ubuntu 24.04 and 26.04 package builds. PRs #36–#40 and their relevant issues are closed as completed through integration on PR #24; none of the stale agent branches was merged.

## 11.9 Date-specific horizon planning and standalone revision persistence — 17 December 2026

### Date-specific day planning

`buildSchedulerHorizonDayPlans()` coordinates each later declared date and delegates candidate selection to the existing mixed-learning policy. For every future date, Scheduler:

1. builds a fresh source snapshot for that exact local date;
2. excludes item IDs already assigned to an earlier day in the same generated horizon;
3. rebuilds the Memory/Exam/Todo/commitment candidate inputs and calls `buildMixedLearningSessionPlan()` with that date's hard availability and due-date context;
4. reuses the existing action priority, candidate selectors, essential/recommended/stretch envelope and micro-session allocator;
5. places the resulting sessions only into that date's confirmed free intervals; and
6. keeps an unplaceable session eligible for later dates instead of reserving it prematurely.

Each day plan retains its selected/excluded item IDs, source-adapter summary, candidate counts, workload envelope, availability summary and placement result. The UI shows each future date's selected workload, essential floor, session placement count and unestimated work. This replaces the earlier provisional rule that merely carried today's chosen session list into later dates.

### First-class revision record

`createSchedulerPlanRevisionManifest()` builds a detached, schema-versioned snapshot. It validates unique session IDs and indexes, unique item assignment, stable item IDs, valid local dates inside the horizon, valid timezone and required metadata, positive safe-integer policy versions (availability version may be null), whole-session slot duration, confirmed-window containment and non-overlapping same-day slots. A placed session item cannot also appear in the deferred list; any session-assigned item cannot be marked unestimated; deferred and unestimated item IDs cannot overlap. An unplaced session may intentionally appear both as a session record carrying a deferral reason and in the plan-wide deferred summary. Repeated unestimated IDs are rejected. Nested day/source/workload/availability and slot metadata are copied into a detached snapshot.

The manifest is now stored in the dedicated account-owned IndexedDB collection `schedulerPlanRevisions`, not embedded as the full record in a LearningSession. This means the Scheduler can retain a revision even when no session is created, including empty, deferred-only and unestimated-only plans. Saved LearningSessions retain only a compact reference to the revision ID, series, number and anchor-session context where one exists. The Scheduler loads recent revisions from the store and updates its in-memory history immediately after a new revision is appended.

### Storage, append-only behaviour and sequence allocation

The store is created by IndexedDB DB_VERSION 25; the portable dataset contract is SCHEMA_VERSION 16. The unique compound index `[seriesKey, revisionNumber]` enforces one local revision number per planning series. `saveSchedulerPlanRevision()` opens a read/write transaction, reads the current series maximum and inserts the built snapshot within that same transaction. This serialises concurrent tabs and runs sharing the same local IndexedDB workspace. It is not a globally coordinated sequence allocator across separate devices; simultaneous cross-device revisions still need an explicit conflict policy.

Existing revision IDs are immutable. Ordinary plan generation appends a new ID; it does not rewrite an older revision. Explicit backup replacement can restore new records and remove records omitted from the replacement, but rejects attempts to rewrite an existing ID or to introduce duplicate series/revision pairs. Clear operations produce sync tombstones.

### Backup and cloud sync

The new collection participates in:
- dataset export and import/restore;
- account-specific local database isolation;
- the generic IndexedDB sync outbox, remote pull application and replacement snapshot machinery; and
- the paired backend Worker allowlist in draft PR #10.

The paired feature branches now describe 17 cloud-eligible collections: the 11 currently deployed collections plus `examQuestions`, `examQuestionAttempts`, `learningSessions`, `schedulerPlanRevisions`, `learningTargets` and `learningTargetLinks`. Backend PR #10's allowlist/upsert/replacement tests pass. This is a draft contract only; the deployed `main` service still accepts 11 collections until both PRs are reviewed, merged and deployed together. No live round-trip is claimed.

### Adversarial validation and agent integration

The revision-storage IndexedDB suite covers:
- persistence of an empty/deferred-only revision without a LearningSession;
- eight concurrent local writes receiving unique sequence numbers;
- account-workspace isolation and sync outbox upsert creation;
- rejection of mutation to an existing immutable revision ID;
- rejection of duplicate series/revision numbers in a backup; and
- explicit backup replacement/restore semantics.

The revision-manifest suite now covers 22 adversarial cases, including required strings, invalid creation metadata, policy-version bounds, nested slot and day-plan snapshot detachment, and cross-category scheduled/deferred/unestimated identity collisions. The horizon planner suite adds callback-boundary checks for unknown/duplicate session indexes, placed-plus-deferred conflicts, unknown/repeated deferral indexes, malformed/wrong-date placements and caller-input mutation. These tests run through the main policy runner and the `node --test tests/*.test.mjs` IndexedDB workflow.

Agent PR #43 (manifest defensive boundaries) and PR #44 (horizon callback boundaries) were reviewed and manually integrated onto the live feature branch. Their PRs and issues #41/#42 were closed as completed through integration elsewhere, not declined; neither stale branch was merged. PR #40 was handled the same way earlier. Only frontend draft PR #24 and companion backend draft PR #10 remain open.

### Remaining boundaries — updated 17 December 2026

- **Replanning is event-aware but learner-controlled.** Meaningful source changes raise a reasoned stale-plan notice; the learner must explicitly rebuild. Verified browser sources include LearningSession first-pass/stop, new Memory evidence, local/off-screen Todo edits, remote pull/snapshot and remote-side conflict refresh, Timer history/cross-tab updates, scheduling-relevant availability changes, confirmed fixed-event add/reschedule/removal and trusted Todo due-date edits. Unrelated learner-profile preferences/timestamps do not stale a plan.
- **Still to validate:** missed/failed/repaired session outcomes; deadline clearing/retirement; new/retired obligations outside the tested stop/evidence lifecycle; learner overrides; and more no-op/materiality cases to prevent unnecessary revision churn.
- **Temporal semantics remain conservative:** date-only Todo deadlines and untimed recurring commitments are date-level signals, never invented clock blocks. Trusted external assessment-date producers and typed/directed prerequisite relationships remain open.
- **Revision history:** empty/deferred-only revisions are durable; same-workspace numbering is transactional; cross-device sequence collisions preserve immutable revision IDs and are surfaced. Broader multi-device reconciliation is still a release/evaluation concern.
- **Release:** frontend PR #24 and backend PR #10 remain open/draft/unmerged. The backend has not been deployed and no live cross-device round-trip is claimed. The accidental main-branch test-only commit 4fdaccb0d757ee211da763cb3e33dea3d310c6a9 remains pending owner decision; it triggered Pages workflow #49997486127, which published an artifact from main. The changed test file was excluded from the artifact and no production source file was changed by that commit. Do not revert without owner approval.
- **Agent packets:** test-only PRs #45/#46 were manually integrated (horizon matrix and browser revision-history coverage); their PRs #47/#48 were closed as completed through integration, not merged.

**Current verification:** application/test head a3a62284ad960ef68036b7c0705bd38a72996e92; current branch/PR documentation head 160e92cc186556875d0c482929c908f9f5e2b0ac. Frontend workflow [#50004508764](https://github.com/AIGsniperYt/neuronet/actions/runs/50004508764) passed **1,356 assertions, 0 failures**, IndexedDB **94/94**, horizon matrix **5/5**, manifest adversarial **25/25**, revision reservation **9/9**, replan trigger **13/13**, source watermark **8/8**, and all six browser scripts. Qt workflow [#50004508475](https://github.com/AIGsniperYt/neuronet/actions/runs/50004508475) passed Ubuntu 24.04 and 26.04 packages.
