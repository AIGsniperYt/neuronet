# P4 — Scheduler and workload

**Agent:** P4  
**Source SHA inspected:** `094214941db94d7a61c83104617d78cf279b15f0`  
**Current main SHA inspected:** `94073ec0d82ebee50da175dda1c016df60bdce73`  
**Date:** 2026-12-30

## Executive finding

The pinned source contains a substantial, runtime-wired Scheduler with useful product constraints around declared availability, explicit commitments, finite work estimates, mixed learning activities, unfinished obligations, source-change detection and learner-visible revision diffs. Its most transferable value is not its allocation logic: it is the set of distinctions and safety behaviours that prevent a planner from inventing time, silently dropping work, treating urgency as duration, or unexpectedly reshuffling a plan. Several source adapters are deliberately conservative, but they are also incomplete against current `main`: current Tasks records already support estimates, recorded work intervals and fixed time anchors that the PR #24 adapter does not consume. The current `main` snapshot has no Scheduler implementation at the inspected paths, so these are not existing Scheduler capabilities there; however, the canonical Tasks model is materially richer than the adapter's assumptions. I also found a concrete source-watermark defect: any session with future obligations can make watermark projection throw because its sort comparator reads an `obligationId` field that the projection never creates. Recommendation: retain the verified product constraints and integration lessons for the owner's independent Scheduler, investigate/fix the identified adapter defect only in that independent implementation, and reject any proposal to port PR #24's allocator or architecture.

## Scope inspected

- **Source paths:** `src/tools/schedulerTool.js`; `schedulerAvailabilityPolicy.js`; `schedulerSessionPlacementPolicy.js`; `schedulerHorizonPlanningPolicy.js`; `schedulerSourceAdapter.js`; `schedulerSourceWatermarkPolicy.js`; `schedulerReplanTriggerPolicy.js`; `schedulerRevisionDiffPolicy.js`; `schedulerRevisionReservationPolicy.js`; `dailyWorkloadEnvelopePolicy.js`; `essentialWorkPolicy.js`; `todoEssentialWorkloadPolicy.js`; `mixedLearningSessionPolicy.js`; `microSessionPolicy.js`; `learningSessionLifecycle.js`; `schedulerDecisionExplanation.js`; `sessionRepairPolicy.js`; `docs/SCHEDULER-ROLLING-HORIZON-DESIGN.md`.
- **Main paths:** `src/tools/tasksTool.js`, `src/tools/tasksModel.js`, `src/main.js`. The Scheduler modules and Scheduler tool entry point listed above are absent from current `main` at SHA `94073ec0d82ebee50da175dda1c016df60bdce73`.
- **Important runtime path:** `initSchedulerTool` loads canonical source stores in `schedulerTool.js:970-1030`; the DB-change listener is installed at `4104`, handles source notifications at `506-531`, refreshes and compares saved source watermarks at `467-484` and `1243-1275`; planning invokes clock placement and per-day planning at `2773-2806`; revision diff and session persistence are wired at `3272-3305`. Timer subscription and cleanup are at `4118-4129`.

## Findings

### F1 — Availability is a learner-declared permission, not an inferred free-time calendar

- **Source evidence:** `schedulerAvailabilityPolicy.js:113-151` defines weekly windows as learner-declared permitted intervals and fixed events as learner-entered, confirmed hard blocks. `212-242` resolves local wall-clock times against an explicit IANA zone and returns zero, one or two matches for DST gaps/repeated times. `244-276` excludes nonexistent times and requires explicit earlier/later disambiguation for ambiguous times. `356-445` produces day-level free intervals and provenance; if a confirmed fixed event cannot be resolved, `401-412` blocks all remaining free time for that day rather than assuming the event does not overlap. The UI persists availability in the learner profile (`schedulerTool.js:310-347`) and displays excluded records/reasons (`schedulerTool.js:200-239`).
- **Runtime status:** Live and wired. The availability snapshot is passed into placement and horizon planning (`schedulerTool.js:2773-2806`).
- **Main comparison:** No Scheduler or Scheduler availability policy exists on current `main`. Main Tasks has a separate fixed-slot model: `src/tools/tasksModel.js:617-650` supports one-off fixed start/end anchors, while `661-668` normalises recurring time ranges. These are canonical task/commitment constraints, not the PR Scheduler's weekly study windows.
- **Novelty:** New relative to current main Scheduler functionality; partially overlapping source data exists in Tasks but is not equivalent.
- **Learner/product value:** The independent Scheduler should distinguish permission to schedule work from assumptions about free time; preserve timezone and DST ambiguity; never turn an unresolved fixed commitment into free capacity; and show exactly which declared windows and events constrain a placement.
- **Cost and risks:** Timezone/DST handling and overlapping intervals need careful validation. A global weekly window can be overly restrictive for unusual weeks; a confirmed event's unresolved time should produce a visible blocked state and correction path, not a guessed placement.
- **Recommendation:** ACCEPT FOR INDEPENDENT REIMPLEMENTATION (constraints only; not this policy's implementation).
- **Confidence:** High.

### F2 — Existing Tasks data is richer than PR #24's workload adapter

- **Source evidence:** `schedulerSourceAdapter.js:54-130` projects open Todo tasks with date-only due state, importance and override, but sets `estimatedDurationMs: null`, `fixedInterval: null`, and `mayCreateHardBlock: false`. `136-218` expands recurring commitments into dated obligations but likewise sets `timeOfDay: null`, `estimatedDurationMs: null`, and `fixedInterval: null`. The adapter's introductory contract at `1-8` explicitly describes these as date-only signals and not appointments.
- **Runtime status:** Live and wired through `buildSchedulerSourceSnapshot` (`schedulerSourceAdapter.js:313-343)); the Scheduler separately loads Tasks and commitments (`schedulerTool.js:970-1010`).
- **Main comparison:** Current main already stores user-entered task estimates (`src/tools/tasksModel.js:125-139`), derives estimate suggestions from recorded time entries (`538-558`), and supports one-off fixed start/end anchors (`617-650`). The Tasks UI exposes estimate fields for commitments too (`src/tools/tasksTool.js:770-774`). Thus the PR adapter is not a reliable description of the current canonical model.
- **Novelty:** The separation between date-only deadline and clock-time commitment is useful; the blanket omission of existing effort/anchor information is incomplete relative to current main.
- **Learner/product value:** The independent Scheduler should read canonical task/commitment estimates, confirmed effort history and fixed anchors where present, while keeping unknown estimates unknown. A date-only deadline must not be fabricated into a time slot; conversely, a real fixed anchor or estimate must not be discarded merely because the older adapter omitted it.
- **Cost and risks:** Avoid duplicate estimate ownership or treating an estimate as a confirmed appointment. Preserve provenance (manual estimate vs observed suggestion vs actual logged duration) and support partially anchored start/end constraints.
- **Recommendation:** ACCEPT FOR INDEPENDENT REIMPLEMENTATION (source contracts and field distinctions); REJECT the old adapter's omissions as a model of current main.
- **Confidence:** High.

### F3 — Essential work and unknown-duration work must remain visible under capacity pressure

- **Source evidence:** `essentialWorkPolicy.js:1-12` states that a due date alone does not make work essential; classification is based on explicit override, carried-forward obligations, high importance plus urgent confirmed deadline, or qualifying due Memory review. The classifier records evidence and reasons (`essentialWorkPolicy.js:57-87`, `89-108`; see also the remaining classifier body). `dailyWorkloadEnvelopePolicy.js:76-115` separates estimated from unestimated candidates and records essential unestimated IDs. `116-160` computes essential demand, an essential floor bounded by planning capacity, and unmet essential demand rather than hiding the conflict. `205-249` produces explanatory reasons; `281` explicitly says optional stretch must not be added unless chosen. `todoEssentialWorkloadPolicy.js:22-30,31-77` makes selected Todo obligations unestimated and explicitly excludes them from timed Memory/Exam sessions.
- **Runtime status:** Live and wired into mixed planning: `mixedLearningSessionPolicy.js:10-17` imports the classifier, envelope and Todo/commitment workload projections; `schedulerTool.js` builds the plan from these sources.
- **Main comparison:** Current main has importance, estimate and due-date fields in Tasks (`tasksModel.js:117-139`, `tasksTool.js:840-848`), but no equivalent Scheduler essential-floor/unknown-workload presentation was found.
- **Novelty:** New Scheduler-specific requirement.
- **Learner/product value:** Keep the difference between essential, discretionary, overdue, optional and unestimated work explicit. When essential demand exceeds available time, report the unresolved conflict; do not silently inflate the day, mark work as scheduled without duration, or let low-value work hide a required obligation. Extra/stretch work must remain opt-in.
- **Cost and risks:** Classification can become arbitrary if inferred from due dates or priority alone. Explain which learner/source signal caused essential status, and allow explicit learner override.
- **Recommendation:** ACCEPT FOR INDEPENDENT REIMPLEMENTATION (semantic requirements only).
- **Confidence:** High.

### F4 — Short mixed sessions and indivisible work need explicit fallback states

- **Source evidence:** `microSessionPolicy.js:1-4` separates candidate ordering from session packing and supports mixed activities. `120-146` validates stable unique IDs and positive duration estimates; unestimated items are not assigned made-up durations. `170-196` defers work that exceeds the daily budget with a reason. `198-235` closes a session when its target or item limit is reached but permits one item longer than the target as its own session. `238-265` keeps recovery breaks separate from study budget. `schedulerSessionPlacementPolicy.js:1-3,23-31` says sessions are not split; a too-long session can be deferred while a shorter later opportunity remains usable. The horizon policy records unknown availability, blocked days, no permitted time and unestimated-only days (`schedulerHorizonPlanningPolicy.js:67-88,199-225`).
- **Runtime status:** Live policy modules; `schedulerTool.js:2773-2806` wires placement and per-day replanning.
- **Main comparison:** Current main Tasks already supports checklists/subtasks, progress and estimates (`tasksTool.js:859-865`; `tasksModel.js:125-139`), but does not expose mixed learning-session scheduling at the Scheduler paths inspected.
- **Novelty:** New Scheduler-specific constraints.
- **Learner/product value:** Preserve the user's ability to complete a short useful task when a longer one cannot fit; distinguish work duration from breaks; keep partial/unfinished work visible; and do not split indivisible work across a fixed commitment unless the task itself supports meaningful subtask-level placement.
- **Cost and risks:** A strict whole-session fit rule can defer useful work unnecessarily if the underlying activity can safely be split. Splitability must be a property of the work, not an assumption of the allocator.
- **Recommendation:** ACCEPT FOR INDEPENDENT REIMPLEMENTATION (edge cases only).
- **Confidence:** High.

### F5 — Replanning should be material, reasoned, and explicitly confirmed by the learner

- **Source evidence:** `schedulerTool.js:506-531` treats DB events as hints, filters expected self-generated session writes, and refreshes canonical sources before deciding whether a saved plan is stale. `1243-1275` compares current source watermarks to the last saved revision and queues only changed source categories; `467-484` reloads canonical data after external changes. `schedulerReplanTriggerPolicy.js:1-24,94-135` maps supported stores to human-readable reasons and ignores unscoped/unsupported events and Scheduler revision writes. `schedulerRevisionDiffPolicy.js:1-4,26-87,102-115,128-196` compares immutable plan snapshots and distinguishes added, moved, removed, retained, deferred, unestimated and reintroduced items; “removed” means absent from this plan, not deletion of canonical learning material. The plan panel is hidden while a saved plan is stale (`schedulerTool.js:436-465`), and the learner invokes rebuild through `runPlanBuild` (`533-553`).
- **Runtime status:** Live and wired through the DB-change listener and Timer subscription (`schedulerTool.js:4104-4129`).
- **Main comparison:** Current main has canonical Tasks and Timer integrations but no Scheduler replan/revision system at these paths.
- **Novelty:** New Scheduler-specific requirement.
- **Learner/product value:** Changes to deadlines, completion, evidence, availability or external sync should not silently rewrite an already displayed plan. Tell the learner what changed and why, show what would move/disappear/defer, then let them choose when to rebuild. Ignore irrelevant writes and the Scheduler's own persistence events.
- **Cost and risks:** Watermark coverage is difficult to keep aligned with every source field that actually affects decisions. Missed event types can leave a plan stale; over-broad fingerprints cause needless replanning and notification fatigue.
- **Recommendation:** ACCEPT FOR INDEPENDENT REIMPLEMENTATION (user-control and materiality contract only).
- **Confidence:** High.

### F6 — Source-watermark projection contains a concrete future-obligation crash

- **Source evidence:** `schedulerSourceWatermarkPolicy.js:72-94` projects each session's future obligations into objects containing `itemId`, `activity`, and `reasonCode` (lines 86-89), then sorts using `left.obligationId.localeCompare(right.obligationId)` at line 92. No `obligationId` is assigned in the projected object. If two projected obligations have the same `itemId`, the comparator falls through to `undefined.localeCompare` and throws because neither projected object has an `obligationId`. Distinct item IDs short-circuit before that field is read, so this is a conditional defect rather than a crash for every non-empty obligation list. This path is used when building source watermarks (`schedulerTool.js:1177-1204`) and comparing them against saved revisions (`1243-1258`).
- **Runtime status:** Live in the watermark path. The exact failure condition is inferred directly from the comparator; no separate execution was performed.
- **Main comparison:** The watermark module is absent from current main, so this defect is not a current-main regression.
- **Novelty:** Defect in the PR #24 implementation; not a feature to transfer.
- **Learner/product value:** A scheduler must continue to refresh and explain outstanding obligations after an interrupted or stopped session. The independent implementation should ensure its compact source projection is total for zero, one and multiple obligations.
- **Cost and risks:** When duplicate obligation item IDs occur in one session projection, watermark creation can fail and prevent stale-plan detection. The exact affected data shape should be verified against real session histories.
- **Recommendation:** INVESTIGATE in the independent implementation; do not port the defective code.
- **Confidence:** High.

### F7 — Session interruption, repair and reservation are distinct from completion

- **Source evidence:** `learningSessionLifecycle.js:197-226` distinguishes ready, active and paused states; `228-239` exposes only the current phase's next item. `303-365` records first-pass outcomes and starts repair only after all first-pass items are assessed. `241-295` avoids automatically repeating a partial exam answer unless repair is explicitly requested. `372-450` records repair outcomes and bounded retries; `452-496` turns stopped unfinished/repair work into future obligations rather than successful completion. `schedulerRevisionReservationPolicy.js:49-57,58-117` preserves ready, active and paused sessions (and completed sessions in horizon) across replans, while stopped sessions release reservations because obligations are carried forward. `schedulerTool.js:3272-3305` computes revision diffs and saves session records after the revision.
- **Runtime status:** Live lifecycle functions and reservation policy are imported/called by `schedulerTool.js`; the tool imports the full lifecycle at `src/tools/schedulerTool.js:43-53`.
- **Main comparison:** Current main Tasks has checklist/progress state and work intervals but no learning-session lifecycle or plan reservations. The canonical Task's completion/progress should remain owned by Tasks, not overwritten by Scheduler.
- **Novelty:** New Scheduler-specific lifecycle constraints.
- **Learner/product value:** An overrun, interruption, pause or explicit stop must not be mistaken for completed work. Keep active/paused/ready commitments stable during replanning; carry unfinished work with its reason; distinguish a successful short-term repair from durable mastery; and make completion evidence source-owned.
- **Cost and risks:** Reservation conflicts can accumulate across tabs/devices; the source docs themselves note separate-device revision sequence conflicts. Never silently overwrite conflicting history or treat a plan's omission as deletion.
- **Recommendation:** ACCEPT FOR INDEPENDENT REIMPLEMENTATION (lifecycle invariants only).
- **Confidence:** High.

## Missing, misleading or unproven claims

- The rolling-horizon design document describes a large feature surface, but its own current boundary lists remaining gaps including missed/failed/repaired session acceptance, deadline clearing/retirement, learner overrides, no-op materiality tests, trusted external assessment-date producers, and broader weekend/overnight/disruption populations. Treat those as unproven, not completed product behaviour (`docs/SCHEDULER-ROLLING-HORIZON-DESIGN.md`, sections 11.10-12).
- The adapter's explicit claim that Todo tasks and recurring commitments have no duration/time-of-day is stale relative to current main's Tasks model, which supports task estimates, time-entry-derived suggestions, fixed one-off anchors and recurring time ranges (F2).
- The source docs report CI/test counts at historical heads. Those are not independent proof of learner benefit or current-main behaviour; this packet did not rerun CI.

## Regressions and unnecessary complexity

- **Watermark defect (F6):** the undefined `obligationId` sort key can throw while projecting non-empty future obligations.
- **Adapter/model mismatch (F2):** the PR adapter drops canonical Tasks effort/anchor fields. This risks losing information the independent Scheduler can already read from current main.
- **Potentially excessive invalidation:** the watermark system intentionally watches many stores (`schedulerSourceWatermarkPolicy.js:7-27`), including quotes/cues and other content stores. The materiality filter is valuable, but each watched field must be justified by an actual scheduling decision; otherwise unrelated edits create noise and maintenance burden.

## Cross-lane referrals

- **P2 — Topics / curriculum:** Topic revision and topic ownership changes are included in the Scheduler's watched sources (`schedulerSourceWatermarkPolicy.js:7-27`; `schedulerReplanTriggerPolicy.js:4-23`). P2 should verify that Topic revision events and maintenance timestamps are canonical and stable.
- **P5 — Tasks / commitments:** Main Tasks already owns estimates, time entries, checklist progress and fixed slots. P5 should confirm the canonical semantics of recurring commitment time ranges and task effort evidence; P4 deliberately does not duplicate that investigation.

## Questions requiring owner decision

- Which existing Tasks fields should count as scheduling evidence versus merely advisory context (manual estimate, inferred estimate, actual time entries, fixed anchors, recurrence time ranges)?
- Should partially anchored work (start-only/end-only) constrain placement as a soft or hard boundary? Current Tasks model allows anchored combinations, while PR #24's availability policy only models same-day complete intervals.

## Verification limitations

- Audited the pinned source SHA and compared against current main SHA `94073ec0d82ebee50da175dda1c016df60bdce73`.
- Confirmed Scheduler modules are absent from current main at the same paths; inspected current main's Tasks model/UI to identify existing canonical fields.
- Inspected source modules and runtime wiring, but did not execute the Scheduler, run its tests, rerun CI, or verify a live multi-device sync round-trip.
- The F6 crash is a static control-flow finding from the comparator's undefined field, not an observed runtime trace.
- No product code, tests, workflows, or source branches were modified. This report is the only intended change.
