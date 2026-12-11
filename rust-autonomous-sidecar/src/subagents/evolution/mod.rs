//! Evolution Ledger — gobernanza de la auto-mejora de la plataforma.
//!
//! No es un agente: es el registro gobernado de propuestas de evolución
//! del sistema (skills, rules, routing, topología del swarm, config del
//! harness, poda de memoria). Cierra el loop
//! OBSERVAR → PROPONER → DEBATIR → VERIFICAR → GOBERNAR → APRENDER:
//!
//! - **PROPONER**: cualquier agente o humano crea una propuesta
//!   (`POST /api/v1/subagents/evolution/proposals`). El
//!   ImprovementDiscoveryAgent ya emite señales del mismo tipo.
//! - **DEBATIR/VERIFICAR**: `POST .../proposals/{id}/debate` ejecuta un
//!   dúo proposer↔verifier real (Duo Engine) sobre la propuesta — el
//!   veredicto es determinista (tools, no otro LLM opinando).
//! - **GOBERNAR**: `POST .../proposals/{id}/decision` exige decisión
//!   humana (`approve`/`reject`/`applied`/`rollback`). Nada se aplica
//!   solo — `BYEBUT_EVOLUTION=off` es el kill-switch global.
//! - **AUDITAR**: cada transición emite un evento Nervio
//!   `custom:evolution:*` (médula :8080) y una línea en
//!   `.agents/data/evolution_traces.jsonl`.
//!
//! Alcance honesto del MVP: el ledger **gobierna** la evolución; la
//! mutación real del artefacto (skill/rule/route) sigue pasando por los
//! canales existentes (PatchAgent, edición manual, missions). `applied`
//! es una marca de ledger con `applied_at` + actor, no una escritura
//! automática — el auto-deploy queda como fase 2 detrás del mismo gate.
//!
//! Config:
//! - `BYEBUT_EVOLUTION` — "off"/"0"/"false" desactiva (default: on).
//! - `BYEBUT_EVOLUTION_DIR` — override del dir de datos
//!   (default `.agents/data/evolution/`).
//!
//! ## Hash-chain del trace log (Alloy G1 — confianza verificable)
//!
//! Cada línea de `evolution_traces.jsonl` lleva `chain_seq`, `chain_prev`
//! y `chain_hash` (BLAKE3, `rust_shared_modules::common::HashChain`)
//! calculados sobre el JSON de la traza SIN esos campos — una sola fuente
//! de verdad, atómica por línea. El estado en memoria es una `HashChain`
//! por path (lazy, reconstruida desde el archivo); `verify_traces()`
//! relee el jsonl y recomputa todo.
//!
//! **Backward compat**: las líneas viejas sin campos chain son "legacy" —
//! NO se encadenan y `verify_traces()` cubre solo la sección chainada
//! (que arranca con genésis propio en la primera línea nueva).
//!
//! **Anclaje de head (alloy 4c+)**: cada append escribe además
//! `evolution_traces.jsonl.head` (`{head, seq, at}`) y `verify_traces()`
//! lo contrasta con la cadena recomputada — un truncado de cola cambia
//! el head y ahora SE DETECTA (antes era el límite honesto). Límite
//! residual: el `.head` vive en el mismo dir — reescribir ambos archivos
//! sigue siendo posible; copiar/anclar el `.head` fuera del proceso lo
//! cierra. Lo que sí se detecta siempre: mutación de payload, reorden,
//! borrado interno, alteración de campos chain y truncado de cola.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

use rust_shared_modules::common::{CodeArtifact, HashChain};

use super::{nervio_hook, SubagentResult};

/// Kinds de artefacto evolucionable — el objeto de evolución es la
/// plataforma entera, no un agente suelto.
pub const EVOLUTION_KINDS: &[&str] = &[
    "skill_patch",
    "rule_update",
    "routing_change",
    "agent_spawn",
    "harness_config",
    "memory_prune",
    "doc_update",
    "code_improvement",
    "test_coverage",
];

/// Pares de dúo válidos para debatir propuestas (subset de DUO_PAIRS —
/// los que verifican con tools sobre el repo, no sobre código generado).
pub const DEBATE_PAIRS: &[&str] = &["plan-verify", "analysis-duo", "security-duo"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProposalStatus {
    /// Creada, sin debate todavía.
    Proposed,
    /// Debate en curso (transitorio — se persiste por si el proceso muere).
    Debating,
    /// Debate completo; `debate.final_verdict` tiene el resultado.
    /// SIEMPRE pasa por decisión humana — el veredicto informa, no decide.
    AwaitingApproval,
    /// Humano aprobó; elegible para `applied`.
    Approved,
    /// Humano rechazó (o el debate fue `reject` y se cerró).
    Rejected,
    /// Marcada como aplicada (la mutación real ya ocurrió por el canal
    /// correspondiente — el ledger solo registra).
    Applied,
    /// Revertida después de `applied`.
    RolledBack,
}

impl ProposalStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Proposed => "proposed",
            Self::Debating => "debating",
            Self::AwaitingApproval => "awaiting_approval",
            Self::Approved => "approved",
            Self::Rejected => "rejected",
            Self::Applied => "applied",
            Self::RolledBack => "rolled_back",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        Some(match s {
            "proposed" => Self::Proposed,
            "debating" => Self::Debating,
            "awaiting_approval" => Self::AwaitingApproval,
            "approved" => Self::Approved,
            "rejected" => Self::Rejected,
            "applied" => Self::Applied,
            "rolled_back" => Self::RolledBack,
            _ => return None,
        })
    }
}

/// Una propuesta de evolución de la plataforma.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvolutionProposal {
    pub id: String,
    /// Uno de `EVOLUTION_KINDS`.
    pub kind: String,
    pub title: String,
    pub rationale: String,
    /// Evidencia que motiva la propuesta (URLs, paths, métricas, trace ids).
    #[serde(default)]
    pub evidence: Vec<String>,
    /// Artefacto objetivo: paths/skills/rules/agent a tocar.
    #[serde(default)]
    pub target: Value,
    /// Payload tipado código-como-dato (alloy 5b): RulePatch /
    /// FsmTransition / DepEdge / Opaque. `None` en propuestas viejas
    /// y en kinds que siguen yendo por `target` libre.
    #[serde(default)]
    pub artifact: Option<CodeArtifact>,
    /// Quién la propuso: "human", nombre de agente, o "improvement_discovery".
    #[serde(default)]
    pub proposed_by: String,
    /// Par de dúo para el debate (default `plan-verify`).
    #[serde(default)]
    pub duo_pair: Option<String>,
    /// Overrides opcionales del dúo (proposer/verifiers explícitos).
    #[serde(default)]
    pub duo_proposer: Option<String>,
    #[serde(default)]
    pub duo_verifiers: Vec<String>,
    pub status: ProposalStatus,
    /// Resultado del debate: {final_verdict, rounds_run, trace_path, duo_task_id, ...}
    #[serde(default)]
    pub debate: Option<Value>,
    /// Decisión humana: {decision, note, actor, at}
    #[serde(default)]
    pub decision: Option<Value>,
    #[serde(default)]
    pub applied_at: Option<String>,
    /// Suma de execution_time_ms de los debates (costo computacional del ciclo).
    #[serde(default)]
    pub compute_ms: u64,
    pub created_at: String,
    pub updated_at: String,
}

/// Payload de creación (POST /proposals).
#[derive(Debug, Deserialize)]
pub struct CreateProposalRequest {
    pub kind: String,
    pub title: String,
    #[serde(default)]
    pub rationale: String,
    #[serde(default)]
    pub evidence: Vec<String>,
    #[serde(default)]
    pub target: Value,
    /// Artefacto tipado opcional (code-as-data). Si viene, queda
    /// persistido en la propuesta y viaja en GET /proposals/{id}.
    #[serde(default)]
    pub artifact: Option<CodeArtifact>,
    #[serde(default)]
    pub proposed_by: Option<String>,
    #[serde(default)]
    pub duo_pair: Option<String>,
    #[serde(default)]
    pub duo_proposer: Option<String>,
    #[serde(default)]
    pub duo_verifiers: Vec<String>,
}

/// Payload de decisión (POST /proposals/{id}/decision).
#[derive(Debug, Deserialize)]
pub struct DecisionRequest {
    /// "approve" | "reject" | "applied" | "rollback"
    pub decision: String,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub actor: Option<String>,
}

// ─── Kill-switch y paths ───────────────────────────────────────────────

pub fn evolution_disabled() -> bool {
    matches!(
        std::env::var("BYEBUT_EVOLUTION")
            .map(|v| v.trim().to_lowercase())
            .unwrap_or_default()
            .as_str(),
        "off" | "0" | "false" | "no"
    )
}

fn repo_root() -> PathBuf {
    std::fs::canonicalize(
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."),
    )
    .unwrap_or_else(|_| std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."))
}

/// `.agents/data/evolution/` — un JSON por propuesta.
pub fn data_dir() -> PathBuf {
    if let Ok(dir) = std::env::var("BYEBUT_EVOLUTION_DIR") {
        if !dir.trim().is_empty() {
            return PathBuf::from(dir);
        }
    }
    repo_root().join(".agents").join("data").join("evolution")
}

/// `.agents/data/evolution_traces.jsonl` — transiciones append-only.
pub fn traces_jsonl_path() -> PathBuf {
    repo_root()
        .join(".agents")
        .join("data")
        .join("evolution_traces.jsonl")
}

fn proposal_path(id: &str) -> PathBuf {
    data_dir().join(format!("{}.json", sanitize_id(id)))
}

fn sanitize_id(id: &str) -> String {
    id.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .take(128)
        .collect()
}

fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339()
}

// ─── Persistencia ──────────────────────────────────────────────────────

fn save_proposal(p: &EvolutionProposal) -> Result<(), String> {
    let dir = data_dir();
    std::fs::create_dir_all(&dir).map_err(|e| format!("mkdir {}: {e}", dir.display()))?;
    let path = proposal_path(&p.id);
    let body = serde_json::to_string_pretty(p).map_err(|e| e.to_string())?;
    std::fs::write(&path, body).map_err(|e| format!("write {}: {e}", path.display()))
}

fn load_proposal(id: &str) -> Result<EvolutionProposal, String> {
    let path = proposal_path(id);
    let body = std::fs::read_to_string(&path)
        .map_err(|_| format!("EVOLUTION_NOT_FOUND: propuesta '{id}' no existe"))?;
    serde_json::from_str(&body).map_err(|e| format!("EVOLUTION_CORRUPT: {e}"))
}

// ─── Hash-chain del trace log (Alloy G1) ───────────────────────────────
//
// Cada línea encadenada lleva `chain_seq`/`chain_prev`/`chain_hash`
// (hex BLAKE3) calculados sobre el JSON de la traza SIN esos campos.
// La cadena se reconstruye desde el archivo en CADA append — cachearla
// en memoria dejaba un head stale cuando el jsonl era truncado/rewound
// por fuera del proceso (rollback, restore) y producía forks.

const CHAIN_SEQ: &str = "chain_seq";
const CHAIN_PREV: &str = "chain_prev";
const CHAIN_HASH: &str = "chain_hash";
const CHAIN_FIELDS: [&str; 3] = [CHAIN_SEQ, CHAIN_PREV, CHAIN_HASH];

fn hex_lower(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        s.push(HEX[(b >> 4) as usize] as char);
        s.push(HEX[(b & 0x0f) as usize] as char);
    }
    s
}

/// Payload hasheado: el JSON canónico de la traza sin campos chain.
/// Misma transformación en append y en verify → bytes idénticos.
fn trace_payload(entry: &Value) -> String {
    let mut body = entry.clone();
    if let Some(obj) = body.as_object_mut() {
        for k in CHAIN_FIELDS {
            obj.remove(k);
        }
    }
    serde_json::to_string(&body).unwrap_or_default()
}

fn is_chained_line(v: &Value) -> bool {
    v.as_object()
        .map(|o| CHAIN_FIELDS.iter().any(|k| o.contains_key(*k)))
        .unwrap_or(false)
}

/// Relee el archivo y devuelve las líneas chainadas con sus campos.
/// Líneas legacy (sin campos chain) se saltean; JSON inválido → Err.
fn scan_chained_traces(path: &Path) -> Result<Vec<(usize, Value)>, String> {
    let body = match std::fs::read_to_string(path) {
        Ok(b) => b,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(format!("read {}: {e}", path.display())),
    };
    let mut out = Vec::new();
    for (idx, line) in body.lines().enumerate() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let v: Value = serde_json::from_str(line).map_err(|e| {
            format!("{}:{}: JSON inválido: {e}", path.display(), idx + 1)
        })?;
        if is_chained_line(&v) {
            out.push((idx + 1, v));
        }
    }
    Ok(out)
}

/// Reconstruye la HashChain desde el archivo (solo sección chainada).
/// Tolerante: líneas corruptas/no-JSON se saltean — el head se deriva
/// solo de los payloads, los campos almacenados se validan en verify.
fn load_trace_chain(path: &Path) -> HashChain {
    let mut chain = HashChain::new();
    let Ok(body) = std::fs::read_to_string(path) else {
        return chain;
    };
    for line in body.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let Ok(v) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        if is_chained_line(&v) {
            chain.append(trace_payload(&v).into_bytes());
        }
    }
    chain
}

/// Sidecar del head anclado: `<traces>.head` — JSON `{head, seq, at}`.
/// Se escribe tras cada append exitoso y `verify_traces` lo contrasta
/// con la cadena recomputada: un truncado de cola cambia el head ⇒ la
/// verificación falla aunque la cadena interna quede consistente.
/// Límite honesto: el anchor vive en el mismo directorio — un atacante
/// que reescriba AMBOS archivos sigue sin detectarse; el valor es que
/// el `.head` puede copiarse/anclarse fuera del proceso (git, backup,
/// notarización) y que la truncación "barata" (solo el jsonl) muere.
fn head_anchor_path(path: &Path) -> PathBuf {
    let mut s = path.as_os_str().to_os_string();
    s.push(".head");
    PathBuf::from(s)
}

/// Contrasta `<path>.head` (si existe) con la cadena recomputada.
/// `Ok(())` = coincide o no hay anchor (archivos pre-feature).
fn check_head_anchor(path: &Path, chain: &HashChain) -> Result<(), String> {
    let anchor = head_anchor_path(path);
    let body = match std::fs::read_to_string(&anchor) {
        Ok(b) => b,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(format!("read {}: {e}", anchor.display())),
    };
    let v: Value = serde_json::from_str(&body)
        .map_err(|e| format!("{}: anchor JSON inválido: {e}", anchor.display()))?;
    let a_head = v.get("head").and_then(|x| x.as_str()).unwrap_or("");
    let a_seq = v.get("seq").and_then(|x| x.as_u64()).unwrap_or(0);
    if a_head != hex_lower(&chain.head()) || a_seq != chain.len() as u64 {
        return Err(format!(
            "{}: head anchor no coincide con la cadena — trazas truncadas en cola o anchor corrupto",
            anchor.display()
        ));
    }
    Ok(())
}

/// Escribe el anchor tras un append confirmado.
fn write_head_anchor(path: &Path, chain: &HashChain) {
    let anchor = head_anchor_path(path);
    let body = json!({
        "head": hex_lower(&chain.head()),
        "seq": chain.len(),
        "at": now_iso(),
    });
    if let Some(parent) = anchor.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Err(e) = std::fs::write(&anchor, serde_json::to_string(&body).unwrap_or_default()) {
        tracing::debug!("evolution head anchor write failed: {e}");
    }
}

/// Relee el archivo, recomputa la cadena y exige que los campos chain de
/// cada línea coincidan con el entry recalculado. Devuelve (cadena, nº de
/// líneas chainadas verificadas).
fn verified_trace_chain(path: &Path) -> Result<(HashChain, usize), String> {
    let chained = scan_chained_traces(path)?;
    let mut chain = HashChain::new();
    for (line_no, v) in &chained {
        let obj = v.as_object().unwrap();
        let stored_seq = obj
            .get(CHAIN_SEQ)
            .and_then(|x| x.as_u64())
            .ok_or_else(|| format!("{}:{line_no}: {CHAIN_SEQ} inválido", path.display()))?;
        let stored_prev = obj
            .get(CHAIN_PREV)
            .and_then(|x| x.as_str())
            .ok_or_else(|| format!("{}:{line_no}: {CHAIN_PREV} inválido", path.display()))?;
        let stored_hash = obj
            .get(CHAIN_HASH)
            .and_then(|x| x.as_str())
            .ok_or_else(|| format!("{}:{line_no}: {CHAIN_HASH} inválido", path.display()))?;
        let e = chain.append(trace_payload(v).into_bytes());
        if e.seq != stored_seq
            || hex_lower(&e.prev_hash) != stored_prev
            || hex_lower(&e.hash) != stored_hash
        {
            return Err(format!(
                "{}:{line_no}: hash-chain roto — payload mutado, línea reordenada/borrada o campos chain alterados",
                path.display()
            ));
        }
    }
    Ok((chain, chained.len()))
}

/// Verifica el hash-chain del evolution ledger: relee el jsonl y recomputa
/// BLAKE3 sobre cada línea chainada. Detecta mutación de payload, reorden,
/// borrado interno, alteración de `chain_*` y — vía `<path>.head` —
/// truncado de cola (anchor escrito en cada append). Cubre SOLO la
/// sección chainada — las líneas legacy previas quedan fuera (genésis
/// propio). El anchor es same-dir: reescribir jsonl+head juntos sigue
/// siendo posible; anclar el `.head` fuera del proceso lo cierra.
pub fn verify_traces() -> Result<(), String> {
    verify_traces_at(&traces_jsonl_path())
}

/// Igual que [`verify_traces`] pero sobre un path arbitrario (tests).
fn verify_traces_at(path: &Path) -> Result<(), String> {
    let (chain, _n) = verified_trace_chain(path)?;
    check_head_anchor(path, &chain)
}

/// Reencadena el ledger completo (migración/repair): mantiene el orden de
/// las líneas y TODOS los payloads intactos, pero recalcula `chain_seq`/
/// `chain_prev`/`chain_hash` de forma secuencial sobre una cadena nueva.
/// Las líneas legacy (sin campos chain) se copian verbatim. Antes de
/// escribir guarda copia en `<path>.pre-rechain-<ts>` y al final reescribe
/// el anchor `.head`. Devuelve (líneas legacy, líneas reencadenadas).
///
/// Cuándo usarla: el ledger quedó con fork por escritura concurrente o
/// restore externo (seq duplicados / prevs fantasma) y ya no verifica.
/// NO usar para "arreglar" mutaciones de payload — eso es evidencia de
/// tampering y debe investigarse, no recadenarse.
pub fn rechain_traces() -> Result<(usize, usize), String> {
    rechain_traces_at(&traces_jsonl_path())
}

fn rechain_traces_at(path: &Path) -> Result<(usize, usize), String> {
    let body = std::fs::read_to_string(path)
        .map_err(|e| format!("read {}: {e}", path.display()))?;

    // Fase 1: parsear y separar legacy vs chained (en orden).
    let mut legacy: usize = 0;
    let mut chained: Vec<Value> = Vec::new();
    for (idx, line) in body.lines().enumerate() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let v: Value = serde_json::from_str(line)
            .map_err(|e| format!("{}:{}: JSON inválido: {e}", path.display(), idx + 1))?;
        if is_chained_line(&v) {
            chained.push(v);
        } else {
            legacy += 1;
        }
    }
    if chained.is_empty() {
        return Ok((legacy, 0));
    }

    // Fase 2: backup + reencadenar. El payload hasheado es el objeto sin
    // campos chain — idéntico al que usó append/verify.
    let stamp = chrono::Utc::now().format("%Y%m%dT%H%M%SZ");
    let backup = path.with_file_name(format!(
        "{}.pre-rechain-{}",
        path.file_name().unwrap_or_default().to_string_lossy(),
        stamp
    ));
    std::fs::copy(path, &backup)
        .map_err(|e| format!("backup {}: {e}", backup.display()))?;

    let mut chain = HashChain::new();
    let mut out_lines: Vec<String> = Vec::new();
    let mut inserted_marker = false;
    for raw in body.lines() {
        let line = raw.trim();
        if line.is_empty() {
            continue;
        }
        let v: Value = match serde_json::from_str(line) {
            Ok(v) => v,
            Err(_) => continue, // líneas no-JSON: skip (verify también falla ahí)
        };
        if !is_chained_line(&v) {
            out_lines.push(serde_json::to_string(&v).unwrap_or_default());
            continue;
        }
        if !inserted_marker {
            out_lines.push(
                json!({
                    "at": now_iso(),
                    "event": "ledger_rechain",
                    "note": format!(
                        "hash-chain reencadenada (fork/restore repair). Original en {}",
                        backup.display()
                    ),
                })
                .to_string(),
            );
            inserted_marker = true;
        }
        let mut obj = v.as_object().cloned().unwrap_or_default();
        for k in CHAIN_FIELDS {
            obj.remove(k);
        }
        let payload_v = Value::Object(obj);
        let ce = chain.append(trace_payload(&payload_v).into_bytes());
        let mut line_v = payload_v.clone();
        if let Some(o) = line_v.as_object_mut() {
            o.insert(CHAIN_SEQ.to_string(), json!(ce.seq));
            o.insert(CHAIN_PREV.to_string(), json!(hex_lower(&ce.prev_hash)));
            o.insert(CHAIN_HASH.to_string(), json!(hex_lower(&ce.hash)));
        }
        out_lines.push(serde_json::to_string(&line_v).unwrap_or_default());
    }

    // Escritura atómica-ish: tmp + rename.
    let tmp = path.with_extension("jsonl.rechain-tmp");
    {
        use std::io::Write;
        let mut f = std::fs::File::create(&tmp)
            .map_err(|e| format!("create {}: {e}", tmp.display()))?;
        for l in &out_lines {
            writeln!(f, "{l}").map_err(|e| format!("write {}: {e}", tmp.display()))?;
        }
    }
    std::fs::rename(&tmp, path).map_err(|e| format!("rename {}: {e}", path.display()))?;
    write_head_anchor(path, &chain);

    // Verificación post-repair: debe pasar limpia.
    verified_trace_chain(path)?;
    check_head_anchor(path, &chain)?;
    Ok((legacy, chained.len()))
}

/// Info del chain para status_report: verify + nº de entradas + head hex
/// + estado del anchor externo.
fn trace_chain_status() -> Value {
    let path = traces_jsonl_path();
    match verified_trace_chain(&path) {
        Ok((chain, n)) => match check_head_anchor(&path, &chain) {
            Ok(()) => json!({
                "verify": "ok",
                "entries": n,
                "head": hex_lower(&chain.head()),
                "head_anchor": "ok",
            }),
            Err(e) => json!({
                "verify": "error",
                "entries": n,
                "head": hex_lower(&chain.head()),
                "head_anchor": "mismatch",
                "error": e,
            }),
        },
        Err(e) => json!({"verify": "error", "error": e}),
    }
}

fn write_trace_line(path: &Path, entry: &Value) -> bool {
    match std::fs::OpenOptions::new().create(true).append(true).open(path) {
        Ok(mut f) => {
            use std::io::Write;
            match writeln!(f, "{}", serde_json::to_string(entry).unwrap_or_default()) {
                Ok(()) => true,
                Err(e) => {
                    tracing::debug!("evolution trace write failed: {e}");
                    false
                }
            }
        }
        Err(e) => {
            tracing::debug!("evolution trace open failed: {e}");
            false
        }
    }
}

fn append_trace_at(path: &Path, entry: &Value) {
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    // Solo los objetos JSON pueden llevar campos chain; el resto se
    // escribe como línea legacy (sin encadenar, verify la saltea).
    if !entry.is_object() {
        let _ = write_trace_line(path, entry);
        return;
    }
    let payload = trace_payload(entry);
    // La cadena se relee del archivo en cada append (el archivo es la
    // fuente de verdad). Un head cacheado quedaba stale tras un rollback
    // o restore externo → forks con seq duplicado y prevs fantasma.
    let mut chain = load_trace_chain(path);
    let ce = chain.append(payload.into_bytes());
    let mut line = entry.clone();
    if let Some(obj) = line.as_object_mut() {
        obj.insert(CHAIN_SEQ.to_string(), json!(ce.seq));
        obj.insert(CHAIN_PREV.to_string(), json!(hex_lower(&ce.prev_hash)));
        obj.insert(CHAIN_HASH.to_string(), json!(hex_lower(&ce.hash)));
    }
    if write_trace_line(path, &line) {
        write_head_anchor(path, &chain);
    }
}

fn append_trace(entry: &Value) {
    append_trace_at(&traces_jsonl_path(), entry);
}

/// Evento Nervio fire-and-forget por transición del ledger.
fn emit_nervio(kind: &str, proposal: &EvolutionProposal, extra: Value) {
    let note = json!({
        "proposal_id": proposal.id,
        "kind": proposal.kind,
        "title": proposal.title,
        "status": proposal.status.as_str(),
        "proposed_by": proposal.proposed_by,
        "extra": extra,
    });
    let payload = json!({
        "from": "hook:autonomous",
        "kind": format!("custom:evolution:{}", kind),
        "task": proposal.id,
        "paths": [],
        "note": serde_json::to_string(&note).unwrap_or_default(),
    });
    // Sin runtime Tokio (tests síncronos) el evento se saltea — la
    // telemetría nunca debe romper el ledger.
    let Ok(handle) = tokio::runtime::Handle::try_current() else {
        return;
    };
    handle.spawn(async move {
        if let Err(e) = nervio_hook::post_event(payload).await {
            tracing::debug!("evolution ledger: nervio event failed (non-blocking): {}", e);
        }
    });
}

fn touch(p: &mut EvolutionProposal) {
    p.updated_at = now_iso();
}

// ─── API del ledger ────────────────────────────────────────────────────

/// Crea una propuesta. Valida kind contra EVOLUTION_KINDS y duo_pair
/// contra DEBATE_PAIRS (si viene).
pub fn create_proposal(req: CreateProposalRequest) -> Result<EvolutionProposal, String> {
    let kind = req.kind.trim().to_string();
    if !EVOLUTION_KINDS.contains(&kind.as_str()) {
        return Err(format!(
            "EVOLUTION_SPEC: kind '{kind}' inválido — válidos: {}",
            EVOLUTION_KINDS.join(", ")
        ));
    }
    if req.title.trim().is_empty() {
        return Err("EVOLUTION_SPEC: title vacío".to_string());
    }
    if let Some(pair) = req.duo_pair.as_deref() {
        if !DEBATE_PAIRS.contains(&pair) {
            return Err(format!(
                "EVOLUTION_SPEC: duo_pair '{pair}' no permitido para evolución — válidos: {}",
                DEBATE_PAIRS.join(", ")
            ));
        }
    }
    let now = now_iso();
    let proposal = EvolutionProposal {
        id: uuid::Uuid::new_v4().to_string(),
        kind,
        title: req.title.trim().to_string(),
        rationale: req.rationale,
        evidence: req.evidence,
        target: req.target,
        artifact: req.artifact,
        proposed_by: req
            .proposed_by
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "human".to_string()),
        duo_pair: req.duo_pair,
        duo_proposer: req.duo_proposer,
        duo_verifiers: req.duo_verifiers,
        status: ProposalStatus::Proposed,
        debate: None,
        decision: None,
        applied_at: None,
        compute_ms: 0,
        created_at: now.clone(),
        updated_at: now,
    };
    save_proposal(&proposal)?;
    append_trace(&json!({
        "event": "proposed",
        "proposal_id": proposal.id,
        "kind": proposal.kind,
        "title": proposal.title,
        "proposed_by": proposal.proposed_by,
        "at": proposal.created_at,
    }));
    emit_nervio("proposed", &proposal, json!({}));
    Ok(proposal)
}

pub fn get_proposal(id: &str) -> Result<EvolutionProposal, String> {
    load_proposal(id)
}

pub fn list_proposals(status: Option<&str>) -> Result<Vec<EvolutionProposal>, String> {
    let dir = data_dir();
    let mut out = Vec::new();
    let entries = match std::fs::read_dir(&dir) {
        Ok(e) => e,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(out),
        Err(e) => return Err(format!("readdir {}: {e}", dir.display())),
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        if let Ok(body) = std::fs::read_to_string(&path) {
            if let Ok(p) = serde_json::from_str::<EvolutionProposal>(&body) {
                if let Some(s) = status {
                    if p.status.as_str() != s {
                        continue;
                    }
                }
                out.push(p);
            }
        }
    }
    out.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(out)
}

/// Marca la propuesta como `debating` antes de lanzar el dúo.
pub fn begin_debate(id: &str) -> Result<EvolutionProposal, String> {
    let mut p = load_proposal(id)?;
    match p.status {
        ProposalStatus::Proposed | ProposalStatus::AwaitingApproval => {}
        _ => {
            return Err(format!(
                "EVOLUTION_STATE: no se puede debatir desde estado '{}'",
                p.status.as_str()
            ))
        }
    }
    p.status = ProposalStatus::Debating;
    touch(&mut p);
    save_proposal(&p)?;
    Ok(p)
}

/// Registra el resultado del dúo y pasa a `awaiting_approval`.
/// `debate` es el `result` del SubagentResult del dúo (final_verdict,
/// rounds, trace_path, ...). El veredicto informa a la decisión humana;
/// NUNCA aplica nada por sí solo.
pub fn record_debate(
    id: &str,
    debate_task_id: &str,
    debate: Value,
    compute_ms: u64,
) -> Result<EvolutionProposal, String> {
    let mut p = load_proposal(id)?;
    if p.status != ProposalStatus::Debating {
        return Err(format!(
            "EVOLUTION_STATE: debate '{}' llegó pero la propuesta está en '{}'",
            debate_task_id,
            p.status.as_str()
        ));
    }
    let verdict = debate
        .get("final_verdict")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown")
        .to_string();
    let mut record = debate;
    if let Some(obj) = record.as_object_mut() {
        obj.insert("duo_task_id".to_string(), json!(debate_task_id));
        obj.insert("verdict_at".to_string(), json!(now_iso()));
    }
    p.debate = Some(record);
    p.compute_ms += compute_ms;
    p.status = ProposalStatus::AwaitingApproval;
    touch(&mut p);
    save_proposal(&p)?;
    append_trace(&json!({
        "event": "debated",
        "proposal_id": p.id,
        "verdict": verdict,
        "duo_task_id": debate_task_id,
        "compute_ms": compute_ms,
        "at": now_iso(),
    }));
    emit_nervio("debated", &p, json!({"verdict": verdict}));
    Ok(p)
}

/// Si el debate no llegó a correrse (error de spec, sidecar caído),
/// devuelve la propuesta a `proposed` con el error registrado.
pub fn abort_debate(id: &str, error: &str) -> Result<(), String> {
    let mut p = load_proposal(id)?;
    if p.status != ProposalStatus::Debating {
        return Ok(());
    }
    p.status = ProposalStatus::Proposed;
    p.debate = Some(json!({"error": error, "at": now_iso()}));
    touch(&mut p);
    save_proposal(&p)?;
    append_trace(&json!({
        "event": "debate_aborted",
        "proposal_id": p.id,
        "error": error,
        "at": now_iso(),
    }));
    Ok(())
}

/// Decisión humana sobre la propuesta. Transiciones válidas:
/// - approve:  awaiting_approval|debating? → approved  (debating NO: esperar el veredicto)
/// - reject:   cualquier estado no terminal → rejected
/// - applied:  approved → applied (marca; la mutación real es externa)
/// - rollback: applied → rolled_back
pub fn record_decision(id: &str, req: DecisionRequest) -> Result<EvolutionProposal, String> {
    let mut p = load_proposal(id)?;
    let decision = req.decision.trim().to_lowercase();
    let actor = req
        .actor
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "human".to_string());
    let at = now_iso();

    let allowed = match decision.as_str() {
        "approve" => matches!(p.status, ProposalStatus::AwaitingApproval),
        "reject" => !matches!(
            p.status,
            ProposalStatus::Applied | ProposalStatus::RolledBack | ProposalStatus::Rejected
        ),
        "applied" => p.status == ProposalStatus::Approved,
        "rollback" => p.status == ProposalStatus::Applied,
        other => return Err(format!("EVOLUTION_SPEC: decision '{other}' inválida — approve|reject|applied|rollback")),
    };
    if !allowed {
        return Err(format!(
            "EVOLUTION_STATE: no se puede '{}' desde estado '{}'",
            decision,
            p.status.as_str()
        ));
    }

    p.status = match decision.as_str() {
        "approve" => ProposalStatus::Approved,
        "reject" => ProposalStatus::Rejected,
        "applied" => {
            p.applied_at = Some(at.clone());
            ProposalStatus::Applied
        }
        _ => ProposalStatus::RolledBack,
    };
    p.decision = Some(json!({
        "decision": decision,
        "note": req.note,
        "actor": actor,
        "at": at,
    }));
    touch(&mut p);
    save_proposal(&p)?;
    append_trace(&json!({
        "event": decision,
        "proposal_id": p.id,
        "actor": actor,
        "note": req.note,
        "at": now_iso(),
    }));
    emit_nervio(&format!("decision:{}", decision), &p, json!({"actor": actor}));
    Ok(p)
}

/// Reporte de estado del ledger: conteos por status/kind + costo
/// computacional acumulado de los debates.
pub fn status_report() -> Value {
    let proposals = list_proposals(None).unwrap_or_default();
    let mut by_status: serde_json::Map<String, Value> = serde_json::Map::new();
    let mut by_kind: serde_json::Map<String, Value> = serde_json::Map::new();
    let mut total_compute_ms: u64 = 0;
    for p in &proposals {
        let scount = by_status
            .get(p.status.as_str())
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        by_status.insert(p.status.as_str().to_string(), json!(scount + 1));
        let kcount = by_kind
            .get(&p.kind)
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        by_kind.insert(p.kind.clone(), json!(kcount + 1));
        total_compute_ms += p.compute_ms;
    }
    json!({
        "total": proposals.len(),
        "by_status": by_status,
        "by_kind": by_kind,
        "total_compute_ms": total_compute_ms,
        "kinds": EVOLUTION_KINDS,
        "debate_pairs": DEBATE_PAIRS,
        "disabled": evolution_disabled(),
        "storage": data_dir().display().to_string(),
        "traces_chain": trace_chain_status(),
        "governance": "ninguna propuesta se aplica sin decision humana (approve→applied); BYEBUT_EVOLUTION=off mata el ledger",
    })
}

// ─── Feed automático: ImprovementDiscoveryAgent → ledger ───────────────
//
// Cada scan exitoso del agente de descubrimiento produce `top_proposals`
// (cards rankeadas deterministas). Este hook las convierte en propuestas
// del ledger en estado `proposed` — nunca debated ni applied: el gate
// humano sigue intacto.
//
// Dedup: cada card lleva `pattern:{pattern_id}` en `evidence[0]`; si ya
// existe una propuesta con ese marker (en CUALQUIER estado, incl.
// rejected), no se re-crea — un reject humano no resucita en el próximo
// scan. `BYEBUT_EVOLUTION_FEED=off` desactiva; `BYEBUT_EVOLUTION_FEED_MAX`
// capea propuestas nuevas por ejecución (default 5);
// `BYEBUT_EVOLUTION_FEED_MIN_SCORE` filtra por score (default 0).

fn feed_enabled() -> bool {
    !matches!(
        std::env::var("BYEBUT_EVOLUTION_FEED")
            .map(|v| v.trim().to_lowercase())
            .unwrap_or_default()
            .as_str(),
        "off" | "0" | "false" | "no"
    )
}

fn feed_max() -> usize {
    std::env::var("BYEBUT_EVOLUTION_FEED_MAX")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(5)
        .min(20)
}

fn feed_min_score() -> u64 {
    std::env::var("BYEBUT_EVOLUTION_FEED_MIN_SCORE")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(0)
}

/// pattern_id del catálogo → kind del ledger.
fn kind_for_pattern(pattern_id: &str) -> &'static str {
    match pattern_id {
        "missing_tests" => "test_coverage",
        "env_var_undeclared" => "harness_config",
        "stale_docs" => "doc_update",
        _ => "code_improvement",
    }
}

/// ¿Ya existe una propuesta para este pattern_id? (marker en evidence)
fn pattern_already_proposed(pattern_id: &str, proposals: &[EvolutionProposal]) -> bool {
    let marker = format!("pattern:{}", pattern_id);
    proposals.iter().any(|p| {
        p.evidence
            .iter()
            .any(|e| e.trim() == marker)
    })
}

/// Hook post-ejecución: alimenta el ledger con las cards del scan.
/// Llamar desde el punto de convergencia del orchestrator junto a
/// battery_hook/learning_hook/nervio_hook. No bloquea: errores se loguean.
pub(crate) fn maybe_feed_discovery(agent_name: &str, result: &SubagentResult) {
    if agent_name != "ImprovementDiscoveryAgent" || !result.success {
        return;
    }
    if evolution_disabled() || !feed_enabled() {
        return;
    }
    let cards = result
        .result
        .get("top_proposals")
        .or_else(|| result.result.get("proposals"))
        .and_then(|v| v.as_array());
    let Some(cards) = cards else { return };
    if cards.is_empty() {
        return;
    }

    let existing = list_proposals(None).unwrap_or_default();
    let min_score = feed_min_score();
    let mut created = 0usize;

    for card in cards {
        if created >= feed_max() {
            break;
        }
        let pattern_id = card
            .get("pattern_id")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        if pattern_id.is_empty() || pattern_already_proposed(pattern_id, &existing) {
            continue;
        }
        let score = card.get("score").and_then(|v| v.as_u64()).unwrap_or(0);
        if score < min_score {
            continue;
        }
        let title = card
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or(pattern_id)
            .to_string();
        let description = card
            .get("description")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let predicted = card
            .get("predicted_effect")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let verify_with = card
            .get("verify_with")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        // Evidencia: marker de dedup + impacto + archivos de muestra.
        let mut evidence = vec![format!("pattern:{}", pattern_id)];
        if !predicted.is_empty() {
            evidence.push(format!("predicted_effect: {}", predicted));
        }
        if !verify_with.is_empty() {
            evidence.push(format!("verify_with: {}", verify_with));
        }
        if let Some(files) = card.get("files").and_then(|v| v.as_array()) {
            for f in files.iter().take(10).filter_map(|v| v.as_str()) {
                evidence.push(format!("file: {}", f));
            }
        }

        let req = CreateProposalRequest {
            kind: kind_for_pattern(pattern_id).to_string(),
            title: format!("[auto] {}", title),
            rationale: format!(
                "{}{}",
                description,
                if predicted.is_empty() {
                    String::new()
                } else {
                    format!(" Efecto predicho: {}.", predicted)
                }
            ),
            evidence,
            target: json!({
                "pattern_id": pattern_id,
                "score": score,
                "impact": card.get("impact"),
                "effort": card.get("effort"),
                "risk": card.get("risk"),
                "suggested_executor": card.get("suggested_executor"),
                "verify_with": card.get("verify_with"),
                "files": card.get("files").and_then(|v| v.as_array()).map(|a| {
                    a.iter().take(20).cloned().collect::<Vec<_>>()
                }),
                "source_task_id": result.task_id,
            }),
            artifact: None,
            proposed_by: Some("improvement_discovery".to_string()),
            duo_pair: None,
            duo_proposer: None,
            duo_verifiers: vec![],
        };

        match create_proposal(req) {
            Ok(p) => {
                created += 1;
                tracing::info!(
                    "evolution feed: proposal {} creada desde pattern {}",
                    p.id,
                    pattern_id
                );
            }
            Err(e) => {
                tracing::debug!("evolution feed: skip pattern {}: {}", pattern_id, e);
            }
        }
    }
    if created > 0 {
        tracing::info!("evolution feed: {} propuestas nuevas en el ledger", created);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    /// BYEBUT_EVOLUTION_DIR es global al proceso — los tests que lo
    /// mutan deben serializarse o se pisan entre threads.
    static ENV_LOCK: Mutex<()> = Mutex::new(());

    fn tmp_dir() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("evo-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn req() -> CreateProposalRequest {
        CreateProposalRequest {
            kind: "skill_patch".to_string(),
            title: "mejorar X".to_string(),
            rationale: "porque Y".to_string(),
            evidence: vec!["trace-123".to_string()],
            target: json!({"path": ".agents/skills/x/SKILL.md"}),
            artifact: None,
            proposed_by: Some("improvement_discovery".to_string()),
            duo_pair: Some("plan-verify".to_string()),
            duo_proposer: None,
            duo_verifiers: vec![],
        }
    }

    #[test]
    fn lifecycle_propose_debate_approve_apply() {
        let _guard = ENV_LOCK.lock().unwrap();
        let dir = tmp_dir();
        std::env::set_var("BYEBUT_EVOLUTION_DIR", dir.to_string_lossy().to_string());

        let p = create_proposal(req()).unwrap();
        assert_eq!(p.status, ProposalStatus::Proposed);

        // Debate desde proposed → debating → awaiting_approval
        begin_debate(&p.id).unwrap();
        let debated = record_debate(
            &p.id,
            "duo-task-1",
            json!({"final_verdict": "approve", "rounds_run": 1, "trace_path": ".agents/data/duo/x.json"}),
            1234,
        )
        .unwrap();
        assert_eq!(debated.status, ProposalStatus::AwaitingApproval);
        assert_eq!(debated.compute_ms, 1234);

        // approve → approved → applied → rollback
        let approved = record_decision(
            &p.id,
            DecisionRequest { decision: "approve".into(), note: None, actor: Some("byebu".into()) },
        )
        .unwrap();
        assert_eq!(approved.status, ProposalStatus::Approved);
        let applied = record_decision(
            &p.id,
            DecisionRequest { decision: "applied".into(), note: Some("patch aplicado".into()), actor: None },
        )
        .unwrap();
        assert_eq!(applied.status, ProposalStatus::Applied);
        assert!(applied.applied_at.is_some());
        let rolled = record_decision(
            &p.id,
            DecisionRequest { decision: "rollback".into(), note: None, actor: None },
        )
        .unwrap();
        assert_eq!(rolled.status, ProposalStatus::RolledBack);

        std::env::remove_var("BYEBUT_EVOLUTION_DIR");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn rejects_bad_kind_and_bad_pair() {
        let _guard = ENV_LOCK.lock().unwrap();
        let dir = tmp_dir();
        std::env::set_var("BYEBUT_EVOLUTION_DIR", dir.to_string_lossy().to_string());
        let mut r = req();
        r.kind = "nonsense".into();
        assert!(create_proposal(r).unwrap_err().contains("EVOLUTION_SPEC"));
        let mut r = req();
        r.duo_pair = Some("codegen-verify".into());
        assert!(create_proposal(r).unwrap_err().contains("EVOLUTION_SPEC"));
        std::env::remove_var("BYEBUT_EVOLUTION_DIR");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn feed_maps_patterns_and_dedups() {
        assert_eq!(kind_for_pattern("missing_tests"), "test_coverage");
        assert_eq!(kind_for_pattern("stale_docs"), "doc_update");
        assert_eq!(kind_for_pattern("unwrap_in_production"), "code_improvement");

        let p = EvolutionProposal {
            id: "x".into(),
            kind: "code_improvement".into(),
            title: "t".into(),
            rationale: String::new(),
            evidence: vec!["pattern:unwrap_in_production".into()],
            target: Value::Null,
            artifact: None,
            proposed_by: "improvement_discovery".into(),
            duo_pair: None,
            duo_proposer: None,
            duo_verifiers: vec![],
            status: ProposalStatus::Rejected,
            debate: None,
            decision: None,
            applied_at: None,
            compute_ms: 0,
            created_at: String::new(),
            updated_at: String::new(),
        };
        assert!(pattern_already_proposed("unwrap_in_production", &[p]));
        assert!(!pattern_already_proposed("missing_tests", &[]));
    }

    #[test]
    fn cannot_apply_without_approval() {
        let _guard = ENV_LOCK.lock().unwrap();
        let dir = tmp_dir();
        std::env::set_var("BYEBUT_EVOLUTION_DIR", dir.to_string_lossy().to_string());
        let p = create_proposal(req()).unwrap();
        let err = record_decision(
            &p.id,
            DecisionRequest { decision: "applied".into(), note: None, actor: None },
        )
        .unwrap_err();
        assert!(err.contains("EVOLUTION_STATE"));
        std::env::remove_var("BYEBUT_EVOLUTION_DIR");
        let _ = std::fs::remove_dir_all(&dir);
    }

    // ─── Hash-chain del trace log (Alloy G1) ──────────────────────────
    // Los tests usan append_trace_at/verify paths con archivos temp
    // únicos — no tocan el jsonl real ni dependen de env vars.

    fn trace_file() -> (PathBuf, PathBuf) {
        let dir = tmp_dir();
        let path = dir.join("evolution_traces.jsonl");
        (dir, path)
    }

    #[test]
    fn append_writes_chain_fields_and_verify_ok() {
        let (dir, path) = trace_file();
        append_trace_at(&path, &json!({"event": "proposed", "proposal_id": "t1"}));
        append_trace_at(&path, &json!({"event": "debated", "proposal_id": "t1", "verdict": "approve"}));

        let body = std::fs::read_to_string(&path).unwrap();
        let lines: Vec<&str> = body.lines().collect();
        assert_eq!(lines.len(), 2);
        let l0: Value = serde_json::from_str(lines[0]).unwrap();
        let l1: Value = serde_json::from_str(lines[1]).unwrap();
        assert_eq!(l0[CHAIN_SEQ], json!(0));
        assert_eq!(l1[CHAIN_SEQ], json!(1));
        assert_eq!(l0[CHAIN_PREV].as_str().unwrap().len(), 64);
        assert_eq!(l1[CHAIN_PREV], l0[CHAIN_HASH]);
        assert_ne!(l0[CHAIN_HASH], l1[CHAIN_HASH]);
        // El payload hasheado no incluye los campos chain.
        assert!(l0.get("event").is_some());

        assert!(verify_traces_at(&path).is_ok());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn tampered_payload_breaks_verify() {
        let (dir, path) = trace_file();
        append_trace_at(&path, &json!({"event": "proposed", "proposal_id": "t1", "title": "original"}));
        append_trace_at(&path, &json!({"event": "debated", "proposal_id": "t1"}));

        // Mutar el payload de la línea 0 manteniendo sus campos chain.
        let body = std::fs::read_to_string(&path).unwrap();
        let mut lines: Vec<String> = body.lines().map(|l| l.to_string()).collect();
        let mut v: Value = serde_json::from_str(&lines[0]).unwrap();
        v["title"] = json!("TAMPERED");
        lines[0] = serde_json::to_string(&v).unwrap();
        std::fs::write(&path, lines.join("\n") + "\n").unwrap();

        let err = verify_traces_at(&path).unwrap_err();
        assert!(err.contains("hash-chain roto"), "unexpected: {err}");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn reordered_chained_lines_break_verify() {
        let (dir, path) = trace_file();
        append_trace_at(&path, &json!({"event": "a"}));
        append_trace_at(&path, &json!({"event": "b"}));
        append_trace_at(&path, &json!({"event": "c"}));

        let body = std::fs::read_to_string(&path).unwrap();
        let mut lines: Vec<String> = body.lines().map(|l| l.to_string()).collect();
        lines.swap(0, 1);
        std::fs::write(&path, lines.join("\n") + "\n").unwrap();

        assert!(verify_traces_at(&path).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn tail_truncation_detected_by_head_anchor() {
        let (dir, path) = trace_file();
        append_trace_at(&path, &json!({"event": "a"}));
        append_trace_at(&path, &json!({"event": "b"}));
        append_trace_at(&path, &json!({"event": "c"}));
        assert!(verify_traces_at(&path).is_ok());
        assert!(head_anchor_path(&path).exists());

        // Truncar la última línea: la cadena interna queda consistente
        // (seq 0..1 válido) pero el head cambia → el anchor lo detecta.
        let body = std::fs::read_to_string(&path).unwrap();
        let lines: Vec<&str> = body.lines().collect();
        std::fs::write(&path, lines[..lines.len() - 1].join("\n") + "\n").unwrap();
        let err = verify_traces_at(&path).unwrap_err();
        assert!(err.contains("head anchor"), "unexpected: {err}");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn legacy_lines_are_skipped_by_chain_and_verify() {
        let (dir, path) = trace_file();
        // Archivo mixto: líneas legacy sin campos chain + nuevas encadenadas.
        std::fs::create_dir_all(dir.parent().unwrap()).unwrap();
        std::fs::write(
            &path,
            "{\"event\":\"proposed\",\"proposal_id\":\"old-1\"}\n{\"event\":\"debated\",\"proposal_id\":\"old-1\"}\n",
        )
        .unwrap();
        append_trace_at(&path, &json!({"event": "proposed", "proposal_id": "new-1"}));
        append_trace_at(&path, &json!({"event": "approve", "proposal_id": "new-1"}));

        // La primera línea chainada arranca en seq 0 con prev = genésis.
        let body = std::fs::read_to_string(&path).unwrap();
        let chained: Vec<&str> = body
            .lines()
            .filter(|l| l.contains(CHAIN_HASH))
            .collect();
        assert_eq!(chained.len(), 2);
        let first: Value = serde_json::from_str(chained[0]).unwrap();
        assert_eq!(first[CHAIN_SEQ], json!(0));
        assert_eq!(
            first[CHAIN_PREV].as_str().unwrap(),
            hex_lower(&rust_shared_modules::common::genesis_hash())
        );
        assert!(verify_traces_at(&path).is_ok());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn rebuild_from_disk_continues_seq_after_restart() {
        let (dir, path) = trace_file();
        append_trace_at(&path, &json!({"event": "a"}));
        append_trace_at(&path, &json!({"event": "b"}));

        // La cadena se reconstruye desde disco en cada append, así que
        // el próximo append continúa la seq del archivo sin restart.
        append_trace_at(&path, &json!({"event": "c"}));

        let body = std::fs::read_to_string(&path).unwrap();
        let last: Value = serde_json::from_str(body.lines().last().unwrap()).unwrap();
        assert_eq!(last[CHAIN_SEQ], json!(2)); // seq continúa, no reinicia
        assert!(verify_traces_at(&path).is_ok());

        // Y la cadena reconstruida desde cero tiene las 3 entradas.
        let rebuilt = load_trace_chain(&path);
        assert_eq!(rebuilt.len(), 3);
        assert!(rebuilt.verify().is_ok());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn verify_traces_public_uses_default_path() {
        // verify_traces() sobre el path real del repo: el archivo puede no
        // existir o tener líneas legacy — en ambos casos debe dar Ok o un
        // error de formato explícito, nunca panic.
        let _ = verify_traces();
    }
}
