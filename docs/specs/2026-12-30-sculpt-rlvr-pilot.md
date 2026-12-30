# Piloto RLVR — DSL Pipe de byebut-sculpt → SFT local

**Creado**: 2026-12-30
**Estado**: ✅ DISEÑO completo (no implementado)
**Última verificación**: 2026-12-30

## 1. Objetivo

Primer pipeline de **RLVR (Reinforcement Learning from Verifiable Rewards) sin teacher LLM** del repo: el modelo local genera candidatos del lenguaje Pipe de `byebut-sculpt`, los verificadores deterministas del motor filtran, y solo los outputs válidos entran a la battery canónica como dataset SFT.

Por qué sculpt es el piloto ideal:

- **Verificador perfecto y barato**: `byebut-sculpt eval --strict` + `lint --json` + `--critique` — watertightness, unidades, contacto. Determinista, ~5-17ms, cero GPU, cero red.
- **Gramática formal disponible**: `byebut-sculpt spec --gbnf` emite la gramática GBNF del lenguaje → se puede usar como **constrained decoding** en llama.cpp/llama-server, elevando la tasa de sintaxis válida de ~30-60% a ~95%+.
- **Dominio acotado**: el DSL es compacto (~485 tokens de spec). Un LoRA chico puede aprenderlo bien con pocos miles de ejemplos.
- **Reward denso**: no es pass/fail binario — hay scores intermedios (watertight, manhattan, critique score) para preference pairs.
- **Conecta con producto**: Studio3D / ByeBut Agent dashboard (:8888) consume estas generaciones; `studio_generations.jsonl` ya existe en la battery.

## 2. Lo que YA existe (no reinventar)

| Pieza | Estado | Dónde |
|---|---|---|
| Motor sculpt + CLI (`spec`, `lint`, `eval --strict --critique`, `--gbnf`) | ✅ externo al repo (binario/proceso propio) | skill `.agents/skills/byebut-sculpt-integration/` |
| Servidor sculpt `:8099` (`/eval`, `/inspect`, `/tx`) | ⚠️ NO está en pm2 hoy — levantar on-demand | `byebut-sculpt-server` |
| Proxy media-sidecar `/api/v1/media/byebut-fem/*`, `/byebut-sheet/*` | ✅ :8083 up | `rust-media-sidecar` |
| Generaciones 3D en battery | ✅ `studio_generations.jsonl`, `studio_3d_ux_doctrine_2026-12-29.jsonl` | `.agents/training/canonical/self_generated/` |
| Export SFT ChatML | ✅ `GET :8087/api/v1/battery/export/sft?format=chatml` | `rust-prediction-sidecar` |
| Mesh LLM con runners llama-server on-demand | ✅ `BYEBUT_LLM_DISABLE_LOCAL=0`, `runners_active` dinámico | `rust-llm-sidecar :8092` |
| Scorer de destilación | ✅ `POST :8087/api/v1/predictions/distill/score` | `distill.rs` |
| Modelo local base | ✅ `qwen2.5:1.5b-instruct` (Ollama :11434) — débil pero suficiente para DSL acotado | Ollama |

## 3. Pipeline propuesto

```
[Prompt corpus]                [Generador]              [Verificadores]           [Battery/SFT]
 vertical:studio3d  ──►  qwen2.5:1.5b + GBNF  ──►  lint → eval --strict  ──►  studio_generations.jsonl
 (prompts curados)      (llama-server runner         --critique (score)          (solo pass/fail + score)
  desde battery +                          │
  Studio3DGenerator.tsx)                   └── fail → descartar (o negative pair para DPO)
```

### Etapas

1. **Corpus de prompts** (~200-500 iniciales):
   - Descripciones de escenas reales de `studio_generations.jsonl` + `Studio3DGenerator.tsx` (los prompts que los usuarios ya mandan).
   - Templates sintéticos por categoría: muebles, piezas mecánicas, orgánicos (`limb`), texto 3D (`text3d`), engranajes (`gear`/`thread`).
   - Cada prompt con `domain=vertical:studio3d` (o `gamedev` si se prefiere taxonomía existente — decidir en implementación).

2. **Generación con constrained decoding**:
   - Levantar `byebut-sculpt-server` on-demand (o llamar al binario CLI directo — más simple para batch).
   - Runner llama-server local con `--grammar-file sculpt.gbnf` (generado una vez con `byebut-sculpt spec --gbnf`).
   - N=4-8 candidatos por prompt, temperatura 0.6-0.9.

3. **Verificación determinista** (por candidato):
   - `byebut-sculpt lint --json` → errores de sintaxis/semántica.
   - `byebut-sculpt eval --strict --critique` → watertight + critique score.
   - Guardar `{prompt, script, lint_ok, eval_score, watertight, render_hash?}`.

4. **Selección**:
   - `pass` (lint ok + watertight + score ≥ umbral) → record SFT positivo a `studio_generations.jsonl` (formato ChatML: user=prompt, assistant=script).
   - `fail` → guardar como **negative pair** (mismo prompt, script malo) → dataset DPO posterior.
   - Pasar cada record por `POST :8087/api/v1/predictions/distill/score` antes de promover (consistencia con el gate existente).

5. **SFT**:
   - Export ChatML vía `:8087/api/v1/battery/export/sft`.
   - **GPU externa one-shot** (RunPod/Lambda, ~$2-5): Unsloth QLoRA sobre `qwen2.5:1.5b` o `qwen2.5:3b`.
   - Exportar adapter GGUF → Ollama `ADAPTER` en Modelfile → `byebut-sculpt-pipe:1.5b`.
   - Servir vía mesh :8092 como runner on-demand (mismo patrón que nomic/qwen2.5).

## 4. Métricas de éxito

| Métrica | Baseline (hoy) | Target piloto |
|---|---|---|
| Tasa sintaxis válida (lint pass) | ~30-60% (estimado, medir) | ≥90% con GBNF |
| Tasa watertight post-eval | medir | ≥70% de los válidos |
| Records SFT acumulados | 2 (`studio_generations`) | ≥500 en 1 semana de loop |
| Win-rate vs base en eval held-out | — | +15pp en prompt→script válido |

## 5. Riesgos y honestidad

- **`byebut-sculpt` no está en este repo**: el binario/servidor vive fuera (:8099 apagado hoy). El piloto NECESITA ese runtime — verificar ubicación real antes de implementar (posible repo hermano o cargo install pendiente). *Bloqueante #1.*
- **GBNF en llama.cpp**: soportado (`--grammar-file`), pero el runner del mesh (:8092) debe exponer el flag — verificar `rust-llm-sidecar` runner spawn args.
- **qwen2.5:1.5b puede ser demasiado chico** incluso para DSL: si la tasa de válidos con GBNF sigue <50%, subir a `qwen2.5:3b`/`7b` como base del adapter (sigue corriendo local en GPU modesta o CPU con ctx chico).
- **No prometer razonamiento**: esto entrena *sintaxis y patrones del DSL*, no diseño 3D. La calidad estética la sigue dando el prompt + templates.
- **Self-play risk**: si el generador es el mismo modelo que se entrena, puede colapsar (modelos chicos generan menos diversidad de la que aprenden). Mitigación: mantener temperatura alta + corpus de prompts diverso + curación humana del 10%.

## 6. Plan de ejecución propuesto

1. **Spike (esta semana)**: localizar `byebut-sculpt` binary/server, correr `spec --gbnf` → guardar `sculpt.gbnf`, correr 20 prompts manuales por qwen2.5:1.5b con/sin grammar → medir tasa de válidos. Output: `docs/spikes/sculpt-rlvr-spike.md`.
2. **Loop batch (script)**: `scripts/research/sculpt-rlvr-loop.mjs` — genera, verifica, appenda a battery. Reusa `distill-score` antes de promover.
3. **Dataset DPO**: acumular pairs (pass/fail) desde el día 1 aunque SFT espere.
4. **Training run**: cuando haya ≥500 records → Unsloth QLoRA en GPU externa → adapter GGUF → `ollama create` → smoke test vía mesh.
5. **Integración producto**: Studio3DGenerator ofrece toggle "modo pipe-local" que usa el adapter en vez del modelo remoto.

## 7. Conexión con el plan mayor (fine-tuning/distillation)

Este piloto ES la Fase 1 del roadmap de IA local: demuestra el flywheel RLVR completo (generar → verificar → destilar → re-entrenar) en el dominio más fácil de verificar del sistema. Si funciona acá, el mismo patrón se replica a:

- `vertical:enterprise` (código/configs verificables con cargo check)
- `gamedev` (tests de plugins Godot/Unity)
- `vertical:healthcare`/`families` (reglas deterministas, no código — más difícil, fase posterior)

## 8. Pendientes de decisión humana

- [x] ~~¿`vertical:studio3d` como dominio nuevo~~ → spike recomienda dominio propio `vertical:studio3d` o `gamedev` (decidir en implementación)
- [x] ~~¿Base `qwen2.5:1.5b` o 3B/7B?~~ → **RESUELTO por spike**: 1.5b alcanza (5/6 válidos con few-shot) — `docs/spikes/sculpt-rlvr-spike.md`
- [ ] ¿GPU externa one-shot (~$5) o CPU llama.cpp (días, no recomendado)?
- [x] ~~¿Runtime sculpt?~~ → **RESUELTO**: binario en `rust-media-sidecar/bin/byebut-sculpt.exe`, batch por CLI sin server
- [x] ~~GBNF constrained decoding~~ → **BLOQUEADO en llama.cpp de Ollama 0.40.16** (400 parse error); few-shot es el camino near-term

## 9. Resultado del spike (2026-12-30)

Ver `docs/spikes/sculpt-rlvr-spike.md`. Resumen: qwen2.5:1.5b + system prompt con spec+3 few-shot corregidos → **5/6 scripts Pipe válidos y watertight** (`lint` + `eval --strict`). Errores residuales = 1-3 tokens learnables (enum sin comillas, `at=` mal ubicado, aridad limb). GBNF no parsea en el llama-server empaquetado — pospuesto. Siguiente: `scripts/research/sculpt-rlvr-loop.mjs`.
