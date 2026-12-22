# NeuroNet — Scheduler requirements and ecosystem integration baseline

**Purpose:** A consolidated record of the useful requirements, decisions, constraints and ideas established in previous scheduler discussions. This is a working baseline for implementation, review and commit-by-commit development.

This is not a new design proposal. It records what the system is supposed to achieve. Do not turn every sentence into a separate subsystem, policy, abstraction or file.

---

# Product-wide principle: offload the user's mental workload

The Scheduler is not the whole product vision. NeuroNet as a whole should serve as an external system that remembers, organises, monitors and coordinates the user's learning and responsibilities, so the user does not have to keep every task, deadline, review, unresolved issue, estimate and next decision in their head.

This includes low-friction capture; reliable retrieval; connected context across tools; monitoring of due, neglected, unfinished and changing items; sensible next-action selection; adaptation when reality changes; and clear explanations with user control. It applies to learning, homework, projects, chores, commitments, appointments, goals, progress and follow-ups—not only Topics or study scheduling.

For every feature, ask whether it removes a real cognitive burden or provides another clearly justified user outcome. Preserve user agency, protected time and the ability to correct the system. Do not confuse collecting data or displaying dashboards with actually taking responsibility for the resulting follow-through.

# 1. What the scheduler is

The Scheduler is a whole-life time-allocation system. It is not a Todo list with dates, a priority queue, a calendar slot filler, an independent revision reminder, or a collection of competing planners.

It must understand the user's obligations, available time, commitments, learning requirements, deadlines, capacity and recovery needs. It decides what happens, when, for how long, what precedes/follows it, where breaks and recovery belong, what can move, what is protected, how to respond when reality changes, and what cannot fit.

**Everything competes for the same finite supply of time.** Homework, learning, revision, exam questions, projects, chores, commitments and rest cannot be planned as though they have independent capacity. The output must be a coherent usable timeline, not a collection of suggestions.

# 2. Workload assumptions

An established planning assumption is an approximately **four-hour elapsed daily programme, including work, breaks and rest**. It does not mean four hours of active work plus additional breaks. Active work/rest balance is adaptive and evidence-based, not a hard-coded ratio or mandatory workload. Four hours is an approximate envelope, not a requirement to fill every minute.

Distinguish active work, short breaks, longer recovery, meals, transitions, personal/free time and unallocated time. More work is not automatically better.

# 3. Inputs and time categories

## Fixed commitments
School, lessons, appointments, immovable responsibilities, events and travel that genuinely occupies time. They may have exact times, uncertain times, recurring patterns or unknown duration. Missing information remains unknown; it is never silently treated as zero.

## Protected reservations
Sleep, meals, user-protected rest, important personal commitments and recovery the user does not want displaced. These are not ordinary tasks competing for priority.

## Movable free periods
Free time is not automatically expendable capacity. A reservation can have preferred time, earliest/latest bounds, duration/range, firmness, permission to move or split, sequencing/adjacency requirements and purpose.

- **Hard:** never move without explicit user change.
- **Firm:** preserve unless the user gives permission.
- **Soft:** may move with standing permission when there is a concrete advantage.
- **Scheduler-flexible:** may be repositioned automatically within agreed bounds.

Never silently erase or shorten free time to make a plan appear feasible.

## Flexible work
Homework, assignments, new learning, reconstruction, retrieval, consolidation, repair, retesting, application, exam questions, marking, projects, supercurriculars, chores and other user-endorsed activities. Use available deadlines, importance, effort, uncertainty, difficulty/energy, dependencies, divisibility, suitable windows, latest-safe-start and deferrability. Not every record has every field. Do not invent missing data.

An inbox reminder is not necessarily a work obligation. Convert it into actual work only when appropriate.

## Unallocated and unknown time
Time without a justified assignment remains available. Unknown availability is not free time. The scheduler must be able to leave time unallocated.

# 4. One allocation problem

Do not allocate one category first and give another category the leftovers. The previous sequential pattern—selecting Memory and Exam Question work, then allocating Topics from residual capacity—is not holistic scheduling.

Todos/homework, Memory, Topics, Exam Questions, projects, responsibilities and rest must be considered together. Consider the consequences of allocating time to one obligation instead of another.

Examples:
- An assignment due tomorrow may outweigh a distant retrieval.
- A topic approaching a forgetting threshold may outweigh an ordinary low-consequence Todo.
- Homework that genuinely involves retrieval/application can advance learning too.
- An exam question may expose a weakness and create follow-up work.
- A long task may need an earlier start despite a lower immediate priority.
- Work that can safely wait should not automatically displace recovery.

Priority, urgency, importance, effort and elapsed duration are different things. A short task with severe consequences can outweigh a long task. A difficult task may need a better window, not merely a higher score. Dependencies and latest-safe-start constraints can matter more than generic ranking. Do not reduce every decision to one arbitrary weighted score.

# 5. Learning ecosystem integration

The learning system determines **what learning activity is needed and why**. The Scheduler determines **when it can realistically happen**. Do not reinvent learning semantics inside the Scheduler.

The learning lifecycle includes acquisition, initial reconstruction, retrieval, consolidation, maintenance, reactivation, repair, retesting and application. Exposure or task completion alone does not prove mastery.

The user's learning method is:

**UNDERSTAND → RECONSTRUCT → TEST → FAIL → WHY → PATCH → RETEST → MIX → ITERATE**

“Learnt” means reliable performance, not partial familiarity.

## Memory
Memory supplies item-level evidence and due retrieval work: prior outcomes, confidence, accuracy, time since successful recall, retention estimates, uncertainty, forgetting evidence and unexpectedly strong retention. The Scheduler places finite resulting actions alongside all other obligations.

Calibration should respond to outcomes:
- Repeated earlier-than-predicted failures cautiously shorten relevant intervals.
- Repeatedly stronger/later successful recall cautiously lengthens them.
- Adjust gradually and locally.
- Metacognitive reports can narrow the uncertain interval between last confident recall and observed failure.
- Returning to a previous parameter after tuning may indicate convergence, not regression.

Do not build an unnecessarily elaborate model of cognitive development. Use observable evidence.

## Topics
Topics participate in the same allocation as all other work; they are not scheduled only from leftover capacity. A topic may need initial learning, reconstruction, retrieval, consolidation, repair, application or maintenance. The learning system selects the next action from evidence.

## Exam Questions
Exam questions are not just flashcards. Consider question/sub-question structure, marks, topic/objective relationships, time, attempts, marking, feedback, lost marks and mistake type. Distinguish knowledge gaps, misunderstanding, application problems and careless execution where evidence supports it.

Preferred workflow: attempt → self-mark against the mark scheme → identify lost marks/reasons → record evidence → let the learning system determine follow-up. Marking is part of workload. Distinguish easy marks from marks demonstrating understanding where possible. Completion does not imply mastery.

## Homework
Homework is also learning when it involves retrieval, reconstruction, application, problem-solving, correction or new learning. Recognise genuine learning evidence and avoid duplicate revision. Completion alone does not prove mastery.

## Finite learning actions
Avoid endless revision instructions. Actions need a defined scope and stopping condition: reconstruct a defined section, attempt a defined set of questions, retest failed items, correct a misconception or apply a concept. Prefer finite content targets over arbitrary time targets where possible. Time estimates are still needed for allocation.

# 6. Todo and obligation integration

Todos, homework and learning obligations share the same planning process. Distinguish inbox reminders, actual obligations, work tasks, completion and recurring commitments.

For actual work, use deadline, importance, duration/remaining effort, uncertainty, difficulty, dependencies, deferrability and consequences of delay. Unknown duration is not zero. Recurring commitments may have frequency but unknown time/duration; preserve uncertainty rather than pretending exact placement is possible. Expose obligations that cannot yet be allocated.

# 7. Time, capacity and duration

Distinguish active effort, elapsed duration, breaks, recovery, transitions, waiting, availability and uncertainty. A 30-minute effort may occupy longer elapsed time if preparation, transition or recovery is needed. A 15-minute break occupies 15 real minutes.

Capacity is not simply empty minutes. It depends on commitments, available windows, workload, difficulty, recovery, transitions, deadlines, dependencies and sustainable limits. Do not manufacture capacity or hide overload by compressing durations unrealistically. If demand exceeds capacity, identify the shortfall.

Unknown effort is not zero effort. Uncertain availability is not free availability. A forecast is not an exact appointment. Use ranges/uncertainty where appropriate and refine as evidence arrives.

# 8. One shared timeline

Every occupied interval has one owner. No overlaps and no double-counting.

The timeline accounts for fixed commitments, protected reservations, movable free periods, flexible work, breaks, meals, recovery, transitions, unallocated capacity and unknown availability. Breaks are actual scheduled intervals, not advisory metadata.

Illustrative four-hour programme:

| Time | Activity |
|---|---|
| 16:00–16:30 | Maths |
| 16:30–16:40 | Break |
| 16:40–17:10 | Biology reconstruction |
| 17:10–17:25 | Rest/snack |
| 17:25–17:55 | Chemistry questions and marking |
| 17:55–18:15 | Meal/decompression |
| 18:15–18:45 | Homework |
| 18:45–18:55 | Break |
| 18:55–19:25 | Maths errors and retest |
| 19:25–19:40 | Rest/walk/reset |
| 19:40–20:00 | Flexible personal project/free time |

This is an example, not a prescribed timetable or fixed work/rest ratio. Work, breaks, meals and free time all occupy the same timeline.

# 9. Replanning when reality changes

A schedule is a living plan.

## Overrun
Record actual elapsed time separately from progress; update remaining effort from evidence; replan from the actual current time; preserve fixed commitments, protected reservations and necessary recovery; use legitimate slack or authorised movable free time; avoid blindly cascading every later activity; split only at meaningful boundaries; never silently erase breaks. If infeasible, expose the shortfall.

## Early finish
Release unused time. Restore free time/recovery where appropriate. Pull forward a suitable activity only where justified. Do not automatically increase workload or treat every saved minute as work capacity.

## Cancellation/lost availability
Recalculate the remaining horizon, reallocate affected work, respect deadlines/dependencies and protected periods, avoid unnecessary cascading, and expose what no longer fits.

## Repeated deferral
Treat repeated postponement as evidence that the plan may be wrong: unrealistic duration, poor window, excessive workload, missing prerequisite, unclear task, competing obligation or incorrect importance/urgency. Respond to the likely cause; do not move the same task to tomorrow indefinitely.

## Stability
Avoid unnecessary rearrangement. Replanning needs meaningful new information or a real improvement. Do not disrupt a workable plan for a marginal score difference.

# 10. Planning horizons

- **Next 7 days:** exact clock times where known; concrete sessions, commitments, breaks/recovery, deadlines, movable periods and replanning.
- **Weeks 2–6:** dated/day-part allocations, recurring commitments, milestones, forecast demand and less false precision where availability is unknown.
- **Longer term:** goals, milestones, fixed events and recurring patterns.

Become more precise as the period approaches. Plan the week jointly, not as independent days.

# 11. Decision quality

First reject invalid schedules. Validity includes no overlap/double-counting; respecting fixed commitments, authority and consent; prerequisites; suitable windows; real breaks/meals/transitions; sustainable workload; honest unknowns; protected recovery/free time; and a realistic disruption path.

Then compare valid allocations using consequences: deadlines/opportunities, learning consequences, latest-safe-start/bottlenecks, workload/recovery, reservation displacement and consent, goal progress, resilience, plan churn and unallocated margin.

Do not force every consideration into one universal weighted score. Mathematical precision does not make unsupported judgement correct. Significant decisions should have a reason expressible in ordinary language.

# 12. Wider NeuroNet ecosystem integration

The Scheduler must work with actual app workflows and canonical data:

- **Memory:** item-level learning evidence and due retrieval; Scheduler allocates finite actions.
- **Topics:** curricular structure for learning/reconstruction/maintenance/application; participates in shared capacity.
- **Exam Questions:** assessment/application evidence, marks, mistakes and follow-up needs; Scheduler allocates attempts, marking and repair.
- **Todos:** obligations, homework, deadlines and non-learning responsibilities; Scheduler determines which require work and where they fit.
- **Commitments/availability:** recurring and one-off commitments, protected periods, movable free time and known availability; missing availability is not free time.
- **UI:** users must see, understand, edit and act on the plan. They need to view timelines, unscheduled work, conflicts/overload, add/update obligations, record completion and actual duration, report changed availability, protect/move free periods, correct estimates and see consequences.
- **Persistence:** retain enough information to reconstruct the current schedule, record outcomes, replan, preserve user decisions and explain allocations. Avoid elaborate data architecture without functional need.
- **Provenance:** expose relevant evidence, estimates, constraints, preferences/permissions and reasons for placement/deferral. Keep this proportionate; audit infrastructure must not overshadow the product.

Established platform constraints:
- Browser NeuroNet uses IndexedDB/local storage.
- Native app uses repository-backed Markdown for substantial local journal, task and media data.
- Plasma Quick Capture already works by saving to a configured folder; polish and integrate with triage, do not turn it into another application.
- Do not rebuild NeuroNet inside an applet.
- Keep background sync low: edits, sign-in pull, tab close and power-off are preferred to frequent periodic sync.
- Qt is the chosen native host; avoid unnecessary Electron expansion.

# 13. Functional requirements

These are user-visible capabilities, not separate subsystem mandates.

1. Read actual NeuroNet obligations.
2. Distinguish fixed commitments from flexible work.
3. Distinguish protected rest from movable free time.
4. Consider homework, Todos, Memory, Topics and Exam Questions together.
5. Derive finite next actions from learning evidence.
6. Estimate and allocate realistic durations.
7. Recognise deadlines, urgency, importance and dependencies.
8. Produce a coherent daily timeline.
9. Plan a week jointly.
10. Include breaks, meals, recovery and transitions as actual intervals.
11. Never double-book time.
12. Never invent availability or effort.
13. Never silently discard obligations.
14. Allow time to remain unallocated.
15. Preserve free time and move it only within authorised limits.
16. Respond to overruns.
17. Respond to early finishes.
18. Respond to cancellations and changed availability.
19. Identify infeasible workloads.
20. Show what does not fit and why.
21. Use actual outcomes to improve estimates.
22. Avoid unnecessary schedule churn.
23. Expose understandable reasons for significant decisions.
24. Let the user interact with and correct the plan in the app.

A requirement is not complete because a policy file or test exists. It is complete when the behaviour works in the actual application.

# 14. Representative real-world scenarios

Use these to evaluate actual behaviour, not to justify a huge test suite:
- Normal day with school, homework, learning, breaks and free time.
- Several fixed commitments.
- Protected rest.
- Scheduler-flexible free period.
- Task overrun; early finish; overrun before fixed event.
- Uncertain task duration.
- Homework and learning competing in one week.
- Recurring commitment with known time; recurring commitment without known time.
- Retrieval due; exam question reveals weakness; homework already provides retrieval/application.
- Indivisible task versus fragmented windows.
- Lost day/disruption.
- Workload exceeds capacity.
- Unknown-duration task.
- No useful next action.
- Repeatedly deferred task.
- Several movable free periods.
- Marginal improvement that would cause excessive churn.
- User report contradicts predicted learning interval.

# 15. Development constraints: anti-bloat

The previous approach produced excessive commits, policies, abstractions, tests, documentation and infrastructure without enough integrated app functionality. The result became difficult for humans and agents to understand and maintain.

Avoid:
- Too much abstraction and disconnected policies.
- Infrastructure without concrete functional use.
- Tests whose purpose is merely to make a suite green.
- Duplicate/overlapping responsibilities.
- Repeated redesign instead of delivery.
- New tools that duplicate existing workflows.
- Large collections of unexplained changes.
- Claims of functionality based on isolated helper tests.
- Silent replacement of working behaviour with older code.

Rules:
1. Prefer the smallest implementation that genuinely satisfies the requirement.
2. Reuse existing working code where sensible.
3. Remove duplication rather than wrapping it in another abstraction.
4. Do not create a policy for every small decision.
5. Do not build infrastructure without a concrete functional use.
6. Use tests to check important behaviour, not as a substitute for implementation.
7. Manually inspect actual application behaviour.
8. Keep changes small enough for a human to understand and review.
9. Every commit has a concrete purpose and observable result.
10. Do not introduce unrequested features.
11. Do not endlessly redesign sufficient requirements.
12. Do not silently revert or reset to an older state.
13. Do not claim a feature works because a helper or isolated test works.
14. Do not create more documentation unless it helps implementation/maintenance.

The user prefers a comprehensible commit history and a manageable development process, with an approximate target of no more than 100 meaningful commits—not a quota that encourages splitting trivial work.

Progress means a real workflow works, the app displays and supports an allocation, the user can interact with it, and changed circumstances produce a sensible revised plan. Progress does not mean more documents, policies, abstractions, tests, lines of code or theoretical completeness.

# 16. Explicit non-goals

This baseline does not request a universal AI planner, prediction of every human circumstance, exhaustive psychological modelling, elaborate optimisation infrastructure before a working scheduler, separate planners for every feature, scheduling every reminder, filling every minute, forcing exact times onto uncertain commitments, treating every learning event as mastery, treating every Todo completion as learning, endless approval of theoretical redesigns, or a huge test suite while the app remains functionally incomplete.

Be accurate where it matters, honest about uncertainty, adaptive when reality differs, and simple enough to understand and maintain.

# 17. Definition of a useful first scheduler

The first useful version:
- Reads actual NeuroNet data.
- Understands real availability and commitments.
- Considers learning and non-learning obligations together.
- Allocates work and recovery on one timeline.
- Produces a realistic daily and weekly plan.
- Handles ordinary disruptions.
- Preserves protected time and authorised flexibility.
- Shows what cannot fit.
- Allows the user to correct the plan.
- Persists and updates the result in the application.

It does not need to solve every future enhancement before becoming useful. It must be a real, integrated feature, not disconnected infrastructure.

**Final principle: build the scheduler the user can actually use. Do not build an increasingly elaborate description of a scheduler that does not yet exist.**
