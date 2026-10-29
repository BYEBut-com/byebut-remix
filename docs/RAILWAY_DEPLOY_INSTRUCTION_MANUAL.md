# 🚀 INSTRUCCIONES MANUALES PARA RAILWAY DEPLOYMENT

**Debido a limitaciones del Railway CLI con tokens, procederemos con el deployment manual desde el dashboard.**

---

## 📋 **PASO 1: LOGIN EN RAILWAY DASHBOARD**

1. Abrir [https://railway.app](https://railway.app)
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

````NODE_ENV=production
PORT=3002
FRONTEND_URL=[https://www.byebut.com](https://www.byebut.com)
VITE_API_URL=[https://byebut-remix-production.up.railway.app](https://byebut-remix-production.up.railway.app)
VITE_LANDING_URL=[https://byebut.com](https://byebut.com)
SUPABASE_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co](https://bcnlkieshcjseyyqnrwx.supabase.co)
SUPABASE_PUBLISHABLE_KEY=sb_publishable_amQYTSgUy2v5ANhpGRsoKA_7l0ah-Ds
SUPABASE_SECRET_KEY=sb_secret_JkRuglcip9nxbR78SiOfDw_rkX2BNWH
SUPABASE_JWKS_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co/auth/v1/.well-known/jwks.json](https://bcnlkieshcjseyyqnrwx.supabase.co/auth/v1/.well-known/jwks.json)
SUPABASE_SERVICE_ROLE_KEY=[REDACTED_JWT_CREDENTIAL]
SUPABASE_ANON_KEY=[REDACTED_JWT_CREDENTIAL]
SUPABASE_PROJECT_REF=bcnlkieshcjseyyqnrwx
SUPABASE_DB_PASSWORD=5HmpA2HNxtVQb
SUPABASE_DB_HOST=aws-0-sa-east-1.pooler.supabase.com:5432
DATABASE_URL=postgresql://postgres.bcnlkieshcjseyyqnrwx:5HmpA2HNxtVQb@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require
RUST_SIDECAR_URL=[http://rust-sidecar:8080](http://rust-sidecar:8080)
SWARM_DATA_DIR=/var/lib/byebut/swarm
MERCADOPAGO_PUBLIC_KEY=APP_USR-b3d88898-e44b-43ed-bfe3-3ff327ee46c8
MERCADOPAGO_ACCESS_TOKEN=APP_USR-5967945047782307-060915-7a5c1c35020a7a9508d4bede49b50335-3427916460
VITE_MERCADOPAGO_PUBLIC_KEY=APP_USR-b3d88898-e44b-43ed-bfe3-3ff327ee46c8
MERCADOPAGO_TEST_USER=TESTUSER4986800368371944152
MERCADOPAGO_TEST_USER_PASSWORD=diYBZkvryp
MERCADOPAGO_APP_ID=5967945047782307
MERCADOPAGO_USER_ID=3427916460
R2_ACCOUNT_ID=3855e5c720be5faa832a4e663172a56e
R2_ACCESS_KEY_ID=[REDACTED_R2_ACCESS_KEY_ID]
R2_SECRET_ACCESS_KEY=[REDACTED_R2_SECRET_ACCESS_KEY]
R2_BUCKET=byebut-com
R2_ENDPOINT=[https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com](https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com)
R2_PUBLIC_BASE_URL=[https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com/byebut](https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com/byebut)
CLOUDFLARE_API_TOKEN=[REDACTED_CLOUDFLARE_API_TOKEN]
SENDGRID_FROM_EMAIL=noreply@byebut.com
SENDGRID_FROM_NAME=ByeBut
TWILIO_ACCOUNT_SID=[REDACTED_TWILIO_ACCOUNT_SID]
TWILIO_AUTH_TOKEN=[REDACTED_TWILIO_AUTH_TOKEN]
TWILIO_API_KEY=[REDACTED_TWILIO_API_KEY_SID]
TWILIO_FROM_NUMBER=+17372508034
TWILIO_TEST_PHONE_NUMBER=+59899402936
ALLOWED_ORIGINS=[https://www.byebut.com,https://byebut.com,https://byebut-remix-production.up.railway.app](https://www.byebut.com,https://byebut.com,https://byebut-remix-production.up.railway.app)
JWT_SECRET=02e3e488efc1d3f264f600206e10c6f07cfe04a91f0e08c12ad1dae2fa4bdc66
SESSION_SECRET=ca74136ae59744779f92f6c31b02a4fabf2c87ef64629f3069da2da241536a1b
ENCRYPTION_KEY=f8a2c3d4e5f6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2
SWARM_ENCRYPTION_KEY=a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4b5c6d7e8f9a0b1c2

```text
### **Rust Sidecar Variables:**

```HOST=0.0.0.0
PORT=8080
RUST_LOG=info
DATABASE_URL=postgresql://postgres.bcnlkieshcjseyyqnrwx:5HmpA2HNxtVQb@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require
JWT_SECRET=b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4b5c6d7e8f9a0b1c2d3e4f5
SWARM_ENCRYPTION_KEY=c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4b5c6d7e8f9a0b1c2d3e4f5

```text
---

## 🚀 **PASO 5: DEPLOY**

1. Click "Deploy" en Railway dashboard
2. Esperar a que termine el build
3. Verificar que ambos servicios corran

---

## 🧪 **PASO 6: TESTING**

### **Test Backend:**

```bash
curl [https://[RUST_BACKEND_URL]/health](https://[RUST_BACKEND_URL]/health)

```text
### **Test Rust Sidecar:**

```bash
curl [https://[RUST_SIDECAR_URL]/api/health](https://[RUST_SIDECAR_URL]/api/health)

```text
---

## 🌐 **PASO 7: ACTUALIZAR VERCEL**

1. Ir a Vercel dashboard
2. Variables de entorno
3. Actualizar: `NEXT_PUBLIC_API_URL=[https://[RUST_BACKEND_URL]`](https://[RUST_BACKEND_URL]`)
4. Deploy Vercel

---

## ⚠️ **NOTA IMPORTANTE**

Debido a que Railway CLI no soporta login directo con token en Windows, el deployment se debe hacer manualmente desde el dashboard. Los scripts automatizados que creé estarán disponibles para cuando el Railway CLI sea más compatible con Windows.
````
