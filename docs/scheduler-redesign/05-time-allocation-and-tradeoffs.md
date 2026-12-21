# Stage 2 — Time allocation and trade-offs

Status: **working policy investigation; not approved for implementation**  
Depends on: [Stage 1 reality model](./04-reality-and-objective-model.md)  
Purpose: derive how the Scheduler should decide what receives time, what can move, what may be sacrificed, and how displaced work can be recovered. This is a decision model, not a universal ranking of human activities.

## 1. The actual decision

The Scheduler is not choosing which task has the largest abstract priority number. It is choosing between **competing uses of finite time**, each with different consequences now and later.

The useful question is:

> If this block of time is given to option A rather than option B, what is gained, what is lost, how reversible is that loss, and what future opportunity remains to recover it?

This question must be asked at the level of a meaningful next piece of work, not only at the level of the entire assignment or goal. A 15-minute action may protect a deadline, establish an estimate, preserve a learning opportunity or make useful progress without completing the whole obligation.

The Scheduler must compare:
- consequences of delay;
- how soon a real opportunity disappears;
- whether progress compounds or can be recovered;
- how much work remains and how much future capacity exists;
- the learner's stated goals and preferences;
- the firmness of existing reservations;
- the marginal benefit of another work block;
- the cost of displacing rest, recreation or another valued activity;
- uncertainty in every important estimate.

It must not pretend that unlike values can always be converted into one objective number.

## 2. First principle: establish what is possible before choosing what is best

A plan must pass through these questions in order:

1. **Is the time real?** Use confirmed availability, after fixed events and existing commitments. Unknown time is not capacity.
2. **Is the activity possible there?** Check prerequisites, required continuity, tools, location, other people and permitted time windows.
3. **Would delay cause a concrete loss?** Check external deadlines, expiring opportunities and source-owned learning urgency.
4. **Does the total workload fit the remaining horizon?** Add all relevant demand before each deadline; do not let several tasks each claim the same future hour.
5. **What are the meaningful alternatives?** Include moving work, reducing scope, doing a smaller first piece, negotiating a deadline, moving a reservation or accepting a stated consequence.
6. **Which alternative is most defensible?** Compare consequences and learner-valued goals, preserve incomparable choices, and explain the trade-off.
7. **How will the displaced work be handled?** Name a credible recovery opportunity or state honestly that none is known.

A mathematically attractive allocation that violates a fixed event, assumes unknown availability or double-counts capacity is not a valid candidate.

## 3. A common language for the cost of delay

Every outstanding item should be assessed for what happens if its next useful action is delayed from the current opportunity to a named later opportunity.

Use these categories as descriptions of consequences, not as a fixed priority ranking.

### 3.1 Loss of a unique opportunity

The opportunity disappears if it is not used now.

Examples:
- a meeting with another person at an agreed time;
- a live event;
- an appointment;
- a submission window that closes.

If the opportunity is genuinely unique, moving the work to tomorrow is not a recovery plan. It is accepting that the opportunity will be missed.

### 3.2 External deadline risk

The work must be completed by an externally imposed date/time. The Scheduler must assess the remaining effort against all realistic capacity before that deadline.

For deadline (d):

```
remaining_demand(d) =
    sum of remaining effort for all work due by d

usable_capacity(d) =
    confirmed usable time before d
    - time already committed to other required work
    - justified uncertainty reserve

slack(d) = usable_capacity(d) - remaining_demand(d)
```

Interpretation:
- positive slack: the known work appears to fit, subject to estimate uncertainty;
- near-zero slack: the plan is fragile and has little room for delay or overruns;
- negative slack: the known workload does not fit without changing scope, capacity or the deadline;
- unknown demand or availability: feasibility is uncertain, not safe.

The reserve must be counted exactly once. A task with a deadline tomorrow does not automatically outrank everything else if a realistic later slot exists before the deadline. Conversely, a calendar date several days away does not make a task safe if there is no usable capacity left before it.

### 3.3 Source-defined learning urgency

Some learning opportunities become less effective when delayed. The relevant learning source must provide the signal and its evidence.

Examples:
- a Memory retrieval forecast indicates a useful retrieval window;
- a lesson has just been taught and timely consolidation is valuable;
- an assessment is approaching and a known gap needs attention.

Learning urgency is not a universal "must do today" flag. A valuable review can sometimes move to tomorrow. The cost depends on the source's evidence, the amount of delay, the learner's existing knowledge and the future opportunity.

The Scheduler must distinguish:
- **valuable now:** doing it now is beneficial;
- **time-sensitive:** delay has a meaningful expected cost;
- **last useful opportunity:** delay crosses a source-defined boundary or removes a realistic chance to act;
- **recoverable:** it can move, but the delay may add backlog or reduce benefit.

These are materially different states.

### 3.4 Accumulating workload or pace deficit

A task or goal may be recoverable today but become harder to complete if repeatedly deferred.

Examples:
- a weekly reading target;
- a multi-week project;
- a set of lessons needing consolidation;
- an essay with several milestones.

The Scheduler should calculate whether the remaining target can still be met at a realistic future pace. A single missed allocation is not automatically a crisis. Repeated misses can create a genuine capacity problem.

For a measurable goal:

```
required_future_pace =
    remaining_goal_units
    / remaining_eligible_opportunities
```

This is a planning diagnostic, not a demand that every day contribute equally. The Scheduler must account for opportunity sizes, other deadlines, uncertainty and diminishing returns. If the required pace rises beyond realistic capacity, it should explain the shortfall early and offer scope, deadline or allocation changes.

### 3.5 No material cost of delay established

Some work can be moved without a known near-term penalty. It can still be worthwhile because it serves a learner-endorsed goal, builds skill or creates future freedom.

The absence of urgency does not mean the work has no value. It means the Scheduler must not manufacture urgency to force a choice.

## 4. Recoverability is part of the decision, not an afterthought

When comparing two uses of time, the Scheduler must ask whether the displaced work can be completed later.

A later opportunity is only a credible recovery opportunity if:
- it actually exists in the learner's declared or reliably inferred availability;
- it is long enough and suitable for the work;
- the work will still be useful or valid then;
- it is not already needed by another obligation;
- the estimate leaves a reasonable margin;
- the learner has not already rejected or reserved that time for something firmer.

A vague statement such as "do it tomorrow" is not enough. Name the date/window, remaining effort and competing demand. If those facts are unknown, label recovery as uncertain.

The Scheduler should preserve the origin of displaced work. If today's consolidation is moved to tomorrow, tomorrow's plan should know that this is carried work and why it exists. It must not silently create a second independent obligation.

## 5. The key distinction: compoundable work versus expiring opportunity

### Compoundable work

Progress can usually be spread across multiple opportunities. Moving one block does not erase previous progress.

Examples:
- reading a book;
- learning programming;
- drafting an essay;
- progressing a personal project;
- consolidating material where the learning source indicates that a short delay remains acceptable.

For compoundable work, a decision may reasonably be:
- move today's allocation;
- preserve the goal and its target;
- recalculate the remaining pace;
- use a later opportunity if the total remains feasible;
- increase future allocation only when the resulting workload remains realistic.

Repeated deferral still has a cost: future work may become compressed, the goal may fall behind pace, or learning quality may decline.

### Expiring opportunity

The opportunity is tied to a specific time and cannot be recreated in an equivalent form.

Examples:
- attending a scheduled meeting;
- joining a live session;
- submitting before a closing time;
- taking an appointment.

These should be represented as fixed events or time-bound obligations. They are not interchangeable with compoundable progress.

### Mixed case: lesson consolidation

Lesson consolidation is valuable, but not automatically absolute. The Scheduler should use the learning source's evidence to estimate the cost of delay.

If the learner has 45 minutes of consolidation and a more consequential obligation competes for the same time:
- the consolidation may be moved if a suitable later opportunity exists and the expected learning cost is acceptable;
- the displaced 45 minutes must appear in the later workload;
- repeated deferral may increase learning debt or change the urgency signal;
- if the source indicates that today's opportunity is the last useful one, that evidence changes the decision.

The Scheduler must neither force every review today nor treat all reviews as freely movable.

## 6. A decision procedure without a fake universal score

The following procedure is the current candidate. It deliberately uses ordered tests and partial comparisons rather than adding urgency, importance, learning value, preference and wellbeing into an arbitrary weighted sum.

For each candidate use of time, construct a decision record:

```
DECISION_RECORD:
    activity and source
    goal / obligation served
    next meaningful work piece
    effort estimate and uncertainty
    feasible time windows
    external deadline and learner target date
    cost-of-delay category
    evidence for that cost
    later recovery opportunities
    learner-declared value and preference
    reservation firmness affected
    expected progress from this piece
    competing uses of the same time
    displaced work and its consequence
```

Then:

```
COMPARE_ALLOCATION(option_A, option_B, context):

    1. Reject any option that violates a hard time constraint.

    2. Identify any unique opportunity that disappears if not used.
       Do not call a missed unique opportunity recoverable.

    3. Check cumulative deadline feasibility for every affected deadline.
       If one option makes a deadline infeasible and the other does not,
       expose that concrete difference.

    4. Compare source-defined learning loss and other time-sensitive costs.
       Do not convert unlike source signals into arbitrary points.

    5. Compare future feasibility and pace:
       how much work remains, what opportunities remain,
       and whether the displaced work can still fit.

    6. Compare learner-endorsed goals and the firmness of reservations.
       A firm reservation requires stronger justification to displace
       than a soft preference, but firmness is not the same as value.

    7. Compare marginal benefit and cost of the next work piece.
       Do not assume that more work always has the same benefit.

    8. If one option is clearly better on the relevant consequences
       and does not hide a material value trade-off:
           recommend it and explain why.
       Otherwise, consult the learner's standing decision preferences:
           apply an explicit preference if it resolves this kind of trade-off
           and no stronger constraint is violated.
       If the choice is low-stakes and reversible:
           use the declared default policy, explain the choice,
           and make correction easy rather than demanding a decision.
       Ask the learner only when a material conflict remains unresolved,
       especially where a firm reservation or a high-consequence goal
       would be sacrificed. Do not repeatedly ask about a settled preference.

    9. For every displaced activity:
       name a feasible recovery opportunity, or state that recovery
       is uncertain / unavailable.

    10. Preserve the original recommendation and assumptions
        so later outcomes can test the decision.
```

This is not yet a complete allocation optimiser. It defines how a pair of competing uses should be compared. The allocation stage must extend this to several days and many interacting activities without making pairwise choices that create a globally impossible week.

**The Scheduler must not outsource routine planning decisions to the learner.** The learner's declared standing preference in this redesign is to make suitable progress early when it buys future resilience, while avoiding burnout and protecting essential recovery. Where the scenario evidence supports that preference and the candidate allocations do not conceal a material loss elsewhere, the Scheduler should select the stronger plan and explain it; it should not ask the learner to choose between two plans merely to avoid making a decision. Ask only when a genuinely material value conflict remains unresolved or new information is needed. This keeps the learner in control without making them perform the Scheduler's work.

## 7. Reservation firmness and negotiation

A reservation expresses how strongly the learner wants time protected. It is not an absolute statement that no other activity can ever use it.

Proposed meanings:

| Firmness | Meaning | What displacement requires |
|---|---|---|
| Hard | The learner says this time must not be moved through ordinary planning. | Explicit learner action or a separately defined exceptional safety/feasibility condition. |
| Firm | Strong preference; preserve by default. | A concrete, explained trade-off and a credible alternative/recovery proposal. |
| Soft | Preferred use of time, but open to rearrangement. | Explain the change when it materially affects the learner's plan. |
| Aspirational | Desired allocation, not yet backed by available time. | Show the shortfall; do not pretend the time has been reserved. |

Examples:
- A fixed meeting is not merely a hard reservation; it is a fixed event.
- A personal project block may be firm and negotiable.
- A reading target may be a goal with a flexible weekly allocation.
- A learner's wish to have some recreation may be a soft reservation, not an instruction to discard it whenever homework exists.

If the learner says "do not suggest moving this again", record that feedback and stop repeating the same negotiation without new material evidence. Respecting the learner's decision does not mean hiding the remaining consequence.

## 8. Rest, recovery and demanding weeks

The Scheduler must be pragmatic. It should not automatically protect every leisure reservation as if it were an immovable event, and it should not treat every free hour as productive capacity.

Use three different categories:

1. **Essential recovery:** sleep and other recovery needed to remain safe and function. This is a constraint, not a routine source of spare time.
2. **Discretionary rest and recreation:** valuable time that can sometimes be moved or shortened by agreement, especially during a temporary demanding period.
3. **Breaks and transitions:** time between or within sessions that may improve the usefulness of work and prevent one activity from running indefinitely.

A demanding week may justify:
- moving a personal-project block;
- reducing optional recreation temporarily;
- doing an additional bounded work session;
- using a naturally available short interval;
- completing work earlier to free later days.

It does not justify building a plan that depends on repeatedly sacrificing sleep or essential recovery. The Scheduler should also consider cumulative load: a one-off heavier day and a repeated pattern of excessive demands are not equivalent.

The correct question is not "work or rest?" in the abstract. It is:
- what is the actual work consequence of resting now;
- what is the recovery consequence of working now;
- is the extra work likely to produce useful progress;
- can the work move to a later opportunity;
- is this a temporary adjustment or a pattern that makes the plan unsustainable?

A generic "you should relax" message must not veto a credible urgent workload. Equally, ambition must not be used to rationalise a schedule that has no sustainable recovery.

## 9. Marginal value, diminishing returns and finishing early

The value of another work block depends on what it achieves and what it displaces.

The first 20 minutes on an overdue assignment may remove a major risk. A further 20 minutes may make meaningful progress. A fifth consecutive block may produce less useful work if concentration and quality have declined. This is a possibility to estimate and learn from, not a universal fixed curve.

For each additional work piece, consider:

- expected progress or risk reduction;
- whether it unlocks later work;
- whether it protects a target or deadline;
- whether it is likely to be productive in the current context;
- fatigue and diminishing returns;
- setup and switching cost;
- the value of the time it displaces.

If the learner is ahead of pace on a long-horizon goal, the Scheduler should not artificially stop useful progress merely because today's nominal target is complete. Additional progress may:
- create more future free time;
- build skill or fluency;
- create margin against later disruptions;
- reduce the required future pace.

However, it should not automatically fill every remaining minute. Continue while the marginal benefit is worthwhile relative to recovery and other goals. The Scheduler should recognise when the learner has made useful progress and allow the resulting future freedom to remain real.

## 10. Artificial target dates and external deadlines

An external deadline and a learner's earlier target are separate facts.

The target-date policy should:
- preserve the true external deadline;
- allow an earlier target to create a planning margin;
- treat missing the target as a reason to reassess, not as an official failure;
- recalculate the remaining workload and future capacity;
- avoid repeatedly moving the target forward merely to make the plan look feasible.

A useful default to test is to aim to finish at least two days before the external deadline, with about a week of margin preferred when the workload and available time make it realistic. The learner can change this margin by task or context. It is a planning preference, not a new externally imposed deadline.

The Scheduler should not reserve all work until the target date. If useful capacity exists earlier and starting sooner reduces future pressure, early progress may be the better allocation.

The reason is not merely to make the target date look safer. **Early completion creates future optionality.** Once an important obligation is genuinely complete, later capacity can absorb an interruption, an underestimated task or a new responsibility—or remain free for the learner. When two allocations are otherwise defensible, prefer the one that creates this protection if its early work has worthwhile marginal value and does not displace a more time-sensitive opportunity, a stronger learner-valued commitment or essential recovery. Do not fill the margin automatically. Assess a plan under plausible disruption as well as under its expected, uninterrupted week; a plan that only works when every estimate and appointment behaves perfectly is fragile, not robust.

## 11. Worked decision cases

These cases reconstruct the expected reasoning. They are not yet the final scenario suite; the allocation stage will add multi-day arithmetic and interacting commitments.

### Case A — valuable consolidation competes with a more consequential task

**State:** 45 minutes of lesson consolidation are useful today. A school assignment also needs 45 minutes and has a deadline tomorrow. A confirmed 50-minute window exists tomorrow, with no competing obligation currently using it. The learning source indicates that moving consolidation by one day is acceptable.

**Decision:** do the assignment today; move consolidation to the named window tomorrow, provided the window remains available.

**Reason:** the assignment has a more immediate external consequence. Consolidation is valuable but has a safe recovery opportunity. The 45 minutes are carried forward, not erased.

**Change the facts:** if tomorrow's window disappears or the learning source says today's retrieval is the last useful opportunity, reassess. The answer is not hard-coded to "homework always wins".

### Case B — a fixed meeting competes with compoundable reading

**State:** a meeting occurs at a fixed time. The learner also planned 30 minutes of reading during that interval. The reading target is weekly and has several later opportunities.

**Decision:** attend the meeting; move reading to a suitable later opportunity.

**Reason:** the meeting opportunity expires; reading progress is compoundable. The meeting is not a task that can simply be rescheduled by the Scheduler.

### Case C — a personal project reservation competes with urgent homework

**State:** the learner reserved 60 minutes for a personal project and marked it firm. A homework task is due tomorrow. Its remaining effort is 50 minutes, and no later suitable opportunity is currently confirmed.

**Decision:** show the conflict and recommend moving or shortening the project reservation if the deadline risk is confirmed. Offer a specific alternative project window if one exists.

**Reason:** the homework's only known opportunity is at risk. The firm project reservation matters, so it must not disappear silently. If the learner rejects the change, record the choice and show the consequence without nagging.

### Case D — lesson consolidation is repeatedly displaced

**State:** consolidation was moved twice because of other work. The learning source now indicates a stronger retrieval need, and the next day is already crowded.

**Decision:** raise the consequence of another deferral using the source evidence and show the resulting learning backlog. Compare a shorter consolidation piece today against the competing task rather than assuming all 45 minutes must fit.

**Reason:** a previously recoverable delay can become costly when repeated. The algorithm must respond to the trend and current evidence, not overreact to the first missed review.

### Case E — reading goal is ahead of pace

**State:** the learner has a weekly reading target and has completed it early. They have time and want to continue reading. Other work is not at risk, and the learner is not reporting excessive fatigue.

**Decision:** allow further reading if its marginal value remains worthwhile. Update progress and reduce the amount of reading that must be allocated later in the week.

**Reason:** finishing a target early can create future freedom. The Scheduler should not throttle progress to preserve an arbitrary daily quota.

### Case F — demanding week and discretionary time

**State:** several genuine deadlines converge. A discretionary leisure reservation and a personal project block are both movable; essential recovery remains protected. The learner has said they are willing to work somewhat more this week.

**Decision:** present a temporary reallocation proposal, including the work gained, the leisure/project time displaced and when the displaced activity could return. Do not make the change silently.

**Reason:** productivity and wellbeing both matter. The Scheduler should negotiate a bounded adjustment rather than either forbid extra work or consume every non-work interval.

### Case G — task completes much faster than expected

**State:** a task estimated at 40 minutes is completed in 22 minutes. The learner confirms completion. There are 18 minutes left in the allocated window.

**Decision:** update actual duration and completion evidence. Reconsider the remaining 18 minutes against the current workload. Offer a useful next piece if it fits; also allow the learner to stop or use the time freely.

**Reason:** actual time releases capacity, but the spare interval is not automatically a command to work. One observation is not enough to permanently change the task's estimate.

### Case H — artificial target missed, official deadline safe

**State:** an assignment's learner target was seven days before its official deadline. The target passes, but there is still enough confirmed capacity to finish before the official deadline.

**Decision:** mark the learner target as missed, recalculate the remaining plan and explain the reduced margin. Do not report the official deadline as missed.

**Reason:** the early target is a planning aid, not an external obligation. It should create useful pressure without falsifying the state of the assignment.

### Case I — apparent spare time is not a continuous opportunity

**State:** the learner has two separate 15-minute windows. A task needs 25 minutes of uninterrupted work; a retrieval activity needs 10 minutes.

**Decision:** place the retrieval in one window. Do not claim the task fits into the combined 30 minutes unless the task can be meaningfully paused and resumed.

**Reason:** daily minute totals do not prove clock-time feasibility.

## 12. What this stage establishes — and what remains open

This stage establishes a candidate comparison method:
- hard time constraints and feasibility first;
- consequence of delay rather than calendar distance alone;
- source-defined learning urgency;
- cumulative workload and future pace;
- explicit recoverability;
- learner-endorsed goals and reservation firmness;
- marginal value and the cost of displacement;
- visible alternatives when values are incomparable;
- recovery plans for displaced work;
- preservation of essential recovery without treating all leisure as immovable.

It does **not** yet establish:
- a complete multi-day allocation algorithm;
- the exact mathematical objective for choosing among many simultaneous allocations;
- the correct uncertainty reserve;
- the best method for balancing several incomparable goals across a week;
- the final rule for session lengths, breaks and switching costs;
- the adaptation policy for effort estimates and focus preferences.

Those questions require the allocation engine and evidence model. Do not resolve them by adding arbitrary weights to this document.

## 13. Exit conditions

- [ ] Each activity can be compared by its consequence of delay and recovery path.
- [ ] External deadlines, target dates and source-defined learning urgency remain distinct.
- [ ] Compoundable progress and expiring opportunities produce different decisions.
- [ ] A moved allocation remains visible and is assigned a credible recovery opportunity or explicit uncertainty.
- [ ] Firmness affects negotiation without being confused with value.
- [ ] Rest and discretionary time can be negotiated without sacrificing essential recovery.
- [ ] Additional work is assessed by marginal value, not by an assumption that every free minute must be filled.
- [ ] A learner can reject a recommendation without losing the underlying facts or receiving repetitive pressure.
- [ ] Multi-day allocation can apply these comparisons without creating globally impossible plans.

The next stage must turn this decision logic into a mathematical allocation procedure across days and real clock-time windows. It must be tested against the cases above before implementation is considered.
