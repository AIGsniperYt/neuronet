# Audit packet: ui-editors-crosscut

**Status: COMPLETE — source-level cross-cutting review.** Claim this packet in `README.md` before work. Work only on `integration/learning-loop-stack`; do not touch main.

Audit every listed path against the exact main baseline. Trace source, callers, UI, storage, sync and tests as relevant. Record concrete findings, not filename summaries. Every path needs purpose, behaviour, delta, dependencies, user impact, data impact, risks, evidence, confidence and keep/adapt/defer/reject/restore recommendation. For removals, inspect main implementation and prove the replacement or record the capability loss.

## Assigned paths (28)
- [ ] `index.html` — modified
- [ ] `src/main.js` — modified
- [ ] `src/onboarding.js` — added
- [ ] `src/subjectModel.js` — modified
- [ ] `src/systemMessages.js` — added
- [ ] `src/timerDock.js` — modified
- [ ] `src/timerEngine.js` — modified
- [ ] `src/tools/analysisTool.js` — modified
- [ ] `src/tools/dataObservatory.js` — modified
- [ ] `src/tools/journalModel.js` — modified
- [ ] `src/tools/journalTool.js` — modified
- [ ] `src/tools/mindmapTool.js` — modified
- [ ] `src/tools/taskSuggestionResponseModel.js` — added
- [ ] `src/tools/timerTool.js` — modified
- [ ] `src/tools/trackerProgressModel.js` — removed
- [ ] `src/tools/trackerTool.js` — modified
- [ ] `src/vendor/md-format/domtomd.js` — modified
- [ ] `src/vendor/md-format/mdeditor.css` — modified
- [ ] `src/vendor/md-format/mdeditor.js` — modified
- [ ] `src/vendor/md-format/mdparser.js` — modified
- [ ] `src/vendor/md-format/README.md` — modified
- [ ] `tools/analysis.html` — modified
- [ ] `tools/error-log.html` — modified
- [ ] `tools/journal.html` — modified
- [ ] `tools/mindmap.html` — modified
- [ ] `tools/tasks.html` — modified
- [ ] `tools/timer.html` — modified
- [ ] `tools/tracker.html` — modified

## Findings

See `docs/audit/pr86/swarm-v2/ui-crosscut-detail.md` for the detailed cross-cutting review and 28-path coverage ledger. Timer/session findings are also in `crosscut-timer-session-first-pass.md`.
