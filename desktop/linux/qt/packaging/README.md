# NeuroNet Linux desktop package

The first distributable target is a native Debian installer for Kubuntu and
Ubuntu 24.04 and 26.04 on x86-64. Each release is built on its target Ubuntu
version so its Qt runtime dependency names match that release. It is intended
for ordinary desktop users; they do not need Git, CMake, a compiler or Qt
development packages.

## What the package contains

- The native Qt desktop executable.
- The exact NeuroNet frontend snapshot used for that release.
- A KDE / desktop application launcher entry and the existing NeuroNet 512×512 application icon. The Qt window loads that exact installed PNG rather than performing an independent theme lookup.
- Debian dependency metadata for the Qt runtime libraries and the Qt WebEngine
  helper process. Discover or APT should resolve these dependencies.

The package installs the frontend under /usr/share/neuronet/frontend. The
native host already checks this location when no development checkout is
available. User data remains in Qt's per-user application-data directory and
is not part of the package, so updating or uninstalling the application does
not intentionally delete the user's NeuroNet workspace.

## Testing a CI package

The Qt Linux desktop package workflow builds separate .deb packages for
Ubuntu 24.04 and 26.04 and uploads them as short-lived GitHub Actions
artifacts. Choose the artifact matching your Ubuntu release. Open the .deb
with Discover to install it; the app should then appear in the application
launcher as NeuroNet.

The launcher references the icon by its hicolor theme name (`neuronet`); the Qt host locates the same file from the shared data directory and applies it as the application and window icon. The desktop-file identity is also explicitly set to `neuronet` for window-manager association.

These are testing artifacts; this workflow does not publish a public release
or configure automatic updates yet.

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
