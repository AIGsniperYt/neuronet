# Explicit typed learning-target prerequisites

**Status:** Pure model and readiness policy implemented on the feature branch; persistence, learner-facing editing and Scheduler integration are not yet implemented.
**Policy version:** 1

## Purpose

A prerequisite is a directed, explicit relationship between two learning targets: one target is the prerequisite; another is the target whose readiness depends on it. This is different from a practice-to-target link and different from a generic Mindmap association.

For example, a learner may explicitly state that secure retrieval of a foundational Biology concept is required before a more advanced target should be treated as ready for independent application practice.

## Rules

- Both target IDs must exist, be active and belong to the same subject.
- A target cannot be its own prerequisite.
- The required evidence dimension is explicit (for example, retrieval or application).
- The minimum acceptable phase is explicit: consolidation or maintenance. Acquisition cannot satisfy a prerequisite.
- Every stored relationship must be explicitly learner-confirmed. Unconfirmed metadata candidates are not prerequisite edges.
- Enforcement is either **advisory** or a learner-confirmed **gate**. Advisory relationships explain dependencies but never block eligibility.
- Gate relationships block dependent-target eligibility until the named dimension reaches the required phase. Missing evidence is reported as unknown, not as a failed attempt; an explicit gate remains unverified while evidence is unknown.
- Active prerequisite edges must form a directed acyclic graph. Cycles are rejected rather than silently broken or arbitrarily ordered.
- Archived edges are retained as history but do not affect graph ordering or readiness.

## Readiness output

For each dependent target, the policy reports each prerequisite's target ID, dimension, required phase, observed phase, status (met, not-yet-met, or unknown), source-native evidence references (source, evidence ID, classification and timestamp where available), enforcement, whether it blocks eligibility, and a plain-language reason. Missing evidence has an empty reference list and remains unknown. Results are deterministic and sorted.

The readiness projection consumes the existing dimension-specific Learning Target lifecycle profile. It does not merge evidence dimensions or invent a universal mastery score.

## Deliberate non-goals in this first slice

- No automatic inference from Mindmap links, tags, matching titles or shared subject.
- No persistence store, sync collection, UI or Scheduler candidate filtering yet.
- No automatic promotion from advisory to gate.
- No global prerequisite ordering across subjects.
- No claim that the default phase thresholds are empirically optimal.

The pure model is the contract foundation. Persistence and user confirmation UX must be designed around these rules before any gate is allowed to influence live scheduling.
