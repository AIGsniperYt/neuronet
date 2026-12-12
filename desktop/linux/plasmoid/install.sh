#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd -- "$(dirname -- "$0")" && pwd)"
MODE="${1:-install}"
command -v kpackagetool6 >/dev/null || { echo "kpackagetool6 not found; install KDE Plasma 6 tools." >&2; exit 1; }
command -v python3 >/dev/null || { echo "Python 3 not found." >&2; exit 1; }
case "$MODE" in
  install) kpackagetool6 --type Plasma/Applet --install "$HERE/package" ;;
  upgrade) kpackagetool6 --type Plasma/Applet --upgrade "$HERE/package" ;;
  *) echo "Usage: $0 [install|upgrade]" >&2; exit 2 ;;
esac
echo "Installed. Add NeuroNet Quick Capture from the KDE widget chooser."
