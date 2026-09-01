# Ejecutar migraciones usando Service Role Key via API REST
$ErrorActionPreference = "Stop"

$projectRef = "bcnlkieshcjseyyqnrwx"
$serviceRoleKey = "sb_secret_DLAhawqiaiej3CEwmklFjw_twnuNc_I"
$migrationFile = "c:\Users\byebu\Desktop\ByeBut Remix\supabase\EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql"

Write-Host ""
Write-Host "═══════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  Ejecutando Migraciones via API REST" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

# Leer el SQL
$sqlContent = Get-Content -Path $migrationFile -Raw

Write-Host "📄 Cargando SQL..." -ForegroundColor Yellow
Write-Host "   Tamaño: $($sqlContent.Length) caracteres" -ForegroundColor Gray
Write-Host ""

# La API REST de Supabase no permite ejecutar SQL arbitrario directamente
# Solo permite llamar a funciones RPC existentes
# Necesitamos usar el endpoint de PostgREST que ejecute SQL

Write-Host "⚠️  La API REST de Supabase no soporta ejecución de SQL arbitrario" -ForegroundColor Yellow
Write-Host ""
Write-Host "Alternativas disponibles:" -ForegroundColor White
Write-Host ""
Write-Host "1. SQL Editor (RECOMENDADO - ya listo):" -ForegroundColor Green
Write-Host "   • URL: https://app.supabase.com/project/$projectRef/sql/new" -ForegroundColor Cyan
Write-Host "   • SQL ya está en tu portapapeles (Ctrl+V)" -ForegroundColor Gray
Write-Host "   • Click 'Run' (Ctrl+Enter)" -ForegroundColor Gray
Write-Host ""
Write-Host "2. Instalar PostgreSQL CLI (psql):" -ForegroundColor Yellow
Write-Host "   • Download: https://www.postgresql.org/download/windows/" -ForegroundColor Cyan
Write-Host "   • Luego ejecutar: psql `"postgresql://postgres:NWf8dq9KB:P_znN@db.bcnlkieshcjseyyqnrwx.supabase.co:5432/postgres`" -f `"$migrationFile`"" -ForegroundColor Gray
Write-Host ""

Write-Host "═══════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""
Write-Host "💡 Recomendación: Usa la opción 1 (SQL Editor)" -ForegroundColor Green
Write-Host "   Es la forma más rápida y segura" -ForegroundColor Green
Write-Host ""

# Abrir SQL Editor
Start-Process "https://app.supabase.com/project/$projectRef/sql/new"

Write-Host "✅ SQL Editor abierto en tu navegador" -ForegroundColor Green
Write-Host ""
