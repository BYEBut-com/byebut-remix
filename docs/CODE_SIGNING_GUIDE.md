# ByeBut Device Agent - Code Signing Guide

**Last Updated**: 2026-11-02  
**Version**: 1.0.0  
**Classification**: Trade Secret

This guide documents the complete process for signing ByeBut Device Agent executables to prevent antivirus false positives and ensure trust with end users.

---

## Table of Contents

1. [Overview](#overview)
2. [Why Code Signing Matters](#why-code-signing-matters)
3. [Certificate Types](#certificate-types)
4. [Windows Code Signing](#windows-code-signing)
5. [macOS Code Signing](#macos-code-signing)
6. [Linux Code Signing](#linux-code-signing)
7. [PyInstaller Integration](#pyinstaller-integration)
8. [Verification](#verification)
9. [Security Best Practices](#security-best-practices)
10. [Troubleshooting](#troubleshooting)

---

## Overview

The ByeBut Device Agent is distributed as a standalone executable on Windows, macOS, and Linux. Without proper code signing, modern antivirus software (Windows Defender, McAfee, Norton, etc.) will flag the executable as suspicious, especially when the agent performs system-level operations like:

- Windows Firewall management
- Process monitoring and termination
- Hosts file modification
- Network traffic interception

This guide provides the complete workflow for code signing using both EV (Extended Validation) certificates and self-signed certificates for development/testing.

---

## Why Code Signing Matters

### Production Benefits

1. **Antivirus Trust**: Signed executables are whitelisted by most antivirus vendors
2. **SmartScreen Bypass**: Windows SmartScreen doesn't warn users about signed executables
3. **User Trust**: Users can verify the publisher identity
4. **Tamper Detection**: Signature verification detects modified binaries
5. **Compliance**: Required for enterprise deployment and security policies

### Development Benefits

1. **Faster Testing**: No antivirus interruptions during development
2. **CI/CD Integration**: Automated signing in build pipeline
3. **Debugging**: Avoid false positives during debugging

---

## Certificate Types

### EV (Extended Validation) Certificates

**Use Case**: Production releases distributed to end users

**Providers**:
- DigiCert
- Sectigo (formerly Comodo)
- GlobalSign
- SSL.com

**Cost**: $300-500/year

**Requirements**:
- Business registration documents
- Proof of identity (passport, driver's license)
- Phone verification
- Legal entity verification

**Validity**: 1-3 years

**Example DigiCert EV Code Signing Certificate**:
```
Issuer: DigiCert EV Code Signing CA (SHA2)
Subject: ByeBut Inc.
Valid: 2026-11-02 to 2027-11-02
```

### Self-Signed Certificates

**Use Case**: Development, testing, internal distribution

**Cost**: Free

**Requirements**: None

**Validity**: Custom (recommended 1 year for development)

**Limitations**:
- Not trusted by default on end-user systems
- Requires manual certificate installation
- Windows SmartScreen will still warn

---

## Windows Code Signing

### Prerequisites

1. **Code Signing Certificate** (EV or self-signed)
2. **SignTool** (included with Windows SDK)
3. **Build server with elevated privileges**

### Option 1: EV Certificate (Production)

#### Step 1: Purchase EV Certificate

1. Choose a CA (Certificate Authority) - DigiCert recommended
2. Complete business verification (1-3 business days)
3. Receive certificate in PFX format (password-protected)

#### Step 2: Install Certificate on Build Server

```powershell
# Import PFX certificate to Windows certificate store
certutil -importpfx your_certificate.pfx AT_KEYEXCHANGE

# Verify installation
certutil -store MY
```

#### Step 3: Configure PyInstaller Spec File

Edit `device-agent/ByeButAgent.spec`:

```python
exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='ByeButAgent',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,  # Windows uses SignTool, not this field
    entitlements_file=None,
    icon=str(icon_path) if has_icon else None,
    version_file='version_info.rc',  # Add version info
)
```

#### Step 4: Create Version Info Resource

Create `device-agent/version_info.rc`:

```rc
# UTF-8
#
# For more details about fixed file info:
# http://msdn.microsoft.com/en-us/library/ms646997.aspx
VSVersionInfo(
  ffi=FixedFileInfo(
    filevers=(1, 2, 0, 0),
    prodvers=(1, 2, 0, 0),
    mask=0x3f,
    flags=0x0,
    OS=0x40004,
    fileType=0x1,
    subtype=0x0,
    date=(0, 0)
  ),
  kids=[
    StringFileInfo(
      [
      StringTable(
        u'040904B0',
        [StringStruct(u'CompanyName', u'ByeBut Inc.'),
        StringStruct(u'FileDescription', u'ByeBut Device Agent'),
        StringStruct(u'FileVersion', u'1.2.0.0'),
        StringStruct(u'InternalName', u'ByeButAgent'),
        StringStruct(u'LegalCopyright', u'Copyright (c) 2026 ByeBut Inc.'),
        StringStruct(u'OriginalFilename', u'ByeButAgent.exe'),
        StringStruct(u'ProductName', u'ByeBut Device Agent'),
        StringStruct(u'ProductVersion', u'1.2.0.0')])
      ]),
    VarFileInfo([VarStruct(u'Translation', [1033, 1200])])
  ]
)
```

#### Step 5: Build with PyInstaller

```bash
cd device-agent
pyinstaller ByeButAgent.spec
```

#### Step 6: Sign with SignTool

```powershell
# Find SignTool path (usually in Windows SDK)
$signTool = "C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x64\signtool.exe"

# Sign the executable
& $signTool sign `
  /f "path\to\certificate.pfx" `
  /p "certificate_password" `
  /fd SHA256 `
  /td SHA256 `
  /tr "http://timestamp.digicert.com" `
  /d "ByeBut Device Agent" `
  /du "https://byebut.com" `
  "dist\ByeButAgent.exe"

# Verify signature
& $signTool verify /pa /v "dist\ByeButAgent.exe"
```

**Parameters Explained**:
- `/f`: Certificate file path
- `/p`: Certificate password
- `/fd SHA256`: Use SHA-256 hash algorithm
- `/td SHA256`: Timestamp digest algorithm
- `/tr`: Timestamp server URL (required for long-term validity)
- `/d`: Description
- `/du`: Information URL

#### Step 7: Add Ed25519 Signature (ByeBut-Specific)

After Windows code signing, apply ByeBut's Ed25519 signature:

```bash
cd device-agent
python sign_release.py dist/ByeButAgent.exe \
  --private-key-file private_key.hex \
  --version 1.2.0 \
  --download-url https://updates.byebut.com/ByeButAgent.exe \
  --changelog "Bug fixes and improvements"
```

This creates `version_info_1.2.0.json` with:
- SHA-256 checksum
- Ed25519 signature
- Version metadata

### Option 2: Self-Signed Certificate (Development)

#### Step 1: Generate Self-Signed Certificate

```powershell
# Generate self-signed certificate
New-SelfSignedCertificate `
  -Type CodeSigningCert `
  -Subject "CN=ByeBut Development, O=ByeBut, C=US" `
  -CertStoreLocation "Cert:\CurrentUser\My" `
  -KeyUsage DigitalSignature `
  -KeyLength 2048 `
  -NotAfter (Get-Date).AddYears(1)

# Export to PFX
$password = ConvertTo-SecureString -String "dev_password" -Force -AsPlainText
$cert = Get-ChildItem -Path "Cert:\CurrentUser\My" -CodeSigningCert
Export-PfxCertificate -Cert $cert -FilePath "dev_certificate.pfx" -Password $password
```

#### Step 2: Install on Development Machines

```powershell
# Import certificate
certutil -importpfx dev_certificate.pfx AT_KEYEXCHANGE

# Add to Trusted Root (for development only)
$cert = Get-ChildItem -Path "Cert:\CurrentUser\My" -CodeSigningCert
Move-Item -Path $cert.PSPath -Destination "Cert:\LocalMachine\Root"
```

#### Step 3: Sign with Self-Signed Certificate

```powershell
& $signTool sign `
  /f "dev_certificate.pfx" `
  /p "dev_password" `
  /fd SHA256 `
  /td SHA256 `
  /tr "http://timestamp.digicert.com" `
  /d "ByeBut Device Agent (Development)" `
  "dist\ByeButAgent.exe"
```

**Note**: Self-signed certificates require manual installation on each development machine.

---

## macOS Code Signing

### Prerequisites

1. **Apple Developer Account** ($99/year)
2. **Xcode Command Line Tools**
3. **Developer ID Certificate** or self-signed certificate

### Option 1: Apple Developer ID (Production)

#### Step 1: Generate Developer ID Certificate

1. Login to [Apple Developer Portal](https://developer.apple.com/account)
2. Navigate to Certificates, Identifiers & Profiles
3. Create a new Developer ID Application Certificate
4. Download and install in Keychain Access

#### Step 2: Build for macOS

```bash
cd device-agent
pyinstaller ByeButAgent.spec --target-architecture universal2
```

#### Step 3: Sign with codesign

```bash
# Sign the executable
codesign --force --deep --sign "Developer ID Application: Your Name (TEAM_ID)" \
  dist/ByeButAgent.app

# Verify signature
codesign --verify --verbose dist/ByeButAgent.app
codesign -dvvv dist/ByeButAgent.app
```

#### Step 4: Notarize (Required for macOS 10.15+)

```bash
# Upload for notarization
xcrun notarytool submit dist/ByeButAgent.app \
  --apple-id "your@email.com" \
  --password "app-specific-password" \
  --team-id "TEAM_ID" \
  --wait

# Staple the ticket
xcrun stapler staple dist/ByeButAgent.app

# Verify notarization
xcrun stapler validate dist/ByeButAgent.app
```

### Option 2: Self-Signed Certificate (Development)

#### Step 1: Generate Self-Signed Certificate

```bash
# Generate certificate in Keychain Access
security create-keychain -p "password" dev.keychain
security default-keychain -s dev.keychain
security unlock-keychain -p "password" dev.keychain

# Create self-signed certificate
security add-trusted-cert -d -r trustRoot -k dev.keychain \
  -p basic -p basic -p basic -p basic -p basic \
  -t cert -p certificate -p certificate \
  -T /usr/bin/codesign \
  dev.cer

# Create signing identity
security import dev.cer -k dev.keychain -T /usr/bin/codesign
```

#### Step 2: Sign with Self-Signed Certificate

```bash
codesign --force --deep --sign "Dev Signing Identity" \
  dist/ByeButAgent.app
```

---

## Linux Code Signing

Linux doesn't have a centralized code signing system like Windows or macOS. Instead, use:

### Option 1: GPG Signing

#### Step 1: Generate GPG Key

```bash
gpg --full-generate-key
# Select RSA and RSA, 4096 bits, no expiration
# Use name: "ByeBut Release Signing" and email: "releases@byebut.com"
```

#### Step 2: Export Public Key

```bash
gpg --armor --export releases@byebut.com > byebut_public_key.asc
```

#### Step 3: Sign Executable

```bash
# Sign the executable
gpg --default-key "releases@byebut.com" \
  --armor --detach-sign dist/ByeButAgent

# Verify signature
gpg --verify dist/ByeButAgent.asc dist/ByeButAgent
```

#### Step 4: Distribute Public Key

Upload `byebut_public_key.asc` to:
- https://byebut.com/gpg-key
- GitHub Releases
- Package repository (if using .deb/.rpm)

### Option 2: Ed25519 Signature (ByeBut-Specific)

Already implemented in `sign_release.py`. Use this for all platforms:

```bash
python sign_release.py dist/ByeButAgent \
  --private-key-file private_key.hex \
  --version 1.2.0
```

---

## PyInstaller Integration

### Automated Signing in Build Script

Create `device-agent/build_and_sign.sh`:

```bash
#!/bin/bash
set -e

VERSION="1.2.0"
CERT_PATH="/path/to/certificate.pfx"
CERT_PASSWORD="password"

echo "Building ByeBut Agent v${VERSION}..."

# Build with PyInstaller
pyinstaller ByeButAgent.spec

# Sign with platform-specific tool
if [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    codesign --force --deep --sign "Developer ID Application: ByeBut (TEAM_ID)" \
      dist/ByeButAgent.app
    xcrun notarytool submit dist/ByeButAgent.app --wait
    xcrun stapler staple dist/ByeButAgent.app
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    # Linux
    gpg --default-key "releases@byebut.com" \
      --armor --detach-sign dist/ByeButAgent
elif [[ "$OSTYPE" == "msys" || "$OSTYPE" == "win32" ]]; then
    # Windows
    signtool sign /f "$CERT_PATH" /p "$CERT_PASSWORD" \
      /fd SHA256 /td SHA256 /tr "http://timestamp.digicert.com" \
      /d "ByeBut Device Agent" /du "https://byebut.com" \
      "dist/ByeButAgent.exe"
fi

# Apply ByeBut Ed25519 signature
python sign_release.py "dist/ByeButAgent${EXE_EXT}" \
  --private-key-file private_key.hex \
  --version "$VERSION" \
  --download-url "https://updates.byebut.com/ByeButAgent${EXE_EXT}"

echo "Build and signing complete!"
```

### CI/CD Integration

#### GitHub Actions Example

```yaml
name: Build and Sign

on:
  push:
    tags:
      - 'v*'

jobs:
  build:
    runs-on: ${{ matrix.os }}
    strategy:
      matrix:
        os: [windows-latest, macos-latest, ubuntu-latest]
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Set up Python
        uses: actions/setup-python@v4
        with:
          python-version: '3.11'
      
      - name: Install dependencies
        run: |
          pip install -r requirements.txt
          pip install pyinstaller
      
      - name: Build with PyInstaller
        run: pyinstaller ByeButAgent.spec
      
      - name: Import certificate (Windows)
        if: matrix.os == 'windows-latest'
        run: |
          echo "${{ secrets.CERTIFICATE_PFX }}" | base64 -d > cert.pfx
          certutil -importpfx cert.pfx AT_KEYEXCHANGE
      
      - name: Sign with SignTool (Windows)
        if: matrix.os == 'windows-latest'
        run: |
          signtool sign /f cert.pfx /p "${{ secrets.CERT_PASSWORD }}" \
            /fd SHA256 /td SHA256 /tr "http://timestamp.digicert.com" \
            /d "ByeBut Device Agent" /du "https://byebut.com" \
            dist/ByeButAgent.exe
      
      - name: Sign with codesign (macOS)
        if: matrix.os == 'macos-latest'
        run: |
          codesign --force --deep --sign "${{ secrets.APPLE_CERT_ID }}" \
            dist/ByeButAgent.app
      
      - name: Sign with GPG (Linux)
        if: matrix.os == 'ubuntu-latest'
        run: |
          echo "${{ secrets.GPG_PRIVATE_KEY }}" | gpg --import
          gpg --default-key "releases@byebut.com" \
            --armor --detach-sign dist/ByeButAgent
      
      - name: Apply ByeBut signature
        run: |
          python sign_release.py "dist/ByeButAgent${{ matrix.exe_ext }}" \
            --private-key-file ${{ secrets.BYEBUT_PRIVATE_KEY }} \
            --version ${{ github.ref_name }}
      
      - name: Upload artifact
        uses: actions/upload-artifact@v3
        with:
          name: ByeButAgent-${{ matrix.os }}
          path: dist/
```

---

## Verification

### Windows

```powershell
# Verify Windows signature
signtool verify /pa /v dist/ByeButAgent.exe

# Verify ByeBut Ed25519 signature
python verify_signature.py dist/ByeButAgent.exe version_info_1.2.0.json
```

### macOS

```bash
# Verify macOS signature
codesign --verify --verbose dist/ByeButAgent.app
codesign -dvvv dist/ByeButAgent.app

# Verify notarization
xcrun stapler validate dist/ByeButAgent.app

# Verify ByeBut Ed25519 signature
python verify_signature.py dist/ByeButAgent.app version_info_1.2.0.json
```

### Linux

```bash
# Verify GPG signature
gpg --verify dist/ByeButAgent.asc dist/ByeButAgent

# Verify ByeBut Ed25519 signature
python verify_signature.py dist/ByeButAgent version_info_1.2.0.json
```

---

## Security Best Practices

### Certificate Storage

1. **Never commit certificates to Git**
2. **Store certificates in secrets manager**:
   - AWS Secrets Manager
   - Azure Key Vault
   - HashiCorp Vault
3. **Use hardware security modules (HSMs)** for production
4. **Rotate certificates annually**

### Build Security

1. **Use isolated build servers**
2. **Enable build logging and audit trails**
3. **Verify binaries in CI/CD pipeline**
4. **Scan for malware before signing**

### Distribution

1. **Host on HTTPS-only servers**
2. **Use CDN with SSL/TLS**
3. **Publish SHA-256 checksums**
4. **Provide GPG public keys for verification**

### Anti-Tampering

The ByeBut Agent includes built-in anti-tampering:

- Ed25519 signature verification at startup
- Checksum validation before updates
- Runtime integrity checks (see `anti_tampering.py`)

---

## Troubleshooting

### Windows

#### Issue: "SignTool Error: No certificates were found"

**Solution**:
```powershell
# Check installed certificates
certutil -store MY

# Re-import certificate
certutil -importpfx certificate.pfx AT_KEYEXCHANGE
```

#### Issue: "SignTool Error: The file is being used by another process"

**Solution**:
```powershell
# Kill any running instances
taskkill /F /IM ByeButAgent.exe

# Try signing again
```

#### Issue: Antivirus flags signed executable

**Solution**:
1. Submit to Microsoft SmartScreen for whitelisting
2. Submit to VirusTotal for analysis
3. Contact antivirus vendor for false positive report

### macOS

#### Issue: "codesign: code object is not signed at all"

**Solution**:
```bash
# Remove extended attributes
xattr -cr dist/ByeButAgent.app

# Sign again
codesign --force --deep --sign "Developer ID Application: ByeBut (TEAM_ID)" \
  dist/ByeButAgent.app
```

#### Issue: Notarization fails

**Solution**:
```bash
# Check notarization status
xcrun notarytool history

# View notarization log
xcrun notarytool log <REQUEST_ID>
```

### Linux

#### Issue: GPG signature verification fails

**Solution**:
```bash
# Import public key
gpg --import byebut_public_key.asc

# Trust the key
gpg --edit-key releases@byebut.com
# Command: trust
# Command: 5 (ultimate trust)
# Command: quit

# Verify again
gpg --verify dist/ByeButAgent.asc dist/ByeButAgent
```

---

## Appendix: Quick Reference

### Windows Signing Commands

```powershell
# Build
pyinstaller ByeButAgent.spec

# Sign (EV)
signtool sign /f cert.pfx /p password /fd SHA256 /td SHA256 \
  /tr "http://timestamp.digicert.com" /d "ByeBut Agent" \
  /du "https://byebut.com" dist/ByeButAgent.exe

# Sign (Self-Signed)
signtool sign /f dev_cert.pfx /p dev_password /fd SHA256 \
  /td SHA256 /tr "http://timestamp.digicert.com" \
  /d "ByeBut Agent (Dev)" dist/ByeButAgent.exe

# Verify
signtool verify /pa /v dist/ByeButAgent.exe
```

### macOS Signing Commands

```bash
# Build
pyinstaller ByeButAgent.spec --target-architecture universal2

# Sign
codesign --force --deep --sign "Developer ID Application: ByeBut (TEAM_ID)" \
  dist/ByeButAgent.app

# Notarize
xcrun notarytool submit dist/ByeButAgent.app --wait
xcrun stapler staple dist/ByeButAgent.app

# Verify
codesign --verify --verbose dist/ByeButAgent.app
xcrun stapler validate dist/ByeButAgent.app
```

### Linux Signing Commands

```bash
# Build
pyinstaller ByeButAgent.spec

# Sign with GPG
gpg --default-key "releases@byebut.com" \
  --armor --detach-sign dist/ByeButAgent

# Verify
gpg --verify dist/ByeButAgent.asc dist/ByeButAgent
```

### ByeBut Ed25519 Signing (All Platforms)

```bash
# Sign
python sign_release.py dist/ByeButAgent \
  --private-key-file private_key.hex \
  --version 1.2.0 \
  --download-url https://updates.byebut.com/ByeButAgent \
  --changelog "Bug fixes and improvements"

# Verify
python verify_signature.py dist/ByeButAgent version_info_1.2.0.json
```

---

## Contact

For questions or issues related to code signing:

- **Security Team**: security@byebut.com
- **DevOps Team**: devops@byebut.com
- **Documentation**: https://docs.byebut.com

---

**End of Document**
