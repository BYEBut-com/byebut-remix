//! WiringAuditAgent — detector de wiriado real (2026-11-13).
//!
//! Delega en el endpoint Express `GET /api/v1/wiring-audit` (server/routes/
//! wiringAudit.ts), que ejecuta `scripts/wiring-audit/audit-wiring.mjs`:
//! análisis estático de todas las conexiones del sistema —
//!   A) Express ↔ frontend (landing-next)
//!   B) Rutas Rust de sidecars ↔ proxies Express
//!   C) Ítems públicos Rust huérfanos (compilan pero no se wirean)
//!   D) Variables de entorno referenciadas ↔ definidas
//!
//! `parameters.section` ("frontend"|"proxy_report"|"rust_orphans"|"env_vars"|
//! "summary") devuelve solo esa sección; `parameters.fresh=true` fuerza
//! re-ejecución del scanner (default: cache de 10 min del endpoint).

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;

const DEFAULT_API: &str = "http://127.0.0.1:3102";

fn api_url() -> String {
    std::env::var("BYEBUT_API_URL")
        .or_else(|_| std::env::var("API_URL"))
        .unwrap_or_else(|_| DEFAULT_API.to_string())
        .trim_end_matches('/')
        .to_string()
}

pub struct WiringAuditAgent;

#[async_trait]
impl Subagent for WiringAuditAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let section = task
            .parameters
            .get("section")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let fresh = task
            .parameters
            .get("fresh")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);

        let mut url = if fresh {
            format!("{}/api/v1/wiring-audit/run", api_url())
        } else {
            format!("{}/api/v1/wiring-audit", api_url())
        };
        if let Some(s) = &section {
            url.push_str(&format!("?section={}", urlencoding_simple(s)));
        }

        let client = match reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(150))
            .build()
        {
            Ok(c) => c,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("HTTP client: {e}"),
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        // Path firmado sin query string (?section=...).
        let path = if fresh {
            "/api/v1/wiring-audit/run"
        } else {
            "/api/v1/wiring-audit"
        };
        // Auth dual del endpoint (mismo patrón que compass/square):
        // x-sidecar-key == SIDECAR_API_KEY habilita el path service del
        // router; sin key el endpoint exige JWT admin y el agente comería 401.
        // Además firma HMAC por request (x-sidecar-ts/x-sidecar-sig).
        let make_req = || {
            let mut r = client.get(&url);
            if let Some(key) = std::env::var("SIDECAR_API_KEY")
                .ok()
                .filter(|k| !k.trim().is_empty())
            {
                r = r.header("x-sidecar-key", key);
            }
            rust_shared_modules::sidecar_auth::sign_reqwest(r, "GET", path)
        };
        let req = make_req();

        // 429 = rate limit de Express (RedisStore global). La corrida
        // es read-only e idempotente: un retry con backoff corto
        // convierte la mayoría de los 429 en éxito en vez de failure.
        let mut resp_opt = None;
        for attempt in 0..=1 {
            // try_clone preserva los headers de firma; el fallback
            // rebuilda el request completo (key + firma) — no un GET pelado.
            match req
                .try_clone()
                .unwrap_or_else(|| make_req())
                .send()
                .await
            {
                Ok(resp) => {
                    if resp.status().as_u16() == 429 && attempt == 0 {
                        tokio::time::sleep(std::time::Duration::from_secs(8)).await;
                        continue;
                    }
                    resp_opt = Some(resp);
                    break;
                }
                Err(e) => {
                    if attempt == 1 {
                        return SubagentResult::failure(
                            task.task_id.clone(),
                            self.name(),
                            format!("wiring-audit request failed: {e}"),
                            start.elapsed().as_millis() as u64,
                        );
                    }
                }
            }
        }
        let resp = match resp_opt {
            Some(r) => r,
            None => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    "wiring-audit request failed: sin respuesta tras retry".to_string(),
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        let status = resp.status();
        match resp.json::<serde_json::Value>().await {
            Ok(mut data) => {
                data["simulated"] = json!(false);
                data["agent"] = json!("WiringAuditAgent");
                data["upstream_status"] = json!(status.as_u16());
                if !status.is_success() {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        format!("wiring-audit HTTP {}: {}", status, data),
                        start.elapsed().as_millis() as u64,
                    );
                }
                SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    data,
                    start.elapsed().as_millis() as u64,
                )
            }
            Err(e) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("wiring-audit bad JSON: {e}"),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "WiringAuditAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "wiring_audit".to_string(),
            "orphan_detection".to_string(),
            "proxy_integrity".to_string(),
            "env_var_audit".to_string(),
            "frontend_backend_diff".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(WiringAuditAgent)
    }
}

fn urlencoding_simple(s: &str) -> String {
    s.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || "-_".contains(c) {
                c.to_string()
            } else {
                format!("%{:02X}", c as u32)
            }
        })
        .collect()
}
