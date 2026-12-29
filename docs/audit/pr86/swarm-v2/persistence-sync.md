# Audit packet: persistence-sync

**Status: COMPLETE (first-pass source audit).** Audited against `main@bed2c7018a5140d1b5d33d8c926ea1018c556715` and source snapshot `882e08759074164ba6197c502939bb0509e16f75`. The report is based on those immutable snapshots, not a moving branch head.

## Scope ledger

- [x] `src/db.js` — modified; 5,546 lines on main, 7,572 on source snapshot.
- [x] `src/schema.js` — modified.
- [x] `src/sync.js` — modified.

No product code was changed. Findings below distinguish confirmed implementation facts from compatibility risks that need runtime/backend corroboration.

---

## Executive conclusion

The branch contains several genuinely useful persistence ideas: per-account local workspaces, guarded migration of an existing unowned/legacy workspace, append-only learning/session evidence, durable outbox-based sync, conflict-preserving snapshot reconciliation, and explicit cloud restore/replacement recovery. These are not merely tests or abstractions; they affect data ownership and survival.

However, the branch also changes the learning/exam persistence contract substantially. In particular, the old `examPapers` and `examAttempts` collections are present in main's export/sync contract but absent from the branch's `schema.js` collection list and `sync.js` imports/count path. The new question/evidence collections are not a demonstrated one-to-one replacement for the old paper and attempt records. The IndexedDB upgrade handler creates new stores but the inspected upgrade path contains no corresponding conversion of existing exam records. This is a **high-risk data compatibility gap**, not proof that every old record is immediately deleted: the old object stores may remain physically present in IndexedDB, but they are no longer represented by the new backup/sync contract.

Do not adopt this persistence layer wholesale until the legacy exam-data migration/retention decision is explicit and verified. Salvage the safe ownership and conflict-recovery principles independently of the wider learning-loop architecture.

## 1. `src/db.js` — modified

### Purpose and delta

Main uses IndexedDB database version 28 and schema/model helpers for existing topics, question/paper/attempt records, and error-log entries. The source raises `DB_VERSION` to 33, introduces account/demo/scratch workspace selection, and adds substantial persistence for learning evidence, learner profiles, question-level immutable attempts and marking revisions, resumable learning sessions, scheduler-plan revision manifests, topic revision events, and assessments.

The source imports new model/policy constructors and replaces the former exam-model imports. New stores include `learningEvidence`, `learnerProfiles`, `learningSessions`, `schedulerPlanRevisions`, `topicRevisionEvents`, and `assessments`; the question workflow uses `examQuestions` plus `examQuestionAttempts`. The DB upgrade path also ensures indexes and sync stores. Evidence: source lines 1–20, 400–460, 6000–6800, 7400–7572; compare main's DB_VERSION/imports and upgrade implementation at main lines 1–30 and corresponding upgrade section.

### Actual behaviour / integration

- **Workspace ownership:** database names can be legacy, account-scoped, guest-scoped, demo, or scratch. `switchDBToAccount` inspects the current workspace owner and whether it contains actual user data, snapshots the source when migration/claim is allowed, copies it into the account database, and writes ownership plus migration-completion metadata in the same destination transaction. It refuses to overwrite a populated target or silently merge unrelated workspaces. The source workspace is preserved during the copy.
- **Deletion:** `deleteCurrentAccountDatabase` checks the active database name and owner before deleting. If the account database records that it was migrated from the legacy `neuronet` DB, it also deletes that legacy DB, then opens a guest DB. This is consequential destructive behaviour and must be tested against multi-account and stale-tab scenarios before adoption.
- **Sync outbox:** mutations to collections in `SYNC_COLLECTIONS` add/update/delete operations in `syncOutbox` inside the same IndexedDB transaction as the record mutation. Each operation has an operation ID and baseline metadata; isolated demo/scratch workspaces bypass cloud queuing. This is a strong architectural pattern: local persistence remains authoritative while sync is queued durably.
- **Activity history:** card/task writes can append local activity events, with a 90-day retention scan throttled to at most daily. This is device-local and not part of cloud sync.
- **Learning evidence:** the branch persists append-only learning-session snapshots, immutable first-pass outcomes and event histories; it validates that a session's manifest cannot be rewritten and that state changes append events. It also stores question attempts and marking corrections as immutable evidence, and can derive error-log entries from question attempts.
- **Topic maintenance:** topic revision events are stored separately and sync as records, allowing a topic's current state and revision history to coexist.
- **Scheduler history:** scheduler plan revisions are stored as manifests; learning sessions and plan revisions are separate synced collections. This provides an audit trail but does not, by itself, prove that the scheduler is adaptive or useful.
- **Assessments:** a separate assessment collection validates subject/topic associations and participates in local persistence, backup and sync.

### Data / migration / compatibility risks

1. **Legacy exam data is not migrated in the inspected IndexedDB upgrade path.** Main's storage/sync model includes `examPapers`, `examQuestions`, and `examAttempts`. The branch's sync collection set instead includes `examQuestions` and `examQuestionAttempts`; its new question/evidence schema does not include `examPapers` or `examAttempts`. The upgrade handler creates/ensures new stores and indexes, but the inspected handler does not cursor-read and transform existing paper/attempt rows into the new model. Existing old stores may remain in the database, but that is not preservation in the active backup/sync contract.
2. **Same-name `examQuestions` store, changed record contract.** The branch reuses the `examQuestions` store name while changing the model imported by `db.js`. No explicit conversion of old records is visible in the upgrade handler. Old rows may therefore be structurally incompatible with the new question model even though IndexedDB retains them. Confidence: medium-high; validate with a real v28 database fixture.
3. **Account migration copies raw store rows, not semantic transformations.** `snapshotDatabase` copies all existing stores and keys (except the live sync lock); `restoreDatabaseSnapshot` puts those rows into the target stores. That is appropriately loss-averse, but it cannot repair old record shapes or reconcile schema-level meaning. A migration into a new versioned DB must pair this with explicit per-store transformations where contracts changed.
4. **Legacy deletion is irreversible.** After a migrated account DB is deleted, the recorded legacy source DB is also deleted. This may be reasonable for single-owner migration, but needs a clear ownership invariant and a tested recovery/export path.
5. **Schema upgrade is additive but old stores may be stranded.** The upgrade handler creates new stores and indexes; no removal of obsolete stores is observed. That avoids immediate physical deletion but risks hidden, inaccessible data and inflated workspace checks.
6. **Snapshot copy and quota failure:** destination writes and migration metadata are atomic, which is good. However, the entire database is materialised with `getAll()` and copied in one transaction; very large workspaces may hit memory/quota limits. Failure should preserve source data, but this should be tested with realistic data volume.
7. **Session records are capped at 320 KiB each and have strict append-only validation.** This protects evidence integrity, but a session with excessive event history can become unpersistable; the lifecycle must bound or archive events without silently truncating evidence.

### Value and recommendation

- **KEEP / ADAPT:** account-scoped workspaces, explicit owner checks, preserving unclaimed local data, atomic migration markers, durable mutation outbox, explicit conflict states, and append-only evidence constraints.
- **ADAPT:** topic revision history, question-attempt evidence, marking corrections, scheduler revision manifests and resumable sessions. Keep them as shared evidence records, not as justification for an expansive policy framework.
- **DEFER:** assessment calendar persistence until its actual product surface and backup lifecycle are confirmed.
- **REJECT as currently implemented:** any assumption that replacing the old exam collections with the new question-attempt model is automatically safe. First define and implement a lossless migration or retain the old records in backup/sync.
- **TEST BEFORE ADOPTION:** legacy DB migration, two-account isolation, deleting a migrated account, concurrent tabs during switch/delete, quota failure, and importing an old backup.

**Confidence:** high for observed store/sync contracts and account-copy behaviour; medium-high for legacy exam incompatibility (the upgrade path lacks conversion, but a real pre-branch DB fixture is needed to quantify impact).

---

## 2. `src/schema.js` — modified

### Purpose and delta

This file validates imported JSON dataset shape. Main declares `SCHEMA_VERSION = 18` and includes `examPapers`, `examQuestions`, `examAttempts`, plus the existing collections. The branch raises the version to 20 and adds `topicRevisionEvents`, `learnerProfiles`, `learningEvidence`, `examQuestionAttempts`, `examQuestionMarkingRevisions`, `learningSessions`, `schedulerPlanRevisions`, and `assessments`. It removes `examPapers` and `examAttempts` from the collection allowlist. It also explicitly rejects retired learning-target collections.

### Actual behaviour / user impact

- Imports must have an object root, a numeric schema version exactly equal to 20, and arrays for every present collection. Missing recognised collections are normalised to empty arrays.
- There is no in-place schema upgrade: an export at v18 is rejected with a message to re-export from a current build. That is consistent with the file's stated strict-current-backup policy, but it means users need an intentional backup migration path when moving from main.
- `examQuestionMarkingRevisions` is an exported collection name even though the IndexedDB implementation stores marking revisions alongside `examQuestionAttempts`; the import/export adapter must explicitly map these two representations correctly.
- Rejecting `learningTargets` and related retired keys prevents silently accepting obsolete concepts, but it also means an old backup containing those keys cannot be imported even if all other content is useful.

### Risks / recommendation

- **HIGH:** the v20 allowlist no longer accepts old `examPapers` and `examAttempts`. Since these are present in main's v18 contract, this is a breaking backup-format change. No migration is provided here.
- **MEDIUM:** exact-version-only import is simple and honest, but it transfers migration burden to the user. If main data is to survive this branch, provide a deliberate converter/export bridge rather than asking users to re-export from a build they may no longer have.
- **KEEP / ADAPT:** explicit schema versioning and array-shape validation.
- **REJECT / REWORK:** silent omission of old collections as a supposed replacement. Preserve legacy records or migrate them explicitly.
- **KEEP WITH PRODUCT DECISION:** rejection of retired learning-target fields, provided the owner has verified that no useful data remains stranded in backups.

**Confidence:** high; direct comparison of both complete schema files.

---

## 3. `src/sync.js` — modified

### Purpose and delta

Main syncs the original collections, including `examPapers`, `examQuestions`, `examAttempts`, and `errorLogEntries`. The branch changes the collection readers to topic revision events, learner profiles, learning evidence, question attempts/marking revisions, learning sessions, scheduler plan revisions and assessments. It adds explicit demo/scratch workspace sync exclusion and exposes `isCloudSyncActive`.

### Actual behaviour / integration

- **Durable local-first sync:** the sync worker reads the DB outbox, pushes idempotent operations, acknowledges only server-confirmed operations, stores conflicts locally, and pulls remote changes. It retains local edits when a competing cloud version is detected.
- **Snapshot recovery:** cloud snapshots are staged and reconciled against local rows, outbox operations and conflict metadata. Local-only untracked records are queued rather than guessed away; explicit authoritative restore is allowed to remove records only under the restore flow.
- **Cross-tab exclusion:** Web Locks are preferred; an IndexedDB lease is maintained as a compatibility/fallback mechanism and heartbeat. The lock is acquired after waiting for the backend to wake, avoiding holding it throughout a cold start.
- **Backend readiness:** a health endpoint is probed with bounded retries and a 20-second readiness cache; retryable requests are replayed except snapshot-start, which is deliberately not replayed because it creates a server lease.
- **Cloud restore safety:** a localStorage marker is set before network work; ordinary sync and cloud replacement are blocked until the restore and catch-up pull finish. The marker survives reloads and enables retry.
- **Cloud replacement:** local-to-cloud replacement captures a bundle and queue token, stages batches, creates a checkpoint, and only then refreshes the local copy. An undo path uses the checkpoint.
- **Account/workspace guard:** demo and scratch workspaces are explicitly prohibited from cloud sync.

### Confirmed contract regression

The source sync imports/count path and DB sync collection set omit main's `examPapers` and `examAttempts` collections. The source uses `examQuestions` and `examQuestionAttempts` instead, but the source schema and upgrade path do not demonstrate a lossless conversion of the former records. This means old paper and attempt data can be excluded from normal sync, cloud snapshots and replacement flows even if it remains physically present in the browser's IndexedDB.

### Other risks / limitations

- The sync client is coupled to a fixed Render backend URL and an expected health-response shape. That is existing architecture, but the new readiness gate makes the exact deployment contract more critical.
- `MAX_PULL_PAGES = 20` means a sync run may stop after 20 pages; confirm the loop leaves the cursor at the last acknowledged page and that another run can continue without a false success state.
- Restore safety depends on localStorage being readable/writable. The code fails closed when it cannot verify the marker, which protects cloud data but can leave the local workspace blocked until storage is repaired.
- The IndexedDB fallback lease has a 90-second TTL and a 20-second heartbeat. Background tab suspension and old-client coexistence deserve browser-level testing; Web Locks only coordinate clients that use the same lock name.
- The backend contract must accept every new collection name and preserve the semantics of immutable attempt/session/revision events. The client code alone cannot prove backend allowlisting, payload validation, snapshot pagination, or retention behaviour. Cross-reference the backend packet / backend repository review before treating the new collection set as deployable.
- The sync status UI is driven by emitted status events; ensure all new failure/recovery states have visible, actionable UI rather than leaving an overlay indefinitely.

### Value and recommendation

- **KEEP / ADAPT:** durable outbox, idempotency keys, pull-before-push, conflict preservation, snapshot staging, authoritative restore guard, one-step cloud replacement checkpoint/undo, cross-tab locking and explicit isolated-workspace exclusion.
- **ADAPT:** readiness probing and retry policy; retain bounded waits but ensure the health endpoint contract is deployed and failures remain recoverable.
- **REJECT:** treating new collection names as synced merely because the client includes them. Server schema/allowlists and backup import/export must be reconciled end-to-end.
- **RESTORE OR MIGRATE:** legacy `examPapers` and `examAttempts` in sync/backup until a proven converter exists.

**Confidence:** high for client-side flow and collection list; medium for end-to-end sync correctness because backend source and deployment contract are outside this packet.

---

## Cross-packet references / questions for orchestrator

1. **assessment-errorlog / learning-memory-topics:** confirm which new records are truly needed and whether topic revision events, error-log derivation and question attempts are user-visible and retained as intended.
2. **tests-verification:** inspect migration tests against a real main@v28 database fixture. New-store tests alone do not establish upgrade safety.
3. **desktop-docs-release:** verify that Qt/native desktop startup opens the correct account DB and that sign-in/account switching does not leave the desktop host attached to a stale IndexedDB/browser profile.
4. **Backend:** verify accepted collection names and snapshot/restore semantics for `topicRevisionEvents`, `learnerProfiles`, `learningEvidence`, `examQuestionAttempts`, `learningSessions`, `schedulerPlanRevisions`, `assessments`, and `errorLogEntries`.

## Evidence anchors

- Baseline: `main@bed2c7018a5140d1b5d33d8c926ea1018c556715`.
- Source: `integration/learning-loop-stack@882e08759074164ba6197c502939bb0509e16f75`.
- `src/schema.js`: full-file comparison (v18 → v20 and collection allowlist).
- `src/sync.js`: source imports and `getLocalSyncRecordCount` (source lines 1–15, 320–350); baseline imports (main lines 1–15).
- `src/db.js`: source DB_VERSION/imports (lines 1–25); workspace migration (roughly lines 45–340); sync collection and outbox contracts (roughly lines 350–500); IndexedDB upgrade/store creation (roughly lines 500–1000); immutable exam/session persistence (roughly lines 6000–6800); assessment persistence (roughly lines 7400–7572).

