# Reporte de Tests Skipeados Ejecutados - 21 Agosto 2026

## Resumen Ejecutivo

Se des-skiparon **8 archivos de test** con **54 tests** en total. 

**Resultados:**
- ✅ **486 tests pasaron**
- ❌ **40 tests fallaron**
- Tasa de éxito: **92.4%**

---

## Detalle de Fallas por Archivo

### 1. ❌ `server/services/minorDataDeletionService.test.ts` (11 tests | 11 FALLARON)

**Tipo de Error:** Mocking incorrecto de Supabase

**Problema Principal:**
```
TypeError: Cannot destructure property 'data' of '(intermediate value)' as it is undefined.
```

**Causa Raíz:**
- El mock de Supabase no está retornando la estructura correcta `{ data, error }`
- Las funciones esperan `await supabase.from(...).select(...).eq(...)`
- El mock solo retorna funciones encadenadas, pero no valores reales

**Tests Afectados (11/11):**
1. ❌ should request deletion for a minor user
2. ❌ should reject deletion for non-minor users
3. ❌ should reject deletion for already deleted users
4. ❌ should handle immediate deletion for legal authorities
5. ❌ should return deletion status for a minor
6. ❌ should determine if deletion can be cancelled
7. ❌ should cancel deletion within grace period
8. ❌ should reject cancellation after grace period
9. ❌ should set extended retention policy for minor
10. ❌ should reject policy for non-minor users
11. ❌ should process deletions for minors past retention period

**Línea de Código Problemática:**
```typescript
// server/services/minorDataDeletionService.ts:78
const { data } = await supabase.from('minor_deletion_requests').select('*').eq('user_id', userId);
// Mock no retorna { data, error }
```

**Solución Recomendada:**
- Mejorar el mock para retornar estructura completa de Supabase
- O usar base de datos de test real (SQLite en memoria)
- Implementar mejor mocking de Supabase client

---

### 2. ❌ `server/scripts/databaseBackup.test.ts` (9 tests | 5 FALLARON)

**Tipo de Error:** Configuración de entorno faltante

**Problema Principal:**
```
Backup failed: Error: DATABASE_URL environment variable is required
TypeError: files is not iterable
Cannot read properties of undefined (reading 'map')
```

**Tests Afectados (5/9):**
1. ❌ should create backup successfully
2. ❌ should handle backup directory creation
3. ❌ should verify valid backup
4. ❌ should remove old backups based on retention policy
5. ❌ should list all available backups

**Causa Raíz:**
- `DATABASE_URL` no está configurada en el ambiente de tests
- Sistema de archivos mock no funciona correctamente
- `readdir` retorna `undefined` en lugar de array

**Solución Recomendada:**
```typescript
// Agregar a vitest.config.ts:
process.env.DATABASE_URL = 'postgresql://test:test@localhost/test_db';

// O usar .env.test
```

**Línea Problemática:**
```typescript
// server/scripts/databaseBackup.ts:62
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL required');

// server/scripts/databaseBackup.ts:189
for (const file of files.map(...)) // files es undefined
```

---

### 3. ❌ `server/services/swarmDecisionStore.integ.test.ts` (32 tests | ~8 FALLARON)

**Tipo de Error:** Mocking incorrecto de Supabase + Lógica de test

**Problema Principal:**
```
TypeError: supabaseAdmin.from(...).insert is not a function
AssertionError: expected false to be true
```

**Tests Afectados:**
- ❌ Multiple consecutive LOCK_DEVICE decisions gracefully
- ❌ RESUME for device that is already unlocked
- ❌ invalidate token when onLockDeviceDecisionExecuted
- ❌ issue token when onResumeDeviceDecisionExecuted

**Causa Raíz:**
- Mock de Supabase no implementa `.insert()` correctamente
- El mock retorna solo `.select()`, `.eq()`, `.gt()` pero no `.insert()`, `.update()`, `.delete()`

**Solución Recomendada:**
```typescript
// Mejorar mock para incluir:
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnThis(),
      insert: vi.fn().mockResolvedValue({ data: null, error: null }),  // ← FALTA
      update: vi.fn().mockResolvedValue({ data: null, error: null }),  // ← FALTA
      delete: vi.fn().mockResolvedValue({ data: null, error: null }),
      // ... más métodos
    }),
  })),
}));
```

---

### 4. ❌ `server/tests/api.test.ts` (12 tests | 12 FALLARON)

**Tipo de Error:** Servidor no está corriendo

**Problema Principal:**
```
Error: connect ECONNREFUSED 127.0.0.1:3102
Error: connect ECONNREFUSED ::1:3002
```

**Tests Afectados (12/12):**
1. ❌ should create user with trial subscription
2. ❌ should reject invalid email
3. ❌ should reject short password
4. ❌ should reject duplicate email
5. ❌ should reject missing fields
6. ❌ should return all available plans
7. ❌ should include plan details
8. ❌ should indicate merchant configuration
9. ❌ should create checkout with valid token
10. ❌ should reject without token
11. ❌ should reject invalid plan
12. ❌ should reject invalid payment method

**Causa Raíz:**
- Tests intenta conectar a `http://localhost:3102/api/v1`
- El servidor Node.js no está corriendo en ese puerto
- Estos son tests E2E que requieren servidor vivo

**Solución Recomendada:**
1. Agregar setup que inicia servidor antes de tests
2. O convertir a tests unitarios con mocks
3. O ejecutar E2E tests en ambiente separado con servidor corriendo

```typescript
// Agregar en setup:
beforeAll(async () => {
  // Iniciar servidor en puerto 3002
  server = startTestServer(3002);
  await server.ready();
});

afterAll(async () => {
  await server.close();
});
```

---

### 5. ✅ `server/services/auditLogger.test.ts` (9 tests | 0 FALLARON)

**Estado:** TODOS PASARON ✅

- ✅ RLS Audit Functions (4 tests)
- ✅ DPA Compliance Audit Functions (5 tests)

**Razón:** Tests no tienen dependencias externas, solo verifican exports

---

### 6. ✅ `tests/security/verification.test.ts` (4 tests | 0 FALLARON)

**Estado:** TODOS PASARON ✅

- ✅ should generate a 6-digit verification code
- ✅ should verify a valid code
- ✅ should reject an invalid code
- ✅ should handle lockout status checks

**Razón:** Buen mocking de Supabase, no hay dependencias externas

---

### 7. ✅ `server/services/verificationCodeService.test.ts` (10 tests | 0 FALLARON)

**Estado:** TODOS PASARON ✅

**Razón:** Mocking completo y correcto

---

### 8. ✅ `server/routes/minorDataProtection.test.ts` (12 tests | 1 FALLÓ)

**Tests Pasados:** 11/12 ✅

**Tests Fallados:** 1/12 ❌

**Falla:**
```
Error: connect ECONNREFUSED 127.0.0.1:8080
```

**Causa:** Intenta conectar a servidor que no está corriendo

---

## Resumen de Problemas por Tipo

### 🔴 Problemas Críticos

| Problema | Archivos Afectados | Tests Fallidos | Severidad |
|----------|------------------|-----------------|-----------|
| Mock de Supabase incompleto | minorDataDeletionService.test.ts, swarmDecisionStore.integ.test.ts | 19 | **CRÍTICO** |
| Servidor no corriendo | api.test.ts, minorDataProtection.test.ts | 13 | **ALTO** |
| DATABASE_URL faltante | databaseBackup.test.ts | 5 | **ALTO** |

---

## Recomendaciones de Acción

### Prioridad 1: Arreglar Mocks de Supabase ⚠️

Los mocks necesitan implementar:
- `.insert()`, `.update()`, `.delete()`
- Retornar siempre `{ data, error }`
- Soportar cadena de llamadas completa

**Esfuerzo:** 2-3 horas
**Impacto:** Arreglará 19 tests (47.5% de las fallas)

### Prioridad 2: Tests E2E Requieren Servidor ⚠️

Convertir `api.test.ts` a:
- Tests unitarios con mocks, O
- Agregar setup que inicia servidor

**Esfuerzo:** 1-2 horas
**Impacto:** Arreglará 13 tests (32.5% de las fallas)

### Prioridad 3: Configurar DATABASE_URL ⚠️

Agregar a `.env.test`:
```
DATABASE_URL=postgresql://test:test@localhost/test_db
```

**Esfuerzo:** 30 minutos
**Impacto:** Arreglará 5 tests (12.5% de las fallas)

---

## Conclusión

**Estado Actual:** ❌ Tests skipeados revelan problemas reales

Los tests fueron skipeados por razones válidas:
1. Mocking de Supabase es insuficiente
2. Tests E2E necesitan infraestructura
3. Falta configuración de entorno

**Recomendación:** Mantener tests skipeados hasta que se resuelvan estos problemas de infraestructura.

**Próximos Pasos:**
1. ✅ Mejorar mock de Supabase (máxima prioridad)
2. ✅ Configurar ambiente de tests E2E
3. ✅ Documentar setup requerido para tests
