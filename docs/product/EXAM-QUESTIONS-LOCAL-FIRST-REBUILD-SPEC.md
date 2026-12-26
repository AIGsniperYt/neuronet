# Exam Questions / local Question Bank — rebuild specification

**Status:** owner-review specification and source-recovery record; not an implementation approval.  
**Audit date:** 25 December 2026.  
**Main baseline inspected:** `5d11335920c33262dafd91018d66fe10eb567ecd`.  
**Product-facing name:** **Exam Questions**.  
**Domain description:** the user's local question bank and exam-practice workspace.

## 1. Decision and purpose

The next substantial learning-tool delivery should be **Exam Questions**, built as a local-first, student-owned question bank: effectively a personal Exampro-style workspace for collecting questions, attempting them, marking them, tracking coverage and generating targeted/custom practice.

"Question Bank" is a useful description of the stored library and was the literal title of the earlier prototype. The current product map and later integrated implementation use **Exam Questions** as the tool name. Use that name in navigation; use "question bank" in explanatory copy.

This is a recommendation to prioritise the missing Exam Questions workflow, not to merge any old branch. The current main already has Memory and Topics; it does not yet have the canonical Exam Question domain, attempt history, marking workflow or custom-test experience. A useful standalone question-practice workflow is therefore a meaningful product gap and can be built against the existing subject/Topic foundation. It should not wait for the full Scheduler redesign.

**Roadmap correction:** the earlier 22 December master checklist put Memory before Exam Questions. That was a provisional generic sequence, not a dependency proven by the application. The current-main audit changes the next-feature priority: Memory and Topics already exist, while the entire Exam Questions workflow is absent. Build the Exam Questions loop next; simplify Memory afterwards without losing its existing review behaviour.

The first delivery should be a usable end-to-end loop:

**collect → organise → select → attempt → mark → record → review history → generate the next useful test.**

A question appearing in a bank is not evidence that it has been attempted; an attempt is not necessarily marked; a mark is not proof of mastery. Preserve those distinctions.

## 2. Current-main boundary (verified)

At the inspected main commit:

- Existing main contains the Memory and Topics tools, subject-owned canonical Topics, Tasks, Tracker and the current local-first IndexedDB foundation.
- Main contains `src/tools/examData/`. That subsystem is for exam-data acquisition and Tracker: course identity, official AQA/OCR/Pearson paper discovery, grade-boundary ingestion, paper/component records, provenance, cache/repository and Tracker-facing APIs.
- **That examData subsystem is not a question bank.** It does not provide canonical question records, question-part editing, student answers, attempt history, marking, custom tests or question-level Topic analytics.
- Main does not contain the later `examQuestionTool.js`, `examQuestionModel.js`, `examQuestionEvidence.js`, `examQuestionSelectionPolicy.js`, `tools/exam.html` Exam Questions workflow, or its question-attempt/marking-revision stores.
- The current backend Worker allowlist has ten collections: `nodes`, `quotes`, `cues`, `cards`, `heaps`, `decks`, `subjects`, `tasks`, `commitments`, and `topics`. It does not yet include Exam Question records. The current frontend also deliberately has backend sync disabled in demo mode. A local-first implementation must not claim cloud sync until a paired backend contract, limits, migrations and end-to-end acceptance are delivered.

The current main head was `5d11335920c33262dafd91018d66fe10eb567ecd` (a small Mindmap colour change). The two workflows returned for that exact push were successful: showcase deployment and Qt Linux package. This is a baseline check, not a claim that a future Exam Questions implementation is verified.

## 3. Source recovery audit — what exists outside main

The following sources were inspected. Their code is evidence of prior ideas and implementation attempts, **not code to transplant wholesale**.

### 3.1 Early prototype: `feature/question-bank-assessment`

- Branch head: `208c8eeac39672716e64300cc68d8257e3858fbb`.
- The branch contains 13 commits not in current main and is 465 commits behind it; the histories have diverged. It is not a clean patch to cherry-pick.
- Main prototype files include `src/tools/questionBankTool.js` (484 lines), `src/tools/assessmentEngine.js`, `src/tools/assessmentAttempt.js`, `src/tools/pdfRegionWorkbench.js`, `src/tools/questionMediaBackup.js`, `src/tools/memoryQuestionAdapter.js`, `tools/questions.html`, and focused question tests.

**Useful behaviour to recover or redesign:**

1. Import a practice PDF and extract candidate question text/layout.
2. Review the extracted question boundaries before saving; extraction is not silently accepted as correct.
3. Navigate PDF pages and manually select/capture regions.
4. Keep a selected region as an image crop when text extraction is unsuitable.
5. Edit extracted text before committing it.
6. Capture a question paper and its answer/mark-scheme PDF separately.
7. Link a later answer/mark scheme to an already-imported question.
8. Retain source file names, page/region provenance and linked media.
9. Resume an interrupted/saved import.
10. Group questions into named banks and apply/remove topic labels in bulk.
11. Generate a finite practice set and show a basic topic-coverage/weakness heatmap.
12. Offer a route from a captured question into Memory.

**Do not copy its architecture unchanged:**

- Its taxonomy is tag-based (`tagIds`, free-form topic tags), whereas current NeuroNet is Topic-first with canonical subject-owned Topic IDs.
- It creates a special Memory deck/subject called "Question Bank" and stores a Memory link on question records. This risks duplicating the question as a flashcard and creating a second source of truth.
- It uses older collections such as `questions`, `questionAnswers`, `questionBanks`, `questionSources`, `assessmentSessions`, `assessmentAttempts`, `memoryReviews` and `questionMedia`, plus bulk collection replacement. Do not assume those collection names or contracts are appropriate for current main.
- The prototype's `revision` counter is not equivalent to the later immutable, version-pinned content history.
- The UI is concentrated in one large orchestration module. Rebuild the user workflow with clear domain boundaries; do not reproduce the file shape just because it exists.
- PDF text extraction, page capture and image crops need explicit validation, storage-size handling and human review. A parser output is a draft, not a trusted question.

### 3.2 Integrated release candidate: PR #24

- PR: https://github.com/AIGsniperYt/neuronet/pull/24
- Head: `094214941db94d7a61c83104617d78cf279b15f0`, branch `test/memory-policy-regression-baseline`.
- At the inspected PR snapshot it was open/draft, with 1,216 commits, 162 changed files and approximately +48,973 / -557 lines. It is a large integrated candidate, not a small feature patch and not approved for wholesale merge.
- Its description and source tree contain the mature Exam Questions domain and its integrations. The associated audit branch is `audit/release-86-complete-file-inventory` at `ee8ba592ce7be97c1d8c2ad4bea30167f0e9ac76`.

**Useful behaviour and invariants found in that candidate:**

- Canonical question records with stable IDs, subject/qualification/exam-board context, canonical Topic IDs, specification references, paper/source context, prompt, parts, marks and mark-scheme material.
- Separate question content from attempt events. Editing assessment-defining content creates a new content version and retains the previous snapshot. A historical attempt points to the exact version it used.
- Taxonomy/display-only changes do not invalidate the mark scheme or increment the content version.
- Archive questions without deleting their source or historical attempts.
- Distinguish capture exposure (`unseen`, `previously-seen`, `unknown`) from NeuroNet attempt history. Do not label a question unseen merely because no local attempt is found.
- Distinguish cold-first attempts from ordinary topic practice, mixed practice and other attempt modes. The cold-first path is only available when the learner explicitly records the question as unseen.
- Record learner response, confidence, attempt context, optional planned duration, active answering time and marking/review dwell separately.
- Record marks with an explicit available-mark denominator, marking status and marking source. Unmarked is not zero.
- Record per-part marks and optional part-level lost-mark reasons. Keep overall marks separate from diagnostic criterion outcomes.
- Allow optional learner-authored mark-scheme criteria. Preserve the original mark-scheme text as authoritative and visible; do not automatically parse or score it.
- Append later mark corrections as separate events that refer to the original attempt and exact question version. Do not overwrite the original attempt or count a correction as a new practice attempt.
- Build scoped finite practice queues across subject, qualification, board, Topics, specification references, papers or explicit question selections.
- Distinguish coverage, new content versions, weakness, due work and explicit learner selections. Show a plain-language reason for why each question was selected.
- Estimate question duration from observed active answering time, preferring same-question/current-version evidence and falling back cautiously to comparable subject/skill evidence. Sparse evidence should remain unknown or low-confidence rather than inventing precision.
- Preview mixed Memory/Exam learning sessions without copying the question into Scheduler-owned records. The owning tool remains responsible for the attempt.
- Provide read-only Tracker projections over canonical questions, attempts and marking revisions.
- Provide an Error Log path for learner-selected mistakes, linked to the original question/attempt.
- Include persistence, backup/restore, workspace deletion and sync/outbox work in the integrated candidate. These are important contracts to re-implement against current main, not proof that current main already has them.

### 3.3 Mature domain modules and supporting specifications

The audited candidate separates the domain into these useful seams:

- `examQuestionModel.js`: canonical record validation, parts, optional criteria, provenance, content snapshots and content-version identity.
- `examQuestionEvidence.js`: immutable attempt evidence, marking-revision evidence, validation and the lost-mark taxonomy.
- `examQuestionSelectionPolicy.js`: scoped candidate construction, eligibility, evidence signals and reason traces.
- `examQuestionTrackerAnalytics.js`: read-only projections over attempts and corrections.
- `examQuestionTool.js`: learner-facing bank, detail, attempt, marking, history and practice-queue workflow.
- `attemptTimingPolicy.js`: bounded duration estimates from comparable answering-time observations.
- `mixedLearningSessionPolicy.js`: composition of finite Memory and Exam work.
- `docs/EXAM-QUESTION-MARK-SCHEME-CRITERIA.md`: criteria and correction boundaries.
- `docs/TRACKER-EXAM-QUESTION-ANALYTICS.md`: analytics definitions and explicit non-inferences.

The source has substantial automated model, evidence, selection, storage, marking-revision, Tracker and browser tests. PR #24 records successful historical candidate runs, including 1,322 model assertions and configured browser journeys. Those results belong to that old candidate head and do not certify a new implementation on current main.

### 3.4 Audit findings that must survive the rebuild

The release-86 audit recorded real correctness boundaries, not just feature descriptions:

- A scored result must have a positive available-mark denominator. A valid zero is `0 / positive maximum`; `0 / 0` is invalid. Unmarked remains null, not zero.
- Active answering time, marking/review dwell and planned allocation are three different quantities.
- A question's successful old-version attempt must not resolve an obligation for a newer edited version.
- Historical question snapshots must validate part/criterion links against the historical version, not today's version.
- Full workspace deletion must clear question records, attempts and marking corrections together, with the corresponding sync deletion handling.
- Question/topic/assessment date calculations must use the selected calendar/time zone consistently; do not mix browser-local dates, UTC dates and date-only values.
- Topic revision activity is not retrieval correctness or mastery. Never convert a Topic visit into a successful question attempt or Memory grade.
- Duration-change interpretation and some skill/timing hooks were explicitly found to be unintegrated. Do not advertise a tested helper as a delivered learner feature unless the actual user path calls it.
- Cloud sync of the experimental candidate's new records depended on a paired backend change. It was not a deployed browser-to-Worker round trip.

## 4. Product and data contract

The implementation should use the smallest clear model that preserves the following facts. Field names below are conceptual; do not mechanically copy the historical schema.

### 4.1 Question record — one canonical source of truth

A question record needs:

- Stable question ID.
- Active/archived state.
- Subject ID and zero or more canonical Topic IDs.
- Optional qualification, exam board, specification reference, paper/series/year, question number and source label.
- Prompt content, including text and, when needed, ordered image/media blocks.
- Optional question parts, each with stable part ID, label/prompt, available marks and its own mark-scheme content where applicable.
- Total available marks, validated against the question/parts where the source provides that structure.
- Original mark-scheme/answer content, clearly distinguished from learner-authored notes and optional structured criteria.
- Source provenance: publisher/source name, original URL or file identity, document hash when available, page/region references, import time and capture method.
- Content version and retained snapshots for assessment-defining edits.
- Capture exposure state: unseen / previously seen / unknown. This is a learner/source declaration, not inferred from missing history.
- Created/updated timestamps.

Question prompt, parts, marks and mark scheme are assessment-defining content. Editing them must preserve the prior version if attempts refer to it. Changing Topic links, display labels or other non-assessment metadata must not create a fake new question version.

### 4.2 Attempt record — immutable evidence

Each attempt is a separate event and must include:

- Stable attempt ID, question ID and exact question content version.
- Occurrence timestamp and attempt mode.
- Exposure state at attempt time.
- Learner response/work where captured.
- Optional confidence, with its scale and meaning explicit.
- Active answering duration, marking/review dwell and planned duration as separate optional values.
- Overall awarded marks and available marks, or null/unmarked.
- Marking status (unmarked, self-marked, externally confirmed) and marking source.
- Per-part outcomes, where the question has parts.
- Optional learner-selected lost-mark codes and explanatory notes.
- Topic/context snapshot sufficient to interpret the attempt if the question's Topic links later change.
- Provenance/reference to the source question and mark scheme version.

An interrupted timer is not automatically a completed attempt. A saved draft response and a submitted attempt must be distinguishable. Reopening a question must not silently create a second attempt.

### 4.3 Marking revisions — append-only corrections

A later correction must:

- Have its own ID and timestamp.
- Reference the original attempt, question and exact question version.
- Record the new marks, marking status/source and a required reason.
- Preserve the previous correction link/revision number where multiple corrections are supported.
- Keep the original attempt immutable.
- Keep the available-mark denominator consistent with the version being corrected.
- Appear in history and read-only analytics as the effective corrected result, while retaining the original result and correction count.

A correction is not another attempt and must not inflate unique-question coverage or attempt counts.

### 4.4 Mark-scheme criteria are optional annotations

The original mark-scheme text remains the authoritative source. The learner may optionally define criteria to make self-marking more systematic:

- Stable criterion ID, text, optional mark value, optional part link and category.
- Optional grouping/rule notes for alternative, conditional or grouped marking.
- Attempt outcome: achieved, missed, partial, uncertain or not applicable.
- Partial requires an explicit awarded/available mark pair.
- No outcome means not recorded, not missed.
- Criterion outcomes are pinned to the attempt's question version.

Do not build an automatic mark-scheme parser/scorer. Do not infer criterion outcomes from the learner's answer. Do not automatically sum criteria into the overall awarded mark. Human marking remains authoritative.

### 4.5 Lost-mark taxonomy

Offer compact, learner-selected categories at the relevant question/part level:

- **K** — knowledge gap.
- **C** — misunderstood concept.
- **M** — calculation, units or conversions.
- **A** — could not apply knowledge.
- **P** — practical or data interpretation.
- **Q** — misread the question.
- **T** — imprecise terminology.

Multiple codes may be selected where appropriate, with an optional note. These are learner annotations, not AI diagnoses. Analytics count selections/attempts; they must not pretend to measure severity or causal truth.

## 5. Learner workflows

### 5.1 Capture and organise

Support, in order of reliability:

1. Manual creation/editing of a question and its parts.
2. Import/capture from a local PDF: extract candidate text/layout, show it for review, allow editing, and preserve source/page provenance.
3. Manual page/region capture when extraction fails: navigate pages, select a region, optionally retain an image crop, and attach it to the right question/part.
4. Import/link the answer or mark-scheme PDF separately; allow multiple answer/mark-scheme sources when the source material genuinely has them.
5. Link an answer to an existing question without creating a duplicate question.
6. Resume a saved import review without silently committing unreviewed extraction.
7. Future official-paper discovery may use the existing `examData` subsystem as a source-finding layer. It must not be confused with question storage, and only verified official URLs should be presented as official.

The learner must confirm the question/answer association and review extracted content before it becomes a usable canonical record. Do not require perfect OCR; make correction easy. Do not claim a PDF was imported successfully if only its text was extracted or a temporary preview was shown.

### 5.2 Browse and manage the bank

The learner needs to:

- Browse/search questions and filter by subject, Topic, qualification, board, specification, paper/series/year, marks, archive state and attempt state.
- Open a question and see its source, prompt, parts, mark scheme, versions and attempt history.
- Add/edit/archive without deleting historical evidence.
- Bulk-assign or remove canonical Topic associations where safe.
- See clear distinctions between never attempted, attempted but unmarked, marked, changed since last attempt and archived.
- Avoid a second tag-based curriculum. Free-form labels may help search, but canonical Topic IDs own curricular association.

### 5.3 Attempt and mark

The learner can:

1. Start a cold-first attempt only when exposure is explicitly `unseen`, or start an ordinary practice attempt.
2. Record the response/work before revealing the mark scheme.
3. Start/pause/finish an answering timer; save active answer time separately from marking time.
4. Mark the overall answer manually against the original scheme.
5. Optionally mark parts and criteria; record lost-mark reasons.
6. Save as unmarked if the learner has not yet marked it.
7. Correct a previous mark later through a separate append-only correction.
8. Review prior attempts with the exact question version, score, time, confidence and marking provenance.

Do not require every learner to use criteria or part-level diagnostics. The simple overall mark path must remain quick.

### 5.4 Custom tests and practice queues

Custom tests are a core deliverable, not a decorative extra.

The learner must be able to select a subject and one or more Topics, choose a finite question count (or a sensible time target), optionally narrow to a paper/specification/selected questions, and generate a mixed set. The generated set must be inspectable and editable before starting.

Useful selection modes:

- **Coverage:** prioritise questions never attempted in NeuroNet and questions whose assessment-defining content has changed since the learner last attempted them.
- **Weakness:** prioritise recent marked evidence showing repeated mark loss, low confidence or explicit part-level difficulty.
- **Due:** include only where an explicit review date/obligation exists; do not invent due dates.
- **Mixed:** balance coverage, weakness and explicit due work.
- **Selected:** respect the learner's chosen questions.

Selection must:

- Operate only inside the requested scope.
- Avoid duplicate question IDs in one test unless the learner explicitly asks for repeats.
- Balance Topic coverage without pretending overlapping Topic links are mutually exclusive.
- Use current-version attempts for current-version coverage; old-version success cannot retire new-version work.
- Consider recent evidence without treating one bad attempt as permanent ability.
- Show a human-readable reason beside selected questions.
- Preserve the generated question order and the selection inputs/version for a resumable test.
- Keep the set finite, with a clear stopping point.
- Let the learner remove/replace items before starting.
- Never fabricate question difficulty, due dates, marks or time estimates.

Do not start with a black-box weighted score. Begin with a small deterministic rule set and visible reason codes. Only introduce calibrated weights if real usage demonstrates a decision that the simple rules cannot handle.

### 5.5 History and analytics

The learner should be able to answer: what have I covered, what have I actually scored, how often have I repeated it, how long did I take, and where are marks being lost?

Required measures:

- **Unique-question coverage:** distinct active questions with at least one attempt / distinct active questions in the selected scope. Repeats increase attempts, not coverage.
- Attempt count and first/latest attempts.
- Best comparable score, comparing only attempts against the latest attempted content version; do not compare marks across different versions/denominators.
- Mark totals with awarded and available marks shown together. Unmarked and invalid-denominator attempts are excluded, not treated as zero.
- Active answering-time summaries using only valid recorded answering durations. Exclude marking dwell, planned duration and missing timing.
- Per-part and optional criterion diagnostics, version-correct.
- Lost-mark reason counts with clear labels and scope.
- Topic summaries. A multi-Topic question may contribute to each linked Topic view, so Topic totals overlap and must not be summed to recreate subject totals.
- Archive questions excluded from active coverage while preserving their history.

Tracker consumes these projections read-only. It must not create a parallel question or attempt database.

### 5.6 Error Log

An attempt may create or link a learner-authored mistake record. The Error Log owns the explanation/category note; Exam Questions owns the question and attempt. Opening an Error Log entry returns to the exact source question/attempt. A category must never be inferred automatically from the mark.

### 5.7 Memory and Scheduler integration

- Topics are the shared curricular identity. Questions link to canonical Topic IDs; do not revive Learning Targets or a separate tag hierarchy.
- Memory remains the owner of cards and Memory review evidence. Do not silently turn every exam question into a flashcard or duplicate the same content into a special "Question Bank" deck. A later explicit, useful question-to-retrieval adapter can be considered, but only with a clear source-of-truth rule.
- Scheduler receives finite candidate actions from Exam Questions (question IDs, Topic IDs, estimate/confidence, eligibility and explanation). It stores references and placements, not duplicate question content.
- Launching a scheduled action opens the owning question workflow. The question tool records the attempt; Scheduler consumes the resulting outcome and replans.
- Tracker reads question analytics; Error Log stores learner notes; Topics displays source-specific evidence. None of these tools should rewrite the canonical attempt.

## 6. Storage, sync and data safety

- Start local-first using the current IndexedDB/workspace conventions.
- Use canonical question records plus append-only attempt/marking events. Avoid a sprawling collection set unless a real access/query requirement justifies it.
- Enforce unique IDs, valid references, positive mark denominators, valid content-version references and payload limits at the persistence boundary, not only in UI forms.
- Export/import and restore must preserve question versions, attempts, corrections, media and provenance. Validate a complete candidate dataset before replacing live data.
- Full workspace deletion must clear question records, attempts, corrections and media together. Test the destructive path, not merely the empty list view.
- Account/workspace isolation must match existing app behaviour.
- Large PDFs should not be placed unbounded inside ordinary synced records. Keep attachment/media storage explicit, size-limited and restorable; preserve a source reference/hash where possible.
- Do not enable or advertise cloud sync until frontend and backend agree on collection names, validation, record-size limits, outbox/tombstone behaviour, restore, deletion and account isolation. The current Worker allowlist does not yet accept Exam Question data. Any cloud rollout requires a paired backend PR and a real browser-to-service round-trip.
- Do not make a destructive schema migration or silently discard existing local data to simplify the new model.

## 7. Delivery sequence

Deliver working user outcomes in small reviewed increments:

1. **Domain contract and manual question workflow:** canonical question record, stable IDs, subjects/Topics, create/edit/archive, parts and mark scheme. Keep the screen usable with manually entered questions.
2. **PDF capture/import:** bring in local practice material early enough to make the bank practical. Extract candidate text/layout, let the learner review/edit it, preserve source/page provenance, and support manual page/region capture with optional image crops. Link answer/mark-scheme documents without duplicating questions.
3. **Attempt lifecycle:** cold-first versus ordinary attempt, response capture, timing, save-unmarked, manual marking, attempt history and content-version snapshots.
4. **Marking quality:** per-part marks, optional criteria, lost-mark categories and append-only corrections. Preserve the simple overall-mark route.
5. **Custom tests:** scope by subject/Topic, finite count, coverage/weakness/mixed modes, inspectable selection reasons, deterministic resumable set.
6. **Tracker and Error Log:** read-only analytics and learner-authored mistake linkage.
7. **Scheduler integration:** finite source candidates, duration estimates with confidence, launch/return lifecycle and outcome feedback.
8. **Backup/restore and cloud sync:** verify local export/restore first; implement paired backend support only if/when cloud sync is authorised.
9. **Full-paper workflows and historical imports:** separate later scope, not prerequisites for the first useful question bank.

Do not block a usable manual question workflow on OCR, automatic parsing, the full Scheduler, or cloud sync.

## 8. Acceptance rubric

A release is not complete because the modules exist or unit tests pass. Each row needs an actual learner-visible workflow and persisted result.

| Area | Pass condition | Failure examples |
|---|---|---|
| Capture | Manual question and PDF-derived question can be reviewed and saved with source provenance. | Silent import; parser output treated as verified; lost page/source details. |
| Identity | One stable question record can have many attempts and versions. | Duplicate records for answer attachment; attempt overwrites question. |
| Topics | Question links to canonical subject-owned Topic IDs. | Free-form tags become a second curriculum. |
| Versioning | Assessment-defining edits preserve old snapshots; attempts pin exact version. | Historical marks displayed against today's changed scheme. |
| Attempt | Cold-first and ordinary practice are distinct; response and timing persist. | Missing history; falsely claiming unseen; timer dwell counted as answer time. |
| Marking | Overall marks have a valid denominator; unmarked is null; part/criteria are optional. | 0/0 accepted; automatic scoring; criteria silently replace original scheme. |
| Corrections | Mark correction appends and preserves original attempt. | Editing old attempt in place; correction counted as new attempt. |
| Custom test | Scope, finite count, deterministic contents, no accidental duplicates and reasons are visible. | Hidden arbitrary score; questions outside scope; infinite queue. |
| Coverage | Unique-question coverage is distinct from attempt count. | Repeated attempts inflate coverage. |
| Analytics | Version-comparable marks, honest denominators and honest missing data. | Untimed treated as zero; old/new versions compared; overlapping Topic totals summed. |
| Error Log | Learner-selected note links to exact source attempt. | AI guesses the cause; orphaned source link. |
| Scheduler | Source-owned finite work launches in Exam Questions and returns outcome. | Scheduler duplicates questions or treats a planned block as completed. |
| Persistence | Reload, export/import, restore, account isolation and full deletion preserve or clear the complete domain correctly. | Question survives full wipe; correction/media omitted from backup. |
| Sync | Paired backend accepts, validates and round-trips the records before sync is advertised. | Frontend-only allowlist; silent dropped collection; oversized record. |
| Usability | A learner can create, attempt, mark and review a question without configuring the whole system. | Setup-heavy forms; criteria mandatory; architecture-first UI. |

## 9. Explicit non-goals and rejected carryovers

Do not carry forward:

- The old free-form tag system as the canonical curriculum.
- A special "Question Bank" subject/deck as a second home for exam content.
- Automatic AI marking or semantic interpretation of official mark schemes.
- A universal mastery score that combines exam marks, Memory grades and self-reported Topic revision.
- A complex predictor or arbitrary weighted priority engine before simpler rules are tested against real use.
- A large one-file UI controller or a second data store owned by Tracker/Error Log/Scheduler.
- Automatic conversion of every captured question into Memory cards.
- Full-paper sitting management, historical bulk-attempt import or targeted skill/prerequisite graphs in the first release.
- Claims of OCR accuracy, official provenance or cloud sync without verification.

## 10. Implementation review checklist

Before each increment is accepted, answer:

1. What learner-visible outcome is now possible that was not possible on main?
2. Which canonical record owns the data, and which tools only reference/project it?
3. What happens on reload, edit, archive, correction, export, restore and full deletion?
4. Does the change preserve the historical question version and attempt meaning?
5. Are unknown values left unknown rather than invented?
6. Is the workflow usable without optional criteria, timing estimates, Scheduler or cloud?
7. What exact browser-level journey proves the feature works end to end?
8. What code or state was deliberately not carried over from the historical branch, and why?

**Definition of done:** a learner can build a personal question bank, practise a finite Topic-scoped custom test, mark it honestly, retain version-correct attempt history, understand coverage and lost marks, and return to the exact source material later. It works locally across reloads and backup/restore. Optional integrations are added only after that loop is reliable.
