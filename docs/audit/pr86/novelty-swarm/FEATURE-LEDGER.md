# Feature ledger — strict main-vs-slop comparison

**Purpose:** authoritative, deduplicated register of genuinely new or demonstrably superior ideas. Information extraction only; no code transfer or implementation backlog.

**Live refs checked:** main `bed2c7018a5140d1b5b33d8c926ea1018c556715` (rechecked live); slop branch latest corrected audit head `60434578e8cf621e4c27f0d0ee5948bf6df1952b`. Product source snapshot used by the lane audits: `882e08759074164ba6197c502939bb0509e16f75`.

## Classification key
- **NEW:** absent from main, supported by direct two-sided source evidence.
- **SUPERIOR:** equivalent exists in main, but the branch shows a concrete behavioural advantage.
- **ALREADY IN MAIN:** duplicate; exclude from positive shortlist.
- **REGRESSION/TRADE-OFF:** branch loses or weakens existing main value.
- **UNPROVEN:** code exists but benefit, completeness, integration or safety is not established.

## Endorsed candidates

| Candidate | Final | Evidence / boundary | Lane |
|---|---|---|---|
| Immutable question-content versions, version-pinned attempts and append-only marking corrections | **NEW** | Branch preserves prior prompt/mark scheme/marks/parts/criteria; attempts identify the exact version; corrections append events rather than overwriting. Main question records are mutable and corrections update attempts in place. Historical rendering/export coverage is not fully verified. | Assessment |
| First-class date-only assessment records linked to Topics | **NEW** | Branch has an assessment entity, status, date, subject, explicit Topic IDs and a Scheduler save caller. Main has deadlines/Commitments and Topic-linked questions, not an equivalent canonical assessment record. "Official" provenance is only as trustworthy as the producer's verification. | Assessment |
| Content-redacted append-only Memory evidence ledger | **NEW** | Per-grade evidence captures before/after state and profile delta; canonical item/profile/evidence persistence is one transaction, and grading waits for persistence. Main stores current S/D/U state and Topic maintenance evidence, not this immutable per-grade ledger. Local behaviour is real; cloud support is not established. | Learning |
| Durable learning-session lifecycle and finite repair sweep | **NEW** | Immutable session manifest, pause/resume, first-pass outcomes, repair queue and future obligations are wired through Scheduler create/save/reload/start/grade paths. Main Memory has a repair queue but no comparable durable session-level lifecycle. Browser/Qt restart acceptance remains unverified. | Learning |
| Weekly availability windows, fixed-event subtraction and IANA/DST resolution | **NEW** | Branch implements weekly windows, hard-event subtraction, nonexistent-time rejection and explicit repeated-time disambiguation. Main planner is date-only and has no clock-time slot model. Same-day scope and timezone edge cases remain limitations. | Scheduler |
| Contiguous finite session placement with explicit deferral | **NEW** | Branch only places a session if its full duration fits and records why work was not placed. Main orders due work but does not allocate clock-time slots. It does not yet decompose long tasks into focus chunks. | Scheduler |
| Learning-scoped workload envelope | **NEW** | Separates essential floor, recommended target, hard availability and stretch. Main has required/bonus daily queue and overload warning. Inputs remain subject/activity-scoped, not the user's intended whole-day workload across school, projects, homework and rest. | Scheduler |
| Saved plan revisions, diffs, started-work reservations and source-change prompts | **NEW** | Branch saves horizon revisions, reserves active/paused/completed sessions, compares source fingerprints and prompts re-planning. Main recomputes a date-only queue without equivalent revision/reservation history. Scope remains selected subject/activity/exam, not whole day. | Scheduler |
| Hierarchical robust question-duration estimate | **SUPERIOR (narrow)** | Branch estimates question duration from median/quartiles and shrinks sparse question data toward related/subject/global priors, separating answer and review dwell. Main has simple mean attempt timing and median/MAD for Memory ETA, so robust statistics themselves are not new. Requires trustworthy timing instrumentation. | Scheduler |
| Content-redacted Scheduler source watermarks | **NEW** | Per-source projected metadata fingerprints are persisted and compared by the Scheduler to identify changed inputs and explain replanning. Main has DB change events/sync cursors, not equivalent source-specific redacted fingerprints. FNV-1a is non-cryptographic; the projection is not a security/privacy boundary. | Persistence |
| Disposable scratch workspace | **NEW** | Separate scratch DB with reset and sync exclusion; main has account DB partitions but no equivalent blank disposable workspace. Multi-tab deletion/orphan cleanup need runtime verification. | Persistence |
| Isolated seeded sample workspace | **SUPERIOR** | Branch seeds a separate sample DB, disables sync, and resets/exits without altering the active workspace. Main demo import writes into the active DB and warns it may overwrite user data. | Onboarding |
| Persistent, bounded system-message guidance | **NEW** | Stable IDs, persisted dismissals, cooldowns, deduplication, rate limits, quiet mode, priority admission and scoped preferences. Main has transient actionable toasts only. Message triggers must remain sparse and workspace-scoped. | Onboarding |
| Append-only Scheduler Todo suggestion-response history | **NEW** | Opened/deferred/dismissed events preserve policy/plan context and govern re-eligibility; DB transition validation prevents stale edits erasing history. Main has rich Tasks and launchpad suggestions, but no equivalent response-event contract. | Onboarding |
| Native Qt file-backed Markdown Journal | **NEW** | Compiled Qt bridge is called by Journal UI to read/create/edit/move/rename/delete Markdown files under a selected folder. Main Qt host exists, but main Journal is IndexedDB multi-entry and has no filesystem bridge. Path checks have TOCTOU gaps; browser fallback regresses. | Desktop |

## Rejected, duplicate or uncertain

| Candidate / claim | Final | Reason |
|---|---|---|
| Atomic record + outbox mutation; conflict-preserving reconciliation; staged snapshots; replacement checkpoint/undo | **ALREADY IN MAIN** | Main already implements these transaction and conflict semantics. |
| General account/workspace isolation | **ALREADY IN MAIN** | Main has account-scoped databases. Only disposable scratch/sample environments are additional. |
| Topics, Topic maintenance, custom-test modes, question bank, attempt history, part-result snapshots | **ALREADY IN MAIN** | Existing main functionality; do not credit the branch. |
| Confidence/uncertainty and Memory repair routing | **ALREADY IN MAIN** | Main item state already carries confidence/phase and unstable-card repair behaviour. Durable session lifecycle is the actual delta. |
| Learner profile as calibrated mastery model; adaptive interval replacement | **UNPROVEN / reject superiority** | Hand-set weights are not calibration and no outcome evidence shows better learning than main's S/D/U policy. |
| Exponential-survival retention predictor | **UNPROVEN** | Constant-hazard model and synthetic benchmark; no prospective validation and no live interval effect. |
| General median/MAD estimator | **ALREADY IN MAIN** | Main Memory ETA already uses median and MAD. |
| Whole-day adaptive Scheduler claim | **REJECT — scope mismatch** | Branch requires a selected subject/activity/exam scope and does not jointly plan school events, all tasks/projects/homework and rest. |
| General micro-session recovery/break superiority | **UNPROVEN** | Timer already supports focus/break; learning-scoped integration is not evidence of adaptive whole-day rest planning. |
| Read-only source adapters as standalone feature | **UNPROVEN** | Wired projection boundary, but no independent user benefit beyond the accepted Scheduler mechanisms. |
| Broad cross-tool projections | **UNPROVEN** | Too broad; concrete watermark and Scheduler behaviours are separately captured. |
| Quick-win checklist finish suggestions | **UNPROVEN** | Strict sample threshold and no observed completion benefit. |
| Fully secure Qt filesystem bridge | **UNPROVEN / overclaimed** | Canonical path checks and QSaveFile exist, but pathname check/use leaves TOCTOU windows; no adversarial tests. |
| Full browser Journal parity / IndexedDB Journal migration | **REGRESSION** | Branch browser fallback is one 100 KB scratchpad; existing multi-entry Journal records are not surfaced/migrated by the branch UI. |
| Cloud-ready new branch collections / safe populated-main migration | **UNPROVEN; material compatibility risk** | Frontend schema/allowlist additions do not prove deployed Worker support. Main's documented Worker contract excludes learnerProfiles/learningEvidence; assessment/question-history collections also need backend verification. Schema/export versions differ. |
| Marking revisions absent from frontend allowlist | **REJECT — incorrect claim** | Revisions are stored as a model type in `examQuestionAttempts`, which is in the branch frontend allowlist. Backend support remains a separate question. |
| Generic onboarding wizard, theme picker, tool pins/catalogue | **Not shortlisted** | Setup/navigation novelty without sufficient independent product value. |

## Main-side strengths that must remain visible

Main already has Topics and maintenance attribution across Memory/Tasks/exams/custom tests; custom-test modes (`new`, `weakness`, `coverage`, `mixed`, `selected`); manual Error Log; rich Tasks and Commitments; Mindmap cross-tool links; Timer-task association; date-only Today planning; Memory S/D/U and repair routing; median/MAD Memory ETA; account-scoped DBs; atomic outbox/conflict/snapshot/undo semantics; multi-entry IndexedDB Journal; Qt host/auth bridge; actionable toasts; and signed desktop distribution.

The branch narrows or regresses some of these, especially browser Journal, and its new data collections carry unresolved migration/cloud compatibility. A positive novelty finding is not a verdict that the branch is globally better.

## Remaining evidence gates (not reasons to erase the findings)

1. Verify full question-version rendering through import, backup, restore and remote-update paths.
2. Verify Worker support for all new assessment/question/session/scheduler collections and populated-main migration.
3. Test saved learning sessions and reservations across browser reload and Qt restart.
4. Test DST gaps/folds and configured Scheduler timezone vs device-local grouping.
5. Exercise filesystem bridge against symlink swaps, parent replacement, interrupted writes, concurrent root changes and traversal variants.
6. Test scratch/sample workspace transitions with multiple tabs and failed IndexedDB deletion.
7. Review watermark projection whenever source schemas gain fields; never treat its hash as cryptographic privacy.
8. Gather real outcome data before promoting retention probabilities, profile scores or quick-win suggestions.

**Conclusion:** the six lanes and corrected independent red-team now support a substantial, bounded novelty shortlist. The strongest concepts are historical assessment integrity, durable learning evidence/session lifecycle, clock-time scheduling primitives, isolated workspaces, persistent guidance and native Markdown Journal storage. These are information for manual product decisions only; no code transfer is endorsed.
