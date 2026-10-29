#!/usr/bin/env python3
"""PreToolUse: permite / bloquea (exit 2) y explica por qué."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (  # noqa: E402
    append_jsonl,
    extract_paths,
    is_blocked_write,
    looks_like_claim_surface,
    read_active_contract,
    read_stdin_json,
    session_id,
)

WRITE_TOOLS = {
    "write",
    "fs_write",
    "str_replace",
    "delete_file",
    "edit",
    "write_file",
    "remove",
}


def tool_name(event: dict) -> str:
    return str(event.get("tool_name") or event.get("tool") or event.get("name") or "").lower()


def is_write_tool(name: str) -> bool:
    return name in WRITE_TOOLS or "write" in name or "delete" in name or name in {"str_replace"}


def main() -> int:
    event = read_stdin_json()
    sid = session_id(event)
    name = tool_name(event)
    tool_input = event.get("tool_input") or event.get("input") or {}
    paths = extract_paths(tool_input)
    contract = read_active_contract()

    record = {
        "type": "pre_tool",
        "session_id": sid,
        "tool": name,
        "paths": paths,
        "has_contract": bool(contract),
    }

    # Hard block: secrets
    blocked = [p for p in paths if is_blocked_write(p)]
    if blocked and is_write_tool(name):
        msg = (
            "HARNESS BLOCK: write a secret/env bloqueado: "
            + ", ".join(blocked)
            + ". No toques .env ni credenciales."
        )
        record["decision"] = "block"
        record["reason"] = msg
        append_jsonl("sessions", record)
        sys.stderr.write(msg + "\n")
        return 2

    warnings: list[str] = []

    if is_write_tool(name) and not contract:
        # Permitimos writes SOLO dentro de .kiro/trace y .kiro/specs y AGENTS.md
        product_writes = [
            p for p in paths
            if ".kiro/trace" not in p.replace("\\", "/")
            and ".kiro/specs" not in p.replace("\\", "/")
            and not p.replace("\\", "/").endswith("AGENTS.md")
            and ".kiro/steering" not in p.replace("\\", "/")
            and ".kiro/harness" not in p.replace("\\", "/")
        ]
        if product_writes:
            msg = (
                "HARNESS BLOCK: no hay contract activo y el write sale de trace/specs. "
                "Creá .kiro/trace/contracts/ACTIVE.md (skill task-contract). Paths: "
                + ", ".join(product_writes[:8])
            )
            record["decision"] = "block"
            record["reason"] = msg
            append_jsonl("sessions", record)
            sys.stderr.write(msg + "\n")
            return 2

    if is_write_tool(name) and any(looks_like_claim_surface(p) for p in paths):
        warnings.append(
            "HARNESS SENSOR: write sobre superficie de claims (landing/README/T&C/header). "
            "Corré claim_scan.py y no afirmes E2E/LocalFirst sin evidencia."
        )

    record["decision"] = "allow"
    record["warnings"] = warnings
    append_jsonl("sessions", record)

    if warnings:
        sys.stdout.write("\n".join(warnings) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
