> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Test Coverage Audit — ByeBut

**Fecha:** 6 de Agosto, 2026  
**Estado Actual:** ~15% cobertura estimada  
**Objetivo:** 25% (+50 tests nuevos)

---

## 📊 Estado Actual

### Tests Existentes

```
E2E Tests (/e2e/):         10 archivos (.spec.ts)
├── auth-flow.spec.ts
├── child-management.spec.ts
├── critical-flow.spec.ts
├── enforcement.spec.ts
├── family-loop.spec.ts
├── gamification-flow.spec.ts
├── landing-journey.spec.ts
├── mercado-pago-webhook.spec.ts
├── no-mocks.spec.ts
└── onboarding-flow.spec.ts

Unit Tests (/src/__tests__/ + /src/test/):  ~3-5 archivos
├── Algunos componentes testados
└── Coverage muy baja

Total tests: ~13-15 archivos
Cobertura estimada: 15%
```

### Framework & Tooling

- **Test Runner:** Vitest (rápido, Vite-native)
- **E2E:** Playwright (bien configurado)
- **Coverage Tool:** v8 (Vitest built-in)
- **Scripts:** `npm run test`, `npm run test:coverage`, `npm run test:ui`

---

## 🔴 Gaps Identificados (Prioridad Alta)

### 1. **Lib Utilities (CRÍTICO)** — 11 archivos sin tests

```
/src/lib/
├── analytics.ts              ❌ Sin test (usado en múltiples componentes)
├── consent.ts                ❌ Sin test (GDPR-critical)
├── crmIntegration.ts         ❌ Sin test (integración de terceros)
├── featureFlags.ts           ❌ Sin test (usado en features)
├── performanceMonitor.ts     ❌ Sin test (monitoreo crítico)
├── preferencesCache.ts       ❌ Sin test (cache local)
├── supabase.ts               ❌ Sin test (backend queries)
├── websocketClient.ts        ❌ Sin test (realtime)
├── api.ts                    ✓ Tiene api.test.ts (1/8)
└── 3 más...
```

**Impacto:** Cambios a lib/ rompen cosas silenciosamente.

---

### 2. **Components (IMPORTANTE)** — ~79 componentes

```
/src/components/
├── Family*                   ⚠️  Sin tests (muy pocos)
├── Auth*                     ⚠️  Sin tests (crítico)
├── Dashboard*                ⚠️  Sin tests (complejo)
├── Curfew*                   ⚠️  Sin tests (core feature)
└── Más...
```

**Estimation:** ~70 componentes sin tests. Priorizar top 10 más críticos.

---

### 3. **Hooks** — ~5-10 archivos

```
/src/hooks/
├── useAuth.ts                ❌ Sin test
├── useFeatures.ts            ❌ Sin test
├── usePushNotifications.ts   ❌ Sin test
└── Más...
```

**Impacto:** Lógica compartida, cambios rompen UI.

---

### 4. **Server/Backend** — ?

```
/server/
├── routes/                   ⚠️  Parcialmente testeado vía E2E
├── middleware/               ❌ Sin unit tests
├── services/                 ⚠️  Algunos tests, no todos
└── db/migrations/            ❌ Sin tests de schema
```

**Estimación:** Server tiene ~30% cobertura, podría mejorar.

---

## 🎯 Plan de Testing (50 Tests Nuevos)

### Fase 1: Lib Utilities (CRÍTICO) — 15 tests

```
1. analytics.ts                5 tests (track events, buffer, flush)
2. consent.ts                  4 tests (get, set, validation)
3. featureFlags.ts             3 tests (active, cache, toggle)
4. performanceMonitor.ts       3 tests (mark, measure, report)
```

**Esfuerzo:** ~4 horas (tests simples, sin dependencias complejas)

---

### Fase 2: Hooks (Lógica Compartida) — 12 tests

```
1. useAuth.ts                  4 tests (login, logout, state)
2. useFeatures.ts              4 tests (flag evaluation, cache)
3. usePushNotifications.ts     4 tests (subscribe, send, retry)
```

**Esfuerzo:** ~5 horas (requiere mocking de React, requiere más setup)

---

### Fase 3: Componentes Core (Top 10) — 15 tests

```
1. FamilyDashboard.tsx         2 tests (render, data fetch)
2. AuthModal.tsx               2 tests (inputs, submission)
3. CurfewOverlay.tsx           2 tests (schedule logic, display)
4. ChildOnboarding.tsx         2 tests (flow, validation)
5. Más...                      5 tests (otros componentes críticos)
```

**Esfuerzo:** ~6 horas (componentes complejos, requieren mocking)

---

### Fase 4: Server/Backend — 8 tests

```
1. Auth routes                 3 tests (login, register, verify)
2. GDPR exports                2 tests (format, completeness)
3. Payment webhooks            3 tests (signature, idempotency)
```

**Esfuerzo:** ~4 horas (server tests más rápidos)

---

## 📋 Checklist de Implementación

### Por archivo (lib utilities):

```
[_] analytics.ts
    [_] test: track() evento simple
    [_] test: track() buffer > limit
    [_] test: batch() y flush()
    [_] test: error handling
    [_] test: offline resilience

[_] consent.ts
    [_] test: getConsent() (exists/not)
    [_] test: setConsent() validación
    [_] test: GDPR compliance checks
    [_] test: timestamp tracking

[_] featureFlags.ts
    [_] test: isActive() básico
    [_] test: cache behavior
    [_] test: setFlag() y override
    [_] test: A/B test randomness

[_] performanceMonitor.ts
    [_] test: mark/measure API
    [_] test: aggregation
    [_] test: threshold alerts
    [_] test: memory cleanup
```

### Hooks:

```
[_] useAuth.ts (4 tests)
[_] useFeatures.ts (4 tests)
[_] usePushNotifications.ts (4 tests)
```

### Componentes Top 10:

```
[_] FamilyDashboard (2 tests)
[_] AuthModal (2 tests)
[_] CurfewOverlay (2 tests)
[_] ChildOnboarding (2 tests)
[_] Más... (5 tests)
```

### Server:

```
[_] Auth routes (3 tests)
[_] GDPR exports (2 tests)
[_] Payment webhooks (3 tests)
```

---

## 🔧 Setup & Tooling

### Para Unit Tests (Vitest):

```typescript
// vitest.config.ts (ya existe, review)
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      exclude: ['src/**/*.test.ts', 'src/**/*.spec.tsx'],
      lines: 25,
      functions: 25,
      branches: 25,
      statements: 25,
    },
  },
});
```

### Para E2E (Playwright):

```
Already configured in e2e/playwright.config.ts
✓ Chromium, Firefox, Webkit
✓ Headless + headed modes
✓ Screenshots on failure
```

---

## 📈 Expected Coverage After 50 Tests

| Métrica    | Antes | Después | Delta |
| ---------- | ----- | ------- | ----- |
| Lines      | 15%   | 25%     | +10%  |
| Functions  | 15%   | 25%     | +10%  |
| Branches   | 12%   | 20%     | +8%   |
| Statements | 15%   | 25%     | +10%  |

**Estimado:** 50 tests bien escritos → +10% cobertura general

---

## ⏱️ Timelines

| Fase           | Archivos | Tests  | Horas        | Deadline   |
| -------------- | -------- | ------ | ------------ | ---------- |
| 1. Lib         | 8        | 15     | 4            | Aug 7      |
| 2. Hooks       | 3        | 12     | 5            | Aug 8      |
| 3. Componentes | 10       | 15     | 6            | Aug 9      |
| 4. Server      | 5        | 8      | 4            | Aug 10     |
| **TOTAL**      | **26**   | **50** | **19 horas** | **Aug 10** |

---

## Next Steps

1. ✓ Audit completado (este doc)
2. → Crear tests según checklist
3. → Ejecutar `npm run test:coverage` frecuentemente
4. → Mantener >25% como baseline
