# Stage 1 — The reality model: what exists in the learner's time

Status: **proposed foundation; not approved for implementation**  
Purpose: establish a faithful model of the things that occupy, compete for, or create opportunities in a learner's time. This document defines the world the Scheduler must reason about. It does not yet define the priority formula or allocation optimiser.

## 1. Why this stage exists

The current redesign has a useful model of outstanding work, work pieces, bounded sessions, routines, fixed events and availability. However, its centre of gravity is still the work session. That is too narrow for the intended Scheduler.

A learner's day is not an empty study calendar. It already contains lessons, travel, meals, family responsibilities, appointments, rest, recreation, personal projects and other commitments. Some are fixed; some can move; some are choices; some are ongoing goals that need progress over many days. The Scheduler must reason about all of these before it can decide how much work can realistically be allocated.

The central distinction is:

> **The thing the learner wants or needs to achieve is not the same thing as the time reserved for it, and neither is the same thing as the focused session used to make progress.**

The model below keeps those concepts separate.

## 2. The basic objects

### 2.1 Time

Time is the finite resource being coordinated. It is represented as dated intervals in the learner's selected time zone.

An interval has:
- a start and end;
- a date and time-zone interpretation;
- an origin (for example, declared availability, a fixed event or a proposed allocation);
- a certainty and firmness level;
- whether it is already occupied, available, tentatively reserved or unknown.

Time must not be counted twice. Two activities cannot both consume the same interval unless the learner explicitly says they can genuinely coexist and the model accounts for any interference.

A date-level total is useful for workload arithmetic, but it is not enough to prove that a task can be placed. For example, two separate 15-minute windows do not create one continuous 30-minute opportunity when a task needs uninterrupted time.

### 2.2 Fixed event

A fixed event occupies a particular real interval and cannot ordinarily be moved by the Scheduler.

Examples:
- a lesson;
- a medical appointment;
- a meeting at an agreed time;
- a journey that must happen at a particular time.

A fixed event is not a task to complete. It consumes time and constrains placement. Its source may be a calendar, a recurring commitment or a learner entry. The Scheduler may identify a conflict or ask whether the event has changed, but must not silently move it.

A recurring fixed event is a rule that produces dated occurrences. Each occurrence occupies time independently. If one occurrence is cancelled or changed, that must not silently rewrite the recurrence rule or every other occurrence.

### 2.3 Availability

Availability is a time interval the learner has declared as potentially usable for the activities being planned.

Availability does not mean the learner must work. It means work or another chosen activity may be placed there, subject to other constraints and preferences.

Availability must distinguish:
- **confirmed availability:** the learner has declared the interval usable;
- **tentative availability:** the interval may be usable, but a condition remains unresolved;
- **unknown availability:** the Scheduler does not know whether the learner is free;
- **unavailable time:** a known conflict or explicit exclusion.

Unknown time is not free time. A free interval is not automatically productive capacity: energy, context, task suitability and the learner's chosen limits may reduce what is sensible to allocate.

### 2.4 Obligation

An obligation is an outcome or responsibility that remains to be satisfied.

Examples:
- complete a Biology assignment;
- prepare for an assessment;
- complete a due Memory retrieval;
- attend a scheduled meeting;
- make progress on an agreed recurring responsibility.

An obligation has an owner/source, an intended outcome, a current state and a rule for deciding when it is satisfied. It may have a deadline, importance, dependencies, estimated remaining effort and a reason it exists.

An obligation is not automatically a calendar event. A homework assignment may need several work periods across several days. A meeting obligation may be satisfied by attending one fixed occurrence. A Memory retrieval has source-defined learning evidence rather than a generic tick-box.

The source tool remains authoritative for facts and completion rules it owns. The Scheduler builds a planning view; it must not manufacture a second conflicting truth.

### 2.5 Goal

A goal is an outcome the learner wants to achieve over a longer horizon. It may not be an externally imposed obligation.

Examples:
- read a chosen number of pages or books by a target date;
- complete a supercurricular project;
- improve at programming;
- prepare an essay or application over several weeks;
- make sustained progress in a personal project.

A goal may have:
- a desired outcome;
- a horizon or target date;
- a measurable progress measure, if one is meaningful;
- a preferred pace or minimum/maximum cadence;
- milestones or dependencies;
- a learner-declared value;
- an optional daily or weekly allocation preference.

A goal is not automatically urgent because it exists, and it is not unimportant because it has no hard deadline. Its value can accumulate through consistent progress. Repeatedly deferring it may reduce the chance of achieving it even when no single day is critical.

Some goals are measurable in units (pages, chapters, tasks); others need milestone or qualitative evidence. The Scheduler must not invent precision where progress cannot be measured honestly.

### 2.6 Work activity

A work activity is an action that can create progress towards one or more obligations or goals.

Examples:
- answer a set of questions;
- consolidate a lesson;
- read a chapter;
- write a paragraph;
- practise a programming concept;
- attend a meeting;
- complete a household responsibility.

One activity may contribute to more than one goal, but the same progress must not be counted twice. A single activity may also satisfy an obligation while advancing a broader goal.

Activities have different properties:
- whether they can be divided;
- whether they need continuity;
- whether they can be repeated;
- whether they require a particular place, tool or other person;
- what evidence demonstrates progress or completion;
- whether delay loses an opportunity or merely moves progress later.

The Scheduler may propose a sensible next activity, but must not claim that an entire obligation is complete after a small piece of work.

### 2.7 Allocation / reservation

An allocation is a decision to reserve some time for an activity, goal, obligation or category of activity.

Examples:
- reserve 90 minutes across the week for lesson consolidation;
- protect a 45-minute window for a personal project;
- allocate two hours to homework across an evening;
- reserve Sunday afternoon for reading.

An allocation answers **how much time, over which horizon, for what purpose, and with what firmness**. It does not necessarily decide the exact clock-time placement or the internal session structure.

An allocation can be:
- **hard:** must not be displaced without explicit learner action or a genuine emergency;
- **firm:** should normally be preserved, but the learner permits negotiation;
- **soft:** a preference or intended use of time that can be moved when the trade-off justifies it;
- **aspirational:** a desired amount of progress, not a promise that the time exists.

These are proposed meanings, not yet a priority ranking. The learner's declared firmness is evidence about how negotiable an allocation is; it does not automatically determine its value or make every hard reservation feasible.

A reservation must not be confused with completed work. Reserving two hours for reading does not mean two hours were read.

### 2.8 Focus session

A focus session is a bounded period in which the learner attempts a particular activity or coherent piece of work.

A session has:
- a planned or actual time interval;
- an intended activity and scope;
- a preferred or planned focus length;
- a start, pause, resume and end state;
- optional timer evidence;
- learner-reported or observed progress;
- remaining work, if applicable.

A two-hour allocation may be divided into several sessions, for example four 25-minute sessions with breaks and transitions. It may also be one longer session if the work and learner context support continuity. The Scheduler must decide this separately from deciding that two hours should be allocated.

The session duration is not the task's total remaining effort. It is also not proof that the learner made progress.

### 2.9 Break, rest and discretionary time

These are real parts of the learner's time, not merely leftover gaps after work has been scheduled.

The model distinguishes:
- **recovery time:** time intended to support physical or mental recovery, including sleep and necessary downtime;
- **breaks:** shorter pauses within or between activities;
- **discretionary time:** time the learner may choose to spend on recreation, social activity, hobbies or doing nothing in particular;
- **unallocated time:** time not yet assigned a purpose.

These categories are not interchangeable. A five-minute break between sessions is not a substitute for adequate sleep. Unallocated time is not automatically spare capacity. Discretionary time can be negotiated in some circumstances, but the Scheduler must not assume it is worthless or freely disposable.

The Scheduler may explain the consequence of moving a discretionary reservation to meet a demanding week. It must not normalise chronic loss of sleep or essential recovery as a productivity strategy. Equally, it must not use a generic rest recommendation to veto all ambitious work. The actual trade-off belongs in the later decision model.

### 2.10 Routine and recurrence

A routine expresses a repeated intention or rule.

Examples:
- read most evenings;
- reserve a homework opportunity on weekdays;
- attend a weekly meeting;
- practise an instrument on selected days.

A routine may generate:
- fixed occurrences, if it is a genuine time-bound commitment;
- flexible allocations, if it reserves an opportunity;
- reminders or prompts, if it is only an intention.

These outcomes must not be conflated. "Meeting every Tuesday at 18:00" creates fixed occurrences. "I would like to read most evenings" expresses a flexible preference, not a set of immovable appointments.

A missed flexible occurrence does not automatically mean the underlying goal has failed. The planner may move the intended progress to another suitable opportunity, subject to the goal's horizon and remaining capacity.


### 2.11 Observed routine and planning-cycle boundaries

The Scheduler may use repeated, consented activity history to improve its estimate of the learner's normal routine. Relevant evidence can include when the learner commonly opens NeuroNet, begins a planning or study session, returns after a break, and stops using the app for the day. This evidence can help identify likely engagement windows and sensible times to prepare, present or close a planning cycle.

These observations are **behavioural evidence, not proof of availability or intention**:

- opening the app shows that the learner engaged with NeuroNet; it does not prove that the whole surrounding period is free or suitable for work;
- not opening the app does not prove that the learner is unavailable, asleep or not working elsewhere;
- an online/active signal does not mean the learner is willing or able to study;
- a gap in app activity does not mean a task was completed, abandoned or forgotten.

Infer routine boundaries from repeated patterns, not one login or one unusually late session. Separate materially different patterns where evidence supports them (for example, school days, weekends and holidays). Use robust summaries that are not dragged around by isolated outliers, retain the sample size and confidence, and allow the learner to correct or disable the inference. A declared routine or fixed commitment remains stronger evidence than a weak behavioural guess.

The planning cycle needs an explicit, revisable boundary: when the next horizon is prepared, when today's plan becomes active, and when the day is considered closed for ordinary replanning. These boundaries should be chosen from the learner's routine and the Scheduler's useful lead time—not hard-coded to midnight, the first login, or a universal morning/evening. The full local day must still be represented; a cycle boundary is an operational planning boundary, not permission to omit overnight sleep, early commitments or work that crosses midnight.

If activity history is unavailable, sparse, stale or ambiguous, preserve the uncertainty and use the learner's declared routine or ask only when the missing boundary materially changes the plan. Do not manufacture a behavioural profile from absent data. Store only the minimum activity evidence needed for this purpose, make its interpretation inspectable, and provide a clear learner correction/opt-out route.

**Current implementation boundary:** the repository's current activity stream records selected work events (card creation/revision/review and task completion) with a 90-day retention policy. The dashboard also has a last-activity record and a single locally stored session-start timestamp, but this is not a durable history of repeated app-open/app-close boundaries. Therefore the current data cannot yet support a reliable login-time routine estimate. Do not pretend otherwise or infer a daily schedule from card/task event timestamps. If this capability is later approved, it needs a deliberate, minimal session-boundary evidence contract; it must not become continuous surveillance or a hidden productivity score.

## 3. Important distinctions the model must preserve

| Do not confuse | Difference |
|---|---|
| Goal and obligation | A goal is a desired outcome; an obligation is a responsibility that must be satisfied or explicitly released. Some goals become obligations when the learner commits to them. |
| Obligation and activity | The obligation is what remains to be achieved; an activity is work that advances or satisfies it. |
| Activity and session | The activity describes the work; the session is one bounded attempt at it. |
| Allocation and session | Allocation reserves a quantity of time over a horizon; sessions divide that allocation into workable periods. |
| Fixed event and flexible reservation | A fixed event occupies a real time; a flexible reservation expresses intended use of time and may be negotiated. |
| Availability and capacity | Availability says when time may be used; capacity estimates how much useful effort is realistic within it. |
| Deadline and target date | A deadline is an externally meaningful latest point; a target date is an earlier planning aim that can be revised without falsely reporting a missed official deadline. |
| Recurrence and repetition | Recurrence generates future occurrences; repetition may simply mean doing more work towards one goal. |
| Progress and completion | Progress reduces remaining work; completion requires the source-defined success condition. |
| Planned time and actual time | Planned time is an estimate or reservation; actual time is evidence reported or measured after the event. |

## 4. Deadline and target-date vocabulary

Every date attached to work must state what it means.

- **External deadline:** the latest date/time imposed by a school, person, event or external process. Missing it may have a real consequence.
- **Learner target date:** the date the learner would like to finish by. It can be earlier than the external deadline.
- **Milestone date:** a planned intermediate point on the way to a larger outcome.
- **Review date:** a point at which the plan or estimate should be reconsidered; it is not automatically a deadline.
- **Recurring occurrence date:** the date produced by a recurrence rule.

An earlier target is useful because it creates a planning margin and encourages progress before the external deadline. It must remain visibly distinct from the official deadline. If the target is missed, the Scheduler should reassess the plan and remaining opportunity; it must not claim the external deadline has been missed.

The exact target-margin policy belongs in the later trade-off stage. This document establishes only the meanings.

## 5. Work that compounds and opportunities that expire

The Scheduler must represent whether delay changes the value or feasibility of an activity.

### 5.1 Compoundable progress

Some work can usually be moved to another suitable opportunity without losing the work already done.

Examples:
- reading towards a weekly or seasonal target;
- practising a programming skill;
- drafting an essay;
- consolidating a lesson, provided the delay does not cross a source-defined learning threshold;
- making progress on a personal project.

For this work, missing today's planned allocation may be recoverable. The remaining target can be redistributed across future opportunities. However, repeated deferral can accumulate a larger backlog, compress future capacity or reduce the quality of learning. "Recoverable" does not mean "cost-free".

### 5.2 Expiring or non-compoundable opportunities

Some opportunities exist only at a particular time or lose value if missed.

Examples:
- a meeting with another person at an agreed time;
- a live event or lesson;
- a submission portal closing;
- an appointment;
- an opportunity that cannot realistically be recreated.

These need an explicit time boundary. A missed occurrence may be unrecoverable even if another activity can be done later.

### 5.3 Time-sensitive learning

Learning work can sit between these cases. A retrieval opportunity may be repeatable, but delaying it can increase forgetting or weaken later learning. The learning source must supply its own evidence about the consequence of delay. The Scheduler must not treat every review as either absolutely mandatory today or freely movable.

The later decision model must compare the consequence of acting now with the consequence of moving the work, including whether and how the missed progress can be recovered.

## 6. Relationships between the objects

The intended relationships are:

- A **goal** may contain milestones and be advanced by several obligations or activities.
- An **obligation** may require multiple activities and multiple sessions before it is satisfied.
- An **activity** may contribute to one or more goals and may satisfy part or all of an obligation.
- An **allocation** reserves time for a goal, obligation or activity category over a defined horizon.
- A **session** is one execution of an activity within an allocated or otherwise available interval.
- A **routine** may generate fixed occurrences, flexible allocations or reminders, depending on its meaning.
- A **fixed event** occupies time and may also satisfy an attendance obligation.
- **Availability** defines candidate intervals; fixed events and existing allocations reduce the intervals that remain usable.
- **Evidence** updates progress, completion, effort estimates and future planning assumptions.

The Scheduler should derive a unified planning view from these relationships. It does not follow that every concept needs its own persisted database table. The data model should reuse authoritative source records and add only the minimum durable state required to preserve allocations, decisions and history.

## 7. A worked example: one evening, several kinds of time

Suppose the learner has an evening with these facts:

- a fixed online meeting from 18:00 to 18:45;
- dinner and travel that make 17:30–19:00 unavailable for study;
- 19:00–22:00 declared as potentially usable time;
- 45 minutes of lesson consolidation that would be valuable today, but can be moved if a more consequential demand takes priority;
- 90 minutes of homework, with one task due tomorrow and another due later in the week;
- a two-hour weekly reading target, of which 60 minutes remain;
- a personal project reservation of 45 minutes, which the learner would prefer to preserve but is willing to negotiate;
- a desire to have some discretionary time before bed.

The first task is **not** to create a 3-hour study queue. The Scheduler must represent:
1. the fixed meeting and unavailable interval;
2. the three-hour potential window, without assuming all of it should become work;
3. the separate obligations and their remaining effort;
4. the weekly reading goal and its remaining target;
5. the personal-project reservation and its firmness;
6. the value and consequences of today's consolidation opportunity;
7. the learner's discretionary-time preference;
8. the fact that allocations may be split into multiple focus sessions.

Only after this reality is represented can the later stages calculate what fits, what should be protected, what can move, what should be sacrificed, and what recovery would be needed.

If the learner completes a task faster than estimated, the remaining time becomes available for reconsideration. It is not automatically filled with another task, nor is useful progress artificially stopped just because a nominal daily target was reached. The later allocation policy must decide whether further progress is worthwhile given remaining goals, fatigue, diminishing returns and the value of finishing early.

## 8. Time accounting: the conservation rule

For any planning horizon, every known interval must be accounted for without double counting.

Before accounting, overlapping records must be reconciled into non-overlapping time intervals. For example, a declared availability window may overlap a fixed meeting; the meeting occupies that interval, so usable availability is clipped around it. A recurring event creates dated occurrences, not one continuous block. Time-zone and daylight-saving transitions must be resolved using the selected time zone; an ambiguous or nonexistent local time must not be guessed.

At a simple level:

```
known time =
    fixed events
  + unavailable periods
  + confirmed available periods
  + other explicitly classified intervals
```

Within confirmed available periods:

```
available time =
    existing hard allocations
  + proposed allocations
  + unallocated time
```

These are accounting identities, not claims that all available time is equally usable. The planner must also account for:
- breaks and transitions where they consume real time;
- uncertainty in availability;
- continuity requirements;
- setup and switching costs where supported;
- the difference between a gross window and its usable portion.

If a period is unknown, it must remain unknown rather than being inserted into either free capacity or an allocation. If an allocation is moved, the original interval must be released before the replacement is counted. If a session overruns, the actual interval must be reconciled against later allocations rather than silently overlapping them.

## 9. What the Scheduler owns and what it does not

The Scheduler owns:
- the shared planning view across work types;
- time accounting and conflict detection;
- proposed allocations and their firmness;
- allocation of work across days and permitted windows;
- conversion of allocations into bounded sessions;
- trade-off explanations, alternatives and replanning history.

Source tools remain authoritative for:
- task identity, details and completion rules;
- Memory retrieval state and learning urgency;
- Exam Question attempts, marks and marking criteria;
- Topic learning evidence;
- recurring commitment definitions and occurrence status;
- timer records and their measurement provenance;
- calendar events where an external calendar is authoritative.

The learner remains authoritative for:
- correcting personal circumstances and availability;
- declaring goals, preferences and reservation firmness;
- reporting untracked work and actual duration;
- choosing between legitimate trade-offs;
- overriding a recommendation after seeing its consequences.

The Scheduler may challenge an input when it conflicts with other evidence, but it must show the conflict and allow correction. It must not silently rewrite the source.

## 10. What this stage deliberately does not decide

This reality model does not yet decide:
- how to compare the value of homework, consolidation, reading, projects and rest;
- how much discretionary time may reasonably be reallocated in a demanding week;
- the mathematical treatment of compounding progress or expiring opportunities;
- the ideal daily or weekly workload;
- how much reserve to retain for uncertainty and interruptions;
- how to distribute a weekly allocation across days;
- how to choose exact clock-time placements;
- how to split allocations into sessions and breaks;
- how estimates and session preferences adapt from observed outcomes.

Those questions depend on the objects and relationships defined here. They belong in the next stages; adding arbitrary priority weights now would reverse the correct order of design.



## 11. Stage 1 exit conditions

This stage is ready to move forward when the model can represent, without conflation:

- [ ] fixed events and recurring fixed occurrences;
- [ ] confirmed, tentative, unknown and unavailable time;
- [ ] obligations, goals, activities and their completion/progress evidence;
- [ ] flexible allocations and their firmness;
- [ ] focus sessions as subdivisions of allocated work;
- [ ] recovery, breaks, discretionary and unallocated time;
- [ ] external deadlines, learner target dates and milestones;
- [ ] compoundable progress and expiring opportunities;
- [ ] source ownership and learner correction;
- [ ] time conservation without double booking.

The next stage should use realistic examples to determine how these objects compete and what the Scheduler should sacrifice, preserve or recover. It must not jump straight to a weighted priority score.

## 12. Reality-model checks

These checks validate that the model can describe the situation without deciding the eventual priority winner. They are deliberately about representation and time accounting.

| Situation | What the model must represent correctly | What it must not assume |
|---|---|---|
| Weekly meeting at a fixed time | A recurrence rule produces separate fixed occurrences; each occurrence blocks its real interval. | That a missed meeting can be moved to another day or that the recurrence itself was cancelled. |
| Flexible evening reading intention | A routine or goal creates a flexible opportunity/allocation, not an immovable event. | That missing one evening means the goal has failed. |
| Lesson consolidation moved to tomorrow | Today's learning opportunity, the source-defined consequence of delay, and tomorrow's possible recovery opportunity remain distinct. | That all consolidation is mandatory today or that every delay is cost-free. |
| Reading target completed ahead of pace | Progress is recorded against the long-horizon goal; future allocations can be reconsidered. | That the learner must stop making progress when a daily quota is met. |
| Homework competes with a personal-project reservation | The homework obligation and project goal remain separate; the reservation's firmness is visible and can be negotiated. | That the project is either automatically sacred or automatically disposable. |
| Task finishes faster than predicted | Actual duration and remaining obligation are updated; the released interval becomes available for replanning. | That the spare time must be filled or that the original estimate was necessarily poor based on one observation. |
| Two-hour allocation split into four sessions | The allocation totals two hours; four focus sessions and their breaks occupy the actual clock intervals. | That the two-hour allocation itself is one continuous session or that breaks are free time. |
| Assignment has no reliable effort estimate | The obligation remains visible with unknown effort and may need a scoping activity. | That unknown effort is zero or that the task can safely be deferred. |
| Learner target is a week before official deadline | Both dates are stored with different meanings; missing the target triggers reassessment. | That the official deadline has been missed when only the learner target has passed. |
| Declared availability overlaps a fixed event | The time intervals are reconciled so the event is not also counted as usable availability. | That the same minutes can be allocated to both. |

A later scenario suite must add numerical workloads and compare competing choices. That belongs to the allocation and trade-off stages; this table only checks that the world being modelled is not distorted before those decisions begin.
