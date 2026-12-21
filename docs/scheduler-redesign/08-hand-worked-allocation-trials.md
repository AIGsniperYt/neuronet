# Hand-worked allocation trials — testing the core engine against student weeks

Status: **scenario calculations in progress; candidate rules only**  
Purpose: test whether the compact core engine makes the right whole-horizon choices, not add another abstract policy layer. All numbers are illustrative. Capacities are net usable work minutes after fixed events, ordinary breaks and the stated reserve. They are not claims about a universal student workload.

## Trial 1 — early completion buys real disruption protection

### Facts

Four days remain before a Thursday deadline. A confirmed learner reservation on Wednesday is a 40-minute personal-project block. It is firm: the Scheduler cannot silently take it.

| Day | Usable capacity |
|---|---:|
| Monday | 90 min |
| Tuesday | 60 min |
| Wednesday | 90 min |
| Thursday | 60 min |

Outstanding work:

| Work | Remaining effort | Boundary |
|---|---:|---|
| Assignment | 120 min | External deadline Thursday |
| Learning consolidation | 30 min | Source says complete by Tuesday to remain inside its useful window |
| Personal project | 40 min | Firm Wednesday reservation |
| Wider reading | 30 min | Flexible, no deadline |

Total demand is 220 minutes against 300 minutes of capacity. The week is feasible, with 80 minutes of aggregate slack. But aggregate slack alone does not decide where the assignment should go.

### Candidate A — finish the assignment early

| Day | Allocation | Daily total |
|---|---|---:|
| Monday | Consolidation 30 + assignment 60 | 90 |
| Tuesday | Assignment 60 | 60 |
| Wednesday | Personal project 40 + wider reading 30 | 70 |
| Thursday | Unallocated reserve / free time | 0 |

The assignment is complete on Tuesday, two days before its deadline. The firm project reservation is preserved. Consolidation is completed inside its source-defined window. Wider reading fits without consuming the remaining reserve.

### Candidate B — delay the assignment

| Day | Allocation | Daily total |
|---|---|---:|
| Monday | Consolidation 30 | 30 |
| Tuesday | Assignment 30 | 30 |
| Wednesday | Personal project 40 + assignment 50 | 90 |
| Thursday | Assignment 40 | 40 |

This is also feasible in the undisturbed week. It leaves 60 minutes of unused capacity on Monday and 30 on Tuesday, but concentrates 90 assignment minutes into the last two days.

### Reality check: Wednesday disappears

A genuine unexpected obligation removes all 90 usable minutes on Wednesday.

- Candidate A: assignment already complete; consolidation complete; the Wednesday project reservation is disrupted by the external event, but 40 minutes can be offered on Thursday. Wider reading can move or be dropped. Thursday has 60 minutes, so the project can be recovered without reopening the assignment deadline.
- Candidate B: only 30 of 120 assignment minutes were completed by Tuesday. The remaining 90 minutes must now fit Thursday's 60 minutes. The assignment is short by 30 minutes, before considering whether the project reservation can be recovered.

Candidate A is superior on deadline resilience and preserves the project recovery option. It does not dominate in every possible preference dimension—Candidate B preserves more early-week free time—but the learner's standing preference for sustainable early progress, combined with the concrete disruption protection, resolves this case.

### Estimate stress

Suppose the assignment estimate is uncertain: 120 minutes is the current estimate, but a plausible overrun is 30 minutes.

Candidate A has 60 minutes on Monday and 60 on Tuesday, then 90 on Wednesday and 60 Thursday. The extra 30 can be completed Wednesday or Thursday. If Wednesday disappears, Thursday still has 60 minutes: 30 minutes of overrun plus the 40-minute project recovery would require 70, so both cannot be promised. The system must not claim full robustness. It should show the conflict and preserve the Thursday deadline first unless the learner explicitly changes the project reservation.

This exposes a useful distinction: early completion protects against a shock to the original estimate, but it does not magically protect every combination of overrun and disruption. The plan's resilience statement must be scenario-specific.

**Rule confirmed:** where early progress creates additional feasible recovery paths without displacing a stronger current opportunity, prefer it. Quantify the future option it creates; do not award an abstract “front-load bonus”.

## Trial 2 — a safe later slot beats needless urgency

### Facts

A learner has 25 usable minutes Monday and a confirmed 50-minute window Tuesday. An essay needs 45 minutes and is due Friday. A 20-minute retrieval is source-due Monday; a 15-minute small task has a soft target Monday and no material cost if moved to Tuesday. The learner has asked to protect a 20-minute rest break after school; it is already excluded from capacity.

### Correct allocation

- Monday: retrieval 20 minutes. The remaining 5 minutes are not enough for a meaningful essay session; do not fragment it just to claim a start.
- Tuesday: essay 45 minutes. The 15-minute flexible task may use the remaining 5 only if it has a meaningful five-minute unit; otherwise leave it for a later slot.
- The essay remains protected with a named Tuesday recovery opportunity. It is not “due today” merely because it is important.

### Why the obvious alternatives fail

- Starting the essay Monday with an arbitrary five-minute fragment does not produce meaningful progress and risks creating false completion evidence.
- Doing the soft-target task Monday because its date says “today” manufactures urgency.
- Moving the retrieval to Tuesday would cross the source-defined due point without evidence that this is safe.

**Rule confirmed:** protect the last useful opportunity, not the nearest calendar label. A later slot is safe only when it is confirmed, suitable, and not already claimed by another obligation.

## Trial 3 — two feasible goals, one shared capacity pool, and a soft reservation

### Facts

Four days remain before Friday. Each day has 60 usable minutes (240 total). Work:

| Work | Demand | Boundary / value |
|---|---:|---|
| School assignment | 90 min | External Friday deadline |
| Assessment preparation | 60 min | Needed before Thursday's assessment |
| Personal project | 60 min | Learner-endorsed, soft reservation Wednesday |
| Optional reading | 30 min | No deadline |

Total demand is 240 minutes: exactly the available capacity. The plan has no slack. Treating every item as independently feasible would conceal the fact that the week is fully loaded.

### Candidate A — preserve all work, no disruption margin

| Day | Allocation |
|---|---|
| Monday | Assignment 60 |
| Tuesday | Assignment 30 + assessment preparation 30 |
| Wednesday | Assessment preparation 30 + project 30 |
| Thursday | Project 30 + reading 30 |

All 240 minutes are allocated. The assessment preparation finishes before Thursday, the assignment before Friday, and the project is partially placed in its soft-reservation window. However, the plan has zero remaining capacity. Any overrun or interruption forces a change.

### Candidate B — preserve deadline margin and reduce optional scope

| Day | Allocation |
|---|---|
| Monday | Assignment 60 |
| Tuesday | Assignment 30 + assessment preparation 30 |
| Wednesday | Assessment preparation 30 + project 30 |
| Thursday | Project 30 |

This plan leaves reading unallocated and has 30 minutes of Thursday capacity unused. It preserves the assignment and assessment boundaries, makes 60 minutes of project progress, and creates a small recovery margin. The reading is not silently deleted; it remains a flexible goal with no claimed placement.

Candidate B is the better default when the learner's standing preference favours resilience and the reading has no material near-term consequence. It is not mathematically “more productive” in raw minutes; it deliberately trades 30 minutes of optional reading for 30 minutes of future flexibility.

### Shock: Tuesday loses 30 minutes

Candidate B has completed 60 minutes of assignment work on Monday. Tuesday's remaining assignment 30 and assessment 30 cannot both fit if the window falls from 60 to 30. The assessment is needed before Thursday; the assignment is due Friday. Put the 30 available minutes into assessment preparation, then use Wednesday for assignment 30 + assessment 30? That would displace the planned project 30, and the soft reservation can be moved or reduced. Thursday can then hold assignment 30 + project 30. The revised plan is:

| Day | Revised allocation |
|---|---|
| Monday | Assignment 60 |
| Tuesday (reduced) | Assessment preparation 30 |
| Wednesday | Assessment preparation 30 + assignment 30 |
| Thursday | Assignment 30 + project 30 |

The correct revision is Monday assignment 60; Tuesday assessment 30; Wednesday assignment 30 + assessment 30; Thursday project 60. The assignment totals 90, assessment totals 60 and the full 60-minute project is preserved by moving its soft reservation to Thursday with the learner's standing permission to negotiate. The 30-minute optional reading is displaced. This is a real compromise caused by the lost capacity. The Scheduler must say so and offer reading a later recovery slot only if one is confirmed.

**Rule confirmed:** when capacity collapses, re-optimise the remaining obligations against their actual boundaries. Do not preserve every original allocation by double-counting time. Soft goals are candidates for displacement, but their loss must remain visible.

## Trial 4 — a genuine incomparable conflict should remain a choice

### Facts

There are 20 usable minutes left today and no later slot before either boundary.

- A source-owned learning policy says a 10-minute retrieval should happen now to avoid crossing a meaningful retention threshold.
- A school submission requires 15 minutes and its only submission opportunity closes now.
- The learner values both goals; no evidence makes the consequences commensurable.

### Correct decision

Neither action dominates. Doing both requires 25 minutes; only 20 exist. The Scheduler must show the exact conflict and ask which consequence the learner chooses to accept. It must not convert a retention forecast and a submission consequence into a fake common score.

If the learner chooses the submission, preserve the missed retrieval as a source-owned event and re-evaluate its next useful opportunity. If the learner chooses retrieval, preserve the submission failure risk and explain that the opportunity has passed. Do not pretend the unchosen obligation disappeared.

**Rule confirmed:** ask only when a material conflict is genuinely unresolved. This is not routine decision outsourcing; it is the learner resolving a real value conflict the evidence cannot settle.

## What these trials change in the core engine

The scenarios support the existing architecture but expose three required clarifications:

1. **Compare complete trajectories, not just today's allocations.** Early completion matters because it changes the feasible recovery paths after future events.
2. **A resilience claim must name the shock and the resulting shortfall.** “Has buffer” is not enough; a plan may survive one shock and fail under a shock-plus-overrun combination.
3. **Soft-goal displacement must be explicit and reversible where possible.** A plan may rationally leave optional work unallocated to preserve margin, but it must retain the goal and identify what would make recovery possible.

They also expose a correction to Trial 3's first draft: the shock revision must recompute totals from completed work rather than carrying forward the old table. The corrected allocation above does that: it preserves the more strongly endorsed project and displaces the optional reading, rather than accidentally favouring the lower-value item. This is exactly why the arithmetic is shown rather than hidden behind a verbal claim.

## Current conclusion

The core procedure is directionally consistent across these cases:

- last useful opportunities are protected;
- safe later opportunities prevent false urgency;
- early progress is preferred when it creates measurable future optionality;
- uncertainty and disruptions are combined explicitly rather than hidden in one reserve number;
- soft goals can be displaced, but not erased;
- incomparable high-consequence outcomes remain a learner decision.

This is still a small scenario sample. It does not prove the whole-life algorithm. The next hand-work should target the remaining hard interactions: repeated learning deferral across multiple windows, firm-reservation consent, and a task-duration overrun arriving after partial completion. Do not add tests until those hand calculations reveal a stable rule.


## Trial 5 — repeated learning deferral is not a generic accumulating penalty

### Facts

A learning source reports:
- Topic A retrieval: 15 minutes, useful window closes Monday evening.
- Topic B retrieval: 15 minutes, useful window closes Tuesday evening.
- A successful Topic A retrieval on Monday resets its next review window according to the learning source. A missed retrieval does not create a second independent 15-minute task; it remains the same outstanding source obligation with changed evidence.

Usable capacity:
- Monday: 15 minutes.
- Tuesday: 20 minutes.
- Wednesday: 30 minutes.

A 30-minute school assignment is due Wednesday.

### Candidate 1 — complete Topic A on Monday

| Day | Work |
|---|---|
| Monday | Topic A retrieval 15 |
| Tuesday | Topic B retrieval 15 |
| Wednesday | Assignment 30 |

All source windows and the assignment are satisfied.

### Candidate 2 — defer Topic A

| Day | Work |
|---|---|
| Monday | Leave the 15 minutes unused |
| Tuesday | Topic A 15 + Topic B 15 would require 30 minutes, but only 20 exist |
| Wednesday | Assignment 30 |

At least one learning opportunity now competes for insufficient Tuesday capacity. The deferral has created a real collision; it is not necessary to invent a generic “deferral penalty” to explain why Monday was better.

### State consequence

The Scheduler must retain the source's actual learning state:
- whether the retrieval was attempted;
- its result, if known;
- the source-defined next due window;
- the number and timing of prior deferrals as contextual history.

A successful retrieval changes the source-owned schedule. A deferral does not create a duplicate review item. Repeated deferral matters only through a consequence the source or learner context supports: a narrowing window, increased backlog, deteriorating evidence, or a lost opportunity.

**Rule confirmed:** do not implement “learning debt” as a free-floating Scheduler score. Carry the source-owned obligation and evidence forward. Recalculate its next opportunity after a real outcome. If the source cannot say how delay changes learning value, the Scheduler must not manufacture a mathematical decay curve.

## Trial 6 — a firm reservation requires consent, not silent optimisation

### Facts

A school assignment needs 120 minutes and is due Thursday evening. A personal-project block is reserved for Wednesday and marked **firm**, 45 minutes. The learner has also declared a confirmed Friday 45-minute recovery window for the project.

| Day | Usable capacity before assignment deadline |
|---|---:|
| Monday | 30 min |
| Tuesday | 30 min |
| Wednesday | 60 min |
| Thursday | 15 min |
| **Total** | **135 min** |

The Wednesday 60-minute window currently contains the 45-minute firm project reservation, leaving 15 minutes for other work.

### Without consent

Available assignment capacity is:

[
30 + 30 + 15 + 15 = 90\text{ minutes}
]

The assignment needs 120 minutes, so the shortfall is 30 minutes. The Scheduler must preserve the firm reservation, explain the shortfall, and show that the deadline cannot be met under the current commitments and estimates. It may present the proposed move, but must not apply it.

### With explicit consent

The Scheduler proposes moving the 45-minute project block from Wednesday to the confirmed Friday recovery window. The learner explicitly agrees.

Assignment capacity before Thursday's deadline becomes:

[
30 + 30 + 60 + 15 = 135\text{ minutes}
]

The assignment can receive 120 minutes, leaving 15 minutes of margin. The project remains scheduled for Friday; it is moved, not erased.

The consent is part of the decision record. If the learner declines, the planner returns to the no-consent state and does not repeat the same proposal without materially new evidence.

**Rule confirmed:** reservation firmness is a constraint on the Scheduler's authority, not a hidden cost coefficient. Firm time may be renegotiated only through explicit informed consent; a confirmed recovery slot makes the proposal actionable but does not itself grant permission.

## Trial 7 — actual elapsed time is not remaining effort

### Facts

An assignment is due Friday. The Scheduler predicts 60 minutes remaining; the learner's own estimate is 75 minutes. The first session is planned for 30 minutes on Monday. Afterward, the learner reports:
- 30 minutes elapsed;
- one meaningful section completed;
- approximately 50 minutes of work remains.

The original estimate is now stale. Elapsed time does not mean 30 minutes of the estimated work was completed.

Remaining usable capacity is:

| Day | Capacity remaining |
|---|---:|
| Tuesday | 30 min |
| Wednesday | 30 min |
| Thursday | 30 min |
| Friday before deadline | 15 min |
| **Total** | **105 min** |

The updated 50-minute remaining estimate fits with 55 minutes of margin. The Scheduler should allocate a suitable 30-minute Tuesday block and a 20-minute Wednesday block, then leave the remaining capacity free or available for other goals. It should not preserve the old 60-minute estimate or add the 30 elapsed minutes back onto the task.

### Overrun variant

If the learner instead reports that the work is less complete than expected and now needs 80 minutes, the same remaining horizon still has 105 minutes. It remains feasible, but margin falls to 25 minutes. The plan should become less aggressive with optional work and preserve some recovery capacity.

If the updated remaining effort is 115 minutes, the known shortfall is 10 minutes. The Scheduler must show the exact deficit and compare scope reduction, extra capacity or renegotiation; it must not schedule 115 minutes into 105.

**Rule confirmed:** maintain four separate facts—learner estimate, Scheduler prediction, elapsed actual duration and updated remaining effort. Re-estimate from observed progress and comparable evidence; never infer completion from time spent.

## Consolidated rules earned by the hand-work

These seven trials now support the following compact operational rules:

1. **Feasibility is cumulative and shared.** Every obligation competes for the same dated capacity; no task receives a private copy of the week.
2. **Protect the last useful opportunity.** A safe, confirmed later slot prevents false urgency; a source-defined threshold or unique opportunity can make “later” unsafe.
3. **Prefer early progress when it creates real optionality.** Compare the future plans that remain possible, not a front-loading bonus.
4. **Replan from the actual remaining state.** Preserve completed work, update remaining effort, retain displaced obligations, and never replay an old plan as if no time had passed.
5. **Preserve the learner's authority over reservations.** Hard and firm commitments cannot be silently displaced; explicit consent changes the state and must be recorded.
6. **Treat learning delay through source-owned evidence.** Do not invent an additive debt score or duplicate review items.
7. **Use explicit resilience profiles.** State which named shock a plan survives, which combination causes a shortfall, and what gets displaced.

The next synthesis task is to encode these rules in the core pseudocode without adding another ranking layer. The search must preserve any state that can change future feasibility or outcomes, but no additional state variable should be introduced unless one of these hand-worked cases requires it.


## Trial 8 — interacting deadlines, a learning window, a firm reservation, overrun and successive disruption

This case deliberately combines constraints that earlier trials isolated. The purpose is to see whether one shared allocation rule handles the interaction without inventing a special priority score.

### Facts and assumptions

Five days remain. The capacities below are **net usable work capacity** after ordinary breaks, protected recovery and the learner's current sustainable daily ceiling. They are not gross free time.

| Day | Net usable capacity |
|---|---:|
| Monday | 90 min |
| Tuesday | 90 min |
| Wednesday | 90 min |
| Thursday | 60 min |
| Friday | 60 min |

Outstanding obligations:

| Work | Remaining effort | Boundary |
|---|---:|---|
| Assignment | 120 min | External deadline Thursday evening; plausible +30 min overrun |
| Assessment preparation | 60 min | Must be completed before Wednesday's assessment |
| Learning retrieval | 20 min | Source-defined useful window closes Tuesday evening |
| Personal project | 30 min | Firm Wednesday reservation; learner has confirmed Friday 30 min as a possible replacement, but has not yet consented to move it |
| Optional reading | 30 min | No deadline; low consequence if deferred |

The firm reservation is already excluded from Wednesday's 90-minute work capacity: the 90 minutes are available *in addition to* the 30-minute project block. This prevents counting the reservation as both free capacity and a competing work item. The learner's confirmed Friday replacement window is only a possible alternative until consent is given.

### Candidate A — complete deadline work early

| Day | Allocation | Total |
|---|---|---:|
| Monday | Assignment 60 + retrieval 20 + assessment preparation 10 | 90 |
| Tuesday | Assignment 60 + assessment preparation 30 | 90 |
| Wednesday | Assessment preparation 20 + optional reading 30 | 50 |
| Thursday | Unallocated | 0 |
| Friday | Unallocated | 0 |

Assessment preparation and the retrieval are completed within their respective boundaries. The assignment is complete Tuesday, two days before its deadline. The firm Wednesday project reservation remains untouched. Reading is only partly allocated (30 minutes) and can be omitted if the learner prefers to retain more free time; it is not a protected obligation.

### Candidate B — delay assignment work

| Day | Allocation | Total |
|---|---|---:|
| Monday | Retrieval 20 + assessment preparation 60 | 80 |
| Tuesday | Assignment 60 | 60 |
| Wednesday | Assignment 60 + optional reading 30 | 90 |
| Thursday | Unallocated | 0 |
| Friday | Unallocated | 0 |

This is feasible under the original 120-minute estimate, and it preserves the firm project reservation. It is nevertheless more exposed to assignment-duration error because only 60 minutes of assignment capacity have been used before Wednesday.

### Shock sequence: Wednesday is lost, then the assignment overruns

Assume Wednesday becomes unavailable for study due to an unexpected obligation. The firm project block is not silently converted into study time; the learner must decide separately whether to keep, cancel or move it. The assessment and retrieval have already been completed in both plans.

Now the learner's progress report indicates that the assignment needs **30 minutes more** than the original estimate.

- **Candidate A:** the original 120 minutes were completed by Tuesday. The additional 30 minutes can be placed on Thursday (60 minutes remain available). The assignment still meets its Thursday deadline with 30 minutes of Thursday capacity left. The Wednesday loss does not reopen completed work.
- **Candidate B:** only 60 of the original 120 minutes were completed by Tuesday. The remaining 60 plus the 30-minute overrun require 90 minutes on or before Thursday. Wednesday is lost and Thursday has only 60 minutes. The assignment is short by 30 minutes. Friday is too late for the external deadline.

Candidate A survives this particular *combined* sequence; Candidate B does not. This is not a generic preference for early work: it follows from the exact remaining demand and the remaining dated capacity. If the overrun had not occurred, Candidate B would have met the deadline on Thursday exactly, with no margin. If Wednesday remained available, both plans could absorb the overrun. The explanation must name the actual sequence rather than claim that A is universally robust.

### What if the firm project reservation is also disrupted?

The loss of Wednesday study capacity does not authorise the Scheduler to move the project reservation. If the unexpected obligation actually conflicts with that reservation, the system records the conflict and asks the learner what to do. If the learner then consents to Friday's confirmed 30-minute replacement, record the original Wednesday block, replacement Friday block and explicit consent. If consent is declined, preserve the original commitment state and show the resulting conflict; do not quietly treat Friday as an approved recovery slot.

### What this combined case establishes

1. **One cumulative ledger handles the interaction.** The retrieval, assessment, assignment and reservation each retain their own source semantics, but all work draws from the same dated capacity.
2. **Completion changes the future state.** Once the assignment is completed, later shocks cannot make those same 120 minutes outstanding again. Only the newly evidenced 30-minute remainder is added.
3. **A sequence of shocks is replayed in order.** Apply the Wednesday loss, update the remaining state, then apply the new duration evidence. Do not evaluate each shock against the original untouched snapshot or add their effects twice.
4. **Consent is independent of capacity arithmetic.** A free Friday window makes a move possible, not authorised.
5. **Recovery is not spare capacity.** The daily capacities already exclude essential recovery. If the learner's sustainable ceiling falls after repeated overloaded days, future capacity must be recalculated from that evidence; the Scheduler must not borrow from recovery to make the arithmetic look feasible.

**Rule confirmed:** evaluate complete plans by replaying ordered, explicitly named changes against a single evolving state. Preserve completed work, update only affected facts, and recalculate all remaining obligations and capacity before making the next decision.

## Trial 9 — why pairwise preference must not become a hidden tournament

Consider three feasible allocations with the same hard-constraint status:

- Plan A preserves a unique deadline opportunity better than B, but sacrifices more protected recovery.
- Plan B preserves more recovery than C, but incurs more source-defined learning delay.
- Plan C preserves the learning window better than A, but has less deadline slack.

If the Scheduler uses ad-hoc pairwise rules, it can produce a cycle: A beats B on deadline outcome, B beats C on recovery, and C beats A on learning outcome. A sequential tournament would then depend on comparison order, not on the plans' merits.

The correct result is **not** to invent a hidden tie-break weight or let iteration order decide. First reject hard-constraint violations. Then compare all remaining plans on the same set of material, evidence-backed dimensions. A plan dominates another only if it is no worse on every comparable material dimension and better on at least one, without concealing an incomparable learner-valued loss. In the example, all three may remain on the Pareto frontier. Apply a standing learner preference only if it actually resolves the dimensions in conflict; otherwise present the small set of materially distinct alternatives and ask.

This is not indecision: the inputs genuinely do not establish one best plan. The Scheduler's job is to remove dominated choices and make the remaining consequences legible, not manufacture certainty.

**Rule confirmed:** comparison must be global and order-independent. Never implement pairwise winner-takes-all selection over a non-transitive set of unlike outcomes.

## Trial 10 — gross free time is not sustainable work capacity

A learner has 150 minutes of nominally free evening time across three days. However, 30 minutes each day are protected for meals, rest and transition, and the learner's current sustainable work ceiling is 40 minutes per day. The correct usable work capacity is therefore 40 minutes per day, not 50 and certainly not 150 across a single evening.

A plan requiring 120 minutes across those three days can fit at 40 minutes per day. A plan that allocates 80 minutes on day one and leaves the next two days light is not valid merely because the weekly total is the same: it exceeds the learner's supported daily ceiling. If repeated evidence shows that even 40 minutes is followed by poor recovery or repeated missed sessions, the Scheduler should lower the future envelope cautiously and explain the evidence. It must not diagnose fatigue from one missed session or increase workload automatically after a good day.

Essential recovery remains a hard boundary. A learner may voluntarily change a discretionary preference, but the Scheduler must not present sleep, meals or essential recovery as ordinary spare capacity or recommend chronic overwork to rescue a plan.

**Rule confirmed:** capacity is time that is both available and sustainably usable. Enforce daily and horizon-level limits; do not equate calendar gaps with work capacity or use unused recovery as a balancing item.

## Consolidated rules after the interacting trials

The first seven rules remain, with these additions:

8. **Replay successive disruptions against evolving state.** Each event is applied once, in order; completed work stays complete and only updated remaining effort is replanned.
9. **Keep comparison order-independent.** Use dominance/Pareto filtering across material dimensions, not pairwise tournament selection that can cycle.
10. **Use sustainable net capacity.** Gross free time is not automatically usable work time; essential recovery and evidenced daily workload ceilings constrain allocation.

These cases strengthen the candidate model but do not close design review. In particular, the sustainable-capacity update rule still needs reconciliation with the existing boom/bust and workload-adaptation scenarios, and the Pareto comparison must be checked against the older daily-menu policy so that neither layer silently reintroduces a total priority order.


## Trial 11 — useful whole-day modelling without micromanagement

The purpose of the time model is to identify when the learner can realistically act, not to create a diary entry for every five-minute transition. Consider this illustrative weekday:

| Broad period | Activity | Planning treatment |
|---|---|---|
| 06:45–07:40 | Wake, prepare and breakfast | Essential routine |
| 07:40–08:40 | Travel and arrival | Unavailable for ordinary work |
| 08:40–15:20 | School day | One fixed unavailable block; expand only if a known free period materially matters |
| 15:20–16:35 | Travel home, snack and decompression | Protected transition / recovery |
| 16:35–17:20 | Active window | 45 minutes potentially suitable for work |
| 17:20–18:40 | Personal time, dinner and family | Protected / committed |
| 18:40–19:10 | Household responsibility | Firm commitment |
| 19:10–19:55 | Active window | 45 minutes potentially suitable for work |
| 19:55–20:10 | Break | Recovery |
| 20:10–20:40 | Active window | 30 minutes potentially suitable for work |
| 20:40–22:15 | Recreation and wind-down | Learner-valued time / sleep preparation |
| 22:15–06:45 | Sleep | Essential recovery |

The table covers the whole day at a practical resolution. It deliberately does not split the school block into individual lessons or create separate records for every transition. The three active windows total 120 minutes of potential work opportunity; they do **not** imply that all 120 minutes must be filled.

Now suppose the learner has 45 minutes of homework due tomorrow, 30 minutes of assessment preparation, 15 minutes of source-due retrieval, and a flexible 30-minute personal project. The Scheduler compares the combined demand against the three active windows, preserving meaningful continuity and the learner's preference for recreation and recovery. It may allocate all four items if that is sustainable and genuinely preferred, or leave the project unallocated if retaining margin is better. It must show what remains outstanding without treating every open minute as an obligation.

If school overruns and the journey home shifts the first active window, the Scheduler updates that window and reruns the affected allocation. It does not need to reconstruct every lesson transition. The change matters because it reduces or shifts a real opportunity for work.

**What this trial establishes:** whole-life awareness and coarse representation are compatible. The model should capture the constraints that affect decisions, not every detail that can be observed. Active windows are the focus of allocation; periods with no meaningful scheduling decision remain background context.


## Trial 12 — a substantial mixed workload across a full week

A whole-life Scheduler must handle more than one or two evening tasks. This trial gives it a realistic planning problem with multiple subjects, different deadline distances, recurring learning actions, a longer-term project and variable capacity across the week. The figures are illustrative inputs for testing the logic, not universal student capacity recommendations.

### Available active-window capacity

School and other fixed commitments are represented as broad unavailable blocks. Only the meaningful active windows are listed here; the Scheduler does not need to model every lesson or transition to allocate the workload.

| Day | Sustainable active-window capacity |
|---|---:|
| Monday | 150 min |
| Tuesday | 120 min |
| Wednesday | 150 min |
| Thursday | 120 min |
| Friday | 150 min |
| Saturday | 240 min |
| Sunday | 180 min |
| **Total** | **1,110 min** |

This is the supported capacity after fixed commitments, recovery and the learner's stated limits—not gross free calendar time. It is an upper bound, not a target to fill.

### Workload presented to the Scheduler

| Obligation | Remaining effort | Boundary / meaning |
|---|---:|---|
| Biology homework | 90 min | Due Tuesday; meaningful continuous work |
| Chemistry problem set | 120 min | Due Wednesday |
| Maths homework | 60 min | Due Thursday |
| English essay | 180 min | Due Friday; can be completed in meaningful sections |
| Personal project | 150 min | Learner-endorsed goal, due next Sunday |
| Assessment preparation | 225 min | Five meaningful 45-minute sessions before Monday's assessment |
| Source-due retrieval | 90 min | Six 15-minute actions on their source-defined due days |
| **Total demand** | **915 min** | |

The Scheduler must preserve the distinct semantics: assignment deadlines are external, the project is a flexible learner goal, assessment preparation has a meaningful session size, and retrieval timing comes from its source rather than a generic Scheduler urgency score.

### One feasible baseline allocation

| Day | Allocation | Total |
|---|---|---:|
| Monday | Biology homework 90; assessment preparation 45; retrieval 15 | 150 |
| Tuesday | Chemistry problem set 120 | 120 |
| Wednesday | Maths homework 60; assessment preparation 45; retrieval 15; project 30 | 150 |
| Thursday | English essay 60; assessment preparation 45; retrieval 15 | 120 |
| Friday | English essay 120; retrieval 15 | 135 |
| Saturday | Project 120; assessment preparation 45; retrieval 15 | 180 |
| Sunday | Assessment preparation 45; retrieval 15 | 60 |
| **Total** | **All 915 minutes allocated** | **915** |

The baseline satisfies each stated boundary and leaves 195 minutes of supported capacity uncommitted across the week. It does not force that margin into extra work. The Scheduler should preserve it unless another worthwhile obligation, a learner preference or new evidence gives a reason to use it.

This is a feasible candidate, not automatically the uniquely best plan. For example, the learner may prefer to distribute the project more evenly, or retain more weekend freedom. The comparison must examine the complete week and the learner's endorsed goals, not simply fill the earliest available window or rank every item by due date.

### Saturday disruption

Suppose Saturday loses 90 minutes unexpectedly. The baseline had 60 minutes of Saturday margin, so 30 minutes of its planned work no longer fit. Recalculate the actual state:

- preserve work already completed and the remaining 180-minute project/assessment/retrieval commitments accurately;
- remove the 90 minutes of Saturday capacity actually lost;
- keep the project, assessment and retrieval obligations distinct;
- move 30 minutes of flexible project work to Sunday's remaining suitable capacity; the assessment and source-due retrieval remain on their required days;
- do not count the same displaced work twice or assume that the original Saturday allocation still exists.

The plan can recover because Sunday has 120 minutes of capacity left after its original 60-minute allocation, enough to absorb the displaced 30 minutes. If a later disruption consumes that recovery opportunity too, the Scheduler must expose the new conflict rather than silently overloading the learner or erasing the project.

### What this trial establishes

The unit of reasoning is the **whole mixed workload across the planning horizon**. The Scheduler first understands all obligations and their source-specific meanings, then compares total demand with sustainable capacity and deadline-compatible opportunities. It allocates across school days and weekends, retains margin, and tests whether displaced work has a credible recovery path.

A small daily list is only the learner-facing projection of that larger decision. It is not the scope of the underlying planning problem.


## Trial 13 — compare two complete allocations for the same 915-minute week

Trial 12 established that the full mixed workload fits. This final comparison tests whether the Scheduler can distinguish two feasible allocations without pretending that one is universally best.

Use exactly the same capacities, obligations, external deadlines, assessment sessions and source-due retrieval days as Trial 12. Only the placement of the 150-minute personal project changes.

### Candidate A — make 30 minutes of project progress on Wednesday

| Day | Allocation | Total |
|---|---|---:|
| Monday | Biology 90; assessment 45; retrieval 15 | 150 |
| Tuesday | Chemistry 120 | 120 |
| Wednesday | Maths 60; assessment 45; retrieval 15; project 30 | 150 |
| Thursday | English 60; assessment 45; retrieval 15 | 120 |
| Friday | English 120; retrieval 15 | 135 |
| Saturday | Project 120; assessment 45; retrieval 15 | 180 |
| Sunday | Assessment 45; retrieval 15 | 60 |
| **Total** | **915 minutes** | **915** |

### Candidate B — preserve Wednesday capacity and complete the project on Saturday

| Day | Allocation | Total |
|---|---|---:|
| Monday | Biology 90; assessment 45; retrieval 15 | 150 |
| Tuesday | Chemistry 120 | 120 |
| Wednesday | Maths 60; assessment 45; retrieval 15 | 120 |
| Thursday | English 60; assessment 45; retrieval 15 | 120 |
| Friday | English 120; retrieval 15 | 135 |
| Saturday | Project 150; assessment 45; retrieval 15 | 210 |
| Sunday | Assessment 45; retrieval 15 | 60 |
| **Total** | **915 minutes** | **915** |

Both candidates:
- complete every external homework deadline;
- complete all five meaningful assessment sessions before Monday;
- perform all six source-due retrieval actions on the same days;
- complete the same 150-minute project by Sunday;
- allocate 915 minutes from 1,110 minutes of sustainable capacity, leaving 195 minutes unallocated.

### What differs

Candidate A completes 30 minutes of the project earlier. It uses Wednesday's remaining 30 minutes and reduces Saturday's planned load by the same amount.

Candidate B keeps those 30 Wednesday minutes free, but carries the full project into Saturday. It therefore has a 210-minute Saturday load rather than 180 minutes.

Neither plan dominates in the undisturbed week:
- A makes earlier project progress and leaves more Saturday capacity.
- B preserves more Wednesday free time.
- Total workload, deadlines and total unallocated capacity are identical.

### Ordered shock after Wednesday's project work

Assume Candidate A's 30-minute Wednesday project piece is actually completed. Then Saturday loses 90 minutes of capacity.

- **Candidate A:** Saturday capacity falls from 240 to 150 minutes against 180 planned. Move 30 minutes of the remaining project to Sunday's 120-minute free capacity. Sunday becomes 90 minutes of work (assessment 45 + retrieval 15 + project 30), leaving 90 minutes.
- **Candidate B:** Saturday capacity falls from 240 to 150 minutes against 210 planned. Move 60 minutes of project work to Sunday. Sunday becomes 120 minutes of work (assessment 45 + retrieval 15 + project 60), leaving 60 minutes.

Both recover without missing the project target. Candidate A preserves an additional 30 minutes of Sunday flexibility because the earlier project progress reduced the work exposed to the Saturday disruption.

This resilience advantage is conditional on the Wednesday work having been completed. If the disruption happens before that session, the 30 minutes are not complete and must remain outstanding. The Scheduler must never treat a planned allocation as completed evidence.

### Decision

Under the learner's standing preference for sustainable early progress and future optionality, Candidate A is the stronger default: it creates a concrete recovery advantage without sacrificing a deadline or essential recovery. Candidate B remains a valid alternative if the learner values keeping Wednesday free more than reducing Saturday/Sunday load.

The system should explain that exact trade-off and accept the learner's choice. It must not call A universally optimal or convert the preference into a hidden numeric bonus.

**Rule confirmed:** compare complete allocations under the same workload and stress sequence. Early progress is valuable when it changes the future state in a measurable way; the value depends on actual completion and the timing of later disruption. A real learner preference can resolve the remaining trade-off, but does not erase the alternative's legitimate advantage.
