# Audit packet: scheduler-workload

**Status: COMPLETE — GPT-6 instance (this conversation).** Audit branch: `integration/learning-loop-stack`. Baseline: `main@bed2c7018a5140d1b5d33d8c926ea1018c556715`; source snapshot declared by coordinator: `integration/learning-loop-stack@882e08759074164ba6197c502939bb0509e16f75`. Source reads were also checked against the live branch after swarm documentation commits. No product code was changed.

## Executive verdict

**Salvage the scheduling model, not this Scheduler as a finished product.** The strongest ideas are real and coherent: explicit availability windows and fixed-event subtraction (including daylight-saving ambiguity handling); independent daily workload envelopes; conservative essential-work classification; source-native projections that leave Todo/Timer/Mindmap as owners; finite session placement; future-day candidate regeneration; immutable plan revisions; reservation of already-started/committed work; content-redacted source watermarks; and evidence-gated small Todo checklist estimates.

However, the UI and orchestration deliver a **subject-scoped learning-plan generator**, not the required whole-day adaptive scheduler. The user chooses one subject and an available-minutes figure, then manually builds/rebuilds a learning plan. It does not allocate all flexible tasks, homework, personal work and rest across the day, does not jointly optimise multiple subjects, and has no automatic continuous background replanning. Fixed events and weekly permitted study windows must be entered manually. Todo tasks are not scheduled as timed work: essential tasks/commitments enter an unestimated floor, while at most two small checklist-finish suggestions appear in a separate untimed lane.

There is also a major unrelated-to-scheduler regression in the modified Tasks tool/model: the new implementation replaces rather than extends a much richer existing task system. Main's `tasksModel.js` is 715 lines with 56 exported helpers/constants; branch version is 105 lines with 11 exports. Main's `tasksTool.js` is 2,041 lines; branch version is 1,393. The branch removes or stops exposing task notes, links, effort level, estimated duration, tracked-time entries, progress units, fixed slots/time ranges, rich subtask editing/import and topic-maintenance event integration. The new checklist/work-interval model is useful but is not a compatible replacement. Existing importance values are also incompatible: main uses `low|medium|high`; branch's `normalizeTaskImportance` accepts only integer/string 1–5, so existing values normalise to null. Existing `subtasks` are not visibly migrated to `checklist`; the new UI reads only `task.checklist`.

**Recommendation:** adapt the policy modules and task checklist/effort ideas; defer the current Scheduler orchestration until it is redesigned around the whole-day workload model; restore the removed Tasks capabilities and add explicit compatibility/migration before adopting the new checklist representation. Do not import the 4,331-line `schedulerTool.js` wholesale.

## Assigned path ledger

All 46 assigned paths were opened and accounted for in the file-by-file findings below. Tests were inspected for imports, scenario coverage and assertions; they were not executed in this audit environment.

### Source and UI (20)
- [x] `src/tools/commitmentWorkloadPolicy.js`
- [x] `src/tools/dailyWorkloadEnvelopePolicy.js`
- [x] `src/tools/essentialWorkPolicy.js`
- [x] `src/tools/schedulerAvailabilityPolicy.js`
- [x] `src/tools/schedulerDecisionExplanation.js`
- [x] `src/tools/schedulerHorizonPlanningPolicy.js`
- [x] `src/tools/schedulerReplanTriggerPolicy.js`
- [x] `src/tools/schedulerRevisionDiffPolicy.js`
- [x] `src/tools/schedulerRevisionReservationPolicy.js`
- [x] `src/tools/schedulerSessionPlacementPolicy.js`
- [x] `src/tools/schedulerSourceAdapter.js`
- [x] `src/tools/schedulerSourceWatermarkPolicy.js`
- [x] `src/tools/schedulerTodoFinishPolicy.js`
- [x] `src/tools/schedulerTool.js`
- [x] `src/tools/taskChecklistModel.js`
- [x] `src/tools/taskEffortPolicy.js`
- [x] `src/tools/tasksModel.js`
- [x] `src/tools/tasksTool.js`
- [x] `src/tools/todoEssentialWorkloadPolicy.js`
- [x] `tools/scheduler.html`

### Tests (26)
- [x] `tests/browser/scheduler_obligation_source_changes.py`
- [x] `tests/browser/scheduler_replanning.py`
- [x] `tests/browser/scheduler_revision_history.py`
- [x] `tests/browser/scheduler_source_watermark.py`
- [x] `tests/commitmentWorkloadPolicy.mjs`
- [x] `tests/dailyWorkloadEnvelopePolicy.mjs`
- [x] `tests/dailyWorkloadScenarioMatrix.mjs`
- [x] `tests/dailyWorkloadSelectionPolicy.mjs`
- [x] `tests/essentialWorkPolicy.mjs`
- [x] `tests/scheduler-plan-revision-storage.test.mjs`
- [x] `tests/schedulerAvailabilityPolicy.mjs`
- [x] `tests/schedulerDecisionExplanation.mjs`
- [x] `tests/schedulerHorizonPlanningPolicy.mjs`
- [x] `tests/schedulerHorizonScenarioMatrix.mjs`
- [x] `tests/schedulerPlanRevisionManifest.test.mjs`
- [x] `tests/schedulerReplanTriggerPolicy.mjs`
- [x] `tests/schedulerRevisionDiffPolicy.mjs`
- [x] `tests/schedulerRevisionReservationPolicy.mjs`
- [x] `tests/schedulerSessionPlacementPolicy.mjs`
- [x] `tests/schedulerSourceAdapter.mjs`
- [x] `tests/schedulerSourceWatermarkMateriality.mjs`
- [x] `tests/schedulerSourceWatermarkPolicy.mjs`
- [x] `tests/schedulerTodoFinishPolicy.mjs`
- [x] `tests/taskChecklistModel.mjs`
- [x] `tests/taskEffortPolicy.mjs`
- [x] `tests/todoEssentialWorkloadPolicy.mjs`

## Product behaviour and cross-system trace

- Entry point: new `tools/scheduler.html` mounts `initSchedulerTool` from new `src/tools/schedulerTool.js`; this page/module did not exist on main. The UI's primary workflow is “Choose a subject” + “Time available today” + “Build learning plan”. It then shows Today / Coming up / Not yet scheduled, Topic recommendations, saved sessions and advanced controls.
- Scheduler reads canonical records through injected dependencies: subjects, Topics and Topic revision events, Memory cards/analysis nodes/decks/heaps/tags/quotes/cues, Todo tasks, recurring commitments, Timer history, exam questions/attempts, learning evidence/sessions, assessment records and learner profile. It saves learning sessions and Scheduler plan revisions. Source adapters are read-only; they do not own or rewrite Todo, commitments, Timer or Mindmap records.
- Availability is stored under `learnerProfile.profile.schedulerAvailability`; plan revisions are separate records; checklist/work intervals and suggestion response events are embedded in canonical task records. The persistence packet owns the DB/schema/sync contract review; this packet confirms the Scheduler call sites and payload dependencies, not the DB migration verdict.
- Replanning is event-driven only to the extent that the mounted tool listens for `db-change` and Timer history changes, reloads sources, compares fingerprints and displays a stale-plan notice. The user still has to press Rebuild. The page does not continuously generate/shift a whole-day plan.
- Session runner reuses `learningSessionLifecycle.js` and `retentionSessionAdapter.js`, recording first-pass/repair outcomes and future obligations. This is a useful bridge to existing learning evidence, not proof that the Scheduler owns or should replace Memory's SRS.
- Important implementation edge: when no weekly availability is declared, `buildPlan` preserves legacy unslotted Memory/Exam sessions but filters Topic sessions out of `todaySessionsToSave` (`schedulerTool.js`, around lines 2860–2870). The Topic sessions were appended to `plan.sessions` immediately before this; they therefore do not become startable saved sessions in the default/no-window path. This is inconsistent with the UI's statement that the study-minutes input remains the only availability ceiling and should be fixed if the legacy path is retained.

## File-by-file findings

### Product/source files (19)

| Path | Actual role and delta | Data, risks and recommendation |
|---|---|---|
| `src/tools/commitmentWorkloadPolicy.js` | Projects recurring-commitment occurrences into today's due/completed/skipped and upcoming obligations. Explicitly does not infer duration, time of day or hard blocks. New read-only projection consumed by Scheduler. | Good separation: recurring obligations affect workload context but are not mistaken for appointments. Duplicate due IDs throw; only `due` today and `scheduled` future occurrences count. **KEEP/adapt.** High confidence. |
| `src/tools/dailyWorkloadEnvelopePolicy.js` | New three-level daily capacity model: essential floor, recommended target, optional stretch. Uses reported availability as hard ceiling, historical median as soft anchor, readiness adjustment, MAD-derived stability and diminishing-return/efficiency caps. | Strong and aligned with sustainable workload: stretch is opt-in and not automatically scheduled; essential overrun and unestimated essential items remain visible. Defaults (4 history days, 20% max stretch, 0.8 efficiency/readiness factors) are provisional policy constants, not empirically calibrated. **KEEP the model; calibrate later.** High confidence. |
| `src/tools/essentialWorkPolicy.js` | New conservative classifier: explicit override, carried-forward work, high importance plus urgent confirmed deadline, and due high-importance Memory review can be essential; deadline alone cannot. | Valuable guard against equating priority with mastery or urgency alone with obligation. Ensure its inputs retain truthful source semantics and never turn an unestimated item into a timed block. **KEEP/adapt.** High confidence. |
| `src/tools/schedulerAvailabilityPolicy.js` | Normalises weekly windows and confirmed fixed events; resolves local date/time against IANA zones; subtracts fixed blocks from declared windows; rejects nonexistent/ambiguous DST times unless disambiguated. | Good hard-constraint foundation. Unresolved confirmed fixed event blocks all free intervals for the affected day, conservative but safe. Windows are same-day only; 42-window/500-event caps. Manual-entry-only UI means this is not yet connected to actual school/calendar commitments. **KEEP/adapt.** High confidence. |
| `src/tools/schedulerDecisionExplanation.js` | Converts policy reason records into presentation-ready labels and signed effects; does not recompute scores. | Small, useful explainability adapter. Informational reasons can have no numeric contribution; UI should not imply every reason caused a ranking change. **KEEP.** High confidence. |
| `src/tools/schedulerHorizonPlanningPolicy.js` | New rolling horizon sequencer; calls injected day planner and slot allocator per future date, excludes already-assigned item IDs, and only reserves a session after a whole contiguous slot is obtained. Also validates/constructs immutable revision manifests with provenance, policy versions, watermarks, sessions, deferred and unestimated items. | Useful decomposition and append-only audit history. Future day planning uses current source/evidence snapshots rather than blindly carrying today's ranking. Large manifest schema is verbose and tightly coupled to policy versions; preserve the core contract, not necessarily every duplicated summary field. **KEEP/adapt.** High confidence. |
| `src/tools/schedulerReplanTriggerPolicy.js` | Classifies durable DB changes into source-scoped reasons; ignores generic/unscoped refreshes and Scheduler revision writes; handles remote sync refresh separately; consumes expected first saves from the current build. | Good materiality discipline. Small inconsistency: `STORE_BY_CHANGE_TYPE` maps journal events to `journals`, but `STORE_REASONS` has no `journals` entry, so such events are ignored. Journal is not currently a planning source, so remove the dead mapping or define a deliberate reason. **KEEP/adapt.** High confidence. |
| `src/tools/schedulerRevisionDiffPolicy.js` | Diffs immutable revisions by item membership, date/session/slot and deferred/unestimated state; explicitly treats “removed” as removed from a plan, not deleted from canonical Memory/Exam data. | Good user-facing accountability and avoids destructive semantics. Subject-scoped only; requires same subject. **KEEP.** High confidence. |
| `src/tools/schedulerRevisionReservationPolicy.js` | Reserves items from prior ready/active/paused/completed sessions within a date horizon; stopped work releases items for future-obligation handling. Detects same-series duplicate sequence numbers across devices without rewriting either revision. | Valuable protection against duplicate plans and multi-device lost history. Must preserve lifecycle correctness: “ready” sessions remain reserved even if their suggested slot passed, and active/paused sessions keep their original commitment. **KEEP/adapt.** High confidence. |
| `src/tools/schedulerSessionPlacementPolicy.js` | Places whole finite sessions into earliest remaining contiguous permitted interval; preserves order among placed sessions; defers sessions that do not fit rather than splitting them. Supports today and horizon placement. | Strong hard-constraint primitive. It deliberately does not invent availability or split work. A long earlier session can be deferred while a shorter later session gets a slot; confirm this is the desired prioritisation rule. Recovery breaks are advisory. **KEEP/adapt.** High confidence. |
| `src/tools/schedulerSourceAdapter.js` | Read-only projections of Todo due dates/importance/overrides, recurring commitment occurrences, Timer aggregate work history and Mindmap links. Explicitly marks generic Mindmap links as untyped associations, never prerequisites. | Excellent “tools are lenses on shared data” boundary. Todo deadlines are urgency signals, not time blocks; commitments remain undated-duration obligations; Mindmap links do not become inferred dependencies. **KEEP.** High confidence. |
| `src/tools/schedulerSourceWatermarkPolicy.js` | Creates per-store count + FNV-1a 64-bit fingerprint over scheduling/evidence metadata for 19 source stores; strips content/private fields such as prompts, answers, notes, contact data and tokens. Compares snapshots by store. | Useful off-screen change detection without copying study content into revisions. Fingerprints are change detectors, not security hashes or proof of semantic equivalence; sanitizer depth is bounded. Check every new scheduler input is represented in the 19-store list and projection. **KEEP/adapt.** High confidence. |
| `src/tools/schedulerTodoFinishPolicy.js` | Builds a separate lane of up to two small Todo checklist-finish suggestions using residual daily workload budget, urgency, importance, recent learner responses and task effort estimates. Does not create learning sessions or auto-complete tasks. | Sensible low-risk integration of Todo into the learning plan, but it is not task scheduling: suggestions have no time slots and only use residual time. **KEEP as an optional suggestion policy; do not mistake it for whole-day task allocation.** High confidence. |
| `src/tools/schedulerTool.js` | New 4,331-line orchestration/UI controller. Reads all source stores, builds mixed Memory/Exam + Topic sessions, computes daily capacity and future day plans, places sessions, writes learning sessions/revision manifests, detects stale sources, renders decision traces and supports session runner/review. | Major new capability, but too monolithic and product scope is wrong/incomplete. UI is subject-first/manual-build; one available-minutes input; manual windows/fixed events; no multi-subject whole-day allocation, no flexible task placement, no movable rest/free periods, no imported timetable/calendar and no automatic replan execution. Todo only contributes an unestimated essential floor plus separate max-two finish suggestions. No-window branch drops Topic sessions from saved sessions (see above). **DEFER wholesale adoption; salvage policies and a smaller orchestration layer after whole-day design.** High confidence. |
| `src/tools/taskChecklistModel.js` | New task-owned checklist children with start/stop work intervals, confirmation/adjustment/interruption states, recovery of abandoned active intervals, summaries and task completion gating. | Useful replacement idea for actionable steps and learner-validated effort observations. Intervals are embedded in parent task, provisional wall-clock time is not treated as focused effort until confirmed. No demonstrated conversion from old `subtasks`; old records remain invisible to this UI unless migrated. **ADAPT, but preserve old task fields and provide explicit migration.** High confidence. |
| `src/tools/taskEffortPolicy.js` | Estimates checklist-child effort only from completed comparable children with same learner-supplied effort-group key and subject scope; requires at least 3 confirmed/adjusted samples and caps relative MAD at 0.35; filters outliers. | Strong conservative principle: abstains when evidence is thin/noisy and does not treat interrupted intervals as work evidence. Thresholds are heuristics, not calibrated confidence. Manual grouping is a UX burden. **KEEP/adapt.** High confidence. |
| `src/tools/tasksModel.js` | Replaces main's 715-line, 48-export model with 105 lines/11 exports. Adds numeric 1–5 importance and explicit essential/discretionary override; retains bucket/date helpers. Removes the existing normalisers/helpers for effort level, duration estimates, notes, links, subtasks/import, progress units/updates, tracked time entries and fixed slots/time ranges. | **Major regression.** Existing `low|medium|high` importance is rejected by `normalizeTaskImportance`; old task fields are not represented by the new model. Restore the old model's functionality and add new fields compatibly. **RESTORE/adapt.** High confidence (main and branch exports directly compared). |
| `src/tools/tasksTool.js` | Replaces main's 2,041-line Tasks UI with a 1,393-line quick-add/recurring-commitment/checklist UI. Adds importance/essential overrides, embedded checklist work timing and finish-suggestion response events. | Useful checklist/work validation and recurring commitments, but drops the old notes/links, effort and estimate UI, time tracking, progress workflow, fixed-time slots/ranges, subtask import/editing and topic-maintenance integration (`buildTaskMaintenanceEvent` is imported by main and absent here). Existing `subtasks` are not read by the new `checklistFor`; importance vocabulary changes without visible compatibility mapping. **RESTORE removed workflows; ADAPT checklist/commitment UI rather than replacing Tasks.** High confidence. |
| `src/tools/todoEssentialWorkloadPolicy.js` | Projects open Todo tasks with learner importance, due-state and explicit essential override into duration-unknown workload candidates. | Good separation between “must be considered” and “can be timed”; only due/overdue high-importance tasks or explicit overrides proceed to classifier. No automatic task duration is invented. **KEEP.** High confidence. |

### Test and verification files (26)

These files are all new except the named modified test. They validate isolated policies and browser workflows; they do not establish that the product is the requested whole-day scheduler. Test files were inspected for imports, scenario names and assertions, but were not executed in this audit environment.

| Path | What it actually verifies | Assessment |
|---|---|---|
| `tests/browser/scheduler_obligation_source_changes.py` | End-to-end Todo and recurring-commitment lifecycle: task creation/completion/deletion, off-scope noise, commitment due/done/undo and append-only replan reasons. | Good integration coverage for source lifecycle and non-material changes. Does not test task scheduling into slots because Todo is not placed. **KEEP.** |
| `tests/browser/scheduler_replanning.py` | Browser-level replan prompt/rebuild immutability; readiness; learning-session first-pass/repair lifecycle and future obligations; Memory deletion; Topic/assessment/retention interactions. | Broad, high-value integration scenarios. Manual rebuild is asserted as the user action; it does not demonstrate automatic background replanning. **KEEP, but split if it becomes hard to maintain.** |
| `tests/browser/scheduler_revision_history.py` | Empty/deferred-only revision persistence, later populated revisions, revision diffs, session↔revision links, immutability across rebuilds and backup export/replacement. | Strong audit-history contract tests. **KEEP.** |
| `tests/browser/scheduler_source_watermark.py` | Off-screen Todo/Timer changes, remote sync refresh, cosmetic-noise suppression, source-store coverage and immutable replan revisions. | Valuable cross-tool/sync materiality test. Explicitly asserts 19 watermark stores and excludes rejected Learning Target stores. **KEEP.** |
| `tests/commitmentWorkloadPolicy.mjs` | Due-today open occurrences, completed/skipped exclusions, future scheduled occurrences, duplicate IDs and invalid inputs. | Appropriate pure-policy boundary coverage. **KEEP.** |
| `tests/dailyWorkloadEnvelopePolicy.mjs` | Capacity fallback, readiness reduction, hard availability, history stability, stretch eligibility and reason strings. | Good numerical boundary coverage; values are scenario assertions, not empirical calibration. **KEEP.** |
| `tests/dailyWorkloadScenarioMatrix.mjs` | Mixed-session planner scenarios for readiness, variability, capacity, essential conflict and reason integrity. | Useful model-level scenarios; also checks that readiness explanations do not infer causes such as illness/travel. **KEEP.** |
| `tests/dailyWorkloadSelectionPolicy.mjs` | Selected workload band/target and candidate selection under daily budget constraints. | Relevant to envelope→selection handoff. **KEEP.** |
| `tests/essentialWorkPolicy.mjs` | Classifier rules, unknown dates, explicit overrides, urgency thresholds and integration into mixed planning/Memory candidate generation. | Good guardrail coverage against over-promoting due work. **KEEP.** |
| `tests/scheduler-plan-revision-storage.test.mjs` | IndexedDB persistence of empty/deferred revisions, provenance, watermarks, concurrent revision allocation, account isolation, sync upserts, immutable IDs, duplicate sequence numbers, index upgrade and backup replacement. | High-value storage-contract tests; persistence packet should independently reconcile schema/migration and sync correctness. **KEEP.** |
| `tests/schedulerAvailabilityPolicy.mjs` | Availability normalisation, time-zone resolution, fixed-event overlap/subtraction, DST ambiguous/nonexistent times and exclusions. | Critical correctness coverage. **KEEP.** |
| `tests/schedulerDecisionExplanation.mjs` | Normalisation of labels, signed contribution/effect and informational reasons. | Small and appropriate. **KEEP.** |
| `tests/schedulerHorizonPlanningPolicy.mjs` | Date ordering/validation, unique days, availability gating, item de-duplication, placement callback and revision-manifest validation. | Good policy-level horizon contract. **KEEP.** |
| `tests/schedulerHorizonScenarioMatrix.mjs` | Combined availability + placement + horizon + mixed-learning scenarios across multiple dates. | Good cross-policy scenarios; check separately that UI saves every intended session, especially no-window Topic path. **KEEP; add missing regression case.** |
| `tests/schedulerPlanRevisionManifest.test.mjs` | Revision manifest validation, immutable provenance, day plans, session/deferred/unestimated item uniqueness and source-watermark structure. | Useful schema/manifest contract. **KEEP.** |
| `tests/schedulerReplanTriggerPolicy.mjs` (modified) | Trigger mapping, ignored generic changes, remote refresh classification and expected first-session-save suppression. | Useful, but add a test/documentation for the dead `journals` mapping or remove it. **KEEP/adapt.** |
| `tests/schedulerRevisionDiffPolicy.mjs` | Added/moved/removed/retained/deferred/unestimated/reintroduced classification and same-subject constraints. | Good pure diff coverage. **KEEP.** |
| `tests/schedulerRevisionReservationPolicy.mjs` | Reservation by session lifecycle/date/horizon and cross-device duplicate sequence detection. | Good duplicate-work protection. **KEEP.** |
| `tests/schedulerSessionPlacementPolicy.mjs` | Contiguous interval placement, no splitting, order, deferral reasons and cross-horizon placement. | Good hard-constraint coverage. Add explicit test for Topic sessions when availability is undeclared at orchestration layer. **KEEP.** |
| `tests/schedulerSourceAdapter.mjs` | Todo due/importance signals, recurring occurrence projection, Timer aggregates, Mindmap untyped associations and source ownership. | Strong source-boundary tests. **KEEP.** |
| `tests/schedulerSourceWatermarkMateriality.mjs` | Metadata changes that matter vs cosmetic/content-only mutations that should not stale a plan. | Important anti-noise contract. **KEEP.** |
| `tests/schedulerSourceWatermarkPolicy.mjs` | All 19 source stores, redaction, stable fingerprints, store count changes and incompatible policy versions. | Good privacy/materiality coverage. **KEEP.** |
| `tests/schedulerTodoFinishPolicy.mjs` | Candidate ranking, urgency/fairness, residual budget, response suppression/defer/dismiss and unestimated essential exclusions. | Good distinct-suggestion-lane contract. **KEEP.** |
| `tests/taskChecklistModel.mjs` | Checklist CRUD/normalisation, work-interval lifecycle, confirmation/adjustment/interruption, reload recovery and completion gating. | Useful new capability; add migration/round-trip tests for existing `subtasks` and legacy task shapes. **KEEP/adapt.** |
| `tests/taskEffortPolicy.mjs` | Comparable cohort matching, minimum samples, confirmed-only intervals, median/MAD outliers, abstention and finish recommendation. | Sound evidence-gated tests. **KEEP.** |
| `tests/todoEssentialWorkloadPolicy.mjs` | Candidate projection from open tasks and classifier integration, including explicit overrides and urgent high-importance work. | Good separation of candidate discovery and classification. **KEEP.** |

### UI file (1)

| Path | Actual role and delta | Recommendation |
|---|---|---|
| `tools/scheduler.html` | New standalone Scheduler page. Its primary workflow is one subject + available minutes + Build; it includes Topic management, saved sessions, advanced Memory/Exam filters, optional recovery-break settings, manually entered weekly windows/fixed events and a manually mapped assessment calendar. | It is a learning-plan console, not a whole-day scheduler. No cross-subject daily queue, flexible task/rest placement, automatic timetable ingestion or automatic replan execution. The recovery break is a threshold/length suggestion, not a movable rest block. **ADAPT UI after product scope is corrected; do not ship as the final scheduler.** High confidence. |

## Priority findings for coordinator

1. **Whole-day gap (critical product mismatch):** current model selects learning work for one subject, then adds Todo small-finish suggestions outside the session timeline. It does not solve the owner's daily scheduling problem (fixed school commitments + flexible work/rest + cross-subject allocation + explanations).
2. **Task regression (critical):** branch task model/tool discards mature main functionality and breaks legacy importance vocabulary. Existing task subtasks are not surfaced by checklist UI. Restore and migrate before accepting new task changes.
3. **No-window Topic omission (high-confidence defect):** when no weekly window is declared, `todaySessionsToSave` excludes Topic sessions despite the UI saying available minutes remain usable. Add a browser regression case and preserve unslotted Topic sessions or explain/resolve the policy.
4. **Good shared-data boundary:** source adapters correctly leave Todo/commitments/Timer/Mindmap authoritative. Keep this architecture; do not make Scheduler a second task or calendar database.
5. **Replan is notification + user action:** this may be safer than silently moving a learner's work, but it is not an autonomous background scheduler. Future product design should distinguish safe recomputation from auto-committing changed placements.
6. **Evidence ledger and revision snapshots are worth retaining:** append-only revisions, watermarks, explanations and session outcome feedback create useful inspectability. Keep the minimal provenance necessary to explain decisions; avoid copying content or persisting redundant projections.

## Evidence and confidence

- Baseline comparison: main `src/tools/tasksModel.js` = 715 lines / 56 exports; branch = 105 lines / 11 exports. Main `src/tools/tasksTool.js` = 2,041 lines; branch = 1,393 lines. Main model exports effort, estimates, notes, links, subtasks/import, progress, tracked time and fixed-slot helpers; branch model does not.
- Compatibility evidence: main `normalizeImportance` accepts `low|medium|high`; branch `normalizeTaskImportance` accepts only 1–5. Main Tasks imports `buildTaskMaintenanceEvent`; branch Tasks does not. Branch checklist UI reads `task.checklist`, not legacy `task.subtasks`.
- Scheduler orchestration evidence: `initSchedulerTool` loads canonical stores; `buildPlan` requires a selected subject and available minutes; `buildSchedulerAvailabilitySnapshot`, `buildMixedLearningSessionPlan`, `buildSchedulerHorizonDayPlans` and `placeSchedulerSessionsInAvailability` form the core pipeline; `runPlanBuild` manually reloads/builds/reconciles; `handleSchedulerDBChange` only queues a visible replan trigger.
- Browser tests prove immutable replan prompt/rebuild and source-watermark behaviour, not automatic whole-day scheduling. Tests were read but not run here.
- Confidence: **high** for main-vs-branch task regressions, Scheduler UI scope, read-only source adapter boundary and no-window Topic filtering; **medium-high** for long-term policy value pending independent numerical/product review.

## Cross-packet questions

- **persistence-sync:** confirm learner-profile availability storage, embedded task checklist/response events, new schedulerPlanRevisions store/index/backup/sync behaviour, and whether all source watermark inputs are sync-visible.
- **ui-editors-crosscut:** confirm new Scheduler route registration, timer subscription/cleanup and interactions with the existing Tasks/Topics/Timer surfaces.
- **learning-memory-topics / assessment-errorlog:** confirm Topic revision events and assessment/topic evidence contracts consumed by this Scheduler; do not duplicate their policy audit.

