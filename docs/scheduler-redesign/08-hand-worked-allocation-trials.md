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
