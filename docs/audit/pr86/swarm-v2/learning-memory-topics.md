# Audit packet: learning-memory-topics

**Status: UNCLAIMED.** Claim this packet in `README.md` before work. Work only on `integration/learning-loop-stack`; do not touch main.

Audit every listed path against the exact main baseline. Trace source, callers, UI, storage, sync and tests as relevant. Record concrete findings, not filename summaries. Every path needs purpose, behaviour, delta, dependencies, user impact, data impact, risks, evidence, confidence and keep/adapt/defer/reject/restore recommendation. For removals, inspect main implementation and prove the replacement or record the capability loss.

## Assigned paths (53)
- [ ] `src/learningEvidence.js` — added
- [ ] `src/tools/learnerProfilePolicy.js` — added
- [ ] `src/tools/learningCoverageBreadthPolicy.js` — added
- [ ] `src/tools/learningSessionLifecycle.js` — added
- [ ] `src/tools/memoryCandidatePolicy.js` — added
- [ ] `src/tools/memoryPolicy.js` — added
- [ ] `src/tools/memoryQueueScopePolicy.js` — added
- [ ] `src/tools/memoryTool.js` — modified
- [ ] `src/tools/microSessionPolicy.js` — added
- [ ] `src/tools/mixedLearningSessionPolicy.js` — added
- [ ] `src/tools/retentionCalibrationHistory.js` — added
- [ ] `src/tools/retentionCalibrationPolicy.js` — added
- [ ] `src/tools/retentionPredictionModel.js` — added
- [ ] `src/tools/retentionSessionAdapter.js` — added
- [ ] `src/tools/sessionProgressPolicy.js` — added
- [ ] `src/tools/sessionRepairPolicy.js` — added
- [ ] `src/tools/topicEvidencePolicy.js` — added
- [ ] `src/tools/topicMaintenance.js` — removed
- [ ] `src/tools/topicModel.js` — added
- [ ] `src/tools/topicRevisionPolicy.js` — added
- [ ] `src/tools/topicSessionPlanningPolicy.js` — added
- [ ] `src/tools/topicsModel.js` — removed
- [ ] `src/tools/topicsTool.js` — removed
- [ ] `tests/browser/topic_revision.py` — added
- [ ] `tests/e2e_topics_evidence.mjs` — removed
- [ ] `tests/e2e_topics_maintenance_slice2.mjs` — removed
- [ ] `tests/e2e_topics_maintenance.mjs` — removed
- [ ] `tests/learnerProfilePolicy.mjs` — added
- [ ] `tests/learningCoverageBreadthPolicy.mjs` — added
- [ ] `tests/learningEvidence.mjs` — added
- [ ] `tests/learningSessionLifecycle.mjs` — added
- [ ] `tests/memoryCandidatePolicy.mjs` — added
- [ ] `tests/memoryPolicy.mjs` — added
- [ ] `tests/memoryQueueScopePolicy.mjs` — added
- [ ] `tests/microSessionPolicy.mjs` — added
- [ ] `tests/mixedLearningSessionPolicy.mjs` — added
- [ ] `tests/retentionCalibrationHistory.mjs` — added
- [ ] `tests/retentionCalibrationPolicy.mjs` — added
- [ ] `tests/retentionPredictionBenchmark.mjs` — added
- [ ] `tests/retentionPredictionModel.mjs` — added
- [ ] `tests/retentionSessionAdapter.mjs` — added
- [ ] `tests/sessionProgressPolicy.mjs` — added
- [ ] `tests/sessionRepairPolicy.mjs` — added
- [ ] `tests/tasks-topics-storage.test.mjs` — removed
- [ ] `tests/topic-storage.test.mjs` — added
- [ ] `tests/topicMaintenance.mjs` — removed
- [ ] `tests/topicModel.mjs` — added
- [ ] `tests/topicRevisionPolicy.mjs` — added
- [ ] `tests/topics-storage.test.mjs` — removed
- [ ] `tests/topics.mjs` — removed
- [ ] `tests/topicSessionPlanningPolicy.mjs` — added
- [ ] `tools/memory.html` — modified
- [ ] `tools/topics.html` — removed

## Findings
(To be completed by claimed worker.)
