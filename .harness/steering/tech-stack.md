Última verificación contra manifests
Regla de oro: AGENTS.md manda sobre este archivo si hay conflicto.

<!-- GENERATED:services -->
| Servicio pm2 | Puerto |
|---|---|
| `byebut-landing` | 3100 |
| `byebut-api` | 3102 |
| `byebut-prediction-sidecar` | — |
| `byebut-media-sidecar` | 8083 |
| `byebut-autonomous-sidecar` | — |
| `byebut-ws-server` | 8085 |
| `byebut-llm-sidecar` | 8092 |
| `byebut-sidecar-core` | 8091 |
| `byebut-game-dev-sidecar` | 8090 |
| `byebut-dev-gateway` | 4040 |
| `byebut-analytics-engine` | 8093 |
| `byebut-tech-lead` | 8094 |
| `byebut-superarita` | 8096 |
| `byebut-scribe` | 8790 |
| `byebut-agro-sensor-sim` | — |
| `improvement-auto-apply` | — |
| `debt-triage` | — |
| `duo-loop` | — |
| `debate-dispatch` | — |
| `debate-gen` | — |
| `swarm-digest` | — |
| `swarm-bench` | — |
| `cohesion-sweep` | — |
| `kaggle-token-refresh` | — |
| `knowledge-harvest` | — |
| `prediction-calibration` | — |
| `datosuruguay-warmer` | — |
| `capability-loop` | — |
| `byebut-improvement-loop` | — |
| `canonical-sync` | — |
| `canonical-rotate` | — |
| `byebut-etl-swarm` | — |
| `byebut-env-signals` | — |
| `byebut-deploy` | 4041 |
| `byebut-cloudflared` | — |
<!-- /GENERATED:services -->

## Frontend: Next.js 16 (`landing-next/`)
El frontend principal corre sobre **Next.js 16**, utilizando App Router, Tailwind CSS v4, y componentes interactivos integrados con el backend de Express y el swarm de agentes. Se encarga de la interfaz multi-segmento (Familia, Empresa, Escuela) y el panel de control en tiempo real.

## Backend: Express (`server/`)
Servidor API REST/WebSocket desarrollado en **Node.js con TypeScript y Express** (puerto por defecto `:3102`).
Endpoints principales verificados en `server/README.md`:
- Autenticación y gestión de sesiones mediante Supabase Auth (JWT).
- CRUD de usuarios y dispositivos respaldado por PostgreSQL.
- Proxy Rust Bridge (con Circuit Breaker y backoff exponencial) hacia los sidecars de Rust.
- Gestión de almacenamiento (Cloudflare R2 / S3 compatible).
- Integración con pasarela de pagos (Mercado Pago).
- Sistema de notificaciones, auditoría GDPR y multi-tenancy para organizaciones.

## Sidecars de Rust
Arquitectura basada en microservicios en **Rust** orientada a tareas de alto rendimiento, análisis predictivo, autonomía de agentes y procesamiento multimedia. Cada servicio vive en su propio directorio `rust-*/` y se supervisa con pm2 (nombres y puertos reales en la tabla GENERATED de arriba):
- **`rust-llm-sidecar`**: `:8092` — Inferencia LLM (route_table + UCB1, providers remotos). Doc canónico: `docs/LLM_ROUTING.md`.
- **`rust-prediction-sidecar`**: `:8087` — Predicciones, calibración y oracle de scoring.
- **`rust-autonomous-sidecar`**: `:8084` standby / `:9084` activo — swarm de subagentes, missions, Nervio gates. Blue-green (slot en `.local-runtime/subagent-active.json`).
- **`rust-sidecar-l1` / `rust-sidecar-core`**: `:8080` / `:8091` — núcleo L1 y core del sidecar original (Nervio médula recibe write-intents en `:8080`).
- **`rust-media-sidecar`**: `:8083` — Generación y procesamiento de imagen, video y audio.
- **`rust-game-dev-sidecar`**: `:8090` — Activos, casinos y plugins Godot/Unity.
- **`rust-tech-lead-sidecar`**: `:8094` — Orquestación técnica y supervisión de calidad del swarm.
- Además en disco: `rust-analytics-engine`, `rust-dev-core-gateway`, `rust-device-agent`, `rust-intelligent-cache`, `rust-math-engine`, `rust-patent-forge`, `rust-shared-modules`, `rust-sim-engine`.

## Supabase / PostgreSQL + Redis
- **PostgreSQL (Supabase)**: Base de datos relacional principal para persistencia de usuarios, perfiles, organizaciones, sesiones y configuración de dispositivos (puerto estándar `:5432`).
- **Redis**: Utilizado opcionalmente para caché de alta velocidad, gestión de colas de tareas y limitación de tasa (*rate limiting*).

## Device Agent (Python)
Agente ligero desarrollado en **Python** instalado en los dispositivos monitoreados (smartphones, PCs, Smart TVs bajo BEDS-2026), encargado de la recolección de telemetría local, aplicación de políticas de uso y reporte cifrado al backend.

## Testing, CI/CD y Comandos de package.json
Comandos canónicos definidos en `package.json` (verificar con `node -e "console.log(Object.keys(require('./package.json').scripts))"` si hay drift):
- `npm run dev`: landing-next dev server.
- `npm run dev:server` / `npm run dev:all`: Express con tsx watch / stack local completo.
- `npm run build`: build de landing-next (Next.js, no Vite).
- `npm run type-check`: `tsc --noEmit -p tsconfig.core.json`.
- `npm run test` / `test:unit`: Vitest run.
- `npm run test:e2e`: Playwright.
- `npm run docs:verify` / `docs:gen`: verificación y regeneración de docs vivos.
- `npm run keep:honest`: auditoría wiring/freshness/claims.

## Variables de Entorno Críticas
Toda la configuración de secretos y credenciales debe estructurarse y validarse tomando como referencia estricta el archivo `.env.example`. Variables clave obligatorias:
- `PORT` (Puerto del backend, por defecto `3102`)
- `DATABASE_URL` (Conexión a PostgreSQL / Supabase)
- `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (Autenticación y base de datos)
- `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY` (Almacenamiento Cloudflare R2)
- `MERCADOPAGO_ACCESS_TOKEN` (Pasarela de pagos)
- URLs y tokens de comunicación interna con los sidecars de Rust (nombres reales en `.env.example`).