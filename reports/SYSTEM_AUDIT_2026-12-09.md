# Auditoría integral del sistema — 2026-12-09 ~21:45 UTC

> Fuentes: `reports/ground-truth/ground-truth-2026-12-09T21-30-25.json` (verificado),
> `:8084 /api/v1/subagents/capacity|tasks|smoke/last|verdict|evolution/status` (en vivo),
> `.agents/data/compass/state-latest.json` + `.agents/data/square/state-latest.json`,
> `:8080 /api/v1/blockchain/status` + `/api/v1/blockchain-l1/*/stats`, pm2, crons.

## 1. Salud de la plataforma (en vivo)

| Capa | Estado | Detalle |
|---|---|---|
| pm2 | 20 procesos, lean mode | 6 sidecars detenidos A PROPÓSITO por RAM (ver §7) |
| Sidecars activos | 3/9 en lean | :8080 L1, :8084 swarm, :8092 LLM — todos healthy <20ms |
| Web | :3100 landing (next start) + :3102 Express | 200 OK |
| Datos | Postgres + Redis | up (redis probe 775ms) |
| Compass | verdict **red** | connect 67 degraded · community 93 · coproduce 70 · innovate 75 |
| Escuadra | squareness **88** minor_deviation | forecast +2/24 sweeps · doc-freshness score 40 |
| RAM host | **90.4%** (23.9GB) | cuello estructural histórico (94-98% sin lean mode) |

### Por qué Compass está en red
- `smoke`: 14/68 sondas de ejecución fallan (timeout 50s: AssetGenerator, BrowserAgent, CasinoGameAgent…)
- `pending_approvals`: **33 propuestas de evolución esperando decisión humana**
- `services_up_ratio`: 6/11 (medido antes del restart; en lean mode es esperado)

## 2. El swarm — números reales (lifetime, no sesión)

| Métrica | Valor |
|---|---|
| Agentes registrados | **68** (:8084/health) / 79 con stats de capacidad |
| Ejecuciones totales | **25.055** |
| Fallos totales | 2.902 (**11.6%**) |
| Últimas 50 tasks | 24 completed / 26 failed — MissionDeductor falla 23× ("mission failed — see result") |
| Dataset canónico | 31.607 ejemplos |

### Top agentes por volumen
| Agente | Exec | Fail | p95 | MAE predicción |
|---|---|---|---|---|
| WiringAuditAgent | 3.326 | 522 | 50.8s | 0.171 |
| UnitTestAgent | 2.159 | 552 | 486.7s | 0.273 |
| PredictionValidationAgent | 2.105 | 12 | 193.6s | 0.123 |
| ObservabilityAgent | 1.678 | **0** | 3.6s | **0.006** |
| PredictionsAgent | 1.506 | **0** | 3.1s | 0.016 |
| ContextBrokerAgent | 1.485 | 2 | 17.1s | 0.052 |
| WebSearchAgent | 1.438 | 117 | 17.9s | 0.176 |
| FusionDelegateAgent | 1.203 | 27 | 3.9s | 0.019 |

Lectura: los agentes de observabilidad/predicción son los más precisos (MAE <0.02) y sin fallos. Los que más fallan: UnitTestAgent (25.6% fail), CodeGenerationAgent (82.9% fail: 302/364), DocFreshnessAgent (37%), DuoOrchestrator:codegen-verify (90%).

## 3. Evolución del swarm (ledger)

- **46 propuestas** en `.agents/data/evolution/`: 45 proposed, 1 rejected, 0 applied visibles en status.
- Por tipo: code_improvement 39, agent_spawn 1, harness_config 2, routing_change 1, doc_update 1, test_coverage 2.
- ⚠️ **Hash-chain ROTO** en `evolution_traces.jsonl`: la línea 175 es `event:rollback` seq 134 y la 176 vuelve a seq 123 con `prev` distinto → el verificador reporta "hash-chain roto — payload mutado, línea reordenada/borrada". La cadena tamper-evident del ledger de evolución fue reescrita por un rollback. **Integridad comprometida — revisar quién ejecutó el rollback y por qué truncó historia.**
- Governance: ninguna propuesta se aplica sin decisión humana (diseño correcto), pero el backlog es 33 — el cuello es humano, no técnico.

## 4. Automatizaciones activas (cadencia real)

| Loop | Cadencia | Última evidencia |
|---|---|---|
| ground-truth collect | ~cada 30-60 min | 21:30 (910KB JSON) |
| doc-freshness | ~cada 5 min | 21:30 |
| improvements / envmesh / wiring-contract | ~cada 5-15 min | 21:30 |
| Compass+Escuadra sweep | 15 min (`BYEBUT_COMPASS_SWEEP_INTERVAL_MIN`) | 21:29 |
| Square producers refresh | 60 min | — |
| canonical-sync | `*/15 * * * *` (pm2 cron) | — |
| cohesion-sweep | dom 04:00 | — |
| prediction-calibration | dom 06:00 | — |
| canonical-rotate | dom 05:00 | — |
| ecosystem crons | 8 `cron_restart` (backup 02:00, dunning 01:00, retention 04:00 dom, etc.) | — |
| auto-curriculum | 6 h (`BYEBUT_CURRICULUM_INTERVAL_SECS`) | state.json |
| adaptive memory | shadow mode (no cambia comportamiento) | usage.jsonl |
| improvement-loop | continuo (pm2 `byebut-improvement-loop`) | queue: 40 items — done 17, failed 13, scheduled 9, pending_human 1 |
| auto-remediate | continuo | 24h: 16 acciones auto · **1.683 escalations** (muchas = sidecars caídos por lean mode) |
| observer events | hoy | **6.798 eventos** en event_stream |

## 5 Censo del producto (ground-truth verificado 21:30)

- **1.09M líneas** de código (3.676 archivos, 237 de test)
- Frontend: 198 páginas (57 dashboard, 35 admin, 4 IDE, 102 públicas), **41 verticales**, 635 componentes, 38 hooks
- Backend: 277 route files Express, **1.465 endpoints**, 246 services, 1.205 archivos Rust, **1.141 route defs**
- Datos: 108 migraciones, 290 tablas, battery canónica 519MB / 23 dominios / 75 archivos
- Wiring: 3.427 rutas Express, 79 API routes Next, 288 calls frontend → **0 calls sin backend** (buena señal)
- Deuda: 4.302 items Rust huérfanos, 1.572 rutas Express sin caller, 409 TODO/FIXME/HACK, 7 env vars faltantes
- IP: 52 docs registry, 78 IDs v4, **41.016 invariantes**, novelty delta 0.985 lexical / 0.459 semantic, FTO risk medium
- Valuation engine: replication cost $3.17M–$6.34M · business DCF mid **$1.9M**

## 6. Blockchain L1 — estado REAL (verificado on-chain)

| Métrica | Valor |
|---|---|
| chain_id | 8884 |
| block_height | **0** |
| connected_peers | **0** |
| active_validators | **0** |
| total_staked | 0 BYE |
| swaps / rollups batches / DHT content / SVM programs | **0 / 0 / 0 / 0** |
| Solana bridge txs | 0 |
| Bounty reports | 0 |

**La L1 está desplegada y healthy pero VACÍA**: ningún bloque producido, ningún validador, nada anclado on-chain. Los 21 fallos del oracle en ground-truth ("fetch failed") fueron porque :8087 estaba caído en ese momento — ahora responde. Si el objetivo es "verificar en nuestra propia blockchain", hoy no hay nada que verificar ahí: falta el primer ancla real (el cron `byeSnapshotAnchorCron` existe pero no está produciendo anclas — investigar).

## 7. Negocio

- MRR $0 · ARR $0 · one-time $277 · 13 filas subscriptions · 2 wallets · 24 billing_ledger rows
- 8 wedges candidatos; 2 con evidencia de billing (tasacion-api, factcheck-b2b — status audit sugiere "live" pero billing_rows=0)
- Deploy: 5/5 targets up · market_summary degraded (research caído en la medición)

## 8. Hallazgos de visibilidad/dashboard (bug reportado por usuario)

1. **`DashboardShell` default `role='owner'`** cuando falta `user_metadata.role` → un usuario recién registrado sin rol ve items de owner. Debería ser el rol mínimo, no owner.
2. **~30 rutas `/dashboard/*` sin gateo**: `VERTICAL_ROUTE_TYPES` solo cubre 5 verticales (family/enterprise/school/government/healthcare). Abiertas a cualquier usuario logueado por URL directa: retail, office, sports, agro, fintech, legal, logistics, manufacturing, marketing, nonprofit, pricing-intelligence, real-estate, revenue, sales, service, hospitality, energy, ads, api, content, data, eco-timing, identity, zkp, wallet, nft, esg, video-studio, ide*, swarm-trainer, tv-fleet. (*ide tiene su propio gate IDE).
3. **Onboarding inconsistente**: existen wizards `/onboarding/{eco-timing,enterprise,family,government,healthcare,office,retail,school}` pero `VALID_ACCOUNT_TYPES` solo acepta 5 y family está excluido del redirect → retail/office/eco-timing tienen wizard que nunca se dispara vía account_type.
4. **`/dashboard` redirige** al home del account_type; el dashboard genérico (con ClientVerticals que muestra los 9 verticales) solo lo ven usuarios sin tipo válido.
5. Lo interno (`/admin/internal/*`, `/ide`) está bien gateado — el usuario probablemente se refiere a los verticales B2B abiertos del punto 2.

## 9. Investigación delegada al swarm (completada esta sesión)

Tasks `:8084` + research service `:8087` (19 providers, depth=deep). Evidencia en `reports/_research-*.json` y tasks 7109dbe3/54ca1c56/659461f3.

**Señales fuertes (lo que mueve la aguja y NO estamos teniendo en cuenta):**

- **Agentic Harness Engineering** (arXiv 2604.25850, 2026): auto-evolución de harnesses de coding-agents guiada por observabilidad — es EXACTAMENTE lo que el evolution ledger de ByeBut intenta pero con chain rota y 33 approvals frenadas. Prioridad #1.
- **Benchmarks de memoria/agentes auto-evolutivos**: MemoryArena, SEA-Eval, AMA-Bench, graph-based agent memory taxonomy — ByeBut tiene adaptive_memory + battery RAG pero sin benchmark de memoria a largo plazo.
- **Agentes durables/replayables**: `chidori` (TS), swarms-rs — las tasks de ByeBut no son resumables; MissionDeductor falla 46% sin retry durable.
- **Rust local-LLM stack**: `ruvllm` (serving GGUF, KV-cache, SONA learning), `needle-infer`/`needle-core` (kernels no_std, Cactus-Quants matmul), `ruvector` WASM edge toolkit, `onnxruntime-web`, `expo-local-llm`. ByeBut corre Ollama CPU — hay margen grande en inferencia local Rust.
- **Policy-aware agents**: `symbi` (agentes que colaboran seguro con humanos) — relevante para el gate de approvals.
- **Onboarding**: AARRR funnel, AI-accelerated onboarding (IBM), product-led sales (McKinsey), free-trial conversion stats — benchmarks para el rediseño pedido.

## 10. Deuda y riesgos priorizados

1. ~~🔴 Hash-chain del evolution ledger roto~~ → **REPARADO 2026-12-09 ~22:00 UTC**: rechain de 197 entradas (0 breaks) + fix raíz en `append_trace_at` (chain se relee de disco por append; `TRACE_CHAINS` eliminado). Original en `.pre-rechain-2026-12-09T2157Z`.
2. 🟠 45 propuestas en `proposed` (ninguna llega a debate — los debates LLM morían con 502 de providers). **Mitigado**: fallback cross-provider live en llm-sidecar; debate de prueba en curso. El gate humano ne→applied es by-design.
3. 🔴 Blockchain L1 vacía (height 0) — si es producto, falta ancla real.
4. 🟠 RAM 90%+ estructural — lean mode es parche, no solución.
5. ~~🟠 ~30 rutas dashboard sin gateo + role default 'owner'~~ → **REPARADO**: `ORG_VERTICAL_SEGMENTS` (23 verticales Tier-B solo orgs) + `INTERNAL_DASHBOARD_SEGMENTS` (swarm-trainer) en `account-type.ts`/`layout.tsx`; role default → least-privilege. `tsc` limpio.
6. ~~🟠 CodeGenerationAgent 83% fallos, DuoOrchestrator codegen-verify 90%~~ → **MITIGADO (no borrado)**: causa raíz = providers remotos 502 en cadena (todos los agentes pegaban al mismo gemini). Fix estructural: fallback cross-provider en llm-sidecar (`BYEBUT_LLM_REMOTE_FALLBACKS`/`BYEBUT_LLM_FALLBACK_MODELS`). Verificado en vivo: gemini caído → respondió groq automáticamente. Los 3 agentes quedan — su lógica es sana, el provider era el fallo.
7. 🟡 45 docs stale, 24 broken refs, 7 env vars faltantes.
8. 🟡 1.683 escalations/24h del auto-remediate (ruido por lean mode).
