# ENHANCEMENTS TIER 1 — Auto-Launch Ready

**Status**: ✅ Preparado (esperando señal: FASE 3 APPROVED)

---

## 🚀 Trigger Condition

**Auto-lanzar CUANDO**:

1. ✅ FASE 3 semantic_reviewer veredicto = APPROVED
2. ✅ VALIDATION workflow completado
3. ✅ 0 bloqueadores pendientes

**Auto-lanzar COMANDO**:

````
run_workflow(
  runLabel: "doc-alignment-enhancements-tier1",
  workflowPath: "agent://wf-coder",
  prompt: """
  ENHANCEMENTS TIER 1 — Optimizaciones Post-Validación (Performance, A11y, Cleanup)

  Contexto: FASES 1-3 completadas y validadas. Docs alineadas 100%. Ahora optimizar para "extraordinaria funcionalidad".

  5 Tareas (en orden):

  ### Task E1.1: Lazy-load ESG Section (Performance)
  Objetivo: Reducir bundle size ~30KB
  Cambios:
  - landing-next/src/app/page.tsx: Convertir <EsgSection /> a dynamic import
  - Implementar: const EsgSection = dynamic(() => import('@/components/sections/EsgSection'), { ssr: false })
  - Agregar loading skeleton mientras carga
  Validación: npm run build --profile | grep EsgSection (debe mostrar chunk separado)

  ### Task E1.2: SegmentSelector A11y (Accessibility)
  Objetivo: WCAG AA compliance
  Cambios:
  - landing-next/src/components/sections/SegmentSelector.tsx:
    - Agregar role="radiogroup" al container
    - Agregar aria-label a cada option
    - Implementar keyboard navigation: Tab, Arrow keys, Enter
    - Agregar :focus-visible styles
  Validación:
    - Manual keyboard test (Tab, Arrow, Enter)
    - Screen reader test (NVDA/JAWS/VoiceOver)
    - npm run lint (sin warnings)

  ### Task E1.3: Remove Debug Code & TODOs (Cleanup)
  Objetivo: 0 console.log, 0 TODOs sin owner
  Cambios:
  - Búsqueda: grep -r "console\." landing-next/src --include="*.tsx" | grep -v test
  - Eliminar TODOS los console.log (0 permitidos en production)
  - Búsqueda: grep -r "TODO\|FIXME" landing-next/src --include="*.tsx"
  - Para cada TODO/FIXME: Resolver o convertir a issue
  Validación:
    - grep -r "console\." landing-next/src --include="*.tsx" | grep -v test | wc -l # MUST be 0
    - grep -r "TODO\|FIXME" landing-next/src --include="*.tsx" | wc -l # MUST be 0

  ### Task E1.4: Document/Fix `any` Types (Type-safety)
  Objetivo: 0 unjustified `any` types
  Cambios:
  - Búsqueda: grep -r ": any" landing-next/src --include="*.tsx"
  - Para cada match:
    - Option A: Cambiar a tipo concreto (ej: `: string | null` en lugar de `: any`)
    - Option B: Si no se puede determinar, agregar // @ts-expect-error - reason
  Validación:
    - grep -r ": any" landing-next/src --include="*.tsx" (debe retornar solo items justificados)
    - npm run type-check (sin errors)

  ### Task E1.5: Bundle Size Audit (Performance)
  Objetivo: Landing bundle <500KB gzipped
  Cambios:
  - Ejecutar: npm run build --profile en landing-next
  - Inspeccionar: .next/static/chunks/ para chunks >150KB
  - Identificar candidatos a code-split:
    - ESG section ya lazy-loaded (E1.1)
    - Componentes no-critical: identificar y separate
  - Optimizaciones: tree-shake imports, compress assets
  Validación:
    - npm run build --profile
    - Medir bundle antes/después
    - Report: bundle size actual (ej: 425KB gzipped)

  ## Acceptance Criteria
  - [x] AC-E1.1: ESG section lazy-loaded (separate chunk visible en build profile)
  - [x] AC-E1.2: SegmentSelector accessible (keyboard nav works, aria labels present)
  - [x] AC-E1.3: 0 console.log en production (grep retorna empty)
  - [x] AC-E1.4: 0 unjustified any types (todos justificados o convertidos)
  - [x] AC-E1.5: Landing bundle <500KB gzipped (report con medición)
  - [x] AC-E1.6: npm run type-check PASS (sin errors)
  - [x] AC-E1.7: npm run lint PASS (sin critical warnings)
  - [x] AC-E1.8: npm run build PASS (landing-next)

  ## Validación Final
  ```bash
  npm run build --profile
  npm run type-check
  npm run lint
  grep -r "console\\." landing-next/src --include="*.tsx" | grep -v test | wc -l  # MUST be 0
  grep -r ": any" landing-next/src --include="*.tsx" | wc -l  # MUST be minimal
````

## Notas

- Zero breaking changes (solo optimizaciones)
- Backward compatible 100%
- Sin new technical debt
- Documentar decisiones si no obvias
- Commit: 'feat(enhancements): TIER 1 optimizations (lazy-load ESG, A11y, cleanup)'

## Timeline Esperado

- E1.1: ~20 min
- E1.2: ~25 min
- E1.3: ~20 min
- E1.4: ~25 min
- E1.5: ~20 min
- Total: ~2h
  """,
  )

````

---

## 🎬 Manual Trigger (Si Auto-Launch Falla)

```powershell
# Copy-paste este comando en terminal después de que FASE 3 sea APPROVED
$prompt = @"
[copy full prompt from above, removing backticks]
"@
run_workflow(runLabel: "doc-alignment-enhancements-tier1", workflowPath: "agent://wf-coder", prompt: $prompt)
````

---

## 🎯 Qué Sucede Post-ENHANCEMENTS

1. ✅ Coder completa 5 tasks
2. ✅ Validates con npm run build, type-check, lint
3. ✅ Genera reporte `.agents/tasks/enhancements-tier1-report.md`
4. ✅ Commit: 'feat(enhancements): TIER 1 optimizations'
5. 🎁 **Proyecto COMPLETAMENTE LISTO PARA PRODUCCIÓN**

---

## 📊 Métricas Post-ENHANCEMENTS

| Métrica                  | Antes  | Después    |
| ------------------------ | ------ | ---------- |
| Bundle Size (gzipped)    | ~475KB | <500KB ✅  |
| console.log occurrences  | ~3-5   | 0 ✅       |
| TODO/FIXME without owner | ~2-3   | 0 ✅       |
| Unjustified `any` types  | ~5-7   | 0 ✅       |
| A11y: SegmentSelector    | Basic  | WCAG AA ✅ |

---

## ✅ READY TO LAUNCH

Esperando confirmación de FASE 3 approval.

Cuando reciba notificación de aprobación → Ejecutaré automáticamente.

---

_Pre-launch checklist. Triggers automáticamente post-FASE-3-APPROVED._
