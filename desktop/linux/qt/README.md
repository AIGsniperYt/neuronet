# NeuroNet native desktop host (Qt)

This is the Linux desktop host for the existing NeuroNet frontend. It runs the
same SPA and tools in a native Qt window rather than maintaining a second UI.

## Current scope

- Qt 6 Widgets provides the resizable native application window.
- Qt WebEngine (Chromium) displays the existing root `index.html`.
- An in-process read-only HTTP server serves files below the selected frontend directory.
- The server binds to `127.0.0.1:4173` only; it does not listen on the LAN.
- A persistent Qt WebEngine profile stores this app's cookies, localStorage and IndexedDB separately from normal browser profiles.
- Browser popups use native windows and downloads use a native save dialog.
- A restricted Qt WebChannel bridge delegates Google sign-in to the system browser using a Desktop OAuth client, a random loopback callback and PKCE S256.
- External top-level links open in the system browser; external frames are blocked from inheriting the native WebChannel.
- The application can use the source checkout during development or installed files under `share/neuronet/frontend`.

The Linux host is published as a Debian package for Ubuntu/Kubuntu 24.04 and
26.04 on x86-64. Release v0.1.3 is available from the GitHub Releases page and
the signed NeuroNet APT repository. The package has been installed and
exercised on the maintainer's Ubuntu 26.04/Kubuntu system. A clean virtual
machine install-and-upgrade acceptance test remains outstanding.

When a newer signed APT-backed release is detected, the in-app notice can open
KDE Discover directly on its Updates page. Discover remains responsible for
refreshing package metadata, showing the proposed transaction, requesting
administrator authorisation and applying the update. NeuroNet does not run
APT commands, download packages itself or bypass package-manager locks. If
Discover is unavailable, the notice explains how to open its Updates page
manually. This handoff is implemented but still needs a real Kubuntu desktop
acceptance test.

It does not yet add a tray icon, global shortcut, workspace/media filesystem
bridge, independent tool windows or automatic browser-data migration.

## Build and run on Kubuntu

Install the development dependencies:

```bash
sudo apt update
sudo apt install build-essential cmake pkg-config qt6-base-dev qt6-webengine-dev qt6-webchannel-dev
```

From the repository root:

```bash
./desktop/linux/qt/run.sh
```

The build directory and CMake cache are kept under
`~/.cache/neuronet-desktop-qt/build`, not inside the repository.

To use another checkout:

```bash
./desktop/linux/qt/run.sh --frontend-dir /absolute/path/to/neuronet
```

Close any previous native-host POC server before launching: the application
reserves port 4173 for its stable local origin.

## Data separation

The embedded browser profile is stored beneath Qt's
`QStandardPaths::AppLocalDataLocation` for the AIGsniper / NeuroNet
application. It is intentionally separate from Chrome/Brave and from any
other browser profile.

Consequently, this app starts with its own IndexedDB database and local
preferences. It does **not** read, overwrite or migrate the data in your
existing browser. Do not assume your browser's existing local data is already
available here.

The stable origin is `http://127.0.0.1:4173`. Keeping the same host and port
is important because browser storage is origin-scoped. Do not change the port
casually after using the app.

## Google sign-in setup

Native Google sign-in is implemented in the Qt host and the backend. It uses
Google's Desktop-app OAuth flow: the app opens the system browser, receives
the callback on a temporary IPv4 loopback port, verifies `state`, and uses
PKCE S256 when exchanging the authorization code. The app does not embed
Google Identity Services in Qt WebEngine.

Before signing in:

1. In Google Cloud, create a separate OAuth client with application type
   **Desktop app**. Keep the existing NeuroNet web OAuth client unchanged.
2. In the Render `neuronet-backend` service, add the environment variable
   `GOOGLE_DESKTOP_CLIENT_ID` with the Desktop client's **Client ID**.
3. Save the environment change and wait for the Render redeploy to finish.

Only the public Desktop Client ID is needed. Do not put the Desktop client
secret in the Qt app, frontend repository or this configuration; the native
flow uses PKCE as a public client. Keep the existing web OAuth Client ID and
web client secret unchanged.

If the Google consent screen is in Testing mode, the Google account used for
the test must be listed as a test user. Once the backend redeploy is live,
launch NeuroNet and choose Google sign-in. The system browser should open;
complete the Google flow there and return to the desktop app.

## Cloud sync

Google sign-in and cloud sync are separate capabilities. The native host uses
the same authenticated backend API as the web app, and the backend permits
the local `127.0.0.1` origin. Cloud sync still depends on the separate
Cloudflare Worker/D1 configuration being healthy. A successful sign-in alone
does not prove that cloud sync is configured or that data has synced.

No existing browser database should be cleared or migrated as part of this
work. Test with a disposable item first and verify it appears where expected
before relying on cross-device sync.

## Security boundary

The local server accepts only GET and HEAD, validates the Host header, rejects
paths that resolve outside the frontend directory (including symlink escapes),
and binds only to the IPv4 loopback interface. It has no file-write endpoint
and is not a general-purpose file server. The native filesystem bridge will be
designed separately rather than exposing arbitrary paths over HTTP.

## Next milestones

1. **Completed:** first native Google sign-in and launch confirmed on the maintainer's Ubuntu 26.04/Kubuntu system.
2. Verify account persistence, sign-out/account switching and the native profile's data separation across longer-term use.
3. Verify cross-device cloud sync independently after confirming the Cloudflare Worker/D1 health check.
4. Add a narrow, permission-conscious native filesystem service for the shared NeuroNet workspace; keep binary media out of IndexedDB and cloud sync.
5. Add optional KDE tray and global-shortcut integration after the core host's account, storage and sync behaviour is dependable. The packaged application already includes a desktop launcher.
