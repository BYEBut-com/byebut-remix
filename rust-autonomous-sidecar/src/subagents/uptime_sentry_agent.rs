//! UptimeSentryAgent — Proof-of-Uptime.
//!
//! Mide la disponibilidad real de los servicios del stack cada intervalo
//! y produce un registro **firmado y encadenado**:
//!
//! - Cada check se firma con Ed25519 (`UPTIME_SIGNING_KEY`, seed hex de
//!   32 bytes). Sin clave → checks `unsigned` (degradación honesta,
//!   nunca firma con clave dummy).
//! - Cada checkpoint incluye `prev_hash` = checkpoint_hash del check
//!   anterior (hash-chain en Redis `byebut:uptime:last_hash`) → el
//!   registro es verificable retrospectivamente: alterar un check
//!   rompe la cadena.
//! - Los checks se envían a Express `POST /api/v1/internal/uptime/checks`
//!   (x-internal-token) para persistencia en `uptime_checks` y publicación
//!   del status page. También se publica `uptime.check` al event bus.
//!
//! Acciones (`task.parameters.action`):
//! - `sweep` (default): una pasada read-only sobre todos los servicios.
//! - `record`: sweep + firma + POST a Express + evento al bus.
//! - `status`: último estado conocido sin tocar la red (lee Redis).
//!
//! Kill-switch: `BYEBUT_UPTIME_SENTRY=off` desactiva todo.
//! Scheduler: `spawn_uptime_scheduler()` en main.rs corre `record` cada
//! `BYEBUT_UPTIME_INTERVAL_SECS` (default 60, 0 = off).

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::time::{Duration, Instant};

/// Servicios observados: nombre → (puerto, path de health).
/// Expande el allowlist de ServiceGuardianAgent con Express y Next.
const SERVICES: &[(&str, u16, &str)] = &[
    ("express", 3102, "/health"),
    ("landing-next", 3100, "/"),
    ("byebut-sidecar", 8080, "/health"),
    ("rust-sidecar-core", 8091, "/health"),
    ("rust-media-sidecar", 8083, "/health"),
    ("rust-autonomous-sidecar", 8084, "/health"),
    ("ws-server", 8085, "/health"),
    ("rust-prediction-sidecar", 8087, "/health"),
    ("rust-game-dev-sidecar", 8090, "/health"),
    ("rust-llm-sidecar", 8092, "/health"),
];

const PROBE_TIMEOUT_MS: u64 = 2_500;
const LAST_HASH_KEY: &str = "byebut:uptime:last_hash";
const GENESIS_HASH: &str = "genesis";

fn sentry_enabled() -> bool {
    !matches!(
        std::env::var("BYEBUT_UPTIME_SENTRY")
            .unwrap_or_default()
            .trim()
            .to_ascii_lowercase()
            .as_str(),
        "off" | "0" | "false" | "disabled"
    )
}

fn signing_key() -> Option<ed25519_dalek::SigningKey> {
    let hex_seed = std::env::var("UPTIME_SIGNING_KEY").ok()?;
    let bytes = hex::decode(hex_seed.trim()).ok()?;
    if bytes.len() != 32 {
        return None;
    }
    let mut seed = [0u8; 32];
    seed.copy_from_slice(&bytes);
    Some(ed25519_dalek::SigningKey::from_bytes(&seed))
}

fn public_key_hex() -> Option<String> {
    signing_key().map(|k| hex::encode(k.verifying_key().as_bytes()))
}

/// String canónico firmado/hasheado — formato `clave=<json>` por línea,
/// orden fijo, independiente del ordering del Map de serde_json y del
/// roundtrip de texto de timestamptz en Postgres (por eso se usa
/// `checked_at_ms` epoch-millis y no el string RFC3339).
fn canonical_signing_string(c: &Value) -> String {
    let get = |k: &str| c.get(k).cloned().unwrap_or(Value::Null);
    let j = |v: &Value| serde_json::to_string(v).unwrap_or_else(|_| "null".to_string());
    [
        format!("service={}", j(&get("service_name"))),
        format!("status={}", j(&get("status"))),
        format!("latency_ms={}", j(&get("latency_ms"))),
        format!("http_status={}", j(&get("http_status"))),
        format!("checked_at_ms={}", j(&get("checked_at_ms"))),
        format!("error={}", j(&get("error"))),
        format!("prev_hash={}", j(&get("prev_hash"))),
    ]
    .join("\n")
}

/// Hash canónico del checkpoint: lo que se firma y lo que encadena.
fn checkpoint_hash(check: &Value) -> String {
    let bytes = canonical_signing_string(check).into_bytes();
    hex::encode(Sha256::digest(&bytes))
}

async fn probe_service(name: &str, port: u16, path: &str) -> Value {
    let url = format!("http://127.0.0.1:{}{}", port, path);
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_millis(PROBE_TIMEOUT_MS))
        .build()
    {
        Ok(c) => c,
        Err(_) => {
            return json!({
                "service_name": name,
                "status": "down",
                "latency_ms": null,
                "http_status": null,
                "error": "client_build_failed",
            })
        }
    };
    let start = Instant::now();
    match client.get(&url).send().await {
        Ok(resp) => {
            let latency = start.elapsed().as_millis() as u64;
            let code = resp.status().as_u16();
            let ok = resp.status().is_success();
            // Body válido opcional: un 200 con HTML de error no es "up"
            // para servicios JSON, pero / (landing) devuelve HTML —
            // para simplicity: 2xx = up, 3xx/4xx = degraded, 5xx/timeout = down.
            let status = if ok {
                "up"
            } else if code < 500 {
                "degraded"
            } else {
                "down"
            };
            json!({
                "service_name": name,
                "status": status,
                "latency_ms": latency,
                "http_status": code,
                "error": if ok { Value::Null } else { json!(format!("http_{}", code)) },
            })
        }
        Err(e) => {
            let latency = start.elapsed().as_millis() as u64;
            let kind = if e.is_timeout() {
                "timeout"
            } else if e.is_connect() {
                "unreachable"
            } else {
                "error"
            };
            json!({
                "service_name": name,
                "status": "down",
                "latency_ms": latency,
                "http_status": null,
                "error": kind,
            })
        }
    }
}

/// Lee el último hash de la cadena desde Redis. Sin Redis → genesis
/// (degradación: la cadena se reinicia, honestamente reportado).
async fn last_hash(redis_url: &str) -> String {
    let client = match redis::Client::open(redis_url) {
        Ok(c) => c,
        Err(_) => return GENESIS_HASH.to_string(),
    };
    let mut conn = match client.get_multiplexed_async_connection().await {
        Ok(c) => c,
        Err(_) => return GENESIS_HASH.to_string(),
    };
    let val: Option<String> = redis::cmd("GET")
        .arg(LAST_HASH_KEY)
        .query_async(&mut conn)
        .await
        .unwrap_or(None);
    val.unwrap_or_else(|| GENESIS_HASH.to_string())
}

async fn store_last_hash(redis_url: &str, hash: &str) {
    let Ok(client) = redis::Client::open(redis_url) else { return };
    let Ok(mut conn) = client.get_multiplexed_async_connection().await else { return };
    let _: Result<(), _> = redis::cmd("SET")
        .arg(LAST_HASH_KEY)
        .arg(hash)
        .arg("EX")
        .arg(30 * 24 * 3600)
        .query_async(&mut conn)
        .await;
}

/// Check sintético para un servicio dormido por el Power Governor:
/// status `asleep`, sin probe de red. Se firma y encadena igual que
/// cualquier otro check — la cadena de proof no se rompe.
async fn asleep_check(name: &str) -> Value {
    json!({
        "service_name": name,
        "status": "asleep",
        "latency_ms": Value::Null,
        "http_status": Value::Null,
        "error": Value::Null,
    })
}

/// Sweep completo: probea todos los servicios en paralelo.
/// Servicios `asleep` (Power Governor) se reportan como tales SIN
/// probe de red — dormir no es una falla y no debe despertar a nadie.
pub async fn sweep() -> Vec<Value> {
    let mut futs: Vec<
        std::pin::Pin<Box<dyn std::future::Future<Output = Value> + Send>>,
    > = Vec::new();
    for (name, port, path) in SERVICES {
        if crate::power::is_asleep(name) {
            futs.push(Box::pin(asleep_check(name)));
        } else {
            futs.push(Box::pin(probe_service(name, *port, path)));
        }
    }
    futures_util::future::join_all(futs).await
}

/// Firma + hash-chain + timestamp para un check crudo del sweep.
async fn finalize_check(mut check: Value, prev_hash: &str, key: Option<&ed25519_dalek::SigningKey>) -> Value {
    {
        let obj = check.as_object_mut().unwrap();
        let now_ms = chrono::Utc::now().timestamp_millis();
        obj.insert("checked_at_ms".to_string(), json!(now_ms));
        obj.insert("checked_at".to_string(), json!(chrono::Utc::now().to_rfc3339()));
        obj.insert("prev_hash".to_string(), json!(prev_hash));
    }
    let hash = checkpoint_hash(&check);
    {
        let obj = check.as_object_mut().unwrap();
        obj.insert("checkpoint_hash".to_string(), json!(hash.clone()));
        if let Some(k) = key {
            use ed25519_dalek::Signer;
            let sig = k.sign(hash.as_bytes());
            obj.insert("signature".to_string(), json!(hex::encode(sig.to_bytes())));
            obj.insert("signed".to_string(), json!(true));
        } else {
            obj.insert("signed".to_string(), json!(false));
        }
    }
    check
}

/// Envía los checks a Express para persistencia. Fire-and-forget:
/// si Express está caído el sweep no se rompe (el check igual queda
/// en el bus y en el resultado del agente).
async fn post_checks(checks: &[Value]) {
    let express_url = std::env::var("BYEBUT_EXPRESS_URL")
        .unwrap_or_else(|_| "http://127.0.0.1:3102".to_string());
    // Mismo default que Express (publish-queue): 'change-me' en dev;
    // en prod ambos lados deben definir INTERNAL_QUEUE_TOKEN real.
    let token = std::env::var("INTERNAL_QUEUE_TOKEN")
        .unwrap_or_else(|_| "change-me".to_string());
    if token.is_empty() {
        return;
    }
    let url = format!("{}/api/v1/internal/uptime/checks", express_url.trim_end_matches('/'));
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(5))
        .build()
    {
        Ok(c) => c,
        Err(_) => return,
    };
    let body = json!({ "checks": checks, "public_key": public_key_hex() });
    let _ = client
        .post(&url)
        .header("content-type", "application/json")
        .header("x-internal-token", token)
        .json(&body)
        .send()
        .await;
}

/// Sweep + firma + POST + evento. Usado por la acción `record` y por
/// `spawn_uptime_scheduler` en main.rs.
pub async fn record_sweep() -> Value {
    if !sentry_enabled() {
        return json!({ "error": "sentry_disabled", "hint": "BYEBUT_UPTIME_SENTRY=off" });
    }
    let checks = sweep().await;
    let redis_url = std::env::var("REDIS_URL").unwrap_or_default();
    let key = signing_key();
    let mut signed_checks = Vec::new();
    let mut prev = if redis_url.is_empty() {
        GENESIS_HASH.to_string()
    } else {
        last_hash(&redis_url).await
    };
    let mut last_hash_out = prev.clone();
    for check in checks {
        let finalized = finalize_check(check, &prev, key.as_ref()).await;
        prev = finalized
            .get("checkpoint_hash")
            .and_then(|v| v.as_str())
            .unwrap_or(GENESIS_HASH)
            .to_string();
        last_hash_out = prev.clone();
        signed_checks.push(finalized);
    }
    if !redis_url.is_empty() && last_hash_out != GENESIS_HASH {
        store_last_hash(&redis_url, &last_hash_out).await;
    }
    post_checks(&signed_checks).await;
    publish_sweep_event(&signed_checks).await;
    json!({
        "action": "record",
        "checks": signed_checks,
        "signed": key.is_some(),
        "public_key": public_key_hex(),
        "chain_head": last_hash_out,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    })
}

async fn publish_sweep_event(checks: &[Value]) {
    let Ok(redis_url) = std::env::var("REDIS_URL") else { return };
    if redis_url.trim().is_empty() {
        return;
    }
    let up = checks.iter().filter(|c| c.get("status").and_then(|v| v.as_str()) == Some("up")).count();
    let down = checks.iter().filter(|c| c.get("status").and_then(|v| v.as_str()) == Some("down")).count();
    let asleep = checks.iter().filter(|c| c.get("status").and_then(|v| v.as_str()) == Some("asleep")).count();
    let down_services: Vec<&str> = checks
        .iter()
        .filter(|c| c.get("status").and_then(|v| v.as_str()) == Some("down"))
        .filter_map(|c| c.get("service_name").and_then(|v| v.as_str()))
        .collect();
    let mut ev = rust_shared_modules::events::AgentEvent::new("uptime.check", "uptime-sentry");
    ev.task_type = Some("uptime_sentry".to_string());
    ev.repo = Some(rust_shared_modules::learning::repo_tag());
    ev.payload = json!({
        "services_total": checks.len(),
        "up": up,
        "down": down,
        "asleep": asleep,
        "degraded": checks.len() - up - down - asleep,
        "down_services": down_services,
    });
    let _ = tokio::time::timeout(
        Duration::from_secs(5),
        rust_shared_modules::events::publish(&redis_url, &ev),
    )
    .await;
}

/// Scheduler periódico: corre `record_sweep` cada
/// `BYEBUT_UPTIME_INTERVAL_SECS` (default 60, 0 = off).
pub fn spawn_uptime_scheduler() {
    if !sentry_enabled() {
        tracing::info!("uptime sentry: desactivado (BYEBUT_UPTIME_SENTRY=off)");
        return;
    }
    let secs = std::env::var("BYEBUT_UPTIME_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.trim().parse::<u64>().ok())
        .unwrap_or(60);
    if secs == 0 {
        tracing::info!("uptime sentry: scheduler off (BYEBUT_UPTIME_INTERVAL_SECS=0)");
        return;
    }
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_secs(30)).await; // warmup
        let mut interval = tokio::time::interval(Duration::from_secs(secs));
        interval.tick().await;
        loop {
            interval.tick().await;
            let _ = record_sweep().await;
        }
    });
    tracing::info!("uptime sentry: scheduler cada {}s", secs);
}

pub struct UptimeSentryAgent;

#[async_trait]
impl Subagent for UptimeSentryAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let action = task
            .parameters
            .get("action")
            .and_then(|v| v.as_str())
            .unwrap_or("sweep");

        let result = match action {
            "sweep" => {
                let checks = sweep().await;
                json!({
                    "action": "sweep",
                    "checks": checks,
                    "timestamp": chrono::Utc::now().to_rfc3339(),
                })
            }
            "record" => record_sweep().await,
            "status" => {
                let redis_url = std::env::var("REDIS_URL").unwrap_or_default();
                let head = if redis_url.is_empty() {
                    GENESIS_HASH.to_string()
                } else {
                    last_hash(&redis_url).await
                };
                json!({
                    "action": "status",
                    "chain_head": head,
                    "signed": signing_key().is_some(),
                    "public_key": public_key_hex(),
                    "timestamp": chrono::Utc::now().to_rfc3339(),
                })
            }
            other => json!({
                "error": format!("unknown_action:{}", other),
                "actions": ["sweep", "record", "status"],
            }),
        };

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "UptimeSentryAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "uptime".to_string(),
            "sentry".to_string(),
            "health_monitor".to_string(),
            "status_probe".to_string(),
            "proof_of_uptime".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        8
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(UptimeSentryAgent)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, Verifier, SigningKey, VerifyingKey};

    fn sample_check() -> Value {
        json!({
            "service_name": "express",
            "status": "up",
            "latency_ms": 20,
            "http_status": 200,
            "checked_at_ms": 1730000000000i64,
            "error": null,
            "prev_hash": "genesis",
        })
    }

    #[test]
    fn canonical_signing_string_is_deterministic() {
        let a = sample_check();
        let b = sample_check();
        assert_eq!(
            canonical_signing_string(&a),
            canonical_signing_string(&b)
        );
        // El orden de inserción de claves no debe importar: el formato
        // canónico usa claves fijas en orden fijo.
        let mut reordered = serde_json::Map::new();
        for (k, v) in a.as_object().unwrap() {
            reordered.insert(k.clone(), v.clone());
        }
        let c: Value = Value::Object(reordered);
        assert_eq!(
            canonical_signing_string(&a),
            canonical_signing_string(&c)
        );
    }

    #[test]
    fn canonical_handles_missing_fields_as_null() {
        let sparse = json!({ "service_name": "x", "status": "down" });
        let s = canonical_signing_string(&sparse);
        assert!(s.contains("latency_ms=null"));
        assert!(s.contains("prev_hash=null"));
    }

    #[test]
    fn checkpoint_hash_is_stable_and_tamper_evident() {
        let c = sample_check();
        let h1 = checkpoint_hash(&c);
        let h2 = checkpoint_hash(&sample_check());
        assert_eq!(h1, h2, "mismo check → mismo hash");
        assert_eq!(h1.len(), 64, "SHA-256 hex = 64 chars");

        // Alterar cualquier campo canónico cambia el hash (tamper test).
        let mut tampered = sample_check();
        tampered["status"] = json!("down");
        assert_ne!(checkpoint_hash(&tampered), h1);

        let mut tampered2 = sample_check();
        tampered2["latency_ms"] = json!(9999);
        assert_ne!(checkpoint_hash(&tampered2), h1);
    }

    #[test]
    fn hash_chain_links_previous_checkpoint() {
        let first = sample_check();
        let h_first = checkpoint_hash(&first);

        let mut second = sample_check();
        second["prev_hash"] = json!(h_first);
        let h_second = checkpoint_hash(&second);

        // Encadenar prev_hash cambia el hash del segundo checkpoint.
        let mut unlinked = sample_check();
        assert_ne!(h_second, checkpoint_hash(&unlinked));

        // Y dos checks con distinto prev_hash tienen distinto hash.
        let mut third = sample_check();
        third["prev_hash"] = json!("otro-hash");
        assert_ne!(h_second, checkpoint_hash(&third));
    }

    #[test]
    fn ed25519_signature_roundtrip_and_tamper() {
        // Seed fija de test (NO la de producción).
        let seed = [7u8; 32];
        let signing = SigningKey::from_bytes(&seed);
        let verifying = signing.verifying_key();

        let check = sample_check();
        let hash = checkpoint_hash(&check);

        // Réplica de finalize_check: firma sobre los bytes ASCII del hash.
        let sig = signing.sign(hash.as_bytes());
        assert!(verifying.verify(hash.as_bytes(), &sig).is_ok());

        // Firma serializada como hex (formato persistido) verifica igual.
        let sig_bytes: [u8; 64] = sig.to_bytes();
        let sig_hex = hex::encode(sig_bytes);
        let sig_back = ed25519_dalek::Signature::from_bytes(
            &hex::decode(&sig_hex).unwrap().try_into().unwrap(),
        );
        assert!(verifying.verify(hash.as_bytes(), &sig_back).is_ok());

        // Tamper: hash distinto → firma inválida.
        let mut tampered = sample_check();
        tampered["status"] = json!("down");
        let bad_hash = checkpoint_hash(&tampered);
        assert!(verifying.verify(bad_hash.as_bytes(), &sig_back).is_err());
    }

    #[test]
    fn public_key_is_stable_for_fixed_seed() {
        let seed = [7u8; 32];
        let k1 = SigningKey::from_bytes(&seed).verifying_key();
        let k2 = SigningKey::from_bytes(&seed).verifying_key();
        assert_eq!(k1, k2);
        // Distinta seed → distinta clave pública.
        let k3 = SigningKey::from_bytes(&[8u8; 32]).verifying_key();
        assert_ne!(k1, k3);
    }
}
