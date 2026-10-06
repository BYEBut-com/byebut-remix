# Análisis de Dependencias - ByeBut

**Fecha:** Agosto 2026  
**Propósito:** Identificar dependencias antes de reorganizar archivos  
**Estado:** Análisis no destructivo completado

---

## 📋 Resumen Ejecutivo

**Archivos que NO se deben mover sin revisión:**

- Scripts referenciados en GitHub workflows
- Archivos de test referenciados en documentación
- Scripts referenciados en package.json

**Archivos que se pueden mover de forma segura:**

- Documentación legacy en raíz
- Archivos .env duplicados (después de rotar secrets)

---

## 🔍 Análisis por Categoría

### 1. Scripts Referenciados en GitHub Workflows

**Workflows que referencian scripts/:**

**`.github/workflows/code-quality.yml`:**

```yaml
- name: Check file sizes
  run: node scripts/checkFileSizes.js
```

→ **DEPENDENCIA:** `scripts/checkFileSizes.js`

**`.github/workflows/e2e.yml`:**

```yaml
- name: Run database migrations
  run: node scripts/apply_migrations.js
```

→ **DEPENDENCIA:** `scripts/apply_migrations.js`

**`.github/workflows/supabase-migrations.yml`:**

```yaml
- name: Execute Migrations
  run: node --import tsx server/scripts/executeMigrationsDirectly.ts

- name: Verify Migrations
  run: node --import tsx server/scripts/verifyMigrations.ts
```

→ **DEPENDENCIAS:**

- `server/scripts/executeMigrationsDirectly.ts`
- `server/scripts/verifyMigrations.ts`

**`.github/workflows/telemetry-monitoring-god-mode.yml`:**

```yaml
- name: Analyze bundle size
  run: node scripts/analyze-bundle-size.js
```

→ **DEPENDENCIA:** `scripts/analyze-bundle-size.js` (¿existe? verificar)

**Conclusión:** Estos scripts NO se deben mover sin actualizar los workflows primero.

---

### 2. Archivos de Test Referenciados en Documentación

**Archivos de test en raíz referenciados en docs:**

**`test_fases_implementation.ts`:**

- Referenciado en: `RESUMEN_EJECUCION_COMPLETA.md`
- Referenciado en: `docs/archive/sessions/RESUMEN_EJECUCION_COMPLETA.md`

**Conclusión:** Este archivo tiene referencias en documentación. Si se mueve, actualizar documentación.

---

### 3. Scripts Referenciados en package.json

**Scripts en package.json que referencian archivos específicos:**

```json
"scripts": {
  "migrate:db": "node --import tsx scripts/runAllMigrations.ts",
  "seed:db": "node --import tsx scripts/seedDatabase.ts",
  "generate:docs": "node --import tsx scripts/docs-generator.ts",
  "generate-secrets": "node --import tsx scripts/generateSecrets.ts",
  "health-check": "node --import tsx scripts/system-health-check.ts",
  "validate:security": "node --import tsx scripts/validateSecurityFeatures.ts",
  "health:check": "node --import tsx server/scripts/completeHealthCheck.ts",
  "validate:config": "node --import tsx scripts/validateConfig.ts"
}
```

**Dependencias identificadas:**

- `scripts/runAllMigrations.ts`
- `scripts/seedDatabase.ts`
- `scripts/docs-generator.ts`
- `scripts/generateSecrets.ts`
- `scripts/system-health-check.ts`
- `scripts/validateSecurityFeatures.ts`
- `server/scripts/completeHealthCheck.ts`
- `scripts/validateConfig.ts`

**Conclusión:** Estos scripts NO se deben mover sin actualizar package.json primero.

---

### 4. Archivos .env Referenciados

**Archivos .env en raíz:**

**`.env`** - CONTIENE SECRETS REALES (CRÍTICO)

- `SUPABASE_SERVICE_ROLE_KEY`
- `JWT_SECRET`
- `SESSION_SECRET`
- `ENCRYPTION_KEY`

**Acción requerida:**

1. Rotar secrets en Supabase
2. Eliminar `.env`
3. Usar `.env.local` para desarrollo local

**Otros archivos .env:**

- `.env.example` - Template (mantener)
- `.env.local` - Desarrollo local (mantener, gitignored)
- `.env.staging` - Staging (mantener, gitignored)
- `.env.railway` - Railway (mantener, gitignored)
- `.env.railway.production` - Railway prod (mantener, gitignored)
- `.env.staging.example` - Redundante (puede eliminar)

---

### 5. Documentación en Raíz

**Archivos .md en raíz (30+ archivos):**

**Archivos CRÍTICOS (mantener en raíz):**

- `README.md` - Documentación principal
- `ARCHITECTURE.md` - Arquitectura
- `LICENSE` - Licencia
- `TODO.md` - Tareas pendientes (o mover a docs/)

**Archivos de sesión (mover a docs/archive/):**

- `AGENTS.md`
- `AUDITORIA_HONESTA_PROYECTO.md`
- `CI-CD-GOD-MODE.md`
- `COMPLETION_BADGE.md`
- `EXECUCION_FUTURO.md`
- `FUTURE_IS_NOW.md`
- `GOD_MODE_IMPROVEMENTS.md`
- `NEXT_SESSION_GUIDE.md`
- `README_SESSION.md`
- `RELEASE_NOTES.md`
- `RESOLUTION_COMPLETE.md`
- `RESUMEN_EJECUCION_COMPLETA.md`
- `RESUMEN_EJECUTIVO_UNA_PAGINA.md`
- `RESUMEN_FINAL_COMPLETO.md`
- `RESUMEN_MEJORAS_REALIZADAS.md`
- `SESSION_FINAL_SUMMARY.md`
- `TEST_COVERAGE_AUDIT.md`
- `TRANSFORMACION_PREMIUM_COMPLETE.md`
- `TROUBLESHOOTING_NEW_SERVICES.md`

**Documentación técnica (mover a docs/ subdirectorios):**

- `GUIA_MIGRACIONES_SUPABASE.md` → `docs/integrations/`
- `MERCADOPAGO_TEST_COVERAGE.md` → `docs/integrations/`
- `MERGE_VALIDATION_CHECKLIST.md` → `docs/testing/`
- `PHASE_1_SUMMARY.md` → `docs/phases/`
- `PHASE_2_MERCADOPAGO_SUMMARY.md` → `docs/phases/`
- `PORT_CONFIGURATION.md` → `docs/operations/`
- `SENDGRID_SETUP.md` → `docs/integrations/`
- `TWILIO_SETUP.md` → `docs/integrations/`
- `VALUACION_PERSPECTIVAS.md` → `docs/analysis/`
- `P0_FIXES_STATUS.txt` → `docs/operations/` o eliminar

**Conclusión:** La mayoría de la documentación se puede mover a docs/ sin romper nada.

---

### 6. Archivos de Test en Raíz

**Archivos de test identificados:**

**Tests manuales (mover a tests/manual/):**

- `test_fases_implementation.ts` - Referenciado en docs
- `test-mercadopago.js` - Referenciado en scripts/test-mercadopago.sh
- `test-otp-service.js`
- `test-r2-connection.js`
- `test-sendgrid.js`
- `test-supabase-connection.js`
- `test-twilio.js`
- `test_auth_simple.cjs`

**Mock data (mover a tests/fixtures/):**

- `test_co2.json`
- `test_register.json`

**Backend test (mover a tests/integration/):**

- `server/test_full_flow.js`

**Conclusión:** Se pueden mover, pero actualizar referencias en docs y scripts.

---

### 7. Scripts/ Organización

**Scripts en scripts/ que tienen dependencias conocidas:**

**NO mover sin actualizar workflows:**

- `checkFileSizes.js` - Referenciado en GitHub workflow
- `apply_migrations.js` - Referenciado en GitHub workflow
- `analyze-bundle-size.js` - Referenciado en GitHub workflow (¿existe?)

**NO mover sin actualizar package.json:**

- `runAllMigrations.ts` - Referenciado en package.json
- `seedDatabase.ts` - Referenciado en package.json
- `docs-generator.ts` - Referenciado en package.json
- `generateSecrets.ts` - Referenciado en package.json
- `system-health-check.ts` - Referenciado en package.json
- `validateSecurityFeatures.ts` - Referenciado en package.json
- `validateConfig.ts` - Referenciado en package.json

**Scripts que pueden moverse (sin dependencias conocidas):**

- La mayoría de los scripts de deployment
- Scripts de setup
- Scripts de utilidad

**Conclusión:** Organizar scripts/ requiere actualizar package.json y GitHub workflows primero.

---

## 🎯 Recomendaciones de Acción

### Cambios SEGUROS (pueden hacerse ahora)

1. **✅ Limpiar .gitignore duplicado** (COMPLETADO)
2. **✅ Mover documentación de sesión a docs/archive/**
3. **✅ Mover documentación técnica a docs/ subdirectorios**
4. **✅ Eliminar .env.staging.example** (redundante)

### Cambios que REQUIEREN ACTUALIZACIÓN PREVIA

1. **⚠️ Rotar secrets y eliminar .env** (manual en Supabase)
2. **⚠️ Mover archivos de test** (actualizar docs y scripts)
3. **⚠️ Organizar scripts/** (actualizar package.json y workflows)

---

## 📊 Impacto de Cambios Propuestos

### Si movemos documentación a docs/:

**Impacto:** Bajo

- Solo afecta enlaces en README.md y ARCHITECTURE.md
- Enlaces relativos se romperán
- Solución: Actualizar enlaces

### Si movemos archivos de test:

**Impacto:** Medio

- Rompe referencias en documentación
- Rompe referencias en scripts
- Solución: Actualizar referencias antes de mover

### Si organizamos scripts/:

**Impacto:** Alto

- Rompe GitHub workflows
- Rompe package.json scripts
- Solución: Actualizar workflows y package.json antes de mover

---

## 🚀 Plan de Acción Recomendado

### Fase 1: Cambios Seguros (Ahora)

1. ✅ Limpiar .gitignore duplicado (COMPLETADO)
2. Mover documentación de sesión a docs/archive/
3. Mover documentación técnica a docs/ subdirectorios
4. Actualizar enlaces en README.md y ARCHITECTURE.md
5. Eliminar .env.staging.example

### Fase 2: Secrets (Manual)

1. Rotar secrets en Supabase (manual)
2. Eliminar .env con secrets
3. Crear .env.local para desarrollo local

### Fase 3: Tests (Después de Fase 2)

1. Crear estructura tests/manual/, tests/fixtures/, tests/integration/
2. Mover archivos de test
3. Actualizar referencias en documentación
4. Actualizar referencias en scripts
5. Verificar que tests funcionan

### Fase 4: Scripts (Último)

1. Crear estructura scripts/deployment/, scripts/migrations/, etc.
2. Identificar scripts con dependencias
3. Actualizar package.json scripts
4. Actualizar GitHub workflows
5. Mover scripts
6. Verificar que todo funciona

---

## ❓ Preguntas Pendientes

1. **¿Existe `scripts/analyze-bundle-size.js`?** Referenciado en workflow pero no encontrado en análisis inicial.

2. **¿Hay más scripts referenciados en workflows que no identifiqué?** Requiere revisión completa de .github/workflows/.

3. **¿Hay scripts referenciados en Railway deploy scripts?** Requiere revisión de railway.toml y scripts de Railway.

4. **¿Hay enlaces en documentación que no identifiqué?** Requiere búsqueda más exhaustiva.

---

**Estado:** Análisis completado, esperando aprobación para Fase 1 (cambios seguros)
