# NeuroNet manual rebuild — master tasklist

**Status:** working source of truth for the owner-led rebuild  
**Created:** 22 December 2026  
**Approach:** extract value from the existing implementation; simplify the app tools first; replace the current Scheduler with a smaller, integrated implementation; deliver in reviewable commits.

This is an implementation tasklist, not another architecture proposal. The owner remains present and approves each meaningful step. Do not run autonomous multi-feature campaigns.

## Governing objective

The existing codebase is too large and tangled to maintain confidently. Do not attempt to clean all of it in place, and do not copy its architecture into a new implementation. Reverse-engineer what it does, preserve the useful product behaviour and proven logic, record worthwhile discoveries, then reimplement those capabilities deliberately in small, comprehensible modules.

**Quality is functional correctness and useful behaviour, not line count or green-test count.** Fewer lines are desirable only when they preserve the required substance. A compact but simplistic scheduler that loses learning evidence, proper replanning or data integrity is not an acceptable simplification.

## Working rules

- One task, one focused commit, one review. The owner decides whether to continue, amend or revert before the next task.
- No bulk implementation, speculative frameworks, speculative abstractions, generic policy layers or duplicate models.
- No test-only progress presented as product progress. Tests are proportionate supporting evidence; the app must actually work.
- Each commit must leave the app in a coherent, usable state or be a narrowly scoped internal step with an immediate dependent commit.
- Before changing a feature, identify its current user-visible behaviour, data owner, callers and dependencies. Do not delete something merely because it looks complicated.
- Keep a short record of useful logic and the reason it is being retained. Do not preserve code just because an agent wrote it.
- No new feature unless it is in this tasklist or the owner explicitly adds it.
- No silent schema/data loss. Existing user data must remain readable, exportable and migratable before old code is removed.
- Do not let PR size, test count, file count or abstract completeness become the objective.
- Keep production code, UI, data model and documentation aligned. Documentation describes observed behaviour, not intended behaviour masquerading as implementation.
- A task is complete when its behaviour works in the actual app and the owner can understand the code path. Tests support that judgement; they do not replace it.

---

# Part A — establish the rebuild boundary

## A1. Freeze the existing branches
- [ ] Keep PR #24 and PR #88 unmerged while the rebuild baseline is evaluated.
- [ ] Treat PR #24 head `094214941db94d7a61c83104617d78cf279b15f0` as the current frontend release-candidate snapshot for the audit.
- [ ] Treat PR #88 head `eba6200e6d382d655843a8efad8d7d9219e01a40` as a separate, diverged scheduler experiment, not a clean continuation of PR #24.
- [ ] Do not cherry-pick or merge either branch wholesale.
- [ ] Keep PR #89 as the documentation baseline; do not put production changes into it.

## A2. Make the source inventory trustworthy
- [ ] For every existing tool, record its entry point, UI file, data stores, database APIs, imports/callers and user-visible actions.
- [ ] Mark each observed capability as: working, partially working, broken, duplicate, obsolete, or unverified.
- [ ] Separate current runtime behaviour from old documentation, proposals, test fixtures and disconnected policy files.
- [ ] Identify data that must survive the rebuild: subjects, Topics, Memory decks/cards/review history, Exam Questions/attempts, Tasks/checklists, recurring commitments, Learning Sessions, plan history, Error Log and relevant user settings.
- [ ] Produce no second sprawling audit. Update the existing tool/data-flow audit only when a material fact changes.

**Exit condition:** owner can identify what each tool does, where its data lives, and what must not be lost.

---

# Part B — debloat the existing app tools first

The current app has specialist tools. Simplify these before replacing the Scheduler so the Scheduler can depend on stable, small interfaces rather than today's large controllers.

For each tool, perform the same small loop:
1. List the user actions that genuinely matter.
2. Trace each action from UI event to persistence and any cross-tool effect.
3. Identify duplicated state, dead branches, redundant screens, speculative options and unnecessary indirection.
4. Preserve the required workflow and data; remove or merge only after proving nothing else depends on it.
5. Implement the smallest understandable version.
6. Exercise the real workflow in the app with representative existing data.
7. Record the final public interface and data contract.

## B1. Shared app foundation
- [ ] Identify the minimum shell responsibilities: navigation, active tool, subject/context, account/workspace, notifications and shared database access.
- [ ] Keep tool-specific behaviour inside its owning tool; do not let the shell become a second domain controller.
- [ ] Remove duplicate helpers and state only after tracing all callers.
- [ ] Keep local-first behaviour and explicit account/workspace boundaries.
- [ ] Preserve backup/export and migration paths before simplifying persistence.
- [ ] Keep sync as a boundary around canonical records; do not let sync logic leak into learning or scheduling decisions.

## B2. Memory
- [ ] Reduce the review path to a clear sequence: select finite work → reveal/attempt → grade → persist evidence and updated state → move to next item.
- [ ] Preserve the three current learner outcomes: `easy`, `kinda`, `didnt_know`, unless the owner deliberately changes the interaction.
- [ ] Preserve the reveal-before-grade rule; do not record a recall grade before the learner has seen the prompt/answer interaction.
- [ ] Preserve attempt identity, timestamp and useful response/dwell timing.
- [ ] Preserve the Memory scheduling update and its before/after state as source-native evidence.
- [ ] Preserve card/deck identity, import/export and editing of existing material.
- [ ] Preserve canonical Topic associations and snapshot them into historical evidence.
- [ ] Remove redundant review modes, heaps or UI options only after confirming their actual use and data implications.
- [ ] Keep Memory responsible for its own retrieval state; do not move its algorithm into the Scheduler.

## B3. Exam Questions
- [ ] Keep a straightforward question bank with subject, qualification/board context, Topic association, paper provenance, prompt, marks and mark scheme.
- [ ] Preserve question parts and structured criteria only where they add real marking value; original mark-scheme text remains visible and authoritative.
- [ ] Preserve question content versioning so an attempt remains tied to the exact question/mark scheme used.
- [ ] Preserve attempts with active answering time, confidence where supplied, marks, marking status, part-level outcomes and learner-selected lost-mark reasons.
- [ ] Preserve append-only mark corrections; correcting a mark must not rewrite the original attempt or create a fake new attempt.
- [ ] Keep scoring learner-entered. Do not add an invented automatic mark-scheme interpretation engine.
- [ ] Keep attempt history and Topic/provenance snapshots.
- [ ] Simplify queue-building and mixed-practice interfaces without losing finite, scoped question selection.

## B4. Topics and revision
- [ ] Keep one canonical Topic model under each subject; do not resurrect the retired Learning Target hierarchy.
- [ ] Preserve Topic title, description if useful, priority/weak-area state and active/archive status.
- [ ] Preserve explicit links from Memory Cards and Exam Questions/parts to Topics.
- [ ] Keep self-reported “I revised this Topic” events distinct from observed retrieval/application evidence.
- [ ] Preserve source-specific evidence distinctions; never collapse Memory grades, exam marks and self-reported revision into one unjustified mastery score.
- [ ] Do not interpret generic Mindmap links as prerequisites.
- [ ] Decide deliberately whether Quotes/Analysis need Topic links; do not build that merely for symmetry.

## B5. Tasks and recurring commitments
- [ ] Keep one-off Tasks and recurring Commitments distinct canonical concepts.
- [ ] Preserve due dates, recurrence rules and per-occurrence completion/skipped state.
- [ ] Preserve simple checklists where they help break a task into finishable work.
- [ ] Preserve confirmed effort separately from an interrupted or unconfirmed timer interval.
- [ ] Preserve learner-adjustable effort estimates; unknown effort remains unknown rather than becoming zero.
- [ ] Remove separate triage/suggestion lanes if they duplicate the Scheduler's eventual allocator.
- [ ] Keep task completion independent of learning mastery: finishing homework does not automatically prove a Topic is understood.

## B6. Tracker and Exam analytics
- [ ] Preserve the existing past-paper sitting/result and official grade-boundary workflow if it remains used.
- [ ] Preserve unique-question coverage, distinct attempts, first/latest/best comparable results, corrected-attempt counts and marks.
- [ ] Preserve subject/Topic breakdowns and lost-mark reason summaries where the underlying evidence supports them.
- [ ] Do not double-count a multi-Topic question when aggregating subject-wide coverage.
- [ ] Keep analytics read-only projections; they must not mutate attempts or source questions.
- [ ] Remove duplicate dashboards and metrics that do not support a user decision.

## B7. Error Log
- [ ] Keep one simple place to review and edit learner-recorded mistakes from Memory and Exam practice.
- [ ] Preserve links back to the originating card, question or attempt.
- [ ] Preserve learner-selected categories and notes.
- [ ] Do not claim the category is an automatic diagnosis of why the learner made the mistake.
- [ ] Remove redundant duplicate mistake records if they can be derived safely from canonical attempt/evidence data; do not discard useful user-authored explanations.

## B8. Remaining specialist tools
- [ ] Decide the minimum useful scope for Analysis, Mindmap, Journal, Timer, Scraper and Cloud Sync individually.
- [ ] Keep them specialist tools; do not force every one into the Scheduler.
- [ ] Timer aggregates are not task-level effort evidence unless explicitly linked and confirmed.
- [ ] Keep Analysis/source material and Mindmap associations only if they support actual user workflows.
- [ ] Preserve Journal data/export; platform-specific repository-backed Markdown is a separate implementation choice.
- [ ] Keep Scraper/grade-boundary retrieval separate from learning decisions.
- [ ] Keep sync observable and recoverable, but do not build a second product inside the sync screen.

**Part B exit condition:** every retained tool has a small understandable user workflow and stable data interface; redundant UI and logic have been removed without losing user data or important behaviour.

---

# Part C — extract valuable existing logic before replacing the Scheduler

These are useful discoveries to preserve as concepts or small functions. They are not instructions to retain the existing module structure.

## C1. Learning evidence
- [ ] Memory evidence is emitted by the Memory workflow at the point the learner grades a revealed item. Preserve this source ownership.
- [ ] Evidence should carry stable source/item identity, time, outcome and relevant context snapshot.
- [ ] Exam attempts should preserve the exact question-content version and mark-scheme context used.
- [ ] Keep answering time distinct from marking/review dwell time.
- [ ] Keep raw attempt and correction history; derive summaries instead of overwriting history.
- [ ] Keep learner-reported confidence, revision activity and mistake categories separate from objectively observed outcomes.
- [ ] Keep Topic evidence source-specific and explainable.
- [ ] Never infer an objective, mastery state, cause of failure or completed repair from a weak association or an unrelated event.

## C2. Scheduling and learning ideas worth retaining
- [ ] **Finite work units:** each scheduled action has a defined source/objective, intended activity and finite stopping point. No endless “study Topic” sessions.
- [ ] **Mixed practice:** Memory retrieval and Exam Question application can coexist in one session, while retaining their own evidence and outcomes.
- [ ] **Fair priority comparison:** normalise unlike source priority scales before comparing Memory and Exam candidates; never compare arbitrary raw scores directly.
- [ ] **Diminishing-return coverage:** modestly favour under-covered Topics to prevent a session being monopolised by one Topic, without overriding urgent or essential work.
- [ ] **Repair after failure:** an unsuccessful first pass can produce a bounded, explicit repair/retest action. A successful repair resolves that immediate obligation; it does not declare permanent mastery.
- [ ] **Carried-forward obligations:** unresolved work can remain visible as future demand rather than silently disappearing.
- [ ] **Uncertainty stays visible:** unknown effort, unknown availability and uncertain recall are not silently converted into precise values.
- [ ] **Source snapshots/watermarks:** a plan records which source versions/evidence it used. If material inputs change, explain staleness and replan without rewriting the old plan.
- [ ] **Explicit lifecycle:** start, pause, resume, finish and record outcomes against a specific session/action.
- [ ] **Availability correctness:** respect declared windows, fixed events and time zones; handle daylight-saving gaps/repeated times conservatively.
- [ ] **No fabricated fit:** do not shrink effort estimates or split indivisible work merely to make a plan look feasible.

## C3. Logic to treat as experimental, disconnected or not yet proven
- [ ] Do not assume PR #88's objective evidence/action policies are live: the inspected runtime paths did not wire them into the Scheduler workflow.
- [ ] Do not assume the PR #88 Scheduler-owned timeline is a whole-life timeline; it currently covers learning placements, recovery breaks, fixed events and unallocated portions of declared availability.
- [ ] Do not transplant old weighted scores, large policy registries, test harnesses or candidate-generation layers without demonstrating a concrete user-facing benefit.
- [ ] Do not revive retired Learning Targets or typed prerequisites just because historical docs/tests mention them.
- [ ] Treat retention prediction benchmarks as evidence to compare against simple baselines, not as justification for a complex predictor.

**Part C exit condition:** a short, owner-approved list of concepts and behaviours is preserved; no disconnected code is carried over by default.

---

# Part D — replace the Scheduler with one coherent system

The new Scheduler is a whole-life allocator, not the current subject-scoped learning-session planner with more policy modules bolted on.

## D1. Define the minimal shared inputs
- [ ] Fixed commitments and unavailable intervals.
- [ ] Protected reservations: sleep, meals, essential recovery and user-protected rest.
- [ ] Movable free periods with bounds, firmness and explicit standing permission.
- [ ] Flexible work: homework, learning, exam practice, marking, projects, chores and user-endorsed activities.
- [ ] Learning demand supplied by Memory, Topics and Exam Questions through stable source interfaces.
- [ ] Todo/Commitment demand supplied by Tasks through stable source interfaces.
- [ ] Known availability, unknown availability and unallocated discretionary capacity kept distinct.
- [ ] Duration/effort estimate plus confidence/range where available; null remains unknown.
- [ ] User's daily envelope: approximately four hours elapsed for the complete planned work-and-rest programme, including breaks/rest, not four hours of active work plus breaks. Treat this as a configurable planning assumption, not a universal hard-coded work quota.

## D2. Build one shared time model
- [ ] Represent every occupied interval once, with a clear owner and category.
- [ ] Distinguish active work, elapsed time, breaks/recovery, meals and transitions.
- [ ] Fixed commitments cannot move unless the user changes them.
- [ ] Protected reservations are preserved.
- [ ] Movable free periods move only within their allowed bounds and permissions; never silently erase or shorten them.
- [ ] Unknown time is not assumed free.
- [ ] Unallocated time remains visible; do not fill every gap by default.
- [ ] Enforce no overlap and no double-counting in the actual planner, not merely in a test model.

## D3. Build one allocator, not several competing queues
- [ ] Convert source records into finite candidate actions while preserving their source identity and evidence semantics.
- [ ] Put homework, learning, exam questions, marking, projects, chores and other endorsed work into one demand/capacity view.
- [ ] Avoid duplicate learning demand when homework already provides genuine retrieval/application evidence.
- [ ] Prioritise hard validity and deadlines first; then learning consequences, latest-safe-start, sustainability/recovery, user reservations, goals, resilience and plan stability.
- [ ] Reject invalid plans; remove dominated alternatives; do not disguise incomparable trade-offs behind an arbitrary universal weighted score.
- [ ] Keep candidate generation and scheduling decisions explainable in ordinary language.
- [ ] Select a useful finite programme and leave spare time when demand does not justify filling it.

## D4. Allocate work and recovery together
- [ ] Place work in suitable windows with meaningful chunk sizes and prerequisites.
- [ ] Place breaks and recovery as actual intervals on the same timeline.
- [ ] Adapt work/rest distribution using learner evidence and reported readiness; do not hard-code one universal ratio.
- [ ] Preserve meals and transitions as real elapsed time.
- [ ] Avoid large uninterrupted blocks by default; use smaller sessions where they improve execution and retention.
- [ ] Do not automatically convert every available/free period into work.

## D5. Rolling horizon
- [ ] Next seven days: exact clock-time placement where availability is known.
- [ ] Weeks two to six: dated/day-part allocation, recurring commitments, milestones and forecast demand without false precision.
- [ ] Longer horizon: goals, milestones and fixed events; increase precision as dates approach.
- [ ] Replan the horizon as new commitments, work and learning evidence arrive; preserve completed history.

## D6. Respond to reality
- [ ] **Overrun:** use actual elapsed time and actual progress separately; update remaining effort from evidence; replan from the real current time.
- [ ] Preserve fixed commitments, protected rest and required recovery during replanning.
- [ ] Use genuine slack or permitted movable periods before displacing protected time.
- [ ] Move/split work only at meaningful boundaries; never fabricate capacity.
- [ ] If the plan is infeasible, show the shortfall and the real choices; do not silently drop obligations.
- [ ] **Early finish:** release unused time; restore rest/free time or pull forward a suitable next action only when justified. Do not increase workload automatically.
- [ ] **Cancellation/lost availability:** remove only the unavailable window and reallocate the affected work across the horizon.
- [ ] **Repeated deferral:** distinguish avoidance, unrealistic estimates, low priority and unavailable capacity; do not endlessly reschedule the same item unchanged.
- [ ] **Plan stability:** do not reshuffle the whole programme for tiny changes. Explain material changes.

## D7. Learning lifecycle and adaptation
- [ ] New content can move through acquisition, reconstruction, retrieval, correction, consolidation, maintenance, reactivation and application.
- [ ] Choose the next action from evidence and current learning state, not from a fixed flashcard-only model.
- [ ] Failed retrieval should trigger a proportionate repair action and a retest; repeated failure should change the estimate/interval cautiously.
- [ ] Repeatedly successful retrieval should gradually extend intervals where evidence supports it.
- [ ] Preserve uncertainty about when forgetting occurred; user metacognitive reports can narrow the interval between last confident recall and observed failure.
- [ ] Distinguish “completed this session”, “repaired for now” and “durably mastered”.
- [ ] Keep exam questions and mark-scheme feedback as application evidence, not just another flashcard grade.
- [ ] Keep the daily/weekly work target finite; no endless drill queue.

## D8. User-facing Scheduler
- [ ] Show one readable timeline with work, rest, fixed events, movable free periods and unallocated time.
- [ ] Make each item understandable: what, why now, duration/uncertainty, source and what counts as done.
- [ ] Let the user correct estimates, availability, priority and protected periods.
- [ ] Let the user accept, move, defer or reject recommendations without losing source data.
- [ ] Make replanning visible and explain what changed and why.
- [ ] Show infeasibility honestly; never present a mathematically impossible plan as complete.

**Part D exit condition:** the actual app builds and maintains a coherent, non-overlapping rolling timeline across learning, Todo and life commitments, schedules recovery/free time, and responds correctly to ordinary disruptions.

---

# Part E — integrate with the wider NeuroNet ecosystem

- [ ] Memory remains the owner of Memory cards, recall outcomes and Memory scheduling state.
- [ ] Exam Questions remains the owner of question versions, attempts, marks, marking corrections and application evidence.
- [ ] Topics remain the shared curricular identity linking learning sources.
- [ ] Tasks remains the owner of one-off tasks, checklists and recurring commitments.
- [ ] Tracker remains a read-only analytics consumer of canonical exam records.
- [ ] Error Log remains a learner-editable view of mistakes linked to their source.
- [ ] Journal/Analysis/Mindmap remain optional context tools; they do not become mandatory scheduler dependencies.
- [ ] Timer data is used as effort evidence only when it is linked to a real activity and confirmed.
- [ ] Sync transports canonical records and handles conflicts; it does not own scheduling policy.
- [ ] Local-first operation remains useful without network access.
- [ ] Native and browser workflows use the same clear domain contracts where practical; platform-specific capture/storage is kept at the edge.
- [ ] Every integration has one owner and one direction of authority. Avoid two tools independently writing the same fact.

---

# Part F — manual implementation order and commit discipline

This is the intended order, not a demand to create a large branch or implement every item in one campaign.

1. [ ] **Tool inventory and data protection:** establish the baseline and verify backup/export/restore of real records.
2. [ ] **Shell simplification:** remove only proven duplication and unnecessary routing/state complexity.
3. [ ] **Memory simplification:** deliver one reliable review-and-evidence workflow.
4. [ ] **Exam Questions simplification:** deliver one reliable capture → attempt → mark → history workflow.
5. [ ] **Topics simplification:** deliver stable Topic ownership and source links.
6. [ ] **Tasks simplification:** deliver tasks, recurring commitments and trustworthy confirmed effort.
7. [ ] **Tracker/Error Log simplification:** retain useful views without duplicate domain state.
8. [ ] **Other tools:** simplify or explicitly defer each remaining specialist tool.
9. [ ] **Freeze old Scheduler:** document its actual behaviour and the exact data/session history that must remain readable.
10. [ ] **New Scheduler foundation:** shared time model, source adapters and user-editable availability/reservations.
11. [ ] **First working allocator:** schedule a small set of real finite work items into one non-overlapping day with real breaks.
12. [ ] **Learning integration:** add Memory retrieval and Topic actions, preserving source evidence.
13. [ ] **Exam integration:** add question practice, marking and repair actions.
14. [ ] **Todo integration:** allocate homework/tasks and recurring commitments in the same capacity model.
15. [ ] **Rolling week:** expand to seven days and then lower-precision future horizons.
16. [ ] **Replanning:** handle overrun, early finish, cancellation, overload and repeated deferral.
17. [ ] **Adaptation:** calibrate estimates and retrieval intervals from actual evidence.
18. [ ] **Wider ecosystem:** connect Tracker, Error Log, Journal/context and sync through the stable domain interfaces.
19. [ ] **Migration and retirement:** migrate required history, remove obsolete Scheduler paths only after the new workflow is proven with real data.
20. [ ] **Release:** verify the user can use the integrated system without needing an agent to explain or repair it.

A commit should normally implement one user-visible capability or one necessary data contract. Avoid splitting a coherent small feature into many ceremonial commits. A useful target is a manageable sequence of owner-reviewed commits, not a quota to hit.

---

# Part G — practical acceptance, not test inflation

For each meaningful capability:
- [ ] Start the app and exercise the actual UI.
- [ ] Use representative real or safely copied data.
- [ ] Confirm the expected record is saved and survives reload.
- [ ] Confirm linked tools see the correct canonical record.
- [ ] Confirm failures/unknowns are handled honestly.
- [ ] Confirm existing data is not silently changed or lost.
- [ ] Add a small regression test for a concrete failure that could recur, where the test is cheaper than repeatedly checking manually.
- [ ] Do not add broad test matrices, synthetic frameworks or hundreds of tests unless a demonstrated risk justifies them.

The Scheduler must at minimum be walked through manually with:
1. A normal day containing fixed events, work, meals, breaks and free time.
2. A task overrunning while a later fixed event remains protected.
3. An early finish that returns time rather than inventing extra work.
4. A day losing availability.
5. More work than available capacity, with a visible shortfall.
6. A week containing school/recurring commitments, homework, Memory retrieval and Exam practice.
7. A failed learning attempt that creates bounded repair and later retest.
8. A changed source record that makes a saved plan stale without rewriting history.
9. Unknown effort/availability that remains explicitly unknown.
10. A plan with no useful next action that leaves time unallocated.

---

# Part H — explicitly do not rebuild

- [ ] No universal black-box weighted score for every decision.
- [ ] No separate Learning Target hierarchy beside Topics.
- [ ] No prerequisite graph unless a concrete user need and reliable data source justify it.
- [ ] No automatic mark-scheme AI scoring engine.
- [ ] No retention predictor more complex than its demonstrated improvement over simple baselines.
- [ ] No scheduler-owned copies of Memory/Exam/Task source records.
- [ ] No duplicated Todo queue and Scheduler queue competing to allocate the same work.
- [ ] No elaborate generic policy/plugin framework for a single-user app.
- [ ] No speculative cloud architecture, background agent or periodic sync expansion.
- [ ] No massive test-only PRs used as a proxy for implementation.
- [ ] No new dashboard/metric unless it changes a user decision.
- [ ] No automatic filling of every minute.
- [ ] No claim that a design, isolated policy or passing test means the user-facing feature exists.

---

# Reference material and source snapshots

These are supporting references, not separate tasklists:

- [Requirements and ecosystem baseline](../scheduler-redesign/14-user-requirements-and-ecosystem-baseline.md) — original full expression of the target behaviour and constraints.
- [Existing app tools and data-flow audit](../product/EXISTING-APP-TOOLS-AND-DATA-FLOW-AUDIT.md) — reverse-engineered current tools, persistence, actual Scheduler boundary and PR branch findings.
- [Scheduler algorithm map](../scheduler-algorithm-map.md) — detailed source-traced current Scheduler behaviour on PR #88; treat it as a historical snapshot, not target architecture.
- [Release 86 audit](../release-86-audit.md) — large historical file audit; useful for targeted source tracing, not a rebuild plan.
- PR #24: https://github.com/AIGsniperYt/neuronet/pull/24
- PR #88: https://github.com/AIGsniperYt/neuronet/pull/88
- PR #89: https://github.com/AIGsniperYt/neuronet/pull/89

## Completion principle

The rebuild is successful when the owner has a smaller app whose retained tools work, whose data is understandable and safe, and whose Scheduler makes good real-world decisions across learning, tasks and life. It is not successful merely because the codebase is smaller, the tests are green, or every checkbox is ticked.
