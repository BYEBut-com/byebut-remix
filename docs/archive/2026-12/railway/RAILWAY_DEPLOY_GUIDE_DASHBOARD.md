> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🚀 Guía Paso a Paso - Despliegue Manual en Railway Dashboard

**Fecha:** 12 Agosto 2026
**Objetivo:** Desplegar ByeBut backend en Railway manualmente desde el dashboard
**Tiempo estimado:** 30-45 minutos

---

## 📋 **PRE-REQUISITOS**

### **Lo que necesitas antes de empezar:**

- ✅ Cuenta en Railway ([https://railway.app](https://railway.app))
- ✅ Token de Railway API (ya tienes: TOKEN_RAILWAY)
- ✅ Repositorio GitHub conectado: `byebut-remix`
- ✅ Variables de entorno preparadas (ver `.env.railway`)
- ✅ GitHub repository con código actualizado

---

## 🎯 **PASO 1: CREAR PROYECTO EN RAILWAY**

### **1.1 Login en Railway**

1. Ir a [https://railway.app](https://railway.app)
2. Click "Sign In" o "Login"
3. Usar GitHub para autenticar (recomendado)
4. Verificar email si es necesario

### **1.2 Crear Nuevo Proyecto**

1. Click "New Project" (o "New +" → "Project")
2. Opción: "Deploy from GitHub repo"
3. Search: `byebut-remix`
4. Click "Import"

---

## 🔧 **PASO 2: CONFIGURAR SERVICIOS AUTOMÁTICAMENTE**

Railway detectará automáticamente los servicios basado en el código. Debería detectar:

### **2.1 Servicio 1: Backend Node.js**

Railway detectará el archivo `package.json` y `server/index.ts`

**Configuración automática:**

- **Build Command:** `npm install`
- **Start Command:** `node --import tsx server/index.ts`
- **Port:** 3002

**Ajustes manuales si es necesario:**

1. Click en el servicio creado
2. Ir a "Settings" → "Environment"
3. Verificar que NODE_ENV = `production`
4. Verificar que PORT = `3002`

### **2.2 Servicio 2: Rust Sidecar**

Railway detectará el archivo `rust-sidecar/Cargo.toml`

**Configuración automática:**

- **Build Command:** `cd rust-sidecar && cargo build --release`
- **Start Command:** `cd rust-sidecar && cargo run --release`
- **Port:** 8080

**Ajustes manuales si es necesario:**

1. Click en el servicio creado
2. Ir a "Settings" → "Environment"
3. Verificar que HOST = `0.0.0.0`
4. Verificar que PORT = `8080`

---

## 🔐 **PASO 3: CONFIGURAR VARIABLES DE ENTORNO**

### **3.1 Variables de Entorno Obligatorias**

Ir a "Settings" → "Variables" y agregar las siguientes:

**Supabase Configuration:**

````SUPABASE_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co](https://bcnlkieshcjseyyqnrwx.supabase.co)
SUPABASE_PUBLISHABLE_KEY=sb_publishable_amQYTSgUy2v5ANhpGRsoKA_7l0ah-Ds
SUPABASE_SECRET_KEY=<SUPABASE_SECRET_KEY>
SUPABASE_JWKS_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co/auth/v1/.well-known/jwks.json](https://bcnlkieshcjseyyqnrwx.supabase.co/auth/v1/.well-known/jwks.json)
SUPABASE_SERVICE_ROLE_KEY=[REDACTED_JWT_CREDENTIAL]
SUPABASE_ANON_KEY=[REDACTED_JWT_CREDENTIAL]
SUPABASE_PROJECT_REF=bcnlkieshcjseyyqnrwx
SUPABASE_DB_PASSWORD=<DB_PASSWORD>
SUPABASE_DB_HOST=aws-0-sa-east-1.pooler.supabase.com:5432

```text
**Backend Configuration:**

```PORT=3002
NODE_ENV=production
FRONTEND_URL=[https://www.byebut.com](https://www.byebut.com)
VITE_API_URL=[https://byebut-remix-production.up.railway.app](https://byebut-remix-production.up.railway.app)
VITE_LANDING_URL=[https://byebut.com](https://byebut.com)

```text
**Database:**

```DATABASE_URL=postgresql://postgres.bcnlkieshcjseyyqnrwx:<DB_PASSWORD>@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require

```text
**Security (GENERAR NUEVOS SECRETS):**

```JWT_SECRET=GENERAR_RANDOM_32_CHARS_HERE
SESSION_SECRET=GENERAR_RANDOM_SECRET_HERE
ENCRYPTION_KEY=GENERAR_RANDOM_32_CHARS_HERE
SWARM_ENCRYPTION_KEY=GENERAR_RANDOM_32_CHARS_HERE

```text
**Cómo generar secrets:**

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

```text
**Rust Sidecar (Communication Interna):**

```RUST_SIDECAR_URL=[http://rust-sidecar:8080](http://rust-sidecar:8080)
SWARM_DATA_DIR=/var/lib/byebut/swarm

```text
**Mercado Pago:**

```MERCADOPAGO_PUBLIC_KEY=APP_USR-<REDACTED>-rotate-in-mercadopago-dashboard
MERCADOPAGO_ACCESS_TOKEN=APP_USR-<REDACTED>-rotate-in-mercadopago-dashboard
VITE_MERCADOPAGO_PUBLIC_KEY=APP_USR-<REDACTED>-rotate-in-mercadopago-dashboard
MERCADOPAGO_TEST_USER=TESTUSER4986800368371944152
MERCADOPAGO_TEST_USER_PASSWORD=diYBZkvryp
MERCADOPAGO_APP_ID=5967945047782307
MERCADOPAGO_USER_ID=3427916460

```text
**Cloudflare R2:**

```R2_ACCOUNT_ID=3855e5c720be5faa832a4e663172a56e
R2_ACCESS_KEY_ID=[REDACTED_R2_ACCESS_KEY_ID]
R2_SECRET_ACCESS_KEY=[REDACTED_R2_SECRET_ACCESS_KEY]
R2_BUCKET=byebut-com
R2_ENDPOINT=[https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com](https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com)
R2_PUBLIC_BASE_URL=[https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com/byebut](https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com/byebut)
CLOUDFLARE_API_TOKEN=[REDACTED_CLOUDFLARE_API_TOKEN]

```text
**SendGrid (CONFIGURAR):**

```SENDGRID_API_KEY=YOUR_SENDGRID_API_KEY_HERE
SENDGRID_FROM_EMAIL=noreply@byebut.com
SENDGRID_FROM_NAME=ByeBut

```text
**Twilio:**

```TWILIO_ACCOUNT_SID=[REDACTED_TWILIO_ACCOUNT_SID]
TWILIO_AUTH_TOKEN=[REDACTED_TWILIO_AUTH_TOKEN]
TWILIO_API_KEY=[REDACTED_TWILIO_API_KEY_SID]
TWILIO_FROM_NUMBER=+17372508034
TWILIO_TEST_PHONE_NUMBER=+59899402936

```text
**CORS:**

```ALLOWED_ORIGINS=[https://www.byebut.com,https://byebut.com,https://byebut-remix-production.up.railway.app](https://www.byebut.com,https://byebut.com,https://byebut-remix-production.up.railway.app)

```text
**Redis (si Railway crea instancia Redis):**

```REDIS_URL=${{REDIS_URL}}
REDIS_PASSWORD=${{REDIS_PASSWORD}}

```text
**Analytics (CONFIGURAR):**

```POSTHOG_API_KEY=YOUR_POSTHOG_API_KEY_HERE
POSTHOG_HOST=[https://app.posthog.com](https://app.posthog.com)

```text
**Monitoring (CONFIGURAR):**

```SENTRY_DSN=YOUR_SENTRY_DSN_HERE
DD_API_KEY=YOUR_DATADOG_API_KEY_HERE

```text
---

## 🔄 **PASO 4: VERIFICAR DEPLOY**

### **4.1 Verificar Servicio Backend**

1. Ir al servicio "backend" (o el nombre que Railway le dio)
2. Click en "Deployments"
3. Verificar que el build sea exitoso
4. Click en el URL generado (ej: `[https://byebut-remix-production.up.railway.app`](https://byebut-remix-production.up.railway.app`))
5. Test health check: `[https://byebut-remix-production.up.railway.app/health`](https://byebut-remix-production.up.railway.app/health`)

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
### **4.2 Verificar Servicio Rust Sidecar**

1. Ir al servicio "rust-sidecar"
2. Click en "Deployments"
3. Verificar que el build sea exitoso
4. Test endpoint: `[https://rust-sidecar-production.railway.app/api/health`](https://rust-sidecar-production.railway.app/api/health`)

**Respuesta esperada:**

```json
{
  "status": "ok",
  "agents": ["curfew", "co2", "security", "relay"]
}

```text
---

## 🌐 **PASO 5: ACTIVAR DOMINIO (OPCIONAL)**

### **5.1 Configurar Dominio Personalizado**

1. Ir a "Settings" → "Networking"
2. Click "Generate Domain" o "Add Domain"
3. Ingresar: `api.byebut.com` (o el que prefieras)
4. Railway generará registros DNS

### **5.2 Configurar DNS**

Railway te dará registros como:

- CNAME: `api.byebut.com` → `byebut-remix-production.up.railway.app`

Ve a tu proveedor de dominios (GoDaddy, Namecheap, etc.) y configura estos registros.

---

## 🧪 **PASO 6: TESTING POST-DEPLOY**

### **6.1 Test Backend API**

```bash
# Test health check

curl [https://byebut-remix-production.up.railway.app/health](https://byebut-remix-production.up.railway.app/health)

# Test endpoint de autenticación

curl [https://byebut-remix-production.up.railway.app/api/me](https://byebut-remix-production.up.railway.app/api/me)

# Test endpoint de dispositivos

curl [https://byebut-remix-production.up.railway.app/api/devices](https://byebut-remix-production.up.railway.app/api/devices)

```text
### **6.2 Test Rust Sidecar**

```bash

curl [https://rust-sidecar-production.railway.app/api/health](https://rust-sidecar-production.railway.app/api/health)

# Test Swarm status

curl [https://byebut-remix-production.up.railway.app/api/bridge/swarm/status](https://byebut-remix-production.up.railway.app/api/bridge/swarm/status)

```text
### **6.3 Test Integración Frontend**

1. Abrir [https://www.byebut.com](https://www.byebut.com)
2. Navegar al dashboard
3. Verificar que cargue datos
4. Verificar que Swarm AI funcione

---

## 📱 **PASO 7: CONFIGURAR VERCEL (FRONTEND)**

### **7.1 Actualizar Variables en Vercel**

1. Ir a [https://vercel.com/dashboard](https://vercel.com/dashboard)
2. Seleccionar proyecto `byebut-remix`
3. Ir a "Settings" → "Environment Variables"
4. Agregar/actualizar:

```NEXT_PUBLIC_API_URL=[https://byebut-remix-production.up.railway.app](https://byebut-remix-production.up.railway.app)

```text
### **7.2 Deploy Vercel**

```bash
cd "C:\Users\byebu\Desktop\ByeBut Remix"
vercel --prod

```text
---

## 🚨 **TROUBLESHOOTING**

### **Problema 1: Build Fails**

**Síntoma:** Build rojo en Railway
**Solución:**

1. Verificar logs en "Deployments" → "Logs"
2. Verificar que todas las variables de entorno estén configuradas
3. Verificar que `package.json` tenga todos los scripts

### **Problema 2: Rust Sidecar No Responde**

**Síntoma:** Health check muestra `rustSidecar: "unreachable"`
**Solución:**

1. Verificar que servicio Rust Sidecar esté corriendo
2. Verificar que `RUST_SIDECAR_URL` esté correcto
3. Verificar que HOST = `0.0.0.0` en configuración

### **Problema 3: Database Connection Error**

**Síntoma:** `database: "unhealthy"`
**Solución:**

1. Verificar `DATABASE_URL` en Railway variables
2. Verificar que Supabase project esté activo
3. Verificar que `sslmode=require` esté en DATABASE_URL

### **Problema 4: CORS Errors**

**Síntoma:** Frontend no puede conectar a backend
**Solución:**

1. Verificar `ALLOWED_ORIGINS` incluye Railway URL
2. Verificar `FRONTEND_URL` está configurado

---

## ✅ **CHECKLIST FINAL**

- [ ] Proyecto Railway creado
- [ ] GitHub repo conectado
- [ ] Servicio backend corriendo
- [ ] Servicio rust-sidecar corriendo
- [ ] Variables de entorno configuradas
- [ ] Secrets nuevos generados (JWT_SECRET, etc.)
- [ ] Health check respondiendo correctamente
- [ ] API endpoints funcionando
- [ ] Rust Sidecar respondiendo
- [ ] Vercel variables actualizadas
- [ ] Vercel deploy exitoso
- [ ] Integración frontend-backend funcional
- [ ] Pruebas E2E pasando

---

## 🎯 **RESULTADO ESPERADO**

**Después de seguir esta guía:**

- ✅ Backend en Railway (no depende de tu PC)
- ✅ Rust Sidecar en Railway (no depende de tu PC)
- ✅ Frontend en Vercel (ya estaba)
- ✅ Aplicación funcional 24/7
- ✅ URL backend: `[https://byebut-remix-production.up.railway.app`](https://byebut-remix-production.up.railway.app`)
- ✅ URL frontend: `[https://www.byebut.com`](https://www.byebut.com`)

**Estado:** Backend migrado de local → nube Railway ✅
````
