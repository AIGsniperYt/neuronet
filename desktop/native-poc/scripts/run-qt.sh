#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"
POC_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
CACHE_HOME="$XDG_CACHE_HOME"
if [ -z "$CACHE_HOME" ]; then CACHE_HOME="$HOME/.cache"; fi
POC_CACHE="$CACHE_HOME/neuronet-native-poc"
BUILD_DIR="$POC_CACHE/build/qt"
BUILD_JOBS="$(printenv CMAKE_BUILD_PARALLEL_LEVEL || true)"
if [ -z "$BUILD_JOBS" ]; then BUILD_JOBS=2; fi

command -v cmake >/dev/null 2>&1 || {
  echo "CMake is missing. See desktop/native-poc/README.md." >&2
  exit 1
}
pkg-config --exists Qt6Widgets Qt6WebEngineWidgets || {
  echo "Missing Qt 6 Widgets / WebEngine development files. See desktop/native-poc/README.md." >&2
  exit 1
}

python3 "$SCRIPT_DIR/prepare_site.py"
mkdir -p "$POC_CACHE/build"
cmake -S "$POC_DIR/qt" -B "$BUILD_DIR" -DCMAKE_BUILD_TYPE=Release
cmake --build "$BUILD_DIR" --parallel "$BUILD_JOBS"

BIN="$BUILD_DIR/neuronet-native-poc-qt"
test -x "$BIN"
exec python3 "$SCRIPT_DIR/run_candidate.py" qt "$BIN"
