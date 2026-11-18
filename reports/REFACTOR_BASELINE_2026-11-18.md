# REFACTOR_BASELINE — 2026-11-18

> Auditoría fase 0 del plan de refactorización end-to-end. Todas las cifras
> medidas contra disco/runtime el 2026-11-18 (git `2b3628d6` + working tree).
> Regla: solo lo `verified` cuenta; los auto_patches DIANA se tratan como
> **candidatos**, no como hechos (ver falsos positivos abajo).

## 1. Sensores corridos

| Sensor | Resultado | Artefacto |
|---|---|---|
| `ground-truth:loop` (WiringAudit+EnvMesh+DocFreshness) | 3/3 ok | `reports/wiring-audit-2026-11-18.json`, `reports/envmesh-*.json`, `reports/doc-freshness-*.json` |
| `wiring:gate` | **FAIL** — `express_routes_uncalled` 1937→1943 (+6) | `reports/wiring-contract-latest.json` |
| `tsc --noEmit -p tsconfig.core.json` | **19 errores TS** | consola (type-check) |
| DIANA `DebtTrackerAgent` ×5 targets | completados | `reports/diana-debt-*-2026-11-18.json` |
| Runtime S6 | 8/8 servicios UP | `reports/VALUATION_LATEST.json` |
| Billing S8 | ARR $0 medido | ídem |

## 2. Deuda DIANA por target (verified, scans completos)

| Target | Items | Score | Crit | High | Med | Horas remediación | Categoría dominante (top-100) |
|---|---|---|---|---|---|---|---|
| `rust-sidecar` (monolito) | 1.489 | **37.5** | 0 | **1.391** | 9 | 436 | crash_risk 87, security 13 |
| `rust-shared-modules` | 390 | 19.1 | 3* | 0 | 385 | 106 | crash_risk 97* |
| `rust-prediction-sidecar` | 29 | 22.0 | 0 | 25 | 1 | 9.25 | crash_risk 25 |
| `server/` (Express) | 1.386 | 6.9 | 0 | 44 | 844 | 725.75 | maintainability 66, performance 26, security 2, arch 6 |
| `landing-next/src` | 458 | 7.1 | 0 | 12 | 388 | 237.5 | maintainability 74, performance 18, security 7 |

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

| Archivo | Errores | Patrón |
|---|---|---|
| `server/routes/organizationPeople.ts` | 7 | `string \| string[] \| undefined` → `string` |
| `server/routes/organizations.ts` | 6 | idem |
| `server/services/llmRepairLoop.ts` | 3 | `string \| undefined` → `string`, possibly undefined |
| `server/services/promptInterpreter.ts` | 2 | Object possibly undefined |
| `server/services/landingIntelligenceService.ts` | 1 | `AbVariantStat \| undefined` |

## 5. Métricas locales complementarias

- `.unwrap()` en `rust-*/src`: **1.813** · `.expect(`: 693
- TODO/FIXME/HACK/XXX (rs+ts): **1.369**
- `any`/`as any`/`: any` en `server/`: **18.790** (incluye `any[]`, `Promise<any>` — deuda tipado amplia)
- Non-null/`as any` en `landing-next/src`: 117
- Archivos de test: 224

## 6. Ranking de objetivos (impacto × riesgo × esfuerzo)

| # | Objetivo | Impacto | Riesgo | Esfuerzo | Wave sugerida |
|---|---|---|---|---|---|
| 1 | **Fix 19 errores TS** — type-check vuelve a verde | Alto (CI/dev loop roto) | Bajo | ~2-4h | W1 |
| 2 | **Poda 17 dead_file_candidates** + decisión baseline +6 rutas studio | Alto (wired_loc real) | Bajo-Medio | ~3h | W1 |
| 3 | **sync I/O en Express async** (26 items performance, top: `fs.existsSync`/`mkdirSync` en routes) | Alto (event loop) | Medio | ~4-6h | W2 |
| 4 | **Env vars: clasificar 267 missing** → `.env.example` + remover muertas | Medio-Alto | Bajo | ~3h | W2 |
| 5 | **rust-sidecar unwrap/robustez por módulos** (chat_interface 31 patches, host_functions, crypto) | Alto | Medio-Alto | oleadas | W3+ |
| 6 | **rust-prediction-sidecar crash_risk** (25 HIGH en ensemble_forecaster/fatigue/api) | Medio | Medio | ~1-2 días | W3 |
| 7 | **Clasificar 1.943 rutas Express uncalled** → proxy-válidas vs legacy vs rotas | Medio | Medio | oleadas | W4 |
| 8 | **Poda Rust orphans por prune_plan** (waves por directorio, solo `dead` real) | Medio | Medio-Alto | oleadas | W4+ |
| 9 | **landing-next maintainability** (74/100 top: tests, auth forms, API routes) | Medio | Bajo | oleadas | W5 |
| 10 | **Arquitectura**: stubs `Placeholder` en `rust-sidecar/modules/fusion/` vs engines reales en `rust-shared-modules/src/fusion/` | Medio | Medio | decisión+refactor | W5 |

## 7. Reglas de ejecución (heredadas del plan)

- Cada wave: cambio → verificación → commit atómico → `ground-truth:fast` + `wiring:gate`.
- Nunca podar por volumen: solo `dead` verificado del contrato o candidato revisado a mano.
- Auto_patches DIANA: aplicar selectivamente; los `can_auto_apply` de sync_io NO son seguros de auto-aplicar (requieren migración async real).
- Los 8 servicios deben quedar 8/8 UP tras cada wave.
- AGENTS.md: solo addendums fechados al cerrar fases.

*Generado como parte del plan de refactorización. Próximo: ejecutar W1.*