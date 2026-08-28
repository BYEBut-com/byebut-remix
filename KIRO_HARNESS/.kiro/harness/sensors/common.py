#!/usr/bin/env python3
"""Utilidades compartidas del harness ByeBut."""
from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def repo_root() -> Path:
    here = Path(__file__).resolve()
    for p in [here] + list(here.parents):
        if (p / "AGENTS.md").exists() or (p / ".kiro").exists():
            return p
    return Path.cwd()


def trace_dir(kind: str) -> Path:
    d = repo_root() / ".kiro" / "trace" / kind
    d.mkdir(parents=True, exist_ok=True)
    return d


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def read_stdin_json() -> dict[str, Any]:
    raw = sys.stdin.read() if not sys.stdin.isatty() else ""
    raw = (raw or "").strip()
    if not raw:
        return {}
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else {"_raw": data}
    except json.JSONDecodeError:
        return {"_raw_text": raw[:4000]}


def session_id(event: dict[str, Any]) -> str:
    return str(
        event.get("session_id")
        or event.get("sessionId")
        or os.environ.get("KIRO_SESSION_ID")
        or "unknown"
    )


def append_jsonl(kind: str, record: dict[str, Any]) -> Path:
    path = trace_dir(kind) / f"{record.get('session_id', 'unknown')}.jsonl"
    record.setdefault("ts", now_iso())
    with path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")
    return path


def active_contract_path() -> Path:
    return trace_dir("contracts") / "ACTIVE.md"


def read_active_contract() -> str | None:
    p = active_contract_path()
    if not p.exists():
        return None
    return p.read_text(encoding="utf-8", errors="replace")


def list_recent(kind: str, n: int = 5) -> list[Path]:
    d = trace_dir(kind)
    files = [p for p in d.iterdir() if p.is_file() and p.name != "ACTIVE.md"]
    files.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    return files[:n]


def extract_paths(obj: Any) -> list[str]:
    found: list[str] = []

    def walk(x: Any) -> None:
        if isinstance(x, dict):
            for k, v in x.items():
                lk = str(k).lower()
                if lk in {"path", "file", "filepath", "file_path", "uri"} and isinstance(v, str):
                    found.append(v)
                else:
                    walk(v)
        elif isinstance(x, list):
            for i in x:
                walk(i)
        elif isinstance(x, str) and any(sep in x for sep in ("/", "\\")) and len(x) < 400:
            if any(x.endswith(ext) for ext in (
                ".ts", ".tsx", ".js", ".jsx", ".py", ".rs", ".md", ".json",
                ".html", ".css", ".toml", ".yml", ".yaml",
            )):
                found.append(x)

    walk(obj)
    # unique preserve order
    out: list[str] = []
    seen: set[str] = set()
    for p in found:
        if p not in seen:
            seen.add(p)
            out.append(p)
    return out


BLOCKED_WRITE_PATTERNS = (
    ".env",
    ".env.local",
    ".env.production",
    "secrets/",
    "id_rsa",
    "id_ed25519",
    ".pem",
    "credentials.json",
)

CLAIM_HINT_PATHS = (
    "landing",
    "readme",
    "terminos",
    "terms",
    "privacy",
    "copy",
    "marketing",
    "header",
    "footer",
)

ARCHIVED_SCOPE_HINTS = (
    "hospital",
    "ceibal",
    "carbon credit",
    "carbon-credit",
    "govtech",
    "plan ceibal",
)


def is_blocked_write(path: str) -> bool:
    n = path.replace("\\", "/").lower()
    return any(tok in n for tok in BLOCKED_WRITE_PATTERNS)


def looks_like_claim_surface(path: str) -> bool:
    n = path.replace("\\", "/").lower()
    return any(tok in n for tok in CLAIM_HINT_PATHS)
