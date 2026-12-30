# Spike: RLVR sculpt — viabilidad medida de qwen2.5:1.5b → Pipe DSL

**Fecha**: 2026-12-30 (UYT)
**Spec madre**: `docs/specs/2026-12-30-sculpt-rlvr-pilot.md`
**Resultado**: ✅ VIABLE — 5/6 scripts válidos y watertight con few-shot; errores residuales triviales y learnables.

## Setup usado

- **Runtime sculpt**: `rust-media-sidecar/bin/byebut-sculpt.exe` (5.4MB, en repo — NO hace falta el server :8099 para batch; `lint --json <file>` y `eval --strict < script.vzs` por stdin).
- **Gramática**: `byebut-sculpt.exe spec --gbnf` → guardada en `.agents/data/sculpt_pipe.gbnf` (47 líneas).
- **Modelo**: `qwen2.5:1.5b-instruct` GGUF vía `llama-server.exe` de Ollama (:18099, CPU, ~14 tok/s, ctx 8192).
- **Harness**: `C:\Users\byebu\AppData\Local\Temp\sculpt_spike3.py` (6 prompts ES → script Pipe → lint → eval --strict --critique).

## Resultados

| Condición | lint pass | eval --strict pass | Notas |
|---|---|---|---|
| v1: prompt mínimo ("escribí Pipe") | 0/6 | — | modelo no conoce el DSL |
| v2: + GBNF grammar en llama-server | 0/6 | — | grammar NO parsea en este llama.cpp (ver abajo); outputs eran pseudo-Pipe gramaticalmente plausible pero semánticamente inválidos |
| v3: system prompt con spec resumida + 3 few-shot (corregidos) | **5/6** | **5/6** | único fail: el modelo repitió el texto del ejemplo `--- engranaje ---` dentro del output |

## Hallazgos clave

1. **El cuello de botella es conocimiento del DSL, no sintaxis.** Con spec+few-shot el 1.5B ya produce scripts watertight. Los errores observados son de 1-3 tokens: `at=` como pipe-op (va dentro del primitivo), `units()` como pipe-op (es statement), enums sin comillas (`pose=sitting` → `"sitting"`), aridad de `limb` (tuplas de 4: x,y,z,radius). Todos learnables por SFT o por rejection sampling.
2. **GBNF no funciona en el llama-server empaquetado con Ollama 0.40.16**: `/completion` con `grammar` devuelve 400 "failed to parse grammar" incluso con la gramática oficial del motor; la API de Ollama (`format`) solo acepta JSON schema → "invalid format". El canal `grammar` sí funciona con gramáticas triviales (`root ::= "a"+`), así que es incompatibilidad de versión/parseo, no de canal. **Acción**: probar con llama.cpp más nuevo o XGrammar/vLLM; mientras tanto few-shot alcanza.
3. **`at=` va dentro de la llamada del primitivo** (`box(w,h,d, at=(x,y,z))`), NO como pipe op `| at=` — error que el propio few-shot inicial cometió y el modelo copió fielmente. La spec canónica del motor lo confirma.
4. **Few-shot quality >> quantity**: 3 ejemplos corregidos movieron el resultado de 0/6 a 5/6. El system prompt del piloto debe usar EXACTAMENTE la sintaxis verificada por lint, no la spec en prosa.
5. **Latencia CPU aceptable para batch**: 1-20s por script (promedio ~7s) → un loop de 500 prompts × 4 candidatos ≈ 4-8h en CPU, paralelizable.

## Errores residuales (candidatos a negative pairs DPO)

- Echo del delimitador de ejemplo (`--- engranaje ---`) en output → fix: stop sequences o prompt sin separadores `---`.
- `pose=sitting` sin comillas → enum quoting.
- `limb` con tuplas de 3 en vez de 4.
- Uso de `| at=` y `| units()` (confusión statement vs pipe-op).

## Decisiones que esto destraba

- **Base model**: `qwen2.5:1.5b-instruct` es SUFICIENTE para el piloto (no hace falta 3B/7B para sintaxis DSL). Si se quiere calidad estética/complejidad, subir después.
- **Runtime sculpt**: resuelto — binario en repo, no depende del server :8099 ni de repo hermano.
- **Grammar**: posponer; few-shot es el camino near-term. Reevaluar con llama.cpp actual o XGrammar.

## Siguiente paso

Implementar `scripts/research/sculpt-rlvr-loop.mjs` (spec §6.2): corpus de prompts → N candidatos → lint+eval → promote a `studio_generations.jsonl` vía distill-score → acumular pairs para DPO. Gate de datos: ≥500 records para el training run.
