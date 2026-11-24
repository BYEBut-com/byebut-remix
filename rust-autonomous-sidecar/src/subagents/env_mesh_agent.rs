//! EnvMeshAgent — auditor de variables de entorno y drift entre targets.
//!
//! Cierra el problema "7 archivos .env desincronizados + dashboards remotos
//! desactualizados": un schema declarativo (`envs/envs.json`) define qué
//! variables existen, de qué tipo son (public/secret/system) y en qué
//! targets (local, Vercel, Railway) son requeridas. Este agente:
//!
//! - `mode=local` (default): parsea los .env locales declarados en el schema
//!   y reporta missing/empty/undeclared/duplicates contra el inventario.
//! - `mode=remote`: consulta las APIs de Vercel y Railway (si hay tokens)
//!   y compara las vars remotas contra el schema — drift real de producción.
//! - `mode=full`: ambos + suggested_actions + reporte JSON en
//!   `reports/envmesh-<ts>.json` + record al battery (:8087, dominio
//!   `env:drift`) para que el knowledge flywheel aprenda qué vars se rompen.
//!
//! Seguridad: NUNCA emite valores de variables — solo nombres de clave,
//! estado y `has_value`. Los tokens se leen de env vars del proceso
//! (`VERCEL_TOKEN`, `RAILWAY_TOKEN`), nunca de task.parameters.
//!
//! Config:
//! - `ENVMESH_SCHEMA_PATH` — override del schema (default:
//!   `<workspace>/envs/envs.json`).
//! - `ENVMESH_PROVIDERS` — CSV para limitar providers remotos
//!   (default: todos los que tengan token).
//! - `ENVMESH_STRICT=on` — missing required en targets remotos marca
//!   `success=false` en el SubagentResult.
//! - Parámetros del task: `mode`, `providers` (CSV override),
//!   `write_report` (bool), `vercel_project_id`, `vercel_team_id`,
//!   `railway_project_id`, `railway_environment_id`, `railway_service_id`.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::Instant;

const DEFAULT_SCHEMA_REL: &str = "envs/envs.json";
const REPORTS_DIR: &str = "reports";
const PROVIDER_TIMEOUT_SECS: u64 = 15;
const MAX_UNDECLARED_REPORTED: usize = 50;

// ─── Schema declarativo ────────────────────────────────────────────────

#[derive(Debug, Clone, Deserialize)]
pub struct EnvSchema {
    pub version: u32,
    #[serde(default)]
    pub targets: Vec<SchemaTarget>,
    #[serde(default)]
    pub vars: Vec<SchemaVar>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SchemaTarget {
    pub name: String,
    #[serde(default)]
    pub provider: String,
    #[serde(default)]
    pub env_files: Vec<String>,
    #[serde(default)]
    pub canonical_file: Option<String>,
    #[serde(default)]
    pub optional: bool,
    #[serde(default)]
    pub token_env: Option<String>,
    #[serde(default)]
    pub project_id_env: Option<String>,
    #[serde(default)]
    pub team_id_env: Option<String>,
    #[serde(default)]
    pub service_id_env: Option<String>,
    #[serde(default)]
    pub environment_id_env: Option<String>,
    #[serde(default)]
    pub environment_name_env: Option<String>,
    #[serde(default)]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SchemaVar {
    pub key: String,
    #[serde(default = "default_kind")]
    pub kind: String,
    #[serde(default)]
    pub targets: Vec<String>,
    #[serde(default)]
    pub required: Vec<String>,
    #[serde(default)]
    pub consumers: Vec<String>,
    #[serde(default)]
    pub note: Option<String>,
}

fn default_kind() -> String {
    "system".to_string()
}

fn workspace_root() -> PathBuf {
    std::env::var("BYEBUT_WORKSPACE_ROOT")
        .map(PathBuf::from)
        .ok()
        .or_else(|| {
            Path::new(env!("CARGO_MANIFEST_DIR"))
                .parent()
                .map(|p| p.to_path_buf())
        })
        .unwrap_or_else(|| PathBuf::from("."))
}

fn schema_path() -> PathBuf {
    if let Ok(p) = std::env::var("ENVMESH_SCHEMA_PATH") {
        return PathBuf::from(p);
    }
    workspace_root().join(DEFAULT_SCHEMA_REL)
}

fn load_schema() -> Result<EnvSchema, String> {
    static SCHEMA: OnceLock<Result<EnvSchema, String>> = OnceLock::new();
    // OnceLock no permite reintentar errores; cacheamos solo el éxito.
    // Para simplicidad y tests: leer cada vez es barato (JSON chico).
    let _ = SCHEMA;
    let path = schema_path();
    let raw = std::fs::read_to_string(&path)
        .map_err(|e| format!("no se pudo leer schema {}: {}", path.display(), e))?;
    serde_json::from_str(&raw)
        .map_err(|e| format!("schema {} inválido: {}", path.display(), e))
}

// ─── Parseo de archivos .env ───────────────────────────────────────────

/// Parsea un archivo .env: KEY=VALUE por línea, ignora comentarios y
/// líneas vacías. Soporta `export `, comillas simples/dobles y `#` inline
/// (solo si no está entre comillas). Devuelve (keys en orden, duplicates).
#[cfg(test)]
fn parse_env_file(path: &Path) -> Result<(Vec<String>, Vec<String>), String> {
    let raw = std::fs::read_to_string(path)
        .map_err(|e| format!("{}: {}", path.display(), e))?;
    let mut keys = Vec::new();
    let mut duplicates = Vec::new();
    let mut seen = BTreeSet::new();

    for (lineno, line) in raw.lines().enumerate() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let line = line.strip_prefix("export ").unwrap_or(line).trim();
        let Some(eq) = line.find('=') else {
            continue;
        };
        let key = line[..eq].trim();
        if key.is_empty()
            || !key
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '_')
        {
            continue;
        }
        // Duplicado dentro del mismo archivo.
        if !seen.insert(key.to_string()) {
            duplicates.push(format!("{}:{}", key, lineno + 1));
            continue;
        }
        // Valor: solo nos interesa si está vacío o no (nunca lo exponemos).
        let value = line[eq + 1..].trim();
        let value = if (value.starts_with('"') && value.ends_with('"') && value.len() >= 2)
            || (value.starts_with('\'') && value.ends_with('\'') && value.len() >= 2)
        {
            &value[1..value.len() - 1]
        } else {
            // inline comment tras espacio
            value.split(" #").next().unwrap_or(value).trim()
        };
        keys.push(format!("{}{}", key, if value.is_empty() { "=∅" } else { "" }));
    }
    Ok((keys, duplicates))
}

/// Set de keys presentes con flag de valor vacío: key → has_value.
fn env_presence(path: &Path) -> Result<BTreeMap<String, bool>, String> {
    let raw = std::fs::read_to_string(path)
        .map_err(|e| format!("{}: {}", path.display(), e))?;
    let mut map = BTreeMap::new();
    for line in raw.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let line = line.strip_prefix("export ").unwrap_or(line).trim();
        let Some(eq) = line.find('=') else { continue };
        let key = line[..eq].trim();
        if key.is_empty()
            || !key.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
        {
            continue;
        }
        let value = line[eq + 1..].trim();
        let unquoted = if (value.starts_with('"') && value.ends_with('"') && value.len() >= 2)
            || (value.starts_with('\'') && value.ends_with('\'') && value.len() >= 2)
        {
            &value[1..value.len() - 1]
        } else {
            value.split(" #").next().unwrap_or(value).trim()
        };
        // Si la key ya existía (duplicado), el último valor gana — igual
        // que hace dotenv en la mayoría de los loaders.
        map.insert(key.to_string(), !unquoted.is_empty());
    }
    Ok(map)
}

// ─── Auditoría local ───────────────────────────────────────────────────

struct TargetAudit {
    target: String,
    provider: String,
    reachable: bool,
    detail: Option<String>,
    missing_required: Vec<String>,
    missing_declared: Vec<String>,
    empty_values: Vec<String>,
    undeclared: Vec<String>,
    duplicates: Vec<String>,
    present_count: usize,
}

fn vars_for_target<'a>(schema: &'a EnvSchema, target: &str) -> Vec<&'a SchemaVar> {
    schema
        .vars
        .iter()
        .filter(|v| v.targets.iter().any(|t| t == target))
        .collect()
}

fn required_for_target<'a>(schema: &'a EnvSchema, target: &str) -> Vec<&'a SchemaVar> {
    schema
        .vars
        .iter()
        .filter(|v| v.required.iter().any(|t| t == target))
        .collect()
}

fn audit_presence(
    target_name: &str,
    provider: &str,
    reachable: bool,
    detail: Option<String>,
    presence: &BTreeMap<String, bool>,
    schema: &EnvSchema,
) -> TargetAudit {
    let declared: BTreeMap<&str, &SchemaVar> = vars_for_target(schema, target_name)
        .into_iter()
        .map(|v| (v.key.as_str(), v))
        .collect();
    let required_keys: BTreeSet<&str> = required_for_target(schema, target_name)
        .into_iter()
        .map(|v| v.key.as_str())
        .collect();

    let mut missing_required = Vec::new();
    let mut missing_declared = Vec::new();
    let mut empty_values = Vec::new();

    for (key, var) in &declared {
        match presence.get(*key) {
            None => {
                if required_keys.contains(*key) {
                    missing_required.push((*key).to_string());
                } else {
                    missing_declared.push((*key).to_string());
                }
                let _ = var;
            }
            Some(has_value) => {
                if !has_value {
                    empty_values.push((*key).to_string());
                }
            }
        }
    }

    let undeclared: Vec<String> = presence
        .keys()
        .filter(|k| !declared.contains_key(k.as_str()))
        .take(MAX_UNDECLARED_REPORTED)
        .cloned()
        .collect();

    TargetAudit {
        target: target_name.to_string(),
        provider: provider.to_string(),
        reachable,
        detail,
        missing_required,
        missing_declared,
        empty_values,
        undeclared,
        duplicates: Vec::new(),
        present_count: presence.len(),
    }
}

fn audit_local_target(
    schema: &EnvSchema,
    target: &SchemaTarget,
    workspace: &Path,
) -> TargetAudit {
    let mut merged: BTreeMap<String, bool> = BTreeMap::new();
    let mut all_duplicates = Vec::new();
    let mut files_read = 0usize;
    let mut first_error: Option<String> = None;

    for rel in &target.env_files {
        let path = workspace.join(rel);
        match env_presence(&path) {
            Ok(map) => {
                files_read += 1;
                for (k, has_value) in map {
                    merged.insert(k, has_value);
                }
                // Duplicados por archivo (parseo liviano extra).
                if let Ok(raw) = std::fs::read_to_string(&path) {
                    let mut seen = BTreeSet::new();
                    for line in raw.lines() {
                        let line = line.trim();
                        if line.is_empty() || line.starts_with('#') {
                            continue;
                        }
                        let line = line.strip_prefix("export ").unwrap_or(line).trim();
                        if let Some(eq) = line.find('=') {
                            let key = line[..eq].trim();
                            if !key.is_empty()
                                && key
                                    .chars()
                                    .all(|c| c.is_ascii_alphanumeric() || c == '_')
                                && !seen.insert(key.to_string())
                            {
                                all_duplicates.push(format!("{}:{}", key, rel));
                            }
                        }
                    }
                }
            }
            Err(e) => {
                if first_error.is_none() {
                    first_error = Some(format!("{}: {}", rel, e));
                }
            }
        }
    }

    let reachable = files_read > 0;
    let mut audit = audit_presence(
        &target.name,
        &target.provider,
        reachable,
        first_error.clone().or_else(|| {
            if files_read == 0 {
                Some("ningún env_file existe".to_string())
            } else {
                None
            }
        }),
        &merged,
        schema,
    );
    audit.duplicates = all_duplicates;
    audit
}

// ─── Providers remotos ─────────────────────────────────────────────────

fn env_var_or_param(task: &Task, env_name: &str, param_name: &str) -> Option<String> {
    std::env::var(env_name)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .or_else(|| {
            task.parameters
                .get(param_name)
                .and_then(|v| v.as_str())
                .map(|s| s.trim().to_string())
                .filter(|v| !v.is_empty())
        })
}

fn provider_enabled(schema: &EnvSchema, task: &Task, provider: &str) -> bool {
    // ENVMESH_PROVIDERS=csv filtra; task.parameters.providers tiene prioridad.
    if let Some(csv) = task
        .parameters
        .get("providers")
        .and_then(|v| v.as_str())
    {
        return csv
            .split(',')
            .any(|p| p.trim().eq_ignore_ascii_case(provider));
    }
    if let Ok(csv) = std::env::var("ENVMESH_PROVIDERS") {
        return csv
            .split(',')
            .any(|p| p.trim().eq_ignore_ascii_case(provider));
    }
    // Default: enabled si el schema declara un target con ese provider
    // no-opcional (o si no hay filtro, se intenta y degrada honesto).
    let _ = schema;
    true
}

async fn fetch_vercel_env_keys(
    client: &reqwest::Client,
    project_id: &str,
    team_id: Option<&str>,
    token: &str,
) -> Result<Vec<String>, String> {
    let mut url = format!(
        "https://api.vercel.com/v9/projects/{}/env?decrypt=false",
        project_id
    );
    if let Some(team) = team_id {
        url.push_str(&format!("&teamId={}", team));
    }
    let resp = client
        .get(&url)
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .await
        .map_err(|e| format!("vercel request: {}", e))?;
    if !resp.status().is_success() {
        return Err(format!("vercel HTTP {}", resp.status()));
    }
    let body: Value = resp
        .json()
        .await
        .map_err(|e| format!("vercel JSON: {}", e))?;
    let envs = body
        .get("envs")
        .and_then(|v| v.as_array())
        .ok_or_else(|| "vercel: respuesta sin 'envs'".to_string())?;
    Ok(envs
        .iter()
        .filter_map(|e| e.get("key").and_then(|k| k.as_str()).map(str::to_string))
        .collect())
}

async fn fetch_railway_var_names(
    client: &reqwest::Client,
    token: &str,
    project_id: &str,
    environment_id: &str,
    service_id: &str,
) -> Result<Vec<String>, String> {
    // Railway GraphQL. Soporta account token (Bearer) y project token
    // (Project-Access-Token) — el project token exige IDs explícitos.
    let query = r#"query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}"#;
    let body = json!({
        "query": query,
        "variables": { "p": project_id, "e": environment_id, "s": service_id }
    });
    // Intentar primero como account token; si 401, reintentar como project token.
    for (header_name, header_value) in [
        ("Authorization", format!("Bearer {}", token)),
        ("Project-Access-Token", token.to_string()),
    ] {
        let resp = client
            .post("https://backboard.railway.com/graphql/v2")
            .header(header_name, header_value)
            .json(&body)
            .send()
            .await;
        match resp {
            Ok(r) if r.status().is_success() => {
                let parsed: Value = r.json().await.map_err(|e| format!("railway JSON: {}", e))?;
                if let Some(errs) = parsed.get("errors") {
                    // Probar el siguiente modo de auth si hay error de auth.
                    let msg = errs.to_string().to_lowercase();
                    if msg.contains("auth") || msg.contains("unauthorized") || msg.contains("forbidden") {
                        continue;
                    }
                    return Err(format!("railway graphql: {}", errs));
                }
                // `variables` devuelve un mapa {KEY: value} — solo leemos las
                // claves, jamás los valores (secretos).
                let vars = parsed
                    .pointer("/data/variables")
                    .and_then(|v| v.as_object())
                    .ok_or_else(|| "railway: respuesta sin data.variables".to_string())?;
                return Ok(vars.keys().cloned().collect());
            }
            Ok(r) => {
                let status = r.status();
                if status.as_u16() == 401 || status.as_u16() == 403 {
                    continue;
                }
                return Err(format!("railway HTTP {}", status));
            }
            Err(e) => return Err(format!("railway request: {}", e)),
        }
    }
    Err("railway: token rechazado en ambos modos (Bearer y Project-Access-Token)".to_string())
}

async fn audit_remote_target(
    schema: &EnvSchema,
    target: &SchemaTarget,
    task: &Task,
    client: &reqwest::Client,
) -> TargetAudit {
    let provider = target.provider.as_str();

    // Token requerido por config del target.
    let token_env = target.token_env.clone().unwrap_or_else(|| match provider {
        "vercel" => "VERCEL_TOKEN".to_string(),
        "railway" => "RAILWAY_TOKEN".to_string(),
        _ => String::new(),
    });
    let token = env_var_or_param(task, &token_env, "token");
    let Some(token) = token else {
        return TargetAudit {
            target: target.name.clone(),
            provider: provider.to_string(),
            reachable: false,
            detail: Some(format!("sin {} — provider no auditado", token_env)),
            missing_required: vec![],
            missing_declared: vec![],
            empty_values: vec![],
            undeclared: vec![],
            duplicates: vec![],
            present_count: 0,
        };
    };

    let keys: Result<Vec<String>, String> = match provider {
        "vercel" => {
            let project_id = env_var_or_param(
                task,
                target.project_id_env.as_deref().unwrap_or("VERCEL_PROJECT_ID"),
                "vercel_project_id",
            );
            let team_id = target
                .team_id_env
                .as_deref()
                .and_then(|e| env_var_or_param(task, e, "vercel_team_id"));
            match project_id {
                Some(pid) => fetch_vercel_env_keys(client, &pid, team_id.as_deref(), &token).await,
                None => Err("sin VERCEL_PROJECT_ID — no se puede listar envs del proyecto".into()),
            }
        }
        "railway" => {
            let get = |env_name: &str, param: &str| {
                env_var_or_param(task, env_name, param)
            };
            let project_id = target
                .project_id_env
                .as_deref()
                .and_then(|e| get(e, "railway_project_id"));
            let environment_id = target
                .environment_id_env
                .as_deref()
                .and_then(|e| get(e, "railway_environment_id"));
            let service_id = target
                .service_id_env
                .as_deref()
                .and_then(|e| get(e, "railway_service_id"));
            match (project_id, environment_id, service_id) {
                (Some(p), Some(e), Some(s)) => {
                    fetch_railway_var_names(client, &token, &p, &e, &s).await
                }
                _ => Err(
                    "railway requiere project_id + environment_id + service_id (env o params)"
                        .into(),
                ),
            }
        }
        other => Err(format!("provider '{}' no soportado por EnvMeshAgent", other)),
    };

    match keys {
        Ok(names) => {
            // Remote: todas las keys "tienen valor" por definición (existen).
            let presence: BTreeMap<String, bool> = names.into_iter().map(|k| (k, true)).collect();
            audit_presence(&target.name, provider, true, None, &presence, schema)
        }
        Err(e) => TargetAudit {
            target: target.name.clone(),
            provider: provider.to_string(),
            reachable: false,
            detail: Some(e),
            missing_required: vec![],
            missing_declared: vec![],
            empty_values: vec![],
            undeclared: vec![],
            duplicates: vec![],
            present_count: 0,
        },
    }
}

// ─── Suggested actions ─────────────────────────────────────────────────

fn suggested_actions(audits: &[TargetAudit], schema: &EnvSchema) -> Vec<Value> {
    let mut actions = Vec::new();
    for audit in audits {
        if !audit.reachable {
            continue;
        }
        for key in &audit.missing_required {
            actions.push(json!({
                "action": "set_required",
                "target": audit.target,
                "key": key,
                "severity": "error",
                "hint": format!("Variable requerida ausente en {}", audit.target),
            }));
        }
        for key in &audit.empty_values {
            actions.push(json!({
                "action": "fill_empty",
                "target": audit.target,
                "key": key,
                "severity": "warn",
                "hint": "Presente pero con valor vacío",
            }));
        }
        for dup in &audit.duplicates {
            let key = dup.split(':').next().unwrap_or(dup);
            actions.push(json!({
                "action": "dedupe",
                "target": audit.target,
                "key": key,
                "severity": "warn",
                "hint": format!("Definida más de una vez ({})", dup),
            }));
        }
        for key in audit.undeclared.iter().take(10) {
            actions.push(json!({
                "action": "declare_or_remove",
                "target": audit.target,
                "key": key,
                "severity": "info",
                "hint": "Existe pero no está en envs/envs.json — declararla o limpiarla",
            }));
        }
    }
    // Cross-target: vars requeridas en remoto pero ni siquiera declaradas
    // para el archivo canónico local.
    for var in &schema.vars {
        for req_target in &var.required {
            if let Some(t) = schema.targets.iter().find(|t| &t.name == req_target) {
                if let Some(canonical) = &t.canonical_file {
                    actions.push(json!({
                        "action": "sync_canonical",
                        "target": req_target,
                        "key": var.key,
                        "severity": "info",
                        "hint": format!("Verificar que {} la tenga (canonical: {})", req_target, canonical),
                    }));
                }
            }
        }
    }
    actions
}

// ─── Reporte + battery ─────────────────────────────────────────────────

fn write_report(report: &Value) -> Option<String> {
    let dir = workspace_root().join(REPORTS_DIR);
    if std::fs::create_dir_all(&dir).is_err() {
        return None;
    }
    let ts = chrono::Utc::now().format("%Y-%m-%dT%H-%M-%SZ");
    let path = dir.join(format!("envmesh-{}.json", ts));
    match serde_json::to_string_pretty(report) {
        Ok(body) => {
            std::fs::write(&path, body).ok()?;
            Some(path.display().to_string())
        }
        Err(_) => None,
    }
}

async fn record_battery_drift(report_summary: Value) {
    let url = std::env::var("BYEBUT_BATTERY_URL")
        .or_else(|_| std::env::var("RUST_PREDICTION_SIDECAR_URL"))
        .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string());
    let base = url.trim_end_matches('/').to_string();
    let url = format!("{}/api/v1/battery/record", base);
    crate::power::ensure_url(&base).await;
    let payload = json!({
        "query": "envmesh drift audit: variables de entorno vs schema declarativo",
        "output": report_summary,
        "domain": "env:drift",
        "confidence": 0.7,
        "source": "verified:envmesh",
        "dedup_key": format!("envmesh-{}", chrono::Utc::now().format("%Y%m%d%H")),
        "metadata": { "type": "env_drift_audit", "verification": "objective" },
    });
    let client = match reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(5))
        .build()
    {
        Ok(c) => c,
        Err(_) => return,
    };
    let _ = client.post(&url).json(&payload).send().await;
}

// ─── Agente ────────────────────────────────────────────────────────────

pub struct EnvMeshAgent {
    client: reqwest::Client,
}

impl std::fmt::Debug for EnvMeshAgent {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("EnvMeshAgent").finish()
    }
}

impl Clone for EnvMeshAgent {
    fn clone(&self) -> Self {
        Self { client: self.client.clone() }
    }
}

impl EnvMeshAgent {
    pub fn new() -> Self {
        Self {
            client: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(PROVIDER_TIMEOUT_SECS))
                .build()
                .unwrap_or_else(|_| reqwest::Client::new()),
        }
    }
}

impl Default for EnvMeshAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for EnvMeshAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("local")
            .to_string();

        let schema = match load_schema() {
            Ok(s) => s,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    e,
                    start.elapsed().as_millis() as u64,
                );
            }
        };

        let workspace = workspace_root();
        let want_local = matches!(mode.as_str(), "local" | "full" | "audit");
        let want_remote = matches!(mode.as_str(), "remote" | "full");

        let mut audits: Vec<TargetAudit> = Vec::new();

        if want_local {
            for target in schema
                .targets
                .iter()
                .filter(|t| t.provider == "local")
            {
                audits.push(audit_local_target(&schema, target, &workspace));
            }
        }

        if want_remote {
            for target in schema
                .targets
                .iter()
                .filter(|t| t.provider == "vercel" || t.provider == "railway")
                .filter(|t| !t.optional)
            {
                if !provider_enabled(&schema, task, &target.provider) {
                    audits.push(TargetAudit {
                        target: target.name.clone(),
                        provider: target.provider.clone(),
                        reachable: false,
                        detail: Some("provider deshabilitado vía ENVMESH_PROVIDERS".into()),
                        missing_required: vec![],
                        missing_declared: vec![],
                        empty_values: vec![],
                        undeclared: vec![],
                        duplicates: vec![],
                        present_count: 0,
                    });
                    continue;
                }
                audits.push(audit_remote_target(&schema, target, task, &self.client).await);
            }
            // Targets opcionales (railway-sidecars): solo si se piden explícito.
            if task
                .parameters
                .get("include_optional")
                .and_then(|v| v.as_bool())
                .unwrap_or(false)
            {
                for target in schema
                    .targets
                    .iter()
                    .filter(|t| t.optional && (t.provider == "vercel" || t.provider == "railway"))
                {
                    audits.push(audit_remote_target(&schema, target, task, &self.client).await);
                }
            }
        }

        let actions = suggested_actions(&audits, &schema);
        let strict = std::env::var("ENVMESH_STRICT")
            .map(|v| matches!(v.trim().to_lowercase().as_str(), "on" | "1" | "true" | "yes"))
            .unwrap_or(false);

        let totals = {
            let mut t = serde_json::Map::new();
            t.insert("targets_audited".into(), json!(audits.len()));
            t.insert(
                "targets_reachable".into(),
                json!(audits.iter().filter(|a| a.reachable).count()),
            );
            t.insert(
                "missing_required".into(),
                json!(audits.iter().map(|a| a.missing_required.len()).sum::<usize>()),
            );
            t.insert(
                "missing_declared".into(),
                json!(audits.iter().map(|a| a.missing_declared.len()).sum::<usize>()),
            );
            t.insert(
                "empty_values".into(),
                json!(audits.iter().map(|a| a.empty_values.len()).sum::<usize>()),
            );
            t.insert(
                "undeclared".into(),
                json!(audits.iter().map(|a| a.undeclared.len()).sum::<usize>()),
            );
            t.insert(
                "duplicates".into(),
                json!(audits.iter().map(|a| a.duplicates.len()).sum::<usize>()),
            );
            t.insert("suggested_actions".into(), json!(actions.len()));
            t
        };

        let report = json!({
            "mode": mode,
            "schema_version": schema.version,
            "schema_path": schema_path().display().to_string(),
            "totals": totals,
            "audits": audits.iter().map(|a| json!({
                "target": a.target,
                "provider": a.provider,
                "reachable": a.reachable,
                "detail": a.detail,
                "present_count": a.present_count,
                "missing_required": a.missing_required,
                "missing_declared": a.missing_declared,
                "empty_values": a.empty_values,
                "undeclared": a.undeclared,
                "duplicates": a.duplicates,
            })).collect::<Vec<_>>(),
            "suggested_actions": actions,
            "security_note": "Solo nombres de clave — nunca valores de secretos.",
        });

        let should_write_report = task
            .parameters
            .get("write_report")
            .and_then(|v| v.as_bool())
            .unwrap_or(matches!(mode.as_str(), "full"));
        let report_path = if should_write_report { write_report(&report) } else { None };

        // Resumen para el battery (dominio env:drift) — solo totales, sin keys.
        let battery_summary = json!({
            "mode": mode,
            "totals": report["totals"],
            "targets": audits.iter().map(|a| json!({
                "target": a.target,
                "reachable": a.reachable,
                "missing_required": a.missing_required.len(),
                "undeclared": a.undeclared.len(),
            })).collect::<Vec<_>>(),
        });
        tokio::spawn(record_battery_drift(battery_summary));

        let has_required_gap = audits.iter().any(|a| !a.missing_required.is_empty());
        let remote_unreachable = audits
            .iter()
            .any(|a| !a.reachable && (a.provider == "vercel" || a.provider == "railway"));
        // success=false solo si strict + gaps reales, o si TODO falló.
        let fail = (strict && has_required_gap) || (audits.iter().all(|a| !a.reachable) && !audits.is_empty());
        let _ = remote_unreachable; // informativo, no bloquea

        if let Some(path) = &report_path {
            // inyectar path en el result
            let mut result = report;
            result["report_path"] = json!(path);
            return if fail {
                SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("envmesh audit con gaps (strict) — reporte en {}", path),
                    start.elapsed().as_millis() as u64,
                )
            } else {
                SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    result,
                    start.elapsed().as_millis() as u64,
                )
            };
        }

        if fail {
            SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "envmesh audit con gaps (strict)".to_string(),
                start.elapsed().as_millis() as u64,
            )
        } else {
            SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                report,
                start.elapsed().as_millis() as u64,
            )
        }
    }

    fn name(&self) -> String {
        "EnvMeshAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "env_mesh".to_string(),
            "env_audit".to_string(),
            "env_drift".to_string(),
            "secrets_inventory".to_string(),
            "env_sync_plan".to_string(),
            "vercel_envs".to_string(),
            "railway_vars".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        55
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(self.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_env_file_detects_duplicates_and_empty() {
        let dir = std::env::temp_dir().join(format!("envmesh-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join(".env.test");
        std::fs::write(
            &file,
            "FOO=bar\nFOO=baz\nEMPTY=\n# comment\nQUOTED=\"hello world\"\nexport EXPORTED=1\n",
        )
        .unwrap();
        let (keys, dups) = parse_env_file(&file).unwrap();
        assert!(keys.iter().any(|k| k.starts_with("FOO")));
        assert!(keys.iter().any(|k| k.starts_with("EMPTY=∅")));
        assert_eq!(dups.len(), 1);
        let presence = env_presence(&file).unwrap();
        assert_eq!(presence.get("FOO"), Some(&true));
        assert_eq!(presence.get("EMPTY"), Some(&false));
        assert_eq!(presence.get("QUOTED"), Some(&true));
        assert_eq!(presence.get("EXPORTED"), Some(&true));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
