# Device Agent - Ed25519 Key Deployment Guide

**Status:** Production Ready  
**Date:** August 5, 2026

---

## 🔐 Key Deployment Process

### Phase 1: Generate Ed25519 Keys (Development)

**Location:** Development machine (secure, offline if possible)

```bash
cd device-agent
python3 generate_ed25519_keys.py

# Output:
# ✅ Keys generated successfully!
# Files created:
#    - private_key.hex   (permissions: 0600 - owner read/write only)
#    - public_key.hex
#    - keys_info.txt
```

**Verification:**

```bash
# Verify key format
wc -c private_key.hex  # Should be 64 characters (32 bytes hex)
wc -c public_key.hex   # Should be 64 characters (32 bytes hex)

# Verify permissions
ls -la private_key.hex
# Should show: -rw------- (0600)
```

---

### Phase 2: Store Private Key Securely (Production)

**Location:** AWS Secrets Manager (or similar secure vault)

#### Option A: AWS Secrets Manager (Recommended)

```bash
# 1. Read private key
PRIVATE_KEY=$(cat private_key.hex)

# 2. Create secret in AWS
aws secretsmanager create-secret \
  --name byebut/device-agent/signing-key \
  --description "ByeBut Device Agent - Ed25519 Private Key for Release Signing" \
  --secret-string "$PRIVATE_KEY" \
  --region us-east-1 \
  --tags Key=Environment,Value=Production Key=Component,Value=DeviceAgent

# 3. Verify creation
aws secretsmanager get-secret-value \
  --secret-id byebut/device-agent/signing-key \
  --region us-east-1
```

#### Option B: HashiCorp Vault

```bash
vault secrets enable -version=2 -path=secrets kv

vault kv put secrets/byebut/device-agent/signing-key \
  private_key="$(cat private_key.hex)" \
  created="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

vault kv get secrets/byebut/device-agent/signing-key
```

#### Option C: Azure Key Vault

```bash
az keyvault secret set \
  --vault-name "byebut-prod-vault" \
  --name "device-agent-signing-key" \
  --value "$(cat private_key.hex)"

az keyvault secret show \
  --vault-name "byebut-prod-vault" \
  --name "device-agent-signing-key"
```

#### Post-Storage Checklist:

- [ ] Private key stored successfully
- [ ] Access logs show only authorized users can view
- [ ] Encryption at rest enabled
- [ ] Backup configured (if applicable)
- [ ] **DELETE** `private_key.hex` from development machine
- [ ] **VERIFY** file is actually deleted (not in trash)

---

### Phase 3: Embed Public Key in Device Agent

**Location:** Rust Device Agent (`rust-device-agent/src/main.rs`)

```rust
// Generated: 2026-08-05
// Command: python3 device-agent/generate_ed25519_keys.py
// Security: This key is public and verified by backend
// DO NOT embed any other key. Verify fingerprint matches backend:
//   echo "public_key.hex" | sha256sum

/// Ed25519 public key for verifying signed device agent updates
/// This key is constant across all devices and verifiable through backend API
const DEVICE_AGENT_PUBLIC_KEY: &str = "abc123def456..."; // 64 hex chars = 32 bytes

// Later in code:
pub async fn verify_update_signature(
    binary_data: &[u8],
    signature_hex: &str,
) -> Result<bool, Box<dyn std::error::Error>> {
    use ed25519_dalek::{PublicKey, Signature};

    // Parse public key from constant
    let public_key_bytes: [u8; 32] = hex::decode(DEVICE_AGENT_PUBLIC_KEY)?
        .try_into()
        .map_err(|_| "Invalid public key length")?;
    let public_key = PublicKey::from_bytes(&public_key_bytes)?;

    // Parse signature
    let signature_bytes: Vec<u8> = hex::decode(signature_hex)?;
    let signature = Signature::from_bytes(&signature_bytes);

    // Verify (constant-time)
    match public_key.verify_strict(binary_data, &signature) {
        Ok(_) => Ok(true),
        Err(_) => Ok(false),
    }
}
```

#### Verification:

```bash
# Verify key matches between development and source code
diff public_key.hex <(grep -oP "(?<=const DEVICE_AGENT_PUBLIC_KEY: &str = \")[^\"]*" rust-device-agent/src/main.rs)

# Verify checksum
echo "$(cat public_key.hex)" | sha256sum
# Note this value for verification against backend
```

---

### Phase 4: Configure Release Server

**Location:** CI/CD Pipeline (GitHub Actions or similar)

#### Environment Variables Required:

```bash
# Must be set in GitHub Secrets (or equivalent)
DEVICE_AGENT_SIGNING_KEY_ID="byebut/device-agent/signing-key"  # AWS Secrets Manager ID
AWS_REGION="us-east-1"
AWS_ACCESS_KEY_ID="***"
AWS_SECRET_ACCESS_KEY="***"
```

#### Signing Workflow (GitHub Actions):

```yaml
# .github/workflows/release-device-agent.yml

name: Release Device Agent

on:
  push:
    tags:
      - 'device-agent-v*'

jobs:
  sign-and-release:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3

      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v1
        with:
          aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
          aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          aws-region: us-east-1

      - name: Fetch private key from Secrets Manager
        run: |
          PRIVATE_KEY=$(aws secretsmanager get-secret-value \
            --secret-id byebut/device-agent/signing-key \
            --region us-east-1 \
            --query SecretString \
            --output text)
          echo "DEVICE_AGENT_PRIVATE_KEY=$PRIVATE_KEY" >> $GITHUB_ENV

      - name: Build device agent binary
        run: |
          cd rust-device-agent
          cargo build --release

      - name: Sign release binary
        run: |
          # Store private key temporarily
          echo "${{ env.DEVICE_AGENT_PRIVATE_KEY }}" > /tmp/private_key.hex
          chmod 600 /tmp/private_key.hex

          # Sign the binary
          python3 device-agent/sign_release.py \
            rust-device-agent/target/release/byebut-agent \
            --private-key-file /tmp/private_key.hex \
            --version $(echo $GITHUB_REF | sed 's/refs\/tags\/device-agent-//')

          # Clean up private key
          rm /tmp/private_key.hex

      - name: Upload to CDN
        run: |
          # Upload binary to CDN (Cloudflare, AWS S3, etc.)
          aws s3 cp rust-device-agent/target/release/byebut-agent \
            s3://byebut-updates/$(echo $GITHUB_REF | sed 's/refs\/tags\/device-agent-//') \
            --metadata "Content-Type=application/octet-stream"

      - name: Register version in backend
        run: |
          # POST /api/device-updates to register new version
          curl -X POST https://api.byebut.com/api/device-updates/register \
            -H "Authorization: Bearer ${{ secrets.BACKEND_API_TOKEN }}" \
            -H "Content-Type: application/json" \
            -d @version_info_*.json
```

---

### Phase 5: Verify Deployment

#### Backend Verification:

```bash
# 1. Check version info is accessible
curl https://api.byebut.com/api/device-updates/version \
  -H "platform: windows" \
  -H "architecture: x64"

# Response should include:
# {
#   "signature": "abc123...",  (128 hex chars)
#   "checksum": "def456...",   (64 hex chars)
#   "version": "1.2.0"
# }

# 2. Download binary and verify
curl https://api.byebut.com/api/device-updates/download/1.2.0 \
  -o agent.bin \
  -v

# Check headers:
# X-SHA256-Checksum: [correct hash]
# X-Ed25519-Signature: [correct sig]

# 3. Verify checksum
shasum -a 256 agent.bin
# Should match X-SHA256-Checksum header
```

#### Device Verification:

```bash
# 1. On device, fetch version info
curl https://api.byebut.com/api/device-updates/version \
  -o version_info.json

# 2. Download binary
curl https://api.byebut.com/api/device-updates/download/1.2.0 \
  -o agent.bin

# 3. Verify signature (uses embedded public key)
python3 device-agent/verify_signature.py agent.bin \
  --signature $(grep signature version_info.json | cut -d'"' -f4) \
  --public-key abc123def456... \
  --checksum $(grep checksum version_info.json | cut -d'"' -f4)

# Expected: ✅ ALL CHECKS PASSED
```

---

## 🔄 Key Rotation Process

**When to Rotate:**

- Annually (security best practice)
- If private key is compromised
- Before major version release

**Process:**

```bash
# 1. Generate new key pair (on secure machine)
python3 device-agent/generate_ed25519_keys.py
# → Creates new_private_key.hex, new_public_key.hex

# 2. Sign current device agent with NEW key
python3 device-agent/sign_release.py agent_binary \
  --private-key-file new_private_key.hex \
  --version "1.3.0-new-key"

# 3. Store NEW private key in secrets manager
aws secretsmanager create-secret \
  --name byebut/device-agent/signing-key-v2 \
  --secret-string "$(cat new_private_key.hex)"

# 4. Create transitional release:
#    - Build agent with BOTH old and new public keys
#    - Sign with NEW private key
#    - Deploy to all users

# 5. After all users updated:
#    - Build agent with only NEW public key
#    - Sign with NEW private key
#    - Deploy as mandatory update
#    - Deprecate OLD key

# 6. Cleanup:
#    - Archive old key (but keep for verification of past releases)
#    - Delete old key from active rotation
#    - Update documentation
```

---

## 📋 Security Checklist

- [ ] Private key generated on secure machine
- [ ] Private key never committed to git
- [ ] Private key stored in AWS Secrets Manager (or equivalent)
- [ ] Private key file deleted from development machine
- [ ] Public key embedded in device agent source code
- [ ] Public key fingerprint verified against backend
- [ ] Release signing automated in CI/CD (no manual steps)
- [ ] All binaries signed before deployment
- [ ] Verification script tested on real device
- [ ] Audit logging configured for all signature verifications
- [ ] Key rotation policy documented
- [ ] Incident response plan for key compromise

---

## 🚨 Emergency Procedures

### If Private Key is Compromised:

1. **Immediately:**
   - Delete compromised key from Secrets Manager
   - Revoke AWS credentials that accessed the key
   - Generate new key pair

2. **Within 1 hour:**
   - Build emergency release with new public key
   - Sign with new private key
   - Deploy as mandatory update

3. **Communication:**
   - Notify all device owners of security update
   - Recommend immediate device update
   - Explain that old signatures are no longer accepted

4. **Verification:**
   - Monitor device update endpoint for successful verifications
   - Check audit logs for any invalid signature attempts
   - Confirm all devices have updated within SLA

### If Public Key Was Exposed:

1. **Assess:** Was corresponding private key also exposed?
   - If YES → Follow "Private Key Compromised" procedure
   - If NO → Low risk (public key is meant to be public)

2. **Options:**
   - Continue operation (public keys are meant to be distributed)
   - Or rotate keys proactively as scheduled maintenance

---

## 📊 Monitoring & Alerting

### CloudWatch Alarms (AWS):

```json
{
  "AlarmName": "DeviceAgent-SigningKeyAccess",
  "MetricName": "GetSecretValue",
  "Namespace": "AWS/SecretsManager",
  "Statistic": "Sum",
  "Period": 300,
  "EvaluationPeriods": 1,
  "Threshold": 100,
  "ComparisonOperator": "GreaterThanThreshold",
  "AlarmActions": ["arn:aws:sns:..."]
}
```

### Audit Logging:

```sql
-- Check who accessed the signing key
SELECT event_name, user_identity, timestamp
FROM aws_cloudtrail_logs
WHERE resource_name = 'byebut/device-agent/signing-key'
ORDER BY timestamp DESC
LIMIT 100;
```

---

## 📞 Support & Troubleshooting

### Signature Generation Fails:

```bash
# Check PyNaCl installed
pip list | grep PyNaCl

# Regenerate if needed
python3 device-agent/generate_ed25519_keys.py

# Test signing script
python3 device-agent/sign_release.py test_binary --help
```

### Signature Verification Fails on Device:

```bash
# 1. Verify public key matches
echo "EMBEDDED_KEY" | sha256sum
echo "$(cat public_key.hex)" | sha256sum

# 2. Verify signature format (128 hex chars)
echo "$SIGNATURE" | wc -c  # Should be 129 (128 + newline)

# 3. Check binary not modified
shasum -a 256 binary
# Compare with backend X-SHA256-Checksum header

# 4. Check device time sync (relevant for updates)
date
ntpstat  # Verify NTP sync
```

---

## References

- [RFC 8032 - Edwards-Curve Digital Signature Algorithm (EdDSA)](https://datatracker.ietf.org/doc/html/rfc8032)
- [NaCl Crypto Library](https://nacl.cr.yp.to/)
- [AWS Secrets Manager Best Practices](https://docs.aws.amazon.com/secretsmanager/latest/userguide/best-practices.html)
- [Device Agent Security Integration Guide](./DEVICE_AGENT_SECURITY_INTEGRATION.md)

---

## Auto-update manifest (producción)

El agente consulta `GET {backend}/api/v1/device-agent/version` (definido en
`server/routes/deviceAgent.ts`). El manifest se configura 100% por variables de
entorno del backend — no requiere deploy de código:

| Variable                        | Descripción                      |
| ------------------------------- | -------------------------------- |
| `BYEBUT_AGENT_LATEST_VERSION`   | Versión nueva, ej. `1.1.0`       |
| `BYEBUT_AGENT_DOWNLOAD_URL`     | URL del binario/instalador nuevo |
| `BYEBUT_AGENT_CHECKSUM_SHA256`  | SHA-256 del archivo              |
| `BYEBUT_AGENT_SIGNATURE`        | Firma Ed25519 del binario        |
| `BYEBUT_AGENT_RELEASE_DATE`     | Fecha del release (ISO)          |
| `BYEBUT_AGENT_CHANGELOG`        | Texto visible para el usuario    |
| `BYEBUT_AGENT_UPDATE_MANDATORY` | `true` fuerza la actualización   |
| `BYEBUT_AGENT_SIZE_BYTES`       | Tamaño del paquete               |

### Publicar un release firmado

1. Rebuildear: `python -m PyInstaller ByeButAgent.spec --noconfirm`
2. Firmar: `python sign_release.py dist/ByeButAgent.exe --private-key-file <private_key.hex>`
   (la clave privada vive en Railway secrets como `DEVICE_AGENT_PRIVATE_KEY`;
   la pública está embebida en `auto_updater.py`)
3. Subir el binario al CDN (R2) y setear las env vars del backend con la
   versión, URL, checksum y firma que imprime el script.
4. El agente verifica firma Ed25519 + checksum antes de aplicar; sin
   `BYEBUT_AGENT_LATEST_VERSION` el manifest devuelve `version: null` y el
   auto-update queda inerte (seguro por defecto).
