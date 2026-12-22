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

Build one coherent account of the learner's time, but do not confuse a complete model with minute-by-minute micromanagement. The ledger exists to establish realistic opportunities and constraints for allocation—not to schedule every transition in the learner's life.

Use the coarsest representation that preserves a material scheduling consequence:

- **Large fixed blocks** for lessons, school, work, sleep, recurring commitments and other periods in which ordinary Scheduler work is not appropriate. A school day can be one unavailable block, or a few blocks if a known gap genuinely matters. The Scheduler does not need separate entries for every lesson change, corridor walk or five-minute transition unless that detail changes a real placement decision.
- **Active planning windows** for periods when the learner can realistically choose to do work. These are the main units for capacity and placement.
- **Protected personal time and recovery** where the learner's preferences, routine or essential needs make it material to the plan.
- **Unknown periods** where availability is not established. Do not quietly treat them as free capacity.
- **Flexible background commitments** represented at the level needed to constrain or remind, without promoting every ordinary to-do into a focus-session allocation problem.

For each planning day:

1. Load the learner's local date and time zone.
2. Generate only the recurring occurrences needed to identify meaningful unavailable blocks, commitments and planning windows.
3. Reconcile overlaps without splitting time into unnecessary fragments.
4. Identify confirmed, tentative and unknown active windows.
5. Protect essential recovery and learner-reserved time.
6. Calculate candidate work windows and their suitability.
7. Retain the source and confidence of inferred routine boundaries.

A minute must never be double-counted, but this does not require every minute to become a separate record. Adjacent intervals with the same practical status should remain one interval. Split an interval only when a real boundary changes what the Scheduler may or should do.

For a day (d):

```
active_windows(d) = meaningful learner-available intervals
                    after material fixed blocks and protections

candidate_capacity(d) = sustainable work capacity within
                         active_windows(d), by work type

unknown_time(d) = time whose availability is not established
```

Do not add unknown time to candidate capacity. Do not assume that a full day of school contains useful work opportunities simply because the timetable has small gaps. Conversely, do not assume that every minute outside school is available or sustainable work capacity.

### 3.1 Continuity and suitability

Do not collapse all active windows into one daily total before checking the activity. A continuous assignment block, short retrieval, appointment, computer-based task and flexible personal project may need different windows. Keep meaningful minimum work units intact; do not fragment work just to make the arithmetic fit.

### 3.2 Clock capacity is not automatically work capacity

A learner may have several hours of active-window time but not reasonably allocate all of it to demanding focus work. Distinguish:
- time that is potentially available;
- time protected for breaks, transitions and recovery;
- the learner's preferred workload;
- sustainable capacity supported by current evidence;
- capacity suitable for each kind of work.

The Scheduler should neither fill every possible minute nor impose an arbitrary low workload. It should compare complete workloads against realistic capacity and preserve uncommitted time when that is the better plan.

### 3.3 Use detail only where it changes a decision

The Scheduler is not a personal GPS or a minute-level diary. If a learner is at school from morning to afternoon, represent that as a fixed unavailable block unless a known free period is relevant. A journey can be treated as unavailable for ordinary work; only model a special compatible activity if the learner has said it is suitable and it materially helps the plan. Meals, transitions and routine chores need not be individually expanded when a broader protected block already captures their effect.

The same principle applies to planning outside active windows. When no meaningful work needs allocating, the Scheduler should leave the period alone. It may retain a lightweight reminder or to-do, but it should not manufacture a focus session, ask the learner to optimise idle time, or keep prompting merely because a calendar gap exists.

**Representation rule:** model the whole routine at a useful level; optimise only the periods and obligations where scheduling decisions have real value.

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
       calculate a disruption reserve from explicit policy and available evidence
       keep the reserve separate from committed work and count it once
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

    7. TEST AND COMPARE COMPLETE ALLOCATIONS
       discard hard-constraint violations
       test each serious candidate against plausible disruption scenarios
       record which deadlines remain safe and how much reserve is consumed
       compare unique-opportunity loss
       compare external deadline risk and artificial-target margin
       compare source-defined learning loss
       compare cumulative workload and goal pace
       compare future flexibility and disruption resilience
       compare learner-valued goals and reservation firmness
       compare marginal progress and displaced time
       apply dominance only across comparable consequences
       if no defensible winner:
           apply a standing learner preference if it resolves the trade-off
           otherwise choose a transparent default for low-stakes,
           reversible decisions and allow easy correction
           ask only when a material conflict remains unresolved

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


## 15. Reality test: early completion as protection against disruption

This scenario tests a central purpose of artificial target dates: complete suitable work early so that later disruption is absorbed by genuine spare capacity rather than causing a chain of deadline failures. All numbers below are hypothetical and deliberately small enough to audit by hand.

### 15.1 Starting facts

Five days (Monday–Friday) each have a supported maximum of 120 minutes of planned work. For this hypothetical test, assume this is a realistic daily ceiling after fixed events, immovable commitments and essential recovery have been accounted for; it is not a claim that every free minute is productive. Also assume the learner has confirmed that the proposed 120-minute Monday allocation is sustainable and that the work's quality does not materially deteriorate at that load. If comparable evidence showed fatigue, poorer learning or reduced follow-through, Allocation A would need to be recalculated; early completion does not justify burnout. A 60-minute meeting on Tuesday is already excluded from the 120-minute budget and must not be subtracted again. The learner has also reserved 60 minutes for a personal project on Thursday. That reservation is firm and is included in Thursday's 120-minute budget; it cannot be silently displaced.

| Work or commitment | Remaining amount | Boundary / meaning |
|---|---:|---|
| Assignment | 120 min | External deadline Friday; learner's artificial target Wednesday (two days early) |
| Lesson consolidation | 45 min | Useful Monday; learning source says Tuesday remains acceptable, but repeated delay would increase cost |
| Weekly reading | 90 min | Goal by Friday; progress is compoundable |
| Personal project | 60 min | Firm Thursday reservation |
| Unexpected disruption | 60 min | Arrives Wednesday; removes 60 minutes of that day's capacity |

Total planned work and reservation demand is 315 minutes against 600 minutes of nominal capacity. The arithmetic says the week is feasible, but the placement matters: putting the assignment late can still consume the margin that makes the week resilient.

### 15.2 Allocation A — deliberately create future freedom

| Day | Allocation | Used | Unallocated capacity |
|---|---|---:|---:|
| Monday | Assignment 75 + consolidation 45 | 120 | 0 |
| Tuesday | Assignment 45 + reading 45 | 90 | 30 |
| Wednesday | Reading 45 | 45 | 75 |
| Thursday | Personal project 60 | 60 | 60 |
| Friday | No required work | 0 | 120 |

Results before disruption:
- Assignment finishes Tuesday: one day before the artificial target and three days before the external deadline.
- Consolidation happens on its preferred day.
- Reading reaches its weekly target on Wednesday.
- The firm project reservation is preserved.
- Thursday and Friday retain substantial capacity; it is not silently converted into more mandatory work.

Now apply the 60-minute Wednesday disruption. Wednesday's capacity falls from 120 to 60 minutes. The planned reading takes 45 minutes, so it still fits within the 60 minutes that remain. The assignment is already complete, consolidation is complete, and the project reservation is untouched. The disruption consumes 60 minutes of spare capacity; it does not trigger a cascade or threaten the Friday deadline.

### 15.3 Allocation B — defer the assignment because it still appears feasible

| Day | Allocation | Used | Unallocated capacity |
|---|---|---:|---:|
| Monday | Assignment 30 + consolidation 45 | 75 | 45 |
| Tuesday | Assignment 30 + reading 30 | 60 | 60 |
| Wednesday | Assignment 30 + reading 30 | 60 | 60 |
| Thursday | Assignment 30 + reading 30 + personal project 60 | 120 | 0 |
| Friday | No required work | 0 | 120 |

Without disruption, the assignment finishes Thursday: the official deadline is met, but the artificial target is missed and the Thursday plan is full.

Apply the same 60-minute Wednesday disruption. The Wednesday assignment and reading pieces (60 minutes combined) are displaced. Thursday now has 180 minutes of demand if its original plan is retained, but only 120 minutes of capacity, including the firm 60-minute project reservation. The Scheduler cannot pretend all of it fits. It must either:
- preserve the firm project and move the displaced work into Friday, leaving the assignment with no remaining deadline margin; or
- ask whether the learner is willing to renegotiate the project reservation, showing exactly what is gained and lost.

The first option can still meet Friday on the stated numbers, but it uses 60 minutes of Friday as recovery capacity. A further 60-minute disruption on Friday would leave exactly 60 minutes of capacity for the 60 minutes moved there, so the work would still fit but with no remaining margin. A 90-minute Friday disruption would leave only 30 minutes for that 60-minute recovery task, creating a 30-minute shortfall. A 30-minute overrun by itself would still fit within Friday's original 120-minute capacity; a 30-minute overrun combined with the further 60-minute disruption would create a 30-minute shortfall. Allocation A, by contrast, has already completed the assignment and reading before that disruption. The second option requires the learner's agreement. Neither is as robust as Allocation A.

### 15.4 What the comparison proves

The two plans complete the same total work and obey the same hard constraints before disruption. A simple feasibility check would accept both. The difference is the **shape of the remaining capacity**: Allocation A finishes the externally bounded assignment early and leaves later capacity uncommitted; Allocation B carries avoidable assignment demand into the busiest part of the week.

The Scheduler should choose Allocation A automatically in this scenario. It completes the assignment earlier, reaches the reading target earlier, preserves the same consolidation and project commitment, and performs better under the stated disruption test. The learner has already expressed a standing preference for this kind of early progress when it creates future resilience. Asking them to choose between A and B would return routine computational work to the learner for no meaningful benefit. The Scheduler should explain the decision and allow correction, not ask for permission to make an evidently better allocation. If the early plan required displacing a firm reservation, exceeding the supported daily workload ceiling or sacrificing a time-sensitive opportunity, those changed facts could make the comparison genuinely unresolved.

Therefore, when two allocations are otherwise defensible, the Scheduler should prefer the one that:
1. completes work with meaningful external consequences earlier when doing so does not create a greater material loss elsewhere;
2. leaves usable capacity after the work is complete, rather than merely proving that the work fits in a disruption-free forecast;
3. preserves that capacity as genuine optionality for interruptions, overruns, newly appearing obligations or free time;
4. does not fill the newly created margin with additional obligations merely because the algorithm can find more work.

This is not a command to front-load everything. Early work can have lower marginal value, consume a uniquely useful opportunity, displace a time-sensitive learning action, or create an unsustainable concentration of effort. The comparison must still account for those costs and protect essential recovery. The point is to recognise the future value of completing suitable work early.

**Limit of this test:** it establishes the advantage under the stated Wednesday disruption and the stated sustainability assumption. It does not prove that the same allocation is best under every disruption pattern, uncertain task estimate or change in learner capacity. The wider scenario suite must also test early-week interruptions, overruns and multiple disruptions. The Scheduler should report the tested resilience envelope, not describe a plan as disruption-proof.

### 15.5 Artificial target and official deadline remain distinct

The Wednesday target is a planning device. Missing it means the intended safety margin has shrunk; it does not mean the assignment is officially late. The Scheduler must report both facts, recalculate the remaining capacity and avoid repeatedly moving the target forward to make the plan look successful.

Aiming roughly a week early is a useful preference where the workload and horizon permit it; at least two days early is a candidate default margin to test. Neither margin is a universal hard constraint. The target must be derived from the real external deadline and learner-configurable margin, and must never be represented as an external deadline.

## 16. Operational rule: resilience is a planning outcome

The Scheduler must evaluate not only whether a plan fits if everything goes as expected, but also how much disruption the plan can absorb before important outcomes become endangered.

For each candidate allocation, record:
- which important obligations are already completed;
- remaining work and its latest safe completion opportunity;
- uncommitted usable capacity before each deadline;
- the disruption reserve required by the current uncertainty policy;
- which later capacity is genuinely available for recovery;
- which reservations or goals would need renegotiation if disruption occurs.

Use these distinctions:
- **Feasible:** the known work fits under the stated estimates and availability.
- **Buffered:** it fits while retaining the explicitly calculated reserve.
- **Fragile:** it fits only by consuming the reserve or relying on optimistic estimates.
- **Infeasible:** it does not fit without a change to scope, capacity, deadline or an agreed reservation.

Do not treat all unused minutes as a formal reserve. Some are learner-owned free time or discretionary commitments. A reserve is the portion the policy explicitly holds back against uncertainty; the rest remains unallocated and may become leisure, optional progress or future flexibility. Count each interval only once.

The reserve must not be a fixed arbitrary percentage disguised as science. Its size is an open policy parameter to calibrate from historical overruns, missed availability and interruption patterns. Until evidence supports a numerical rule, the planner must expose the assumed reserve and show how the plan changes under plausible disruption scenarios. A plan should be tested against at least one realistic interruption, not merely checked for arithmetic fit.

When comparing otherwise acceptable allocations, prefer greater **deadline resilience** where the extra early work has worthwhile marginal benefit and does not violate a stronger constraint or impose an unsustainable load. The explanation should say what future risk is reduced and what time or activity is displaced. If the alternatives trade resilience against an incomparable learner-valued goal, show the alternatives rather than inventing a universal score.

## 17. Revised acceptance tests

A multi-day allocation is not ready for approval unless it passes all of these:
- It distinguishes nominal feasibility from buffered feasibility and reports when a plan is fragile.
- It can demonstrate, with a worked disruption, which work remains safe and which work must move.
- It gives meaningful value to early completion when that creates real future flexibility, without automatically filling the released time.
- It does not confuse an artificial target with the external deadline.
- It protects fixed events, firm reservations and essential recovery unless the learner explicitly renegotiates them.
- It preserves displaced work and names the actual recovery capacity it will consume.
- It does not claim resilience when the same spare interval has already been promised to another task or reservation.
- It compares at least one front-loaded and one later-loaded allocation when the placement choice materially changes disruption risk.



## 18. Adversarial resilience tests: timing, clustering and overruns

The previous case establishes that Allocation A is better under one Wednesday interruption. That is not enough to establish general resilience. A candidate plan must be tested against disruptions at different points in the horizon, combinations of disruptions and work that takes longer than predicted. The same starting facts and daily capacity limits from Section 15 are retained unless a case says otherwise.

These tests are deterministic stress cases, not probability estimates. They do not claim that a 60-minute interruption is statistically likely. Their purpose is to expose where each allocation succeeds, becomes fragile or fails.

### 18.1 Early interruption: Monday loses 60 minutes

The Monday window falls from 120 to 60 minutes before any work begins.

Allocation A originally planned 75 minutes of assignment work and 45 minutes of consolidation. A valid replan is:

| Day | Revised allocation | Total |
|---|---|---:|
| Monday | Consolidation 45 + assignment 15 | 60 |
| Tuesday | Assignment 105 + reading 15 | 120 |
| Wednesday | Reading 75 | 75 |

The assignment still finishes before the Wednesday artificial target, and the reading target is still met. The work has been redistributed; no capacity is counted twice.

Allocation B can reach the same revised allocation from the same interruption. Its original Monday slack does not make it strictly better here, because Tuesday has enough supported capacity to absorb the displaced assignment work. This is an important counterexample: front-loading does not automatically dominate under every interruption. The benefit depends on *when* disruption occurs and which later windows remain.

If the assignment cannot be divided into the stated pieces, or if Tuesday's 120-minute load is not sustainable, this replan is invalid. The Scheduler must then construct another feasible option and report whether the artificial target is lost. It must not quietly assume divisibility or capacity.

A more severe structural test removes the entire Monday window (120 minutes), not just 60. Both allocations can still be rebuilt: Tuesday assignment 75 + consolidation 45 = 120; Wednesday assignment 45 + reading 75 = 120; Thursday reading 15 + project 60 = 75. The assignment still finishes Wednesday, reading finishes Thursday, and Friday remains free. This replan requires two consecutive 120-minute work days; it is valid only if the supported cumulative/consecutive-day workload policy permits that pattern, not merely because each day has a nominal 120-minute ceiling. If it does not, the Scheduler must not use that capacity and may have to report a missed artificial target. The result also depends on the work being divisible as assumed; it is not a guarantee for a week with additional shocks.

### 18.2 Midweek interruption: Wednesday loses 60 minutes

This is the original comparison.

- Allocation A has completed the assignment and consolidation; its 45 minutes of Wednesday reading still fit in the remaining 60 minutes.
- Allocation B loses 30 minutes of assignment and 30 minutes of reading. Keeping the firm Thursday project reservation means the displaced 60 minutes move to Friday.

The official Friday deadline remains achievable in the stated case, but the artificial Wednesday target is missed. Friday now carries 60 minutes of recovery work rather than remaining entirely free. If the entire Wednesday window is lost instead of 60 minutes, A can move its 45-minute reading piece to Thursday's 60 minutes of non-project capacity and still finish before Friday. B loses its 60 minutes of assignment and reading; Thursday is already full, so the 60 minutes move to Friday. A further full-day Friday loss would then make B's recovery impossible while A has no remaining required work. The result is specific to the stated windows and the preserved Thursday project reservation.

### 18.3 Two separated interruptions: Wednesday and Friday each lose 60 minutes

For Allocation A, the Wednesday reading allocation is 45 minutes and still fits in the 60 minutes left that day. All required work is complete before Friday, so the Friday interruption does not threaten these obligations.

For Allocation B, Wednesday's 60 displaced minutes move to Friday. Friday's 120-minute capacity falls to 60 minutes, exactly matching the recovery work. The official deadline is still met, but there is no remaining margin. If that recovery work also overruns by 30 minutes, only 60 minutes are available for 90 minutes of demand: the plan is short by 30 minutes. The Scheduler must report the shortfall and offer a genuine change (for example, renegotiate the firm project reservation with consent, reduce scope if valid, or accept that the deadline is at risk). It must not steal the reserved project time silently.

This case shows why a plan's resilience cannot be described by a single statement such as "it has Friday free". The relevant question is how much work has already been completed, how much recovery demand has accumulated, and what capacity remains after each shock.

### 18.4 Overrun without an interruption

Suppose the assignment takes 30 minutes longer than the 120-minute estimate.

For Allocation A, if the extra time is discovered during Tuesday's remaining assignment work, Tuesday's original 90-minute allocation becomes 120 minutes. The assignment still finishes Tuesday, but Tuesday's planned 30-minute unallocated margin disappears. Reading remains on Wednesday and the firm project remains on Thursday.

For Allocation B, the overrun increases the assignment demand carried into Thursday. Its Thursday allocation already uses all 120 minutes, including the firm project. The Scheduler must move the extra 30 minutes to Friday, where it fits within the 120-minute capacity but consumes part of the recovery margin. The artificial target is already later than Allocation A's completion point; the official deadline remains feasible on these assumptions.

A single overrun is evidence about this task, not permission to rewrite every future estimate. Record learner estimate, Scheduler prediction and actual duration separately. Update the prediction only after enough comparable observations support a trend.

### 18.5 Interruption plus overrun

Combine the Wednesday 60-minute interruption with a 30-minute assignment overrun.

- Allocation A has already completed the assignment by Tuesday. The overrun has been absorbed on Tuesday in the previous case, so Wednesday's reading still fits. If the overrun is not discovered until later, the Scheduler must not claim the task was completed earlier; it should use the newly reported remaining effort and replan from that point.
- Allocation B must move Wednesday's 60 minutes to Friday. If the assignment also needs 30 extra minutes, Friday demand becomes 90 minutes. It fits in the original 120-minute Friday window, leaving 30 minutes.
- If Friday also loses 60 minutes, only 60 minutes remain for 90 minutes of work: a 30-minute shortfall.

The combination matters. A 30-minute overrun alone does not make the original Friday plan infeasible; the shortfall occurs when the overrun coincides with the second interruption. The earlier text has been corrected to reflect this arithmetic.

### 18.6 Repeated consolidation deferral

The consolidation source says Tuesday remains acceptable after Monday, but does not say that it can be postponed indefinitely.

If Monday's consolidation is displaced, carry the same 45-minute obligation into Tuesday. Before accepting that move, the Scheduler must reserve a real suitable Tuesday opportunity and test it against Tuesday's assignment and reading demand. If Tuesday is then disrupted or already consumed by a deadline recovery, the Scheduler must re-evaluate the learning source's delay signal. It must not label Wednesday "safe" merely because the work is still technically schedulable.

A second deferral is not automatically a crisis. It is evidence that the original recovery assumption failed. The Scheduler should update the carried-work load, inspect whether the learning cost has changed, and either protect the next source-supported useful opportunity or expose the conflict. Repeatedly moving the same 45 minutes without increasing its consequence or changing the plan is a design failure.

### 18.7 New obligation arrives after the plan is made

Suppose a genuine new 45-minute obligation appears on Thursday.

- Allocation A has 60 minutes unallocated on Thursday alongside the firm 60-minute project reservation. The new work can fit in the 60 minutes if it is suitable for that window; 15 minutes remain unallocated.
- Allocation B has already used all 120 minutes on Thursday. The new obligation must be considered against Friday's 120-minute capacity and any displaced work already there. It may fit in isolation but become infeasible when combined with a Friday interruption or overrun.

This is the practical value of optionality: the early plan leaves room for something that did not exist in the original snapshot. The Scheduler should not have to predict the identity of every future obligation to benefit from preserving capacity.

### 18.8 What the adversarial suite establishes — and what it does not

The suite supports these conclusions:

1. Early completion can protect against later disruptions and newly appearing work, especially when the work is externally bounded and the later plan would otherwise be congested.
2. A front-loaded plan does not automatically dominate under early interruptions. Replanning, later capacity, work divisibility and sustainable daily limits matter.
3. Multiple interruptions can turn a plan that was merely delayed into one with no remaining margin or an actual shortfall.
4. An overrun must be combined with the capacity remaining after interruptions; it must not be described as infeasible when the arithmetic still fits.
5. Carry-over must preserve the same obligation and make repeated deferral visible.
6. A firm reservation is not a hidden recovery bucket. Moving it requires the learner's informed agreement.
7. Unallocated time has option value, but it is not all a formal reserve and must not be silently converted into more work.

This suite still does not identify a universal numerical reserve. It also does not prove the allocations optimal for every possible disruption or task structure. The Scheduler must report the tested scenarios and remaining uncertainty, not claim to be disruption-proof.

### 18.9 Revised comparison rule: compare resilience profiles, not one vague buffer

For each serious candidate allocation, construct a resilience profile over the same declared stress set:

| Dimension | What to record |
|---|---|
| Deadline result | Met, target missed, at risk or missed under each scenario |
| Completed-before-shock work | Which obligations no longer need capacity |
| Recovery demand | Work displaced or added by the scenario |
| Remaining capacity | Real suitable time left before each relevant deadline |
| Reservation impact | Whether a learner reservation must be renegotiated |
| Sustainability | Whether the allocation exceeds the supported workload or recovery limits |
| Uncertainty | Which result depends on an unverified estimate or divisibility assumption |

Compare the profiles scenario by scenario. Do not average them into a single resilience score unless a later, evidence-backed policy gives that score a defensible meaning.

A candidate is robustly preferable when it is no worse on all material outcomes across the shared stress set, better on at least one, and does not conceal a material loss on a learner-valued dimension. If one plan is better against late shocks but worse against early shocks, neither dominates automatically. Use the learner's standing preference for sustainable early progress only when the trade-off is genuinely resolved by that preference; otherwise present the material difference.

The stress set should be generated from known uncertainty and realistic failure modes, not from arbitrary scenarios chosen to make the preferred plan win. At minimum, test:
- an early interruption before substantial work is completed;
- a mid-horizon interruption;
- a late interruption near a deadline;
- two separated interruptions;
- an estimate overrun;
- an interruption combined with an overrun;
- a new obligation arriving after the original plan;
- a repeated deferral of recoverable work.

Where the size or timing of a plausible disruption is unknown, label the test assumption. Do not infer a probability or guarantee from a deterministic example.

### 18.10 Decision procedure refinement

The candidate allocation procedure must now do the following before selecting a whole-horizon plan:

```
COMPARE_RESILIENCE_PROFILES(candidate_allocations, stress_set):

    for each candidate:
        reject hard-constraint violations
        verify ordinary (no-disruption) feasibility
        for each scenario in the shared stress_set:
            apply the disruption to the same starting snapshot
            replan using the same policy and evidence rules
            record deadline outcomes, displaced work,
                   remaining capacity, reservation impact,
                   and sustainability
        retain the complete profile; do not collapse it to one score

    remove any candidate robustly dominated across comparable outcomes

    if one candidate remains and it has no hidden material loss:
        select it and explain the advantage
    otherwise if the learner's standing preference resolves the difference:
        select the matching candidate and explain the trade-off
    otherwise:
        show the few materially distinct alternatives and ask
        only for the unresolved learner-valued decision
```

This is still a candidate comparison rule. The generation of a sufficiently representative stress set, the policy for selecting disruption magnitudes, and the method for limiting candidate-allocation search remain open design questions.


## 19. Baseline challenge: why common scheduling strategies are insufficient

A scenario-first design should compare the candidate policy with simple alternatives. Otherwise, a complicated explanation can merely rationalise a result that a simpler rule would achieve.

Use the same work totals and 120-minute daily ceilings from Section 15.

### 19.1 Evenly spread everything

A mechanical even-spread policy allocates 24 minutes of the assignment and 18 minutes of reading to each weekday, keeps consolidation on Monday and the project on Thursday.

| Day | Allocation | Total |
|---|---|---:|
| Monday | Assignment 24 + reading 18 + consolidation 45 | 87 |
| Tuesday | Assignment 24 + reading 18 | 42 |
| Wednesday | Assignment 24 + reading 18 | 42 |
| Thursday | Assignment 24 + reading 18 + project 60 | 102 |
| Friday | Assignment 24 + reading 18 | 42 |

The totals reconcile: assignment 120, reading 90, consolidation 45 and project 60. Nothing exceeds the daily ceiling.

But the assignment has only 72 of its 120 minutes completed by Wednesday, so the artificial target is missed by 48 minutes despite ample earlier capacity. The policy has spread work evenly without showing why that distribution is better. It also leaves 42 minutes of required work on Friday, when the front-loaded plan has already finished.

A 60-minute Wednesday interruption does not displace this plan's 42-minute Wednesday allocation, and a separate 60-minute Friday interruption still leaves 60 minutes for the 42-minute Friday allocation. So even-spreading survives those two exact shocks. That does not make it equivalent to Allocation A: it misses the learner's target and keeps work alive until Friday. If the Friday interruption were 90 minutes, only 30 minutes would remain and the final 12 minutes would be short. The point is not that even-spreading always fails; it is that equal daily quantities are not themselves a reasoned objective.

### 19.2 Latest-safe / just-in-time allocation

A latest-safe policy could allocate the assignment's full 120 minutes on Friday, put reading at 30 minutes on Monday, Tuesday and Wednesday, keep consolidation on Monday, and preserve the Thursday project reservation.

| Day | Allocation | Total |
|---|---|---:|
| Monday | Reading 30 + consolidation 45 | 75 |
| Tuesday | Reading 30 | 30 |
| Wednesday | Reading 30 | 30 |
| Thursday | Project 60 | 60 |
| Friday | Assignment 120 | 120 |

This is nominally feasible, but it deliberately puts the entire externally bounded assignment on the final day. It misses the artificial target and has no tolerance for a Friday interruption: even a 30-minute loss leaves only 90 minutes for a 120-minute assignment. It is the clearest example of confusing "there is a theoretical slot before the deadline" with "the plan is resilient".

### 19.3 Static priority ordering

A fixed ranking such as "assignment first, consolidation second, reading third" might allocate 120 minutes to the assignment on Monday, move consolidation to Tuesday and complete reading on Wednesday. That happens to fit the original case because Tuesday remains acceptable for consolidation.

Change one fact: suppose the learning source says Monday is the last useful consolidation opportunity. The same static ranking now sacrifices that opportunity even though a split allocation of assignment 75 + consolidation 45 on Monday, followed by assignment 45 on Tuesday, preserves both. A static rank cannot express the changed consequence unless it is replaced by the source-aware comparison already required by Stage 2.

This does not prove that assignment-first is always wrong. It proves that a fixed task-type ranking cannot be the governing rule.

### 19.4 Maximum-work allocation

The known obligations total 315 minutes. There is no evidence that the remaining 285 minutes should become additional work. A policy that fills all 600 minutes would need to invent extra practice, extend goals beyond their targets or displace unallocated/free time without establishing marginal benefit.

The correct output is not "315 minutes is too little". It is "the known goals are satisfied; the remaining capacity is uncommitted and may remain free". If the learner is ahead of pace and an additional meaningful activity has genuine value, it can be considered as a separate optional candidate. The Scheduler must not maximise hours as a proxy for outcomes.

### 19.5 Baseline conclusion

The same facts produce different failure modes:

- even-spread ignores the artificial target and keeps required work alive later than necessary;
- latest-safe leaves the assignment exposed to a late interruption;
- static priority cannot adapt when the source-defined learning window changes;
- maximum-work confuses available capacity with worthwhile demand.

The preferred policy is therefore not "always front-load". It is: **complete suitable, consequential work early when the full allocation remains sustainable and doing so does not sacrifice a stronger time-sensitive opportunity or learner-valued commitment.** Then preserve the resulting capacity rather than automatically filling it.

## 20. Allocation construction — candidate model specified, proof pending

The initial phrase "distribute meaningful work units across eligible days" was under-specified. Section 21 now replaces it with a finite search over source-valid work units, hard constraints, future-relevant state and Pareto pruning. Section 19 supplies the baseline challenges; Section 18 defines how candidate resilience profiles are compared.

This closes the gap in *describing how candidates are generated* at the conceptual level. It does not yet prove the search is correct, computationally practical or globally optimal. Those are explicit proof obligations in Sections 21.6 and 21.8. Until they pass, the search remains a candidate design, and a truncated search must never be presented as an optimum.

## 21. A concrete finite search model for whole-horizon allocation

The previous section identified candidate strategies but did not yet define the search that constructs them. The Scheduler needs a finite, reproducible search over meaningful work units—not a vague instruction to "distribute" work and not an arbitrary score.

### 21.1 Convert obligations into allocatable units

For each obligation or goal, construct a set of remaining work units:

- Prefer source-defined milestones or learner-recognisable pieces.
- If a task is divisible, use its documented minimum meaningful chunk and a supported duration estimate for each chunk.
- If a task is not known to be divisible, keep it as one unit with its continuity requirement.
- If neither effort nor a meaningful next piece is known, schedule a bounded scoping action; do not invent a duration for the whole task.
- Keep non-time quantities (pages, questions, cards, chapters) in their native units. Convert them to time only where comparable evidence supports that conversion.
- Separate required work needed to meet an external obligation or learner-endorsed target from optional stretch units. A weekly pace target does not silently make every possible extra unit mandatory.
- For long-horizon goals, retain target progress, current pace and optional additional progress as distinct fields. The search may compare stretch units, but it must not invent extra demand or maximise completed minutes for their own sake.

A unit is not automatically a focus session. The allocation search decides the day-level distribution; the placement stage later decides whether the units can fit into actual clock windows and how they should be grouped into sessions.

### 21.2 Decision variables and constraints

For each work unit (i) and day (d), let (z_{i,d}) indicate whether that unit is allocated to that day. For a divisible work item, each meaningful chunk is a separate unit. Let (m_i) be its supported estimated duration and (C_d) the realistic work capacity for that day after fixed commitments and essential recovery.

```text
sum over i (m_i * z[i,d]) <= C[d]
```

This is the daily capacity rule in plain language: the estimated work allocated to a day cannot exceed that day's supported work budget. Breaks and transitions must either already be excluded from (C_d) or be explicitly included in the left-hand side—never both. The value (m_i) is an estimate, not a fact: retain its source, confidence and (where supported) plausible range. Test feasibility under the baseline estimate and relevant higher-duration cases. If no defensible estimate or range exists, keep the unit uncertain and create a scoping action; never silently treat it as zero.

Each unit may be allocated at most once:

```text
sum over d z[i,d] <= 1
```

For a hard external deadline (D_i), all required units must be allocated no later than that date, or the plan must report the shortfall. For an artificial target date, record whether the target is achieved and how much margin remains; do not turn it into a hard deadline. Source-defined last-useful learning windows are handled according to their actual consequence, not automatically treated as assignment deadlines.

Additional constraints:
- A unit can only be allocated to an eligible day/window.
- A prerequisite must be satisfied before its dependent unit.
- A fixed event, hard reservation or essential recovery interval cannot be displaced by ordinary allocation.
- A firm reservation is preserved by default; a candidate that moves it is a proposed negotiation and cannot be silently selected.
- The sum of demanding work must remain within the supported daily and cumulative workload envelope.
- A work unit requiring a continuous interval must later fit one real suitable window; a daily total alone cannot validate it.

### 21.3 Search by day, retaining only non-dominated partial states

The finite search can be expressed as a dynamic programme over the ordered planning days.

A search state contains:
- the next day to allocate;
- the remaining work units for each obligation;
- the remaining capacity in each relevant day/window;
- which hard deadlines, artificial targets and source-defined learning windows have been met or passed, including when they were met;
- carried-work age and repeated-deferral history where these change future learning or workload consequences;
- cumulative and recent workload features needed by the validated sustainability policy (for example, consecutive demanding days), without inventing a health diagnosis;
- reservation decisions and any required learner consent;
- estimate ranges/confidence and any unresolved uncertainty that can change future feasibility;
- the accumulated outcome record for the partial allocation, including completed-before-shock work, target margin, learning delay and remaining optional capacity.

For each day, enumerate the valid combinations of meaningful units that fit that day's constraints. For each combination:

1. subtract the allocated units from the remaining work;
2. update cumulative progress and deadline/target status;
3. calculate whether the remaining demand can still fit into the remaining eligible capacity;
4. discard the state if a hard constraint is violated or a hard deadline has become mathematically impossible;
5. merge states with identical future-relevant facts, retaining only the non-dominated accumulated outcome records.

Two partial states are equivalent for future search only if they have the same remaining work, same future eligibility, same remaining capacities, same reservation/constraint state, and the same future-relevant learning-debt, workload-history and uncertainty state. Among equivalent states, discard one only when another is no worse on every comparable accumulated outcome and better on at least one. Do not discard a state merely because it has used more time earlier: that earlier use may have completed a deadline-bound task and created valuable later optionality. Conversely, do not merge two states merely because their remaining task totals match if one has accumulated a heavier run of demanding days or a more costly repeated deferral.

At the end of the horizon, retain the non-dominated complete allocations. Then apply the common disruption stress set to each and compare the resulting resilience profiles as defined in Section 18.9.

This is a finite search because the work units and planning days are finite. Its practical size depends on how finely divisible work is represented. That is why natural work units and minimum meaningful chunks are important: arbitrary one-minute fragments would create a huge search space and false precision. A small exhaustive sanity check illustrates the issue: with five 120-minute days, 15-minute units for 120 minutes of assignment, 45 minutes of consolidation (eligible Monday/Tuesday), 90 minutes of reading and a 60-minute project fixed on Thursday, there are 277,062 distinct complete allocations before Pareto pruning. A memoized feasibility search visits 1,134 distinct (day, remaining-demand) states across the horizon, with 252 residual-demand states at the final boundary. Requiring the assignment to finish by Wednesday reduces the complete allocations to 24,256, but still leaves many alternatives. This shows why state merging can help—but does not prove that the accumulated Pareto frontier stays small once workload history, uncertainty and scenario outcomes are retained.

### 21.4 Search pseudocode

```
SEARCH_ALLOCATIONS(days, work_units, constraints):

    states = { initial_state(days, work_units, constraints) }

    for day in days in chronological order:
        next_states = {}

        for state in states:
            choices = enumerate_valid_unit_combinations(
                remaining_units = state.remaining_units,
                eligible_windows = day.eligible_windows,
                capacity = state.remaining_capacity,
                prerequisites = state.prerequisites,
                reservations = state.reservations
            )

            for choice in choices:
                candidate = apply_choice(state, day, choice)

                if violates_hard_constraint(candidate):
                    continue

                if any_hard_deadline_cannot_fit(candidate, future_days):
                    continue

                key = future_relevant_state(candidate)

                next_states[key] = pareto_insert(
                    next_states[key],
                    candidate
                )

        states = all_retained_states(next_states)

    complete = states_that_resolve_or_explicitly_report_all_demand(states)
    return pareto_frontier(complete)
```

The pseudocode says exactly what is searched: valid combinations of meaningful work units are considered day by day; impossible branches are removed early; partial branches with the same future possibilities are compared; the result is a set of non-dominated complete allocations, not one arbitrary schedule.

### 21.5 What happens when the search cannot produce one clear winner?

The search must not hide uncertainty or return a false optimum.

- If one allocation dominates the others across the relevant comparable outcomes and disruption set, select it automatically.
- If several remain and the learner's standing preference for sustainable early progress resolves the difference without a hidden material loss, select the matching allocation and explain the trade-off.
- If the remaining plans trade off genuinely incomparable learner-valued outcomes, present only the materially distinct alternatives and ask about that unresolved value choice.
- If no candidate satisfies the hard constraints, report the shortfall and the smallest meaningful changes that could restore feasibility.
- If a computational search limit is reached before the frontier is established, label the result as the best candidate found so far, not as optimal. Prefer a known-feasible, transparent baseline over a fabricated claim of optimality.

### 21.6 Remaining proof obligations

This search model is now specific enough to test, but it is not yet approved. It still needs:
- a worked trace of the state transitions for the five-day example, showing why Allocation A survives and why the later-loaded alternatives are dominated or remain incomparable;
- a complexity test using realistic counts of work units and days;
- proof that the pruning rule never discards a future-relevant alternative;
- a clear treatment of duration ranges and uncertain work units;
- a rule for when clock-window placement failure sends the allocation back into the search;
- evidence-based limits for disruption scenarios and search effort.

Do not move to production code until these checks and the remaining requirement groups are complete.


### 21.7 Worked state trace for the five-day allocation

For a small search trace only, assume assignment, consolidation, reading and the project can be represented as 15-minute meaningful units. This is an explicit modelling assumption for the example, not a universal chunk size.

Initial demand is 8 assignment units, 3 consolidation units, 6 reading units and 4 project units. Each day has capacity for 8 units. Consolidation is eligible Monday or Tuesday; the project is fixed on Thursday. All assignment and reading units must be completed by Friday; the assignment's artificial target is Wednesday.

| End of day | Allocation A: remaining A/C/R/P units | Allocation B: remaining A/C/R/P units |
|---|---|---|
| Start | 8 / 3 / 6 / 4 | 8 / 3 / 6 / 4 |
| Monday | 3 / 0 / 6 / 4 | 6 / 0 / 6 / 4 |
| Tuesday | 0 / 0 / 3 / 4 | 4 / 0 / 4 / 4 |
| Wednesday | 0 / 0 / 0 / 4 | 2 / 0 / 2 / 4 |
| Thursday | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |
| Friday | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |

Both paths are feasible without disruption and satisfy the Friday external deadline. Allocation A also completes the assignment by Tuesday and reading by Wednesday, meeting the artificial target. Allocation B completes the assignment and reading on Thursday, so it misses the artificial target despite having unused capacity earlier in the week.

Now apply the same 60-minute Wednesday interruption before Wednesday's work:

- Allocation A has only 3 reading units (45 minutes) remaining for Wednesday. They fit inside the 60 minutes left. The assignment and consolidation are already complete.
- Allocation B has 2 assignment units and 2 reading units (60 minutes) planned for Wednesday. None of that work can be done. Thursday is already full with 2 assignment units, 2 reading units and the 4-unit firm project reservation. Preserve the project and move the 4 displaced units to Friday.

The same disruption therefore leaves A with no displaced required work and leaves B with 60 minutes of recovery work on Friday. A second 60-minute Friday interruption leaves B exactly enough capacity to finish, with no margin; an additional 30-minute overrun creates a 30-minute shortfall.

Now apply a 60-minute Monday interruption instead. Both allocations can be replanned to the same path: Monday consolidation 45 + assignment 15; Tuesday assignment 105 + reading 15; Wednesday reading 75; Thursday project 60. Both still meet the Wednesday assignment target under the stated divisibility and capacity assumptions. This is why the comparison must test different shock timings rather than declaring one allocation universally superior.

The trace demonstrates how the search should reason: the same remaining-work state is not enough to describe a plan. The day on which a target was achieved, the work completed before a shock, the remaining future capacity and the displaced-work profile all matter. They must be retained in the accumulated outcome record or future-relevant state used by Pareto pruning.



### 21.8 Why Pareto pruning can be safe — and when it is not

Let a search state at the end of a day be:

```text
X = (next_day, remaining_work, future_capacity,
     eligibility_and_deadlines, reservations,
     learning_debt, workload_history, estimate_uncertainty)
```

Let (Q) be the accumulated outcome record for the path that reached that state.

Two paths may be merged only when their future-relevant state (X) is identical. If path 1's accumulated record is no worse than path 2's on every comparable outcome and strictly better on at least one, path 2 can be pruned **provided that future transitions depend only on X and future outcome changes are applied identically to both paths**.

The reasoning is straightforward:

1. Identical X means both paths have the same remaining work, future opportunities, capacity, constraints and relevant history.
2. Therefore every future continuation feasible from path 2 is also feasible from path 1.
3. Applying the same continuation adds the same future consequences to both paths.
4. If path 1 already has no worse outcomes, the continuation cannot make path 2 become better.
5. Keeping path 2 would therefore add no new non-dominated complete allocation.

This is a conditional proof, not permission to merge states because their remaining task totals look similar. The state must include every path-dependent fact that can change future feasibility or consequences. For example:
- maximum consecutive demanding days must be represented in workload history;
- repeated consolidation deferral must retain its age/count and source-defined delay cost;
- a deadline or artificial target already met must retain its completion date/margin;
- a reservation proposal already rejected must retain that negotiation state;
- estimate uncertainty and the evidence used to construct the stress set must remain available.

Some outcomes, such as the maximum load on any day, are not simple additive totals. Either retain the necessary summary in X or define a valid monotone comparison for that outcome. If the correct state representation is uncertain, do not prune the path.

The dominance comparison is **componentwise**, not lexicographic. Check each comparable outcome dimension separately. A lexicographic sort would allow a small improvement in one dimension to hide a material loss in another and could incorrectly discard a non-dominated plan. Unknown or genuinely incomparable dimensions block a dominance claim; they must not be converted to zero, a worst-case number or an arbitrary weight merely to make sorting possible.

Before applying that comparison, every outcome field needs an explicit direction and comparator:

| Outcome | Comparison rule |
|---|---|
| Hard external deadline | A feasible result is better than an infeasible one. If both fail under a shock, compare the actual shortfall and consequences without relabelling the missed deadline. |
| Artificial target | Meeting the target and retaining more margin is preferable, but the target never becomes a hard constraint merely because it is preferred. |
| Source-defined learning delay | Less delay/cost is preferable only within the same source-defined measure. Do not compare a Memory retention signal with an unrelated homework score. |
| Learner-endorsed goal progress | More progress toward the stated goal is better up to the meaningful target. Progress beyond it is a separate marginal-value decision, not an unlimited bonus. |
| Displaced/recovery work | Less displaced work and less damage to later feasibility is preferable. The identity and deadline of the displaced work matter, not only its minutes. |
| Reservation impact | Preserving a higher-firmness reservation is preferable when its learner-valued meaning is comparable. Hard, firm and soft are not converted into numeric values or treated as interchangeable. |
| Sustainability | A violation of essential recovery or a supported workload limit makes the candidate invalid. Among valid candidates, cumulative/consecutive load is compared only using the validated capacity model. |
| Future optional capacity | More suitable, uncommitted capacity before relevant boundaries is preferable when it does not conceal an unmet goal or stronger obligation. |
| Uncertainty | A plan that resolves decisive uncertainty is preferable when the scoping action is worthwhile. Unknown evidence cannot be treated as a neutral score or used to claim dominance. |

If an outcome has no defensible comparison rule, it remains incomparable and the relevant alternatives stay on the frontier. This is intentional: the algorithm must preserve a real trade-off rather than manufacture a winner.

**Acceptance test for the pruning implementation:** for many small generated planning problems, run both an unpruned exhaustive enumerator and the pruned dynamic programme. After applying the same outcome and stress rules, their final non-dominated frontiers must be identical. Include cases with repeated deferral, different completion dates, consecutive high-load days, reservation rejection, uncertain durations and incomparable outcomes. A single counterexample invalidates the pruning rule until the missing state is represented.

**Exploratory scratch check:** a separate three-day toy model with three obligations, a hard day-two deadline, four work units of capacity per day and objectives for each task's completion day, peak daily load and maximum consecutive full-capacity days produced 153 feasible complete allocations. Exhaustive enumeration and a Pareto dynamic programme retaining the previous full-day/run state returned the same seven non-dominated outcomes. This is evidence that the state-and-frontier structure can work on a tiny model; it is not a repository test, a proof for the full Scheduler or a realistic performance benchmark. The exercise also exposed why the comparator must be componentwise rather than lexicographic. A second deterministic scratch batch tested 100 generated small cases (2–4 days, 2–3 obligations, 1–3 units per obligation, daily capacities of 2–4 units and hard deadlines). Across 1,596 feasible allocations in total (maximum 403 in one case), exhaustive enumeration and the pruned DP returned identical frontiers in all 100 cases. These tests included completion day, peak daily load and consecutive full-capacity days, but not the full Scheduler's reservations, uncertainty, learning debt or scenario profiles. They strengthen the small-model evidence without replacing full-model proof. A repository test-only harness now implements both exhaustive enumeration and the pruned dynamic programme independently at the search-control level, using the same transition rules and componentwise outcome definition. It checks a hand-worked mixed-deadline case, preservation of the current full-day run in the state key, 100 deterministic generated cases, infeasible deadlines, incomparable outcomes, fixed reservations represented as unavailable daily capacity, capacity monotonicity, deadline monotonicity, deterministic replay, additive source-defined learning-window delay and post-shock replanning from remaining-work snapshots. GitHub Actions ran the harness successfully: 11 checks passed, 0 failed. The same run executed the complete zero-dependency suite: 1,343 assertions passed, 0 failed. The post-shock case demonstrates why work completed before a disruption changes recovery feasibility: the early-completed allocation survives a second lost window while the later-loaded allocation does not. This is a reduced recourse test, not a full replay of the original allocation policy. The fixed-reservation case currently verifies only the capacity boundary; it does not yet model negotiable reservation firmness or consent. The learning-delay case tests increasing marginal source-defined cost across consecutive late days. It does not yet model multi-cycle or resettable learning-debt state, such as a task being partially consolidated, deferred again in a later cycle, and carrying forward a distinct debt history. This is meaningful verification of the reduced model, not proof that the proposed full Scheduler state contains every relevant distinction.

Additional property tests:
- adding genuinely usable capacity must not make a previously feasible allocation infeasible;
- adding required work must not improve the same deadline's remaining-capacity margin;
- moving a hard deadline earlier must not increase the set of feasible allocations;
- removing a confirmed fixed-event block must not reduce feasible capacity;
- the same snapshot and policy version must produce the same frontier and selected explanation;
- replaying a disruption must never duplicate work, consume a reservation twice or erase the original decision.

If the unpruned comparison is too large even for the small verification cases, the pruning proof is not yet established. If the production search uses a bounded heuristic, its output must be labelled best-found rather than globally optimal.




### 21.9 Scaling the search without pretending it is free

The toy counts show that a finite search can still be too large. The implementation must not assume that Pareto pruning alone makes every horizon cheap.

The candidate scaling strategy is:

1. **Aggregate interchangeable units.** Work units may be represented as counts when they have the same source, duration class, eligibility, deadline/learning boundary and consequence. Preserve the underlying item IDs and evidence so the selected allocation can be expanded back into individual work. Do not aggregate units whose memory urgency, prerequisite or continuity differs materially.
2. **Use one rolling horizon at two resolutions.** Keep near-term days and real clock windows detailed. Represent farther goals by weekly demand, pace and capacity envelopes until they enter the detailed horizon. Expand a weekly bucket into daily work units as its deadline or learning boundary approaches. This is one allocator at different resolutions, not a separate weekly planner.
3. **Partition only truly independent work.** A group may be searched separately only if it shares no capacity constraint, deadline interaction, prerequisite, reservation or learner-valued trade-off with another group. Combine the resulting non-dominated frontiers afterward. If there is a shared constraint, the groups are not independent.
4. **Prune with valid bounds.** Before branching, compare remaining required effort with the suitable future capacity before each hard boundary. Reject a branch when even its best possible continuation cannot meet that boundary. Use analogous upper bounds for target progress, but do not turn a soft target into a hard rejection.
5. **Retain the Pareto frontier, not every path.** Merge equivalent future states and preserve incomparable accumulated outcomes. Never cap the frontier by silently dropping the least-preferred-looking options.
6. **Expose search completeness.** If the exact search cannot finish within its computation budget, return a feasible best-found plan only with an explicit search-complete=false status, the reason and the unsearched scope. Do not label it optimal. Prefer a transparent baseline if no trustworthy candidate has been found.

A constraint-programming solver may be appropriate if the measured search space justifies it, but the solver must preserve the same hard constraints, explicit outcome comparators and Pareto semantics. A single weighted objective must not be introduced merely because a library makes it convenient.

**Benchmark requirement:** test representative synthetic and real anonymised workloads at increasing numbers of work units, distinct deadlines, reservations and goal types. Measure state count, frontier size, runtime and memory, and compare the pruned result with exhaustive enumeration on smaller versions of the same cases. The acceptable computation budget is a product constraint to measure; it must not be guessed from the tiny example.

## 22. Remaining learner-feedback reality checks

The resilience and baseline cases do not by themselves validate estimate adaptation, ahead-of-pace progress, sustainable sacrifice or reservation negotiation. These cases isolate those behaviours so they cannot be lost inside the main five-day example.

### 22.1 One unusual duration must not rewrite the estimate

A learner and Scheduler are planning three comparable Chemistry work pieces.

| Observation | Learner estimate | Scheduler prediction before session | Confirmed actual duration |
|---|---:|---:|---:|
| Piece 1 | 35 min | 30 min | 45 min |
| Piece 2 | 35 min | 30 min | 31 min |
| Piece 3 | 35 min | 30 min | 32 min |

The 45-minute first result is valid actual-duration evidence, but it is not enough on its own to replace the general prediction. The later comparable results cluster near 31–32 minutes. The Scheduler should retain all observations, distinguish the learner's estimate from its own prediction, and update gradually from the repeated pattern rather than either jumping to 45 or ignoring the evidence.

If the first session was interrupted, that context must be preserved; it may not be comparable to uninterrupted sessions. A manual report of actual duration is accepted just like a timer-confirmed report, with its precision and confidence recorded. The preferred focus length (for example, 25 minutes) remains a separate setting: it may divide a 60-minute task into sessions, but it does not mean the task only requires 25 minutes.

**What this proves:** the algorithm needs separate estimate histories and a context-aware repeated-observation rule. It does not yet select a numeric adaptation rate; that rate must be calibrated against historical replay rather than guessed.

A candidate update rule is:

```text
UPDATE_DURATION_MODEL(work_context, learner_estimate, scheduler_prediction, actual):
    record all three values against the same work-unit scope
    record whether actual is manual/timer-confirmed and whether it includes
        interruptions, breaks, waiting or a scope change

    comparable = prior observations with matching task class, unit size,
                 scope and execution conditions
    if comparable evidence is below the calibrated minimum:
        retain the current general prediction
        retain the new observation as evidence
        return

    target = median(comparable actual duration per unit)
    spread = robust dispersion of those comparable actuals
    if the recent residual pattern is inconsistent:
        retain the prediction and widen/mark uncertainty
        return

    move the prediction gradually toward target,
        with a calibrated maximum adjustment per update
    update the prediction range from observed spread
    never overwrite the learner's own estimate
```

The median limits the influence of one unusually long session; the consistency check prevents a mixed set of results from being mistaken for a trend. The minimum evidence count, consistency threshold and maximum adjustment step are calibration parameters, not constants to invent in the design. Historical replay must select them by testing forecast error and stability on held-out comparable work.

### 22.2 Ahead-of-pace progress can be worthwhile without filling all remaining time

A learner has a 300-page book goal for the month and a weekly target of 100 pages. By Wednesday, 120 pages have been read. The learner is 20 pages ahead of the weekly target trajectory and has 180 pages left for the month.

On Thursday, 90 minutes of supported work capacity remain. A 45-minute homework obligation is due Friday. A further 30 pages of reading are expected to take 30 minutes based on comparable evidence.

A defensible allocation is:
- 45 minutes of homework, protecting the external deadline;
- 30 minutes of additional reading, advancing the larger month-long goal;
- 15 minutes left unallocated.

The Scheduler should not stop reading merely because the weekly target has been met: the additional pages have a real downstream benefit and fit without displacing the homework. But it should not invent another 15-minute task simply to fill the remaining capacity. If the learner reports fatigue or the reading quality is falling, the marginal benefit changes and the extra reading can be omitted.

This is a conditional stretch allocation, not a new daily quota. The Scheduler should compare the marginal value of extra progress with what the time would otherwise be used for, then preserve the option to stop.

Now compare the *next* optional unit. The following 30 pages are a denser section expected to take 60 minutes, and there is no assessment or other source evidence that completing it this week has a special time-sensitive benefit. It may still be worthwhile for the learner's longer reading goal, but its marginal benefit is lower relative to the time it consumes. The Thursday plan should not turn the remaining 15 minutes into a forced extra task, nor should it automatically reserve another hour of reading later in the week. Preserve that capacity unless the learner's stated preference or new evidence justifies the next unit. This is the difference between being opportunistically ambitious and maximising work for its own sake.

### 22.3 Temporary discretionary sacrifice versus a repeated pattern

Assume a week has 450 minutes of supported weekday work capacity after fixed commitments, breaks and essential recovery. A new assessment creates 435 minutes of schoolwork demand. The learner also has a 60-minute firm personal-project reservation on Thursday. Saturday has a confirmed 60-minute window that could hold the project instead.

Keeping the project on Thursday leaves only 390 weekday minutes for schoolwork, a 45-minute shortfall. A specific negotiated alternative is:
- move the 60-minute project reservation from Thursday to Saturday;
- use the released Thursday time for the 45-minute schoolwork shortfall;
- retain 15 minutes of weekday capacity unallocated;
- preserve sleep and essential recovery throughout.

For a one-off demanding week, this is a reasonable proposal if the learner accepts it. It is not a universal instruction to sacrifice personal projects whenever schoolwork exists.

If the same arrangement is proposed repeatedly over several weeks, the Scheduler must reassess the pattern. Rising backlog, repeated overruns, deteriorating learning outcomes or falling follow-through are evidence that the current workload may not be sustainable. The response is not to keep moving the project and consuming every remaining margin. Reconsider the workload, scope, target, commitments and recovery. Do not diagnose a health condition; use observable planning outcomes and preserve essential recovery as a hard boundary.

### 22.4 A rejected reservation must not become a recurring negotiation loop

In the preceding case, suppose the learner says: "Keep Thursday's project time. Do not suggest moving it again."

The Scheduler records that decision and recalculates with the Thursday reservation preserved. It should then show the 45-minute shortfall and the remaining alternatives: reduce or defer lower-consequence work, seek a legitimate deadline/scope change, or report that the current plan is infeasible. It must not keep presenting the same Saturday move as if the learner had not answered.

If genuinely new material evidence later changes the trade-off—for example, a newly confirmed high-consequence deadline with no other feasible capacity—the Scheduler may explain that the situation has changed and ask whether the learner wants to reconsider. It must identify the new fact and the changed arithmetic. It must not disguise the same old argument as new evidence.

### 22.5 Allocation first, sessions second

Suppose the allocation decision gives an assignment 90 minutes of work on Monday. The learner's preferred focus length is 20–25 minutes. If the task can be divided into meaningful pieces and the availability supports it, the session layer could construct:

| Session | Work duration |
|---|---:|
| 1 | 25 min |
| 2 | 25 min |
| 3 | 20 min |
| 4 | 20 min |
| **Total allocated work** | **90 min** |

Three 5-minute breaks add 15 minutes of clock time, so the placement requires 105 minutes before any extra transition allowance. If only 95 minutes are available, this exact construction does not fit; the Scheduler must alter the session pattern, move some work to another day or report the placement shortfall. It must not pretend breaks are free.

If the assignment requires a genuinely continuous 60-minute block, the four-session split is invalid even though the total work duration is correct. The session constructor must respect continuity and natural stopping points. The current whole-session placement code can check whether proposed sessions fit, but it does not itself derive these work allocations or split an underlying task into meaningful pieces.

### 22.6 Consequences for the algorithm

These cases add concrete rules:

1. Duration calibration must use repeated comparable outcomes, preserve learner and Scheduler estimates separately, and treat one unusual result as weak evidence.
2. Ahead-of-pace progress is a candidate for optional stretch work when it advances a learner-endorsed longer goal and has worthwhile marginal benefit; it is not a command to fill spare time.
3. Discretionary reservations may be negotiated during a temporary high-demand period, but essential recovery is not a source of capacity and repeated sacrifice must trigger a workload review.
4. A clear rejection ends the same negotiation. Only materially new evidence can reopen it, and the changed trade-off must be explained.
5. Allocation duration and focus-session duration are different quantities; breaks and continuity must be included when testing actual placement.

The numeric estimate-adaptation rate, evidence threshold for sustainable capacity changes and marginal-value model remain open. The examples establish required behaviour, not calibrated constants.


### 22.7 A soft reservation has value even when it is movable

Suppose an assignment needs 60 minutes by Wednesday. Only 15 minutes of suitable capacity exist on Monday and 15 on Tuesday. Wednesday has 60 minutes, including a learner-declared 45-minute soft recreation reservation. Assume the assignment can be divided into meaningful 15-minute pieces and Thursday has a confirmed 15-minute window for the displaced recreation.

The assignment can meet its deadline if 15 minutes are done Monday, 15 Tuesday and 30 Wednesday. That requires moving only 15 minutes of the Wednesday reservation to Thursday, leaving 30 minutes of the original recreation block intact. The Scheduler should explain the exact 15-minute displacement and offer the Thursday recovery.

If the learner declines, preserve the 45-minute reservation and report that only 45 of the 60 assignment minutes can fit by Wednesday under the known capacity. Do not treat "soft" as zero value, and do not erase the reservation without consent. The decision is a real trade-off, not an automatic override.

### 22.8 Parallel activity is allowed only during genuine passive waiting

A software build is confirmed to run for 15 minutes without requiring attention or interaction. During that wait, the learner can read a 10-minute passage, pause immediately if the build needs attention, and resume without losing either task's state.

The two activities may overlap in wall-clock time because the build is genuinely passive and the reading is independently pausable. Record 15 minutes of elapsed build time and 10 minutes of active reading effort; do not count 25 minutes of elapsed time or pretend that two demanding focus tasks were performed simultaneously.

If the build requires monitoring, interactive input or rapid response, it is not passive. Treat the tasks sequentially and include switching/setup time. The default is no parallel allocation unless the waiting condition and independence are evidenced.

### 22.9 A rejected recovery slot is not a real recovery opportunity

A 45-minute consolidation piece is useful Monday and can normally move to Tuesday. The Scheduler identifies a 45-minute Tuesday window, but the learner says that window is unavailable for this work and asks not to be offered it again.

That slot must be removed from the recovery candidates. The Scheduler must not keep saying "do it tomorrow" simply because the calendar contains 45 free minutes. It must look for another source-valid opportunity before the learning boundary, use Monday if a competing task can safely move, or report that no safe recovery is currently established. If the learner rejects every available slot, record the resulting learning risk rather than treating a rejected slot as spare capacity.

### 22.10 Historical replay must not leak future evidence

To evaluate a Scheduler policy, replay each historical decision from the exact source snapshot that existed at that decision time.

For a Monday decision, the replay may use the Monday task estimate, availability, deadlines, learning evidence and preferences. It must not use the actual duration reported on Tuesday, the completion event from Wednesday or the interruption that only became known later. Those later events are used only to evaluate the Monday prediction after the fact.

Compare the candidate policy with the previous policy and simple baselines on held-out periods. Record both successful outcomes and regressions. A counterfactual schedule that was not selected remains a forecast; do not label its imagined completion or learning result as observed. A policy change is accepted only when the evidence supports improvement on the intended outcomes without hiding material regressions elsewhere.

### 22.11 A week-ahead target when the workload makes it feasible

An assignment has an external deadline 14 days from now and 240 minutes of supported remaining work. The learner's preferred artificial target is seven days before the external deadline. Assume 60 minutes of suitable capacity are available on each of the next seven days, with no stronger obligation competing for those windows.

The week-ahead target is feasible: 240 minutes can be completed across four of those days, leaving three days of margin before the target and a full week before the external deadline. A latest-safe policy that waits until the final three days has only 180 minutes of capacity and cannot complete the assignment on time under the same assumptions.

If the next seven days are already congested, the Scheduler must calculate whether the week-ahead target is genuinely feasible. If not, it should retain the preferred target as missed/at risk and test the two-day-early fallback. If even that is infeasible, report the actual external-deadline risk. Do not repeatedly move the artificial target forward just to make the plan appear successful.

This demonstrates the target preference as a planning margin: aim for about a week early where realistic, preserve at least two days where feasible, and never confuse either target with the externally imposed deadline.

A fallback variant makes the two margins distinct: suppose only 120 minutes of capacity exist in the first seven days, but 60 minutes are available on each of days 8–12. The week-ahead target is infeasible because only 120 of the required 240 minutes fit by day 7. The two-day-early target on day 12 is feasible because 120 + (5 × 60) = 420 minutes are available by then. The Scheduler should therefore use the two-day margin rather than either falsely claim the week-ahead target is feasible or wait until the final two days.

### 22.12 A genuinely incomparable choice should be asked once, not scored secretly

Thursday has 60 minutes of suitable unallocated capacity. There is no urgent deadline or source-defined learning window. Two learner-endorsed options fit and are sustainable:
- 30 pages of extra reading, advancing the month-long book goal;
- a 60-minute recreation reservation the learner has said is valuable.

Neither option makes the other objectively wrong. The reading advances a goal; the recreation preserves valued free time. No evidence establishes a common unit that makes 30 pages "worth" 60 minutes of recreation.

If the learner has already stated a relevant preference for extra reading when ahead of pace, apply it and explain the trade-off. If no relevant preference exists, ask one focused question about this slot. Record the answer only at the scope the learner intended; choosing reading once does not mean all future recreation should be sacrificed.

This is the correct use of learner input: not asking the learner to calculate the schedule, but asking only when the remaining decision genuinely depends on a value the Scheduler cannot infer.
## 23. One integrated Scheduler: whole-horizon allocation feeds today's choices

The Scheduler must not become two independent planners: one that allocates the week and another that separately chooses today's tasks. They are two stages of **one decision engine**, using one source snapshot, one obligation model, one time ledger and one policy version.

Stage 3 owns the whole-horizon allocation. The daily procedure in Stage 2, Section 11, owns the protected set, daily list, choice menu and learner-facing explanation for the current date. The daily procedure must consume the selected horizon allocation; it must not silently rebuild a competing allocation or count the same capacity again.

### 23.1 What the horizon allocator decides

The outer allocation layer decides:
- which meaningful work units should receive time within the planning horizon;
- the total amount of work assigned to each day or milestone;
- which obligations need an action today and which have a named safe later opportunity;
- how early progress changes future deadline margin and optional capacity;
- what work is displaced, what recovery opportunity it consumes and which reservations are affected;
- which allocations are robustly preferable, incomparable or infeasible.

A day-level allocation is not automatically a clock-time appointment. Exact clock-time placement is created only where the availability and work-continuity evidence supports it. Future allocations remain provisional until they are selected/committed under the session lifecycle rules.

### 23.2 What the daily layer decides

After the horizon allocation has been selected, the daily layer decides:
- the complete list of responsibilities and worthwhile actions relevant today;
- which boundaries require action today and which are protected by a credible later allocation;
- the small set of ordinary, individually feasible choices that can coexist with today's protected work;
- a suggested starting option where the learner's standing preferences and current evidence support one;
- which alternatives would displace protected work and therefore require an explicit override.

The menu options are alternatives, not extra allocations. Choosing one consumes the corresponding part of today's capacity. If the learner chooses an option that changes the selected horizon allocation, the Scheduler must re-run the affected allocation and show what moved; it must not leave the old weekly plan in place as though nothing changed.

### 23.3 Integrated end-to-end procedure

```
RUN_SCHEDULER(snapshot, horizon, learner_context, policy):

    1. TAKE_TRUSTWORTHY_SNAPSHOT
       read authoritative sources and versions
       preserve observed, reported, forecast, estimated and unknown facts
       refresh any material source that changes during the build

    2. RECONSTRUCT_WORK_UNIVERSE
       deduplicate obligations and existing sessions
       derive meaningful work units and scoping actions
       preserve source-owned completion rules and learning evidence
       keep goals, fixed events, reservations and routines distinct

    3. BUILD_ONE_TIME_LEDGER
       generate fixed-event occurrences
       reconcile availability and reservations
       protect essential recovery
       calculate daily and window capacity once
       leave unknown availability outside the capacity total

    4. BUILD_DEMAND_AND_DELAY_MODEL
       preserve learner estimates, Scheduler predictions and uncertainty
       identify external deadlines and separate artificial target dates
       obtain source-defined learning windows and delay consequences
       calculate cumulative demand, pace deficits and carried-work debt
       identify unique opportunities and prerequisites

    5. SEARCH_WHOLE_HORIZON_ALLOCATIONS
       enumerate meaningful work-unit allocations across eligible days
       enforce hard constraints and sustainable workload limits
       prune only equivalent future states using proven Pareto dominance
       report infeasibility or uncertainty instead of inventing capacity

    6. TEST_RESILIENCE_AND_COMPARE
       apply the same declared disruption set to each candidate
       replan each candidate using the same policy after each shock
       compare deadline, target, learning, goal, reservation,
              sustainability and remaining-capacity outcomes
       remove robustly dominated allocations
       apply the learner's standing preference when it resolves
              the remaining comparable trade-off
       ask only about a genuinely unresolved learner-valued conflict

    7. SELECT_ONE_HORIZON_ALLOCATION
       preserve named future opportunities and uncommitted capacity
       record what is protected, deferred, unplaced or infeasible
       do not turn date-level allocations into invented appointments

    8. BUILD_TODAY_MENU(selected_horizon_plan, current_snapshot,
                        policy, learner_context)
       invoke the daily procedure in Stage 2 Section 11
       derive today's complete work list from the shared obligation set
       identify what must receive action today
       verify named safe-later opportunities from the selected allocation
       build a choice menu that coexists with today's protected work
       suggest a starting option when the evidence supports one
       label any option that would change the horizon plan as an override

    9. CONSTRUCT_AND_PLACE_SESSIONS
       convert only selected/committed work into finite focus sessions
       respect work-piece boundaries and continuity
       include breaks and transitions in clock-time accounting
       place sessions only in real suitable windows
       if placement fails, return the affected allocation to search
       or report the work as unplaced; never double-book it

    10. EXPLAIN_AND_PERSIST
        create one decision record linking the horizon choice,
               today's menu, placements, assumptions and alternatives
        persist the revision before presenting sessions as ready
        preserve the previous revision unchanged

    11. EXECUTE_AND_REPLAN
        record actual duration and outcome separately
        accept manual duration reports with their evidence precision
        update estimates only from comparable repeated observations
        preserve unfinished work and the original decision
        on material new evidence, re-run only the affected horizon
        and dependent daily choices
```

### 23.4 The critical interface between the two layers

The hand-off must be explicit:

| Horizon allocator output | Daily layer interpretation |
|---|---|
| Work allocated to today with a boundary today | Protected today; it must receive a realistic opportunity or its risk must be surfaced. |
| Work allocated to a named later day before its latest safe boundary | Protected by a future opportunity; it need not crowd today's menu unless new evidence changes the plan. |
| Flexible work allocated today | May appear as an ordinary choice if it coexists with protected work. |
| Work not allocated because effort/availability is unknown | Remains visible as uncertain/unestimated; a scoping action may be offered. |
| Work displaced by a selected alternative | Carry it into the next horizon revision with its origin, consequence and recovery requirement. |
| Unallocated capacity | Remains uncommitted; it is not a hidden task or a promise that more work must be done. |

The daily menu must never imply that several mutually exclusive choices can all be completed in addition to the horizon allocation. It is a way to choose the next action within the selected plan, not a second source of demand.

### 23.5 Single-engine invariants

The integrated design is invalid if any of these occur:

- the daily menu offers work that makes a protected deadline infeasible without labelling it as an override;
- the daily layer allocates minutes already assigned by the horizon layer;
- a future date-level allocation is presented as a confirmed clock-time appointment without a real window;
- a learner's ordinary choice silently invalidates a future allocation without triggering a replan;
- a deferred obligation disappears or is duplicated when moving between the horizon and daily views;
- the same reserve, break or fixed event is subtracted twice;
- the Scheduler asks the learner to choose between routine plans that the standing preference and evidence already resolve;
- the Scheduler claims one globally optimal plan when the search was truncated or materially incomparable allocations remain.

This is the architecture that makes the Scheduler one engine with multiple time resolutions. The learner should not have to operate a daily planner and a weekly planner separately; the daily view is a projection of the same whole-life allocation.

**Status:** the integration contract is now explicit. It still requires a full worked trace through snapshot → allocation search → resilience comparison → today's protected set/menu → session placement → interruption/replan, plus proof of search pruning and review of all remaining requirements. Until those checks pass, the integrated algorithm remains provisional.


### 23.6 One engine, configurable learner policy

The intended product is one shared decision engine, not a separate hand-written scheduler for each activity type. The same sequence—understand obligations, build the time ledger, search feasible allocations, test trade-offs, project today's choices and learn from outcomes—applies across schoolwork, learning, projects, reading, commitments and discretionary time.

Different work types retain their own semantics and source evidence. Personalisation belongs in an explicit learner policy that adjusts how the engine resolves *soft, genuinely comparable* trade-offs. Examples include:
- preferred artificial-deadline margin;
- preference for sustainable early progress and future optionality;
- reservation firmness for different activities;
- willingness to move discretionary project/recreation time during a temporary high-demand period;
- preference for extra progress on a long-horizon goal when ahead of pace;
- preferred focus-session length and break reminders;
- tolerance for leaving capacity unallocated rather than filling every available interval.

These settings are not arbitrary hidden weights. Each has a plain-language meaning, a scope and an inspectable effect. A learner may change them; an explicit correction takes precedence over a weakly inferred pattern. If a future implementation uses numeric parameters, the interface must explain what changing the value does in ordinary language and preserve the previous value for audit.

No learner preference can:
- rewrite a source-owned deadline, completion state or learning-risk signal;
- make unknown effort or availability count as zero;
- override a hard event, essential recovery or confirmed hard reservation;
- make an infeasible allocation feasible;
- justify chronic overload.

The same algorithm therefore adapts to the learner without becoming a different opaque algorithm for each subject or activity. For the same source snapshot, learner policy and algorithm version, the result must be reproducible.

## 24. End-to-end trace: one snapshot, one allocation, one daily menu

This trace connects the whole-horizon search to today's protected set, choice menu, session placement and interruption response. It uses the five-day facts from Section 15 and the 15-minute work-unit assumption from Section 21.7. The extra clock-window detail below is an explicit assumption for the session-placement demonstration only.

### 24.1 Snapshot and one time ledger

The source snapshot contains:
- Assignment: 120 minutes remaining; external deadline Friday; learner target Wednesday.
- Lesson consolidation: 45 minutes; useful Monday, with Tuesday still acceptable according to its learning source.
- Weekly reading: 90 minutes remaining by Friday.
- Personal project: firm 60-minute Thursday reservation.
- Fixed Tuesday meeting: 60 minutes, already excluded from the day's 120-minute work capacity.
- Supported work capacity: 120 minutes per weekday, after fixed commitments and essential recovery.

The project reservation is included in Thursday's 120-minute budget; it is not subtracted a second time. Unknown time is not added to capacity. No sleep or essential recovery is available for sacrifice.

For the session-placement part of this trace, additionally assume Monday has one confirmed 16:00–18:30 availability window (150 clock minutes), and the assignment/consolidation pieces can be meaningfully divided into the session boundaries shown below. This does not create extra work capacity: the daily work ceiling remains 120 minutes. Future dates without supplied clock windows remain date-level allocations, not invented appointments.

### 24.2 Whole-horizon allocation and comparison

The allocator constructs meaningful work units, checks the external Friday deadline, records Wednesday as a soft target, and checks that consolidation can move to Tuesday but not indefinitely. It generates candidate allocations and tests them under the shared disruption set.

Allocation A is:
- Monday: assignment 75 + consolidation 45;
- Tuesday: assignment 45 + reading 45;
- Wednesday: reading 45;
- Thursday: firm project 60;
- Friday: no required work.

Allocation B is:
- Monday: assignment 30 + consolidation 45;
- Tuesday: assignment 30 + reading 30;
- Wednesday: assignment 30 + reading 30;
- Thursday: assignment 30 + reading 30 + firm project 60;
- Friday: no required work.

Both complete the same 315 minutes of work and reservation demand. Both are feasible without disruption. A completes the assignment Tuesday and reading Wednesday; B completes both Thursday and misses the artificial target.

The tested Wednesday interruption leaves A's assignment and consolidation complete and its 45-minute reading piece still able to fit. B loses 60 minutes of Wednesday work and must carry it into Friday. A Monday interruption can be absorbed by replanning either allocation, so the comparison does not claim that A wins every shock. Under the stated standing preference for sustainable early progress, A is the stronger of these two candidates across the tested cases: it meets the earlier target and protects more later capacity without sacrificing the project or consolidation.

**Important limitation:** the toy search establishes that many feasible allocations exist; the current hand-worked trace does not yet prove that A is the unique global Pareto winner among all 277,062 allocations. Until the complete frontier and pruning proof are available, the explanation must say "A is preferred to the tested alternatives under these assumptions", not "A is mathematically optimal".

### 24.3 Derive today's protected set and daily list from A

Monday's selected horizon allocation contains 75 minutes of assignment work and 45 minutes of consolidation.

The daily projection distinguishes:
- **Assignment:** 75 minutes are allocated today as strategic early progress toward the Wednesday artificial target. Friday remains the external deadline. The Wednesday target is a soft planning preference, not a hard boundary or an automatic reason to override the learner.
- **Consolidation:** 45 minutes are allocated today because Monday is preferred. Tuesday is the named safe fallback under the current learning evidence.
- **Reading:** not allocated today; its named opportunities are Tuesday and Wednesday.
- **Personal project:** remains reserved for Thursday.
- **Fixed meeting:** remains on Tuesday and has already been accounted for in the capacity ledger.

The complete daily list shows both Monday work pieces and their purpose. The protected set preserves the actual learning boundary for consolidation and the Friday external deadline. The early assignment allocation is a recommended strategy for protecting the soft Wednesday target and creating margin, not a new hard obligation. The capacity calculation makes the choice concrete: if consolidation is moved to Tuesday, Tuesday would need 120 minutes of assignment plus 45 minutes of consolidation, so at least 45 minutes of assignment must be completed Monday for both to fit by Tuesday. If consolidation is completed Monday, the assignment can instead use up to Tuesday's full 120-minute budget and reading can move to Wednesday. The daily menu can offer a meaningful assignment piece or consolidation as the next action; either choice triggers a reallocation of the remaining work, not a forced queue. The daily view does not silently insist on the original 75/45 split.

### 24.4 Construct the daily choice menu without double-counting

The daily layer can offer the next meaningful assignment piece or a consolidation piece as alternative next actions. They are not extra work on top of the 120-minute allocation, and choosing one does not erase the other.

The Scheduler may suggest assignment first because early progress protects the Wednesday target and aligns with the learner's stated preference. Consolidation remains a valid choice because it is valuable today and has a named Tuesday fallback. The menu must not imply that the learner should complete several mutually exclusive options simultaneously.

If the learner completes 45 minutes of assignment first, the remaining 30 minutes of today's assignment allocation can move to Tuesday. A revised feasible plan is Tuesday assignment 75 + consolidation 45 = 120 minutes, and Wednesday reading 90 minutes. The assignment still finishes Tuesday and the reading target Wednesday. If consolidation was completed Monday instead, Tuesday can remain assignment 75 + reading 45, with Wednesday reading 45. Both choices can be accommodated by recalculating the same shared plan.

The suggested start reduces decision effort; it is not a compulsory queue. If the learner chooses consolidation first, accept that choice and refresh the remaining plan.

### 24.5 Construct sessions only after the allocation

For this placement demonstration, assume the Monday work has natural 25-minute and 20-minute stopping points and the learner prefers focus sessions around 20–25 minutes.

The 120-minute work allocation can be represented as:
- Assignment: 25 + 25 + 25 minutes.
- Consolidation: 25 + 20 minutes.
- Four 5-minute breaks between the five sessions.

Total work is 120 minutes; breaks add 20 minutes; total clock time is 140 minutes. This fits the assumed 150-minute Monday window, leaving 10 minutes of clock margin. If the work requires longer continuity, or the confirmed window is shorter, this session pattern is invalid and must be rebuilt. The allocation does not justify pretending that breaks are free.

The Tuesday–Friday allocations remain date-level until their actual availability windows are known. The Scheduler must not invent clock-time placements from the daily work budget.

### 24.6 Replan after the Wednesday interruption

Suppose the 60-minute interruption occurs before Wednesday's work begins.

- A has already completed the assignment and consolidation. Its 45-minute reading allocation fits within the 60 minutes that remain.
- B has 60 minutes of assignment and reading allocated on Wednesday. The work is carried forward, not erased. Thursday is already full with its original 60 minutes of project reservation and 60 minutes of work, so the displaced 60 minutes move to Friday. The artificial target is missed; the external deadline remains feasible but has no margin under the later Friday interruption test.

The new revision records the interruption, the displaced work, the changed target status, the Friday recovery demand and the remaining capacity. It does not rewrite the original plan as though B had always scheduled the work on Friday.

### 24.7 What the integrated trace establishes

The trace shows one continuous decision chain:

1. One source snapshot produces one deduplicated obligation set.
2. One time ledger supplies capacity to the whole-horizon allocator.
3. The selected allocation determines today's protected boundaries and daily work list.
4. The daily menu offers alternative next actions within that same allocation.
5. Session construction converts allocated work into clock-time only where actual windows and continuity support it.
6. An interruption creates a new revision from the updated state; displaced work and the original decision remain inspectable.

No second planner gets to allocate the same hour. No daily suggestion silently invalidates the weekly allocation. No future date is presented as a confirmed appointment without a real window.

**Remaining limitation:** the trace validates the integration contract for this example, not the complete algorithm. The global Pareto frontier, pruning correctness, disruption-set calibration and remaining feedback groups still require proof and additional scenarios.


## 25. Disruption set and future optionality — no arbitrary reserve percentage

The user's central resilience requirement is not "leave 20% of every day empty". It is: complete suitable work early enough that later life can change without the entire plan collapsing. The Scheduler should create and preserve **future optionality** where the consequences justify it.

A fixed reserve percentage would be arbitrary, could waste capacity on a quiet week and could still be too small for a disruptive week. The design therefore distinguishes:

- **Unallocated capacity:** time not assigned to known obligations. It remains the learner's time; it is not a hidden appointment.
- **Future optionality:** the useful choices that remain because suitable capacity has not been consumed by known work.
- **Stress-tested resilience:** the outcomes after applying a declared disruption scenario and replanning.
- **A formal reservation:** time the learner has explicitly protected for an activity. Unallocated capacity is not automatically a reservation.

### 25.1 Constructing a defensible stress set

Use two sources of scenarios:

**Observed disruptions and estimation errors**
- Record unplanned lost windows, shortened availability, newly appearing obligations, overruns and repeated clusters.
- Retain the actual duration, timing, affected work, context and confidence.
- Use the observed range and relevant upper cases to test plans. Do not infer a probability distribution from a handful of events.
- Compare only events that are genuinely similar; a one-off medical appointment, a routine late start and an assignment overrun are different event types.

**Structural sensitivity scenarios**
- If the learner has little or no history, test the loss of one entire declared free interval on each materially relevant day, rather than inventing a 30- or 60-minute disruption.
- Where the whole day is a meaningful planning unit, test one full day becoming unavailable as a separate severe sensitivity case.
- Test an overrun using the supported upper estimate range. If no range exists, mark the outcome uncertain instead of fabricating one.
- Test a new obligation using an observed unplanned-work unit where one exists. Without such evidence, test only the arrival of an unestimated/scoping obligation and report that its capacity impact is unknown.
- Test combinations that have occurred historically; while evidence is sparse, include at least one combined availability-loss plus overrun case and label it as a sensitivity test, not a forecast.

Apply disruptions at the time they would actually affect the plan: before a work unit begins, during a continuity-sensitive session, or after the work has already been completed. A disruption after completion must not retroactively erase that work.

The stress set is a declared test boundary, not a promise that every future event is covered. Record its source, date range, sample size, assumptions and omissions. If the stress set changes, compare the same candidates under the same new set before changing the selected policy.

### 25.2 Measuring the value of optionality

For each candidate allocation, retain the unallocated suitable capacity by day and window. Under each disruption scenario, simulate the same replan procedure and calculate, for each affected deadline:

```text
resilience_margin(scenario, deadline) =
    suitable_capacity_remaining_before_deadline
    - required_work_remaining_before_deadline
```

A non-negative margin means the known remaining work still fits under that scenario's assumptions. A negative margin is a shortfall. Unknown effort or availability makes the result uncertain, not safe.

Also record:
- which obligations were already completed before the disruption;
- which work was displaced and how much;
- whether the remaining time is suitable for that work's continuity and source-defined learning window;
- which reservations would need negotiation;
- how much unallocated capacity remains after recovery;
- whether the plan still respects daily and cumulative sustainable-work limits.

Do not average these results into one "resilience score". A plan that survives a Wednesday shock but fails a Monday shock is different from one with the reverse profile. Keep the differences visible and use robust dominance only where the outcomes are comparable.

### 25.3 What happens to the reserve after the plan is chosen?

Unallocated capacity remains genuinely uncommitted. The Scheduler may explain that preserving it improves the plan's resilience, but it must not pretend the learner has booked that time for hypothetical emergencies.

If the learner chooses to use that time for recreation, a personal project or extra reading, accept the choice and update the remaining optionality. If a new obligation later arrives, replan from the actual state. The Scheduler should not scold the learner for using free time that was never a formal reservation.

The value of early completion is therefore twofold:
1. it reduces the amount of known work exposed to future disruption;
2. it leaves more suitable capacity available for whatever the future actually brings—or for the learner to enjoy if nothing arrives.

This is the intended opportunistic strategy: take worthwhile early progress when it is sustainable and does not sacrifice a stronger unique opportunity, then let the resulting freedom remain real.

### 25.4 Acceptance checks

A stress-set/resilience implementation is not ready until:
- every scenario is traceable to observed evidence or an explicitly labelled structural sensitivity assumption;
- all candidate allocations are tested against the same scenarios;
- the replan procedure is identical across candidates;
- completed work is never undone by a later disruption;
- unallocated capacity is not double-counted as both free time and a formal reservation;
- the result distinguishes "survived the tested scenarios" from "guaranteed to survive disruption";
- a change in the stress set cannot silently make a previously selected plan appear to have been robust under scenarios it was never tested against.
