# P4 — Scheduler and workload allocation

**Deliverable:** `docs/audit/pr24/reports/P4-scheduler-workload.md`

## Mission
Audit PR #24's actual Scheduler behaviour for reusable requirements, integration constraints and failure cases. Do not propose a competing whole-life allocator.

## Primary source paths
- `src/tools/schedulerTool.js`
- `src/tools/schedulerAvailabilityPolicy.js`
- `src/tools/schedulerHorizonPlanningPolicy.js`
- `src/tools/schedulerSessionPlacementPolicy.js`
- `src/tools/schedulerReplanTriggerPolicy.js`
- `src/tools/schedulerRevisionDiffPolicy.js`
- `src/tools/schedulerRevisionReservationPolicy.js`
- `src/tools/schedulerSourceAdapter.js`
- `src/tools/schedulerSourceWatermarkPolicy.js`
- `src/tools/schedulerDecisionExplanation.js`
- `src/tools/essentialWorkPolicy.js`
- `src/tools/dailyWorkloadEnvelopePolicy.js`
- `src/tools/mixedLearningSessionPolicy.js`
- `src/tools/microSessionPolicy.js`
- `src/tools/todoEssentialWorkloadPolicy.js`
- `docs/SCHEDULER-ROLLING-HORIZON-DESIGN.md` and relevant tests.

## Questions
1. What work is actually scheduled as sessions, what merely affects capacity, and what is omitted?
2. How are availability, fixed commitments, workload capacity and session placement represented?
3. Trace source changes → staleness/watermark detection → replan → revision diff → learner explanation.
4. What happens on overrun, missed session, interruption, pause/resume and repair?
5. Which rules are hard constraints versus heuristics or weights? Are they explainable?
6. What are the meaningful edge cases and failure fallbacks?
7. Which requirements remain relevant to the owner's independently implemented Scheduler? Report constraints and integrations, not a replacement design.
8. Compare all findings against current main.

## Explicit cautions
- The owner is manually implementing a superior whole-life Scheduler. Do not spend this packet designing or advocating PR #24's allocator as the future architecture.
- Do not propose silent reshuffling or opaque optimisation.
- The aim is to salvage useful edge cases, contracts and integrations only.

Use the common report template.
