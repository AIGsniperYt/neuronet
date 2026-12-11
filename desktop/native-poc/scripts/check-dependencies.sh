#!/usr/bin/env bash
set -u

echo "=== NeuroNet native POC dependency check ==="
for command_name in git python3 cmake pkg-config cargo rustc; do
  if command -v "$command_name" >/dev/null 2>&1; then
    printf "%-12s %s\n" "$command_name" "$(command -v "$command_name")"
  else
    printf "%-12s MISSING\n" "$command_name"
  fi
done

echo
echo "=== Tauri / WebKitGTK ==="
if pkg-config --exists webkit2gtk-4.1; then
  pkg-config --modversion webkit2gtk-4.1
else
  echo "webkit2gtk-4.1 development package missing"
fi

echo
echo "=== Qt WebEngine ==="
for module in Qt6Widgets Qt6WebEngineWidgets; do
  if pkg-config --exists "$module"; then
    printf "%s: %s\n" "$module" "$(pkg-config --modversion "$module")"
  else
    printf "%s: MISSING\n" "$module"
  fi
done

echo
echo "If packages are missing on Kubuntu/Ubuntu 24.04, install:"
echo "sudo apt update && sudo apt install build-essential cmake pkg-config curl wget file \\"
echo "  libwebkit2gtk-4.1-dev libxdo-dev libssl-dev \\"
echo "  libayatana-appindicator3-dev librsvg2-dev qt6-base-dev qt6-webengine-dev"
