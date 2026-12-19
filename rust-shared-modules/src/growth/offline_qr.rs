//! Offline QR — códigos cortos firmados con HMAC-SHA256 para stickers,
//! stands, canjes con partners y cualquier activo físico de Dogfood Ads.
//!
//! El `short_code` es determinista (mismo input → mismo código) y la
//! firma HMAC permite verificar en `/q/:code` que el código no fue
//! falsificado sin consultar DB. El secreto NUNCA sale del server.

use hmac::{Hmac, Mac};
use sha2::Sha256;

const DOMAIN: &str = "https://byebut.com";

type HmacSha256 = Hmac<Sha256>;

/// Genera short_code + firma + URL de tracking para un asset físico.
///
/// `signing_secret` viene de env (`GROWTH_QR_SECRET`) — si falta, el
/// caller debe rechazar la operación (nunca firmar con secreto vacío).
pub struct OfflineQr;

#[derive(Debug, Clone, serde::Serialize)]
pub struct QrAsset {
    pub short_code: String,
    pub signature: String,
    pub tracking_url: String,
}

fn hmac_hex(secret: &str, msg: &str) -> String {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .expect("HMAC acepta cualquier largo de clave");
    mac.update(msg.as_bytes());
    hex_lower(&mac.finalize().into_bytes())
}

fn hex_lower(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

impl OfflineQr {
    /// short_code determinista: 12 hex chars del HMAC(campaign|variant|asset|secret).
    /// Incluir el secreto en el input evita que códigos sean adivinables
    /// por enumeración (fuerza bruta de 16^12 ≈ 2.8e14).
    pub fn short_code(
        signing_secret: &str,
        campaign_id: &str,
        variant_id: &str,
        asset_type: &str,
    ) -> String {
        let msg = format!("{}|{}|{}", campaign_id, variant_id, asset_type);
        let digest = hmac_hex(signing_secret, &msg);
        format!("BB{}", digest[..12].to_uppercase())
    }

    /// Firma corta del código (32 hex = 128 bits) para verificar sin DB.
    pub fn signature(signing_secret: &str, short_code: &str) -> String {
        hmac_hex(signing_secret, &format!("sig|{}", short_code))[..32].to_string()
    }

    /// Verifica firma de un código escaneado.
    pub fn verify(signing_secret: &str, short_code: &str, signature: &str) -> bool {
        let expected = Self::signature(signing_secret, short_code);
        // Comparación en tiempo constante-ish (mismo largo, XOR fold).
        if expected.len() != signature.len() {
            return false;
        }
        expected
            .bytes()
            .zip(signature.bytes())
            .fold(0u8, |acc, (a, b)| acc | (a ^ b))
            == 0
    }

    /// URL pública de tracking con UTMs. `base` permite tests/otros dominios.
    pub fn tracking_url(
        base: &str,
        short_code: &str,
        asset_type: &str,
        campaign_id: &str,
        partner: Option<&str>,
    ) -> String {
        let partner_q = partner
            .map(|p| format!("&partner={}", urlencoding::encode(p)))
            .unwrap_or_default();
        format!(
            "{}/q/{}?utm_source=qr_{}&utm_medium=offline&utm_campaign={}&asset_type={}{}",
            base.trim_end_matches('/'),
            short_code,
            urlencoding::encode(asset_type),
            urlencoding::encode(campaign_id),
            urlencoding::encode(asset_type),
            partner_q
        )
    }

    /// Atajo completo: code + firma + URL canónica byebut.com.
    pub fn mint(
        signing_secret: &str,
        campaign_id: &str,
        variant_id: &str,
        asset_type: &str,
        partner: Option<&str>,
    ) -> QrAsset {
        let short_code = Self::short_code(signing_secret, campaign_id, variant_id, asset_type);
        QrAsset {
            signature: Self::signature(signing_secret, &short_code),
            tracking_url: Self::tracking_url(
                DOMAIN,
                &short_code,
                asset_type,
                campaign_id,
                partner,
            ),
            short_code,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECRET: &str = "test-secret-32-chars-minimum-ok";

    #[test]
    fn code_determinista_y_formato() {
        let a = OfflineQr::short_code(SECRET, "camp1", "var1", "sticker");
        let b = OfflineQr::short_code(SECRET, "camp1", "var1", "sticker");
        assert_eq!(a, b);
        assert!(a.starts_with("BB"));
        assert_eq!(a.len(), 14);
    }

    #[test]
    fn code_cambia_con_inputs() {
        let a = OfflineQr::short_code(SECRET, "camp1", "var1", "sticker");
        let b = OfflineQr::short_code(SECRET, "camp1", "var1", "stand");
        assert_ne!(a, b);
    }

    #[test]
    fn firma_verifica_y_rechaza() {
        let asset = OfflineQr::mint(SECRET, "c1", "v1", "flyer", Some("Coca Cola"));
        assert!(OfflineQr::verify(SECRET, &asset.short_code, &asset.signature));
        assert!(!OfflineQr::verify(SECRET, &asset.short_code, "deadbeef"));
        assert!(!OfflineQr::verify("otro-secreto", &asset.short_code, &asset.signature));
    }

    #[test]
    fn url_lleva_utms_y_partner() {
        let asset = OfflineQr::mint(SECRET, "camp-123", "v1", "sticker", Some("Partner X"));
        assert!(asset.tracking_url.starts_with("https://byebut.com/q/BB"));
        assert!(asset.tracking_url.contains("utm_source=qr_sticker"));
        assert!(asset.tracking_url.contains("utm_campaign=camp-123"));
        assert!(asset.tracking_url.contains("partner=Partner%20X"));
    }
}
