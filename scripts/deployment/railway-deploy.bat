@echo off
REM Railway Deployment Script for Windows
REM Automatiza el despliegue completo en Railway CLI

echo 🚀 Starting Railway deployment for ByeBut byebut-remix backend...

REM Check if Railway CLI is installed
where railway >nul 2>nul
if %errorlevel% neq 0 (
    echo ❌ Railway CLI not found. Run setup first:
    echo scripts\railway-cli-setup.bat
    exit /b 1
)

REM Check if logged in
echo 🔐 Checking Railway authentication...
railway whoami >nul 2>nul
if %errorlevel% neq 0 (
    echo ❌ Not logged in to Railway. Please login first:
    echo railway login --token YOUR_TOKEN
    exit /b 1
)

echo ✅ Railway authenticated

REM Check if we're in a git repository
git rev-parse --git-dir >nul 2>nul
if %errorlevel% neq 0 (
    echo ❌ Not in a git repository
    exit /b 1
)

REM Check if there are uncommitted changes
git diff-index --quiet HEAD -- >nul 2>nul
if %errorlevel% neq 0 (
    echo ⚠️  Uncommitted changes detected
    echo Committing changes before deployment...
    git add .
    git commit -m "Auto-commit before Railway deployment - %date%"
    git push
)

REM Link project if not already linked
echo 🔗 Checking if project is linked to Railway...
railway status >nul 2>nul
if %errorlevel% neq 0 (
    echo 📦 Creating new Railway project...
    railway init
    railway link
)

echo ✅ Project linked to Railway

REM Deploy both services
echo 🚀 Deploying services to Railway...

REM Deploy backend
echo 📦 Deploying Node.js backend (byebut-remix)...
call railway up --service byebut-remix

REM Deploy rust sidecar
echo 🦀 Deploying Rust sidecar...
call railway up --service rust-sidecar

echo ✅ Deployment complete!
echo.
echo 🌐 Service URLs:
for /f "tokens=*" %%i in ('railway domain --service byebut-remix') do set BACKEND_URL=%%i
for /f "tokens=*" %%i in ('railway domain --service rust-sidecar') do set RUST_URL=%%i
echo Backend: %BACKEND_URL%
echo Rust Sidecar: %RUST_URL%
echo.
echo 🧪 Next steps:
echo 1. Test health check: curl %BACKEND_URL%/health
echo 2. Test rust sidecar: curl %RUST_URL%/api/health
echo 3. Update Vercel with new backend URL
echo 4. Run: scripts\railway-test.bat
