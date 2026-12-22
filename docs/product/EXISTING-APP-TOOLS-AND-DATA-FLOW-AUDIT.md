# Existing NeuroNet app: tool inventory, data ownership and current behaviour

**Audit snapshot:** 22 December 2026  
**Purpose:** reverse-engineered map of the app and existing documentation, to help the owner understand what already exists before deciding what to retain, simplify or rebuild.

This records observed code and documentation. It does not certify that every feature is bug-free, complete, released or deployed. Product requirements, implemented behaviour and proposed future behaviour are deliberately separated.

---

# 1. Repository and pull-request boundaries

## PR #24 — frontend release candidate

- URL: https://github.com/AIGsniperYt/neuronet/pull/24
- Base: `main` at `4fdaccb0d757ee211da763cb3e33dea3d310c6a9`
- Head: `test/memory-policy-regression-baseline` at `094214941db94d7a61c83104617d78cf279b15f0`
- State: open, draft, unmerged.
- Changed paths: **162**.
- Diff summary: **+48,973 / -557**.
- Changed-file categories: 56 `src/` files, 78 `tests/` files, 16 documentation files, 6 tool UI files, 2 workflows and 4 other files.

The six changed tool interfaces are:
- `tools/memory.html`
- `tools/exam.html`
- `tools/scheduler.html`
- `tools/tasks.html`
- `tools/tracker.html`
- `tools/error-log.html` (new dedicated interface)

Only Error Log's HTML page is newly added among those six paths; the other five are modified existing interfaces. The PR introduces/extends a substantial integrated workflow, not merely six independent new tools.

## PR #88 — scheduler redesign / audit branch

- URL: https://github.com/AIGsniperYt/neuronet/pull/88
- Base: `audit/release-86-complete-file-inventory` at `ee8ba592ce7be97c1d8c2ad4bea30167f0e9ac76`
- Head: `design/scheduler-from-first-principles` at `eba6200e6d382d655843a8efad8d7d9219e01a40`
- State: open, draft, unmerged.
- Changed paths: **67**.
- Diff summary: **+11,964 / -74**.
- Changed-file categories: 22 `src/` files, 25 `tests/` files, 17 docs, 1 tool UI file and 2 workflows.

**Important branch warning:** PR #88 does not target `main` or PR #24; it targets the audit branch above. GitHub's comparison of PR #24's head with PR #88's head reports a diverged history (1,755 ahead and 2 behind). Do not treat PR #88 as a clean small patch stacked directly on PR #24. Reconcile the actual refs before transplanting any code.

**Approval-description mismatch:** PR #88's description says design/test-only and says production implementation is not authorised. Its actual changed-file list includes 22 `src/` files and one production tool UI file. The description therefore does not accurately describe the current branch diff. The branch includes production changes, regardless of the older wording.

---

# 2. The app's tool catalogue

The `toolDefinitions` and `tools` registries in `src/main.js` expose twelve tool entries. Each tool has an HTML surface and an initializer. The shell fetches the tool HTML, injects it into the active tool container, and calls the registered initializer with the current subject/session context and only the database functions that tool needs.

| Tool | Main responsibility | Important boundaries |
|---|---|---|
| **Analysis** | Create and edit structured analysis notes connected to source material, quotes and cues. | Owns analysis content and its links; not the Scheduler's universal knowledge model. |
| **Memory** | Create decks/cards, review due material, record recall grades and update Memory scheduling state. Also supports review of linked quote/analysis material and different learning routes. | Owns Memory review state and source-native retrieval evidence. |
| **Mindmap** | View and connect analysis, quote and cue material. | Generic manual links are untyped associations, not directed prerequisites. |
| **Tracker** | Track past-paper sittings/results and display exam-question practice analytics. | Question analytics are read-only projections; the older past-paper/grade-boundary workflow remains a separate Tracker responsibility. |
| **Scraper** | Retrieve/import grade-boundary data from exam-board spreadsheet sources. | Not a Scheduler or learning-evidence source. |
| **Tasks** | Manage one-off tasks and recurring commitments; support checklists, completion and work-time capture. | Task and recurring-commitment records are separate stores, even though the UI presents them together. |
| **Exam Questions** | Capture and manage canonical questions, parts, mark schemes, practice attempts, marking and attempt history. | Owns question content versions and attempt evidence. |
| **Scheduler** | Select finite Memory/Exam learning work, add Topic revision, build sessions, place eligible sessions in declared availability, save revisions and run/replan sessions. | It is not yet the whole-life allocator described in the new requirements baseline. |
| **Timer** | Stopwatch, countdown and focus/Pomodoro timing; dockable over the rest of the app. | Completed Timer history is device-local aggregate context, not reliable task-level effort evidence. |
| **Journal** | Create and manage personal journal entries. | At this snapshot journal records use IndexedDB; the native repository-backed Markdown direction is a separate platform decision. |
| **Error Log** | Review and edit mistakes originating from Memory and Exam Question practice. | A record of learner-classified mistakes, not an automatically diagnosed source of truth about ability. |
| **Cloud Sync** | Inspect sync state, pending operations and conflicts. | Observability/control surface for sync, not a learning tool. |

There is **no separate Topics tool page** in this registry. Canonical Topics are managed through the Scheduler/subject workflows and connected to Memory and Exam Questions.

---

# 3. Tool behaviour and cross-tool data flows

## 3.1 Memory

Main implementation:
- `src/tools/memoryTool.js`
- `src/tools/memoryPolicy.js`
- `src/tools/memoryCandidatePolicy.js`
- `src/learningEvidence.js`
- Memory/card/deck persistence functions in `src/db.js`

The interface supports deck selection and creation, card creation/editing, quick add, bulk Anki import/export, card review, heaps/manual queues, linked context, inspect/edit modes, statistics and review routes.

When a reviewable item is graded, Memory:
1. Requires the answer to have been revealed.
2. records the attempt ID/time and response/dwell timing;
3. calculates the next Memory state using the existing Memory policy and learner profile;
4. creates a source-native Memory evidence event with the grade, timing, before/after state and context;
5. persists the updated source record, evidence and learner profile through the Memory persistence path;
6. updates the in-session queue and can emit a study-complete event.

The grades used by the current workflow are `easy`, `kinda` and `didnt_know`. They are Memory-specific outcomes; they are not converted into exam marks.

Memory mistakes can be optionally recorded in Error Log with learner-selected K/C/M/A/P/Q/T categories and explanatory text. Memory cards can have canonical Topic associations. The captured Topic IDs are copied into the review evidence snapshot, so later card edits do not rewrite the historical context of an earlier attempt.

Important boundary: direct Topic associations currently cover Memory cards. Quotes and Analysis records do not have the same Topic association workflow in this release candidate.

## 3.2 Exam Questions

Main implementation:
- `tools/exam.html`
- `src/tools/examQuestionTool.js`
- `src/tools/examQuestionModel.js`
- `src/tools/examQuestionEvidence.js`
- `src/tools/examQuestionSelectionPolicy.js`

The question bank stores prompt and original mark-scheme text, total marks, question parts, optional structured criteria, subject/qualification/exam-board context, Topic associations, specification references and paper provenance.

Question content is versioned. Editing assessment content creates a new content version; an attempt records the exact version it used.

An attempt can preserve:
- attempt mode and prior exposure;
- confidence;
- active answering time and marking dwell separately;
- optional planned duration;
- overall awarded/available marks and marking status/source;
- per-part marks and learner-selected lost-mark reasons;
- optional criterion outcomes;
- response text and review notes;
- the question's Topic/context and provenance snapshot.

Structured criteria are optional learner-authored annotations. Original mark-scheme text remains authoritative and visible. NeuroNet does not parse the scheme into an automatic scoring engine or infer criterion outcomes. Overall marks remain learner-entered.

A later correction to an overall mark is a separate append-only marking-revision event. It does not rewrite the original attempt or create another practice attempt.

The tool can build a scoped question-practice queue and a mixed Memory/Exam session preview. The Scheduler can open the exact selected question using the session context.

## 3.3 Topics and revision evidence

Main implementation:
- `src/tools/topicModel.js`
- `src/tools/topicRevisionPolicy.js`
- `src/tools/topicEvidencePolicy.js`
- Topic persistence functions in `src/db.js`
- Scheduler Topic panel and revision workflow in `src/tools/schedulerTool.js`

A Topic is a stable record owned by a subject. It has a title, optional description, learner priority, weak-area flag, active/archived status and order.

A learner can record that they revised a Topic. The event records timestamp and self-reported provenance. This confirms activity, not successful recall or mastery.

Memory cards and Exam Questions (including question parts) can link directly to canonical Topics. Memory and Exam evidence retain Topic association snapshots. Topic evidence summaries keep these source types distinct rather than producing one universal mastery score.

The current product architecture is Topic-first. The old standalone Learning Targets model and typed prerequisite experiment have been retired from the current release candidate. Do not recreate those stores, sync collections, APIs or UI as a second curricular hierarchy. Generic Mindmap links are not prerequisites.

## 3.4 Tasks and recurring commitments

Main implementation:
- `tools/tasks.html`
- `src/tools/tasksTool.js`
- `src/tools/tasksModel.js`
- `src/tools/taskChecklistModel.js`
- `src/tools/taskEffortPolicy.js`
- `src/tools/commitmentsModel.js`

A one-off task can have a title, due date, learner-declared importance and subject. Recurring commitments have their own recurrence rules and per-date completion/skipped state. They are separate canonical records.

Tasks can contain checklist items. The learner can start timing a checklist item, stop it, then confirm or adjust the recorded duration. Interrupted work is represented separately from confirmed effort. The effort policy can use confirmed comparable intervals to estimate remaining checklist work.

The Tasks page also has a small triage surface that can suggest one- or two-step checklist finishes when a learner supplies an available-minute window and the effort estimate is sufficiently reliable. The UI does not shorten estimates to force a fit.

The Scheduler reads open Tasks and recurring Commitment occurrences as date-level signals. It does not currently turn ordinary Todo tasks or commitments into timed Scheduler sessions or hard clock-time blocks. Some high-importance due/overdue tasks and due-today commitments can affect the essential workload floor while remaining unestimated. A separate optional Task-finish suggestion lane can use residual workload; it does not automatically complete the task.

## 3.5 Scheduler

Main implementation:
- `tools/scheduler.html`
- `src/tools/schedulerTool.js`
- `src/tools/mixedLearningSessionPolicy.js`
- `src/tools/memoryCandidatePolicy.js`
- `src/tools/examQuestionSelectionPolicy.js`
- `src/tools/microSessionPolicy.js`
- `src/tools/dailyWorkloadEnvelopePolicy.js`
- `src/tools/schedulerAvailabilityPolicy.js`
- `src/tools/schedulerSessionPlacementPolicy.js`
- `src/tools/schedulerHorizonPlanningPolicy.js`
- `src/tools/learningSessionLifecycle.js`
- source adapter, reservation, revision, watermark and replan policies.

### What the current plan actually does

The learner selects one subject and an activity mode: Memory-only, Exam-only or mixed. Exam scope can include Topic IDs, specification references and a paper ID. The planning form accepts today's available study minutes, a soft session target, optional stretch work, readiness and optional recovery-break settings.

The controller loads due Memory Cards and Analysis items, Exam Questions and attempts, Memory evidence, Topics and Topic revision events, assessments, Tasks, Commitments, learner profile, Timer history, availability, prior Learning Sessions and saved plan revisions.

The mixed planner:
1. builds Memory candidates using Memory's existing priority policy;
2. builds scoped Exam Question candidates;
3. normalises priorities within each activity so unrelated raw score scales are not directly compared;
4. applies explicit fixed preferences for Exam work and carried-forward future obligations;
5. applies diminishing-return Topic coverage balancing to discretionary Memory/Exam candidates;
6. classifies essential versus discretionary work;
7. calculates a daily workload target from reported/historically observed study capacity, readiness and useful demand;
8. packs finite candidates into micro-sessions and returns breaks, deferred items and unestimated items.

**Topic revision is not part of that shared Memory/Exam ranking.** It is recommended and allocated afterwards from the remaining workload budget. The current Topic stage uses a default 15-minute session target per Topic, subject to remaining budget. It is not a joint optimiser across all learning activity types.

### What affects time and what does not

- Memory and Exam candidates can be estimated, ranked and placed as finite learning sessions.
- Topic revision can become a Learning Session, but requires a declared permitted clock-time window for placement.
- Todo task and recurring Commitment signals can affect the essential workload floor; they are not themselves timed learning sessions.
- Optional Task-finish suggestions are a separate lane, not part of the Learning Session manifest.
- Timer history is secondary context only. It is not reliable per-task duration evidence and does not directly alter candidate priority or placement.
- Generic Mindmap associations are untyped context, not prerequisite gates.

### Availability and placement

The learner can declare recurring weekly availability windows and confirmed fixed events in an IANA time zone. Confirmed fixed events are subtracted from permitted windows. The availability logic handles daylight-saving gaps/repeated times conservatively.

The placement policy places whole sessions into actual permitted intervals; it does not split sessions or invent time. Without declared clock-time availability, Memory/Exam work can remain explicitly unslotted using the reported study-minute budget, while Topic sessions remain unscheduled until a real window exists.

The rolling horizon builds the next seven days using each date's own availability and workload calculation. It is a horizon of learning-session plans, not a complete day/week arrangement of every life activity.

### Persistence, execution and replanning

A plan revision is saved as an immutable manifest with its subject/scope, selected/deferred/unestimated work, placements, policy versions, source summaries and watermarks. Each executable session is saved as a Learning Session referencing source items and decision inputs rather than copying the Card answers or question prompts.

A session can be started, paused, resumed and stopped. First-pass outcomes are recorded only after matching source evidence exists for the Learning Session and item. A finite repair sweep can follow. Unresolved work can become a future obligation; successful repair means resolved for now, not mastered.

Meaningful source changes can make the saved plan stale. The UI explains the reason and asks the learner to explicitly rebuild; prior revisions remain unchanged.

### The current product boundary

The current Scheduler is a **subject-scoped learning-session planner with availability-aware placement and replanning**. It is not yet the whole-life Scheduler in the requirements baseline.

It does not currently arrange one complete programme containing all homework, chores, projects, meals, sleep, protected rest, movable free periods, transitions and discretionary time. It does not allocate ordinary Todo work and learning work through one shared timed-work ledger. It does not jointly optimise Topics, Memory, Exam Questions and all non-learning obligations. A study-minute target is not the same thing as the four-hour elapsed work-and-rest programme described in the requirements baseline.

## 3.6 Tracker

Main implementation:
- `src/tools/trackerTool.js`
- `src/tools/examQuestionTrackerAnalytics.js`
- `docs/TRACKER-EXAM-QUESTION-ANALYTICS.md`

Tracker retains the older past-paper sitting and grade-boundary workflow, including subject/exam-board/course metadata, paper sittings, recorded results, grade-boundary displays, customisation, linking to official course data and JSON import/export.

It also reads canonical Exam Question records, attempts and marking revisions to produce read-only analytics:
- unique active-question coverage;
- distinct attempt count;
- first, latest and best comparable attempt;
- corrected-attempt counts;
- awarded/available marks across attempts;
- mean active answering time;
- subject and Topic aggregates;
- learner-selected lost-mark reason summaries.

Unknown marks and missing timing remain unknown; repeated attempts do not inflate unique-question coverage. Multi-Topic question views overlap and must not be summed to reconstruct subject coverage. Tracker analytics do not mutate source records.

## 3.7 Error Log

Main implementation:
- `tools/error-log.html`
- `src/tools/errorLogTool.js`
- `src/tools/errorLogModel.js`

Error Log is a chronological, filterable list of mistake entries from Memory and Exam Questions. It can filter by subject, Topic, category and source. The learner can edit category, description and notes, open the original source item/attempt, or delete an entry.

The taxonomy is learner-selected. The app must not treat a category as an automatically diagnosed cognitive cause.

## 3.8 Timer, Journal, Analysis, Mindmap, Scraper and Cloud Sync

These remain separate specialist tools. Their existence does not imply they are already fully integrated into the Scheduler's timed allocation.

- Timer history is device-local and aggregated by local date (focus count and total focus duration); completed records are not reliably linked to a task or learning item.
- Journal currently uses the app's local database helper path.
- Analysis owns source-linked notes/analysis records.
- Mindmap owns visual associations between learning records; generic links are untyped.
- Scraper retrieves grade-boundary information.
- Cloud Sync exposes the local outbox, remote state and conflict workflows.

---

# 4. Data ownership and persistence

## Local database

At PR #24 head:
- IndexedDB database version: **33** (`src/db.js`).
- JSON backup schema version: **20** (`src/schema.js`).
- Account workspaces use account-specific local database names.
- The onboarding sample workspace is isolated from the ordinary account/local workspace.
- The database module owns canonical read/write APIs, validation, migrations, change events and sync-outbox creation.

The major domain records include subjects, Topics and revision events, Memory Cards/decks/heaps, analysis/quote/cue records, Tasks and Commitments, learner profiles and Memory evidence, Exam Questions and attempts, Learning Sessions, Scheduler plan revisions, assessments and Error Log entries. Timer history is outside these canonical IndexedDB records.

## Cloud sync

The PR #24 head's `SYNC_COLLECTIONS` set contains 19 synced collections:

`nodes`, `quotes`, `cues`, `cards`, `heaps`, `decks`, `subjects`, `topics`, `topicRevisionEvents`, `tasks`, `commitments`, `learnerProfiles`, `learningEvidence`, `examQuestions`, `examQuestionAttempts`, `learningSessions`, `schedulerPlanRevisions`, `assessments`, `errorLogEntries`.

Local mutations to synced collections queue outbox operations. Sync pulls remote changes and pushes local changes under account/session checks and conflict handling. Activity-event counters and Timer history are not in that synced collection list.

The paired backend PR #10 is a separate repository/release gate. PR #24's description explicitly says no live Worker round-trip, deployment or cross-device cloud continuity is being claimed.

---

# 5. Existing documentation: what to read and what not to trust blindly

## Current / useful product and implementation references in PR #24

- `docs/product/LEARNER_REVISION_AND_AMBIENT_PLANNING_REQUIREMENTS.md` — current Topic-first product requirements and an implementation-status section. It explicitly distinguishes reported revision activity, learner judgement and observed evidence. It records the Topic association gap for quotes/analyses.
- `docs/product/SCHEDULER_CONTROL_ROOM_UX_DELIVERY.md` — what the Scheduler landing/control-room UI changed and what it deliberately did not implement.
- `docs/product/SCHEDULER_SESSION_QUOTA_AND_DECISION_MODEL.md` — desired prepared/claimable session pool and daily/weekly participation model. Its own status says this is product direction, not an implemented quota engine.
- `docs/EXAM-QUESTION-MARK-SCHEME-CRITERIA.md` — structured criteria, attempt outcomes and append-only marking correction rules.
- `docs/TRACKER-EXAM-QUESTION-ANALYTICS.md` — exact analytics definitions and non-inferences.
- `docs/STUDY-SIGNALS.md` — the existing Memory/graph `toStudyItem` read model. It explicitly says this is not a shared model for Exam Questions.
- `docs/DEVELOPMENT-OPERATING-AGREEMENT.md` — scope control, implementation ownership, proportionate testing, PR discipline and reporting rules.
- `docs/product/UX_ONBOARDING_SYSTEM_MESSAGES_AND_LOOPS.md` — onboarding and contextual guidance product direction.

## Historical, draft or potentially stale references

- `docs/LEARNING-ALLOCATION-ARCHITECTURE.md` — large historical exploration. Its opening correction says the standalone Learning Target entity and prerequisite subsystems were retired; canonical Topics are the current curricular structure. Do not revive the historical Learning Target graph.
- `docs/TYPED-LEARNING-PREREQUISITES.md` — historical experiment; not current Topic architecture.
- `docs/SCHEDULER-ROLLING-HORIZON-DESIGN.md` — a working proposal containing useful source-contract discoveries and dated implementation checkpoints. It is not a clean current specification; check current source and the algorithm map.
- `docs/ADAPTIVE-LEARNING-IMPLEMENTATION-HANDOFF.md` and `docs/IMPLEMENTATION-HANDOFF-2026-12-17-PR67.md` — dated handoffs with branch heads and historical statuses. Do not rely on their old heads or workflow results as current.
- `docs/TEMP-ADAPTIVE-LEARNING-IMPLEMENTATION-ROADMAP.md`, `docs/RESET-CHECKPOINT-2026-12-17.md` and `docs/RETENTION-PREDICTOR-BENCHMARK.md` — retain only the specific historical decisions/evidence that remain relevant; do not treat them as the active implementation plan.

## Existing deep audit and algorithm map in PR #88

- `docs/release-86-audit.md` — approximately 255 KB. It contains a large file-by-file release audit, dependency/call-graph investigations, Scheduler findings, cleanup decisions and exact-head verification history. Its own status is **IN PROGRESS** and its target is a PR #86 integration-branch snapshot, not the PR #24 head. It is valuable source material but not a completed, current, concise app manual.
- `docs/scheduler-algorithm-map.md` — approximately 114 KB. This is the most useful source-traced explanation of the current Scheduler: candidate construction, ranking, workload envelope, Topic residual allocation, availability, placement, revisions, watermarks, session lifecycle and current limitations. It explicitly says the implementation is not the proposed whole-life allocator.
- `docs/scheduler-redesign/00-13-*.md` — design and handoff material for the proposed whole-life Scheduler. In particular, documents 09–12 explain the intended design and document 12 is the execution handoff. They describe the target, not proof that the target is implemented.
- `docs/phase-2-local-agent-handoff.md` and `docs/phase-2-repair-plan.md` — historical repair-campaign handoffs.

The existence of a detailed document does not make its claims current. Check its status line, target branch/head, date and whether it describes current code or a proposal.

---

# 6. Specific PR #88 code findings relevant to a rebuild

1. PR #88 changes production source files despite its PR description claiming design/test-only scope.
2. It adds `src/tools/objectiveEvidencePolicy.js` and `src/tools/objectiveActionPolicy.js`. These define source-evidence projection and objective-based action generation. In the primary runtime files inspected at the PR #88 head (`src/main.js`, `schedulerTool.js`, `memoryTool.js`, `examQuestionTool.js`, `mixedLearningSessionPolicy.js` and `topicSessionPlanningPolicy.js`), I found no imports/calls wiring those policies into the app's live workflow. Treat them as disconnected groundwork unless a wider caller audit proves otherwise; their existence and passing isolated tests do not mean the user-facing Scheduler uses them.
3. PR #88 changes the Scheduler placement module to add a Scheduler-owned timeline assembled from learning-session placements, recovery breaks, fixed events and unallocated portions of declared availability. It does not model user-protected rest, meals, movable free periods, chores, personal projects or timed Todo work. It is a learning-plan timeline, not yet a whole-life timeline.
4. PR #88's current Scheduler controller is larger than the PR #24 version. The key files are substantial: at PR #24 head, `db.js` is 7,429 lines, `memoryTool.js` 7,134, `main.js` 4,196 and `schedulerTool.js` 4,132. These are existing-file sizes, not counts of lines added by PR #24. The PR diff also includes extensive tests and documentation; its +48,973 figure is not all production code.

---

# 7. What exists versus what the new Scheduler baseline asks to build

| Capability | Current evidence | Status against the new baseline |
|---|---|---|
| Canonical subjects and Topics | Subject-owned Topic records, revision events, priority/weakness, Topic links on Cards and Exam Questions/parts | Exists, with known association gaps |
| Memory retrieval | Source-native Memory state, grades, evidence and due-card candidate generation | Exists |
| Exam Question practice | Versioned questions, parts, marks, attempts, criteria and corrections | Exists |
| Error Log | Learner-editable Memory/Exam mistake records | Exists |
| Todo and recurring commitments | Canonical task/recurrence records, checklist timing and completion | Exists |
| Mixed Memory/Exam planning | Shared candidate ranking and finite micro-session construction | Exists |
| Topic revision planning | Recommendations and finite sessions after Memory/Exam allocation | Exists, but not jointly optimised |
| Availability-aware placement | Weekly windows, confirmed fixed events, time zones, whole-session placement | Exists for learning sessions |
| Seven-day horizon | Per-date learning-session planning and placement | Exists, but not a whole-life horizon |
| Session lifecycle | Start/pause/resume/stop, first pass, repair and future obligations | Exists |
| Immutable plan revisions and source-triggered replan | Revision manifests, reservations, source watermarks, explicit rebuild | Exists |
| Timed Todo allocation | Essential workload signals and separate optional finish suggestions | Not implemented as shared timed allocation |
| One shared allocator across all work | No; current candidate ranking is Memory/Exam, with Topics residual and Todos/Commitments as separate signals | Not implemented |
| Whole-day work/rest programme | No complete model of meals, protected rest, movable free periods, personal activities and transitions | Not implemented |
| Four-hour elapsed work-and-rest envelope | Current controls/workload are study-time budgeting, not the complete programme | Not implemented |
| Objective-action learning campaign | New policy files exist on PR #88 but are not wired into the primary runtime path inspected | Not demonstrated end to end |
| User-correctable whole-life timeline | Current Scheduler supports learning-plan controls, availability and sessions, not the full target timeline | Not implemented |

---

# 8. Rebuild implications

This audit is not a recommendation to delete everything or to copy the current architecture.

It establishes the starting facts:

- The app already has real specialist tools and canonical data ownership. Preserve useful workflows and data contracts rather than recreating them blindly.
- The current Scheduler is a substantial subject-scoped learning-session system. Its availability, session lifecycle, revision history and source-triggered replanning are existing capabilities worth evaluating individually.
- The current Scheduler does **not** satisfy the new whole-life allocation requirement. The missing capability is not another layer of documentation; it is the actual unified timed allocator and its user-facing workflow.
- The current code contains large controllers and policy modules. Before porting a module, establish whether it is called by the runtime, which behaviour depends on it, and whether a simpler implementation can preserve that behaviour.
- The old Learning Target/prerequisite experiment is retired. The current curricular structure is Topics.
- The objective-policy additions in PR #88 should not be assumed to be integrated simply because files and tests exist.
- The PR #88 branch is not a clean continuation of PR #24. Any reconstruction should select one explicit baseline and port only reviewed capabilities.

**The purpose of this map is to make the existing product legible enough to rebuild selectively. It is not an instruction to reproduce the existing codebase.**
