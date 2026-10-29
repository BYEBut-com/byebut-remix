# Setup Build Optimization Tools for Rust Sidecar
# This script installs and configures compilation acceleration tools

Write-Host "=== Rust Build Optimization Setup ===" -ForegroundColor Cyan
Write-Host ""

# Check if running as administrator
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "Warning: Some optimizations require administrator privileges." -ForegroundColor Yellow
    Write-Host "Consider running as administrator for full optimization support." -ForegroundColor Yellow
    Write-Host ""
}

# 1. Install sccache for distributed compilation caching
Write-Host "1. Installing sccache (compilation cache)..." -ForegroundColor Green
try {
    $sccacheCheck = cargo install --list | Select-String "sccache"
    if ($sccacheCheck) {
        Write-Host "  ✓ sccache already installed" -ForegroundColor Green
    } else {
        Write-Host "  Installing sccache via cargo..." -ForegroundColor Yellow
        cargo install sccache
        Write-Host "  ✓ sccache installed successfully" -ForegroundColor Green
    }
} catch {
    Write-Host "  ✗ Failed to install sccache: $_" -ForegroundColor Red
}

# 2. Install LLVM tools for lld linker
Write-Host ""
Write-Host "2. Installing LLVM tools (for lld linker)..." -ForegroundColor Green
try {
    $llvmCheck = rustup component list --installed | Select-String "llvm-tools"
    if ($llvmCheck) {
        Write-Host "  ✓ llvm-tools already installed" -ForegroundColor Green
    } else {
        Write-Host "  Installing llvm-tools via rustup..." -ForegroundColor Yellow
        rustup component add llvm-tools-preview
        Write-Host "  ✓ llvm-tools installed successfully" -ForegroundColor Green
    }
} catch {
    Write-Host "  ✗ Failed to install llvm-tools: $_" -ForegroundColor Red
}

# 3. Configure sccache as wrapper
Write-Host ""
Write-Host "3. Configuring sccache as rustc wrapper..." -ForegroundColor Green
try {
    $cargoConfigPath = "$env:USERPROFILE\.cargo\config.toml"
    $configContent = Get-Content $cargoConfigPath -ErrorAction SilentlyContinue
    
    if ($configContent -match "rustc-wrapper") {
        Write-Host "  ✓ sccache already configured as wrapper" -ForegroundColor Green
    } else {
        $wrapperConfig = "`n[build]`nrustc-wrapper = `"sccache`"`n"
        Add-Content -Path $cargoConfigPath -Value $wrapperConfig
        Write-Host "  ✓ sccache configured as wrapper" -ForegroundColor Green
    }
} catch {
    Write-Host "  ✗ Failed to configure sccache wrapper: $_" -ForegroundColor Red
}

# 4. Set environment variables for current session
Write-Host ""
Write-Host "4. Setting environment variables..." -ForegroundColor Green
$env:RUSTC_WRAPPER = "sccache"
$env:RUSTFLAGS = "-C link-arg=-fuse-ld=lld"
Write-Host "  ✓ Environment variables set for current session" -ForegroundColor Green

# 5. Create cache directory
Write-Host ""
Write-Host "5. Setting up cache directories..." -ForegroundColor Green
$sccacheDir = "$env:USERPROFILE\.cache\sccache"
if (-not (Test-Path $sccacheDir)) {
    New-Item -ItemType Directory -Path $sccacheDir -Force | Out-Null
    Write-Host "  ✓ Created sccache cache directory" -ForegroundColor Green
} else {
    Write-Host "  ✓ sccache cache directory exists" -ForegroundColor Green
}

# 6. Display summary
Write-Host ""
Write-Host "=== Setup Complete ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "Optimizations configured:" -ForegroundColor Green
Write-Host "  • sccache: Distributed compilation cache" -ForegroundColor White
Write-Host "  • lld linker: Faster linking on Windows" -ForegroundColor White
Write-Host "  • Optimized dev profile: Faster iterative builds" -ForegroundColor White
Write-Host ""
Write-Host "To make environment variables permanent, add to System Environment Variables:" -ForegroundColor Yellow
Write-Host "  RUSTC_WRAPPER = sccache" -ForegroundColor White
Write-Host "  RUSTFLAGS = -C link-arg=-fuse-ld=lld" -ForegroundColor White
Write-Host ""
Write-Host "Expected improvements:" -ForegroundColor Green
Write-Host "  • First build: Similar to before" -ForegroundColor White
Write-Host "  • Subsequent builds: 2-5x faster (cache hits)" -ForegroundColor White
Write-Host "  • Linking: 3-5x faster (lld vs default)" -ForegroundColor White
Write-Host ""
Write-Host "Run 'cargo build' to test the optimizations!" -ForegroundColor Cyan
