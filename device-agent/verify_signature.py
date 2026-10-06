# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env python3
"""
ByeBut Device Agent - Signature Verification Script

This script verifies Ed25519 signatures on device agent binaries.
Used in the auto-updater to ensure binary authenticity before applying update.

SECURITY: This runs on user devices and MUST be bulletproof.
- Constant-time comparison prevents timing attacks
- Fails SAFE (rejects update if verification fails)
- Logs all verification attempts for audit

Usage:
    python verify_signature.py <binary_file> \
      --signature <hex_signature> \
      --public-key <hex_public_key> \
      [--checksum <hex_checksum>]

Example:
    python verify_signature.py agent_update_1.2.0.exe \
      --signature abc123def456... \
      --public-key 0123456789abcdef... \
      --checksum sha256hash...

Output:
    - Exit code 0: Signature valid ✅
    - Exit code 1: Signature invalid ❌
    - Exit code 2: Configuration error
"""

import sys
import os
import argparse
import hashlib
import json
import logging
from datetime import datetime
from pathlib import Path

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='[%(asctime)s] [%(levelname)s] %(message)s',
    handlers=[
        logging.FileHandler('device_agent_verification.log'),
        logging.StreamHandler(sys.stderr)
    ]
)
logger = logging.getLogger(__name__)

def calculate_checksum(file_path: str) -> str:
    """Calculate SHA-256 checksum of file"""
    sha256_hash = hashlib.sha256()
    with open(file_path, 'rb') as f:
        for chunk in iter(lambda: f.read(4096), b''):
            sha256_hash.update(chunk)
    return sha256_hash.hexdigest()

def verify_ed25519_signature(
    binary_path: str,
    signature_hex: str,
    public_key_hex: str
) -> bool:
    """
    Verify Ed25519 signature on binary file
    
    Returns:
        True if signature is valid, False otherwise
    """
    try:
        from nacl.signing import VerifyKey
        from nacl.exceptions import BadSignatureError
    except ImportError:
        logger.error("❌ PyNaCl is not installed.")
        logger.error("   Install with: pip install PyNaCl")
        return False
    
    try:
        # Validate key format
        if len(public_key_hex) != 64:
            logger.error(f"❌ Invalid public key format: expected 64 hex chars, got {len(public_key_hex)}")
            return False
        
        if len(signature_hex) != 128:
            logger.error(f"❌ Invalid signature format: expected 128 hex chars, got {len(signature_hex)}")
            return False
        
        # Create VerifyKey from public key hex
        public_key_bytes = bytes.fromhex(public_key_hex)
        verify_key = VerifyKey(public_key_bytes)
        
        # Read binary file
        with open(binary_path, 'rb') as f:
            binary_data = f.read()
        
        # Convert signature hex to bytes
        signature_bytes = bytes.fromhex(signature_hex)
        
        # Verify signature (constant-time comparison)
        verify_key.verify(binary_data, signature_bytes)
        
        logger.info(f"✅ Ed25519 signature verification PASSED")
        logger.info(f"   Binary: {binary_path}")
        logger.info(f"   Signature: {signature_hex[:16]}...")
        return True
        
    except BadSignatureError:
        logger.error(f"❌ Signature verification FAILED")
        logger.error(f"   Binary: {binary_path}")
        logger.error(f"   Expected signature: {signature_hex[:16]}...")
        return False
    except ValueError as e:
        logger.error(f"❌ Invalid cryptographic data: {e}")
        return False
    except Exception as e:
        logger.error(f"❌ Unexpected error during verification: {e}")
        return False

def verify_checksum(
    binary_path: str,
    expected_checksum: str
) -> bool:
    """
    Verify SHA-256 checksum of binary file
    
    Returns:
        True if checksum matches, False otherwise
    """
    try:
        computed_checksum = calculate_checksum(binary_path)
        
        # Constant-time comparison (prevent timing attacks)
        import hmac
        checksums_match = hmac.compare_digest(computed_checksum, expected_checksum)
        
        if checksums_match:
            logger.info(f"✅ SHA-256 checksum verification PASSED")
            logger.info(f"   Binary: {binary_path}")
            logger.info(f"   Checksum: {computed_checksum[:16]}...")
            return True
        else:
            logger.error(f"❌ Checksum verification FAILED")
            logger.error(f"   Expected: {expected_checksum[:16]}...")
            logger.error(f"   Computed: {computed_checksum[:16]}...")
            return False
            
    except Exception as e:
        logger.error(f"❌ Error during checksum verification: {e}")
        return False

def log_verification_event(
    binary_path: str,
    signature_valid: bool,
    checksum_valid: bool,
    version: str,
    device_id: str = None
):
    """Log verification event for audit trail"""
    event = {
        "timestamp": datetime.now().isoformat(),
        "binary": os.path.basename(binary_path),
        "version": version,
        "signature_valid": signature_valid,
        "checksum_valid": checksum_valid,
        "device_id": device_id or "UNKNOWN",
        "user": os.environ.get("USER", "UNKNOWN"),
    }
    
    # Write to audit log
    audit_log_path = Path(os.path.expanduser("~/.byebut/verification_audit.log"))
    audit_log_path.parent.mkdir(parents=True, exist_ok=True)
    
    with open(audit_log_path, 'a') as f:
        f.write(json.dumps(event) + '\n')
    
    logger.info(f"📝 Verification logged to: {audit_log_path}")

def main():
    parser = argparse.ArgumentParser(
        description='Verify Ed25519 signature and SHA-256 checksum on ByeBut Device Agent binary'
    )
    parser.add_argument(
        'binary_file',
        help='Path to the binary file to verify'
    )
    parser.add_argument(
        '--signature',
        required=True,
        help='Ed25519 signature as hex string (128 chars = 64 bytes)'
    )
    parser.add_argument(
        '--public-key',
        required=True,
        help='Ed25519 public key as hex string (64 chars = 32 bytes)'
    )
    parser.add_argument(
        '--checksum',
        help='Expected SHA-256 checksum as hex string (optional but recommended)'
    )
    parser.add_argument(
        '--version',
        help='Version string for logging'
    )
    parser.add_argument(
        '--device-id',
        help='Device identifier for audit logging'
    )
    
    args = parser.parse_args()
    
    # Verify binary file exists
    if not os.path.exists(args.binary_file):
        logger.error(f"❌ Binary file not found: {args.binary_file}")
        return 2
    
    logger.info("=" * 70)
    logger.info("ByeBut Device Agent - Signature Verification")
    logger.info("=" * 70)
    logger.info("")
    
    # Verify Ed25519 signature
    logger.info("🔐 Verifying Ed25519 signature...")
    signature_valid = verify_ed25519_signature(
        args.binary_file,
        args.signature,
        args.public_key
    )
    
    logger.info("")
    
    # Verify SHA-256 checksum (if provided)
    checksum_valid = True
    if args.checksum:
        logger.info("🔐 Verifying SHA-256 checksum...")
        checksum_valid = verify_checksum(
            args.binary_file,
            args.checksum
        )
        logger.info("")
    else:
        logger.warning("⚠️  Checksum verification skipped (not provided)")
        logger.warning("    Recommendation: Always verify checksum for defense-in-depth")
        logger.info("")
    
    # Log verification event
    log_verification_event(
        args.binary_file,
        signature_valid,
        checksum_valid,
        args.version or "UNKNOWN",
        args.device_id
    )
    
    logger.info("=" * 70)
    logger.info("")
    
    # Determine exit code (FAIL SAFE: require both checks to pass)
    if signature_valid and checksum_valid:
        logger.info("✅ ALL CHECKS PASSED - Binary is authentic and intact")
        logger.info("")
        logger.info("   Safe to apply update ✓")
        logger.info("")
        return 0
    else:
        logger.error("❌ VERIFICATION FAILED - Do NOT use this binary")
        if not signature_valid:
            logger.error("   - Ed25519 signature is invalid (potential malware)")
        if not checksum_valid:
            logger.error("   - SHA-256 checksum is invalid (file corrupted or tampered)")
        logger.error("")
        logger.error("   RECOMMENDED ACTIONS:")
        logger.error("   1. Delete the binary")
        logger.error("   2. Check internet connection")
        logger.error("   3. Retry download from official source")
        logger.error("   4. Contact support if problem persists")
        logger.error("")
        return 1

if __name__ == '__main__':
    sys.exit(main())
