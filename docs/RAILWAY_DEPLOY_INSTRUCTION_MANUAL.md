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
SUPABASE_URL=https://bcnlkieshcjseyyqnrwx.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_amQYTSgUy2v5ANhpGRsoKA_7l0ah-Ds
SUPABASE_SECRET_KEY=sb_secret_JkRuglcip9nxbR78SiOfDw_rkX2BNWH
SUPABASE_JWKS_URL=https://bcnlkieshcjseyyqnrwx.supabase.co/auth/v1/.well-known/jwks.json
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDY4OTA4NSwiZXhwIjoyMTAwMjY1MDg1fQ.SDHo14GRiDBiSqsg_6VuIkccE9nZY2TT4ig3Xc_QF0A
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2ODkwODUsImV4cCI6MjEwMDI2NTA4NX0.i4qrHpZOLailDlOT94dgSSXct2HRQ5JNlqy8Ar-7UKQ
SUPABASE_PROJECT_REF=bcnlkieshcjseyyqnrwx
SUPABASE_DB_PASSWORD=5HmpA2HNxtVQb
SUPABASE_DB_HOST=aws-0-sa-east-1.pooler.supabase.com:5432
DATABASE_URL=postgresql://postgres.bcnlkieshcjseyyqnrwx:5HmpA2HNxtVQb@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require
RUST_SIDECAR_URL=http://rust-sidecar:8080
SWARM_DATA_DIR=/var/lib/byebut/swarm
MERCADOPAGO_PUBLIC_KEY=APP_USR-b3d88898-e44b-43ed-bfe3-3ff327ee46c8
MERCADOPAGO_ACCESS_TOKEN=APP_USR-5967945047782307-060915-7a5c1c35020a7a9508d4bede49b50335-3427916460
VITE_MERCADOPAGO_PUBLIC_KEY=APP_USR-b3d88898-e44b-43ed-bfe3-3ff327ee46c8
MERCADOPAGO_TEST_USER=TESTUSER4986800368371944152
MERCADOPAGO_TEST_USER_PASSWORD=diYBZkvryp
MERCADOPAGO_APP_ID=5967945047782307
MERCADOPAGO_USER_ID=3427916460
R2_ACCOUNT_ID=3855e5c720be5faa832a4e663172a56e
R2_ACCESS_KEY_ID=12dd9295fe6f637d9bb19b9cdeeca51c
R2_SECRET_ACCESS_KEY=600ec662a11fc399853ff3e7613fa1435c82443f2c423d432bbb37d22bc740ad
R2_BUCKET=byebut-com
R2_ENDPOINT=https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com
R2_PUBLIC_BASE_URL=https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com/byebut
CLOUDFLARE_API_TOKEN=cfat_SzDyxTDESUq87HP1ULlYNV7dpAy3hU9GFRokCxFUe33d2dd9
SENDGRID_FROM_EMAIL=noreply@byebut.com
SENDGRID_FROM_NAME=ByeBut
TWILIO_ACCOUNT_SID=AC7a2b8202a4f7c3a4991757f834475819
TWILIO_AUTH_TOKEN=2adf0a565fed7ea0811aa497d73a7b9d
TWILIO_API_KEY=SK2d95260b6b552c54432db0eb96740807
TWILIO_FROM_NUMBER=+17372508034
TWILIO_TEST_PHONE_NUMBER=+59899402936
ALLOWED_ORIGINS=https://www.byebut.com,https://byebut.com,https://byebut-remix-production.up.railway.app
JWT_SECRET=02e3e488efc1d3f264f600206e10c6f07cfe04a91f0e08c12ad1dae2fa4bdc66
SESSION_SECRET=ca74136ae59744779f92f6c31b02a4fabf2c87ef64629f3069da2da241536a1b
ENCRYPTION_KEY=f8a2c3d4e5f6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2
SWARM_ENCRYPTION_KEY=a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4b5c6d7e8f9a0b1c2
```

### **Rust Sidecar Variables:**

```
HOST=0.0.0.0
PORT=8080
RUST_LOG=info
DATABASE_URL=postgresql://postgres.bcnlkieshcjseyyqnrwx:5HmpA2HNxtVQb@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require
JWT_SECRET=b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4b5c6d7e8f9a0b1c2d3e4f5
SWARM_ENCRYPTION_KEY=c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4b5c6d7e8f9a0b1c2d3e4f5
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
