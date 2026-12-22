# Scheduler algorithm map

Status: design/audit document, 20 December 2026

This document explains the Scheduler's current observed behaviour, from candidate construction through planning, persistence and session execution. It also records the intended contract where that differs from the implementation, and labels unresolved product or consistency decisions explicitly. It is a source-traced explanation, not a claim that every policy is optimal or every known limitation has been fixed.

**Scope boundary:** this file describes the current implementation and its observed behaviour. The current horizon code sequences learning-session plans across dates; it is not the proposed whole-life allocator for all schoolwork, goals, projects, reservations and discretionary time. The first-principles target design is maintained in [the Scheduler redesign](./scheduler-redesign/README.md), especially [the integrated multi-day allocation design](./scheduler-redesign/06-multi-day-allocation-and-sessions.md). Do not read current implementation coverage as proof that the proposed whole-life capability already exists.

## Design rule

Pseudocode is the primary explanation of the algorithm. JavaScript is the executable translation. Keep policy decisions explainable in domain language, with explicit inputs, constraints, outputs and reasons. Do not introduce a new module, abstraction or test suite merely to make the file smaller or the architecture look fashionable.

A useful function boundary should answer one coherent question. A useful module boundary should represent a stable domain responsibility that can be understood without importing the entire UI lifecycle.

## Words used in this document

- **Candidate:** one piece of work the Scheduler could choose to include.
- **Duration estimate:** the expected time for that work. If there is not enough evidence to estimate it, the item stays visible as *unestimated*; it is not treated as a zero-minute task.
- **Available time:** the time the learner has said they can study, limited by confirmed free time after fixed events.
- **Workload target:** the amount of study the planner recommends for that day. It cannot exceed available time.
- **Essential work:** work that should be considered before discretionary work, such as an urgent item or an unfinished item carried forward.
- **Essential floor:** the part of the day's workload target protected for essential work.
- **Future obligation:** work left unfinished in an earlier Learning Session. It keeps its original reason and source session.
- **Reservation:** an item already assigned to a saved session. It is excluded from a new plan so the same work is not assigned twice.
- **Source watermark:** a compact record of which planning inputs were used. It helps the Scheduler tell whether a relevant input has changed.
- **Plan revision:** a saved snapshot of a plan, its sessions, the inputs used and the reasons for its decisions.
- **Unslotted work:** work that fits the study-minute budget but has no clock time because the learner has not declared availability windows.

## Scheduler at a glance

The Scheduler has four connected responsibilities:

1. **Build a plan** from learning evidence, available work, deadlines, learner capacity and declared availability.
2. **Place work** into permitted time windows without inventing availability or double-booking work.
3. **Persist an explainable revision** of the plan and the sessions it creates, preserving source watermarks and decision provenance.
4. **Run and learn from sessions**: record first-pass and repair outcomes, preserve unfinished work as future obligations, and trigger replanning when relevant inputs change.

The UI is the control surface for these responsibilities. It should not be the only place where the algorithm's logic is understandable.

## Main data entering a plan

- Learner-selected subject and activity mode: Memory, Exam Questions, or mixed.
- Exam scope: subject, selected Topics, specification references and optional paper.
- Session controls: available minutes, soft session target, optional stretch work, readiness and optional recovery-break settings.
- Learning candidates: due Cards, due Analysis nodes, eligible Exam Questions and unresolved future obligations from earlier sessions.
- Learning evidence: Memory retrieval outcomes and Exam Question attempts, including confidence and timing where available.
- Learner profile and comparable session-duration history.
- Topic revision history and active Topic records.
- Tasks and commitments projected into the planning horizon.
- Confirmed Assessments and their Topic links.
- Declared weekly availability, fixed events and time zone.
- Existing saved sessions and plan revisions, used to avoid duplicating already-reserved work.
- Current time and the Scheduler's source snapshot/watermarks.

## End-to-end plan-building pseudocode

```text
BUILD_PLAN(user_controls, current_state):

  1. VALIDATE CONTROLS
     subject <- resolve selected subject
     reject if no subject
     activity_mode <- selected Memory / Exam / mixed mode
     exam_scope <- selected subject, Topics, specification refs, paper
     validate available minutes and soft session target
     validate optional recovery-break pair

  2. LOAD CURRENT INPUTS
     load due Memory Cards and Analysis nodes if Memory is enabled
     load learner profile and comparable Memory duration history
     refresh saved Learning Sessions and Scheduler revisions
     refresh current time and availability configuration

  3. RESOLVE THE AVAILABLE TIME ENVELOPE
     availability <- build local-time availability snapshot for planning horizon
     resolve today's permitted windows after fixed events
     exclude nonexistent or unresolved ambiguous windows; fail closed on unresolved confirmed fixed events
     reject a declared day with no remaining permitted time
     effective_today_capacity <- min(user-reported minutes, declared hard availability)
     if availability is undeclared:
       retain user-reported minutes, but do not invent clock start/end times

  4. RESERVE ALREADY-COMMITTED WORK
     reservations <- find items already assigned to relevant saved sessions/revisions
     mark reserved item IDs so they cannot be selected again
     reservations are scoped to the relevant revision series and horizon

  5. RECONSTRUCT THE CURRENT WORK UNIVERSE
     source_snapshot <- project Tasks, Commitments, knowledge records and other sources
     future_obligations <- inspect unfinished obligations from prior sessions
       satisfy an obligation only when qualifying later evidence exists
       reject missing, archived or out-of-scope targets
       merge duplicate obligations while retaining all source session IDs
       retain reason, creation time and duration-estimate provenance
     candidates <- due Memory items + eligible Exam Questions + future obligations
     remove already-reserved items
     calculate available duration estimates and their evidence sources

  6. ESTIMATE HISTORICAL CAPACITY
     collect attributable Memory and Exam answer durations
     require session-linked evidence
     reject invalid/out-of-window durations
     aggregate evidence by local calendar day
     keep answer time separate from review/marking dwell
     use answer time as productive capacity evidence; do not equate review dwell with focus time

  7. BUILD TODAY'S LEARNING WORKLOAD
     pass candidates, evidence, profile, duration estimates, assessments,
       Tasks, Commitments, capacity, readiness and break constraints
       to the mixed learning-session planner
     receive selected sessions, deferred work, unestimated work,
       candidate counts, workload envelope and decision explanations

  8. ADD TOPIC REVISION WORK
     if activity mode permits Topic revision:
       rank Topic revision recommendations from Topic history and linked evidence
       calculate remaining budget after the primary learning workload
       build Topic sessions within that residual budget
       append them without exceeding the overall available-time envelope

  9. PLACE TODAY'S SESSIONS
     place sessions only inside declared permitted windows
     respect fixed events, current time, session durations and recovery breaks
     if clock availability is unknown:
       preserve Memory/Exam work as explicitly unslotted
       keep Topic revisions in the unscheduled list until a real slot exists
       never fabricate start times
     record placements and deferrals separately

  10. BUILD THE FORWARD HORIZON
      for each later availability day in chronological order:
        exclude items already assigned or reserved earlier in the horizon
        reconstruct that day's eligible source workload
        calculate that day's capacity and candidate plan
        add Topic revision work only where permitted and budget remains
        retain that day's plan, deferrals and unestimated items
      ensure an item is not allocated to multiple days

  11. RECONCILE THE FINAL PLAN
      combine today's and horizon placements
      deduplicate deferred and unestimated items by stable item ID
      calculate residual workload and visible Todo suggestions
      build summaries, source watermarks and decision-provenance records

  12. SAVE A REVISION
      determine the next revision number and compare with the previous revision
      create a revision manifest containing source watermarks and planning inputs
      persist the revision and associated Learning Sessions
      preserve the reason for each assignment, deferral and estimate
      update the visible plan and replan state

  13. REPORT
      show what was selected, when it can be done, what was deferred,
        what could not be estimated, and why
      distinguish unknown completion from demonstrated mastery
      expose enough decision inputs to audit the recommendation
```

**Implementation boundary:** the high-level report step below describes the intended audit-friendly output. The current UI only displays factor-level reasons and selection/defer explanations; it does not yet render the full raw `decisionInputs` snapshot. See the explainability section below.

## Session lifecycle pseudocode

```text
START_OR_RESUME(session):
  refresh session and evidence from storage
  select the next eligible item
  open the activity associated with that item
  record the session/item association so later evidence can be attributed

RECORD_FIRST_PASS(session, learner_interpretation):
  refresh evidence and locate the completed activity evidence
  reject if no attributable attempt exists
  record learner outcome, confidence and repair judgement
  for Memory items:
    evaluate any previously saved retention forecast
    update calibration only under its explicit policy
  save the first-pass result
  if repair is required:
    prepare the repair sweep
  otherwise:
    advance to the next activity
  refresh the visible session state

RECORD_REPAIR(session, repair_result):
  require later evidence for the current item
  record whether repair succeeded and the confidence attached to that evidence
  save the updated session
  if all required work is complete:
    complete the session
  otherwise:
    advance to the next item

PAUSE(session):
  persist current progress and paused status

STOP(session):
  persist stopped status
  preserve unfinished items as future obligations
  do not silently discard unfinished work

REPLAN(trigger):
  classify the changed source/input
  distinguish expected writes caused by this Scheduler from external changes
  queue or reconcile a replan trigger
  compare current source watermarks with the saved revision
  explain why a rebuild is or is not required
```

## Current implementation map

The large `src/tools/schedulerTool.js` currently combines UI lifecycle, state loading, rendering, planning orchestration, persistence and session interaction. Its named functions already reveal useful internal groups. These groups should become visible through section headings and function ordering before any more code is extracted.

| Area | Current functions / implementation | Responsibility |
|---|---|---|
| Source and setup | `summarizeSchedulerSourceSnapshot`, `initSchedulerTool`, initial state and DOM references | Initialise dependencies, state and UI |
| Availability controls | `defaultSchedulerAvailability`, `renderSchedulerAvailability`, `persistSchedulerAvailability`, add/remove window and fixed-event functions | Maintain declared availability and fixed events |
| Replanning | `queueSchedulerReplanTrigger`, `detectSavedPlanSourceChanges`, `reconcilePendingReplanTriggers`, timer/DB change handlers | Detect changed inputs and decide whether to rebuild |
| Input and catalog UI | filter helpers, subject/topic/assessment render and save functions, `loadData` | Load and edit planning inputs |
| Revision explanation | source watermark helpers, revision lookup, decision-trace and revision-diff renderers | Explain saved plan provenance and changes |
| Plan orchestration | `buildPlan`, nested `buildTopicRevisionStage`, nested `buildFutureDayPlan` | Coordinate today's plan, then build each later date from its own evidence and capacity |
| Session presentation | saved-session, calendar, plan, runner and retention-history renderers | Display plans and active learning work |
| Session lifecycle | select/start, open activity, record Topic completion, first pass and repair | Turn planned activities into evidence and preserve progress |
| Event wiring / cleanup | delegated action handler, form listeners, DB/timer subscriptions, cleanup | Connect user actions to the functions above |

## Important distinctions the algorithm must preserve

- **Capacity is not simply the number of minutes entered.** Declared availability and fixed events constrain when work can occur. User-reported minutes must not override a hard availability conflict.
- **A soft session target is not a hard daily cap.** It shapes session sizing; the available-time envelope constrains the total.
- **Unknown availability is not permission to invent clock times.** Memory/Exam work can remain explicitly unslotted; Topic revisions remain unscheduled until a real permitted slot exists.
- **Review/marking dwell is not automatically productive focus time.** Keep it as separate evidence.
- **A future obligation is not a new candidate detached from its origin.** Preserve why it exists and which earlier sessions created it.
- **A successful result must be defined by activity type.** Memory and Exam Question success criteria are not interchangeable.
- **Topic revision activity is not Topic mastery.** Recording a revision session confirms activity only.
- **A saved plan is a revision with provenance, not just a list of sessions.** Preserve the inputs, source watermarks and reasons used to produce it.
- **Reservations must prevent duplicate allocation across sessions and horizon days.**
- **Timer history currently has a device-wide scope and is not a direct workload-capacity input.** Do not silently reinterpret it as workspace-local evidence or productive capacity.

## Important correction: today's time limit is not a future-day limit

The form label in `tools/scheduler.html` is **“Time available today (minutes)”**. It is not a repeating daily limit. Each later date has its own confirmed availability windows and its own workload calculation.

The current-day calculation is therefore:

```text
today capacity =
  min(minutes the learner says are available today,
      today's confirmed free time)

today Topic budget =
  remaining part of today's selected workload target
```

A future date must instead use:

```text
future-day capacity = that date's confirmed free time

future-day Topic budget =
  max(0,
      min(future-day capacity, future-day selected workload target)
      - future-day Memory/Exam workload already planned)
```

It must **not** use the number entered for today. Before the repair, the future Topic budget also took the minimum with `availableMinutes` from today's form. For example, entering 30 minutes for today silently limited Topic revision on a later date to 30 minutes even if that later date had a confirmed 90-minute window and its own workload target was higher. Memory and Exam planning on that future date already used its own capacity, so the extra cap affected Topic revision alone and made the combined plan inconsistent.

**Repair made on the audit branch:** removed today's `availableMinutes` from the future Topic budget. The future budget now uses that day's hard availability and that day's selected workload target (falling back to its daily budget, then its hard availability). This does not change today's limit or future Memory/Exam planning.

This is a real behaviour correction, not a refactor for appearance. It restores the meaning already stated by the UI and the Scheduler's own future-planning design. Exact-head browser verification remains pending; the audit must not describe it as tested until CI or a suitable integration run confirms it.

## What currently competes for study time — and what does not

The word “Scheduler” can make several different features sound as though they are all competing in one timetable. The current code does not do that. The distinction matters:

| Work type | What the current plan does |
|---|---|
| Due Memory Cards and Analysis | Builds candidates, estimates duration where possible, ranks and places them. |
| Exam Questions | Builds scoped candidates, estimates duration where possible, ranks and places them. |
| Unfinished work from earlier sessions | Re-enters the Memory/Exam candidate pool and is protected as essential. |
| Topic revision | Gets recommendations after the main Memory/Exam plan. It can use only the remaining workload budget. It does not compete directly with those candidates. |
| Tasks | Their importance/deadline signals can contribute to the essential workload floor. They are not currently turned into timed learning sessions. A separate “finish a task” suggestion can use remaining workload. |
| Commitments | Due-today occurrences can contribute to the essential workload floor. They are not currently placed as timed Scheduler sessions. |
| Timer history | Appears as secondary context in the source summary, but does not change workload, candidate order or session placement. Timer changes update the in-memory context used by a future plan build; they do not mutate the current revision's captured summary or make that plan stale. |

This is important product truth. Tasks and Commitments are considered when judging how much work is important, but the Scheduler does not yet reserve clock time for them. Topic revision is included in the plan, but it is added after the Memory/Exam plan rather than competing on a common ranking.

## How the current Memory/Exam ranking works

The current mixed planner uses a sequence of understandable rules:

```text
1. Build Memory candidates using the existing Memory priority policy.
2. Build Exam Question candidates using the selected scope and exam mode.
3. Remove candidates with no usable duration from timed selection;
   keep them visible as unestimated work.
4. Convert each activity's own priority scores into a rank within that activity.
   This avoids comparing unrelated raw score scales.
5. Add a fixed +0.08 preference to Exam Questions.
6. Add +0.18 to unfinished work carried forward from an earlier session.
7. Repeatedly choose the highest-ranked remaining candidate.
   After choosing an item, reduce the ranking of later discretionary items
   linked to Topics that have already been covered:
     adjusted score = current score / sqrt(1 + prior coverage count)
   Do not apply this reduction to essential, learner-selected or carried-forward work.
8. Put essential items ahead of discretionary items.
9. Pack items into sessions until the selected daily target is used.
   If the next item does not fit, leave it visible as deferred.
```

The rank conversion preserves the order within Memory and within Exam Questions, but it discards the size of the score gaps. The fixed Exam preference and unfinished-work bonus are deliberate strategic choices, not values learned from the learner. Topic coverage is a further ranking adjustment, not evidence of mastery.

These rules are explicit in code, but their numerical choices still need product evaluation. In particular, the current approach does not prove that the resulting mixed plan is the best use of a learner's limited time.

## Algorithm decisions still needing product judgement

- **Should Topic revision compete directly with due Memory and Exam Questions?** Currently it only uses the leftover budget. If the intended goal is a genuinely joint planner, all three need a common, explainable comparison before session packing.
- **Should Tasks and Commitments receive actual timed slots?** Currently they influence the essential workload floor but are not timed candidates. If they should be scheduled, they need duration estimates, completion evidence and clear rules for avoiding double-counting their workload.
- **Are the +0.08 Exam preference and +0.18 carried-forward preference justified?** They are fixed bonuses. We need real examples and an explicit user objective before tuning them.
- **Is within-activity rank the right way to compare Memory and Exam work?** It prevents incompatible raw scores from being compared, but loses the strength of the original score differences. Alternatives should be compared against representative learner histories, not chosen for mathematical appearance.
- **Does Topic coverage balancing improve learning outcomes?** It rewards breadth among explicitly linked Topics, but it can change the order of otherwise higher-scoring candidates. It should be evaluated against actual curriculum and question data.

Historical capacity samples must use the same time zone too. Each Memory/Exam duration is grouped into the calendar day shown by the Scheduler, not the browser computer's local calendar. Otherwise evidence near midnight could be split across different days, changing the historical median and variability estimate. The collector now uses the configured Scheduler time zone when assigning evidence to a day.

## Important correction: deadline urgency must use the Scheduler's chosen time zone

The Scheduler lets the learner choose the time zone used for availability and the planning calendar. The same local date must be used when deciding whether a deadline is today, overdue or upcoming.

Before the repair, the essential-work rules converted timestamps into dates using the browser computer's local time zone. If the Scheduler was configured to use another time zone, a deadline near midnight could be classified differently from the date shown in the Scheduler. That could promote an item into the essential workload floor too early, or fail to promote it when it was actually due.

The rule is now:

```text
deadline date = calendar date of deadline timestamp in Scheduler time zone
today date = calendar date of current time in Scheduler time zone
compare those two dates
```

The Topic recommendation panel now uses that same configured local date when calculating assessment urgency, so its displayed recommendations do not disagree with the plan just because the browser uses another time zone. Topic revision history, saved revision timestamps, retention forecast dates and the default availability weekday now follow the same selected time zone as well. Calendar labels use the date key as an already-resolved local date; they must not convert it through the selected zone a second time, which would shift dates in UTC+13 and UTC+14.   The Scheduler passes its configured time zone into both today's and future-day workload planning. Other callers can omit the option and retain their existing local-time behaviour.

## Important correction: an Exam Question obligation belongs to a question version

An unfinished Exam Question is carried forward from a particular piece of work. NeuroNet records the question's content version on each attempt. A perfect result on an older version should not silently resolve an obligation when the question has since changed.

The rule is:

```text
when checking whether a later Exam attempt resolved an obligation:
  require the same question ID
  require the attempt to be after the obligation was created
  if the question still exists:
    require the attempt's content version to match the current question version
  then apply the existing full-marks and confidence requirements
```

The Scheduler now checks the current question version before counting a later attempt as proof that the obligation is resolved. This prevents an old full-mark result from hiding work on changed question content.

## Important unresolved issue: saving a plan can stop halfway

A plan revision and its Learning Sessions are currently saved in separate steps:

1. The Scheduler saves the revision record.
2. It then saves each Learning Session one at a time.
3. If a later save fails, the revision and any earlier sessions remain saved.

This means a failed build can leave a revision that describes more sessions than were actually saved. It can also leave only part of the plan available to resume. The individual database writes are protected, but the complete planning operation is not one all-or-nothing save.

The intended behaviour should be:

```text
SAVE_PLAN(revision, sessions):
  validate the revision and every session before writing
  begin one database transaction covering both record types
  allocate the revision number inside that transaction
  save the revision record
  save every session record
  queue all matching sync changes in the same transaction
  if any write fails:
    cancel the whole transaction
    report that no part of this plan was saved
  otherwise:
    report the complete plan as saved
```

This is a real consistency boundary, not a cosmetic concern. The repair must preserve the existing append-only session history rules, revision-number uniqueness across tabs, and cloud sync outbox behaviour. It should be handled as one deliberate storage change; do not try to simulate atomicity with compensating deletes after a partial save.

Until that transaction exists, the UI must not imply that the whole plan was saved merely because some sessions were saved. The current code now reloads the records that actually committed and reports exactly how many sessions were saved if session construction or a write fails. The underlying partial-save risk remains; the all-or-nothing transaction is still the proper long-term repair.

## Questions to resolve before optimisation

1. **Capacity model:** Does the current workload envelope use the evidence it claims to use, and are its estimates calibrated against observed outcomes? Compare the policy's inputs and outputs with real learner histories before changing weights.
2. **Priority model:** Which factors actually affect ranking, which are explanatory only, and which are currently dormant? Every factor needs a plain-language definition, direction, scale, cap and evidence source.
3. **Candidate competition:** How are Memory, Exam Questions, Topic revision, Tasks and Commitments competing for finite capacity? Identify whether the combined planner truly optimises the learner's stated objective or applies sequential rules that can starve a category.
4. **Horizon consistency:** Are later-day plans using the same constraints and decision semantics as today's plan? Identify deliberate differences (such as readiness or stretch) and explain them.
5. **Reservation correctness:** Can a session saved in one tab, revision or horizon day be duplicated by another planning pass?
6. **Uncertainty:** When duration or evidence is sparse, does the Scheduler abstain, use a labelled prior, or quietly manufacture precision?
7. **Replanning:** Which source changes should trigger a rebuild, which should only update provenance, and which should be ignored?
8. **User-facing truth:** Does each displayed reason accurately describe the factor that changed the decision, rather than merely naming a nearby concept?

## Next refactoring sequence

1. Keep the algorithm in `schedulerTool.js` for now. Add internal section headings and reorder only where doing so is semantics-preserving.
2. Split `buildPlan` into named orchestration stages that mirror the pseudocode. Initially these can remain nested functions so their shared state and ordering are explicit.
3. For every stage, document its inputs, outputs, side effects, invariants and failure conditions.
4. Trace each stage to the domain policy it calls. Keep scoring/selection logic in policy modules only where the policy is genuinely reusable or independently meaningful.
5. Compare the implementation line-by-line with this map. Record deviations, dead branches, duplicated calculations, misleading explanations and unimplemented claims.
6. Only after the flow is understood, choose whether any stage deserves a separate module. A module is justified by a stable responsibility and a clearer dependency boundary, not by line count.
7. Optimise only against a stated objective and representative scenarios. Preserve the old behaviour where it is correct; where it is wrong, record the intended behaviour and why it changes.

## Current internal structure of the Scheduler controller

The large controller remains one file for now, but its responsibilities are now visibly grouped with plain-language section headings. Topic allocation and future-date planning are named nested functions, `buildTopicRevisionStage` and `buildFutureDayPlan`. Both today and later dates use the same Topic allocation function with their own date and capacity inputs, rather than maintaining two copies of the budget logic.

The main `buildPlan` flow is labelled in order:

1. Load due learning work and duration history.
2. Establish today's date, the planning horizon and existing reservations.
3. Gather Tasks, Commitments and source summaries.
4. Rank Memory and Exam work and calculate today's workload target.
5. Add Topic revision from the remaining budget.
6. Place today's sessions.
7. Prepare later dates using their own due work and availability.
8. Combine placements, deferrals and unestimated work.
9. Remove assigned items from deferred lists.
10. Capture the decision record.
11. Save the revision and its Learning Sessions.
12. Refresh the screen from saved records.

These labels do not change the algorithm. They make the order and purpose visible before deeper restructuring. The next useful extraction should be another named stage with clear inputs and outputs, not a module split for its own sake.

## Audit discipline

For every proposed change, record:

- **User capability or invariant:** what meaningful behaviour improves or becomes safer?
- **Current behaviour:** what the code demonstrably does now.
- **Intended behaviour:** what the pseudocode says should happen.
- **Evidence:** exact functions, data fields, policy calls and representative scenarios.
- **Change:** the smallest coherent correction.
- **Trade-off:** complexity, performance, data migration or behavioural consequences.
- **Verification:** only tests that protect an important contract, plus manual/owner acceptance where visual or product judgement is required.

Do not add tests merely to inflate coverage. Do not remove tests merely to reduce counts. A test is worthwhile when it protects a meaningful invariant or a known failure mode.


## Audit finding: Topic sessions require declared clock availability

**Author intent found in the existing browser acceptance test:**

`tests/browser/topic_revision.py` explicitly states that a workspace without declared availability must not save Topic sessions that would become stranded ready reservations. It asserts that the Topic remains in `#schedulerUnscheduledTopics` and that no Topic Learning Session is saved. After the learner declares weekly availability, the same Topic must become a placed, persisted session.

The original source filter in `schedulerTool.js` implements that contract:

```text
if clock availability is unknown:
  save Memory and Exam sessions as explicitly unslotted work
  keep Topic revisions in the unscheduled list; do not save Topic sessions
otherwise:
  save only sessions that received a permitted clock-time placement
  leave unplaced Topic work visible as unscheduled/deferred
```

This is an intentional activity-specific boundary, not a defect. Memory and Exam sessions can be started as unslotted work from their respective activity runners. Topic revision is exposed through a separate Scheduler workflow and is only converted into a Learning Session once a real permitted slot exists. Persisting an unslotted Topic session would create a ready reservation with no valid scheduled placement and could strand it.

**Earlier audit mistake and correction:**

A source-only review initially treated the Topic exclusion as accidental and changed the unknown-availability branch to save every session. That interpretation contradicted the existing acceptance test and the product rationale in its comment. The change was reverted in commit `a25e4cdd`; the original Topic exclusion is preserved.

The useful parts of that earlier edit remain: `todayAssignedItemIds` is derived from the sessions actually saved, and `allSavedSessions` is a more accurate name than `allPlacedSessions` because today's Memory/Exam sessions may be saved without clock slots.

**Current rule:**

- Unknown availability: Memory/Exam sessions may be saved as unslotted work; Topic revisions remain visible but unsaved and unreserved until a real permitted slot exists.
- Declared availability: only sessions with a valid whole-session placement are saved; unplaced Topic work remains unscheduled.
- No clock times are fabricated, and declared blocked availability is never relaxed.

**Verification:** the existing `topic_revision.py` browser scenario already covers both sides of this contract: no Topic session without declared availability, then a placed Topic session after availability is declared. It must pass on the exact current PR head before this contract is considered verified.



## Scheduler policy and supporting-module map (source inventory, 20 December 2026)

This is a map of the current files, not a claim that every module is necessary. The major live Scheduler policies have now been traced through their inputs, outputs and user-visible effects. The repository-wide caller check is complete: the across-horizon export had no production caller and only its own obsolete unit tests referenced it. The export and those tests have been removed; the live single-day placement and horizon-replanning policies remain.

| File | Actual responsibility indicated by its exported API | Boundary to preserve / question to test |
|---|---|---|
| `schedulerTool.js` | Browser controller: loads state, coordinates plan creation, renders the Scheduler, persists revisions/sessions and handles learner actions. | It currently owns too many layers in one controller. First make the sequence explicit; do not extract code until each stage has a clear contract. |
| `schedulerAvailabilityPolicy.js` | Normalises weekly windows and fixed events; resolves local date/time; builds date-specific availability snapshots. | Must distinguish unknown, blocked, declared-but-empty and genuinely free time. DST and local-date interpretation are correctness rules, not formatting details. |
| `schedulerSessionPlacementPolicy.js` | Places whole finite sessions into confirmed free intervals; returns placements and explicit deferrals. | Must not split sessions, invent availability, overlap slots or silently lose an unplaceable session. |
| `schedulerHorizonPlanningPolicy.js` | Sequences future dates, passes each date's own snapshot to the day planner, prevents duplicate item allocation and records placed/deferred results. | Future dates require declared availability and real slots. Today may save Memory/Exam work unslotted, but Topic revisions still require a real permitted placement. Whether future dates should also support unslotted work remains a product decision. |
| `schedulerRevisionReservationPolicy.js` | Collects already-committed work from prior revisions and detects sequence conflicts. | Establish exactly which revision series and session states reserve an item, and when a reservation expires. |
| `schedulerSourceAdapter.js` | Read-only projections of Tasks, Commitments, Timer and Mindmap associations into Scheduler-facing signals. | A projection must not mutate source-owned records. Confirm which signals actually affect planning and which are merely displayed. |
| `schedulerSourceWatermarkPolicy.js` | Creates and compares compact fingerprints of source inputs to detect meaningful changes. | Every included field must be relevant to a planning decision or its explanation; every omitted field must be intentionally irrelevant. Avoid making harmless writes trigger rebuilds. |
| `schedulerReplanTriggerPolicy.js` | Classifies durable changes and expected Scheduler-originated writes into replan reasons. | Expected writes must not cause self-triggered replan loops; external changes must not be hidden as expected writes. |
| `schedulerRevisionDiffPolicy.js` | Compares immutable plan revisions for changes in membership and placement. | A plan diff is not a diff of canonical learning records or evidence. Keep those meanings separate. |
| `schedulerDecisionExplanation.js` | Normalises structured decision factors for presentation. | This is a data-shaping helper, not the source of ranking. The UI shows factor labels/effects/contributions, but not the full `decisionInputs` snapshot; current explainability is factor-level. |
| `schedulerTodoFinishPolicy.js` | Builds suggestions for finishing Todo checklist work from task-effort recommendations and learner response history. | These are suggestions, not automatically timed Scheduler sessions. Do not describe them as placed work. |
| `dailyWorkloadEnvelopePolicy.js` | Calculates recommended workload, essential floor and optional stretch from reported/historical capacity, readiness and demand. | The target is not a requirement to fill every minute. Inspect all caps and fallback paths; unknown history must not masquerade as measured capacity. |
| `mixedLearningSessionPolicy.js` | Combines Memory and Exam candidates, normalises estimates, harmonises priorities, applies coverage logic and builds the main mixed plan. | Topic revision is currently appended separately. This is sequential allocation, not one three-way competition. |
| `microSessionPolicy.js` | Resolves a daily study budget, packs candidate work into finite micro-sessions and resolves recovery breaks. | Separate the workload target, item selection, session packing and break advice. Confirm that no layer silently changes another layer's budget. |
| `topicRevisionPolicy.js` | Ranks active Topics using elapsed time since revision, Topic priority, weakness, linked assessment urgency and Memory/Exam activity evidence. | Evidence counts are activity signals, not mastery. Check whether all score terms and tie-breaks are explained to the learner. |
| `topicSessionPlanningPolicy.js` | Converts ranked Topic recommendations into one-item, finite Topic revision sessions within a supplied residual minute budget. | This does not decide whether Topic should compete with Memory/Exam; it only packs the recommendations it receives. |
| `learningSessionLifecycle.js` | Pure state machine for creating, starting, pausing, resuming, progressing, recording first-pass/repair outcomes and stopping a Learning Session. | Persistence and UI execution are separate. Check that the controller calls every transition consistently and never treats queue exhaustion alone as formal completion. |
| `sessionProgressPolicy.js` | Pure Memory-session progress accounting. | Do not generalise a Memory-specific helper to all activity types without evidence. |
| `sessionRepairPolicy.js` | Pure policy for selecting a finite repair sweep and classifying repair attempts. It is called by `learningSessionLifecycle.js` for Learning Session repair; it does not mutate the live Memory SRS queue. | Keep the boundary explicit: integrated into Learning Sessions, not into the standalone Memory review queue. |
| `sessionEta.js` | Duration and remaining-time estimates, including sample trust and calibration summaries. The Scheduler consumes `estimateCardsMs` as the fallback duration for Cards without explicit estimates. `hasObservedCardPace` uses the same sample-validation rule to label that estimate as observed pace or a default prior, so the displayed provenance cannot disagree with the estimator about whether a usable sample exists. Its daily capacity model is separate and uses historical productive-time samples. | Card pace history is a planning input and is now included in source watermarks. Do not confuse per-Card duration estimation with daily capacity estimation. |
| `retentionSessionAdapter.js` | Connects Memory evidence to the experimental retention predictor and item-local prediction-error calibration. Its header explicitly says it does not touch live SRS. | Experimental prediction/calibration must not be described as changing live spaced-repetition scheduling unless a separate integration proves it. |

### Source-level findings and design boundaries
**Card-pace provenance correction:** a sample is valid when `actualMs > 0` and the observed card count is positive, using `graded` when positive and otherwise falling back to `cards`. The estimator already used this rule; the Scheduler's `durationSource` label previously used nullish coalescing, so an explicit `graded: 0` incorrectly labelled a valid `cards` sample as the default prior. Normal Memory candidate provenance, carried-forward Memory obligations and the source-watermark projection now use the same finite positive per-card sample rule through `hasObservedCardPace` or its equivalent projection check. Unit, candidate-level and watermark-parity regression tests cover the legacy `graded: 0, cards: N` shape.


1. **The word “repair” has two distinct meanings.** The Learning Session lifecycle records first-pass and repair outcomes. The separate `sessionRepairPolicy.js` selects repair-sweep candidates, but its header explicitly says it is not wired into the live Memory queue. Documentation must not conflate recording a learner's repair result with automatically selecting and presenting a repair sweep.
2. **Retention prediction is not live SRS.** `retentionSessionAdapter.js` describes an experimental bridge and explicitly disclaims changing live SRS. Any claim that Scheduler or Memory intervals adapt from this predictor requires proof of a caller and a persisted policy effect.
3. **The Scheduler's decision-explanation module does not make decisions.** It normalises factors. Ranking and selection occur in the relevant candidate and workload policies. The explanation layer must faithfully expose those decisions, not be mistaken for their source.
4. **Topic revision is a separate allocation stage.** `topicRevisionPolicy.js` ranks Topics; `topicSessionPlanningPolicy.js` turns those recommendations into sessions. Neither currently makes Topic compete directly against Memory and Exam candidates in the shared ranking.
5. **The horizon has a deliberate-looking but not yet fully justified reservation distinction.** The horizon policy says future items are reserved only after a whole session receives a real contiguous slot. Today's unknown-availability path saves Memory/Exam work as unslotted sessions and reserves those IDs; Topic revisions remain unscheduled and unreserved. The audit must determine whether future dates should also retain unslotted work when their availability is unknown, or whether future dates should remain unavailable for planning until a clock window is declared. Record the product rule before changing it.

### Current audit coverage

- [x] Read the end-to-end Scheduler design map and record the primary planning stages.
- [x] Inventory Scheduler policy and supporting-module responsibilities.
- [x] Trace the unknown-clock Topic-session exclusion to its existing acceptance test and preserve the intended rule.
- [x] Trace every live `buildPlan` stage to its policy calls, source inputs and storage effects.
- [x] Complete first-party source and test caller search; remove the unused across-horizon placement export and its obsolete tests.
- [x] Trace the decision-explanation path against the ranking/selection policies; it labels supplied contributions and does not recalculate scores.
- [x] Document the future-day unknown-availability contract: future dates require declared, unblocked availability and real slots; whether to support future unslotted work remains an explicit product decision.
- [x] Review the full session lifecycle, source evidence requirements, repair sweep and future-obligation retirement.
- [x] Review source watermarks and replan triggers as one end-to-end change-detection system, including previously missing Memory profile and local Card-pace inputs.
- [x] Align observed Card-pace validity across the estimator, ordinary candidates, carried-forward Memory obligations and source-watermark projection; add legacy-record regression tests.
- [x] Review revision allocation, append-only session persistence, reservation rules and partial-write handling.
- [x] Run the focused Scheduler pure-policy and browser acceptance suites. Frontend workflow `50665337073` passed the Scheduler browser sequence at code/test head `1279eabe0a11e44446a11d368f281a87075628fe`; the full workflow later failed in the separate onboarding/full-delete scenario. The documentation-only PR head is `9e9f88f8bf4824692f8ac5b461b40308063fdec2`.


## Detailed trace: the live `buildPlan` orchestration

The following trace describes the live controller in PR #87 and is maintained alongside the current audit branch. It records what the controller actually does, including where the design deliberately differs between today and future dates; consult the PR head for the exact source commit.

### 1. Controls and scope

The controller resolves one subject and reads the selected activity mode:

- `memory-only`: Memory candidates only; Topic recommendations are disabled.
- `exam-only`: Exam Question candidates only; Topic recommendations are disabled.
- `mixed`: Memory and Exam candidates enter the mixed planner, then Topic revision is appended from the remaining budget.

The revision-series identity is the combination of subject, activity mode and exam mode. Exam scope separately carries selected Topic IDs, specification references and paper ID. The controller validates positive available minutes and a positive soft session target. Recovery-break settings must either both be present or both be absent, and supplied values must be positive.

**Important wording correction:** the activity mode does not currently mean “all selected activities compete together”. In mixed mode, Memory and Exam Questions compete in the shared planner; Topic revision is allocated afterwards from leftover budget.

### 2. Load learning inputs and establish the planning date

The controller loads due Cards and Analysis nodes only when Memory is enabled, and reads the learner profile and Memory ETA history. It then:

1. Reads the configured Scheduler time zone.
2. Converts the current timestamp into today's date in that time zone.
3. Builds the availability snapshot for the configured look-ahead horizon.
4. Reloads saved Learning Sessions and plan revisions immediately before planning, so changes made by another Scheduler tab are included.
5. Collects reservations for the current revision series and horizon.

The fresh reload is important: reservations based only on the page's initial state could allow two tabs to assign the same item.

### 3. Resolve today's permitted capacity

Let:

- `R` = minutes reported by the learner, converted to milliseconds.
- `H` = today's hard available time after fixed events, when availability is declared.

Then:

```text
if availability is declared:
  today's usable capacity = min(R, H)
otherwise:
  today's usable capacity = R
```

A local date/time can resolve to no instant (a spring-forward gap), one instant, or two instants (an autumn repeated hour). A repeated time requires an explicit `earlier` or `later` disambiguation; otherwise that interval is excluded. A nonexistent or unresolved weekly window is excluded, but other valid windows can still be used. A confirmed fixed event that cannot be resolved is treated more conservatively: because it could overlap any permitted interval, the whole day's free intervals are withheld until the learner fixes it. If the resolved availability is declared but no permitted time remains, planning stops. If availability is unknown, the minute budget remains usable for Memory/Exam work without clock times; Topic revisions remain unscheduled until a real permitted slot exists.

The soft session target is capped at this effective capacity. It is not an independent extra allowance.

### 4. Reconstruct source work and reservations

The controller builds a read-only source snapshot for Tasks, Commitments, Timer history and linked knowledge records. It separately collects unresolved future obligations from earlier sessions.

It removes reserved work from:

- due Memory Cards,
- due Analysis nodes,
- Exam Questions,
- carried-forward Memory obligations,
- carried-forward Exam Question obligations,
- the wider Memory pools used for candidate generation.

The reservation check adds the activity prefix where necessary (for example, `memory:` or `exam-question:`). This prevents an item ID from one activity namespace being confused with another.

The controller calculates Memory and Exam duration estimates and collects historical daily samples using the Scheduler's configured time zone.

### 5. Build the primary Memory/Exam plan

The controller calls `buildMixedLearningSessionPlan` with the filtered candidates, learner profile, duration evidence, retention calibration state, Tasks, Commitment occurrences, Assessments, Exam scope, future obligations, capacity, readiness, stretch choice, session target, break settings, current time and time zone.

This policy returns the primary sessions, workload envelope, deferred and unestimated candidates, counts and decision factors.

The key distinction is that the controller does not itself calculate the candidate ranking. It supplies the evidence and constraints; the mixed planner and its subordinate policies make those decisions.

### 6. Append Topic revision from the remaining target

The nested `buildTopicRevisionStage` is shared by today and future dates. It:

1. Produces Topic recommendations only in mixed mode.
2. Uses Topic revision history, Topic priority/weakness, assessment urgency and linked Memory/Exam activity evidence.
3. Chooses a workload target from the selected target, then the daily budget, then available time.
4. Caps that target at the date's available minutes.
5. Subtracts the primary Memory/Exam workload already allocated.
6. Converts the remaining minutes into finite Topic sessions using `buildTopicStudySessions`.

Therefore:

```text
Topic budget =
  max(0, min(date availability, date workload target)
         - primary Memory/Exam workload)
```

Topic recommendations are ranked, but Topic does not displace a Memory or Exam item already selected by the primary planner. This is a sequential policy choice, not a common ranking.

### 7. Place today's sessions

The controller passes all today's sessions to `placeSchedulerSessionsInAvailability`, with the current time as a not-before threshold.

- If availability is declared, only sessions with a valid full-duration placement are saved for today. Unplaced sessions remain deferrals.
- If availability is unknown, Memory/Exam sessions are saved without a clock slot. Topic revisions remain in the unscheduled list and are not persisted as Learning Sessions until a real permitted placement exists.
- No session is split to fit a smaller interval, and no clock time is fabricated.

All item IDs in sessions actually saved today are reserved against later horizon dates. This is why the reservation set must be derived from `todaySessionsToSave`, not just from clock placements.

### 8. Build future dates independently

The future-day callback reconstructs the Memory/Exam candidate pool for each date using the items not already assigned earlier in the plan. It builds a source snapshot for that date and calls the same mixed planner with:

- that date's hard available minutes,
- that date's date key and end-of-day timestamp,
- the same learner profile and relevant evidence,
- the same activity and Exam scope,
- optional stretch disabled,
- that date's own session target.

It then calls the shared Topic allocation stage with that date's capacity and selected workload target. This avoids leaking today's reported minute limit into future Topic allocation.

The horizon policy processes only future dates whose availability is declared, not blocked, and greater than zero. It reserves an item's ID for a later date only after a whole session has a real permitted slot. A session that cannot fit is deferred and its items remain eligible on a later date. This future-date rule is intentionally different from today's unknown-availability rule: future dates are not saved as unslotted sessions when their clock availability is unknown.

**Product question, not yet a defect:** should a future date with unknown availability be allowed to hold unslotted work in the same way as today? The current policy says no. Keep this as an explicit product decision; do not silently change it during refactoring.

### 9. Reconcile and persist

The controller combines today's saved sessions with placed future sessions, removes assigned IDs from visible deferral lists, and deduplicates deferred work by stable item ID. It then builds the revision manifest, including source watermarks, workload evidence, decision factors, future-obligation summaries, breaks, unestimated work and deferrals.

The current persistence sequence is not atomic:

```text
save revision manifest
for each session:
  construct session record
  save session record
if a session fails:
  reload what actually exists
  report partial save and tell learner not to start the incomplete plan
```

This accurately reports partial persistence, but it does not prevent it. The revision can exist with only some of its sessions. The existing warning is damage containment, not an all-or-nothing transaction. A future storage repair must establish whether the session records, revision record and sync outbox can be committed in one transaction without breaking multi-tab revision numbering or append-only history.

### 10. Refresh from durable records

After successful saves, the controller reloads sessions and revisions from storage and renders the plan and saved-session list. This means the visible result is based on persisted records rather than assuming that the in-memory plan was fully written.

### Trace review: findings and boundaries

- **Confirmed:** today's unknown-availability path preserves unslotted Memory/Exam sessions; Topic revisions remain unscheduled until declared availability provides real slots.
- **Confirmed:** future dates require declared, unblocked, positive hard availability; their sessions need real contiguous clock slots before they reserve items.
- **Confirmed:** Topic revision is a residual-budget stage after Memory/Exam planning.
- **Confirmed:** future Topic allocation uses each future date's selected workload target and hard availability, not today's reported available minutes.
- **Confirmed:** optional stretch is disabled for future-day planning, even if selected for today. This avoids assuming that today's optional stretch preference is a repeating daily instruction.
- **Confirmed:** future-day planning uses the same learner profile and historical daily samples as today, but recalculates the date-specific candidate plan and workload envelope.
- **Completed in this audit:** candidate ranking and workload-envelope formula; Memory/Exam eligibility; exact obligation resolution; revision manifest contents and source-watermark semantics; session transitions and evidence requirements; revision-number allocation, append-only session storage and partial-write handling.
- **Completed:** repository-wide caller verification and removal of the unused across-horizon placement export plus its obsolete tests.
- **Remaining:** exact-head execution of the focused Scheduler acceptance suites. The current PR head has no workflow result; the last observed frontend run passed account lifecycle, then failed in the onboarding delete-all test before later Scheduler browser suites ran.


## Detailed trace: candidate ranking, essential work and session packing

### A. Which candidates enter the shared ranking?

The mixed planner builds Memory candidates using the existing Memory candidate policy unless the caller supplies an already-built Memory list. It builds Exam Question candidates from the selected scope, attempt history, question versions, mode, weights and duration estimates.

Memory candidates without a positive usable duration are separated into an unestimated list. Exam Questions without a positive usable duration are separated in the same way. They remain reportable, but cannot enter timed session packing. No zero-minute estimate is invented.

Additional carried-forward Memory obligations are merged with ordinary Memory candidates by stable ID. If the same item appears in both sources, the planner merges its reasons and obligation sources instead of scheduling it twice.

### B. How unlike Memory and Exam scores are compared

Memory's native priority score and Exam Question's native score are built by different policies. Their raw numbers do not share a meaningful unit. The mixed planner therefore:

1. Sorts Memory candidates by their native score and separately sorts Exam candidates by their native score.
2. Converts each candidate's position into a percentile from 0 to 1 within its own activity group.
3. Gives tied native scores the average of their tied rank positions.
4. Gives a one-item group a relative priority of 0.5.
5. Adds a fixed +0.08 to Exam Questions.
6. Adds a fixed +0.18 to carried-forward obligations.
7. Stores both native and converted values in the candidate's decision record.

In plain terms: the percentile says how highly this item ranks against other items of the same type. The two types can then be compared without pretending that a Memory score of 40 means the same thing as an Exam score of 40.

The bonuses are strategic policy choices, not learned values. They can change which activity wins when candidates are close. Their justification and usefulness must be evaluated; the fact that they are explicit does not prove they are optimal.

### C. How Topic coverage changes the order

After essential classification, the planner applies explicit Topic-coverage balancing to the ranked Memory and Exam candidates.

For each candidate:

- Read the canonical Topic IDs explicitly linked to its source record.
- Count how many already-selected candidates cover each linked Topic.
- Use the least-covered linked Topic as the candidate's coverage count.
- For an unprotected candidate, multiply its priority by:

[
	ext{coverage factor} = rac{1}{sqrt{1+n}}
]

where (n) is the least-covered Topic's prior selection count.

- For essential, learner-selected or carried-forward candidates, use a factor of 1: they are not demoted by coverage balancing.
- Select the highest adjusted priority, update the coverage counts, then repeat.

This is a diminishing-returns rule: a discretionary candidate linked to a Topic already represented in the plan becomes less competitive, giving other explicitly linked Topics an opportunity. It does not establish that the selected Topic has been mastered, and it cannot balance a candidate whose source record has no Topic links.

### D. What qualifies as essential?

The essential-work policy is deliberately conservative. An item enters the essential tier only when at least one explicit rule applies:

1. It is unfinished work carried forward from an earlier Learning Session.
2. The learner explicitly promotes it through the essential override.
3. Its source explicitly marks it as essential.
4. It has high recorded importance and a confirmed deadline due today or overdue.
5. It is a Memory item with high recorded importance and a scheduled Memory review due today or overdue.

A due Memory review by itself is not essential. A deadline by itself is not essential. An upcoming deadline is not yet urgent. Unknown importance or deadline evidence stays unknown. A learner's discretionary override cannot erase a persisted unfinished-work obligation.

The classification is attached to the candidate's decision inputs. The session packer then places all essential candidates ahead of discretionary candidates, while preserving priority order within each tier. Essential status is a tier boundary, not an extra numeric score bonus.

### E. How the workload envelope chooses the daily target

The current implementation has two distinct capacity adjustments. They must not be collapsed into one vague phrase such as “stretch”.

**First: the provisional capacity budget.**

The capacity estimator takes valid positive historical productive-time samples, calculates their median and median absolute deviation (MAD), and compares the variability with the median:

[
v = rac{	ext{MAD}}{	ext{median}}
qquad
s = rac{1}{1+v}
]

When enough valid history exists (four days by default), (s) reduces the configured provisional uplift towards the learner's reported availability.

```text
if reported availability and enough history exist:
  provisional target =
    min(reported availability,
        historical median
        + (reported availability - min(reported availability, historical median))
          * configured uplift ratio * stability factor)
else if reported availability exists:
  provisional target = reported availability
else if enough history exists:
  provisional target = historical median
else:
  no usable budget
```

The default configured uplift ratio is 0.2. It is a cautious movement from observed typical productive time towards the amount the learner says is available. It is not the optional stretch choice.

**Second: the recommended and optional-stretch envelope.**

The envelope uses the provisional target as its base. It calculates:

- Total estimated candidate demand.
- Estimated essential demand.
- An essential floor, capped by the planning limit.
- A readiness adjustment: low readiness scales the base target to 80% by default; normal, good or unknown readiness do not increase it.
- A recommended target, capped by the planning limit and raised where necessary to cover the estimated essential floor.
- A separate optional stretch suggestion, only when the learner opts in and enough history, hard availability, useful remaining work and non-low readiness all exist.

The two adjustments are sequential but not two unrestricted 20% increases. For example, with a reliable 60-minute historical median, 120 minutes reported and a stability factor of 1, the provisional budget is 72 minutes. The optional stretch is then limited by remaining useful work, hard availability, the 12-minute stretch cap and the 3-minute headroom left under the 80%-efficiency ceiling. The maximum target becomes 75 minutes, not 84 or 86.4 minutes. Low readiness disables optional stretch.

The optional stretch is capped by the smallest of:
- remaining estimated useful demand,
- remaining hard availability,
- 20% of the historical capacity anchor, damped by the stability factor,
- the amount that keeps marginal capacity efficiency above the configured minimum (80% by default).

The recommended target is the normal plan budget. Optional stretch is a separate target and is added only when the learner explicitly selects it. Good readiness does not automatically increase the recommended target.

**Why this needs product scrutiny:** the provisional target can already move above the historical median towards reported availability, and the separate optional stretch can then add another bounded increment. These are two different controls with different purposes, but both are capacity-uplift mechanisms. The UI and decision explanation must name them separately. Their combined behaviour should be evaluated against observed study histories rather than assumed sensible because each cap is individually conservative.

### F. How finite sessions are packed

The micro-session allocator receives the already-ranked candidates and the selected daily target.

1. Remove duplicate candidate IDs and candidates without a positive duration.
2. Sort essential items first, then by adjusted priority, decision order, due time and stable ID.
3. Add the next item to the current session unless it would exceed the session target or item-count limit; if so, close the current session first.
4. Allow a single item to exceed the soft session target: it becomes its own finite session rather than being split.
5. Never allow the total scheduled study duration to exceed the selected daily budget.
6. If the next item would exceed the daily budget, defer it with its estimate, priority, reasons and decision inputs.
7. Calculate recovery-break suggestions between sessions only when both a continuous-study threshold and a break duration are supplied. Breaks are not counted as study time.

The session target is therefore a soft packing boundary, not a hard per-item maximum. The daily workload target is the hard study-minute ceiling for the packed sessions.

### G. Current ranking and workload review findings

- **The ranking is a sequence of policy choices, not a single learned optimiser.** Native Memory and Exam rankings are converted to percentiles; fixed cross-activity bonuses are added; Topic coverage then applies a diminishing factor; essential status later creates a protected tier in the packer. Each step can change the final order and needs its own explanation.
- **The capacity model has two uplift layers.** The provisional historical-to-reported uplift and the optional stretch band are distinct. This is not automatically wrong, but it is easy to misdescribe and should be tested as a combined policy.
- **Essential work is not guaranteed to fit.** The essential floor is capped by the planning limit. If essential demand exceeds that limit, the difference is exposed as unmet essential demand; the packer schedules only what fits. Unestimated essential work is reported but cannot contribute a duration to the floor.
- **Topic coverage only knows explicit associations.** It cannot infer missing Topic links or measure mastery.
- **Duplicate IDs in the micro-session packer are silently ignored after the first occurrence.** Earlier candidate-normalisation and coverage stages reject some duplicate cases, but this final allocator itself does not explain or report a duplicate dropped here. Trace all call paths and decide whether this should be a hard data-integrity error instead of silent deduplication.
- **The allocator's deferred list is generated by budget exhaustion.** It is not a full list of every candidate omitted earlier for scope, reservation, unknown duration or eligibility reasons. Those states are surfaced by other policy outputs and must not be conflated with “deferred”.


### Additional source-trace finding: retention forecasts are calculated even though they do not affect live priority

The live Scheduler passes `memoryIncludeRetentionForecast: includeMemory` to the mixed planner, while the retention-risk weight remains at its default of zero. The Memory candidate policy therefore calculates an experimental forecast for each eligible due Memory record when Memory is enabled, stores forecast details in the candidate's decision inputs and counts available forecasts.

With the current zero weight:

- the forecast does **not** add priority points;
- the forecast does **not** change the candidate's S/D/U-derived ordering;
- the forecast does **not** update live Memory review dates or SRS state;
- the forecast still incurs computation and increases the decision-provenance payload.

This is more precise than saying “retention prediction is disabled”. Forecast-derived ranking is disabled, but the forecast itself is an input to the later first-pass calibration/evaluation path: the prediction is saved with the session and can be compared with subsequent retrieval evidence. It is therefore not dead computation or provenance-only work. The retention benchmark recorded elsewhere in this audit found that the experimental predictor did not beat simple baselines. That is a reason to evaluate or replace the predictor's quality, not to remove the prediction event without redesigning the calibration path that consumes it.

### Additional source-trace finding: candidate de-duplication differs by layer

The candidate pipeline has several different duplicate behaviours:

- Memory candidate construction rejects duplicate source record IDs.
- Memory candidate-set merging intentionally merges the same Memory item from ordinary and additional-obligation sources.
- Coverage ordering rejects duplicate candidate IDs.
- Essential classification rejects duplicate candidate IDs.
- The final micro-session allocator silently keeps the first occurrence and drops later duplicate IDs.

The last behaviour can hide a planner integration error if a future caller bypasses the earlier validation layers. The allocator is a generic boundary and should normally fail loudly on duplicate IDs, or explicitly document why first-wins de-duplication is required. Trace every caller before changing this behaviour; do not add a redundant validation layer without a demonstrated path that can reach it.


## Candidate construction: Memory and Exam Questions

This section records the source-level behaviour of the two candidate producers. They do not themselves decide how much work fits today; they construct eligible items, calculate each activity's native priority and attach evidence. The mixed planner then makes the cross-activity comparison and finite session allocation.

### Memory candidate construction

Source: `memoryCandidatePolicy.js`, reusing `memoryPolicy.js` and `memoryState.js`.

For each supplied Card and Analysis record:

1. Require a stable, unique record ID across both kinds. Duplicate IDs are rejected.
2. Read the current Memory state from the record's metadata. Missing fields receive the current-schema defaults (new item: S=1, D=1, U=0.5, zero reviews, no next-review date).
3. If a positive `nextReview` timestamp is later than the planning time, exclude the item as future work. A missing/zero review date remains eligible as new work.
4. Determine the learning phase from review count, recent grades, easy streak, stability and uncertainty. The phase thresholds can be overridden in the learner profile.
5. Reuse the existing Memory priority function. Its raw score is:
   ```text
   1
   + overdue days
   + (uncertainty × 0.8)
   + learning-phase adjustment
   + ((importance - 1) × 2), when importance exists
   ```
   Phase adjustment: new +0.6; warming +0.45; stabilising +0.3; stable 0; mastered -0.4. Importance is clamped to 1–5. The score is divided by `sqrt(max(1, ln(heapSize + 1)))`. The heap size is the supplied size or, by default, the total number of supplied Cards and Analyses.
6. Keep the factors, state snapshot, phase settings, evidence references and raw/normalised score with the candidate. Candidate construction is read-only: it does not change the Memory state or review date.
7. Estimate a Card's duration from an explicit item estimate when available; otherwise use the existing observed session pace, falling back to the cold-start Card prior. Analysis items have no invented duration prior: without an explicit estimate they remain visible as unestimated work and cannot be packed into a timed session.

The phase classifier is not a direct measure of mastery. It is a rule-based label derived from the stored review history and current profile thresholds. In particular, the `mastered` label requires the stability threshold, an easy streak and low uncertainty; it should not be presented as externally validated mastery.

The existing Memory S/D/U priority is preserved deliberately. This Scheduler bridge does not replace the standalone Memory route or update the S/D/U transition. It filters future reviews and reuses the current priority score.

### Why zero-weight retention forecasts are still calculated

The live Scheduler passes `memoryIncludeRetentionForecast: true` whenever Memory is included, while `memoryRetentionRiskWeight` remains zero.

This means the forecast does **not** change today's Memory priority or the live SRS interval. It is nevertheless not dead computation: the forecast is retained with the planned item, then the first-pass workflow can evaluate the previous forecast against a later retrieval outcome and update the separate retention-calibration history. The Scheduler rebuilds those calibration states from saved Learning Session events when it loads.

Therefore the correct description is: **forecasting is active as a calibration/evaluation signal; forecast-derived ranking is disabled.** Removing the forecast from live planning would also remove the prediction anchor needed by that later evaluation path. The benchmark still says the predictor has not beaten simple baselines, so its predictive quality remains experimental; that is a model-quality question, not proof that the current forecast call is unused.

### Exam Question candidate construction

Source: `examQuestionSelectionPolicy.js`.

The candidate builder first requires a finite scope. At least one of question ID, subject, qualification, exam board, specification reference, Topic, skill or paper must be supplied, unless the caller explicitly sets `allowUnscoped: true`. Supplied scope dimensions are combined with AND: a question must match every populated dimension. Within Topic, skill and specification-reference sets, matching is by intersection (at least one selected value).

Archived questions and out-of-scope questions are excluded. Duplicate non-empty question IDs are rejected. Attempts are grouped only when their evidence target kind is `exam-question`, then ordered newest first.

The question's content version is an integer of at least 1 (missing/invalid values fall back to 1). Only attempts whose recorded question version matches the current version contribute to current-version performance signals. The policy distinguishes:

- **Never attempted in NeuroNet:** no attempt exists for any version. Adds the coverage weight (default 45).
- **Changed content:** attempts exist, but none match the current content version. Adds the new-version weight (default 30). This is not treated as never exposed.
- **Due:** only when the caller supplies a valid due timestamp at or before `now`. Adds 55 by default. The policy does not invent a review date.
- **Recent mark loss:** the last three current-version attempts are considered by default. Their awarded marks and available marks are summed first, so the overall score ratio is mark-weighted. If below 0.75, a proportional weakness contribution is added, up to 30.
- **Low confidence:** the confidence values from those recent attempts are averaged (including attempts without marks). If below 0.6, a proportional contribution is added, up to 18.
- **Skill gaps:** each part with linked skills contributes a gap from its lost-mark ratio, or a full gap when lost-mark reasons exist but mark totals are unavailable. Per-skill gaps are averaged across observations; the mean of the observed skill gaps contributes up to 22. This is an observation-average, not a mark-weighted skill estimate.
- **Learner selection:** adds 100 by default.
- **Carried-forward obligation:** adds 125 by default.

The weights and thresholds are explicit, overridable inputs, not calibrated probabilities. These factors are added to form the Exam candidate's native score. The candidate also carries its scope, content version, attempt references, signals, weights, thresholds and duration estimate for explanation.

Eligibility is a separate gate from score:

| Mode | Candidate is eligible when |
|---|---|
| mixed | coverage, explicitly due, weakness, or learner-selected |
| coverage | coverage or learner-selected |
| weakness | weakness, learner-selected, or carried-forward obligation |
| due | explicitly due, learner-selected, or carried-forward obligation |
| selected | learner-selected or carried-forward obligation |

A carried-forward obligation is retained even if it would otherwise fail the selected mode's eligibility gate. A score does not itself make an item eligible. The current Scheduler scope is assembled from the selected subject plus selected Topic/specification filters and paper; it does not set qualification or exam board in this call path.

### Bringing Memory and Exam priorities onto one scale

The two native scores are not comparable: Memory's score is a normalised S/D/U urgency value, while Exam's score is a sum of configurable weighted signals. The mixed planner therefore ranks candidates separately within each activity group and maps those ranks to 0–1 percentiles.

For a group of N candidates, equal native scores share their average rank. A singleton group receives 0.5. The lowest score maps to 0 and highest to 1 when there are at least two distinct rank positions. It then adds:
- +0.08 to every Exam Question;
- +0.18 to every carried-forward obligation, regardless of activity.

These are strategic preferences, not learned values. With a small or empty activity group, percentile ranks are relative only to the candidates present that day; they are not absolute urgency measurements. No fixed Memory/Exam quota is imposed.

Next, explicit Topic links are used to reduce repeated selection of already-covered Topics. This is a scheduling-breadth adjustment, not Topic mastery evidence. Essential work, learner-selected items and carried-forward obligations are protected from that discretionary demotion. Essential classification and workload budgeting then operate across scheduled and unestimated candidates plus Todo/Commitment workload signals.

### Confirmed boundaries and questions

- Exam question marks are not converted into Memory S/D/U grades.
- Missing attempt history is described as “not attempted in NeuroNet”, not “never seen by the learner”.
- Only current content-version attempts affect current-version weakness/confidence/skill signals; old-version attempts still establish prior exposure.
- The recent mark ratio is weighted by available marks; the per-skill observation average is not. Whether skill gaps should also be mark-weighted is a policy question, not silently assumed.
- The default weights, thresholds, Exam bonus and obligation bonus are hand-set policy values. Their presence in decision provenance makes them inspectable, but does not establish that they are optimal.
- The Scheduler currently builds Exam scope from subject/Topic/specification/paper selectors. Qualification and exam-board matching are supported by the pure policy but are not currently populated by this Scheduler UI call.
- Candidate scoring and eligibility are separate stages. A high score cannot bypass the selected practice mode; a carried-forward obligation is the explicit exception.


## Availability, time zones and placement

Sources: `schedulerAvailabilityPolicy.js`, `schedulerSessionPlacementPolicy.js`, and `schedulerHorizonPlanningPolicy.js`.

### What the learner declares

- Weekly windows are permitted study times, expressed as weekday plus local `HH:mm` start/end. They must fit within one local calendar day; overnight windows are rejected.
- A fixed event is a hard block only when it is explicitly learner-entered and confirmed. Imported or unconfirmed records cannot silently remove study time.
- Fixed events must use the same IANA time zone as the Scheduler configuration. Changing the Scheduler zone therefore requires fixed events to be re-entered.
- The configuration has explicit bounds (42 weekly windows and 500 fixed events) and unique IDs.
- No weekly windows means availability is **unknown**, not a declaration that the learner has zero time. The separate available-minutes input remains the only capacity ceiling in that case.

### Convert local times into real intervals

The Scheduler derives the local date from the configured IANA time zone, not the computer's zone. It resolves each wall-clock date/time to one or more real timestamps:

1. A normal local time resolves to one timestamp.
2. A time skipped by the daylight-saving clock change has no valid timestamp and is excluded.
3. A repeated local time resolves to two timestamps. The learner must choose the earlier or later occurrence; otherwise the record is excluded and explained.

Weekly windows are projected only onto matching local weekdays. Overlapping permitted windows are merged into their union, so overlapping declarations do not double-count time. Confirmed fixed events are also merged, then subtracted from permitted windows. Overlapping fixed events are reported separately but their overlapping duration is subtracted only once.

A confirmed fixed event with an unresolved local time causes the Scheduler to fail closed for that date: when weekly windows exist, it exposes no free intervals for that date until the event is corrected. It does not guess which portion of the day is free. An unresolved weekly window is excluded; other valid windows can still be used.

The resulting snapshot distinguishes:
- declared permitted-window duration;
- time blocked by confirmed fixed events;
- remaining hard-available duration;
- unresolved events, overlaps and exclusions.

A day can be declared even when it has no valid remaining interval. This is different from the entire weekly availability configuration being undeclared.

### Place whole sessions

The single-day placement policy receives sessions that have already been selected and packed. It does not select extra work, invent free time or split sessions.

For each session in input order:
- require a trustworthy positive duration;
- scan permitted intervals from earliest to latest;
- place the whole session in the earliest remaining interval that can contain it;
- continue after a session that is too long, so a shorter later session can still use that interval;
- otherwise defer it with a reason.

Today's plan passes the current timestamp as `notBeforeAt`, clipping elapsed portions of today's windows. Future-day placement does not apply that threshold. Unknown availability and dates blocked by unresolved fixed-event times produce no placements. Input intervals that overlap or have invalid boundaries are rejected rather than silently repaired.

Recovery breaks are not part of the placement calculation and do not reserve clock time. They remain recommendations attached to the plan.

### Build future dates as separate plans

The live Scheduler does not simply carry today's already-selected sessions forward. It calls `buildSchedulerHorizonDayPlans`, which asks the planner to rebuild each later date using that date's own source snapshot, capacity and workload envelope.

A future date is skipped when availability is unknown, blocked by an unresolved fixed event, or has no positive hard-available time. For a usable date:

1. Exclude item IDs already assigned today or successfully placed on an earlier date.
2. Build that date's candidate plan and its own sessions.
3. Place those sessions inside that date's confirmed free intervals.
4. Validate session indexes, unique item IDs, placement-to-session duration, date identity, interval containment and non-overlap.
5. Reserve an item's ID only when its whole session is successfully placed. An unplaced item remains eligible for a later date.
6. Remap session indexes into one sequence across the horizon and attach breaks only to sessions that were actually placed.

This is why a session that cannot fit on Monday can be reconsidered on Tuesday, while an item successfully placed on Monday cannot be planned again on Tuesday. The future-day policy's validation is intentionally stricter than trusting a callback's placement output.

### Removed obsolete parallel path

The exported `placeSchedulerSessionsAcrossHorizon` function duplicated an older planning model: it carried today's preselected sessions across future dates under today's daily-budget ceiling. The live `schedulerTool.js` uses `placeSchedulerSessionsInAvailability` for one date and `buildSchedulerHorizonDayPlans` to rebuild each future date from that date's own availability, candidates, workload and reservations.

The repository-wide caller check found no production caller. Its only external references were its own dedicated tests. The unused export and those tests have therefore been removed. The evidence and exact code/test footprint are recorded in the final section, “Removed legacy across-horizon placement algorithm.”

### Verification boundary

The focused availability and placement test files cover local-zone date boundaries, early ISO years, confirmed versus imported events, overlap union/subtraction, DST gaps and repeated times, unresolved-event fail-closed behaviour, whole-session placement, elapsed-time clipping, unknown availability, future-day capacity and horizon de-duplication. The focused pure-policy suites and the Scheduler browser acceptance sequence passed in frontend workflow run `50665337073` at code/test head `1279eabe0a11e44446a11d368f281a87075628fe`. That run later failed in the separate onboarding/full-delete scenario; the Scheduler tests had already completed successfully.


## Replanning: source fingerprints and change detection

Sources: `schedulerSourceWatermarkPolicy.js`, `schedulerReplanTriggerPolicy.js`, `schedulerSourceAdapter.js`, and the orchestration in `schedulerTool.js`.

A saved plan revision stores one compact fingerprint for each source category. The fingerprint is computed from scheduling/evidence metadata, not full study content. The current source-fingerprint contract is version 6. An older saved fingerprint queues one policy-upgrade replan reason so the plan can be rebuilt once. A saved fingerprint from a newer app version fails closed and asks for an update rather than silently downgrading it. Known content-bearing fields (question/card text, answers, mark schemes, notes, contact details, secrets, event histories and other private text) are omitted. Special projections retain only the fields that the relevant policy actually reads.

 Before the revision and its sessions are written, the controller captures one source snapshot and passes the exact Card-pace history used by planning. It also supplies `plannedSessionEntries`: the watermark builder projects those not-yet-written sessions into the same ready/first-pass/empty-outcome shape they will have after persistence. This prevents a plan from immediately marking itself stale merely because its own new sessions were saved after the manifest. Existing sessions and the planned synthetic sessions are fingerprinted together.

When the Scheduler reloads, it rebuilds the current fingerprint and compares it with the latest saved revision for the selected subject. A changed category produces a human-readable reason. The event itself is only a hint: the canonical records are reloaded and compared before the plan is declared stale. This prevents cosmetic database writes from automatically forcing a replan.

### What causes a saved plan to be considered stale

The fingerprint covers Learning Session progress, Memory evidence, Exam Question attempts and content/scope, Topics and revision events, assessments, learner planning settings and availability, subject identity, Memory organisation and records, Todo tasks and recurring commitments.

Important special cases:
- Learning Sessions are projected into progress fields; event notes and retention payloads are not copied into the fingerprint. First-pass outcome and repair-state changes are represented directly.
- Todo fingerprints include open-task due/importance/essential state, checklist completion and confirmed effort samples. Completed tasks retain confirmed effort samples but no longer contribute their old deadline/importance.
- Commitment fingerprints use recurrence rules and occurrence completion/skip states, not descriptive notes.
- The Scheduler normalises the learner profile with the same `normalizeUserLearningProfile` policy used by Memory before candidate scoring. The fingerprint includes the resulting effective phase thresholds and expected-trials setting, because those are read by Memory candidate priority, plus Scheduler availability. Unrelated profile preferences and mutation timestamps are ignored.
- Memory's fallback Card-pace history is stored in localStorage, not IndexedDB. It affects candidate duration when a Card has no explicit duration estimate. It is now fingerprinted as per-card pace values and the observed-pace flag, without persisting the raw ETA record. A browser `storage` event refreshes the Scheduler when another tab changes that key; opening Scheduler after a same-tab Memory session also reads the latest value.
- Timer daily aggregates are context-only and do not affect scheduling, so they are refreshed separately without making the plan stale.
- Generic Mindmap links are undirected associations, explicitly not prerequisites and not scheduling gates. They currently appear in the source summary; their presence in source watermarks means link/record metadata changes can still refresh the plan's provenance even though the summary states `affectsScheduling: false`. Consider whether this should remain a plan-staleness trigger or be separated into context refresh.

### Trigger handling

1. A source write is classified into a store and readable reason. Unknown stores, unknown operations, legacy unscoped refreshes and Scheduler revision writes are ignored.
2. The first insert of each newly generated Learning Session is suppressed exactly once, using a set of expected session IDs. Later updates to that session remain eligible to trigger replanning.
3. Remote pull/snapshot notifications trigger a canonical reload only when they report a positive record count. The Scheduler compares fingerprints rather than trusting the aggregate count, because the sync batch may contain only Scheduler revision records.
4. A source change is queued only when its fingerprint differs from the saved revision. Duplicate reasons are coalesced; record IDs are combined.
5. After a replan, the source snapshot is compared again. A queued reason is retained only if its store is still different from the new saved revision, preventing late notifications from reopening a prompt after the rebuild.

### Important correction found during this audit

The first learner-profile fingerprint projection contained Scheduler availability only. The live Memory candidate builder also reads `profile.phaseThresholds` and `profile.expectedTrialsToMastery` to classify a Card/Analysis phase, which changes the priority score. A change to either setting could therefore alter the plan without changing the saved watermark.

The correction now fingerprints those two effective inputs. The Scheduler supplies the same defaults as Memory when no profile exists, so the first creation of an otherwise-default profile does not create a false stale-plan warning. Tests were added for threshold changes, expected-trial changes and unrelated settings.

### Context can still be part of a revision's recorded evidence

Timer history is context-only and does not trigger replanning. A Timer update refreshes the in-memory value used by the next plan build, while the current revision keeps the summary captured when it was created. Mindmap associations are also marked `affectsScheduling: false`, so they do not change candidate eligibility, ranking, workload or placement. However, the source summary is displayed in the plan summary and copied into each immutable revision's day-plan record. A change to those associations therefore changes the explanation attached to the saved revision, even though it does not change the selected work.

**Audit conclusion:** retain the Mindmap source fingerprint for now. Replanning refreshes the user-visible source context and records the new context in a new immutable revision; silently changing the existing revision would weaken the history. Keep the distinction explicit: this is a provenance/context change, not a scheduling decision. Timer history is different because it is refreshed in place as device-wide secondary context and is deliberately excluded from revision watermarks.


## Learning Session lifecycle and carried-forward work

Sources: `learningSessionLifecycle.js`, `sessionRepairPolicy.js`, `schedulerTool.js`, and the Learning Session storage rules in `db.js`.

A plan is not itself a live activity. Each planned micro-session becomes a separate Learning Session containing:
- stable references to the planned Memory, Exam Question or Topic items;
- the estimated duration and priority decision snapshot used when it was selected;
- the planning context and policy settings;
- mutable progress fields and an append-only event history.

The manifest stores references and decision evidence, not copied Card answers, question prompts or mark schemes. Every executable item must have a positive duration estimate. Duplicate item IDs are rejected.

### State transitions

```text
READY
  ├─ start ─> ACTIVE / FIRST PASS
  └─ stop ─> STOPPED

ACTIVE / FIRST PASS
  ├─ pause ─> PAUSED ─ resume ─> ACTIVE / FIRST PASS
  ├─ all first-pass outcomes recorded
  │      ├─ no repair items ─> COMPLETED
  │      └─ repair items ─> ACTIVE / REPAIR SWEEP
  │                              ├─ each repair resolved or exhausted
  │                              └─> COMPLETED
  └─ stop ─> STOPPED

PAUSED
  ├─ resume ─> ACTIVE (same phase and next item)
  └─ stop ─> STOPPED

ACTIVE / REPAIR SWEEP
  └─ stop ─> STOPPED
```

The first-pass scope is finite: it is exactly the item list saved in the session. The runner exposes the first item without a recorded outcome. The controller only records an outcome after it reloads the source tool's saved evidence matching both the Learning Session ID and target item ID. Exam marks remain in Exam Question evidence; Memory grades remain in Memory evidence.

Outcome mapping:
- Exam Question: score ratio 1 means correct, 0 means incorrect, between 0 and 1 means partial; missing score means unknown.
- Memory: `easy` means correct, `kinda` means partial, `didnt_know` means incorrect; missing/other evidence means unknown.
- Topic: completing the revision action records `unknown`, because the event proves revision activity, not recall or mastery.

The UI obtains the next first-pass item from `getNextLearningSessionItem`. The pure lifecycle accepts any not-yet-recorded item ID during first pass; the controller, not the pure transition function, supplies the next item in sequence. Repair attempts are stricter: `recordRepairOutcome` requires the exact next ID in the saved shuffled repair queue.

### Repair sweep

After every first-pass item has an outcome, the lifecycle selects a finite repair sweep:
- incorrect retrieval is included;
- partial retrieval is included, except a partial Exam mark is treated as correct for sweep selection unless the learner explicitly flags it for follow-up;
- explicit `needsRepair` is included;
- when uncertainty is enabled (default), self-reported confidence at or below 0.55 and model uncertainty at or above 0.55 are separate inclusion reasons;
- missing confidence/uncertainty is unknown, not zero;
- Topic activity is always treated as unknown and is not placed into a retrieval repair sweep.

Selected items are shuffled with Fisher–Yates and the resulting order is saved. The default allows one additional attempt. A successful repair is labelled **resolved for now**, not mastered. A failed attempt at the limit becomes a future obligation; it does not create an endless in-session loop. An explicitly larger retry allowance remains bounded by the policy's maximum of five.

Stopping early preserves unfinished Memory and Exam work as future obligations:
- first-pass not completed;
- repair sweep not completed;
- repair sweep not reached despite a missed/partial/uncertain result.

Unfinished Topic activity is deliberately not converted into a Memory obligation. Without a Topic revision event it remains due as Topic work.

### When a carried-forward obligation is retired

The Scheduler scans prior Learning Session obligations, deduplicates by stable item ID and checks for later evidence before re-queuing:

- Memory obligation: a later `easy` grade for the same target resolves it.
- Exam Question obligation: a later attempt must be for the current content version, achieve a perfect mark ratio and have confidence of at least 0.7. A perfect result on old question wording does not resolve an obligation for the current version.
- Missing/deleted or out-of-scope records are not silently scheduled. Activity mode and current Exam scope still apply.
- If the same item appears in several source sessions, the Scheduler merges the source-session references and keeps the latest obligation reason/time.

These are explicit retirement rules, not claims of long-term mastery. The next plan may still select the same item independently through ordinary Memory/Exam eligibility.

### Persistence and integrity boundaries

- A Scheduler revision number is allocated atomically inside one IndexedDB read/write transaction for its series. The unique compound index is a second local safeguard. Separate devices can independently create the same series number; those immutable revisions are retained and surfaced as a sequence conflict rather than overwritten.
- Each Learning Session is saved in its own IndexedDB transaction. Its planning manifest fields and item decision fields cannot be rewritten. Existing events are immutable prefixes; every state change must append an event. First-pass outcomes, repair reasons, final repair dispositions, queue order and future obligations are protected from rewriting/removal. Completed and stopped sessions are immutable.
- **The revision manifest and its multiple Learning Sessions are not saved atomically together.** The manifest is committed first, then sessions are saved one at a time. If a later session save fails, the UI reloads what actually committed, reports how many sessions were saved and warns the learner not to start the incomplete plan. A later build can reuse unpersisted items because reservations are derived from actual saved sessions, not merely manifest claims. This is damage containment, not an all-or-nothing transaction.
- Topic revision events and the corresponding Learning Session completion are also separate writes: the Topic revision event is saved first, then the session outcome. A failure between them can leave revision activity recorded while the session still appears unfinished. The current retry path calls `recordTopicRevision(topic.id)` again without supplying a stable event ID; `createTopicRevisionEvent` therefore generates a new ID, so a retry can add a second revision event for one intended session completion. This is a concrete duplicate-history risk, not merely a theoretical lack of atomicity. The fix needs an idempotency key or a coordinated transaction, with a failure-injection test proving retry does not double-count the revision.
- First-pass and repair save controls now reject concurrent clicks while the save path is in flight, avoiding two overlapping read/modify/write attempts from a rapid double-click.
- The database's append-only validator is not a complete state-machine validator. It protects the immutable plan, recorded outcomes, repair queue and event-history prefix, and prevents edits to terminal sessions; it does not independently enforce every legal status/phase transition. Those transition rules live in `learningSessionLifecycle.js`. Callers and import paths must use the lifecycle API rather than treating a database write as proof that the transition was valid.

### What the current lifecycle does not claim

- A completed Learning Session means its finite first-pass/repair workflow finished. It does not certify mastery.
- A successful repair means resolved for now, not permanently remembered.
- Topic revision is activity evidence only.
- The repair-sweep policy operates inside Learning Sessions; it does not replace or directly mutate the live Memory SRS queue.
- The lifecycle's pure functions, the controller's evidence lookup/UI, and the database's append-only checks are three distinct layers. A correct pure transition does not by itself guarantee that the browser controller or persistence path completed successfully.


## Todo, Commitments and secondary source context

Sources: `schedulerSourceAdapter.js` and `schedulerTodoFinishPolicy.js`.

These records are not mixed Memory/Exam candidates and do not become clock-time appointments. They affect the workload envelope and a separate optional finish lane.

### Todo task projection

For the selected subject, open tasks are projected as date-only signals:
- completed tasks and tasks outside the selected subject are excluded;
- a valid due date is classified as overdue, today or upcoming using the Scheduler's local date;
- missing due date is unscheduled; an invalid supplied date is unknown-date;
- importance and essential override are retained as learner-declared signals;
- no duration or fixed interval is invented; a Todo task never creates a hard availability block.

Unscoped tasks are included by default as workspace-global work. The projection is read-only and does not complete, reschedule or mutate Todo tasks.

### Recurring Commitment projection

Active recurring commitments are expanded only across the explicit planning window (today through the configured lookahead). Past uncompleted occurrences are not backfilled as overdue tasks. Each occurrence carries its local date and status:
- today's occurrence uses its saved done/skipped/scheduled state;
- future occurrences are scheduled unless already marked done or skipped;
- recurrence frequency, weekdays and start/end dates are retained;
- time of day, duration and fixed interval remain null.

A recurring Commitment is therefore a dated workload obligation, not an appointment. It cannot block a clock-time slot. Confirmed fixed events in the separate Scheduler availability settings are the only hard time blocks.

### Timer and Mindmap context

Timer history is normalised into device-local daily totals: focus-session count and total focus duration. It cannot attribute time to a task, question, Card or activity, so it is context only and does not alter capacity, ranking or placement.

Mindmap manual links are projected as undirected, untyped associations. Self-links and empty links are excluded; links to unknown targets are retained with `targetExists: false`. There are no prerequisite edges, and these associations cannot block candidate eligibility. They appear in the source summary only.

### Optional Todo finish lane

After learning sessions are selected, the Scheduler may offer up to two small Todo checklist finishes from the unused portion of the selected daily workload target. They are suggestions, not Learning Session items, appointments or automatic task completions.

The lane is withheld entirely while any high-importance due/overdue Todo task or today's recurring Commitment remains unestimated. It is also withheld when no residual workload remains, no eligible tasks exist, or the learner has already opened/deferred/dismissed every in-scope suggestion for the date.

For each eligible task, the existing Task effort policy must supply a complete, reliable checklist estimate that fits the residual budget. Candidates are then ordered by:
1. overdue, due today, upcoming, then unknown/unscheduled;
2. higher declared importance;
3. fewer recent Scheduler suggestion responses in the previous seven local days;
4. older last response;
5. fewer remaining checklist items;
6. stable task ID.

The Scheduler selects no more than two estimates that fit the remaining budget. The response event records whether the learner opened, deferred or dismissed a suggestion; the task itself is never marked complete by the Scheduler. This lane consumes only residual workload after learning sessions, so it cannot displace the planned learning work.


## Topic revision recommendation and allocation

Sources: `topicRevisionPolicy.js`, `topicSessionPlanningPolicy.js`, `topicEvidencePolicy.js`, and the residual-budget stage in `schedulerTool.js`.

Topic revision is a separate stage after Memory and Exam selection. It receives only the workload budget left after the primary plan; it does not compete in the shared Memory/Exam percentile ranking.

### Recommend Topics

Archived Topics are excluded. The current Scheduler scopes recommendations to the selected subject. For each active Topic:

- elapsed days since the last recorded Topic revision contribute 0–30 points; a Topic never recorded as revised starts at 4 points;
- declared priority is clamped to 1–5 and contributes `(priority - 3) × 1.5`;
- a weak Topic adds 4 points;
- the linked-assessment priority policy adds its contribution when an assessment applies;
- linked Memory retrieval and Exam attempt counts are included as context, explicitly labelled activity evidence rather than mastery evidence.

The base score is therefore:

```text
recency (0–30, or 4 if never revised)
+ (priority − 3) × 1.5
+ 4 if weak
+ assessment contribution
```

Candidates are initially ordered by score, subject, Topic order, title and ID. Selection then iterates: each previously selected Topic from the same subject subtracts 2 points from the next candidate's adjusted score. This encourages subject diversity without a fixed quota. The default recommendation limit is five.

The score is a hand-set prioritisation rule, not a probability of forgetting or a mastery estimate. A Topic revision event confirms that the Topic was revisited; it does not establish that the learner can retrieve or apply its content.

### Allocate residual time

The Topic allocator:
- removes Topic IDs already present in the plan/reservations and duplicate recommendations;
- uses a default target of 15 minutes per Topic session;
- creates one finite session per Topic, never splitting one Topic across sessions;
- caps each duration at the remaining daily workload budget;
- stops when less than 5 minutes remain;
- reports scheduled and unscheduled Topic IDs separately.

For example, 32 minutes of residual budget can allocate 15 + 15 minutes and leave 2 minutes unused. A 4-minute residual budget produces no Topic session. Topic sessions are appended after Memory/Exam sessions and cannot push the total selected workload beyond the daily target.

The Topic title, recommendation score, priority, weakness, revision count, last revision time and duration basis are saved with the session's decision inputs. The 15-minute duration is a study-session allocation target, not an estimate of time required to master the Topic.

### Design boundaries to preserve

- Memory/Exam evidence counts are contextual signals here; they are not converted into Topic mastery.
- Topic revision does not update Memory S/D/U state.
- The current algorithm can recommend a Topic revised earlier the same day if its weakness, priority or assessment contribution still makes its score competitive. There is no separate same-day cooldown in this policy.
- Topic recommendations are not yet jointly optimised with Memory/Exam candidates. They consume only residual budget by design; changing that would alter the central ranking model and needs an explicit product decision.


## Comparing saved plan revisions

Sources: `schedulerRevisionDiffPolicy.js` and `schedulerRevisionReservationPolicy.js`.

The revision diff compares **where each item appears**, not whether the underlying learning record changed. It builds one item map from the revision's placed/scheduled sessions, deferred summary and unestimated list, then classifies each stable item ID:

- **added:** appears in the new revision but not the previous one;
- **moved:** was represented before, but its placement/status/date/session index/slot/reason changed;
- **removed:** no longer appears in the new revision. This does not mean the Card or question was deleted;
- **retained:** same represented status and placement;
- **deferred:** newly deferred or remains represented as deferred;
- **unestimated:** newly lacks a trustworthy duration or remains unestimated;
- **reintroduced:** previously deferred/unestimated work is represented again as scheduled/placed.

The diff deliberately does not compare candidate scores, priority factors, estimated duration, decision-input snapshots or source-record contents. It also does not treat a new session ID by itself as a move. Therefore “retained” means the item's plan membership and placement stayed the same under this diff's definition; it does **not** prove that every underlying decision input was identical. The saved session snapshots retain the old and new decision traces for deeper inspection.

The current scope comparison reports changes to revision series, activity mode, Exam mode and planning horizon. It does not separately report fine-grained Exam filters (Topic/specification/paper), availability, readiness, capacity or time-zone changes as named scope flags. Some of these may indirectly change item membership or placement; others may leave the visible diff counts unchanged. This is a documented explanation gap, not a reason to mislabel the current diff as a full decision-by-decision comparison.

Reservation is a separate policy from revision diff:
- ready sessions remain reserved until started or stopped, even if their suggested date has passed;
- active and paused sessions remain reserved wherever originally planned;
- completed sessions remain reserved only while their planned date is inside the current horizon;
- stopped sessions release their item IDs because unresolved Memory/Exam work is carried by future obligations.

Reservation is scoped by the revision series (subject + activity mode + Exam mode). Conflicting reservations for the same item are surfaced rather than silently choosing one.


### What the learner can inspect today

`schedulerDecisionExplanation.js` translates stored factor codes into readable labels, effects and numeric contributions. The Scheduler UI's `renderDecisionTrace` displays those factors and the selection/defer reason. It does not recalculate the score.

The full `decisionInputs` snapshot is retained with each saved session item. The current `renderDecisionTrace` does display it in an expandable **“Inspect full numerical decision inputs”** panel as formatted JSON, in addition to the factor table. The JSON backup also preserves the snapshot: `exportDatabaseJson()` serializes the full `getAllLearningSessions()` records without projecting away `decisionInputs`, and the import path restores those records.

This is genuine technical inspectability: a learner can open the snapshot and see the stored values. It is not yet the same as a learner-oriented explanation. The snapshot is presented as raw structured data; the UI does not translate every relevant field into a clear account of what it means, where it came from, whether it is observed or inferred, how fresh/comparable it is, and how it changes the recommendation. The factor table labels contributions, while the JSON panel exposes the underlying structure. Both are useful, but neither should be mistaken for a complete plain-language explanation of the causal decision.

The design requirement is therefore not to add access to data that is already visible. It is to make the decision-relevant subset understandable, attributable and correctable without removing the detailed snapshot for users who want to inspect it.


## Removed legacy across-horizon placement algorithm

The exported `placeSchedulerSessionsAcrossHorizon` function was removed from `schedulerSessionPlacementPolicy.js`, along with its dedicated tests, after an exhaustive first-party caller search.

**Evidence:**
- All 85 first-party `src/tools/**/*.js` / `.mjs` modules and all 18 first-party root `src/**/*.js` modules were searched. The ten remaining `src` files are vendored third-party libraries and were excluded.
- All 112 JavaScript/ES-module/Python test files and all eight JavaScript/Python code files outside `src/` and `tests/` were searched. The only external reference was in `tests/schedulerSessionPlacementPolicy.mjs`, where it was tested directly.
- The live `schedulerTool.js` imports only `placeSchedulerSessionsInAvailability`. `schedulerHorizonPlanningPolicy.js` independently builds each future date; the mixed planner and Exam data scheduler do not call the old export.

The removed function tried to place today's selected sessions across later days using today's daily capacity as a provisional future-day ceiling. The live horizon planner instead rebuilds each future date from that date's own availability, candidate eligibility, workload and reservations. The old function represented a superseded planning model, not current Scheduler behaviour.

**Code cut:** removed the 8,230-character production function plus its stale JSDoc comment and 8,303 characters of tests that exercised only that legacy model. The eight single-day placement tests remain. Future-day behaviour continues to be tested by `schedulerHorizonPlanningPolicy` and `schedulerHorizonScenarioMatrix`. No production caller or current test depends on the removed export.
