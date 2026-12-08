# Testing Device Agent con Backend Local

Guía rápida para probar el Device Agent Python contra el backend Express local.

---

## Prerequisites

1. **Backend Express corriendo** en `http://localhost:3102`
2. **Redis corriendo** (Docker o local)
3. **Supabase configurado** (variables en `server/.env`)
4. **Python 3.8+** instalado
5. **Dependencies instaladas**: `pip install -r requirements.txt`

---

## Step 1: Seed Parent User

El device agent necesita un `parent_user_id` válido para registrarse.

```bash
# Desde la raíz del proyecto
node scripts/seed_parent_user.js
```

**Output esperado**:

```
✅ Created parent user
   UUID : 12345678-1234-1234-1234-123456789abc
   Email: dev-parent-seed@byebut.test

Add to device-agent/.env:
BYEBUT_PARENT_USER_ID=12345678-1234-1234-1234-123456789abc
```

**Copia el UUID** para el siguiente paso.

---

## Step 2: Configure Environment

Crea `device-agent/.env` desde el template:

```bash
cd device-agent
cp .env.example .env
```

Edita `.env` con los valores correctos:

```env
# Backend local
BYEBUT_BACKEND_URL=http://localhost:3102

# Device name (puede ser cualquier string)
BYEBUT_DEVICE_NAME=Test-Device-P1

# UUID del parent (copiado del Step 1)
BYEBUT_PARENT_USER_ID=12345678-1234-1234-1234-123456789abc

# Logging (DEBUG para troubleshooting)
BYEBUT_LOG_LEVEL=DEBUG
```

---

## Step 3: Start Backend & Redis

### Terminal 1: Backend Express

```bash
cd server
npm run dev
```

**Verificar** que está corriendo en `http://localhost:3102`:

```bash
curl http://localhost:3102/api/health
```

### Terminal 2: Redis (Docker)

```bash
docker run -d -p 6379:6379 redis:alpine
```

**Verificar** conexión:

```bash
redis-cli ping
# Expected: PONG
```

---

## Step 4: Run Smoke Test (Registro + 1 Heartbeat)

Este script hace un registro completo y un heartbeat:

```bash
cd device-agent
python register_and_heartbeat.py
```

**Expected Output**:

```
Backend : http://localhost:3102
Device  : Test-Device-P1 (windows)
Parent  : 12345678-1234-1234-1234-123456789abc

--- REGISTER ---
Register status : 201
Register body   : {
  "device_id": "uuid-generated",
  "device_token": "eyJhbG...",
  "registration_code": "123456",
  ...
}

✅ Registrado. State → agent_state.json
   device_id        : uuid-generated
   registration_code: 123456

--- HEARTBEAT ---
Heartbeat status : 200
Heartbeat body   : {
  "message": "Heartbeat received",
  ...
}

✅ register 2xx + heartbeat 2xx — DONE
```

**Si falla**:

- Revisar logs del backend (Terminal 1)
- Verificar que Redis está corriendo: `redis-cli ping`
- Verificar que Supabase está accesible (check `.env` en `server/`)
- Revisar `BYEBUT_PARENT_USER_ID` es UUID válido

---

## Step 5: Run Full Agent (Continuous Heartbeats)

Este comando inicia el agent completo con heartbeats periódicos:

```bash
cd device-agent
python main.py --platform windows --polling-interval 10 --heartbeat-interval 5
```

**Parámetros**:

- `--platform windows` — Plataforma (windows | mac | android | ios)
- `--polling-interval 10` — Poll enforcement rules cada 10 segundos
- `--heartbeat-interval 5` — Enviar heartbeat cada 5 segundos

**Expected Output**:

```
2026-08-28 22:34:56 - __main__ - INFO - Starting ByeBut Device Agent
2026-08-28 22:34:57 - __main__ - INFO - Device registered: uuid-generated
2026-08-28 22:34:58 - __main__ - INFO - Heartbeat sent successfully
2026-08-28 22:35:03 - __main__ - INFO - Heartbeat sent successfully
...
```

**Monitoring**:

- **Backend logs** (Terminal 1): Ver requests entrantes
- **Redis** (Terminal 3): Verificar heartbeats cacheados
- **Supabase**: Ver dispositivo en `devices_unified` table

---

## Step 6: Verify Redis Caching

En otra terminal, verificar que los heartbeats se están cacheando:

```bash
redis-cli

# Ver keys de heartbeats
KEYS heartbeat:*

# Ver contenido de un heartbeat
GET heartbeat:<device_id>

# Ver TTL (debe ser ~300 segundos = 5 minutos)
TTL heartbeat:<device_id>

# Salir
exit
```

**Expected**:

```
127.0.0.1:6379> KEYS heartbeat:*
1) "heartbeat:12345678-1234-1234-1234-123456789abc"

127.0.0.1:6379> GET heartbeat:12345678-1234-1234-1234-123456789abc
"{\"user_id\":\"...\",\"status\":\"online\",\"metadata\":...}"

127.0.0.1:6379> TTL heartbeat:12345678-1234-1234-1234-123456789abc
(integer) 287
```

---

## Step 7: Verify Database

Conectar a Supabase y verificar que el dispositivo existe:

```sql
SELECT
  device_id,
  device_type,
  device_name,
  owner_id,
  status,
  last_heartbeat,
  created_at
FROM devices_unified
WHERE owner_id = '12345678-1234-1234-1234-123456789abc'
ORDER BY created_at DESC
LIMIT 5;
```

**Expected**: Ver el device registrado con `last_heartbeat` actualizado.

---

## Troubleshooting

### Error: "parent_user_id requerido"

**Causa**: `.env` no tiene `BYEBUT_PARENT_USER_ID` configurado.

**Fix**:

1. Ejecutar `node scripts/seed_parent_user.js`
2. Copiar UUID a `device-agent/.env`

---

### Error: "No se pudo conectar a http://localhost:3102"

**Causa**: Backend no está corriendo.

**Fix**:

```bash
cd server
npm run dev
```

---

### Error: "ECONNREFUSED" en heartbeat

**Causa**: Backend no está corriendo o cambió de puerto.

**Fix**: Verificar que backend está en puerto 3002:

```bash
curl http://localhost:3102/api/health
```

---

### Error: "Heartbeat 401 — UNAUTHORIZED_SIGNATURE"

**Causa**: Signature Ed25519 inválida o public_key no registrado.

**Fix**:

1. Borrar `agent_state.json`
2. Re-ejecutar smoke test
3. Verificar que `public_key` se registró en metadata

---

### Error: Redis connection refused

**Causa**: Redis no está corriendo.

**Fix**:

```bash
docker run -d -p 6379:6379 redis:alpine
```

O instalar Redis localmente.

---

## Next Steps

Una vez que el smoke test y el agent completo funcionan:

1. ✅ Task 3 complete — Smoke test passing
2. ✅ Task 4 complete — Full agent running
3. → Task 5: Verificar validación Ed25519 (test con signature inválida)
4. → Task 6: Verificar Redis caching (ya hecho en Step 6)
5. → Task 7: Crear tests E2E automatizados

---

## References

- `register_and_heartbeat.py` — Smoke test script
- `main.py` — Full device agent
- `.env.example` — Template de configuración
- `scripts/seed_parent_user.js` — Seed script para parent user
- `docs/P1_COMPATIBILITY_ANALYSIS.md` — Análisis de compatibilidad
