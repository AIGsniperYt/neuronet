# P7 — UX, onboarding, integration, tests and complexity

**Deliverable:** `docs/audit/pr24/reports/P7-ux-integration-redteam.md`

## Mission
Audit the learner-facing experience and cross-cutting quality of PR #24. Identify where advertised capabilities are actually discoverable and usable, and where the design/implementation is fragmented or overbuilt.

## Primary source paths
- `src/main.js`
- `src/onboarding.js`
- `src/systemMessages.js`
- `tools/memory.html`
- `tools/exam.html`
- `tools/tracker.html`
- `tools/error-log.html`
- `tools/scheduler.html`
- `tools/tasks.html`
- `index.html`
- Product UX docs under `docs/product/`
- `tests/README.md`, browser journeys, policy tests and workflow definitions.

## Questions
1. What are the actual first-use and repeat-use flows? Are features discoverable without persistent nagging?
2. How do tools hand off context and data? Identify duplicated controls, broken loops and disconnected capabilities.
3. Is the interface consistent with the owner's preference for small, useful, explainable surfaces rather than dashboard bloat?
4. Which features are only implied by documentation/tests and not surfaced to learners?
5. What do tests actually prove? Separate pure-policy assertions, browser journeys, storage tests, smoke tests and unverified manual acceptance.
6. Identify duplication, abstraction layers, maintenance hotspots and overengineering with concrete evidence.
7. Check for contradictions between PR description, docs, tests and live call paths.
8. Conduct a red-team sweep across the other six lanes after their reports exist: challenge unsupported claims, hidden dependencies, misleading labels and missing failure cases.

## Explicit cautions
- Do not recommend adding a persistent guidance engine; contextual discovery has already been preferred.
- Do not recommend a scratch workspace as-is; owner preferred guided discovery, sidebar presets and Launchpad catalogue.
- Do not judge code quality by file length alone.
- Do not make visual claims without actual UI inspection at relevant viewport sizes.

Use the common report template. Mark any second-pass red-team findings separately.
