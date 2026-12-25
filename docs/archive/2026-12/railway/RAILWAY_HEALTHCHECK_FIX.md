> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🔧 Railway Health Check Fix - Critical

**Problem:** Railway health check failing because it's checking `/salud` instead of `/health`

---

## 🚨 **IMMEDIATE FIX REQUIRED**

### **STEP 1: Fix Health Check Path in Railway**

1. **Go to Railway Dashboard**
   - Go to your project "BYEBUT"
   - Click on service "byebut-remix"
   - Go to "Settings"

1. **Change Health Check Path**
   - Find "Healthcheck path"
   - **Current value:** `/salud` (incorrect)
   - **Change to:** `/health` (correct)
   - Click "Save"

### **STEP 2: Add Environment Variables (STILL REQUIRED)**

Even after fixing the health check path, you MUST add the 4 critical environment variables:

**Go to Settings → Variables → New Variable:**

1. **SUPABASE_URL** = `[https://bcnlkieshcjseyyqnrwx.supabase.co`](https://bcnlkieshcjseyyqnrwx.supabase.co`)
2. **SUPABASE_SERVICE_ROLE_KEY** = `[REDACTED_JWT_CREDENTIAL]`
3. **DATABASE_URL** = `postgresql://postgres.bcnlkieshcjseyyqnrwx:<DB_PASSWORD>@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require`
4. **JWT_SECRET** = `<JWT_SECRET>`

### **STEP 3: Redeploy**

1. After fixing health check path and adding variables
2. Click "Redeploy"
3. Wait for deployment to complete

---

## 🎯 **WHY BOTH FIXES ARE REQUIRED**

**Health Check Path:**

- Railway is checking `/salud` (Spanish)
- Your endpoint is `/health` (English)
- This causes immediate health check failure

**Environment Variables:**

- Without Supabase variables, service won't start
- Container will keep restarting
- Health check will fail even with correct path

---

## 📋 **VERIFICATION**

After both fixes:

1. Health check should use `/health` path
2. Service should start with Supabase connection
3. Health check should return 200 status
4. Service should show as "Running"

---

## 🔧 **CURRENT ISSUES**

1. ❌ Health check path: `/salud` → should be `/health`
2. ❌ Environment variables: Not configured → service won't start
3. ❌ Service: Restarting loop due to both issues

---

**🔧 FIX BOTH ISSUES NOW: Health check path + Environment variables in Railway dashboard.**
