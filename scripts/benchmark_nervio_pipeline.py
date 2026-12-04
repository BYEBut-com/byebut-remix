#!/usr/bin/env python3
"""Benchmark del pipeline Nervio ↔ enjambre Rust.

Mide, con datos reales (no estimados):
- latencia de ejecución por tarea del enjambre (:8084)
- eventos/decisiones registrados en .nervio/ (events.jsonl, decisions.jsonl)
- tasa de éxito, rechazos de la médula, agent:execute events
- verificación end-to-end del gate write_intent (advisory)

Uso:
  python scripts/benchmark_nervio_pipeline.py [--tasks N] [--out docs/REPORT.md]

Requiere sidecars vivos (:8080 monolito, :8084 autónomo) y la key en
.env (SIDECAR_API_KEY). Escribe un reporte markdown con métricas
verificables — nada se inventa: todo sale de los JSONL y los responses.
"""

import argparse
import json
import os
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NERVIO_DIR = ROOT / ".nervio"
MONOLITH = "http://127.0.0.1:8080"
AUTONOMOUS = "http://127.0.0.1:8084"

TASKS = [
    # (agent_name, task_type, parameters) — mix realista del enjambre.
    # nervio_cell hace que el write_intent pase por la médula con ownership
    # real (sin él, from=hook:autonomous bypassea ownership).
    ("ContextAgent", "context", {"query": "benchmark context pack for nervio docs", "k": 5}),
    ("RepoInspectorAgent", "repo_inspect",
     {"pattern": "nervio", "paths": ["rust-sidecar/crates/nervio"], "max_results": 10,
      "nervio_cell": "rust-sidecar"}),
    ("PlanningAgent", "plan",
     {"goal": "verify nervio hook end-to-end", "domain": "infrastructure"}),
    ("DebtTrackerAgent", "debt_scan", {"target_path": "rust-sidecar/crates/nervio"}),
]


def sidecar_key() -> str:
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8", errors="ignore").splitlines():
            if line.startswith("SIDECAR_API_KEY="):
                return line.split("=", 1)[1].strip()
    return os.environ.get("SIDECAR_API_KEY", "")


def agent_vc() -> str:
    """AgentCredential VC para el gate agent_vc de :8084 (scope subagents:execute)."""
    if os.environ.get("BYEBUT_AGENT_VC"):
        return os.environ["BYEBUT_AGENT_VC"].strip()
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8", errors="ignore").splitlines():
            if line.startswith("BYEBUT_AGENT_VC="):
                return line.split("=", 1)[1].strip()
    return ""


def post(url: str, payload: dict, key: str = "", timeout: int = 120, vc: str = "") -> tuple[int, dict, float]:
    data = json.dumps(payload).encode()
    req = urllib.request.Request(url, data=data, method="POST")
    req.add_header("Content-Type", "application/json")
    if key:
        req.add_header("X-Sidecar-Key", key)
    if vc:
        req.add_header("x-agent-vc", vc)
    t0 = time.monotonic()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode()), time.monotonic() - t0
    except urllib.error.HTTPError as e:
        return e.code, {"error": e.read().decode()[:300]}, time.monotonic() - t0
    except Exception as e:
        return 0, {"error": str(e)}, time.monotonic() - t0


def get(url: str, timeout: int = 10, key: str = "") -> tuple[int, dict]:
    req = urllib.request.Request(url)
    if key:
        req.add_header("X-Sidecar-Key", key)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, {"error": e.read().decode()[:300]}
    except Exception as e:
        return 0, {"error": str(e)}


def jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    out = []
    for line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = line.strip()
        if line:
            try:
                out.append(json.loads(line))
            except json.JSONDecodeError:
                pass
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--tasks", type=int, default=len(TASKS), help="cuántas tasks correr (cicla la lista)")
    ap.add_argument("--out", default="", help="path del reporte markdown")
    args = ap.parse_args()

    key = sidecar_key()
    vc = agent_vc()
    report = {"started_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "tasks": []}

    # 0) Health checks
    health = {}
    for name, url in [("monolith:8080", f"{MONOLITH}/health"), ("autonomous:8084", f"{AUTONOMOUS}/health")]:
        st, body = get(url)
        health[name] = {"http": st, "body": body if st == 200 else str(body)[:200]}
    report["health"] = health
    if health["autonomous:8084"]["http"] != 200:
        print("autonomous sidecar no responde — abortando", file=sys.stderr)
        return 2

    # Snapshot de eventos/decisiones ANTES (para delta)
    ev_before = len(jsonl(NERVIO_DIR / "events.jsonl"))
    dec_before = len(jsonl(NERVIO_DIR / "decisions.jsonl"))

    # 1) Ejecutar tasks del enjambre
    t_all = time.monotonic()
    for i in range(args.tasks):
        agent, ttype, params = TASKS[i % len(TASKS)]
        payload = {
            "task_id": f"bench-{int(time.time())}-{i}",
            "agent_name": agent,
            "task_type": ttype,
            "parameters": params,
        }
        st, body, dt = post(f"{AUTONOMOUS}/api/v1/subagents/execute", payload, key, vc=vc)
        report["tasks"].append({
            "agent": agent, "task_type": ttype, "http": st,
            "wall_s": round(dt, 3),
            "success": body.get("success"),
            "exec_ms": body.get("execution_time_ms"),
            "error": body.get("error"),
        })
        print(f"[{i+1}/{args.tasks}] {agent}: http={st} wall={dt:.1f}s success={body.get('success')}")
    report["total_wall_s"] = round(time.monotonic() - t_all, 3)

    # 2) Delta de eventos/decisiones Nervio (los agent:execute del hook
    #    llegan fire-and-forget — dar una ventana corta de drenaje)
    time.sleep(3)
    events = jsonl(NERVIO_DIR / "events.jsonl")
    decisions = jsonl(NERVIO_DIR / "decisions.jsonl")
    ev_delta = events[ev_before:]
    dec_delta = decisions[dec_before:]

    def kind_str(e: dict) -> str:
        k = e.get("kind", "?")
        # EventKind::Custom serializa como {"custom": "<nombre>"}
        if isinstance(k, dict):
            return k.get("custom", str(k))
        return str(k)

    agent_exec = [e for e in ev_delta if kind_str(e) == "agent:execute"]
    kinds: dict[str, int] = {}
    for e in ev_delta:
        k = kind_str(e)
        kinds[k] = kinds.get(k, 0) + 1
    reflex_kinds: dict[str, int] = {}
    for line in decisions[dec_before:]:
        pass  # decisions.jsonl shape: una decisión por línea {reflex, reasons,...}
    # decisions.jsonl puede tener {"decisions":[...]} por tick — normalizar
    for d in dec_delta:
        items = d.get("decisions") if isinstance(d, dict) and "decisions" in d else [d]
        for it in items if isinstance(items, list) else []:
            r = it.get("reflex") if isinstance(it, dict) else None
            rk = (r.get("kind") if isinstance(r, dict) else it.get("kind")) or "?"
            reflex_kinds[rk] = reflex_kinds.get(rk, 0) + 1

    ok = sum(1 for t in report["tasks"] if t["success"])
    exec_ms = [t["exec_ms"] for t in report["tasks"] if t["exec_ms"]]
    report["metrics"] = {
        "tasks_total": len(report["tasks"]),
        "tasks_ok": ok,
        "success_rate": round(ok / max(1, len(report["tasks"])), 3),
        "avg_exec_ms": round(sum(exec_ms) / len(exec_ms), 1) if exec_ms else None,
        "wall_total_s": report["total_wall_s"],
        "nervio_events_delta": len(ev_delta),
        "nervio_event_kinds": kinds,
        "agent_execute_events": len(agent_exec),
        "decisions_delta": len(dec_delta),
        "decision_reflex_kinds": reflex_kinds,
        "rejects": reflex_kinds.get("reject", 0),
    }

    # 3) Gate write_intent advisory (no bloquea): emitir uno con path real
    st, body, dt = post(f"{MONOLITH}/api/swarm/nervio/event", {
        "from": "docs",
        "kind": "write_intent",
        "task": "bench-gate",
        "paths": ["docs/"],
        "note": "benchmark advisory intent",
    }, key)
    report["gate_probe"] = {"http": st, "wall_s": round(dt, 3), "body": body}
    if st == 200:
        decs = body.get("decisions", [])
        report["metrics"]["gate_probe_kind"] = decs[0].get("kind") if decs else None

    # 4) Snapshot de métricas agregadas (endpoint /nervio/metrics — disco)
    mst, mbody = get(f"{MONOLITH}/api/swarm/nervio/metrics", key=key)
    if mst == 200:
        mm = mbody.get("medulla", {})
        report["metrics"]["nervio_metrics"] = {
            "events_total": mbody.get("sources", {}).get("events_total"),
            "decisions_total": mbody.get("sources", {}).get("decisions_total"),
            "reject_rate": mm.get("reject_rate"),
            "swarm_success_rate": mbody.get("swarm_execution", {}).get("success_rate"),
            "rework_repeat_keys": mbody.get("rework", {}).get("repeat_write_intent_keys"),
            "gate_implement_coverage": mbody.get("gate", {}).get("implement_coverage"),
        }
    else:
        report["metrics"]["nervio_metrics_error"] = f"http {mst}"

    out_path = args.out or f"docs/NERVIO_SWARM_BENCHMARK_{time.strftime('%Y%m%d_%H%M%S')}.md"
    md = render_md(report)
    Path(out_path).write_text(md, encoding="utf-8")
    print(f"\nreporte -> {out_path}")
    print(json.dumps(report["metrics"], indent=2, ensure_ascii=False))
    return 0


def render_md(r: dict) -> str:
    m = r["metrics"]
    lines = [
        f"# Benchmark Nervio ↔ Enjambre — {r['started_at']}",
        "",
        "Generado por `scripts/benchmark_nervio_pipeline.py`. Todas las cifras",
        "provienen de responses HTTP reales y de `.nervio/*.jsonl` — nada estimado.",
        "",
        "## Salud",
        "",
        "| servicio | http |",
        "|---|---|",
    ]
    for k, v in r["health"].items():
        lines.append(f"| {k} | {v['http']} |")
    lines += [
        "",
        "## Ejecución del enjambre",
        "",
        "| # | agente | task_type | http | wall_s | exec_ms | success |",
        "|---|---|---|---|---|---|---|",
    ]
    for i, t in enumerate(r["tasks"], 1):
        lines.append(
            f"| {i} | {t['agent']} | {t['task_type']} | {t['http']} | "
            f"{t['wall_s']} | {t['exec_ms']} | {t['success']} |"
        )
    lines += [
        "",
        "## Métricas",
        "",
        f"- Tasks ejecutadas: **{m['tasks_total']}** | exitosas: **{m['tasks_ok']}** "
        f"({m['success_rate']*100:.0f}%)",
        f"- Wall time total: **{m['wall_total_s']}s** | exec_ms promedio: "
        f"**{m['avg_exec_ms']}ms**" if m["avg_exec_ms"] else f"- Wall time total: {m['wall_total_s']}s",
        f"- Eventos Nervio (delta): **{m['nervio_events_delta']}** → {m['nervio_event_kinds']}",
        f"- Eventos `agent:execute` recibidos: **{m['agent_execute_events']}**",
        f"- Decisiones médula (delta): **{m['decisions_delta']}** → {m['decision_reflex_kinds']}",
        f"- Rechazos de la médula: **{m['rejects']}**",
        f"- Gate probe (`write_intent` docs/): decisión `{m.get('gate_probe_kind')}`",
    ]
    nm = m.get("nervio_metrics")
    if nm:
        lines += [
            "",
            "## Métricas agregadas (disco, /api/swarm/nervio/metrics)",
            "",
            f"- Eventos totales: **{nm.get('events_total')}** | decisiones: **{nm.get('decisions_total')}**",
            f"- Reject rate médula: **{nm.get('reject_rate')}**",
            f"- Swarm success rate (`agent:execute`): **{nm.get('swarm_success_rate')}**",
            f"- Rework (intents repetidos misma célula+paths): **{nm.get('rework_repeat_keys')}**",
            f"- Gate implement coverage: **{nm.get('gate_implement_coverage')}**",
        ]
    lines += [
        "",
        "## Notas",
        "",
        "- `agent:execute` llega fire-and-forget: puede haber lag entre el",
        "  response HTTP y la aparición del evento en events.jsonl.",
        "- `rejects` incluye rejects legítimos (células sin ownership, cells",
        "  desconocidas) — leer `decisions.jsonl` para detalle.",
    ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    sys.exit(main())
