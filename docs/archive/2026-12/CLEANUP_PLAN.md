> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Plan de Limpieza y Reorganización - ByeBut

**Fecha:** Agosto 2026
**Estado:** Pendiente de aprobación
**Riesgo:** Medio-Alto (algunos cambios son destructivos)

---

## 🚨 Advertencia de Seguridad Crítica

**SECRETS EXPUESTOS EN .env:**

El archivo `.env` en la raíz contiene secrets reales:

- `SUPABASE_SERVICE_ROLE_KEY` (service role key - acceso completo)
- `JWT_SECRET` (clave secreta de JWT)
- `SESSION_SECRET` (clave de sesión)
- `ENCRYPTION_KEY` (clave de encriptación)

**Acción inmediata requerida:**

1. Rotar estos secrets en Supabase
2. Eliminar `.env` del repositorio
3. Agregar `.env` a `.gitignore` si no está
4. Usar `.env.local` para desarrollo local

---

## 📋 Resumen de Cambios Propuestos

### Prioridad ALTA

1. **Limpiar archivos .env** (CRÍTICO - Seguridad)
2. **Organizar archivos de test sueltos** (CRÍTICO - Organización)

### Prioridad MEDIA

1. **Organizar scripts/ en subdirectorios** (MEDIO - Mantenibilidad)
2. **Mover documentación duplicada a docs/** (MEDIO - Organización)

### Prioridad BAJA

1. **Limpiar .gitignore duplicado** (BAJO - Limpieza)

---

## 🔧 Detalle de Cambios

### 1. Limpiar archivos .env (CRÍTICO)

**Problema actual:**

- 7 archivos .env en raíz
- `.env` contiene secrets reales
- No está claro cuál usar en cada situación

**Propuesta:**

**Eliminar:**

- `.env` (contiene secrets - ROTAR ANTES)
- `.env.staging.example` (redundante)

**Mantener:**

- `.env.example` (template)
- `.env.local` (desarrollo local - gitignored)
- `.env.staging` (staging - gitignored)
- `.env.railway` (Railway - gitignored)
- `.env.railway.production` (Railway prod - gitignored)

**Acciones:**

````bash
# 1. Rotar secrets en Supabase (manual)
# 2. Eliminar .env con secrets

rm .env

# 3. Actualizar .gitignore para asegurar .env está ignorado
# (ya está en .gitignore, verificar)

# 4. Crear .env.local para desarrollo local

cp .env.example .env.local
# Editar .env.local con nuevos secrets

```text
**Riesgo:** Alto si no se rotan secrets primero

---

### 2. Organizar archivos de test sueltos (CRÍTICO)

**Problema actual:**

- 10+ archivos de test en raíz
- Mezcla de formatos (.js, .ts, .json, .cjs)
- No sigue estructura estándar

**Archivos a mover:**

**Tests manuales (mover a tests/manual/):**

- `test_fases_implementation.ts`
- `test-mercadopago.js`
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

**Acciones:**

```bash
# Crear directorios

mkdir -p tests/manual
mkdir -p tests/fixtures
mkdir -p tests/integration

# Mover archivos

mv test_fases_implementation.ts tests/manual/
mv test-mercadopago.js tests/manual/
mv test-otp-service.js tests/manual/
mv test-r2-connection.js tests/manual/
mv test-sendgrid.js tests/manual/
mv test-supabase-connection.js tests/manual/
mv test-twilio.js tests/manual/
mv test_auth_simple.cjs tests/manual/

mv test_co2.json tests/fixtures/
mv test_register.json tests/fixtures/

mv server/test_full_flow.js tests/integration/

```text
**Riesgo:** Medio - podría romper scripts que referencian estos archivos

**Scripts a actualizar:**

- Verificar si algún script en `scripts/` referencia estos archivos
- Actualizar rutas si es necesario

---

### 3. Organizar scripts/ en subdirectorios (MEDIO)

**Problema actual:**

- 49 archivos en `scripts/` sin organización
- Difícil encontrar el script correcto
- Mezcla de lenguajes y propósitos

**Propuesta de estructura:**

```scripts/
├── deployment/           # Scripts de deployment
│   ├── auto-deploy.sh
│   ├── build-railway.sh
│   ├── deploy-all.sh
│   ├── deploy-all.bat
│   ├── railway-deploy.sh
│   ├── railway-deploy.bat
│   └── clean-for-deploy.ps1
├── migrations/          # Scripts de migración
│   ├── apply-migration-007.cjs
│   ├── apply_migrations.js
│   ├── runAllMigrations.ts
│   └── verify-migration-007.cjs
├── validation/          # Scripts de validación
│   ├── check-columns.cjs
│   ├── check-constraints.cjs
│   ├── check-policy-text.cjs
│   ├── check-types.cjs
│   ├── validateSecurityFeatures.ts
│   └── system-health-check.ts
├── testing/             # Scripts de testing
│   ├── test-mercadopago.sh
│   ├── smoke-test.ts
│   └── setup-e2e.sh
├── utils/               # Scripts de utilidad
│   ├── analyze-size.js
│   ├── checkFileSizes.js
│   ├── clean-ports.js
│   ├── clean-todos.ts
│   ├── docs-generator.ts
│   ├── generateSecrets.ts
│   └── seedDatabase.ts
└── setup/               # Scripts de setup inicial
    ├── railway-cli-setup.sh
    ├── railway-cli-setup.bat
    ├── railway-env-setup.sh
    ├── setup-github-secrets.sh
    └── setup-code-signing.ps1

```text
**Archivos a evaluar caso por caso:**

- `apply-fix-duplicates.cjs` - ¿utils o migrations?
- `fix-remaining-duplicates.cjs` - ¿utils?
- `checkUserAndInsertDevice.js` - ¿utils o testing?
- `verify-final.cjs` - ¿validation?
- `verify-god-mode.sh` - ¿validation?
- `generate-github-secrets-guide.*` - ¿setup?
- `setup-r2-env.ps1` — retirado por contener credenciales; no restaurar.
- `sign-binary.ps1` - ¿deployment?
- `run-e2e-staging.*` - ¿testing?

**Acciones:**

```bash

mkdir -p scripts/deployment
mkdir -p scripts/migrations
mkdir -p scripts/validation
mkdir -p scripts/testing
mkdir -p scripts/utils
mkdir -p scripts/setup

# Mover archivos (ejemplo)

mv scripts/auto-deploy.sh scripts/deployment/
mv scripts/build-railway.sh scripts/deployment/
# ... continuar con cada archivo

```text
**Riesgo:** Alto - podría romper CI/CD workflows y package.json scripts

**Scripts a actualizar:**

- `package.json` - actualizar rutas de scripts
- `.github/workflows/` - actualizar rutas si es necesario
- Documentación - actualizar rutas

---

### 4. Mover documentación duplicada a docs/ (MEDIO)

**Problema actual:**

- 30+ archivos .md en raíz
- Contamina la raíz del proyecto
- Difícil encontrar documentación relevante

**Archivos a mover a docs/archive/:**

**Documentación de sesiones (legacy):**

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

**Documentación técnica (mover a docs/):**

- `GUIA_MIGRACIONES_SUPABASE.md` → `docs/integrations/`
- `MERCADOPAGO_TEST_COVERAGE.md` → `docs/integrations/`
- `MERGE_VALIDATION_CHECKLIST.md` → `docs/testing/`
- `PHASE_1_SUMMARY.md` → `docs/phases/`
- `PHASE_2_MERCADOPAGO_SUMMARY.md` → `docs/phases/`
- `PORT_CONFIGURATION.md` → `docs/operations/`
- `SENDGRID_SETUP.md` → `docs/integrations/`
- `TWILIO_SETUP.md` → `docs/integrations/`
- `VALUACION_PERSPECTIVAS.md` → `docs/analysis/`

**Mantener en raíz:**

- `README.md`
- `ARCHITECTURE.md`
- `LICENSE`
- `TODO.md` (o mover a docs/)

**Acciones:**

```bash

mkdir -p docs/archive
mkdir -p docs/integrations
mkdir -p docs/testing
mkdir -p docs/phases
mkdir -p docs/operations
mkdir -p docs/analysis


mv AGENTS.md docs/archive/
mv AUDITORIA_HONESTA_PROYECTO.md docs/archive/

```text
**Riesgo:** Bajo - solo afecta enlaces en documentación

**Enlaces a actualizar:**

- `README.md` - actualizar enlaces a documentación
- `ARCHITECTURE.md` - actualizar enlaces
- Otros archivos .md - actualizar enlaces relativos

---

### 5. Limpiar .gitignore duplicado (BAJO)

**Problema actual:**

- Líneas duplicadas al final del archivo

**Propuesta:**
Eliminar duplicados en `.gitignore` (líneas 134-139)

**Acciones:**

```bash
# Editar .gitignore manualmente o usar script

```text
**Riesgo:** Nulo - solo limpieza

---

## 📊 Impacto de Cambios

### Scripts afectados

**package.json scripts que podrían necesitar actualización:**

- Scripts que referencian archivos en `scripts/`
- Scripts que referencian archivos de test

**CI/CD workflows:**

- `.github/workflows/` - verificar rutas a scripts
- Railway deploy scripts - verificar rutas

**Documentación:**

- Enlaces a archivos movidos
- Rutas en guías de instalación

---

## 🎯 Recomendación de Ejecución

### Fase 1: Seguridad Crítica (IMMEDIATO)

1. **Rotar secrets en Supabase**
   - Service role key
   - JWT secret
   - Session secret
   - Encryption key

1. **Eliminar .env con secrets**
   - `rm .env`

1. **Crear .env.local**
   - `cp .env.example .env.local`
   - Agregar nuevos secrets

### Fase 2: Organización de Tests (Alta Prioridad)

1. **Crear estructura de directorios**
2. **Mover archivos de test**
3. **Actualizar scripts que referencian estos archivos**
4. **Verificar que tests aún funcionan**

### Fase 3: Organización de Scripts (Media Prioridad)

1. **Crear estructura de directorios**
2. **Mover scripts**
3. **Actualizar package.json scripts**
4. **Actualizar CI/CD workflows**
5. **Verificar que todo funciona**

### Fase 4: Documentación (Media Prioridad)

1. **Crear estructura de directorios**
2. **Mover archivos .md**
3. **Actualizar enlaces en README.md y ARCHITECTURE.md**
4. **Verificar que enlaces funcionan**

### Fase 5: Limpieza Final (Baja Prioridad)

1. **Limpiar .gitignore**
2. **Verificar estructura final**
3. **Actualizar documentación si es necesario**

---

## ⚠️ Checklist de Pre-Ejecución

**Antes de ejecutar cualquier cambio:**

- [ ] Backup del repositorio (git tag)
- [ ] Rotar secrets en Supabase
- [ ] Identificar todos los scripts que referencian archivos a mover
- [ ] Identificar todos los enlaces en documentación
- [ ] Crear branch para estos cambios
- [ ] Testear cambios en staging primero

**Durante ejecución:**

- [ ] Ejecutar cambios uno por uno
- [ ] Verificar que tests pasan después de cada cambio
- [ ] Verificar que CI/CD funciona después de cada cambio
- [ ] Commitear cambios con mensajes descriptivos

**Después de ejecución:**

- [ ] Ejecutar test suite completo
- [ ] Verificar deployment en staging
- [ ] Actualizar documentación
- [ ] Crear PR para review

---

## 📞 Preguntas para el Usuario

1. **¿Estás de acuerdo con rotar los secrets inmediatamente?** (Esto es crítico para seguridad)

1. **¿Hay algún script o workflow que dependa de la estructura actual de archivos?** (Necesitamos identificarlos antes de mover archivos)

1. **¿Prefieres ejecutar estos cambios en fases o todo junto?** (Recomendación: fases para menor riesgo)

1. **¿Hay algún archivo .md en la raíz que quieras mantener allí?** (Además de README, ARCHITECTURE, LICENSE)

1. **¿Quieres que automatice la reorganización de scripts/ o prefieres hacerlo manualmente?** (Automatización es más rápido pero mayor riesgo)

---

**Estado:** Esperando aprobación del usuario antes de ejecutar cambios
````
