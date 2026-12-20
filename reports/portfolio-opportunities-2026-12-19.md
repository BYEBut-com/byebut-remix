# Portfolio Opportunities — Swarm × 9 carpetas (2026-12-19)

> Scoring contra `.harness/strategy/portfolio.json` (schema v2):
> objetivos revenue 30 / tracción 25 / funding ANII 25 / deuda técnica 20.
> `weighted_score = (rev×30 + trac×25 + anii×25 + debt×20) / 5` → 0-100.
> Ejes 0-5 con evidencia en disco. **La prioridad la decide este ranking
> (decisión del usuario)** — implementación queda para sesión posterior.
>
> Evidencia base: `docs/PORTFOLIO_SWARM_MAP.md`, `reports/repo-profile-*.json`,
> `reports/patent-forge/*/patent-report.json`, scans deterministas propios.

## Ranking

| # | Repo | Oportunidad | rev | trac | anii | debt | **score** | Esfuerzo | Evidencia |
|---|------|-------------|-----|------|------|------|-----------|----------|-----------|
| 1 | orbita | Performance pass: Lighthouse 40 → ≥70 (TBT 5.5s, LCP 3.9s) | 3 | 4 | 2 | 3 | **60** | M | tasacion-orbita §perf; live orbita.byebut.com |
| 2 | aurelia | Engine de slots propio → vertical casino ByeBut (RNG/evaluator/machines + tests ya existen) | 4 | 3 | 2 | 2 | **57** | M | src/engine/*, slotEngine.test.ts, docs/CASINO_SLOT_MECHANICS_AURELIA.md |
| 3 | superarita | Cerrar loop web↔sidecar: conectar frontend :8096 (hoy solo habla :3102 API) | 2 | 4 | 3 | 2 | **55** | S-M | byebutLive.ts → /api/v1/arita/status; rust-superarita-sidecar sano |
| 4 | abisalis | Verificar feedback loop E2E (:8087 up) + commitear 20 archivos de trabajo swarm | 1 | 2 | 4 | 3 | **48** | S | missions abisalis-* ejecutadas; 41 tests verdes 17/12 |
| 5 | opiticode | Extender s1Bridge read-only → write-capable (patrón forecastBridge) | 3 | 3 | 2 | 1 | **47** | M | server/services/s1Bridge.ts; BYEBUT_SIDECAR_URLS |
| 6 | kova | Suite de tests + CI (0 tests / 14k LOC / webhook Supabase productivo) | 1 | 2 | 1 | 5 | **41** | M | repo-profile-kova (tests:0), server.ts webhook |
| 7 | nomad | Completar applet: tests + resolver firebase-applet-config vestigial | 1 | 2 | 1 | 4 | **37** | S | 17 files/3k LOC/0 tests; firebase-applet-config.json |
| 8 | portfolio | Workspace hygiene gate: registry no valida git/toolchain; file_scope no cubre layouts ajenos | 1 | 1 | 1 | 4 | **32** | S | PORTFOLIO_SWARM_MAP §3.1-3.2; policy_lists.json strict |
| 9 | kova+nomad | Consolidar Gemini directo → mesh :8092 o API ByeBut (quota + observabilidad) | 1 | 2 | 1 | 2 | **33** | S | grep: solo GEMINI_API_KEY en ambos |

## Detalle por oportunidad

### 1. Órbita — performance pass (score 60)
Live en orbita.byebut.com. Lighthouse Perf 40, TBT 5.5s, LCP 3.9s
(`reports/tasacion-orbita-2026-12-16.md`). 525 code files / ~497k LOC /
33 tests / 66 TODOs / 111 `any`. Quick wins típicos: bundle splitting,
three.js lazy-load, WASM init path. **Mayor impacto revenue/traction del
portfolio** — es el único producto público con tráfico potencial.

### 2. Aurelia — slots engine → vertical casino (score 57)
`src/engine/` tiene evaluator + machines + rng + casinoStore deterministas
con test propio. ByeBut ya tiene vertical casino (`/games/casino` gateado,
`docs/CASINO_SLOT_MECHANICS_AURELIA.md` documenta la mecánica). Patent
semantic novelty 0.888 — el más alto de los repos nuevos. Encaje natural:
portar engine a ByeBut o exponer Aurelia como demo del vertical.

### 3. Superarita — cerrar loop :8096 (score 55)
Robotics suite con 7 tests + scene engine 3D + `byebutLive.ts` que ya
consume `/api/v1/arita/status` del API :3102. El sidecar Rust :8096
(Bevy humanoide) está sano pero el frontend web no lo consume — falta el
bridge frontend→:8096 (patrón `/api/superarita/*` rewrite ya existe en
landing-next para la página IDE). Novelty `src/` root = 0.787, máximo
del portfolio.

### 4. AbisaliS — feedback loop E2E + orden en disco (score 48)
Fases A-C del puente energía implementadas por swarm (forecastBridge +
endpoint feedback). :8087 prediction-sidecar está UP ahora — se puede
verificar el loop real end-to-end. Además 20 archivos sin commitear del
17/12 (trabajo swarm previo) — commitear para no perderlo.

### 5. OptiCode — write-capable bridge (score 47)
`s1Bridge.ts` ya hace read-only a :8084/:9084 con BYEBUT_SIDECAR_URLS.
Extensión natural: ejecutar pipelines de fix/experiments desde la UI de
auditoría CRO (los audits generan fix suggestions que hoy son manuales).
16 tests / 22% coverage — base sana.

### 6. Kova — tests + CI (score 41)
0 tests en ~14k LOC con webhook Supabase + anti-fraude QR — el mayor gap
de calidad del portfolio. Supabase service-role key en server.ts; SSRF
guard ya implementado (isSafeHttpsUrl). Tests vitest + workflow CI =
quick win de deuda.

### 7. Nomad — completar applet (score 37)
3k LOC completa en superficie pero 0 tests y `firebase-applet-config.json`
residual (README dice backend propio? — verificar si Firebase quedó
vestigial). Chica: una sesión de swarm la deja verde.

### 8. Portfolio — workspace hygiene gate (score 32)
Dos gaps de infra detectados esta sesión: (a) `WorkspaceRegistry` no
valida `.git`/toolchain antes de escribir — los 5 exports AI Studio no
tenían git; (b) `config/policy_lists.json` file_scope (strict) no cubre
`components/`, `app/`, `lib/`, `hooks/`, `server.ts` raíz → GapAnalyzer y
file-scoped checks dan `policy_denied` en kova/nomad/superarita. Fix:
mission de higiene por workspace + decidir si file_scope crece por
workspace o se declara por task.

### 9. Kova+Nomad — consolidar Gemini (score 33)
Ambos llaman Gemini directo con `GEMINI_API_KEY` propia — quota no
observada, sin fallback. Ruta análoga a OptiCode: motor local determinista
de fallback o proxy por :8092 (LLM mesh) para métricas centralizadas.

## Lo que NO se recomienda (evidencia honesta)

- **No registrar `byebut-multiverse-blockchain-split`**: mismo repo/remoto
  que el primario; escribir diverge historia. Tiene stash del 2026-09-23.
- **No abrir file_scope global** a `components/**`/`app/**`: el allowlist
  es del primario; mejor declarar por task (`write_paths`) como hace
  patent-sweep.
- **No correr builds/tests masivos ahora**: máquina al ~90% CPU/95% RAM;
  la verificación build-level de cada repo queda para la sesión de
  implementación (Fase 4), priorizada por este ranking.
