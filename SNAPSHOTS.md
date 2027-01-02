# Snapshots

NeuroNet keeps playable copies of old builds on GitHub Pages. The latest app is
at the site root; old builds live under `/showcase/<version>/`.

- Latest app: <https://aigsniperyt.github.io/neuronet/>
- Gallery: <https://aigsniperyt.github.io/neuronet/showcase/>
- Snapshots: `/showcase/v0/` through `/showcase/v11/` (see `showcase/versions.json` for the full list)

The gallery is ordered by snapshot commit date, not by version number (the
numbers are not strictly chronological).

## How it works (current approach)

Everything is served from **one GitHub Pages deployment built from `main`**.
There is no separate `showcase` branch.

```text
/                       latest app from main
/showcase/              gallery (index.html, gallery.js, versions.json)
/showcase/v0/           frozen snapshot (v0)
/showcase/v1/           frozen snapshot (v1)
...
/showcase/v11/          frozen snapshot (v11)
```

Each snapshot is a complete static copy of the app at a specific ref. The copy
is patched during snapshot creation so it runs as an isolated offline demo:

| Build style | Patch |
| --- | --- |
| Current (`src/main.js`, `src/db.js`) | `APP_VERSION = "showcase-<version>"`, `DEMO_MODE = true`, `AUTH_ENABLED = false`, `CLOUD_SYNC_ENABLED = false`, backend set to `https://showcase.invalid` |
| Old (`script.js`, `db.js`) | `DB_NAME = "neuronet-showcase-<version>"`, backend set to `https://showcase.invalid` |

IndexedDB is scoped to the origin, so versions stay separate by using different
database names (e.g. latest `neuronet`, snapshot `neuronet-showcase-v10`).
Nothing is shared between snapshots or the latest app.

## Source of truth

- `main` contains the latest app, the gallery/snapshot files under `showcase/`,
  the build script, and the Pages workflow.
- `showcase/v*/` folders in `main` are the deployed snapshot artifacts.
- Historical source branches/tags (`v0`-`v8`, release tags, etc.) are kept as
  source history; they are not used by deployment.

Do not regenerate or hand-edit existing historical snapshot folders during a
migration/cleanup. To update or add a snapshot, use the workflow (below) or a
deliberate rebuild.

## Automatic release snapshots

Pushing a tag matching `v*` or publishing a GitHub Release automatically snapshots that tag into `showcase/<tag>/` (for example, `v0.2.0`) as part of the Pages workflow. The snapshot uses the tag as its version folder, is committed back to `main`, and is deployed with the gallery. If a release is published for a tag that already has a snapshot, the duplicate snapshot step is skipped.

## How to add / update a snapshot manually

Use GitHub Actions (no local checkout required):

1. Open the repo on GitHub → **Actions** → **Deploy NeuroNet showcase and Linux APT repository**.
2. Click **Run workflow** (from `main`).
3. Fill in inputs:
   - `ref`: branch/tag/commit to snapshot (e.g. `main`, `v10`, a commit SHA)
   - `version`: folder name (e.g. `v12`) — set explicitly for new versions
   - `label`: gallery card title
   - `description`: one-line gallery description
4. Run it.

What happens:
- the workflow checks out the ref, runs `scripts/build-showcase.mjs`, and writes/updates `showcase/<version>/` + gallery files
- it commits the updated `showcase/` artifacts back to `main` (bot commit)
- it deploys the site to GitHub Pages

To refresh an existing snapshot, run the workflow again with the same `version`.

## Local preview / manual build

```bash
git worktree add --detach /tmp/neuronet-v8 v8

SHOWCASE_DIR=/tmp/neuronet-showcase \
SNAPSHOT_DIR=/tmp/neuronet-v8 \
VERSION=v8 \
REF=v8 \
COMMIT="$(git -C /tmp/neuronet-v8 rev-parse HEAD)" \
COMMITTED_AT="$(git -C /tmp/neuronet-v8 log -1 --format=%cI)" \
node scripts/build-showcase.mjs
```

Serve on port 5500 (older snapshots whitelist `http://127.0.0.1:5500`):

```bash
python3 -m http.server 5500 --directory /tmp/neuronet-showcase
```

## Demo seeding

Each snapshot includes `demo-data.json` and `showcase-seed.js`. On first load the
seed script waits for the app DB schema, seeds only when stores are empty, then
reloads once. It never overwrites existing data. If a snapshot branch has its own
`demo-data.json`, the build uses it; otherwise it falls back to the canonical
`demo-data.json` from `main`.

## Release tags

Tags mark source commits (immutable). Pushing a `v*` tag or publishing a release
automatically creates that tag's showcase snapshot. Tag pushes that do not match
`v*` do not create snapshots; use the manual workflow with `ref=<tag>` for those.

## Files

- `.github/workflows/pages.yml` — Pages deploy + manual snapshot workflow
- `scripts/build-showcase.mjs` — snapshot copy/patch/seed/gallery builder
- `scripts/showcase-gallery.css` / `scripts/showcase-gallery.template.js` — gallery template
- `scripts/showcase-seed.template.js` — seed script template
- `showcase/` — deployed gallery + snapshot artifacts (in `main`)
- `demo-data.json` — canonical demo dataset

## Caveats

- Snapshots are frozen; they do not receive later app fixes unless rebuilt.
- The latest app at `/` updates on pushes to `main`.
- `showcase/` is public — no personal study data.
- Old snapshots may log a DNS error for `https://showcase.invalid` (expected; backend disabled).
- The manual snapshot workflow commits to `main` using the Actions bot; this requires Actions write permission and a branch policy that allows that bot push.
