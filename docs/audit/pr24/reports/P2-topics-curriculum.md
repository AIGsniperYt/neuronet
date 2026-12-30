# P2 — Topics, curriculum and revision evidence

**Agent:** P2 — Topics / curriculum audit  
**Source SHA inspected:** `094214941db94d7a61c83104617d78cf279b15f0`  
**Current main SHA inspected:** `94073ec0d82ebee50da175dda1c016df60bdce73`  
**Date:** 2026-12-30

## Executive finding

The source snapshot contains a coherent Topic-first model: stable subject-owned Topics, append-only learner-reported revision events, separate Memory and exam evidence projections, explainable revisit ranking, and explicit Topic-to-assessment associations. The strongest product ideas are not a new curricular hierarchy; they are the separation of revision activity from learning evidence, balanced revisit recommendations with visible reasons, and explicit assessment coverage. Current `main` already has a canonical Topics tool, manual revision history, task/exam/Memory maintenance logging, Topic associations in Memory and exam workflows, and a Scheduler surface for topic maintenance. It therefore already implements much of the everyday Topic workflow, and in several maintenance paths it is more integrated than the source snapshot's self-report-only history. The source's additional recommendation and assessment policies are not present in current main's Topics model/runtime, but their weights are explicitly provisional and should not be treated as validated learning science. The source has no Learning Target entity or prerequisite graph in the inspected Topic design; it uses Topic IDs directly, which matches the owner's boundary. I recommend retaining the product concepts of transparent, balanced Topic revisit recommendations and explicit assessment mapping for independent design, while rejecting any target catalogue, prerequisite graph, or implementation transplant. **Overall confidence: high** for the model/runtime comparison; **medium** for completeness of every peripheral integration because this was a bounded lane audit.

## Scope inspected

- **Source paths:** `src/tools/topicModel.js`; `src/tools/topicEvidencePolicy.js`; `src/tools/topicRevisionPolicy.js`; `src/tools/assessmentModel.js`; `src/tools/assessmentPriorityPolicy.js`; `src/tools/schedulerTool.js`; `src/tools/memoryTool.js`; `src/tools/examQuestionTool.js`; `src/db.js`; `docs/product/LEARNER_REVISION_AND_AMBIENT_PLANNING_REQUIREMENTS.md`; `tests/browser/topic_revision.py`.
- **Main paths:** `src/tools/topicsModel.js`; `src/tools/topicMaintenance.js`; `src/tools/topicsTool.js`; `src/tools/tasksTool.js`; `src/tools/questionsTool.js`; `src/tools/memoryTool.js`; `src/tools/customTestModel.js`; `src/tools/attemptStatsModel.js`; `src/db.js`; `src/main.js`.
- **Important symbols / call paths:** source `normalizeTopic`, `createTopicRevisionEvent`, `buildTopicRevisionSummary`, `summarizeTopicEvidence`, `recommendTopicRevisions`, `createAssessmentRecord`, `calculateAssessmentPrioritySignal`, Scheduler `renderTopicPanel`; main `normalizeTopic`, `recordTopicRevision`, `appendTopicMaintenanceRevision`, `summarizeTopicEvidence`, `build*MaintenanceEvent`, `handleTopicMaintenanceEvent`, `initTopicsTool`.

## Findings

### F1 — Canonical Topic is a genuine curricular entity, not a disguised target catalogue
- **Source evidence:** `src/tools/topicModel.js:4-30` normalizes a Topic with a required `subjectId`, stable ID, title, description, priority, weak-area flag, active/archive status and ordering. `src/tools/topicRevisionPolicy.js:12-18` filters archived Topics and optional subject scope. The scheduler exposes Topic creation, priority and weakness controls at `src/tools/schedulerTool.js:640-700`.
- **Runtime status:** Live and wired in the source snapshot: the Scheduler loads Topics and renders the Topic panel; the model is used by revision and evidence policies. The source README and product docs are not the sole evidence.
- **Main comparison:** `src/tools/topicsModel.js:1-10, 120-170` describes canonical broad Topics and normalizes Topic records. Current main's Topic may be unassigned (subject text/ID are optional at the model layer), whereas the source requires a subject ID. Main persists Topics in the `topics` IndexedDB store (`src/db.js:646-652`, `3703-3715`) and presents CRUD/history in `src/tools/topicsTool.js`.
- **Novelty:** Already present in main. Source's stricter subject ownership is a possible invariant, not a reason to create another entity.
- **Learner/product value:** One stable curricular identity can be used across revision, Memory, exam practice and task records without requiring flashcards or question-bank content to exist first.
- **Cost and risks:** Requiring a subject may be desirable for curriculum integrity, but main currently tolerates unassigned Topics. Tightening that rule would be a product/data decision, not an automatic improvement. Do not add target-like child entities, lifecycle states or prerequisite edges.
- **Recommendation:** **DEFER** subject-required validation until the owner decides whether unassigned Topics remain useful; otherwise keep the canonical Topic model.
- **Confidence:** high.

### F2 — Lightweight revision history and source provenance are sound; main already has broader maintenance coverage
- **Source evidence:** `src/tools/topicModel.js:31-53` creates a revision event with Topic/subject IDs, timestamp, learner-reported source and self-reported provenance. `buildTopicRevisionSummary` returns latest revision, count, distinct revision days and latest provenance. `src/db.js` defines the `topicRevisionEvents` store and indexes by Topic, subject and occurrence time (inspect around the Topic revision store creation and accessors).
- **Runtime status:** Live and wired: `src/tools/schedulerTool.js:642-648` passes Topic revision events into the recommendation policy; `renderTopicPanel` displays last revision, session count and distinct days, and exposes the one-action “I've revised this today” control (`src/tools/schedulerTool.js:650-700`). The browser workflow test `tests/browser/topic_revision.py:23-100` exercises the UI and verifies the stored revision event. The test is corroboration, not the only evidence.
- **Main comparison:** Main embeds revisions in each Topic record. `src/tools/topicsModel.js:184-238` implements `normalizeRevision` / `recordTopicRevision`; `src/tools/topicsTool.js:1-20, 100-180` renders revision history and a manual revision action. More importantly, main's `topicMaintenance.js` builds events for completed linked Tasks (`184-205`), Memory sessions (`138-180`) and exam attempts (`287-305`), and `src/main.js:2514-2565` routes these through the confirmation/automatic maintenance handler. Main therefore already captures more activity types in Topic history than the source's standalone self-report event mechanism.
- **Novelty:** The source's append-only, separately indexed event collection is a different persistence shape, not a clear product improvement over main's embedded history. The one-action external revision concept is already supported by main's manual revision flow. Main's task/exam/Memory automatic maintenance is broader.
- **Learner/product value:** Revision outside NeuroNet should count when the learner says it happened; recording it must remain low-friction and must not claim mastery. Automatic capture from linked work can reduce logging burden.
- **Cost and risks:** Separate event stores add sync/index/backup and deletion consistency work. Embedded histories may grow with use and couple Topic writes to event writes. Automatic capture risks crediting incidental activity as full-topic revision; current main mitigates this with ask/auto preferences, undo, and source-specific labels, but the meaning of “maintenance” should remain explicit.
- **Recommendation:** **ACCEPT FOR INDEPENDENT REIMPLEMENTATION** only the product rule that manual self-report must remain available and distinct from automatically inferred maintenance; do not replace main's storage shape merely to match the source.
- **Confidence:** high.

### F3 — Activity and outcome evidence are correctly kept separate from mastery
- **Source evidence:** `src/tools/topicEvidencePolicy.js:1-110` projects Memory review and exam-attempt evidence onto known Topic IDs. It counts Memory retrievals and exam attempts separately, retains latest Memory grade and latest exam score ratio, and labels the result as activity/outcomes rather than mastery. Self-reported revision events are deliberately excluded. The source Scheduler renders practice evidence with the explicit caveat “not a mastery rating” (`src/tools/schedulerTool.js:650-680`).
- **Runtime status:** Live and wired: the Scheduler loads Memory evidence and question attempts (`src/tools/schedulerTool.js:970-1000`) and supplies them to the evidence summary and recommendation functions. Source Memory evidence captures `context.topicIds` for cards (`src/tools/memoryTool.js:1614-1622`); exam questions store Topic context and per-part associations in `src/tools/examQuestionTool.js`.
- **Main comparison:** Main's `src/tools/topicsModel.js:392-424` summarizes manual, task, exam and Memory maintenance entries separately, including Memory card counts. `src/tools/topicMaintenance.js:138-180, 214-260, 287-305` records per-session/per-attempt details and grades/marks where available. Main does not turn these counts into a single Topic mastery score.
- **Novelty:** Already present in main at the level of activity provenance and separate source categories. The source's explicit aggregation of Memory retrievals and exam outcomes into a Topic evidence projection is more analytically expressive, but is not itself a calibrated mastery model.
- **Learner/product value:** Learners can distinguish “I worked on this” from “I can reliably recall/apply this”. A low Memory grade or weak exam outcome should remain an observation, not a verdict about the whole Topic.
- **Cost and risks:** Aggregation can imply comparability where none exists: one card retrieval, one multi-part exam attempt and one self-report are not commensurate units. Latest score only is sensitive to question difficulty and marking completeness. The source does not establish that a score ratio is representative of Topic mastery. Preserve unknown/absent evidence as unknown, not zero mastery.
- **Recommendation:** **ACCEPT FOR INDEPENDENT REIMPLEMENTATION** the separated evidence vocabulary and source-specific summaries; **REJECT** any universal Topic mastery score derived from these raw counts.
- **Confidence:** high.

### F4 — Explainable, balanced Topic revisit ranking is the strongest genuinely new product concept
- **Source evidence:** `src/tools/topicRevisionPolicy.js:1-76` scores active Topics using elapsed days since last self-reported revision (capped at 30), learner priority offset, weak-area bonus and an upcoming-assessment contribution. It sorts deterministically, then applies a per-subject penalty of 2 points for each already-selected Topic to distribute a limited list across subjects. Each result includes a concise reason, last-revised timestamp, revision count and evidence summary. `src/tools/schedulerTool.js:640-660` renders the top five and gives the learner a one-action way to record completion.
- **Runtime status:** Live and wired in source Scheduler: `recommendTopicRevisions` is imported at `schedulerTool.js:1-4`, called by `renderTopicPanel`, and its output is rendered. The policy is not merely a test helper.
- **Main comparison:** Main has Topic sorting, subject filters, revision history and task/exam/Memory maintenance summaries (`src/tools/topicsModel.js:392-435, 666-722`; `src/tools/topicsTool.js`), but no equivalent `recommendTopicRevisions` or `topicRevisionPolicy` in the inspected main tree. Current main's Scheduler is not yet evidenced as presenting a rolling Topic recommendation list.
- **Novelty:** New relative to current main as an integrated Topic revisit-ranking concept. Main already supplies several input signals (manual history, weakness/priority-like controls, linked task and practice activity), but does not combine them into this transparent rolling shortlist.
- **Learner/product value:** Reduces the repeated cognitive work of choosing what to revise, prevents a single subject from monopolising the list, and explains why each Topic appears. This directly supports the requested Topic → revision → rolling recommendation loop.
- **Cost and risks:** The constants are heuristics, not validated learning science. A fixed 30-day elapsed cap, +4 weakness, ±1.5 priority and −2 per prior subject selection can create surprising results at edge cases. It does not model actual available capacity, current workload, topic difficulty, confidence calibration or demonstrated retention. It also uses self-reported revision for recency while showing practice evidence alongside it; the UI must not imply that the latter reset the former.
- **Recommendation:** **ACCEPT FOR INDEPENDENT REIMPLEMENTATION** the explainable, balanced shortlist and reason display; **DEFER** the source's exact weights pending hand-worked scenarios and owner calibration. Keep workload/capacity coordination with the owner's Scheduler work rather than creating a competing scheduler.
- **Confidence:** high on source behaviour and main gap; medium on expected learner benefit until observed in use.

### F5 — Explicit Topic-to-assessment mapping is useful; the date/provenance contract is stricter than main
- **Source evidence:** `src/tools/assessmentModel.js:1-110` defines date-only assessment records, statuses, explicit `topicIds`, and confirmed learner/official provenance. Official records require an HTTPS source URL and verification timestamp, while the module explicitly notes that an upstream producer must actually verify the source. `src/tools/assessmentPriorityPolicy.js:1-115` only contributes urgency for active, confirmed, in-window assessments whose `topicIds` explicitly contain the Topic; it does not infer coverage from subject membership. `src/tools/topicRevisionPolicy.js:20-40` feeds this signal into Topic ranking. Scheduler loads assessments and renders/edit/cancel actions (`src/tools/schedulerTool.js:970-1000`, assessment UI handlers around `900-930`).
- **Runtime status:** Live and wired in the source snapshot: assessment records are loaded by Scheduler and used by the ranking policy. The policy rejects unconfirmed, cancelled, past and out-of-window records. The official-source verification itself is a producer responsibility, not proven by the model's URL validation.
- **Main comparison:** Current main contains an `assessments` sync collection and Scheduler assessment UI/data flow, but the inspected main Topics model and search results show no explicit `topicIds` assessment association or Topic-based assessment priority policy. Main therefore has assessment scheduling but not this source's Topic-specific coverage signal.
- **Novelty:** New relative to main's Topic model. It is a focused relationship between an existing assessment record and canonical Topics, not a new curricular entity.
- **Learner/product value:** An upcoming Biology assessment should raise the priority of the Topics actually included, rather than every Topic in Biology. Explicit coverage avoids falsely assuming that a whole subject is equally assessed.
- **Cost and risks:** Mapping dates and Topics requires learner effort and can become stale when assessment scope changes. Official provenance must not be claimed merely because a URL is syntactically HTTPS. The source's `assessmentPriorityPolicy` default maximum contribution is 80, while `recommendTopicRevisions` supplies a default profile with maximum contribution 8; this policy-level override should be made explicit and tested as a deliberate calibration choice. The source's score is an urgency heuristic, not a complete exam preparation plan.
- **Recommendation:** **ACCEPT FOR INDEPENDENT REIMPLEMENTATION** explicit Topic associations and strict confirmation semantics; **DEFER** automatic official-source claims and urgency calibration until the data producer and owner policy are clear.
- **Confidence:** high on model/policy; medium on official verification and end-to-end editing acceptance.

### F6 — No hidden Learning Targets or prerequisite graph in the inspected Topic path
- **Source evidence:** Topic model, revision policy and assessment policy operate directly on Topic IDs. Exam associations are question-level and part-level; assessment records hold Topic IDs. No Learning Target model, target-link graph, prerequisite edges or target lifecycle policy is imported by the inspected files. The product requirements document explicitly states that Topics are the only curricular structure and that target stores are inert; this is corroborated by the inspected implementation rather than accepted as a documentation claim.
- **Runtime status:** No target/prerequisite path was found in the audited Topic runtime. Other unrelated uses of the word “target” (for example Memory card targets or finite-session obligations) are not curricular Learning Targets.
- **Main comparison:** Main's current tree also has no active curricular Learning Target model in the inspected Topic paths. A scheduler replan-trigger test still names legacy `learningTargets` / `learningTargetLinks` stores, but this is a test fixture/compatibility vocabulary, not evidence of an active Topic target catalogue. Main uses direct Topic IDs in tasks, Memory cards and exam questions.
- **Novelty:** No target architecture to adopt. This is an important non-regression boundary, not a feature.
- **Learner/product value:** The learner maintains one useful Topic list rather than a second objective catalogue and graph.
- **Cost and risks:** Reintroducing targets as “subtopics”, “outcomes”, “competencies” or prerequisite nodes would recreate the rejected maintenance burden unless the owner explicitly approves a concrete learner-facing workflow.
- **Recommendation:** **REJECT** standalone Learning Targets, target-link collections and prerequisite graphs as part of this extraction.
- **Confidence:** high for the inspected Topic path; medium for the entire repository beyond this lane.

## Missing, misleading or unproven claims

- The source's exact revisit weights are described as provisional and are not calibrated against observed learner outcomes (`assessmentPriorityPolicy.js` comment and policy defaults). Synthetic scenario tests do not establish efficacy.
- The source's official assessment provenance model validates HTTPS URL shape and requires a verification timestamp; it does not independently verify the URL's contents or authenticity.
- Topic evidence summaries are not mastery estimates. The latest score ratio is not adjusted for question difficulty, number of marks, marking reliability or topic coverage.
- A revision event's subject and Topic IDs are validated for presence in `createTopicRevisionEvent`, but this module alone does not establish that the Topic actually belongs to that subject. Any cross-record invariant depends on persistence-layer validation.
- Main's automatic maintenance records are not equivalent to full-topic self-reported revision. A completed task, Memory deck session or linked exam attempt can be narrower than the Topic; user-facing language must preserve the distinction.
- Source code includes a separate Topic revision event store and assessment collection, but this report does not claim remote sync, cross-device conflict behaviour or production persistence acceptance beyond the inspected code paths.
- The source browser test demonstrates one learner journey; it does not prove recommendation quality, long-term learning benefit or all association edge cases.

## Regressions and unnecessary complexity

- Do not adopt the source's separate event-store persistence shape simply because it is append-only. Main already stores revisions within Topic records and supports auto-maintenance provenance; a second history source would risk duplicate timelines and sync/deletion complexity.
- Do not promote Memory retrieval counts or exam score ratios into a Topic mastery percentage. Evidence units are heterogeneous and incomplete.
- Do not treat every automatic activity as a self-reported full-topic revision. Keep manual revision and auto-maintenance visibly distinct; consider whether task completion should be an optional maintenance prompt rather than an automatic recency reset.
- Do not treat assessment date confirmation as proof that assessment scope is complete. Topic mappings are explicit learner-maintained associations and may be partial.
- Do not preserve the source's exact ranking weights as permanent policy. The subject-balance penalty and priority factors are arbitrary initial heuristics requiring worked scenarios.
- Do not create a target catalogue, prerequisite graph, target lifecycle or reactivation engine under renamed abstractions.

## Cross-lane referrals

- **P1 — Memory / learning evidence:** Review whether Memory's card-level Topic associations and historical evidence snapshots preserve enough provenance, and whether analysis/quote review paths remain unassociated. This report only inspected the Topic-facing capture/projection surface.
- **P3 — Exam Questions / marking:** Review question-level versus part-level Topic mapping, historical attempt snapshots, unmarked attempts and partial marks. The Topic evidence policy consumes these observations but does not audit their full lifecycle.
- **P4 — Scheduler / workload:** Review how a Topic shortlist should coexist with available time, fixed commitments and daily workload. This report recommends the shortlist concept only, not a competing scheduling architecture.
- **P5 — Tasks / commitments:** Review whether completed task links are sufficiently specific to justify automatic Topic maintenance and whether recurring commitments should count. This report only inspected task completion hooks.

## Questions requiring owner decision

- Should canonical Topics remain optionally unassigned in main, or should every Topic require a canonical subject?
- Should task completion auto-credit Topic maintenance, ask first, or be excluded unless the task is explicitly a revision activity?
- Should completed Memory/exam activity affect the Topic's “last revised” timestamp, or remain a separate evidence timeline that informs ranking without resetting self-reported revision recency?
- What is the intended assessment mapping workflow and who can assert official provenance? Should learner-confirmed scope be the default?
- Should the first rolling recommendation be deliberately simple (elapsed time + priority/weakness + subject balance), with workload capacity handled by the Scheduler separately?

## Verification limitations

- Source and main were inspected at the exact SHAs stated above. Current-main code search resolved to `94073ec0d82ebee50da175dda1c016df60bdce73`; no branch movement is implied.
- This is a source inspection, not a local execution of the browser suite. The browser test was read but not run.
- The audit did not inspect every database migration, cloud backend validator, backup/import path, or every Memory/Exam analysis subtype.
- Main code search was used to identify current-main equivalents; absence claims are scoped to the inspected Topic/Scheduler model and runtime files, not every possible string or dormant branch.
- No product code, tests, workflows, schemas or coordination files were changed. This report is the sole intended file in this agent's PR.
