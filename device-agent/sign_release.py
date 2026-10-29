# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env python3
"""
ByeBut Device Agent - Release Signing Script

This script signs a device agent release binary with the Ed25519 private key.

SECURITY: This script should ONLY run on the secure release server.
The private key should be loaded from secure storage (AWS Secrets Manager, etc.)

Usage:
    python sign_release.py <binary_file> [--private-key-file <path>]

Example:
    python sign_release.py agent_update_1.2.0.exe
    python sign_release.py agent_update_1.2.0.exe --private-key-file /secure/private_key.hex

Output:
    - Prints signature hex string
    - Prints checksum hex string
    - Creates version_info.json with all metadata
"""

import sys
import os
import json
import hashlib
import argparse
from datetime import datetime

def calculate_checksum(file_path: str) -> str:
    """Calculate SHA-256 checksum of file"""
    sha256_hash = hashlib.sha256()
    with open(file_path, 'rb') as f:
        for chunk in iter(lambda: f.read(4096), b''):
            sha256_hash.update(chunk)
    return sha256_hash.hexdigest()

def sign_file(file_path: str, private_key_hex: str) -> str:
    """Sign file with Ed25519 private key"""
    try:
        from nacl.signing import SigningKey
    except ImportError:
        print("❌ PyNaCl is not installed.")
        print("   Install with: pip install PyNaCl")
        sys.exit(1)
    
    # Load private key
    signing_key = SigningKey(bytes.fromhex(private_key_hex))
    
    # Read file content
    with open(file_path, 'rb') as f:
        file_content = f.read()
    
    # Sign the content
    signed = signing_key.sign(file_content)
    signature_hex = signed.signature.hex()
    
    return signature_hex

def main():
    parser = argparse.ArgumentParser(
        description='Sign ByeBut Device Agent release binary with Ed25519'
    )
    parser.add_argument(
        'binary_file',
        help='Path to the binary file to sign (e.g., agent_update_1.2.0.exe)'
    )
    parser.add_argument(
        '--private-key-file',
        default='private_key.hex',
        help='Path to private key file (default: private_key.hex)'
    )
    parser.add_argument(
        '--version',
        help='Version string (default: extracted from filename)'
    )
    parser.add_argument(
        '--download-url',
        help='Download URL for the update'
    )
    parser.add_argument(
        '--changelog',
        default='Bug fixes and improvements',
        help='Changelog text'
    )
    parser.add_argument(
        '--mandatory',
        action='store_true',
        help='Mark this update as mandatory'
    )
    
    args = parser.parse_args()
    
    # Verify binary file exists
    if not os.path.exists(args.binary_file):
        print(f"❌ Binary file not found: {args.binary_file}")
        sys.exit(1)
    
    # Verify private key file exists
    if not os.path.exists(args.private_key_file):
        print(f"❌ Private key file not found: {args.private_key_file}")
        print()
        print("   Generate keys with: python generate_ed25519_keys.py")
        print("   Or specify path with: --private-key-file <path>")
        sys.exit(1)
    
    print("=" * 70)
    print("ByeBut Device Agent - Release Signing")
    print("=" * 70)
    print()
    
    # Load private key
    print(f"🔐 Loading private key from: {args.private_key_file}")
    with open(args.private_key_file, 'r') as f:
        private_key_hex = f.read().strip()
    
    if len(private_key_hex) != 64:
        print(f"❌ Invalid private key format (expected 64 hex chars, got {len(private_key_hex)})")
        sys.exit(1)
    
    print("✅ Private key loaded")
    print()
    
    # Extract version from filename if not provided
    version = args.version
    if not version:
        filename = os.path.basename(args.binary_file)
        # Try to extract version from filename like "agent_update_1.2.0.exe"
        parts = filename.replace('.exe', '').replace('.bin', '').split('_')
        for part in parts:
            if '.' in part and part[0].isdigit():
                version = part
                break
        if not version:
            version = "1.0.0"
            print(f"⚠️  Could not extract version from filename, using default: {version}")
    
    print(f"📦 Signing release: {os.path.basename(args.binary_file)}")
    print(f"📌 Version: {version}")
    print()
    
    # Calculate file size
    file_size = os.path.getsize(args.binary_file)
    print(f"📊 File size: {file_size:,} bytes ({file_size / 1024 / 1024:.2f} MB)")
    print()
    
    # Calculate checksum
    print("🔐 Calculating SHA-256 checksum...")
    checksum = calculate_checksum(args.binary_file)
    print(f"✅ Checksum: {checksum}")
    print()
    
    # Sign the file
    print("🔐 Signing with Ed25519 private key...")
    signature = sign_file(args.binary_file, private_key_hex)
    print(f"✅ Signature: {signature}")
    print()
    
    # Create version info
    download_url = args.download_url or f"https://updates.byebut.com/{os.path.basename(args.binary_file)}"
    
    version_info = {
        "version": version,
        "release_date": datetime.now().strftime("%Y-%m-%d"),
        "download_url": download_url,
        "checksum": checksum,
        "signature": signature,
        "size_bytes": file_size,
        "changelog": args.changelog,
        "mandatory": args.mandatory
    }
    
    # Save to file
    output_file = f"version_info_{version}.json"
    with open(output_file, 'w') as f:
        json.dump(version_info, f, indent=2)
    
    print("📄 Version info saved to:", output_file)
    print()
    print("=" * 70)
    print()
    print("✅ Release signed successfully!")
    print()
    print("📋 Next steps:")
    print()
    print("   1. Upload binary to release server:")
    print(f"      → {download_url}")
    print()
    print("   2. Update version.json on update server with this content:")
    print()
    print(json.dumps(version_info, indent=2))
    print()
    print("   3. Test signature verification:")
    print(f"      → Install updated agent on test device")
    print(f"      → Check logs for '✅ Ed25519 signature verification PASSED'")
    print()
    print("=" * 70)

if __name__ == '__main__':
    main()
