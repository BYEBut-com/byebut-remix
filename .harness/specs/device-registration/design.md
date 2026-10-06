# Design Document: Device Registration

## 1. Overview

Este documento describe el diseño técnico para el sistema de registro de dispositivos en ByeBut. El sistema permite que cualquier dispositivo (smartphone, tablet, laptop, smart TV, consola) se registre de forma segura en la plataforma usando la tabla unificada `devices_unified` en Supabase Postgres, con autenticación JWT, políticas RLS y soporte para diferentes modos de almacenamiento.

### 1.1 Goals

- Proporcionar un endpoint RESTful seguro para registro de dispositivos
- Soportar registro idempotente (upsert) para manejar reintentos de red
- Validar ownership para prevenir conflictos entre usuarios
- Aplicar RLS policies para aislamiento de datos multi-tenant
- Soportar configuración de storage_mode (local, cloud, hybrid)
- Mantener compatibilidad con endpoints legacy durante la migración

### 1.2 Non-Goals

- Pairing de dispositivos vía QR code (feature separada)
- Descubrimiento automático de dispositivos en red
- Migración automática de datos de tablas legacy
- Multi-tenancy a nivel organizacional (enterprise feature)

## 2. System Architecture

### 2.1 High-Level Architecture

```
┌─────────────────┐
│  Device Agent   │ (Python/Rust)
│  (Laptop, TV,   │
│   Phone, etc.)  │
└────────┬────────┘
         │ HTTPS POST
         │ Authorization: Bearer <user_jwt>
         ▼
┌─────────────────────────────────────────┐
│      Express.js Backend (Port 3002)      │
│                                          │
│  ┌──────────────────────────────────┐   │
│  │  POST /api/v1/devices/register   │   │
│  │  - requireAuth middleware        │   │
│  │  - Zod validation                │   │
│  │  - registerDevice service        │   │
│  └──────────────────────────────────┘   │
└───────────────┬──────────────────────────┘
                │
                ▼
┌─────────────────────────────────────────┐
│      Supabase Postgres (Port 5432)      │
│                                          │
│  ┌──────────────────────────────────┐   │
│  │      devices_unified table       │   │
│  │  - PK: id (UUID)                 │   │
│  │  - UNIQUE: device_id (TEXT)      │   │
│  │  - FK: owner_id → auth.users     │   │
│  │  - RLS: owner_id = auth.uid()    │   │
│  └──────────────────────────────────┘   │
└─────────────────────────────────────────┘
```

### 2.2 Component Diagram

```
┌────────────────────────────────────────────────────────────┐
│                     HTTP Layer                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  routes/devices-unified.ts                           │  │
│  │  - POST /register                                     │  │
│  │  - GET /list                                          │  │
│  │  - GET /:device_id                                    │  │
│  │  - PATCH /:id/storage-mode                           │  │
│  └──────────────────────────────────────────────────────┘  │
└──────────────────────┬─────────────────────────────────────┘
                       │
┌──────────────────────┼─────────────────────────────────────┐
│              Middleware Layer                               │
│  ┌─────────────────┐ │ ┌──────────────────────────┐        │
│  │  requireAuth    │ │ │  errorHandler            │        │
│  │  (auth.ts)      │ │ │  (errorHandler.ts)       │        │
│  └─────────────────┘ │ └──────────────────────────┘        │
└──────────────────────┼─────────────────────────────────────┘
                       │
┌──────────────────────┼─────────────────────────────────────┐
│               Service Layer                                 │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  services/deviceRegistration.ts                     │   │
│  │  - registerDevice()                                  │   │
│  │  - listUserDevices()                                │   │
│  │  - getDeviceById()                                  │   │
│  │  - DeviceRegistrationError                          │   │
│  └─────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  services/supabaseClient.ts                         │   │
│  │  - supabaseAdmin (service_role, bypasses RLS)      │   │
│  └─────────────────────────────────────────────────────┘   │
└──────────────────────┼─────────────────────────────────────┘
                       │
┌──────────────────────┼─────────────────────────────────────┐
│            Validation Layer                                 │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  schemas/device.ts (Zod)                            │   │
│  │  - DeviceRegistrationSchema                         │   │
│  │  - DeviceTypeEnum                                   │   │
│  │  - StorageModeEnum                                  │   │
│  │  - DeviceStatusEnum                                 │   │
│  └─────────────────────────────────────────────────────┘   │
└──────────────────────┼─────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                    Database Layer                            │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  Supabase Postgres - devices_unified table          │   │
│  │  - Row Level Security (RLS) policies                │   │
│  │  - Foreign key constraints                           │   │
│  │  - Check constraints (enums)                        │   │
│  │  - UNIQUE constraint on device_id                   │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## 3. Data Model

### 3.1 Database Schema

**Tabla: `devices_unified`**

```sql
CREATE TABLE devices_unified (
  -- Primary Key
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Device Identification
  device_id TEXT UNIQUE NOT NULL,
  device_type TEXT NOT NULL CHECK (device_type IN ('laptop', 'tv', 'tablet', 'phone', 'other')),
  device_name TEXT,

  -- Ownership
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  child_profile_id UUID REFERENCES child_profiles(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,

  -- Configuration
  storage_mode TEXT DEFAULT 'cloud' CHECK (storage_mode IN ('local', 'cloud', 'hybrid')),
  status TEXT DEFAULT 'online' CHECK (status IN ('online', 'offline', 'locked', 'suspended')),

  -- Metadata
  metadata JSONB DEFAULT '{}'::jsonb,
  agent_version TEXT,
  os_info TEXT,
  hardware_info JSONB,

  -- Tracking
  last_heartbeat TIMESTAMPTZ,
  last_ip_address TEXT,

  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX idx_devices_unified_owner_id ON devices_unified(owner_id);
CREATE INDEX idx_devices_unified_device_type ON devices_unified(device_type);
CREATE INDEX idx_devices_unified_status ON devices_unified(status);
CREATE INDEX idx_devices_unified_storage_mode ON devices_unified(storage_mode);

-- RLS Policy
CREATE POLICY users_select_own_devices ON devices_unified
  FOR SELECT USING (owner_id = auth.uid());
```

### 3.2 Data Flow Diagram

**Device Registration Flow**

```
┌────────────┐
│   Client   │
│  (Device   │
│   Agent)   │
└─────┬──────┘
      │
      │ 1. POST /api/v1/devices/register
      │    Headers: Authorization: Bearer <user_jwt>
      │    Body: {
      │      device_id: "laptop-abc123",
      │      device_type: "laptop",
      │      storage_mode: "cloud"
      │    }
      ▼
┌──────────────────────┐
│  requireAuth         │
│  Middleware          │
│  - Verify JWT        │
│  - Extract user_id   │
│  - Set req.user      │
└──────┬───────────────┘
       │ 2. JWT valid, user_id extracted
       ▼
┌──────────────────────┐
│  POST /register      │
│  Route Handler       │
│  - Validate body     │
│    (Zod schema)      │
└──────┬───────────────┘
       │ 3. Validation passed
       ▼
┌──────────────────────┐
│  registerDevice()    │
│  Service Layer       │
│  - Check ownership   │
│  - Detect conflicts  │
│  - Prepare upsert    │
└──────┬───────────────┘
       │ 4. Check existing device
       ▼
┌──────────────────────┐
│  Supabase Admin      │
│  (service_role)      │
│  SELECT device       │
│  WHERE device_id = ? │
└──────┬───────────────┘
       │
       │ 5a. Device exists, same owner
       │     → Continue with upsert
       │
       │ 5b. Device exists, different owner
       │     → Throw DEVICE_OWNERSHIP_CONFLICT (409)
       │
       │ 5c. Device doesn't exist
       │     → Continue with insert
       ▼
┌──────────────────────┐
│  Supabase Admin      │
│  UPSERT INTO         │
│  devices_unified     │
│  ON CONFLICT         │
│    (device_id)       │
│    DO UPDATE         │
└──────┬───────────────┘
       │ 6. Upsert successful
       ▼
┌──────────────────────┐
│  Response            │
│  200 OK              │
│  {                   │
│    message: "...",   │
│    device: {...}     │
│  }                   │
└──────────────────────┘
```

## 4. API Design

### 4.1 Endpoints

#### POST /api/v1/devices/register

**Descripción:** Registra un nuevo dispositivo o actualiza uno existente (upsert)

**Autenticación:** JWT de usuario requerido (Authorization: Bearer token)

**Request Body:**

```typescript
{
  device_id: string;           // Required, alphanumeric + hyphens/underscores
  device_type: 'laptop' | 'tv' | 'tablet' | 'phone' | 'other';  // Required
  device_name?: string;        // Optional, default: "{device_type}-{device_id_prefix}"
  owner_user_id?: string;      // Optional, default: authenticated user ID
  child_profile_id?: string | null;     // Optional
  organization_id?: string | null;      // Optional
  storage_mode?: 'local' | 'cloud' | 'hybrid';  // Optional, default: 'cloud'
  metadata?: Record<string, any>;       // Optional
  agent_version?: string;      // Optional
  os_info?: string;            // Optional
  hardware_info?: Record<string, any>;  // Optional
}
```

**Response (200 OK):**

```typescript
{
  message: "Device registered successfully",
  device: {
    id: string;                // UUID
    device_id: string;
    device_type: string;
    device_name: string | null;
    owner_id: string;
    child_profile_id: string | null;
    organization_id: string | null;
    storage_mode: 'local' | 'cloud' | 'hybrid';
    status: 'online' | 'offline' | 'locked' | 'suspended';
    last_heartbeat: string | null;
    last_ip_address: string | null;
    metadata: Record<string, any>;
    agent_version: string | null;
    os_info: string | null;
    hardware_info: Record<string, any> | null;
    created_at: string;
    updated_at: string;
  }
}
```

**Error Responses:**

- `400 Bad Request`: Validation error (invalid device_id, device_type, etc.)
- `401 Unauthorized`: Missing or invalid JWT token
- `403 Forbidden`: Attempting to register device for another user
- `409 Conflict`: Device already registered to another user
- `500 Internal Server Error`: Database error

#### GET /api/v1/devices/list

**Descripción:** Lista todos los dispositivos del usuario autenticado

**Autenticación:** JWT de usuario requerido

**Query Parameters:**

```typescript
{
  status?: 'online' | 'offline' | 'locked' | 'suspended';
  device_type?: 'laptop' | 'tv' | 'tablet' | 'phone' | 'other';
  limit?: number;    // 1-100, default 50
  offset?: number;   // default 0
}
```

**Response (200 OK):**

```typescript
{
  devices: Array<DeviceRecord>;
  count: number;
  limit: number;
  offset: number;
}
```

#### GET /api/v1/devices/:device_id

**Descripción:** Obtiene un dispositivo específico por device_id

**Autenticación:** JWT de usuario requerido

**Response (200 OK):**

```typescript
{
  device: DeviceRecord;
}
```

**Error Responses:**

- `401 Unauthorized`: Missing or invalid JWT token
- `404 Not Found`: Device not found or not owned by user

#### PATCH /api/v1/devices/:id/storage-mode

**Descripción:** Actualiza el storage_mode de un dispositivo

**Autenticación:** JWT de usuario requerido

**Request Body:**

```typescript
{
  storage_mode: 'local' | 'cloud' | 'hybrid';
}
```

**Response (200 OK):**

```typescript
{
  ok: true,
  success: true,
  storage_mode: string;
  device: DeviceRecord;
}
```

## 5. Security Design

### 5.1 Authentication Flow

```
┌─────────────┐
│   Client    │
└──────┬──────┘
       │
       │ 1. User logs in via Supabase Auth
       │    → Receives user JWT (signed by Supabase)
       ▼
┌──────────────────────┐
│  Supabase Auth       │
│  - Generate JWT      │
│  - Payload:          │
│    { sub: user_id,   │
│      role: "user" }  │
└──────┬───────────────┘
       │ 2. JWT token returned
       ▼
┌──────────────────────┐
│  Client stores JWT   │
│  - localStorage or   │
│  - httpOnly cookie   │
└──────┬───────────────┘
       │
       │ 3. Device registration request
       │    Authorization: Bearer <jwt>
       ▼
┌──────────────────────┐
│  requireAuth         │
│  Middleware          │
│  - Extract token     │
│  - Verify signature  │
│  - Check expiration  │
│  - Call getUser()    │
└──────┬───────────────┘
       │ 4. JWT valid
       │    req.user = { id: "...", ... }
       ▼
┌──────────────────────┐
│  Route Handler       │
│  - Access req.user   │
│  - Validate ownership│
└──────────────────────┘
```

### 5.2 Row Level Security (RLS)

**Policy Name:** `users_select_own_devices`

```sql
CREATE POLICY users_select_own_devices ON devices_unified
  FOR SELECT
  USING (owner_id = auth.uid());
```

**Enforcement Strategy:**

- **INSERT/UPDATE:** Backend usa `supabaseAdmin` (service_role) que bypasses RLS
- **SELECT:** Frontend/queries del usuario usan cliente autenticado con RLS enforced
- **Ownership Validation:** Backend valida ownership manualmente antes de upsert

**Rationale:**

- RLS previene que un usuario vea dispositivos de otro usuario
- service_role permite al backend realizar upserts sin restricciones de RLS
- Validación manual en backend previene ownership conflicts

### 5.3 Input Validation

**Zod Schema Validation:**

```typescript
const DeviceRegistrationSchema = z.object({
  device_id: z
    .string()
    .min(1)
    .max(255)
    .regex(/^[a-zA-Z0-9_-]+$/), // Alphanumeric, hyphens, underscores only

  device_type: z.enum(['laptop', 'tv', 'tablet', 'phone', 'other']),

  storage_mode: z.enum(['local', 'cloud', 'hybrid']).optional(),

  owner_user_id: z
    .string()
    .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
    .optional(),

  // ... other fields
});
```

**Validation Strategy:**

1. Zod schema validates request body structure and types
2. Middleware validates JWT signature and expiration
3. Service layer validates ownership conflicts
4. Database enforces constraints (enums, foreign keys, unique)

## 6. Error Handling

### 6.1 Error Codes

| Error Code                  | HTTP Status | Description                                    | Recovery                       |
| --------------------------- | ----------- | ---------------------------------------------- | ------------------------------ |
| `VALIDATION_ERROR`          | 400         | Invalid request body or query params           | Fix input and retry            |
| `UNAUTHORIZED`              | 401         | Missing or invalid JWT token                   | Re-authenticate                |
| `FORBIDDEN`                 | 403         | Attempting to register device for another user | Use correct user credentials   |
| `DEVICE_NOT_FOUND`          | 404         | Device not found or not owned by user          | Check device_id                |
| `DEVICE_OWNERSHIP_CONFLICT` | 409         | Device already registered to another user      | Use different device_id        |
| `DATABASE_ERROR`            | 500         | Supabase/Postgres error                        | Retry with exponential backoff |
| `INTERNAL_ERROR`            | 500         | Unexpected server error                        | Contact support                |

### 6.2 Error Response Format

```typescript
{
  error: string;    // Error code (e.g., "DEVICE_OWNERSHIP_CONFLICT")
  message: string;  // Human-readable description
  details?: any;    // Optional additional context (validation errors, etc.)
}
```

### 6.3 DeviceRegistrationError Class

```typescript
class DeviceRegistrationError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = 'DeviceRegistrationError';
  }
}
```

**Usage:**

```typescript
throw new DeviceRegistrationError(
  'DEVICE_OWNERSHIP_CONFLICT',
  'Device abc123 is already registered to another user',
  409
);
```

## 7. Implementation Details

### 7.1 Upsert Logic

**SQL Query (Supabase):**

```typescript
await supabaseAdmin
  .from('devices_unified')
  .upsert(deviceData, {
    onConflict: 'device_id',
    ignoreDuplicates: false, // Always update on conflict
  })
  .select()
  .single();
```

**Behavior:**

- Si `device_id` NO existe → INSERT nuevo row
- Si `device_id` existe → UPDATE row existente
- Si ownership conflict detectado antes → throw 409 error

**Idempotency:**

- Múltiples requests con mismo `device_id` + `owner_id` → mismo resultado
- Cliente puede retry sin crear duplicados
- `last_heartbeat` se actualiza en cada registro

### 7.2 Ownership Validation

```typescript
// Check for ownership conflict BEFORE upsert
const { data: existingDevice } = await supabaseAdmin
  .from('devices_unified')
  .select('id, owner_id, device_id')
  .eq('device_id', input.device_id)
  .single();

if (existingDevice && existingDevice.owner_id !== ownerId) {
  throw new DeviceRegistrationError(
    'DEVICE_OWNERSHIP_CONFLICT',
    `Device ${input.device_id} is already registered to another user`,
    409
  );
}
```

### 7.3 Storage Mode Configuration

**Default Behavior:**

- Si `storage_mode` no se proporciona → default `'cloud'`
- Device agent puede especificar modo en registration
- Modo puede cambiar después vía `PATCH /:id/storage-mode`

**Storage Mode Semantics (PLANIFICADO):**

- `local`: Datos solo en device (SQLite local)
- `cloud`: Telemetría directa a Supabase
- `hybrid`: Buffer local + sync periódica a cloud

**Nota:** La lógica diferencial de storage NO está implementada aún (2026-08-31). El campo se guarda en DB pero no cambia el comportamiento del sistema.

### 7.4 Metadata Handling

**Flexible JSONB Schema:**

```typescript
metadata: {
  battery_level?: number;
  last_sync?: string;
  custom_field?: any;
  // ... any other fields
}
```

**Merge Strategy:**

```typescript
const deviceData = {
  // ... other fields
  metadata: input.metadata || {},
};
```

**No validation:** Metadata se acepta tal cual (flexible schema para extensibilidad)

## 8. Testing Strategy

### 8.1 Unit Tests

**Target:** `services/deviceRegistration.ts`

```typescript
describe('registerDevice', () => {
  it('should register new device with valid data');
  it('should update existing device (same owner)');
  it('should reject device owned by another user (409)');
  it('should default storage_mode to "cloud"');
  it('should validate device_type enum');
  it('should assign owner_id from authenticated user');
});
```

### 8.2 Integration Tests

**Target:** `routes/devices-unified.ts`

```typescript
describe('POST /api/v1/devices/register', () => {
  it('should return 201 with valid JWT and data');
  it('should return 401 without Authorization header');
  it('should return 400 with invalid device_id format');
  it('should return 409 when device belongs to another user');
  it('should support idempotent registration (upsert)');
});
```

### 8.3 E2E Tests

**Scenarios:**

1. User A registers device → success
2. User B attempts to register same device → 409 error
3. User A re-registers same device → 200 OK (upsert)
4. Device sends heartbeat with Device JWT → 200 OK
5. RLS enforcement: User A can't see User B's devices

**Test Files:**

- `tests/integration/p0-devices.test.ts` (existente)
- `tests/devices-http.test.ts` (existente)
- `scripts/testing/rls-verification.ts` (existente)

## 9. Performance Considerations

### 9.1 Database Indexes

```sql
-- Existing indexes for query optimization
CREATE INDEX idx_devices_unified_owner_id ON devices_unified(owner_id);
CREATE INDEX idx_devices_unified_device_type ON devices_unified(device_type);
CREATE INDEX idx_devices_unified_status ON devices_unified(status);
CREATE INDEX idx_devices_unified_storage_mode ON devices_unified(storage_mode);
```

**Query Performance:**

- `SELECT * WHERE owner_id = ?` → indexed, fast
- `SELECT * WHERE device_id = ?` → unique constraint, fast
- `SELECT * WHERE owner_id = ? AND status = ?` → composite scan, acceptable

### 9.2 Response Time Requirements

- Registration endpoint: **< 500ms** (p95)
- RLS policy check: **< 10ms** overhead
- Upsert operation: **atomic** (single SQL statement)

### 9.3 Connection Pooling

**Supabase Client Configuration:**

```typescript
// Automatic connection pooling via Supabase client
// Default: 10 connections per service_role client
// Max: configurable in Supabase dashboard
```

## 10. Migration Strategy

### 10.1 Legacy Endpoints

**Mantener compatibilidad temporal:**

| Legacy Endpoint                       | Unified Endpoint                | Status    |
| ------------------------------------- | ------------------------------- | --------- |
| `POST /api/v1/child-devices/register` | `POST /api/v1/devices/register` | Deprecado |
| `POST /api/v1/smart-tv/pair`          | `POST /api/v1/devices/register` | Deprecado |
| `GET /api/v1/child-devices/list`      | `GET /api/v1/devices/list`      | Deprecado |

**Mapping Strategy:**

```typescript
// Legacy endpoint wrapper
router.post('/child-devices/register', async (req, res) => {
  // Map legacy fields to unified schema
  const unifiedPayload = mapLegacyChildDeviceFields(req.body);

  // Delegate to unified endpoint
  return registerDevice(unifiedPayload, req.user.id);
});
```

### 10.2 Data Migration

**NO automática:** Las tablas legacy (`devices`, `child_devices`, `smart_tv_devices`) fueron convertidas a **vistas** sobre `devices_unified` en la migración `20260827000002_drop_legacy_tables.sql`.

**Estado actual:**

- `devices_unified` es la única tabla física
- Vistas legacy proporcionan compatibilidad de lectura
- NO hay triggers de escritura (INSERT/UPDATE/DELETE bloqueados en vistas)

## 11. Monitoring & Observability

### 11.1 Logging

**Winston Logger:**

```typescript
logger.info('[Device Registration] Device registered', {
  device_id: device.device_id,
  user_id: userId,
  device_type: device.device_type,
  storage_mode: device.storage_mode,
});
```

**Log Levels:**

- `info`: Successful operations
- `warn`: Deprecation warnings (legacy endpoints)
- `error`: Database errors, ownership conflicts

### 11.2 Audit Trail

**Audit Events:**

```typescript
auditLogger.log({
  event_type: 'device_register',
  user_id: userId,
  device_id: input.device_id,
  metadata: {
    device_type: input.device_type,
    storage_mode: input.storage_mode,
  },
  timestamp: new Date().toISOString(),
});
```

### 11.3 Metrics (Future)

- Total devices registered (counter)
- Registration errors by type (counter)
- Registration latency (histogram)
- Active devices by storage_mode (gauge)

## 12. Future Enhancements

### 12.1 Planned Features

1. **Device Pairing via QR Code**
   - Generate QR code with registration token
   - Scan QR to automatically register device
   - Time-limited pairing tokens

2. **Device Migration Between Users**
   - Transfer device ownership with authorization
   - Audit trail for ownership changes
   - Notification to both parties

3. **Automatic Device Classification**
   - ML-based device type detection from metadata
   - Hardware fingerprinting
   - OS version detection

4. **Device Health Score**
   - Battery health tracking
   - Last heartbeat freshness
   - Agent version compliance
   - Storage quota usage

5. **Bulk Device Registration**
   - Organization-level batch imports
   - CSV upload for device provisioning
   - Validation before commit

### 12.2 Storage Mode Implementation

**Actual (2026-08-31):** El campo `storage_mode` se valida y guarda en DB, pero NO hay lógica diferencial implementada.

**Futuro:** Implementar lógica en `device-agent/` y `server/services/`:

- `local`: Agent escribe solo a SQLite local, NO envía telemetría a server
- `cloud`: Agent envía telemetría directa a Supabase (comportamiento actual)
- `hybrid`: Agent usa SQLite como buffer + sync cada 15min a Supabase

## 13. Dependencies

### 13.1 Runtime Dependencies

- **Express.js**: HTTP server framework
- **Zod**: Request validation
- **@supabase/supabase-js**: Supabase client
- **winston** or **pino**: Logging
- **ioredis**: Redis client (opcional para heartbeats)

### 13.2 Environment Variables

```bash
# Required
DATABASE_URL=postgresql://...
SUPABASE_URL=https://...
SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
DEVICE_JWT_SECRET=...

# Optional
REDIS_URL=redis://...
PORT=3002
```

### 13.3 Database Migrations

**Required Migration:**

- `supabase/migrations/20260827000001_create_devices_unified.sql`
  - Creates `devices_unified` table
  - Adds RLS policy `users_select_own_devices`
  - Creates indexes

**Optional Migration:**

- `supabase/migrations/20260827000002_drop_legacy_tables.sql`
  - Converts legacy tables to views
  - Adds migration audit log

## 14. Revision History

| Date       | Version | Author   | Changes                 |
| ---------- | ------- | -------- | ----------------------- |
| 2026-09-01 | 1.0     | AI Agent | Initial design document |

---

**End of Design Document**
