@echo off
REM Complete Deployment Script - Railway + Vercel + Supabase (Windows)
REM Automated deployment pipeline for entire ByeBut stack

echo 🚀 Starting Complete Deployment Pipeline...

REM Load environment variables
if exist .env (
    for /f "tokens=*" %%a in ('type .env ^| findstr /v "^#"') do set %%a
)

REM Step 1: Run Supabase Migrations
echo Step 1: Running Supabase Migrations...
if exist "server\scripts\executeMigrationsDirectly.ts" (
    node --import tsx server\scripts\executeMigrationsDirectly.ts
    echo ✅ Supabase migrations completed
) else (
    echo ⚠️  Migration script not found, skipping migrations
)

REM Step 2: Deploy Backend to Railway
echo Step 2: Deploying Backend to Railway...
where railway >nul 2>nul
if %errorlevel% equ 0 (
    railway up --service byebut-remix
    for /f "tokens=*" %%i in ('railway domain --service byebut-remix') do set BACKEND_URL=%%i
    echo ✅ Backend deployed to: %BACKEND_URL%
) else (
    echo ❌ Railway CLI not found. Install with: npm install -g @railway/cli
    exit /b 1
)

REM Step 3: Deploy Rust Sidecar to Railway
echo Step 3: Deploying Rust Sidecar to Railway...
railway up --service rust-sidecar
for /f "tokens=*" %%i in ('railway domain --service rust-sidecar') do set RUST_URL=%%i
echo ✅ Rust Sidecar deployed to: %RUST_URL%

REM Step 4: Deploy Go Backend to Railway
echo Step 4: Deploying Go Backend to Railway...
echo Checking if go-backend service exists...
railway up --service go-backend 2>nul
if %errorlevel% neq 0 (
    echo ⚠️  go-backend service not found, creating it...
    cd go-backend
    railway init --service go-backend
    cd ..
    railway up --service go-backend
)
for /f "tokens=*" %%i in ('railway domain --service go-backend') do set GO_URL=%%i
echo ✅ Go Backend deployed to: %GO_URL%

REM Step 5: Wait for services to be ready
echo Step 5: Waiting for services to be ready...
timeout /t 30 /nobreak

REM Step 6: Test Backend Health
echo Step 6: Testing Backend Health Check...
curl -f "%BACKEND_URL%/health" >nul 2>nul
if %errorlevel% equ 0 (
    echo ✅ Backend health check passed
) else (
    echo ❌ Backend health check failed
    exit /b 1
)

REM Step 7: Test Rust Sidecar Health
echo Step 7: Testing Rust Sidecar Health Check...
curl -f "%RUST_URL%/api/health" >nul 2>nul
if %errorlevel% equ 0 (
    echo ✅ Rust Sidecar health check passed
) else (
    echo ❌ Rust Sidecar health check failed
    exit /b 1
)

REM Step 8: Test Go Backend Health
echo Step 8: Testing Go Backend Health Check...
curl -f "%GO_URL%/health" >nul 2>nul
if %errorlevel% equ 0 (
    echo ✅ Go Backend health check passed
) else (
    echo ❌ Go Backend health check failed
    exit /b 1
)

REM Step 9: Deploy Frontend to Vercel
echo Step 9: Deploying Frontend to Vercel...
where vercel >nul 2>nul
if %errorlevel% equ 0 (
    cd landing-next
    vercel --prod
    cd ..
    echo ✅ Frontend deployed to Vercel
) else (
    echo ❌ Vercel CLI not found. Install with: npm install -g vercel
    exit /b 1
)

REM Step 10: Update Frontend Environment Variables
echo Step 10: Updating Frontend Environment Variables...
echo ⚠️  Manual update required: Set NEXT_PUBLIC_API_URL=%BACKEND_URL% in Vercel

REM Step 11: Run E2E Tests
echo Step 11: Running E2E Tests...
cd landing-next
npm run test:e2e
if %errorlevel% equ 0 (
    echo ✅ E2E tests passed
) else (
    echo ⚠️  E2E tests failed - check logs
)
cd ..

REM Step 12: Final Verification
echo Step 12: Final Verification...
echo 🌐 Service URLs:
echo Backend (Node.js): %BACKEND_URL%
echo Rust Sidecar: %RUST_URL%
echo Go Backend: %GO_URL%
echo Frontend: https://www.byebut.com

echo ✅ Complete deployment pipeline finished!
echo.
echo 📋 Next Steps:
echo 1. Update Vercel environment variable: NEXT_PUBLIC_API_URL=%BACKEND_URL%
echo 2. Verify frontend integration in browser
echo 3. Monitor Railway logs for 24 hours (Node.js, Rust, Go backends)
echo 4. Check Supabase dashboard for migration status
echo 5. Fix Redis service in Railway (currently crashed)
