# ByeBut Studio — Generador full-stack por lenguaje natural

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

> Estado: MVP interno (2026-11-16). Auth: `requireAdmin` (mismo guard que `/api/v1/generator`).

## Qué es

Capa de lenguaje natural sobre el `GeneratorEngine` existente. El usuario escribe un prompt
("app de turnos para peluquería") y Studio produce una app Next.js + Express + Rust stub
completa, verificada con typecheck/lint/tests y auto-reparada por el LLM local cuando falla.

## Pipeline

```
prompt NL
  → PromptInterpreter (server/services/promptInterpreter.ts)
      LLM: Ollama (default qwen2.5:1.5b-instruct, env STUDIO_LLM_MODEL)
      fallback heurístico por keywords (es/en) si Ollama no responde
  → AppBlueprint (Zod-validado, capabilities contra whitelist)
  → GeneratorEngine.generateFromBlueprint()  (determinista, ~ms)
  → PredictionsIntegration.analyzeApp (best-effort)
  → AdvancedGeneratorIntegration (quality/security/docker/cicd/tests/docs)
  → verificationPipeline (tsc → eslint → jest → RLS → rustc)
      └─ si falla: heurísticas → llmRepairLoop (Ollama qwen2.5-coder:7b,
         repara archivos específicos, máx 3 iteraciones)
  → generatedAppsCache → download vía /api/v1/generator/apps/:id/download
  → POST :8087/api/v1/battery/record (domain "studio") — loop de aprendizaje
```

## API

| Endpoint                          | Auth  | Descripción                                                  |
| --------------------------------- | ----- | ------------------------------------------------------------ |
| `GET /api/v1/studio/capabilities` | admin | whitelist de capabilities + config LLM                       |
| `POST /api/v1/studio/interpret`   | admin | `{prompt, region?, style?}` → blueprint + analysis (dry-run) |
| `POST /api/v1/studio/generate`    | admin | `{prompt}` o `{blueprint}` → app completa + manifest         |

## Env vars

- `OLLAMA_URL` (default `http://localhost:11434`)
- `STUDIO_LLM_MODEL` (default `qwen2.5:1.5b-instruct` — CPU-friendly)
- `STUDIO_REPAIR_MODEL` (default `qwen2.5-coder:7b`)
- `STUDIO_LLM_TIMEOUT_MS` (default 180000), `STUDIO_REPAIR_TIMEOUT_MS` (300000)
- `STUDIO_NO_LLM` (`on` → interpretation 100% heurística, sin llamar a Ollama; también `no_llm:true` por request en `/interpret` y `/generate`)
- `STUDIO_REPAIR_MODE` (`auto` default = LLM→deterministic fallback | `llm` | `deterministic` | `off`). `deterministic` usa `server/services/deterministicRepair.ts`: fixes mecánicos por código de error tsc/eslint (imports conocidos, unused→`_x`, implicit any→`: any`) — sin LLM.
- `STUDIO_VERIFY_NPM_INSTALL` (`on` → `npm install` en el temp dir de verificación antes de typecheck/lint/tests; off por default porque es lento ~1-2 min)
- `BATTERY_URL` (default `http://localhost:8087`)

## UI

`landing-next/src/app/studio/page.tsx` → `components/ide/StudioPanel.tsx`.
Usa `authenticatedFetch` → Express directo (misma convención que el resto del IDE).

## Notas honestas

- **CPU-only (i5-9400, sin GPU)**: el LLM local tarda ~1-3 min por interpretación.
  El grueso del pipeline (estructura, backend, tests, docker) es determinista e instantáneo.
- `byebut-coder` (fine-tune propio sobre qwen2.5-coder) es el siguiente paso del loop:
  los registros `studio` en la battery alimentan el corpus SFT.
- **Battery (fix 2026-11-19)**: `recordBattery` ahora envía el schema real del
  endpoint (`query` + `output` + `file: studio_generations.jsonl` + `dedup_key`).
  Antes mandaba `{prompt, blueprint, ...}` sin `query`/`output` → el sidecar
  respondía 400 y el `catch` lo tragaba en silencio: **0 records de dominio
  `studio` existían**. Verificado en vivo post-fix (probe `audit_probe_001`).
- Preview en vivo (`/api/v1/generator/preview/:id`) requiere fila en `generated_apps`
  (DB); Studio hoy persiste en memoria como `create-app` en modo testing.
