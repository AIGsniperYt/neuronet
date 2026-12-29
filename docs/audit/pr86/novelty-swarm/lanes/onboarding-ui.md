# Onboarding, system messages, task suggestions and cross-tool UI

**Scope:** information-only comparison of `integration/learning-loop-stack` against live `main` on 2026-12-29. No product files changed. Main resolves to `bed2c7018a5140d1b5d33d8c926ea1018c556715`; the comparison endpoint reports the refs have diverged (main 58 commits ahead of their merge base; integration 2,187 commits ahead). Conclusions below use direct file reads on both refs, not the old packet verdicts.

## Files and symbols inspected

- Integration: `src/onboarding.js` (`STARTER_PROFILES`, `shouldOfferOnboarding`, `createOnboarding`, demo controls); `src/main.js` (onboarding sample seed/switch/reset/exit, system-message wiring); `src/systemMessages.js` (`normalizeSystemMessage`, `selectVisibleSystemMessages`, `shouldSuppressSystemMessage`, `createSystemMessages`); `src/tools/taskSuggestionResponseModel.js` (event normalization, append, suppression); `src/tools/taskEffortPolicy.js` (`recommendTaskChecklistFinishes`); `src/tools/tasksTool.js` (`renderTaskTriage`); `src/db.js` (task normalization and history-transition validation).
- Main: `src/main.js` (`toast`, `importDemoData`, `deleteAllData`, `renderToday`, `todayBonusMarkup`); `src/tools/tasksTool.js`; `src/tools/tasksModel.js`; `tools/tasks.html`; `index.html`.
- Main does not contain `src/onboarding.js`, `src/systemMessages.js`, `src/tools/taskSuggestionResponseModel.js`, `src/tools/taskEffortPolicy.js` or `src/tools/microSessionPolicy.js`. Missing files alone are not treated as proof: the existing main callers and UI were inspected below.

## Candidate verdicts

| Candidate | Classification | Integration evidence | Main evidence | Concrete behavioural delta | Confidence |
|---|---|---|---|---|---|
| Isolated, seeded sample workspace with reset/exit | **SUPERIOR** | `src/main.js:431-680`; `src/onboarding.js:59-66,104-105,143-150,164-206`; `src/db.js:27-31` | `src/main.js:1613-1629,1641-1658,1699-1730`; `src/db.js:20-55` | Integration switches to a dedicated `neuronet-onboarding-demo-v1` database, disables sync, returns to the previous DB on exit, and resets only the sample. Main's shipped demo-data import writes into the active user DB and explicitly warns it will overwrite it; demo deletion also operates on that active DB. | High |
| Persistent, bounded system-message guidance | **NEW** | `src/systemMessages.js:1-16,20-43,53-115,122-180,189-293,319-398,435-502`; `src/main.js:1-22,1030-1034` | `src/main.js:1164-1197`; no corresponding module/root/controller in main | Main has ordinary clickable/auto-expiring toasts. Integration adds message identity, persisted dismissals, per-message cooldown, hourly/global and per-source rate limits, quiet mode, priority-based visible-stack admission, per-scope preferences and bounded TTL. | High |
| Append-only response history for Scheduler Todo suggestions | **NEW** | `src/tools/taskSuggestionResponseModel.js:1-144`; `src/db.js:19,3385-3405,3460-3472,3512-3520,3585-3593` | `src/tools/tasksModel.js` and `src/tools/tasksTool.js` (main); no response-event model or task-history transition guard | Integration records opened/deferred/dismissed responses with policy version, plan, local date, duration and completed-child snapshot; validates ordering/uniqueness and prevents stale task writes from deleting or rewriting prior response events. Deferral suppresses until its return date; opened/dismissed responses have finite cooldowns, with checklist progress allowing earlier re-eligibility. Main tracks tasks, subtasks, due dates, estimates and completion, but no equivalent suggestion-response history was found. | High |

## Detailed findings

### 1. Isolated sample workspace — SUPERIOR

Integration's onboarding UI offers a curated Biology sample and makes the isolation explicit (`src/onboarding.js:104-105`, `164-176`). The runtime creates a separate database named `neuronet-onboarding-demo-v1`, seeds sample topics/cards/task/exam question, and pins starter tools (`src/main.js:431-565`, especially `seedOnboardingDemoWorkspace`). Entering the sample closes the current DB, opens the sample DB, marks the account as not ready for sync, and restores the original database if setup fails (`src/main.js:627-654`). Reset deletes and recreates only the sample DB (`656-665`); exit reopens the remembered original DB (`667-681`). The sample is excluded from sync scheduling (`690-704`).

Main already has demo data and deletion protections, so demo support itself is not new. However, main's `importDemoData` imports into the active database and warns that it will overwrite the user's current database (`src/main.js:1613-1629)); its demo detection and deletion path also operates on the active database (`1641-1658,1699-1730`). That is materially different from a non-destructive, isolated walkthrough. The integration sample's separate database is a real safety improvement, not merely a different onboarding screen.

**Caveats:** the implementation has multiple workspace modes (sample and scratch preview) and relies on careful restoration of the previous DB/account state. The sample seeding function intentionally adds missing curated records rather than overwriting learner edits; that is sensible for a retained sample, but reset must remain the clear route to a pristine state. Do not infer that every onboarding/catalogue screen is superior: the endorsed delta is the isolated sample data boundary and safe reset/exit lifecycle.

**Manual product idea:** retain the existing main demo-data import for users who deliberately want demo content in their workspace, but offer a separate isolated sample workspace for first-time exploration. Clearly label it, disable sync while active, provide reset and exit, and verify that the original local/account workspace remains untouched.

### 2. System-message guidance — NEW

Integration's `createSystemMessages` is deliberately separate from ordinary toasts (`src/systemMessages.js:186-203`). It normalizes bounded content and timing (`20-43`), caps visible messages and replaces an item only when a strictly higher-priority message arrives (`53-84`), and suppresses duplicates/dismissed items/cooldown repeats/rate excess/quiet periods (`87-115`). Preferences retain dismissed IDs, last-shown times, recent source events, enabled state and quiet-until state (`122-180`). The controller scopes preferences, renders accessible dismissible cards, schedules expiry, and exposes pause/resume/settings controls (`189-293,319-398,435-502`).

Main's `toast` (`src/main.js:1164-1197`) supports actions, click-to-dismiss and a default timeout, including sticky mode. It does not retain a message identity or dismissal preference, apply cooldown/deduplication, rate-limit repeated guidance, or manage a quiet period. A toast is a transient notification; the integration controller is a small policy-managed guidance surface. This is a genuine capability gap.

**Caveats:** the message module is a controller, not proof that every proposed cross-tool insight has a good trigger or useful copy. Triggers should remain event-driven and sparse. The localStorage preference scope is important: account/workspace switching must not leak dismissals between unrelated workspaces. Do not promote the visual styling as a novelty claim.

**Manual product idea:** introduce a small, non-modal guidance channel for actionable system-level prompts. Give each prompt a stable ID and source; persist dismissal/cooldown; cap visible items and frequency; support a temporary quiet mode; keep ordinary toasts for immediate operation feedback.

### 3. Scheduler suggestion-response history — NEW

The integration event model supports `opened`, `deferred` and `dismissed` responses (`src/tools/taskSuggestionResponseModel.js:1-4`). Normalization validates unique IDs, monotonic timestamps, valid local dates, policy versions, optional durations and valid future deferral dates (`21-95`). The append helper preserves the ordered event sequence (`98-101`). Suppression semantics are explicit: a deferral remains authoritative until its return date; opened/dismissed suggestions cool down for a finite period; newly completed checklist work can make a suggestion eligible again (`112-144`). In `src/db.js`, task normalization carries this history, and `validateTaskSuggestionResponseHistoryTransition` rejects a stale update that removes or rewrites earlier events (`3385-3405,3460-3472)); the task write paths invoke that guard (`3512-3520,3585-3593`).

Main's Tasks tool already supports task editing, subtasks/checklists, effort and time estimates, timer links, and recurring commitments (`src/tools/tasksTool.js`; `tools/tasks.html`; `src/tools/tasksModel.js`). The launchpad also surfaces required work, overdue/upcoming tasks and weak important study material (`src/main.js:2158-2346`). Those are existing task/workflow features, not this missing feedback loop. I found no main equivalent that remembers how the learner responded to a Scheduler Todo suggestion, preserves that history against stale writes, or uses it to govern when the suggestion returns.

**Caveats:** this is response history for Scheduler Todo suggestions, not general task interaction analytics. The model's existence and DB validation are implemented; do not assume all UI response actions are wired correctly without tracing the Scheduler caller end-to-end. History also increases task-record size and requires a retention policy if event counts can grow indefinitely.

**Manual product idea:** treat suggestion responses as a small append-only event history attached to the task or a dedicated suggestion record. Persist the policy/plan context, defer until a chosen date, suppress dismissals only temporarily, and never let ordinary task edits erase the history. Before implementation, verify the Scheduler's response buttons append these events on every path.

## Rejected / non-shortlist observations

| Candidate | Classification | Reason |
|---|---|---|
| Generic onboarding wizard, theme picker, starter tool pins and catalogue | **NEW, but not shortlisted** | Main has no equivalent full first-run wizard, but these are primarily setup/navigation choices. The useful safety/value delta is captured by the isolated sample workspace; the rest is not independently compelling enough for this lane. |
| Quick-win checklist finish suggestions | **UNPROVEN as a general product improvement** | Integration's `recommendTaskChecklistFinishes` (`src/tools/taskEffortPolicy.js:225-309`) only suggests parents with one or two unfinished children when every remaining step has a reliable estimate from at least three comparable completed samples; it optionally filters by available minutes. `renderTaskTriage` in `src/tools/tasksTool.js:~620-710` presents up to two cards with a Review action. Main has richer task editing/checklists and explicit effort/estimate fields, but no directly equivalent sample-calibrated finish shortlist was located. The narrow algorithm is implemented, but the minimum-sample gate means many real tasks will have no suggestion, and no outcome evidence was found showing it improves task completion. Worth revisiting after live usage, not a current endorsed novelty. |
| Micro-session planning | **OUT OF LANE / UNPROVEN HERE** | `src/tools/microSessionPolicy.js` is a learning-session allocation policy, not the same as task quick wins. Its daily study budget, session target, deferred items and recovery breaks belong in the scheduler-mathematics lane; this report does not claim it is a general Tasks feature. |
| Dashboard task/revision summaries and ordinary toasts | **ALREADY IN MAIN** | Main's `renderToday`/`todayBonusMarkup` and `toast` already provide task/revision summaries, overdue/upcoming visibility, weak-important-material prompts and transient actionable notifications. Do not relabel these as new cross-tool UI. |
| Broad cross-tool projections | **UNPROVEN** | The branch contains many projections and scheduler source adapters, but this lane found no independently verified projection with a clear advantage over main beyond the isolated sample and system-message mechanism. Keep the principle that tools are views over shared records; avoid duplicating domain state into a second dashboard. |

## Open questions / next inspection

1. Trace every Scheduler Todo response action to confirm that `opened`, `deferred` and `dismissed` events are appended in the live UI, not merely normalized/validated by the model and DB.
2. Verify whether system-message triggers are scoped to the active workspace/account on every sign-in, sign-out, sample and scratch-preview transition.
3. Observe whether sample workspace reset/exit works with multiple tabs open and after a failed IndexedDB open; the current source handles some failure paths but this lane did not run browser-level interaction tests.
4. Keep the quick-win candidate out of the owner shortlist until real task histories demonstrate sufficient coverage and useful recommendations.
