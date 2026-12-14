# Learning allocation, temporal evidence and exam practice

**Status:** Policy foundations added on the PR #24 branch; not yet wired into the live learner workflow.  
**Date:** 2026-12-14

## 1. Product scope

NeuroNet is a learning system, not a flashcard scheduler. Exam-question practice is a first-class activity from the beginning because exam performance requires more than factual recall: application, calculation, interpretation, explanation, analysis, evaluation and working under exam conditions all matter.

Flashcards remain useful for compact retrieval and consolidation. They are one activity type among several, alongside exam questions, multi-part questions, full-paper attempts, topic practice and other learning objects.

The planner must be activity-aware without being activity-exclusive. A question, card or other learning target can be selected for a session, but its outcome must retain the meaning appropriate to that activity.

## 2. Exam-question evidence

The new module **src/tools/examQuestionEvidence.js** introduces a domain-specific attempt evidence contract.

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

The contract is an evidence foundation, not a complete question-bank storage or UI implementation. The question record itself still needs its own design for prompt content, attachments, parts, mark schemes, source provenance, taxonomy and links to taught specification content. The event contract is ready to inform that design.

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

For an exam question, NeuroNet should record active answering duration separately from marking dwell, feedback reading and other review time. For a flashcard, existing Memory response-time and card-duration meanings must not be silently redefined; the new policy is a parallel foundation, not permission to change the current Memory/SuperProgram signals.

Duration estimates use a hierarchy:

1. Repeated attempts at the exact same question.
2. Related questions or the same assessed skill.
3. The subject.
4. Global learner history.
5. An explicit prior, if available.

Medians and interquartile ranges are preferred to a simple mean because occasional interruptions and unusually long attempts can distort averages. Sparse exact-question evidence is shrunk towards broader evidence rather than trusted immediately.

A progress acknowledgement needs stronger evidence than a faster stopwatch reading. The initial policy requires several comparable baseline attempts and mark-ratio evidence. Faster with maintained marks can be recognised; faster with materially lower marks is not described as improvement. Slower with a stronger mark can also be recognised as a meaningful trade-off. If the tasks or conditions are not comparable, the system should stay quiet.

This is a per-learner estimate. A question's marks or generic difficulty may inform a prior, but neither is a substitute for observed duration.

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

## 7. Deliberate boundaries of this tranche

This PR adds pure contracts and policies with deterministic tests. It does not yet:
- Create or migrate a persistent exam-question store.
- Add a question capture / marking UI.
- Change the existing Memory queue or its user-facing stopping behaviour.
- Replace the existing S/D/U or learner-profile calculations.
- Change flashcard timing semantics or feed new timing signals into the legacy SRS model.
- Automatically decide the full planner's priority weights or a universal session duration.
- Add forced break gates to the live UI.

Those integrations require the question record design, durable attempt storage, an agreed explanation model and additional acceptance testing. The code in this tranche gives those later steps explicit seams to build against rather than forcing exam questions into flashcard-shaped data.
