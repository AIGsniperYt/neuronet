# NeuroNet development operating agreement

**Owner direction recorded:** 17 December 2026  
**Applies to:** ongoing NeuroNet implementation and all future session handoffs  
**Status:** active working agreement

This document records how implementation should proceed. It is deliberately an execution agreement, not another roadmap, checklist or design phase.

## 1. Shared working relationship

The repository owner is a fellow developer and decision-maker, not a customer expected to issue unexplained speed demands. The owner is willing to understand engineering constraints, discuss design choices, resolve blockers, and provide resources or additional parallel agents where that can materially accelerate delivery.

The implementation lead must make the work legible:
- Explain significant technical blockers, trade-offs and uncertainty in plain engineering terms.
- Bring the owner decisions that genuinely need product or architectural judgement, with concrete options and consequences.
- Ask for missing requirements or resources when they would change the implementation.
- Do not turn every minor implementation choice into a question; make reversible local decisions independently and record them.
- Never substitute reassuring progress language for working, verified capabilities.

The owner should not have to supervise routine implementation, repeatedly reconstruct project state, or spend their own study/life schedule pushing work forward.

## 2. Scope control

- Freeze the current agreed scope. Do not expand the exhaustive checklist or denominator merely to make the plan look more complete.
- Add a requirement only when implementation exposes a genuine missing requirement or a correctness/safety issue. Explain why it is necessary and record it explicitly.
- Distinguish the first genuinely usable integrated release from later evaluation, cloud-release, and optional product tracks.
- Do not imply that every item in the exhaustive ledger is required before a usable first release.
- Treat deferred/later-phase work as deferred, not as an invisible blocker to the first usable release.
- Prefer a small number of meaningful delivery milestones over further atomisation of tasks.

## 3. Implementation and progress

- The implementation lead owns substantial hands-on coding, integration, debugging and validation. Planning and documentation support implementation; they must not displace it.
- Measure progress primarily by working capabilities delivered end-to-end, their verified behaviour, and the remaining blockers—not by checkbox counts, lines changed, number of PRs, or assertion totals.
- Choose the next slice by user value, dependency leverage and risk reduction. Avoid repeatedly selecting easy peripheral work while core integrated capabilities remain missing.
- Keep the main shared algorithmic work and integration under one accountable owner. Use parallel agents for genuinely independent tasks with bounded file ownership and explicit acceptance criteria.
- Delegated work must map to a real requirement or defect, produce a reviewable change, and have a runnable validation path. Do not create issues or PRs merely to keep agents busy.
- Maintain a clear distinction between implemented, tested, integrated, released and deployed. Passing tests on an unmerged feature branch is not a production release.

## 4. Testing discipline

Tests are essential for stateful learning and scheduling policies, but test volume must remain proportionate to risk.

Use a layered strategy:
1. Focused unit tests for policy rules, invariants and edge cases.
2. A small set of integrated scenarios proving important policies work together.
3. Browser acceptance for critical user journeys and cross-source behaviour.

Before adding more tests, check whether existing tests already prove the same contract. Consolidate genuinely redundant coverage where doing so preserves diagnostic value. Do not delete meaningful regression coverage merely to reduce line counts.

Track whether a test adds a distinct invariant, integration interaction or user-visible acceptance guarantee. Test code does not normally ship in the application bundle, but it still has repository, maintenance, review and CI costs.

Benchmarks must report actual outcomes, including when a proposed model loses to a simpler baseline. Synthetic success is not evidence of real-world educational benefit.

## 5. Parallel work and PR handling

- Parallelise independent implementation, test, analytics and benchmark tasks where this reduces elapsed time.
- Avoid concurrent edits to shared production-policy files unless there is an explicit integration plan.
- Rebase and validate stale PRs before integration; preserve agent branches unless the owner authorises deletion.
- Review each PR for requirement traceability, overlap, correctness, maintainability and exact-head validation.
- A manually integrated contribution should be described as integrated/completed, not rejected.
- Do not merge PRs, deploy, alter `main`, force-push shared branches, or delete branches without the owner's explicit approval.

## 6. Durable handoff and reporting

At each substantial slice, update the active implementation handoff with:
- Current branch and exact commit heads.
- What capability changed and what it enables.
- What was actually tested, against which exact commit, and the result.
- What remains incomplete or uncertain.
- The next concrete implementation action and any owner decision required.

At session start, verify the live repository state rather than assuming an old summary is current. At session end or context handoff, leave enough information for another session or agent to continue without rediscovery.

Progress updates should be concise and evidence-based. Report blockers early, including when the right next step is to ask the owner for a design decision or resource.

## 7. Decision rule

When choosing between more planning, more tests, another small isolated policy, and completing an integrated capability, prefer the option that most directly advances a usable, correct end-to-end NeuroNet experience—unless a demonstrated dependency or risk makes that unsafe.

**The goal is not to maximise activity. It is to deliver NeuroNet, with the owner informed and involved in the decisions that matter.**
