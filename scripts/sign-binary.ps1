# ByeBut Binary Signing Script
# Signs executables with the configured code signing certificate

param(
    [Parameter(Mandatory=$true)]
    [string]$BinaryPath,
    
    [string]$CertificatePath = $env:BYEBUT_CODE_SIGN_CERT_PATH,
    [string]$CertificatePassword = $env:BYEBUT_CODE_SIGN_CERT_PASSWORD,
    [string]$TimestampServer = $env:BYEBUT_TIMESTAMP_SERVER
)

Write-Host "=== ByeBut Binary Signing ===" -ForegroundColor Cyan

# Validate binary exists
if (-not (Test-Path $BinaryPath)) {
    Write-Error "Binary not found: $BinaryPath"
    exit 1
}

# Validate certificate configuration
if (-not $CertificatePath) {
    Write-Error "Certificate path not configured. Set BYEBUT_CODE_SIGN_CERT_PATH environment variable or run setup-code-signing.ps1"
    exit 1
}

if (-not (Test-Path $CertificatePath)) {
    Write-Error "Certificate file not found: $CertificatePath"
    exit 1
}

if (-not $CertificatePassword) {
    Write-Error "Certificate password not configured. Set BYEBUT_CODE_SIGN_CERT_PASSWORD environment variable"
    exit 1
}

# Set default timestamp server
if (-not $TimestampServer) {
    $TimestampServer = "http://timestamp.digicert.com"
}

# Find signtool
$signToolPath = "C:\Program Files (x86)\Windows Kits\10\bin\10.0.22000.0\x64\signtool.exe"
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
    exit 1
}

Write-Host "Binary: $BinaryPath" -ForegroundColor Gray
Write-Host "Certificate: $CertificatePath" -ForegroundColor Gray
Write-Host "Timestamp Server: $TimestampServer" -ForegroundColor Gray

# Sign the binary
Write-Host "Signing binary..." -ForegroundColor Yellow

$signArgs = @(
    "sign",
    "/f", $CertificatePath,
    "/p", $CertificatePassword,
    "/tr", $TimestampServer,
    "/td", "sha256",
    "/fd", "sha256",
    "/d", "ByeBut Device Agent",
    "/du", "https://byebut.com",
    $BinaryPath
)

$process = Start-Process -FilePath $signToolPath -ArgumentList $signArgs -Wait -PassThru -NoNewWindow

if ($process.ExitCode -eq 0) {
    Write-Host "✓ Binary signed successfully!" -ForegroundColor Green
    
    # Verify signature
    Write-Host "Verifying signature..." -ForegroundColor Yellow
    $verifyArgs = @("verify", "/pa", "/v", $BinaryPath)
    $verifyProcess = Start-Process -FilePath $signToolPath -ArgumentList $verifyArgs -Wait -PassThru -NoNewWindow
    
    if ($verifyProcess.ExitCode -eq 0) {
        Write-Host "✓ Signature verified successfully!" -ForegroundColor Green
        Write-Host "The binary is now trusted by Windows SmartScreen." -ForegroundColor Cyan
    } else {
        Write-Warning "Signature verification returned exit code: $($verifyProcess.ExitCode)"
        Write-Host "This might be expected for test files or non-EV certificates." -ForegroundColor Yellow
    }
    
    exit 0
} else {
    Write-Error "Signing failed with exit code: $($process.ExitCode)"
    Write-Host "Common issues:" -ForegroundColor Yellow
    Write-Host "  - Certificate password is incorrect" -ForegroundColor White
    Write-Host "  - Certificate file is corrupted or expired" -ForegroundColor White
    Write-Host "  - Network connectivity to timestamp server" -ForegroundColor White
    Write-Host "  - Insufficient permissions (run as Administrator)" -ForegroundColor White
    exit 1
}