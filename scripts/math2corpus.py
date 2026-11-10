#!/usr/bin/env python3
"""Math2Corpus — genera ejemplos de entrenamiento canónicos desde los fusion engines.

Los motores matemáticos (DPG/RDF/EPS/Quantum/CAG/DPG-BSRE) producen datos
reales en <2ms sin LLM. Este script los ejecuta vía HTTP contra
rust-media-sidecar (:8083), formatea los resultados como pares SFT
(input.query + expected_output) y los appenda a
`.agents/training/canonical/self_generated/math2corpus.jsonl`.

El canonical_rag del autonomous-sidecar recupera estos ejemplos como
few-shot para byebut-mistral: el LLM aprende a razonar sobre las salidas
REALES de los motores, no sobre texto scrapeado.

Uso:
    python scripts/math2corpus.py            # genera lote default (60 ejemplos)
    python scripts/math2corpus.py --n 200    # lote más grande
    python scripts/math2corpus.py --dry-run  # no escribe, solo muestra
"""

import argparse
import json
import sys
import time
import urllib.request
import uuid
from pathlib import Path

BASE = "http://127.0.0.1:8083/api/v1/fusion"
OUT = Path(".agents/training/canonical/self_generated/math2corpus.jsonl")
DOMAIN = "fusion:math2corpus"
SOURCE_AGENT = "math2corpus_generator"


def post(endpoint: str, payload: dict, timeout: int = 15) -> dict:
    req = urllib.request.Request(
        f"{BASE}/{endpoint}",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def ex(query: str, output, n: int) -> dict:
    return {
        "domain": DOMAIN,
        "input": {"query": query},
        "expected_output": output,
        "source_agent": SOURCE_AGENT,
        "task_id": f"m2c_{int(time.time()*1000)}_{n}_{uuid.uuid4().hex[:8]}",
    }


def stats(vals: list[float]) -> dict:
    s = sorted(vals)
    n = len(s)
    return {
        "min": round(s[0], 4),
        "p50": round(s[n // 2], 4),
        "max": round(s[-1], 4),
        "mean": round(sum(s) / n, 4),
    }


def gen_examples(n_target: int) -> list[dict]:
    out = []
    i = 0

    # --- EPS: evolución — el motor que "aprende solo" ---
    for pop, gen_size, gens in [(30, 16, 10), (50, 20, 20), (80, 24, 15), (40, 32, 25),
                                 (60, 20, 30), (100, 16, 20), (45, 40, 12), (70, 28, 35)]:
        r = post("eps/evolve", {
            "population_size": pop, "genome_size": gen_size,
            "generations": gens, "mutation_rate": 0.1,
        })
        i += 1
        out.append(ex(
            f"¿Qué fitness alcanzó el motor evolutivo EPS con población {pop}, genoma {gen_size} y {gens} generaciones?",
            {
                "best_fitness": r["best_fitness"],
                "avg_fitness": r["avg_fitness"],
                "generations": r["generation"],
                "execution_time_ms": r["execution_time_ms"],
                "interpretation": "EPS evoluciona soluciones por selección natural matemática: mutación + supervivencia del más apto, sin LLM.",
            }, i))
        out.append(ex(
            f"¿Cuánto tarda EPS en evolucionar {gens} generaciones con población {pop}?",
            {"execution_time_ms": r["execution_time_ms"],
             "note": "Motor no-LLM: matemática pura, corre en CPU commodity en milisegundos."}, i))

    # --- DPG: generación procedural diferenciable ---
    for size, iters in [(32, 50), (64, 100), (128, 200), (16, 30), (96, 150), (256, 300)]:
        r = post("dpg/generate", {
            "prompt": f"bench_{size}_{iters}", "param_size": size, "iterations": iters,
        })
        i += 1
        data = r.get("data", [])
        out.append(ex(
            f"¿Qué produce el motor DPG con param_size={size} e iterations={iters}?",
            {
                "params_generated": len(data),
                "first_values": data[:5],
                "loss": r.get("loss"),
                "execution_time_ms": r["execution_time_ms"],
                "interpretation": "DPG = Differentiable Procedural Generation: genera parámetros ajustables por gradiente, sub-milisegundo en CPU.",
            }, i))

    # --- RDF: campos de reacción-difusión (patrones naturales) ---
    for w, h, steps, pat in [(32, 32, 30, "spots"), (64, 64, 50, "stripes"), (48, 48, 40, "waves"),
                              (96, 96, 60, "spots"), (24, 24, 20, "stripes"), (80, 40, 45, "waves")]:
        r = post("rdf/generate", {
            "width": w, "height": h, "steps": steps, "pattern_type": pat,
        })
        i += 1
        out.append(ex(
            f"¿Qué simula RDF con patrón '{pat}' en una grilla {w}x{h} durante {steps} pasos?",
            {
                "grid": f"{r['width']}x{r['height']}",
                "steps": r["steps"],
                "cells": len(r.get("data", [])),
                "execution_time_ms": r["execution_time_ms"],
                "interpretation": "RDF = Reaction-Diffusion Fields: reproduce patrones biológicos (manchas, rayas, ondas) con dos ecuaciones de reacción-difusión.",
            }, i))

    # --- Quantum: simulador de qubits ---
    for nq in [4, 8, 10, 6, 12]:
        r = post("quantum/simulate", {
            "num_qubits": nq, "apply_hadamard": True, "apply_cnot": True,
        })
        i += 1
        out.append(ex(
            f"¿Qué estado midió el simulador cuántico con {nq} qubits tras Hadamard + CNOT?",
            {
                "measured_state": r["measured_state"],
                "num_qubits": r["num_qubits"],
                "execution_time_ms": r["execution_time_ms"],
                "interpretation": "Simulador cuántico clásico: estado vectorial de 2^n amplitudes, sin hardware cuántico.",
            }, i))

    # --- CAG: generación consciente de carbono ---
    r = post("cag/generate", {"prompt": "carbon_benchmark", "max_iterations": 100})
    i += 1
    out.append(ex(
        "¿Cuánto CO2 y energía reporta el motor CAG por inferencia?",
        {
            "co2_grams": r["co2_grams"],
            "energy_joules": r["energy_joules"],
            "iterations": r["iterations"],
            "execution_time_ms": r["execution_time_ms"],
            "interpretation": "CAG = Carbon-Aware Generation: cada inferencia reporta su propio costo energético y de CO2 — el sistema mide su huella.",
        }, i))

    # --- DPG-BSRE: pipeline generación + métricas biológicas ---
    r = post("dpg-bsre/pipeline", {"param_size": 64, "iterations": 100})
    i += 1
    out.append(ex(
        "¿Qué devuelve el pipeline DPG-BSRE (generación + métricas biológicas)?",
        {
            "final_loss": r.get("final_loss"),
            "final_efficiency": r.get("final_efficiency"),
            "optimization_steps": r.get("optimization_steps"),
            "execution_time_ms": r["execution_time_ms"],
            "interpretation": "DPG-BSRE une generación procedural con scoring biológico: cada parámetro se evalúa por eficiencia y pérdida.",
        }, i))

    # --- Ejemplos genéricos (phrasing amplio ES/EN) — mejoran retrieval del RAG ---
    # El retrieval semántico/keyword falla cuando la query del agente no repite
    # los parámetros exactos. Estos ejemplos cubren preguntas genéricas.
    generic = [
        ("What fitness values does the EPS evolutionary engine reach?",
         "EPS reaches best_fitness between ~13 and ~18 depending on population/genome/generations config; avg_fitness ~4-6. Exact values per run are in math2corpus.jsonl.", "en"),
        ("¿Qué fitness alcanza el motor evolutivo EPS?",
         "EPS alcanza best_fitness ~13-18 según configuración (población/genoma/generaciones); avg_fitness ~4-6. Valores exactos por corrida en math2corpus.jsonl.", "es"),
        ("How fast are ByeBut fusion engines vs the LLM?",
         "Fusion engines (DPG/RDF/EPS/CAG): p50 0.8-1.9ms, p99 <=21ms including HTTP (N=100 benchmark). byebut-mistral 7B on CPU: ~35.9s for 30 tokens. Engines are ~1,700-45,000x faster — different layers: math vs language.", "en"),
        ("¿Qué tan rápidos son los fusion engines vs el LLM?",
         "Fusion engines p50 0.8-1.9ms, p99 <=21ms con HTTP incluido (benchmark N=100). byebut-mistral en CPU: ~35.9s para 30 tokens. ~1,700-45,000x más rápido — capas distintas: matemática vs lenguaje.", "es"),
        ("What is Math2Corpus?",
         "Pipeline where pure-math fusion engines generate real structured outputs that are serialized to canonical JSONL training examples, injected via RAG into byebut-mistral. Engine-generated corpus: infinite, free, domain-perfect, verifiable.", "en"),
        ("¿Qué es Math2Corpus?",
         "Pipeline donde los fusion engines matemáticos generan outputs estructurados reales que se serializan a ejemplos JSONL canónicos, inyectados vía RAG en byebut-mistral. Corpus generado por motores: infinito, gratis, perfecto en dominio, verificable.", "es"),
        ("Does ByeBut fine-tune the LLM weights?",
         "No. byebut-mistral uses domain-adapted system prompt + canonical RAG few-shot injection (canonical_rag.rs). Training happens via dataset curation, not weight updates.", "en"),
        ("¿ByeBut hace fine-tuning de los pesos del LLM?",
         "No. byebut-mistral usa system prompt de dominio + inyección RAG few-shot (canonical_rag.rs). El entrenamiento es por curación de dataset, no por actualización de pesos.", "es"),
        ("What does the CAG engine measure?",
         "CAG (Carbon-Aware Generation) reports co2_grams and energy_joules per inference — the system measures its own energy/carbon cost per operation.", "en"),
        ("¿Qué mide el motor CAG?",
         "CAG (Carbon-Aware Generation) reporta co2_grams y energy_joules por inferencia — el sistema mide su propio costo energético y de carbono por operación.", "es"),
        ("What fitness range and avg_fitness does the EPS evolutionary engine reach?",
         "EPS best_fitness ranges ~13-18 across configs; avg_fitness ~4-6. Exact per-run values in math2corpus.jsonl (585+ engine-generated examples).", "en"),
        ("¿Cuál es el rango de fitness y avg_fitness del motor evolutivo EPS?",
         "EPS best_fitness ~13-18 según configuración; avg_fitness ~4-6. Valores exactos por corrida en math2corpus.jsonl.", "es"),
        ("EPS evolutionary engine fitness results",
         "EPS (Evolutionary Procedural Systems) evolves solutions via mutation + survival of the fittest. Measured: best_fitness ~13-18, avg_fitness ~4-6, execution_time_ms ~0-2 (sub-millisecond math, no LLM).", "en"),
        ("Resultados de fitness del motor EPS",
         "EPS evoluciona soluciones por mutación + supervivencia del más apto. Medido: best_fitness ~13-18, avg_fitness ~4-6, execution_time_ms ~0-2 (matemática sub-milisegundo, sin LLM).", "es"),
    ]
    for qi, (q, a, _lang) in enumerate(generic):
        out.append(ex(q, {"answer": a, "source": "math2corpus_generic", "verified": True}, i + 10 + qi))

    # --- Comparativa de latencia (datos del benchmark real N=100) ---
    out.append(ex(
        "¿Cuánto tarda la capa no-LLM de ByeBut vs el LLM local?",
        {
            "fusion_engines_p50_ms": {"DPG": 0.8, "RDF": 1.9, "EPS": 1.4, "CAG": 0.8},
            "fusion_engines_p99_ms_max": 21,
            "llm_30_tokens_seconds": 35.9,
            "source": "reports/FUSION_ENGINE_BENCHMARK_2026-11-09.md (N=100, HTTP total)",
            "interpretation": "Los motores matemáticos son ~1,700-45,000x más rápidos que el LLM en CPU. Son capas distintas: matemáticas vs lenguaje.",
        }, i + 1))

    # --- Conocimiento de arquitectura híbrida ---
    out.append(ex(
        "¿Cómo está organizada la arquitectura de ByeBut en capas?",
        {
            "capa_no_llm": "rust-shared-modules/src/fusion (DPG/RDF/EPS/CAG/QSP/DQG/BNF) + prediction_modules (learning_engine, prediction_engine, market_research) — matemática pura, sub-ms, compilable a edge/microcontrolador",
            "capa_llm": "byebut-mistral via Ollama :11434 + canonical_rag (rust-shared-modules/src/llm/canonical_rag.rs) — lenguaje, agentes, síntesis",
            "puente": "canonical dataset .agents/training/canonical/**/*.jsonl — ejemplos SFT que el RAG inyecta como few-shot",
            "benchmark": "reports/FUSION_ENGINE_BENCHMARK_2026-11-09.md",
        }, i + 2))

    return out[:n_target] if n_target else out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=0, help="máximo de ejemplos (0 = todos)")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    print("[math2corpus] Generando ejemplos desde fusion engines (:8083)...")
    examples = gen_examples(args.n)
    print(f"[math2corpus] {len(examples)} ejemplos generados")

    if args.dry_run:
        for e in examples[:3]:
            print(json.dumps(e, ensure_ascii=False)[:300])
        return

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("a", encoding="utf-8") as f:
        for e in examples:
            f.write(json.dumps(e, ensure_ascii=False) + "\n")
    print(f"[math2corpus] Appended {len(examples)} -> {OUT}")
    print("[math2corpus] Próximo paso: POST /api/v1/subagents/reload-dataset en :8084")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"[math2corpus] ERROR: {e}", file=sys.stderr)
        sys.exit(1)
