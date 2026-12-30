# P7 — UX, onboarding, integration, tests and complexity

**Agent:** P7  
**Source SHA inspected:** `094214941db94d7a61c83104617d78cf279b15f0`  
**Current main SHA inspected:** `94073ec0d82ebee50da175dda1c016df60bdce73`  
**Date:** 2026-12-30

## Executive finding

PR #24 contains a coherent but oversized first-use onboarding flow, an optional isolated sample workspace, a searchable tool catalogue, and a separate system-message controller. The onboarding explains a useful learner workflow, but it front-loads appearance, tool selection, conceptual explanation and demo setup before the learner has done any real work. The system-message layer is carefully bounded in code, but it adds persistent preference, cooldown, priority, expiry and suppression machinery; it is not a reason to revive a persistent guidance engine. The strongest product knowledge is the cross-tool workflow and the principle that users should discover tools contextually while retaining a searchable catalogue and configurable navigation. Current `main` already has a Launchpad, pinned-tool navigation, sidebar visibility modes, Topics and shared topic-maintenance evidence; these are important equivalents, not missing PR #24 features. The current main tree does not contain the PR's onboarding or system-message modules. Preserve the useful workflow explanations and cross-tool contracts as requirements, not as an implementation transfer.

## Scope inspected

- Source paths: [`src/main.js`](https://github.com/AIGsniperYt/neuronet/blob/094214941db94d7a61c83104617d78cf279b15f0/src/main.js), [`src/onboarding.js`](https://github.com/AIGsniperYt/neuronet/blob/094214941db94d7a61c83104617d78cf279b15f0/src/onboarding.js), [`src/systemMessages.js`](https://github.com/AIGsniperYt/neuronet/blob/094214941db94d7a61c83104617d78cf279b15f0/src/systemMessages.js), [`index.html`](https://github.com/AIGsniperYt/neuronet/blob/094214941db94d7a61c83104617d78cf279b15f0/index.html), [UX product brief](https://github.com/AIGsniperYt/neuronet/blob/094214941db94d7a61c83104617d78cf279b15f0/docs/product/UX_ONBOARDING_SYSTEM_MESSAGES_AND_LOOPS.md), [`tests/README.md`](https://github.com/AIGsniperYt/neuronet/blob/094214941db94d7a61c83104617d78cf279b15f0/tests/README.md), onboarding/system-message tests and browser journeys.
- Main paths: [`src/main.js`](https://github.com/AIGsniperYt/neuronet/blob/94073ec0d82ebee50da175dda1c016df60bdce73/src/main.js), [`src/sidebarMode.js`](https://github.com/AIGsniperYt/neuronet/blob/94073ec0d82ebee50da175dda1c016df60bdce73/src/sidebarMode.js), [`src/tools/topicsTool.js`](https://github.com/AIGsniperYt/neuronet/blob/94073ec0d82ebee50da175dda1c016df60bdce73/src/tools/topicsTool.js), [`src/tools/topicsModel.js`](https://github.com/AIGsniperYt/neuronet/blob/94073ec0d82ebee50da175dda1c016df60bdce73/src/tools/topicsModel.js), [`src/tools/tasksTool.js`](https://github.com/AIGsniperYt/neuronet/blob/94073ec0d82ebee50da175dda1c016df60bdce73/src/tools/tasksTool.js), current test README and topic evidence tests.
- Important symbols: source `ONBOARDING_SAMPLE_TOOLS`, `seedOnboardingDemoWorkspace`, `enterOnboardingDemoWorkspace`, `createOnboarding`, `openForFreshWorkspace`, `openCatalogue`, `createSystemMessages`, `shouldSuppressSystemMessage`; main `initLaunchpad`, `initPinnedToolsSidebar`, `sidebarVisibilityMode`, `initTopicsTool`, `appendTopicMaintenanceRevision`.

## Findings

### F1 — The onboarding teaches a useful workflow, but the four-stage wizard is too much upfront

- **Source evidence:** `src/onboarding.js`: `FLOW`, `createOnboarding`, `openForFreshWorkspace`, `toolPicker`, `workflow` and `demo`. The four screens ask the user to choose appearance, choose pinned tools, read a four-part learning workflow, and optionally enter a sample workspace. The workflow cards link directly to relevant tools. `shouldOfferOnboarding` offers setup only when status is neither completed nor skipped, the workspace has no data, and no tools are pinned. State is stored per database name in localStorage.
- **Runtime status:** Implemented module with a main-shell integration in the pinned source. The first-use condition and local state are explicit; the onboarding browser journey is listed in the source test suite.
- **Main comparison:** Current `src/main.js` has a Launchpad as the default landing surface, a pinned-tools sidebar and a searchable catalogue entry point; current `src/sidebarMode.js` provides full/compact and always-visible/on-demand navigation. Current main has no `src/onboarding.js` or onboarding import/call in `src/main.js`.
- **Novelty:** The explanatory workflow and direct tool links are useful product knowledge. The full wizard is not a missing prerequisite: current Launchpad and catalogue cover tool entry and discovery with less ceremony.
- **Learner/product value:** The “capture → retrieve → practise → plan” framing helps a new learner understand why the tools coexist. Direct links reduce the distance from explanation to action.
- **Cost and risks:** Four full-screen decisions create setup burden before the user has experienced value. Appearance and pin selection can be changed later; presenting them as first-run steps risks premature choices. The wizard also duplicates tool descriptions and grouping metadata already maintained by the shell.
- **Recommendation:** **REJECT** the wizard as-is. **ACCEPT FOR INDEPENDENT REIMPLEMENTATION** the concise workflow explanation and direct, contextual links, surfaced when relevant rather than as a compulsory sequence.
- **Confidence:** high.

### F2 — The searchable catalogue and configurable navigation are the strongest reusable UX direction

- **Source evidence:** `src/onboarding.js`: `openCatalogue`, `renderCatalogue`, `setPins`. The catalogue searches the tool name, ID and description, supports open/pin/unpin, and states that tools remain available regardless of sidebar selection. The source `src/main.js` also has separate `tools` runtime definitions and `toolDefinitions` display metadata, plus `initPinnedToolsSidebar` and `initLaunchpad`.
- **Runtime status:** Catalogue and pin actions are implemented in the onboarding module and are wired to the tool-opening and pin APIs.
- **Main comparison:** Current main already contains `initLaunchpad`, `initPinnedToolsSidebar`, and `src/sidebarMode.js` with explicit full/compact and on-demand visibility presets. These match the accepted direction; they are not PR #24 ideas to reintroduce.
- **Novelty:** Mostly already present in main. PR #24's catalogue is a useful reference for searchable purpose-based discovery, but should not be copied or treated as a separate product surface if Launchpad already owns the catalogue role.
- **Learner/product value:** Keep less-frequently-used tools accessible without forcing every tool into the sidebar. Let the user decide what stays close.
- **Cost and risks:** Maintaining a second catalogue beside Launchpad would split discovery and pin ownership. Separate runtime and display registries can drift (file IDs, labels and descriptions must agree).
- **Recommendation:** **ACCEPT FOR INDEPENDENT REIMPLEMENTATION** only where current Launchpad lacks a concrete capability, such as searching by purpose or pinning from the catalogue; otherwise **REJECT** duplication and retain main's shared navigation.
- **Confidence:** high.

### F3 — Cross-tool topic maintenance is more valuable than the onboarding's static workflow diagram

- **Source evidence:** Source `src/main.js` injects shared data access into Memory, Exam Questions and Scheduler, including `getAllTopics`, exam attempts, topic revision events and task/commitment records. Its study-completion listener includes `handleStudyCompleteTopicMaintenance`. Source `src/tools/topicsTool.js` distinguishes manual, Task, Exam and Memory revision origins and renders evidence summaries. Source `src/tools/topicsModel.js` contains the revision/evidence model.
- **Runtime status:** The dependency injection and study-completion listener are in the application shell; the Topic tool consumes and displays the resulting records. This is materially stronger than the onboarding's four static workflow cards. The exact coverage of every event path should be confirmed by the relevant P1–P5 agents.
- **Main comparison:** Current main has `initTopicsTool` in `src/main.js`; `src/tools/topicsTool.js` labels Task, Exam and Memory-origin entries; `src/tools/topicsModel.js` exposes `appendTopicMaintenanceRevision`; current `src/main.js` imports and calls that helper. Current main also has topic evidence tests (including `tests/topics.mjs` and `tests/e2e_topics_evidence.mjs`).
- **Novelty:** The cross-tool concept is already represented in current main, with topic maintenance treated as activity/evidence rather than mastery. Do not count the PR's implementation as novel or recommend transferring it.
- **Learner/product value:** A task, exam attempt or Memory session should contribute to the same topic history where the relationship is explicit. This removes manual bookkeeping and lets the learner inspect what actually happened without treating activity as proof of understanding.
- **Cost and risks:** Automatic attribution must be conservative. Unmapped questions/cards should not be guessed into topics; duplicate or repeated events must not inflate revision history; an unmarked exam attempt must not be presented as demonstrated understanding.
- **Recommendation:** **ACCEPT FOR INDEPENDENT REIMPLEMENTATION** as a product requirement only for verified, explicit links and transparent provenance; current main already appears to implement the central pattern. Refer detailed event semantics to P1–P5.
- **Confidence:** high for the shared Topic model and UI labels; medium for end-to-end completeness across every activity path.

### F4 — System messages are a separate guidance engine with disproportionate policy surface

- **Source evidence:** `src/systemMessages.js`: `normalizeSystemMessage`, `selectVisibleSystemMessages`, `shouldSuppressSystemMessage`, `createSystemMessages`. The controller supports up to four visible messages, TTL expiry, per-message cooldowns, global and per-source hourly limits, dismissed IDs, quiet periods, persisted preferences and action callbacks. Defaults include a 28-second visible TTL and a 24-hour cooldown.
- **Runtime status:** The controller and policy functions are implemented and have unit/browser test files in the source tree. The source shell imports `createSystemMessages`, but this audit did not establish a complete, useful set of production triggers and user-visible outcomes. Treat trigger coverage as unverified rather than assuming the controller is product-integrated.
- **Main comparison:** Current main has no `src/systemMessages.js`, no `createSystemMessages` import and no corresponding system-message root in the inspected main shell. Ordinary toasts and direct contextual tool actions remain available.
- **Novelty:** The suppression and presentation policy is new relative to current main, but the mechanism itself is not justified by evidence of learner benefit.
- **Learner/product value:** A small, actionable contextual hint can help when the user reaches a relevant state or asks for help. Frequency control and dismissal are sensible constraints if such hints exist.
- **Cost and risks:** A second notification surface duplicates toast semantics and introduces persistent preference state, timers, priority arbitration, quiet mode, cooldowns and source quotas. Without a small, proven set of triggers, this is infrastructure searching for a product problem; it can also make useful guidance invisible after cooldown/dismissal.
- **Recommendation:** **REJECT** the persistent controller as-is. **ACCEPT FOR INDEPENDENT REIMPLEMENTATION** the narrow principle of contextual, dismissible guidance with a direct action and no recurring nagging. Do not create a general guidance engine.
- **Confidence:** high on controller behaviour; low on real trigger usefulness because end-to-end trigger wiring was not fully verified.

### F5 — The isolated sample workspace is safer than a scratchpad, but still adds lifecycle complexity

- **Source evidence:** Source `src/main.js`: `seedOnboardingDemoWorkspace`, `enterOnboardingDemoWorkspace`, `resetOnboardingDemoWorkspace`, `exitOnboardingDemoWorkspace`, `discardOnboardingDemoWorkspace`. The demo uses a separately named IndexedDB database, seeds Biology cards, a task and an exam question, pins starter tools, disables cloud sync while active, and restores the prior database on exit. Source `src/onboarding.js` makes the sample optional and describes its separation from real data.
- **Runtime status:** Implemented in the source shell with explicit recovery on failed entry and separate reset/exit/delete actions. The browser sample-workspace journey is present in the source test tree.
- **Main comparison:** Current main does not include this onboarding-specific sample-workspace flow. Current main's ordinary demo-data import is a different feature and should not be conflated with an isolated, switchable onboarding database.
- **Novelty:** New in this form. Its data-isolation safeguards are meaningful, but the sample is not required to understand or use the tools.
- **Learner/product value:** A safe example can demonstrate how cards, tasks and exam questions relate without risking a learner's actual records.
- **Cost and risks:** Switching databases, preserving account activation, handling sync state, cleaning up a partially seeded database and managing multiple tabs all increase failure surface. The sample can also become stale as schemas and tool workflows change.
- **Recommendation:** **DEFER**. Do not revive as a general scratch workspace or make it part of onboarding. Reconsider only if user observation shows a specific learning problem that cannot be solved with small contextual examples or seeded demo data.
- **Confidence:** high.

### F6 — Tests establish policy and selected browser journeys, not overall UX quality

- **Source evidence:** Source `tests/README.md` enumerates pure policy/model tests, storage tests and browser journeys including `tests/browser/onboarding_sample_workspace.py` and `tests/browser/system_messages.py`. The source also has `tests/onboarding.mjs` and `tests/systemMessages.mjs`. The test README distinguishes zero-dependency policy checks from browser acceptance and notes that the frontend has no production build/lint/typecheck script.
- **Runtime status:** Test files exist and are documented. Pure tests can establish deterministic policy invariants (normalisation, eligibility, suppression, priority and limits); browser journeys can establish the specific interactions they exercise. The existence of a browser test does not establish complete viewport, accessibility or usability acceptance.
- **Main comparison:** Current main's test suite has topic model/evidence and browser coverage (including `tests/topics.mjs` and `tests/e2e_topics_evidence.mjs`), which is more relevant to the current Topics-first product than the source branch's retired onboarding and system-message features.
- **Novelty:** Test volume is not product novelty. PR #24 adds useful policy regression evidence, but does not establish that the onboarding sequence improves first-use completion or that system messages improve task completion/learning.
- **Learner/product value:** Keep tests focused on invariants and real workflows: data isolation, navigation to the right tool, preserving context across handoffs, correct attribution, and recoverable failure.
- **Cost and risks:** A large catalogue of policy tests can create false confidence if the tests mostly validate internal helpers. Browser tests should assert user-visible outcomes and failure paths, not merely successful navigation or seeded state.
- **Recommendation:** **ACCEPT FOR INDEPENDENT REIMPLEMENTATION** the testing standard: pure tests for policy, storage tests for persistence, and browser tests for cross-tool workflows. **REJECT** claims of UX validation without user-facing acceptance evidence.
- **Confidence:** high.

### F7 — UX documentation describes a wider programme than the verified product surface

- **Source evidence:** `docs/product/UX_ONBOARDING_SYSTEM_MESSAGES_AND_LOOPS.md` describes a distinct UX workstream, system-message layer, onboarding, Todo graph/tree concepts and design questions still to resolve. `src/onboarding.js` and `src/systemMessages.js` implement a portion of that programme, but the brief itself contains exploratory questions and explicit non-goals rather than a concise shipped-feature contract.
- **Runtime status:** Documentation plus partial implementation. It is not a reliable feature inventory on its own.
- **Main comparison:** Current main has a Launchpad, sidebar presets, Topics and activity-based maintenance, but no matching onboarding/system-message modules. The source UX brief should not be treated as a description of current main.
- **Novelty:** Some concepts have been implemented or superseded; the document is not evidence that the entire described programme shipped.
- **Learner/product value:** Product documentation is useful when it records observed user friction, decisions and acceptance criteria.
- **Cost and risks:** Long exploratory briefs can preserve rejected directions as if they were still active requirements. This encourages re-litigation of scratch workspaces, persistent guidance and broad task-graph features.
- **Recommendation:** **REJECT** using this brief as an implementation mandate. Extract only verified user needs and owner-approved decisions into the current product documentation.
- **Confidence:** high.

## Missing, misleading or unproven claims

- The onboarding's “How it connects” step is a static mental model with links; it does not itself establish that all four tools share a fully integrated workflow.
- The source shell imports the system-message controller, but this pass did not prove a complete trigger inventory, frequency in real use or measured benefit. Controller tests cannot establish those outcomes.
- The demo's stated safety properties are supported by explicit database switching and sync guards, but browser test existence alone does not prove every crash, multi-tab and account-switch edge case.
- No visual inspection at representative desktop, tablet and narrow-mobile viewports was performed. CSS media queries exist, but visual quality and usability cannot be inferred from them.
- The source test README documents many maintained checks, but the presence of named tests does not mean every one is in the default test runner or runs in CI. Verify actual workflow invocation before treating the list as CI coverage.

## Regressions and unnecessary complexity

- The source shell maintains separate runtime tool definitions and display metadata; the onboarding module also groups and presents tools using the display registry. This creates a drift risk when tool IDs, file names, labels or descriptions change.
- The system-message controller duplicates ordinary toast/action messaging with another DOM root and a larger lifecycle/persistence policy. Without proven triggers, the maintenance cost is not justified.
- The sample workspace adds a second database lifecycle to a client already managing account-scoped databases and cloud sync. Its isolation is careful, but it is not a lightweight onboarding enhancement.
- The onboarding asks users to make choices that the existing Launchpad, catalogue and appearance settings can expose later. This is avoidable first-session friction.

## Cross-lane referrals

- **P1 — Memory / learning evidence:** Verify whether Memory session outcomes are attributed to Topics only when the card-to-topic relationship is explicit, and whether repeated session events are deduplicated.
- **P2 — Topics / curriculum:** Verify task/exam/Memory origin semantics, manual-vs-automatic revision labels, and whether topic maintenance is presented as activity rather than mastery.
- **P3 — Exam Questions / Tracker:** Verify unmarked and partially marked attempts are reflected honestly in Topic history and whether the Tracker-to-Exam handoff preserves question/attempt context.
- **P4 — Scheduler / workload:** Verify Scheduler's handoffs to Tasks, Topics, Memory and Exam Questions preserve the selected subject/topic and return the learner to a meaningful state.
- **P5 — Tasks / commitments:** Verify task completion and recurring commitments update Topic maintenance only when the task is explicitly linked, without duplicate events.

## Questions requiring owner decision

- None required for this lane. The existing preference for contextual guided discovery, sidebar visibility presets and a Launchpad catalogue resolves the main trade-offs. The sample workspace can remain deferred pending evidence of a real onboarding problem.

## Verification limitations

- Inspected the pinned source SHA and current main SHA stated above; the comparison reports divergence, so branch ancestry and aggregate PR size were not used as evidence of product novelty.
- Reviewed the P7 packet, audit README, coordination ledger and shared report template.
- Inspected source onboarding/system-message modules, shell wiring, UX brief and test documentation, plus current main navigation, Topics and relevant tests.
- Did not run the browser suite or manually launch the app. No screenshot or viewport claims are made.
- Did not complete the second-pass red-team review of P1–P6 because their reports were not yet available.
- No product code, tests, workflows, schemas or release configuration were modified.
