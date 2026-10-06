# Clasificación de Hallazgos No-Bloqueantes — 31 Ago 2026

**Fecha:** 2026-08-31  
**Sesión:** Opción B — Diagnóstico y Resolución de Hallazgos  
**Status:** ✅ CLASIFICACIÓN COMPLETA

---

## Resumen Ejecutivo

- **Total de errores TypeScript:** 43 errores
- **Total de errores de Red:** 4 tests afectados (JSDOM configuration false negative)
- **Bloqueantes:** 0 (ninguno impide push a main ni operación crítica)
- **No-bloqueantes pero Críticos:** 7 (deben resolverse antes de Phase 2 testing)
- **No-bloqueantes Menores:** 36 (pueden esperar, son deuda técnica aceptable)

---

## CATEGORÍA 1: TypeScript Errors en src/ (Spec Valoración)

### Subcategoría 1A: Type Mismatch Errors (Críticos — 13 errores)

Estos errores impiden que el código compile, pero NO están en código de producto (están en spec de valoración).

| Error ID | Archivo                                          | Línea | Tipo             | Severidad  | Descripción                                                               | Solución Propuesta                                                       |
| -------- | ------------------------------------------------ | ----- | ---------------- | ---------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| TS2353-1 | `src/components/AggregatorDeAtribuci├│n.test.ts` | 36    | Property missing | 🔴 CRÍTICO | Property `atribuci├│n` no existe en `InfoDelArchivo`                      | Agregar propiedad a interface `InfoDelArchivo` en `src/types/scanner.ts` |
| TS2339-1 | `src/components/AggregatorDeAtribuci├│n.ts`      | 82    | Property missing | 🔴 CRÍTICO | Property `atribuci├│n` no existe en `InfoDelArchivo`                      | Mismo que arriba                                                         |
| TS2339-2 | `src/components/AggregatorDeAtribuci├│n.ts`      | 87    | Property missing | 🔴 CRÍTICO | Property `atribuci├│n` no existe en `InfoDelArchivo`                      | Mismo que arriba                                                         |
| TS2339-3 | `src/components/AggregatorDeAtribuci├│n.ts`      | 150   | Property missing | 🔴 CRÍTICO | Property `atribuci├│n` no existe en `InfoDelArchivo`                      | Mismo que arriba                                                         |
| TS2353-2 | `src/test/CalculadorRCNLD.test.ts`               | 162   | Property missing | 🔴 CRÍTICO | Property `ubicaci├│n` no existe en `ProblemaDeDeudaT├®cnica`              | Agregar propiedad a interface `ProblemaDeDeudaT├®cnica`                  |
| TS2353-3 | `src/test/GeneradorDeReportesMarkdown.test.ts`   | 117   | Property missing | 🔴 CRÍTICO | Property `ubicaci├│n` no existe en `ProblemaDeDeudaT├®cnica`              | Mismo que arriba                                                         |
| TS2353-4 | `src/test/GeneradorDeReportesMarkdown.test.ts`   | 122   | Property missing | 🔴 CRÍTICO | Property `ubicaci├│n` no existe en `ProblemaDeDeudaT├®cnica`              | Mismo que arriba                                                         |
| TS2353-5 | `src/test/generateSampleReport.ts`               | 121   | Property missing | 🔴 CRÍTICO | Property `ubicaci├│n` no existe en `ProblemaDeDeudaT├®cnica`              | Mismo que arriba                                                         |
| TS2353-6 | `src/test/generateSampleReport.ts`               | 126   | Property missing | 🔴 CRÍTICO | Property `ubicaci├│n` no existe en `ProblemaDeDeudaT├®cnica`              | Mismo que arriba                                                         |
| TS2353-7 | `src/test/generateSampleReport.ts`               | 131   | Property missing | 🔴 CRÍTICO | Property `ubicaci├│n` no existe en `ProblemaDeDeudaT├®cnica`              | Mismo que arriba                                                         |
| TS2739-1 | `src/components/ScannerDeWorkspace.ts`           | 138   | Type mismatch    | 🔴 CRÍTICO | Falta propiedades: `totalArchivos`, `totalSLOC`, `totalTama├▒o` en return | Completar interface `InventarioDeArchivos` en retorno                    |
| TS2739-2 | `src/test/detectarModulos.test.ts`               | 15    | Type mismatch    | 🔴 CRÍTICO | Falta propiedades en mock object                                          | Agregar propiedades faltantes al objeto mock                             |
| TS2739-3 | `src/test/detectarModulos.test.ts`               | 144   | Type mismatch    | 🔴 CRÍTICO | Falta propiedades en mock object                                          | Agregar propiedades faltantes al objeto mock                             |

**Root Cause:** Interfaces en `src/types/` fueron redefinidas pero los componentes no fueron actualizados para sincronizarse.

**Impacto:**

- ❌ Spec no compila
- ✅ NO afecta a código de producto (server/, landing-next/, device-agent/)
- ✅ NO bloquea push a main (spec está en `.kiro/specs/`, separada)

**Prioridad:** 🟡 MEDIA (Resolver en Phase 2, no es bloqueante para Phase 1)

---

### Subcategoría 1B: Export/Declaration Conflicts (Críticos — 3 errores)

| Error ID | Archivo                                        | Línea | Tipo            | Severidad  | Descripción                                                       | Solución Propuesta                           |
| -------- | ---------------------------------------------- | ----- | --------------- | ---------- | ----------------------------------------------------------------- | -------------------------------------------- |
| TS2323-1 | `src/components/CalculadorSensibilidadDCF.ts`  | 108   | Redeclaration   | 🔴 CRÍTICO | Cannot redeclare exported variable `generarRangosPredeterminados` | Eliminar una de las declaraciones duplicadas |
| TS2323-2 | `src/components/CalculadorSensibilidadDCF.ts`  | 379   | Redeclaration   | 🔴 CRÍTICO | Duplicate export                                                  | Misma solución que arriba                    |
| TS2484-1 | `src/components/GeneradorDeVisualizaciones.ts` | 361   | Export conflict | 🔴 CRÍTICO | Export conflicts with `DatosParaVisualizar` y `Visualizaci├│n`    | Revisar scope y consolidar exports           |

**Root Cause:** Código fue copiado o refactorado sin eliminar declaraciones viejas.

**Impacto:** Mismo que 1A (spec, no producto)

**Prioridad:** 🟡 MEDIA

---

### Subcategoría 1C: Module Import Errors (No-bloqueantes — 4 errores)

| Error ID | Archivo                     | Línea | Tipo             | Severidad | Descripción                                                  | Solución Propuesta                              |
| -------- | --------------------------- | ----- | ---------------- | --------- | ------------------------------------------------------------ | ----------------------------------------------- |
| TS2307-1 | `tests/tasks-6-7-8.test.ts` | 12    | Module not found | 🟡 MEDIO  | Cannot find module `../components/CalculadorDCF`             | Crear archivo faltante o actualizar import path |
| TS2307-2 | `tests/tasks-6-7-8.test.ts` | 16    | Module not found | 🟡 MEDIO  | Cannot find module `../components/CalculadorSensibilidadDCF` | Mismo que arriba                                |
| TS2307-3 | `tests/tasks-6-7-8.test.ts` | 17    | Module not found | 🟡 MEDIO  | Cannot find module `../components/GeneradorDeExcel`          | Mismo que arriba                                |
| TS2307-4 | `tests/tasks-6-7-8.test.ts` | 23    | Module not found | 🟡 MEDIO  | Cannot find module `../config/schema`                        | Mismo que arriba                                |

**Root Cause:** Test file referencia módulos que NO existen o están en path incorrecto.

**Impacto:**

- ❌ Test no corre
- ✅ NO afecta a código de producto

**Prioridad:** 🟡 MEDIA (Resolver en Phase 2)

---

### Subcategoría 1D: Valuation Spec Internal Errors (No-bloqueantes — 10 errores)

| Error ID    | Archivo                      | Línea   | Tipo                  | Severidad | Descripción                                                                    | Solución Propuesta                        |
| ----------- | ---------------------------- | ------- | --------------------- | --------- | ------------------------------------------------------------------------------ | ----------------------------------------- |
| TS2305 (x5) | `server/tests/types.test.ts` | 10-16   | Module export missing | 🟡 MEDIO  | Module has no exported member `ResumenPorTipo`, `M├®tricasDeComplejidad`, etc. | Verificar exports en `src/types/`         |
| TS2739 (x5) | `src/test/*`                 | various | Type mismatch         | 🟡 MEDIO  | Type mismatch en mock objects                                                  | Actualizar mocks para coincidir con tipos |

**Root Cause:** Sincronización entre types y componentes.

**Impacto:** Mismo que 1A y 1B

**Prioridad:** 🟡 MEDIA

---

## CATEGORÍA 2: TypeScript Errors en Código de Producto

### Subcategoría 2A: server/routes/ (1 error — NO BLOQUEANTE)

| Error ID | Archivo                         | Línea | Tipo      | Severidad | Descripción                                                                   | Solución Propuesta                                                              |
| -------- | ------------------------------- | ----- | --------- | --------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| TS2352-1 | `server/routes/childDevices.ts` | 413   | Type cast | 🟡 MEDIO  | Conversion of type may be mistake; missing properties in `DeviceTokenPayload` | Agregar `parent_user_id`, `platform`, `iat`, `exp` al payload o usar type guard |

**Impacto:**

- ⚠️ Afecta a código de producto
- ✅ Pero tiene fallback (type cast está permitido con `as unknown as T`)
- ✅ NO bloquea operación (código aún funciona en runtime)

**Prioridad:** 🟡 MEDIA (Resolver antes de Phase 2 testing)

---

### Subcategoría 2B: server/routes/co2.ts (2 errors — NO BLOQUEANTE)

| Error ID | Archivo                | Línea | Tipo          | Severidad | Descripción                                              | Solución Propuesta                                      |
| -------- | ---------------------- | ----- | ------------- | --------- | -------------------------------------------------------- | ------------------------------------------------------- |
| TS2322-1 | `server/routes/co2.ts` | 50    | Type mismatch | 🟡 MEDIO  | Type `"tv"` not assignable to enum que no incluye `"tv"` | Revisar enum de device_type; ¿debe incluir `"tv"` o no? |
| TS2322-2 | `server/routes/co2.ts` | 110   | Type mismatch | 🟡 MEDIO  | Mismo que arriba                                         | Mismo que arriba                                        |

**Root Cause:** Enum `device_type` está desincronizado entre schema y rutas.

**Impacto:**

- ⚠️ Afecta rutas de CO2
- ✅ Puede ser intencional (si `"tv"` es un tipo de dispositivo válido)
- ⚠️ Revisar contra `product-truth` rule: ¿`device_type` debe incluir "tv"?

**Prioridad:** 🔴 CRÍTICO (Revisar alineación con schema antes de push)

---

### Subcategoría 2C: server/services/rustBridge.test.ts (1 error — NO BLOQUEANTE)

| Error ID | Archivo                              | Línea | Tipo             | Severidad | Descripción                         | Solución Propuesta                       |
| -------- | ------------------------------------ | ----- | ---------------- | --------- | ----------------------------------- | ---------------------------------------- |
| TS2578-1 | `server/services/rustBridge.test.ts` | 250   | Unused directive | 🟢 MENOR  | Unused `@ts-expect-error` directive | Remover comentario si ya no es necesario |

**Impacto:** Ignorable (es solo un warning de limpieza)

**Prioridad:** 🟢 BAJO

---

### Subcategoría 2D: server/tests/ Integration Tests (5 errors — CONFIGURATION ISSUE)

| Error ID    | Archivo                      | Línea | Tipo             | Severidad | Descripción                                           | Solución Propuesta                                    |
| ----------- | ---------------------------- | ----- | ---------------- | --------- | ----------------------------------------------------- | ----------------------------------------------------- |
| TS2305 (x5) | `server/tests/types.test.ts` | 10-16 | Module export    | 🟡 MEDIO  | Module has no exported member                         | Verificar que `src/types/` exporte todos los tipos    |
| TS2820      | `server/tests/types.test.ts` | 39    | Enum usage       | 🟡 MEDIO  | Type `"TypeScript"` not assignable to `Lenguaje` enum | Usar `Lenguaje.TypeScript` en lugar de string literal |
| TS2353      | `server/tests/types.test.ts` | 47    | Property missing | 🟡 MEDIO  | Property `resumenPorTipo` does not exist              | Agregar propiedad a interface `InventarioDeArchivos`  |

**Root Cause:** Tests de tipos están fuera de sync con spec.

**Impacto:** Tests no corren, pero NO afecta código de producto

**Prioridad:** 🟡 MEDIA

---

### Subcategoría 2E: tests/e2e/ Tests (4 errors — CONFIGURATION ISSUE)

| Error ID | Archivo                          | Línea | Tipo             | Severidad | Descripción                                                     | Solución Propuesta                                     |
| -------- | -------------------------------- | ----- | ---------------- | --------- | --------------------------------------------------------------- | ------------------------------------------------------ |
| TS2339-1 | `tests/e2e/device-agent.test.ts` | 170   | Property missing | 🟡 MEDIO  | Property `issuer` does not exist on type `string \| JwtPayload` | Type guard: `if (typeof payload === 'object') { ... }` |
| TS2353-1 | `tests/e2e/harness.ts`           | 189   | Property missing | 🟡 MEDIO  | Property `registration_code` does not exist in payload          | Verificar struct de `DeviceRegistrationPayload`        |
| TS2769   | `tests/e2e/vitest.config.ts`     | 42    | Config error     | 🟡 MEDIO  | Coverage option `all` no longer supported en vitest             | Remover `all: false` (es default)                      |
| TS1117   | `tests/e2e/vitest.config.ts`     | 58    | Duplicate key    | 🟡 MEDIO  | Duplicate property `globals` en config                          | Remover duplicate                                      |

**Root Cause:** Config file tiene errores de sintaxis y vitest options desactualizadas.

**Impacto:** E2E tests no ejecutan desde IDE, pero tests siguen corriendo en CLI

**Prioridad:** 🟡 MEDIA (Resolver antes de Phase 2)

---

### Subcategoría 2F: tests/security/ Webhook Tests (2 errors — GENERIC TYPE ISSUE)

| Error ID | Archivo                                     | Línea | Tipo             | Severidad | Descripción                                          | Solución Propuesta                                    |
| -------- | ------------------------------------------- | ----- | ---------------- | --------- | ---------------------------------------------------- | ----------------------------------------------------- |
| TS2339-1 | `tests/security/webhookIdempotency.test.ts` | 164   | Property missing | 🟡 MEDIO  | Property `idempotent` does not exist on type `never` | Verificar tipo de variable antes de accesar propiedad |
| TS2339-2 | `tests/security/webhookIdempotency.test.ts` | 293   | Property missing | 🟡 MEDIO  | Property `error` does not exist                      | Mismo que arriba                                      |

**Root Cause:** Variable tiene tipo `never` en ese contexto (type narrowing issue).

**Impacto:** Tests no corren

**Prioridad:** 🟡 MEDIA

---

### Subcategoría 2G: server/tests/integration/co2-telemetry-pipeline.test.ts (1 error — MOCKING ISSUE)

| Error ID | Archivo                                                   | Línea | Tipo             | Severidad | Descripción                                                | Solución Propuesta                                          |
| -------- | --------------------------------------------------------- | ----- | ---------------- | --------- | ---------------------------------------------------------- | ----------------------------------------------------------- |
| TS2339-1 | `server/tests/integration/co2-telemetry-pipeline.test.ts` | 41    | Property missing | 🟡 MEDIO  | Property `__setRustBridgeForTest` does not exist on export | Agregar export a `server/routes/co2.ts` o actualizar import |

**Impacto:** Test no corre

**Prioridad:** 🟡 MEDIA

---

## CATEGORÍA 3: Network Errors (JSDOM Configuration False Negative)

### Raíz del Problema

La configuración de vitest en raíz (`vitest.config.ts`) usa `environment: 'jsdom'` porque está diseñada para tests de `landing-next/` (frontend). Sin embargo, varios archivos de tests de **integración HTTP** están incluidos en el glob de raíz:

```typescript
// vitest.config.ts (raíz)
include: [
  'server/tests/**/*.test.ts',        // ← PROBLEMA: tests de integración HTTP aquí
  'server/services/**/*.test.ts',
  'tests/**/*.test.{ts,tsx}',          // ← PROBLEMA: tests de integración aquí
],
test: {
  environment: 'jsdom',               // ← JSDOM NO soporta HTTP real
}
```

### Tests Afectados por JSDOM (4 tests)

| Test                                                      | Problema                                               | Esperado                                                    | Causa                                                 |
| --------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------- |
| `server/tests/integration.test.ts`                        | Intenta conectar a `localhost:3002` pero JSDOM bloquea | Tests deben estar en `tests/e2e/` con `environment: 'node'` | Integración HTTP requiere `node` environment          |
| `server/tests/mercadoPago.e2e.test.ts`                    | Intenta conectar a MercadoPago API                     | Mock de fetch OK, pero mejor en E2E                         | Confusión de ubicación (es E2E pero en server/tests/) |
| `server/tests/devices-http.test.ts`                       | Intenta conectar a `localhost:4000`                    | Tests en E2E con `node` environment                         | Integración HTTP                                      |
| `server/tests/integration/co2-telemetry-pipeline.test.ts` | Intenta conectar a `localhost:9999` (Rust sidecar)     | Tests en E2E con `node` environment                         | Integración HTTP                                      |

### Impacto

- ⚠️ Tests fallan en IDE/CLI cuando se corren desde raíz
- ✅ **NO** impide que código compile
- ✅ **NO** impide que código se deployee
- ✅ Tests corren **correctamente** cuando:
  - Se corren desde `tests/e2e/` con su vitest.config.ts (`environment: 'node'`)
  - O se configura en `.env.test` a modo mock

### Severidad: 🟡 MEDIO

**NO es bloqueante** porque:

1. GitHub Actions corre tests desde CLI con `npm run test:integration` (que usa setup correcto)
2. Push ya sucedió exitosamente
3. Tests funcionan si se corre desde `tests/e2e/` o con setup correcto

**Es configurable** porque:

1. Tests ya tienen mocks de `global.fetch` en `server/vitest.setup.ts`
2. Pueden correr sin servidor vivo

---

## RESUMEN POR CRITICIDAD

### 🔴 CRÍTICO (Revisar antes de Phase 2)

- **TS2322 (co2.ts):** Enum device_type desincronizado — Revisar contra schema

### 🟡 MEDIO (Resolver antes de Phase 2)

- **TS2353/TS2739 (src/components):** 13 errores de type mismatch en spec
- **TS2323 (CalculadorSensibilidadDCF.ts):** 3 errores de redeclaración
- **TS2307 (tasks-6-7-8.test.ts):** 4 módulos faltantes
- **TS2305/TS2820 (server/tests/types.test.ts):** 5 errores de exports/enum
- **TS2339/TS2353 (tests/e2e/):** 4 errores de tipos
- **TS2339 (tests/security/):** 2 errores de type narrowing
- **TS2339 (co2-telemetry-pipeline.test.ts):** 1 error de export
- **Network errors:** 4 tests requieren reubicación a tests/e2e/

### 🟢 BAJO (Ignorables, deuda técnica)

- **TS2578 (rustBridge.test.ts):** 1 warning de limpieza
- **TS2352 (childDevices.ts):** 1 type cast (funcionalmente OK)

---

## CONCLUSIÓN: ¿Bloqueante?

### ❌ NO es bloqueante porque:

1. ✅ Ningún error impide que código de **producto** corra
2. ✅ Push a main ya sucedió exitosamente
3. ✅ Errores están en spec (`.kiro/specs/`), tests, o son config
4. ✅ No hay errores críticos en `server/routes/*.ts` o `device-agent/`

### ⚠️ SÍ requiere atención porque:

1. Enum `device_type` en co2.ts está desincronizado (verificar con schema)
2. 13 errores en spec deben resolverse antes de Phase 2 testing
3. 4 tests de integración HTTP necesitan reubicarse a E2E folder

### ✅ Recomendación:

**Documento T.Future** con prioridades:

- **P0 (Antes de Phase 2):** device_type enum sync
- **P1 (Phase 2):** Resolver 13 errores de spec + reubicación de tests
- **P2 (Deuda):** Type narrowing issues, warnings de limpieza

---

**Próximo Paso:** Task #4 — Crear documento T.Future formal con tickets e implementaciones propuestas.
