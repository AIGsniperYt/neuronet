#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"
REPO_ROOT="$(cd -- "$SCRIPT_DIR/../../.." && pwd)"
CACHE_HOME="${XDG_CACHE_HOME:-}"
if [ -z "$CACHE_HOME" ]; then CACHE_HOME="$HOME/.cache"; fi
BUILD_DIR="$CACHE_HOME/neuronet-desktop-qt/build"
BUILD_JOBS="$(printenv CMAKE_BUILD_PARALLEL_LEVEL || true)"
if [ -z "$BUILD_JOBS" ]; then BUILD_JOBS=2; fi

command -v cmake >/dev/null 2>&1 || {
  echo "CMake is missing. Install it with: sudo apt install cmake" >&2
  exit 1
}

pkg-config --exists Qt6Widgets Qt6Network Qt6WebChannel Qt6WebEngineWidgets || {
  echo "Qt 6 Widgets, Network or WebEngine development files are missing." >&2
  echo "Install them with: sudo apt install qt6-base-dev qt6-webengine-dev qt6-webchannel-dev" >&2
  exit 1
}

cmake -S "$SCRIPT_DIR" -B "$BUILD_DIR" \
  -DCMAKE_BUILD_TYPE=Release \
  -DNEURONET_REPO_ROOT="$REPO_ROOT"

cmake --build "$BUILD_DIR" --parallel "$BUILD_JOBS"

exec "$BUILD_DIR/neuronet-desktop" "$@"