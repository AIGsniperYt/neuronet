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

## 7. Implementation status — 18 December 2026

The integration-branch audit found no canonical Topic entity. Memory decks are organisational folders, while Learning Targets represent finer-grained knowledge/skills and evidence relationships; neither is a safe substitute for subject Topics. The implementation therefore adds a distinct subject-owned Topic record rather than overloading either model. No standalone Learning Tool is introduced.

The first usable slice now includes:

- Stable Topic IDs scoped to existing Subject IDs, with title, description, learner priority (1–5), weak-area flag, active/archive state and ordering.
- A separate append-only topicRevisionEvents collection. Each event records the Topic ID, subject-at-the-time, timestamp, optional note and explicit self-reported provenance. It does not claim mastery or fabricate structured evidence.
- A Scheduler-integrated subject topic list. Learners can add a Topic, flag it as weak, adjust priority, archive it, and record a revision session with one action even when the work happened outside NeuroNet.
- Last-revised date, total reported sessions and distinct local study days, plus a small explainable revisit ranking that balances subject coverage and exposes its reason.
- IndexedDB DB_VERSION 29 migration, account-workspace isolation, atomic backup replacement, schema-v18 JSON export/import, full-workspace deletion, subject merge/deletion handling, local sync accounting and paired Worker allowlist support.

The initial acceptance includes model/policy/schema tests, IndexedDB persistence/backup/subject-lifecycle tests and a real-browser learner journey. The exact-head frontend and Qt workflows must pass before the packaged candidate is considered verified.

### Explicit remaining integration gaps

- Topic revision recommendations are Scheduler-visible and direct Topic associations now contribute to mixed-session coverage balancing, but Topic-level revision obligations are not yet a complete replacement for the internal Learning Target lifecycle and prerequisite engine.
- Memory cards now expose canonical Topic associations in both existing capture workflows. Exam Questions expose question-level and per-part Topic selectors. Historical attempts snapshot those associations; unmapped legacy IDs remain visible rather than being silently reassigned.
- The paired Worker allowlist is present in backend PR #10, but the deployed Worker remains on its existing contract. No live remote round-trip or second-device acceptance is claimed.
- A fresh packaged build still needs learner-operated installation, topic creation, revision capture and restart/persistence acceptance on the target Kubuntu machine.
- Onboarding, contextual system messages, Todo hierarchy and broader workflow simplification remain in the separate UX workstream; this implementation does not claim those features are complete.

## 8. Product decision — Learning Targets interface retired

The standalone Learning Targets screen has been removed from navigation, and its dedicated UI module and browser test have been deleted. It introduced a second, poorly explained planning vocabulary and required students to maintain a separate objective graph before its value was visible. That is not an acceptable core workflow.

The underlying capabilities are not all worthless. The mixed-session Scheduler still uses the internal target model for legacy explicit links, fine-grained evidence dimensions, prerequisite gates and unresolved/evidence-backed lifecycle obligations. That legacy engine remains in place for compatibility, but new practice-to-Topic associations no longer require Learning Target links for source-native Topic evidence or coverage balancing.

However, the internal model still depends on manually created Learning Targets, and the retired screen was the only general-purpose way to create those associations. The engine is therefore not yet a satisfactory student-facing workflow.

The replacement is **not another standalone tool or a cosmetic rename**. Topics are the student-facing curricular organisation point. Existing Memory and Exam Questions workflows now support direct Topic association, and Scheduler projects source-native evidence onto Topics while keeping self-reported revision separate. The remaining migration is to move lifecycle, prerequisite and reactivation decisions off manually maintained Learning Targets where the same value can be represented cleanly through Topics or other existing records. Fine-grained evidence dimensions and confirmed prerequisites should remain optional internal capabilities only where they produce demonstrable scheduling value; they must not become mandatory student administration.

Existing Learning Target records, links, prerequisites, assessment associations and sync data are preserved for now. No destructive schema migration or automatic reassignment has been performed.

## 9. Topic-linked assessment urgency

The Scheduler assessment calendar now selects Topics rather than Learning Targets. Assessment records persist topicIds; storage validates that each referenced Topic exists in the same subject, while retaining legacy targetIds unchanged for old records. Archiving a Topic does not invalidate historical assessment associations or make backup restore fail.

Confirmed, active upcoming assessments now influence the rolling Topic revisit recommendations only for explicitly mapped Topics. The current transparent provisional rule uses a 28-day preparation window and a capped contribution of up to 8 points, added to the existing elapsed-time, learner-priority and weak-area signals. Completed, cancelled, past, unconfirmed, out-of-window and unmapped assessments contribute zero. Editing, completing or cancelling an assessment refreshes the recommendations immediately.

Model, storage, policy and browser acceptance have been added for normalization, same-subject Topic validation, preservation of archived links, urgency ranking and persistence across reload. This is a Topic-level recommendation signal. Memory cards and Exam Questions now support canonical Topic associations, including per-question-part links; their captured practice evidence is projected separately from self-reported revision. The assessment-allocation policy remains provisional and is not claimed to be fully validated.


## 10. Topic-native practice associations and evidence

- Memory cards store zero or more canonical `topicIds`. The existing deck-builder and Quick Add flows expose the same subject-filtered Topic selector. Storage rejects missing or cross-subject Topic links; archived Topics remain valid for historical associations.
- Exam Questions store question-level `context.topicIds` and per-part `topicIds`. The existing editor and practice-scope filter use canonical Topic selectors. Unmapped legacy IDs remain visible and removable; they are not silently converted into Topic records.
- When a Memory review or Exam Question attempt is recorded, the associated Topic IDs are copied into that immutable evidence event. Later edits to a card or question therefore do not rewrite which Topics the earlier attempt was associated with.
- Scheduler's Topic view reports Memory retrievals and Exam Question attempts separately from learner-reported revision sessions. These are activity/evidence counts, not a mastery estimate. A card review does not count as a full-topic revision, and a self-reported revision does not become demonstrated retrieval.
- Mixed-session coverage balancing can use direct Topic IDs on Memory and Exam Question candidates without requiring a Learning Target link. Legacy Learning Target priority, prerequisite and lifecycle paths remain intact during migration; this implementation does not delete or rewrite their records.
