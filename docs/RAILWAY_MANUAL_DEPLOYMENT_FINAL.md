# 🚀 Railway Manual Deployment - Complete Guide

**Date:** 12 Agosto 2026
**Status:** RECOMMENDED APPROACH - Railway CLI issues in GitHub Actions
**Time Estimate:** 15-20 minutes

---

## 🎯 **OVERVIEW**

Due to Railway CLI authentication issues in GitHub Actions, we'll use the **Railway Dashboard Manual Deployment** approach. This is more reliable and gives you full control over the deployment process.

---

## 📋 **PRE-REQUISITES**

- ✅ Railway account ([https://railway.app](https://railway.app))
- ✅ GitHub repository connected
- ✅ Railway project created
- ✅ Environment variables configured

---

## 🚀 **STEP-BY-STEP MANUAL DEPLOYMENT**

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

1. **Configure Environment Variables**
   - Go to "Settings" → "Variables"
   - Add all variables from our `.env.railway.production` file:

**Core Configuration:**

```NODE_ENV=production
PORT=3002
FRONTEND_URL=[https://www.byebut.com](https://www.byebut.com)
VITE_API_URL=[https://byebut-remix-production.up.railway.app](https://byebut-remix-production.up.railway.app)
VITE_LANDING_URL=[https://byebut.com](https://byebut.com)

```text
**Supabase Configuration:**

```SUPABASE_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co](https://bcnlkieshcjseyyqnrwx.supabase.co)
SUPABASE_PUBLISHABLE_KEY=sb_publishable_amQYTSgUy2v5ANhpGRsoKA_7l0ah-Ds
SUPABASE_SECRET_KEY=sb_secret_JkRuglcip9nxbR78SiOfDw_rkX2BNWH
SUPABASE_JWKS_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co/auth/v1/.well-known/jwks.json](https://bcnlkieshcjseyyqnrwx.supabase.co/auth/v1/.well-known/jwks.json)
SUPABASE_SERVICE_ROLE_KEY=[REDACTED_JWT_CREDENTIAL]
SUPABASE_ANON_KEY=[REDACTED_JWT_CREDENTIAL]
SUPABASE_PROJECT_REF=bcnlkieshcjseyyqnrwx
SUPABASE_DB_PASSWORD=5HmpA2HNxtVQb
SUPABASE_DB_HOST=aws-0-sa-east-1.pooler.supabase.com:5432
DATABASE_URL=postgresql://postgres.bcnlkieshcjseyyqnrwx:5HmpA2HNxtVQb@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require

```text
**Security Secrets:**

```JWT_SECRET=02e3e488efc1d3f264f600206e10c6f07cfe04a91f0e08c12ad1dae2fa4bdc66
SESSION_SECRET=ca74136ae59744779f92f6c31b02a4fabf2c87ef64629f3069da2da241536a1b
ENCRYPTION_KEY=f8a2c3d4e5f6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2
SWARM_ENCRYPTION_KEY=a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4b5c6d7e8f9a0b1c2

```text
**Rust Sidecar Communication:**

```RUST_SIDECAR_URL=[http://rust-sidecar:8080](http://rust-sidecar:8080)
SWARM_DATA_DIR=/var/lib/byebut/swarm

```text
**Mercado Pago:**

```MERCADOPAGO_PUBLIC_KEY=APP_USR-b3d88898-e44b-43ed-bfe3-3ff327ee46c8
MERCADOPAGO_ACCESS_TOKEN=APP_USR-5967945047782307-060915-7a5c1c35020a7a9508d4bede49b50335-3427916460
VITE_MERCADOPAGO_PUBLIC_KEY=APP_USR-b3d88898-e44b-43ed-bfe3-3ff327ee46c8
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
1. **Configure Health Check**
   - **Healthcheck path:** `/health`
   - **Healthcheck timeout:** 300s
   - **Restart policy:** On failure
   - **Max retries:** 10

### **STEP 3: DEPLOY BACKEND**

1. **Click "Deploy"**
2. **Monitor Build Logs**
   - Watch the build process
   - Verify that dependencies install correctly
   - Check for any build errors

1. **Wait for Deployment**
   - Build typically takes 2-5 minutes
   - Service should show as "Running" when complete

### **STEP 4: CONFIGURE RUST SIDECAR SERVICE**

1. **Add New Service**
   - Click "New Service"
   - Select "Deploy from GitHub repo"
   - Select `byebut-remix` again
   - Configure as Rust service

1. **Configure Rust Build Settings**
   - **Builder:** Dockerfile
   - **Dockerfile path:** `Dockerfile.rust`
   - **Port:** 8080

1. **Configure Rust Environment Variables**
   - Go to "Settings" → "Variables"
   - Add Rust-specific variables:

```HOST=0.0.0.0
PORT=8080
RUST_LOG=info
DATABASE_URL=postgresql://postgres.bcnlkieshcjseyyqnrwx:5HmpA2HNxtVQb@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require
JWT_SECRET=b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4b5c6d7e8f9a0b1c2d3e4f5
SWARM_ENCRYPTION_KEY=c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4b5c6d7e8f9a0b1c2d3e4f5

```text
1. **Configure Health Check**
   - **Healthcheck path:** `/api/health`
   - **Healthcheck timeout:** 300s

### **STEP 5: DEPLOY RUST SIDECAR**

1. **Click "Deploy"**
2. **Monitor Build Logs**
   - Rust build takes longer (5-10 minutes)
   - Verify compilation succeeds

1. **Wait for Deployment**
   - Service should show as "Running"

### **STEP 6: TEST DEPLOYMENTS**

1. **Get Service URLs**
   - Backend URL: Click on backend service → "Networking" → Copy domain
   - Rust URL: Click on rust service → "Networking" → Copy domain

1. **Test Backend Health**

   ```bash
   curl [https://[BACKEND_URL]/health](https://[BACKEND_URL]/health)
   ```

   Expected response:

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

1. **Test Rust Sidecar**
   ```bash
   curl [https://[RUST_URL]/api/health](https://[RUST_URL]/api/health)
   ```   Expected response:
   ```json
   {
     "status": "ok",
     "agents": ["curfew", "co2", "security", "relay"]
   }
   ```

### **STEP 7: UPDATE VERCEL FRONTEND**

1. **Go to Vercel Dashboard**
   - Visit: [https://vercel.com/dashboard](https://vercel.com/dashboard)
   - Select `byebut-remix` project

1. **Update Environment Variables**
   - Go to "Settings" → "Environment Variables"
   - Find: `NEXT_PUBLIC_API_URL`
   - Update to: `[https://[BACKEND_URL]`](https://[BACKEND_URL]`)
   - Click "Save"

1. **Deploy Vercel**
   - Click "Deploy" → "Production"
   - Wait for deployment to complete

### **STEP 8: FINAL INTEGRATION TEST**

1. **Open Frontend**
   - Visit: [https://www.byebut.com](https://www.byebut.com)
   - Navigate to dashboard

1. **Test Functionality**
   - Verify data loads from backend
   - Test Swarm AI integration
   - Check device management
   - Test gamification features

---

## ✅ **DEPLOYMENT SUCCESS CHECKLIST**

- [ ] Railway project created from GitHub repo
- [ ] Backend service configured with Dockerfile
- [ ] All environment variables configured
- [ ] Backend deployed successfully
- [ ] Backend health check passing
- [ ] Rust sidecar service configured
- [ ] Rust environment variables configured
- [ ] Rust sidecar deployed successfully
- [ ] Rust health check passing
- [ ] Vercel frontend updated with new backend URL
- [ ] Vercel deployed successfully
- [ ] Integration testing completed
- [ ] All features working correctly

---

## 🎯 **EXPECTED RESULT**

**Services Running:**

- Backend: `[https://byebut-remix-production.up.railway.app`](https://byebut-remix-production.up.railway.app`)
- Rust Sidecar: `[https://rust-sidecar-production.railway.app`](https://rust-sidecar-production.railway.app`)
- Frontend: `[https://www.byebut.com`](https://www.byebut.com`)

**Health Endpoints:**

- Backend: `[https://byebut-remix-production.up.railway.app/health`](https://byebut-remix-production.up.railway.app/health`)
- Rust: `[https://rust-sidecar-production.railway.app/api/health`](https://rust-sidecar-production.railway.app/api/health`)

---

## 🚨 **TROUBLESHOOTING**

### **Build Fails**

- Check build logs for specific errors
- Verify Dockerfile configuration
- Check environment variables

### **Health Check Fails**

- Verify Supabase connection
- Check database credentials
- Verify service is running

### **Rust Build Fails**

- Check Rust dependencies in Cargo.toml
- Verify Alpine build dependencies
- Check database connection

### **Integration Issues**

- Verify CORS configuration
- Check API URLs
- Test individual services

---

## 📞 **SUPPORT**

**Railway Documentation:** [https://docs.railway.app](https://docs.railway.app)
**Railway Dashboard:** [https://railway.app](https://railway.app)
**Project Repository:** [https://github.com/ByeBut/byebut-remix](https://github.com/ByeBut/byebut-remix)

---

**🎯 Manual Railway deployment is the most reliable approach given the current Railway CLI authentication issues in GitHub Actions.**
