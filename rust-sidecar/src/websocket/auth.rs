use anyhow::{anyhow, Result};
use serde::{Deserialize, Serialize};
use std::env;

/// Claims del JWT de dispositivo
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DeviceClaims {
    /// ID del dispositivo (UUID)
    pub device_id: String,
    /// ID del usuario padre (para dispositivos de niños)
    pub parent_user_id: Option<String>,
    /// ID del niño (si aplica)
    pub child_id: Option<String>,
    /// Plataforma del dispositivo
    pub platform: String,
    /// Timestamp de expiración
    pub exp: usize,
    /// Issued at
    pub iat: usize,
}

/// Valida un token JWT de dispositivo y devuelve los claims
///
/// # Argumentos
/// * `token` - Token JWT firmado por el backend de Express
///
/// # Returns
/// * `Ok(DeviceClaims)` - Claims del dispositivo si el token es válido
/// * `Err(anyhow::Error)` - Error si el token es inválido, expirado o la firma no coincide
pub fn validate_device_token(token: &str) -> Result<DeviceClaims> {
    // 1. Cargar el secreto compartido del entorno
    let secret = env::var("DEVICE_JWT_SECRET").map_err(|_| {
        anyhow!("DEVICE_JWT_SECRET no está configurada en las variables de entorno")
    })?;

    if secret.is_empty() {
        return Err(anyhow!(
            "DEVICE_JWT_SECRET está vacía - configuración de seguridad inválida"
        ));
    }

    // 2. Decodificar y validar el token usando HMAC SHA-256
    // IMPORTANTE: Validación real de firma criptográfica, no bypass
    let claims = decode_jwt_hs256(token, secret.as_bytes())
        .map_err(|e| anyhow!("Firma JWT inválida o expirada: {}", e))?;

    // 3. Validación adicional: el device_id no puede estar vacío
    if claims.device_id.trim().is_empty() {
        return Err(anyhow!("device_id no puede estar vacío en el token"));
    }

    // 4. Validar que el token no haya expirado manualmente
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as usize;

    if claims.exp < now {
        return Err(anyhow!("Token expirado. exp: {}, now: {}", claims.exp, now));
    }

    Ok(claims)
}

/// Decodifica un JWT con firma HMAC SHA-256
///
/// Esta es una implementación simplificada. En producción, considera usar
/// la crate `jsonwebtoken` para mayor robustez.
fn decode_jwt_hs256(token: &str, secret: &[u8]) -> Result<DeviceClaims> {
    // Separar el token en sus 3 partes: header.payload.signature
    let parts: Vec<&str> = token.split('.').collect();
    if parts.len() != 3 {
        return Err(anyhow!(
            "Formato de JWT inválido - debe tener 3 partes separadas por '.'"
        ));
    }

    let header_payload = format!("{}.{}", parts[0], parts[1]);
    let signature_provided = parts[2];

    // 1. Verificar la firma HMAC-SHA256
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
    use sha2::{Digest, Sha256};

    let mut mac = hmac::Hmac::<Sha256>::new_from_slice(secret)
        .map_err(|e| anyhow!("Error inicializando HMAC: {}", e))?;

    use hmac::Mac;
    mac.update(header_payload.as_bytes());
    let expected_signature = mac.finalize().into_bytes();
    let expected_signature_b64 = URL_SAFE_NO_PAD.encode(expected_signature);

    if expected_signature_b64 != signature_provided {
        return Err(anyhow!(
            "Firma JWT inválida - no coincide con el secreto esperado"
        ));
    }

    // 2. Decodificar el payload
    let payload_bytes = URL_SAFE_NO_PAD
        .decode(parts[1])
        .map_err(|e| anyhow!("Error decodificando payload base64: {}", e))?;

    let claims: DeviceClaims = serde_json::from_slice(&payload_bytes)
        .map_err(|e| anyhow!("Error deserializando claims JSON: {}", e))?;

    Ok(claims)
}

/// Verifica si un token es válido sin devolver los claims
///
/// Útil para validaciones rápidas
pub fn is_token_valid(token: &str) -> bool {
    validate_device_token(token).is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_empty_token() {
        let result = validate_device_token("");
        assert!(result.is_err());
    }

    #[test]
    fn test_validate_malformed_token() {
        let result = validate_device_token("invalid.token");
        assert!(result.is_err());
    }

    #[test]
    fn test_token_without_secret_env() {
        // Guardar valor actual
        let original = env::var("DEVICE_JWT_SECRET").ok();

        // Remover temporalmente
        env::remove_var("DEVICE_JWT_SECRET");

        let result = validate_device_token("header.payload.signature");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .to_string()
            .contains("DEVICE_JWT_SECRET"));

        // Restaurar
        if let Some(val) = original {
            env::set_var("DEVICE_JWT_SECRET", val);
        }
    }
}
