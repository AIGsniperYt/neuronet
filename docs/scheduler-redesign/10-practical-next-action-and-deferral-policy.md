# Practical next-action selection and deferral interpretation

Status: **design addendum for learner review**  
Authority: supplements the Scheduler final design contract. It makes the ordinary student-facing decision operational; it does not replace source authority, hard constraints, or the whole-horizon allocation contract.

## 1. Product objective

The Scheduler's ordinary job is to remove the repeated cognitive burden of deciding:
1. when a useful study opportunity exists;
2. what meaningful activity to do in it;
3. how much to attempt now;
4. what should happen next if progress differs from expectation.

It should make a good, explainable next-action recommendation in ordinary manageable life. It is not required to find a mathematically global optimum for every conceivable future. It must be dependable on common cases, respect hard constraints, adapt from evidence, and recognise genuine overload.

An infeasible workload has no schedule that can satisfy all hard constraints. The Scheduler must not disguise this. It should identify the conflict, communicate distress plainly, and ask for a specific repair: reduce scope, drop or defer a lower-value obligation with the learner's agreement, negotiate an external deadline, or change an authorised commitment. It must not invent capacity or silently choose what the learner should abandon.

## 2. Corrected temporal boundary model

Every time boundary has an explicit type:

| Type | Meaning | Scheduler treatment |
|---|---|---|
| Hard external deadline | Source-owned latest completion time | Cannot be moved by Scheduler |
| Negotiable external deadline | External deadline that may change only with learner-authorised confirmation | Treat as hard until confirmed change |
| Source review due point | Learning source's current recommended retrieval point | Preserve source semantics; missing it is not automatically permanent loss |
| Recommended learning window | Preferred opportunity with a source-described consequence | Compare the stated consequence; may be deferred |
| Learner target | Personal aim earlier than an external deadline | Optimise where feasible; never report as an external failure |
| Milestone | Intermediate progress boundary for a longer goal | Test whether required future pace remains feasible |
| Preference window | Learner-valued time or activity preference | Apply only within its stated scope and firmness |

A date alone does not imply an exact time. A source review due point is not silently converted into a hard deadline. If the source does not describe the consequence of delay, the Scheduler reports the due point and uncertainty rather than inventing a penalty.

## 3. Corrected feasibility model

Aggregate free minutes are a diagnostic, not proof that work fits.

For each work unit, record permitted work types, divisibility, minimum meaningful chunk, maximum useful uninterrupted duration where known, prerequisites, continuity requirements, suitable dated windows, remaining effort and uncertainty.

For a divisible unit, a valid allocation may span multiple suitable sessions, provided every split is a meaningful permitted boundary. For an indivisible or continuity-bound unit, at least one contiguous suitable interval must fit the required session.

A candidate is feasible only if its placements satisfy interval containment and non-overlap, work-type compatibility, contiguous duration where required, prerequisites and ordering, remaining-demand limits, daily/category/horizon workload limits, deadlines and source windows, fixed commitments, recovery and reservation consent.

Thus 30 minutes plus a separate 30 minutes is not a 60-minute opportunity for a 40-minute uninterrupted task. The feasibility engine must reason about intervals and work structure, not just sum durations.

For deadline feasibility, use the same shared capacity ledger for all obligations. Do not give each task a private copy of future availability. Unknown capacity or effort makes the result conditional; it is never silently treated as unlimited or zero.

## 4. Ordinary next-action decision

The Scheduler first chooses a valid whole-horizon allocation. It then recommends one next session from that allocation. It must not run a separate daily priority list that can contradict the horizon plan.

### 4.1 Candidate actions

A candidate next action is one meaningful session that:
- advances an outstanding obligation or explicitly chosen goal;
- fits a currently confirmed suitable opportunity, or is clearly labelled date-level if exact time is unknown;
- respects the learner's current session preference and sustainable limits;
- has a clear stopping/completion condition;
- does not invalidate a more important future obligation.

Do not offer a task whose next step is unknown as though it were ready to execute. Offer the smallest useful scoping or unblocking action instead.

### 4.2 Compare postponement, not permanent task labels

For each candidate action, compare:
- the best valid horizon plan if it is done in the current opportunity; and
- the best valid horizon plan if it is postponed to its next suitable opportunity.

Call the difference the **postponement consequence**. It is not a universal numeric score. Record the actual changes: external deadline feasibility or slack for each affected obligation; source-defined learning consequence; milestone/goal pace; future bottlenecks; reservation or recovery displacement; and loss of a unique suitable opportunity.

An action is time-critical when postponing it creates a material loss or removes all valid ways to meet a hard boundary. If postponement changes no material outcome, it is flexible and should not be presented as urgent.

The next-action selector follows this order:

1. Protect hard constraints and prevent an avoidable external deadline miss.
2. Protect a genuinely time-sensitive source-owned learning opportunity, using the source's stated consequence.
3. Protect the latest safe start of work whose remaining demand would otherwise create a future bottleneck. This includes long assignments and long-horizon goals.
4. Prefer actions that preserve a feasible, sustainable whole-horizon plan and avoid avoidable context switching.
5. Among materially equivalent actions, fit the current session length, work type, energy/context evidence and scoped learner preferences.
6. If still equivalent, preserve the current valid plan; otherwise choose the least disruptive suitable action.

This is a rule hierarchy with explicit comparisons, not a weighted sum. It prevents the system from always choosing the shortest/easiest task. A quick task is recommended first only when its deadline, unique opportunity, blocking effect, context fit or learner preference justifies that choice.

### 4.3 Long tasks and early starts

Long tasks must be represented by meaningful milestones or work units, not as one intimidating duration estimate. Examples include:
- essay: understand prompt → plan argument → draft section → revise;
- project: define outcome → resolve dependency → build a bounded component → test;
- exam preparation: identify weak topic → retrieve → diagnose errors → repair → retest.

The Scheduler should calculate the latest safe start by testing whether postponement leaves a feasible remaining-horizon allocation. It should recommend an early start when that creates genuine options, reduces deadline risk, or protects later capacity—not merely because the task is large.

A small first session must make real progress. "Work on essay for 10 minutes" is not an adequate work unit unless the learner can identify what will be produced. "Write the thesis and three argument headings" is.

## 5. Deferral-pattern interpretation

Repeated deferral is evidence about the interaction between the learner and the task. It is not proof of laziness, procrastination, anxiety, or any other motive.

### 5.1 What counts as a meaningful deferral observation

Count an observation only when all are true:
- the same outstanding work unit or milestone was visible/recommended;
- a genuinely suitable opportunity existed;
- the learner had enough time for its minimum meaningful next step;
- the work was not blocked by a missing prerequisite or unclear source fact;
- the learner chose another activity or explicitly deferred it;
- the choice materially reduced remaining safe opportunities or repeatedly displaced the same work.

Do not count unavailable time, illness, fixed commitments or legitimate recovery; an opportunity too short or unsuitable for the work; blocked or underspecified work; choosing another genuinely urgent obligation; a deliberate informed preference that remains feasible; or work already completed offline but not yet reconciled.

### 5.2 Interpretation matrix

| Observed pattern | Plausible interpretation | Correct response |
|---|---|---|
| Long task repeatedly deferred; short optional tasks repeatedly selected despite suitable time and shrinking slack | Possible avoidance or high starting friction | Ask neutrally whether starting is difficult; offer a small concrete first step |
| Task deferred because its next step is unclear | Ambiguous task definition | Offer a short scoping action; clarify the deliverable |
| Minimum meaningful chunk exceeds available sessions | Poor work-unit/session fit | Reconstruct smaller meaningful units if the work permits splitting |
| Task repeatedly overruns estimates | Effort model inaccurate or hidden complexity | Update estimate from progress; scope remaining work; do not infer avoidance |
| Prerequisite or resource missing | Blocked work | Identify and schedule the unblocker |
| Learner repeatedly chooses another urgent obligation | Legitimate competing demand | Reallocate; do not issue an avoidance prompt |
| Learner explicitly says they are avoiding or dreading the task | Learner-confirmed obstacle | Ask what would make starting manageable; offer a bounded first step or discuss a legitimate scope/timing change |
| Learner declines after understanding the trade-off | Deliberate choice | Respect it, record the consequence; do not nag |
| Learner starts long tasks early in small sessions and completes them steadily | Productive pattern | Give specific evidence-based acknowledgement; preserve the pattern without automatically increasing workload |

### 5.3 Prompt policy

Do not trigger on one deferral. Detect a repeated pattern across distinct, genuinely suitable opportunities. Use a recency-aware personal baseline; require enough observations to distinguish a trend from one unusual day. The minimum evidence threshold is a calibration parameter to be tested for false prompts, not a universal fixed count.

When the pattern is strong enough, use one concise, non-accusatory prompt, for example:

> "I've noticed this assignment has been postponed several times while shorter tasks have been getting done. Is there something about starting it that's making it difficult? We could identify one small first step."

Then:
- if the learner identifies an obstacle, classify it from their answer and respond accordingly;
- if the learner wants help starting, offer one concrete meaningful first session;
- if the learner says the task is not currently a priority, show the consequence and respect the choice;
- if the learner declines to discuss it, stop asking and continue planning;
- apply a cooldown so the same pattern does not repeatedly prompt without new evidence.

Never label the learner as procrastinating in the interface, infer a psychological diagnosis, shame them, or turn the pattern into a punitive priority penalty.

## 6. Positive trend recognition

The Scheduler should also detect and nurture beneficial patterns: starting long work before its latest safe start; completing meaningful pieces consistently; selecting suitable sessions rather than repeatedly overcommitting; correcting estimates accurately; recovering sensibly after disruption; and maintaining learning retrieval alongside new lesson content.

Acknowledgement must name the observed behaviour and evidence, not flatter generically. Example:

> "You started the essay three sessions before its deadline and completed one section each time. That left room for the unexpected change on Wednesday."

Do not automatically raise workload, lengthen sessions or add goals because a learner has had a productive period. Reinforcement should reduce cognitive load, not create pressure to repeat a peak.

## 7. Worked student-life comparison

### Scenario

A student has these confirmed opportunities:

| Day | Focused capacity | Light-review capacity |
|---|---:|---:|
| Monday | 45 min | 15 min |
| Tuesday | 45 min | 0 min |
| Wednesday | 30 min | 0 min |
| Thursday | 30 min | 0 min |

Outstanding work:
- Maths homework: 30 focused minutes, due Tuesday; two meaningful 15-minute units.
- Chemistry homework: 30 focused minutes, due Wednesday; two meaningful 15-minute units.
- Biology lesson retrieval: 15 light minutes, recommended Monday.
- History essay: 60 focused minutes, due Friday; meaningful units of 15-minute planning, 15-minute thesis/structure, and two 15-minute drafting/revision pieces.
- Optional coding goal: 30 minutes, flexible.

Total required focused work is 120 minutes; confirmed focused capacity is 150 minutes. The 30-minute difference is genuine spare capacity, not a requirement to fill it. Biology has its own suitable light-review window.

### Candidate plan A: deadline-only / EDF-style

| Day | Allocation |
|---|---|
| Monday | Maths 30; Biology retrieval 15 |
| Tuesday | Chemistry 30; History essay 15 |
| Wednesday | History essay 30 |
| Thursday | History essay 15 |

This meets every stated boundary. It is feasible. It starts the essay Tuesday, leaving less flexibility if Tuesday/Wednesday are disrupted.

### Candidate plan B: whole-horizon with early-start protection

| Day | Allocation |
|---|---|
| Monday | Maths 30; History planning 15; Biology retrieval 15 |
| Tuesday | Chemistry 30; History thesis/structure 15 |
| Wednesday | History drafting/revision 15 |
| Thursday | History drafting/revision 15 |

This also meets every boundary, starts the essay earlier and leaves the remaining 30 minutes of Thursday/Wednesday capacity available as flexibility across the horizon. It has no extra workload and does not displace either homework or the Biology review.

The exact session placement may differ to respect the learner's preferred session length; the allocations above are work totals, not a demand for uninterrupted blocks.

### Baseline comparison

- EDF meets the deadlines but does not inherently value early progress on a later task.
- Static priority may repeatedly choose Maths/Chemistry because they are homework, even after the deadline risk is protected.
- Maximum-work scheduling may fill the remaining 30 minutes with coding without considering whether the learner wants that.
- Whole-horizon allocation recognises that starting the essay on Monday creates more future options at no deadline or recovery cost.

Plan B is preferable under the stated objective because it meets the same obligations, starts the long task earlier, and preserves rather than consumes the remaining capacity. It is not universally superior if the learner has a scoped preference to reserve Monday for something else or if the essay's early planning has no value.

### Deferral challenge

Suppose the learner repeatedly declines the essay's 15-minute planning step and chooses optional coding or other short tasks instead, even when the essay remains the latest-safe-start risk.

The Scheduler does not immediately accuse them of procrastination. It records only valid deferral observations. Once a repeated pattern is supported, it asks whether the assignment is unclear, difficult to start, too large, or simply not something the learner currently wants to prioritise. If the obstacle is task size, it offers a smaller meaningful start; if the learner knowingly chooses to defer, it records the resulting deadline risk and respects that decision.

## 8. Practical search and quality standard

The production scheduler does not need exhaustive search over every imaginable life event. It needs a bounded, reliable method that preserves hard constraints and source authority; finds a good feasible whole-horizon allocation for ordinary workloads; compares its choice against simple baselines; exposes genuine infeasibility and uncertainty; uses a safe fallback if search is incomplete; and improves from chronological, leakage-free outcome evidence.

For small reference scenarios, compare the practical allocator with exhaustive enumeration or an exact constraint solver. For normal workloads, a bounded search/heuristic is acceptable if it preserves validity and its quality gap is measured on the same cases. Never claim a global optimum when the search was approximate or incomplete.

Minimum acceptance suite:
1. hard deadline versus recommended learning window;
2. compatible versus incompatible work types;
3. contiguous versus divisible work;
4. multiple tasks competing for shared future capacity;
5. long task whose latest safe start is earlier than its deadline;
6. unexpected lost window and honest infeasibility;
7. repeated deferral with valid opportunity evidence;
8. false-positive deferral caused by a blocked or oversized task;
9. learner rejects the avoidance prompt;
10. productive early-start trend is reinforced without workload inflation;
11. unallocated capacity remains unallocated;
12. search-budget exhaustion preserves a valid plan and reports incompleteness.

The design is practically complete when these behaviours are specified and the reference cases pass. Further complexity requires a concrete counterexample or measured failure, not another speculative category.
