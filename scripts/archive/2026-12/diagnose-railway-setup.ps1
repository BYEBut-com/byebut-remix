# =========================================================================
# Railway Setup Diagnostic Script
# =========================================================================
# Verifica que todo está configurado correctamente para Railway
# Uso: .\scripts\diagnose-railway-setup.ps1
# =========================================================================

$ErrorActionPreference = "Continue"

Write-Host "`n🔍 Railway Setup Diagnostic" -ForegroundColor Cyan
Write-Host "===========================`n" -ForegroundColor Cyan

$allGood = $true

# Color helpers
$Success = "Green"
$Warning = "Yellow"
$Error = "Red"

# Test 1: Railway CLI installed
Write-Host "1. Checking Railway CLI..." -ForegroundColor $Warning
try {
    $railwayVersion = railway --version
    Write-Host "   ✓ Railway CLI installed: $railwayVersion" -ForegroundColor $Success
} catch {
    Write-Host "   ✗ Railway CLI not found. Install: npm install -g @railway/cli" -ForegroundColor $Error
    $allGood = $false
}

# Test 2: .env file exists
Write-Host "`n2. Checking .env file..." -ForegroundColor $Warning
if (Test-Path ".env") {
    Write-Host "   ✓ .env file exists" -ForegroundColor $Success
    $envContent = Get-Content ".env"
    
    if ($envContent -match "RAILWAY_TOKEN") {
        Write-Host "   ✓ RAILWAY_TOKEN found in .env" -ForegroundColor $Success
    } else {
        Write-Host "   ⚠ RAILWAY_TOKEN not found in .env" -ForegroundColor $Warning
    }
} else {
    Write-Host "   ✗ .env file not found. Run setup script first." -ForegroundColor $Error
    $allGood = $false
}

# Test 3: .env.production exists
Write-Host "`n3. Checking .env.production..." -ForegroundColor $Warning
if (Test-Path ".env.production") {
    Write-Host "   ✓ .env.production exists" -ForegroundColor $Success
    
    $prodContent = Get-Content ".env.production"
    $checks = @(
        "NODE_ENV=production",
        "DATABASE_URL",
        "REDIS_URL",
        "SUPABASE_URL"
    )
    
    foreach ($check in $checks) {
        if ($prodContent -match $check) {
            Write-Host "   ✓ $check configured" -ForegroundColor $Success
        } else {
            Write-Host "   ⚠ $check not fully configured" -ForegroundColor $Warning
        }
    }
} else {
    Write-Host "   ⚠ .env.production not found. Run setup script to create it." -ForegroundColor $Warning
}

# Test 4: GitHub Actions workflow
Write-Host "`n4. Checking GitHub Actions workflows..." -ForegroundColor $Warning
$workflowPath = ".github/workflows/railway-vercel-integrated-deploy.yml"
if (Test-Path $workflowPath) {
    Write-Host "   ✓ Integrated deploy workflow found" -ForegroundColor $Success
} else {
    Write-Host "   ✗ Integrated deploy workflow missing" -ForegroundColor $Error
    $allGood = $false
}

# Test 5: Key files
Write-Host "`n5. Checking key configuration files..." -ForegroundColor $Warning

$keyFiles = @(
    ".harness/steering/railway-integration.md",
    "RAILWAY_SETUP.md",
    "RAILWAY_QUICK_START.md",
    "scripts/setup-railway.ps1",
    "scripts/setup-railway.sh"
)

foreach ($file in $keyFiles) {
    if (Test-Path $file) {
        Write-Host "   ✓ $file" -ForegroundColor $Success
    } else {
        Write-Host "   ✗ $file missing" -ForegroundColor $Error
        $allGood = $false
    }
}

# Test 6: Node.js dependencies
Write-Host "`n6. Checking Node.js environment..." -ForegroundColor $Warning

$nodeVersion = node --version
Write-Host "   ✓ Node.js $nodeVersion" -ForegroundColor $Success

if (Test-Path "package.json") {
    Write-Host "   ✓ package.json found" -ForegroundColor $Success
} else {
    Write-Host "   ✗ package.json not found" -ForegroundColor $Error
    $allGood = $false
}

if (Test-Path "package-lock.json") {
    Write-Host "   ✓ package-lock.json found" -ForegroundColor $Success
} else {
    Write-Host "   ⚠ package-lock.json not found (run npm install)" -ForegroundColor $Warning
}

# Test 7: Git setup
Write-Host "`n7. Checking Git configuration..." -ForegroundColor $Warning

try {
    $gitRemote = git config --get remote.origin.url
    Write-Host "   ✓ Git remote configured: $gitRemote" -ForegroundColor $Success
} catch {
    Write-Host "   ⚠ Git remote not configured" -ForegroundColor $Warning
}

# Test 8: Railway CLI connectivity
Write-Host "`n8. Checking Railway CLI connectivity..." -ForegroundColor $Warning

try {
    # Try to list projects
    $projects = railway projects list 2>&1
    if ($projects -match "error" -or $projects -match "unauthorized") {
        Write-Host "   ⚠ Could not authenticate with Railway. Check token." -ForegroundColor $Warning
    } else {
        Write-Host "   ✓ Railway CLI authenticated successfully" -ForegroundColor $Success
    }
} catch {
    Write-Host "   ⚠ Could not connect to Railway. Check token and internet." -ForegroundColor $Warning
}

# Test 9: Build artifacts
Write-Host "`n9. Checking build configuration..." -ForegroundColor $Warning

if (Test-Path "server/tsconfig.json") {
    Write-Host "   ✓ Backend TypeScript config found" -ForegroundColor $Success
} else {
    Write-Host "   ⚠ Backend TypeScript config missing" -ForegroundColor $Warning
}

if (Test-Path "rust-sidecar/Cargo.toml") {
    Write-Host "   ✓ Rust Sidecar config found" -ForegroundColor $Success
} else {
    Write-Host "   ⚠ Rust Sidecar config missing" -ForegroundColor $Warning
}

# Test 10: Docker (optional)
Write-Host "`n10. Checking Docker (optional)..." -ForegroundColor $Warning

if (Get-Command docker -ErrorAction SilentlyContinue) {
    $dockerVersion = docker --version
    Write-Host "   ✓ Docker installed: $dockerVersion" -ForegroundColor $Success
} else {
    Write-Host "   ℹ Docker not installed (not required for Railway)" -ForegroundColor $Warning
}

# Summary
Write-Host "`n$('='*50)`n" -ForegroundColor Cyan

if ($allGood) {
    Write-Host "✅ All critical checks passed!" -ForegroundColor $Success
    Write-Host ""
    Write-Host "Next steps:" -ForegroundColor $Success
    Write-Host "  1. Create project in https://railway.app/dashboard" -ForegroundColor $Success
    Write-Host "  2. Add PostgreSQL and Redis services" -ForegroundColor $Success
    Write-Host "  3. Configure GitHub Secrets (RAILWAY_TOKEN, VERCEL_TOKEN)" -ForegroundColor $Success
    Write-Host "  4. Push to main to trigger GitHub Actions" -ForegroundColor $Success
} else {
    Write-Host "⚠️  Some checks failed. See details above." -ForegroundColor $Warning
    Write-Host ""
    Write-Host "To fix issues:" -ForegroundColor $Warning
    Write-Host "  1. Run setup script: .\scripts\setup-railway.ps1" -ForegroundColor $Warning
    Write-Host "  2. Check Railway token: https://railway.app/account/tokens" -ForegroundColor $Warning
    Write-Host "  3. Review .env and .env.production files" -ForegroundColor $Warning
}

Write-Host ""
Write-Host "📚 Documentation:" -ForegroundColor $Info
Write-Host "  • Quick Start: RAILWAY_QUICK_START.md" -ForegroundColor $Info
Write-Host "  • Full Setup: RAILWAY_SETUP.md" -ForegroundColor $Info
Write-Host "  • Architecture: .harness/steering/railway-integration.md" -ForegroundColor $Info
Write-Host ""
