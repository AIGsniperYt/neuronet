#!/usr/bin/env bash
set -euo pipefail
kpackagetool6 --type Plasma/Applet --remove org.aigsniper.neuronet.quickcapture
echo "Widget removed. ~/NeuroNet captures were not deleted."
