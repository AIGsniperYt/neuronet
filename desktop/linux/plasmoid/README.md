# NeuroNet Quick Capture — KDE Plasma 6 prototype

A Plasma 6 panel widget with a global shortcut and a local Markdown writer.

## What it does

- Panel icon and expanded popup.
- Set the global shortcut from the widget's built-in **Configure → Shortcuts** page. The Windows key is called **Meta** by KDE (for example, Win+Shift+N).
- Focuses the input when opened.
- Enter saves; Shift+Enter inserts a newline.
- Pin keeps the popup open when focus changes.
- Every capture becomes a separate Markdown file.
- Works offline; no database or cloud connection is involved.

## Storage

By default, captures are written under `~/NeuroNet/inbox/YYYY/MM/DD/`. You can change the destination in the widget's **Configure → Storage** settings and choose the root of any local Markdown repository (for example, your local clone of `AIGsniperYt/journal`). NeuroNet writes new captures under that repository's `inbox/YYYY/MM/DD/` folder. Changing the destination affects future captures only; existing files are not moved.

Each Markdown file contains YAML frontmatter (UUID, timestamp, unprocessed status, type and source), followed by the original text. The widget creates captures only; it does not scan, move, rename or delete existing records.

## Requirements

- KDE Plasma 6 and Python 3.
- `kpackagetool6` for installation and the Plasma5Support QML module for launching the writer.
- `plasma-sdk` is optional and provides `plasmoidviewer` for previewing.

On Kubuntu, install the development/compatibility tools if missing:

```bash
sudo apt install plasma-sdk qml6-module-org-kde-plasma-plasma5support qml6-module-qtquick-dialogs
```

## Install on Kubuntu

From the NeuroNet repository root:

```bash
chmod +x desktop/linux/plasmoid/install.sh desktop/linux/plasmoid/uninstall.sh
./desktop/linux/plasmoid/install.sh
```

Right-click the KDE panel, enter Edit Mode, choose Add Widgets, search for
NeuroNet Quick Capture and add it. Right-click the panel widget and open **Configure → Shortcuts** to assign a key combination. KDE calls the Windows key **Meta**.

## Preview

```bash
sudo apt install plasma-sdk
plasmoidviewer -a desktop/linux/plasmoid/package
```

Use the actual panel installation for the most representative shortcut test.

## Test the Markdown writer

```bash
python3 -m unittest discover -s desktop/linux/plasmoid/tests -p 'test_*.py' -v
printf 'hello from NeuroNet\\n' | python3 desktop/linux/plasmoid/package/contents/code/save_capture.py --stdin
```

Inspect the selected repository's `inbox/` folder in Dolphin or VS Code. If no destination is configured, the default is `~/NeuroNet/inbox/`.

## Upgrade and uninstall

```bash
./desktop/linux/plasmoid/install.sh upgrade
./desktop/linux/plasmoid/uninstall.sh
```

Uninstalling the widget does not remove the configured repository or any captures.

## Current status

The widget is installed and actively used on the maintainer's Kubuntu system. Saving captures to a configured repository folder has been confirmed in regular use. The core capture-and-write path is established; remaining work is polish and integration with NeuroNet triage. Do not treat this as an untested prototype or replace the working storage path during that work.

The checklist below records additional behaviours to verify when making changes:

- [ ] Widget appears in KDE's widget chooser and can be added to the panel.
- [ ] Clicking the icon opens the popup.
- [ ] Shortcut summons it while another application is focused.
- [ ] Input receives focus immediately.
- [x] Enter saves and closes; Shift+Enter inserts a newline (basic capture workflow confirmed).
- [x] Captures are saved to the configured repository folder.
- [ ] Exact text and metadata are checked after edge-case captures.
- [ ] Pinning keeps popup open when switching applications.
- [ ] Widget remains installed after logging out and back in.

## Prototype limitations

No resident daemon, notification scheduler, task/journal triage, cloud sync or
archive browser yet. The helper launches for each save; Plasma must be running.
This has been exercised in regular use on the maintainer's Kubuntu system. Further acceptance checks should focus on edge cases and regressions as polish and triage integration are developed.
