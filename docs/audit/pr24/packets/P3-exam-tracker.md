# P3 — Exam Questions, marking and Tracker

**Deliverable:** `docs/audit/pr24/reports/P3-exam-tracker.md`

## Mission
Audit the complete question lifecycle and determine which learning/assessment capabilities are worth independently rebuilding.

## Primary source paths
- `src/tools/examQuestionModel.js`
- `src/tools/examQuestionEvidence.js`
- `src/tools/examQuestionSelectionPolicy.js`
- `src/tools/examQuestionTool.js`
- `src/tools/attemptTimingPolicy.js`
- `src/tools/examQuestionTrackerAnalytics.js`
- `src/tools/trackerTool.js`
- `src/tools/assessmentModel.js`
- `src/tools/assessmentPriorityPolicy.js`
- Structured marking / criterion code and relevant tests.
- `tools/exam.html`, `tools/tracker.html` only where necessary to understand actual UX.

## Questions
1. Trace canonical question → parts → attempt → marking → correction/history → analytics.
2. Are questions and attempts immutable/versioned in a way that protects truth without burdensome history?
3. How are marks/denominators, confidence, exposure, timing and lost-mark reasons captured?
4. What does the Tracker calculate from canonical data? Verify that it is read-only and not duplicating state.
5. What is the actual role of mark-scheme criteria and part-level outcomes? Are they optional and usable?
6. Are timing estimates robust, explainable and used in a live decision? Separate estimates from unconnected helpers.
7. What important workflows are missing or unnecessarily elaborate?
8. Compare with current main and identify net-new ideas only.

## Explicit cautions
- Do not treat analytics quantity as learner value.
- Preserve the user's requirement for custom tests/question banks where relevant, but do not assume this PR implements them.
- Distinguish user-entered evidence from inferred performance.
- Avoid reproducing whole exam papers or copyrighted source material in report examples.

Use the common report template.
