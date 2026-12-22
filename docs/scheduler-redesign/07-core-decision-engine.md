# Scheduler core decision engine — compact normative proposal

Status: **historical synthesis; the operational contract is consolidated in [the final design and defence](./09-final-design-and-defence.md)**  
Purpose: replace disconnected priority rules with one finite, explainable decision procedure for allocating a student's time and effort across a rolling horizon.

This document is deliberately a synthesis, not another scenario catalogue. Stages 1–3 supply the vocabulary, evidence and worked cases. It records the compact reasoning model; the linked final design contract resolves its operational details and supersedes any provisional or underspecified wording below.

## 1. The standard of success

The Scheduler is expected to make a good decision in the ordinary case, not merely to fail gracefully. Students already manage most ordinary days with incomplete information; the system should use computation, memory and consistent comparison to do that job more reliably and with less cognitive effort.

Use three outcome classes:

1. **Feasible and satisfactory:** all hard constraints hold and the learner's material obligations and endorsed goals have a credible allocation. This is the normal target.
2. **Feasible with an explicit compromise:** hard constraints still hold, but one or more soft targets, goals or reservations are reduced or moved. The system must name the cost and a recovery route where one exists.
3. **Genuinely infeasible:** no candidate satisfies the hard constraints and all material requirements. Only here should the Scheduler minimise damage, expose the conflict and request a change to scope, time, deadline or commitment.

Do not label a merely inconvenient week impossible. Do not accept avoidable damage because a fallback exists. The fallback is for real conflicts, not a permission to plan badly.

"Perfect most of the time" means the selected plan should survive ordinary life and common disruptions, with strong outcomes across realistic student scenarios. It does not mean a guarantee against every imaginable future event.

## 2. The decision object

At each planning revision, construct one snapshot:

- **Time:** dated available intervals, fixed events, unavailable periods, hard reservations and confirmed existing sessions.
- **Work:** outstanding obligations and goals, meaningful work units, progress, prerequisites, deadlines and source-owned completion rules.
- **Value:** learner-endorsed goals, importance, reservation firmness and preferences. Keep their provenance.
- **Effort:** learner estimate, Scheduler estimate, actual-duration history, uncertainty and preferred focus length as separate facts.
- **Learning consequences:** source-provided retrieval/consolidation windows and evidence, not Scheduler-invented urgency.
- **Capacity:** sustainable work envelope, required recovery, breaks, transitions and uncertainty reserve.
- **History:** prior deferrals, displaced work, learner decisions and the reason each item remains outstanding.
- **Routine evidence:** declared routines and commitments, plus consented repeated app-activity patterns (common engagement start/stop times, day-type differences, sample size, freshness and confidence). Treat this as weak evidence about likely engagement windows, never as proof of availability, readiness, sleep or completion.

Unknown is a real state. Unknown availability is not free time; unknown effort is not zero; a target date is not an external deadline; elapsed time is not proof of progress.

A task and the session used to work on it are one obligation plus an allocation, not two demands. A routine creates an opportunity, not a duplicate workload item.

## 3. Candidate plans and validity

A candidate plan assigns meaningful work units to days and, only where supported by known intervals, to clock-time windows. It also records what is left unallocated.

A candidate is **valid** only if all of these hold:

- no overlap with fixed events or unavailable time;
- no double-booking or duplicate work;
- prerequisites and continuity requirements are respected;
- no work is allocated beyond the known remaining demand;
- essential recovery is not consumed as ordinary spare capacity;
- hard reservations remain intact unless the learner explicitly changes them;
- firm reservations are not displaced without an explicit, informed learner agreement;
- unknown time or effort is not silently treated as available or zero;
- each external deadline is checked against the combined demand competing for the same capacity.

Soft reservations may be moved when the plan has a concrete advantage; show the displacement and a credible alternative. Aspirational allocations are goals, not already-reserved time. A rejected negotiation is settled: do not repeat it unless material new evidence changes the trade-off.

A candidate that violates a hard condition is rejected before preference comparison. Do not let a high score compensate for an invalid plan.

## 4. The mathematics of comparison

Let a candidate allocation be (P). Evaluate it using an **outcome vector**, not a universal weighted sum:

```
OUTCOME(P) = (
    hard_constraint_status,
    unique_opportunities_preserved,
    external_deadline_outcomes,
    source_defined_learning_loss,
    essential_recovery_status,
    endorsed_goal_progress_and_pace,
    reservation_displacement_and_consent,
    future_recoverability,
    disruption_resilience,
    marginal_benefit_and_displaced_value
)
```

The vector is not a list of arbitrary numeric weights. Each component has its own domain meaning and evidence. Use exact quantities where they are meaningful (minutes, remaining units, deadline slack); use explicit categorical outcomes where they are not (consent, opportunity lost, recovery available).

Comparison proceeds as follows:

1. Reject invalid candidates.
2. Prefer a candidate that avoids a **preventable hard failure** when the alternative does not, provided it does not introduce another hard violation.
3. Compare deadline feasibility and unique opportunities using actual consequences, not date-distance labels.
4. Compare source-defined learning loss and essential recovery. Essential recovery is a constraint; learning loss is evaluated using the source's evidence.
5. Compare the future trajectory: cumulative workload, goal pace, carried work, recoverability and whether early progress creates useful optionality.
6. Compare learner-endorsed goals, reservation firmness, marginal benefit and displaced time.
7. Apply the learner's standing preferences only to the dimensions they actually resolve.

Allocation A dominates B only if A is no worse on every relevant comparable dimension and better on at least one, without hiding a material loss on an incomparable learner-valued dimension. If neither dominates, preserve both as a genuine trade-off.

**Do not force a winner with a made-up coefficient.** But also do not ask the learner to make routine decisions the Scheduler can resolve. Use a standing preference or a documented low-stakes default when it genuinely settles the choice. Ask only when a material value conflict or missing fact remains.

### Front-loading and future optionality

Early progress is valuable when it reduces future required pace, completes an obligation, or creates capacity that can absorb later disruption. Its value is not an abstract bonus: it is the difference between what remains feasible after the work is completed and what remains feasible if it is deferred.

Therefore compare allocations by what they leave possible later. A plan that finishes an important obligation early may dominate a later-loaded plan when both make equivalent progress and the early plan preserves more recovery options. Front-loading is not automatic: it can lose when continuity, diminishing returns, a unique present opportunity or another more consequential obligation makes early work wasteful.

## 5. Three state distinctions required by the worked cases

These are not new ranking factors. They are facts the planner must preserve because they change what can happen next.

### Learning delay is source-owned state

Do not add a generic Scheduler “learning debt” score. Preserve the learning source's due window, attempt history, result and next-review rule. A deferral carries the same outstanding obligation forward; it does not create a duplicate task. A successful retrieval may reset or change the next window according to the source. If the source does not quantify how delay changes learning value, the Scheduler must not invent a decay curve.

### Reservation consent changes what is feasible

Hard reservations remain fixed unless the learner changes them. A firm reservation may be proposed for negotiation, but it remains in place until the learner explicitly agrees to a named alternative. The accepted move, original time, replacement time and consent must be recorded. A rejected proposal remains settled unless material new evidence changes the consequences.

### Elapsed time does not determine remaining effort

Keep learner estimate, Scheduler prediction, elapsed actual duration and updated remaining effort separate. At a session boundary, update remaining effort from reported progress and comparable evidence—not by subtracting elapsed minutes mechanically. Replan from the actual remaining state; never add an overrun to the old estimate or count completed work twice.

## 6. Disruptions: plan for ordinary uncertainty, not imaginary omniscience

The Scheduler cannot know the exact future. It can, however, avoid brittle plans.

Build a small, explicit scenario set from:
- the learner's observed interruptions and overruns;
- common structural cases (a lost evening, a shortened day, an unexpected obligation);
- known uncertainty in task duration and availability.

For each serious candidate, simulate the same scenarios and replan from the resulting state. Preserve completed work, fixed commitments, learner decisions and outstanding obligations. Measure what remains feasible, what slips, and how much recovery capacity remains.

Do not invent disruption probabilities. Unless reliable personal data supports probabilities, report a **resilience profile**: which scenarios the plan survives, which it partially absorbs, and which cause a shortfall. Prefer a plan that is at least as good across the relevant scenarios and better in one, unless it carries a material cost on another learner-valued dimension.

A reserve is not a magic percentage. It is unallocated capacity justified by uncertainty and observed overrun patterns. Count it once. The plan should not be declared resilient merely because it leaves unused time if that time is unsuitable, already reserved or too late to recover the work.

## 7. The finite algorithm

The Scheduler does not need to explore every possible human future. It needs to search a bounded set of meaningful choices over a useful rolling horizon, extending the horizon when a material deadline or milestone requires it.

Work is divided only at meaningful boundaries. For flexible divisible work, use a documented planning quantum for day-level allocation; preserve exact durations for clock-time placement. Never fragment work below its meaningful minimum merely to make the search fit.

```
PLAN(snapshot):

    state = NORMALISE(snapshot)
    routine = ESTIMATE_ROUTINE_AND_CYCLE_BOUNDARIES(
        declared_routines,
        fixed_commitments,
        consented_activity_history,
        day_type,
        evidence_freshness_and_confidence
    )
    # Activity patterns suggest when to prepare/show a plan; they never create availability by themselves.
    ledger = BUILD_TIME_AND_RECOVERY_LEDGER(state, routine)
    # Include the complete local day and planning horizon; derive work capacity only after
    # fixed events, declared availability, unknown periods, recovery and suitability are reconciled.
    work = BUILD_OUTSTANDING_MEANINGFUL_WORK(state)

    CHECK_SOURCE_FACTS_AND_UNKNOWNs(work, ledger)
    deadlines = CALCULATE_SHARED_CUMULATIVE_DEMAND(work, ledger)

    if required facts are missing:
        add the smallest useful scoping / estimation action
        do not pretend the unknown is feasible

    candidates = GENERATE_FINITE_CANDIDATE_ALLOCATIONS(
        work,
        ledger,
        deadlines,
        learner_preferences,
        meaningful_work_boundaries
    )

    valid = []
    for plan in candidates:
        if SATISFIES_HARD_CONSTRAINTS(plan):
            valid.append(plan)

    if valid is empty:
        return EXPLAIN_INFEASIBILITY_AND_MINIMUM_REPAIR_OPTIONS(
            identify_conflicting_constraints,
            quantify_known_shortfalls,
            preserve_all_unfinished_work
        )

    for plan in valid:
        plan.outcomes = EVALUATE_REAL_CONSEQUENCES(plan)
        plan.resilience = REPLAY_COMMON_DISRUPTION_SCENARIOS(plan)

    frontier = REMOVE_DOMINATED_PLANS(valid)

    chosen = RESOLVE_FRONTIER(
        frontier,
        learner_standing_preferences,
        low_stakes_reversible_defaults
    )

    if a material incomparable conflict remains:
        return PRESENT_FEW_CLEAR_ALTERNATIVES_AND_ASK(chosen.frontier)

    sessions = CONSTRUCT_SESSIONS_AFTER_ALLOCATION(chosen)
    return PLAN_WITH_EXPLANATIONS(
        protected_work,
        day_allocations,
        placed_sessions_and_breaks,
        flexible_choices,
        displaced_work_and_recovery_dates,
        uncertainty_and_resilience_profile,
        decision_provenance
    )

ON_MATERIAL_CHANGE(new_evidence):
    preserve completed work and prior decision history
    update only facts affected by new_evidence
    re-run PLAN from the current state, not from the old forecast
```

The candidate generator and search implementation are deliberately not prescribed here. Dynamic programming and Pareto pruning are possible methods, not design truths. A state may be merged only when it preserves every fact that can change any future feasible action or outcome. If that condition is not demonstrated, the pruning is unsound.

## 8. What the Scheduler must tell the learner

Every consequential decision must answer, in plain language:

- What did it allocate, protect, move or leave out?
- Which facts and estimates drove the decision, and how certain are they?
- What would have happened under the strongest alternative?
- What work was displaced, and exactly when can it be recovered?
- Which disruption scenarios does the plan absorb?
- What new evidence would cause it to change its mind?

The learner can correct source facts, goals, estimates and preferences. The system must preserve the original decision and create a new revision rather than rewriting history.

## 9. Scope control and completion test

This algorithm is complete enough for implementation review only when the existing feedback register can be traced to:
1. a field or state in the decision object;
2. a hard constraint, comparison rule or replanning rule;
3. at least one realistic worked scenario with an expected result;
4. an explanation the learner could understand.

Do not add another abstraction or test merely because it is possible. Add it only when a specific requirement or counterexample exposes a real gap.

The next work is not to enlarge the verification harness. It is to reconcile this compact algorithm against the existing worked student-week scenarios, resolve contradictions, and produce a small number of fully worked allocations by hand. Only after that should targeted tests verify the resulting rules and the search implementation.

**Approval boundary:** this is a candidate normative design, not a claim of proof, not production behaviour and not permission to implement. The user must be able to challenge the pseudocode and its worked decisions before implementation begins.


## 10. Clarifications earned by interacting scenarios

### Successive disruption replay is stateful, not additive

A disruption sequence must be replayed in chronological order against one evolving state. After each event:

1. preserve completed work and learner decisions;
2. apply the event only to the availability, estimate or obligation it actually changes;
3. recompute remaining effort and dated capacity;
4. retain all unfinished obligations once, with their source-owned state;
5. re-optimise the remaining horizon.

Do not calculate every shock against the original plan and add the resulting shortfalls together. That can count the same lost interval or unfinished work more than once. A later event may affect a plan already changed by an earlier event; the replay must reflect that dependency.

### Capacity means sustainably usable capacity

Nominally free calendar time is not the allocation budget. The ledger must distinguish gross free time, fixed/unavailable intervals, ordinary breaks and transitions, essential recovery, any learner-declared reservation, and the supported daily work ceiling. The allocation budget is the remaining time after those constraints are applied. Enforce both daily limits and the horizon total; a weekly total does not authorise an overloaded day.

A sustained change to the learner's supported capacity may be made only from relevant repeated evidence or an explicit learner correction. One missed session or one unusually productive day is insufficient to diagnose a capacity change. Do not automatically increase workload after a good day. Essential recovery is never a balancing reserve that can be consumed to rescue an otherwise infeasible plan.

### Comparison must be order-independent

Do not implement the outcome comparison as a sequence of pairwise winner-takes-all matches. With unlike material dimensions, pairwise preferences can cycle: one plan may preserve a deadline better, another recovery better, and a third learning value better. The selected result would then depend on iteration order.

Instead, evaluate every candidate against the same material outcome dimensions, reject hard violations, and remove only candidates that are genuinely dominated. Preserve the non-dominated frontier. A standing preference may resolve a conflict only where its scope actually applies; otherwise present the few materially distinct alternatives. Low-stakes deterministic defaults may resolve genuinely reversible choices, not erase material conflicts.

The comparison's hard-constraint and source-evidence rules may be ordered where their authority is explicit. The remaining material trade-offs must not be smuggled into an undocumented lexicographic ranking. In particular, a generic rule such as “deadline always beats learning” or “recovery always beats goals” is not supported by the scenarios.


## 11. The planning day is the whole day—but not every minute is a scheduling decision

The Scheduler must understand the learner's routine well enough to know when meaningful work can happen. It must not turn that requirement into a minute-by-minute reconstruction of ordinary life.

Represent time at the coarsest useful resolution:

- large unavailable blocks for school, work, sleep and other fixed commitments;
- active planning windows where the learner can realistically undertake work;
- protected recovery and personal time where material;
- unknown periods that cannot safely be counted as available;
- exact clock-time intervals only when a task, commitment or session genuinely requires them.

For example, a school day can be represented as one unavailable block. The Scheduler does not need to model every lesson transition or the walk between classrooms unless a known free period or event materially changes the available opportunities. Do not split adjacent periods with the same practical status merely to make the timeline look detailed.

The daily work budget is derived from active windows after material commitments, recovery, reservations and suitability constraints are applied. Keep distinct:

1. total time in the planning horizon;
2. meaningful unavailable blocks;
3. protected recovery and learner-reserved time;
4. active candidate windows;
5. sustainable capacity within those windows;
6. work actually allocated and placed.

A day-level total is a diagnostic, not the source of truth. Exact placement is required where continuity, timing or a real commitment makes it consequential; otherwise day-level allocation is sufficient. Never turn unknown time into capacity, and never assume all time outside fixed commitments is productive.

The Scheduler should concentrate on the periods where the learner can act and on the workload that needs coordination. If a period contains no meaningful work decision, leave it alone. Ordinary to-dos, low-stakes reminders and background responsibilities should remain lightweight unless their deadline, duration, dependency or consequence makes allocation materially useful. Do not create sessions or prompts merely to occupy empty calendar space.

The objective is to coordinate a student's workload and routine so they can trust the plan and rest—not to maximise study minutes or micromanage their day. Recovery remains protected; a disruption changes only the meaningful windows and obligations it actually affects.
