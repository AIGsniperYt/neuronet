# Audit packet: tests-verification

**Status: COMPLETE — GPT-6 instance (tests-verification).**  
**Comparison:** `main@bed2c7018a5140d1b5d33d8c926ea1018c556715` → `integration/learning-loop-stack@882e08759074164ba6197c502939bb0509e16f75`.  
**Scope:** all 35 assigned paths. This is a source review; I did not execute the suites or claim they pass.

## Executive verdict

The branch adds meaningful coverage for the new exam-question, learning-session, onboarding, checklist and system-message surfaces. It also improves browser coverage of account lifecycle and adds dedicated browser workflows. However, the test suite has shifted heavily toward the new feature set while deleting several useful regression tests for existing capabilities.

The biggest verification gap is not a lack of test files; it is **parity and migration coverage**:
- Old deck storage, error-log storage, editor whitespace, task subtask-import/progress and Tracker progress-model tests are removed without a clearly equivalent test in this packet.
- Exam-attempt tests are replaced by exam-question evidence/storage tests, but these are not automatically equivalent to the prior question/paper/attempt model.
- The new DB tests commonly assert DB version 33 and exercise fresh test databases. The packet does not demonstrate a real user's populated main-version database being upgraded with every legacy record preserved.
- The new simulation and pure-policy suites exercise hand-authored scenarios. They are useful regression checks, not evidence that the scheduler's prioritisation or retention model is valid in real use.
- The README describes the intended verification commands and CI gates, but documentation of a command is not proof that every listed browser test is actually run by the workflow or that the workflow currently passes.

## High-confidence findings

### TV-1 — Deleted tests leave real regression blind spots (high)

Main had dedicated tests for:
- exam attempt normalisation/storage and attempt behaviour;
- deck-topic association persistence;
- Error Log storage/outbox behaviour;
- Markdown editor whitespace preservation across block/inline boundaries;
- Tasks bulk subtask import and repeated progress targets;
- Tracker progress aggregation.

The branch removes these tests. The new exam-question storage test covers a different model and evidence format; the new browser Error Log test is not the same as the deleted IndexedDB storage/outbox test; topic and task checklist tests do not replace deck storage or subtask import. No direct equivalent for the mdeditor whitespace E2E or Tracker progress model appears in this packet.

**Impact:** existing features can regress without a targeted test failing.  
**Recommendation:** restore these tests or replace each with a clearly equivalent test before accepting the branch. Keep removed test paths in the parity matrix until a replacement is demonstrated.

### TV-2 — Fresh-database tests do not prove upgrade safety (critical/high)

Several new storage tests assert `db.DB_VERSION === 33` and initialise new named databases. This is useful for testing the current schema, but it does not prove that a real populated database from main's prior schema migrates losslessly. The learning evidence/session tests cover their new stores, and exam-question/topic/task tests cover new CRUD/outbox behaviour. They do not jointly prove that legacy decks, exam papers/attempts, manual topics/revisions, error-log records, or pending outbox operations survive a real upgrade.

This overlaps the persistence-sync and learning-memory-topics findings. The source branch's own topic storage migration fixture also models deletion of older learner profile/evidence stores. A migration test must assert both intended removals and every retained record, not just the new version number.

**Recommendation:** require a populated main-baseline IndexedDB fixture (including pending sync outbox rows) upgraded through the actual source DB code. Compare all preserved collections, indexes, links and outbox operations before/after.

### TV-3 — New browser tests cover important flows, but their scope is narrow (medium/high)

The added scripts cover Error Log interaction, exam mark-scheme criteria, onboarding sample workspace, system guidance, task checklists, Tracker question analytics and topic revision. These are valuable user-visible checks. Some are standalone scripts with their own server/browser setup; the onboarding, system-message, task-checklist and topic-revision scripts reuse helpers from `account_lifecycle.py`. **Cross-check against the workflow after this packet was drafted:** `.github/workflows/sync-js-check.yml` explicitly invokes all eight browser scripts in this packet (including Error Log), installs Playwright/Chromium, and also runs the Node policy runner and IndexedDB suite. So the concern that these eight are not invoked by CI is resolved for the inspected source snapshot. This still does not establish that the workflow has passed.

The modified `account_lifecycle.py` expands the shared BackendMock and browser helpers. Because many tests depend on it, helper changes have a large blast radius; keep its route handling deterministic and assert cleanup of browser/server resources on failures.

**Recommendation:** keep the new browser tests, consolidate shared setup where appropriate, and verify exact CI invocation rather than relying on the README's description.

### TV-4 — The runner is broad, but assertion totals are not product evidence (medium)

The new `tests/run.mjs` imports many pure policy/model suites, including topics, assessment, exam analytics, learning allocation, retention calibration, Error Log and onboarding. `tests/README.md` documents separate zero-dependency, IndexedDB/storage, browser and Qt package checks. This is a clearer taxonomy than a single undifferentiated test command.

However, pure unit tests cannot prove DB migration, UI wiring, desktop behaviour, actual learner benefit or statistical validity. The new `learningAllocationSimulation.mjs` demonstrates synthetic scenarios using chosen candidate sets and parameter defaults; it does not validate the defaults against observed study outcomes.

**Recommendation:** retain the layered test architecture and report results by layer, not as one large pass count. Add end-to-end acceptance criteria and real migration fixtures for critical paths.

### TV-5 — Tracker test coverage changed model boundaries (medium)

Main's `trackerProgressModel.mjs` directly tested the prior progress aggregation model. The branch removes it and modifies `e2e_tracker.mjs`, while adding `tracker_question_analytics.py` for question-level exam evidence and lost-mark reason summaries. These are related Tracker surfaces, but not proven equivalent. The browser test exercises the rendered question analytics path; it does not inherently cover all prior progress calculations.

**Recommendation:** restore unit-level progress aggregation coverage or explicitly map every old invariant to a replacement test. Keep question analytics as additive coverage.

### TV-6 — Schema/export tests must not be confused with IndexedDB schema version (medium)

`tests/schema.mjs` validates the portable dataset contract (`SCHEMA_VERSION` 20) and expected arrays, while storage tests assert IndexedDB `DB_VERSION` 33. These are separate version domains. The updated tests are useful, but import/export fixtures need to verify round-trip preservation and explicit treatment of retired collections; matching version numbers are not expected.

**Recommendation:** document the distinction and add a round-trip fixture containing representative old and new records, including references between subjects, topics, exam questions, attempts and evidence.

## Per-path accounting

All 35 assigned paths are accounted for below.

### Removed main tests (7 paths)

| Path | What main tested | Finding / recommendation |
|---|---|---|
| `tests/attempts-storage.test.mjs` | IndexedDB examAttempts creation, CRUD and sync-outbox operations, including migration step. | Replaced only partially by `exam-question-storage.test.mjs`; different schema and model. **RESTORE/adapt** migration and old-attempt compatibility coverage. |
| `tests/attempts.mjs` | Attempt normalisation/validation, blank vs zero marks, answer preservation, part results and attempt selection helpers. | New immutable question-attempt evidence is not automatically parity. **RESTORE/adapt** contract tests for all retained attempt semantics. |
| `tests/decks-storage.test.mjs` | Deck CRUD and `topicId` round-trip/edit/clear behaviour. | No equivalent deck storage test in this packet. **RESTORE**. |
| `tests/e2e_mdeditor_spaces.mjs` | Real-browser regression for trailing spaces across editor block/inline boundaries. | No equivalent replacement identified. **RESTORE**; editor regressions affect Journal and other editor consumers. |
| `tests/e2e_tasks_subtask_import_progress.mjs` | Real-browser bulk subtask import and repeated progress target behaviour. | New checklist tests cover a different workflow. **RESTORE/adapt**. |
| `tests/error-log-storage.test.mjs` | Error Log IndexedDB store/indexes, persistence and sync outbox behaviour. | New browser Error Log test does not prove storage/outbox parity. **RESTORE/adapt**. |
| `tests/trackerProgressModel.mjs` | Pure Tracker progress aggregation, paper/question/attempt fixtures and edge cases. | New question analytics browser test is not a direct replacement. **RESTORE/adapt** old invariants. |

### Modified tests (10 paths)

| Path | Purpose / delta | Recommendation |
|---|---|---|
| `tests/browser/account_lifecycle.py` | Shared Playwright server, BackendMock, auth/device/restore lifecycle fixtures expanded; new tests import these helpers. | **KEEP**; central dependency, so preserve deterministic mocks and cleanup. |
| `tests/demo_data_fixture.mjs` | Expanded real demo export fixture and exam-boundary provenance/identity assertions. | **KEEP**; valuable anti-fabrication and provenance regression. |
| `tests/e2e_tracker.mjs` | Real-browser Tracker boundary test extended/adjusted alongside new question analytics test. | **KEEP / adapt**; explicitly retain old progress assertions. |
| `tests/README.md` | Documents pure, storage, browser and Qt verification layers and their intended commands. | **KEEP**; ensure commands match actual CI. |
| `tests/run.mjs` | Expands zero-dependency runner to new topic, assessment, exam, workload, Memory, session, retention, Error Log and onboarding suites. | **KEEP**; ensure every imported suite executes and fails the process on failures. |
| `tests/schema.mjs` | Updates portable dataset schema and collection defaults for Topics, revision events, learner evidence, exam questions, sessions and related records. | **KEEP / adapt**; test legacy export import and reference integrity. |
| `tests/subjects.mjs` | Extends subject identity/qualification and migration helper coverage. | **KEEP**; add topic/exam references through subject merge/delete. |
| `tests/sync-recovery.test.mjs` | Extends sync recovery tests against current DB version and legacy local records/outbox recovery. | **KEEP**; add all newly synced collections and populated upgrade fixture. |
| `tests/sync-scheduling.test.mjs` | Tests which DB events schedule cloud sync and subject CRUD/outbox behaviour. | **KEEP**; verify no timer/polling regression and all new stores. |
| `tests/tags.mjs` | Tests promotion/normalisation of legacy metadata tags to top-level tags. | **KEEP**; retain legacy import compatibility. |

### Added browser and storage tests (11 paths)

| Path | Coverage observed | Recommendation |
|---|---|---|
| `tests/browser/error_log.py` | Opens real app, seeds Error Log records and exercises the visible Error Log workflow while collecting page errors. | **KEEP / extend** with persistence, sync, reload and manual-entry parity. |
| `tests/browser/exam_question_mark_scheme_criteria.py` | Browser-level structured mark-scheme criteria workflow; tracks page/request/console errors. | **KEEP**; add edit/reload/partial-marking cases. |
| `tests/browser/onboarding_sample_workspace.py` | Authenticated sample workspace lifecycle and isolation from real account records. | **KEEP**; important data-isolation guard. |
| `tests/browser/system_messages.py` | Checks topic-first Scheduler guidance appears in the expected UI. | **KEEP**; test suppression, expiry and preference states. |
| `tests/browser/tasks_checklist.py` | Browser workflow for task checklist progress, interruption/confirmation and persistence. | **KEEP**; does not replace bulk import E2E. |
| `tests/browser/tracker_question_analytics.py` | Real-browser Tracker display of question analytics/lost-mark reason summaries from seeded evidence. | **KEEP**; add legacy progress aggregation parity. |
| `tests/exam-question-storage.test.mjs` | DB v33 exam-question/question-attempt/marking evidence storage, topic association and account/outbox behaviour. | **KEEP / extend** with main legacy attempt/paper migration fixture. |
| `tests/learning-evidence-profile-merge.test.mjs` | Confirms Memory profile updates merge without overwriting Scheduler availability or unknown profile extensions; evidence survives replay. | **KEEP**; good regression for shared learner profile ownership. |
| `tests/learning-evidence-storage.test.mjs` | Tests evidence and Error Log persistence, prompt privacy, sync and account isolation. | **KEEP**; supplement, not replacement for dedicated Error Log storage suite. |
| `tests/learning-session-storage.test.mjs` | DB v33 session CRUD, sync and interrupted write behaviour; tolerates retired optional field in older session payload. | **KEEP**; add reload/resume from actual browser and Qt. |
| `tests/task-checklist-storage.test.mjs` | Checklist work interval storage and confirmation/downgrade semantics in DB v33. | **KEEP**; ensure task legacy records and subtask import are preserved. |

### Added pure-model/simulation tests (7 paths)

| Path | Coverage observed | Recommendation |
|---|---|---|
| `tests/learningAllocationSimulation.mjs` | Synthetic mixed-session scenarios and lifecycle outcomes using explicit candidate sets and policy defaults. | **KEEP as simulation**; do not treat as empirical validation. |
| `tests/onboarding.mjs` | Onboarding state key scoping, starter profiles, tool selections and resume/dismiss states. | **KEEP**. |
| `tests/systemMessages.mjs` | Message normalisation, bounds, expiry/cooldown and suppression selection. | **KEEP**. |
| `tests/task-suggestion-response-storage.test.mjs` | Task suggestion response event validation/persistence and sync behaviour. | **KEEP**; verify event history does not bloat task records indefinitely. |
| `tests/taskSuggestionResponseModel.mjs` | Pure normalisation/append/suppression rules for opened/deferred/completed suggestion responses. | **KEEP**. |
| `tests/tasks.mjs` | Task date keys, grouping, due/overdue counts, importance and essential override behaviour. | **KEEP**; add subtask-import parity. |
| `tests/timer.mjs` | Timer state machine, settings/history, focus-time recording and sidebar mode behaviour. | **KEEP**; maintain UI persistence and desktop-host coverage separately. |

## Cross-cutting verification risks

- **Coverage replacement must be explicit.** A new test with a similar name or feature area is not proof that an old data contract or UI behaviour remains protected.
- **Storage tests use isolated IndexedDB names.** This is good for determinism, but only migration fixtures created at the actual main DB version can prove upgrade compatibility.
- **Browser test invocation is explicit in the inspected workflow.** The eight browser scripts in this packet are directly invoked by `.github/workflows/sync-js-check.yml`; no reliance on generic pytest discovery is needed for these files. This verifies intended invocation, not successful execution.
- **Shared helper blast radius:** the expanded `account_lifecycle.py` is imported by several browser tests. Keep its BackendMock semantics stable and avoid hidden test-order dependencies.
- **Simulation ≠ validation:** synthetic candidate distributions can show algorithmic invariants, not that the ranking is optimal, fair, or beneficial for learning.
- **Host parity remains unresolved:** browser E2E does not establish Qt desktop behaviour, and Node storage tests do not establish native bridge/restart behaviour.

## Prioritised recommendations

1. Restore or replace the seven deleted test contracts, especially deck storage, Error Log storage, mdeditor whitespace, Tasks subtask import and Tracker progress.
2. Add a populated main-version IndexedDB upgrade fixture and assert preservation of all user data, references and pending sync operations.
3. Verify the actual CI workflow invokes every documented Node, storage and browser command; record exact results by layer.
4. Keep pure policy/simulation suites, but label them as invariant tests rather than product outcome evidence.
5. Add browser/Qt acceptance coverage for interrupted learning-session resume, topic maintenance from task/exam/Memory, and custom-test compatibility.

## Unresolved questions

- Does the inspected `sync-js-check.yml` workflow currently pass on the source branch, including all explicitly invoked browser tests? This audit verified invocation only, not a completed Actions run.
- Is the removed Error Log storage suite fully covered by `learning-evidence-storage.test.mjs`, including all indexes, deletion semantics, sync coalescing and account isolation?
- Is there an equivalent deck storage suite elsewhere outside this packet?
- What is the exact mapping from old Tracker progress-model invariants to the new question analytics projection?
- Which main-version IndexedDB fixture is used to validate the actual migration path, rather than a synthetic old store setup?

## Confidence

High for the identified deleted-test coverage gaps and the distinction between pure/synthetic tests and integration evidence. Medium for actual CI execution coverage because the workflow definition is owned by another packet and was not part of these 35 assigned paths. No test pass/fail claim is made.
