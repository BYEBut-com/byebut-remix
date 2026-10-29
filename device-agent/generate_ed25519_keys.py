# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env python3
"""
ByeBut Device Agent - Ed25519 Key Pair Generator

This script generates a new Ed25519 key pair for signing device agent updates.

SECURITY CRITICAL:
- Run this ONCE to generate production keys
- Store the PRIVATE KEY in AWS Secrets Manager or similar secure storage
- NEVER commit the private key to git
- Embed the PUBLIC KEY in the device agent binary

Usage:
    python generate_ed25519_keys.py

Output:
    - private_key.hex: Private signing key (KEEP SECRET!)
    - public_key.hex: Public verification key (embed in agent)
    - keys_info.txt: Information about the keys
"""

import sys
import os
from datetime import datetime

def main():
    try:
        from nacl.signing import SigningKey
        import nacl.encoding
    except ImportError:
        print("❌ PyNaCl is not installed.")
        print("   Install with: pip install PyNaCl")
        sys.exit(1)

    print("=" * 70)
    print("ByeBut Device Agent - Ed25519 Key Generator")
    print("=" * 70)
    print()
    
    # Check if keys already exist
    if os.path.exists('private_key.hex') or os.path.exists('public_key.hex'):
        print("⚠️  WARNING: Key files already exist in this directory!")
        print()
        print("   Existing files:")
        if os.path.exists('private_key.hex'):
            print("   - private_key.hex")
        if os.path.exists('public_key.hex'):
            print("   - public_key.hex")
        print()
        response = input("   Overwrite? This will invalidate all previous signatures. (yes/no): ")
        if response.lower() != 'yes':
            print()
            print("❌ Cancelled. No keys were generated.")
            sys.exit(0)
        print()

    print("🔐 Generating Ed25519 key pair...")
    print()
    
    # Generate signing key (private key)
    signing_key = SigningKey.generate()
    
    # Derive verify key (public key)
    verify_key = signing_key.verify_key
    
    # Encode keys as hex strings
    private_key_hex = signing_key.encode(encoder=nacl.encoding.HexEncoder).decode('ascii')
    public_key_hex = verify_key.encode(encoder=nacl.encoding.HexEncoder).decode('ascii')
    
    # Save keys to files
    print("💾 Saving keys to files...")
    
    with open('private_key.hex', 'w') as f:
        f.write(private_key_hex)
    os.chmod('private_key.hex', 0o600)  # Read/write for owner only
    
    with open('public_key.hex', 'w') as f:
        f.write(public_key_hex)
    
    # Create info file
    info = f"""ByeBut Device Agent - Ed25519 Keys
Generated: {datetime.now().isoformat()}

PUBLIC KEY (embed in device agent):
{public_key_hex}

PRIVATE KEY: See private_key.hex (KEEP SECRET!)

Usage:
------

1. PRIVATE KEY (Sign updates on release server):
   - Store in AWS Secrets Manager: byebut/device-agent/signing-key
   - Use to sign every release binary
   - NEVER commit to git
   - NEVER share publicly

2. PUBLIC KEY (Verify updates on client devices):
   - Set environment variable: DEVICE_AGENT_PUBLIC_KEY={public_key_hex}
   - Or embed directly in auto_updater.py before building release
   - This key is public and safe to distribute

3. Signing an update (on release server):
   ```python
   from nacl.signing import SigningKey
   
   # Load private key
   with open('private_key.hex', 'r') as f:
       private_key_hex = f.read().strip()
   signing_key = SigningKey(bytes.fromhex(private_key_hex))
   
   # Sign the update file
   with open('agent_update_1.2.0.exe', 'rb') as f:
       file_content = f.read()
   signature = signing_key.sign(file_content).signature
   signature_hex = signature.hex()
   
   # Add signature to version.json
   version_info['signature'] = signature_hex
   ```

4. Update version.json format:
   ```json
   {{
     "version": "1.2.0",
     "download_url": "https://updates.byebut.com/agent_1.2.0.exe",
     "checksum": "sha256_hash",
     "signature": "{signature_hex}",
     "release_date": "2026-08-04"
   }}
   ```

Security Notes:
---------------
- Ed25519 provides 128-bit security (equivalent to 3072-bit RSA)
- Each signature is unique and cannot be reused for different files
- The agent will reject any update without a valid signature
- Rotate keys annually or if private key is compromised

Key Rotation:
-------------
If you need to rotate keys:
1. Generate new key pair
2. Sign new agent version with NEW private key
3. Build agent with NEW public key embedded
4. Deploy new agent to users (signed with OLD key)
5. After all users updated, can deprecate OLD key
"""
    
    with open('keys_info.txt', 'w') as f:
        f.write(info)
    
    print()
    print("✅ Keys generated successfully!")
    print()
    print("📁 Files created:")
    print(f"   - private_key.hex   (permissions: 0600 - owner read/write only)")
    print(f"   - public_key.hex")
    print(f"   - keys_info.txt")
    print()
    print("🔴 CRITICAL SECURITY STEPS:")
    print()
    print("   1. IMMEDIATELY move private_key.hex to secure storage:")
    print("      → AWS Secrets Manager")
    print("      → Azure Key Vault")
    print("      → HashiCorp Vault")
    print()
    print("   2. DELETE private_key.hex from this directory after storing")
    print()
    print("   3. NEVER commit private_key.hex to git")
    print()
    print("   4. Update device agent with public key:")
    print(f"      → Set: PUBLIC_KEY_HEX = \"{public_key_hex}\"")
    print("      → Or: DEVICE_AGENT_PUBLIC_KEY environment variable")
    print()
    print("=" * 70)
    print()
    print("📖 See keys_info.txt for complete usage instructions")
    print()

if __name__ == '__main__':
    main()
