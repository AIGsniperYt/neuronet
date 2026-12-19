# Learner-facing revision and ambient planning requirements

Status: product requirements captured from the live application walkthrough on 18 December 2026. These are requirements and implementation direction, not a claim that the behaviours already exist.

## 1. Topic-first organisation

A learner should be able to organise a subject into a simple list of topics, independently of whether they use NeuroNet's Memory or Exam Questions tools.

- Subjects contain stable, user-manageable topic identities.
- A topic can exist without flashcards, exam questions, learning-target evidence, notes, or any other structured study artefact.
- The learner can record a revision session with one action: **"I've revised this today."**
- The basic action must not require a topic name to be re-entered, a date, activity type, duration, evidence, assessment, or explanatory note. NeuroNet records the timestamp and provenance automatically.
- Optional detail may be available, but must never obstruct the basic action.
- Revision outside NeuroNet counts. The learner may have studied from a textbook, class notes, another website, a paper, or any other source.
- A simple self-reported revision event is evidence that revision happened; it is not proof of mastery, successful recall, or understanding. Keep those concepts distinct.

## 2. A useful rolling topic planner

The minimum useful loop is:

1. Add subjects and topics.
2. See the topic portfolio in one place.
3. Receive a manageable, balanced recommendation of what to revise next.
4. Revise anywhere, then record it with one tap.
5. Let the system update future recommendations automatically.

The planner should distribute work across subjects and topics rather than presenting an overwhelming list of everything every day or repeatedly selecting the same few topics. Each topic should make its last revision, next recommendation and a concise reason understandable.

The baseline policy can be deliberately simple and explainable. It should consider elapsed time since the last reported revision, topic priority or weakness, subject balance, current workload and the learner's chosen intensity/capacity. Do not wait for a sophisticated retention predictor before providing this useful baseline.

Learners need lightweight controls to request more or less work, flag a topic as weak or prioritise it. They should not have to construct a timetable or continually operate the Scheduler.

## 3. Scheduler as an ambient service

The Scheduler should do useful planning and replanning in the background when relevant information changes. Its screen should be a transparent window into what the system recommends, what it has done and why—not a manual planning chore.

It must remain useful when NeuroNet has no Memory or Exam Questions evidence. User-reported topic revision alone should support a sensible rolling recommendation. When richer signals later become available—from Memory, exam attempts, assessments or other tools—the planner can improve its recommendations without making those tools mandatory.

The system should reduce the learner's cognitive burden: deciding what needs attention, distributing work and remembering when to return to topics. It should not transfer that burden into logging, configuring or micromanaging NeuroNet.

## 4. Shared learner model; specialised tools

Tools should be different views and workflows over connected learner data, not isolated silos. Stable topic identity and relationships should allow the Scheduler, Memory, Exam Questions and other tools to contribute relevant information.

This does not require forcing every record into one universal schema. Exam questions can retain their specialised parts, mark schemes, marks and attempts; Memory can retain retrieval evidence; topic revision can retain lightweight self-reports. Preserve clear ownership and provenance while making relevant information available across tools.

In particular, keep these separate:
- **Reported activity:** the learner says they revised a topic.
- **Learner judgement:** the learner says a topic is weak, important or should receive more attention.
- **Observed learning evidence:** retrieval, question attempts, marks and other measured outcomes.

Do not silently treat one category as another.

## 5. System-message voice and purpose — cross-stream acceptance requirement

System messages should feel like a thoughtful, observant, quietly helpful tutor: direct, perceptive and appropriately personal, without pretending to be a human companion. They may gently challenge the learner when there is a real reason, but must never be patronising, humiliating, accusatory, guilt-inducing, theatrical, robotic or artificially enthusiastic.

Their purpose is to help the learner:
- notice a meaningful pattern in their work;
- understand why a recommendation or intervention is being made;
- interrupt an unhelpful loop or reinforce a constructive one;
- identify a useful next action; and
- stay oriented without having to monitor the system.

They are not generic reminders, a stream of praise, engagement bait or a chatbot. Silence is better than an unnecessary message. The system must distinguish observable facts from uncertain interpretations: it may describe repeated task rearrangement, for example, but must not declare that the learner is procrastinating. Reading, thinking, resting and deliberately changing priorities are all legitimate possibilities.

The quality and usefulness of the message matter more than arbitrary trigger timings or elapsed-minute thresholds. Copy, confidence, context, actionability and ease of dismissal are the acceptance criteria. The UX workstream owns the interface and presentation implementation; this requirement records the product contract for integration and review.

## 6. Focused implementation and review

Prioritise the smallest complete topic → revision event → rolling recommendation → daily view workflow before adding algorithmic sophistication. Inspect the existing topic, learning-target, revision-history and scheduling concepts first; consolidate genuine duplication rather than creating a parallel topic store or undertaking an indiscriminate refactor.

Validate the real end-to-end learner journey, including a learner who uses only topic organisation and self-reported revision. Tests of isolated helpers or a written plan do not establish that the workflow is usable in the application.

## 7. Implementation status — 19 December 2026

The current curricular model is **Topic-first**. The standalone Learning Targets architecture has been retired; it is not a hidden compatibility layer or a second source of curricular identity.

The current implementation includes:

- Stable, subject-owned canonical Topics with title, description, learner priority, weak-area flag, active/archive state and ordering.
- Append-only `topicRevisionEvents`: a learner can record that they revised a Topic, including work completed outside NeuroNet. Timestamp and provenance are captured automatically; an optional note does not turn the event into demonstrated mastery.
- Scheduler-visible Topic revision history and explainable revisit recommendations, including last-revised date, reported session count and distinct local study days.
- Optional, multiple canonical Topic associations on Memory cards through the existing deck-builder and Quick Add flows.
- Canonical Topic associations on Exam Questions at both question and individual-part level.
- Immutable Topic-association snapshots in Memory review evidence and Exam Question attempt evidence. Editing a card or question later does not rewrite the historical association for an earlier attempt.
- **Known association gap:** direct Topic selectors currently cover Memory cards and Exam Questions/parts. Reviewable Memory analyses and quotes do not yet have equivalent Topic associations or Topic evidence attribution. Analysis candidates therefore do not contribute to Topic coverage balancing. Their original content remains intact. Retired Learning Target stores remain untouched and inert; no historical target-link records are read into Topic evidence. This needs a deliberate Topic-native capture workflow rather than reviving the old link graph.
- Topic evidence summaries that keep Memory retrievals, Exam attempts and learner-reported revision events separate. These are activity counts and source-specific observations, not a universal Topic mastery score.
- Mixed-session Topic coverage balancing using direct Topic associations, without requiring a separate target/link graph.
- Topic-only assessment mapping and Topic-based assessment urgency. Assessment records persist `topicIds`; there is no parallel target-ID mapping.

The current persistence contract is IndexedDB v32 and JSON backup schema v19. Existing IndexedDB stores and records are preserved on upgrade, including retired Learning Target experiment stores; the current app no longer reads or writes those retired stores. New current stores/indexes are created as needed, but no record conversion, target-ID migration or legacy-store cleanup is attempted. The current backup contract contains only canonical collections and rejects retired Learning Target collections; schema-v18 backups are not accepted by this build.

The feature is on ready-for-review PR #78, targeting `integration/learning-loop-stack`; it has not been merged into `main` or deployed. Exact-head frontend/browser workflow [#50480392964](https://github.com/AIGsniperYt/neuronet/actions/runs/50480392964) passed 1,282 zero-dependency assertions, IndexedDB recovery/cross-tab locking and all configured browser journeys. Exact-head Qt Linux packaging [#50480392946](https://github.com/AIGsniperYt/neuronet/actions/runs/50480392946) passed on Ubuntu 24.04 and 26.04. Existing local IndexedDB data is not discarded by the Topic-first baseline. Old stores remain untouched; no legacy record conversion or target-record migration is supported. No live cloud round-trip or second-device acceptance is claimed.

### Explicit architecture boundaries

- Canonical Topics are the only curricular structure. Do not reintroduce Learning Target records, links, CRUD, sync collections or target-priority policies as a parallel layer.
- There is no separate Topic prerequisite graph, target lifecycle engine or reactivation engine in the current product. The earlier experimental implementations did not have a complete learner-facing workflow and have been removed.
- The generic finite-session controller remains. It records first-pass outcomes, bounded repair and session-level future obligations for unfinished work. Those obligations are tied to actual Memory/Exam activity references; they are not Learning Target lifecycle obligations and do not assert Topic mastery.
- Topic revision self-reports remain distinct from Memory retrieval and Exam Question attempt evidence. A card review is not a full-Topic revision, and an attempted question is not automatically proof of mastery.
- The initial assessment urgency and Topic revisit weights remain provisional. They are transparent scheduling signals, not validated learning science.
- Cloud deployment and cross-device sync remain separate release gates. The paired backend contract must be reviewed and verified before claiming remote persistence.

## 8. Product decision — Learning Targets retired

The standalone Learning Targets screen created a second planning vocabulary and required learners to maintain a separate objective graph before seeing a clear benefit. That was the wrong abstraction for the core workflow.

The cleanup removes the entire duplicate architecture rather than merely hiding its screen: the model, practice links, target-specific evidence projection, priority/lifecycle/prerequisite/obligation policies, CRUD and Scheduler plumbing, associated tests, database stores, and sync/backup collections.

The useful behaviour was not the target entity itself. It was the ability to:

1. organise revision around stable subject Topics;
2. record a revision session with minimal effort, even when study happened elsewhere;
3. associate existing Memory and Exam Question practice with the relevant Topics;
4. preserve which Topics a historical attempt was associated with; and
5. use those associations to improve coverage and explain recommendations without conflating evidence types.

Those behaviours now use canonical Topics and the source-native records that already own the underlying practice.

A separate prerequisite/reactivation model should only be reconsidered if a concrete learner-facing workflow and acceptance criteria demonstrate a need. It must not be resurrected simply because an earlier internal policy existed.

## 9. Topic-linked assessment urgency

Assessment records are Topic-native. They persist `topicIds` only, and storage validates that every referenced Topic belongs to the same subject. Explicit assessment dates and provenance remain intact.

Confirmed, active upcoming assessments influence revisit recommendations only for explicitly mapped Topics. The current transparent provisional rule uses a 28-day preparation window and a capped contribution of up to 8 points, alongside elapsed time, learner priority and weak-area signals. Completed, cancelled, past, unconfirmed, out-of-window and unmapped assessments contribute zero. This signal remains provisional and is not claimed to be a validated allocation policy.

## 10. Topic-native practice associations and evidence

- Memory cards store zero or more canonical `topicIds`. The existing deck-builder and Quick Add flows expose the same subject-filtered Topic selector. Storage rejects missing or cross-subject Topic links; archived Topics remain valid for historical associations.
- Exam Questions store question-level `context.topicIds` and per-part `topicIds`. The existing editor and practice-scope filter use canonical Topic selectors.
- When a Memory review or Exam Question attempt is recorded, its Topic IDs are copied into that immutable evidence event. Later edits to a card or question do not rewrite the earlier association.
- Scheduler's Topic view reports Memory retrievals and Exam Question attempts separately from learner-reported revision sessions. These are source-specific observations and activity counts, not a mastery estimate.
- Mixed-session coverage balancing can use direct Topic IDs on Memory and Exam Question candidates. It does not require a Learning Target record or link.
