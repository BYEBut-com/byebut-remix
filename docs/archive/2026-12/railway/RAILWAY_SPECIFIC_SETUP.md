> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🔧 Railway Specific Setup - Your Project

**Your Railway Project Details:**

- **Project Name:** BYEBUT
- **Project ID:** de077c0f-c023-46d8-85c0-53dc5d2e9eed
- **Backend Service Name:** backend
- **Service ID:** ef604c0d-19ec-4a86-adc9-8663b3012c7a
- **Environment:** production
- **Private Domain:** byebut-remix.railway.internal

---

## 🎯 **IMMEDIATE ACTION - CONFIGURE ENVIRONMENT VARIABLES**

### **STEP 1: Go to Service Variables**

1. Click on the service "byebut-remix"
2. Go to "Settings" → "Variables"
3. Click "New Variable"

### **STEP 2: Add CRITICAL Variables (Minimum Required)**

**Add these 4 variables first:**

**Variable 1:**

- **Name:** `SUPABASE_URL`
- **Value:** `[https://bcnlkieshcjseyyqnrwx.supabase.co`](https://bcnlkieshcjseyyqnrwx.supabase.co`)

**Variable 2:**

- **Name:** `SUPABASE_SERVICE_ROLE_KEY`
- **Value:** `[REDACTED_JWT_CREDENTIAL]`

**Variable 3:**

- **Name:** `DATABASE_URL`
- **Value:** `postgresql://postgres.bcnlkieshcjseyyqnrwx:<DB_PASSWORD>@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require`

**Variable 4:**

- **Name:** `JWT_SECRET`
- **Value:** `<JWT_SECRET>`

### **STEP 3: Add Additional Variables (For Full Functionality)**

**Core Configuration:**

````PORT=3002
NODE_ENV=production
FRONTEND_URL=[https://www.byebut.com](https://www.byebut.com)
VITE_API_URL=[https://byebut-remix-production.up.railway.app](https://byebut-remix-production.up.railway.app)
VITE_LANDING_URL=[https://byebut.com](https://byebut.com)

```text
**Additional Supabase:**

```SUPABASE_PUBLISHABLE_KEY=sb_publishable_amQYTSgUy2v5ANhpGRsoKA_7l0ah-Ds
SUPABASE_SECRET_KEY=<SUPABASE_SECRET_KEY>
SUPABASE_JWKS_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co/auth/v1/.well-known/jwks.json](https://bcnlkieshcjseyyqnrwx.supabase.co/auth/v1/.well-known/jwks.json)
SUPABASE_ANON_KEY=[REDACTED_JWT_CREDENTIAL]
SUPABASE_PROJECT_REF=bcnlkieshcjseyyqnrwx
SUPABASE_DB_PASSWORD=<DB_PASSWORD>
SUPABASE_DB_HOST=aws-0-sa-east-1.pooler.supabase.com:5432

```text
**Security:**

```SESSION_SECRET=<SESSION_SECRET>
ENCRYPTION_KEY=<ENCRYPTION_KEY>
SWARM_ENCRYPTION_KEY=<SWARM_ENCRYPTION_KEY>

```text
**Rust Sidecar:**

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
**SendGrid:**

```SENDGRID_FROM_EMAIL=noreply@byebut.com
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
### **STEP 4: Redeploy Service**

1. After adding all variables, click "Redeploy"
2. Wait for deployment to complete
3. Check that logs show no Supabase errors

---

## 🧪 **TEST YOUR DEPLOYMENT**

**Backend URL:** `[https://byebut-remix-production.up.railway.app`](https://byebut-remix-production.up.railway.app`)

**Important:** `/api/health/redis` lives on the backend service. Do not test it against the `rust-sidecar` service, which only exposes Rust-sidecar health endpoints.

**Test Health Check:**

```bash
curl [https://byebut-remix-production.up.railway.app/health](https://byebut-remix-production.up.railway.app/health)
curl [https://byebut-remix-production.up.railway.app/api/health/redis](https://byebut-remix-production.up.railway.app/api/health/redis)

```text
**Expected Response:**

```json
{
  "status": "healthy",
  "services": {
    "database": { "status": "healthy" },
    "storage": { "status": "healthy" }
  }
}

```text
---

## 🎯 **NEXT STEPS AFTER SUCCESSFUL DEPLOYMENT**

### **1. Add Rust Sidecar Service**

1. Click "New Service" in Railway
2. Select "Deploy from GitHub repo"
3. Select `byebut-remix` again
4. Configure as Rust service with `Dockerfile.rust`
5. Add Rust-specific environment variables

### **2. Update Vercel Frontend**

1. Go to Vercel dashboard
2. Update `NEXT_PUBLIC_API_URL` to: `[https://byebut-remix-production.up.railway.app`](https://byebut-remix-production.up.railway.app`)
3. Deploy Vercel

### **3. Test Integration**

1. Open [https://www.byebut.com](https://www.byebut.com)
2. Navigate to dashboard
3. Verify backend integration

---

## 📋 **CHECKLIST**

- [ ] 4 critical variables configured (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL, JWT_SECRET)
- [ ] Additional variables configured for full functionality
- [ ] Service redeployed
- [ ] Health check passing
- [ ] No Supabase errors in logs
- [ ] Backend responding correctly

---

**🔧 Configure these variables NOW in your Railway service to fix the deployment.**
````
