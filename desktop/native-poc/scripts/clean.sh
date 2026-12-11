#!/usr/bin/env bash
set -euo pipefail

CACHE_HOME="$XDG_CACHE_HOME"
if [ -z "$CACHE_HOME" ]; then CACHE_HOME="$HOME/.cache"; fi
TARGET="$CACHE_HOME/neuronet-native-poc"

echo "This removes only the experimental native-POC cache:"
echo "  $TARGET"
echo "It does not touch the NeuroNet repository, browser profiles or journal repository."
read -r -p "Remove it? [y/N] " answer
case "$answer" in
  y|Y|yes|YES) rm -rf -- "$TARGET"; echo "POC cache removed." ;;
  *) echo "Cancelled." ;;
esac
