# Detailed audit: `src/db.js`

**Scope:** `integration/learning-loop-stack@882e08759074164ba6197c502939bb0509e16f75` against `main@bed2c7018a5140d1b5d33d8c926ea1018c556715`.

**File delta:** 5,546 → 7,572 lines (202,224 → 293,000 characters); exported function surface 172 → 210. `DB_VERSION` 28 → 33. This is not merely a schema bump: it adds account-partitioned workspaces and a large new learning/assessment persistence model, while replacing several old public DB APIs.

## 1. What the file now owns

- IndexedDB database selection and lifecycle: legacy, account, guest, scratch and onboarding-demo workspaces; opening, switching, resetting and deleting workspaces.
- Workspace ownership checks and legacy-data copy during account activation.
- The central synced-collection registry, DB-change event filtering, mutation transaction helper, and durable outbox/conflict/snapshot storage.
- CRUD and backup-replacement APIs for topics/revision events, assessments, learner profiles/evidence, question-bank records/attempt events, learning sessions and immutable scheduler plan revisions.
- Existing notes/cards/decks/tasks/commitments/journals and sync machinery remain in this module.

The central design is sound in principle: synced collections use `mutationTransaction()`, which adds `syncOutbox` and `syncState` to the same IndexedDB read/write transaction. The record mutation and its upload intent therefore commit or abort together. See lines 389–435 and the individual writers.

## 2. High-priority defects / regressions

### DB-01 — Legacy exam data is not migrated into the new question model

**Confidence: high. Severity: high (existing learner data becomes inaccessible and is omitted from backups/sync).**

Main's DB contract had separate `examPapers`, `examQuestions` and `examAttempts` stores and APIs (`getAllExamPapers`, `getAllExamQuestions`, `getAllExamAttempts`, plus add/delete/clear methods). Main's `queueSyncSnapshot()` also explicitly seeded papers, questions, attempts and error-log entries.

The branch replaces that model with `examQuestions` plus `examQuestionAttempts` (and marking-revision events stored in the latter). But the upgrade handler at lines 587–830 only creates missing stores/indexes; it does not transform existing question records, migrate `examPapers` to question context, or move `examAttempts` to `examQuestionAttempts`. It does not delete the old stores either. The old stores can therefore remain physically present but have no branch accessors, no membership in `SYNC_COLLECTIONS`, and no inclusion in the branch backup collection list.

The same-store question records are also schema-incompatible. Main's old question model uses `text`, `marks`, `paperId`, `topicIds`, and part `text`. The new `createExamQuestionRecord()` requires `prompt`, and uses `context.subjectId/context.topicIds/context.paperId` plus part `prompt`. Branch `getAllExamQuestions()` returns raw store rows (it does not adapt them), while `saveExamQuestion()` validates through the new model. Existing rows can consequently render incorrectly and fail when edited/saved.

Evidence:
- Main `src/db.js`: old exam-paper and attempt accessors/writers around lines 3855–4188; main `DB_VERSION=28`.
- Branch `src/db.js`: `DB_VERSION=33` line 29; upgrade handler lines 587–830; new question read/write APIs around lines 5787–6240; `replaceExamQuestionData()` around 6249–6395.
- Main `src/tools/questionsModel.js` defines the old `text`/part-`text` model.
- Branch `src/tools/examQuestionModel.js` requires `prompt` and the new `context` shape.
- Branch `SYNC_COLLECTIONS` at line 389 omits `examPapers` and `examAttempts`.

**Recommendation: RESTORE compatibility via an explicit, idempotent DB migration/adapter before replacing the old model.** Convert paper metadata and question/part fields, preserve attempt history, and only retire old stores after verified copy + backup. Do not simply recreate or clear stores. The assessment/error-log packet should separately judge whether every old product capability is represented by the new question-bank workflow; this finding is specifically about data continuity.

### DB-02 — First-sync snapshot seeding now omits most synced collections

**Confidence: high. Severity: high (local records can be silently left off-cloud on first account sync).**

The main implementation seeded 14 collections in `queueSyncSnapshot()`: nodes, quotes, cues, cards, heaps, decks, subjects, tasks, commitments, topics, examPapers, examQuestions, examAttempts and errorLogEntries (main lines 5402 onward).

The branch implementation at lines 5115–5135 seeds only nine: nodes, quotes, cues, cards, heaps, decks, subjects, tasks and commitments. It omits even the previously seeded `topics` and `errorLogEntries`, and omits the new synced collections: `topicRevisionEvents`, `learnerProfiles`, `learningEvidence`, `examQuestions`, `examQuestionAttempts`, `learningSessions`, `schedulerPlanRevisions` and `assessments`.

This is especially dangerous because branch `src/sync.js:getLocalSyncRecordCount()` (lines 357–369) counts those new collections. On an uninitialized account, `runSyncUnlocked()` sees a non-zero local count and calls `queueSyncSnapshot()` (lines 655–660), then marks the account initialized. If the only local data is in one of the omitted collections, the snapshot queues nothing for it; after initialization, the automatic one-time seed is skipped. The user can receive a successful sync result while those existing records remain local-only until individually edited.

The branch's full replacement bundle does enumerate `SYNC_COLLECTIONS`, so this is specifically the initial legacy/outbox-seeding path, not the full-replacement path.

**Recommendation: RESTORE the complete initial seed.** Make the seed source derive from the same collection registry/getter map as ordinary sync and full replacement, or explicitly enumerate every member of `SYNC_COLLECTIONS`. Add a regression scenario where a fresh account has only a Topic, only an error-log entry, and only a scheduler revision before first sync; verify each is queued and reaches the server.

## 3. Important compatibility and migration observations

### DB-03 — Old question data has two distinct break points

This is part of DB-01 but deserves separate verification: the branch retains the old `examQuestions` object store name, so IndexedDB does not force a clean new store. It silently exposes old-shaped records through new-shaped getters. A schema-version bump does not migrate object-store rows. The migration must explicitly detect old records (e.g. old `text` shape / absent record schema version), transform them, and report records that cannot be mapped without user input.

### DB-04 — Learner evidence stores were deliberately removed in main, then reintroduced

Main's v28 upgrade explicitly deleted `learnerProfiles` and `learningEvidence` and purged their queued outbox operations (main `src/db.js` around lines 490–505), explaining that the experiment was deferred. The branch reintroduces those stores and a new model (`createLearnerProfileRecord`, `learningEvidence`) at DB v33, but has no version-aware migration for databases upgrading directly from pre-v28 versions. A user upgrading from v28 gets newly created empty stores; a user upgrading directly from an older DB that still has the experimental stores can retain old-shaped rows. Those upgrade paths can produce different contents under the same branch version.

**Recommendation: DEFER the learner-profile/evidence product surface until the owner decides its place in the learning loop, but if retained, add explicit version-aware handling for both upgrade paths.** Keep the underlying research idea; do not silently blend old and new record shapes.

### DB-05 — Export schema compatibility is intentionally strict, but needs an explicit migration decision

Main schema is version 18; branch schema is version 20. `assertCurrentDataset()` rejects any export whose version differs, so a main-era v18 backup cannot be imported directly by this branch. The branch adds many collections and explicitly rejects retired `learningTargets` keys. The file's comments state that backups must be current, so strict rejection appears intentional rather than accidental.

However, the branch's new data model also renames/restructures exam data. If existing v18 backups are expected to survive, a one-time conversion path is required; otherwise the product must clearly state that only current-version exports are supported. Do not claim backward compatibility.

## 4. Valuable work worth salvaging

- **Account-scoped IndexedDB partitioning** (roughly lines 33–300): stable account DB names, ownership checks, and copy-before-switch from a legacy workspace. The copy snapshots all stores, excludes the live `syncLock`, writes ownership/migration-completion metadata in the same destination transaction as copied data, refuses to overwrite a non-empty target, and attempts to reopen the source on failure. This is a valuable protection against cross-account data mixing.
- **Scratch/demo isolation**: dedicated scratch DB, reset to a fresh database, and isolated-workspace checks prevent sample/scratch records from entering cloud sync.
- **Atomic local mutation + outbox**: `mutationTransaction()` adds outbox/state stores for synced data, and writers queue the corresponding upsert/delete in the same transaction. This is the correct shared-data architecture.
- **Topic revision history**: Topics and revision events are distinct records; a revision event stores the subject provenance at the time of revision. The revision writer validates the topic and appends the event atomically.
- **Immutable question/attempt evidence**: question content versions preserve historical snapshots; attempts point to a question version; marking revisions are append-only and are stored in the `examQuestionAttempts` collection alongside attempts. This is a useful foundation for evidence-based learning, provided the legacy conversion is solved.
- **Scheduler plan revision history**: immutable plan snapshots, atomic local revision-number allocation, and a non-unique cross-device `seriesRevision` index avoid rejecting valid offline replicas that happen to allocate the same sequence number. Keep the immutable IDs as authoritative.
- **Assessment records** validate subject and Topic ownership before persistence.
- **Journals remain local-first/device-local for cloud sync**: `journals` is present in the export schema but absent from `SYNC_COLLECTIONS`. This distinction should remain deliberate and documented.

## 5. Design / maintenance concerns

- `db.js` has become a 7.5k-line owner of unrelated models, migration logic, sync queue mechanics and domain operations. It is now a high-coupling integration point. Preserve one shared persistence contract, but consider splitting pure record models and domain repositories later; do not split the central transaction/outbox invariants into competing owners.
- The exported DB API changed substantially: old `addTopic/addTopics`, `addExamPaper(s)`, `addExamQuestion(s)`, `addExamAttempt(s)`, and `addErrorLogEntry(ies)` exports were removed/replaced by save/replace APIs. Callers must be audited against these renamed contracts. The coordinator/assessment packet should cross-check UI callers rather than assume the new names are wired.
- The sync collection registry and initial-seed getter list are duplicated. DB-02 demonstrates why these must not drift.
- Backend acceptance of every new collection name is not proven by these three frontend files. Confirm the Worker/server collection allowlist and snapshot/push validation before treating the new stores as cloud-synced end-to-end.

## 6. File verdict

**Recommendation: ADAPT, not wholesale keep or reject.** Salvage account isolation, atomic outbox persistence, Topic maintenance history, immutable question/attempt evidence and scheduler revision manifests. Block integration until DB-01 and DB-02 are addressed. Defer learner-profile/evidence sophistication pending product-level review. Preserve old exam records and ensure the current-version backup policy is explicit.

**Evidence confidence:** high for DB-01/DB-02 and the documented storage contracts; medium for end-to-end cloud compatibility until the backend collection allowlist and actual UI callers are checked by their owning packets.
