# PowerShell Script to Reorganize Energy Discovery Modules

$RUST_SIDECAR = "c:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar\src\modules"
$ENERGY_DISCOVERY_V1 = "$RUST_SIDECAR\energy_discovery.rs"
$ENERGY_DISCOVERY_V2 = "$RUST_SIDECAR\energy_discovery_v2.rs"
$PHYSICS_SIM = "$RUST_SIDECAR\physics_simulation.rs"

Write-Host "=== REORGANIZING ENERGY DISCOVERY MODULES ===" -ForegroundColor Cyan

# 1. Check files
Write-Host "`n[1/5] Checking files..."
$files = @($ENERGY_DISCOVERY_V1, $ENERGY_DISCOVERY_V2, $PHYSICS_SIM)
foreach ($file in $files) {
    if (Test-Path $file) {
        $size = (Get-Item $file).Length
        Write-Host "OK: $(Split-Path -Leaf $file) - $($size / 1KB)KB" -ForegroundColor Green
    } else {
        Write-Host "FAIL: $(Split-Path -Leaf $file) - NOT FOUND" -ForegroundColor Red
    }
}

# 2. Re-enable modules
Write-Host "`n[2/5] Re-enabling modules in mod.rs..."
$mod_rs = "$RUST_SIDECAR\mod.rs"
$mod_content = Get-Content $mod_rs -Raw

# Disable v2 (scaffolding only)
$mod_content = $mod_content -replace 'pub mod energy_discovery_v2;', '// pub mod energy_discovery_v2; // Scaffolding'
# Enable v1
$mod_content = $mod_content -replace '// pub mod energy_discovery;', 'pub mod energy_discovery;'
$mod_content = $mod_content -replace '// pub mod physics_simulation;', 'pub mod physics_simulation;'

Set-Content $mod_rs $mod_content
Write-Host "OK: mod.rs updated" -ForegroundColor Green

# 3. Status
Write-Host "`n[3/5] Module enablement complete"
Write-Host "Next: cargo check" -ForegroundColor Yellow

Write-Host "`n=== READY ===" -ForegroundColor Cyan
