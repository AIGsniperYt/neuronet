# NeuroNet on Linux

Linux desktop integrations live here, separately from the browser application
and its IndexedDB/cloud-sync implementation.

- [Qt 6 native desktop host](qt/README.md)
- [KDE Plasma 6 Quick Capture prototype](plasmoid/README.md)

The Qt host embeds the existing NeuroNet SPA in Qt WebEngine, with its own
persistent browser profile and a loopback-only local frontend server. Its
current development build instructions and data-isolation notes are in
\`qt/README.md\`.

Quick Capture remains a separate, deliberately small KDE plasmoid. It writes
independent Markdown captures under \`~/NeuroNet/inbox/\`; it does not become
the desktop host or a second NeuroNet database.