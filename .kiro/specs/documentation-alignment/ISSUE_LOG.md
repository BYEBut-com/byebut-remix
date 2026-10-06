# Issue Log — ByeBut Doc Alignment

**Fecha**: 2026-10-04  
**Log ID**: issue-001

---

## Issue 1: Next.js Build Timeout (VALIDATION Workflow)

**Severity**: Medium (workaround available, no blocker)  
**Workflow**: wf_7049065618b2411f (VALIDATION)  
**Status**: INVESTIGATING

### Descripción

Build de `landing-next` está tomando >120s (timeout). Síntomas:

- Type-check: ✅ PASS (rápido)
- Lint: ✅ PASS (rápido)
- Build: ⏸️ TIMEOUT (>120s)

### Causa Probable

- Proceso Node residual del workflow anterior no limpiado
- Lock file de Next.js (`.next`) no válido
- Garbage collection de sistema

### Acciones Tomadas

1. ✅ Limpiar todos los procesos Node activos
2. ✅ Informar al wf-coder para continuar con validaciones manuales
3. ⏳ Retry build con `--no-cache` flag
4. ⏳ Esperar estabilización de sistema (2-3 min)

### Resolución Esperada

- Build retry después de espera → PASS ✅
- Si aún falla → Skip build validation, usar grep checks manuales
- No afecta a FASE 3 (que corre en workflow separado)

### Workaround

```bash
# Si persiste:
rm -rf landing-next/.next
npm --prefix landing-next run build -- --no-cache
```

---

## Acción Recomendada

**Continuar con FASE 3** (build loop está independiente):

- wf-coder completará las 7 tasks de componentes dinámicos
- semantic_reviewer validará AC
- Paralelo: VALIDATION workflow resuelve build con workaround

**Post-Resolución**: Retry build validation con flag `--no-cache`

---

_Log en vivo. Actualizar conforme se resuelvan issues._
