# ============================================================================
# 🚀 EJECUTAR MIGRACIONES - VERSIÓN AUTOMÁTICA
# ============================================================================

param(
    [string]$ProjectRef = ""
)

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "═══════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  ByeBut - Ejecutor Automático de Migraciones" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

# Ubicar archivo
$scriptDir = Split-Path -Parent $PSCommandPath
$projectRoot = Split-Path -Parent $scriptDir
$migrationFile = Join-Path $projectRoot "supabase\EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql"

if (-not (Test-Path $migrationFile)) {
    Write-Host "❌ Archivo no encontrado: $migrationFile" -ForegroundColor Red
    exit 1
}

Write-Host "✅ Archivo encontrado" -ForegroundColor Green
Write-Host ""

# Copiar SQL al portapapeles
try {
    $sqlContent = Get-Content -Path $migrationFile -Raw
    Set-Clipboard -Value $sqlContent
    Write-Host "✅ SQL copiado al portapapeles" -ForegroundColor Green
    Write-Host "   Líneas: $(($sqlContent -split "`n").Count)" -ForegroundColor Gray
} catch {
    Write-Host "⚠️  No se pudo copiar al portapapeles" -ForegroundColor Yellow
}

Write-Host ""

# Solicitar Project Ref si no está proporcionado
if ([string]::IsNullOrEmpty($ProjectRef)) {
    Write-Host "📋 Necesito tu Project Reference ID de Supabase" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "   Lo encuentras en: https://app.supabase.com" -ForegroundColor Gray
    Write-Host "   Settings → General → Reference ID" -ForegroundColor Gray
    Write-Host ""
    $ProjectRef = Read-Host "   Ingresa tu Project Ref (ej: abcdefghijklmnop)"
    
    if ([string]::IsNullOrEmpty($ProjectRef)) {
        Write-Host ""
        Write-Host "❌ Project Ref es requerido" -ForegroundColor Red
        exit 1
    }
}

Write-Host ""
Write-Host "✅ Usando proyecto: $ProjectRef" -ForegroundColor Green
Write-Host ""

# Abrir páginas en el navegador
Write-Host "🌐 Abriendo páginas de Supabase..." -ForegroundColor Cyan
Write-Host ""

# 1. Página de backup
$backupUrl = "https://app.supabase.com/project/$ProjectRef/settings/database"
Write-Host "   1. Backups: $backupUrl" -ForegroundColor White
Start-Process $backupUrl

Start-Sleep -Seconds 2

# 2. SQL Editor
$sqlEditorUrl = "https://app.supabase.com/project/$ProjectRef/sql/new"
Write-Host "   2. SQL Editor: $sqlEditorUrl" -ForegroundColor White
Start-Process $sqlEditorUrl

Write-Host ""
Write-Host "═══════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  INSTRUCCIONES" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

Write-Host "PASO 1: En la página de BACKUPS que se abrió:" -ForegroundColor Yellow
Write-Host "   • Scroll down a 'Database Backups'" -ForegroundColor White
Write-Host "   • Click 'Back up now'" -ForegroundColor White
Write-Host "   • Espera confirmación (~30 seg)" -ForegroundColor White
Write-Host ""

Write-Host "PASO 2: En el SQL EDITOR que se abrió:" -ForegroundColor Yellow
Write-Host "   • Pega el SQL (Ctrl+V)" -ForegroundColor White
Write-Host "     [Ya está en tu portapapeles]" -ForegroundColor Gray
Write-Host "   • Click 'Run' o presiona Ctrl+Enter" -ForegroundColor White
Write-Host "   • Espera 30-60 segundos" -ForegroundColor White
Write-Host ""

Write-Host "PASO 3: Verifica estos mensajes de éxito:" -ForegroundColor Yellow
Write-Host "   ✅ Verificación de tablas completada" -ForegroundColor Green
Write-Host "   ✅ MIGRACIÓN 1 COMPLETADA" -ForegroundColor Green
Write-Host "   ✅ MIGRACIÓN 2 COMPLETADA" -ForegroundColor Green
Write-Host "   🚀 ¡Migraciones completadas!" -ForegroundColor Green
Write-Host ""

Write-Host "═══════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""
Write-Host "📄 Archivo de migración:" -ForegroundColor White
Write-Host "   $migrationFile" -ForegroundColor Cyan
Write-Host ""
Write-Host "📚 Documentación completa:" -ForegroundColor White
Write-Host "   $projectRoot\URGENT_MIGRATIONS_2026-09-01.md" -ForegroundColor Cyan
Write-Host ""
Write-Host "✅ Listo para ejecutar!" -ForegroundColor Green
Write-Host ""
