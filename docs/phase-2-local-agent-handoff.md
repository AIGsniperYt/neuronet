# NeuroNet Phase 2 — Local Agent Handoff

**Purpose:** transfer the complete working context for the Phase 2 repair campaign to a local coding agent, so work can continue without reconstructing decisions from chat.

**Do not treat this as permission to merge or release.**

## 1. Exact repository state

- Repository: AIGsniperYt/neuronet
- Active release-candidate PR: #86
- Branch: integration/learning-loop-stack
- Last verified production/test head: 6ff3b7e370960daf3bfdb9706e2aa2828cfbf022
- A documentation-only commit then consolidated Phase 2 status; re-fetch the live PR head before editing.
- PR #86 was open and unmerged at the last inspection.
- Do not merge, deploy, tag, publish or release without the user's explicit approval.

The current assistant worked through GitHub repository/workflow tools, not a local clone. The user is considering moving to local usage because browser-based work has been slow and opaque. The next agent should work from a local checkout, provide visible diffs and command/test evidence, and avoid making the user supervise every small action.

## 2. What the user is trying to achieve

NeuroNet is intended to be an explainable external memory and learning system that manages the learner's journey from new information to durable recall and application. It should reduce cognitive administration so the learner can spend more effort understanding, reconstructing, testing, explaining and applying knowledge.

The core learning loop the user has explicitly described is:

UNDERSTAND → RECONSTRUCT → TEST → FAIL → WHY → PATCH → RETEST → MIX → ITERATE

The product direction is one coherent rolling planner connecting:
- learning items and Topics;
- acquisition, consolidation, maintenance and reactivation;
- per-item memory/retention estimates;
- retrieval outcomes and learner confidence;
- Topic relationships and prerequisites;
- exam-question evidence and marks lost;
- workload capacity, availability and deadlines;
- a time-based session plan that can be inspected and revised.

Important product principles:
- Explainability: no black-box matrix/policy decisions. Each consequential decision should have a human-readable explanation.
- Evidence over AI prose: structured error tracking and evidence should be more useful than generated paragraphs explaining obvious labels.
- Session completion is not proof of mastery. Unknown must remain unknown unless actual retrieval evidence supports a stronger conclusion.
- Avoid fake precision, vanity metrics and invented availability.
- A passing unit test does not prove the product behaves as intended. The user personally catches semantic defects that can survive tests and clean console output.
- Prefer durable records of decisions and implementation state so work can continue without depending on chat history.

## 3. Why Phase 2 exists

The user has just completed a gruelling implementation campaign and is concerned that repeated prompting and insufficient visibility allowed the implementation to drift from the original intent and accumulate bloat.

Phase 2 is therefore not a feature expansion phase. It is a repair and simplification campaign:
- fix the specific broken learner-facing behaviours;
- remove directly related duplication or unnecessary complexity;
- trace logical defects through real data and state transitions;
- challenge tests that encode obsolete or incorrect expectations;
- do not add features just because an implementation opportunity appears.

The user has explicitly paused the wider file-by-file release audit and assigned that audit to a different agent. **Do not resume, duplicate or edit the release audit.** This handoff covers only the four/five learner-facing repair areas listed below and their direct regression coverage.

## 4. User's working preferences

The user expects the agent to:
- implement rather than endlessly plan;
- work in bounded slices and close them with evidence;
- be candid about what is implemented, what passed, what was visually inspected and what remains unknown;
- keep progress updates concrete and reasonably concise;
- avoid generic reassurance, empty praise, unnecessary slang or repeated explanations;
- avoid making the user supervise routine code changes;
- ask only one focused question when a real product decision cannot be inferred;
- keep scope frozen and record adjacent ideas as deferred;
- maintain durable docs and an implementation log;
- never claim a test/build ran locally if it was only run in CI.

The user has said not to stop until the repair work is complete, but this does not mean unlimited scope. Finish the agreed queue, then report the evidence and remaining manual review.

## 5. Fixed repair queue and current implementation

### A. First-use setup and one guide

Original defect:
- setup described the learning loop but left the learner to discover the real interface alone;
- the tour needed to work in ordinary account, scratch preview and sample/demo workspaces;
- the tour must not block tools.

Implemented:
- The three-step Getting started guide covers appearance, tool pins and the optional sample workspace.
- It is available from the profile menu and opens at the beginning after completion; unfinished setup resumes at its saved step.
- The sample workspace is opened from the guide. It does not launch a second tour.
- Profile actions are ordered around use: Appearance and Getting started are visible first; infrequent data and workspace actions are grouped separately.
- Scratch preview remains available under Manage data and workspaces and keeps its account isolation and return behaviour.

Starter pin profiles:
- Bare minimum: Tasks, Memory, Exam Questions.
- Modest setup: adds Scheduler, Tracker and Error Log.
- Everything: pins every tool in the catalogue.
- The profile buttons set starting pins only. The full list shows each tool and its description; learners can adjust individual pins there and later in Browse all tools. These profiles do not describe student levels or limit tool access.

Key acceptance:
- a learner has one Getting started entry for setup and tool discovery;
- profiles select pins from the whole catalogue, and individual tools can be toggled;
- opening a sample workspace does not show another guide automatically;
- tools remain available from the catalogue without completing setup;
- scratch and sample data remain isolated from the account workspace.

### B. Compact Memory / Exam Question error classification

Original defect:
- Memory displayed an oversized mistake dialog with repeated full-text choices and an optional description field;
- Exam Question reason controls repeated verbose labels;
- the UI looked oversized, translucent and poorly positioned.

Canonical codes, meanings and persisted values are unchanged:

| Code | Meaning |
|---|---|
| K | Knowledge gap |
| C | Misunderstood concept |
| M | Calculation, units or conversions |
| A | Could not apply knowledge |
| P | Practical / data interpretation |
| Q | Misread the question |
| T | Imprecise terminology |

Required one-sentence explanation, exactly:

> Error Logs turn mistakes from Memory and exam practice into searchable evidence, helping you spot recurring weaknesses and direct your next revision session.

Implemented:
- tools/memory.html contains an inline compact Memory error panel, not a blocking dialog.
- src/tools/memoryTool.js renders its seven letter controls from the canonical LOST_MARK_REASON_CODES source.
- Full meanings are in an expandable table; collapsed by default.
- Optional note remains secondary and optional; it is cleared between prompts.
- Save and Skip remain available.
- The panel is constrained, centred and opaque.
- Exam Question reason controls are letter-only with expandable shared definitions; no repeated verbose explanations.
- Existing K/C/M/A/P/Q/T meanings, stored values and validation remain unchanged.

Important test fixes:
- tests/browser/topic_revision.py previously asserted the legacy dialog. It now asserts the inline panel, its geometry, opacity, seven letters, expandable definitions and K persistence.
- The Playwright evaluate call in that test was corrected to pass one argument object, because Python Playwright evaluate accepts only one argument payload.
- The test now opens Memory directly in the seeded subject context instead of clicking a stale deck-list selector.
- tests/browser/onboarding_sample_workspace.py also exercises a real Memory review in the sample workspace, selects K through its visible label, checks the saved Error Log entry and confirms the panel closes.

### C. Scheduler and demo curriculum

Original defect:
- Topic recommendations were separate from timed practice sessions;
- the planner mainly used Memory, Analysis and Exam Question candidates;
- the old onboarding sample had no Topics;
- the primary experience was a configuration form rather than a comprehensible learning plan.

The actual onboarding sample seed is in src/main.js. The legacy demo-data.json import is not the onboarding sample and was deliberately not rewritten.

Implemented:
- isolated seed marker v3;
- 6 AQA AS Biology Topics and 6 AQA AS Chemistry Topics (12 total), an illustrative early/first-half starter curriculum, not full specification coverage;
- stable Topic IDs and descriptions;
- original sample Memory cards, task and Exam Question retained and linked to relevant Biology Topics where appropriate;
- sample-only Europe/London availability windows, explicitly illustrative/demo-default;
- real account workspaces do not receive fabricated availability;
- additive migration: old demo Topics are archived by reserved IDs instead of deleting learner records; learner-created Topics, progress, cards, tasks, questions, availability and pins are preserved.

Topic planning:
- src/tools/topicSessionPlanningPolicy.js provides finite-budget, deduplicated Topic session candidates.
- Topic sessions participate in actual plan construction and time placement.
- Primary experience shows Today, Coming up and Not yet scheduled.
- Topic sessions can be opened and completed; completion records a Topic revision event, but does not assert recall success or mastery. Unknown remains unknown.
- Strict activity filters are preserved: Topics participate in combined Topics + Memory + Exam Questions planning; Memory-only and Exam-only remain strict.
- Real accounts with no availability keep Topic work unscheduled instead of receiving invented time slots.
- Demo availability has demo-default provenance, not learner-entered provenance.
- No graphs or decorative dashboard metrics.
- Advanced availability/assessment/filter controls remain secondary.
- Duplicate Start/Continue actions are suppressed. If the planning disclosure is open and the plan panel is visible, the current plan owns the action; otherwise saved sessions remain the visible resume path. The planning disclosure toggle refreshes the saved-session list so the user sees one visible action.
- Session persistence accepts Topic sessions.
- Sample Scheduler auto-builds a useful initial Topic plan; real workspaces are not automatically assigned demo availability.

Important test corrections:
- tests/browser/onboarding_sample_workspace.py asserts exactly one **visible** Start/Continue action for a Topic session. Hidden markup in a collapsed section is not a second visible action.
- tests/browser/account_lifecycle.py uses the plan list when the plan panel is visible and the saved-session list when the plan panel is hidden.
- tests/browser/scheduler_replanning.py now resumes the Exam session from the visible plan list because the current plan owns the action when its panel is open.
- A prior test failure reported no resumable Exam session even though the database contained a ready Exam session. The failure was a stale selector looking only in the saved-session list; the test was corrected to match the single visible action.

### D. Playground / scratch entry placement

Original defect:
- “Try as a new learner” was permanently prominent in the profile menu despite being a deliberate testing feature.

Implemented:
- renamed it “Start a fresh workspace” and grouped it with infrequent data and workspace actions;
- removed the separate interface-tour control and duplicate sample-workspace entry; the sample remains in Getting started;
- preserved account authentication, scratch database isolation, sync suppression, reset and return-to-account behaviour.

Acceptance:
- it no longer dominates the profile menu;
- preview, reset and return work;
- scratch/demo data never contaminates the real account or its cloud outbox.

## 6. Key semantic defects found and repaired during this campaign

These are useful context because they illustrate why the user insists on tracing logic beyond clean tests:

1. Topic planning policy could select Topic sessions, but the persistence validator still accepted only Memory and Exam Question session item kinds. Added Topic to the persistence contract and regression coverage.
2. Topic sessions were initially appended even when the learner selected Exam-only. Corrected the candidate-mode policy so strict filters remain strict.
3. Unslotted Topic candidates were initially persisted as ready sessions without actual clock-time availability. Corrected this: real workspaces keep them in Not yet scheduled until availability exists.
4. Demo availability was initially at risk of being labelled learner-entered. Corrected provenance to demo-default.
5. Completing a Topic session was initially represented as correct merely to avoid repair scheduling. Corrected to unknown; a completed session is not recall evidence.
6. Scheduler rendered the same current-plan session in both the plan list and saved-session list, creating duplicate Start/Continue controls. The current plan now owns the action when visible; saved sessions own it when the plan panel is hidden. Disclosure toggles refresh the placement.
7. A shadowed duplicate question-duration estimator was removed; the active implementation was not changed.
8. Duplicate Memory policy imports were consolidated.
9. A missing zero-dependency test suite was wired into tests/run.mjs; a duplicate test invocation was removed.
10. A stale Memory modal browser test was rewritten to assert the new inline interaction rather than force the old modal back into the product.

## 7. Exact verification evidence

### Frontend sync syntax checks

- Workflow run ID: 50601335423.
- Verified head: 6ff3b7e370960daf3bfdb9706e2aa2828cfbf022.
- Result: all 21 steps passed.
- Steps included:
  1. Browser module syntax.
  2. Zero-dependency model/schema suites.
  3. IndexedDB recovery and cross-tab locking.
  4. Structured mark-scheme criteria in a real browser.
  5. Account lifecycle in a real browser.
  6. Onboarding and sample-workspace isolation in a real browser.
  7. Contextual system messages.
  8. Tracker exam-question analytics.
  9. Error Log.
  10. Topic revision workflow.
  11. Todo checklist timing.
  12. Scheduler revision history.
  13. Scheduler evidence-triggered replanning.
  14. Todo and recurring commitment lifecycle replanning.
  15. Durable Scheduler source watermarks.

All passed on the verified head.

### Qt desktop package

- Workflow run ID: 50601225478.
- Production-code head: 82426940, immediately before the final test-only selector correction.
- Ubuntu 24.04 and 26.04 package builds passed.
- Native desktop host build, Debian package validation, install/smoke test and artifact upload all passed on both runners.
- The later 6ff3b7e commit changed browser test selectors only, not production code.

### What has not been done

- No local clone build or local browser run by the current assistant.
- No personal screenshot-based visual inspection.
- No merge, deploy, release or tag.
- No wider file-by-file release audit; another agent owns that.
- The user has not yet performed the next fresh-learner test after these repairs.

## 8. Local agent's bounded remaining work

Do not restart the design phase. The implementation and automated acceptance suite are green. The remaining value is local visibility and checking for defects that automation cannot fully judge.

1. Fetch the latest PR #86 head and confirm it is still open/unmerged.
2. Check out integration/learning-loop-stack locally.
3. Run the exact repository test commands and the relevant browser tests locally. Record commands and results.
4. Visually inspect only the repaired journeys:
   - the single Getting started guide, dismissal and resume;
   - Bare minimum/Modest setup/Everything profiles and the full selectable tool list;
   - Memory letter selector and expanded definitions;
   - Exam Question reason selector;
   - Scheduler Today/week/unscheduled view, actual session timing, why each Topic was selected, and session start/resume/completion;
   - sample curriculum, demo-only availability, reset and return isolation;
   - profile menu hierarchy and the Manage data and workspaces disclosure.
5. Check the actual interaction at common desktop and narrow widths. Confirm no clipping, transparent backgrounds, top-left modal residue, duplicate visible controls or click-blocking overlay.
6. Do not add more Topics, subjects, graphs, metrics or configuration unless a concrete acceptance failure requires it.
7. If a real defect appears, trace the data/control flow first and patch only that defect. Add a regression test and update the repair plan.
8. If visual review confirms the automated evidence, report the five repairs as locally reviewed and leave PR #86 open for the user's own next test/approval.

## 9. Separate audit — do not touch

The user has explicitly assigned the file-by-file release audit to a different agent. Do not:
- inspect the full changed-file inventory;
- edit docs/release-86-audit.md;
- rebase or coordinate the other agent's audit branch;
- merge or release;
- duplicate audit work under another name.

If the other agent discovers a direct blocker in one of the repaired paths, communicate the exact file/behaviour and ask the user before expanding this workstream.

## 10. Durable product context worth preserving

- The user's desired learning system is a single explainable rolling planner, not a collection of disconnected tools.
- Learning evidence must distinguish retrieval success, uncertainty, application errors and mere completion of activity.
- Error tracking is meant to create searchable evidence and reveal recurring weaknesses; do not turn it into an AI essay generator.
- Scheduling must show a finite, comprehensible plan rather than an endless drill or giant form.
- User values direct implementation, transparent diffs, durable docs and evidence-based reports.
- User dislikes opaque progress percentages and being made to supervise routine work.
- Do not mistake the user's request for thoroughness as permission to broaden scope.

## 11. Copy-paste instruction for the next agent

You are continuing NeuroNet Phase 2 locally. Read this handoff and docs/phase-2-repair-plan.md first. Work from PR #86 branch integration/learning-loop-stack at the latest live head; do not assume the recorded SHA is still current. The agreed repair implementation and exact-head GitHub Actions suite are green. Your bounded task is local visual/interaction verification of the five repairs, fixing only concrete defects that remain, and reporting precise diffs and test evidence. The wider release audit is assigned to another agent: do not touch it. Do not merge, deploy, tag or release. Preserve the user's intent: cut bloat, repair semantic defects, keep explanations human-readable, and never treat a passing test as proof if the actual behaviour contradicts the product's purpose. Keep the user informed with concise concrete updates, and do not ask them to supervise routine steps.

## Repository documentation policy

The README states that internal documentation/architecture notes should be kept private outside the public repository. These Phase 2 files are on this PR branch because the user explicitly requested durable handoff documentation. Before any merge/release, move them to the user's private documentation location or obtain the user's explicit decision to retain them publicly. Do not silently change the README policy.
