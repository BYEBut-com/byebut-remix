# API_CONTRACT.md — ByeBut PWA + Flutter

**Última actualización:** 2026-09-02  
**Status:** Versión 1.0 (source of truth para PWA + Flutter Teams)

---

## Visión General

Endpoint único (https://api.byebut.com o http://localhost:3002 en dev) para:
- PWA (Next.js) — Dashboard del padre
- Flutter — App nativa iOS/Android
- Device Agent (Python) — Heartbeat remoto

Ambos clientes usan **JWT Device** para autenticar requests.

---

## 1. Autenticación

### 1.1 POST /auth/signup
**Descripción:** Registrar nuevo usuario (padre/madre)

**Request:**
\\\json
{
  "email": "padre@example.com",
  "password": "SecurePass123!",
  "name": "Juan Pérez"
}
\\\

**Response (201):**
\\\json
{
  "user_id": "uuid-user-xxx",
  "email": "padre@example.com",
  "jwt_token": "eyJhbGc...",
  "expires_in": 3600
}
\\\

**Errors:**
- 400: \{ "error": "Email already registered", "code": "EMAIL_EXISTS" }\
- 400: \{ "error": "Password too weak", "code": "WEAK_PASSWORD" }\
- 500: \{ "error": "Internal server error", "code": "SIGNUP_ERROR" }\

---

### 1.2 POST /auth/login
**Descripción:** Iniciar sesión usuario existente

**Request:**
\\\json
{
  "email": "padre@example.com",
  "password": "SecurePass123!"
}
\\\

**Response (200):**
\\\json
{
  "user_id": "uuid-user-xxx",
  "jwt_token": "eyJhbGc...",
  "expires_in": 3600
}
\\\

**Errors:**
- 401: \{ "error": "Invalid credentials", "code": "AUTH_FAILED" }\
- 429: \{ "error": "Too many login attempts", "code": "RATE_LIMITED" }\

---

### 1.3 POST /auth/refresh
**Descripción:** Renovar JWT expirado

**Request:**
\\\json
{
  "refresh_token": "eyJhbGc..."
}
\\\

**Response (200):**
\\\json
{
  "jwt_token": "eyJhbGc...",
  "expires_in": 3600
}
\\\

**Errors:**
- 401: \{ "error": "Invalid refresh token", "code": "TOKEN_EXPIRED" }\

---

## 2. Dispositivos (Device Agent + Mobile)

### 2.1 POST /devices/register
**Descripción:** Registrar nuevo device (device agent en laptop/TV, o app móvil)

**Headers:**
\\\
Authorization: Bearer {user_jwt}
Content-Type: application/json
\\\

**Request:**
\\\json
{
  "device_id": "uuid-device-xxx",
  "device_type": "phone|tablet|computer|smart_tv|console",
  "device_name": "Mi iPhone",
  "storage_mode": "local|cloud|hybrid"
}
\\\

**Response (201):**
\\\json
{
  "id": "uuid-db-id",
  "device_id": "uuid-device-xxx",
  "device_type": "phone",
  "device_name": "Mi iPhone",
  "user_id": "uuid-user-xxx",
  "storage_mode": "cloud",
  "jwt_token": "eyJhbGc...",
  "jwt_expires_in": 86400,
  "created_at": "2026-09-02T10:00:00Z",
  "last_heartbeat": null
}
\\\

**Errors:**
- 400: \{ "error": "Invalid device_type", "code": "VALIDATION_ERROR" }\
- 401: \{ "error": "Unauthorized", "code": "INVALID_JWT" }\
- 409: \{ "error": "Device already exists", "code": "DEVICE_EXISTS" }\

---

### 2.2 POST /devices/heartbeat
**Descripción:** Enviar señal de vida del device (cada 5 min)

**Headers:**
\\\
Authorization: Bearer {device_jwt}
Content-Type: application/json
\\\

**Request:**
\\\json
{
  "timestamp": "2026-09-02T10:05:00Z",
  "battery_level": 85,
  "wifi_connected": true,
  "location": {
    "latitude": -34.603,
    "longitude": -58.381
  },
  "telemetry": {
    "cpu_usage": 25,
    "memory_usage": 60
  }
}
\\\

**Response (200):**
\\\json
{
  "status": "ok",
  "device_id": "uuid-device-xxx",
  "server_time": "2026-09-02T10:05:01Z",
  "next_heartbeat_interval": 300
}
\\\

**Errors:**
- 401: \{ "error": "Device JWT expired", "code": "JWT_EXPIRED" }\
- 404: \{ "error": "Device not found", "code": "DEVICE_NOT_FOUND" }\

---

### 2.3 GET /devices
**Descripción:** Listar todos los devices del usuario

**Headers:**
\\\
Authorization: Bearer {user_jwt}
\\\

**Response (200):**
\\\json
{
  "devices": [
    {
      "id": "uuid-db-id",
      "device_id": "uuid-device-xxx",
      "device_type": "phone",
      "device_name": "Mi iPhone",
      "storage_mode": "cloud",
      "created_at": "2026-09-02T10:00:00Z",
      "last_heartbeat": "2026-09-02T10:05:00Z",
      "status": "online"
    }
  ],
  "count": 1
}
\\\

---

### 2.4 GET /devices/:device_id
**Descripción:** Obtener detalles de un device específico

**Headers:**
\\\
Authorization: Bearer {user_jwt}
\\\

**Response (200):**
\\\json
{
  "id": "uuid-db-id",
  "device_id": "uuid-device-xxx",
  "device_type": "phone",
  "device_name": "Mi iPhone",
  "user_id": "uuid-user-xxx",
  "storage_mode": "cloud",
  "metadata": {
    "os_version": "iOS 17.0",
    "app_version": "1.0.0"
  },
  "created_at": "2026-09-02T10:00:00Z",
  "last_heartbeat": "2026-09-02T10:05:00Z",
  "status": "online"
}
\\\

---

### 2.5 DELETE /devices/:device_id
**Descripción:** Eliminar/desregistrar un device

**Headers:**
\\\
Authorization: Bearer {user_jwt}
\\\

**Response (200):**
\\\json
{
  "status": "deleted",
  "device_id": "uuid-device-xxx"
}
\\\

---

## 3. Dashboard (PWA + Flutter)

### 3.1 GET /dashboard/summary
**Descripción:** Resumen del estado (padres ven esto)

**Headers:**
\\\
Authorization: Bearer {user_jwt}
\\\

**Response (200):**
\\\json
{
  "children_count": 2,
  "devices_online": 3,
  "alerts_pending": 1,
  "last_update": "2026-09-02T10:05:00Z"
}
\\\

---

### 3.2 GET /dashboard/alerts
**Descripción:** Alertas del usuario

**Query params:**
\\\
?limit=20&offset=0&status=pending|all
\\\

**Headers:**
\\\
Authorization: Bearer {user_jwt}
\\\

**Response (200):**
\\\json
{
  "alerts": [
    {
      "id": "uuid-alert-xxx",
      "type": "high_screen_time|inappropriate_content|location_alert|app_blocked",
      "severity": "low|medium|high|critical",
      "message": "Screen time exceeded limit",
      "device_id": "uuid-device-xxx",
      "timestamp": "2026-09-02T09:50:00Z",
      "acknowledged": false
    }
  ],
  "count": 1,
  "total": 1
}
\\\

---

### 3.3 POST /dashboard/alerts/:alert_id/acknowledge
**Descripción:** Marcar alerta como leída

**Headers:**
\\\
Authorization: Bearer {user_jwt}
\\\

**Request:**
\\\json
{
  "action": "acknowledged|dismissed|snoozed",
  "snooze_minutes": 30
}
\\\

**Response (200):**
\\\json
{
  "status": "acknowledged",
  "alert_id": "uuid-alert-xxx"
}
\\\

---

## 4. Hijos/Niños (Control Parental)

### 4.1 GET /children
**Descripción:** Listar todos los hijos del usuario

**Headers:**
\\\
Authorization: Bearer {user_jwt}
\\\

**Response (200):**
\\\json
{
  "children": [
    {
      "id": "uuid-child-xxx",
      "name": "Lucas",
      "age": 12,
      "profile_picture_url": "https://...",
      "created_at": "2026-09-01T00:00:00Z"
    }
  ],
  "count": 1
}
\\\

---

### 4.2 POST /children
**Descripción:** Agregar un hijo

**Headers:**
\\\
Authorization: Bearer {user_jwt}
Content-Type: application/json
\\\

**Request:**
\\\json
{
  "name": "Lucas",
  "date_of_birth": "2014-03-15",
  "email": "lucas@example.com"
}
\\\

**Response (201):**
\\\json
{
  "id": "uuid-child-xxx",
  "name": "Lucas",
  "age": 12,
  "created_at": "2026-09-02T10:00:00Z"
}
\\\

---

### 4.3 GET /children/:child_id/activity
**Descripción:** Historial de actividad del hijo

**Query params:**
\\\
?days=7&device_id=uuid-device-xxx (opcional)
\\\

**Headers:**
\\\
Authorization: Bearer {user_jwt}
\\\

**Response (200):**
\\\json
{
  "child_id": "uuid-child-xxx",
  "period": "2026-08-26 a 2026-09-02",
  "activity": [
    {
      "date": "2026-09-02",
      "screen_time_minutes": 180,
      "top_apps": ["YouTube", "TikTok", "Instagram"],
      "location": "Casa",
      "sleep_schedule": "22:30 - 07:00"
    }
  ]
}
\\\

---

### 4.4 POST /children/:child_id/restrictions
**Descripción:** Establecer restricciones (horarios, apps, etc.)

**Headers:**
\\\
Authorization: Bearer {user_jwt}
\\\

**Request:**
\\\json
{
  "type": "screen_time|bedtime|app_block|location_geofence",
  "enabled": true,
  "config": {
    "daily_limit_minutes": 120,
    "start_time": "22:00",
    "end_time": "07:00",
    "blocked_apps": ["TikTok", "Instagram"],
    "geofence_radius_meters": 1000
  }
}
\\\

**Response (201):**
\\\json
{
  "id": "uuid-restriction-xxx",
  "type": "screen_time",
  "enabled": true,
  "created_at": "2026-09-02T10:00:00Z"
}
\\\

---

## 5. Telemetría (Device Agent → Backend)

### 5.1 POST /telemetry/report
**Descripción:** Device agent envía telemetría detallada

**Headers:**
\\\
Authorization: Bearer {device_jwt}
Content-Type: application/json
\\\

**Request:**
\\\json
{
  "device_id": "uuid-device-xxx",
  "timestamp": "2026-09-02T10:00:00Z",
  "metrics": {
    "cpu_usage_percent": 25.5,
    "memory_usage_percent": 62.3,
    "disk_usage_percent": 45.0,
    "network_in_bytes": 1024000,
    "network_out_bytes": 512000,
    "open_processes": 42,
    "uptime_seconds": 86400
  },
  "running_apps": [
    {
      "name": "Chrome",
      "package": "com.google.android.chrome",
      "memory_mb": 256,
      "cpu_percent": 5.2
    }
  ],
  "storage_mode": "cloud"
}
\\\

**Response (200):**
\\\json
{
  "status": "recorded",
  "telemetry_id": "uuid-telemetry-xxx",
  "timestamp": "2026-09-02T10:00:01Z"
}
\\\

---

## 6. Errors Globales

Todos los endpoints pueden retornar:

\\\json
{
  "error": "Human-readable message",
  "code": "MACHINE_READABLE_CODE",
  "status": 400,
  "timestamp": "2026-09-02T10:00:00Z"
}
\\\

| Code | Status | Descripción |
|------|--------|-------------|
| VALIDATION_ERROR | 400 | Input inválido |
| INVALID_JWT | 401 | JWT inválido o expirado |
| FORBIDDEN | 403 | Acceso denegado (RLS) |
| NOT_FOUND | 404 | Recurso no existe |
| CONFLICT | 409 | Conflicto (ej: device duplicado) |
| RATE_LIMITED | 429 | Demasiados requests |
| SERVER_ERROR | 500 | Error interno |

---

## 7. Notas de Implementación

### Para PWA (Next.js):
- Usar \xios\ con interceptores para JWT
- localStorage para User JWT
- sessionStorage para Device JWT (si aplica)

### Para Flutter:
- Usar \dio\ con interceptores
- \lutter_secure_storage\ para Device JWT
- \provider\ para state management

### Para Backend:
- Validar con Zod
- Middlewares de auth en todas las rutas
- RLS en Supabase (un user NO ve datos de otro)
- Logs estructurados (winston/pino)

### Timing:
- Device Heartbeat: cada 5 minutos
- JWT User: 1 hora
- JWT Device: 24 horas
- Refresh token: 7 días

