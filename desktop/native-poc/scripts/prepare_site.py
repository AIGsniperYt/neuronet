#!/usr/bin/env python3
"""Stage an isolated, offline-safe copy of the current NeuroNet checkout."""
from __future__ import annotations

import os
import shutil
from pathlib import Path

SCRIPT = Path(__file__).resolve()
REPO = SCRIPT.parents[3]
CACHE_HOME = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")).expanduser()
POC_CACHE = CACHE_HOME / "neuronet-native-poc"
SITE = POC_CACHE / "site"

EXCLUDED = {
    ".git", ".github", ".idea", ".vscode",
    "desktop", "node_modules", "__pycache__", ".pytest_cache",
    ".venv", "venv", "target", "build", "dist",
    "tests", "docs",
}

def ignore(directory: str, names: list[str]) -> set[str]:
    return {name for name in names if name in EXCLUDED or name.startswith(".DS_Store")}

def main() -> None:
    source_main = REPO / "src" / "main.js"
    if not (REPO / "index.html").is_file() or not source_main.is_file():
        raise SystemExit(f"Expected NeuroNet frontend files were not found in {REPO}")

    POC_CACHE.mkdir(parents=True, exist_ok=True)
    if SITE.exists():
        shutil.rmtree(SITE)
    shutil.copytree(REPO, SITE, ignore=ignore)

    staged_main = SITE / "src" / "main.js"
    source = staged_main.read_text(encoding="utf-8")
    replacements = {
        "const AUTH_ENABLED = true;": "const AUTH_ENABLED = false;",
        "const CLOUD_SYNC_ENABLED = true;": "const CLOUD_SYNC_ENABLED = false;",
    }
    for old, new in replacements.items():
        count = source.count(old)
        if count != 1:
            raise SystemExit(
                f"Safe staging aborted: expected exactly one {old!r}, found {count}. "
                "Review startup/auth changes before updating this POC script."
            )
        source = source.replace(old, new, 1)
    staged_main.write_text(source, encoding="utf-8")

    (SITE / ".native-poc-staging.txt").write_text(
        "Generated copy for the isolated NeuroNet native-host comparison.\n"
        "Authentication and cloud sync are disabled in this copy only.\n"
        "Do not use this staged site as a production deployment.\n",
        encoding="utf-8",
    )
    print(f"Staged NeuroNet frontend: {SITE}")
    print("Google authentication: disabled in staged copy")
    print("Cloud sync: disabled in staged copy")
    print("Source repository: unchanged")

if __name__ == "__main__":
    main()
