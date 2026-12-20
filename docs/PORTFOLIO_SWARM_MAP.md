# PORTFOLIO_SWARM_MAP — las 9 carpetas como workspaces del enjambre

> Generado: 2026-12-19/20 (sesión Devin). Estado: mapa vivo — se actualiza
> cuando un workspace cambia de madurez o wiring.
> Datos: `reports/repo-profile-*.json` (RepoProfilerAgent), `reports/patent-forge/*/patent-report.json`
> (PatentForgeAgent offline), scans deterministas propios (tests/TODOs/fetches),
> `docs/STATE.md` (historial de integración).

## 1. Registry del swarm (fuente de verdad operativa)

`BYEBUT_WORKSPACE_ROOTS` en `ecosystem.config.cjs` + `scripts/setup/dev.mjs`
(+ snapshots `.local-runtime/pm2-eco/*/ecosystem.config.cjs` para blue-green).
Parseado una vez por proceso (`WorkspaceRegistry::shared()`, OnceLock) —
cambios de env requieren restart de `byebut-autonomous-sidecar` (:8084) y
`-green` (:9084). Verificado live 2026-12-20: **8 roots registrados**
`["abisalis","aurelia","byebut","kova","nomad","opiticode","orbita","superarita"]`
y `workspace:"kova"` resolvió `C:/Users/byebu/Downloads/kova-club` en
task real (RepoInspectorAgent, task_id `693dc48d`).

| workspace  | path                                                   | git  | rol en portfolio                     |
| ---------- | ------------------------------------------------------ | ---- | ------------------------------------ |
| `byebut`   | `Desktop/ByeBut Remix` (primario, CARGO_MANIFEST_DIR/..) | ✅ 405 dirty | plataforma madre: swarm Rust + landing + API |
| `abisalis` | `Desktop/AbisaliS`                                     | ✅ 20 dirty | simulador ingeniería oceánica/energética |
| `orbita`   | `Desktop/ssgrok-workspace`                             | ✅ limpio | Órbita — visualizador astronómico (live orbita.byebut.com) |
| `opiticode`| `Downloads/opiticode`                                  | ✅ baseline | OptiCode — auditoría CRO predictiva |
| `kova`     | `Downloads/kova-club`                                  | ✅ baseline | Kova Ecosystem — pasaportes QR/anti-fraude |
| `nomad`    | `Downloads/nomad-hacker-kit`                           | ✅ baseline | Nomad Hacker Kit — presupuestos nómadas (Next.js) |
| `aurelia`  | `Downloads/aurelia-xr-casino`                          | ✅ baseline | Aurelia XR Casino — slots 3D/XR vanilla TS+three |
| `superarita`| `Downloads/superarita`                                | ✅ baseline | SuperAita — gemelo digital 3D + robotics suite |
| — excluido | `byebut-multiverse-blockchain-split`                   | ✅ | clon del MISMO repo/remoto que `byebut` (branch feat/blockchain-crate-split + stash 2026-09-23) — NO registrar escribible |

**Baselines git**: los 5 repos de Downloads estaban sin control de versiones
(AI Studio exports). `git init` + commit `chore: baseline pre-swarm snapshot`
(el 2026-12-19) — sin remote, locales. `.gitignore` ya cubría node_modules/dist/.env.

## 2. Ficha por workspace

### abisalis — AbisaliS (energy/ocean engineering simulator)
- **Stack**: Vite + React 19 + Tailwind 4 + Three.js + Express + better-sqlite3 (WAL). Auth propia scrypt+HMAC cookie.
- **Madurez**: growing 50% · 74 files · ~24k LOC · 7 tests (9%) · 5 TODOs · 4 fetch calls.
- **Wiring swarm REAL**: `server/forecastBridge.ts` → `:8087` ensemble/predict
  (EnergySystems) + feedback-scalar (loop de aprendizaje Hedge). Missions
  `abisalis-forecast-bridge`/`abisalis-feedback-loop` ejecutadas por swarm
  (PatchAgent/WorkspaceWriterAgent/TestExecutionAgent) — suite vitest 41/41
  verde al 2026-12-17.
- **Originalidad (patent-forge)**: novelty_delta 0.996 / semantic 0.884 ·
  módulo top `src/data` mean novelty **0.588** (711u — modelos físicos
  EOS-80/Lamé/ASME, LCOE/LCOS, Monte Carlo determinístico Mulberry32).
- **Pendiente honesto**: 20 archivos sin commitear (trabajo swarm del 17/12);
  divergencia LCOE engine-vs-ensemble documentada (gap de modelo real, no bug).

### orbita — ssgrok-workspace (Órbita, live)
- **Stack**: TanStack Start/Router + React + Three.js + Rust/WASM (nervio,
  nervio-astro) + Neon/PGlite + Better Auth + Mercado Pago (webhook firmado).
- **Madurez**: la más grande del portfolio · 588 files · ~497k LOC · 33 tests ·
  66 TODOs · 368 fetch calls · 111 `any`.
- **Wiring**: producto independiente deployado (Netlify + orbita.byebut.com);
  auditado/tasado por el swarm (`reports/tasacion-orbita-2026-12-16.md`,
  Lighthouse Perf 40 / TBT 5.5s / LCP 3.9s medidos).
- **Originalidad**: patent-forge full + 8 focused scans · novelty_delta 0.995 /
  semantic 0.882 · `lib/multiplayer` mean novelty **0.881** (el módulo más
  original del portfolio junto a `src/` de superarita) · FTO low.
- **Pendiente**: oportunidades del cognitive mesh todas review-overdue desde
  2026-12-04/07.

### opiticode — OptiCode (CRO audit predictivo)
- **Stack**: Vite + React 19 + Tailwind 4 + Express 4 + Zod + Gemini
  (con fallback determinista local) + store JSON atómico.
- **Madurez**: growing 50% · 96 files · ~22k LOC · 16 tests (16%) · 0 TODOs ·
  50 `any` · sin lockfile bun+package-lock duplicados.
- **Wiring swarm REAL**: `server/services/s1Bridge.ts` → `:8084`/`:9084`
  read-only (`/api/agents/status`, telemetría swarm). Backend propio completo:
  auth scrypt+HMAC, workspace CRUD scoped, share links, rate limiting.
- **Originalidad**: novelty_delta 0.990 / semantic 0.869 · top
  `src/contexts` 0.716 (10u), `server/services` 0.510.
- **Pendiente**: `BYEBUT_SIDECAR_URLS` es solo lectura — extensión a
  write-capable es candidato natural (patrón forecastBridge).

### kova — kova-club (Kova Ecosystem: pasaportes/anti-fraude)
- **Stack**: Vite + React + Express + Supabase + QR (html5-qrcode, qrcode,
  jspdf, d3, recharts) — PWA-ish (manifest+service-worker).
- **Madurez**: scaffold 6% · 50 files · ~14k LOC · **0 tests** · 6 fetches.
- **Wiring**: NINGUNO con sidecars — solo `GEMINI_API_KEY` opcional.
  `server.ts` webhook Supabase→dispatch con SSRF guard (isSafeHttpsUrl).
- **Originalidad**: novelty_delta 0.997 / semantic 0.880 · components 0.410.
- **Pendiente**: cero tests = mayor gap de calidad del portfolio; sin CI;
  supabase keys por env sin documentar contrato.

### nomad — nomad-hacker-kit (presupuestos nómadas)
- **Stack**: Next.js (app router) + React + Tailwind + Monaco + recharts +
  jspdf/html2canvas + @google/genai.
- **Madurez**: scaffold 18% · 28 files · ~3k LOC · **0 tests** · 1 TODO.
- **Wiring**: ninguno — Gemini directo presumiblemente.
- **Originalidad**: novelty_delta 0.996 / semantic 0.874 · `app/nomad-kit`
  0.447 (47u).
- **Pendiente**: applet chico y completo en superficie; sin tests ni backend
  propio (firebase-applet-config.json presente → revisar si quedó Firebase).

### aurelia — aurelia-xr-casino (casino XR/3D)
- **Stack**: TypeScript vanilla + Vite + Three.js + XRBlocks + Rapier3D +
  @google/genai + openai + MediaPipe. SIN React — engine propio
  (`src/engine/`: evaluator, machines, rng, casinoStore, slotEngine.test).
- **Madurez**: scaffold 31% · 67 files · ~8k LOC · 1 test (slotEngine).
- **Wiring**: ninguno — deps Gemini/OpenAI directas.
- **Originalidad**: novelty_delta 0.998 / semantic 0.888 (la más alta del
  grupo Downloads) · `src/ui` 0.565, `src/three` 0.521, `src/engine` 0.439.
- **Pendiente**: engine de slots propio con RNG/evaluator — encaja con
  casino vertical de ByeBut (docs/CASINO_SLOT_MECHANICS_AURELIA.md existe);
  XRBlocks es framework externo (vendor lock-in a evaluar).

### superarita — superarita (gemelo digital + robotics)
- **Stack**: Vite + React + Tailwind + Three.js + Express + robotics suite
  (`src/robotics/`: actions, commands, harmonics, physics, suite, validation
  — todos con tests) + scene engine 3D.
- **Madurez**: scaffold 37% · 85 files · ~11k LOC · 7 tests (8%).
- **Wiring REAL**: `src/robotics/byebutLive.ts` → ByeBut API (`:3102`)
  `/api/v1/arita/status` + `/scoreboard` (sidecars/oracle metrics en UI).
  Sidecar propio `rust-superarita-sidecar` :8096 (Bevy 3D, workspace member
  del monorepo — NO confundir con este repo web).
- **Originalidad**: novelty_delta 0.995 / semantic 0.879 · **`src/` root
  mean novelty 0.787** — el módulo más original de TODO el portfolio.
- **Pendiente**: conectar el frontend web con su propio sidecar :8096
  (hoy solo habla con :3102 API); robotics suite es IP valiosa.

## 3. Hallazgos transversales

1. **Gap de versionado detectado y corregido**: el `WorkspaceRegistry` solo
   valida `is_dir()` — nada chequea `.git` ni toolchain antes de escribir.
   Los 5 exports de AI Studio estaban sin git. Ahora hay baseline; falta
   un check de higiene formal (hoy lo cubre este mapa + audit_plan genérico
   de repo_profile).
2. **`file_scope` de policy_lists.json no cubre layouts ajenos**: allowlist
   `src/**`, `server/**`, `rust-*/**`, `reports/**`, `scripts/**`, `docs/**`.
   `components/` (kova), `app/`+`lib/`+`hooks/` (nomad), `server.ts` raíz
   (superarita/kova/nomad) quedan DENIED en mode=strict → GapAnalyzerAgent
   y cualquier file-scope check falla en esos repos. Reads vía
   RepoInspectorAgent `paths:[...]` sí pasaron en kova (paths relativos
   concretos). Decisión: no abrir el file_scope global; los writers usarán
   `write_paths` declarados por task (patrón patent-sweep) y los análisis
   read-only seguirán por RepoInspector/paths explícitos.
3. **VC flow**: `POST :8080/api/vc/agents/issue` (ensure:true) →
   `x-agent-vc` = base64url del `verifiable_credential`. `BYEBUT_AGENT_VC`
   de .env está VENCIDO/insuficiente (403 en execute) — re-emitir por sesión
   o rotar el guardado.
4. **pm2 env trap**: `BYEBUT_WORKSPACE_ROOTS` vive en ecosystem.config.cjs
   PERO los procesos blue-green corren desde snapshots
   `.local-runtime/pm2-eco/*/ecosystem.config.cjs` — hay que actualizar
   AMBOS o el restart no toma el cambio (lección STATE.md confirmada).
5. **Health bajo carga**: session-check marcó :8084 down a 4s timeout pero
   /health responde 200 en ~2.4s con CPU 90%/RAM 95% — margen de timeout
   del checker vs máquina cargada, no caída real.
