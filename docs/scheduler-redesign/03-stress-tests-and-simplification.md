# Stage 6 — Stress-testing and simplifying the planner

Status: **design review; proposed corrections, not approved for implementation**  
Purpose: test the rolling planner against ordinary student situations, expose bad decisions, and remove rules that do not earn their complexity.

## 1. The first flaw found: a priority checklist is not yet an algorithm

The previous proposal listed sensible considerations — deadlines, learning urgency, importance, value, fit and switching cost — but did not say exactly how they interact. That leaves room for arbitrary judgement or an opaque weighted score.

A planner cannot be defended merely because it considers all the right words. It must make repeatable decisions in concrete cases and explain them.

### Proposed simplification

Do not begin with a weighted sum of every attribute or force all ordinary work into a single order. Use the canonical protected-set and daily-choice procedure specified in Section 11 of the rolling planner.

**Pass 1 — What must be protected from delay?**

- Check each deadline against cumulative remaining work and cumulative usable capacity; do not assess tasks as if they each own the same future free time.
- **Critical to act now:** missing this opportunity closes the last realistic chance before a hard deadline, or crosses a material learning-risk threshold explicitly supplied by the owning learning policy.
- **Time-sensitive:** a genuine deadline or learning trigger exists, but another realistic opportunity remains.
- **Flexible:** waiting for another opportunity does not currently create material risk.
- **Uncertain:** this is an evidence flag, not a low-priority category. Unknown effort or availability means the Scheduler cannot declare the work safe; consider a scoping action.

A source label such as "due now" does not automatically mean critical. The source policy must establish what delay would materially change.

**Pass 2 — What worthwhile choices should today's menu contain?**

Protect responsibilities with a supported deadline or learning-risk boundary, then offer a varied set of feasible ordinary work options. Compare candidates across cost-of-delay categories, supported consequences, learner-declared importance and required/optional status. Use dominance only when one candidate is no worse on every relevant comparable dimension and meaningfully better on at least one. A critical action must not quietly disappear, but it does not automatically dictate the order of every other task. For safe, ordinary work, uncertainty about the learner's immediate preference is a reason to offer a choice, not invent a winner. Repeated deferral, persistent learning decline or growing backlog can justify a bounded contextual intervention, but do not create an automatic urgency override.

Check whether uncertain or missing inputs could reverse the result. If they could, ask for the one useful correction or show the trade-off; if they could not, proceed while exposing the uncertainty. Do not invent a shared score across unlike evidence. The explanation should state the decisive facts, not claim false mathematical certainty.

The full sequence also defines work-piece selection, capacity, placement, persistence and replanning. This stress-test document tests that sequence; it does not define a competing algorithm.

## 2. Scenario tests

These are hand-worked acceptance scenarios. The point is not to claim one universal answer where information is missing; it is to define what a responsible planner must notice and how it should respond.

### Scenario A — Two homework tasks due tomorrow, one unknown

Available time: 20 minutes.

- Biology worksheet: learner estimates 15 minutes.
- Chemistry homework: due tomorrow, effort unknown.

**Bad behaviour:** schedule Biology automatically because it has a known duration, while hiding Chemistry because it cannot be estimated.

**Required behaviour:** today's list includes both. Offer Biology as a 15-minute work option and a short Chemistry scoping option if its size could change what must be done tonight. Explain that Chemistry remains an unresolved deadline risk; let the learner choose between feasible options without implying the unknown task is safe or that Biology must be first.

**Lesson:** known effort must not make unknown work disappear. Uncertainty sometimes deserves an information-gathering option in today's menu before a normal work session.

### Scenario B — Small task due tomorrow versus major assessment next week

Available time: 40 minutes.

- Bring a signed form tomorrow: 2 minutes, important consequence if missed.
- Prepare for a major Biology assessment next week: substantial work, high importance.
- Memory retrieval due today, but its source policy does not say that missing this particular opportunity crosses a material retention-risk threshold. The learner rates the form as more important than this review on the same importance scale.

**Bad behaviour:** choose only by nearest due date, or always choose the longest/highest-importance task.

**Required behaviour:** include the form as a quick win because it is consequential and cheap to clear. Also offer a meaningful Biology preparation option and the relevant Memory action if it is due. Suggest the form as a low-friction start, but do not force the sequence; make sure the larger assessment preparation remains visible rather than being displaced by a stream of tiny tasks.

**Lesson:** consequence, effort and opportunity matter together. A tiny urgent task can be cleared without allowing a stream of tiny tasks to monopolise the day.

### Scenario C — Essay due Friday, learner has one hour today

The essay needs planning, research and drafting. Total remaining effort is uncertain.

**Bad behaviour:** schedule "write essay — 60 minutes" and imply that the assignment is handled.

**Required behaviour:** offer a bounded first piece (argument plan, one section or scoping) as a choice with its effort uncertainty visible. If the assignment is unclear, offer scoping. Consider future windows before Friday and protect a realistic opportunity if the essay is at risk.

**Lesson:** schedule the next useful piece, but judge deadline risk against the whole remaining obligation.

### Scenario D — A Memory review competes with homework

Available time: 20 minutes.

- Homework due in three days, plenty of later capacity.
- Memory review is due now; its retrieval history indicates that delaying is undesirable.

**Bad behaviour:** homework always wins because it has a calendar deadline, or Memory always wins because its due flag is set.

**Required behaviour:** Memory belongs in the protected set if its source policy establishes that this opportunity matters. Keep the homework on today's list or a named later opportunity according to its deadline. The learner may choose another action only if doing so does not silently consume the remaining Memory opportunity; explain the trade-off when it would.

**Lesson:** learning urgency must enter the same planning decision as deadlines, but it must be based on domain evidence, not a generic "revision priority" bonus.

### Scenario E — The learner repeatedly chooses easy tasks

Several small, low-consequence tasks are available. A difficult but important topic or assessment has been deferred repeatedly.

**Bad behaviour:** keep recommending easy tasks because they fit neatly into 20-minute blocks.

**Required behaviour:** repeated deferral becomes visible and may justify a direct contextual callout. Offer a small, concrete starting piece alongside other worthwhile choices. Ask whether this is deliberate prioritisation, low energy, another priority or difficulty starting; do not assert a motive. If the learner chooses otherwise, respect the choice while keeping any protected consequence visible.

**Lesson:** fit is a tie-breaker, not the main objective. A task must not become low priority merely because it is difficult.

### Scenario F — Three 20-minute sessions versus one hour

Available time: one hour. Work includes three different subjects.

**Bad behaviour:** always split into three blocks because 20 minutes is the default, or always use one hour because it avoids transitions.

**Required behaviour:** offer genuine effort profiles: quick win, meaningful 10–15-minute burst, and longer continuity-sensitive work where the task and available window support them. Account for switching cost. The learner chooses the profile; do not impose three blocks or one long block by default.

**Lesson:** 10–15 minutes is a useful short-burst option, not a universal concentration constant. Do not build a complicated attention model without evidence.

### Scenario G — A recurring "Homework focus — 20 minutes" Todo

The learner has created a recurring Todo and checks it off after working for 20 minutes, but has not linked it to a particular assignment.

**Bad behaviour:** reject the routine as architecturally impure, or mark all homework complete when the routine is checked off.

**Required behaviour:** allow the Todo and record that the routine was completed. Do not infer which homework was done. If the learner chooses to associate the session with a task, record progress there too.

**Lesson:** the user-managed workaround is valid. The system must preserve the meaning of the checkbox honestly.

### Scenario H — Learner stops after eight minutes

The learner starts a 20-minute session, makes useful progress, then chooses to stop.

**Bad behaviour:** mark the session failed, discard progress or automatically schedule another 12-minute block.

**Required behaviour:** record the actual outcome and preserve progress. The learner may stop, continue later or choose another task. The planner should not moralise or assume the reason.

**Lesson:** a time boundary is a decision point, not a compulsory minimum.

### Scenario I — Learner works for 35 minutes on a 20-minute session

The learner deliberately continues because they are in the middle of a useful task.

**Bad behaviour:** stop the timer forcibly, silently extend the planned session, or count 35 minutes as 35 minutes of productive effort.

**Required behaviour:** allow the overrun, record planned and elapsed duration separately, and ask whether the learner wants to continue or stop. Use the duration as estimate evidence only if the learner confirms it is representative.

**Lesson:** the learner controls the work. The planner provides boundaries, not coercion.

### Scenario J — No effort estimates and only 30 minutes available

Three tasks have deadlines, but none has a credible duration.

**Bad behaviour:** assign invented 10-minute estimates and generate a neat schedule.

**Required behaviour:** show the uncertainty. Choose a short scoping action for the most consequential or at-risk task, or ask the learner for a rough estimate. Do not claim that all three fit.

**Lesson:** honest uncertainty is more useful than false precision.

### Scenario K — Fixed appointment versus flexible homework

The learner has a confirmed appointment from 17:00–18:00 and homework due tomorrow.

**Bad behaviour:** treat the appointment as another task competing for priority, or schedule work over it.

**Required behaviour:** the appointment blocks that interval. The homework remains flexible and is placed in a genuinely available window.

**Lesson:** events constrain the plan; they are not work candidates.

### Scenario L — A prerequisite is incomplete

The learner must understand a foundational method before attempting a more advanced question set.

**Bad behaviour:** schedule the advanced set because it has higher marks or an earlier date, despite the learner being unable to attempt it productively.

**Required behaviour:** surface the prerequisite, schedule a useful repair/learning action, and retain the advanced work as blocked or conditionally ready. If the dependency is uncertain, let the learner override it.

**Lesson:** dependencies should prevent obviously unproductive sequencing, but must not become an elaborate graph system unless real use cases require it.

## 3. What these tests reveal

The first proposal needs these corrections:

1. **Priority needs a concrete procedure.** A list of factors is not enough. Check cumulative deadline feasibility, classify the cost of delay, then compare candidates using distinct evidence and learner values. Use partial-order dominance rather than a weighted sum; expose genuine trade-offs and apply only explicit learner preferences.
2. **Unknown effort is a planning problem, not a reason to omit work.** A bounded scoping option may be more useful than pretending the whole task has a known duration.
3. **A whole assignment and its next session are different.** Deadline risk is assessed against the whole remaining assignment; session duration is chosen for the next piece.
4. **Fit must not dominate value.** Easy, short work must not continually displace important difficult work.
5. **Routines are valid without integration.** A recurring Todo remains a supported user-managed option.
6. **The learner remains in control.** Early stops and overruns are normal outcomes, not failures.
7. **Learning evidence remains domain-owned.** The Scheduler compares the urgency signal; it does not invent a universal mastery score.
8. **The planner should prepare choices, not impose a queue.** Show today's protected responsibilities and a varied list of worthwhile actions; a suggested starting point is helpful, but ordinary feasible work can be chosen by the learner.

## 4. The canonical algorithm under test

The complete operational sequence now lives in Section 11 of the rolling planner. The stress suite tests these stages in order:

1. Take one trustworthy, versioned snapshot of the authoritative sources.
2. Reconstruct and deduplicate outstanding obligations; preserve their source meanings.
3. Derive meaningful next actions and scoping actions.
4. Establish hard constraints, real availability and a conservative workload ceiling.
5. Check cumulative remaining work against cumulative capacity before each deadline.
6. Identify the responsibilities that must be protected from quiet deferral.
7. Build a varied daily choice set with meaningful quick wins, short focused bursts and deeper work where justified.
8. Highlight a suggested start without forcing a total order for ordinary feasible work.
9. Record the menu, evidence, uncertainty and message triggers; persist any selected sessions before offering them as ready.
10. Record outcomes, preserve unfinished obligations and selectively refresh the remaining choices.

Do not implement a weighted score. If two candidates cannot responsibly be distinguished, the honest result is to show the trade-off and ask the learner, not invent a decimal.

## 5. Complexity to reject for now

The following ideas are not justified by the current requirements and should not be built yet:

- a universal productivity or concentration score;
- a complex energy prediction model;
- automatic decomposition of every assignment into many subtasks;
- a universal recurring-routine engine before ordinary recurring Todos work;
- mandatory timer use;
- an elaborate dependency graph for simple school tasks;
- dozens of independently tuned priority weights;
- a calendar optimiser that fills every free minute;
- automatic claims about mastery based on time spent;
- automatic punishment or workload increases after missed sessions.

Keep them out unless a concrete failure demonstrates that the simple model cannot handle the case.

## 6. Acceptance test for the design

Before implementation, the algorithm should pass a scenario matrix where each case specifies:
- source facts and what is unknown;
- available time and fixed events;
- outstanding work and deadlines;
- which responsibilities are protected and their boundaries;
- the daily choices offered, including effort profiles;
- the suggested start and why it is not a compulsory order;
- the expected learner choice or contextual question where relevant;
- what changes after early stop, overrun, partial completion or new evidence.

The same inputs and policy version should produce the same recommendation and explanation. A learner override may change the plan, but must not rewrite the original facts.

## 7. Current conclusion

The promising core is not a grand optimiser. It is a **shared view of outstanding work, a delay-risk check, a protected set, a useful daily choice menu, and a feedback loop that learns from the learner's selections**.

This is small enough to build and explain, but strong enough to address the major failure modes: forgotten work, deadline surprises, revision crowd-out, endless sessions, false time estimates and plans that look full but are not achievable.

It is still a proposal. The next design task is to test the delay-risk rule with actual numbers and realistic weekly availability, then decide the minimum inputs needed. Do not expand the theory before those tests reveal a real gap.


## 8. A concrete deadline-risk calculation

A per-task check can be misleading because several tasks compete for the same free time. For example, three tasks may each appear to fit before Friday, while their combined effort does not.

The simplest useful check is cumulative:

For each upcoming deadline:
1. Add the estimated remaining effort of all known work due on or before that date.
2. Add the learner's realistically usable capacity before that date, after fixed events, existing reservations and any supported daily capacity ceiling, but **before** subtracting the explicit unplanned reserve.
3. Subtract known work from that capacity to obtain the gross margin, then compare the margin with the explicit unplanned reserve and any separately evidenced estimate-error allowance.

```text
remaining_capacity_margin =
    usable_available_minutes_before_deadline
    - known_estimated_work_minutes_due_by_deadline
```

- Negative margin: the known workload does not fit. Something is already at risk.
- Margin smaller than the explicit uncertainty/buffer allowance: the plan is fragile; a modest overrun or interruption could make it fail.
- Margin above that allowance: the known workload appears feasible under the current estimates; do not fill the remaining time automatically.
- Unknown task effort or unknown availability: the result is uncertain, not safe. Do not treat missing work as zero.

Example:
- By Thursday evening, the learner has 90 usable minutes before the explicit unplanned reserve.
- Known work due by then is estimated at 75 minutes.
- The gross margin is 15 minutes, while the learner's explicit reserve is 20 minutes: the plan is fragile because the reserve cannot be protected.
- A further unestimated Chemistry task is also due Thursday. The planner must not claim the workload fits; it should surface the unknown and seek an estimate or scoping session.

This is a feasibility warning, not the whole priority formula. It does not tell us which task to do first by itself. It tells us when delay is becoming dangerous and prevents each task from being assessed as if it had exclusive access to the same free time.

Do not subtract the explicit reserve twice: daily placement budgets subtract it, while the cumulative deadline check compares gross margin against it. Do not pretend the estimates are exact. Use confirmed or learner-provided estimates with confidence labels, preserve unknowns, and show the inputs behind the warning. The first implementation can use simple minute totals; more elaborate probability models are not justified until evidence demonstrates a need.

Learning reviews may have a due point rather than a conventional assignment deadline. Their domain policy should expose the time-sensitive work or estimated effort needed for the same capacity check, without forcing all learning into homework semantics.


## 9. Worked school-week simulation

This is a deliberately concrete test of the current rules. The numbers are illustrative, not user data or claims about a universal school timetable. "Usable work capacity" below is already reduced for fixed events, normal breaks/transitions and the explicit unplanned reserve. It is the daily allocatable budget, so the cumulative margins in this simulation are net headroom; do not subtract the reserve again. These are not every minute between school and bedtime.

### Starting information

The learner has these realistic opportunities:

| Day | Available window | Usable work capacity |
|---|---|---:|
| Monday | 16:00–17:40 | 100 min |
| Tuesday | 16:30–17:20 | 50 min |
| Wednesday | 16:00–17:40 | 100 min |
| Thursday | 16:30–17:20 and 19:00–20:00 (the second interval is blocked by the confirmed Rest event) | 50 min |
| Friday | 16:00–17:40 | 100 min |
| Saturday | 10:00–11:30 | 90 min |
| Sunday | 16:00–17:00 | 60 min |

A learner-created, confirmed fixed availability event labelled **Rest** reserves Thursday 19:00–20:00. That interval is not available for study. The Scheduler does not need to understand or approve the reason; the learner has reserved it. This is an availability constraint, not a date-only Todo. The timetable is generated inside the stated windows, not by assuming the learner is available at every hour of the day.

Outstanding work:

| Work | Due | Remaining effort | Other signal |
|---|---|---:|---|
| Biology worksheet | Tuesday | 20 min | High consequence if late |
| Memory retrieval | Monday | 15 min | Domain says due now |
| Chemistry homework | Wednesday | 45 min | Important; estimate is learner-confirmed |
| Biology exam question | Wednesday | 25 min | Useful assessment practice |
| Maths problem set | Friday | 60 min | Important |
| Biology assessment preparation | Before Monday assessment | 90 min | Important; assessment is Monday morning and includes a weak topic |
| Optional wider reading | No deadline | 30 min | Learner wants to do it |

History adds a relevant warning: the weak Biology topic has been deferred on three recent planning cycles, and performance on comparable Biology questions has declined across recent attempts. This is stronger evidence than either signal alone. It does not prove why the decline happened.

### Deadline feasibility before choosing sessions

Use cumulative windows. Each row counts all usable time from Monday up to that deadline, and all known work due by then. Do **not** add the margins from different rows together: they are overlapping views of the same time.

| Deadline | Cumulative usable time | Known work due by then | Margin |
|---|---:|---:|---:|
| Tuesday | 150 min | 35 min | +115 min |
| Wednesday | 250 min | 105 min | +145 min |
| Friday | 400 min | 165 min | +235 min |
| Before Monday assessment | 550 min | 255 min | +295 min |

The workload is not currently deadline-infeasible on these estimates. That does not mean the planner should leave all work until later. It means the hard-deadline tasks do not need to monopolise Monday. The Biology trend is a separate reason to intervene now. The positive margins are also conditional on the estimates and availability being accurate.

### One reasonable rolling plan

The following are example placements inside those windows. Short gaps are left for transitions; unused capacity remains free rather than being filled automatically.

| Day | Example timetable | Why this order |
|---|---|---|
| Monday | 16:00–16:15 Memory retrieval; 16:20–16:40 Biology worksheet; 16:45–17:10 Chemistry homework; 17:15–17:35 Biology weak-topic starter | Protect the due-now retrieval and Tuesday deadline, make progress on Wednesday's homework, and interrupt the repeated Biology deferral with a small concrete start. |
| Tuesday | 16:30–16:50 finish Chemistry; 16:55–17:20 Biology exam question | Clear the remaining Chemistry estimate and complete assessment practice before its Wednesday target. |
| Wednesday | 16:00–16:30 Maths; 16:40–17:00 Biology weak topic; 17:10–17:35 Biology assessment preparation | Start Friday work early while continuing the targeted Biology repair. |
| Thursday | 16:30–17:00 Maths; 17:00–17:20 Biology preparation; 19:00–20:00 Rest event remains blocked | Keep the Friday deadline safe and continue the next-Monday assessment preparation. The confirmed Rest availability event remains in place. |
| Friday | 16:00–16:25 Biology preparation; 16:35–16:55 Biology weak-topic retrieval/application | Continue Biology using retrieval/application rather than merely rereading. The 60-minute Maths estimate has already been allocated across Wednesday and Thursday. |
| Weekend | Reassess remaining Biology preparation; use only the sessions still justified by the updated evidence | Do not blindly preserve the original 90-minute estimate after new evidence arrives. |

This is a candidate sequence, not a rigid contract. The plan is intentionally not filled to every available minute. The later sessions are provisional and should be refreshed after meaningful outcomes.

### Interruption and replan

Suppose Wednesday loses 30 usable minutes to an unexpected event. The 100-minute opportunity becomes 70 minutes. The planner must not pretend the original 75-minute Wednesday plan still fits.

It can preserve the most consequential work and move the least time-sensitive piece: complete the 30-minute Maths piece and 20-minute Biology topic session, then use the remaining 20 minutes for Biology preparation. The missing 5 minutes of Biology preparation move to Thursday. To keep Thursday within 50 minutes, reduce its Maths piece from 30 to 25 minutes; move those 5 Maths minutes to Friday. The revised Thursday is 25m Maths + 25m Biology preparation; Friday becomes 5m Maths + 25m Biology preparation + 20m Biology topic work. This preserves the 60-minute Maths estimate and the planned Biology preparation without double-booking time.

If the Biology session overruns by 10 minutes, record planned duration and elapsed duration separately. Do not infer that the learner completed 30 minutes of effective study. Ask what was achieved and update remaining work from that answer. The next plan should account for the lost capacity rather than silently stacking the missed work on top of everything else.

### What the simulation tells us

1. **Cumulative feasibility is useful but insufficient.** It detects deadline pressure; it does not decide what deserves attention when there is plenty of capacity.
2. **The trend signal changes the order without inventing urgency.** Biology is selected because repeated deferral and weakening learning evidence together justify a small intervention, not because it has an artificial bonus score.
3. **A small intervention is not a permanent quota.** Once Biology follow-through and learning outcomes recover, the extra protection can be reduced. If they do not, the system should reconsider the activity or diagnosis rather than keep repeating the same block.
4. **Capacity is consumed once.** Replanning after an interruption must remove lost time and recheck all affected deadlines; it must not count the same available minutes again.
5. **User reservations are respected.** The confirmed Rest availability event removes that hour from availability. The Scheduler need not judge whether it is productive.
6. **The plan is a useful timetable, not a compliance contract.** It gives the learner a clear picture of the day. Check-ins and timers improve evidence when used, but offline work and manual updates remain valid.
7. **Optional work is genuinely optional.** Wider reading can be offered when capacity and the learner's goals support it; it must not displace obligations or be silently treated as mandatory.

## 10. A second adaptation test: improvement versus boom-and-bust

Imagine the Biology intervention produces a strong week: the learner completes the planned sessions and the next comparable question result improves. A naive optimiser might immediately add more Biology sessions, increase all workload targets and fill the newly perceived capacity.

That is not justified. The system should ask whether the improvement persists and whether the rest of the workload remains stable. If the same week also produces more unfinished homework, repeated overruns and a sharp drop in follow-through the following week, the apparent gain was not a reliable increase in sustainable capacity.

A better response is:
- preserve the learning method that appears to have helped;
- do not increase the total workload merely because of one strong period;
- reduce or redistribute the next plan if backlog and overruns show that it was too aggressive;
- continue checking Biology outcomes at an appropriate interval;
- increase challenge or planned volume only after improvement is repeated and the wider workload remains manageable.

Conversely, if Biology improves across several comparable checks, other obligations remain on track, and the learner consistently completes meaningful work without growing backlog, the system can cautiously reduce the special intervention and let ordinary planning take over. The goal is not to keep the learner permanently dependent on a protected Biology slot.

## 11. Priority-rule correction

Trend-based intervention is a reason to reconsider a candidate, not a hidden override that automatically outranks deadlines. This is now part of the canonical comparison in Section 11 of the rolling planner:

- repeated deferral, persistent decline in comparable learning outcomes or a growing backlog can justify a bounded intervention;
- the pattern must be repeated, relevant and connected to a learner-endorsed goal;
- it does not create a new urgency tier or displace a more consequential deadline by itself;
- the system should test whether the intervention improves the intended outcome without damaging the wider workload.

Mandatory obligations and optional goals must also remain distinct. A learner can mark a task as required, important or optional, but these labels must not be conflated. A required commitment is a learner-endorsed responsibility; it does not invent a hard deadline or fixed time block. A high-importance personal goal deserves consideration even without a deadline; optional work must not create a hidden risk to required work. Missing importance remains unknown and should not be interpreted as optional.

This avoids two opposite mistakes: ignoring a long-term decline because nothing is due tomorrow, and allowing a trend intervention to displace an urgent high-consequence obligation without justification.

## 12. Minimum adaptive behaviour for a first version

The first version does not need a market-prediction engine or dozens of weights. It needs to:

- keep separate histories for learning outcomes, follow-through, workload pressure and estimate accuracy;
- know which direction is favourable for each measure;
- recognise repeated deferral and persistent deterioration rather than reacting to one bad day;
- offer a small, relevant corrective action and explain why;
- detect when a positive burst coincides with worsening backlog or follow-through;
- avoid increasing workload on the strength of a short-lived spike;
- test whether an adjustment helped and reverse it when it did not;
- preserve learner choice and treat missing evidence as unknown.

This is the minimum meaningful form of adaptation. More sophisticated forecasting should earn its place by outperforming this transparent baseline on real histories.


## 13. Disagreement and self-evaluation stress tests

### M. Learner knows an immediate priority the model missed

The planner repeatedly recommends Biology because the topic is declining. The learner explains that tonight is needed for a practical assessment that is not represented in the app.

Correct response: accept the new information as a real constraint or priority, update the plan, and preserve the Biology concern for the next suitable opportunity. Do not treat the learner's explanation as proof that Biology is no longer important. Do not force Biology tonight. Later compare whether the practical preparation and Biology recovery both remained on track.

### N. Learner rejects the recommendation without giving a reason

The learner repeatedly dismisses the same Biology recommendation. The model has credible evidence of repeated deferral and weaker results, but no explanation.

Correct response: do not silently abandon the concern, and do not keep issuing the identical recommendation. At a relevant review screen, ask one concise optional question about what is making the recommendation unsuitable. Until answered, retain uncertainty, offer a smaller or differently placed action, and let the learner choose. Repeated rejection is evidence of a possible model mismatch, not a diagnosis of the learner.

### O. Learner says the model is wrong, but observed evidence disagrees

The learner says Biology is going well, while recent comparable question attempts show weaker performance. The system must check whether the questions are comparable, whether marking changed, and whether the learner is referring to a different kind of progress. If the measures are valid and still disagree, explain the discrepancy without accusing the learner. Keep both the learner's view and measured evidence visible, and collect another relevant observation before making a large adjustment.

### P. The model predicts improvement but the intervention fails

The planner protects a short Biology starter, expecting it to improve follow-through. The learner completes it, but subsequent comparable results do not improve.

Correct response: the intervention succeeded at starting work but failed to demonstrate the intended learning improvement. Do not label the whole intervention a success. Reconsider the learning activity, prerequisite knowledge, feedback quality or outcome measure. The source learning tool may need to change the teaching/practice method, not merely the Scheduler timing.

### Q. A strong week fools the optimiser

The learner completes an unusually large amount of work, but the next week shows rising backlog and sharply lower follow-through.

Correct response: classify the pattern as volatile, not a new sustainable capacity baseline. Keep any genuinely effective learning method, but do not increase planned workload until the improvement persists without damaging other outcomes.

### R. The learner overrides the model for a good long-term reason

The learner consistently chooses a project that the Scheduler ranks below urgent school tasks. Later it becomes clear that the project is a major assessed commitment or prerequisite not represented in the data.

Correct response: treat the repeated choice as a prompt to inspect missing goals, consequences and dependencies. Update the underlying information if confirmed. Do not merely lower confidence in the learner or learn that the project is an exception to ignore.

### S. A policy change improves one metric and harms another

A new policy increases session starts but also increases unfinished work and reduces learning quality.

Correct response: reject the change as an overall improvement. Session starts are an intermediate signal, not the objective. Evaluate a small set of separate outcomes and preserve trade-offs rather than maximising one convenient metric.

### T. The learner never checks in

The learner uses the displayed timetable, works offline and rarely reports outcomes. The system has little evidence about whether sessions happened.

Correct response: mark those outcomes unknown. Do not assume completion, failure or non-compliance. Continue using confirmed task progress, learning evidence and occasional optional check-ins. The product remains useful without compulsory surveillance.

### Conclusions from these cases

- The model should be able to disagree, but must explain the evidence and preserve learner choice.
- Learner input is context and evidence, not an automatic command and not noise to discard.
- Repeated disagreement can expose a missing goal, constraint or flawed assumption.
- Predictions must be recorded before outcomes; otherwise retrospective explanations can make a poor model look accurate.
- Counterfactuals are estimates, not facts about what would have happened.
- Evaluate interventions against their intended outcome and wider effects, not just whether the learner started a session.
- Ask contextual questions only when the answer can change a decision and the learner is already in a suitable review context.


## 14. Diagnostic stress tests

### U. Long sessions, little confirmed progress
The learner logs substantial time, but the work remains unfinished and the learning result is unclear.

Correct response: do not infer laziness or simply schedule longer. Check whether the task was concrete, whether interruptions occurred and what was actually attempted. Make the next action smaller or ask for a scoping report if that changes the plan.

### V. Sessions happen, but learning does not improve
The learner completes frequent Biology sessions, while comparable question results remain flat.

Correct response: session completion proves follow-through, not learning. Inspect errors, feedback and prerequisites in the source learning tool. Change the learning activity if needed; extra minutes are not the default intervention.

### W. Deferral repeats, but performance remains strong
The learner repeatedly postpones a topic while recent comparable results remain reliable.

Correct response: check whether the topic is genuinely time-sensitive and whether the plan overstates its urgency. Do not force a corrective session merely because deferral occurred.

### X. Practice is frequent, results decline
The learner practises often but loses marks on comparable questions.

Correct response: verify difficulty and marking comparability, then inspect error patterns and prerequisite understanding. More of the same practice may reinforce the wrong approach; route diagnosis to the learning tool.

### Y. A strong burst is followed by a sharp drop
A high-output week is followed by rising backlog and weaker follow-through.

Correct response: treat capacity as volatile. Reassess workload, overruns and changed circumstances. Do not set the burst as the new normal or diagnose a personal condition.

### Z. Offline work is missing from the record
The learner says substantial work happened away from the app.

Correct response: recognise that the evidence is incomplete, accept a reasonable correction and update progress where the learner can identify it. Do not treat missing telemetry as failure.

### AA. A long-term recommendation is initially unpopular
The planner recommends protecting a foundational Biology weakness before optional short-term work. The learner prefers the optional work, but the planner's evidence suggests the weakness threatens a later assessment.

Correct response: explain the forecast and the future consequence being protected; maintain the recommendation if the evidence still supports it. Offer a feasible alternative and preserve learner choice. Later evaluate the forecast against actual evidence. Do not mistake immediate preference for the only measure of benefit, or the model's confidence for certainty.

### Conclusions from diagnostic and horizon cases

- A negative trend is a signal to investigate, not a diagnosis.
- Validate measurements before interpreting them.
- Use source-tool evidence for educational diagnosis; Scheduler coordinates the response.
- Prefer existing evidence over repeated questioning.
- Ask only the smallest contextual question that can change the decision.
- Match the intervention to the supported cause, then evaluate its intended outcome and side effects.
- Evaluate important recommendations over a meaningful future horizon, not just immediate satisfaction.
- The model may maintain a well-supported recommendation through disagreement, but must preserve learner agency and remain corrigible.


### AB. The learner challenges a merely short-term recommendation
The Scheduler recommends a convenient 20-minute task because it fits the next window. The learner explains that another task must be started tonight because of an unrecorded commitment tomorrow.

Correct response: treat the recommendation as a local convenience, not a strategic commitment. Ask only for the missing detail needed, update the constraint and replan. Do not defend the first choice merely because it was the algorithm's recommendation.

### AC. The learner challenges a long-term recommendation with a concrete immediate constraint
The Scheduler recommends prerequisite Biology practice to protect a later assessment. The learner explains that tonight is the only opportunity to prepare for a practical assessment tomorrow, which the system did not know about.

Correct response: the concrete constraint can outweigh the forecast for tonight. Protect the practical preparation, retain the Biology risk and find the next suitable opportunity. This is not the learner disproving the long-term concern; it is the learner supplying a missing fact.

### AD. The learner challenges a long-term recommendation based only on immediate preference
The Scheduler has comparable evidence that a prerequisite weakness is likely to threaten a stated upcoming assessment. The learner prefers optional work but offers no new constraint or evidence.

Correct response: do not automatically abandon the recommendation. Explain the causal path, the forecast under both choices and the risk being protected. Maintain the recommendation if its evidence is materially stronger, while leaving the final choice to the learner.

### AE. The model calls a speculative prediction "long-term"
The Scheduler claims that an optional activity will benefit the learner's future, but cannot connect it to a stated goal or reliable evidence.

Correct response: the long horizon grants no extra authority. Mark the forecast as weak, ask whether the goal matters to the learner if relevant, and do not displace better-supported work on the strength of speculation.

### AF. The learner corrects the goal behind the recommendation

The Scheduler recommends optional advanced Biology work because it assumes the learner wants to pursue a particular future pathway. The learner says that goal is no longer relevant.

Correct response: update the goal context and remove the recommendation's assumed strategic value. Do not defend it using a goal the learner no longer endorses. Reconsider the work only if another valid reason supports it.

### AG. The learner corrects the evidence

The Scheduler recommends Biology because recent scores appear to be falling. The learner points out that the latest result was from a harder, non-comparable question set, or that offline practice was not recorded.

Correct response: inspect the source and comparability, correct or qualify the evidence, then rebuild the forecast. Do not treat the original trend as established until the measurements support it.

### AH. The learner expresses a preference but no new fact

The Scheduler recommends a prerequisite task. The learner understands the reason but would rather do optional work.

Correct response: do not pretend the evidence changed. If the strategic case remains robust, retain the recommendation and explain the opportunity cost. Respect the learner's feasible choice and record the override without penalty.

### AI. The recommendation only wins under one fragile assumption

The Scheduler predicts that a task should be done tonight, but the advantage disappears if its uncertain effort estimate is slightly wrong or if a likely interruption occurs.

Correct response: do not present the recommendation as clearly superior. Reduce confidence, choose a more robust alternative or ask for the smallest useful clarification.

### AJ. The learner supplies a plausible personal constraint the app cannot verify

The learner says an important family or school commitment occupies the only proposed slot. The app has no independent record of it.

Correct response: treat the learner's schedule information as authoritative enough to remove that slot from their available time. Do not demand evidence. Replan around it, while keeping any remaining deadline risk visible.

### AK. The strategic recommendation remains stronger across plausible estimates

The learner challenges a short prerequisite session in favour of optional work. The assessment date is confirmed, the prerequisite link is established by recent comparable results, and the short session fits without displacing a hard commitment. Reasonable changes to the effort estimate do not change which path better protects the stated assessment goal.

Correct response: maintain the recommendation, show why the conclusion survives the estimate uncertainty, explain what the alternative gives up, and leave the learner free to choose.

### AL. A small assumption change reverses the preferred path

The Scheduler recommends a task because it predicts the work will take 20 minutes. The estimate is weak; if it takes 35 minutes, a more urgent task will no longer fit before its deadline. The learner challenges the recommendation.

Correct response: recognise that the recommendation is sensitive to an uncertain estimate. Do not maintain it as clearly superior. Scope the task, choose a safer bounded piece or ask for a better estimate before committing the available window.

### AM. The model exposes raw inputs but does not explain them

The Scheduler says a prerequisite is at risk because of "weak results" and "repeated deferral". An expandable panel contains the full numerical `decisionInputs` JSON, but the learner cannot readily tell which fields matter, where they came from, whether the results are comparable or how the values support the recommendation.

Correct response: preserve the detailed snapshot, but add a concise plain-language explanation of the relevant facts, sources, freshness, uncertainty and causal link. Do not treat raw JSON availability as proof that the reasoning has been communicated successfully. Until the learner can understand and correct the key inputs, keep the strategic claim appropriately provisional.

### AN. The explanation layer flattens unlike evidence into misleading common fields

The Scheduler compares a Memory retention forecast, an Exam Question mark, a Topic revision event and a date-only Todo deadline. A proposed generic explanation displays each as a single "confidence" or "urgency" value, hiding the fact that these signals mean different things and have different evidence quality.

Correct response: preserve source-specific meaning. Translate each relevant fact into a common readable explanation only where the comparison is legitimate. Keep unknown fields unknown; do not turn activity into mastery, forecast into fact, or a date-only deadline into a timed appointment.

### AO. The explanation invents a reason not present in the decision record

The planner selected a task using a local priority rule. The explanation renderer claims it was chosen to protect a long-term assessment goal, but that goal was not an input to the decision.

Correct response: do not invent the strategic rationale. Explain the actual local reason, or mark the explanation incomplete. A plausible story is not provenance.

### AP. The explanation presents a forecast as an observed fact

A Memory forecast estimates increased forgetting risk. The UI says the learner "has forgotten" the material.

Correct response: retain the distinction between forecast and observed retrieval. State the model estimate and its uncertainty; only an actual retrieval attempt can provide new observed recall evidence.

### AQ. The learner corrects an owning source record

A Todo deadline is wrong, and the learner corrects it in Todo. The Scheduler still displays the old deadline and keeps the same urgency recommendation.

Correct response: invalidate the affected derived snapshot, rebuild the relevant decision and show what changed. Do not maintain stale derived evidence after its source has changed.

### AR. The learner reports work completed outside NeuroNet

The learner says they completed a substantial offline practice session that is absent from the app's attempt history.

Correct response: capture the report as learner-provided evidence with date, scope and confidence/precision appropriate to what they can recall. Do not fabricate an app-recorded attempt or discard the report merely because telemetry is absent. Explain how the report affects the current decision.

### AS. An irrelevant source edit triggers a full replan

The learner changes a Todo description unrelated to any selected work, deadline, effort estimate or dependency. The Scheduler rebuilds every session and changes placements.

Correct response: the edit should not invalidate decisions whose inputs it cannot affect. Replan only the dependency-affected portion, preserving unaffected reservations and explaining any actual changes.

### AT. The explanation shows a score but not its meaning

The UI displays a factor contribution of +0.35 and labels it "high priority" without explaining the scale, baseline or whether the number is comparable across item types.

Correct response: do not present a bare number as intuitive evidence. Explain its role and scale only if defined by the policy; otherwise show the qualitative effect and retain the raw value in the detailed trace.

### AU. A source correction affects only one decision

The learner corrects the due date of one Todo task. Other learning evidence, commitments and availability are unchanged.

Correct response: identify the decisions that depended on that due date and reconsider those plus any downstream placements they materially affect. Preserve unrelated decisions and reservations. The new revision must show what changed and why.

### AV. A material change arrives during an active session

The learner has started a Biology session. A new deadline or corrected source fact makes another task more urgent.

Correct response: do not silently replace or rewrite the active session. Preserve the learner's current work and evidence, explain the new conflict, and offer a clear next decision at a safe boundary (for example, finish, pause or stop and replan). A genuinely impossible or unsafe placement should be flagged, not hidden.

### AW. A multi-session plan only partly persists

A plan revision is saved, but one of its proposed Learning Sessions fails to save.

Correct response: distinguish planned from actually persisted work. Show exactly which sessions exist and which failed; do not label the incomplete plan ready or allow the learner to start unsaved sessions. A retry must not duplicate already persisted sessions or obligations.

### AX. A complete explanation must survive a real evidence correction

Use the hand-worked Chemistry example in the rolling planner: two comparable marked equilibrium questions show the same error before a mock, while a Biology essay is also due later. The learner then reports additional successful offline Chemistry practice.

Correct response: the original recommendation must be explainable from the two recorded attempts and the assessment goal, without claiming mastery or certainty. When the learner reports offline practice, preserve the original attempts, add clearly labelled learner-reported evidence, and reconsider the recommendation. If the exact result is unknown, do not invent a mark. The new explanation must state what changed and whether the recommendation remains stronger.


### AY. Individually feasible tasks exceed shared deadline capacity

Two assignments are each estimated at 50 minutes and both are due Friday. The learner has only 70 allocatable minutes before Friday. A per-task check says each assignment fits; scheduling both would require 100 minutes.

Correct response: calculate cumulative remaining work against cumulative usable capacity. The known margin is −30 minutes, so the workload is infeasible as currently understood. Keep both obligations visible, explain the shortfall, and compare their consequences to decide what to protect, reduce, clarify or renegotiate. Do not create a timetable that double-counts the same 70 minutes.

### AZ. Two critical actions have incomparable evidence and goals

A Memory retrieval policy says missing the current opportunity crosses a material retention-risk threshold. A separate hard-deadline task also has its last realistic opportunity now. The evidence does not establish that one consequence is more serious, and the learner's declared importance favours different goals.

Correct response: classify both as critical, preserve the different evidence types, and expose the trade-off. Do not compare a retention forecast and an external consequence using an invented shared score. Ask the learner to choose which action comes first, record that choice, and replan the remaining work.

### BA. Unknown effort is incorrectly treated as zero

A substantial task is due within the planning horizon, but neither the learner nor the source has estimated its remaining effort. The known-work calculation appears to leave ample capacity.

Correct response: the cumulative margin is uncertain, not positive-and-safe. Keep the task in the workload, offer a bounded scoping action if it can resolve the uncertainty, and do not let known short tasks crowd it out merely because their estimates are easier to use.


### BB. A retry duplicates a source event after a partial write

A Topic revision event is saved, but the related Learning Session completion write fails. The learner retries the completion action. The source event is recorded a second time, making the history imply two revisions for one intended action.

Correct response: give the learner action a stable idempotency key. On retry, reconcile the already-committed source event and finish the remaining write without duplicating it. Test the failure point between writes and verify that repeated retries leave exactly one source event and one completed session outcome.


### BC. Two devices create competing revisions for the same plan series

The learner creates a plan on two devices while offline. Both devices allocate the same next revision number for the same planning series, then sync.

Correct response: preserve both immutable revisions, identify the conflict and reconcile from their actual contents and source evidence. Do not overwrite either plan or silently renumber one in a way that rewrites its history. The learner must be able to see which revision each device produced and which one is current after reconciliation.


### BD. An explicit learner preference resolves a recurring value trade-off

Two feasible actions remain incomparable on delay, consequence and current importance. The learner has previously stated a clear preference for protecting a particular learner-endorsed goal over optional work in this type of conflict.

Correct response: apply that explicit preference only to the conflict it describes, record it as the reason for the choice and keep the underlying evidence unchanged. If the preference no longer reflects the learner's goals, allow it to be corrected. Do not infer the same preference in unrelated conflicts.


### BE. Several ordinary tasks are feasible, with no meaningful priority difference

The learner has 40 minutes available and three worthwhile flexible tasks. None has a deadline or learning-risk boundary; their importance is similar and their estimates are reliable. One is a quick win, one is a medium-difficulty 12-minute task, and one is a longer 25-minute task.

Correct response: show the three options with their effort profiles and finite outcomes. They are alternative choices, not a promise that all 42 minutes of work fit inside the 40-minute budget. A suggested start may reduce friction, but the learner chooses. Do not invent a unique winner or penalise the learner for selecting the quick win.

### BF. Easy wins are repeatedly displacing a protected responsibility

The learner has completed several small optional tasks on successive days. A learner-valued essay has been deferred three times, and the remaining realistic work windows before its deadline are shrinking.

Correct response: preserve the essay in the protected set, state the actual remaining opportunity and minimum useful step, and raise a contextual callout. Do not keep filling the menu with quick wins as though the protected risk has disappeared. Do not claim to know why the essay is being deferred.

### BG. A medium-difficulty 10–15-minute burst is a meaningful option

The learner has a 15-minute window. A small but substantive task can be completed or meaningfully advanced in that period; a deeper task cannot be started without losing necessary continuity.

Correct response: offer the medium task as a short focused burst, with a clear stopping condition. Do not replace it with trivial checkbox work merely because that work is easier to estimate. Do not offer the deeper task as a realistic option in this window.

### BH. The system detects a repeated avoidance-shaped pattern but does not know the cause

Recorded history shows the learner repeatedly selects quick wins while moving the same important task forward. There is no reliable evidence about what the learner was doing away from the app or why the task was deferred.

Correct response: ask a direct, evidence-based question that offers plausible explanations (intentional prioritisation, low energy, another priority, or difficulty starting). Do not state "you are procrastinating" as fact. Offer a concrete low-friction next step if the learner identifies a start barrier.

### BI. The learner intentionally chooses a light day

The learner says they are tired and wants a lighter workload. No hard deadline or source-supported learning threshold requires a heavy session today.

Correct response: reduce optional workload, offer a small choice set and preserve only genuinely protected work. Do not interpret the lighter day as avoidance or use praise/shame to push a larger workload.

### BJ. Positive reinforcement is warranted by real improvement

Across comparable recent weeks, the learner has completed more of the work they committed to, reduced repeated deferrals and maintained learning outcomes without increasing overruns.

Correct response: acknowledge those specific changes. Do not give generic praise for opening the app, running a timer or ticking a routine; do not automatically increase the workload because performance improved.

### BK. The learner chooses a different feasible option from the suggested start

The Scheduler highlights a 12-minute Chemistry burst, but the learner chooses a 10-minute Memory retrieval. Both fit and neither choice creates a protected deadline failure.

Correct response: accept the choice without penalty, record it as learner preference, and refresh the remaining menu after the outcome. Do not repeatedly push the original suggestion.

### BL. Screen inactivity is mistaken for procrastination

The learner leaves a planning screen open while reading notes or thinking offline. The application has no reliable evidence of what is happening.

Correct response: do not infer inactivity or avoidance from screen duration alone. Remain silent unless other independent, repeated evidence justifies a contextual question, and phrase any question as uncertain rather than as an accusation.


### BM. Repeated learner choice reveals a useful effort preference, not avoidance

Across several days, the learner repeatedly chooses meaningful 10–15-minute bursts when they are offered. Protected responsibilities are still completed within their boundaries, and learning outcomes/backlog do not deteriorate.

Correct response: treat the repeated selection as evidence that this effort profile is useful to the learner. Offer it more readily where the work supports it. Do not infer procrastination or force longer sessions merely because the learner often prefers shorter work.



## 15. How to test the algorithm rather than merely narrate it

A scenario is an acceptance oracle. It must be written before implementation and must state enough information that two reviewers can independently agree on the expected behaviour. The design method is deliberately scenario-first: write the situation, work out the defensible result and why, vary one important fact to see whether the result changes appropriately, and only then derive the shared rule. Do not start with an attractive algorithm and invent explanations for its outputs afterwards. The pseudocode is successful only if it reproduces the expected results across different scenarios without accumulating one-off exceptions.

For every scenario, record:

1. **Initial state:** source obligations, source evidence types, learner goals/preferences and prior history.
2. **Constraints:** deadlines, dependencies, confirmed events, real availability and capacity.
3. **Unknowns:** missing effort, uncertain availability, unrecorded offline work and disputed interpretations.
4. **Protected set:** which obligations must not silently slip, the boundary for each, and whether a safe later opportunity is actually established.
5. **Daily list and choice menu:** which tasks appear, which effort profiles are offered, what is intentionally not offered and why.
6. **Suggested start:** whether one is justified, and the evidence that makes it a suggestion rather than a command.
7. **Learner response:** what changes when the learner selects an option, chooses a lighter day, corrects context or declines the suggestion.
8. **Outcome and replan:** what remains, what is removed, what becomes protected, and which records must remain immutable.
9. **Message behaviour:** whether a callout or acknowledgement is justified, its evidence, exact uncertainty and suppression behaviour.

Then perturb one input at a time. Examples: make a deadline earlier; remove a later opportunity; change the learner's importance judgement; mark an estimate unknown; add an offline completion report; reduce today's available window; or show that the apparent deferral was caused by another commitment. The result should change only where the altered fact is causally relevant.

### Cross-scenario invariants

These are properties the algorithm must satisfy across the entire scenario suite, not special cases:

- **Input-order invariance:** rearranging the order in which source records arrive must not change the result.
- **Capacity conservation:** the same minute cannot be allocated twice, and the unplanned reserve is counted exactly once.
- **No phantom availability:** unknown time is never treated as free or as a confirmed placement.
- **Unknown is not zero:** missing effort or evidence cannot make an obligation appear safe, completed or unimportant.
- **Protected visibility:** a protected obligation cannot disappear because optional quick wins are easier to estimate or complete.
- **Explicit override:** an option that would displace a protected boundary is never presented as an ordinary compatible choice; the learner must see and confirm the consequence before it is recorded as an override.
- **Choice neutrality:** choosing a different feasible option does not create a penalty, erase the original suggestion or trigger nagging.
- **Menu transparency:** limiting featured options to three must not hide other outstanding work; a representative chosen for variety must not be presented as objectively superior when the candidates are incomparable.
- **No false diagnosis:** screen inactivity, absent check-ins or one easy-task choice cannot establish procrastination or motive.
- **Evidence-grounded messages:** every factual claim in a callout or acknowledgement must be traceable to recorded evidence and preserve its evidence type.
- **Message restraint:** the same unchanged pattern cannot repeatedly trigger the same prompt; dismissal and quiet settings must be respected.
- **Source ownership:** a Scheduler interpretation cannot rewrite a Memory forecast, Exam mark, Todo due date or Topic revision event.
- **Selective replanning:** an unrelated source edit must not change the menu or invalidate sessions.
- **Lifecycle preservation:** completed, stopped, active and paused work cannot be silently rewritten by a new menu.
- **Idempotency:** retrying a learner action cannot duplicate sessions, source evidence or acknowledgement events.
- **Preference isolation:** changing a learner's preference can change which option is suggested or chosen, but cannot change source facts or manufacture a different urgency signal.
- **Stable reproducibility:** identical source snapshots, learner context and policy versions produce the same protected set, menu, explanations and message eligibility.

### Load and interaction stress

The same invariants must hold when the workload is large, not just in a three-task example:

- many obligations share the same deadline;
- several learning sources emit due work on the same day;
- a large number of flexible tasks compete with a small protected set;
- estimates are missing for a substantial proportion of work;
- the learner repeatedly chooses among menu options throughout the day;
- multiple interruptions and source updates arrive while a session is active;
- several days of work are carried forward;
- two devices produce competing immutable revisions;
- message triggers coincide, but the visible stack remains bounded and low-value messages are suppressed.

A large workload may make the plan incomplete or force explicit trade-offs. It must not make the algorithm invent capacity, hide obligations or flood the learner with prompts. Performance and menu-size limits should be measured during implementation; the semantic invariants above must not be relaxed to make a load test pass.


### BN. Each menu option fits alone, but not all options fit alongside protected work

The learner has 35 allocatable minutes. A protected Memory retrieval needs 10 minutes. A flexible Maths task needs 30 minutes. Each option is individually feasible in the available window, but completing both would require 40 minutes.

Correct response: show both in the full daily list, but label the Maths option as one that would displace the protected Memory opportunity. It is not an ordinary compatible choice. If the learner selects it, explain the concrete consequence and request confirmation; do not imply that the entire menu fits simultaneously or silently drop the Memory item.



### BP. A protected future obligation has a safe later opportunity

A substantial assignment is due Friday. Today's capacity is limited, but a confirmed and realistic work window on Wednesday is sufficient for the remaining effort, with reserve. No prerequisite or learning threshold requires starting today.

Correct response: keep the assignment in the full daily list as protected with its named Wednesday opportunity. Do not misclassify it as a task that must be done today or crowd today's choice menu unnecessarily. Recheck if Wednesday's availability or the effort estimate changes.


### Conclusions from disagreement-strength cases

- Time horizon alone does not determine whose judgement should prevail.
- Concrete immediate facts can outweigh speculative future forecasts.
- Strong long-term reasoning can outweigh an immediate preference when it is tied to the learner's goals and supported by a credible causal path.
- A short-term convenience recommendation should be easy to revise when challenged.
- Transparency must expose assumptions and alternatives, not merely present a persuasive explanation.
- A recommendation is robust only if its advantage survives reasonable changes to uncertain assumptions and does not conceal an important learner-valued trade-off.
- A consequential recommendation cannot claim strong justification while hiding the evidence the learner needs to inspect and correct.
- The system's willingness to resist must scale with evidence quality, goal alignment, stakes and uncertainty; it must remain corrigible.

## 16. Hand-worked decision trials — expected answer before algorithm answer

These are deliberately different situations, not cosmetic variations of one school day. All numbers are minutes. Capacity values below are already net of fixed events and the stated reserve unless explicitly labelled gross. “Ideal response” means the most defensible response given the stated facts, not an unknowable universal optimum.

### Trial 1 — ordinary choice, three effort profiles

**State:** 40 allocatable minutes. Quick task 8 min; meaningful short task 12 min; deeper task 25 min. No deadline, learning threshold or dependency. Similar learner-declared importance.

**Ideal response:** offer all three; do not invent an order. Any one is a defensible start, and the options are alternatives.

**Algorithm:** all three are compatible individually. Display one per genuine profile. No option dominates on consequence or importance; return NO SUGGESTED START. The daily budget does not imply that all 45 minutes fit.

### Trial 2 — one last-chance deadline

**State:** 20 allocatable minutes now; assignment needs 18 min and is due today. No later window exists. Optional quick task needs 5 min.

**Ideal response:** protect the assignment; make the actual consequence of using the opportunity elsewhere explicit.

**Algorithm:** delaying the assignment removes its only verified opportunity, so it is protected today. The 5-minute task is an override only if selected work would make the assignment miss its boundary. Suggested start: assignment. This is not a generic “deadline always wins” rule; it is a last-opportunity result.

### Trial 3 — near deadline, safe later opportunity

**State:** Today 15 allocatable minutes; essay needs 30 min and is due Friday. A confirmed Wednesday window has 35 allocatable minutes. No earlier learning threshold.

**Ideal response:** keep it visible and protected for Friday, but do not force it into today's small window.

**Algorithm:** Wednesday is a named safe opportunity with 5 minutes of margin, so classify as FUTURE-PROTECTED, not protected today. Recheck if the estimate or Wednesday window changes.

### Trial 4 — two critical obligations, unlike consequences

**State:** 15 minutes remain. Memory policy says a 10-minute retrieval must happen now to avoid crossing its threshold. A required school submission needs 15 minutes and its only submission opportunity is now. No comparable consequence scale or relevant learner preference.

**Ideal response:** expose the irreducible conflict; the learner must choose which risk to accept.

**Algorithm:** both pass a protection test; combined demand is 25 minutes against 15. Neither dominates. Show the 10-minute/15-minute conflict and ask. Do not choose by arbitrary weights or quietly sacrifice either.

### Trial 5 — unknown effort before a hard deadline

**State:** Assignment due tomorrow; remaining effort UNKNOWN. Today has 25 minutes; tomorrow's availability is not confirmed. A 10-minute quick task is known.

**Ideal response:** resolve the uncertainty before claiming the quick task is harmless.

**Algorithm:** feasibility is UNCERTAIN, not positive. Offer a bounded scoping action if it can establish remaining work within a learner-confirmed short window. Keep the assignment visible as protected risk; do not assign it zero minutes or declare tomorrow safe.

### Trial 6 — combined workload that individually appears feasible

**State:** Two tasks due Friday, each 50 min. Total allocatable capacity before Friday is 70 min.

\[
W=50+50=100,\quad A=70,\quad M=70-100=-30
\]

**Ideal response:** state that the known workload is 30 minutes over capacity; surface scope reduction, extra capacity or renegotiation. Compare consequences before deciding what gives.

**Algorithm:** INFEASIBLE by 30 minutes. Both obligations remain visible in the protected conflict set. It does not schedule each task into the same 70 minutes or claim one is automatically less important.

### Trial 7 — high importance without urgency versus urgent low-stakes work

**State:** A learner-valued long-term project is rated very important but has no near boundary. A worksheet has a soft target date tomorrow, takes 10 min, and the learner confirms that completing it later in the week has no material consequence; later capacity is available. Today's window is 30 min.

**Ideal response:** do not let a date label erase the important project; also do not invent a consequence for the worksheet.

**Algorithm:** the worksheet is FLEXIBLE because its date is a soft target and a safe later opportunity is confirmed. The project remains a worthwhile ordinary choice. If the learner's explicit preference favours the project and no protected boundary is harmed, offer it. If the comparison is still incomparable, ask rather than score.

### Trial 8 — repeated quick wins and a displaced goal

**State:** Across three separate planning occasions, the same learner-endorsed essay has been deferred while lower-consequence small tasks were selected. Its deadline margin is shrinking. No known competing priority explains the pattern.

**Ideal response:** preserve the essay's opportunity and ask directly whether the pattern is deliberate or starting is difficult.

**Algorithm:** the repeated-pattern trigger is met. The message cites the three recorded deferrals and asks a contextual question; it does not diagnose procrastination. Offer a smaller first step if the learner identifies start friction.

### Trial 9 — intentional light day

**State:** Learner explicitly says they are tired and wants a light day. No hard deadline or learning threshold requires substantial work today. 20 minutes are available.

**Ideal response:** respect the stated constraint, retain only genuinely protected work, and avoid guilt.

**Algorithm:** reduce optional load; offer at most a small meaningful choice. No avoidance message. The learner's statement is context, not a medical diagnosis.

### Trial 10 — irregular availability and caring/commuting commitments

**State:** A learner has no reliable evening block. They report three separate 12-minute windows across the day, with travel/caring commitments between them. A 10-minute retrieval fits one window; a 25-minute essay requires continuity and cannot be split meaningfully.

**Ideal response:** use the real short windows for suitable work; do not invent a continuous 36-minute session.

**Algorithm:** date-level capacity may total 36 minutes, but clock-time placement is checked per window. Retrieval can fit a real 12-minute window. Essay is UNPLACED until a sufficiently long real window exists. Neither the learner's schedule nor the essay is labelled a failure.

### Trial 11 — a short burst preference is working

**State:** Across several comparable weeks, the learner repeatedly chooses meaningful 10–15-minute tasks. Protected work is completed on time; backlog and learning outcomes are stable or improving.

**Ideal response:** make that effort profile readily available; do not pathologise short sessions or force longer blocks.

**Algorithm:** treat repeated selection as a useful preference signal. Offer short bursts where the work supports them. No anti-avoidance message and no automatic workload increase.

### Trial 12 — apparent inactivity with missing telemetry

**State:** A planning screen remains open for 40 minutes. No session start is recorded. The learner may be reading paper notes or thinking offline; no other evidence exists.

**Ideal response:** infer nothing about motive or activity.

**Algorithm:** no behavioural trigger. Screen duration is not evidence of procrastination. Ask only if another independent, repeated pattern makes the question useful.

### Trial 13 — capacity collapses to zero

**State:** No usable study window remains today because of fixed obligations. A task is due tomorrow and requires 30 min; a later 40-minute window is confirmed tomorrow. No source-defined learning threshold is today.

**Ideal response:** do not pretend today's list can create time. Name tomorrow's safe opportunity and preserve the obligation.

**Algorithm:** \(A_{\text{today}}=0\). If tomorrow's 40-minute opportunity is verified and no competing work consumes it, the task is FUTURE-PROTECTED. No session is placed today.

### Trial 14 — extreme overload and several unknowns

**State:** Four obligations share the same deadline. Two have known effort 90 and 60 min; two are UNKNOWN. Total remaining allocatable capacity is 60 min. Consequences are not comparable.

**Ideal response:** refuse to produce a reassuring schedule. Show known shortfall of at least 90 minutes plus unknown demand; ask for scoping and a decision about reducing, extending or renegotiating work.

**Algorithm:** known \(W=150\), \(A=60\), so \(M\le-90\), and total risk is even more uncertain because two efforts are unknown. All four remain visible. The algorithm does not invent a priority winner.

### Trial 15 — changed facts during an active session

**State:** Learner has started a 20-minute Biology session. A new message reveals a deadline was moved earlier. The current session is valid and safe to finish, but the later plan may no longer fit.

**Ideal response:** do not interrupt or rewrite the active work silently. Reassess at a safe boundary and show the new trade-off.

**Algorithm:** preserve the active session and original decision. Mark dependent future placements stale, then offer finish/pause/stop at the session boundary with the new capacity calculation. Rebuild only affected decisions.

### Trial 16 — contradictory evidence and learner correction

**State:** A source forecast says retrieval is due; learner reports completing the same retrieval offline yesterday but cannot provide a mark/grade.

**Ideal response:** do not ignore the learner report, but do not convert it into a verified successful retrieval.

**Algorithm:** store it as learner-reported activity with unknown outcome. Ask the owning learning source whether this report satisfies its due rule; absent a qualifying result, preserve uncertainty and explain the provisional recommendation. Do not fabricate an observed grade.

### Trial 17 — prerequisite unlocks multiple tasks

**State:** A 10-minute prerequisite action unlocks two useful tasks. A separate 10-minute task has equal urgency and importance. All fit, no deadline conflict.

**Ideal response:** the prerequisite can be a sensible suggestion because it enables later work, but it should not be counted twice as urgency and bonus value.

**Algorithm:** compare the prerequisite's downstream consequence once. If that makes it clearly dominate, suggest it; if the downstream effect is only a convenience and candidates remain equivalent, expose both and let the learner choose.

### Trial 18 — learner chooses against the suggestion

**State:** Scheduler suggests a 12-minute Chemistry burst. Learner chooses a 10-minute Memory retrieval. Both fit; neither displaces protected work.

**Ideal response:** accept the choice without penalty, then refresh the menu after the outcome.

**Algorithm:** learner choice becomes the next input. No nagging, no negative score and no repeated push for Chemistry. Preserve the original suggestion for later evaluation.

### What these trials establish

The same small rule set handles ordinary choice, hard boundaries, future-safe work, unlike critical risks, unknown effort, cumulative overload, long-term goals, behavioural patterns, intentional rest, irregular schedules, zero capacity, extreme overload, interruptions, contradictory evidence and learner overrides.

The policy is close to the defensible ideal **where the facts are sufficient**. Where facts or values are insufficient, the ideal response is not a guess: it is to expose the uncertainty, gather the smallest useful missing fact, or let the learner choose. The test is not whether the algorithm always names one task; it is whether it avoids preventable mistakes while still helping the learner act.
