# Nombres amigables del stack — alias para humanos

> Estado: **vigente 2026-12-21**. Tabla canónica de apodos memorables.
> **Los nombres técnicos NO cambian** (pm2, crates, endpoints, env vars) — esto es solo la capa que usa el humano para referirse a cada pieza.
> Regla del repo: si un apodo afirma algo que el componente no hace hoy, el apodo miente — la columna "hace realmente" manda.
>
> Agentes del swarm (los ~53 con figura mitológica): `docs/AGENT_ROLES.md` — no se duplican acá.

## Servicios pm2 (siempre vivos)

| Apodo | Nombre técnico | Puerto | Hace realmente |
|---|---|---|---|
| **Mostrador** | `byebut-api` (Express) | :3102 | Backend: todas las APIs `/api/v1/*`, auth, ingest a Supabase |
| **Vidriera** | `byebut-landing` (Next.js) | :3100 | Landing pública + dashboards `/dashboard/*` + `/ide` interno |
| **Enjambre** | `byebut-autonomous-sidecar` (+`-green` standby) | :8084/:9084 | Cerebro del swarm: ejecuta agentes, missions, goals, y hospeda al Power Monitor |
| **Oráculo** | `byebut-prediction-sidecar` | :8087 | Prediction Engine: calibración, battery RAG, fact-check, research |
| **Voz** | `byebut-llm-sidecar` | :8092 | Inferencia LLM (ByeBut Engine), billing, Fusion |
| **Cimiento** | `byebut-sidecar-l1` | :8080 | Monolito Blockchain L1 (~34.9k líneas, heritage) |
| **Núcleo** | `byebut-sidecar-core` | :8091 | 5 Superpoderos + DRP + ESG |
| **Estudio** | `byebut-media-sidecar` | :8083 | Neural Media Studio: generación imagen/video + postprocess |
| **Taller** | `byebut-game-dev-sidecar` | :8090 | Casino games, assets, plugins Godot/Unity |
| **Arita** | `byebut-superarita` | :8096 | Gemelo digital SuperARITA — headless, solo API (sin ventana desde 2026-12-21) |
| **Canal** | `byebut-ws-server` | :8085 | WebSockets |
| **Oído** | `byebut-stt-server` | :8095 | Speech-to-text (whisper tiny) |
| **Escriba** | `byebut-scribe` | :8790 | Transcripción/notas |
| **Portero** | `byebut-dev-gateway` | :4040 | Gateway dev — upstreams de sidecars |
| **Maestro** | `byebut-tech-lead-sidecar` | :8094 | Tech-lead: revisiones/calidad |
| **Granjero Sim** | `byebut-agro-sensor-sim` | — | Simulador: escribe lecturas agro realistas cada 300s |
| **Contador** | `byebut-analytics-engine` | — | Analytics/engine de métricas |
| **Paramédico** | `byebut-auto-remediate` | — | Auto-reparación: detecta caídos y actúa (escalations incluidas) |
| **Vigía de builds** | `byebut-sidecar-watch` | — | Watcher blue-green de sidecars |

## Schedulers (duermen entre ticks — `cron_restart`, es el diseño)

| Apodo | Nombre técnico | Cron | Hace realmente |
|---|---|---|---|
| **Inspector** | `capability-loop` | diario 06:00Z | Ledger+scan de capacidades del swarm; exit 1 si hay quarantine |
| **Cronista** | `swarm-digest` | cada hora :15 | Digest del estado del swarm (último tick falló por NERVIO GATE — fix deployado, falta verde) |
| **Debate** | `duo-loop` | diario 01:00 | Corridas duo proposer↔verifier |
| **Aplicador** | `improvement-auto-apply` | diario 02:04 | Aplica improvement proposals (último exit 1 — fix async deployado, falta tick verde) |
| **Medidor** | `cohesion-sweep` | semanal dom 04:00 | Sweep de cohesión del swarm |
| **Cosechador** | `knowledge-harvest` | diario 05:04 | Destila conocimiento a la battery RAG |
| **Bibliotecario** | `canonical-sync` + `canonical-rotate` | diario 23:00 / semanal | Sync/rotación del dataset canónico RAG |
| **Calibrador** | `prediction-calibration` | semanal dom 06:00 | Reporte de calibración del predictor |
| **Repositor** | `kaggle-token-refresh` | — | Refresh de tokens externos |

## Piezas clave de infraestructura

| Apodo | Qué es | Estado honesto hoy |
|---|---|---|
| **Vigía de energía** | Power Governor (`power.rs` + `powerGovernor.ts`/`powerWakePatch.ts`, `/api/v1/power/*`) | **Modo `monitor`: solo observa y loguea qué dormiría — NO duerme ni despierta nada.** La activación real (`mode=on`) está pendiente de plan (ver PENDIENTES). Historial: estuvo `on` y el churn sleep/wake lo bajó a monitor el 2026-12-12. |
| **Brújula** | ByeBut Compass (`/api/v1/compass/*`) | Dirección de sesión: estado, sweep, gaps, acciones |
| **Guardia de escritura** | Nervio (medulla + `nervio_hook.rs`) | Gate de write-intent por contrato; puede rechazar writes |
| **Escriba de sesión** | `session-proof.mjs` (hook Stop) | Bloquea cierre si hubo writes sin verify posterior |
| **Foto del sistema** | `npm run session:check` + `docs:gen`/`docs:verify` | Preflight + facts.json + verificación docs-vs-disco |
| **Plac madre** | `.harness/placa-madre/manifest.json` | Manifiesto de slots/rails + POST formal |
| **Batería RAG** | `.agents/training/canonical/` | Memoria canónica que heredan los agentes |

## Reglas de uso

1. En conversación con el humano, usar el **apodo** + nombre técnico la primera vez ("el Oráculo (`rust-prediction-sidecar`)").
2. Si un componente cambia de comportamiento real, actualizar su fila — el apodo no puede quedar mintiendo.
3. Apodos de agentes nuevos: los define el panteón (`pantheon.rs`), no este doc.
