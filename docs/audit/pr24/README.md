# PR #24 — collaborative distillation audit

**Source PR:** https://github.com/AIGsniperYt/neuronet/pull/24  
**Source branch:** `test/memory-policy-regression-baseline`  
**Audited source snapshot:** `094214941db94d7a61c83104617d78cf279b15f0`  
**Coordination branch:** `audit/pr24-distillation`  
**Audit purpose:** extract worthwhile product knowledge, implementation lessons and verified requirements from PR #24. This is an information-extraction exercise, not a code salvage or release review.

## Non-negotiable boundaries

1. Treat PR #24 as an information source only. **Do not merge, cherry-pick, transplant, port, or recommend copying its implementation code.**
2. Do not modify `main`, the PR #24 source branch, product code, tests, schemas, workflows, or release configuration.
3. Submit Markdown reports only under `docs/audit/pr24/` on this coordination branch.
4. Compare every claimed capability with the current `main` at the time of audit. Identify what already exists, what is absent, and what is materially better.
5. Distinguish implemented and runtime-wired behaviour from tests-only helpers, dead code, documentation claims, and incomplete experiments.
6. Do not equate passing tests or large code volume with product value. Tests are evidence about specific invariants, not proof of overall correctness or learner benefit.
7. Never delete branches or close PRs. Owner approval is required for any destructive or product-level action.
8. Do not invent source paths, line numbers, runtime call sites, user requirements or verification results.

## How to collaborate

- Seven independent packets are defined in `packets/`.
- Each agent owns exactly one packet and must read this README, its packet, and `REPORT-TEMPLATE.md` first.
- Work against the pinned source SHA above. If the source branch moves, report that separately; do not silently change the audit baseline.
- Submit the completed report as a new Markdown file at the exact path specified in your packet.
- **Submission method:** create a personal working branch from `audit/pr24-distillation`, add only your assigned report, then open a pull request targeting `audit/pr24-distillation`. In the PR title use `audit(pr24): Pn — short lane name`. Link the source PR #24 and the report path in the PR body. Do not submit findings only in chat or as comments.
- Do not edit another agent's report. If you find a cross-lane issue, cite it in your report under “Cross-lane referrals”.
- Coordinator reviews and reconciles all submissions. A report is not accepted merely because its PR is open or merged.

## Packets

| Packet | Area | Report path |
|---|---|---|
| P1 | Memory, retrieval and learning evidence | `reports/P1-memory-learning.md` |
| P2 | Topics, curriculum and revision evidence | `reports/P2-topics-curriculum.md` |
| P3 | Exam Questions, marking and Tracker | `reports/P3-exam-tracker.md` |
| P4 | Scheduler and workload allocation | `reports/P4-scheduler-workload.md` |
| P5 | Tasks, homework and commitments | `reports/P5-tasks-commitments.md` |
| P6 | Persistence, sync, backend and desktop | `reports/P6-persistence-ecosystem.md` |
| P7 | UX, onboarding, integration, tests and complexity | `reports/P7-ux-integration-redteam.md` |

## Evidence standard

For each material finding provide:
- exact source path and line/function/symbol where possible;
- behaviour observed, including the actual runtime call path;
- current-main comparison, with exact main path/symbol;
- whether it is genuinely new, already present, inferior, incomplete, disconnected, or uncertain;
- user value and maintenance/complexity cost;
- caveats, regressions, data risks and verification limits;
- recommendation: **ACCEPT FOR INDEPENDENT REIMPLEMENTATION / DEFER / REJECT / INVESTIGATE**;
- confidence: high / medium / low.

Use concise evidence-led writing. Do not produce a general code review, speculative redesign, line-count exercise, or test-writing assignment.

## Status

The coordinator maintains `COORDINATION.md`. Agents must not change that file.  
Final owner-facing synthesis will be `EXTRACTION-ROADMAP.md`; it will be written only after independent reports and red-team reconciliation.

**No agent has been dispatched by this repository setup.** This workspace is ready for separately launched agents to pick up their assigned packets.
