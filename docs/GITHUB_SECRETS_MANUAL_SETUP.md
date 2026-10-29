# 🔐 GitHub Secrets Manual Setup Guide

**Generated:** 12 Agosto 2026
**Purpose:** Configure GitHub Actions secrets for automated deployment

---

## 📋 **REQUIRED SECRETS**

### **1. Railway Token**

- **Name:** `RAILWAY_TOKEN`
- **Value:** `7207b598-5988-4e17-9df1-13439da320fd`
- **Purpose:** Authentication for Railway deployment

### **2. Supabase Configuration**

- **Name:** `SUPABASE_URL`
- **Value:** `<SET_IN_RAILWAY_SECRETS>`

- **Name:** `SUPABASE_ANON_KEY`
- **Value:** `<SET_IN_RAILWAY_SECRETS>`

- **Name:** `SUPABASE_SERVICE_ROLE_KEY`
- **Value:** `<SET_IN_RAILWAY_SECRETS_CRITICAL>`

- **Name:** `SUPABASE_DB_PASSWORD`
- **Value:** `NWf8dq9KB:P_znN`

- **Name:** `DATABASE_URL`
- **Value:** `postgresql://postgres.bcnlkieshcjseyyqnrwx:NWf8dq9KB:P_znN@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require`

### **3. Vercel Configuration (USER MUST PROVIDE)**

- **Name:** `VERCEL_TOKEN`
- **Value:** GET FROM [https://vercel.com/account/tokens](https://vercel.com/account/tokens)
- **How:** Click "Create Token" → Name it "GitHub Actions" → Copy token

- **Name:** `VERCEL_ORG_ID`
- **Value:** GET FROM [https://vercel.com/account/settings](https://vercel.com/account/settings)
- **How:** Find "Organization ID" in settings

- **Name:** `VERCEL_PROJECT_ID`
- **Value:** GET FROM Vercel project settings
- **How:** Go to project → Settings → General → Project ID

---

## 🚀 **STEP-BY-STEP SETUP**

### **STEP 1: Navigate to GitHub Repository**

1. Go to [https://github.com/ByeBut/byebut-remix](https://github.com/ByeBut/byebut-remix)
2. Click "Settings" tab
3. Click "Secrets and variables" → "Actions"
4. Click "New repository secret"

### **STEP 2: Add Each Secret**

For each secret in the list above:

1. Enter the Name (e.g., `RAILWAY_TOKEN`)
2. Enter the Value (e.g., `7207b598-5988-4e17-9df1-13439da320fd`)
3. Click "Add secret"

### **STEP 3: Verify Secrets**

After adding all secrets:

1. Click "Secrets and variables" → "Actions"
2. Verify all secrets are listed
3. Click each secret to verify the value is correct

---

## ✅ **CHECKLIST**

- [ ] RAILWAY_TOKEN configured
- [ ] SUPABASE_URL configured
- [ ] SUPABASE_ANON_KEY configured
- [ ] SUPABASE_SERVICE_ROLE_KEY configured
- [ ] SUPABASE_DB_PASSWORD configured
- [ ] DATABASE_URL configured
- [ ] VERCEL_TOKEN configured (user provides)
- [ ] VERCEL_ORG_ID configured (user provides)
- [ ] VERCEL_PROJECT_ID configured (user provides)

---

## 🎯 **NEXT STEPS**

After configuring all secrets:

1. **Test GitHub Actions:**
   - Go to "Actions" tab in GitHub
   - Click "Railway Deployment" workflow
   - Click "Run workflow"
   - Select branch: `main`
   - Click "Run workflow"

1. **Monitor Deployment:**
   - Watch the workflow run in Actions tab
   - Check Railway dashboard for deployment status
   - Check Vercel dashboard for frontend deployment

1. **Verify Integration:**
   - Test backend health check
   - Test frontend integration
   - Run E2E tests

---

## 🔒 **SECURITY NOTES**

- Never commit secrets to repository
- Use different secrets for different environments
- Rotate secrets every 90 days
- Monitor GitHub Actions logs for security events
- Limit GitHub Actions permissions to minimum required

---

## 📞 **SUPPORT**

If you encounter issues:

- GitHub Actions Docs: [https://docs.github.com/en/actions](https://docs.github.com/en/actions)
- Railway Docs: [https://docs.railway.app](https://docs.railway.app)
- Vercel Docs: [https://vercel.com/docs](https://vercel.com/docs)
- Supabase Docs: [https://supabase.com/docs](https://supabase.com/docs)
