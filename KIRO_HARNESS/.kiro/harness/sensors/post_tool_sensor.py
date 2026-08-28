#!/usr/bin/env python3
"""PostToolUse: traza tool + paths + error."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import append_jsonl, extract_paths, read_stdin_json, session_id  # noqa: E402


def main() -> int:
    event = read_stdin_json()
    sid = session_id(event)
    name = str(event.get("tool_name") or event.get("tool") or "")
    tool_input = event.get("tool_input") or event.get("input") or {}
    tool_resp = event.get("tool_response") or event.get("output") or {}
    err = ""
    if isinstance(tool_resp, dict):
        err = str(tool_resp.get("error") or tool_resp.get("stderr") or "")[:400]
    append_jsonl(
        "sessions",
        {
            "type": "post_tool",
            "session_id": sid,
            "tool": name,
            "paths": extract_paths(tool_input),
            "error_preview": err,
        },
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
