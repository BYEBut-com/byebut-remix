# Script para crear certificado autofirmado para desarrollo de ByeBut
# Este certificado solo es válido para pruebas en tu máquina local
# Requiere ejecutar PowerShell como Administrador

Write-Host "====================================" -ForegroundColor Cyan
Write-Host "Generando Certificado Autofirmado" -ForegroundColor Cyan
Write-Host "====================================" -ForegroundColor Cyan
Write-Host ""

# Verificar si se está ejecutando como administrador
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
    Write-Host "ERROR: Este script debe ejecutarse como Administrador" -ForegroundColor Red
    Write-Host "Haz clic derecho en PowerShell y selecciona 'Ejecutar como administrador'" -ForegroundColor Yellow
    Read-Host "Presiona Enter para salir"
    exit 1
}

# Configuración del certificado
$certName = "ByeBut Development"
$certSubject = "CN=ByeBut Development, O=ByeBut, C=UY"
$certPassword = "ByeButDev2026"  # Cambiar esto si lo deseas
$certPath = Join-Path $PSScriptRoot "byebut-dev-cert.pfx"

Write-Host "Configuración:" -ForegroundColor Green
Write-Host "  Nombre: $certName"
Write-Host "  Subject: $certSubject"
Write-Host "  Archivo: $certPath"
Write-Host ""

# Verificar si ya existe un certificado con este nombre
$existingCert = Get-ChildItem -Path "Cert:\LocalMachine\My" | Where-Object { $_.Subject -like "*$certName*" }

if ($existingCert) {
    Write-Host "AVISO: Ya existe un certificado con este nombre" -ForegroundColor Yellow
    $response = Read-Host "¿Deseas eliminar el certificado existente y crear uno nuevo? (S/N)"
    
    if ($response -eq "S" -or $response -eq "s") {
        Write-Host "Eliminando certificado existente..." -ForegroundColor Yellow
        Remove-Item -Path "Cert:\LocalMachine\$($existingCert.Thumbprint)" -Force
        Write-Host "Certificado eliminado" -ForegroundColor Green
    } else {
        Write-Host "Usando certificado existente" -ForegroundColor Green
        $cert = $existingCert
    }
}

if (-not $cert) {
    Write-Host "Creando nuevo certificado autofirmado..." -ForegroundColor Yellow
    
    try {
        # Crear certificado autofirmado para firma de código
        $cert = New-SelfSignedCertificate `
            -Type CodeSigningCert `
            -Subject $certSubject `
            -CertStoreLocation "Cert:\LocalMachine\My" `
            -KeyExportPolicy Exportable `
            -KeyLength 2048 `
            -HashAlgorithm SHA256 `
            -NotAfter (Get-Date).AddYears(1)
        
        Write-Host "Certificado creado exitosamente" -ForegroundColor Green
        Write-Host "  Thumbprint: $($cert.Thumbprint)"
        Write-Host "  Válido hasta: $($cert.NotAfter)"
        Write-Host ""
    } catch {
        Write-Host "ERROR al crear certificado: $_" -ForegroundColor Red
        Read-Host "Presiona Enter para salir"
        exit 1
    }
}

# Exportar certificado a archivo PFX
Write-Host "Exportando certificado a archivo PFX..." -ForegroundColor Yellow

try {
    $securePassword = ConvertTo-SecureString -String $certPassword -Force -AsPlainText
    Export-PfxCertificate -Cert $cert -FilePath $certPath -Password $securePassword -Force
    
    Write-Host "Certificado exportado exitosamente" -ForegroundColor Green
    Write-Host "  Archivo: $certPath"
    Write-Host "  Contraseña: $certPassword"
    Write-Host ""
} catch {
    Write-Host "ERROR al exportar certificado: $_" -ForegroundColor Red
    Read-Host "Presiona Enter para salir"
    exit 1
}

# Configurar el certificado como confiable para el usuario actual
Write-Host "Configurando certificado como confiable..." -ForegroundColor Yellow

try {
    # Importar certificado al almacén de autoridades de confianza del usuario
    $userStore = New-Object System.Security.Cryptography.X509Certificates.X509Store(
        [System.Security.Cryptography.X509Certificates.StoreName]::TrustedPublisher,
        [System.Security.Cryptography.X509Certificates.StoreLocation]::CurrentUser
    )
    $userStore.Open([System.Security.Cryptography.X509Certificates.OpenFlags]::ReadWrite)
    $userStore.Add($cert)
    $userStore.Close()
    
    Write-Host "Certificado configurado como confiable para tu usuario" -ForegroundColor Green
} catch {
    Write-Host "AVISO: No se pudo configurar el certificado como confiable: $_" -ForegroundColor Yellow
    Write-Host "Esto puede requerir configuración manual" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "====================================" -ForegroundColor Cyan
Write-Host "¡Certificado creado exitosamente!" -ForegroundColor Green
Write-Host "====================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Para usar este certificado en el script de construcción:" -ForegroundColor Yellow
Write-Host ""
Write-Host "  set BYEBUT_CERT_PATH=$certPath" -ForegroundColor White
Write-Host "  set BYEBUT_CERT_PASSWORD=$certPassword" -ForegroundColor White
Write-Host "  build_installer.bat" -ForegroundColor White
Write-Host ""
Write-Host "O configura estas variables de entorno permanentemente:" -ForegroundColor Yellow
Write-Host ""
Write-Host "  setx BYEBUT_CERT_PATH `"$certPath`"" -ForegroundColor White
Write-Host "  setx BYEBUT_CERT_PASSWORD `"$certPassword`"" -ForegroundColor White
Write-Host ""
Write-Host "IMPORTANTE: Este certificado solo es válido para tu máquina." -ForegroundColor Red
Write-Host "Para producción, obtén un certificado de una CA confiable." -ForegroundColor Red
Write-Host ""

Read-Host "Presiona Enter para salir"
