# ByeBut API Versioning

## Current Version: v1.0.0 (Stable)

### Status

- **Version**: 1.0.0
- **Status**: Stable
- **Released**: 2026-10-15
- **Deprecation**: Not planned

### Versioning Strategy

ByeBut API uses semantic versioning with URL-based versioning:

```
/api/v1/* - Current stable version (this file)
/api/v2/* - Future breaking changes (not yet released)
```

### Headers

All API responses include version headers:

```
X-API-Version: 1.0.0
X-API-Status: stable
```

### Breaking Changes

Changes that require a new major version (v2):

- Removing or renaming endpoints
- Changing request/response data structures
- Removing required fields from requests
- Adding required fields to requests
- Changing authentication/authorization requirements
- Changing error response formats

### Non-Breaking Changes

Changes that maintain v1 compatibility:

- Adding new endpoints
- Adding optional fields to requests
- Adding optional fields to responses
- Changing implementation without changing API contract
- Performance improvements
- Bug fixes

### Deprecated Endpoints

None currently deprecated.

### Migration Guide

When v2 is released, a migration guide will be provided here.

### v1 Endpoints

#### Authentication

- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `POST /api/auth/device-token` - Generate device JWT

#### Devices

- `POST /api/v1/devices/register` - Register or update device
- `POST /api/v1/devices/heartbeat` - Device heartbeat
- `GET /api/v1/devices/list` - List user's devices
- `GET /api/v1/devices/:device_id` - Get single device
- `PATCH /api/v1/devices/:id/storage-mode` - Update storage mode

#### Health

- `GET /health` - Basic health check
- `GET /api/health` - Detailed health check
- `GET /api/health/admin` - Admin health check (requires token)
- `GET /api/health/r2` - Cloudflare R2 health check
- `GET /api/health/redis` - Redis health check

#### Metrics

- `GET /api/metrics` - Basic metrics
- `GET /api/metrics/admin` - Admin metrics (requires token)

#### Documentation

- `GET /api-docs` - Swagger UI
- `GET /api/openapi.json` - OpenAPI spec

#### Code Clone Army (licensing)

- `POST /api/v1/code-clone-army/checkout` - Create Mercado Pago checkout for $49 lifetime license
- `POST /api/v1/code-clone-army/validate` - Validate license key (SHA-256 hash lookup)
- `POST /api/v1/code-clone-army/generate` - Issue license for an approved payment (verified against MP API)
- `POST /api/v1/code-clone-army/status` - Purchase status by `external_reference`
- Fulfillment is automatic via `POST /api/payments/webhook` for `cca-*` external references (approved → issue, refunded → revoke)

### Quick Wins Implemented (2026-10-15)

1. **Audit Trail** - Added comprehensive audit logging to critical endpoints
2. **Caching** - Implemented Redis caching for device list (60s TTL)
3. **Exponential Backoff** - Added retry with backoff to Rust bridge calls
4. **API Versioning** - Documented v1.0.0 and added version headers

### Priority P1 Improvements (2026-10-15)

1. **Eventual Consistency for Heartbeats** - Cron job syncs Redis → Postgres every minute
   - Improves throughput by not blocking on Postgres writes
   - Set `HEARTBEAT_SYNC_IMMEDIATE=true` for immediate sync if needed
2. **Atomic Transactions** - PostgreSQL RPC functions for atomic operations
   - `register_device_with_consent()` - Atomic device registration with consent check
   - `change_storage_mode_atomic()` - Atomic storage mode change with consent check
3. **Extended Caching** - Redis caching for dashboard metrics and ESG reports
   - Dashboard metrics: 5 minute TTL
   - ESG reports: 10 minute TTL

### Priority P2 Improvements (2026-10-15)

1. **Tenant Isolation** - Multi-tenancy support for enterprise customers
   - Middleware `requireTenant()` / `optionalTenant()` for x-tenant-id header
   - Tenant-aware cache keys
   - Helper `validateTenantAccess()` for tenant membership validation
2. **Race Condition Detection** - Distributed locks using Redis
   - `acquireLock()` / `releaseLock()` for manual lock management
   - `withLock()` for automatic lock cleanup
   - `detectRaceCondition()` for monitoring concurrent operations
   - Helper functions for common lock keys (heartbeat, registration, storage mode)
3. **Normalization Complete** - Cleanup of deprecated tables
   - Migration removes: `devices`, `child_devices`, `smart_tv_devices`
   - `devices_unified` is now the single source of truth
   - Optional compatibility views available (commented in migration)

### Next Steps

- Monitor API usage patterns
- Collect feedback on v1 endpoints
- Plan v2 features based on requirements
- Maintain backward compatibility where possible
