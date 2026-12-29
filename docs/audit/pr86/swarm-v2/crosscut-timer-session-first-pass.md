# Cross-cutting audit: timer, session allocation and tracker UI

**Audit status:** partial packet work. This report fully traces the timer cluster and first-pass inspects two new session policies plus tracker analytics integration. It does not complete the 28-path cross-cutting packet.

## 1. Timer cluster — confirmed regression against main

Files compared at main and `integration/learning-loop-stack`:
- `src/timerEngine.js` (26,675 chars main; 23,454 branch)
- `src/timerDock.js` (18,871 main; 18,376 branch)
- `src/tools/timerTool.js` (13,626 main; 13,183 branch)
- `tools/timer.html` (main and branch)

### Main behaviour
Main's timer state supports a normalized `linkedTask` association (kind task/commitment, ID and display title), preserves it through state configuration and hydration, and exposes it in both the floating dock and full Timer tool. Both views render the linked title and provide an Unlink action. The HTML contains the corresponding linked-task UI.

Main's timer engine also supports an optional `onFocusLog` callback. When configured, completed linked focus/countdown sessions can be credited to the linked task/commitment; the engine builds a dated timer-origin entry and clears the link after credit. The store's callback is optional, and the observed `src/main.js` construction uses `createTimerStore({ storage: window.localStorage })` without passing `onFocusLog`. Therefore the automatic task-credit path is not demonstrated as wired in the shell's current construction; do not claim that working task credit is lost without further caller tracing. The linked-task state and UI themselves are unquestionably present in main.

### Branch behaviour
The branch removes `normalizeLinkedTask`, `linkedTask` from timer state creation/configuration/hydration, the link-related store methods, the linked title/unlink elements in both timer views, and the linked markup from `tools/timer.html`. This is not a mere visual redesign: it removes the timer's explicit task/commitment association contract.

The branch does add an `autoStart` timer setting (default false), UI control in the dock, and automatic start of the next Pomodoro phase after a focus phase finishes. The default remains deliberate/manual; auto-start is opt-in. This is a reasonable convenience, but should not justify dropping linked-task context.

### Recommendation
**RESTORE / ADAPT:** retain branch's optional auto-start, but preserve main's linked-task state and UI. Before restoring automatic task-credit behaviour, wire the callback explicitly and make its semantics honest: distinguish completed planned duration from actual elapsed duration, define what happens on early manual finish, and ensure the event is recorded once across reload/recovery. Existing main's `logLinkedFocus` derives start time as finish time minus full configured duration, which may over-credit early finishes; this deserves correction rather than blind restoration.

**Confidence:** high for removal of linked-task state/UI; medium for practical impact of task-credit removal because the shell construction observed in main does not supply `onFocusLog`.

## 2. New micro-session allocation policy — promising but not a scheduler replacement

File: `src/tools/microSessionPolicy.js` (added; 12,258 chars).

It exports `resolveDailyStudyBudget` and `buildMicroSessionPlan`. The capacity estimator accepts self-reported availability and historical productive-study samples; after at least four samples by default, it uses median and median absolute deviation to temper an optional stretch uplift. Reported availability is a hard ceiling. The allocator deduplicates candidates by ID, requires positive estimated durations, prioritises essential/future-obligation candidates before numeric priority, packs items into target-sized sessions, supports item-count/continuous-study/recovery-break controls, and records deferred items rather than silently dropping them.

This has useful ingredients for the product's scheduler: robust capacity estimation, an explicit availability ceiling, deterministic tie-breaks, a distinct essential tier, small work sessions and transparent deferral records.

Limitations visible in the implementation:
- It allocates an ordered list into sequential session buckets; it does not itself place sessions around fixed calendar commitments, movable rests, school lessons, deadlines or arbitrary availability windows.
- It is a learning-session allocator, not a whole-day scheduler. Its scope should remain a component of a larger allocator.
- The essential tier is a priority ordering, not an unconditional guarantee: if an essential candidate does not fit the remaining daily budget, it is deferred. The comment calls this an allocation guarantee, but the actual algorithm can defer it. This is a terminology/contract mismatch requiring a scenario test and explicit policy decision.
- Capacity history and self-reported availability need source/quality definitions. A median of productive study samples is a useful anchor but does not prove tomorrow's capacity.

### Recommendation
**KEEP / ADAPT:** salvage the robust capacity estimator and explicit micro-session/deferred-item representation as candidate scheduler components. Do not mistake this for the user's whole-day scheduler. Clarify whether essential means absolute obligation or high-priority tier; code currently implements the latter.

**Confidence:** high for described algorithm; no runtime integration claim made here.

## 3. New session progress policy — useful state distinction, narrow scope

File: `src/tools/sessionProgressPolicy.js` (added; 1,169 chars).

It computes first-pass pending count from heap items, surprise cards and current card using a caller-provided queue key and graded-key set. It separately reports first-pass completion, queue-entry exhaustion and whether the current card is pending. This avoids conflating “no queue entries remain” with “the current card has been graded” or “first pass is complete”.

Potential caveat: `queuedEntryCount` is raw heap length plus surprise-card length, while `firstPassRemainingCount` deduplicates by queue key. These are different metrics and the UI must label them distinctly. Also `currentCardPending` depends on `currentCard.review.required && !currentCard.review.graded`, while pending-key accounting depends on the supplied `getCardQueueKey`/gradedKeys; callers must keep these definitions aligned.

### Recommendation
**KEEP** if used to make session completion honest and prevent premature completion; avoid exposing raw queue entries as unique remaining learning items.

**Confidence:** high for pure function semantics; caller integration still to inspect.

## 4. Tracker analytics integration — useful extension, needs product-level reconciliation

File: `src/tools/trackerTool.js` (modified; 130,426 chars main; 129,843 branch).

The branch removes the previous generic tracker-progress panel wired through `trackerProgressModel.js` and replaces that portion with exam-question-specific analytics via `buildExamQuestionTrackerAnalytics`. It loads question records, attempts and marking revisions, and exposes aggregates including unique coverage, marks/accuracy, attempt counts, time, corrections and lost-mark breakdowns. It handles unavailable data by rendering an explicit unavailable message and disables analytics after load/shape errors.

This is a meaningful improvement in assessment observability, especially when tied to versioned question attempts and marking revisions. However, the branch also removes the generic progress model/panel (see deleted `src/tools/trackerProgressModel.js` and its UI references). A specialised exam-question analytics view should not silently replace broader tracker progress if that generic panel measured other meaningful work or errors. The dedicated assessment packet owns the deeper data-model semantics; this report records the UI-level integration delta only.

### Recommendation
**ADAPT:** keep exam-question analytics, but determine whether generic progress/coverage/error summaries can coexist or be rebuilt from the new evidence model. Do not assume the generic tracker progress feature is redundant merely because question analytics are richer.

**Confidence:** high that the UI integration changes; medium on the scope of lost generic metrics until the removed model and consumers are fully audited.

## Outstanding work in this packet
- [ ] Complete `src/subjectModel.js`, journal model/tool, analysis tool, data observatory, mindmap tool, task-suggestion model and all remaining UI/editor files.
- [ ] Trace timer link-task callers and determine whether any actual UI can set the association in main.
- [ ] Inspect tests for timer auto-start, linked task removal, micro-session essential-budget edge cases and session progress.
- [ ] Reconcile generic tracker progress loss with assessment analytics packet.
