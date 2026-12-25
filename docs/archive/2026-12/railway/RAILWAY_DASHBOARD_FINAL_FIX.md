> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🔧 Railway Dashboard Final Fix - Instructions

**Status:** Supabase variables are correctly configured
**Issue:** Health check path is `/salud` instead of `/health`
**Solution:** Manual fix in Railway dashboard

---

## 🎯 **PROBLEM ANALYSIS**

✅ **What's Working:**

- Build: ✅ Successful
- Supabase Variables: ✅ Correctly configured (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL)
- Railway CLI: ✅ Connected to project

❌ **What's Failing:**

- Health Check Path: ❌ `/salud` (incorrect) instead of `/health` (correct)
- Service: ❌ Not starting due to health check failure

---

## 🔧 **IMMEDIATE FIX REQUIRED**

### **STEP 1: Fix Health Check Path in Railway Dashboard**

1. **Go to Railway Dashboard**
   - [https://railway.app](https://railway.app)
   - Login with your account
   - Go to project "BYEBUT"
   - Click on service "byebut-remix"

1. **Go to Settings**
   - Click "Settings" tab
   - Find "Healthcheck" section

1. **Change Health Check Path**
   - **Current:** `/salud` (wrong)
   - **Change to:** `/health` (correct)
   - Click "Save"

### **STEP 2: Verify Environment Variables**

**Check that these variables are set correctly:**

- ✅ `SUPABASE_URL` = `[https://bcnlkieshcjseyyqnrwx.supabase.co`](https://bcnlkieshcjseyyqnrwx.supabase.co`)
- ✅ `SUPABASE_SERVICE_ROLE_KEY` = `[REDACTED_JWT_CREDENTIAL]`
- ✅ `DATABASE_URL` = `postgresql://postgres.bcnlkieshcjseyyqnrwx:5HmpA2HNxtVQb@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require`
- ✅ `JWT_SECRET` = `02e3e488efc1d3f264f600206e10c6f07cfe04a91f0e08c12ad1dae2fa4bdc66`

### **STEP 3: Add Missing Variables (if needed)**

**In Settings → Variables → New Variable:**

- `NODE_ENV` = `production`
- `PORT` = `3002`
- `FRONTEND_URL` = `[https://www.byebut.com`](https://www.byebut.com`)
- `VITE_API_URL` = `[https://byebut-remix-production.up.railway.app`](https://byebut-remix-production.up.railway.app`)

### **STEP 4: Redeploy Service**

1. After fixing health check path
2. Click "Redeploy"
3. Wait for deployment to complete
4. Check that health check passes

---

## 🧪 **TEST DEPLOYMENT**

**Your Railway URL:** `[https://byebut-remix-production.up.railway.app`](https://byebut-remix-production.up.railway.app`)

**Test Health Check:**

````bash
curl [https://byebut-remix-production.up.railway.app/health](https://byebut-remix-production.up.railway.app/health)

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

## 📋 **CHECKLIST**

- [ ] Health check path changed from `/salud` to `/health`
- [ ] Environment variables verified (Supabase, JWT_SECRET)
- [ ] Additional variables configured (NODE_ENV, PORT, etc.)
- [ ] Service redeployed
- [ ] Health check passes
- [ ] Service shows as "Running"

---

## 🎯 **EXPECTED RESULT**

After fixing the health check path:

- ✅ Health check will use `/health` endpoint
- ✅ Supabase connection will work (variables already configured)
- ✅ Service will start successfully
- ✅ Health check will return 200 status
- ✅ Service will show as "Running" instead of restarting

---

**🔧 FIX THE HEALTH CHECK PATH IN RAILWAY DASHBOARD NOW: Change `/salud` to `/health` in Settings → Healthcheck section.**
````
