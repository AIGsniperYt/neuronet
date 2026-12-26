# NeuroNet rebuild — working checklist

**Start with the product, not the engineering notes:**
1. [Product map and UI starting point](../product/NEURONET-PRODUCT-MAP-AND-UI-STARTING-POINT.md) — what tools exist, what their screens do and how they connect.
2. [Future changelog — to be done](../product/FUTURE-CHANGELOG-TO-BE-DONE.md) — the useful capabilities NeuroNet is meant to deliver, in release-note form.
3. Use this checklist for the implementation sequence. Supporting audits are lookup references, not prerequisite reading.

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

### 2. Simplify source tools, one at a time
- [ ] App shell and navigation.
- [ ] Memory: review → grade → save evidence.
- [ ] Exam Questions: capture → attempt → mark → history.
- [ ] Topics: one canonical subject/Topic index linked to learning sources.
- [ ] Tasks and recurring commitments.
- [ ] Tracker and Error Log as consumers of canonical records.
- [ ] Decide which specialist tools remain optional.

For each: trace only the workflow being changed, preserve useful behaviour and data, simplify it, then use it in the app. Do not create another inventory unless a concrete unknown blocks the work.

### 3. Build the whole-life Scheduler
- [ ] One timeline for fixed events, protected rest/meals, work, breaks, movable free time and unallocated time.
- [ ] One owner per interval; no overlaps, double-counting or treating unknown time as free.
- [ ] Allocate finite actions from Memory, Exam Questions and Tasks through their source interfaces.
- [ ] Start with one real day; verify that the plan is sensible and editable.
- [ ] Extend to a rolling seven-day plan, then add disruption handling and cautious adaptation.

### 4. Integrate, verify and release
- [ ] Connect optional tools only where a real workflow benefits.
- [ ] Verify migration, historical records, backup and restore before retiring old paths.
- [ ] Use the app through ordinary and disrupted days; fix observed failures.
- [ ] Confirm the user can understand why work was placed, moved or left unallocated.

## Scheduler decisions that must not be lost

- Whole-life allocation, not just revision sessions.
- The rough daily envelope is about four hours **elapsed for the complete work-and-rest programme**, not four active work hours plus breaks; it is adjustable.
- Fixed commitments and protected rest stay protected. Movable free time moves only within its bounds and permissions.
- Work includes learning, homework, exam practice, marking, projects, chores and other user-endorsed activities. Inbox reminders are not automatically work.
- Unknown effort or availability stays unknown. Do not invent capacity or shrink estimates to force a fit.
- Use finite meaningful sessions. Do not fill every minute or automatically add work after an early finish.
- Failed retrieval may trigger bounded repair/retest; immediate repair success is not proof of durable mastery.
- Memory grades, exam marks, self-reported revision and learner confidence remain distinct evidence.
- Replan from reality, protect fixed events/rest, use genuine slack first, expose shortfalls and avoid needless reshuffling.
- No arbitrary universal weighted score; explain important decisions in ordinary language.

## Preserve useful existing behaviour

Keep behaviour and evidence, not old architecture: Memory attempt identity/outcomes; exact question version per attempt; append-only mark corrections; canonical Topic links and historical snapshots; task/commitment lifecycle; confirmed effort distinct from interrupted timers; read-only analytics; finite mixed practice; bounded repair; carried obligations; source staleness/watermarks; explicit session lifecycle; timezone/DST correctness.

Do not revive retired Learning Targets, assume PR #88 policy files are live, transplant disconnected frameworks, or keep the complex retention predictor without evidence it beats simpler baselines.

**Definition of progress:** a smaller, understandable app that works in real use and preserves its data. A document, passing test, isolated policy or green CI run is not a delivered feature.
