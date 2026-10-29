#!/usr/bin/env python3
"""Stop: cierra el turno con recordatorio de contract / decision / bench."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (  # noqa: E402
    append_jsonl,
    list_recent,
    now_iso,
    read_active_contract,
    read_stdin_json,
    session_id,
    trace_dir,
)


def session_had_writes(sid: str) -> bool:
    p = trace_dir("sessions") / f"{sid}.jsonl"
    if not p.exists():
        return False
    text = p.read_text(encoding="utf-8", errors="replace")
    return '"type": "file_save"' in text or '"type": "post_tool"' in text


def main() -> int:
    event = read_stdin_json()
    sid = session_id(event)
    contract = read_active_contract()
    writes = session_had_writes(sid)
    decisions = list_recent("decisions", 1)
    notes: list[str] = []

    if writes and not contract:
        notes.append("STOP SENSOR: hubo writes y no hay contract activo.")
    if writes and contract:
        # decision del mismo día / reciente
        if not decisions:
            notes.append(
                "STOP SENSOR: hubo writes y no hay decision log. "
                "Cerrá con .kiro/trace/decisions/<contract-id>.md (skill decision-log)."
            )
    if writes:
        notes.append(
            "STOP SENSOR: si la tarea está lista, corré "
            "`python .kiro/harness/sensors/bench.py --suite smoke` y pedí reviewer."
        )

    append_jsonl(
        "sessions",
        {
            "type": "agent_stop",
            "session_id": sid,
            "has_contract": bool(contract),
            "had_writes": writes,
            "notes": notes,
            "closed_at": now_iso(),
        },
    )

    if notes:
        sys.stdout.write("\n".join(notes) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
