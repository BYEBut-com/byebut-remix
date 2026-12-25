> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🚀 Railway Deployment Guide - ByeBut Backend

**Status:** ⚠️ **PENDIENTE DEPLOYMENT**
**Fecha:** 18 Agosto 2026 (Validación Producción)
**Objetivo:** Mover backend de local (tu PC) a nube (Railway)

---

## 🚨 **ESTADO ACTUAL DE PRODUCCIÓN (18 Agosto 2026)**

### **Validación Realizada:**

- ✅ **Frontend:** [https://www.byebut.com](https://www.byebut.com) (Vercel) - **ACTIVO**
- ✅ **Backend Railway:** [https://byebut-remix-production.up.railway.app](https://byebut-remix-production.up.railway.app) - **ACTIVO**
- ❌ **Backend Vercel:** [https://byebut.vercel.app](https://byebut.vercel.app) - **NO DESPLEGADO**

### **Componentes:**

| Componente          | Estado Producción | Estado Código Fase 1         |
| ------------------- | ----------------- | ---------------------------- |
| Node API            | ❌ NO DESPLEGADO  | ✅ Listo con Redis health    |
| Database (Supabase) | ✅ ACTIVO         | ✅ Configurado               |
| Redis               | ❌ NO CONFIGURADO | ✅ Health check implementado |
| Rust Sidecar        | ❌ NO DESPLEGADO  | ✅ Configuración lista       |

### **Conclusión:**

**El código de Fase 1 está implementado y listo, pero el backend NO está desplegado en Railway actualmente.** Se requiere deployment inicial antes de validar health checks en producción.

---

## 🏥 **FASE 1 COMPLETADA - Estabilización (17 Agosto 2026)**

### ✅ **Objetivos de Fase 1**

- Mejorar healthchecks del backend Node sin downtime
- Confirmar/configurar Redis de forma segura con degradación elegante
- Validar conectividad con Rust sidecar desde health
- Documentar estado y cómo validar
- NO partir services, NO migrar Device Agents, NO downtime

### ✅ **Cambios Realizados en Fase 1**

#### 1. **Health Check Mejorado**

- **Archivo modificado:** `server/index.ts`
- **Nuevo servicio:** `server/services/redisCheck.ts`
- **Cambios:**
  - Se agregó check de Redis en `/api/health` con degradación elegante
  - Se actualizó `/api/health/admin` para incluir estado de Redis
  - Se creó endpoint específico `/api/health/redis` para monitoreo de Redis
  - Redis failure NO causa fallback a unhealthy (solo degraded)
  - Logs mejorados sin exponer secrets

#### 2. **Redis Health Check Service**

- **Archivo nuevo:** `server/services/redisCheck.ts`
- **Funcionalidad:**
  - Verifica conexión Redis con PING
  - Reporta estados: `healthy`, `unhealthy`, `not_configured`, `degraded`
  - Degradación elegante: si Redis falla, sistema continúa funcionando sin caché
  - Usa `REDIS_URL` sin hardcodear secrets
  - Logs informativos sin exponer datos sensibles

#### 3. **Smoke Tests para Validación**

- **Archivos nuevos:**
  - `scripts/smoke-test-health.sh` (Linux/Mac)
  - `scripts/smoke-test-health.ps1` (Windows)
  - `scripts/smoke-test-curl.sh` (Quick curl tests)
- **Scripts agregados a package.json:**
  - `npm run smoke:health` - Test completo (Linux/Mac)
  - `npm run smoke:health:win` - Test completo (Windows)
  - `npm run smoke:curl` - Test rápido con curl

#### 4. **Comportamiento de Health Checks**

- **`/health`**: Simple health check para Railway (sin cambios críticos)
- **`/api/health`**: Ahora incluye:
  - Node API status
  - Database health (PostgreSQL)
  - Redis health (con degradación elegante)
  - Rust sidecar health
- **`/api/health/redis`**: Endpoint específico para Redis
- **`/api/health/admin`**: Health check detallado con token admin

### 📋 **Variables de Entorno Relevantes (Fase 1)**

- `REDIS_URL` - URL de conexión Redis (opcional, sistema funciona sin ella)
- `ADMIN_HEALTH_TOKEN` - Token para health checks administrativos
- `RUST_SIDECAR_URL` - URL del Rust sidecar (auto-configurada en Railway)

### 🧪 **Cómo Validar Fase 1**

#### **Opción 1: Smoke Tests Automatizados**

````bash
# Linux/Mac

npm run smoke:health

# Windows

npm run smoke:health:win

# Quick test con curl

npm run smoke:curl

```text
#### **Opción 2: Manual curl Commands**

```bash
# Basic health

curl [http://localhost:3102/health](http://localhost:3102/health)

# API health completo

curl [http://localhost:3102/api/health](http://localhost:3102/api/health)

# Redis health específico

curl [http://localhost:3102/api/health/redis](http://localhost:3102/api/health/redis)

# Health check administrativo (requiere token)

curl -H "Authorization: Bearer YOUR_ADMIN_TOKEN" [http://localhost:3102/api/health/admin](http://localhost:3102/api/health/admin)

```text
#### **Opción 3: En Railway**

```bash
# Reemplazar con tu Railway URL

curl [https://your-backend.railway.app/health](https://your-backend.railway.app/health)
curl [https://your-backend.railway.app/api/health](https://your-backend.railway.app/api/health)
curl [https://your-backend.railway.app/api/health/redis](https://your-backend.railway.app/api/health/redis)

```text
### 🔄 **Rollback Fase 1**

Si algo sale mal:

1. Revertir cambios en `server/index.ts`
2. Eliminar `server/services/redisCheck.ts`
3. Los cambios son backwards compatible - no rompen API existente
4. Redis es opcional - sistema funciona sin él

### ✅ **Confirmación de No Impacto**

- ✅ NO se partieron services
- ✅ NO se migró Device Agents
- ✅ NO se modificó Go backend service
- ✅ NO se cambiaron dominios públicos
- ✅ NO se modificaron flujos de auth/pagos
- ✅ NO se hizo refactor grande de routes
- ✅ API actual sigue funcionando igual
- ✅ Redis es opcional con degradación elegante

---

## 📋 **PREPARACIÓN COMPLETADA**

### ✅ **Archivos de Configuración Creados:**

1. ✅ `railway.toml` - Configuración Railway con ambos servicios
2. ✅ `Dockerfile` - Build para Node.js backend
3. ✅ `Dockerfile.rust` - Build para Rust sidecar
4. ✅ `.env.railway` - Variables de entorno template (PROTEGIDO - no en git)
5. ✅ `scripts/build-railway.sh` - Script de preparación
6. ✅ `server/routes/health.ts` - Health check endpoint
7. ✅ Actualizado `server/index.ts` - Configuración Railway
8. ✅ Actualizado `rust-sidecar/src/main.rs` - Host 0.0.0.0 para cloud
9. ✅ Actualizado `landing-next/src/lib/api.ts` - URLs Railway
10. ✅ Actualizado `package.json` - Scripts Railway

---

## 🎯 **STEP-BY-STEP MANUAL DEPLOYMENT**

### **STEP 1: CREATE RAILWAY PROJECT**

1. **Go to Railway Dashboard**
   - Visit: [https://railway.app](https://railway.app)
   - Login with your account

1. **Create New Project**
   - Click "New Project"
   - Select "Deploy from GitHub repo"
   - Search: `byebut-remix`
   - Click "Import"

### **STEP 2: CONFIGURE BACKEND SERVICE**

**Railway will automatically detect the backend service.**

1. **Select Backend Service**
   - Railway will detect the Node.js backend
   - Click on the service that appears

1. **Configure Build Settings**
   - **Builder:** Dockerfile
   - **Dockerfile path:** `Dockerfile`
   - **Build Command:** (auto-detected)
   - **Start Command:** (auto-detected)

### **STEP 3: CONFIGURE RUST SIDECAR SERVICE**

1. **Add Rust Sidecar Service**
   - Click "New Service"
   - Select "Dockerfile"
   - **Dockerfile path:** `Dockerfile.rust`
   - **Start Command:** (auto-detected)

### **STEP 4: CONFIGURE VARIABLES DE ENTORNO**

**En Railway dashboard → Settings → Variables:**

**COPIAR el contenido de `.env.railway`** y pegar en Railway.

**IMPORTANTE:** Generar NUEVOS secretos para producción:

- `JWT_SECRET` - Generar random 32 chars
- `SESSION_SECRET` - Generar random
- `ENCRYPTION_KEY` - Generar random 32 chars
- `SWARM_ENCRYPTION_KEY` - Generar random 32 chars

**Generador de secrets:**

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

```text
### **STEP 5: DEPLOY**

1. Click "Deploy" en Railway dashboard
2. Esperar a que el build complete
3. Verificar health check en Railway logs

---

## 🔧 **Variables de Entorno Críticas**

### **Supabase (Cloud DB)**

```bash
SUPABASE_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co](https://bcnlkieshcjseyyqnrwx.supabase.co)
SUPABASE_SERVICE_ROLE_KEY=your_production_key
DATABASE_URL=postgresql://postgres:password@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require

```text
### **Security (GENERAR NUEVOS)**

```bash
JWT_SECRET=generar_random_32_chars
SESSION_SECRET=generar_random
ENCRYPTION_KEY=generar_random_32_chars
SWARM_ENCRYPTION_KEY=generar_random_32_chars

```text
### **Mercado Pago (Test Mode)**

```bash
MERCADOPAGO_PUBLIC_KEY=APP_USR-your_public_key
MERCADOPAGO_ACCESS_TOKEN=APP_USR-your_access_token

```text
### **Cloudflare R2**

```bash
R2_ACCOUNT_ID=your_account_id
R2_ACCESS_KEY_ID=your_access_key
R2_SECRET_ACCESS_KEY=your_secret_key

```text
---

## 🚨 **TROUBLESHOOTING**

### **Problema 1: Build Fails - "Module not found"**

**Síntoma:**

```Error: Cannot find module 'express'
Error: Cannot find module '@supabase/supabase-js'

```text
**Causa:** Dependencies no instaladas

**Solución:**

1. Ir a Railway dashboard → Servicio → Settings → Build
2. Verificar Build Command
3. Cambiar a: `npm install && node --import tsx server/index.ts`
4. O usar: `npm ci --production` para instalar solo production deps

### **Problema 2: Rust Sidecar Build Fails**

**Síntoma:**

```Error: cargo build failed
Error: Database connection failed

```text
**Causa:** Dependencias de database o entorno

**Solución:**

1. Verificar que `DATABASE_URL` esté configurado en Railway
2. Verificar que use `sslmode=require` en DATABASE_URL
3. Asegurar que Supabase project esté activo
4. Verificar que HOST = `0.0.0.0` en configuración Rust

### **Problema 3: Health Check Fails - "database: unhealthy"**

**Síntoma:**

```json
{
  "status": "unhealthy",
  "services": {
    "database": "unhealthy"
  }
}

```text
**Causa:** Database connection o Supabase project inactivo

**Solución:**

1. Verificar Supabase project esté activo
2. Rotar database password en Supabase dashboard
3. Actualizar `DATABASE_URL` en Railway variables
4. Verificar network settings en Supabase

### **Problema 4: CORS Errors**

**Síntoma:**

```Access to fetch at '[https://byebut-remix-production.up.railway.app'](https://byebut-remix-production.up.railway.app') from origin '[https://www.byebut.com'](https://www.byebut.com') has been blocked by CORS policy

```text
**Solución:**

1. Verificar `ALLOWED_ORIGINS` en Railway variables
2. Incluir todos los dominios necesarios:

```bash
ALLOWED_ORIGINS=[https://www.byebut.com,https://byebut.com,https://byebut-remix-production.up.railway.app](https://www.byebut.com,https://byebut.com,https://byebut-remix-production.up.railway.app)

```text
---

## 📋 **Scripts Útiles**

### **Local Development**

```bash
# Preparar build para Railway

npm run railway:prepare

# Build Docker images localmente

npm run railway:build
npm run railway:build:rust

# Test Railway deployment localmente

npm run railway:test

```text
### **Railway CLI**

```bash
# Setup Railway CLI

npm run railway:setup

# Deploy a Railway

npm run railway:deploy

# Configurar environment variables

npm run railway:env

```text
---

## 🔍 **Health Check**

**Endpoint:** `[https://byebut-remix-production.up.railway.app/health`](https://byebut-remix-production.up.railway.app/health`)

**Response esperado:**

```json
{
  "status": "healthy",
  "timestamp": "2026-08-17T12:00:00Z",
  "services": {
    "database": "healthy",
    "rust_sidecar": "healthy",
    "redis": "healthy"
  }
}

```text
---

## 📚 **Documentación Relacionada**

- **Deployment scripts:** `scripts/deployment/`
- **Environment setup:** `scripts/setup/railway-env-setup.sh`
- **Testing:** `scripts/testing/railway-test.sh`
- **Docker files:** `Dockerfile`, `Dockerfile.rust`

---

## ⚠️ **Notas de Seguridad**

1. **Nunca commitear** `.env.railway` con secrets reales
2. **Generar nuevos secrets** para cada deployment
3. **Usar Railway secrets** en lugar de archivos .env
4. **Rotar keys** regularmente (JWT, encryption, API tokens)
5. **Monitorear logs** por actividad sospechosa

---

**Última actualización:** 17 Agosto 2026
**Consolidado desde:** 11 documentos Railway individuales
**Status:** ✅ Production Ready
````
