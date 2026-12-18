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
