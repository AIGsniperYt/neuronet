# Assessment history and question versioning — novelty audit

**Compared:** `main` at `bed2c7018a5140d1b5d33d8c926ea1018c556715` against `integration/learning-loop-stack` (PR #86 snapshot; current branch head was inspected through GitHub refs).  
**Scope:** immutable question-content versions, version-pinned attempts, append-only marking corrections, assessment records/Topic links, and historical interpretability.  
**Verdict:** the branch contains a substantial, genuinely distinct historical-integrity model. Main already has the question bank, custom-test selection, per-question attempt history, part-level snapshots, and Topic links; those are not novelty. The real deltas are full versioned assessment content, version-pinned attempt evidence, append-only marking corrections, and a separate assessment-calendar record type.

## Candidate ledger

| Candidate | Classification | Slop evidence | Main evidence | Concrete difference | Confidence |
|---|---|---|---|---|---|
| Full immutable question-content history | **NEW** | `src/tools/examQuestionModel.js`: `createExamQuestionContentSnapshot` (130–145), `examQuestionContentSignature` (257–283), `getExamQuestionContentVersion` (285–293); `src/db.js`: `saveExamQuestion` (around 5810–5900) | `src/tools/questionsModel.js`: `normalizeExamQuestion` (158–189); `src/db.js`: `addExamQuestion` (around 3900) | Main edits one mutable question record. Its attempt model snapshots part labels/available marks/results, not the complete prompt, mark scheme, criteria, or provenance. The branch increments `contentVersion` only when assessment-defining content changes and stores the previous prompt, mark scheme, marks, parts, criteria, and provenance in `contentHistory`. Metadata/taxonomy edits do not create a content version. | High |
| Attempt pinned to exact question version | **NEW** | `src/tools/examQuestionEvidence.js`: `createExamQuestionAttemptEvidence` (197 onward); `src/db.js`: `persistExamQuestionAttempt` (5984 onward), `validateExamQuestionCriterionOutcomes` (5757–5770) | `src/tools/attemptsModel.js`: `normalizeExamAttempt` (71–157); `src/db.js`: `addExamAttempt` (4081–4102) | Main stores `questionId` and attempt part-result snapshots. It has no question content version identifier and does not reject a new attempt opened against stale question content. Branch attempts store `questionVersion`; persistence verifies that version is the current version for a new attempt, and criterion outcomes are checked against that exact version. Historical reads resolve the pinned version via `getExamQuestionContentVersion`. | High |
| Append-only marking corrections | **NEW** | `src/tools/examQuestionEvidence.js`: `createExamQuestionMarkingRevisionEvidence` (135–195); `src/db.js`: `persistExamQuestionMarkingRevision` (6114 onward), `validateExamQuestionMarkingRevisionChain` (5730–5754); `src/tools/examQuestionTool.js`: `saveMarkingCorrection` (1099–1145) | `src/tools/attemptsModel.js`: `normalizeExamAttempt`; `src/db.js`: `addExamAttempt` (4081–4102); `tests/attempts-storage.test.mjs`: “exam attempt CRUD, correction updates in place” (around 100–155) | Main corrects marks by writing the same attempt ID again; the test explicitly expects one attempt after correction. Branch keeps the original attempt immutable and adds a separate revision event with correction reason, marking source/status, original question version, sequence number, and `supersedesRevisionId`. Persistence validates chronology, contiguous numbering, chain linkage, matching attempt/question, version, and denominator. | High |
| First-class assessment calendar records with explicit Topic associations and date provenance | **NEW** (as a record type; Topic linking itself is not new) | `src/tools/assessmentModel.js`: `createAssessmentRecord` (82–118), `normalizeTopicIds` (39–43), `normalizeProvenance` (46–76); `src/db.js`: `getAllAssessments` / `getAssessment` / `saveAssessment` / `deleteAssessment` (7352 onward), `validateAssessmentAssociations` (locate near assessment storage helpers) | `src/tools/questionsModel.js`: `normalizeExamQuestion` (158–189) stores question Topic IDs; `src/db.js`: main schema/store setup and question CRUD contain no `assessments` collection or assessment CRUD. Existing tasks/commitments are not equivalent to a confirmed assessment record. | Branch adds a distinct subject-owned assessment record with date-only date, title, active/completed/cancelled state, explicit `topicIds`, notes, and confirmed learner/official provenance. Save validates subject and each linked Topic together. This is not an exam-question record and does not itself store assessment results. Official-source provenance is shape-validated; the model comment explicitly leaves actual source verification to the producer. | High for record-type absence; medium for end-to-end producer/UI value |
| Existing question bank, custom-test generation, attempt history and Topic links | **ALREADY IN MAIN** | Branch `src/tools/examQuestionTool.js`, `examQuestionSelectionPolicy.js`, `examQuestionEvidence.js` | Main `src/tools/questionsTool.js`, `src/tools/customTestModel.js`, `src/tools/attemptsModel.js`, `src/tools/topicMaintenance.js`; `src/db.js` stores `examQuestions` / `examAttempts` | Main already supports a bank, deterministic custom tests, attempt records/history, part-level mark outcomes, and question/part Topic associations. Do not count these broad capabilities as new. | High |
| Attempt part-result snapshots | **ALREADY IN MAIN** | Branch attempt `parts` evidence | Main `src/tools/attemptsModel.js` lines 87–105 preserve stored part result fields over the current question; `tests/attempts-storage.test.mjs` explicitly edits the question and verifies saved attempt marks/denominator remain unchanged. | Main protects part-level scoring snapshots against later edits. The branch's novelty is the complete content-version reference, not the general idea of snapshotting attempt data. | High |
| Marking-revision history/UI and full old-content rendering | **UNPROVEN** | Branch `examQuestionTool.js` correction form and `getExamQuestionContentVersion` resolver; `examQuestionModel.js` stores full historical snapshots | Main `src/tools/questionsTool.js` renders history, but its source needs current question data; no full old prompt/scheme version resolver exists in main | The branch has the data model and correction form, but this audit did not establish that every historical attempt view/export renders the exact old prompt and mark scheme in all paths. Treat complete UI/export interpretability as unproven, not as delivered merely because snapshots exist. | Medium |

## Detailed findings

### 1. Full question versioning is the strongest assessment-history novelty

Main's `normalizeExamQuestion` returns a single mutable record containing `text`, `marks`, `markScheme`, `parts`, `topicIds`, and timestamps. Main's `normalizeExamAttempt` does deliberately preserve existing `partResults` rather than replacing them from the edited question; the existing storage test verifies that behaviour. That is useful partial historical protection, but it does not preserve the full question wording or mark scheme that the learner saw.

The branch separates the current question from version snapshots. `examQuestionContentSignature` compares prompt, mark scheme, total marks, part assessment content, and marking criteria. `saveExamQuestion` creates a snapshot of the previous content and increments the version only when that signature changes. `getExamQuestionContentVersion` resolves either the current content or a historical snapshot. This provides a stable reference for interpreting an old answer even after editing the bank item.

**Why it matters:** a mark such as 3/5 is not independently interpretable if the original question or mark scheme has since changed. Versioning preserves the assessment context without treating harmless taxonomy edits as new question versions.

### 2. Version-pinned attempts close the gap left by main's partial snapshots

Main's attempt schema includes `questionId`, answer, timestamps, awarded/available marks, and per-part results. It does not include a question-version field. Main therefore cannot prove which complete content revision a learner answered. The branch adds `questionVersion` to every attempt and checks it at write time; a stale view cannot append a new attempt after the question has changed. Idempotent retries of an already committed attempt remain accepted.

The branch also carries response text, review notes, context and question/mark-scheme provenance in the event. Its `criterionOutcomes` are validated against the referenced content version. This is a more precise evidence contract than main's part-result snapshot.

### 3. Append-only marking correction is a clear behavioural improvement

Main's own test describes the current behaviour as “correction updates in place”: `addExamAttempt` performs `put(record)` under the same ID, and the test expects the attempt count to remain one after correction. This destroys the previous awarded mark and does not explain why the correction happened.

The branch's `persistExamQuestionMarkingRevision` uses `add(revision)`, not an overwrite of the attempt. A correction points to the original attempt and exact question version; later corrections explicitly supersede the previous revision. Validation rejects duplicate IDs with different evidence, non-contiguous sequence numbers, broken supersession links, out-of-order timestamps, mismatched question/attempt references, and changed mark denominators.

**Why it matters:** the learner's original self-mark, later teacher/official correction, and final accepted mark can all be inspected. Analytics can choose a latest accepted mark without erasing the original judgement or its provenance.

### 4. Assessment records are distinct from question/topic associations

Main questions already link to Topics, both at question and part level. That does not constitute a record of an upcoming or completed assessment. The branch's `assessmentModel.js` defines a separate record with subject, title, date, status, explicit Topic IDs, notes, and date provenance. `saveAssessment` checks the subject and Topic records in one IndexedDB transaction. The model requires an explicitly confirmed date; an official source must use HTTPS and carry a verification timestamp.

Caveat: the record's `official` type is not proof that the URL was actually checked. The source comment states that a producer must verify it before setting the type. This is assessment-calendar metadata, not a result/grade history, and it should not be confused with immutable question attempts.

## Rejections / boundaries

| Item | Classification | Reason |
|---|---|---|
| Question bank, custom tests, per-question attempts/history | **ALREADY IN MAIN** | Main already implements these product features. |
| Topic association on questions and parts | **ALREADY IN MAIN** | Main question model already stores explicit question/part Topic IDs. |
| Preserving attempt part marks/denominator after question edits | **ALREADY IN MAIN** | Main's attempt normalizer prioritises stored `partResults`; existing storage test verifies it. |
| Complete historical UI/export rendering of the old question and mark scheme | **UNPROVEN** | Version data exists in branch, but this pass did not verify every reader/export path. |
| “Official” assessment provenance as verified fact | **UNPROVEN** | Model validates URL shape and timestamps, not source authenticity; producer must verify. |

## Exact main evidence inspected

- `src/tools/questionsModel.js` — `normalizeExamQuestion` (158–189): one mutable current question shape; no version/history fields.
- `src/tools/attemptsModel.js` — `normalizeExamAttempt` (71–157), especially stored-part-result precedence (87–105): partial immutable snapshot behaviour.
- `src/db.js` — `addExamAttempt` (4081–4102): `put(record)` under the same attempt ID; `examAttempts` store/index setup (665–671).
- `tests/attempts-storage.test.mjs` — “exam attempt CRUD, correction updates in place” and “Later question edits must not rewrite stored attempt snapshots.”
- `src/tools/questionsTool.js` — `renderQuestion` and `renderAttemptHistory` (around 760 onward): history UI is present, but no historical question-content resolver.
- `src/tools/customTestModel.js` — existing custom-test selection model.
- `src/tools/topicMaintenance.js` — existing Topic maintenance evidence from exam attempts.

## Exact branch evidence inspected

- `src/tools/examQuestionModel.js` — `createExamQuestionContentSnapshot` (130–145), `createExamQuestionRecord`, `examQuestionContentSignature` (257–283), `getExamQuestionContentVersion` (285–293).
- `src/tools/examQuestionEvidence.js` — `createExamQuestionMarkingRevisionEvidence` (135–195), `createExamQuestionAttemptEvidence` (197 onward).
- `src/db.js` — `saveExamQuestion` (question-version snapshotting around 5810 onward), `persistExamQuestionAttempt` (5984 onward), `persistExamQuestionMarkingRevision` (6114 onward), `validateExamQuestionMarkingRevisionChain` (5730–5754), assessment CRUD (7352 onward).
- `src/tools/examQuestionTool.js` — `saveMarkingCorrection` (1099–1145).
- `src/tools/assessmentModel.js` — `createAssessmentRecord` (82–118), provenance and Topic ID normalization (39–76).
- `tests/exam-question-storage.test.mjs` — content version increment, metadata-only edit stability, version-pinned attempts, stale-view rejection, backup integrity, and archive retention.
- `tests/examQuestionMarkingRevision.mjs` — revision linkage, supersession and validation tests.

## Open questions / next checks

1. Inspect the branch's assessment-calendar UI and its sync/backup round-trip before claiming the assessment record is fully usable end-to-end.
2. Verify all attempt-history, tracker, backup/export and restore readers resolve `questionVersion` before claiming complete historical display.
3. Confirm whether question content snapshots are immutable by every write path (including import/restore and remote sync), not just `saveExamQuestion`.
4. Check whether mark-scheme provenance is versioned and surfaced alongside each historical version; the model stores it, but display coverage remains unverified.

**Manual design takeaway (not a code-transfer recommendation):** retain an immutable content-version snapshot for every assessment-defining question edit; pin each attempt to that version; record every marking correction as a linked append-only event. Keep assessment-date records separate from question bank entries, with explicit Topic associations and auditable date provenance.
