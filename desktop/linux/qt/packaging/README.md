# NeuroNet Linux desktop package

The first distributable target is a native Debian installer for Kubuntu and
Ubuntu 24.04 or newer on x86-64. It is intended for ordinary desktop users;
they do not need Git, CMake, a compiler or Qt development packages.

## What the package contains

- The native Qt desktop executable.
- The exact NeuroNet frontend snapshot used for that release.
- A KDE / desktop application launcher entry and scalable app icon.
- Debian dependency metadata for the Qt runtime libraries and the Qt WebEngine
  helper process. Discover or APT should resolve these dependencies.

The package installs the frontend under /usr/share/neuronet/frontend. The
native host already checks this location when no development checkout is
available. User data remains in Qt's per-user application-data directory and
is not part of the package, so updating or uninstalling the application does
not intentionally delete the user's NeuroNet workspace.

## Testing a CI package

The Qt Linux desktop package workflow builds a .deb and uploads it as a
short-lived GitHub Actions artifact. Download the artifact, open the .deb
with Discover, and install it. The app should then appear in the application
launcher as NeuroNet.

This first packaging milestone creates test artifacts; it does not publish a
public release or configure automatic updates yet.

## Release and update direction

A versioned release should publish the .deb as a GitHub Release asset. A new
package is required whenever the frontend snapshot changes, even if the C++
binary is unchanged. CMake's incremental build avoids recompiling unchanged
native sources. A later updater can check releases and hand the package to the
system's trusted package installer rather than silently replacing executable
files itself.

## Developer build

The normal checkout workflow remains ./desktop/linux/qt/run.sh. That is for
development only. End users install the packaged .deb.
