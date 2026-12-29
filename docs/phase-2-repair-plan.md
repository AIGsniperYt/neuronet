# Phase 2 — Repair execution

**Status:** implementation and automated verification complete for the agreed repair queue; local visual/interaction review is the remaining handoff task. This is not release approval.

**PR:** #86  
**Branch:** integration/learning-loop-stack  
**Verified head:** 6ff3b7e370960daf3bfdb9706e2aa2828cfbf022  
**PR state:** open, unmerged. Do not merge, deploy, tag or release without explicit user authorisation.

## Mission

Phase 1 assembled a large learning-loop implementation. Phase 2 is the bounded repair campaign: correct the specific learner-facing defects reported by the user, remove directly related duplication/friction, and challenge tests that encode the wrong behaviour.

The user's observed behaviour and intended product semantics are the acceptance authority. Passing tests are evidence for tested scenarios, not proof that a feature is correct.

## Scope freeze

This repair queue is limited to:

1. First-use onboarding and tool discovery.
2. Deliberate starter-tool recommendations without feature gates.
3. Compact Memory / Exam Question error classification.
4. Scheduler cold-start curriculum, Topic scheduling and calendar-first experience.
5. Moving the scratch/Playground entry point deeper while preserving isolation.

The wider PR file-by-file audit and release audit are assigned to another agent. Do not duplicate or resume that audit here. Do not expand scope into unrelated features, journal integrations, new capture workflows, decorative dashboards, full-specification curricula or speculative architecture work.

## Working rules

- One bounded issue at a time: reproduce, trace, define intended behaviour, make the smallest coherent repair, add a regression test, verify and close.
- Trace data and state transitions, not just UI symptoms. Follow creation, persistence, scheduling, rendering and user action.
- Tests must encode intended behaviour. Correct stale tests when they assert obsolete UI or lifecycle behaviour; do not weaken product behaviour merely to satisfy a stale selector.
- Distinguish implemented, automated-test-passed and manually inspected. Do not claim a local run when only GitHub Actions was used.
- Keep the user informed with concrete progress and failures, not generic status narration or repeated planning.
- No merge, deployment, release or tag without explicit authorisation.

## Repair 1 — onboarding and tool discovery

**Original defect:** the setup flow explained concepts but left a new learner to discover the actual interface alone.

**Updated after profile-menu review:**
- NeuroNet now has one three-step Getting started guide for appearance, tool pins and the optional sample workspace.
- The separate interface tour and profile replay action were removed because they repeated the basic guidance.
- Opening the sample workspace from Getting started does not launch another guide.
- Step 2 offers Bare minimum, Modest setup and Everything profiles, then lists every tool with its description and an individual pin toggle. These profiles do not represent learner levels.
- The profile menu puts Appearance and Getting started first. Infrequent data and workspace actions are grouped under “Manage data and workspaces,” with a fixed width and aligned icons.
- The “Start a fresh workspace” scratch preview remains available in that group and preserves its existing isolation and return behaviour.

**Starter pin profiles:**
- Bare minimum: Tasks, Memory, Exam Questions.
- Modest setup: adds Scheduler, Tracker and Error Log.
- Everything: every tool in the catalogue.
- Each tool remains individually selectable, and users can adjust pins later from Browse all tools.

**Acceptance evidence:** earlier CI covered account lifecycle and onboarding/sample-workspace journeys. The consolidated profile menu and single-guide flow are awaiting the user's local desktop review.

## Repair 2 — compact error classification

**Original defect:** Memory used an oversized modal with repeated full-text labels and a large description area, adding friction after routine grading. Exam Question capture also repeated verbose labels.

**Canonical codes — unchanged:**

| Code | Meaning |
|---|---|
| K | Knowledge gap |
| C | Misunderstood concept |
| M | Calculation, units or conversions |
| A | Could not apply knowledge |
| P | Practical / data interpretation |
| Q | Misread the question |
| T | Imprecise terminology |

**Required one-sentence explanation — unchanged:**

> Error Logs turn mistakes from Memory and exam practice into searchable evidence, helping you spot recurring weaknesses and direct your next revision session.

**Implemented:**
- Replaced the Memory dialog with an inline compact letter selector adjacent to review controls.
- Codes are rendered from the canonical LOST_MARK_REASON_CODES source, avoiding duplicated label definitions.
- The selector shows letters only; full meanings are available in a collapsed expandable table.
- Optional note entry remains optional and is not shown as the primary interaction.
- Save and Skip remain clear; the note is reset between review prompts.
- The panel is centred, opaque and constrained in width; no blocking dialog remains in this path.
- Exam Question reason controls use letter-only tags and a shared expandable definition table, not repeated full-text explanations.
- Existing stored codes and validation semantics are preserved.

**Acceptance evidence:** browser tests verify the seven letters, expandable seven-row definitions, one-sentence explanation, compact geometry, no nested dialog, selection and persistence of K, and panel closure after save. The topic revision browser workflow also exercises the Memory error path.

## Repair 3 — Scheduler and demo curriculum

**Original defect:** Topic recommendations and timed practice sessions were separate systems. The planner used Memory, Analysis and Exam Question candidates, so sample Biology Topics did not become an actionable calendar plan. The interface foregrounded configuration instead of the learning plan.

**Actual demo seed repaired:**
- The onboarding sample is seeded by src/main.js. The legacy demo-data.json import was not the intended onboarding sample and was not rewritten for this repair.
- The isolated seed is version 3 and contains 6 AQA AS Biology Topics and 6 AQA AS Chemistry Topics (12 active Topics total), intended as an illustrative first-half starter curriculum, not full specification coverage.
- Stable Topic IDs and descriptions are used. Existing starter Memory cards, task and Exam Question remain and are linked to relevant Biology Topics where appropriate.
- Sample-only Europe/London availability windows are explicit and labelled illustrative. They are not copied into real learner workspaces.
- Migration is additive: old demo-seeded Topics are archived by reserved IDs rather than deleting learner records; learner-created Topics, progress, cards, tasks, questions, availability and chosen pins are preserved.
- The sample seed/reset browser test checks both subjects and all 12 active Topics.

**Topic planning:**
- Added src/tools/topicSessionPlanningPolicy.js for finite-budget, deduplicated Topic session candidates.
- Topic sessions enter the actual plan and time-slotting flow, not merely a recommendation panel.
- Today, Coming up and Not yet scheduled views show the agenda and remaining work.
- Topic session runners preserve Topic context; completion records a Topic revision event but does not claim mastery or recall success. Unknown outcome remains unknown.
- Topic sessions respect activity filters: combined Topics + Memory + Exam Questions mode includes Topics; Memory-only and Exam-only remain strict.
- Real workspaces with no declared availability do not receive fabricated clock-time slots. Unscheduled Topic candidates remain visible until availability exists.
- Demo availability provenance is demo-default, not learner-entered.
- Scheduler session actions avoid duplicate visible Start/Continue controls. The current plan list owns the action when its disclosure is open and its plan panel is visible; otherwise the saved-session list remains usable. Toggling the planning disclosure refreshes the action placement.
- The primary Scheduler view is a calendar/agenda, not graphs or decorative metrics. Advanced availability, assessment and filter controls remain secondary.

**Acceptance evidence:** the exact-head browser workflow passed:
- cold-start onboarding sample and reset/isolation journey;
- Scheduler revision history;
- evidence-triggered replanning;
- Todo/recurring commitment lifecycle replanning;
- durable Scheduler source watermarks;
- exam-question session roundtrip and resume;
- Topic session planning and lifecycle checks.

## Repair 4 — Playground placement

**Original defect:** “Try as a new learner” was permanently prominent in the profile menu despite being a deliberate testing feature.

**Implemented:**
- Moved the scratch/new-learner entry under “Manage data and workspaces.”
- Removed the duplicate tour action and separate sample-workspace menu entry. The sample remains part of Getting started.
- Preserved account authentication, scratch database separation, sync suppression, reset and return-to-account lifecycle.
- Preserved deliberate access for testing onboarding.

**Acceptance evidence:** account lifecycle and onboarding/sample-workspace browser tests passed, including account/scratch/demo separation and cloud outbox checks.

## Verification record

### Exact-head frontend workflow

- Workflow: Frontend sync syntax checks.
- Run ID: 50601335423.
- Head SHA: 6ff3b7e370960daf3bfdb9706e2aa2828cfbf022.
- Result: all 21 workflow steps passed.
- Included browser checks: syntax, model/schema suites, IndexedDB recovery and cross-tab locking, structured mark-scheme criteria, account lifecycle, onboarding and sample-workspace isolation, contextual system messages, Tracker analytics, Error Log, Topic revision, Todo timing, Scheduler revision history, Scheduler evidence-triggered replanning, Todo/commitment lifecycle replanning and durable Scheduler source watermarks.

### Qt desktop package

- Workflow: Qt Linux desktop package.
- Run ID: 50601225478.
- Head SHA: 82426940 (the production-code head immediately before the final test-only selector correction).
- Ubuntu 24.04 and 26.04 package builds passed.
- Native desktop host build, Debian package validation, installation/smoke test and artifact upload all passed on both runners.
- The later 6ff3b7e commit changed browser test selectors only, not production code.

### Verification limitations

- The current assistant used GitHub repository/workflow tools; it did not run a local clone or personally inspect screenshots in a local browser.
- Browser automation passed earlier, but the consolidated Getting started flow and profile menu still need the user's local desktop review alongside the Memory panel and Scheduler agenda.
- Automated green status does not replace the user's own fresh-learner test.

## Next action for the local agent

Use docs/phase-2-local-agent-handoff.md as the detailed context and execution brief. Start from the exact branch/head above. Run the relevant suite locally and visually inspect the five repaired journeys. Do not reopen completed items without concrete evidence. Do not touch the separate release audit or merge/deploy/release.

## Repository documentation policy

The repository README says internal documentation and architecture notes should be kept private outside the public repository. These Phase 2 documents are on the PR branch because the user explicitly requested durable continuity. Before any merge/release, move them to the user's private documentation location or obtain the user's explicit decision to keep them in the public repository. Do not silently change the README policy.
