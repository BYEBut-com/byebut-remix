# ENHANCEMENTS TIER 1 — Ready to Launch

**Para ejecutar POST-VALIDACIÓN**

**Status**: ✅ Preparado (esperando señal POST-FASE-3 + VALIDATION)

---

## 🎯 Objetivo TIER 1

Elevar funcionalidad de "bien documentada" a "extraordinariamente optimizada" sin agregar deuda técnica.

---

## 📋 Optimizaciones TIER 1 (Prioritarias)

### 1.1: Lazy-load ESG Section (Performance)

**Benefit**: -30KB bundle size  
**Time**: ~20 min  
**File**: landing-next/src/app/page.tsx

```typescript
// BEFORE
<EsgSection visible={showEsg} />

// AFTER
const EsgSection = dynamic(() => import('@/components/sections/EsgSection'), {
  ssr: false,
  loading: () => <div className="h-96 bg-gray-100 animate-pulse" />
});
```

**Validation**: `npm run build -- --profile | grep EsgSection` (should show separate chunk)

---

### 1.2: SegmentSelector A11y (Accessibility)

**Target**: WCAG AA compliance  
**Time**: ~25 min  
**File**: landing-next/src/components/sections/SegmentSelector.tsx

**Checklist**:

- [ ] `role="radiogroup"` en container
- [ ] `aria-label` en cada option
- [ ] Keyboard: Tab, Arrow, Enter
- [ ] Focus visible styles (`:focus-visible`)
- [ ] Screen reader test (manual)

**Validation**: Manual keyboard test + screen reader (NVDA/JAWS/VoiceOver)

---

### 1.3: Remove Debug Code + TODOs (Technical Debt Cleanup)

**Target**: 0 console.log, 0 TODOs sin owner  
**Time**: ~20 min  
**Command**:

```bash
grep -r "console\." landing-next/src --include="*.tsx" | grep -v test | wc -l  # MUST be 0
grep -r "TODO\|FIXME" landing-next/src --include="*.tsx" | wc -l  # MUST be 0
```

---

### 1.4: Type-safety: Document/Fix `any` Types

**Target**: Minimal `any`, all justified  
**Time**: ~25 min  
**Command**:

```bash
grep -r ": any" landing-next/src --include="*.tsx"
```

**Per match**: Change to concrete type OR add `// @ts-expect-error - reason`

---

### 1.5: Bundle Size Audit

**Target**: Landing bundle <500KB gzipped  
**Time**: ~20 min  
**Command**:

```bash
cd landing-next && npm run build -- --profile
# Inspect .next/static/chunks/
# Identify large chunks: if >150KB, consider code-splitting
```

**Optimization Ideas**:

- Lazy-load non-critical sections
- Tree-shake unused utilities
- Compress images if any

---

## 📊 Acceptance Criteria — TIER 1

- [ ] AC-E1.1: ESG section lazy-loaded (separate chunk)
- [ ] AC-E1.2: SegmentSelector accessible (keyboard nav, ARIA)
- [ ] AC-E1.3: 0 console.log in production
- [ ] AC-E1.4: 0 TODOs without owner
- [ ] AC-E1.5: 0 unjustified `any` types
- [ ] AC-E1.6: Bundle <500KB gzipped
- [ ] AC-E1.7: npm run build PASS (post-optimizations)
- [ ] AC-E1.8: Type-check PASS

---

## 🚀 Launch Condition

✅ **Ejecutar SOLO si**:

1. FASE 3 completed (build loop approved)
2. VALIDATION completed (build + E2E + SEO all PASS)
3. 0 critical issues pending
4. Time budget allows (~2h for TIER 1)

---

## 📝 Workflow Command (When Ready)

```
run_workflow(
  workflowPath: "agent://wf-coder",
  runLabel: "doc-alignment-enhancements-tier1",
  prompt: """
  ENHANCEMENTS TIER 1: Performance, Accessibility, Cleanup, Type-safety

  5 tasks (priority order):
  1. Lazy-load ESG section (dynamic import, separate chunk)
  2. SegmentSelector A11y (role, aria-label, keyboard nav, focus-visible)
  3. Remove debug code (0 console.log, 0 TODOs without owner)
  4. Document/fix `any` types (concrete types or @ts-expect-error)
  5. Bundle size audit (landing-next <500KB gzipped)

  Validation: npm run build --profile, type-check, manual A11y test
  No breaking changes. Zero new technical debt.
  """,
)
```

---

## 📦 Optional TIER 2 (After TIER 1)

- E2E tests (landing bifurcation flow)
- Structured logging (segment selection events)
- JSDoc comments (new components)
- Architecture README
- Runbook for maintenance

---

## 🎁 Optional TIER 3 (Polish)

- Color contrast audit (WCAG AAA)
- Web Vitals optimization
- Smoke tests pre-deployment

---

_Ready to launch post-validation. Esperando señal._
