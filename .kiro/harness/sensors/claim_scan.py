#!/usr/bin/env python3
"""
Claim Scanner — PostFileSave
Busca claims falsos en archivos de landing/README/docs.
Patterns prohibidos: E2E completo, Ceibal, LocalFirst 100%, agent-prod sin contract.
No bloquea, solo alerta.
"""
import sys
import json
import re
from pathlib import Path
from datetime import datetime

REPO_ROOT = Path(__file__).parent.parent.parent.parent
TRACE_DIR = REPO_ROOT / ".kiro" / "trace"

# Patterns de bullshit marketing
CLAIM_PATTERNS = [
    (r"end[\s-]*to[\s-]*end|e2e[\s]*complete?", "E2E completo"),
    (r"ceibal|plan\s+ceibal", "Ceibal (no lanzado)"),
    (r"100%\s*local[\s-]*first|local[\s-]*first\s*100%", "LocalFirst 100%"),
    (r"agent[\s-]*prod(uction)?|production[\s-]*agent", "Agent prod (experimental)"),
    (r"compliance[\s-]*(completo|full|total)", "Compliance completo (no auditado)"),
    (r"gdpr[\s-]*certified|gdpr[\s-]*compliant", "GDPR certified (no auditado)"),
    (r"enterprise[\s-]*ready", "Enterprise ready (GTM fase 2)"),
    (r"escuelas.*listo|ready.*schools", "Escuelas (GTM fase 3)"),
]

def scan_file_for_claims(file_path):
    """Escanea un archivo en busca de claims prohibidos."""
    try:
        content = Path(file_path).read_text(encoding="utf-8")
    except Exception as e:
        print(f"⚠️  Error leyendo {file_path}: {e}", file=sys.stderr)
        return []
    
    hits = []
    for pattern, description in CLAIM_PATTERNS:
        matches = re.finditer(pattern, content, re.IGNORECASE)
        for match in matches:
            line_num = content[:match.start()].count('\n') + 1
            hits.append({
                "description": description,
                "line": line_num,
                "text": match.group(0),
            })
    
    return hits

def log_scan(file_path, hits, stdin_data):
    """Loguea el scan en trace/sessions/"""
    sessions_dir = TRACE_DIR / "sessions"
    sessions_dir.mkdir(parents=True, exist_ok=True)
    
    today = datetime.now().strftime("%Y-%m-%d")
    log_file = sessions_dir / f"sessions-{today}.jsonl"
    
    entry = {
        "timestamp": datetime.now().isoformat(),
        "event": "claim_scan",
        "file": str(file_path),
        "hits": len(hits),
        "details": hits[:5],  # primeras 5 hits
        "session_id": stdin_data.get("sessionId", "unknown")
    }
    
    with open(log_file, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry) + "\n")

def main():
    # Leer stdin
    try:
        stdin_data = json.loads(sys.stdin.read())
        file_path = stdin_data.get("filePath", "")
    except:
        print("⚠️  claim_scan: no stdin JSON", file=sys.stderr)
        sys.exit(0)
    
    if not file_path:
        sys.exit(0)
    
    # Escanear
    hits = scan_file_for_claims(file_path)
    
    # Loguear
    log_scan(file_path, hits, stdin_data)
    
    # Output
    if hits:
        print("\n" + "=" * 60)
        print("🚨 CLAIM SCAN — Posibles claims falsos detectados")
        print("=" * 60)
        print(f"Archivo: {file_path}")
        print(f"Hits: {len(hits)}\n")
        
        for hit in hits[:5]:  # mostrar primeras 5
            print(f"  ❌ Línea {hit['line']}: {hit['description']}")
            print(f"     Texto: \"{hit['text']}\"")
        
        if len(hits) > 5:
            print(f"\n  ... y {len(hits) - 5} hits más")
        
        print("\n⚠️  Verificá que estos claims estén en el contract activo.")
        print("    Si no, eliminá o reemplazá por lenguaje honesto.")
        print("=" * 60)
    
    # Exit 0 = no bloquea, solo alerta
    sys.exit(0)

if __name__ == "__main__":
    main()
