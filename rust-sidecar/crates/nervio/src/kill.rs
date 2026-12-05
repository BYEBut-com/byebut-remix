/// Kill switch — invariant que manda sobre el enjambre.
///
/// Fuente de verdad: `.nervio/kill.json`
/// No hay red. No hay LLM. Es un archivo + lógica determinista.
///
/// Semántica:
///   armed  = true   → el switch se honra (default al init)
///   tripped = false  → nadie lo disparó todavía
///   halted = armed && tripped → CORTAR TODO
///
/// Quién puede qué:
///   trip  → cualquier caller autorizado (sentry, human, padre)
///   reset → human + --confirm   (o sentry + --confirm)
///   disarm → solo human + --confirm
///   reset sin --confirm → exit 1
///   implementer no resetea → exit 1 (validado externamente con caller)
use crate::{err, Result};
use std::fs;
use std::path::Path;

/// Estado persistido en `.nervio/kill.json`.
#[derive(Debug, Clone)]
pub struct KillSwitch {
    /// Si `false`, el switch está desactivado permanentemente (solo human puede reactivar).
    pub armed: bool,
    /// Si `true`, alguien lo disparó: el sistema está HALTED.
    pub tripped: bool,
    /// Quién lo disparó por última vez.
    pub tripped_by: Option<String>,
    /// Razón del disparo.
    pub reason: Option<String>,
    /// Timestamp del último cambio.
    pub ts: String,
    /// Historial de operaciones (últimas 20).
    pub log: Vec<KillEvent>,
}

#[derive(Debug, Clone)]
pub struct KillEvent {
    pub ts: String,
    pub op: String, // trip | reset | arm | disarm
    pub by: String,
    pub reason: Option<String>,
}

impl KillSwitch {
    /// Estado por defecto: armado, sin disparar.
    pub fn default_armed() -> Self {
        Self {
            armed: true,
            tripped: false,
            tripped_by: None,
            reason: None,
            ts: crate::time::now_rfc3339(),
            log: Vec::new(),
        }
    }

    /// `true` cuando el sistema está HALTED: armado Y disparado.
    pub fn is_halted(&self) -> bool {
        self.armed && self.tripped
    }

    /// Disparar el kill switch. Devuelve `true` si cambió el estado.
    /// `by` puede ser "sentry", "human", o cualquier caller autorizado.
    pub fn trip(&mut self, by: &str, reason: &str) -> bool {
        let changed = !self.tripped;
        self.tripped = true;
        self.tripped_by = Some(by.to_string());
        self.reason = Some(reason.to_string());
        self.ts = crate::time::now_rfc3339();
        self.log.push(KillEvent {
            ts: self.ts.clone(),
            op: "trip".into(),
            by: by.to_string(),
            reason: Some(reason.to_string()),
        });
        self.trim_log();
        changed
    }

    /// Resetear (desacti var el disparo). Requiere confirmación explícita.
    /// `caller` no puede ser "implementer" (validar externamente).
    pub fn reset(&mut self, by: &str, confirm: bool) -> Result<()> {
        if !confirm {
            return err("reset requires --confirm; refusing without explicit confirmation");
        }
        if by == "implementer" {
            return err("implementer cannot reset the kill switch; requires human or sentry");
        }
        self.tripped = false;
        self.tripped_by = None;
        self.reason = None;
        self.ts = crate::time::now_rfc3339();
        self.log.push(KillEvent {
            ts: self.ts.clone(),
            op: "reset".into(),
            by: by.to_string(),
            reason: None,
        });
        self.trim_log();
        Ok(())
    }

    /// Armar el switch (por defecto ya viene armado).
    pub fn arm(&mut self, by: &str) {
        self.armed = true;
        self.ts = crate::time::now_rfc3339();
        self.log.push(KillEvent {
            ts: self.ts.clone(),
            op: "arm".into(),
            by: by.to_string(),
            reason: None,
        });
        self.trim_log();
    }

    /// Desarmar permanentemente. Solo human + --confirm.
    pub fn disarm(&mut self, by: &str, confirm: bool) -> Result<()> {
        if !confirm {
            return err("disarm requires --confirm; refusing without explicit confirmation");
        }
        if by != "human" {
            return err("only `human` can disarm the kill switch");
        }
        self.armed = false;
        self.tripped = false;
        self.ts = crate::time::now_rfc3339();
        self.log.push(KillEvent {
            ts: self.ts.clone(),
            op: "disarm".into(),
            by: by.to_string(),
            reason: None,
        });
        self.trim_log();
        Ok(())
    }

    fn trim_log(&mut self) {
        if self.log.len() > 20 {
            let excess = self.log.len() - 20;
            self.log.drain(0..excess);
        }
    }

    // ── Serialización manual (sin deps externos) ──────────────────────────

    pub fn load(path: &Path) -> Result<Self> {
        if !path.exists() {
            return Ok(Self::default_armed());
        }
        let raw = fs::read_to_string(path)?;
        Self::from_json(&raw)
    }

    pub fn save(&self, path: &Path) -> Result<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::write(path, self.to_json())?;
        Ok(())
    }

    pub fn to_json(&self) -> String {
        let log_entries: Vec<String> = self
            .log
            .iter()
            .map(|e| {
                let reason = match &e.reason {
                    Some(r) => format!("\"{}\"", escape_json(r)),
                    None => "null".into(),
                };
                format!(
                    "{{\"ts\":\"{}\",\"op\":\"{}\",\"by\":\"{}\",\"reason\":{}}}",
                    e.ts, e.op, e.by, reason
                )
            })
            .collect();

        format!(
            "{{\n  \"armed\": {},\n  \"tripped\": {},\n  \"tripped_by\": {},\n  \"reason\": {},\n  \"ts\": \"{}\",\n  \"log\": [{}]\n}}\n",
            self.armed,
            self.tripped,
            self.tripped_by.as_deref().map(|s| format!("\"{}\"", escape_json(s))).unwrap_or("null".into()),
            self.reason.as_deref().map(|s| format!("\"{}\"", escape_json(s))).unwrap_or("null".into()),
            self.ts,
            log_entries.join(",\n    ")
        )
    }

    pub fn from_json(s: &str) -> Result<Self> {
        let armed = json_bool(s, "armed").unwrap_or(true);
        let tripped = json_bool(s, "tripped").unwrap_or(false);
        let tripped_by = json_string(s, "tripped_by");
        let reason = json_string(s, "reason");
        let ts = json_string(s, "ts").unwrap_or_else(crate::time::now_rfc3339);
        // Log parsing: lightweight — just count entries, skip deep parse for now
        let log = Vec::new();
        Ok(Self {
            armed,
            tripped,
            tripped_by,
            reason,
            ts,
            log,
        })
    }

    /// Resumen de una línea para el sidecar hot path.
    pub fn status_line(&self) -> String {
        let state = if self.is_halted() {
            "HALTED"
        } else if self.armed {
            "ARMED idle"
        } else {
            "DISARMED"
        };
        match (&self.tripped_by, &self.reason) {
            (Some(by), Some(r)) => format!("{state} | by={by} reason={r}"),
            _ => state.to_string(),
        }
    }
}

// ── Minimal JSON helpers (zero deps) ────────────────────────────────────────

fn json_bool(s: &str, key: &str) -> Option<bool> {
    let pat = format!("\"{key}\":");
    let start = s.find(&pat)? + pat.len();
    let rest = s[start..].trim_start();
    if rest.starts_with("true") {
        Some(true)
    } else if rest.starts_with("false") {
        Some(false)
    } else {
        None
    }
}

fn json_string(s: &str, key: &str) -> Option<String> {
    let pat = format!("\"{key}\":");
    let start = s.find(&pat)? + pat.len();
    let rest = s[start..].trim_start();
    if rest.starts_with("null") {
        return None;
    }
    if let Some(inner) = rest.strip_prefix('"') {
        let end = inner.find('"')?;
        return Some(inner[..end].to_string());
    }
    None
}

fn escape_json(s: &str) -> String {
    s.replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('\n', "\\n")
        .replace('\r', "\\r")
        .replace('\t', "\\t")
}
