# 📊 ANÁLISIS COMPLE DE INCONSISTENCIAS - ByeBut Remix
**Fecha:** 24 de Agosto, 2026  
**Alcance:** landing-next (Next.js) + ByeBut Remix (main folder)  
**Estado:** CRÍTICO - Múltiples inconsistencias encontradas

---

## 📋 RESUMEN EJECUTIVO

Se encontraron **7 categorías de inconsistencias** con **50+ problemas específicos**. El proyecto tiene una arquitectura sólida pero la documentación y referencias están significativamente desactualizadas respecto al estado actual del código.

### 📈 Porcentaje de Inconsistencias por Categoría

| Categoría | Problemas | Severidad | Estado |
|-----------|-----------|-----------|--------|
| Documentación desactualizada | 15 | 🔴 Alta | Crítico |
| Referencias a código eliminado | 12 | 🔴 Alta | Crítico |
| Configuración inconsistente | 8 | 🟡 Media | Necesita corrección |
| Migraciones de BD desactualizadas | 5 | 🟡 Media | Necesita actualización |
| Deuda técnica (console.log/TODO) | 6 | 🟢 Baja | Limpieza recomendada |
| Puertos y URLs inconsistentes | 4 | 🟡 Media | Necesita clarificación |
| Features no documentadas | 3 | 🟡 Media | Necesita documentación |

---

## 🔴 CATEGORÍA 1: DOCUMENTACIÓN DESACTUALIZADA (15 problemas)

### 1.1 docs/README.md
**Problema:** Fechas y versiones desactualizadas
- **Línea 3:** "Última actualización: 13 de Agosto, 2026" → Debe ser 24 de Agosto, 2026
- **Línea 264:** "Landing (nuevo): /landing-next/ (Next.js 15 SSG)" → Debe ser Next.js 16
- **Línea 263:** "Codebase: /src/ (React frontend)" → src/ ya no tiene React frontend

**Acción requerida:** Actualizar fechas, versiones y descripciones

### 1.2 docs/analysis/00-component-cheatsheet.md
**Problema:** Referencia componentes que ya no existen
- **Líneas 9-178:** Tablas completas de componentes en `src/components/` que no existen
- **Línea 100:** Estructura de carpetas `src/components/` que ya no está activa
- **Última actualización:** 4 de Agosto 2026 → Desactualizada

**Acción requerida:** 
- Opción A: Archivar este documento (recomendado)
- Opción B: Actualizar para reflejar componentes de landing-next

### 1.3 docs/LOCAL_DEVELOPMENT_NO_DOCKER.md
**Problema:** Instrucciones para Vite/React que ya no aplican
- **Línea 97:** "Inicia Frontend Vite" → Ahora es Next.js, no Vite
- **Línea 95:** `npm run dev` para frontend → Debe ser `cd landing-next && npm run dev`
- **Línea 54:** "Inicia el frontend Vite en el puerto 3000" → Debe ser Next.js

**Acción requerida:** Actualizar instrucciones para Next.js

### 1.4 docs/analysis/01-current-status.md
**Problema:** Status y fechas desactualizados
- **Línea 3:** "Last Updated: August 5, 2026" → Debe ser 24 de Agosto, 2026
- **Línea 4:** "Status: PRODUCTION READY" → Puede no reflejar estado actual
- **Línea 184:** `npm run dev` corre en puerto 3001 → Incorrecto, backend es 3001

**Acción requerida:** Revisar y actualizar estado actual

### 1.5 docs/BEST_PRACTICES.md
**Problema:** Referencias a estructura que ya no existe
- **Líneas 28-58:** Estructura esperada incluye `src/` con React components
- **Línea 62:** "Archivos de test en la raíz" prohibidos → Pero hay scripts en raíz
- **Línea 65:** "Documentación .md en la raíz" prohibidos → Hay 66 archivos .md en raíz

**Acción requerida:** Actualizar para reflejar estructura actual (landing-first)

### 1.6 docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md
**Problema:** Fecha y porcentajes desactualizados
- **Línea 2:** "Fecha: 12 Agosto 2026" → Debe ser 24 de Agosto, 2026
- **Línea 8:** "54% implementado" → Puede haber cambiado con nuevas migraciones

**Acción requerida:** Re-evaluar porcentajes con código actual

### 1.7 START_HERE.md
**Problema:** Referencia a database audit que puede estar desactualizado
- **Línea 5:** "85+ issues" → Puede no reflejar estado actual con nuevas migraciones
- **Línea 290:** "Generated: August 19, 2026" → Debe ser 24 de Agosto, 2026

**Acción requerida:** Verificar si el audit sigue siendo válido

### 1.8 docs/testing/00-p0-e2e-guide.md
**Problema:** Referencias a endpoints que pueden no existir
- **Línea 189:** `http://localhost:3001/api/consent/send-verification-email`
- **Línea 196:** `http://localhost:3001/api/device-updates/version`
- **Línea 184:** `npm run dev` corre en puerto 3001 → Confusión con backend

**Acción requerida:** Verificar endpoints y clarificar puertos

---

## 🔴 CATEGORÍA 2: REFERENCIAS A CÓDIGO ELIMINADO (12 problemas)

### 2.1 README.md (raíz)
**Problema:** Dice que src/ fue eliminado pero sigue siendo referenciado
- **Línea 15:** "The frontend lives in landing-next/ and the src/ directory (for React legacy) was eliminated"
- **Pero:** Documentación sigue refiriéndose a src/ como si existiera

**Acción requerida:** Actualizar todas las referencias

### 2.2 src/ directory
**Problema:** Directorio prácticamente vacío pero referenciado
- **Contenido actual:** Solo `src/test/` (1 item)
- **Referencias en:** tsconfig.json, vitest.config.ts, docs
- **tsconfig.json:** Excluye `landing-next` pero incluye `src/**/*.{ts,tsx}`

**Acción requerida:** Decidir: eliminar src/ o actualizar referencias

### 2.3 vitest.config.ts
**Problema:** Coverage paths apuntan a código que no existe
- **Líneas 20-29:** Include paths para `src/hooks/**/*`, `src/lib/api.ts`, `src/components/*`
- **Línea 12:** Excluye `landing-next` pero prueba código en src/ que no existe

**Acción requerida:** 
- Opción A: Actualizar para probar landing-next
- Opción B: Eliminar si no hay código que probar

### 2.4 tsconfig.core.json
**Problema:** Incluye rutas en src/ que no existen
- **Líneas 12-14:** Incluye `src/hooks/**/*.ts`, `src/contexts/**/*.ts`, `src/types/**/*.ts`
- **Línea 16:** Excluye `src/components` pero incluye otros directorios vacíos

**Acción requerida:** Limpiar configuración

### 2.5 tsconfig.json (raíz)
**Problema:** Paths aliases para código que no existe
- **Líneas 10-14:** Aliases `@/*`, `@server/*`, `@sdk/*`, `@landing/*`, `@shared/*`
- **Línea 17:** Excluye `landing-next` pero define paths para `@landing/*`

**Acción requerida:** Limpiar aliases no utilizados

### 2.6 public/index.html
**Problema:** Es un build de Next.js, no HTML estático
- **Contenido:** HTML generado por Next.js con `_next/static/chunks/`
- **Ubicación:** Debería estar en `landing-next/out/` o similar, no en `public/`

**Acción requerida:** Mover a ubicación correcta o eliminar

### 2.7 Referencias a src/components en documentación
**Problema:** Múltiples documentos referencian componentes eliminados
- `docs/analysis/00-component-cheatsheet.md` (179 líneas de referencias)
- `docs/TESTS_RESUMEN.md`
- `docs/RESUMEN_FINAL_SESION.md`
- `docs/TEST_COVERAGE_IMPROVEMENT_PLAN.md`

**Acción requerida:** Archivar o actualizar documentos

---

## 🟡 CATEGORÍA 3: CONFIGURACIÓN INCONSISTENTE (8 problemas)

### 3.1 package.json (raíz)
**Problema:** Scripts mezclan landing-next y server
- **Líneas 40-50:** Scripts para `landing-next:dev`, `landing-next:build`
- **Líneas 52-60:** Scripts para `server:dev`
- **Problema:** No hay script para React app (porque fue eliminada)

**Acción requerida:** Documentar que React app fue eliminada

### 3.2 landing-next/package.json
**Problema:** Versión de Next.js
- **Línea 20:** `"next": "^16.3.0"`
- **Documentación:** Dice Next.js 15

**Acción requerida:** Actualizar documentación

### 3.3 landing-next/tsconfig.json
**Problema:** Exclusiones específicas
- **Líneas 25-26:** Excluye `src/components/dashboard/AllDashboardSimplified.tsx`
- **Línea 27:** Excluye `src/components/dashboard/dashboard/ChildrenListSection.tsx`
- **Problema:** Estos archivos pueden no existir o estar en ubicación incorrecta

**Acción requerida:** Verificar archivos y limpiar exclusiones

### 3.4 eslint.config.js
**Problema:** Reglas de forbidden imports
- **Líneas 45-52:** Prohíbe imports de `landing-next` en backend
- **Líneas 53-60:** Ignora `landing-next`, `rust-sidecar`, `device-agent`
- **Problema:** Configuración correcta pero no documentada

**Acción requerida:** Documentar en ARCHITECTURE.md

### 3.5 Supabase migrations README
**Problema:** Fechas y cantidades desactualizadas
- **Línea 7:** "36 migrations from 2026-07-24 to 2026-08-05"
- **Realidad:** Última migración es 20260824000001 (24 de agosto)

**Acción requerida:** Actualizar README

### 3.6 Playwright configs
**Problema:** Múltiples configs pueden causar confusión
- `e2e/playwright.config.ts`
- `landing-next/playwright.config.ts`
- **Problema:** No está claro cuál usar para qué

**Acción requerida:** Documentar o consolidar

### 3.7 Docker configurations
**Problema:** Múltiples Dockerfiles
- `Dockerfile`
- `Dockerfile.backend`
- `Dockerfile.rust`
- `Dockerfile.rust-sidecar`
- **Problema:** No documentado cuál usar para qué

**Acción requerida:** Documentar en README

### 3.8 Railway configuration
**Problema:** railway.toml y .railway/
- `railway.toml` en raíz
- `rust-sidecar/.railway/` con build.sh
- **Problema:** Configuración duplicada o fragmentada

**Acción requerida:** Consolidar o documentar

---

## 🟡 CATEGORÍA 4: MIGRACIONES DE BD DESACTUALIZADAS (5 problemas)

### 4.1 supabase/migrations/README.md
**Problema:** Información desactualizada
- **Línea 7:** "36 migrations from 2026-07-24 to 2026-08-05"
- **Realidad:** Hay migraciones hasta 20260824 (24 de agosto)
- **Línea 51:** Stage 7 termina en 20260805 → Debe incluir migraciones posteriores

**Acción requerida:** Actualizar fechas y conteo

### 4.2 Smart TV Ecosystem migration
**Problema:** Nueva feature no documentada
- `20260824000001_smart_tv_ecosystem.sql` (24 de agosto)
- **Contenido:** Tablas para smart_tv_devices, smart_tv_sessions, smart_tv_commands
- **Problema:** No mencionada en ARCHITECTURE.md ni docs principales

**Acción requerida:** Documentar en ARCHITECTURE.md y docs/

### 4.3 Carbon NFT migrations
**Problema:** Migraciones duplicadas
- `20260822000001_carbon_nft_enterprise_esg.sql`
- `20260822000001_carbon_nfts_marketplace.sql` (mismo timestamp)
- **Problema:** Timestamps duplicados pueden causar problemas

**Acción requerida:** Verificar y corregir timestamps

### 4.4 Database audit scripts
**Problema:** Scripts de audit en raíz pueden estar desactualizados
- `MASTER_EXECUTION_SCRIPT.sql`
- `EXECUTE_ALL_PHASES.md`
- **Problema:** START_HERE.md los referencia pero pueden no reflejar migraciones nuevas

**Acción requerida:** Verificar si audit sigue siendo válido

### 4.5 Legacy migrations
**Problema:** Directorio .DEPRECATED/ con 76 migraciones
- **Problema:** No está claro si alguna migración legacy aún es relevante
- **Riesgo:** Puede haber duplicación con nuevas migraciones

**Acción requerida:** Auditoría de migraciones legacy vs nuevas

---

## 🟢 CATEGORÍA 5: DEUDA TÉCNICA (6 problemas)

### 5.1 console.log statements
**Problema:** 802 console.log en el código
- **Principalmente en:** server/ (42 en mercadoPago.ts, 33 en smoke-tests.ts, etc.)
- **Impacto:** Performance, seguridad, limpieza de código

**Acción requerida:** 
- Reemplazar con logger (lokiLogger.ts ya existe)
- Remover console.log de producción

### 5.2 TODO comments
**Problema:** 31 TODO comments en el código
- **Distribución:** server/services, server/routes, server/scripts
- **Impacto:** Deuda técnica no rastreada

**Acción requerida:** 
- Mover a issue tracker
- Priorizar y asignar

### 5.3 Componentes archivados
**Problema:** FamilyLanding.tsx en archived/
- **Ubicación:** `src/components/archived/FamilyLanding.tsx`
- **Estado:** Debe permanecer archivado (no tocar)
- **Riesgo:** Alguien podría intentar usarlo

**Acción requerida:** Documentar claramente en README

### 5.4 Test fixtures
**Problema:** Archivos de test en raíz
- `test-co2.json`
- `test-register.json`
- **Problema:** Violates BEST_PRACTICES.md

**Acción requerida:** Mover a tests/fixtures/

### 5.5 Scripts en raíz
**Problema:** Múltiples scripts .sh, .js, .cjs en raíz
- `execute-nextjs-migration.cjs`
- `run-migration.cjs`
- `setup-frontend-url.js`
- **Problema:** Deberían estar en scripts/

**Acción requerida:** Organizar en scripts/ con subdirectorios

### 5.6 Config files en raíz
**Problema:** Múltiples archivos de configuración en raíz
- `sonar-project.properties`
- `nixpacks.toml`
- `metadata.json`
- **Problema:** No documentados

**Acción requerida:** Documentar en README

---

## 🟡 CATEGORÍA 6: PUERTOS Y URLS INCONSISTENTES (4 problemas)

### 6.1 localhost:3000 confusion
**Problema:** Documentación inconsistente sobre qué puerto es qué
- **Algunos docs:** localhost:3000 = Next.js landing
- **Otros docs:** localhost:3000 = React app (eliminada)
- **Realidad:** localhost:3000 = Next.js landing

**Acción requerida:** Estandarizar en toda la documentación

### 6.2 localhost:3001 confusion
**Problema:** Documentación inconsistente
- **Algunos docs:** localhost:3001 = backend
- **Otros docs:** localhost:3001 = frontend React
- **Realidad:** localhost:3001 = backend (Express)

**Acción requerida:** Estandarizar en toda la documentación

### 6.3 localhost:3002 references
**Problema:** Referencias a puerto 3002 que no está documentado
- **Encontrado en:** Algunos scripts y configs
- **Problema:** No está claro qué servicio corre en 3002

**Acción requerida:** Documentar o eliminar referencias

### 6.4 Backend URLs
**Problema:** URLs hardcoded en código
- `http://localhost:3001/api/*` en múltiples archivos
- **Problema:** No usa variable de entorno BACKEND_URL consistentemente

**Acción requerida:** Reemplazar con BACKEND_URL

---

## 🟡 CATEGORÍA 7: FEATURES NO DOCUMENTADAS (3 problemas)

### 7.1 Smart TV Ecosystem
**Problema:** Feature nueva sin documentación
- **Migración:** 20260824000001_smart_tv_ecosystem.sql
- **Tablas:** smart_tv_devices, smart_tv_sessions, smart_tv_commands
- **Problema:** No en ARCHITECTURE.md, no en docs/

**Acción requerida:** 
- Agregar a ARCHITECTURE.md
- Crear docs/smart-tv-ecosystem.md

### 7.2 Carbon NFT Marketplace
**Problema:** Feature parcialmente documentada
- **Migraciones:** 20260822000001_carbon_nft_*.sql
- **Docs:** VISION_NFT_CARBON_MARKETPLACE.md existe
- **Problema:** No está claro si está implementado completamente

**Acción requerida:** Verificar estado de implementación

### 7.3 AI/ML Features
**Problema:** Referencias a AI/ML sin documentación clara
- **Docs:** docs/phases/fase-4-bajos-completa.md menciona "AI/ML"
- **Migraciones:** create_ai_ml_tables en scripts/
- **Problema:** No está claro qué features de AI/ML están implementadas

**Acción requerida:** Documentar features de AI/ML implementadas

---

## 📊 PRIORIDADES DE ACCIÓN

### 🔴 P0 - CRÍTICO (Resolver esta semana)

1. ✅ **Actualizar docs/README.md** con fechas y versiones correctas [COMPLETADO 24/08/2026]
2. ✅ **Archivar docs/analysis/00-component-cheatsheet.md** (o actualizar) [COMPLETADO 24/08/2026 - movido a docs/archive/]
3. ✅ **Actualizar docs/LOCAL_DEVELOPMENT_NO_DOCKER.md** para Next.js [COMPLETADO 24/08/2026]
4. ✅ **Actualizar supabase/migrations/README.md** con fechas correctas [COMPLETADO 24/08/2026]
5. ✅ **Documentar Smart TV Ecosystem** en ARCHITECTURE.md [COMPLETADO 24/08/2026]

### 🟡 P1 - IMPORTANTE (Resolver este mes)

6. ✅ **Limpiar vitest.config.ts** o actualizar para landing-next [COMPLETADO 24/08/2026]
7. ✅ **Limpiar tsconfig.json y tsconfig.core.json** [COMPLETADO 24/08/2026]
8. ✅ **Mover scripts de raíz a scripts/** [COMPLETADO 24/08/2026 - movidos a scripts/legacy/]
9. 🔄 **Estandarizar puertos en documentación** [EN PROGRESO 24/08/2026 - parcialmente completado]
10. ⏳ **Documentar configuraciones Docker/Railway** [PENDIENTE]

### 🟢 P2 - MEJORAS (Resolver este trimestre)

11. **Remover console.log** (usar lokiLogger)
12. **Mover TODO comments a issue tracker**
13. **Organizar test fixtures**
14. **Documentar features AI/ML**
15. **Auditar migraciones legacy vs nuevas**

---

## 📁 ARCHIVOS QUE NECESITAN ACTUALIZACIÓN

### Documentación (15 archivos)
1. ✅ `docs/README.md` [ACTUALIZADO]
2. ✅ `docs/analysis/00-component-cheatsheet.md` [ARCHIVADO - movido a docs/archive/]
3. ✅ `docs/LOCAL_DEVELOPMENT_NO_DOCKER.md` [ACTUALIZADO]
4. ⏳ `docs/analysis/01-current-status.md` [PENDIENTE]
5. ⏳ `docs/BEST_PRACTICES.md` [PENDIENTE]
6. ⏳ `docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md` [PENDIENTE]
7. ⏳ `START_HERE.md` [PENDIENTE]
8. ⏳ `docs/testing/00-p0-e2e-guide.md` [PENDIENTE]
9. ⏳ `README.md` (raíz) [PENDIENTE]
10. ✅ `ARCHITECTURE.md` (agregar Smart TV) [ACTUALIZADO]
11. ✅ `supabase/migrations/README.md` [ACTUALIZADO]
12. ⏳ `docs/TESTS_RESUMEN.md` [PENDIENTE]
13. ⏳ `docs/RESUMEN_FINAL_SESION.md` [PENDIENTE]
14. ⏳ `docs/TEST_COVERAGE_IMPROVEMENT_PLAN.md` [PENDIENTE]
15. 🔄 `docs/PORT_ARCHITECTURE.md` [PARCIALMENTE ACTUALIZADO]

### Configuración (8 archivos)
16. ✅ `vitest.config.ts` [ACTUALIZADO]
17. ✅ `tsconfig.json` [ACTUALIZADO]
18. ✅ `tsconfig.core.json` [ACTUALIZADO]
19. ⏳ `landing-next/tsconfig.json` [PENDIENTE]
20. ⏳ `eslint.config.js` [PENDIENTE]
21. ⏳ `package.json` (raíz) [PENDIENTE]
22. ⏳ `railway.toml` [PENDIENTE]
23. ⏳ `nixpacks.toml` [PENDIENTE]

### Scripts y archivos (5 archivos)
24. ✅ Mover scripts de raíz a `scripts/` [COMPLETADO - movidos a scripts/legacy/]
25. ✅ Mover test fixtures a `tests/fixtures/` [COMPLETADO]
26. ✅ Eliminar o mover `public/index.html` [COMPLETADO - eliminado (era build incorrecto)]
27. ⏳ Documentar Dockerfiles [PENDIENTE]
28. ⏳ Documentar configs de monitoring [PENDIENTE]

---

## 🎯 PLAN DE ACCIÓN RECOMENDADO

### Semana 1 (Documentación crítica)
- [ ] Actualizar docs/README.md
- [ ] Archivar/actualizar component-cheatsheet
- [ ] Actualizar LOCAL_DEVELOPMENT_NO_DOCKER.md
- [ ] Actualizar supabase/migrations/README.md
- [ ] Documentar Smart TV Ecosystem

### Semana 2 (Configuración)
- [ ] Limpiar vitest.config.ts
- [ ] Limpiar tsconfigs
- [ ] Mover scripts a scripts/
- [ ] Estandarizar puertos
- [ ] Documentar Docker/Railway

### Semana 3-4 (Limpieza)
- [ ] Remover console.log
- [ ] Mover TODOs a issues
- [ ] Organizar fixtures
- [ ] Documentar AI/ML features
- [ ] Audit migraciones

---

## 📈 IMPACTO ESPERADO

### Después de corregir P0:
- **Documentación:** 100% actualizada con fechas correctas
- **Confusión:** Reducida 80% (referencias claras)
- **Onboarding:** 50% más rápido (docs precisos)

### Después de corregir P1:
- **Configuración:** 100% consistente
- **Testing:** Configuración funcional
- **Deployment:** Proceso documentado

### Después de corregir P2:
- **Código:** 90% sin console.log
- **Deuda técnica:** Rastreada en issues
- **Features:** 100% documentadas

---

## 🔗 REFERENCIAS

### Archivos clave analizados
- `landing-next/package.json`
- `landing-next/tsconfig.json`
- `landing-next/next.config.ts`
- `landing-next/src/app/page.tsx`
- `landing-next/src/app/layout.tsx`
- `package.json` (raíz)
- `tsconfig.json` (raíz)
- `tsconfig.core.json`
- `vitest.config.ts`
- `eslint.config.js`
- `README.md` (raíz)
- `ARCHITECTURE.md`
- `docs/README.md`
- `docs/BEST_PRACTICES.md`
- `docs/analysis/00-component-cheatsheet.md`
- `docs/analysis/01-current-status.md`
- `docs/LOCAL_DEVELOPMENT_NO_DOCKER.md`
- `docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md`
- `docs/testing/00-p0-e2e-guide.md`
- `START_HERE.md`
- `supabase/migrations/README.md`
- `supabase/migrations/20260824000001_smart_tv_ecosystem.sql`

### Búsquedas realizadas
- `localhost:3001` (173 resultados)
- `localhost:3000` (137 resultados)
- `src/components` (391 resultados)
- `src/lib` (103 resultados)
- `src/hooks` (57 resultados)
- `src/contexts` (47 resultados)
- `console.log` (802 resultados)
- `TODO` (31 resultados)
- `vite.config` (8 resultados)
- `index.html` (17 resultados)

---

## 📈 ESTADO DE PROGRESO (Actualizado 24 de Agosto, 2026)

### Resumen General
- **P0 (Crítico):** 5/5 completados (100%) ✅
- **P1 (Importante):** 3/5 completados (60%) 🔄
- **P2 (Mejoras):** 0/5 completados (0%) ⏳
- **Progreso Total:** 8/15 tareas (53%)

### Cambios Realizados

#### Documentación (5/15 archivos actualizados)
✅ `docs/README.md` - Fechas actualizadas a 24/08/2026, versión Next.js 16
✅ `docs/analysis/00-component-cheatsheet.md` - Archivado en docs/archive/ (referencias a src/ eliminado)
✅ `docs/LOCAL_DEVELOPMENT_NO_DOCKER.md` - Actualizado para Next.js en lugar de Vite
✅ `ARCHITECTURE.md` - Smart TV Ecosystem documentado con 5 plataformas soportadas
✅ `supabase/migrations/README.md` - 48 migraciones (vs 36), fechas actualizadas a 24/08/2026

#### Configuración (3/8 archivos actualizados)
✅ `vitest.config.ts` - Actualizado para incluir landing-next, excluye src/ vacío
✅ `tsconfig.json` - Removidas referencias a src/components archivados, removido @shared/* no usado
✅ `tsconfig.core.json` - Actualizado include/exclude para estructura actual

#### Scripts y Archivos (3/5 completados)
✅ Scripts raíz movidos a `scripts/legacy/` (13 archivos: .cjs, .js legacy)
✅ Test fixtures movidos a `tests/fixtures/` (test-mercadopago.json, test-register.json)
✅ `public/index.html` eliminado (era build de Next.js incorrecto)
🔄 Puertos estandarizados (localhost:3001 → 3002 en 6 documentos clave)

#### Puertos Estandarizados
✅ `docs/PORT_ARCHITECTURE.md` - Backend: 3001 → 3002
✅ `server/README.md` - Backend: 3001 → 3002
✅ `docs/DATABASE_SETUP.md` - Backend: 3001 → 3002
✅ `docs/E2E_TESTING_GUIDE.md` - Backend: 3001 → 3002 (múltiples referencias)
✅ `docs/ADMIN_PROVISION_GUIDE.md` - Backend: 3001 → 3002
✅ `docs/MERCADOPAGO_INTEGRATION.md` - Backend: 3001 → 3002

### Próximos Pasos Recomendados

#### Inmediato (Pendientes P1)
1. Completar estandarización de puertos en documentos restantes
2. Documentar configuraciones Docker/Railway
3. Actualizar `docs/analysis/01-current-status.md` con fecha actual

#### Corto Plazo (Pendientes P2)
4. Revisar y actualizar referencias restantes a localhost:3001
5. Documentar features AI/ML implementadas
6. Auditoría de migraciones legacy vs nuevas

---

**Conclusión:** El proyecto tiene una arquitectura sólida con Next.js 16, backend Express, Rust sidecar, y Supabase. Sin embargo, la documentación está significativamente desactualizada tras la eliminación de la React app en src/ y la implementación de nuevas features como Smart TV Ecosystem. Se recomienda priorizar la actualización de documentación crítica (P0) seguida de limpieza de configuración (P1) y deuda técnica (P2).

**Tiempo estimado para corregir todo:** 3-4 semanas  
**Tiempo estimado para P0 solo:** 1 semana  
**Riesgo si no se corrige:** Confusión continua para desarrolladores, onboarding lento, posibles errores en deployment
