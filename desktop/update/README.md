# Desktop update metadata

The source baseline is `stable.json`; its contract is defined by
`manifest.schema.json`. Release automation publishes a release-specific copy at
`https://aigsniperyt.github.io/neuronet/apt/update/stable.json`. The feed is
deliberately metadata-only: it never contains
commands, scripts, arbitrary download URLs, or instructions for running
unverified code.

## Current support

- Linux: Ubuntu/Kubuntu 24.04 and 26.04, amd64, through the existing signed APT
  repository. The native Qt app opens KDE Discover's Updates page; Discover
  owns the APT transaction and administrator authorisation. NeuroNet never
  downloads or executes package files itself.
- Windows: not listed until a Windows installer exists and its Authenticode
  signing and clean-machine upgrade path have been verified.

## Compatibility and safety

- `schemaVersion` is the manifest format version, independent of the app
  version.
- `version` is the semantic desktop release version without the Git tag's
  leading `v`.
- The app must compare semantic versions, not strings.
- A manifest may advertise only platforms and distributions that have
  installable, verified release artifacts.
- Linux update installation remains under APT's control so repository
  signatures, package locks and administrator authorisation are preserved.
- A future Windows entry must contain a SHA-256 digest and require a valid
  Authenticode signature before the installer is launched.
- Fetch the feed over HTTPS with bounded timeouts. Treat all response content
  as untrusted input and validate it against the schema before displaying or
  acting on it.
- A failed check must never block launch, change local data, or prevent the
  user from continuing offline.

The checked-in baseline reflects release `v0.1.3`. The release workflow
regenerates the deployed feed from the actual tag and only advertises platforms
whose installers were built and validated in that release. This metadata work
includes the in-app availability notice and KDE Discover handoff. The handoff
has passed automated interface tests and native compilation; a real Kubuntu
interactive update acceptance test remains outstanding.
