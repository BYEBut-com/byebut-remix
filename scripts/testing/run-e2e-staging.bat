@echo off
REM ByeBut Remix - E2E Testing Script for Staging (Windows)
REM Runs E2E tests against the staging environment

echo 🧪 Starting E2E Tests for Staging Environment...

REM Load staging environment variables
if exist .env.staging (
    echo 📝 Loading staging environment variables...
    for /f "tokens=*" %%a in ('type .env.staging ^| findstr /v "^#"') do set %%a
) else (
    echo ⚠️  Warning: .env.staging not found. Using default values.
)

REM Set E2E-specific environment variables
if "%STAGING_FRONTEND_URL%"=="" set STAGING_FRONTEND_URL=http://localhost:3000
if "%STAGING_BACKEND_URL%"=="" set STAGING_BACKEND_URL=http://localhost:3001
if "%E2E_TEST_EMAIL%"=="" set E2E_TEST_EMAIL=e2e-staging-test@byebut.com
if "%E2E_TEST_PASSWORD%"=="" set E2E_TEST_PASSWORD=StagingTest123!
if "%STAGING_SUPABASE_URL%"=="" set STAGING_SUPABASE_URL=%SUPABASE_URL%
if "%STAGING_SUPABASE_SERVICE_ROLE_KEY%"=="" set STAGING_SUPABASE_SERVICE_ROLE_KEY=%SUPABASE_SERVICE_ROLE_KEY%

REM Check if staging is running
echo 🔍 Checking if staging services are running...
curl -f http://localhost:3001/api/monitoring/health >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Staging services are not running. Please deploy staging first:
    echo    scripts\deploy-staging.bat
    exit /b 1
)

echo ✅ Staging services are running

REM Install Playwright browsers if needed
echo 🔧 Installing Playwright browsers...
npx playwright install --with-deps chromium

REM Run E2E tests
echo 🚀 Running E2E tests against staging...
npx playwright test --config=e2e/playwright.config.staging.ts

REM Check test results
if %errorlevel% equ 0 (
    echo ✅ E2E tests passed successfully!
    echo 📊 View test report: npx playwright show-report playwright-report-staging
) else (
    echo ❌ E2E tests failed. Check the report for details.
    echo 📊 View test report: npx playwright show-report playwright-report-staging
    exit /b 1
)