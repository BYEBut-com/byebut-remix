# Ejecutar migraciones via API REST de Supabase
# Usando connection pooler de Supabase

$ErrorActionPreference = "Stop"

$projectRef = "bcnlkieshcjseyyqnrwx"
$dbPassword = "NWf8dq9KB:P_znN"
$migrationFile = "c:\Users\byebu\Desktop\ByeBut Remix\supabase\EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql"

Write-Host ""
Write-Host "═══════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  Ejecutando Migraciones via Connection Pooler" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

# Leer el SQL
$sqlContent = Get-Content -Path $migrationFile -Raw

# URL del connection pooler (puerto 6543 para transaction mode)
$connectionString = "postgresql://postgres.bcnlkieshcjseyyqnrwx:$dbPassword@aws-0-us-east-1.pooler.supabase.com:6543/postgres"

Write-Host "Intentando conexión al connection pooler..." -ForegroundColor Yellow
Write-Host ""

# Guardar SQL en archivo temporal
$tempSqlFile = Join-Path $env:TEMP "migration_byebut.sql"
$sqlContent | Out-File -FilePath $tempSqlFile -NoNewline -Encoding UTF8

Write-Host "⚠️  Limitación: Se requiere 'psql' para ejecutar" -ForegroundColor Yellow
Write-Host ""
Write-Host "OPCIÓN MÁS RÁPIDA:" -ForegroundColor Green
Write-Host "1. Ve a: https://app.supabase.com/project/$projectRef/sql/new" -ForegroundColor White
Write-Host "2. Pega el SQL (ya está en portapapeles)" -ForegroundColor White
Write-Host "3. Click 'Run'" -ForegroundColor White
Write-Host ""

# Abrir SQL Editor
Start-Process "https://app.supabase.com/project/$projectRef/sql/new"

# Copiar SQL
Set-Clipboard -Value $sqlContent

Write-Host "✅ SQL copiado y SQL Editor abierto" -ForegroundColor Green
Write-Host ""
