# Tracker exam-question analytics

## What the view reports

Tracker's Progress view now includes a read-only analytics section over the canonical examQuestions and examQuestionAttempts collections.

- **Unique-question coverage** counts each active question once, regardless of how many times it has been attempted. The denominator is the active question bank in the selected local/account workspace; the numerator is questions with at least one canonical attempt.
- **Attempt count** counts recorded attempt events. It is intentionally separate from unique coverage.
- **First / latest / best** are selected independently. First and latest use event chronology; best uses the highest valid awarded/available ratio. Equal best scores prefer the earlier attempt.
- **Marks across marked attempts** sums awarded and available marks over attempts with both values known and a positive denominator. It is not a unique-question metric and repeated attempts contribute again.
- **Subject and topic summaries** use the subject and topic IDs attached to the canonical question record. Topic links are not guessed from prompt text, skill labels or unrelated evidence.
- Archived questions are excluded by default. Existing workspace isolation is inherited from the current account-scoped IndexedDB connection.

## Unknowns and limitations

- Missing, invalid or unmarked scores are not converted to zero. They remain absent from per-attempt scores and aggregate marks.
- A valid zero mark is preserved as zero when an available-mark denominator is present.
- Questions without subject or topic metadata remain in the overall totals but are not assigned to invented groups.
- This is descriptive accounting, not a measure of mastery, difficulty, learning gain, or causal effectiveness. A high best score does not erase earlier attempts; first/latest/best remain visible separately.
- The view does not infer skill-level performance, alter source records, create duplicate attempt storage, or affect Scheduler selection.
