# TEMPORARY — NeuroNet adaptive-learning implementation roadmap

> **Purpose:** temporary implementation scaffolding reconstructed from the product handoffs, design notes, GitHub issues and discussions available on 14 December 2026. It exists to keep implementation aligned with the original rich vision. It is not the vision itself, and must not supersede durable design records.
>
> **Lifecycle:** keep this file while implementation is in progress; update it using verified evidence; remove it only after all milestones are implemented or consciously descoped with the owner and the enduring design documentation reflects the resulting system. Do not delete the original design notes, issue history or decision records when removing this checklist.

**Reconstructed:** 14 December 2026  
**Current implementation vehicle:** frontend draft PR #24, branch test/memory-policy-regression-baseline  
**Companion backend work:** backend draft PR #10  
**Live delivery ledger:** https://github.com/AIGsniperYt/neuronet/issues/27 — exhaustive atomic checklist, updated as work is completed.  
**Safety boundary:** no merge, deployment, force-push, rebase or change to main without explicit owner approval.
**Previous verified foundation code head:** `adae5716c5952d9894abf658b5b3ecad0e3bc50a` (16 December 2026). Frontend workflow #49837853074 passed (**1,057 assertions, 0 failures**) and Qt workflow #49837852903 passed Ubuntu 24.04 and 26.04 package builds.
**Latest verified operational priority code/test head:** `a2c5e4fbcb9d3ca914e8a3b7a55f52216b26a649`. Frontend workflow #49868631652 passed with **1,063 assertions, 0 failures**, including integrated mixed-session priority scenarios, IndexedDB recovery/cross-tab checks and real-browser account/Scheduler/Learning Targets acceptance. Qt workflow #49868631374 passed Ubuntu 24.04 and 26.04 package builds on the same head.
The shared target/action resolver controls mixed-session candidate order on this draft branch. Candidate-specific priority signals apply only to matching actions; multi-target candidates are scheduled once using their strongest matching decision; allocator tie-breaks preserve the resolver's order; and unlinked candidates keep native ordering when shared priority and fit tie. The initial weights remain provisional and broader scope/breadth/deadline/prerequisite/capacity validation remains open.

**Latest verified daily workload allocation code/test head:** `7518bbc3be1c8d5edf18ca85e3e81a37c1a3c4e0`. Frontend workflow #848 / run `49875088481` passed **1,070 assertions, 0 failures**; Qt workflow #625 / run `49875088592` passed Ubuntu 24.04 and 26.04. The micro-session allocator now places explicitly essential and carried-forward obligations before discretionary candidates while preserving the existing shared priority order within each tier. An integrated mixed-planner regression confirms an unfinished obligation is not displaced by a higher-scoring optional item when the day's budget is constrained. This does not yet classify all important or deadline-sensitive work as essential; that classifier, capacity uncertainty, diminishing-return/recovery simulations and longitudinal validation remain open. The slice does not change live Memory SRS or canonical source records.

**Latest workload-band selection code/test head:** `03f442a2338d06d8703829ae064fbecca06021db`. Frontend workflow #939 / run `49911000755` passed **1,180 assertions, 0 failures**, including the new five-case `dailyWorkloadSelectionPolicy` suite, Task checklist model 14/14, Task effort policy 12/12, IndexedDB recovery/cross-tab, and both authenticated browser acceptance flows. Qt workflow #716 / run `49911000717` passed Debian packages on Ubuntu 24.04 and 26.04. Scheduler now shows the essential floor, recommended target, optional stretch and hard availability as distinct bands. A default-off checkbox records a learner's explicit request for stretch; the mixed planner selects the extra budget only when the workload envelope reports it available. Tests prove opt-in cannot bypass low-readiness, useful-demand, efficiency, hard-availability or history gates. No capacity formula, live SRS or canonical Todo/learning records were changed by this slice.

**Latest Todo-importance/source-projection code/test head:** `ad58f579403f799933653b12744b9a91498a0e25`. Frontend workflow #950 / run `49912485474` passed **1,191 assertions, 0 failures**, including Task effort policy 14/14, Scheduler source-adapter tests 8/8, daily workload selection 5/5, IndexedDB recovery/cross-tab and both authenticated browser acceptance flows. Qt workflow #727 / run `49912485406` passed Ubuntu 24.04 and 26.04 package builds. Todo now stores optional learner-declared importance 1–5, with missing/invalid values remaining unknown; date urgency remains the primary triage order and importance only breaks equal-urgency ties. Scheduler source-adapter v2 projects this value plus declared/unknown provenance but remains non-operative for Scheduler priority or essential classification. No deadline time, task duration or hard calendar block is inferred.

**Latest Todo essential-workload bridge code/test head:** `e29be3279174a3ba90554081779ab578c18ba9ac`. Frontend workflow #964 / run `49914434052` passed **1,197 assertions, 0 failures**; Todo essential workload 6/6, essential-work classifier 17/17, mixed-session planner 21/21, daily workload selection 5/5, Scheduler source adapter 8/8, IndexedDB recovery/cross-tab and both authenticated browser acceptance flows. Qt workflow #741 / run `49914434422` passed Ubuntu 24.04 and 26.04 package builds. High-importance Todo tasks (4–5) with valid canonical due dates today/overdue now pass into the shared essential classifier as unestimated obligations. They appear in Scheduler's unestimated section with title, date, importance and rationale; no duration is fabricated and Todo never enters the Memory/Exam micro-session allocator or learning-session outcome machinery. The planner stores the Todo workload policy version and candidate IDs when a learning-session plan is persisted. This does not yet allocate Todo work into a separate actionable task lane.

**Latest Scheduler Todo finish-suggestion code/test head:** `e07b13aca783004ebf3188f84f39984dec62679c`. Frontend workflow #977 / run `49916061440` passed **1,202 assertions, 0 failures**; Scheduler Todo finish policy 5/5 alongside Task effort 14/14 and Todo essential workload 6/6. Qt workflow #754 / run `49916061296` passed Ubuntu 24.04 and 26.04 package builds. Scheduler now shows a separate Todo small-finish suggestion section after planned learning sessions, powered by the existing confirmed child-effort estimator. It restricts suggestion targets to the current Scheduler source scope while preserving the full canonical Task store as the estimator's history pool. Suggestions require one or two remaining children with reliable estimates for all of them; sequentially consume only residual selected-workload budget, at most two suggestions, and are withheld while unestimated urgent/high-importance Todo essentials remain. They do not enter Memory/Exam sessions, do not create fixed time slots and never mutate completion. Explicit learner defer/dismiss controls and cross-day anti-loop fairness remain open.

**Agent test-packet status (16 December 2026):** all four independent test-only packets #32–#35 were returned through PRs #36–#39 and reviewed. Their branches were 90 commits behind the active feature branch, so the test-only diffs were integrated manually rather than force-merging stale branch histories: checklist IndexedDB/outbox coverage, checklist browser timing acceptance, 17 daily-workload scenarios, and expanded reactivation obligation matrices. The current reactivation suite also has a direct regression for a resolved trigger embedded in an otherwise active profile. The checklist browser test is now wired into frontend CI. Integrated-head verification remains pending; do not close the issues or count these as verified until the current PR head's tests pass.
**Live task tracking:** issue #27 is the exhaustive atomic delivery checklist. Completed checkboxes are preserved by convention; new discoveries are added at their dependency point and marked `[ADDED date]`. Update it alongside code, tests and the handoff.

**Previously verified Scheduler/exam implementation code head:** `c818084b1c1cab67b002bbd56eecbedb0cd1e31b` (15 December 2026). Frontend workflow #49600198628 passed syntax, zero-dependency model/schema suites, IndexedDB recovery/cross-tab tests and real-browser account/Scheduler acceptance. Qt workflow #49600198607 passed Ubuntu 24.04 and 26.04 package builds.
**Shared learning-target implementation:** frontend branch now contains the pure target/link contract, explicit mapping candidates, account-owned IndexedDB stores/CRUD, backup/import, sync outbox integration, paired Worker allowlist, source-native evidence projection and a user-facing Learning Targets tool for target creation, archive/reactivation, explicit whole-question/part/Memory mappings, unlinking and evidence inspection. DB_VERSION is 24; backup SCHEMA_VERSION is 15. Browser acceptance proves Memory retrieval and exam application evidence appear separately and target deletion preserves canonical content and attempts.
**PR state:** frontend PR #24 remains open/draft on `test/memory-policy-regression-baseline`, based on unchanged `main` `1f29e5b8616377085b3c3aa9dc0d9f29f3b86877`. Backend PR #10 remains open/draft on `feat/exam-question-sync-collections`; backend workflow #49654400697 passed on head `ef0d75542dcd3934613abf1c5e908974d32b62c7`. Neither PR is merged or deployed. The deployed main sync contract has eleven eligible collections; the intended paired release has sixteen by adding `examQuestions`, `examQuestionAttempts`, `learningSessions`, `learningTargets` and `learningTargetLinks`. Live remote round-trip remains unverified.
**Latest implementation update:** question attempts now invite confidence alongside marks without treating them as alternatives. An untouched confidence field stays unknown rather than silently recording Moderate. Durable documentation records the exam-first author intent, shared learning-target destination, daily essential/recommended/stretch envelope, micro-session distribution, custom assessment direction, deterministic policy approach and NeuroNet benchmarking.

**Five active workstreams — the remaining engineering fronts for bringing the original algorithmic vision into the product:**
1. **Knowledge lifecycle and reactivation:** the deterministic diagnostic lifecycle now produces source-/dimension-/practice-matched obligations; obligation identity and provenance persist through session completion/stop, requeue into later Scheduler work and retire only when the same trigger clears. The current condition tests cover core source-specific cases; broader multi-target/version/history matrices, validated thresholds, external-signal authoring and skill/part-level diagnosis remain.
2. **Rolling-horizon Scheduler:** Step A source adapters and Step B native timezone-aware availability/fixed-event contracts are implemented. Step C now independently rebuilds future-day Memory/Exam candidates and daily workload envelopes using the existing shared priority/selection policies, excludes earlier horizon assignments, places complete sessions into confirmed free windows and persists detached revision manifests on saved LearningSessions. The manifest records per-date source/candidate/workload/availability/slot/deferral/policy provenance and is append-only. Still open: durable revisions for plans with no saved LearningSession anchor, cross-revision reservation/atomicity, automatic evidence/constraint-triggered replanning, trusted assessment dates and typed prerequisites. Todo/Commitments remain date-level unless they supply authored time/duration; Timer and Mindmap remain advisory.
3. **Exam practice and shared targets:** canonical questions, attempts, marks/confidence and Learning Targets mappings are implemented. The shared target/action resolver now controls mixed-session order on the draft feature branch, with explicit candidate-level factor scoping and deterministic best-match handling for multi-target items. Its weights are provisional; broader coverage/priority simulations, longer histories, custom assessment manifests, external/full-paper attempts and isolated question-part repair remain.
4. **Retention validation:** an experimental predictor/calibration loop is integrated but does not change live SRS; baseline/alternative-model comparison and longitudinal validation remain.
5. **Cloud integration and release:** frontend PR #24 and backend PR #10 carry the paired seventeen-collection contract; both remain drafts and live cross-device acceptance is outstanding.

**Overall objective:** turn the original sophisticated, deterministic, explainable learning-system theory into a coherent, working and empirically evaluated NeuroNet algorithm. The five workstreams are the route to that objective, not separate product destinations. Keep runtime decisions deterministic and inspectable, tune meaningful parameters through bounded simulations and evidence, and reserve structural model changes for deliberate, versioned design work.
**Foundation chapter disposition:** the exam-evidence + Scheduler v1 foundation, shared targets, first lifecycle-obligation bridge and Step A read-only cross-tool source snapshot are verified. The preliminary daily envelope now has essential-first packing for explicitly labelled essential and carried-forward work. Full essential classification, complete workload inputs/uncertainty, diminishing-return and recovery simulation, the full rolling planner, validated unified priority, validated retention, benchmark/evaluation workbench and full vision remain unfinished.
**Release gate:** not complete. Neither PR is merged/deployed, and the new collections have not completed a live cross-device cloud round-trip. Merge/deployment and remote acceptance remain permission-gated; do not perform them without explicit owner approval.

---

---

## Documentation quality rule

The temporary roadmap and all enduring developer documents must explain complex behaviour clearly without simplifying away the real logic. Follow **“How developer documentation should explain NeuroNet”** in `LEARNING-ALLOCATION-ARCHITECTURE.md`. In particular, each major policy update must record in plain language: its purpose, inputs, step-by-step rules, outputs, one concrete example, assumptions, what it deliberately does not infer, test evidence and implementation status. Define technical terms when first used; explain every weight, threshold and unit; mark provisional values as provisional. A reader should be able to explain the decision back without needing to decode a paragraph full of jargon.

# 0. What we are actually building

NeuroNet is an explainable adaptive learning system and external memory. It is not merely a flashcard scheduler, a question bank, a calendar, a timer or a dashboard.

The system should help a learner progress from encountering information to understanding it, independently retrieving it, applying it, retaining it and transferring it to unfamiliar contexts. It must allocate limited time and cognitive capacity sensibly while preserving learner control.

**Exam performance is a first-class objective from the beginning.** Factual recall is important, but is not enough. NeuroNet must also support application, calculations, interpretation, explanation, analysis, evaluation, multi-part questions, mixed-topic practice and eventually full-paper practice.

**The objective is to bring the original sophisticated learning-system theory into the real product.** The work is not complete when isolated features exist; they must form one coherent algorithm that interprets evidence, chooses useful practice, allocates a sustainable workload, learns from outcomes and can be evaluated. The five active workstreams are implementation fronts for this single objective.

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

The owner has accepted these high-level meanings and the principle that knowledge can move backwards and forwards rather than pass through permanent one-way stages.

- **Acquisition:** the learner has not yet demonstrated sufficient understanding or independent retrieval. Support first learning, explanation, reconstruction and early practice.
- **Consolidation:** meaningful independent success has begun, but reliability is not yet sufficiently established. Strengthen it through frequent, varied retrieval and application.
- **Maintenance:** repeated independent success across time provides evidence of established knowledge. Continue appropriately spaced checks and monitor retention.
- **Reactivation:** a temporary intervention for diagnosis, repair or reassessment. Once addressed, the target returns to consolidation or maintenance as evidence warrants; previous history is preserved.

A target may move from maintenance back into reactivation after an observed retrieval problem, predicted retention risk, a newly weak prerequisite, a consequential new relationship, or discovery that an earlier explanation was incomplete. New knowledge can change what an older item means or how important it is to revisit.

Candidate triggers should be explicit and explainable:
- **Observed deterioration:** meaningful partial/failed retrieval or a pattern of weaker comparable outcomes.
- **Predicted risk:** a calibrated estimate says a useful review is approaching; experimental retention forecasts must not yet alter live SRS.
- **Prerequisite dependency:** a prerequisite weakness threatens dependent knowledge or application.
- **Knowledge/relationship change:** new information or a corrected relationship materially changes an earlier explanation or its use.
- **Reassessment need:** uncertainty or conflicting evidence means the system should check what is actually understood.

A mere association or newly added tag is not enough. Create a review candidate only when the relationship is consequential, retain the reason/source, and avoid duplicate obligations. Detailed conditions, priorities and thresholds still need deterministic scenario matrices and tests.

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
- [x] Verify frontend CI and Qt package workflows on PR #24 implementation code head `c818084b1c1cab67b002bbd56eecbedb0cd1e31b` (workflow #49600198628 passed model/schema, IndexedDB recovery/cross-tab and real-browser acceptance; Qt workflow #49600198607 passed Ubuntu 24.04 and 26.04).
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

**Current status:** the in-app forecast/evaluation/calibration loop is integrated into Scheduler first-pass events and deterministic replay. It is still experimental and cannot change live SRS. The latest integrated head `adae5716c5952d9894abf658b5b3ecad0e3bc50a` passed frontend workflow #49837853074 (1,057 assertions, zero failures) and Qt workflow #49837852903 (Ubuntu 24.04 and 26.04). Model-fitting tests assert that exact target and pooled observation IDs survive normalisation and appear in the forecast provenance. Assumptions remain experimental: constant exponential hazard; learner-reported confident retrieval as the target; `easy → 1.0`, `kinda → 0.5` with weight 0.5, `didnt_know → 0.0`; same-kind/same-subject/same-action pooling where provenance exists; and a one-hour timing-comparability window. Timing- or context-mismatched evidence is retained but excluded from calibration. The model is not validated and has no effect on live SRS.

**Exit:** a validated, explainable retention predictor and calibration loop, integrated behind controlled rollout only after evidence supports it.

## Phase 3 — formalise the learning lifecycle and mastery evidence

- [x] Agree the high-level meaning of acquisition, consolidation, maintenance and temporary reactivation; phases are revisitable, not permanent one-way stages.
- [x] Define provisional operational evidence thresholds: Memory independent retrieval uses an easy grade; independent exam success requires an unseen marked result at/above 0.75; maintenance requires three distinct successful sessions spanning at least 48 hours. These are configurable and not empirically validated.
- [ ] Reconcile question-level provisional/repeatably-secure labels with the target-level per-dimension phase; avoid declaring a whole topic mastered from one question.
- [x] Agree that new information or a consequential relationship/content correction can create a reasoned reactivation candidate.
- [x] Implement a deterministic diagnostic reactivation matrix for later weaker outcomes after prior success, explicit weak-prerequisite signals, validated retention-risk signals, consequential content changes and learner-requested reassessment. Unvalidated retention estimates and generic tag changes are rejected.
- [x] Keep reactivation as a temporary overlay with reason/evidence references and the underlying return phase intact; a later successful outcome can clear an observed-deterioration signal.
- [x] Convert observed lifecycle triggers into stable obligations matched to confirmed practice links, source, dimension and exact question part/version where applicable.
- [x] Persist reactivation trigger IDs and provenance through session first-pass completion or stopping; retain complete trigger history in the existing `learningSessions` records.
- [x] Deduplicate obligations deterministically and retire them only when the same lifecycle trigger is no longer present in the current source-evidence projection.
- [ ] Expand the lifecycle/obligation condition matrix across multiple targets, dimensions, mixed sources, content-version changes, external signals and longer learner histories.
- [x] Build a deterministic, read-only lifecycle assessment from canonical target evidence; report acquisition, consolidation and maintenance separately for each mapped dimension, with the overall target taking the least advanced mapped stage.
- [x] Preserve marks/parts/skills separately from Memory grades; the shared learning layer must interpret them together without erasing source meanings.
- [ ] Separate unique coverage, attempt totals, maintenance activity, mastery evidence and transfer in summaries.

**Exit:** state transitions have precise meanings and are tested against difficult edge cases.

**Current lifecycle implementation:** `src/tools/learningTargetLifecyclePolicy.js` remains a pure, read-only assessment of canonical evidence. Its observed-deterioration triggers feed `src/tools/learningTargetObligationPolicy.js`, which creates deterministic, source-/dimension-/practice-matched obligations. Scheduler adds those Memory or exam actions to candidate eligibility, stores trigger/evidence provenance in the existing `learningSessions` history, and retires an obligation only when its exact trigger is no longer active. This affects eligibility through the existing future-obligation path; it does not replace live cross-activity ranking or change Memory SRS. The configurable defaults (0.75 exam score ratio; three successful sessions over at least 48 hours) remain provisional. The pure policy suites cover distinct sessions, same-session duplicates, part marks, unknown data, source-specific deterioration, temporary reactivation and signal validation.

## Phase 4 — develop cognitive capacity and workload regulation

- [x] [ADDED 2026-12-16] Enforce the essential tier at the micro-session packing boundary: explicitly essential and carried-forward obligations are allocated before discretionary candidates, while shared priority/tie-break order is preserved within each tier. Verified on implementation/test head `7518bbc3be1c8d5edf18ca85e3e81a37c1a3c4e0`: frontend workflow #848 passed 1,070 assertions with 0 failures, including a direct allocator case and an integrated mixed-planner scenario; Qt workflow #625 passed Ubuntu 24.04 and 26.04.
- [x] [ADDED 2026-12-16] Make optional stretch a genuine learner-controlled workload tier: recommended remains the default, explicit opt-in is required, and the mixed planner honours it only when history, readiness, useful demand, diminishing-efficiency and hard-availability gates pass. Verified at app/test head `03f442a2338d06d8703829ae064fbecca06021db` by frontend workflow #939 (1,180 assertions, 0 failures; 5 workload-selection cases) and Qt workflow #716 (Ubuntu 24.04/26.04).
- [x] Separate hard available time from soft productive-capacity estimates in the current Scheduler budget.
- [x] Connect historical daily Memory/Exam answer-phase observations to the provisional soft capacity anchor after four observed days; preserve review/marking dwell separately.
- [ ] Validate answer-phase duration as a capacity proxy against real learner workload and compare alternative definitions.
- [x] Agree that daily workload and small sessions are complementary: a day has an overall workload envelope distributed into finite concentrated sessions.
- [x] Agree the three workload bands: essential floor, recommended target and optional stretch; free time is not automatically an obligation to study.
- [ ] Design and simulate the daily envelope formula, including diminishing returns, feasibility conflicts, uncertainty and opportunity cost.
- [ ] Develop gradual stretch and bounded adaptation without freezing the learner at historical capacity.
- [x] Keep recovery separate from session boundaries; current breaks are optional recommendations with learner override, but defaults remain unvalidated.
- [ ] Evaluate overload, underload, boom/bust, irregular availability, deadlines and sustained improvement scenarios.
- [ ] Avoid complex global growth prediction until longitudinal evidence warrants it.

**Exit:** capacity/workload policy can recommend a worthwhile day and distribute it sustainably while respecting learner control.

## Phase 5 — unified priority resolution and shared learning targets

- [x] Define a common mixed-activity candidate shape while retaining activity-specific evidence and meaning.
- [x] Bring due Memory candidates, scoped exam-question coverage/weakness candidates and unresolved future obligations into later plans; preserve source rationale and deduplicate targets.
- [x] Establish the product requirement: one shared learning objective across practice formats; exam questions are the default format, while Memory prompts provide supporting practice.
- [x] Define stable learning-target records, canonical practice references, explicit many-to-many links, part/version-aware question references, native evidence adapters and deterministic lookup.
- [x] Add read-only mapping candidates from explicit exam question/part topic and skill IDs, plus Memory subject/deck/tag/graph context. All remain unconfirmed; no target is auto-created and no association is inferred.
- [x] Persist confirmed targets and practice links in account-owned IndexedDB stores; add indexes, CRUD, reference validation, atomic target/link deletion, backup replacement, JSON export/import, workspace isolation and sync outbox operations. Database schema is DB_VERSION 24 / export SCHEMA_VERSION 16.
- [x] Add paired Worker allowlist support for `learningTargets` and `learningTargetLinks` in backend draft PR #10, taking the intended coordinated release to seventeen collections; live cloud acceptance remains outstanding.
- [x] Build the user-facing Learning Targets tool to create/archive targets and explicitly link canonical Memory items or whole exam questions/question parts; metadata remains a clue, not an automatic association.
- [x] Build an on-demand, read-only target evidence projection with dimension-specific observations and native Memory/exam semantics; question-level and part-level marks remain separate, confidence/timing/provenance are retained, and null dimensions remain unassigned.
- [x] Connect the source-native target evidence projection to the versioned target/action resolver; initially run it in diagnostic mode and save factor explanations, evidence signals, recommended action and alternatives. The diagnostic-only mode was superseded by the operational ordering slice described below.
- [x] Feed the per-dimension lifecycle assessment into action fit and Scheduler candidate eligibility through the obligation policy. Acquisition and consolidation guide practice fit; a source/dimension-matched reactivation creates only the relevant action. The lifecycle profile remains a diagnostic assessment; its exact obligation is attached to the matching action and handled by shared priority.
- [ ] Expand validation across a broader condition matrix, topic breadth, scope, capacity changes, deadlines, long learner histories and simpler baselines before treating the weights as calibrated or releasing the new priority policy.
- [x] Turn observed diagnostic reactivation into deduplicated Scheduler obligations with reason, source evidence, matched action, trigger ID and retirement when that trigger clears; keep the underlying lifecycle phase/history intact. The obligation policy does not add a duplicate evidence store or alter source-native attempts.
- [ ] Respect taught/covered scope and explicit learner scope.
- [ ] Balance breadth of coverage against retention security and application quality.
- [ ] Account for importance, forgetting risk, weakness, urgency, deadlines, prerequisites and capacity.
- [ ] Stratify topic coverage so large topics do not monopolise selection.
- [x] Preserve source selection rationale, native scores, cross-activity percentile, provisional exam adjustment and explicit unknown/unestimated states as transitional diagnostics.
- [x] Retain factor-level Memory and exam score decompositions, state/configuration snapshots, evidence references, content versions and cross-activity adjustments through saved session manifests.
- [x] Make shared target/action priority the primary mixed-candidate ordering on the draft feature branch. Keep the old activity-native ranking as a tie-breaker and explicit fallback for unmapped/no-target cases; the old provisional exam bonus no longer overrides a mapped target/action decision. This branch integration is not yet merged, deployed or validated as a calibrated production policy.
- [x] Add deterministic priority decision tests and a scenario/weight-sensitivity simulation, including an explained example where the old exam bonus and target-aware repair choice disagree.
- [ ] Expand the simulations to cover topic breadth, prerequisites, explicit taught/covered scope, changing capacity, deadlines and longer learner histories; compare with simpler baselines before trusting weights.

**Exit:** one coherent, deterministic resolver can explain which learning target deserves attention, which practice action fits it, and why, without dictating a time slot.


**Execution order for this phase (scope locked 15 December 2026):**
1. [x] Pure target/link contract, native evidence-reference adapters and deterministic tests; no database migration.
2. [x] Read-only Memory and exam mapping candidates; candidates remain explicitly unconfirmed.
3. [x] Persist confirmed targets/links with account isolation, backup/restore and sync outbox support; backend Worker allowlist added in paired draft PR #10. Live cloud round-trip still awaits the paired release.
4. [x] Build the user-facing Learning Targets tool and browser acceptance for explicit confirmed mappings; prove target deletion preserves canonical items and attempts.
5. [x] Build on-demand source-specific target evidence projection; preserve native observations and do not persist duplicate derived history.
6. [x] Implement the first target/action priority resolver and connect it to Scheduler as a diagnostic shadow policy; this was the initial integration state and has since been superseded by operational branch ordering.
7. [x] Add scoped repair rules, action-availability checks, whole-question/part matching, explainable weights and thresholds, deterministic factor tests and a scenario/weight-sensitivity simulation.
8. [x] Connect diagnostic lifecycle stages and matching reactivation reasons to target action fit and preserve those explanations in the Scheduler's saved decision snapshot.
9. [x] Convert observed deterioration into stable, source-/dimension-/practice-specific obligations; make their Memory/exam actions eligible in the mixed plan; preserve trigger provenance through session completion/stop; retire on exact trigger clearance.
10. [ ] Expand scope, breadth, importance, prerequisites, retention risk and capacity factors; compare against the current policy and simpler baselines.
11. [ ] Validate the new policy on longer learner histories and decide—only from evidence—when it can replace the current live ranking.

**Delivery boundary:** target model, persistence, mapping UI, source-native evidence projection, lifecycle-to-reactivation obligations and the first operational shared-priority ordering slice are implemented on the feature branch. The shared resolver now controls mixed-session candidate order where explicit target mappings exist; unmapped candidates remain eligible through explicit selection/obligation/due signals and the existing activity-native fallback. The candidate allocator preserves the resolver's tie-break order. The workload envelope still controls the daily limit/session packing; this priority slice does not change its formula, live Memory SRS or canonical source records. The priority weights are provisional and broad policy evaluation remains open before release. Part/version provenance is retained, but isolated part-level execution is still open. The full rolling-horizon Scheduler, broader capacity/diminishing-return logic, retention validation and integrated evaluation remain unfinished. Avoid generated questions, semantic mark-scheme diagnosis and broad analytics as distractions. Reuse canonical stores and existing evidence. Do not infer target links from tags or generic graph edges.

## Phase 6 — build the dedicated rolling-horizon Scheduler

- [x] Implement Scheduler as a separate first-party tool, not Today/Launchpad; it exists on PR #24's feature branch, not deployed main.
- [x] Add read-only source projections for Todo tasks/date-only deadlines and recurring commitments, aggregate Timer workload observations, and undirected Mindmap associations; preserve canonical ownership and explicitly avoid invented time blocks or inferred prerequisites.
- [x] [ADDED 2026-12-16] Extend Scheduler source-adapter v2 to project explicit Todo importance and learner-declared/unknown provenance while retaining non-operative read-only status and date-only urgency semantics.
- [x] [ADDED 2026-12-16] Project high-importance open Todo tasks with valid due dates today/overdue into the essential-work classifier as duration-unknown obligations, reusing the shared high-importance threshold.
- [x] [ADDED 2026-12-16] Keep Todo obligations outside the Memory/Exam timed allocator and session-outcome lifecycle; render them separately as unestimated work and retain Todo policy version/candidate IDs in planning provenance.
- [x] [ADDED 2026-12-16] Add a separate Scheduler Todo finish-suggestion lane reusing reliable child-effort estimates; only 1–2 remaining children with trustworthy estimates for every remaining child qualify. Target IDs are restricted to current Scheduler scope while the full canonical Task history remains available as estimate evidence.
- [x] [ADDED 2026-12-16] Bound Todo suggestions sequentially by residual selected workload after planned learning sessions, cap at two, and withhold discretionary finishes while any urgent high-importance Todo obligation remains unestimated; do not create timed session items or mutate Task completion.
- [x] [ADDED 2026-12-16] Feed open recurring commitment occurrences due today into the shared essential-work classifier as unestimated obligations; completed and explicitly skipped occurrences are cleared, and future dates do not enter today's essential floor.
- [x] [ADDED 2026-12-16] Expand canonical recurrence occurrences over an explicit seven-local-day horizon and surface future scheduled commitments as a separate date-only preview; preserve daily/weekly cadence, subject scope and completion state, without backfilling missed historical dates or inferring times/durations.
- [x] [ADDED 2026-12-16] Persist the commitment workload policy version, due occurrence IDs, completed/skipped counts and bounded upcoming occurrence/date context in Scheduler planning provenance, without duplicating or mutating canonical Commitments records.
- [x] [ADDED 2026-12-16] Withhold discretionary Todo small-finish suggestions while any open due-today commitment remains an unestimated essential obligation; keep commitment occurrences outside Memory/Exam session items.
- [x] [ADDED 2026-12-16] Define and integrate the initial learner-authored timezone-aware availability contract: recurring weekly permitted windows and learner-entered/confirmed one-off fixed events, explicit overlap/DST handling and fail-closed unknowns; preserve profile ownership.
- [ ] Extend source contracts to assessment dates/deadlines and typed/directed prerequisites; keep canonical ownership in the source tools.
- [ ] Distinguish fixed/confirmed events from recommendations, estimates and provisional forecasts.
- [x] Allocate current mixed-priority candidates into small finite sessions under a self-reported hard clock-time ceiling and soft session targets.
- [x] Display the essential floor, recommended target, optional stretch and hard availability separately in Scheduler; persist the learner's opt-in and only select stretch when the workload policy offers it.
- [x] Agree that the full planner must produce both a daily workload envelope (essential floor, recommended target, optional stretch) and multiple small sessions that deliver it.
- [ ] Design a rolling horizon (initial recommendation: seven days), with the next day most actionable and later plans progressively more provisional.
- [ ] Add full-day manifests and replan when completed work, meaningful new evidence, interruptions, availability, fixed events, deadlines or user overrides materially change the plan.
- [ ] Model diminishing returns and sustainable capacity; do not fill all free time or equate availability with cognitive capacity.
- [ ] Explain why an activity is recommended and how timing, scope, urgency, prerequisites, workload and uncertainty shaped placement.
- [ ] Keep Scheduler a coordinator; do not turn it into a duplicate task manager, Memory queue or question bank.

**Step A source-adapter checkpoint (16 December 2026):** `src/tools/schedulerSourceAdapter.js` v2 and `tests/schedulerSourceAdapter.mjs` project date-only Todo signals plus explicit importance/provenance, bounded recurring commitment occurrences, secondary daily Timer aggregates and untyped undirected Mindmap associations. `src/tools/schedulerTool.js` reads canonical stores and persists compact provenance. Todo signals have one narrow essential-work effect: `src/tools/todoEssentialWorkloadPolicy.js` selects only open tasks with learner-declared importance 4–5 and valid due dates today/overdue, then `src/tools/mixedLearningSessionPolicy.js` sends them through the shared essential classifier as duration-unknown obligations. Recurring commitments now have a second narrow effect: open occurrences due today become unestimated essential obligations; completed/skipped occurrences are counted as cleared, and future scheduled occurrences remain a seven-day date-only preview. Both sources remain outside Memory/Exam session actions and timed placement. Timer and Mindmap remain advisory only; no fixed blocks, typed prerequisites or rolling replanning are implemented. The commitment policy's explicit horizon and saved occurrence provenance are covered by the new tests. See the verified recurring-commitment checkpoint below and `docs/SCHEDULER-ROLLING-HORIZON-DESIGN.md`.

**Latest recurring-commitment workload code/test head:** `7e3557cf3c36c67fabfe35028404d2da8db2c582`. Frontend workflow #1021 / run [49924274239](https://github.com/AIGsniperYt/neuronet/actions/runs/49924274239) passed **1,223 assertions, 0 failures**, including commitment workload policy 7/7, Scheduler Todo finish policy 10/10 and mixed-session planner 22/22. IndexedDB recovery/cross-tab passed **73/73**, both authenticated browser acceptance flows passed, and Qt workflow #798 / run [49924274236](https://github.com/AIGsniperYt/neuronet/actions/runs/49924274236) passed package builds on Ubuntu 24.04 and 26.04. The delivery ledger is 204/509 (40.1%).

**Todo finish-suggestion checkpoint (16 December 2026):** `src/tools/schedulerTodoFinishPolicy.js` reuses `recommendTaskChecklistFinishes()` to offer up to two small finishes only when all remaining children have stable confirmed/adjusted cohort estimates. The Scheduler provides full Task history to the estimator but filters target IDs by the active source snapshot, then sequentially consumes residual budget after learning sessions. Suggestions are withheld while urgent high-importance Todo essentials remain unestimated. They stay out of LearningSession records/outcomes, do not create calendar blocks and do not alter Task state. Verified on `e07b13aca783004ebf3188f84f39984dec62679c`: frontend workflow #977 passed 1,202 assertions with zero failures, including Scheduler Todo finish policy 5/5; Qt #754 passed Ubuntu 24.04 and 26.04. Explicit defer/dismiss, durable suggestion outcomes and cross-day fairness remain.

### 2026-12-16 — recurring commitment workload bridge (verified)

The Scheduler requests a seven-local-day occurrence projection from the canonical Commitments store. Only open occurrences due today enter the shared essential-work classifier as unestimated essentials. Completed and skipped occurrences are cleared and counted separately. Future scheduled dates appear in a distinct date-only preview and do not affect today's floor. The recurrence projector does not backfill past missed dates.

The current commitment source has no authored time-of-day or duration. Accordingly, commitments add no invented minutes, never become fixed intervals or hard blocks, and never enter Memory/Exam learning sessions. The Scheduler saves the commitment workload policy version, due occurrence IDs, completed/skipped counts and a bounded list of future occurrence IDs/dates in its planning context. Canonical commitments remain owned by Commitments. Discretionary Todo small-finish suggestions are held while any due-today commitment remains an unestimated essential obligation.

Verification on application/test head `7e3557cf3c36c67fabfe35028404d2da8db2c582`: frontend #1021 passed 1,223 assertions with zero failures, commitment workload 7/7, Todo finish gate 10/10 and mixed planner 22/22; IndexedDB 73/73 and both authenticated browser acceptance flows passed. Qt #798 passed Ubuntu 24.04 and 26.04 packages.

The native fixed-event/availability contract and finite carry-over placement are now implemented: sessions already selected by today's daily workload planner may move into later explicitly available days, under a provisional per-day cap based on today's selected workload. This is not a future-day workload planner; no new candidates are selected and each future day's envelope is not recomputed. There is still no immutable full-day manifest or revision/replanning engine.

**Exit:** Scheduler coordinates a useful, explainable and continuously revisable daily workload and rolling plan using the existing tools.

## Phase 6.1 — Scheduler v1 integration checkpoint

**Initial Scheduler v1 implementation and acceptance were verified on code head `c818084b1c1cab67b002bbd56eecbedb0cd1e31b`.** The later integrated head `adae5716c5952d9894abf658b5b3ecad0e3bc50a` was revalidated by frontend workflow #49837853074 (1,057 assertions, zero failures) and Qt workflow #49837852903 (Ubuntu 24.04 and 26.04). The draft PR is intentionally unmerged.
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
- [x] Carry active reactivation obligations into saved session manifests and future-obligation history, including source evidence references, target/dimension, trigger identity and question part/version where applicable.
- [x] Make session retention idempotent across first-pass recording, failed bounded repair and stopping; the same target/trigger/practice obligation is stored once, while distinct triggers remain distinct.
- [x] Recompute lifecycle state from canonical evidence on later planning passes and retire only the matching reactivation trigger; preserve satisfied history instead of rewriting the original session.
- [x] Preserve subject/selected exam scope, planning constraints and session manifests with stable item references.
- [x] Launch the exact Memory card, Memory analysis item or exam question in its owning tool and correlate its evidence by session ID/target ID.
- [x] Persist in-flight progress across page reloads/tool transitions.
- [x] Run a shuffled repair sweep for incorrect, partial and meaningfully uncertain work; exam partial marks require an explicit repair decision rather than repeating the whole question automatically.
- [x] Bound retries; unresolved work becomes a persisted future obligation.
- [x] Feed unresolved obligations from prior sessions back into later plans, deduplicate by target, respect selected scope, and retire only after later strong activity-specific evidence.
- [ ] Diagnose/retry question parts or skills where explicit evidence supports it instead of repeating whole questions indiscriminately.
- [ ] Build custom tests from existing canonical question records, selected by paper/year, tags, topic/specification, skills, weaknesses, priorities or today's recommended coverage; preserve question IDs, content versions, order, marks and provenance.
- [ ] Support in-app attempts and printed/external attempts recorded later; keep retrospective/unknown dates, timings, confidence and missing part marks honest.
- [ ] Support standalone full-paper attempts as assessment containers that reference canonical questions rather than duplicating them.
- [ ] Keep answer time, confidence, awarded/available marks, marking dwell, feedback review and breaks as distinct signals.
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
- [x] Save the lifecycle-trigger-to-obligation policy version, obligation set, exclusions and candidate summary in the session's planning decision snapshot.
- [x] Agree a developer-level benchmark/evaluation loop for NeuroNet itself, distinct from learner progress.
- [ ] Build the full inspectable/exportable learner-level decision-trace and prediction history, including excluded candidate populations, policy replay and review findings.
- [ ] Create versioned deterministic scenario benchmarks and synthetic learner/workload populations; record policy version, inputs, outputs, metrics and decision traces.
- [ ] Compare policies on priority alignment, coverage, deadline feasibility, overload/underload, replanning churn/stability, forecast calibration and explanation fidelity; retain multiple metrics rather than one opaque score.
- [ ] Support reproducible parameter sweeps and policy comparisons before deliberate versioned adoption/reversion.
- [ ] Gate positive claims of improved learning effectiveness on durable learner evidence.

**Exit:** learner can inspect what the system believes, why it acted, and how the evidence supports or limits that belief.

## Phase 9 — integrated evaluation and progressive refinement

- [ ] Create synthetic learner trajectories: strong recall/weak application; weak recall/strong application; high/low confidence calibration; high marks/low confidence; low marks/high confidence; irregular availability; changing capacity; boom/bust; repeated repair failure; new consequential prerequisite links; upcoming assessments.
- [ ] Measure unique coverage, independent/durable retrieval, question outcomes, application/transfer, workload, deferrals, time estimation, calibration and replan stability.
- [ ] Compare the integrated resolver and rolling planner against simple/baseline policies and controlled ablations.
- [ ] Compare exponential retention forecasts with simple baselines and alternative survival models using time-ordered evidence; prevent future-data leakage.
- [ ] Detect harmful loops (over-repetition, neglected new work, unrealistic workload, confidence miscalibration, unnecessary repair, unstable replanning and prerequisite cascades).
- [ ] Revise factors/weights/thresholds only where evaluation identifies a real weakness; preserve before/after policy versions and scenario regressions.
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

- NeuroNet's objective is to turn the original sophisticated, deterministic and explainable learning-system theory into a coherent, working, empirically evaluated product.
- NeuroNet is fundamentally exam-practice and learning-performance software, not a flashcard app with exam questions bolted on. Exam questions are the default practice format; Memory prompts are supporting methods.
- One shared learning/knowledge model should connect targets, skills and multiple practice formats; source records and their evidence semantics remain canonical and distinct.
- Marks and learner-reported confidence are complementary signals, invited together where practical and stored separately; either may be unknown.
- Acquisition, consolidation, maintenance and temporary reactivation are revisitable phases. Reactivation can be triggered by forgetting, prerequisite weakness or consequential new understanding/relationships.
- Scheduler is a dedicated tool, distinct from Today. Priority resolution, time allocation and activity execution are separate responsibilities.
- The daily plan has an essential floor, recommended target and optional stretch, delivered through multiple small, concentrated, finite sessions.
- Availability and productive cognitive capacity are separate; more free time is not automatically a requirement to study more.
- Custom assessments should assemble existing canonical questions before considering generation; in-app, printed/external and full-paper attempts should be supported.
- Semantic mark-scheme diagnosis is difficult and is not a prerequisite; never infer a specific misconception from a total mark alone.
- Policies should be deterministic, inspectable, versioned and tuned through meaningful condition matrices, bounded parameter sweeps and observed evidence.
- Developer-level benchmarking of NeuroNet must be separate from learner progress.
- Repair is finite; unresolved work becomes a reasoned future obligation.
- Explainability/provenance and learner control are essential.
- Full local history remains; storage optimisation is deferred until measured.
- Do not change established Memory timing/SRS semantics accidentally.
- PR #24 and PR #10 remain drafts; do not merge or deploy without explicit approval.

## Starting policies, not validated truths

- One additional repair attempt as the default pure-policy starting point.
- Initial one-minute-per-mark cold question capture target.
- Initial scoring weights/thresholds in the question selector.
- Minimum spaced interval proposed for repeatably-secure question status.
- Any default session target/stretch/break threshold.

All must remain configurable or revisitable and be evaluated through simulation and evidence.

## Open design questions / items requiring deliberate work

These are not a new list replacing the five workstreams; they are the specific unresolved questions within them.

- **Lifecycle:** exact evidence thresholds for phase transitions; how to separate same-sitting repair from independent/delayed success; when weak prerequisites or new relationships justify reactivation; how a target returns to consolidation/maintenance after repair.
- **Rolling Scheduler:** exact horizon and replanning triggers; whole-day manifest shape; Todo/Calendar/Timer/Mindmap contracts; daily floor/target/stretch formula; diminishing-return and recovery model; whole-session ETA with uncertainty.
- **Exam practice:** canonical learning-target/question-part links; custom assessment manifest; paper/year/tag aggregation; external/printed attempt provenance; which explicit part/skill signals justify targeted repair.
- **Retention:** alternative survival curves, shrinkage/prior sensitivity, partial-retrieval interpretation, confidence context and timing window; validate only against time-ordered comparable observations before any live SRS influence.
- **Cloud release:** paired frontend/backend review, merge/deployment approval, live remote round-trip, two-profile isolation/conflict/recovery acceptance and rollback evidence.
- **Evaluation:** benchmark scenarios, baselines, metrics and policy replay so algorithm changes are measured rather than made for novelty.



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


### 2026-12-16 — version-1 operational priority integration matrix

The feature branch now has `tests/mixedLearningPriorityScenarioMatrix.mjs`, wired into the full `tests/run.mjs` harness. It exercises the real `buildMixedLearningSessionPlan()` path rather than testing the target resolver in isolation.

The first matrix combines several candidate-specific reasons in one plan and checks the resulting scheduled order and factor explanations: unfinished work (125), learner selection (100), due practice (55), an application-evidence gap (45) and an evidenced Memory retrieval repair (30). It also checks that a future-dated item does not receive the due contribution and that an unmapped candidate remains eligible without inventing a target link. A second same-candidate scenario compares the actual shared-target order with the pre-existing activity-native score retained in each decision trace; a real Memory retrieval failure correctly changes the order from the old exam-first baseline to Memory repair first.

This is an integration/regression gate for the currently implemented signals, not a validation of the weights or evidence that one ranking improves learning outcomes. The explicit scope, breadth, deadline, prerequisite, changing-capacity, long-history and wider ablation scenarios remain open until their input contracts are trustworthy.


**Verification completed 2026-12-16:** frontend workflow #843 (`49871827719`) passed on commit `a020ca55e5da9e2eefef0c87762786ec3d530736`, with **1,065 assertions passed, 0 failed**, including **2/2** new matrix scenarios, IndexedDB recovery/cross-tab tests and both authenticated real-browser acceptance steps. Qt package workflow #620 (`49871827711`) also passed on Ubuntu 24.04 and 26.04. This establishes the integration regression gate for the implemented signals; it is not evidence that the provisional weights are calibrated or improve real learning outcomes.


### 2026-12-16 — operational priority weight ablation

Added `tests/mixedLearningPriorityAblation.mjs` to the full test runner. The scenario holds both candidates, target links, action fits and source-native priorities constant, then changes only the learner-selection weight.

With the normal weight, the explicitly selected item ranks first despite having a much lower activity-native score. With that one weight set to zero, both shared scores tie and the actual plan returns to the activity-native baseline. The learner-selection fact remains recorded as true with weight/contribution zero. This isolates the effect of one factor without mistaking a changed action-fit recommendation or different candidate pool for a weight effect.

This is a software ablation/regression test, not evidence that the default weight of 100 is educationally optimal. It does not change production weights or learner data.


### 2026-12-16 — controlled learner-selection weight ablation

Added `tests/mixedLearningPriorityAblation.mjs` to the full test runner. It keeps candidates, explicit target links, action fits and native priorities identical, then changes only the learner-selection weight. With the default weight the learner-selected item wins despite its lower native rank; with that one weight set to zero the shared scores tie and the actual planner returns to native ordering. The selection fact remains visible as true with zero contribution.

**Verification:** frontend workflow #845 (`49873044941`) passed on code/test head `dc1e1ad7311bd4793dff5ea4a6674e0d55978753`: **1,068 assertions passed, 0 failed**, including **3/3** ablation scenarios, **2/2** integration-matrix scenarios, IndexedDB recovery/cross-tab tests and both authenticated browser acceptance steps. Qt package workflow #621 (`49873044918`) passed for Ubuntu 24.04 and 26.04.

This establishes a controlled regression test for one factor, not evidence that its default weight is educationally optimal. No production weights or learner data were changed.



### 2026-12-16 — same-sitting repair is not independent lifecycle evidence

Implemented lifecycle policy v2 in `src/tools/learningTargetLifecyclePolicy.js`.

- A successful retry is classified as `same-session-repair-success` only when an earlier failed/partial result exists for the **same canonical practice item, source, Scheduler session and dimension**.
- Such a repair can resolve the immediate concern and becomes the latest comparable source outcome, but it does not advance acquisition to consolidation and does not contribute to spaced maintenance sessions.
- A later qualifying success in a different session can begin consolidation; maintenance still requires the configured number of distinct successful sessions and the minimum time span.
- A failed attempt on a different item in the same session cannot contaminate the new item's success.
- Same-session fluctuations no longer create deterioration/reactivation triggers; cross-session weaker results remain eligible.
- Memory retrieval and Exam question/part evidence retain their native semantics and remain separated by dimension.

Added six regression scenarios to `tests/learningTargetLifecyclePolicy.mjs`, covering same-session Memory repair, delayed independent success, different-item isolation, same-session fluctuation, question-part repair, and mixed Memory/Exam dimensions.

**Verification:** frontend workflow #854 / run `49877543232` passed. All model/schema suites, the lifecycle suite (**35 passed, 0 failed**), IndexedDB recovery/cross-tab checks and both authenticated real-browser acceptance suites passed. Qt workflow #631 / run `49877543269` passed Ubuntu 24.04 and 26.04 package builds. PR #24 remains open/draft; no merge, deployment, live SRS change or canonical-record mutation occurred.

This closes the policy definition for same-sitting repair and delayed success. It does not validate the provisional success thresholds or claim real-world learning effectiveness.



### 2026-12-16 — archived Learning Targets cannot receive new mappings

The Learning Targets UI and persistence boundary now enforce the active-target rule.

- Archived targets remain visible so their existing links, evidence and lifecycle history can be inspected and the target can be reactivated.
- While an archived target is selected, all mapping-form controls are disabled and an explanatory message is shown.
- The form submit handler rejects an archived target as a defensive UI guard.
- savePracticeTargetLink() now checks the target's status inside the same IndexedDB read-write transaction used to create the association. A stale tab or direct caller therefore cannot bypass the rule.
- Existing links/removal, evidence projection, canonical Memory and Exam records, and historical attempts are unchanged. Reactivation restores the mapping form.

Browser acceptance attempts a new mapping through the disabled UI and directly through the DB API, verifies rejection/no new link, then verifies reactivation restores the controls. This closes the earlier limitation identified in agent PR #31.

**Verification:** frontend workflow #860 / run 49885874362 passed: **1,115 assertions, 0 failed**; all authenticated browser acceptance tests passed, including the new archived-destination checks and mapping edit/archive/reactivation/question-version scenarios. Qt workflow #637 was still running at the time this note was written; its outcome is recorded in the handoff when complete.

PR #24 remains an unmerged draft; no deployment or change to the default branch occurred.



### 2026-12-16 — uncertainty-aware productive-capacity estimation

Capacity estimation now uses a robust dispersion measure once the configured minimum history is met:

- Calculate the median of observed productive-day answer-phase durations and the median absolute deviation (MAD).
- Calculate relative variability as MAD / median, then stability as 1 / (1 + relative variability).
- Multiply the discretionary uplift ratio above the historical median by this stability factor.
- Multiply the optional-stretch cap by the same stability factor.
- Preserve the hard self-reported availability ceiling, the historical median anchor, the essential floor and the rule that optional stretch is not automatically scheduled.
- Persist the capacity-estimator version, median absolute deviation, variability ratio and stability factor in the saved budget/workload decision trace; show a plain-language Scheduler explanation when variability dampens the recommendation.

Regression scenarios cover stable observations, volatile observations, one isolated extreme high day, a sustained higher-capacity history window, a lower reported-availability hard ceiling, direct daily-envelope stretch dampening, and stable-versus-volatile input through the real mixed planner.

**Verification:** frontend workflow #869 / run `49887201832` passed with **1,121 assertions, 0 failures**. Micro-session policy: 15 passed; daily workload envelope: 14 passed; mixed-learning policy: 21 passed; allocation simulations: 10 passed. IndexedDB recovery/cross-tab checks and both authenticated browser acceptance steps passed. Qt workflow #646 / run `49887201741` passed Debian package builds on Ubuntu 24.04 and 26.04.

**Boundary:** the estimator measures dispersion among days with recorded learning activity, not historical free time or unrecorded days off. It cannot explain why a day was unusual and does not establish that answer-phase time is a validated complete measure of learning capacity. Multi-day disruption, calendar availability, alternative estimators and longitudinal validation remain open.


## Essential-work classifier checkpoint — 16 December 2026

Implemented src/tools/essentialWorkPolicy.js v1 and integrated it into the mixed planner before resolveDailyWorkloadEnvelope and buildMicroSessionPlan. The existing essential-first allocator remains the packing boundary; the new classifier supplies its trusted labels.

Rules: carried-forward unfinished work remains essential; explicit source/caller labels are honoured; high-importance Memory reviews become essential only when their review is due/overdue; and high importance plus a confirmed assessment/deadline date due today/overdue qualifies when such a producer supplies that date. A normal due review, a future date, or an exam-question dueAt by itself does not promote work. Missing/invalid importance and deadline values remain unknown. An explicit caller override is supported, but no per-item override control is yet exposed in Scheduler.

Scheduler now displays essential/discretionary classification and its rationale across scheduled, deferred and unestimated candidates. Saved session planning context retains classifier version, counts and per-candidate reasons/signals. Essential demand beyond the hard availability limit is still shown as unmet by the existing envelope.

**Source boundary:** the integrated live rule presently activates for explicit Memory importance (4–5) paired with a due/overdue SRS review and for saved future obligations. Canonical exam-question records do not yet carry assessment dates, and Todo deadline projections remain advisory only. Do not mark full deadline/prerequisite/importance resolution complete on that basis.


## New product requirement — time-aware Todo checklists and triage (recorded 16 December 2026)

The owner proposed extending a Todo into a parent with independently actionable checklist children, each of which can be started, paused/resumed and stopped. NeuroNet should learn from task-attributed work intervals and use robust comparable-history estimates to recommend small next actions in triage (for example, a small number of remaining items with a reliable typical duration).

Implementation status has advanced beyond the original proposal: the Tasks tool now has embedded checklist children, child-attributed start/stop work intervals, learner confirmation/adjustment/interruption, reload recovery, and append-only interval transition events. The v1 median/MAD effort estimator and up-to-two small-finish Tasks triage nudges are also implemented on PR #24. This is a first vertical slice, not completion of the whole design; the Timer adapter remains aggregate-only and task attribution comes only from explicit child Start/Stop actions.

Design constraints:
- Preserve canonical parent/child Todo ownership and stable child identities. A child can be worked independently; parent completion must not conceal unfinished required children.
- Persist task-attributed work sessions and interruption/pause semantics. Do not infer task attribution from clock overlap, and do not double-count Timer aggregate time.
- Estimate only from sufficiently large, genuinely comparable cohorts. Use robust medians and dispersion/anomaly diagnostics; retain source observations and explain the cohort.
- The estimator must self-disable/abstain when the sample is sparse, context is mismatched or timing is too inconsistent. No fabricated estimate or confidence label; do not silently discard unusual observations.
- Never apply a whole-parent completion time directly to one remaining child. Estimate children from child-level comparable evidence before aggregating remaining work.
- Triage should make restrained, explainable suggestions that consider fit to available time while preserving urgency, importance, workload and learner overrides. Avoid an easy-task-only feedback loop.
- Validate parent/child lifecycle, one/two items remaining, reliable and unreliable histories, anomalies, interruption, changed task scope and competing urgent work.

This requirement is added to Phase 6's task/source contract and rolling-horizon work. It is deliberately separate from the current essential-work classifier and does not alter the classifier's rules.

### Implemented slice — task-linked interval history, robust estimate and small-finish triage

**Feature branch:** `test/memory-policy-regression-baseline`, frontend PR #24. Implementation commits are recorded in the PR; the latest frontend/Qt CI run for the current implementation is still in progress at the time of this checkpoint.

- `src/tools/taskChecklistModel.js`: checklist child stable identity/completion, per-child work intervals and append-only interval transition events. Raw elapsed wall-clock duration and learner-confirmed/adjusted duration remain separate. Reload recovery marks an active interval interrupted and does not invent focused time.
- `src/db.js`: embedded checklist remains part of the canonical parent task record; direct IndexedDB writes now reject parent completion while any required child remains incomplete. The task write transaction additionally rejects a second simultaneous active child interval across the workspace and stale snapshots that would erase recorded children, intervals or event history.
- `src/tools/taskEffortPolicy.js`: version-1 estimator pools only completed child records from an exact learner-supplied effort group and matching subject. It aggregates a child's confirmed intervals into one sample, uses median/MAD, flags extreme observations without deleting them, requires at least three consistent samples and abstains when evidence is sparse or variable. The 3-sample and 0.35 relative-MAD gates are provisional policy constants, not calibrated confidence claims.
- `src/tools/tasksTool.js` / `tools/tasks.html`: the Tasks surface shows per-child supported estimates or an explanation for abstention, plus at most two optional small-finish suggestions when one or two remaining children are all estimable. Suggestions are ordered by explicit date-only urgency, with learner-declared importance used only when deadline urgency/date ties, then completion proximity. They expand the canonical parent task; they do not complete or schedule it.
- `tests/taskChecklistModel.mjs` now verifies append-only start/stop/adjust/interruption event history. `tests/taskEffortPolicy.mjs` covers sparse, stable, variable and anomalous histories, per-child aggregation, in-progress/pending/interrupted exclusions, subject scoping and one/two-step triage. The policy is included in `tests/run.mjs`.
- **Checklist test status:** dedicated IndexedDB persistence/outbox/reopen coverage (#36 for issue #32) and real-browser checklist lifecycle acceptance (#39 for issue #33) were manually integrated into the active branch because the agent branches were stale. They passed exact integrated frontend CI #49931587271 (IndexedDB 82/82 and all three browser flows); source PRs #36/#39 and issues #32/#33 are closed as completed through integration on PR #24. The Tasks view accepts an optional learner-declared minutes window, filters suggestions against full estimated remaining effort, and captures explicit importance for urgency-first triage. Live workload/competing-obligation context, Scheduler task placement and broader scenario validation of provisional estimator thresholds remain open.




**Verification for this slice:** frontend workflow #887 / run 49895822730 passed **1,136 assertions, 0 failures**; essential-work policy tests passed 14/14 and Memory candidate policy tests 7/7. Authenticated account/Scheduler and Learning Targets browser acceptance both passed. Qt workflow #664 / run 49895822786 passed Ubuntu 24.04 and 26.04 package builds. Verified application/test head: 7155e6004f73fde77fc68dab591cc8d4d3d8da57.


### Capture/confirmation contract — must precede effort estimation

Automatically capture every interval after the learner explicitly starts a checklist child. Capture start/stop/pause/resume timestamps without requiring a separate stopwatch; distinguish raw elapsed time from any observable focus/idle diagnostics. All observations begin provisional and are confirmed/adjustable by the learner before they train the estimator. Preserve the raw measurement and append confirmation/correction events; do not overwrite raw history. Suspicious intervals (idle, interruptions, sleep/reload, overlapping sessions, extreme outliers or changed scope) remain flagged and excluded from reliable estimation until reviewed. Start with confirmation for every observation; only consider an anomaly-only prompt mode after evidence supports it. No keystroke/screen surveillance or attribution from temporal overlap. A crashed/suspended interval must be marked uncertain, not counted as uninterrupted focused work.

### 2026-12-16 — learner-controlled optional-stretch selection

`src/tools/mixedLearningSessionPolicy.js` accepts `includeOptionalStretch`, defaulting to `false`. It selects the envelope's optional target only when the learner explicitly requests it and the existing `workloadEnvelope.optionalStretchAvailable`/positive-duration gate passes. Otherwise the active target is the recommended band. The selected budget is used by the real essential-first micro-session allocator, returned as `selectedWorkloadBand` / `selectedWorkloadTargetMs`, reflected in the priority-resolution trace and persisted by Scheduler alongside the requested checkbox state. `tools/scheduler.html` displays all three bands and the hard availability ceiling; selected state is visually explicit. The five-case `tests/dailyWorkloadSelectionPolicy.mjs` covers default-off, valid selection, low readiness, stricter diminishing-efficiency setting and insufficient useful demand. This is control plumbing and explainability, not validation that the provisional workload formula or thresholds are optimal.

### 2026-12-16 — learner-declared Todo importance and Scheduler source-adapter v2

The canonical Todo task record now accepts an optional explicit 1–5 learner importance value. `normalizeTaskImportance()` accepts only a whole-number choice in range; blank, invalid and coercible non-number values stay unknown. The Tasks UI supports setting/editing this on one-off tasks and hides the field for recurring commitments. Task triage keeps due-date urgency first and uses importance only to break ties when the due date/urgency position is the same.

`src/tools/schedulerSourceAdapter.js` is policy v2 and projects both the numeric value and `importanceState` (`learner-declared` or `unknown`). The adapter itself remains read-only with no fixed interval or duration. A separate downstream policy combines learner-declared high importance with a valid due date today/overdue to surface an unestimated essential obligation; importance alone is not an essential override.

Verification on head `ad58f579403f799933653b12744b9a91498a0e25`: frontend workflow #950 / run `49912485474` passed 1,191 assertions, zero failures; Task checklist model 14/14, Task effort policy 14/14, Scheduler source-adapter tests 8/8, daily workload selection 5/5; IndexedDB recovery/cross-tab and both authenticated browser acceptance flows passed. Qt workflow #727 / run `49912485406` passed Ubuntu 24.04 and 26.04 package builds.


### 2026-12-16 — cross-day Todo suggestion fairness (verified)

**Verified application/test head:** `a176f8d2d05f9718513e26d26bb29765d9c3b9dd`.

Implementation now captures a completed-child-ID baseline with each Scheduler suggestion response. Opened suggestions receive a two-local-day cool-down, dismissed suggestions three local days, and new completed checklist progress since the response can make a task eligible again from the next day. Explicit deferral remains authoritative until its stored return date.

The Scheduler's final small-finish ranking preserves due urgency/date and learner-declared importance, then prefers the candidate with fewer response events in the preceding seven local days. It uses the longer-unseen response history as the next tie-break and retains the existing completion-proximity/stable-ID ordering after that. The effort estimator returns up to 100 bounded candidates for this Scheduler-only ranking, but the Scheduler's visible suggestion limit remains two.

New tests cover snapshot validation, opened/dismissed cool-downs, progress override, recent-response fairness and the priority ordering guard. The policy version is 2. This slice is verified on the exact application/test head below.

- [x] Verify progress-aware opened/dismissed cooldowns and explicit deferral precedence; Task suggestion response model 8/8.
- [x] Verify seven-day response-history fairness tie-break without outranking due-date urgency or learner importance; Scheduler Todo finish policy 9/9.
- [x] Verify candidate cap, full evidence-pool/target-scope separation, existing append-only Task response storage, and full frontend/Qt CI on the same head.

**Verification:** frontend workflow #1008 / run [49920632649](https://github.com/AIGsniperYt/neuronet/actions/runs/49920632649) passed **1,214 assertions, 0 failures** on `a176f8d2d05f9718513e26d26bb29765d9c3b9dd`, including Task effort policy 14/14, Todo essential workload 6/6, Scheduler Todo finish policy 9/9 and Task suggestion response model 8/8. IndexedDB recovery/cross-tab and both authenticated browser acceptance flows passed. Qt workflow #785 / run [49920632549](https://github.com/AIGsniperYt/neuronet/actions/runs/49920632549) passed Ubuntu 24.04 and 26.04 package builds on the same head.

The ledger is updated to 200 checked / 305 unchecked / 505 total (39.6%) in issue #27.

## 2026-12-16 — integrated checklist regressions and finite horizon carry-over

**Latest application/test head:** `f28fdd8b2fd8e612f224b1be10866ca010690c4a` on `test/memory-policy-regression-baseline` (PR #24). Frontend #49931587271 passed 1,268 assertions, IndexedDB 82/82 and all three browser flows. Qt #49931587227 passed both Ubuntu 24.04 and 26.04.

### Reviewed agent deliverables

The four delivered PRs were test-only and were not safe to merge by GitHub's merge button because their branches were 90 commits behind the current feature branch. Their reviewed changes were integrated into the active branch directly:
- PR #36 / issue #32 — IndexedDB checklist persistence, sync outbox, workspace isolation, active interval transaction and stale-snapshot regressions.
- PR #39 / issue #33 — Playwright checklist browser acceptance for child completion, attributed time capture, learner confirmation/adjustment, interruption recovery, task switching and available-minute filtering. The frontend workflow now runs this script.
- PR #37 / issue #34 — daily-workload scenario matrix expanded to 17 scenarios across availability ceilings, robust history, sustained capacity shifts, volatility, unmet essentials, unknown durations and readiness/stretch gating.
- PR #38 / issue #35 — target-reactivation obligation scenarios expanded to 15, covering target/link/source/dimension/version mapping and deterministic deduplication. A further direct test rejects a resolved trigger even when its containing profile claims to be active.

These tests were reported passing by the agents on their isolated old branch heads. The combined current-head frontend CI has not yet surfaced, so the current branch remains **verification pending**.

### New Scheduler execution layer

`src/tools/schedulerSessionPlacementPolicy.js` v1 now turns today's already-selected finite learning sessions into explicit clock-time placements across the supplied availability horizon:
- It sorts local dates chronologically, clips today's free intervals at the current instant and leaves future-day intervals unchanged.
- Each full session must fit inside one contiguous interval. Sessions are never split across a confirmed event or gap.
- Successful placements retain start/end instants, date, timezone, item IDs and source window IDs. Unplaceable work remains saved with a reason; unknown availability never yields a guessed time.
- Each date is capped by the lower of its hard free time and today's selected daily workload target. This per-day target is a provisional future-capacity ceiling, not a recomputed workload envelope.
- Scheduler renders the local date/time and persists the policy version plus the session's slot/defer explanation with LearningSession planning context.
- The policy only moves sessions already selected today. It does not add future candidates or increase the total chosen learning work.

This stage does not place Todo tasks or recurring commitments, reserve recovery breaks, calculate future-day priority/capacity, or create immutable plan revisions. The next frontier is a true seven-day allocator with daily candidate/workload recomputation, whole-day revision manifests and evidence-triggered replanning—not another round of isolated low-risk test chores.

### Verification boundary

The prior code head `303fa9ccfd5fca16a695ed5fff8e653b02244c96` passed frontend workflow #1053 (1,237 assertions, zero failures) and Qt workflow #830 (Ubuntu 24.04 and 26.04 package builds). Intermediate exact-head runs exposed a UI string typo and test-fixture expectations; these were corrected. The final integrated application/test head `f28fdd8b2fd8e612f224b1be10866ca010690c4a` passed frontend workflow #49931587271 with 1,268 assertions and zero failures, IndexedDB 82/82, and all three browser acceptance flows; Qt workflow #49931587227 passed Ubuntu 24.04 and 26.04. This includes the empty-session/no-cap case. The four agent test packets passed on this head and their source PRs/issues were closed as completed via integration on PR #24.

The release boundary is unchanged: frontend PR #24 remains open/draft, backend PR #10 remains separate/draft, main is untouched, and there is no deployment or live cloud round-trip.

## 2026-12-17 — standalone Scheduler plan revisions and adversarial integrity

**Application/test code head:** `c3707620d4bc69b481130188c23a3cd315fff30c` on `test/memory-policy-regression-baseline`, frontend draft PR #24. Frontend workflow #49989739669 and Qt workflow #49989739549 were still running at this checkpoint; do not claim a green frontend exact-head result until those runs complete. Backend PR #10 workflow #49989600098 passed on `4c7bbb558c8465372a179be86cbeef02ea3bf57f`; Qt workflow #49989739549 passed Ubuntu 24.04 and 26.04. The previous frontend run passed the zero-dependency policy runner (1,318 assertions, zero failures), but browser acceptance exposed the now-fixed unplaced-session/deferred-summary case. The corrected frontend run #49990488880 was running on the updated PR when this roadmap checkpoint was written; do not mark browser CI green until it completes.

### Date-specific future-day planning

`buildSchedulerHorizonDayPlans()` calls the established mixed-learning planner independently for each later declared date. Every day receives its own local date, explicit hard availability, date-filtered source snapshot and existing learner evidence/history. It reuses the shared target/action priority resolver, Memory and Exam selectors, essential/recommended/stretch envelope and micro-session allocator. Earlier assigned item IDs are excluded; items are reserved only after a valid placement. Unknown/blocked/no-time dates remain explicit, and unplaceable work can remain eligible on a later date.

### Standalone plan revision store

The old LearningSession-anchor limitation is resolved. The first-class `schedulerPlanRevisions` IndexedDB store owns whole-plan snapshots, including empty, deferred-only and unestimated-only plans. Schema version is 16 and IndexedDB version is 25.

The store is account-workspace isolated and provides list/get/append plus explicit backup replacement/clear paths. Existing revision IDs cannot be rewritten. Backup replacement rejects duplicate IDs or duplicate series/revision-number pairs and queues tombstones/upserts for removed/restored records. Dataset export/import includes the store.

`saveSchedulerPlanRevision(seriesKey, builder)` allocates the next sequence number and appends the snapshot in one read/write transaction. A unique `[seriesKey, revisionNumber]` index adds another guard. This is atomic across tabs/runs sharing one local IndexedDB workspace; it does not solve simultaneous revision creation on separate devices before sync.

The store is in the frontend generic sync outbox and remote pull/replacement machinery. Backend draft PR #10 has the matching Worker allowlist entry and generic upsert/replacement tests. The paired draft contract is 17 collections (11 currently deployed + 6 feature-branch additions); the live `main` service still has 11 until both PRs are approved, merged and deployed.

Scheduler persists the full manifest in the standalone store and keeps only compact references in LearningSession context. Revision history is read from the dedicated store and updates immediately after a save, whether or not sessions were created.

### Manifest integrity and agent tests

The manifest builder now checks required strings and metadata, positive safe-integer policy versions (nullable availability version), unique session/item identity, in-horizon dates, full estimated slot duration, one confirmed free interval, same-day non-overlap and consistent item dispositions: placed items cannot be deferred; session items cannot be unestimated; deferred/unestimated items cannot overlap; unplaced sessions may also appear in the plan-wide deferred summary. Nested slot provenance and day-plan availability/workload/provenance snapshots are detached from caller mutation.

The revision-manifest adversarial suite has 22 checks. The horizon callback suite has 25 checks. The standalone IndexedDB revision-storage suite covers:
- empty/deferred-only persistence with no LearningSession;
- eight concurrent same-workspace writes receiving distinct revision numbers;
- account-workspace isolation and sync outbox upsert;
- immutable revision IDs and duplicate series/revision rejection; and
- explicit backup replacement/restore.

The frontend workflow's `node --test tests/*.test.mjs` step includes this storage suite. The custom `tests/run.mjs` runner continues to cover pure policies and the integrated Scheduler scenarios.

Agent PR #43 (issue #42) and PR #44 (issue #41) were reviewed and integrated manually on the latest feature branch; their PRs/issues were closed as completed through integration elsewhere, not declined. PR #40 was handled the same way. None of these stale agent branches was merged.

### PR and release hygiene

Only frontend draft PR #24 and companion backend draft PR #10 remain open. Agent PRs #40, #43 and #44 and the earlier #36–#39 packets are closed as completed through integration. Three no-longer-needed agent branches are candidates for owner-approved deletion: `agent/revision-manifest-adversarial-tests`, `agent/issue-41-horizon-callback-boundaries` and `agent/issue-42-revision-manifest-boundaries`. Do not delete those branches without owner approval. Historical feature/version branches should be reviewed individually; names alone are not evidence that they are safe to remove.

### Remaining rolling-planner work

1. Add cross-revision reservation so new plans preserve active/completed work from earlier revisions and explain material moves/removals.
2. Define conflict handling for revisions created simultaneously on separate devices; local IndexedDB numbering is atomic only within one workspace.
3. Add event-triggered replanning for meaningful learning outcomes, failed/repaired/stopped/missed work, availability/fixed-event changes, trusted deadlines and learner overrides.
4. Add trusted assessment-date contracts and typed/directed prerequisite semantics.
5. Expand horizon/browser validation across DST, overnight/weekend windows, competing deadlines, missed sessions, changing capacity and revision stability.

The release boundary is unchanged: frontend PR #24 and backend PR #10 remain open/draft/unmerged, `main` is untouched, and no deployment or live cloud round-trip is claimed.
