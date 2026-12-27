---
name: byebut-knowledge-distill
description: USE WHEN closing ANY work session that produced reusable knowledge — research findings, architecture decisions, debugging root causes, performance techniques, game-feel/UI doctrine, API contracts, math models — and it must enter the canonical RAG battery (.agents/training/canonical/self_generated/*.jsonl) so future agents inherit it via canonical_rag. NOT for volatile state (→ docs/STATE.md), repo rules (→ AGENTS.md), or one-off task outputs with no reuse value.
last_sync: 2026-12-27
sync_status: current
version: 1.0.2
---

# ByeBut Knowledge Distill — research/trabajo → battery canónica → RAG

El flywheel: `canonical_rag.rs` (rust-shared-modules) carga TODOS los
`*.jsonl` de `.agents/training/canonical/` y los inyecta como contexto
en los prompts de los agentes. Si el conocimiento no está en la battery,
**no existe para el sistema** — aunque esté en docs o en el chat.

## Paso 1 — Detectar qué es destilable

Después de CUALQUIER trabajo (feature, bugfix, investigación, refactor,
análisis externo), preguntarse: _¿qué tuvo que descubrir/aprender un
agente para hacer esto, y le serviría a otro agente en el futuro?_

Destilable:

- Decisiones de arquitectura con evidencia ("content store híbrido porque…")
- Root causes de bugs no obvios ("el stall era X sin timeout, no Y")
- Técnicas de implementación reutilizables (reel engine, easing curves,
  commit-reveal, pipelines de assets)
- Doctrinas de UX/game-feel con números concretos (timings, tiers)
- Contratos API descubiertos, fórmulas matemáticas, configuraciones
- Hallazgos de investigación externa (best practices de industria)

NO destilable (va a otro lado):

- Estado volátil (conteos, puertos, "hay N agentes") → `docs/STATE.md`
- Reglas de trabajo → `AGENTS.md` / `.agents/rules/`
- Output efímero de la tarea (un diff, un resultado de test)

## Paso 2 — Escribir los records

**Gate opcional (predictor :8087)**: antes de redactar, podés pedir score
de destilación — el predictor pondera accuracy histórica del dominio +
verificación + grounding en disco:

```bash
curl -X POST http://localhost:8087/api/v1/predictions/distill/score \
  -H "X-Sidecar-Key: $SIDECAR_API_KEY" -H "Content-Type: application/json" \
  -d '{"domain":"gamedev:x","query":"...","summary":"...","files":["..."],"verification":"...","confidence":0.9}'
# → {"score":0.71,"decision":"distill|review|skip",breakdown:{...}}
```

`decision:"skip"` → no destilar (ruido). `"review"` → criterio humano.
Sin sidecar disponible, seguir igual (el script no depende del endpoint).

Script canónico (valida schema, elige archivo y shape correctos):

```bash
node .agents/skills/byebut-knowledge-distill/scripts/distill.mjs \
  --domain "gamedev:casino_engine" \
  --query "¿Cómo implementar reels de slots sin framework?" \
  --summary "Reel engine propio: perfil velocidad 240Hz, pool celdas, strip módulo…" \
  --files "path/a.ts,path/b.ts" \
  --verify "tsc --noEmit limpio, vitest 7/7" \
  --confidence 0.9
```

### Dominios y destinos automáticos

| Dominio                                     | Archivo battery            | Shape                                                                    |
| ------------------------------------------- | -------------------------- | ------------------------------------------------------------------------ |
| `gamedev:*`                                 | `game_dev_learning.jsonl`  | SFT `{domain, input.query, expected_output{summary,files,verification}}` |
| `frontend`/`ui`/`ux`/`architecture`         | `frontend_learnings.jsonl` | QA `{prompt, response, metadata.type}`                                   |
| `research`/`market`/`knowledge`/`factcheck` | `research_learnings.jsonl` | QA `{prompt, response, metadata.type}`                                   |
| cualquier otro                              | `session_learnings.jsonl`  | session `{task_id, input.query, expected_output}`                        |

Override con `--file <nombre.jsonl>` y `--shape sft|qa|session` si hace falta.

### Reglas del record

- `--query` = la PREGUNTA que otro agente haría (no un título de sección).
- `--summary` = conocimiento autocontenido: números concretos, paths,
  nombres de funciones/archivos, verificación. Si no cabe en ~1200 chars,
  va en el doc fuente y el summary linkea.
- `--files` = paths reales verificados en disco (regla del repo).
- `--verify` = cómo se comprobó (comando/test/endpoint).
- `--confidence` 0.5–1.0: 0.9+ solo si está verificado en disco/runtime.
- `--dry-run` para previsualizar sin escribir.
- `--strict` = gate verify→learn→distill: exige `--verify` + `--files` que
  existan en disco; rechaza el record sin evidencia. Usarlo cuando el record
  alimenta promoción/decisiones (no para notas exploratorias).

## Paso 3 — Verificar

1. `tail -1 <archivo>` → JSON válido, un objeto por línea.
2. Confirmar que el dominio no duplica uno existente con mejor info —
   si existe, actualizar el doc fuente y dejar el record como puntero.
3. Mencionar en el resumen al usuario QUÉ se destiló (una línea por record).

## Paso 4 — Casos especiales

- **Research doc grande** (ej. análisis de industria): destilar 2-5
  records por ángulo (math model, render pipeline, regulación, roadmap)
  — no un mega-record que el RAG no pueda matchear por query.
- **Bugfix con root cause**: el record va con el mecanismo del fallo,
  no el síntoma ("timeout ausente en X", no "se colgaba").
- **Sesión sin conocimiento reusable**: NO escribir records vacíos —
  la battery se contamina con ruido y degrada el RAG.

## Anti-patrones

- NO meter secrets, tokens, paths absolutos de máquina, ni datos de usuario.
- NO copiar contenido del doc entero — el RAG matchea por query corta;
  summaries densos > excerpts largos.
- NO inventar dominios nuevos sin verificar cómo los consume el RAG —
  ante la duda usar los de la tabla.
