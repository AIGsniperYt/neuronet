#!/usr/bin/env python3
"""Repeatable native-host comparison with settled-idle and interactive sampling."""
from __future__ import annotations

import json
import os
import re
import socket
import statistics
import subprocess
import sys
import threading
import time
from collections import defaultdict
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs

CACHE_HOME = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")).expanduser()
POC_CACHE = CACHE_HOME / "neuronet-native-poc"
SITE = POC_CACHE / "site"
PORT = 4173

REPEATS = max(1, int(os.environ.get("NEURONET_POC_REPEATS", "3")))
SETTLE_SECONDS = max(0, int(os.environ.get("NEURONET_POC_SETTLE_SECONDS", "30")))
IDLE_SECONDS = max(5, int(os.environ.get("NEURONET_POC_IDLE_SECONDS", "60")))
INTERACTIVE_SECONDS = max(10, int(os.environ.get("NEURONET_POC_INTERACTIVE_SECONDS", "45")))
SAMPLE_INTERVAL = max(1.0, float(os.environ.get("NEURONET_POC_SAMPLE_INTERVAL", "2")))
READY_TIMEOUT_SECONDS = 120
CLK_TCK = os.sysconf("SC_CLK_TCK")

class ReadyState:
    def __init__(self):
        self.event = threading.Event()
        self.payload = None
        self.monotonic_ns = None
        self.lock = threading.Lock()

    def reset(self):
        with self.lock:
            self.payload = None
            self.monotonic_ns = None
            self.event.clear()

    def mark(self, payload):
        with self.lock:
            self.payload = payload
            self.monotonic_ns = time.monotonic_ns()
            self.event.set()

ready_state = ReadyState()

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
            payload = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
        except Exception:
            payload = {}
        query = parse_qs(parsed.query)
        payload["reported_host"] = (query.get("host") or [payload.get("host", "unknown")])[0]
        ready_state.mark(payload)
        self.send_response(204)
        self.end_headers()

def read_boot_time():
    try:
        for line in Path("/proc/stat").read_text().splitlines():
            if line.startswith("btime "):
                return int(line.split()[1])
    except (OSError, ValueError):
        pass
    return int(time.time() - time.monotonic())

BOOT_TIME = read_boot_time()

def read_process(pid: int):
    """Read cheap process metadata only; do not sample PSS for unrelated system processes."""
    proc = Path("/proc", str(pid))
    try:
        stat = (proc / "stat").read_text()
        left, right = stat.find("("), stat.rfind(")")
        comm = stat[left + 1:right] if left >= 0 and right > left else "unknown"
        tail = stat[right + 2:].split()
        ppid = int(tail[1])
        cpu_ticks = int(tail[11]) + int(tail[12])
        start_ticks = int(tail[19])
    except (OSError, ValueError, IndexError):
        return None

    return {
        "identity": f"{pid}:{start_ticks}",
        "pid": pid,
        "ppid": ppid,
        "comm": comm,
        "cmdline": comm,
        "cpu_ticks": cpu_ticks,
        "start_epoch": BOOT_TIME + start_ticks / CLK_TCK,
        "pss_kib": None,
    }

def add_process_details(item):
    """Read command line and PSS only for members of the measured app process tree."""
    proc = Path("/proc", str(item["pid"]))
    try:
        raw_cmdline = (proc / "cmdline").read_bytes()
        item["cmdline"] = raw_cmdline.replace(b"\0", b" ").decode("utf-8", errors="replace").strip()[:500] or item["comm"]
    except OSError:
        item["cmdline"] = item["comm"]

    try:
        for line in (proc / "smaps_rollup").read_text().splitlines():
            if line.startswith("Pss:"):
                item["pss_kib"] = int(line.split()[1])
                break
    except (OSError, ValueError, IndexError):
        pass
    return item

def process_tree_snapshot(root_pid: int):
    """Read the host and descendants. PSS apportions shared pages proportionally."""
    all_processes = {}
    try:
        pids = [int(name) for name in os.listdir("/proc") if name.isdigit()]
    except OSError:
        return {}

    for pid in pids:
        item = read_process(pid)
        if item is not None:
            all_processes[pid] = item

    children = defaultdict(list)
    for pid, item in all_processes.items():
        children[item["ppid"]].append(pid)

    members = {}
    pending = [root_pid]
    visited = set()
    while pending:
        pid = pending.pop()
        if pid in visited:
            continue
        visited.add(pid)
        item = all_processes.get(pid)
        if item is not None:
            members[item["identity"]] = add_process_details(item)
            pending.extend(children.get(pid, []))
    return members

def distribution(values):
    clean = [float(value) for value in values if value is not None]
    if not clean:
        return {"min": None, "median": None, "max": None}
    return {
        "min": round(min(clean), 2),
        "median": round(statistics.median(clean), 2),
        "max": round(max(clean), 2),
    }

def summarize_processes(samples):
    rows = {}
    for sample in samples:
        for item in sample.get("processes", []):
            row = rows.setdefault(item["identity"], {
                "identity": item["identity"],
                "pid": item["pid"],
                "name": item["comm"],
                "command": item["cmdline"],
                "pss": [],
                "cpu": [],
            })
            if item.get("pss_mib") is not None:
                row["pss"].append(item["pss_mib"])
            if item.get("cpu_percent_1core") is not None:
                row["cpu"].append(item["cpu_percent_1core"])

    return [
        {
            "pid": row["pid"],
            "name": row["name"],
            "command": row["command"],
            "pss_mib": distribution(row["pss"]),
            "cpu_percent_1core": distribution(row["cpu"]),
        }
        for row in sorted(rows.values(), key=lambda item: (item["name"], item["pid"]))
    ]

def sample_phase(root_pid: int, duration: int, interval: float):
    samples = []
    previous = None
    phase_start = time.monotonic()
    next_sample = phase_start
    phase_end = phase_start + duration
    process_exited = False

    while True:
        now_mono = time.monotonic()
        now_epoch = time.time()
        processes = process_tree_snapshot(root_pid)
        if not any(item["pid"] == root_pid for item in processes.values()):
            process_exited = True
            break

        total_pss_kib = sum(
            item["pss_kib"] for item in processes.values()
            if item.get("pss_kib") is not None
        )
        process_rows = []
        total_cpu_ticks = 0
        elapsed_interval = max(0.001, now_mono - previous["monotonic"]) if previous else None

        for identity, item in processes.items():
            cpu_percent = None
            if previous is not None:
                old = previous["processes"].get(identity)
                if old is not None:
                    delta_ticks = max(0, item["cpu_ticks"] - old["cpu_ticks"])
                    total_cpu_ticks += delta_ticks
                    cpu_percent = delta_ticks / CLK_TCK / elapsed_interval * 100.0
                elif item["start_epoch"] >= previous["epoch"] - 0.25:
                    # Include helpers created during this sample interval.
                    delta_ticks = max(0, item["cpu_ticks"])
                    total_cpu_ticks += delta_ticks
                    cpu_percent = delta_ticks / CLK_TCK / elapsed_interval * 100.0

            process_rows.append({
                "identity": identity,
                "pid": item["pid"],
                "comm": item["comm"],
                "cmdline": item["cmdline"],
                "pss_mib": round(item["pss_kib"] / 1024, 2) if item.get("pss_kib") is not None else None,
                "cpu_percent_1core": round(cpu_percent, 2) if cpu_percent is not None else None,
            })

        cpu_percent_total = None
        if elapsed_interval is not None:
            cpu_percent_total = total_cpu_ticks / CLK_TCK / elapsed_interval * 100.0

        samples.append({
            "elapsed_seconds": round(now_mono - phase_start, 2),
            "tree_pss_mib": round(total_pss_kib / 1024, 2),
            "tree_cpu_percent_1core": round(cpu_percent_total, 2) if cpu_percent_total is not None else None,
            "processes": process_rows,
        })

        previous = {
            "monotonic": now_mono,
            "epoch": now_epoch,
            "processes": processes,
        }

        if now_mono >= phase_end:
            break
        next_sample += interval
        time.sleep(max(0, min(next_sample - time.monotonic(), phase_end - time.monotonic())))

    elapsed = samples[-1]["elapsed_seconds"] if samples else 0
    return {
        "requested_duration_seconds": duration,
        "actual_duration_seconds": round(elapsed, 2),
        "sample_interval_seconds": interval,
        "process_exited_early": process_exited,
        "summary": {
            "tree_pss_mib": distribution([sample["tree_pss_mib"] for sample in samples]),
            "tree_cpu_percent_1core": distribution([sample["tree_cpu_percent_1core"] for sample in samples]),
        },
        "process_summary": summarize_processes(samples),
        "samples": samples,
    }

def stream_process_output(pipe, logfile: Path, captured_lines: list[str]):
    with logfile.open("w", encoding="utf-8", errors="replace") as handle:
        for line in iter(pipe.readline, ""):
            handle.write(line)
            handle.flush()
            captured_lines.append(line.rstrip())
            lower = line.lower()
            if "mesa-intel" in lower or "vulkan" in lower or "warning" in lower or "error" in lower:
                print("  [host]", line.rstrip(), flush=True)
    pipe.close()

def terminate_process(process):
    if process.poll() is not None:
        return
    process.terminate()
    try:
        process.wait(timeout=8)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait(timeout=5)

def summarize_host(host: str, runs: list[dict]):
    startup = []
    idle_pss, idle_cpu = [], []
    interactive_pss, interactive_cpu = [], []
    process_values = {
        "idle": defaultdict(lambda: {"pss": [], "cpu": []}),
        "interactive": defaultdict(lambda: {"pss": [], "cpu": []}),
    }
    warning_lines = []

    for run in runs:
        if run.get("startup_ms") is not None:
            startup.append(run["startup_ms"])
        for phase_name, pss_values, cpu_values in (
            ("idle", idle_pss, idle_cpu),
            ("interactive", interactive_pss, interactive_cpu),
        ):
            phase = run.get(phase_name, {})
            for point in phase.get("samples", []):
                pss_values.append(point.get("tree_pss_mib"))
                cpu_values.append(point.get("tree_cpu_percent_1core"))
                for proc in point.get("processes", []):
                    entry = process_values[phase_name][proc["comm"]]
                    if proc.get("pss_mib") is not None:
                        entry["pss"].append(proc["pss_mib"])
                    if proc.get("cpu_percent_1core") is not None:
                        entry["cpu"].append(proc["cpu_percent_1core"])
        warning_lines.extend(run.get("environment_warnings", []))

    def process_breakdown(phase_name):
        return {
            name: {
                "pss_mib": distribution(values["pss"]),
                "cpu_percent_1core": distribution(values["cpu"]),
            }
            for name, values in sorted(process_values[phase_name].items())
        }

    return {
        "host": host,
        "repeats": len(runs),
        "startup_ms": distribution(startup),
        "settled_idle_tree_pss_mib": distribution(idle_pss),
        "settled_idle_tree_cpu_percent_1core": distribution(idle_cpu),
        "interactive_tree_pss_mib": distribution(interactive_pss),
        "interactive_tree_cpu_percent_1core": distribution(interactive_cpu),
        "process_breakdown_by_name_idle": process_breakdown("idle"),
        "process_breakdown_by_name_interactive": process_breakdown("interactive"),
        "environment_warnings": sorted(set(warning_lines)),
    }

def main():
    if len(sys.argv) < 3:
        raise SystemExit("Usage: run_candidate.py <tauri|qt> <executable>")
    host = sys.argv[1].lower()
    executable = Path(sys.argv[2]).expanduser().resolve()
    if host not in {"tauri", "qt"}:
        raise SystemExit("Host must be 'tauri' or 'qt'.")
    if not SITE.is_dir():
        raise SystemExit(f"Staged site not found: {SITE}. Run prepare_site.py first.")
    if not executable.is_file():
        raise SystemExit(f"Build executable not found: {executable}")

    POC_CACHE.mkdir(parents=True, exist_ok=True)
    logs_dir = POC_CACHE / "logs"
    logs_dir.mkdir(parents=True, exist_ok=True)
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError as error:
        raise SystemExit(
            f"Cannot start the POC server on 127.0.0.1:{PORT}. "
            "Close another process using port 4173, then retry."
        ) from error
    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()

    env = os.environ.copy()
    env["NEURONET_POC_URL"] = f"http://127.0.0.1:{PORT}/"
    env["NEURONET_POC_HOST"] = host
    config = {
        "host": host,
        "executable": str(executable),
        "repeats": REPEATS,
        "settle_seconds": SETTLE_SECONDS,
        "idle_seconds": IDLE_SECONDS,
        "interactive_seconds": INTERACTIVE_SECONDS,
        "sample_interval_seconds": SAMPLE_INTERVAL,
        "started_at": datetime.now(timezone.utc).isoformat(),
        "environment": {
            "kernel": os.uname().release,
            "machine": os.uname().machine,
            "desktop": os.environ.get("XDG_CURRENT_DESKTOP"),
            "session_type": os.environ.get("XDG_SESSION_TYPE"),
        },
        "runs": [],
    }

    print(f"\n=== {host.upper()} native-host comparison ===")
    print(f"Repeats: {REPEATS}; settle: {SETTLE_SECONDS}s; idle: {IDLE_SECONDS}s")
    print(f"Sampling every {SAMPLE_INTERVAL:g}s; interactive phase: {INTERACTIVE_SECONDS}s")
    print(f"Results and process logs: {POC_CACHE}")
    print("Leave the app alone during settling and idle sampling.\n")

    try:
        for repeat in range(1, REPEATS + 1):
            ready_state.reset()
            log_path = logs_dir / f"{host}-run-{repeat:02d}.log"
            captured_lines = []
            print(f"\n--- {host.upper()} repeat {repeat}/{REPEATS} ---", flush=True)

            started_ns = time.monotonic_ns()
            process = subprocess.Popen(
                [str(executable)],
                env=env,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
            )
            output_thread = threading.Thread(
                target=stream_process_output,
                args=(process.stdout, log_path, captured_lines),
                daemon=True,
            )
            output_thread.start()

            run = {
                "repeat": repeat,
                "launch_started_at": datetime.now(timezone.utc).isoformat(),
                "log": str(log_path),
                "ready": False,
            }

            try:
                deadline = time.monotonic() + READY_TIMEOUT_SECONDS
                while time.monotonic() < deadline and process.poll() is None:
                    if ready_state.event.wait(0.2):
                        break
                if not ready_state.event.is_set():
                    raise RuntimeError(
                        f"{host} did not report NeuroNet ready within {READY_TIMEOUT_SECONDS}s. "
                        f"See {log_path}"
                    )

                ready_ns = ready_state.monotonic_ns or time.monotonic_ns()
                startup_ms = (ready_ns - started_ns) / 1_000_000
                run["ready"] = True
                run["startup_ms"] = round(startup_ms, 1)
                run["page_ready"] = ready_state.payload or {}
                print(f"NeuroNet ready in {startup_ms / 1000:.2f}s.")

                if SETTLE_SECONDS:
                    print(f"Settling for {SETTLE_SECONDS}s. Please leave the UI untouched.")
                    time.sleep(SETTLE_SECONDS)

                print(f"Sampling settled idle for {IDLE_SECONDS}s...")
                run["idle"] = sample_phase(process.pid, IDLE_SECONDS, SAMPLE_INTERVAL)
                if run["idle"]["process_exited_early"]:
                    raise RuntimeError(f"{host} exited during settled-idle sampling. See {log_path}")
                print(
                    "Idle PSS MiB (min/median/max): "
                    f"{run['idle']['summary']['tree_pss_mib']}; "
                    "CPU % of one core (min/median/max): "
                    f"{run['idle']['summary']['tree_cpu_percent_1core']}"
                )

                if repeat == REPEATS:
                    print(
                        f"\nINTERACTIVE PHASE ({INTERACTIVE_SECONDS}s):\n"
                        "  1. Open the Memory tool from NeuroNet's sidebar.\n"
                        "  2. Scroll through it a little.\n"
                        "  3. Resize the window narrower, then wider.\n"
                        "  4. Leave it visible until sampling finishes.\n"
                        "Do not enter or modify data."
                    )
                    if sys.stdin.isatty():
                        input("Press Enter when ready to begin...")
                    else:
                        run["interaction_prompt"] = "No interactive terminal; phase is passive."
                    print("Interactive sample started.")
                    run["interactive"] = sample_phase(
                        process.pid, INTERACTIVE_SECONDS, SAMPLE_INTERVAL
                    )
                    if run["interactive"]["process_exited_early"]:
                        raise RuntimeError(f"{host} exited during interactive sampling. See {log_path}")
                    print(
                        "Interactive PSS MiB (min/median/max): "
                        f"{run['interactive']['summary']['tree_pss_mib']}; "
                        "CPU % (min/median/max): "
                        f"{run['interactive']['summary']['tree_cpu_percent_1core']}"
                    )

            except Exception:
                terminate_process(process)
                output_thread.join(timeout=3)
                raise
            finally:
                if process.poll() is None:
                    terminate_process(process)
                output_thread.join(timeout=3)

            run["environment_warnings"] = [
                line for line in captured_lines
                if re.search(r"(MESA-INTEL|Haswell.*Vulkan|Vulkan.*Haswell)", line, re.IGNORECASE)
            ]
            config["runs"].append(run)
            (POC_CACHE / f"{host}-results.json").write_text(
                json.dumps(config, indent=2), encoding="utf-8"
            )
            print(f"Repeat {repeat} saved; window closed automatically.")

        summary = summarize_host(host, config["runs"])
        config["summary"] = summary
        result_path = POC_CACHE / f"{host}-results.json"
        result_path.write_text(json.dumps(config, indent=2), encoding="utf-8")

        print(f"\n=== {host.upper()} SUMMARY ({REPEATS} repeats) ===")
        print(f"Startup ms:            {summary['startup_ms']}")
        print(f"Settled idle PSS MiB:  {summary['settled_idle_tree_pss_mib']}")
        print(f"Settled idle CPU %:    {summary['settled_idle_tree_cpu_percent_1core']}")
        print(f"Interactive PSS MiB:  {summary['interactive_tree_pss_mib']}")
        print(f"Interactive CPU %:    {summary['interactive_tree_cpu_percent_1core']}")
        print("\nPer-process breakdown (settled idle; min/median/max):")
        for name, values in summary["process_breakdown_by_name_idle"].items():
            print(f"  {name}: PSS MiB {values['pss_mib']}; CPU % {values['cpu_percent_1core']}")
        print("\nPer-process breakdown (interactive; min/median/max):")
        for name, values in summary["process_breakdown_by_name_interactive"].items():
            print(f"  {name}: PSS MiB {values['pss_mib']}; CPU % {values['cpu_percent_1core']}")
        if summary["environment_warnings"]:
            print("\nCaptured Haswell/Mesa/Vulkan warning lines:")
            for line in summary["environment_warnings"]:
                print("  " + line)
        print(f"\nFull time-series and per-process details: {result_path}")
        print("Comparison run complete.")

    finally:
        server.shutdown()
        server.server_close()
        server_thread.join(timeout=2)

if __name__ == "__main__":
    main()
