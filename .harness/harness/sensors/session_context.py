#!/usr/bin/env python3
"""
Session Start Context Injection
Genera el bloque HARNESS CONTEXT con contract activo, últimas decisions, deviations.
Output va a stdout → Kiro lo inyecta al contexto del agente.
"""
import sys
import json
from pathlib import Path
from datetime import datetime

REPO_ROOT = Path(__file__).parent.parent.parent.parent
TRACE_DIR = REPO_ROOT / ".harness" / "trace"

def read_active_contract():
    """Lee .harness/trace/contracts/ACTIVE.md si existe."""
    active = TRACE_DIR / "contracts" / "ACTIVE.md"
    if active.exists():
        return active.read_text(encoding="utf-8")
    return None

def read_latest_decisions(n=3):
    """Lee las últimas N decision logs."""
    decisions_dir = TRACE_DIR / "decisions"
    if not decisions_dir.exists():
        return []
    
    files = sorted(decisions_dir.glob("*.md"), key=lambda f: f.stat().st_mtime, reverse=True)
    decisions = []
    for f in files[:n]:
        decisions.append({
            "file": f.name,
            "preview": f.read_text(encoding="utf-8")[:300]  # primeros 300 chars
        })
    return decisions

def read_latest_deviations(n=3):
    """Lee las últimas N deviations."""
    deviations_dir = TRACE_DIR / "deviations"
    if not deviations_dir.exists():
        return []
    
    files = sorted(deviations_dir.glob("*.md"), key=lambda f: f.stat().st_mtime, reverse=True)
    deviations = []
    for f in files[:n]:
        deviations.append({
            "file": f.name,
            "preview": f.read_text(encoding="utf-8")[:200]
        })
    return deviations

def log_session_start(stdin_data):
    """Loguea el session_start en trace/sessions/ (JSONL)."""
    sessions_dir = TRACE_DIR / "sessions"
    sessions_dir.mkdir(parents=True, exist_ok=True)
    
    today = datetime.now().strftime("%Y-%m-%d")
    log_file = sessions_dir / f"sessions-{today}.jsonl"
    
    entry = {
        "timestamp": datetime.now().isoformat(),
        "event": "session_start",
        "session_id": stdin_data.get("sessionId", "unknown"),
        "workspace": stdin_data.get("workspaceFolder", "unknown")
    }
    
    with open(log_file, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry) + "\n")

def main():
    # Leer stdin (Kiro pasa contexto como JSON)
    try:
        stdin_data = json.loads(sys.stdin.read())
    except:
        stdin_data = {}
    
    # Loguear
    log_session_start(stdin_data)
    
    # Generar contexto
    contract = read_active_contract()
    decisions = read_latest_decisions()
    deviations = read_latest_deviations()
    
    print("=" * 60)
    print("🔧 HARNESS CONTEXT — Session Start")
    print("=" * 60)
    
    if contract:
        print("\n📋 ACTIVE CONTRACT:")
        print(contract[:500])  # preview
        if len(contract) > 500:
            print("\n[...truncado, ver .harness/trace/contracts/ACTIVE.md]")
    else:
        print("\n⚠️  NO HAY CONTRACT ACTIVO")
        print("Si esta sesión va a tocar producto, creá .harness/trace/contracts/ACTIVE.md")
    
    if decisions:
        print(f"\n📝 ÚLTIMAS {len(decisions)} DECISIONS:")
        for d in decisions:
            print(f"  - {d['file']}")
            print(f"    {d['preview'][:150]}...")
    else:
        print("\n📝 No hay decisions previas")
    
    if deviations:
        print(f"\n🔄 ÚLTIMAS {len(deviations)} DEVIATIONS:")
        for dev in deviations:
            print(f"  - {dev['file']}")
            print(f"    {dev['preview'][:100]}...")
    else:
        print("\n🔄 No hay deviations recientes")
    
    print("\n" + "=" * 60)
    print("Recordá: CONTRACT → PLAN → IMPLEMENTER → REVIEWER → BENCH → DECISION")
    print("=" * 60)
    
    # Exit 0 = success, stdout se inyecta al contexto
    sys.exit(0)

if __name__ == "__main__":
    main()
