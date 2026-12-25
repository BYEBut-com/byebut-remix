//! Autenticación HMAC por request para el canal service-to-service.
//!
//! Contexto: los sidecars se hablan directo por HTTP localhost con un
//! shared secret estático (`x-sidecar-key`). Eso es trust-on-first-use:
//! quien capture el header (logs, proxies, SSRF) reusa la credencial para
//! siempre y en cualquier endpoint. Este módulo agrega una firma por
//! request:
//!
//! - `x-sidecar-ts`  — unix seconds del momento de firma
//! - `x-sidecar-sig` — hex(HMAC-SHA256(key, "METHOD\nPATH\nTS"))
//!
//! El guard verifica la firma SIEMPRE que los headers estén presentes
//! (una firma inválida nunca pasa), y la EXIGE cuando
//! `SIDECAR_REQUIRE_HMAC=1|true|yes` está seteado en el sidecar.
//! Mientras el flag esté off, los clientes legacy que solo mandan
//! `x-sidecar-key` siguen funcionando — migración gradual honesta.
//!
//! Limitación conocida (documentada): el secreto sigue siendo simétrico
//! y compartido — un atacante con `SIDECAR_API_KEY` puede firmar. La
//! firma agrega binding method+path+ventana temporal (anti-replay),
//! no identidad mutua por servicio. mTLS/per-service keys quedan como
//! upgrade futuro.

use hmac::{Hmac, Mac};
use sha2::Sha256;

pub const HEADER_KEY: &str = "x-sidecar-key";
pub const HEADER_TS: &str = "x-sidecar-ts";
pub const HEADER_SIG: &str = "x-sidecar-sig";

/// Ventana de skew aceptada entre firma y verificación (±5 min).
pub const MAX_SKEW_SECS: i64 = 300;

type HmacSha256 = Hmac<Sha256>;

fn mac(key: &str, msg: &str) -> [u8; 32] {
    let mut m =
        <HmacSha256 as Mac>::new_from_slice(key.as_bytes()).expect("HMAC accepts any key length");
    m.update(msg.as_bytes());
    m.finalize().into_bytes().into()
}

/// String canónico firmado: `METHOD\nPATH\nTS` (method y path en
/// mayúsculas/minúsculas tal cual llegan — los dos lados deben usar el
/// mismo path, sin query string).
pub fn canonical(method: &str, path: &str, ts: &str) -> String {
    format!("{}\n{}\n{}", method.to_uppercase(), path, ts)
}

fn hex_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        s.push(HEX[(b >> 4) as usize] as char);
        s.push(HEX[(b & 0x0f) as usize] as char);
    }
    s
}

fn hex_decode(s: &str) -> Option<Vec<u8>> {
    if s.len() % 2 != 0 || !s.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    (0..s.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&s[i..i + 2], 16).ok())
        .collect()
}

/// Firma un request. Devuelve (ts, sig_hex) listos para los headers.
/// `now_unix` se inyecta para testabilidad.
pub fn sign(method: &str, path: &str, key: &str, now_unix: i64) -> (String, String) {
    let ts = now_unix.to_string();
    let sig = hex_encode(&mac(key, &canonical(method, path, &ts)));
    (ts, sig)
}

/// Resultado de verificar los headers de firma de un request.
#[derive(Debug, PartialEq, Eq)]
pub enum SigCheck {
    /// Sin headers de firma → el caller decide según `require_hmac()`.
    Missing,
    /// Firma presente y válida (o key vacío = guard desactivado).
    Ok,
    /// Firma presente pero inválida/expirada/malformada → rechazar siempre.
    Invalid,
}

/// Verifica `x-sidecar-ts`/`x-sidecar-sig` contra method+path.
/// `key` = el `SIDECAR_API_KEY` esperado (el mismo del header estático).
pub fn check(
    method: &str,
    path: &str,
    ts: Option<&str>,
    sig: Option<&str>,
    key: &str,
    now_unix: i64,
) -> SigCheck {
    let (Some(ts), Some(sig)) = (ts, sig) else {
        return SigCheck::Missing;
    };
    let Ok(ts_num) = ts.parse::<i64>() else {
        return SigCheck::Invalid;
    };
    if (now_unix - ts_num).abs() > MAX_SKEW_SECS {
        return SigCheck::Invalid;
    }
    let Some(sig_bytes) = hex_decode(sig) else {
        return SigCheck::Invalid;
    };
    if sig_bytes.len() != 32 {
        return SigCheck::Invalid;
    }
    let expected = mac(key, &canonical(method, path, ts));
    // Comparación constante en tiempo sobre los 32 bytes.
    let diff: u8 = expected
        .iter()
        .zip(sig_bytes.iter())
        .fold(0u8, |acc, (a, b)| acc | (a ^ b));
    if diff == 0 {
        SigCheck::Ok
    } else {
        SigCheck::Invalid
    }
}

/// ¿El sidecar exige firma HMAC aunque el request no la traiga?
/// `SIDECAR_REQUIRE_HMAC=1|true|yes|on` (default: off, migración gradual).
pub fn require_hmac() -> bool {
    static REQUIRE: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *REQUIRE.get_or_init(|| {
        std::env::var("SIDECAR_REQUIRE_HMAC")
            .map(|v| matches!(v.trim().to_lowercase().as_str(), "1" | "true" | "yes" | "on"))
            .unwrap_or(false)
    })
}

/// Helper para guards actix-web: evalúa los headers ya extraídos.
/// Devuelve `Ok(())` si pasa; `Err(msg)` con el motivo del rechazo.
pub fn guard_check(
    method: &str,
    path: &str,
    ts: Option<&str>,
    sig: Option<&str>,
    key: &str,
) -> Result<(), &'static str> {
    match check(method, path, ts, sig, key, unix_now()) {
        SigCheck::Ok => Ok(()),
        SigCheck::Missing if !require_hmac() => Ok(()),
        SigCheck::Missing => Err("missing sidecar signature (SIDECAR_REQUIRE_HMAC=1)"),
        SigCheck::Invalid => Err("invalid sidecar signature"),
    }
}

/// Adjunta los headers de firma a un `reqwest::RequestBuilder` ya
/// configurado (method+url+body). `path` debe ser el path que ve el
/// guard del otro lado (`req.path()`, sin query). Sin
/// `SIDECAR_API_KEY` es no-op.
pub fn sign_reqwest(
    req: reqwest::RequestBuilder,
    method: &str,
    path: &str,
) -> reqwest::RequestBuilder {
    let Ok(key) = std::env::var("SIDECAR_API_KEY") else {
        return req;
    };
    if key.trim().is_empty() {
        return req;
    }
    let (ts, sig) = sign(
        method,
        path,
        key.trim(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0),
    );
    req.header(HEADER_TS, ts).header(HEADER_SIG, sig)
}

fn unix_now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sign_and_verify_roundtrip() {
        let (ts, sig) = sign("POST", "/api/v1/thing", "secret-key", 1_700_000_000);
        assert_eq!(
            check(
                "POST",
                "/api/v1/thing",
                Some(&ts),
                Some(&sig),
                "secret-key",
                1_700_000_100
            ),
            SigCheck::Ok
        );
    }

    #[test]
    fn rejects_wrong_key_wrong_path_wrong_method_and_expired() {
        let (ts, sig) = sign("POST", "/api/v1/thing", "secret-key", 1_700_000_000);
        // path distinto
        assert_eq!(
            check(
                "POST",
                "/api/v1/other",
                Some(&ts),
                Some(&sig),
                "secret-key",
                1_700_000_100
            ),
            SigCheck::Invalid
        );
        // method distinto (case-insensitive canonical: GET vs get)
        assert_eq!(
            check(
                "get",
                "/api/v1/thing",
                Some(&ts),
                Some(&sig),
                "secret-key",
                1_700_000_100
            ),
            SigCheck::Invalid
        );
        // key distinta
        assert_eq!(
            check(
                "POST",
                "/api/v1/thing",
                Some(&ts),
                Some(&sig),
                "other-key",
                1_700_000_100
            ),
            SigCheck::Invalid
        );
        // expired (>300s skew)
        assert_eq!(
            check(
                "POST",
                "/api/v1/thing",
                Some(&ts),
                Some(&sig),
                "secret-key",
                1_700_000_000 + MAX_SKEW_SECS + 1
            ),
            SigCheck::Invalid
        );
        // missing headers
        assert_eq!(
            check("POST", "/api/v1/thing", None, None, "secret-key", 1_700_000_000),
            SigCheck::Missing
        );
        // malformed sig
        assert_eq!(
            check(
                "POST",
                "/api/v1/thing",
                Some(&ts),
                Some("zz"),
                "secret-key",
                1_700_000_100
            ),
            SigCheck::Invalid
        );
    }
}
