# Stage 3 — Multi-day allocation and focus-session construction

Status: **working mathematical design; not approved for implementation**  
Depends on: [Stage 1 reality model](./04-reality-and-objective-model.md) and [Stage 2 trade-off model](./05-time-allocation-and-tradeoffs.md)  
Purpose: turn the comparison rules into a feasible allocation across days and real time windows, then divide allocated work into useful focus sessions. This document defines the planning structure; it does not claim that a single numeric objective can resolve every human trade-off.

## 1. The two questions that must not be collapsed

The Scheduler must answer two related but different questions:

1. **Allocation:** How much time or progress should each goal, obligation or activity receive across the planning horizon?
2. **Placement and session construction:** On which actual day and in which available interval should each piece happen, and how should it be divided into focus sessions and breaks?

Example: deciding that lesson consolidation should receive 45 minutes this week does not decide whether that should be one 45-minute session, three 15-minute sessions, or a 20-minute session today plus 25 minutes tomorrow.

Likewise, deciding that homework deserves 90 minutes does not prove that a continuous 90-minute window exists.

The stages must share one model and one capacity ledger. They must not become separate planners that each allocate the same hour.

## 2. Planning horizon

The planner needs several time resolutions because not every goal needs an exact clock-time slot weeks in advance.

### Near horizon: actual placement

Use exact dated intervals where the learner's availability and commitments are sufficiently known. This is where the Scheduler can place:
- fixed events and recurring occurrences;
- bounded focus sessions;
- breaks and transitions;
- tasks that need a particular time, place or continuous window.

### Working horizon: day-by-day allocation

Distribute flexible work across the coming days using each day's actual or declared availability, obligations and capacity. A rolling week is a useful default view, but the horizon must extend far enough to assess the next material deadline or milestone. Do not truncate a deadline calculation merely because it falls outside the visible week.

### Long horizon: goal pace and checkpoints

For a reading challenge, project, skill goal or other long-running objective, the Scheduler may allocate a weekly amount or milestone rather than pretend to know the exact clock-time weeks ahead.

The long-horizon plan must feed demand into the working horizon. It cannot be a disconnected target that is later added on top of an already-full week.

The horizon should therefore be **rolling and purpose-dependent**:
- exact placements where time is known;
- daily allocations where day-level capacity is known;
- weekly or milestone allocations where only longer-term pace is meaningful;
- explicit unknowns where availability or effort is not yet known.

## 3. Construct the available-time ledger

Start from the learner's dated time intervals.

For each planning day:

1. Load the learner's time zone and local date.
2. Generate dated occurrences from recurring fixed commitments.
3. Add one-off fixed events and unavailable intervals.
4. Add confirmed and tentative availability windows.
5. Reconcile overlaps and resolve time-zone transitions.
6. Subtract fixed events and unavailable periods from availability.
7. Subtract existing hard allocations and active reservations.
8. retain the remaining intervals as candidate time windows.
9. Keep unknown time outside the available-time total.

Each resulting interval must have one clear status. A minute cannot simultaneously be fixed-event time, available time and allocated work time.

For a day (d):

```
gross_declared_window(d) = union of confirmed availability windows

usable_intervals(d) =
    gross_declared_window(d)
    minus fixed events
    minus unavailable periods
    minus existing hard reservations

clock_time_capacity(d) =
    total duration of usable_intervals(d)
```

This is a clock-time bound, not yet a productive-work estimate.

### 3.1 Continuity and suitability

Do not collapse all windows into one daily total before checking the activity.

For example:
- 15 minutes + 15 minutes may suit two separate retrieval activities;
- the same 30 minutes may not suit a task that needs 25 minutes uninterrupted;
- a meeting with another person may only fit at its agreed time;
- a task may require a computer, a particular location or a resource that is unavailable in one window.

Each activity therefore has placement requirements. If no interval satisfies them, keep the work visible as unplaced rather than forcing it into an unsuitable slot.

### 3.2 Clock capacity is not automatically work capacity

A learner may have three hours free but not reasonably allocate all three to demanding focus work. The planner must distinguish:
- clock time that is available;
- time reserved for breaks, transitions and recovery;
- the learner's chosen workload target;
- the amount of demanding work supported by the current context and evidence.

The Scheduler must not infer that every unallocated minute is productive capacity. Nor should it automatically impose a low workload merely because the learner has expressed a preference for rest. The trade-off model decides what is sensible, with essential recovery kept outside ordinary sacrifice.

## 4. Represent demand in meaningful units

For each obligation or goal, identify the next meaningful work units.

A work unit may be:
- one question or a defined set of questions;
- one paragraph or essay milestone;
- a set of Memory retrievals;
- one consolidation activity;
- a chapter or reading milestone;
- a bounded attempt on a larger task;
- a learner-defined project milestone.

Each unit should have:
- remaining amount of work;
- an effort estimate or an explicit unknown;
- minimum meaningful chunk, if divisible;
- maximum useful uninterrupted duration, if known;
- continuity and prerequisite requirements;
- the date by which it must be completed, if any;
- the evidence needed to count progress or completion.

Do not create fake precision by splitting a task into arbitrary five-minute fragments. A split is useful only when the learner can recognise the piece and the result can be recorded honestly.

### 4.1 Effort estimates must remain separate

Preserve at least these four quantities:

1. **Learner estimate:** how long the learner currently expects the work to take.
2. **Scheduler prediction:** the system's estimate based on comparable evidence.
3. **Actual duration:** measured or manually reported time spent on the work.
4. **Preferred focus length:** how long the learner would like a single focused session to last.

These answer different questions. The preferred focus length is not an effort estimate. Actual duration is not automatically productive effort. A learner estimate is not invalid merely because it differs from the system prediction.

When there is no reliable estimate, mark effort unknown and choose an information-gathering action if that would materially improve the plan.

## 5. Allocation variables and hard constraints

For a first mathematical formulation, let:

- (i) identify a meaningful work unit;
- (d) identify a planning day;
- (w) identify a real available time window;
- (x_{i,d,w}) be the amount of work time allocated to unit (i) in window (w) on day (d);
- (y_{i,d,w}) indicate whether a focus session is placed there;
- (r_{d,w}) be time reserved for breaks or transitions in that window;
- (C_{d,w}) be the usable duration of the window.

The exact implementation may use minutes, smaller time units or continuous durations. The unit must be consistent and precise enough to prevent overlaps.

### 5.1 Window capacity

```
sum_i(x[i,d,w]) + r[d,w] <= C[d,w]
```

The work allocated to a window plus its breaks/transitions cannot exceed the actual usable duration.

### 5.2 Work demand

For a task with known remaining effort (E_i):

```
sum over all planned windows of x[i,d,w] <= E_i
```

This prevents planning more completion work than remains. Optional additional practice must be represented as a separate learner-valued activity, not silently added to the task's remaining effort.

For a goal measured in units rather than minutes, use its own progress measure and an evidence-backed conversion to effort where available. Do not invent a minutes-per-page or minutes-per-question conversion without evidence.

### 5.3 Deadline feasibility

For each deadline (D_i):

```
planned_work_for_i_before(D_i)
    + already_completed_work_for_i
    >= required_work_for_i
```

For multiple tasks sharing a deadline, test the combined demand against the same pool of capacity. Do not let each task independently claim all the same future time.

If the model cannot find a feasible allocation:
- report the shortfall;
- identify which deadlines or goals are affected;
- show the uncertain estimates separately;
- offer scope reduction, extra availability, a changed target or renegotiation;
- do not return a reassuring but impossible timetable.

### 5.4 Dependencies and prerequisites

A dependent work unit cannot be scheduled before its prerequisite is satisfied or otherwise made available.

A prerequisite's downstream value must be counted once. Do not reward it separately as urgency, importance and an unblocking bonus if those are all descriptions of the same consequence.

### 5.5 Fixed events and existing commitments

No focus session may overlap a fixed event or unavailable interval. Existing hard reservations must be honoured unless the learner explicitly changes them.

Tentative events and uncertain availability must be represented as uncertainty. The planner may show conditional alternatives, but it must not present a tentative slot as a confirmed booking.

### 5.6 Indivisible and continuous work

If a work unit requires a continuous interval of at least (m_i) minutes, it may only be placed in a window that can supply that interval after breaks and other reservations.

If it can be divided, each piece must satisfy its meaningful minimum chunk and continuity rules. The planner must not use a purely arithmetic total to justify an impossible fragmented schedule.

## 6. Allocation objective: feasible first, then defensible trade-offs

The mathematical model has two layers.

### Layer A — constraints that define a valid plan

These are not preferences to be traded away:
- no double-booking;
- no work inside fixed events or unavailable time;
- no invented availability;
- no prerequisite violations;
- no false completion;
- no use of unknown effort as zero;
- no silent displacement of hard reservations;
- no plan that claims a deadline is feasible when the cumulative capacity calculation says otherwise.

Essential recovery constraints also belong here. The Scheduler must not produce a plan that depends on routinely removing sleep or other essential recovery.

### Layer B — compare feasible allocations

Among feasible allocations, compare the consequences using Stage 2:
1. avoid losing unique opportunities where possible;
2. avoid preventable external deadline failures;
3. preserve source-defined time-sensitive learning opportunities where the evidence justifies it;
4. keep cumulative work and long-horizon goals realistically feasible;
5. respect learner-endorsed goals and reservation firmness;
6. compare marginal progress, switching costs and the value of displaced time;
7. expose genuine conflicts rather than manufacture a winner.

This is a **partial-order** problem, not necessarily a single-score problem. One allocation may protect a deadline while another better serves a learner-valued project. If neither dominates and the values are not commensurable, the system must present the trade-off and ask.

### 6.1 Dominance between complete allocations

Allocation A dominates allocation B only when:
- A is no worse on every material, comparable consequence;
- A is better on at least one such consequence;
- A does not conceal a material loss on an incomparable learner-valued dimension;
- both allocations satisfy the same hard constraints and use the same evidence snapshot.

If neither allocation dominates, do not sort them by an arbitrary weighted sum. Use the learner's stated preference if it resolves the choice; otherwise present the alternatives.

### 6.2 Why compare whole allocations?

Pairwise task ranking alone can create a bad week. A plan might choose the individually strongest task each day but repeatedly displace a weekly goal until it becomes impossible. The unit of comparison must therefore sometimes be the **whole feasible allocation over the horizon**, not just the next task.

The solver may use a staged or constrained optimisation method internally, but its result must be explainable in terms of the consequences and constraints above. Any internal numerical objective must have a documented meaning and must not pretend unlike values are naturally comparable.

## 7. Allocate across days before pretending to know every clock slot

The planner should construct a day-level allocation using each day's own capacity and commitments.

For each day:
- compute actual usable intervals;
- estimate realistic work capacity after required breaks and existing allocations;
- identify tasks whose latest safe opportunity falls on that day;
- consider cumulative deadlines across all later days;
- allocate a defensible amount of compoundable progress;
- retain flexible reservations and show any proposed negotiation;
- leave an explicit reserve where uncertainty or interruptions justify it.

A task should not be pushed to the final available day merely because that day technically has enough minutes. Earlier progress can create margin and reduce the chance that one interruption makes the entire plan fail.

At the same time, the planner should not front-load every long-term goal. It must compare the benefit of early progress with the value of preserving time for other obligations and recovery.

### 7.1 Rolling reallocation

After a meaningful event, recalculate only the affected part of the plan:
- a task finishes early or takes longer;
- a fixed event is added, moved or cancelled;
- availability changes;
- the learner changes a goal or reservation;
- a deadline or estimate changes;
- a session is stopped with unfinished work;
- new learning evidence changes the cost of delay.

Preserve the original decision and its assumptions. The new plan is a new revision, not a rewrite of history.

## 8. Turn allocations into focus sessions

Only after the total work allocation is defensible should the planner construct its focus sessions.

For each allocated activity:
1. identify meaningful work pieces;
2. check continuity and minimum chunk requirements;
3. consider the learner's preferred focus length;
4. consult the Scheduler's predicted duration and comparable actual-duration history;
5. choose a finite session boundary;
6. add breaks and transitions where appropriate;
7. check that the sessions fit the real clock windows;
8. explain what the learner should attempt and what counts as progress.

The session length should be informed by:
- task type and natural stopping point;
- learner preference;
- observed duration and outcome trends;
- the remaining window;
- setup and switching costs;
- whether a longer uninterrupted period materially improves the work.

Preference is evidence, not an absolute command. The Scheduler may recommend a different length when comparable outcomes show it works better, but it must explain the evidence and allow the learner to choose.

### 8.1 Breaks

Breaks consume real time and must appear in the placement ledger.

A configurable reminder after roughly 30 minutes of continuous screen-based work, suggesting a short pause to stand, walk or get water, is a candidate behaviour to test. It should not automatically lock the learner out, force a break at an unsuitable moment or claim that one interval is optimal for everyone.

The Scheduler should distinguish:
- a break between focus sessions;
- a longer recovery interval;
- a transition or setup period;
- an interruption that was not planned.

### 8.2 Multiple sessions and parallel work

Several short sessions may be better than one long session when they create useful boundaries and reduce fatigue. They may be worse when setup, switching or loss of continuity is expensive.

Parallel work is only a candidate when activities are genuinely independent and one can proceed during a real waiting period. The model must account for interference and switching cost. It must not assume that two demanding tasks can be performed simultaneously just because the clock intervals overlap.

### 8.3 Session end and replanning

At the session boundary:
- record actual duration if timed;
- otherwise accept the learner's manual duration report;
- ask what progress occurred and whether the work is complete;
- update the source-owned completion state only with valid evidence;
- recalculate remaining effort cautiously;
- release unused time if the work finished early;
- reconcile overruns with later allocations;
- preserve unfinished work and its original reason.

Do not silently extend a session or automatically mark a task complete when its timer ends.

## 9. Uncertainty and reserve

A plan must not consume every minute on the assumption that all estimates are exact.

Uncertainty may come from:
- unknown task effort;
- variation in actual duration;
- uncertain availability;
- interruptions;
- transitions and setup;
- changing deadlines or commitments;
- uncertain productivity under a particular session length.

Represent uncertainty explicitly. Where a numeric estimate is supported, use a range or confidence description rather than a falsely exact value.

The reserve should be:
- visible in the time ledger;
- counted once;
- proportionate to evidence and workload uncertainty;
- reduced or increased only through a documented policy;
- not used to disguise known overload.

If there is no defensible estimate, the system should prefer a bounded scoping action or ask for the missing information. It must not fill the unknown with an arbitrary default and claim precision.

## 10. Replanning when reality differs from the plan

### Work finishes early

If a task finishes earlier than predicted:
- accept the confirmed completion evidence;
- record actual duration separately from both estimates;
- release the unused interval;
- recalculate the remaining day and horizon;
- offer another useful action only if it remains worthwhile;
- allow the learner to keep the time free.

One unusually fast completion should not immediately rewrite the general estimate. Comparable observations over time should change the prediction.

### Work takes longer

If a task overruns:
- record actual time and remaining work;
- do not automatically steal time from the next fixed event or essential recovery;
- compare the remaining tasks by their cost of delay;
- move lower-consequence or recoverable allocations first where justified;
- show the new shortfall and any displaced goal;
- preserve a recovery proposal or state that the plan is now infeasible.

### The learner changes the plan

The learner may correct an estimate, reject a reservation move, choose a different session length or decide to stop. Record the decision and reason where offered. Recalculate with confirmed facts, but do not treat every preference change as a permanent change to the learner's profile.

## 11. End-to-end allocation pseudocode

```
BUILD_ROLLING_ALLOCATION(snapshot, horizon, learner_context):

    1. NORMALISE_TIME
       generate dated fixed-event occurrences
       reconcile overlapping availability and event intervals
       resolve local time and daylight-saving rules
       preserve unknown and tentative intervals as such

    2. BUILD_TIME_LEDGER
       for each day and window:
           calculate usable clock intervals
           subtract hard reservations and active sessions
           retain break / transition requirements
           do not count unknown time as capacity

    3. BUILD_WORK_UNIVERSE
       load obligations, goals, activities and existing progress
       derive meaningful next work units
       preserve source ownership and completion rules
       attach effort estimates, uncertainty and dependencies
       identify fixed-time and continuity requirements

    4. BUILD_DEMAND FORECAST
       calculate remaining work for each obligation
       calculate goal progress and remaining target
       calculate cumulative demand before each deadline
       identify unique opportunities and source-defined learning windows
       identify repeated deferral and pace deficits
       keep unknown demand explicit

    5. CHECK FEASIBILITY
       test hard constraints and dependencies
       test each cumulative deadline against shared future capacity
       identify overloaded dates and incompatible reservations
       if infeasible:
           preserve all obligations
           calculate known shortfall and uncertainty
           generate scope / capacity / deadline alternatives

    6. GENERATE CANDIDATE ALLOCATIONS
       distribute meaningful work units across eligible days
       include flexible goal progress and learner reservations
       include required recovery and breaks
       avoid pushing all flexible work to the last possible day
       preserve alternative allocations when values are incomparable

    7. COMPARE COMPLETE ALLOCATIONS
       discard hard-constraint violations
       compare unique-opportunity loss
       compare external deadline risk
       compare source-defined learning loss
       compare cumulative workload and goal pace
       compare learner-valued goals and reservation firmness
       compare marginal progress and displaced time
       apply dominance only across comparable consequences
       if no defensible winner:
           retain the alternatives and ask the learner

    8. CONSTRUCT FOCUS SESSIONS
       divide allocations into meaningful work pieces
       use learner preference and observed duration evidence
       account for continuity, switching, breaks and transitions
       place sessions into actual intervals
       keep unplaced work visible with reasons

    9. PRESENT THE PLAN
       show allocations by day and goal / obligation
       show exact placements only where supported
       show sessions, breaks, fixed events and remaining free time
       show protected work, flexible work and negotiated reservations
       show unplaced, unestimated and infeasible work
       explain what was displaced and where recovery is expected

    10. SAVE DECISION PROVENANCE
        store source snapshot and policy version
        store candidate allocations and comparison reasons
        store selected allocation and learner choice
        store placements and session construction
        preserve the previous revision unchanged

    11. REPLAN ON MATERIAL EVIDENCE
        update actual progress and duration
        release or reconcile affected intervals
        recalculate only the affected horizon
        preserve all displaced work and decision history
```

This is the candidate structure. The next revision must hand-work the numerical cases and test whether the allocation procedure produces coherent outcomes across a whole week.

## 12. Mathematical and behavioural checks

The following properties must hold regardless of the optimisation technique:

- **Time conservation:** no minute is allocated twice.
- **Window feasibility:** every placed session fits a real suitable interval.
- **Demand conservation:** completed plus remaining work reconciles with the source record; planned time is not mistaken for completed work.
- **Deadline consistency:** several tasks cannot claim the same future capacity.
- **Goal consistency:** progress allocated to one goal is not counted twice.
- **Reservation transparency:** moving a reservation records what displaced it and what happens to the displaced activity.
- **Recovery honesty:** a recovery plan names a real opportunity or remains explicitly uncertain.
- **No unknown-to-zero conversion:** unknown effort, time or progress never creates artificial feasibility.
- **Session separation:** an allocation is not itself a focus session.
- **Break accounting:** breaks and transitions consume real time.
- **Early-finish handling:** unused time is released and reconsidered, not silently filled.
- **Overrun handling:** an overrun triggers a consequence-aware replan, not automatic cascading displacement.
- **Learner correction:** corrected facts change the plan; a mere preference is not misrecorded as an objective fact.
- **Reproducibility:** identical inputs, evidence and policy produce the same allocation and explanation, except where the learner is explicitly asked to resolve an incomparable choice.

## 13. Open decisions that need scenario evidence

Do not guess these values yet:
- the default rolling placement horizon;
- the size and calculation of an uncertainty reserve;
- the minimum useful chunk for each work type;
- how much continuity is required for different activities;
- the preferred break reminder interval and duration;
- how to estimate diminishing returns;
- when parallel activity is legitimate;
- how much extra search is worth spending to improve a plan;
- how to present several Pareto-incomparable allocations without overwhelming the learner.

These should be settled through hand-worked scenarios, historical replay and measured implementation behaviour, not by selecting familiar numbers without evidence.

## 14. Exit conditions

- [ ] One shared time ledger covers fixed events, availability, reservations, allocations, sessions and breaks.
- [ ] The algorithm allocates work across multiple days, not only within today's menu.
- [ ] Long-horizon goals influence weekly demand without pretending to have exact future clock slots.
- [ ] Cumulative deadlines use shared capacity and uncertainty.
- [ ] Meaningful work units and continuity requirements prevent arbitrary fragmentation.
- [ ] The trade-off model can compare whole allocations and expose incomparable alternatives.
- [ ] Session construction is separate from total allocation and uses preference plus observed evidence.
- [ ] Early completion, overruns, interruptions and learner corrections produce safe replanning.
- [ ] The algorithm explains what was displaced and how it can be recovered.
- [ ] Hand-worked multi-day scenarios show that the result is feasible and defensible.

No production implementation is authorised by this document. The algorithm must first survive scenario reconstruction and be reviewed as one coherent whole.
