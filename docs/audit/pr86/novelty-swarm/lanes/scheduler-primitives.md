# Scheduler mathematics and planning primitives — PR #86 lane report

**Date:** 2026-12-29  
**Refs:** `main` = `bed2c7018a5140d1b5d33d8c926ea1018c556715`; `integration/learning-loop-stack` = `4fdaccb0d757ee211da763cb3e33dea3d310c6a9`. Live compare reports 2,188 commits ahead / 58 behind; this is a divergent reference branch, not a simple continuation of main.

## Verdict

Main deliberately has a date-only Today planner, not a clock-time scheduler. The branch contains useful scheduling primitives, but its Scheduler is still a **subject-scoped learning planner**: `schedulerTool.js:2686-2720` requires a selected subject, activity mode and exam scope, then calls `buildMixedLearningSessionPlan()`. It is not the user's intended whole-day adaptive planner across fixed school events, all homework/tasks/projects and rest.

**Strongest reusable ideas:** timezone-aware availability interval construction and fixed-event subtraction; hard availability separated from a soft daily workload envelope; indivisible session placement with explicit deferral; immutable plan revisions and reservation of started work. These are concepts to understand and implement manually if desired, not code to transfer.

## Candidate matrix

| Candidate | Classification | Branch evidence | Main evidence | Delta / confidence |
|---|---|---|---|---|
| Weekly availability windows minus confirmed fixed events | **NEW** | `schedulerAvailabilityPolicy.js:52-150, 351-445`; `normalizeSchedulerAvailability()`, `buildSchedulerAvailabilitySnapshot()`, `subtractBlocks()` | `docs/DAILY-PLAN-DESIGN.md` explicitly says no appointment times; `tasksModel.js:1-18`, `planModel.js:1-20` | Branch resolves weekly local windows and date-specific confirmed events, merges intervals, subtracts blocks, and returns free intervals/hard available duration. Main only has date-only due dates. High confidence. Not a full calendar model. |
| IANA timezone and DST resolution | **NEW** | `schedulerAvailabilityPolicy.js:33-42, 154-242, 244-277`; `resolveSchedulerLocalDateTime()`, `resolveInterval()` | Main `tasksModel.js:13-18`; `commitmentsModel.js:13-40` | Branch round-trips local clock times through an explicit IANA zone; nonexistent times are excluded, repeated times require earlier/later disambiguation. Fixed events must share the Scheduler zone. High confidence. Caveats below. |
| Daily workload envelope | **NEW** as a planning concept; **UNPROVEN** as whole-day fit | `dailyWorkloadEnvelopePolicy.js:57-280`; `resolveDailyWorkloadEnvelope()` | Main `planModel.js:15-91` has required-vs-bonus daily queue and review overload warning; design explicitly rejects slot planning | Branch separates essential floor, recommended target, hard availability and opt-in stretch; reports unmet essential demand and unestimated work. It remains a learning workload model, not a budget including school, rest, projects and non-learning work. Medium confidence. |
| Finite session placement and transparent deferral | **NEW** | `schedulerSessionPlacementPolicy.js:24-132, 142-354` | Main `planModel.js:15-91`, `tasksModel.js:39-80` | Whole sessions are placed into contiguous free intervals. An oversized session does not consume the window, so a shorter later session may fit. Unplaced work receives explicit reasons. Horizon placement uses a provisional daily ceiling. High confidence as a primitive. No task splitting. |
| Plan revisions, diffs and started-work reservation | **NEW** | `schedulerRevisionReservationPolicy.js:42-150`; `schedulerRevisionDiffPolicy.js:1-193`; `schedulerHorizonPlanningPolicy.js:243+`; `schedulerTool.js:2686-2770, 3245-3415` | Main has no `schedulerPlanRevisions` store or timed plan snapshots; `planModel.js` is recomputed from current tasks/commitments/reviews | Branch snapshots selected items, dates/slots, deferrals, source watermarks and policy versions; diffs changes; reserves ready/active/paused/completed learning sessions within the horizon. High confidence in implementation, but identities/lifecycle are learning-session-specific. |
| Median/MAD capacity estimation | **ALREADY IN MAIN** for robust statistics and session ETA; **NEW** for daily learning-capacity aggregation; **UNPROVEN** for general capacity | Branch `taskEffortPolicy.js:13-32, 107-207`; `schedulerTool.js:2603-2684`; `dailyWorkloadEnvelopePolicy.js:122-174, 227-238` | Main `sessionEta.js:13-24, 54-105, 111-145` already uses median/MAD for Memory ETA; `tasksModel.js:88-140` supports manual estimate/importance/effort | The statistics are not novel. The distinct application aggregates productive answer-phase time by day and uses variability to damp capacity uplift. Learning-specific, with timezone grouping issue below. Medium confidence. |
| Micro-session recovery / breaks | **ALREADY IN MAIN** in part; broader recovery model **UNPROVEN** | Branch `schedulerTool.js:2700-2710` passes `maxContinuousStudyMs` and `recoveryBreakMs` to the learning planner | Main `timerEngine.js`, `timerDock.js`, `tools/timer.html` already support focus/break operation | Configurable breaks exist in branch learning sessions, but this does not prove adaptive micro-session sizing or whole-day rest placement. Do not claim a distinct general Scheduler improvement. Medium/low confidence. |
| Transparent re-planning after source changes | **NEW** workflow | `schedulerReplanTriggerPolicy.js:64-129`; `schedulerTool.js:452-570, 1189-1285` | Main `planModel.js` recomputes Today live but has no plan revision/rebuild prompt/source-watermark comparison | Branch deduplicates source-change triggers, explains why a plan is stale, and reconciles triggers against latest revision watermarks before prompting rebuild. It is not silent automatic replanning. Medium-high confidence. |

## Reusable mathematical ideas

### Availability and DST

The strongest primitive separates *local clock intent* from *absolute instants*. A weekly window is resolved for a particular local date and IANA zone; after conversion to `startAt`/`endAt`, interval arithmetic is done on instants. `resolveSchedulerLocalDateTime()` validates candidate instants by formatting them back into the requested zone. Spring-forward gaps produce no match; autumn repeated times produce two matches and require explicit earlier/later choice.

The snapshot merges overlapping availability windows, merges fixed-event blocks, subtracts blocks, and returns remaining intervals. If a confirmed fixed event has an unresolved time, that day's availability is blocked rather than scheduling through a possibly occupied interval. The fail-closed rule is worth preserving.

Limits: fixed events are date-specific and same-day only; windows cannot cross midnight; event zones must match the Scheduler zone; overlapping fixed events are reported but not rejected. The date validator uses host-local Date construction, which deserves review for zone-independent validation. The offset-sampling approach is practical but not a proof for every historical timezone transition.

### Workload envelope

Keep these quantities distinct:
- **Hard available time:** reported availability capped by resolved free-window duration.
- **Essential floor:** estimated essential work, capped at hard availability while excess remains visible as unmet.
- **Recommended target:** a realistic discretionary daily target, reduced by low readiness without changing the long-run capacity anchor.
- **Optional stretch:** opt-in only, capped by remaining useful demand, hard headroom, a fraction of historical median capacity and an efficiency bound.

This avoids treating every free minute as a requirement. Unknown-duration essential work stays visible as unestimated instead of being treated as zero-duration timed work.

Product mismatch: the branch feeds this from subject-specific Memory, Exam, Topic and selected Todo/commitment projections. A whole-day planner must account for fixed school events, rest, projects, homework, all tasks and flexible obligations in one coherent model.

### Placement and deferral

The allocator iterates sessions in priority order and free intervals chronologically, placing a session only when its full duration fits. A long session that does not fit leaves the interval available to a shorter later session. Deferrals carry explicit machine-readable reasons: availability unknown/blocked, duration untrustworthy, no contiguous window, no remaining window, or daily capacity exhausted.

For the user's 20-minute focus chunks, distinguish task duration from session duration. The branch does not split sessions, so it cannot itself split a 75-minute task into multiple chunks or price restart/context-switch cost. A whole-day planner needs task-to-session decomposition before placement.

### Revisions and reservations

A revision manifest records selected items, sessions/dates/slots, deferrals, unestimated work, source summaries/watermarks and policy versions. The diff classifies added/moved/removed/retained/deferred/unestimated/reintroduced work. Reservation logic protects ready, active/paused and completed sessions within the horizon; stopped sessions release their items. This is a sound pattern for avoiding duplicate or displaced started work.

Generalize around task/session identity and lifecycle rather than the branch's subject/activity-specific learning-session schema.

## Rejections and risks

| Claim | Classification | Reason |
|---|---|---|
| Branch Scheduler is the intended whole-day Scheduler | **REGRESSION / SCOPE MISMATCH** | `schedulerTool.js:2686-2720` requires a selected subject and activity mode; core plan builder is `buildMixedLearningSessionPlan()`. |
| Task/commitment inputs are fully scheduled into clock slots | **UNPROVEN** | `commitmentWorkloadPolicy.js:22-30, 82-88` says commitments have unknown duration/time-of-day and are not timed placements; `schedulerTool.js:74-101` reports they do not affect timed placement. |
| Median/MAD is wholly new | **ALREADY IN MAIN** | Main `sessionEta.js` already computes median and MAD; branch adds a new application, not a new statistic. |
| Micro-sessions are a complete recovery system | **UNPROVEN** | Configurable continuous-study and break lengths exist; adaptive chunk sizing and whole-day break placement are not established. |
| Replanning preserves all user intent | **UNPROVEN** | Triggers and reservations exist, but completeness depends on all relevant source adapters/watermarks and status transitions. |
| DST handling is universally correct | **UNPROVEN** | Good gap/fold handling exists, but offset sampling, host-local date validation and host-local capacity-day grouping remain risks. |

Specific risks:
- `collectHistoricalDailySamples()` (`schedulerTool.js:2603-2684`) groups evidence using device-local `Date.getFullYear()/getMonth()/getDate()`, while availability uses the configured Scheduler IANA zone. If those zones differ, capacity samples can land on the wrong Scheduler day.
- Horizon placement explicitly uses today's selected daily budget as a provisional future-day ceiling; it does not predict each future day's capacity independently.
- Sessions are indivisible; no task decomposition or variable chunk sizing is shown.
- Availability supports weekly same-day windows and date-specific fixed events, not a full recurrence/calendar engine.
- `taskEffortPolicy.js` estimates comparable checklist children, not arbitrary tasks; it abstains when evidence is insufficient or variable.
- Revision identities are scoped by subject/activity/exam mode, not a whole-day workload.

## Manual design implications (not a port recommendation)

1. Keep Tasks/Commitments as canonical records and derive a separate planner view.
2. Resolve local date/time + IANA zone to instants at the boundary; then do interval arithmetic on instants. Require explicit fold disambiguation and never assume nonexistent times.
3. Separate hard availability, realistic workload target, essential obligations and optional stretch. Never hide excess essential demand or convert unestimated work to zero.
4. Decompose work into finite focus sessions before placement. Allow shorter work to fit when longer work cannot; preserve explicit deferral reasons.
5. On replanning, preserve started/paused work and show a revision diff explaining moved, deferred and newly eligible work.
6. Treat median/MAD as robust evidence, not a magic predictor. Group observations in the plan's timezone, separate productive work from review dwell, require sufficient history and expose uncertainty.

## Further checks if revisited

- Inspect `mixedLearningSessionPolicy.js` break insertion and chunking before making stronger micro-session claims.
- Trace all learning-session status transitions against reservation rules.
- Verify task, commitment, topic, assessment, Memory, Exam and availability changes are all covered by source watermarks.
- Add configured-zone/device-zone mismatch and DST fold/gap tests, especially for daily capacity aggregation.
- Compare against a future whole-day model, not only today's date-only queue.

**Bottom line:** the branch contains genuinely useful clock-time primitives absent from main's date-only planner. Interval resolution/subtraction, contiguous finite placement with explicit deferrals, and revision/reservation semantics are the strongest. The workload envelope is promising but learning-scoped; robust statistics already exist in main. None of this makes the branch Scheduler a finished implementation of the user's intended whole-day adaptive planner.
