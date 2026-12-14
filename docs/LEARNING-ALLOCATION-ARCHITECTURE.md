# Learning allocation, temporal evidence and exam practice

**Status:** Pure policies, account-owned question/attempt persistence and a first capture/attempt UI are added on PR #24; attachments and live planner integration remain outstanding. A real-browser capture/attempt/version-history check is now part of the account lifecycle suite.  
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

The current branch includes a learner-facing **Exam Questions** tool:
- Manually capture and edit question text, marks, optional parts, topic/skill links and source provenance.
- Archive/restore questions without deleting their attempt history.
- Reveal the stored mark scheme, record a written response and review notes, enter marks/confidence/optional part outcomes, and measure answering time separately from marking dwell.
- Keep immutable, version-pinned attempt history visible on the question.
- Build a finite-scope practice list using coverage, recent weakness or mixed-priority selection; the candidate rationale is visible.
- Choose whether a newly captured question is unseen, previously seen or unknown. That capture-time declaration is retained on the question record; each attempt also keeps its own exposure evidence. For an explicitly unseen question with available marks, **Save & start timed first attempt** saves the record and immediately starts the answer timer.
- Use an editable planned-time target that defaults to one minute per mark for the cold-start path. Planned time is stored separately from measured answering duration and marking dwell.

This is not yet a full question-paper ingestion pipeline. PDF/image attachments, extraction, source-range references, bulk metadata editing, importing prior attempts with their actual known historical dates/details, teacher marking and richer full-paper sessions remain outstanding. See [issue #23](https://github.com/AIGsniperYt/neuronet/issues/23) for the remaining capture-workflow acceptance.

The Exam Questions tool now includes a **read-only mixed-session preview**. It retrieves due Memory cards and analysis items for the selected subject, reuses the existing Memory S/D/U priority calculation and card-session pace history, adds scoped exam-question candidates, and passes the combined set through the shared budget/micro-session allocator. The learner supplies available study time and a soft session target; optional recovery-break guidance can be included. The preview displays session composition, reasons, over-target self-contained items, unestimated analysis items and work deferred by the available budget. It does not change SRS state, mark tasks complete or start timers.

This mixed-session preview is an interim composition prototype, not the intended home of NeuroNet's planning experience. The existing Launchpad "Today" panel remains a task/commitment and due-review summary; it is not the Scheduler and should not become the learning-orchestration interface.

The intended first-party **Scheduler** is a separate tool and time/context planning service. It owns the user-facing view of fixed events, assessment dates, deadlines, availability and planned sessions. It consumes canonical task/commitment data from Todo, learning obligations and evidence from Memory and assessment tools, actual duration/context from Timer, and topic/prerequisite relationships from Mindmap. It coordinates a rolling-horizon plan without duplicating those tools' records.

Keep the planner's logical responsibilities distinct: the priority resolver decides which learning actions deserve attention and why; the Scheduler allocates eligible actions across time and capacity constraints; the learning controller executes activities and records outcomes. Available time and productive cognitive workload remain separate constraints. The Scheduler must distinguish confirmed calendar events from system recommendations and provisional learning forecasts.

The current preview remains embedded in Exam Questions only as an interim test surface for mixed Memory/exam composition. It is not the Scheduler UI and is not a substitute for a dedicated Scheduler tool. The Scheduler interface and its connected-tool contracts are future implementation work.

The preview is not yet an executable session runner. It does not launch cards/questions sequentially, record session progress or apply the finite repair sweep to live mixed-session execution. The executable session controller will be integrated through the Scheduler experience rather than added to the Launchpad's daily checklist.

The frontend adds both account-owned collections to the local sync outbox, remote change application, replacement snapshots and JSON export/import. The Cloudflare Worker's explicit allowlist support is in separate draft backend PR #10. Its unit tests pass, but neither PR is merged/deployed and a live remote cloud round-trip is not claimed.

The composition layer, **src/tools/mixedLearningSessionPolicy.js**, can either accept caller-selected Memory candidates or derive due Memory candidates through **src/tools/memoryCandidatePolicy.js**. The adapter reuses existing S/D/U priority and the existing card-pace estimator, filters out future reviews, and explicitly leaves analysis durations unestimated unless a suitable item estimate is supplied. It does not modify Memory state or the active Memory queue.

The remaining integration work is to turn the preview into a learner-controlled executable session (first pass + finite repair sweep + future obligations), preserve session progress across tool transitions/reloads, and evaluate duration/priority calibration against real usage before treating the initial weights and priors as optimal.

## 8. Storage growth and cloud retention (deferred)

NeuroNet should preserve complete local learning history for now. Rich attempt events are valuable for auditability, longitudinal analysis, calibration and reconstructing why the planner made a decision. Text-only question prompts and attempts are expected to be relatively small, but growth should be measured rather than guessed.

The future scaling issue is tracked in [#26](https://github.com/AIGsniperYt/neuronet/issues/26). It is deliberately deferred until actual database growth, record sizes, sync payloads, backup duration and provider quotas show that optimisation is needed.

Keep these concerns distinct:

- **Incremental backup/sync** sends only changes since a known cursor or snapshot. It reduces repeated transfer and snapshot work; it does not reduce the remote data retained.
- **Compression** reduces bytes transferred or stored, at the cost of CPU, latency and implementation complexity. Benchmark representative JSON before selecting a codec or compression boundary.
- **Cloud compaction/retention** changes what the remote service keeps. Later designs may retain recent raw events and versioned summaries for older periods while preserving the complete local archive and export.
- **Persisted learner state** can hold compact, reusable estimates and decision parameters so every session does not need to re-derive them from the full history. Summaries must retain policy/version provenance and remain rebuildable from their source evidence.

Do not truncate local evidence, impose a cloud retention cap or add compression pre-emptively. If optimisation becomes necessary, measure collection growth and per-record size first, then compare incremental transfer, transport compression, storage compression and remote archival separately. Preserve event identity, time ranges, account isolation, deletion/restore behaviour and user export.