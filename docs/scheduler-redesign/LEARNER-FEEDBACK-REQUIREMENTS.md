# Scheduler — consolidated learner feedback and binding design requirements

Status: **authoritative requirements register; all design and review work must be checked against it**
Last consolidated: 21 December 2026

This document consolidates the learner's feedback across the Scheduler redesign discussion and annotated review. It is not a claim that every requirement is already correctly implemented in the candidate algorithm. It is the durable checklist against which the design must be derived, challenged and reviewed.

## How this register must be used

Before proposing, changing or approving Scheduler logic:

1. Read this register before editing algorithm or scenario documentation.
2. Treat each requirement as a design constraint or behaviour to investigate, not as a phrase to mention in prose.
3. Reconstruct realistic situations with competing demands, calculate the consequences of alternative allocations, and derive rules from the outcomes.
4. For each requirement, identify the exact decision step, evidence input, scenario and explanation that satisfy it.
5. If two requirements conflict, document the conflict and the resolution; do not silently omit either.
6. Mark a requirement satisfied only when a worked scenario demonstrates the behaviour. A paragraph that merely repeats the requirement is not evidence.
7. Keep unresolved choices explicit. Do not disguise an unresolved decision with arbitrary weights, constants or pseudocode.
8. Do not begin production implementation until the learner has reviewed and explicitly approved the complete design.

The register is intentionally broader than any single algorithm stage. It must remain at the forefront of all future Scheduler work.

## A. The Scheduler's actual job

- [ ] Plan the learner's use of time across the whole available day and week, not merely select the next task or append work into leftover capacity.
- [ ] Bring school consolidation, revision, homework, ordinary tasks, supercurricular work, personal projects, reading goals, fixed commitments, rest, recreation and unallocated time into one coherent planning view.
- [ ] Understand long-horizon objectives and distribute progress across days and weeks.
- [ ] Use its ability to forecast across days to reduce the learner's cognitive load: anticipate conflicts, exploit suitable early opportunities and leave genuine future flexibility rather than repeatedly asking the learner to decide what to do next.
- [ ] Distinguish the amount of time allocated to an activity from the focus sessions used to carry it out.
- [ ] Let the learner express intentions through Todos and goals without requiring them to manually calendar every action.
- [ ] Understand task, goal, commitment, recurrence, reservation and fixed-event types according to their actual meaning. Do not use a recurring Todo as a workaround for a missing allocation model.
- [ ] Offer a feasible plan, alternatives and explanations; do not pretend an impossible workload fits.
- [ ] Minimise the learner's planning burden: make routine, well-supported allocation decisions automatically using their standing preferences; ask only when a material conflict cannot be resolved from the available evidence and preferences.
- [ ] Infer likely engagement and planning-cycle boundaries from repeated, consented activity history (including common app login/start/stop patterns) where available; distinguish school days, weekends and holidays when supported by evidence.
- [ ] Treat login/online activity as weak behavioural evidence only: it must not silently create availability, prove readiness to study, infer sleep, or count work as completed. Preserve confidence, freshness, sample size, correction and opt-out.
- [ ] Decide when to prepare, activate and close a planning cycle using the learner's evidenced routine and useful planning lead time, rather than assuming midnight or the first login defines the day. Still account for the entire local day and overnight recovery.
- [ ] Demonstrate the allocator against a genuinely substantial, mixed workload across multiple subjects and work types, recurring commitments, long-horizon goals and several deadlines—not only a handful of tasks or the final one or two study hours. Include ordinary days, the full week and a longer horizon where goals require it.
- [ ] Show the total workload, total sustainable capacity, per-day and per-window constraints, and what remains unallocated or infeasible before choosing a plan. Do not use a small example to imply whole-life workload capability.

## B. Trade-offs: what to preserve, move, sacrifice and recover

- [ ] Treat scheduling as a finite-resource decision: giving time to one activity displaces another.
- [ ] Evaluate the consequence of acting now versus moving an activity to a named later opportunity.
- [ ] Distinguish an expiring/non-compoundable opportunity from progress that can compound across multiple opportunities.
- [ ] A fixed meeting with another person is time-bound; flexible reading or project progress is generally movable. Do not treat them as equivalent.
- [ ] Lesson consolidation is valuable and often time-sensitive, but is not automatically mandatory on the day taught. It may be displaced by a more consequential demand when the learning cost is acceptable and a credible recovery opportunity exists.
- [ ] If consolidation is deferred, carry the same unfinished work forward; do not erase it, duplicate it as a new obligation or pretend the delay is cost-free.
- [ ] Repeatedly deferring consolidation or another goal can accumulate learning/work debt and make future capacity insufficient. Detect the trend without treating one missed session as a crisis.
- [ ] Assess whether a proposed recovery slot is real, long enough, suitable, still useful, not already committed and not rejected by the learner. “Do it tomorrow” without checking these facts is not a recovery plan.
- [ ] Compare complete multi-day allocations where local task choices could make the week globally impossible.
- [ ] Avoid simplistic rules such as “homework always wins”, “revision always wins”, “earliest date always wins” or “personal projects are always optional”. The outcome must depend on actual consequences and constraints.
- [ ] If the evidence does not establish a defensible winner, show the alternatives and let the learner choose rather than inventing a universal weighted score.
- [ ] Explain what is sacrificed, why, what consequence follows and whether/how it can be recovered.

## C. Estimates, actual duration and adaptation

Keep these four quantities distinct:

1. The learner's estimate of how long the work will take.
2. NeuroNet's predicted duration.
3. Actual duration, measured by a timer or reported manually.
4. Preferred focus-session length.

- [ ] Accept manual actual-duration reports when no timer or stopwatch was used.
- [ ] Compare learner estimates and Scheduler predictions against actual outcomes separately.
- [ ] Adapt duration estimates from repeated, comparable observations and relevant task/subject context.
- [ ] Learn trends; do not overreact to one unusually fast or slow session.
- [ ] Make adjustments gradual and explainable. Preserve evidence and the previous estimate so changes can be audited.
- [ ] Learn the learner's preferred session length over time, while treating preference as evidence rather than an absolute restriction.
- [ ] Do not confuse a task's total remaining effort with the length of one focus session.
- [ ] A task finishing early releases time. Record actual duration, update remaining work, and reconsider the released time; do not assume the estimate is permanently wrong after one observation.
- [ ] A task taking longer triggers a consequence-aware replan. Do not silently cascade overruns into fixed commitments or essential recovery.

## D. Deadlines, targets and pace

- [ ] Keep an externally imposed deadline distinct from the learner's earlier target completion date.
- [ ] The learner prefers an ambitious target: ideally about a week before the external deadline where feasible, and no later than two days early as a planning aim where realistic.
- [ ] Treat the earlier target as a deliberate source of momentum and margin, not as an official deadline.
- [ ] Missing the learner target triggers reassessment of remaining work and capacity; it must not be reported as missing the external deadline.
- [ ] Do not repeatedly move the target simply to make the plan appear feasible.
- [ ] Do not leave all work until the last technically possible day when earlier progress would create useful margin.
- [ ] Treat early completion as protection against future disruption: when worthwhile and sustainable, allocate suitable work now so later capacity can absorb interruptions, overruns and newly appearing responsibilities. Do not automatically refill that capacity with more obligations.
- [ ] For weekly, seasonal or other long-horizon goals, calculate remaining progress against remaining suitable opportunities and realistic capacity.
- [ ] If the learner is ahead of pace, allow useful additional progress where its marginal benefit justifies the time. This may reduce future workload, create more free time, build skill or provide disruption margin.
- [ ] Do not stop productive work solely because a nominal daily quota has been met; equally, do not fill every spare minute automatically.
- [ ] Account for diminishing returns, task quality, fatigue, switching costs and competing goals rather than assuming unlimited benefit from extra work.

## E. Rest, recovery, recreation and productivity

- [ ] Treat rest and discretionary time as meaningful parts of the learner's life, not automatically as leftover time.
- [ ] Distinguish essential recovery (including adequate sleep), discretionary recreation/free time, short breaks, transitions and unallocated time.
- [ ] Do not systematically sacrifice sleep or essential recovery to make the plan fit. A plan that depends on chronic overwork is not feasible.
- [ ] Do not use generic wellbeing advice as a blanket veto against urgent, ambitious or productive work.
- [ ] During a genuinely demanding but temporary period, it may be reasonable to negotiate moving a personal-project reservation or reducing some discretionary recreation, provided essential recovery remains protected and the trade-off is explicit.
- [ ] Recognise that finishing work sooner can create more genuine rest later; do not assume work and rest must always be allocated in isolated fixed quotas.
- [ ] Assess cumulative load and patterns, not only the apparent reasonableness of one day.
- [ ] Break reminders (for example, a prompt after roughly 30 minutes of continuous screen work to stand, walk or get water briefly) are a candidate configurable behaviour to evaluate, not a universal forced lockout or scientifically guaranteed optimum.
- [ ] Do not assume every free hour is productive capacity, or that every planned work minute will be used perfectly.

## F. Reservations, preferences and learner negotiation

- [ ] Support learner-defined time reservations for recreation, personal projects, reading and other valued uses.
- [ ] Represent reservation firmness distinctly from the value of the underlying activity. A firm reservation is harder to displace than a soft preference, but neither is automatically sacred or worthless.
- [ ] Explain the concrete gain and loss before proposing to move a meaningful reservation.
- [ ] Offer credible alternatives and recovery proposals where possible.
- [ ] The learner's correction, intention and choice are valid inputs to planning.
- [ ] If the learner firmly rejects a proposed change and says not to suggest it again, respect that decision and stop repeating the same negotiation unless new material evidence changes the trade-off.
- [ ] Do not treat a learner's preference as an objective fact about capacity or completion; preserve the distinction.
- [ ] Do not repeatedly push a rejected recommendation or frame a legitimate choice as non-compliance.

## G. Allocations, sessions, breaks and parallel activity

- [ ] Allocate total work across days first; only then construct clock-time focus sessions where justified.
- [ ] Example: a two-hour study allocation may become several 20–25-minute sessions with breaks, or fewer longer sessions if continuity and evidence support that.
- [ ] Session length should reflect work type, natural stopping points, learner preference, observed outcomes, remaining time, continuity and switching/setup costs.
- [ ] Breaks and transitions consume real clock time and must be included in time accounting.
- [ ] Do not force a break at a universally fixed interval; evaluate reminders and let the learner configure or dismiss them.
- [ ] Permit parallel activity only in genuinely independent situations with real waiting periods. Account for interference and switching costs; do not treat overlapping demanding tasks as free multitasking.
- [ ] Handle early completion, overruns, interruptions and partial work without losing the original obligation or double-booking time.

## H. Evidence, explanations and learning from outcomes

- [ ] Keep source-owned facts authoritative: the Scheduler should not invent learning urgency, completion, task duration, deadline or progress.
- [ ] Preserve the evidence, assumptions, alternatives, selected allocation, policy version, learner choice and outcome behind each material decision.
- [ ] Be deterministic and reproducible for the same input snapshot and policy, while acknowledging genuinely incomparable values.
- [ ] Explain decisions in ordinary, precise language. Every important mathematical or algorithmic decision needs a human-readable translation.
- [ ] Preserve uncertainty. Unknown effort or availability is not zero and must not create false feasibility.
- [ ] Learn from repeated outcomes, not isolated anecdotes.
- [ ] Support later export and collaborative review of real decision histories. Compare the Scheduler's interpretation with the learner's judgement, identify systematic errors and replay historical periods.
- [ ] Evaluate proposed policy changes against the previous policy and simple baselines before adopting them.
- [ ] Historical replay must use only information that would have been available at each original decision point; do not leak future outcomes into past decisions.
- [ ] Auditability should support understanding and improvement, not become an excuse to delay useful product work or overwhelm the learner.

## I. How future design work must proceed

The learner's central design method is:

**Reconstruct realistic scenarios → determine defensible outcomes → calculate consequences → identify consistent decision rules → formalise the rules in mathematics and pseudocode → verify across scenarios → only then implement.**

Therefore:

- [ ] Do not start with arbitrary priority weights, a generic score or attractive pseudocode and then retrofit scenarios to justify it.
- [ ] Use concrete multi-day scenarios with explicit assumptions, workload quantities, deadlines, fixed events, availability, reservations, progress, estimates and uncertainty.
- [ ] Compare multiple plausible allocations, including what each one sacrifices and what future capacity remains.
- [ ] Challenge greedy urgency, static priority, even-spread, last-minute scheduling and maximum-work approaches where they fail.
- [ ] Derive a decision rule only after it survives the relevant scenarios; state where evidence is insufficient.
- [ ] Make every matrix, variable, threshold and branch explainable in ordinary language.
- [ ] Keep the design focused. Do not proliferate documents or features unless a real gap, contradiction or uncovered failure requires it.
- [ ] Review existing code and documentation to distinguish current behaviour from proposed behaviour; documentation must not imply that a proposed capability already exists.
- [ ] The present allocation pseudocode remains provisional wherever it has not been validated against scenario-derived outcomes.
- [ ] No production code, schema or UI changes before explicit learner approval of the complete design.

## Review ledger

For every requirement group A–I, the design review must record:
- the document section containing its operational rule;
- at least one scenario that exercises it;
- the expected outcome and the reasoning;
- any unresolved ambiguity or deliberate boundary;
- whether the rule is merely described, scenario-validated, or approved.

A requirement is not complete merely because it appears in this register. The register makes omissions visible; the scenario work proves whether the algorithm honours it.


## Review ledger — audit checkpoint, 21 December 2026

This is a progress snapshot, not an approval checklist. **No group A–I is marked complete.** The distinction between a documented rule, a scenario-tested rule and an implemented capability must be preserved.

| Group | Current design evidence | Status and remaining proof |
|---|---|---|
| A. Whole-life job | Reality model and Stage 3 define one shared multi-day time ledger, a finite whole-horizon search, a two-resolution scaling proposal, configurable learner preferences and a daily view derived from the selected allocation. | **Open.** Current implementation still sequences learning sessions by date; it does not allocate the complete set of schoolwork, goals, projects, reservations and discretionary time. |
| B. Trade-offs and recovery | Stage 2 defines unique opportunities, cumulative deadlines, recoverability, consolidation carry-over and reservation firmness. Stage 3 Sections 15–25 test competing allocations, baselines, candidate search, estimate adaptation, ahead-of-pace progress, sustainability, reservation negotiation and evidence-based resilience; Sections 23–24 integrate the horizon allocator with the daily choice layer and trace one end-to-end example. | **Partial.** Early/mid/clustered disruption, repeated deferral and rejected-reservation behaviour are now covered. A last-useful learning opportunity and rejected recovery slot are now tested; one incomparable learner-valued choice is demonstrated; a broader multi-day comparison with several interacting incomparable goals remains open. |
| C. Estimates and adaptation | Four time quantities are distinguished; Stage 3 includes a repeated-observation example (45, 31 and 32 minutes against a 30-minute Scheduler prediction) and a 30-minute overrun case. | **Partial.** A median-based gradual update rule is now specified, including context matching, uncertainty and separate learner/Scheduler estimates. The actual adaptation rate, evidence threshold and historical calibration remain open. |
| D. Deadlines, targets and pace | Stage 3 distinguishes the Wednesday artificial target from the Friday external deadline and tests target loss under disruption. | **Partial.** The two-day artificial-target margin, a feasible week-ahead target, and an ahead-of-pace stretch-work example are demonstrated. The diminishing-returns decision remains scenario-defined but not calibrated from historical outcomes. |
| E. Rest and productivity | Stage 2 separates essential recovery, discretionary recreation and breaks. Stage 3 includes a one-off project-reservation move with essential recovery protected, plus a repeated-demand warning. | **Partial.** A one-off demanding week is compared with repeated sacrifice; the 120-minute ceiling remains a scenario assumption, not a learned capacity model. A calibrated sustainable-capacity rule remains open. |
| F. Reservations and negotiation | The worked week preserves a firm Thursday project reservation; a separate case tests a proposed move, explicit rejection and the condition for reopening negotiation. | **Partial.** Rejection and materially new evidence are covered. A soft reservation now has a numerical partial-displacement case; a broader comparison across different reservation types and values remains open. |
| G. Allocations, sessions and parallel activity | Stage 3 separates day-level allocation from session construction and works a 90-minute allocation into four sessions with break accounting; current placement policy enforces whole-session interval fit and non-overlap. | **Partial.** Session construction and break accounting are demonstrated on paper; whole-life allocation and meaningful work-piece splitting in code remain unproven. One passive-wait parallel case is specified, but broader independence and interference tests remain open. |
| H. Evidence and evaluation | Existing code records plan revisions, source watermarks and decision provenance; Stage 3 defines per-scenario outcome records. | **Partial.** The current code tests data integrity and placement, not resilience quality. The no-future-leakage replay contract and baseline comparison are specified; executable historical replay, held-out evaluation and evidence-backed stress-set calibration remain open. |
| I. Scenario-first method | Stage 3 now includes numerical alternatives, disruption tests and direct comparisons against even-spread, latest-safe, static-priority and maximum-work baselines; an arithmetic error in the earlier case was corrected. | **Partial.** These baselines have been challenged against the shared five-day case; a tiny scratch model matched exhaustive and Pareto-DP frontiers. They have not yet been replayed across the complete scenario suite, and realistic search scaling and pruning proof remain open. |

### Implementation boundary established by source review

The following current modules were inspected at this checkpoint:

- src/tools/schedulerHorizonPlanningPolicy.js: sequentially builds each future date, excludes items already assigned earlier and records only whole sessions that obtain a real slot. It does not search competing complete-horizon allocations or apply disruption scenarios.
- src/tools/schedulerSessionPlacementPolicy.js: places whole sessions in the earliest suitable permitted interval; it does not split work or decide which goal should receive the time.
- src/tools/schedulerSourceAdapter.js: Todo deadlines are date-only signals without duration; recurring commitments are dated occurrences without authored time-of-day or duration. These projections do not themselves create timed placements.
- tests/schedulerHorizonPlanningPolicy.mjs, tests/schedulerHorizonScenarioMatrix.mjs and tests/schedulerSessionPlacementPolicy.mjs: exercise horizon sequencing, date and availability handling, DST, non-overlap, de-duplication and whole-session placement. They do not yet test the new whole-week trade-off or resilience outcomes.

This means the existing implementation is useful infrastructure, but **must not be described as already satisfying the whole-life allocation requirement**. This audit made no production code, schema or UI changes.


## Annotation trace — latest review

| Annotation | Operational interpretation | Where it is represented | Current status |
|---|---|---|---|
| Protection against future disruption is the central purpose of artificial deadlines and opportunistic early progress. | Prefer sustainable early completion when it creates later optionality; test timing and combinations of shocks; do not refill the margin automatically or claim universal protection. | Group D; Stage 2 Section 10; Stage 3 Sections 18, 24 and 25. | Worked scenarios and a stress-set method are specified. Real disruption magnitudes and reserve calibration still require learner history and replay. |
| The Scheduler should allocate across days/weeks like a chess engine and reduce the learner's cognitive load. | One whole-horizon decision engine must search complete allocations, compare their resilience and derive today's view from the selected plan. Routine decisions should be automatic when evidence and standing preferences resolve them. | Group A; Stage 3 Sections 21 and 23–24; Stage 2 Section 11 is explicitly the daily subroutine. | The design architecture and one end-to-end trace are specified. Current production code remains a sequential learning-session horizon planner, not the whole-life allocator. |
| The assistant should perform the detailed mathematical reconstruction and implementation-level audit while the learner scrutinises direction and decisions. | Continue the scenario calculations, source review, pseudocode and durable documentation without outsourcing routine analysis or repeated supervision to the learner; expose assumptions and invite high-level challenge. | Investigation method in the README and Group I. | Applied in this review. This is a working division of labour, not a Scheduler runtime rule. |

This trace supplements groups A–I; it does not mark any requirement complete or approve the design.


## Verification progress — reduced search model

A test-only reference harness now compares exhaustive enumeration against the pruned dynamic programme. It covers:
- a hand-worked mixed-deadline case;
- preservation of the current full-day run as future-relevant state;
- 100 deterministic generated cases;
- infeasible deadlines; and
- incomparable outcomes under componentwise comparison.

GitHub Actions passed all eleven harness checks and the complete zero-dependency suite (1,343 assertions, zero failures). The harness now includes fixed-capacity reservations, capacity/deadline monotonicity, deterministic replay, additive source-defined learning-window delay and a post-shock recovery comparison. This establishes equivalence only for the reduced model represented in the harness. It does not yet verify negotiable reservation firmness/consent, multi-cycle or resettable learning-debt state, duration uncertainty, full disruption recourse, goal semantics or the full Scheduler state. Those distinctions must be added before treating the pruning design as proven.
