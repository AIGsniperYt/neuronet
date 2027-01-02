# Changelog

## Showcase v12 — Desktop Journal and local Markdown workspace

Release: [v0.2.0](https://github.com/AIGsniperYt/neuronet/releases/tag/v0.2.0)  
Source snapshot: [22c33ec](https://github.com/AIGsniperYt/neuronet/commit/22c33ec508fa78e194a7aec16bf296a451d49c03)

### Journal on the Qt desktop app

- The desktop app now exposes a native filesystem bridge to the Journal.
- Choose a local home folder and work directly with Markdown notes and folders.
- Browse a hierarchical file tree, including empty folders and recursive folder counts.
- Create folders and notes, rename entries, search, and use quick capture.
- Writes are atomic and use conflict checks, so an external edit is not silently overwritten.
- File access is confined to the selected home folder; hidden paths and .git are excluded.
- The local Markdown workspace stays on the computer and is not uploaded by cloud sync.

### Browser scratchpad and sync

- The browser Journal retains its single scratchpad note as a separate cloud-synced record.
- Journal changes are included in the sync change contract, while remote changes do not echo back as new local edits.
- Clearing the scratchpad reports success only when the save operation succeeds.

### Desktop build reliability

- Native filesystem bridge tests are included in the Qt desktop build.
- The desktop package remains available for Ubuntu/Kubuntu 24.04 and 26.04 (amd64).

### Showcase and release automation

- Showcase history uses its own sequential vN numbering; Git release tags remain source identifiers.
- Published GitHub Releases create snapshots. Tag pushes no longer independently create a second snapshot.
- Re-running a published release is deduplicated by its source ref once a numbered snapshot exists.
- A prior semver-named snapshot is migrated to the numbered entry instead of being left as a duplicate.

### Scope note

The scheduler overhaul document is a design and implementation handoff, not a claim that the adaptive scheduler shipped in this release.
