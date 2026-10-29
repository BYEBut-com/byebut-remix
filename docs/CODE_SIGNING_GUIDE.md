# ByeBut Code Signing Guide

## Overview

Code signing is critical for Windows executable distribution. It establishes trust with users and prevents SmartScreen warnings.

## Prerequisites

1. **EV Code Signing Certificate** (Extended Validation)
   - Recommended providers: DigiCert, Sectigo, GlobalSign
   - Cost: ~$200-500/year
   - Required for: Windows SmartScreen bypass, macOS Gatekeeper

1. **Windows SDK** (for signtool.exe)
   - Download: [https://developer.microsoft.com/en-us/windows/downloads/windows-sdk/](https://developer.microsoft.com/en-us/windows/downloads/windows-sdk/)
   - Required component: "Windows SDK Signing Tools for Desktop Apps"

## Setup Instructions

### 1. Purchase EV Code Signing Certificate

- Apply through your chosen Certificate Authority
- Provide business verification documents
- Wait for approval (1-3 business days)
- Download certificate in PFX format

### 2. Install Certificate

````powershell
# Import certificate to Windows Certificate Store

certutil -importpfx certificate.pfx

# Or double-click the PFX file and follow the wizard

```text
### 3. Configure Environment

```powershell
# Run the setup script

.\scripts\setup-code-signing.ps1 -CertificatePath "path\to\certificate.pfx" -CertificatePassword "your_password"

```text
### 4. Sign Your Binaries

```powershell
# After building the Rust agent

cargo build --release

# Sign the executable

.\scripts\sign-binary.ps1 -BinaryPath "target\release\byebut-agent.exe"

```text
## Verification

```powershell
# Verify signature

signtool verify /pa /v target\release\byebut-agent.exe

# Check certificate details

certutil -v -verify target\release\byebut-agent.exe

```text
## CI/CD Integration

Add to your GitHub Actions workflow:

```yaml

- name: Sign Windows Binary
  if: matrix.os == 'windows-latest'
  env:
    BYEBUT_CODE_SIGN_CERT_PATH: ${{ secrets.CODE_SIGN_CERT_PATH }}
    BYEBUT_CODE_SIGN_CERT_PASSWORD: ${{ secrets.CODE_SIGN_CERT_PASSWORD }}
  run: |
    cargo build --release
    .\scripts\sign-binary.ps1 -BinaryPath "target\release\byebut-agent.exe"

```text
## Security Notes

- **Never commit** certificate files to version control
- Store certificate password in GitHub Secrets or equivalent
- Use hardware security module (HSM) for production if possible
- Monitor certificate expiration and renew in advance

## Troubleshooting

### "signtool.exe not found"

- Install Windows SDK with signing tools
- Add SDK bin directory to PATH

### "Certificate password incorrect"

- Verify password with certificate provider
- Check for special characters in password

### "Timestamp server unavailable"

- Try alternative timestamp servers:
  - `[http://timestamp.digicert.com`](http://timestamp.digicert.com`)
  - `[http://timestamp.sectigo.com`](http://timestamp.sectigo.com`)
  - `[http://timestamp.globalsign.com`](http://timestamp.globalsign.com`)

### "SmartScreen still shows warning"

- Ensure using EV certificate (not OV)
- Build reputation over time (more downloads = less warnings)
- Submit application to Microsoft SmartScreen whitelist

## Costs

- EV Code Signing Certificate: $200-500/year
- Windows SDK: Free
- No additional runtime costs

## Timeline

- Certificate application: 1-3 business days
- Setup: 30 minutes
- Integration: 1-2 hours

## References

- [Microsoft Code Signing Best Practices]([https://docs.microsoft.com/en-us/windows/win32/seccrypto/cryptography-tools](https://docs.microsoft.com/en-us/windows/win32/seccrypto/cryptography-tools))
- [DigiCert Code Signing Guide]([https://www.digicert.com/codesigning](https://www.digicert.com/codesigning))
- [Windows SDK Documentation]([https://docs.microsoft.com/en-us/windows/windows-sdk/](https://docs.microsoft.com/en-us/windows/windows-sdk/))
````
