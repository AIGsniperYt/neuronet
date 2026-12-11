# NeuroNet native host comparison (experimental)

This directory contains two tiny native hosts for the same staged NeuroNet frontend:

- tauri/: Rust + Tauri 2 + the system WebKitGTK webview.
- qt/: C++ + Qt 6 Widgets + Qt WebEngine (Chromium).

This is an isolated experiment. It does not change src/, the Quick Capture plasmoid, the journal repository, or the production build. Do not merge either host into the application until the comparison is complete.

## What is compared

Both hosts:
1. Load the same checkout of NeuroNet, staged from the current Git working tree.
2. Use the same local HTTP origin on a temporary free port.
3. Use separate, disposable webview profiles under the user's cache directory.
4. Show the actual NeuroNet application in a normal resizable desktop window.
5. Report when NeuroNet's own startup overlay has completed.

The runner automatically records app-launch-to-NeuroNet-ready time, process-tree proportional set size (PSS), and idle CPU over a short sample. Results are stored outside the repository at $XDG_CACHE_HOME/neuronet-native-poc/results.jsonl (or ~/.cache/...).

The runner then leaves the window open so you can judge responsiveness, scrolling, resizing, input feel, rendering and visual correctness. Close the window to finish.

## Safety and isolation

- The site is copied to $XDG_CACHE_HOME/neuronet-native-poc/site; the repository is never patched.
- The staged copy disables Google authentication and cloud sync. Do not sign in during this experiment.
- Tauri and Qt use separate webview profiles and separate cache folders.
- Build products, Cargo's target directory, CMake's build directory and downloaded Rust crates are kept outside this repository.
- No files in the journal repository are read or changed.
- clean.sh removes only the named native-POC cache directory.

The staged app creates its own empty local browser database. It is not your normal browser profile and it is not your production NeuroNet data.

## Kubuntu prerequisites

Run scripts/check-dependencies.sh first. On Ubuntu/Kubuntu 24.04, the combined development dependencies are:

~~~bash
sudo apt update
sudo apt install \
  build-essential cmake pkg-config curl wget file \
  libwebkit2gtk-4.1-dev libxdo-dev libssl-dev \
  libayatana-appindicator3-dev librsvg2-dev \
  qt6-base-dev qt6-webengine-dev
~~~

The Qt WebEngine development package pulls in its Qt/Chromium runtime dependencies. These are system packages, not copied into this repository.

Tauri also needs a Rust toolchain. If rustc and cargo are missing, install Rust using the official rustup instructions: https://www.rust-lang.org/tools/install

No Node.js, npm, Electron, Python virtualenv, global Tauri CLI or globally installed Python packages are required.

## Build and run

Open a terminal in the NeuroNet frontend repository.

Tauri candidate:

~~~bash
./desktop/native-poc/scripts/run-tauri.sh
~~~

Close its window after trying the interface.

Qt candidate:

~~~bash
./desktop/native-poc/scripts/run-qt.sh
~~~

Close its window after trying the interface.

Each script stages the current checkout, builds into the user's cache, starts a temporary localhost server, runs the host and collects metrics. The first build will take longer because Rust/C++ dependencies need compiling; do not compare build time. Compare the time from launching the already-built application to the NeuroNet interface becoming ready.

Run the two candidates sequentially, not simultaneously.

## What to judge

The automatic results cover the basic numbers. The human comparison should be simple:

- Does the window appear promptly?
- How long until the NeuroNet launchpad is usable?
- Does the interface feel responsive when opening a tool, scrolling and resizing?
- Are fonts, graphics, canvas effects, dialogs and menus correct?
- Does the window feel visually native enough, without looking dated?
- Does anything crash, flicker or behave differently?

The engines are intentionally different: Tauri uses the installed WebKitGTK runtime; Qt WebEngine uses Qt's Chromium-based runtime. This is the comparison we want to make on the actual Kubuntu machine.

## Scope limits

This proof of concept is not the final desktop application. It has no toolbar, tray, global shortcut, filesystem bridge, media manager, multi-window tool routing or data migration. Those would bias the comparison and are deliberately postponed.

The winner is selected on overall suitability, not on one benchmark number. If neither has an obvious advantage, prefer Tauri for reusing the existing web application and using Rust for the future filesystem service; choose Qt only if its measured user experience or integration is materially better.
