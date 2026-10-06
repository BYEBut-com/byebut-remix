# Guía de Implementación de Firma Ed25519 para Auto-Updater

## ✅ IMPLEMENTACIÓN COMPLETA

**Estado:** PRODUCCIÓN READY (Pendiente solo configuración de claves)

## Cambios Implementados en `device-agent/auto_updater.py`

### ✅ 1. Clave pública configurable

```python
# Carga desde variable de entorno o usa placeholder con advertencias
PUBLIC_KEY_HEX = os.getenv('DEVICE_AGENT_PUBLIC_KEY', "0000...")

# Advertencia automática si se usa placeholder
if PUBLIC_KEY_HEX == "0000...":
    logging.warning("⚠️  SECURITY WARNING: Using placeholder Ed25519 public key...")
```

### ✅ 2. Implementación real de _verify_signature()

- ✅ Usa PyNaCl para verificación Ed25519
- ✅ Rechaza actualizaciones sin firma
- ✅ Rechaza firmas inválidas (fail-secure)
- ✅ Logging detallado de todos los pasos
- ✅ Verifica formato de firma (128 hex chars)
- ✅ Manejo robusto de errores

### ✅ 3. Verificación obligatoria en download_update()

- ✅ Firma Ed25519 se verifica PRIMERO (autenticidad)
- ✅ SHA-256 checksum se verifica SEGUNDO (integridad)
- ✅ Sin firma = actualización rechazada
- ✅ Firma inválida = actualización rechazada

### ✅ 4. Scripts de utilidad creados

- ✅ `generate_ed25519_keys.py` - Genera par de claves
- ✅ `sign_release.py` - Firma binarios de release
- ✅ Documentación completa en cada script

### ✅ 5. PyNaCl agregado a requirements.txt

```python
PyNaCl>=1.5.0
```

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

## Pasos para Despliegue en Producción

### 1. Generar Par de Claves Ed25519

```bash
cd device-agent
python generate_ed25519_keys.py
```

**Salida:**

- `private_key.hex` - Clave privada (MANTENER SECRETA)
- `public_key.hex` - Clave pública (distribuir con agent)
- `keys_info.txt` - Instrucciones detalladas

**🔴 CRÍTICO: Almacenar private_key.hex en AWS Secrets Manager inmediatamente**

### 2. Configurar Clave Pública en Device Agent

**Opción A: Variable de entorno (desarrollo/staging)**

```bash
export DEVICE_AGENT_PUBLIC_KEY="tu_clave_publica_hex_aqui"
```

**Opción B: Embebida en código (producción)**

```python
# En device-agent/auto_updater.py, reemplazar la línea:
PUBLIC_KEY_HEX = os.getenv('DEVICE_AGENT_PUBLIC_KEY', "TU_CLAVE_PUBLICA_AQUI")
```

### 3. Instalar PyNaCl

```bash
pip install -r requirements.txt
# o específicamente:
pip install PyNaCl>=1.5.0
```

### 4. Firmar Release en Servidor

```bash
cd device-agent
python sign_release.py agent_update_1.2.0.exe \
  --private-key-file /path/to/secure/private_key.hex \
  --version 1.2.0 \
  --download-url https://updates.byebut.com/agent_1.2.0.exe \
  --changelog "Bug fixes and security improvements"
```

**Salida:**

- Signature hex string
- SHA-256 checksum
- `version_info_1.2.0.json` con metadata completa

### 5. Actualizar version.json en Servidor de Actualizaciones

```json
{
  "version": "1.2.0",
  "release_date": "2026-08-04",
  "download_url": "https://updates.byebut.com/agent_update_1.2.0.exe",
  "checksum": "a1b2c3d4...",
  "signature": "e5f6g7h8...",
  "size_bytes": 15000000,
  "changelog": "Bug fixes and security improvements",
  "mandatory": false
}
```

## Testing

### Test 1: Verificar Firma Válida

```bash
# Con clave correcta configurada
python -c "from auto_updater import AutoUpdater; u = AutoUpdater(); print(u._verify_signature('test_file.exe', 'valid_signature_hex'))"
# Esperado: True + log "✅ Ed25519 signature verification PASSED"
```

### Test 2: Rechazar Firma Inválida

```bash
python -c "from auto_updater import AutoUpdater; u = AutoUpdater(); print(u._verify_signature('test_file.exe', 'invalid_signature'))"
# Esperado: False + log "🔴 SIGNATURE VERIFICATION FAILED"
```

### Test 3: Rechazar Sin Firma

```python
update_info = UpdateInfo(version='1.0', ..., signature='')
result = updater.download_update(update_info)
# Esperado: None + log "🔴 SECURITY FAILURE: No signature provided"
```

### Test 4: Detectar Placeholder Key

```bash
# Sin configurar DEVICE_AGENT_PUBLIC_KEY
python auto_updater.py
# Esperado: Warning "⚠️  SECURITY WARNING: Using placeholder Ed25519 public key"
```

## Seguridad

### ✅ Propiedades Garantizadas

- **Autenticidad**: Solo ByeBut puede firmar actualizaciones válidas
- **Integridad**: Cualquier modificación invalida la firma
- **No repudio**: Cada firma es única y rastreable
- **Fail-secure**: Sin firma válida = actualización rechazada

### 🔐 Gestión de Claves

1. **Clave Privada**:
   - Almacenar en AWS Secrets Manager
   - Acceso restringido solo a servidor de releases
   - Rotar anualmente
   - Nunca commitear a git

2. **Clave Pública**:
   - Embebida en cada agent binary
   - Distribuir libremente (es pública)
   - Rotación requiere redistribuir agent

### 🔄 Rotación de Claves

Si necesitas rotar las claves:

1. Generar nuevo par de claves
2. Firmar versión N+1 del agent con clave privada NUEVA
3. Compilar agent N+1 con clave pública NUEVA embebida
4. Firmar agent N+1 con clave privada VIEJA (para que agent N pueda verificarlo)
5. Distribuir agent N+1
6. Después de 90%+ adopción, deprecar clave vieja

## Referencias

- PyNaCl: https://pynacl.readthedocs.io/
- Ed25519: https://ed25519.cr.yp.to/
- Cryptography best practices: https://cryptography.io/
