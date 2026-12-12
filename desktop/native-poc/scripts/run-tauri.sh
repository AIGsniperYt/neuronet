#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"
POC_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
CACHE_HOME="$XDG_CACHE_HOME"
if [ -z "$CACHE_HOME" ]; then CACHE_HOME="$HOME/.cache"; fi
POC_CACHE="$CACHE_HOME/neuronet-native-poc"
SOURCE_COPY="$POC_CACHE/source/tauri"
TARGET_DIR="$POC_CACHE/build/tauri-target"

command -v cargo >/dev/null 2>&1 || {
  echo "Rust/Cargo is missing. Install Rust with the official rustup instructions, then retry." >&2
  exit 1
}
pkg-config --exists webkit2gtk-4.1 || {
  echo "Missing WebKitGTK 4.1 development files. See desktop/native-poc/README.md." >&2
  exit 1
}

python3 "$SCRIPT_DIR/prepare_site.py"
mkdir -p "$POC_CACHE/source" "$POC_CACHE/build"
rm -rf "$SOURCE_COPY"
cp -a "$POC_DIR/tauri" "$SOURCE_COPY"

BUILD_JOBS="$(printenv CARGO_BUILD_JOBS || true)"
if [ -z "$BUILD_JOBS" ]; then BUILD_JOBS=2; fi
export CARGO_TARGET_DIR="$TARGET_DIR"
export CARGO_BUILD_JOBS="$BUILD_JOBS"
echo "Building Tauri release executable outside the repository (jobs: $CARGO_BUILD_JOBS)..."
cargo build --release --manifest-path "$SOURCE_COPY/src-tauri/Cargo.toml"

BIN="$TARGET_DIR/release/neuronet-native-poc-tauri"
test -x "$BIN"
exec python3 "$SCRIPT_DIR/run_candidate.py" tauri "$BIN"
