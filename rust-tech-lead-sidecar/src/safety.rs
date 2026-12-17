//! Safety — guardarraíles duros del Director Técnico.
//!
//! Reglas inviolables:
//! - Kill-switch: `BYEBUT_TECHLEAD=off|0|false|no` o archivo HALT.
//! - Allowlist de crates (roots) — nunca toca server/, landing-next/, .env.
//! - Denylist de archivos: manifests, locks, env, migraciones, secrets.
//! - Caps: edits/archivo, archivos/agente, agentes/ciclo, mejoras/día.
//! - Freeze: si un agente fue tocado N veces en 24h → congelado 24h.
//! - Diff máximo por archivo (bytes de `search`+`replace` combinado).

use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// Nombres de archivo prohibidos en CUALQUIER nivel del path.
const DENY_NAMES: &[&str] = &[
    "cargo.toml",
    "cargo.lock",
    "package.json",
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "bun.lock",
    "bun.lockb",
    "go.mod",
    "go.sum",
    "pyproject.toml",
    "requirements.txt",
    "composer.json",
    "composer.lock",
    "gemfile",
    "gemfile.lock",
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    "id_rsa",
    "id_ed25519",
    "authorized_keys",
];

/// Componentes de directorio prohibidos.
const DENY_COMPONENTS: &[&str] = &[
    ".git",
    ".env",
    "node_modules",
    "target",
    ".next",
    "dist",
    "build",
    "secrets",
    "credentials",
    ".ssh",
    "private",
    "supabase/migrations",
];

/// Extensiones prohibidas (datos sensibles).
const DENY_EXTENSIONS: &[&str] = &["pem", "key", "p12", "pfx", "jks", "keystore", "crt", "cer", "der"];

/// Tamaño máximo del contenido `search`+`replace` por edit (bytes).
const MAX_EDIT_BYTES: usize = 64 * 1024;

/// Estado de seguridad del sidecar (compartido, en AppState).
pub struct SafetyState {
    /// Conteo de mejoras aplicadas hoy por agente.
    pub per_agent_today: HashMap<String, u32>,
    /// Total de mejoras aplicadas hoy.
    pub total_today: u32,
    /// Última fecha UTC (YYYY-MM-DD) para reset diario.
    pub today: String,
    /// Veces que cada agente fue tocado en las últimas 24h (para freeze).
    pub recent_touches: HashMap<String, Vec<i64>>,
    /// Ciclos de mejora consecutivos fallidos por agente (backoff).
    pub fail_streak: HashMap<String, u32>,
}

impl SafetyState {
    pub fn new() -> Self {
        Self {
            per_agent_today: HashMap::new(),
            total_today: 0,
            today: chrono::Utc::now().format("%Y-%m-%d").to_string(),
            recent_touches: HashMap::new(),
            fail_streak: HashMap::new(),
        }
    }

    /// Reset diario si cambió la fecha.
    fn roll_day(&mut self) {
        let today = chrono::Utc::now().format("%Y-%m-%d").to_string();
        if today != self.today {
            self.today = today;
            self.per_agent_today.clear();
            self.total_today = 0;
        }
    }

    /// ¿Está congelado el agente por exceso de toques recientes?
    pub fn is_frozen(&self, agent: &str, window_secs: i64, max_touches: usize) -> bool {
        let now = chrono::Utc::now().timestamp();
        if let Some(touches) = self.recent_touches.get(agent) {
            let recent = touches.iter().filter(|t| now - **t < window_secs).count();
            recent >= max_touches
        } else {
            false
        }
    }

    /// Registra un toque exitoso sobre el agente.
    pub fn record_touch(&mut self, agent: &str) {
        self.roll_day();
        *self.per_agent_today.entry(agent.to_string()).or_insert(0) += 1;
        self.total_today += 1;
        let now = chrono::Utc::now().timestamp();
        let v = self.recent_touches.entry(agent.to_string()).or_default();
        v.push(now);
        // Podar entradas >48h
        v.retain(|t| now - *t < 48 * 3600);
        self.fail_streak.remove(agent);
    }

    /// Registra un fallo de verificación (backoff exponencial suave).
    pub fn record_failure(&mut self, agent: &str) {
        *self.fail_streak.entry(agent.to_string()).or_insert(0) += 1;
    }

    /// ¿Puede tocar este agente hoy? (caps + freeze)
    pub fn can_touch(&mut self, agent: &str, cfg: &crate::config::Config) -> Result<(), String> {
        self.roll_day();
        if self.is_frozen(agent, 24 * 3600, 3) {
            return Err(format!("agent {agent} frozen: >3 mejoras en 24h"));
        }
        let per = self.per_agent_today.get(agent).copied().unwrap_or(0);
        if per >= cfg.daily_cap_per_agent {
            return Err(format!(
                "agent {agent} daily cap: {per}/{}",
                cfg.daily_cap_per_agent
            ));
        }
        if self.total_today >= cfg.daily_cap_total {
            return Err(format!(
                "global daily cap reached: {}/{}",
                self.total_today, cfg.daily_cap_total
            ));
        }
        if let Some(streak) = self.fail_streak.get(agent) {
            if *streak >= 3 {
                return Err(format!("agent {agent} fail_streak={streak} — backoff"));
            }
        }
        Ok(())
    }
}

/// Kill-switch: env off o archivo HALT presente.
pub fn is_halted(root: &Path, env_off: bool) -> bool {
    if env_off {
        return true;
    }
    root.join(".agents/data/techlead/HALT").exists()
}

/// Valida que un path propuesto sea escribible por TECH_LEAD.
/// Devuelve el path absoluto canonicalizado o el motivo del rechazo.
pub fn validate_path(
    root: &Path,
    rel_or_abs: &str,
    allowed_roots: &[String],
) -> Result<PathBuf, String> {
    let p = Path::new(rel_or_abs);
    let abs = if p.is_absolute() {
        p.to_path_buf()
    } else {
        root.join(p)
    };
    // Canonicalizar el PADRE (el archivo puede no existir aún, pero en
    // nuestro caso siempre existe — solo mejoramos código existente).
    let canon = abs.canonicalize().map_err(|e| format!("path no existe: {e}"))?;

    // Debe estar bajo root.
    let root_canon = root.canonicalize().unwrap_or_else(|_| root.to_path_buf());
    if !canon.starts_with(&root_canon) {
        return Err("path fuera del repo root".to_string());
    }

    // Debe estar bajo un crate permitido.
    let rel = canon.strip_prefix(&root_canon).unwrap_or(&canon);
    let first = rel
        .components()
        .next()
        .map(|c| c.as_os_str().to_string_lossy().to_string())
        .unwrap_or_default();
    if !allowed_roots.iter().any(|r| r == &first) {
        return Err(format!("crate '{first}' no está en allowlist"));
    }

    // Denylist de componentes y nombres.
    for comp in rel.components() {
        let s = comp.as_os_str().to_string_lossy().to_lowercase();
        if DENY_COMPONENTS.contains(&s.as_str()) {
            return Err(format!("componente prohibido: {s}"));
        }
    }
    if let Some(name) = canon.file_name().map(|n| n.to_string_lossy().to_lowercase()) {
        if DENY_NAMES.contains(&name.as_str()) {
            return Err(format!("archivo prohibido: {name}"));
        }
        if let Some(ext) = canon.extension().map(|e| e.to_string_lossy().to_lowercase()) {
            if DENY_EXTENSIONS.contains(&ext.as_str()) {
                return Err(format!("extensión prohibida: .{ext}"));
            }
        }
    }

    // Solo .rs — TECH_LEAD mejora código Rust.
    if canon.extension().map(|e| e != "rs").unwrap_or(true) {
        return Err("solo archivos .rs".to_string());
    }

    // Tamaño máximo.
    let meta = std::fs::metadata(&canon).map_err(|e| e.to_string())?;
    // (el límite de bytes lo aplica el caller vía cfg.max_source_bytes)
    let _ = meta;

    Ok(canon)
}

/// Valida un edit individual {search, replace}.
pub fn validate_edit(edit: &Value) -> Result<(String, String), String> {
    let search = edit
        .get("search")
        .and_then(|v| v.as_str())
        .ok_or("edit sin 'search'")?
        .to_string();
    let replace = edit
        .get("replace")
        .and_then(|v| v.as_str())
        .ok_or("edit sin 'replace'")?
        .to_string();
    if search.trim().is_empty() {
        return Err("search vacío".to_string());
    }
    if search == replace {
        return Err("search == replace (no-op)".to_string());
    }
    if search.len() + replace.len() > MAX_EDIT_BYTES {
        return Err(format!("edit excede {MAX_EDIT_BYTES} bytes"));
    }
    Ok((search, replace))
}

/// Extrae el JSON de una respuesta LLM (buscar primer { al último }).
pub fn extract_json(text: &str) -> Option<&str> {
    let start = text.find('{')?;
    let end = text.rfind('}')?;
    if end > start {
        Some(&text[start..=end])
    } else {
        None
    }
}

/// Parsea la respuesta de diagnóstico/propuesta del LLM.
/// Contrato esperado:
/// ```json
/// {
///   "diagnosis": "...",
///   "risk": "low|medium|high",
///   "improvements": [{
///     "file": "rust-autonomous-sidecar/src/subagents/x.rs",
///     "rationale": "...",
///     "edits": [{"search": "...", "replace": "..."}]
///   }]
/// }
/// ```
pub fn parse_proposal(text: &str) -> Result<Value, String> {
    let json_str = extract_json(text).ok_or("respuesta sin JSON")?;
    let v: Value = serde_json::from_str(json_str).map_err(|e| format!("JSON inválido: {e}"))?;
    if v.get("diagnosis").is_none() {
        return Err("JSON sin campo 'diagnosis'".to_string());
    }
    Ok(v)
}

/// Helper para respuestas de API.
pub fn err_json(msg: &str) -> Value {
    json!({ "status": "error", "error": msg })
}
