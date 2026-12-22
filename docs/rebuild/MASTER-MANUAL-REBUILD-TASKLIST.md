# NeuroNet rebuild — working checklist

**This is the only page to follow.** You do not need to read the supporting audit documents before starting. Open them only when a task below needs source detail.

**First understand the product:** [NeuroNet product map and UI starting point](../product/NEURONET-PRODUCT-MAP-AND-UI-STARTING-POINT.md). It shows the tools, their screens, responsibilities and integrations. Start there; use this checklist for implementation order.

## The rules

- Work in the existing app; do not begin with a wholesale rewrite.
- One small, understandable change at a time. Review it before starting the next.
- Every change must preserve existing useful behaviour and user data.
- Prefer removing duplication and unnecessary layers over adding new infrastructure.
- A working app capability counts as progress. Documentation, tests and architecture alone do not.
- Do not expand scope without an actual user need. If uncertain, leave it out.
- Keep the current branches frozen; do not merge PR #24 or #88 wholesale.
- No production changes are authorised by this documentation PR.

## The sequence

### 1. Establish a safe starting point
- [ ] Choose the actual app snapshot to rebuild from.
- [ ] Make and verify a backup/export of existing user data.
- [ ] Identify the first tool to simplify and trace only the code/data paths that tool uses.

**Done when:** there is a known-good starting point, recoverable data, and one bounded first change.

### 2. Simplify the existing tools
Do these one at a time. Do not redesign everything together.

- [ ] App shell and shared database access.
- [ ] Memory: one clear review → grade → save-evidence workflow.
- [ ] Exam Questions: capture → attempt → mark → history.
- [ ] Topics: one canonical Topic identity linked to learning sources.
- [ ] Tasks and recurring commitments.
- [ ] Tracker and Error Log.
- [ ] Decide which remaining tools stay, shrink or are deferred.

For each tool: trace its real workflow, remove only proven duplication/dead complexity, preserve its records and links, then use it in the app. Do not write another inventory unless a concrete unknown blocks the change.

### 3. Build the Scheduler only after its inputs are stable
- [ ] Define the smallest shared time model: fixed events, protected rest/meals, movable free time, work, breaks and genuinely unallocated time.
- [ ] Give every interval one owner. No overlaps, double-counting or treating unknown time as free.
- [ ] Convert Memory, Exam Questions and Tasks into finite actions through their own source interfaces. Do not copy their records into Scheduler-owned models.
- [ ] Build the first allocator for one real day: a few work items, fixed commitments, meals and breaks.
- [ ] Check the actual plan is sensible and editable before adding more cases.

### 4. Extend it in useful increments
- [ ] Add learning retrieval, application, correction and bounded repair/retest.
- [ ] Add homework, tasks and recurring commitments to the same allocator.
- [ ] Extend from one day to a rolling seven-day plan; keep later weeks lower precision.
- [ ] Handle overrun, early finish, cancellation, overload and repeated deferral.
- [ ] Adapt estimates and review intervals only from evidence; keep uncertainty visible.
- [ ] Explain each recommendation in plain language. Do not hide decisions behind a universal score.

### 5. Integrate and retire carefully
- [ ] Connect Tracker and Error Log as consumers of canonical records.
- [ ] Keep Journal, Analysis, Mindmap, Timer and Sync optional; integrate only where there is a real workflow.
- [ ] Verify migration and historical records before removing old paths.
- [ ] Retire obsolete code only after the replacement works with real data.

### 6. Release when it works
- [ ] Use the app through ordinary days and disrupted days.
- [ ] Confirm data survives reload and linked tools show the right records.
- [ ] Confirm rest/free time is not silently consumed and infeasible plans show their shortfall.
- [ ] Fix actual failures; do not manufacture test suites or checklists to create a sense of progress.

## Scheduler decisions that must not be lost

- The Scheduler is a whole-life allocator, not just a revision queue.
- The user's rough daily envelope is about four hours **elapsed for the complete work-and-rest programme**, not four active work hours plus breaks. It is adjustable, not a universal quota.
- Fixed commitments and protected rest stay protected. Movable free time moves only within its bounds and permissions.
- Work includes learning, homework, exam practice, marking, projects, chores and other user-endorsed activities. Inbox reminders are not automatically work.
- Unknown effort or availability stays unknown. Do not invent capacity or shrink estimates to force a fit.
- Use finite work units and meaningful smaller sessions. Do not fill every minute or automatically add work after an early finish.
- A failed retrieval can create bounded repair and retest. Repair success resolves that immediate issue; it does not prove durable mastery.
- Preserve source-specific evidence: Memory grades, exam marks, self-reported revision and learner confidence are not interchangeable.
- Replan from what actually happened. Protect fixed events/rest, use genuine slack first, expose shortfalls and avoid needless reshuffling.
- No arbitrary universal weighted score. Reject invalid plans, compare meaningful trade-offs and explain the reason.

## Preserve useful existing behaviour

Keep the *behaviour and evidence*, not the old architecture: Memory attempt identity/outcomes; exact question version per attempt; append-only mark corrections; canonical Topic links and historical snapshots; task/commitment lifecycle; confirmed effort distinct from interrupted timers; read-only analytics; finite mixed practice; bounded repair; carried obligations; source staleness/watermarks; explicit session lifecycle; and timezone/DST correctness.

Do not revive retired Learning Targets, assume PR #88 policy files are live, transplant disconnected frameworks, or keep the complex retention predictor without evidence it beats simple baselines.

## Supporting references — consult only when needed

- [Product map and UI starting point](../product/NEURONET-PRODUCT-MAP-AND-UI-STARTING-POINT.md): tool purpose, screen layouts, data ownership and ecosystem flows.
- [Existing app tools and data-flow audit](../product/EXISTING-APP-TOOLS-AND-DATA-FLOW-AUDIT.md): source-traced current implementation and persistence.
- [Requirements and ecosystem baseline](../scheduler-redesign/14-user-requirements-and-ecosystem-baseline.md): fuller rationale and edge-case requirements.
- [Scheduler algorithm map](../scheduler-algorithm-map.md): historical source trace of the existing Scheduler, not a design to copy.
- [Release 86 audit](../release-86-audit.md): historical file inventory, only for targeted lookups.
- [PR #24](https://github.com/AIGsniperYt/neuronet/pull/24) and [PR #88](https://github.com/AIGsniperYt/neuronet/pull/88): frozen branches; neither is a wholesale implementation base.

**Definition of progress:** a smaller, understandable app that works in real use and preserves its data. A document, passing test, isolated policy or green CI run is not a delivered feature.
