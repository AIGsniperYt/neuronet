# Scheduler — consolidated learner feedback and binding design requirements

Status: **authoritative requirements register; all design and review work must be checked against it**
Last consolidated: 21 December 2026

This document consolidates the learner's feedback across the Scheduler redesign discussion and annotated review. It is not a claim that every requirement is already correctly implemented in the candidate algorithm. It is the durable checklist against which the design must be derived, challenged and reviewed.

## How this register must be used

The checkboxes below identify binding learner requirements; they are not a live implementation checklist. Current design coverage, scenario evidence, empirical calibration and production status are recorded separately in the final design trace at the end of this document.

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
- [ ] Do not repeatedly move the target simply to make the plan appear feasible.- [ ] Do not leave all work until the last technically possible day when earlier progress would create useful margin.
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


## Final design trace — 21 December 2026

The operational mapping is defined in [the final design contract](./09-final-design-and-defence.md#15-requirement-to-evidence-closure). This ledger distinguishes four different claims: a rule is specified; a worked case demonstrates it; empirical calibration is complete; production implementation exists. These must never be conflated.

| Group | Operational rule | Scenario evidence | Design status | Runtime / empirical status |
|---|---|---|---|---|
| A. Whole-life job | One source-reconciled workload and time ledger; whole-horizon allocation; daily view is a projection; coarse routine model | Reality model; Trials 11–13; routine/activity evidence contract | **Specified; scenario-supported** | Current code is not a whole-life allocator; routine inference and source contracts need implementation |
| B. Trade-offs and recovery | Cumulative feasibility, source-owned delay, recoverability, complete-trajectory comparison and ordered disruption replay | Trials 1–10 and 13; Stage 3 Sections 15–25 | **Specified; scenario-supported** | Personal disruption set and full replay require chronological data and validation |
| C. Estimates and adaptation | Separate learner/system/actual/remaining/preferred-session quantities; gradual context-matched updates | Trial 7; Stage 3 repeated-observation and overrun cases | **Specified** | Update thresholds/rates and capacity adaptation require historical calibration |
| D. Deadlines, targets and pace | External deadline distinct from learner target; pace diagnostics; early progress only when marginally worthwhile | Trials 1, 8, 12–13; Stage 3 target and ahead-of-pace cases | **Specified; scenario-supported** | Personal target/capacity behaviour requires learner review and replay |
| E. Rest and productivity | Essential recovery is hard; sustainable daily/horizon limits; unallocated time stays genuinely uncommitted | Trial 10; Stage 3 temporary/repeated sacrifice cases | **Specified; scenario-supported** | Individual capacity model and break-reminder policy require calibration |
| F. Reservations and negotiation | Firmness differs from activity value; firm move requires explicit consent; rejection is respected | Trial 6; Stage 3 soft/firm/rejected negotiation cases | **Specified; scenario-supported** | Consent and reservation state transitions require implementation tests |
| G. Allocation, sessions and parallel activity | Allocate first, place sessions second; breaks consume time; parallel work only when independent | Trial 11; Stage 3 session/parallel cases; Sections 23–24 integrated trace | **Specified; scenario-supported** | Existing production placement is narrower; integrated lifecycle not implemented |
| H. Evidence and evaluation | Decision provenance, understandable explanations, leakage-free replay, baseline comparison and honest uncertainty | Existing decision-trace audit; Stage 3 replay contract; reduced search harness | **Specified** | Full historical replay, held-out evaluation and source-level provenance remain unimplemented |
| I. Scenario-first method | Rules derived from concrete outcomes; no arbitrary universal score; state sufficiency and approximation limits explicit | Trials 1–13; baseline comparisons and reduced exhaustive oracle | **Specified; scenario-supported** | Realistic-scale benchmark and full-state verification remain implementation gates |

### Current implementation reality

The source review records that:
- `schedulerHorizonPlanningPolicy.js` sequences future dates and reserves whole sessions; it does not search competing complete-horizon allocations or replay disruptions.
- `schedulerSessionPlacementPolicy.js` places whole sessions in earliest suitable intervals; it does not decide whole-workload allocation or split work into meaningful pieces.
- `schedulerSourceAdapter.js` currently projects Todo deadlines as date-only signals without durations and recurring commitments as dated occurrences without authored time-of-day or duration.
- Existing tests cover date/availability handling, DST, non-overlap, de-duplication and placement mechanics, not whole-week trade-offs or full resilience quality.

The current application is useful infrastructure, not the proposed whole-life Scheduler. No production code, schema or UI changes were made in this design pass.

### Reduced search verification — exact scope

The test-only harness compares exhaustive enumeration with a pruned dynamic programme for its reduced integer-unit model. The recorded GitHub Actions run passed 11 harness checks and 1,343 assertions in the full zero-dependency suite. It covers generated small cases, deadline feasibility, fixed-capacity reservations, monotonicity, deterministic replay, source-defined delay cost and a limited post-shock comparison. It does **not** prove the full Scheduler state, reservation negotiation, uncertain duration, long-horizon goal semantics, full disruption replay or realistic production performance. The final design contract therefore makes safe state merging conditional on future-action equivalence and requires incomplete/approximate searches to be disclosed.

### Explicit remaining gates — not reasons to reopen the conceptual design indefinitely

1. Learner review and explicit approval of the consolidated design.
2. Source contracts for any facts current sources do not provide (notably Todo effort and timed commitment details).
3. Exhaustive small-instance verification for the implemented full state, plus adversarial lifecycle and disruption tests.
4. Realistic search runtime/frontier benchmarks and a safe bounded fallback.
5. Chronological, leakage-free calibration of duration, sustainable capacity and personal disruption evidence.

These are approval, implementation and empirical-validation gates. They do not justify inventing more abstract policy layers absent a concrete counterexample.
