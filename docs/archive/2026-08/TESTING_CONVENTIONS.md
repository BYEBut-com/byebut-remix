# Testing Conventions - ByeBut Remix

Este documento define las convenciones y configuraciones estándar de testing para el proyecto ByeBut Remix.

## Última actualización
**Fecha:** 2026-08-25  
**Estado:** ✅ Configuraciones estandarizadas

---

## Estructura de Testing

### Configuraciones por Contexto

El proyecto tiene dos contextos de testing principales:

1. **Raíz (Backend/Server)**: Tests de servicios, middleware, rutas, y lógica de servidor
2. **landing-next (Frontend)**: Tests de componentes React, hooks, y lógica de UI Next.js

---

## Configuración Vitest Estándar

### Configuración Compartida

Ambos `vitest.config.ts` deben incluir:

```typescript
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    css: true,
    // ... resto de configuración
  },
});
```

### Exclusiones Estándar

**Todos los vitest.config.ts deben excluir:**

```typescript
exclude: [
  'node_modules/**',
  'dist/**',
  '.idea/**',
  '.git/**',
  '.cache/**',
  'rust-sidecar/**',
  'e2e/**',
  '.next/**',
  'out/**',
  'device-agent/**',
  '**/*.config.ts',
],
```

### Inclusiones por Contexto

**Raíz (Backend):**
```typescript
include: [
  '**/*.{test,spec}.?(c|m)[jt]s?(x)',
  'server/tests/**/*.test.ts',
  'server/services/**/*.test.ts',
  'server/middleware/**/*.test.ts',
  'server/routes/**/*.test.ts',
  'server/scripts/**/*.test.ts',
  'server/utils/**/*.test.ts',
  'tests/**/*.test.ts',
  'tests/**/*.test.tsx',
  'landing-next/src/**/*.{test,spec}.?(c|m)[jt]s?(x)'
],
```

**landing-next (Frontend):**
```typescript
include: [
  'src/**/*.{test,spec}.{ts,tsx,js,jsx}',
  'tests/**/*.{test,spec}.{ts,tsx,js,jsx}',
  '__tests__/**/*.{test,spec}.{ts,tsx,js,jsx}',
],
```

### Configuración de Coverage

**Ambos contextos deben tener:**

```typescript
coverage: {
  provider: 'v8',
  reporter: ['text', 'json', 'html'],
  reportsDirectory: './coverage',
  
  // Thresholds mínimos (mejora continua)
  thresholds: {
    lines: 60,
    functions: 55,
    branches: 50,
    statements: 60,
  },
  
  // Exclusiones estándar
  exclude: [
    'node_modules/**',
    '**/*.d.ts',
    '**/*.config.*',
    '**/*.test.ts',
    '**/*.test.tsx',
    '**/*.spec.ts',
    '**/*.spec.tsx',
    'e2e/**',
    // Frontend también excluye archivos especiales de Next.js
    'src/app/**/layout.tsx',
    'src/app/**/error.tsx',
    'src/app/**/loading.tsx',
    'src/app/**/not-found.tsx',
  ],
}
```

**Rutas críticas por contexto:**

- **Backend**: `server/services/**`, `server/middleware/**`, `server/routes/**`, `tests/**`
- **Frontend**: `src/components/**`, `src/hooks/**`, `src/lib/**`, `src/contexts/**`, `src/app/**`

---

## Setup Files (vitest.setup.ts)

### Backend Setup (`server/vitest.setup.ts`)

**Debe incluir mocks para:**
- ✅ Supabase client (createClient con métodos completos)
- ✅ Email service (sendEmail, sendDunningNotificationEmail, sendRetentionEmail)
- ✅ Analytics (trackEvent, getUserBehavior)
- ✅ MercadoPago (createPayment, retryPayment)
- ✅ Configuración de variables de entorno de test

### Frontend Setup (`landing-next/vitest.setup.ts`)

**Debe incluir mocks para:**
- ✅ `@testing-library/jest-dom` (matchers personalizados)
- ✅ Cleanup después de cada test
- ✅ Next.js router (`next/navigation`: useRouter, usePathname, useSearchParams, useParams)
- ✅ Next.js Image component
- ✅ Supabase client (versión frontend)
- ✅ PostHog (analytics frontend)
- ✅ canvas-confetti

---

## Scripts de Package.json

### Convención de Nombres

**Raíz (comandos globales):**
```json
{
  "test": "vitest",
  "test:ui": "vitest --ui",
  "test:coverage": "vitest --coverage",
  "test:e2e": "playwright test --config=e2e/playwright.config.ts"
}
```

**landing-next (comandos locales):**
```json
{
  "test:unit": "vitest",
  "test:unit:ui": "vitest --ui",
  "test:unit:coverage": "vitest --coverage",
  "test:e2e": "playwright test"
}
```

### Comandos Específicos por Feature

Los tests específicos de features se nombran con el patrón `test:<feature>`:

```json
{
  "test:mercadopago": "vitest server/tests/mercadoPago.e2e.test.ts --run",
  "test:new-services": "vitest server/services/*.test.ts --run"
}
```

---

## Convenciones de Archivos de Test

### Ubicación de Tests

1. **Co-located tests** (preferido): Al lado del archivo que testean
   ```
   server/services/dunningService.ts
   server/services/dunningService.test.ts
   ```

2. **Tests centralizados**: En carpeta `tests/` o `__tests__/`
   ```
   tests/integration/payment-flow.test.ts
   __tests__/unit/utils.test.ts
   ```

### Nomenclatura de Archivos

- Unit tests: `*.test.ts` o `*.spec.ts`
- Integration tests: `*.integration.test.ts`
- E2E tests: `*.e2e.test.ts`
- Component tests: `*.test.tsx`

---

## Ejecución de Tests

### Comandos Comunes

```bash
# Ejecutar todos los tests
npm test

# Ejecutar tests en modo watch
npm test

# Ejecutar tests con UI
npm run test:ui

# Ejecutar tests con coverage
npm run test:coverage

# Ejecutar tests E2E
npm run test:e2e

# Desde landing-next (frontend)
cd landing-next && npm run test:unit
```

### Modo Watch vs Run

- **Watch mode** (default): Ideal para desarrollo, re-ejecuta automáticamente
- **Run mode** (`--run`): Para CI/CD, ejecuta una sola vez y sale

---

## Coverage Thresholds

### Metas de Coverage Actual

| Métrica | Threshold Mínimo | Meta Ideal |
|---------|------------------|------------|
| Lines | 60% | 80% |
| Functions | 55% | 75% |
| Branches | 50% | 70% |
| Statements | 60% | 80% |

### Rutas Críticas con Mayor Cobertura

Estas rutas deben mantener > 70% de coverage:
- `server/services/**` (lógica de negocio core)
- `server/middleware/**` (autenticación, validación)
- `landing-next/src/hooks/**` (lógica compartida frontend)
- `landing-next/src/lib/**` (utilidades y helpers)

---

## Prevención de Problemas Comunes

### ❌ NO ejecutar tests de node_modules

**Problema:** Vitest recoge tests de dependencias (ej: bcrypt tests)

**Solución:** Siempre incluir `node_modules/**` en `exclude` y definir `include` explícitamente

### ❌ NO usar callbacks `done()` en Vitest

**Problema:** `done()` está deprecado en Vitest

**Solución:** Usar async/await y retornar Promises

### ❌ NO olvidar cleanup en tests de React

**Problema:** State de tests anteriores contamina tests siguientes

**Solución:** Incluir `afterEach(() => cleanup())` en setup

---

## Integración Continua

### Pre-commit Hooks

Los tests deben ejecutarse antes de commits importantes:

```json
{
  "husky": {
    "pre-commit": "npm run test:coverage"
  }
}
```

### CI/CD Pipeline

Secuencia recomendada:
1. Lint (`npm run lint`)
2. Type-check (`npm run type-check`)
3. Unit tests (`npm test -- --run`)
4. Coverage check (fallar si < thresholds)
5. E2E tests (`npm run test:e2e`)

---

## Troubleshooting

### Tests fallan con "module not found"

- Verificar `resolve.alias` en vitest.config.ts
- Verificar que los mocks en vitest.setup.ts estén correctos

### Coverage no genera reporte HTML

- Verificar que `@vitest/coverage-v8` esté instalado
- Verificar `coverage.reportsDirectory` en config

### Tests muy lentos

- Limitar `include` a solo archivos de test necesarios
- Usar `--run` en CI en lugar de watch mode
- Verificar que no se estén ejecutando tests de node_modules

---

## Recursos Adicionales

- [Vitest Docs](https://vitest.dev/)
- [Testing Library](https://testing-library.com/)
- [Playwright Docs](https://playwright.dev/)

---

## Changelog de Configuración

### 2026-08-25
- ✅ Estandarizadas configuraciones de exclude/include
- ✅ Añadido plugin react y css:true en todos los configs
- ✅ Configurados coverage thresholds en ambos contextos
- ✅ Expandidos mocks en landing-next/vitest.setup.ts
- ✅ Documentadas convenciones en este archivo
