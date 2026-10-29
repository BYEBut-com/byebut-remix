# T.Future Tickets — Resolución de Hallazgos No-Bloqueantes

**Fecha:** 2026-08-31  
**Creado por:** Kiro Agent  
**Clasificación:** Tickets de Deuda Técnica NO-BLOQUEANTES  
**Timeline recomendado:** Phase 2 (Sept 1-7)

---

## Ticket T.Future-1: FIX device_type Enum Desincronización (CRÍTICO)

**ID:** T.Future-1  
**Severidad:** 🔴 CRÍTICO  
**Prioridad:** P0 (Resolver antes de Phase 2 testing)  
**Esfuerzo:** 0.5-1 hora  
**Tipo:** Bug de schema

### Descripción

En `server/routes/co2.ts`, líneas 50 y 110, el código intenta asignar `device_type` que puede ser `"tv"`, pero el tipo en `DeviceTokenPayload` o el enum en `device.ts` **no incluye** `"tv"`.

```typescript
// Error TS2322 en co2.ts:50
Type '"smartphone" | "tablet" | "laptop" | "desktop" | "smart_tv" | "server" | "tv"'
is not assignable to type '"smartphone" | "tablet" | "laptop" | "desktop" | "smart_tv" | "server"'
```

### Root Cause

Enum de `device_type` está desincronizado entre:

- Schema en `server/schemas/device.ts` (¿qué incluye?)
- Usage en `server/routes/co2.ts` (usa `"tv"`)
- Database `devices_unified` (¿permite `"tv"`?)

### Solución Propuesta

**Opción A:** Si `"tv"` es válido (smart TV device)

```typescript
// En server/schemas/device.ts
const DEVICE_TYPE_ENUM = z.enum([
  'smartphone',
  'tablet',
  'laptop',
  'desktop',
  'smart_tv',
  'server',
  'tv', // ← AGREGAR AQUÍ
]);
```

**Opción B:** Si `"tv"` es ERROR en el código

```typescript
// En server/routes/co2.ts, línea 50
- device_type: 'tv',
+ device_type: 'smart_tv',  // Usar enum canónico
```

### Aceptación

- [ ] Verificar en `product-truth` rule si `device_type` debe incluir `"tv"`
- [ ] Actualizar schema y/o código para sincronizar
- [ ] Ejecutar `npx tsc --noEmit` → Sin errores TS2322 en co2.ts
- [ ] Tests: `npm run test:integration` → Co2 tests pasan

### Asignado a

Revisor de producto (humanso) — necesita decisión de dominio

---

## Ticket T.Future-2: FIX Spec Valoración Type Mismatches (TIPO BULK)

**ID:** T.Future-2  
**Severidad:** 🟡 MEDIO  
**Prioridad:** P1 (Resolver en Phase 2)  
**Esfuerzo:** 2-3 horas  
**Tipo:** Refactoring de tipos

### Descripción

13 errores de type mismatch en spec de valoración (src/components y src/test). Root cause: **Interfaces en `src/types/` fueron redefinidas pero componentes no se actualizaron**.

### Errores Agrupados

#### Grupo 2A: Property `atribuci├│n` Missing (4 errores)

```
❌ src/components/AggregatorDeAtribuci├│n.ts (3 líneas)
❌ src/components/AggregatorDeAtribuci├│n.test.ts (1 línea)
```

**Solución:**

```typescript
// En src/types/scanner.ts, interface InfoDelArchivo
export interface InfoDelArchivo {
  ruta: string;
  lenguaje: Lenguaje;
  tamaño: number;
  sloc: number;
  complejidad: number;
  atribuci├│n?: {           // ← AGREGAR ESTA PROPIEDAD
    autor?: string;
    porcentaje?: number;
  };
  // ... resto de propiedades
}
```

**Tests a correr:**

```bash
npx tsc --noEmit
npx vitest run src/components/AggregatorDeAtribuci├│n.test.ts
```

---

#### Grupo 2B: Property `ubicaci├│n` Missing (6 errores)

```
❌ src/test/CalculadorRCNLD.test.ts (1 línea)
❌ src/test/GeneradorDeReportesMarkdown.test.ts (2 líneas)
❌ src/test/generateSampleReport.ts (3 líneas)
```

**Solución:**

```typescript
// En src/types/, interface ProblemaDeDeudaT├®cnica
export interface ProblemaDeDeudaT├®cnica {
  id: string;
  tipo: string;
  severidad: 'low' | 'medium' | 'high' | 'critical';
  ubicaci├│n?: {            // ← AGREGAR ESTA PROPIEDAD
    archivo: string;
    línea: number;
  };
  // ... resto de propiedades
}
```

**Tests a correr:**

```bash
npx vitest run src/test/CalculadorRCNLD.test.ts
npx vitest run src/test/GeneradorDeReportesMarkdown.test.ts
npx vitest run src/test/generateSampleReport.ts
```

---

#### Grupo 2C: InventarioDeArchivos Type Mismatch (3 errores)

```
❌ src/components/ScannerDeWorkspace.ts (1 línea)
❌ src/test/detectarModulos.test.ts (2 líneas)
```

**Root Cause:** Retorno en `ScannerDeWorkspace.ts` falta propiedades de `InventarioDeArchivos`.

**Solución:**

```typescript
// En src/components/ScannerDeWorkspace.ts, línea 138
return {
  archivos: scannedFiles,
  resumen: {
    totalArchivos: scannedFiles.length,
    totalTama├▒o: totalSize,
    archivoPorLenguaje: languageDistribution,
    exclusionesAplicadas: appliedExclusions,
  },
  totalArchivos: scannedFiles.length,     // ← AGREGAR
  totalSLOC: totalSloc,                    // ← AGREGAR
  totalTama├▒o: totalSize,                 // ← AGREGAR
};
```

**Tests a correr:**

```bash
npx vitest run src/test/detectarModulos.test.ts
npx vitest run src/components/ScannerDeWorkspace.ts
```

### Aceptación

- [ ] Agregar propiedades faltantes a interfaces en `src/types/`
- [ ] Actualizar componentes para completar retornos
- [ ] `npx tsc --noEmit` → Sin errores en src/
- [ ] `npm run test` en spec dir → Todos los tests PASS

---

## Ticket T.Future-3: FIX Export/Declaration Conflicts en CalculadorSensibilidadDCF

**ID:** T.Future-3  
**Severidad:** 🟡 MEDIO  
**Prioridad:** P1  
**Esfuerzo:** 0.5 horas  
**Tipo:** Duplicación de código

### Descripción

```
❌ src/components/CalculadorSensibilidadDCF.ts (líneas 108 y 379)
ERROR TS2323: Cannot redeclare exported variable 'generarRangosPredeterminados'
```

### Solución

1. **Abrir archivo:** `src/components/CalculadorSensibilidadDCF.ts`
2. **Buscar:** `export.*generarRangosPredeterminados`
3. **Encontrar:** Dos declaraciones duplicadas (una está comentada o es copia)
4. **Eliminar:** Una de las dos (mantener la más reciente)

**Después de fix:**

```bash
npx tsc --noEmit
# Esperado: Sin errores TS2323
```

### Aceptación

- [ ] Una sola declaración de `generarRangosPredeterminados`
- [ ] `npx tsc --noEmit` → Sin errores TS2323

---

## Ticket T.Future-4: FIX GeneradorDeVisualizaciones Export Conflicts

**ID:** T.Future-4  
**Severidad:** 🟡 MEDIO  
**Prioridad:** P1  
**Esfuerzo:** 0.5 horas  
**Tipo:** Duplicación de exports

### Descripción

```
❌ src/components/GeneradorDeVisualizaciones.ts (línea 361)
ERROR TS2484: Export declaration conflicts with exported declaration of 'DatosParaVisualizar' y 'Visualizaci├│n'
```

### Solución

```typescript
// En GeneradorDeVisualizaciones.ts, línea 361
// Revisar si hay múltiples exports del mismo nombre
// Consolidar en un export único

export interface DatosParaVisualizar { /* ... */ }
export type Visualizaci├│n = { /* ... */ }

// ← Remover duplicate exports más abajo
```

### Aceptación

- [ ] Una sola declaración de `DatosParaVisualizar`
- [ ] Una sola declaración de `Visualizaci├│n`
- [ ] `npx tsc --noEmit` → Sin errores TS2484

---

## Ticket T.Future-5: FIX Module Import Errors en tests/tasks-6-7-8.test.ts

**ID:** T.Future-5  
**Severidad:** 🟡 MEDIO  
**Prioridad:** P1  
**Esfuerzo:** 1 hora  
**Tipo:** Missing modules

### Descripción

```
❌ tests/tasks-6-7-8.test.ts (líneas 12, 16, 17, 23)
ERROR TS2307: Cannot find module '../components/CalculadorDCF'
ERROR TS2307: Cannot find module '../components/CalculadorSensibilidadDCF'
ERROR TS2307: Cannot find module '../components/GeneradorDeExcel'
ERROR TS2307: Cannot find module '../config/schema'
```

### Solución Propuesta

**Opción A:** Crear archivos faltantes

```bash
# Si estos módulos NO deben existir, eliminar los imports del test
touch src/components/CalculadorDCF.ts
touch src/components/CalculadorSensibilidadDCF.ts
touch src/components/GeneradorDeExcel.ts
touch src/config/schema.ts
```

**Opción B:** Actualizar imports (si los módulos están en otro path)

```typescript
// En tests/tasks-6-7-8.test.ts, línea 12
- import { CalculadorDCF } from '../components/CalculadorDCF';
+ import { CalculadorDCF } from '../components/Calculador'; // ← Path correcto
```

**Opción C:** Eliminar test si es obsoleto

```typescript
// Si el test ya no es relevante, deletear tests/tasks-6-7-8.test.ts
```

### Aceptación

- [ ] Módulos importados existen Y se pueden importar sin error
- [ ] O: test fue eliminado si es obsoleto
- [ ] `npx tsc --noEmit` → Sin errores TS2307

---

## Ticket T.Future-6: FIX tests/e2e Config Errors

**ID:** T.Future-6  
**Severidad:** 🟡 MEDIO  
**Prioridad:** P1  
**Esfuerzo:** 0.5 horas  
**Tipo:** Config + Type errors

### Descripción

```
❌ tests/e2e/vitest.config.ts (líneas 42, 58)
ERROR TS2769: Coverage option 'all' no longer supported
ERROR TS1117: Duplicate property 'globals'
```

### Solución

```typescript
// En tests/e2e/vitest.config.ts

export default defineConfig({
  test: {
    environment: 'node',
    root: path.resolve(__dirname, '../..'),
    include: ['tests/e2e/**/*.test.ts'],
    exclude: ['node_modules', 'dist', '.idea', '.git', '.cache'],
    testTimeout: 30000,
    setupFiles: ['./server/vitest.setup.ts'],
    globals: true, // ← ÚNICO, remover duplicate
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['server/**/*.ts', 'device-agent/**/*.py'],
      exclude: ['node_modules/', 'dist/', 'server/dist/', '**/*.test.ts', '**/__tests__/**'],
      // ← REMOVER: all: false,  (no es válido en vitest moderno)
      lines: 70,
      functions: 70,
      branches: 70,
      statements: 70,
    },
    reporters: ['verbose'],
    threads: false,
    isolate: true,
    singleThread: true,
    hookTimeout: 10000,
    env: {/* ... */},
  },
});
```

### Aceptación

- [ ] `npx tsc --noEmit` en tests/e2e/ → Sin errores TS2769, TS1117
- [ ] Config file es válido

---

## Ticket T.Future-7: FIX E2E Test Type Errors

**ID:** T.Future-7  
**Severidad:** 🟡 MEDIO  
**Prioridad:** P1  
**Esfuerzo:** 1 hora  
**Tipo:** Type narrowing + JWT parsing

### Descripción

```
❌ tests/e2e/device-agent.test.ts (línea 170)
ERROR TS2339: Property 'issuer' does not exist on type 'string | JwtPayload'

❌ tests/e2e/harness.ts (línea 189)
ERROR TS2353: Property 'registration_code' does not exist in 'DeviceRegistrationPayload'
```

### Solución

**Para device-agent.test.ts:**

```typescript
// Línea 170, antes:
const issuer = payload.issuer; // ← Error: payload puede ser string

// Después:
const payload = jwt.decode(token);
if (typeof payload === 'object' && payload !== null) {
  const issuer = payload.issuer; // ← OK: type guard aplicado
}
```

**Para harness.ts:**

```typescript
// Línea 189, revisar interface DeviceRegistrationPayload
// En server/schemas/device.ts o types/:

interface DeviceRegistrationPayload {
  device_id: string;
  user_id: string;
  device_uuid: string;
  registration_code?: string; // ← AGREGAR SI NO EXISTE
  // ... resto de propiedades
}
```

### Aceptación

- [ ] `npx tsc --noEmit` → Sin errores TS2339, TS2353
- [ ] JWT parsing tiene type guards
- [ ] `DeviceRegistrationPayload` incluye propiedades esperadas

---

## Ticket T.Future-8: FIX Security Tests Type Narrowing

**ID:** T.Future-8  
**Severidad:** 🟡 MEDIO  
**Prioridad:** P1  
**Esfuerzo:** 0.5 horas  
**Tipo:** Type narrowing

### Descripción

```
❌ tests/security/webhookIdempotency.test.ts (líneas 164, 293)
ERROR TS2339: Property 'idempotent' does not exist on type 'never'
ERROR TS2339: Property 'error' does not exist on type 'never'
```

### Root Cause

Variable tiene tipo `never` (unreachable) en contexto condicional.

### Solución

```typescript
// Línea 164, antes:
const result = someFunc();
const idempotent = result.idempotent; // ← result es 'never'

// Después: Agregar type guard
const result = someFunc();
if (result && 'idempotent' in result) {
  const idempotent = result.idempotent; // ← OK
}
```

### Aceptación

- [ ] `npx tsc --noEmit` → Sin errores TS2339
- [ ] Type guards antes de accesar propiedades

---

## Ticket T.Future-9: FIX Co2 Telemetry Pipeline Test Export

**ID:** T.Future-9  
**Severidad:** 🟡 MEDIO  
**Prioridad:** P1  
**Esfuerzo:** 0.5 horas  
**Tipo:** Export mocking

### Descripción

```
❌ server/tests/integration/co2-telemetry-pipeline.test.ts (línea 41)
ERROR TS2339: Property '__setRustBridgeForTest' does not exist on type
```

### Solución

**En `server/routes/co2.ts`:** Agregar export para testing

```typescript
// Al final del archivo:
export function __setRustBridgeForTest(bridge: RustSidecarBridge) {
  // Permite inyección de mock bridge en tests
}
```

O alternativamente, **actualizar el test** para no depender de esto:

```typescript
// En test, usar vi.mock en lugar de acceso directo
vi.mock('../../services/rustBridge', () => ({
  RustSidecarBridge: MockRustSidecarBridge,
}));
```

### Aceptación

- [ ] `npx tsc --noEmit` → Sin errores TS2339
- [ ] Test puede inyectar mock bridge

---

## Ticket T.Future-10: Reorganizar Tests de Integración HTTP (REFACTORING)

**ID:** T.Future-10  
**Severidad:** 🟡 MEDIO  
**Prioridad:** P2 (Phase 2, no urgente)  
**Esfuerzo:** 2 horas  
**Tipo:** Reorganización

### Descripción

**Problema:** Tests de integración HTTP están en `server/tests/` pero corren bajo JSDOM environment (raíz vitest.config.ts). Necesitan `node` environment para conectar a servidor.

**Archivos afectados:**

- `server/tests/integration.test.ts`
- `server/tests/mercadoPago.e2e.test.ts`
- `server/tests/devices-http.test.ts`
- `server/tests/integration/co2-telemetry-pipeline.test.ts`

### Solución

**Opción A:** Mover tests a `tests/e2e/`

```bash
# Mover archivos:
mv server/tests/integration.test.ts tests/e2e/backend.test.ts
mv server/tests/mercadoPago.e2e.test.ts tests/e2e/mercadoPago.test.ts
# ... etc

# Estos tests ya correrán bajo tests/e2e/vitest.config.ts (environment: 'node')
```

**Opción B:** Configurar vitest para excludir estos tests de raíz

```typescript
// En vitest.config.ts (raíz)
exclude: [
  'node_modules/**',
  'dist/**',
  'server/tests/integration/**', // ← EXCLUIR
  'server/tests/**e2e**', // ← EXCLUIR
  // ... resto
];
```

### Aceptación

- [ ] Tests de integración HTTP corren desde E2E config (environment: 'node')
- [ ] No hay conflictos de JSDOM/node environment
- [ ] `npm run test:integration` pasa

---

## Ticket T.Future-11: FIX Unused @ts-expect-error (LIMPIEZA)

**ID:** T.Future-11  
**Severidad:** 🟢 BAJO  
**Prioridad:** P3 (Deuda, no urgente)  
**Esfuerzo:** 0.25 horas  
**Tipo:** Code cleanup

### Descripción

```
❌ server/services/rustBridge.test.ts (línea 250)
WARNING TS2578: Unused '@ts-expect-error' directive
```

### Solución

```typescript
// Línea 250, remover el comentario si ya no hay error:
// @ts-expect-error accessing private constructor option via cast
const testBridge = new LocalBridge('http://localhost:9998', {/* ... */});

// Si el error ya no existe:
const testBridge = new LocalBridge('http://localhost:9998', {/* ... */});
```

### Aceptación

- [ ] Remover comentario O verificar que error existe
- [ ] `npx tsc --noEmit` → Sin warnings TS2578

---

## Sumario de Tickets por Timeline

### 🔴 CRÍTICO — Resolver AHORA (antes de Phase 2)

- **T.Future-1:** device_type enum sync (necesita decisión de producto)

### 🟡 MEDIO — Phase 2 (Sept 1-7)

- **T.Future-2:** Spec type mismatches (2-3 horas)
- **T.Future-3:** Redeclaración de functions (0.5 horas)
- **T.Future-4:** Export conflicts (0.5 horas)
- **T.Future-5:** Missing modules (1 hora)
- **T.Future-6:** Config errors (0.5 horas)
- **T.Future-7:** E2E test types (1 hora)
- **T.Future-8:** Security type narrowing (0.5 horas)
- **T.Future-9:** Export mocking (0.5 horas)
- **T.Future-10:** Reorganizar tests HTTP (2 horas)

### 🟢 BAJO — Phase 3+ (Deuda técnica)

- **T.Future-11:** Code cleanup (0.25 horas)

---

## Esfuerzo Total Estimado

- **Crítico:** 0.5-1 hora (decision only)
- **Medio:** ~10 horas (Phase 2)
- **Bajo:** 0.25 horas (cleanup)

**Total:** ~10-11 horas (1-2 días de trabajo dedicado)

---

## Recomendación

### Antes de Phase 2 Testing (Sept 1):

1. ✅ Resolver T.Future-1 (device_type) — BLOCKER
2. ⚠️ Validar si otros tickets son REALMENTE bloqueantes para tests

### Durante Phase 2 (Sept 1-7):

1. Ejecutar T.Future-2 a T.Future-9 en paralelo
2. Validar que Phase 2 tests pasen después

### Phase 3+ (Deuda):

1. T.Future-10 (reorganizar tests)
2. T.Future-11 (cleanup)

---

**Próximo Paso:** Task #5 — Actualizar DECISION_LOG y NEXT_STEPS con estos findings.
