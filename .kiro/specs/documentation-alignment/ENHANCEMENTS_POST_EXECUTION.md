# Optimizaciones Determinantes (Post-Ejecución)

**Para ejecutar DESPUÉS de que se completen TODAS las fases (1-4) + VALIDATION**

Estas optimizaciones elevan ByeBut de "bien documentada" a "extraordinariamente funcional"

---

## 🎯 Objetivo

Post-alineación documentaria, ejecutar 8-12 optimizaciones críticas que mejoren:

- **Performance**: Bundle size, render time, API response
- **Accesibilidad**: A11y, keyboard nav, screen readers
- **Observability**: Logging, metrics, error tracking
- **Testing**: E2E, unit tests, coverage
- **Developer Experience**: JSDoc, README, tipos TypeScript completos
- **Technical Debt Cleanup**: TODOs, console.log, deprecated code

---

## 📋 Optimizaciones Determinantes (Priorizadas)

### TIER 1: CRÍTICAS (Ejecutar inmediatamente post-Fase 4)

#### 1.1: Lazy-load ESG section + Component code-splitting

**Category**: Performance  
**Severity**: High  
**Area**: landing-next (page.tsx, EsgSection)  
**Description**:
ESG section ahora está DESPUÉS de benefits con toggle. Si usuario NO lo abre, no cargar componente.

- Implementar: `const EsgSection = dynamic(() => import('./EsgSection'), { ssr: false })`
- Benefit: Reduce bundle size ~30KB (ESG + carbon graphics)
- Timing**: <30 min

**Validation**:

```bash
npm run build -- --profile | grep EsgSection  # Should show separate chunk
```

---

#### 1.2: Segment Selector accessibility (A11y)

**Category**: Accessibility  
**Severity**: High  
**Area**: landing-next/src/components/sections/SegmentSelector.tsx  
**Description**:
SegmentSelector es nuevo. Asegurar que sea:

- Keyboard navigable (Tab, Arrow keys, Enter to select)
- ARIA labels (`role="radiogroup"`, `aria-label` per option)
- Focus visible (`:focus-visible` styles)
- Tested with screen readers

**Validation**:

```bash
# Manual: keyboard nav test
# Manual: screen reader test (NVDA, JAWS, VoiceOver)
```

---

#### 1.3: Remove debug code + TODOs (Technical Debt Cleanup)

**Category**: Code Quality  
**Severity**: High  
**Area**: landing-next, byebut-pwa, server  
**Description**:
Post-task, búsqueda exhaustiva de:

- `console.log()`, `console.error()` sin logging framework
- `TODO`, `FIXME` sin dueño/fecha
- Valores hardcodeados (usuarios test, URLs de demo)
- Imports unused

**Validation**:

```bash
grep -r "console\." landing-next/src --include="*.tsx" | grep -v "test\|spec" | wc -l  # MUST be 0
grep -r "TODO\|FIXME" landing-next/src --include="*.tsx" | wc -l  # MUST be 0
```

---

#### 1.4: Type-safety: Remove/document `any` types

**Category**: Developer Experience  
**Severity**: High  
**Area**: All TypeScript files  
**Description**:

- Búsqueda de `: any`
- Para cada uno: cambiar a type concreto O documentar por qué
- Ejemplo: `// @ts-expect-error - external lib has incomplete types` es válido

**Validation**:

```bash
grep -r ": any" landing-next/src --include="*.tsx" | wc -l  # Should be minimal, justified
```

---

#### 1.5: Bundle size audit + optimization

**Category**: Performance  
**Severity**: Medium  
**Area**: landing-next  
**Description**:

- Ejecutar `npm run build -- --profile` (o `next build --analyze`)
- Identificar chunks >100KB
- Tree-shake unused imports
- Consider lazy-load libraries (date-fns, charts si aplica)

**Validation**:

```bash
npm run build -- --profile
du -sh .next  # Track bundle size
```

---

### TIER 2: ALTAS (Post-Tier 1, si hay tiempo)

#### 2.1: E2E test landing bifurcation (Testing)

**Category**: Testing  
**Severity**: High  
**Area**: landing-next  
**Description**:
Escribir E2E test que valide:

- Landing loads
- Segment selector appears
- User can select Familia
- Page shows benefits for Familia
- User switches to Empresa
- Benefits change
- ESG toggle works

Framework: Playwright (recomendado para Next.js)

**Validation**:

```bash
npm run e2e:test  # MUST PASS
```

---

#### 2.2: Observability: Add structured logging for segment selection

**Category**: Observability  
**Severity**: Medium  
**Area**: landing-next, server  
**Description**:
Cuando usuario selecciona segmento en landing:

```typescript
logger.info('SEGMENT_SELECTED', {
  segment: 'enterprise',
  referrer: page.referrer,
  timestamp: Date.now(),
  requestId: ctx.id,
});
```

Server: Cuando endpoint diferencia por segmento:

```typescript
logger.info('ENDPOINT_BY_SEGMENT', {
  endpoint: '/api/v1/pricing',
  segment: req.body.segment,
  responseTime: Date.now() - start,
});
```

**Validation**:

- Logs appear en ELK / CloudWatch / Datadog
- Métricas de conversión por segmento rastreables

---

#### 2.3: JSDoc en nuevos componentes (DX)

**Category**: Developer Experience  
**Severity**: Medium  
**Area**: landing-next/src/components  
**Description**:
Agregar JSDoc completo a:

- `SegmentSelector.tsx`
- `HeroPremium.tsx` (prop types)
- `BenefitsPremium.tsx` (segment prop)
- `EsgSection.tsx`

Ejemplo:

```typescript
/**
 * SegmentSelector - Permite al usuario elegir su contexto (familia, empresa, escuela)
 * @param {Function} onSelect - Callback cuando usuario selecciona segmento
 * @param {string} defaultValue - Valor inicial (defecto: null para neutral)
 * @returns {JSX.Element}
 */
export function SegmentSelector({ onSelect, defaultValue = null }) { ... }
```

---

#### 2.4: README arquitectura segment-based (Documentation)

**Category**: Documentation  
**Severity**: Medium  
**Area**: landing-next/README.md (create if not exists)  
**Description**:
Crear `landing-next/README.md` que explique:

- Cómo es la landing multi-segment
- Cómo agregar nuevo segmento
- Props compartidas entre componentes
- Testing patterns

---

### TIER 3: MEDIAS (Polish, si hay contexto extra)

#### 3.1: Color contrast validation (A11y)

**Category**: Accessibility  
**Severity**: Medium  
**Area**: landing-next/src/components/sections  
**Description**:
Validar que nuevos componentes cumplan WCAG AA:

- Text vs background: 4.5:1 ratio (normal text)
- UI components: 3:1 ratio

Tool: WebAIM Contrast Checker o Lighthouse

---

#### 3.2: Performance monitoring hook (Observability)

**Category**: Observability  
**Severity**: Medium  
**Area**: landing-next  
**Description**:
Agregar tracking de Core Web Vitals:

- LCP (Largest Contentful Paint)
- FID (First Input Delay)
- CLS (Cumulative Layout Shift)

```typescript
// hooks/useWebVitals.ts
if ('web-vital' in window) {
  import('web-vitals').then(({ getCLS, getFID, getFCP, getLCP, getTTFB }) => {
    getCLS((metric) => logger.info('CLS', metric));
    // ... etc
  });
}
```

---

#### 3.3: Smoke test pre-production (Testing)

**Category**: Testing  
**Severity**: Low  
**Area**: All services  
**Description**:
Script que valida pre-deploy:

- Landing loads (200 OK)
- Meta tags correct
- Segment selector appears
- /api/v1/health responds (Express)
- Rust sidecar responds (port 8080)

---

## 📊 Matriz de Priorización

| Enhancement               | Category      | Severity | Complexity | TimeEst | Impact                |
| ------------------------- | ------------- | -------- | ---------- | ------- | --------------------- |
| 1.1: Lazy-load ESG        | Performance   | High     | Low        | 30m     | Bundle -30KB          |
| 1.2: A11y SegmentSelector | A11y          | High     | Medium     | 45m     | WCAG compliance       |
| 1.3: Cleanup TODOs/debug  | Tech Debt     | High     | Low        | 20m     | Clean code            |
| 1.4: Type-safety          | DX            | High     | Medium     | 45m     | Better IDE support    |
| 1.5: Bundle audit         | Performance   | Medium   | Low        | 30m     | Visibility            |
| 2.1: E2E landing test     | Testing       | High     | Medium     | 1h      | Regression prevention |
| 2.2: Structured logging   | Observability | Medium   | Medium     | 1h      | Product insights      |
| 2.3: JSDoc                | DX            | Medium   | Low        | 45m     | Developer onboarding  |
| 2.4: README arch          | Documentation | Medium   | Low        | 30m     | Team knowledge        |
| 3.1: Color contrast       | A11y          | Medium   | Low        | 20m     | WCAG AA               |
| 3.2: Web Vitals           | Observability | Medium   | Medium     | 1h      | Performance tracking  |
| 3.3: Smoke test           | Testing       | Low      | Low        | 30m     | Deployment safety     |

---

## 🚀 Ejecución Post-Alineación

**Orden recomendado**:

1. TIER 1 (4 tareas, ~2h) — Ejecutar inmediatamente
2. TIER 2 (4 tareas, ~2.5h) — High priority, ejecutar si hay presupuesto
3. TIER 3 (3 tareas, ~1.5h) — Polish, ejecutar si hay margen

**Criterio de "extraordinaria funcionalidad"**:
✅ Todas TIER 1 + 2.1 + 2.2 = funcionalidad extraordinaria  
✅ + TIER 2 restantes = excelencia en DX  
✅ + TIER 3 = perfección

---

## ✅ Success Metrics (Post-Optimizaciones)

- [⏳] Bundle size: <500KB (gzipped) — was ~600KB
- [⏳] LCP: <2.5s — was ~3.5s
- [⏳] A11y score: >= 95 (Lighthouse)
- [⏳] Coverage: >= 85% en nuevos componentes
- [⏳] TODOs/console.log: 0 en code path críticos
- [⏳] JSDoc: 100% en componentes públicos
- [⏳] Segment selection E2E: PASS
- [⏳] Zero deuda técnica nueva

---

## 📋 Checklist de Completitud

**Pre-Optimizaciones**:

- [⏳] TODAS las FASES (1-4) completadas
- [⏳] VALIDATION + DOCUMENTATION completada
- [⏳] npm run build: SUCCESS en todos los proyectos
- [⏳] Zero breaking changes

**Tier 1** (Obligatorio):

- [⏳] 1.1: ESG lazy-loaded
- [⏳] 1.2: SegmentSelector A11y
- [⏳] 1.3: Debug code removed
- [⏳] 1.4: Type-safety improved

**Tier 2** (High priority):

- [⏳] 2.1: E2E landing test
- [⏳] 2.2: Structured logging
- [⏳] 2.3: JSDoc added
- [⏳] 2.4: README architecture

**Tier 3** (Polish):

- [⏳] 3.1: Color contrast WCAG
- [⏳] 3.2: Web Vitals tracked
- [⏳] 3.3: Smoke test script

---

## 🎁 Bonus: Future-Proofing

**Después de optimizaciones, considerar**:

1. **Monitoreo mensual** de bundle size + performance
2. **Auditoría trimestral** de deuda técnica
3. **A11y re-testing** antes de cada release
4. **Coverage tracking** (target: >80% siempre)

---

_Enhancements determinantes para funcionalidad extraordinaria. Ejecutar post-alineación._
