# ByeBut Backend — Plataforma Multi-Segmento (Node.js/Express)

> **Puertos**: los ejemplos de este doc usan los defaults dev (`:3100` frontend / `:3102` backend — `PORT || 3102` en `index.ts`). El runtime pm2 canónico corre `:3100` / `:3102` — estado vigente en `docs/STATE.md` §"Sidecars y puertos".

## Backend API multi-segmento: Familia | Empresa | Escuela

---

## Table of Contents

- [Overview](#overview)
- [Rust Bridge & Sidecar Architecture](#rust-bridge--sidecar-architecture)
- [Quick Start](#quick-start)
- [API Endpoints](#api-endpoints)

---

## Overview

### Segmentos Atendidos

| Segmento    | Prioridad | Casos de Uso                                              |
| ----------- | --------- | --------------------------------------------------------- |
| **Familia** | PRIMARY   | Control parental, bienestar infantil, límites de uso      |
| **Empresa** | SECONDARY | Productividad, wellbeing laboral, gestión de dispositivos |
| **Escuela** | TERTIARY  | Entornos educativos seguros, monitoreo pedagógico         |

> **Nota**: El módulo ESG (carbon tracking, reportes GRI/SASB/TCFD) es un diferenciador opcional. No forma parte del MVP. Roadmap: Q4 2026.

This is a production-ready Node.js/Express backend that:

1. **Proxies heavy computations** to Rust sidecar (CO₂, curfew, sentiment)
2. **Manages authentication** via Supabase Auth (JWT + session management)
3. **Handles user/device CRUD** with PostgreSQL (Supabase)
4. **Coordinates blind relay sessions** (proxies to Rust)
5. **Cloudflare R2 Storage** (S3-compatible file storage: avatars, images, attachments)
6. **Mercado Pago integration** (payments, subscriptions, webhooks)
7. **Notification system** (email via SendGrid/AWS SES)
8. **Rate limiting & security** (Helmet, CORS, rate limiters)
9. **Audit logging** (GDPR compliance)
10. **Organization management** (multi-tenant support)

**Architecture:**

```
Frontend (Next.js, port 3100)
    ↓
Backend (Express, port 3102) ← YOU ARE HERE
    ├─ RustBridge (Circuit Breaker + Retry)
    │  ├─ Prediction Sidecar (8087)
    │  ├─ Autonomous Sidecar (8084)
    │  ├─ Media Sidecar (8083)
    │  ├─ Core Gateway (8080)
    │  └─ Dev Gateway (4040)
    ↓
PostgreSQL (port 5432) ← Data storage
```

---

## Rust Bridge & Sidecar Architecture

The **Rust Bridge** is a TypeScript/Express proxy layer that safely integrates Rust sidecars with resilience patterns.

### Why Rust Sidecars?

Rust handles compute-intensive tasks:

- **CO₂ calculations** with dynamic device profiles
- **Sentiment analysis** for child safety
- **Prediction engines** for autonomous agents
- **Media generation** (images, videos, audio)

### Key Features

| Feature                   | Benefit                                                        |
| ------------------------- | -------------------------------------------------------------- |
| **Circuit Breaker**       | Fail gracefully if sidecar is down (CLOSED → OPEN → HALF_OPEN) |
| **Exponential Backoff**   | Retry with increasing delays + jitter to avoid thundering herd |
| **Comprehensive Logging** | Every call logged with latency, status, retries                |
| **Prometheus Metrics**    | Monitor `rust_bridge_*` metrics at `/api/metrics`              |
| **Timeout Protection**    | Default 30s, configurable per endpoint                         |

### Sidecar Services

| Service        | Port | Purpose                                        | Timeout |
| -------------- | ---- | ---------------------------------------------- | ------- |
| **Prediction** | 8087 | Code analysis, risk assessment, ML predictions | 500ms   |
| **Autonomous** | 8084 | Autonomous agent execution, dataset reload     | 30s     |
| **Media**      | 8083 | Image/video/audio generation                   | 120s    |
| **Core**       | 8080 | Health checks, system status                   | 10s     |
| **Dev**        | 4040 | Admin/debug endpoints                          | 30s     |

### Circuit Breaker States

```
CLOSED (✅ Normal)  →  (5 failures)  →  OPEN (🚫 Blocked)
                                          ↓ (60s timeout)
                                          HALF_OPEN (🧪 Testing)
                                          ↓ (2 successes)  ↓ (failures)
                                          CLOSED ✅      OPEN 🚫
```

### Usage Example

```typescript
import { rustBridge } from './services/rustBridge.js';

try {
  const result = await rustBridge.analyze(code, modulePath, featureType);
  res.json(result);
} catch (error) {
  if (error instanceof CircuitBreakerOpenError) {
    // Sidecar is down — show degraded UI
    res.status(503).json({ error: 'Service unavailable' });
  } else if (error instanceof SidecarUnavailableError) {
    // Sidecar timeout after retries
    res.status(504).json({ error: 'Request timeout' });
  }
}
```

### Monitoring

**Live Metrics**:

```bash
# Check Rust Bridge health
curl http://localhost:3102/api/metrics | grep rust_bridge
```

**Expected Output**:

```json
{
  "rust_bridge_requests_total": 12345,
  "rust_bridge_success_rate": 0.987,
  "rust_bridge_latency_p95_ms": 87,
  "rust_bridge_circuit_breaker_state": "CLOSED"
}
```

**Troubleshooting**:

- Circuit OPEN? Restart the affected sidecar
- Timeouts? Check CPU/memory usage
- Metrics missing? Verify `/metrics` endpoint is live

### Detailed Documentation

See [`docs/MANUALES/ARQUITECTURA.md`](../docs/MANUALES/ARQUITECTURA.md) for the sidecar/swarm architecture and `server/routes/subagents.ts` for the proxy contract:

- Complete endpoint mapping
- Latency SLOs (local vs production)
- Retry logic (exponential backoff + jitter)
- Integration patterns with autonomous agent
- Troubleshooting guide

---

---

## Quick Start

### Prerequisites

- Node.js 18+
- Rust sidecar running on port 8080
- PostgreSQL (optional, for auth)

### Installation

```bash
# From project root
npm install

# Copy environment file
cp server/.env.example server/.env
```

# Edit server/.env with your configuration

````

### Run Development Server

```bash
# Backend only
npm run dev:server

# Backend + Frontend + Rust (all 3)
npm run dev:all  # (requires concurrently)
````

Server starts on `http://localhost:3102`

---

## API Endpoints

### Landing homepage data flow

The canonical public routes used by the home page are versioned under `/api/v1`:

| Method and path | Access | Contract |
|---|---|---|
| `GET /api/v1/landing/content?segment=*&locale=es` | Public; optional session cookie | Returns live sections only, with segment-specific fields overriding the global `*` fallback. |
| `POST /api/v1/landing/intelligence/track` | Public | Accepts a session UUID, section, action and optional duration/metadata. Invalid input returns `400`; persistence failures return `500`. |

`LandingPageClient` reads the `faq` section from the content endpoint and passes it to both `LandingFAQ` and `FAQSchema`. Both use the same validated FAQ entries and the same local fallback. Navigation events include a per-tab session UUID and interaction metadata; the home client does not send `userId`. The UUID is pseudonymous, not a guarantee of anonymity.

The router also exposes other landing-intelligence operations: public recommendations and A/B assignment/conversion, plus admin-only metrics and results. The route-level authentication is defined in `server/routes/landingIntelligence.ts`; the content store's admin mutations are guarded in `server/routes/landingContent.ts`.

The complete route census is [`docs/API_SURFACE.md`](../docs/API_SURFACE.md). The selected OpenAPI contracts are sourced from `server/openapi.ts` and exported to [`docs/api/openapi.json`](../docs/api/openapi.json). Swagger/OpenAPI serving routes are admin-gated.

### IP Trust Layer (notice & takedown)

Mounted at `/api/v1/ip-trust` (`server/routes/ipTrust.ts`). Spec: [`docs/IP_TRUST_LAYER.md`](../docs/IP_TRUST_LAYER.md).

| Method and path | Access | Contract |
|---|---|---|
| `POST /reports` | Public, rate-limited (5/10min/IP) + honeypot | Creates an IP infringement report; requires `good_faith_attestation: true`. Returns `tracking_token` once. |
| `GET /reports/:id?token=` | Public + token | Report status for the reporter. |
| `POST /reports/:id/withdraw` | Public + token | Reporter withdraws before decision. |
| `POST /reports/:id/counter` | Public, rate-limited | Counter-notice from the accused party (email must match `accused.email`); optional ZKP proof verified against core sidecar. |
| `GET /score/:actorHash` | Public | Transparent trust score (sha256 of accused email). |
| `GET /admin/reports`, `GET /admin/reports/:id`, `GET /admin/reports/:id/evidence` | Admin | List, detail and hash-chained evidence pack. |
| `POST /admin/reports/:id/triage` | Admin | `{deep:true}` adds `duo_facts` debate; auto-triage runs 3 swarm lenses in parallel with a daily cap. |
| `POST /admin/reports/:id/decision` | Admin | `taken_down`/`dismissed`/`countered_upheld`; confirmed infringement adds a strike and anchors the verdict on L1 (best-effort). |
| `GET /admin/anchor/:hash` | Admin | Verifies an L1 attestation. |

### Env Signals (señales externas → env_beliefs)

Mounted at `/api/v1/env-signals` (`server/routes/envSignals.ts` + `server/services/envSignals.ts`). Spec: [`docs/MIND_MODEL.md`](../docs/MIND_MODEL.md) §4.3 · catálogo: [`docs/EXTERNAL_SIGNALS_SOURCES.md`](../docs/EXTERNAL_SIGNALS_SOURCES.md) (109 fuentes, registro `.harness/external-sources.json` regenerable con `npm run signals:registry`).

| Method and path | Access | Contract |
|---|---|---|
| `GET /sources` | Public | Source registry + due flags (cadence per tier). |
| `GET /beliefs[?domain=&limit=]` | Public | Verified `env_beliefs` rows (provenance: `source_urls`, `snapshot_ids`, `tier_min`, `falsifier`). |
| `POST /run` | Admin | `{limit?, extract?, sourceIds?}` — fetches due sources into `external_signal_snapshots` (sha256 evidence); `extract:true` runs LLM extraction (:8092 `/api/chat`) → validated upsert into `env_beliefs`. Daily cap `ENV_SIGNALS_EXTRACT_CAP` (default 20). |
| `GET /snapshots/:sourceId` | Admin | Recent fetch snapshots for a source (evidence trail). |

Anti-hallucination rules enforced server-side: beliefs only persist with non-empty `source_urls` restricted to actually-fetched URLs, mandatory `falsifier`, confidence clamped 0..1, and every belief links `snapshot_ids` (hashed body evidence).

### Internal App Generator workflow

`POST /api/v1/generator/create-app` accepts the existing template fields and an optional
`project_brief` with `industry`, `market`, `business_model`, `requirements`, `user_stories`,
`acceptance_criteria`, `architecture_notes`, `ux_notes`, `integrations`, `compliance_targets`,
and `launch_goals`. List fields are arrays of strings. The IDE submits this brief and capability
IDs in `features`; a capability is generated only when a built-in emitter exists.

When a brief is supplied, the generated ZIP includes `PROJECT_PLAN.md`, and the response includes
`workflow_report` with all 15 stages and their actual status. The generator targets its existing
Next.js 14/React 18, Express, PostgreSQL, REST and Rust-stub template; it does not select arbitrary
stacks. PostgreSQL schema migrations and authenticated, per-owner CRUD routes are generated, but migrations
must be applied explicitly. JWT middleware verifies HS256 tokens, but token issuance, role-based
authorization and identity-provider configuration remain the app owner's responsibility.

The report distinguishes generated files from unrun verification and unavailable work. It does not
claim that the SubagentOrchestrator, 43-agent swarm or CohesionBridge ran, or that deployment,
penetration testing, compliance certification, observability tracing, analytics or A/B testing were
performed.

### Health Check

```bash
GET /api/health

Response:
{
  "status": "healthy",
  "timestamp": "2026-07-22T14:30:00Z",
  "services": {
    "node": {
      "status": "up",
      "version": "v18.0.0",
      "uptime": 123.45
    },
    "rust": {
      "status": "ok",
      "service": "byebut-sidecar",
      "version": "0.1.0"
    }
  }
}
```

### Adaptive Video Rendering

The adaptive video proxy renders an MP4 synchronously through the Rust media sidecar:

```text
POST /api/v1/media/adaptive/generate
GET  /api/v1/media/adaptive/jobs
GET  /api/v1/media/adaptive/health
```

`POST /generate` accepts `prompt` (1–2000 characters), optional `duration_seconds` (1–15, default 3), and optional `confidence_score` (finite 0–1). The score is a caller-provided value, not a result from the Prediction Engine. It selects a renderer profile: draft (854×480, 8 fps), standard (1280×720, 15 fps), or cinematic (1920×1080, 24 fps). The response contains the completed MP4 as a base64 data URI and actual render metadata; rendering errors return an explicit error response.

`GET /jobs` lists up to 50 recent job summaries without prompts or video payloads. The history is process-local and is cleared when the media sidecar restarts.

### ZKP proof verifier and carbon listing demo

```text
POST /api/v1/zkp/verify
GET  /api/v1/zkp/health
POST /api/v1/carbon-marketplace/list
GET  /api/v1/carbon-marketplace/listings
GET  /api/v1/carbon-marketplace/stats
POST /api/v1/carbon-marketplace/buy
```

The ZKP dashboard creates a Schnorr/Ristretto255 proof locally in the browser; the server only verifies the proof equation. It proves knowledge of an ephemeral, self-generated witness, not an issued credential, policy, identity, or authorization. The witness is not sent to the server.

Carbon listings are explicitly `[SIMULATED]`: seller identity is taken from the authenticated Supabase user, but the sidecar stores declarations in process memory and does not verify credit custody or CO2 claims. Listings disappear on restart. The buy endpoint returns `501 SETTLEMENT_UNAVAILABLE`; no purchase is marked complete because payment and credit settlement are not integrated.

### Metrics

```bash
GET /api/metrics

Response:
{
  "timestamp": "2026-07-22T14:30:00Z",
  "rust_sidecar": {
    "totalRequests": 150,
    "successfulRequests": 145,
    "failedRequests": 5,
    "fallbackRequests": 3,
    "averageLatencyMs": 23.5,
    "successRate": 96.67,
    "fallbackRate": 2.0
  },
  "node": {
    "memory": {...},
    "uptime": 123.45
  }
}
```

### Universal Measurement System (UMS)

Las rutas UMS están montadas bajo `/api/v1/metrics` y requieren autenticación más rol administrador:

```http
POST /api/v1/metrics/emit
Content-Type: application/json

{
  "source": "planning_agent",
  "metric_name": "latency_ms",
  "value": 1250,
  "timestamp": 1701748472000,
  "labels": { "goal_type": "standard" }
}
```

`timestamp` es Unix en milisegundos y debe estar dentro de los últimos 30 días. `labels` es opcional; cuando se proporciona, debe ser un objeto plano de hasta 32 pares escalares.

```http
GET /api/v1/metrics/query?source=planning_agent&metric_name=latency_ms&aggregation=p95&window_seconds=3600
```

Agregaciones admitidas: `count`, `sum`, `avg`, `min`, `max` y `p95`. `window_seconds` admite de 1 a 2.592.000 segundos (por defecto: 3.600). La respuesta incluye `sample_count`; `value` es `null` cuando no hay muestras. Redis no disponible responde `503`; errores de comandos o muestras corruptas responden `500` y quedan registrados.

La persistencia usa Redis sorted sets con retención de 30 días. En este corte solo se consultan muestras enviadas a `/emit`; los productores automáticos y la integración del Metrics Engine Rust siguen pendientes.

### Casino Floor

`GET /api/casino/floor/status` requiere autenticación y agrega el catálogo y las estadísticas actuales de `rust-game-dev-sidecar`. Reporta juegos disponibles, rondas, apuestas/retornos en créditos virtuales y pozos progresivos. La identidad y el conteo de jugadores no están instrumentados y se devuelven explícitamente como no disponibles; no se exponen balances individuales ni dinero real.

Si el sidecar no responde o devuelve un contrato inválido, el endpoint responde `502` sin sustituirlo por datos simulados.

### Cloudflare R2 Storage

```bash
# Health check del storage R2
GET /api/health/r2

Response:
{
  "service": "r2-storage",
  "status": "ok" | "unconfigured" | "error",
  "bucket": "byebut",
  "accountId": "3855e5c720be5faa832a4e663172a56e",
  "endpoint": "https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com"
}

# Config del storage R2 (sin secretos)
GET /api/r2/config

Response:
{
  "bucket": "byebut",
  "accountId": "3855e5c720be5faa832a4e663172a56e",
  "endpoint": "https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com",
  "isConfigured": true
}
```

**Servicio:** `server/services/storageR2.ts`
**Variables de entorno:**

| Variable               | Descripción                                                    |
| ---------------------- | -------------------------------------------------------------- |
| `R2_ACCOUNT_ID`        | ID de cuenta Cloudflare                                        |
| `R2_ACCESS_KEY_ID`     | Access Key ID (S3 API)                                         |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key (S3 API)                                     |
| `R2_BUCKET`            | Nombre del bucket (ej: `byebut`)                               |
| `R2_ENDPOINT`          | Endpoint S3 (ej: `https://<account>.r2.cloudflarestorage.com`) |
| `R2_PUBLIC_BASE_URL`   | URL pública del bucket para servir assets                      |
| `R2_PUBLIC_URL`        | Alias compatible para la URL pública del bucket                |

`POST /api/v1/video/image/generate` devuelve `storage_url` solo después de subir bytes a R2. Sin bytes, credenciales o URL pública configurada, responde con error explícito; no devuelve data URIs ni URLs de proveedores como sustituto del almacenamiento.

Las rutas de generación tienen límites específicos además del límite global de la API: imagen 5/min y video 2/min por usuario autenticado (o IP si no hay sesión). Usan el `MemoryStore` de `express-rate-limit`, por lo que el contador es por proceso y no coordina varias instancias.

#### Cuotas y autorización de costo de generación

MediaForge es nuestro producto/API sobre el motor BSRE local. Su endpoint `POST /api/v1/mediaforge/generate` aplica dos medidores distintos:

- **Cuota mensual de requests de API**: cada ruta autenticada incrementa el contador de la API key. Si la organización tiene una suscripción `api` activa, el uso también se registra en esa suscripción y puede afectar su overage (`trackMediaForgeUsage` → `trackAPIUsage`). Consultar el plan/límite antes de cualquier prueba; `GET /usage` también es una llamada autenticada que cuenta.
- **Créditos internos de generación**: 1 por imagen y 1 por segundo de video. No son saldo de un proveedor ni un débito monetario. Se descuentan antes de llamar al motor; el flujo actual no los devuelve automáticamente si la generación falla. Al agotar el límite, la ruta responde `402 CREDITS_EXHAUSTED`. Esto no elimina el metering separado de requests ni garantiza que una cuenta no tenga overage.

El generador directo del estudio (`POST /api/v1/video/image/generate` y `POST /api/v1/video/generate`) no llama al contador de créditos MediaForge, pero puede persistir en R2 si está configurado; el proveedor de imagen `openai` también puede implicar costo externo. Para una prueba interna sin cuota de producto, usar la ruta directa, `provider=auto` (motor local) y storage local con R2 no configurado. Si esos ajustes no se pueden verificar, no disparar la generación hasta autorizar explícitamente el servicio/costo posible. La disponibilidad de una key o credencial no equivale a autorización de gasto.

#### Interpretación visual con hipótesis

`POST /api/v1/analyze/image/interpret` acepta `multipart/form-data` con:

- `file`: una imagen PNG, JPEG o WebP de hasta 8 MiB.
- `remote_processing_consent=true`: consentimiento obligatorio para enviar imagen y relato al proveedor visual remoto configurado.
- `context` (opcional): relato o hipótesis de la persona, hasta 2.000 caracteres.

La respuesta `analysis` separa observaciones y texto visible de la relación con el relato; incluye entre dos y cinco hipótesis, alternativas, evidencia enlazada a observaciones, incógnitas, comprobaciones posibles y texto narrable. `evidence_fit` es cualitativo y no calibrado; no son probabilidades ni causas confirmadas. La forma se valida en `server/services/imageInterpretation.ts`; referencias a observaciones inexistentes se rechazan.

La consola mantiene la imagen seleccionada localmente hasta que la persona confirma el consentimiento y pulsa **Interpretar imagen**. La narración se reproduce solo a pedido. La generación conceptual es una acción separada: envía el prompt de la hipótesis elegida al generador y no vuelve a enviar la imagen original. Se informan únicamente el modelo, la latencia y las dimensiones que devuelve el servicio.

### Blind Relay

```bash
# Create relay session
POST /api/relay/session
Content-Type: application/json

{
  "device_ids": ["device_parent_phone", "device_child_tablet"]
}

Response:
{
  "session_id": "uuid-here"
}

# Get session stats
GET /api/relay/session/:id/stats

Response:
{
  "session_id": "uuid-here",
  "created_at": "2026-07-22T14:00:00Z",
  "device_count": 2,
  "messages_relayed": 42
}
```

<!-- ESG endpoints: roadmap Q4 2026, ver docs/ESG_REPORTING.md -->

### CO₂ Tracking

```bash
POST /api/co2/calculate
Content-Type: application/json

{
  "screen_time_hours": 2.5,
  "device_type": "smartphone",
  "energy_efficiency": 0.065,
  "carbon_intensity": 0.5
}

Response:
{
  "avoided_kg": 0.081,
  "avoided_tons": 0.000081,
  "equivalent_trees_planted": 0,
  "equivalent_car_km": 0,
  "calculation_method": "IEA 2023 methodology"
}
```

### Authentication (Supabase Auth)

```bash
POST /api/auth/register
POST /api/auth/login
GET /api/auth/me
POST /api/auth/logout
POST /api/auth/refresh
POST /api/auth/device-token  # NEW: Device JWT generation
```

✅ **Implemented** with Supabase Auth SDK:

- User registration with email confirmation
- Login with JWT tokens
- Session management (refresh tokens)
- Profile management
- Audit logging for security events
- **Device JWT tokens** for device-to-server authentication

### Device Registration & Management (Unified API)

**Tabla canónica:** `devices_unified` en Supabase Postgres

```bash
# Register or update device (idempotent upsert)
POST /api/v1/devices/register
Authorization: Bearer <user_jwt>
Content-Type: application/json

{
  "device_id": "laptop-abc123",           // Required: alphanumeric + hyphens/underscores
  "device_type": "laptop",                // Required: laptop | tv | tablet | phone | other
  "device_name": "Mi Laptop Personal",    // Optional
  "storage_mode": "cloud",                // Optional: local | cloud | hybrid (default: cloud)
  "metadata": { "custom": "data" },       // Optional: flexible JSONB
  "agent_version": "v1.2.3",              // Optional
  "os_info": "Windows 11 Pro",            // Optional
  "hardware_info": { "cpu": "i7" }        // Optional: JSONB
}

Response (200 OK):
{
  "message": "Device registered successfully",
  "device": {
    "id": "uuid",
    "device_id": "laptop-abc123",
    "device_type": "laptop",
    "device_name": "Mi Laptop Personal",
    "owner_id": "user-uuid",
    "storage_mode": "cloud",
    "status": "online",
    "metadata": { "custom": "data" },
    "created_at": "2026-09-01T10:00:00Z",
    "updated_at": "2026-09-01T10:00:00Z"
  }
}

Errors:
- 400 Bad Request: Invalid device_id, device_type, or storage_mode
- 401 Unauthorized: Missing or invalid JWT token
- 403 Forbidden: Attempting to register device for another user
- 409 Conflict: Device already registered to another user
- 500 Internal Server Error: Database error

# List user's devices (with filters)
GET /api/v1/devices/list?device_type=laptop&status=online&limit=50&offset=0
Authorization: Bearer <user_jwt>

Response (200 OK):
{
  "devices": [...],
  "count": 10,
  "limit": 50,
  "offset": 0
}

# Get single device by device_id
GET /api/v1/devices/:device_id
Authorization: Bearer <user_jwt>

Response (200 OK):
{
  "device": { ... }
}

Errors:
- 404 Not Found: Device not found or not owned by user

# Update storage mode
PATCH /api/v1/devices/:device_id/storage-mode
Authorization: Bearer <user_jwt>
Content-Type: application/json

{
  "storage_mode": "hybrid"  // local | cloud | hybrid
}

Response (200 OK):
{
  "ok": true,
  "success": true,
  "storage_mode": "hybrid",
  "device": { ... }
}

Errors:
- 400 Bad Request: Invalid storage_mode
- 403 Forbidden: Device not owned by user
- 404 Not Found: Device does not exist

# Device heartbeat (requires Device JWT)
POST /api/v1/devices/heartbeat
Authorization: Bearer <device_jwt>
Content-Type: application/json

{
  "status": "online",        // Optional: online | offline | locked | suspended
  "battery_level": 85,       // Optional: 0-100
  "metadata": { ... }        // Optional: custom data
}

Response (200 OK):
{
  "message": "Heartbeat received",
  "device": {
    "id": "device-uuid",
    "status": "online",
    "last_heartbeat": "2026-09-01T10:30:00Z",
    "metadata": { ... }
  },
  "cached": true  // Indicates heartbeat was written to Redis
}
```

**Key Features:**

- ✅ **Idempotent registration** - Retry-safe upsert behavior (same device_id + owner_id)
- ✅ **Ownership validation** - Prevents conflicts between users
- ✅ **RLS enforcement** - Users only see their own devices
- ✅ **Storage mode config** - local | cloud | hybrid (future: affects telemetry routing)
- ✅ **Flexible metadata** - Store custom device-specific data (JSONB)
- ✅ **Redis-backed heartbeats** - Fast writes with 5-minute TTL, async sync to Postgres

**Architecture:**

- **Service:** `server/services/deviceRegistration.ts`
- **Routes:** `server/routes/devices-unified.ts`
- **Schemas:** `server/schemas/device.ts` (Zod validation)
- **Middleware:** `requireAuth` (user JWT), `requireDeviceAuth` (device JWT)
- **Database:** `devices_unified` table with RLS policy `users_select_own_devices`

**Migration from Legacy:**

- ❌ **Deprecated:** `POST /api/v1/child-devices/register` → Use `/api/v1/devices/register`
- ❌ **Deprecated:** `GET /api/v1/child-devices/list` → Use `/api/v1/devices/list`
- ❌ **Deprecated:** `POST /api/v1/smart-tv/pair` → Use `/api/v1/devices/register`
- ⚠️ **Views only:** Tables `devices`, `child_devices`, `smart_tv_devices` are now read-only views over `devices_unified`

**Error Codes Reference:**

| Error Code                  | HTTP Status | Description                                    | Recovery                       |
| --------------------------- | ----------- | ---------------------------------------------- | ------------------------------ |
| `VALIDATION_ERROR`          | 400         | Invalid request body or query params           | Fix input and retry            |
| `UNAUTHORIZED`              | 401         | Missing or invalid JWT token                   | Re-authenticate                |
| `FORBIDDEN`                 | 403         | Attempting to register device for another user | Use correct user credentials   |
| `DEVICE_NOT_FOUND`          | 404         | Device not found or not owned by user          | Check device_id                |
| `DEVICE_OWNERSHIP_CONFLICT` | 409         | Device already registered to another user      | Use different device_id        |
| `DATABASE_ERROR`            | 500         | Supabase/Postgres error                        | Retry with exponential backoff |
| `INTERNAL_ERROR`            | 500         | Unexpected server error                        | Contact support                |

---

## Device Authentication Flow (Device JWT)

ByeBut uses **two types of JWT tokens**:

1. **User JWT** (Supabase Auth) - For user-facing endpoints (web/mobile app)
2. **Device JWT** (Custom, signed with `DEVICE_JWT_SECRET`) - For device-agent authentication

### Why Device JWT?

Device agents (Python client on laptops, TVs, tablets) need long-lived tokens that:

- Don't expire as frequently as user tokens (30 days vs 1 hour)
- Are tied to a specific device, not just a user
- Can be revoked independently from user sessions
- Are signed with a separate secret for security isolation

### Device Authentication Flow Diagram

```
┌─────────────┐                  ┌──────────────┐                 ┌─────────────┐
│   Device    │                  │   Backend    │                 │  Supabase   │
│   Agent     │                  │  (Express)   │                 │  Postgres   │
│  (Python)   │                  │              │                 │             │
└──────┬──────┘                  └──────┬───────┘                 └──────┬──────┘
       │                                │                                │
       │  1. POST /devices/register     │                                │
       │    (User JWT)                  │                                │
       ├───────────────────────────────>│                                │
       │                                │  Insert device_id              │
       │                                ├───────────────────────────────>│
       │                                │  Return device_id              │
       │                                │<───────────────────────────────┤
       │  Device registered             │                                │
       │<───────────────────────────────┤                                │
       │                                │                                │
       │  2. POST /auth/device-token    │                                │
       │    (User JWT + device_id)      │                                │
       ├───────────────────────────────>│                                │
       │                                │  Verify ownership              │
       │                                ├───────────────────────────────>│
       │                                │  Device belongs to user?       │
       │                                │<───────────────────────────────┤
       │                                │                                │
       │                                │  Sign JWT with                 │
       │                                │  DEVICE_JWT_SECRET             │
       │                                │  (30 day expiration)           │
       │                                │                                │
       │  Device JWT token              │                                │
       │<───────────────────────────────┤                                │
       │                                │                                │
       │  3. Store token locally        │                                │
       │  (encrypted state file)        │                                │
       │                                │                                │
       │  4. POST /devices/heartbeat    │                                │
       │    (Device JWT)                │                                │
       ├───────────────────────────────>│                                │
       │                                │  Verify Device JWT             │
       │                                │  Extract device_id from JWT    │
       │                                │                                │
       │                                │  Write to Redis cache          │
       │                                │  (5 minute TTL)                │
       │                                │                                │
       │                                │  Update Postgres (async)       │
       │                                ├───────────────────────────────>│
       │                                │                                │
       │  Heartbeat received            │                                │
       │<───────────────────────────────┤                                │
       │                                │                                │
```

### Step-by-Step: Device Registration & Authentication

#### 1. Register Device (User JWT required)

```bash
# User logs in first to get User JWT
POST /api/auth/login
{
  "email": "parent@example.com",
  "password": "Password123!"
}

Response:
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",  # User JWT
  "userId": "user-uuid",
  "expiresAt": "2026-08-28T15:00:00Z"
}

# Register device with User JWT
POST /api/v1/devices/register
Authorization: Bearer <User-JWT>
{
  "device_id": "laptop-abc123",
  "device_type": "laptop",
  "device_name": "Child's Laptop",
  "storage_mode": "cloud",
  "agent_version": "1.0.0"
}

Response:
{
  "message": "Device registered successfully",
  "device": {
    "id": "uuid",
    "device_id": "laptop-abc123",
    "storage_mode": "cloud",
    ...
  }
}
```

#### 2. Generate Device JWT Token

```bash
POST /api/v1/auth/device-token
Authorization: Bearer <User-JWT>
{
  "device_id": "laptop-abc123"
}

Response:
{
  "device_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",  # Device JWT
  "expires_in": 2592000,  # 30 days in seconds
  "issued_at": 1693123456,
  "expires_at": 1695715456,
  "device": {
    "id": "uuid",
    "device_id": "laptop-abc123"
  }
}
```

**Device JWT Payload:**

```json
{
  "device_id": "laptop-abc123",
  "user_id": "user-uuid",
  "device_uuid": "device-internal-uuid",
  "iat": 1693123456,
  "exp": 1695715456,
  "iss": "byebut-api",
  "aud": "device-agent"
}
```

#### 3. Device Agent Stores Token Securely

Device agent stores the Device JWT in:

- **Windows**: Encrypted with DPAPI (Windows Data Protection API)
- **Linux/Mac**: Plaintext with file permissions (600) + warning logged

File location: `agent_state.json` — en dev junto a `device-agent/main.py`; en el exe frozen bajo `%LOCALAPPDATA%\ByeBut` (encrypted)

#### 4. Send Heartbeats with Device JWT

```bash
POST /api/v1/devices/heartbeat
Authorization: Bearer <Device-JWT>
{
  "status": "online",
  "battery_level": 85,
  "metadata": {
    "cpu_usage": 45,
    "memory_usage": 60
  }
}

Response:
{
  "message": "Heartbeat received",
  "device": {
    "id": "laptop-abc123",
    "status": "online",
    "last_heartbeat": "2026-08-28T14:30:00Z",
    "metadata": { ... }
  },
  "cached": true  # Indicates Redis cache was used
}
```

### Device JWT vs User JWT Comparison

| Feature        | User JWT                   | Device JWT                            |
| -------------- | -------------------------- | ------------------------------------- |
| **Issuer**     | Supabase Auth              | ByeBut Backend                        |
| **Secret**     | Supabase JWT secret        | `DEVICE_JWT_SECRET` (env var)         |
| **Expiration** | 1 hour (short-lived)       | 30 days (long-lived)                  |
| **Refresh**    | Via refresh token          | Re-register to get new token          |
| **Payload**    | `user_id`, `email`, `role` | `device_id`, `user_id`, `device_uuid` |
| **Use case**   | Web/mobile app auth        | Device-agent heartbeat & telemetry    |
| **Middleware** | `requireAuth`              | `requireDeviceAuth`                   |

### Generate DEVICE_JWT_SECRET

```bash
# Generate a secure random secret (32+ bytes)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Output: a1b2c3d4e5f6... (64 hex chars = 32 bytes)
```

Add to `.env`:

```bash
DEVICE_JWT_SECRET=a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6...
```

### Security Considerations

1. **Separate secrets**: User JWT and Device JWT use different secrets
2. **Long expiration**: Device tokens last 30 days (devices are long-lived)
3. **Revocation**: Delete device from `devices_unified` to revoke access (RLS enforced)
4. **Redis cache**: Heartbeats go to Redis first (5 min TTL), then Postgres async
5. **RLS policies**: Each device sees only their own data (enforced at DB level)

### Middleware Usage

```typescript
// User authentication (Supabase JWT)
import { requireAuth } from '../middleware/auth.js';
router.post('/profile', requireAuth, async (req, res) => {
  const userId = req.user!.id; // From Supabase JWT
  // ...
});

// Device authentication (Device JWT)
import { requireDeviceAuth } from '../middleware/deviceAuth.js';
router.post('/heartbeat', requireDeviceAuth, async (req, res) => {
  const { device_id, user_id } = req.device!; // From Device JWT
  // ...
});
```

---

## Project Structure

```
server/
├── index.ts              # Main server file
├── services/
│   ├── rustBridge.ts     # Rust sidecar integration
│   ├── supabaseClient.ts # Supabase client & auth
│   ├── mercadoPago.ts    # Mercado Pago payments
│   ├── notifications.ts  # Email notifications
│   ├── storageR2.ts      # Cloudflare R2 storage
│   └── deviceCommandService.ts # Device command queue
├── routes/
│   ├── auth.ts           # Authentication endpoints (Supabase)
│   ├── payments.ts      # Mercado Pago payments
│   ├── organizations.ts  # Organization management
│   ├── devices.ts        # Device management
│   ├── relay.ts          # Blind relay proxy
│   └── co2.ts            # CO₂ calculation proxy
├── middleware/
│   ├── auth.ts           # JWT authentication
│   ├── rateLimiter.ts    # Rate limiting
│   └── errorHandler.ts   # Error handling
└── README.md             # This file
```

---

## Configuration

See `server/.env.example` for all available options.

Key variables:

- `PORT` - Server port (default: 3102)
- `RUST_SIDECAR_URL` - Rust sidecar address (default: http://localhost:8080)
- `DATABASE_URL` - PostgreSQL connection string
- `JWT_SECRET` - Secret for JWT signing
- `FRONTEND_URL` - Frontend URL for CORS (default: http://localhost:3100)
- `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` - Cloudflare R2 credenciales
- `R2_BUCKET` / `R2_ENDPOINT` - Cloudflare R2 bucket y endpoint

---

## Deployment

### Railway

```bash
railway init
railway add postgresql
railway up
```

### Render

1. Connect GitHub repository
2. Create Web Service
3. Build command: `npm install`
4. Start command: `npm run dev:server`
5. Add environment variables

### Docker

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY server/ ./server/
EXPOSE 3102
CMD ["node", "server/index.js"]
```

---

## Implementation Status

### ✅ Completed (60%+ Complete)

**Core Infrastructure:**

- [x] Basic Express server with TypeScript
- [x] Rust sidecar integration with health checks
- [x] PostgreSQL connection pooling (Supabase)
- [x] Cloudflare R2 storage integration
- [x] Error handling & logging middleware
- [x] Rate limiting (auth, general, webhooks)
- [x] CORS configuration
- [x] Security headers (Helmet)

**Authentication & Authorization:**

- [x] Supabase Auth integration
- [x] User registration & login
- [x] JWT token management
- [x] Session refresh mechanism
- [x] Profile management
- [x] Audit logging for security events
- [x] Organization-based access control

**Payment System:**

- [x] Mercado Pago SDK integration
- [x] Subscription plan creation
- [x] Checkout preference generation
- [x] Webhook processing with idempotency
- [x] Payment status reconciliation
- [x] Tier pricing system
- [x] Webhook signature validation

**Device Management:**

- [x] Device CRUD operations
- [x] Command queue system
- [x] Device authentication (nonces)
- [x] Real-time command execution
- [x] Child device management
- [x] Enforcement rules

**Data & Analytics:**

- [x] CO₂ calculation proxy
- [x] Carbon credits tracking
- [x] Health data synchronization
- [x] Blind relay session management
- [x] Analytics endpoints

**Notifications:**

- [x] Email service integration (SendGrid/AWS SES)
- [x] Notification templates
- [x] Audit logging

### 🚧 In Progress / Future Enhancements

**Advanced Features:**

- [ ] WebSocket support for real-time updates
- [ ] Advanced metrics dashboard
- [ ] Automated alerting system
- [ ] Multi-region deployment
- [ ] Advanced RBAC (role-based access control)

**Testing:**

- Backend unit suite configured with Vitest; the latest run on 2026-10-06 passed all 58 test files.
- Integration suite configured with Vitest; requires its documented service prerequisites.
- E2E suite uses the root Playwright workflow via `npm --prefix server run test:e2e`.
- [ ] Comprehensive coverage target and CI enforcement

**Performance:**

- [x] Redis cache implementations available for backend caching.
- [x] Graceful shutdown registered for initialized Redis clients.
- [ ] Consolidate the remaining `redis` and `ioredis` client abstractions.
- [ ] Database query optimization
- [ ] CDN integration for static assets

---

## Testing

```bash
# Unit tests
npm test

# Mercado Pago tests
npm test -- server/tests/mercadoPago.test.ts

# Integration tests
npm run test:integration

# Manual testing with curl
curl http://localhost:3102/api/health
curl http://localhost:3102/api/payments/config
```

---

## Troubleshooting

### "Rust sidecar unavailable"

**Problem:** Backend can't connect to Rust sidecar

**Solution:**

1. Check Rust sidecar is running: `curl http://localhost:8080/api/health`
2. Verify `RUST_SIDECAR_URL` in `.env`
3. Check firewall rules

### "CORS error from frontend"

**Problem:** Frontend (port 3100) can't call backend (port 3102)

**Solution:**

1. Verify `FRONTEND_URL` in `.env` matches your frontend URL
2. Check CORS middleware in `server/index.ts`

### "Database connection failed"

**Problem:** Can't connect to PostgreSQL

**Solution:**

1. Check PostgreSQL is running: `psql -h localhost -U postgres`
2. Verify `DATABASE_URL` in `.env`
3. Apply migrations: `psql < migrations/001_initial_schema.sql`

---

## Development Team

ByeBut backend is developed by an internal team. External contributions are not accepted.

For partnership inquiries, contact: partnerships@byebut.com

---

## License

ByeBut Proprietary License - All Rights Reserved

This software is the proprietary and confidential property of ByeBut.
Unauthorized copying, distribution, modification, or use is strictly prohibited.

For licensing inquiries: licensing@byebut.com

---

## Support

- **Documentation**: [docs/](../docs/)
- **Issues**: GitHub Issues
- **Email**: dev@byebut.com

---

**Built with ❤️ in Uruguay by the ByeBut team**
