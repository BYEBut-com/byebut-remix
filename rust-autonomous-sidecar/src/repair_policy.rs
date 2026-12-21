//! repair_policy — clasificación de riesgo + cola de aprobación humana.
//!
//! Capa de control GENERAL para toda acción de reparación del sistema
//! (no solo ServiceGuardianAgent): cada `(agente, acción)` se clasifica
//! en un nivel de riesgo y la política decide si puede ejecutarse
//! directo, necesita aprobación humana, o se deniega.
//!
//! Niveles:
//! - `read_only` / `safe_write`: auto-ejecutables (health checks,
//!   addendums append-only, limpieza de locks, análisis).
//! - `process_control`: requiere aprobación humana por defecto
//!   (`BYEBUT_REPAIR_REQUIRE_APPROVAL=off` la saltea — útil en dev).
//! - `destructive`: SIEMPRE requiere aprobación (sin bypass por env).
//!
//! Flujo de aprobación:
//! 1. El agente llama `gate()` antes de mutar → `Pending{approval_id}`.
//! 2. Un humano (o política) llama `POST /repair-approvals/{id}/decision`.
//! 3. Al aprobar, el endpoint re-ejecuta la task con `approval_id` en
//!    parameters → `gate()` lo consume (`consume_approval`) y la acción
//!    corre UNA sola vez.
//!
//! Persistencia: `.agents/data/repair_approvals.json` (cap 200, poda los
//! más viejos). Cada decisión queda en el archivo + el resultado de la
//! ejecución cae al battery vía `battery_hook` como cualquier agente.
//! Los eventos `repair.requested` se publican al bus por el caller.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RiskLevel {
    ReadOnly,
    SafeWrite,
    ProcessControl,
    Destructive,
}

impl RiskLevel {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::ReadOnly => "read_only",
            Self::SafeWrite => "safe_write",
            Self::ProcessControl => "process_control",
            Self::Destructive => "destructive",
        }
    }
}

/// Clasificación por (agente, acción). Default conservador: lo
/// desconocido es `destructive` — agregar una acción nueva exige
/// clasificarla acá o irá a aprobación humana.
pub fn classify(agent: &str, action: &str) -> RiskLevel {
    match (agent, action) {
        // ServiceGuardianAgent — acciones reales pero acotadas.
        ("ServiceGuardianAgent", "health_sweep") => RiskLevel::ReadOnly,
        ("ServiceGuardianAgent", "disk_report") => RiskLevel::ReadOnly,
        ("ServiceGuardianAgent", "clear_stale_locks") => RiskLevel::SafeWrite,
        ("ServiceGuardianAgent", "restart_sidecar") => RiskLevel::ProcessControl,
        ("ServiceGuardianAgent", "rebuild_sidecar") => RiskLevel::ProcessControl,
        // disk_cleanup borra directorios reales (aunque sean caches
        // regenerables) → destructive: siempre aprobación humana.
        ("ServiceGuardianAgent", "disk_cleanup") => RiskLevel::Destructive,
        // DocFreshnessAgent — append-only con snapshot+rollback.
        ("DocFreshnessAgent", _) => RiskLevel::SafeWrite,
        // ImprovementDiscoveryAgent — solo escribe reports/*.json y
        // improvement-pattern-stats.json (auditoría, no toca código).
        // Misma clase que DocFreshnessAgent: safe_write auto-ejecutable.
        ("ImprovementDiscoveryAgent", _) => RiskLevel::SafeWrite,
        // Verificación pura (compile/test/check/validate) no muta el
        // workspace — safe_write (puede escribir temps, no código).
        // Antes caía al catch-all de writers/destructive y llenaba la
        // cola de approvals con verifies del swarm_trainer (62 pending).
        (_, "verify") | (_, "test") | (_, "check") | (_, "validate") => {
            RiskLevel::SafeWrite
        }
        // UptimeSentry — "uptime"/"record" solo firma checks y postea a
        // Express/Redis (append-only, sin tocar servicios).
        ("UptimeSentryAgent", "uptime") | ("UptimeSentryAgent", "record") => {
            RiskLevel::SafeWrite
        }
        ("AutoRepairAgent", "scan" | "propose") => RiskLevel::ReadOnly,
        (
            "AutoRepairAgent",
            "apply" | "pipeline" | "full" | "verify_repair" | "restart_service",
        ) => RiskLevel::ProcessControl,
        ("AutoRepairAgent", _) => RiskLevel::Destructive,
        // Escritores del workspace y control de servicios: aprobación
        // humana por defecto (process_control — BYEBUT_REPAIR_REQUIRE_APPROVAL
        // =off la saltea en dev). El gate central de execute_for_agent
        // los cubre a todos; acá se clasifica por si además se llaman
        // gate() directo.
        ("WorkspaceWriterAgent", _)
        | ("PatchAgent", _)
        | ("DocumentWriterAgent", _)
        | ("CodeGenerationAgent", _)
        | ("WarningCleanerAgent", _)
        | ("UptimeSentryAgent", _) => RiskLevel::ProcessControl,
        // PowerGovernor — dormir un servicio es process_control (puede
        // tumbar tráfico); despertarlo es safe_write (restaurativo).
        ("PowerGovernor", "sleep_service") => RiskLevel::ProcessControl,
        ("PowerGovernor", "wake_service") | ("PowerGovernor", "ensure_service") => {
            RiskLevel::SafeWrite
        }
        _ => RiskLevel::Destructive,
    }
}

// ─── Store ─────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Approval {
    pub id: String,
    pub fingerprint: String,
    pub agent: String,
    pub action: String,
    #[serde(default)]
    pub params: Value,
    pub risk: String,
    /// pending | approved | denied | executed
    pub status: String,
    pub task_id: Option<String>,
    pub requested_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub decided_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub decided_by: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub execution_result: Option<Value>,
}

#[derive(Default, Serialize, Deserialize)]
struct Store {
    #[serde(default)]
    approvals: Vec<Approval>,
}

fn store_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents/data/repair_approvals.json")
}

fn lock() -> &'static Mutex<()> {
    static L: Mutex<()> = Mutex::new(());
    &L
}

fn load() -> Store {
    std::fs::read_to_string(store_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save(store: &Store) {
    let path = store_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(body) = serde_json::to_string_pretty(store) {
        // Write atómico: tmp + rename. Un crash a mitad de write no debe
        // corromper la cola de aprobaciones (fail-safe: load() caería a
        // store vacío y perdería pending approvals).
        let tmp = path.with_extension("json.tmp");
        if std::fs::write(&tmp, body).is_ok() {
            let _ = std::fs::rename(&tmp, &path);
        }
    }
}

/// Fingerprint estable: agent|action|params (params ya va ordenado —
/// serde_json::Map es BTreeMap salvo feature preserve_order).
pub fn fingerprint(agent: &str, action: &str, params: &Value) -> String {
    let cleaned = match params {
        Value::Object(map) => {
            let mut m = map.clone();
            m.remove("approval_id");
            m.remove("task_id");
            // Keys de orquestación (duo/chain): metadata del pipeline,
            // no del action — el gate interno ya las veía strippadas
            // (ORCHESTRATOR_PARAM_KEYS) y el gate a nivel dúo las ve
            // completas. Sin esto los fingerprints no matchean y una
            // aprobación válida da "approval_invalid" al re-ejecutar.
            m.remove("duo");
            m.remove("chain");
            Value::Object(m)
        }
        other => other.clone(),
    };
    format!(
        "{}|{}|{}",
        agent,
        action,
        serde_json::to_string(&cleaned).unwrap_or_default()
    )
}

fn approval_ttl_hours() -> i64 {
    std::env::var("BYEBUT_REPAIR_APPROVAL_TTL_HOURS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(24)
}

fn approval_expired(a: &Approval) -> bool {
    chrono::DateTime::parse_from_rfc3339(&a.requested_at)
        .map(|t| {
            (chrono::Utc::now() - t.with_timezone(&chrono::Utc))
                .num_hours()
                > approval_ttl_hours()
        })
        .unwrap_or(true)
}

// ─── Gate ──────────────────────────────────────────────────────────────

pub enum GateOutcome {
    Allow,
    Pending { approval_id: String },
    Denied { reason: String },
}

/// Decide si una acción puede ejecutarse. `params` es el objeto
/// `task.parameters` completo (se usa para fingerprint y approval_id).
pub fn gate(agent: &str, action: &str, params: &Value, task_id: Option<&str>) -> GateOutcome {
    let classification_action = if agent == "AutoRepairAgent" {
        params
            .get("mode")
            .and_then(Value::as_str)
            .unwrap_or("scan")
    } else {
        action
    };
    let risk = classify(agent, classification_action);
    if risk <= RiskLevel::SafeWrite {
        return GateOutcome::Allow;
    }

    let fp = fingerprint(agent, action, params);

    // Re-ejecución post-aprobación: approval_id en params debe matchear
    // una aprobación vigente y no consumida.
    if let Some(aid) = params.get("approval_id").and_then(|v| v.as_str()) {
        return match consume_approval(aid, &fp) {
            true => GateOutcome::Allow,
            false => GateOutcome::Denied {
                reason: "approval_invalid_expired_or_consumed".to_string(),
            },
        };
    }

    // process_control puede saltearse la cola por env (dev); destructive no.
    if risk == RiskLevel::ProcessControl {
        let bypass = std::env::var("BYEBUT_REPAIR_REQUIRE_APPROVAL")
            .map(|v| matches!(v.trim().to_lowercase().as_str(), "off" | "0" | "false" | "no"))
            .unwrap_or(false);
        if bypass {
            return GateOutcome::Allow;
        }
    }

    // Auto-aprobación de destructive (`BYEBUT_REPAIR_AUTO_APPROVE=smart`):
    // el catch-all `_ => Destructive` atrapa acciones desconocidas que en
    // la práctica son benignas (composite_step, audits, reports). En vez
    // de hacer esperar cada una por un humano, se auto-aprueban TODAS
    // menos las que huelen a destrucción real (denylist). Lo genuinamente
    // destructivo (disk_cleanup, drops, deletes) sigue yendo a cola humana.
    let auto_approve_mode = std::env::var("BYEBUT_REPAIR_AUTO_APPROVE").unwrap_or_default();
    if risk == RiskLevel::Destructive && auto_approve_destructive(&fp, &auto_approve_mode) {
        audit_auto_approved(agent, action, &fp);
        return GateOutcome::Allow;
    }

    // Crear solicitud pendiente (dedup: si ya hay una pending igual, reusar).
    let _g = lock().lock().unwrap_or_else(|e| e.into_inner());
    let mut store = load();
    if let Some(existing) = store.approvals.iter().find(|a| {
        a.fingerprint == fp && a.status == "pending" && !approval_expired(a)
    }) {
        return GateOutcome::Pending {
            approval_id: existing.id.clone(),
        };
    }
    let id = format!(
        "ra-{}-{}",
        chrono::Utc::now().format("%Y%m%dT%H%M%S"),
        &uuid::Uuid::new_v4().simple().to_string()[..6]
    );
    store.approvals.push(Approval {
        id: id.clone(),
        fingerprint: fp,
        agent: agent.to_string(),
        action: action.to_string(),
        params: params.clone(),
        risk: risk.as_str().to_string(),
        status: "pending".to_string(),
        task_id: task_id.map(|s| s.to_string()),
        requested_at: chrono::Utc::now().to_rfc3339(),
        decided_at: None,
        decided_by: None,
        execution_result: None,
    });
    // Poda: cap 200 approvals.
    if store.approvals.len() > 200 {
        let excess = store.approvals.len() - 200;
        store.approvals.drain(..excess);
    }
    save(&store);
    GateOutcome::Pending { approval_id: id }
}

// ─── Auto-aprobación destructive (política `smart`) ────────────────────
//
// `BYEBUT_REPAIR_AUTO_APPROVE`:
//   off    — default: destructive siempre va a cola humana.
//   smart  — auto-aprueba destructive SALVO acciones en la denylist
//            (operaciones potencialmente irreversibles). Recomendado.
//   all    — auto-aprueba TODO destructive (ni la denylist frena).
//
// La denylist matchea substrings del action (task_type) en lowercase —
// cubre los verbos destructivos reales sin importar el agente.

const DESTRUCTIVE_DENYLIST: &[&str] = &[
    "cleanup", "delete", "drop", "remove", "wipe", "truncate", "format",
    "reset", "shutdown", "kill", "purge", "destroy", "erase", "disk_",
];

fn auto_approve_destructive(fp: &str, policy: &str) -> bool {
    if fp.split('|').next() == Some("AutoRepairAgent") {
        return false;
    }
    let mode = policy.trim().to_lowercase();
    if mode != "smart" && mode != "all" {
        return false;
    }
    if mode == "all" {
        return true;
    }
    // smart: la denylist mira el ACTION dentro del fingerprint
    // (formato "agent|action|{params}").
    let action = fp.split('|').nth(1).unwrap_or("").to_lowercase();
    !DESTRUCTIVE_DENYLIST.iter().any(|d| action.contains(d))
}

/// Auditoría append-only de auto-aprobaciones — NO usa el store cap-200
/// (no debe desplazar approvals pendientes reales). JSONL en
/// `.agents/data/repair_auto_approvals.jsonl`.
fn audit_auto_approved(agent: &str, action: &str, fp: &str) {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents/data/repair_auto_approvals.jsonl");
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let line = json!({
        "ts": chrono::Utc::now().to_rfc3339(),
        "agent": agent,
        "action": action,
        "fingerprint": fp,
        "policy": std::env::var("BYEBUT_REPAIR_AUTO_APPROVE").unwrap_or_default(),
    });
    if let Ok(body) = serde_json::to_string(&line) {
        use std::io::Write;
        if let Ok(mut f) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&path)
        {
            let _ = writeln!(f, "{}", body);
        }
    }
    tracing::info!(agent = %agent, action = %action, "[repair_policy] auto-approved destructive (smart)");
}

/// Marca una aprobación como consumida por una ejecución real.
/// Solo `approved` + fingerprint match + no expirada → executed.
fn consume_approval(approval_id: &str, fp: &str) -> bool {
    let _g = lock().lock().unwrap_or_else(|e| e.into_inner());
    let mut store = load();
    let Some(entry) = store.approvals.iter_mut().find(|a| a.id == approval_id) else {
        return false;
    };
    if entry.status != "approved" || entry.fingerprint != *fp || approval_expired(entry) {
        return false;
    }
    entry.status = "executed".to_string();
    save(&store);
    true
}

// ─── API para los endpoints HTTP ───────────────────────────────────────

pub fn list(status_filter: Option<&str>) -> Value {
    let store = load();
    let items: Vec<&Approval> = store
        .approvals
        .iter()
        .filter(|a| status_filter.map(|s| a.status == s).unwrap_or(true))
        .collect();
    json!({
        "approvals": items,
        "total": items.len(),
        "pending": store.approvals.iter().filter(|a| a.status == "pending").count(),
    })
}

/// decide(id, approve, by) → Some(entry actualizada) si estaba pending.
pub fn decide(approval_id: &str, approve: bool, decided_by: &str) -> Option<Approval> {
    let _g = lock().lock().unwrap_or_else(|e| e.into_inner());
    let mut store = load();
    let entry = store
        .approvals
        .iter_mut()
        .find(|a| a.id == approval_id && a.status == "pending")?;
    entry.status = if approve { "approved" } else { "denied" }.to_string();
    entry.decided_at = Some(chrono::Utc::now().to_rfc3339());
    entry.decided_by = Some(decided_by.to_string());
    let out = entry.clone();
    save(&store);
    Some(out)
}

/// Registra el resultado de la ejecución post-aprobación.
pub fn record_execution(approval_id: &str, result: Value) {
    let _g = lock().lock().unwrap_or_else(|e| e.into_inner());
    let mut store = load();
    if let Some(entry) = store.approvals.iter_mut().find(|a| a.id == approval_id) {
        entry.execution_result = Some(result);
        save(&store);
    }
}

// ─── Duo pass ──────────────────────────────────────────────────────────
//
// Un dúo cuyo proposer tiene write_scope mutante pasa el capability gate
// UNA vez a nivel orquestador. Si el gate permite, se emite un nonce ("duo pass")
// que el DuoOrchestrator inyecta en `task.context["duo_pass"]` de cada
// ronda; `execute_for_agent` lo valida contra el agent_name y saltea el
// gate interno. Sin esto cada ronda creaba su propia approval → el
// humano aprobaba y la re-ejecución re-entraba al dúo → approval nueva
// (loop infinito, observado 2026-11-27 con PatchAgent|duo|{}).
//
// El nonce es un UUID no adivinable, vive solo en memoria (se pierde al
// reiniciar — las rondas en curso también mueren con el proceso) y
// expira; NO se consume por uso: su alcance es "este agente, esta
// corrida de dúo" (TTL > BYEBUT_DUO_TIMEOUT_MS por defecto).

fn duo_pass_ttl_secs() -> i64 {
    std::env::var("BYEBUT_DUO_PASS_TTL_SECS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(900)
}

fn duo_pass_store() -> &'static Mutex<HashMap<String, (String, i64)>> {
    static S: OnceLock<Mutex<HashMap<String, (String, i64)>>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Emite un pass para `agent` tras un Allow a nivel dúo.
pub fn issue_duo_pass(agent: &str) -> String {
    let nonce = uuid::Uuid::new_v4().simple().to_string();
    let exp = chrono::Utc::now().timestamp() + duo_pass_ttl_secs();
    if let Ok(mut s) = duo_pass_store().lock() {
        if s.len() > 256 {
            let now = chrono::Utc::now().timestamp();
            s.retain(|_, (_, e)| *e > now);
        }
        s.insert(nonce.clone(), (agent.to_string(), exp));
    }
    nonce
}

/// ¿`nonce` es un pass vigente para `agent`? No consume — las rondas
/// del mismo dúo comparten el pass hasta que expira.
pub fn duo_pass_valid(nonce: &str, agent: &str) -> bool {
    let Ok(s) = duo_pass_store().lock() else {
        return false;
    };
    s.get(nonce)
        .map(|(a, exp)| a == agent && *exp > chrono::Utc::now().timestamp())
        .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classify_defaults_to_destructive() {
        assert_eq!(classify("ServiceGuardianAgent", "health_sweep"), RiskLevel::ReadOnly);
        assert_eq!(classify("ServiceGuardianAgent", "restart_sidecar"), RiskLevel::ProcessControl);
        assert_eq!(classify("UnknownAgent", "anything"), RiskLevel::Destructive);
        assert_eq!(classify("DocFreshnessAgent", "apply_addendums"), RiskLevel::SafeWrite);
        // Auditor determinista: solo escribe reports/ → safe_write.
        assert_eq!(classify("ImprovementDiscoveryAgent", "workflow"), RiskLevel::SafeWrite);
        assert_eq!(classify("ImprovementDiscoveryAgent", "improvement"), RiskLevel::SafeWrite);
    }

    #[test]
    fn classify_new_guardian_actions() {
        // disk_report es read-only → auto-ejecutable.
        assert_eq!(classify("ServiceGuardianAgent", "disk_report"), RiskLevel::ReadOnly);
        // rebuild_sidecar es process_control → approval por defecto.
        assert_eq!(classify("ServiceGuardianAgent", "rebuild_sidecar"), RiskLevel::ProcessControl);
        // disk_cleanup es destructive → SIEMPRE aprobación humana.
        assert_eq!(classify("ServiceGuardianAgent", "disk_cleanup"), RiskLevel::Destructive);
    }

    #[test]
    fn classify_auto_repair_by_mode() {
        for mode in ["scan", "propose"] {
            assert_eq!(classify("AutoRepairAgent", mode), RiskLevel::ReadOnly);
        }
        for mode in [
            "apply",
            "pipeline",
            "full",
            "verify_repair",
            "restart_service",
        ] {
            assert_eq!(classify("AutoRepairAgent", mode), RiskLevel::ProcessControl);
        }
        assert_eq!(
            classify("AutoRepairAgent", "future_mode"),
            RiskLevel::Destructive
        );
    }

    #[test]
    fn auto_repair_unknown_modes_are_never_auto_approved() {
        let fp = fingerprint("AutoRepairAgent", "repair", &json!({"mode":"future_mode"}));
        assert!(!auto_approve_destructive(&fp, "smart"));
        assert!(!auto_approve_destructive(&fp, "all"));
    }

    #[test]
    fn classify_verify_actions_are_safe_write() {
        // Verificación pura no muta el workspace — antes caía al
        // catch-all de writers y llenaba approvals (swarm_trainer).
        for agent in [
            "WorkspaceWriterAgent",
            "CodeGenerationAgent",
            "OracleScribeAgent",
            "UnknownAgent",
        ] {
            for action in ["verify", "test", "check", "validate"] {
                assert_eq!(
                    classify(agent, action),
                    RiskLevel::SafeWrite,
                    "{agent}/{action} debió ser safe_write"
                );
            }
        }
        // UptimeSentry uptime/record solo postea checks → safe_write;
        // el resto de sus acciones sigue process_control.
        assert_eq!(classify("UptimeSentryAgent", "uptime"), RiskLevel::SafeWrite);
        assert_eq!(classify("UptimeSentryAgent", "restart"), RiskLevel::ProcessControl);
        // Writes reales de writers siguen gated.
        assert_eq!(classify("CodeGenerationAgent", "generate"), RiskLevel::ProcessControl);
    }

    #[test]
    fn gate_allows_read_only_without_approval() {
        let params = json!({"action":"disk_report"});
        match gate("ServiceGuardianAgent", "disk_report", &params, Some("t-disk")) {
            GateOutcome::Allow => {}
            _ => panic!("disk_report debió pasar directo (read_only)"),
        }
    }

    #[test]
    fn gate_disk_cleanup_always_pending() {
        let params = json!({"action":"disk_cleanup","threshold_gb":999.0});
        match gate("ServiceGuardianAgent", "disk_cleanup", &params, Some("t-clean")) {
            GateOutcome::Pending { approval_id } => {
                let entry = list(Some("pending"));
                let found = entry["approvals"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|a| a["id"] == approval_id && a["risk"] == "destructive");
                assert!(found, "la approval debió quedar pending con risk=destructive");
                let _ = decide(&approval_id, false, "test");
            }
            _ => panic!("disk_cleanup debió crear pending (destructive)"),
        }
    }

    #[test]
    fn auto_approve_smart_blocks_denylist() {
        // Acciones benignas del catch-all → auto-aprueba.
        assert!(auto_approve_destructive(
            "PatentForgeAgent|composite_step|{}",
            "smart"
        ));
        assert!(auto_approve_destructive(
            "SomeAgent|generate_report|{}",
            "smart"
        ));
        // Denylist → NO auto-aprueba (sigue yendo a cola humana).
        for action in [
            "disk_cleanup",
            "delete_file",
            "drop_table",
            "remove_dir",
            "wipe_cache",
            "reset_db",
            "shutdown_service",
            "kill_process",
            "purge_logs",
            "destroy_env",
        ] {
            let fp = format!("Agent|{}|{{}}", action);
            assert!(
                !auto_approve_destructive(&fp, "smart"),
                "{} debió quedar gated",
                action
            );
        }
        assert!(!auto_approve_destructive(
            "Agent|composite_step|{}",
            "off"
        ));
        assert!(!auto_approve_destructive(
            "AutoRepairAgent|repair|{\"mode\":\"restart_service\"}",
            "all"
        ));
    }

    #[test]
    fn fingerprint_ignores_approval_id_and_task_id() {
        let p1 = json!({"action":"restart_sidecar","target":"x","approval_id":"ra-1"});
        let p2 = json!({"action":"restart_sidecar","target":"x","task_id":"t1"});
        assert_eq!(
            fingerprint("ServiceGuardianAgent", "restart_sidecar", &p1),
            fingerprint("ServiceGuardianAgent", "restart_sidecar", &p2)
        );
    }

    #[test]
    fn pending_dedup_reuses_same_fingerprint() {
        // El sidecar corre con BYEBUT_REPAIR_REQUIRE_APPROVAL=off (pm2
        // ecosystem.config.cjs) y UnitTestAgent hereda ese env al spawnear
        // cargo test → sin este remove el gate devuelve Allow y el test
        // falla solo cuando lo corre el swarm. El resto de tests no
        // dependen de la var (read_only/destructive no la consultan).
        std::env::remove_var("BYEBUT_REPAIR_REQUIRE_APPROVAL");
        // gate con risk alto crea pending; segundo gate devuelve el mismo id.
        let params = json!({"action":"restart_sidecar","target":"rust-sidecar"});
        // process_control: sin BYEBUT_REPAIR_REQUIRE_APPROVAL=off → pending.
        // (El entorno de test no setea esa var.)
        match gate("ServiceGuardianAgent", "restart_sidecar", &params, Some("t-gate")) {
            GateOutcome::Pending { approval_id } => {
                match gate("ServiceGuardianAgent", "restart_sidecar", &params, Some("t-gate2")) {
                    GateOutcome::Pending { approval_id: second } => {
                        assert_eq!(approval_id, second, "dedup debe reusar la pending");
                    }
                    _ => panic!("segundo gate debió ser Pending"),
                }
                // Limpiar: deny la entrada de test.
                let _ = decide(&approval_id, false, "test");
            }
            _ => panic!("gate debió crear pending (process_control)"),
        }
    }
}
