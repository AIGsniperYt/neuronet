# Explicit typed learning-target prerequisites

**Status:** Pure model/readiness policy and account-local persistence with sync/outbox support are implemented on the feature branch. Learner-facing editing and live Scheduler candidate integration remain outstanding.
**Schema:** 1 (database version 27)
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
- No learner-facing prerequisite editor or Scheduler candidate filtering yet.
- No automatic migration from informal Mindmap links, tags or topic metadata.
- No automatic promotion from advisory to gate.
- No global prerequisite ordering across subjects.
- No claim that the default phase thresholds are empirically optimal.

## Persistence and integrity checkpoint — 17 December 2026

- Prerequisites are stored in the account-owned `learningTargetPrerequisites` IndexedDB collection, with subject, prerequisite-target, dependent-target, status and update-time indexes.
- Writes require explicit learner confirmation, validate both endpoints against the canonical target store, enforce same-subject membership, and validate the complete active graph for cycles inside the same read/write transaction.
- Writes and deletes enter the existing cloud-sync outbox; remote replicas therefore receive the same canonical relationship records rather than a derived graph.
- `getAllLearningTargetPrerequisites`, `getLearningTargetPrerequisitesForTarget`, `saveLearningTargetPrerequisite`, `archiveLearningTargetPrerequisite`, and `deleteLearningTargetPrerequisite` expose the persistence contract.
- `replaceLearningTargetPrerequisiteData` validates a complete replacement before committing. `replaceLearningTargetData` can accept a `prerequisites` array to replace targets, practice links and prerequisite edges together; omit it to preserve the existing prerequisite collection, or pass `[]` to clear it.
- Target deletion is rejected while any prerequisite edge (including archived history) still references the target. Remove the edge explicitly before deleting its endpoint; this prevents dangling historical references.
- JSON backup export now includes the prerequisite collection, and JSON restore passes it into the same validated atomic target/link/prerequisite replacement path. Older backups without this field are treated as an empty prerequisite list during import.
- Storage tests cover account isolation, outbox writes, graph validation, archival/deletion, backup replacement and clear behaviour.

The policy still does not affect live scheduling. Advisory/gate readiness must be connected to Scheduler candidates only after the persisted graph and learner-confirmation workflow are surfaced and tested end-to-end.
