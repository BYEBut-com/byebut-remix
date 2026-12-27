# 🚀 Railway Setup Guide for ByeBut

**Última actualización**: 2026-10-03  
**Status**: Opción de deployment (alternativa: Hetzner + Coolify)  
**API Token**: `ba0f0a8b-dc5d-4d84-9202-fa44cd9dcb54`

> **⚠️ IMPORTANTE**: Railway tiene límites de crédito y trials que vencen.
> **Alternativa recomendada**: Hetzner + Coolify (~$21/mes vs ~$189/mes Railway)
> **Ver**: `docs/HETZNER_COOLIFY_MIGRATION.md` para migración completa.

---

## 📋 Índice Rápido

1. [Setup Inicial (5 min)](#setup-inicial)
2. [Configurar Servicios](#configurar-servicios)
3. [Deploy Local → Railway](#deploy)
4. [GitHub Actions (CI/CD)](#cicd)
5. [Troubleshooting](#troubleshooting)
6. [Alternativa: Hetzner + Coolify](#alternativa-hetzner-coolify)

---

## 🔧 Setup Inicial

### Tu API Token está listo ✅

```
ba0f0a8b-dc5d-4d84-9202-fa44cd9dcb54
```

**⚠️ Importante**: Este token se guarda en `.env` (NO en Git).

### Paso 1: Instalar Railway CLI

**Windows (PowerShell)**:
```powershell
npm install -g @railway/cli
railway login  # Usa tu token anterior
```

**macOS/Linux**:
```bash
npm install -g @railway/cli
railway login
```

### Paso 2: Ejecutar script de setup automático

**Windows**:
```powershell
.\scripts\setup-railway.ps1
```

**macOS/Linux**:
```bash
bash scripts/setup-railway.sh
```

El script:
- ✅ Verifica Railway CLI
- ✅ Te pide tu token (ya lo tienes: `ba0f0a8b-dc5d-4d84-9202-fa44cd9dcb54`)
- ✅ Obtiene Project ID y Service IDs
- ✅ Crea `.env.production`
- ✅ Te guía para agregar GitHub Secrets

---

## 🏗️ Configurar Servicios

### 3.1 Crear Proyecto en Railway UI

1. Ve a https://railway.app/dashboard
2. Click **New Project**
3. Selecciona "Deploy from GitHub"
4. Conecta tu repo `ByeBut-Remix`
5. Railway detectará automáticamente:
   - `landing-next/` → Node.js frontend
   - `server/` → Express backend
   - `rust-sidecar/` → Rust service

### 3.2 Agregar PostgreSQL

1. En tu proyecto, click **+ New Service**
2. Busca "Postgres"
3. Click **Deploy** (USA preset)
4. Railway genera automáticamente:
   - Usuario: `postgres`
   - Password: aleatorio (guardado)
   - Connection URL con `INTERNAL_CONNECTION_STRING` y `EXTERNAL_CONNECTION_STRING`

### 3.3 Agregar Redis

1. Click **+ New Service**
2. Busca "Redis"
3. Click **Deploy**
4. Automaticamente disponible como `${{Redis.INTERNAL_CONNECTION_STRING}}`

### 3.4 Configurar Backend Express

**En Railway UI**:

1. Click en servicio `server`
2. Ir a **Variables**
3. Agregar:

```env
NODE_ENV=production
PORT=3002
DATABASE_URL=${{Postgres.INTERNAL_CONNECTION_STRING}}
REDIS_URL=${{Redis.INTERNAL_CONNECTION_STRING}}
SUPABASE_URL=https://bcnlkieshcjseyyqnrwx.supabase.co
SUPABASE_ANON_KEY=your-key
SUPABASE_SERVICE_ROLE_KEY=your-key
JWT_SECRET=your-secret-32-chars-min
DEVICE_JWT_SECRET=your-device-secret-32-chars-min
```

4. Click **Deploy** → Railway compila y lanza

### 3.5 Configurar Rust Sidecar (opcional)

1. Click en servicio `rust-sidecar`
2. Ir a **Settings** → **Build**
3. Build Command:
   ```
   cargo build --release
   ```
4. Start Command:
   ```
   cargo run --release
   ```
5. Variables:
   ```env
   RUST_SIDECAR_PORT=8080
   DATABASE_URL=${{Postgres.INTERNAL_CONNECTION_STRING}}
   ```

---

## 🚀 Deploy: Local → Railway

### Opción A: Deploy Manual (desde tu máquina)

```bash
# Login
railway login

# Listar servicios
railway services list

# Deploy backend
railway up --service backend

# Deploy Rust (opcional)
railway up --service rust-sidecar --detach

# Ver logs
railway logs --service backend --tail
```

### Opción B: Deploy Automático (GitHub Actions)

El archivo `.github/workflows/railway-vercel-integrated-deploy.yml` hace esto automáticamente cuando haces push a `main`:

1. ✅ Type check + Lint
2. ✅ Deploy Backend a Railway
3. ✅ Deploy Rust (si tiene tag `[rust]`)
4. ✅ Deploy Frontend a Vercel
5. ✅ Health checks
6. ✅ Notificaciones

---

## 🔄 CI/CD: GitHub Actions + Railway

### Paso 1: Agregar secrets a GitHub

Ir a **Repository Settings** → **Secrets and variables** → **Actions**

Agregar:

| Secret Name               | Valor                                       |
|---------------------------|---------------------------------------------|
| `RAILWAY_TOKEN`           | `ba0f0a8b-dc5d-4d84-9202-fa44cd9dcb54`     |
| `VERCEL_TOKEN`            | (obtén de https://vercel.com/account/tokens) |
| `VERCEL_ORG_ID`           | (de Vercel dashboard)                       |
| `VERCEL_PROJECT_ID`       | (de Vercel dashboard)                       |
| `SLACK_WEBHOOK_URL`       | (opcional, para notificaciones)             |

### Paso 2: El workflow hace el resto

Cuando haces `git push main`:

1. GitHub Actions ejecuta `.github/workflows/railway-vercel-integrated-deploy.yml`
2. Checkea tipo + lint
3. Compila y despliega a Railway
4. Despliega frontend a Vercel
5. Ejecuta health checks
6. Notifica en Slack (si configurado)

---

## 📊 URLs después del Deploy

Una vez deployado, obtendrás URLs así:

| Servicio    | URL                                                  |
|-------------|------------------------------------------------------|
| Backend     | `https://byebut-backend-prod.railway.app`            |
| Rust        | `https://byebut-rust-sidecar-prod.railway.app`       |
| Frontend    | `https://byebut-frontend.vercel.app`                 |
| PostgreSQL  | Gestionado internamente (no acceso directo)          |
| Redis       | Gestionado internamente (no acceso directo)          |

---

## 🔍 Monitoreo

### En Railway UI

1. Abre tu proyecto
2. Click en cada servicio para:
   - Ver **Logs** en tiempo real
   - Monitorear **CPU/Memory**
   - Ver **Deployments** history
   - Configurar **Health checks**

### Desde CLI

```bash
# Ver logs del backend
railway logs --service backend --follow

# Ver logs del Rust
railway logs --service rust-sidecar --tail 50

# Ver status general
railway status
```

### Alertas con Slack (opcional)

1. Railway UI → **Integrations**
2. Busca "Slack"
3. Conecta tu workspace
4. Selecciona canal #alerts

Recibirás notificaciones de:
- ✅ Deployments exitosos
- ❌ Deploy failures
- ⚠️ Recursos agotándose

---

## 🛠️ Troubleshooting

| Problema                    | Solución                                          |
|-----------------------------|---------------------------------------------------|
| `401 Unauthorized`          | Verifica token en GitHub Secrets                  |
| `Build failed: npm ERR`     | Ejecuta `npm ci` localmente, chequea lockfile      |
| `Health check timeout`      | Aumenta timeout a 30s, revisa logs con `railway logs` |
| `Database connection refused` | Usa `INTERNAL_CONNECTION_STRING`, no PUBLIC       |
| `Out of memory`             | Aumenta recursos: `railway service scale --memory 2Gi` |
| `Port already in use`       | Cambia PORT en variables (default 3002)           |

---

## 📚 Documentación Completa

Para detalles técnicos, variables, y arquitectura:

→ `.harness/steering/railway-integration.md`

---

## ✅ Checklist de Deployment

Antes de tu primer deploy, verifica:

- [ ] API Token guardado en `.env`
- [ ] Proyecto creado en Railway
- [ ] PostgreSQL agregado
- [ ] Redis agregado
- [ ] Backend configurado con variables
- [ ] GitHub Secrets agregados
- [ ] `.env.production` llenado
- [ ] Health checks en `/health`
- [ ] Logs sin errores críticos

---

## 🎯 Próximas fases

**Semana 1 (Oct 1-7)**: ✅ Backend LIVE en Railway  
**Semana 2 (Oct 8-14)**: Rust Sidecar deployable  
**Semana 3 (Oct 15-21)**: Auto-scaling + alertas  
**Semana 4 (Oct 22-28)**: Device Agent CI/CD  

---

## 🔄 Alternativa: Hetzner + Coolify

### ¿Por qué considerar Hetzner + Coolify?

| Problema Railway | Solución Hetzner + Coolify |
|-----------------|---------------------------|
| Trials que vencen (30 días) | Sin límites de tiempo |
| Límites de crédito ($5-20) | Precio fijo mensual |
| Pricing por uso (~$189/mes) | Precio plano (~$21/mes) |
| Bloqueo sin crédito | Servicio nunca se detiene |

### Costos Comparativos

| Stack | Railway | Hetzner + Coolify | Ahorro |
|-------|---------|-------------------|--------|
| Express Backend | $30/mo | Incluido | $30 |
| Rust Sidecar | $40/mo | Incluido | $40 |
| PostgreSQL | $87/mo | Incluido | $87 |
| Redis | $30/mo | Incluido | $30 |
| Bandwidth | $2.50/mo | Incluido (20 TB) | $2.50 |
| **TOTAL** | **~$189/mes** | **~$21/mes** | **~$168/mes (89%)** |

### Migración Rápida

Para migrar a Hetzner + Coolify:

1. **Leer guía completa**: `docs/HETZNER_COOLIFY_MIGRATION.md`
2. **Crear VPS Hetzner**: CPX22 (2 vCPU, 4 GB RAM) = €19.49/mo
3. **Instalar Coolify**: 5 min con script oficial
4. **Deploy servicios**: PostgreSQL, Redis, Express, Rust, Next.js
5. **DNS cutover**: Cambiar dominios a Hetzner IP
6. **Decommission Railway**: Después de 7 días sin errores

### Tiempo estimado

- Setup Hetzner + Coolify: 1-2 horas
- Deploy servicios: 2-3 horas
- Verificación + cutover: 1 día
- **Total**: 2-3 días para migración completa

### Documentación

→ `docs/HETZNER_COOLIFY_MIGRATION.md` (guía completa paso a paso)
→ `.harness/steering/railway-integration.md` (comparación técnica)

---

**¿Preguntas?** Revisa `.harness/steering/railway-integration.md` o `docs/HETZNER_COOLIFY_MIGRATION.md` para alternativas de deployment.
