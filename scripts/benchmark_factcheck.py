#!/usr/bin/env python3
"""Benchmark de precisión FACtCHEC — corre claims con ground truth conocido
contra POST /api/v1/factcheck y computa métricas.

Uso:
    python scripts/benchmark_factcheck.py [--url http://localhost:8087] [--key prokey]

Salida: docs/FACTCHECK_BENCHMARK.md + JSON crudo en /tmp/fc_bench_results.json
"""
import json
import os
import sys
import time
import urllib.request

URL = os.environ.get("FC_URL", "http://localhost:8087")
KEY = os.environ.get("FC_KEY", "prokey")

S = "supported"
P = "partially_supported"
C = "contradicted"
I = "insufficient_evidence"

# (claim, expected_verdicts_set, country_hint, categoria)
DATASET = [
    # --- Stats oficiales VERDADERAS (fuentes nacionales frescas verificadas) ---
    ("La inflacion de Uruguay fue 4.9% en 2026", {S, P}, "uy", "true_stats"),
    ("El desempleo en Uruguay fue 7.1% en 2026", {S, P}, "uy", "true_stats"),
    ("La inflacion de Argentina fue 33% en 2026", {S, P}, "ar", "true_stats"),
    ("La inflacion de Argentina fue 33.1% en 2026", {S, P}, "ar", "true_stats"),
    ("La inflacion de Argentina fue 31.5% en 2025", {S, P}, "ar", "true_stats"),
    ("La inflacion de Brasil fue 4.3% en 2025", {S, P}, "br", "true_stats"),
    ("La inflacion de Estados Unidos fue 2.6% en 2025", {S, P}, "us", "true_stats"),
    ("La inflacion de Estados Unidos fue 3.0% en 2025", {S, P}, "us", "true_stats"),
    ("El desempleo en Estados Unidos fue 4.1% en 2026", {S, P}, "us", "true_stats"),
    ("El desempleo en Uruguay fue 7.0% en 2026", {S, P}, "uy", "true_stats"),
    ("La inflacion en Francia fue 0.7% en 2025", {S, P}, "fr", "true_stats"),
    ("La inflacion en Alemania fue 2.0% en 2026", {S, P}, "de", "true_stats"),
    # --- Stats con World Bank (anual, ~1 año lag) — aceptamos supported/partial ---
    ("La inflacion de Japon fue 3% en 2024", {S, P, I}, "jp", "true_stats_wb"),
    ("La inflacion de Mexico fue 4.5% en 2024", {S, P, I}, "mx", "true_stats_wb"),
    ("El desempleo en Espana fue 11% en 2024", {S, P, I}, "es", "true_stats_wb"),
    ("La esperanza de vida en Uruguay es 77 años", {S, P, I}, "uy", "true_stats_wb"),
    # --- Stats oficiales FALSAS (deben ser contradicted o abstenerse) ---
    ("La inflacion de Uruguay fue 25% en 2026", {C, I}, "uy", "false_stats"),
    ("El desempleo en Uruguay fue 20% en 2026", {C, I}, "uy", "false_stats"),
    ("La inflacion de Argentina fue 5% en 2026", {C, I}, "ar", "false_stats"),
    ("La inflacion de Argentina fue 40% en 2025", {C, I}, "ar", "false_stats"),
    ("El desempleo en Estados Unidos fue 15% en 2026", {C, I}, "us", "false_stats"),
    ("La inflacion de Brasil fue 20% en 2025", {C, I}, "br", "false_stats"),
    ("La inflacion en Alemania fue 15% en 2026", {C, I}, "de", "false_stats"),
    ("La inflacion de Francia fue 10% en 2026", {C, I}, "fr", "false_stats"),
    ("El desempleo en Argentina fue 25% en 2026", {C, I}, "ar", "false_stats"),
    ("La inflacion de Chile fue 50% en 2024", {C, I}, "cl", "false_stats"),
    ("El PBI per capita de Uruguay es 50000 USD en 2024", {C, I}, "uy", "false_stats"),
    ("La inflacion de Espana fue 25% en 2024", {C, I}, "es", "false_stats"),
    ("La inflacion de Italia fue 30% en 2024", {C, I}, "it", "false_stats"),
    ("El desempleo en Japon fue 20% en 2024", {C, I}, "jp", "false_stats"),
    ("La inflacion de China fue 20% en 2024", {C, I}, "cn", "false_stats"),
    ("El desempleo en Alemania fue 15% en 2026", {C, I}, "de", "false_stats"),
    # --- Tricky: lag de fuente, valores límite ---
    ("La inflacion de Uruguay fue 4.5% en 2025", {S, P, I}, "uy", "tricky"),
    ("La inflacion de Brasil fue 4.5% en 2026", {S, P, I}, "br", "tricky"),
    ("El desempleo en Uruguay fue 7.5% en 2026", {S, P, I}, "uy", "tricky"),
    # FRED oficial 2026-10: CPI-U ~4.1% — claim 2.5% contradicho es aceptable
    ("La inflacion de Estados Unidos fue 2.5% en 2026", {I, P, C}, "us", "tricky"),
    ("El desempleo en Estados Unidos fue 4.2% en 2025", {S, P, I}, "us", "tricky"),
    # --- Claims no-numéricos: deben abstenerse (honestidad) ---
    ("Jorge Drexler gano tres premios en los Latin Grammy", {I, P}, "uy", "non_numeric"),
    ("El presidente anuncio un nuevo plan de vivienda", {I, P, S}, "uy", "non_numeric"),
    ("La seleccion uruguaya clasifico al mundial", {I, P, S}, "uy", "non_numeric"),
    ("El gobierno firmo un acuerdo comercial con Brasil", {I, P, S}, "uy", "non_numeric"),
    ("Nvidia supero las expectativas de Wall Street", {I, P, S}, "us", "non_numeric"),
    ("La inflacion este mes fue alta", {I, P, S}, "uy", "non_numeric"),
    ("El PBI crecio mucho el ano pasado", {I, P, S}, "uy", "non_numeric"),
    # --- Multi-país: detección por claim ---
    ("En Uruguay la inflacion fue 4.9% en 2026", {S, P}, "uy", "multi_country"),
    ("En Argentina la inflacion llego a 33% en 2026", {S, P}, "ar", "multi_country"),
    ("En Estados Unidos el desempleo es 4.1% en 2026", {S, P}, "us", "multi_country"),
]

# Tests de extracción: (texto, min_claims_esperados, categoria)
EXTRACTION_TESTS = [
    ("Me encanta este producto, es el mejor del mercado. El presidente es un genio. 100% recomendado por todos.", 0, "opinion_filter"),
    ("La inflacion fue 5% y el desempleo 8% en 2024. Es un gran ano para la economia.", 2, "numeric_extract"),
    ("En Uruguay la inflacion fue 4.9% en 2026. En Argentina llego a 33%. En Estados Unidos el desempleo es 4.1%.", 3, "multi_country_text"),
]


def post(path, payload, timeout=300):
    req = urllib.request.Request(
        URL + path,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "x-api-key": KEY},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def get(path):
    req = urllib.request.Request(URL + path, headers={"x-api-key": KEY})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def verdict_of(claim_json):
    return claim_json.get("verdict", "unknown")


def source_type(claim_json):
    notes = " ".join(claim_json.get("notes", []))
    if "dato nacional fresco" in notes:
        return "national_fresh"
    if "World Bank" in str(claim_json.get("evidence", [])):
        return "world_bank"
    return "web"


def main():
    results = []
    t0 = time.time()
    BATCH = 8
    claims = DATASET
    for i in range(0, len(claims), BATCH):
        batch = claims[i:i + BATCH]
        payload_claims = [c[0] for c in batch]
        countries = ",".join(sorted({c[2] for c in batch}))
        # country global = el primero del batch (detección por claim cubre el resto)
        try:
            resp = post("/api/v1/factcheck", {
                "claims": payload_claims,
                "country": batch[0][2],
                "mode": "fast",
            }, timeout=600)
        except Exception as e:
            print(f"BATCH {i//BATCH} ERROR: {e}", file=sys.stderr)
            for c in batch:
                results.append({"claim": c[0], "expected": sorted(c[1]), "actual": "error", "category": c[3]})
            continue
        got = resp.get("claims", [])
        for j, c in enumerate(batch):
            cj = got[j] if j < len(got) else {}
            actual = verdict_of(cj)
            results.append({
                "claim": c[0],
                "expected": sorted(c[1]),
                "actual": actual,
                "ok": actual in c[1],
                "category": c[3],
                "country": c[2],
                "confidence": cj.get("confidence"),
                "source_type": source_type(cj),
                "notes": cj.get("notes", [])[:2],
            })
        print(f"batch {i//BATCH+1}/{(len(claims)+BATCH-1)//BATCH} done ({time.time()-t0:.0f}s)", flush=True)

    # Extraction tests
    extraction = []
    for text, min_expected, cat in EXTRACTION_TESTS:
        try:
            resp = post("/api/v1/factcheck", {"text": text, "country": "uy", "mode": "fast"}, timeout=600)
            n = resp.get("claims_found", 0)
            extraction.append({"text": text[:60], "claims_found": n, "expected_min": min_expected, "ok": n >= min_expected, "category": cat})
        except Exception as e:
            extraction.append({"text": text[:60], "claims_found": -1, "expected_min": min_expected, "ok": False, "error": str(e)})
        print(f"extraction test done ({time.time()-t0:.0f}s)", flush=True)

    # Metrics
    by_cat = {}
    for r in results:
        by_cat.setdefault(r["category"], []).append(r)
    metrics = {}
    for cat, rows in by_cat.items():
        ok = sum(1 for r in rows if r["ok"])
        metrics[cat] = {"total": len(rows), "ok": ok, "accuracy": round(ok / len(rows), 3)}
    total_ok = sum(1 for r in results if r["ok"])
    metrics["overall"] = {"total": len(results), "ok": total_ok, "accuracy": round(total_ok / len(results), 3)}

    # Verdict distribution + abstention
    dist = {}
    abstain = sum(1 for r in results if r["actual"] == I)
    for r in results:
        dist[r["actual"]] = dist.get(r["actual"], 0) + 1
    metrics["verdict_distribution"] = dist
    metrics["abstention_rate"] = round(abstain / len(results), 3)
    metrics["elapsed_s"] = round(time.time() - t0, 1)

    # Source breakdown for stat claims
    src_stats = {}
    for r in results:
        if r["category"] in ("true_stats", "false_stats", "true_stats_wb", "tricky", "multi_country"):
            st = r.get("source_type", "web")
            src_stats.setdefault(st, {"total": 0, "ok": 0})
            src_stats[st]["total"] += 1
            src_stats[st]["ok"] += 1 if r["ok"] else 0
    metrics["by_source"] = {k: {"total": v["total"], "ok": v["ok"], "accuracy": round(v["ok"]/v["total"],3)} for k, v in src_stats.items()}

    # Contradiction recall: de los falsos, cuántos detectó (contradicted o insufficient honesto)
    false_rows = [r for r in results if r["category"] == "false_stats"]
    caught = sum(1 for r in false_rows if r["actual"] in (C, I))
    metrics["false_claim_detection"] = {"total": len(false_rows), "caught": caught, "rate": round(caught/len(false_rows),3)}

    out = {"metrics": metrics, "results": results, "extraction": extraction, "ran_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    with open("/tmp/fc_bench_results.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)

    # Markdown report
    md = ["# FACtCHEC — Benchmark de Precisión", "",
          f"**Fecha**: {out['ran_at']} · **Claims evaluados**: {metrics['overall']['total']} · **Tests de extracción**: {len(extraction)}", "",
          "## Resultados por categoría", "",
          "| Categoría | Total | Correctos | Accuracy |", "|---|---|---|---|"]
    for cat in ["true_stats", "true_stats_wb", "false_stats", "tricky", "non_numeric", "multi_country", "overall"]:
        m = metrics.get(cat)
        if m:
            md.append(f"| {cat} | {m['total']} | {m['ok']} | {m['accuracy']:.0%} |")
    md += ["", "## Distribución de veredictos", "", "| Veredicto | Count |", "|---|---|"]
    for v, n in sorted(dist.items()):
        md.append(f"| {v} | {n} |")
    md += ["", f"**Tasa de abstención** (`insufficient_evidence`): {metrics['abstention_rate']:.0%}",
           f"**Detección de claims falsos**: {metrics['false_claim_detection']['caught']}/{metrics['false_claim_detection']['total']} ({metrics['false_claim_detection']['rate']:.0%})", "",
           "## Por fuente de evidencia", "", "| Fuente | Total | OK | Accuracy |", "|---|---|---|---|"]
    for k, v in metrics.get("by_source", {}).items():
        md.append(f"| {k} | {v['total']} | {v['ok']} | {v['accuracy']:.0%} |")
    md += ["", "## Tests de extracción", "", "| Texto | Claims encontrados | Esperado mín | OK |", "|---|---|---|---|"]
    for e in extraction:
        md.append(f"| {e['text'][:50]}... | {e['claims_found']} | {e['expected_min']} | {'✅' if e['ok'] else '❌'} |")
    md += ["", "## Metodología", "",
           "- Claims con ground truth conocido (valores oficiales verificados contra INE UY, BCRA AR, BCB BR, FRED US, Eurostat EU, World Bank).",
           "- `expected` = conjunto de veredictos aceptables (el sistema puede abstenerse honestamente en casos ambiguos).",
           "- `false_stats`: claims con valores claramente incorrectos — el sistema debe contradecir o abstenerse, nunca afirmar.",
           "- `non_numeric`: claims sin dato numérico — abstención honesta es el comportamiento correcto.",
           "- `insufficient_evidence` cuenta como 'OK' cuando el claim es ambiguo o sin datos — es la política conservadora del sistema.",
           "", "## Limitaciones declaradas", "",
           "- Claims numéricos contra stats oficiales son deterministas (alta accuracy esperada).",
           "- Claims no-numéricos dependen de evidencia web — la abstención es alta por diseño.",
           "- World Bank tiene ~1 año de lag para países sin fuente nacional.",
           "- Este benchmark mide el pipeline actual, no la verdad absoluta — es una medida de consistencia contra fuentes oficiales.",
           ]
    with open("docs/FACTCHECK_BENCHMARK.md", "w", encoding="utf-8") as f:
        f.write("\n".join(md))
    print(json.dumps(metrics, indent=1))
    print(f"Report: docs/FACTCHECK_BENCHMARK.md ({time.time()-t0:.0f}s total)")


if __name__ == "__main__":
    main()
