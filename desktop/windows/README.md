# NeuroNet for Windows

The Windows package uses the same Qt 6 desktop host and frontend as Linux.
It targets Windows 10/11 x64 with MSVC 2022 and Qt WebEngine.

## Build pipeline

The \`Qt Windows desktop package\` GitHub Actions workflow:

1. Builds the shared Qt host with Qt WebEngine and WebChannel.
2. Installs the app and frontend into a staging directory.
3. Runs \`windeployqt\` to collect the Qt runtime and WebEngine resources.
4. Adds the Microsoft-signed Visual C++ x64 runtime prerequisite and creates a
   per-user Inno Setup installer under LocalAppData/Programs.
5. Uploads an unsigned installer artifact for 14 days.

The installer uses a stable application ID so future signed releases can
upgrade the same installation. The Qt WebEngine profile and NeuroNet data live
in the user's application-data directory, outside the installation directory;
normal upgrades therefore replace program files without intentionally
removing the local database or browser profile. The uninstaller does not
contain a command to delete that profile.

## Current limitations

- CI artifacts are unsigned and are not production releases.
- No Windows installer is advertised in the stable update feed.
- In-app Windows installation is disabled until an Authenticode signing
  certificate is configured, its publisher identity is pinned in the app,
  and signature verification is tested on a clean Windows machine.
- The Linux KDE Discover handoff is not used on Windows.

Never treat an unsigned CI artifact as a trusted update or bypass Windows
SmartScreen or signature warnings.
