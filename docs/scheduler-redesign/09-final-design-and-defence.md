# Scheduler final design contract — operational specification and defence

Status: **consolidated design candidate ready for learner review; not approved for production implementation**
Authority: this document is the operational contract for the Scheduler redesign. Where an earlier investigation note is less precise or conflicts with this document, this contract governs. The earlier stages remain the evidence and derivation record.

## 1. What this design is trying to deliver

The Scheduler is one whole-life workload coordinator. It should understand the learner's routine and obligations across a useful horizon, decide what work deserves time, distribute it sustainably, construct real sessions only where clock-time placement matters, and keep the plan coherent as reality changes.

It is not:
- merely a queue that chooses the next revision item;
- a calendar that turns every free minute into an appointment;
- a collection of separate planners for Memory, exams, homework and projects;
- a universal priority score that pretends unlike values are interchangeable;
- a guarantee that every future disruption can be predicted or absorbed.

The product outcome is a plan the learner can trust: meaningful work is anticipated, fixed commitments and recovery are respected, suitable progress is made early when that creates real future options, unresolved trade-offs remain visible, and the learner is not repeatedly asked to make decisions the system can already resolve.

## 2. The single decision pipeline

Every plan revision follows this order. Later stages may not silently redo decisions owned by earlier stages.

1. **Read and reconcile source state.** Gather obligations, goals, progress, source-owned due rules, fixed events, reservations, availability, learner preferences, estimates and previous plan state. Deduplicate by source identity. Preserve origin and freshness.
2. **Establish the planning horizon.** Use exact placement near-term, day-level allocation across the working horizon, and weekly/milestone pace for longer goals. Extend beyond the visible week whenever a material deadline or recovery opportunity requires it. Do not create artificial precision for distant dates.
3. **Build the time ledger.** Represent broad unavailable blocks, active candidate windows, protected recovery/personal time, fixed or reserved intervals, and unknown periods. Use the coarsest detail that preserves a real scheduling consequence. A school day can be one unavailable block; do not model every lesson transition or short journey unless a known gap changes a decision.
4. **Calculate sustainable, suitable capacity.** Derive capacity from confirmed active windows after fixed events, recovery, reservations, breaks, transitions, daily work limits and task suitability. Keep gross free time, potentially available time, sustainable capacity and allocated work distinct. Unknown time is not capacity.
5. **Build the outstanding workload.** Represent each obligation once, with its source-owned completion rule, remaining demand, meaningful work units, deadline/target distinction, prerequisites, divisibility, continuity, value, firmness and uncertainty. Keep unestimated work visible; add a bounded scoping action when information could change the plan.
6. **Check cumulative feasibility.** For every material deadline and milestone, compare all demand due by that boundary with the same dated suitable capacity. Account for competing work, reservations and uncertainty. Do not give each task a private copy of future free time.
7. **Generate complete-horizon candidate allocations.** Allocate meaningful work units across the horizon, not merely today's next task. Enforce daily and window limits, prerequisites, source windows, continuity, reservation authority and no-double-counting rules.
8. **Evaluate complete outcomes.** Compare deadline outcomes, unique opportunities, source-defined learning consequences, goal pace, reservation displacement, recovery, sustainability, future optionality and named disruption outcomes. Retain genuinely incomparable plans.
9. **Resolve the remaining frontier.** Apply only learner preferences whose scope actually covers the conflict. Use deterministic low-stakes defaults for reversible, immaterial differences. Ask the learner only when a material conflict or missing fact cannot be resolved defensibly.
10. **Project today's experience from that same plan.** Derive protected work, useful choices, a suggested start and alternatives from the selected horizon allocation. A daily choice is not extra work and cannot spend the same minutes twice.
11. **Construct sessions after allocation.** Place clock-time sessions only inside known suitable windows. Add breaks and transitions to clock accounting. If no exact window is known, retain a date-level allocation rather than inventing an appointment.
12. **Persist, explain and adapt.** Save the snapshot, alternatives, chosen allocation, policy version, assumptions, learner decisions and reasons. On material change, replan from actual remaining state while preserving completed work and history.

This is one engine with multiple time resolutions—not a weekly planner bolted onto a separate daily planner.

## 3. Canonical data and authority rules

### 3.1 Source ownership

A source remains authoritative for facts it owns:
- Memory/learning sources own retrieval evidence, due windows, attempt outcomes and next-review rules.
- Exam/question sources own question identity, marking evidence and completion/progress rules.
- Todo/task sources own task identity, learner-entered details, declared deadline/importance and completion state.
- Commitment/calendar sources own recurrence rules, dated occurrences and fixed time details they actually provide.
- The learner owns corrections, goals, preferences, reservation firmness and explicit consent.

The Scheduler may derive a planning projection, but it must not rewrite source truth or manufacture missing facts. A source item and its scheduled work are one obligation plus one or more allocations—not duplicate obligations.

### 3.2 Obligation record

Every schedulable obligation must be representable with:
- stable source identity and source type;
- intended outcome and source-owned completion evidence;
- state: outstanding, partially complete, blocked, completed, cancelled or awaiting clarification;
- remaining work/progress, including an explicit unknown state;
- external deadline, learner target, source-defined useful window and milestone as separate fields;
- learner estimate, Scheduler prediction, actual duration history and preferred session length as separate quantities;
- uncertainty/range and provenance for estimates;
- meaningful minimum work unit, divisibility, continuity and prerequisites;
- learner value/importance and who supplied it;
- reservation/commitment firmness and consent state;
- prior deferrals, learner choices and the reason work remains outstanding.

Do not force every ordinary Todo into a timed allocation. Keep reminders and background responsibilities lightweight unless duration, deadline, dependency, consequence or a real time conflict makes scheduling materially useful.

### 3.3 Time and routine record

Each time interval is classified as fixed/unavailable, confirmed active, tentative active, protected recovery/personal time, reserved, or unknown. Overlapping intervals are reconciled once. Unknown stays unknown.

Declared routine and fixed commitments outrank inferred behaviour. Repeated, consented app-activity patterns may help estimate when to prepare, activate or close a planning cycle and may distinguish school days, weekends and holidays when evidence supports that distinction. Activity is weak evidence only: it does not prove availability, readiness, sleep, work or completion. Store sample size, confidence, freshness and correction/opt-out. Sparse or stale evidence must not create a routine.

Planning-cycle boundaries are revisable and based on useful lead time and evidenced routine, not hard-coded midnight or first login. The full local day and overnight recovery still belong to the planning model.

## 4. Capacity and the workload ledger

The ledger must distinguish:

1. total calendar time;
2. broad unavailable/fixed blocks;
3. protected essential recovery;
4. learner-reserved personal time;
5. active candidate windows;
6. potentially available time within those windows;
7. sustainable capacity by day and work type;
8. actual allocated work;
9. unallocated capacity.

The Scheduler allocates only within the supported sustainable envelope. It must enforce both per-day and horizon-wide limits; a quiet day later in the week does not justify overloading today. Essential recovery, including adequate sleep, is never a balancing reserve.

Capacity is not inferred from one good or bad session. Adjust it only from repeated relevant evidence or an explicit learner correction, gradually and with a visible explanation. A learner may choose to work more or less than the suggested amount; record that choice without rewriting the system's estimate of sustainable capacity.

A day with no meaningful allocation decision remains unplanned. Do not create sessions or prompts merely to fill calendar gaps.

### 4.1 Capacity provenance and adaptation

Capacity is an evidence-backed planning limit, not a judgement about the learner's character or potential. Keep four quantities separate for each relevant day/horizon and work category:

- **Available upper bound:** confirmed suitable active-window time after fixed events, protected recovery, reservations, breaks and transitions.
- **Learner-declared limit or target:** the amount the learner says they are willing to allocate. A target is an intention; a maximum is a boundary. Do not conflate them.
- **Observed sustainable envelope:** the range of workload repeatedly completed without a growing backlog, repeated overruns, repeated missed commitments or learner-reported unacceptable strain. This is estimated only from comparable periods and must retain sample size, recency and uncertainty.
- **Planned allocation:** the amount this candidate actually uses. It is not evidence of capacity until outcomes are observed.

For a work category and day, the usable envelope cannot exceed the available upper bound or a learner-declared maximum. Where a sufficiently supported observed sustainable envelope exists, it also constrains the plan. A learner's lower current limit takes precedence. A learner may explicitly choose a one-off exception, but the Scheduler must show the consequence and must not silently rewrite the standing envelope.

**Cold start:** if no learner limit and no relevant history exist, the Scheduler knows only the available upper bound; it does not know sustainable capacity. Ask for a rough learner-set workload limit or offer a clearly labelled provisional plan for the learner to approve. Do not silently equate all active-window minutes with sustainable work. Until clarified, keep uncertain capacity conditional and do not claim the full workload is safely feasible.

**Updating:** a direct learner correction takes effect immediately for the scope stated. Otherwise, change the observed envelope only after repeated comparable periods. Evidence of pressure includes repeated overruns, unfinished carry-over, missed planned obligations, or the learner reporting that the load was too much. Evidence supporting an increase requires repeated manageable periods with stable obligations and no growing backlog—not merely one productive day or a short burst of strong marks. Adjust gradually, preserve the prior estimate and evidence, and make the change reversible. If the evidence conflicts or is sparse, widen uncertainty or hold the estimate; do not force an update.

There is no universal student workload quota. Initial values, evidence windows and adjustment rates are calibration parameters, not biological truths. They must be explicit, inspectable and evaluated on chronological histories. The algorithmic invariant is that uncertain capacity never becomes silently unlimited capacity, and one unusually good or bad period never defines the learner's normal limit.


## 5. Demand, estimates and work-piece construction

### 5.1 Meaningful work units

Split work only at a boundary the learner can recognise and report honestly: a question set, essay section, paragraph, chapter, retrieval batch, project milestone or bounded scoping action. Preserve the minimum meaningful chunk and any continuity requirement. Never fragment work into arbitrary tiny units just to make arithmetic fit.

A work unit records remaining demand, minimum chunk, maximum useful uninterrupted duration where known, prerequisites, suitable windows and completion evidence. A single activity may advance more than one goal only when the same progress is not counted twice.

### 5.2 Unknown effort

Unknown effort is not zero. If it could reverse feasibility or the allocation choice, offer a short scoping/estimation action or ask for the smallest useful correction. If it cannot change the decision, proceed conservatively and disclose the uncertainty. Do not hide an unknown task behind known-duration work.

### 5.3 Duration learning

Keep separate:
- the learner's estimate;
- the Scheduler's prediction;
- actual elapsed duration (timed or manually reported);
- updated remaining effort based on progress;
- preferred focus-session length.

Elapsed time is not completed effort. Update remaining demand from reported progress and comparable evidence; never subtract elapsed minutes mechanically or add an overrun to the old estimate.

For adaptation, compare repeated, context-matched observations. Use robust summaries (such as a median and observed spread), update gradually, retain old and new values and the evidence behind the change. Do not react strongly to one outlier. Evidence thresholds and update rates are calibration parameters: they must be selected by chronological replay and reported as provisional until validated, not disguised as universal constants.

## 6. Deadline, target, learning and goal semantics

- An external deadline is source-owned and cannot be silently moved.
- A learner target is an earlier planning aim, not an external deadline. The learner's stated preference is to aim roughly a week early where feasible and preserve at least a two-day margin where realistic. Missing this target triggers reassessment, not a false claim that the external deadline was missed.
- A source-defined learning window remains owned by its learning source. A deferral carries the same outstanding item and source state forward; it does not create a duplicate review or a generic Scheduler debt score. Learning actions retain objective-level evidence and completion rules; Todo can back the same action only through an explicit work-unit mapping, and a completed task alone is not a retrieval result. The concrete event/action contract and topic-native traces are in [the integrated Todo and learning contract, Sections 4A.6–4A.8](./11-integrated-todo-learning-time-allocation-contract.md#4a6-executable-evidence-and-action-contract).
- A long-horizon goal has a measurable progress rule where one exists, a target/milestone and a required future pace diagnostic. It is not automatically urgent, but repeated deferral can make the target infeasible.
- Ahead-of-pace progress is allowed when its marginal benefit—reduced future load, skill gain, meaningful quality improvement or future freedom—justifies its opportunity cost. Do not stop at an arbitrary daily quota; do not fill every spare minute.
- Diminishing returns, fatigue, switching cost, task quality and displaced goals remain visible. If evidence does not establish a winner, preserve the choice.

For every deadline, calculate cumulative demand from all work due by that boundary against suitable capacity available before it. Positive slack is only conditionally feasible when estimates and availability are sufficiently known; near-zero slack is fragile; negative slack is a known shortfall; unknown inputs make the result uncertain. Count any uncertainty allowance once, never in multiple places.

## 7. Reservations and learner authority

Reservation firmness and activity value are different facts.

- **Hard reservation:** cannot be moved by the Scheduler. Only the learner can change it.
- **Firm reservation:** may be proposed for negotiation, but stays in place until the learner explicitly accepts a named alternative.
- **Soft reservation:** may be moved or partially reduced when a concrete whole-horizon advantage justifies it; explain the gain, loss and recovery.
- **Aspirational allocation:** expresses desired progress, not already-booked time.

A possible replacement window is not consent. When a firm move is accepted, record the original interval, replacement interval, displaced activity, learner's explicit agreement and resulting plan revision. When rejected, do not repeat the same proposal unless material new evidence changes the consequences. Never frame a legitimate learner choice as non-compliance.

## 8. Candidate allocation and feasibility rules

A candidate assigns each meaningful work unit to a dated day/window or leaves it explicitly unallocated/deferred with a reason. A candidate is rejected if it:
- overlaps fixed/unavailable time or another allocation;
- double-counts work, capacity, reservations, breaks or completed progress;
- exceeds a daily, window or horizon sustainable limit;
- violates prerequisites, continuity or minimum meaningful chunk;
- assumes unknown time or effort is known;
- silently moves a hard/firm reservation;
- allocates more completion work than remains;
- relies on a recovery slot that is not real, suitable, long enough, still useful and not already committed.

External deadline failure is not hidden by rejecting every plan and returning nothing. First determine whether the deadline is feasible under hard constraints. If it is not, enter explicit infeasibility handling: quantify the shortfall, preserve the deadline fact, identify which obligations conflict, and present the smallest credible repairs (scope reduction, learner-authorised capacity change, consented reservation move, or external renegotiation). Do not pretend the deadline changed or schedule impossible minutes.

A feasible and satisfactory plan is the normal outcome. A feasible compromise is appropriate when a soft target/goal/reservation is knowingly reduced. Call the workload genuinely infeasible only when no candidate satisfies the hard constraints and material requirements without an unauthorised change.

## 9. Whole-horizon search and comparison

### 9.1 Finite candidate generation

Generate allocations over meaningful work units and dated capacity buckets. The planning quantum is the coarsest unit that preserves a real work boundary and decision consequence; exact durations remain available for session placement. Candidate generation must include:
- allocations that meet every feasible external deadline and source-defined learning boundary;
- worthwhile earlier progress that creates future optionality;
- alternatives that preserve learner-valued reservations/goals;
- leaving capacity unallocated;
- partial allocation or scoping when demand/effort is uncertain;
- explicit infeasible/compromise candidates when no fully satisfactory allocation exists.

Do not make "earliest deadline first", "even spread", "maximum work" or "front-load everything" the algorithm. They are baselines to challenge against the same scenario.

### 9.2 Hard validity before preference

Apply hard time, safety, source-authority, consent, prerequisite, no-overlap and sustainable-capacity constraints before comparing preferences. Do not let a high benefit compensate for an invalid plan.

Among candidates that pass those constraints, evaluate an outcome profile containing:
- external deadline status and slack;
- unique opportunities preserved/lost;
- source-defined learning delay/consequence;
- essential recovery and sustainable load;
- learner-endorsed goal progress and pace;
- reservation movement, firmness and consent;
- displaced work and credibility of recovery;
- future optionality and unallocated suitable capacity;
- disruption-specific survival/shortfall;
- marginal benefit versus displaced learner-valued time.

Use exact quantities where meaningful and categorical facts where not. Do not collapse these dimensions into a universal weighted score.

### 9.2.1 Exact meaning of outcome comparison

The outcome profile is a structured partial order, not a list of vague factors and not a hidden weighted score. Each candidate is evaluated on the same named obligations, goals, reservations and declared stress scenarios. Comparisons are made within a dimension's own meaning; minutes, marks, learning consequences, recovery and personal value are never added together.

Use these rules:

1. **Hard validity is not a preference dimension.** A candidate that violates a hard constraint, source authority, required consent, prerequisite, confirmed unavailability or sustainable limit is rejected before outcome comparison.
2. **External deadlines are compared obligation by obligation.** For each obligation record met, missed or uncertain, plus its supported slack classification. Candidate A is no worse than B on this dimension only if it does not turn any deadline met by B into a miss/uncertain result, and it improves at least one obligation's result or slack without worsening another. Slack is compared only for the same obligation; ten spare minutes on one assignment cannot compensate for missing another.
3. **Source-owned learning outcomes are compared item by item using the owning source's stated window/consequence.** The Scheduler may compare source-provided outcomes, but may not invent a common penalty for different learning items or replace their due rules.
4. **Goal progress is compared separately for each learner-endorsed goal.** Record progress, milestone status and pace against that goal's own target. Progress on one goal does not numerically cancel lost progress on another.
5. **Recovery and sustainable load are first validity constraints, then descriptive outcomes.** Essential recovery cannot be traded away. Among valid plans, lower supported overload risk or fewer consecutive high-load periods may be better only where the capacity model has evidence to distinguish them.
6. **Reservations are compared by the learner's recorded firmness and consent.** A hard reservation cannot move. A firm reservation remains unchanged unless explicit consent exists. Soft-reservation movement is a visible loss, not a free capacity gain.
7. **Disruption results are compared scenario by scenario.** For each declared scenario record survived, recovered with named compromise, shortfall or unknown, alongside the affected obligations and remaining capacity. Do not average unlike scenarios or assign probabilities without calibrated evidence.
8. **Unallocated capacity and future optionality are reported, not automatically rewarded.** They matter when they preserve a real recovery opportunity or learner-valued freedom. They are not a universal bonus for leaving time empty.

A candidate is no worse on a dimension only when the evidence supports that relation. Unknown, incomparable or differently owned outcomes are not silently ordered. Candidate A dominates B only if A is no worse on every material comparable dimension and strictly better on at least one, with no hidden worsening of a learner-valued or source-owned outcome. If A protects one deadline while B protects a different, equally unresolved deadline, neither dominates.

**Material difference rule:** a difference is material if it changes a hard/soft boundary status, source-defined learning outcome, milestone/goal pace, reservation or consent state, sustainable-load classification, a meaningful work unit, or a real future recovery opportunity. Differences smaller than the model's justified planning resolution and with no such consequence are treated as equivalent. Do not invent a universal minute threshold.

### 9.2.2 When deadlines cannot all be met

“Minimise unavoidable deadline damage” does not mean minimise the number of missed tasks, sum lateness minutes, or rank by a generic urgency score.

First establish whether at least one physically and authority-valid candidate meets **all** external deadlines whose remaining work and suitable capacity are sufficiently known. If yes, a candidate that misses one of those deadlines is avoidably worse and cannot be selected over an all-deadlines-met candidate merely because it makes more optional progress.

If no candidate can meet all deadlines, compare the per-obligation deadline outcome vectors using the partial order above. Preserve incomparable conflict plans. Explain:
- which deadlines cannot jointly be met;
- the known minimum shortfall or uncertainty for each affected obligation;
- which work/capacity/constraint creates the conflict;
- the smallest credible repairs and the learner decision each repair requires.

Do not choose “one missed deadline is better than two” unless the learner has supplied a preference or the owning source supplies a defensible consequence ordering. If one deadline is objectively more consequential according to its owner or explicit learner instruction, that evidence may resolve that dimension; otherwise the learner chooses between the irreducible alternatives. The Scheduler may still recommend a plan when one candidate dominates or a scoped standing preference resolves the conflict.

### 9.3 Dominance and the unresolved frontier

Candidate A dominates B only when A is no worse on every relevant comparable material dimension and strictly better on at least one, without concealing a material incomparable loss. Remove only genuinely dominated candidates. Do not run a pairwise winner-takes-all tournament: unlike dimensions can create cycles and make the answer depend on iteration order.

Resolve the remaining non-dominated frontier in this order:
1. Apply a standing learner preference only to the dimension/conflict it actually covers.
2. Apply a documented deterministic default only to low-stakes, reversible and materially equivalent differences.
3. If a material value conflict remains, show a small set of distinct alternatives and ask the learner.
4. If the search is incomplete or truncated, say so. Never claim a global optimum or complete Pareto frontier when the computation did not establish one.

### 9.3.1 Preference scope and ordinary tie resolution

A preference is usable only when its recorded scope matches the actual conflict. Examples: “keep Sunday free” applies to Sunday allocations; “prefer short sessions” applies to session construction where both work pieces are suitable; “protect this project during this month” applies to that project and period. A preference must not be stretched into a universal ranking of schoolwork, learning, rest and personal goals.

Resolve a non-dominated frontier as follows:

1. Remove candidates that are worse on a material outcome and not better on any other material outcome (the dominance rule above).
2. Apply explicit, current learner preferences only to the dimensions they cover. A preference can choose among valid plans but cannot authorise a hard-constraint violation or rewrite source facts.
3. Preserve existing active work, accepted firm reservations and already-started sessions when alternatives are otherwise materially equivalent and preserving them does not create a new material loss. This avoids churn, not legitimate replanning.
4. For remaining low-stakes equivalent candidates, use a stable deterministic default: minimise unnecessary changes to the existing plan; then minimise avoidable context switches and fragmented work; then choose the earliest suitable placement only where it does not create a material loss elsewhere. Record the tie-break reason.
5. Ask the learner only if materially different, non-dominated alternatives remain and no applicable preference resolves them. Present the smallest set that represents the distinct trade-offs, not every search result.

The system should not ask the learner to adjudicate trivial differences. It should also not disguise a meaningful value conflict as a default. If the learner declines to choose, preserve the current valid arrangement where possible; otherwise use the least-disruptive valid candidate, label the unresolved trade-off and make the decision easy to revisit.

### 9.4 Search correctness and growth control

Dynamic programming/Pareto pruning is an implementation technique, not a product requirement. A state may be merged only when it preserves every fact that can change any future feasible action or outcome: remaining demand, next planning position, source-owned state, deadlines/windows, prerequisites, reservation/consent state, capacity state, goal pace and any active run/continuity condition. Accumulated outcome dimensions must remain attached as Pareto labels.

Two histories may be pruned against each other only when their future action sets are identical and one history is no worse on every accumulated comparable outcome. If future-state sufficiency cannot be demonstrated, do not merge them.

Control search growth by:
- using meaningful rather than arbitrary work quanta;
- aggregating only interchangeable work units with identical constraints and outcome semantics;
- using exact near-term windows and coarser day-level buckets further out;
- decomposing only subproblems proven independent;
- memoising identical future states;
- measuring frontier size and runtime on realistic workload sizes.

If a resource limit forces approximation, preserve feasibility, label the result as a bounded/heuristic candidate set, disclose the limit, and retain a safe fallback. Do not silently present an approximate result as exhaustive.

**Safe fallback contract:** if the search cannot establish a complete frontier within its budget, never promote the best-scoring partial result as a proven optimum. If the existing accepted plan remains valid under the new facts, preserve active work and accepted reservations, retain that plan provisionally, and show newly affected/unplaced obligations with the reason the search is incomplete. If the existing plan is no longer valid, preserve completed work, active-session safety and hard constraints; do not invent a replacement allocation. Return the verified feasible placements, leave unresolved work explicitly unallocated, identify the exact conflict/unknown, and ask for the smallest repair or clarification. A bounded search may improve this fallback only with candidates it has actually verified. It may not weaken hard constraints or discard incomparable candidates silently.



### 9.5 Reference search procedure

The following is the reference algorithm, not merely a list of factors. A production implementation may optimise its data structures, but it must preserve these semantics.

```
BUILD_PLAN(snapshot):
    model = NORMALISE_AND_DEDUPLICATE(snapshot)
    horizon = EXTEND_HORIZON_TO_MATERIAL_DEADLINES_AND_MILESTONES(model)
    ledger = BUILD_COARSE_TIME_LEDGER(model, horizon)
    capacity = CALCULATE_SUSTAINABLE_SUITABLE_CAPACITY(ledger, model.history)
    work = BUILD_MEANINGFUL_OUTSTANDING_WORK(model.sources)

    if material_unknowns_could_reverse_feasibility_or_choice(work, capacity):
        work += SMALLEST_USEFUL_SCOPING_ACTIONS()

    # Search respects physical/authority constraints. Deadline outcomes are
    # recorded so that an impossible week still produces an honest repair plan.
    frontier = SEARCH_CORE(work, capacity, model, horizon)

    if frontier is empty:
        return EXPLAIN_NO_PHYSICALLY_VALID_ALLOCATION_AND_REQUEST_REPAIR()

    if any candidate meets every feasible external deadline:
        frontier = REMOVE_CANDIDATES_WITH_AVOIDABLE_EXTERNAL_DEADLINE_MISSES(frontier)
    else:
        frontier = MINIMISE_UNAVOIDABLE_DEADLINE_DAMAGE_WITHOUT_HIDING_MISSES(frontier)

    for candidate in frontier:
        candidate.resilience = EVALUATE_DECLARED_STRESS_SET(candidate, model)

    frontier = PARETO_FILTER_COMPLETE_OUTCOME_PROFILES(frontier)
    choice = RESOLVE_WITH_SCOPED_PREFERENCES_AND_REVERSIBLE_DEFAULTS(frontier)

    if material_incomparable_choice_remains(choice):
        return PRESENT_DISTINCT_ALTERNATIVES_WITH_EXACT_GAINS_AND_LOSSES(choice)

    sessions = PLACE_ALLOCATIONS_IN_CONFIRMED_SUITABLE_WINDOWS(choice)
    return PROJECT_DAILY_VIEW_AND_EXPLANATION(choice, sessions, model)

SEARCH_CORE(work, capacity, model, horizon):
    initial = STATE(
        next_bucket = first_bucket(horizon),
        remaining_work = work.remaining,
        source_state = work.source_owned_state,
        reservation_state = model.reservations_and_consent,
        goal_state = model.progress_and_pace,
        capacity_state = capacity,
        continuity_state = empty,
        accumulated_outcomes = empty
    )
    states = { FUTURE_KEY(initial): [initial] }

    for bucket in horizon.in_order:
        next_states = empty_map()

        for each label_set in states:
            for each state in label_set:
                choices = ENUMERATE_MEANINGFUL_ALLOCATIONS(state, bucket)

                for allocation in choices:
                    if not PHYSICALLY_AND_AUTHORITY_VALID(state, allocation):
                        continue

                    next = APPLY_ALLOCATION_ONCE(state, allocation)
                    next = UPDATE_REMAINING_DEMAND_AND_GOAL_PROGRESS(next)
                    next = RECORD_DEADLINE_AND_SOURCE_WINDOW_OUTCOMES(next, bucket)
                    next = UPDATE_CAPACITY_AND_CONTINUITY_STATE(next, bucket)

                    # Planned work is a forecast, not completion evidence.
                    # Do not advance source-owned learning state beyond what
                    # the source can validly predict without an actual result.
                    key = FUTURE_KEY(next)
                    INSERT_NONDOMINATED_LABEL(next_states[key], next)

        states = next_states

    return COMPLETE_OR_EXPLICITLY_INCOMPLETE_FRONTIER(states)

ENUMERATE_MEANINGFUL_ALLOCATIONS(state, bucket):
    enumerate bounded combinations of remaining work units for this bucket:
        - amount is zero or a meaningful permitted chunk;
        - amount does not exceed remaining demand;
        - chunk fits a suitable window and continuity requirement;
        - combined work fits sustainable capacity;
        - prerequisites and source windows are respected;
        - reservations are unchanged unless consent is already recorded;
        - leaving capacity unused is always a permitted choice.
    return all combinations not ruled out by those constraints

FUTURE_KEY(state):
    include every fact that can change a future feasible action or outcome:
        next bucket, remaining work by source/work unit,
        source-owned state and known future windows,
        prerequisites, reservation/consent state,
        remaining dated capacity and suitability,
        goal pace state, continuity/run state,
        and any other active constraint.
    exclude only facts proven irrelevant to every future decision.
    return canonical deterministic key

INSERT_NONDOMINATED(existing_labels, candidate):
    compare only labels with the same FUTURE_KEY.
    discard candidate only if an existing label is no worse on every
        accumulated comparable outcome and better on at least one.
    remove existing labels only if candidate dominates them by the same rule.
    preserve incomparable labels.
    collapse exact duplicates deterministically.

EVALUATE_DECLARED_STRESS_SET(candidate, model):
    for each declared scenario, in declared chronological order:
        replay from the candidate's then-current forecast state;
        preserve work actually completed before each event;
        apply only the event's real change;
        update remaining effort, availability and source facts;
        re-run SEARCH_CORE on the remaining horizon (without recursively
            evaluating the stress set);
        record what survives, what is displaced, deadline slack and shortfall.
    return per-scenario outcomes, not an invented probability or average score
```

The state key is not allowed to be a convenient subset chosen for speed. It is a correctness claim: two states may share a key only when every possible future action and every future outcome is identical apart from the accumulated outcome labels being compared. If this cannot be proved for a state field, include it in the key or disable that merge.

Deadline handling is deliberately two-stage. First search under physical and authority constraints while recording each external deadline outcome. If at least one candidate meets all deadlines, candidates that miss a deadline unnecessarily are not retained as preferred solutions. If none can meet all deadlines, the workload is genuinely infeasible under current constraints; compare per-obligation deadline outcome vectors using Section 9.2.2, preserve incomparable conflict plans, and show concrete repairs rather than fabricating a feasible plan.

A disruption replay is a forecast conditional on the stated execution assumptions. In live replanning, only observed completed progress counts as complete. In a forecast, work scheduled before a future shock may be treated as completed only in a clearly labelled adherence scenario; where execution uncertainty matters, test partial/non-completion as a separate scenario. A planned retrieval does not imply a successful retrieval, and must not generate a new source-owned review window without the source's actual result or a valid source forecast.

If a search budget is reached, return the best verified candidate set found so far with an explicit `search_incomplete` status and the reason. Keep all hard constraints enforced. Do not label the result globally optimal, and do not silently prune incomparable outcomes to fit the budget.

## 10. Resilience and disruption replay

The Scheduler does not forecast every future event. It tests whether a plan is brittle under a declared set of plausible changes.

Build the stress set from:
- observed lost windows, new obligations, overruns and disruption clusters, with sample size/context/freshness;
- structural sensitivity cases when history is sparse, clearly labelled as tests rather than probability forecasts.

Do not invent disruption probabilities from a handful of observations. Do not use arbitrary reserve percentages. For every candidate, replay the same scenarios with the same replanning policy.

Apply events chronologically to one evolving state:
1. preserve completed work and prior learner decisions;
2. apply only the availability/estimate/obligation change that actually occurred;
3. update remaining work and capacity;
4. keep every unfinished obligation once;
5. re-optimise the remaining horizon;
6. record deadline outcomes, displaced work, remaining suitable capacity and any shortfall.

A later shock acts on the plan already changed by an earlier shock. Never calculate each event against the original plan and add the shortfalls; that double-counts. A shock after completion cannot undo completed work.

Report a resilience profile by scenario: survived, absorbed with compromise, or shortfall/unknown. A plan that survives one shock but fails another must show both. Unallocated capacity remains the learner's time, not a hidden emergency reservation. If the learner uses it for recreation or a project, accept the choice and update the remaining resilience profile.

## 11. Today's view and session lifecycle

The daily view is a projection of the chosen whole-horizon allocation:
- **Protected:** actions whose last useful opportunity, external deadline or accepted reservation boundary is material.
- **Recommended:** worthwhile work allocated today to protect pace, progress or future options.
- **Choices:** mutually exclusive next actions that fit the remaining allocation and capacity.
- **Unallocated/deferred:** work not placed, with reason and a real recovery date only when one is supported.
- **Uncertain/blocked:** missing estimate, source fact, prerequisite or availability, with the smallest useful next action.

Keep the **complete daily work list** distinct from the **smaller choice menu**. The menu should normally contain no more than three ordinary, mutually exclusive next actions, with useful effort variety when the available work supports it (for example, a quick action, a meaningful short burst and a deeper piece). Do not manufacture variety or tiny fragments when no suitable option exists. Protected responsibilities remain visible outside that ordinary choice limit.

The menu must not imply that alternatives can all be completed on top of one another. Suggest a starting option only when evidence and the learner's standing preferences justify it; otherwise present the choices neutrally. Accept another feasible learner choice and replan the same remaining work. A learner override is recorded, not treated as failure.

Repeated deferral or a persistent gap between intended and actual progress may justify a contextual question or a smaller starting piece. The Scheduler must ask rather than diagnose the learner's motive. Acknowledgement of improvement must be grounded in observed evidence and must not automatically increase the learner's workload.

Only after allocation, construct sessions:
- use known suitable windows and actual task continuity;
- respect preferred focus length as evidence, not an absolute;
- use natural stopping points and meaningful work chunks;
- include breaks/transitions in clock-time; optional break reminders may be configurable and dismissible, not forced lockouts or a universal fixed interval;
- permit parallel activity only for genuinely independent work during real waiting periods, accounting for interference and switching cost;
- do not invent exact times where only day-level capacity is known.

Session lifecycle: planned → ready/reserved → active → paused/resumed → completed or stopped. Completion requires source-appropriate evidence. Partial work updates the same obligation. Stopping releases only the uncompleted allocation according to reservation rules; it never deletes the obligation. A persistence failure must not be reported as a successful save; retain recoverable local state and make the failure visible.

## 12. Replanning and decision provenance

Replan only when evidence can materially change feasibility, outcome or placement: source progress/result, new/changed deadline, availability change, commitment/reservation change, estimate/remaining-effort update, learner correction, capacity-policy update or a relevant disruption. Ignore irrelevant changes.

Every material revision stores:
- source snapshot/version and freshness;
- time ledger and capacity assumptions;
- work units, estimates and uncertainty;
- learner preferences and reservation/consent state;
- candidate set/frontier or search-limit metadata;
- selected allocation and meaningful alternatives;
- stress-set identity and scenario outcomes;
- policy/version and deterministic inputs;
- learner choice/override;
- explanation, displaced work and recovery;
- subsequent actual outcomes.

The explanation must answer: what changed; what was allocated/protected/moved/left out; why; what was sacrificed; where displaced work can genuinely recover; which scenarios were tested; what remains uncertain; and what evidence would change the decision. Preserve old revisions rather than rewriting history.

## 13. Learning from outcomes and evaluation

Evaluate the Scheduler against simple baselines (earliest-deadline, latest-safe, even-spread, static priority, maximum-work and no-disruption planning) using the same historical snapshots and scenario set.

Historical replay must be chronological and leakage-free: at each past decision point, use only facts that were available then. Do not train or tune a policy on future outcomes and then score it on those same outcomes as if they were unknown.

Track separate errors:
- learner-estimate error;
- Scheduler-duration prediction error;
- remaining-effort update error;
- capacity forecast error;
- deadline/learning-window outcome;
- avoidable displacement and recovery failure;
- unnecessary prompts/negotiations;
- learner overrides and reasons;
- resilience by scenario.

A policy change is adopted only when it improves relevant outcomes without introducing unacceptable regressions, and the evidence is inspectable. Auditability must support product improvement, not become a reason to postpone it indefinitely.

### 13.1 Three distinct learning loops

“Adaptive” has three different meanings. They must share evidence standards but must not be collapsed into one self-modifying model.

**Loop A — individual learner adaptation (local and personal).** The Scheduler learns the current learner's context from their corrections, choices, estimates, completion/progress evidence, review outcomes, session durations and repeated workload outcomes. It may update personal duration estimates, suitable session lengths, sustainable capacity, routine boundaries, preference scope and the reliability of its own predictions. Updates are context-specific, gradual, reversible and inspectable. The learner can correct the underlying fact, change a preference, disable an inference or reset a personal estimate. A choice is not automatically proof of preference; a missed session is not automatically proof of low capacity or avoidance.

**Loop B — product-level learning across learners (population evidence).** NeuroNet may improve general defaults or identify systematic failure patterns from evidence across participating users, but only through an explicitly governed, privacy-preserving evaluation process. Raw personal schedules, task names, journal text, school identity, free-form explanations and identifiable event histories are not required to estimate general policy performance and must not be collected for that purpose by default. Cross-user learning requires clear opt-in, data minimisation, separation of account identity from evaluation records, aggregation or an appropriately privacy-protective method, retention limits and a way to withdraw future contribution. If the evidence cannot be made sufficiently safe or representative, do not use it for population learning.

Population findings are hypotheses, not direct instructions for an individual. A population-level improvement may propose a revised default, calibration prior or policy candidate. It must not overwrite a learner's personal estimates, preferences or constraints. Subgroup differences must be examined for systematic harm and sample bias; absence of evidence is not evidence that a policy works equally for everyone.

**Loop C — developer and research learning (reviewed policy evolution).** Users, developers, researchers and automated evaluations may submit a proposed rule change, counterexample, new scenario, bug report or evidence-backed hypothesis. A proposal is not a live policy change. It must be translated into:
1. a specific behavioural claim and the circumstances where it applies;
2. a before/after decision trace showing what changes and why;
3. new adversarial scenarios plus relevant existing regression scenarios;
4. chronological, leakage-free evaluation against the current policy and simple baselines;
5. an assessment of regressions, uncertainty, subgroup effects and computational cost;
6. a versioned decision to accept, reject or defer, with a human-readable rationale.

A developer may change the policy implementation, but the resulting policy must pass the same contract and evaluation gates. No developer note, user suggestion, population statistic or generated model output can silently rewrite policy while a learner is using it.

### 13.2 Evidence ingestion: inside and outside NeuroNet

The learning system must accept useful evidence from more than one interaction surface without treating every external signal as truth.

- **Inside the app:** explicit corrections, task/session actions, learner estimates, completed work, source-owned learning results, chosen alternatives, overrides and feedback on recommendations.
- **Outside the app:** learner-authorised imports or reports from supported calendars, learning platforms, documents, timers or other tools; manually reported offline work; and developer/research submissions of anonymised scenarios, evaluation results or proposed policy changes.
- **Developer and test environments:** synthetic scenarios, replay fixtures, bug reproductions, benchmark histories and reviewed policy experiments.

Every incoming record retains its origin, timestamp, scope, confidence, consent/permission basis and source authority. An imported calendar event may establish a commitment if its source and permission support that interpretation; a browser visit or device activity signal does not prove that learning happened. A learner's offline report is useful evidence but remains learner-reported until the relevant owning source's completion rule is satisfied. External data must never bypass the same provenance, uncertainty and correction rules as in-app data.

The system must work without external integrations. If a connector is absent, disconnected or permission is withdrawn, preserve existing valid records and operate on available evidence with explicit uncertainty; do not invent a substitute signal.

### 13.3 Promotion gates and policy safety

Personal estimates can adapt within the learner's own profile under the rules above. Shared defaults and decision-policy logic require stronger gates:

- no direct production learning from unreviewed free text, user prompts, imported content or a single learner's unusual case;
- no policy promotion from training performance alone;
- compare on held-out chronological periods or users not used to create the candidate;
- use the same input snapshots and scenario sets for candidate and incumbent;
- report outcome-specific gains and regressions, not one opaque aggregate score;
- preserve hard constraints, source authority, learner consent, privacy and explainability as non-negotiable invariants;
- version every policy, parameter set and evaluation dataset;
- stage changes, monitor post-release behaviour and support immediate rollback;
- retain the prior policy and enough provenance to reproduce why a past decision was made.

A candidate that improves average completion but increases serious deadline failures, recovery violations, unexplained overrides or harm to a subgroup must not be promoted merely because its aggregate score is higher. Where evidence is insufficient, keep the incumbent and label the proposed improvement experimental.

### 13.4 Feedback is not automatically a command

The system classifies feedback before acting:
- **fact correction:** update the relevant fact and recalculate affected decisions;
- **preference or value correction:** update the scoped learner preference, then compare again;
- **outcome evidence:** record what happened and update only the relevant personal estimate or evaluation record;
- **disagreement without new evidence:** preserve the challenge, explain the current reasoning and keep the learner's right to choose;
- **bug or counterexample:** add a reproducible case to the design/evaluation queue;
- **policy proposal:** evaluate through the developer/research promotion process.

This prevents a user saying “that recommendation was bad” from being interpreted as proof of a specific hidden cause, while still ensuring the feedback is not discarded. Ask a follow-up only when the missing distinction materially affects the correction.

### 13.5 Portability, privacy and control

A learner's personal adaptation state must be inspectable and exportable with its evidence, uncertainty and policy version. Where practical, personal calibration should remain usable locally and synchronise only through the user's authorised account settings. Cross-user evaluation contribution is separate from ordinary account sync and must never be assumed from simply using NeuroNet.

The learner must be able to inspect and correct personal estimates and inferred routine, disable optional inference, withdraw from population-level contribution, and understand whether a recommendation came from personal evidence, a shared default or a newly staged policy. Deleting or disconnecting an external source must stop future ingestion; any retained derived record must follow the stated retention and deletion policy rather than being silently treated as source truth.

## 14. Failure handling and honest claims

The Scheduler must have a useful response when:
- availability is unknown or stale;
- effort is unknown;
- the source omits a duration or time-of-day;
- the workload exceeds capacity;
- two material outcomes are incomparable;
- the learner rejects a reservation move;
- the search reaches a resource limit;
- a disruption invalidates the current allocation;
- source data conflicts or persistence fails.

In each case, preserve the obligation and authority boundaries, state what is known and unknown, offer the smallest useful correction/repair, and avoid false certainty. Never claim that a task is handled merely because it appears in a plan.

## 15. Requirement-to-evidence closure

| Learner requirement | Operational rule | Existing scenario/evidence | Honest status |
|---|---|---|---|
| A. Whole-life coordination, routine, mixed workload | Sections 2–4, 11; one ledger and one whole-horizon allocation | Reality model; Trials 11–12; current routine-evidence boundary in Stage 1 | Design specified; full production capability absent |
| B. Trade-offs, delay, recovery, disruption | Sections 6–10; compare complete trajectories and replay ordered shocks | Trials 1–10 and 13; integrated trace in Stage 3 Sections 23–25 | Scenario-supported; personal stress-set calibration pending |
| C. Estimates and adaptation | Sections 5 and 13; personal adaptation, governed population evaluation and reviewed developer policy evolution | Trial 7; repeated-observation/adaptation case in Stage 3 | Three learning loops specified; personal calibration and population/policy evaluation require empirical evidence and governance |
| D. Deadlines, artificial targets, pace, early progress | Section 6; external deadline distinct from learner target; assess future pace and marginal benefit | Trials 1, 8 and 12; Stage 3 target/ahead-of-pace cases | Scenario-supported; learner target is a preference, not a hard deadline |
| E. Rest, recovery, productivity | Sections 4, 9 and 10; recovery hard, sustainable limits evidence-based, no forced filling | Trial 10; Stage 3 temporary/repeated sacrifice cases | Design specified; personal capacity calibration pending |
| F. Reservations and negotiation | Section 7; firmness separate from value; explicit consent for firm move | Trial 6; Stage 3 soft/firm/rejected negotiation cases | Scenario-supported |
| G. Allocation, sessions, breaks, parallel work | Sections 2, 5, 11; allocate first, place sessions second | Trial 11; Stage 3 session/parallel cases; end-to-end trace | Design specified; current production placement remains narrower |
| H. Evidence, explanation, evaluation | Sections 12–13; provenance, replay, no future leakage, baseline comparison | Existing decision-trace audit; Stage 3 replay contract; reduced search harness | Contract specified; full historical replay not yet implemented |
| I. Scenario-first, explainable method | This contract plus worked trials; no arbitrary universal score; explicit boundaries | Trials 1–13 and baseline comparisons in Stage 3 | Design package consolidated; learner review/approval remains |

## 16. Defence: why these choices are justified

**Why one whole-horizon allocator?** Because local daily choices can consume capacity needed by later deadlines and goals. The daily view must be a projection of the same allocation, or the system double-books time and repeatedly asks the learner to solve conflicts it could forecast.

**Why not a single priority score?** Because deadline risk, source-defined learning loss, recovery, reservation consent and learner-valued goals are not naturally commensurable. A weighted sum hides value judgements and can reverse decisions for arbitrary coefficient changes. Hard constraints plus Pareto dominance remove clearly inferior plans while preserving genuine conflicts.

**Why not always do the earliest deadline first?** Because a later task may have a unique expiring learning opportunity, a confirmed safe later slot may make apparent urgency false, and complete-week capacity is shared. Deadline feasibility is cumulative, not a sort key.

**Why not front-load everything?** Early progress is valuable only when it creates real future options at an acceptable opportunity cost. Continuity, diminishing returns, current unique opportunities and learner-valued time can make front-loading inferior.

**Why preserve unallocated capacity?** Because filling every minute creates brittle plans and treats free time as an error. Unallocated capacity has option value but is not a formal reservation; the learner remains free to use it.

**Why model the whole day coarsely?** The objective is to coordinate meaningful opportunities, not reconstruct ordinary life minute by minute. Detail is added only when it changes feasibility, suitability or placement.

**Why not claim the design handles every future?** No finite model can know every disruption or resolve every human value conflict. A defensible system declares its evidence and search limits, degrades safely under uncertainty, and asks only when the remaining conflict genuinely belongs to the learner.

## 17. Design exit criteria and explicit non-claims

The design is ready for learner review when:
- the single pipeline, state vocabulary, authority rules and failure behaviour are internally consistent;
- groups A–I map to operational rules and scenarios as shown above;
- the full-week workload, competing allocations, disruption handling and daily/session projection are explained without double-counting;
- search pruning conditions and approximation disclosure are explicit;
- the current-code gap is stated honestly;
- no unresolved product decision is disguised as a numeric constant or generic score.

This document meets that **design-specification** standard for review. It does not claim:
- that the current application already implements this Scheduler;
- that the reduced test harness proves the complete algorithm;
- that search scaling has been benchmarked on realistic production workloads;
- that personal capacity, duration updates or disruption probabilities are empirically calibrated;
- that every source currently supplies all required fields;
- that the design has learner approval.

The next gate is a focused learner review of this consolidated contract and its worked cases. If approved, implementation should proceed in bounded vertical slices with source contracts, exhaustive small-instance oracles, realistic benchmarks and acceptance scenarios. Do not reopen the conceptual design absent a concrete counterexample, missing source fact or failed acceptance test.
