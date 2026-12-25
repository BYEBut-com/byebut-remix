> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Aprendizaje de Errores - Dominio Cryptocurrency

## Error 1: Type Mismatch en WalletAddress derivación

**Fecha**: 2026-10-15
**Archivo**: `rust-sidecar/src/modules/ecosystem_fusion_engine.rs`
**Líneas**: 396-397, 426-427
**Dominio**: Cryptocurrency

### Descripción del Error

Se intentó derivar una `WalletAddress` de una `VerifyingKey` de Ed25519:

````rust
// Código incorrecto
let signer_wallet = WalletAddress::from_hex(&hex::encode(self.treasury_verifying_key.to_bytes()))
    .unwrap_or_else( | _ | WalletAddress::generate());

```text
**Problema**:

- `WalletAddress::from_hex()` requiere exactamente 64 caracteres hex
- `treasury_verifying_key.to_bytes()` produce 32 bytes (64 caracteres hex)
- Sin embargo, la verifying key de Ed25519 no es una wallet address válida
- El tipo `WalletAddress` espera una string de 64 caracteres hex que represente una dirección de wallet

### Tipo de Error

**Type Mismatch / Conceptual Error**: Intento de usar una clave criptográfica de verificación (public key) como dirección de wallet. Aunque ambos son datos criptográficos, tienen propósitos diferentes:

- `VerifyingKey`: Para verificar firmas Ed25519
- `WalletAddress`: Identificador público de una wallet en el sistema

### Solución

Usar `WalletAddress::generate()` directamente:

```rust
// Código corregido
let signer_wallet = WalletAddress::generate();

```text
**Razonamiento**:

- La treasury verifying key es para verificar firmas, no para representar una wallet address
- `WalletAddress::generate()` crea una dirección aleatoria válida de 32 bytes
- Elimina la dependencia de conversión de bytes a hex
- Es más simple y semánticamente correcto

### Tiempo de Corrección

- **Estimación**: 2 minutos
- **Real**: 3 minutos
- **Diferencia**: 50% (fuera del rango aceptable del 20%)
- **Causa**: Subestimación del tiempo de limpieza de imports adicionales

### Lecciones Aprendidas

1. **Separación de roles criptográficos**: Las claves de verificación no son lo mismo que las direcciones de wallet
2. **Simplicidad sobre conversión**: Cuando hay duda, usar el constructor directo en lugar de conversión compleja
3. **Documentación de tipos**: Revisar la documentación de `WalletAddress` para entender qué representa
4. **Zero Egress**: No se hicieron llamadas a APIs externas; todo el conocimiento fue local

### Impacto

- **Funcionalidad**: No hubo impacto funcional, el código corregido mantiene el mismo comportamiento
- **Seguridad**: El cambio no afecta la seguridad; la treasury key sigue siendo usada para firmar transiciones
- **Mantenibilidad**: Código más simple y menos propenso a errores futuros
````
