# Contract: P1 - Device Agent Integration (Python agent testing con backend real)

**Status**: ACTIVE  
**Created**: 2026-08-28  
**Priority**: P1 (Post-foundation)  
**Scope**: Python Device Agent → Backend Express integration

---

## 🎯 Objective

Integrar el Python Device Agent con el backend Express real, verificando el flujo completo:

1. Device Agent registra dispositivo → obtiene device_token JWT
2. Device Agent envía heartbeats con device_token válido
3. Backend valida signatures Ed25519 correctamente
4. Redis cache funciona para heartbeats
5. RLS policies funcionan (un device no ve datos de otro user)

**Success Criteria**:

- ✅ `register_and_heartbeat.py` se ejecuta exitosamente contra backend local
- ✅ Device Agent (main.py) puede registrarse y enviar heartbeats periódicos
- ✅ Backend valida signatures Ed25519 correctamente
- ✅ Heartbeats se cachean en Redis primero, luego Postgres
- ✅ Tests E2E del device agent pasan contra backend real
- ✅ Documentación actualizada con flujo Python → Express

---

## 📍 Scope: What Touches

### Will Read & Test:

**Device Agent (device-agent/)**:

- `device-agent/register_and_heartbeat.py` — Smoke test existente
- `device-agent/main.py` — Agent principal
- `device-agent/.env.example` — Variables de entorno
- `device-agent/README.md` — Documentación

**Backend (server/)**:

- `server/routes/devices-unified.ts` — Endpoints `/register` y `/heartbeat`
- `server/middleware/deviceAuth.ts` — Validación Device JWT
- `server/services/deviceRegistration.js` — Lógica de registro
- `server/services/redisCache.js` — Cache de heartbeats

### Will Modify:

**Device Agent**:

- `device-agent/.env` — Configurar variables para testing local (NO commitear)
- `device-agent/tests/integration/test_backend_integration.py` (CREATE) — Tests E2E contra backend real

**Backend**:

- `server/routes/devices-unified.ts` — Posibles fixes si hay incompatibilidades
- `server/services/deviceRegistration.js` — Fixes de validación Ed25519 si necesario

**Docs**:

- `docs/DEVICE_AGENT_INTEGRATION.md` (CREATE) — Guía de integración Python → Express
- `device-agent/README.md` — Actualizar sección de testing con backend

### Will NOT Modify:

- ❌ `landing-next/` frontend (fuera de scope P1)
- ❌ `rust-sidecar/` experimental code
- ❌ Database schema (ya está correcto en P0)
- ❌ Installer MSI (P2)
- ❌ Auto-update system (P2)

---

## 🔧 Implementation Plan

### Task 1: Verificar compatibilidad Python Agent ↔ Backend

**Objetivo**: Asegurar que los payloads del Python agent son compatibles con el backend Express.

**Steps**:

1. Leer `device-agent/register_and_heartbeat.py` para entender el payload actual
2. Leer `server/routes/devices-unified.ts` para entender el schema esperado
3. Identificar diferencias y documentarlas
4. Si hay incompatibilidades críticas, proponer fix

**Expected Differences**:

- Python usa `parent_user_id` → Backend espera `user_id` en JWT
- Python usa `device_name` → Backend puede esperar `device_id` + metadata
- Signature Ed25519: verificar que el formato es compatible

---

### Task 2: Setup de entorno local para testing

**Objetivo**: Configurar `.env` en `device-agent/` para apuntar al backend local.

**File**: `device-agent/.env` (NO commitear)

**Required Variables**:

```env
BYEBUT_BACKEND_URL=http://localhost:3002
BYEBUT_DEVICE_NAME=Test-Device-P1
BYEBUT_PARENT_USER_ID=<UUID-from-seed>
BYEBUT_LOG_LEVEL=DEBUG
```

**Steps**:

1. Copiar `device-agent/.env.example` → `device-agent/.env`
2. Ejecutar `node scripts/seed_parent_user.js` para obtener UUID
3. Configurar variables con valores de testing

---

### Task 3: Ejecutar smoke test `register_and_heartbeat.py`

**Objetivo**: Verificar flujo básico registro → 1 heartbeat.

**Command**:

```bash
cd device-agent
python register_and_heartbeat.py --device-name "Smoke-Test" --backend-url http://localhost:3002
```

**Expected Results**:

- ✅ Register: 200/201 con `device_id` y `device_token`
- ✅ Heartbeat: 200 con respuesta de backend
- ✅ `agent_state.json` creado con device_id + token

**If Fails**:

- Revisar logs de backend (console)
- Verificar que Redis está corriendo
- Verificar que Supabase está accesible
- Revisar validación de signatures

---

### Task 4: Ejecutar Device Agent completo (main.py)

**Objetivo**: Verificar que el agent principal puede registrarse y enviar heartbeats periódicos.

**Command**:

```bash
cd device-agent
python main.py --device-name "P1-Test-Agent" --platform windows --polling-interval 10 --heartbeat-interval 5
```

**Expected Behavior**:

- ✅ Device se registra en primer arranque
- ✅ Heartbeats cada 5 segundos exitosos
- ✅ Backend recibe y cachea heartbeats en Redis
- ✅ System tray icon se muestra (opcional)
- ✅ Local dashboard accesible en http://127.0.0.1:8083

**Monitor**:

- Console output del agent (Python)
- Console output del backend (Express)
- Redis keys: `KEYS heartbeat:*`
- Supabase: `SELECT * FROM devices_unified WHERE device_id LIKE 'P1-Test-Agent%'`

---

### Task 5: Verificar validación Ed25519

**Objetivo**: Asegurar que el backend valida signatures Ed25519 correctamente.

**Test Cases**:

1. **Valid signature**: Heartbeat con signature correcta → 200 OK
2. **Invalid signature**: Heartbeat con signature modificada → 401 Unauthorized
3. **Missing public_key**: Device sin public_key en metadata → 401 Unauthorized
4. **Timestamp skew**: Heartbeat con timestamp antiguo/futuro → 401 Unauthorized (si implementado)

**Implementation**:

- Revisar `server/services/deviceRegistration.js` para ver función `verifyHeartbeatSignature`
- Agregar logs de debug para troubleshooting
- Ejecutar smoke test con signature inválida para verificar rechazo

---

### Task 6: Verificar Redis caching

**Objetivo**: Confirmar que heartbeats se cachean en Redis antes de escribir a Postgres.

**Steps**:

1. Enviar heartbeat desde device agent
2. Verificar que existe en Redis: `GET heartbeat:<device_id>`
3. Verificar TTL: `TTL heartbeat:<device_id>` (debe ser ~300 segundos)
4. Esperar TTL expire o forzar flush
5. Verificar que el heartbeat se sincronizó a Postgres

**Commands**:

```bash
# Conectar a Redis
redis-cli

# Ver heartbeats cacheados
KEYS heartbeat:*

# Ver contenido
GET heartbeat:Test-Device-abc123

# Ver TTL
TTL heartbeat:Test-Device-abc123
```

---

### Task 7: Tests de integración E2E

**Objetivo**: Crear suite de tests automatizados para el flujo Python → Express.

**File**: `device-agent/tests/integration/test_backend_integration.py` (CREATE)

**Test Cases**:

```python
def test_register_device_success():
    """Device registra exitosamente y obtiene device_token"""
    pass

def test_heartbeat_with_valid_token():
    """Heartbeat con device_token válido → 200 OK"""
    pass

def test_heartbeat_with_invalid_token():
    """Heartbeat con token inválido → 401 Unauthorized"""
    pass

def test_heartbeat_signature_validation():
    """Backend valida signature Ed25519 correctamente"""
    pass

def test_redis_cache_heartbeat():
    """Heartbeat se cachea en Redis primero"""
    pass

def test_rls_isolation():
    """Device A no puede ver heartbeats de Device B (otro user)"""
    pass
```

**Run Tests**:

```bash
cd device-agent
pytest tests/integration/test_backend_integration.py -v
```

---

### Task 8: Documentación de integración

**File**: `docs/DEVICE_AGENT_INTEGRATION.md` (CREATE)

**Sections**:

1. **Architecture Overview**: Diagrama Python Agent → Express → Supabase → Redis
2. **Registration Flow**: Paso a paso con payloads
3. **Heartbeat Flow**: Payload structure, signature, caching
4. **Ed25519 Signature Verification**: Cómo funciona, qué valida
5. **Testing Guide**: Cómo ejecutar smoke tests y tests E2E
6. **Troubleshooting**: Problemas comunes y soluciones
7. **Environment Variables**: Referencia completa

**Also Update**:

- `device-agent/README.md` — Link a docs/DEVICE_AGENT_INTEGRATION.md
- `server/README.md` — Agregar sección "Device Agent Integration"

---

## 🚫 Constraints

1. **NO modificar schema de DB** — Ya está correcto de P0
2. **NO tocar frontend** — Landing Next.js fuera de scope
3. **NO agregar features nuevas** — Solo integración, no enforcement rules
4. **Tests REALES** — No mocks, usar backend + Redis + Supabase reales
5. **NO commitear .env** — Solo .env.example
6. **Fail-fast** — Si backend/Redis/Supabase no están disponibles, test debe fallar explícitamente

---

## ✅ Definition of Done

- [ ] `register_and_heartbeat.py` ejecuta exitosamente contra backend local
- [ ] `main.py` puede registrarse y enviar heartbeats periódicos
- [ ] Backend valida signatures Ed25519 correctamente (test con signature inválida → 401)
- [ ] Heartbeats se cachean en Redis primero (verificado con `redis-cli`)
- [ ] Tests E2E en `device-agent/tests/integration/test_backend_integration.py` pasan
- [ ] Documentación completa en `docs/DEVICE_AGENT_INTEGRATION.md`
- [ ] `device-agent/README.md` actualizado con instrucciones de testing
- [ ] Commit message: "feat(device-agent): P1 integration with Express backend - E2E tests passing"

---

## 👥 Review Gate

**Blocking review**: NO (P1 es validación técnica)  
**Notify team**: SÍ (Slack #integrations)

**Verify before moving to P2**:

```bash
# Start backend
cd server
npm run dev

# Start Redis (Docker)
docker run -d -p 6379:6379 redis:alpine

# Run smoke test
cd device-agent
python register_and_heartbeat.py --device-name "Smoke" --backend-url http://localhost:3002

# Run full agent
python main.py --device-name "Test" --platform windows --polling-interval 10 --heartbeat-interval 5

# Run E2E tests
pytest tests/integration/test_backend_integration.py -v
```

---

## 📊 Next Steps (After P1)

**P2: Encryption en Reposo** (Column-level encryption)  
**P3: MSI Installer Testing** (Python agent deployment)  
**P4: Enforcement Rules** (Network blocking, app blocking, screen time)

---

## References

- `.kiro/trace/contracts/ACTIVE.md` (P0 - Backend foundation)
- `device-agent/README.md` (Device agent docs)
- `device-agent/register_and_heartbeat.py` (Smoke test)
- `server/routes/devices-unified.ts` (Backend endpoints)
- `server/middleware/deviceAuth.ts` (Device JWT validation)
- `docs/SOURCE_OF_TRUTH.md` (Tech stack)
- `AGENTS.md` (Project rules)
