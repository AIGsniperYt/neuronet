# Neuronet Today/Home and Scheduler Overhaul — Master Handoff and Slices

Repo: `/home/aigsniper/Documents/website/neuronet/frontend`  
Branch: `main`  
Baseline at handoff: `419f34f4`  
**Local-only. Do not push. Owner tests locally after each slice and must explicitly approve before anything is pushed.**

## Slice status

- [x] Slice 1 — App-level System Message channel *(implemented locally in `6f3513c4`, reviewed and tests verified; awaiting owner local test)*
- [x] Slice 2 — Objectives and shared session/intent data foundation *(implemented locally in `3d543cee`; break-duration follow-up fixed in `9f4a559d`; reviewed)*
- [x] Slice 3 — Today Home triage + `Plan day` deeper view *(implemented locally in `788b14e7`; prerequisite break fix `9f4a559d`; review follow-ups fixed in `1a81a4fd`)*
- [x] Slice 4 — Persistent Plan/Inspector, multi-session/multi-day planning, flexible quota *(implemented locally in `0048ca16`; review follow-ups fixed in `557c7987`)*
- [~] Slice 5 — Deterministic suggestions, breaks, stretch, adaptive Pomodoro ratio *(implemented locally in `d8f78ed3`; prereq follow-ups implemented in `00be235c`; follow-up tightening in `f77bc4dc` — reviewed: dialog counter, stale-preview view/close clearing, future-date window, Stretch preview/accept, homepage wording consistency, and prompt/normalize tests now covered. Remaining small fix: `previewMatchesSelection` validates owner but not dateKey — comparing/clearing on date change is still needed, plus a test; explicit session/break override ratio update still has no unit test/helper coverage)*
- [~] Slice 6 — Habit time learning + cross-tool system insights + primary-objective observation *(partial in `e4e40d4a`; habit-band hint added to Suggest preview in `f77bc4dc`; reviewed — still required: habit pre-fill/default or interactive bimodal option from actual placement/completion history (not just a note), cross-tool deterministic insights for 7-day planned vs completed focus time/sessions by objective and session-length completion patterns with evidence thresholds, and one-at-a-time sustained throttling/dedupe that does not re-push on every render after dismiss; include commitments/flexible occurrences and all primary objectives in primary observation, make it actionable; tests with fixture histories + cross-tool insight/e2e coverage)*

**Process:** send one slice at a time to the implementation agent. After each slice, review the changes, run/verify tests, and test locally before sending the next slice. Do not send all slices in one go.

---

## Product direction

- **Tools are lenses; the app owns the data.** Scheduler, Tasks, Timer, Memory, Exam Questions, and future tools operate on shared data. Do not build a Scheduler silo or tool-private state that blocks cross-tool use.
- **The app has a system voice.** System-message toasts belong to the app shell, appear above whichever tool is open, survive tool changes, and can be triggered by any tool. The previous "no toasts" rule is revoked by the owner.
  - Routine action confirmation can stay inline.
  - App-level system-message toasts are reserved for meaningful system insights, adaptations, and observations so they remain personal and credible.
- **App intent:** Neuronet should help the user become more competent and in control — better exam performance, memory, meaningful output, less avoidance, better balance. It may point out uncomfortable patterns, but must be evidence-based, concise, correctable, and never a guilt machine or burnout engine.
- **Front screen is Today Home, not the timeline.** The default Scheduler surface is a clean triage/home view:
  - primary objectives first,
  - all open tasks and today's flexible recurring commitment occurrences visible cleanly,
  - compact upcoming sessions/anchors list,
  - obvious next action such as "Plan next 30m".
  - No huge empty 24-hour timeline on first load.
- **Timeline is the deeper `Plan day` view.** Fine control, drag/drop, anchors, exact times, breaks, stretch, suggestions, and multi-session planning live there behind a clear action.
- **Objectives:** user-defined areas such as Study, Development, Admin/Life. Each has a Primary/Secondary tier.
  - Primary objectives are structurally favoured: ordering, recommendations, default slot allocation, summaries.
  - Secondary work stays visible and selectable, but should not quietly take over the day.
- **Work types:**
  - Fixed time-bound recurring commitments and fixed-time tasks -> non-movable timeline anchors.
  - Flexible recurring commitments due today (journal, study, homework) -> today's occurrence in the Today pool. Completing the occurrence is separate from marking a focus block done.
  - Any task or flexible commitment occurrence may need multiple focus sessions across one or multiple days.
- **Sessions:**
  - Target session quota belongs to the item overall, not only today.
  - Each session block has its own date, start time, duration, done state, and time entry.
  - Blocks may be on future dates.
  - `Block done` logs allocated time only; it never completes the task/occurrence.
  - Breaks are distinct non-work blocks and never count toward task time or quota.
- **Suggestions are deterministic and previewed.** Never silently move existing blocks or auto-book over anchors. User accepts all, accepts individual sessions, or dismisses.
- **Adaptation must be simple and inspectable:** broad time bands, recency-weighted counts, learned ratios, evidence thresholds. No ML model, black-box prediction, giant analytics, new dependency, or preference maze.
- **No overengineering:** no giant dashboard, no streak/badge/guilt mechanics, no multi-week calendar unless scoped, no automatic planner takeover.

## Hard constraints

- Preserve existing data, backups, sync, CRUD, export/import, and guard contracts.
- Do **not** bump `DB_VERSION`, `SCHEMA_VERSION`, sync contracts, or Worker files unless truly impossible. Prefer optional additive fields on existing tasks/commitments with tolerant normalization of old/unknown values. If a DB/store/sync/Worker change seems required, stop and report why before making it.
- Preserve scheduler time-entry contracts:
  - deterministic `scheduler-${block.id}` IDs,
  - dedupe by `schedulerBlockId`,
  - `source: "scheduler"`,
  - unchecking/removing a block deletes only its matching scheduler entries, never Timer entries.
- Preserve task completion hook: Scheduler completion uses the same `onTopicActivity` / `buildTaskMaintenanceEvent` path as Tasks.
- No raw pasted text inserted as HTML; keep escaping.
- No new dependencies.
- Do not stage untracked `docs/rebuild/`, `__pycache__/`, or backend owner-private files (`neuronet/backend/worker/wrangler.toml`, `neuronet/backend/docs/project.md`).
- Keep UI copy lean and intuitive. Remove walls of instructions and card clutter.
- One slice = local commit(s), tests, then **stop for review**. Do not start the next slice until asked.

## Relevant existing files

- `src/tools/schedulerModel.js`
- `src/tools/schedulerTool.js`
- `tools/scheduler.html`
- `src/main.js` — tool shell, registration, app-level UI
- `src/db.js` — task/commitment normalization, storage, sync
- `src/tools/tasksModel.js`, `src/tools/tasksTool.js`
- `src/tools/commitmentsModel.js`
- `tests/scheduler.mjs`
- `tests/tasks-topics-storage.test.mjs`
- `tests/e2e_scheduler.mjs`
- `tests/e2e_tasks_subtask_import_progress.mjs`
- `tests/run.mjs`

## Baseline verification each slice

Run and report:

- `node --check` on changed JS
- `node tests/run.mjs`
- `node tests/tasks-topics-storage.test.mjs`
- `node tests/e2e_scheduler.mjs`
- `node tests/e2e_tasks_subtask_import_progress.mjs`
- `git diff --check`

Add focused tests for each slice. Report changed files, behavior, manual test steps, test results, and anything unresolved.

---

# Slice 1 — App-level System Message channel

## Goal
Create the shared system-voice channel that is owned by the app shell, not by a tool.

## Scope
- Add an app-root toast/message region rendered above the active tool.
- Provide a shared API/module that any tool can call to push a system message.
- Messages must **survive tool changes** (open Scheduler, trigger message, switch to Tasks; message remains until dismissed/expired).
- Support:
  - multiple queued messages with a sane small stack limit,
  - dismiss button,
  - auto-expiry where appropriate,
  - optional action button with callback,
  - dedupe key so the same insight does not spam,
  - accessible live region/role,
  - escaped text only, no raw HTML.
- Visual tone: system entity speaking calmly and intelligently — distinct from ordinary tool status.
- Do not convert routine action confirmations into noisy system toasts. Reserve this channel for system insights/adaptations; routine messages stay inline.

## Acceptance
- Tool A can trigger a system message; switching to Tool B does not remove it.
- Dismiss and action callbacks work.
- Dedupe prevents duplicate spam.
- No page errors; existing tests pass.
- Add focused automated coverage for persistence across tool change, dismiss, action, dedupe.

---

# Slice 2 — Objectives and shared session/intent data foundation

## Goal
Build the additive shared data model needed by the new Today/Home and multi-session planning, without overhauling the UI yet.

## Scope
### Objectives
- Add a shared notion of user-defined objectives (e.g. Study, Development, Admin) with a Primary/Secondary tier.
- Add optional objective assignment on tasks and commitments.
- Minimal UI for creating/renaming/removing objectives and marking primary is acceptable in this slice if needed to make the model usable; keep it tiny and clean.
- Preserve old records with no objective: normalize safely, assign to an "Uncategorised" fallback for grouping.
- Prefer existing shared app-level settings/storage; do not add DB/sync/Worker changes unless unavoidable and approved.

### Scheduling intent + sessions
- Add optional `schedulerIntent` on tasks and commitments, e.g.:
  - target sessions (1–48),
  - default session length,
  - break length,
  - auto-breaks on/off,
  - optional learned ratio metadata.
- Extend optional block fields with `kind: "focus" | "break"` defaulting to `"focus"` for all existing records.
- Allow commitments to carry `schedulerBlocks` and `schedulerIntent` so flexible recurring commitment occurrences can be scheduled. Use `dateKey` on blocks to determine occurrence/day.
- Support blocks on arbitrary dates (not only today).
- Ensure scheduler time entries can be attached to commitment blocks using the same deterministic ID/dedupe/source contract as tasks.
- Breaks never produce quota/time-entry credit and are excluded from session-completion counts.
- Add pure helpers:
  - focus/session counts and progress,
  - upcoming sessions across dates,
  - grouping items by objective with primary-first ordering,
  - separating fixed anchors from flexible occurrences/tasks,
  - break/focus classification.
- Tolerant normalization for malformed/new fields; preserve legacy backup/export/sync round-trips.

## Acceptance
- Old tasks/commitments round-trip unchanged with defaults.
- New optional fields survive normalization, storage, sync/export bundle tests.
- Multi-day blocks and commitment blocks validate correctly.
- Break blocks never count as focus/time entries.
- Existing scheduler behavior/tests remain green.

---

# Slice 3 — Today Home triage + `Plan day` deeper view

## Goal
Replace the timeline-first Scheduler surface with a clean daily home that answers "what should I do now?", while moving the existing timeline behind `Plan day`.

## Scope
### Today Home (default Scheduler landing)
- Lean header: date + primary objective progress/status; no wall of explanatory copy.
- Compact triage list grouped by objective:
  - Primary objectives first and visually prioritised.
  - Secondary objectives remain visible and usable.
  - All open tasks shown cleanly as compact rows/cards.
  - Today's flexible recurring commitment occurrences appear in the Today pool.
  - Fixed time-bound commitments remain anchors/context, not movable work items.
- Compact **Upcoming** list showing upcoming focus sessions/anchors across today and future days (session blocks list, not a 24h grid).
- Show session/quota progress per item, e.g. `1/3 sessions · 30m each`.
- Primary quick action: **Plan next 30m**:
  - deterministic next available 30-minute slot at/after now on today's timeline,
  - does not move existing blocks/anchors,
  - if no space, opens the deeper view with a clear explanation.
- Clicking/selecting an item gives an obvious manual action path without needing the timeline on screen.
- Add one obvious `Plan day` / `Open timeline` button for the deeper view.

### Deeper `Plan day` view
- Reuse the existing adaptive timeline, fixed anchors, drag/drop, slot click, overlap flags, popover/inspector, block done/uncheck, and completion hooks.
- Support switching between Today Home and Plan day cleanly.
- Keep existing timeline usability fixes (readable adaptive scale, pinned inspector, no tail whitespace).

## Acceptance
- Scheduler opens on Today Home, not a giant empty timeline.
- All open tasks + today's flexible commitment occurrences are visible and grouped primary-first.
- Planned sessions appear in compact Upcoming list and timeline blocks.
- `Plan next 30m` works without moving existing items.
- Plan day still supports exact edit/drag/resize/log/complete.
- Update `e2e_scheduler.mjs` to cover Home -> plan -> reload persistence -> Plan day, while preserving previous regression coverage.
- No stale long instruction copy.

---

# Slice 4 — Persistent Plan/Inspector, multi-session and multi-day planning, flexible quota

## Goal
Make session intent and manual planning intuitive and always discoverable.

## Scope
- Replace hidden/conditional popover with a persistent contextual **Plan / Inspector** panel in the Today workspace.
- When an item/occurrence is selected:
  - target session preset buttons: `1  2  3  4  custom`,
  - session length and optional break ratio/auto-break toggle,
  - effort-based sensible default,
  - session summary/progress `Session 2 of 4`,
  - **Add session** with exact date, start time, and duration (today default; future date allowed),
  - exact start time/duration editing for selected block,
  - **Log session** for flexible quota work: records a scheduler time entry without a fixed clock block and advances progress,
  - **Complete task / Complete today** separate from block done,
  - secondary remove/close actions de-emphasised.
- Multiple sessions for the same task or flexible commitment occurrence are clearly labelled and independently editable.
- Upcoming sessions list shows future-day blocks; removing one block does not delete other sessions or today staging.
- Remove-from-today/parent cleanup also clears associated break blocks and scheduler entries only, never Timer entries.
- Preserve block-done vs item-complete separation.
- No automatic rescheduling or auto-move.

## Acceptance
- Can set target sessions with presets/custom.
- Can add two sessions to the same task, including one on a future date, and edit each independently.
- Can log a flexible quota session and see progress advance.
- Commitment occurrence sessions and time entries work using the shared contracts.
- Break blocks can exist and are visually distinct but never count as focus quota/time.
- Existing time entry dedupe/cleanup tests pass.
- Extend e2e coverage for multi-session, future-day, quota logging, commitment occurrence.

---

# Slice 5 — Deterministic suggestions, breaks, stretch, adaptive Pomodoro ratio

## Goal
Add useful intelligence without black-box automation.

## Scope
### Suggest times
- Deterministic gap finder around fixed anchors and existing focus blocks for the active day.
- Default working window: from max(now rounded up to next 30m, 08:00) to 22:00; show window in preview and allow adjusting for that suggestion without saving a global preference maze.
- Generate proposed focus blocks for the item's remaining/target sessions, separated by breaks according to ratio/auto-break setting.
- Preview state on the timeline/list:
  - accept all,
  - accept individual suggested session,
  - dismiss.
- Never move existing blocks or book over anchors silently.

### Stretch
- Allow extending a selected focus block/item to a larger total target (e.g. `30m -> 90m`).
- Split into additional focus blocks with optional breaks inserted between, starting from that block's position and using following free gap.
- If space is insufficient, show a conflict/preview; never move existing blocks.

### Breaks
- Auto-created breaks are `kind: "break"` blocks, visually muted/striped/distinct, individually removable, no quota/time credit.

### Adaptive Pomodoro ratio
- First time for an item: ask/confirm ratio, recommended from effort (`low 25/5`, `medium 30/5`, `high 40/10`).
- Next time: ask whether to reuse same ratio.
- If accepted: learn it and auto-apply it on future planning; show an app-level system message explaining the adaptation, e.g. "I've learned your usual 30/5 rhythm for Biology and will use it automatically."
- If declined: ask again next time; update learned value if user consistently changes it.
- Keep user override always available; no hidden automation.

## Acceptance
- Suggestions preview, accept/dismiss, and never move existing blocks.
- Stretch creates multiple focus blocks + breaks and flags conflicts.
- Breaks excluded from quota/time entries.
- Adaptive ratio follows first-ask -> second-confirm -> auto-apply-with-system-message flow.
- Add model tests for gap finding, preview acceptance, stretch/breaks, ratio state transitions; e2e for preview/accept/stretch and system toast trigger.

---

# Slice 6 — Habit time learning + cross-tool system insights + primary-objective observation

## Goal
Make Neuronet observant and usefully opinionated, without overengineering or cruelty.

## Scope
### Habit time learning
- Learn broad time-of-day bands for recurring flexible items and/or repeated task patterns from actual placement/completion history:
  - morning / afternoon / evening / night; use timestamps/block start times/completion times.
- Only claim a habit after a small evidence threshold (e.g. >= 3 recent observations); recency-weighted simple counts are enough.
- Strong single-band habit: default/pre-fill suggestion and offer a compact learned hint.
- Two distinct bands (e.g. afternoon or evening): do not average; offer both options when relevant.
- Weak/inconsistent: no claimed habit; fall back to generic suggestion/ask.
- Update/decay when behavior changes; no push notifications or nagging. Surface suggestions in Today/Plan UI and system messages only when meaningful.

### Cross-tool insights via app-level system messages
Use shared data from tasks, commitments, scheduler blocks, time entries, and where readily available Timer/Memory/Exam activity. Start with deterministic insights:
- planned vs completed focus time/sessions by objective over recent period (e.g. 7 days),
- primary objective imbalance: e.g. secondary work dominating while primary is repeatedly deferred,
- session length completion pattern (e.g. 30m completes far better than 60m),
- recurring item timing habits and ratio adaptation confirmation.
- If a useful insight requires move/reschedule history that does not exist, either derive from available data or add minimal optional observation metadata only if needed; do not add a DB/store/sync bump without stopping/reporting.

Rules:
- Evidence threshold; short, factual, direct system voice.
- One insight at a time / throttled; dedupe; dismissible; correctable.
- Actionable where useful: e.g. "Protect Study first", "Suggest Study time", "Use 30m sessions".
- Never shame, guilt, streak-punish, or encourage burnout.
- Mostly surface in Today Home / when relevant; avoid spamming while user is working.
- Do not make every insight a toast; reserve toasts for the most meaningful observations/adaptations.

## Acceptance
- Habit suggestions follow evidence threshold; bimodal options shown instead of averaged.
- Insight rules are deterministic and unit-tested with fixture histories.
- System messages appear app-level, survive tool switch, dedupe, dismiss/action works.
- Primary objective bias appears in triage ordering and recommendations.
- Existing storage/sync/export contracts remain green; no overbuilt analytics.

---

## Review gates

After **each slice**, implementation agent must:

1. Run checks/tests.
2. Commit locally (no push).
3. Report:
   - goal completed,
   - files changed,
   - behavior/manual test steps,
   - test results,
   - compromises or open issues,
   - confirmation no forbidden files staged and nothing pushed.
4. Wait for owner/assistant review before starting the next slice.
