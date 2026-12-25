> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Configuración de Railway para Backend Staging

## Instrucciones para Configurar Railway

### 1. Crear Proyecto en Railway

1. **Ir a [Railway.app](<[https://railway.app/](https://railway.app/)>)**
2. Click en "New Project"
3. Seleccionar "Deploy from GitHub"
4. Elegir el repositorio `ByeBut Remix`
5. Nombre del proyecto: `byebut-backend-staging`
6. Branch: `staging`

### 2. Configurar Variables de Entorno

Agregar las siguientes variables en Railway Dashboard → Settings → Variables:

````bash
# ========== SUPABASE STAGING ==========

SUPABASE_URL=[https://byebut-staging.supabase.co](https://byebut-staging.supabase.co)
SUPABASE_ANON_KEY=eyJ_staging_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=eyJ_staging_service_role_key_here
SUPABASE_PROJECT_REF=byebut-staging

# ========== DATABASE ==========

DATABASE_URL=postgresql://postgres:password@db.byebut-staging.supabase.co:5432/postgres

# ========== BACKEND ==========

PORT=3002
NODE_ENV=staging
BACKEND_URL=[https://byebut-backend-staging.up.railway.app](https://byebut-backend-staging.up.railway.app)
FRONTEND_URL=[https://byebut-staging.vercel.app](https://byebut-staging.vercel.app)

# ========== SECURITY ==========

JWT_SECRET=staging_jwt_secret_64_chars_change_this_in_production
DEVICE_JWT_SECRET=staging_device_jwt_secret_64_chars_change_this_in_production
SESSION_SECRET=staging_session_secret_32_chars

# ========== STORAGE MODE ==========

BYEBUT_STORAGE_MODE=cloud
SYNC_INTERVAL_MS=900000

# ========== REDIS (Opcional) ==========
# REDIS_URL=redis://default:password@containers-us-west-00.railway.app:0000

# ========== CORS ==========

ALLOWED_ORIGINS=[https://byebut-staging.vercel.app,http://localhost:3100,http://localhost:3001](https://byebut-staging.vercel.app,http://localhost:3100,http://localhost:3001)

```text
### 3. Configurar Build Settings

En Railway Dashboard → Settings → Build Settings:

- **Build Command:** `npm run build`
- **Output Directory:** `server/dist`
- **Health Check Path:** `/health`
- **Health Check Timeout:** 30 segundos

### 4. Configurar Deploy Settings

En Railway Dashboard → Settings → Deploy Settings:

- **Branch:** `staging`
- **Auto Deploy:** ✅ Habilitado
- **Preview Deploys:** ✅ Habilitado
- **Number of Replicas:** 1
- **Restart Policy:** `ON_FAILURE`

### 5. Configurar Dominio Personalizado (Opcional)

En Railway Dashboard → Settings → Domains:

- **Generated Domain:** `byebut-backend-staging.up.railway.app`
- **Custom Domain (opcional):** `api-staging.byebut.com`

### 6. Verificar Deploy

1. **Ir a Railway Dashboard → Deployments**
2. Verificar que el deploy está completado
3. Click en "View Logs" para verificar que el backend se inició correctamente
4. Probar el endpoint de health:
   ```bash
   curl [https://byebut-backend-staging.up.railway.app/health](https://byebut-backend-staging.up.railway.app/health)
````

### 7. Configurar Monitoreo

En Railway Dashboard → Metrics:

- Habilitar métricas de CPU, Memory, Network
- Configurar alertas si CPU > 80% por más de 5 minutos
- Configurar alertas si memoria > 90% por más de 5 minutos

### 8. Configurar Logs

En Railway Dashboard → Logs:

- Verificar logs en tiempo real
- Configurar exportación de logs a Datadog/Splunk (opcional)

---

## Script para Configuración Automática (CLI)

````bash
# Instalar Railway CLI

npm i -g @railway/cli

# Login

railway login

# Inicializar proyecto

railway init

# Configurar variables de entorno

railway variables set SUPABASE_URL=[https://byebut-staging.supabase.co](https://byebut-staging.supabase.co)
railway variables set SUPABASE_ANON_KEY=eyJ_staging_anon_key_here
railway variables set DATABASE_URL=postgresql://postgres:password@db.byebut-staging.supabase.co:5432/postgres
railway variables set PORT=3002
railway variables set NODE_ENV=staging
railway variables set JWT_SECRET=staging_jwt_secret_64_chars_change_this_in_production

# Deploy

railway up

```text
---

## Troubleshooting

### Problema: Build falla

**Solución:** Verificar que `npm run build` funcione localmente primero.

### Problema: Health check falla

**Solución:** Verificar que `/health` endpoint está funcionando localmente.

### Problema: CORS errors

**Solución:** Verificar que `ALLOWED_ORIGINS` incluye el dominio del frontend staging.

### Problema: Conexión a Supabase falla

**Solución:** Verificar que las credenciales de Supabase staging son correctas.

---

## Estado Actual del Día 2

✅ **Completado:**

1. Variables de entorno staging creadas (.env.example.staging)
2. Endpoints de health extendidos implementados

🔧 **En Progreso:** 3. Configuración de Railway para backend staging

📋 **Próximo:** 4. Configuración de Vercel para frontend staging 5. Configuración de Supabase proyecto staging
````
