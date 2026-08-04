@echo off
REM ByeBut Remix - Staging Deployment Script for Windows
REM Deploys the application to staging environment using Docker Compose

echo 🚀 Starting ByeBut Staging Deployment...

REM Load staging environment variables
if exist .env.staging (
    echo 📝 Loading staging environment variables...
    for /f "tokens=*" %%a in ('type .env.staging ^| findstr /v "^#"') do set %%a
) else (
    echo ⚠️  Warning: .env.staging not found. Using default values.
)

REM Build and start staging services
echo 🏗️  Building Docker images for staging...
docker-compose -f docker-compose.staging.yml build

echo 🚢 Starting staging services...
docker-compose -f docker-compose.staging.yml up -d

REM Wait for services to be healthy
echo ⏳ Waiting for services to be healthy...
timeout /t 30 /nobreak

REM Check service health
echo 🔍 Checking service health...
docker-compose -f docker-compose.staging.yml ps

echo ✅ Staging deployment completed successfully!
echo 📍 Frontend: http://localhost:3000
echo 📍 Backend API: http://localhost:3001
echo 📍 Rust Sidecar: http://localhost:8080
echo 📍 Database: localhost:5432

REM Display logs
echo 📋 Displaying recent logs (Ctrl+C to exit)...
docker-compose -f docker-compose.staging.yml logs -f --tail=50