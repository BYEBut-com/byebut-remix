# Contrato de Vinculación (Pairing) y Seguridad de Agentes (ByeBut Remix)

## Visión General

Este documento establece la especificación técnica y de seguridad para el proceso de **registro y vinculación (pairing)** entre el agente de dispositivo nativo (`ByeBut Device Agent`) y el panel de control parental de ByeBut.

---

## 1. Contrato del Flujo de Vinculación (End-to-End Loop)

````[ Agente Nativo (PC/Dispositivo del Menor) ]        [ Servidor Backend Express ]         [ Panel Familiar (Padre Web UI) ]
                     |                                           |                                      |
                     |  1. POST /api/child-devices/register      |                                      |
                     | ----------------------------------------> |                                      |
                     |    { device_name, platform }              |                                      |
                     |                                           |                                      |
                     |  2. Retorna 201 Created                   |                                      |
                     | <---------------------------------------- |                                      |
                     |    { device_id, device_token,             |                                      |
                     |      registration_code: "AB3X7Z" }        |                                      |
                     |                                           |                                      |
       (Muestra código de 6 caracteres                           |                                      |
        prominentemente en pantalla)                             |                                      |
                     |                                           |  3. Padre ingresa "AB3X7Z" en UI       |
                     |                                           | <----------------------------------- |
                     |                                           |     POST /api/child-devices/link-by-code
                     |                                           |     Header: Bearer Parent_JWT        |
                     |                                           |     Body: { registration_code: "AB3X7Z" }
                     |                                           |                                      |
                     |                                           |  4. Validación de TTL (≤ 15 min),     |
                     |                                           |     Asociación a parent_user_id,      |
                     |                                           |     Invalidación (Single-Use -> NULL) |
                     |                                           |                                      |
                     |                                           |  5. Retorna 200 OK + Device Details  |
                     |                                           | -----------------------------------> |
                     |                                           |                                      |
                     |  6. Heartbeat Loop cada 30s               |                                      |
                     | ----------------------------------------> |                                      |
                     |    POST /api/child-devices/:id/heartbeat  |                                      |
                     |    Header: Bearer Device_JWT              |                                      |
                     |                                           |                                      |

```text
---

## 2. Hardening de Seguridad de la Clave de Vinculación

Para prevenir ataques de fuerza bruta y asegurar que la clave de 6 caracteres (~1,000,000 de combinaciones posibles) sea una superficie de ataque protegida, se han implementado las siguientes medidas de seguridad en el backend:

### A. Expiración por Tiempo (TTL ≤ 15 minutos)

- Al registrar el agente, la columna `registered_at` marca la hora de creación.
- Durante la vinculación (`POST /api/child-devices/link-by-code`), el backend verifica:
  ```ts
  const PAIRING_TTL_MS = 15 * 60 * 1000; // 15 minutos
  if (Date.now() - new Date(device.registered_at).getTime() > PAIRING_TTL_MS) {
    // Retorna HTTP 400 EXPIRED_PAIRING_CODE
  }
````

- Si el código expira, el backend lo rechaza y la app del dispositivo debe generar un nuevo registro.

### B. Uso Único (Single-Use Enforcement)

- Tan pronto como la vinculación resulta exitosa, la columna `registration_code` se actualiza a `NULL` en la base de datos Supabase.
- Ningún código puede ser reutilizado ni interceptado posteriormente.

### C. Rate-Limiting Estricto

- Endpoint `POST /api/child-devices/link-by-code` cuenta con el middleware `pairingRateLimiter`:
  - **Máximo 5 intentos por IP cada 15 minutos**.
  - Si se superan los 5 intentos, el servidor retorna `HTTP 429 TOO_MANY_PAIRING_ATTEMPTS`.

---

## 3. Especificación de Endpoints

### 3.1 Registro del Agente (Unauthenticated)

- **Ruta:** `POST /api/child-devices/register`
- **Body:** `{ "device_name": "PC-Hijo (Windows)", "platform": "windows" }`
- **Respuesta 201:**
  ```json
  {
    "device_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
    "device_token": "eyJhbGciOiJIUzI1NiIsIn...",
    "registration_code": "AB3X7Z",
    "platform": "windows",
    "message": "Device registered successfully..."
  }
  ```

### 3.2 Vinculación por el Padre (Parent Authenticated)

- **Ruta:** `POST /api/child-devices/link-by-code`
- **Header:** `Authorization: Bearer <PARENT_JWT>`
- **Body:** `{ "registration_code": "AB3X7Z" }`
- **Respuesta 200:**
  ```json
  {
    "device": {
      "id": "uuid...",
      "device_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
      "device_name": "PC-Hijo (Windows)",
      "parent_user_id": "parent-uuid...",
      "linked_at": "2026-08-01T03:00:00.000Z",
      "registration_code": null
    },
    "message": "Dispositivo vinculado exitosamente"
  }
  ```

### 3.3 Latido del Agente (Device Authenticated)

- **Ruta:** `POST /api/child-devices/:device_id/heartbeat`
- **Header:** `Authorization: Bearer <DEVICE_TOKEN>`
- **Body:** `{ "status": "active", "screen_time_minutes": 1 }`
- **Respuesta 200:** `{ "status": "allowed", "token": "...", "expires_at": "..." }`
