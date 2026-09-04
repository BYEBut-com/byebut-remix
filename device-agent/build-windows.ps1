# ByeBut Device Agent - Windows Build Script
# Task 15: Create Windows Build Script
# 
# This script automates the build process for the Windows installer:
# 1. Checks for virtual environment (prevents system Python pollution)
# 2. Installs PyInstaller if not present
# 3. Builds executable using PyInstaller with --clean flag
# 4. Reads version from version.txt
# 5. Renames output to ByeButAgent-v{version}.exe
# 6. (Optional) Code signs with signtool if cert available
# 7. (Optional) Uploads to Cloudflare R2 using wrangler CLI
# 8. Logs success with CDN URL

param(
    [switch]$SkipUpload,     # Skip R2 upload (for local testing)
    [switch]$SkipSigning,    # Skip code signing (default if no cert)
    [string]$CertPath,       # Path to code signing certificate (.pfx)
    [string]$CertPassword    # Certificate password (use env var in production)
)

# Script configuration
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

Write-Host "`n🔨 ByeBut Agent - Windows Build Script" -ForegroundColor Cyan
Write-Host "======================================`n" -ForegroundColor Cyan

# ============================================================================
# STEP 1: Check for virtual environment
# ============================================================================
Write-Host "[1/8] Checking for virtual environment..." -ForegroundColor Yellow

$venvPaths = @(
    ".venv\Scripts\Activate.ps1",
    "venv\Scripts\Activate.ps1",
    "..\venv\Scripts\Activate.ps1"
)

$venvFound = $false
foreach ($path in $venvPaths) {
    if (Test-Path $path) {
        Write-Host "  ✓ Found virtual environment: $path" -ForegroundColor Green
        . $path
        $venvFound = $true
        break
    }
}

if (-not $venvFound) {
    Write-Host "  ✗ ERROR: Virtual environment not found" -ForegroundColor Red
    Write-Host "`n  To create virtual environment:" -ForegroundColor Yellow
    Write-Host "    python -m venv .venv" -ForegroundColor White
    Write-Host "    .venv\Scripts\Activate.ps1" -ForegroundColor White
    Write-Host "    pip install -r requirements.txt`n" -ForegroundColor White
    exit 1
}

# ============================================================================
# STEP 2: Install PyInstaller if not present
# ============================================================================
Write-Host "`n[2/8] Checking PyInstaller installation..." -ForegroundColor Yellow

$pyinstallerCheck = python -c "import pyinstaller" 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "  ⚠ PyInstaller not found, installing..." -ForegroundColor Yellow
    pip install pyinstaller --quiet
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  ✗ ERROR: Failed to install PyInstaller" -ForegroundColor Red
        exit 1
    }
    Write-Host "  ✓ PyInstaller installed successfully" -ForegroundColor Green
} else {
    Write-Host "  ✓ PyInstaller already installed" -ForegroundColor Green
}

# ============================================================================
# STEP 3: Build executable with PyInstaller
# ============================================================================
Write-Host "`n[3/8] Building executable with PyInstaller..." -ForegroundColor Yellow

if (-not (Test-Path "ByeButAgent.spec")) {
    Write-Host "  ✗ ERROR: ByeButAgent.spec not found" -ForegroundColor Red
    Write-Host "  Make sure you're running this script from the device-agent directory" -ForegroundColor Yellow
    exit 1
}

Write-Host "  Running: pyinstaller ByeButAgent.spec --clean --noconfirm" -ForegroundColor Gray

# Clean previous builds
if (Test-Path "build") {
    Remove-Item -Path "build" -Recurse -Force
}
if (Test-Path "dist\ByeButAgent.exe") {
    Remove-Item -Path "dist\ByeButAgent.exe" -Force
}

# Run PyInstaller
pyinstaller ByeButAgent.spec --clean --noconfirm

if ($LASTEXITCODE -ne 0) {
    Write-Host "  ✗ ERROR: PyInstaller build failed" -ForegroundColor Red
    exit 1
}

if (-not (Test-Path "dist\ByeButAgent.exe")) {
    Write-Host "  ✗ ERROR: Build output not found (dist\ByeButAgent.exe)" -ForegroundColor Red
    exit 1
}

$buildSize = (Get-Item "dist\ByeButAgent.exe").Length / 1MB
Write-Host "  ✓ Build successful: dist\ByeButAgent.exe ($([math]::Round($buildSize, 2)) MB)" -ForegroundColor Green

# ============================================================================
# STEP 4: Read version from version.txt
# ============================================================================
Write-Host "`n[4/8] Reading version information..." -ForegroundColor Yellow

if (-not (Test-Path "version.txt")) {
    Write-Host "  ⚠ version.txt not found, creating with default version 1.0.0" -ForegroundColor Yellow
    "1.0.0" | Out-File -FilePath "version.txt" -Encoding utf8 -NoNewline
}

$version = (Get-Content "version.txt" -Raw).Trim()

if ([string]::IsNullOrWhiteSpace($version)) {
    Write-Host "  ✗ ERROR: version.txt is empty" -ForegroundColor Red
    exit 1
}

# Validate semver format (basic check)
if ($version -notmatch '^\d+\.\d+\.\d+$') {
    Write-Host "  ⚠ WARNING: Version format doesn't match semver (x.y.z): $version" -ForegroundColor Yellow
}

Write-Host "  ✓ Version: $version" -ForegroundColor Green

# ============================================================================
# STEP 5: Rename output with version
# ============================================================================
Write-Host "`n[5/8] Versioning executable..." -ForegroundColor Yellow

$versionedFilename = "ByeButAgent-v$version.exe"
$versionedPath = "dist\$versionedFilename"

# Remove existing versioned file if it exists
if (Test-Path $versionedPath) {
    Remove-Item -Path $versionedPath -Force
}

Copy-Item -Path "dist\ByeButAgent.exe" -Destination $versionedPath

if (-not (Test-Path $versionedPath)) {
    Write-Host "  ✗ ERROR: Failed to create versioned file" -ForegroundColor Red
    exit 1
}

Write-Host "  ✓ Created: $versionedPath" -ForegroundColor Green

# ============================================================================
# STEP 6: Code signing (optional)
# ============================================================================
Write-Host "`n[6/8] Code signing..." -ForegroundColor Yellow

if ($SkipSigning) {
    Write-Host "  ⊘ Skipped (--SkipSigning flag)" -ForegroundColor Gray
} elseif (-not $CertPath -or -not (Test-Path $CertPath)) {
    Write-Host "  ⊘ Skipped (no certificate provided)" -ForegroundColor Gray
    Write-Host "`n  To enable code signing:" -ForegroundColor Yellow
    Write-Host "    .\build-windows.ps1 -CertPath 'path\to\cert.pfx' -CertPassword 'your_password'" -ForegroundColor White
    Write-Host "`n  Or set environment variables:" -ForegroundColor Yellow
    Write-Host "    `$env:CODE_SIGN_CERT_PATH = 'path\to\cert.pfx'" -ForegroundColor White
    Write-Host "    `$env:CODE_SIGN_CERT_PASSWORD = 'your_password'`n" -ForegroundColor White
} else {
    # Check for signtool
    $signtool = Get-Command "signtool.exe" -ErrorAction SilentlyContinue
    
    if (-not $signtool) {
        Write-Host "  ⚠ WARNING: signtool.exe not found in PATH" -ForegroundColor Yellow
        Write-Host "  Install Windows SDK: https://developer.microsoft.com/en-us/windows/downloads/windows-sdk/" -ForegroundColor Yellow
    } else {
        Write-Host "  Signing executable with certificate: $CertPath" -ForegroundColor Gray
        
        $signArgs = @(
            "sign",
            "/f", $CertPath,
            "/p", $CertPassword,
            "/t", "http://timestamp.digicert.com",
            "/fd", "SHA256",
            "/v",
            $versionedPath
        )
        
        & signtool.exe $signArgs
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "  ✓ Executable signed successfully" -ForegroundColor Green
        } else {
            Write-Host "  ✗ WARNING: Code signing failed (exit code: $LASTEXITCODE)" -ForegroundColor Yellow
            Write-Host "  Continuing with unsigned executable..." -ForegroundColor Yellow
        }
    }
}

# ============================================================================
# STEP 7: Upload to Cloudflare R2 (optional)
# ============================================================================
Write-Host "`n[7/8] Uploading to Cloudflare R2..." -ForegroundColor Yellow

if ($SkipUpload) {
    Write-Host "  ⊘ Skipped (--SkipUpload flag)" -ForegroundColor Gray
} else {
    # Check for wrangler CLI
    $wrangler = Get-Command "wrangler" -ErrorAction SilentlyContinue
    
    if (-not $wrangler) {
        Write-Host "  ⊘ Skipped (wrangler CLI not found)" -ForegroundColor Gray
        Write-Host "`n  To enable R2 upload:" -ForegroundColor Yellow
        Write-Host "    npm install -g wrangler" -ForegroundColor White
        Write-Host "    wrangler login" -ForegroundColor White
        Write-Host "`n  Then configure R2 bucket in .env:" -ForegroundColor Yellow
        Write-Host "    R2_BUCKET=byebut-cdn" -ForegroundColor White
        Write-Host "    R2_PUBLIC_BASE_URL=https://cdn.byebut.com`n" -ForegroundColor White
    } else {
        # Get R2 configuration from environment
        $r2Bucket = $env:R2_BUCKET
        $r2PublicUrl = $env:R2_PUBLIC_BASE_URL
        
        if (-not $r2Bucket) {
            Write-Host "  ⚠ WARNING: R2_BUCKET environment variable not set" -ForegroundColor Yellow
            Write-Host "  Skipping upload..." -ForegroundColor Yellow
        } else {
            $r2Key = "installers/$versionedFilename"
            
            Write-Host "  Uploading to: $r2Bucket/$r2Key" -ForegroundColor Gray
            
            wrangler r2 object put "$r2Bucket/$r2Key" --file $versionedPath
            
            if ($LASTEXITCODE -eq 0) {
                Write-Host "  ✓ Upload successful" -ForegroundColor Green
                
                # Construct CDN URL
                if ($r2PublicUrl) {
                    $cdnUrl = "$r2PublicUrl/$r2Key"
                } else {
                    $cdnUrl = "https://your-r2-public-url/$r2Key"
                }
                
                Write-Host "`n  📦 CDN URL: $cdnUrl" -ForegroundColor Cyan
            } else {
                Write-Host "  ✗ WARNING: Upload failed (exit code: $LASTEXITCODE)" -ForegroundColor Yellow
            }
        }
    }
}

# ============================================================================
# STEP 8: Summary
# ============================================================================
Write-Host "`n[8/8] Build Summary" -ForegroundColor Yellow
Write-Host "===================" -ForegroundColor Yellow

$summary = @"

  Version:      $version
  Output:       $versionedPath
  Size:         $([math]::Round($buildSize, 2)) MB
  Signed:       $(if ($SkipSigning -or -not $CertPath) { 'No' } else { 'Yes' })
  Uploaded:     $(if ($SkipUpload) { 'Skipped' } else { 'Attempted' })

"@

Write-Host $summary -ForegroundColor White

# Calculate file hash for verification
$hash = (Get-FileHash -Path $versionedPath -Algorithm SHA256).Hash
Write-Host "  SHA256:       $hash`n" -ForegroundColor Gray

Write-Host "✅ Build process completed successfully!`n" -ForegroundColor Green

# ============================================================================
# Next Steps
# ============================================================================
Write-Host "📋 Next Steps:" -ForegroundColor Cyan
Write-Host "  1. Test the executable: .\$versionedPath" -ForegroundColor White
Write-Host "  2. Verify it starts without console window" -ForegroundColor White
Write-Host "  3. Check system tray for ByeBut icon" -ForegroundColor White
Write-Host "  4. Monitor logs for any startup errors" -ForegroundColor White

if (-not $CertPath -and -not $SkipSigning) {
    Write-Host "  5. Consider code signing for production release" -ForegroundColor Yellow
}

Write-Host "`n"

# Exit with success
exit 0
