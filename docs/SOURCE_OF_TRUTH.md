# BYEBUT — SOURCE OF TRUTH

**Stack y arquitectura real del proyecto.**

> **Regla de oro**: El código en disco manda sobre este documento. Si hay discrepancia, el código tiene la razón y este doc se actualiza.

---

## 🏗️ 1. Servicios y Puertos (Inventario Real)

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

---

## 💻 2. Frontend, Backend, DB y Auth

### Frontend
- **Next.js App Router** (`landing-next/`)
- Puerto prod (pm2 `byebut-landing`): `3100`; `next dev` usa `3000` por defecto.
- Maneja la landing multi-segmento y el panel de usuario con proxy a las rutas de Express y Supabase.

### Backend Principal
- **Express** (`server/`)
- Puerto default: `3102` (`server/index.ts` — `PORT` env, pm2 `byebut-api` usa `3102`).
- Responsable de la lógica de negocio principal, endpoints de API, control de dispositivos y pasarela de pagos.

### Base de Datos y Almacenamiento
- **Supabase** (PostgreSQL + Auth + Storage + Realtime).
- **Tabla principal**: `devices_unified` (las tablas antiguas como `devices` o `child_devices` están deprecadas y no deben usarse).
- **Storage Mode**: Es una preferencia del usuario (`local`, `cloud`, `hybrid`). Por defecto en el baseline operativo es `cloud`.

### Autenticación
- **Usuario (padres/administradores)**: Supabase Auth (`auth.users`) con JWT estándar.
- **Dispositivos (agentes Python/Rust)**: JWT firmado con `DEVICE_JWT_SECRET`. Se valida de forma estricta tanto en Express como en los canales de comunicación en tiempo real. Prohibido el uso de mocks o IDs hardcodeados (`user-123`).

---

## 🤖 3. Swarm y Subagentes

El sistema opera bajo una arquitectura de *swarm* coordinada por componentes especializados:

- **Rust Autonomous Sidecar** (`rust-autonomous-sidecar/`): Ejecuta operaciones en esquema *blue-green*. El slot activo actual se registra en `.local-runtime/subagent-active.json`.
- **Misiones**: Definidas y gestionadas en `.agents/missions/`.
- **Nervio**: Orquestador central en el puerto `8080`.
- **Oráculo**: Servicio de asistencia y consulta en el puerto `8092`.
- **Predicciones**: Módulo analítico y predictivo en el puerto `8087`.

---

## 🚀 4. Despliegue (Deploy)

- **Gestión de procesos**: PM2 configurado para entornos locales y servidores de producción bajo estrategia *blue-green*.
- **CI/CD**: Workflows de GitHub Actions integrados para validación, testing y despliegue continuo de los servicios del swarm.

---

## 🚫 5. Fuera de Scope Actual

- Módulos ESG avanzados (programados para fases posteriores a la consolidación del core).
- Funcionalidades experimentales no integradas en el inventario de servicios activos.