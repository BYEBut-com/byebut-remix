# ByeBut Remix - Staging Deployment Plan

**Fecha**: 2026-08-27
**Status**: In Progress
**Prioridad**: P0 (hasta 31/08)

---

## 📋 Executive Summary

Plan para llevar ByeBut a staging con:

- ✅ Todos los servicios funcionando (Express, Rust, Go, Postgres, Redis)
- ✅ Heartbeat E2E funcional (dispositivo real → servidor → Supabase)
- ✅ RLS verificado (un usuario no ve datos de otro)
- ✅ Storage mode configurable (local/cloud/hybrid)
- ✅ Monitoring básico (alertas de auth failures, heartbeat timeouts)
- ✅ Tests E2E automatizados

---

## 🔍 Gaps Identificados

### P0 - Bloqueantes para staging

| ID   | Problema                                  | Ubicación                         | Fix                                                 |
| ---- | ----------------------------------------- | --------------------------------- | --------------------------------------------------- |
| P0-1 | Storage mode change endpoint incompleto   | `server/routes/storage.ts`        | Implementar POST `/api/devices/:id/storage-mode`    |
| P0-2 | RLS policies no validadas en HTTP         | Tests parciales                   | Agregar test de RLS (device A no ve device B)       |
| P0-3 | Device JWT validation sin fallback seguro | `server/middleware/deviceAuth.ts` | ✅ Ya OK (no hardcodeado)                           |
| P0-4 | Tablas legacy aún existen                 | `devices_unified` schema          | Drop `devices`, `child_devices`, `smart_tv_devices` |
| P0-5 | Redis optional → debe ser required        | `unlockTokenService.ts`           | Fail-fast si Redis no disponible                    |
| P0-6 | DEVICE_JWT_SECRET no documentado en .env  | `.env.example`                    | Agregar variable + valor de test                    |

### P1 - Medianos

| ID   | Problema                                  | Ubicación         | Fix                                                    |
| ---- | ----------------------------------------- | ----------------- | ------------------------------------------------------ |
| P1-1 | Rust-Express integration test             | Tests             | Mock Rust responses en tests                           |
| P1-2 | Heartbeat telemetry validation incomplete | `HeartbeatSchema` | Validar con Zod: os_version, app_version, hw_info      |
| P1-3 | Load test heartbeat                       | Tests             | Script pytest/artillery para 100+ devices concurrentes |
| P1-4 | Secrets rotation guide                    | Docs              | Guide en `docs/OPS_SECRETS_ROTATION.md`                |

### P2 - Menores (post-staging)

| ID   | Problema                     | Ubicación                   | Fix                                |
| ---- | ---------------------------- | --------------------------- | ---------------------------------- |
| P2-1 | CI/CD pipeline disabled      | `.github/workflows/`        | Enable `ci-simple.yml`             |
| P2-2 | Device agent docs incomplete | `device-agent/README.md`    | Agregar guía de setup Python agent |
| P2-3 | GraphQL schema               | `routes/graphql/handler.ts` | Tests para GraphQL (opcional)      |

---

## 🏗️ Arquitectura - Diagrama de Flujo

````┌─────────────────────────────────────────────────────────────┐
│                    STAGING DEPLOYMENT                        │
└─────────────────────────────────────────────────────────────┘

1. DISPOSITIVO (Python Agent o Rust)
   ├─ Genera heartbeat: { device_id, status, hw_info }
   ├─ Firma con DEVICE_JWT_SECRET
   └─ POST /api/devices/:deviceId/heartbeat

1. EXPRESS BACKEND (puerto 3002)
   ├─ Valida Device JWT (middleware deviceAuth)
   ├─ Valida payload con Zod (HeartbeatSchema)
   ├─ Verificar ownership: JWT.owner_id == body.owner_id
   ├─ Actualiza devices_unified en Supabase
   ├─ Verifica RLS policy (users_update_own_devices)
   └─ Retorna: { ok, status, pending_commands, token }

1. SUPABASE (PostgreSQL)
   ├─ Tabla: devices_unified
   ├─ RLS: Habilitado globalmente
   │   ├─ users_select_own_devices
   │   ├─ users_insert_own_devices
   │   ├─ users_update_own_devices
   │   ├─ users_delete_own_devices
   │   └─ service_role_all_devices (backend bypass)
   └─ Realtime: Habilitado (opcional para curfew)

1. REDIS (puerto 6379)
   ├─ Caché unlock tokens (60s TTL)
   ├─ Webhook idempotency nonces
   ├─ Session store (opcional)
   └─ REQUERIDO (fail-fast si cae)

1. RUST SIDECAR (puerto 8080)
   ├─ WebSocket para curfew decisions
   ├─ CO2 calculation (ESG)
   ├─ Comando push (sin esperar device poll)
   └─ Swarm orchestrator (agentes autónomos)

1. GO BACKEND (puerto 8081)
   ├─ High-performance telemetry ingestion (opcional)
   └─ Falla si no hay DB (no mock)

```text
---

## 🚀 Pasos de Deployment

### Fase 1: Verificación & Fixes (2-3h)

**1.1 Verificar configuración existente**

```bash
# Docker Compose status

docker-compose ps

# Environment variables

cat .env | grep -E "DEVICE_JWT_SECRET | REDIS_URL | SUPABASE_URL"

# Database health

psql $DATABASE_URL -c "SELECT * FROM devices_unified LIMIT 1;"

# Redis health

redis-cli -u $REDIS_URL ping

```text
**1.2 Implementar fixes P0**

- [ ] `server/routes/storage.ts`: POST `/api/devices/:id/storage-mode`
- [ ] Add `DEVICE_JWT_SECRET` to `.env.example`
- [ ] Drop legacy tables: `devices`, `child_devices`, `smart_tv_devices`
- [ ] Add Redis required check in `server/index.ts`
- [ ] Add RLS HTTP tests

**1.3 Build & smoke test**

```bash
npm run build
npm run test:smoke
docker-compose logs -f

```text
---

### Fase 2: Deploy a Staging (1-2h)

**2.1 Levantar servicios**

```bash
docker-compose up -d
docker-compose logs -f backend

```text
**2.2 Verify migrations**

```bash
npm run migrate:verify

```text
**2.3 Health checks**

```bash
curl [http://localhost:3102/api/health](http://localhost:3102/api/health)
curl [http://localhost:8080/health](http://localhost:8080/health)
curl [http://localhost:8081/health](http://localhost:8081/health)

```text
---

### Fase 3: Test E2E (2-3h)

**3.1 Device registration**

```bash
POST [http://localhost:3102/api/devices/register](http://localhost:3102/api/devices/register)
  {
    "device_id": "test-laptop-001",
    "device_type": "laptop",
    "device_name": "Test Laptop",
    "owner_id": "uuid-of-parent",
    "storage_mode": "hybrid"
  }

```text
**3.2 Heartbeat E2E**

```bash
POST [http://localhost:3102/api/devices/test-laptop-001/heartbeat](http://localhost:3102/api/devices/test-laptop-001/heartbeat)
  JWT: DEVICE_JWT with { device_id, owner_id }
  {
    "status": "online",
    "last_seen_ip": "192.168.1.100",
    "os_version": "macOS 14.6",
    "app_version": "1.0.0",
    "hardware_info": { "cpu": "Apple M1", "ram_gb": 16 }
  }

Response:
  {
    "ok": true,
    "status": "allowed",
    "last_heartbeat_at": "2026-08-27T15:30:00Z",
    "pending_commands": [],
    "token": "short-lived-unlock-token",
    "expires_at": "2026-08-27T15:35:00Z"
  }

```text
**3.3 RLS test (device A user should NOT see device B)**

```bash
# User A auth

GET [http://localhost:3102/api/devices](http://localhost:3102/api/devices)
  JWT: user-a-jwt
  → Should return only device A

# User B auth

GET [http://localhost:3102/api/devices](http://localhost:3102/api/devices)
  JWT: user-b-jwt
  → Should return only device B (NOT device A)

```text
**3.4 Storage mode switch**

```bash
PATCH [http://localhost:3102/api/devices/test-laptop-001/storage-mode](http://localhost:3102/api/devices/test-laptop-001/storage-mode)
  {
    "storage_mode": "local"
  }

Response:
  {
    "ok": true,
    "storage_mode": "local"
  }

```text
---

### Fase 4: Monitoring Setup (1-2h)

**4.1 Prometheus scrape config**

```yaml
# /etc/prometheus/prometheus.yml

scrape_configs:

  - job_name: 'byebut-backend'
    static_configs:

      - targets: ['localhost:3102']
    metrics_path: '/api/monitoring/metrics'

  - job_name: 'byebut-rust'
    static_configs:

      - targets: ['localhost:8080']
    metrics_path: '/metrics'

```text
**4.2 Grafana dashboards**

- Dashboard 1: Heartbeat latency (p50, p95, p99)
- Dashboard 2: Auth failures rate
- Dashboard 3: RLS policy evaluation time
- Dashboard 4: Redis memory usage

**4.3 Alerts**

```yaml
# Alert rules

- name: HeartbeatTimeout
  expr: increase(heartbeat_timeout_total[5m]) > 10
  labels:
    severity: critical

- name: AuthFailureRate
  expr: rate(auth_failure_total[5m]) > 0.1
  labels:
    severity: warning

```text
---

### Fase 5: Documentation & Runbooks (1h)

**5.1 Deploy runbook**

```markdown
## Staging Deploy Runbook

### Pre-deploy checklist

- [ ] All tests pass: `npm run test`
- [ ] Code reviewed
- [ ] Secrets rotated
- [ ] Backups verified

### Deploy steps

1. docker-compose pull
2. docker-compose up -d
3. Wait for healthchecks
4. Run smoke tests
5. Verify RLS in database
6. Monitor logs for errors

### Rollback

docker-compose down
docker-compose up -d --no-build # Use previous image

```text
**5.2 Troubleshooting guide**

- Device heartbeat failing → check JWT secret, check RLS policy
- Storage mode not switching → check permissions, check schema
- Redis down → services should fail-fast (no silent cache miss)

---

## 📊 Checklist Final

### Antes de demo (31/08)

- [ ] P0-1: Storage mode endpoint completo
- [ ] P0-2: RLS tests HTTP (device A ≠ device B)
- [ ] P0-4: Drop legacy tables
- [ ] P0-5: Redis required check
- [ ] P0-6: DEVICE_JWT_SECRET en .env
- [ ] Docker Compose levanta sin errores
- [ ] Heartbeat E2E: dispositivo real → Supabase
- [ ] Monitoring alertas funcionando
- [ ] Smoke tests auto (CI/CD preparado)

### Performance targets

| Métrica                        | Target  | Actual |
| ------------------------------ | ------- | ------ |
| Heartbeat latency (p95)        | < 500ms | TBD    |
| JWT validation time            | < 10ms  | TBD    |
| RLS evaluation (single device) | < 50ms  | TBD    |
| Redis connection pool          | < 10ms  | TBD    |

---

## 🔗 Links Útiles

- `docs/SOURCE_OF_TRUTH.md` - Stack real
- `docker-compose.yml` - Compose config
- `.env.example` - Variables de entorno
- `server/routes/devices-unified.ts` - Endpoints de dispositivo
- `supabase/migrations/20260827000001_devices_unified_master.sql` - Master schema

---

## 📝 Notas

- **NO deployar quantum_architecture.rs o nft_yield.ts** (archived)
- **NO usar deprecated tables**: devices, child_devices, smart_tv_devices
- **Redis DEBE estar disponible** (no fallback a memory)
- **DEVICE_JWT_SECRET DEBE ser diferente de JWT_SECRET**
- **RLS policies DEBEN ser verificadas en HTTP** (no asumir que funcionan)
````

---

## Auditoría de frescura — 2026-12-08 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-08-27
> - Último commit del archivo: 2026-10-29
> - Commits del repo en la ventana de auditoría: 441
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-08T17-55-18Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.

---

## Auditoría de frescura — 2026-12-09 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-08-27
> - Último commit del archivo: 2026-12-08
> - Commits del repo en la ventana de auditoría: 426
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-09T00-02-47Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-10 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-08-27
> - Último commit del archivo: 2026-12-09
> - Commits del repo en la ventana de auditoría: 456
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-10T00-23-49Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.
