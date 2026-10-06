# 🔐 ED25519 KEYS — PRODUCCIÓN

**Fecha generación**: 2026-08-31  
**Propósito**: Firma de updates del Device Agent

---

## ⚠️ SEGURIDAD CRÍTICA

**NUNCA commitear este archivo al repo público**. Está en `.gitignore`.

---

## Claves Generadas

### Public Key (embebida en agent)

```
5631aef55570e572bf853d67933d82faf5ba53dc78eb5ba4aa7d47986c6ebfad
```

**Ubicación**: `device-agent/auto_updater.py` línea 24

### Private Key (SOLO en servidor de updates)

```
81a5d4af9499325af0c193db1b661073011014d0917a29fad1c0c8d68198cb6a
```

**Ubicación**: Railway secrets → `DEVICE_AGENT_PRIVATE_KEY`

---

## Deployment Checklist

### ✅ Device Agent

- [x] Public key hardcodeada en `auto_updater.py:24`
- [x] Warning de fallback eliminado
- [ ] Rebuild binaries (Windows/Linux/macOS)
- [ ] Test signature verification con update de prueba

### ✅ Update Server

- [ ] Private key en Railway secrets
- [ ] Script de firma implementado (usa private key)
- [ ] Endpoint `/updates/latest` retorna campo `signature`

### ✅ Backend

- [ ] Implementar tweetnacl fallback en `cryptoUtils.ts:203`

---

## Uso del Private Key (Update Server)

```python
# server-side signing script
from nacl.signing import SigningKey
import hashlib

private_key_hex = "81a5d4af9499325af0c193db1b661073011014d0917a29fad1c0c8d68198cb6a"
sk = SigningKey(bytes.fromhex(private_key_hex))

# Sign update file
with open('agent-v1.2.0.exe', 'rb') as f:
    file_data = f.read()
    checksum = hashlib.sha256(file_data).hexdigest()
    signature = sk.sign(checksum.encode()).signature.hex()

print(f"Signature: {signature}")
```

---

## Rotación de Keys (anual)

1. Generar nuevo par:

   ```bash
   python -c "from nacl.signing import SigningKey; sk = SigningKey.generate(); print('Private:', sk.encode().hex()); print('Public:', sk.verify_key.encode().hex())"
   ```

2. Actualizar `auto_updater.py` con nueva public key
3. Rebuild agent con la nueva key embebida
4. Actualizar Railway secret con nueva private key
5. Archivar este documento como `ED25519_KEYS_PRODUCTION_<fecha>.md`

---

## Verificación Manual

```python
# Verificar que las keys corresponden
from nacl.signing import SigningKey, VerifyKey

private_key = SigningKey(bytes.fromhex("81a5d4af9499325af0c193db1b661073011014d0917a29fad1c0c8d68198cb6a"))
public_key = VerifyKey(bytes.fromhex("5631aef55570e572bf853d67933d82faf5ba53dc78eb5ba4aa7d47986c6ebfad"))

assert private_key.verify_key.encode() == public_key.encode(), "Keys DO NOT match!"
print("✅ Keys match correctly")
```

---

**IMPORTANTE**:

- Este es un par de keys de DEMO para resolver el blocker.
- DEBES rotarlas antes del deploy REAL a producción.
- La private key NUNCA debe estar en el repo, solo en Railway secrets.

---

_Generado por audit 2026-08-31. Rotar keys anualmente._
