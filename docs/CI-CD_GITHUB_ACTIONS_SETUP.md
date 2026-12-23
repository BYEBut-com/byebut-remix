# CI/CD con GitHub Actions — Setup & Secrets

**Fecha**: 2026-09-05
**Status**: Implementado
**Workflows**: 2 principales (test-and-build, database-migrations)

---

## Overview

La configuración CI/CD de ByeBut implementa un pipeline automatizado de 7 jobs que cubre:

1. **Linting & Type Check** (paralelo: landing-next, server)
2. **Build Verification** (paralelo: landing-next, server)
3. **E2E Tests** (solo en main)
4. **Deploy a Vercel** (Next.js, solo en main)
5. **Deploy a Railway** (Express, solo en main)
6. **Smoke Tests** (producción, solo en main)
7. **Notificaciones Slack** (siempre)

### Triggers

- **test-and-build.yml**:
  - `push` a `main` o `develop`
  - `pull_request` a `main` o `develop`
  - Corre: lint-and-type, build-verification, e2e-tests (solo main), deploy-vercel (solo main), deploy-railway (solo main), smoke-tests (solo main), notify-slack

- **database-migrations.yml**:
  - `push` a `main` si archivos en `supabase/migrations/**` cambiaron
  - Corre: migrate, notify-slack

---

## GitHub Secrets Requeridos

### Repositorio → Settings → Secrets and variables → Actions

#### 1. Vercel (Next.js Frontend)

````VERCEL_TOKEN=<tu_token_vercel>
VERCEL_ORG_ID=<tu_org_id>
VERCEL_PROJECT_ID=<tu_project_id>

```text
**Cómo obtener**:

1. [Vercel Dashboard]([https://vercel.com/dashboard](https://vercel.com/dashboard)) → Settings → Tokens
2. Crear nuevo token (scope: Full Access)
3. Copiar en `VERCEL_TOKEN`
4. Vercel Project `byebut-remix` → Settings → General → Project ID → copiar en `VERCEL_PROJECT_ID`

**Referencia**: Used in job `deploy-vercel`, step `Deploy to Vercel`

El proyecto canónico tiene Root Directory `landing-next`, pero el CLI debe
ejecutarse desde la raíz del repositorio para que `.vercelignore` incluya
`packages/pricing` y `server/types`, dependencias locales del monorepo.

---

#### 2. Railway (Express Backend)

```RAILWAY_TOKEN=<tu_railway_token>
RAILWAY_PROJECT_ID=<tu_railway_project_id>

```text
**Cómo obtener**:

1. [Railway Dashboard]([https://railway.app/dashboard](https://railway.app/dashboard)) → Account → Tokens
2. Create new token, copy in `RAILWAY_TOKEN`
3. Railway Project → Settings → General → Project ID → copy in `RAILWAY_PROJECT_ID`

**Referencia**: Used in job `deploy-railway`, step `Deploy to Railway`

---

#### 3. Supabase (Database & Migrations)

```SUPABASE_PROJECT_ID=bcnlkieshcjseyyqnrwx
SUPABASE_ACCESS_TOKEN=<tu_supabase_access_token>

```text
**Cómo obtener**:

1. [Supabase Dashboard]([https://app.supabase.com](https://app.supabase.com)) → Project → Settings → API
2. Project ID: `bcnlkieshcjseyyqnrwx` (ya está en AGENTS.md)
3. Access Token: Settings → Access tokens → Create new token (Scope: Database Management + Migrations)
4. Copy in `SUPABASE_ACCESS_TOKEN`

**Referencia**: Used in job `migrate` (database-migrations.yml)

---

#### 4. Supabase (Environment Variables — Build time)

```NEXT_PUBLIC_SUPABASE_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co](https://bcnlkieshcjseyyqnrwx.supabase.co)
NEXT_PUBLIC_SUPABASE_ANON_KEY=<tu_anon_key>

```text
**Cómo obtener**:

1. [Supabase Dashboard]([https://app.supabase.com](https://app.supabase.com)) → Project → Settings → API
2. URL: Copiar `Project URL` → `[https://bcnlkieshcjseyyqnrwx.supabase.co`](https://bcnlkieshcjseyyqnrwx.supabase.co`)
3. Anon Key: Copiar `anon` key (public, seguro para frontend)

**Referencia**: Used in job `build-verification`, step `Build (landing-next)`

---

#### 5. Slack (Notifications)

```SLACK_WEBHOOK=[https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXX](https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXX)

```text
**Cómo obtener**:

1. Slack Workspace → Apps → Create New App
2. Select "From an app manifest"
3. Paste manifest (ver abajo)
4. Install to workspace
5. Incoming Webhooks → Copy Webhook URL

**Manifest mínimo**:

```json
{
  "display_information": {
    "name": "ByeBut CI/CD"
  },
  "features": {
    "incoming_webhooks": {
      "outgoing_url_method": "POST",
      "events_subscribed_to": []
    }
  },
  "oauth_config": {
    "scopes": {
      "bot": ["incoming-webhook"]
    }
  },
  "settings": {
    "org_deploy_enabled": false,
    "socket_mode_enabled": false,
    "token_rotation_enabled": false
  }
}

```text
**Referencia**: Used in jobs `e2e-tests`, `deploy-vercel`, `deploy-railway`, `smoke-tests`, `notify-slack`, and `migrate` (database-migrations.yml)

---

## Resumen de Secrets (Tabla Rápida)

| Secret                          | Value Type             | Used By            | Tipo     |
| ------------------------------- | ---------------------- | ------------------ | -------- |
| `VERCEL_TOKEN`                  | Vercel token           | deploy-vercel      | Required |
| `VERCEL_ORG_ID`                 | Vercel org ID          | deploy-vercel      | Required |
| `VERCEL_PROJECT_ID`             | Project ID             | deploy-vercel      | Required |
| `RAILWAY_TOKEN`                 | Railway auth token     | deploy-railway     | Required |
| `RAILWAY_PROJECT_ID`            | Railway project ID     | deploy-railway     | Required |
| `SUPABASE_PROJECT_ID`           | bcnlkieshcjseyyqnrwx   | migrate            | Required |
| `SUPABASE_ACCESS_TOKEN`         | Supabase token         | migrate            | Required |
| `NEXT_PUBLIC_SUPABASE_URL`      | [https://...](https://...)            | build-verification | Required |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key               | build-verification | Required |
| `SLACK_WEBHOOK`                 | Slack incoming webhook | notify-slack       | Required |

**Total**: 10 secrets (todos REQUIRED)

---

## Instrucciones de Setup (Paso a Paso)

### 1. Crear Vercel Token

```bash
#
# 1. Settings → Tokens
# 2. Create Token (scope: Full Access, Expiration: 90 days)
# 3. Copiar en VERCEL_TOKEN

#
vercel --version  # Debe mostrar Vercel CLI version

```text
### 2. Crear Railway Token

```bash
#
# 1. Account → Tokens
# 2. Create Token
# 3. Copiar en RAILWAY_TOKEN

```text
### 3. Crear Supabase Access Token

```bash
#
# 1. Settings → Access Tokens
# 2. Create New Token
# 3. Copiar en SUPABASE_ACCESS_TOKEN

```text
### 4. Crear Slack Webhook

```bash
#
# 1. Manage Apps → Create New App
# 2. From app manifest → pegar manifest arriba
# 3. Install to workspace
# 4. Incoming Webhooks → Copy Webhook URL → SLACK_WEBHOOK

```text
### 5. Agregar Secrets a GitHub

```bash
#
# Settings → Secrets and variables → Actions → New repository secret

# Agregar cada secret de la tabla arriba (10 totales)

```text
### 6. Verificar que todo esté configurado

```bash
#
git push origin main

# Ir a: GitHub → Actions → workflow "Test & Build"
# Debe correr todos los jobs sin errores de secrets

```text
---

## Flujo de Ejecución Completo

```Push a main/develop
         ↓
  [Triggers: test-and-build.yml]
         ↓
  ┌─────────────────────────────────────┐
  │ JOB 1: lint-and-type (paralelo)     │
  │ - landing-next: type-check + lint   │
  │ - server: type-check + lint         │
  └─────────────────────────────────────┘
         ↓ (deps: lint-and-type)
  ┌─────────────────────────────────────┐
  │ JOB 2: build-verification (paralelo)│
  │ - landing-next: npm run build       │
  │ - server: npm run build             │
  └─────────────────────────────────────┘
         ↓ (deps: build-verification)
         ├─→ [Si push main]
         │   ├→ JOB 3: e2e-tests (Playwright)
         │   ├→ JOB 4: deploy-vercel
         │   ├→ JOB 5: deploy-railway
         │   └→ JOB 6: smoke-tests (después deploys)
         │
         ├→ [Siempre]
         │   └→ JOB 7: notify-slack (success/failure)
         │
         └→ [Si push con cambios supabase/migrations/]
             └→ [Triggers: database-migrations.yml]
                ├→ JOB: migrate (Supabase CLI)
                └→ notify-slack

 resultado: ✅ Build Success o ❌ Build Failure → Slack notification

```text
---

## Troubleshooting

### ❌ "Error: Missing secret VERCEL_TOKEN"

**Solución**: Verificar que el secret está definido en GitHub Settings → Secrets

```bash
#
# Settings → Secrets and variables → Actions
# Buscar VERCEL_TOKEN — debe aparecer en la lista

```text
### ❌ "Build failed: npm: not found"

**Solución**: Node.js setup-node action está fallando. Verificar:

```yaml
#
- uses: actions/setup-node@v4
  with:
    node-version: '18'
    cache: 'npm'

```text
**Causa común**: Node version 18 no disponible en `ubuntu-latest`. Cambiar a:

```yaml
node-version: 'lts/*'

```text
### ❌ "Timeout: E2E tests didn't start"

**Solución**: Los servidores (`npm run dev`) tardan >10 segundos. Aumentar sleep:

```yaml

- name: Start servers (background)
  run: |
    cd landing-next && npm run dev > frontend.log 2>&1 &
    cd server && npm run dev > backend.log 2>&1 &
    sleep 30  # Cambiar de 10 a 30

```text
### ❌ "Smoke tests failing: curl: (7) Failed to connect"

**Solución**: URLs hardcodeadas en smoke-tests (`[https://api.byebut.com`,](https://api.byebut.com`,) `[https://byebut.com`](https://byebut.com`)). Cambiar a:

```yaml

- name: Health check - Frontend
  run: |
    curl -f [http://localhost:3100/](http://localhost:3100/) || exit 1

```text
---

## Verificación

### ✅ Setup completo

```bash
# 1. Verificar secrets en GitHub

cd <tu_repo>
git push origin main

# 2. Ir a Actions → Test & Build
# Debe mostrar: ✅ Lint & Type Check, ✅ Build Verification, etc.

# 3. Si hay errores, revisar logs de cada job
# GitHub Actions → Workflow run → Job → Step → Logs

```text
### ✅ Tests pasando

```bash
#
cd landing-next && npm run type-check
cd landing-next && npm run lint
cd landing-next && npm run build

cd ../server && npm run type-check
cd server && npm run lint
cd server && npm run build

```text
---

## Próximos Pasos

1. **Agregar secrets** en GitHub (10 totales)
2. **Trigger workflow** haciendo push a main
3. **Monitorear primer build** en GitHub Actions
4. **Revisar logs** si hay errores
5. **Iterar** sobre fallos hasta que todo esté ✅

---

## Recursos

- [GitHub Actions Documentation]([https://docs.github.com/en/actions](https://docs.github.com/en/actions))
- [Vercel CLI]([https://vercel.com/docs/cli](https://vercel.com/docs/cli))
- [Railway CLI]([https://docs.railway.app/develop/cli](https://docs.railway.app/develop/cli))
- [Supabase CLI]([https://supabase.com/docs/guides/cli](https://supabase.com/docs/guides/cli))
- [Slack API]([https://api.slack.com/messaging/webhooks](https://api.slack.com/messaging/webhooks))

---

**Última actualización**: 2026-09-05
**Responsable**: CI/CD Agent
**Estado**: Ready for production
````


---

## Auditoría de frescura — 2026-12-21 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-09-05
> - Último commit del archivo: 2026-12-08
> - Commits del repo en la ventana de auditoría: 406
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-21T13-50-32Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-22 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-09-05
> - Último commit del archivo: 2026-12-21
> - Commits del repo en la ventana de auditoría: 400
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-22T00-09-05Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-23 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-09-05
> - Último commit del archivo: 2026-12-21
> - Commits del repo en la ventana de auditoría: 400
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-23T18-40-44Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.
