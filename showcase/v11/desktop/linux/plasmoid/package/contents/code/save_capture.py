#!/usr/bin/env python3
"""Write one NeuroNet quick capture into a configurable Markdown repository inbox."""
import argparse
import base64
import binascii
import json
import os
import sys
import tempfile
import uuid
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote, urlsplit

MAX_CAPTURE_CHARACTERS = 40000


def normalise_root(root):
    """Accept ordinary paths, KConfig $HOME paths and local file URLs."""
    if root is None or not str(root).strip():
        return Path.home() / "NeuroNet"

    value = str(root).strip()
    if value.startswith("file://"):
        parsed = urlsplit(value)
        if parsed.netloc not in ("", "localhost"):
            raise ValueError("Only local repository folders are supported.")
        value = unquote(parsed.path)

    value = os.path.expandvars(os.path.expanduser(value))
    # KConfig Path values can retain the literal token in some bindings.
    if value.startswith("$HOME/"):
        value = str(Path.home() / value[len("$HOME/"):])

    path = Path(value)
    if not path.is_absolute():
        raise ValueError("Repository folder must be an absolute local path.")
    return path


def save_capture(content, root=None):
    if not isinstance(content, str) or not content.strip():
        raise ValueError("There is nothing to save yet.")
    if len(content) > MAX_CAPTURE_CHARACTERS:
        raise ValueError("Capture exceeds the 40,000-character limit.")

    identifier = str(uuid.uuid4())
    now = datetime.now().astimezone()
    data_root = normalise_root(root)
    folder = data_root / "inbox" / now.strftime("%Y") / now.strftime("%m") / now.strftime("%d")
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)

    filename = now.strftime("%Y-%m-%d_%H-%M-%S_%f") + "-" + identifier[:8] + ".md"
    destination = folder / filename
    frontmatter = (
        "---\n"
        "id: " + json.dumps(identifier) + "\n"
        "created_at: " + json.dumps(now.isoformat(timespec="seconds")) + "\n"
        "status: unprocessed\n"
        "type: capture\n"
        "source: kde-quick-capture\n"
        "---\n\n"
    )
    document = frontmatter + content
    if not document.endswith("\n"):
        document += "\n"

    fd, temp_name = tempfile.mkstemp(prefix=".capture-", suffix=".tmp", dir=str(folder))
    temp_path = Path(temp_name)
    try:
        os.fchmod(fd, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(document)
            handle.flush()
            os.fsync(handle.fileno())
        os.link(temp_path, destination)
    finally:
        try:
            temp_path.unlink(missing_ok=True)
        except OSError:
            pass

    try:
        shown = "~/" + str(destination.relative_to(Path.home()))
    except ValueError:
        shown = str(destination)
    return {
        "ok": True,
        "id": identifier,
        "path": str(destination),
        "display_path": shown,
        "repository_root": str(data_root),
    }


def main():
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--content-base64")
    group.add_argument("--stdin", action="store_true")
    parser.add_argument("--root", type=str)
    args = parser.parse_args()

    try:
        if args.stdin:
            content = sys.stdin.read()
        else:
            try:
                content = base64.b64decode(args.content_base64, validate=True).decode("utf-8")
            except (binascii.Error, UnicodeDecodeError, ValueError) as exc:
                raise ValueError("Invalid UTF-8 Base64 capture payload.") from exc

        print(json.dumps(save_capture(content, args.root), ensure_ascii=False))
        return 0
    except (OSError, ValueError) as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
