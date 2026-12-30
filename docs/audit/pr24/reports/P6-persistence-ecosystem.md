# P6 — Persistence, sync, backend and desktop

**Agent:** P6 — Persistence and ecosystem  
**Source SHA inspected:** `094214941db94d7a61c83104617d78cf279b15f0`  
**Current main SHA inspected:** `94073ec0d82ebee50da175dda1c016df60bdce73`  
**Date:** 2026-12-30

## Executive finding

The pinned source contains a substantial IndexedDB-backed persistence and synchronisation system: account-partitioned local databases, a durable outbox, per-record conflict handling, staged cloud snapshots, account switching/recovery, JSON export/import, and a Qt WebEngine host with a persistent browser profile. Most of the core integrity mechanisms are already present in current `main`; this is not a new persistence architecture to transplant. The most important source-specific concern is that its expanded sync allowlist includes collections that the repository's current backend-contract documentation says the Worker does not accept. No backend/Worker implementation or deployed round-trip evidence was available in this repository audit, and the sync tests use mocked endpoints. The source also raises IndexedDB DB_VERSION to 33 while current main is at 28, and its JSON schema is 20 while main expects 18; opening the same browser database after moving from the source build back to main can fail with IndexedDB VersionError, and exports are not cross-version importable. Import/export is useful portability work but import is a sequence of separately committed operations, not an all-or-nothing dataset replacement. Current main is stronger in several respects: it has deliberately removed the experimental learner-profile/evidence stores and their queued operations, filters retired outbox collections, and has a materially more complete signed APT release workflow with upgrade-profile preservation checks. Recommendation: retain the proven integrity requirements already in main, reject the source's unsupported sync-scope expansion, and investigate export/import atomicity and backend contract alignment as separate product work.

## Scope inspected

- **Pinned source:** `src/db.js`, `src/schema.js`, `src/sync.js`, `src/main.js`, `desktop/linux/qt/main.cpp`, `.github/workflows/sync-js-check.yml`, `.github/workflows/qt-linux-package.yml`, `tests/sync-recovery.test.mjs`, `tests/sync-client.test.mjs`, `tests/browser/account_lifecycle.py`.
- **Current main:** corresponding database, schema, sync, account activation, Qt host and packaging workflow files; `docs/deferred-adaptive-learning.md`.
- **Current main commit:** `94073ec0d82ebee50da175dda1c016df60bdce73`.
- **Comparison:** source and main have diverged (60 commits ahead / 1,216 behind according to GitHub compare); this report compares the two named snapshots, not an assumed linear patch series.

## Findings

### F1 — Account-partitioned local workspaces and guarded legacy claiming

- **Source evidence:** `src/db.js:29-50` defines DB_VERSION 33, the active database selector and account database naming. `src/db.js:198-285` implements `switchDBToAccount`: it checks ownership, optionally snapshots an unowned/legacy workspace, copies records to an account database, writes ownership and migration completion markers in the destination transaction, and preserves the source database. `src/db.js:287-305` guards account deletion by active database and owner, deletes the account database, optionally deletes the migrated legacy database, then opens a device guest workspace. `src/main.js:636-752` asks the user whether to link local data, restore cloud data, or stay local; it persists a pending-restore marker before switching databases and blocks normal use until restore completes.
- **Runtime status:** live application code and account activation call sites, not just tests.
- **Main comparison:** current main retains account-named databases and guarded switching (`src/db.js:1-50`, `src/db.js:480+`) and the same account activation flow. It is not a source-only capability.
- **Novelty:** already present; source has a higher DB version and more data collections, but no demonstrated new ownership model.
- **Learner/product value:** separate local records for different signed-in accounts; explicit consent before claiming unowned local data; interrupted cloud restore does not silently fall through to ordinary upload.
- **Cost and risks:** the legacy migration is a copy between two databases, not one cross-database atomic transaction. The source snapshot read and target restore commit separately; crash/retry markers reduce ambiguity but cannot make both databases commit together. Multiple tabs and stale account-switch operations remain a concurrency boundary. Deleting the account database is local deletion, not evidence of remote account-data deletion.
- **Recommendation:** **REJECT** as a new extraction; retain the existing main implementation and its explicit user-consent/recovery requirements.
- **Confidence:** high.

### F2 — Mutation-coupled outbox, acknowledgement validation and explicit conflicts

- **Source evidence:** `src/db.js:317-354` defines syncable collections and `mutationTransaction`, which adds `syncOutbox` and `syncState` to the same read/write transaction as a syncable record mutation. `src/db.js:441-505` coalesces upsert/delete operations by collection+record key and records operation IDs and baseline revisions. `src/db.js:4088-4124` removes an outbox item only after a server acknowledgement contains valid version and revision values, and only if the currently queued operation ID still matches. `src/db.js:4127-4151` persists conflicts and blocks the pending operation in a single transaction. `src/db.js:4291-4357` resolves local/remote choices and updates record, outbox, metadata and conflict stores transactionally.
- **Runtime status:** live database mutation and sync paths. `src/sync.js:533-629` consumes batches and acknowledges or records conflict outcomes.
- **Main comparison:** current main retains the same outbox, acknowledgement and conflict architecture. The current main collection allowlist differs (see F3), but the core mechanism is not new.
- **Novelty:** already present. The important invariant is useful, but current main already implements it.
- **Learner/product value:** local edits survive network failure; a missing or malformed acknowledgement does not falsely clear pending work; divergent edits are surfaced rather than silently overwritten.
- **Cost and risks:** IndexedDB transaction atomicity applies only to the stores included in each transaction. It does not make an entire multi-request sync run or an import atomic. Coalescing by record key deliberately replaces older queued operations, so correctness depends on stable operation IDs and acknowledgement matching.
- **Recommendation:** **REJECT** as a new extraction; preserve the current main invariants.
- **Confidence:** high.

### F3 — Expanded source sync allowlist exceeds the documented backend contract

- **Source evidence:** `src/db.js:317` includes `topicRevisionEvents`, `learnerProfiles`, `learningEvidence`, `examQuestionAttempts`, `learningSessions`, `schedulerPlanRevisions` and `assessments` in addition to canonical study collections. The same allowlist governs outbox queueing, remote application and snapshot staging. `src/sync.js:278-348` sends authenticated JSON requests to `https://neuronet-backend.onrender.com/api/sync/<operation>`; `src/sync.js:402-433` pulls changes; `src/sync.js:444-500` downloads and stages paginated snapshots; `src/sync.js:533-629` pushes batches and interprets per-operation results.
- **Runtime status:** client-side request construction and sync processing are implemented. The server-side Worker contract is not implemented in the audited repository. The pinned tests replace `fetch` with mock responses (`tests/sync-client.test.mjs:1-90`); the browser lifecycle test defines a `BackendMock` and intercepts `/api/sync/*` (`tests/browser/account_lifecycle.py:1-80+`). These prove client behaviour against fixtures, not deployed server acceptance.
- **Main comparison:** current main narrows the sync allowlist and changes the exam model to `examPapers`, `examQuestions`, `examAttempts` and `errorLogEntries` (`src/db.js:290-340`). It explicitly removes `learnerProfiles` and `learningEvidence` stores and their queued outbox entries during upgrade (`src/db.js:480-505`). `docs/deferred-adaptive-learning.md` states that the current Worker accepts only the canonical collections `nodes`, `quotes`, `cues`, `cards`, `heaps`, `decks`, `subjects`, `tasks`, `commitments` and `topics`, and does not accept learner profiles or learning evidence. That document also records that the old frontend allowlist did not provide working cloud persistence for those two collections.
- **Novelty:** source expands the client-side sync surface, but that is incomplete and conflicts with the documented backend allowlist. Main is stronger by removing the known unsupported experimental collections. There is still a contract question for main's newer exam/error-log collections: its frontend allowlist and comments call them cloud-synced, while the cited Worker documentation names only ten accepted collections. Treat the documentation as a warning requiring live contract verification, not proof of current deployment behaviour.
- **Learner/product value:** only positive if each collection is accepted, persisted, snapshotted and restored by the deployed backend under the correct account.
- **Cost and risks:** unsupported collection writes can be rejected, leaving durable local outbox rows pending; snapshots cannot restore collections the Worker omits. A client allowlist is not a server schema or proof of persistence. The source's profile/evidence sync scope was already identified as non-working in current main's deferred-work record.
- **Recommendation:** **REJECT** the source allowlist expansion. **INVESTIGATE** the remaining main-vs-Worker exam/error-log contract before representing those collections as cloud-backed.
- **Confidence:** high for the client code and documented mismatch; low for live backend behaviour, which was not independently verified.

### F4 — Staged snapshot recovery has strong local transaction boundaries, but server guarantees remain unproven

- **Source evidence:** `src/db.js:4508-4527` starts a snapshot by clearing the staging store and writing an active snapshot marker in one transaction. `src/db.js:4529-4573` validates each staged page and rejects pages belonging to a different active snapshot. `src/db.js:4575-4608` starts completion with a read/write transaction spanning all sync collections, outbox, metadata, conflicts, state and staged records. `src/db.js:4880-4955` reconciles local edits/deletes, conflicts and replacement-queue tokens, then advances the pull cursor and clears the active marker in that transaction. `src/db.js:4959-4969` resolves only on transaction completion. Client orchestration validates snapshot IDs/revisions and page shape (`src/sync.js:444-500`).
- **Runtime status:** implemented client-side recovery logic. Tests exercise fake IndexedDB state transitions, including incomplete pages, stale pages, preservation of post-capture edits, conflicts and failed commits (`tests/sync-recovery.test.mjs:129-360`, `:396-615`). These are meaningful local invariants, not proof that the production Worker creates stable snapshots, leases them correctly, or returns complete records.
- **Main comparison:** current main retains `syncSnapshotRecords` and the snapshot completion transaction (`src/db.js:690-695`, `src/db.js:4950-5110`); source is not introducing the basic staged-snapshot design.
- **Novelty:** already present. The source test cases are valuable evidence of intended local invariants but do not establish an end-to-end cloud restore guarantee.
- **Learner/product value:** bounded recovery after compacted change history; local edits made during restore are retained or surfaced as conflicts rather than blindly overwritten.
- **Cost and risks:** snapshots span many stores and may be expensive for large workspaces. Correctness depends on backend snapshot revision stability, pagination completeness, expiry and server-side authorization. The frontend cannot prove these properties by itself.
- **Recommendation:** **REJECT** as new extraction; **INVESTIGATE** live backend snapshot/restore acceptance and account isolation with a deployed integration test before making cloud-recovery claims.
- **Confidence:** high for local transaction boundaries; low for remote guarantees.

### F5 — Export/import is portable but neither a point-in-time export nor an atomic replacement

- **Source evidence:** `src/schema.js:1-40` declares schema version 20, a fixed collection list and strict rejection of any export with a different schema version. `src/main.js:1513-1578` reads collections through separate accessor calls in `Promise.all`, then serialises JSON. `src/main.js:1623-1705` validates the payload, clears stores and repopulates them through a long sequence of awaited calls. Journals are included in export/import but explicitly described as local-only in `src/main.js:1539-1555`.
- **Runtime status:** live UI export/import functions. No single IndexedDB transaction spans the export reads or the complete import replacement.
- **Main comparison:** current main has the same strict-version and sequential-import approach, but expects schema 18 and a narrower set of collections (`src/schema.js:1-40`; `src/main.js:1513+`).
- **Novelty:** already present; the source's expanded dataset is not a safer backup mechanism.
- **Learner/product value:** user-controlled JSON portability, including device-only journal data that is not part of cloud sync.
- **Cost and risks:** concurrent edits can occur between separate export reads, so the JSON is not guaranteed to represent one point in time. During import, a failure after some clear/write steps can leave a partially replaced database. The backup does not include the sync outbox, conflict queue, account markers or cloud cursors; imported records are re-enqueued by ordinary mutations, but unresolved conflict/recovery state is not restored. Strict schema equality means source schema 20 exports are rejected by main schema 18, and vice versa.
- **Recommendation:** **INVESTIGATE** a coherent export snapshot and a staged/validated import with a deliberate commit boundary. Do not copy this sequential import as an integrity guarantee.
- **Confidence:** high.

### F6 — Database and export version skew creates branch-switch compatibility hazards

- **Source evidence:** `src/db.js:29` sets DB_VERSION 33 and `src/schema.js:10` sets SCHEMA_VERSION 20.
- **Main comparison:** current main sets DB_VERSION 28 (`src/db.js:10`) and SCHEMA_VERSION 18 (`src/schema.js:10`).
- **Runtime status:** active version constants passed to `indexedDB.open` and export validation.
- **Novelty:** source-specific compatibility risk relative to current main.
- **Learner/product value:** none; the version increments may be valid for the source branch's own schema but are not backward-compatible with the current main build using the same browser profile.
- **Cost and risks:** IndexedDB cannot be opened at a lower requested version than the existing database; after opening a shared named workspace with source DB version 33, current main's request for version 28 can fail with VersionError rather than downgrade. The account database naming scheme is shared too, so this is not limited to the legacy `neuronet` name. Export/import has the separate schema 20 vs 18 rejection. This is a real branch-switch hazard, not evidence of automatic data deletion.
- **Recommendation:** **INVESTIGATE** an explicit downgrade/branch-isolation policy before running different builds against the same profile. Keep schema compatibility decisions explicit.
- **Confidence:** high.

### F7 — Qt desktop reuses the browser data layer; current main has stronger release safeguards

- **Source evidence:** `desktop/linux/qt/main.cpp:407-448` installs a Qt WebChannel bridge for native authentication and marks the host. `desktop/linux/qt/main.cpp:530-567` stores the QWebEngine profile and cache under Qt's per-user application-data directory and enables persistent cookies. The frontend itself continues to use IndexedDB/localStorage; no native filesystem data-store bridge is established by these paths. The source package workflow builds, validates and smoke-tests Ubuntu 24.04/26.04 packages (`.github/workflows/qt-linux-package.yml:1-119`).
- **Runtime status:** native host and persistent WebEngine profile are implemented. The smoke test verifies that the packaged app loads the frontend and opens Scheduler; it does not prove user-data migration, cross-host parity or cloud round-trip.
- **Main comparison:** current main retains the same Qt host/profile approach (the compared `main.cpp` change is only one line). Its package workflow is materially stronger: release tags must be reachable from main and match the package version; the workflow tests a real dpkg upgrade while checking the WebEngine profile survives, builds signed APT repository metadata, publishes the repository, and creates GitHub releases (`.github/workflows/qt-linux-package.yml:1-240`).
- **Novelty:** desktop persistence is already present; current main is superior on release/distribution controls.
- **Learner/product value:** desktop sessions retain their own browser profile across launches and package upgrades; the same frontend persistence code can run inside Qt.
- **Cost and risks:** Qt's profile is separate from a user's ordinary browser profile. There is no evidence that browser IndexedDB is automatically shared with desktop; movement between hosts relies on cloud sync or explicit JSON export/import. A successful smoke test is not proof that an existing user's profile, IndexedDB database, cookies and app data all survive every upgrade/uninstall scenario.
- **Recommendation:** **REJECT** the source packaging workflow as an improvement over main. Retain the existing Qt profile architecture; keep user-data migration and browser/desktop transfer as explicit acceptance requirements.
- **Confidence:** high.

## Missing, misleading or unproven claims

- The source's frontend contains comments describing a live cloud bridge, but this audit did not verify the deployed Render/Cloudflare service. The repository did not provide the Worker implementation or a production credentialed round-trip.
- `tests/sync-client.test.mjs` stubs `fetch`; `tests/browser/account_lifecycle.py` intercepts backend routes with a local mock. These test client behaviour, not deployed Worker allowlists, database writes, snapshot leases, per-account isolation or restore completeness.
- A server returning `applied` in a fixture does not establish that the real server durably committed the record, change event and idempotency receipt. The client does validate acknowledgement version/revision before clearing its outbox, which is a useful client-side safeguard.
- The source's client allowlist is not evidence that all included collections exist in the backend schema. Current main's deferred-work document explicitly identifies unsupported learner profile/evidence collections; the exam/error-log collection contract also needs a current authoritative backend check.
- A passing Qt package smoke test proves a package can launch the frontend and navigate to Scheduler in the test environment, not that a user's existing database can be migrated or that desktop and browser share storage.

## Regressions and unnecessary complexity

- Source DB_VERSION 33 versus main DB_VERSION 28, and source export schema 20 versus main schema 18, create avoidable cross-build incompatibility when both builds use the same browser profile.
- Source sync scope retains experimental learner-profile/evidence collections already removed by current main and documented as unsupported by the Worker.
- The source adds many cloud-synced collections without backend evidence. Client-side additions multiply compatibility and recovery obligations even if the server rejects them.
- Sequential import is a partial-failure risk in both snapshots; avoid treating the success of each individual store write as atomic replacement of the full dataset.
- The source Qt workflow is a build/smoke-test pipeline, whereas current main includes release provenance, package version checks, upgrade persistence checks and signed distribution. Reverting to the source workflow would reduce release assurance.

## Cross-lane referrals

- **P1 — Memory / learning evidence:** source `learnerProfiles` and `learningEvidence` are local IndexedDB stores and are included in the source sync allowlist/export. Current main's `docs/deferred-adaptive-learning.md` records their deliberate removal and the backend incompatibility. P1 should decide the product future of this research data; P6's finding is limited to persistence and cloud-contract consequences.
- **P3 — Exam Questions / Tracker:** source's exam attempt and marking-revision collections have a different shape/naming from current main's `examPapers`/`examQuestions`/`examAttempts`. P3 should assess product value; P6 flags the schema and backend allowlist compatibility dependency.
- **P7 — UX / integration / red-team:** account-choice, pending-restore blocking, device-mode choice, local-only journal messaging and Qt/browser separation are user-visible integration boundaries.

## Questions requiring owner decision

- Should browser and Qt desktop intentionally remain separate local workspaces connected by cloud sync/export, or is direct cross-host file-level data sharing a future requirement?
- Should a future import be all-or-nothing, including a preview/validation phase, rather than sequentially replacing stores?
- Which collection set is actually authorised for cloud persistence? This requires the deployed backend contract as source of truth, not a frontend comment or mocked test.

## Verification limitations

- No live call to the deployed backend was performed; no Worker source, deployment configuration or production round-trip was available in the audited repository.
- No destructive migration, account deletion, cross-tab race, quota exhaustion, browser crash, or real Qt upgrade was executed during this audit. Conclusions about those cases are derived from inspected transaction boundaries and test fixtures.
- Source references are to the pinned commit; current-main references are to `94073ec0d82ebee50da175dda1c016df60bdce73`. Line references identify the inspected files at those refs.
- No product code, tests, schemas, workflows or release configuration were modified. This report is the only intended change.
