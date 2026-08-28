"""Gate local para el Device Agent Python (PRODUCTION).

El agent de dispositivo NO decide política. Ejecuta comandos que el Swarm
ya pasó por el gate. Este módulo es el sensor de última milla:

- sin correlation_id → no aplica
- gate != execute → no aplica
- acción fuera de allowlist → no aplica
- escribe trace local (cuando / dónde / por qué)
"""
from __future__ import annotations

import json
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

ALLOWED = {"pause", "resume", "set_curfew", "unlock", "clear_all"}


@dataclass
class Command:
    id: str
    cmd_type: str
    params: dict[str, Any] = field(default_factory=dict)
    correlation_id: str = ""
    gate: str = ""
    tenant_id: str = ""


@dataclass
class Trace:
    ts: float
    command_id: str
    cmd_type: str
    applied: bool
    why: str
    correlation_id: str
    where: str = "python-device-agent"


class DeviceAgentHarness:
    def __init__(self, trace_path: Path) -> None:
        self.trace_path = Path(trace_path)
        self.trace_path.parent.mkdir(parents=True, exist_ok=True)

    def before_apply(self, cmd: Command) -> tuple[bool, str]:
        if cmd.cmd_type not in ALLOWED:
            return False, f"scope: '{cmd.cmd_type}' no está en allowlist"
        if not cmd.correlation_id:
            return False, "missing correlation_id — el swarm no gateó esto"
        if cmd.gate != "execute":
            return False, f"gate={cmd.gate or 'missing'} — no aplicar side-effect"
        return True, "ok"

    def apply_or_drop(self, cmd: Command, applyer) -> bool:
        ok, why = self.before_apply(cmd)
        if ok:
            applyer(cmd)
        self._write(
            Trace(
                ts=time.time(),
                command_id=cmd.id,
                cmd_type=cmd.cmd_type,
                applied=ok,
                why=why,
                correlation_id=cmd.correlation_id,
            )
        )
        return ok

    def _write(self, t: Trace) -> None:
        with self.trace_path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(asdict(t), ensure_ascii=False) + "\n")
