#!/usr/bin/env python3
"""SessionStart: inyecta contexto operativo al agente (stdout = context)."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (  # noqa: E402
    append_jsonl,
    list_recent,
    read_active_contract,
    read_stdin_json,
    session_id,
)


def clip(text: str, n: int = 1200) -> str:
    text = text.strip()
    return text if len(text) <= n else text[:n] + "\n…[truncated]"


def main() -> int:
    event = read_stdin_json()
    sid = session_id(event)
    append_jsonl("sessions", {"type": "session_start", "session_id": sid, "event_keys": list(event.keys())})

    lines = ["=== HARNESS CONTEXT (ByeBut) ===", f"session: {sid}"]

    contract = read_active_contract()
    if contract:
        lines.append("\n--- ACTIVE CONTRACT ---")
        lines.append(clip(contract, 1800))
    else:
        lines.append("\n--- ACTIVE CONTRACT ---")
        lines.append("NO HAY CONTRACT ACTIVO. Antes de writes de producto: skill task-contract.")

    lines.append("\n--- LAST DECISIONS ---")
    decs = list_recent("decisions", 3)
    if not decs:
        lines.append("(ninguna)")
    for p in decs:
        lines.append(f"# {p.name}")
        lines.append(clip(p.read_text(encoding="utf-8", errors="replace"), 400))

    lines.append("\n--- OPEN DEVIATIONS (last 3) ---")
    devs = list_recent("deviations", 3)
    if not devs:
        lines.append("(ninguna)")
    for p in devs:
        lines.append(f"# {p.name}")
        lines.append(clip(p.read_text(encoding="utf-8", errors="replace"), 300))

    lines.append("\n--- RULES ---")
    lines.append("1. Sin contract no hay writes de producto.")
    lines.append("2. Generación ≠ evaluación. Reviewer aparte.")
    lines.append("3. Python Device Agent = prod. Rust agent = experimental.")
    lines.append("4. No claims E2E/LocalFirst sin evidencia.")
    lines.append("5. Docs pre-2026-08-06 de Hospital/Ceibal/ESG-core son históricos.")
    lines.append("=== END HARNESS CONTEXT ===")

    sys.stdout.write("\n".join(lines) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
