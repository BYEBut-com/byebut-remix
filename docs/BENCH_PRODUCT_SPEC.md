# ByeBut Bench — Spec de Producto

> **Estado**: SPEC (F1+F2+F4+F5 implementadas 2026-12-19)
> **Naming público**: "ByeBut Bench" — nunca exponer "predictor", "sidecar" ni "swarm" al cliente.
> **Precedente de formato**: `docs/TASACION_PRODUCT_SPEC.md` (API con keys `bb_*`, quota mensual, metering, página pública).

## 1. Qué se vende

ByeBut Bench es la herramienta con la que un cliente externo **mide su propio software, modelos de IA o procesos contra una suite fija y versionada de ByeBut** — el equivalente a Geekbench/UL Benchmarks/PassMark, pero multi-dominio y verificable.

El diferencial es la **verosimilitud de la medición**:

- La suite la ejecuta un harness nuestro, no el cliente — el número no es auto-reportado.
- Los prompts de cada suite son **públicos** (`GET /api/v1/bench/suites`): la metodología es transparente y reproducible.
- Cada run queda persistido con timestamp y target descriptor — evidencia auditable.
- Opción futura (roadmap): **informe certificado** — documento firmado con commit-reveal vía entropy beacon (`server/services/entropyBeacon.ts`): la seed del muestreo se compromete (hash) antes de correr y se revela después, igual que el beacon NIST pero aplicado a decisiones de benchmark.

## 2. Verticales

| Vertical | Qué se mide | Estado |
|---|---|---|
| **A. IA / APIs** | Endpoints OpenAI-compatible: latencia, disponibilidad, throughput (tokens/s) — suites `smoke`/`standard` (`latency_v1`) + calidad con checks deterministas (`quality`, `gt_v1`) | **F1+F5 implementadas** |
| **B. Código / repos** | Build success, tests, typecheck, coverage sobre un repo del cliente | Roadmap F3 — requiere sandbox de ejecución seguro |
| **C. Plataformas / procesos** | Probes HTTP (`probe`, `http_probe_v1`); SLAs y uptime programado quedan roadmap | **F2 base implementada** |

## 3. Entrega híbrida

1. **Self-serve API** (F1): el cliente crea una API key `bb_*` org-scoped, llama `POST /run`, pollea `GET /runs/:id` y recibe el scorecard JSON. Mismo mecanismo de auth/quota/metering que Tasación.
2. **Informe certificado** (roadmap): corrida gestionada por nosotros + documento PDF/JSON firmado, con seed de muestreo comprometida vía entropy beacon y página pública de verificación (precedente: `/accuracy` del oráculo).

## 4. API F1 — superficie pública

Montada en `/api/v1/bench` (`server/routes/bench.ts`, import `./bench.js` en `routes/loader.ts`).

| Método | Path | Auth | Descripción |
|---|---|---|---|
| GET | `/` | pública | Catálogo + honesty |
| GET | `/suites` | pública | Suites con prompts completos |
| GET | `/openapi.json` | pública | Spec OpenAPI 3.0.3 mínima |
| POST | `/run` | api_key | Lanza run async → `202 {run_id, poll}` |
| GET | `/runs/:id` | api_key | Run completo (org-scoped) |
| GET | `/runs?limit=` | api_key | Runs recientes (máx 50) |
| GET | `/usage` | api_key | Quota/usage mensual |

**Auth**: `X-Bench-Key` → `X-API-Key` → `Authorization: Bearer`, mismo `validateApiKey` de `api_keys` (SHA-256, quota mensual atómica). Quota excedida → `429 QUOTA_EXCEEDED` + `Retry-After`. Metering: `trackAPIUsage` sobre `data_analytics_subscriptions` `service_type='api'` (SKU `DATA_PRICING.apiAccess`).

**Rate limit**: 6 runs/hora por API key en `POST /run` (un run = hasta 8 requests salientes contra el target del cliente).

**Body de `/run`** (unión discriminada por `target.type`; `suite` debe ser compatible):
```json
{
  "target": {
    "type": "openai_compatible",
    "base_url": "https://api.tu-endpoint.com/v1",
    "model": "tu-modelo",
    "api_key": "sk-... (opcional — solo viaja al target)",
    "label": "producción"
  },
  "suite": "smoke | standard | quality"
}
```
```json
{
  "target": {
    "type": "http_endpoint",
    "base_url": "https://tu-sitio.com",
    "path": "/health",
    "expected_status": 200,
    "label": "producción"
  },
  "suite": "probe"
}
```

## 5. Runner (`server/services/benchRunner.ts`)

- **Suites versionadas** `BENCH_SUITES`: `smoke` (3 prompts), `standard` (8 prompts) — ambas `latency_v1` — y `quality` (6 prompts, `gt_v1`) con `checks` deterministas por item. `BENCH_PROBE_SUITE` (`http_probe_v1`) no usa prompts: 5 GETs secuenciales.
- **Checks de calidad** (`gradeContent`): `exact` (trim, case-sensitive), `contains`/`not_contains` (case-insensitive), `json_valid` (parse OK + objeto), `regex`, `max_words`. Respuesta vacía o request fallido → todos los checks fallan (`no_content`) — nunca se regalan passes por vacío.
- **Request por item**: `POST {base_url}/chat/completions` con `{model, messages:[{role:'user',content:prompt}], temperature:0, max_tokens}`, axios con timeout 45s, `maxRedirects:0`, `maxContentLength`/`maxBodyLength` 1MB, `validateStatus:()=>true`. `Authorization: Bearer` solo si el target trae `api_key`.
- **Probes**: `GET {base_url}{path}` ×5, timeout 15s, `ok` = `http_status === expected_status` (default 200).
- **Métricas por item**: `latency_ms`, `http_status`, `ok`, `prompt_tokens`, `completion_tokens`, `finish_reason`, `model_returned`, `error`, `quality` (solo suites con checks).
- **Agregados**: `success_rate`, latencia min/p50/p95/max/mean, `tokens_per_sec_median`, `wall_ms`, timestamps.
- **Score 0-100** (rubric publicado por suite):
  - `latency_v1` (`computeBenchScore`): `availability` (30) = success_rate×30 · `speed` (40) por p95 → ≤750:40 · ≤1500:32 · ≤3000:24 · ≤6000:14 · >6000:6 · `tokens_efficiency` (30) por tokens/s mediana → ≥60:30 · ≥30:24 · ≥15:18 · ≥6:10 · <6:4 · sin `usage`: 0 (honesto).
  - `gt_v1`: `availability` (20) · `quality` (60) = checks_passed/total×60 · `speed` (20) mismos tiers escalados.
  - `http_probe_v1` (`computeProbeScore`): `availability` (60) = expected_status rate×60 · `speed` (40) por p95 → ≤250:40 · ≤600:34 · ≤1500:26 · ≤4000:16 · >4000:6.
- **Persistencia**: `.agents/data/bench_runs/<run_id>.json` (`BENCH_RUNS_DIR` override para tests). Status `running` → `completed`/`failed`.

## 6. Seguridad

- **SSRF guard** (`assertPublicTargetUrl`): exige `https` (salvo `BENCH_ALLOW_PRIVATE_TARGETS=1` en dev), rechaza credenciales en URL, `dns.lookup(all:true)` y exige **todas** las IPs públicas. Rangos bloqueados: IPv4 `0/8, 10/8, 100.64/10, 127/8, 169.254/16, 172.16/12, 192.0.0/24, 192.0.2/24, 192.168/16, 198.18/15, 198.51.100/24, 203.0.113/24, 224/4`; IPv6 `::, ::1, fc00::/7, fe80::/10, 2001:db8::/32, ff00::/8` y `::ffff:` mapeadas.
- **Limitación conocida**: el check DNS y el request saliente resuelven por separado (TOCTOU/rebinding). Mitigación parcial documentada; F2 evalúa pinning de IP con SNI.
- **api_key del target**: viaja solo en el header `Authorization` del request saliente. Nunca se persiste en el run, ni en logs, ni en `target_descriptor` (solo `type/base_url/model/label`).
- **Org-scoping**: `GET /runs/:id` devuelve 404 si el run es de otra organización.

## 7. Honestidad

- Las suites `smoke`/`standard` miden **latencia, disponibilidad y throughput** — NO miden calidad de las respuestas.
- `quality` (gt_v1) mide **checks deterministas de instrucción** — objetivo pero acotado: no es un juez de calidad abierta.
- `probe` mide **disponibilidad y latencia HTTP** — no ejecuta lógica del target.
- Un endpoint lento-pero-correcto puntúa bajo en `speed`: es la naturaleza del benchmark, no un bug.
- Targets que no reportan `usage` pierden el componente `tokens_efficiency` — señal honesta, no penalización arbitraria.
- Nada de lo público dice "predictor", "sidecar" o "swarm".

## 8. Roadmap

- **F2 — Vertical Plataformas/procesos**: `probe`/`http_probe_v1` + **monitores de uptime** (`POST/GET/DELETE /monitors`, `GET /monitors/:id/uptime`) implementados — scheduler in-process cada 60s, intervalo mín 15min, máx 20/org, resultados como runs con `monitor_id`. `state`/`consecutive_failures` por monitor + `alert_webhook_url` opcional (POST en transición up↔down, SSRF-guarded). Pendiente: digest de resultados y SLAs con thresholds configurables.
- **F3 — Vertical Código/repos**: sandbox de ejecución (build/test/typecheck/coverage) — requiere aislamiento real antes de exponer.
- **F4 — Informe certificado (API + verificación pública)**: `POST /certified` implementado — commit-reveal `commit-reveal-v1` contra entropy beacon NIST: `params_hash` comprometido antes del run, `report_hash` (sha256 de score+breakdown+agregados+items) publicado al completar, `POST /certified/:id/reveal` verifica. **`GET /verify/:run_id` público (sin auth)** devuelve el run completo + receta de recomputo (solo runs certificados — los `/run` normales son privados); `certificate.beacon_output` permite verificar el commitment externamente. Página pública `/bench/verify/[runId]` recomputa ambos hashes en el browser (Web Crypto). `GET /verify/:run_id/document` devuelve el certificado HTML imprimible (público). Pendiente: alertas de estado y digest.
- **F5 — Suite de calidad**: `quality`/`gt_v1` + corpus rotado `gt_v2` implementados (6 prompts nuevos, checks equivalentes — seleccionable con `suite_version` en POST /run|/certified; `/suites` expone `quality_versions`). Pendiente: LLM-as-judge calibrado y más rotaciones programadas (hoy la rotación es manual por versión).

## 9. Notas de implementación (2026-12-19)

- `server/routes/bench.ts` monta en `apiV1Router` vía `loader.ts` (`/api/v1/bench`).
- Tests: `server/services/benchRunner.test.ts` (vitest, 25 tests — suites, schema unión targets, SSRF IPv4/IPv6, gradeContent, runners con axios/dns mockeados, probes, persistencia).
- Superficie pública: página `/bench` (`landing-next/src/app/bench/` — hero, suites, quickstart, keys self-serve vía `/api/v1/tasacion-keys` que es la credencial bb_* compartida) + sección BenchApiDocs en `/developers`.
- Verificación live: catálogo y `/suites` públicos; `POST /run` probe contra `https://example.com` → completed score 100 (5/5, p95 102ms); run `quality` contra endpoint sin credencial → completed score 40 con checks honestos; keys de prueba creadas y revocadas post-verificación.
- **Fix del swarm (misma sesión)**: `execute_mission` no inyectaba contenido a writers — `resolve_write_content_providers` solo corría en `execute_goal`. Ahora es `pub(crate)` y se invoca en `execute_mission` (antes del dispatch parallel/sequential) y en el repair loop de missions (`mission_deducer.rs`). Las missions `.agents/missions/*.json` ya pueden generar archivos vía oráculo :8092 / content_provider.
- **Fixes secundarios del swarm (misma sesión)**: `repo_inspector_agent.rs` — poda real con `filter_entry` sobre SKIP_DIRS (node_modules/target/.git/.next/…), tope `MAX_COLLECTED_FILES=2000`, skip de archivos >2MB en grep/read, `max_chars_per_file` en mode=read (el scan del monorepo bajó de ~15min a segundos). `goal_pipeline.rs` — guardia `oracle_content_is_echo`: si el oráculo devuelve contenido que es solo eco del prompt (todas las líneas ⊂ instrucción/briefing/ruta, ≤4000 chars), se rechaza y cae al fallback de `edits` o a non_executable honesto — evita escribir basura cuando el goal lista varios archivos.
- **F2+/F4 verificación live (2026-12-19)**: `POST /certified` probe example.com → completed score 100, certificado con `params_hash`+`report_hash`, `POST /certified/:id/reveal` → `verified:true` contra beacon NIST. Monitor `example.com` cada 15min → scheduler tick ejecutó probe (score 100), `GET /monitors/:id/uptime` → success_rate 1.0. Keys/monitor de prueba revocados/eliminados post-verificación.
