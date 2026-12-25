> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🚀 Railway Deployment Guide - ByeBut Backend

**Status:** ✅ **PREPARADO PARA DEPLOY**
**Fecha:** 12 Agosto 2026
**Objetivo:** Mover backend de local (tu PC) a nube (Railway)

---

## 📋 **PREPARACIÓN COMPLETADA**

### ✅ **Archivos de Configuración Creados:**

1. ✅ `railway.toml` - Configuración Railway con ambos servicios
2. ✅ `Dockerfile` - Build para Node.js backend
3. ✅ `Dockerfile.rust` - Build para Rust sidecar
4. ✅ `.env.railway` - Variables de entorno template
5. ✅ `scripts/build-railway.sh` - Script de preparación
6. ✅ `server/routes/health.ts` - Health check endpoint
7. ✅ Actualizado `server/index.ts` - Configuración Railway
8. ✅ Actualizado `rust-sidecar/src/main.rs` - Host 0.0.0.0 para cloud
9. ✅ Actualizado `landing-next/src/lib/api.ts` - URLs Railway
10. ✅ Actualizado `package.json` - Scripts Railway

---

## 🎯 **SIGUIENTES PASOS (MANUALES)**

### **Paso 1: Crear Cuenta Railway**

1. Ir a [https://railway.app](https://railway.app)
2. Crear cuenta con GitHub
3. Verificar email

### **Paso 2: Crear Proyecto Railway**

1. Click "New Project"
2. "Deploy from GitHub repo"
3. Seleccionar repo `byebut-remix`
4. Railway detectará automáticamente Node.js + Rust

### **Paso 3: Configurar Variables de Entorno**

**En Railway dashboard → Settings → Variables:**

**COPIAR el contenido de `.env.railway`** y pegar en Railway.

**IMPORTANTE:** Generar NUEVOS secretos para producción:

- `JWT_SECRET` - Generar random 32 chars
- `SESSION_SECRET` - Generar random
- `ENCRYPTION_KEY` - Generar random 32 chars
- `SWARM_ENCRYPTION_KEY` - Generar random 32 chars

**Generador de secrets:**

````bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

```text
### **Paso 4: Configurar Railway Services**

Railway detectará automáticamente dos servicios:

**Servicio 1: byebut-remix**

- Build Command: `npm install`
- Start Command: `node --import tsx server/index.ts`
- Port: 3002
- Health endpoints: `/health`, `/api/health`, `/api/health/redis`

**Servicio 2: rust-sidecar**

- Build Command: `cd rust-sidecar && cargo build --release`
- Start Command: `cd rust-sidecar && cargo run --release`
- Port: 8080

### **Paso 5: Configurar Redis (Opcional pero recomendado)**

Railway incluye Redis automáticamente. Activar en Railway dashboard.

### **Paso 6: Deploy y Verificar**

1. Railway hará deploy automático
2. Verificar logs en Railway dashboard
3. Test health check: `[https://byebut-remix-production.up.railway.app/health`](https://byebut-remix-production.up.railway.app/health`)
4. Test Rust sidecar: `[https://rust-sidecar-production.railway.app/api/health`](https://rust-sidecar-production.railway.app/api/health`)

### **Paso 7: Actualizar Frontend (Vercel)**

**En Vercel dashboard → Settings → Environment Variables:**

```NEXT_PUBLIC_API_URL=[https://byebut-remix-production.up.railway.app](https://byebut-remix-production.up.railway.app)

```text
**Deploy Vercel:**

```bash
vercel --prod

```text
---

## 🔧 **CONFIGURACIONES TÉCNICAS REALIZADAS**

### **1. Comunicación Backend ↔ Rust Sidecar**

**Antes (local):**

```typescript
const RUST_SIDECAR_URL = '[http://localhost:8080';](http://localhost:8080';)

```text
**Después (Railway):**

```typescript
const RUST_SIDECAR_URL =
  process.env.RUST_SIDECAR_URL ||
  (process.env.NODE_ENV === 'production' ? '[http://rust-sidecar:8080'](http://rust-sidecar:8080') : '[http://localhost:8080'](http://localhost:8080'));

```text
**Explicación:** En Railway, ambos servicios corren en misma red interna, se comunican por nombre de servicio.

### **2. Host Binding Rust Sidecar**

**Antes (local):**

```rust
let host = "127.0.0.1"; // Solo localhost

```text
**Después (Railway):**

```rust
let host = env::var("HOST").unwrap_or_else( | _ | {
    if env::var("RAILWAY_ENVIRONMENT").is_ok() || env::var("NODE_ENV").as_deref() == Some("production") {
        "0.0.0.0" // Railway/cloud deployment
    } else {
        "127.0.0.1" // Local development
    }
});

```text
**Explicación:** Railway necesita `0.0.0.0` para aceptar conexiones externas.

### **3. Frontend API URLs**

**Antes (local):**

```typescript
const API_BASE_URL = process.env.NODE_ENV === 'production' ? '/api' : '[http://localhost:3102';](http://localhost:3102';)

```text
**Después (Railway):**

```typescript
const API_BASE_URL =
  process.env.NODE_ENV === 'production'
    ? process.env.NEXT_PUBLIC_API_URL || '[https://byebut-remix-production.up.railway.app'](https://byebut-remix-production.up.railway.app')
    : process.env.NEXT_PUBLIC_API_URL || '[http://localhost:3102';](http://localhost:3102';)

```text
**Explicación:** En producción Railway, usa URL completa del backend Railway.

### **4. Health Check Endpoint**

**Nuevo archivo:** `server/routes/health.ts`

**Funcionalidad:**

- Check database connection (Supabase)
- Check R2 storage
- Check Rust Sidecar connection
- Return overall health status
- Railway usa esto para monitoreo

**Nota de despliegue:** `/api/health/redis` está servido por el backend Node.js. Si ese endpoint devuelve 404, el request está yendo al servicio equivocado o a un deployment anterior, no al Rust sidecar.

---

## 📊 **ARQUITECTURA POST-DEPLOY**

### **Antes (Tu PC):**

```Frontend (Vercel) → Backend (Tu PC:3002) → Rust Sidecar (Tu PC:8080) → Database (Supabase)

```text
**Problema:** Si tu PC está apagada, no funciona.

### **Después (Railway):**

```Frontend (Vercel) → Backend (Railway:3002) → Rust Sidecar (Railway:8080) → Database (Supabase)

```text
**Beneficio:** No depende de tu PC. Siempre disponible.

---

## 💰 **COSTOS ESTIMADOS**

### **Railway:**

- Backend Node.js: ~$5/mes
- Rust Sidecar: ~$5/mes
- Redis: Incluido en proyecto
- **Total:** ~$10-15/mes

### **Vercel (frontend):**

- Free tier: $0/mes (suficiente)
- Pro: $20/mes (si necesitas más bandwidth)

---

## 🧪 **VERIFICACIÓN POST-DEPLOY**

### **Test 1: Health Check**

```bash
curl [https://byebut-remix-production.up.railway.app/health](https://byebut-remix-production.up.railway.app/health)

```text
**Respuesta esperada:**

```json
{
  "status": "healthy",
  "services": {
    "database": { "status": "healthy" },
    "storage": { "status": "healthy" },
    "rustSidecar": { "status": "healthy" }
  }
}

```text
### **Test 2: Backend API**

```bash
curl [https://byebut-remix-production.up.railway.app/api/auth/me](https://byebut-remix-production.up.railway.app/api/auth/me)

```text
### **Test 3: Rust Sidecar**

```bash
curl [https://rust-sidecar-production.railway.app/api/health](https://rust-sidecar-production.railway.app/api/health)

```text
### **Test 4: Frontend Integration**

1. Abrir [https://www.byebut.com](https://www.byebut.com)
2. Navegar a dashboard
3. Verificar que cargue datos reales
4. Verificar que Swarm AI funcione

---

## ⚠️ **PROBLEMAS CONOCIDOS Y SOLUCIONES**

### **Problema 1: Rust Sidecar no responde**

**Síntoma:** Health check muestra `rustSidecar: "unreachable"`
**Solución:** Verificar que servicio Rust Sidecar esté corriendo en Railway dashboard

### **Problema 2: Database connection fail**

**Síntoma:** `database: "unhealthy"`
**Solución:** Verificar `DATABASE_URL` en Railway variables coincide con Supabase

### **Problema 3: CORS errors**

**Síntoma:** Frontend no puede conectar a backend
**Solución:** Verificar `ALLOWED_ORIGINS` incluye Railway URL

### **Problema 4: Rate limiting no funciona**

**Síntoma:** Redis connection errors
**Solución:** Activar Redis en Railway dashboard

---

## 🔄 **ROLLBACK PLAN**

Si algo falla, puedes revertir:

**Vercel:**

```bash
# Revertir NEXT_PUBLIC_API_URL

vercel env rm NEXT_PUBLIC_API_URL
vercel --prod

```text
**Railway:**

- Click "Redeploy" en Railway dashboard
- O "Revert to previous deployment"

---

## 📝 **CHECKLIST FINAL DEPLOY**

- [ ] Cuenta Railway creada
- [ ] Proyecto Railway conectado a GitHub
- [ ] Variables de entorno configuradas (from .env.railway)
- [ ] Secrets nuevos generados (JWT_SECRET, etc.)
- [ ] Servicio backend corriendo en Railway
- [ ] Servicio rust-sidecar corriendo en Railway
- [ ] Health check respondiendo correctamente
- [ ] Vercel NEXT_PUBLIC_API_URL actualizado
- [ ] Frontend deploy en Vercel
- [ ] Test E2E completo funcional
- [ ] Verificar que NO depende de tu PC local

---

## 🎯 **RESULTADO ESPERADO**

**Después de deploy exitoso:**

- ✅ Backend en Railway (no depende de tu PC)
- ✅ Rust Sidecar en Railway (no depende de tu PC)
- ✅ Frontend en Vercel (ya estaba)
- ✅ Database en Supabase (ya estaba)
- ✅ Aplicación funcional 24/7 sin tu PC

**Estado actual:** ✅ **TODO PREPARADO PARA TU DEPLOY EN RAILWAY**
````
