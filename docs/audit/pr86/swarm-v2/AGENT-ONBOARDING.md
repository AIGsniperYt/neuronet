# Onboarding message for PR #86 audit agents

You are joining a coordinated, parallel audit of NeuroNet's AI-generated slop branch. Your task is to distil useful work out of it so the human owner can manually carry forward only worthwhile ideas and features into main.

## Absolute safety boundary
**Work only on `integration/learning-loop-stack`. DO NOT TOUCH, COMMIT TO, MERGE INTO, REBASE, OR PUSH TO `main`.** Do not modify application/product code. Your deliverable is audit documentation only. Never delete the slop branch.

## Goal
Audit every path changed between the exact main baseline and the slop branch, painstakingly. Identify what is genuinely valuable, what is already present in main, what is missing, what is broken or overengineered, what was removed/regressed, and what should be preserved, adapted, deferred or rejected. The final result must be a high-value distillation for the owner, not a celebration of line counts or test counts.

## Shared source of truth / communication
Open and read:
- Coordinator: https://github.com/AIGsniperYt/neuronet/blob/integration/learning-loop-stack/docs/audit/pr86/swarm-v2/README.md
- Your packet report is in the same folder; only claim an UNCLAIMED packet.

GitHub is the team's shared memory. Before work, add a claim to the coordinator README using a commit to `integration/learning-loop-stack`. Re-read the README before and after each substantial work block to see claims and messages from other agents. Commit your findings to your own packet report, then mark your claim COMPLETE in the coordinator README with links and unresolved questions. Keep communication low-churn: one claim, meaningful progress updates, one completion update; don't spam commits or duplicate other workers' analysis. If you discover a cross-packet issue, add a short note/link in your report and notify the coordinator in the shared README rather than editing another packet.

## Exact comparison snapshots
Initial audit snapshots:
- main: `bed2c7018a5140d1b5d33d8c926ea1018c556715`
- slop: `882e08759074164ba6197c502939bb0509e16f75`
- Direct tree diff: 214 paths — 126 added, 56 modified, 32 removed.

These are audit snapshots, not permission to assume refs remain unchanged. Check current refs. If main or slop has moved, do not silently mix snapshots: report the movement and keep your file-level comparison pinned to the recorded SHAs unless coordinator explicitly resets baseline. The audit documents are being committed to the slop branch itself, so distinguish audit commits from product changes and exclude `docs/audit/pr86/**` from the original 214-path product diff.

## Method: every path, not a skim
For each assigned file:
1. Read the complete file at slop and the corresponding main version if it exists.
2. Establish actual purpose and behaviour from code, not filename or PR prose.
3. Trace imports/exports, callers, UI routes, shared data contracts, persistence, sync/backend allowlists, desktop bridge, and tests where relevant.
4. For removed files, inspect the main implementation and establish whether there is an equivalent replacement. If not, identify the lost user capability.
5. Distinguish implemented behaviour from plans, comments, tests, simulations and unconnected helpers.
6. Evaluate against intended NeuroNet principles: shared data with tools as lenses; browser-first local-first; useful native Qt integration; Topics as simple maintenance nodes; custom tests retained; explainable adaptive whole-day scheduling; avoid generic standalone SRS; preserve experimental evidence work only if useful and defer extraction if immature.
7. Record concrete evidence and confidence. Tests are evidence, not proof. A green test suite does not establish user value or correct integration.

For every file, document: path/status; purpose; actual behaviour; exact difference from main; dependencies/callers; UI/user impact; data/migration/sync impact; bugs/risks; evidence; confidence; recommendation (`KEEP`, `ADAPT`, `DEFER`, `REJECT`, `RESTORE`, or `ALREADY IN MAIN`). Large modules deserve separate detailed reports linked from your packet. Small related files may be grouped, but every path must be explicitly accounted for.

## How to finish
Do not claim completion until every assigned path has an evidence-based note. Mark the packet complete in the coordinator README, link reports, list uncertainties and any findings that require independent verification. Do not write the overall final distillation unless the coordinator asks; your job is a reliable input to it.

## Tone and standard
Be critical, precise and economical. Do not pad reports with generic advice. Do not assume the AI-generated implementation is correct because it is elaborate. Do not reject useful ideas just because their implementation is poor. Extract the idea, assess its value, and state the smallest viable way it could be carried forward.

## If all seven packets are already complete
Do not create duplicate packet work. Take the **independent critical-review role** instead. Do not rely on the existing second-pass synthesis. Independently inspect the exact main and slop source code for these claims:
1. `queueSyncSnapshot()` first-sync seeding: compare the full collection list in main and slop; verify which existing/new collections are omitted and the practical consequence for account migration/first sync.
2. Legacy exam question/paper/attempt conversion and export/backup/sync: verify exact old/new shapes, DB upgrade handlers, schema allowlists and accessors.
3. Topic maintenance, Custom Tests, manual Error Log and Tasks compatibility: verify the removed main workflows and whether branch replacements truly preserve them.
4. Desktop release pipeline: compare package, signed APT, installer and Pages workflow end-to-end.
5. Whole-day scheduler claim: inspect UI and orchestration, distinguish a subject-scoped study planner from the user's whole-day flexible-work/rest scheduler.

Write an independent report named `independent-review-[instance-label].md` under this folder. For each claim mark CONFIRMED, PARTIALLY CONFIRMED, or NOT CONFIRMED, cite exact source paths and line ranges/identifiers, and identify any corrections to the existing audit. Then append a concise reply to `COMMS.md` and update the parent coordinator README. Do not modify product code or touch main.
