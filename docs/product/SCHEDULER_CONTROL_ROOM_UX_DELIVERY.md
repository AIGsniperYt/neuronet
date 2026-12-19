# Scheduler control-room UX overhaul

Status: merged into `integration/learning-loop-stack` as PR #80 (merge commit `a8334e4103cfa4685930f0538236c77bb3e40098`). Exact-head frontend/browser and Qt checks passed on the reviewed PR head.

## Author intent

The Scheduler should relieve learners of routine planning decisions. Its normal screen should make current learning priorities and resumable work easy to find. Detailed planning controls remain available for deliberate, precise overrides; they are not prerequisites for seeing Topic recommendations.

The system should be proactive and educationally purposeful: recommend worthwhile work, encourage meaningful progress and make the next session easy to start. Supportive UX must not turn into passive UX, and simplifying the interface must never remove specialist capability or conceal real constraints.

## Included in this delivery

- Promotes the existing cross-subject Topic revisit recommendations and saved sessions to the landing view.
- Surfaces the existing decision-history export from the planning form.
- Moves daily readiness to a lightweight landing-view control.
- Places focused Memory/Exam Question session construction in a named, initially collapsed disclosure.
- Keeps saved-plan freshness notices and their explicit refresh action visible in the overview, even while focused planning controls are collapsed.
- Replaces manually typed Topic IDs with searchable checkboxes labelled by canonical active Topic names. There is no unmapped-ID fallback or arbitrary Topic-ID override; question practice filters only use valid Topics belonging to the selected subject.
- Replaces free-typed specification references with searchable values populated from the selected subject's actual question records; exact comma-separated entry remains available.
- Replaces free-typed paper ID with a selector populated from existing paper metadata while retaining an exact custom-ID override.
- Moves availability and assessment administration into separate contextual disclosures without removing their exact controls.
- Makes the device time zone the visible default while retaining the full IANA override and DST handling.
- Keeps planner policies, session lifecycle, persisted records, audit-export logic and underlying exact IDs/contracts intact.
- Corrects the overview's Topic recommendation rendering so recommendations remain visible without a selected subject.
- Consolidates the bounded contextual system-guidance surface, workspace-scoped dismissal/cooldown controls, and the first evidence-based Scheduler Topic prompt into this same UX PR.
- Adds the first reusable, read-only explanation adapter and structured factor/effect/contribution table for existing Scheduler priority reasons; the exact numerical input snapshot remains available for specialist inspection.

## Deliberate boundary

This is a first UX/control-room delivery. It does **not** claim to implement global mixed Memory/Exam Question allocation, a new adaptive policy, a claimable global session pool, daily/weekly participation quotas, learned study-time preferences, or background replanning of subject-specific session sets. Those remain learning-system workstream responsibilities.

The next intended student experience is a pool of finite, system-prepared and claimable learning sessions. The learner should be able to work in one concentrated sprint or spread sessions throughout the day, while NeuroNet manages session contents, quota pacing and recommended timing. Daily pacing and a weekly participation target should count meaningful completed sessions, not minutes or logins. Unset time preferences must not become hidden restrictions; only explicit constraints should cap or block planning. The detailed contract is in [SCHEDULER_SESSION_QUOTA_AND_DECISION_MODEL.md](SCHEDULER_SESSION_QUOTA_AND_DECISION_MODEL.md).

The current code carries per-item reason labels, priority contributions and detailed decision inputs. This PR adds an initial read-only table that translates the existing reasons into a human-readable factor/effect/contribution view, while retaining the raw numerical snapshot. A complete decision inspector still needs to expose the full policy weights, thresholds, provenance and uncertainty in a structured developer/research view. It must consume the engine's actual decision records rather than duplicate policy logic or invent explanations.

## Acceptance

- First open presents Topic recommendations, saved sessions and decision export before detailed configuration.
- Focused planning, availability and assessment controls remain one disclosure click away.
- Only canonical Topic IDs belonging to the selected subject can be selected; specification references and paper IDs remain the values passed to the existing planning scope filter.
- Historical export and existing session lifecycle behaviour are unchanged.
- Existing browser tests continue exercising planning, revision, availability, assessment and session paths through the disclosed controls.
- Exact-head frontend/browser and Qt packaging checks pass for the implementation commit.

## Integration boundary

This is the single UX branch, consolidated with the former contextual-guidance branch. It was rebased onto `integration/learning-loop-stack` after Topic-first PR #78 merged; it contains no missing base commits and does not restore the retired Learning Target architecture. It was merged into `integration/learning-loop-stack` as PR #80; it has not been merged into `main` or deployed. The session-quota and adaptive-timing model is a documented product contract for coordinated engine work, not a claim of implementation in this UX PR.
