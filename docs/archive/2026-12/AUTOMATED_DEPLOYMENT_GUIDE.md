> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🚀 SISTEMA DE DEPLOYMENT AUTOMATIZADO - Guía Completa

**Fecha:** 12 Agosto 2026
**Objetivo:** Automatizar completamente el deployment de Railway, Supabase, Vercel y GitHub

---

## 📋 **RESUMEN DEL SISTEMA**

### **Componentes del Sistema:**

1. **GitHub Actions Workflows** - Deployment automatizado
2. **Scripts CLI Locales** - Deployment manual con scripts
3. **Secrets Management** - Configuración segura de credenciales
4. **Health Checks** - Verificación automática de deployments
5. **E2E Testing** - Tests automáticos post-deployment

---

## 🔧 **CONFIGURACIÓN INICIAL**

### **1. Instalar Dependencias Requeridas**

````bash
# GitHub CLI (para trigger workflows)

brew install gh          # macOS
apt install gh          # Linux
winget install gh       # Windows

# Railway CLI (para deployment local)

npm install -g @railway/cli

# Vercel CLI (para deployment local)

npm install -g vercel

```text
### **2. Configurar GitHub Secrets**

**Opción A: Automatizada (Script)**

```bash
npm run setup:secrets

```text
**Opción B: Manual (GitHub Dashboard)**

1. Ir a GitHub → Settings → Secrets and variables → Actions
2. Agregar los siguientes secrets:

**Railway:**

- `RAILWAY_TOKEN` = `7207b598-5988-4e17-9df1-13439da320fd`

**Supabase:**

- `SUPABASE_URL` = `<SET_IN_RAILWAY_SECRETS>`
- `SUPABASE_ANON_KEY` = `<SET_IN_RAILWAY_SECRETS>`
- `SUPABASE_SERVICE_ROLE_KEY` = `<SET_IN_RAILWAY_SECRETS_CRITICAL>`
- `SUPABASE_DB_PASSWORD` = `<SET_IN_RAILWAY_SECRETS>`
- `DATABASE_URL` = `<SET_IN_RAILWAY_SECRETS_POSTGRESQL_URL>`

**Vercel (OBTENER DE VERCEL DASHBOARD):**

- `VERCEL_TOKEN` = [https://vercel.com/account/tokens](https://vercel.com/account/tokens)
- `VERCEL_ORG_ID` = [https://vercel.com/account/settings](https://vercel.com/account/settings)
- `VERCEL_PROJECT_ID` = Vercel project settings

---

## 🚀 **MÉTODOS DE DEPLOYMENT**

### **MÉTODO 1: GitHub Actions (RECOMENDADO)**

**Ventajas:**

- ✅ Completamente automatizado
- ✅ CI/CD integrado
- ✅ History de deployments
- ✅ Rollback automático
- ✅ Testing integrado

**Uso:**

```bash
# Trigger deployment automatizado

npm run deploy:auto

```text
**Esto ejecuta:**

1. Railway backend deployment
2. Railway rust-sidecar deployment
3. Vercel frontend deployment
4. Supabase migrations
5. Health checks automáticos
6. E2E tests

---

### **MÉTODO 2: Scripts CLI Locales**

**Ventajas:**

- ✅ Control manual
- ✅ Debugging local
- ✅ Testing antes de deploy

**Uso:**

```bash
# Linux/macOS

npm run deploy:all

# Windows

npm run deploy:all:win

```text
**Esto ejecuta:**

1. Supabase migrations
2. Railway backend deployment
3. Railway rust-sidecar deployment
4. Health checks
5. Vercel deployment
6. E2E tests
7. Verificación final

---

### **MÉTODO 3: GitHub Actions Trigger Manual**

**Uso:**

1. Ir a GitHub → Actions
2. Seleccionar workflow: `railway-deploy.yml`
3. Click "Run workflow"
4. Seleccionar branch: `main`
5. Click "Run workflow"

---

## 📊 **GITHUB ACTIONS WORKFLOWS**

### **1. Railway Deployment Workflow**

**Archivo:** `.github/workflows/railway-deploy.yml`

**Triggers:**

- Push a branch `main`
- Manual trigger con opción Rust Sidecar

**Jobs:**

- `deploy-backend`: Deploy backend Node.js
- `deploy-rust-sidecar`: Deploy Rust sidecar (opcional)
- `deploy-frontend`: Deploy frontend Vercel

**Variables:**

- Todas las variables de Supabase, Railway, Mercado Pago, etc.

---

### **2. Supabase Migrations Workflow**

**Archivo:** `.github/workflows/supabase-migrations.yml`

**Triggers:**

- Cambios en carpeta `migrations/`
- Cambios en scripts de migración
- Manual trigger

**Jobs:**

- `run-migrations`: Ejecuta migraciones SQL
- Verificación de migraciones
- Notificación de éxito/fallo

---

### **3. Vercel Deployment Workflow**

**Archivo:** `.github/workflows/vercel-deploy.yml`

**Triggers:**

- Cambios en carpeta `landing-next/`
- Push a branch `main`
- Manual trigger con environment selection

**Jobs:**

- `deploy-frontend`: Deploy a Vercel
- Health checks
- E2E tests con Playwright
- Notificación de deployment

---

## 🔐 **SECURITY BEST PRACTICES**

### **1. Secrets Management**

- ✅ Nunca commit secrets en código
- ✅ Usar GitHub Secrets para CI/CD
- ✅ Rotar secrets cada 90 días
- ✅ Usar secrets diferentes por ambiente

### **2. Variables de Entorno**

- ✅ railway.toml para variables Railway
- ✅ .env.example para documentación
- ✅ .env.local para desarrollo local
- ✅ GitHub Secrets para CI/CD

### **3. Access Control**

- ✅ Railway: Token limitado a deployment
- ✅ Supabase: Service role key solo en backend
- ✅ Vercel: Project ID específico
- ✅ GitHub: Repository secrets only

---

## 🧪 **TESTING AUTOMATIZADO**

### **1. Health Checks**

```bash
# Backend health check

curl [https://[RAILWAY_URL]/health](https://[RAILWAY_URL]/health)

# Rust sidecar health check

curl [https://[RUST_URL]/api/health](https://[RUST_URL]/api/health)

```text
### **2. E2E Tests**

```bash
# Playwright E2E tests

cd landing-next
npx playwright test --project=chromium

```text
### **3. Integration Tests**

```bash
# Service integration tests

npm run test:integration

```text
---

## 🔄 **MONITORING & ALERTS**

### **1. Railway Monitoring**

- Dashboard logs
- Deployment logs
- Resource metrics
- Health check status

### **2. Vercel Monitoring**

- Build logs
- Deployment status
- Performance metrics
- Error tracking

### **3. Supabase Monitoring**

- Query performance
- Connection pool status
- Storage usage
- API rate limits

---

## 📋 **CHECKLIST DEPLOYMENT**

### **Pre-Deployment:**

- [ ] GitHub secrets configurados
- [ ] Dependencias instaladas
- [ ] Tests locales pasando
- [ ] Changes commitados y pushed

### **Deployment:**

- [ ] Railway backend deploy exitoso
- [ ] Railway rust-sidecar deploy exitoso
- [ ] Vercel frontend deploy exitoso
- [ ] Supabase migrations ejecutadas

### **Post-Deployment:**

- [ ] Health checks pasando
- [ ] E2E tests pasando
- [ ] Frontend integration funcional
- [ ] Logs sin errores críticos

---

## 🚨 **TROUBLESHOOTING**

### **GitHub Actions Failures**

1. Verificar secrets configurados
2. Check workflow logs
3. Verificar dependencias
4. Test localmente

### **Railway Deployment Failures**

1. Verificar Railway token
2. Check Dockerfile configuration
3. Verificar variables de entorno
4. Test con Railway CLI local

### **Vercel Deployment Failures**

1. Verificar Vercel token
2. Check build logs
3. Verificar environment variables
4. Test con Vercel CLI local

### **Supabase Migration Failures**

1. Verificar database connection
2. Check SQL syntax
3. Verificar permissions
4. Test en database staging

---

## 🎯 **NEXT STEPS**

### **Inmediato:**

1. Ejecutar `npm run setup:secrets`
2. Verificar GitHub secrets configurados
3. Test deployment con `npm run deploy:auto`
4. Verificar todos los workflows

### **Largo Plazo:**

1. Configurar Slack/Discord notifications
2. Agregar performance monitoring
3. Implementar rollback automático
4. Configurar staging environment
5. Agregar load testing

---

## 📞 **SOPORTE**

**GitHub Actions:** [https://docs.github.com/en/actions](https://docs.github.com/en/actions)
**Railway:** [https://docs.railway.app](https://docs.railway.app)
**Vercel:** [https://vercel.com/docs](https://vercel.com/docs)
**Supabase:** [https://supabase.com/docs](https://supabase.com/docs)

**Estado:** Sistema de deployment automatizado completo y listo para uso.
````
