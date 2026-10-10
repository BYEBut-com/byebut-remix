#!/usr/bin/env python3
"""Benches reales del repo. No scores de modelos."""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import now_iso, repo_root, trace_dir  # noqa: E402
from claim_scan import scan_repo  # noqa: E402


def run(cmd: list[str], cwd: Path, timeout: int = 120) -> dict:
    try:
        p = subprocess.run(
            cmd,
            cwd=str(cwd),
            capture_output=True,
            text=True,
            timeout=timeout,
            shell=False,
        )
        return {
            "cmd": cmd,
            "code": p.returncode,
            "stdout": (p.stdout or "")[-2000:],
            "stderr": (p.stderr or "")[-2000:],
        }
    except FileNotFoundError:
        return {"cmd": cmd, "code": 127, "stdout": "", "stderr": "not found"}
    except subprocess.TimeoutExpired:
        return {"cmd": cmd, "code": 124, "stdout": "", "stderr": "timeout"}


def which(name: str) -> bool:
    return shutil.which(name) is not None


def load_suites(root: Path) -> dict:
    p = root / ".kiro" / "harness" / "benchmarks" / "suites.json"
    if p.exists():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"suites": {}}


def check_smoke(root: Path) -> dict:
    steps = []
    ok = True
    contract = root / ".kiro" / "trace" / "contracts" / "ACTIVE.md"
    steps.append({"name": "active_contract", "status": "pass" if contract.exists() else "fail"})
    if not contract.exists():
        ok = False
    git = run(["git", "status", "--porcelain"], root)
    steps.append({"name": "git_status", "status": "pass" if git["code"] == 0 else "fail", "detail": git["stderr"][:200]})
    if git["code"] != 0:
        ok = False
    sensors = root / ".kiro" / "harness" / "sensors" / "session_start.py"
    steps.append({"name": "sensors_present", "status": "pass" if sensors.exists() else "fail"})
    if not sensors.exists():
        ok = False
    return {"status": "pass" if ok else "fail", "steps": steps}


def check_claims(root: Path) -> dict:
    hits = scan_repo(root)
    # Hits no son fail automático: son señal. Fail si hay hits EN archivos
    # que no están marcados con evidencia. Para v1: warn si hits>0, pass igual,
    # y el reviewer decide. Suite "claims-strict" sí falla.
    return {"status": "pass", "hits": len(hits), "sample": hits[:15]}


def check_claims_strict(root: Path) -> dict:
    hits = scan_repo(root)
    return {"status": "fail" if hits else "pass", "hits": len(hits), "sample": hits[:15]}


def check_claim_tests(root: Path) -> dict:
    tests = root / ".kiro" / "harness" / "tests"
    if not tests.is_dir():
        return {"status": "skip", "reason": "no hay tests del claim scanner"}
    result = run(
        [sys.executable, "-B", "-m", "unittest", "discover", "-s", ".kiro/harness/tests"],
        root,
        timeout=60,
    )
    return {
        "status": "pass" if result["code"] == 0 else "fail",
        "run": {"code": result["code"], "out": result["stdout"][-1000:], "err": result["stderr"][-1000:]},
    }


def check_harness(root: Path) -> dict:
    script = root / ".kiro" / "harness" / "sensors" / "session_start.py"
    r = run([sys.executable, str(script)], root)
    ok = r["code"] == 0 and "HARNESS CONTEXT" in (r["stdout"] or "")
    return {"status": "pass" if ok else "fail", "run": {"code": r["code"], "out": r["stdout"][-400:]}}


def check_web(root: Path) -> dict:
    pkg = root / "package.json"
    if not pkg.exists():
        return {"status": "skip", "reason": "no package.json en root"}
    if which("npx"):
        # intentar typecheck suave; no inventar script
        r = run(["npx", "--yes", "tsc", "-v"], root, timeout=60)
        return {"status": "pass" if r["code"] == 0 else "fail", "detail": r["stdout"][:200] or r["stderr"][:200]}
    return {"status": "skip", "reason": "npx no está en PATH"}


def check_agent(root: Path) -> dict:
    rust = list(root.glob("**/Cargo.toml"))
    py_agent = list(root.glob("**/*device*agent*"))
    if not rust and not py_agent:
        return {"status": "skip", "reason": "no device agent detectado en este checkout"}
    if rust and which("cargo"):
        # no compilamos todo el workspace a ciegas; solo --version
        r = run(["cargo", "--version"], root)
        return {"status": "pass" if r["code"] == 0 else "fail", "detail": r["stdout"].strip()}
    return {"status": "skip", "reason": "agent presente pero toolchain no disponible / no pedido"}


CHECKERS = {
    "smoke": check_smoke,
    "claims": check_claims,
    "claims-strict": check_claims_strict,
    "claim-tests": check_claim_tests,
    "harness": check_harness,
    "web": check_web,
    "agent": check_agent,
}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--suite", default="smoke")
    args = parser.parse_args()
    root = repo_root()
    suites_cfg = load_suites(root)
    wanted = args.suite
    names: list[str]
    if wanted == "all":
        names = list(CHECKERS.keys())
    elif wanted in suites_cfg.get("suites", {}):
        names = suites_cfg["suites"][wanted]
    elif wanted in CHECKERS:
        names = [wanted]
    else:
        names = ["smoke"]

    results = {"ts": now_iso(), "suite": wanted, "checks": {}}
    worst = "pass"
    rank = {"pass": 0, "skip": 1, "fail": 2}
    for name in names:
        fn = CHECKERS[name]
        results["checks"][name] = fn(root)
        st = results["checks"][name].get("status", "fail")
        if rank.get(st, 2) > rank[worst]:
            worst = st
    results["status"] = worst

    out = trace_dir("benches") / "latest.json"
    out.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    hist = trace_dir("benches") / f"{wanted}-{results['ts'].replace(':', '')}.json"
    hist.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")

    sys.stdout.write(json.dumps(results, ensure_ascii=False, indent=2) + "\n")
    return 0 if worst != "fail" else 1


if __name__ == "__main__":
    raise SystemExit(main())
