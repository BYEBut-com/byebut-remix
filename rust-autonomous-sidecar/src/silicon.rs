//! silicon — la capa de silicio del enjambre.
//!
//! Doctrina: un microchip no es poderoso por el tamaño del transistor
//! sino por la ORGANIZACIÓN de billones de interruptores simples.
//! Los agentes del swarm son los transistores; este módulo es el
//! "floorplan" que les da las propiedades que el silicio le da a un CPU:
//!
//! - **Binning (yield)**: los agentes que no llegan a spec no se tiran —
//!   se califican A/B/C y el router les asigna tareas acordes a su
//!   grado (un agente "i5" trabaja en su nicho en vez de cuarentena
//!   binaria). Persiste en `.agents/data/agent_bins.json`.
//! - **Presupuesto energético ($BYE-wattage)**: cada task_type tiene un
//!   "wattaje" (costo termodinámico estimado en unidades). El gasto
//!   diario se compara contra `BYEBUT_ENERGY_DAILY_CAP` y produce un
//!   estado térmico (nominal/warm/throttle). Bajo throttle el sistema
//!   hace DVFS: deja de especular (speculate_wake off) y sheddea
//!   trabajo trivial (tasks de grado C) antes que trabajo crítico.
//!   Persiste en `.agents/data/energy_budget.json`.
//! - **Speculative wake-up (prefetch)**: el router resuelve un hint
//!   barato de agente ANTES del predictor y despierta su sidecar
//!   delegable en paralelo — el wake se solapa con la latencia del
//!   prediction bridge en vez de pagarse en el camino crítico.
//! - **NoC (métricas de interconexión)**: latencia de routing por
//!   task_type — el bus es el cuello de botella, no el cómputo; se
//!   mide para decidir si hace falta jerarquía de buses.
//! - **Senescencia (Hayflick limit)**: contadores de "divisiones
//!   celulares" por agente; al cruzar el límite se marca `senescent`,
//!   se emite evento al bus y se genera un forge-spec listo para
//!   `scripts/agent-forge.mjs` (reemplazo con handoff, no borrado).
//!
//! Todo determinista, sin LLM, fail-safe: si el estado no se puede
//! leer arranca vacío; en cfg(test) está OFF salvo opt-in explícito
//! (los ~430 tests hermanos de execute_for_agent no deben pagar I/O).

use rust_shared_modules::events::AgentEvent;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::Instant;

// ─── Config (env knobs, leídas en cada call — baratas y testeables) ────

fn env_usize(key: &str, default: usize) -> usize {
    std::env::var(key)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

fn env_flag(key: &str) -> bool {
    std::env::var(key)
        .map(|v| matches!(v.trim().to_lowercase().as_str(), "1" | "true" | "on" | "yes"))
        .unwrap_or(false)
}

fn env_f64(key: &str, default: f64) -> f64 {
    std::env::var(key)
        .ok()
        .and_then(|v| v.trim().parse().ok())
        .unwrap_or(default)
}

#[cfg(test)]
static TEST_ENABLED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
#[cfg(test)]
static TEST_DATA_DIR: Mutex<Option<PathBuf>> = Mutex::new(None);

fn enabled() -> bool {
    if env_flag("BYEBUT_SILICON_DISABLED") {
        return false;
    }
    #[cfg(test)]
    {
        TEST_ENABLED.load(std::sync::atomic::Ordering::Relaxed)
    }
    #[cfg(not(test))]
    {
        true
    }
}

fn data_dir() -> PathBuf {
    if let Ok(dir) = std::env::var("BYEBUT_SILICON_DATA_DIR") {
        if !dir.is_empty() {
            return PathBuf::from(dir);
        }
    }
    #[cfg(test)]
    if let Ok(guard) = TEST_DATA_DIR.lock() {
        if let Some(dir) = guard.as_ref() {
            return dir.clone();
        }
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents/data")
}

fn bins_path() -> PathBuf {
    data_dir().join("agent_bins.json")
}

fn energy_path() -> PathBuf {
    data_dir().join("energy_budget.json")
}

fn noc_path() -> PathBuf {
    data_dir().join("noc_metrics.json")
}

fn senescence_log_path() -> PathBuf {
    data_dir().join("senescence_events.jsonl")
}

fn forge_specs_dir() -> PathBuf {
    data_dir().join("forge_specs")
}

// ─── Estado persistido ────────────────────────────────────────────────

/// Stats por celda (agente × familia de task_type) — el binning 2D.
/// Un die puede ser i9 para `doc` y i3 para `math`: el grade global
/// es el promedio, la celda es el yield real por bin.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct FamilyStats {
    #[serde(default)]
    tasks_ok: u64,
    #[serde(default)]
    tasks_fail: u64,
    #[serde(default)]
    tasks_infra: u64,
    #[serde(default)]
    total_ms: u64,
    #[serde(default)]
    ewma_fail: f64,
}

impl FamilyStats {
    fn samples(&self) -> u64 {
        self.tasks_ok + self.tasks_fail
    }
    fn success_rate(&self) -> f64 {
        let n = self.samples();
        if n == 0 {
            return 1.0;
        }
        self.tasks_ok as f64 / n as f64
    }
}

/// Stats por agente — la "ficha técnica" del die.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct AgentStats {
    #[serde(default)]
    tasks_ok: u64,
    #[serde(default)]
    tasks_fail: u64,
    /// Fallos NO atribuibles al agente (caller_error/infra_error —
    /// task_type inválido, sidecar caído, rate-limit). Se cuentan para
    /// energía pero NO penalizan el grade: misma doctrina que
    /// capacity_pct_attributable del event_hub.
    #[serde(default)]
    tasks_infra: u64,
    #[serde(default)]
    total_ms: u64,
    #[serde(default)]
    first_seen: Option<String>,
    #[serde(default)]
    last_seen: Option<String>,
    /// Failure rate EWMA (alpha=0.1) — detecta degradación antes que
    /// el fail-streak binario de containment.
    #[serde(default)]
    ewma_fail: f64,
    /// Hayflick limit alcanzado → candidato a reemplazo por agent-forge.
    #[serde(default)]
    senescent: bool,
    #[serde(default)]
    senesced_at: Option<String>,
    /// Último grade calculado — detecta transiciones para emitir
    /// `silicon.grade_change` al event bus (eventos/decisiones).
    #[serde(default)]
    last_grade: Option<String>,
    /// Binning 2D: stats por familia de task_type (prefijo alfanumérico,
    /// mismo criterio que energy.by_type). La celda con suficientes
    /// muestras pisa al grade global en precheck.
    #[serde(default)]
    by_family: HashMap<String, FamilyStats>,
}

impl AgentStats {
    fn samples(&self) -> u64 {
        self.tasks_ok + self.tasks_fail
    }
    fn success_rate(&self) -> f64 {
        let n = self.samples();
        if n == 0 {
            return 1.0;
        }
        self.tasks_ok as f64 / n as f64
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct BinsFile {
    #[serde(default)]
    version: u64,
    #[serde(default)]
    updated_at: Option<String>,
    #[serde(default)]
    agents: HashMap<String, AgentStats>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct EnergyFile {
    /// Día UTC "YYYY-MM-DD" del bucket activo.
    #[serde(default)]
    day: String,
    /// Unidades gastadas hoy.
    #[serde(default)]
    spent: u64,
    #[serde(default)]
    tasks: u64,
    /// Histórico de días anteriores (cap 14) para.
    #[serde(default)]
    history: HashMap<String, u64>,
    /// Desglose por task_type (top-level prefix).
    #[serde(default)]
    by_type: HashMap<String, u64>,
}

/// Estado del "bus" + contadores de proceso que antes se perdían en
/// cada restart (NoC, would-reject, thermal sheds, senescencias).
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct NocFile {
    #[serde(default)]
    version: u64,
    #[serde(default)]
    updated_at: Option<String>,
    #[serde(default)]
    route_count: u64,
    #[serde(default)]
    route_total_ms: u64,
    #[serde(default)]
    route_max_ms: u64,
    /// task_type → (count, total_ms)
    #[serde(default)]
    by_task_route: HashMap<String, (u64, u64)>,
    #[serde(default)]
    bin_would_reject: u64,
    /// Ejecutions aceptadas por stretch de un grado (grade = required-1).
    #[serde(default)]
    bin_stretch: u64,
    #[serde(default)]
    risk_would_reject: u64,
    #[serde(default)]
    thermal_sheds: u64,
    #[serde(default)]
    senescence_events: u64,
}

struct Silicon {
    bins: BinsFile,
    bins_version: u64,
    energy: EnergyFile,
    noc: NocFile,
    noc_version: u64,
    route_count: u64,
    route_total_ms: u64,
    route_max_ms: u64,
    by_task_route: HashMap<String, (u64, u64)>, // (count, total_ms)
    /// Contadores de binning report-mode (would-reject).
    bin_would_reject: u64,
    /// Contadores de stretch de un grado (grade = required-1, admitido).
    bin_stretch: u64,
    /// Contadores del risk gate en report-mode.
    risk_would_reject: u64,
    /// Contadores de thermal shed.
    thermal_sheds: u64,
    /// Senescencias detectadas (persistido vía noc file).
    senescence_events: u64,
    dirty_bins: bool,
    dirty_energy: bool,
    dirty_noc: bool,
}

fn state() -> &'static Mutex<Silicon> {
    static S: OnceLock<Mutex<Silicon>> = OnceLock::new();
    S.get_or_init(|| {
        let noc = load_noc().unwrap_or_default();
        Mutex::new(Silicon {
            bins: load_bins().unwrap_or_default(),
            bins_version: 0,
            energy: load_energy().unwrap_or_default(),
            // Restaurar contadores del "bus" persistidos — las métricas
            // NoC y los contadores de proceso sobreviven al restart.
            route_count: noc.route_count,
            route_total_ms: noc.route_total_ms,
            route_max_ms: noc.route_max_ms,
            by_task_route: noc.by_task_route.clone(),
            bin_would_reject: noc.bin_would_reject,
            bin_stretch: noc.bin_stretch,
            risk_would_reject: noc.risk_would_reject,
            thermal_sheds: noc.thermal_sheds,
            senescence_events: noc.senescence_events,
            noc,
            noc_version: 0,
            dirty_bins: false,
            dirty_energy: false,
            dirty_noc: false,
        })
    })
}

fn sanitize_loaded_bins(mut bins: BinsFile) -> BinsFile {
    let cooldown_hours = env_usize("BYEBUT_SENESCENCE_COOLDOWN_HOURS", 24) as i64;
    let now = chrono::Utc::now();
    for st in bins.agents.values_mut() {
        // Estado inconsistente: senescent=true sin muestras ni EWMA fallido (ej. snapshot corrupto).
        if st.senescent && st.samples() == 0 && st.ewma_fail < 0.1 {
            st.senescent = false;
            st.senesced_at = None;
            continue;
        }
        // Cooldown natural: si pasó el cooldown, rehabilitar con EWMA amortiguada.
        if st.senescent {
            if let Some(ts_str) = st.senesced_at.as_deref() {
                if let Ok(ts) = chrono::DateTime::parse_from_rfc3339(ts_str) {
                    if (now - ts.with_timezone(&chrono::Utc)).num_hours() >= cooldown_hours {
                        st.senescent = false;
                        st.senesced_at = None;
                        st.ewma_fail = (st.ewma_fail * 0.4).min(0.2);
                    }
                }
            }
        }
    }
    bins
}

fn load_bins() -> Option<BinsFile> {
    let raw = std::fs::read_to_string(bins_path()).ok()?;
    let bins: BinsFile = serde_json::from_str(&raw).ok()?;
    Some(sanitize_loaded_bins(bins))
}

fn load_energy() -> Option<EnergyFile> {
    let raw = std::fs::read_to_string(energy_path()).ok()?;
    serde_json::from_str(&raw).ok()
}

fn load_noc() -> Option<NocFile> {
    let raw = std::fs::read_to_string(noc_path()).ok()?;
    serde_json::from_str(&raw).ok()
}

fn atomic_write(path: &PathBuf, body: &str) {
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let tmp = path.with_extension("json.tmp");
    if std::fs::write(&tmp, body).is_ok() {
        let _ = std::fs::rename(&tmp, path);
    }
}

fn save_bins(s: &mut Silicon) {
    // Merge con disco ANTES de flushear: los dos slots blue-green
    // comparten agent_bins.json y el standby (silent) puede tener en
    // memoria un estado más viejo que el del activo. Sin merge, su flush
    // pisa los outcomes que el activo registró después del último load
    // del standby — pérdida de bins confirmada 2 veces (2026-12-24).
    if let Some(disk) = load_bins() {
        merge_bins_freshest(&mut s.bins, &disk);
        s.bins_version = s.bins_version.max(disk.version);
    }
    s.bins_version += 1;
    s.bins.version = s.bins_version;
    s.bins.updated_at = Some(chrono::Utc::now().to_rfc3339());
    if let Ok(body) = serde_json::to_string_pretty(&s.bins) {
        atomic_write(&bins_path(), &body);
    }
    s.dirty_bins = false;
}

/// Merge memoria↔disco por agente. Los contadores son monotónicos y
/// ambos procesos cargaron la misma base → `max()` por campo nunca
/// pierde samples de ninguno de los dos slots. Los campos heurísticos
/// no monocatónicos (ewma_fail, last_grade) los aporta el lado con
/// `last_seen` más reciente.
fn merge_bins_freshest(mem: &mut BinsFile, disk: &BinsFile) {
    for (name, d) in &disk.agents {
        match mem.agents.get_mut(name) {
            None => {
                mem.agents.insert(name.clone(), d.clone());
            }
            Some(m) => merge_agent_stats(m, d),
        }
    }
}

fn merge_agent_stats(m: &mut AgentStats, d: &AgentStats) {
    m.tasks_ok = m.tasks_ok.max(d.tasks_ok);
    m.tasks_fail = m.tasks_fail.max(d.tasks_fail);
    m.tasks_infra = m.tasks_infra.max(d.tasks_infra);
    m.total_ms = m.total_ms.max(d.total_ms);
    m.first_seen = opt_min_str(&m.first_seen, &d.first_seen);
    m.last_seen = opt_max_str(&m.last_seen, &d.last_seen);
    // Frescura a nivel agente: el lado con last_seen más nuevo define
    // los campos no monocatónicos.
    let disk_fresher = opt_cmp_str(&d.last_seen, &m.last_seen) == std::cmp::Ordering::Greater;
    if disk_fresher {
        m.ewma_fail = d.ewma_fail;
        m.last_grade = d.last_grade.clone();
        if d.senescent {
            m.senescent = true;
            if m.senesced_at.is_none() {
                m.senesced_at = d.senesced_at.clone();
            }
        }
    } else if m.senescent && d.senesced_at.is_some() && m.senesced_at.is_none() {
        m.senesced_at = d.senesced_at.clone();
    }
    m.senescent = m.senescent || d.senescent;
    // Binning 2D: unir familias; contadores max, ewma del lado fresco.
    for (fam, df) in &d.by_family {
        match m.by_family.get_mut(fam) {
            None => {
                m.by_family.insert(fam.clone(), df.clone());
            }
            Some(mf) => {
                mf.tasks_ok = mf.tasks_ok.max(df.tasks_ok);
                mf.tasks_fail = mf.tasks_fail.max(df.tasks_fail);
                mf.tasks_infra = mf.tasks_infra.max(df.tasks_infra);
                mf.total_ms = mf.total_ms.max(df.total_ms);
                if disk_fresher {
                    mf.ewma_fail = df.ewma_fail;
                }
            }
        }
    }
}

fn opt_min_str(a: &Option<String>, b: &Option<String>) -> Option<String> {
    match (a, b) {
        (Some(x), Some(y)) => Some(if x <= y { x.clone() } else { y.clone() }),
        (Some(x), None) => Some(x.clone()),
        (None, Some(y)) => Some(y.clone()),
        (None, None) => None,
    }
}

fn opt_max_str(a: &Option<String>, b: &Option<String>) -> Option<String> {
    match (a, b) {
        (Some(x), Some(y)) => Some(if x >= y { x.clone() } else { y.clone() }),
        (Some(x), None) => Some(x.clone()),
        (None, Some(y)) => Some(y.clone()),
        (None, None) => None,
    }
}

/// last_seen es RFC3339 UTC — orden lexicográfico = orden temporal.
fn opt_cmp_str(a: &Option<String>, b: &Option<String>) -> std::cmp::Ordering {
    match (a, b) {
        (Some(x), Some(y)) => x.cmp(y),
        (Some(_), None) => std::cmp::Ordering::Greater,
        (None, Some(_)) => std::cmp::Ordering::Less,
        (None, None) => std::cmp::Ordering::Equal,
    }
}

fn save_energy(s: &mut Silicon) {
    if let Ok(body) = serde_json::to_string_pretty(&s.energy) {
        atomic_write(&energy_path(), &body);
    }
    s.dirty_energy = false;
}

fn save_noc(s: &mut Silicon) {
    s.noc_version += 1;
    s.noc.version = s.noc_version;
    s.noc.updated_at = Some(chrono::Utc::now().to_rfc3339());
    s.noc.route_count = s.route_count;
    s.noc.route_total_ms = s.route_total_ms;
    s.noc.route_max_ms = s.route_max_ms;
    s.noc.by_task_route = s.by_task_route.clone();
    s.noc.bin_would_reject = s.bin_would_reject;
    s.noc.bin_stretch = s.bin_stretch;
    s.noc.risk_would_reject = s.risk_would_reject;
    s.noc.thermal_sheds = s.thermal_sheds;
    s.noc.senescence_events = s.senescence_events;
    if let Ok(body) = serde_json::to_string_pretty(&s.noc) {
        atomic_write(&noc_path(), &body);
    }
    s.dirty_noc = false;
}

fn audit_senescence(agent: &str, reason: &str) {
    let path = senescence_log_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let line = json!({
        "ts": chrono::Utc::now().to_rfc3339(),
        "agent": agent,
        "reason": reason,
    });
    if let Ok(body) = serde_json::to_string(&line) {
        use std::io::Write;
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
            let _ = writeln!(f, "{}", body);
        }
    }
}

// ─── Wattage (costo termodinámico por task_type) ───────────────────────

/// Unidades de energía por ejecución. La tabla es deliberadamente
/// burda — es un presupuesto relativo, no una factura. Los knobs
/// BYEBUT_WATTAGE_* permiten afinar por prefijo sin recompilar.
fn wattage_env(task_type: &str) -> Option<u64> {
    let key = format!(
        "BYEBUT_WATTAGE_{}",
        task_type
            .chars()
            .map(|c| c.to_ascii_uppercase())
            .collect::<String>()
            .replace(|c: char| !c.is_ascii_alphanumeric(), "_")
    );
    std::env::var(key).ok().and_then(|v| v.parse().ok())
}

pub fn wattage(task_type: &str) -> u64 {
    if !enabled() {
        return 0;
    }
    if let Some(w) = wattage_env(task_type) {
        return w;
    }
    let t = task_type.to_ascii_lowercase();
    if t.contains("smoke") || t.contains("probe") || t.contains("health") || t.contains("status") {
        1
    } else if t.contains("mission") || t.contains("duo") || t.contains("chain")
        || t.contains("goal_pipeline") || t.contains("orchestrat")
    {
        60
    } else if t.contains("codegen") || t.contains("generate") || t.contains("build")
        || t.contains("implement") || t.contains("repair") || t.contains("forge")
    {
        40
    } else if t.contains("predict") || t.contains("oracle") || t.contains("viability")
        || t.contains("simulation") || t.contains("ensemble")
    {
        20
    } else {
        10
    }
}

// ─── Grades (binning) ──────────────────────────────────────────────────

/// Grade mínimo que un task_type exige del agente que lo ejecuta.
/// A = crítico (plata, seguridad, deploys), B = estándar, C = trivial.
pub fn required_grade(task_type: &str) -> &'static str {
    let t = task_type.to_ascii_lowercase();
    if t.contains("billing") || t.contains("payment") || t.contains("wallet")
        || t.contains("treasury") || t.contains("deploy") || t.contains("migration")
        || t.contains("security") || t.contains("guardian") || t.contains("audit")
        || t.contains("refund") || t.contains("spend")
    {
        "A"
    } else if t.contains("smoke") || t.contains("probe") || t.contains("health")
        || t.contains("status") || t.contains("ping") || t.contains("echo")
    {
        // Triviales: cualquier agente gradeado pasa (F es el piso —
        // equivale al viejo "C" cuando la escala era A/B/C).
        "F"
    } else {
        "B"
    }
}

/// Escala de 6 grados (2026-12-27, directiva usuario): A/B/C se
/// expandieron a A–F para que el gate distinga "mediocre" de "roto"
/// en vez de lumpear todo lo <B en una sola C. Ranks: A=6 … F=1.
pub fn grade_rank(g: &str) -> u8 {
    match g {
        "A" => 6,
        "B" => 5,
        "C" => 4,
        "D" => 3,
        "E" => 2,
        "F" => 1,
        _ => 0,
    }
}

/// Grado actual de un agente para un `task_type` (usa binning 2D por
/// celda si tiene suficientes muestras; si no, grado global).
/// Devuelve `"?"` si silicon está deshabilitado o sin muestras suficientes.
pub fn agent_grade_for(agent: &str, task_type: &str) -> &'static str {
    if !enabled() {
        return "?";
    }
    let min_samples = env_usize("BYEBUT_BINNING_MIN_SAMPLES", 5) as u64;
    let fam_key = task_family(task_type);
    let s = state().lock().unwrap_or_else(|e| e.into_inner());
    s.bins
        .agents
        .get(agent)
        .map(|st| {
            if let Some(fs) = st.by_family.get(&fam_key) {
                if fs.samples() >= min_samples {
                    return grade_from_counts_with_ewma(
                        fs.tasks_ok,
                        fs.tasks_fail,
                        fs.ewma_fail,
                        st.senescent,
                        min_samples,
                    );
                }
            }
            compute_grade(st, min_samples)
        })
        .unwrap_or("?")
}

/// Indica si el stretch de 1 grado está habilitado (default ON).
/// Unificado entre `silicon::precheck` y `goal_pipeline::select_writer_agent`
/// para evitar contradicciones entre el router y el selector de escritores.
pub fn binning_stretch_enabled() -> bool {
    !matches!(
        std::env::var("BYEBUT_BINNING_STRETCH")
            .ok()
            .as_deref()
            .map(str::trim),
        Some("off") | Some("0") | Some("false")
    )
}

/// Evalúa si `grade` cumple `required` respetando la política de stretch.
/// Devuelve `(allowed, is_stretched)`.
pub fn grade_meets_floor_with_stretch(grade: &str, required: &str) -> (bool, bool) {
    if grade == "?" {
        return (true, false);
    }
    if grade == "X" {
        return (false, false);
    }
    let deficit = grade_rank(required).saturating_sub(grade_rank(grade));
    if deficit == 0 {
        (true, false)
    } else if deficit == 1 && binning_stretch_enabled() {
        (true, true)
    } else {
        (false, false)
    }
}

/// Indica si un agente cumple el piso silicon (`required_grade`) para
/// `task_type`. `"?"` (sin muestras) se permite; `"X"` (senescente)
/// se considera por debajo del piso. Respeta `BYEBUT_BINNING_STRETCH`.
pub fn meets_floor(agent: &str, task_type: &str) -> bool {
    if !enabled() {
        return true;
    }
    let grade = agent_grade_for(agent, task_type);
    let required = required_grade(task_type);
    grade_meets_floor_with_stretch(grade, required).0
}

/// Indica si la recuperación por EWMA reciente está habilitada (default ON).
/// Permite que un agente que acumuló fallos viejos suba de grado al
/// demostrar una racha reciente sana (`recent_sr > hist_sr`).
/// Solo aplica cuando `tasks_ok >= min_samples` y `ewma_fail > 0.0`.
fn ewma_recovery_enabled() -> bool {
    !matches!(
        std::env::var("BYEBUT_BINNING_EWMA_RECOVERY")
            .ok()
            .as_deref()
            .map(str::trim),
        Some("off") | Some("0") | Some("false")
    )
}

fn grade_from_success_rate(success_rate: f64) -> &'static str {
    // Escala A–F sobre success_rate (umbrales vigentes desde 2026-12-27:
    // B≥0.6 → C queda con techo en 60%, A≥0.9).
    if success_rate >= 0.9 {
        "A"
    } else if success_rate >= 0.6 {
        "B"
    } else if success_rate >= 0.5 {
        "C"
    } else if success_rate >= 0.3 {
        "D"
    } else if success_rate >= 0.1 {
        "E"
    } else {
        "F"
    }
}

/// Grade del agente según su ficha técnica. "X" = senescente,
/// "?" = sin muestras suficientes para calificar.
fn compute_grade(stats: &AgentStats, min_samples: u64) -> &'static str {
    grade_from_counts_with_ewma(
        stats.tasks_ok,
        stats.tasks_fail,
        stats.ewma_fail,
        stats.senescent,
        min_samples,
    )
}

/// Grade con recuperación EWMA reciente: si el agente ya demostró al menos
/// `min_samples` éxitos reales y su racha reciente (`1.0 - ewma_fail`) supera
/// su promedio histórico, mezcla 50/50 para no quedar castigado indefinidamente
/// por fallos antiguos. Nunca degrada un agente ni infla datos vacíos.
fn grade_from_counts_with_ewma(
    tasks_ok: u64,
    tasks_fail: u64,
    ewma_fail: f64,
    senescent: bool,
    min_samples: u64,
) -> &'static str {
    if senescent {
        return "X";
    }
    if tasks_ok + tasks_fail < min_samples {
        return "?";
    }
    let samples = (tasks_ok + tasks_fail) as f64;
    let hist_sr = if samples > 0.0 {
        tasks_ok as f64 / samples
    } else {
        1.0
    };
    let effective_sr = if ewma_recovery_enabled() && tasks_ok >= min_samples && ewma_fail > 0.0 {
        let recent_sr = (1.0 - ewma_fail).clamp(0.0, 1.0);
        if recent_sr > hist_sr {
            0.5 * hist_sr + 0.5 * recent_sr
        } else {
            hist_sr
        }
    } else {
        hist_sr
    };
    grade_from_success_rate(effective_sr)
}

/// Grade a partir de contadores crudos (sin EWMA) — conservado para compatibilidad.
#[allow(dead_code)]
fn grade_from_counts(
    tasks_ok: u64,
    tasks_fail: u64,
    senescent: bool,
    min_samples: u64,
) -> &'static str {
    if senescent {
        return "X";
    }
    if tasks_ok + tasks_fail < min_samples {
        return "?";
    }
    let samples = (tasks_ok + tasks_fail) as f64;
    let success_rate = if samples > 0.0 {
        tasks_ok as f64 / samples
    } else {
        1.0
    };
    grade_from_success_rate(success_rate)
}

/// Familia de task_type para binning 2D — mismo prefijo alfanumérico
/// que energy.by_type ("doc_summary"→"doc", "math_npv"→"math").
fn task_family(task_type: &str) -> String {
    task_type
        .split(|c: char| !c.is_ascii_alphanumeric())
        .next()
        .unwrap_or("misc")
        .to_string()
}

/// Estado térmico del swarm — el "wattaje" diario vs cap.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Thermal {
    Nominal,
    Warm,
    Throttle,
}

fn today_utc() -> String {
    chrono::Utc::now().format("%Y-%m-%d").to_string()
}

fn daily_cap() -> u64 {
    env_usize("BYEBUT_ENERGY_DAILY_CAP", 100_000) as u64
}

fn thermal_state() -> Thermal {
    let s = state().lock().unwrap_or_else(|e| e.into_inner());
    thermal_of(&s.energy)
}

fn thermal_of(e: &EnergyFile) -> Thermal {
    if e.day != today_utc() {
        return Thermal::Nominal;
    }
    let cap = daily_cap();
    if cap == 0 {
        return Thermal::Nominal;
    }
    let pct = e.spent as f64 / cap as f64;
    if pct >= 0.9 {
        Thermal::Throttle
    } else if pct >= 0.5 {
        Thermal::Warm
    } else {
        Thermal::Nominal
    }
}

// ─── Binning precheck ─────────────────────────────────────────────────

/// ¿La task es una sonda? Las sondas smoke/maintenance bypassean el
/// binning — si no, un agente mal-calificado jamás podría re-probarse
/// (mismo criterio que la cuarentena smoke).
fn is_probe_task(task_id: &str) -> bool {
    task_id.starts_with("smoke-") || task_id.starts_with("maintenance-smoke-")
}

fn binning_mode() -> &'static str {
    match std::env::var("BYEBUT_BINNING_MODE")
        .ok()
        .as_deref()
        .map(str::trim)
    {
        Some("off") | Some("0") | Some("false") => "off",
        Some("enforce") => "enforce",
        _ => "report",
    }
}

/// Modo del risk gate (predicción de fallos → decisión de routing).
/// `report` cuenta would-reject sin bloquear; `enforce` rechaza;
/// `off` desactiva. Independiente de BYEBUT_BINNING_MODE.
fn risk_gate_mode() -> &'static str {
    match std::env::var("BYEBUT_RISK_GATE")
        .ok()
        .as_deref()
        .map(str::trim)
    {
        Some("off") | Some("0") | Some("false") => "off",
        Some("enforce") => "enforce",
        _ => "report",
    }
}

/// Precheck del silicio: binning por grado + thermal shed.
/// Devuelve `Some(reason)` SOLO si la ejecución debe rechazarse;
/// en mode `report` cuenta el would-reject y deja pasar (advisory).
pub fn precheck(agent: &str, task_type: &str, task_id: &str) -> Option<String> {
    if !enabled() || is_probe_task(task_id) {
        return None;
    }
    let required = required_grade(task_type);
    let mut s = state().lock().unwrap_or_else(|e| e.into_inner());

    // Thermal shed (DVFS): bajo throttle se cortan primero las tareas
    // triviales (grado F requerido) — el trabajo crítico (A/B) sigue
    // pasando. Con la escala A–F el shed apunta al piso, no a "C".
    if thermal_of(&s.energy) == Thermal::Throttle && required == "F" {
        s.thermal_sheds += 1;
        s.dirty_noc = true;
        return Some(format!("thermal_shed:{}", task_type));
    }

    if binning_mode() == "off" {
        return None;
    }
    let min_samples = env_usize("BYEBUT_BINNING_MIN_SAMPLES", 5) as u64;
    // Binning 2D: si la celda (agente × familia) tiene suficientes
    // muestras, su grade manda — un agente puede ser A global y C en
    // esta familia específica.
    let fam_key = task_family(task_type);
    let grade = s
        .bins
        .agents
        .get(agent)
        .map(|st| {
            if let Some(fs) = st.by_family.get(&fam_key) {
                if fs.samples() >= min_samples {
                    return grade_from_counts_with_ewma(
                        fs.tasks_ok,
                        fs.tasks_fail,
                        fs.ewma_fail,
                        st.senescent,
                        min_samples,
                    );
                }
            }
            compute_grade(st, min_samples)
        })
        .unwrap_or("?");
    // "?" (sin datos) y "X" (senescente) no bloquean por binning —
    // la cuarentena smoke ya cubre al agente realmente roto.
    if grade == "?" || grade == "X" {
        return None;
    }
    // Stretch de un grado (default ON, BYEBUT_BINNING_STRETCH=off lo
    // desactiva): un agente UN grado por debajo del requerido pasa —
    // la escala A–F existe justamente para que "casi suficiente" no
    // sea lo mismo que "roto". Dos o más grados abajo sigue rechazado.
    // El risk gate de abajo sigue aplicando sobre los stretchers.
    let stretch = binning_stretch_enabled();
    let deficit = grade_rank(required).saturating_sub(grade_rank(grade));
    if deficit > 0 && (!stretch || deficit > 1) {
        let reason = format!("bin_grade:{}={}<{}", agent, grade, required);
        if binning_mode() == "enforce" {
            return Some(reason);
        }
        s.bin_would_reject += 1;
        s.dirty_noc = true;
    } else if deficit == 1 && stretch {
        s.bin_stretch += 1;
        s.dirty_noc = true;
    }

    // ── Risk gate: la predicción también decide ──
    // Un agente con failure_risk alto es un die que "va a fallar" —
    // para tasks que exigen grado B o más, se trata como downgrade.
    // Las tasks C (triviales) no se bloquean: el riesgo es bajo impacto.
    if risk_gate_mode() != "off" && grade_rank(required) >= grade_rank("B") {
        // Risk 2D también: si la celda tiene datos, su riesgo manda.
        let risk = s
            .bins
            .agents
            .get(agent)
            .map(|st| {
                st.by_family
                    .get(&fam_key)
                    .filter(|fs| fs.samples() >= min_samples)
                    .map(family_failure_risk)
                    .unwrap_or_else(|| failure_risk(st))
            })
            .unwrap_or(0.0);
        let threshold = env_f64("BYEBUT_RISK_HIGH", 0.4);
        if risk >= threshold {
            let reason = format!(
                "bin_risk:{}={:.2}>={:.2}",
                agent, risk, threshold
            );
            if risk_gate_mode() == "enforce" {
                return Some(reason);
            }
            s.risk_would_reject += 1;
            s.dirty_noc = true;
        }
    }
    None
}

// ─── Speculative wake-up ──────────────────────────────────────────────

/// Puertos delegables por agente — espejo de `delegate_probe_ports`
/// en main.rs. Si el agente no delega a ningún sidecar dormible, no
/// hay nada que prefetch-ear (el cómputo es in-process).
fn agent_delegate_ports(agent: &str) -> &'static [u16] {
    match agent {
        "CasinoGameAgent" | "AssetGeneratorAgent" | "PluginBuilderAgent" => &[8090],
        "ContextBrokerAgent" | "DocumentationAgent" | "PredictionsAgent" | "WebSearchAgent" => {
            &[8087]
        }
        "FusionDelegateAgent" => &[8092],
        _ => &[],
    }
}

fn port_to_service(port: u16) -> Option<&'static str> {
    Some(match port {
        8080 => "byebut-sidecar",
        8083 => "rust-media-sidecar",
        8087 => "rust-prediction-sidecar",
        8090 => "rust-game-dev-sidecar",
        8091 => "rust-sidecar-core",
        8092 => "rust-llm-sidecar",
        4040 => "rust-dev-core-gateway",
        _ => return None,
    })
}

/// Confianza de la speculation: solo prefetch cuando el hint es
/// explícito (requested_agent) o el task_type es frecuente para ese
/// agente. Sin confianza → no gastar wake (speculation barata).
fn speculation_confident(agent: &str, explicit: bool) -> bool {
    if explicit {
        return true;
    }
    let s = state().lock().unwrap_or_else(|e| e.into_inner());
    if let Some(st) = s.bins.agents.get(agent) {
        // Si el agente ya ejecutó este task_type antes, el routing
        // rule-based probablemente lo elija de nuevo → confidence alta.
        // (No trackeamos task_type por agente aún: usamos volumen total
        // como proxy — agentes con historial son destinos probables.)
        return st.samples() >= 3;
    }
    false
}

/// Prefetch del sidecar destino: si está asleep, lo despierta en una
/// task aparte para que el wake se solape con el prediction bridge.
/// Fire-and-forget, nunca bloquea ni falla la ejecución.
pub fn speculate_wake(agent_hint: Option<&str>, _task_type: &str, explicit: bool) {
    if !enabled() || thermal_state() == Thermal::Throttle {
        return;
    }
    let Some(agent) = agent_hint else { return };
    if !speculation_confident(agent, explicit) {
        return;
    }
    let ports = agent_delegate_ports(agent);
    if ports.is_empty() {
        return;
    }
    for &port in ports {
        let Some(service) = port_to_service(port) else { continue };
        // ensure() es idempotente y ya sabe skipear si está awake —
        // el is_asleep previo evita spawnear tasks al pedo.
        if crate::power::is_asleep(service) {
            let svc = service.to_string();
            tokio::spawn(async move {
                tracing::info!("[silicon] speculative wake: {} (prefetch)", svc);
                let _ = crate::power::ensure(&svc).await;
            });
        }
    }
}

// ─── NoC: métricas de routing ─────────────────────────────────────────

/// Registra la latencia de routing (entrada → agente resuelto).
/// Es la métrica que decide si el "bus" aguanta o hace falta NoC.
pub fn note_route(task_type: &str, route_ms: u64) {
    if !enabled() {
        return;
    }
    let mut s = state().lock().unwrap_or_else(|e| e.into_inner());
    s.route_count += 1;
    s.route_total_ms += route_ms;
    if route_ms > s.route_max_ms {
        s.route_max_ms = route_ms;
    }
    let e = s.by_task_route.entry(task_type.to_string()).or_insert((0, 0));
    e.0 += 1;
    e.1 += route_ms;
    s.dirty_noc = true;
}

// ─── Registro de ejecución (bins + energía + senescencia) ─────────────

fn forge_spec_for(agent: &str, reason: &str) -> Value {
    let contract = crate::agent_contracts::contract_for(agent);
    json!({
        "agent_name": format!("{}V2", agent),
        "figure": "Relevo",
        "domain": "general",
        "purpose": format!("Relevo generacional de {} — {}.", agent, reason),
        "task_types": contract.map(|c| c.task_types.to_vec()).unwrap_or_default(),
        "capabilities": contract.map(|c| c.task_types.to_vec()).unwrap_or_default(),
        "write_scope": contract.map(|c| c.write_scope).unwrap_or("read_only"),
        "priority": 3,
        "limits": [format!("Reemplazo de agente senescente: {}", reason)],
        "fallback": serde_json::Value::Null,
        "inputs": contract.map(|c| c.inputs.to_vec()).unwrap_or_default(),
        "outputs": contract.map(|c| c.outputs.to_vec()).unwrap_or_default(),
        "_meta": {
            "generated_by": "silicon.senescence",
            "predecessor": agent,
            "note": "Spec inicial para scripts/agent-forge.mjs — revisar purpose/figure antes de --write"
        }
    })
}

fn write_forge_spec(agent: &str, reason: &str) {
    let dir = forge_specs_dir();
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join(format!("{}.senescence.json", agent));
    if let Ok(body) = serde_json::to_string_pretty(&forge_spec_for(agent, reason)) {
        atomic_write(&path, &body);
    }
}

fn publish_grade_change(agent: &str, from: Option<&str>, to: &str) {
    crate::event_hub::publish_custom(AgentEvent {
        event: "silicon.grade_change".to_string(),
        source: "rust-autonomous-sidecar".to_string(),
        task_id: None,
        agent_name: Some(agent.to_string()),
        task_type: Some("binning".to_string()),
        success: Some(true),
        execution_time_ms: None,
        wall_time_ms: None,
        repo: Some(rust_shared_modules::learning::repo_tag()),
        payload: json!({
            "from": from.unwrap_or("ungraded"),
            "to": to,
        }),
        timestamp: chrono::Utc::now().to_rfc3339(),
    });
}

/// Riesgo predictivo de fallo en la próxima task (0..1): mezcla el
/// EWMA de fallos recientes con la tasa histórica — detecta
/// degradación ANTES de que el fail-streak binario de containment
/// o la senescencia entren en acción.
fn failure_risk(stats: &AgentStats) -> f64 {
    if stats.samples() == 0 {
        return 0.0;
    }
    let hist = 1.0 - stats.success_rate();
    (0.65 * stats.ewma_fail + 0.35 * hist).clamp(0.0, 1.0)
}

/// failure_risk sobre una celda (agente × familia) — misma fórmula.
fn family_failure_risk(fs: &FamilyStats) -> f64 {
    if fs.samples() == 0 {
        return 0.0;
    }
    let hist = 1.0 - fs.success_rate();
    (0.65 * fs.ewma_fail + 0.35 * hist).clamp(0.0, 1.0)
}

fn risk_label(risk: f64) -> &'static str {
    if risk >= 0.4 {
        "high"
    } else if risk >= 0.18 {
        "medium"
    } else {
        "low"
    }
}

fn publish_revive(agent: &str, reason: &str) {
    crate::event_hub::publish_custom(AgentEvent {
        event: "silicon.revive".to_string(),
        source: "rust-autonomous-sidecar".to_string(),
        task_id: None,
        agent_name: Some(agent.to_string()),
        task_type: Some("revive".to_string()),
        success: Some(true),
        execution_time_ms: None,
        wall_time_ms: None,
        repo: Some(rust_shared_modules::learning::repo_tag()),
        payload: json!({ "reason": reason }),
        timestamp: chrono::Utc::now().to_rfc3339(),
    });
}

fn publish_senescence(agent: &str, reason: &str) {
    crate::event_hub::publish_custom(AgentEvent {
        event: "silicon.senescence".to_string(),
        source: "rust-autonomous-sidecar".to_string(),
        task_id: None,
        agent_name: Some(agent.to_string()),
        task_type: Some("senescence".to_string()),
        success: Some(false),
        execution_time_ms: None,
        wall_time_ms: None,
        repo: Some(rust_shared_modules::learning::repo_tag()),
        payload: json!({ "reason": reason, "forge_spec": format!("forge_specs/{}.senescence.json", agent) }),
        timestamp: chrono::Utc::now().to_rfc3339(),
    });
}

/// Registra una ejecución terminada: actualiza ficha técnica (bins),
/// presupuesto energético diario y contadores de senescencia.
/// Llamar junto a `containment::record_outcome` en el hot path.
/// `failure_kind` viene de `subagents::classify_failure_kind` — los
/// fallos caller/infra no penalizan el grade del agente.
pub fn record(agent: &str, task_type: &str, exec_ms: u64, success: bool, failure_kind: Option<&str>) {
    if !enabled() {
        return;
    }
    let now = chrono::Utc::now().to_rfc3339();
    let w = wattage(task_type);
    let mut s = state().lock().unwrap_or_else(|e| e.into_inner());

    // ── Energy budget ──
    let today = today_utc();
    if s.energy.day != today {
        // Rotar: el día viejo pasa al historial (cap 14 días).
        if !s.energy.day.is_empty() {
            let old_day = std::mem::replace(&mut s.energy.day, today.clone());
            let spent = s.energy.spent;
            s.energy.history.insert(old_day, spent);
            if s.energy.history.len() > 14 {
                let mut keys: Vec<String> = s.energy.history.keys().cloned().collect();
                keys.sort();
                let drop_n = keys.len().saturating_sub(14);
                for k in keys.into_iter().take(drop_n) {
                    s.energy.history.remove(&k);
                }
            }
            s.energy.spent = 0;
            s.energy.tasks = 0;
            s.energy.by_type.clear();
        } else {
            s.energy.day = today;
        }
    }
    s.energy.spent += w;
    s.energy.tasks += 1;
    let type_key = task_type.split(|c: char| !c.is_ascii_alphanumeric()).next().unwrap_or("misc").to_string();
    *s.energy.by_type.entry(type_key).or_insert(0) += w;
    s.dirty_energy = true;

    // ── Agent stats (bins + senescencia) ──
    s.dirty_bins = true;
    let mut new_senescence: Option<String> = None;
    let mut grade_change: Option<(Option<String>, String)> = None;
    let mut revived_auto = false;
    {
        let stats = s.bins.agents.entry(agent.to_string()).or_insert_with(|| AgentStats {
            first_seen: Some(now.clone()),
            ..Default::default()
        });
        stats.last_seen = Some(now.clone());
        stats.total_ms += exec_ms;
        if success {
            stats.tasks_ok += 1;
            stats.ewma_fail *= 0.9;
            // Rehabilitación activa: si un agente senescente vuelve a correr bien
            // y baja su EWMA de fallos, sale de "X" sin quedar atrapado para siempre.
            if stats.senescent && stats.ewma_fail < 0.25 {
                stats.senescent = false;
                stats.senesced_at = None;
                revived_auto = true;
            }
        } else if matches!(
            failure_kind,
            Some("caller_error") | Some("infra_error") | Some("verification_negative")
        ) {
            // Fallo de plataforma/llamador/resultado de verificación
            // negativo — el agente no es culpable.
            stats.tasks_infra += 1;
        } else {
            stats.tasks_fail += 1;
            stats.ewma_fail = stats.ewma_fail * 0.9 + 0.1;
        }

        // ── Binning 2D: misma outcome en la celda (agente × familia) ──
        {
            let fam = stats
                .by_family
                .entry(task_family(task_type))
                .or_default();
            fam.total_ms += exec_ms;
            if success {
                fam.tasks_ok += 1;
                fam.ewma_fail *= 0.9;
            } else if matches!(
                failure_kind,
                Some("caller_error") | Some("infra_error") | Some("verification_negative")
            ) {
                fam.tasks_infra += 1;
            } else {
                fam.tasks_fail += 1;
                fam.ewma_fail = fam.ewma_fail * 0.9 + 0.1;
            }
        }

        // ── Hayflick limit ──
        let max_tasks = env_usize("BYEBUT_SENESCENCE_MAX_TASKS", 50_000) as u64;
        let err_rate = std::env::var("BYEBUT_SENESCENCE_ERR_RATE")
            .ok()
            .and_then(|v| v.parse::<f64>().ok())
            .unwrap_or(0.5);
        let min_samples = env_usize("BYEBUT_SENESCENCE_MIN_SAMPLES", 20) as u64;
        let reason = if stats.tasks_ok + stats.tasks_fail >= max_tasks {
            Some(format!("max_tasks:{}", max_tasks))
        } else if stats.samples() >= min_samples && stats.ewma_fail > err_rate {
            Some(format!("ewma_fail_rate:{:.2}", stats.ewma_fail))
        } else {
            None
        };
        if let Some(reason) = reason {
            if !stats.senescent {
                stats.senescent = true;
                stats.senesced_at = Some(now.clone());
                new_senescence = Some(reason);
            }
        }

        // Detectar transición de grade → evento al bus.
        let min_samples = env_usize("BYEBUT_BINNING_MIN_SAMPLES", 5) as u64;
        let new_grade = compute_grade(stats, min_samples).to_string();
        if stats.last_grade.as_deref() != Some(new_grade.as_str()) {
            let from = stats.last_grade.clone();
            // No emitir evento por la calificación inicial "?" — ruido.
            if !(from.is_none() && new_grade == "?") {
                grade_change = Some((from, new_grade.clone()));
            }
            stats.last_grade = Some(new_grade);
        }
    }
    if let Some(reason) = new_senescence {
        s.senescence_events += 1;
        s.dirty_noc = true;
        audit_senescence(agent, &reason);
        write_forge_spec(agent, &reason);
        publish_senescence(agent, &reason);
        tracing::warn!("[silicon] agent senescent: {} ({})", agent, reason);
    }

    if revived_auto {
        publish_revive(agent, "auto_recovery_ewma");
        tracing::info!("[silicon] agent auto-revived: {}", agent);
    }

    // ── Grade change → evento al bus (decisiones del silicio) ──
    if let Some((from, to)) = grade_change {
        publish_grade_change(agent, from.as_deref(), &to);
    }

    // Persistencia perezosa: solo cada N records o si pasaron >30s
    // desde el último save — el hot path no paga fsync por task.
    static LAST_SAVE: Mutex<Option<Instant>> = Mutex::new(None);
    let should_save = {
        let mut last = LAST_SAVE.lock().unwrap_or_else(|e| e.into_inner());
        match *last {
            Some(t) if t.elapsed().as_secs() < 30 => false,
            _ => {
                *last = Some(Instant::now());
                true
            }
        }
    };
    if should_save {
        if s.dirty_bins {
            save_bins(&mut s);
        }
        if s.dirty_energy {
            save_energy(&mut s);
        }
        if s.dirty_noc {
            save_noc(&mut s);
        }
    }
}

// ─── Failover (binning → routing inteligente) ─────────────────────────

/// Candidatos de failover para un task_type, ordenados por calidad
/// del die: grade de celda (si existe) → grade global → success_rate.
/// Excluye `current`. El caller filtra por registry y re-valida con
/// precheck/containment — esta función solo propone, no decide.
pub fn failover_candidates(task_type: &str, current: &str) -> Vec<String> {
    if !enabled() {
        return Vec::new();
    }
    let normalized = task_type.to_ascii_lowercase();
    let min_samples = env_usize("BYEBUT_BINNING_MIN_SAMPLES", 5) as u64;
    let fam = task_family(task_type);
    let s = state().lock().unwrap_or_else(|e| e.into_inner());

    let mut scored: Vec<(u8, i64, f64, String)> = Vec::new();
    for c in crate::agent_contracts::all() {
        if c.agent == current {
            continue;
        }
        // Match laxo espejo del rule-router: algún keyword del contrato
        // es substring del task_type (o viceversa para keywords largos).
        let matches = c.task_types.iter().any(|kw| {
            let k = kw.to_ascii_lowercase();
            normalized.contains(&k) || (k.len() > 4 && k.contains(&normalized))
        });
        if !matches {
            continue;
        }
        let (grade, sr) = s
            .bins
            .agents
            .get(c.agent)
            .map(|st| {
                let g = st
                    .by_family
                    .get(&fam)
                    .filter(|fs| fs.samples() >= min_samples)
                    .map(|fs| {
                        grade_from_counts_with_ewma(
                            fs.tasks_ok,
                            fs.tasks_fail,
                            fs.ewma_fail,
                            st.senescent,
                            min_samples,
                        )
                    })
                    .unwrap_or_else(|| compute_grade(st, min_samples));
                (g, st.success_rate())
            })
            .unwrap_or(("?", 1.0));
        // "?" (sin datos) va último entre calificados pero antes que
        // los grados malos — el failover prefiere un die desconocido a
        // uno probado malo. Escala ×10 para que "?" quede entre B y C
        // como antes (desconocido > C/D/E/F, < B).
        let g_rank = match grade {
            "A" => 60,
            "B" => 50,
            "?" => 45,
            "C" => 40,
            "D" => 30,
            "E" => 20,
            "F" => 10,
            "X" => 0,
            _ => 0,
        };
        scored.push((g_rank, -(st_samples(&s, c.agent) as i64), sr, c.agent.to_string()));
    }
    scored.sort_by(|a, b| {
        b.0.cmp(&a.0)
            .then(b.1.cmp(&a.1))
            .then(b.2.partial_cmp(&a.2).unwrap_or(std::cmp::Ordering::Equal))
    });
    scored.into_iter().map(|(_, _, _, n)| n).collect()
}

fn st_samples(s: &Silicon, agent: &str) -> u64 {
    s.bins
        .agents
        .get(agent)
        .map(|st| st.samples())
        .unwrap_or(0)
}

// ─── Auto-NoC: interconexión que se reconfigura sola ──────────────────

/// Modo de interconexión: `flat` (bus único) hasta que la latencia
/// media de routing sostenida supere el umbral → `hierarchical`
/// (señal para activar buses por dominio). La decisión es cerrada:
/// los datos la toman, no un ojo humano.
fn interconnect_mode_of(s: &Silicon) -> &'static str {
    let avg_threshold = env_usize("BYEBUT_NOC_HIER_MS", 50) as u64;
    let min_routes = env_usize("BYEBUT_NOC_MIN_ROUTES", 200) as u64;
    if s.route_count >= min_routes
        && s.route_total_ms / s.route_count.max(1) > avg_threshold
    {
        "hierarchical"
    } else {
        "flat"
    }
}

/// Rehabilita uno o todos los agentes senescentes y limpia su EWMA fallido.
/// Persiste `agent_bins.json` de inmediato.
pub fn revive(agent: Option<&str>, reason: &str) -> Value {
    let mut s = state().lock().unwrap_or_else(|e| e.into_inner());
    let mut revived = Vec::new();
    for (name, st) in s.bins.agents.iter_mut() {
        let matches_target = match agent {
            Some(target) => name == target,
            None => st.senescent,
        };
        if matches_target && (st.senescent || st.ewma_fail > 0.25) {
            st.senescent = false;
            st.senesced_at = None;
            st.ewma_fail = 0.0;
            for fam in st.by_family.values_mut() {
                fam.ewma_fail = 0.0;
            }
            revived.push(name.clone());
        }
    }
    if !revived.is_empty() {
        save_bins(&mut s);
    }
    drop(s);

    for name in &revived {
        publish_revive(name, reason);
    }
    if !revived.is_empty() {
        tracing::info!("[silicon] agents revived ({}): {:?}", reason, revived);
    }

    json!({
        "ok": true,
        "revived": revived,
        "reason": reason,
    })
}

// ─── Status (la "lectura de silicio" del sistema) ─────────────────────

/// Snapshot completo de la capa de silicio — bins, energía, térmico,
/// senescencia y métricas NoC. Consumido por GET /silicon/status.
pub fn status() -> Value {
    if !enabled() {
        return json!({ "enabled": false });
    }
    let s = state().lock().unwrap_or_else(|e| e.into_inner());
    let min_samples = env_usize("BYEBUT_BINNING_MIN_SAMPLES", 5) as u64;

    let mut agents: Vec<Value> = s
        .bins
        .agents
        .iter()
        .map(|(name, st)| {
            let risk = failure_risk(st);
            json!({
                "agent": name,
                "grade": compute_grade(st, min_samples),
                "tasks_ok": st.tasks_ok,
                "tasks_fail": st.tasks_fail,
                "tasks_infra": st.tasks_infra,
                "success_rate": (st.success_rate() * 1000.0).round() / 1000.0,
                "ewma_fail": (st.ewma_fail * 1000.0).round() / 1000.0,
                "failure_risk": (risk * 1000.0).round() / 1000.0,
                "risk": risk_label(risk),
                "avg_ms": if st.samples() > 0 { st.total_ms / st.samples() } else { 0 },
                "last_seen": st.last_seen,
                "senescent": st.senescent,
                // Binning 2D: grade por celda (solo familias con datos).
                "cells": st
                    .by_family
                    .iter()
                    .filter(|(_, fs)| fs.samples() > 0)
                    .map(|(fam, fs)| {
                        (
                            fam.clone(),
                            json!({
                                "grade": grade_from_counts(
                                    fs.tasks_ok, fs.tasks_fail, st.senescent,
                                    min_samples,
                                ),
                                "samples": fs.samples(),
                                "success_rate": (fs.success_rate() * 1000.0).round() / 1000.0,
                            }),
                        )
                    })
                    .collect::<serde_json::Map<String, Value>>(),
            })
        })
        .collect();
    agents.sort_by(|a, b| a["agent"].as_str().cmp(&b["agent"].as_str()));

    let mut by_type: Vec<Value> = s
        .energy
        .by_type
        .iter()
        .map(|(k, v)| json!({ "task_family": k, "units": v }))
        .collect();
    by_type.sort_by(|a, b| b["units"].as_u64().cmp(&a["units"].as_u64()));

    let mut routes: Vec<Value> = s
        .by_task_route
        .iter()
        .map(|(k, (count, total))| {
            json!({
                "task_type": k,
                "routed": count,
                "avg_route_ms": if *count > 0 { total / count } else { 0 },
            })
        })
        .collect();
    routes.sort_by(|a, b| b["routed"].as_u64().cmp(&a["routed"].as_u64()));
    routes.truncate(20);

    // ── Predicciones: agentes en riesgo + cuellos de botella ──
    // Lo que el silicio "ve venir": quién probablemente falle y qué
    // rutas de interconexión son las más lentas.
    let mut at_risk: Vec<Value> = agents
        .iter()
        .filter(|a| a["failure_risk"].as_f64().unwrap_or(0.0) >= 0.18)
        .cloned()
        .collect();
    at_risk.sort_by(|a, b| {
        b["failure_risk"]
            .as_f64()
            .partial_cmp(&a["failure_risk"].as_f64())
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    at_risk.truncate(10);

    let mut bottleneck_routes: Vec<Value> = s
        .by_task_route
        .iter()
        .filter(|(_, (count, _))| *count >= 3)
        .map(|(k, (count, total))| {
            json!({
                "task_type": k,
                "routed": count,
                "avg_route_ms": total / count,
            })
        })
        .collect();
    bottleneck_routes.sort_by(|a, b| {
        b["avg_route_ms"]
            .as_u64()
            .cmp(&a["avg_route_ms"].as_u64())
    });
    bottleneck_routes.truncate(5);

    let mut slowest_agents: Vec<Value> = agents
        .iter()
        .filter(|a| a["avg_ms"].as_u64().unwrap_or(0) > 0)
        .cloned()
        .collect();
    slowest_agents.sort_by(|a, b| {
        b["avg_ms"].as_u64().cmp(&a["avg_ms"].as_u64())
    });
    slowest_agents.truncate(5);

    let predictions = json!({
        "at_risk_agents": at_risk,
        "bottleneck_routes": bottleneck_routes,
        "slowest_agents": slowest_agents,
    });

    let grade_counts = {
        let mut m: HashMap<String, u64> = HashMap::new();
        for a in &agents {
            let g = a["grade"].as_str().unwrap_or("?").to_string();
            *m.entry(g).or_insert(0) += 1;
        }
        m
    };

    json!({
        "enabled": true,
        "doctrine": "un chip no es poderoso por el tamaño del transistor sino por la organización de billones de interruptores simples",
        "binning": {
            "mode": binning_mode(),
            "min_samples": min_samples,
            "would_reject": s.bin_would_reject,
            "risk_gate": risk_gate_mode(),
            "risk_would_reject": s.risk_would_reject,
            "risk_high_threshold": env_f64("BYEBUT_RISK_HIGH", 0.4),
            "grade_counts": grade_counts,
            "agents": agents,
        },
        "energy": {
            "day": s.energy.day,
            "spent_units": s.energy.spent,
            "daily_cap": daily_cap(),
            "tasks_today": s.energy.tasks,
            "thermal": thermal_of(&s.energy),
            "thermal_sheds": s.thermal_sheds,
            "history": s.energy.history,
            "by_type": by_type,
        },
        "senescence": {
            "events_this_process": s.senescence_events,
            "max_tasks": env_usize("BYEBUT_SENESCENCE_MAX_TASKS", 50_000),
            "err_rate_threshold": std::env::var("BYEBUT_SENESCENCE_ERR_RATE").ok().and_then(|v| v.parse::<f64>().ok()).unwrap_or(0.5),
            "log": senescence_log_path().to_string_lossy(),
            "forge_specs_dir": forge_specs_dir().to_string_lossy(),
        },
        "noc": {
            "routed_total": s.route_count,
            "avg_route_ms": if s.route_count > 0 { s.route_total_ms / s.route_count } else { 0 },
            "max_route_ms": s.route_max_ms,
            "by_task_type": routes,
            "persisted": true,
            "state_file": noc_path().to_string_lossy(),
            "interconnect": {
                "mode": interconnect_mode_of(&s),
                "hier_threshold_ms": env_usize("BYEBUT_NOC_HIER_MS", 50),
                "min_routes": env_usize("BYEBUT_NOC_MIN_ROUTES", 200),
            },
        },
        "predictions": predictions,
        "event_bus": crate::event_hub::stats_snapshot(),
    })
}

// ─── Tests ────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex as StdMutex;

    /// Serializa los tests del módulo — comparten globals (env, state).
    static TEST_LOCK: StdMutex<()> = StdMutex::new(());

    fn setup() -> PathBuf {
        TEST_ENABLED.store(true, std::sync::atomic::Ordering::Relaxed);
        // std::env::temp_dir + nano-time: único por test, sin tempfile crate.
        let dir = std::env::temp_dir().join(format!(
            "silicon-test-{}-{}",
            std::process::id(),
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        std::fs::create_dir_all(&dir).unwrap();
        *TEST_DATA_DIR.lock().unwrap() = Some(dir.clone());
        dir
    }

    #[test]
    fn wattage_classes() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        assert_eq!(wattage("smoke_probe"), 1);
        assert_eq!(wattage("health_check"), 1);
        assert_eq!(wattage("mission_plan"), 60);
        assert_eq!(wattage("duo_debate"), 60);
        assert_eq!(wattage("codegen_rust"), 40);
        assert_eq!(wattage("oracle_prediction"), 20);
        assert_eq!(wattage("doc_summary"), 10);
    }

    #[test]
    fn required_grade_classes() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        assert_eq!(required_grade("billing_charge"), "A");
        assert_eq!(required_grade("wallet_transfer"), "A");
        assert_eq!(required_grade("db_migration_apply"), "A");
        assert_eq!(required_grade("smoke_agent_x"), "F");
        assert_eq!(required_grade("code_review"), "B");
    }

    #[test]
    fn grade_from_stats() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        let mut st = AgentStats::default();
        st.tasks_ok = 9;
        st.tasks_fail = 1;
        assert_eq!(compute_grade(&st, 5), "A");
        st.tasks_ok = 7;
        st.tasks_fail = 3;
        assert_eq!(compute_grade(&st, 5), "B");
        // Umbral relajado 2026-12-27: 0.6 ya es B; C queda <0.6.
        st.tasks_ok = 6;
        st.tasks_fail = 4; // 0.6 → B
        assert_eq!(compute_grade(&st, 5), "B");
        // Escala A–F: el viejo bucket "C" se subdivide en C/D/E/F.
        st.tasks_ok = 5;
        st.tasks_fail = 5; // 0.5 → C
        assert_eq!(compute_grade(&st, 5), "C");
        st.tasks_ok = 4;
        st.tasks_fail = 6; // ~0.4 → D
        assert_eq!(compute_grade(&st, 5), "D");
        st.tasks_ok = 2;
        st.tasks_fail = 8; // 0.2 → E
        assert_eq!(compute_grade(&st, 5), "E");
        st.tasks_ok = 0;
        st.tasks_fail = 10; // 0.0 → F
        assert_eq!(compute_grade(&st, 5), "F");
        st.senescent = true;
        assert_eq!(compute_grade(&st, 5), "X");
        let fresh = AgentStats::default();
        assert_eq!(compute_grade(&fresh, 5), "?");
    }

    #[test]
    fn binning_report_mode_advisory() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        std::env::set_var("BYEBUT_BINNING_MODE", "report");
        // Sembrar stats: agente malo para task crítica.
        {
            let mut s = state().lock().unwrap();
            s.bins.agents.insert(
                "BadAgent".to_string(),
                AgentStats {
                    tasks_ok: 1,
                    tasks_fail: 9,
                    ..Default::default()
                },
            );
        }
        // report → no rechaza pero cuenta would_reject.
        assert!(precheck("BadAgent", "billing_charge", "t1").is_none());
        let s = state().lock().unwrap();
        assert!(s.bin_would_reject >= 1);
        std::env::remove_var("BYEBUT_BINNING_MODE");
    }

    #[test]
    fn binning_enforce_rejects() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        std::env::set_var("BYEBUT_BINNING_MODE", "enforce");
        {
            let mut s = state().lock().unwrap();
            s.bins.agents.insert(
                "BadAgent".to_string(),
                AgentStats {
                    tasks_ok: 1,
                    tasks_fail: 9,
                    ..Default::default()
                },
            );
        }
        let r = precheck("BadAgent", "billing_charge", "t2");
        assert!(r.unwrap().contains("bin_grade"));
        // Task trivial (grado C) con agente grade C → pasa.
        assert!(precheck("BadAgent", "health_ping", "t3").is_none());
        // Sondas bypassean siempre.
        assert!(precheck("BadAgent", "billing_charge", "smoke-x").is_none());
        std::env::remove_var("BYEBUT_BINNING_MODE");
    }

    #[test]
    fn codegen_agent_no_longer_bypassed() {
        // Rehab 2026-12-24: CodeGenerationAgent recuperó grado B con tasks
        // reales — el bypass por agente se eliminó. Si vuelve a caer a C,
        // debe ser rechazado como cualquier otro agente (sin privilegio).
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        std::env::set_var("BYEBUT_BINNING_MODE", "enforce");
        {
            let mut s = state().lock().unwrap();
            for name in ["CodeGenerationAgent", "OtherAgent"] {
                s.bins.agents.insert(
                    name.to_string(),
                    AgentStats {
                        tasks_ok: 1,
                        tasks_fail: 9,
                        ..Default::default()
                    },
                );
            }
        }
        // plan_step exige B — un agente grado C es rechazado, incluido codegen.
        let r1 = precheck("CodeGenerationAgent", "plan_step", "cg1");
        assert!(r1.unwrap().contains("bin_grade"));
        let r2 = precheck("OtherAgent", "plan_step", "cg2");
        assert!(r2.unwrap().contains("bin_grade"));
        std::env::remove_var("BYEBUT_BINNING_MODE");
    }

    #[test]
    fn risk_gate_gates_on_prediction() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        // Agente grade B sano en promedio pero con racha reciente de
        // fallos (ewma alto) → failure_risk ≥ umbral.
        {
            let mut s = state().lock().unwrap();
            s.bins.agents.insert(
                "RiskyAgent".to_string(),
                AgentStats {
                    tasks_ok: 80,
                    tasks_fail: 20,
                    ewma_fail: 0.6,
                    ..Default::default()
                },
            );
            s.risk_would_reject = 0;
        }
        // report (default): no rechaza pero cuenta risk_would_reject.
        assert!(precheck("RiskyAgent", "doc_summary", "r1").is_none());
        {
            let s = state().lock().unwrap();
            assert!(s.risk_would_reject >= 1);
        }
        // enforce: rechaza con razón bin_risk.
        std::env::set_var("BYEBUT_RISK_GATE", "enforce");
        let r = precheck("RiskyAgent", "doc_summary", "r2");
        assert!(r.unwrap().contains("bin_risk"));
        std::env::remove_var("BYEBUT_RISK_GATE");
        // Task trivial (grado C) no se bloquea por riesgo.
        std::env::set_var("BYEBUT_RISK_GATE", "enforce");
        assert!(precheck("RiskyAgent", "health_ping", "r3").is_none());
        std::env::remove_var("BYEBUT_RISK_GATE");
    }

    #[test]
    fn thermal_shed_under_throttle() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        {
            let mut s = state().lock().unwrap();
            s.energy.day = today_utc();
            s.energy.spent = daily_cap(); // 100% → throttle
        }
        // Task trivial → shed.
        assert!(precheck("AnyAgent", "health_ping", "t4").unwrap().contains("thermal_shed"));
        // Task crítica → pasa (el trabajo importante no se sheddea).
        assert!(precheck("AnyAgent", "billing_charge", "t5").is_none());
    }

    #[test]
    fn record_updates_bins_and_energy() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        record("AgentX", "doc_summary", 120, true, None);
        record("AgentX", "doc_summary", 80, false, Some("agent_error"));
        {
            let s = state().lock().unwrap();
            let st = s.bins.agents.get("AgentX").unwrap();
            assert_eq!(st.tasks_ok, 1);
            assert_eq!(st.tasks_fail, 1);
            assert_eq!(st.total_ms, 200);
            assert_eq!(s.energy.tasks, 2);
            assert_eq!(s.energy.spent, wattage("doc_summary") * 2);
            assert!(s.dirty_energy || s.energy.spent > 0);
        }
        // caller/infra NO penalizan el grade.
        record("AgentX", "doc_summary", 10, false, Some("caller_error"));
        record("AgentX", "doc_summary", 10, false, Some("infra_error"));
        let s = state().lock().unwrap();
        let st = s.bins.agents.get("AgentX").unwrap();
        assert_eq!(st.tasks_fail, 1);
        assert_eq!(st.tasks_infra, 2);
    }

    #[test]
    fn senescence_marks_and_forge_spec() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        std::env::set_var("BYEBUT_SENESCENCE_MAX_TASKS", "3");
        std::env::set_var("BYEBUT_SENESCENCE_MIN_SAMPLES", "2");
        record("OldAgent", "doc_summary", 10, true, None);
        record("OldAgent", "doc_summary", 10, true, None);
        record("OldAgent", "doc_summary", 10, true, None);
        let s = state().lock().unwrap();
        let st = s.bins.agents.get("OldAgent").unwrap();
        assert!(st.senescent);
        assert!(st.senesced_at.is_some());
        drop(s);
        // Forge spec escrito.
        let spec = forge_specs_dir().join("OldAgent.senescence.json");
        assert!(spec.exists());
        let body: Value = serde_json::from_str(&std::fs::read_to_string(&spec).unwrap()).unwrap();
        assert_eq!(body["_meta"]["predecessor"], "OldAgent");
        // Evento append-only.
        assert!(senescence_log_path().exists());
        std::env::remove_var("BYEBUT_SENESCENCE_MAX_TASKS");
        std::env::remove_var("BYEBUT_SENESCENCE_MIN_SAMPLES");
    }

    #[test]
    fn note_route_metrics() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        note_route("code_review", 100);
        note_route("code_review", 300);
        let s = state().lock().unwrap();
        assert_eq!(s.route_count, 2);
        assert_eq!(s.route_total_ms, 400);
        assert_eq!(s.route_max_ms, 300);
        let (c, t) = s.by_task_route.get("code_review").unwrap();
        assert_eq!((*c, *t), (2, 400));
    }

    #[test]
    fn status_shape() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        record("AgentY", "code_review", 50, true, None);
        let v = status();
        assert_eq!(v["enabled"], true);
        assert!(v["binning"].is_object());
        assert!(v["energy"].is_object());
        assert!(v["senescence"].is_object());
        assert!(v["noc"].is_object());
        assert!(v["event_bus"].is_object());
        // Auto-NoC: modo de interconexión expuesto en status.
        assert_eq!(v["noc"]["interconnect"]["mode"], "flat");
    }

    #[test]
    fn binning_2d_cell_overrides_global_grade() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        std::env::set_var("BYEBUT_BINNING_MODE", "enforce");
        {
            let mut s = state().lock().unwrap();
            // Agente globalmente excelente (grade A) pero su celda
            // (agente × familia "billing") es un desastre (grade C).
            let mut fam_bad = FamilyStats::default();
            fam_bad.tasks_ok = 1;
            fam_bad.tasks_fail = 9;
            let mut by_family = HashMap::new();
            by_family.insert("billing".to_string(), fam_bad);
            s.bins.agents.insert(
                "SplitAgent".to_string(),
                AgentStats {
                    tasks_ok: 90,
                    tasks_fail: 10,
                    by_family,
                    ..Default::default()
                },
            );
        }
        // La task crítica de billing usa la CELDA (C) → reject.
        let r = precheck("SplitAgent", "billing_charge", "d1");
        assert!(r.unwrap().contains("bin_grade"));
        // Una task de otra familia (grade global A) pasa.
        assert!(precheck("SplitAgent", "health_ping", "d2").is_none());
        std::env::remove_var("BYEBUT_BINNING_MODE");
    }

    #[test]
    fn binning_2d_cell_needs_min_samples() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        std::env::set_var("BYEBUT_BINNING_MODE", "enforce");
        {
            let mut s = state().lock().unwrap();
            // Celda con pocas muestras (<5): no puede tumbar al agente —
            // el grade global (A) manda hasta que la celda madure.
            let mut fam = FamilyStats::default();
            fam.tasks_fail = 3;
            let mut by_family = HashMap::new();
            by_family.insert("billing".to_string(), fam);
            s.bins.agents.insert(
                "YoungCell".to_string(),
                AgentStats {
                    tasks_ok: 50,
                    tasks_fail: 5,
                    by_family,
                    ..Default::default()
                },
            );
        }
        assert!(precheck("YoungCell", "billing_charge", "d3").is_none());
        std::env::remove_var("BYEBUT_BINNING_MODE");
    }

    #[test]
    fn failover_candidates_exclude_current_and_rank() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        // "doc_verify" matchea DocsVerifierAgent (kw exacta) y
        // TestExecutionAgent (kw "verify") — dos candidatos reales.
        let cands = failover_candidates("doc_verify", "NobodyAgent");
        assert!(cands.contains(&"DocsVerifierAgent".to_string()));
        assert!(cands.contains(&"TestExecutionAgent".to_string()));
        assert!(!cands.contains(&"NobodyAgent".to_string()));
        let mut sorted = cands.clone();
        sorted.sort();
        sorted.dedup();
        assert_eq!(cands.len(), sorted.len());
        // Con stats sembradas en la familia "doc", el grade A debe
        // rankear antes que el grade C.
        {
            let mut s = state().lock().unwrap();
            for (agent, ok, fail) in [
                ("DocsVerifierAgent", 20u64, 0u64),
                ("TestExecutionAgent", 0u64, 20u64),
            ] {
                let mut fam = FamilyStats::default();
                fam.tasks_ok = ok;
                fam.tasks_fail = fail;
                let mut by_family = HashMap::new();
                by_family.insert("doc".to_string(), fam);
                s.bins.agents.insert(
                    agent.to_string(),
                    AgentStats {
                        tasks_ok: ok,
                        tasks_fail: fail,
                        by_family,
                        ..Default::default()
                    },
                );
            }
        }
        let cands2 = failover_candidates("doc_verify", "NobodyAgent");
        let pos_good = cands2.iter().position(|a| a == "DocsVerifierAgent").unwrap();
        let pos_bad = cands2.iter().position(|a| a == "TestExecutionAgent").unwrap();
        assert!(pos_good < pos_bad, "grade A debe rankear antes que grade C: {cands2:?}");
    }

    #[test]
    fn sanitize_and_revive_clear_stale_senescence() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        let mut bins = BinsFile::default();
        bins.agents.insert(
            "PhantomSenescent".to_string(),
            AgentStats {
                senescent: true,
                ewma_fail: 0.0,
                tasks_ok: 0,
                tasks_fail: 0,
                ..Default::default()
            },
        );
        let cleaned = sanitize_loaded_bins(bins);
        assert!(!cleaned.agents["PhantomSenescent"].senescent);

        {
            let mut s = state().lock().unwrap();
            s.bins.agents.insert(
                "ReviveTarget".to_string(),
                AgentStats {
                    senescent: true,
                    ewma_fail: 0.85,
                    tasks_ok: 2,
                    tasks_fail: 8,
                    ..Default::default()
                },
            );
        }
        let res = revive(Some("ReviveTarget"), "manual_test");
        assert_eq!(res["revived"].as_array().unwrap().len(), 1);
        let s = state().lock().unwrap();
        let st = &s.bins.agents["ReviveTarget"];
        assert!(!st.senescent);
        assert_eq!(st.ewma_fail, 0.0);
    }

    #[test]
    fn agent_grade_and_meets_floor_respect_threshold() {
        let _g = TEST_LOCK.lock().unwrap();
        let _d = setup();
        {
            let mut s = state().lock().unwrap();
            s.bins.agents.insert(
                "PatchAgent".to_string(),
                AgentStats {
                    tasks_ok: 52,
                    tasks_fail: 8, // ~86.7% → B
                    ..Default::default()
                },
            );
            s.bins.agents.insert(
                "WorkspaceWriterAgent".to_string(),
                AgentStats {
                    tasks_ok: 3,
                    tasks_fail: 7, // 30% → D
                    ..Default::default()
                },
            );
            s.bins.agents.insert(
                "SenescentWriter".to_string(),
                AgentStats {
                    tasks_ok: 10,
                    tasks_fail: 2,
                    senescent: true,
                    ..Default::default()
                },
            );
        }
        assert_eq!(agent_grade_for("PatchAgent", "plan_step"), "B");
        assert!(meets_floor("PatchAgent", "plan_step"));
        assert_eq!(agent_grade_for("WorkspaceWriterAgent", "plan_step"), "D");
        assert!(!meets_floor("WorkspaceWriterAgent", "plan_step"));
        assert_eq!(agent_grade_for("SenescentWriter", "plan_step"), "X");
        assert!(!meets_floor("SenescentWriter", "plan_step"));
        assert_eq!(agent_grade_for("UnknownWriter", "plan_step"), "?");
        assert!(meets_floor("UnknownWriter", "plan_step"));
    }

    #[test]
    fn ewma_recovery_lifts_recovering_agent_honestly() {
        // WorkspaceWriterAgent real: 6 ok / 6 fail (hist 50% → C), pero ewma_fail=0.291
        // (recent 70.9%) → blend 60.45% → B.
        assert_eq!(grade_from_counts_with_ewma(6, 6, 0.291, false, 5), "B");
        // CodeGenerationAgent real: 8 ok / 7 fail (hist 53.3%), ewma_fail=0.415
        // (recent 58.5%) → blend 55.9% → sigue C (no regala B).
        assert_eq!(grade_from_counts_with_ewma(8, 7, 0.415, false, 5), "C");
        // Pocos éxitos (< min_samples) → NO infla con EWMA.
        assert_eq!(grade_from_counts_with_ewma(2, 8, 0.10, false, 5), "E");
        // Senescente siempre X.
        assert_eq!(grade_from_counts_with_ewma(10, 2, 0.05, true, 5), "X");
        // Con stretch activo: C (4) en tarea B (5) pasa; D (3) no pasa.
        assert_eq!(grade_meets_floor_with_stretch("C", "B"), (true, true));
        assert_eq!(grade_meets_floor_with_stretch("D", "B"), (false, false));
    }
}
