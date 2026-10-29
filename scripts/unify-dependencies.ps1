# Script para unificar dependencias en todos los sidecars
$baseDir = "C:\Users\byebu\Desktop\ByeBut Remix"

$sidecars = @(
    "rust-sidecar",
    "rust-sidecar-core",
    "rust-autonomous-sidecar",
    "rust-prediction-sidecar",
    "rust-media-sidecar",
    "rust-dev-core-gateway",
    "rust-game-dev-sidecar",
    "rust-shared-modules"
)

foreach ($sidecar in $sidecars) {
    $cargoPath = Join-Path $baseDir $sidecar "Cargo.toml"
    if (Test-Path $cargoPath) {
        Write-Host "Actualizando $sidecar..."
        $content = Get-Content $cargoPath -Raw
        
        # Reemplazar versiones unificadas
        $content = $content -replace 'tokio = \{ version = "1\.\d+', features = \["full"\] \}', 'tokio = { version = "1.42", features = ["full"] }'
        $content = $content -replace 'tokio = \{ version = "1\.\d+"', features = \["full"\] \}', 'tokio = { version = "1.42", features = ["full"] }'
        $content = $content -replace 'sqlx = \{ version = "0\.7"', 'sqlx = { version = "0.8"'
        $content = $content -replace 'lru = "0\.8"', 'lru = "0.12"'
        $content = $content -replace 'reqwest = \{ version = "0\.11"', 'reqwest = { version = "0.12"'
        
        Set-Content $cargoPath -Value $content -NoNewline
    }
}

Write-Host "Dependencias unificadas exitosamente."
