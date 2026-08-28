# Script para configurar variables en Vercel
# Ejecutar: .\scripts\setup-vercel-variables.ps1

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "  Configuración de Variables - Vercel" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

# Verificar si Vercel CLI está instalado
$vercelInstalled = Get-Command vercel -ErrorAction SilentlyContinue

if (-not $vercelInstalled) {
    Write-Host "❌ Vercel CLI no está instalado" -ForegroundColor Red
    Write-Host "Instalar con: npm install -g vercel" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Alternativamente, puedes configurar manualmente en:" -ForegroundColor Yellow
    Write-Host "https://vercel.com/your-team/byebut/settings/environment-variables" -ForegroundColor Cyan
    exit 1
}

Write-Host "✅ Vercel CLI detectado" -ForegroundColor Green
Write-Host ""

# Cambiar al directorio del frontend
Set-Location -Path "$PSScriptRoot\..\landing-next"

Write-Host "📋 Variables a configurar:" -ForegroundColor Yellow
Write-Host ""

$variables = @{
    "NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID" = "4a5a54881d3c5d7a5b6f54ae4a1c834c"
    "SENDGRID_API_KEY" = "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"
    "SENDGRID_FROM_EMAIL" = "noreply@byebut.com"
    "SENDGRID_FROM_NAME" = "ByeBut"
    "NEXT_PUBLIC_SUPABASE_URL" = "https://mkshoaosrtjhsxvwskxe.supabase.co"
    "NEXT_PUBLIC_SUPABASE_ANON_KEY" = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2ODkwODUsImV4cCI6MjEwMDI2NTA4NX0.i4qrHpZOLailDlOT94dgSSXct2HRQ5JNlqy8Ar-7UKQ"
    "NEXT_PUBLIC_API_URL" = "https://byebut-backend-production.railway.app"
    "NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY" = "APP_USR-4ed9b8c9-9cbb-4516-be76-60743a872ead"
    "NEXT_PUBLIC_SOLANA_TREASURY_ADDRESS" = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU"
}

foreach ($key in $variables.Keys) {
    Write-Host "  • $key" -ForegroundColor Cyan
}

Write-Host ""
Write-Host "¿Deseas continuar? (S/N): " -ForegroundColor Yellow -NoNewline
$confirm = Read-Host

if ($confirm -ne "S" -and $confirm -ne "s") {
    Write-Host "❌ Operación cancelada" -ForegroundColor Red
    exit 0
}

Write-Host ""
Write-Host "🚀 Configurando variables en Vercel..." -ForegroundColor Green
Write-Host ""

$environments = @("production", "preview", "development")

foreach ($key in $variables.Keys) {
    $value = $variables[$key]
    
    Write-Host "Configurando: $key" -ForegroundColor Cyan
    
    foreach ($env in $environments) {
        try {
            vercel env add $key $env --force 2>&1 | Out-Null
            Write-Host $value | vercel env add $key $env --force
            Write-Host "  ✅ $env" -ForegroundColor Green
        }
        catch {
            Write-Host "  ❌ Error en $env" -ForegroundColor Red
        }
    }
    
    Write-Host ""
}

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "  ✅ Configuración completada" -ForegroundColor Green
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Próximos pasos:" -ForegroundColor Yellow
Write-Host "1. Verificar en: https://vercel.com/your-team/byebut/settings/environment-variables"
Write-Host "2. Hacer redeploy: vercel --prod"
Write-Host ""
