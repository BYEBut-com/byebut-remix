# Loop de Destilación Masivo — Spec & Arquitectura

**Creado**: 2026-12-25
**Última verificación**: 2026-12-25
**SSOT de dominios y pesos**: [.harness/knowledge-domains.json](../.harness/knowledge-domains.json)

## 1. Objetivo

Conectar fuentes externas públicas (sin scraping ni copia verbatim), filtro de calidad determinista, battery canónica multi-dominio, RAG con filtrado nativo por dominio y calibración del Oráculo/Predictor — resolviendo los 4 incendios activos detectados el 2026-12-25.

## 2. Diagnóstico factual (2026-12-25, endpoints vivos + disco)

| Alerta / Métrica | Valor medido | Causa raíz verificada | Fix implementado |
|---|---|---|---|
| `gemini-flash-lite-latest` | 0 ok / 59 errors (24h) | `GEMINI_API_KEY` en `.env` tiene formato `AQ.A...` (53 chars, no `AIza...`) → Google devuelve `401 ACCESS_TOKEN_TYPE_UNSUPPORTED` y sin breaker cada call quema ~3,3s antes de caer a Kaggle (cuota casi agotada). | Circuit breaker por provider en `rust-llm-sidecar/src/api.rs` (401→15m cooldown, 403 quota/429→cooldown con `Retry-After`) + fallbacks sanos (Groq/SambaNova). Usuario debe reemplazar `GEMINI_API_KEY` por key AI Studio `AIza...`. |
| `nomic-embed-text:latest` | 1.301 errors / 1.439 reqs, avg 28–30s | Sin cache de embeddings + `--ctx-size 8192 --parallel 4` con ub default 512 → HTTP 500 en inputs largos y tormenta concurrente en CPU. | Cache por input en `llm_cache` (`embed\|<model>\|<hash>`), `--ctx-size 2048 --batch-size 2048 --ubatch-size 2048 --parallel 1`, truncación segura `BYEBUT_EMBED_MAX_CHARS` (1600), semáforo `BYEBUT_EMBED_CONCURRENCY` (1) y fallback item-a-item. |
| `cache_hit_rate` | 5,4% (243 entries) | `embed` no pasaba por `llm_cache` (128K calls sin cachear). | Cache per-input para `embed` y `openai_embeddings` usando `llm_cache` existente (sin migración). |
| `rag_impact` | 93,5% iny. vs 95,3% base | `rag_inject_context` inyectaba `battery_context` global a ~78 agentes que **no** lo leen (incluidos `OutputTransformerAgent` 116/117 fails en 0ms y corridas `train-*`). Solo `CodeGenerationAgent` y `PlanningAgent` lo leen. | Allowlist en `rag_inject_context`, skip `train-*`, filtro nativo por `domain_prefix` vía `.harness/knowledge-domains.json`, y logging completo de `domains`/`examples` en `rag_usage.jsonl`. |
| Fine-tune readiness | `finetune-progress` reportaba `172.665 (8633%)` | ~172K records son `selfplay:*` + `27.539` `prediction:feedback:*`. Corpus real no-selfplay/no-prediction con `conf>=0.7` ≈ `2.119` (`self_generated`) + `287` curados = **~2.406 records**. | `finetune_progress` separa `real_eligible` vs `selfplay_eligible` y deja de materializar 215K `Value` en RAM. |
| `distill.rs` thrash | re-leía `87 MB` por `mtime` | `prediction_feedback.jsonl` se escribe casi cada minuto → `read_to_string` completo en loop. | Lector incremental por offset + cooldown mínimo `60s` + exclusión de `selfplay:*` en `domain_prior` + campos externos opcionales (`published_at`, `credibility_score`, `technical_density`, `license_ok`). |
| Oráculo (`business_oracle.rs`) | 67 preds, `42,8%` accuracy, `9,6%` impact accuracy, cal `-0,025` | 24 pendientes con horizontes 2027–2029 y 1 solo outcome real (`manual_test`); sin calibración estadística ni conexión a `innovations`/`style:byebut`/`data`. | Endpoints `/api/v1/business/oracle/{context,calibration,maturity}`, lectura acotada por dominio de `CanonicalDataset`, calibración honesta (`Brier`, `ECE`, bias multiplier solo con `n>=5`) y `auto_calibrate` opt-in en `/predictions`. |

## 3. ¿Podemos fine-tunear hoy? (respuesta honesta)

- **No** con los 172.665 records crudos (80% es telemetría `selfplay:*` — entrenaría ruido).
- **Sí** para casos concretos con los **~2.406 records reales curados + `conf>=0.7`** (tras curar el bloque `General` de 1.102 records):
  - LoRA/QLoRA en modelo chico (`qwen2.5:1.5b-instruct` o `3B`/`7B`) sirve para **routing, clasificación de dominio, scoring de destilación y reranking** local.
  - Para **razonamiento senior de código/producto**, el mayor ROI sigue siendo: RAG nativo por dominio + curación estricta + providers remotos sanos.
  - Los `~27.5K` records de `prediction:feedback:*` sirven para entrenar/calibrar el **predictor / reward model / bias correction**, no SFT de texto.

## 4. Arquitectura de dos zonas

1. **Zona 1 — Staging** (`.agents/data/public-research/staging/`, gitignored, **fuera del RAG**):
   - `raw_candidates.jsonl`: metadata pública + métricas + `license_spdx` + `published_at` + `content_sha256` + `simhash64`.
   - `scored_candidates.jsonl`: output del gate con breakdown de los 6 criterios y decisión (`promote | review | reject`).
   - `.agents/data/public-research/state/github_snapshots.json`: snapshots para calcular `stars_per_day` (Trending por velocidad sin scraping).
2. **Zona 2 — Battery canónica** (`.agents/training/canonical/self_generated/distilled_<dominio>.jsonl`):
   - Recibe únicamente registros **promovidos**: síntesis original compacta (anti-verbatim `<= 400` chars de extracto externo, `<= 1200` chars totales), URL + licencia atribuida, `confidence` honesto por tier (`raw_signal: 0.40`, `synthesized_deterministic: 0.55`, `synthesized_corroborated: 0.65`, `verified_with_evidence: 0.80`), `provenance.hops` completo y `ttl_days` del manifiesto.
   - Respeta el confinamiento de `BatteryRecorder::target_path` en `self_generated/` (sin romper `BatteryStats`/`quality`/`export`).

## 5. Taxonomía unificada (16 familias)

`codebase`, `frontend`, `gamedev`, `infrastructure`, `ai_ml`, `vertical:families`, `vertical:enterprise`, `vertical:schools`, `vertical:healthcare`, `vertical:carbon`, `vertical:casino`, `vertical:marketing`, `vertical:norms`, `innovations`, `style:byebut`, `data`.

Aliases backward-compatible en `.harness/knowledge-domains.json` (`vertical:esg`→`vertical:carbon`, `vertical:parental-control`→`vertical:families`, etc.).

## 6. Comandos operativos

```bash
# Harvest multi-fuente a Zona 1 (metadata-only, keyless por default)
node scripts/research/distill-harvest.mjs --domains codebase,ai_ml,frontend --per-query 5

# Filtro de calidad + dedup SHA-256/SimHash + score (:8087)
node scripts/research/distill-gate.mjs --dry-run
node scripts/research/distill-gate.mjs --promote

# Rebuild seguro de sidecars afectados
node scripts/setup/rebuild-sidecar.mjs llm prediction autonomous
```

## 7. Consumo por el stack

- **Agentes** → `CanonicalDataset::retrieve_scoped(query, k, domain_prefixes)` (SQL `WHERE` en FTS5 + memory) mapeado desde `agent_domain_map`.
- **Oráculo** → `GET :8087/api/v1/business/oracle/context?query=...` lee `["innovations", "style:byebut", "data"]`.
- **Predictor / `distill.rs`** → excluye `selfplay:*` del prior; lee `external_metrics` cuando están presentes.
- **Battery Regulator** → watchlist cargada desde `.harness/knowledge-domains.json` con cursor rotativo persistido en `.agents/state/battery_regulator_cursor.json`.
- **Battery Sense** → prioriza dominios declarados en el manifiesto (sin perder tiempo en `EnvironmentalEngineering` / typos), reporta `non_selfplay_records` explícito.
