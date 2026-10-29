# 🚀 Guía Paso a Paso - Despliegue Manual en Railway Dashboard

**Fecha:** 12 Agosto 2026  
**Objetivo:** Desplegar ByeBut backend en Railway manualmente desde el dashboard  
**Tiempo estimado:** 30-45 minutos

---

## 📋 **PRE-REQUISITOS**

### **Lo que necesitas antes de empezar:**

- ✅ Cuenta en Railway (https://railway.app)
- ✅ Token de Railway API (ya tienes: TOKEN_RAILWAY)
- ✅ Repositorio GitHub conectado: `byebut-remix`
- ✅ Variables de entorno preparadas (ver `.env.railway`)
- ✅ GitHub repository con código actualizado

---

## 🎯 **PASO 1: CREAR PROYECTO EN RAILWAY**

### **1.1 Login en Railway**

1. Ir a https://railway.app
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

```
SUPABASE_URL=<SET_IN_RAILWAY_SECRETS>
SUPABASE_PUBLISHABLE_KEY=<SET_IN_RAILWAY_SECRETS>
SUPABASE_SECRET_KEY=<SET_IN_RAILWAY_SECRETS>
SUPABASE_JWKS_URL=<SET_IN_RAILWAY_SECRETS>
SUPABASE_SERVICE_ROLE_KEY=<SET_IN_RAILWAY_SECRETS_CRITICAL>
SUPABASE_ANON_KEY=<SET_IN_RAILWAY_SECRETS>
SUPABASE_PROJECT_REF=<SET_IN_RAILWAY_SECRETS>
SUPABASE_DB_PASSWORD=<SET_IN_RAILWAY_SECRETS>
SUPABASE_DB_HOST=<SET_IN_RAILWAY_SECRETS>
```

**Backend Configuration:**

```
PORT=3002
NODE_ENV=production
FRONTEND_URL=https://www.byebut.com
VITE_API_URL=https://byebut-remix-production.up.railway.app
VITE_LANDING_URL=https://byebut.com
```

**Database:**

```
DATABASE_URL=<SET_IN_RAILWAY_SECRETS_POSTGRESQL_URL>
```

**Security (GENERAR NUEVOS SECRETS):**

```
JWT_SECRET=GENERAR_RANDOM_32_CHARS_HERE
SESSION_SECRET=GENERAR_RANDOM_SECRET_HERE
ENCRYPTION_KEY=GENERAR_RANDOM_32_CHARS_HERE
SWARM_ENCRYPTION_KEY=GENERAR_RANDOM_32_CHARS_HERE
```

**Cómo generar secrets:**

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Rust Sidecar (Communication Interna):**

```
RUST_SIDECAR_URL=http://rust-sidecar:8080
SWARM_DATA_DIR=/var/lib/byebut/swarm
```

**Mercado Pago:**

```
MERCADOPAGO_PUBLIC_KEY=<SET_IN_RAILWAY_SECRETS_PRODUCTION>
MERCADOPAGO_ACCESS_TOKEN=<SET_IN_RAILWAY_SECRETS_PRODUCTION>
VITE_MERCADOPAGO_PUBLIC_KEY=<SET_IN_RAILWAY_SECRETS_PRODUCTION>
MERCADOPAGO_TEST_USER=<SET_IN_RAILWAY_SECRETS>
MERCADOPAGO_TEST_USER_PASSWORD=<SET_IN_RAILWAY_SECRETS>
MERCADOPAGO_APP_ID=<SET_IN_RAILWAY_SECRETS>
MERCADOPAGO_USER_ID=<SET_IN_RAILWAY_SECRETS>
```

**Cloudflare R2:**

```
R2_ACCOUNT_ID=<SET_IN_RAILWAY_SECRETS>
R2_ACCESS_KEY_ID=<SET_IN_RAILWAY_SECRETS>
R2_SECRET_ACCESS_KEY=<SET_IN_RAILWAY_SECRETS>
R2_BUCKET=<SET_IN_RAILWAY_SECRETS>
R2_ENDPOINT=<SET_IN_RAILWAY_SECRETS>
R2_PUBLIC_BASE_URL=<SET_IN_RAILWAY_SECRETS>
CLOUDFLARE_API_TOKEN=<SET_IN_RAILWAY_SECRETS>
```

**SendGrid (CONFIGURAR):**

```
SENDGRID_API_KEY=YOUR_SENDGRID_API_KEY_HERE
SENDGRID_FROM_EMAIL=noreply@byebut.com
SENDGRID_FROM_NAME=ByeBut
```

**Twilio:**

```
TWILIO_ACCOUNT_SID=<SET_IN_RAILWAY_SECRETS>
TWILIO_AUTH_TOKEN=<SET_IN_RAILWAY_SECRETS>
TWILIO_API_KEY=<SET_IN_RAILWAY_SECRETS>
TWILIO_FROM_NUMBER=<SET_IN_RAILWAY_SECRETS>
TWILIO_TEST_PHONE_NUMBER=<SET_IN_RAILWAY_SECRETS>
```

**CORS:**

```
ALLOWED_ORIGINS=https://www.byebut.com,https://byebut.com,https://byebut-remix-production.up.railway.app
```

**Redis (si Railway crea instancia Redis):**

```
REDIS_URL=${{REDIS_URL}}
REDIS_PASSWORD=${{REDIS_PASSWORD}}
```

**Analytics (CONFIGURAR):**

```
POSTHOG_API_KEY=YOUR_POSTHOG_API_KEY_HERE
POSTHOG_HOST=https://app.posthog.com
```

**Monitoring (CONFIGURAR):**

```
SENTRY_DSN=YOUR_SENTRY_DSN_HERE
DD_API_KEY=YOUR_DATADOG_API_KEY_HERE
```

---

## 🔄 **PASO 4: VERIFICAR DEPLOY**

### **4.1 Verificar Servicio Backend**

1. Ir al servicio "backend" (o el nombre que Railway le dio)
2. Click en "Deployments"
3. Verificar que el build sea exitoso
4. Click en el URL generado (ej: `https://byebut-remix-production.up.railway.app`)
5. Test health check: `https://byebut-remix-production.up.railway.app/health`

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
```

### **4.2 Verificar Servicio Rust Sidecar**

1. Ir al servicio "rust-sidecar"
2. Click en "Deployments"
3. Verificar que el build sea exitoso
4. Test endpoint: `https://rust-sidecar-production.railway.app/api/health`

**Respuesta esperada:**

```json
{
  "status": "ok",
  "agents": ["curfew", "co2", "security", "relay"]
}
```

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
curl https://byebut-remix-production.up.railway.app/health

# Test endpoint de autenticación
curl https://byebut-remix-production.up.railway.app/api/me

# Test endpoint de dispositivos
curl https://byebut-remix-production.up.railway.app/api/devices
```

### **6.2 Test Rust Sidecar**

```bash
# Test health check
curl https://rust-sidecar-production.railway.app/api/health

# Test Swarm status
curl https://byebut-remix-production.up.railway.app/api/bridge/swarm/status
```

### **6.3 Test Integración Frontend**

1. Abrir https://www.byebut.com
2. Navegar al dashboard
3. Verificar que cargue datos
4. Verificar que Swarm AI funcione

---

## 📱 **PASO 7: CONFIGURAR VERCEL (FRONTEND)**

### **7.1 Actualizar Variables en Vercel**

1. Ir a https://vercel.com/dashboard
2. Seleccionar proyecto `byebut-remix`
3. Ir a "Settings" → "Environment Variables"
4. Agregar/actualizar:

```
NEXT_PUBLIC_API_URL=https://byebut-remix-production.up.railway.app
```

### **7.2 Deploy Vercel**

```bash
cd "C:\Users\byebu\Desktop\ByeBut Remix"
vercel --prod
```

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
- ✅ URL backend: `https://byebut-remix-production.up.railway.app`
- ✅ URL frontend: `https://www.byebut.com`

**Estado:** Backend migrado de local → nube Railway ✅
