#!/usr/bin/env python3
"""
PreToolUse Guard — Bloquea writes peligrosos
Exit 2 = BLOCK la ejecución del tool
Exit 0 = ALLOW

Reglas:
1. BLOCK writes a .env* (siempre)
2. BLOCK writes a producto sin contract activo (server/, landing-next/, device-agent/, rust-sidecar/)
3. ALLOW writes a harness (.harness/), docs/, scripts/
"""
import sys
import json
from pathlib import Path

REPO_ROOT = Path(__file__).parent.parent.parent.parent
TRACE_DIR = REPO_ROOT / ".harness" / "trace"

PRODUCT_PATHS = ["server/", "landing-next/", "device-agent/", "rust-sidecar/"]
SAFE_PATHS = [".harness/", "docs/", "scripts/", "tests/", "spec/"]

def has_active_contract():
    """Chequea si existe .harness/trace/contracts/ACTIVE.md"""
    active = TRACE_DIR / "contracts" / "ACTIVE.md"
    return active.exists() and active.stat().st_size > 50  # mínimo 50 bytes

def is_product_path(file_path):
    """True si el path es código de producto."""
    file_path = file_path.replace("\\", "/")  # Windows normalize
    return any(file_path.startswith(p) for p in PRODUCT_PATHS)

def is_safe_path(file_path):
    """True si el path es harness/docs/scripts."""
    file_path = file_path.replace("\\", "/")
    return any(file_path.startswith(p) for p in SAFE_PATHS)

def is_env_file(file_path):
    """True si es .env*"""
    name = Path(file_path).name
    return name.startswith(".env")

def block(reason):
    """Bloquea el tool y sale con exit 2."""
    print("\n" + "=" * 60, file=sys.stderr)
    print("🚫 PRETOOLUSE GUARD — WRITE BLOCKED", file=sys.stderr)
    print("=" * 60, file=sys.stderr)
    print(f"Razón: {reason}", file=sys.stderr)
    print("=" * 60, file=sys.stderr)
    sys.exit(2)  # exit 2 = block

def allow():
    """Permite el tool y sale con exit 0."""
    sys.exit(0)

def main():
    # Leer stdin
    try:
        stdin_data = json.loads(sys.stdin.read())
        tool_name = stdin_data.get("toolName", "")
        args = stdin_data.get("arguments", {})
    except:
        allow()  # si no hay stdin, no bloqueamos
    
    # Detectar file path del tool
    file_path = args.get("path") or args.get("targetFile") or ""
    
    if not file_path:
        allow()  # sin path, no podemos evaluar
    
    # Regla 1: BLOCK .env*
    if is_env_file(file_path):
        block(f"Write a {file_path} — los .env* no se editan con agentes.\nUsá .env.example como template.")
    
    # Regla 2: ALLOW safe paths (harness, docs, scripts)
    if is_safe_path(file_path):
        allow()
    
    # Regla 3: BLOCK producto sin contract
    if is_product_path(file_path):
        if not has_active_contract():
            block(f"Write a {file_path} (producto) sin contract activo.\nCreá .harness/trace/contracts/ACTIVE.md antes de tocar producto.")
        else:
            allow()  # hay contract, ok
    
    # Default: allow (por ej. root files como README, package.json)
    allow()

if __name__ == "__main__":
    main()
