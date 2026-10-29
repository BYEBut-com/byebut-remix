#!/usr/bin/env python3
"""PostFileSave: registra archivo y dispara claim-scan si aplica."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (  # noqa: E402
    append_jsonl,
    extract_paths,
    looks_like_claim_surface,
    read_stdin_json,
    session_id,
)
from claim_scan import scan_paths  # noqa: E402


def main() -> int:
    event = read_stdin_json()
    sid = session_id(event)
    paths = extract_paths(event)
    if not paths:
        p = event.get("file") or event.get("path")
        if p:
            paths = [str(p)]

    append_jsonl("sessions", {"type": "file_save", "session_id": sid, "paths": paths})

    claim_paths = [p for p in paths if looks_like_claim_surface(p)]
    if claim_paths:
        hits = scan_paths(claim_paths)
        if hits:
            msg = "HARNESS SENSOR claims:\n" + "\n".join(
                f"- {h['path']}:{h['line']} {h['term']} → {h['excerpt']}" for h in hits[:12]
            )
            sys.stdout.write(msg + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
