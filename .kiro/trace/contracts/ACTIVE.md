# Contract — P0 Devices Fix + Valuation Spec Components

**Fecha:** 2026-08-29  
**Branch:** main  
**Revisión:** humano (sesión actual)

---

## Goal

Corregir los 10 tests fallidos en `p0-devices.test.ts` (causa raíz: test apunta a servidor externo `:3002` en vez de usar app Express in-process), eliminar el `process.exit` bloqueante de `rls-integration.test.ts`, y completar los componentes pendientes del spec de valoración (DCF, VC, orchestrator, reportes).

---

## Root Cause (Tarea 1)

`p0-devices.test.ts` usa `request(API_BASE_URL)` → `http://localhost:3002` (servidor externo). El `vitest.setup.ts` aplica mocks de `@supabase/supabase-js` solo en el proceso de test, no en el servidor externo. El servidor externo responde 500 porque no tiene `NODE_ENV=test` y el secretManager falla sin las vars de entorno reales.

**Fix:** Importar la app Express directamente (in-process) usando una factoría `createApp()` que no llame `app.listen()` ni arranque crons/dependencias externas.

---

## In-Scope Files

### Servidor (product code)
- `server/tests/integration/p0-devices.test.ts` — refactorizar para in-process
- `server/tests/rls-integration.test.ts` — eliminar `process.exit`, convertir a vitest describe/it
- `server/index.ts` — extraer `createApp()` sin efectos secundarios (listen, crons)

### Spec de valoración (`.kiro/specs/byebut-technical-financial-valuation/`)
- `src/components/Methodologies/DCF.ts` — nuevo
- `src/components/Methodologies/VC.ts` — nuevo
- `src/components/Methodologies/DCF.test.ts` — nuevo
- `src/components/Methodologies/VC.test.ts` — nuevo
- `src/components/orchestrator.ts` — nuevo (o `server/orchestrator.ts`)
- `src/utils/asciiCharts.ts` — nuevo (gráficos ASCII)
- `src/utils/reportExporter.ts` — nuevo (Excel/Markdown export)

---

## Out-of-Scope

- No tocar `rust-sidecar/` ni `device-agent/`
- No tocar migraciones de supabase
- No refactorizar otros módulos del servidor
- No crear tablas nuevas
- No modificar `AGENTS.md`
- No agregar dependencias al `package.json` raíz sin mencionar al humano
- No correr `npm run build` que dispara `predeploy` (destructivo)

---

## Acceptance Criteria

```
npx vitest run server/tests/integration/p0-devices.test.ts
→ 10+ tests PASS, 0 failed

npx vitest run server/tests/rls-integration.test.ts  
→ No process.exit, suite completa

npx vitest run .kiro/specs/byebut-technical-financial-valuation/src/components/Methodologies/
→ DCF y VC tests PASS
```

---

## Rollback

- `git restore server/tests/integration/p0-devices.test.ts`
- `git restore server/tests/rls-integration.test.ts`
- `git restore server/index.ts` (si se modifica)
- Borrar archivos nuevos en `src/components/Methodologies/`

---

## Estado Final — 2026-08-29

- [x] Tarea 1: p0-devices 28/28 tests pasan (in-process app)
- [x] Tarea 2: DCF.ts + VC.ts + 53 tests pasan
- [x] Tarea 3: orchestrator.ts + logger.ts + main.ts CLI
- [x] Tarea 4: 294 tests pasan (13 test files, spec)
- [x] Tarea 5: asciiCharts.ts + reportExporter.ts
- [x] Tarea 6: npm run dev funcional (Next.js 16.3.0, :3000)

STATUS: COMPLETE 2026-08-29

---

# Update 2026-08-31 — 73 Cambios Organizados

**Tarea:** Organizar 47 commits + 96 archivos en pilas temáticas sin hacer push.

**Entregables creados:**

1. ✅ `.kiro/trace/contracts/COMMITS_ORGANIZATION_2026_08_31.md`
   - 9 pilas temáticas con descripción, archivos, dependencias
   - Recomendación de orden de commit
   - Métricas y advertencias por pila

2. ✅ `.kiro/trace/contracts/COMMIT_REVIEW_CHECKLIST.md`
   - 9 secciones de review con comandos
   - Tests a ejecutar por pila
   - Criterios de aceptación

3. ✅ `scripts/verify-commits.ps1`
   - Script PowerShell de validación automática
   - Uso: `.\scripts\verify-commits.ps1` o `-Pila 1`
   - Valida cada pila sin ejecutar tests

4. ✅ `.kiro/trace/contracts/NEXT_STEPS_31_AUG.md`
   - 5 pasos para humano: revisar, ejecutar tests, stagear, push
   - Quick reference de comandos
   - Definition of Done para esta tarea

**Estado:** ⏳ Listo para que el humano revise (Pasos 1-5 en NEXT_STEPS_31_AUG.md)

**Próximo Agente:** Después que humano complete Pasos 1-5, proceder con push y seguimiento CI/CD.
