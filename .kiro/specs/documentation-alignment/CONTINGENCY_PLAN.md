# Plan de Contingencia — ByeBut Doc Alignment

**Para usar si un workflow falla o se encuentra blocker**

---

## 🚨 Escenarios de Fallo

### Escenario 1: FASE 3 — Type-check Error en Componentes

**Síntoma**: Workflow reporta `npm run type-check: FAIL`

**Causa probable**:

- Props no tipadas correctamente en HeroPremium, BenefitsPremium
- Imports faltantes
- Union types inconsistentes (`'families' | 'enterprise'` vs `'family' | 'companies'`)

**Acción**:

1. Leer error exacto del workflow output
2. Si es typo/syntax → Coder puede auto-fix
3. Si es architectural → Stop y pedir clarificación
4. Max 2 retries automáticas, luego human intervention

---

### Escenario 2: FASE 3 — Build Loop Infinite (Reviewer rechaza siempre)

**Síntoma**: Reviewer mantiene rechazando cambios (CHANGES_REQUESTED repeating)

**Causa probable**:

- AC no alcanzan estándar (ambigüedad en requirement)
- Reviewer encontró issue genuine (e.g., missing null check)
- Diferencia de interpretación entre coder y reviewer

**Acción**:

1. After 2 rejections → Escalate a human
2. Si issue es legítimo → Coder fix + retry (max 3 total)
3. Si es ambigüedad → Human decide AC final

---

### Escenario 3: FASE 4 — Timeout (No hay tiempo)

**Síntoma**: FASE 4 queued pero presupuesto de tiempo agota

**Causa probable**: FASE 3 tomó más de lo esperado

**Acción**:

1. SKIP FASE 4 (es LOW priority, opcional)
2. Proceed directamente a VALIDATION
3. Documentar en CHANGELOG que FASE 4 fue omitida

---

### Escenario 4: VALIDATION — Build Falla

**Síntoma**: `npm run build` falla con error crítico

**Causa probable**:

- FASE 3 introdujo breaking change
- Missing dependency
- Compilation error

**Acción**:

1. Leer build error exacto
2. Si es fácil fix (<5 min) → Coder fix inmediatamente
3. Si es complex → Pause VALIDATION, restart FASE 3 fix
4. Retry build después de fix

---

### Escenario 5: E2E Landing Bifurcation — SegmentSelector no funciona

**Síntoma**: E2E test falla (selector visible pero no funciona)

**Causa probable**:

- onClick handler no wired
- State management issue (useContext not propagating)
- CSS hiding selector

**Acción**:

1. Check if component renders at all
2. Check browser console for JS errors
3. If rendering but not interactive → Debug event handlers
4. If not rendering → Check conditional logic

---

### Escenario 6: VALIDATION — SEO Check Falla

**Síntoma**: Meta tags no encontradas o inválidas

**Causa probable**:

- FASE 2 no fue aplicado completamente
- Next.js not exporting meta correctly
- Grep regex wrong

**Acción**:

1. Manual check: DevTools → Elements → Head
2. Verify meta tags manually
3. If missing → Restart FASE 2 spot-fix
4. If present but grep fails → Update validation script

---

## 📋 Rollback Procedure

Si todo falla y necesitamos revertir:

```bash
# 1. Get last good commit
git log --oneline | head -5

# 2. Revert if needed
git revert <commit-hash>

# 3. Or hard reset (careful!)
git reset --hard <commit-hash>

# 4. Clear build artifacts
rm -rf landing-next/.next byebut-pwa/.next server/dist

# 5. Restart workflows
# (relaunch phase from beginning)
```

---

## ⏰ Time Budget Allocation

| Phase        | Allocated | Actual         | Buffer              |
| ------------ | --------- | -------------- | ------------------- |
| FASE 1       | 2h        | ~2h ✅         | 0h                  |
| FASE 2       | 1h        | ~1h ✅         | 0h                  |
| FASE 3       | 1.5h      | ⏳ in progress | +0.5h available     |
| FASE 4       | 1h        | ⏳ queued      | Optional (can skip) |
| VALIDATION   | 1.5h      | ⏳ queued      | Available           |
| ENHANCEMENTS | 2h        | ⏳ queued      | Available           |
| **TOTAL**    | **9h**    | In progress    | +0.5h buffer        |

---

## 🎯 Decisiones de Go/No-Go

### Go Ahead IF:

- ✅ All AC in FASES 1-3 pass
- ✅ npm run build succeeds
- ✅ npm run type-check succeeds
- ✅ No critical security issues found

### No-Go / Escalate IF:

- ❌ >2 breaking changes introduced
- ❌ Build fails and unfixable within 15 min
- ❌ Hallazgos nuevos emergen (not in original 50)
- ❌ Architectural decision conflicts with PRODUCT_VISION

---

## 📞 Escalation Path

1. **First Issue** → Retry workflow (max 2 times)
2. **Second Issue** → Pause, diagnostic check
3. **Third Issue** → Escalate to human (provide full context dump)

---

## ✅ Pre-Launch Checklist (Before ENHANCEMENTS)

- [ ] FASE 1-3 all completed (or 1-2 if 3 hit limit)
- [ ] VALIDATION all checks pass
- [ ] npm run build PASS (landing-next, byebut-pwa, server)
- [ ] npm run type-check PASS
- [ ] npm run lint PASS (if applicable)
- [ ] 0 new TODOs without owner
- [ ] 0 console.log in production code
- [ ] CHANGELOG.md updated
- [ ] Audit script created and runnable
- [ ] All 50 original hallazgos addressed (or documented as out-of-scope)

---

_Plan de contingencia. Use solo si algo sale mal._
