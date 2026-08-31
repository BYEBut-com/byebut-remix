# ACTIVE Contract — ByeBut Integral Execution (31 AUG 2026)

**Responsable:** Kiro Agent  
**Fecha de Inicio:** 2026-08-31 @ 14:30 UTC  
**Status:** ⏳ En Ejecución

---

## 0. Pregunta de Arranque (AGENTS.md §1.2)

1. **¿Cuál es el pedido literal?** Ejecutar validación completa de 9 pilas temáticas, tests críticos (P0 + Valoración + Security), y preparar push a main.

2. **¿Qué archivos tocan ese pedido?**
   - `server/routes/devices-unified.ts` (Read-only, verificación)
   - `server/tests/integration/p0-devices.test.ts` (Ejecutar tests)
   - `.kiro/specs/byebut-technical-financial-valuation/` (Ejecutar suite de valoración)
   - `server/tests/rls-integration.test.ts` (Ejecutar tests RLS)
   - `supabase/migrations/` (Verificar migración activa)
   - `.kiro/trace/contracts/` (Crear/actualizar documentos)

3. **¿Qué contrato de datos NO debo romper?**
   - Tabla canónica: `devices_unified` (RLS activa)
   - Auth: JWT device token firmado con `DEVICE_JWT_SECRET`
   - Endpoints: `/api/v1/devices/register`, `/api/v1/devices/heartbeat` (no modificar firma)
   - Schema: Zod validation para DeviceRegistrationSchema (sin cambios)

4. **¿Qué docs hablan de esto?**
   - `NEXT_STEPS_31_AUG.md` (Guía de validación de pilas)
   - `AGENTS.md` (Constitución operativa)
   - `product-truth` rule (Tabla devices_unified, auth de dispositivo)
   - `tasks.md` (Plan de implementación de valoración — COMPLETADO)

5. **¿Qué NO me pidieron?**
   - NO: Refactorizar código legacy
   - NO: Agregar features nuevas
   - NO: Tocar rust-sidecar/ sin autorización explícita
   - NO: Cambiar rutas HTTP
   - NO: Modificar schema de Supabase

6. **¿Cómo voy a probar que quedó bien?**
   - Comando: `npm run test:integration` → Esperado: 28 tests PASS (P0)
   - Comando: `cd .kiro/specs/byebut-technical-financial-valuation && npm run test` → Esperado: 294 tests PASS
   - Comando: `npm run test:rls` → Esperado: RLS validation OK
   - Verificación: No hay secrets en commits (`git diff --cached | grep -i password`)
   - Verificación: Reportes generados en `/reports/`

---

## 1. Scope (Lo que SÍ voy a tocar)

### Lectura (Read-Only)
```
server/routes/devices-unified.ts ✓ (verificar endpoints)
server/schemas/device.ts ✓ (verificar Zod schema)
server/services/deviceRegistration.ts ✓ (verificar lógica)
supabase/migrations/ ✓ (verificar RLS activa)
.kiro/specs/byebut-technical-financial-valuation/ ✓ (ejecutar tests)
```

### Ejecución (Comandos)
```
✓ npm run test:integration          (P0 tests)
✓ npm run test:valoration:full     (294 tests)
✓ npm run test:rls                 (RLS validation)
✓ npm run test:smoke               (Smoke tests)
✓ npm run build                    (Type checking)
```

### Escritura (Solo Documentación)
```
.kiro/trace/contracts/ACTIVE.md    (Este archivo)
.kiro/trace/contracts/DECISION_LOG_2026_08_31.md (Nuevo)
.kiro/specs/byebut-technical-financial-valuation/tasks.md (Actualizar checklists)
NEXT_STEPS_31_AUG.md               (Tildar completadas)
```

---

## 2. Non-Scope (Lo que NO voy a tocar)

```
❌ server/routes/*.ts              (No modificar código de rutas)
❌ server/services/*.ts            (No modificar lógica de negocio)
❌ rust-sidecar/src/               (Experimental, solo read)
❌ device-agent/                   (Solo read, no modificar)
❌ landing-next/                   (Fuera de scope)
❌ supabase/migrations/DEPRECATED/ (NUNCA ejecutar)
❌ refactoring o "limpieza"        (Out of scope)
❌ Agregar nuevas dependencias     (Congelado)
```

---

## 3. Success Criteria (Definición de Done)

### ✅ Criterios de Aceptación

- [ ] **RECON Completado:**
  - Pilas 1-9 validadas según NEXT_STEPS_31_AUG.md
  - Schema devices_unified verificado
  - Rutas /devices/register y /devices/heartbeat confirmadas

- [ ] **Tests Críticos Pasando:**
  - [ ] P0 Device Registration: 28 tests PASS
  - [ ] Valoración: 294 tests PASS
  - [ ] Security & RLS: Todos PASS
  - [ ] No hay secrets en commits

- [ ] **Documentación Viva Actualizada:**
  - [ ] tasks.md: Todos los ítems completados tildados
  - [ ] DECISION_LOG creado con hallazgos
  - [ ] NEXT_STEPS_31_AUG tildado

- [ ] **CI/CD Verificado:**
  - [ ] GitHub Actions workflows verificados
  - [ ] No hay conflictos de branch
  - [ ] Commit history limpio

- [ ] **Pre-Push Checklist:**
  - [ ] `git status` clean (working tree clean)
  - [ ] `npm run lint` sin errores
  - [ ] `npm run type-check` sin errores
  - [ ] Sin archivos `.env*` commiteados
  - [ ] Sin archivos temporales (*.log, *.tmp, etc)

### 🔴 Criterios de Fallo (STOP aquí)

- Cualquier test critico falla y no se puede fijar en <30 min
- RLS está rota (usuario ve datos de otro)
- Secrets expostos en commits
- Schema devices_unified no existe o está corrupta
- No se puede compilar (TypeScript error)

---

## 4. Rollback (Cómo deshacer)

Si algo falla:

```bash
# Opción 1: Reset a HEAD anterior (si aún no pusheamos)
git reset --hard HEAD~1

# Opción 2: Revert selectivo
git revert <commit-hash>

# Opción 3: Reset working tree (si cometimos en local)
git reset --hard origin/main
```

**Nunca** usar `git push --force` sin autorización explícita del humano.

---

## 5. Dependencias y Orden de Ejecución

```
RECON (1-3)
  ↓
CONTRATO (4) ← TÚ ESTÁS ACÁ
  ↓
TESTS (5-8)
  ↓
DOCUMENTACIÓN (9-10)
  ↓
CI/CD (11)
  ↓
PUSH & DEPLOYMENT (12)
```

---

## 6. Supuestos y Riesgos

### Supuestos
- ✅ Git en buen estado (no hay conflictos)
- ✅ Postgres/Supabase accesible
- ✅ Redis configurado (si necesario)
- ✅ Todas las dependencias instaladas

### Riesgos Identificados
- ⚠️ Tests pueden fallar si DB está down → Mitigación: Verificar DB antes de ejecutar
- ⚠️ Secrets pueden estar expostos → Mitigación: Verificar con `git diff --cached`
- ⚠️ RLS policy puede no estar aplicada → Mitigación: Confirmar en schema

---

## 7. Autorización y Aprobación

**Creador del Contract:** Kiro Agent  
**Fecha de Aprobación:** Pendiente  
**Autorizado por:** Usuario de ByeBut  
**Cambios Posteriores:** Requieren actualización de este documento

---

## 8. Decision Log (Cambios y Decisiones)

| Fecha | Decisión | Motivo | Implementación |
|-------|----------|--------|-----------------|
| 2026-08-31 | Crear ACTIVE.md antes de tests | AGENTS.md §1.3 obliga | ✓ Completado |
| (pendiente) | Ejecutar tests en orden | Detectar problemas rápido | TBD |
| (pendiente) | Push a main si todo OK | Integración continua | TBD |

---

**INICIO DE EJECUCIÓN AUTORIZADO**  
🟢 Status: READY TO PROCEED

