# Desktop / release audit (17 paths)

**Status: COMPLETE — source-level review.** Compared against main baseline `bed2c7018a5140d1b5d33d8c926ea1018c556715` and branch snapshot `882e08759074164ba6197c502939bb0509e16f75`. No product code changed.

## Executive verdict

The branch adds a genuinely useful Qt-native Markdown filesystem bridge for the Journal. It is constrained to a selected folder, Markdown extensions, relative paths, canonicalised roots, symlink/traversal rejection, a 16 MiB file cap and atomic `QSaveFile` writes. It also adds a useful `nn` local launcher and an Xvfb-based executable smoke test.

**Critical regression: the branch removes the established signed APT distribution and release pipeline.** Main's Qt workflow validates package contents, tests an upgrade while checking profile preservation, verifies signed APT indexes, publishes releases and updates the `apt-repo` branch. Main's Pages workflow assembles that repository and its installer into the website. The branch removes those jobs, removes the source installer, stops publishing the APT repository, and removes install/update instructions from README. CI can still build temporary package artifacts, but the inspected branch no longer provides the existing user-facing install/update route. Restore this before considering the branch mergeable.

It also deletes the explicit deferred adaptive-learning decision document while adding phase-2 internal handoff/repair docs to a repository whose README says internal documentation should remain private. Restore the decision in private design notes and keep the handoff docs out of the public repo unless the owner changes that policy.

## 1. Native Markdown filesystem bridge — KEEP / ADAPT

Files: `desktop/linux/qt/nativeFilesBridge.cpp/.h`, `main.cpp`, `CMakeLists.txt`, `config.h.in`, `desktop/linux/qt/README.md`.

The bridge stores a selected repository root in Qt settings and exposes only Journal operations: choose/open folder, list directories/files, create folders, read/write/delete/move Markdown files and create entries. It is not a generic arbitrary-file endpoint.

Positive security constraints confirmed in source:
- canonicalises selected root; paths are relative and confined to that root;
- rejects absolute paths, traversal, symlinks and resolved paths outside the root;
- limits files to Markdown extensions and 16 MiB;
- excludes `.git` entries from returned listings;
- uses `QSaveFile` atomic commits;
- frontend static server remains GET/HEAD-only and loopback-bound;
- native bridge is registered through WebChannel on the trusted app page; external top-level navigation is sent to the system browser and external frames are blocked from inheriting the bridge.

Risks to test:
- Any script executing in the trusted local frontend origin can call the privileged bridge; frontend XSS/sanitisation is therefore security-critical.
- Path validation followed by file operations may have TOCTOU windows if another local process changes symlinks/directories concurrently.
- `listDirectories()` recursively traverses before filtering `.git`, potentially wasting time in large repositories.
- `QFile::rename` may fail across mount boundaries; verify no data loss and give recoverable errors.
- Detect external editor changes and avoid silently overwriting newer contents during autosave.
- If native bridge startup fails, browser fallback is currently a single 100 KB scratchpad, not the old multi-entry IndexedDB journal.

Keep the narrow selected-folder API, symlink checks and atomic writes. Add adversarial path, conflict, external-edit and move-failure tests. Do not broaden to arbitrary filesystem access.

## 2. Release pipeline — RESTORE

### Main behaviour
Main `.github/workflows/qt-linux-package.yml` builds Ubuntu 24.04/26.04 packages; validates release tag ancestry and package version; checks installer syntax; validates package metadata/content; simulates a dpkg upgrade and checks Qt profile preservation; verifies signed APT indexes; publishes GitHub Releases and signed APT repository content.

Main `.github/workflows/pages.yml` checks out `apt-repo`, assembles the signed repository and installer into Pages alongside the showcase. Main `desktop/linux/qt/install.sh` verifies a pinned repository signing-key fingerprint, refuses to overwrite conflicting APT source/key files, configures the Ubuntu-specific source and installs the package. Main README documents install/update/uninstall and native profile separation.

### Branch behaviour
Branch Qt workflow keeps Ubuntu 24.04/26.04 builds, package validation and adds Xvfb native executable smoke tests, but drops release tag validation, installer syntax checks, upgrade/profile-preservation test, signed APT index verification, release publishing and APT repo publishing. Branch Pages workflow no longer checks out/assembles `apt-repo`. The source `install.sh` is deleted. README shrinks from ~3 KB to 809 bytes and no longer documents installing/updating the desktop app. Third-party Actions change from immutable commit pins to floating major tags.

**Recommendation:** retain the new integration-branch build triggers and smoke test, but restore the release and APT publication jobs, tag/version checks, package-upgrade/profile test, source installer, Pages APT assembly and concise end-user install/update instructions. Restore immutable action pins. This is a high-confidence deployment regression.

## 3. Path-by-path ledger (17)

- [x] `.github/workflows/pages.yml` — drops `apt-repo` checkout/site assembly; keeps showcase deployment; switches pinned Actions to floating tags. **Restore APT assembly and immutable pins.**
- [x] `.github/workflows/qt-linux-package.yml` — adds integration/PR build coverage and Xvfb smoke test; removes release/tag/upgrade/apt publication jobs. **Keep smoke test; restore distribution and upgrade acceptance.**
- [x] `.github/workflows/sync-js-check.yml` — substantially expands syntax, model, IndexedDB and browser tests, including onboarding, scheduler, topic, assessment and tracker. Explicit duplicated path filters can drift. **Keep/adapt; ensure every relevant dependency triggers CI.** Behavioural test verdict is in tests packet.
- [x] `demo-data.json` — ~594 KB fixture changes by only a few hundred bytes; aligns records with stable subject identity. **Keep additive subject IDs; test old fixture import and ID collisions.**
- [x] `desktop/linux/qt/CMakeLists.txt` — adds native files bridge source/header to executable; frontend and icon packaging remains. **Keep.**
- [x] `desktop/linux/qt/config.h.in` — removes `NEURONET_VERSION`, retains frontend/icon paths. No use identified in inspected main.cpp; repository-wide symbol check still prudent. **Defer/restore if needed.**
- [x] `desktop/linux/qt/install.sh` — removed; main's installer verifies pinned key and configures signed APT. **Restore with release pipeline.**
- [x] `desktop/linux/qt/main.cpp` — registers native file bridge alongside auth bridge; keeps loopback read-only frontend server and confines bridge to trusted main page. **Keep/adapt with security tests.**
- [x] `desktop/linux/qt/nativeFilesBridge.cpp` — selected-folder Markdown operations, traversal/symlink rejection, size cap, atomic writes. **Keep/adapt; test TOCTOU/conflicts and skip .git during traversal.**
- [x] `desktop/linux/qt/nativeFilesBridge.h` — narrow Q_INVOKABLE repository API. **Keep; avoid arbitrary path methods.**
- [x] `desktop/linux/qt/README.md` — documents current host, auth, profile isolation and package scope; no longer says filesystem bridge is unimplemented. **Keep/update with bridge security and distribution facts.**
- [x] `docs/deferred-adaptive-learning.md` — deleted despite containing explicit deferral conditions, baseline/math/evidence requirements and no-false-mastery constraints. **Restore its substance to private design notes; do not merge research stack as production SRS.**
- [x] `docs/JOURNAL.md` — documents desktop local Markdown repository and single browser scratchpad; explicitly says repository files are not cloud-synced. **Keep/adapt after deciding browser multi-entry fallback.**
- [x] `docs/phase-2-local-agent-handoff.md` — operational implementation handoff. **Keep privately, not in public repository by default.**
- [x] `docs/phase-2-repair-plan.md` — scope, acceptance evidence and test run records; itself says manual review remains. **Keep privately as audit history; do not publish unchanged.**
- [x] `nn` — executable Bash wrapper resolving repo root, setting NeuroNet cache subdirectory and calling Qt run script. **Keep as developer convenience; not an installer.**
- [x] `README.md` — removes desktop install/update/release instructions and leaves short copyright/project text with a dangling deployment hyphen. Also states internal docs should be private. **Restore end-user install/update documentation; keep internal docs private.**

## 4. Important decisions

1. Keep the native Markdown bridge as a narrowly scoped desktop capability.
2. Restore signed APT publishing and install/update docs; this is the largest desktop regression.
3. Keep the Qt smoke test, but restore upgrade/profile preservation and immutable action pins.
4. Keep `nn` for local development; it does not replace the installer.
5. Restore deferred adaptive-learning principles in private documentation; quarantine learner-profile/evidence research until the foundational shared model is stable.
6. Keep phase-2 handoff/repair notes private unless the owner explicitly changes the repository documentation policy.

**Confidence:** high for workflow/file deletions and bridge source constraints; medium for runtime security and filesystem conflict behaviour because no local Qt build or adversarial filesystem test was run during this audit.
