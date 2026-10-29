# Orquestación: Ejecución Secuencial Completa

**Plan de delegación automática de fases 2-4 + optimizaciones**

---

## 🔄 Flujo de Ejecución

```
FASE 1 (CRITICAL)
  ↓ [WAIT FOR COMPLETION]
FASE 2 (HIGH)
  ↓ [PARALLEL: FASE 3]
FASE 3 (MEDIUM) + FASE 4 (LOW)
  ↓ [WAIT FOR COMPLETION]
VALIDATION (Build + E2E + SEO)
  ↓ [WAIT FOR COMPLETION]
DOCUMENTATION (CHANGELOG + Audit Script)
  ↓ [WAIT FOR COMPLETION]
ENHANCEMENTS TIER 1 (Performance + A11y + Cleanup + Types)
  ↓ [WAIT FOR COMPLETION]
ENHANCEMENTS TIER 2 (E2E + Logging + JSDoc + README)
  ↓ [OPTIONAL: TIER 3 Polish]
FINAL VALIDATION (Zero Technical Debt Check)
  ↓
✅ COMPLETE: 50/50 Hallazgos Resueltos + Extraordinaria Funcionalidad
```

---

## 📋 Task Delegation Prompts

### DELEGACIÓN POST-FASE-1: FASE 2 + FASE 3 + FASE 4

**Trigger**: Cuando `wf_c56334f166f611b9` status = "completed"

**Prompt**:

```
Ejecutá FASES 2-4 del Spec de Alineación de Documentación ByeBut.

FASE 1 completada exitosamente. Procede con:

### FASE 2: HIGH (4 tasks, 1h)
- Task 2.1: PWA metadata (byebut-pwa/app/layout.tsx + page.tsx)
  OLD: 'Parent Dashboard', 'Control parental para familias'
  NEW: 'Control Dashboard', 'Gestiona dispositivos...'

- Task 2.2: AGENTS.md line 89
  Add: 'para familias, empresas y escuelas, con módulo opcional ESG'

- Task 2.3: server/README.md intro
  Update: Multi-segmento

- Task 2.4: .github/copilot-instructions.md
  Add: Reference to PRODUCT_VISION.md

### FASE 3: MEDIUM (7 tasks, 1.5h) — PARALLELIZABLE CON FASE 4
- Task 3.1: EcosystemShowcase categories (Para Familias, Empresas, Escuelas, Diferenciadores)
- Task 3.2: HeroPremium neutral (add segment prop, default null)
- Task 3.3: BenefitsPremium contextual (conditional per segment)
- Task 3.4: Verify companies/schools/contact pages
- Task 3.5: SOURCE_OF_TRUTH.md (ESG = ROADMAP Q4 2026)
- Task 3.6: Create decisions doc (.harness/trace/decisions/doc-alignment-audit-resolution.md)
- Task 3.7: Link PRODUCT_VISION.md from README

### FASE 4: LOW (3 tasks, 1h) — OPCIONAL, PARALLELIZABLE
- Task 4.1: Bifurcate /resources
- Task 4.2: Bifurcate /blog
- Task 4.3: Bifurcate /community

### VALIDATION (2 tasks, 30m)
- Task V.1: npm run build + type-check + lint (landing-next, byebut-pwa, server)
- Task V.2: E2E landing bifurcation test
  - Segment selector appears
  - User can select Familia/Empresa/Escuela
  - Page updates per segment
  - ESG toggle works

### DOCUMENTATION (2 tasks, 30m)
- Task D.1: Update CHANGELOG.md
- Task D.2: Create audit consistency script (scripts/audit-consistency.sh)

**Acceptance Criteria** (V.1-V.2):
✅ npm run build PASS en todos los proyectos
✅ npm run type-check PASS
✅ npm run lint PASS
✅ E2E landing bifurcation PASS
✅ Zero breaking changes
✅ 50/50 audit findings resueltos

**Timeline**: ~4 horas total (FASES 2-4 + VALIDATION + DOC)

Empezá con FASE 2 inmediatamente.
```

### DELEGACIÓN POST-VALIDATION: ENHANCEMENTS TIER 1

**Trigger**: Cuando se completan FASES 2-4 + VALIDATION + DOC

**Prompt**:

````
Ejecutá ENHANCEMENTS TIER 1 del Spec de Alineación de ByeBut.

CORE SPEC completada. Procede con 4 optimizaciones críticas para funcionalidad extraordinaria:

### ENHANCEMENT 1.1: Lazy-load ESG section (30 min)
**File**: landing-next/src/app/page.tsx, landing-next/src/components/sections/EsgSection.tsx
**Change**:
```typescript
import dynamic from 'next/dynamic';
const EsgSection = dynamic(() => import('./EsgSection'), { ssr: false, loading: () => null });
````

**Benefit**: Reduce bundle size ~30KB. ESG only loads if user interacts with toggle.
**Validation**:

```bash
npm run build -- --profile | grep EsgSection  # Should show separate chunk
```

### ENHANCEMENT 1.2: A11y SegmentSelector (45 min)

**File**: landing-next/src/components/sections/SegmentSelector.tsx
**Changes**:

- Add keyboard navigation (Tab, Arrow keys, Enter)
- ARIA labels: role="radiogroup", aria-label per option
- Focus visible styles (:focus-visible)
- Test with NVDA/VoiceOver

**Validation**: Manual keyboard + screen reader testing

### ENHANCEMENT 1.3: Remove debug code + TODOs (20 min)

**Search Patterns**:

```bash
grep -r "console\." landing-next/src --include="*.tsx" | grep -v test  # MUST be 0
grep -r "TODO\|FIXME" landing-next/src --include="*.tsx"  # MUST be 0
grep -r "console\." server --include="*.ts"  # MUST be 0 (o solo en test)
```

**Action**: Delete or move to logging framework

### ENHANCEMENT 1.4: Type-safety (45 min)

**Pattern**: Find `: any`

```bash
grep -r ": any" landing-next/src --include="*.tsx"
grep -r ": any" server --include="*.ts"
```

**Action**: Change to concrete type OR add comment: `// @ts-expect-error - <reason>`
**Target**: <5 justified any types remaining

**Acceptance Criteria**:
✅ ESG section lazy-loaded (bundle chunk visible)
✅ SegmentSelector keyboard navigable + ARIA compliant
✅ Zero debug code (console.log, TODO, etc.)
✅ All any types justified or replaced
✅ npm run type-check PASS
✅ npm run build <500KB (gzipped)

**Timeline**: ~2 hours

Ejecuta las 4 enhancements en orden.

```

### DELEGACIÓN POST-TIER-1: ENHANCEMENTS TIER 2

**Trigger**: Cuando se completan TIER 1 enhancements

**Prompt**:
```

Ejecutá ENHANCEMENTS TIER 2 del Spec de Alineación de ByeBut.

TIER 1 completado. Procede con 4 enhancements de HIGH impact:

### ENHANCEMENT 2.1: E2E Landing Bifurcation Test (1h)

**File**: landing-next/e2e/landing.spec.ts (CREATE)
**Tool**: Playwright

**Test Cases**:

1. Landing loads (/), no errors in console
2. SegmentSelector visible
3. Select 'Familia' → Hero/Benefits update for families
4. Switch to 'Empresa' → Hero/Benefits update for enterprise
5. Switch to 'Escuela' → Shows education benefits
6. ESG toggle OFF → EsgSection hidden
7. ESG toggle ON → EsgSection visible
8. No 404s, no broken links

**Validation**: npm run e2e PASS (all 8 test cases)

### ENHANCEMENT 2.2: Structured Logging (1h)

**Areas**:

1. landing-next: Log segment selection

```typescript
logger.info('SEGMENT_SELECTED', { segment: 'enterprise', referrer, timestamp });
```

2. Express server: Log endpoint usage by segment

```typescript
logger.info('ENDPOINT_BY_SEGMENT', { endpoint, segment, responseTime });
```

**Target**: Rastrear conversión por segmento en observability tool

### ENHANCEMENT 2.3: JSDoc en Nuevos Componentes (45 min)

**Files**:

- SegmentSelector.tsx (describe props, return)
- HeroPremium.tsx (document segment prop)
- BenefitsPremium.tsx (document conditional rendering)
- EsgSection.tsx (document toggle behavior)

**Format**:

```typescript
/**
 * SegmentSelector - User context selection (familia, empresa, escuela)
 * @param {Function} onSelect - Callback when user selects
 * @param {string} defaultValue - Initial value (default: null)
 * @returns {JSX.Element}
 */
```

### ENHANCEMENT 2.4: README Arquitectura Segment-Based (30 min)

**File**: landing-next/README.md (CREATE or UPDATE)
**Content**:

- How multi-segment landing works
- How to add new segment
- Shared props/patterns
- Component hierarchy
- Testing patterns

**Acceptance Criteria**:
✅ E2E landing test PASS (all 8 cases)
✅ Logging visible in observability tool
✅ All new components have JSDoc
✅ landing-next/README.md explains architecture
✅ npm run build PASS
✅ npm run type-check PASS

**Timeline**: ~3.5 hours

Ejecuta TIER 2 enhancements en orden.

```

---

## 🎁 TIER 3 (OPCIONAL: Polish)

### Trigger: If time remaining & budget

```

ENHANCEMENT 3.1: Color Contrast A11y Validation (20 min)

- Validate WCAG AA (4.5:1 for text, 3:1 for UI)
- Tool: WebAIM Contrast Checker

ENHANCEMENT 3.2: Web Vitals Tracking (1h)

- Add Core Web Vitals (LCP, FID, CLS) monitoring
- Hook: useWebVitals.ts

ENHANCEMENT 3.3: Smoke Test Script (30 min)

- Pre-deployment validation
- Checks: Landing 200, meta tags, segment selector, API health

````

---

## ✅ Final Validation: Zero Technical Debt

**POST-ALL-PHASES-AND-ENHANCEMENTS**:

```bash
# Code quality
grep -r "console\." landing-next/src server --include="*.tsx" --include="*.ts" | wc -l  # MUST be 0
grep -r "TODO\|FIXME" landing-next/src server --include="*.tsx" --include="*.ts" | wc -l  # MUST be 0
grep -r ": any" landing-next/src server --include="*.tsx" --include="*.ts" | wc -l  # MUST be <5

# Build
npm run build -- --profile  # Check bundle size <500KB (gzipped)
npm run type-check  # PASS
npm run lint  # PASS

# Testing
npm run e2e  # PASS (all tests)
npm run test  # PASS (unit tests, if exist)

# Documentation
test -f .harness/trace/decisions/doc-alignment-audit-resolution.md && echo "✅ Decisions doc exists"
test -f scripts/audit-consistency.sh && echo "✅ Audit script exists"
grep "PRODUCT_VISION.md" README.md && echo "✅ PRODUCT_VISION linked"
````

**Success Criteria**:

- ✅ Zero console.log in production code
- ✅ Zero TODO/FIXME
- ✅ <5 justified any types
- ✅ Bundle size <500KB
- ✅ All builds PASS
- ✅ All tests PASS
- ✅ All documentation complete
- ✅ 50/50 audit findings resolved
- ✅ Extraordinaria funcionalidad ✨

---

## 📊 Timeline Completo

| Fase/Enhancement    | Duration | Cumulative     |
| ------------------- | -------- | -------------- |
| FASE 1 (CRITICAL)   | 2h       | 2h             |
| FASE 2 (HIGH)       | 1h       | 3h             |
| FASE 3 (MEDIUM)     | 1.5h     | 4.5h           |
| FASE 4 (LOW)        | 1h       | 5.5h           |
| VALIDATION          | 1h       | 6.5h           |
| DOCUMENTATION       | 0.5h     | 7h             |
| TIER 1 Enhancements | 2h       | 9h             |
| TIER 2 Enhancements | 3.5h     | 12.5h          |
| TIER 3 Enhancements | 1.5h     | 14h (OPCIONAL) |
| Final Validation    | 0.5h     | 14.5h          |

**Critical Path** (Mandatory): ~7 hours  
**With TIER 1 + 2**: ~12.5 hours  
**Full (incl. TIER 3)**: ~14.5 hours

---

## 🎯 "Extraordinaria Funcionalidad"

Post-completitud, ByeBut será:

✨ **Performance**: Bundle <500KB, LCP <2.5s  
✨ **Accessible**: WCAG AA compliant, keyboard navigable  
✨ **Reliable**: E2E tested, zero console errors  
✨ **Observable**: Segment metrics tracked, errors monitored  
✨ **Maintainable**: Full JSDoc, zero tech debt, documented architecture  
✨ **Scalable**: Clear patterns for adding segments/features

---

_Orquestación completa. Ejecutar secuencialmente post-FASE-1._
