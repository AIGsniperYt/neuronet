# Scheduler rolling-horizon design — working proposal

**Status:** design draft for owner review; not an implementation contract yet.  
**Scope:** next architectural step after Scheduler v1. This document deliberately distinguishes existing source data from proposed planning semantics.  
**Safety:** no canonical task, commitment, Timer, Mindmap or learning record is to be rewritten by Scheduler. No changes to `main`, merge or deployment.

**Implementation status — 17 December 2026:** the feature branch now implements the date-specific horizon planner, confirmed weekly availability/fixed-event constraints, standalone immutable revisions (including empty plans), same-workspace atomic revision numbering, cross-revision reservations and source-watermark-based stale-plan notices. A meaningful source change does not silently rewrite a plan: Scheduler explains the change and the learner explicitly requests a rebuild. Live browser coverage includes session first-pass/stop, Memory evidence, local/off-screen/remote Todo changes, Timer history, availability changes, confirmed fixed-event add/reschedule/removal and trusted Todo due-date edits. The exact current branch head and CI evidence are recorded in docs/ADAPTIVE-LEARNING-IMPLEMENTATION-HANDOFF.md; PR #24/#10 remain unmerged and cloud round-trip remains unverified.

## 1. Why this is the next dependency

Scheduler v1 can build and execute finite subject-scoped learning sessions. It cannot yet construct a dependable plan for the learner's wider day/week because its inputs are mostly a subject, selected learning scope and a self-reported available-time ceiling.

The next step is not to add more priority weights. It is to define what the planner is allowed to infer from each source, what counts as a hard temporal constraint, and what remains a recommendation.

## 2. Existing source contracts discovered on the feature branch

### Todo tasks

The `tasks` store contains task records with a title, optional subject/subjectId, a local date-only `dueDate`, optional learner-declared importance (integer 1–5), `done`, timestamps and other UI fields. Missing/invalid importance remains unknown. `tasksModel.js` groups tasks into overdue/today/upcoming/no-date/done buckets and normalises the importance value.

**Interpretation:** a date-only due date communicates urgency / latest intended completion date. It does not provide a start time, duration or fixed calendar interval. Scheduler must not reserve a clock-time block merely because a task has a due date. Importance is a separate learner judgement, not inferred from title, subject or deadline; it cannot silently replace the due-date order. The current essential-work bridge requires both learner-declared high importance (4–5) and a valid due date today/overdue; either signal alone is insufficient.

### Recurring commitments

The `commitments` store contains recurrence rules (daily or selected weekdays, start/end date), subject context and per-date completion/skipped records. There is no time-of-day or duration in the current model.

**Interpretation:** an occurrence is a dated obligation, not a fixed appointment. It can influence workload/priority, but cannot be placed as a hard time block without additional user-authored timing information. Completion and skipped history remain owned by Todo.

### Timer

Timer state and history currently live in device localStorage. History is an aggregate by local date: focus-session count and total focus milliseconds. The active Timer state can have a label, but completed history does not retain a reliable per-activity/session link, interruption reason or task association. Stopwatch blocks are recorded when explicitly finished/dismissed and ignore sub-minute noise.

**Interpretation:** current Timer history is a coarse workload observation, not a source of fixed availability, task duration or per-learning-object evidence. Scheduler should continue to use source attempt timing where available and may use aggregate Timer history only as a clearly labelled secondary signal. Do not infer which activity consumed the recorded time.

### Mindmap

Mindmap supports manual links, including bidirectional `meta.manualLinks`, plus specialised quote-analysis and cue-to-quote/analysis links. Generic manual links are not typed or directed prerequisite edges. Cards are not currently part of the generic Connect operation.

**Interpretation:** a generic Mindmap connection must not be treated as “A must be learnt before B”. A prerequisite system needs explicit directed semantics and a way to distinguish prerequisites from association, examples, evidence and other relationships.

### Native Scheduler availability and fixed events

The learner profile now contains an account-owned Scheduler availability configuration. It is not an imported calendar: the learner explicitly selects an IANA timezone, adds recurring weekly study windows and enters one-off fixed events with exact local start/end times. A fixed event is accepted as a hard block only when its source is `learner-entered` and the learner has explicitly confirmed it.

**Interpretation:** the initial source is a small native Scheduler contract rather than calendar scraping. Weekly windows say when study is permitted; they do not require the learner to study. Confirmed events subtract from those windows. Todo due dates and untimed recurring commitments remain date-level urgency/obligation signals and never become fixed blocks. Imported/inferred events, ambiguous wall-clock times and nonexistent DST times are not guessed.

### Learning sources

Memory, exam-question and learning-session records remain canonical in their existing stores. Scheduler may read them to construct candidate actions and persist references, decisions and execution events. It must not copy prompts, mark schemes or Memory content into its own plan as a second source of truth.

## 2.1 Step A implementation checkpoint — read-only source adapters (16 December 2026)

The first read-only adapter tranche is now implemented in `src/tools/schedulerSourceAdapter.js`, with pure regression coverage in `tests/schedulerSourceAdapter.mjs` and registration in the zero-dependency runner.

- **Todo tasks:** open tasks are projected with their existing subject scope, local date-only due date and optional learner-declared importance plus explicit/unknown provenance. Overdue/today/upcoming/unscheduled/invalid-date states remain distinct. A task has no invented duration or fixed interval. A separate narrow policy admits only importance 4–5 plus a valid today/overdue due date to the essential-work classifier; the resulting candidate remains unestimated and cannot become a time block or Memory/Exam session item.
- **Recurring commitments:** recurrence rules are expanded only across an explicitly supplied date window. Today's completed/skipped state is preserved; future dates are labelled scheduled. Past uncompleted dates are not backfilled into overdue tasks. No time-of-day or duration is inferred.
- **Timer:** the existing local Timer history is exposed as daily session-count and total-focus-duration aggregates. It remains a secondary workload/capacity signal with no task, target or activity attribution; it is not fixed availability.
- **Mindmap:** generic `meta.manualLinks` become deduplicated undirected associations. They are explicitly untyped, non-blocking and never treated as prerequisites. Missing endpoints remain visible as unresolved references.

The source adapters remain read-only; canonical records stay owned by Todo, Commitments, Timer and Mindmap. The Todo projection supports a narrow essential-obligation check for high-importance tasks due today/overdue. The recurring-commitment projection now has a second downstream effect: open occurrences due today enter the essential workload as unestimated obligations, while future occurrences remain date-only preview context. Neither source receives a duration or creates a Memory/Exam learning action or timed block. Timer and Mindmap remain advisory context only. The design decisions below about fixed-event sources and typed prerequisite edges remain open gates for later steps.

**Latest validation (16 December 2026):** application/test head `e29be3279174a3ba90554081779ab578c18ba9ac`, frontend workflow #964 / run [49914434052](https://github.com/AIGsniperYt/neuronet/actions/runs/49914434052) passed 1,197 assertions with zero failures, including Todo essential-workload 6/6, essential classifier 17/17, mixed planner 21/21, all 8 Scheduler source-adapter tests, IndexedDB recovery/cross-tab and both authenticated browser acceptance flows. Qt workflow #741 / run [49914434422](https://github.com/AIGsniperYt/neuronet/actions/runs/49914434422) passed Ubuntu 24.04 and 26.04 package builds. `schedulerTool.js` saves the Todo policy version/candidate IDs plus the source-adapter summary when a learning-session planning context is persisted. Todo essential signals affect only the unestimated essential-obligation partition; they do not create timed work or change Memory/Exam candidate ordering.

## 2.2 Step B implementation checkpoint — native availability and multi-day carry-over placement (16 December 2026)

The first native temporal source contract and a first clock-time placement stage now exist on the feature branch.

- **Profile source:** `src/tools/schedulerAvailabilityPolicy.js` validates a learner-selected IANA timezone, recurring weekly availability windows and one-off fixed events. The configuration is stored with the account-owned learner profile; it does not introduce another calendar database or duplicate canonical tasks/commitments.
- **Hard versus soft:** weekly windows are hard permitted intervals. Explicit learner-confirmed fixed events are hard unavailable blocks. The existing daily workload envelope remains a separate soft productive-capacity recommendation, capped by both the manually reported time and the available window. No weekly windows means availability is unknown, not zero.
- **Overlap and DST:** overlapping windows/events are unioned without double-counting. Nonexistent local times are excluded; repeated DST times need an explicit earlier/later choice. An unresolved confirmed event causes that day's availability to fail closed until corrected.
- **Multi-day carry-over placement:** `src/tools/schedulerSessionPlacementPolicy.js` takes only the finite micro-sessions already selected by today's workload allocator and places them, in order, into the earliest remaining contiguous intervals across the explicit availability horizon. Today's elapsed time is excluded. A session never splits across a fixed event or free-time gap. A session that cannot fit anywhere remains unplaced with a reason.
- **Execution and provenance:** Scheduler renders the assigned local date and clock range on the session card. Each saved LearningSession retains the placement policy version, result state, local date/timezone and its own slot or deferral reason. A missing availability declaration does not produce guessed start times. The placement result also records daily placed time and the number of future dates used.
- **Capacity boundary:** today's selected daily-workload target is reused as a *provisional maximum per date* when moving those already-selected sessions into later dates; each date is additionally capped by its actual declared free time. This is not a separately recalculated future-day workload envelope. It carries a finite amount of today's selected work; it does not generate additional tasks or learning sessions.
- **Still deliberately absent:** future dates do not receive their own candidate selection, deadline/priority recomputation or workload envelope. There is no immutable whole-day plan/revision chain, no automatic response to new evidence or changed availability, and no cross-day reallocation after a session has actually been completed/stopped. Recovery breaks remain advisory and are not reserved as time blocks. Date-only deadlines, untimed commitments and Task suggestions remain outside timed LearningSession placement.

**Tests added:** `tests/schedulerAvailabilityPolicy.mjs` covers the availability/DST contract; `tests/schedulerSessionPlacementPolicy.mjs` covers chronological placement, fixed-event gaps, non-splitting, elapsed time, unknown/unresolved availability, invalid intervals and input immutability. Four agent PR test packets (#36–#39) have been reviewed and their test-only changes manually integrated on the active feature branch because their heads were 90 commits behind the branch. The current integrated PR head's CI is not yet available; no success is claimed for the combined head.


## 2.3 Step C implementation checkpoint — independently planned future dates and revision snapshots (17 December 2026)

The availability horizon is now used for more than carrying today's finite session list. For each later declared date, buildSchedulerHorizonDayPlans() invokes the existing mixed-learning candidate/workload planner again with that local date, its hard available minutes, its date-specific due/source snapshot and retained learner evidence. It reuses the established priority resolver, Memory/Exam selection policies, essential/recommended/stretch envelope and micro-session allocator rather than creating a second future-only priority model.

Earlier assigned item IDs are excluded from later date planning. An unplaceable session is not reserved and can remain eligible on a later date. Unknown, unresolved or zero-permitted-time dates remain explicit non-planning states. Slots must fit one confirmed free interval, match the complete estimated session duration and not overlap another session on that date. The UI displays date-specific workload summaries and the resulting plan revision.

Each revision manifest is a detached snapshot of date-specific source-adapter summaries, selected and excluded candidate IDs, deferred/unestimated IDs, workload bands/targets, availability and exact free intervals, session IDs/dates/durations/slots/deferrals and policy versions. The full manifest is stored on the first saved LearningSession; sibling sessions retain a stable revision reference. This reuses the existing append-only LearningSession persistence and sync-outbox path.

**Verification on application/test head** 34f7f53445abccdeab5168da1acf1387c8f94066: frontend workflow #49986608220 passed 1,299 assertions with zero failures, IndexedDB 84/84 and all three authenticated browser flows; Qt workflow #49986608213 passed Ubuntu 24.04 and 26.04 package builds. The new horizon suite passed 15/15; manifest adversarial tests passed 16/16; session placement 16/16; the workload matrix 17/17; reactivation obligations 16/16.

**Historical boundary — superseded by the implementation status above:** at this design checkpoint, empty plans were not durable, source changes did not raise stale-plan notices, and cross-revision reservation was incomplete. Those foundations are now implemented. Remaining work is broader missed/failed/repaired-session and obligation/override acceptance, validation against unnecessary replanning churn, trusted external assessment-date producers and typed/directed prerequisites. Rebuild remains an explicit learner action; no plan is silently rewritten.

## 3. Proposed planning vocabulary

Keep these concepts separate in the planning layer:

| Concept | Meaning | Planning effect |
|---|---|---|
| Fixed event | User-confirmed interval with start and end | Hard unavailable block |
| Availability window | User says they can study during an interval | Permitted placement window, not a promise to study throughout |
| Date-only deadline | Latest intended date, no time specified | Urgency/feasibility signal; not a clock-time block |
| Flexible task | Work to complete, possibly with estimate/priority | Candidate workload; place only when duration/availability are known |
| Recurring commitment | Rule generating a dated occurrence | Dated obligation; not a fixed block unless time/duration are explicitly supplied |
| Learning obligation | Memory/exam action supported by evidence | Candidate action for Priority Resolver |
| Capacity estimate | Evidence-based estimate of sustainable productive work | Soft budget, never overrides availability or fixed events |
| Prerequisite | Explicit directed dependency between learning targets | Eligibility/order constraint, not merely a score bonus |
| Recommendation | Planner-suggested session or break | Soft suggestion; learner may accept, move, skip or override |

Unknown values stay unknown. In particular, do not invent durations, event times, prerequisite edges or task completion estimates.

## 4. Proposed responsibility boundaries

1. **Source tools own facts.** Todo owns tasks/commitments; a calendar/event source owns fixed events; Timer owns raw timer observations; Mindmap owns knowledge relationships; Memory and Exam Questions own learning content and attempt evidence.
2. **Priority Resolver chooses what deserves attention.** It produces eligible candidate actions with factor-level explanations and unresolved constraints. It does not choose clock slots.
3. **Scheduler chooses when and how much.** It places eligible actions into available windows, respects hard blocks and capacity, distributes work into finite micro-sessions and preserves the plan/replan history.
4. **Learning Controller executes.** It launches the canonical source item, records activity-specific outcomes and returns evidence to the planner.
5. **Today remains a checklist / commitment lens.** It is not replaced by Scheduler.

## 5. Proposed temporal constraint rules

- Only explicit, user-confirmed fixed events create hard blocked intervals.
- Date-only Todo due dates do not create fixed intervals. Their urgency increases as the date approaches, while infeasibility is surfaced rather than hidden.
- A flexible task without a duration remains unestimated; Scheduler may list it but must not fabricate a slot length.
- A recurring commitment with no time remains a dated obligation, not a hard block.
- User-reported availability is a hard boundary for proposed study placement. Historical productive capacity is a separate soft anchor.
- Breaks/recovery recommendations are not fixed events and do not consume productive-study capacity; the learner can override them.
- The planner never schedules overlapping work or work inside a hard unavailable interval.
- Replanning cannot rewrite completed activity evidence or historical decisions. It creates a new plan revision and records what changed and why.

## 6. Proposed rolling-plan persistence model

Scheduler v1 stores executable micro-sessions, not a durable whole-day/rolling plan. The next model should separate:

- **Plan identity and horizon:** owner/workspace, timezone, start/end of planning horizon, creation time and source snapshot.
- **Plan revision:** immutable revision number, predecessor revision, policy versions, inputs, constraints, capacity estimate, generated placements and explanation.
- **Plan entries:** stable source references, action type, estimated duration or explicit unknown, target window/placement, priority evidence, dependency state and status.
- **Execution links:** session IDs and source attempt/evidence IDs produced from each plan entry.
- **Replan event:** trigger (new evidence, task change, fixed event change, missed session, user override, capacity change), affected entries, old/new placements and rationale.

A replan should preserve completed entries and their evidence. It may move or replace unstarted/future recommendations, but must retain the old revision for audit. An active session is not silently moved or mutated. The learner can override a recommendation, and the override becomes evidence about preferences/constraints rather than an error.

This is a proposed shape, not a commitment to a specific database schema or horizon length.

## 7. Dependency and delivery sequence proposed

### Step A — source adapters and pure contract tests
- Read-only projections for tasks and recurring commitments, preserving date-only semantics.
- Explicit availability/fixed-event interface; do not infer calendar events.
- Timer adapter that labels current aggregate data as coarse and does not pretend to provide per-activity durations.
- Mindmap adapter that ignores generic links as prerequisites until typed/directed dependency data exists.
- Tests for unknown duration, date-only deadline, recurring due occurrence, hard-block conflict, timezone/day-boundary and account/workspace isolation.

### Step B — explicit fixed-event and availability model (initial native contract implemented)
- [x] Use a minimal learner-authored Scheduler availability configuration in the account-owned learner profile; no external calendar source is assumed.
- [x] Define IANA timezone, recurring weekly permitted windows, one-off confirmed fixed-event source/provenance, overlap handling, DST ambiguity and fail-closed behaviour.
- [ ] Decide later whether to integrate an external calendar source; imported events must not become hard blocks without explicit confirmation and provenance.
- [ ] Add richer fixed-event recurrence, cancellations/exceptions and all-day semantics only when a canonical source and explicit meaning are designed.

### Step C — directed learning dependencies
- Add typed/directed prerequisite relationships without changing the meaning of existing generic Mindmap links.
- Define how cycles, optional prerequisites, partial readiness and learner overrides behave.

### Step D — durable rolling plan and re-planning
- Add immutable plan revisions and stable entries.
- Simulate missed work, newly due work, task/event changes, changing availability and learner overrides before live automatic replanning.
- Integrate only after the simulation demonstrates no loss of completed evidence, no hidden overload and no hard-block conflicts.

## 8. Owner decisions required before behaviour is implemented

1. **Temporal semantics implemented conservatively:** explicit learner-confirmed fixed events are hard blocks; recurring weekly windows are permitted-study intervals; date-only due dates and untimed recurring commitments remain date-level signals. Broader event classes and recurrence exceptions remain open.
2. **Initial source selected:** a small native learner-authored availability model is implemented in the profile. External calendar integration remains a separate future decision; no import or scrape is performed.
3. **Planning horizon:** should the first durable plan cover today plus a ready next session, a rolling seven-day window, or another horizon? My recommendation is a rolling seven-day *planning horizon* with only near-term placements treated as actionable, but I would not hard-code that without agreement.
4. **Mindmap dependencies:** should explicit prerequisites be a separate typed relationship (recommended), leaving ordinary graph links associative and non-blocking?
5. **Todo task estimates:** should Scheduler leave tasks unplaced until a duration is supplied, or may it offer a clearly labelled editable estimate for the learner to confirm? Recommendation: unknown remains unknown in the first implementation.

## 9. Non-goals for this design step

- No live SRS changes or claims that the experimental retention predictor is validated.
- No automatic task completion or recurring-commitment credit by Scheduler.
- No reinterpretation of existing Mindmap links as prerequisites.
- No calendar scraping or invented fixed events.
- No forced daily workload, fixed study/break ratio or automatic override of learner decisions.
- No merge, deployment or edits to `main`.

## 10. Acceptance gate for the rolling-horizon milestone

Before calling this milestone complete, tests should demonstrate:

- All source facts retain their canonical ownership and meaning.
- Date-only due dates never become invented time blocks.
- Only confirmed fixed events block availability.
- Unknown duration remains explicit and does not create fabricated placement.
- Explicit prerequisite edges are directional and distinguishable from associations.
- Plans are finite, explainable, account-scoped and reproducible from saved inputs/policy versions.
- Replanning preserves completed work, active sessions and prior revisions.
- New evidence and user overrides produce auditable changes rather than silent plan mutation.
- No plan exceeds available time or overlaps fixed events.
- Scenario evaluation covers irregular availability, deadlines, missed sessions, overload/underload and conflicting priorities.

**Implementation update — 17 December 2026:** the original Step A/early Step B proposal has progressed into date-specific future-day workload/candidate recomputation, confirmed-window placement, durable immutable day-plan revisions and evidence/source-triggered stale-plan notices. External calendar ingestion/recurrence exceptions and typed/directed prerequisites remain open. Generic Mindmap links remain associations, never prerequisites.

## 11. Owner clarification — daily workload envelope

The daily plan must describe the amount of learning worth doing across the day, not merely generate a queue of short sessions. Small sessions are the delivery format; they do not replace the wider daily workload decision.

Use three provisional workload bands:

1. **Essential floor:** the most consequential work that should not keep being displaced. If it cannot fit, show the conflict and trade-offs rather than hiding obligations or implying the learner has failed.
2. **Recommended target:** the best evidence-based estimate of a worthwhile, sustainable day's learning.
3. **Optional stretch:** additional valuable work when capacity and expected benefit justify it. Remaining free time is not automatically a reason to prescribe more.

These are recommendations, not rigid quotas or universal minute counts. A band may describe learning actions and a time range where reliable estimates exist. Unknown duration must remain unknown; mixed activities must not be reduced to misleading card counts.

Availability is a hard temporal constraint. Productive capacity is a separate soft, revisable estimate. The daily target should account for importance, weaknesses, deadlines, breadth, retention needs, observed productive capacity, recovery and opportunity cost. More free clock time creates an opportunity, not an unlimited study obligation.

Distribute the recommended workload into multiple small, concentrated, finite sessions. Session sizes may vary with activity complexity and observed learner patterns. Each session should have a clear purpose and stopping point; completing one is meaningful progress. Keep the next sensible session ready. Reconsider remaining work when new evidence, interruptions, availability changes or completed work materially alter the plan.

Model diminishing returns: prescribe additional work only while its expected learning benefit remains worthwhile relative to workload and recovery. The exact curve, thresholds and minimum/maximum ranges are not yet settled. Explore deterministic candidate policies through simulations and refine them using observed outcomes, not arbitrary fixed study/break ratios.

Session boundaries are not automatically recovery boundaries. Recommend recovery after sustained effort when evidence supports it; the learner can override. Extra availability must not be converted automatically into more prescribed work.

### 11.1 Feasibility and communication

If the essential floor is infeasible, state which constraints conflict (for example, available time, fixed commitments, deadlines or capacity) and present the trade-off. Do not silently discard work, overbook a day or pretend a single precise duration is known. A plan should make clear what is essential, what is recommended, what is optional, and what remains unestimated.

## 11.3 Implemented Todo importance boundary — 16 December 2026

Todo task importance is an optional learner-declared integer from 1 to 5, stored on the canonical Todo record. Missing, invalid or unrecognised values remain unknown. Tasks triage preserves due-date urgency as the primary ordering and uses importance only as a tie-break when due urgency/date is equal; it cannot make a later deadline outrank an earlier one.

Scheduler source-adapter v2 projects the explicit number and `importanceState` (`learner-declared` or `unknown`) while retaining the source task ID, local date-only due date and the no-duration/no-fixed-interval contract. The adapter does not create a hard block or change the scheduler candidate order. The projected importance is not used by Scheduler's candidate-priority resolver. A separate Todo-essential workload policy now combines it with a valid due date today/overdue; the field is not itself an automatic essential override.

Importance capture/triage was verified on frontend #950 and Qt #727; the subsequent workload bridge is verified on application/test head `e29be3279174a3ba90554081779ab578c18ba9ac` by frontend #964 (1,197 assertions, zero failures) and Qt #741 (Ubuntu 24.04/26.04).

## 11.5 Separate Todo small-finish suggestion lane — 16 December 2026

Scheduler now has a distinct Todo finish-suggestion policy. It reuses the existing confirmed-effort estimator instead of creating a second estimate model. A target parent is considered only when it has one or two incomplete checklist children and every remaining child has a reliable comparable estimate. The estimator still requires an explicit matching effort group and subject scope, at least three completed confirmed/adjusted samples, and stable median/MAD evidence. Started, partial, sparse, mismatched or inconsistent work is withheld.

The Scheduler passes the full canonical Task list as historical evidence. It separately passes source Task IDs from the active Scheduler snapshot as the eligible target set. This prevents subject/scope filtering from removing the completed examples needed to estimate an in-scope task, while still preventing out-of-scope tasks from being recommended.

Suggestions consume only the residual budget after the chosen daily learning target has been used by planned learning sessions. At most two are packed sequentially, with a hard check that their combined estimated duration does not exceed the residual. The lane is withheld while any urgent high-importance Todo obligation remains unestimated.

The UI displays this as “Suggested Todo finishes”, separate from learning sessions. It includes the task/date/importance, remaining checklist steps, estimate and sample/anomaly explanation. It does not create calendar events, LearningSession records, Memory grades or Exam marks; it never completes or changes a Todo record. The planning decision context retains the policy versions, selected Todo task IDs and reserved duration.

This is a bounded suggestion layer, not a full rolling planner or action executor. Explicit per-suggestion open/defer/dismiss controls, durable response/outcome records, anti-loop fairness across days, recurring commitment placement and fixed-event integration remain open.

Verification on app/test head `e07b13aca783004ebf3188f84f39984dec62679c`: frontend workflow #977 / run [49916061440](https://github.com/AIGsniperYt/neuronet/actions/runs/49916061440) passed 1,202 assertions with zero failures, including Scheduler Todo finish policy 5/5; Qt workflow #754 / run [49916061296](https://github.com/AIGsniperYt/neuronet/actions/runs/49916061296) passed Ubuntu 24.04 and 26.04 package builds.

## 11.4 Implemented Todo essential-obligation boundary — 16 December 2026

The canonical Todo task can carry explicit learner-declared importance 1–5 and an optional date-only due date. `src/tools/todoEssentialWorkloadPolicy.js` projects a candidate only when the task is open, importance is at least 4, the due date is a valid local `YYYY-MM-DD` date, and the source adapter has classified it as today/overdue. The threshold is shared with `essentialWorkPolicy.js`.

The mixed planner sends these candidates through the same essential-work classifier as Memory/Exam and carries them only in the unestimated partition. The daily envelope therefore reports them as unestimated essential obligations. They do not add fake milliseconds to the essential floor. The Scheduler renders title, due date, importance and reason in the unestimated section; the policy explicitly has no duration, fixed interval or hard-block capability.

They never enter the Memory/Exam micro-session allocator, are not saved as learning-session items, and cannot receive Memory or Exam outcomes. The planner persists the policy version and candidate IDs in planning context when a learning session is also saved. Tasks remains the canonical owner of the record.

The following do not qualify: importance alone, an urgent date alone, upcoming/undated/invalid dates, completed tasks and unknown/low importance. No date-only due date is converted into a calendar slot.

Verification on `e29be3279174a3ba90554081779ab578c18ba9ac`: frontend workflow #964 passed 1,197 assertions with zero failures (Todo essential workload 6/6, essential classifier 17/17, mixed planner 21/21); Qt workflow #741 passed Ubuntu 24.04 and 26.04 package builds.

## 11.2 Implemented workload-band choice boundary — 16 December 2026

The current Scheduler v1 interface now makes the three daily bands visible alongside the hard availability ceiling. The recommended target remains the default active budget. The learner can explicitly opt into optional stretch through an unchecked-by-default control; that request is honoured only if the daily envelope already reports a positive available stretch after its observed-history, readiness, remaining-useful-demand, diminishing-efficiency and hard-availability gates. The selected band and target, plus the learner's original request, are retained in the saved session planning context.

This is a bounded implementation of learner control and explainability, not the rolling-horizon planner itself. It does not create fixed events, convert date-only Todo deadlines into clock blocks, make untrusted tasks essential, or validate the provisional workload formula. Verification on application/test head `03f442a2338d06d8703829ae064fbecca06021db`: frontend workflow #939 passed 1,180 assertions with zero failures and authenticated browser acceptance; Qt workflow #716 passed Ubuntu 24.04 and 26.04 package builds. The detailed implementation checkpoint is in `docs/ADAPTIVE-LEARNING-IMPLEMENTATION-HANDOFF.md`.

## 11.7 Recurring commitment workload bridge — 16 December 2026

The Scheduler reads canonical recurring commitments over an explicit seven-local-day horizon. The daily workload policy separates current obligations from forward context:

- **Due today:** an open recurrence occurrence is included in the shared essential-work view as an unestimated obligation. This reflects the existing daily dashboard's rule that a user-authored recurring responsibility is part of the required daily set.
- **Completed today:** counted as already cleared, not left in the open essential set.
- **Skipped today:** counted separately as explicitly skipped and not left in the open essential set.
- **Future scheduled:** displayed in a separate seven-day date-only preview. It does not affect today's essential floor or timed allocation.
- **Historical missed dates:** not reconstructed into overdue tasks. The recurrence source adapter starts at today and preserves its existing no-backfill rule.

Commitments currently have no authored time-of-day or duration. Due-today occurrences therefore add no fabricated milliseconds to the essential duration floor; they are shown in the unestimated list. They never enter the Memory/Exam micro-session allocator, are not converted into Todo tasks, and cannot create a clock-time block or hard availability constraint.

The Scheduler saves commitment workload policy version, due occurrence IDs, completed/skipped counts and a bounded upcoming ID/date preview in the saved planning context. The canonical recurrence and per-date completion map remain in the Commitments store. Todo small-finish suggestions are withheld while a due-today commitment remains unestimated, preventing discretionary work from jumping ahead of a current required responsibility.

Verification on application/test head `7e3557cf3c36c67fabfe35028404d2da8db2c582`: frontend workflow #1021 / run [49924274239](https://github.com/AIGsniperYt/neuronet/actions/runs/49924274239) passed 1,223 assertions with zero failures (commitment workload 7/7, mixed planner 22/22, Todo-finish gate 10/10), IndexedDB 73/73 and both authenticated browser flows; Qt workflow #798 / run [49924274236](https://github.com/AIGsniperYt/neuronet/actions/runs/49924274236) passed Ubuntu 24.04 and 26.04 package builds.

This bridge is not clock-time commitment placement. The native Scheduler availability source and cross-day carry-over placement for today's already-selected learning sessions now exist, but recurring commitments still have no authored time/duration and remain date-level obligations. Recomputed future-day workloads, recurrence exceptions, immutable plan revisions and automatic replanning remain future work.

## 11.6 Append-only learner responses to Todo suggestions — 16 December 2026

Scheduler Todo finish cards now offer three explicit responses:

- **Open in Tasks:** append an `opened` event, then navigate to the canonical Task. The Tasks tool clears restrictive filters if necessary, expands the parent and scrolls to the row. It does not start an interval or change task completion.
- **Defer until tomorrow:** append a `deferred` event with a local-date return key one calendar day later. It does not mutate the due date or checklist state.
- **Dismiss today:** append a `dismissed` event, suppressing the same suggestion for the remainder of the local day without changing the task.

The event model in `src/tools/taskSuggestionResponseModel.js` only accepts `opened`, `deferred` and `dismissed`. Each event includes a unique ID, positive ordered timestamp, local date, plan ID when present, policy version, optional suggested duration, and a later `deferredUntil` date only for deferrals. Invalid event type/date, duplicate IDs, non-monotonic timestamps and invalid defer dates are rejected.

The history is stored as `schedulerSuggestionEvents` on the canonical Todo task. `src/db.js` normalises it and enforces prefix immutability in both `addTask` and `addTasks`: an existing event cannot be rewritten, truncated or erased by a stale record. Because it is part of the canonical Task object, the event history travels in the ordinary task sync-upsert payload. CI proves local IndexedDB persistence and outbox construction; no live cloud round-trip is claimed by this slice.

The suggestion policy uses the latest response:
- Opened or dismissed: suppress until the next local date.
- Deferred: suppress until the event's explicit return date.
- After the suppression expires, the task can be considered again if it still qualifies under scope, effort and workload gates.

This is response provenance, not a learning outcome: these events are not Memory attempts, exam marks, LearningSession results or Task-completion events. Task data remains canonically owned by Tasks.

Verification on application/test head `6188fb1a6b23508e787f51aa11bd24ffc922da0b`: frontend workflow #994 passed 1,210 assertions with zero failures; Scheduler Todo finish policy 7/7 and response model 6/6. IndexedDB suite passed 73/73, including Task-event persistence/outbox and stale single/bulk update protection. Qt workflow #771 passed Ubuntu 24.04 and 26.04 package builds.

This does **not** complete cross-day fairness. Opened/dismissed tasks may reappear on the following day, and the current lane does not yet measure progress after an opened suggestion or learn from repeated dismissals. The next policy must combine actual checklist progress, remaining work, urgency and importance with response history, without permanently hiding unfinished tasks or rewarding easy work alone.

## 11.7 Clock-time placement and finite carry-over — 16 December 2026

Availability and fixed-event snapshots are no longer only a visual/time-budget input. Scheduler passes the explicit `availabilitySnapshot.days` horizon and the finite `plan.sessions` into a separate placement policy after the existing workload allocator has decided what is worth scheduling.

The placement rule is intentionally simple and safe:
1. Use only the exact free intervals computed from the learner's configured weekly windows after confirmed fixed-event subtraction.
2. Clip the start of today's intervals to the current instant; an elapsed window is not schedulable again.
3. Consider the already-ranked finite sessions in order. A session must fit wholly inside one interval; it cannot be split across an event, break or gap.
4. If it fits, record its exact start/end, date, timezone and originating availability-window IDs. Continue after that point for the next session.
5. If no remaining contiguous interval can hold it, retain the session but record a reason such as `no-contiguous-window-long-enough`. Never fabricate a start time.
6. If availability is undeclared, return `availability-unknown`; if a confirmed fixed event has unresolved local time, return `availability-blocked` with no placements.

A later, shorter session may still fit when an earlier longer one cannot; the policy never splits or silently discards either. In normal successful placement, the placed sequence remains in the original plan order. Recovery breaks remain guidance and do not consume hard availability.

The plan context stores the policy version and each session's exact date/slot or deferral reason. The carry-over policy returns per-day placed-time summaries and labels its capacity basis: today's selected daily target is reused as a provisional per-day cap for future dates, and actual declared free time tightens that cap. This does not create more work than today's finite candidate/session plan already contained.

At this historical checkpoint, this was not yet a complete multi-day planner: future-day candidate selection, workload recomputation, immutable revision manifests and evidence-driven replanning were still open. The next implementation stage below supersedes that boundary for date-specific learning candidate/workload planning and revision snapshots; automatic replanning, cross-revision reservations and durable no-session revisions remain open.

Verified application/test head `f28fdd8b2fd8e612f224b1be10866ca010690c4a`: frontend workflow #49931587271 passed 1,268 assertions with zero failures, IndexedDB 82/82, and all three browser acceptance flows; Qt workflow #49931587227 passed Ubuntu 24.04 and 26.04 package builds. The new empty-plan/no-cap guard is included. Agent test PRs #36–#39 and issues #32–#35 are closed as completed/superseded by the exact-head integration on PR #24.

### 11.8 Historical implementation stage — finite multi-day carry-over (superseded by 11.9)

The next implementation step after same-day placement is now present as a separate policy function, `placeSchedulerSessionsAcrossHorizon()`. It addresses a narrow but useful case: a learning session already selected by today's workload planner may not fit into the remaining permitted windows today, but a later explicitly declared availability window in the current horizon may fit it.

The algorithm:
1. Sorts the explicit availability days by local date and rejects duplicate date keys.
2. Clips only the first (today) date's free windows to the current instant; future dates retain their resolved window bounds.
3. Preserves the existing order of the finite `plan.sessions` list. It searches from the earliest date/interval available after the previous successfully placed session.
4. Requires the entire estimated session duration to fit in one free interval. It never splits a session across a hard block or gap.
5. Applies a per-date upper bound of `min(todaySelectedDailyBudget, thatDateHardAvailability)`. The today-selected daily budget is deliberately a provisional future-day capacity proxy; this avoids interpreting a longer future window as a reason to prescribe more work.
6. Persists successful placements with date, timezone, start/end instants, item IDs and originating availability-window IDs. Unplaced sessions retain a stable reason: unknown weekly availability, unresolved fixed event, no permitted interval, exhausted per-day budget, no contiguous interval or unknown duration.
7. Returns per-day placed-time summaries and the number of future dates used.

**What it proves:** deterministic distribution of a fixed finite session list over known permitted intervals, respecting hard time and a conservative provisional daily cap. It can carry a session already selected today into tomorrow (or a later date within the snapshot) without increasing the total selected learning work.

**What it does not prove:** that a future date's capacity or priority is actually the same as today's; that the day's work remains optimal after new attempts, deadlines or interruptions; or that a complete rolling plan has been constructed. The current policy does not re-select the candidate pool for future days, apply future deadlines, or create immutable plan revisions. It is a placement bridge, not the final rolling-horizon algorithm.

Exact-head verification: frontend workflow #49931587271 passed the pure policy suite (16/16), full runner (1,268/1,268), IndexedDB (82/82), authenticated account/Scheduler and Learning Targets browser flows, and the new checklist browser flow; Qt workflow #49931587227 passed both Ubuntu package builds. The finite carry-over placement deliverable is verified; full future-day workload recomputation and plan revisions remain open.

### 11.9 Historical implementation stage — date-specific planning and session-anchored manifests (superseded by 11.10)

The future-day coordinator no longer carries only today's session list. It calls the same mixed-learning planner independently for each later declared date. Each call receives that date's local key, explicit hard availability, date-filtered source snapshot and existing learner evidence/history. The existing candidate selectors, action-priority resolver, essential/recommended/stretch workload envelope and session allocator remain the single source of learning decisions.

Previously assigned item IDs are passed as exclusions to later dates. An item is reserved only after its full session is successfully placed. If it cannot fit on one date, it remains available for a later date. Unknown/blocked/no-time dates are preserved as statuses and are not treated as empty confirmed calendars. The placement coordinator validates that each slot references a real planned session, has a finite positive interval matching the session estimate, fits inside one declared free interval, uses the same local date and does not overlap another slot.

The revision manifest is a versioned, detached snapshot. It contains:
- local start/end date, timezone, series/revision identity and policy versions;
- per-date source-adapter summary, candidate counts, selected/excluded/deferred/unestimated item IDs, workload band/targets and availability/free-interval provenance;
- each saved LearningSession ID, session index, local date, target item IDs, estimated duration and exact slot or deferral reason; and
- the horizon's date summaries and unresolved work.

At this historical checkpoint, the full manifest was attached to the first saved LearningSession and siblings retained a compact reference. This was superseded by section 11.10: whole-plan revisions now live in the dedicated `schedulerPlanRevisions` store, and LearningSessions carry only compact references.

The current manifest builder also rejects cross-session slot overlap. The adversarial agent test originally identified this gap on an older base; the active implementation already contains the guard. The integrated test now constructs a valid availability day and asserts the exact overlap rejection so an unrelated missing-snapshot error cannot masquerade as success.

**Verified:** application/test head 34f7f53445abccdeab5168da1acf1387c8f94066; frontend #49986608220 passed 1,299 assertions/0 failures, IndexedDB 84/84 and all three browser flows; Qt #49986608213 passed Ubuntu 24.04 and 26.04. The 16-case adversarial manifest suite is registered in the full test runner and syntax-checked in CI.

**Historical boundary (now resolved):** no-session plans initially had no revision owner. The standalone store in section 11.10 resolves that limitation. Automatic event-triggered replanning and cross-revision reservation remain open.

### 11.10 Standalone Scheduler plan revisions, local atomicity and paired sync contract — 17 December 2026

The old LearningSession-anchor design is no longer the persistence owner. A whole plan revision now has its own account-owned IndexedDB record in `schedulerPlanRevisions`. Empty plans and plans containing only deferred/unestimated work are first-class saved revisions; Scheduler does not create a dummy LearningSession to make history persist.

The schema and storage versions are now SCHEMA_VERSION 16 and IndexedDB DB_VERSION 25. The collection has:
- primary identity by immutable revision ID;
- a unique compound `[seriesKey, revisionNumber]` index;
- subject/creation-time and creation-time indexes for history retrieval.

`saveSchedulerPlanRevision(seriesKey, builder)` opens one read/write IndexedDB transaction, reads the maximum revision number for that series, calls the synchronous manifest builder with the next number, validates the resulting snapshot and inserts it. Concurrent tabs/runs sharing the same local IndexedDB workspace serialize through the read/write transaction; the unique compound index is an additional guard. This does not allocate a globally ordered number across separate devices. Cross-device simultaneous creation still needs an explicit conflict-resolution policy.

The store exposes list/get/append and explicit replacement/clear paths. Existing IDs cannot be rewritten. Full-backup replacement rejects duplicate IDs or series/revision pairs and rejects changed content under an existing ID; omitted records are explicitly removed with sync tombstones, and newly restored records queue full upserts. Export and restore include the new array.

The store is account-workspace isolated and participates in the generic sync outbox, remote pull and replacement snapshot machinery. Backend draft PR #10 has the matching Worker allowlist addition and generic upsert/replacement coverage. Together with the frontend feature PR #24, this changes the *draft* paired sync contract from 16 to 17 collections (11 deployed + 6 feature additions). The deployed `main` contract is still 11 until both PRs are reviewed, merged and deployed together; no live cloud round-trip is claimed.

Scheduler now persists the revision before saving per-session records, keeps only compact revision references in LearningSession contexts, and loads history from the standalone store. After saving, the currently displayed revision history updates immediately. The UI can therefore show revisions with no session rows.

The manifest validator now enforces required metadata, positive safe-integer policy versions (nullable availability version), stable unique session/item identities, no placed-session/deferred-item collision, no session-assigned/unestimated-item collision, no deferred/unestimated-item collision (while retaining the valid unplaced-session + deferred-summary representation), unique unestimated IDs, valid horizon dates, valid clock slots contained within one confirmed free interval, and no overlapping same-day slots. Snapshot detachment covers nested slot provenance and nested day-plan availability/workload/provenance.

Verification and integration:
- The dedicated storage suite covers no-session persistence, eight concurrent same-workspace writes, workspace isolation, outbox creation, immutable IDs and backup replacement.
- The full browser syntax workflow runs `node --test tests/*.test.mjs`, so the IndexedDB revision-storage suite is included alongside existing persistence tests.
- Revision-manifest adversarial tests now contain 22 checks; horizon callback tests contain 25 checks.
- Agent PR #43 and #44 were reviewed and integrated manually into the current feature branch. Their issues #42/#41 and redundant PRs were closed as completed through integration elsewhere; neither stale agent branch was merged.
- Backend workflow #49989600098 passed on backend PR #10 head `4c7bbb558c8465372a179be86cbeef02ea3bf57f`; Qt workflow #49989739549 passed both Ubuntu targets. Frontend code head is `c3707620d4bc69b481130188c23a3cd315fff30c`. The prior frontend run's zero-dependency runner passed 1,318 assertions, but browser acceptance exposed an invalid rejection of an unplaced session that also appears in the plan-wide deferred summary. The production guard and regression test now preserve that valid case. Frontend workflow #49990488880 was running on the updated PR at this documentation checkpoint; its browser result must be checked before claiming full CI success.

## 12. Current implementation boundary — 17 December 2026

Implemented on the unmerged frontend feature branch:
- Date-specific future-day candidate/workload recomputation and whole-session placement inside confirmed availability windows.
- Standalone append-only plan revisions, including empty/deferred-only plans; backup/export/restore and sync-outbox participation.
- Atomic revision numbering inside one local IndexedDB workspace; cross-device sequence collisions retain unique immutable IDs and are surfaced rather than overwritten.
- Cross-revision reservation for active/paused/ready/completed work, with stopped obligations eligible to return.
- Reasoned stale-plan notices for source changes, followed only by explicit learner rebuilds. Browser coverage includes first-pass and stopped LearningSessions, Memory evidence, Todo created/edited off-screen, remote Todo sync, Timer history, scheduling availability changes, fixed-event add/reschedule/removal and trusted Todo deadline edits.

Remaining:
- Add live acceptance for missed, failed and repaired sessions; deadline clearing/retirement; future obligation creation and retirement outside the already-tested session/evidence path; and learner overrides.
- Test no-op/materiality behaviour so irrelevant changes never create needless new revisions.
- Add trusted external assessment-date producers and typed/directed prerequisite contracts.
- Validate broader horizon populations (weekends, overnight windows, changing capacity, competing deadlines and disruption/recovery) and evaluate plan quality against simple baselines.
- Resolve the operational cloud-release gates: PR #24 and backend PR #10 remain drafts, the Worker is not deployed and no live cross-device round-trip is claimed.

The design contract remains: source changes may make the saved plan stale, but an already-shown revision is immutable; only the learner's explicit rebuild action creates its successor. Exact current code/test head, branch/documentation head and CI results are maintained in docs/ADAPTIVE-LEARNING-IMPLEMENTATION-HANDOFF.md.
