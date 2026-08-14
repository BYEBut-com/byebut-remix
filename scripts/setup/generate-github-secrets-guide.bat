@echo off
REM Generate GitHub Secrets Configuration Guide (Windows)
REM Creates a detailed guide for manual GitHub secrets setup

echo 🔧 Generating GitHub Secrets Configuration Guide...

set SECRETS_FILE=docs\GITHUB_SECRETS_MANUAL_SETUP.md

(
echo # 🔐 GitHub Secrets Manual Setup Guide
echo.
echo **Generated:** %date% %time%
echo **Purpose:** Configure GitHub Actions secrets for automated deployment
echo.
echo ---
echo.
echo ## 📋 **REQUIRED SECRETS**
echo.
echo ### **1. Railway Token**
echo - **Name:** `RAILWAY_TOKEN`
echo - **Value:** `7207b598-5988-4e17-9df1-13439da320fd`
echo - **Purpose:** Authentication for Railway deployment
echo.
echo ### **2. Supabase Configuration**
echo - **Name:** `SUPABASE_URL`
echo - **Value:** `https://mkshoaosrtjhsxvwskxe.supabase.co`
echo.
echo - **Name:** `SUPABASE_ANON_KEY`
echo - **Value:** `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2ODkwODUsImV4cCI6MjEwMDI2NTA4NX0.i4qrHpZOLailDlOT94dgSSXct2HRQ5JNlqy8Ar-7UKQ`
echo.
echo - **Name:** `SUPABASE_SERVICE_ROLE_KEY`
echo - **Value:** `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDY4OTA4NSwiZXhwIjoyMTAwMjY1MDg1fQ.SDHo14GRiDBiSqsg_6VuIkccE9nZY2TT4ig3Xc_QF0A`
echo.
echo - **Name:** `SUPABASE_DB_PASSWORD`
echo - **Value:** `5HmpA2HNxtVQb`
echo.
echo - **Name:** `DATABASE_URL`
echo - **Value:** `postgresql://postgres.mkshoaosrtjhsxvwskxe:5HmpA2HNxtVQb@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require`
echo.
echo ### **3. Vercel Configuration (USER MUST PROVIDE)**
echo - **Name:** `VERCEL_TOKEN`
echo - **Value:** GET FROM https://vercel.com/account/tokens
echo - **How:** Click "Create Token" → Name it "GitHub Actions" → Copy token
echo.
echo - **Name:** `VERCEL_ORG_ID`
echo - **Value:** GET FROM https://vercel.com/account/settings
echo - **How:** Find "Organization ID" in settings
echo.
echo - **Name:** `VERCEL_PROJECT_ID`
echo - **Value:** GET FROM Vercel project settings
echo - **How:** Go to project → Settings → General → Project ID
echo.
echo ---
echo.
echo ## 🚀 **STEP-BY-STEP SETUP**
echo.
echo ### **STEP 1: Navigate to GitHub Repository**
echo 1. Go to https://github.com/ByeBut/byebut-remix
echo 2. Click "Settings" tab
echo 3. Click "Secrets and variables" → "Actions"
echo 4. Click "New repository secret"
echo.
echo ### **STEP 2: Add Each Secret**
echo For each secret in the list above:
echo 1. Enter the Name (e.g., `RAILWAY_TOKEN`)
echo 2. Enter the Value (e.g., `7207b598-5988-4e17-9df1-13439da320fd`)
echo 3. Click "Add secret"
echo.
echo ### **STEP 3: Verify Secrets**
echo After adding all secrets:
echo 1. Click "Secrets and variables" → "Actions"
echo 2. Verify all secrets are listed
echo 3. Click each secret to verify the value is correct
echo.
echo ---
echo.
echo ## ✅ **CHECKLIST**
echo.
echo - [ ] RAILWAY_TOKEN configured
echo - [ ] SUPABASE_URL configured
echo - [ ] SUPABASE_ANON_KEY configured
echo - [ ] SUPABASE_SERVICE_ROLE_KEY configured
echo - [ ] SUPABASE_DB_PASSWORD configured
echo - [ ] DATABASE_URL configured
echo - [ ] VERCEL_TOKEN configured (user provides)
echo - [ ] VERCEL_ORG_ID configured (user provides)
echo - [ ] VERCEL_PROJECT_ID configured (user provides)
echo.
echo ---
echo.
echo ## 🎯 **NEXT STEPS**
echo.
echo After configuring all secrets:
echo.
echo 1. **Test GitHub Actions:**
echo    - Go to "Actions" tab in GitHub
echo    - Click "Railway Deployment" workflow
echo    - Click "Run workflow"
echo    - Select branch: `main`
echo    - Click "Run workflow"
echo.
echo 2. **Monitor Deployment:**
echo    - Watch the workflow run in Actions tab
echo    - Check Railway dashboard for deployment status
echo    - Check Vercel dashboard for frontend deployment
echo.
echo 3. **Verify Integration:**
echo    - Test backend health check
echo    - Test frontend integration
echo    - Run E2E tests
echo.
echo ---
echo.
echo ## 🔒 **SECURITY NOTES**
echo.
echo - Never commit secrets to repository
echo - Use different secrets for different environments
echo - Rotate secrets every 90 days
echo - Monitor GitHub Actions logs for security events
echo - Limit GitHub Actions permissions to minimum required
echo.
echo ---
echo.
echo ## 📞 **SUPPORT**
echo.
echo If you encounter issues:
echo - GitHub Actions Docs: https://docs.github.com/en/actions
echo - Railway Docs: https://docs.railway.app
echo - Vercel Docs: https://vercel.com/docs
echo - Supabase Docs: https://supabase.com/docs
) > "%SECRETS_FILE%"

echo ✅ GitHub Secrets Configuration Guide generated: %SECRETS_FILE%
echo.
echo 📋 Next steps:
echo 1. Open the generated guide: %SECRETS_FILE%
echo 2. Follow the steps to configure GitHub secrets manually
echo 3. Test GitHub Actions deployment workflow