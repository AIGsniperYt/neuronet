# Scheduler redesign — working design investigation

Status: **consolidated learner feedback recorded; requirements-to-algorithm traceability and scenario validation still under audit**  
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
| 0. Purpose and boundaries | What job must the Scheduler do, and what must it account for? | Responsibility boundary and input/output inventory are coherent. |
| 1. Reality model | What actually occupies, competes for or creates opportunities in the learner's time? | Time, events, availability, goals, obligations, allocations and sessions are distinct and can represent realistic days. |
| 2. Time economics and trade-offs | What is gained, lost or recoverable when one use of time displaces another? | Scenario-derived comparison rules explain what to preserve, move, sacrifice and recover. |
| 3. Allocation and session construction | How should time be distributed across days and real clock-time windows? | Mathematical allocation procedure, session splitting, breaks, feasibility and uncertainty are explicit. |
| 4. Adaptation and evaluation | How should estimates and policies learn from real outcomes? | Evidence, calibration, replay, baselines and policy-change safeguards are specified. |
| 5. Integrated algorithm and verification | Does one end-to-end procedure survive realistic and adversarial weeks? | Normative pseudocode, hand-worked scenarios, explanation contract and approval. |
| 6. Lifecycle and interface contract | Can the learner capture, inspect, correct and act on every decision safely? | State transitions, provenance, UI workflows and acceptance criteria are complete. |

**No production implementation changes are authorised by this design investigation until the user has reviewed and approved the complete design.** Documentation and read-only investigation are in scope. Existing audit work remains separate; do not merge or release either PR without explicit approval.

## Integrated decision model

[Stage 7 — Core decision engine](./07-core-decision-engine.md) condenses the reality, trade-off and allocation work into one finite end-to-end algorithm, with explicit success classes, hard validity conditions, a non-scalar outcome comparison, disruption replay and pseudocode. It is the current synthesis for scrutiny, not approved implementation. The next step is to reconcile it against the existing worked scenarios and hand-calculate representative student weeks; do not expand the test harness unless that review exposes a concrete gap. New clarifications now require ordered stateful disruption replay, sustainably usable daily capacity, and order-independent Pareto comparison.

## Latest hand-worked reality check

[Stage 8 — Hand-worked allocation trials](./08-hand-worked-allocation-trials.md) now calculates twelve cases: early completion versus delayed work under a lost day; a safe later slot versus false urgency; a fully loaded multi-goal week with disruption-driven reallocation; an incomparable critical conflict; repeated learning deferral across source-owned review windows; firm-reservation movement with and without explicit consent; and duration overrun with updated remaining effort. Three interacting trials now combine deadlines, a learning window, a firm reservation, an overrun and a lost day; expose a non-transitive pairwise-comparison cycle; and distinguish gross free time from sustainable work capacity; and replace a minute-granular school-day example with a practical whole-day model built from broad unavailable blocks and active planning windows. Trial 12 adds a substantial 915-minute mixed workload across a seven-day horizon, with five school/personal work obligations, assessment preparation, source-due retrieval, sustainable daily capacities, uncommitted margin and a Saturday disruption/recovery trace. The calculations record exact day totals, successive state changes, future recovery paths and displaced work. Arithmetic was checked and one allocation error corrected before acceptance. The results refine the core engine: compare future trajectories, replay disruptions against evolving state, preserve displaced soft goals, keep learning delay source-owned, require consent for firm-reservation movement, enforce sustainable capacity, avoid pairwise tournament cycles, and replan from actual remaining effort. The eleventh case clarifies that whole-life awareness does not require minute-by-minute micromanagement: broad unavailable blocks and meaningful active windows are sufficient unless finer detail changes a placement decision. The twelfth case tests a substantial mixed workload across a full week rather than a small evening-only list. These are hand-worked design cases, not proof or implementation approval.

## Binding learner feedback

**Read [the consolidated learner-feedback requirements](./LEARNER-FEEDBACK-REQUIREMENTS.md) before doing any further Scheduler design work.** It gathers the full feedback set across the discussion and annotations into requirements A–I, including trade-offs, recoverability, estimates, target dates, rest/productivity, reservations and negotiation, allocations/sessions, evidence and the required scenario-first design method.

This register is authoritative for the investigation. Mentioning a requirement in prose is not enough: the algorithm must show how it acts on the requirement, and realistic worked scenarios must demonstrate the expected behaviour. Any requirement not yet translated into a validated decision rule remains open. In particular, allocation pseudocode must not be treated as normative merely because it exists; scenario-derived reasoning comes first.

**Current audit state:** the existence of the broader stress-test suite and a candidate daily decision procedure does not establish that the full feedback set has been faithfully translated. The learner has specifically challenged that gap. The current priority is a requirement-by-requirement trace from this register into concrete decision rules and worked multi-day outcomes. Until that trace is complete and challenged, the candidate allocation procedure is provisional and the design is not being presented as ready for approval.

**Latest completed audit slice — adversarial allocation and resilience:** Stage 3 Sections 15–25 now contain worked cases for early, midweek and clustered interruptions; overruns; interruption-plus-overrun; new obligations; repeated consolidation deferral; ahead-of-pace progress; estimate adaptation; temporary versus repeated discretionary sacrifice; firm and soft reservation negotiation; rejected recovery slots; passive-wait parallel work; and the separation between total allocation and focus sessions. The historical replay contract explicitly forbids future-data leakage. Sections 23–24 integrate the whole-horizon allocator with the daily choice layer and trace one complete example. The earlier arithmetic claim has been corrected: a 30-minute overrun alone still fits Friday; the shortfall occurs when it combines with the second 60-minute interruption. Even-spread, latest-safe, static-priority and maximum-work baselines are challenged against the same five-day case. A finite day-by-day search over meaningful work units and Pareto pruning is now specified, with a worked state trace for the five-day case. A small exhaustive toy search produced 277,062 complete allocations before pruning; memoization visited 1,134 (day, remaining-demand) states, and imposing the Wednesday assignment target reduced the complete allocations to 24,256. This is a sanity check, not a realistic performance benchmark or proof that the full Pareto frontier is bounded. The pruning argument now states its future-state sufficiency assumptions and requires componentwise comparison with explicit outcome comparators. A scratch three-day model matched exhaustive and Pareto-DP frontiers (153 feasible allocations, 7 non-dominated outcomes); a further 100 generated small cases also matched (1,596 feasible allocations total, maximum 403 in one case). These are not repository tests or proof for the full Scheduler because they omit reservations, uncertainty, learning debt and the complete stress profiles. A two-resolution rolling horizon, aggregation of interchangeable units and safe decomposition are proposed to control search growth; realistic benchmarks and full pruning correctness remain open, as does disruption-set calibration. The scenarios support early completion as a way to preserve future optionality, but they do not establish that front-loading dominates under every disruption or continuity assumption.

**Implementation reality check:** the current code is not the proposed whole-life allocator. `schedulerHorizonPlanningPolicy.js` processes future dates sequentially, excludes item IDs already placed earlier and reserves whole sessions after placement; it does not generate and compare complete multi-day allocations or replay disruption scenarios. `schedulerSessionPlacementPolicy.js` places whole sessions in earliest suitable intervals. Its tests and the horizon scenario matrix validate date ordering, availability, DST, non-overlap, de-duplication and placement mechanics—not the trade-offs in the new worked cases. `schedulerSourceAdapter.js` projects Todo deadlines as date-only signals with no duration and recurring commitments as dated occurrences with no time-of-day or duration; those projections do not themselves create timed work placements. This code is useful infrastructure, but it does not satisfy the whole-life allocation requirement. No production code was changed.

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
- The current plan has a daily workload envelope, availability-aware placement, a sequential future-day planning horizon, saved revisions, source watermarks and a Learning Session lifecycle. This is not yet a whole-life optimiser: the current horizon helper sequences daily plans rather than comparing competing complete-week allocations.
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
   - Show today's protected responsibilities and a useful choice set, not merely a rigid now/next/later queue.
   - Offer effort profiles such as quick wins, meaningful 10–15-minute bursts and deeper work where appropriate.
   - Use contextual, evidence-based callouts and grounded acknowledgement without claiming to know motives.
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
3. **End-to-end decision procedure:** pseudocode starts from source records and learner context and ends with a protected set, a varied daily choice menu, a suggested starting option, learner-choice handling, placed/unplaced/deferred work and reasons. It must not force a total order where no defensible winner exists.
4. **Feasibility before optimisation:** hard constraints, fixed commitments, deadlines, dependencies and unknown availability are handled before preferences or score comparisons.
5. **Evidence-aware trade-offs:** priority, effort, capacity, uncertainty and long-horizon value have explicit rules. Unlike evidence types are not flattened into a false common scale.
6. **Safe lifecycle:** completion, partial work, interruption, deferral, override, correction, replanning and persistence failure cannot silently lose obligations or rewrite history.
7. **Understandable explanations and interventions:** each protected item, menu option, suggestion and contextual message can be traced to evidence and policy; the learner can inspect/correct relevant facts, understand alternatives and uncertainty, and correct a mistaken behavioural interpretation.
8. **Adversarial coverage:** scenario-derived expected outcomes cover ordinary choice, protected deadlines, quick-win bias, short bursts, deliberate light days, repeated deferral, uncertain motives, genuine improvement, missing/stale evidence, estimation error, disagreement, interruptions and persistence failure. Each scenario has an expected result and rationale.
9. **No unresolved design blocker:** remaining questions are either answered, explicitly bounded as non-goals, or recorded as implementation-time measurements that cannot be responsibly settled on paper.
10. **User approval:** the complete model is explained to the user, challenged, revised where needed and explicitly approved before production implementation begins.

Once these conditions are met, stop expanding the conceptual design. Convert the approved model into an implementation specification and acceptance tests. Do not keep adding hypothetical features unless a concrete contradiction, uncovered failure mode or user requirement demonstrates a genuine gap.

The aim is not to prove the algorithm perfect in the abstract. It is to establish a coherent, explainable baseline whose assumptions are visible, whose decisions are reproducible, whose failures are contained and whose performance can be measured and improved against real outcomes.

## Historical checkpoint — daily-menu correction

The following records the design change that replaced the earlier single-next-action assumption. It is a historical checkpoint, not the current unfinished task.

A substantive correction was made: the earlier algorithm still forced the day's work into a single recommended next action. That is not the intended product behaviour. The planner is being revised to produce a **protected daily work list and a varied choice set**, with a suggested starting point but no compulsory order for ordinary feasible tasks.

The revised rolling-planner document now defines:
- a complete daily list and a smaller choice menu, rather than a compulsory task queue;
- a protected set across the planning horizon, distinguishing work that needs action today from work with a named safe later opportunity;
- up to three ordinary choice options with useful effort variety (quick win, meaningful 10–15-minute burst, deeper work), alongside protected responsibilities and the complete daily list;
- learner choice as an input to the algorithm, with a suggested start only when the evidence justifies one;
- a contextual, deterministic anti-avoidance message policy that asks about repeated patterns without asserting motives;
- grounded acknowledgement for meaningful improvement, without generic praise or automatic workload increases;
- scenario-derived expected behaviour and cross-scenario invariants before implementation.

This direction reuses the earlier UX/system-message workstream (PR #77), rather than inventing a separate chatbot or duplicating its message surface. The stress suite now includes BE–BP and a scenario-oracle method covering initial state, constraints, unknowns, protected set, menu, learner response, outcome/replan and message behaviour. BN specifically checks options that are individually feasible but mutually incompatible with protected work. Cross-scenario properties include capacity conservation, choice neutrality, no false diagnosis, evidence-grounded messages, source ownership, selective replanning and reproducibility.

The contradiction review and normative logic pass have now been completed. The canonical procedure has explicit input semantics, capacity equations, protection tests, a last-opportunity test, partial-order comparison, menu construction, override handling and deterministic display rules. Eighteen hand-worked trials cover normal use and edge cases. The next step is user review of this coherent candidate; production implementation remains unauthorised until the user explicitly approves it.
## Current design checkpoint

Early Stage 1 proposal: [What the Scheduler plans](./01-what-the-scheduler-plans.md). This remains useful for the work-piece and session layer, but is not a complete model of the learner's time. The [reality model](./04-reality-and-objective-model.md) supersedes and expands its scope.

Daily decision-layer proposal: [The rolling work-and-learning planner](./02-rolling-work-and-learning-planner.md). This specifies protected daily responsibilities, the complete daily list, learner-choice menu, bounded work options, timer use, contextual interventions and cautious adaptation. It is a subroutine of the integrated whole-horizon Scheduler defined in [the multi-day allocation and sessions design](./06-multi-day-allocation-and-sessions.md), not a separate planner. Both remain unapproved and must be tested together against realistic scenarios.

The current proposal is intentionally practical:
- prepare a complete daily list and a smaller varied choice set against actual outstanding work;
- protect real deadlines and learning-risk boundaries without imposing a total order on ordinary feasible work;
- distinguish the underlying obligation, a meaningful work option, the learner-selected session and an optional recurring routine;
- allow a learner-managed recurring Todo as a valid routine, without mistaking it for whole-workload planning;
- make the Timer available across work types where useful, while keeping timing optional and elapsed time distinct from effort/completion;
- prioritise a useful daily choice set over elaborate abstractions;
- use deterministic, contextual system messages to question repeated avoidance-shaped patterns and acknowledge genuine progress without pretending to know motives.

This remains unapproved implementation scope. The normative procedure now specifies the input record, evidence-aware effort estimates, cumulative capacity mathematics, explicit protection tests, last-opportunity test, partial-order comparison, three-profile menu construction, override consent, deterministic tie-breaks and message eligibility. Eighteen hand-worked trials cover ordinary cases and extremes. This is a completed candidate design for user review, not production behaviour; no implementation is authorised.


Stage 6 stress test: [Stress-testing and simplifying the planner](./03-stress-tests-and-simplification.md). This includes a hand-worked school week with cumulative deadline checks, interruption replanning, learner-reserved rest time, repeated deferral and boom/bust adaptation. It now also tests daily choice menus, quick-win bias, 10–15-minute bursts, intentional light days, uncertain motives, grounded acknowledgement and learner-selected effort preferences. It remains design work, not implementation approval.


### New design checkpoint — diagnosis and long-horizon judgement

The planner now distinguishes noticing a decline from diagnosing its cause. It checks evidence quality first, uses existing learning and workload evidence, and routes educational diagnosis to the source tools. It chooses a small intervention matched to the likely cause and records what improvement it predicts.

The design also makes the long-horizon principle explicit: a recommendation can be temporarily unattractive while protecting a better later outcome. NeuroNet should be able to maintain that recommendation through disagreement, explain the forecast and later test it. It must not force the learner or confuse model confidence with certainty.

Diagnostic cases U–Z and long-horizon case AA have been added to the stress suite. This remains documentation-only and unapproved for implementation.


### Refinement — disagreement should be proportional to justification

The planner no longer treats "long-term" as an automatic trump card. It distinguishes local convenience recommendations, evidence-backed strategic recommendations and speculative future claims. Concrete immediate facts may outweigh forecasts; a strong forecast tied to the learner's stated goals may justify maintaining a recommendation despite immediate preference. The system must expose its assumptions, alternatives and uncertainty so disagreement can be resolved collaboratively.

Stress cases AB–AE test these distinctions. No implementation has been authorised.

### Refinement — a repeatable disagreement procedure

A challenged recommendation now follows an ordered process: preserve the original reasoning; identify whether the challenge supplies a new fact, corrects a goal, disputes evidence, expresses a preference or remains unexplained; test whether it materially changes the decision; re-check feasibility; compare credible paths; and maintain the recommendation only when its case remains robust across plausible assumptions and aligned with the learner's goals. The learner retains the choice. A recommendation may be maintained as clearly stronger only if it remains feasible, serves a learner-endorsed goal, rests on reviewed evidence, survives reasonable changes to uncertain assumptions and does not conceal a material learner-valued trade-off. The current UI exposes the full `decisionInputs` snapshot as raw JSON, but does not yet translate the important fields into a learner-oriented explanation of their meaning, source, freshness and uncertainty. The redesign must make the relevant evidence understandable and correctable while preserving the detailed snapshot. The learner-facing explanation contract now specifies the minimum recommendation, evidence, causal explanation, alternative, uncertainty and correction information. The explanation and detailed audit trace must be projections of the same decision record; neither may invent reasons. Source-specific meaning remains intact across Memory forecasts, Exam attempts, Topic activity, Todo deadlines, recurring commitments and aggregate Timer history. Stress cases AF–AN cover goal correction, evidence correction, preference-only disagreement, fragile forecasts, personal constraints the app cannot independently verify, robust versus assumption-sensitive choices, raw inputs that are visible but not adequately explained, and misleading normalization of unlike evidence.

## Current work — multi-day allocation and session construction

[Stage 3: Multi-day allocation and focus sessions](./06-multi-day-allocation-and-sessions.md) defines the shared time ledger, rolling planning horizons, meaningful work units, capacity and deadline constraints, whole-allocation comparison, and the separation between total allocations and bounded sessions. Its reduced finite-search model now has a repository test-only exhaustive-versus-Pareto-DP harness: 11 verification checks pass, including 100 deterministic generated cases, fixed-capacity reservation handling, capacity/deadline monotonicity, deterministic replay, additive source-defined learning-window delay and a post-shock recovery comparison. The full zero-dependency suite passes with 1,343 assertions. This verifies the reduced model's pruning implementation, not the completeness of the full Scheduler state or realistic search performance; negotiable reservation semantics, multi-cycle/resettable learning-debt state, duration uncertainty and full disruption recourse remain outside the harness. The next work is to expand the verification model to include those requirements and prove its state representation.

## Current work — time economics and trade-offs

[Stage 2: Time allocation and trade-offs](./05-time-allocation-and-tradeoffs.md) derives a candidate comparison method from concrete cases: unique opportunities, external deadlines, source-defined learning urgency, accumulating workload, recoverability, reservation firmness, marginal value and recovery. It explicitly avoids a universal weighted priority score. This is a working policy investigation; multi-day mathematical allocation remains the next stage.

## Whole-life reality model — first foundation drafted

[Stage 1: The reality model](./04-reality-and-objective-model.md) now separates the things the Scheduler must reason about: time, fixed events, availability, obligations, goals, activities, allocations, focus sessions, routines, recovery, breaks and discretionary time. It also distinguishes external deadlines from learner target dates, and compoundable progress from opportunities that expire.

This is a proposed foundation, not an approved priority policy. It deliberately does not decide what should win when homework, lesson consolidation, long-horizon goals, personal projects and discretionary time compete. That is the next design problem. The document includes a worked evening, time-accounting identities, source-ownership boundaries and explicit exit conditions.
