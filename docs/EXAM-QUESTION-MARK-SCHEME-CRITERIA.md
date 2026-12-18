# Structured mark-scheme criteria (first implementation slice)

## Source of truth

The original mark-scheme text is always retained verbatim on the question and remains visible in the Exam Question view. Structured criteria are optional, learner-authored annotations; they never replace the supplied scheme and never calculate the overall awarded mark automatically.

## Criterion definitions

Each optional criterion has a stable ID, text, optional mark value, optional question-part link, optional category, and optional rule metadata:

- **Independent:** a standalone point.
- **Alternative:** an accepted alternative within a shared group ID.
- **Conditional:** a point whose applicability depends on a rule in the group notes.
- **Grouped:** criteria that belong to a shared marking rule.
- **Holistic:** a criterion requiring overall human judgement.

Alternative, conditional and grouped criteria require a group ID. Rule notes remain free text so the learner can preserve exam-board wording, dependencies and exceptions without NeuroNet pretending to interpret a mark scheme automatically. A criterion may be worth multiple marks.

Criteria are part of the question's versioned assessment content. Editing criteria increments the content version and retains the previous criteria in the question's content history.

## Attempt evidence

An attempt may record one of: achieved, missed, partial, uncertain, or not applicable. Absence of an outcome means **not recorded**, not missed. Partial outcomes require an explicit awarded/available mark pair. A reason or interpretation note is optional.

Criterion outcomes are immutable attempt evidence pinned to the exact question content version. The overall question mark remains separately entered by the learner and is authoritative; criterion marks are diagnostic detail, not an automatic replacement or sum. The system does not attempt to infer the semantic value, difficulty or awardability of a mark from the answer or mark-scheme wording.

The database validates that each criterion outcome references a criterion in the attempt's pinned question version and that any criterion mark denominator matches that definition. Backup replacement applies the same validation.

## Append-only marking corrections

A later self-review or official confirmation is recorded as a separate immutable marking-revision event in the existing synced exam-question event collection. Each revision references the original attempt and its exact question content version, carries a revision number and previous-revision link, and records the new awarded/available marks, marking status/source and a required reason.

The database validates that the referenced attempt exists, the question/version matches, the denominator is unchanged, and the revision chain is contiguous and chronological. Corrections do not create new practice attempts and do not modify the original attempt. Export/restore includes the revision history; sync uses the existing exam-question event collection with a distinct model version.

## Current boundary

This implementation provides optional criterion authoring, versioned storage, per-attempt criterion outcomes, append-only overall-mark corrections and version-correct history display. It also provides a learner-selected lost-mark reason taxonomy (K/C/M/A/P/Q/T) at question-part level or whole-question level when no parts are defined, with optional explanatory notes and Tracker frequency summaries. It deliberately does not parse or auto-convert raw mark schemes, infer criterion outcomes, automatically enforce alternative/conditional group scoring, or revise criterion-level outcomes after an attempt. Human marking remains authoritative.
