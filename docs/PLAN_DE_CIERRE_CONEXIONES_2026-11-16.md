# Plan de Cierre de Conexiones End-to-End — ByeBut Remix

> **Fecha**: 2026-11-16 22:20 UYT  
> **Referencia**: `docs/MATRIZ_CONEXIONES_END2END_2026-11-16.md`  
> **Criterio de ejecución**: Disco > AGENTS.md > memoria. Ejecutar, no narrar.

---

## 1. Ítems Críticos (❌ Rotos o con Desconexión E2E)

### [C-01] docker-compose: Port Collision rust-sidecar-core (:8080 vs :8091)

- **Problema**: `docker-compose.yml` exponía `rust-sidecar-core` en `:8080` (el puerto canónico del monolito Blockchain L1 `byebut-sidecar`) y el backend apuntaba a `http://rust-sidecar-core:8080`.
- **Archivos a tocar**: `docker-compose.yml`
- **Estado**: ✅ **CORREGIDO**.
  - `RUST_SIDECAR_CORE_PORT: 8091`
  - Puerto mapeado `127.0.0.1:8091:8091`
  - Healthcheck apuntando a `:8091/ready`
  - Backend `RUST_SIDECAR_URL: http://rust-sidecar-core:8091`
- **Criterio de Done**: `docker compose config` sin colisiones de puerto 8080; core arranca en 8091.

---

### [C-02] WebSocket: Fragmentación y Clientes Desalineados

- **Problema**:
  - `server/services/websocketServer.ts` levanta WebSocket Server en `:8082` (FamilyChat).
  - Varios clientes en `landing-next` (`useSwarmAIReal.ts`, `video-streaming-client.ts`, `page.tsx`) intentaban conectar a `ws://localhost:8080/ws` o `ws://localhost:8080/swarm/stream` donde el sidecar Rust no tenía WebSocket general montado.
  - `useRealTimeUpdates.ts` apuntaba a `ws://localhost:3102`.
- **Archivos a tocar**:
  - `landing-next/src/hooks/useSwarmAIReal.ts`
  - `landing-next/src/lib/video-streaming-client.ts`
  - `server/routes/broadcast.ts`
- **Acción & Criterio de Done**:
  - Estandarizar fallback en hooks de frontend: `process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8082'`.
  - En `useSwarmAIReal.ts`: no asumir `/swarm/stream` si no existe handshake; fallback a polling o endpoint SSE `/api/v1/subagents/tasks/:id/stream`.
  - Documentar honestamente el estado del WebSocket: server operativo en `:8082` para FamilyChat y updates de dashboard.

---

### [C-03] Next.js Proxy Split-Brain para UDLP y Presentation Agent

- **Problema**: `rust-sidecar` (:8080) tiene los routers de UDLP (`/api/v1/udlp/*`) y Presentation Agent (`/api/v1/presentation/*`) compilados y configurados, pero `landing-next/next.config.mjs` no tenía rewrites directos, por lo que las peticiones caían al catch-all de Express `:3002`, donde devolvían 404.
- **Archivos a tocar**: `landing-next/next.config.mjs`
- **Estado**: ✅ **CORREGIDO**.
  - Añadidos rewrites `/api/v1/udlp/:path*` y `/api/v1/presentation/:path*` hacia `rustSidecarUrl` (:8080).
- **Criterio de Done**: Solicitudes a `/api/v1/udlp/*` y `/api/v1/presentation/*` alcanzan `:8080` directamente.

---

### [C-04] Express `autonomous-rust.ts` Proxy Paths Desalineados

- **Problema**: `server/routes/autonomous-rust.ts` proxeaba a rutas raíz de :8084 (`/list`, `/execute`, `/task`, `/route`, `/agents/...`) que no existían en el Actix server de `rust-autonomous-sidecar` (que expone `/api/v1/autonomous/*` y `/api/v1/subagents/*`).
- **Archivos a tocar**: `server/routes/autonomous-rust.ts`
- **Estado**: ✅ **CORREGIDO**.
  - `/list` -> `/api/v1/autonomous/agents`
  - `/execute` -> `/api/v1/autonomous/execute`
  - `/task` -> `/api/v1/autonomous/tasks`
  - `/route` -> `/api/v1/autonomous/execute`
  - `/agents/debt-tracker/analyze` -> `/api/v1/autonomous/engine/diana/execute`
  - `/agents/security/audit` -> `/api/v1/autonomous/engine/guardian/execute`
  - `/agents/test/execute` -> `/api/v1/autonomous/engine/omni-test/execute`
  - `/agents/auto-repair/fix` -> `/api/v1/autonomous/execute` (con `{ agent_name: 'auto-repair' }`)
  - `/agents/planning/generate-plan` -> `/api/v1/autonomous/execute` (con `{ agent_name: 'planning' }`)
- **Criterio de Done**: `GET /api/v1/autonomous-rust/list` y `POST /execute` devuelven 200/202 en lugar de 404 de Actix.

---

### [C-05] Env Vars Huérfanas con Colisiones de Puerto en `.env`

- **Problema**:
  - `RUST_BIOLOGICAL_SIDECAR_URL=http://localhost:8082` (colisiona con `WS_PORT: 8082`)
  - `RUST_ENERGY_SIDECAR_URL=http://localhost:8083` (colisiona con `RUST_MEDIA_SIDECAR_URL: 8083`)
  - `RUST_BLOCKCHAIN_SIDECAR_URL=http://localhost:8086` (blockchain corre en monolito :8080)
  - `RUST_KNOWLEDGE_SIDECAR_URL=http://localhost:8087` (colisiona con `RUST_PREDICTION_SIDECAR_URL: 8087`)
- **Archivos a tocar**: `.env`
- **Acción & Criterio de Done**:
  - Documentar en `.env` que los módulos biológico y de conocimiento viven en `:8087` (prediction-sidecar), energía en `:8091` (sidecar-core), y blockchain L1 en `:8080` (monolito). Comentar o apuntar a las URLs canónicas consolidadas para evitar colisiones.

---

### [C-06] Clarificación de Crates CLI vs Sidecars Servidores

- **Problema**: Duda sobre si `rust-device-agent`, `rust-intelligent-cache`, `rust-patent-forge` debían estar en `start-all-sidecars.ps1`.
- **Evidencia en disco**:
  - `rust-device-agent`: Binario CLI cliente `byebut-agent` para endpoints Windows (control parental). No es un servidor HTTP.
  - `rust-intelligent-cache`: Binario CLI `bicc` para CI/CD pipelines. No es un servidor HTTP.
  - `rust-patent-forge`: Binario CLI `patent-forge` para análisis de AST y generación de patentes. No es un servidor HTTP.
- **Estado**: ✅ **AUDITADO & DOCUMENTADO**. No requieren health endpoints ni estar en `start-all-sidecars.ps1`.

---

## 2. Ítems de Advertencia (⚠️ Cableados sin Verificar / Parciales)

| Ítem     | Descripción                           | Acción Requerida                                                          | Criterio de Verificación                                                |
| -------- | ------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **W-01** | **Studio Generator → Ollama**         | Probar generación básica con timeout honesto                              | `POST /api/v1/studio/interpret` responde JSON blueprint                 |
| **W-02** | **Studio Generator → Battery :8087**  | Verificar que `recordBattery` envía payload con `X-Sidecar-Key`           | Battery stats en `:8087` incrementa en 1                                |
| **W-03** | **Event Bus Redis Streams**           | Verificar publicación y consumo en `byebut:agent_events`                  | `GET /api/v1/subagents/events` muestra eventos registrados              |
| **W-04** | **ObservabilityAgent → Alertmanager** | Verificar fail-open si Alertmanager :9093 no está activo                  | Ejecutar `observability_agent` y confirmar `reachable:false` controlado |
| **W-05** | **Factcheck Billing MP**              | Verificar que `GET /billing/plans` devuelve planes y checkout exige token | 200 en planes, 503 controlado sin `BYEBUT_MP_ACCESS_TOKEN`              |

---

## 3. Plan de Verificación y Smoke Tests (Fase 3)

1. **Sidecars compilación y checks**:
   - `cargo check --manifest-path rust-sidecar-core/Cargo.toml` = 0 errores
   - `cargo check --manifest-path rust-prediction-sidecar/Cargo.toml` = 0 errores
   - `cargo check --manifest-path rust-autonomous-sidecar/Cargo.toml` = 0 errores
   - `cargo check --manifest-path rust-media-sidecar/Cargo.toml` = 0 errores
2. **TypeScript typecheck**:
   - `npm run type-check:core`
3. **Wiring Audit post-fix**:
   - `node scripts/wiring-audit/audit-wiring.mjs`
4. **Resumen y Cierre**.
