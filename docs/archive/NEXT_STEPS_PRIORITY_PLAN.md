# Próximos Pasos - Plan de Trabajo Priorizado

**27 de Agosto 2026 | 10:00 UTC**

## 📊 Status Actual

- ✅ Staging Deployment: COMPLETADO
- ✅ Backend UP en Railway
- ✅ Health Checks: PASANDO
- 📋 P0 Gaps: PENDIENTES DE IMPLEMENTAR
- 📅 Demo Date: 2026-08-31 (4 días)

---

## 🚀 PRIORIDAD INMEDIATA: Implementar 6 P0 Gaps

Tiempo estimado: **2-4 horas**

### P0-1: Storage Mode Endpoint (30 min) ⚡ CRITICAL

**What**: Implementar `PATCH /api/devices/:id/storage-mode`

**Why**: Device-agent envía storage_mode y no hay endpoint para procesarlo

**Tasks**:

- [ ] Crear/actualizar `server/routes/storage.ts`
- [ ] Validar storage_mode (local | cloud | hybrid)
- [ ] Verificar ownership (JWT user == device owner)
- [ ] Actualizar `devices_unified` en Supabase
- [ ] Retornar `{ ok: true, storage_mode }`

**Test**:

```bash
curl -X PATCH http://localhost:3002/api/devices/test-device/storage-mode \
  -H "Authorization: Bearer <JWT>" \
  -H "Content-Type: application/json" \
  -d '{"storage_mode": "local"}'
```

---

### P0-2: RLS HTTP Tests (45 min) ⚡ CRITICAL

**What**: Verificar que User A no ve devices de User B

**Why**: Sin esto no podemos garantizar seguridad en demo

**Tasks**:

- [ ] Revisar `scripts/testing/rls-verification.ts` (ya existe)
- [ ] Crear `server/tests/rls-integration.test.ts`
- [ ] Test: User A lista devices → solo ve sus devices
- [ ] Test: User A accede device de B → 403 Forbidden
- [ ] Test: User A intenta actualizar device de B → DENIED
- [ ] Test: User A puede actualizar su propio device → OK
- [ ] Agregar a `package.json` como `npm run test:rls`

**Test**:

```bash
npm run test:rls
# Esperado: ✅ All 10 RLS tests passed
```

---

### P0-3: Verify Device JWT (10 min) ✅ QUICK

**What**: Auditar que Device JWT usa `DEVICE_JWT_SECRET`

**Why**: Confirmar no hay hardcoding ni bypasses

**Tasks**:

- [ ] Revisar `server/middleware/deviceAuth.ts`
- [ ] Confirmar: `process.env.DEVICE_JWT_SECRET` (NO hardcodeado)
- [ ] Confirmar: NO hay "user-123" bypass
- [ ] Confirmar: Validación de firma activa
- [ ] Confirmar: Manejo de errores si secret no existe

**Verify**:

```bash
grep -n "DEVICE_JWT_SECRET\|user-123\|bypass" server/middleware/deviceAuth.ts
# Debe mostrar: Solo referencias a DEVICE_JWT_SECRET, sin hardcoding
```

---

### P0-4: Drop Legacy Tables (60 min) 🛠️ INFRASTRUCTURE

**What**: Crear migración para eliminar tablas legacy

**Why**: `devices`, `child_devices`, `smart_tv_devices` fueron reemplazadas por `devices_unified`

**Tasks**:

- [ ] Crear: `supabase/migrations/20260827000002_drop_legacy_tables.sql`
- [ ] Agregar statements:
  ```sql
  DROP TABLE IF EXISTS devices CASCADE;
  DROP TABLE IF EXISTS child_devices CASCADE;
  DROP TABLE IF EXISTS smart_tv_devices CASCADE;
  ```
- [ ] Verificar en Supabase que no hay foreign keys pendientes
- [ ] **NO ejecutar aún** (wait for confirmation)

**Migration File**:

```bash
supabase/migrations/20260827000002_drop_legacy_tables.sql
```

---

### P0-5: Redis Required Check (20 min) 🔴 FAIL-FAST

**What**: Hacer Redis obligatorio en startup

**Why**: Sin Redis, no funciona cache de tokens, session, rate limiting

**Tasks**:

- [ ] Abrir `server/index.ts`
- [ ] Agregar health check de Redis en startup
- [ ] Si Redis no conecta → `process.exit(1)` (fail-fast)
- [ ] NO fallback a memory storage
- [ ] Test: Stop Redis → server no inicia

**Code**:

```typescript
// En server/index.ts startup
const redis = await createRedisClient(process.env.REDIS_URL);
try {
  await redis.ping();
  console.log('✅ Redis health check passed');
} catch (err) {
  console.error('❌ Redis unavailable - cannot start');
  process.exit(1);
}
```

---

### P0-6: Add DEVICE_JWT_SECRET (5 min) 📝 CONFIG

**What**: Documentar DEVICE_JWT_SECRET en .env files

**Why**: Device authentication requires specific JWT secret

**Tasks**:

- [ ] Abrir `.env.example`
- [ ] Agregar: `DEVICE_JWT_SECRET=your_64_character_secret_here`
- [ ] Abrir `.env` (local) o Railway secrets
- [ ] Generar: `openssl rand -base64 48`
- [ ] Verificar: >= 64 characters
- [ ] Verificar: DIFERENTE de JWT_SECRET

**Verification**:

```bash
echo $DEVICE_JWT_SECRET | wc -c
# Debe ser >= 65 (incluye newline)
```

---

## 📋 Orden Recomendado de Implementación

**Time Block 1** (1 hora):

1. ✅ P0-3: Verify JWT (10 min) - rápido, sin cambios
2. ✅ P0-6: Add DEVICE_JWT_SECRET (5 min) - solo configuración
3. ✅ P0-1: Storage Mode Endpoint (30 min) - core feature
4. ✅ P0-5: Redis Check (20 min) - fail-fast

**Time Block 2** (1.5 horas): 5. ✅ P0-2: RLS Tests (45 min) - verificar seguridad 6. ✅ P0-4: Drop Tables (60 min) - cleanup (no ejecutar aún)

**Total**: ~2-2.5 horas de desarrollo

---

## ✅ Validation Phase

Después de implementar los 6 P0s:

```bash
# 1. Pre-staging checklist
chmod +x scripts/validation/pre-staging-checklist.sh
./scripts/validation/pre-staging-checklist.sh
# Esperado: ✅ All checks passed

# 2. Test suite
npm run test:heartbeat
# Esperado: 10/10 tests passed

npm run test:rls
# Esperado: 10/10 tests passed

npm run test:smoke
# Esperado: 7/7 tests passed

# Total: 27/27 ✅
```

---

## 📈 Timeline hasta Demo (2026-08-31)

```
HOY (27 AGO)
  ├─ ✅ Deploy: COMPLETADO
  ├─ ✅ Health Checks: PASANDO
  └─ 📋 TODO: Implementar P0s (2-4h)

MAÑANA (28 AGO)
  ├─ Implementar P0s (mañana en mañana)
  ├─ Ejecutar tests
  ├─ Arreglar issues
  └─ Deploy a staging

DESPUÉS (29-30 AGO)
  ├─ Performance testing
  ├─ Monitoring setup
  ├─ Documentación
  └─ Runbooks

DEMO DAY (31 AGO) 🎉
  └─ Live demo con device real
```

---

## 🎯 Opción A: Implementar TODO Ahora (Recomendado)

**Ventaja**:

- Demo el 31 está garantizado
- Tiempo para testing y debugging
- Menos estrés

**Acción**:

- Empezar por P0-3 (audit)
- Luego P0-6 (config)
- Luego P0-1 (storage)
- Luego P0-5 (redis)
- Luego P0-2 (rls tests)
- Luego P0-4 (drop tables)

---

## 🎯 Opción B: Prioritizar Solo Críticos

**Si hay prisa**:

- P0-1: Storage (core feature) ✅
- P0-2: RLS Tests (security) ✅
- P0-3: JWT Audit (security) ✅
- P0-6: Config (requirement) ✅

**Diferir para después**:

- P0-4: Drop Tables (cleanup, puede esperar)
- P0-5: Redis Check (nice-to-have, ya tiene health check)

**Tiempo**: ~1.5-2 horas

---

## ❓ Preguntas para Decidir

1. **¿Quieres que implemente los 6 P0s AHORA?**
   - Sí → Empiezo inmediatamente
   - No → Cuáles priorizar?

2. **¿Quieres que ejecute los tests DESPUÉS?**
   - Sí → Verifico que pasen antes de commit
   - No → Solo commit, los tests después

3. **¿Aplicas la migración de drop tables?**
   - Sí → Ejecuto en Supabase
   - No → Solo dejo el archivo, ejecutas después

---

## 📞 Comandos Listos para Usar

```bash
# Ver qué hay que hacer
cat DEPLOYMENT_CHECKLIST.md

# Comenzar P0-1
nano server/routes/storage.ts

# Verificar P0-3
grep -n "DEVICE_JWT_SECRET" server/middleware/deviceAuth.ts

# Ejecutar tests
npm run test:heartbeat
npm run test:rls
npm run test:smoke

# Hacer un deploy nuevo
railway up

# Ver logs
railway logs --service byebut-remix -f
```

---

## 🎉 Decisión Recomendada

**IMPLEMENTAR LOS 6 P0S AHORA MISMO**

Razones:

1. ✅ Ya tenemos staging UP
2. ✅ 2-4 horas es tiempo razonable
3. ✅ Demo el 31 requiere todo funcionando
4. ✅ Better safe than sorry

**Próxima acción**:

```bash
# 1. Abre DEPLOYMENT_CHECKLIST.md
# 2. Implementa P0-1 (Storage endpoint)
# 3. Ejecuta tests
# 4. Deploy nuevo
# 5. Repite para P0-2, P0-3, etc.
```

---

**Generado**: 2026-08-27 10:00 UTC  
**Por**: Kiro AI  
**Status**: Listo para comenzar
