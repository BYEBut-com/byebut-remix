# 🚀 PARALELO: MIGRACIONES + FASE 4 (Roadmap Unificado)

**Fecha Inicio**: 2026-09-01
**Objetivo**: Ejecutar migraciones en Supabase AHORA + avanzar PWA + i18n + features Fase 4 en paralelo
**Estimado**: 3-5 días migraciones, 2-3 semanas features (paralelo)

---

## 📋 LÍNEA A: MIGRACIONES + INTEGRATION TESTING (3-5 días)

### Branch: \migration-execute-verify\

#### Fase A.1: Ejecutar Migraciones en Supabase (HOY - 2h)

**Checklist:**
- [ ] 1. Backup manual en Supabase: Settings → Backups → "Back up now"
- [ ] 2. Ir a SQL Editor en Supabase
- [ ] 3. Copiar contenido de \supabase/EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql\
- [ ] 4. Ejecutar (Ctrl+Enter o botón Run)
- [ ] 5. Verificar output: debe mostrar ✅ (no ❌)
- [ ] 6. Captura de pantalla del resultado → archivo \.kiro/trace/migration-execution/A.1_MIGRATION_SUCCESS.md\

**Salida esperada:**
`
✅ Verificación de tablas completada
✅ MIGRACIÓN 1 COMPLETADA: verification_codes FK actualizado
✅ MIGRACIÓN 2 COMPLETADA: DPA Audit Trigger corregido
¡Migraciones completadas! 🚀
`

**Si falla:**
- Copiar el error exacto
- Ir a Settings → Backups → Restore del backup reciente
- Crear ticket: \MIGRATION_FAILURE_<timestamp>.md\ en \.kiro/trace/\

#### Fase A.2: Verificar Integridad Post-Migración (1h)

**Script de verificación** (\scripts/verify-migrations.ts\ - ya existe o crear):

`	ypescript
// Ejecutar:
npm run test:rls
npm run smoke:health
npm run verify:supabase
`

**Checklist:**
- [ ] RLS policies funcionan (test:rls pasa)
- [ ] Health check: backend responde 200
- [ ] Supabase está conectado
- [ ] Tablas verification_codes y dpa_providers tienen esquema correcto

**Generar reporte**: \MIGRATION_VERIFICATION_REPORT.md\ en \.kiro/trace/\

#### Fase A.3: Integration Testing Rápido (1-2 días)

**Tareas:**

**T-A.3.1**: Crear y ejecutar tests de verificación codes
`ash
npm test -- server/tests/verification-codes.integration.test.ts
`
- Crear verification code
- Verificar que apunta a \devices_unified\ (FK correcto)
- Verificar expiración

**T-A.3.2**: Crear y ejecutar tests de DPA audit
`ash
npm test -- server/tests/dpa-audit.integration.test.ts
`
- Cambiar estado de DPA provider
- Verificar que trigger registra en \udit_log\
- Verificar campos correctos en \dditional_metadata\

**T-A.3.3**: Smoke tests de endpoints críticos
`ash
npm run smoke:all
`
- \/api/health\ → 200
- \/api/dashboard/config\ → 200 (si usuario autenticado)
- \POST /devices/heartbeat\ → 200 (con device JWT válido)

**T-A.3.4**: Verificar RLS enforcement
`ash
npm run test:rls
`
- Usuario A NO ve devices de usuario B
- Device de cuenta B es invisible para usuario A

**Reporte final**: \MIGRATION_TEST_RESULTS.md\

#### Fase A.4: Deploy a Staging (1 día - opcional pero recomendado)

**Si todo pasa tests:**
- Push a \migration-execute-verify\
- Create PR a \main\
- Deploy a staging (Vercel + Railway)
- Ejecutar \smoke:all\ en staging
- Si pasa: merge a main

---

## 📋 LÍNEA B: FEATURES FASE 4 (2-3 semanas, paralelo)

### Branch: \eature/pwa-i18n-phase4\

**Stack de tareas**: Ver \	asks.md\ secciones 4.1-4.36

### Onda 1 (Semana 1): PWA + i18n Infraestructura

#### T-B.1.1: Configurar PWA Manifest (1 día)
- Implementar \pp/manifest.ts\ con Next.js 14 metadata
- Agregar 5 iconos (72x72 a 512x512)
- Configurar shortcuts para dashboard, carbon, marketplace, device
- Verify: Lighthouse muestra "installable"

#### T-B.1.2: Service Worker Básico (1.5 días)
- Crear \public/service-worker.js\
- Implementar estrategia cache-first para assets
- Implementar network-first para API
- Test: PWA funciona offline (páginas estáticas cacheadas)

#### T-B.1.3: Configurar i18n Infraestructura (1.5 días)
- Instalar \
ext-intl\ o \eact-i18next\
- Crear archivos: \n.json\, \s.json\, \pt.json\
- Configurar middleware de locale
- Setup: locale detection + persistence

#### T-B.1.4: Traducir Core Components (2 días)
- Extraer todos strings hardcodeados
- Crear keys de traducción
- Traducir a es, pt (en es default)
- Setup fallback a en si falta traducción

### Onda 2 (Semana 1.5): Features Account-Type Específicas

#### T-B.2.1: Implementar Family Account Features (2 días)
- \(dashboard)/family/children/page.tsx\
- Screen time limits UI
- Family challenges page
- Parental controls

#### T-B.2.2: Implementar Enterprise Account Features (1.5 días)
- \(dashboard)/enterprise/employees/page.tsx\
- Departments management
- Productivity analytics

#### T-B.2.3: Implementar School Account Features (1.5 días)
- \(dashboard)/school/students/page.tsx\
- Classrooms management
- Student device usage by classroom

#### T-B.2.4: Dynamic Navigation por Account Type (1 día)
- Update dashboard layout
- Show/hide nav items basado en \ccount_type\
- Route guards para páginas account-specific

### Onda 3 (Semana 2): Subscription + Accessibility

#### T-B.3.1: Subscription Tier Enforcement (1.5 días)
- Middleware que chequea subscription_tier
- Device limits: free 5, basic 20, premium 100
- Member limits: free 3, basic 10, premium 50
- Feature flags por tier

#### T-B.3.2: WCAG Accessibility Pass (2 días)
- Keyboard navigation: toda la app debe navegar con Tab
- ARIA labels: todos los icons e inputs
- Color contrast: mínimo 4.5:1 para texto
- Screen reader test: con NVDA/JAWS

#### T-B.3.3: Crear Billing Page (1.5 días)
- \(dashboard)/settings/billing/page.tsx\
- Display tier actual + usage
- Botones de upgrade
- Subscription status display

### Onda 4 (Semana 2.5-3): Performance + Polish

#### T-B.4.1: Code Splitting + Lazy Loading (1 día)
- Lazy load widgets bajo fold
- Dynamic imports para recharts, heavy components
- Verify: bundle <200KB inicial

#### T-B.4.2: Image + Font Optimization (1 día)
- Usar Next.js Image component
- Convertir a WebP
- Self-host fonts + preload
- Font-display: swap

#### T-B.4.3: API Response Caching (1.5 días)
- Redis caching en dashboard config (15min TTL)
- Redis caching en device status (30s TTL)
- Redis caching en carbon stats (5min TTL)
- Cache invalidation on mutations

#### T-B.4.4: Web Vitals Monitoring (1 día)
- reportWebVitals() function
- Enviar a \/api/analytics/vitals\
- Monitear LCP, FID, CLS
- Lighthouse checks: 90+ scores

### Onda 5 (Semana 3): Data Export + Misc

#### T-B.5.1: Data Export Feature (1.5 días)
- \POST /api/export/request\
- Generate JSON con todos datos
- Store temp, return 24h link
- Verify: completitud per Req 18

#### T-B.5.2: Audit Logging (1 día)
- Crear tabla \udit_logs\ (si no existe)
- Log sensitive operations
- 90 day retention

#### T-B.5.3: GDPR Data Deletion (1 día)
- \POST /api/export/delete\
- Cascade delete todo
- Log antes de deletear
- Confirmation email

---

## 🔄 COORDINACIÓN ENTRE LÍNEAS

### Timing de Merges

`
Lunes (día 1):
├─ A.1: Ejecutar migraciones (2h) ✅
├─ A.2: Verificar integridad (1h) ✅
├─ B.1.1-B.1.4: Iniciar PWA + i18n (inicio del día)
│
Lunes-Martes (A.3):
├─ Integration tests en migration-execute-verify
├─ B continues en paralelo
│
Miércoles (día 3):
├─ A.4: Deploy staging (si tests pasan)
├─ B.1 completo, iniciando B.2
│
Jueves onwards:
├─ A merges a main (migration-execute-verify → main)
├─ B continues en feature/pwa-i18n-phase4
└─ Periodic merges de main → feature/pwa-i18n-phase4 (para no diverger)

Final (3 semanas):
├─ feature/pwa-i18n-phase4 → PR → main
└─ Production deployment
`

### Resolución de Conflictos

**Si migration-execute-verify cambia schema:**
- Rebase \eature/pwa-i18n-phase4\ on \migration-execute-verify\ antes de main merge
- No hay conflictos en código (diferentes carpetas: supabase/ vs landing-next/ vs server/)

**Si feature/pwa-i18n añade migrations:**
- Crear migration files bajo \supabase/migrations/\
- Nombrar: \20260901000007_pwa_features.sql\
- Merge a main junto con feature

---

## 📊 STATE TRACKING

Crear archivo: \.kiro/trace/parallel-execution-state.md\

`markdown
# Estado de Ejecución Paralela

## LÍNEA A: Migraciones (migration-execute-verify)
- [ ] A.1: Migraciones ejecutadas (fecha: ___)
- [ ] A.2: Verificación integridad (fecha: ___)
- [ ] A.3: Integration tests (status: ___)
- [ ] A.4: Deploy staging (status: ___)
- [ ] A final: Merge a main (fecha: ___)

## LÍNEA B: Fase 4 Features (feature/pwa-i18n-phase4)
### Onda 1: PWA + i18n
- [ ] B.1.1: PWA Manifest (status: ___)
- [ ] B.1.2: Service Worker (status: ___)
- [ ] B.1.3: i18n Setup (status: ___)
- [ ] B.1.4: Core translations (status: ___)

### Onda 2: Account Types
- [ ] B.2.1: Family features (status: ___)
- [ ] B.2.2: Enterprise features (status: ___)
- [ ] B.2.3: School features (status: ___)
- [ ] B.2.4: Dynamic nav (status: ___)

### Onda 3: Billing + A11y
- [ ] B.3.1: Subscription tiers (status: ___)
- [ ] B.3.2: Accessibility (status: ___)
- [ ] B.3.3: Billing page (status: ___)

### Onda 4: Performance
- [ ] B.4.1: Code splitting (status: ___)
- [ ] B.4.2: Image optimization (status: ___)
- [ ] B.4.3: API caching (status: ___)
- [ ] B.4.4: Web Vitals (status: ___)

### Onda 5: Data + Misc
- [ ] B.5.1: Data export (status: ___)
- [ ] B.5.2: Audit logging (status: ___)
- [ ] B.5.3: GDPR deletion (status: ___)
`

---

## 🎯 PRÓXIMOS PASOS INMEDIATOS (AHORA)

1. **Confirma que quieres avanzar con este plan** (sí/no)
2. **Usuario dirá**: Ejecutar migraciones AHORA o esperar tests de Línea B primero
3. **Si SÍ**: Voy a:
   - Preparar task breakdown en orchestrator
   - Queue tareas de A.1 + A.2 (migraciones)
   - Queue tareas de B.1.1-B.1.4 (PWA + i18n)
   - Ejecutar en paralelo via subagents

---

**¿Confirmas? → Avanzamos HOY con ambas líneas en paralelo 🚀**
