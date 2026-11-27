# ============================================================================
# 🚀 EJECUTAR MIGRACIONES CRÍTICAS - ByeBut Remix
# ============================================================================
# Script automático que te guía para ejecutar las migraciones en Supabase
# Fecha: 2026-09-01
# ============================================================================

param(
    [string]$ProjectRef = ""
)

# Colores y formato
$host.UI.RawUI.WindowTitle = "ByeBut - Ejecutor de Migraciones"

function Write-Step {
    param([string]$Message, [string]$Color = "Cyan")
    Write-Host ""
    Write-Host "═══════════════════════════════════════════" -ForegroundColor $Color
    Write-Host "  $Message" -ForegroundColor $Color
    Write-Host "═══════════════════════════════════════════" -ForegroundColor $Color
    Write-Host ""
}

function Write-Info {
    param([string]$Message)
    Write-Host "ℹ️  $Message" -ForegroundColor White
}

function Write-Success {
    param([string]$Message)
    Write-Host "✅ $Message" -ForegroundColor Green
}

function Write-Warning {
    param([string]$Message)
    Write-Host "⚠️  $Message" -ForegroundColor Yellow
}

function Write-Error {
    param([string]$Message)
    Write-Host "❌ $Message" -ForegroundColor Red
}

Clear-Host

Write-Step "ByeBut - Asistente de Migraciones Críticas" "Cyan"

Write-Info "Este script te guiará para ejecutar 2 migraciones críticas en Supabase:"
Write-Host ""
Write-Host "  1. Fix verification_codes FK (P1 - HIGH)" -ForegroundColor Yellow
Write-Host "  2. Fix DPA audit trigger (P0 - CRITICAL)" -ForegroundColor Red
Write-Host ""
Write-Info "Tiempo estimado: 5 minutos"
Write-Host ""

# Pausa para leer
Read-Host "Presiona Enter para continuar"

# ============================================================================
# PASO 1: Verificar archivo de migración
# ============================================================================

Write-Step "PASO 1: Verificando archivo de migración" "Green"

$scriptDir = Split-Path -Parent $PSCommandPath
$projectRoot = Split-Path -Parent $scriptDir
$migrationFile = Join-Path $projectRoot "supabase\EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql"

if (Test-Path $migrationFile) {
    Write-Success "Archivo encontrado: EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql"
    Write-Host ""
    Write-Info "Ruta completa:"
    Write-Host "  $migrationFile" -ForegroundColor Cyan
} else {
    Write-Error "Archivo no encontrado en:"
    Write-Host "  $migrationFile" -ForegroundColor Red
    Write-Host ""
    Write-Warning "Verifica que estás ejecutando el script desde la raíz del proyecto"
    exit 1
}

Write-Host ""
Read-Host "Presiona Enter para continuar"

# ============================================================================
# PASO 2: Copiar SQL al portapapeles
# ============================================================================

Write-Step "PASO 2: Copiando SQL al portapapeles" "Green"

try {
    $sqlContent = Get-Content -Path $migrationFile -Raw
    Set-Clipboard -Value $sqlContent
    Write-Success "SQL copiado al portapapeles (Ctrl+V para pegar)"
    Write-Host ""
    Write-Info "Tamaño del archivo: $($sqlContent.Length) caracteres"
    Write-Info "Líneas de código: $(($sqlContent -split "`n").Count)"
} catch {
    Write-Error "No se pudo copiar al portapapeles"
    Write-Host "  Error: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host ""
    Write-Warning "Puedes abrir el archivo manualmente:"
    Write-Host "  $migrationFile" -ForegroundColor Cyan
}

Write-Host ""
Read-Host "Presiona Enter para continuar"

# ============================================================================
# PASO 3: Solicitar Project Reference
# ============================================================================

Write-Step "PASO 3: Configuración de Supabase" "Green"

if ([string]::IsNullOrEmpty($ProjectRef)) {
    Write-Info "Necesito tu Project Reference ID"
    Write-Host ""
    Write-Host "  ¿Dónde lo encuentro?" -ForegroundColor Gray
    Write-Host "  1. Ve a: https://app.supabase.com" -ForegroundColor Gray
    Write-Host "  2. Selecciona tu proyecto ByeBut" -ForegroundColor Gray
    Write-Host "  3. Settings → General → Reference ID" -ForegroundColor Gray
    Write-Host ""
    Write-Host "  Ejemplo: abcdefghijklmnop" -ForegroundColor DarkGray
    Write-Host ""
    
    $ProjectRef = Read-Host "  Ingresa tu Project Reference ID"
    
    if ([string]::IsNullOrEmpty($ProjectRef)) {
        Write-Error "Project Reference ID es requerido"
        exit 1
    }
}

Write-Success "Usando proyecto: $ProjectRef"
Write-Host ""

# ============================================================================
# PASO 4: Advertencia de Backup
# ============================================================================

Write-Step "PASO 4: Verificación de Backup" "Yellow"

Write-Warning "IMPORTANTE: Debes hacer un backup ANTES de continuar"
Write-Host ""
Write-Info "Pasos para hacer backup:"
Write-Host "  1. Ve a: https://app.supabase.com/project/$ProjectRef/settings/database" -ForegroundColor Cyan
Write-Host "  2. Scroll down a 'Database Backups'" -ForegroundColor White
Write-Host "  3. Click en 'Back up now'" -ForegroundColor White
Write-Host "  4. Espera la confirmación (30 segundos aprox.)" -ForegroundColor White
Write-Host ""

# Abrir la página de backups
$backupUrl = "https://app.supabase.com/project/$ProjectRef/settings/database"
Write-Info "Abriendo página de backups en tu navegador..."
Start-Sleep -Seconds 1
Start-Process $backupUrl

Write-Host ""
$hasBackup = Read-Host "¿Ya hiciste el backup? (y/n)"

if ($hasBackup -ne 'y' -and $hasBackup -ne 'Y' -and $hasBackup -ne 's' -and $hasBackup -ne 'S') {
    Write-Host ""
    Write-Error "Abortado por seguridad"
    Write-Warning "Haz el backup y vuelve a ejecutar este script"
    Write-Host ""
    exit 0
}

Write-Success "Backup confirmado"
Write-Host ""
Read-Host "Presiona Enter para abrir el SQL Editor"

# ============================================================================
# PASO 5: Abrir SQL Editor
# ============================================================================

Write-Step "PASO 5: Abriendo SQL Editor" "Green"

$sqlEditorUrl = "https://app.supabase.com/project/$ProjectRef/sql/new"
Write-Info "Abriendo SQL Editor en tu navegador..."
Start-Sleep -Seconds 1
Start-Process $sqlEditorUrl

Write-Host ""
Write-Success "SQL Editor abierto"
Write-Host ""

# ============================================================================
# PASO 6: Instrucciones finales
# ============================================================================

Write-Step "PASO 6: Ejecutar en SQL Editor" "Cyan"

Write-Info "Sigue estos pasos en el SQL Editor que se abrió:"
Write-Host ""
Write-Host "  1️⃣  Verás un editor vacío" -ForegroundColor White
Write-Host ""
Write-Host "  2️⃣  Pega el SQL que copié (Ctrl+V)" -ForegroundColor White
Write-Host "      El SQL ya está en tu portapapeles" -ForegroundColor Gray
Write-Host ""
Write-Host "  3️⃣  Click en 'Run' (botón verde) o presiona Ctrl+Enter" -ForegroundColor White
Write-Host ""
Write-Host "  4️⃣  Espera 30-60 segundos" -ForegroundColor White
Write-Host ""
Write-Host "  5️⃣  Verifica que aparezcan estos mensajes:" -ForegroundColor White
Write-Host ""
Write-Host "      ✅ Verificación de tablas completada" -ForegroundColor Green
Write-Host "      ✅ MIGRACIÓN 1 COMPLETADA: verification_codes FK actualizado" -ForegroundColor Green
Write-Host "      ✅ MIGRACIÓN 2 COMPLETADA: DPA Audit Trigger corregido" -ForegroundColor Green
Write-Host "      ✅ Migraciones críticas ejecutadas exitosamente" -ForegroundColor Green
Write-Host "      🚀 ¡Migraciones completadas!" -ForegroundColor Green
Write-Host ""

Write-Step "Resumen" "Cyan"

Write-Info "Si todo salió bien:"
Write-Host "  ✅ 2 migraciones críticas aplicadas" -ForegroundColor Green
Write-Host "  ✅ verification_codes FK apunta a devices_unified" -ForegroundColor Green
Write-Host "  ✅ DPA audit trigger usa schema correcto" -ForegroundColor Green
Write-Host ""

Write-Warning "Si hubo errores:"
Write-Host "  • Lee el mensaje de error en Supabase" -ForegroundColor White
Write-Host "  • El script tiene ROLLBACK automático (no quedó a medias)" -ForegroundColor White
Write-Host "  • Puedes restaurar el backup si es necesario" -ForegroundColor White
Write-Host ""

Write-Info "Documentación completa:"
Write-Host "  • $projectRoot\URGENT_MIGRATIONS_2026-09-01.md" -ForegroundColor Cyan
Write-Host "  • $projectRoot\supabase\MIGRATION_STATUS_2026-09-01.md" -ForegroundColor Cyan
Write-Host ""

Write-Step "¡Listo!" "Green"

Write-Success "El SQL Editor está abierto y el SQL está en tu portapapeles"
Write-Success "Solo presiona Ctrl+V en el editor y luego 'Run'"
Write-Host ""
Write-Info "¿Necesitas ayuda? Revisa: URGENT_MIGRATIONS_2026-09-01.md"
Write-Host ""

# Pausa final
Read-Host "Presiona Enter para cerrar este asistente"
