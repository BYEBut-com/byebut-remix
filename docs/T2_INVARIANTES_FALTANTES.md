# T2 Invariantes Faltantes — Device Agent Security Audit

**Fecha**: 2026-08-28
**Auditor**: Kiro Agent
**Contexto**: Pre-demo 31/08 — Smoke test funcionando, pero faltan tests de edge cases críticos

---

## Resumen Ejecutivo

Los tests actuales (`test_registration.py`, `test_heartbeat.py`) cubren **happy paths** bien, pero **faltan invariantes de seguridad críticos** que deberían estar verificados antes de T3 (producción).

**Riesgos identificados**:

- JSON corrupto puede crashear el agent sin fallback
- State file plano expuesto sin warning en modo no-Windows
- Keys Ed25519 generadas pero **nunca verificadas con sign/verify real**
- Already-registered skip sin validar que las keys son **usables**

---

## Invariantes Faltantes por Función

### 1. `load_state()` — Líneas 249-276

| Invariante                                 | Línea       | Riesgo      | Por qué falta                                                                                                                                                                             |
| ------------------------------------------ | ----------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **JSON corrupto (syntax error)**           | 263-264     | 🔴 Critical | Si `json.load()` falla con `JSONDecodeError`, el agent solo logea warning pero **continúa con state vacío**. No hay test que verifique que el agent puede arrancar después de corrupción. |
| **JSON válido pero con fields inválidos**  | 267-276     | 🟡 Medium   | Si `state['device_id']` es un int en vez de string, o `token_expires_at` es string en vez de float, el agent acepta cualquier tipo sin validación de schema.                              |
| **Encrypted state decrypt falla**          | 258-261     | 🟠 High     | Si `self.encrypted_state.load()` lanza excepción (key rotation, DPAPI corrupto), el fallback es state vacío. No hay test que simule decrypt failure.                                      |
| **State file missing (primera ejecución)** | ✅ Cubierto | ✅ OK       | `test_save_state_creates_file` verifica que se crea si no existe.                                                                                                                         |

**Recomendación T2**:

- Test que corrompa el JSON con `{"broken": }` y verifique que el agent arranca clean
- Test que simule DPAPI decrypt failure y verifique fallback a estado limpio

---

### 2. `save_state()` — Líneas 278-302

| Invariante                                    | Línea   | Riesgo      | Por qué falta                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------- | ------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Plaintext fallback sin warning visible**    | 296-301 | 🔴 Critical | Si `self.encrypted_state` es None (Windows sin DPAPI o test mock), el agent guarda **JSON plano** con `private_key_hex` en claro. El test `test_registration.py` mockea `DPAPI_ENCRYPTION_AVAILABLE = False`, **canonizando el modo inseguro como normal**. No hay assert que falle si se guarda plaintext en producción. |
| **File permission insegura (world-readable)** | 296-301 | 🟠 High     | En Unix, `open(..., 'w')` crea archivo con permisos 644 (readable por otros users). No hay test que verifique `chmod 600` después de save.                                                                                                                                                                                |
| **Disk full / write failure**                 | 295-302 | 🟡 Medium   | Si el disco está lleno, `json.dump()` puede fallar con `IOError`. El agent solo logea error pero **no intenta recovery**. No hay test que simule disk full.                                                                                                                                                               |
| **State inconsistente (partial write)**       | 278-295 | 🟡 Medium   | Si el proceso muere durante `json.dump()`, el archivo puede quedar truncado. No hay atomic write (write to temp + rename).                                                                                                                                                                                                |

**Recomendación T2**:

- Test que verifique que plaintext save **solo ocurre en test** (o con explicit env var)
- Test que simule IOError en `json.dump()` y verifique que el agent puede recover
- Agregar warning log visible cuando se guarda plaintext: `logger.warning("INSECURE: Saving state in plaintext")`

---

### 3. `generate_ed25519_keypair()` — Líneas 304-321

| Invariante                                                      | Línea                                  | Riesgo      | Por qué falta                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------- | -------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Keys generadas nunca verificadas (sign/verify)**              | 304-321                                | 🔴 Critical | `test_generate_ed25519_keypair_success` solo verifica que las keys tienen 64 chars. **Nunca se prueba que una key puede firmar y verificar un mensaje real**. Si PyNaCl está mal configurado o hay bug en encoding, el test pasa pero el heartbeat falla en prod.                             |
| **Keys únicas pero no testean cryptographic strength**          | `test_generate_ed25519_keypair_unique` | 🟡 Medium   | El test verifica que dos generaciones producen keys diferentes, pero no verifica que las keys son criptográficamente fuertes (eso depende de PyNaCl, pero deberíamos testear que el encoding/decoding es correcto).                                                                           |
| **PyNaCl unavailable: devuelve False pero no crashea el agent** | ✅ Parcial                             | 🟡 Medium   | `test_generate_ed25519_keypair_pynacl_unavailable` verifica que devuelve False, pero no verifica que **el agent se niega a registrar** después. El código en `register_device()` (línea 347) devuelve False, pero no hay test end-to-end que verifique que el agent no puede operar sin keys. |

**Recomendación T2** (PRIORIDAD #1):

````python
def test_ed25519_sign_verify_roundtrip():
    """Verify generated keys can actually sign and verify"""
    agent.generate_ed25519_keypair()

    # Sign a test message
    message = "test-canonical-message"
    signing_key = SigningKey(bytes.fromhex(agent.private_key_hex))
    signed = signing_key.sign(message.encode('utf-8'))
    signature_hex = signed.signature.hex()

    # Verify with public key
    verify_key = VerifyKey(bytes.fromhex(agent.public_key_hex))
    verify_key.verify(message.encode('utf-8'), bytes.fromhex(signature_hex))

    # Should not raise exception

```text
---

### 4. `register_device()` — Already Registered Skip (Líneas 324-340)

| Invariante                                                | Línea   | Riesgo      | Por qué falta                                                                                                                                                                                                     |
| --------------------------------------------------------- | ------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Already registered pero keys missing**                  | 332-340 | 🔴 Critical | Si `device_id` y `device_token` existen pero `private_key_hex` es None, el código regenera keys y **fuerza re-registro** (líneas 328-340). Esto está bien, pero **no hay test que verifique este recovery path**. |
| **Already registered pero keys corruptas**                | 332-340 | 🟠 High     | Si `private_key_hex` tiene 64 chars pero **no es hex válido** (ej: "zzzz..."), el código asume que todo está OK y devuelve True sin validar. Luego el heartbeat falla con "invalid hex".                          |
| **Already registered pero device_id inválido en backend** | 324-340 | 🟡 Medium   | Si el device_id existe en state file pero fue borrado en backend (migración, cleanup), el agent nunca intenta re-registrar. Esto solo se descubre en el primer heartbeat (que falla con 401).                     |

**Recomendación T2**:

```python
def test_register_device_regenerates_missing_keys():
    """Test that registration regenerates keys if missing"""
    agent.device_id = "existing-id"
    agent.device_token = "existing-token"
    agent.private_key_hex = None  # Keys missing!

    # Should regenerate keys and re-register
    with responses.RequestsMock() as rsps:
        rsps.add(POST, '/api/child-devices/register', json={...}, status=200)
        result = agent.register_device()

        assert result is True
        assert agent.private_key_hex is not None
        assert len(rsps.calls) == 1  # Re-registration happened

def test_register_device_validates_hex_keys():
    """Test that corrupted hex keys are detected"""
    agent.device_id = "existing-id"
    agent.device_token = "existing-token"
    agent.private_key_hex = "zzzz" * 16  # Invalid hex!

    # Should detect invalid hex and re-register
    # (O debería crashear con clear error)

```text
---

### 5. Otros Gaps Críticos (fuera de las líneas mencionadas)

| Invariante                                              | Ubicación                        | Riesgo      | Por qué falta                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------- | -------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Heartbeat signature nunca verificada end-to-end**     | `send_heartbeat()` línea 436-450 | 🔴 Critical | `test_send_heartbeat_signature_validation` verifica que la firma **cambia** entre heartbeats, pero **nunca verifica que la firma es válida**. No hay test que use la public key para verificar el signature generado. Esto solo se testea implícitamente cuando el backend responde 200. |
| **Canonical message format no testeado explícitamente** | `send_heartbeat()` línea 441     | 🟠 High     | El formato `{device_id}\ | {timestamp}\ | {nonce}\ | {telemetry_hash}` es crítico. Si cambia un pipe por coma, el backend rechaza. No hay test que verifique el formato exacto del canonical message.                                                                                          |
| **Telemetry hash con sort_keys no testeado**            | línea 432-434                    | 🟠 High     | El hash depende de `sort_keys=True` en `json.dumps()`. Si se olvida, el hash cambia y la firma es inválida. No hay test que verifique que el orden de keys afecta el hash.                                                                                                               |
| **Nonce reuse detection**                               | línea 429                        | 🟡 Medium   | No hay test que verifique que dos heartbeats consecutivos usan nonces diferentes. Aunque `os.urandom(32)` debería ser único, no está verificado.                                                                                                                                         |

---

## Prioridades para T2 (antes de T3)

### 🔴 Critical (Debe estar antes de demo 31/08)

1. **Ed25519 sign/verify roundtrip test** — Sin esto, no sabemos si las keys funcionan
2. **Plaintext fallback warning visible** — Actualmente se guarda en claro sin avisar
3. **Already registered + missing keys recovery** — Path crítico no testeado

### 🟠 High (Deseable antes de T3 prod)

1. **JSON corrupto recovery** — Si crashea en load, el agent no arranca
2. **Canonical message format validation** — Si el formato cambia, todo se rompe
3. **Corrupted hex keys detection** — Puede causar failure silencioso

### 🟡 Medium (T3 o después)

1. Disk full recovery
2. File permissions en Unix (chmod 600)
3. Telemetry hash key ordering test
4. Nonce reuse detection

---

## Tests Actuales que SÍ Cubren Bien

✅ **Happy path registration** — `test_register_device_success`
✅ **Happy path heartbeat** — `test_send_heartbeat_success`
✅ **Backend error 500** — `test_register_device_backend_error_500`
✅ **Missing parent_user_id** — `test_register_device_missing_parent_id`
✅ **Fail-closed after 3 heartbeats** — `test_send_heartbeat_fail_closed`
✅ **Token renewal mechanism** — `test_send_heartbeat_token_renewal`
✅ **Backend locked response** — `test_send_heartbeat_backend_locked`

---

## Ejemplos de Tests Faltantes (T3)

### Ejemplo 1: Ed25519 Roundtrip

```python
def test_ed25519_sign_verify_works():
    """CRITICAL: Verify keys can actually sign and verify"""
    agent = DeviceAgent(...)
    agent.generate_ed25519_keypair()

    # Sign
    from nacl.signing import SigningKey, VerifyKey
    signing_key = SigningKey(bytes.fromhex(agent.private_key_hex))
    message = b"test-message"
    signature = signing_key.sign(message).signature

    # Verify
    verify_key = VerifyKey(bytes.fromhex(agent.public_key_hex))
    verify_key.verify(message, signature)  # Should not raise

    # Verify wrong message raises
    with pytest.raises(Exception):
        verify_key.verify(b"wrong-message", signature)

```text
### Ejemplo 2: Corrupted JSON Recovery

```python
def test_load_state_corrupted_json_recovers():
    """Test agent can start after state file corruption"""
    agent = DeviceAgent(...)

    # Write corrupted JSON
    with open(agent.state_file, 'w') as f:
        f.write('{"broken": }')

    # Should not crash
    agent.load_state()

    # Should start with clean state
    assert agent.device_id is None
    assert agent.device_token is None

```text
### Ejemplo 3: Plaintext Warning

```python
def test_save_state_plaintext_warns():
    """Test that saving plaintext logs visible warning"""
    agent = DeviceAgent(...)
    agent.encrypted_state = None  # Force plaintext

    with patch('main.logger') as mock_logger:
        agent.save_state()

        # Should have logged a warning about insecure storage
        mock_logger.warning.assert_called_once()
        call_args = mock_logger.warning.call_args[0][0]
        assert 'INSECURE' in call_args or 'plaintext' in call_args.lower()

```text
---

## Conclusión

Los tests actuales son **buenos para validar flujo normal**, pero **faltan edge cases de seguridad críticos**. Antes de T3 (producción), estos invariantes deben estar cubiertos para garantizar que el agent es **resiliente a corrupción, failure, y tampering**.

**Siguiente paso**: Implementar los 6 tests críticos marcados 🔴 antes del 31/08.

---

_Última actualización: 28 Ago 2026_
````
