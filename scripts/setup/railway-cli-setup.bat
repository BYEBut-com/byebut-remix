@echo off
REM Railway CLI Setup Script for Windows
REM Este script automatiza el setup inicial de Railway CLI

echo 🚀 Setting up Railway CLI for ByeBut deployment...

REM Check if Railway CLI is installed
where railway >nul 2>nul
if %errorlevel% neq 0 (
    echo 📦 Installing Railway CLI...
    call npm install -g @railway/cli
) else (
    echo ✅ Railway CLI already installed
)

REM Check if token is provided
if "%RAILWAY_TOKEN%"=="" (
    echo ❌ RAILWAY_TOKEN environment variable is required
    echo Please set it with: set RAILWAY_TOKEN=your_token_here
    exit /b 1
)

REM Login to Railway
echo 🔐 Logging in to Railway...
call railway login --token %RAILWAY_TOKEN%

echo ✅ Railway CLI setup complete!
echo.
echo Next steps:
echo 1. Run: scripts\railway-deploy.bat
echo 2. This will deploy both byebut-remix and rust-sidecar services
