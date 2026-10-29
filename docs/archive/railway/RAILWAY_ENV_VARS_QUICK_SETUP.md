# 🔧 Railway Environment Variables Quick Setup

**CRITICAL:** Railway deployment is failing because environment variables are not being injected. Configure them manually in Railway dashboard.

---

## 🚨 **IMMEDIATE ACTION REQUIRED**

### **STEP 1: Go to Railway Service Settings**

1. Go to your Railway project
2. Click on the backend service
3. Go to "Settings" → "Variables"

### **STEP 2: Add All Environment Variables**

**Copy and paste these variables one by one:**

**Core Configuration:**

```
PORT=3002
NODE_ENV=production
FRONTEND_URL=https://www.byebut.com
VITE_API_URL=https://byebut-backend-production.railway.app
VITE_LANDING_URL=https://byebut.com
```

**Supabase (CRITICAL - REQUIRED):**

```
SUPABASE_URL=https://bcnlkieshcjseyyqnrwx.supabase.co
SUPABASE_PUBLISHABLE_KEY=<SET_IN_RAILWAY_SECRETS>
SUPABASE_SECRET_KEY=<SET_IN_RAILWAY_SECRETS>
SUPABASE_JWKS_URL=<SET_IN_RAILWAY_SECRETS>
SUPABASE_SERVICE_ROLE_KEY=<SET_IN_RAILWAY_SECRETS_CRITICAL>
SUPABASE_ANON_KEY=<SET_IN_RAILWAY_SECRETS>
SUPABASE_PROJECT_REF=<SET_IN_RAILWAY_SECRETS>
SUPABASE_DB_PASSWORD=<SET_IN_RAILWAY_SECRETS>
SUPABASE_DB_HOST=<SET_IN_RAILWAY_SECRETS>
DATABASE_URL=<SET_IN_RAILWAY_SECRETS_POSTGRESQL_URL>
```

**Security:**

```
JWT_SECRET=<SET_IN_RAILWAY_SECRETS_32_CHARS_MIN>
SESSION_SECRET=<SET_IN_RAILWAY_SECRETS_32_CHARS_MIN>
ENCRYPTION_KEY=f8a2c3d4e5f6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2
SWARM_ENCRYPTION_KEY=a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4b5c6d7e8f9a0b1c2
```

**Rust Sidecar Communication:**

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
R2_ACCOUNT_ID=3855e5c720be5faa832a4e663172a56e
R2_ACCESS_KEY_ID=[REDACTED_R2_ACCESS_KEY_ID]
R2_SECRET_ACCESS_KEY=[REDACTED_R2_SECRET_ACCESS_KEY]
R2_BUCKET=byebut-com
R2_ENDPOINT=https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com
R2_PUBLIC_BASE_URL=https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com/byebut
CLOUDFLARE_API_TOKEN=[REDACTED_CLOUDFLARE_API_TOKEN]
```

**SendGrid:**

```
SENDGRID_FROM_EMAIL=noreply@byebut.com
SENDGRID_FROM_NAME=ByeBut
```

**Twilio:**

```
TWILIO_ACCOUNT_SID=[REDACTED_TWILIO_ACCOUNT_SID]
TWILIO_AUTH_TOKEN=[REDACTED_TWILIO_AUTH_TOKEN]
TWILIO_API_KEY=[REDACTED_TWILIO_API_KEY_SID]
TWILIO_FROM_NUMBER=+17372508034
TWILIO_TEST_PHONE_NUMBER=+59899402936
```

**CORS:**

```
ALLOWED_ORIGINS=https://www.byebut.com,https://byebut.com,https://byebut-backend-production.railway.app
```

### **STEP 3: Redeploy Service**

1. After adding all variables, click "Redeploy"
2. Wait for deployment to complete
3. Check logs to verify no Supabase errors

---

## 🎯 **QUICK TEST**

After redeploy, test the health check:

```bash
curl https://[YOUR_RAILWAY_URL]/health
```

Should return:

```json
{
  "status": "healthy",
  "services": {
    "database": { "status": "healthy" }
  }
}
```

---

## ⚠️ **MOST CRITICAL VARIABLES**

If you're in a hurry, at minimum configure these:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY`
- `DATABASE_URL`
- `JWT_SECRET`

These are required for the service to start.

---

**🔧 Configure these variables NOW in Railway dashboard to fix the deployment.**
