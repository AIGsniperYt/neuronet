# Scheduler theory closure handoff

**Purpose:** continue the theory work before production implementation. The learner prioritised a sound, implementation-ready model over another partial code pass.

## Practical app handoff — 2026-12-22

The learner has since clarified the priority: deliver a useful Scheduler in the app; do not expand theory or add speculative features. Work on concrete user-visible failures, verify the flow in the running UI, and do not treat test-count growth as product progress.

### App fixes made in this continuation

- The live **Build learning plan** flow failed on a Topic-only plan with `Every planned future session requires a positive unique index.` The Topic stage used index 0 when no Memory/Exam sessions existed. It now starts at index 1.
- After that fix, plans with undeclared clock availability failed while combining recovery intervals. Placement results now return empty `recoveryBreaks`/`timeline` arrays for unknown or blocked availability, and plan assembly tolerates absent optional recovery arrays.
- Todo small-finish suggestions were incorrectly withheld when an explicit discretionary task appeared in the Todo signal list. The Scheduler now passes the actual unestimated-essential count.
- Verified in the running app: a Topic-only plan with no declared clock availability now builds and saves a plan revision instead of erroring; the Topic is visibly left unscheduled with the reason to add weekly availability. This is the intended outcome when no clock window is declared. The subsequent browser exercise of the discretionary-Todo path is recorded below.

### Follow-up verification — 2026-12-22

- Confirmed the two latest fixes in the running static app with headless Chromium (no Python Playwright module was available):
  - Topic-only plan with no declared availability builds and saves a revision, leaving the Topic unscheduled with the add-availability explanation.
  - Adding a weekly window through the availability UI (`Tuesday · 00:00–23:59`) saves `slot: learner-declared`, shows the availability replan notice, and an explicit rebuild saves a new revision with a `placed` session at positive index `1` (placement policy version `2`).
  - Memory-only due card plans and opens the exact card in Memory; Exam-only weakness plans an explicitly attempted/estimated question and opens the exact question in Exam Questions.
  - The discretionary limited-work Todo suggestion is visible in the open planning panel with its checklist estimate, and deferring it persists a `deferred` response event and triggers the Todo replan notice. Task Quick Add also saved a subject-linked task.
  - No uncaught page errors or runtime exceptions occurred in these flows.
- `node tests/run.mjs` passed 1,379 assertions after the latest fixes; `node --test tests/*.test.mjs` passed 112 tests; `git diff --check` passes.
- Formal Playwright browser tests still did not run because the Python `playwright` package is unavailable. Do not treat this headless-Chromium pass as a substitute for running that suite in an environment where it is installed.

### Resume here

- Branch remains `design/scheduler-from-first-principles`; keep all existing uncommitted changes. The scheduler app fixes above are also uncommitted.
- No new concrete UI failures were found in the Topic availability, Memory, Exam, or Task flows checked above. Only fix new failures if a concrete user-visible case is reported; otherwise the next verification step is running the formal Playwright browser suite where available. Do not restart the Bayesian posterior, objective-ledger, Pareto, or whole-life redesign work unless needed to unblock an app behavior the learner actually requested.

The remaining sections below preserve the earlier design handoff and theory gaps; they are not instructions to expand this continuation beyond practical app behavior.

## Current verdict

The design package is substantial and PR #88 calls conceptual design closed for review. That means coding can begin; it does **not** mean the theory is proven or that the app can schedule a real week. Existing evidence includes worked scenarios and an exhaustive oracle for a reduced allocation model. It does not validate source-to-session behaviour in the app.

The latest Topic addition is in [document 11, Section 4A.6](./11-integrated-todo-learning-time-allocation-contract.md#4a6-topic-learning-algorithm). The implementation now includes explicit objective-ID fields for Memory cards and Exam parts/criteria, objective-level evidence/action policies, a fixed-grid exponential posterior, and a fractional Beta application summary. Due Memory retrieval and mapped Exam repair IDs flow through candidates, executable sessions and source attempt evidence. The Scheduler still does not build the complete objective-action ledger or allocate reconstruction/application actions; model calibration remains unresolved.

There is no finished Scheduler. Do not claim it can schedule the learner's real life until the integrated implementation exists and passes source-to-session scenarios.

## Theory gaps to close

1. **Learning unit identity.** Document 11 §4A.6 resolves the design ambiguity: objectives are distinct from Topics and source items; a source item can alias an objective only with an explicit one-to-one atomic-scope declaration; otherwise objective links are explicit and may be many-to-many. New objective records are required only to distinguish or join independently assessable outcomes. `projectObjectiveEvidence()` uses explicit Memory objective IDs and Exam part/criterion mappings and never infers from Topic links or question-level marks. Memory card and Exam part/criterion editors can author the mappings. `generateObjectiveActions()` provides stable IDs for explicit reconstruction, Memory repair/retest, due retrieval, mapped Exam failure repair and target-qualified weak application. Due Memory and mapped Exam repair IDs flow through candidates → micro-session → saved session → source attempt; Todo persists exact `backingActionIds`. Still missing: a first-class persisted objective catalogue/definition lifecycle, assessment target authoring and live objective-action projection from Scheduler, lesson/reconstruction source events, Todo UI linking, and end-to-end browser acceptance.
2. **Retention uncertainty.** A separate `predictMemoryRecallPosterior()` now implements the fixed 320-point normalized log-rate grid, pooled MLE prior with `σ=0.7`, minimum effective evidence and weighted 10th/90th recall percentiles. The first chronological synthetic replay is a counterexample to trusting its intervals: nominal central-80% coverage was only 35.5% on homogeneous 3-day exponential data (93 forecasts), and 61.3% on heterogeneous 1/2/4/8-day data (155 forecasts). Mean widths were 0.206 and 0.295 respectively. The replay is diagnostic, not real-learner validation; nevertheless, the undercoverage means these intervals must not drive scheduling. Investigate calibration/model assumptions and add boundary diagnostics before use. Target-threshold selection and connecting forecast boundaries to objective actions also remain unresolved. Source due dates remain authoritative; without a source/learner target, prediction must not create maintenance work.
3. **Application evidence.** `projectObjectiveEvidence()` aggregates explicitly mapped part marks, preserves marking provenance/unmarked history, computes the uniform-prior fractional Beta moments and numeric 10th/90th intervals, and uses the latest attempt for repeated identical question/version/part scope. Still unresolved: chronological calibration of the independence assumption and interval coverage, and mapped target selection. Application remains separate from retrieval.
4. **Action transitions.** `generateObjectiveActions()` covers explicit new-content reconstruction, mapped Memory failure repair/retest, source-due Memory retrieval, mapped Exam failure repair and weak application against an explicitly supplied target. Missing effort/window stays explicit. Due Memory and Exam repair IDs reach their source attempt, and exact matching evidence can close repairs. Still missing: lesson source-event authoring, assessment-target authoring, materializing the complete live Scheduler action ledger, and browser acceptance through app workflows. This is not the complete action ledger.
5. **Learning value in allocation.** Document 11 §4A.6 now defines the comparison as counterfactual preservation of declared per-action/source outcomes: no assumed mark/mastery gain; mapped assessment work, source windows, open repairs, Todo completion/deadlines, recovery and reservation outcomes remain distinct; postponement/latest-safe-start preserve the protected outcome vector; incomparable outcomes remain Pareto alternatives. Still open: encode this outcome vector for every real source and verify it through Scheduler integration; do not invent consequence orderings or causal learning uplift.
6. **Scope and guarantee.** Document 11 §4A.6 now specifies the finite-search preconditions: finite horizon/buckets/action alternatives, known effort and constraints, deterministic outcomes, exhaustive assignments including deferral, and only proof-preserving pruning. Unknown source facts yield unknown/blocked; an exhausted search budget yields verified candidates marked `search-incomplete`; no arbitrary-disruption guarantee is claimed. Still open: production candidate encoding, exhaustive oracle comparison for that exact encoding, realistic runtime/truncation behavior, and W-01–W-24 integrated source-to-session verification.

## Existing contracts and source entry points

Read documents [09](./09-final-design-and-defence.md), [10](./10-practical-next-action-and-deferral-policy.md), [11](./11-integrated-todo-learning-time-allocation-contract.md), and [12](./12-whole-life-scheduler-execution-handoff.md). Document 09 owns whole-horizon constraints and comparison; document 11 owns Todo/topic integration; document 12 owns the W-01–W-24 execution scenarios.

Relevant code boundaries are `topicModel.js`; `memoryCandidatePolicy.js` and `retentionPredictionModel.js`; `examQuestionSelectionPolicy.js`; `normalizeTaskRecord` in `db.js` and `initTasksTool` in `tasksTool.js`; `recommendTopicRevisions` and `buildTopicStudySessions`; and `buildTopicRevisionStage` in `schedulerTool.js`. The current topic ranking and appended Topic sessions are provisional and conflict with the one-ledger contract.

## Finish gate before production implementation

- A deterministic evidence projection returns the state dimensions, open repairs, source actions, boundaries, and unknowns for every in-scope objective. Current projection supports explicit evidence; a canonical objective catalogue and complete action-state projection remain absent.
- The action generator returns finite, stable, source-backed units and joins Todo only by exact action identity. Current generation is partial and is not the shared Scheduler ledger.
- The allocator has one workload ledger across subjects and activities; hard constraints, no-double-counting, unknown handling, Pareto comparison, and truncation behaviour are explicit.
- The seven topic traces in Section 4A.6 and W-01–W-24 have hand-calculated expected decisions. Small finite allocations are checked against exhaustive enumeration.
- The model's claim is conditional on these inputs and assumptions. Statistical prediction is not a mastery guarantee.

After this gate, implement the contract and validate it against real app sources. Do not reopen first-principles design absent a counterexample, missing source fact, or failed acceptance case.

## Workspace state at handoff

- Branch: `design/scheduler-from-first-principles`, reset onto PR head `5a82f943e53b70d8924c2fb243a4e196dd2c29eb`.
- The current production/test edits and changes to documents 09 and 11 are uncommitted. The Topic code is provisional; do not treat it as satisfying the theory above.
- A local safety branch `safety/scheduler-pre-reconcile` preserves the former local commit. `/tmp/neuronet-scheduler-preserve.patch` preserves the tracked delta applied after resetting to the PR head.
- Existing untracked `__pycache__` directories were left untouched. `git diff --check` passed after the latest documentation edit; the current full suite has not been rerun.
- All work remains uncommitted on `design/scheduler-from-first-principles`; preserve it. Latest verification: `node tests/run.mjs` passed 1,378 assertions; `node --test tests/*.test.mjs` passed 112 tests; changed-module syntax checks, edited browser-test compilation and `git diff --check` passed. Browser acceptance could not run locally because `python3-venv`/pip and Playwright are unavailable. A static browser smoke confirmed the app/Scheduler and visible Quick Add objective-ID control; it did not submit a card or execute Scheduler-to-attempt behavior.
- The posterior replay is a counterexample to trusting the intervals: nominal central-80% coverage was 35.5% on homogeneous synthetic exponential data and 61.3% on heterogeneous data. Do not use the posterior for scheduling until this undercoverage is explained and fixed.
