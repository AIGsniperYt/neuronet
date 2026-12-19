# Historical design: typed Learning Target prerequisites (retired)

> **Status: superseded and retired on 19 December 2026 by the Topic-first correction in frontend integration PR #76.**
>
> This file is retained only as a historical record of an earlier design experiment. It is **not** a description of current NeuroNet functionality or an implementation instruction.

## Current architecture

Canonical Topics are the curricular structure. Memory and Exam Questions associate directly with Topics, and Scheduler uses those Topic relationships for coverage and revisit planning.

The standalone Learning Target model, prerequisite records, prerequisite policies and Learning Targets screen were removed from the current integration candidate. The retired collections `learningTargets`, `learningTargetLinks` and `learningTargetPrerequisites` are not part of the current frontend sync contract or backend Worker allowlist.

There is no current learner-facing prerequisite editor or independent prerequisite gate in Scheduler. A generic Topic association, shared subject or Mindmap relationship must not be interpreted as a prerequisite.

## What this historical experiment explored

The earlier model represented a prerequisite as a directed, explicitly confirmed dependency from one Learning Target to another. It considered:

- same-subject endpoints with stable IDs;
- an explicitly chosen evidence dimension and minimum learning phase;
- advisory versus learner-confirmed blocking relationships;
- unknown evidence remaining unknown;
- cycle rejection and preservation of archived history;
- a readiness explanation tied to source-native evidence.

That experiment is no longer active product architecture. Its implementation, persistence, tests and sync contract were removed during the Topic-first integration.

## Future changes

Do not restore the old Learning Target stores, APIs, UI, sync collections or gates from this document. Any future request for prerequisite behaviour must be designed explicitly against the current Topic model and approved as a separate product decision. Direct Topic associations must remain ordinary curricular associations unless a distinct prerequisite relationship is deliberately designed and confirmed.
