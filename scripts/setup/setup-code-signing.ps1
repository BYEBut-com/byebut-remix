# ByeBut Code Signing Setup Script
# This script helps configure code signing for Windows executables
# Requires: EV Code Signing Certificate from a CA (DigiCert, Sectigo, etc.)

param(
    [string]$CertificatePath,
    [string]$CertificatePassword,
    [string]$TimestampServer = "http://timestamp.digicert.com"
)

Write-Host "=== ByeBut Code Signing Setup ===" -ForegroundColor Cyan

# Check if certificate file exists
if (-not $CertificatePath) {
    Write-Error "Certificate path is required. Usage: .\setup-code-signing.ps1 -CertificatePath 'path\to\certificate.pfx' -CertificatePassword 'password'"
    exit 1
}

if (-not (Test-Path $CertificatePath)) {
    Write-Error "Certificate file not found: $CertificatePath"
    exit 1
}

# Check if signtool is available (part of Windows SDK)
$signToolPath = "C:\Program Files (x86)\Windows Kits\10\bin\10.0.22000.0\x64\signtool.exe"
if (-not (Test-Path $signToolPath)) {
    # Try alternative paths
    $altPaths = @(
        "C:\Program Files (x86)\Windows Kits\10\bin\x64\signtool.exe",
        "C:\Program Files\Windows Kits\10\bin\x64\signtool.exe"
    )
    foreach ($path in $altPaths) {
        if (Test-Path $path) {
            $signToolPath = $path
            break
        }
    }
    
    if (-not (Test-Path $signToolPath)) {
        Write-Error "signtool.exe not found. Please install Windows SDK with signing tools."
        Write-Host "Download from: https://developer.microsoft.com/en-us/windows/downloads/windows-sdk/"
        exit 1
    }
}

Write-Host "✓ Found signtool at: $signToolPath" -ForegroundColor Green

# Test certificate loading
try {
    Add-Type -AssemblyName System.Security
    $cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2
    $cert.Import($CertificatePath, $CertificatePassword, [System.Security.Cryptography.X509Certificates.X509KeyStorageFlags]::PersistKeySet)
    
    Write-Host "✓ Certificate loaded successfully" -ForegroundColor Green
    Write-Host "  Subject: $($cert.Subject)" -ForegroundColor Gray
    Write-Host "  Issuer: $($cert.Issuer)" -ForegroundColor Gray
    Write-Host "  Valid Until: $($cert.NotAfter)" -ForegroundColor Gray
    Write-Host "  Has Private Key: $($cert.HasPrivateKey)" -ForegroundColor Gray
} catch {
    Write-Error "Failed to load certificate: $_"
    exit 1
}

# Sign a test file (create dummy exe if needed)
$testFile = "$PSScriptRoot\test-sign.exe"
if (-not (Test-Path $testFile)) {
    Write-Host "Creating test executable for signing..." -ForegroundColor Yellow
    # Create a simple console app for testing
    $csCode = @"
using System;
class Program {
    static void Main() {
        Console.WriteLine("ByeBut Code Signing Test");
    }
}
"@
    $compilerPath = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
    if (Test-Path $compilerPath) {
        & $compilerPath /out:$testFile /target:exe /platform:x64 $csCode 2>$null
    } else {
        Write-Warning "Could not create test file. You'll need to provide a real exe to test signing."
    }
}

if (Test-Path $testFile) {
    Write-Host "Signing test executable..." -ForegroundColor Yellow
    
    $signArgs = @(
        "sign",
        "/f", $CertificatePath,
        "/p", $CertificatePassword,
        "/tr", $TimestampServer,
        "/td", "sha256",
        "/fd", "sha256",
        $testFile
    )
    
    $process = Start-Process -FilePath $signToolPath -ArgumentList $signArgs -Wait -PassThru -NoNewWindow
    
    if ($process.ExitCode -eq 0) {
        Write-Host "✓ Test signing successful!" -ForegroundColor Green
        
        # Verify signature
        $verifyArgs = @("verify", "/pa", "/v", $testFile)
        $verifyProcess = Start-Process -FilePath $signToolPath -ArgumentList $verifyArgs -Wait -PassThru -NoNewWindow
        
        if ($verifyProcess.ExitCode -eq 0) {
            Write-Host "✓ Signature verification successful!" -ForegroundColor Green
        } else {
            Write-Warning "Signature verification failed. This might be expected for test files."
        }
        
        # Clean up test file
        Remove-Item $testFile -Force
    } else {
        Write-Error "Test signing failed with exit code: $($process.ExitCode)"
        exit 1
    }
}

# Create environment variables for future use
Write-Host "`n=== Configuration ===" -ForegroundColor Cyan
Write-Host "Add these environment variables to your system:" -ForegroundColor Yellow
Write-Host "BYEBUT_CODE_SIGN_CERT_PATH=$CertificatePath" -ForegroundColor White
Write-Host "BYEBUT_CODE_SIGN_CERT_PASSWORD=***" -ForegroundColor White
Write-Host "BYEBUT_TIMESTAMP_SERVER=$TimestampServer" -ForegroundColor White

# Update .env file if it exists
$envFile = "$PSScriptRoot\.env"
if (Test-Path $envFile) {
    Write-Host "`nUpdating .env file..." -ForegroundColor Yellow
    Add-Content -Path $envFile -Value "`n# ---------- CODE SIGNING ----------"
    Add-Content -Path $envFile -Value "BYEBUT_CODE_SIGN_CERT_PATH=$CertificatePath"
    Add-Content -Path $envFile -Value "BYEBUT_CODE_SIGN_CERT_PASSWORD=$CertificatePassword"
    Add-Content -Path $envFile -Value "BYEBUT_TIMESTAMP_SERVER=$TimestampServer"
    Write-Host "✓ .env file updated" -ForegroundColor Green
}

Write-Host "`n=== Code Signing Setup Complete ===" -ForegroundColor Green
Write-Host "Next steps:" -ForegroundColor Cyan
Write-Host "1. Build your Rust agent: cargo build --release" -ForegroundColor White
Write-Host "2. Sign the executable: .\scripts\sign-binary.ps1 -BinaryPath 'path\to\agent.exe'" -ForegroundColor White
Write-Host "3. Verify signature: signtool verify /pa /v path\to\agent.exe" -ForegroundColor White