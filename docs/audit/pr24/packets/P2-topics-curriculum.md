# P2 — Topics, curriculum and revision evidence

**Deliverable:** `docs/audit/pr24/reports/P2-topics-curriculum.md`

## Mission
Determine whether PR #24's Topic-first curriculum model offers useful requirements, behaviours or edge cases beyond current main.

## Primary source paths
- `src/tools/topicModel.js`
- `src/tools/topicEvidencePolicy.js`
- `src/tools/topicRevisionPolicy.js`
- `src/tools/assessmentModel.js`
- `src/tools/assessmentPriorityPolicy.js`
- Topic/assessment portions of `src/tools/memoryTool.js`, `src/tools/examQuestionTool.js`, `src/tools/schedulerTool.js`
- `docs/product/LEARNER_REVISION_AND_AMBIENT_PLANNING_REQUIREMENTS.md`
- `tests/browser/topic_revision.py` and relevant Topic/assessment tests.

## Questions
1. Is Topic a genuinely canonical curricular entity or just a selector/tag with loose links?
2. What is stored as Topic revision history, evidence, activity and mastery? Are these carefully distinguished?
3. Which activities update maintenance/last-revised state: in-app revision, homework, custom tests, external self-report, exam practice?
4. Does Topic recommendation logic use evidence transparently? Identify ranking formulas, weights, hard gates and tie-breaking.
5. Does the implementation preserve unknown evidence rather than falsely infer mastery?
6. How do assessment links, subject associations, coverage and priorities work in practice?
7. Are there hidden Learning Target remnants or prerequisite semantics under renamed abstractions?
8. Compare against current main and owner requirements. What is already present or deliberately rejected?

## Explicit cautions
- User wants Topics as the core curricular entity and has rejected a standalone Learning Targets layer.
- Do not recommend reintroducing target catalogues or prerequisite graphs without a compelling, explicitly stated owner decision.
- Distinguish activity from demonstrated mastery.
- No scheduler architecture redesign.

Use the common report template.
