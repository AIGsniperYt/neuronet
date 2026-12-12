# NeuroNet native desktop host (Qt)

This is the first real Linux desktop host, built around the existing NeuroNet
frontend rather than a second implementation of its tools.

## Current scope

- C++ and Qt 6 Widgets provide the native application window.
- Qt WebEngine (Chromium) displays the existing root \`index.html\`.
- A small read-only HTTP server runs inside the application and serves only
  files beneath the selected frontend directory.
- Top-level external links open in the system browser; external frames are
  blocked so they cannot inherit the native WebChannel.
- The server binds to \`127.0.0.1:4173\`; it does not listen on the LAN.
- A persistent Qt WebEngine profile stores this app's cookies, localStorage
  and IndexedDB separately from normal browser profiles.
- Browser popups are hosted in native windows, and downloads use a native
  save dialog.
- A narrow Qt WebChannel bridge delegates Google desktop sign-in to the native
  host using the system browser, a random loopback callback and PKCE S256.
- The application can use the source checkout during development or the
  frontend files installed under \`share/neuronet/frontend\`.

It does not yet add a tray icon, global shortcut, workspace/media filesystem
bridge, independent tool windows, automatic browser-data migration or a
packaged installer.

## Build and run on Kubuntu

Install the development dependencies:

\`\`\`bash
sudo apt update
sudo apt install build-essential cmake pkg-config qt6-base-dev qt6-webengine-dev qt6-webchannel-dev
\`\`\`

From the repository root:

\`\`\`bash
./desktop/linux/qt/run.sh
\`\`\`

The build directory and CMake cache are kept under
\`~/.cache/neuronet-desktop-qt/build\`, not inside the repository.

To use another checkout:

\`\`\`bash
./desktop/linux/qt/run.sh --frontend-dir /absolute/path/to/neuronet
\`\`\`

Close any previous native-host POC server before launching: the application
reserves port 4173 for its stable local origin.

## Data separation and sign-in

The embedded browser profile is stored beneath Qt's
\`QStandardPaths::AppLocalDataLocation\` for the AIGsniper / NeuroNet
application. It is intentionally separate from Chrome/Brave and from any
other browser profile.

Consequently, this app starts with its own IndexedDB database and local
preferences. It does **not** read, overwrite or migrate the data in your
existing browser. Do not assume your browser's existing local data is already
available here.

The stable origin is \`http://127.0.0.1:4173\`. Keeping the same host and port
is important because browser storage is origin-scoped. Do not change the port
casually after using the app.

Do not attempt Google sign-in from this embedded-WebEngine prototype. The
existing frontend uses Google Identity Services inside the embedded page, but
Google's OAuth policies prohibit directing authorization requests to an
application-controlled embedded user-agent. A desktop app must instead launch
the user's system browser and use the Desktop-app OAuth flow with PKCE and a
loopback callback. This requires a native sign-in bridge and likely a matching
backend exchange path; neither is implemented yet.

The app can currently be tested in local guest/offline mode. Cloud sync also
remains unverified because the backend must explicitly accept requests from
the local origin. No existing browser database should be cleared as part of
this work.

## Security boundary

The local server accepts only GET and HEAD, validates the Host header, rejects
paths that resolve outside the frontend directory (including symlink escapes),
and binds only to the IPv4 loopback interface. It has no file-write endpoint
and is not a general-purpose file server. The native filesystem bridge will be
designed separately rather than exposing arbitrary paths over HTTP.

## Next milestones

1. Build and launch on the target Kubuntu machine; fix any Qt/WebEngine
   compatibility issues found there.
2. Verify first-run local storage, restart persistence and responsive resizing.
3. Merge and deploy the backend desktop OAuth exchange, create a Google Desktop
   OAuth client, and set `GOOGLE_DESKTOP_CLIENT_ID` in Render.
4. Test the native system-browser sign-in and verify account switching and
   cloud sync from the native profile.
5. Add a narrow, permission-conscious native filesystem service for the shared
   NeuroNet workspace; keep binary media out of IndexedDB and cloud sync.
6. Add KDE integration (launcher/tray/shortcut) only after the core host works.