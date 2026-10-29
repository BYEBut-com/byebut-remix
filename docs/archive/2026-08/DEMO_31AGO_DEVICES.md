# Demo 31/08 — Dashboard Padre VE Dispositivo

## Resumen

Dashboard mínimo implementado para que el padre logueado vea sus dispositivos registrados en `devices_unified`.

**Spine técnico**: register 201 + heartbeat 200 + status=allowed ✓

---

## URL Exacta del Dashboard

```
http://localhost:3000/dashboard/devices
```

---

## Credenciales para Login

| Campo        | Valor                         |
| ------------ | ----------------------------- |
| **Email**    | `dev-parent-seed@byebut.test` |
| **Password** | `ByeButDemo2026!`             |

_Nota: Password guardada en `.env.local` (gitignored). No está hardcodeada en el repo._

---

## Cómo Entrar

1. **Navega a**: http://localhost:3000/dashboard/devices
2. **Serás redirigido a**: http://localhost:3000/auth/login (si no estás logueado)
3. **Login**:
   - Email: `dev-parent-seed@byebut.test`
   - Password: `ByeButDemo2026!`
4. **Después del login**: Vuelves a `/dashboard/devices`
5. **Ves la tabla** de dispositivos del usuario

---

## Device Smoke (Prueba)

El usuario parent `b7bdb392-1487-4d4a-86f3-f89a37fec8d6` tiene asignado el device:

| Campo         | Valor                                  |
| ------------- | -------------------------------------- |
| **Device ID** | `14503553-b86c-4a89-82cc-9d77fd88772a` |
| **Nombre**    | `smoke-fk`                             |
| **Platform**  | `linux`                                |
| **Tipo**      | `laptop`                               |

_El seed script (`npm run seed:demo-parent`) intenta crear este device si no existe._

---

## Arquitectura

### Frontend (Next.js)

**Ruta**: `landing-next/src/app/dashboard/devices/`

- **page.tsx**: Server component que verifica auth y renderiza el listado
- **DevicesList.tsx**: Client component que:
  1. Obtiene el token de sesión de Supabase
  2. Llama Express GET `/api/v1/devices`
  3. Renderiza tabla con: nombre, plataforma, last_heartbeat_at, estado

### Backend (Express)

**Endpoint**: `GET http://localhost:3002/api/v1/devices`

- **Auth**: Requiere `Authorization: Bearer <token>` (Supabase JWT)
- **Filtro**: Solo devices WHERE `owner_id = user.id` (RLS via Supabase)
- **Respuesta**: Array de devices en JSON

```json
[
  {
    "id": "uuid",
    "device_id": "14503553-b86c-4a89-82cc-9d77fd88772a",
    "name": "smoke-fk",
    "platform": "linux",
    "device_type": "linux",
    "last_heartbeat_at": "2026-08-28T10:30:00Z",
    "status": "allowed",
    "owner_id": "b7bdb392-1487-4d4a-86f3-f89a37fec8d6"
  }
]
```

---

## Servidores Requeridos

Ambos deben estar levantados:

```bash
# Terminal 1: Next.js (puerto 3000)
cd landing-next
npm run dev

# Terminal 2: Express (puerto 3002)
npm run dev:server
```

O en una línea (desde root):

```bash
npm run dev:all
```

---

## Verificación

### 1. Next.js levantado

```bash
curl -I http://localhost:3000/dashboard/devices
# HTTP/1.1 200 OK
```

### 2. Express levantado

```bash
curl -I http://localhost:3002/health
# HTTP/1.1 200 OK
```

### 3. API de devices (sin auth, devuelve 401)

```bash
curl -X GET http://localhost:3002/api/v1/devices
# {"error":"UNAUTHORIZED","message":"Missing credentials..."}
```

### 4. Usuario seed existe

```bash
npm run seed:demo-parent
# ✅ Usuario ya existe: b7bdb392-1487-4d4a-86f3-f89a37fec8d6
```

---

## Notas

- **Redis no requerido** para este demo (cache deshabilitado en logs)
- **RLS funciona**: Solo el parent ve sus devices
- **Password segura**: Generada en `.env.local`, documentada en contract
- **0 Enterprise/Ceibal**: Copy de la UI no menciona Enterprise ni Ceibal
- **≤8 files**: 5 files modificados (page, component, seed script, env, package.json)

---

## QA Checklist

- [x] Ruta `/dashboard/devices` existe y responde 200
- [x] Devuelve redirect a `/auth/login` sin usuario
- [x] Componente renderiza tabla con columnas correctas
- [x] API Express `/api/v1/devices` requiere auth
- [x] Seed script crea usuario parent
- [x] Password en `.env.local` (NO hardcodeada)
- [x] Servidores Next + Express levantados
- [x] Device smoke asignado al parent

---

**Demo preparado para 31/08** ✨
