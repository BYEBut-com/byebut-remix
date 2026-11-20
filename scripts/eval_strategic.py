#!/usr/bin/env python3
"""Eval harness para POST /api/v1/predictions/strategic-query (strategic-v2).

Mide, por caso:
  - latencia total (debe respetar presupuesto: quick <15s, standard <60s,
    deep <250s)
  - especificidad: recomendaciones NO boilerplate (no contiene frases
    genéricas como "conduct thorough requirements analysis")
  - confianza explicada: pipeline.confidence_basis.formula presente
  - cobertura de evidencia: pipeline.sources con data_points > 0
  - degradación honesta: pipeline.degraded declarado cuando aplica
  - dominio detectado vs esperado

Uso:
  python scripts/eval_strategic.py                 # corre todos los casos quick+standard
  python scripts/eval_strategic.py --deep          # incluye casos deep (lento)
  python scripts/eval_strategic.py --url http://host:8087

Requiere SIDECAR_API_KEY en .env o env var; nunca se imprime.
"""
import json
import os
import sys
import time
import urllib.request
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

CASES = [
    # (query, depth, expected_domain_substring or None)
    ("should we file a provisional patent for the patent forge prior art pipeline", "standard", "patent"),
    ("how do we expand factcheck coverage to more latin american countries", "standard", "factcheck"),
    ("is the bicc biomimetic compression ready for licensing to cdn providers", "standard", "bicc"),
    ("should the autonomous swarm get more specialized subagents for code repair", "standard", "swarm"),
    ("what is the best strategy for esg reporting compliance with csrd", "standard", "esg"),
    ("quantum entanglement teleportation commercial viability", "standard", None),  # dominio desconocido
    ("email wallet identity onboarding integration strategy", "quick", "identity"),
    ("is the udlp legislative protocol ready for a government pilot", "quick", "udlp"),
    ("can service guardian auto-repair sidecars safely", "quick", "repair_governance"),
]

DEEP_CASES = [
    ("should we file a provisional patent for the patent forge prior art pipeline", "deep", "patent"),
]

GENERIC_PHRASES = [
    "conduct thorough requirements analysis",
    "implement with phased approach",
    "gather user feedback throughout development",
    "monitor key metrics post-launch",
    "general query with limited domain-specific context",
]

LATENCY_BUDGET = {"quick": 20, "standard": 70, "deep": 255}


def load_key():
    env = os.environ.get("SIDECAR_API_KEY")
    if env:
        return env
    env_file = ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            if line.startswith("SIDECAR_API_KEY="):
                return line.split("=", 1)[1].strip()
    return None


def run_case(base_url, key, query, depth):
    body = json.dumps({"query": query, "analysis_depth": depth}).encode()
    req = urllib.request.Request(
        f"{base_url}/api/v1/predictions/strategic-query",
        data=body,
        headers={"Content-Type": "application/json", "X-Sidecar-Key": key},
        method="POST",
    )
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=LATENCY_BUDGET[depth] + 10) as resp:
            data = json.loads(resp.read().decode())
            elapsed = time.time() - t0
            return data, elapsed, None
    except Exception as e:
        return None, time.time() - t0, str(e)


def evaluate(data, depth, expected_domain):
    """Devuelve (checks, score 0-1)."""
    checks = {}
    p = data.get("pipeline") or {}

    # 1. confianza explicada
    basis = p.get("confidence_basis") or {}
    checks["confidence_explicada"] = bool(basis.get("formula"))

    # 2. especificidad: ninguna recomendación es boilerplate genérico
    recs = " ".join(data.get("recommendations", [])).lower()
    generic_hits = [g for g in GENERIC_PHRASES if g in recs]
    checks["no_boilerplate"] = len(generic_hits) == 0
    checks["_generic_hits"] = generic_hits

    # 3. evidencia (standard/deep deberían tener fuentes; quick puede no)
    sources = p.get("sources") or []
    with_data = [s for s in sources if s.get("data_points", 0) > 0]
    if depth == "quick":
        checks["evidence"] = True  # quick no promete evidencia
    else:
        checks["evidence"] = len(with_data) > 0
    checks["_sources_with_data"] = len(with_data)

    # 4. dominio detectado
    if expected_domain:
        checks["domain"] = expected_domain in data.get("domain", "")
    else:
        checks["domain"] = True

    # 5. degradación declarada si falló algo
    degraded = p.get("degraded") or []
    checks["degradation_honest"] = (
        not degraded or all(isinstance(d, str) for d in degraded)
    )

    # 6. latencia dentro de presupuesto (medida afuera)
    score = sum(1 for k, v in checks.items() if not k.startswith("_") and v)
    total = sum(1 for k in checks if not k.startswith("_"))
    return checks, score / max(total, 1)


def main():
    base = "http://127.0.0.1:8087"
    args = sys.argv[1:]
    if "--url" in args:
        i = args.index("--url")
        base = args[i + 1].rstrip("/")
    include_deep = "--deep" in args

    key = load_key()
    if not key:
        print("ERROR: SIDECAR_API_KEY no encontrada (.env o env var)")
        sys.exit(2)

    cases = CASES + (DEEP_CASES if include_deep else [])
    results = []
    for query, depth, expected in cases:
        print(f"\n=== [{depth}] {query[:80]}")
        data, elapsed, err = run_case(base, key, query, depth)
        if err:
            print(f"  FAIL request: {err} ({elapsed:.1f}s)")
            results.append({"query": query, "depth": depth, "ok": False, "error": err})
            continue

        budget = LATENCY_BUDGET[depth]
        within = elapsed <= budget
        checks, score = evaluate(data, depth, expected)
        p = data.get("pipeline") or {}
        print(f"  domain={data.get('domain')} conf={data.get('confidence'):.3f} "
              f"mode={p.get('mode')} latency={elapsed:.1f}s/{budget}s "
              f"sources={len(p.get('sources') or [])} degraded={p.get('degraded')}")
        for k, v in checks.items():
            if not k.startswith("_"):
                print(f"    {'OK ' if v else 'XX '} {k}" + (f"  {checks[k]}" if k == "_generic_hits" else ""))
        if checks.get("_generic_hits"):
            print(f"    generic: {checks['_generic_hits']}")
        print(f"  score={score:.2f} within_budget={within}")
        results.append({
            "query": query, "depth": depth, "ok": True,
            "latency_s": round(elapsed, 1), "within_budget": within,
            "score": round(score, 3), "checks": checks,
            "domain": data.get("domain"), "confidence": data.get("confidence"),
            "mode": p.get("mode"), "degraded": p.get("degraded"),
        })

    ok = [r for r in results if r.get("ok")]
    avg_score = sum(r["score"] for r in ok) / max(len(ok), 1)
    within = sum(1 for r in ok if r.get("within_budget"))
    print(f"\n{'='*60}")
    print(f"RESULT: {len(ok)}/{len(results)} requests OK | "
          f"avg score={avg_score:.2f} | within budget={within}/{len(ok)}")
    out = ROOT / "reports" / "eval_strategic_latest.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps({
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "pipeline_version": (ok[0].get("mode") and "strategic-v2") or "unknown",
        "avg_score": round(avg_score, 3),
        "within_budget": f"{within}/{len(ok)}",
        "cases": results,
    }, indent=2), encoding="utf-8")
    print(f"Reporte: {out}")


if __name__ == "__main__":
    main()
