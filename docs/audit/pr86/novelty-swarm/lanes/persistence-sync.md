# Persistence, sync and conflict semantics — PR #86 novelty audit

**Scope:** persistence/sync lane only. Read `docs/audit/pr86/novelty-swarm/HANDOFF.md` first.  
**Refs:** `main` = `bed2c7018a5140d1b5d33d8c926ea1018c556715`; `integration/learning-loop-stack` = PR #86 comparison head (compare API reports 2,187 commits ahead / 58 behind; merge base `4fdaccb0d757ee211da763cb3e33dea3d310c6a9`).  
**Method:** direct source comparison of `src/db.js`, `src/sync.js`, `src/schema.js`, scheduler source adapters/watermarks, and main's deferred-learning backend-compatibility note. No product code changed.

## Verdict

The branch does **not** establish a superior persistence/sync core. Main already has atomic outbox writes, conflict-preserving pull reconciliation, staged snapshot restore, validation, and replacement undo. The credible positive ideas are narrower: a dedicated isolated scratch workspace and a content-redacted source-watermark mechanism. Source adapters are a useful interface proposal, but their full cross-tool integration remains unproven. Reintroducing learner-profile/evidence sync is a first-sync/backend-compatibility regression, not a feature to endorse.

## Candidate ledger

| Candidate | Classification | Branch evidence | Main evidence | Concrete difference | Confidence |
|---|---|---|---|---|---|
| Atomic record + outbox mutation | **ALREADY IN MAIN** | `src/db.js`: `mutationTransaction` (417–425), `queueSyncUpsert` (513+), `queueSyncDelete` | `src/db.js`: same `mutationTransaction` (318–326), `queueSyncUpsert` (414+), `queueSyncDelete` | Both open a read-write transaction containing the affected canonical store plus `syncOutbox`/`syncState`; record and queued operation commit or abort together. Branch adds collections, not a stronger atomicity principle. | High |
| Conflict-preserving reconciliation | **ALREADY IN MAIN** | `src/db.js`: `saveSyncConflict`, `resolveSyncConflict`, `applyRemoteSyncChanges` (4517+) | `src/db.js`: same functions (4804+); `src/sync.js`: `pushChanges` handles conflict outcomes | Main already compares pending local state with remote changes, adopts identical payloads, blocks divergent outbox entries, stores both local operation and remote change, advances server metadata, and requires explicit local/remote resolution. Branch follows the same model. | High |
| Snapshot staging, validation and transactional activation | **ALREADY IN MAIN** | `src/db.js`: `beginSyncSnapshot` (4651), `stageSyncSnapshotPage` (4672), `completeSyncSnapshot` (4718); `src/sync.js`: `restoreSnapshot` (445+) | `src/db.js`: same functions (4938, 4959, 5005); `src/sync.js`: same `restoreSnapshot` pipeline | Both stage pages in `syncSnapshotRecords`, bind them to an active snapshot ID/revision, validate each record, and only activate the completed snapshot through a transaction. The branch's shifted line numbers and larger collection set are not a new restore principle. | High |
| Cloud replacement checkpoint and one-step undo | **ALREADY IN MAIN** | `src/sync.js`: `replaceCloudWithLocalUnlocked`, `undoCloudReplacementUnlocked`; `src/db.js`: `getLocalSyncReplacementBundle`, queue-token handling | Same symbols and flow in main `src/sync.js` and `src/db.js` | Main already captures a local replacement bundle, stages replacement batches server-side, receives a checkpoint, and exposes undo guarded by checkpoint ID/revision. Snapshot reconciliation preserves edits made during upload. No superiority demonstrated. | High |
| Account/workspace isolation | **ALREADY IN MAIN** for account partitions; **NEW** for scratch workspace | `src/db.js`: `getScratchDatabaseName`, `isScratchWorkspaceActive`, `openScratchWorkspace`, `resetScratchWorkspace`; `getDBName` accepts `neuronet-scratch-*` | `src/db.js`: `getAccountDatabaseName`, `switchDBToAccount`, `isDemoWorkspaceActive`; main's `getDBName` accepts account/guest names but not scratch names | Account-scoped databases, ownership checks, safe legacy-copy rules, and demo isolation already exist in main. The branch adds a distinct per-device scratch database and reset-by-new-database flow; sync relevance is disabled for isolated workspaces via `isCloudSyncRelevantChange`. This is a bounded, useful sandbox capability, not a replacement for account isolation. | High |
| Content-redacted source watermarks | **NEW** (narrow, scheduler-side) | `src/tools/schedulerSourceWatermarkPolicy.js`: `CONTENT_KEYS`, `sanitizeMetadata`, `projectSession`, `projectTask`, `projectTopic`, `createSchedulerSourceWatermarks` (270), `compareSchedulerSourceWatermarks` (310) | No corresponding watermark policy/module or equivalent source-fingerprint API found in main; main `src/db.js` has ordinary `db-change` events and sync cursors, not a per-source redacted digest | Branch computes per-store record counts and FNV-1a fingerprints from projected scheduling/evidence metadata, excluding prompt/answer/note/content fields, then reports which source categories changed since capture. This can let a scheduler detect changes made while its UI was closed without persisting copied learning content. It is not a sync watermark or a durable cross-device event log; the digest is only 64-bit and should be treated as a change detector, not a security primitive. | Medium-high |
| Source-native adapters / cross-tool contracts | **UNPROVEN** as an integrated contract; adapter primitives are implemented | `src/tools/schedulerSourceAdapter.js`: `projectTodoTaskSignals` (58), `projectCommitmentSignals` (136), `projectTimerWorkloadSignals` (224), `projectMindmapAssociations` (265), `buildSchedulerSourceSnapshot` (317) | Main has source-native models and APIs in `src/tools/tasksModel.js`, commitments model and timer engine, but no corresponding scheduler adapter module or stable projection contract | Branch demonstrates read-only projections that preserve source ownership and distinguish date-only deadlines, recurring obligations, timer workload and associations rather than copying records into a scheduler-owned database. This is a sound boundary principle. However, the presence of projection functions alone does not prove end-to-end callers, change propagation, persistence or all tools consuming the same contract. Keep as a design question, not an endorsed finished capability. | Medium |
| Reintroduced learner-profile/evidence cloud persistence | **REGRESSION** | `src/db.js`: `SYNC_COLLECTIONS` (389) includes `learnerProfiles` and `learningEvidence`; `src/sync.js`: imports/counts both in `getLocalSyncRecordCount` (357–365); `src/schema.js`: includes both in `COLLECTIONS` (15) | `docs/deferred-adaptive-learning.md` (13–16) explicitly removes these stores/queued writes and says the deployed sync Worker does not accept these collections; main `src/db.js` upgrade removes the stores and their outbox rows | The branch revives the collections in the frontend schema, outbox allowlist and first-sync record accounting, but the PR #86 diff contains no backend/Worker change. The branch therefore cannot claim working cloud persistence for these records; initial snapshot seeding can enqueue unsupported collection names and fail against the deployed Worker. Do not count the schema addition as successful sync. | High |
| Marking-revision collection in first-sync accounting | **REGRESSION / INCONSISTENT** | `src/sync.js`: `getLocalSyncRecordCount` counts `getAllExamQuestionMarkingRevisions()` (362), while branch `src/db.js` `SYNC_COLLECTIONS` (389) does not include `examQuestionMarkingRevisions` | Main sync count uses its supported `examPapers`, `examQuestions`, `examAttempts`, `errorLogEntries` set in `src/sync.js` (350–357) | Branch counts records as if they were part of local cloud-sync state, but the outbox collection allowlist excludes them. This can make the “local records received” safety count include records that the sync pipeline does not upload/download. Treat the count as misleading until collection accounting and backend support agree. | High |

## Detailed positive findings

### 1. Scratch workspace as a genuinely isolated operating mode — NEW

Branch `src/db.js` adds:
- `getScratchDatabaseName()`: derives a stable device-local `neuronet-scratch-…` database name.
- `openScratchWorkspace()`: switches to that database without copying account data.
- `resetScratchWorkspace()`: allocates a fresh scratch database first, restores the previous selection if opening fails, and only then attempts deletion of the old scratch database.
- `isScratchWorkspaceActive()` / `isIsolatedWorkspaceActive()`: allow write paths and cloud-sync relevance checks to recognise the scratch context.

Main already partitions signed-in accounts and has an onboarding demo database. The new delta is a repeatable, disposable *working sandbox* that does not risk contaminating the signed-in account or the legacy local database. This could support experimentation, demonstrations or testing destructive workflows against realistic data.

Caveat: scratch isolation is a local workspace boundary, not a cloud backup or a security boundary against same-origin code. The user-facing entry/exit workflow and crash recovery of orphan cleanup should be verified before relying on it. Conceptually this is a useful addition; no code transfer is recommended.

### 2. Content-redacted source watermarks — NEW

Branch `src/tools/schedulerSourceWatermarkPolicy.js` separates “did a source relevant to planning change?” from “store the source's contents in the scheduler.” `createSchedulerSourceWatermarks` emits one row per source store containing only the store name, record count and fingerprint. It hashes projected metadata, with explicit projections for sessions, tasks, commitments, learner profiles and topics; `CONTENT_KEYS` and `sanitizeMetadata` strip common content-bearing fields. `compareSchedulerSourceWatermarks` returns only changed source categories.

Main's `db-change`/outbox mechanism reports writes while the app is active, but no equivalent compact per-source baseline comparison was found. The potential benefit is catching missed changes across tools or while the scheduler is not mounted, without copying question text, answers or personal notes into a second store.

Limitations: this is a local change-detection primitive, not proof of privacy or integrity. FNV-1a is non-cryptographic; the redaction list is a policy that needs adversarial review (including nested and newly introduced content fields); IDs, subject IDs and scheduling metadata remain present in the projected material before hashing. The policy should be tested against representative records and versioned deliberately. The scheduler's end-to-end persistence and consumer path were not established in this lane.

## Rejections, regressions and open questions

| Item | Classification | Reason |
|---|---|---|
| Outbox mutation atomicity | ALREADY IN MAIN | Same IndexedDB transaction pattern exists in both branches. |
| Conflict preservation and explicit resolution | ALREADY IN MAIN | Main already stores local and remote alternatives and blocks divergent operations. |
| Snapshot staging/validation/activation | ALREADY IN MAIN | Same staged-page and transactional completion flow exists in main. |
| Replacement checkpoint/undo | ALREADY IN MAIN | Main already implements checkpointed replacement and guarded undo. |
| Account-scoped workspace isolation | ALREADY IN MAIN | Main has account partitions, ownership validation and safe legacy migration. |
| Learner profile/evidence sync | REGRESSION | Frontend reintroduces collections that main's documented deployed Worker rejects; no backend implementation changed in this PR diff. |
| Marking revision first-sync accounting | REGRESSION / INCONSISTENT | Counted as local sync data but absent from `SYNC_COLLECTIONS`. |
| Source adapter contract | UNPROVEN | Pure read-only projections exist, but complete consumer wiring and persistence contract were not established. |

**Backend evidence:** main `docs/deferred-adaptive-learning.md` explicitly records that the deployed Worker accepts only its canonical allowlist and does not accept `learnerProfiles` or `learningEvidence`. The branch compare shows frontend changes in `src/db.js`/`src/sync.js` but no backend/Worker path changed. This is a hard caveat, not a speculative migration concern.

**Migration note:** main intentionally removes the experimental learner-profile/evidence stores and their queued operations during its IndexedDB upgrade. The branch's higher DB/schema versions and restored collection definitions do not, by themselves, prove a safe forward migration or compatible cloud restore. Existing backups are also schema-version-gated by `assertCurrentDataset`; the branch's schema version 20 differs from main's version 15. Do not use strict schema-version acceptance as evidence of safe migration.

## Next inspection steps

1. If the coordinator wants to validate the watermark candidate, trace every caller of `createSchedulerSourceWatermarks` and `compareSchedulerSourceWatermarks`, identify where the previous watermark is persisted, and prove that no source content enters that persisted record.
2. Verify the complete adapter consumer path for each source, especially whether task/commitment/timer changes trigger re-planning without creating scheduler-owned copies.
3. Check the deployed Worker collection allowlist before any future design reintroduces learner profiles, evidence, attempts, sessions, assessments or revision collections. Frontend allowlists and local counts are not backend support.
4. Exercise scratch reset with a blocked IndexedDB deletion and multiple tabs; ensure the active workspace never silently falls back to an account database.

**Conclusion:** the branch offers two small, potentially useful new principles (scratch isolation and redacted source fingerprints), plus an adapter boundary worth investigating. It does not improve main's core outbox, conflict, snapshot or undo semantics. Its revived learning-evidence sync is unsupported by the documented Worker and must remain excluded.
