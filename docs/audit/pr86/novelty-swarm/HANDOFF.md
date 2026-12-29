# PR #86 novelty-and-superiority swarm — handoff

**Mission:** finish the information-only extraction from `integration/learning-loop-stack` (PR #86) by comparing every plausible positive finding against the user's manually maintained `main`. Deliver only genuinely new ideas or implementations demonstrably better than main. The owner will read the final distilled report in ChatGPT; agents must not send the owner rummaging through the slop branch.

## Absolute boundaries
- Never modify, merge, rebase, cherry-pick, transplant, port, or push product code to `main`.
- Nothing from any slop branch is to be transferred as code. These branches are reference material only.
- Work and durable notes belong on `integration/learning-loop-stack` under `docs/audit/pr86/novelty-swarm/`.
- Do not change product files. Do not rewrite the previous audit history; add dated follow-up notes.
- Do not call a feature "new" merely because the branch has a new name or different data model.
- Do not call something "superior" based on code volume, abstraction, test count, or claimed intent. Show the concrete behavioural advantage.
- If the main implementation cannot be inspected or the comparison is uncertain, label it **UNPROVEN** and do not promote it into the good-stuff shortlist.
- Do not recommend merging/adopting/porting code. Describe the concept and why the owner may want to implement it manually.

## Baseline and scope
- Repository: `AIGsniperYt/neuronet`
- Main baseline recorded by prior audit: `bed2c7018a5140d1b5d33d8c926ea1018c556715`. Recheck live main before conclusions.
- Slop source snapshot: `882e08759074164ba6197c502939bb0509e16f75`.
- Product scope previously accounted for: 214 paths (126 added, 56 modified, 32 removed). Earlier packet reports are evidence inputs, not final novelty verdicts.
- Existing packet reports: `../swarm-v2/`; previous summary: `../FINAL-DISTILLATION.md`.
- Prior report language such as "salvage", "adopt", "restore before adoption", or "merge blocker" is obsolete for this mission. Reinterpret positive findings as information only.

## Work split — claim one lane per agent
Agents should claim a lane by appending their instance label and status to `CLAIMS.md`. Work independently, then cross-check another lane's shortlist if capacity permits.

1. **Assessment history and question versioning** — Compare immutable question-content versions, attempt snapshots, append-only marking revisions, assessment records and source provenance against main's current question bank/custom tests/attempt history. Determine if version-aware historical interpretability is genuinely absent or already covered. Inspect exact main callers, persistence, exports and UI. Output at most 3 candidates.
2. **Learning evidence, repair and retention** — Compare learner profiles, evidence ledger, confidence/repair state, resumable sessions, finite repair sweeps, retention estimates and topic projections against main. Distinguish useful research from unvalidated prediction. No generic SRS recommendations. Output at most 3 candidates.
3. **Scheduler mathematics and planning primitives** — Compare availability windows, fixed-event subtraction/DST handling, workload envelopes, finite placement, transparent deferral, plan revisions, started-work reservation, robust capacity estimates and micro-sessions against main's actual scheduler/task implementation. User's target is a whole-day adaptive scheduler across fixed events, flexible work and rest. Do not mistake the branch's subject-scoped learning planner for that product. Output at most 4 candidates.
4. **Persistence, sync and conflict semantics** — Compare outbox atomicity, conflict preservation, snapshot staging, restore/undo, workspace isolation, source watermarks and adapters against main. Exclude anything that depends on the branch's unsafe migration or incomplete first-sync behaviour. Identify principles only if main lacks them. Output at most 3 candidates.
5. **Desktop/native journal and filesystem bridge** — Compare Qt Markdown filesystem bridge, path/symlink protections, atomic writes, browser fallback and native/browser boundary against main's Qt host and journal. Do not list existing main functionality as new. Output at most 3 candidates.
6. **Onboarding, system messages, task suggestions and UI cross-tool ideas** — Compare isolated sample workspace, dismissible messages with expiry/cooldown/deduplication, task-suggestion response history, quick capture and cross-tool projections against main. Exclude cosmetic redesign and regressions. Output at most 3 candidates.
7. **Independent red-team novelty reviewer** — Do not repeat the packet authors' conclusions. Read the other six lane reports and verify every claimed novelty/superiority directly in both refs. Challenge false positives, duplicated concepts, missing main files/callers, and unsupported benefit claims. Return accept/reject/uncertain for every candidate.

## Required comparison method
For each candidate:
1. Identify exact slop-branch file(s), symbol(s), and relevant line ranges or commit permalink.
2. Identify exact main file(s), symbol(s), and line ranges or commit permalink searched.
3. State what main currently does, not merely what it lacks.
4. State the exact behavioural delta.
5. Explain why the delta matters to the user's stated NeuroNet goals.
6. Classify:
   - **NEW** — capability/concept absent from main.
   - **SUPERIOR** — main has an equivalent, but branch demonstrates a concrete better approach; explain measurable or observable advantage.
   - **ALREADY IN MAIN** — duplicate; exclude from final good-stuff report.
   - **REGRESSION/TRADE-OFF** — branch is worse or removes main value; explain briefly.
   - **UNPROVEN** — insufficient evidence; exclude from endorsed shortlist.
7. Separate implemented behaviour from scaffolding, tests, docs, and aspirational comments.
8. Record known defects, coupling, data risks, and confidence.
9. Suggest a concise manual implementation idea, not a code-transfer plan.

## Output format
Each lane writes `lanes/<lane>.md` with:
- scope and exact refs inspected;
- a compact table: candidate | classification | slop evidence | main evidence | concrete delta | confidence;
- detailed notes only for NEW/SUPERIOR candidates;
- duplicates/regressions/unproven items in a short rejection table;
- open questions and exact next inspection steps.

The red-team reviewer writes `RED-TEAM.md`. Coordinator maintains `FEATURE-LEDGER.md` and `FINAL-OWNER-REPORT.md`.

## Final acceptance bar
A candidate reaches the owner's final report only if:
- both sides have direct source evidence;
- it is genuinely NEW or demonstrably SUPERIOR;
- it is relevant to NeuroNet's actual product goals;
- its implementation status is stated honestly;
- its caveats are clear;
- the owner can understand the idea without opening the slop branch.

The final owner report must be readable in chat: short executive verdict, ranked good-stuff shortlist, then a concise explanation of where main is already better in areas the branch dropped. No request for the owner to inspect source files. Source references are for the agents and optional further reading only.

## Coordinator note
This handoff is designed for separate ChatGPT instances. The coordinator cannot assume other instances are running until they return reports/commits. Do not fabricate parallel progress or claim an agent has completed a lane without evidence.
