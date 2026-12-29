# NeuroNet — future changelog (to be delivered)

**Status: planned, not implemented.**  
This is the product-outcome changelog: what NeuroNet should be able to do when the rebuild is finished. It deliberately describes useful behaviour rather than modules, policies, tests or infrastructure. Move an entry to the completed changelog only after the behaviour works in the app with real data.

The aim is to retain the valuable outcomes explored in the large experimental branches while implementing them with the smallest understandable design.

---

## The product principle: cognitive offloading

NeuroNet exists to take the ongoing mental burden of remembering, organising, monitoring, deciding and coordinating off the user. Topics are an important part of this, but they are not the whole product and must never become the lens through which every other need is reduced.

The app should act as a dependable external system for the user's real life:

- **Remember:** retain captured thoughts, tasks, commitments, learning material, decisions, progress and unresolved follow-ups so the user does not have to keep them active in working memory.
- **Organise:** connect related information, give every record a clear home, and make it retrievable without the user remembering which tool or location contains it.
- **Monitor:** notice what is due, neglected, unfinished, changing, blocked, at risk or awaiting a response. Distinguish known facts from estimates and unknowns.
- **Decide and coordinate:** turn the current state, constraints, priorities and consequences into a sensible finite next action and a realistic plan. Reconsider that plan when circumstances or evidence change.
- **Capture with low friction:** let the user offload something immediately, even when they do not yet know how it should be categorised. Triage and clarification should be supported by the system rather than demanded at the moment of capture.
- **Explain and defer to the user:** show why something is being surfaced, scheduled, delayed or left alone; allow correction, override and protected personal time. Automation must not silently take authority away from the user.

This applies across learning, homework, tasks, projects, recurring responsibilities, appointments, time, personal goals, progress, notes, mistakes and follow-ups. The Scheduler is one coordinating part of this system; Topics is one learning workspace within it.

**Acceptance test for every feature:** does it remove a real remembering, tracking, organising, deciding or coordinating burden from the user? If not, identify the concrete user outcome it serves. Do not add a feature merely because it is technically interesting.

The aim is not to automate the user's life indiscriminately. It is to make the user's mental workspace less cluttered, preserve their agency, and reliably surface what matters when it matters.


## 1. A coherent, smaller app

- [ ] **Simpler navigation.** Tools have clear names, predictable entry points and no duplicate ways to perform the same action.
- [ ] **One owner per record.** Cards, questions, Topics, tasks, commitments, attempts and plans each have one canonical home.
- [ ] **Reliable local use.** Core workflows work without requiring cloud connectivity; backup and restore are understandable.
- [ ] **No hidden complexity in the UI.** Show the information and controls needed for the current task, not every internal setting at once.

## 2. Topics are the centre of the learning workspace

- [ ] **One place to revisit everything.** A single Topics workspace brings the learner's subjects and specification Topics together inside NeuroNet. The learner should not have to remember which separate tool contains the relevant cards, questions, notes or progress.
- [ ] **A useful Topic home.** Opening a Topic shows its linked Memory cards, Exam Questions, relevant analysis/material, revision history, recent results, neglected areas and next useful actions together. The user can move directly from seeing a gap to practising it.
- [ ] **A continuous revisit loop.** From the Topic workspace, revisit material through recall, reconstruction, exam questions, custom tests, correction and follow-up. Keep each activity's evidence with its owning tool while presenting the joined-up picture in the Topic.
- [ ] **Externalise the mental workload.** NeuroNet remembers what belongs to each Topic, what has been covered, what has not been revisited recently, what needs attention and what the learner last did. The learner should not have to mentally track review history, hunt across tools, or devise every next step.
- [ ] **Clear, honest Topic state.** Show last meaningful review, question coverage, recent performance, outstanding follow-up and separate Memory/exam evidence. Distinguish unknown or unassessed material from weak performance; do not invent a single mastery percentage.
- [ ] **Move seamlessly between Topics and tools.** Topic links open the relevant card, question, test or source material in its owning workflow, then return to the same Topic context without losing place.

## 3. Learning that records what actually happened

- [ ] **Fast Memory review.** Create/import cards, retrieve an answer, reveal it, grade it and save the outcome in one clear flow.
- [ ] **Evidence-led review timing.** Memory uses actual retrieval outcomes and learner feedback to adjust future review, without pretending uncertain forgetting times are exact.
- [ ] **Real exam practice.** Capture questions and original mark schemes, attempt questions, self-mark by total and parts, and retain attempt history.
- [ ] **Honest marking history.** A corrected mark updates the current interpretation while preserving the original attempt and correction history.
- [ ] **Topic-linked learning.** Cards and questions connect to canonical subject Topics; historical attempts retain the Topic context they had at the time.
- [ ] **Mixed practice.** A practice session can combine a finite selection of Memory retrieval and Exam Questions without duplicating either source record.
- [ ] **Useful mistake review.** Mistakes can be classified and explained by the learner, then reopened at their original card or question.
- [ ] **Bounded repair.** When practice exposes a gap, NeuroNet offers a limited, relevant repair and retest rather than creating an endless drill queue.
- [ ] **No fake mastery score.** Memory grades, exam marks and self-reported revision remain distinct evidence.

## 4. Custom tests from the existing question bank

- [ ] **Generate a personal test.** Build a test from existing Exam Questions bank entries, rather than inventing duplicate question records or requiring the learner to assemble every test manually.
- [ ] **Recover neglected material.** Select eligible questions using Topic coverage and how long it has been since the learner last meaningfully attempted that material. Give greater opportunity to material that has gone untested for longer, while avoiding repeatedly selecting the same questions.
- [ ] **Respect the test's scope.** Let the learner generate a test for a chosen subject, Topic or broader set of covered material, with a finite useful size. Only draw from questions that actually exist in the selected banks and match the requested scope.
- [ ] **Preserve question identity.** A generated test is a test sitting containing references to the original question records and the exact question versions used. It does not clone, rewrite or overwrite those bank entries.
- [ ] **Record each question result.** When the learner completes and marks the test, record the attempt, marks, available part-level results and relevant timing against each original question individually. Keep the test sitting as context for how those questions were selected and attempted together.
- [ ] **Feed Topic-level evidence.** Aggregate the same results into the relevant Topics so performance can be understood across questions and test sittings, not just one question at a time. Keep per-question evidence and Topic aggregates distinguishable.
- [ ] **Make coverage and performance honest.** Show which questions and Topics were assessed, when they were last assessed, and how results are changing. Repeated attempts add performance evidence but do not inflate unique-question coverage.
- [ ] **Use results to guide the next test.** Future generation can prioritise Topics and questions whose evidence is old, sparse or weak, while retaining variety and avoiding a loop of testing only previous failures.

## 5. Tasks and commitments that fit real life

- [ ] **Usable task capture.** Record homework, chores, projects and personal responsibilities with due dates, importance and optional checklists.
- [ ] **Recurring commitments.** Define repeat patterns and record each occurrence as completed, skipped or still outstanding.
- [ ] **Trustworthy effort estimates.** Learn from confirmed work intervals; interrupted or unconfirmed timing is not treated as completed effort.
- [ ] **Finite next steps.** Break large work into meaningful actions that can be started and finished, without shrinking estimates to make a plan look achievable.

## 6. One Scheduler for the whole day

- [ ] **One complete timeline.** See fixed commitments, protected meals/rest, learning, homework, chores, projects, breaks, movable free time and genuinely unallocated time together.
- [ ] **No double-booking.** Each interval has one owner; unknown time is not silently treated as available.
- [ ] **Respect reservations.** Fixed events and protected rest remain protected. Movable free periods move only within their stated limits and permissions.
- [ ] **Allocate all useful work together.** Memory, exam practice, Topic work, tasks and recurring commitments compete for time in one coherent plan.
- [ ] **Finite, realistic sessions.** Sessions have meaningful stopping points. The approximate daily work-and-rest envelope is adjustable and counts elapsed programme time, not just active work.
- [ ] **Explain every important choice.** The user can see why an action was selected, why it is scheduled now, what it displaces and what could not fit.
- [ ] **Plan at honest precision.** The next seven days can use clock-time placements where known; later weeks use broader dated/daypart intentions rather than invented precision.
- [ ] **Recover from reality.** Overruns, early finishes, cancellations and disruptions trigger sensible replanning from the actual current time.
- [ ] **Expose infeasibility.** When work cannot fit without violating constraints, show the shortfall and trade-offs instead of manufacturing capacity.
- [ ] **Avoid needless reshuffling.** Preserve a workable plan unless new evidence or a meaningful constraint justifies changing it.
- [ ] **Learn cautiously.** Adjust effort and review estimates from observed evidence, retain uncertainty and avoid complex prediction that does not beat simpler methods.

## 7. See progress without distorting it

- [ ] **Past-paper tracking.** Record paper sittings and results, with clear grade-boundary provenance.
- [ ] **Question-practice analytics.** See unique question coverage, attempts, marks, time and lost-mark patterns by subject and Topic.
- [ ] **No inflated coverage.** Repeated attempts do not count as new unique questions; overlapping Topic totals are clearly identified.
- [ ] **Actionable mistake history.** Filter mistakes by source, subject, Topic and learner-selected category.

## 8. Supporting tools remain useful, not compulsory

- [ ] **Analysis and Mindmap.** Keep source-linked analysis and manual idea connections available without treating generic links as prerequisites.
- [ ] **Journal.** Keep personal writing separate from tasks and learning evidence unless the user explicitly converts an entry.
- [ ] **Timer.** Provide simple focus/stopwatch timing; only explicitly linked and confirmed work informs task effort.
- [ ] **Grade-boundary import.** Preview imported data and retain its source/provenance before Tracker uses it.
- [ ] **Sync and recovery.** Make account sync, conflicts, export and restore transparent; sync transports records but does not own their meaning.

---

## Delivery order

The order is intentional: establish dependable source tools before asking the Scheduler to coordinate them.

1. [ ] Pick and protect one known-good app baseline; verify backup and restore.
2. [ ] Simplify the shell and navigation.
3. [ ] Deliver the complete Memory workflow and evidence.
4. [ ] Deliver the complete Exam Questions workflow and marking history.
5. [ ] Make Topics a clear shared curriculum index.
6. [ ] Deliver Tasks and recurring commitments with trustworthy effort.
7. [ ] Keep Tracker and Error Log as accurate views over canonical records.
8. [ ] Build the whole-life Scheduler around those stable source interfaces.
9. [ ] Connect optional tools where a concrete workflow benefits.
10. [ ] Verify real use, migration, backup and recovery; remove obsolete paths only afterwards.

## What does not count as a release

- A new policy/module that is not used by the real app.
- A test suite, benchmark, architecture diagram or documentation page by itself.
- A second data model for information another tool already owns.
- A timeline that only arranges study sessions while being described as whole-life planning.
- A prediction score that cannot show a practical improvement over a simpler baseline.
- More settings or dashboards without a user decision they help make.

## Completion rule

An entry is complete only when the user can perform the described action in the app, the result persists, connected tools reflect the right source data, and ordinary use does not break existing records. Keep entries short; link implementation detail separately only when needed.
