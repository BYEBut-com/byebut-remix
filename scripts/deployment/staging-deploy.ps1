#!/usr/bin/env pwsh

<#
.SYNOPSIS
Deploy ByeBut to Staging (Docker Compose)
.DESCRIPTION
Builds and deploys ByeBut services locally using Docker Compose
.EXAMPLE
.\scripts\deployment\staging-deploy.ps1 -Build
#>

param(
    [switch]$Build,
    [switch]$Rebuild,
    [switch]$NoCache,
    [switch]$Help
)

# Colors
$Colors = @{
    Green  = "`e[32m"
    Red    = "`e[31m"
    Yellow = "`e[33m"
    Blue   = "`e[34m"
    Bold   = "`e[1m"
    Reset  = "`e[0m"
}

function Write-Status {
    param([string]$Message, [string]$Color = "Blue")
    Write-Host "$($Colors.$Color)$($Colors.Bold)▶ $Message$($Colors.Reset)"
}

function Write-Success {
    param([string]$Message)
    Write-Host "$($Colors.Green)✅ $Message$($Colors.Reset)"
}

function Write-Error-Custom {
    param([string]$Message)
    Write-Host "$($Colors.Red)❌ $Message$($Colors.Reset)"
}

function Write-Warning-Custom {
    param([string]$Message)
    Write-Host "$($Colors.Yellow)⚠️  $Message$($Colors.Reset)"
}

if ($Help) {
    Write-Host @"
ByeBut Staging Deployment Script (PowerShell)

Usage: .\scripts\deployment\staging-deploy.ps1 [OPTIONS]

Options:
  -Build          Build Docker images before deploying
  -Rebuild        Force rebuild of all images (no cache)
  -NoCache        Build without using cache
  -Help           Show this help message

Examples:
  .\scripts\deployment\staging-deploy.ps1 -Build
  .\scripts\deployment\staging-deploy.ps1 -Rebuild
  .\scripts\deployment\staging-deploy.ps1

Environment:
  PORT=3102 (Backend)
  Redis: localhost:6379
  PostgreSQL: localhost:5432
  Rust Sidecar: localhost:8080
  Go Backend: localhost:8081

Prerequisites:
  - Docker Desktop running
  - .env file configured
  - Docker images built (or use -Build flag)
"@
    exit 0
}

# Header
Write-Host ""
Write-Host "$($Colors.Bold)╔════════════════════════════════════════════════════════════════════════╗$($Colors.Reset)"
Write-Host "$($Colors.Bold)║       ByeBut Staging Deployment - Docker Compose                      ║$($Colors.Reset)"
Write-Host "$($Colors.Bold)║       $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')                                        ║$($Colors.Reset)"
Write-Host "$($Colors.Bold)╚════════════════════════════════════════════════════════════════════════╝$($Colors.Reset)"
Write-Host ""

# Step 1: Validation
Write-Status "STEP 1: Validating Prerequisites" "Blue"
Write-Host ""

# Check Docker
Write-Host "  Checking Docker..."
try {
    $dockerVersion = docker --version 2>$null
    if ($?) {
        Write-Success "Docker is installed: $dockerVersion"
    } else {
        Write-Error-Custom "Docker is not installed or not in PATH"
        exit 1
    }
} catch {
    Write-Error-Custom "Docker check failed: $_"
    exit 1
}

# Check Docker Compose
Write-Host "  Checking Docker Compose..."
try {
    $composeVersion = docker compose version 2>$null
    if ($?) {
        Write-Success "Docker Compose is available: $composeVersion"
    } else {
        Write-Error-Custom "Docker Compose not available"
        exit 1
    }
} catch {
    Write-Error-Custom "Docker Compose check failed: $_"
    exit 1
}

# Check .env
Write-Host "  Checking .env file..."
if (Test-Path ".env") {
    Write-Success ".env file found"
    
    # Check critical variables
    $envContent = Get-Content ".env" -Raw
    if ($envContent -match "DEVICE_JWT_SECRET=" -and $envContent -match "SUPABASE_URL=") {
        Write-Success "Required environment variables present"
    } else {
        Write-Warning-Custom "Some environment variables might be missing"
    }
} else {
    Write-Error-Custom ".env file not found. Please create it first."
    exit 1
}

# Check docker-compose.yml
Write-Host "  Checking docker-compose.yml..."
if (Test-Path "docker-compose.yml") {
    Write-Success "docker-compose.yml found"
} else {
    Write-Error-Custom "docker-compose.yml not found"
    exit 1
}

Write-Host ""

# Step 2: Clean up old containers (optional)
Write-Status "STEP 2: Cleanup" "Blue"
Write-Host ""

Write-Host "  Stopping existing containers..."
docker-compose down -v 2>&1 | Out-Null
Write-Success "Containers stopped and cleaned"

Write-Host ""

# Step 3: Build (if requested)
if ($Build -or $Rebuild) {
    Write-Status "STEP 3: Building Docker Images" "Blue"
    Write-Host ""
    
    $buildArgs = @()
    if ($Rebuild -or $NoCache) {
        $buildArgs += "--no-cache"
    }
    
    Write-Host "  Building images..."
    $buildStartTime = Get-Date
    
    docker-compose build $buildArgs
    
    if ($LASTEXITCODE -ne 0) {
        Write-Error-Custom "Docker build failed"
        exit 1
    }
    
    $buildDuration = (Get-Date) - $buildStartTime
    Write-Success "Build completed in $($buildDuration.TotalSeconds)s"
    
    Write-Host ""
}

# Step 4: Start Services
Write-Status "STEP 4: Starting Services" "Blue"
Write-Host ""

Write-Host "  Starting Docker containers..."
docker-compose up -d

if ($LASTEXITCODE -ne 0) {
    Write-Error-Custom "Failed to start containers"
    exit 1
}

Write-Success "Containers started"

# Wait for services to be healthy
Write-Host "  Waiting for services to be healthy..."
$maxRetries = 30
$retries = 0

while ($retries -lt $maxRetries) {
    $dbHealth = docker inspect byebut-postgres 2>&1 | Select-String "\"Status\": \"Up\"" | Measure-Object | Select-Object -ExpandProperty Count
    $redisHealth = docker inspect byebut-redis 2>&1 | Select-String "\"Status\": \"Up\"" | Measure-Object | Select-Object -ExpandProperty Count
    
    if ($dbHealth -gt 0 -and $redisHealth -gt 0) {
        Write-Success "All services healthy"
        break
    }
    
    $retries++
    Start-Sleep -Seconds 1
    
    if ($retries -eq 15 -or $retries -eq 30) {
        Write-Host "    (Waiting... $retries/$maxRetries)"
    }
}

if ($retries -eq $maxRetries) {
    Write-Warning-Custom "Services took longer than expected to become healthy"
}

Write-Host ""

# Step 5: Display Status
Write-Status "STEP 5: Service Status" "Blue"
Write-Host ""

docker-compose ps

Write-Host ""

# Step 6: Health Checks
Write-Status "STEP 6: Running Health Checks" "Blue"
Write-Host ""

Write-Host "  Database: ", -NoNewline
try {
    $dbPing = docker-compose exec -T db pg_isready -U postgres 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Success "✓"
    } else {
        Write-Warning-Custom "⚠"
    }
} catch {
    Write-Warning-Custom "⚠"
}

Write-Host "  Redis: ", -NoNewline
try {
    $redisPing = docker-compose exec -T redis redis-cli ping 2>&1
    if ($LASTEXITCODE -eq 0 -and $redisPing -match "PONG") {
        Write-Success "✓"
    } else {
        Write-Warning-Custom "⚠"
    }
} catch {
    Write-Warning-Custom "⚠"
}

Write-Host "  Rust Sidecar: ", -NoNewline
$rustHealth = Invoke-WebRequest -Uri "http://localhost:8080/health" -TimeoutSec 5 -ErrorAction SilentlyContinue
if ($rustHealth.StatusCode -eq 200) {
    Write-Success "✓"
} else {
    Write-Warning-Custom "⚠ (Might still be starting)"
}

Write-Host ""

# Step 7: Summary
Write-Status "STEP 7: Deployment Complete" "Blue"
Write-Host ""

Write-Host @"
$($Colors.Green)✅ Staging Environment Ready!$($Colors.Reset)

Services running:
  🐘 PostgreSQL:    localhost:5432
  🔴 Redis:         localhost:6379
  🦀 Rust Sidecar:  localhost:8080
  🐹 Go Backend:    localhost:8081
  📱 Backend API:   localhost:3102

Next steps:
  1. Run tests: npm run test:all:staging
  2. Check logs: docker-compose logs -f backend
  3. Access health: curl http://localhost:3102/api/health

To stop: docker-compose down
To view logs: docker-compose logs -f

$($Colors.Yellow)Note: Services may take 30-60 seconds to fully initialize.$($Colors.Reset)
"@

Write-Host ""
