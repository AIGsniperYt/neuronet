# Feature ledger — strict main-vs-slop comparison

**Purpose:** one authoritative register of plausible positives, with a hard distinction between novelty and duplication. This is an information ledger, not an implementation backlog.

**Refs:** main baseline recorded as `bed2c7018a5140d1b5d33d8c926ea1018c556715`; slop source snapshot `882e08759074164ba6197c502939bb0509e16f75`. Recheck live refs before final sign-off.

## Classification key
- **NEW:** absent from main, supported by direct evidence.
- **SUPERIOR:** equivalent exists in main, but slop shows a concrete better method.
- **ALREADY IN MAIN:** duplicate; not owner-report material.
- **REGRESSION/TRADE-OFF:** worse or removes existing main capability.
- **UNPROVEN:** not enough evidence; exclude from endorsed findings.

## Candidate register

| Candidate | Initial status | Main-side evidence required | Slop-side evidence required | Lane | Final |
|---|---|---|---|---|---|
| Immutable question-content versions + attempt snapshots + append-only marking revisions | UNPROVEN | Current question/attempt model, edit flow, marking history, export/restore | Version model, attempt pinning, marking revision flow | Assessment | OPEN |
| Explicit assessment records with date-only semantics and Topic links | UNPROVEN | Existing assessment/event records and date handling | Assessment model, UI, topic linking | Assessment | OPEN |
| Learner evidence ledger / confidence and repair state | UNPROVEN | Current Memory, topic revision, exam evidence and progress projections | Evidence producers, reducers, session lifecycle | Learning | OPEN |
| Resumable learning sessions and finite repair sweep | UNPROVEN | Current session persistence and resume behaviour | Session state transitions and repair flow | Learning | OPEN |
| Retention prediction / adaptive intervals | UNPROVEN | Existing scheduling/evidence logic | Actual algorithm, calibration and validation | Learning | OPEN |
| Availability-window subtraction with DST-safe fixed events | UNPROVEN | Current calendar/scheduler/timezone logic | Time-window arithmetic and tests | Scheduler | OPEN |
| Daily workload envelopes + finite placement + transparent deferral | UNPROVEN | Current task planning, daily capacity and explanation | Planner algorithm and decision outputs | Scheduler | OPEN |
| Plan revisions + reservation of started/committed work | UNPROVEN | Current scheduler persistence and replanning | Revision model, locks/reservations and replan logic | Scheduler | OPEN |
| Robust capacity estimates (median/MAD) + micro-session recovery | UNPROVEN | Current estimate learning and break model | Estimator math, input data, UI | Scheduler | OPEN |
| Atomic outbox mutation + conflict-preserving reconciliation | UNPROVEN | Main sync/outbox transaction boundaries | Branch mutation/outbox and conflict resolution | Persistence | OPEN |
| Snapshot staging / explicit restore and undo | UNPROVEN | Main backup/restore semantics | Staging, validation, rollback paths | Persistence | OPEN |
| Content-redacted source watermarks / source-native adapters | UNPROVEN | Current cross-tool integration contracts | Watermark and adapter implementation | Persistence | OPEN |
| Qt Markdown filesystem bridge with guarded root and atomic writes | UNPROVEN | Main Qt host/journal/native bridge | Branch bridge, path checks, atomic save, caller | Desktop | OPEN |
| Isolated sample workspace / safe demo reset | UNPROVEN | Main onboarding/demo/sample state | Workspace isolation and reset guarantees | Onboarding | OPEN |
| Dismissible system messages with expiry/cooldown/deduplication | UNPROVEN | Main notification/message lifecycle | Message model and rendering/dismiss logic | Onboarding | OPEN |
| Task suggestion response history / quick-win suggestions | UNPROVEN | Main task suggestions and feedback persistence | Suggestion history and decision logic | Onboarding | OPEN |

## Excluded from the positive shortlist pending evidence
- Existing Topics workflow, manual Error Log, custom-test modes, rich Tasks, Mindmap cross-tool navigation, Timer task association, signed desktop release pipeline: prior audit reports indicate main already has these and the slop branch removes or narrows them.
- Generic SRS, generic "AI" recommendations, UI restyling, code volume, and test count are not valuable findings by themselves.

## Update protocol
Every row must end as NEW, SUPERIOR, ALREADY IN MAIN, REGRESSION/TRADE-OFF, or UNPROVEN, with exact main and slop references in the lane report. Never upgrade a row on intuition.
