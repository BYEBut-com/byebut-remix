# 🚂 Railway Credentials Verification (Task T1.1)

**Date**: 2026-08-28  
**Task**: T1.1 — Confirm Railway Prod Credentials  
**Status**: ✅ **READY FOR MANUAL VERIFICATION**  
**Time**: 20-30 minutes

---

## 📋 Quick Start

### Step 1: Open Railway Dashboard

```
URL: https://railway.app/project/de077c0f-c023-46d8-85c0-53dc5d2e9eed
Project: BYEBUT
Service: byebut-remix
Tab: Variables
```

### Step 2: Verify 9 Required Credentials

Use the **Verification Checklist** section below.

### Step 3: If Issues Found

- Click secret name to edit
- Update value
- Save changes
- Railway auto-redeploys (2-3 min)

---

## ✅ Verification Checklist

### 1️⃣ SUPABASE_URL

- **Expected**: Full HTTPS URL to Supabase project
- **Format**: `https://xxxxxxxxxxxxx.supabase.co`
- **Length**: 40-60 characters
- **Example**: `https://qwerty12345.supabase.co`

**Verification**:

```
[ ] Variable exists in Railway Variables tab
[ ] Value starts with "https://"
[ ] Contains ".supabase.co"
[ ] Not empty or placeholder
```

---

### 2️⃣ SUPABASE_SERVICE_ROLE_KEY

- **Expected**: Base64-encoded service role key
- **Source**: Supabase Project Settings → API
- **Length**: >= 64 characters (typically 96+)
- **Format**: Mix of letters, numbers, underscores

**Verification**:

```
[ ] Variable exists
[ ] Length >= 64 characters
[ ] Not a placeholder or example value
[ ] Different from SUPABASE_ANON_KEY
```

---

### 3️⃣ SUPABASE_ANON_KEY

- **Expected**: Base64-encoded anon/publishable key
- **Source**: Supabase Project Settings → API
- **Length**: >= 64 characters (typically 80+)
- **Format**: Mix of letters, numbers, underscores

**Verification**:

```
[ ] Variable exists
[ ] Length >= 64 characters
[ ] Not same as SUPABASE_SERVICE_ROLE_KEY
[ ] Not empty
```

---

### 4️⃣ DEVICE_JWT_SECRET

- **Expected**: Random hex or base64 string for device authentication
- **Purpose**: Sign device JWT tokens (MUST be different from JWT_SECRET)
- **Length**: >= 64 characters (recommend 96+)
- **Format**: Hex or base64 (alphanumeric + some special chars)

**Verification**:

```
[ ] Variable exists
[ ] Length >= 64 characters
[ ] DIFFERENT VALUE from JWT_SECRET (check both!)
[ ] Not a placeholder like "dev-secret-key"
[ ] Generated with: openssl rand -base64 48
```

**⚠️ CRITICAL**: If `DEVICE_JWT_SECRET == JWT_SECRET`, devices cannot authenticate properly!

---

### 5️⃣ JWT_SECRET

- **Expected**: Random hex or base64 string for session authentication
- **Purpose**: Sign user JWT tokens (must differ from DEVICE_JWT_SECRET)
- **Length**: >= 32 characters (recommend 48+)
- **Format**: Hex or base64

**Verification**:

```
[ ] Variable exists
[ ] Length >= 32 characters
[ ] DIFFERENT VALUE from DEVICE_JWT_SECRET
[ ] Not empty
[ ] Generated with: openssl rand -base64 32
```

---

### 6️⃣ SESSION_SECRET

- **Expected**: Random hex or base64 string for session management
- **Purpose**: Encrypt session cookies
- **Length**: >= 32 characters (recommend 48+)
- **Format**: Hex or base64

**Verification**:

```
[ ] Variable exists
[ ] Length >= 32 characters
[ ] Not empty
[ ] Generated with: openssl rand -base64 32
```

---

### 7️⃣ ENCRYPTION_KEY

- **Expected**: 64-character hex string (represents 32 bytes)
- **Purpose**: Encrypt sensitive data at rest
- **Length**: EXACTLY 64 characters (hex)
- **Format**: Lowercase hex: [0-9a-f]{64}

**Verification**:

```
[ ] Variable exists
[ ] Length is EXACTLY 64 characters
[ ] All lowercase hex [0-9a-f]
[ ] No spaces or special characters
[ ] Generated with: openssl rand -hex 32
```

---

### 8️⃣ REDIS_URL

- **Expected**: Redis connection URL from Railway addon
- **Schemes**: `redis://` or `rediss://` (TLS)
- **Format**: `redis://username:password@host:port`
- **Source**: Railway Dashboard → Redis addon → Connection string

**Verification**:

```
[ ] Variable exists
[ ] Starts with "redis://" or "rediss://"
[ ] Contains host and port
[ ] Contains credentials (password)
[ ] Port is usually 6379 or Railway-assigned port
[ ] Not localhost (must be Railway addon URL)
```

**⚠️ If missing**: Redis will fail, heartbeat caching won't work, webhooks won't be idempotent!

---

### 9️⃣ NODE_ENV

- **Expected**: Must be `production`
- **Purpose**: Enable prod-only features and optimizations
- **Value**: Exactly `production` (no quotes)

**Verification**:

```
[ ] Variable exists
[ ] Value is exactly: production
[ ] Not "dev", "development", "staging", or "test"
```

---

## 📊 Service Status Checks

After verifying credentials, check service health:

### Backend Service Status

```
[ ] Service byebut-remix shows as "Online" (green status)
[ ] No red error indicators
[ ] Recent deployments successful
```

### Health Endpoint

```bash
curl https://byebut-remix-production.up.railway.app/health
# Should return 200 OK with healthy status
```

### Recent Logs

Check Railway logs for errors:

```
[ ] No "MISSING KEY" errors
[ ] No "environment variable not found" errors
[ ] No "Redis connection failed" errors (in production)
[ ] No "SUPABASE_URL" errors
```

---

## 🔧 How to Fix Issues

### If a credential is missing:

1. **Go to Railway Dashboard**
   - Project: BYEBUT → Service: byebut-remix → Variables tab

2. **Add the missing variable**
   - Click "+ Add Variable"
   - Name: Enter exact variable name
   - Value: Enter correct value
   - Click "Add"

3. **Save and Deploy**
   - Railway auto-redeploys (wait 2-3 minutes)
   - Check "Deployments" tab for "Online" status

4. **Verify Health**
   - Run: `curl https://byebut-remix-production.up.railway.app/health`
   - Should return 200 OK

### If a credential has wrong value:

1. **Go to Variables tab**
   - Find the variable name
   - Click on the value field (or pencil icon)

2. **Edit the value**
   - Clear old value
   - Paste new value
   - Click "Update"

3. **Deploy**
   - Auto-redeploys
   - Wait for "Online" status

4. **Test again**
   - Run health check
   - Verify logs

---

## 🔐 Security Notes

### Credential Generation Commands

**For DEVICE_JWT_SECRET** (64+ bytes base64):

```bash
openssl rand -base64 48
# Output: xgF3mP9sK2jL4nQ6rT8vW1yZ3aB5cD7eE9fG0hI2jK4lM6nO8pQ0s...
```

**For JWT_SECRET** (32+ bytes base64):

```bash
openssl rand -base64 32
# Output: aBcDeFgHiJkLmNoPqRsTuVwXyZ1234567890abcde...
```

**For ENCRYPTION_KEY** (32 bytes hex):

```bash
openssl rand -hex 32
# Output: a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4b5c6d7e8f9a0b1c2
```

### Credential Storage

- ✅ All secrets stored in Railway vault (encrypted at rest)
- ✅ Not in code or `.env` files
- ✅ Not in git history
- ✅ Accessible only to authorized Railway members

---

## 📞 Troubleshooting

### Backend won't start (HTTP 500+ errors)

**Cause**: Missing or incorrect credentials

**Fix**:

1. Check all 9 variables present in Railway
2. Verify no typos in variable names
3. Check NODE_ENV = "production"
4. Redeploy: Railway Dashboard → Deploy button

### Redis connection errors in logs

**Cause**: REDIS_URL missing or incorrect

**Fix**:

1. Go to Railway → Redis addon
2. Copy connection string
3. Update REDIS_URL in byebut-remix service
4. Redeploy

### Device registration failing (401 errors)

**Cause**: DEVICE_JWT_SECRET missing or same as JWT_SECRET

**Fix**:

1. Verify DEVICE_JWT_SECRET exists
2. Generate new value: `openssl rand -base64 48`
3. Ensure different from JWT_SECRET
4. Update in Railway
5. Redeploy

### Supabase errors (connection refused)

**Cause**: SUPABASE_URL or keys incorrect

**Fix**:

1. Go to Supabase Dashboard
2. Project Settings → API
3. Copy URL, service role key, anon key
4. Update in Railway Variables
5. Redeploy

---

## 📝 Verification Report

Use this template to document your verification:

```
Railway Credentials Verification Report
Date: _______________
Verified By: _______________

CREDENTIALS STATUS:
[ ] SUPABASE_URL:              ✅ / ⚠️ / ❌
[ ] SUPABASE_SERVICE_ROLE_KEY: ✅ / ⚠️ / ❌
[ ] SUPABASE_ANON_KEY:         ✅ / ⚠️ / ❌
[ ] DEVICE_JWT_SECRET:         ✅ / ⚠️ / ❌
[ ] JWT_SECRET:                ✅ / ⚠️ / ❌
[ ] SESSION_SECRET:            ✅ / ⚠️ / ❌
[ ] ENCRYPTION_KEY:            ✅ / ⚠️ / ❌
[ ] REDIS_URL:                 ✅ / ⚠️ / ❌
[ ] NODE_ENV:                  ✅ / ⚠️ / ❌

BACKEND STATUS:
[ ] Service Online:            ✅ / ❌
[ ] Health endpoint 200:       ✅ / ❌
[ ] No errors in logs:         ✅ / ⚠️ / ❌

OVERALL STATUS:  ✅ READY / ⚠️ PENDING / ❌ FAILED

Issues Found:
_________________________________________________________________

Actions Taken:
_________________________________________________________________

Next Steps:
_________________________________________________________________
```

---

## ✅ Sign-Off

When all 9 credentials are verified and service is online:

```
✅ T1.1 VERIFICATION COMPLETE

Date: _______________
Verified By: _______________
Status: Ready for Demo Day (31 Aug)
```

---

## 📞 References

- **Railway Project**: https://railway.app/project/de077c0f-c023-46d8-85c0-53dc5d2e9eed
- **Backend Health**: https://byebut-remix-production.up.railway.app/health
- **Supabase Dashboard**: https://app.supabase.com
- **Contract**: `.kiro/trace/contracts/WEEK1_DEMO_READINESS_28AUG_04SEP.md`

---

**Document Created**: 2026-08-28  
**Task**: T1.1 — Railway Credentials Verification  
**Status**: ✅ Ready for Manual Verification  
**Next**: T1.2 — Test Mercado Pago Webhook Idempotency
