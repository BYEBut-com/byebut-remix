# Script PowerShell para aplicar migración SQL a Supabase
# Usa psql directo via connection string

$ErrorActionPreference = "Stop"

# Configuración
$ProjectRef = "bcnlkieshcjseyyqnrwx"
$MigrationFile = "supabase\migrations\20261102000001_fix_auth_profiles_table.sql"

Write-Host "🚀 Aplicando migración de auth profiles..." -ForegroundColor Green
Write-Host "📋 Project Ref: $ProjectRef" -ForegroundColor Cyan
Write-Host "📋 Archivo: $MigrationFile" -ForegroundColor Cyan

# Verificar que el archivo existe
if (-not (Test-Path $MigrationFile)) {
    Write-Host "❌ Error: No se encontró el archivo de migración: $MigrationFile" -ForegroundColor Red
    exit 1
}

# Leer el SQL
$SqlContent = Get-Content $MigrationFile -Raw -Encoding UTF8
Write-Host "📝 Tamaño del SQL: $($SqlContent.Length) caracteres" -ForegroundColor Cyan

# Pedir password de la base de datos
Write-Host ""
Write-Host "🔐 Ingresa el password de la base de datos de Supabase:" -ForegroundColor Yellow
Write-Host "   (Lo puedes encontrar en: https://app.supabase.com/project/$ProjectRef/settings/database)" -ForegroundColor Gray
$DbPassword = Read-Host -AsSecureString
$PasswordPlain = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto([System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($DbPassword))

# Construir connection string
$DbHost = "aws-0-sa-east-1.pooler.supabase.com"
$DbPort = "5432"
$DbUser = "postgres.$ProjectRef"
$DbName = "postgres"
$ConnectionString = "postgresql://$DbUser`:$PasswordPlain@$DbHost`:$DbPort/$DbName"

Write-Host ""
Write-Host "📡 Conectando a Supabase..." -ForegroundColor Cyan

# Verificar si psql está instalado
try {
    $null = psql --version
} catch {
    Write-Host "❌ Error: psql no está instalado o no está en el PATH" -ForegroundColor Red
    Write-Host ""
    Write-Host "💡 Opciones:" -ForegroundColor Yellow
    Write-Host "   1. Instala PostgreSQL: https://www.postgresql.org/download/" -ForegroundColor Gray
    Write-Host "   2. O usa el SQL Editor en Supabase Dashboard" -ForegroundColor Gray
    Write-Host "      https://app.supabase.com/project/$ProjectRef/sql" -ForegroundColor Gray
    exit 1
}

# Ejecutar el SQL
try {
    Write-Host "🚀 Ejecutando migración..." -ForegroundColor Cyan
    $SqlContent | psql "$ConnectionString"
    Write-Host ""
    Write-Host "✅ Migración aplicada exitosamente!" -ForegroundColor Green
    Write-Host ""
    Write-Host "📊 Verificación:" -ForegroundColor Cyan
    Write-Host "   1. Ve a https://app.supabase.com/project/$ProjectRef/sql" -ForegroundColor Gray
    Write-Host "   2. Ejecuta: SELECT * FROM information_schema.tables WHERE table_name = 'profiles';" -ForegroundColor Gray
    Write-Host "   3. Deberías ver la tabla 'profiles' listada" -ForegroundColor Gray
} catch {
    Write-Host ""
    Write-Host "❌ Error aplicando migración:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    Write-Host ""
    Write-Host "💡 Instrucciones manuales:" -ForegroundColor Yellow
    Write-Host "   1. Ve a https://app.supabase.com/project/$ProjectRef/sql" -ForegroundColor Gray
    Write-Host "   2. Copia el contenido de: $MigrationFile" -ForegroundColor Gray
    Write-Host "   3. Ejecuta el SQL en el SQL Editor" -ForegroundColor Gray
    exit 1
}
