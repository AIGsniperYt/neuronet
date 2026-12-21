# Scheduler redesign — working design investigation

Status: **in progress; integrated candidate model under verification, not approved for implementation**  
Started: 20 December 2026  
Branch: `design/scheduler-from-first-principles`

## Purpose

Redesign the Scheduler from first principles before changing its implementation. The result must be a coherent, explainable planner for the learner's overall workload, not a collection of separately allocated revision features with tasks and commitments attached as afterthoughts.

This folder is the durable record of the investigation. Each stage must distinguish:

1. **Observed current behaviour** — traced to code, tests or existing documentation.
2. **Author intent / product requirement** — what NeuroNet is meant to accomplish.
3. **Proposed design** — a candidate solution, not yet approved.
4. **Open decision** — a question that needs evidence or user judgement.
5. **Acceptance evidence** — scenarios and tests that would demonstrate the design works.

Do not blur these categories. Do not describe a proposal as implemented, or a tested implementation as necessarily correct.

## Working sequence

| Stage | Question | Exit condition |
|---|---|---|
| 0. Purpose and boundaries | What job must the Scheduler do, and what must it account for? | Complete responsibility and input/output inventory; user agrees scope. |
| 1. Fundamental concepts | What are the things being planned, and how do they relate? | Terms, entities, states and relationships are unambiguous. |
| 2. Constraints and time | What makes work possible, impossible, fixed, flexible or uncertain? | Complete constraint model, including availability and deadlines. |
| 3. Priority and trade-offs | How should competing obligations be compared? | Explicit objective, precedence rules and justified trade-offs. |
| 4. Effort and capacity | How do we estimate work and avoid unrealistic plans? | Evidence-aware estimates, uncertainty and workload limits. |
| 5. Allocation and placement | How do we choose work and assign it to days / time slots? | End-to-end pseudocode and deterministic tie-breaking. |
| 6. Lifecycle and replanning | How do plans respond to completion, failure and changed inputs? | State transitions, obligation carry-forward and consistency rules. |
| 7. UI and interaction contract | Can the user capture, understand, correct and act on everything? | Learner-facing explanation contract, correction paths, workflow map and UI acceptance criteria. |
| 8. Verification | Does the design survive realistic and adversarial scenarios? | Scenario suite, hand-worked examples and approval. |

**No production implementation changes are authorised by this design investigation until the user has reviewed and approved the complete design.** Documentation and read-only investigation are in scope. Existing audit work remains separate; do not merge or release either PR without explicit approval.

## Design standards

- Explain the idea in ordinary, precise language before introducing technical terms.
- Pseudocode is the primary specification; code is only one possible translation.
- Prefer one coherent model with explicit differences between work types over several disconnected planners.
- Never compare unrelated raw scores merely because they are numbers.
- Never treat missing information as zero, free time, completion or mastery.
- Preserve provenance: why an item exists, where its facts came from, and why the planner made a decision.
- A plan must distinguish selected work, placed work, unplaced work, deferred work, and work that cannot currently be estimated.
- A recommendation must be actionable through the UI. If the user cannot capture, inspect, correct or act on it, the capability is not delivered.
- Do not add complexity without identifying the user-visible capability or invariant it protects.
- Do not optimise a mathematical objective until the objective itself reflects author intent.
- The planner must remain useful when information is incomplete; it should communicate uncertainty rather than invent precision.

## Current baseline (observed, not endorsed)

The existing implementation is not a unified workload planner:

- Memory and Exam Questions enter a mixed timed candidate-selection policy.
- Topic revision is appended after that selection from residual workload; it does not compete in the same allocation.
- Todo tasks can contribute an essential-work signal only in restricted cases (learner override, or high declared importance plus a valid due date that is today/overdue). These projected Todo candidates have no duration and are not timed placements.
- Recurring commitments due today can contribute unestimated essential workload. Future occurrences are context; commitments have no authored time-of-day or duration and do not create hard calendar blocks.
- A separate Todo finish-suggestion lane can use residual workload, with a maximum of two small suggestions and learner-confirmed effort estimates. It is not the same as allocating all obligations.
- Tasks and commitments therefore influence parts of the workload calculation without being fully planned as work items.
- The current plan has a daily workload envelope, availability-aware placement, a future-day planning horizon, saved revisions, source watermarks and a Learning Session lifecycle.
- The UI controller `src/tools/schedulerTool.js` orchestrates data loading, controls, plan building, persistence, rendering and session interaction.

These facts are supported by the existing `docs/scheduler-algorithm-map.md` and source modules including `todoEssentialWorkloadPolicy.js`, `commitmentWorkloadPolicy.js`, `mixedLearningSessionPolicy.js`, `schedulerHorizonPlanningPolicy.js` and `schedulerTodoFinishPolicy.js`. They describe the current system, not the proposed one.

## First-pass responsibility inventory

The redesigned Scheduler must be evaluated against all of these responsibilities:

1. **Capture and represent obligations**
   - Learning work: Memory retrieval, Exam Questions, Topic revision and unfinished learning work.
   - School / personal work: homework and ordinary Todo tasks, including deadlines and importance.
   - Recurring responsibilities and commitments.
   - Fixed events and unavailable periods.
   - Learner-selected goals and discretionary opportunities.
2. **Understand each obligation**
   - What needs doing, and what counts as completion?
   - Why does it exist, and who/what supplied it?
   - When is it due, if at all? Is that a hard deadline or a preferred date?
   - How important is it, and who set that importance?
   - How much effort is expected? What evidence supports the estimate?
   - Is it divisible, repeatable, dependent on something else, or constrained to a particular time?
   - What is its current state, and what evidence changes that state?
3. **Understand the learner's circumstances**
   - Available time by date and permitted time window.
   - Fixed commitments, breaks and existing reservations.
   - Learner capacity, chosen workload target and relevant historical evidence.
   - Current date/time in the Scheduler's selected time zone.
   - Existing plans and unfinished work, without double-counting.
4. **Decide what deserves attention**
   - Respect hard constraints and genuine deadlines.
   - Compare all eligible work types using a defensible shared decision model.
   - Preserve meaningful differences between learning, homework, commitments and optional work.
   - Balance urgency, importance, learning value, consequences of delay, effort, uncertainty and dependencies.
   - Make trade-offs visible; do not hide them inside arbitrary bonuses or stage order.
5. **Create a feasible plan**
   - Choose work across the whole obligation set, not only one activity family.
   - Allocate work to dates and, where justified, real clock-time slots.
   - Account for estimated effort and uncertainty.
   - Avoid double booking, impossible placements and unrealistic daily loads.
   - Keep unestimated or unplaceable work visible with reasons and a next action.
6. **Support the learner during execution**
   - Show what to do now, next and later, and why.
   - Allow start, pause, resume, complete, skip, defer, edit and correct-estimate actions where appropriate.
   - Do not mark work complete merely because it was suggested or scheduled.
   - Record evidence and preserve unfinished obligations.
7. **Adapt when reality changes**
   - Replan when deadlines, task details, availability, commitments, learning evidence or estimates change.
   - Avoid needless replans for irrelevant changes.
   - Reconcile existing reservations and completed work safely.
   - Explain what changed between plan revisions.
8. **Remain understandable and trustworthy**
   - Explain inclusion, priority, duration, placement, deferral and uncertainty.
   - Preserve the inputs and policy version behind decisions.
   - Never imply mastery from revision activity or imply a task is handled when it is only listed.
   - Provide an exportable, inspectable decision history.

This inventory is a starting proposal. It is deliberately broad; later stages must decide which responsibilities belong inside the Scheduler, which belong to source tools, and how they connect.

## Explicit non-goals for the first design pass

- Do not assume every obligation must become a timed calendar block.
- Do not assume every item needs a numeric priority score.
- Do not assume every estimate is reliable enough to allocate.
- Do not assume the Scheduler should autonomously invent deadlines, durations, importance or availability.
- Do not redesign the Memory forgetting model, Exam Question marking model, Task editor or Commitment recurrence model internally. Define the contracts the Scheduler needs from them.
- Do not implement a new optimiser, tune weights or create new data schemas during the requirements stage.

## Original starting point

The initial Stage 0 inventory and Stage 1 concept proposal are retained below as the historical starting point. The investigation has since advanced to an integrated candidate algorithm, explanation contract and adversarial verification. Do not treat the original "immediate next step" as the current task.


## Definition of design completion

Design is complete enough to approve when all of the following are true:

1. **Closed responsibility boundary:** the Scheduler's job, inputs, outputs and explicit non-responsibilities are agreed. No source is silently treated as authoritative for information it does not own.
2. **Shared vocabulary:** every core planning concept, item state, obligation, estimate, constraint and relationship has one unambiguous meaning.
3. **End-to-end decision procedure:** pseudocode starts from source records and learner context and ends with selected, unplaced, deferred and excluded work, including deterministic tie-breaking and reasons.
4. **Feasibility before optimisation:** hard constraints, fixed commitments, deadlines, dependencies and unknown availability are handled before preferences or score comparisons.
5. **Evidence-aware trade-offs:** priority, effort, capacity, uncertainty and long-horizon value have explicit rules. Unlike evidence types are not flattened into a false common scale.
6. **Safe lifecycle:** completion, partial work, interruption, deferral, override, correction, replanning and persistence failure cannot silently lose obligations or rewrite history.
7. **Understandable explanations:** each consequential recommendation can be explained from the same decision record that produced it; the learner can inspect and correct the relevant facts and understand alternatives and uncertainty.
8. **Adversarial coverage:** hand-worked examples cover normal operation, conflicting constraints, missing/stale evidence, estimation error, user disagreement, changed goals, interrupted work, repeated replans and persistence failure. Each example has an expected result and rationale.
9. **No unresolved design blocker:** remaining questions are either answered, explicitly bounded as non-goals, or recorded as implementation-time measurements that cannot be responsibly settled on paper.
10. **User approval:** the complete model is explained to the user, challenged, revised where needed and explicitly approved before production implementation begins.

Once these conditions are met, stop expanding the conceptual design. Convert the approved model into an implementation specification and acceptance tests. Do not keep adding hypothetical features unless a concrete contradiction, uncovered failure mode or user requirement demonstrates a genuine gap.

The aim is not to prove the algorithm perfect in the abstract. It is to establish a coherent, explainable baseline whose assumptions are visible, whose decisions are reproducible, whose failures are contained and whose performance can be measured and improved against real outcomes.

## Current next design task

The contradiction/completeness audit of the candidate algorithm is complete. The rolling planner now contains a canonical sequence and compact pseudocode from source snapshot through obligation reconstruction, action generation, feasibility, cumulative deadline checks, partial-order comparison, work-target selection, placement, explanation, persistence and selective replanning.

The audit reconciled the overview and stress-test rules with that sequence. It corrected the priority checklist and allocation order, removed rigid urgency overrides, separated deadline feasibility from the cost of missing one opportunity, made unknown effort an explicit risk, corrected capacity-reserve arithmetic, distinguished date-level minutes from clock-time availability, clarified hard versus preferred and date-only deadlines, preserved source-specific evidence meanings, and corrected the school-week rest reservation. It also added idempotent retries, concurrent-revision conflict handling and predicted outcomes for both recommended and alternative paths.

**No structural design blocker remains identified.** The values that cannot be settled responsibly on paper are explicitly bounded as measurement/configuration work: the unplanned reserve, sustainable-capacity estimator, estimate-error allowance, repeated-trend threshold, fallback session boundary and source-owned learning-urgency thresholds. Learner trade-off preferences are explicit and editable; hidden numeric weights are not part of the first-version baseline.

The candidate model is now ready for user review. The next step is to challenge the sequence and its first-version operating choices, not to expand the conceptual scope. If approved, convert it into an implementation specification and acceptance tests. Production implementation remains unauthorised until the user explicitly approves the complete design.
## Current design checkpoint

Stage 1 proposal: [What the Scheduler plans](./01-what-the-scheduler-plans.md).

Stage 2–5 working proposal: [The rolling work-and-learning planner](./02-rolling-work-and-learning-planner.md). This proposes the end-to-end behavioural algorithm, bounded sessions, cross-workload prioritisation, timer use and cautious adaptation. It remains unapproved and must be tested against realistic scenarios.

The current proposal is intentionally practical:
- plan bounded work sessions against actual outstanding work;
- distinguish the underlying obligation, the next piece of work, the session and an optional recurring routine;
- allow a learner-managed recurring Todo as a valid routine, without mistaking it for whole-workload planning;
- make the Timer available across work types where useful, while keeping timing optional and elapsed time distinct from effort/completion;
- prioritise a useful next action over elaborate abstractions.

This remains unapproved implementation scope. The canonical sequence now specifies the proposed priority comparison, cumulative feasibility check, effort/capacity envelope, allocation, lifecycle and explanation contract. These rules still need contradiction testing and user review; they are not production behaviour.


Stage 6 stress test: [Stress-testing and simplifying the planner](./03-stress-tests-and-simplification.md). This now includes a hand-worked school week with cumulative deadline checks, interruption replanning, learner-reserved rest time, repeated Biology deferral and a boom/bust adaptation test. It also stress-tests learner/model disagreement, contextual questions at relevant Scheduler review moments, forecast calibration and policy regressions. It remains design work, not implementation approval.


### New design checkpoint — diagnosis and long-horizon judgement

The planner now distinguishes noticing a decline from diagnosing its cause. It checks evidence quality first, uses existing learning and workload evidence, and routes educational diagnosis to the source tools. It chooses a small intervention matched to the likely cause and records what improvement it predicts.

The design also makes the long-horizon principle explicit: a recommendation can be temporarily unattractive while protecting a better later outcome. NeuroNet should be able to maintain that recommendation through disagreement, explain the forecast and later test it. It must not force the learner or confuse model confidence with certainty.

Diagnostic cases U–Z and long-horizon case AA have been added to the stress suite. This remains documentation-only and unapproved for implementation.


### Refinement — disagreement should be proportional to justification

The planner no longer treats "long-term" as an automatic trump card. It distinguishes local convenience recommendations, evidence-backed strategic recommendations and speculative future claims. Concrete immediate facts may outweigh forecasts; a strong forecast tied to the learner's stated goals may justify maintaining a recommendation despite immediate preference. The system must expose its assumptions, alternatives and uncertainty so disagreement can be resolved collaboratively.

Stress cases AB–AE test these distinctions. No implementation has been authorised.

### Refinement — a repeatable disagreement procedure

A challenged recommendation now follows an ordered process: preserve the original reasoning; identify whether the challenge supplies a new fact, corrects a goal, disputes evidence, expresses a preference or remains unexplained; test whether it materially changes the decision; re-check feasibility; compare credible paths; and maintain the recommendation only when its case remains robust across plausible assumptions and aligned with the learner's goals. The learner retains the choice. A recommendation may be maintained as clearly stronger only if it remains feasible, serves a learner-endorsed goal, rests on reviewed evidence, survives reasonable changes to uncertain assumptions and does not conceal a material learner-valued trade-off. The current UI exposes the full `decisionInputs` snapshot as raw JSON, but does not yet translate the important fields into a learner-oriented explanation of their meaning, source, freshness and uncertainty. The redesign must make the relevant evidence understandable and correctable while preserving the detailed snapshot. The learner-facing explanation contract now specifies the minimum recommendation, evidence, causal explanation, alternative, uncertainty and correction information. The explanation and detailed audit trace must be projections of the same decision record; neither may invent reasons. Source-specific meaning remains intact across Memory forecasts, Exam attempts, Topic activity, Todo deadlines, recurring commitments and aggregate Timer history. Stress cases AF–AN cover goal correction, evidence correction, preference-only disagreement, fragile forecasts, personal constraints the app cannot independently verify, robust versus assumption-sensitive choices, raw inputs that are visible but not adequately explained, and misleading normalization of unlike evidence.
