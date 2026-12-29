# Audit packet: desktop-docs-release

**Status: COMPLETE — source-level audit.** Work only on `integration/learning-loop-stack`; do not touch main.

Audit every listed path against the exact main baseline. Trace source, callers, UI, storage, sync and tests as relevant. Record concrete findings, not filename summaries. Every path needs purpose, behaviour, delta, dependencies, user impact, data impact, risks, evidence, confidence and keep/adapt/defer/reject/restore recommendation. For removals, inspect main implementation and prove the replacement or record the capability loss.

## Assigned paths (17)
- [ ] `.github/workflows/pages.yml` — modified
- [ ] `.github/workflows/qt-linux-package.yml` — modified
- [ ] `.github/workflows/sync-js-check.yml` — modified
- [ ] `demo-data.json` — modified
- [ ] `desktop/linux/qt/CMakeLists.txt` — modified
- [ ] `desktop/linux/qt/config.h.in` — modified
- [ ] `desktop/linux/qt/install.sh` — removed
- [ ] `desktop/linux/qt/main.cpp` — modified
- [ ] `desktop/linux/qt/nativeFilesBridge.cpp` — added
- [ ] `desktop/linux/qt/nativeFilesBridge.h` — added
- [ ] `desktop/linux/qt/README.md` — modified
- [ ] `docs/deferred-adaptive-learning.md` — removed
- [ ] `docs/JOURNAL.md` — modified
- [ ] `docs/phase-2-local-agent-handoff.md` — added
- [ ] `docs/phase-2-repair-plan.md` — added
- [ ] `nn` — added
- [ ] `README.md` — modified

## Findings

See `docs/audit/pr86/swarm-v2/desktop-release-detail.md` for the 17-path ledger and desktop/release recommendations.
