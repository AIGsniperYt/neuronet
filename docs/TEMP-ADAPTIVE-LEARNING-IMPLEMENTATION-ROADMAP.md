# TEMPORARY — NeuroNet adaptive-learning implementation roadmap

> **Purpose:** temporary implementation scaffolding reconstructed from the product handoffs, design notes, GitHub issues and discussions available on 14 December 2026. It exists to keep implementation aligned with the original rich vision. It is not the vision itself, and must not supersede durable design records.
>
> **Lifecycle:** keep this file while implementation is in progress; update it using verified evidence; remove it only after all milestones are implemented or consciously descoped with the owner and the enduring design documentation reflects the resulting system. Do not delete the original design notes, issue history or decision records when removing this checklist.

**Reconstructed:** 14 December 2026  
**Current implementation vehicle:** frontend draft PR #24, branch test/memory-policy-regression-baseline  
**Companion backend work:** backend draft PR #10  
**Safety boundary:** no merge, deployment, force-push, rebase or change to main without explicit owner approval.

**Last fully verified code head:** `30aa147b0639b35eff0a1e00291f2b70ed0475b1` (15 December 2026). Frontend workflow #49589056633 passed with **895 assertions, 0 failures**, including the real-browser account, exam and Scheduler acceptance suite. Qt workflow #49589056952 passed on Ubuntu 24.04 and 26.04. This exact head includes the pause/resume and Stop-to-future-obligation browser scenarios, plus retention-model observation-provenance assertions.
**PR state:** frontend PR #24 and companion backend PR #10 remain open drafts. `main` remains unchanged at `1f29e5b8616377085b3c3aa9dc0d9f29f3b86877`. Backend PR #10's Worker unit workflow #49392743617 passed and its allowlist/tests cover `examQuestions`, `examQuestionAttempts` and `learningSessions`; a live remote round-trip is not yet verified.
**Latest implementation update:** Scheduler v1 persists/resumes finite mixed sessions, records real UI pause/resume/stop transitions, reintroduces stopped work as scoped future obligations and retires it after later successful evidence. It preserves Memory/exam decision factors and linked source evidence for JSON export. The experimental exponential-survival predictor now retains exact IDs for fitted observations as well as their underlying attempts; timing/context mismatches are retained but excluded from tuning, and the multiplier does not affect live SRS. Missing confidence/uncertainty is treated as unknown, not zero. Capacity, priority, obligation retirement and retention assumptions remain provisional; none is equivalent to durable mastery or validated prediction.

**Foundation chapter disposition:** the implementation and acceptance work for this exam-evidence + Scheduler v1 foundation is complete and verified at the code head above. This is not a declaration that the full NeuroNet vision is complete. The full rolling-horizon planner, cognitive lifecycle/mastery model, whole-paper/attachment workflows, Tracker and empirical retention validation remain later milestones.
**Release gate:** not complete. Both PRs are still drafts, neither is merged/deployed, and the new collections have not completed a live cross-device cloud round-trip. Merge/deployment and the remote smoke test remain permission-gated; do not perform them without explicit owner approval.

---

# 0. What we are actually building

NeuroNet is an explainable adaptive learning system and external memory. It is not merely a flashcard scheduler, a question bank, a calendar, a timer or a dashboard.

The system should help a learner progress from encountering information to understanding it, independently retrieving it, applying it, retaining it and transferring it to unfamiliar contexts. It must allocate limited time and cognitive capacity sensibly while preserving learner control.

**Exam performance is a first-class objective from the beginning.** Factual recall is important, but is not enough. NeuroNet must also support application, calculations, interpretation, explanation, analysis, evaluation, multi-part questions, mixed-topic practice and eventually full-paper practice.

The core principle from the earlier product handoffs remains:

> **Nodes are the system. Tools are lenses.**

A learning object should retain its identity and meaningful history as it is used by different tools. Tools should expose different workflows over shared canonical data, rather than creating competing copies of questions, cards, histories or progress.

The system's success is not measured by how many cards it clears, how many minutes it fills or how reassuring its averages look. It is measured by whether it helps the learner build broad, durable and demonstrable knowledge/application, with evidence that justifies its recommendations.

## The integrated architecture in one view

A useful synthesis of the discussions is three connected feedback loops coordinated by Scheduler:

1. **Memory and learning:** estimate what is known, what is fragile, what may be forgotten, what is not yet understood and what needs acquisition, consolidation, maintenance, reactivation or transfer.
2. **Workload and capacity:** understand available clock time, productive cognitive capacity, workload history, recovery and constraints; distribute work sustainably.
3. **Tutor feedback:** interpret observed outcomes, confidence, mistakes, uncertainty and improvements; help the learner understand what to do next and why.
4. **Scheduler:** coordinate the loops over a rolling horizon, allocating eligible actions across fixed commitments, deadlines, availability and capacity.

This four-part framing is a synthesis for implementation clarity, not a claim that the owner formally named four modules in one earlier conversation. Preserve the underlying ideas even if module boundaries evolve.

---

# 1. Recovered discussion from 14 December — after the previous day's implementation work

This section records the newest discussion so it is not lost among older implementation notes.

## 1.1 Do not let implementation drift replace the vision

The owner explicitly raised concern that the recent roadmap could become a convenient list of engineering tasks rather than a faithful route towards the original theory and rich design discussions.

The implementation roadmap must therefore be derived from the broader product/algorithm model. Adding an interface or passing tests does not mean the intended learning system exists.

**Practical rule:** whenever a new feature is proposed, identify which part of the learning system it serves, which existing component owns its data, what evidence it consumes/produces and how it contributes to the end goal. Do not invent a new surface merely because it is an easy place to put a button.

## 1.2 Scheduler is a dedicated first-party tool

The owner corrected the repeated confusion between the intended new tool and the existing daily view.

- **Scheduler** is the intended dedicated first-party tool.
- It is not named Today.
- It is not the Launchpad.
- It is not simply an entry point added to the Launchpad's daily checklist.
- The existing Today panel and its task/commitment function remain separate.
- The current mixed Memory + exam session preview inside Exam Questions remains only an interim, read-only composition prototype. A first usable dedicated Scheduler v1 now exists on PR #24; it is deliberately not Today/Launchpad and is not yet the completed rolling-horizon planning system.

The current architecture note, docs/LEARNING-ALLOCATION-ARCHITECTURE.md, describes Scheduler as the separate time/context planning service. Its intended inputs include:
- fixed events, assessment dates, deadlines and availability;
- canonical tasks and commitments from Todo;
- learning obligations and evidence from Memory and assessment tools;
- actual duration and interruption/context information from Timer;
- topic/prerequisite relationships from Mindmap.

Scheduler should coordinate a rolling-horizon plan without taking ownership of these tools' records.

Keep three logical responsibilities distinct:

1. **Priority resolver:** decides which learning actions deserve attention and why.
2. **Scheduler:** allocates eligible actions across time and capacity constraints.
3. **Learning controller/executor:** launches activities, preserves session progress and records outcomes.

These can evolve as architecture, but the boundaries matter. Do not collapse all three into a giant Scheduler module, and do not confuse the Scheduler with a calendar-only app.

## 1.3 Storage scalability foresight — shelved, not forgotten

The owner raised the possibility that storing every attempt indefinitely could compound over time, particularly for free-tier cloud limits and transfer practicality. Suggestions included:
- incremental backups/sync instead of repeatedly sending the entire historical database;
- compression, if measurements show size/transfer is material;
- retaining recent raw records remotely while considering older compact summaries/archive representations;
- persisting compact learner-profile interpretations/parameters so every session does not need to derive everything from scratch;
- keeping full history locally where it is practical and useful.

The distinction was clarified in issue #26:
- incremental sync reduces repeated transfer, **not** remote storage retained;
- compression reduces bytes but has CPU, latency and compatibility costs;
- remote compaction/retention changes what the remote service holds;
- persisted learner state can accelerate planning, but must retain source/policy provenance and be rebuildable from the evidence;
- bounded hot windows are only safe where the relevant policy has been validated not to require every older event.

**Decision:** preserve complete local evidence history for now. Measure actual database size/growth, record sizes, sync payloads, snapshot/backup duration and actual provider limits before selecting an optimisation. Do not truncate, impose retention caps or add compression pre-emptively. Issue #26 is the future trigger.

## 1.4 Immediate engineering context after the recovered authorisation

PR #24 now contains substantial exam-first foundations, the interim read-only mixed preview in Exam Questions, and a first usable dedicated Scheduler v1:
- the Scheduler builds subject-scoped Memory/exam plans, with optional topic/specification/paper scope and mixed/coverage/weakness exam modes;
- it creates account-owned micro-session records and links them to the canonical activity IDs rather than copying question/card content;
- first-pass, shuffled repair, bounded retry, future-obligation, pause/resume/stop transitions are implemented in a pure controller;
- session progress survives reload through an account-scoped IndexedDB store, included in backup/export/restore and the frontend sync outbox;
- Memory and exam attempts preserve their own evidence schemas and are correlated by session ID/target ID;
- a browser acceptance verifies plan creation, persistence, reload/resume and direct launch of a scheduled analysis item.

This is an integration milestone, not completion of the full vision. The Scheduler still lacks fixed calendar/assessment/deadline inputs, Todo/Timer/Mindmap contracts, empirical daily capacity history, automatic rolling-horizon replanning and a complete persistent day-plan manifest. Skill-specific repair and full-paper workflows also remain outstanding.

## 1.5 Recovered authorisation and immediate implementation tranche

The owner recovered the original go-ahead given after the December 13–14 learning-allocation discussion. This is not a request for another conceptual round: the direction was considered sufficiently clear to proceed with engineering.

The recovered message reinforces these decisions:

- **Multiple small sessions are the default planning unit.** The daily plan is the overall workload objective, distributed into several manageable, finite sessions. There is no fixed number of sessions. Each completed session should stand on its own; the learner can stop there without feeling that one enormous block remains unfinished.
- **Keep a sensible next session ready.** The learner should not have to reconstruct the decision about what to study every time they return. The planner should prepare the next useful session from current priorities and evidence.
- **More availability creates opportunity, not an unlimited obligation.** Additional sessions must still respect productive capacity, recovery, upcoming retention needs, priority and diminishing returns. More free clock time must not automatically become more prescribed work.
- **Session boundaries are not recovery boundaries.** Moving from one small session to the next should not automatically impose a long cooldown. A separate recovery boundary may recommend a proper break after sustained learning.
- **Recovery is a configurable recommendation, not a rigid universal ratio.** NeuroNet may recommend stepping away (for example, taking a short walk or getting water), allow the learner to continue/skip, and record the override. Simulations should inform defaults before the policy interrupts live work.
- **Repair is evidence-led.** The repair sweep includes incorrect, partial and correct-but-meaningfully-uncertain responses, plus other explicitly identified evidence that merits verification. A slow response alone is not proof of uncertainty; speed and correctness remain distinct signals. NeuroNet should explain a revisit in ordinary language rather than silently requeueing it.
- **Exam performance is a primary optimisation target from the outset.** Exam questions are not a late extension to flashcards. They deserve at least equal strategic priority, and often greater emphasis where exam application is the learner's objective. Memory remains important as one route to the knowledge needed for application.

The agreed implementation tranche from that message was:

1. Re-establish the real branch/CI baseline.
2. Keep the learning architecture and issue records aligned with the decisions above.
3. Implement finite session lifecycle and reinforcement policies.
4. Build temporal evidence, including question-level answering duration and accuracy-aware interpretation.
5. Build the daily micro-session allocation foundation, including availability, observed capacity and recovery boundaries.
6. Simulate varied learner/workload scenarios before wiring unvalidated policy behaviour into live workflows.
7. Integrate only where behaviour is clear, preserve data and existing Memory semantics, and prepare a reviewable feature-branch PR.

The intended deliverable is a reviewable engineering tranche containing independent policies, simulation/regression coverage and safe integration where justified. Stop at unresolved consequential policy choices rather than silently inventing behaviour. Major UI redesigns and data-format changes require separate scrutiny. The main branch stays untouched; no merge or deployment without explicit approval.

**Implementation sequencing clarification:** simulation is not merely a final polish phase. Each new nontrivial allocation, recovery or reinforcement policy should pass scenario tests before live integration. The final integrated evaluation phase remains necessary as well; it does not replace these earlier policy gates.

## 1.6 General learning units and two question-entry workflows

The owner corrected an earlier misunderstanding: referring to learning units as “flashcards” is convenient shorthand, not a statement that NeuroNet should be limited to front/back definition-recall cards. A learning unit may represent an exam question, explanation, worked application, concept, skill, procedure, source-linked item or another form of knowledge/practice. The product and its underlying model must remain general enough to support those forms; the label must not narrow the learning theory or system architecture.

Separately, question capture has two useful workflows. These are functional paths, not a request for ornamental product names. They must also remain distinct from the older PDF/document ingestion workflows.

**Path A — capture and learn in the same sitting**
- Capture the question and available marks.
- When explicitly identified as unseen, offer an immediate timed first attempt.
- Use one minute per mark as an editable initial target, not a universal timing formula.
- Let the learner attempt the question before requiring optional metadata or a complete mark-scheme entry.
- Afterwards, add/reveal the mark scheme, self-mark and record marks awarded/available, timing, confidence and any useful review notes.

**Path B — record learning that has already happened**
- Capture the question and its mark scheme without forcing an immediate cold attempt.
- Record the previous result and any known attempt history/details.
- Preserve known historical dates and context; unknown dates/details must remain unknown rather than being assigned the current date or guessed.
- Never misrepresent an already-seen question as unseen or as a cold first attempt.

These paths are distinct from the older document-ingestion workflows: high-precision Paper Capture and bulk question-pack/PDF import. Do not collapse either pair into one generic importer.

**Current PR #24 boundary:** the branch supports the cold capture-and-first-attempt flow and stores the capture exposure declaration. It does not yet provide full retrospective attempt import with known historical dates/details, nor PDF/image attachments and extraction. Track that as an explicit remaining acceptance item under issue #23; do not call the two-path workflow complete merely because previously-seen exposure can be recorded.



---

# 2. Recovered algorithm and product discussions from 13–14 December

The following captures the most useful decisions preserved in the conversation summaries and current issue/design notes. Where the precise original voice wording is not available, the summary records the reliable substance rather than pretending to reproduce it verbatim.

## 2.1 The system must model a learning journey, not a due-date list

The recurring cycle is:

**capture/acquire → understand → reconstruct → test → fail → diagnose why → patch → retest → mix → iterate → retain → apply/transfer.**

The owner's own study sequence — **UNDERSTAND → RECONSTRUCT → TEST → FAIL → WHY → PATCH → RETEST → MIX → ITERATE** — is a useful product reference. NeuroNet should support and facilitate that progression rather than reduce learning to repeated recognition.

Exposure is not mastery. Keep separate concepts for:
- encountered/seen;
- attempted;
- assisted or prompted;
- independently retrieved/applied;
- corrected after feedback;
- repeated successful performance;
- durable retention over time;
- transfer to different questions or contexts.

A successful repair in the same sitting means “resolved for now”, not “mastered”.

## 2.2 Learning phases: acquisition, consolidation, maintenance and reactivation

These are meaningful learning states/decisions, not labels added for decoration.

- **Acquisition:** the learner has not yet built sufficient understanding/retrieval. The system supports first learning, explanation, reconstruction and early practice.
- **Consolidation:** strengthen a recently learned item/skill through repeated, varied and increasingly independent retrieval/application.
- **Maintenance:** revisit sufficiently established knowledge before it becomes fragile.
- **Reactivation:** bring back material whose security is deteriorating, whose prerequisites/relationships have become relevant, or whose status needs reassessment.

The owner raised an additional insight in an audio discussion: unexpected new information or a newly recognised truth about a piece of knowledge may reveal that an earlier item deserves reactivation or a changed review treatment. Preserve this as a design requirement to explore: knowledge is connected, and new understanding can change the relevance or interpretation of earlier material. The precise trigger/algorithm was not finalised in the recovered notes; do not silently invent one. A future policy should distinguish an actual content/relationship change from ordinary forgetting and retain the reason for reactivation.

## 2.3 Retention prediction and feedback calibration

This is a central outstanding algorithmic requirement, tracked in issue #20.

The system should estimate the likelihood that a learner can successfully retrieve/apply an item at a future time. It should then compare the prediction with what actually happens.

Important reasoning:
- Forgetting is uncertain; a model does not normally observe the exact instant an item was forgotten.
- If the learner last confidently retrieved an item at one time and later fails at another, the actual failure threshold is interval-bounded between those observations.
- Learner metacognitive reports (for example, whether retrieval was effortless, uncertain, surprising or unexpectedly difficult) help interpret the evidence, but are not ground truth.
- If the system repeatedly overestimates retention and the learner fails earlier than expected, it should cautiously shorten the relevant interval/adjust the estimate.
- If it repeatedly underestimates retention and the learner is not caught off guard, it can cautiously lengthen the estimate.
- Do not overreact to a single unusual attempt. Use gradual, bounded changes and uncertainty.
- Calibration should be local to an item/skill/learner where enough evidence exists, with broader estimates serving as priors for sparse data.
- Revisiting an earlier parameter value after adjustments may indicate convergence/stability rather than regression. Preserve the adjustment history so this can be inspected.
- Prediction, policy version, scheduling assumptions, observed outcome and resulting adjustment must be auditable.
- Timing signals are not recall evidence and must not substitute for retrieval outcomes.

The currently extracted learnerProfilePolicy.js is a regression baseline for the legacy learner-wide moving-average heuristic. It is **not** the desired item-level prediction-error calibration. The current state must not be described as if issue #20 is complete.

## 2.4 The adaptive system should be coherent, personalised and not overengineered

The discussions favour one coherent adaptive decision system with tunable, evidence-based factors rather than a different arbitrary algorithm for every tool. The factors and their weights/parameters can adapt to the learner and context.

The system should consider relevant factors such as:
- importance/relevance of the material;
- current weakness or uncertainty;
- predicted forgetting/retention risk;
- overdue status and urgency;
- breadth/coverage gaps;
- prerequisites and topic relationships;
- assessment deadlines;
- current learner capacity and availability;
- activity type and its evidence strength;
- recent outcomes, confidence and prediction errors.

Do not assume all factors need one universal static weight. Do not build an opaque global neural model simply because the product is called NeuroNet. Prefer understandable policies and calibrated estimates where they suffice. Start with transparent, testable decision rules and tune only when simulation/observed outcomes justify it.

A high-importance item that has become forgotten may warrant a high-priority “urgent recovery” intervention. That is an example of interaction between importance and retention risk, not a final formula or a reason to hard-code an alarming UI.

The owner also expressed interest in the system recognising genuine improvement in learning capacity over time, but specifically cautioned against prematurely building an elaborate global time-growth predictor. Detect durable changes from longitudinal evidence and avoid treating short-term variation as a stable improvement (issue #19).

## 2.5 Capacity is not the same as free time

This distinction is foundational.

- **Availability:** how much clock time the learner says they have, given fixed events and commitments.
- **Productive capacity:** how much useful cognitive work the learner can usually sustain, based on their history and current circumstances.

A person may have substantial free time without having the cognitive capacity to use all of it productively. Conversely, a learner may gradually increase their effective capacity through practice, habits and improved learning methods.

The emerging design uses a hybrid:
- self-reported availability is a hard time constraint when supplied;
- historical productive study capacity is a soft empirical anchor;
- recent workload/recovery and observed outcomes inform the current estimate;
- configurable stretch can encourage gradual growth without treating past performance as a permanent ceiling;
- users can override recommendations, and overrides are recorded as evidence rather than silently rejected.

The policy should distribute work into multiple manageable sessions, not one enormous block. More available time can permit more sessions, but must not imply unbounded work. Session targets are flexible and should not become coercive countdowns.

## 2.6 Session lifecycle and “reverse blurt”

The bounded learning-session design is one of the concrete discussions carried into PR #24 and issue #25.

1. **First-pass coverage:** attempt the selected finite scope without letting one difficult item monopolise the whole session.
2. **Repair sweep:** revisit missed, partial, explicitly flagged and meaningfully uncertain material. Shuffle the sweep rather than repeating the original order. The owner referred to this as “reverse blurt” in the flashcard context.
3. **Future obligations:** if the item remains unresolved after the bounded repair opportunity, defer it into future learning work instead of looping indefinitely.

Agreed interpretation:
- Include incorrect, partial and correct-but-meaningfully-uncertain items in the repair pool.
- Correctness and confidence are separate. A correct but uncertain answer may merit another check; a correct and confident answer usually does not.
- Slow answering alone is not proof of uncertainty.
- Do not let difficult material starve breadth/first-pass coverage.
- A failed repair becomes a future obligation.
- A successful repair is not mastery; later spaced review or transfer can still be needed.
- The pure policy's initial default is one extra repair attempt in the same sitting. It is configurable and must be simulated before live integration; it is not a scientifically validated universal retry count.
- Exam-question repair should use part/skill diagnosis where possible. A small mark loss must not automatically cause an unnecessary full-question repeat.
- First-pass completion, repair completion and overall session completion are separate states.
- In-flight work must not be lost when a queue temporarily empties.

## 2.7 Exam assessment is a primary objective, not a flashcard extension

This was explicitly reaffirmed in the December 13–14 implementation discussions and issue #17. Exam practice is a central outcome NeuroNet must optimise for from the beginning; it is not a secondary feature to be bolted onto a flashcard-first system. Depending on the learner's goals and assessment context, exam questions may deserve greater allocation than flashcards.

Exam questions exercise application, calculation, interpretation, explanation, analysis, evaluation and exam execution. They are not reducible to a three-level Memory grade.

Preserve:
- exact marks awarded and marks available (denominator);
- optional part-level outcomes, skills and lost-mark reasons;
- question and mark-scheme versions/provenance;
- cold first attempt versus previously seen/attempted exposure;
- confidence as learner-reported evidence;
- self-marked versus teacher/externally confirmed outcomes;
- active answering duration separately from marking/review dwell;
- paper/topic practice separately from whole-paper attempts.

The learner should work within topics/specification content actually taught or explicitly selected. Do not silently serve untaught material. Balance:
- unseen questions and coverage;
- weak questions/skills requiring another attempt;
- recently successful material requiring later maintenance;
- varied question types/difficulty and mixed-topic transfer.

Unique-question coverage must not be inflated by repeated attempts. A strong average must not hide unseen material or a handful of questions dominating the evidence. Preserve source sequence where it may represent progression, but do not equate source order with proven difficulty.

## 2.8 Explainability and inspectable learner model

The owner wants a learner profile and planner that can be inspected/exported — a “chess engine” style comparison between the model's decision and the owner's own judgement/reference model.

For important decisions, keep:
- source evidence and its quality;
- estimates and uncertainty;
- factor contributions/weights;
- active policy and version;
- constraints and exclusions;
- selected/deferred result;
- human-readable explanation.

The explanation must reflect the actual inputs and policy path, not invent a plausible story after the fact. Distinguish observed fact, learner report, model estimate and interpretation. Do not overbuild audit infrastructure for its own sake; the goal is trustworthy usefulness.

### Two distinct improvement loops

The owner has now explicitly reinforced a distinction that must remain visible throughout implementation:

1. **Learner-level adaptation (inside NeuroNet):** the application observes the learner and adapts its estimates, priorities, review timing and future recommendations according to evidence and the active policies.
2. **Developer-level improvement (outside the application):** the owner and assistant inspect NeuroNet's actual decisions, evidence and outcomes. The owner's expert learner intuition and the assistant's broader technical/scientific knowledge are used as complementary reviewers to identify what worked, what failed, what should improve and what should be retained.

The second loop is not an autonomous self-modification feature. The assistant is an external reviewer, not a model assumed to run inside the app. NeuroNet must expose enough truthful decision-time evidence for this review to be meaningful. Human and AI judgements are hypotheses to examine against the record, not infallible labels.

The “chess engine” comparison remains the intended mental model: place NeuroNet's decision beside the owner's independent judgement/reference view, inspect the grounds for agreement or disagreement, and use that comparison to improve the system. This requires decision traceability, not merely a friendly explanation string.

For important decisions, preserve enough context to reconstruct what actually happened: source evidence and quality, estimates and uncertainty, factor contributions, active policy/version/parameters, scope, constraints and exclusions, selected/deferred result, timing/capacity assumptions, and the explanation based on the actual path. Link the decision to later outcomes where possible. Keep reviewer interpretations separate from learner evidence and from the application’s own estimates.

A useful developer review should be able to produce a concrete finding: what to preserve, what to change, why, what evidence supports the change, and which scenario/regression test should prevent recurrence. A disagreement does not automatically mean the algorithm is wrong; it can expose a weak human assumption, ambiguous product goal, low-quality evidence or a true policy defect. Do not modify a policy merely to keep changing things.

**Known versus not yet recovered:** the two-loop distinction and the complementary human/AI review are now explicit from the owner's latest clarification. The earlier notes independently confirm the chess-engine comparison and the fields to retain for decision audits. The exact earlier review ritual, scoring framework or named developer workflow has not been recovered; do not invent one.
---

## 2.9 Owner clarification — 15 December 2026

### Exam-first author intent and shared learning model

NeuroNet is fundamentally an exam-practice and learning-performance system, not a conventional flashcard app with exam questions bolted on. Exam questions are the default learning format and primary performance objective. Compact Memory/recall prompts are supporting methods when they help acquire, repair or consolidate the knowledge needed to answer questions.

The underlying object of interest is the knowledge, concept, method, procedure or skill the learner needs to understand and use. Exam questions, question parts, recall prompts and worked examples are different ways to exercise or observe that target. The planning system should reason across these formats through one shared target/evidence model and choose the most useful practice action. It should not make the learner's objective depend on which tool stores a record.

Keep source evidence truthful: a mark ratio is not a Memory grade, confidence is not correctness, and short retrieval success does not prove unfamiliar-context application. Separate source records and evidence adapters may remain necessary, but the learning and planning logic should be coherent across them. Current source-specific scoring and within-activity percentile comparison are transitional plumbing; a blanket exam-practice bonus must not substitute indefinitely for modelling the actual exam-first objective.

### Marks and confidence are complementary

Invite both marks and learner-reported confidence on the same question attempt wherever practical. They are complementary observations, not mutually exclusive alternatives. Marks preserve observed performance, denominator, part structure and marking provenance. Confidence describes how sure the learner felt. Timing remains separate. Either marks or confidence may independently be unknown; neither requires the other. Do not combine them into one score or let confidence erase observed performance.

Where possible, collect confidence immediately after answering and before showing the mark scheme/feedback. For retrospective or externally completed attempts, label confidence as recalled rather than contemporaneous. A single attempt cannot diagnose overconfidence or underconfidence; interpret repeated comparable evidence. Preserve unknowns instead of inventing a default.

### Deterministic chess-engine style

Use explicit rules and condition matrices, inspectable factors, tunable weights, deterministic outputs for the same inputs/policy version, systematic scenario tests and bounded parameter sweeps. Explore meaningful ranges and interactions; do not claim every possible learner state can be exhaustively brute-forced, and do not replace transparent policy with opaque AI judgements.

### Daily workload envelope plus micro-sessions

The daily plan must represent the overall amount of learning worth doing, while distributing it into multiple small, concentrated, finite sessions. These are complementary levels, not alternatives.

- **Essential floor:** the most consequential work that should not keep being displaced. If infeasible, expose the conflict and trade-offs rather than hide work or blame the learner.
- **Recommended target:** the best evidence-based estimate of a worthwhile, sustainable day's learning.
- **Optional stretch:** additional valuable work when capacity and expected benefit justify it. Remaining free time is not automatically an obligation to study.

These are recommendations, not rigid quotas or universal minute counts. Availability is a hard temporal constraint; productive capacity is a soft, revisable estimate. Account for diminishing returns, recovery and opportunity cost. Session sizes may vary with task complexity; sessions need clear purposes/stopping points, and the next sensible session should be ready. A session boundary is not automatically a recovery break. Exact bands and curves need simulation and observed evidence.

### Exam tests and paper assembly

Support standalone full-paper attempts and custom tests assembled from existing canonical question records. Assemble by past-paper/year, tags, subject/topic/specification, skills, weakness, priority or today's recommended coverage. Preserve stable question IDs, exact content versions, order, marks and source provenance; reference canonical records instead of duplicating prompts and mark schemes. Allow in-app, printed/external and retrospective attempts, preserving unknown timing, dates, marks or part diagnoses as unknown.

Assembly from trusted existing questions comes before AI generation. Generated items must not be represented as official past-paper questions, and their content/marking guidance must be checked before influencing learner evidence.

Semantic diagnosis of written responses against nuanced mark schemes is difficult and is not a prerequisite for the core product. Use explicit part marks, skill links, learner-entered lost-mark reasons and human/teacher marking where available. Do not infer an exact misconception from a total score alone. Any later machine-suggested diagnosis must be labelled as a suggestion and confirmed before becoming learner evidence.

### Benchmarking the system

Build a versioned NeuroNet evaluation suite from deterministic scenarios, varied synthetic learner/workload profiles and suitable time-ordered historical examples. Compare policy versions on priority alignment, coverage, deadline feasibility, overload/underload, stability and replanning churn, retention calibration and explanation fidelity. Keep multiple metrics visible rather than hiding trade-offs in one aggregate score. Developer judgements about system quality remain separate from learner-performance evidence.

### Branch/deployment clarity

The dedicated Scheduler is implemented on frontend PR #24's feature branch. The deployed app follows `main`, so the live app does not show Scheduler until the branch is reviewed, merged and deployed with the required backend changes. This is an expected deployment boundary, not evidence that the feature is absent from the branch.

These clarifications extend the existing design; they do not authorise merge, deployment, changes to `main` or live SRS changes.

---
# 3. Older approved product work that remains relevant

These decisions are from the earlier November product handoffs and GitHub backlog, not new decisions made today. They are included because the owner asked to recover valuable prior design work and because they constrain later implementation.

## 3.1 Canonical learning objects and separate tool lenses

The older handoff principle “Nodes are the system. Tools are lenses” establishes:
- one canonical identity per learning object;
- question identity is separate from bank membership;
- tags are reusable many-to-many metadata;
- Paper Capture, Question Bank/Assessment and Memory remain distinct workflows;
- the same question can be used in several tools without duplicating its content/history;
- not every Memory node is a question; not every bank question is a ready-made flashcard;
- derived heatmaps, progress summaries and statuses should be rebuildable from canonical records/evidence.

Do not create another node graph, question database, attempt-history store or attachment system if the existing architecture can support the requirement cleanly.

## 3.2 Three learning-content domains

**Paper Capture:** precise, human-directed capture of a selected question and its corresponding answer/mark-scheme region from local documents. Accuracy and low transcription/admin friction matter most.

**Question Bank and Assessment:** build a reusable collection of individual questions from selected sources; preserve order/provenance; support efficient tagging; generate scoped/mixed assessments that expose unseen and weak work.

**Memory and Revision:** provide repeated retrieval and learning over appropriate nodes/questions, preserve its own review semantics, and expose evidence of what has and has not been securely learned.

The tools are distinct workflows over shared content/history, not three copies of the same question or one enormous importer.

## 3.3 Question-level security and topic coverage rules

The earlier product handoff used this provisional operational model:
- 100% is a fully correct attempt.
- Below 100% is retained precisely and is not currently secure.
- A single perfect attempt is provisional evidence, not durable mastery.
- A candidate rule for “repeatably secure” was two perfect attempts on distinct dates separated by a meaningful interval (an initial minimum of 24 hours was proposed), with no later sub-100 result.
- A later sub-100 result returns current status to needs-work without erasing old successes.
- Unknown maximum marks/no valid score remains unscored, not zero and not 100%.
- Question-level security does not automatically imply topic-level mastery; coverage across different questions matters.

The 24-hour separation is an initial guard against counting two same-session attempts as spaced evidence, not a scientific claim about the ideal interval. Treat these as prior proposed defaults to evaluate and reconcile with the newer general mastery model before implementation.

Topic diagnostics should separate:
- total eligible questions;
- unseen;
- attempted;
- sub-100 / needs work;
- unscored;
- provisional perfect;
- repeatably secure;
- maintenance due.

Unseen is unknown, not weak and not secure. Missing evidence must not be coloured as mastery. A high average must not hide unseen questions or sparse coverage.

## 3.4 Test/assessment selection principles

Earlier handoffs proposed a transparent layered selector:
- stratify by selected topic/tag so large topics do not dominate merely because they contain more questions;
- maintain deliberate coverage movement for unseen questions;
- bring weak/due questions back without endlessly repeating the same few;
- revisit previously secure questions for spaced maintenance;
- preserve source sequence and optionally known/human-assigned difficulty, while distinguishing it from observed learner difficulty;
- respect target marks and explain when an exact total is not attainable;
- avoid duplicate IDs inside one assignment;
- store the assignment manifest and random seed/equivalent metadata so a generated assessment can be reproduced;
- only include questions eligible in the selected bank/scope; allow whole-bank selection only when explicitly requested.

The default idea was a balanced coverage sweep, not uniform random sampling and not a rigid percentage mix. Avoid arbitrary weights until bank size and actual workflow have been inspected and simulation supports tuning.

## 3.5 Mark schemes and diagnostic marking

Issue #21 preserves an important low-friction requirement:
- always preserve the original mark scheme and its provenance;
- permit simple self-marking by awarded/max marks;
- optionally structure a scheme into criteria when it is naturally suitable;
- do not force checkboxes for alternative, dependent, conditional, method-mark or holistic schemes;
- preserve multi-mark criteria, alternatives and grouped rules if criteria are structured;
- allow later correction after teacher/external feedback without destroying the old marking source/history;
- treat diagnostic labels (knowledge gap, misconception, application, method, calculation, command word, omission, time pressure) as optional hypotheses, not facts inferred from a raw lost-mark count;
- keep ordinary marking lightweight and richer diagnostics optional.

## 3.6 Tracker and longitudinal insight

Tracker should be a context-linked diagnostic lens, not a separate owner of copied performance data (issue #18). It should open from a card, question, tag, topic or Mindmap node and analyse relevant records at larger scopes.

Distinguish:
- unique questions covered from total attempts;
- first/latest/best attempt;
- marks and denominators;
- topic practice from whole-paper conditions;
- observed results from model interpretations;
- bank coverage from total syllabus coverage.

Issue #19 proposes longitudinal learner-profile insights: meaningful trends with human-authored definitions/units and clear interpretation, avoiding claims based on short-term fluctuations. Positive messages about improved learning effectiveness should be evidence-gated.

## 3.7 Local-first document extraction and OCR (older backlog)

The prior master handoff also preserves the intent to:
- reuse existing storage/document infrastructure rather than create parallel systems;
- keep source school documents and extracted content local by default;
- use PDF text where available, with local OCR as fallback for scans/images;
- return editable, reviewable text and retain uncertainty rather than claiming exact recognition;
- preserve the existing custom OCR tool's intended standalone value while exposing reusable recognition capability when appropriate;
- keep Paper Capture manual/high-precision and Question Bank import bulk-oriented, over shared document/extraction capabilities;
- preserve diagrams/graphs/crops and source provenance where text alone is insufficient.

This is a later content-ingestion track, not a reason to interrupt the present adaptive-learning work.

---

# 4. Architecture boundaries and existing tool ownership

| Component | Owns | Does not own |
|---|---|---|
| Memory | Cards/learning items, retrieval workflow, Memory state and Memory-specific evidence/SRS semantics | Exam-question marks or the whole cross-tool timetable |
| Exam Questions | Canonical question content, mark scheme, parts, source links, attempts and assessment-specific evidence | Flashcard grades or global time allocation |
| Todo | Tasks and commitments | Learning priority/retention model |
| Timer | Actual duration, interruptions and work context | The learning plan itself |
| Mindmap | Topic/prerequisite/relationship structure | Attempt history or scheduling |
| Tracker | Context-linked diagnostics/analytics over canonical records | Duplicate copies of learning data |
| Scheduler | Fixed events, assessments, deadlines, availability and planned sessions; rolling-horizon allocation | Ownership of the source data from other tools |
| Learning controller | Execution of selected activities, session state, completion/repair/defer flow and return of evidence | A competing content database |

Priority resolution, Scheduler allocation and activity execution should remain logically distinct even if implementation modules share code.

**Today/Launchpad clarification:** Today's existing task/commitment panel is not Scheduler and is not the learning orchestration surface. Do not add the new session controller there merely because an old issue or draft description contains stale entry-point wording. Current PR #24's architecture and PR description state the mixed preview is interim and embedded in Exam Questions.

---

# 5. Existing implementation checkpoint — verified scope, not aspiration

## 5.1 Already merged before PR #24

- PR #15: Memory state save/restore preserves its persisted fields.
- PR #16: account-scoped learning evidence and learner-profile foundations.
- Existing work also includes account-workspace isolation, sync/outbox conventions, export/import and recovery safeguards.

## 5.2 PR #24 draft foundations

The draft branch includes:
- extracted Memory, learner-profile and session-progress pure policies/tests;
- question records and assessment content version history;
- immutable, account-scoped question-attempt events;
- marks/denominators, optional parts/skills, confidence, exposure state, marking provenance, response and review-note evidence;
- question capture, edit/archive, answer/mark-scheme reveal, attempt/marking/history UI;
- scoped question selection for coverage, weakness, due work and user-selected practice, with visible reasons;
- question answering timing and separate marking dwell;
- bounded repair-sweep policy;
- mixed micro-session allocation with a hard available-time ceiling, soft session targets, deferrals and optional recovery-break recommendations;
- a read-only mixed Memory + exam preview embedded in Exam Questions.

The preview does **not** execute a study session, run the repair sweep, persist an executable session lifecycle or implement the dedicated Scheduler.

## 5.3 Backend dependency

Frontend question/attempt collections are included in its sync machinery, but the Cloudflare Worker has an explicit collection allowlist. Backend support is in separate draft backend PR #10. Unit tests passing on a draft PR do not establish merge/deployment or a live cloud round-trip. Verify the actual backend branch/deployment and perform a real round-trip before claiming this complete.

## 5.4 Known issue/backlog links

- [#17 — Make exam-question practice a first-class learning activity](https://github.com/AIGsniperYt/neuronet/issues/17)
- [#18 — Evolve Tracker into a context-linked progress and diagnostics lens](https://github.com/AIGsniperYt/neuronet/issues/18)
- [#19 — Add interpretable longitudinal learner-profile insights](https://github.com/AIGsniperYt/neuronet/issues/19)
- [#20 — Calibrate retention through prediction-error feedback](https://github.com/AIGsniperYt/neuronet/issues/20)
- [#21 — Structure mark schemes into criteria and track mark-level performance](https://github.com/AIGsniperYt/neuronet/issues/21)
- [#22 — Build adaptive mixed exam assessments with coverage and spaced revisits](https://github.com/AIGsniperYt/neuronet/issues/22)
- [#23 — Combine question capture with a timed cold first attempt](https://github.com/AIGsniperYt/neuronet/issues/23)
- [#25 — Define finite Memory session stopping and bounded re-queueing](https://github.com/AIGsniperYt/neuronet/issues/25)
- [#26 — Measure learning-history growth and design scalable cloud retention](https://github.com/AIGsniperYt/neuronet/issues/26)

**Documentation reconciliation needed:** issue #22 contains stale text describing a Today entry point and browser coverage for it. Current PR #24 documentation says the preview is in Exam Questions, is read-only and is not launched from Today. Use current code/PR state, preserve the dedicated Scheduler design, and update the stale issue wording rather than treating it as an approved current architecture.

---

# 6. Implementation roadmap — dependency-led sequence

This sequence is intended to bring the full vision into reality without mistaking a partial UI milestone for the destination.

## Phase 0 — stabilise and establish an honest baseline

- [x] Verify current PR #24 head, base, ancestry, changed-file set and branch status.
- [x] Reconcile the implementation tranche against intended scope; keep changes on the feature branch and leave main untouched.
- [x] Verify frontend CI and Qt package workflows on current PR #24 code head `30aa147b0639b35eff0a1e00291f2b70ed0475b1` (frontend 895 assertions, 0 failures; browser acceptance passed; Qt Ubuntu 24.04 and 26.04 passed).
- [x] Verify backend PR #10's Worker allowlist/tests and record that deployment/live round-trip are still unverified.
- [x] Record current live Memory S/D/U behaviour and the legacy learner-profile heuristic as baselines, not as the target adaptive model.
- [x] Update the architecture document to distinguish Scheduler v1 from the full rolling-horizon design.

**Exit:** trustworthy branch, cleanly understood implementation state and reproducible baseline. Do not merge.

## Phase 1 — finish trustworthy cross-domain evidence

- [x] Memory learning-evidence foundation (PR #16).
- [x] Exam-question and attempt evidence foundation on PR #24.
- [x] Verify question content version pinning, immutable attempt semantics, stale-view rejection and account isolation in the question storage/lifecycle suites.
- [x] Add account-owned learning-session snapshots with append-only event history, outbox operations, backup/export/restore and workspace-isolation tests.
- [ ] Verify remote-change handling and a real frontend/backend cloud round-trip after the Worker support is actually deployed.
- [ ] Define any remaining common evidence consumer interface without flattening activity-specific outcomes; Memory grades and exam marks remain distinct.

**Exit:** the system can trust and interpret its historical observations across Memory and exam practice.

## Phase 2 — implement and evaluate retention prediction-error calibration

This is a central original algorithmic objective; it must not be displaced indefinitely by UI work.

- [x] Add a pure item-local prediction-error calibration engine that accepts explicit probability forecasts and actual outcomes without inventing a forgetting curve.
- [x] Record forecast time, target/context, assumptions and model/policy version; preserve evaluation and adjustment audit history.
- [x] Exclude observations outside the forecast-time window rather than misclassifying late/early attempts as prediction errors.
- [x] Add evidence-weighted smoothing, a minimum effective-evidence threshold, bounded interval-multiplier adjustments and convergence/revisited-value diagnostics.
- [x] Simulate repeated overestimation, underestimation, noisy/low-weight observations, one-off anomalies, timing mismatch and parameter convergence in deterministic policy tests.
- [x] Define a provisional forecast target: learner-reported confident Memory retrieval at a specified future time. Independent validation and transfer/application outcomes remain outside this first baseline.
- [x] Add a grounded pure forecast baseline in `src/tools/retentionPredictionModel.js`: exponential survival fitted from retrieval history, with target-specific estimates shrunk toward a pooled model of other targets of the same Memory kind. Existing Memory S/D/U is not relabelled as probability.
- [x] Represent the uncertain forgetting time as interval-censored evidence between the last confident retrieval and the first subsequent non-confident outcome; repeated failures in that unresolved interval are not double-counted.
- [x] Persist a forecast for the next Memory-proposed review time in the same append-only session first-pass event as the retrieval outcome; avoid a second write that could be blocked by terminal-session immutability.
- [x] Connect later Memory grades to the latest pending target forecast, with early/late timing mismatch and changed subject/retrieval-action context retained as explicit non-comparable evidence rather than silently dropped.
- [x] Apply the item-local calibration multiplier to subsequent experimental forecast time scales; replay the state deterministically from saved events in observed-time order.
- [x] Test the pure Memory-attempt adapter from prior prediction through evaluation, parameter update and next forecast; keep exam activity outside this model.
- [ ] Calibrate the provisional partial-retrieval mapping/weight and timing-comparability window; incorporate richer learner confidence/metacognitive feedback and source-specific evidence quality.
- [ ] Compare exponential against more flexible survival curves, test prior/shrinkage sensitivity, diverse learner trajectories and calibration error against simple baselines.
- [x] Keep live Memory SRS unchanged; the new calibration multiplier affects experimental forecasts only, not existing review intervals or due dates.

**Current status:** the in-app forecast/evaluation/calibration loop is integrated into Scheduler first-pass events and deterministic replay. Exact code head `30aa147b0639b35eff0a1e00291f2b70ed0475b1` passed frontend/browser CI with 895 assertions and both Qt package targets. Model-fitting tests assert that exact target and pooled observation IDs survive normalisation and appear in the forecast provenance. Assumptions remain experimental: constant exponential hazard; learner-reported confident retrieval as the target; `easy → 1.0`, `kinda → 0.5` with weight 0.5, `didnt_know → 0.0`; same-kind/same-subject/same-action pooling where provenance exists; and a one-hour timing-comparability window. Timing- or context-mismatched evidence is retained but excluded from calibration. The model is not validated and has no effect on live SRS.

**Exit:** a validated, explainable retention predictor and calibration loop, integrated behind controlled rollout only after evidence supports it.

## Phase 3 — formalise the learning lifecycle and mastery evidence

- [ ] Specify acquisition, consolidation, maintenance and reactivation transitions.
- [ ] Formalise the distinction among exposure, attempt, correction, independent success, repeated success, mastery and transfer.
- [ ] Reconcile the older question-level provisional/repeatably-secure proposal with the newer general mastery model.
- [ ] Model content/relationship changes that may make existing knowledge worth reactivating.
- [ ] Support re-opening an apparently secure item when new evidence warrants it, without erasing its successful history.
- [ ] Keep question marks/parts/skills distinct from Memory grades.
- [ ] Separate unique coverage, attempt totals, maintenance and mastery in all summaries.

**Exit:** state transitions have precise meanings and are tested against difficult edge cases.

## Phase 4 — develop cognitive capacity and workload regulation

- [ ] Separate availability from productive cognitive capacity in the data model and policies.
- [x] Connect historical daily Memory/Exam answer-phase observations to the Scheduler's soft capacity anchor after four observed days; preserve review/marking dwell separately in the audit sample.
- [ ] Validate the answer-phase proxy against real learner workload, compare alternative capacity definitions, and combine with recent workload/recovery context.
- [x] Model multiple manageable sessions rather than a single daily block; a learner can finish one without committing to the whole day.
- [ ] Develop gradual stretch and bounded adaptation without freezing the learner at historical capacity.
- [x] Incorporate breaks as optional recovery recommendations, separately from study time, with learner override; defaults remain unvalidated.
- [ ] Evaluate overload, underload, boom/bust, irregular availability, deadlines and sustained improvement scenarios.
- [ ] Avoid complex global growth prediction until longitudinal evidence warrants it.

**Exit:** capacity/workload policy can make sustainable recommendations while respecting learner control.

## Phase 5 — unified priority resolution

- [x] Define a common mixed-activity candidate shape while retaining activity-specific evidence and meaning.
- [x] Bring due Memory candidates, scoped exam-question coverage/weakness candidates and unresolved future obligations into later plans; preserve their source rationale and deduplicate targets.
- [ ] Respect taught/covered scope and explicit learner scope.
- [ ] Balance breadth of coverage against retention security and application quality.
- [ ] Account for importance, forgetting risk, weakness, urgency, deadlines, prerequisites and capacity.
- [ ] Stratify topic coverage so large topics do not monopolise selection.
- [x] Preserve source selection rationale, native scores, cross-activity percentile, provisional exam adjustment and explicit unknown/unestimated states.
- [x] Retain factor-level Memory and exam score decompositions, state/configuration snapshots, evidence references, content versions and cross-activity adjustments through the saved session manifest.
- [ ] Simulate diverse learners and compare with simpler baselines before trusting weights; the +0.08 exam preference is only a provisional starting parameter.

**Exit:** one coherent resolver can explain which action deserves attention and why, without dictating a time slot.

## Phase 6 — build the dedicated Scheduler

- [x] Implement Scheduler as a separate first-party tool, not Today/Launchpad.
- [ ] Establish full contracts for Todo commitments, assessment dates/deadlines, availability, Memory/exam learning obligations, Timer observations and Mindmap relationships; v1 currently consumes subject-scoped learning data and learner-reported availability.
- [ ] Keep canonical data in the owning tools.
- [ ] Distinguish fixed/confirmed events from recommendations and provisional forecasts.
- [x] Allocate current mixed-priority candidates into small sessions under a self-reported hard clock-time ceiling and soft session targets.
- [ ] Add full rolling-horizon allocation and replan from actual work, new evidence, fixed events, deadlines, capacity history and user overrides.
- [ ] Explain why an activity is recommended at a particular time and what constraints shaped the placement.
- [ ] Keep the Scheduler as coordinator; do not turn it into a duplicate task manager, Memory queue or question bank.

**Exit:** Scheduler can coordinate a useful, explainable and continuously revisable plan using the existing tools.

## Phase 6.1 — Scheduler v1 integration checkpoint

**Implementation and acceptance are verified on code head `30aa147b0639b35eff0a1e00291f2b70ed0475b1`.** Frontend/browser CI passed with 895 assertions; both Qt Ubuntu package builds passed. The draft PR is intentionally unmerged.
- Dedicated Scheduler surface with subject, activity-mode, topic, specification and paper scope inputs.
- Mixed/coverage/weakness exam selection modes.
- Cross-activity percentile normalisation because Memory S/D/U and exam weighted scores have incompatible native scales. The +0.08 exam-practice preference is explicit, visible and provisional; it is not a quota or a validated optimum.
- Question duration estimates from exact/related/subject/global attempt evidence.
- Memory analysis estimates from repeated exact-item shown-to-grade elapsed-time observations.
- Unestimated work is not given fabricated duration.
- Historical daily capacity sample is retained by date and activity phase; only observed answer-phase duration contributes to the current capacity anchor. Memory review and exam marking dwell are separately retained and excluded from that proxy. The initial budget uses a historical median after four observed days, bounded by learner-reported availability.
- Saved plan context includes planning inputs, budget snapshot, policy versions, evidence samples and obligation summary.
- Account-owned `learningSessions` IndexedDB snapshots with backup/export/restore, sync outbox support and append-only events.
- Item-level Memory/Exam decision factor decompositions and source evidence references survive allocation into saved session records.
- Scheduler can show expandable decision traces and export saved session decision history as JSON.
- Storage validation protects saved planning context, numerical decision traces, first-pass outcomes, repair history, future obligations and terminal session state from silent rewriting.
- Browser acceptance passed for account isolation/recovery, exam-only Scheduler attempts and export, mixed Memory sessions, reload, pause/resume, UI stop-to-future-obligation reallocation, later obligation retirement, historical capacity samples and portable JSON decision-history export (workflow #49589056633).

**Known v1 limitations:** no fixed calendar events, assessment deadlines, Todo, Timer interruption context or Mindmap prerequisites; no complete durable whole-day plan manifest and automatic rolling-horizon replanning. The historical answer-phase capacity proxy, minimum-history rule and stretch ratio remain provisional and need longitudinal evaluation.

## Phase 7 — executable learning controller and mixed sessions

- [x] Build a learner-controlled session experience through the dedicated Scheduler/learning-controller boundary.
- [x] Preserve subject/selected exam scope, planning constraints and session manifests with stable item references.
- [x] Launch the exact Memory card, Memory analysis item or exam question in its owning tool and correlate its evidence by session ID/target ID.
- [x] Persist in-flight progress across page reloads/tool transitions.
- [x] Run a shuffled repair sweep for incorrect, partial and meaningfully uncertain work; exam partial marks require an explicit repair decision rather than repeating the whole question automatically.
- [x] Bound retries; unresolved work becomes a persisted future obligation.
- [x] Feed unresolved obligations from prior sessions back into later plans, deduplicate by target, respect selected scope, and retire only after later strong activity-specific evidence.
- [ ] Diagnose/retry question parts or skills where appropriate instead of repeating whole questions indiscriminately.
- [ ] Keep answer time, marking dwell, feedback review and breaks separate.
- [x] Allow pause, stop, defer and override; preserve the resulting session state.
- [x] Record activity-specific outcomes and confirm them in the session controller without converting exam marks into Memory grades.
- [x] Add and pass real-browser acceptance for session creation, persistence, reload/resume, finite multi-item Memory completion, Scheduler-led exam attempt/evidence correlation, capacity history, future-obligation requeue/retirement and JSON decision-history export.
- [x] Refresh source evidence and the active session when returning to Scheduler after an activity; real-browser acceptance verifies the saved attempt appears for first-pass confirmation.
- [ ] Improve part/skill-targeted exam repair and test a wider interruption/deadline/queue-exhaustion scenario matrix.

**Exit:** the learner can complete a real, resumable, bounded mixed learning session and its outcomes feed the system.

## Phase 8 — Tracker, longitudinal insight and explainability

- [ ] Build Tracker as an analytics lens over canonical event histories.
- [ ] Show unique-question coverage separately from repeated attempts and marks totals.
- [ ] Support question/part, skill, topic, subject, specification and overall views.
- [ ] Distinguish first/latest/best attempt and full-paper/topic-practice context.
- [ ] Add learner-profile trends with definitions, units, directionality and uncertainty.
- [x] Persist per-session item priority traces, policy versions, timing estimates, planning constraints and selection rationale.
- [x] Preserve factor-level numerical inputs, recent source-evidence references and question content-version history behind Memory/Exam selection.
- [x] Show expandable decision traces for selected, unestimated and deferred work in Scheduler.
- [x] Export saved session decision history, policy versions and outcome/event records as JSON.
- [ ] Build the full inspectable/exportable learner-level decision-trace and prediction history, including excluded candidate populations, policy replay and review findings.
- [ ] Gate positive claims of improved learning effectiveness on durable evidence.

**Exit:** learner can inspect what the system believes, why it acted, and how the evidence supports or limits that belief.

## Phase 9 — integrated evaluation and progressive refinement

- [ ] Create synthetic learner trajectories: strong recall/weak application; weak recall/strong application; overconfidence; underconfidence; irregular availability; changing capacity; boom/bust; repeated repair failure; upcoming assessments.
- [ ] Measure unique coverage, durable retrieval, question outcomes, application, workload, deferrals, session time estimation and calibration.
- [ ] Compare to simple/baseline policies.
- [ ] Detect harmful loops (over-repetition, neglected unseen work, unrealistic workload, overconfident retention, unnecessary repair).
- [ ] Revise weights/thresholds only where evaluation identifies a real weakness.
- [ ] Document limitations and distinguish tested behaviour from claims of optimality.

**Exit:** the integrated system has been evaluated across realistic learner patterns and its known limits are explicit.

## Later product tracks — do not let them displace the core adaptive loop

- PDF/image attachments and source-range extraction.
- Full paper as a structured session object.
- Prior historical attempt import with known dates/details.
- Bulk tagging/metadata editing and more advanced mark-scheme criteria.
- Richer Tracker heatmaps and skill diagnostics.
- Shared document workbench/local OCR and ingestion.
- More advanced longitudinal learner-profile insights.
- Cloud storage optimisation (issue #26).

These are valuable, but implementation should follow dependencies and real usage rather than expanding all fronts simultaneously.

---

# 7. Timing decisions — keep separate signals separate

Two different timing designs must not be conflated.

## Exam-question timing (current PR #24 foundation)

- Measure active answering duration.
- Keep marking/review dwell separate.
- Estimate duration hierarchically: exact question → related skill/question → subject → global learner history → explicit prior.
- Use robust medians/spread and shrink sparse local evidence towards broader data.
- Compare speed only across reasonably comparable work and alongside marks: faster with maintained performance may be progress; faster with worse marks is not.
- The one-minute-per-mark cold-capture target is an editable initial planning prior, not observed duration or a universal formula.

## Memory flashcard timing (older shelved design note)

docs/SESSION-ETA-DESIGN.md remains deliberately shelved for a dedicated design discussion. Its prior agreement was:
- preserve existing responseTimeMs exactly as shown-to-flip retrieval latency;
- add a separate cardDurationMs shown-to-grade signal for ETA only;
- do not feed the new signal into SuperProgram/SRS without a separate proposal and explicit approval;
- estimate whole remaining session study time, preferably as a calibrated range, not a ticking countdown;
- distinguish study time from breaks and validate prediction error.

Do not silently treat the question timing policy as permission to change flashcard timing or legacy SRS formulas.

---

# 8. Temporary storage optimisation register

Issue #26 is the canonical parking place. Preserve full local history while growth is measured.

Revisit when actual metrics show a meaningful concern:
- total local database size and growth;
- per-collection counts and record-size distribution;
- question/content-history size versus attempt-event size;
- bytes transferred per sync/snapshot;
- backup duration;
- actual cloud storage/transfer quota usage.

Then compare:
- incremental sync/backup (transfer reduction);
- wire compression (transfer-byte reduction);
- storage compression (retained-byte reduction, with query/CPU costs);
- remote hot/cold compaction and versioned summaries (remote retention design);
- persisted learner estimates/parameters with provenance and rebuild paths.

Never let a compact summary replace the complete local archive or make historical decisions unauditable. A persisted learner profile may be a projection/cache; raw evidence remains the local source of truth.

---

# 9. Decision register — what is settled versus what is not

## Settled product/architecture direction

- NeuroNet is a broader adaptive learning system, not a flashcard-only scheduler.
- Exam-question practice is first-class.
- Questions, Memory objects and other learning activities preserve their own evidence semantics.
- One canonical learning-object identity should be reused across tools where meaningful.
- Scheduler is a dedicated tool, separate from Today/Launchpad.
- Priority resolution, time allocation and activity execution are distinct responsibilities.
- Available time and productive cognitive capacity are separate.
- Daily study should be distributed into manageable sessions.
- Repair should be finite; unresolved work becomes a future obligation.
- Explainability/provenance and user control are important.
- Full local history remains; storage optimisation is deferred until measured.
- Do not change established Memory timing/SRS semantics accidentally.
- PR #24 remains draft; do not merge or deploy without explicit approval.

## Starting policies, not validated truths

- One additional repair attempt as the default pure-policy starting point.
- Initial one-minute-per-mark cold question capture target.
- Initial scoring weights/thresholds in the question selector.
- Minimum spaced interval proposed for repeatably-secure question status.
- Any default session target/stretch/break threshold.

All must remain configurable or revisitable and be evaluated through simulation and evidence.

## Open design questions / items requiring deliberate work

- Exact mathematical form of item-level forgetting/recall prediction.
- How confidence/metacognitive evidence should influence the prediction.
- Formal mastery criteria across different types of knowledge and skill.
- How to represent new information/relationships that trigger reactivation of prior knowledge.
- How capacity adaptation should respond to sustained improvement without a speculative global growth model.
- Exact Scheduler planning horizon/replanning strategy and user-facing interaction.
- How to calculate and validate whole-session ETA once real integrated session data exists.
- When the full-paper object/session model should be introduced.
- What level of mark-scheme criterion structuring is useful without imposing busywork.

---

# 10. Anti-drift checklist for every substantial implementation tranche

Before coding:
- Which original learning objective does this advance?
- Which tool owns the canonical content/evidence?
- Is this evidence, an estimate, a policy decision, a schedule allocation or execution state?
- Are we preserving existing data and SRS meanings?
- What is the smallest implementation that advances the full architecture?

Before declaring completion:
- Are the data persisted and account-scoped?
- Does export/import/restore preserve them?
- Is the behaviour integrated or only a pure policy/preview?
- Are tests exercising real failure cases as well as happy paths?
- Has it been simulated against varied learner behaviour?
- Are reasons, uncertainty and provenance inspectable?
- Is the documented implementation state consistent with the actual branch and CI?

At each checkpoint report:
- current branch and exact head;
- files/modules changed;
- what is now implemented versus only designed;
- test commands/results and CI state;
- persistence/sync/deployment evidence;
- known limitations and unresolved decisions;
- next milestone and why it is next.

**Removal condition:** remove this temporary checklist only when the roadmap is complete or consciously descoped with the owner, the integrated architecture has durable documentation, and no unfinished work relies on this temporary file. Preserve the historic handoffs, issues, design notes and decision rationale.


## 1.6 Explainability and the chess-engine improvement model

The owner clarified that explainability serves two separate but connected purposes; it is not merely developer control or user-facing explanation.

**In-application adaptation:** NeuroNet is analogous in part to a deterministic chess engine. Developers define the objective, model vocabulary, factors, relationships, constraints and permitted parameter ranges. The running system observes learner evidence and can tune supported weights/estimates within that designed model. This resembles an engine improving its evaluation weights through repeated play/evaluation: it can become better at combining factors it has been taught to value, but parameter tuning alone does not reliably invent new strategic concepts or a complete new theory.

**Developer-led model improvement:** the owner and development collaborators inspect the engine's records and outcomes. The owner contributes expert-learner intuition; an AI research/analysis assistant contributes scientific knowledge, critical scrutiny and experiment design. Together they decide what to retain, retune, redefine, introduce, remove or restructure. Structural/model changes are deliberate, versioned developer decisions, not spontaneous learner adaptation.

This distinction must remain explicit in architecture and implementation. The two loops are:
1. learner evidence → predictions/outcomes → bounded internal parameter adaptation;
2. decision/evidence audit → human/AI evaluation and hypotheses → developer-authored model/policy change → simulations/regression → new version.

**Explainability infrastructure is a prerequisite for the second loop.** Important decisions must be reconstructable: inputs and evidence references, eligible candidates and exclusions, constraints, factor contributions, normalisation, weights, policy/model versions, chosen action and alternatives, prediction and uncertainty, subsequent comparable outcome, prediction error, and any parameter update with before/after values and provenance. Keep immutable source evidence distinct from derived learner estimates and policy decisions. Do not create indiscriminate logs or let audit machinery overwhelm product usefulness; design the record around meaningful decisions and measured storage cost.

**Evaluation should be hypothesis-led.** Record why a factor/weight change is proposed, what benefit is expected, which scenarios could regress, what baseline it is compared with and what evidence would justify keeping or reverting it. Use deterministic simulations and regression tests for invariants, plus real longitudinal outcomes for calibration and learning effectiveness. Same-session repair is not proof of mastery; correlation is not causation; incomparable attempts should not be treated as prediction errors.

The chess-engine analogy is a design reference for the separation between supplied model structure and internal optimisation, not a claim that NeuroNet should copy Stockfish's algorithms literally. The system should be able to improve the parameters it has been designed to optimise, while developers remain responsible for improving the model's conceptual vocabulary and objective.
