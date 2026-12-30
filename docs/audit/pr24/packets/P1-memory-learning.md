# P1 — Memory, retrieval and learning evidence

**Deliverable:** `docs/audit/pr24/reports/P1-memory-learning.md`

## Mission
Audit the Memory learning model and evidence pipeline. Determine which behaviours materially improve reliable recall, repair and explainability, and which are speculative machinery.

## Primary source paths
- `src/learningEvidence.js`
- `src/tools/memoryTool.js`
- `src/tools/memoryPolicy.js`
- `src/tools/memoryCandidatePolicy.js`
- `src/tools/memoryQueueScopePolicy.js`
- `src/tools/learnerProfilePolicy.js`
- `src/tools/learningSessionLifecycle.js`
- `src/tools/sessionProgressPolicy.js`
- `src/tools/sessionRepairPolicy.js`
- `src/tools/retentionCalibrationHistory.js`
- `src/tools/retentionCalibrationPolicy.js`
- `src/tools/retentionPredictionModel.js`
- `src/tools/retentionSessionAdapter.js`
- Related tests and docs where they prove a specific contract.

## Questions
1. What is the actual Memory review loop? Trace candidate selection → answering → grading/outcome → persistence → next review.
2. Which evidence fields are durable, account/workspace scoped and actually consumed by live policy?
3. What does the learner profile change in production? Identify every live reader and distinguish it from saved-but-unused fields.
4. Does calibration or retention prediction alter live review intervals, or merely record forecasts/evaluation? Verify call sites.
5. How are failed retrievals, uncertainty, repair and first-pass outcomes represented? Are distinctions useful and truthful?
6. What is the relationship between Memory sessions and Scheduler sessions? What is owned by each?
7. What user-visible capabilities are absent from current main, and which are already stronger there?

## Explicit cautions
- Do not assume a sophisticated predictor is valuable because it has a model or benchmark.
- Separate S/D/U/confidence-style existing main behaviour from newer evidence ledger/profile concepts.
- Avoid proposing a generic standalone SRS product. Evaluate ecosystem integration with Topics, custom tests, Error Log and Scheduler.
- Do not spend time redesigning the owner's Scheduler.

Use the common report template. Report only evidence-backed product findings.
