# P5 — Tasks, homework and commitments

**Agent:** P5 — Tasks, homework and commitments  
**Source SHA inspected:** `094214941db94d7a61c83104617d78cf279b15f0`  
**Current main SHA inspected:** `94073ec0d82ebee50da175dda1c016df60bdce73`  
**Date:** 2026-12-30

## Executive finding

The pinned source has a coherent separation between one-off Tasks and recurring Commitments, and a more elaborate task-work evidence subsystem than current `main`. A task has one completion state and optional date-only due date; a commitment is a recurrence rule with per-date completion/skip history, not a task repeatedly generated for each day. That distinction is valuable and is already present on current `main`, so it is not a new extraction. The most substantive source-only ideas are learner-confirmed checklist work intervals, conservative estimates from explicitly comparable completed steps, an essential-work override/classification boundary, and a separate small-finish suggestion lane. The checklist timing model is persisted through the task record and protected against stale history replacement in the database; however, the policy files and database invariants do not by themselves prove the complete Scheduler interaction is runtime-wired. The source's task completion does not show a task-to-Topic maintenance callback in `tasksTool.js`; current `main` does have that callback and its Topic maintenance event path. Current `main` has since evolved in another direction: richer task subtasks/progress, explicit fixed date/time fields, effort estimates, timer attribution and Topic associations. The source's checklist/effort system should therefore be treated as an independent product concept to evaluate, not a superior implementation or a direct replacement. Several additional policy modules create overlapping classifications and response histories; their value depends on a verified Scheduler consumer and clear learner-visible semantics.

## Scope inspected

- **Pinned source:** `src/tools/tasksModel.js`, `src/tools/tasksTool.js`, `src/tools/taskChecklistModel.js`, `src/tools/taskEffortPolicy.js`, `src/tools/taskSuggestionResponseModel.js`, `src/tools/commitmentsModel.js`, `src/tools/commitmentWorkloadPolicy.js`, `src/tools/todoEssentialWorkloadPolicy.js`, `src/tools/schedulerTodoFinishPolicy.js`, `src/tools/planModel.js`, `src/db.js`, `tools/tasks.html`.
- **Current main:** `src/tools/tasksModel.js`, `src/tools/tasksTool.js`, `src/tools/commitmentsModel.js`, `src/tools/planModel.js`, `src/tools/topicMaintenance.js`, `src/tools/topicsModel.js`, `src/db.js`, `src/main.js`.
- Runtime entry points inspected: `initTasksTool` registration in `src/main.js`; Tasks dependency injection; task and commitment IndexedDB read/write paths; task completion and Topic-maintenance callback; Memory study-complete commitment observer; daily-plan builder and launchpad calls.

## Findings

### F1 — One-off tasks and recurring commitments are correctly distinct records

- **Source evidence:** `src/tools/tasksModel.js` defines date-only task buckets and `taskBucket`; `src/tools/commitmentsModel.js` defines recurrence via `occursOn`, per-date `occurrenceStatus`, `completeOccurrence`, `skipOccurrence`, `undoOccurrence`, `activeCommitments`, and summaries. Its module comment explicitly states that occurrences are derived from the rule rather than generated records. `src/tools/tasksTool.js` routes the quick-add repeat choice to `addCommitment` rather than `addTask` (around lines 250–289). `src/db.js` has separate task and commitment stores and normalizers.
- **Runtime status:** Live and wired. Tasks UI loads and manages both collections; the launchpad daily plan consumes both.
- **Main comparison:** Already present and extended. Current `src/tools/tasksTool.js` retains separate `getAllTasks/addTask` and `getAllCommitments/addCommitment` paths. Current `src/tools/commitmentsModel.js` and `src/tools/planModel.js` retain the derived-occurrence model. Current `src/db.js` retains distinct stores and CRUD/sync handling.
- **Novelty:** Already present.
- **Learner/product value:** Avoids overloading task completion/due-date semantics. A recurring obligation can be completed, skipped or undone for one date without creating a backlog of synthetic missed tasks.
- **Cost and risks:** Two stores require coordinated UI, backup, sync and planner treatment. The separate model is justified by distinct lifecycle semantics; avoid duplicating occurrence records or turning every task into a recurrence-capable polymorphic object.
- **Recommendation:** ACCEPT FOR INDEPENDENT REIMPLEMENTATION as a domain distinction only; retain the existing main implementation rather than porting source code.
- **Confidence:** High.

### F2 — Recurring completion, skip and auto-credit have meaningful attribution, but auto-credit must remain conservative

- **Source evidence:** `src/tools/commitmentsModel.js` stores `completions[dateKey]` with `completedAt` and `via` (`manual` or `memory`); skips are separate entries and undo removes only the selected date. `findAutoCreditCommitment` selects at most one due commitment, preferring an exact subject/subjectId match before a subject-free commitment. `shouldAutoCredit` requires a completed first pass or at least five graded items. The launchpad uses `completeOccurrence`, `skipOccurrence` and `undoOccurrence` for direct user actions.
- **Runtime status:** Live and wired in the inspected source: the daily-plan UI writes manual completion/skip; `src/main.js` listens for `STUDY_COMPLETE_EVENT`, finds one matching commitment and writes a `via: "memory"` completion with an Undo action. The model's `shouldAutoCredit` helper is not evidence by itself that every study-complete event meets the threshold; the event producer's threshold must be checked in the Memory lane.
- **Main comparison:** Already present. Current `src/main.js` imports `findAutoCreditCommitment` and handles `STUDY_COMPLETE_EVENT`; the inspected handler calls it with subject and subjectId, credits one occurrence and offers an undo. Current `src/tools/commitmentsModel.js` contains the recurrence and attribution model.
- **Novelty:** Already present.
- **Learner/product value:** Prevents an unrelated study session from crediting every repeat. Source attribution makes automatic completion distinguishable and reversible.
- **Cost and risks:** Auto-credit can still be wrong when a subject-free commitment is selected as fallback, when several plausible commitments exist, or when a study session only partially satisfies the intended responsibility. The threshold contract belongs at the event boundary and must be consistent with the Memory producer.
- **Recommendation:** ACCEPT FOR INDEPENDENT REIMPLEMENTATION as a behavioural invariant; preserve clear source attribution and undo. Do not expand automatic matching without verified learner value.
- **Confidence:** High for matching/undo; medium for end-to-end threshold because the Memory event producer is outside this lane.

### F3 — Checklist work intervals separate observed time from learner-confirmed effort

- **Source evidence:** `src/tools/taskChecklistModel.js` defines task-owned checklist items and interval states `active`, `pending-confirmation`, `confirmed`, `adjusted`, and `interrupted`. Starting and stopping records a wall-clock observation; stopped time remains pending until the learner confirms or adjusts it. Interrupted/mixed time is retained but excluded from estimation. The model limits one active interval per task, disallows completing a child with an open interval, and records an append-only event sequence for each interval. `src/tools/tasksTool.js` renders Start/Stop, confirm/adjust and interrupted controls; handlers persist the changed checklist by calling `addTask` (approximately lines 332–425 and 875–951).
- **Runtime status:** Live and wired in the Tasks UI. The timer is a wall-clock measurement, not proof of focused work; confirmation is an explicit learner action. The source UI can recover interrupted intervals on initialization, but a full crash/reload acceptance test was not performed in this audit.
- **Main comparison:** Current `main` does not contain `taskChecklistModel.js`, task-owned `workIntervals`, or this confirmation flow. It has one-off `subtasks`, progress mode, task-level `timeEntries`, and a linked timer; current `src/tools/tasksTool.js` uses `nextIncompleteSubtask` to attribute the task timer to a subtask, while `src/db.js` normalizes and persists those time entries. These are related but not equivalent: task timer entries do not provide the source's per-step confirmed/interrupted evidence lifecycle.
- **Novelty:** New relative to current main; materially more cautious about evidence quality, but substantially more complex.
- **Learner/product value:** Learner correction prevents interruptions, idle time or mixed work from silently becoming a model's estimate. A step-level history can help calibrate repeated work more accurately than a single parent-task timer.
- **Cost and risks:** Multiple interval states, event histories, stale-write protection, recovery logic and UI confirmation increase surface area. Wall-clock duration still cannot distinguish focused work from distraction. Learner confirmation is a trust boundary, not objective ground truth.
- **Recommendation:** DEFER. Retain the principle that observed time must not be treated as confirmed effort; only pursue step-level interval history if task estimation becomes a demonstrated product requirement. Do not adopt the subsystem wholesale.
- **Confidence:** High.

### F4 — Effort estimates abstain unless explicitly comparable, confirmed history is stable

- **Source evidence:** `src/tools/taskEffortPolicy.js` groups checklist children by learner-entered `effortGroupKey` and subject identity. A completed child contributes one sample formed from its confirmed/adjusted intervals; interrupted and unconfirmed intervals do not count. The policy requires at least three samples, uses a median/MAD outlier and variability check, and returns explicit abstention reasons rather than inventing a number. `recommendTaskChecklistFinishes` considers only unfinished parents with one or two remaining children and reliable estimates for every remaining child.
- **Runtime status:** Live in the Tasks UI: `renderTaskChecklist` calls `estimateTaskChecklistItemEffort`, and the triage panel calls `recommendTaskChecklistFinishes`. This is a Tasks-side “small finish opportunities” panel with a learner-entered available-time window; it is not itself proof of Scheduler runtime integration.
- **Main comparison:** Current `main` has simpler task/commitment `estimateMinutes`, effort-level fields, `estimateSuggestionForRecord`, tracked timer entries and display hints in `src/tools/tasksTool.js` / `src/tools/tasksModel.js`. It does not have the same explicit comparable-group cohort or confirmed checklist-time estimator. Current main timer attribution records time against the next incomplete subtask, but it does not validate that the time is a reliable estimate.
- **Novelty:** New relative to main; more evidence-gated, but requires explicit grouping and repeated learner data.
- **Learner/product value:** Makes uncertainty visible and avoids false precision. A useful invariant is “no estimate when evidence is sparse, incomparable or inconsistent.”
- **Cost and risks:** A learner may not know how to choose a useful comparison key; overly narrow groups may never reach three samples. Subject identity and labels can fragment cohorts. A stable historical median may not predict a different task context or remaining work.
- **Recommendation:** DEFER. Preserve abstention as a design principle, not the particular statistical policy or cohort schema.
- **Confidence:** High.

### F5 — Essential-work classification distinguishes obligation from timed placement

- **Source evidence:** `src/tools/tasksModel.js` normalizes explicit `essential` / `discretionary` overrides, with null meaning automatic. `src/tools/todoEssentialWorkloadPolicy.js` selects open Todo candidates when explicitly overridden or when high learner-declared importance is paired with a valid due date that is today/overdue. It deliberately emits no duration or fixed interval. `src/tools/commitmentWorkloadPolicy.js` projects open recurring commitments due today as unestimated essential obligations and explicitly reports zero hard blocks/timed placements.
- **Runtime status:** The pure policy modules are implemented. Their complete consumer-to-Scheduler runtime call path was not established in the inspected material, so do not describe the policies as proven live behaviour. The Tasks UI exposes the essential override and explains that it affects the essential-work floor, not duration or completion.
- **Main comparison:** Current `main` has importance/effort/estimate fields and explicit fixed start/end date/time on tasks; recurring commitments can carry recurrence time fields. It does not have the source's `essentialOverride` or these source policy modules. Current main therefore contains more direct time-slot data but not the same separation between essential obligation and timed placement.
- **Novelty:** New relative to current main; policy/runtime status incomplete or uncertain.
- **Learner/product value:** Strong conceptual distinction: an item can matter today without having a known duration or being suitable for automatic placement in a learning session. Explicit learner overrides avoid pretending importance can always be inferred.
- **Cost and risks:** Automatic classification by high importance plus due/overdue status risks treating every urgent item as essential; overrides introduce another persistent judgement. Multiple “essential” counts can be misleading if the Scheduler does not explain which obligation is included and why. Commitment and Todo policies may duplicate classification logic unless they share a clear contract.
- **Recommendation:** INVESTIGATE. Verify the full Scheduler consumer and user-visible consequences before accepting. Preserve the obligation-versus-time-placement distinction as a candidate requirement.
- **Confidence:** Medium.

### F6 — Suggestion-response history adds cooldown and fairness inputs, but has a high proof burden

- **Source evidence:** `src/tools/taskSuggestionResponseModel.js` defines append-only `opened`, `deferred`, and `dismissed` events, including date, policy version, plan ID, suggested duration and a snapshot of completed child IDs. A deferral suppresses until its return date; opened/dismissed responses use finite cooldowns, and new checklist progress can make a task eligible again. `src/tools/schedulerTodoFinishPolicy.js` filters the in-scope task IDs, withholds optional suggestions while unestimated essential Todo/commitment obligations remain, limits suggestions to two, and ranks by urgency, importance, recent response count and prior response time. `src/db.js` validates that suggestion-response history is append-only across task updates.
- **Runtime status:** The response model and persistence guard are implemented. The Tasks UI reviewed here does not expose opened/deferred/dismissed response controls; the “Review” action in the small-finish panel expands the task. The full Scheduler consumer and event-writing call path were not verified, so the response lifecycle and fairness behaviour are not established as live end-to-end.
- **Main comparison:** Current `main` has no `taskSuggestionResponseModel.js`, no `schedulerSuggestionEvents` persistence guard, and no matching response cooldown/fairness policy. It has ordinary task editing and a separate daily plan, not this response-history contract.
- **Novelty:** New relative to main; runtime completeness uncertain.
- **Learner/product value:** Could prevent repeated unwanted suggestions and allow a deferred task to return predictably. Capturing progress since a response is more useful than permanently suppressing a task after dismissal.
- **Cost and risks:** Event history stores plan/policy metadata and completed-child snapshots, requiring append-only validation and retention decisions. “Opened” is ambiguous: opening a task is not necessarily rejecting a recommendation. Three response types may not map cleanly to actual learner intent. Fairness scoring is unnecessary if the suggestion lane is rarely used or users can simply choose from a visible list.
- **Recommendation:** REJECT as a default requirement for Tasks; reconsider only if repeated Scheduler recommendations are a demonstrated problem and the UI records deliberate user responses distinctly from navigation.
- **Confidence:** Medium.

### F7 — Completion and Topic maintenance attribution differs materially from current main

- **Source evidence:** In the pinned source, `src/db.js` queues a `task-completed` activity event when an existing task transitions from open to done. The inspected `src/tools/tasksTool.js` dependency list and task-completion handlers do not include a Topic lookup or `onTopicActivity` callback. Checklist child completion is stored on the parent task; the source's task-level completion is guarded by `canCompleteTask`.
- **Runtime status:** Task completion activity is live at the database layer. A direct task-to-Topic maintenance event path was not found in the inspected source Tasks runtime.
- **Main comparison:** Current `main` explicitly injects `getAllTopics` and `onTopicActivity: handleTopicMaintenanceEvent` into `initTasksTool` in `src/main.js`. Current `src/tools/tasksTool.js` calls `buildTaskMaintenanceEvent` and forwards the event after a task transitions to complete; `src/tools/topicMaintenance.js` builds the event and `src/tools/topicsModel.js` appends maintenance revision evidence. This is an existing main capability and is materially more explicit than the pinned source path inspected.
- **Novelty:** Already present on main; main is superior for explicit task-to-Topic attribution.
- **Learner/product value:** Completion of homework or a revision task can update Topic maintenance only when the task has a meaningful Topic association and completion is real. The event should retain source attribution rather than silently treating any task edit as revision.
- **Cost and risks:** Task completion is not always learning: administrative tasks, group work, or generic tasks must not automatically count as Topic revision. Parent completion should not double-count every child unless the evidence contract explicitly defines that.
- **Recommendation:** ACCEPT FOR INDEPENDENT REIMPLEMENTATION as an attribution invariant; keep current main's explicit Topic association/event path and do not infer learning from every task completion.
- **Confidence:** High.

### F8 — Current main's task model has capabilities that should not be mistaken for source regressions

- **Source evidence:** Not applicable as a source-only feature; this is a comparative finding from current main.
- **Runtime status:** Current main Tasks UI is registered in `src/main.js` and receives Topic dependencies. Current `src/tools/tasksTool.js` supports notes, links, subtasks or repeated progress, fixed date/time fields, recurring commitment time ranges, task-level timer links and subtask attribution. Current `src/db.js` normalizes `fixedStartDate/fixedStartTime/fixedEndDate/fixedEndTime`, `subtasks`, `progress`, `timeEntries` and `topicIds`.
- **Main comparison:** These capabilities are present in current main and should be treated as the baseline, not as missing features to reintroduce from PR #24.
- **Novelty:** Already present on main; distinct from source checklist work intervals.
- **Learner/product value:** Fixed date/time fields support actual fixed commitments, unlike a date-only due date. Subtasks/progress and linked timer history give users a lighter task decomposition option without the source's full work-interval confirmation state machine.
- **Cost and risks:** Current model already has several task decomposition concepts (subtasks and progress) plus estimate/effort fields. Adding another checklist mode risks duplicate semantics and migration/persistence complexity. Clarify whether “fixed slot” describes a genuinely immovable appointment or merely a preferred work window; the database comment calls it “flexible”, so the UI/semantics need a single unambiguous contract.
- **Recommendation:** DEFER additional task decomposition until a user-facing distinction is demonstrated. Do not replace or discard current main capabilities on the basis of the source audit.
- **Confidence:** High.

## Missing, misleading or unproven claims

- The source UI's “Classroom” control is explicitly disabled and described as a future integration; there is no live homework import path established here.
- A date-only task due date is a deadline, not a fixed appointment or a scheduler time slot. In the pinned source, recurring commitments likewise have recurrence dates but no time-of-day/duration in `commitmentsModel.js`.
- The existence of `commitmentWorkloadPolicy.js`, `todoEssentialWorkloadPolicy.js` and `schedulerTodoFinishPolicy.js` does not prove their complete runtime wiring. The exact consumer call path and user-facing response writes remain unverified.
- The source's effort estimates are based on learner-confirmed wall-clock intervals, not independently verified focused work.
- The source's task-to-Topic maintenance attribution was not found in the inspected Tasks runtime; current main does have it.
- The source's `shouldAutoCredit` helper describes a threshold, but the event producer and its exact threshold contract belong to the Memory lane.
- Tests and documentation may describe intended invariants, but this report's runtime claims are based on production call paths. I did not execute tests or conduct a browser acceptance pass.

## Regressions and unnecessary complexity

- The source has a large interval state machine and append-only event history for a narrow task-effort-estimation feature. That complexity is only justified if estimates materially improve workload decisions.
- Checklist work timing is attached to child items, while current main has subtasks/progress and task-level timer entries. Adding both without choosing one clear decomposition model would create overlapping concepts.
- Suggestion-response event history is a separate layer from task completion/progress and should not become another source of truth for task state.
- “Essential” and “scheduled” are separate axes: an essential task is not necessarily time-estimable or schedulable. Any UI that collapses these into a single priority/status badge would mislead.
- Current main's task/commitment models are already richer in fixed time and Topic association. This audit does not establish that the source's narrower models are preferable.

## Cross-lane referrals

- **P4 — Scheduler and workload:** F5 and F6. Verify whether the essential-work candidate policies and Todo finish/response policies have a complete Scheduler runtime consumer, and whether they influence actual workload selection or only produce unused data.
- **P2 — Topics and curriculum:** F7. Reconcile task completion as maintenance evidence with Topic association, and prevent non-learning task completion from counting as revision.
- **P6 — Persistence and ecosystem:** F3 and F6. Review append-only task interval/response histories, transaction guards, sync-outbox payloads, deletion semantics and recovery after interruption.
- **P1 — Memory and learning evidence:** F2. Verify the study-complete event's graded/first-pass threshold and whether one event should credit one commitment.

## Questions requiring owner decision

1. Should Tasks retain only the current main subtasks/progress model, or is there a distinct learner need for a separate checklist with confirmed work-time evidence?
2. Should high-importance due/overdue tasks automatically enter an essential-work floor, or should only explicit learner overrides do so?
3. Is recurring study completion sufficiently evidenced by a Memory session to auto-credit one matching commitment, and should subject-free fallback matching be allowed?
4. Is a repeated Scheduler suggestion sufficiently intrusive to justify durable opened/deferred/dismissed response history?

## Verification limitations

- Audited the pinned source SHA and compared against current main SHA `94073ec0d82ebee50da175dda1c016df60bdce73`.
- Inspected the listed production modules and key Tasks, database, launchpad and Topic call paths. The source Scheduler's complete orchestration call graph was not exhaustively traced; policy modules whose consumer was not located are marked uncertain rather than assumed live.
- Did not execute the source or current-main test suites, perform browser/device acceptance, inspect remote backend conflict resolution in depth, or verify real-world learner outcomes.
- No product code, tests, workflows, schemas or source branches were modified. This report is the only intended file change.
