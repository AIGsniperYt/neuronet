#!/usr/bin/env python3
"""Serve the staged frontend, run one native host, and collect lightweight metrics."""
from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs

CACHE_HOME = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")).expanduser()
POC_CACHE = CACHE_HOME / "neuronet-native-poc"
SITE = POC_CACHE / "site"
PORT = 4173
READY_TIMEOUT_SECONDS = 90
SAMPLE_SECONDS = 5.0
SAMPLE_INTERVAL = 0.5

class State:
    ready = threading.Event()
    ready_host = None
    ready_payload = None
    ready_ns = None

state = State()

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, format, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path != "/__poc/ready":
            self.send_error(404)
            return
        try:
            length = min(int(self.headers.get("Content-Length", "0")), 8192)
            raw = self.rfile.read(length)
            payload = json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            payload = {}
        query = parse_qs(parsed.query)
        state.ready_host = (query.get("host") or [payload.get("host", "unknown")])[0]
        state.ready_payload = payload
        state.ready_ns = time.monotonic_ns()
        state.ready.set()
        self.send_response(204)
        self.end_headers()

def process_snapshot(root_pid: int):
    """Return PSS (KiB) and CPU ticks for the root process and descendants."""
    proc_rows = {}
    try:
        names = [name for name in os.listdir("/proc") if name.isdigit()]
    except OSError:
        return 0, 0

    for name in names:
        pid = int(name)
        try:
            stat = Path("/proc", name, "stat").read_text()
            tail = stat[stat.rfind(")") + 2:].split()
            ppid = int(tail[1])
            cpu_ticks = int(tail[11]) + int(tail[12])
            proc_rows[pid] = (ppid, cpu_ticks)
        except (OSError, ValueError, IndexError):
            continue

    children = {}
    for pid, (ppid, _) in proc_rows.items():
        children.setdefault(ppid, []).append(pid)

    members = []
    stack = [root_pid]
    seen = set()
    while stack:
        pid = stack.pop()
        if pid in seen:
            continue
        seen.add(pid)
        if pid in proc_rows:
            members.append(pid)
        stack.extend(children.get(pid, []))

    pss_kib = 0
    cpu_ticks_total = 0
    for pid in members:
        cpu_ticks_total += proc_rows[pid][1]
        try:
            for line in Path("/proc", str(pid), "smaps_rollup").read_text().splitlines():
                if line.startswith("Pss:"):
                    pss_kib += int(line.split()[1])
                    break
        except (OSError, ValueError, IndexError):
            pass
    return pss_kib, cpu_ticks_total

def main():
    if len(sys.argv) < 3:
        raise SystemExit("Usage: run_candidate.py <tauri|qt> <executable> [args...]")
    host = sys.argv[1]
    command = sys.argv[2:]
    if host not in {"tauri", "qt"}:
        raise SystemExit("Host must be 'tauri' or 'qt'.")
    if not SITE.is_dir():
        raise SystemExit(f"Staged site not found: {SITE}. Run prepare_site.py first.")
    if not Path(command[0]).is_file():
        raise SystemExit(f"Build executable not found: {command[0]}")

    POC_CACHE.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()

    env = os.environ.copy()
    env["NEURONET_POC_URL"] = f"http://127.0.0.1:{PORT}/"
    env["NEURONET_POC_HOST"] = host
    if host == "tauri":
        # Tauri/WebKitGTK's XDG-backed application data and cache are redirected
        # into this experiment. The runner's own results remain in POC_CACHE.
        env["XDG_DATA_HOME"] = str(POC_CACHE / "tauri" / "data-home")
        env["XDG_CACHE_HOME"] = str(POC_CACHE / "tauri" / "cache-home")
        Path(env["XDG_DATA_HOME"]).mkdir(parents=True, exist_ok=True)
        Path(env["XDG_CACHE_HOME"]).mkdir(parents=True, exist_ok=True)

    print(f"Candidate: {host.upper()}")
    print(f"Frontend: {env['NEURONET_POC_URL']}")
    print("Profile: disposable, isolated from the normal browser and production data")
    print("Waiting for NeuroNet's local-workspace startup overlay to finish...")

    started_ns = time.monotonic_ns()
    process = subprocess.Popen(command, env=env)
    metrics = {
        "host": host,
        "command": command[0],
        "launch_started_unix": time.time(),
        "ready": False,
    }

    try:
        deadline = time.monotonic() + READY_TIMEOUT_SECONDS
        while time.monotonic() < deadline and process.poll() is None:
            if state.ready.wait(0.2):
                break

        if not state.ready.is_set():
            raise RuntimeError(
                f"The {host} window did not report NeuroNet ready within "
                f"{READY_TIMEOUT_SECONDS}s. Check the app window and terminal output."
            )

        ready_ns = state.ready_ns or time.monotonic_ns()
        startup_ms = (ready_ns - started_ns) / 1_000_000
        metrics.update({
            "ready": True,
            "startup_ms": round(startup_ms, 1),
            "page": state.ready_payload,
        })
        print(f"\nNeuroNet ready: {startup_ms / 1000:.2f}s from host launch.")
        print("Collecting a short idle sample...")

        time.sleep(1.0)
        samples = []
        first_cpu = None
        last_cpu = None
        first_sample_ns = None
        last_sample_ns = None
        end_sample = time.monotonic() + SAMPLE_SECONDS
        while time.monotonic() < end_sample and process.poll() is None:
            sample_ns = time.monotonic_ns()
            pss, cpu_ticks = process_snapshot(process.pid)
            samples.append(pss)
            if first_cpu is None:
                first_cpu = cpu_ticks
                first_sample_ns = sample_ns
            last_cpu = cpu_ticks
            last_sample_ns = sample_ns
            time.sleep(SAMPLE_INTERVAL)

        if samples:
            ordered = sorted(samples)
            metrics["median_tree_pss_mib"] = round(ordered[len(ordered) // 2] / 1024, 1)
            metrics["peak_tree_pss_mib"] = round(max(samples) / 1024, 1)
        if first_cpu is not None and last_cpu is not None and last_sample_ns > first_sample_ns:
            elapsed = (last_sample_ns - first_sample_ns) / 1_000_000_000
            ticks_per_second = os.sysconf("SC_CLK_TCK")
            metrics["idle_cpu_percent_of_one_core"] = round(
                max(0, last_cpu - first_cpu) / ticks_per_second / elapsed * 100, 2
            )

        results_path = POC_CACHE / "results.jsonl"
        with results_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(metrics, ensure_ascii=False) + "\n")

        print("\nAutomatic sample:")
        print(f"  Startup to usable NeuroNet: {metrics.get('startup_ms', 'n/a')} ms")
        print(f"  Median process-tree PSS:     {metrics.get('median_tree_pss_mib', 'n/a')} MiB")
        print(f"  Peak process-tree PSS:       {metrics.get('peak_tree_pss_mib', 'n/a')} MiB")
        print(f"  Idle CPU (one-core scale):   {metrics.get('idle_cpu_percent_of_one_core', 'n/a')}%")
        print(f"  Results: {results_path}")
        print("\nUse the window briefly: open one or two tools, scroll, resize, then close it.")
        process.wait()
    except KeyboardInterrupt:
        print("\nStopping candidate...")
        process.terminate()
        process.wait(timeout=5)
    except Exception:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
        raise
    finally:
        server.shutdown()
        server.server_close()
        server_thread.join(timeout=2)

if __name__ == "__main__":
    main()
