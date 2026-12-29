# Audit packet: scheduler-workload

**Status: UNCLAIMED.** Claim this packet in `README.md` before work. Work only on `integration/learning-loop-stack`; do not touch main.

Audit every listed path against the exact main baseline. Trace source, callers, UI, storage, sync and tests as relevant. Record concrete findings, not filename summaries. Every path needs purpose, behaviour, delta, dependencies, user impact, data impact, risks, evidence, confidence and keep/adapt/defer/reject/restore recommendation. For removals, inspect main implementation and prove the replacement or record the capability loss.

## Assigned paths (46)
- [ ] `src/tools/commitmentWorkloadPolicy.js` — added
- [ ] `src/tools/dailyWorkloadEnvelopePolicy.js` — added
- [ ] `src/tools/essentialWorkPolicy.js` — added
- [ ] `src/tools/schedulerAvailabilityPolicy.js` — added
- [ ] `src/tools/schedulerDecisionExplanation.js` — added
- [ ] `src/tools/schedulerHorizonPlanningPolicy.js` — added
- [ ] `src/tools/schedulerReplanTriggerPolicy.js` — added
- [ ] `src/tools/schedulerRevisionDiffPolicy.js` — added
- [ ] `src/tools/schedulerRevisionReservationPolicy.js` — added
- [ ] `src/tools/schedulerSessionPlacementPolicy.js` — added
- [ ] `src/tools/schedulerSourceAdapter.js` — added
- [ ] `src/tools/schedulerSourceWatermarkPolicy.js` — added
- [ ] `src/tools/schedulerTodoFinishPolicy.js` — added
- [ ] `src/tools/schedulerTool.js` — added
- [ ] `src/tools/taskChecklistModel.js` — added
- [ ] `src/tools/taskEffortPolicy.js` — added
- [ ] `src/tools/tasksModel.js` — modified
- [ ] `src/tools/tasksTool.js` — modified
- [ ] `src/tools/todoEssentialWorkloadPolicy.js` — added
- [ ] `tests/browser/scheduler_obligation_source_changes.py` — added
- [ ] `tests/browser/scheduler_replanning.py` — added
- [ ] `tests/browser/scheduler_revision_history.py` — added
- [ ] `tests/browser/scheduler_source_watermark.py` — added
- [ ] `tests/commitmentWorkloadPolicy.mjs` — added
- [ ] `tests/dailyWorkloadEnvelopePolicy.mjs` — added
- [ ] `tests/dailyWorkloadScenarioMatrix.mjs` — added
- [ ] `tests/dailyWorkloadSelectionPolicy.mjs` — added
- [ ] `tests/essentialWorkPolicy.mjs` — added
- [ ] `tests/scheduler-plan-revision-storage.test.mjs` — added
- [ ] `tests/schedulerAvailabilityPolicy.mjs` — added
- [ ] `tests/schedulerDecisionExplanation.mjs` — added
- [ ] `tests/schedulerHorizonPlanningPolicy.mjs` — added
- [ ] `tests/schedulerHorizonScenarioMatrix.mjs` — added
- [ ] `tests/schedulerPlanRevisionManifest.test.mjs` — added
- [ ] `tests/schedulerReplanTriggerPolicy.mjs` — modified
- [ ] `tests/schedulerRevisionDiffPolicy.mjs` — added
- [ ] `tests/schedulerRevisionReservationPolicy.mjs` — added
- [ ] `tests/schedulerSessionPlacementPolicy.mjs` — added
- [ ] `tests/schedulerSourceAdapter.mjs` — added
- [ ] `tests/schedulerSourceWatermarkMateriality.mjs` — added
- [ ] `tests/schedulerSourceWatermarkPolicy.mjs` — added
- [ ] `tests/schedulerTodoFinishPolicy.mjs` — added
- [ ] `tests/taskChecklistModel.mjs` — added
- [ ] `tests/taskEffortPolicy.mjs` — added
- [ ] `tests/todoEssentialWorkloadPolicy.mjs` — added
- [ ] `tools/scheduler.html` — added

## Findings
(To be completed by claimed worker.)
