> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Configuración de GitHub Actions para Deployment Staging

## Workflows Disponibles

### 1. `deploy-staging.yml` (Completo)

**Objetivo:** Pipeline completo CI/CD para staging
**Trigger:** Push a branch `staging` o manual
**Jobs:**

1. Test & Lint (testing, type checking)
2. Deploy Backend a Railway
3. Deploy Frontend a Vercel
4. Run Supabase Migrations
5. Verify Staging Environment
6. Notify Status

### 2. `staging-simple.yml` (Simple)

**Objetivo:** Deploy rápido solo cuando hay cambios relevantes
**Trigger:** Push a branch `staging` con cambios en:

- `server/**`
- `landing-next/**`
- `supabase/migrations/**`
  **Jobs:**

1. Deploy backend/frontend
2. Health checks básicos

## Configuración de Secrets en GitHub

### 1. Ir a GitHub Repository Settings

URL: `[https://github.com/[organization]/[repo]/settings/secrets/actions`](https://github.com/[organization]/[repo]/settings/secrets/actions`)

###

````bash
# Railway Configuration

RAILWAY_TOKEN=tu_token_railway
RAILWAY_PROJECT_ID_STAGING=project_id_staging

# Vercel Configuration

VERCEL_TOKEN=tu_token_vercel
VERCEL_ORG_ID=org_id_vercel
VERCEL_PROJECT_ID_STAGING=prj_staging_id
VERCEL_TEAM_ID_STAGING=team_staging_id

# Supabase Configuration

SUPABASE_ACCESS_TOKEN=tu_token_supabase
SUPABASE_PROJECT_REF_STAGING=byebut-staging
SUPABASE_ANON_KEY_STAGING=eyJ_staging_anon_key_here
SUPABASE_SERVICE_ROLE_KEY_STAGING=eyJ_staging_service_role_key_here

# Generic tokens (opcional)

SLACK_WEBHOOK_URL=[https://hooks.slack.com/services/xxx/yyy/zzz](https://hooks.slack.com/services/xxx/yyy/zzz)
DISCORD_WEBHOOK_URL=[https://discord.com/api/webhooks/xxx/yyy](https://discord.com/api/webhooks/xxx/yyy)

```text
## Cómo Obtener los Tokens

### Railway Token

1. Ir a Railway Dashboard → Settings → API Tokens
2. Click en "Generate New Token"
3. Nombre: "GitHub Actions Staging"
4. Copiar token

### Railway Project ID

1. Ir a Railway Dashboard → Project: `byebut-backend-staging`
2. Click en Settings → General
3. Copiar "Project ID"

### Vercel Token

1. Ir a Vercel Dashboard → Account Settings → Tokens
2. Click en "Create Token"
3. Nombre: "GitHub Actions Staging"
4. Scope: Select all
5. Copiar token

### Vercel Project ID

1. Ir a Vercel Dashboard → Project: `byebut-staging`
2. Click en Settings → General
3. Copiar "Project ID"

### Vercel Team ID

1. Ir a Vercel Dashboard → Team Settings
2. Click en General
3. Copiar "Team ID"

### Supabase Access Token

1. Ir a Supabase Dashboard → Account → Access Tokens
2. Click en "Generate New Token"
3. Nombre: "GitHub Actions Staging"
4. Copiar token

## Branch Strategy para Staging

### Branches Principales

- `main` → Production
- `staging` → Staging environment
- `develop` → Development

### Workflow para Staging

1. **Desarrollo:** Trabajar en feature branches (`feat/*`, `fix/*`)
2. **Testing:** Merge a `develop` branch
3. **Staging:** Merge `develop` a `staging` branch
4. **Deploy Automático:** Push a `staging` → deploy automático

### Configurar Branch Protection

En GitHub Repository Settings → Branches → Add rule:

- **Branch name pattern:** `staging`
- **Require status checks to pass:** ✅
  - `test-and-lint`
- **Require branches to be up to date before merging:** ✅
- **Include administrators:** ✅

## Configuración de Environments en GitHub

### 1. Crear Environment "staging"

1. Ir a GitHub Repository Settings → Environments
2. Click en "New environment"
3. Nombre: `staging`
4. Protection rules: Require approval for manual deployments (opcional)

### 2. Configurar Variables de Environment

Agregar las mismas secrets como environment variables específicas.

## Comandos Manuales para Testing

### Trigger Manual de Deploy

```bash
# Trigger workflow manual

gh workflow run deploy-staging.yml

```text
### Ver Status de Deploy

```bash
# List workflow runs

gh run list --workflow=deploy-staging.yml

# View specific run

gh run view <run-id> --log

```text
### Rollback Manual

```bash
# Deploy previous commit en Railway

railway up --service backend --detach <previous-commit-sha>

# Deploy previous commit en Vercel

vercel --prod --token $VERCEL_TOKEN --force <previous-commit-sha>

```text
## Monitoreo del Pipeline

### Slack/Discord Notifications

El workflow `deploy-staging.yml` incluye job de notificación. Configurar webhook URL en secrets.

### Status Badges

Agregar badges al README:

```markdown
![Staging Deploy Status]([https://github.com/[org]/[repo]/workflows/Deploy%20to%20Staging%20Environment/badge.svg?branch=staging](https://github.com/[org]/[repo]/workflows/Deploy%20to%20Staging%20Environment/badge.svg?branch=staging))

```text
### Health Check Endpoints

Verificar después de cada deploy:

- Backend: `[https://byebut-backend-staging.up.railway.app/health`](https://byebut-backend-staging.up.railway.app/health`)
- Frontend: `[https://byebut-staging.vercel.app/api/health`](https://byebut-staging.vercel.app/api/health`)
- Timeline: `[https://byebut-backend-staging.up.railway.app/health/timeline`](https://byebut-backend-staging.up.railway.app/health/timeline`)

## Troubleshooting

### Problema: Pipeline falla en Railway deploy

**Solución:**

1. Verificar `RAILWAY_TOKEN` es válido
2. Verificar `RAILWAY_PROJECT_ID_STAGING` es correcto
3. Verificar que el proyecto Railway existe

### Problema: Pipeline falla en Vercel deploy

**Solución:**

1. Verificar `VERCEL_TOKEN` es válido
2. Verificar `VERCEL_PROJECT_ID_STAGING` es correcto
3. Verificar que el proyecto Vercel existe

### Problema: Health checks fallan

**Solución:**

1. Esperar más tiempo después de deploy
2. Verificar que los servicios están corriendo
3. Revisar logs en Railway/Vercel

### Problema: Supabase migrations fallan

**Solución:**

1. Verificar `SUPABASE_ACCESS_TOKEN` es válido
2. Verificar `SUPABASE_PROJECT_REF_STAGING` es correcto
3. Ejecutar migraciones manualmente primero

## Optimización de Costos

### Free Tier Limits

- **GitHub Actions:** 2000 minutos/mes
- **Railway:** $5 credit/mes
- **Vercel:** Free tier incluye 100 GB-horas/mes
- **Supabase:** Free tier incluye 500 MB database

###
1. Usar `staging-simple.yml` para deploys rápidos
2. Solo usar `deploy-staging.yml` para deploys completos
3. Limitar concurrent runs a 1
4. Cache dependencies con `actions/cache`

---

## Estado Actual del Día 2

✅ **Completado:**

1. Variables de entorno staging creadas
2. Endpoints de health extendidos implementados
3. Configuración de Railway para backend staging
4. Configuración de Vercel para frontend staging
5. Configuración de Supabase proyecto staging
6. Configuración de GitHub Actions para deployment staging

🔧 **Próximo:** 7. Configuración de monitoring básico para staging 8. Verificar endpoints de timeline funcionando
````
