# 🚀 INSTRUCCIONES MANUALES PARA RAILWAY DEPLOYMENT

**Debido a limitaciones del Railway CLI con tokens, procederemos con el deployment manual desde el dashboard.**

---

## 📋 **PASO 1: LOGIN EN RAILWAY DASHBOARD**

1. Abrir https://railway.app
2. Click "Sign In" (o usar cuenta ya existente)
3. Usar el código: `RQRP-VRDV` si aparece
4. O iniciar sesión directamente

---

## 📦 **PASO 2: CREAR NUEVO PROYECTO**

1. Click "New Project" → "Deploy from GitHub repo"
2. Search: `byebut-remix`
3. Click "Import"

---

## 🔧 **PASO 3: CONFIGURAR SERVICIOS**

Railway detectará automáticamente:

### **Servicio 1: Backend Node.js**

- **Build Command:** `npm install`
- **Start Command:** `node --import tsx server/index.ts`
- **Port:** 3002

### **Servicio 2: Rust Sidecar**

- **Build Command:** `cd rust-sidecar && cargo build --release`
- **Start Command:** `cd rust-sidecar && cargo run --release`
- **Port:** 8080

---

## 🔐 **PASO 4: CONFIGURAR VARIABLES DE ENTORNO**

Ir a "Settings" → "Variables" para cada servicio:

### **Backend Variables:**

```
NODE_ENV=production
PORT=3002
FRONTEND_URL=https://www.byebut.com
VITE_API_URL=https://byebut-remix-production.up.railway.app
VITE_LANDING_URL=https://byebut.com
SUPABASE_URL=<SET_IN_RAILWAY_SECRETS>
SUPABASE_PUBLISHABLE_KEY=<SET_IN_RAILWAY_SECRETS>
SUPABASE_SECRET_KEY=<SET_IN_RAILWAY_SECRETS>
SUPABASE_JWKS_URL=<SET_IN_RAILWAY_SECRETS>
SUPABASE_SERVICE_ROLE_KEY=<SET_IN_RAILWAY_SECRETS_CRITICAL>
SUPABASE_ANON_KEY=<SET_IN_RAILWAY_SECRETS>
SUPABASE_PROJECT_REF=<SET_IN_RAILWAY_SECRETS>
SUPABASE_DB_PASSWORD=<SET_IN_RAILWAY_SECRETS>
SUPABASE_DB_HOST=<SET_IN_RAILWAY_SECRETS>
DATABASE_URL=<SET_IN_RAILWAY_SECRETS_POSTGRESQL_URL>
RUST_SIDECAR_URL=http://rust-sidecar:8080
SWARM_DATA_DIR=/var/lib/byebut/swarm
MERCADOPAGO_PUBLIC_KEY=<SET_IN_RAILWAY_SECRETS_PRODUCTION>
MERCADOPAGO_ACCESS_TOKEN=<SET_IN_RAILWAY_SECRETS_PRODUCTION>
VITE_MERCADOPAGO_PUBLIC_KEY=<SET_IN_RAILWAY_SECRETS_PRODUCTION>
MERCADOPAGO_TEST_USER=<SET_IN_RAILWAY_SECRETS>
MERCADOPAGO_TEST_USER_PASSWORD=<SET_IN_RAILWAY_SECRETS>
MERCADOPAGO_APP_ID=<SET_IN_RAILWAY_SECRETS>
MERCADOPAGO_USER_ID=<SET_IN_RAILWAY_SECRETS>
R2_ACCOUNT_ID=<SET_IN_RAILWAY_SECRETS>
R2_ACCESS_KEY_ID=<SET_IN_RAILWAY_SECRETS>
R2_SECRET_ACCESS_KEY=<SET_IN_RAILWAY_SECRETS>
R2_BUCKET=<SET_IN_RAILWAY_SECRETS>
R2_ENDPOINT=<SET_IN_RAILWAY_SECRETS>
R2_PUBLIC_BASE_URL=<SET_IN_RAILWAY_SECRETS>
CLOUDFLARE_API_TOKEN=<SET_IN_RAILWAY_SECRETS>
SENDGRID_FROM_EMAIL=noreply@byebut.com
SENDGRID_FROM_NAME=ByeBut
TWILIO_ACCOUNT_SID=<SET_IN_RAILWAY_SECRETS>
TWILIO_AUTH_TOKEN=<SET_IN_RAILWAY_SECRETS>
TWILIO_API_KEY=<SET_IN_RAILWAY_SECRETS>
TWILIO_FROM_NUMBER=<SET_IN_RAILWAY_SECRETS>
TWILIO_TEST_PHONE_NUMBER=<SET_IN_RAILWAY_SECRETS>
ALLOWED_ORIGINS=https://www.byebut.com,https://byebut.com,https://byebut-remix-production.up.railway.app
JWT_SECRET=<SET_IN_RAILWAY_SECRETS_32_CHARS_MIN>
SESSION_SECRET=<SET_IN_RAILWAY_SECRETS_32_CHARS_MIN>
ENCRYPTION_KEY=<SET_IN_RAILWAY_SECRETS_32_CHARS_MIN>
SWARM_ENCRYPTION_KEY=<SET_IN_RAILWAY_SECRETS_32_CHARS_MIN>
```

### **Rust Sidecar Variables:**

```
HOST=0.0.0.0
PORT=8080
RUST_LOG=info
DATABASE_URL=<SET_IN_RAILWAY_SECRETS_POSTGRESQL_URL>
JWT_SECRET=<SET_IN_RAILWAY_SECRETS_32_CHARS_MIN>
SWARM_ENCRYPTION_KEY=<SET_IN_RAILWAY_SECRETS_32_CHARS_MIN>
```

---

## 🚀 **PASO 5: DEPLOY**

1. Click "Deploy" en Railway dashboard
2. Esperar a que termine el build
3. Verificar que ambos servicios corran

---

## 🧪 **PASO 6: TESTING**

### **Test Backend:**

```bash
curl https://[RUST_BACKEND_URL]/health
```

### **Test Rust Sidecar:**

```bash
curl https://[RUST_SIDECAR_URL]/api/health
```

---

## 🌐 **PASO 7: ACTUALIZAR VERCEL**

1. Ir a Vercel dashboard
2. Variables de entorno
3. Actualizar: `NEXT_PUBLIC_API_URL=https://[RUST_BACKEND_URL]`
4. Deploy Vercel

---

## ⚠️ **NOTA IMPORTANTE**

Debido a que Railway CLI no soporta login directo con token en Windows, el deployment se debe hacer manualmente desde el dashboard. Los scripts automatizados que creé estarán disponibles para cuando el Railway CLI sea más compatible con Windows.
