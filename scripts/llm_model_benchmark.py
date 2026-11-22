#!/usr/bin/env python3
"""Benchmark comparativo de modelos LLM locales via ByeBut Engine (:8092).

Corre un set fijo de prompts representativos de los task_types del swarm
contra cada modelo y registra latencia + respuesta cruda. La evaluación de
calidad es humana/posterior: el script produce reports/llm-benchmark-*.json
para comparar side-by-side y alimentar decisiones de routing/canario.

Uso:
    python scripts/llm_model_benchmark.py [--url http://127.0.0.1:8092]
        [--models a,b,c] [--quick]

Modelos default: qwen2.5-coder:7b, qwen2.5-coder:14b, byebut-mistral:latest,
qwen2.5:1.5b-instruct. En CPU el 14b puede tardar minutos por prompt — usar
--quick para un solo prompt por modelo.
"""

import argparse
import json
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

PROMPTS = [
    {
        "id": "code_patch",
        "task_type": "code_generation",
        "prompt": (
            "Archivo TypeScript existente:\n"
            "export function greet(name: string): string { return 'Hola ' + name; }\n\n"
            "Devolvé el archivo completo modificando greet para que devuelva "
            "'Hola, ' + name + '!' preservando el export."
        ),
    },
    {
        "id": "plan_json",
        "task_type": "planning",
        "prompt": (
            "Goal: agregar un endpoint GET /api/v1/casino/stats al sidecar. "
            "Respondé SOLO un JSON con {\"steps\":[...]} máximo 4 pasos."
        ),
    },
    {
        "id": "rag_answer",
        "task_type": "prediction",
        "prompt": (
            "En una frase: ¿qué hace el rust-llm-sidecar en el puerto 8092?"
        ),
    },
]

DEFAULT_MODELS = [
    "qwen2.5-coder:7b",
    "qwen2.5-coder:14b",
    "byebut-mistral:latest",
    "qwen2.5:1.5b-instruct",
]


def generate(base_url: str, model: str, prompt: str, timeout: int = 600) -> dict:
    body = json.dumps(
        {"model": model, "prompt": prompt, "stream": False}
    ).encode()
    req = urllib.request.Request(
        f"{base_url}/api/generate",
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    start = time.monotonic()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read())
        return {
            "ok": True,
            "latency_ms": round((time.monotonic() - start) * 1000),
            "eval_count": data.get("eval_count"),
            "prompt_eval_count": data.get("prompt_eval_count"),
            "response": data.get("response", ""),
        }
    except Exception as exc:  # noqa: BLE001 - reporte honesto de fallos
        return {
            "ok": False,
            "latency_ms": round((time.monotonic() - start) * 1000),
            "error": str(exc),
        }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8092")
    parser.add_argument("--models", default=",".join(DEFAULT_MODELS))
    parser.add_argument("--quick", action="store_true",
                        help="un solo prompt (code_patch) por modelo")
    parser.add_argument("--timeout", type=int, default=600)
    args = parser.parse_args()

    models = [m.strip() for m in args.models.split(",") if m.strip()]
    prompts = PROMPTS[:1] if args.quick else PROMPTS

    report = {
        "benchmark": "llm_model_benchmark",
        "url": args.url,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "models": models,
        "prompts": [p["id"] for p in prompts],
        "results": [],
    }

    for model in models:
        for prompt in prompts:
            print(f"[{model}] {prompt['id']} ...", flush=True)
            result = generate(args.url, model, prompt["prompt"], args.timeout)
            result.update({"model": model, "prompt_id": prompt["id"],
                           "task_type": prompt["task_type"]})
            report["results"].append(result)
            status = "OK" if result["ok"] else f"FAIL {result.get('error')}"
            print(f"    -> {status} ({result['latency_ms']}ms)", flush=True)

    out_dir = Path(__file__).resolve().parent.parent / "reports"
    out_dir.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y-%m-%d_%H%M%S")
    out_path = out_dir / f"llm-benchmark-{stamp}.json"
    out_path.write_text(json.dumps(report, indent=2, ensure_ascii=False))
    print(f"\nReporte: {out_path}")


if __name__ == "__main__":
    main()
