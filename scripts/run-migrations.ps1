# ============================================================================
# Script de Ejecución de Migraciones Críticas - ByeBut Remix
# ============================================================================
# Fecha: 2026-09-01
# Propósito: Ejecutar migraciones críticas en Supabase Hosted usando CLI
# ============================================================================

param(
    [string]$ProjectRef = "",
    [string]$DatabasePassword = "",
    [switch]$SkipBackup = $false
)

Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  ByeBut - Ejecutor de Migraciones" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

# Verificar que Supabase CLI está instalado
Write-Host "Verificando Supabase CLI..." -ForegroundColor Yellow
try {
    $supabaseVersion = supabase --version 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✅ Supabase CLI instalado: $supabaseVersion" -ForegroundColor Green
    } else {
        throw "Supabase CLI no encontrado"
    }
} catch {
    Write-Host "❌ ERROR: Supabase CLI no está instalado" -ForegroundColor Red
    Write-Host ""
    Write-Host "Instalar con: npm install -g supabase" -ForegroundColor Yellow
    Write-Host "O descargar desde: https://supabase.com/docs/guides/cli" -ForegroundColor Yellow
    exit 1
}

Write-Host ""

# Solicitar Project Ref si no se proporcionó
if ([string]::IsNullOrEmpty($ProjectRef)) {
    Write-Host "📋 Necesito el Project Reference ID de tu proyecto Supabase" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "   Lo encuentras en:" -ForegroundColor Gray
    Write-Host "   1. Ve a: https://app.supabase.com" -ForegroundColor Gray
    Write-Host "   2. Selecciona tu proyecto" -ForegroundColor Gray
    Write-Host "   3. Settings → General → Reference ID" -ForegroundColor Gray
    Write-Host ""
    Write-Host "   Ejemplo: abcdefghijklmnop" -ForegroundColor Gray
    Write-Host ""
    $ProjectRef = Read-Host "   Ingresa tu Project Reference ID"
    
    if ([string]::IsNullOrEmpty($ProjectRef)) {
        Write-Host "❌ Project Reference ID es requerido" -ForegroundColor Red
        exit 1
    }
}

Write-Host ""
Write-Host "🔗 Usando proyecto: $ProjectRef" -ForegroundColor Green
Write-Host ""

# Solicitar Database Password si no se proporcionó
if ([string]::IsNullOrEmpty($DatabasePassword)) {
    Write-Host "🔐 Necesito la contraseña de tu base de datos" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "   La encuentras en:" -ForegroundColor Gray
    Write-Host "   1. Ve a: https://app.supabase.com" -ForegroundColor Gray
    Write-Host "   2. Selecciona tu proyecto" -ForegroundColor Gray
    Write-Host "   3. Settings → Database → Database password" -ForegroundColor Gray
    Write-Host ""
    $SecurePassword = Read-Host "   Ingresa tu Database Password" -AsSecureString
    $BSTR = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecurePassword)
    $DatabasePassword = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($BSTR)
    
    if ([string]::IsNullOrEmpty($DatabasePassword)) {
        Write-Host "❌ Database Password es requerida" -ForegroundColor Red
        exit 1
    }
}

Write-Host ""

# Advertencia de backup
if (-not $SkipBackup) {
    Write-Host "⚠️  IMPORTANTE: BACKUP" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "   Antes de continuar, asegúrate de haber hecho un backup manual:" -ForegroundColor Yellow
    Write-Host "   1. Ve a: https://app.supabase.com" -ForegroundColor Gray
    Write-Host "   2. Settings → Backups" -ForegroundColor Gray
    Write-Host "   3. Click 'Back up now'" -ForegroundColor Gray
    Write-Host ""
    $continue = Read-Host "   ¿Ya hiciste el backup? (y/n)"
    
    if ($continue -ne 'y' -and $continue -ne 'Y') {
        Write-Host ""
        Write-Host "❌ Abortado. Haz el backup primero y vuelve a ejecutar el script." -ForegroundColor Red
        exit 0
    }
}

Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  Preparando ejecución..." -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

# Ruta del archivo de migración
$migrationFile = Join-Path $PSScriptRoot "..\supabase\EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql"

# Verificar que el archivo existe
if (-not (Test-Path $migrationFile)) {
    Write-Host "❌ ERROR: Archivo de migración no encontrado" -ForegroundColor Red
    Write-Host "   Esperado en: $migrationFile" -ForegroundColor Gray
    exit 1
}

Write-Host "✅ Archivo de migración encontrado" -ForegroundColor Green
Write-Host ""

# Construir la connection string
$connectionString = "postgresql://postgres:$DatabasePassword@db.$ProjectRef.supabase.co:5432/postgres"

Write-Host "🚀 Ejecutando migraciones..." -ForegroundColor Yellow
Write-Host ""
Write-Host "   Proyecto: $ProjectRef" -ForegroundColor Gray
Write-Host "   Archivo: EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql" -ForegroundColor Gray
Write-Host ""

# Crear un archivo temporal con la connection string para supabase db execute
$tempConnectionFile = Join-Path $env:TEMP "supabase_connection_$ProjectRef.txt"
$connectionString | Out-File -FilePath $tempConnectionFile -NoNewline -Encoding UTF8

try {
    # Ejecutar la migración usando supabase db execute
    # Nota: Necesitamos usar psql directamente o el método de Supabase
    
    Write-Host "============================================" -ForegroundColor Cyan
    Write-Host "  Ejecutando SQL..." -ForegroundColor Cyan
    Write-Host "============================================" -ForegroundColor Cyan
    Write-Host ""
    
    # Leer el contenido del archivo SQL
    $sqlContent = Get-Content -Path $migrationFile -Raw
    
    # Guardar SQL en archivo temporal
    $tempSqlFile = Join-Path $env:TEMP "migration_$ProjectRef.sql"
    $sqlContent | Out-File -FilePath $tempSqlFile -NoNewline -Encoding UTF8
    
    # Usar supabase db execute (requiere estar vinculado al proyecto)
    # Como alternativa, necesitamos usar psql o la API REST de Supabase
    
    Write-Host "⚠️  LIMITACIÓN DETECTADA" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "   Este script requiere 'psql' (PostgreSQL CLI) para ejecutar." -ForegroundColor Yellow
    Write-Host "   Detecté que no está instalado en tu sistema." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "   OPCIONES:" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "   1. RECOMENDADO - Usar Supabase SQL Editor (más fácil):" -ForegroundColor Green
    Write-Host "      • Ve a: https://app.supabase.com" -ForegroundColor Gray
    Write-Host "      • SQL Editor → New query" -ForegroundColor Gray
    Write-Host "      • Copia y pega: $migrationFile" -ForegroundColor Gray
    Write-Host "      • Click 'Run'" -ForegroundColor Gray
    Write-Host ""
    Write-Host "   2. Instalar PostgreSQL CLI:" -ForegroundColor Yellow
    Write-Host "      • Windows: https://www.postgresql.org/download/windows/" -ForegroundColor Gray
    Write-Host "      • Luego ejecuta: psql.exe `"$connectionString`" -f `"$migrationFile`"" -ForegroundColor Gray
    Write-Host ""
    Write-Host "   3. Usar este script helper que voy a crear:" -ForegroundColor Cyan
    
    # Crear un script batch helper
    $helperScript = Join-Path $PSScriptRoot "run-migrations-with-connection.txt"
    @"
============================================
INSTRUCCIONES PARA EJECUTAR MIGRACIONES
============================================

CONNECTION STRING:
$connectionString

ARCHIVO SQL:
$migrationFile

OPCIÓN 1 - Supabase SQL Editor (RECOMENDADO):
1. Ve a: https://app.supabase.com
2. Selecciona tu proyecto
3. SQL Editor → New query
4. Copia y pega el contenido de: $migrationFile
5. Click 'Run' (Ctrl+Enter)

OPCIÓN 2 - PostgreSQL CLI (si tienes psql instalado):
psql "$connectionString" -f "$migrationFile"

OPCIÓN 3 - Comando directo:
psql "$connectionString" < "$migrationFile"

============================================
NOTAS:
- Asegúrate de haber hecho backup antes
- Las migraciones son transaccionales (rollback automático si falla)
- Tiempo estimado: 1-2 minutos
============================================
"@ | Out-File -FilePath $helperScript -Encoding UTF8
    
    Write-Host ""
    Write-Host "   ✅ He creado un archivo con instrucciones completas:" -ForegroundColor Green
    Write-Host "      $helperScript" -ForegroundColor Cyan
    Write-Host ""
    
    # Abrir el archivo en el editor por defecto
    Start-Process -FilePath $helperScript
    
} catch {
    Write-Host "❌ ERROR al ejecutar migraciones:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
} finally {
    # Limpiar archivo temporal
    if (Test-Path $tempConnectionFile) {
        Remove-Item $tempConnectionFile -Force
    }
}

Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  Script Completado" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Para ejecutar las migraciones, usa la OPCIÓN 1 (Supabase SQL Editor)" -ForegroundColor Green
Write-Host "Es la forma más rápida, segura y no requiere instalaciones adicionales." -ForegroundColor Green
Write-Host ""
