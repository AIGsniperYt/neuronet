# PR #86 — owner-facing novelty and superiority report

**Status: SYNTHESIS COMPLETE — evidence gates remain for runtime/cloud claims. Owner decision session in progress.** This is an information-only comparison. Nothing from the branch is recommended for code transfer.

## Executive verdict

The corrected six-lane audit plus independent red-team review found **15 narrowly defined positive concepts**: 14 NEW and one SUPERIOR method. They are not evidence that PR #86 is a better overall product. Main remains stronger in several established workflows, and the branch has serious unresolved cloud/migration compatibility and specific regressions.

Live refs checked on 2026-12-29:
- **main:** `bed2c7018a5140d1b5d33d8c926ea1018c556715` (live ref rechecked; unchanged).
- **integration/learning-loop-stack:** latest audit head `60434578e8cf621e4c27f0d0ee5948bf6df1952b`; product source comparison snapshot `882e08759074164ba6197c502939bb0509e16f75`.

## Ranked good-stuff shortlist

Ranking reflects likely value to NeuroNet's stated direction, not code volume or implementation size.

### 1. Historical assessment integrity — NEW, strong (AUDIT FINDING; OWNER REJECTED)

The branch preserves old question content (prompt, mark scheme, marks, parts and criteria), pins each attempt to the exact content version, and records later marking corrections as append-only events. Main currently edits the canonical question record and updates corrected attempts in place; its part-result snapshots do not preserve the complete old question.

**Initial audit rationale:** a past result remains interpretable even after the question or marking is corrected.

**Owner decision (2026-12-29): REJECT; no issue to create.** The user's intended model is that exam questions are immutable and should be entered correctly in the first place. A rare typo correction is a minor app-data tweak, not a justification for permanent question-version histories, correction chains, additional records, and the associated data/maintenance burden. Do not carry this machinery or its data model into main. This is a far-fetched hypothetical, not a present NeuroNet requirement.

### 2. Durable learning evidence and repair sessions — NEW, strong

Two related mechanisms:
- A content-minimised append-only Memory evidence ledger records each grade with before/after state and profile delta, committed atomically with the canonical item/profile update.
- A durable session lifecycle records an immutable plan manifest, first-pass outcomes, pause/resume, finite repair work and future obligations.

Main already has S/D/U item state, confidence/uncertainty and repair routing. It also preserves exam-attempt records, Topic-maintenance events, Error Log entries and time/activity information in their respective workflows. The branch's Memory ledger is a different, more granular append-only record of each Memory grade with before/after SRS state and a learner-profile delta; whether that extra record adds enough value beyond main's existing records is a separate question.

The branch's session-lifecycle model is another distinct idea: persist the *live session itself*—its original queue/manifest, current position, first-pass outcomes, pause/resume state, repair queue and unfinished obligations—so the learner can close/reopen the app and continue the same session. This is not the same as saving each grade or time spent.

**Implementation maturity:** lifecycle functions and storage validators exist, but the lane audit did not establish a complete production UI/controller path that lets a learner close and reopen the app and resume. Treat this as an unproven product workflow, not a delivered feature. Do not treat learner-profile weights as calibrated mastery or replace main's interval policy on this evidence.

### 3. Clock-time scheduling mathematics — NEW, strong primitives

The branch provides weekly availability windows, subtraction of confirmed fixed events, IANA timezone handling for DST gaps/folds, contiguous finite session placement and explicit reasons for deferral. Main's Today planner is date-only: it orders due work but does not allocate clock-time slots.

**Why it matters:** these are the mathematical building blocks for a scheduler that respects fixed school/meeting blocks and only places work where the full session fits.

**Important boundary:** this is **not** the whole-day adaptive scheduler wanted for NeuroNet. Its actual planner is scoped to a selected subject/activity/exam; it does not jointly schedule all lessons, homework, projects, personal work and rest. It also does not automatically split long tasks into focus chunks.

### 4. Saved plan revisions, started-work reservations and source-change prompts — NEW, useful

The branch stores plan revisions/diffs, reserves started or paused sessions during replanning, fingerprints source categories and prompts the user when inputs changed. Main recomputes its date-only queue without equivalent plan-revision/reservation history.

**Why it matters:** replanning should not silently discard work already underway, and the user should be able to understand why a plan changed.

**Boundary:** still learning-scope, not a global daily plan. The source fingerprints are compact change detectors, not cryptographic privacy/security controls.

### 5. First-class assessment calendar records — NEW, useful

The branch has a date-only assessment entity with subject, status, explicit Topic links and provenance, plus a Scheduler save caller. Main has task/commitment deadlines and Topic-linked questions, but no canonical assessment record.

**Why it matters:** an assessment becomes a durable object that can connect dates, Topics and later evidence, rather than being inferred from scattered deadlines.

**Caveat:** provenance fields do not independently prove a source is official; the producer must genuinely verify it.

### 6. Isolated sample and scratch workspaces — one SUPERIOR, one NEW

The seeded sample workspace is **SUPERIOR** to main's current demo import: it uses a separate database, disables sync, and can be reset/exited without modifying the active workspace. Main imports demo data into the active DB and warns it may overwrite user data.

A separate disposable scratch DB is **NEW** relative to main's account-scoped databases.

**Why it matters:** safe experimentation and onboarding should not risk the learner's real records.

**Caveat:** multi-tab transitions, blocked IndexedDB deletion and orphan cleanup still need runtime verification.

### 7. Persistent system-message guidance — NEW

A guidance channel separate from ordinary toasts: stable message IDs, persistent dismissals, cooldowns, deduplication, rate limits, quiet mode, priority admission and workspace-scoped preferences. Main has actionable transient toasts but no equivalent lifecycle.

**Why it matters:** NeuroNet can surface useful prompts without repeatedly nagging the learner.

**Caveat:** the message mechanism is implemented; the quality and usefulness of every trigger is not proven. Keep it sparse, event-driven and scoped to the active workspace.

### 8. Task-suggestion response history — NEW

The branch records opened/deferred/dismissed Scheduler Todo suggestions with plan/policy context and re-eligibility rules; DB validation prevents stale task writes from erasing prior response events. Main has rich Tasks and launchpad suggestions, but no equivalent response-history contract.

**Why it matters:** the scheduler can learn whether a suggestion was postponed, ignored or acted on without treating ordinary task edits as the same thing.

**Caveat:** this is suggestion feedback, not general task analytics. Keep event growth bounded.

### 9. Native Qt file-backed Markdown Journal — NEW, with security caveats

The branch connects a compiled Qt filesystem bridge to the Journal UI so desktop entries can be ordinary Markdown files under a selected folder. Main already has the Qt host, but its Journal is multi-entry IndexedDB and has no equivalent filesystem bridge.

**Why it matters:** user-owned Markdown files are portable, inspectable and usable outside NeuroNet.

**Caveats:** canonical-path checks and QSaveFile atomic replacement are useful, but validation and later pathname operations leave TOCTOU race windows. No adversarial bridge tests were found. The branch's browser fallback is a single 100 KB scratchpad and does not surface/migrate existing IndexedDB Journal records; that fallback is a regression, not part of the positive finding.

### 10. Hierarchical question-duration estimation — SUPERIOR, narrow

The branch estimates question duration using median/quartiles and shrinks sparse exact-question samples toward related-question, subject and global priors, separating answer and review dwell. Main uses a simple mean for exam attempt timing, although it already uses median/MAD for Memory-card ETA.

**Why it matters:** better timing estimates could improve finite placement when enough reliable samples exist.

**Caveat:** this is a narrow estimator, not a novel robust-statistics method; it depends on valid active-answer timing instrumentation and has no demonstrated outcome calibration.

### 11. Content-redacted source watermarks — NEW, narrow

Per-source projected metadata fingerprints are persisted and compared by Scheduler to identify which inputs changed and explain replanning. Main has DB change events and sync cursors, but not this source-specific fingerprint workflow.

**Why it matters:** the Scheduler can detect stale inputs without needing to open and compare full content.

**Caveat:** FNV-1a is non-cryptographic, IDs/metadata still contribute to fingerprints, and a denylist is not a security boundary. This is a change detector, not a privacy guarantee.

## Where main is already better

Do not let the new findings obscure the established main product:

- **Topics and maintenance:** main already attributes Memory, completed Tasks, custom tests and exam attempts to Topics.
- **Custom tests:** main already has new, weakness, coverage, mixed and selected modes.
- **Error Log:** main has the manual error-classification workflow; the branch's presence of learning evidence does not replace it.
- **Tasks and commitments:** main has richer task/checklist editing, estimates, recurring commitments and due-date planning.
- **Cross-tool links:** main already has Mindmap associations and Timer-task association.
- **Memory:** main has S/D/U state, confidence/uncertainty and repair routing; the branch's new value is durable evidence/session history, not the basic concepts.
- **Persistence:** main already has atomic record+outbox mutation, conflict-preserving reconciliation, staged snapshot validation, replacement checkpoints and guarded undo.
- **Journal in browser:** main's multi-entry IndexedDB Journal has search, grouping and entry-level operations. The branch's browser fallback is a single scratchpad and leaves old Journal rows unsurfaced.
- **Desktop distribution:** main already has the Qt host/auth bridge and signed desktop distribution pipeline. A filesystem bridge does not make the branch's release pipeline superior.

## Rejected or uncertain claims

- **Not new:** atomic outbox, conflict preservation, staged snapshots, replacement undo, account isolation, Topics, custom-test modes, question bank, attempt history, part-result snapshots, confidence/repair state, median/MAD as a general technique, Qt host/WebChannel, ordinary toasts and broad task summaries.
- **Not proven superior:** learner-profile mastery scores, adaptive SRS interval changes, exponential-survival retention prediction, quick-win task suggestions, general micro-session recovery and broad source-adapter architecture.
- **Incorrect lane claim corrected by red-team:** marking revisions are not missing from the frontend sync allowlist; they are stored in `examQuestionAttempts`, which is allowlisted. Backend support remains unresolved.
- **Material compatibility risk:** frontend additions do not prove deployed Worker support. Main's documented Worker contract explicitly excludes `learnerProfiles` and `learningEvidence`; the branch does not establish backend support for its new assessment/question/session/scheduler collections. Schema/export versions differ, and populated-main migration/multi-device restore remain unproven.
- **Security overclaim rejected:** the Qt filesystem bridge is not yet demonstrated race-safe against symlink/path replacement.
- **Scope overclaim rejected:** the branch Scheduler is not the desired whole-day adaptive planner.

## Audit coverage and limitations

Six technical lane reports were completed: assessment history, learning evidence, scheduler mathematics, persistence/sync, desktop Journal, and onboarding/UI. The independent red-team was relaunched and replaced its premature report; the current review reads all six lane reports and directly checks both refs. It corrected the Scheduler session-wiring and marking-revision-store mistakes.

The audit is source-based. It does not claim fresh end-to-end browser/Qt tests, adversarial filesystem tests, production Worker compatibility, prospective learning outcomes or safe populated-database migration. Those are explicit evidence gaps, not silently assumed successes.

**Bottom line:** PR #86 contains worthwhile ideas, especially assessment history, durable learning evidence/repair, clock-time scheduling primitives, safe isolated workspaces and native Markdown Journal storage. But main is still the stronger foundation. Treat this report as a set of design discoveries for independent manual decisions—not as a reason to move branch code into main.


## Owner case study — the actual scheduling problem (2026-12-29)

This is the owner's lived example and should guide the scheduler's product direction more than the branch's elaborate planner architecture.

### What happens

The owner often keeps the day's intentions in their head. That creates two problems:

1. **Cognitive burden:** holding tasks, priorities, durations and competing intentions in memory is overwhelming.
2. **Pretend productivity:** the owner can spend the primary usable time on a genuinely productive but secondary activity (for example, developing NeuroNet), while the important primary work (studying, large holiday homework and question packs) gets silently squeezed out. The secondary activity is not worthless; it is simply consuming time that should have been protected for the primary responsibility. The owner finishes having made visible progress, but not on the work that mattered most that day.

This is not ordinary laziness or a need for a system to control every minute. It is a prioritisation failure made easy by invisible time allocation: the preferred task expands into the time that was meant for something else.

### Real-day complication

Some activities are not neatly represented by formal calendar events. Showering is often an afternoon activity with flexible timing. Eating also happens around the afternoon, but its timing is not fully under the student's control because the owner's mother decides when the meal happens. The day therefore contains:
- fixed commitments;
- important but movable obligations;
- flexible personal/offline activities;
- interruptions or changes the learner cannot fully control.

The scheduler must not pretend every activity has a precise, user-controlled time. It should let users represent meaningful constraints without demanding a complete timetable.

### The simpler product direction

Start incrementally. The likely high-value foundation is:

- Let a Todo carry a **desired time block / duration** (for example, “study Biology for about an hour”), rather than only a due date.
- Let the learner **pin what they want to get done today**. The system may recommend candidates, but the learner remains in control.
- Process today's Todos into **real clock-time slots**, making the intended allocation visible at a glance.
- Give each task a fair, focused, uninterrupted slot. During that slot, the expectation is one task only—no competing task or multitasking.
- Make it acceptable for a slot to be missed occasionally. Prefer sticking to the plan, but support honest rescheduling rather than a punitive controller or a brittle schedule.
- Keep flexible activities and uncertain offline events representable without forcing them into false precision.
- Make the primary-versus-secondary allocation visible, so enjoyable secondary work cannot quietly consume the time reserved for higher-priority study.

The core value is not sophisticated optimisation. It is externalising the plan, protecting dedicated attention, and helping the learner actually do what they intended.

### Design principle

**A scheduler should organise and protect the learner's intentions, not govern the learner.** Avoid a patriarchal all-day controller, elaborate policy machinery and overengineering. The owner's estimate is that most of the value may come from a small amount of functionality: visible daily intentions, Todo time blocks, learner-pinned priorities, straightforward slotting and focused execution.

This is an owner case study and a strong direction for the next scheduler discussion, **not yet a fully specified implementation contract or approval to create an issue**.

### Timezone scope

Timezone/DST correctness is acceptable conventional engineering if handled with minimal complexity. For the expected student use case, the operating system's local timezone should normally be sufficient; do not build elaborate timezone configuration or let timezone support become a source of architectural bloat.



## Bounded owner decision session

Purpose: distil the genuinely useful scheduler/product ideas from PR #86 and the owner's case study into a short, coherent feature direction/roadmap for later manual implementation. This is design synthesis, not branch-code transfer. Do not create one issue per observation; create or update implementation issues only after the design is coherent and the owner wants actionable work tracked. The later issue-triage pass will cut existing issue length and overhead.

### Table of contents and decision queue

The queue is finite: **0 remaining decisions**. All ten bounded owner decisions are closed. Each item is discussed once, receives an explicit owner decision (accept / defer / reject / combine / revise), and is recorded here before moving on.

1. [x] **Core scheduling direction / owner case study** — visible daily intentions, Todo time blocks, learner-pinned priorities, optional recommendations, focused single-task slots, flexible real-life interruptions, forgiving rescheduling, and prevention of “pretend productivity”. Captured as the guiding case study; not yet an implementation issue.
2. [x] **Overruns / started-work protection — SIMPLIFY; NO RESERVATION MACHINERY.** Notify the learner when a slot overruns or is missed. The system may offer a lightweight suggested adjustment, but should not deeply orchestrate the day. Preserve the generic task-time blocks and let the learner check them off when finished, regardless of how long completion actually takes. On busy days, optional slots can be compressed to make room for primary responsibilities. Do not reserve started work, create elaborate plan revisions or silently reshuffle the day.
3. [x] **Source-change prompts — NARROWED.** User-entered tasks/commitments should simply appear in the Today schedule as updated time blocks/checklist items; do not notify users that they just added something themselves. A lightweight advisory is acceptable only when a meaningful change materially affects the day's existing plan, inviting the learner to decide what to do. No automatic complex replanning or routine alerts.
4. [x] **First-class assessment calendar records — REJECTED.** Real-world exams/mocks can be represented by existing Tasks or Commitments; a separate Assessment entity has no sufficiently compelling user benefit to justify another object type.
5. [x] **Onboarding and tool discoverability — REFINED; PR #86 workspace mechanisms NOT ACCEPTED as-is.** Direction: combine lightweight guided first interactions with independent exploration; use contextual guidance when users first encounter an important tool, when a powerful feature is otherwise hidden, or when useful relationships between tools are not obvious. Keep the sidebar clean with Essential / Balanced / Everything tool-visibility presets; presets only control pinning/visibility, never delete or disable tools. Provide an All tools catalogue/search in Launchpad, not as another sidebar item. A dedicated destructive scratch workspace is not justified yet; safe sample-data exploration/reset may be useful, but the exact onboarding experience needs separate design rather than adopting PR #86's workspace machinery.
6. [x] **Persistent system guidance — REJECTED AS A SEPARATE SYSTEM; GUIDED DISCOVERY COVERS THE VALUE.** Retain contextual suggestions for hard-to-find features only within Decision 5's guided-discovery direction. Do not build PR #86's separate persistent messaging channel, dismissal/cooldown/rate-limit machinery or duplicate notification layer.
7. [x] **Todo suggestion-response history — DEFERRED FOR LATER AUDIT; NOT AN IMPLEMENTATION PRIORITY.** Track in issue #100. Revisit after the Scheduler exists and actual repeated-suggestion problems can be observed. Prefer leaving Tasks open and visible in the schedule; if suppression proves necessary, investigate once-per-day or lightweight local state before considering durable per-task response events. Do not copy PR #86's full history/policy machinery by default.
8. [x] **Native filesystem-backed desktop Journal — ACCEPTED as an active feature; tracked in existing issue #85.** The desktop app should intelligently handle Markdown and local filesystem material, not merely store Journal entries inside IndexedDB. The broader direction includes larger local collections such as images and organised article repositories. Preserve browser Journal behaviour and implement the native filesystem boundary independently with lossless format handling, explicit repository selection, safe writes/conflict recovery and no cloud upload of journal bodies or paths. PR #86 is evidence/provenance only; no code transfer.
9. [x] **Question-duration estimation — REJECTED; replace prediction with a simple marks-based target and Timer integration.** A question's mark value sets its expected time budget (e.g. 4 marks → aim for 4 minutes). When the learner starts a question, NeuroNet should be able to start the Timer with that target. Do not estimate duration from historical attempts, build statistical models, or store prediction data. Actual performance matters; the target is a straightforward standard, not a prediction.
10. [x] **Content-redacted source watermarks — REJECTED; recompute from current data on relevant events.** Do not persist per-source fingerprints or build a watermark/change-history subsystem. When relevant data changes, simply rerun the scheduling logic against the current state. The owner considers computation cheap enough that this is preferable to extra storage and machinery.

The list above contains **0 remaining decisions**; the core direction is the recorded foundation, not a pending PR #86 feature vote. Items 2–10 are bounded to the concepts raised by the audit. Related items may be combined or rejected; no new branches of discussion should be added unless the owner explicitly identifies a missing requirement.

### Recording rule

After each owner decision, update this section and the relevant summary before asking the next question. Do not ask the owner to repeat decisions. Do not create issues for rejected/deferred ideas. At the end, produce a concise scheduler feature roadmap and a separate concise list of other accepted PR #86 ideas. Only then begin issue triage if the owner chooses.

## Owner handoff progress

- [x] Slice 1 — Historical assessment versioning: **REJECTED**. Questions are immutable by design; rare typo corrections do not justify version-history machinery or permanent extra data. No GitHub issue.
- [x] Slice 2 — Durable session continuation: **ACCEPTED for later work**; tracked in existing issue #25 (no duplicate). Owner explicitly distinguishes this from grade/time history already stored by main. The issue comment records the exact desired restart behaviour and the PR #86 audit decision.
- [x] Slice 2 — Granular Memory evidence ledger: **DEFERRED**. The owner sees no clear user benefit in another append-only per-grade record of before/after SRS state and learner-profile deltas. Do not treat it as an accepted requirement; reconsider only if a concrete need emerges.
- [ ] Remaining concepts — proceed from largest architectural decisions to smaller bounded ideas, one owner-facing slice at a time.
- Branch-retention rule: **do not delete or discard any audit/source branch until the owner explicitly authorises it after the complete audit is triaged and the PR is confirmed exhausted of value.**
- Owner clarification: main already saves grades and time/activity records; these must not be conflated with active-session recovery. The owner accepted exact in-progress session continuation and asked that the decision/context be recorded on existing issue #25. The separate granular evidence ledger is deferred as currently unhelpful bookkeeping.

**Issue convention:** only concepts the owner marks for later consideration become GitHub issues. Apply a dedicated `extracted-from-pr-86` label to every such issue so they can be audited together. Rejected concepts do not become issues. No code is transferred from this branch.


### Owner decision record — Decision 2 (2026-12-29)

**Decision: SIMPLIFY / REJECT the branch's started-work reservation and plan-revision machinery.** The scheduler should notify the learner when a time block overruns or is missed. It may offer a lightweight logical recommendation, but this must not become deep orchestration. Keep generic task-time blocks; the learner checks each off when the task is actually finished, even if it takes longer than allocated. On busy days, optional slots can be compressed to make room for primary responsibilities. Do not preserve active work through a special reservation system, silently reshuffle the day, or build elaborate replanning policy. The owner expects students generally to have more than three hours available and can make up time by adjusting optional blocks. No issue created: this is a simplifying product decision, not a new feature request.


### Owner decision record — Decision 3 (2026-12-29)

**Decision: ACCEPT only a narrow, user-controlled form of change awareness.** Tasks and commitments are normally entered deliberately by the learner; when one is added or edited, the Today schedule should naturally reflect it as another relevant time block/checklist item. Do not send redundant notifications announcing the user's own action. If a change genuinely and materially affects the existing plan, a brief advisory may explain that the day is affected and let the learner decide what to do. This is uncommon and should not justify complex change-detection infrastructure, automatic replanning algorithms, or routine alerts. No standalone issue created.


### Owner decision record — Decision 4 (2026-12-29)

**Decision: REJECT first-class Assessment objects for now.** The proposal concerned real-world school exams/mocks recorded in NeuroNet, not in-app examinations. The owner sees no substantial benefit over representing these with existing Tasks or Commitments. Do not add a separate Assessment entity or create an issue; revisit only if a concrete assessment-specific workflow later cannot be represented cleanly with existing objects.


### Owner decision record — Decision 5 (2026-12-29)

**Decision: CLOSE THIS AUDIT SLICE AS REFINED DESIGN DIRECTION; do not accept PR #86's sample/scratch workspace implementation as a feature requirement.** The owner wants onboarding to combine independent, intuitive exploration with lightweight guidance through early interactions. Contextual guidance is especially appropriate when a user first encounters an important tool, a powerful feature is otherwise difficult to discover, or a useful relationship between tools is not obvious; the owner explicitly liked this as good game design. Keep the sidebar clean through Essential, Balanced and Everything presets that control which tools are pinned/visible, without deleting or disabling functionality. Put an All tools catalogue/search in Launchpad rather than cluttering the sidebar. A destructive scratch workspace appears overengineered for the ordinary user; a safe sample-data exploration/reset experience may still have value, but needs deliberate UX brainstorming and is not approved merely because PR #86 implements isolated workspaces. No issue created at this stage; this is a product-design direction, not a settled implementation ticket.


### Owner decision record — Decision 6 (2026-12-29)

**Decision: REJECT PR #86's persistent system-guidance infrastructure as a separate feature.** The useful user-facing idea—contextually suggesting hard-to-discover tools, capabilities or relationships—is already covered by Decision 5's guided-discovery design. Do not duplicate it with a second notification/advice system or add persistent message IDs, dismissal history, cooldowns, rate limits and quiet-mode machinery solely for this purpose. Keep contextual discovery within the onboarding/tool-discovery experience; reject the separate engineering cost. No GitHub issue created.



### Owner decision record — Decision 7 (2026-12-29)

**Decision: DEFER lightweight Scheduler suggestion-response memory for later audit; not an implementation priority.** The owner sees possible value but considers PR #86's append-only response history potentially overengineered. Users can return to Tasks and find work themselves; they do not need notifications merely because they are busy or already working. Keeping tasks open and visible in the schedule may be sufficient. If repeated suggestions become a demonstrated annoyance, investigate a once-per-day suppression or minimal local-storage mechanism first. Revisit whether a deliberate defer-until date is useful; do not assume opened/dismissed event histories, policy snapshots, checklist snapshots or append-only transition guards are necessary. Tracked in new issue #100 as a design/audit question, not an implementation commitment.

### Separate future guidance idea — behaviour-aware procrastination support

The owner also raised a distinct possible system-message use case: if NeuroNet can reliably infer from the learner's activity that they are repeatedly creating/planning many Tasks without actually starting or completing them, it might gently point out the pattern and suggest a small concrete starting action—or simply make the time spent planning visible. This is **not** acceptance of PR #86's persistent messaging engine and must not be conflated with Decision 6's rejected duplicate guidance infrastructure. Treat it as a future product-design requirement to examine for usefulness, accuracy, tone and false positives; avoid judgemental or intrusive messaging. The owner suspects related visibility may already exist and wants that checked before designing anything new.



### Owner decision record — Decision 8 (2026-12-29)

**Decision: ACCEPT native filesystem-backed desktop Journal as an active feature for the next few updates.** This is an established owner requirement, not a speculative convenience or merely a request to open Markdown files in another editor. The desktop app should intelligently handle Markdown and local filesystem material, using its native capabilities. The broader intended direction includes larger local content collections such as images and substantial, organised repositories of articles and other material on the computer. Existing issue #85 already tracks the native Journal repository and related desktop/offline work; the owner decision and expanded intent were added there in a comment (2026-12-29). Preserve browser Journal behaviour. Inspect and support the user's actual Markdown structure, use lossless mapping, explicit repository selection, safe writes and external-edit/conflict recovery, and keep journal bodies/paths out of cloud transport. Implement independently; PR #86 is source material only and its Qt bridge is not automatically approved as safe. No duplicate issue created.



### Owner decision record — Decision 9 (2026-12-29)

**Decision: REJECT PR #86's question-duration estimation system.** The owner does not want NeuroNet predicting how long a learner will take to answer questions. The practical requirement is much simpler: use the question's mark value as its expected time budget (for example, a four-mark question gets a four-minute target) and integrate this with the existing Timer tool so starting a question can start a timer with that target. The learner should aim to meet the standard; actual performance is what matters. Do not build historical duration estimators, median/quartile hierarchies, fallback priors, prediction calibration or extra prediction storage. The useful direction is marks-based timing plus Timer integration, not PR #86's estimation machinery. This is a design direction, not yet a separate implementation issue.


### Owner decision record — Decision 10 (2026-12-29)

**Decision: REJECT persistent content-redacted source watermarks.** The Scheduler should use the current underlying data and rerun its scheduling logic when relevant events change that data. The owner considers computation effectively cheap for this workload, making recomputation simpler than persisting per-source fingerprints and maintaining a separate change-detection subsystem. Do not add watermark storage or associated machinery. Prefer event-triggered recomputation over stale-input bookkeeping.
