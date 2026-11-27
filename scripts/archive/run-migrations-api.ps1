# ============================================================================
# Script de Ejecución de Migraciones vía API REST - ByeBut Remix
# ============================================================================
# Fecha: 2026-09-01
# Propósito: Ejecutar migraciones usando la API REST de Supabase
# Requiere: Service Role Key (admin access)
# ============================================================================

param(
    [string]$ProjectRef = "",
    [string]$ServiceRoleKey = "",
    [switch]$SkipBackup = $false
)

Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  ByeBut - Ejecutor de Migraciones (API)" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

# Solicitar Project Ref
if ([string]::IsNullOrEmpty($ProjectRef)) {
    Write-Host "📋 Project Reference ID:" -ForegroundColor Yellow
    Write-Host "   (Settings → General → Reference ID)" -ForegroundColor Gray
    Write-Host ""
    $ProjectRef = Read-Host "   Ingresa tu Project Ref"
    
    if ([string]::IsNullOrEmpty($ProjectRef)) {
        Write-Host "❌ Project Ref es requerido" -ForegroundColor Red
        exit 1
    }
}

# Solicitar Service Role Key
if ([string]::IsNullOrEmpty($ServiceRoleKey)) {
    Write-Host ""
    Write-Host "🔐 Service Role Key:" -ForegroundColor Yellow
    Write-Host "   (Settings → API → service_role key - secret)" -ForegroundColor Gray
    Write-Host ""
    $SecureKey = Read-Host "   Ingresa tu Service Role Key" -AsSecureString
    $BSTR = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecureKey)
    $ServiceRoleKey = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($BSTR)
    
    if ([string]::IsNullOrEmpty($ServiceRoleKey)) {
        Write-Host "❌ Service Role Key es requerida" -ForegroundColor Red
        exit 1
    }
}

Write-Host ""
Write-Host "🔗 Proyecto: $ProjectRef" -ForegroundColor Green
Write-Host ""

# Advertencia de backup
if (-not $SkipBackup) {
    Write-Host "⚠️  IMPORTANTE: ¿Hiciste backup?" -ForegroundColor Yellow
    Write-Host ""
    $continue = Read-Host "   Continuar? (y/n)"
    
    if ($continue -ne 'y' -and $continue -ne 'Y') {
        Write-Host "❌ Abortado" -ForegroundColor Red
        exit 0
    }
}

Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  Ejecutando Migraciones..." -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

# Leer el archivo SQL
$migrationFile = Join-Path $PSScriptRoot "..\supabase\EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql"

if (-not (Test-Path $migrationFile)) {
    Write-Host "❌ Archivo no encontrado: $migrationFile" -ForegroundColor Red
    exit 1
}

$sqlContent = Get-Content -Path $migrationFile -Raw

# Endpoint de la API
$apiUrl = "https://$ProjectRef.supabase.co/rest/v1/rpc/exec_sql"

# Headers
$headers = @{
    "apikey" = $ServiceRoleKey
    "Authorization" = "Bearer $ServiceRoleKey"
    "Content-Type" = "application/json"
    "Prefer" = "return=representation"
}

# Body (el SQL a ejecutar)
$body = @{
    query = $sqlContent
} | ConvertTo-Json

try {
    Write-Host "🚀 Enviando SQL a Supabase..." -ForegroundColor Yellow
    Write-Host ""
    
    # NOTA: La API REST de Supabase NO tiene un endpoint directo para ejecutar SQL arbitrario
    # Solo permite llamar a funciones RPC que existan en la base de datos
    
    Write-Host "⚠️  LIMITACIÓN DE API" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "   La API REST de Supabase no permite ejecutar SQL arbitrario directamente." -ForegroundColor Yellow
    Write-Host "   Solo permite llamar a funciones PostgreSQL existentes (RPC)." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "   SOLUCIÓN MÁS SIMPLE:" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "   1. Ve a: https://app.supabase.com/project/$ProjectRef/sql" -ForegroundColor Green
    Write-Host "   2. Crea 'New query'" -ForegroundColor Green
    Write-Host "   3. Copia el contenido de:" -ForegroundColor Green
    Write-Host "      $migrationFile" -ForegroundColor Cyan
    Write-Host "   4. Click 'Run' (Ctrl+Enter)" -ForegroundColor Green
    Write-Host ""
    Write-Host "   ✅ Tiempo: 2 minutos" -ForegroundColor Green
    Write-Host "   ✅ No requiere instalaciones" -ForegroundColor Green
    Write-Host "   ✅ Más seguro (visual feedback)" -ForegroundColor Green
    Write-Host ""
    
    # Abrir el navegador directamente a SQL Editor
    $sqlEditorUrl = "https://app.supabase.com/project/$ProjectRef/sql"
    Write-Host "🌐 Abriendo SQL Editor en tu navegador..." -ForegroundColor Yellow
    Start-Process $sqlEditorUrl
    
    Write-Host ""
    Write-Host "También he copiado la ruta del archivo al portapapeles:" -ForegroundColor Gray
    Set-Clipboard -Value $migrationFile
    
} catch {
    Write-Host "❌ ERROR:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  Instrucciones Finales" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "1. El SQL Editor debería estar abierto en tu navegador" -ForegroundColor White
Write-Host "2. Click en 'New query'" -ForegroundColor White
Write-Host "3. Abre el archivo (la ruta está en tu portapapeles):" -ForegroundColor White
Write-Host "   Ctrl+V para pegar: $migrationFile" -ForegroundColor Cyan
Write-Host "4. Copia TODO el contenido del archivo (Ctrl+A, Ctrl+C)" -ForegroundColor White
Write-Host "5. Pega en el SQL Editor (Ctrl+V)" -ForegroundColor White
Write-Host "6. Click 'Run' o presiona Ctrl+Enter" -ForegroundColor White
Write-Host ""
Write-Host "Verás mensajes como:" -ForegroundColor Gray
Write-Host "  ✅ Verificación de tablas completada" -ForegroundColor Green
Write-Host "  ✅ MIGRACIÓN 1 COMPLETADA" -ForegroundColor Green
Write-Host "  ✅ MIGRACIÓN 2 COMPLETADA" -ForegroundColor Green
Write-Host ""
