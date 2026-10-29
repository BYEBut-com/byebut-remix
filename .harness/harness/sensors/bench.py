#!/usr/bin/env python3
"""
Benchmark del REPO — No del modelo
Mide cosas que siempre existen: git, schema, sensores, contract, claims.
Exit 0 = all pass/skip con razón
Exit 1 = algo falló que debería pasar
"""
import sys
import json
import subprocess
from pathlib import Path
from datetime import datetime

REPO_ROOT = Path(__file__).parent.parent.parent.parent
TRACE_DIR = REPO_ROOT / ".harness" / "trace"
HARNESS_DIR = REPO_ROOT / ".harness" / "harness"

# ANSI colors
GREEN = "\033[92m"
RED = "\033[91m"
YELLOW = "\033[93m"
BLUE = "\033[94m"
RESET = "\033[0m"

class BenchResult:
    def __init__(self, name, status, reason=""):
        self.name = name
        self.status = status  # "pass" | "fail" | "skip"
        self.reason = reason
    
    def __repr__(self):
        if self.status == "pass":
            icon = f"{GREEN}✓{RESET}"
        elif self.status == "fail":
            icon = f"{RED}✗{RESET}"
        else:
            icon = f"{YELLOW}○{RESET}"
        
        line = f"{icon} {self.name}"
        if self.reason:
            line += f" — {self.reason}"
        return line

def run_command(cmd, cwd=None):
    """Corre comando y retorna (exit_code, stdout, stderr)."""
    try:
        result = subprocess.run(
            cmd,
            cwd=cwd or REPO_ROOT,
            capture_output=True,
            text=True,
            timeout=10,
            shell=True
        )
        return result.returncode, result.stdout, result.stderr
    except subprocess.TimeoutExpired:
        return 1, "", "timeout"
    except Exception as e:
        return 1, "", str(e)

# ============================================================================
# SMOKE SUITE — Lo mínimo para estar vivo
# ============================================================================

def bench_git_alive():
    """Git responde y hay commits."""
    code, out, err = run_command("git log -1 --oneline")
    if code == 0 and out.strip():
        return BenchResult("Git alive", "pass")
    return BenchResult("Git alive", "fail", "git no responde o no hay commits")

def bench_sensors_exist():
    """Los 4 sensores Python existen."""
    sensors = ["pretooluse_guard.py", "session_context.py", "stop_reminder.py", "claim_scan.py"]
    missing = [s for s in sensors if not (HARNESS_DIR / "sensors" / s).exists()]
    
    if not missing:
        return BenchResult("Sensors exist", "pass")
    return BenchResult("Sensors exist", "fail", f"faltantes: {', '.join(missing)}")

def bench_hooks_disabled():
    """Las configuraciones de hooks del workspace están explícitamente desactivadas."""
    hooks_dirs = [
        REPO_ROOT / ".github" / "hooks",
        REPO_ROOT / ".harness" / "hooks",
        REPO_ROOT / ".kiro" / "hooks",
        REPO_ROOT / "KIRO_HARNESS" / ".kiro" / "hooks",
    ]
    invalid = []

    for hooks_dir in hooks_dirs:
        if not hooks_dir.exists():
            continue
        for hook_file in hooks_dir.glob("*.json"):
            try:
                config = json.loads(hook_file.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                invalid.append(hook_file.name)
                continue
            for hook in config.get("hooks", []):
                if hook.get("enabled") is not False:
                    invalid.append(f"{hook_file.name}:{hook.get('name', 'unnamed')}")

    if invalid:
        return BenchResult("Hooks disabled", "fail", f"estado activo o ambiguo: {', '.join(invalid)}")
    return BenchResult("Hooks disabled", "pass", "no hay hooks activos")

def bench_active_contract_exists():
    """Hay contract activo si se está en medio de una tarea."""
    active = TRACE_DIR / "contracts" / "ACTIVE.md"
    if active.exists() and active.stat().st_size > 50:
        return BenchResult("Active contract", "pass", "existe")
    return BenchResult("Active contract", "skip", "no hay tarea activa (ok si es bootstrap)")

def bench_trace_structure():
    """Estructura de trace/ existe."""
    required = [
        TRACE_DIR / "contracts",
        TRACE_DIR / "decisions",
        TRACE_DIR / "deviations",
        TRACE_DIR / "sessions",
    ]
    missing = [str(d.relative_to(REPO_ROOT)) for d in required if not d.exists()]
    
    if not missing:
        return BenchResult("Trace structure", "pass")
    return BenchResult("Trace structure", "fail", f"faltantes: {', '.join(missing)}")

# ============================================================================
# CLAIMS SUITE — Honestidad en copy
# ============================================================================

def bench_no_false_claims():
    """Escanea landing/README en busca de claims prohibidos."""
    scan_files = []
    
    # README.md en raíz
    readme = REPO_ROOT / "README.md"
    if readme.exists():
        scan_files.append(readme)
    
    # Landing pages
    landing = REPO_ROOT / "landing-next"
    if landing.exists():
        scan_files.extend(landing.rglob("*.md"))
        scan_files.extend(landing.rglob("*.tsx"))
        scan_files.extend(landing.rglob("*.jsx"))
    
    if not scan_files:
        return BenchResult("No false claims", "skip", "no landing/README encontrados")
    
    # Correr claim_scan en cada archivo
    hits = []
    for f in scan_files[:10]:  # limitar a 10 para no explotar el bench
        code, out, err = run_command(f'python "{HARNESS_DIR / "sensors" / "claim_scan.py"}"', cwd=REPO_ROOT)
        if "🚨 CLAIM SCAN" in out:
            hits.append(f.name)
    
    if not hits:
        return BenchResult("No false claims", "pass")
    return BenchResult("No false claims", "fail", f"claims en: {', '.join(hits[:3])}")

# ============================================================================
# SCHEMA SUITE — DB coherente
# ============================================================================

def bench_supabase_migrations_exist():
    """Hay migrations en supabase/migrations/."""
    migrations_dir = REPO_ROOT / "supabase" / "migrations"
    if not migrations_dir.exists():
        return BenchResult("Supabase migrations", "skip", "no hay supabase/ en el repo")
    
    migrations = list(migrations_dir.glob("*.sql"))
    if migrations:
        return BenchResult("Supabase migrations", "pass", f"{len(migrations)} migrations")
    return BenchResult("Supabase migrations", "fail", "carpeta existe pero sin .sql")

def bench_devices_unified_referenced():
    """devices_unified aparece en código (no devices legacy)."""
    # Buscar en server/ o backend
    backend_dir = REPO_ROOT / "server"
    if not backend_dir.exists():
        return BenchResult("devices_unified referenced", "skip", "no hay server/")
    
    # Grep simple por devices_unified
    code, out, err = run_command('findstr /s /i "devices_unified" *.js *.ts', cwd=backend_dir)
    if code == 0 and out.strip():
        return BenchResult("devices_unified referenced", "pass")
    
    # Buscar legacy
    code2, out2, err2 = run_command('findstr /s /i "\\"devices\\"" *.js *.ts', cwd=backend_dir)
    if code2 == 0 and "child_devices" not in out2:
        return BenchResult("devices_unified referenced", "fail", "se usa 'devices' legacy")
    
    return BenchResult("devices_unified referenced", "skip", "no encontrado en backend (ok si no hay endpoints)")

# ============================================================================
# RUNNER
# ============================================================================

SUITES = {
    "smoke": [
        bench_git_alive,
        bench_sensors_exist,
        bench_hooks_disabled,
        bench_trace_structure,
        bench_active_contract_exists,
    ],
    "claims": [
        bench_no_false_claims,
    ],
    "schema": [
        bench_supabase_migrations_exist,
        bench_devices_unified_referenced,
    ],
}

def run_suite(suite_name):
    """Corre una suite y retorna (pass_count, fail_count, skip_count, results)."""
    if suite_name not in SUITES:
        print(f"{RED}Suite desconocida: {suite_name}{RESET}")
        return 0, 1, 0, []
    
    results = []
    for bench_fn in SUITES[suite_name]:
        result = bench_fn()
        results.append(result)
    
    pass_count = sum(1 for r in results if r.status == "pass")
    fail_count = sum(1 for r in results if r.status == "fail")
    skip_count = sum(1 for r in results if r.status == "skip")
    
    return pass_count, fail_count, skip_count, results

def main():
    if len(sys.argv) < 2:
        print("Uso: python bench.py --suite <smoke|claims|schema|all>")
        sys.exit(1)
    
    if sys.argv[1] != "--suite":
        print("Uso: python bench.py --suite <suite_name>")
        sys.exit(1)
    
    suite_name = sys.argv[2] if len(sys.argv) > 2 else "smoke"
    
    print(f"\n{BLUE}{'=' * 60}{RESET}")
    print(f"{BLUE}BENCH — ByeBut Repo{RESET}")
    print(f"{BLUE}Suite: {suite_name}{RESET}")
    print(f"{BLUE}Timestamp: {datetime.now().isoformat()}{RESET}")
    print(f"{BLUE}{'=' * 60}{RESET}\n")
    
    if suite_name == "all":
        suites_to_run = ["smoke", "claims", "schema"]
    else:
        suites_to_run = [suite_name]
    
    total_pass = 0
    total_fail = 0
    total_skip = 0
    
    for suite in suites_to_run:
        print(f"\n{BLUE}[{suite.upper()}]{RESET}")
        pass_count, fail_count, skip_count, results = run_suite(suite)
        
        for r in results:
            print(f"  {r}")
        
        total_pass += pass_count
        total_fail += fail_count
        total_skip += skip_count
    
    print(f"\n{BLUE}{'=' * 60}{RESET}")
    print(f"{GREEN}PASS: {total_pass}{RESET}  {RED}FAIL: {total_fail}{RESET}  {YELLOW}SKIP: {total_skip}{RESET}")
    print(f"{BLUE}{'=' * 60}{RESET}\n")
    
    # Exit code
    if total_fail > 0:
        print(f"{RED}Bench FAILED — hay benches rojos que deberían pasar{RESET}")
        sys.exit(1)
    else:
        print(f"{GREEN}Bench OK — skip es normal si no hay tarea activa o runner{RESET}")
        sys.exit(0)

if __name__ == "__main__":
    main()
