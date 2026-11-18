# REFACTOR_BASELINE — 2026-11-18

> Auditoría fase 0 del plan de refactorización end-to-end. Todas las cifras
> medidas contra disco/runtime el 2026-11-18 (git `2b3628d6` + working tree).
> Regla: solo lo `verified` cuenta; los auto_patches DIANA se tratan como
> **candidatos**, no como hechos (ver falsos positivos abajo).

## 1. Sensores corridos

| Sensor                                                 | Resultado                                           | Artefacto                                                                                        |
| ------------------------------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `ground-truth:loop` (WiringAudit+EnvMesh+DocFreshness) | 3/3 ok                                              | `reports/wiring-audit-2026-11-18.json`, `reports/envmesh-*.json`, `reports/doc-freshness-*.json` |
| `wiring:gate`                                          | **FAIL** — `express_routes_uncalled` 1937→1943 (+6) | `reports/wiring-contract-latest.json`                                                            |
| `tsc --noEmit -p tsconfig.core.json`                   | **19 errores TS**                                   | consola (type-check)                                                                             |
| DIANA `DebtTrackerAgent` ×5 targets                    | completados                                         | `reports/diana-debt-*-2026-11-18.json`                                                           |
| Runtime S6                                             | 8/8 servicios UP                                    | `reports/VALUATION_LATEST.json`                                                                  |
| Billing S8                                             | ARR $0 medido                                       | ídem                                                                                             |

## 2. Deuda DIANA por target (verified, scans completos)

| Target                    | Items | Score    | Crit | High      | Med | Horas remediación | Categoría dominante (top-100)                          |
| ------------------------- | ----- | -------- | ---- | --------- | --- | ----------------- | ------------------------------------------------------ |
| `rust-sidecar` (monolito) | 1.489 | **37.5** | 0    | **1.391** | 9   | 436               | crash_risk 87, security 13                             |
| `rust-shared-modules`     | 390   | 19.1     | 3*   | 0         | 385 | 106               | crash_risk 97*                                         |
| `rust-prediction-sidecar` | 29    | 22.0     | 0    | 25        | 1   | 9.25              | crash_risk 25                                          |
| `server/` (Express)       | 1.386 | 6.9      | 0    | 44        | 844 | 725.75            | maintainability 66, performance 26, security 2, arch 6 |
| `landing-next/src`        | 458   | 7.1      | 0    | 12        | 388 | 237.5             | maintainability 74, performance 18, security 7         |

\* **Falsos positivos detectados**: en `rust-shared-modules` los "CRITICAL crash_risk"
top son comentarios `// BUG:` dentro de strings de fixtures de test
(`diana/prioritizer.rs:236` es `line_content` de un caso de test, no código
real). En `rust-sidecar` el patrón se repite: la mayoría de los 1.391 HIGH son
`unwrap()`/`expect()` flaggeados como crash_risk — reales como deuda, pero no
"bugs" verificados. Tratar como deuda de robustez, no como vulnerabilidades.

## 3. Deuda de conexiones (wiring-contract, medido)

- `rust_orphans_total`: **7.307** (↓11 vs baseline) en 130 archivos
- `rust_dead_items_real`: 767 · `dead_island`: 40 · `undeclared`: 85 · `unreachable`: 642
- `express_routes`: 2.231 · **uncalled_by_frontend: 1.943**
- `env_vars_missing`: **267** (+265 default-only)
- `dead_file_candidates`: **17**
- **Causa del gate FAIL (+6)**: commit `2b3628d6` agregó 6 rutas nuevas de
  Studio generators (`/api/v1/studio/generators/{docker,cicd,logging}` +
  alias `/api/studio/...`) sin consumidor frontend aún. Son features reales,
  no deuda — decisión: cablear en UI o `--update` justificado del baseline.

## 4. Errores TypeScript (verified, `tsc`)

19 errores concentrados:

| Archivo                                         | Errores | Patrón                                               |
| ----------------------------------------------- | ------- | ---------------------------------------------------- |
| `server/routes/organizationPeople.ts`           | 7       | `string \| string[] \| undefined` → `string`         |
| `server/routes/organizations.ts`                | 6       | idem                                                 |
| `server/services/llmRepairLoop.ts`              | 3       | `string \| undefined` → `string`, possibly undefined |
| `server/services/promptInterpreter.ts`          | 2       | Object possibly undefined                            |
| `server/services/landingIntelligenceService.ts` | 1       | `AbVariantStat \| undefined`                         |

## 5. Métricas locales complementarias

- `.unwrap()` en `rust-*/src`: **1.813** · `.expect(`: 693
- TODO/FIXME/HACK/XXX (rs+ts): **1.369**
- `any`/`as any`/`: any` en `server/`: **18.790** (incluye `any[]`, `Promise<any>` — deuda tipado amplia)
- Non-null/`as any` en `landing-next/src`: 117
- Archivos de test: 224

## 6. Ranking de objetivos (impacto × riesgo × esfuerzo)

| #   | Objetivo                                                                                                                       | Impacto                 | Riesgo     | Esfuerzo          | Wave sugerida |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------- | ---------- | ----------------- | ------------- |
| 1   | **Fix 19 errores TS** — type-check vuelve a verde                                                                              | Alto (CI/dev loop roto) | Bajo       | ~2-4h             | W1            |
| 2   | **Poda 17 dead_file_candidates** + decisión baseline +6 rutas studio                                                           | Alto (wired_loc real)   | Bajo-Medio | ~3h               | W1            |
| 3   | **sync I/O en Express async** (26 items performance, top: `fs.existsSync`/`mkdirSync` en routes)                               | Alto (event loop)       | Medio      | ~4-6h             | W2            |
| 4   | **Env vars: clasificar 267 missing** → `.env.example` + remover muertas                                                        | Medio-Alto              | Bajo       | ~3h               | W2            |
| 5   | **rust-sidecar unwrap/robustez por módulos** (chat_interface 31 patches, host_functions, crypto)                               | Alto                    | Medio-Alto | oleadas           | W3+           |
| 6   | **rust-prediction-sidecar crash_risk** (25 HIGH en ensemble_forecaster/fatigue/api)                                            | Medio                   | Medio      | ~1-2 días         | W3            |
| 7   | **Clasificar 1.943 rutas Express uncalled** → proxy-válidas vs legacy vs rotas                                                 | Medio                   | Medio      | oleadas           | W4            |
| 8   | **Poda Rust orphans por prune_plan** (waves por directorio, solo `dead` real)                                                  | Medio                   | Medio-Alto | oleadas           | W4+           |
| 9   | **landing-next maintainability** (74/100 top: tests, auth forms, API routes)                                                   | Medio                   | Bajo       | oleadas           | W5            |
| 10  | **Arquitectura**: stubs `Placeholder` en `rust-sidecar/modules/fusion/` vs engines reales en `rust-shared-modules/src/fusion/` | Medio                   | Medio      | decisión+refactor | W5            |

## 7. Reglas de ejecución (heredadas del plan)

- Cada wave: cambio → verificación → commit atómico → `ground-truth:fast` + `wiring:gate`.
- Nunca podar por volumen: solo `dead` verificado del contrato o candidato revisado a mano.
- Auto_patches DIANA: aplicar selectivamente; los `can_auto_apply` de sync_io NO son seguros de auto-aplicar (requieren migración async real).
- Los 8 servicios deben quedar 8/8 UP tras cada wave.
- AGENTS.md: solo addendums fechados al cerrar fases.

_Generado como parte del plan de refactorización. Próximo: ejecutar W1._

---

## Addendum W4 — clasificación E2E (2026-11-18, post-waves 1-3)

### proxies "missing" del wiring audit — veredicto

| Sidecar                                             | Missing reportado                                                           | Veredicto                                                                                                                                                                                                                                                     |
| --------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| rust-sidecar :8080                                  | `/api/v1/ecosystem/fusion/result/:id`, `/impact/:id`, `/api/v1/esg-onchain` | **FALSE POSITIVES** — `esg-onchain` montado en `main.rs:2451`; los `${param}` son rutas parametrizadas que el audit no matchea                                                                                                                                |
| rust-sidecar-core :8091                             | `/api/v1/zkp/relay-auth`                                                    | **FALSE POSITIVE** — registrado vía `.configure(zkp_relay_auth::configure)` en `main.rs:570`; el audit no escanea rutas de `configure()`                                                                                                                      |
| rust-autonomous-sidecar :8084                       | 13 "missing"                                                                | La mayoría templates `${encodeURIComponent}` = FP. Literal `/api/v1/autonomous/engine/{diana,guardian,omni-test}/execute` sospechoso — engine es path-param, no literal; `/executor/run-all-roadmaps` y `/state` pendientes de verificar en próxima iteración |
| rust-prediction-sidecar :8087                       | `docker/cicd/logging/git-hook/studio`                                       | **Atribución incorrecta del audit** — los generators viven en rust-sidecar :8080 (`api/studio_generators.rs`, montado `main.rs:2777`), no en :8087. El proxy Express `studio.ts` apunta a `RUST_SIDECAR_URL_CLEAN` (:8080) correctamente                      |
| rust-media-sidecar :8083                            | `/api/v1/market/brief`, `/api/v1/predictions/ollama-inference`              | Pendiente verificar — posible FP por `configure()` o proxy real roto                                                                                                                                                                                          |
| rust-game-dev-sidecar :8090, dev-core-gateway :4040 | 0 proxied / 18+14 never_proxied                                             | Sidecars enteros sin proxy Express — ¿consumidores directos? documentar o exponer                                                                                                                                                                             |

### "uncalled_by_frontend" (1.943) — conclusión

NO es deuda borrable: la métrica solo ve strings estáticos en `landing-next/src`. Los 300 sampleeados son APIs de producto (me.ts 52, agent.ts 45, auth/webauthn/sso/kyc/age-verification/minor-protection/curfew) consumidas por otros clientes (app móvil, device-agent, webhooks) o URLs dinámicas invisibles al audit. **Acción correcta: ninguna poda masiva; solo `frontend_calls_missing_backend` (=0) es señal real y está sana.**

### Hallazgo estructural para próxima iteración

**DIANA scanner tiene falsos positivos sistemáticos en string literals**: flaggea `.unwrap()`, `unsafe {`, `TODO`, `panic!` dentro de strings de tests/fixtures (ej.: `diana/prioritizer.rs:236`, `scanner.rs:301` que se escanea a sí mismo). Commit `092ea473` arregló auto_patches pero NO el scanner. Fix propuesto: strip de string literals antes del scan o heurística de contexto — reduciría el ruido de ~85% en los reportes DIANA y haría el ranking confiable.

### Estado de waves

- W1 ✅ type-check verde + baseline
- W2 ✅ sync I/O async (6 archivos, 21 tests verdes)
- W3a ✅ dead stores + sleep bug (rust-sidecar lib 0 errores)
- W3b ✅ unwrap_panic prod → expect/map_or/matches (5 archivos api)
- W4 🔶 clasificación completa; poda de huérfanos Rust (7.307) requiere auditoría por waves con verificación manual — NO automatizable por volumen (falsos positivos probados)
- W5 ⏳ landing-next maintainability + decisión fusion stubs + deprecated biological module

---

## Addendum W5 — cierre de iteración (2026-11-18)

### Fix estructural: scanner DIANA (commit 95d1cb72)

`mask_non_code()` — mini-lexer que enmascara strings antes del matching.
Maneja comentarios por lenguaje, raw strings Rust, triple-quote Python,
char-vs-lifetime, template literals JS/TS. 6/6 tests del módulo verdes.
**Efecto**: elimina la clase de falsos positivos dominante (~85-96% del
ruido estimado). Los sidecars en ejecución usan el binario viejo — la
señal limpia llega con el próximo rebuild del workspace.

### Proxies rotos resueltos

| Ruta Express                                               | Antes                                                                           | Ahora                                                                                                                                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/v1/autonomous-rust/executor/*` + `/state` (4 rutas)  | proxy a rutas inexistentes en :8084 (engine en `_attic/`) → 404/circuit-breaker | 501 honestos con `error_code`, convención de `subagents.ts`                                                                                                       |
| `/api/v1/marketing/campaigns/generate` → MarketAgent brief | `/api/v1/market/brief` en :8087 nunca existió → siempre fallback                | `POST :8084/api/v1/subagents/execute` `agent_name=MarketAgent`, `task_type=market_analysis` — **verificado en vivo** (`success:true`, `market_analysis_markdown`) |

### Falsos positivos confirmados del wiring audit (segunda pasada)

- `/api/v1/predictions/ollama-inference` → existe :8087 vía `configure()` scope
- `/api/v1/media/generate-image` → existe :8083 scope `/api/v1/media`
- `/api/v1/zkp/relay-auth` → existe :8091 vía `configure()`
- Patrón: el audit no detecta rutas en `web::scope().configure()` — gap del scanner de rutas, no del producto.

### Verificación final

- `wiring:gate` OK (deuda estable, sin regresiones)
- `tsc --noEmit -p tsconfig.core.json` 0 errores
- `cargo test -p rust-shared-modules diana::scanner` 6/6
- Sidecars 8/8 UP durante toda la iteración

### Deuda restante priorizada (próxima iteración)

1. **Rebuild sidecars + re-correr DIANA** con scanner limpio → ranking real por primera vez
2. Poda de huérfanos Rust (7.307) por waves manuales con verificación
3. `rust-sidecar/modules/biological` deprecado (~83 warnings) — decidir migración a `rust-shared-modules`
4. `modules/fusion/` stubs `Placeholder` vs engines reales en `rust-shared-modules/src/fusion/`
5. Gap del wiring audit: detectar rutas en `.configure()` → re-auditar proxy_report
6. landing-next maintainability (458 items DIANA, score 7.1)

---

## Addendum W6 — delegación a agentes + scanner limpio (2026-11-18)

### Infraestructura

- `ServiceGuardianAgent.rebuild_sidecar` ejecutó kill→build→respawn de :8084 (aproval `ra-20261118T151230`); el rebuild de cargo falló por exe lockeado en Windows — el agente resolvió el ciclo completo. :8084 UP con binario nuevo (DIANA scanner fixeado).
- `audit-wiring.mjs` reescrito: scanner Actix scope-aware + `.configure()` cross-file + atribución path→puerto. **proxied_but_missing_in_rust: 30+ → 0 en los 7 sidecars.** Commit `e83a17f2`.

### DIANA limpio (DebtTrackerAgent ×27 targets, reports/diana-clean/)

| Target                           | items | HIGH | score |
| -------------------------------- | ----- | ---- | ----- |
| server                           | 1367  | 43   | 6.8   |
| rust-sidecar/src/modules         | 978   | 946  | 38.6  |
| landing-next                     | 464   | 12   | 7.0   |
| rust-shared-modules              | 376   | 0    | 19.0  |
| rust-sidecar/src/autonomous      | 73    | 71   | 38.7  |
| rust-sidecar/src/api             | 41    | 30   | 30.2  |
| rust-sidecar/src/websocket       | 41    | 40   | 38.9  |
| rust-sidecar/src/agent_interface | 39    | 39   | 39.7  |
| rust-prediction-sidecar          | 24    | 21   | 22.0  |
| resto rust-sidecar (17 dirs)     | ~100  | ~100 | ~39   |

**Lectura**: el ruido de strings desapareció — los HIGH restantes son reales (unsafe blocks en candle_mistral/deepseek_loader para safetensors mmap, unwrap() productivos, BUG comments). `modules/` concentra el 74% del HIGH de rust-sidecar. `modules/biological` (deprecado) solo aporta 13 items — NO es el driver; la deuda está en legacy modules sueltos.

### Hallazgos de conexión (verificados en vivo)

- `/api/v1/studio/{cicd,docker,logging,git-hook/*}` → rutas correctas `/api/v1/studio/*` en :8080 (WIP sin commitear del usuario).
- `/broadcast` → ws-server binario (:8085 según ps1), NO :8080 — broadcast.ts prefiere `RUST_WS_URL`; atribución :8080 era FP de tests.
- `/api/bicc/{tenant}` → string en JSON de respuesta, no proxy; :4040 devuelve 404 real (endpoint anunciado pero inexistente — issue de producto separado).
- MarketAgent brief → :8084 subagents/execute verificado `success:true`.

### Decisiones

- `modules/fusion/` stubs Placeholder: **YA eliminados 2026-11-13** — AGENTS.md desactualizado, corregido.
- `modules/biological` deprecado: migración a `meta_orchestrator::BiologicalRecoveryPlugin` pendiente (13 items, bajo impacto — NO urgente).
- WiringAuditAgent cross-validó métricas: idénticas al audit local (7307/1943/267/0).

### Pendiente próxima iteración

1. Poda de `modules/` legacy por waves (unsafe blocks + unwraps reales — 946 HIGH)
2. Commit del WIP studio_generators (archivos del usuario sin commitear)
3. `/api/bicc/*` endpoint anunciado pero inexistente en gateway — implementar o dejar de anunciar
4. ws-server :8085 fuera de SIDECARS del audit — agregar al perímetro
