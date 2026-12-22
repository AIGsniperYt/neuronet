# Whole-life Scheduler execution contract — integrated time ownership

**Status:** definitive execution handoff for the first integrated whole-life Scheduler  
**Date:** 2026-12-21  
**Repository:** `AIGsniperYt/neuronet`  
**Design context:** PR #88, branch `design/scheduler-from-first-principles`

## 1. Corrected product definition

NeuroNet Scheduler is not a Todo list with dates, a priority queue, or a task recommender. It is a **holistic time-management and allocation system**. It takes responsibility for arranging the user's flexible day and week around fixed commitments, work, recovery, meals, transitions, movable free periods and personal activities.

The user's planning scale is approximately **four hours per day for the complete planned work-and-rest programme**. This means the programme's elapsed span includes its breaks and recovery periods. It does not mean four hours of uninterrupted work, and it does not mean four hours of work plus additional breaks. The exact split between active work and rest is adaptive and evidence-based; do not hard-code a universal ratio.

The scheduler must answer, as one coherent plan:
- What should happen, and when?
- How long should each activity take?
- Where do breaks, meals, transitions and free periods belong?
- Which periods are movable, and which are protected?
- What should move if a task overruns, finishes early, is cancelled or becomes blocked?
- How can the rest of the day and week be rearranged without violating commitments or creating an exhausting plan?
- What should happen next, based on the current actual state rather than a stale timetable?

A system that only says “do task A, then task B” is not satisfying this requirement. The clock-time arrangement and its ongoing maintenance are core scheduler responsibilities.

## 2. One timeline, one shared state

Represent the planning horizon as a set of dated intervals and activities in one canonical timeline. Every interval has an explicit state and authority. At minimum distinguish:

1. **Fixed / unavailable:** school, lessons, appointments, travel that cannot be moved, externally fixed meetings.
2. **Protected reservations:** user-declared commitments, meals, sleep, essential recovery and rest. Their firmness and movement authority are explicit.
3. **Movable free periods:** discretionary time the user has made available to the scheduler to arrange or shift. These are not silently treated as obligations or deleted; they are flexible blocks with boundaries and user preferences.
4. **Flexible work:** homework, assignments, topic learning, retrieval, exam questions, marking, projects, chores and other endorsed activities.
5. **Scheduler-created recovery and transitions:** breaks, decompression, meal gaps and task-switching intervals inserted to make the day sustainable. These consume actual clock time.
6. **Unallocated / discretionary capacity:** time deliberately left open because no further allocation is justified, or because the user has reserved autonomy over it.
7. **Unknown:** missing availability or timing. Unknown is not free time.

Intervals must not overlap. Every minute has at most one owner. Work effort, rest duration and transition duration are distinct quantities. A 25-minute work unit plus a 10-minute break occupies 35 clock minutes, not 25.

The system must preserve the distinction between:
- work demand (estimated effort remaining);
- elapsed clock time;
- active work actually completed;
- rest / transition time;
- remaining work;
- available clock windows;
- sustainable work capacity.

## 3. Daily programme and recovery responsibility

The approximately four-hour daily programme is a **work-and-rest envelope** to be arranged around fixed commitments, not a rigid four-hour timer and not a mandate to fill every day regardless of circumstances.

The scheduler is responsible for:
- distributing suitable work blocks through the programme;
- inserting recovery periods between work where appropriate;
- protecting user-defined rest and meal periods;
- avoiding long uninterrupted sequences when evidence or user preference indicates a break is needed;
- avoiding excessive fragmentation and pointless micro-breaks;
- ensuring a break is long enough to be meaningful for its intended purpose;
- keeping some discretionary margin where practical;
- adapting the amount and placement of work and rest to the day's constraints, energy evidence, task type and recent outcomes.

Use learner-specific evidence where available: preferred focus duration, observed sustainable session lengths, recovery needs, time-of-day suitability, task demands and explicit corrections. Where evidence is absent, use a conservative provisional pattern and label it provisional; do not present guessed capacity as learned fact. The user can override the plan.

Do not prescribe the same number or exact length of breaks every day. Three or four recovery periods may be appropriate in a longer programme, but the scheduler should derive the actual pattern from programme length, work-block lengths, user preferences, fixed commitments and observed outcomes. A meal is not interchangeable with a short cognitive break.

**Crucial accounting rule:** breaks are first-class scheduled intervals. They are not comments attached to work sessions, optional suggestions, or invisible buffers. They occupy the timeline and are protected according to their authority.

## 4. Movable free periods and authority

The scheduler may rearrange free periods only within the authority the user has granted. Model each interval with:
- earliest and latest permitted placement;
- duration or acceptable range;
- firmness: hard, firm, soft, or scheduler-flexible;
- whether splitting is permitted;
- whether movement requires consent;
- any adjacency or sequencing preferences;
- whether the period is recovery, discretionary time, personal activity or an availability window.

Interpretation:
- **Hard:** never move without an explicit user change.
- **Firm:** preserve unless the user explicitly consents to a named alternative.
- **Soft:** may be moved when the scheduler can explain a concrete advantage and the standing permission covers the move.
- **Scheduler-flexible:** the user has explicitly delegated arrangement within stated bounds. Reposition automatically when it improves the overall plan and remains inside those bounds.

A free period is not automatically expendable simply because work exists. Preserve meaningful personal autonomy and avoid turning all free time into work. When moving a period, retain its identity and total duration unless the user permits a change. Do not silently shorten or erase it.

## 5. Continuous execution: absorb overruns and early finishes

The published plan is a **live, revisable trajectory**, not a brittle appointment list. Actual outcomes update the remaining day and horizon.

### 5.1 Task overruns

When a task takes longer than estimated:
1. Record actual elapsed time and actual progress separately.
2. Update remaining effort from evidence; do not mechanically subtract elapsed minutes.
3. Mark the original planned end as passed and identify the real current time.
4. Preserve fixed events, hard/firm reservations and required recovery.
5. Re-optimise the remaining timeline from now, using only remaining work and remaining windows.
6. First use genuine slack or a movable free period within delegated authority.
7. Move or split flexible work only at meaningful boundaries and only if its constraints permit.
8. Protect sufficient recovery; do not automatically consume every break to save the original workload.
9. If the remaining work no longer fits, show the actual shortfall and the smallest authorised repair. Do not fabricate capacity or silently push a task into a protected period.

An overrun must not cause the scheduler to cascade every later event blindly. It should absorb the disturbance locally where possible, then propagate only necessary changes.

### 5.2 Early finishes

When a task finishes earlier than expected:
1. Record completion evidence and actual duration.
2. Release the unused interval.
3. Re-evaluate the remaining day.
4. Prefer restoring or lengthening a nearby recovery/free period when that improves sustainability or honours the user's preference.
5. Otherwise pull forward a genuinely useful next activity only if prerequisites, context and timing make it suitable.
6. Reposition flexible periods within their permitted windows.
7. Do not automatically fill every saved minute with extra work or increase the day's workload target.

The user should experience a plan that naturally absorbs early/late outcomes, not one that punishes efficiency with more work or makes every overrun a crisis.

### 5.3 Other changes

The same replan mechanism handles cancellation, newly added fixed events, changed availability, task blocking, changed deadlines, learner-requested rest and updated learning evidence. Replan from the current state; preserve completed work and the provenance of decisions. Never replay the original day as though no time has passed.

## 6. Weekly and longer horizons

The scheduler plans the **whole week jointly**, not seven independent daily lists. Weekly allocation must consider cross-day deadlines, recurring commitments, learning windows, work continuity, rest distribution, movable periods and future bottlenecks.

Use layered precision:
- **Near horizon (normally the coming seven days):** exact clock-time placement where availability is known; include work, breaks, meals, transitions, protected personal periods and deliberate free capacity.
- **Medium horizon (roughly weeks 2–6):** dated or day-part allocations, milestone pacing, recurring commitments and forecast workload. Avoid invented clock precision where availability is not yet known.
- **Long horizon:** goals, milestones, expected workload and known fixed events; expand into detailed intervals as dates approach.

The plan is rolling. Each new day, completion, overrun, early finish or changed commitment updates the same horizon. Work appearing in multiple views is one source-owned obligation, never duplicated demand.

## 7. Integrated workload

One allocator and one capacity ledger must serve:
- Todo work and homework;
- lessons and newly taught content requiring consolidation;
- canonical topic-based retrieval, reconstruction, repair and application;
- exam questions, marking and feedback;
- projects and supercurricular goals;
- recurring responsibilities and chores;
- user-endorsed exercise, hobbies and personal activities;
- protected rest, meals, transitions and movable free time.

A captured idea or reminder does not consume scheduled work capacity until explicitly converted into an actionable obligation. Missing duration remains unknown; the system must not invent it. A learning source owns its retrieval semantics and creates finite meaningful actions; the scheduler places those actions in the shared timeline. No separate Todo scheduler and learning scheduler may compete for the same minutes.

## 8. Decision and placement method

The planner must compare complete-horizon candidates, not greedily fill the earliest gap. A valid candidate must:
- have no overlap or double-counting;
- respect fixed events, authority and consent;
- preserve minimum meaningful work chunks and prerequisites;
- place work only in suitable known windows;
- include breaks, meals and transitions as real occupied time;
- stay within daily and weekly sustainable limits;
- avoid claiming unknown effort or availability as known;
- preserve rest and discretionary time according to user authority;
- retain a valid recovery path for foreseeable changes where practical.

Compare outcomes as a structured vector rather than one invented weighted score:
1. hard constraint validity;
2. external deadline and unique opportunity outcomes;
3. source-owned learning consequences;
4. latest-safe-start and future bottlenecks;
5. sustainable workload and recovery;
6. protected reservation displacement and consent;
7. endorsed goal progress;
8. disruption resilience and recoverability;
9. unnecessary switching and plan churn;
10. useful unallocated margin.

Reject invalid candidates first. Remove dominated candidates. Where material outcomes are genuinely incomparable, ask the user to resolve that specific trade-off. For ordinary reversible differences, apply disclosed standing preferences and deterministic low-stakes defaults.

## 9. Worked daily example: four-hour programme includes rest

This is a mathematical acceptance example, **not a claim about the user's real timetable**. Assume the user has delegated arrangement of a 16:00–20:00 after-school programme. School and travel are already outside this interval. No other fixed event occurs inside it.

| Time | Allocation | Clock |
|---|---|---:|
| 16:00–16:30 | Maths: meaningful problem set | 30 min |
| 16:30–16:40 | Recovery break | 10 min |
| 16:40–17:10 | Biology: reconstruct lesson content | 30 min |
| 17:10–17:25 | Longer rest / snack | 15 min |
| 17:25–17:55 | Chemistry: questions and marking | 30 min |
| 17:55–18:15 | Meal / decompression | 20 min |
| 18:15–18:45 | Homework: defined assignment section | 30 min |
| 18:45–18:55 | Recovery break | 10 min |
| 18:55–19:25 | Maths: correct errors and retest | 30 min |
| 19:25–19:40 | Rest / walk / reset | 15 min |
| 19:40–20:00 | Flexible personal project or discretionary free period | 20 min |
| **Total** | **Work 150 min + rest/meal 70 min + flexible personal/free 20 min** | **240 min** |

This demonstrates the meaning of a four-hour integrated programme. The scheduler arranges both work and recovery; it does not count 240 minutes as study. Whether 150 minutes of active work is appropriate must be calibrated to the learner and context.

### Overrun replay

Suppose Biology runs 15 minutes late and finishes at 17:25 rather than 17:10. The scheduler does not simply push every later event 15 minutes later. It evaluates the rest of the programme:

- Biology completion is recorded at 17:25.
- The planned 17:10–17:25 rest has been consumed by the overrun; the learner still needs recovery.
- Chemistry remains a 30-minute meaningful unit and the 17:55 meal/decompression period is protected.
- The scheduler may use the delegated flexible 19:40–20:00 period and/or a soft movable period to recover time, but cannot pretend 15 minutes can be recovered from a 20-minute block if that would leave no meaningful unit or violate its purpose.
- A valid revised option is to move Chemistry to 18:15 only if the meal/rest requirement is still met, move the later work within suitable windows, and explicitly expose any work that no longer fits. It must not silently remove a break or overrun the 20:00 boundary.

The point is not that one fixed rearrangement always wins. The point is that the engine recomputes the remaining day from actual state, protects recovery and authority, and reports a real compromise if no valid arrangement exists.

### Early-finish replay

Suppose Maths finishes in 20 minutes rather than 30, with the defined work genuinely complete. The released 10 minutes should normally extend the next rest or remain discretionary unless there is a clearly better suitable use. The scheduler must not automatically add another ten minutes of homework. It updates the rest of the programme while keeping the total four-hour envelope coherent.

## 10. Required integrated acceptance scenarios

The implementation must demonstrate these behaviours against actual Todo, learning, availability, recurring-event and session source projections—not only synthetic isolated policy inputs.

| ID | Scenario | Required behaviour |
|---|---|---|
| W-01 | Complete four-hour daily programme | Work, rest, meals, transitions and free periods all appear on one non-overlapping timeline |
| W-02 | Multiple recovery periods | Breaks are real occupied intervals, not advisory metadata |
| W-03 | User-protected rest | Never displaced without the required authority/consent |
| W-04 | Scheduler-flexible free period | May move within delegated bounds; identity and duration preserved |
| W-05 | Task overrun | Replan from actual time and remaining effort; preserve recovery and fixed events |
| W-06 | Early finish | Release time and reconsider rest/free time; no automatic workload inflation |
| W-07 | Overrun plus later fixed event | Local absorption where possible; otherwise honest quantified shortfall |
| W-08 | Task estimate uncertainty | Keep estimate, actual duration and remaining effort separate |
| W-09 | Weekly joint allocation | Cross-day deadlines, recurring commitments, topic windows and rest are considered together |
| W-10 | Unknown future availability | No fabricated exact clock slots |
| W-11 | Todo duration unknown | Keep visible; ask only when duration changes a material decision |
| W-12 | Recurring event with exact time | Generate dated fixed intervals without overlap |
| W-13 | Recurring event without time | Do not invent a clock interval |
| W-14 | Topic retrieval due window | Use source-owned semantics; no invented hard deadline |
| W-15 | Learning and homework compete | One shared capacity pool; no duplicate demand |
| W-16 | Indivisible task vs fragmented windows | Do not split without a meaningful permitted boundary |
| W-17 | Disruption removes a day | Replan remaining horizon chronologically from actual state |
| W-18 | Capacity overload | Quantify demand, suitable capacity and shortfall; request authorised repair |
| W-19 | Search budget exhausted | Report search incomplete, not infeasible; retain only verified valid plan |
| W-20 | No useful next action | Leave time unallocated rather than manufacturing work |
| W-21 | Repeated deferral | Evidence-qualified neutral prompt; respect refusal and cooldown |
| W-22 | Several flexible periods | Reposition globally to improve the day without violating authority |
| W-23 | Plan stability | Avoid unnecessary churn after immaterial changes |
| W-24 | Personal calibration | Adapt focus and recovery from repeated comparable evidence or explicit correction |

For small finite instances, compare the production allocator with exhaustive enumeration of the same time buckets, work units, rest intervals and constraints. Check validity, no double allocation, deadline outcomes, recovery preservation, correct non-dominance and exact shortfall. For realistic cases, compare against earliest-deadline, latest-safe-start, even-spread and greedy-earliest-fit baselines. Report quality and runtime; do not claim global optimality when search is bounded.

## 11. Existing repository reality — do not misrepresent it

PR #88 is a design/test-only handoff and does not authorise production implementation. The branch is `design/scheduler-from-first-principles`.

Known gaps recorded in the current design:
- `schedulerHorizonPlanningPolicy.js` sequences dates and reserves sessions; it is not a complete jointly optimising whole-week allocator.
- `schedulerSessionPlacementPolicy.js` uses earliest suitable placement and treats recovery breaks as advisory; this cannot guarantee globally compatible placement or first-class rest.
- The current source adapter projects Todo duration as null and recurring commitment time/duration as null.
- Existing learning evidence is source-specific; the unified cross-activity topic ledger and permanent rolling campaign are not demonstrated end to end.
- Reduced integer-unit exhaustive-versus-pruned DP evidence does not prove integrated source-to-session behaviour, realistic-scale performance or disruption recourse.

Do not describe these gaps as solved by documentation. The existing work is valuable infrastructure, not the finished scheduler.

## 12. Agent execution instructions

The receiving local agent must:
1. Read this handoff and PR #88's documents 09, 10 and 11 before changing anything.
2. Inspect the current repository head and source interfaces. Do not assume this design branch is the current implementation base.
3. Produce a concise source-to-contract gap map with exact file/function references, then proceed directly to implementation planning or implementation only within the user's authorisation.
4. Treat this document as the normative correction for daily programme semantics, rest ownership, movable free periods and overrun/early-finish behaviour.
5. Preserve existing capabilities and tests; do not reset to an old branch or revert unrelated work.
6. Build one integrated path through source projections → canonical work units/topic ledger → shared timeline/capacity → whole-week allocation → rest and free-period placement → exact sessions → live replanning → provenance.
7. Add tests at each real integration boundary and the W-01–W-24 acceptance scenarios.
8. Show hand-worked traces using the implemented decision rules, including one normal day, one overrun, one early finish and one infeasible case. Every arithmetic result must be reproducible from stated inputs.
9. Compare with baselines and an exhaustive oracle on tractable instances. Report what is proved, what is empirically supported, and what remains conditional.
10. Do not create another conceptual redesign, another milestone ladder, or another sprawling document set. Change the contract only when a concrete counterexample or source constraint requires it, and record the precise reason.
11. Do not claim implementation, tests or global optimality without actual repository evidence.
12. Keep the user's approval boundary: design documentation does not authorise production code. Obtain explicit authorisation before modifying production code, schema or UI.

## 13. Definition of done

The scheduler is not done when it can rank tasks or generate a dated list. It is done when, using real NeuroNet sources, it can produce and maintain a coherent non-overlapping weekly timeline that:
- accounts for fixed and flexible commitments;
- arranges suitable work and recovery together;
- protects and legitimately moves free periods;
- absorbs overruns and early finishes by replanning the remaining day;
- maintains learning and Todo demand in one shared allocation;
- adapts without inventing time, effort or certainty;
- exposes reasons, provenance, conflicts and shortfalls;
- is validated by hand-worked traces, exhaustive small-case comparison and integrated tests.

**Do not reopen the product definition. Build and verify this scheduler.**
