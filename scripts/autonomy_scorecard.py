#!/usr/bin/env python3
"""Autonomy Scorecard — medición propia del loop predict→execute→learn de ByeBut.

Recolecta métricas REALES de los sidecars vivos + disco + git, y las compara
contra el scorecard anterior para reportar deltas (evolución en %).

Fuentes (todas verificadas contra código el 2026-11-14):
  - GET  :8087/api/v1/battery/stats            knowledge battery (registros, growth 24h)
  - GET  :8087/api/v1/battery/quality          quality gate (verified_ratio, fine_tune_eligible)
  - GET  :8087/api/v1/battery/finetune-progress progreso a masa crítica (target 2000)
  - GET  :8087/api/v1/predictions/repo/context snapshot AST syn del repo (~18s, cache 10min)
  - POST :8087/api/v1/predictions/agent-performance   predict por agente (samples reales)
  - GET  :{8080,8083,8087,8090,8091}/health    sidecars up/down
  - disco: .agents/training/canonical/self_generated/*.jsonl (lineas = records)
  - docs/FACTCHECK_BENCHMARK.md                accuracy del benchmark factual
  - git log --since=24h                        commits/archivos tocados

Uso:
    python scripts/autonomy_scorecard.py [--label baseline] [--no-repo-context]
    python scripts/autonomy_scorecard.py --diff   # solo muestra delta vs último

Salida:
    reports/autonomy/scorecard-<UTC>.json
    reports/autonomy/LATEST.md   (resumen legible + deltas vs anterior)
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "reports" / "autonomy"
PRED_URL = os.environ.get("PRED_URL", "http://localhost:8087")


def _sidecar_key():
    k = os.environ.get("SIDECAR_API_KEY")
    if k:
        return k.strip().strip('"').strip("'")
    env_file = ROOT / ".env"
    if env_file.is_file():
        for line in env_file.read_text(encoding="utf-8", errors="replace").splitlines():
            if line.startswith("SIDECAR_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return None


SIDECAR_KEY = _sidecar_key()
HEADERS = {"Accept": "application/json"}
if SIDECAR_KEY:
    HEADERS["X-Sidecar-Key"] = SIDECAR_KEY
CANONICAL = ROOT / ".agents" / "training" / "canonical"
SELF_GEN = CANONICAL / "self_generated"

SIDECAR_PORTS = {
    8080: "rust-sidecar (monolito L1)",
    8083: "rust-media-sidecar (fusion)",
    8084: "rust-autonomous-sidecar (agentes)",
    8087: "rust-prediction-sidecar",
    8090: "rust-game-dev-sidecar",
    8091: "rust-sidecar-core",
}


def http_get(url, timeout=20):
    req = urllib.request.Request(url, headers=dict(HEADERS))
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def http_post(url, payload, timeout=20):
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", **HEADERS},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def safe(fn, default=None):
    try:
        return fn()
    except Exception as e:
        return {"error": str(e)[:200]} if default is None else default


def pct_delta(new, old):
    if old in (None, 0):
        return None
    return round((new - old) / old * 100, 2)


# ─── Recolectores ────────────────────────────────────────────────────────────

def collect_sidecars():
    up = {}
    for port, name in SIDECAR_PORTS.items():
        t0 = time.time()
        try:
            code = safe(lambda p=port: urllib.request.urlopen(
                f"http://localhost:{p}/health", timeout=3).status, default=0)
            up[str(port)] = {"name": name, "up": code == 200,
                             "latency_ms": round((time.time() - t0) * 1000)}
        except Exception:
            up[str(port)] = {"name": name, "up": False}
    return {"ports": up, "up_count": sum(1 for v in up.values() if v["up"]),
            "total": len(up)}


def collect_battery():
    stats = safe(lambda: http_get(f"{PRED_URL}/api/v1/battery/stats", timeout=30), {})
    quality = safe(lambda: http_get(f"{PRED_URL}/api/v1/battery/quality", timeout=30), {})
    progress = safe(lambda: http_get(f"{PRED_URL}/api/v1/battery/finetune-progress?target=2000", timeout=30), {})

    by_domain = stats.get("by_domain", {}) if isinstance(stats, dict) else {}
    agent_domains = sorted(k for k in by_domain if k.startswith("agent:"))

    # Agent performance loop: samples reales registradas via /record.
    agent_samples = 0
    agent_scored = 0
    agent_preds = []
    for d in agent_domains[:40]:
        agent = d.split(":", 1)[1]
        r = safe(lambda a=agent: http_post(
            f"{PRED_URL}/api/v1/predictions/agent-performance",
            {"agent_name": a, "task_type": ""}, timeout=10), {})
        if isinstance(r, dict) and "error" not in r:
            agent_samples += r.get("samples", 0)
            if r.get("source") == "agent_metrics":
                agent_scored += 1
                agent_preds.append(r.get("predicted_performance"))

    return {
        "stats": {
            "total_records": stats.get("total_records"),
            "sft_records": stats.get("sft_records"),
            "last_24h_records": stats.get("last_24h_records"),
            "generated_bytes": stats.get("generated_bytes"),
            "domains_count": len(by_domain),
            "agent_domains": len(agent_domains),
        } if isinstance(stats, dict) and "error" not in stats else stats,
        "quality": {
            "verified_ratio": quality.get("verified_ratio"),
            "verified_domains": quality.get("verified_domains"),
            "total_domains": quality.get("total_domains"),
            "fine_tune_eligible": quality.get("fine_tune_eligible"),
        } if isinstance(quality, dict) and "error" not in quality else quality,
        "finetune": progress if isinstance(progress, dict) else progress,
        "agent_loop": {
            "agents_tracked": len(agent_domains),
            "executions_sampled": agent_samples,
            "agents_with_metrics": agent_scored,
            "avg_predicted_performance": round(sum(agent_preds) / len(agent_preds), 3) if agent_preds else None,
        },
    }


def collect_repo_context(include=True):
    if not include:
        return {"skipped": True}
    snap = safe(lambda: http_get(f"{PRED_URL}/api/v1/predictions/repo/context", timeout=120), {})
    if not isinstance(snap, dict) or "error" in snap:
        return snap
    declared = snap.get("rust_sidecar_modules_declared", [])
    wired = snap.get("rust_sidecar_modules_wired", [])
    api_mods = [m for m in declared if m.startswith("api::") or m == "api"]
    return {
        "collected_at": snap.get("collected_at"),
        "collection_ms": snap.get("collection_ms"),
        "rust_files": snap.get("rust_files"),
        "rust_loc": snap.get("rust_loc"),
        "ts_files": snap.get("ts_files"),
        "ts_loc": snap.get("ts_loc"),
        "test_functions": snap.get("test_functions"),
        "unwrap_calls": snap.get("unwrap_calls"),
        "todo_markers": snap.get("todo_markers"),
        "api_route_files": snap.get("api_route_files"),
        "next_pages": snap.get("next_pages"),
        "sql_migrations": snap.get("sql_migrations"),
        "markdown_docs": snap.get("markdown_docs"),
        "modules": {
            "declared": len(declared),
            "wired": len(wired),
            "mentioned_only": len(snap.get("rust_sidecar_modules_mentioned_only", [])),
            "orphan_candidates": len(snap.get("rust_sidecar_modules_orphan_candidates", [])),
            "wired_pct": round(len(wired) / len(declared) * 100, 2) if declared else None,
            "api_modules": len(api_mods),
        },
    }


def collect_self_generated():
    out = {}
    if SELF_GEN.is_dir():
        for f in sorted(SELF_GEN.glob("*.jsonl")):
            try:
                with open(f, "r", encoding="utf-8", errors="replace") as fh:
                    out[f.name] = sum(1 for _ in fh)
            except OSError:
                out[f.name] = None
    fb = SELF_GEN / "prediction_feedback.jsonl"
    out["_prediction_feedback_exists"] = fb.exists()
    # Fuentes externas (harvesters): records que entraron desde fuera del repo.
    out["_external_sources"] = {
        "github_repos": out.get("github_repos.jsonl") or 0,
    }
    return out


def collect_factcheck_benchmark():
    p = ROOT / "docs" / "FACTCHECK_BENCHMARK.md"
    if not p.exists():
        return None
    txt = p.read_text(encoding="utf-8", errors="replace")
    m = re.search(r"\*\*Fecha\*\*:\s*(\S+)", txt)
    # fila | overall | N | ok | acc |
    row = re.search(r"\|\s*overall\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*([\d.]+)%\s*\|", txt)
    abst = re.search(r"Tasa de abstención.*?:\s*([\d.]+)%", txt)
    false_det = re.search(r"Detección de claims falsos\*\*:\s*(\d+)/(\d+)", txt)
    return {
        "date": m.group(1) if m else None,
        "overall_accuracy_pct": float(row.group(3)) if row else None,
        "claims": int(row.group(1)) if row else None,
        "abstention_pct": float(abst.group(1)) if abst else None,
        "false_claims_caught": f"{false_det.group(1)}/{false_det.group(2)}" if false_det else None,
    }


def collect_git():
    def git(*args):
        r = subprocess.run(["git", "-C", str(ROOT)] + list(args),
                           capture_output=True, text=True, timeout=30)
        return r.stdout.strip() if r.returncode == 0 else ""
    since = "24 hours ago"
    log = git("log", f"--since={since}", "--oneline")
    commits = [l for l in log.splitlines() if l.strip()]
    stat = git("log", f"--since={since}", "--numstat", "--format=")
    files_changed = set()
    lines_added = lines_removed = 0
    for line in stat.splitlines():
        parts = line.split("\t")
        if len(parts) >= 3:
            files_changed.add(parts[-1])
            try:
                lines_added += int(parts[0])
                lines_removed += int(parts[1])
            except ValueError:
                pass
    last = git("log", "-1", "--format=%h %cI %s")
    return {
        "commits_24h": len(commits),
        "commit_subjects_24h": [c.split(None, 1)[-1][:80] for c in commits[:20]],
        "files_changed_24h": len(files_changed),
        "lines_added_24h": lines_added,
        "lines_removed_24h": lines_removed,
        "last_commit": last,
    }


# ─── Deltas y score ──────────────────────────────────────────────────────────

def latest_previous(out_dir):
    files = sorted(out_dir.glob("scorecard-*.json"))
    return files[-1] if files else None


def build_report(data, prev):
    """Arma el resumen legible + sección de deltas vs scorecard anterior."""
    def g(path, src=None):
        src = data if src is None else src
        for k in path:
            if not isinstance(src, dict):
                return None
            src = src.get(k)
        return src

    battery = data.get("battery", {})
    quality = battery.get("quality", {}) if isinstance(battery.get("quality"), dict) else {}
    finetune = battery.get("finetune", {}) if isinstance(battery.get("finetune"), dict) else {}
    repo = data.get("repo_context", {})
    modules = repo.get("modules", {}) if isinstance(repo.get("modules"), dict) else {}
    agent_loop = battery.get("agent_loop", {})

    metrics = {
        "dataset_total_records": g(["stats", "total_records"], battery),
        "dataset_growth_24h": g(["stats", "last_24h_records"], battery),
        "verified_ratio": quality.get("verified_ratio"),
        "fine_tune_eligible": quality.get("fine_tune_eligible"),
        "finetune_pct": finetune.get("pct"),
        "module_wired_pct": modules.get("wired_pct"),
        "orphan_candidates": modules.get("orphan_candidates"),
        "unwrap_calls": repo.get("unwrap_calls"),
        "todo_markers": repo.get("todo_markers"),
        "test_functions": repo.get("test_functions"),
        "api_route_files": repo.get("api_route_files"),
        "agent_executions_sampled": agent_loop.get("executions_sampled"),
        "github_repo_records": (data.get("self_generated", {}).get("_external_sources", {}) or {}).get("github_repos"),
        "self_generated_total": sum(
            v for k, v in (data.get("self_generated", {}) or {}).items()
            if not k.startswith("_") and isinstance(v, int)
        ),
        "sidecars_up": data.get("sidecars", {}).get("up_count"),
        "commits_24h": data.get("git", {}).get("commits_24h"),
        "factcheck_accuracy_pct": (data.get("factcheck") or {}).get("overall_accuracy_pct"),
    }

    # Deltas vs previo (solo claves escalares presentes en ambos)
    deltas = {}
    if prev:
        pm = prev.get("metrics", {})
        for k, v in metrics.items():
            if isinstance(v, (int, float)) and isinstance(pm.get(k), (int, float)):
                d = round(v - pm[k], 4)
                deltas[k] = {"prev": pm[k], "now": v, "delta": d,
                             "delta_pct": pct_delta(v, pm[k])}

    # Score de autonomía 0-100 (heurístico, honesto: pondera señales reales).
    # Cada componente aporta (puntos, peso_máximo); el score se normaliza por
    # los componentes realmente medidos — correr con --no-repo-context no
    # castiga el score, solo reduce la cobertura.
    parts = []  # (points, max_points)
    if metrics["dataset_growth_24h"] is not None:
        parts.append((min(metrics["dataset_growth_24h"] / 100, 1.0) * 20, 20))
    if metrics["finetune_pct"] is not None:
        parts.append((min(metrics["finetune_pct"], 1.0) * 25, 25))
    if metrics["verified_ratio"] is not None:
        parts.append((metrics["verified_ratio"] * 20, 20))
    if metrics["module_wired_pct"] is not None:
        parts.append((metrics["module_wired_pct"] / 100 * 15, 15))
    if metrics["sidecars_up"] is not None:
        parts.append((metrics["sidecars_up"] / 6 * 10, 10))
    if metrics["agent_executions_sampled"] is not None:
        parts.append((min(metrics["agent_executions_sampled"] / 500, 1.0) * 10, 10))
    if metrics.get("github_repo_records") is not None:
        parts.append((min(metrics["github_repo_records"] / 100, 1.0) * 5, 5))
    got = sum(p for p, _ in parts)
    mx = sum(w for _, w in parts)
    autonomy_score = round(got / mx * 100, 1) if mx else 0.0

    return metrics, deltas, autonomy_score


def render_md(data, metrics, deltas, score):
    L = []
    L.append("# AUTONOMY SCORECARD — ByeBut")
    L.append("")
    L.append(f"**Generado**: {data['generated_at']} · **Ventana commits**: últimas 24h")
    L.append(f"**Autonomy score** (heurístico 0-100): **{score}**")
    L.append("")
    L.append("## Métricas clave")
    L.append("")
    L.append("| Métrica | Valor | Δ vs anterior |")
    L.append("|---|---|---|")
    labels = {
        "dataset_total_records": "Records en dataset canónico",
        "dataset_growth_24h": "Records nuevos (24h)",
        "verified_ratio": "Verified ratio (ground truth)",
        "fine_tune_eligible": "Records elegibles fine-tune",
        "finetune_pct": "% progreso a masa crítica (2000)",
        "module_wired_pct": "% módulos wired (AST syn)",
        "orphan_candidates": "Módulos huérfanos candidatos",
        "unwrap_calls": "unwrap/expect en .rs",
        "todo_markers": "TODO/FIXME markers",
        "test_functions": "Funciones #[test]",
        "api_route_files": "Archivos con rutas API",
        "agent_executions_sampled": "Ejecuciones de agente registradas",
        "github_repo_records": "Repos GitHub harvestados",
        "self_generated_total": "Total self_generated records",
        "sidecars_up": "Sidecars arriba (de 6)",
        "commits_24h": "Commits últimas 24h",
        "factcheck_accuracy_pct": "Factcheck benchmark accuracy %",
    }
    for k, label in labels.items():
        v = metrics.get(k)
        d = deltas.get(k)
        vs = "—" if v is None else (f"{v:.3f}" if isinstance(v, float) else str(v))
        ds = "—"
        if d:
            ds = f"{d['delta']:+.3f} ({d['delta_pct']:+.1f}%)" if d["delta_pct"] is not None else f"{d['delta']:+.3f}"
        L.append(f"| {label} | {vs} | {ds} |")
    L.append("")

    sc = data.get("sidecars", {})
    L.append("## Sidecars")
    L.append("")
    L.append("| Puerto | Servicio | Estado | Latencia |")
    L.append("|---|---|---|---|")
    for port, info in sc.get("ports", {}).items():
        L.append(f"| {port} | {info['name']} | {'✅ up' if info['up'] else '❌ down'} | {info.get('latency_ms','—')}ms |")
    L.append("")

    al = data.get("battery", {}).get("agent_loop", {})
    L.append("## Agent performance loop (predict→execute→learn)")
    L.append("")
    L.append(f"- Agentes con dominio en battery: **{al.get('agents_tracked')}**")
    L.append(f"- Ejecuciones con métricas reales (samples): **{al.get('executions_sampled')}**")
    L.append(f"- Agentes con score no-prior: **{al.get('agents_with_metrics')}**")
    if al.get("avg_predicted_performance") is not None:
        L.append(f"- Performance predicho promedio: **{al['avg_predicted_performance']}**")
    L.append("")

    git = data.get("git", {})
    L.append("## Git (24h)")
    L.append("")
    L.append(f"- Commits: **{git.get('commits_24h')}** · archivos tocados: **{git.get('files_changed_24h')}** · +{git.get('lines_added_24h')}/-{git.get('lines_removed_24h')} líneas")
    L.append(f"- Último commit: `{git.get('last_commit','')}`")
    subs = git.get("commit_subjects_24h", [])
    if subs:
        L.append("- Subjects:")
        for s in subs[:10]:
            L.append(f"  - {s}")
    L.append("")

    sg = data.get("self_generated", {})
    if sg:
        L.append("## Self-generated datasets (líneas JSONL)")
        L.append("")
        L.append("| Archivo | Records |")
        L.append("|---|---|")
        for k, v in sg.items():
            if not k.startswith("_"):
                L.append(f"| {k} | {v} |")
        L.append("")

    fc = data.get("factcheck")
    if fc:
        L.append("## Factcheck benchmark (último doc)")
        L.append("")
        L.append(f"- Fecha: {fc.get('date')} · accuracy: **{fc.get('overall_accuracy_pct')}%** ({fc.get('claims')} claims)")
        L.append(f"- Abstención: {fc.get('abstention_pct')}% · falsos detectados: {fc.get('false_claims_caught')}")
        L.append("")
    return "\n".join(L)


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    args = set(sys.argv[1:])
    label = None
    if "--label" in args:
        i = sys.argv.index("--label")
        label = sys.argv[i + 1] if i + 1 < len(sys.argv) else "run"
    include_repo = "--no-repo-context" not in args

    t0 = time.time()
    data = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "label": label,
        "prediction_url": PRED_URL,
    }
    print("[1/6] sidecars health...", flush=True)
    data["sidecars"] = collect_sidecars()
    print("[2/6] knowledge battery...", flush=True)
    data["battery"] = collect_battery()
    print("[3/6] repo context (AST syn, ~18s)...", flush=True)
    data["repo_context"] = collect_repo_context(include_repo)
    print("[4/6] self_generated datasets...", flush=True)
    data["self_generated"] = collect_self_generated()
    print("[5/6] factcheck benchmark + git...", flush=True)
    data["factcheck"] = collect_factcheck_benchmark()
    data["git"] = collect_git()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    prev_path = latest_previous(OUT_DIR)
    prev = None
    if prev_path and prev_path.name != f"scorecard-{data['generated_at'].replace(':','').replace('-','')}.json":
        try:
            prev = json.loads(prev_path.read_text(encoding="utf-8"))
        except Exception:
            prev = None

    metrics, deltas, score = build_report(data, prev)
    data["metrics"] = metrics
    data["deltas_vs_previous"] = deltas
    data["autonomy_score"] = score
    data["previous_scorecard"] = prev_path.name if prev_path else None
    data["elapsed_s"] = round(time.time() - t0, 1)

    stamp = data["generated_at"].replace(":", "").replace("-", "")
    json_path = OUT_DIR / f"scorecard-{stamp}.json"
    json_path.write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
    md = render_md(data, metrics, deltas, score)
    (OUT_DIR / "LATEST.md").write_text(md, encoding="utf-8")

    print(md)
    print(f"\nJSON: {json_path}\nMD:   {OUT_DIR / 'LATEST.md'}\n({data['elapsed_s']}s total)")


if __name__ == "__main__":
    main()
