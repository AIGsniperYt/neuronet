# Account workspaces and device trust

## Local workspace model

NeuroNet opens the last-used local IndexedDB database before attempting account authentication or cloud synchronisation. Local use therefore remains available when the backend is asleep or unreachable.

Production account workspaces use the stable MongoDB user ID returned by the authenticated backend:

- `neuronet-account-<user-id>` — one local database per NeuroNet account.
- `neuronet-guest-<browser-id>` — an empty local workspace used after guest cleanup.
- `neuronet` — the legacy shared database, retained as a migration source.

A database name is an organisational boundary, not a security boundary. Someone with sufficient access to the browser profile or developer tools can inspect its IndexedDB contents.

## Switching accounts

After sign-in, NeuroNet compares the authenticated account ID with the local database's `syncState.activeAccount` value.

- Matching account: continue in that account's workspace.
- Different account: ask before switching. The previous account's database is retained separately.
- Unowned local data: ask before associating it with an account. Declining leaves the local workspace untouched and signs out.
- Legacy database with a recorded owner: copy its complete contents into that owner's account database before opening the new account's database.

The migration copies all object stores, including the sync outbox, sync metadata, journals, tags and activity data. The legacy source is not removed during migration. The sync engine's existing `activeAccount` check remains a second line of defence against cross-account uploads.

## Browser device identity

Each browser profile receives a random UUID v4 in first-party localStorage. This is not hardware fingerprinting and does not identify a physical computer. A different browser, private window, cleared site storage or reset profile can appear as a new device.

The backend associates the UUID with the authenticated Google account and stores only its SHA-256 digest. The device ID is not an authentication credential; the existing bearer token remains responsible for authentication.

## Trust modes

Trust mode is stored per account on the browser and mirrored to the backend device registry.

### Personal device

- Retain the account's IndexedDB database after sign-out.
- Preserve local offline access and queued changes.
- Intended for a computer the user owns or controls.

### Guest workstation

- Attempt one final ordinary cloud sync on sign-out.
- Delete that account's local IndexedDB database afterwards.
- The current implementation deliberately proceeds with cleanup even if the final sync fails.
- This deletes local-only data too, including journals, as well as any pending changes that did not reach the cloud.

Guest mode is a data-retention preference, not protection against a school administrator or malware observing an active session. It also does not guarantee deletion from browser backups, forensic recovery or other copies outside the database.

## Not implemented yet

- Device list, names and user-initiated revocation.
- New-device email notifications.
- A settings UI for changing an existing device's trust mode.
- Journal cloud sync, relay transport or filesystem-backed Markdown storage.
- End-to-end encryption of cloud-synchronised content.
