# P6 — Persistence, sync, backend and desktop

**Deliverable:** `docs/audit/pr24/reports/P6-persistence-ecosystem.md`

## Mission
Audit the integrity and ecosystem contracts that determine whether the product's learning data survives real use.

## Primary source paths
- `src/db.js`
- `src/schema.js`
- `src/sync.js`
- Account/workspace and recovery call sites in `src/main.js`
- `desktop/linux/qt/main.cpp`
- `.github/workflows/sync-js-check.yml`
- `.github/workflows/qt-linux-package.yml`
- Relevant storage, sync, account lifecycle and browser tests.
- Paired backend contract only where source evidence or PR #24 description identifies it; do not assume backend deployment.

## Questions
1. Which stores and operations are added/changed? What is the actual data ownership and transaction boundary?
2. Are migrations forward-safe, idempotent and truthful? What is not proven?
3. How are account/workspace isolation, export/import, deletion, backup/restore and recovery handled?
4. Trace outbox/snapshot/restore semantics and identify backend allowlist/contract dependencies.
5. Which guarantees are local-only versus cloud-verified? Identify claims that exceed evidence.
6. Are multi-store operations atomic? Where can partial failure or cross-tab races occur?
7. What does Qt host/package work add, and does it preserve browser/native parity?
8. Compare with current main. Identify useful integrity requirements, not code to copy.

## Explicit cautions
- Do not claim live cloud round-trip without actual deployed Worker evidence.
- Do not infer atomicity from sequential transactions or green unit tests.
- Do not recommend migrations unless a real supported user-data transition requires them.
- Never modify code or workflows.

Use the common report template.
