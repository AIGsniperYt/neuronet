# Desktop/native journal and filesystem bridge — PR #86 novelty audit

**Date:** 2026-12-29  
**Comparison:** integration/learning-loop-stack at a6d80bff109484d5c3f7389faa39a076e08b26ea against live main at bed2c7018a5140d1b5d33d8c926ea1018c556715.  
**Scope:** Qt native Markdown bridge, JavaScript callers, path boundary, persistence and browser fallback. Information-only comparison; no product code is proposed for transfer.

## Executive verdict

The branch contains one genuine capability absent from main: the Qt desktop Journal can read, create, edit, move, rename and delete real Markdown files under a user-selected folder. Main's Qt host has a native authentication bridge but no filesystem bridge; main's Journal is a multi-entry IndexedDB tool. The new C++ bridge is compiled into the Qt app and called by the Journal UI, so this is implemented functionality, not an isolated source file.

The implementation is not a hardened filesystem boundary. It performs useful canonical-path and symlink checks and uses QSaveFile for atomic replacement, but validation and filesystem operations are separate, leaving TOCTOU windows. The browser fallback is also a functional regression: it replaces main's full IndexedDB Journal with a single 100 KB scratchpad. Existing IndexedDB Journal records are not migrated or surfaced by the branch's Journal UI.

## Exact refs inspected

### Integration branch
- [nativeFilesBridge.h](https://github.com/AIGsniperYt/neuronet/blob/a6d80bff109484d5c3f7389faa39a076e08b26ea/desktop/linux/qt/nativeFilesBridge.h#L1-L44) — NativeFilesBridge public invokables and private path validators.
- [nativeFilesBridge.cpp](https://github.com/AIGsniperYt/neuronet/blob/a6d80bff109484d5c3f7389faa39a076e08b26ea/desktop/linux/qt/nativeFilesBridge.cpp#L1-L348) — root selection, path checks, enumeration, CRUD, moves and saves.
- [main.cpp](https://github.com/AIGsniperYt/neuronet/blob/a6d80bff109484d5c3f7389faa39a076e08b26ea/desktop/linux/qt/main.cpp#L362-L452) — bridge construction, WebChannel registration and JavaScript injection.
- [CMakeLists.txt](https://github.com/AIGsniperYt/neuronet/blob/a6d80bff109484d5c3f7389faa39a076e08b26ea/desktop/linux/qt/CMakeLists.txt#L20-L36) — bridge compiled into the desktop executable.
- [journalTool.js](https://github.com/AIGsniperYt/neuronet/blob/a6d80bff109484d5c3f7389faa39a076e08b26ea/src/tools/journalTool.js#L21-L130) — bridge discovery, fallback and callback wrapper; [storage callers](https://github.com/AIGsniperYt/neuronet/blob/a6d80bff109484d5c3f7389faa39a076e08b26ea/src/tools/journalTool.js#L240-L300); [folder refresh and scratchpad copy](https://github.com/AIGsniperYt/neuronet/blob/a6d80bff109484d5c3f7389faa39a076e08b26ea/src/tools/journalTool.js#L670-L760); [move/rename callers](https://github.com/AIGsniperYt/neuronet/blob/a6d80bff109484d5c3f7389faa39a076e08b26ea/src/tools/journalTool.js#L778-L815).
- [tools/journal.html](https://github.com/AIGsniperYt/neuronet/blob/a6d80bff109484d5c3f7389faa39a076e08b26ea/tools/journal.html#L333-L403) — folder controls and native-file Journal UI.
- [db.js](https://github.com/AIGsniperYt/neuronet/blob/a6d80bff109484d5c3f7389faa39a076e08b26ea/src/db.js#L3628-L3669) — browser scratchpad backed by the tasks store.

### Main baseline
- [main.cpp](https://github.com/AIGsniperYt/neuronet/blob/bed2c7018a5140d1b5d33d8c926ea1018c556715/desktop/linux/qt/main.cpp#L310-L445) — existing local-origin navigation boundary and auth-only WebChannel.
- [CMakeLists.txt](https://github.com/AIGsniperYt/neuronet/blob/bed2c7018a5140d1b5d33d8c926ea1018c556715/desktop/linux/qt/CMakeLists.txt#L20-L36) — only nativeAuthBridge.cpp/.h are compiled; no native filesystem bridge.
- [journalTool.js](https://github.com/AIGsniperYt/neuronet/blob/bed2c7018a5140d1b5d33d8c926ea1018c556715/src/tools/journalTool.js#L1-L22) — IndexedDB journal accessor dependencies.
- [journal.html](https://github.com/AIGsniperYt/neuronet/blob/bed2c7018a5140d1b5d33d8c926ea1018c556715/tools/journal.html#L1-L3) — explicitly identifies the Journal as IndexedDB-backed.
- [db.js store/indexes](https://github.com/AIGsniperYt/neuronet/blob/bed2c7018a5140d1b5d33d8c926ea1018c556715/src/db.js#L637-L645) and [CRUD accessors](https://github.com/AIGsniperYt/neuronet/blob/bed2c7018a5140d1b5d33d8c926ea1018c556715/src/db.js#L3548-L3678).

## Candidate comparison

| Candidate | Classification | Integration evidence | Main evidence | Concrete delta | Confidence |
|---|---|---|---|---|---|
| Native file-backed Journal in Qt | **NEW** | NativeFilesBridge invokables; Qt registration; Journal calls list/read/write/create/delete/move | Main has auth-only bridge and IndexedDB Journal; no native filesystem service | Desktop Journal edits ordinary Markdown files in a selected folder, independently of the Qt profile's IndexedDB | High |
| Canonical path checks, symlink rejection and atomic replacement | **NEW, incomplete** | safeMarkdownPath, safeDirectoryPath, pathIsInside, QSaveFile::commit | Main has no native write bridge; existing HTTP server is read-only | Adds a constrained file API rather than arbitrary HTTP writes; does not close races between validation and use | High for implementation; medium for security assurance |
| Browser-only fallback | **REGRESSION** | Without native bridge, one IndexedDB scratchpad capped at 100 KB | Main browser Journal supports multiple IndexedDB entries and full list/editor/insight workflow | Fallback is narrower than main's Journal and does not expose existing journal records | High |
| WebChannel setup and origin restriction | **ALREADY IN MAIN** (new object registration only) | Adds neuron etNativeFiles to existing channel and readiness event | Main already installs QWebChannel for native auth and restricts page navigation to the local frontend origin | Reuses an existing host integration pattern; filesystem capability is new, not the channel mechanism | High |

## Detailed findings

### 1. Native file-backed Journal — NEW

**Implemented behaviour**

- NativeFilesBridge exposes folder selection and info, folder opening, recursive Markdown/directory listing, directory creation, file read/write/delete, move/rename and dated Journal-entry creation (nativeFilesBridge.h:11-44; implementation nativeFilesBridge.cpp:25-348).
- The Qt window constructs the object (main.cpp:366-370), registers it as neuron etNativeFiles on the existing QWebChannel (main.cpp:409-413), and publishes it to main-world JavaScript after channel readiness (main.cpp:425-452). CMake compiles both new bridge files (CMakeLists.txt:25-35).
- The Journal calls the bridge: getAllJournals maps listMarkdownFiles results; getJournal reads contents; addJournal writes an existing path or creates a file; deleteJournal removes it (journalTool.js:240-300). Folder selection, creation, moving and renaming also have UI callers (journalTool.js:706-815).
- The file list is lazy-loaded: metadata is listed first, then the selected file is read. The UI exposes folder navigation, rename, move and delete controls (tools/journal.html:333-403).

**What main already does**

Main has a multi-entry Journal backed by the IndexedDB journals object store, with addJournal, getJournal, getAllJournals and deleteJournal accessors. It also has a Qt host, persistent Qt WebEngine profile, local-only HTTP frontend server and QWebChannel bridge for authentication. It does not have a native filesystem object or Journal file API: main's CMake target includes only nativeAuthBridge.cpp/.h.

**Behavioural delta and relevance**

The branch changes desktop Journal storage from records inside the embedded browser profile to user-owned Markdown files in a chosen folder. Those files can be inspected, edited and version-controlled with ordinary filesystem tools without exporting from IndexedDB. This is a substantive portability/ownership improvement for a long-form Markdown journal workflow. It is a new desktop persistence capability, not a new Journal UI concept.

**Implementation status and caveats**

This is connected end-to-end in source, not just a C++ scaffold. However, no native-files-bridge-specific unit or integration test was found in the branch tree; build inclusion and JS callers prove wiring, not runtime correctness on all filesystem edge cases. The API accepts Markdown files and does not bridge arbitrary media or the broader workspace.

### 2. Path boundary and write safety — NEW implementation, security assurance incomplete

**Positive controls actually present**

- The root is selected through a native directory dialog and persisted in QSettings; each operation re-resolves its canonical directory (nativeFilesBridge.cpp:25-63).
- Inputs are relative paths; absolute paths and cleaned traversal paths are rejected. Existing file/directory paths are canonicalized and checked against the selected root using separator-aware containment. Final-component symlinks are rejected (nativeFilesBridge.cpp:20-23, 65-155).
- Recursive listings skip symlinks and entries whose canonical targets are outside the root; paths containing a .git component are omitted from returned listings (nativeFilesBridge.cpp:157-211).
- Markdown reads/writes are limited to 16 MiB. Writes use QSaveFile, verify the full byte count and call commit rather than truncating the destination directly (nativeFilesBridge.cpp:274-306). This is the correct Qt-level atomic-replacement primitive for avoiding partially written destination files.

**Unsafe or unproven details**

- **TOCTOU remains:** safeMarkdownPath/safeDirectoryPath validate and return a pathname; the later QFile::open, QSaveFile::open/commit, QFile::remove, QFile::rename or QDir::mkpath resolves that pathname again. A concurrent process able to modify the selected tree can replace a checked directory with a symlink between validation and use. Canonicalization is not an atomic capability to the checked inode. This is most relevant to writes, deletes and moves.
- Existing final-component symlinks are rejected, and canonical containment blocks ordinary symlink escapes at check time. Intermediate symlinked directories that resolve back inside the selected root can still be traversed through a manually supplied path; this is not an escape, but it is not a blanket no-symlinks policy. Recursive listing skips symlink entries.
- The check/use gap also affects createJournalEntry: it validates a destination, calls mkpath, then delegates to a separate write validation and save.
- QSaveFile::commit provides atomic replacement semantics, but the code does not explicitly fsync the file and parent directory; do not describe it as a full crash-durability guarantee.
- .git paths are filtered from listings, not explicitly pruned from traversal. They are not returned as Journal entries, but the iterator may still walk their contents.
- No bridge-specific tests were located for traversal variants, symlink swaps, concurrent path replacement, interrupted writes, move collisions or root changes. Security claims therefore rest on source inspection, not adversarial verification.

**Manual design idea (not a code-transfer recommendation)**

Keep the API narrow and root-relative, but make the selected-root boundary an operation-level capability rather than a pathname pre-check. On Linux, use directory-descriptor-relative operations and no-follow flags for each path component (or an equivalent race-resistant native abstraction), then perform read/write/delete/rename against validated handles. Add adversarial tests that swap symlinks and parent directories between validation and operation.

### 3. Native/browser integration and fallback — mixed

**Native integration**

The existing main-page navigation gate accepts the app's http://127.0.0.1:4173 origin (plus its blob URLs); external top-level links are handed to the system browser and external frames are blocked (main.cpp:326-354). The branch registers the filesystem object on the same page channel, with scripts configured not to run in subframes (main.cpp:409-452). This narrows exposure to the local app page, but it is not a sandbox against compromised same-origin JavaScript: any script executing in that page can invoke the exposed file methods within the selected root. The bridge has no per-method confirmation or capability token.

The readiness code waits for neuron etNativeFiles-ready only when the native-host marker is present; ordinary browser mode does not wait for Qt. The callback wrapper adapts WebChannel callback-style method calls to Promises (journalTool.js:21-130).

**Browser fallback and data risk**

Without the native bridge, the branch renders a single Journal scratchpad editor using getJournalScratchpad/saveJournalScratchpad, with a 100 KB limit (journalTool.js:38-108; db.js:3633-3668). In desktop mode it offers an explicit Copy scratchpad here action; this creates a Markdown file and leaves the browser scratchpad unchanged (journalTool.js:720-760).

This is not equivalent to main's browser Journal. Main supports multiple entries, searching, monthly grouping, insight marking and individual deletion through the IndexedDB journals store. The branch's browser fallback exposes none of that. Further, the branch's native Journal path does not call the old getAllJournals/addJournal IndexedDB accessors, so existing Journal rows remain in the database but are not surfaced or migrated by this UI. Treat this as a data-visibility/migration regression for users upgrading an existing profile.

The scratchpad is stored as a reserved task record and saved through addTask (db.js:3644-3668), while ordinary task listing filters that reserved ID (db.js:3628-3631). The write path calls the normal task mutation machinery; however, snapshot seeding also uses the filtered getAllTasks accessor, so full snapshot/recovery behaviour for the scratchpad is not established by this source inspection. The UI's “syncs with your account” status should not be treated as proof of complete cross-device recovery.

## Rejections / non-candidates

| Item | Classification | Reason |
|---|---|---|
| A Qt native host | **ALREADY IN MAIN** | Main already has the Qt/WebEngine host, persistent profile, loopback server and native auth bridge. |
| A WebChannel bridge | **ALREADY IN MAIN** | The branch adds a second registered object but reuses main's existing QWebChannel setup and origin gate. |
| Full Journal in browser fallback | **REGRESSION** | Branch fallback is one 100 KB scratchpad, not main's multi-entry IndexedDB Journal. |
| Completely symlink-safe filesystem API | **UNPROVEN / overclaimed** | Canonical checks are useful, but pathname validation is separated from use and lacks race-resistant operations/tests. |
| Automatic migration from IndexedDB Journal | **UNPROVEN / absent in inspected callers** | No migration/import path was found; old IndexedDB entries are not read by the branch Journal UI. |

## Open questions / exact next verification steps

1. Add native bridge tests for ../, nested traversal, backslash traversal, absolute paths, symlinked file, symlinked parent, symlink retarget during read/write/delete/move, and destination replacement races.
2. Run a Qt desktop upgrade test with an existing main-profile journals store; verify whether old entries are still accessible and define an explicit import path before treating the file-backed Journal as a safe replacement.
3. Verify scratchpad sync by creating it offline, performing first-sync/snapshot recovery on a second workspace/device, and confirming the reserved task record is retained without leaking into the Tasks UI.
4. Confirm the bridge's filesystem permission model is acceptable for same-origin script execution and whether delete/move need explicit confirmation or undo.

## Final lane verdict

**One endorsed novelty:** native Qt Journal storage as ordinary Markdown files under a user-selected folder (**NEW**, high confidence). It is a real capability main lacks and materially improves file ownership/portability.

**Do not endorse the security layer as complete.** It has meaningful traversal checks and atomic replacement, but TOCTOU remains and adversarial coverage is absent.

**Record the browser fallback as a regression**, not a second positive finding: it preserves a minimal scratchpad but drops main's full browser Journal experience and leaves old IndexedDB Journal data unsurfaced.
