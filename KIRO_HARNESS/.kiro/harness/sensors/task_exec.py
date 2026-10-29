#!/usr/bin/env python3
"""Pre/Post TaskExec: ledger de spec tasks."""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import append_jsonl, read_stdin_json, session_id  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--phase", choices=["pre", "post"], default="pre")
    args = parser.parse_args()
    event = read_stdin_json()
    sid = session_id(event)
    append_jsonl(
        "sessions",
        {
            "type": f"task_{args.phase}",
            "session_id": sid,
            "task": event.get("task") or event.get("task_name") or event.get("name"),
            "spec": event.get("spec") or event.get("spec_name"),
        },
    )
    if args.phase == "pre":
        sys.stdout.write(
            "HARNESS: spec task start. Respetá el task + el contract activo. "
            "No ensanches scope.\n"
        )
    else:
        sys.stdout.write(
            "HARNESS: spec task end. Si cambió comportamiento, actualizá decision log "
            "y corré benches del contract.\n"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
