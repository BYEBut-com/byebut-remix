//! Agent VC gate — autenticación de agentes internos por Verifiable
//! Credential (W3C VC, firma Ed25519 del issuer `did:web:byebut.com`).
//!
//! Dogfooding de la identidad soberana: los sidecars verifican que quien
//! llama a un endpoint sensible porta una AgentCredential emitida por
//! `rust-sidecar` (:8080 `/api/vc/agents/issue`) con los scopes pedidos.
//!
//! Header: `x-agent-vc` = VC JSON completo en base64url (sin padding).
//!
//! Modos (`BYEBUT_AGENT_VC_MODE`):
//! - `off`     — no se exige nada (default de facto hoy).
//! - `audit`   — VC presente se verifica siempre (inválida → 401); VC
//!               ausente se loguea como "would-deny" y se deja pasar.
//!               Permite medir callers reales antes de endurecer.
//! - `enforce` — VC ausente o inválida → 401/403.
//!
//! Kill-switch por scope: `BYEBUT_AGENT_VC_OFF=<scope>` desactiva un
//! scope puntual sin tocar el modo global.

use actix_web::{HttpRequest, HttpResponse};
use base64::Engine;
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

#[derive(Debug, Clone)]
pub struct AgentIdentity {
    pub vc_id: String,
    pub did: String,
    pub name: String,
    pub scopes: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum VcMode {
    Off,
    Audit,
    Enforce,
}

// ─── Policy Engine action(target) ─────────────────────────────────────

#[derive(Debug, Clone, Deserialize, Default)]
pub struct PolicyLists {
    #[serde(default)]
    pub deny: Vec<String>,
    #[serde(default)]
    pub ask: Vec<String>,
    #[serde(default)]
    pub allow: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PolicyDecision {
    Deny,
    Ask,
    Allow,
}

impl PolicyDecision {
    pub fn as_str(&self) -> &'static str {
        match self {
            PolicyDecision::Deny => "deny",
            PolicyDecision::Ask => "ask",
            PolicyDecision::Allow => "allow",
        }
    }
}

fn load_policy_lists() -> PolicyLists {
    static POLICY: OnceLock<PolicyLists> = OnceLock::new();
    POLICY.get_or_init(|| {
        let path = std::path::Path::new("config/policy_lists.json");
        if let Ok(content) = std::fs::read_to_string(path) {
            serde_json::from_str(&content).unwrap_or_default()
        } else {
            PolicyLists::default()
        }
    }).clone()
}

fn matches_pattern(pattern: &str, action: &str, target: &str) -> bool {
    // Simplificación: wildcard matching simple (sin regex completo)
    // Patrón: "command(npm test)" matchea action="command", target contiene "npm test"
    if let Some((p_action, p_target)) = pattern.split_once('(') {
        if let Some(p_target_clean) = p_target.strip_suffix(')') {
            if action == p_action {
                // Wildcard matching simple
                let parts: Vec<&str> = p_target_clean.split('*').collect();
                if parts.len() == 1 {
                    return target.contains(p_target_clean);
                }
                let mut pos = 0;
                for (i, part) in parts.iter().enumerate() {
                    if i == 0 {
                        if !target.starts_with(part) { return false; }
                        pos = part.len();
                    } else if i == parts.len() - 1 {
                        return target.ends_with(part);
                    } else {
                        if let Some(idx) = target[pos..].find(part) {
                            pos += idx + part.len();
                        } else {
                            return false;
                        }
                    }
                }
                return true;
            }
        }
    }
    false
}

pub fn evaluate_policy(action: &str, target: &str) -> PolicyDecision {
    let lists = load_policy_lists();

    // Precedencia: Deny > Ask > Allow
    for pattern in &lists.deny {
        if matches_pattern(pattern, action, target) {
            return PolicyDecision::Deny;
        }
    }

    for pattern in &lists.ask {
        if matches_pattern(pattern, action, target) {
            return PolicyDecision::Ask;
        }
    }

    for pattern in &lists.allow {
        if matches_pattern(pattern, action, target) {
            return PolicyDecision::Allow;
        }
    }

    // Default: Allow si no hay match en ninguna lista
    PolicyDecision::Allow
}

fn mode() -> VcMode {
    match std::env::var("BYEBUT_AGENT_VC_MODE")
        .unwrap_or_default()
        .trim()
        .to_ascii_lowercase()
        .as_str()
    {
        "off" => VcMode::Off,
        "enforce" => VcMode::Enforce,
        // Default audit: verifica VCs presentes y loguea ausentes —
        // permite desplegar sin romper callers que aún no portan VC.
        _ => VcMode::Audit,
    }
}

fn scope_disabled(scope: &str) -> bool {
    std::env::var("BYEBUT_AGENT_VC_OFF")
        .map(|v| {
            v.split(',')
                .any(|s| s.trim().eq_ignore_ascii_case(scope))
        })
        .unwrap_or(false)
}

/// URL base del issuer VC (:8080 rust-sidecar). `BYEBUT_VC_ISSUER_URL`
/// permite apuntar a otro emisor en tests.
fn issuer_url() -> String {
    std::env::var("BYEBUT_VC_ISSUER_URL")
        .ok()
        .filter(|u| !u.trim().is_empty())
        .unwrap_or_else(|| "http://127.0.0.1:8080".to_string())
        .trim_end_matches('/')
        .to_string()
}

/// Cache de verificaciones: vc_id → (identity, instant). TTL 120s —
/// evita un POST a :8080 por cada request autenticado. La revocación
/// tarda hasta TTL en propagarse (aceptable para piloto interno).
fn verify_cache() -> &'static Mutex<HashMap<String, (AgentIdentity, Instant)>> {
    static CACHE: OnceLock<Mutex<HashMap<String, (AgentIdentity, Instant)>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

const VERIFY_CACHE_TTL: Duration = Duration::from_secs(120);

/// Extrae el VC de los headers. Acepta `x-agent-vc` en base64url
/// (estándar) o JSON crudo (debug local).
fn extract_vc(req: &HttpRequest) -> Option<serde_json::Value> {
    let raw = req
        .headers()
        .get("x-agent-vc")
        .and_then(|v| v.to_str().ok())?
        .trim()
        .to_string();
    if raw.is_empty() {
        return None;
    }
    // JSON crudo primero (más simple de debuggear).
    if let Ok(v) = serde_json::from_str::<serde_json::Value>(&raw) {
        return Some(v);
    }
    let bytes = base64::engine::general_purpose::URL_SAFE_NO_PAD
        .decode(raw.trim_end_matches('='))
        .or_else(|_| base64::engine::general_purpose::URL_SAFE.decode(&raw))
        .ok()?;
    serde_json::from_slice(&bytes).ok()
}

#[derive(Deserialize)]
struct VerifyResponse {
    is_valid: bool,
}

/// Verifica la firma/expiración/revocación delegando en el issuer
/// (:8080 `/api/vc/verify`) y extrae identidad + scopes del
/// credentialSubject. NO confía en claims sin firma: el engine remoto
/// valida el JWS Ed25519 antes de responder is_valid.
async fn verify_with_issuer(vc: &serde_json::Value) -> Result<AgentIdentity, String> {
    let vc_id = vc
        .get("id")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();
    if !vc_id.is_empty() {
        if let Ok(cache) = verify_cache().lock() {
            if let Some((id, at)) = cache.get(&vc_id) {
                if at.elapsed() < VERIFY_CACHE_TTL {
                    return Ok(id.clone());
                }
            }
        }
    }

    let url = format!("{}/api/vc/verify", issuer_url());
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(5))
        .build()
        .map_err(|e| format!("vc client: {e}"))?;
    let mut req = client
        .post(&url)
        .json(&serde_json::json!({ "verifiable_credential": vc }));
    // :8080 exige x-sidecar-key global cuando SIDECAR_API_KEY está seteada.
    if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
        if !key.trim().is_empty() {
            req = req.header("x-sidecar-key", key.trim());
        }
    }
    let resp = req
        .send()
        .await
        .map_err(|e| format!("vc issuer unreachable: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("vc issuer http {}", resp.status()));
    }
    let body: VerifyResponse = resp
        .json()
        .await
        .map_err(|e| format!("vc verify parse: {e}"))?;
    if !body.is_valid {
        return Err("credential invalid (signature/expiry/revoked)".to_string());
    }

    // La API serializa el VC en snake_case (credential_subject);
    // el JWS interno usa camelCase W3C — el engine ya validó la firma.
    let subject = vc
        .get("credential_subject")
        .or_else(|| vc.get("credentialSubject"))
        .ok_or_else(|| "vc missing credentialSubject".to_string())?;
    let did = subject
        .get("id")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();
    // Solo DIDs de agentes: did:web:{domain}:agents:{name}
    let is_agent_did = did.starts_with("did:web:") && did.contains(":agents:");
    if !is_agent_did {
        return Err(format!("subject DID is not an agent DID: {did}"));
    }
    let name = subject
        .get("agent_name")
        .and_then(|v| v.as_str())
        .map(str::to_string)
        .unwrap_or_else(|| did.rsplit(':').next().unwrap_or("").to_string());
    // Claims del agente viajan flattened en credential_subject
    // (serde flatten del engine): agent_name + allowed_scopes.
    let scopes = subject
        .get("allowed_scopes")
        .or_else(|| subject.get("allowedScopes"))
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_str().map(str::to_string))
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    let identity = AgentIdentity {
        vc_id,
        did,
        name,
        scopes,
    };
    if !identity.vc_id.is_empty() {
        if let Ok(mut cache) = verify_cache().lock() {
            if cache.len() > 512 {
                cache.clear();
            }
            cache.insert(identity.vc_id.clone(), (identity.clone(), Instant::now()));
        }
    }
    Ok(identity)
}

/// Gate de autorización por AgentCredential.
///
/// Devuelve:
/// - `Ok(Some(identity))` — VC válida con el scope requerido.
/// - `Ok(None)` — modo off, o audit sin VC (log warn "would-deny").
/// - `Err(HttpResponse)` — 401/403 según el caso.
pub async fn check_agent_scope(
    req: &HttpRequest,
    scope: &str,
) -> Result<Option<AgentIdentity>, HttpResponse> {
    if mode() == VcMode::Off || scope_disabled(scope) {
        return Ok(None);
    }

    let Some(vc) = extract_vc(req) else {
        return match mode() {
            VcMode::Audit => {
                tracing::warn!(
                    scope,
                    path = %req.path(),
                    "agent-vc audit: request without x-agent-vc (would-deny in enforce)"
                );
                Ok(None)
            }
            VcMode::Enforce => Err(HttpResponse::Unauthorized().json(serde_json::json!({
                "error": "agent_vc_required",
                "scope": scope,
                "hint": "issue one via POST :8080/api/vc/agents/issue and send it base64url in x-agent-vc"
            }))),
            VcMode::Off => Ok(None),
        };
    };

    let identity = match verify_with_issuer(&vc).await {
        Ok(id) => id,
        Err(e) => {
            // Issuer caído: en audit se deja pasar con warn; en enforce 503.
            if mode() == VcMode::Audit {
                tracing::warn!(scope, error = %e, "agent-vc audit: verify failed (allowed)");
                return Ok(None);
            }
            return Err(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "error": "agent_vc_unavailable",
                "detail": e
            })));
        }
    };

    if !identity.scopes.iter().any(|s| s == scope) {
        return Err(HttpResponse::Forbidden().json(serde_json::json!({
            "error": "agent_scope_missing",
            "agent": identity.name,
            "required_scope": scope,
            "granted_scopes": identity.scopes,
        })));
    }

    // Policy engine: evaluar action(target) contra Deny/Ask/Allow lists
    // MVP: solo audit/logging, no bloquea (enforce se implementa después)
    let action = format!("scope({})", scope);
    let target = req.path().to_string();
    let decision = evaluate_policy(&action, &target);
    if decision == PolicyDecision::Deny {
        tracing::warn!(
            scope = scope,
            path = %req.path(),
            agent = %identity.name,
            "policy engine: DENY (audit mode - not blocking)"
        );
    }

    Ok(Some(identity))
}
