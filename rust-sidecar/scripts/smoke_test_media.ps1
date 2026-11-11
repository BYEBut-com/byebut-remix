#!/usr/bin/env pwsh
# smoke_test_media.ps1 — Prueba en vivo de los endpoints de media generation
# Requiere: Rust sidecar corriendo en http://localhost:8080
# Uso: .\smoke_test_media.ps1

param(
    [string]$BaseUrl = "http://localhost:8080/api/v1/media",
    [string]$OutputDir = "$env:TEMP\byebut_smoke_$(Get-Date -Format 'yyyyMMdd_HHmmss')"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

Write-Host "`n=== ByeBut Media Generation Smoke Test ===" -ForegroundColor Cyan
Write-Host "Base URL : $BaseUrl"
Write-Host "Output   : $OutputDir`n"

# ─────────────────────────────────────────
# 1) Capabilities check
# ─────────────────────────────────────────
Write-Host "1/3 GET /capabilities ..." -ForegroundColor Yellow
$caps = Invoke-RestMethod -Uri "$BaseUrl/capabilities" -Method GET -TimeoutSec 10
Write-Host "  Image provider : $($caps.image.provider)"
Write-Host "  Image cost     : $($caps.image.cost_per_image) USD"
Write-Host "  Video codec    : $($caps.video.codec)"
Write-Host "  ffmpeg req     : $($caps.video.ffmpeg_required)"
Write-Host "  ✅ Capabilities OK`n" -ForegroundColor Green

# ─────────────────────────────────────────
# 2) Image generation — PNG real
# ─────────────────────────────────────────
Write-Host "2/3 POST /image/generate (Pollinations FLUX) ..." -ForegroundColor Yellow

$imageBody = @{
    prompt        = "Montevideo barrio sur, rambla al atardecer, colores cálidos, estilo cinematográfico"
    format        = "landscape"
    quality       = "standard"
    model         = "flux"
    style_preset  = "cinematic"
} | ConvertTo-Json

$imgPath = "$OutputDir\test_image.png"

$sw = [System.Diagnostics.Stopwatch]::StartNew()
try {
    Invoke-RestMethod `
        -Uri "$BaseUrl/image/generate" `
        -Method POST `
        -ContentType "application/json" `
        -Body $imageBody `
        -OutFile $imgPath `
        -TimeoutSec 120
    $sw.Stop()

    $size = (Get-Item $imgPath).Length
    # Verificar magic bytes PNG
    $bytes = [System.IO.File]::ReadAllBytes($imgPath)
    $isPng = ($bytes[0] -eq 0x89 -and $bytes[1] -eq 0x50 -and $bytes[2] -eq 0x4E -and $bytes[3] -eq 0x47)
    
    if ($isPng) {
        Write-Host "  File     : $imgPath"
        Write-Host "  Size     : $([math]::Round($size / 1024, 1)) KB"
        Write-Host "  Magic    : PNG ✅"
        Write-Host "  Time     : $($sw.ElapsedMilliseconds)ms"
        Write-Host "  ✅ Image OK`n" -ForegroundColor Green
    } else {
        Write-Host "  ❌ File is not a valid PNG! First bytes: $($bytes[0..3])" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "  ❌ Image generation failed: $_" -ForegroundColor Red
    exit 1
}

# ─────────────────────────────────────────
# 3) Video generation — MP4 real
# ─────────────────────────────────────────
Write-Host "3/3 POST /video/generate (h264 via ffmpeg) ..." -ForegroundColor Yellow

$videoBody = @{
    prompt           = "Montevideo barrio sur, rambla animada, colores vibrantes, dynamic"
    duration_seconds = 3
    fps              = 15
    width            = 854
    height           = 480
} | ConvertTo-Json

$mp4Path = "$OutputDir\test_video.mp4"

$sw2 = [System.Diagnostics.Stopwatch]::StartNew()
try {
    Invoke-RestMethod `
        -Uri "$BaseUrl/video/generate" `
        -Method POST `
        -ContentType "application/json" `
        -Body $videoBody `
        -OutFile $mp4Path `
        -TimeoutSec 120
    $sw2.Stop()

    $sizeMp4 = (Get-Item $mp4Path).Length
    # Verificar: un MP4 válido tiene "ftyp" en los primeros 12 bytes
    $mp4Bytes = [System.IO.File]::ReadAllBytes($mp4Path)
    $hasFtyp = $false
    for ($i = 0; $i -lt [Math]::Min(20, $mp4Bytes.Length - 4); $i++) {
        if ($mp4Bytes[$i] -eq 0x66 -and $mp4Bytes[$i+1] -eq 0x74 -and $mp4Bytes[$i+2] -eq 0x79 -and $mp4Bytes[$i+3] -eq 0x70) {
            $hasFtyp = $true
            break
        }
    }

    if ($hasFtyp -and $sizeMp4 -gt 1000) {
        Write-Host "  File     : $mp4Path"
        Write-Host "  Size     : $([math]::Round($sizeMp4 / 1024, 1)) KB"
        Write-Host "  ftyp box : ✅ (valid MP4)"
        Write-Host "  Time     : $($sw2.ElapsedMilliseconds)ms"
        Write-Host "  ✅ Video OK`n" -ForegroundColor Green
    } else {
        Write-Host "  ❌ MP4 validation failed (size=$sizeMp4, ftyp=$hasFtyp)" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "  ❌ Video generation failed: $_" -ForegroundColor Red
    Write-Host "  → ffmpeg installed? Try: ffmpeg -version" -ForegroundColor Yellow
    exit 1
}

# ─────────────────────────────────────────
# Summary
# ─────────────────────────────────────────
Write-Host "=== TODAS LAS PRUEBAS PASARON ===" -ForegroundColor Green
Write-Host "Archivos generados:"
Write-Host "  📸 Imagen : $imgPath"
Write-Host "  🎬 Video  : $mp4Path"
Write-Host ""
Write-Host "Para abrir:"
Write-Host "  Start-Process '$imgPath'"
Write-Host "  Start-Process '$mp4Path'"
