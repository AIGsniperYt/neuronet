# Integrated Scheduler–Todo–Learning Allocation Contract

Status: **final integrated design candidate for learner review; no production implementation authorised by this document**
Authority: this document closes the integration contract between Todo obligations, learning/topic coverage, whole-horizon allocation, and exact session placement. Read it together with `09-final-design-and-defence.md` and `10-practical-next-action-and-deferral-policy.md`. Where this document gives more specific integration rules, it governs those interfaces. It is intended to be the final design handoff, not a new invitation to expand scope.

## 1. The product in one sentence

NeuroNet takes every real obligation and learning need, determines what meaningful progress is required and by when, shares the learner's genuinely usable time across all of it, selects the best work for each opportunity, constructs short suitable sessions inside actual time windows, and continuously replans from real outcomes.

The learner should not have to operate separate Todo, revision, topic-coverage and calendar planners. They should be able to capture a task, receive learning content from the learning system, declare when they are unavailable, and then see a coherent answer to:

- What matters across the coming days and weeks?
- What should I do in the next suitable opportunity?
- What is a sensible amount to attempt?
- When should I start longer work?
- Which topics need attention to maintain coverage and retrieval?
- Does the work genuinely fit the time available?
- If it does not fit, what exactly must change?

The system must be useful in ordinary manageable life. It must not claim impossible certainty, but it must not use edge cases as an excuse to avoid making a good practical recommendation.

## 2. The unified architecture

There is one allocator and one capacity ledger. Todo, learning, exams and commitments are source adapters, not independent schedulers.

```
Source records
  ├─ Todo tasks and recurring commitments
  ├─ Learning targets, topic records and retrieval evidence
  ├─ Exam/question practice and marked outcomes
  ├─ Goals/projects/milestones
  └─ Availability, reservations and learner preferences
          ↓
1. Reconcile identity, authority, progress and remaining demand
          ↓
2. Build meaningful work units and topic-level learning demand
          ↓
3. Build dated availability + sustainable capacity ledger
          ↓
4. Test cumulative feasibility and latest safe starts
          ↓
5. Allocate work across days and topic coverage windows
          ↓
6. Select today's next useful action from that same allocation
          ↓
7. Pack allocations into real, short, suitable clock-time sessions
          ↓
8. Record actual progress, update estimates and replan
```

A task is never counted once as a Todo and again as a Scheduler obligation. A learning target is never counted once as a topic requirement and again as an independent review obligation. A session is an allocation of existing demand, not new demand. The same minutes cannot be sold to two tasks.

## 3. Canonical obligation model and Todo integration

### 3.1 Todo remains the source of truth

Todo owns task identity, title, notes, user-entered deadline, importance, completion state, recurrence and learner edits. Scheduler reads a projection and returns allocations/recommendations. It does not silently rewrite a Todo's due date, importance, recurrence or completion status.

Every Todo task maps to exactly one canonical obligation while outstanding. Its canonical identity is `(source, sourceId)`. Repeated projections update that obligation; they do not create another copy.

A Todo task is schedulable only to the degree its data supports. Missing duration is **unknown**, not zero. A date-only due date is a deadline boundary, not an appointment. An ordinary low-stakes reminder may remain an unscheduled Todo and should not be forced into the allocator.

### 3.2 Required Todo-to-obligation projection

| Field | Meaning | Rule |
|---|---|---|
| `sourceId` | Stable Todo task ID | Required; never derive identity from title |
| `title` / `notes` | Learner-authored task description | Preserve source text |
| `status` | Open, in progress, blocked, done, cancelled | Source-owned |
| `dueAt` / `dueDate` | Exact or date-only external boundary | Preserve precision and timezone; do not invent time |
| `targetAt` | Optional learner target | Never report as external deadline |
| `importance` | Learner-declared importance | Unknown remains unknown |
| `estimatedRemaining` | Learner or system estimate of work remaining | Unknown is explicit |
| `estimateRange` | Lower/central/upper plausible effort | Preserve uncertainty |
| `workType` | Focused, light retrieval, admin, practical, etc. | Controls window suitability |
| `minimumChunk` | Smallest meaningful session | Must be learner/source validated |
| `divisibility` | Divisible at named boundaries or indivisible | Never split merely to fill a gap |
| `continuity` | Maximum interruption / contiguous requirement | Enforce in placement |
| `prerequisites` | Actual blocking dependencies | Generic associations are not dependencies |
| `completionRule` | What counts as done | A timer ending is not completion |
| `progress` | Completed units / remaining units | Partial work updates the same task |
| `provenance` | Learner, source, estimate model, timestamp | Every derived fact is explainable |

The first implementation may expose a small set of optional Todo fields: estimated duration, minimum session/chunk, work type, and a structured next step. Existing tasks without them continue to work; they are simply less precisely schedulable.

### 3.3 What to do with an unestimated Todo

The allocator must not pretend every Todo can be scheduled. Use this decision:

1. If the task is a simple reminder or has no meaningful time consequence, keep it visible in Todo without consuming timed capacity.
2. If a deadline or dependency makes the task material, but duration is unknown, create a short scoping/estimate action when that action can be done meaningfully.
3. If the learner supplies an estimate, use it as a learner estimate, not established truth.
4. If comparable history exists, create a separate Scheduler prediction and uncertainty range.
5. If uncertainty could change whether the deadline is feasible, mark feasibility conditional and request the smallest missing fact.
6. If uncertainty cannot change the choice, schedule conservatively and disclose it.

A task can therefore be present in the workload ledger without being assigned a fabricated number of minutes.

### 3.4 Recurring commitments

A recurrence rule generates dated occurrences. It does not by itself generate a fixed clock-time block.

- If the source contains exact start/end times, project a fixed interval.
- If it contains a duration but no time, project a dated workload obligation, not an appointment.
- If it contains neither, preserve the occurrence as an unscheduled responsibility until the learner supplies the missing detail or it is irrelevant to allocation.
- Completed/skipped occurrences follow Todo's source rules; do not backfill old occurrences as new overdue work.
- A commitment's occurrence ID is stable across replans.

The current source adapter explicitly projects Todo durations as null and recurring commitment time/duration as null. This contract therefore identifies required source work; it does not claim the current adapter already supplies it.

## 4. Learning demand: topic coverage and retrieval are related but distinct

The learning system owns learning evidence and retrieval rules. Scheduler owns the distribution of available time. Topic coverage is the bridge between them.

For each subject, maintain a topic map containing the learner's required curriculum/content scope and the source-owned learning state for each topic. A topic may have:
- not yet encountered / newly taught;
- captured but not yet understood;
- understanding or reconstruction in progress;
- retrieval due / retrieval window open;
- secure enough for maintenance;
- weak or recently failed;
- awaiting application / exam practice;
- excluded or not currently in scope.

These are not universal mastery labels. They are projections of source evidence and should retain the underlying evidence. The Scheduler must not infer mastery from elapsed time, number of sessions, or a task being ticked off.

### 4.1 Topic work units

Topic-level work is created only when a source or learner defines a real learning action. Examples:
- reconstruct a just-taught concept from memory;
- answer a bounded set of retrieval prompts;
- diagnose and repair a specific misconception;
- complete and mark a set of exam questions;
- revisit only failed retrieval items;
- explain/apply a concept in a new context.

Each unit has a clear completion rule and source link. A session may advance several related topic items only if the source records the progress separately and no learning evidence is double-counted.

### 4.2 Coverage is a time-distribution constraint, not a quota

The aim is not to touch every topic every day. The aim is to prevent important topics from disappearing from the plan while urgent homework consumes all capacity.

For topic (i), let:
- (D_i) = next source-recommended retrieval boundary or useful learning window;
- (L_i) = latest safe start for the next meaningful retrieval action;
- (R_i) = remaining meaningful retrieval/application work currently justified by evidence;
- (S_i) = source-provided consequence of delaying beyond its preferred window;
- (E_i) = evidence state (recent success, partial success, failure, uncertainty);
- (P_i) = learner-endorsed scope/priority.

The scheduler must not invent (D_i) or (S_i). They come from the learning source. Where only a due point exists and no expiry/consequence is provided, the item remains due/visible but is not treated as an irreversible deadline.

For every topic, test whether postponing its next action to the next suitable opportunity changes:
- source-owned retrieval outcome;
- the chance of maintaining coverage across the horizon;
- a milestone or exam preparation target;
- a future bottleneck or the feasibility of the remaining topic set.

If postponement changes none of these materially, the topic is flexible. If postponement removes the last useful opportunity or causes several topics to cluster into the same future window, it becomes an earlier allocation candidate.

### 4.3 Coverage balance without a black-box topic score

Do not use a single weighted score such as `urgency + weakness + importance + recency`. Those quantities have different meanings and source authority.

Use this explicit ordering:

1. **Source-critical retrieval:** a source-owned expiry or stated high-consequence learning window is protected according to its own rule.
2. **Failed/weak evidence repair:** if a retrieval result identifies a gap, schedule the smallest useful repair and retest according to the learning source.
3. **Newly taught content:** capture/reconstruct newly taught material while it is still a live learning obligation, without assuming every new topic needs the same duration.
4. **Latest-safe-start coverage:** select topics whose next meaningful action must begin now to avoid a future cluster or missed milestone.
5. **Maintenance:** schedule topics whose maintenance window is approaching, but only at the amount the source recommends.
6. **Flexible enrichment/application:** use remaining suitable capacity where it advances an endorsed goal and does not displace a more consequential obligation.

Within one class, compare like with like: same source consequence, same boundary type, or same goal. If two topics have incomparable consequences and neither learner preference nor source rule resolves them, preserve the alternatives rather than manufacturing a universal ranking.

### 4.4 Coverage across a rolling horizon

For every planning horizon, produce a coverage ledger:

| Topic | Last meaningful evidence | Next source window | Latest safe start | Planned action | Status |
|---|---|---|---|---|---|
| Topic A | Retrieval success/failure and date | Source-owned | Calculated from suitable opportunities | Specific unit/session | Protected / planned / flexible / blocked |
| Topic B | New lesson captured | Source-owned or unknown | Calculated if meaningful | Reconstruct / retrieve | Planned / due / unknown |
| Topic C | Application evidence | Milestone-owned | Calculated | Exam question / application | Planned / flexible |

Coverage is assessed by **whether justified actions are placed before their relevant boundaries**, not by equal minutes per topic or a percentage of topics touched.

At each horizon boundary:
- no source-critical item may disappear silently;
- weak topics must remain visible until the learning source records adequate evidence;
- secure topics may move to maintenance at the source's direction;
- newly taught content must be captured as a learning obligation if the learner/source says it is in scope;
- optional topics may remain unallocated when capacity is better used elsewhere;
- unallocated does not mean forgotten; it must have a reason and a re-entry condition.

The scheduler should avoid both extremes: repeatedly drilling the same weak topic while neglecting the rest of the syllabus, and shallowly touching every topic without enough retrieval to produce evidence.

### 4.5 Interleaving and switching

Interleaving is useful only when it serves learning and the session context supports it. It is not a command to switch subjects every few minutes.

- Keep one coherent activity within a focus session unless the learner/source explicitly defines a mixed set.
- Across sessions, avoid repeatedly allocating all available time to one subject when other in-scope topics have earlier learning boundaries or latest-safe-start risks.
- Prefer a different subject/topic after a natural session boundary when alternatives are materially equivalent and switching has low cost.
- Do not break a deep task into fragments solely to achieve visual variety.
- A topic can receive multiple short sessions across the week when those sessions correspond to meaningful retrieval/reconstruction events, not arbitrary slices.

### 4.6 Explicit coverage constraints and topic selection procedure

The topic map becomes an allocation constraint only when a topic has a justified next action and a real boundary. For each active topic (i), the learning source (or an explicitly learner-approved curriculum goal) supplies a finite set of due work units (Q_i), each with its own completion evidence and latest useful boundary (D_{iu}). The allocator chooses binary placement variables (x_{iub}), where (x=1) means work unit (u) for topic (i) is allocated to suitable bucket (b).

A required unit is covered when:

[
sum_{b le D_{iu}} x_{iub} = 1
]

subject to:
- the unit is placed no earlier than its prerequisite/eligibility boundary;
- it is placed in a suitable work-type window;
- its minimum meaningful chunk and continuity rules hold;
- the same unit is not allocated twice;
- the shared daily and horizon capacity constraints hold.

For a multi-session unit, use a set of learner/source-approved subunits and require each subunit exactly once; do not use fractional (x) to disguise arbitrary fragmentation. If the source says the next retrieval is due in a window rather than by a hard expiry, the allocation outcome records on-time, deferred-with-source-meaning, or overdue according to that source's semantics. It is not silently converted to a hard deadline.

**Topic selection at each planning revision:**

1. Materialise all source-required topic actions that are currently eligible or become eligible within the horizon.
2. Remove completed, cancelled, out-of-scope and prerequisite-blocked actions from the schedulable set; keep blocked ones visible with their unblocker.
3. For each remaining action, calculate its latest safe start by testing whether all remaining obligations can still fit if the action is postponed to the next suitable opportunity.
4. Protect source-critical actions whose postponement has a source-defined consequence.
5. Protect actions whose latest safe start has arrived, including newly taught content whose source says prompt reconstruction is useful.
6. Among actions with equivalent boundary status, prefer the one that closes a documented coverage gap or repairs recent failed evidence; do not use topic popularity or a hidden weighted sum.
7. If capacity cannot cover all source-required actions, expose the exact uncovered topic units and the shared capacity shortfall. Do not claim syllabus coverage or silently sacrifice a topic.
8. If no source/learner coverage boundary exists for an otherwise in-scope topic, do not invent a review frequency. Keep it in the coverage map as “no next action defined” and ask for a target only if that missing target changes a real decision.

For a curriculum-wide target such as “complete a first pass of all currently taught topics before the mock”, the learner or curriculum source defines the topic set and target boundary. The planner creates one meaningful first-pass unit per topic (or source-defined units), computes the capacity required to cover the set, and schedules those units across the horizon. It must not equate “touched once” with mastery: first-pass coverage and durable retrieval remain separate outcomes.

This makes coverage measurable without arbitrary quotas. At any point, NeuroNet can report: topics with required actions completed by their boundary; topics with actions planned; topics whose latest safe start has arrived; blocked topics; and topics with no defined next action. That is a real coverage account, not a misleading percentage based on equal topic counts or minutes.

## 4A. Topic-native learning record and permanent coverage campaign

This section makes topic identity native to every relevant learning activity. A topic must not be trapped inside a separate “Topic revision” tool or become invisible when the learner studies through homework, exam questions, Memory, lesson consolidation or another study block.

### 4A.1 One topic identity across all learning modes

Maintain a canonical topic catalogue for every in-scope subject. Each topic has a stable ID, subject, syllabus/curriculum position where known, parent/child relationships where useful, aliases, scope status and links to prerequisite topics. The learner must be able to inspect the complete subject map and correct it. Do not assume every subject has the same hierarchy or that topic names are unique.

Every learning activity/session/work unit can link to:
- one topic;
- several topics, where the work genuinely spans them;
- a skill/concept that maps to one or more topics;
- no topic yet, if the work is exploratory or its scope is not known.

This applies equally to:
- lesson consolidation and newly taught content;
- homework and assignments;
- ordinary study blocks;
- topic revision;
- Memory retrieval;
- exam-question attempts and marking;
- practical/application work;
- supercurricular learning when it genuinely develops a curriculum topic or related skill.

A study block is therefore a container for an activity, not a separate kind of learning evidence. The block can hold several bounded activities, each with its own topic links and outcome. A single block spanning three topics must not be recorded as three full successful revisions merely because all three IDs are attached.

### 4A.2 Topic activity ledger

For each topic, derive a chronological activity ledger from the source events. Preserve event provenance; do not replace source records with a single mutable “last studied” field.

Each event should carry, where applicable:
- stable event and source IDs;
- topic IDs and subject;
- activity mode (lesson, reconstruction, homework, retrieval, exam question, marking/feedback, explanation, application, practical, supercurricular, other);
- event time/date and whether it was app-recorded, learner-reported or imported;
- work attempted and completion/progress outcome;
- duration if observed or confirmed, clearly distinguished from estimated duration;
- retrieval result/confidence where an actual retrieval occurred;
- marks/errors/misconceptions where the relevant source provides them;
- evidence quality and source version.

From this ledger, compute distinct topic timestamps and outcomes:
- **last meaningful contact:** latest confirmed or learner-reported learning activity linked to the topic;
- **last lesson/new-content exposure;**
- **last reconstruction/explanation;**
- **last retrieval attempt and its result;**
- **last successful retrieval** (only when source evidence supports success);
- **last exam/application practice and result;**
- **last feedback/repair action.**

Do not collapse these into one date. “I did homework on this topic yesterday” is evidence of contact, not proof that the learner can retrieve it. “I attempted a question and got it wrong” is evidence of an attempt and a gap, not successful revision. A timer alone is not evidence of topic coverage. Offline work can be added as learner-reported evidence and labelled accordingly; absence of app telemetry must never be treated as proof that no study occurred.

The topic overview should answer, at a glance: when it was last meaningfully touched, in what way, what the last genuine retrieval showed, what remains weak/uncertain, and when the next useful action is due. The learner can open the evidence trail behind every summary.

### 4A.3 Permanent rolling memory campaign

The system maintains an ongoing campaign for all in-scope topics, not a finite checklist that disappears once each topic has been revised once.

The campaign's purpose is durable, usable knowledge over time. It continuously:
1. incorporates newly taught or newly added topics;
2. ensures first-pass understanding/reconstruction is completed where required;
3. schedules retrieval and application according to the learning source's evidence and retention policy;
4. revisits weak or failed material with an appropriate repair action;
5. lengthens or shortens review intervals only when observed outcomes support calibration;
6. keeps secure topics in maintenance rather than repeatedly over-practising them;
7. rotates attention across the whole in-scope curriculum so that urgent homework does not permanently starve older topics;
8. reports topics with no recorded evidence, overdue source actions, weak evidence, secure maintenance status and no defined next action.

“Oldest topic first” is a useful candidate-generation signal, not the entire decision rule. The next review should consider:
- time since the last **successful retrieval**, not merely time since any activity;
- source-predicted retention/forgetting risk and uncertainty;
- observed retrieval quality and confidence;
- whether the last event was exposure, practice, successful recall or repair;
- source-owned next-review window and intended retention horizon;
- topic importance/syllabus scope and upcoming assessment;
- prerequisites and whether a more foundational gap should be repaired first;
- the number of other topics whose review windows are converging;
- available session length and the minimum meaningful retrieval set.

A topic with yesterday's homework but no successful retrieval may still need a retrieval check. A topic successfully retrieved yesterday should not automatically be repeated just because another topic is older by calendar date. The learning source's retention model and actual evidence decide.

The scheduler asks the learning source for a finite, meaningful retrieval/repair unit and its due window. It does not invent a review interval or generate an endless generic “revise Biology” task. The rolling campaign is permanent, but each individual session is bounded and has a completion condition.

### 4A.4 Selecting today's revision across all subjects

At each planning revision, obtain eligible next actions for every in-scope subject/topic. Build a candidate set containing source-defined retrieval, reconstruction, repair and application actions. For each candidate, retain its topic, evidence, due window, latest safe start, estimated effort range, minimum useful session and suitable work type.

Then:
1. protect hard deadlines and source-critical learning boundaries according to their authority;
2. protect failed/weak-topic repair and topics approaching latest safe start;
3. compare source-predicted retention risk and last successful retrieval across the remaining topics;
4. detect review-window clustering and distribute work before several topics become simultaneously urgent;
5. choose a small coherent set that fits the learner's next available focus session;
6. across the rolling horizon, check that the selected subject does not monopolise capacity while other in-scope topics have more consequential review windows;
7. retain a visible backlog/coverage explanation for every topic not selected.

The learner should see recommendations such as “Biology — retrieve the transport mechanism without notes; 15 minutes; last successful recall 11 days ago; review window is approaching” rather than an opaque score or a generic subject label. Dates and risk statements must come from actual records/model outputs.

### 4A.5 Topic coverage is not the same as syllabus mastery

Report separate states:
- curriculum/topic scope recorded;
- content encountered/captured;
- meaningful study contact recorded;
- retrieval attempted;
- retrieval evidence secure/weak/failed/unknown;
- application/exam evidence recorded;
- next maintenance action due.

A permanent campaign cannot promise that every topic is “solid” merely because each appears in a schedule. It can systematically maintain opportunities, measure retrieval and application evidence, identify weak areas and adapt the next action. Mastery claims require the learning source's evidence threshold.

### 4A.6 Topic learning algorithm

The unit of evidence is a **learning objective/source item**, not a whole Topic score. Project each Topic as `(exposure, reconstruction, retrieval, application, openRepairs, retention, nextActions)`. Keep each dimension and its evidence references separate.

An activity event records `sourceId, actionId?, topicIds, objectiveIds, mode, time, provenance, progress, outcome, confidence, errorIds`. A schedulable action records `actionId, objectiveIds, mode, prerequisites, due/window/consequence, effort/uncertainty, completionRule, evidenceRefs, backingTodoIds`. IDs stay stable while an obligation is open; a Topic ID alone never identifies a work unit.

**Retention math.** Reuse the Memory exponential survival model (`retentionPredictionModel.js`): `S(t|λ,m)=exp(-λt/m)`. An `easy` result contributes `S(t)` (right-censored); a `kinda`/`didnt_know` result over `(L,U]` contributes `S(L)-S(U)`, with `kinda` weighted 0.5 as a provisional lower-quality observation. The posterior uses exactly 320 evenly spaced log-rate points, inclusive, over normalized rates `[10^-6, 100]`; the normalization time `m` is the median positive duration among the fitting observations. The endpoints and point count are fixed by policy version, not caller-configurable. Each log-rate point gets `logLikelihood + logPrior`; normalize with log-sum-exp so grid weights sum to one. The prior is `Normal(log λ_pool, 0.7²)`, where `λ_pool` is the existing exponential MLE over same-kind/subject/action peer observations, excluding the target. A pool is eligible only with at least 3 effective observations (sum of observation weights) and at least one right-censored and one interval-failure observation. Without an eligible pool, fit the target only under the same sufficiency rule; otherwise return `unavailable`. With a pool, sparse target observations update that prior; an anchor-only target uses the prior distribution and peer median duration as the grid scale. Predict the grid-weighted mean and weighted 10th/90th percentiles of recall. Exclude future events. The grid, prior width, evidence threshold and partial weight are fixed by policy version, not caller-configurable. This is a provisional, calibratable model, not a fact about the learner; calibration replay must assess coverage and proper scores before it may affect scheduling.

For a source/learner target `τ`, use the earliest suitable opportunity where the posterior 10th-percentile recall falls below `τ`; this is the 90% credible lower-bound trigger and needs no separate risk-tolerance knob. Respect an earlier source due point. Example: with `τ=.8`, point half-life `h=6d` crosses at `t=h·log2(1/τ)=1.93d`; `h=42d` crosses at `13.5d`. Thus identical elapsed time produces different actions from observed retention. `τ` comes from the source, mapped assessment target, or learner setting. If no target or source due point exists, forecast is informative but does not create a maintenance task.

**Application math.** A marked attempt contributes at most one sample for each mapped objective: sum only the marked parts explicitly mapped to that objective, then set `r_k=Σawarded/Σavailable`. If no mapped marked parts exist, use explicitly mapped marked criteria; never also count both representations for the same attempt. An unmarked attempt is retained as history but contributes no numeric sample. Preserve marking status/source; until chronological replay establishes different reliability weights, both learner- and externally-marked samples have unit attempt weight and their provenance remains visible. Use `Beta(1+Σr_k, 1+Σ(1-r_k))` with a uniform `Beta(1,1)` prior per objective. A distinct attempt ID is idempotent and contributes once. Retain all repeats in history, but for prediction use only the latest attempt for the same question ID, content version and exact mapped part/criterion set; this conservative rule avoids counting repeated exposure as independent evidence until dependence is calibrated. Other question/version scopes contribute separate samples under the provisional independence assumption. Compare its posterior mean/uncertainty with an explicitly mapped assessment or learner target; without a target, report the estimate but do not infer weak/secure application or create extra work. Never mix application with recall or count task completion as a mark.

**Objective identity and action rules.** A learning objective is a stable, independently assessable outcome, distinct from both its Topic and the source record that supplies evidence. Create a separate objective record only when outcomes must be distinguished or joined across source items—for example, one question part tests multiple separately repairable skills, several Memory items test the same outcome, or a prerequisite/progress boundary must be tracked independently of the Topic. Otherwise keep the source item as the evidence/action unit; do not manufacture an objective record merely to make every item look objective-level. A source ID may also serve as an objective ID only when the source explicitly declares a one-to-one mapping to one independently assessable outcome. A Memory target or Exam question/part is not presumed atomic merely because it has a stable ID.

Objective links are explicit, many-to-many mappings. Topic membership, titles, proximity in a lesson, question-level marks, and Todo completion never infer an objective link. Memory evidence stays attached to its `(target.kind, target.id)`; Exam evidence stays attached to its question, part, or criterion; lesson and Todo records stay attached to their own source IDs. A source may additionally map those records to `objectiveIds`. An unmapped event can update source-item history and support source-owned work, but cannot update an objective's retrieval/application state or close its repair. A whole-question score must not be copied to every objective associated with its parts; use only the marked part/criterion outcomes explicitly mapped to each objective. A lesson event without objective IDs records exposure only. A Topic link remains useful for grouping and coverage display, never as a substitute for objective identity.

For each explicitly identified new lesson objective with no reconstruction evidence, create one bounded reconstruction action for the next suitable learning opportunity. A failed/partial retrieval or marked application result creates one repair action keyed to its source event and objective; only matching source-confirmed repair/retest evidence closes it. Completion of a Todo that backs the action proves the Todo's completion rule only; it closes learning repair only if the linked source records the required matching learning evidence. Memory `nextReview` and assessment-mapped Exam actions create their own due work, even if no objective mapping exists. A calibrated risk forecast changes the due boundary only when a source/learner/assessment target exists; otherwise it informs explanation and the existing source due point remains authoritative. If no concrete item/action exists, report `no-action-defined`; do not create “revise Topic”.

Every generated action ID is a deterministic tuple of action kind, authoritative source type/ID, source event or due-boundary ID, and objective ID when one exists. Replanning the same still-open source action preserves its ID; changing title, Topic association or plan revision does not create another action. A new failure event creates a distinct repair action, even when an older repair exists. A repair closes only on source evidence explicitly linked to that repair's cause and satisfying its recorded completion rule; unrelated later success, parent Todo completion, elapsed time, or Topic-level success never closes it. If source state cannot establish whether the completion rule was met, the action remains unresolved/unknown rather than being inferred complete. Source due actions remain owned by their source: a Memory review action is complete only when the Memory source advances/records that review, and assessment work is complete only under the mapped question/marking rule.

Generate actions by these rules:

| Evidence | Next action |
|---|---|
| New content with a source/learner-defined objective and useful window | Acquisition/reconstruction; completion requires the defined reconstruction evidence |
| Mapped failed/partial retrieval or unresolved misconception | Targeted repair, then a retest of that same objective/error |
| Source due point or posterior lower-bound crossing `τ` | Retrieval/maintenance for the due source item |
| Recall meets target, mapped application does not | Application/feedback, not another easy recall |
| Evidence/model missing | Keep visible as unknown; no generic revision action |
| All source actions secure or not due | No Topic session |

Task completion proves work-unit completion under Todo rules, not learning success. Exact `backingTodoId` mapping means one shared workload item; Topic links alone do not deduplicate. A linked Memory/Exam outcome updates only its mapped objective. Allocate Todo, Memory, Exam, lesson, repair, and maintenance actions together across all subjects; never append a separate Topic budget.

**Joint decision rule.** A plan's comparable outcomes are: external deadline misses, source-window misses, mapped assessment work left after its boundary, unresolved repair actions, recovery/sustainability violations, and reservation loss. Do not assume a planned study action improves marks; only observed outcomes update learning state. Compare complete plans with document 09's Pareto rule. `P1` dominates `P2` only if it is no worse on every comparable outcome and better on one. For every candidate action, compare the best frontier with it placed now to the frontier with it deferred to its next suitable opportunity. Its latest safe start is the last opportunity that preserves feasibility and every protected outcome. Among equivalent plans, prefer more fully completed due actions from distinct Topics; never award coverage for partial contact. Then apply scoped learner preferences and stable IDs as tie-breaks.

Current implementation slices: `objectiveEvidencePolicy.js` projects only explicit objective mappings and distinct evidence modes; `objectiveActionPolicy.js` creates stable reconstruction, Memory repair/retest, due retrieval, mapped Exam repair, and target-qualified application actions. It closes only from matching source evidence, joins Todo only by `backingActionIds`, and preserves missing effort/windows as unknown. `normalizeTaskRecord` persists exact Todo action references. Memory evidence accepts explicit objective IDs and action-completion references; Exam evidence preserves explicit objective links on parts/criteria and action-completion references. Due Memory retrieval and mapped Exam repair IDs are also attached to current candidates and carried to executable session attempts. The action generator itself is not yet called by `schedulerTool`, and candidate/session wiring does not yet materialize reconstruction or application actions from a canonical action ledger. A persisted objective catalogue, lesson/Todo authoring integration, whole-subject source projection, shared allocation, and end-to-end source-to-session validation remain open. Existing integration boundaries include `memoryCandidatePolicy.js`, `retentionPredictionModel.js`, `examQuestionSelectionPolicy.js`, `topicModel.js`, and `buildTopicRevisionStage` in `schedulerTool.js`; the separate Topic ranking/appending path must become the same candidate/action path rather than a second allocator.

Required traces (also I-25–I-31):

| Case | Required result |
|---|---|
| New lesson + mapped 20m homework due tomorrow + separate 10m source-critical retrieval; capacity 30m today and 15m tomorrow; reconstruction window remains open tomorrow | Schedule retrieval + homework once today and reconstruction tomorrow. If tomorrow capacity disappears, expose the conflict. |
| Completed homework maps to a retrieval action and receives a successful marked outcome | Update that objective and its source window; no duplicate action; unrelated objectives remain eligible. |
| Homework records a failed response on objective O7 | Preserve failure; repair and retest O7; parent task completion or success on another objective cannot clear it. |
| Recall secure, recent mapped application weak | Select application/feedback; no extra recall unless independently due. |
| Neglected topics have different source windows/risk/uncertainty | Allocate by actual consequences across subjects; explain every unselected Topic; age alone is insufficient. |
| Upcoming assessment maps only some objectives | Increase only those actions' assessment value; invent no questions or effort. |
| Recall improves/falls below forecast | Update that objective via source calibration and replan; one result does not alter global learning speed. |

**Guarantee boundary.** For finite source actions, declared constraints, and complete search, return only feasible allocations and the complete non-dominated set under document 09's comparison. If search is bounded, return a verified feasible plan marked `search-incomplete`, never an optimality claim. Recall and mark forecasts are calibrated estimates, not mastery guarantees. Missing objectives, action effects, effort, or availability stay visible as unknown/blocked; the theory guarantees honest handling, not a schedule when those inputs or capacity are insufficient.

**Exact finite-search preconditions.** “Complete Pareto frontier” is a theorem only for one bounded planning snapshot when all of the following hold: (a) the horizon has finite inclusive boundaries and a finite, declared set of allocation buckets; (b) every source action has a stable ID, finite eligible bucket set, finite allowed start/placement alternatives, known positive effort in the chosen quantum, known work-type/continuity/divisibility constraints, and a deterministic completion rule; (c) every capacity bucket and interval has known availability, suitability and one-owner capacity; (d) prerequisite, deadline, source-window, reservation-authority and recovery constraints are finite and deterministic; (e) all learner/source consequence orderings used in comparison are explicit, with unknown/incomparable outcomes retained rather than coerced; and (f) the search enumerates every valid assignment, including explicit unallocated/deferred choices, without heuristic pruning that lacks a proof-preserving bound. The finite candidate space is the Cartesian product of each action's allowed placements plus its unallocated state, filtered by those constraints. Exhaustive enumeration then returns exactly the feasible set's non-dominated outcomes under the declared partial order. An exhaustive oracle for a different reduced model proves nothing about this integrated action/bucket encoding; the production encoding must be compared on identical small instances.

If any required source fact is unknown, the result is `unknown`/`blocked` or a clearly conditional plan; do not silently omit the action from the proof instance. If runtime, memory or another declared search budget prevents visiting the complete candidate space, retain only individually verified feasible candidates and return `search-incomplete`; neither the current best candidate nor a sampled frontier is “optimal” or “complete.” No finite search guarantee covers arbitrary future disruptions; those require explicit finite stress scenarios and recourse tests.

**Exact learning-work comparison without causal gain claims.** Work-unit completion and learning outcomes are separate. A planned reconstruction, retrieval, repair or application action earns no assumed marks/mastery benefit in plan comparison; its plan consequence is the named source boundary met/missed, the mapped assessment work left/done, and whether an explicitly required repair remains open. Ordinary homework contributes its own Todo completion/deadline state, not an inferred learning uplift. Compare these per obligation/action, alongside external deadlines, recovery validity and reservation displacement. A plan is no worse only if it preserves every comparable protected outcome and improves none by worsening another; incomparable source consequences remain a Pareto choice. A candidate action is time-critical only when the complete feasible frontier with it postponed loses a protected outcome, misses a source boundary with declared consequence, or removes all valid plans for an external boundary. The last safe start is the latest eligible bucket for which at least one valid plan still preserves those protected outcomes. This defines scheduling value as counterfactual preservation of declared outcomes, not an estimated causal effect of studying.

## 4B. Todo as a structured control surface for the Scheduler

The learner must be able to use Todo to express scheduling intent without writing a long explanation or expecting the algorithm to understand arbitrary prose. Todo is both a task source and a lightweight way to communicate new constraints/requests to the shared planner.

### 4B.1 Explicit Todo intent types

Every schedulable Todo has a structured intent type, selected explicitly or inferred only from a safe, unambiguous UI action:

| Intent type | Meaning | Scheduler effect |
|---|---|---|
| Work task | A finite piece of work to complete | Adds remaining demand and a completion condition |
| Learning task | A learning action linked to topic/source evidence | Adds or references source-owned learning demand; never duplicates it |
| Fixed event | Something that occurs at a specified time | Reserves an exact interval |
| Time reservation | Learner requests a block for a purpose | Reserves requested time subject to declared flexibility |
| Rest / protected personal time | Learner asks to preserve recovery or personal time | Protects the interval; does not treat it as spare study capacity |
| Availability change | Learner says a period is unavailable or newly available | Updates the capacity ledger |
| Recurring responsibility/reservation | Repeated task or protected interval | Generates stable dated occurrences |
| Goal / milestone | A larger outcome with meaningful substeps | Creates bounded work units and a target boundary |

A rest request is a legitimate planning input, not a low-priority task competing against homework. By default it is protected. The learner may explicitly mark a request flexible or cancellable; the scheduler cannot silently consume it.

### 4B.2 Structured scheduling metadata

For a work task, expose fields only where useful:
- intent/category;
- due date/time and deadline authority (hard external, negotiable external, learner target, none);
- earliest start and latest acceptable time/window;
- estimated total and remaining effort (or unknown);
- estimate confidence/range;
- minimum useful chunk and divisibility;
- difficulty/energy demand (for matching the task to a suitable session, not as a proxy for importance);
- importance/consequence (learner-declared, with an optional short reason);
- priority override (explicit learner instruction, visibly distinguished from inferred policy);
- work type (focused, light, admin, practical, recovery, etc.);
- topic/subject/project links where relevant;
- prerequisite/blocker and a concrete next step;
- recurrence rule and whether each occurrence is fixed-time or flexible;
- flexibility/consent for moving or reducing the request.

Do not require every field for every Todo. Defaults may be unknown. Ask for a missing value only if it could change the schedule or feasibility decision. A simple reminder should remain simple.

Difficulty, importance, urgency and duration are separate. A difficult task may require a higher-energy window or more preparation; it is not automatically more important. Importance expresses consequence/value; deadline authority expresses what cannot be moved; duration expresses effort; difficulty/energy expresses suitable conditions. Do not collapse them into one numeric weight.

### 4B.3 One-off and recurring requests

The learner can create:
- “Keep 7–8 pm free today” as a one-off protected reservation;
- “I need an hour of rest after school on Tuesdays” as a recurring protected interval;
- “I cannot study Wednesday evening” as an availability constraint;
- “Give me two 30-minute supercurricular sessions this week” as a bounded goal with a count/effort target;
- “Finish this assignment by Friday” as a work obligation with an external or learner-owned deadline clearly typed.

Exact clock-time requests create exact intervals. Date-only requests create day-level constraints. Flexible requests create preferred windows, not immovable events. If the request is underspecified and materially affects feasibility, ask one concise clarification rather than guessing.

### 4B.4 Todo edits trigger a controlled replan

When a new or changed Todo has scheduling intent:
1. validate its structured fields and source authority;
2. reconcile it by stable ID, avoiding duplicate obligations;
3. update the shared capacity or demand ledger;
4. re-evaluate affected deadlines, latest safe starts, topic windows and sustainable capacity;
5. preserve already-valid sessions where they remain good;
6. move only the sessions necessary to accommodate the new request;
7. if no valid plan remains, show the exact conflict and ask which movable item/request may change.

An ordinary note or non-schedulable reminder must not trigger an expensive full-horizon replan. A new rest reservation or availability constraint must trigger one because it changes usable time. A new work task triggers one if it has a meaningful scheduling consequence.

### 4B.5 Learner–Scheduler collaboration and control

The learner is not forced to communicate through free text. Todo's structured controls let them indirectly negotiate the plan:
- add work;
- reserve time;
- request rest;
- declare unavailability;
- set or change a deadline;
- mark a task important;
- lower scope or cancel a task;
- ask for recurring time;
- correct duration/difficulty;
- link work to a topic or project.

The Scheduler responds with the resulting plan and a plain-language explanation. It can say that a request fits, that another session moved, or that the total workload is now infeasible. It must never silently reject a request or quietly sacrifice another obligation.

## 5. Shared time ledger and capacity mathematics

### 5.1 Time is modelled at two resolutions

Use:
- **day-level buckets** for whole-horizon demand, pace and capacity;
- **exact intervals** for near-term placement where confirmed clock-time data exists.

Do not fabricate minute-level availability weeks ahead. Distant capacity may be estimated as a day-level envelope only when the learner has declared a stable routine or enough evidence supports it. Unknown days remain unknown.

Every interval is assigned exactly one effective state after reconciliation:
- fixed/unavailable;
- protected recovery/personal;
- confirmed suitable active window;
- tentative possible window;
- reserved;
- unknown.

Declared facts override inferred routine. Overlapping intervals are merged/reconciled, never counted twice.

### 5.2 Capacity calculation

For date (d) and work category (c):

[
U_{d,c} = sum_{w in W_{d,c}} max(0, |w| - B_w - T_w)
]

where:
- (W_{d,c}) are confirmed active windows suitable for category (c);
- (B_w) is required break time within the window;
- (T_w) is transition/setup time that genuinely consumes the opportunity.

Then:

[
C_{d,c} = min(U_{d,c}, M_{d,c}, H_{d,c})
]

where:
- (M_{d,c}) is the learner-declared maximum, if one exists;
- (H_{d,c}) is the evidence-backed sustainable envelope, if one exists.

If either bound is unknown, do not silently replace it with infinity and claim full capacity is safe. The plan is conditional or provisional until the learner accepts a reasonable cap. A declared target is not a maximum.

Daily, category and horizon caps all apply. The same interval cannot contribute its full duration to multiple categories simultaneously. If a window is suitable for several work types, its minutes are a shared resource assigned once.

Keep these quantities separate in the UI and audit:
- gross free time;
- confirmed suitable time;
- sustainable capacity;
- allocated focused work;
- breaks/transitions;
- unallocated time.

Unallocated time is a legitimate result. The scheduler is not rewarded for filling it.

### 5.3 Cumulative feasibility

For every deadline/milestone boundary (t), calculate shared suitable capacity before (t), after earlier allocations and constraints:

[
Slack(t) = Capacity_{le t}^{suitable} - Demand_{le t}^{required}
]

This is a diagnostic, not a proof by itself. A positive total can still be infeasible if a task needs a contiguous interval, a work-type-specific window, a prerequisite, or a particular ordering. Exact candidate validation must enforce those constraints.

- (Slack < 0): known shortfall under the current assumptions.
- (Slack = 0): fragile; no room for estimation error or disruption.
- (Slack > 0): conditionally feasible only if interval, work type, estimate and source facts also fit.
- unknown demand/capacity: conditional or unresolved, never silently feasible.

Count uncertainty once. Do not add the same safety margin to every task and again subtract it from capacity.

### 5.4 Latest safe start

For each meaningful unit (u), find the latest date/window (l_u) at which starting it still leaves a valid allocation for:
- the remaining units of that obligation;
- all other material obligations;
- source-owned learning windows;
- daily and horizon capacity;
- continuity and prerequisites.

Operationally:

[
l_u = max{t : 	ext{a valid completion allocation exists when }u	ext{ starts no earlier than }t}
]

If no valid allocation exists even when started now, report infeasibility/unknown; do not call the latest safe start “today” as though that solves it.

For a divisible long assignment, latest safe start is found over its meaningful milestone sequence, not just its total minutes. The first action should create real progress and unlock the next unit.

## 6. Allocating the total workload across days

### 6.1 What is being allocated

The planner allocates work units, not raw Todo records and not undifferentiated minutes. Each unit has:
- remaining effort range;
- minimum meaningful chunk;
- work type;
- eligible dates/windows;
- deadline/learning/milestone boundary;
- prerequisites and continuity;
- completion evidence;
- source identity.

The total allocation includes:
- external obligations and homework;
- learning retrieval/reconstruction/application;
- exam practice;
- learner-endorsed goals/projects;
- recurring responsibilities with real workload;
- explicitly reserved learner activities.

It excludes completed work, duplicates, irrelevant reminders and unknown time.

### 6.2 Allocation decision hierarchy

First reject every candidate violating hard constraints, source authority, consent, prerequisites, actual availability or sustainable capacity.

Then compare complete-horizon candidates in this order:

1. Avoid any external deadline miss that another valid candidate can avoid.
2. Preserve source-owned learning outcomes using their stated semantics.
3. Protect latest-safe-start work and milestone feasibility, including long tasks that must begin before their due date.
4. Maintain a defensible spread of in-scope topic coverage over time; do not let optional easy work repeatedly crowd out due/weak/newly taught learning.
5. Preserve sustainable workload, recovery and accepted reservations.
6. Make useful progress toward learner-endorsed goals.
7. Minimise unnecessary switching and churn.
8. Leave time unallocated when no further work has a justified marginal benefit.

This is lexicographic only where a higher rule has an objectively comparable consequence. If two obligations are genuinely incomparable, keep both non-dominated alternatives and ask only for that material value choice. Do not sum marks, minutes, importance, review delay and personal value into one score.

### 6.3 Workload distribution

The allocator must avoid:
- back-loading all long work until it becomes fragile;
- front-loading so aggressively that today's workload exceeds the learner's sustainable envelope;
- spreading every task evenly when deadlines and learning windows differ;
- always choosing the shortest task;
- filling every gap with optional work;
- allocating the same free capacity independently to multiple tasks.

For each candidate, compare at least:
- deadline-first baseline;
- latest-safe-start baseline;
- even-spread baseline;
- current accepted plan;
- candidate that preserves more future optionality.

The chosen plan should be no worse on all material comparable outcomes and better on at least one, or be selected through an applicable learner preference / explicitly disclosed trade-off.

## 7. Constructing small, high-quality sessions and exact time slots

Allocation decides **what work belongs on a day**. Placement decides **where it fits on the clock**. Do not reverse the order: do not fill the calendar with slots and then force tasks into them.

### 7.1 Preferred session length is personal evidence

For each learner and work type, maintain:
- preferred focus duration;
- minimum useful duration;
- maximum duration with reliable quality;
- observed duration and completion outcomes;
- uncertainty/sample size;
- learner override.

Use the learner's declared preference first. Otherwise infer only from repeated, comparable successful sessions. Do not assume a universal Pomodoro duration.

A session length should be selected from the meaningful work unit and the learner's observed focus envelope. If a 50-minute task can be divided into two meaningful 20–30-minute units, prefer separate sessions when that improves concentration and leaves a natural stopping point. If the task requires uninterrupted continuity, preserve the required block even if it is longer than the usual preference, and make that exception explicit.

### 7.2 Session construction

For each day's allocated units:

1. Sort confirmed suitable intervals by start time.
2. Apply the current time boundary; never schedule in the past.
3. Place protected/time-critical units in a window that preserves their deadline/source outcome.
4. Pack compatible units into sessions without crossing fixed events or exceeding the focus envelope.
5. Split only at validated meaningful boundaries.
6. Add breaks and transitions to clock-time, not to study-effort totals.
7. Keep a coherent task/topic inside a session unless a mixed retrieval set is itself the intended work unit.
8. Leave unusable fragments empty; do not turn every leftover 5–10 minutes into a task.
9. If only date-level availability is known, return a date-level allocation, not an invented start time.

A session record must contain start/end (if known), work effort, break/transition time, work-unit IDs, completion condition, window source, placement reason and reservation state.

### 7.3 Concentration and switching cost

The system maximises useful concentration by avoiding unnecessary fragmentation, not by maximising the number of short sessions.

For each candidate session, account for:
- setup/context-switch cost;
- whether the task can be resumed easily;
- the minimum useful chunk;
- the learner's observed focus duration;
- the consequence of interruption;
- whether a natural break is available.

If two tasks can fit a window, do not split one coherent focus block merely to alternate subjects. Prefer a clean stopping point. Break length and transition time are visible clock costs and configurable, not forced lockouts.

### 7.4 Multiple windows and indivisible tasks

A 40-minute indivisible task cannot be placed into two 25-minute windows. A divisible task may use both only if its source/learner-defined work boundaries permit the split and each piece meets the minimum chunk.

Placement must never:
- overlap sessions;
- exceed a window;
- cross a fixed commitment;
- use unknown availability;
- double-count break time;
- claim an allocation is placed when it only exists at day level.

## 8. Choosing today's topic/task and next action

Today's recommendation is derived from the same whole-horizon allocation. It is not a second independent priority list.

For each currently available opportunity:
1. List only actions whose prerequisites are satisfied and whose next step is clear.
2. Confirm each action fits the current opportunity and learner focus envelope.
3. Compare doing it now against its next suitable opportunity.
4. Identify material consequences of postponement: hard deadline, source window, latest safe start, topic coverage cluster, lost unique window, or future capacity bottleneck.
5. Select the action that protects the most consequential valid outcome without violating the hierarchy above.
6. If several are materially equivalent, offer a small choice set (normally up to three mutually exclusive actions) and state the reason each is useful.
7. If no action is justified, recommend no scheduled work. Do not manufacture a session.

The first recommendation should state:
- the specific topic/task and work unit;
- why now is a good opportunity;
- the amount to attempt;
- what completed progress looks like;
- what follows next;
- what would change the recommendation.

A small action must be substantive: “write the thesis and three paragraph headings” is valid; “work on essay for 10 minutes” is not, unless 10 minutes itself produces a defined outcome.

## 9. Replanning and feedback

Replan when a material source fact changes: completion/progress, retrieval result, deadline, estimate, availability, commitment, learner correction, accepted reservation, or a real disruption. Do not replan on irrelevant UI activity.

### 9.1 Actual work and remaining effort

At session end, distinguish:
- completed work units;
- partial progress with evidence;
- attempted but not completed work;
- elapsed duration;
- learner-reported remaining effort;
- updated Scheduler prediction.

Never mark work complete because its timer ended. Never subtract elapsed minutes from estimated remaining effort mechanically. If an essay section is half drafted, record that progress and estimate the remaining section; do not create a duplicate task.

### 9.2 Learning feedback

A planned retrieval is not a successful retrieval. The learning source records the result and determines the next review window. Scheduler then updates the topic coverage ledger and reallocates future opportunities.

If retrieval fails:
- preserve the failed evidence;
- schedule a meaningful repair action;
- retest according to source rules;
- do not simply increase all future revision time.

If retrieval succeeds:
- use the source's updated review rule;
- do not keep drilling the same topic merely because it is familiar to the scheduler;
- allow capacity to move to other topics or obligations.

### 9.3 Todo feedback

A task may be completed, partially completed, blocked, cancelled or deliberately deferred. Only source-valid completion updates Todo state. A deferral preserves the same obligation and remaining demand. If a task is repeatedly deferred despite valid opportunities, use the non-accusatory interpretation policy in document 10. The system may ask whether the next step is unclear or starting is difficult; it must not infer motive or nag.

### 9.4 Personal calibration

Update duration/focus/capacity estimates only from repeated comparable evidence or explicit learner correction. Keep learner estimate, system prediction and actual duration separate. Adjust gradually and reversibly. A successful high-output day does not automatically raise the workload target. A difficult day does not permanently lower expected capacity.

## 10. Ordinary and infeasible operating modes

### Normal mode
A useful valid allocation exists. Give the learner a practical plan and a next action. Do not overwhelm them with the entire search frontier.

### Compromise mode
A valid plan exists but a soft target, goal pace or soft reservation must be reduced. Explain the trade-off and recovery route. Do not call this impossible.

### Distress / infeasibility mode
No valid plan can satisfy all material hard requirements under current assumptions. State:
- the exact obligations in conflict;
- the dated suitable capacity available;
- the demand and shortfall;
- whether the cause is time, work type, contiguity, missing estimate, prerequisite, or authority;
- the smallest credible repairs.

Ask the learner to choose among authorised repairs: reduce scope, drop/defer an obligation, negotiate an external deadline, or explicitly change a movable reservation. Never silently choose what the learner should abandon. Do not schedule imaginary time.

If the search budget is exhausted, say **search incomplete**, not infeasible. Preserve the existing plan if still valid; otherwise return only verified valid allocations and unresolved items. Approximation must never break hard constraints.

## 11. Worked integrated example

A student has:
- Maths homework, 30 minutes, external deadline Tuesday;
- Chemistry homework, 30 minutes, external deadline Wednesday;
- History essay, 60 minutes in four meaningful 15-minute milestones, external deadline Friday;
- Biology topic retrieval, 15 minutes in a light-review window Monday;
- Physics topic retrieval, 15 minutes with a source-recommended window Wednesday;
- optional coding goal, 30 minutes, no deadline.

Confirmed focused capacity:
- Monday 45 minutes;
- Tuesday 45 minutes;
- Wednesday 30 minutes;
- Thursday 30 minutes.

Separate light capacity:
- Monday 15 minutes;
- Wednesday 15 minutes.

Required focused work is 120 minutes against 150 minutes of confirmed focused capacity. The remaining 30 minutes is unallocated; it is not automatically assigned to coding. Light retrieval has separate suitable capacity and is not falsely charged to focused capacity.

A sensible whole-horizon allocation:
- Monday: Maths 30 + History outline 15; Biology retrieval 15 light.
- Tuesday: Chemistry 30 + History thesis/structure 15.
- Wednesday: History introduction 15; Physics retrieval 15 light.
- Thursday: History body paragraph 15.
- Remaining focused capacity stays unallocated.

Why this is defensible:
- Maths and Chemistry meet external deadlines.
- History starts early enough to create resilience and avoid a late bottleneck.
- Biology and Physics retain their source-owned learning windows.
- No topic is counted twice; retrieval has its own source-owned work unit.
- No optional coding is forced into the remaining 30 minutes.
- Every session is a meaningful unit; exact clock times are assigned only if actual windows are known.
- If Wednesday is lost, the planner replays the remaining state. It does not assume planned work was completed; it reports the real shortfall or recovers only if Thursday capacity permits.

If the learner has only 25-minute windows, a 30-minute indivisible unit cannot be placed. The scheduler may split it only if the work is confirmed divisible into meaningful chunks. If the student has only 90 suitable focused minutes before the relevant deadlines, it must report the 30-minute shortfall and ask for an authorised repair.

## 12. Required acceptance suite for the integrated system

These are end-to-end requirements. Tests must run against the actual source projections and planner, not only a hand-built reduced model.

| ID | Scenario | Required result |
|---|---|---|
| I-01 | Todo with no duration and no material deadline | Remains visible but does not consume invented minutes |
| I-02 | Todo with hard deadline and unknown effort | Conditional feasibility; request smallest useful estimate/scope |
| I-03 | Todo with partial completion | Same obligation updated; no duplicate demand |
| I-04 | Todo date-only deadline | No invented appointment time |
| I-05 | Recurring commitment with exact times | Dated fixed intervals, no double-counting |
| I-06 | Recurring commitment without time/duration | Dated unscheduled responsibility, not fake block |
| I-07 | Topic with source-critical learning window | Protected using source semantics |
| I-08 | Topic due point without expiry | Visible and schedulable; not falsely hard |
| I-09 | Failed retrieval | Repair/retest created by learning source; coverage ledger updated |
| I-10 | Successful retrieval | Source's next window used; no unnecessary repeated drill |
| I-11 | Multiple topics competing with homework | Shared capacity; source windows and deadlines respected |
| I-12 | One subject repeatedly consumes all capacity | Other in-scope topics with earlier latest-safe-start remain visible and are allocated where justified |
| I-13 | Long essay vs short optional Todo | Latest-safe-start test prevents easy-task bias |
| I-14 | Several meaningful short windows | Divisible work may split; indivisible work may not |
| I-15 | Learner focus preference | Sessions fit preference when meaningful; exceptions explained |
| I-16 | Breaks/transitions | Counted in clock placement, not as completed study effort |
| I-17 | Unknown future availability | No invented exact slots |
| I-18 | Unexpected lost day | Replan from actual remaining work; no assumed completion |
| I-19 | Genuine workload overload | Exact shortfall and authorised repair request |
| I-20 | Search budget exhausted | Search-incomplete status; only verified valid plan retained |
| I-21 | Repeated deferral of long task | Evidence-qualified neutral prompt; cooldown and refusal respected |
| I-22 | Productive early starts | Specific acknowledgement; no automatic workload inflation |
| I-23 | No useful work justified | No session generated; capacity remains unallocated |
| I-24 | Existing valid plan and immaterial source change | No needless plan churn |
| I-25 | New lesson, homework, and older revision compete | 4A.6 trace 1, through real source projections |
| I-26 | Homework provides successful revision | 4A.6 trace 2, no duplicate action |
| I-27 | Homework exposes forgetting | 4A.6 trace 3, repair the mapped objective |
| I-28 | Strong recall, weak application | 4A.6 trace 4, select application |
| I-29 | Neglected Topics compete | 4A.6 trace 5, compare across subjects |
| I-30 | Upcoming assessment changes value | 4A.6 trace 6, only mapped objectives |
| I-31 | Learning is faster/slower than forecast | 4A.6 trace 7, update the objective and replan |

### 12.1 Required comparison and proof

For small generated instances, compare the production allocator's result against exhaustive enumeration of the same meaningful work units, time buckets and constraints. The oracle checks:
- no hard-constraint violation;
- no duplicated work or capacity;
- no missed deadline where another valid candidate meets it;
- correct source-window treatment;
- correct topic coverage boundaries;
- correct Pareto/non-dominance result for comparable outcomes.

For realistic workloads, compare the bounded planner against the exact oracle where tractable and against explicit baselines (earliest deadline, latest safe start, even spread, static priority, maximum work). Report feasibility rate, avoidable deadline misses, source-window misses, coverage gaps, unnecessary switches, plan churn, shortfall accuracy, runtime and search truncation.

Replay must be chronological and leakage-free. The policy cannot use future retrieval outcomes, future actual durations or future disruptions at an earlier decision point.

A passing reduced integer-unit test is useful evidence, but it does not prove the full Todo/topic/session integration. The complete gate is source-to-session end-to-end evidence.

## 13. Implementation boundary and handoff

The production implementation should be delivered as one integrated vertical capability, not as separate competing schedulers:

1. Extend source projections to expose supported Todo effort/work-structure fields and timed recurring occurrences without inventing missing values.
2. Build a canonical obligation/work-unit model that preserves source identity and completion authority.
3. Integrate learning-topic demand and source-owned retrieval windows into that same workload.
4. Use one shared time/capacity ledger and whole-horizon allocation.
5. Derive next action and topic coverage from the chosen allocation.
6. Construct exact short sessions only inside confirmed suitable intervals.
7. Persist provenance, actual progress, deferrals and replanning outcomes.
8. Prove the end-to-end acceptance suite and realistic runtime bounds.

Do not implement topic selection as a second independent priority queue. Do not implement Todo scheduling as a separate calendar. Do not build a minute-by-minute routine predictor before the declared availability and source facts work. Do not add more design layers unless a concrete failing case requires them.

### Explicit limitations that remain honest

- If a Todo has no estimate, the system cannot know its exact time demand.
- If future availability is unknown, the system cannot promise a clock slot.
- If learning source provides no expiry/consequence, Scheduler cannot invent one.
- If the learner's sustainable capacity is unknown, full workload feasibility is conditional until a cap is supplied or accepted.
- If the workload truly exceeds suitable capacity, no algorithm can make it fit without changing a constraint.
- If search is bounded, the system can provide a valid good plan but cannot claim a global optimum unless verified.

These are not design failures; pretending otherwise would be. The algorithm's job is to make the best supported decision, explain uncertainty, and ask only for the missing fact or authorised trade-off that genuinely matters.

## 14. Closure rule

This document, together with documents 09 and 10, is the complete intended design handoff for the first integrated whole-life Scheduler: Todo obligations, learning/topic coverage, total workload allocation, next-action choice, small session construction, time-slot placement, adaptation, disruption handling and honest infeasibility.

Do not restart first-principles design or add another milestone ladder. Further design changes require one of:
- a concrete counterexample that the contract cannot resolve;
- a source fact or interface that the implementation cannot supply;
- a failed acceptance test;
- a measured performance or quality regression.

Otherwise, implement the contract, test it end to end, and improve it from evidence.
