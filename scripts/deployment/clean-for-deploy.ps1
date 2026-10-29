# ByeBut - Clean for Deployment Script
# Removes large files and directories before deployment

Write-Host "🧹 Cleaning repository for deployment..." -ForegroundColor Cyan

# Remove node_modules
if (Test-Path "node_modules") {
    Write-Host "Removing node_modules..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force "node_modules"
    Write-Host "✓ node_modules removed" -ForegroundColor Green
}

# Remove Rust target directories
if (Test-Path "rust-sidecar\target") {
    Write-Host "Removing rust-sidecar/target..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force "rust-sidecar\target"
    Write-Host "✓ rust-sidecar/target removed" -ForegroundColor Green
}

if (Test-Path "rust-device-agent\target") {
    Write-Host "Removing rust-device-agent/target..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force "rust-device-agent\target"
    Write-Host "✓ rust-device-agent/target removed" -ForegroundColor Green
}

# Remove build artifacts
if (Test-Path "dist") {
    Write-Host "Removing dist..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force "dist"
    Write-Host "✓ dist removed" -ForegroundColor Green
}

if (Test-Path "build") {
    Write-Host "Removing build..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force "build"
    Write-Host "✓ build removed" -ForegroundColor Green
}

# Remove test artifacts
if (Test-Path "coverage") {
    Write-Host "Removing coverage..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force "coverage"
    Write-Host "✓ coverage removed" -ForegroundColor Green
}

if (Test-Path "playwright-report") {
    Write-Host "Removing playwright-report..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force "playwright-report"
    Write-Host "✓ playwright-report removed" -ForegroundColor Green
}

if (Test-Path "e2e-test-results") {
    Write-Host "Removing e2e-test-results..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force "e2e-test-results"
    Write-Host "✓ e2e-test-results removed" -ForegroundColor Green
}

# Remove Vite cache
if (Test-Path ".vite") {
    Write-Host "Removing .vite cache..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force ".vite"
    Write-Host "✓ .vite cache removed" -ForegroundColor Green
}

# Remove Python cache
Get-ChildItem -Recurse -Filter "__pycache__" -Directory | ForEach-Object {
    Write-Host "Removing $_..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force $_
    Write-Host "✓ Python cache removed" -ForegroundColor Green
}

# Get final size
$finalSize = (Get-ChildItem -Recurse -File | Measure-Object -Property Length -Sum).Sum
$finalSizeMB = [math]::Round($finalSize / 1MB, 2)

Write-Host "`n✅ Cleanup complete!" -ForegroundColor Green
Write-Host "Final repository size: $finalSizeMB MB" -ForegroundColor Cyan
Write-Host "`n📋 Next steps:" -ForegroundColor Yellow
Write-Host "1. git add ." -ForegroundColor White
Write-Host "2. git commit -m 'Clean up for deployment'" -ForegroundColor White
Write-Host "3. git push" -ForegroundColor White
Write-Host "4. GitHub Actions will automatically deploy to Vercel" -ForegroundColor White