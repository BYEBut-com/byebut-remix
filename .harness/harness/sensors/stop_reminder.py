#!/usr/bin/env python3
"""
Stop Reminder — Decision log check
Al terminar el turno, revisa si hubo writes de producto y si existe decision log.
No bloquea, solo grita para empujar a cerrar la tarea correctamente.
"""
import sys
import json
from pathlib import Path
from datetime import datetime, timedelta

REPO_ROOT = Path(__file__).parent.parent.parent.parent
TRACE_DIR = REPO_ROOT / ".harness" / "trace"

PRODUCT_PATHS = ["server/", "landing-next/", "device-agent/", "rust-sidecar/"]

def check_recent_product_writes():
    """Revisa si hubo writes de producto en las últimas 2 horas (aprox una sesión)."""
    sessions_dir = TRACE_DIR / "sessions"
    if not sessions_dir.exists():
        return False
    
    cutoff = datetime.now() - timedelta(hours=2)
    
    # Buscar en los logs de hoy y ayer
    for days_ago in [0, 1]:
        date = (datetime.now() - timedelta(days=days_ago)).strftime("%Y-%m-%d")
        log_file = sessions_dir / f"sessions-{date}.jsonl"
        
        if not log_file.exists():
            continue
        
        try:
            with open(log_file, "r", encoding="utf-8") as f:
                for line in f:
                    try:
                        entry = json.loads(line)
                        timestamp = datetime.fromisoformat(entry.get("timestamp", ""))
                        
                        if timestamp < cutoff:
                            continue
                        
                        # Buscar tools de write
                        if entry.get("event") in ["tool_use", "file_save"]:
                            file_path = entry.get("file", "").replace("\\", "/")
                            if any(file_path.startswith(p) for p in PRODUCT_PATHS):
                                return True
                    except:
                        continue
        except:
            continue
    
    return False

def has_recent_decision():
    """Revisa si hay decision log en las últimas 2 horas."""
    decisions_dir = TRACE_DIR / "decisions"
    if not decisions_dir.exists():
        return False
    
    cutoff = datetime.now() - timedelta(hours=2)
    
    for f in decisions_dir.glob("*.md"):
        mtime = datetime.fromtimestamp(f.stat().st_mtime)
        if mtime > cutoff:
            return True
    
    return False

def main():
    # Leer stdin (opcional)
    try:
        stdin_data = json.loads(sys.stdin.read())
    except:
        stdin_data = {}
    
    # Check
    had_writes = check_recent_product_writes()
    has_decision = has_recent_decision()
    
    if had_writes and not has_decision:
        print("\n" + "=" * 60)
        print("⚠️  STOP REMINDER — Decision log faltante")
        print("=" * 60)
        print("Esta sesión tocó código de producto pero NO hay decision log reciente.")
        print()
        print("Para cerrar correctamente:")
        print("  1. Creá .harness/trace/decisions/YYYY-MM-DD-descripcion.md")
        print("  2. Incluí: qué se hizo, por qué, qué quedó out-of-scope, bench result")
        print("  3. Si hubo reviewer FAIL, incluí el deviation loop")
        print()
        print("Template: .harness/harness/templates/DECISION.md")
        print("=" * 60)
    
    # Exit 0 siempre (no bloquea Stop, solo avisa)
    sys.exit(0)

if __name__ == "__main__":
    main()
