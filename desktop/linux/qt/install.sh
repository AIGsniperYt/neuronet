#!/usr/bin/env bash
set -euo pipefail
REPO_ROOT="https://aigsniperyt.github.io/neuronet/apt"
KEYRING="/usr/share/keyrings/neuronet-archive-keyring.gpg"
SOURCE_FILE="/etc/apt/sources.list.d/neuronet.sources"
EXPECTED_FINGERPRINT="__NEURONET_APT_SIGNING_FINGERPRINT__"
fail() { printf 'NeuroNet installer: %s\n' "$*" >&2; exit 1; }
[[ "$(id -u)" -ne 0 ]] || fail "Run as your normal user; sudo is requested when needed."
command -v dpkg >/dev/null || fail "Ubuntu/Kubuntu with dpkg is required."
[[ "$(dpkg --print-architecture)" == "amd64" ]] || fail "Only amd64 systems are supported."
. /etc/os-release
[[ "$ID" == "ubuntu" ]] || fail "Only Ubuntu and Kubuntu are supported."
case "$VERSION_ID" in 24.04|26.04) ;; *) fail "Supported Ubuntu versions: 24.04 and 26.04." ;; esac
sudo -v
sudo apt-get update
sudo apt-get install --yes ca-certificates curl gnupg
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
curl --fail --silent --show-error --location "$REPO_ROOT/neuronet-archive-keyring.asc" -o "$tmp/archive.asc"
actual_fingerprint="$(gpg --batch --show-keys --with-colons "$tmp/archive.asc" | awk -F: '$1 == "fpr" { print $10; exit }')"
[[ -n "$actual_fingerprint" ]] || fail "Could not read repository signing-key fingerprint."
[[ "$EXPECTED_FINGERPRINT" != "__NEURONET_APT_SIGNING_FINGERPRINT__" ]] || fail "Repository signing key has not been pinned by the maintainer."
[[ "$actual_fingerprint" == "$EXPECTED_FINGERPRINT" ]] || fail "Signing-key fingerprint mismatch; refusing installation."
# Never overwrite files that may belong to another repository or installation.
if sudo test -e "$KEYRING"; then
  existing_fingerprint="$(sudo gpg --batch --show-keys --with-colons "$KEYRING" 2>/dev/null | awk -F: '$1 == "fpr" { print $10; exit }' || true)"
  [[ "$existing_fingerprint" == "$EXPECTED_FINGERPRINT" ]] || fail "An unrelated or differently signed keyring already exists at $KEYRING; refusing to overwrite it."
fi
REPO_URI="$REPO_ROOT/ubuntu-$VERSION_ID"
EXPECTED_SOURCE="$(printf 'Types: deb\\nURIs: %s\\nSuites: ./\\nArchitectures: amd64\\nSigned-By: %s\\n' "$REPO_URI" "$KEYRING")"
if sudo test -e "$SOURCE_FILE"; then
  existing_source="$(sudo cat "$SOURCE_FILE")"
  [[ "$existing_source" == "$EXPECTED_SOURCE" ]] || fail "An existing APT source file at $SOURCE_FILE does not match NeuroNet's expected configuration; refusing to overwrite it."
fi
gpg --batch --yes --dearmor --output "$tmp/neuronet-archive-keyring.gpg" "$tmp/archive.asc"
sudo install -D -o root -g root -m 0644 "$tmp/neuronet-archive-keyring.gpg" "$KEYRING"
REPO_URI="$REPO_ROOT/ubuntu-$VERSION_ID"
printf 'Types: deb\nURIs: %s\nSuites: ./\nArchitectures: amd64\nSigned-By: %s\n' "$REPO_URI" "$KEYRING" | sudo tee "$SOURCE_FILE" >/dev/null
sudo apt-get update
sudo apt-get install --yes neuronet-desktop
printf '\nNeuroNet is installed. Future updates use your normal Ubuntu updates:\n  sudo apt update && sudo apt upgrade\n'
printf 'Your Qt WebEngine profile and local data remain in your home directory during package upgrades.\n'
