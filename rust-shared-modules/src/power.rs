//! Cliente mínimo del Power Governor — wake-on-demand cross-crate.
//!
//! El governor vive en `rust-autonomous-sidecar` (:8084, `power.rs`).
//! Los crates que comparten `rust-shared-modules` (llm-sidecar,
//! prediction-sidecar, media, game-dev, etc.) no pueden depender del
//! crate autonomous — este módulo les da el mismo contrato por HTTP:
//!
//! - [`ensure_url`]: extrae el puerto de una URL y, si es un servicio
//!   gobernable, POSTea `/api/v1/power/ensure`. Idempotente, ~1-3ms en
//!   caliente. Si el governor no responde → no-op (degradación honesta).
//! - [`touch_url`]: registra actividad observada (fire-and-forget).
//!
//! En modo `monitor`/`off` del governor nada duerme realmente y ensure
//! reporta `would_wake` sin efecto — llamarlo siempre es seguro.
//!
//! Env:
//! - `BYEBUT_POWER_GOVERNOR_URL` o `RUST_AUTONOMOUS_SIDECAR_URL`
//!   (default http://127.0.0.1:8084)
//! - `BYEBUT_POWER_CLIENT=off|0|false` desactiva el cliente (tests).

use std::sync::OnceLock;
use std::time::Duration;

/// Puertos gobernados por el power.rs del autonomous-sidecar.
/// Espejo de SERVICES en rust-autonomous-sidecar/src/power.rs —
/// si se agrega un servicio ahí, agregarlo acá (el governor es la
/// fuente de verdad; esto solo evita un ensure innecesario).
const GOVERNED_PORTS: &[u16] = &[8080, 8083, 8087, 8090, 8091, 8092, 4040];

fn governor_url() -> &'static str {
    static URL: OnceLock<String> = OnceLock::new();
    URL.get_or_init(|| {
        std::env::var("BYEBUT_POWER_GOVERNOR_URL")
            .or_else(|_| std::env::var("RUST_AUTONOMOUS_SIDECAR_URL"))
            .ok()
            .filter(|u| !u.trim().is_empty())
            .unwrap_or_else(|| "http://127.0.0.1:8084".to_string())
            .trim_end_matches('/')
            .to_string()
    })
}

fn client_enabled() -> bool {
    !matches!(
        std::env::var("BYEBUT_POWER_CLIENT")
            .map(|v| v.trim().to_lowercase())
            .unwrap_or_default()
            .as_str(),
        "off" | "0" | "false" | "no"
    )
}

/// Extrae el puerto de `http://host:port/path`. None si no hay puerto
/// explícito o la URL no parsea (rutas relativas, strings raros).
pub fn port_of(url: &str) -> Option<u16> {
    let rest = url.split("://").nth(1)?;
    let authority = rest.split(['/', '?', '#']).next()?;
    let port_str = authority.rsplit(':').next()?;
    if port_str.len() == authority.len() {
        return None;
    }
    port_str.parse().ok()
}

fn governed_service_for_url(url: &str) -> Option<String> {
    let port = port_of(url)?;
    GOVERNED_PORTS.contains(&port).then(|| port.to_string())
}

fn sidecar_key_header() -> Option<(String, String)> {
    std::env::var("SIDECAR_API_KEY")
        .ok()
        .filter(|k| !k.trim().is_empty())
        .map(|k| ("x-sidecar-key".to_string(), k))
}

/// Headers de firma HMAC por request (x-sidecar-ts/x-sidecar-sig) para el
/// governor. Mismo contrato que `crate::sidecar_auth::sign` pero sobre el
/// path absoluto del endpoint (`/api/v1/power/ensure`), que es lo que ve
/// `req.path()` del lado actix.
fn sidecar_signature_headers(method: &str, path: &str) -> Vec<(String, String)> {
    let Ok(key) = std::env::var("SIDECAR_API_KEY") else {
        return Vec::new();
    };
    if key.trim().is_empty() {
        return Vec::new();
    }
    let (ts, sig) = crate::sidecar_auth::sign(
        method,
        path,
        key.trim(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0),
    );
    vec![
        (crate::sidecar_auth::HEADER_TS.to_string(), ts),
        (crate::sidecar_auth::HEADER_SIG.to_string(), sig),
    ]
}

/// ensure por URL — wake-on-demand para servicios dormibles.
/// Llamar antes del request real; ~1-3ms en caliente. Nunca propaga
/// errores: si el governor está caído o el modo es monitor/off, el
/// caller sigue igual que antes del power governor.
pub async fn ensure_url(url: &str) {
    if !client_enabled() {
        return;
    }
    let Some(service) = governed_service_for_url(url) else {
        return;
    };
    let ensure_url = format!("{}/api/v1/power/ensure", governor_url());
    let mut req = reqwest::Client::new()
        .post(&ensure_url)
        .timeout(Duration::from_secs(35)) // wake_timeout default = 30s
        .json(&serde_json::json!({ "service": service }));
    if let Some((k, v)) = sidecar_key_header() {
        req = req.header(k, v);
    }
    for (k, v) in sidecar_signature_headers("POST", "/api/v1/power/ensure") {
        req = req.header(k, v);
    }
    let _ = req.send().await;
}

/// touch por URL — actividad observada sin wake (fire-and-forget).
pub fn touch_url(url: &str) {
    if !client_enabled() {
        return;
    }
    let Some(service) = governed_service_for_url(url) else {
        return;
    };
    let touch_url = format!("{}/api/v1/power/touch", governor_url());
    let mut req = reqwest::Client::new()
        .post(&touch_url)
        .timeout(Duration::from_secs(3))
        .json(&serde_json::json!({ "service": service }));
    if let Some((k, v)) = sidecar_key_header() {
        req = req.header(k, v);
    }
    for (k, v) in sidecar_signature_headers("POST", "/api/v1/power/touch") {
        req = req.header(k, v);
    }
    // spawn best-effort: no bloquea al caller.
    if let Ok(handle) = tokio::runtime::Handle::try_current() {
        handle.spawn(async move {
            let _ = req.send().await;
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn port_of_parses_standard_urls() {
        assert_eq!(port_of("http://127.0.0.1:8087/api/x"), Some(8087));
        assert_eq!(port_of("http://localhost:8092"), Some(8092));
        assert_eq!(port_of("https://example.com:443/p"), Some(443));
        assert_eq!(port_of("http://example.com/path"), None);
        assert_eq!(port_of("/relative/path"), None);
        assert_eq!(port_of("not a url"), None);
    }

    #[test]
    fn governed_ports_only() {
        assert_eq!(
            governed_service_for_url("http://127.0.0.1:8087/x").as_deref(),
            Some("8087")
        );
        assert_eq!(governed_service_for_url("http://127.0.0.1:3102/x"), None);
        assert_eq!(governed_service_for_url("http://127.0.0.1:11434/x"), None);
        assert_eq!(governed_service_for_url("http://127.0.0.1:8084/x"), None); // governor mismo
    }
}
