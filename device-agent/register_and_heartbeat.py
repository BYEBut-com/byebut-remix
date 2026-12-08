# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env python3
"""
register_and_heartbeat.py — smoke test: register → persist → 1 heartbeat

Uso:
    python register_and_heartbeat.py --device-name "Test Device"
    python register_and_heartbeat.py --device-name "Test Device" --parent-user-id <UUID>

El parent_user_id se resuelve en este orden:
  1. --parent-user-id arg
  2. BYEBUT_PARENT_USER_ID env var
  3. Error explícito (no se silencia con null)

Puerto default: 3102  (cambiable con --backend-url)
"""

import argparse
import hashlib
import json
import os
import sys
import time
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from main import load_env_file

# ─── Carga .env del device-agent/ primero ─────────────────────────────────────
_agent_env = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env')
_root_env = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.env')
load_env_file(_agent_env)
load_env_file(_root_env)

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


def main():
    parser = argparse.ArgumentParser(description='Register + 1 heartbeat smoke test')
    parser.add_argument('--device-name', default='smoke-test-device')
    parser.add_argument('--platform', default='windows',
                        choices=['windows', 'mac', 'android', 'ios'])
    parser.add_argument('--backend-url', default='http://localhost:3102')
    parser.add_argument('--parent-user-id', default=None,
                        help='UUID del parent (o env BYEBUT_PARENT_USER_ID)')
    args = parser.parse_args()

    # ── Resolver parent_user_id ──────────────────────────────────────────────
    parent_user_id = args.parent_user_id or os.environ.get('BYEBUT_PARENT_USER_ID', '').strip()
    if not parent_user_id:
        print("ERROR: parent_user_id requerido.")
        print("  Opciones:")
        print("  1. node scripts/seed_parent_user.js  → copiar UUID a device-agent/.env")
        print("     BYEBUT_PARENT_USER_ID=<uuid>")
        print("  2. --parent-user-id <uuid>")
        sys.exit(1)

    base = args.backend_url.rstrip('/')
    print(f"Backend : {base}")
    print(f"Device  : {args.device_name} ({args.platform})")
    print(f"Parent  : {parent_user_id}")

    # ── Generar clave Ed25519 ────────────────────────────────────────────────
    private_key_hex, public_key_hex = _keygen()
    state_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'agent_state.json')

    # ── REGISTER ─────────────────────────────────────────────────────────────
    print("\n--- REGISTER ---")
    reg_payload = {
        'device_name': args.device_name,
        'platform': args.platform,
        'parent_user_id': parent_user_id,
        'public_key': public_key_hex,
    }
    try:
        r = requests.post(f"{base}/api/child-devices/register", json=reg_payload, timeout=10)
    except requests.exceptions.ConnectionError:
        print(f"ERROR: No se pudo conectar a {base}. ¿Está corriendo npm run dev:server?")
        sys.exit(1)

    print(f"Register status : {r.status_code}")
    try:
        body = r.json()
    except Exception:
        body = {'raw': r.text[:300]}
    print(f"Register body   : {json.dumps(body, indent=2)[:400]}")

    if r.status_code not in (200, 201):
        print("\n❌ Register falló. Nada más que hacer.")
        sys.exit(1)

    device_id = body.get('device_id')
    device_token = body.get('device_token')

    if not device_id or not device_token:
        print("ERROR: respuesta sin device_id o device_token")
        sys.exit(1)

    # Persistir estado
    state = {
        'device_id': device_id,
        'device_token': device_token,
        'registration_code': body.get('registration_code'),
        'private_key_hex': private_key_hex,
        'public_key_hex': public_key_hex,
        'parent_user_id': parent_user_id,
    }
    with open(state_file, 'w') as f:
        json.dump(state, f, indent=2)
    print(f"\n✅ Registrado. State → {state_file}")
    print(f"   device_id        : {device_id}")
    print(f"   registration_code: {body.get('registration_code')}")

    # ── HEARTBEAT ────────────────────────────────────────────────────────────
    print("\n--- HEARTBEAT ---")

    nonce = os.urandom(32).hex()
    timestamp = int(time.time() * 1000)
    telemetry = {'agent_version': '1.0.0', 'pending_commands': [], 'status': 'online'}
    telemetry_json = json.dumps(telemetry, sort_keys=True, separators=(',', ':'))
    telemetry_hash = hashlib.sha256(telemetry_json.encode('utf-8')).hexdigest()
    canonical = f"{device_id}|{timestamp}|{nonce}|{telemetry_hash}"
    signature = _sign(private_key_hex, canonical)

    hb_payload = {
        'device_id': device_id,
        'timestamp': timestamp,
        'nonce': nonce,
        'signature': signature,
        'telemetry': telemetry,
        'current_token_hash': '',
    }
    headers = {'Authorization': f'Bearer {device_token}'}

    try:
        h = requests.post(
            f"{base}/api/child-devices/{device_id}/heartbeat",
            json=hb_payload,
            headers=headers,
            timeout=10,
        )
    except requests.exceptions.ConnectionError:
        print(f"ERROR: No se pudo conectar a {base}")
        sys.exit(1)

    print(f"Heartbeat status : {h.status_code}")
    try:
        hbody = h.json()
    except Exception:
        hbody = {'raw': h.text[:300]}
    print(f"Heartbeat body   : {json.dumps(hbody, indent=2)[:400]}")

    if h.status_code == 200:
        print("\n✅ register 2xx + heartbeat 2xx — DONE")
    elif h.status_code == 401:
        err = hbody.get('error', '')
        print(f"\n❌ Heartbeat 401 — error: {err}")
        if err == 'UNAUTHORIZED_SIGNATURE':
            print("   verifyHeartbeatSignature falló.")
            print(f"   canonical enviado : {canonical}")
            print(f"   public_key        : {public_key_hex}")
        elif err == 'TIMESTAMP_SKEW':
            print("   Skew de reloj. Verificá que el sistema tiene hora correcta.")
        elif err == 'MISSING_PUBLIC_KEY':
            print("   El device se registró sin public_key en metadata.")
    else:
        print(f"\n❌ Heartbeat {h.status_code}")


if __name__ == '__main__':
    main()
