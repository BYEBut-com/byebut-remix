#!/usr/bin/env python3
"""UserPromptSubmit: traza el prompt y recuerda el contract."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import append_jsonl, read_active_contract, read_stdin_json, session_id  # noqa: E402


def main() -> int:
    event = read_stdin_json()
    sid = session_id(event)
    prompt = (
        event.get("prompt")
        or event.get("user_prompt")
        or event.get("content")
        or ""
    )
    if isinstance(prompt, dict):
        prompt = str(prompt)[:2000]
    prompt = str(prompt)[:2000]

    append_jsonl(
        "sessions",
        {"type": "prompt_submit", "session_id": sid, "prompt_preview": prompt[:500]},
    )

    lines = []
    if not read_active_contract():
        lines.append(
            "HARNESS: no hay contract activo. Si vas a escribir código de producto, "
            "creá .kiro/trace/contracts/ACTIVE.md primero (skill task-contract)."
        )
    else:
        lines.append("HARNESS: contract activo presente. Respetá in-scope / non-goals / benches.")
    sys.stdout.write("\n".join(lines) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
