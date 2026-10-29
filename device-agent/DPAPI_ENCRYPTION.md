# Windows DPAPI Encryption Guide

## Overview

The ByeBut Device Agent uses Windows Data Protection API (DPAPI) to encrypt the `agent_state.json` file, which contains sensitive device credentials:

- Device ID
- Device Token (authentication credential)
- Registration Code
- Unlock Tokens
- Enforcement Status

## Why DPAPI?

**Security Benefits:**

- **Machine-Bound**: Encryption keys are tied to the specific Windows machine
- **User-Bound**: Can optionally tie encryption to the specific Windows user account
- **Transparent**: No key management needed - uses Windows credential store
- **Hardware-Accelerated**: Leverages Windows Crypto API for performance
- **Standard**: Built-in to Windows, no external dependencies

**Threat Model:**

- ✅ Protects against file system theft (e.g., stolen hard drive)
- ✅ Protects against attackers without machine access
- ✅ Protects against extraction via file copy
- ⚠️ Does NOT protect against local user with admin privileges on the same machine
- ⚠️ Does NOT protect against DLL injection attacks

## How It Works

### Encryption Flow

```
┌─────────────────────────────────────────────────────────────┐
│ DeviceAgent                                                 │
│  - save_state()                                             │
│    └─> Convert state dict to JSON                          │
│         └─> Encrypt with DPAPI (if Windows)                │
│              └─> Add integrity hash (SHA256)               │
│                   └─> Base64 encode                        │
│                        └─> Write to agent_state.json       │
└─────────────────────────────────────────────────────────────┘
```

### Decryption Flow

```
┌─────────────────────────────────────────────────────────────┐
│ DeviceAgent                                                 │
│  - load_state()                                             │
│    └─> Read from agent_state.json                          │
│         └─> Base64 decode                                  │
│              └─> Decrypt with DPAPI                        │
│                   └─> Verify integrity hash (SHA256)       │
│                        └─> Parse JSON                      │
│                             └─> Load into agent state      │
└─────────────────────────────────────────────────────────────┘
```

## Technical Details

### DPAPI API Calls

```python
# Encryption
CryptProtectData(
    pDataIn=plaintext_with_hash,
    dwFlags=CRYPTPROTECT_UI_FORBIDDEN,
    # Result: encrypted_bytes
)

# Decryption
CryptUnprotectData(
    pDataIn=encrypted_bytes,
    dwFlags=CRYPTPROTECT_UI_FORBIDDEN,
    # Result: plaintext_with_hash
)
```

### Data Structure

```
┌──────────────────────────────────┐
│ Base64-Encoded Encrypted Data    │
└──────────────────────────────────┘
         │
         └─> Decrypt with DPAPI

┌──────────────────────────────────┐
│ Plaintext with Integrity Hash    │
│ ┌────────────────────────────┐   │
│ │ SHA256 Hash (32 bytes)     │   │
│ ├────────────────────────────┤   │
│ │ Original JSON Data         │   │
│ │ {                          │   │
│ │   "device_id": "...",      │   │
│ │   "device_token": "...",   │   │
│ │   ...                      │   │
│ │ }                          │   │
│ └────────────────────────────┘   │
└──────────────────────────────────┘
```

## Implementation

### Windows (Encrypted)

```python
from dpapi_encryption import EncryptedStateFile

# Initialize
encrypted_state = EncryptedStateFile('/path/to/agent_state.json')

# Load (automatic decryption)
state = encrypted_state.load()

# Modify state
state['device_id'] = 'new-value'

# Save (automatic encryption)
encrypted_state.save(state)
```

### Non-Windows Platforms (Fallback)

On macOS, Linux, or when DPAPI is unavailable:

- Falls back to **unencrypted JSON** storage
- Logs a warning: `DPAPI encryption not available`
- Ensures agent_state.json has restrictive permissions (0o600)

**Recommendation**: For production, deploy Device Agent on Windows with DPAPI enabled.

## Security Considerations

### Scope Options

**CURRENT_USER** (Recommended)

- Encryption tied to current Windows user
- Only that user can decrypt
- Best for multi-user systems
- Default in ByeBut

**LOCAL_MACHINE**

- Encryption tied to machine only
- Any user on machine can decrypt
- Simpler but less secure
- Use only if single-user machine

```python
# Use LOCAL_MACHINE scope (less secure)
encryption = DPAPIEncryption(scope='LOCAL_MACHINE')
```

### File Permissions

After encryption, the file has standard permissions:

- **Windows**: Inherited from parent directory
- **Unix**: 0o600 (read/write only for owner)

### Integrity Verification

- Each encrypted file includes a SHA256 integrity hash
- Hash is verified during decryption
- Prevents tampering with encrypted data
- Failed verification logs error and prevents loading corrupted state

## Troubleshooting

### "DPAPI not available"

**Symptoms:**

```
[DPAPI] DPAPI encryption not available on linux.
Agent state file will NOT be encrypted.
```

**Solution:**

- Agent is running on non-Windows platform
- Encrypt locally on Windows before deployment
- Or use alternative encryption solution

### "Decryption failed: Integrity check failed"

**Symptoms:**

```
[DPAPI] Integrity check failed - data may be corrupted
```

**Causes:**

- State file was corrupted
- File was manually edited after encryption
- Encryption key changed (shouldn't happen with DPAPI)

**Solution:**

- Restore from backup: `EncryptedStateFile.restore_backup()`
- Or delete agent_state.json and re-register device

### "CryptProtectData failed"

**Symptoms:**

```
[DPAPI] CryptProtectData call failed: ...
```

**Causes:**

- DPAPI service not running (should auto-start on Windows)
- Permission issues
- Corrupted Windows registry

**Solution:**

- Restart Windows
- Run agent with elevated privileges
- Check Windows Event Viewer for DPAPI errors

## Testing

### Test DPAPI Encryption

```bash
# Run test from device-agent directory
python dpapi_encryption.py
```

Expected output:

```
[TEST] Testing DPAPI encryption...
[TEST] Original data: {"device_id": "test-device-123", ...}
[TEST] Encrypted (first 50 chars): Ao5Kz9xL2mN4pQ7rT8vW1xY3zB5cD6eF7gH8i9j...
[TEST] Decrypted data: {"device_id": "test-device-123", ...}
[TEST] ✅ Encryption/decryption test PASSED
```

### Verify Encryption in agent_state.json

```bash
# Check if file is encrypted (won't contain plain JSON)
cat agent_state.json
# Should show Base64-encoded data, NOT readable JSON

# Compare with backup
cat agent_state.json.backup
# Original unencrypted format for comparison
```

## Deployment Checklist

- [ ] Deploy Device Agent on Windows machines only
- [ ] Verify DPAPI encryption is enabled in logs: `[DeviceAgent] Encrypted state file handler initialized`
- [ ] Confirm agent_state.json is encrypted (not readable plaintext)
- [ ] Backup original agent_state.json before deployment
- [ ] Test decryption by restarting agent and verifying state loads correctly
- [ ] Monitor for DPAPI errors in logs

## Related Files

- `device-agent/dpapi_encryption.py` - DPAPI encryption implementation
- `device-agent/main.py` - DeviceAgent using encrypted state
- `device-agent/agent_state.json` - Encrypted state file (binary/Base64)

## References

- [Windows DPAPI Documentation](https://docs.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata)
- [CryptProtectData API](https://docs.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata)
- [Data Protection API (DPAPI) Overview](https://docs.microsoft.com/en-us/windows-hardware/drivers/debugger/dpapi)

## Future Enhancements

- [ ] Support for key rotation (periodically re-encrypt with new keys)
- [ ] Encrypted backup creation and restoration
- [ ] Hardware security module (HSM) integration
- [ ] Cross-platform encryption support (NaCl, libsodium)
- [ ] Encrypted logging for sensitive operations
