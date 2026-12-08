# =========================================================================
# Railway Setup Script for ByeBut (PowerShell - Windows)
# =========================================================================
# Este script configura Railway localmente y prepara el repo para deployment
# Uso: .\scripts\setup-railway.ps1
# =========================================================================

$ErrorActionPreference = "Stop"

Write-Host "`n🚀 ByeBut Railway Setup" -ForegroundColor Cyan
Write-Host "======================" -ForegroundColor Cyan
Write-Host ""

# Colors
$Success = "Green"
$Warning = "Yellow"
$Error = "Red"
$Info = "Cyan"

# Function to check if command exists
function Test-CommandExists {
    param($command)
    try {
        if (Get-Command $command -ErrorAction Stop) {
            return $true
        }
    }
    catch {
        return $false
    }
}

# Step 0: Check prerequisites
Write-Host "Checking prerequisites..." -ForegroundColor $Warning

if (-not (Test-CommandExists npm)) {
    Write-Host "❌ npm not found. Please install Node.js" -ForegroundColor $Error
    exit 1
}

Write-Host "✓ npm is installed" -ForegroundColor $Success

# Step 1: Check/Install Railway CLI
Write-Host "`nStep 1: Checking Railway CLI" -ForegroundColor $Warning

if (-not (Test-CommandExists railway)) {
    Write-Host "Installing Railway CLI..." -ForegroundColor $Warning
    npm install -g '@railway/cli'
    Write-Host "✓ Railway CLI installed" -ForegroundColor $Success
} else {
    Write-Host "✓ Railway CLI already installed" -ForegroundColor $Success
}

# Step 2: Get Railway Token
Write-Host "`nStep 2: Railway API Token" -ForegroundColor $Warning
Write-Host "Get your token from: https://railway.app/account/tokens" -ForegroundColor $Info

$RAILWAY_TOKEN = Read-Host "Enter your Railway API token"

if ([string]::IsNullOrEmpty($RAILWAY_TOKEN)) {
    Write-Host "❌ Error: Railway token is required" -ForegroundColor $Error
    exit 1
}

Write-Host "✓ Token received" -ForegroundColor $Success

# Step 3: Set environment variable temporarily and login
$env:RAILWAY_TOKEN = $RAILWAY_TOKEN

try {
    Write-Host "`nLogging into Railway..." -ForegroundColor $Warning
    railway login
    Write-Host "✓ Logged into Railway" -ForegroundColor $Success
}
catch {
    Write-Host "❌ Failed to login to Railway" -ForegroundColor $Error
    exit 1
}

# Step 4: Get Project ID
Write-Host "`nStep 3: Railway Project" -ForegroundColor $Warning
Write-Host "Available projects:" -ForegroundColor $Info

try {
    railway projects list
}
catch {
    Write-Host "Note: Could not list projects. Check your token." -ForegroundColor $Warning
}

$PROJECT_ID = Read-Host "`nEnter your Railway Project ID (or name)"

if ([string]::IsNullOrEmpty($PROJECT_ID)) {
    Write-Host "❌ Error: Project ID is required" -ForegroundColor $Error
    exit 1
}

# Step 5: Get Service IDs
Write-Host "`nStep 4: Railway Services" -ForegroundColor $Warning
Write-Host "Services in project $PROJECT_ID`:" -ForegroundColor $Info

$env:RAILWAY_PROJECT_ID = $PROJECT_ID

try {
    railway services list
}
catch {
    Write-Host "Note: Could not list services." -ForegroundColor $Warning
}

$BACKEND_SERVICE_ID = Read-Host "`nEnter Backend Service ID (or press Enter to skip)"
$RUST_SERVICE_ID = Read-Host "Enter Rust Sidecar Service ID (optional, or press Enter to skip)"

# Step 6: Save to .env
Write-Host "`nStep 5: Saving Configuration" -ForegroundColor $Warning

$envContent = @"
# Railway Configuration
RAILWAY_TOKEN=$RAILWAY_TOKEN
RAILWAY_PROJECT_ID=$PROJECT_ID
"@

if (-not [string]::IsNullOrEmpty($BACKEND_SERVICE_ID)) {
    $envContent += "`nRAILWAY_BACKEND_SERVICE_ID=$BACKEND_SERVICE_ID"
}

if (-not [string]::IsNullOrEmpty($RUST_SERVICE_ID)) {
    $envContent += "`nRAILWAY_RUST_SIDECAR_SERVICE_ID=$RUST_SERVICE_ID"
}

# Append to .env if it exists, or create
if (Test-Path ".env") {
    Add-Content ".env" $envContent
    Write-Host "✓ Configuration appended to .env" -ForegroundColor $Success
} else {
    $envContent | Set-Content ".env"
    Write-Host "✓ .env created with configuration" -ForegroundColor $Success
}

# Step 7: Create .env.production template
Write-Host "`nStep 6: Creating Production Environment" -ForegroundColor $Warning

if (-not (Test-Path ".env.production")) {
    $prodEnv = @"
# Production Environment Variables for Railway
NODE_ENV=production
PORT=3102

# Database (Railway managed PostgreSQL)
DATABASE_URL=`${{Postgres.INTERNAL_CONNECTION_STRING}}

# Cache (Railway managed Redis)
REDIS_URL=`${{Redis.INTERNAL_CONNECTION_STRING}}

# Supabase
SUPABASE_URL=https://bcnlkieshcjseyyqnrwx.supabase.co
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Authentication
JWT_SECRET=
DEVICE_JWT_SECRET=

# Frontend
FRONTEND_URL=https://your-frontend.railway.app
NEXT_PUBLIC_API_URL=https://your-backend.railway.app

# Rust Sidecar
RUST_SIDECAR_URL=https://your-rust-sidecar.railway.app
NEXT_PUBLIC_RUST_SIDECAR_URL=https://your-rust-sidecar.railway.app

# Feature flags
ENABLE_ADMIN_DASHBOARD=false
BYEBUT_STORAGE_MODE=cloud
"@
    $prodEnv | Set-Content ".env.production"
    Write-Host "✓ .env.production created" -ForegroundColor $Success
} else {
    Write-Host "✓ .env.production already exists" -ForegroundColor $Success
}

# Step 8: Verify connection
Write-Host "`nStep 7: Verifying Connection" -ForegroundColor $Warning

try {
    railway projects list > $null
    Write-Host "✓ Railway CLI connected successfully" -ForegroundColor $Success
}
catch {
    Write-Host "✗ Failed to connect to Railway" -ForegroundColor $Error
    exit 1
}

# Step 9: GitHub Secrets guidance
Write-Host "`nStep 8: GitHub Configuration" -ForegroundColor $Warning
Write-Host "Add these secrets to your GitHub repository:" -ForegroundColor $Info
Write-Host "  Settings → Secrets and variables → Actions" -ForegroundColor $Info
Write-Host ""
Write-Host "  RAILWAY_TOKEN = $RAILWAY_TOKEN" -ForegroundColor $Info
Write-Host ""
Write-Host "Optional:" -ForegroundColor $Info
Write-Host "  VERCEL_TOKEN (for frontend deploy)" -ForegroundColor $Info
Write-Host "  VERCEL_ORG_ID" -ForegroundColor $Info
Write-Host "  VERCEL_PROJECT_ID" -ForegroundColor $Info
Write-Host ""

$openGitHub = Read-Host "Open GitHub repository settings? (y/n)"
if ($openGitHub -eq "y" -or $openGitHub -eq "Y") {
    # Get repo info from git
    $gitURL = git config --get remote.origin.url
    $repoMatch = $gitURL -match '([^:/]+)/([^/]+?)(?:\.git)?$'
    if ($repoMatch) {
        $owner = $matches[1]
        $repo = $matches[2]
        $gitHubURL = "https://github.com/$owner/$repo/settings/secrets/actions"
        Start-Process $gitHubURL
    }
}

# Final summary
Write-Host "`n" -ForegroundColor $Info
Write-Host "✅ Railway Setup Complete!" -ForegroundColor $Success
Write-Host "`nNext steps:" -ForegroundColor $Info
Write-Host "  1. Fill in .env.production with your secrets" -ForegroundColor $Info
Write-Host "  2. Run 'railway up --service backend' to deploy" -ForegroundColor $Info
Write-Host "  3. Configure GitHub Secrets for CI/CD" -ForegroundColor $Info
Write-Host "  4. Use .github/workflows/railway-vercel-integrated-deploy.yml" -ForegroundColor $Info
Write-Host ""
Write-Host "Documentation:" -ForegroundColor $Info
Write-Host "  .harness/steering/railway-integration.md" -ForegroundColor $Info
Write-Host ""
