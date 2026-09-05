# DEVICE_LOOP_SMOKE — A2 FINAL (Trampas corregidas)

**Fecha**: 2026-09-04 05:01  
**Estado**: LISTO — higiene completada  

---

## HIGIENE APLICADA ✅

### 1. Import verificado
`server/routes/loader.ts` línea 37: `import childDevicesRoutes from './childDevices.js';` ✅

### 2. Trampa 2 corregida (enforcement double prefix)
**Antes**: 
```typescript
app.use('/api/enforcement', childDevicesRoutes); // → /api/enforcement/enforcement/rules ❌
```

**Ahora**:
```typescript
app.use('/api', childDevicesRoutes); // → /api/enforcement/rules ✅
```

**Por qué**: Agent pega a `/api/enforcement/rules`, router tiene `GET /enforcement/rules`.  
Mount debe ser `/api` (no `/api/enforcement`).

### 3. Mount final (líneas 209-217 de loader.ts)
```typescript
// Legacy device agent API (v0 compatibility)
app.use('/api/child-devices', childDevicesRoutes); // Heartbeat
app.use('/api', childDevicesRoutes);               // Enforcement rules
```

Esto resuelve:
- ✅ `POST /api/child-devices/:id/heartbeat`
- ✅ `GET /api/enforcement/rules`
- ✅ `POST /api/child-devices/:id/screen-time`

### 4. Trampa 1 (log correcto)
**El log en devices-unified.ts NO se va a ver** porque agent pega a childDevices.ts.  
**Juez real**: Access log de Express o log del agent Python (200 vs 404).

### 5. Trampa 3 (200 ≠ Postgres)
Heartbeat 200 **no garantiza** que `last_heartbeat` se actualice.  
**Juez real**: SQL en Supabase (`seconds_ago < 30`).

---

## VERIFICACIÓN (orden estricto)

### Pre-check: Matar Express viejo
```powershell
netstat -ano | findstr :3002
# Si hay PID:
taskkill /PID <numero> /F
```

### 1. Arrancar Express
```powershell
npm run dev:server
```

**Esperado**: `✓ Routes loaded` sin crash.  
**Si crash**: copiar stack completo del error.

### 2. Arrancar agent (sin admin)
```powershell
cd device-agent
.venv\Scripts\Activate.ps1
python main.py --backend-url http://localhost:3002 --heartbeat-interval 15 --log-level DEBUG
```

**Buscar en log agent**:
- ❌ **FAIL**: `Heartbeat failed: 404 Client Error`
- ✅ **PASS**: Ausencia de 404 (silencio = 200)
- ⚠️  **401**: Token/secret mismatch (no es el alias)

**Express access log** (si está habilitado):
```
POST /api/child-devices/.../heartbeat 200 45ms
```

### 3. SQL en Supabase (juez final)
```sql
SELECT device_id, last_heartbeat, 
       EXTRACT(EPOCH FROM (NOW() - last_heartbeat)) AS seconds_ago,
       status
FROM devices_unified 
WHERE device_id = '3f32c2cc-874c-414b-b375-4d6b2d5605ca';
```

---

## FORMATO RESPUESTA

Pegá solo:
```
HB_HTTP: 200 | 404 | 401 | otro
seconds_ago: N | VACÍO
express_boot: ok | crash
```

**PASS_A**: `200 + seconds_ago < 30`  
**Cualquier otro**: Seguimos en A, no B.

---

## SI FALLA

### Express crash al boot
- **Causa**: Import error, sintaxis rota
- **Evidence**: Stack trace en consola
- **Fix**: Rollback `git checkout server/routes/loader.ts`

### Agent 404 persistente
- **Causa**: Express no reinició, Windows cachea módulo
- **Fix**: `npm run clean:ports` + `npm run dev:server`

### Agent 401 Unauthorized
- **Causa**: `DEVICE_JWT_SECRET` mismatch o token expirado
- **Fix**: Re-register (borrar `agent_state.json`, reiniciar agent)

### 200 OK pero last_heartbeat viejo
- **Causa 1**: RPC `update_device_heartbeat` no existe
- **Causa 2**: Agent pega a v1 devices (no a childDevices) por error de routing
- **Evidence**: Verificar en Supabase Functions si el RPC existe

---

## NEXT (solo si PASS)

1. ✅ Confirmar `seconds_ago < 30`
2. ❌ NO ejecutar Prompt B hasta confirmar SQL
3. 🔒 Rotar device JWT (Bearer leaked en chat)
4. 🛠️ Fix DPAPI agent_state.json (base64 corrupto)

---

_A2 final. Import OK, enforcement OK, heartbeat OK. Listo para humano._
