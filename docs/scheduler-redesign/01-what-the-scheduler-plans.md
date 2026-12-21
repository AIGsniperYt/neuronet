# Stage 1 — What the Scheduler plans

Status: **working proposal; not approved for implementation**  
Purpose: define the smallest useful planning model. This is deliberately practical: it should solve the learner's day, not create an elaborate theory.

## 1. The central proposal

The Scheduler should plan **bounded work sessions against real outstanding work**.

It should not primarily schedule abstract hours, generic productivity targets, or every source record as if it were a calendar appointment. It should answer:

1. What work is actually outstanding?
2. What deserves attention next, considering deadlines, importance, learning value and available time?
3. What is a useful, finite piece of that work to do now?
4. When can that piece realistically happen?
5. What remains after the learner stops?

The basic chain is:

`Outstanding work → choose a useful next piece → create a bounded session → learner works → record progress → plan again`

The Scheduler may plan several sessions together, but each session must remain understandable and independently actionable.

## 2. Four practical concepts

### A. Work to be done (the obligation)

The real outcome or responsibility that remains outstanding.

Examples:
- finish the biology homework questions due tomorrow;
- prepare an essay due Friday;
- review a set of due Memory cards;
- practise a particular Exam Question;
- revisit a weak Topic.

The source record remains owned by its existing tool where possible. The Scheduler should not create a duplicate homework database just to plan homework.

### B. A piece of work (the next useful amount)

A manageable portion of an obligation that can be attempted in one sitting.

Examples:
- answer questions 1–4;
- plan the essay introduction;
- draft one paragraph;
- retrieve a selected set of cards;
- attempt one exam question and mark it.

A piece can be learner-defined, derived from an existing checklist, or proposed by the Scheduler where the work can sensibly be divided. The system must not invent false precision: if it cannot identify a meaningful subtask, it can simply schedule a focused attempt on the whole task for a limited period.

### C. A work session (the bounded opportunity)

A finite period in which the learner focuses on one piece or a coherent group of small pieces.

A session has:
- an intended activity or scope;
- a planned duration or clear stopping condition;
- a start/stop state;
- progress and remaining-work information;
- optional timer evidence.

A session ending means the planned period ended. It does **not** mean the underlying obligation is complete.

### D. A routine (the learner's repeated intention)

A routine is an optional recurring instruction or opportunity, such as:
- "I want a homework focus period each weekday";
- "I usually do 20 minutes of Maths after school";
- "Reserve time for reading on Sunday."

A routine is not the homework itself and does not prove that homework exists or has been completed. It may:
- reserve a flexible opportunity;
- remind the learner to start a work session;
- offer that opportunity to the Scheduler to fill with the most appropriate outstanding work.

The user may also manage a recurring Todo manually and tick it off, skip it, or let it run longer. That is a valid user-controlled workflow. **Do not disallow it merely because it is not a native Scheduler object.**

## 3. Decision on the recurring-To-Do idea

**Allow it as a supported workaround and personal routine. Do not make it the required architecture.**

A recurring Todo such as "Homework focus — 20 minutes" is useful when the learner wants a simple daily prompt and is happy to choose the homework themselves. It is cheap, understandable and already fits the user's own workflow.

Its limitation is equally clear: by itself it does not tell NeuroNet which assignments exist, which is most urgent, how much remains, or whether the chosen work fits the available time. It should not be treated as a substitute for whole-workload planning.

The Scheduler should eventually be able to use a routine as a flexible opportunity and fill it with real work. But this integration is a later capability, not a prerequisite for making the basic workflow useful.

## 4. Focus length: finite by default, not fixed by doctrine

A focused 20-minute session is a strong starting option because it creates a visible boundary and can prevent a task from expanding to fill unlimited time. Three 20-minute sessions may be preferable to one unbounded hour for some work.

But 20 minutes is not a universal law. The learner should be able to choose a different duration. Some work needs longer uninterrupted attention; some tasks are naturally short; switching between sessions also has a cost.

Proposed behaviour:
- offer a short focused session as an easy default;
- allow the learner to change its length;
- do not silently extend a session when time expires;
- at the boundary, ask for a simple outcome: stop, continue for another bounded period, or reassess the remaining work;
- preserve progress when the learner stops early or overruns;
- do not label an unfinished session a failure.

The Scheduler should optimise for useful progress and a realistic workload, not maximise scheduled minutes.

## 5. Timer support

The Timer should be available from any suitable work session, not only from one category of learning activity.

A learner should be able to start a timer while doing homework, an ordinary task, Memory, Exam practice or Topic work. Where possible, the timer should be associated with the active session or source item, so the learner can later understand where time went.

However:
- timing is optional; a learner can work without starting a timer;
- elapsed time is not automatically productive effort;
- a timer stopping does not complete the task;
- time spent must not be treated as the remaining effort estimate without further evidence;
- the learner should be able to confirm or correct recorded duration;
- generic timer history that cannot be attributed to an activity may inform broad capacity estimates, but must not pretend to explain a particular task.

**Current implementation fact:** the Scheduler's source adapter currently receives Timer daily aggregates only. Those records are explicitly unattributed and do not affect scheduling. Universal per-session timer support is therefore a proposed integration, not an existing capability.

## 6. How a simple day should work

Illustrative example — not a prescribed priority formula:

The learner has 60 minutes available:
- Biology questions due tomorrow, likely 15–20 minutes;
- Chemistry homework due tomorrow, effort uncertain;
- an essay due Friday, substantial work remaining;
- due Memory reviews;
- a Topic they would like to strengthen.

A useful planner should:
1. identify the real outstanding work, including the unestimated Chemistry task;
2. explain which work is most time-sensitive and what is uncertain;
3. choose a feasible first session, rather than allocate all 60 minutes blindly;
4. offer a bounded session, perhaps 20 minutes, for a meaningful piece;
5. let the learner stop, continue or correct the estimate at the boundary;
6. update the remaining work;
7. choose the next session from the revised situation.

The precise order and split cannot be decided until the priority and capacity stages. This example establishes the required behaviour, not the scoring rules.

## 7. Minimum viable planning behaviour

The first useful version should be able to:
- read actual outstanding learning and Todo work;
- preserve deadlines and learner-declared importance;
- show missing effort estimates instead of treating them as zero;
- choose a sensible next piece of work;
- recommend a finite session length;
- let the learner start, stop early, overrun deliberately, continue or defer;
- record whether progress was made and what remains;
- keep the source task and its completion state authoritative;
- replan after meaningful changes.

Do not require, in order to deliver this:
- a sophisticated automatic task decomposition engine;
- a universal recurring-routine framework;
- a complex model of concentration or productivity;
- mandatory timer usage;
- a new persisted "obligation" database if a reliable projection from existing source records is sufficient.

Build the smallest model that can perform the real workflow faithfully. Add complexity only when a concrete case demonstrates that it is needed.

## 8. Pseudocode sketch

```text
collect outstanding work from existing source tools
collect today's availability and fixed constraints
collect learner routines, if any

while there is time or the learner asks for another recommendation:
    identify work that is eligible and worth considering
    explain urgent, important, valuable, blocked and uncertain work
    choose a useful next piece without hiding unresolved obligations
    choose a finite session length that fits the available opportunity
    show the recommendation and its reason

    if learner starts:
        optionally start or associate the timer
        let learner work
        when learner stops or the session boundary arrives:
            ask what happened and whether the work is complete
            update progress using source-specific completion rules
            preserve remaining work
            refresh estimates only from valid evidence
            re-evaluate the plan
    otherwise:
        record the learner's response and offer the next useful action
```

This is a behavioural sketch, not implementation-ready pseudocode. Priority, effort, capacity, date allocation and exact lifecycle rules are deliberately left to their respective stages.

## 9. Message to future design and implementation agents

Keep the purpose simple: help the learner make useful progress on real work in finite, realistic sessions. Do not turn this into a grand productivity theory or rebuild existing tools without a demonstrated need.

A recurring Todo is allowed as a user-managed routine; it is not a substitute for understanding actual assignments. The Timer should be usable across work types, but timing is optional and elapsed time is not proof of effort or completion. Preserve early stops, overruns and partial progress honestly.

Before implementing anything, read this design and the later approved stages. Do not infer approval from the existence of this document. The user must approve the complete design first.

## 10. Scope correction — sessions are not the whole planning model

This document established a useful distinction between outstanding work, work pieces, sessions and routines. It did **not** establish a complete model of the learner's time. In particular, it did not yet define long-horizon goals, allocations of time across days, the firmness of flexible reservations, discretionary time, recovery, or the trade-off between compoundable progress and opportunities that expire.

The newer [Stage 1 reality model](./04-reality-and-objective-model.md) supplies those missing concepts. Read this document as an early proposal about the work/session layer, not as the complete ontology or as a decision that all planning should begin by selecting a bounded session.

The corrected relationship is:

```text
goals and obligations
    -> activities and required progress
    -> time allocations across a planning horizon
    -> placements into real available intervals
    -> bounded focus sessions and breaks
    -> evidence, updated progress and replanning
```

The Scheduler may still recommend a next session during execution. That is one operation within the larger allocation system, not the entirety of scheduling.
