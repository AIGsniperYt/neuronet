# PR #86 — distilled implementation roadmap

**Purpose:** owner-facing design extraction from the PR #86 audit. This is information for independent manual implementation in `main`. It is not a code-transfer plan. No branch code, data model, dependency, or architecture is being carried forward.

## 1. Scheduler — product requirements

### Purpose
Externalise the learner's daily intentions and protect the time allocated to important work. The Scheduler should organise the learner's intentions, not govern the learner.

The central problem is "pretend productivity": secondary but enjoyable work can consume time intended for primary responsibilities such as study and homework. Make that allocation visible so preferred work cannot quietly displace the important work.

### Core behaviour
1. **Give Tasks a time intention.** A task can carry an approximate duration or desired time block (for example, "Biology revision — about 60 minutes"), not just a deadline.
2. **Let the learner choose today's priorities.** Learners can pin the work they intend to complete. The system may suggest useful candidates, but recommendations remain optional.
3. **Turn intentions into clock-time slots.** Show the day as a readable sequence of intended work blocks, rather than an un-timed queue. Preserve fixed commitments.
4. **Protect focused work.** Each slot is for one task; avoid encouraging multitasking or competing tasks in the same block.
5. **Represent real life honestly.** Allow flexible activities and uncertain events without demanding false precision. Not every meal, shower or interruption is a fixed calendar event.
6. **Handle missed slots and overruns lightly.** Notify the learner when a slot is missed or runs over. A simple suggested adjustment is acceptable; the learner decides. The task is checked off when actually finished, even if it took longer than planned.
7. **Make room on busy days.** Optional/secondary blocks can be compressed or moved to protect primary responsibilities. Do not silently reshuffle the day.
8. **Recompute simply.** When relevant task or commitment data changes, rerun the scheduling logic from current data. Do not persist source fingerprints or build a separate watermark system.

### Scheduling principles
- Respect fixed commitments and available time.
- Place a block only where its intended duration can fit; if it cannot fit, show that honestly rather than pretending it was scheduled.
- Keep the learner in control of priorities and adjustments.
- Use ordinary local-time handling; timezone/DST correctness is baseline engineering, not a reason for elaborate configuration.
- Start with the simple useful loop: choose priorities → allocate time → work one task → mark completion or see that the slot was missed/overran.

### Explicit non-goals
- No whole-day optimisation engine or patriarchal minute-by-minute controller.
- No automatic deep replanning, silent reshuffling, started-work reservation system or elaborate plan-revision history.
- No statistical prediction of how long a learner will take to answer questions.
- No first-class Assessment object; use existing Tasks/Commitments for real-world exams and mocks.
- No persistent system-message engine for Scheduler prompts.
- No routine notification when the learner adds or edits their own task. The schedule should simply reflect it.
- No durable per-task suggestion-response history at launch. Revisit only if repeated suggestions become a demonstrated problem.

### Question timing
Use the question's mark value as the target time in minutes (e.g. 4 marks → 4 minutes). Integrate with the existing Timer so starting a question can start a timer with that target. This is a target standard, not a prediction model.

## 2. Other accepted product directions

### A. Native filesystem-backed desktop Journal
**Accepted active feature; existing issue #85.**

The desktop app should work intelligently with Markdown and local filesystem material, not confine the Journal to browser storage. The broader direction includes locally organised images, articles and larger collections of personal material.

Implementation requirements:
- Select an explicit local repository/folder.
- Preserve Markdown content and structure losslessly.
- Handle safe writes, external edits and conflicts deliberately.
- Keep journal bodies and local paths out of cloud sync.
- Preserve the existing multi-entry browser Journal; desktop filesystem support must not replace it with a limited scratchpad.

The PR's Qt bridge is evidence of the capability, not approved implementation code.

### B. Durable Memory session continuation
**Accepted for later work; existing issue #25.**

Persist the live session so closing and reopening NeuroNet resumes the same session rather than starting a new one. The saved state needs:
- original session queue/manifest;
- current position;
- first-pass outcomes;
- pause/resume state;
- repair queue and unfinished obligations.

This is distinct from saving grades, attempts or time spent, which main already records in their respective workflows. Do not expand this into a separate granular append-only grade/profile ledger without a concrete user need.

### C. Contextual onboarding and discovery
**Accepted as a product direction; not a commitment to PR #86's messaging engine.**

Combine independent exploration with small contextual hints:
- on first encounter with an important tool;
- when a powerful feature is otherwise difficult to discover;
- when a useful relationship between tools is not obvious.

Keep the sidebar uncluttered with Essential / Balanced / Everything visibility presets. These presets only change what is pinned or visible; they never delete or disable tools. Put the complete tool catalogue and search in Launchpad.

## 3. Deferred ideas — not implementation commitments

- **Todo suggestion-response memory — issue #100.** Revisit after Scheduler exists and repeated-suggestion friction can be observed. Prefer open Tasks visible in the schedule; if suppression is needed, try once-per-day or minimal local state before durable event history.
- **Granular Memory evidence ledger.** Reconsider only if a concrete use case emerges beyond main's existing grades, item state, Topic evidence and activity records.
- **Behaviour-aware planning/procrastination guidance.** First check what existing activity visibility already provides. Any future prompt must be accurate, gentle and useful; this does not revive the rejected persistent messaging engine.
- **Sample-data onboarding/reset.** Potentially useful, but the isolated scratch/sample workspace implementation was not accepted as-is. Design the actual first-use experience separately.

## 4. Rejected approaches

Do not reintroduce these from PR #86:
- immutable question-content version histories and append-only marking-correction chains;
- a separate Assessment entity;
- statistical question-duration estimation, historical priors or prediction calibration;
- persistent source watermarks/fingerprints;
- elaborate plan revisions, started-work reservations and automatic deep replanning;
- a separate persistent system-message/dismissal/cooldown/rate-limit subsystem;
- the full append-only Todo suggestion-response event model by default;
- an additional per-grade Memory evidence ledger without a demonstrated user benefit.

## 5. Preserve main's established strengths

Independent implementation must retain the useful capabilities already present in main:
- Topic maintenance and attribution across Memory, Tasks, custom tests and exam attempts;
- custom-test modes (new, weakness, coverage, mixed and selected);
- manual Error Log workflow;
- rich Tasks, checklists, estimates, recurring Commitments and due dates;
- cross-tool associations, including Mindmap and Timer links;
- Memory S/D/U state, confidence/uncertainty and repair routing;
- atomic persistence, outbox handling, conflict-preserving reconciliation, staged snapshot validation and guarded undo;
- multi-entry browser Journal;
- Qt host/authentication and signed desktop distribution.

These are preservation requirements, not features to rebuild from the slop branch.

## 6. Implementation boundary

- Implement manually and independently in `main`, in small understandable increments.
- Treat PR #86 solely as audited reference material. Do not copy, cherry-pick, transplant or port its code.
- Do not create more issues just because a concept appears here. Existing issues #25, #85 and #100 are the only issue references in this extraction.
- This document records product intent and constraints; it does not prescribe branch architecture or claim that PR #86's implementation is safe or production-ready.
