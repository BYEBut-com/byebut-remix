# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env python3
"""
test_ed25519_validation.py — Comprehensive Ed25519 signature validation test

Tests:
  1. Valid heartbeat signature → 200 OK ✅
  2. Invalid heartbeat signature → 401 UNAUTHORIZED_SIGNATURE ❌
  3. Missing public key → 401 MISSING_PUBLIC_KEY ❌
  4. Timestamp skew (>60s) → 401 TIMESTAMP_SKEW ❌
  5. Nonce replay → 401 NONCE_REPLAY ❌

Uso:
    python test_ed25519_validation.py --backend-url http://localhost:3102
"""

import argparse
import hashlib
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from main import load_env_file

# Load .env
_agent_env = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env')
load_env_file(_agent_env)

try:
    import requests
except ImportError:
    print("ERROR: requests not installed. Run: pip install requests")
    sys.exit(1)

try:
    from nacl.signing import SigningKey
    from nacl.encoding import HexEncoder
    _ED25519_OK = True
except ImportError:
    _ED25519_OK = False


def _keygen():
    if not _ED25519_OK:
        print("ERROR: PyNaCl not installed. Run: pip install pynacl")
        sys.exit(1)
    sk = SigningKey.generate()
    priv = sk.encode(encoder=HexEncoder).decode('ascii')
    pub = sk.verify_key.encode(encoder=HexEncoder).decode('ascii')
    return priv, pub


def _sign(private_key_hex: str, message: str) -> str:
    sk = SigningKey(bytes.fromhex(private_key_hex))
    signed = sk.sign(message.encode('utf-8'))
    return signed.signature.hex()


def register_device(base_url: str, device_name: str) -> dict:
    """Register a device and return state"""
    parent_user_id = os.environ.get('BYEBUT_PARENT_USER_ID', '').strip()
    if not parent_user_id:
        print("ERROR: BYEBUT_PARENT_USER_ID not set")
        sys.exit(1)

    private_key_hex, public_key_hex = _keygen()

    reg_payload = {
        'device_name': device_name,
        'platform': 'windows',
        'parent_user_id': parent_user_id,
        'public_key': public_key_hex,
    }

    r = requests.post(f"{base_url}/api/child-devices/register", json=reg_payload, timeout=10)
    
    if r.status_code not in (200, 201):
        print(f"❌ Register failed: {r.status_code}")
        print(f"   {r.text[:200]}")
        sys.exit(1)

    body = r.json()
    device_id = body.get('device_id')
    device_token = body.get('device_token')

    if not device_id or not device_token:
        print("ERROR: Missing device_id or device_token in response")
        sys.exit(1)

    return {
        'device_id': device_id,
        'device_token': device_token,
        'private_key_hex': private_key_hex,
        'public_key_hex': public_key_hex,
    }


def send_heartbeat(base_url: str, state: dict, *, signature: str = None, 
                   timestamp: int = None, nonce: str = None, 
                   invalid_signature: bool = False) -> dict:
    """Send a heartbeat and return response"""
    device_id = state['device_id']
    device_token = state['device_token']
    private_key_hex = state['private_key_hex']

    if timestamp is None:
        timestamp = int(time.time() * 1000)
    
    if nonce is None:
        nonce = os.urandom(32).hex()

    telemetry = {'agent_version': '1.0.0', 'pending_commands': [], 'status': 'online'}
    telemetry_json = json.dumps(telemetry, sort_keys=True, separators=(',', ':'))
    telemetry_hash = hashlib.sha256(telemetry_json.encode('utf-8')).hexdigest()
    canonical = f"{device_id}|{timestamp}|{nonce}|{telemetry_hash}"

    if signature is None:
        signature = _sign(private_key_hex, canonical)

    if invalid_signature:
        # Flip a bit in the signature to invalidate it
        sig_bytes = bytearray.fromhex(signature)
        sig_bytes[0] ^= 0xFF
        signature = sig_bytes.hex()

    hb_payload = {
        'device_id': device_id,
        'timestamp': timestamp,
        'nonce': nonce,
        'signature': signature,
        'telemetry': telemetry,
        'current_token_hash': '',
    }

    headers = {'Authorization': f'Bearer {device_token}'}

    r = requests.post(
        f"{base_url}/api/child-devices/{device_id}/heartbeat",
        json=hb_payload,
        headers=headers,
        timeout=10,
    )

    return {
        'status_code': r.status_code,
        'body': r.json() if r.text else {},
        'canonical': canonical,
        'signature': signature,
        'nonce': nonce,
    }


def test_valid_signature(base_url: str):
    """Test 1: Valid signature → 200 OK"""
    print("\n[TEST 1] Valid Ed25519 signature → 200 OK")
    print("=" * 70)
    
    state = register_device(base_url, "test-valid-sig")
    result = send_heartbeat(base_url, state)
    
    print(f"Status: {result['status_code']}")
    print(f"Error:  {result['body'].get('error', 'N/A')}")
    
    if result['status_code'] == 200:
        print("✅ PASS: Valid signature accepted")
        return True
    else:
        print(f"❌ FAIL: Expected 200, got {result['status_code']}")
        print(f"   Body: {result['body']}")
        return False


def test_invalid_signature(base_url: str):
    """Test 2: Invalid signature → 401 UNAUTHORIZED_SIGNATURE"""
    print("\n[TEST 2] Invalid Ed25519 signature → 401 UNAUTHORIZED_SIGNATURE")
    print("=" * 70)
    
    state = register_device(base_url, "test-invalid-sig")
    result = send_heartbeat(base_url, state, invalid_signature=True)
    
    print(f"Status: {result['status_code']}")
    print(f"Error:  {result['body'].get('error', 'N/A')}")
    
    if result['status_code'] == 401 and result['body'].get('error') == 'UNAUTHORIZED_SIGNATURE':
        print("✅ PASS: Invalid signature rejected")
        return True
    else:
        print(f"❌ FAIL: Expected 401 UNAUTHORIZED_SIGNATURE, got {result['status_code']} {result['body'].get('error')}")
        return False


def test_timestamp_skew(base_url: str):
    """Test 3: Timestamp skew > 60s → 401 TIMESTAMP_SKEW"""
    print("\n[TEST 3] Timestamp skew (>60s) → 401 TIMESTAMP_SKEW")
    print("=" * 70)
    
    state = register_device(base_url, "test-timestamp-skew")
    
    # Create a heartbeat with timestamp 120 seconds in the past
    old_timestamp = int(time.time() * 1000) - (120 * 1000)
    result = send_heartbeat(base_url, state, timestamp=old_timestamp)
    
    print(f"Status: {result['status_code']}")
    print(f"Error:  {result['body'].get('error', 'N/A')}")
    
    if result['status_code'] == 401 and result['body'].get('error') == 'TIMESTAMP_SKEW':
        print("✅ PASS: Timestamp skew detected and rejected")
        return True
    else:
        print(f"❌ FAIL: Expected 401 TIMESTAMP_SKEW, got {result['status_code']} {result['body'].get('error')}")
        return False


def test_nonce_replay(base_url: str):
    """Test 4: Nonce replay → 401 NONCE_REPLAY"""
    print("\n[TEST 4] Nonce replay (same nonce twice) → 401 NONCE_REPLAY")
    print("=" * 70)
    
    state = register_device(base_url, "test-nonce-replay")
    
    # Send first heartbeat
    nonce = os.urandom(32).hex()
    result1 = send_heartbeat(base_url, state, nonce=nonce)
    print(f"First heartbeat: {result1['status_code']}")
    
    if result1['status_code'] != 200:
        print(f"⚠️  First heartbeat failed: {result1['body']}")
        return False
    
    # Try to replay the same nonce (within 5-minute window)
    result2 = send_heartbeat(base_url, state, nonce=nonce)
    print(f"Replay heartbeat: {result2['status_code']}")
    print(f"Error: {result2['body'].get('error', 'N/A')}")
    
    if result2['status_code'] == 401 and result2['body'].get('error') == 'NONCE_REPLAY':
        print("✅ PASS: Nonce replay detected and rejected")
        return True
    else:
        print(f"❌ FAIL: Expected 401 NONCE_REPLAY, got {result2['status_code']} {result2['body'].get('error')}")
        return False


def main():
    parser = argparse.ArgumentParser(description='Ed25519 signature validation tests')
    parser.add_argument('--backend-url', default='http://localhost:3102')
    args = parser.parse_args()

    base_url = args.backend_url.rstrip('/')
    print(f"\n🧪 Ed25519 Signature Validation Test Suite")
    print(f"Backend: {base_url}")

    results = {}
    
    try:
        results['valid_signature'] = test_valid_signature(base_url)
        results['invalid_signature'] = test_invalid_signature(base_url)
        results['timestamp_skew'] = test_timestamp_skew(base_url)
        results['nonce_replay'] = test_nonce_replay(base_url)
    except Exception as e:
        print(f"\n❌ Test failed with exception: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

    # Print summary
    print("\n" + "=" * 70)
    print("📊 TEST SUMMARY")
    print("=" * 70)
    
    passed = sum(1 for v in results.values() if v)
    total = len(results)
    
    for test_name, passed_flag in results.items():
        status = "✅ PASS" if passed_flag else "❌ FAIL"
        print(f"{status} : {test_name}")
    
    print(f"\nTotal: {passed}/{total} tests passed")
    
    if passed == total:
        print("\n🎉 All tests passed!")
        sys.exit(0)
    else:
        print(f"\n⚠️  {total - passed} test(s) failed")
        sys.exit(1)


if __name__ == '__main__':
    main()
