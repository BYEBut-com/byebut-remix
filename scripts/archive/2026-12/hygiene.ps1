# ByeBut Project Hygiene Script
# Moves documentation/reports to archive, consolidates .env files

param(
    [switch]$DryRun = $false
)

$ErrorActionPreference = "Stop"
$timestamp = Get-Date -Format "yyyy-MM"
$archivePath = "docs\_archive\$timestamp"
$envBackupPath = "backups\env"

Write-Host "=== ByeBut Hygiene Script ===" -ForegroundColor Cyan
Write-Host "Dry run: $DryRun" -ForegroundColor Yellow
Write-Host ""

# Create archive directories if they don't exist
if (-not $DryRun) {
    New-Item -ItemType Directory -Force -Path $archivePath | Out-Null
    New-Item -ItemType Directory -Force -Path $envBackupPath | Out-Null
    Write-Host "Created archive paths" -ForegroundColor Green
}

# Files to keep in root
$keepInRoot = @(
    "README.md",
    "AGENTS.md",
    "LICENSE",
    "LICENSE.md",
    ".gitignore",
    ".eslintrc.json",
    ".prettierrc",
    "package.json",
    "tsconfig.json",
    "docker-compose.yml",
    "docker-compose.prod.yml",
    "railway.json",
    "vercel.json"
)

# Move markdown documentation from root
Write-Host "`n1. Moving documentation markdown files..." -ForegroundColor Cyan
$rootMarkdown = Get-ChildItem -Path . -Filter "*.md" -File | Where-Object {
    $_.Name -notin $keepInRoot
}

foreach ($file in $rootMarkdown) {
    $destination = Join-Path $archivePath $file.Name
    if ($DryRun) {
        Write-Host "  [DRY] Would move: $($file.Name) -> $destination" -ForegroundColor DarkGray
    } else {
        Move-Item -Path $file.FullName -Destination $destination -Force
        Write-Host "  Moved: $($file.Name)" -ForegroundColor Green
    }
}

# Move documentation from landing-next root
Write-Host "`n2. Moving landing-next documentation..." -ForegroundColor Cyan
$landingDocs = @(
    "landing-next\AUDITORIA_*.md",
    "landing-next\VALUATION_*.md",
    "landing-next\PROPUESTA_*.md",
    "landing-next\TESTING_*.md",
    "landing-next\QA_*.md",
    "landing-next\VISION_*.md",
    "landing-next\SECURITY_AUDIT_*.md",
    "landing-next\CLAUDE_*.md",
    "landing-next\MODELO_*.md",
    "landing-next\FLUJO_*.md"
)

foreach ($pattern in $landingDocs) {
    $files = Get-ChildItem -Path $pattern -ErrorAction SilentlyContinue
    foreach ($file in $files) {
        $destination = Join-Path $archivePath $file.Name
        if ($DryRun) {
            Write-Host "  [DRY] Would move: $($file.Name) -> $destination" -ForegroundColor DarkGray
        } else {
            Move-Item -Path $file.FullName -Destination $destination -Force
            Write-Host "  Moved: $($file.Name)" -ForegroundColor Green
        }
    }
}

# Consolidate .env files
Write-Host "`n3. Consolidating .env files..." -ForegroundColor Cyan
$envFiles = Get-ChildItem -Path . -Filter ".env*" -File -Recurse | Where-Object {
    $_.Name -ne ".env.example" -and
    $_.Directory.Name -ne "node_modules" -and
    $_.Directory.Name -ne ".git"
}

$activeEnvs = @(".env", "landing-next\.env.local", "server\.env")

foreach ($file in $envFiles) {
    $relativePath = $file.FullName.Replace((Get-Location).Path + "\", "")
    $isActive = $activeEnvs -contains $relativePath

    if (-not $isActive) {
        $destination = Join-Path $envBackupPath "$($file.Name).$(Get-Date -Format 'yyyyMMdd-HHmmss')"
        if ($DryRun) {
            Write-Host "  [DRY] Would move: $relativePath -> $destination" -ForegroundColor DarkGray
        } else {
            Copy-Item -Path $file.FullName -Destination $destination -Force
            Write-Host "  Backed up: $relativePath" -ForegroundColor Yellow
        }
    } else {
        Write-Host "  Keeping active: $relativePath" -ForegroundColor Green
    }
}

# Summary
Write-Host "`n=== Summary ===" -ForegroundColor Cyan
if ($DryRun) {
    Write-Host "This was a dry run. No files were moved." -ForegroundColor Yellow
    Write-Host "Run without -DryRun to execute." -ForegroundColor Yellow
} else {
    Write-Host "Documentation moved to: $archivePath" -ForegroundColor Green
    Write-Host "Environment backups in: $envBackupPath" -ForegroundColor Green
    Write-Host "`nNext steps:" -ForegroundColor Cyan
    Write-Host "  1. Review archived files" -ForegroundColor White
    Write-Host "  2. Update .gitignore if needed" -ForegroundColor White
    Write-Host "  3. Commit the cleanup" -ForegroundColor White
}
