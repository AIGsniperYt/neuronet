# Deferred adaptive-learning research

## Decision

The adaptive learner-profile and per-attempt evidence implementation is research work, not a production feature to keep growing inside Memory. It is deferred until the foundational NeuroNet workflow is complete and the learning model can be designed across the whole app.

Do not treat the current Memory scheduling coefficients as a validated personalised model. They are provisional. Revisit them as a deliberate algorithm-design stage, with written equations, assumptions, hand-worked scenarios, baseline comparisons and a clear account of how evidence from each tool contributes.

## What this cleanup changes

- Memory reviews update the canonical card, quote or analysis record only.
- Review scheduling no longer loads or updates a persisted learner profile.
- The experimental `learnerProfiles` and `learningEvidence` IndexedDB stores are removed on database upgrade, along with their queued sync writes.
- The experimental collections are removed from cloud-sync accounting and JSON backup/import.
- The current sync Worker accepts only the canonical study collections (`nodes`, `quotes`, `cues`, `cards`, `heaps`, `decks`, `subjects`, `tasks`, `commitments`, `topics`); it does not accept learner profiles or learning evidence. The old frontend allowlist therefore did not provide working cloud persistence for these records.
- The export schema advances to version 15; IndexedDB advances to version 24.
- Memory uses fixed baseline phase thresholds and coefficients. This is a temporary deterministic baseline, not a claim that the current S/D/U policy is final or scientifically calibrated.

The existing S/D/U and phase-based review logic is intentionally left in place for this bounded cleanup. It still needs a separate algorithm review before being treated as a long-term NeuroNet learning policy.

## Preserved source

The exact pre-cleanup production snapshot is preserved at:

- Branch: `archive/adaptive-learning-research-5973534`
- Commit: `597353431c9a22ecb5f60cff3302ade7e66f560e`

The original evidence/profile work is also preserved in the historical PR source:

- PR: [#16 — record learning evidence and account-scoped learner profile](https://github.com/AIGsniperYt/neuronet/pull/16)
- Preserved branch: `archive/learning-evidence-ledger-pr16`
- Preserved commit: `2852d1033008809a3197aa893595349e1ee1f504`

PR #16 is useful implementation history for atomic attempt persistence, idempotency, profile projection and account scoping. It is not, by itself, a complete specification of the eventual NeuroNet learning algorithm.

## Conditions for revisiting

Only revisit this work after the foundational tools and their shared data model are stable. The future design must:

1. Start from the user's actual learning loop and the app's shared topic/content model, not from a standalone Memory profile.
2. Specify what each observation means, its provenance, confidence and limitations.
3. Define how Memory reviews, Exam Question attempts, Topic revision and other learning activity contribute without double-counting or inventing mastery.
4. Compare the proposed policy against simple baselines using realistic hand-worked scenarios before implementation.
5. Make the resulting recommendations explainable in plain language and inspectable by the user.
6. Add evidence storage only when a concrete product or research question requires it.

Until then, keep Memory useful for capturing content, recording revisions and presenting existing study material. Do not reintroduce a learner profile, adaptive parameter updater or evidence ledger as a generic feature.
