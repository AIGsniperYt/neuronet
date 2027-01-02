# NeuroNet

NeuroNet is a connected learning workspace for organising study, tracking topics, practising with questions, recording mistakes and reviewing progress.

- **Latest desktop release:** [v0.2.0](https://github.com/AIGsniperYt/neuronet/releases/tag/v0.2.0)
- **Showcase:** https://aigsniperyt.github.io/neuronet/showcase/
- **Source repository:** https://github.com/AIGsniperYt/neuronet

## Install on Ubuntu / Kubuntu

The native Linux desktop app is available for **Ubuntu/Kubuntu 24.04 and 26.04 (64-bit amd64)**.

Open a terminal and run:

```bash
curl -fsSL https://aigsniperyt.github.io/neuronet/apt/install.sh -o neuronet-install.sh
bash neuronet-install.sh
```

The installer checks that the system is supported, verifies the repository signing-key fingerprint, configures the signed NeuroNet APT repository and installs the desktop application. Run it as your normal user; it requests administrator permission when needed.

You can also download the packages directly:

- [Ubuntu/Kubuntu 26.04 — amd64](https://github.com/AIGsniperYt/neuronet/releases/download/v0.2.0/neuronet-ubuntu-26.04-amd64.deb)
- [Ubuntu/Kubuntu 24.04 — amd64](https://github.com/AIGsniperYt/neuronet/releases/download/v0.2.0/neuronet-ubuntu-24.04-amd64.deb)

After installation, launch **NeuroNet** from your application menu, or run:

```bash
neuronet-desktop
```

## Update

NeuroNet uses Ubuntu's normal APT package management. Once the repository is configured, update it with:

```bash
sudo apt update
sudo apt upgrade
```

No background updater or privileged update daemon is installed. New published desktop packages are delivered through the signed APT repository.

To remove the application:

```bash
sudo apt remove neuronet-desktop
```

Removing the package does not remove the app's browser profile or local learning data stored in your home directory. Do not manually delete that profile as part of an ordinary uninstall or upgrade.

## Data and account notes

The native desktop app uses its own persistent Qt WebEngine profile. Its local browser storage is separate from Chrome, Firefox and other browser profiles; installing NeuroNet does not automatically import data from another browser. Google sign-in and cloud synchronisation are separate capabilities, and cloud restoration should be confirmed before relying on another device as a backup.

Package upgrades are designed to leave the user profile in place. Keep your account sign-in and cloud sync in working order, and do not clear the profile to troubleshoot routine updates.

## Build from source

The Linux desktop host is built with Qt 6 and CMake. For development dependencies and local build instructions, see [the Qt desktop host guide](desktop/linux/qt/README.md). KDE Quick Capture has its own guide at [desktop/linux/plasmoid/README.md](desktop/linux/plasmoid/README.md).

## License and reuse

Copyright © 2026 AIGsniper. All rights reserved. This repository is publicly viewable; reuse or redistribution of its code and assets requires the author's explicit permission.
