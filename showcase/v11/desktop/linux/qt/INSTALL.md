# Linux desktop installation and updates

Supported: Ubuntu/Kubuntu 24.04 and 26.04 on amd64.

## Install

Download and inspect the official bootstrap script, then run it as your normal user:

```bash
curl --fail --show-error --location https://aigsniperyt.github.io/neuronet/apt/install.sh -o neuronet-install.sh
less neuronet-install.sh
bash neuronet-install.sh
```

The script checks the distribution and architecture, verifies a pinned archive-key fingerprint, installs the key under `/usr/share/keyrings`, registers the correct Ubuntu-specific deb822 APT source, and installs `neuronet-desktop`.

## Updates

```bash
sudo apt update
sudo apt upgrade
```

No background updater or privileged daemon is installed. Both Ubuntu package builds and signed repository-index checks must pass before a versioned GitHub Release is published.

## Data safety

The Qt WebEngine profile (cookies, localStorage and IndexedDB) is stored in the user's home directory, outside the Debian package. The native host sets organization `AIGsniper` and application `NeuroNet`, so Qt's `QStandardPaths::AppLocalDataLocation` owns the profile independently of files under `/usr`. Package lifecycle scripts are prohibited from deleting user data. The Qt host currently serves the frontend from `http://127.0.0.1:4173`. This is the desktop app's current loopback web origin, not an inherent guarantee of stability or security. Its browser storage (including cookies, localStorage and IndexedDB) is origin-scoped: changing the scheme, host or port would create a different origin, and existing data would not automatically become available there.

Desktop browser storage is separate from Chrome/Firefox; installing the app does not migrate browser data. Cloud restore/sync must be verified independently.

## One-time archive signing setup

Create a dedicated archive-signing key on a trusted machine. The key does not expire automatically; keep an encrypted offline backup and never commit or leave an unprotected copy of it. The following commands restrict the exported file to your account. Treat it as a sensitive unencrypted export: upload its contents directly to the protected GitHub environment, keep an encrypted offline backup, then securely remove the working copy.

```bash
umask 077
gpg --batch --pinentry-mode loopback --passphrase '' --quick-generate-key "NeuroNet APT Archive" rsa3072 sign 0
FINGERPRINT="$(gpg --with-colons --list-keys 'NeuroNet APT Archive' | awk -F: '$1 == "fpr" { print $10; exit }')"
gpg --batch --pinentry-mode loopback --passphrase '' --armor --export-secret-keys "$FINGERPRINT" > neuronet-apt-signing-private.asc
printf '%s\n' "$FINGERPRINT"
chmod 600 neuronet-apt-signing-private.asc
```

In GitHub repository Settings → Environments, create an environment named `release`. Restrict its deployment branches/tags to the `v*` tag pattern, and add a required reviewer. If you are the only maintainer, decide whether you want to allow self-approval or nominate a second trusted reviewer.

In Settings → Environments → `release`, add:

- Environment secret `NEURONET_APT_SIGNING_KEY` containing the complete contents of `neuronet-apt-signing-private.asc`.
- Environment variable `NEURONET_APT_SIGNING_FINGERPRINT` containing the full uppercase primary fingerprint printed above.

Do not create these as repository-level Actions secrets or variables. If you previously created repository-level entries with these names, delete them after adding the environment-scoped replacements. The release job declares `environment: release`, so the signing credentials are withheld until that environment's protection rules are satisfied.

The private key is imported only by the release workflow; the public key and signed indexes are published. The workflow pins the fingerprint into the public bootstrap script. Do not delete the offline key backup. Rotate it deliberately, with a transition plan for already-installed clients.

## First-release acceptance

Before the first public release, install on clean Ubuntu/Kubuntu 24.04 and 26.04 systems, verify APT signature validation, then upgrade an existing installation and confirm sign-in, the Qt profile, IndexedDB data, launcher and app startup remain intact. Do not create a release tag until these checks and the Actions runs pass.


## Repository protection required before the first release

Create a repository ruleset for the default branch `main`: require changes through pull requests, require the relevant successful CI checks, block force pushes, and block branch deletion. Avoid requiring an additional human approval if you are the sole maintainer and that would prevent your own changes from merging. Do not add a GitHub Actions bypass to this ruleset.

For the `github-pages` environment used by the Pages workflow, restrict deployments to `main`.

The `showcase` and `apt-repo` branches are generated deployment data. Restrict manual updates and deletion on those branches too, but allow the GitHub Actions app to bypass the update restriction so the existing publishing workflows can write them. Do not grant that bypass on `main`.

Create a second tag ruleset matching `v*`: restrict tag creation, updates and deletion to you (or explicitly trusted release maintainers). The release workflow also rejects tags that do not point to a commit already reachable from `main`. Both controls matter: a tag can otherwise run workflow code from an unmerged branch and request access to the signing environment.

The GitHub Actions workflows pin external actions to full commit SHAs and separate build, showcase-write, and Pages-deployment permissions. Keep the signing key offline as well as in the protected environment; the offline copy is the recovery copy.
