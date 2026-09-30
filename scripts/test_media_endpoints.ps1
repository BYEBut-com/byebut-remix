# Test script para Media Generation API
# Prueba endpoints de imagen y video en Rust Sidecar

$ErrorActionPreference = "Stop"

Write-Host "🧪 Testeando Media Generation API en Rust Sidecar" -ForegroundColor Cyan
Write-Host ""

# Verificar que el sidecar está corriendo
$baseUrl = "http://localhost:8080"
Write-Host "📡 Verificando que el sidecar está corriendo en $baseUrl..." -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "$baseUrl/api/v1/health" -Method Get -TimeoutSec 5
    Write-Host "✅ Sidecar está corriendo" -ForegroundColor Green
} catch {
    Write-Host "❌ El sidecar no está corriendo. Inícialo con: cd rust-sidecar && cargo run" -ForegroundColor Red
    exit 1
}

# Test 1: Capabilities
Write-Host ""
Write-Host "📋 Test 1: GET /api/v1/media/capabilities" -ForegroundColor Yellow
try {
    $caps = Invoke-RestMethod -Uri "$baseUrl/api/v1/media/capabilities" -Method Get
    Write-Host "✅ Capabilities obtenidas:" -ForegroundColor Green
    Write-Host "   Imagen: $($caps.image.provider), modelos: $($caps.image.models -join ', ')" -ForegroundColor Gray
    Write-Host "   Video: $($caps.video.provider), codec: $($caps.video.codec)" -ForegroundColor Gray
} catch {
    Write-Host "❌ Falló: $_" -ForegroundColor Red
}

# Test 2: Generar imagen
Write-Host ""
Write-Host "🎨 Test 2: POST /api/v1/media/image/generate" -ForegroundColor Yellow
$imageBody = @{
    prompt = "A beautiful sunset over the ocean, cinematic, high quality"
    format = "square"
    quality = "standard"
    model = "flux"
    style_preset = "marketing"
} | ConvertTo-Json

try {
    $start = Get-Date
    $imageResponse = Invoke-RestMethod -Uri "$baseUrl/api/v1/media/image/generate" -Method Post -Body $imageBody -ContentType "application/json" -ResponseHeadersVariable responseHeaders
    $elapsed = ((Get-Date) - $start).TotalSeconds

    # Guardar imagen
    $imagePath = "$PSScriptRoot\test_output.png"
    [System.IO.File]::WriteAllBytes($imagePath, $imageResponse)
    Write-Host "✅ Imagen generada en ${elapsed}s: $imagePath" -ForegroundColor Green
    Write-Host "   Tamaño: $([System.IO.File]::ReadAllBytes($imagePath).Length) bytes" -ForegroundColor Gray
} catch {
    Write-Host "❌ Falló: $_" -ForegroundColor Red
}

# Test 3: Generar video
Write-Host ""
Write-Host "🎬 Test 3: POST /api/v1/media/video/generate" -ForegroundColor Yellow
$videoBody = @{
    prompt = "Abstract flowing blue waves with particles"
    duration_seconds = 3
    fps = 15
    width = 854
    height = 480
} | ConvertTo-Json

try {
    $start = Get-Date
    $videoResponse = Invoke-RestMethod -Uri "$baseUrl/api/v1/media/video/generate" -Method Post -Body $videoBody -ContentType "application/json" -ResponseHeadersVariable responseHeaders
    $elapsed = ((Get-Date) - $start).TotalSeconds

    # Guardar video
    $videoPath = "$PSScriptRoot\test_output.mp4"
    [System.IO.File]::WriteAllBytes($videoPath, $videoResponse)
    Write-Host "✅ Video generado en ${elapsed}s: $videoPath" -ForegroundColor Green
    Write-Host "   Tamaño: $([System.IO.File]::ReadAllBytes($videoPath).Length) bytes" -ForegroundColor Gray
} catch {
    Write-Host "❌ Falló: $_" -ForegroundColor Red
}

Write-Host ""
Write-Host "🎉 Tests completados" -ForegroundColor Cyan
