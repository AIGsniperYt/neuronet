# NeuroNet native host comparison (experimental)

This directory contains two isolated native-host prototypes for the same staged NeuroNet frontend:

- tauri/: Rust + Tauri 2 + the system WebKitGTK webview.
- qt/: C++ + Qt 6 Widgets + Qt WebEngine (Chromium).

This comparison is complete: **Qt 6 Widgets + Qt WebEngine is the selected Linux desktop host**. The maintained implementation lives in `desktop/linux/qt/`, with Debian packaging in the same directory and CI in `.github/workflows/`. This directory is retained as a historical research record and reproducibility harness; it is not part of the application runtime or package build.

## Keep the goal in view

The objective is a pleasant, responsive, reasonably lightweight native home for NeuroNet's existing tools and future local-first companions. It is not to win a benchmark contest or optimise every millisecond. We want a host that keeps the existing SPA useful, offers sound native filesystem/media integration, supports independent windows, looks modern and remains maintainable.

CPU and memory numbers are evidence, not the objective. A small difference is not worth architectural churn if both hosts feel good. Compatibility, responsiveness, visual quality, window behaviour, native integration and long-term maintainability matter more than shaving off tiny fractions of a second.

The current app can animate its neural canvas when enabled. The POC uses fresh isolated profiles and the same default appearance in each host; do not change appearance settings between candidates. The new idle test distinguishes sustained work from transient startup activity. Do not infer a persistent CPU problem from the earlier short sample alone.

## Updated comparison method

Each host runs three fresh application launches:

1. Launch the native host and wait for NeuroNet's own startup overlay to report that the local workspace is ready.
2. Leave the UI untouched for 30 seconds so startup activity can settle.
3. Sample for 60 seconds at 2-second intervals.
4. On the third launch only, collect a 45-second interactive sample while opening the Memory tool, scrolling it and resizing the window.

The app is closed automatically after each repeat. This keeps the process clean and avoids making you manually relaunch it three times.

The harness records:
- Startup-to-NeuroNet-ready time for every repeat.
- Whole process-tree PSS (proportional set size) over time.
- Whole process-tree CPU as a percentage of one logical CPU for each sample interval (it can exceed 100% if multiple cores are used).
- Per-process PSS and CPU time series, with PID, process name and command line.
- Min/median/max distributions across observations for startup, idle and interactive phases.
- Host stdout/stderr logs and matching Intel Mesa/Haswell/Vulkan warning lines.

PSS is used instead of summed RSS because it apportions shared pages. The process-tree total can still miss helpers that are re-parented outside the host tree, so use it as a consistent comparison rather than perfect system-wide accounting.

## Interpreting the earlier CPU observation

The initial short run reported Tauri at 23.64% and Qt at 4.87% idle CPU. Those readings were taken shortly after startup over a short interval and should be treated as provisional. This version waits 30 seconds and samples a full minute. If Tauri's median CPU remains high across that settled period, it is worth investigating; if it drops substantially, it was likely dominated by transient startup activity. We do not assume either outcome in advance.

A previous Qt launch emitted an Intel Mesa warning mentioning Haswell and Vulkan. The runner captures matching output lines from each host. This is an environment/driver warning to record, not proof by itself that Qt is faulty. It matters if accompanied by rendering problems, fallback behaviour or persistently poor interaction.

## Isolation

- The frontend is copied to ~/.cache/neuronet-native-poc/site; source files are not patched.
- Google authentication and cloud sync are disabled in the staged copy. Do not sign in during this experiment.
- Each host has a separate webview profile/cache.
- Build products, staged source copies, logs, JSON results and time-series are all kept under ~/.cache/neuronet-native-poc.
- The journal repository and normal browser profile are not read or changed.
- The staged app uses an empty disposable browser database, not production NeuroNet data.
- clean.sh removes only the native-POC cache directory.

## Kubuntu dependencies

Run scripts/check-dependencies.sh first. On Ubuntu/Kubuntu 24.04, the combined development packages are:

~~~bash
sudo apt update
sudo apt install \
  build-essential cmake pkg-config curl wget file \
  libwebkit2gtk-4.1-dev libxdo-dev libssl-dev \
  libayatana-appindicator3-dev librsvg2-dev \
  qt6-base-dev qt6-webengine-dev
~~~

Tauri also needs Rust/Cargo. Install Rust using the official rustup instructions if it is not already present: https://www.rust-lang.org/tools/install

No Node.js, npm, Electron, Python virtualenv or global Tauri CLI is required.

## Run the comparison

Run from the isolated worktree:

~~~bash
./desktop/native-poc/scripts/run-tauri.sh
~~~

Let the three relaunches finish. On the third, open Memory, scroll and resize when prompted.

Then:

~~~bash
./desktop/native-poc/scripts/run-qt.sh
~~~

Repeat the same interaction in Qt. Run candidates sequentially, not simultaneously.

Build time is excluded. The measured startup is from native process launch to NeuroNet's own ready state. The first run includes initial creation of that host's disposable webview profile; all three runs are retained, with the median and later runs giving a better view of ordinary relaunches.

For a quick harness smoke test only, shorten timings:

~~~bash
NEURONET_POC_REPEATS=1 NEURONET_POC_SETTLE_SECONDS=2 NEURONET_POC_IDLE_SECONDS=8 \
NEURONET_POC_INTERACTIVE_SECONDS=10 \
  ./desktop/native-poc/scripts/run-tauri.sh
~~~

Do not use shortened timings for the real comparison.

## Result files

- ~/.cache/neuronet-native-poc/tauri-results.json
- ~/.cache/neuronet-native-poc/qt-results.json
- ~/.cache/neuronet-native-poc/logs/

The JSON contains all time-series samples and process details, not just final summaries.

## Decision

**Selected: Qt 6 Widgets + Qt WebEngine.** The settled-idle comparison showed substantially lower idle CPU use for Qt on the target Haswell/Kubuntu machine, while the existing SPA rendered and remained interactive. Tauri used less memory, but its measured idle CPU activity made Qt the better fit for this machine and the chosen native-host direction. The decision has been implemented and the Qt desktop package is now installed and tested on Ubuntu 26.04. Reopen this comparison only if a material platform or runtime change justifies reconsidering the host.

## Prototype scope limits

These prototypes are not the final desktop application. They intentionally omit the master toolbar, tray, global shortcut, filesystem bridge, media manager, multiple-tool window routing and data migration. Some of those capabilities remain future product milestones in the maintained Qt host.
