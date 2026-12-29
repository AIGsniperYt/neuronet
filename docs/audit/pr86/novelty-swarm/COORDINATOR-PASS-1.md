# Coordinator pass 1 — direct main-side verification

**Status:** preliminary, not final.  
**Inspected live refs:** `main` and `integration/learning-loop-stack` through GitHub file reads on 2026-12-29.  
**Recorded baseline:** main `bed2c7018a5140d1b5d33d8c926ea1018c556715`; slop source snapshot `882e08759074164ba6197c502939bb0509e16f75`. Recheck branch/main heads before final acceptance.

This pass begins the strict filter rather than treating the earlier "worth salvaging" labels as settled. It directly checked the main-side implementations for assessment, attempts/timing, Topics, Tasks, commitments, Journal, sync and scheduler presence.

## Confirmed comparisons

### A. Explicit assessment records and Topic-linked assessment urgency — NEW (high confidence at source level)

**Slop evidence**
- `src/tools/assessmentModel.js` (slop blob `eb68dec555ac119e4221bb3f5fe89cf6f9d993f7`): canonical date-only assessment record; active/completed/cancelled state; explicit subject and Topic IDs; provenance and confirmation.
- `src/tools/assessmentPriorityPolicy.js` (slop blob `a4f544983b8cc6ff8aeb9b10d78800fedf110fc8`): explicit confirmed assessment-to-Topic urgency with a human-readable reason and configurable lead window/cap.

**Main evidence**
- `src/tools/assessmentModel.js` is absent on main (direct fetch returned 404).
- Main `src/schema.js` is schema v18 and its documented collection contract covers tasks, commitments, topics, exam questions/papers/attempts and Error Log; no assessment collection is present.
- Main `src/db.js` is DB v28; no assessment model import was found in its import header.
- Main Tasks/Commitments provide due dates and recurring commitments, but they are not canonical assessment records with explicit Topic associations and provenance.

**Concrete delta**
A separate exam/assessment date object can inform Topic urgency without conflating an exam with a task deadline or inferring that every topic in a subject is assessed.

**Value**
This is a genuinely new data concept for NeuroNet: a confirmed exam date linked to the exact topics it assesses, with a transparent urgency explanation.

**Caveats**
The default 28-day lead window and 80-point cap are explicitly provisional and based on synthetic scenarios, not observed learner outcomes. The model's provenance shape does not independently verify that an "official" source is official. Keep the concept advisory; do not treat its score as a calibrated priority.

### B. Robust question-duration estimation — SUPERIOR APPROACH (medium-high confidence)

**Slop evidence**
- `src/tools/attemptTimingPolicy.js` (slop blob `6196e5a773dbd09b196f92009901daf150919334`): rejects implausible samples; reports median and quartiles; estimates duration hierarchically (question → related skill → subject → global) with shrinkage toward broader evidence; keeps active answering time separate from marking/review dwell; explicitly avoids claiming elapsed duration equals uninterrupted effort.

**Main evidence**
- `src/tools/attemptStatsModel.js` (main blob `cd77be6a7aae0cbf5ca3884ef615e337c2b0e592`) computes `attemptDurationMs` from `startedAt` to `answeredAt`, then reports `averageDurationMs` in `computeQuestionAttemptStats`.
- Main's stats use a simple arithmetic mean over available durations; no median/quartile summary or hierarchical fallback estimator was found in this model.
- Main does already have attempt-level timing and per-question statistics, so timing itself is NOT new.

**Concrete delta**
The branch's robust estimate is more resilient to outliers and sparse exact-question histories, and can fall back to related/subject/global samples. It also distinguishes answering from review/marking time.

**Value**
Better estimates for fitting study work into finite scheduler sessions, without treating one unusually long/short attempt as representative.

**Caveats**
The policy only helps if callers instrument active answering time correctly; paused/background time can contaminate elapsed timestamps. A four-hour universal upper bound is blunt. It is not yet evidence of a fully working adaptive scheduler. Classification: SUPERIOR method for a narrow timing-estimation problem, not a new attempt-history feature.

### C. Scheduler availability and finite session placement — NEW building blocks, NOT a finished scheduler (medium-high confidence)

**Slop evidence**
- `src/tools/schedulerAvailabilityPolicy.js` (slop blob `1f891150a21090031eb2b47bd84229c238138df3`): explicit IANA timezone, learner-declared weekly availability, learner-confirmed fixed events, validation and DST disambiguation.
- `src/tools/schedulerSessionPlacementPolicy.js` (slop blob `98a97b6b81bcea30fc59ae5a823df4d624f934c5`): places whole finite sessions into free intervals; refuses to invent availability; leaves too-long sessions deferred without consuming shorter later opportunities; respects a not-before threshold.

**Main evidence**
- Main has `src/tools/commitmentsModel.js` (blob `30c98c17319bd3cf45ca4776b6202f89b7f4d679`) for recurring commitments and per-date completion, and a rich Tasks system.
- Main `src/tools/schedulerTool.js` and `src/tools/schedulerModel.js` are absent (direct fetch returned 404). No equivalent central availability-window/fixed-event scheduler policy was found in the inspected main files.
- Main's commitments are not the same as explicit permitted study windows plus dated hard blocks.

**Concrete delta**
The branch has reusable mathematics/contracts for turning declared free time into safe finite placement, including timezone/DST handling. Main has the underlying commitments/tasks but no comparable scheduler policy layer.

**Value**
These are useful foundations for the user's desired whole-day scheduler, particularly fixed-vs-flexible boundaries and honest deferral.

**Caveats**
The branch's product UI/orchestration is still a subject-scoped learning planner. It does not solve whole-day allocation across school, homework, projects, work/rest and flexible tasks. These policies alone do not provide the required scheduler. Classification: NEW primitives, not a complete feature.

### D. Topic maintenance — ALREADY IN MAIN (high confidence; branch loses integration)

Main-side direct source check:
- `src/tools/topicsModel.js` (main blob `09e75b26e969858652e8e64b65b1c5c0e0aa1f9b`) includes maintenance evidence normalisation for task, exam/custom-test and Memory activity.
- `src/tools/topicMaintenance.js` (main blob `7b0fb5ba9cb27eb1800dbfe4aa242a613ce6d895`) builds linked activity evidence and maintenance records.
- `src/tools/topicsTool.js` (main blob `84c483b37579daecbacddd2046a24774519a7c81`) exposes the Topics experience and manual revision recording.
- The main Topics model's header says manual revisions are student-reported, but the maintenance evidence helpers exist separately. Do not flatten those two contracts: activity attribution is evidence, not proof of mastery.

**Verdict**
The branch's smaller topic record/revision event model is not a superior replacement. Main's topic-maintenance attribution is richer and more integrated. Any genuinely new topic-level prediction or evidence ranking still needs its own direct comparison.

### E. Custom-test selection — ALREADY IN MAIN (high confidence)

Main `src/tools/customTestModel.js` (blob `da63d0550dedee0977893ee75f6fe14f9755275d`) already defines `new`, `weakness`, `coverage`, `mixed`, and `selected` modes, defaults to 10 and caps at 50, filters by Topic/paper, and uses attempt history. The branch's new practice-selection modes are not themselves a novel capability. Version-aware attempt history remains a separate candidate.

### F. Task suggestion response history — possible NEW but not yet accepted

Slop `src/tools/taskSuggestionResponseModel.js` (blob `96e87ad9fec819818098fe19c538e1a2cc6f8c62`) records opened/deferred/dismissed responses as date-keyed events. Main's Tasks model/tool are rich and include suggestions/estimates, but this pass has not yet traced every main suggestion UI and persistence path. Keep **UNPROVEN** until lane agent verifies that the same feedback history does not already exist.

### G. Journal filesystem bridge — NEW candidate, pending native-host comparison

Main `src/tools/journalModel.js` and `src/tools/journalTool.js` explicitly describe IndexedDB as current storage and a future PC filesystem as planned. Slop adds `desktop/linux/qt/nativeFilesBridge.cpp` (blob `c0e6e70040c41f4d9b565963d88cf715133d09a9`) with a Markdown filesystem bridge. The bridge's implementation and Qt host wiring need a deeper security/caller review before endorsement. Candidate is the specific native filesystem capability, not "Journal exists" (main already has Journal).

## Rejections / caution

- Main's Tasks model/tool are already substantial; the branch's shorter replacement is a regression, not a new scheduler feature.
- Main's attempt history already stores per-attempt marks and part snapshots; don't claim all attempt-history evidence is new. The candidate is specifically immutable whole-question content version pinning and append-only marking revisions, which still needs direct red-team verification.
- Main's timing is not absent; only the robust/hierarchical estimator appears better.
- The new assessment urgency coefficients are transparent but uncalibrated.
- Scheduler availability and placement are policy building blocks; they do not constitute the user's required whole-day scheduler.
- Main's Journal already exists in browser IndexedDB. The native filesystem bridge is only potentially new.
- No backend acceptance, live cloud sync, populated DB migration, or end-user desktop release behaviour is proven by these source reads.

## Next verification
1. Ask assessment lane to prove or reject immutable question version pinning vs main's attempt snapshots.
2. Ask learning lane to inspect current main Memory/SRS and topic evidence, not infer novelty from missing `learningEvidence.js` alone.
3. Ask scheduler lane to compare every policy to main's task/commitment primitives and avoid overselling as a whole-day solution.
4. Ask desktop lane to trace native bridge trust boundary, symlink/TOCTOU and browser fallback.
5. Ask red-team agent to challenge every candidate above, especially whether "new" assessment records are already represented through another main object.
