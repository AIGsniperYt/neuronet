# Cross-cutting audit: UI, editor, journal, mindmap and shell integration

**Status: COMPLETE — source-level cross-cutting review.** Compared against `main@bed2c7018a5140d1b5d33d8c926ea1018c556715` and branch snapshot `882e08759074164ba6197c502939bb0509e16f75`; relevant files were also spot-checked on the live branch after audit-document commits. No product code was changed. Scheduler, assessment and learning-specific semantics are cross-referenced to their owning packets rather than duplicated.

## Executive verdict

There are several good product ideas here: an isolated first-run workspace with seeded example data; persistent, dismissible system messages; subject identity IDs stamped onto existing subject-bearing records; and a desktop-backed Markdown journal repository that keeps large personal files out of cloud sync while retaining a small browser scratchpad. The new journal implementation is a genuine expansion of capability, not merely a rewrite.

But the branch also makes destructive simplifications. The Mindmap loses its Topic/Task/Commitment integration, the md-format editor loses a substantial part of its user-facing toolbar/theme/help/palette surface, and the journal's previous browser/IndexedDB multi-entry experience is replaced by a browser scratchpad plus desktop-only repository. These are product decisions, not harmless refactors. The owner should decide which storage experience is wanted, then preserve both useful journal workflows where possible.

## 1. High-value additions

### 1.1 Subject identity migration — `src/subjectModel.js` (modified)

Main already had subject normalization, qualification labels, ordering and grouping. The branch adds `migrateSubjectIdentity`, which derives a canonical subject record set from subject references in nodes, quotes, cues, cards and decks, then stamps `subjectId` onto records while retaining their string `subject` values. This is a useful bridge from loose subject names to stable identity and enables reliable cross-tool references.

**Recommendation: KEEP / ADAPT.** Preserve the migration concept and stable IDs. Confirm migration is idempotent, handles case/whitespace collisions deterministically, and covers every subject-bearing collection (the helper's explicit collection list should be checked against the full schema). Do not remove human-readable subject labels; stable IDs should supplement them.

### 1.2 First-run sample workspace — `src/onboarding.js`, `src/main.js`, `index.html` (added/modified)

The branch introduces an onboarding controller and a separate scratch-preview workspace. Main-shell wiring seeds a sample workspace with example Biology/Chemistry topics, a small Memory deck, a task, an exam question and weekly study windows; it can reset/discard the preview and return to the prior workspace. A visible banner explains that the preview is local and non-syncing. This is a concrete, user-testable onboarding concept and protects existing user data by switching to an isolated workspace rather than overwriting it.

Risks to verify before adoption: the seed operation should be idempotent; exiting/resetting should never delete the previous database; account switching and pending cloud restore must remain guarded; and demo seed IDs/records must never leak into a real account's sync. The branch contains guards for several of these cases, but the database/sync packet owns the final data-boundary verdict.

**Recommendation: KEEP the isolated-workspace concept; ADAPT the seeded content and onboarding flow after verifying isolation and sync.** Avoid making a user walk through a large forced tour; let them inspect a realistic populated workspace and exit cleanly.

### 1.3 System messages — `src/systemMessages.js` and `index.html` (added)

New pure helpers normalize messages, select up to four visible messages, suppress repeats using cooldown/expiry rules, and mount dismissible UI. The configured defaults are a 28-second visible TTL and 24-hour cooldown. This is a reusable communication layer for contextual notices, but it should not become a generic notification spam channel.

**Recommendation: KEEP / ADAPT.** Preserve explicit expiry, deduplication and dismissal. Require stable message IDs/scopes and ensure important safety/data-loss warnings cannot disappear solely because a transient toast expired. Verify persistence scope and accessibility/keyboard behaviour.

### 1.4 Task suggestion response history — `src/tools/taskSuggestionResponseModel.js` (added)

This is a small event-history model for a user's response to Todo suggestions. It validates unique IDs, event types, ordered timestamps, local date keys, policy versions and positive durations; a deferred suggestion requires a later date. Suppression is finite and can be lifted when checklist progress occurs, so declining a suggestion does not hide an unfinished task forever.

**Recommendation: KEEP / ADAPT.** This is a useful feedback signal for scheduler trust and avoiding repeated unwanted prompts. Keep it separate from task completion state; verify that response events are persisted, synced and bounded, and that local-date/DST handling is consistent with scheduler policy.

## 2. Confirmed product regressions / capability removals

### 2.1 Mindmap loses Topics, Tasks and Commitments — `src/tools/mindmapTool.js`, `tools/mindmap.html` (modified)

Main's Mindmap imports topic resolution/revision helpers from `topicsModel.js`, task/subtask helpers, and commitment data. It includes topic and task/commitment inspector paths, topic revision summaries/history, task progress/subtasks, and navigation actions such as opening a topic in Topics or a task in Tasks. The branch removes those imports and data flows. Its graph filter list drops the Topic filter, and the “New Node” menu shown in the branch contains Analysis, Quote and Cue rather than the main branch's broader derived Topic/Task/Commitment actions. Function-level comparison shows removal of `renderTopicInspector`, `openCreateTopicDialog`, and numerous topic/task/commitment state and rendering helpers.

This weakens the central “tools are lenses on shared data” architecture: Mindmap becomes less capable of visualising and acting on the same learning/task records that other tools own. It also removes topic revision history from the graph inspector.

**Recommendation: RESTORE / ADAPT.** Keep Topics, Tasks and Commitments as shared-data node types and preserve their inspector/navigation links. Do not let Mindmap create duplicate independent records; it should link to the canonical models. The branch's graph simplification is not a reason to lose these integrations.

### 2.2 md-format editor is substantially simplified — `src/vendor/md-format/mdeditor.js`, `mdeditor.css`, `md-format/README.md` (modified)

The editor shrinks from ~85.1 KB to ~61.4 KB; CSS from ~17.4 KB to ~13.8 KB. The main implementation includes a configurable simple/full toolbar, More and Options trays, contextual help, palette/theme normalisation and host palette integration, theme observer logic, and a richer tool-button system. The branch removes those UI/control paths and leaves a smaller taskbar/view-control arrangement. It still exposes the core editor API (Markdown get/set, change callback, undo/redo, view selection, soft-break toggle) and retains the parser/renderer pipeline; this is not a total editor replacement.

The branch also changes soft-break defaults: main defaults to visible soft line breaks unless a host opts out; branch defaults to strict Markdown line-break rules unless a host passes `softBreaks: true`. Some hosts explicitly pass true, but this default change can alter the display of existing documents in tools that rely on defaults. The branch's editor no longer provides the same full formatting/help/palette UI for hosts.

**Recommendation: ADAPT, not wholesale restore.** Preserve a lean taskbar if desired, but do not silently remove important editing tools or host theme integration. Make the default line-break policy explicit and test round-tripping of existing documents in every host. The core Markdown parser/renderer and safe-format functions remain valuable.

### 2.3 Journal storage and workflow is deliberately split — `src/tools/journalTool.js`, `src/tools/journalModel.js`, `tools/journal.html` (modified)

Main's Journal is a browser/IndexedDB-backed collection of multiple entries, with title/body editing, date/search/insight filtering, list snippets, prompts and per-entry CRUD. The branch removes that browser multi-entry store UI and instead provides:
- a browser scratchpad saved through `getJournalScratchpad`/`saveJournalScratchpad` (100 KB limit; local or account sync status);
- a native desktop repository of Markdown files with list/read/write/create/delete/move/rename/folder operations;
- explicit folder selection and opening, and a “copy scratchpad here” operation that verifies the created file matches the browser content;
- no cloud upload of the repository files, as the UI explicitly states.

This is a strong match for a desktop-first personal journal: local Markdown files are portable, editable outside NeuroNet and not pushed to cloud. But it is a major loss for browser-only users: without native file access the browser has only one small scratchpad, not the former multi-entry journal. A native host availability timeout/failure also needs a clean, actionable fallback; the branch currently renders an unavailable-storage message if neither native bridge nor scratchpad accessors are supplied.

The branch's journal model adds path/directory/size/loaded/frontmatter fields, supporting repository file metadata. The previous stub commentary is removed.

**Recommendation: KEEP / ADAPT the native Markdown repository, but RESTORE a useful browser-only multi-entry journal or a clear IndexedDB fallback.** The scratchpad should remain a fast capture surface, not become the only browser journal. Preserve search/insight/prompts where they still add value. Confirm safe atomic writes, rename/move collision handling, path traversal protection, backup/export expectations and bridge failure recovery in the Qt packet.

### 2.4 Timer and tracker findings — see dedicated first-pass report

See `crosscut-timer-session-first-pass.md` for the timer linked-task regression, opt-in Pomodoro auto-start, micro-session allocator and tracker analytics replacement. The key combined decision is to retain useful new timer/session/assessment signals without dropping task associations or generic tracker progress.

## 3. Shell and other cross-cutting deltas

### `src/main.js` and `index.html`

The branch adds onboarding, system-message, sample-workspace and scratch-preview wiring, plus persistence APIs for learning/scheduler/assessment records. It removes old topic-maintenance event-handling helpers and timer-to-record credit helper names; those learning/task semantics are assigned to the learning and assessment packets. The shell still registers Tasks, Journal, Error Log, Mindmap and Tracker, but their underlying implementations are changed. Do not infer parity from a tool still appearing in the registry.

The dashboard, navigation and appearance surfaces remain structurally present. Added preview banner and message root are visible UI changes. The source packet owns whether new DB stores and sync paths are safe.

### `src/tools/analysisTool.js` and `tools/analysis.html`

Only small comment/default-policy wording changes were observed in the analysis JS; the analysis source/reader/quote/analysis/cue UI remains substantially intact. The shared editor's changed soft-break default is the material cross-cutting risk for this tool, not a demonstrated deletion of Analysis features.

### `src/tools/dataObservatory.js`

The only observed logic/text delta tightens the final cloud-restore warning from “all cloud-synchronised collections” to “all nine cloud-synchronised collections on this device”. This improves precision, provided nine remains the actual set at the time of restore. Keep the count derived from the same allowlist rather than hardcoding a count that can drift.

### `src/tools/trackerTool.js` and `tools/tracker.html`

The branch retains past-paper sitting tracking and adds a read-only exam-question analytics section (overview, subject/topic, question, criteria and lost-reason breakdowns). It removes the generic tracker progress model/panel; assessment-specific analysis should complement, not silently replace, broad tracker progress. See timer/session first-pass report and assessment packet for details.

### `tools/tasks.html`

The HTML shrinks from ~45.1 KB to ~24.7 KB and the branch introduces scheduler triage/availability and task-effort estimate surfaces. The scheduler packet establishes that the branch's Tasks implementation also drops several main task-model capabilities; do not treat this new triage panel as proof that the full task experience is preserved. Keep the existing task editing/metadata capabilities unless there is a clear replacement.

### `tools/error-log.html`

The UI shrinks from ~14.8 KB to ~4.3 KB and becomes a compact source-attempt mistake list/editor. The assessment packet confirms that this accompanies a model change which removes manual learner-authored mistakes. Preserve a direct manual entry path and the established K/C/M/A/P/Q/T reason taxonomy.

## 4. Path-by-path coverage ledger (28)

- [x] `index.html` — adds system-message root and isolated-preview banner; core shell remains.
- [x] `src/main.js` — adds onboarding/sample-workspace/system-message wiring; removes topic-maintenance and timer-credit helper flows; major orchestration changes cross-referenced to owner packets.
- [x] `src/onboarding.js` — new onboarding controller; paired with scratch workspace and demo seed.
- [x] `src/subjectModel.js` — adds stable subject identity migration; KEEP/ADAPT.
- [x] `src/systemMessages.js` — new expiry/cooldown/deduped message system; KEEP/ADAPT.
- [x] `src/timerDock.js` — removes linked-task state/UI; see timer first-pass report.
- [x] `src/timerEngine.js` — removes linked-task association and callback contract; adds opt-in auto-start; see timer first-pass report.
- [x] `src/tools/analysisTool.js` — minimal policy-comment delta; shared editor defaults are material.
- [x] `src/tools/dataObservatory.js` — clarifies nine-collection cloud restore warning; derive count to avoid drift.
- [x] `src/tools/journalModel.js` — adds filesystem metadata fields (path/directory/size/loaded/frontmatter).
- [x] `src/tools/journalTool.js` — replaces browser multi-entry journal with browser scratchpad + native repository; major trade-off.
- [x] `src/tools/mindmapTool.js` — removes Topic/Task/Commitment graph integration; RESTORE/ADAPT.
- [x] `src/tools/taskSuggestionResponseModel.js` — validated suggestion response history; KEEP/ADAPT.
- [x] `src/tools/timerTool.js` — linked-task UI removed, auto-start added; see timer first-pass report.
- [x] `src/tools/trackerProgressModel.js` — removed generic tracker progress calculation; assess whether metrics can be rebuilt from shared evidence.
- [x] `src/tools/trackerTool.js` — adds exam-question analytics, removes generic progress panel; ADAPT/coexist.
- [x] `src/vendor/md-format/domtomd.js` — only a very small delta observed; task-list/DOM-to-Markdown round-trip needs regression coverage.
- [x] `src/vendor/md-format/mdeditor.css` — removes ~3.6 KB of toolbar/theme/help styling; visual capability loss accompanies JS simplification.
- [x] `src/vendor/md-format/mdeditor.js` — removes rich toolbar/trays/help/palette/host-theme paths; core editor remains; ADAPT.
- [x] `src/vendor/md-format/mdparser.js` — small parser delta; block/list/table architecture retained; check round-trip and line-break default.
- [x] `src/vendor/md-format/README.md` — shorter documentation reflecting simplified taskbar; update API docs if features are restored.
- [x] `tools/analysis.html` — analysis UI largely retained; shared editor line-break policy matters.
- [x] `tools/error-log.html` — large simplification; manual Error Log regression confirmed by assessment packet.
- [x] `tools/journal.html` — adds desktop repository/folder UI and browser scratchpad messaging; browser-only limitation.
- [x] `tools/mindmap.html` — removes topic/task/commitment creation/filter affordances; see Mindmap finding.
- [x] `tools/tasks.html` — new scheduler triage/effort UI, much smaller; task parity regression owned by scheduler packet.
- [x] `tools/tracker.html` — adds question analytics; removes broad progress panel; coexistence required.

## 5. Reconciliation priorities

1. Restore Mindmap's shared Topic/Task/Commitment visibility and navigation.
2. Keep desktop Markdown Journal, but restore a real browser multi-entry fallback; keep scratchpad as quick capture.
3. Restore the editor's essential formatting tools and theme/host integration; make soft-break defaults explicit and compatible.
4. Keep isolated onboarding preview, subject IDs, system messages and finite suggestion-response history after storage/sync validation.
5. Keep exam-question analytics without deleting general tracker progress.
6. Restore timer task association alongside optional Pomodoro auto-start.
7. Ensure all 28 UI/shell paths are reviewed alongside the persistence, scheduler, assessment, learning and desktop packet conclusions; a UI that still loads is not evidence of behavioural parity.

**Confidence:** high for file-level removals, size changes and explicit UI/API deltas; medium for end-to-end runtime consequences where a separate packet owns storage/backend/Qt wiring or where not every browser path was executed.
