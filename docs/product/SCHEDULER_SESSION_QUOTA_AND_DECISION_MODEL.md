# Scheduler session quotas and explainable decision model

**Status:** Owner-approved product direction captured on 19 December 2026. This is a design contract for the next learning-system and UX integration; it is not a claim that the quota engine or adaptive timing model is implemented.

## 1. The student's job and NeuroNet's job

NeuroNet should carry the cognitive burden of deciding what learning work deserves attention, assembling it into useful finite sessions, and keeping the next session ready. The student should mainly need to show up, start a prepared session, do the work and record the outcome through the existing learning workflow.

The student should not have to repeatedly choose Topics, select individual cards or questions, estimate how long each activity will take, construct a timetable, or decide what belongs in each study block. These are system responsibilities, subject to transparent controls and genuine learner constraints.

The default posture is that the learner is willing to make progress. NeuroNet should proactively identify and recommend worthwhile work, encourage a productive level of effort, and make starting the next session easy. It must not become passive merely because the learner has not configured every preference. It must also avoid coercion, shame, rigid quotas, or prescribing effort whose expected learning benefit no longer justifies its cost.

## 2. The student-facing interaction

The intended loop is:

1. NeuroNet maintains a pool of finite, prepared, claimable learning sessions.
2. It surfaces the best next session and a clear reason for recommending it.
3. The learner starts a session when convenient, or chooses another currently eligible prepared session.
4. NeuroNet controls the contents and purpose of the session. The learner focuses on completing the work rather than assembling it.
5. Completion updates the daily and weekly participation progress and contributes new learning evidence.
6. NeuroNet recalculates priorities, future work, workload and timing recommendations. The next useful session is ready.

A session is a bounded unit of meaningful work with a clear purpose and completion condition. It is not an arbitrary timer interval. Its size can vary with task complexity, observed learner patterns and the useful amount of work available.

### Session choice and ordering

| Rule | Intended behaviour |
|---|---|
| Default | Surface the system's recommended next session clearly. |
| Learner flexibility | Allow the learner to start any other currently eligible prepared session; sessions need not be tied to a fixed clock slot or forced into one universal sequence. |
| Genuine dependencies | Enforce only explicit, valid prerequisite or lifecycle constraints. Do not invent dependencies from a loose Topic association. |
| Session contents | NeuroNet selects and explains the work inside each session. The learner is not expected to build the block manually. |
| Start and stop | The learner can start, pause, leave and resume. An incomplete session does not count as a completed participation unit. |
| After completion | Show the next recommended session and updated quota progress. Do not silently mutate a session already in progress. |

## 3. Daily and weekly participation quotas

The primary participation target should be expressed in **completed learning sessions**, not minutes spent with the application open. The quota is intended to create a reliable habit of showing up and doing meaningful work; it is not a measure of mastery.

There are two connected levels:

- **Daily quota:** a recommended number of meaningful sessions to complete today.
- **Weekly quota:** the broader participation target that gives the learner flexibility across the week and prevents one unusual day from defining the whole week.

The weekly target is the stable aggregate objective. Daily targets are the suggested pace for reaching it, adjusted for the day, existing commitments, recent progress and remaining opportunities. They must not be treated as two additive quotas.

### Quota rules

| Situation | Intended behaviour |
|---|---|
| New learner / little history | Choose a modest, transparent starting target from the available workload. Mark confidence as provisional; do not demand configuration first. |
| Ordinary day | Recommend a reasonable daily session count while keeping the weekly target visible. |
| Busy or disrupted day | Reduce or redistribute the suggested daily pace where the remaining week permits. Do not turn a missed day into an accumulating debt or punishment. |
| Learner completes more | Credit the additional completed sessions to the weekly total and continue only while further work remains worthwhile. |
| Learner completes fewer | Preserve accurate progress, explain what remains useful, and recalculate the remaining weekly pace without guilt or streak-shaming. |
| No useful work remains | Do not manufacture sessions merely to fill a quota. Explain that the current worthwhile queue is exhausted. |
| Learner sets a limit | Respect the explicit constraint and show the resulting trade-off. |
| Learner has more time and wants more | Keep additional useful sessions available; do not impose a hidden default time ceiling. |

Quota values, session sizes and the relationship between daily pace and weekly total must be scenario-tested before numerical defaults are treated as settled. Avoid arbitrary universal session counts. The model should be calibrated from observed outcomes and reviewed over time.

A login by itself does not count as a completed session. Nor should a user be pressured to stay logged in to satisfy a target. Participation credit follows meaningful completed work under the session's completion contract.

## 4. Time is a preference or constraint, not the primary objective

Separate four concepts that must never be conflated:

| Concept | Meaning | Planning effect |
|---|---|---|
| Explicit unavailability | A time the learner confirms they cannot study, or a confirmed fixed event | Hard exclusion for that interval |
| Preferred study time | A learner-authored preference or a pattern inferred with sufficient evidence | Soft preference for recommendations |
| Productive capacity | An estimate of the amount of useful effort the learner can sustain under current circumstances | Guides workload and session sizing; not a hard limit by itself |
| Personal time ceiling | A maximum the learner explicitly chooses to impose | Hard cap while that setting is active; absent by default |

An unset personal time ceiling means **no user-imposed time limit**. A blank availability calendar means **flexible / not yet specified**, not “no study permitted”. The system may recommend a session without assigning a clock-time slot. It must not invent an exact start time or interpret missing time information as a refusal to study.

Explicit weekly windows and confirmed fixed events remain useful for learners who want precise scheduling. They are an optional way to constrain placement, not a prerequisite for receiving useful learning recommendations.

## 5. Adaptive timing and study-pattern learning

NeuroNet should gradually learn when and how the learner tends to work productively. It can use:

- when the learner opens the application and actually starts a session;
- preferred and repeated study windows explicitly selected by the learner;
- whether a session is started, completed, paused, resumed, abandoned or interrupted;
- session duration and the amount of work completed;
- learning outcomes after the session, including source-native Memory retrieval results and Exam Question marks, confidence and answering time where available;
- the learner's observed preference for one concentrated sprint or several distributed sessions;
- day-of-week and relevant workload context.

Do not treat a login as proof of study, a session start as proof of completion, or a longer session as proof of better learning. Timing preferences should be learned from repeated observations and learning outcomes, not raw activity volume alone.

| Observed pattern | Possible adaptation |
|---|---|
| Repeatedly starts and completes productive sessions in a particular window | Prefer recommending sessions near that window. |
| Often starts but pauses or abandons sessions at a particular time | Reduce confidence in that window or offer a shorter first session; do not assume the reason. |
| Completes a long sequence of sessions with good outcomes | Make a concentrated study block easier to follow, with sensible recovery suggestions. |
| Completes sessions more reliably when spread throughout the day | Surface separate recommended windows rather than one long block. |
| Too little or contradictory evidence | Keep timing suggestions neutral and clearly provisional. |
| Learner explicitly changes their preference | Honour the current preference immediately; historical observations may inform suggestions but must not overrule it. |

Recommended times are invitations, not appointments. The learner may complete sessions at other times without penalty. Notifications and reminders remain subject to explicit user controls and sensible frequency limits.

## 6. How the system decides what to do

The decision pipeline should be deterministic, inspectable and separated into stages. Do not collapse eligibility, priority, workload, quota pacing and time placement into one opaque score.

| Stage | Question | Example inputs | Possible result |
|---|---|---|---|
| 1. Candidate construction | What learning actions exist? | Due Memory reviews, Exam Questions, Topic links, unfinished session obligations | Candidate pool with source identity and evidence |
| 2. Eligibility | Is this action currently allowed? | Archived/out-of-scope state, explicit prerequisite, active reservation, already completed or invalid source | Eligible, blocked or excluded, with reason |
| 3. Priority | Which eligible action is most valuable now? | Due status, unresolved work, weak-area evidence, recent marks/retrieval, coverage gaps, confirmed assessment urgency, learner preference | Ordered actions with factor contributions |
| 4. Session construction | What bounded set of actions makes a useful block? | Priority, duration estimates, content complexity, session-size preference, repair relationship | Prepared, finite, claimable sessions |
| 5. Quota and workload | How much worthwhile work should be recommended? | Daily/weekly progress, remaining useful demand, productive capacity, readiness, commitments, diminishing returns and recovery | Daily pace, weekly target progress and additional worthwhile sessions |
| 6. Timing | When is this learner most likely to do the work productively? | Explicit availability, confirmed fixed events, observed start/completion patterns and outcomes | Recommended windows or unslotted flexibility |
| 7. Feedback | What changed after the learner acted? | Completion, pause/stop, Memory outcomes, Exam outcomes, elapsed time and learner corrections | Updated evidence, calibration and next decision |

Eligibility is a gate, not a negative priority score. A hard constraint must not be overridden by a large soft score. Conversely, missing optional information is not a hard exclusion.

### Priority factor interpretation

Every factor must identify the evidence it reads, the condition under which it applies, the numerical contribution or gate effect, and the plain-English explanation. A factor that does not apply should be distinguishable from a factor whose value is unknown.

| Signal family | Example interpretation label | Boundary that must remain explicit |
|---|---|---|
| Unfinished session obligation | “This work is unfinished from an earlier session.” | Preserve the exact source and obligation; do not duplicate it. |
| Due / overdue review | “This item is due for review.” | Use the source's actual due state; do not invent a due date. |
| Weakness / repair | “Recent results indicate this area needs repair.” | Explain the result and threshold; do not infer weakness from missing evidence. |
| Coverage gap | “This question has not yet been attempted in NeuroNet.” | This describes recorded NeuroNet exposure, not proof the learner has never seen it elsewhere. |
| Topic priority | “You marked this Topic as important / a weak area.” | Keep learner judgement distinct from observed performance. |
| Assessment urgency | “A confirmed assessment linked to this Topic is approaching.” | Require an active, confirmed, explicitly linked assessment. |
| Retention / retrieval risk | “The current evidence suggests this item may need retrieval practice.” | Show forecast availability, evidence count and uncertainty; do not present a provisional prediction as fact. |
| Breadth / repetition | “Another Topic has received less attention recently.” | Explain the balancing rule; do not let fairness override genuinely urgent obligations. |
| Prerequisite | “This action is waiting for a confirmed prerequisite.” | Only explicit directed prerequisite relationships may block eligibility. |

The exact parameters and weights remain owned by their policy implementations. This table defines how decisions should be explained; it does not invent new numerical weights or claim that every signal is already implemented.

## 7. Human-readable decision records

The underlying implementation can be a set of deterministic rules, thresholds and weighted comparisons. Its complexity should be made legible through a stable, reusable decision record rather than hidden in prose or raw object dumps.

Every consequential decision should retain, where applicable:

| Field | Purpose |
|---|---|
| Decision and policy version | Identifies the rule set that produced the outcome |
| Candidate / source references | Shows exactly which learning records were considered |
| Eligibility result | Says eligible, blocked or excluded |
| Gate results | Records which hard conditions passed or failed |
| Factor name and human label | Gives every parameter a readable meaning |
| Raw input and evidence reference | Shows what value was observed and where it came from |
| Threshold / weight | Shows the boundary or influence used by the policy |
| Contribution | Shows how the factor changed the result |
| Decision outcome | Selected, deferred, reserved, blocked, unslotted or omitted |
| Explanation label | One concise sentence stating why that outcome followed |
| Uncertainty / missing data | Makes unknown, provisional and low-confidence inputs visible |
| Evaluation timestamp | Establishes when the decision was made |

### Two views over the same decision

- **Learner view:** plain-English explanation of the outcome, the decisive signals and any important uncertainty. It should answer “Why this session?” and “Why not this other work?” without exposing an unfiltered parameter dump.
- **Developer / research view:** full values, weights, thresholds, policy versions, source references and intermediate results in a consistent table, with optional raw structured data for debugging.

The human-readable label must be generated from the actual condition and outcome, not added later as generic copy. The same decision record should support the learner explanation, developer inspection and export. No hidden explanation should contradict the actual branch taken.

Historical decision snapshots remain append-only for audit and research. They preserve what the system knew and why it acted at that time; they must not freeze the live learner model, adaptive parameters, policies or future recommendations.

## 8. Validation matrix

Before adopting numerical quotas or adaptive timing rules, evaluate the real policies through deterministic scenario matrices and compare them with simple baselines.

| Scenario | Required result |
|---|---|
| New learner, no history, no time configuration | Useful starter sessions and a provisional quota; no setup dead-end |
| Learner leaves time ceiling blank | No user-imposed duration cap |
| No weekly windows configured | Work remains recommendable and claimable without fabricated clock slots |
| Learner has a large amount of free time | More worthwhile sessions can be offered while diminishing returns and recovery remain visible |
| Explicit hard unavailability / confirmed event | No session is placed in the blocked interval |
| One long after-school sprint | Several finite sessions can be completed consecutively, with recovery guidance that is not a forced cooldown |
| Distributed study preference | Sessions can be spread across recommended windows and completed independently |
| Missed daily quota | Weekly pacing adapts without punitive debt or shame |
| Extra sessions completed | Daily and weekly progress update without counting mere logins |
| Genuine prerequisite remains unsatisfied | Only the dependent action is blocked; unrelated eligible work remains available |
| Poor, strong or contradictory outcome evidence | Quota, priority and timing adaptation remain bounded and explainable |
| No useful candidates remain | Do not create filler sessions to satisfy a number |
| Sparse or biased timing observations | State uncertainty and avoid overfitting the recommendation |

The test suite should verify both the numeric outcome and its explanation label. Boundary cases must assert the reason a decision changed, not only that an array contains the expected item.

## 9. Implementation boundary

This document records the intended student experience and explanation contract. It does not claim that daily/weekly session quotas, a claimable global session pool, learned study-time preferences, or the complete human-readable decision inspector are implemented.

The current Scheduler UX delivery is an initial control-room improvement: it surfaces existing Topic recommendations and saved sessions, makes specialist controls easier to find, and retains exact overrides. The global quota and adaptive timing model requires a coordinated learning-engine contract and must be integrated when that engine workstream is ready. UX must consume the engine's decisions rather than duplicate its priority or workload logic.
