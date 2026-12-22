# Stage 0 — Scheduler purpose and responsibilities

Status: **proposed baseline for review; not approved**  
Evidence baseline: PR #86 code at `66ab002518c860030c2d9e9a24af410cf19374e6`; audit explanation at PR #87 head `ee8ba592ce7be97c1d8c2ad4bea30167f0e9ac76`.

## 1. The job in one sentence

The Scheduler should help the learner decide **what work deserves attention, how much can realistically be done, and when it can be done**, across learning, homework, ordinary tasks and commitments — then keep that plan accurate as circumstances and evidence change.

It is a workload decision and coordination system. It is not merely:
- a revision recommender;
- a calendar slot filler;
- a Todo list sorted by deadline;
- a timer;
- or a collection of independent activity planners whose outputs are appended together.

It must connect those responsibilities while respecting the fact that different kinds of work have different meanings and completion rules.

## 2. What problem does it solve?

A learner has finite time and multiple overlapping responsibilities. They may have:
- Memory reviews whose usefulness changes with retrieval history and timing;
- Exam Questions that provide practice and assessment evidence;
- Topics that need revisiting or coverage;
- homework with a deadline, an expected amount of effort and possibly a mark/quality requirement;
- ordinary tasks with varying importance and due dates;
- recurring responsibilities;
- fixed appointments and unavailable periods;
- work left unfinished from earlier plans;
- uncertain estimates and incomplete information;
- a changing amount of energy or time available on a particular day.

Without coordination, each tool can make locally sensible recommendations that collectively create an impossible or badly prioritised day. The Scheduler's central responsibility is to reconcile those demands and expose the trade-offs.

## 3. Required outcomes

A successful Scheduler must provide all of the following:

### A. A complete and honest picture of outstanding work

The learner should be able to discover:
- what is outstanding;
- why it is outstanding;
- when it is due, if a due date exists;
- how important it is, if importance is known;
- how much effort it may take, if there is evidence;
- what must happen before it can be done;
- whether it is fixed-time, flexible-time, date-bound or undated;
- whether it is new, in progress, paused, completed, skipped, deferred or unresolved;
- what is known, estimated, inferred or unknown.

The Scheduler must not silently omit an obligation merely because it lacks a duration or does not fit the current learning-session data structure.

### B. A defensible decision about what matters

It must distinguish:
- hard constraints that cannot be violated;
- deadlines and consequences that make delay costly;
- importance declared by the learner or a trusted source;
- learning value and time-sensitivity;
- unfinished obligations that still need resolution;
- optional work that is worthwhile only if capacity remains.

It must not equate "due soon" with "important", "important" with "must be done this minute", or "unestimated" with "zero effort".

### C. A realistic plan

It must decide:
- which work to recommend now;
- which work to schedule later;
- which work to leave visible but unscheduled;
- which work to defer, and why;
- when a task should be split into smaller pieces;
- when an estimate is too uncertain to promise a slot;
- when capacity is insufficient and the learner must be shown the conflict.

The plan must not claim that all obligations fit when they do not.

### D. A usable execution loop

The learner must be able to act on the plan and report reality:
- start or open work;
- record progress and completion;
- pause or stop;
- correct an estimate;
- change a deadline or importance;
- defer or reject a suggestion;
- explain that the plan was unrealistic.

The next plan should learn from these updates without treating a missed recommendation as a moral failure or automatically increasing workload.

### E. Continuous reconciliation

The Scheduler must remain coherent when:
- a task is added, edited, completed, deleted or rescheduled;
- a deadline changes or becomes overdue;
- an assessment date is confirmed or corrected;
- a recurring commitment occurrence becomes due, done or skipped;
- availability or fixed events change;
- learning evidence changes the value or urgency of revision;
- a planned item is partly completed;
- the learner does not follow the plan;
- the app closes, reloads or another tab changes the underlying data.

## 4. Responsibility boundary

Proposed division of responsibility:

| Responsibility | Scheduler owns | Source tool / domain owns |
|---|---|---|
| Work identity and source | Stable planning reference, cross-source deduplication | Canonical task, question, card, Topic or commitment record |
| Meaning and completion | How completion affects the plan; what evidence is required to retire a planned obligation | Activity-specific evidence and validation (e.g. marking, retrieval result, task completion) |
| Deadlines and importance | How available signals affect urgency and trade-offs | Capture and provenance of dates / importance |
| Effort | Use, compare and calibrate estimates for planning | Raw attempts, learner-confirmed task intervals and source-specific duration evidence |
| Availability | Combine free windows, fixed events and planned work | User-authored availability and commitment details |
| Priority | Shared cross-workload decision policy | Domain-specific value signals, not a final cross-domain ordering |
| Allocation | Choose work and dates / slots under constraints | No independent post-hoc allocator should silently override the shared plan |
| Execution | Present plan, preserve progress and trigger reconciliation | Activity-specific execution and evidence |
| Explanation | Explain overall inclusion, ordering, placement, deferral and uncertainty | Explain source facts and domain-specific evidence |

This boundary is provisional. Stage 1 must refine it and identify any source tool that currently owns conflicting planning logic.

## 5. Work the Scheduler must account for

This is a coverage list, not a claim that every category must have the same data structure or be a timed block.

| Category | Examples | Minimum planning information |
|---|---|---|
| Learning retrieval | Memory Cards, Analysis nodes | Target identity, due/retention state, evidence, expected effort or unknown |
| Exam practice | Exam Questions, papers or question sets | Scope, current content version, expected effort, marks/quality evidence, deadlines or assessment relevance |
| Topic learning/revision | Topic review, coverage, weak areas | Topic identity, evidence/history, intended outcome, estimated effort if available |
| Homework / coursework | Assigned exercise, essay, lab write-up, coursework | Description, subject, due date, importance, expected effort/uncertainty, completion criteria, progress |
| Ordinary tasks | Admin, preparation, personal tasks | Description, optional due date, importance, estimate if known, state |
| Recurring responsibilities | Repeated learner commitments | Recurrence, occurrence date, completion/skip state; time/duration only if actually supplied |
| Fixed events | Lessons, appointments, travel, other unavailable time | Confirmed start/end, time zone, source and certainty |
| Carried-forward work | Unfinished planned work | Original obligation, remaining work, origin, reason, updated estimate and retirement evidence |
| Learner goals / optional work | Extra revision, enrichment, stretch tasks | Learner intent, flexibility, expected value and whether it is optional |

Homework may currently be represented as a Todo task. The redesign should not invent a duplicate "homework" database entity simply because the Scheduler needs to understand it. First determine whether the existing Task model can represent the required details and what additions, if any, are genuinely missing.

## 6. What is not the same thing

The design must preserve these distinctions:

- **Obligation vs activity:** an obligation is a reason work remains to be done; an activity is one way of doing it. One obligation may require multiple sessions.
- **Work vs event:** work consumes effort and can often move; a fixed event occupies a real interval and may only constrain availability.
- **Deadline vs scheduled time:** a date by which work must be completed is not a time slot at which the work occurs.
- **Importance vs urgency:** importance concerns consequence/value; urgency concerns the cost of waiting.
- **Estimate vs fact:** expected effort is uncertain; actual elapsed time is evidence, not automatically productive effort.
- **Selected vs scheduled:** the planner can recommend work without having a valid clock slot for it.
- **Scheduled vs completed:** assigning a slot does not mean the work was done.
- **Activity vs achievement:** recording Topic revision does not prove Topic mastery.
- **Unknown vs none:** missing duration, date, importance, availability or completion evidence must remain unknown, not silently become zero or false.
- **Deferral vs deletion:** work that does not fit remains visible with a reason and a future decision path.

These distinctions are requirements. They are not yet the final entity model.

## 7. UI reality check: current interface is narrower than the desired job

Source reviewed: `tools/scheduler.html` at the baseline commit.

The current main screen:
- calls itself "Your learning plan";
- asks the learner to choose a subject;
- asks for "Time available today (minutes)";
- offers "Build learning plan";
- shows Today, Coming up and Not yet scheduled areas;
- provides Topic recommendations and saved learning sessions;
- offers a readiness adjustment for today's discretionary workload;
- provides advanced controls for Memory / Exam selection, Topic and specification filters, paper scope, soft session target and recovery breaks;
- has availability settings and a decision-history export elsewhere in the interface.

This is a coherent learning-plan interface, but it is not yet a coherent overall-workload interface. In particular, the reviewed main flow does not visibly ask the learner to capture or triage homework, deadlines, ordinary task effort or conflicting responsibilities. Tasks are managed in their own tool and only limited projections reach the Scheduler.

This is a significant product/UI gap, not a cosmetic issue. A redesign is incomplete unless the UI provides a low-friction route from task capture to planning and from plan recommendation to completion/progress.

### UI acceptance requirements for the eventual design

The eventual UI must make it possible to:
1. Capture homework / tasks without navigating through a long planning form.
2. Set or correct a due date, importance and effort estimate where known; leave unknown values blank.
3. See which obligations are urgent, important, unestimated, blocked or optional, with understandable reasons.
4. See today's work and upcoming work across all relevant categories, not just revision.
5. Distinguish fixed events from flexible tasks and study sessions.
6. See why an item was selected, deferred, left unscheduled or excluded.
7. Correct bad assumptions directly (wrong deadline, effort, availability, importance or completion state).
8. Act on an item without losing its relationship to its source tool.
9. See overload honestly, including what will not fit and what consequence the system expects.
10. Use the interface comfortably on the supported desktop and narrow viewports.

These are acceptance requirements for the design, not a UI mock-up or implementation instruction.

## 8. Non-negotiable planning invariants

The eventual algorithm must preserve at least these invariants:

1. Never schedule work inside a confirmed fixed event or outside confirmed availability.
2. Never invent a deadline, duration, importance, fixed time or completion state.
3. Never allocate the same remaining obligation twice in overlapping plans unless the learner explicitly requests duplicate practice.
4. Never retire an obligation without its defined completion evidence or explicit learner cancellation.
5. Never treat a plan suggestion or reservation as completed work.
6. Never hide work solely because it is unestimated or currently infeasible.
7. Never silently drop unfinished work when a session is stopped, interrupted or replanned.
8. Never compare incompatible domain scores without an explicit, justified common interpretation.
9. Never claim the plan is complete when essential work remains unallocated; surface the shortfall.
10. Every material decision must have a human-readable explanation and traceable input provenance.
11. Every UI action that changes a planning input must either update the plan or clearly mark it stale.
12. Saving a plan must not leave a misleading partial revision if persistence fails partway through.

## 9. Early design diagnosis

### Confirmed weakness

The existing architecture allocates Memory and Exam candidates together, then adds Topic revision from leftover capacity. Tasks and commitments contribute limited essential-work signals but are not generally scheduled as obligations. The separate Todo finish lane is a residual suggestion mechanism, not a unified task planner.

This means the current system can fail to compare meaningful alternatives across work types. It can allocate capacity to a learning session before it has considered a homework task that may be more urgent or consequential. Conversely, simply placing every task into the same timed candidate array would also be wrong: a fixed appointment, an unestimated essay and a 10-minute Memory review have different planning semantics.

### Design direction to investigate (not yet approved)

Use a **shared planning view of all outstanding obligations**, while preserving type-specific rules for eligibility, completion, divisibility, effort estimation and time constraints. The shared model should allow the planner to compare genuine trade-offs without pretending every obligation is identical.

Do not yet decide:
- whether "obligation" is the actual persisted entity or a derived planning projection;
- whether one obligation may produce multiple work chunks;
- how priority is calculated;
- whether selection is score-based, rule-based, optimisation-based or hybrid;
- whether every suitable task should receive a timed slot;
- how uncertainty changes allocation;
- how much of the horizon is planned jointly versus day by day.

Those are later-stage decisions. The purpose of Stage 0 is to establish the job and coverage, not prematurely settle the machinery.

## 10. Exit checklist

- [x] State the Scheduler's overall job in plain language.
- [x] Inventory the categories of work and constraints it must account for.
- [x] Identify the current architecture's major coverage gap.
- [x] Identify the visible UI mismatch.
- [x] Establish baseline invariants.
- [ ] User approval of responsibility boundary and scope.
- [ ] Confirm source-tool coverage and missing input fields.
- [ ] Proceed to Stage 1: define the fundamental planning concepts and relationships.


## 11. Focused work, bounded sessions and recurring routines

A useful author-intent constraint has now been made explicit: **more hours allocated does not automatically mean more useful work completed**. Unbounded tasks can expand to consume all available time, while a short, clearly bounded session can create focus by making the available time concrete.

The design must therefore distinguish:

- **Total obligation:** the full outcome that needs to be achieved (for example, complete a homework assignment).
- **Work plan:** the remaining pieces or milestones needed to reach that outcome.
- **Work session:** one bounded period of focused effort on a piece of work.
- **Routine / recurrence:** a repeated intention or reserved opportunity to work (for example, "homework focus every weekday").
- **Deadline:** the latest acceptable completion point; not a session duration or a recurrence.

These must not be conflated. Creating a recurring Todo such as "do homework for an hour every day" can be a useful learner-authored routine, but it is not equivalent to understanding, prioritising or scheduling the actual homework obligations. If used as a workaround for missing workload planning, it merely hides the limitation: the Scheduler sees a generic hour-long task rather than the actual assignments, their deadlines, remaining effort and relative importance. The redesigned system should support routines as optional structure, but must not require the learner to manually invent recurring placeholder tasks to make homework visible to the planner.

### Bounded sessions as a first-class planning consideration

The planner should investigate dividing flexible work into focused, finite sessions. For example, a learner might choose three 20-minute sessions rather than one unbounded 60-minute block. This can:
- make the immediate task and stopping point clear;
- create a meaningful time boundary that discourages work expanding indefinitely;
- allow breaks and switching between different kinds of work;
- make progress visible across a larger assignment;
- provide repeated opportunities to reassess effort and remaining work.

However, the example is a design hypothesis, not a universal rule. The planner must not assume that every task benefits from 20-minute chunks, that three chunks are always better than one, or that splitting work has no setup/switching cost. Some work needs longer uninterrupted periods; some is naturally indivisible; some benefits from a learner-chosen short sprint. Session length should be a controllable planning parameter informed by task type, learner preference and observed outcomes, not a rigid global law.

### Requirements to carry forward

1. A task with a large or uncertain total effort may be broken into smaller sessions without pretending the whole obligation is complete after one session.
2. Each session has a clear intended scope and a finite planned duration or stopping condition.
3. The plan records progress against the underlying obligation, including remaining work; it must not create duplicate obligations for each chunk.
4. The learner can choose or override a session length, including a short focused sprint.
5. A session ending at its time boundary is not automatically failure or completion. The learner reports progress, and the remaining work is recalculated or estimated.
6. The system must avoid endless extension: when the planned session ends, it should offer a deliberate stop / continue / reassess decision rather than silently expanding the time.
7. Recurring routines may reserve opportunities for work, but the actual work selected for each opportunity should come from the current obligation set.
8. If no suitable obligation exists for a routine, the system should say so or let the learner use the time flexibly; it should not fabricate homework.
9. The planner should account for the overhead of starting, stopping, switching and resuming work where evidence or a simple user setting makes that worthwhile. Do not add a complex productivity model without demonstrated benefit.
10. A focused-session recommendation is useful only if the UI makes it easy to start, see the time boundary, record progress and stop without losing context.

### Concrete example to test later

A learner has one essay due Friday, two shorter homework tasks due tomorrow, several Memory reviews and a Topic they want to strengthen. They have 60 minutes available this evening.

A routine saying "homework for 60 minutes" does not answer:
- Which of the two urgent tasks should be done first?
- Is one task likely to take 10 minutes and the other 45?
- Should the essay be started in a 20-minute planning/drafting session?
- Is a 20-minute focused block appropriate, or does the task need longer?
- What remains after the session?
- Should a Memory review take some of the remaining capacity?
- What should happen if the learner overruns or stops early?

The redesigned Scheduler must answer these questions from the actual obligations and constraints, not from a generic recurring placeholder.

This is a focused product requirement, not a detour into general productivity philosophy. It directly affects the planning unit, effort model, allocation, execution lifecycle and UI.
