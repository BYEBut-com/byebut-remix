# ByeBut Device API Documentation

Referencia técnica completa de todos los endpoints de dispositivos disponibles en el backend Express.

## Base URL

````Development: [http://localhost:3001](http://localhost:3001)
Staging:      [https://staging-api.byebut.com](https://staging-api.byebut.com)
Production:   [https://api.byebut.com](https://api.byebut.com)

```text
## Authentication

Todos los endpoints requieren una de dos formas de autenticación:

### 1. Device Authentication (Device Agent)

```http
Authorization: Bearer <device_jwt_token>

Donde <device_jwt_token> es el JWT recibido en /register

```text
Payload del JWT:

```json
{
  "device_id": "d4fb3c5a-8b19-...",
  "device_uuid": "550e8400-e29b-41d4-a716-446655440000",
  "issuer": "byebut-backend",
  "audience": "byebut-device",
  "iat": 1693123200,
  "exp": 1725659200
}

```text
### 2. Parent Authentication (Landing UI)

```http
Authorization: Bearer <parent_jwt_token>

Donde <parent_jwt_token> viene de Supabase Auth

```text
---

## Endpoints

### 1. Device Registration

Registra un nuevo dispositivo con el backend.

```http
POST /api/child-devices/register
Content-Type: application/json

{
  "device_name": "iPad de Juan",
  "platform": "ios",
  "registration_code": "ABC123XYZ"
}

```text
#### Response: 201 Created

```json
{
  "device_id": "d4fb3c5a-8b19-4a1c-b9e3-7c2a1f8b0c9d",
  "device_uuid": "550e8400-e29b-41d4-a716-446655440000",
  "device_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJkZXZpY2VfaWQiOiJkNGZiM2M1YS04YjE5LTRhMWMtYjllMy03YzJhMWY4YjBjOWQiLCJkZXZpY2VfdXVpZCI6IjU1MGU4NDAwLWUyOWItNDFkNC1hNzE2LTQ0NjY1NTQ0MDAwMCIsImlzc3VlciI6ImJ5ZWJ1dC1iYWNrZW5kIiwiYXVkaWVuY2UiOiJieWVidXQtZGV2aWNlIiwiaWF0IjoxNjkzMTIzMjAwLCJleHAiOjE3MjU2NTkyMDB9.SIGNATURE"
}

```text
#### Response: 400 Bad Request

```json
{
  "message": "Invalid registration_code"
}

```text
Errores posibles:

- `invalid_platform` — Platform no en [windows, mac, android, ios]
- `missing_registration_code` — registration_code vacío o no proporcionado
- `expired_registration_code` — Código expiró (>30 minutos)
- `invalid_registration_code` — Código no existe o ya fue usado

---

### 2. Device Heartbeat

Envía heartbeat periódico con telemetría y firma Ed25519.

```http
POST /api/child-devices/{device_id}/heartbeat
Authorization: Bearer <device_jwt_token>
Content-Type: application/json

{
  "device_id": "d4fb3c5a-8b19-4a1c-b9e3-7c2a1f8b0c9d",
  "timestamp": "2026-08-29T10:30:45.123Z",
  "nonce": "a1b2c3d4e5f6...7890abcdef (64 hex chars)",
  "device_signature": "signature_hex_string_128_chars",
  "telemetry": {
    "cpu_usage": 45.2,
    "memory_usage": 62.1,
    "active_apps": ["chrome.exe", "vscode.exe"]
  }
}

```text
#### Response: 200 OK

```json
{
  "heartbeat_id": "hb_9c8b7a6f5e4d3c2b1a0f",
  "new_unlock_token": "token_xyz_updated",
  "rules": [
    {
      "id": "rule_1",
      "type": "screen_time_limit",
      "params": {
        "max_hours_per_day": 2,
        "bedtime_start": "22:00",
        "bedtime_end": "08:00"
      }
    }
  ]
}

```text

```json
{
  "message": "Timestamp skew too large"
}

```text
Errores posibles:

- `timestamp_skew_too_large` — | now - timestamp | > 60 segundos
- `invalid_nonce_format` — Nonce no es 64 hex characters
- `nonce_already_used` — Nonce usado en últimos 5 minutos (replay protection)

#### Response: 401 Unauthorized

```json
{
  "message": "Invalid JWT"
}

```text
Errores posibles:

- `invalid_jwt` — Token JWT inválido o expirado
- `invalid_signature` — Ed25519 signature no verifica
- `missing_public_key` — Device no tiene public key en DB

#### Response: 429 Too Many Requests

```json
{
  "message": "Too many heartbeats (max 10 per 60 seconds)"
}

```text
---

### 3. Get Enforcement Rules

Obtiene las reglas de enforcement aplicadas al dispositivo.

```http
GET /api/enforcement/rules?device_id={device_id}
Authorization: Bearer <device_jwt_token>

```text

```json
{
  "rules": [
    {
      "id": "rule_screen_time",
      "type": "screen_time_limit",
      "enabled": true,
      "params": {
        "max_hours_per_day": 2,
        "start_time": "08:00",
        "end_time": "22:00"
      }
    },
    {
      "id": "rule_bedtime",
      "type": "bedtime_block",
      "enabled": true,
      "params": {
        "start": "22:00",
        "end": "08:00"
      }
    }
  ]
}

```text

```json
{
  "message": "Unauthorized"
}

```text
---

### 4. Get Pending Commands

Obtiene comandos pendientes para ejecutar en el dispositivo.

```http
GET /api/child-devices/{device_id}/commands
Authorization: Bearer <device_jwt_token>

```text

```json
{
  "commands": [
    {
      "id": "cmd_abc123",
      "type": "pause",
      "params": {
        "reason": "Screen time limit exceeded"
      },
      "created_at": "2026-08-29T10:25:00Z",
      "retry_count": 0
    },
    {
      "id": "cmd_def456",
      "type": "update_rules",
      "params": {
        "rules": [...]
      }
    }
  ]
}

```text
---

### 5. Acknowledge Command

Reconoce la ejecución de un comando.

```http
POST /api/child-devices/{device_id}/commands/{command_id}/ack
Authorization: Bearer <device_jwt_token>
Content-Type: application/json

{
  "status": "success",
  "message": "Command executed successfully"
}

```text
Valores válidos para `status`: `success`, `failed`


```json
{
  "ok": true,
  "status": "acked"
}

```text
#### Response: 404 Not Found

```json
{
  "message": "Command not found"
}

```text
---

### 6. List Child Devices (Parent)

Lista todos los dispositivos del padre autenticado.

```http
GET /api/child-devices/list
Authorization: Bearer <parent_jwt_token>

```text

```json
{
  "devices": [
    {
      "device_id": "d4fb3c5a-8b19-4a1c-b9e3-7c2a1f8b0c9d",
      "device_uuid": "550e8400-e29b-41d4-a716-446655440000",
      "device_name": "iPad de Juan",
      "platform": "ios",
      "status": "active",
      "last_heartbeat": "2026-08-29T10:35:12Z",
      "created_at": "2026-08-27T14:20:00Z",
      "updated_at": "2026-08-29T10:35:12Z"
    },
    {
      "device_id": "e5fc4d6b-9c2a-5b2d-c0f4-8d3b2g9d1e0e",
      "device_uuid": "660f9511-f30c-52e5-b827-557766551111",
      "device_name": "Laptop de María",
      "platform": "windows",
      "status": "active",
      "last_heartbeat": "2026-08-29T10:33:45Z",
      "created_at": "2026-08-28T09:15:00Z",
      "updated_at": "2026-08-29T10:33:45Z"
    }
  ]
}

```text

```json
{
  "message": "Unauthorized"
}

```text
---

### 7. Get Device Details (Parent)

Obtiene detalles de un dispositivo específico.

```http
GET /api/child-devices/{device_id}
Authorization: Bearer <parent_jwt_token>

```text

```json
{
  "device": {
    "device_id": "d4fb3c5a-8b19-4a1c-b9e3-7c2a1f8b0c9d",
    "device_uuid": "550e8400-e29b-41d4-a716-446655440000",
    "device_name": "iPad de Juan",
    "platform": "ios",
    "device_type": "ios",
    "status": "active",
    "locked": false,
    "last_heartbeat": "2026-08-29T10:35:12Z",
    "last_telemetry": {
      "cpu_usage": 45.2,
      "memory_usage": 62.1,
      "active_apps": ["safari", "messages"]
    },
    "created_at": "2026-08-27T14:20:00Z",
    "updated_at": "2026-08-29T10:35:12Z"
  }
}

```text

```json
{
  "message": "Device not found"
}

```text
---

### 8. Pause Device (Parent)

Pausa un dispositivo (bloquea acceso a internet).

```http
POST /api/child-devices/{device_id}/pause
Authorization: Bearer <parent_jwt_token>
Content-Type: application/json

{
  "reason": "Screen time limit exceeded"
}

```text

```json
{
  "ok": true,
  "status": "paused"
}

```text

```json
{
  "message": "Device not found"
}

```text
---

### 9. Resume Device (Parent)

Reanuda un dispositivo pausado.

```http
POST /api/child-devices/{device_id}/resume
Authorization: Bearer <parent_jwt_token>
Content-Type: application/json

{}

```text

```json
{
  "ok": true,
  "status": "active"
}

```text

```json
{
  "message": "Device not found"
}

```text
---

### 10. Delete Device (Parent)

Elimina/desvincula un dispositivo de la cuenta del padre.

```http
DELETE /api/child-devices/{device_id}
Authorization: Bearer <parent_jwt_token>

```text

```json
{
  "ok": true,
  "message": "Device deleted"
}

```text

```json
{
  "message": "Device not found"
}

```text
---

## Error Codes

| Code | Meaning      | Solution                                   |
| ---- | ------------ | ------------------------------------------ |
| 400  | Bad Request  | Verifica validación de input (schema Zod)  |
| 401  | Unauthorized | Verifica JWT y firma Ed25519               |
| 404  | Not Found    | Verifica que el resource existe            |
| 429  | Rate Limited | Espera 60 segundos antes de reintentar     |
| 500  | Server Error | Contacta soporte, incluye error ID del log |

---

## Rate Limiting

Heartbeats están limitados a:

- **Max**: 10 por dispositivo
- **Window**: 60 segundos

Respuesta cuando se excede:

```json
{
  "status": 429,
  "message": "Too many requests",
  "retry_after": 30
}

```text
---

## Data Models

### Device

```typescript
interface Device {
  device_id: string; // UUID único
  device_uuid: string; // UUID del dispositivo
  user_id: string; // FK a parent user
  device_name: string; // Nombre legible (e.g., "iPad de Juan")
  platform: Platform; // windows | mac | android | ios
  device_type: string; // Tipo de dispositivo
  status: DeviceStatus; // active | paused | offline
  locked: boolean; // ¿Está bloqueado?
  last_heartbeat: ISO8601; // Último heartbeat recibido
  last_telemetry: Telemetry; // Última telemetría
  public_key: string; // Ed25519 public key (hex)
  created_at: ISO8601;
  updated_at: ISO8601;
}

type Platform = 'windows' | 'mac' | 'android' | 'ios';
type DeviceStatus = 'active' | 'paused' | 'offline';

interface Telemetry {
  cpu_usage: number; // 0-100 porcentaje
  memory_usage: number; // 0-100 porcentaje
  active_apps: string[]; // Apps activas
}

```text
### Command

```typescript
interface Command {
  id: string; // command ID
  device_id: string; // Device a la que va
  type: CommandType; // pause | resume | update_rules | etc.
  params: Record<string, any>; // Parámetros específicos del comando
  status: CommandStatus; // pending | executed | failed
  created_at: ISO8601;
  executed_at: ISO8601 | null;
  retry_count: number;
  last_error: string | null;
}

type CommandType = 'pause' | 'resume' | 'update_rules' | 'restart';
type CommandStatus = 'pending' | 'executing' | 'executed' | 'failed';

```text
### Rule

```typescript
interface Rule {
  id: string;
  device_id: string;
  type: RuleType;
  enabled: boolean;
  params: Record<string, any>;
  created_at: ISO8601;
  updated_at: ISO8601;
}

type RuleType = 'screen_time_limit' | 'bedtime_block' | 'app_block' | 'content_filter' | 'geofence';

```text
---

## Examples

### Complete Registration Flow

```bash
# 1. Register device

curl -X POST [http://localhost:3001/api/child-devices/register](http://localhost:3001/api/child-devices/register) \
  -H "Content-Type: application/json" \
  -d '{
    "device_name": "Mi iPad",
    "platform": "ios",
    "registration_code": "ABC123"
  }'

#
# {
#   "device_id": "d4fb3c5a-8b19-...",
#   "device_token": "eyJhbGc..."
# }

# 2. Send heartbeat

curl -X POST [http://localhost:3001/api/child-devices/d4fb3c5a-8b19-.../heartbeat](http://localhost:3001/api/child-devices/d4fb3c5a-8b19-.../heartbeat) \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
  -d '{
    "device_id": "d4fb3c5a-8b19-...",
    "timestamp": "2026-08-29T10:30:45Z",
    "nonce": "a1b2c3d4...",
    "device_signature": "...",
    "telemetry": {
      "cpu_usage": 45.2,
      "memory_usage": 62.1,
      "active_apps": []
    }
  }'

#
#   "heartbeat_id": "hb_...",
#   "new_unlock_token": "...",
#   "rules": [...]

# 3. Get pending commands

curl -X GET [http://localhost:3001/api/child-devices/d4fb3c5a-8b19-.../commands](http://localhost:3001/api/child-devices/d4fb3c5a-8b19-.../commands) \
  -H "Authorization: Bearer eyJhbGc..."

# 4. Acknowledge command

curl -X POST [http://localhost:3001/api/child-devices/d4fb3c5a-8b19-.../commands/cmd_xyz/ack](http://localhost:3001/api/child-devices/d4fb3c5a-8b19-.../commands/cmd_xyz/ack) \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
  -d '{"status": "success"}'

```text
---

## References

- [Integration Guide](./INTEGRATION_GUIDE.md)
- [E2E Testing](./TESTING_E2E.md)
- [Security Testing](./TESTING_E2E.md#security-tests)

---

**Last Updated**: 2026-08-29
**API Version**: 1.0
**Maintained by**: ByeBut Dev Team
````
