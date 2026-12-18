# Tracker exam-question analytics

Tracker's exam-question analytics are a read-only projection over the active workspace's canonical Exam Question records and immutable attempt events. They do not create a second attempt store or modify source records.

## Measures

- **Unique-question coverage:** active questions with at least one recorded attempt divided by all active questions in the selected scope. Repeating a question increases attempt count, not the number of unique questions covered.
- **Attempt count:** number of distinct, valid attempt IDs linked to active questions in the scope.
- **First / latest / best:** first and latest are chronological attempts; best is the highest comparable awarded/available mark ratio within the latest attempted content version. This avoids comparing marks from materially different question revisions. Ties for best resolve to the latest attempt. Unmarked attempts remain eligible for first/latest but not best.
- **Marks totals:** awarded and available marks summed across marked attempts. This is an attempt-level total and may include repeat attempts; it is intentionally displayed separately from unique-question coverage. Unknown marks and zero-denominator attempts are omitted from scored-mark totals, never treated as zero.
- **Timing:** mean active answering time over attempts with a recorded non-negative answering duration. Missing timing is excluded, not treated as zero. Marking dwell and planned time are not mixed into answer time.
- **Subject / topic:** groups use canonical subject IDs and question context topicIds. A question linked to multiple topics contributes to each linked topic view; topic coverage is therefore overlapping and must not be summed to reconstruct subject coverage.
- **Archived questions:** excluded from active coverage and the active subject/topic aggregates. Their source records and historical attempts are not deleted.
- **Account/workspace:** data is read through the existing account-scoped database APIs. The projection does not combine records across workspaces.
- **Question view:** shows first/latest/best attempt outcomes and per-question coverage, without inferring skills from unlinked content.
- **Lost-mark reasons:** learner-selected codes are aggregated by code across the selected scope and shown per question. The current preset taxonomy is K (knowledge gap), C (misunderstood concept), M (calculation, units or conversions), A (could not apply knowledge), P (practical / data interpretation), Q (misread the question), and T (imprecise terminology). Multiple codes may be selected for one question part, or at whole-question level when no parts are defined; optional free text adds context. Counts represent selections/attempts, not automatically diagnosed causes or mark-weighted severity.

## Non-inferences

No marks are imputed for unmarked attempts; no lost-mark reason is inferred from an answer, score or criterion outcome; no timing is imputed for untimed attempts; no absent topic or subject is guessed; no skill-level performance is inferred without explicit skill links; no repeated attempt is treated as a new unique question; and no aggregate changes the underlying evidence.
