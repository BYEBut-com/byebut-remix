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
//!
//! El Policy Engine es independiente del modo VC: `config/policy_lists.json`
//! define `mode` (`audit` registra; `strict` bloquea), listas de acción y
//! `file_scope` para los paths declarados en los payloads de ejecución.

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

#[derive(Debug, Clone, Copy, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PolicyMode {
    #[default]
    Strict,
    Audit,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct FileScope {
    #[serde(default)]
    pub allowed: Vec<String>,
    #[serde(default)]
    pub denied: Vec<String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct PolicyLists {
    #[serde(default)]
    pub mode: PolicyMode,
    #[serde(default)]
    pub deny: Vec<String>,
    #[serde(default)]
    pub ask: Vec<String>,
    #[serde(default)]
    pub allow: Vec<String>,
    #[serde(default)]
    pub file_scope: FileScope,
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

fn load_policy_lists() -> Result<PolicyLists, String> {
    static POLICY: OnceLock<Result<PolicyLists, String>> = OnceLock::new();
    POLICY
        .get_or_init(|| {
            let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .parent()
                .ok_or_else(|| "sidecar manifest has no repository parent".to_string())?
                .join("config/policy_lists.json");
            let content = std::fs::read_to_string(&path)
                .map_err(|e| format!("read {}: {e}", path.display()))?;
            serde_json::from_str(&content).map_err(|e| format!("parse {}: {e}", path.display()))
        })
        .clone()
}

fn glob_matches(pattern: &str, target: &str, path_glob: bool) -> bool {
    let normalized_pattern;
    let normalized_target;
    let (pattern, target) = if path_glob {
        normalized_pattern = pattern.to_ascii_lowercase();
        normalized_target = target.to_ascii_lowercase();
        (normalized_pattern.as_str(), normalized_target.as_str())
    } else {
        (pattern, target)
    };
    let mut regex = String::from("^");
    let chars: Vec<char> = pattern.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        match chars[i] {
            '*' if i + 1 < chars.len() && chars[i + 1] == '*' => {
                i += 1;
                if path_glob && i + 1 < chars.len() && chars[i + 1] == '/' {
                    regex.push_str("(?:.*/)?");
                    i += 1;
                } else {
                    regex.push_str(".*");
                }
            }
            '*' if path_glob => regex.push_str("[^/]*"),
            '*' => regex.push_str(".*"),
            '?' if path_glob => regex.push_str("[^/]"),
            '?' => regex.push('.'),
            c => regex.push_str(&regex::escape(&c.to_string())),
        }
        i += 1;
    }
    regex.push('$');
    regex::Regex::new(&regex)
        .map(|compiled| compiled.is_match(target))
        .unwrap_or(false)
}

fn matches_pattern(pattern: &str, action: &str, target: &str) -> bool {
    if let Some((p_action, p_target)) = pattern.split_once('(') {
        if let Some(p_target_clean) = p_target.strip_suffix(')') {
            if action == p_action {
                return glob_matches(p_target_clean, target, false);
            }
        }
    }
    false
}

fn evaluate_policy_with_lists(lists: &PolicyLists, action: &str, target: &str) -> PolicyDecision {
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

pub fn evaluate_policy(action: &str, target: &str) -> PolicyDecision {
    match load_policy_lists() {
        Ok(lists) => evaluate_policy_with_lists(&lists, action, target),
        Err(error) => {
            tracing::error!(error = %error, "policy engine configuration unavailable");
            PolicyDecision::Deny
        }
    }
}

fn normalize_relative_path(path: &str) -> Option<String> {
    let path = path
        .trim()
        .trim_matches('"')
        .trim_matches('\'')
        .replace('\\', "/");
    if path.starts_with('/') || path.starts_with("//") || path.as_bytes().get(1) == Some(&b':') {
        return None;
    }

    let mut parts = Vec::new();
    for part in path.split('/') {
        match part {
            "" | "." => {}
            ".." => return None,
            part => parts.push(part),
        }
    }
    (!parts.is_empty()).then(|| parts.join("/"))
}

/// Repo root = padre del crate del sidecar (mismo ancla que
/// `load_policy_lists` usa para `config/policy_lists.json`).
fn repo_root_slash() -> Option<String> {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(|p| p.to_string_lossy().replace('\\', "/"))
        .map(|p| p.trim_end_matches('/').to_string())
        .filter(|p| !p.is_empty())
}

/// Roots contra los que un path absoluto puede relativizarse: el repo del
/// sidecar (ancla de `policy_lists.json`) + los workspaces declarados en
/// `BYEBUT_WORKSPACE_ROOT`/`BYEBUT_WORKSPACE_ROOTS` — el mismo conjunto que
/// `WorkspaceRegistry` autoriza para escritura de agentes. Sin esto, un
/// `target_path` absoluto dentro de OTRO workspace registrado (p.ej.
/// `byebut-multiverse-blockchain-split`) caía en Deny aunque el swarm tenga
/// permiso de escritura ahí.
fn candidate_roots_slash() -> Vec<String> {
    let mut roots = Vec::new();
    if let Some(root) = repo_root_slash() {
        roots.push(root);
    }
    let mut push_env = |key: &str| {
        if let Ok(value) = std::env::var(key) {
            for entry in value.split(';') {
                let entry = entry.trim();
                // Formato `nombre=path` (BYEBUT_WORKSPACE_ROOTS) o path
                // pelado (BYEBUT_WORKSPACE_ROOT).
                let path = entry.rsplit_once('=').map(|(_, p)| p).unwrap_or(entry);
                let path = path
                    .trim()
                    .trim_matches('"')
                    .trim_matches('\'')
                    .replace('\\', "/");
                let is_absolute = path.starts_with('/')
                    || path.starts_with("//")
                    || path.as_bytes().get(1) == Some(&b':');
                if is_absolute {
                    let path = path.trim_end_matches('/').to_string();
                    if !path.is_empty() && !roots.iter().any(|r| r == &path) {
                        roots.push(path);
                    }
                }
            }
        }
    };
    push_env("BYEBUT_WORKSPACE_ROOT");
    push_env("BYEBUT_WORKSPACE_ROOTS");
    roots
}

/// Convierte un path absoluto bajo CUALQUIER root conocido a relativo al
/// root que lo contiene (`rust-*/**` style). Paths absolutos fuera de todos
/// los roots → `None` (deny). Acepta `C:\...` y `C:/...`; el match de
/// prefijo es case-insensitive porque Windows es case-insensitive.
fn relativize_absolute_path(path: &str) -> Option<String> {
    let normalized = path
        .trim()
        .trim_matches('"')
        .trim_matches('\'')
        .replace('\\', "/");
    let is_absolute = normalized.starts_with('/')
        || normalized.starts_with("//")
        || normalized.as_bytes().get(1) == Some(&b':');
    if !is_absolute {
        return None;
    }
    relativize_under_roots(&normalized, &candidate_roots_slash())
}

/// Núcleo puro del relativizado: primer root que prefija `normalized`
/// (case-insensitive, separador `/`) y del que sale un `rest` válido.
fn relativize_under_roots(normalized: &str, roots: &[String]) -> Option<String> {
    for root in roots {
        let needle = format!("{root}/");
        let Some(head) = normalized.get(..needle.len()) else {
            continue;
        };
        if !head.eq_ignore_ascii_case(&needle) {
            continue;
        }
        let rest = &normalized[needle.len()..];
        if !rest.is_empty() && !rest.split('/').any(|p| p == "..") {
            return Some(rest.to_string());
        }
    }
    None
}

fn evaluate_file_scope(scope: &FileScope, path: &str) -> PolicyDecision {
    let candidate = match normalize_relative_path(path) {
        Some(rel) => rel,
        None => match relativize_absolute_path(path) {
            Some(rel) => rel,
            None => return PolicyDecision::Deny,
        },
    };
    let candidates = if candidate.rsplit('/').next().is_some_and(|name| name.contains('.')) {
        vec![candidate.clone()]
    } else {
        vec![candidate.clone(), format!("{candidate}/__probe__.tsx")]
    };

    for candidate in &candidates {
        if scope
            .denied
            .iter()
            .any(|pattern| glob_matches(pattern, candidate, true))
        {
            return PolicyDecision::Deny;
        }
    }

    if !scope.allowed.is_empty()
        && !candidates.iter().any(|candidate| {
            scope
                .allowed
                .iter()
                .any(|pattern| glob_matches(pattern, candidate, true))
        })
    {
        return PolicyDecision::Deny;
    }
    PolicyDecision::Allow
}

fn normalized_key(key: &str) -> String {
    key.chars()
        .filter(|c| *c != '_' && *c != '-')
        .flat_map(char::to_lowercase)
        .collect()
}

fn collect_policy_inputs(
    value: &serde_json::Value,
    commands: &mut Vec<String>,
    paths: &mut Vec<String>,
) {
    match value {
        serde_json::Value::Object(object) => {
            for (key, value) in object {
                let key = normalized_key(key);
                let command_field = matches!(
                    key.as_str(),
                    "command" | "cmd" | "shellcommand" | "shell" | "commands"
                );
                let path_field = matches!(
                    key.as_str(),
                    "file"
                        | "files"
                        | "filepath"
                        | "filepaths"
                        | "filename"
                        | "path"
                        | "targetpath"
                        | "targetfile"
                        | "targetdir"
                        | "outputpath"
                        | "outputfile"
                        | "outputdir"
                        | "outputs"
                        | "filestowrite"
                        | "writefiles"
                        | "destinationpath"
                        | "destinationfile"
                        | "destination"
                        | "writepath"
                        | "writeto"
                );
                if command_field {
                    collect_string_values(value, commands);
                } else if path_field {
                    collect_string_values(value, paths);
                } else {
                    collect_policy_inputs(value, commands, paths);
                }
            }
        }
        serde_json::Value::Array(values) => {
            for value in values {
                collect_policy_inputs(value, commands, paths);
            }
        }
        _ => {}
    }
}

fn collect_string_values(value: &serde_json::Value, output: &mut Vec<String>) {
    match value {
        serde_json::Value::String(value) => output.push(value.clone()),
        serde_json::Value::Array(values) => {
            for value in values {
                collect_string_values(value, output);
            }
        }
        serde_json::Value::Object(_) => {
            let mut commands = Vec::new();
            let mut paths = Vec::new();
            collect_policy_inputs(value, &mut commands, &mut paths);
            output.extend(commands);
            output.extend(paths);
        }
        _ => {}
    }
}

fn enforce_policy(
    req: &HttpRequest,
    scope: &str,
    payload: Option<&serde_json::Value>,
) -> Result<(), HttpResponse> {
    let lists = match load_policy_lists() {
        Ok(lists) => lists,
        Err(error) => {
            tracing::error!(error = %error, "policy engine configuration unavailable");
            return Err(HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "error": "policy_engine_unavailable",
                "detail": error,
            })));
        }
    };
    enforce_policy_with_lists(req, scope, payload, &lists)
}

fn enforce_policy_with_lists(
    req: &HttpRequest,
    scope: &str,
    payload: Option<&serde_json::Value>,
    lists: &PolicyLists,
) -> Result<(), HttpResponse> {
    let mut checks = vec![("scope", scope.to_string())];
    let mut commands = Vec::new();
    let mut paths = Vec::new();
    if let Some(payload) = payload {
        collect_policy_inputs(payload, &mut commands, &mut paths);
    }
    for command in commands {
        let normalized = command.split_whitespace().collect::<Vec<_>>().join(" ");
        checks.push(("command", normalized.to_ascii_lowercase()));
    }

    let mut denied = Vec::new();
    for (action, target) in checks {
        let decision = evaluate_policy_with_lists(&lists, action, &target);
        if matches!(decision, PolicyDecision::Deny | PolicyDecision::Ask) {
            denied.push((action, target, decision));
        }
    }
    for path in paths {
        let decision = evaluate_file_scope(&lists.file_scope, &path);
        if decision == PolicyDecision::Deny {
            denied.push(("file", path, decision));
        } else {
            let decision = evaluate_policy_with_lists(&lists, "file", &path);
            if matches!(decision, PolicyDecision::Deny | PolicyDecision::Ask) {
                denied.push(("file", path, decision));
            }
        }
    }

    for (action, target, decision) in &denied {
        if lists.mode == PolicyMode::Audit {
            tracing::warn!(
                action,
                target,
                decision = decision.as_str(),
                path = %req.path(),
                "policy engine audit: request would be blocked"
            );
        } else {
            tracing::warn!(
                action,
                target,
                decision = decision.as_str(),
                path = %req.path(),
                "policy engine strict: request blocked"
            );
        }
    }
    if lists.mode == PolicyMode::Strict {
        if let Some((action, target, decision)) = denied.first() {
            return Err(HttpResponse::Forbidden().json(serde_json::json!({
                "error": if *decision == PolicyDecision::Ask {
                    "policy_approval_required"
                } else {
                    "policy_denied"
                },
                "action": action,
                "target": target,
                "decision": decision.as_str(),
            })));
        }
    }
    Ok(())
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
        .map(|v| v.split(',').any(|s| s.trim().eq_ignore_ascii_case(scope)))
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
    // Firma HMAC por request (anti-TOFU): el guard de :8080 la verifica.
    req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", "/api/vc/verify");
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
    check_agent_scope_with_payload::<serde_json::Value>(req, scope, None).await
}

pub async fn check_agent_scope_with_payload<T: serde::Serialize>(
    req: &HttpRequest,
    scope: &str,
    payload: Option<&T>,
) -> Result<Option<AgentIdentity>, HttpResponse> {
    let payload = match payload {
        Some(payload) => Some(serde_json::to_value(payload).map_err(|error| {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "policy_payload_serialization_failed",
                "detail": error.to_string(),
            }))
        })?),
        None => None,
    };
    enforce_policy(req, scope, payload.as_ref())?;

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

    Ok(Some(identity))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn glob_matcher_supports_nested_and_root_files() {
        assert!(glob_matches("src/**/*.ts", "src/index.ts", true));
        assert!(glob_matches(
            "src/**/*.ts",
            "src/components/button.ts",
            true
        ));
        assert!(!glob_matches("src/*.ts", "src/components/button.ts", true));
    }

    #[test]
    fn policy_patterns_match_actions_and_globs() {
        let lists = PolicyLists {
            deny: vec!["command(*rm -rf*)".to_string()],
            allow: vec!["scope(subagents:execute)".to_string()],
            ..PolicyLists::default()
        };

        assert_eq!(
            evaluate_policy_with_lists(&lists, "command", "sh -c rm -rf /"),
            PolicyDecision::Deny
        );
        assert_eq!(
            evaluate_policy_with_lists(&lists, "scope", "subagents:execute"),
            PolicyDecision::Allow
        );
    }

    #[test]
    fn file_scope_rejects_unlisted_and_traversal_paths() {
        let scope = FileScope {
            allowed: vec!["src/**/*.ts".to_string(), "docs/**/*.md".to_string()],
            denied: vec!["**/.env*".to_string()],
        };

        assert_eq!(
            evaluate_file_scope(&scope, "src/components/button.ts"),
            PolicyDecision::Allow
        );
        assert_eq!(
            evaluate_file_scope(&scope, "src/../../.env"),
            PolicyDecision::Deny
        );
        assert_eq!(
            evaluate_file_scope(&scope, "config/secrets.json"),
            PolicyDecision::Deny
        );
    }

    #[test]
    fn request_payload_exposes_commands_and_write_paths() {
        let payload = serde_json::json!({
            "parameters": {
                "shell_command": "rm -rf ./tmp",
                "output_path": "outside/result.txt"
            }
        });
        let mut commands = Vec::new();
        let mut paths = Vec::new();
        collect_policy_inputs(&payload, &mut commands, &mut paths);

        assert_eq!(commands, vec!["rm -rf ./tmp"]);
        assert_eq!(paths, vec!["outside/result.txt"]);
    }

    #[test]
    fn strict_policy_blocks_while_audit_policy_only_logs() {
        let req = actix_web::test::TestRequest::default().to_http_request();
        let payload = serde_json::json!({"command": "rm -rf /"});
        let lists = PolicyLists {
            mode: PolicyMode::Strict,
            deny: vec!["command(*rm -rf*)".to_string()],
            ..PolicyLists::default()
        };
        let response =
            enforce_policy_with_lists(&req, "subagents:execute", Some(&payload), &lists)
                .expect_err("strict mode must block a denied command");
        assert_eq!(response.status(), actix_web::http::StatusCode::FORBIDDEN);

        let audit_lists = PolicyLists {
            mode: PolicyMode::Audit,
            ..lists
        };
        assert!(enforce_policy_with_lists(
            &req,
            "subagents:execute",
            Some(&payload),
            &audit_lists
        )
        .is_ok());
    }

    #[test]
    fn strict_policy_blocks_file_paths_outside_the_allowlist() {
        let req = actix_web::test::TestRequest::default().to_http_request();
        let payload = serde_json::json!({"output_path": "reports/result.json"});
        let lists = PolicyLists {
            mode: PolicyMode::Strict,
            file_scope: FileScope {
                allowed: vec!["src/**/*.ts".to_string()],
                denied: Vec::new(),
            },
            ..PolicyLists::default()
        };
        let response =
            enforce_policy_with_lists(&req, "subagents:execute", Some(&payload), &lists)
                .expect_err("strict mode must block a path outside file_scope");
        assert_eq!(response.status(), actix_web::http::StatusCode::FORBIDDEN);
    }

    #[test]
    fn configured_policy_enforces_commands_and_file_scope() {
        let lists = load_policy_lists().expect("policy config should load from the repo root");
        assert_eq!(lists.mode, PolicyMode::Strict);
        let req = actix_web::test::TestRequest::default().to_http_request();

        let command = serde_json::json!({"parameters": {"command": "rm -rf /tmp/data"}});
        let response = enforce_policy(&req, "subagents:execute", Some(&command))
            .expect_err("configured policy must block destructive commands");
        assert_eq!(response.status(), actix_web::http::StatusCode::FORBIDDEN);

        // reports/** está en la allowlist — NO debe bloquearse.
        let allowed_path =
            serde_json::json!({"parameters": {"output_path": "reports/result.json"}});
        assert!(
            enforce_policy(&req, "subagents:execute", Some(&allowed_path)).is_ok(),
            "reports/** está en la allowlist del file_scope"
        );

        // .env y paths fuera del allowlist — DEBEN bloquearse.
        let env_path = serde_json::json!({"parameters": {"output_path": ".env"}});
        let response = enforce_policy(&req, "subagents:execute", Some(&env_path))
            .expect_err(".env debe estar bloqueado por el file_scope");
        assert_eq!(response.status(), actix_web::http::StatusCode::FORBIDDEN);

        let outside = serde_json::json!({"parameters": {"output_path": "notes.txt"}});
        let response = enforce_policy(&req, "subagents:execute", Some(&outside))
            .expect_err("paths fuera del allowlist deben bloquearse");
        assert_eq!(response.status(), actix_web::http::StatusCode::FORBIDDEN);
    }

    #[test]
    fn file_scope_accepts_absolute_paths_inside_repo_root() {
        let lists = load_policy_lists().expect("policy config should load from the repo root");
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("manifest has repo parent")
            .to_string_lossy()
            .replace('\\', "/");
        // Path absoluto Windows-style dentro del repo → debe relativizarse
        // y matchear la allowlist (`rust-*/**`), no caer en deny por absoluto.
        let inside = format!("{}\\rust-shared-modules", root);
        assert_eq!(
            evaluate_file_scope(&lists.file_scope, &inside),
            PolicyDecision::Allow,
            "absoluto dentro del repo debe permitir: {inside}"
        );
        // Path absoluto FUERA del repo → deny.
        let outside = if cfg!(windows) {
            "C:\\Windows\\System32\\drivers\\etc\\hosts".to_string()
        } else {
            "/etc/passwd".to_string()
        };
        assert_eq!(
            evaluate_file_scope(&lists.file_scope, &outside),
            PolicyDecision::Deny,
            "absoluto fuera del repo debe bloquear: {outside}"
        );
    }

    #[test]
    fn relativize_under_roots_accepts_secondary_workspace_roots() {
        // Regresión 2026-12-20: improvement-auto-apply escanea OTROS
        // workspaces registrados (p.ej. byebut-multiverse-blockchain-split)
        // y el policy engine solo conocía el root del sidecar →
        // policy_denied sobre target_path absolutos válidos.
        let roots = vec![
            "C:/Users/byebu/Desktop/ByeBut Remix".to_string(),
            "C:/Users/byebu/Desktop/byebut-multiverse-blockchain-split".to_string(),
        ];
        // Windows-style con backslashes ya normalizado a `/` por el caller.
        let inside_secondary =
            "C:/Users/byebu/Desktop/byebut-multiverse-blockchain-split/rust-shared-modules/src/lib.rs";
        assert_eq!(
            relativize_under_roots(inside_secondary, &roots),
            Some("rust-shared-modules/src/lib.rs".to_string()),
            "path dentro de un workspace registrado debe relativizarse a ESE root"
        );
        // Case-insensitive (Windows).
        let upper =
            "c:/users/byebu/desktop/byebut-multiverse-blockchain-split/rust-sidecar/src/main.rs";
        assert_eq!(
            relativize_under_roots(upper, &roots),
            Some("rust-sidecar/src/main.rs".to_string())
        );
        // `..` sigue rechazado aunque el path empiece bajo un root.
        let traversal =
            "C:/Users/byebu/Desktop/byebut-multiverse-blockchain-split/../secrets/token.json";
        assert_eq!(relativize_under_roots(traversal, &roots), None);
        // Fuera de TODOS los roots → None (deny).
        let outside = "C:/Users/byebu/Desktop/otro-proyecto/src/lib.rs";
        assert_eq!(relativize_under_roots(outside, &roots), None);
        // Prefijo que NO es segmento completo no matchea
        // (`ByeBut Remix-evil` no es `ByeBut Remix`).
        let prefix_attack =
            "C:/Users/byebu/Desktop/ByeBut Remix-evil/rust-sidecar/src/main.rs";
        assert_eq!(relativize_under_roots(prefix_attack, &roots), None);
    }

    #[test]
    fn configured_file_scope_covers_workspace_crates_and_protects_invariants() {
        let lists = load_policy_lists().expect("policy config should load from the repo root");

        // Fuentes de TODOS los crates rust-* del workspace — escribibles
        // por el swarm (eran bloqueados ad hoc antes de la allowlist
        // sistemática 2026-12-08).
        for path in [
            "rust-sidecar-core/src/modules/esg_unified_platform.rs",
            "rust-prediction-sidecar/src/api/domain_predictors.rs",
            "rust-shared-modules/property_tests_wave2.rs",
            "rust-llm-sidecar/src/main.rs",
            "rust-game-dev-sidecar/src/lib.rs",
            "rust-prediction-sidecar/src/api", // target tipo directorio
            "rust-sidecar",                  // raíz del crate (target tipo dir)
            "rust-sidecar/src/modules",       // subdirectorio anidado
            "landing-next/src/app/dashboard", // target read-only de GapAnalyzer
            "landing-next",                   // raíz usada por runners UnitTestAgent
            // Migraciones de schema: automatizadas y verificadas — Allow
            // explícito en file_scope (decisión 2026-12-24: la automatización
            // gana sobre aprobación humana para supabase/migrations/**).
            "supabase/migrations/20261204_ad_network_tables.sql",
        ] {
            assert_eq!(
                evaluate_file_scope(&lists.file_scope, path),
                PolicyDecision::Allow,
                "debió permitir: {path}"
            );
        }

        // Invariantes que NO se abren: .env, secrets y el propio archivo de
        // política (el guard no se auto-modifica). Las migraciones de schema
        // NO están acá: están Allow por decisión de automatización.
        for path in [
            ".env",
            "server/.env.local",
            "secrets/token.json",
            "config/secrets/server.pem",       // material de clave (denied globs 2026-12-24)
            ".ssh/id_ed25519",                 // llave privada SSH
            "deploy/credentials-prod.json",    // credenciales de servicio
            "config/policy_lists.json",
            "landing-next/next.config.mjs",
        ] {
            assert_eq!(
                evaluate_file_scope(&lists.file_scope, path),
                PolicyDecision::Deny,
                "debió bloquear: {path}"
            );
        }
    }
}
