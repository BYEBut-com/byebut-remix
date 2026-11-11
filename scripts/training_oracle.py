#!/usr/bin/env python3
"""Training Oracle — flujo pregunta → respuesta → dataset canónico.

Cierra el loop de auto-entrenamiento de ByeBut:

  1. `ask`     → pide al autonomous-sidecar (:8084) las preguntas de
                 entrenamiento priorizadas (gap-analysis del dataset
                 canónico + unknown unknowns del prediction engine).
                 Las guarda en .agents/training/oracle/questions_latest.json
  2. (humano/agente externo/Devin) responde cada pregunta con conocimiento
                 real del repo → answers.jsonl
  3. `ingest`  → postea cada respuesta a
                 POST :8084/api/v1/subagents/dataset/examples
                 (validación anti-simulated + append a
                 self_generated/self_training.jsonl + reload del
                 CanonicalDataset en memoria — efecto inmediato en RAG).

Uso:
  python scripts/training_oracle.py ask [--limit 25] [--llm] [--out FILE]
  python scripts/training_oracle.py ingest ANSWERS.jsonl [--agent oraculo]
  python scripts/training_oracle.py status

Formato de answers.jsonl (una pregunta por línea):
  {"question": "<texto exacto de la pregunta>", "answer": "<respuesta>",
   "domain": "<opcional>"}
  o {"id": "tq_3", "answer": "...", "domain": "<opcional>"}  (resuelve contra
  questions_latest.json)
"""

import json
import sys
import time
import urllib.request
import urllib.error
from pathlib import Path

SIDECAR = "http://127.0.0.1:8084"
ORACLE_DIR = Path(".agents/training/oracle")
QUESTIONS_FILE = ORACLE_DIR / "questions_latest.json"


def http_json(method: str, url: str, payload: dict | None = None, timeout: int = 30) -> dict:
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(
        url, data=data, method=method,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode())


def cmd_ask(args: list[str]) -> int:
    limit = 25
    use_llm = "--llm" in args
    out = QUESTIONS_FILE
    if "--limit" in args:
        i = args.index("--limit")
        limit = int(args[i + 1])
    if "--out" in args:
        i = args.index("--out")
        out = Path(args[i + 1])

    payload = {"limit": limit, "use_llm": use_llm}
    print(f"[oracle] POST {SIDECAR}/api/v1/training/generate-questions {payload}")
    try:
        result = http_json("POST", f"{SIDECAR}/api/v1/training/generate-questions", payload, timeout=300)
    except urllib.error.URLError as e:
        print(f"[oracle] ERROR: sidecar no responde en {SIDECAR}: {e}")
        print("[oracle] ¿Está corriendo? cargo run -p rust-autonomous-sidecar")
        return 1

    questions = result.get("questions", [])
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")

    print(f"[oracle] {len(questions)} preguntas generadas → {out}")
    for i, q in enumerate(questions, 1):
        print(f"\n--- [{i}] id={q.get('id')} priority={q.get('priority')} source={q.get('source')} domain={q.get('domain')}")
        print(q.get("question"))
        if q.get("context"):
            print(f"  ctx: {q['context'][:160]}")
    print(f"\n[oracle] Respondé en {out.with_name('answers.jsonl')} (ver docstring)")
    print(f"[oracle] Luego: python scripts/training_oracle.py ingest {out.with_name('answers.jsonl')}")
    return 0


def cmd_ingest(args: list[str]) -> int:
    if not args:
        print("uso: ingest ANSWERS.jsonl [--agent nombre]")
        return 1
    answers_path = Path(args[0])
    agent = "oracle"
    if "--agent" in args:
        agent = args[args.index("--agent") + 1]
    if not answers_path.exists():
        print(f"[oracle] ERROR: {answers_path} no existe")
        return 1

    # Índice id→question del último ask (para resolver {"id": ...})
    id_to_q = {}
    if QUESTIONS_FILE.exists():
        try:
            data = json.loads(QUESTIONS_FILE.read_text(encoding="utf-8"))
            for q in data.get("questions", []):
                id_to_q[q.get("id")] = q
        except Exception:
            pass

    ok = fail = 0
    for lineno, line in enumerate(answers_path.read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        try:
            ans = json.loads(line)
        except json.JSONDecodeError as e:
            print(f"[oracle] línea {lineno}: JSON inválido ({e})")
            fail += 1
            continue

        question = ans.get("question")
        if not question and ans.get("id") in id_to_q:
            question = id_to_q[ans["id"]].get("question")
        answer = ans.get("answer")
        if not question or not answer:
            print(f"[oracle] línea {lineno}: falta question/answer")
            fail += 1
            continue
        domain = ans.get("domain") or (id_to_q.get(ans.get("id"), {}) or {}).get("domain")

        payload = {
            "query": question,
            "output": answer,
            "domain": domain or "oracle",
            "source_agent": agent,
        }
        try:
            res = http_json("POST", f"{SIDECAR}/api/v1/subagents/dataset/examples", payload, timeout=30)
            if res.get("added"):
                ok += 1
                print(f"[oracle] ✓ {res.get('task_id')} dataset={res.get('dataset_examples')} :: {question[:70]}")
            else:
                fail += 1
                print(f"[oracle] ✗ {question[:60]} → {res.get('error')}")
        except urllib.error.URLError as e:
            fail += 1
            print(f"[oracle] ✗ {question[:60]} → HTTP error: {e}")
        time.sleep(0.2)  # no saturar el sidecar

    print(f"\n[oracle] ingest completo: {ok} agregados, {fail} fallidos")
    return 0 if fail == 0 else 1


def cmd_status(_args: list[str]) -> int:
    try:
        ds = http_json("GET", f"{SIDECAR}/api/v1/subagents/dataset", timeout=10)
        ga = http_json("GET", f"{SIDECAR}/api/v1/training/gap-analysis", timeout=15)
        print(f"[oracle] dataset: {ds.get('examples')} ejemplos indexados, "
              f"{ds.get('self_generated')} self-generated")
        print(f"[oracle] coverage: {ga.get('total_indexable_examples')} indexables / "
              f"{ga.get('total_records_scanned')} records, "
              f"{len(ga.get('gaps', []))} gaps, "
              f"{ga.get('unknown_unknowns_count')} unknown-unknowns")
        for g in ga.get("gaps", [])[:10]:
            print(f"  [sev {g.get('severity')}] {g.get('kind')} {g.get('domain')}: {g.get('detail')[:90]}")
    except urllib.error.URLError as e:
        print(f"[oracle] ERROR: sidecar no responde: {e}")
        return 1
    return 0


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == "ask":
        return cmd_ask(args)
    if cmd == "ingest":
        return cmd_ingest(args)
    if cmd == "status":
        return cmd_status(args)
    print(f"comando desconocido: {cmd}")
    print(__doc__)
    return 1


if __name__ == "__main__":
    sys.exit(main())
