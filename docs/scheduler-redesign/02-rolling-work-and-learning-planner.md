# Stage 2–5 working proposal — the rolling work-and-learning planner

Status: **candidate algorithm for user review; not approved for implementation**  
Purpose: turn the purpose and concepts in Stages 0–1 into a practical end-to-end planning method. This is a starting policy to test, not a claim of mathematical optimality.

## 1. The central idea

NeuroNet should repeatedly answer one question:

> Given everything the learner needs or wants to do, what work must be protected today, and what worthwhile actions can they realistically choose between?

It should not try to fill every minute, maximise scheduled hours, or produce a perfect-looking calendar. Its job is to protect important responsibilities, prepare a useful range of feasible work choices, reduce the friction of starting, and leave the learner with a truthful picture of what remains.

The proposed method is a **rolling, bounded-work planner with learner choice**:

1. Understand the outstanding work, learner goals and fixed constraints.
2. Identify responsibilities and learning opportunities that must be protected from quiet deferral.
3. Prepare a varied list of worthwhile actions with finite, recognisable targets.
4. Offer a suggested starting point without imposing a rigid order on ordinary work.
5. Let the learner choose a quick win, a short focused burst or deeper work, with an optional timer.
6. Recognise repeated avoidance patterns only when evidence supports a contextual question; acknowledge genuine progress when it is evidenced.
7. Record what actually happened without confusing time spent with completion, then refresh the remaining choices.

The planner should show today's useful work list, not a rigid queue. It may highlight a suggested start, but the learner chooses among feasible ordinary options. Refresh the remaining list after meaningful new evidence rather than treating a morning plan as immutable.

> **Scope boundary:** this candidate procedure specifies a daily protected-work list and learner-choice menu. It is not yet a complete whole-life allocator. It does not fully decide how weekly or multi-week goals receive time, how flexible reservations for projects or discretionary activities compete with schoolwork, or how a total allocation is divided across days before sessions are constructed. The [Stage 1 reality model](./04-reality-and-objective-model.md) now defines the missing objects. The priority and allocation stages must integrate them before this procedure can be treated as the final Scheduler algorithm.

## 2. What good studying and good time management look like

A good study day is not necessarily a long day. It is a day in which the learner:

- starts without having to decide from scratch what to do;
- works on something that matters, rather than merely something easy to tick off;
- has a clear, finite target for the current sitting;
- actively thinks, retrieves, solves, writes or explains instead of merely appearing busy;
- checks the quality of the result and corrects misunderstandings;
- stops, takes a break or deliberately chooses another bounded block;
- returns to important material after a useful interval;
- can see what remains and can enjoy free time without a vague unfinished workload hanging over them.

The Scheduler can directly support the start, choice, boundaries, follow-up and return. It cannot guarantee attention, understanding or effort. It must not claim that a timer or completed session proves learning.

For learning activities, the source tools should encourage a meaningful learning loop:
- **Memory:** attempt retrieval before revealing; record the quality of recall; revisit according to evidence and the intended retention period.
- **Exam practice:** attempt the question; compare against marking criteria; identify why marks were lost; repair the gap; retest where useful.
- **Topic work:** define an outcome (for example, explain a mechanism or solve a class of problems), not merely "spend time on Topic X"; use retrieval, explanation or application to check the result.
- **New content:** understand it, reconstruct it without looking, test it, diagnose errors, patch them and retest. Schedule later retrieval when retention matters.

These are not interchangeable activities. The Scheduler coordinates when and how much; each learning tool remains responsible for making the activity educationally meaningful.

## 3. The smallest useful model

Keep the following concepts separate. They may be represented by existing source records and temporary planning projections; do not create a new database entity for each term unless implementation proves it necessary.

| Concept | Meaning | Example |
|---|---|---|
| Source record | The authoritative record in its existing tool | A Todo homework task |
| Outstanding work | The result or responsibility not yet resolved | Complete the Biology worksheet |
| Work piece | A meaningful portion that can be attempted now | Answer questions 1–4 |
| Work session | A bounded opportunity to attempt a piece | 20 minutes on questions 1–4 |
| Routine | A repeated opportunity or intention | Homework focus every weekday |
| Fixed event | A real interval that occupies time | A lesson from 09:00–10:00 |
| Availability | A window in which work may be possible | 16:00–18:00 |
| Evidence | What happened and how we know | Marked answers, confirmed duration, completion |
| Plan decision | Why a piece was chosen, placed or deferred | Due tomorrow; fits the next 20-minute window |

One outstanding task can need several work pieces and several sessions. A session can make progress without completing the task. A routine can create an opportunity without itself being homework. A fixed event is not a task to complete.

### Recurring Todo decision

**Allow recurring homework-focus Todos. Do not force them into the native planning model.**

A learner-managed recurring Todo such as "Homework focus — 20 minutes" is a valid practical solution. The learner can tick it off, skip it, stop early or overrun. That is useful even if NeuroNet does not know which assignment was worked on.

The limitation must be visible: checking off the routine records that the learner completed the routine, not that all homework is complete. If the learner links a session to a real task, the app can also record progress against that task.

Later, the Scheduler may fill a routine with the most suitable outstanding work. That integration is optional; it is not a reason to block a simple routine today.

## 4. The planning process

### Step A — Build an honest picture

Read the authoritative records from:
- Memory due work and its retrieval evidence;
- Exam Questions and assessment context;
- Topics and their learning/revision evidence;
- open Todo tasks, including homework;
- recurring commitment occurrences;
- fixed events and availability;
- active or unfinished work sessions;
- learner-created routines and optional goals.

For each candidate, preserve only facts that are actually known:
- source and identity;
- what outcome is needed;
- due date and its meaning;
- learner-declared importance and required/optional status, where supplied;
- remaining work or progress;
- effort estimate and its evidence/confidence;
- prerequisites or blockers;
- whether the work is flexible, date-bound or fixed-time;
- completion rules.

Missing effort is **unknown**, not zero. Missing importance is **unknown**, not unimportant. An unestimated task must remain visible.

Avoid double-counting. A homework task and a session that works on it are not two separate obligations. A routine and the homework it helps complete are not two units of homework.

### Step B — Apply hard constraints before ranking

First remove impossible placements, not important work.

Examples:
- never place work inside a fixed event or outside permitted availability;
- do not schedule a dependent task before its prerequisite is ready;
- do not schedule already-completed work;
- do not create a second active session for the same indivisible work piece;
- do not promise an exact duration when there is no defensible estimate.

A candidate can still be important when it cannot be placed. Keep it visible with a reason and a next action.

### Step C — Decide what deserves attention

Use the canonical decision procedure in Section 11. In short:

1. Check the combined workload against real future capacity, including cumulative demand before each deadline.
2. Classify the cost of delay for the current opportunity using deadline risk and source-owned learning urgency.
3. Compare candidates across delay categories using supported consequences, learner-declared importance and required/optional status without flattening them into one score.
4. Consider repeated deferral, persistent learning decline or growing backlog as evidence for a bounded intervention—not as an automatic urgency override.
5. Use known prerequisite/unblocking value, meaningful progress, fit and switching cost only to resolve otherwise comparable choices.
6. If the strongest candidates remain genuinely incomparable, show the trade-off and let the learner choose.

Do not add unrelated raw scores and pretend the result is objective. A deadline alone does not make a task the most important; equally, an important task without a deadline must not disappear. The full rules, including unknown-risk handling and tie-breaking, are specified in Section 11.

### Deadline pressure should use remaining opportunity, not just calendar distance

A useful question is not merely "How many days until it is due?" but:

> How many realistic opportunities remain to do the work, compared with how much work is still expected?

For each deadline, compare the **combined remaining effort** of all obligations due by then with the learner's cumulative usable capacity before that date. This prevents several individually plausible tasks from being treated as though each can use the same future free time. A negative margin means the known workload does not fit; a margin smaller than the explicit uncertainty/buffer allowance means the plan is fragile.

If effort or availability is unknown, the result is uncertain, not safe. Do not invent a precise pressure number or treat the missing work as zero. Show the uncertainty and consider an information-gathering action, such as estimating the task or doing a short scoping session. Section 11 defines the calculation and its limits.

### Learning urgency is not the same as homework urgency

A Memory item may be worth retrieving today even with no school deadline. A question set may be valuable because an assessment is approaching. A Topic may matter because it is a prerequisite or a persistent weakness, but weakness or revision activity alone does not establish that it is due now. The learning domain must supply any time-sensitive urgency signal and explain its evidence.

The Scheduler should not let a stream of small homework tasks permanently crowd out learning, nor let revision recommendations silently crowd out real deadlines. They compete in one decision process, with their different meanings preserved.

## 5. Choose a useful work piece, not an arbitrary block

For each outstanding obligation, derive a candidate next action before ranking it. Once an action is selected, confirm or refine its work piece and stopping condition.

Use this order:

1. Use a learner-defined checklist step or other meaningful source-defined unit if one exists.
2. Otherwise, use a natural unit (one question, one paragraph, one diagram, one set of cards, one worked example).
3. If the work cannot be divided safely, define a bounded attempt on the whole task: "Work on the essay plan for 20 minutes; at the end, record what remains."
4. If the task is too vague to act on, make the first piece a **scoping session**: inspect the instructions, identify steps, and estimate the remaining work. Do not pretend that the entire task has been completed.

Never invent detailed subtasks that the system cannot verify or the learner cannot recognise.

## 6. Choose a finite session length

Define the meaningful work target first; estimate how long that target is likely to take, then check it against the available window and the learner's chosen focus preference. Offer different effort profiles where they make sense, including a meaningful 10–15-minute focused burst. A 20-minute boundary may remain a fallback when no preference or better work-defined boundary exists; neither duration is a universal optimum.

Initial rule:
- start with a finite, recognisable work target;
- use the learner's preferred focus length to help size the target, not to decide what counts as success;
- shorten or divide the target if it cannot fit the available opportunity without losing its meaning;
- do not enlarge it merely to fill an hour;
- allow longer blocks when the learner chooses them or the work genuinely benefits from continuity;
- allow a break between blocks;
- at the boundary, stop and reassess rather than silently extending.

Several short sessions can create fresh starts and reassessment points, but they also incur switching/setup costs. The algorithm must not assume that three 10–15-minute bursts are always better than one longer block, or that longer work is inherently more valuable.

A session is a **time boundary plus an intended outcome**, not a promise that the outcome will be completed within that time.

## 7. Effort estimates and capacity

Keep three values distinct:
- **planned duration:** how long this session is intended to last;
- **elapsed duration:** how long the timer or clock says it lasted;
- **remaining effort:** how much work the learner believes is still needed.

Elapsed duration is evidence, not the answer to remaining effort. A 20-minute session may produce 5 minutes of useful work, 20 minutes of useful work, or an incomplete attempt whose remaining effort is still unknown.

Use estimate sources in this order:
1. explicit learner estimate;
2. stable, comparable, learner-confirmed history;
3. cautious domain-specific estimate, only if its basis is explainable;
4. otherwise unknown.

Do not use a noisy or unrelated average as a precise promise. Ask for a rough estimate or create a short scoping session.

Capacity should be based on real availability and any explicit daily time ceiling the learner chooses, with room for breaks and ordinary life. A content-based work target must not be converted into an invented number of minutes. Do not fill 100% of nominal free time. Keep an explicit buffer; calibrate it from actual plan overruns and missed sessions rather than assuming every free minute is usable.

A plan that fits only if every estimate is exact and every transition is instantaneous is not a realistic plan.

## 8. Allocation and placement

Use a rolling horizon:
- understand upcoming deadlines and learning needs across a useful future window;
- identify likely conflicts early;
- make today's list and available work options concrete;
- avoid pretending that distant dates can be planned precisely when availability and workload may change.

For a day, construct the plan in this order:
1. reserve fixed events, unavailable periods and already-valid session commitments;
2. calculate usable windows, capacity and cumulative deadline feasibility;
3. identify protected responsibilities and the boundaries they must meet;
4. derive a varied menu of worthwhile, feasible work options rather than forcing a total order;
5. identify a suggested starting option while preserving learner choice among ordinary feasible work;
6. place only chosen or explicitly committed work where the time and capacity evidence support it;
7. keep deferred, blocked, unestimated and unplaced work visible, including any protected risk not yet resolved.

This is not a category quota. Memory, Exam, Topic, Todo and other work compete in the same decision process, while retaining their source-specific evidence and completion rules. A learning activity is not automatically placed after homework, and homework does not automatically outrank a source-supported time-sensitive learning action.

The planner should not pre-fill the whole day with low-confidence sessions. It should prepare today's meaningful work menu and enough capacity context to support choice, while leaving ordinary ordering flexible. A suggested starting option can reduce decision friction, but the learner may choose another offered option. Refresh the remaining menu after meaningful new evidence or a completed/abandoned session; do not make every task wait behind a rigid queue.

A session may be:
- placed at a real time if availability and timing data support it;
- assigned to a date without a clock time if only the date is known;
- offered as a useful choice without a clock-time placement;
- left visible but deferred, blocked or unestimated with a reason.

## 9. Execution, Timer and learning from reality

The Timer should be attachable to any suitable active session: homework, ordinary Todo work, Memory, Exam practice or Topic work.

Timer rules:
- optional, never a gate to completing work;
- starts with the intended session when requested;
- can be paused, stopped early or allowed to overrun deliberately;
- records the association to the work piece when one exists;
- never marks the task complete automatically;
- never treats elapsed time as proof of effort, progress or learning;
- lets the learner confirm or correct the duration where it will be used as estimate evidence.

At the end of a session, ask for the smallest useful outcome:
- completed;
- made progress, with remaining work;
- did not make progress;
- stopped early;
- continued beyond the boundary;
- blocked or interrupted.

For learning, completion must still be decided by the relevant learning evidence. A timer ending after a Memory session does not mean the cards were recalled correctly. A question session is not successful merely because the timer ran.

### Update from the result

- If the learner completes the defined piece, retire only that piece according to its source's completion rules.
- If partial, preserve the original obligation and update remaining work.
- If the estimate was wrong, record the correction and adjust future comparable estimates cautiously.
- If no progress occurred because the task was unclear or blocked, change the next action; do not simply schedule the same thing again.
- If the learner declines or overrides a recommendation, record the response without treating it as failure.
- Replan only when the new information can change the plan.

## 10. Adaptive policy: tune only what evidence can support

Treat the algorithm like a chess engine with a clear opening position, not a black box with hundreds of arbitrary weights.

Start with a small set of understandable policy parameters:
- default focus duration;
- permitted focus-duration choices;
- daily workload buffer;
- deadline-pressure thresholds;
- learning-urgency signals supplied by learning policies;
- importance interpretation;
- estimate confidence thresholds;
- maximum number of sessions shown ahead;
- switching/setup penalty;
- how strongly repeated overruns reduce future capacity assumptions.

Each parameter must have:
- a plain-English meaning;
- a safe starting value;
- the evidence that may change it;
- the direction and maximum size of an adjustment;
- a reason visible in the decision trace.

Do not tune all parameters at once. Change one policy dimension at a time, compare against a simple baseline, and retain a change only if it improves outcomes without creating a worse trade-off.

Do not infer that the learner is lazy or has low ability from missed sessions. A miss may indicate bad timing, excessive workload, poor task definition, interruptions, low confidence or an inaccurate estimate.



### Adaptation must optimise the learner's trajectory, not just the next session

The fixed rules above are the opening position. NeuroNet should learn from the learner's history and adjust its decisions, but it must not collapse the learner into one opaque productivity score.

Keep a small set of separate observable signals:

- **Learning outcome:** retrieval quality, question performance or another domain-owned measure. The source tool defines what counts as a valid result.
- **Follow-through:** whether chosen work was started, meaningfully progressed, deferred or repeatedly avoided. A missing check-in is unknown, not proof of failure.
- **Workload pressure:** unfinished obligations, deadline margin, overruns and work repeatedly carried forward.
- **Estimate accuracy:** whether comparable pieces usually take more or less effort than expected.
- **Recovery / sustainability evidence:** signs that a burst of output is followed by a sharp drop in follow-through, rising backlog or deteriorating learning quality. Do not infer a medical or psychological state.

Do not combine these into one score. They answer different questions and can move in opposite directions. Every signal must state which direction is favourable; for example, higher retrieval quality is favourable, while higher overdue workload is not.

Use a cautious feedback loop:

1. **Observe:** collect confirmed outcomes and changes in the workload. Keep unobserved periods unknown.
2. **Compare:** look for a meaningful change from the learner's own recent baseline, not a population norm.
3. **Check persistence and context:** one poor session or one excellent week is weak evidence. Look for repeated observations and whether other signals support or contradict the apparent trend.
4. **Diagnose the likely planning failure:** examples include repeated deferral, work pieces that are too vague, underestimated effort, an overloaded plan, poor placement, or a learning gap that needs a different activity.
5. **Make the smallest relevant adjustment:** reduce starting friction, protect a neglected high-value piece, change the work piece, adjust a comparable estimate, or reduce planned load. Do not respond to every problem by adding more minutes.
6. **Observe the effect:** retain the adjustment only if the intended outcome improves without creating a worse trade-off. Reverse or revise it when evidence contradicts the diagnosis.

A sustained decline in an important outcome should trigger investigation and a proportionate intervention. For example, repeated Biology deferrals plus weakening results on comparable Biology questions justify surfacing the pattern and offering a small foundational Biology session. The system should explain why it is intervening, preserve the learner's choice, and then check whether the intervention worked.

Positive trends need equal care. Do not automatically increase workload or difficulty after a short burst of success. First check whether the improvement is holding and whether backlog, overruns or missed sessions are worsening. A burst followed by a slump is volatility, not reliable new capacity. The aim is durable improvement after fluctuations settle, not maximising a temporary peak.

Start with transparent trend labels such as **improving**, **stable**, **declining**, **volatile**, and **insufficient evidence**. These are summaries of separate signals, not a hidden global grade. The first version can use simple recent-versus-prior observations and persistence checks; do not add a forecasting model until real data shows that this is inadequate.

The system must also accept ordinary learner-managed accountability. A displayed timetable can be useful even if the learner checks in only occasionally. Timer records, manual progress updates and offline work can all contribute when their evidence is clear. No check-in should be treated as non-compliance, and no routine tick should be mistaken for completion of unlinked work.


### Internal evaluation and learner feedback: intelligent disagreement

NeuroNet should not merely adapt; it should evaluate whether its own predictions and interventions were any good. The learner is an important source of evidence, but neither the learner's immediate preference nor the algorithm's historical model is infallible.

Keep three things distinct:

- **Observed evidence:** what actually happened, including learning results, completed work, deferrals, workload changes and available time.
- **Learner explanation or preference:** what the learner says about why something happened, what matters now, or why a recommendation does not fit.
- **Algorithmic interpretation:** the system's current explanation of the pattern and its forecast of what may happen under different choices.

Do not silently convert one into another. For example, "I didn't do Biology because I had a practical to prepare for" is useful context; it does not erase the Biology deferrals or prove that the practical was the best trade-off. It may, however, explain why the previous model misunderstood the week and should change its future predictions.

#### Ask at the point where the answer can improve a decision

When the learner is already looking at a relevant Scheduler screen — for example, reviewing completed, deferred and upcoming work — NeuroNet may ask one short contextual question if the answer could materially change its interpretation.

Good moments include:
- a high-value item has been deferred repeatedly;
- actual progress differs substantially from the plan;
- a positive burst is followed by rising backlog or missed work;
- the learner repeatedly overrides the same recommendation;
- the system is uncertain between two materially different explanations.

Ask about the specific discrepancy, not a generic satisfaction survey. For example: "Biology has moved back three times, while your recent question results have fallen. Is there another priority taking its place, or is the current Biology task difficult to get started?" Offer a small set of understandable answers plus an optional free-text explanation. Do not ask every time the app opens, interrupt an active work session, or make the learner complete a questionnaire before using the plan.

If the learner says there is a hidden priority, record it as context and test how it changes the plan. If they say the task is intimidating or unclear, try a smaller or better-defined starting action. If they say the recommendation is simply wrong, inspect the assumptions and evidence rather than dismissing the answer.

#### Disagreement should trigger comparison, not obedience or defiance

When the learner rejects a recommendation:

1. Preserve the recommendation and its original reasoning as a record of what the system believed at the time.
2. Capture the learner's reason when they choose to provide one; distinguish a concrete new fact from a preference or an uncertain explanation.
3. Re-evaluate the plan with that information included.
4. If the disagreement remains, show the meaningful trade-off in plain language and let the learner choose.
5. Observe what happens next and compare the outcome with the system's forecast.

The system can maintain its view without forcing it. For example: "I still recommend a short Biology session because this topic has been deferred repeatedly and your recent results are weakening. You have said the practical takes priority tonight. I can preserve that choice and put Biology first in the next suitable window." This is an honest disagreement, not a punishment or a hidden override.

Repeated overrides are themselves evidence that the model may be missing a preference, constraint or goal. They are not proof that the learner is irrational. Equally, one short-term disagreement does not automatically invalidate a well-supported long-term concern. The planner should keep the concern visible, explain it when relevant, and revisit it when new evidence arrives.

#### Check the algorithm's own accuracy

For consequential recommendations, record a lightweight prediction before the outcome is known:
- what the planner expects to happen if the recommendation is followed;
- what it expects if a plausible alternative is chosen;
- which evidence and assumptions support that expectation;
- how uncertain the prediction is;
- which policy version made the recommendation.

Later compare forecasts with observed outcomes. Examples: did the task fit the estimated time, did the intervention improve comparable learning results, did the deadline remain safe, and did total backlog improve or worsen? Do not claim to know the counterfactual outcome of a path the learner did not take. Those alternatives remain estimates, not observed facts.

Start with simple calibration checks: how often were high-confidence estimates correct, were predicted improvements actually followed by improvement, and did one policy change create regressions elsewhere? Compare the adaptive policy with its simpler previous baseline on the same kinds of cases. Keep the underlying evidence inspectable; a single aggregate "accuracy" score would hide important failures.

Change policy cautiously. Prefer a small reversible adjustment, evaluate it across more than one relevant outcome, and retain it only when evidence supports it. Where possible, first run a proposed policy in shadow mode — calculate what it would recommend without changing the learner's plan — to see whether it would have made sensible choices. Do not let an unvalidated model experiment silently control a learner's schedule.

The learner's feedback can reveal missing context; observed outcomes can reveal inaccurate self-estimates; internal evaluation can reveal systematic model errors. The three sources should correct one another.

## 11. Canonical daily decision procedure — a subroutine of the integrated Scheduler

This section specifies the daily decision layer: how today's protected responsibilities, complete daily list, choice menu, suggested start and learner-facing explanations are derived. It is not, by itself, the whole-life allocation algorithm. Stage 3 Section 23 defines the outer Scheduler that allocates across the full horizon first, then invokes this daily procedure as a projection of that selected allocation. Both layers use one source snapshot, one time ledger and one policy version; they must not allocate the same capacity independently.

The integrated Scheduler separates **whole-horizon allocation** from **today's choice and session construction**. This section specifies the latter. A task can be important but impossible to place now; a task can fit perfectly but not deserve protection; a session can be offered without being a confirmed appointment. The daily layer must not undo the selected horizon allocation without an explicit learner override and replan.

The default output is **today's useful work menu, not a compulsory sequence**. The Scheduler must establish what cannot safely be neglected, then offer a small, varied set of worthwhile actions the learner can choose between. For most feasible, non-critical work, completing a good task matters more than enforcing one supposedly optimal order. The system should still guide against repeated avoidance of important work, but it must not turn every ordinary choice into a command.

### 11.1 Inputs and outputs

Inputs:
- current date/time and planning time zone;
- selected planning scope and horizon;
- authoritative source records and their versions;
- learner-endorsed goals, importance judgements and preferences;
- availability, fixed events and existing session reservations;
- current and historical session lifecycle events;
- current policy versions and supported estimate models.

Outputs:
- a **complete today list** of worthwhile actions and responsibilities relevant to today's capacity and deadlines, with each action's purpose, finite target, estimated effort or explicit unknown, and any deadline/learning constraint;
- a clearly identified **protected set** across the planning horizon, showing which responsibilities need action today and which have a named safe opportunity before their boundary;
- a small, varied **choice set** drawn from today's actionable work, with options individually feasible in the current opportunity and explicit labels where they compete for shared capacity (for example, quick win, short focused burst, and longer/deeper work where justified); a suggested start is optional and does not force an order for ordinary work;
- separately labelled **override paths** for individually feasible options that would displace protected work, with the consequence and confirmation requirement shown before selection;
- a contextual anti-avoidance intervention only when repeated, relevant evidence supports raising a pattern for the learner to inspect;
- grounded acknowledgement messages when meaningful progress or improvement is evidenced;
- placed sessions only where date/time and capacity evidence support placement;
- visible outstanding work that is deferred, blocked, unestimated or not currently placeable;
- resolved/excluded work with a reason where that distinction matters;
- an immutable decision record and a learner-readable explanation.

Do not collapse these output categories:
- **Protected** means work with a supported consequence or time-sensitive learning need that must remain visible and receive a realistic opportunity before its relevant boundary. The plan must distinguish what needs action today from what has a named safe later opportunity; protection is not automatically a command to do the task first.
- **Suggested** means the Scheduler's preferred starting option, not a compulsory order.
- **Choice option** means a feasible, worthwhile action offered because the learner's immediate context or preference can reasonably decide among alternatives.
- **Quick win / short burst / deeper work** describe useful effort profiles, not priority classes. An easy task does not become more important merely because it is easy.
- **Provisional** means a plausible later option, not a promise or reservation.
- **Placed** means a session has a supported date/time placement and has been persisted.
- **Not selected today** means the action remains on the outstanding list but the learner chose another option; this is not automatically a deferral or failure.
- **Deferred** means the learner or an explicit planning rule deliberately moves the work to a later opportunity, with the reason and next review/boundary recorded.
- **Blocked** means a known dependency or constraint prevents progress.
- **Unestimated** means effort or fit cannot responsibly be predicted.
- **Unplaced** means the action is selected or worth doing, but no defensible slot is currently known.
- **Resolved/excluded** means it is no longer eligible under an owning source rule, with the reason recorded.

### 11.2 Phase 0 — Take a trustworthy snapshot

Read authoritative sources for the requested scope and horizon. Record the time, the Scheduler's selected IANA time zone, source identities/versions, policy versions and freshness of each input. Interpret date-only deadlines and local planning days in that selected time zone; do not let the browser/device time zone silently move a due date.

Do not mix records from different snapshots as though they were simultaneous. If a source cannot be read, mark it unavailable; do not interpret its missing records as an empty workload. If a material source change is detected while the plan is being built, refresh the affected inputs and decisions before offering the plan; do not persist a decision as current when it is already based on stale facts.

Preserve the distinction between observed events (such as a marked answer), learner-reported facts (such as offline work), source-generated forecasts (such as predicted retention), activity records (such as a Topic revision), system estimates (such as expected effort), and unknown or stale information.

A forecast may influence a decision, but it must never be rewritten as an observed result. A learner report may be useful evidence, but it must retain its reported status.

### 11.3 Phase 1 — Reconstruct outstanding obligations

For each source record, derive the underlying obligation and its current state. Reconcile it with later source evidence and saved Scheduler sessions.

1. Preserve source identity and the original reason the work exists.
2. Determine whether the record represents an obligation, learning opportunity, fixed event, availability window, routine or contextual evidence.
3. Apply the source's own completion and eligibility rules.
4. Connect existing sessions and carried-forward work.
5. Remove duplicate representations of the same underlying work.

Rules:
- A Todo and a session working on that Todo are one obligation, not two.
- A recurring routine creates an opportunity or intention; it does not prove all underlying homework is complete.
- A recurring Commitment occurrence is a dated responsibility, not a timed appointment unless its source supplies a time. If it requires effort but has no estimate, keep it as unestimated work; it does not block a clock-time slot, but it may make cumulative workload feasibility uncertain.
- Memory review, Exam Question practice and Topic revision remain different kinds of learning work. Do not turn their evidence into one generic mastery value.
- A stopped or interrupted session may preserve future work, but must not duplicate an obligation already represented by its source.
- Completed, archived, out-of-scope or otherwise ineligible work is excluded only under the owning source's rules. Keep a reason where exclusion could otherwise look like disappearance.

At the end of this phase, the Scheduler has a deduplicated list of **outstanding obligations**, not yet a ranked list of sessions.

### 11.4 Phase 2 — Derive the next meaningful action

An obligation is not automatically a session. Derive the smallest action that would make recognisable progress:

1. Use a learner-defined checklist step or source-defined unit where available.
2. Otherwise use a natural unit the learner can identify: a question, paragraph, diagram, card set or worked example.
3. If the whole task is indivisible, define a bounded attempt and state that the remainder will be checked afterwards.
4. If the task is too vague or its size is unknown, derive a scoping action that gathers the missing information.
5. If a prerequisite is incomplete, the next action is the prerequisite or an explicit unblock action—not the dependent work.

Do not invent detailed subtasks and treat them as verified facts. The action must link to the obligation it advances and have a clear completion or stopping condition.

Estimate the **remaining effort of the whole obligation** separately from the effort of this next action. Deadline risk depends on the whole amount of work still outstanding; today's session estimate is not a substitute. Use source-defined remaining units or a learner-confirmed estimate where available. If the total is unknown, preserve it as unknown and do not claim the deadline is safe.

For learning work, the source domain chooses the educational action and defines what evidence means. The Scheduler may choose when to attempt it and how much to include; it must not invent a Memory grade, Exam mark or Topic mastery judgement.

### 11.5 Phase 3 — Establish feasibility before ranking

Build the real planning envelope before comparing preferences.

**Hard constraints**
- Only confirmed fixed events occupy their actual intervals. Unconfirmed imported events may be shown as context, but must not silently remove availability.
- If a confirmed fixed event has an unresolved or ambiguous time, fail closed for the affected date rather than guessing which intervals remain free.
- A session cannot overlap a fixed event, another reserved session or a prohibited period.
- A dependent action cannot begin before its prerequisite is satisfied.
- A hard deadline is not interchangeable with a preferred date.
- A session cannot exceed the available window in which it is placed.
- Existing completed, stopped, active and paused sessions follow their lifecycle rules; they are not freely replaceable suggestions.

**Availability**
- Use only windows the learner or a trusted source has actually made available for clock-time placement.
- Unknown availability is not free time.
- A learner-reported amount of available minutes can support a date-level workload budget even when no clock-time window is declared; it does not authorise an invented start/end time. The learner-reported amount must already account for fixed events that cannot be mapped to a known interval.
- If both a reported minutes amount and permitted clock windows exist for a date, use the lower of the reported amount and the usable duration of those windows after confirmed fixed events are removed. This prevents the same time from being counted twice.
- If only windows exist, their usable duration supplies the time ceiling; if only a reported amount exists, it supplies a date-level ceiling; if neither exists, availability is unknown.
- A date-only due item does not create a clock-time block.
- A date-only opportunity can be recommended or allocated at day level without inventing a start time.
- If neither a usable clock window nor a reliable date-level available-minutes amount is known, report that no defensible placement can be made; keep the work visible as unplaced.

**Capacity**
- Availability is the outer limit, not a target to fill.
- Estimate sustainable workload from comparable, confirmed session outcomes and learner-confirmed work/effort evidence where enough history exists.
- Do not treat aggregate Timer history as proof of productive capacity: it is not reliably attributed to a particular task or learning activity. It may provide context, but cannot by itself set the capacity ceiling.
- Reduce planned load when estimates are uncertain, follow-through is volatile, or work has repeatedly overrun.
- Do not permanently lower capacity after one poor period, or increase it after one exceptional burst.
- With insufficient history, use the learner's explicit workload choice. Do not invent a fixed percentage or minute reserve. If the learner specifies an unplanned margin, use it; otherwise mark capacity provisional and evaluate structural stress cases derived from declared availability.
- Never count unobserved time as productive work or proof of low capacity.

Where the inputs support it, calculate a daily allocation ceiling as:

`allocatable budget = max(0, min(usable available time, daily_time_ceiling_if_supplied, sustainable_capacity_if_supported) − explicit unplanned margin)`

Omit a ceiling from the minimum when that input is genuinely unavailable; do not replace it with a guessed number. If there is no defensible sustainable-capacity estimate, use usable availability and any explicit learner-set daily time ceiling. Apply an unplanned margin only when the learner has specified one or evidence supports it; otherwise do not subtract guessed minutes, mark the reserve model provisional and test loss of real availability windows. A learner's finite content target remains the intended outcome; the time budget only constrains what can reasonably be attempted. The budget is a ceiling, not a target that must be filled. Every placed session must also fit its actual availability window; a daily total alone does not prove that the placements fit.

The result is a set of actions that are feasible now, feasible later, blocked or not yet assessable. **Do not remove important work merely because it cannot be placed.**

### 11.6 Phase 4 — Assess the cost of delay

This is the first decision pass. It asks: **what materially worsens if this action is not taken in the current opportunity?**

Use hard deadlines for cumulative feasibility: a preferred/target date is a soft planning signal, not proof that the work becomes impossible or overdue on that date. It may still matter if the learner says missing it has a consequence. When a source supplies only a date for a hard deadline and no time, treat it as due by the end of that local date in the Scheduler's selected time zone, unless the source or learner specifies an earlier boundary. Do not invent a clock time. For deadline-bound obligations, assess both each task and the **combined workload competing for the same future capacity**. A per-task check alone is unsafe: several tasks may each appear to fit before Friday while their combined effort does not.

For every upcoming hard deadline (and every domain-supplied learning due point that has a meaningful time boundary), calculate a cumulative feasibility margin:

`remaining_capacity_margin = usable_available_time_before_deadline - known_estimated_work_due_by_deadline`

Where:
- usable available time is the sum of each date's single capacity ceiling before the explicit unplanned margin, after fixed events and existing reservations. For each date, the ceiling is the lower of usable clock-window duration (if supplied), reported available minutes (if supplied), the learner-set daily time ceiling (if supplied) and supported sustainable capacity (if available). Where windows and a reported minutes amount both exist, use the lower value rather than adding them. A date-level minutes amount supports a workload budget only; it does not create a clock-time slot;
- known estimated work is the remaining effort of all distinct obligations due by that date, including source-supplied learning work with a due point;
- each underlying obligation is counted once, even if it has several planned work pieces or sessions.

Interpret the result:
- **Negative margin:** known work already exceeds the capacity ceiling even before the unplanned reserve is protected. The workload is infeasible as currently understood; the Scheduler must identify which obligations or assumptions need attention.
- **Margin smaller than the safety threshold:** the plan is fragile. The threshold is the sum of explicit unplanned margins before the deadline plus any separately evidenced estimate-error allowance.
- **Margin at or above the safety threshold:** the known workload appears feasible under the current estimates, subject to availability and estimates remaining valid.
- **Unknown effort or availability:** the cumulative result is uncertain, not safe. Do not omit the unknown obligation from the explanation or silently treat its effort as zero.

Do not subtract the explicit unplanned margin twice. It is removed from each day's allocatable budget for placement, and it is compared with the gross cumulative margin in this deadline check. Any additional estimate-error allowance must come from comparable estimation history; do not invent a universal percentage. If there is not enough history to quantify that error, label the result provisional and preserve the uncertainty. A fragile result should trigger reconsideration of the scope, a scoping action or an explicit warning; it must not be presented as safe. A first version can use transparent minute totals and qualitative confidence labels; it does not need a probability model.

Calculate each upcoming deadline as a separate cumulative view. Do not add the margins from different deadlines together: their time windows overlap, so doing so would count the same capacity repeatedly. This cumulative check is a feasibility warning, not the priority formula. It tells the Scheduler whether delay is becoming dangerous and prevents each task from being assessed as if it had exclusive access to the same free time. It does not by itself decide which obligation to do first.

Classify deadline feasibility as:
- **At risk:** the cumulative workload margin is negative or smaller than the required reserve; known work may not fit safely before the deadline.
- **Due soon, with room:** the deadline is approaching and the cumulative margin still protects the required reserve.
- **No immediate deadline pressure:** there is ample realistic capacity before the deadline.
- **Uncertain risk:** effort, availability or another decisive input is unknown or too weak to establish whether the deadline is safe.
- **Overdue:** the hard deadline has passed; record the fact without pretending the original deadline can still be met.

These labels describe the **state of the workload before a deadline**. The later critical/time-sensitive/flexible classification describes the **cost of missing this particular opportunity**. An at-risk workload is not automatically a last-chance action: if another realistic opportunity remains, the action may be time-sensitive but at risk. It is critical when this is the last realistic opportunity or a learning policy says delay crosses a material threshold.

For learning work, obtain the domain's own urgency judgement and preserve its evidence basis. Examples include a Memory retrieval due according to its retention policy or Exam practice made timely by an approaching assessment. A Topic activity count alone is not a learning-urgency judgement.

Then classify the **known cost of delay for this opportunity**, using both individual deadlines and the cumulative workload margin:
1. **Critical to act now:** missing this opportunity would close the last realistic chance to meet a hard deadline, or the owning learning policy explicitly indicates that waiting beyond this opportunity crosses a material learning-risk threshold.
2. **Time-sensitive:** there is a genuine near-term deadline or learning trigger, but another realistic opportunity remains. A source label such as "due now" is not automatically critical unless its policy defines a material cost to missing this opportunity.
3. **Flexible:** the work remains worthwhile, but waiting for another opportunity does not presently create material risk.

Uncertainty is **not a fourth, low-priority category**. It is a separate evidence flag. If effort, availability or a decisive source signal is unknown, the Scheduler cannot conclude that delay is safe. Keep the obligation visible as an unresolved risk and, where possible, create a bounded scoping action to resolve it. Rank that scoping action by the time available to obtain the information and the consequence of remaining ignorant—not by pretending the underlying task is flexible.

An overdue obligation is also a separate status, not an automatic priority rank. Record that the original deadline was missed, then assess the consequence of further delay and the next recovery action. Do not pretend the original deadline can still be met, and do not let the overdue label alone displace every current responsibility.

These are decision categories, not numeric scores. Store the evidence and rule that produced each classification. If source policies disagree, preserve both signals and mark the conflict; do not silently average them.

**Unknown effort or availability must never be classified as safe.** If a short scoping action could resolve uncertainty in time to change the plan, consider that action as a candidate. If it cannot resolve the issue, show the risk and ask for the one missing fact that could change the decision.

### 11.7 Phase 5 — Establish what must be protected, then compare the rest without a universal score

Do not add deadline distance, Memory forecasts, Exam marks, Topic activity, Todo importance and minutes into one weighted total. The comparison is a **partial order**: it identifies a clear winner when one candidate is genuinely no worse on the relevant dimensions, and exposes a real trade-off when it is not.

First, identify the **protected set**: actions whose delay would cross a source-supported learning threshold, miss a hard deadline, create a material cumulative feasibility problem, or neglect an unavoidable responsibility. State what boundary each item must meet and what minimum meaningful action would protect it. A protected item must receive a realistic opportunity in today's plan or a named later opportunity before its risk boundary; merely displaying it is not enough. If it cannot fit, expose the conflict and ask the learner to resolve the trade-off.

The protected set is not a blanket override of learner choice. It distinguishes "this must not quietly disappear" from "the learner must do this exact task first". When more than one protected responsibility conflicts, preserve the conflict visibly and use the same evidence/goal comparison; do not silently discard one.

For actions outside the protected set, compare credible alternatives across these dimensions:

1. **Cost of delay:** critical, time-sensitive or flexible, based on the rules above. This is an ordered signal, but it is not by itself permission to ignore a material conflict on another dimension.
2. **Supported consequence:** what actually happens if the work is delayed or not done? Include a known downstream consequence when leaving this action undone blocks dependent work. Use source facts or consequences the learner has supplied; do not invent severity, and do not count the same downstream benefit again as a separate bonus.
3. **Learner-endorsed importance and obligation status:** preserve ordinal importance and any explicit required/optional status separately. Compare importance only when values share the same meaning and scale. A required commitment is not automatically a hard deadline; it is a learner-endorsed responsibility.
4. **Explicit trade-off preferences:** the learner may state which goal or type of consequence should take precedence in recurring conflicts (for example, a major assessment over optional wider reading). Apply only preferences they have actually supplied. A preference cannot change source facts or make an impossible placement feasible. If no preference resolves the conflict, ask rather than infer a personality or hidden weight.
5. **Trajectory evidence:** repeated deferral, persistent decline in comparable learning outcomes or a growing backlog can justify reconsidering a candidate and offering a bounded intervention. The pattern must be repeated, relevant and connected to a learner-endorsed goal. It is evidence that the current plan may not be working, not an automatic urgency bonus or override. Where comparable history is absent, the trend is unknown; lack of a recorded decline is not proof that performance is stable.

Candidate A clearly dominates candidate B only when A is no worse on every decision-relevant dimension that can legitimately be compared, and is meaningfully better on at least one. A learner-defined preference ordering can resolve a remaining value trade-off without changing the shared algorithm or the source evidence. Unknown or incomparable values do not count as proof that A is no worse. An explicit learner preference may resolve a value trade-off, but it must be recorded as the reason; do not silently infer a weight. When the remaining uncertainty concerns only which of several safe, worthwhile options the learner would prefer, do not spend effort manufacturing certainty: expose the options and let the learner's immediate judgement resolve the choice. When uncertainty could conceal a deadline or capacity failure, it is not benign; scope the work or surface the risk before presenting the day as safe.

Apply a sensitivity check before declaring a winner: if a plausible value for a missing or uncertain input could reverse the comparison, the candidates are not yet distinguishable. Ask for the missing fact only if it could resolve the choice; otherwise show the trade-off. If the recommendation remains stronger across the reasonable values the missing input could take, it may proceed, but the uncertainty must remain visible in the explanation.

This means a critical action is surfaced and its delay cost is made explicit, but it does not automatically defeat every other learner-valued goal. If one action is more urgent while another has a materially greater consequence or protects a more important/required goal, the candidates may be incomparable. Show the strongest alternatives and explain the trade-off; let the learner choose. Do not fabricate a winner.

Only after the substantive comparison reveals no material trade-off may the Scheduler use these practical tie-breakers:
- a known prerequisite relationship or action that unblocks other work, but only as a tie-breaker when its downstream consequence has not already made a material difference in the comparison;
- meaningful progress and fit with the current opportunity;
- lower avoidable switching/setup cost.

A stable ID may be used as a final technical tie-break only when candidates are equivalent on every decision-relevant consideration. It exists for repeatability, not as a claim that one task is more valuable.
### 11.8 Phase 6 — Construct today's choice set

Do not force every candidate into one total ranking. First remove actions that are impossible, blocked or not actionable; keep them visible with the reason. Retain the protected set from Phase 5. Then construct a choice set from the remaining worthwhile candidates.

The menu should normally include different effort profiles where the work genuinely supports them:

- **Quick win:** a small, clearly finishable action with low setup cost. It is useful for momentum or a constrained day, but must not crowd out protected work.
- **Short focused burst:** a meaningful, bounded action that can make real progress in roughly 10–15 minutes when that duration is supported by the work and learner preference. It is not merely a tiny checkbox task.
- **Deeper work:** a larger or continuity-sensitive action for a learner who has the time and appetite for it. Do not offer it as though the learner has a suitable window when that is unknown.
- **Learning maintenance / time-sensitive retrieval:** a source-defined learning action whose value or delay threshold warrants a place in today's menu.
- **Scoping / unblock action:** a short action that resolves an uncertainty or prerequisite blocking better planning.

These are menu roles, not fixed quotas. Do not manufacture one of each if the learner has no suitable candidate. Do not disguise the same task as several options just to fill the menu. A task may appear in more than one effort profile only when it has genuinely different meaningful work-piece boundaries.

Keep the two views distinct: the **daily list** is the complete set of obligations and useful work relevant to today; the **choice menu** is a set of alternative ways to spend the next available work period. Menu options are not additive appointments and must not be read as a promise that the learner should complete every option. After one is chosen and attempted, refresh the menu while keeping the full daily list visible. As a first-version presentation default, show **up to three** ordinary choice options at once, selected for useful variety (for example, quick, short-burst and deeper work). Show fewer when fewer genuinely useful options exist; never pad the menu. Protected responsibilities remain separately visible and do not consume this optional-choice allowance. Build these featured options from work that can coexist with protected boundaries. Prefer one genuinely useful option from each available effort profile. If several candidates share a profile, first remove dominated candidates; then use an explicit learner preference if it resolves the choice. If they remain incomparable, choose a representative only for display consistency and make clear that it is not objectively superior. All unfeatured work remains visible in the complete daily list and can still be selected.

A choice menu is not a promise that every option can be completed today. Each option may be feasible on its own while competing with another for the same limited time. For each option, calculate whether it can coexist with the protected work and the other relevant choices. Label an option as an ordinary choice only when it leaves the protected boundaries feasible. If choosing it would displace protected work, show it as an explicit trade-off/override path and state what becomes infeasible before the learner confirms.

For each option, show:
- the concrete outcome or stopping condition;
- estimated effort or "unknown";
- why it belongs on today's list;
- whether it is protected, optional or a useful choice;
- whether it can coexist with protected work, or what it would displace;
- what is likely to happen if it is delayed;
- the best available alternative or the fact that alternatives are genuinely equivalent.

**Default selection policy:** the learner chooses among the offered feasible options. The Scheduler may highlight one suggested starting point based on fit, setup cost and current protected needs, but ordinary non-critical tasks do not require a unique algorithmic winner. If the learner chooses a different option, accept it and refresh the remaining menu after the outcome.

For most ordinary work, order has no special value once prerequisites, genuine delay costs and continuity needs are respected. In those cases, a completed meaningful task is better than spending effort optimising whether it should have been first or second. Use the learner's immediate preference to resolve the remaining choice. This is not permission to hide protected work or to fill the day with trivial tasks; the protected set and the complete daily list prevent that.

If a protected item is not chosen, do not silently mark the day successful merely because several quick wins were completed. Preserve its risk and the next realistic opportunity. If the learner's choice makes the protected work infeasible before its boundary, state that consequence plainly and ask whether they want to change the choice or accept the trade-off.

Define each offered work piece:
- keep the target finite and recognisable;
- use a source-defined unit where possible;
- use a scoping action when uncertainty blocks a responsible estimate;
- do not enlarge the work merely to fill available time;
- do not split work in a way that destroys necessary continuity.

Estimate time needed for each piece separately from its importance and learning value. Use, in order: a current learner estimate; stable comparable learner-confirmed history; a cautious domain estimate with an explicit basis; otherwise unknown. Never assign a precise duration to unknown work.

The session boundary is a limit for reassessment, not a guarantee of completion. A suggested 10–15-minute burst is an option, not a universal optimum or a compulsory timer.

### 11.9 Phase 7 — Place work and construct a provisional horizon

Place a learner-chosen action or an explicitly committed protected action only where:
- a real availability window is known;
- prerequisites are satisfied;
- the session fits the window and does not conflict with fixed events or reservations;
- planned workload remains within the evidence-supported capacity envelope;
- date/time precision does not exceed the source data.

If only the date is known, place it at date level. If no defensible slot exists, retain the action as selected but unplaced, with the reason and next useful step.

After the learner chooses and completes, stops or defers an action, refresh the remaining menu from the changed workload. The full daily list remains visible; any suggested follow-on is a suggestion, not a reservation. Do not let an old preview displace a newly arrived fact.

For a longer horizon, use the Stage 3 whole-horizon allocator to distribute work across dates using each date's own availability and constraints. This daily layer must not independently create a second future allocation. Recalculate the affected horizon when meaningful new evidence arrives, then rebuild today's projection from the revised allocation.

### 11.10 Phase 8 — Explain, record and persist

For every consequential selection, deferral, exclusion, block or unestimated result, retain enough information to reconstruct:
- the source obligation and next action;
- source facts and their freshness/type;
- constraints and availability considered;
- cost-of-delay classification and evidence;
- decisive comparisons and any unresolved trade-off;
- effort estimate, confidence and capacity assumption;
- selected placement or reason no placement was made;
- the expected outcome under the recommended path and the credible alternative, including the horizon, key assumptions and uncertainty; the unchosen path remains a forecast, never an observed fact;
- alternatives and what would change the decision;
- policy versions and stable tie-break result, if used.

Generate the learner-readable explanation and detailed audit trace from this same decision record. The explanation must not introduce a reason absent from the record.

Persist before presenting a session as ready. If persistence is partial, report exactly what committed; only persisted sessions may be started or treated as reserved. A provisional preview must remain visibly provisional. Retried writes must be idempotent: reuse stable operation/session identifiers so a retry cannot create duplicate sessions, completion events or source evidence. Where related writes cannot be atomic, record enough state to reconcile which part committed and safely resume without repeating it. If two devices create competing revisions for the same planning series, preserve both immutable records and surface the sequence conflict; never overwrite one revision merely to restore a tidy counter.

### 11.11 Phase 9 — Learn from execution and selectively replan

At session end, record the learner's outcome and timer evidence separately.

- Preserve the original plan decision.
- Append the session outcome event using a stable event/idempotency key so retrying the same learner action cannot duplicate it.
- Record timer duration as timing evidence only.
- Send learning outcomes to the owning learning source.
- Update task progress only under that task's completion rules.
- Preserve unfinished work and its original reason.
- Update comparable effort evidence only when confirmed.
- Identify which later decisions depend on changed facts.
- Rebuild only those decisions and dependent placements.

A session ending does not itself prove completion. A timer does not prove effort, progress or learning. A learner-reported offline result remains learner-reported; do not manufacture telemetry or marks. If updating the source tool and completing the Scheduler session require separate writes, a retry must reconcile the first write and must not record the same source event twice.

When information changes, identify the authoritative fact and the decisions that depend on it. If no current decision depends on it, do not rebuild the plan. Otherwise append a correction event, take a fresh source snapshot, rebuild affected decisions and dependent placements, preserve completed/stopped history, preserve active/paused work while flagging material conflicts, reconsider ready-but-not-started sessions, persist the new revision safely, and explain what changed and why.

A changed source fact can invalidate a recommendation; it does not rewrite the historical decision. A learner preference or override can change what they choose without changing the underlying evidence. Record the distinction.

### 11.12 Required result of every planning run

Every run must end with a truthful answer to these questions:

1. What responsibilities are protected today or by a stated future boundary, and why?
2. What worthwhile choices are available today, including different effort profiles where they genuinely exist?
3. Which option is suggested as a starting point, and why is that only a suggestion rather than a forced order?
4. What remains outstanding, including work that is blocked, unestimated or unplaced?
5. What uncertainty or behavioural pattern is worth asking the learner about, if any—and why now?
6. Which sessions were actually persisted and may safely be started?

If the Scheduler cannot answer one of these, it must expose the gap rather than disguise it with a confident-looking timetable.


### 11.13 Normative decision procedure — exact rules, not helper names

This is the authoritative daily decision procedure within the integrated Scheduler. The outer whole-horizon procedure is specified in Stage 3 Section 23. The words **MUST**, **MUST NOT** and **MAY** describe policy requirements for this daily layer. A helper in the pseudocode is permitted only where its rule is defined in this section. If an input is missing, the algorithm follows the stated unknown path; it does not guess.

#### 11.13.1 Decision record for one action

After deduplication, each actionable work piece \(a\) has this record:

| Field | Required meaning |
|---|---|
| \(id(a)\) | Stable source/work-piece identity; used only for deduplication and final reproducibility. |
| \(E(a)\) | Remaining effort: a defensible interval \([E_{\min},E_{\max}]\), a confirmed point estimate, or UNKNOWN. |
| \(B(a)\) | Latest meaningful boundary: hard deadline, source-defined learning threshold, commitment occurrence, or NONE. |
| \(D(a)\) | Cost of delay for the next opportunity: CRITICAL, TIME-SENSITIVE, FLEXIBLE, OVERDUE, or UNKNOWN. UNKNOWN is an evidence flag, never a low rank. |
| \(C(a)\) | Consequence of delay, stated in source terms. Compare only values on the same defined scale; otherwise INCOMPARABLE. |
| \(I(a)\) | Learner-declared importance and required/optional status, kept as separate ordinal signals. Missing is UNKNOWN. |
| \(P(a)\) | Explicit learner preference rules that apply to this particular type of conflict, or NONE. |
| \(R(a)\) | Prerequisites, continuity requirements, and whether the work can be divided without destroying its meaning. |
| \(S(a)\) | Evidence provenance, freshness and confidence for every non-empty field. |

An effort estimate is not a priority. Importance is not urgency. A deadline is not a duration. A timer is not proof of progress. These fields MUST NOT be merged into one weighted score.

**Effort rule.** Use, in order: (1) a current learner-confirmed estimate; (2) the median of sufficiently comparable learner-confirmed work, with its observed error range; (3) a domain estimate only where its source and basis are explicit; otherwise UNKNOWN. If an interval exists, use \(E_{\max}\) for safety checks and retain the interval for explanation. A single estimate without a measured error range is provisional. Never turn UNKNOWN into zero or invent a precise estimate.

**Finite-action rule.** Use the smallest meaningful source-defined unit. Otherwise use a natural unit (one question, paragraph, diagram or retrieval set). If the task is vague, offer a bounded scoping action whose stopping condition is observable. Do not fabricate subtasks or split work that requires continuity.

#### 11.13.2 Capacity and deadline mathematics

For each local planning date \(d\), calculate gross usable capacity:

\[
G_d=\min(\text{known usable availability},\text{reported available minutes},
\text{learner daily ceiling},\text{supported sustainable capacity})
\]

Omit genuinely unavailable limits from the minimum. Do not treat unknown availability as free time. Where no sustainable-capacity estimate is supported, omit that limit and mark the result provisional. If no usable availability input is known at all, capacity is UNKNOWN and no clock-time placement may be claimed.

Let \(R_d\) be an explicit learner-specified or evidence-supported unplanned margin for that date. If it exists, calculate:

\[
A_d=\max(0,G_d-R_d)
\qquad
A(t)=\sum_{d\le t}A_d
\]

If no defensible (R_d) exists, use (A_d=G_d) only for the baseline arithmetic, mark the plan provisional, and do not describe the unallocated remainder as a calibrated reserve. Structural stress tests must still be run. (R_d) is not a universal percentage and does not replace the per-scenario resilience profile in Stage 3 Section 25. (A_d) is the allocatable workload budget, not a clock-time slot. Actual placement still requires a real window. Any supplied reserve is subtracted exactly once.

For each hard boundary \(t\), let \(W(t)\) be the sum of the upper remaining-effort estimates for distinct obligations due by \(t\). Do not count sessions and their parent tasks twice.

\[
M(t)=A(t)-W(t)
\]

- If any included effort or decisive availability is UNKNOWN, feasibility is **UNCERTAIN**, even if the known-work subtotal fits.
- If all decisive inputs are known and \(M(t)<0\), the known workload is **INFEASIBLE** under the current capacity assumptions.
- If all decisive inputs are known and \(M(t)\ge0\), the aggregate workload is **FEASIBLE** under those assumptions.
- If the margin depends on an unmeasured estimate-error allowance, label it PROVISIONAL; do not invent a percentage.
- These cumulative checks are repeated independently for each boundary. Their margins are never added together because their time windows overlap.

The cumulative sum is a necessary workload check, not a proof that indivisible tasks fit particular clock windows. Where a task has a fixed window, minimum uninterrupted duration or non-splittable requirement, test that placement separately. If the exact placement cannot be established, return UNPLACED/UNCERTAIN rather than claiming feasibility.

#### 11.13.3 Protection: an explicit test

An obligation is **protected** only when at least one of these tests is true:

1. **Source-defined learning boundary:** its owning learning policy explicitly says that missing the next opportunity crosses a material retention or assessment-risk threshold.
2. **Last realistic deadline opportunity:** delaying it past the current opportunity leaves no verified sequence of later opportunities that can complete its remaining meaningful work before its hard deadline.
3. **Unavoidable dated responsibility:** the source identifies a genuine required occurrence or consequence that must be met today. A generic Todo, high importance label or preferred date alone does not qualify.
4. **Known cumulative infeasibility:** it belongs to a set of obligations competing for a boundary whose known combined work exceeds allocatable capacity. Protect the whole conflicting set from silent omission; do not pretend the algorithm has solved which one can be sacrificed.
5. **Decisive unknown risk:** a hard-boundary obligation has unknown effort or availability and the unknown could change whether it fits. Protect the *risk-resolution step* (a bounded scope/estimate request) where one can still resolve it in time; keep the underlying obligation visible as unresolved risk.

To test “last realistic opportunity”, remove the current opportunity from the capacity profile and rerun the same cumulative and actual-window checks for the affected boundary. If the remaining work no longer fits, the current opportunity is necessary. If this makes several obligations compete for the same current capacity, protect the whole competing set and ask; do not guess which one needs the slot. If the later profile still fits, name the actual later date/window and protect the obligation there instead.

For each protected obligation, record: the exact reason, evidence owner, latest safe boundary, minimum meaningful protective action, and the next verified opportunity (if one exists).

**Today versus later.** A protected obligation belongs in TODAY'S PROTECTED WORK only if its source-defined threshold is today, its last verified opportunity is the current one, or no safe later opportunity can be established. It belongs in FUTURE-PROTECTED WORK only if a specific later date/window is known and the combined protected workload still fits before the relevant boundary. A vague statement that “there should be time later” is not a safe opportunity.

If the protected set cannot fit, the algorithm MUST:
- show every conflicting obligation and the capacity shortfall;
- distinguish known infeasibility from uncertainty;
- show the smallest meaningful actions and credible recovery choices;
- ask the learner which consequence or goal to accept, or whether to reduce/renegotiate scope;
- record the chosen trade-off and its consequence.

It MUST NOT silently drop one, invent a ranking between incomparable harms, or label the plan safe.

#### 11.13.4 Comparison: dominance, conflict, then choice

For two actions \(a,b\), compare only decision-relevant dimensions that genuinely share a meaning:

- delay class, ordered CRITICAL \(>\) TIME-SENSITIVE \(>\) FLEXIBLE; OVERDUE is assessed by the consequence of *further* delay, not treated as an automatic top rank;
- supported consequence, only on the same source-defined/comparable scale;
- learner importance, only on the same learner-defined scale;
- required/optional status, without pretending it is a hard deadline;
- explicit learner preference, only when it names this kind of conflict;
- prerequisite/unblocking effect, only if its consequence has not already been counted.

An unknown or incomparable value is not “equal” and is not evidence that either action is no worse.

\(a\) **dominates** \(b\) only if \(a\) is no worse on every comparable, relevant dimension and is strictly better on at least one, with no unresolved material dimension that could reverse the result. A learner preference may resolve a value conflict only when its stated scope matches that conflict. It cannot override a hard constraint or alter source facts.

Otherwise, the pair is INCOMPARABLE. Do not add points, infer hidden weights or use urgency as a universal trump card. Apply these rules in order:

1. Remove impossible, completed, blocked and out-of-scope actions from the *startable choices*; keep them visible with reasons.
2. Preserve all protected boundaries.
3. Remove dominated candidates only from the featured comparison set; never erase them from the complete work list.
4. Apply an explicit, relevant learner preference if it resolves the remaining conflict.
5. If the choice is still incomparable and safe, ask the learner to choose. This is a correct algorithmic result, not a failure.
6. Use prerequisite/unblocking value, current-window fit and lower avoidable setup/switching cost only when no material trade-off remains.
7. Use stable action ID only as a final reproducibility tie-break between otherwise equivalent display representatives. It is not a value judgement.

A recommendation is robust only if its advantage survives reasonable values of uncertain inputs. If a plausible value reverses the result, expose the uncertainty or ask for the one missing fact that could change the decision.

#### 11.13.5 Construct the daily list and choice menu

The **complete daily list** contains every outstanding obligation relevant to today's work or a protected future boundary, classified as:
- protected today;
- protected later, with its named opportunity;
- ordinary actionable today;
- useful but not selected/featured;
- unestimated or uncertain;
- blocked;
- unplaced;
- overdue/recovery;
- resolved/excluded, where needed to explain a change.

The **choice menu** is not a queue and its entries are alternatives for the next work period. A menu option is ordinary only if choosing it leaves today's protected boundaries feasible. For each option \(x\), test:

\[
\text{compatible}(x)=
\text{real opportunity exists}
\land
\text{prerequisites satisfied}
\land
\text{protected work still fits after }x
\land
\text{capacity/window constraints hold}
\]

If \(x\) is individually feasible but makes protected work infeasible, it is an OVERRIDE option, not an ordinary choice. State exactly what it displaces and require explicit confirmation.

Effort labels are descriptive, not priority ranks:
- QUICK WIN: meaningful finite work with low setup and an estimate of at most 10 minutes;
- SHORT BURST: a meaningful bounded action estimated at more than 10 and at most 15 minutes, where the work genuinely supports that boundary;
- DEEPER/CONTINUITY: work estimated above 15 minutes or requiring a longer uninterrupted opportunity.

Learning-due and scope/unblock are **tags**, not extra effort profiles. They may apply to any of the three profiles. This keeps the menu to three comparable effort shapes rather than inventing five competing categories.

The 10- and 15-minute boundaries classify presentation only; they do not determine value. Learner-configured focus preferences may refine the labels, but may not make an impossible option feasible.

Show up to three ordinary featured options: at most one QUICK WIN, one SHORT BURST and one DEEPER/CONTINUITY option. Within each profile, remove dominated candidates; then apply a relevant explicit preference. If several incomparable candidates remain, select the lowest stable ID for display reproducibility and label it “one suitable option”, not “the best”. All other candidates remain visible and selectable in the full list. Do not pad empty profiles or duplicate an action. Sort the complete list by status group (protected today, protected later, ordinary actionable, uncertain/unestimated, blocked/unplaced, overdue/recovery), then by earliest relevant boundary, then stable action ID. This is display order only; it does not override the partial-order decision or imply that every earlier row must be completed first.

A suggested start is produced only when:
- exactly one protected action must use the current opportunity; OR
- the learner has an explicit applicable preference; OR
- one ordinary option dominates the other safe options and clearly fits the current opportunity better.

Otherwise return NO SUGGESTED START. In particular, if two protected actions compete or ordinary options are incomparable, show the conflict/options and let the learner decide. The learner's selection is an input, not non-compliance.

#### 11.13.6 Repeated-pattern messages

A behavioural callout is eligible only when all are true:
- the same learner-endorsed task has at least two distinct recorded deferral/choice occasions;
- lower-consequence work was selected on those occasions;
- the task's boundary or learner-valued goal is materially affected, or its comparable learning outcome/backlog is worsening;
- no already-known competing priority, intentional light-day choice, interruption or missing/offline-work evidence adequately explains the pattern;
- the message has not already been shown for the same unchanged evidence pattern within its cooldown.

The message states the observed pattern, not a motive, and asks for correction/context. Example: “The Biology essay you marked important has moved back twice while smaller tasks were completed. Is that deliberate prioritisation, or is starting it proving difficult?” If the learner says they are tired or intentionally taking a light day, reduce optional work and respect that context. If they identify start friction, offer a smaller first step. If the interpretation is wrong, correct the model. Screen inactivity alone never qualifies.

Acknowledge improvement only against a comparable personal baseline and a meaningful outcome (for example, fewer repeated deferrals without worse backlog or learning outcomes). Never infer improved capacity from one unusually productive day or automatically increase workload.

#### 11.13.7 Complete pseudocode

\`\`\`text
BUILD_TODAY_MENU(snapshot, policy, learner_context):
    if any required source failed to load:
        mark that source UNKNOWN; never treat it as an empty source

    obligations = NORMALISE_AND_DEDUP(snapshot)
    actions = MAKE_FINITE_MEANINGFUL_ACTIONS(obligations)
    add bounded scope actions only for decisive unknowns

    for each date d:
        G[d] = minimum of known usable availability and supported caps
        A[d] = max(0, G[d] - explicit_reserve[d])

    for each hard boundary t:
        W[t] = sum upper remaining effort for distinct obligations due by t
        if decisive effort/availability unknown: feasibility[t] = UNCERTAIN
        else if sum(A[d] for d <= t) < W[t]: feasibility[t] = INFEASIBLE
        else: feasibility[t] = FEASIBLE

    for each action a:
        derive delay class from its exact boundary and owning source policy
        preserve consequence, importance, required status and preferences separately
        preserve unknowns and evidence provenance
        test dependencies, actual opportunities and continuity

    protected = actions passing one or more explicit protection tests
    for each protected action:
        find latest safe boundary and minimum meaningful protective action
        verify any named later opportunity against combined protected workload
        if no safe later opportunity is proved: classify as protected today

    if protected work conflicts or cannot fit:
        show full conflict, shortfall, uncertainty and recovery choices
        do not select a sacrifice automatically

    daily_list = all relevant obligations with truthful status and reason
    startable = actionable actions with real opportunity and satisfied prerequisites
    compatible = options that preserve protected boundaries and shared capacity
    overrides = individually feasible options that would displace protected work

    for each pair in compatible:
        calculate dominance using only comparable dimensions
    remove dominated items from featured candidates, not from daily_list
    classify remaining candidates by genuine effort profile
    choose up to one stable display representative per available profile
    apply explicit preference where its scope matches
    label unresolved representatives as examples, not winners
    keep every unfeatured candidate in daily_list

    if exactly one protected action must use this opportunity:
        suggested_start = that action
    else if one ordinary option clearly dominates and fits:
        suggested_start = that option
    else:
        suggested_start = NONE

    message = evaluate repeated-pattern rule using recorded evidence and cooldown
    acknowledgement = evaluate comparable positive-outcome rule
    record inputs, rules, conflicts, options, exclusions, uncertainty and policy version
    persist decision idempotently
    return daily_list, protected_set, menu, overrides, suggested_start, messages

HANDLE_CHOICE(option):
    refresh source snapshot before committing if material facts may have changed
    if option is ordinary and remains compatible:
        persist chosen session idempotently
    else if option is override:
        show displaced protected work and exact consequence
        require explicit confirmation
        if confirmed: persist override and session idempotently
        else: leave plan unchanged
    else:
        explain why option is no longer feasible and refresh menu

HANDLE_OUTCOME(event):
    preserve original decision and learner choice
    record completion/progress/stop/unknown with correct evidence type
    update source-owned learning/task evidence only through its owner
    revise effort history only from comparable confirmed evidence
    rebuild only decisions dependent on changed facts

HANDLE_CONTEXT_RESPONSE(response):
    record learner statement separately from observed evidence
    update only the stated preference, goal or constraint
    if light day/tired: reduce optional load
    if start friction: offer smaller meaningful first step
    if task unclear: scope it
    if interpretation disputed: inspect and correct evidence
    never store an inferred motive as fact
\`\`\`

#### 11.13.8 What the algorithm can and cannot claim

For identical source snapshots, learner context and policy versions, the procedure is deterministic: it returns the same classifications, protected set, menu representatives, explanations and message eligibility. The learner's later choice is a new input and may legitimately produce a different next plan.

It is not mathematically optimal for every student's life. No algorithm can infer an unreported priority, guarantee uncertain effort, or objectively compare unlike human values without an agreed value rule. The correct output in those cases is an explicit uncertainty or a question—not a fabricated optimum.

The policy is judged against the scenario oracles in Section 11.14 and the hand calculations in the stress-test document. A policy change is accepted only if it fixes a demonstrated failure without breaking an invariant or worsening another important outcome. Simpler rules win when they explain the same cases.

### 11.14 Scenario-derived policy: expected behaviour before implementation

The algorithm must be judged against scenarios with an explicit expected result. These are policy test cases, not stories written after the code exists. A candidate rule is accepted only when it produces the expected behaviour across the scenario and its relevant variations.

| Scenario | Expected defensible behaviour |
|---|---|
| Several ordinary tasks are all feasible and none has material delay risk | Offer a varied choice set. Do not pretend there is one objectively correct order. |
| One task is a quick win; another is a meaningful 10–15-minute challenge | Offer both when worthwhile. The learner may choose the quick win without being treated as avoiding work. |
| A protected task is at risk, but optional work is easier | Keep the protected task visible, state its boundary and minimum useful step, and ensure it has a realistic opportunity. Do not let optional easy wins make the risk disappear. |
| The learner completes several easy tasks while repeatedly deferring the same important task | Detect the repeated pattern only when evidence is sufficient; ask a direct, contextual question rather than silently forcing the hard task. |
| The learner says today is intentionally light or they are tired | Respect the stated context, reduce optional load and preserve only realistic protected work. Do not diagnose avoidance. |
| The learner says the important task feels difficult to start | Reduce activation energy: offer a smaller first action, clarify the task or open the relevant tool. |
| The task is vague and effort is unknown | Offer a bounded scoping action if useful; do not fabricate a duration or mark the task low priority. |
| A learner completes meaningful work earlier or more reliably than their baseline | Acknowledge the specific evidence; do not automatically increase workload or praise routine activity generically. |
| The learner chooses a different feasible option from the suggested start | Accept the choice, record it without penalty, and refresh the menu after the outcome. |
| The learner's choice would make a protected deadline impossible | State the actual consequence before confirmation; preserve agency, but do not conceal the trade-off. |

The scenarios define the desired behaviour. The algorithm is the smallest explicit rule system that satisfies them without special-casing every story. When a scenario fails, identify which rule is missing or contradictory; do not patch the individual example with an unexplained exception.

### 11.15 Contextual system messages: call out patterns without pretending to know motives

The Scheduler's evidence can support a small deterministic system-message layer. This is not an AI chatbot and must not duplicate planning policy. It consumes source events, menu selections, deferrals, progress and learner corrections; it communicates a useful interpretation and offers a low-friction action.

The message system should distinguish three jobs:

1. **Pattern callout:** raise a repeated discrepancy the learner may not have noticed.
2. **Context check:** ask whether the system's interpretation is right before treating it as a diagnosis.
3. **Grounded acknowledgement:** recognise a real improvement or achievement using specific evidence, without generic praise or automatically increasing workload.

#### When a callout is justified

A callout requires a repeated, relevant pattern, not one skipped task or a period without mouse/keyboard activity. Examples include:
- the same learner-valued task is repeatedly deferred while lower-consequence quick wins are selected;
- the learner repeatedly spends recorded planning activity rearranging tasks without starting a meaningful action;
- a protected task is approaching its boundary while the learner's choices repeatedly consume the remaining opportunities;
- the learner reports a recurring start barrier or repeatedly abandons the same first step.

The system must check for competing explanations already known: other commitments, interruptions, offline work, changed priorities, an intentionally light day, or missing/incomplete telemetry. A first-version callout should require at least two distinct deferrals/choice occasions or another repeated pattern, plus evidence that the same learner-valued task is being displaced by lower-consequence work. This is a conservative trigger to ask a question, not a threshold for declaring procrastination. If competing explanations are unresolved, ask rather than assert. Time spent on a screen is not proof of attention, avoidance or inactivity.

#### Tone and example messages

Messages should be direct, specific and perceptive. They may be slightly uncomfortable because they identify a real pattern, but they must not shame, insult, manipulate or claim access to the learner's private thoughts.

Examples of the intended standard:

- **Repeated quick wins:** "You've made progress on three smaller tasks, which is useful. The Biology essay you said mattered has now been moved back twice. Is that deliberate prioritisation, or is there something about starting it that you're avoiding?"
- **Planning loop:** "Across the last few planning sessions, you've spent time reorganising the plan, but NeuroNet has no recorded start for the work. Is the plan still unclear, or has planning become easier than beginning?"
- **Possible low-energy day:** "Your recent choices have mostly been short, low-effort tasks. Is that the lighter workload you intended, or is there something important you're finding difficult to start?"
- **Protected work at risk:** "The remaining Biology window is getting tight. You can still choose another task, but doing so may leave too little time before the deadline. Do you want to protect a short Biology session now?"
- **Grounded acknowledgement:** "You completed the two tasks you carried forward this week, and the repeated Biology deferral has stopped. That's a real change in follow-through. Keep the workload steady rather than automatically adding more."

Copy must be generated from facts actually present in the decision record. If the system only knows that a task was deferred twice, it may say that; it must not claim the learner was distracted, lazy, anxious or deliberately avoiding it.

#### Ask, then adapt the intervention

Offer a small, understandable response set only when the answer changes what NeuroNet should do:
- "I'm avoiding the start" → offer a smaller first step or open the relevant activity.
- "I'm tired / today is intentionally light" → reduce optional workload and preserve only realistic protected work.
- "There's another priority" → capture the missing goal or constraint and recalculate.
- "The task is unclear or too large" → offer a scoping action or split at a meaningful boundary.
- "That's not what happened" → allow correction of the evidence or interpretation.

Do not force the learner to explain every choice. A choice of a quick win is not itself evidence of procrastination. A callout should help the learner regain agency, not make the system an authority figure.

#### Message quality and delivery rules

- Use deterministic triggers and authored templates in the first version; no generative model is required.
- Record the evidence pattern, threshold, message template/version, uncertainty and offered actions.
- Show one contextual prompt at a useful moment, not during an active session or on every app opening.
- Suppress repeated identical prompts until new evidence arrives or a defined quiet/cooldown period passes.
- Keep messages dismissible and configurable; respect quiet periods and user controls.
- Keep the visible stack bounded (the existing product direction specifies at most four concurrent messages); suppress or replace low-value messages rather than accumulating a backlog.
- Actions must be real and useful: start the small step, open the relevant tool, mark today as intentionally light, correct the context, or dismiss.
- Acknowledgement requires meaningful evidence and should be rare enough to retain meaning. Do not praise every click, routine tick or timer completion.
- Never infer mental-health states, moral character or private intent from application telemetry.

This section integrates with the existing UX/system-message workstream, which owns the shared presentation surface and broader message lifecycle. The Scheduler owns the evidence and behavioural interpretation; the message layer owns presentation, suppression and user controls.


## 12. Worked example — from workload to a protected daily menu

It is Monday. The learner has a capacity ceiling of 45 minutes today, 40 minutes on Tuesday and 40 minutes on Wednesday, after fixed events and any supported sustainable-capacity limit but before the explicit unplanned reserve. The learner reserves 10 minutes per day as an unplanned margin, so the Scheduler can allocate at most 35, 30 and 30 minutes respectively.

Outstanding work:

| Work | Due | Remaining effort | Evidence |
|---|---|---:|---|
| Memory retrieval | Today | 10 min | Memory policy says retrieval is due now and that missing this opportunity crosses a material retention-risk threshold; this is a forecast, not an observed failure. |
| Biology worksheet | Tuesday | 20 min | Learner-confirmed estimate; learner rates it as equally important as Memory but confirms there is no serious penalty if it is completed Tuesday. |
| Chemistry homework | Wednesday | Unknown | The task exists and has a hard due date, but no reliable effort estimate. |
| Maths extension | No deadline | 30 min | Learner-declared importance; flexible. |

### First: establish the shared capacity picture

Cumulative capacity before the reserve:
- By Tuesday: 45 + 40 = 85 minutes.
- By Wednesday: 45 + 40 + 40 = 125 minutes.

Cumulative allocatable capacity after the reserve:
- By Tuesday: 35 + 30 = 65 minutes.
- By Wednesday: 35 + 30 + 30 = 95 minutes.

Known work due by Tuesday is Memory (10) plus Biology (20): 30 minutes. The gross margin is 55 minutes; the explicit reserve is 20 minutes, leaving 35 minutes beyond the reserve. The Biology deadline is therefore not currently at risk on the supplied estimates, although it still needs to be completed by Tuesday.

Known work due by Wednesday is still 30 minutes, but Chemistry is also due by then and its effort is unknown. The Scheduler must **not** report a safe surplus. The cumulative result is uncertain until Chemistry is scoped or estimated.

This illustrates why the planner checks the combined workload before choosing sessions, and why unknown work remains visible rather than being treated as zero.

### Then: establish protection and today's menu

- Memory is **critical to act now** because its own learning policy says missing this opportunity crosses a material retention-risk threshold.
- Biology is **time-sensitive**, but the cumulative check shows a realistic later opportunity before its Tuesday deadline.
- Chemistry has **uncertain deadline risk**. A short scoping action can reveal its size; the underlying assignment must not be ranked as flexible merely because its duration is missing.
- Maths is flexible and has no immediate time pressure.

The Memory retrieval belongs in today's **protected set**: its source policy says that missing this opportunity crosses a material retention-risk threshold. That means it must not be crowded out or quietly carried forward. It does not mean the Scheduler should pretend to know the learner's preferred order when more than one action can still fit.

Today's full list can therefore show:
- **Protected — Memory retrieval (10 min):** complete within today's relevant retrieval opportunity.
- **Scoping option — Chemistry (effort unknown):** inspect the instructions and establish the remaining effort. Offer this only as a bounded attempt whose available time the learner can choose or confirm; do not invent a duration. The assignment itself remains due Wednesday and its total effort is unknown until scoped.
- **Deadline-bound work — Biology worksheet (20 min):** complete by Tuesday; current capacity evidence shows a later opportunity remains.
- **Deeper optional work — Maths extension (30 min):** worthwhile under the learner's stated importance, but flexible. It fits as a standalone choice, but it cannot be combined with the 10-minute protected Memory retrieval inside today's 35-minute budget. Therefore it must be labelled as an explicit override path, not as a choice compatible with all protected work.

The choice menu can offer Memory and Biology together because they fit within today's 35-minute allocatable budget. Chemistry scoping remains an option only if the learner can confirm a bounded inspection window that does not consume the Memory opportunity. Maths remains visible, but choosing it requires acknowledging that the protected Memory opportunity would be displaced. The Scheduler may suggest Memory as the starting option because its opportunity is time-sensitive; it must show the actual trade-off rather than forcing the choice. After each completed or abandoned action, refresh the menu from the new situation.

### Update after scoping

Suppose the learner spends five minutes inspecting the Chemistry instructions and confirms that the remaining work is approximately 45 minutes. The report is recorded as learner-confirmed, not as automatically observed effort.

Known work due by Wednesday is now:
- Memory: 10 minutes;
- Biology: 20 minutes;
- Chemistry: 45 minutes;
- total: 75 minutes.

Cumulative capacity before the reserve is 125 minutes, known work is 75 minutes, and the gross margin is 50 minutes. The 30-minute cumulative reserve leaves 20 minutes of additional headroom. The Scheduler can now plan the Chemistry work across Tuesday and Wednesday, while continuing to protect the Biology deadline. It must still refresh after actual progress; the 45-minute estimate is not a guarantee.

### What if the two strongest actions are genuinely incomparable?

Suppose instead that the Biology deadline also becomes critical because Tuesday's only usable window disappears. Memory and Biology are now both critical to act in the current opportunity. If the evidence does not establish that one consequence is more serious, and their learner-declared importance points in different directions, the Scheduler must show the trade-off and ask the learner which goal to protect first.

It must not manufacture a winner by assigning arbitrary weights to a Memory forecast, a homework consequence and an importance label. Once the learner chooses, record that choice and replan the remaining work. The original evidence and the system's initial comparison remain intact.

The example demonstrates the intended sequence: **check cumulative feasibility, protect genuine time-sensitive responsibilities, offer worthwhile choices with different effort profiles, respect the learner's selection, and refresh from what actually happens.**
## 13. Why this is a defensible starting algorithm

It addresses common planning failures without assuming every learner has the same habits:
- **Vague intention:** converts "study Biology" into an actionable next piece.
- **Unbounded work:** gives the current attempt a stopping point.
- **Deadline blindness:** considers remaining realistic opportunities, not just date labels.
- **Easy-task bias:** protects consequential work while still letting the learner choose among ordinary feasible tasks; repeated displacement triggers a contextual question, not an automatic override.
- **Revision crowd-out:** compares learning and homework in one decision process.
- **False precision:** keeps unknown effort and uncertain availability visible.
- **Overplanning:** prepares a bounded daily choice set rather than a rigid queue or a fully booked calendar.
- **Activity mistaken for achievement:** separates time spent, work completed and learning evidence.
- **All-or-nothing thinking:** preserves partial progress and allows early stops or overruns.
- **No feedback loop:** uses confirmed outcomes to improve estimates and policy cautiously.

It is not yet proven optimal. It is a small, testable policy whose decisions can be inspected and challenged.

## 14. Evidence and limits

Research supports some parts of the learning policy, but it does not prove that 20-minute sessions are universally best or validate this complete algorithm.

A 2026 meta-analysis of 53 studies in authentic primary and secondary classrooms found average benefits for retrieval/testing, distributed practice and interleaving, while also finding that their effects depend on the knowledge, test format, spacing and feedback conditions. This supports context-sensitive learning policies rather than one fixed study recipe: https://link.springer.com/article/10.1007/s10648-026-10225-5

A 2021 meta-analysis found time management moderately related to academic achievement and wellbeing, and described it as structuring, protecting and adapting time. It does not establish that filling more hours causes better learning: https://pmc.ncbi.nlm.nih.gov/articles/PMC7799745/

The algorithm should be tested against actual learner outcomes, not justified by research citations alone. Useful outcomes include:
- proportion of chosen sessions that start;
- meaningful progress per session;
- deadline completion and late-work rate;
- quality of retrieval / question performance over time;
- estimate error and plan overrun;
- amount of work repeatedly deferred;
- learner-reported clarity and workload pressure;
- whether free time is genuinely protected rather than merely displaced.

## 15. Decisions to close before implementation

These are the remaining choices that materially shape the first usable baseline. The following are the recommended resolutions, not silently approved requirements.

| Decision | Recommended baseline | Why this is the simplest faithful choice | What must be tested |
|---|---|---|---|
| How to present today's plan | Show the complete daily list, a separate protected set and up to three ordinary choice options for the next work period. Highlight a suggested start only when justified; do not force a total order for ordinary feasible work. Recalculate after meaningful new evidence or the learner's selection. | The learner needs to know what matters today and have a few worthwhile ways to begin, not inherit a brittle queue. Human judgement can resolve harmless preference uncertainty. | Protected work must not disappear; options must not falsely appear jointly feasible; interruptions and new deadlines must update the list without rewriting the learner's choices. |
| Session length versus work target | Define a finite, meaningful work target first. Estimate its duration and check that it fits the available window. A learner's preferred focus length may guide the size of the piece, but time is a boundary/estimate, not the measure of success. | The goal is meaningful progress, not filling 20 minutes. This avoids arbitrary timers and allows a task to finish early or require another bounded piece. | A short task, a long task, an unknown-effort task and an overrun must all produce honest outcomes. |
| Learner-declared importance | Preserve the learner's ordinal judgement as its own signal, including unknown. Do not convert it into an apparently objective score or let it override hard deadlines, dependencies or learning urgency by itself. Use it to distinguish otherwise comparable feasible work and to reveal goals the planner may not know. | Importance is a value judgement supplied by the learner; urgency, consequence and effort are different properties. Combining them prematurely hides trade-offs. | High importance without a deadline must not vanish; low importance must not suppress a genuine hard consequence; unknown must not mean unimportant. |
| Learner trade-off preferences | Allow the learner to state an explicit ordering for recurring value conflicts. Do not infer hidden weights; if no stated preference resolves a material trade-off, show the alternatives and ask. | One shared algorithm can reflect different learner goals without pretending unlike evidence has a common numerical scale. | A stated preference must resolve only the conflict it addresses, remain editable and never change source facts or hard feasibility. |
| Capacity buffer | Use comparable, confirmed session outcomes and learner-confirmed work/effort evidence as a cautious guide, not a fixed universal percentage. Aggregate Timer history is context only, not proof of productive capacity. Plan below demonstrated sustainable capacity when uncertainty or recent volatility is high; increase only after sustained evidence. Keep availability as a hard ceiling and preserve an explicit unplanned margin. | Capacity is individual and changes with context. A fixed percentage would imply evidence we do not have. | Strong bursts must not cause overplanning; weak weeks must not permanently depress capacity; unobserved time must not count as zero effort. |
| Shared learning signals | Keep source-native evidence and explanations. The planner receives only decision-relevant outputs from Memory, Exam Questions and Topics, each labelled as forecast, observed result, learner report or activity evidence. No universal learning score in the first version. | A forecast, a marked answer and a revision event do not measure the same thing. Source tools own educational diagnosis; the Scheduler coordinates their outputs. | Missing, stale, incomparable and conflicting evidence must remain visible and must not be flattened into false certainty. |


### Parameters that require measurement, not more conceptual expansion

The decision structure is now explicit. Some numerical values cannot be defended from theory alone and should be treated as implementation parameters to test, not reasons to keep expanding the design:

- **Unplanned reserve:** start from an explicit learner-controlled setting or a clearly labelled conservative default. Adjust cautiously from actual overruns and interruptions; do not impose a universal percentage.
- **Sustainable-capacity estimate:** use comparable, confirmed session outcomes and learner-confirmed work evidence. Do not use unattributed Timer totals as productive capacity. If there is not enough history to support an estimate, omit this cap and rely on declared availability, any learner-set daily time ceiling and the explicit reserve.
- **Estimate-error allowance:** derive it only from comparable estimated-versus-confirmed work. If there is insufficient history, do not invent a confidence interval; mark the feasibility result provisional and keep the reserve visible.
- **Learner preference policy:** the first version uses explicit, editable preference ordering to resolve recurring value conflicts. Numeric weights are not forbidden forever, but they should be introduced only for dimensions with a defensible common meaning; each weight and its effect must be visible, adjustable and recorded. Never use weights to make unlike source scores appear comparable.
- **Persistent-trend threshold:** require repeated, comparable evidence. One poor result, one missed session or one unusually strong week is not enough to declare a trend.
- **Default session boundary:** use a modest fallback only when the learner has not chosen a focus length and the work does not imply a better boundary. It remains subordinate to the content target.
- **Learning urgency:** each learning source must define what its due/urgency signal means. If it cannot establish that missing this opportunity crosses a material threshold, the Scheduler must not label it critical.

The first implementation should expose these assumptions, compare the simplest estimator against a transparent baseline and collect evidence. It should not delay implementation approval while trying to discover universal constants that do not exist. Reopen the conceptual model only if a measured result or concrete scenario shows that one of its rules is wrong or incomplete.
### Proposed first-version operating rule

The Scheduler should show the learner the full picture of today's work, protect genuine deadline/learning-risk boundaries, and offer up to three worthwhile ways to spend the next work period. It may suggest a starting point, but ordinary feasible work should remain the learner's choice when order has no material consequence. Each option needs a meaningful target and honest effort boundary; after the learner chooses, record the outcome and refresh the menu. The timer may inform duration evidence; it must never define whether the work was successful.

These recommendations should be challenged against the worked examples and realistic school-week simulations. If a recommendation depends on an unsupported assumption, keep it open rather than disguising it as settled. Do not add more categories or controls unless a concrete scenario demonstrates the need. No production code until the user approves the complete design.


## 16. Short instruction for future agents and the application

> Show the learner what matters today, protect genuine risks, and offer a few worthwhile ways to begin. Let human judgement choose among safe ordinary options; intervene when repeated patterns threaten important work, and never pretend to know the learner's motives. Never reward busyness over learning, fill time for its own sake, or confuse a timer with achievement.


## 17. Diagnose the cause before choosing the intervention

A decline is an observation, not an explanation. The Scheduler must not respond to every decline by adding more study time. Different causes require different actions, and the Scheduler does not own every diagnosis.

Keep the responsibility boundary clear:

- **Scheduler:** notices patterns across workload, timing, follow-through and outcomes; identifies uncertainty; chooses whether to ask, adjust the plan or route the learner to another tool.
- **Memory / Exam Questions / Topic tools:** diagnose educational errors using the actual answers, marking criteria, retrieval attempts, prerequisite relationships and learning history. They own recommendations about what to practise and how to repair understanding.
- **Learner:** can supply context unavailable to the app, correct mistaken assumptions and identify goals or constraints.

### Minimal diagnostic sequence

```text
observe a meaningful negative trend
    |
    v
check whether the evidence is valid and comparable
    |-- no / uncertain --> mark uncertainty; seek one better observation
    |
    v
check for a known external change or missing priority
    |-- yes --> update constraints / goals; replan without erasing the learning concern
    |
    v
ask the relevant source tool what the learning evidence says
    |-- insufficient practice --> protect a realistic practice opportunity
    |-- prerequisite / understanding gap --> route to prerequisite repair
    |-- errors persist despite practice --> inspect method, feedback and question fit
    |-- evidence does not show a learning gap --> do not prescribe extra revision
    |
    v
inspect execution and workload evidence
    |-- repeated non-start / deferral --> reduce start friction or redefine the first piece
    |-- repeated overruns / carried work --> reduce load or revise estimates
    |-- poor placement / interruptions --> move the opportunity
    |-- unknown / offline work --> ask only if the answer would change the plan
    |
    v
choose the smallest intervention that addresses the supported cause
    |
    v
record predicted effects, then observe whether they occur
```

This is a sequence of checks, not a forced questionnaire. Stop when there is enough evidence for a proportionate action. If several explanations remain plausible, state that uncertainty rather than inventing a diagnosis.

### Cheapest useful evidence first

Use existing evidence before asking the learner for more:

1. Check source validity: same topic or skill, comparable question difficulty and format, stable marking criteria, enough attempts.
2. Check learning evidence: retrieval success, marks lost and error categories, repeated misconceptions, prerequisite gaps, and whether feedback was used.
3. Check execution evidence: whether sessions started, what work piece was attempted, progress confirmed, deferrals, interruptions and estimate error.
4. Check workload evidence: upcoming deadlines, available opportunities, unfinished work carried forward and whether the plan exceeded realistic capacity.
5. Ask one contextual question only when the answer could distinguish between materially different actions.

Do not treat timer duration as proof of practice, a session tick as proof of learning, a missed check-in as proof of non-compliance, or one poor result as a trend.

### Diagnostic patterns and proportionate responses

| Observed pattern | Plausible explanation to test | First useful response |
|---|---|---|
| Little progress despite long elapsed time | Vague task, interruptions, start friction or unproductive method | Ask what was actually attempted; make the next piece concrete |
| Sessions completed but comparable scores unchanged | Practice may not target the error; weak feedback or prerequisite gap | Route answer evidence to the learning tool; do not simply add time |
| Repeated deferral but good results | Work may be less urgent than the model assumes, or timing is poor | Recheck priority and placement; do not manufacture a learning crisis |
| Scores decline despite frequent practice | Foundational gap, poor method, changed difficulty or measurement issue | Inspect errors and comparability before increasing practice |
| Sudden decline after a high-output period | Unsustainable workload, backlog or changed circumstances | Reduce assumed capacity cautiously; ask about context if useful |
| Learner reports substantial offline work | App evidence is incomplete | Accept the correction provisionally, update known progress and avoid penalising missing telemetry |
| Learner identifies another important priority | Missing goal, consequence or constraint | Incorporate the new information, preserve the unresolved concern and replan |

These are hypotheses, not labels for the learner. Avoid psychological or medical inference.

### Intervention quality

An intervention must name the problem it is meant to solve and the outcome that would count as improvement. For example:

- A smaller first step tests whether starting friction was the problem.
- A protected practice opportunity tests whether insufficient opportunity was the problem.
- Prerequisite repair tests whether a foundational gap was blocking progress.
- A changed session placement tests whether timing or interruptions were the problem.
- A lower workload tests whether overcommitment was undermining execution.

Record the prediction before the intervention. Afterwards distinguish:
- whether the intervention was carried out;
- whether the immediate process changed;
- whether the intended learning or workload outcome improved;
- whether another important outcome worsened.

If the intervention changes starts but not learning, it has only solved the start problem. If marks improve but the workload becomes unsustainable, it is not an unqualified success.



### When should the planner resist disagreement?

Do not give recommendations extra authority merely because the model labels them "long-term". A distant forecast can be weaker than a concrete fact about tonight. The relevant question is **how well-supported the reasoning is**, including its time horizon.

Distinguish three cases:

1. **Immediate, local recommendation.** The planner is choosing what seems most useful in the next session or short window. If the learner challenges it, give substantial weight to their immediate context and ask what the model may have missed. Unless a hard constraint or strong evidence says otherwise, adapt readily. The planner should not defend a merely convenient short-term choice as though it were a strategic necessity.
2. **Long-horizon recommendation with a credible causal path.** The planner can show how today's action protects a stated goal, prerequisite, deadline or future opportunity; why the alternative creates a material risk; and what evidence supports each step. It may maintain its recommendation through initial disagreement, while explaining the trade-off and offering a feasible alternative.
3. **Long-horizon recommendation built on weak assumptions.** A far-off benefit, vague prediction or generic claim about what is "best for the learner" is not stronger just because it concerns the future. Treat it as uncertain, invite correction and avoid overriding concrete learner context.

The strength of a recommendation should depend on:
- **Goal alignment:** is the future outcome connected to a goal or responsibility the learner actually values?
- **Evidence quality:** are the learning results, deadlines, effort estimates and constraints valid and current?
- **Causal explanation:** can the system explain the intermediate steps from this decision to the predicted consequence?
- **Alternative comparison:** has it considered a credible competing path, including its benefits and costs?
- **Uncertainty:** how much of the conclusion depends on assumptions or unknown information?
- **Reversibility and stakes:** how costly is it to be wrong, and can the decision be revisited safely?

A short-term fact can outweigh a long-term forecast. For example, a learner may know about an unrecorded practical assessment tonight. Conversely, a short-term preference does not automatically outweigh strong evidence that neglecting a prerequisite will threaten a later assessment. Neither "the user said so" nor "the algorithm predicted so" is a complete argument.

### Make disagreement understandable and resolvable

When challenged, show the reasoning in ordinary language:
- **What I recommend:** the specific action.
- **Why now:** the evidence and constraints behind the timing.
- **What I am protecting:** the stated longer-term outcome or risk.
- **What I expect under each path:** the predicted consequences of following the recommendation or choosing the alternative.
- **What could change my view:** missing facts, weak assumptions or new evidence.

Invite the learner to correct the factual inputs or explain the trade-off they see. Recalculate when a material assumption changes. If the evidence still supports the recommendation, say so plainly without pretending certainty. If both paths are reasonable, expose the trade-off and reach a shared choice rather than manufacturing a single objectively correct answer.

The purpose of transparency is not to persuade the learner to accept whatever the model says. It is to make the reasoning inspectable so that learner and system can identify where they agree, where assumptions differ and what evidence would settle the disagreement.

This creates a graduated response: **adapt readily to challenges to weak local recommendations; explain and, where justified, maintain strong strategic recommendations; revise either when better evidence arrives.** The learner remains in control of consequential actions.

### A repeatable procedure for resolving a challenged recommendation

Do not assign a single numerical "authority score" to the learner and the model. That would hide unlike things—facts, goals, evidence, preferences and uncertainty—inside an arbitrary total. Use this ordered procedure instead.

**Input:** the current recommendation, its evidence and assumptions, the learner's challenge (which may be brief or unexplained), current constraints, and the credible alternatives.

```text
1. Preserve the original decision.
   Keep the recommendation, reasons, evidence snapshot and forecast as they
   stood before the challenge. Do not rewrite history after learning the answer.

2. Identify what the challenge changes.
   A. New fact or constraint: an event, deadline, available window, completed
      work, dependency, interruption or other circumstance.
   B. Goal or value correction: the learner says the system has misunderstood
      what matters or how much it matters.
   C. Evidence correction: a result, estimate, status or source record is wrong,
      stale, incomparable or incomplete.
   D. Preference or trade-off: the learner understands the recommendation
      but would rather choose another feasible path.
   E. Unclear or unexplained rejection: the reason is not known.

   A challenge can contain more than one type. Do not force it into one label.

3. Check whether the challenge is material.
   Would accepting it change feasibility, urgency, expected consequences,
   goal alignment or the ranking of the credible alternatives?
   If not, retain it as context without pretending it changes the decision.
   If yes, update the affected input and recalculate.

4. Re-check constraints before preferences.
   A confirmed fixed event, genuine deadline, prerequisite or unavailable
   period changes what can be done. Never preserve a placement that has
   become impossible. If the learner supplies a plausible personal fact that
   the app cannot independently verify, treat it as learner-provided context;
   do not demand proof as a condition of respecting their schedule.

5. Recompare the best credible paths.
   For each path, state the important expected benefits, costs and risks.
   Include the learner's corrected goals and constraints. Separate observed
   facts from forecasts. Do not treat the unchosen path's outcome as known.

6. Test whether the original recommendation is robust.
   Ask whether it remains preferable under reasonable changes to uncertain
   assumptions, not just under the model's single best guess.
   - If a material new fact removes its basis, revise it.
   - If the recommendation depends on a weak or unverified assumption,
     reduce confidence and do not defend it as strategic necessity.
   - If one path remains clearly better supported across plausible
     assumptions and protects a goal the learner values, maintain it as
     the recommendation and explain why.
   - If the paths are close, sensitive to assumptions, or involve a genuine
     value trade-off, present the trade-off and let the learner decide.

7. Respect the learner's choice and preserve the unresolved concern.
   The learner may choose a feasible alternative even when the system still
   recommends another path. Record the choice without labelling it failure.
   If useful, identify the next opportunity to reduce the risk that remains.

8. Learn from what happens.
   Compare later observations with the original forecast and the updated
   forecast. Record which assumptions held, which failed and whether the
   recommendation policy needs correction. Never claim to observe the
   counterfactual path that was not taken.
```

### Inspectability is a condition of justified disagreement

A recommendation cannot be meaningfully challenged if the learner can see only a label such as "deadline pressure" or "weak topic" without seeing the underlying fact that produced it.

For a consequential recommendation—especially one the system intends to maintain after disagreement—the explanation must expose the decision-relevant inputs in a form the learner can correct:

- the actual date, result, estimate, status or availability fact being relied on;
- where it came from and when it was last confirmed;
- whether it is observed, learner-provided, inferred or forecast;
- any comparison or threshold applied, in plain language;
- which uncertain assumptions materially affect the conclusion;
- the credible alternative and the trade-off it creates.

Do not expose irrelevant raw data merely for volume. Show the smallest faithful set of inputs that lets the learner inspect the causal argument and correct a mistake.

**Current implementation gap (observed, not proposed behaviour):** `renderDecisionTrace` already displays both factor-level labels/contributions and the full saved `decisionInputs` as formatted JSON in an expandable panel. The learner can inspect the numerical snapshot. However, raw JSON is not a substitute for a plain-language explanation of the important fields, their sources, freshness, evidence quality and causal role. The current UI provides technical access; this redesign requires understandable, attributable and correctable presentation. Keep the detailed snapshot available as a deeper inspection layer.

Until the decision-relevant inputs are translated well enough to understand and challenge, the system should be cautious about presenting a consequential long-horizon recommendation as conclusively justified. It may state its provisional concern and point to the raw details, but must not mistake the mere presence of JSON for successful communication.

#### Current evidence is source-specific, not one universal record

The source audit shows that the current snapshots contain different kinds of evidence. A future explanation layer must preserve those differences rather than pretending every obligation has the same fields.

| Work type | Evidence currently represented | Important limit |
|---|---|---|
| Memory | Memory state snapshot; retention forecast and model/policy versions; predicted recall/forgetting risk; calibration count; recall timing; evidence references | Forecast availability and quality vary. A prediction is not an observed result or a guaranteed forgetting date. |
| Exam Questions | Selected scope; question version; attempt counts; recent score and confidence; weak skills; mark-level attempt references | Comparisons must respect question version, marking status and whether attempts are genuinely comparable. |
| Topic revision | Declared priority, weakness flag, revision count, last revision time and duration basis | A revision event is activity evidence, not proof of recall or mastery. |
| Carried-forward learning work | Original reason/time, source session IDs, planning scope and duration-estimate source | The original reason must not be silently replaced by a new generic priority label. |
| Todo tasks | Source-owned due date/state, learner-declared importance and essential override in the source projection | Date-only signals; duration and fixed time are unknown. Not every Todo appears in the current essential-work candidate set. |
| Recurring commitments | Occurrence date/status, recurrence rule and source identity | Dated responsibilities, not appointments; no time of day or duration is authored. |
| Timer history | Daily aggregate focus sessions and duration | No task or activity attribution; context only, not proof of capacity or effort on a particular obligation. |

The shared explanation layer should therefore be a **translation**, not a replacement schema for the source records. It should answer common questions—what fact matters, where it came from, how certain it is, and how it affects this decision—while allowing each source type to retain its own meaning. If a source does not provide a value, show it as unknown or unavailable; do not manufacture a comparable field.



### Learner-facing explanation contract

The explanation has one job: let the learner understand the recommendation well enough to act on it, correct a mistaken input, or disagree with the trade-off. It is not a sales pitch and it is not a dump of every internal variable.

#### The minimum explanation

For each consequential recommendation, the learner-facing explanation must answer these questions, in this order:

1. **What should I do?** Name one concrete action, its scope and the proposed time or window. Distinguish a recommendation from a confirmed appointment or obligation.
2. **Why now?** State the immediate reason this item is being raised now: due date, planned review, prerequisite, observed difficulty, carry-forward obligation or another explicit trigger.
3. **What does it protect or achieve?** Connect the action to a learner-endorsed goal or a concrete responsibility. If no such connection is known, say that the recommendation is based on local usefulness rather than inventing a strategic purpose.
4. **What evidence supports this?** Show the smallest relevant set of facts, each with its source, date or freshness, and evidence type. Use ordinary descriptions, not unexplained field names.
5. **How does that evidence lead to this choice?** Explain the causal steps between the facts and the recommendation. Separate observed facts from interpretations and forecasts.
6. **What is the reasonable alternative?** Name the best credible alternative and its main benefit and cost. Do not pretend the alternative has no value.
7. **How certain is this?** State the material unknowns and whether reasonable changes to them would change the recommendation. Use qualitative wording unless the underlying policy has a calibrated probability that genuinely means what the UI says it means.
8. **What can I correct?** Provide direct routes to correct the relevant source fact, mark it unknown, or tell the planner the missing context. A correction must update the source of truth or a clearly labelled learner-provided planning fact; it must not silently edit a derived explanation.

A short recommendation may omit sections that genuinely do not apply, but it must not omit a material uncertainty or a relevant alternative merely to sound decisive. The full evidence and numerical trace remain available as a deeper inspection layer.

#### Hand-worked example: from evidence to an understandable recommendation

The following is an illustrative test case, not a claim about the learner's real records.

**Planning context**
- The learner has a Chemistry mock in ten days and has said that doing well in it matters.
- There is one usable 30-minute window this evening.
- Two recent, marked questions assessed the same equilibrium skill: 4/10 and 5/10. Both mark schemes identify the same Le Chatelier reasoning error.
- A Biology essay plan is also outstanding, due in six days. It has not been identified as blocked or at immediate risk.
- The learner has not reported additional offline Chemistry practice.

**Decision**
Recommend one bounded Chemistry repair session in the available 30-minute window: reconstruct the Le Chatelier reasoning, then attempt one short question and check the marking criteria. Do not claim that this will guarantee improvement or mastery. Keep the Biology essay visible as the next competing item.

**What the learner should see**

> **Recommended: Chemistry equilibrium repair — 30 minutes this evening.**
>
> **Why now:** Your Chemistry mock is in ten days, and two recent marked questions on the same equilibrium skill showed the same Le Chatelier reasoning error.
>
> **What this protects:** You have said that the mock matters. Repairing this prerequisite now gives you another opportunity to practise it before the assessment.
>
> **Evidence:** The two recorded results were 4/10 and 5/10. Both mark schemes identified the same reasoning error. These are observed results from two questions, not proof that you cannot do the skill or that all your Chemistry is weak.
>
> **Why this over the alternative:** The Biology essay plan is due in six days and remains important. The Chemistry issue is more time-sensitive because it concerns a repeated error in a skill relevant to the nearer mock. The essay remains in the plan; this recommendation does not mean abandoning it.
>
> **Uncertainty:** Two questions are a small sample. If you have practised this skill successfully offline, or if the questions were not genuinely comparable, tell me and I will reconsider the evidence.
>
> **You can correct:** the question results, the skill/error classification, the mock date, your available time, or the report of offline practice.

**Why this explanation is faithful**
- It uses only facts present in the illustrative decision record.
- It distinguishes marked outcomes from the interpretation that the same error may need repair.
- It connects the action to the learner's stated goal and a real assessment date.
- It compares a real alternative without pretending Biology is unimportant.
- It states the sample-size limitation and gives concrete correction routes.
- It does not invent a probability of success, a mastery claim, or a numerical priority score.

**Challenge and re-evaluation**

Suppose the learner replies: "I did another hour of equilibrium questions yesterday and got them right; I forgot to record it."

The planner should not dismiss this report or rewrite the two saved attempts. It should capture the additional practice as learner-reported evidence, ask for a more precise result only if that would change the decision, and reconsider whether another Chemistry repair session is still the best use of tonight's window. If the learner cannot recall exact marks, record the result qualitatively rather than inventing a score. The original decision remains in history; the revised decision explains how the new information changed the recommendation.

#### Evidence must retain its meaning

Every fact used in the explanation should carry, where available:

- **Value:** the actual date, result, status, estimate or observation.
- **Origin:** the source record or learner report that supplied it.
- **Time:** when it was recorded and the period it describes.
- **Kind:** observed outcome, learner-declared fact, inferred state, model forecast or policy rule.
- **Quality:** whether it is current, comparable, complete and sufficiently supported.
- **Role:** what it changes in this decision—eligibility, urgency, priority, duration, placement or uncertainty.

These are explanatory attributes, not a demand that every source be rewritten into one giant common data model. Keep source-specific fields and semantics. If an attribute is unavailable, display “not recorded” or “unknown”; do not infer it from a neighbouring field.

Examples of faithful wording:
- “Your last recorded attempt was 8/10 on 14 December” is an observed result, if that record says so.
- “The latest result is lower than the previous one” is valid only if the attempts are comparable.
- “The retention model estimates increased forgetting risk” is a forecast, not proof that the item has been forgotten.
- “You revised this Topic twice” is activity evidence, not proof of mastery.
- “This Todo task is due today” is a date-only deadline, not a fixed appointment.
- “Timer recorded 90 minutes of focus today” is an aggregate; it does not establish which task received that time.

#### One decision record, two levels of explanation

The planner should produce a structured decision record once. The user-facing explanation and the detailed audit trace should both be projections of that same record.

The record should preserve:
- the protected set, full daily list, offered choice options, suggested start, learner-selected action (if any) and decision outcome;
- the credible alternatives actually considered;
- the decision-relevant evidence references and source versions;
- the rules, constraints and policy versions that affected the outcome;
- material assumptions and unknowns;
- the causal reasons for selection, deferral or exclusion;
- the planned date/window and any placement result;
- the learner corrections or overrides that changed the decision.

The explanation renderer may translate codes and fields into readable language. It must not invent a reason, change a score, or claim a comparison that the decision policy did not perform. If the record does not contain enough information to explain a claim, omit or qualify the claim and record the missing provenance as a design/implementation defect.

#### Correction must reach the right source

When the learner says an explanation is wrong, offer the correction that matches the error:

| What is wrong? | Correct response |
|---|---|
| Source fact is wrong (date, result, status, task detail) | Open or update the owning source record; then rebuild affected decisions. |
| Source fact is missing (offline work, unrecorded commitment) | Capture it as a learner-provided fact with its origin and time; do not pretend it was independently observed. |
| Evidence is stale or incomparable | Mark it stale/incomparable for this decision; do not silently delete history. |
| Interpretation is wrong (e.g. revision mistaken for mastery) | Correct the policy interpretation, not the historical event. |
| Goal or importance is wrong | Update the learner's stated goal/priority and reconsider affected decisions. |
| Forecast is disputed | Show its inputs, model and uncertainty; allow the learner to provide contrary evidence, but do not rewrite the observed history. |
| Learner simply prefers another feasible path | Record the choice as an override; preserve the recommendation and trade-off without penalising the learner. |

A correction should trigger replanning only when it can materially affect the current plan. Unrelated edits must not cause noisy rebuilds. The interface should state what changed and which decisions were reconsidered.

#### When the decision record is created and how it changes

A decision record belongs to a **planning revision**, not to a mutable explanation string.

Create it after the planner has read its source snapshot, applied constraints, compared candidates and selected or deferred work—but before the resulting plan is offered as ready to the learner. This ensures the explanation describes the decision that was actually made, not a later reconstruction.

Use three related records conceptually; reuse existing storage where it safely represents them rather than creating redundant tables:

- **Planning revision:** the planning scope, time window, relevant source snapshot/version references, policy versions, availability/commitment context and the protected set, full daily list, menu options, suggested start, learner selection (if any), placements and item decisions made in that revision.
- **Item decision:** why a particular work item was selected, placed, deferred, excluded or left unestimated; its relevant evidence references, assumptions, alternatives considered and explanation facts.
- **Lifecycle events:** what happened afterwards—learner correction, start, pause, completion, partial result, skip, defer, override, source change, replan or persistence failure.

The revision and item decisions are immutable once offered. Later information creates a new revision or appended event; it does not rewrite the historical explanation. A correction may make an old decision no longer appropriate, but it does not make the old decision disappear.

**Canonical algorithm reference:** Section 11.13 contains the single authoritative planning and change-handling pseudocode. It produces the protected daily list and learner-choice menu, records the suggested start and any learner selection, and refreshes the menu after material changes. Do not maintain a second, simplified `BUILD_PLAN` procedure here: duplicate pseudocode would risk drifting away from the actual policy.

The persistence and lifecycle requirements below constrain that canonical procedure. A planning revision and its item decisions must be persisted before any session is presented as ready. Only records that actually committed may be started; partial writes must be reported and safely reconciled.

This is **selective invalidation**, not "rebuild everything whenever anything changes". A source change should affect only decisions that depend on it, plus downstream choices whose feasibility or ranking can consequently change. If the system cannot prove that a decision is unaffected, it may conservatively reconsider it—but must preserve existing work safely and explain the change.

The dependency record must be explicit enough to answer: which source fact caused this decision, which decisions depend on that fact, and which later placements were affected? A vague global "data changed" flag is insufficient for reliable selective replanning.

**Important state boundaries:**

- A recommendation is not a reservation.
- A ready, persisted session may be reserved under the plan's reservation policy.
- A started or paused session is learner work in progress, not a disposable suggestion.
- Completion is a source/lifecycle event, not an inference from elapsed time.
- A correction creates new evidence or context; it does not falsify the old snapshot.
- A failed write must be visible and recoverable; it must not silently produce a plan that differs from persisted state.

#### Explanation quality rule

A learner should be able to answer, after reading the explanation:

- What is being recommended?
- Which facts made it relevant now?
- Which of those facts are observed, reported or predicted?
- Why does the recommendation follow?
- What is the strongest alternative?
- What could make the system change its mind?
- How do I correct the relevant mistake?

If they cannot answer these, the explanation is not complete, even if every raw input is technically visible.

### What makes a recommendation robust enough to maintain?

"Robust" must not mean that the model can tell a convincing story for its preferred option. Use this practical test:

A recommendation may be maintained as the clearly stronger path only when all of the following hold:

1. **Feasibility:** it remains possible after the learner's new facts and constraints are included.
2. **Goal legitimacy:** the important outcome it protects is one the learner has endorsed or is an unavoidable responsibility, not a goal invented by the model.
3. **Evidence survives review:** its key facts are current and relevant; its causal steps are explicit; and its advantage does not depend on treating uncertain estimates as facts.
4. **Sensitivity check:** modest, reasonable changes to uncertain assumptions do not reverse the conclusion. If a small change would make the alternative better, the recommendation is fragile, not robust.
5. **Trade-off check:** the alternative does not offer a clearly important benefit that the learner values and that the model has failed to account for. A genuine value trade-off cannot be settled by pretending one option dominates.

This is not a requirement that one path be best on every dimension. It is a test that the recommendation's claimed advantage is material and survives reasonable scrutiny. For example, if prerequisite practice protects an upcoming assessment across a range of plausible effort estimates, while optional work can safely move to another day, the strategic recommendation may remain stronger. If the assessment date, prerequisite link or available time is uncertain enough to reverse that judgement, the system should say so and soften its recommendation.

Use three possible conclusions, not a forced binary:

- **Robustly stronger:** maintain the recommendation, explain the evidence and trade-off, and preserve the learner's choice.
- **Sensitive or genuinely balanced:** explain what the choice depends on; ask for the missing fact only if it could resolve the uncertainty; otherwise let the learner choose.
- **No longer supported:** revise or withdraw the recommendation and explain what changed.

This procedure has several important consequences:

- **A fact can change the plan without disproving the strategic concern.** For example, an unrecorded practical tomorrow can take tonight's available time; the prerequisite weakness still needs a later opportunity.
- **A preference can change the learner's choice without changing the evidence.** The system can honestly retain its recommendation while respecting the learner's decision.
- **A correction to a goal can invalidate the recommendation's purpose.** The system must not keep optimising for a goal the learner says is not theirs.
- **A correction to evidence requires recalculation, not argument.** If the Biology results were entered incorrectly or are not comparable, the forecast must be rebuilt.
- **Unexplained rejection is not permission to nag.** Keep the uncertainty visible, avoid repeating the same unchanged prompt, and ask one useful question only when the answer could change the next decision.

The test for maintaining a strategic recommendation is therefore not "the model is confident" or "the learner gave no reason". It is: **after incorporating the challenge, does the recommendation still have a materially stronger, goal-aligned case across plausible assumptions, with no newly revealed constraint making the action infeasible?** If not, soften, revise or defer it.

## 18. Long-horizon judgement: do not mistake immediate disagreement for a failed decision

The learner experiences the next step; the planner must evaluate the path that step creates.

A recommendation should therefore be assessed over a meaningful horizon, not only by whether it feels attractive or produces an immediate reward. For consequential choices, compare plausible paths:

- the likely state of learning, obligations and deadline risk if the recommendation is followed;
- the likely state under a credible alternative;
- the intermediate steps and assumptions connecting today's choice to those later outcomes;
- uncertainty and the evidence that would change the forecast.

A decision may impose a short-term cost to protect a more important later outcome. The system should be able to explain that trade-off and maintain its recommendation when the forecast remains stronger, even if the learner initially prefers the alternative.

However, a forecast is not certainty. The learner may know an unrecorded fact; repeated disagreement may reveal a missing goal or constraint; and outcomes may falsify the model. The system should not force actions, conceal alternatives or treat its own policy as unquestionable. It should **hold its recommendation firmly, not hold the learner captive**.

When a learner overrides:
1. Preserve the original recommendation and its forecast.
2. Record the learner's reason if provided, distinguishing a new fact from a preference or uncertain explanation.
3. Recalculate with any confirmed new information.
4. If the recommendation still stands, explain why and what future consequence it is protecting.
5. Respect the learner's choice; keep the concern visible and choose the next useful opportunity.
6. Later compare the observed path with the forecast, without claiming the unchosen path's outcome is known.

Repeated overrides should trigger review of assumptions and goals, not automatic obedience and not automatic dismissal. One disagreement should not erase a well-supported long-term concern.

The planner must not optimise an abstract idea of the learner's future against the learner's actual values. Long-horizon reasoning is in service of the learner's stated goals, responsibilities and welfare; where those are unclear, ask rather than silently invent them.
