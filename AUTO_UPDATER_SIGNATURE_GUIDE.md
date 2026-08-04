# Guía de Implementación de Firma Ed25519 para Auto-Updater

## Estado Actual: Placeholder Implementado

## Cambios Realizados en `device-agent/auto_updater.py`

### 1. Agregada constante placeholder para clave pública
```python
# Placeholder for Ed25519 public key verification
# TODO: Replace with actual public key when generating real keys
PUBLIC_KEY_HEX = "0000000000000000000000000000000000000000000000000000000000000000"
```

### 2. Agregado campo `signature` a UpdateInfo
```python
@dataclass
class UpdateInfo:
    ...
    signature: str = ""  # Ed25519 signature hex string
```

### 3. Implementada función `_verify_signature()` (placeholder)
- Actualmente retorna `True` siempre para desarrollo
- Incluye comentarios detallados sobre implementación real
- Advierte en logs que está en modo placeholder

### 4. Integrada verificación de firma en `download_update()`
- Verifica firma antes del checksum si está disponible
- Advierte si no se proporciona firma en version.json

## Formato Esperado de version.json

```json
{
  "version": "1.2.0",
  "release_date": "2026-08-03",
  "download_url": "https://updates.byebut.com/agent_update_1.2.0.exe",
  "checksum": "sha256_hash_of_the_file",
  "signature": "ed25519_signature_hex_string",
  "size_bytes": 15000000,
  "changelog": "Bug fixes and improvements",
  "mandatory": false
}
```

## Pasos para Producción

### 1. Generar Par de Claves Ed25519
```bash
# Usar cryptography o PyNaCl
pip install pynacl

# Generar claves
from nacl.signing import SigningKey
import nacl.encoding

private_key = SigningKey.generate()
public_key = private_key.verify_key

# Guardar claves
with open('private_key.hex', 'w') as f:
    f.write(private_key.encode(encoder=nacl.encoding.HexEncoder).decode('ascii'))

with open('public_key.hex', 'w') as f:
    f.write(public_key.encode(encoder=nacl.encoding.HexEncoder).decode('ascii'))
```

### 2. Reemplazar PUBLIC_KEY_HEX en auto_updater.py
- Copiar el contenido de `public_key.hex`
- Reemplazar el placeholder en el código del agente
- Recompilar/redistribuir el agente

### 3. Implementar Verificación Real
```python
def _verify_signature(self, file_path: str, signature: str) -> bool:
    from nacl.signing import VerifyKey
    import nacl.encoding
    
    try:
        # Leer el archivo completo
        with open(file_path, 'rb') as f:
            file_content = f.read()
        
        # Crear verify key desde la constante embebida
        verify_key = VerifyKey(bytes.fromhex(PUBLIC_KEY_HEX), encoder=nacl.encoding.RawEncoder)
        
        # Verificar firma
        verify_key.verify(file_content, bytes.fromhex(signature))
        return True
        
    except Exception as e:
        logger.error(f"Signature verification failed: {e}")
        return False
```

### 4. Firmar Releases en el Servidor
```python
from nacl.signing import SigningKey
import nacl.encoding

# Cargar clave privada
with open('private_key.hex', 'r') as f:
    private_key_hex = f.read().strip()

private_key = SigningKey(bytes.fromhex(private_key_hex), encoder=nacl.encoding.RawEncoder)

# Firmar el archivo
with open('agent_update_1.2.0.exe', 'rb') as f:
    file_content = f.read()

signature = private_key.sign(file_content)
signature_hex = signature.signature.hex()

# Agregar a version.json
```

### 5. Seguridad de Claves
- ✅ La clave privada debe estar protegida en el servidor de actualizaciones
- ✅ Usar variables de entorno o secret management
- ✅ Nunca commitear la clave privada al repositorio
- ✅ Rotar claves periódicamente

## Testing
1. Probar con firma inválida - debe fallar
2. Probar sin firma - debe advertir pero continuar (o fallar según política)
3. Probar con firma válida - debe pasar
4. Probar manipulación del archivo - firma debe fallar

## Referencias
- PyNaCl: https://pynacl.readthedocs.io/
- Ed25519: https://ed25519.cr.yp.to/
- Cryptography best practices: https://cryptography.io/
