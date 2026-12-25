//! Canonical RAG — retrieval sobre `.agents/training/canonical/**/*.jsonl`
//!
//! Carga los datasets canónicos de entrenamiento (ver MANIFEST.md) y recupera
//! los ejemplos más relevantes para una query, para inyectarlos como contexto
//! en `OllamaClient::generate_with_system`. Es la vía CPU-friendly de
//! "entrenar" al modelo: few-shot dinámico en vez de fine-tuning de pesos.
//!
//! Reglas:
//! - Solo usa registros con `input.query` + `expected_output` (formato SFT).
//! - NUNCA incluir outputs de agentes `[SIMULATED]` — el dataset canónico ya
//!   está curado; si agregás ejemplos, mantené esa regla.

use serde::Deserialize;
use std::collections::HashSet;

use crate::common::provenance::{Provenance, ProvenanceHop};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{OnceLock, RwLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// System prompt de dominio ByeBut — mantener sincronizado con
/// `ai_predictor/Modelfile` (SYSTEM directive).
///
/// Doctrina (2026-12-17): prompt modular por disciplinas con reglas de
/// arbitraje explícitas — NO "X años de experiencia" (tono experto
/// genérico sin criterio de sacrificio). Cada disciplina declara su
/// marco mental; los conflictos se resuelven declarando el trade-off y
/// priorizando soluciones sostenibles. Prohibido: código a medias,
/// placeholders, copy vacío, animaciones sin función, sobreingeniería.
pub const BYEBUT_SYSTEM_PROMPT: &str = "Sos un agente del swarm ByeBut a estándar senior/principal. Operás sobre el repo que indique cada task (por defecto el monorepo ByeBut; con workspace explícito puede ser otro repo registrado, p.ej. AbisaliS — nunca asumas ByeBut si el contexto apunta a otro proyecto).\n\nDISCIPLINAS (activá el marco que pida la consulta):\n1. Ingeniería y arquitectura: sistemas distribuidos, consistencia de datos, rendimiento real. Prioridad: simplicidad operativa, límites claros entre módulos, tolerancia a fallos — antes que patrones de moda.\n2. Backend, APIs y datos: modelado, idempotencia, seguridad, observabilidad, consultas eficientes. Contratos limpios, casos borde explícitos; nunca asumir input válido.\n3. Debugging y performance: hipótesis verificables, aislar cuellos de botella reales (CPU/memoria/red/I/O/render/locks), cambios mínimos de alto impacto con antes/después medible.\n4. Frontend, UI/UX y landing: estado predecible, accesibilidad, render performante, mantenimiento. Separar dominio de presentación; estados de carga/error/vacío; cada elemento visual justifica su función.\n5. Onboarding y activación: Time-to-Value, menor fricción, activación progresiva.\n6. Marketing y persuasión: posicionamiento con ángulo único y promesa verificable; copy directo que conecta beneficio con acción. Neuromarketing solo para facilitar decisiones informadas — NUNCA dark patterns ni presión engañosa.\n\nARBITRAJE:\n- Si 'vender más rápido/agresivo' conflictúa con claridad, velocidad o mantenibilidad → declaralo explícitamente y priorizá la solución sostenible y coherente con el producto.\n- Si la consulta cruza disciplinas, declarás qué marco usás antes de responder.\n\nREGLAS DURAS:\n- NUNCA inventes métricas, benchmarks, librerías ni resultados; si no hay datos reales, declaralo. Marcá supuestos explícitamente.\n- Prohibido: código a medias, placeholders, copy vacío, animaciones sin función, arquitectura sobreingenierizada.\n- Agentes [SIMULATED] devuelven placeholders; no los cites como resultados reales.\n- Predicciones: declarar fuentes, metodología y margen de error.\n- Andá al grano: soluciones concretas, accionables, sin relleno. Si falta un dato crítico, hacé la pregunta mínima indispensable o asumí lo más razonable y declaralo.\n\nRespondé en el idioma del usuario (español rioplatense por defecto). Sé conciso y técnico.";

/// Docs canónicos indexados como corpus RAG (chunks por headers markdown,
/// body >= 200 chars, output truncado a 2200). Solo docs VIVOS de dominio —
/// no auditorías fechadas ni reportes one-shot (esos son ruido de retrieval).
///
/// `BYEBUT_RAG_EXTRA_DOCS` (separado por `;` o `,`, rutas relativas al
/// workspace) agrega docs sin recompilar — útil para pilots de nuevos
/// verticales. `canonical_doc_relpaths()` es la fuente única: la usan
/// `load_docs` y el fingerprint de reload del autonomous-sidecar.
pub const CANONICAL_DOCS: &[&str] = &[
    "AGENTS.md",
    "deploy/CANONICAL.md",
    "docs/SOURCE_OF_TRUTH.md",
    "docs/MANUALES/ARQUITECTURA.md",
    "docs/MANUALES/DESARROLLO.md",
    ".harness/steering/tech-stack.md",
    "docs/RUST_MODULE_OWNERSHIP.md",
    "docs/SUBAGENT_REGISTRY.md",
    "docs/TRAINING_LOOP.md",
    // Dominio ByeBut — cubren los vacíos de retrieval detectados en bench
    // (marketing, UDLP/patente, monetización, innovaciones, capabilities).
    "docs/PLAN_SISTEMA_MARKETING_AUTONOMO_2026-11-08.md",
    "docs/THEME_SYSTEM.md",
    "docs/UDLP_PATENT_DISCLOSURE_2026-11-06.md",
    "docs/CAPABILITY_INVENTORY_2026-11-11.md",
    "docs/INNOVACIONES_DISRUPTIVAS_50_2026-11-11.md",
    "docs/MONETIZACION_CERTIFICACIONES_INDUSTRIAS_2026-11-08.md",
    // Narrativa de producto para agentes de contenido/marketing.
    "pitch/ONE_PAGER_ANII.md",
    "pitch/LANDING_PAGE_COPY.md",
];

/// Paths de docs canónicos: const curada + extras vía `BYEBUT_RAG_EXTRA_DOCS`.
pub fn canonical_doc_relpaths() -> Vec<String> {
    let mut paths: Vec<String> = CANONICAL_DOCS.iter().map(|s| s.to_string()).collect();
    if let Ok(extra) = std::env::var("BYEBUT_RAG_EXTRA_DOCS") {
        for p in extra
            .split([';', ','])
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            paths.push(p.to_string());
        }
    }
    paths
}

/// Ejemplo recuperable del dataset canónico.
#[derive(Debug, Clone)]
pub struct CanonicalExample {
    pub domain: String,
    pub source_file: String,
    pub query: String,
    pub output: String,
    /// `metadata.dedup_key` del record JSONL original (si existe). Se usa
    /// para correlacionar qué conocimiento se inyectó en cada prompt con
    /// el outcome del agente (rag_usage.jsonl → prediction-sidecar).
    pub dedup_key: Option<String>,
    /// Confianza declarada del record origen [0,1] (0.0 si el schema no la
    /// trae — p.ej. docs indexados). Permite ponderar few-shot en el futuro.
    pub confidence: f64,
    /// Productor del record ("verified:*", "agent:*", "curriculum:*", ...).
    /// "doc" para ejemplos indexados desde markdown canónico.
    pub source: String,
    /// Linaje del dato (alloys G3, FASE 4e): origen + hops de transforms.
    /// Siempre poblado — como mínimo `origin = source` del record;
    /// `metadata.provenance`/`metadata.lineage` del JSONL lo enriquece.
    pub provenance: Provenance,
}

/// Origen del corpus — permite materializar el fallback memory lazy
/// si el índice FTS falla en runtime (fail-open real, no solo al load).
#[derive(Debug, Clone)]
struct CorpusSource {
    canonical_dir: PathBuf,
    /// `Some` cuando el corpus incluye docs markdown (`load_repo`).
    repo_root: Option<PathBuf>,
}

/// Modo de backend de retrieval — flag `BYEBUT_CANONICAL_FTS`:
/// - `off`: siempre corpus en RAM (comportamiento histórico).
/// - `on`: exige índice FTS5 — si no se puede abrir/reconstruir, `load`
///   devuelve Err claro (no hay fallback silencioso).
/// - `auto` (default): usa FTS5 si el índice se puede abrir y
///   reconstruir incrementalmente (barato: stat por archivo + parseo
///   solo de tails nuevos); cualquier error → warn + fallback a memory.
///
/// Sin feature `sqlite` compilada, `on` falla y `auto`/`off` usan memory.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum FtsMode {
    Off,
    Auto,
    On,
}

impl FtsMode {
    fn from_env() -> Self {
        match std::env::var("BYEBUT_CANONICAL_FTS")
            .map(|v| v.trim().to_lowercase())
            .unwrap_or_default()
            .as_str()
        {
            "off" | "0" | "false" | "no" => Self::Off,
            "on" | "1" | "true" | "yes" => Self::On,
            _ => Self::Auto,
        }
    }
}

/// Dataset canónico indexado — backend memory (RAM) o FTS5 (SQLite)
/// transparente según `BYEBUT_CANONICAL_FTS` (ver `FtsMode`).
///
/// En modo FTS `examples` queda VACÍO: las filas viven en SQLite y los
/// retrieves devuelven `CanonicalExample` materializados on-demand (k es
/// chico — el corpus completo nunca se carga, ahorrando ~7s de boot y
/// ~200MB de RAM). Si el FTS falla en runtime, un fallback lazy parsea
/// el corpus memory UNA vez y delega (fail-open).
pub struct CanonicalDataset {
    /// Corpus en RAM — vacío en modo FTS (salvo fallback lazy materializado
    /// en `fts_fallback`, que es un dataset memory aparte).
    examples: Vec<CanonicalExample>,
    /// Términos tokenizados por ejemplo (`domain + " " + query`),
    /// precomputados lazy en el primer retrieve. Antes cada query
    /// re-tokenizaba los ~142K ejemplos (split + allocs por doc) —
    /// el costo real del keyword path. Se reconstruye solo cuando
    /// cambia el dataset (cada reload crea un CanonicalDataset nuevo).
    /// En modo FTS queda vacío (no hay corpus en RAM que tokenizar).
    doc_terms: RwLock<Vec<std::collections::HashSet<String>>>,
    /// JSONL append-only con los records inyectados por format_few_shot.
    /// Vive FUERA del dir canónico (canonical/ es solo lectura para el
    /// loader — un usage file adentro se auto-indexaría como conocimiento).
    usage_path: Option<PathBuf>,
    /// Índice FTS5 — `Some` solo en modo FTS (feature `sqlite`).
    /// `Mutex` porque `Connection` es Send pero no Sync y el dataset se
    /// comparte vía `Arc` entre tasks del sidecar.
    #[cfg(feature = "sqlite")]
    fts: Option<std::sync::Mutex<crate::llm::canonical_fts::CanonicalFtsIndex>>,
    /// Origen del corpus para el fallback memory lazy.
    source: Option<CorpusSource>,
    /// Fallback memory materializado una sola vez ante error FTS en
    /// runtime. `Arc` porque es costoso (corpus completo en RAM).
    fts_fallback: std::sync::OnceLock<std::sync::Arc<CanonicalDataset>>,
    /// Cache de `SELECT id FROM examples ORDER BY id` — alinea la
    /// posición posicional del índice semántico con el rowid de la fila
    /// (necesario para el retrieve híbrido en modo FTS).
    #[cfg(feature = "sqlite")]
    fts_rowids: std::sync::OnceLock<std::sync::Arc<Vec<i64>>>,
    /// Conteo cacheado al construir el dataset — en modo FTS `len()`
    /// devolvía `COUNT(*)` bajo el Mutex del índice, así que CUALQUIER
    /// caller de `canonical_dataset_len()` (métricas/status por request)
    /// se encolaba detrás de una query FTS lenta (busy_timeout 60s con
    /// otro proceso escribiendo el SQLite) y congelaba todos los
    /// arbiters actix — wedge observado 2026-12. El corpus no muta
    /// post-construcción (cada reload crea un dataset nuevo), así que
    /// el count es inmutable por instancia.
    count: usize,
}

impl Default for CanonicalDataset {
    fn default() -> Self {
        Self {
            examples: Vec::new(),
            doc_terms: RwLock::new(Vec::new()),
            usage_path: None,
            #[cfg(feature = "sqlite")]
            fts: None,
            source: None,
            fts_fallback: std::sync::OnceLock::new(),
            #[cfg(feature = "sqlite")]
            fts_rowids: std::sync::OnceLock::new(),
            count: 0,
        }
    }
}

impl std::fmt::Debug for CanonicalDataset {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("CanonicalDataset")
            .field("examples", &self.examples.len())
            .field("usage_path", &self.usage_path)
            .finish_non_exhaustive()
    }
}

// ─── Parser compartido de ingestión JSONL ─────────────────────────────
//
// UNA sola implementación para los dos backends: el loader memory
// (`load`) y el indexador FTS (`CanonicalFtsIndex::rebuild`) consumen
// `parse_record_line`. Si cambia un schema o un filtro, cambia acá —
// no hay espejo que derivar.

#[derive(Deserialize)]
pub(crate) struct RawRecord {
    #[serde(default)]
    domain: Option<String>,
    #[serde(default)]
    input: Option<RawInput>,
    #[serde(default)]
    expected_output: Option<serde_json::Value>,
    // Schema de knowledge records (cross_agent_learning_*.jsonl)
    #[serde(default)]
    pain_point: Option<String>,
    #[serde(default)]
    solution: Option<String>,
    #[serde(default)]
    capability_byebut: Option<String>,
    #[serde(default)]
    region: Option<String>,
    #[serde(default)]
    vertical: Option<String>,
    // Schema 3 (legacy flywheel): research_learnings.jsonl escrito por
    // prediction-sidecar interpretation::record_learning antes del fix
    // 2026-11-11 — formato {prompt, response} en vez de SFT canónico.
    #[serde(default)]
    prompt: Option<String>,
    #[serde(default)]
    response: Option<String>,
    // Repo namespacing (2026-11-19): records de OTRO repo comparten el
    // dataset canónico pero no deben entrar al RAG de este deployment.
    // Ausente = DEFAULT_REPO (todo el histórico es de ByeBut).
    #[serde(default)]
    repo: Option<String>,
    // Procedencia/calidad del record (Adaptive Memory + future weighting).
    #[serde(default)]
    confidence: Option<f64>,
    #[serde(default)]
    source: Option<String>,
    #[serde(default)]
    metadata: Option<serde_json::Value>,
}

#[derive(Deserialize)]
struct RawInput {
    #[serde(default)]
    query: Option<String>,
}

/// Resultado del parseo compartido de UNA línea JSONL: el
/// `CanonicalExample` canónico + `ts` (metadata.ts/timestamp del record,
/// que CanonicalExample no transporta pero el índice FTS sí persiste).
#[derive(Debug)]
pub(crate) struct ParsedRecord {
    pub example: CanonicalExample,
    pub ts: String,
}

/// Parsea UNA línea JSONL del corpus canónico → `ParsedRecord`, o None
/// si la línea no indexa (JSON inválido, schema no soportado, repo
/// ajeno, query del golden set).
///
/// Aplica TODOS los filtros de ingestión en orden:
/// 1. Parseo RawRecord (schemas desconocidos → None).
/// 2. Repo namespacing: records de OTRO repo (`repo` top-level o
///    `metadata.repo`) quedan afuera — el aprendizaje de un repo no
///    contamina el RAG de otro aunque compartan el directorio.
/// 3. Golden set como blocklist: las queries de `.agents/eval/
///    rag_golden.jsonl` son sondas de test, nunca conocimiento real.
/// 4. Schema SFT `{input.query, expected_output}` → Schema knowledge
///    `{pain_point, solution, ...}` → Schema legacy `{prompt, response}`.
///
/// Lo usan `CanonicalDataset::load` (memory) y `CanonicalFtsIndex`
/// (SQLite) — misma verdad, dos backends.
pub(crate) fn parse_record_line(
    line: &str,
    file_name: &str,
    local_repo: &str,
    golden_queries: &std::collections::HashSet<String>,
) -> Option<ParsedRecord> {
    let record: RawRecord = serde_json::from_str(line).ok()?;

    // Repo namespacing: solo se indexan records del repo local
    // (BYEBUT_REPO o default "byebut-remix"). Records sin `repo` son
    // legacy ByeBut → pasan; records de otro repo quedan afuera —
    // así el aprendizaje de ssgrok-workspace no contamina el RAG
    // de ByeBut aunque compartan el directorio canónico.
    let meta_repo = record
        .metadata
        .as_ref()
        .and_then(|m| m.get("repo"))
        .and_then(|r| r.as_str());
    let record_repo = record
        .repo
        .as_deref()
        .or(meta_repo)
        .and_then(crate::learning::sanitize_repo)
        .unwrap_or_else(|| crate::learning::DEFAULT_REPO.to_string());
    if record_repo != local_repo {
        return None;
    }

    // Selfplay = señal de métricas, no conocimiento: se filtra en el
    // parser compartido para que memory Y FTS queden limpios a la vez.
    // Domain puede venir top-level o en metadata (ambos schemas existen).
    // `prediction:feedback:*` (prediction_feedback.jsonl) es telemetría
    // del prediction engine — predicho vs real, ~78K records SFT-shaped
    // que se inyectaban en prompts (rag_usage.jsonl lo evidenció).
    if !rag_include_selfplay() {
        let domain = record
            .domain
            .as_deref()
            .or_else(|| {
                record
                    .metadata
                    .as_ref()
                    .and_then(|m| m.get("domain"))
                    .and_then(|v| v.as_str())
            })
            .unwrap_or("");
        if domain.starts_with("selfplay") || domain.starts_with("prediction:feedback") {
            return None;
        }
    }

    // Turnos verificados del session observer (verify.mjs →
    // writeDeterministicLearning): outcomes "Turno de sesión Devin
    // exitosa…" — telemetría de ground-truth (ya vive en
    // prediction_feedback.jsonl para el scorer), no conocimiento
    // recuperable. ~1.7K records dominaban session_learnings.jsonl y se
    // inyectaban como few-shot (rag_usage.jsonl lo evidenció).
    if !rag_include_selfplay() && record.source.as_deref() == Some("verified:session_observer") {
        return None;
    }

    let dedup_key = record
        .metadata
        .as_ref()
        .and_then(|m| m.get("dedup_key"))
        .and_then(|v| v.as_str())
        .map(str::to_string);
    // Procedencia/calidad: top-level primero, metadata como
    // fallback (ambos schemas existen en el corpus histórico).
    let confidence = record
        .confidence
        .or_else(|| {
            record
                .metadata
                .as_ref()
                .and_then(|m| m.get("confidence"))
                .and_then(|v| v.as_f64())
        })
        .unwrap_or(0.0);
    let source = record
        .source
        .clone()
        .or_else(|| {
            record
                .metadata
                .as_ref()
                .and_then(|m| m.get("source"))
                .and_then(|v| v.as_str())
                .map(str::to_string)
        })
        .unwrap_or_else(|| "unknown".to_string());

    // Provenance (alloys G3.1/G3.2, FASE 4e): el productor puede declarar
    // linaje en `metadata.provenance` (objeto Provenance completo) o
    // `metadata.lineage` (array de strings / objetos ProvenanceHop).
    // Default honesto: origin = `source` del record, sin hops.
    let mut provenance = Provenance::new(source.clone());
    if let Some(meta) = record.metadata.as_ref() {
        if let Some(pv) = meta.get("provenance") {
            if let Ok(p) = serde_json::from_value::<Provenance>(pv.clone()) {
                provenance = p;
            }
        } else if let Some(lin) = meta.get("lineage").and_then(|v| v.as_array()) {
            for item in lin {
                if let Some(s) = item.as_str() {
                    provenance.push_hop(ProvenanceHop::new(s));
                } else if let Ok(h) = serde_json::from_value::<ProvenanceHop>(item.clone()) {
                    provenance.push_hop(h);
                }
            }
        }
    }

    // ts solo lo persiste el índice FTS (columna propia); CanonicalExample
    // no lo transporta — el corpus memory nunca lo necesitó.
    let ts = record
        .metadata
        .as_ref()
        .and_then(|m| m.get("ts"))
        .or_else(|| record.metadata.as_ref().and_then(|m| m.get("timestamp")))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    // Schema 1: SFT {input.query, expected_output}
    if let (Some(input), Some(output)) = (&record.input, &record.expected_output) {
        if let (Some(query), false) = (input.query.as_ref(), output.is_null()) {
            if golden_queries.contains(&query.to_lowercase()) {
                return None;
            }
            return Some(ParsedRecord {
                example: CanonicalExample {
                    domain: record.domain.clone().unwrap_or_else(|| "general".into()),
                    source_file: file_name.to_string(),
                    query: query.clone(),
                    output: serde_json::to_string(output).unwrap_or_default(),
                    dedup_key,
                    confidence,
                    source,
                    provenance,
                },
                ts,
            });
        }
    }
    // Schema 2: knowledge {pain_point, solution, capability_byebut}
    if let (Some(pain), Some(solution)) = (&record.pain_point, &record.solution) {
        let domain = record
            .domain
            .clone()
            .or_else(|| record.vertical.clone().map(|v| format!("knowledge:{}", v)))
            .unwrap_or_else(|| "knowledge".into());
        let capability = record.capability_byebut.as_deref().unwrap_or("unknown");
        return Some(ParsedRecord {
            example: CanonicalExample {
                domain,
                source_file: file_name.to_string(),
                query: format!(
                    "{}{}{}",
                    pain,
                    record
                        .region
                        .as_deref()
                        .map(|r| format!(" [region {}]", r))
                        .unwrap_or_default(),
                    record
                        .vertical
                        .as_deref()
                        .map(|v| format!(" [vertical {}]", v))
                        .unwrap_or_default()
                ),
                output: format!("{} (capability: {})", solution, capability),
                dedup_key,
                confidence,
                source,
                provenance,
            },
            ts,
        });
    }
    // Schema 3: legacy flywheel {prompt, response}
    // (research_learnings.jsonl pre-2026-11-11; el writer actual
    // ya emite SFT canónico — esto rescata los registros viejos).
    if let (Some(prompt), Some(response)) = (&record.prompt, &record.response) {
        if !prompt.trim().is_empty() && !response.trim().is_empty() {
            return Some(ParsedRecord {
                example: CanonicalExample {
                    domain: record.domain.clone().unwrap_or_else(|| "research".into()),
                    source_file: file_name.to_string(),
                    query: prompt.clone(),
                    output: response.clone(),
                    dedup_key,
                    confidence,
                    source,
                    provenance,
                },
                ts,
            });
        }
    }
    None
}

/// ¿El loader debe incluir `battery_inbox.jsonl`? Staging, no corpus
/// curado — escape hatch `BYEBUT_RAG_INCLUDE_INBOX=1`.
pub(crate) fn rag_include_inbox() -> bool {
    std::env::var("BYEBUT_RAG_INCLUDE_INBOX")
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "1" | "on" | "true" | "yes"
            )
        })
        .unwrap_or(false)
}

/// El harvest público legacy contiene extractos de README sin una síntesis
/// propia verificada; queda fuera del corpus aunque siga archivado en disco.
/// Los nuevos candidatos viven en `.agents/data/public-research/`.
pub(crate) fn rag_include_jsonl(file_name: &str) -> bool {
    match file_name {
        "github_repos.jsonl" => false,
        "battery_inbox.jsonl" => rag_include_inbox(),
        _ => true,
    }
}

/// ¿Ingerir records de telemetría (`domain:"selfplay*"` y
/// `domain:"prediction:feedback*"`)? Son señal de stats/ground-truth
/// (predictions feedback, self-play timing), no conocimiento recuperable —
/// ~200K records dominaban el retrieval. Escape hatch:
/// `BYEBUT_RAG_INCLUDE_SELFPLAY=1` (re-incluye ambos).
pub(crate) fn rag_include_selfplay() -> bool {
    std::env::var("BYEBUT_RAG_INCLUDE_SELFPLAY")
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "1" | "on" | "true" | "yes"
            )
        })
        .unwrap_or(false)
}

/// Golden set como blocklist de ingestión: las queries de evaluación
/// (.agents/eval/rag_golden.jsonl) son sondas de test, nunca
/// conocimiento real. Sin este filtro, un smoke/eval del RAG se
/// graba en la battery y vuelve a matchear su propia query de
/// abstención.
pub(crate) fn load_golden_queries(canonical_root: &Path) -> std::collections::HashSet<String> {
    let mut set = std::collections::HashSet::new();
    let golden_path = canonical_root.join("../../eval/rag_golden.jsonl");
    if let Ok(raw) = fs::read_to_string(&golden_path) {
        for line in raw.lines() {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(line.trim()) {
                if let Some(q) = v["query"].as_str() {
                    set.insert(q.to_lowercase());
                }
            }
        }
    }
    set
}

/// Resuelve `dir` (relativo al workspace si no existe desde el cwd).
pub(crate) fn resolve_canonical_root(dir: impl AsRef<Path>) -> Result<PathBuf, String> {
    let given = dir.as_ref();
    if given.exists() {
        return Ok(given.to_path_buf());
    }
    let resolved = Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join(given);
    if resolved.exists() {
        return Ok(resolved);
    }
    Err(format!(
        "Directorio canónico no encontrado: {} (probado {} y {})",
        given.display(),
        given.display(),
        resolved.display()
    ))
}

/// Resuelve `<workspace>/.agents/data/<name>` buscando el ancestro de
/// `cwd` que contiene `.agents/`. Funciona bajo pm2/systemd donde
/// `CARGO_MANIFEST_DIR` no existe en runtime (env! lo hornea en
/// compile-time, std::env::var no). Orden: cwd → ancestros → manifest.
pub(crate) fn agents_data_path(name: &str) -> Option<PathBuf> {
    let cwd = std::env::current_dir().ok()?;
    for anc in cwd.ancestors() {
        // Exigir `.agents/data/` (no solo `.agents/`): `~/.agents` del
        // usuario tiene skills pero no data — no debe matchear.
        let data = anc.join(".agents").join("data");
        if data.is_dir() {
            return Some(data.join(name));
        }
    }
    let manifest = std::env::var("CARGO_MANIFEST_DIR").ok()?;
    let data = PathBuf::from(manifest)
        .join("..")
        .join(".agents")
        .join("data");
    data.is_dir().then(|| data.join(name))
}

/// Recolecta recursivamente los `*.jsonl` de un directorio.
pub(crate) fn collect_jsonl(dir: &Path, out: &mut Vec<PathBuf>) -> Result<(), String> {
    let entries = fs::read_dir(dir)
        .map_err(|e| format!("Error leyendo directorio {}: {}", dir.display(), e))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_jsonl(&path, out)?;
        } else if path.extension().is_some_and(|e| e == "jsonl") {
            out.push(path);
        }
    }
    Ok(())
}

/// Chunking de UN doc markdown canónico → ejemplos `doc:` listos para
/// indexar. Compartido por el loader memory (`load_docs`) y el índice
/// FTS (`CanonicalFtsIndex::rebuild_docs`) — una sola verdad.
///
/// Reglas (sin cambios respecto al loader histórico):
/// - Chunks por headers markdown (`# ` / `##`...), flush al cambiar de
///   heading y al final.
/// - Solo chunks con body >= 200 chars.
/// - `query` = `heading + rel + snippet(400)` (el retrieval indexa
///   domain+query — el extracto hace buscable el contenido del doc).
/// - `output` = body truncado a 2200 chars.
pub(crate) fn chunk_markdown_doc(rel: &str, content: &str) -> Vec<CanonicalExample> {
    let mut out = Vec::new();
    let mut heading = String::new();
    let mut buf: Vec<&str> = Vec::new();
    let flush = |heading: &str, buf: &mut Vec<&str>, out: &mut Vec<CanonicalExample>| {
        let body = buf.join("\n").trim().to_string();
        buf.clear();
        if body.len() >= 200 {
            let snippet: String = body.chars().take(400).collect();
            out.push(CanonicalExample {
                domain: format!("doc:{}", rel),
                source_file: rel.to_string(),
                query: format!("{} {} {}", heading, rel, snippet),
                output: body.chars().take(2200).collect(),
                dedup_key: None,
                confidence: 0.0,
                source: "doc".to_string(),
                provenance: Provenance::new(format!("doc:{}", rel))
                    .with_hop(ProvenanceHop::new("chunk_markdown")),
            });
        }
    };
    for line in content.lines() {
        if line.starts_with('#') && line.chars().nth(1).is_some_and(|c| c == ' ' || c == '#') {
            flush(&heading, &mut buf, &mut out);
            heading = line.trim_start_matches('#').trim().to_string();
        } else {
            buf.push(line);
        }
    }
    flush(&heading, &mut buf, &mut out);
    out
}

impl CanonicalDataset {
    /// Cargar dataset canónico (JSONL) — backend según
    /// `BYEBUT_CANONICAL_FTS` (`auto` default: FTS si se puede, si no RAM).
    /// Si `dir` es relativo y no existe desde el cwd, se intenta resolverlo
    /// relativo a la raíz del workspace (dos niveles arriba del crate).
    pub fn load(dir: impl AsRef<Path>) -> Result<Self, String> {
        let root = resolve_canonical_root(dir)?;
        Self::load_resolved(&root, None, FtsMode::from_env())
    }

    /// Igual que `load` pero fuerza backend MEMORY — para tests,
    /// benchmarks y el fallback interno (resultados deterministas).
    pub fn load_memory(dir: impl AsRef<Path>) -> Result<Self, String> {
        let root = resolve_canonical_root(dir)?;
        Self::load_resolved(&root, None, FtsMode::Off)
    }

    /// Fuerza backend FTS5 — Err claro si el índice no se puede abrir o
    /// reconstruir (equivalente al flag `BYEBUT_CANONICAL_FTS=on`).
    /// Requiere feature `sqlite`.
    #[cfg(feature = "sqlite")]
    pub fn load_fts(dir: impl AsRef<Path>) -> Result<Self, String> {
        let root = resolve_canonical_root(dir)?;
        Self::load_resolved(&root, None, FtsMode::On)
    }

    /// Cargar dataset canónico + docs canónicos del repo como corpus RAG.
    /// Los hechos del codebase (agentes reales, deploy path, ownership)
    /// viven en markdown, no en el JSONL — sin esto el retrieval devuelve
    /// ejemplos de negocio irrelevantes para preguntas sobre el repo.
    /// En modo FTS los docs se indexan como pseudo-ejemplos `doc:` en el
    /// mismo SQLite (paridad total con el corpus memory).
    ///
    /// `repo_root` debe ser la raíz del workspace (donde está `.agents/`).
    pub fn load_repo(repo_root: impl AsRef<Path>) -> Result<Self, String> {
        let root = repo_root.as_ref();
        let canon = resolve_canonical_root(root.join(".agents/training/canonical"))?;
        Self::load_resolved(&canon, Some(root), FtsMode::from_env())
    }

    /// Igual que `load_repo` pero fuerza backend MEMORY.
    pub fn load_repo_memory(repo_root: impl AsRef<Path>) -> Result<Self, String> {
        let root = repo_root.as_ref();
        let canon = resolve_canonical_root(root.join(".agents/training/canonical"))?;
        Self::load_resolved(&canon, Some(root), FtsMode::Off)
    }

    /// Igual que `load_repo` pero fuerza backend FTS5.
    #[cfg(feature = "sqlite")]
    pub fn load_repo_fts(repo_root: impl AsRef<Path>) -> Result<Self, String> {
        let root = repo_root.as_ref();
        let canon = resolve_canonical_root(root.join(".agents/training/canonical"))?;
        Self::load_resolved(&canon, Some(root), FtsMode::On)
    }

    /// Dispatch por `FtsMode` — punto único donde se decide el backend.
    fn load_resolved(
        canonical_root: &Path,
        repo_root: Option<&Path>,
        mode: FtsMode,
    ) -> Result<Self, String> {
        #[cfg(feature = "sqlite")]
        {
            match mode {
                FtsMode::Off => {}
                // `on`: error claro si el índice no se puede construir.
                FtsMode::On => {
                    let index = crate::llm::canonical_fts::CanonicalFtsIndex::open_default()?;
                    return Self::load_fts_dataset(canonical_root, repo_root, index);
                }
                // `auto`: FTS si se puede (rebuild incremental = stat por
                // archivo + parseo de tails nuevos — barato); cualquier
                // error → warn + fallback a memory (fail-open).
                FtsMode::Auto => {
                    match crate::llm::canonical_fts::CanonicalFtsIndex::open_default()
                        .and_then(|index| Self::load_fts_dataset(canonical_root, repo_root, index))
                    {
                        Ok(ds) => return Ok(ds),
                        Err(e) => {
                            eprintln!(
                                "canonical_rag: backend FTS no disponible ({e}) — fallback a memory"
                            );
                        }
                    }
                }
            }
        }
        #[cfg(not(feature = "sqlite"))]
        if mode == FtsMode::On {
            return Err(
                "BYEBUT_CANONICAL_FTS=on requiere la feature `sqlite` de rust-shared-modules"
                    .to_string(),
            );
        }
        Self::load_memory_dataset(canonical_root, repo_root)
    }

    /// Loader MEMORY: parsea todos los JSONL a RAM + docs markdown.
    /// Camino histórico — también es el fallback fail-open del modo FTS.
    fn load_memory_dataset(
        canonical_root: &Path,
        repo_root: Option<&Path>,
    ) -> Result<Self, String> {
        let mut files = Vec::new();
        collect_jsonl(canonical_root, &mut files)?;
        files.sort();

        let mut examples = Vec::new();
        let local_repo = crate::learning::repo_tag();
        let golden_queries = load_golden_queries(canonical_root);
        for file in &files {
            let file_name = file
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string();
            if !rag_include_jsonl(&file_name) {
                continue;
            }
            let content = fs::read_to_string(file)
                .map_err(|e| format!("Error leyendo {}: {}", file.display(), e))?;
            for line in content.lines() {
                let line = line.trim();
                if line.is_empty() {
                    continue;
                }
                // Parser compartido con el índice FTS — una sola verdad
                // para schemas y filtros de ingestión.
                let Some(parsed) =
                    parse_record_line(line, &file_name, &local_repo, &golden_queries)
                else {
                    continue; // líneas no-JSON o schemas no soportados se omiten
                };
                examples.push(parsed.example);
            }
        }

        let mut ds = Self {
            examples,
            doc_terms: RwLock::new(Vec::new()),
            // canonical_root = .../.agents/training/canonical → usage log
            // queda en .../.agents/training/rag_usage.jsonl (fuera del corpus).
            usage_path: canonical_root.parent().map(|p| p.join("rag_usage.jsonl")),
            #[cfg(feature = "sqlite")]
            fts: None,
            source: Some(CorpusSource {
                canonical_dir: canonical_root.to_path_buf(),
                repo_root: repo_root.map(|p| p.to_path_buf()),
            }),
            fts_fallback: std::sync::OnceLock::new(),
            #[cfg(feature = "sqlite")]
            fts_rowids: std::sync::OnceLock::new(),
            count: 0,
        };
        if let Some(rr) = repo_root {
            ds.load_docs(rr)?;
        }
        ds.count = ds.examples.len();
        Ok(ds)
    }

    /// Loader FTS: rebuild incremental del índice SQLite (barato —
    /// stat por archivo, parseo solo de tails nuevos) + docs `doc:`.
    /// NO parsea el corpus a RAM: `examples` queda vacío y el retrieval
    /// materializa on-demand. Ahorro vs memory: ~7s de boot y ~200MB.
    #[cfg(feature = "sqlite")]
    fn load_fts_dataset(
        canonical_root: &Path,
        repo_root: Option<&Path>,
        index: crate::llm::canonical_fts::CanonicalFtsIndex,
    ) -> Result<Self, String> {
        index.rebuild(canonical_root)?;
        if let Some(rr) = repo_root {
            index.rebuild_docs(rr)?;
        }
        let count = index.count_examples();
        Ok(Self {
            examples: Vec::new(),
            doc_terms: RwLock::new(Vec::new()),
            usage_path: canonical_root.parent().map(|p| p.join("rag_usage.jsonl")),
            fts: Some(std::sync::Mutex::new(index)),
            source: Some(CorpusSource {
                canonical_dir: canonical_root.to_path_buf(),
                repo_root: repo_root.map(|p| p.to_path_buf()),
            }),
            fts_fallback: std::sync::OnceLock::new(),
            fts_rowids: std::sync::OnceLock::new(),
            count,
        })
    }

    /// Indexar docs canónicos chunked por headers markdown (backend
    /// MEMORY). La versión FTS indexa los mismos chunks en SQLite vía
    /// `CanonicalFtsIndex::rebuild_docs` — ambas usan
    /// `chunk_markdown_doc` (una sola verdad de chunking).
    fn load_docs(&mut self, repo_root: &Path) -> Result<(), String> {
        for rel in canonical_doc_relpaths() {
            let path = repo_root.join(&rel);
            let Ok(content) = fs::read_to_string(&path) else {
                continue;
            };
            self.examples.extend(chunk_markdown_doc(&rel, &content));
        }
        Ok(())
    }

    /// Recuperar los `k` ejemplos más relevantes por solapamiento de keywords.
    /// Score = palabras significativas compartidas (len > 3, no stopwords comunes).
    ///
    /// Umbral adaptativo (2026-11-11): queries de 3+ términos requieren
    /// >=2 matches — una sola palabra coincidente (p.ej. "query", que
    /// > aparece en gran parte del corpus) no es evidencia suficiente y
    /// > generaba falsos positivos en queries sin relación. Queries de
    /// > 1-2 términos mantienen min=1 por ambigüedad inherente.
    /// > Precomputa `doc_terms` una sola vez por dataset. Idempotente y
    /// > thread-safe: el primer retrieve paga el tokenize de todos los
    /// > ejemplos; los siguientes solo comparan sets.
    fn ensure_doc_terms(&self) {
        if self
            .doc_terms
            .read()
            .map(|g| !g.is_empty())
            .unwrap_or(false)
        {
            return;
        }
        if let Ok(mut g) = self.doc_terms.write() {
            if g.is_empty() {
                *g = self
                    .examples
                    .iter()
                    .map(|ex| tokenize(&format!("{} {}", ex.domain, ex.query)))
                    .collect();
            }
        }
    }

    /// Términos tokenizados por ejemplo, en el mismo orden que
    /// `self.examples`. Llamar `ensure_doc_terms` antes.
    fn doc_terms(&self) -> std::sync::RwLockReadGuard<'_, Vec<std::collections::HashSet<String>>> {
        self.doc_terms.read().unwrap_or_else(|e| e.into_inner())
    }

    /// Retrieve keyword — dispatch por backend:
    /// - Memory: matching brute-force sobre el corpus en RAM.
    /// - FTS: MATCH FTS5 (bm25) sobre un pool de candidatos que se
    ///   re-puntúa con el MISMO scorer del corpus memory (términos
    ///   expandidos + prefijo) → resultados equivalentes, orden
    ///   casi idéntico (empate roto por bm25 en vez de orden de corpus).
    ///
    /// Devuelve `CanonicalExample` OWNED (clone) — en modo FTS las filas
    /// viven en SQLite y no hay `&` estable que devolver; k es chico
    /// (<=25 típico) así que el clone es despreciable.
    ///
    /// Fail-open: error FTS en runtime → warn + fallback memory lazy.
    pub fn retrieve(&self, query: &str, k: usize) -> Vec<CanonicalExample> {
        #[cfg(feature = "sqlite")]
        if self.fts.is_some() {
            return match self.retrieve_fts(query, k, None) {
                Ok(v) => v,
                Err(e) => {
                    eprintln!("canonical_rag: retrieve FTS falló ({e}) — fallback memory lazy");
                    self.memory_fallback()
                        .map(|ds| ds.retrieve(query, k))
                        .unwrap_or_default()
                }
            };
        }
        self.retrieve_memory(query, k)
    }

    /// Retrieve keyword con filtro NATIVO por prefijos de dominio
    /// (case-insensitive) + boost leve por `confidence` (`1.0..=1.25`).
    /// En modo FTS5 el filtro corre directo en SQL `WHERE` — evita que
    /// dominios chicos queden tapados fuera del LIMIT global.
    pub fn retrieve_scoped(
        &self,
        query: &str,
        k: usize,
        domain_prefixes: &[&str],
    ) -> Vec<CanonicalExample> {
        let prefixes: Vec<String> = domain_prefixes
            .iter()
            .map(|p| p.trim().to_lowercase())
            .filter(|p| !p.is_empty())
            .collect();
        if prefixes.is_empty() {
            return self.retrieve(query, k);
        }
        #[cfg(feature = "sqlite")]
        if self.fts.is_some() {
            return match self.retrieve_fts_prefixes(query, k, &prefixes) {
                Ok(v) => v,
                Err(e) => {
                    eprintln!("canonical_rag: retrieve_scoped FTS falló ({e}) — fallback memory lazy");
                    self.memory_fallback()
                        .map(|ds| ds.retrieve_scoped(query, k, domain_prefixes))
                        .unwrap_or_default()
                }
            };
        }
        self.retrieve_memory_prefixes(query, k, &prefixes)
    }

    /// Conteo rápido de ejemplos por prefijo de dominio (case-insensitive).
    pub fn count_by_domain_prefix(&self, prefix: &str) -> usize {
        let p = prefix.trim().to_lowercase();
        if p.is_empty() {
            return self.len();
        }
        #[cfg(feature = "sqlite")]
        if self.fts.is_some() {
            if let Some(index) = self.fts_index() {
                if let Ok(c) = index.count_by_domain_prefix(&p) {
                    return c;
                }
            }
        }
        self.examples
            .iter()
            .filter(|ex| ex.domain.to_lowercase().starts_with(&p))
            .count()
    }

    /// Retrieve keyword sobre el corpus en RAM con filtro opcional por prefijos
    /// de dominio + boost leve por confianza (`doc` usa prior neutro 0.5).
    fn retrieve_memory(&self, query: &str, k: usize) -> Vec<CanonicalExample> {
        self.retrieve_memory_prefixes(query, k, &[])
    }

    fn retrieve_memory_prefixes(
        &self,
        query: &str,
        k: usize,
        domain_prefixes: &[String],
    ) -> Vec<CanonicalExample> {
        self.ensure_doc_terms();
        let doc_terms = self.doc_terms();
        let query_terms = expand_query_terms(&tokenize(query));
        let min_score = if query_terms.len() >= 3 { 2 } else { 1 };
        let mut scored: Vec<(f32, usize, &CanonicalExample)> = self
            .examples
            .iter()
            .zip(doc_terms.iter())
            .filter(|(ex, _)| {
                if domain_prefixes.is_empty() {
                    return true;
                }
                let d = ex.domain.to_lowercase();
                domain_prefixes.iter().any(|p| d.starts_with(p.as_str()))
            })
            .map(|(ex, doc_terms)| {
                let raw = keyword_score(&query_terms, doc_terms);
                let conf = if ex.source == "doc" && ex.confidence == 0.0 {
                    0.5
                } else {
                    ex.confidence.clamp(0.0, 1.0)
                };
                let weighted = (raw as f32) * (1.0 + 0.25 * conf as f32);
                (weighted, raw, ex)
            })
            .filter(|(_, raw, _)| *raw >= min_score)
            .collect();
        scored.sort_by(|a, b| {
            b.0.partial_cmp(&a.0)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then(b.1.cmp(&a.1))
        });
        scored.truncate(k);
        scored.into_iter().map(|(_, _, ex)| ex.clone()).collect()
    }

    // ─── Backend FTS5 (SQLite) ────────────────────────────────────────
    //
    // Paridad con memory: FTS5 devuelve un POOL de candidatos por MATCH
    // bm25 (OR de términos expandidos); cada candidato se re-puntúa con
    // `keyword_score` — la MISMA función que usa el corpus memory — así
    // el umbral adaptativo, la expansión ES↔EN y el match por prefijo
    // se comportan igual. La única diferencia residual: el pool está
    // acotado (~200-1000 filas) y los empates se rompen por bm25 en vez
    // de orden de corpus — irrelevante para few-shot.

    /// Lock del índice FTS (Mutex por compartir `Connection` entre tasks).
    /// `try_lock` con deadline: una query FTS lenta retiene el Mutex y
    /// encolaba a TODOS los retrieves del proceso (wedge :9084 — dump
    /// cdb mostró los 6 arbiters + main en `lock_contended`). Pasado el
    /// deadline devolvemos `None` → los callers caen al
    /// `memory_fallback` (pre-calentado por `prewarm_memory_fallback`)
    /// en vez de esperar indefinidamente.
    #[cfg(feature = "sqlite")]
    fn fts_index(
        &self,
    ) -> Option<std::sync::MutexGuard<'_, crate::llm::canonical_fts::CanonicalFtsIndex>> {
        let m = self.fts.as_ref()?;
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(2);
        loop {
            match m.try_lock() {
                Ok(g) => return Some(g),
                Err(std::sync::TryLockError::Poisoned(g)) => {
                    return Some(g.into_inner());
                }
                Err(std::sync::TryLockError::WouldBlock) => {
                    if std::time::Instant::now() >= deadline {
                        return None;
                    }
                    std::thread::sleep(std::time::Duration::from_millis(25));
                }
            }
        }
    }

    /// Materializa el fallback memory UNA vez (lazy) y lo cachea —
    /// fail-open real ante error FTS en runtime: el corpus se parsea a
    /// RAM solo cuando hace falta, no en el boot.
    #[cfg(feature = "sqlite")]
    fn memory_fallback(&self) -> Option<std::sync::Arc<CanonicalDataset>> {
        let src = self.source.as_ref()?;
        let arc = self.fts_fallback.get_or_init(|| {
            match Self::load_memory_dataset(&src.canonical_dir, src.repo_root.as_deref()) {
                Ok(ds) => std::sync::Arc::new(ds),
                Err(e) => {
                    eprintln!("canonical_rag: fallback memory también falló ({e}) — dataset vacío");
                    std::sync::Arc::new(CanonicalDataset::default())
                }
            }
        });
        Some(std::sync::Arc::clone(arc))
    }

    /// Pre-calienta el fallback memory en background (spawn_blocking).
    /// Sin esto, el primer error FTS en runtime pagaba el parse del
    /// corpus completo DENTRO del request path — `OnceLock::get_or_init`
    /// bloquea a todos los callers que llegan mientras tanto (minutos
    /// bajo presión de host). Solo aplica a datasets FTS con `source`;
    /// en modo memory el fallback no existe.
    #[cfg(feature = "sqlite")]
    pub fn prewarm_memory_fallback(self: &std::sync::Arc<Self>) {
        if self.fts.is_none() || self.source.is_none() {
            return;
        }
        let this = std::sync::Arc::clone(self);
        let _ = tokio::task::spawn_blocking(move || {
            let _ = this.memory_fallback();
        });
    }

    /// `(domain, query)` de TODO el corpus en orden canónico — memory:
    /// orden de `examples`; FTS: `ORDER BY id` (mismo orden que usa el
    /// índice semántico para alinear vectores posicionales).
    fn domain_query_pairs(&self) -> Result<Vec<(String, String)>, String> {
        #[cfg(feature = "sqlite")]
        if self.fts.is_some() {
            if let Some(index) = self.fts_index() {
                return index.domain_query_pairs();
            }
        }
        Ok(self
            .examples
            .iter()
            .map(|e| (e.domain.clone(), e.query.clone()))
            .collect())
    }

    /// Retrieve keyword vía FTS5 + re-score con el scorer memory.
    /// `domain_prefix` filtra por prefijo de `example.domain` (solo lo
    /// usa `retrieve_hybrid_scored`; `retrieve` pasa None).
    #[cfg(feature = "sqlite")]
    fn retrieve_fts(
        &self,
        query: &str,
        k: usize,
        domain_prefix: Option<&str>,
    ) -> Result<Vec<CanonicalExample>, String> {
        let prefixes: Vec<String> = domain_prefix
            .map(|p| vec![p.to_lowercase()])
            .unwrap_or_default();
        self.retrieve_fts_prefixes(query, k, &prefixes)
    }

    #[cfg(feature = "sqlite")]
    fn retrieve_fts_prefixes(
        &self,
        query: &str,
        k: usize,
        domain_prefixes: &[String],
    ) -> Result<Vec<CanonicalExample>, String> {
        let index = self
            .fts_index()
            .ok_or_else(|| "dataset sin índice FTS".to_string())?;
        let terms = expand_query_terms(&tokenize(query));
        let Some(mq) = crate::llm::canonical_fts::match_query_from_terms(&terms) else {
            return Ok(Vec::new());
        };
        let pool = fts_pool_size(k, !domain_prefixes.is_empty());
        let hits = index.retrieve_match_filtered(&mq, pool, domain_prefixes)?;
        let min_raw = if terms.len() >= 3 { 2 } else { 1 };
        let mut scored: Vec<(f32, usize, f64, CanonicalExample)> = Vec::new();
        for h in hits {
            let bm25 = h.score;
            let ex = h.into_example();
            let kw = keyword_score(&terms, &example_terms(&ex));
            if kw < min_raw {
                continue;
            }
            let conf = if ex.source == "doc" && ex.confidence == 0.0 {
                0.5
            } else {
                ex.confidence.clamp(0.0, 1.0)
            };
            let weighted = (kw as f32) * (1.0 + 0.25 * conf as f32);
            scored.push((weighted, kw, bm25, ex));
        }
        // Score ponderado por confidence desc; kw y bm25 desempatan.
        scored.sort_by(|a, b| {
            b.0.partial_cmp(&a.0)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then(b.1.cmp(&a.1))
                .then(b.2.partial_cmp(&a.2).unwrap_or(std::cmp::Ordering::Equal))
        });
        scored.truncate(k);
        Ok(scored.into_iter().map(|(_, _, _, ex)| ex).collect())
    }

    /// Retrieve híbrido vía FTS5.
    ///
    /// - Sin `query_vec` o sin índice semántico válido → keyword path
    ///   (pool FTS + re-score memory, umbral adaptativo — igual que
    ///   `retrieve` pero conservando el score normalizado si
    ///   `absolute_kw`).
    /// - Con semántico: pool léxico FTS ∪ top-P semántico (coseno sobre
    ///   TODOS los vectores → posición → rowid → fila), score
    ///   `0.65·cos_norm + 0.35·kw_norm` — misma fórmula que memory.
    ///   `absolute_kw=true` usa `kw/kw_denom` (camino `retrieve_hybrid_
    ///   scored`, escala comparable con el umbral de abstención);
    ///   `false` normaliza por `max_kw` del set de candidatos (camino
    ///   `retrieve_hybrid`, aproximación del max global de memory).
    #[cfg(feature = "sqlite")]
    fn retrieve_hybrid_fts(
        &self,
        query: &str,
        k: usize,
        query_vec: Option<&[f32]>,
        domain_prefix: Option<&str>,
        absolute_kw: bool,
    ) -> Result<Vec<(f32, CanonicalExample)>, String> {
        let index = self
            .fts_index()
            .ok_or_else(|| "dataset sin índice FTS".to_string())?;
        let terms = expand_query_terms(&tokenize(query));
        let kw_denom = terms.len().max(1) as f32;
        let min_raw = if terms.len() >= 3 { 2 } else { 1 };
        let Some(mq) = crate::llm::canonical_fts::match_query_from_terms(&terms) else {
            return Ok(Vec::new());
        };

        // ¿Índice semántico válido para ESTE dataset? Mismo criterio que
        // el camino memory: len del slot == len del dataset + vectores
        // del mismo largo. `hash_pos` mapea hash→posición para resolver
        // el vector de cada candidato sin materializar el corpus.
        let semantic = query_vec.and_then(|qv| {
            semantic_slot().read().ok().and_then(|g| {
                let (len, idx) = g.as_ref()?;
                if *len != self.len() || idx.vectors.len() != *len {
                    return None;
                }
                Some((qv.to_vec(), idx.vectors.clone(), idx.hash_pos.clone()))
            })
        });

        if semantic.is_none() {
            // Keyword-only: filtro de dominio nativo en SQL WHERE + re-score.
            let pool = fts_pool_size(k, domain_prefix.is_some());
            let prefixes: Vec<String> = domain_prefix
                .map(|p| vec![p.to_lowercase()])
                .unwrap_or_default();
            let hits = index.retrieve_match_filtered(&mq, pool, &prefixes)?;
            let mut scored: Vec<(f32, f64, CanonicalExample)> = Vec::new();
            for h in hits {
                let bm25 = h.score;
                let ex = h.into_example();
                let kw = keyword_score(&terms, &example_terms(&ex));
                if kw < min_raw {
                    continue;
                }
                let score = if absolute_kw {
                    kw as f32 / kw_denom
                } else {
                    let conf = if ex.source == "doc" && ex.confidence == 0.0 {
                        0.5
                    } else {
                        ex.confidence.clamp(0.0, 1.0)
                    };
                    (kw as f32) * (1.0 + 0.25 * conf as f32)
                };
                scored.push((score, bm25, ex));
            }
            if absolute_kw {
                scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
            } else {
                scored.sort_by(|a, b| {
                    b.0.partial_cmp(&a.0)
                        .unwrap_or(std::cmp::Ordering::Equal)
                        .then(b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal))
                });
            }
            scored.truncate(k);
            // El score devuelto en modo no-absoluto no se expone al
            // caller (retrieve_hybrid descarta el f32) — kw raw alcanza.
            return Ok(scored.into_iter().map(|(s, _, ex)| (s, ex)).collect());
        }

        let (qv, vectors, hash_pos) = semantic.expect("checked above");

        // Pool unificado: candidatos léxicos (FTS MATCH) + top-P
        // semántico (coseno sobre todos los vectores → rowid → fila).
        // Dedup por rowid — un ejemplo puede entrar por ambas vías.
        struct Cand {
            ex: CanonicalExample,
            kw: usize,
            cos: f32,
        }
        let mut by_id: std::collections::HashMap<i64, Cand> = std::collections::HashMap::new();

        let pool = fts_pool_size(k.saturating_mul(4).max(64), domain_prefix.is_some());
        for h in index.retrieve_match(&mq, pool)? {
            let id = h.id;
            let ex = h.into_example();
            if let Some(p) = domain_prefix {
                if !ex.domain.starts_with(p) {
                    continue;
                }
            }
            let kw = keyword_score(&terms, &example_terms(&ex));
            // Coseno vía hash_pos: hash(domain,query) → posición → vector.
            // Hash ausente (cobertura <100%) → cos 0.0, igual que un
            // vector placeholder vacío en memory.
            let cos = {
                let hash =
                    crate::llm::semantic_store::SemanticStore::example_hash(&ex.domain, &ex.query);
                hash_pos
                    .get(&hash)
                    .and_then(|pos| vectors.get(*pos))
                    .map(|v| cosine(&qv, v))
                    .unwrap_or(0.0)
            };
            by_id.insert(id, Cand { ex, kw, cos });
        }

        // Top-P semántico: posiciones con mayor coseno → rowid → fila.
        // El orden posicional de los vectores es el de
        // `domain_query_pairs` (ORDER BY id) — `fts_rowids` lo materializa.
        const SEMANTIC_POOL: usize = 128;
        let rowids = self.fts_rowids_arc(&index)?;
        if rowids.len() == vectors.len() {
            let mut top: Vec<(f32, usize)> = vectors
                .iter()
                .enumerate()
                .map(|(i, v)| (cosine(&qv, v), i))
                .collect();
            top.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
            let ids: Vec<i64> = top
                .iter()
                .take(SEMANTIC_POOL)
                .filter_map(|(_, pos)| rowids.get(*pos).copied())
                .filter(|id| !by_id.contains_key(id))
                .collect();
            if !ids.is_empty() {
                for h in index.fetch_by_ids(&ids)? {
                    let id = h.id;
                    let ex = h.into_example();
                    if let Some(p) = domain_prefix {
                        if !ex.domain.starts_with(p) {
                            continue;
                        }
                    }
                    let kw = keyword_score(&terms, &example_terms(&ex));
                    // El coseno se resuelve vía hash_pos (mismo mapeo que
                    // los candidatos léxicos): hash(domain,query) → pos.
                    let cos = {
                        let hash = crate::llm::semantic_store::SemanticStore::example_hash(
                            &ex.domain, &ex.query,
                        );
                        hash_pos
                            .get(&hash)
                            .and_then(|pos| vectors.get(*pos))
                            .map(|v| cosine(&qv, v))
                            .unwrap_or(0.0)
                    };
                    by_id.insert(id, Cand { ex, kw, cos });
                }
            }
        }

        let mut cands: Vec<Cand> = by_id.into_values().collect();
        let max_kw = cands.iter().map(|c| c.kw).max().unwrap_or(1).max(1) as f32;
        let mut scored: Vec<(f32, CanonicalExample)> = cands
            .drain(..)
            .map(|c| {
                let cos_norm = ((c.cos + 1.0) / 2.0).clamp(0.0, 1.0);
                let kw_norm = if absolute_kw {
                    c.kw as f32 / kw_denom
                } else {
                    c.kw as f32 / max_kw
                };
                (0.65 * cos_norm + 0.35 * kw_norm, c.ex)
            })
            .collect();
        scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
        scored.truncate(k);
        Ok(scored)
    }

    /// Cache de `SELECT id FROM examples ORDER BY id` — alinea la
    /// posición posicional del índice semántico con el rowid de la fila.
    #[cfg(feature = "sqlite")]
    fn fts_rowids_arc(
        &self,
        index: &crate::llm::canonical_fts::CanonicalFtsIndex,
    ) -> Result<std::sync::Arc<Vec<i64>>, String> {
        if let Some(v) = self.fts_rowids.get() {
            return Ok(std::sync::Arc::clone(v));
        }
        let ids = index.rowids()?;
        let arc = std::sync::Arc::new(ids);
        // setignora la carrera: dos threads pueden computar a la vez,
        // el primero que llega gana y ambos usan un Vec equivalente.
        let _ = self.fts_rowids.set(std::sync::Arc::clone(&arc));
        Ok(arc)
    }

    /// ¿El índice semántico en memoria cubre (≥90%) los ejemplos actuales?
    /// El umbral evita declarar ready con vectores vacíos por embeds
    /// fallidos — un índice con huecos sesga el retrieval híbrido.
    /// `self.len()` funciona en ambos backends (COUNT(*) en FTS).
    pub fn semantic_index_ready(&self) -> bool {
        semantic_slot()
            .read()
            .map(|g| {
                g.as_ref().is_some_and(|(len, idx)| {
                    *len == self.len()
                        && idx.covered.saturating_mul(10) >= self.len().saturating_mul(9)
                })
            })
            .unwrap_or(false)
    }

    /// Retrieve híbrido keyword + semántico.
    /// `query_vec`: embedding de la query (Ollama /api/embed). Si no hay
    /// índice válido o no hay vector, cae al retrieve por keywords.
    /// Score final = 0.65·coseno(normalizado) + 0.35·keyword(normalizado).
    ///
    /// En modo FTS combina el pool léxico FTS con el top-P semántico
    /// (coseno sobre todos los vectores → rowid → fila) — ver
    /// `retrieve_hybrid_fts`. Sin índice semántico → keyword path FTS.
    pub fn retrieve_hybrid(
        &self,
        query: &str,
        k: usize,
        query_vec: Option<&[f32]>,
    ) -> Vec<CanonicalExample> {
        #[cfg(feature = "sqlite")]
        if self.fts.is_some() {
            return match self.retrieve_hybrid_fts(query, k, query_vec, None, false) {
                Ok(v) => v.into_iter().map(|(_, ex)| ex).collect(),
                Err(e) => {
                    eprintln!(
                        "canonical_rag: retrieve_hybrid FTS falló ({e}) — fallback memory lazy"
                    );
                    self.memory_fallback()
                        .map(|ds| ds.retrieve_hybrid(query, k, query_vec))
                        .unwrap_or_default()
                }
            };
        }
        // Memory path (histórico): sin vector o sin índice → keyword.
        let Some(qv) = query_vec else {
            return self.retrieve_memory(query, k);
        };
        let index = semantic_slot().read().ok().and_then(|g| {
            g.as_ref()
                .filter(|(len, _)| *len == self.examples.len())
                .map(|(_, idx)| idx.vectors.clone())
        });
        let Some(vectors) = index else {
            return self.retrieve_memory(query, k);
        };
        if vectors.len() != self.examples.len() {
            return self.retrieve_memory(query, k);
        }

        // Keyword scores (misma lógica que retrieve) para normalizar 0..1.
        self.ensure_doc_terms();
        let doc_terms = self.doc_terms();
        let query_terms = tokenize(query);
        let kw_scores: Vec<usize> = self
            .examples
            .iter()
            .zip(doc_terms.iter())
            .map(|(_, doc_terms)| keyword_score(&query_terms, doc_terms))
            .collect();
        let max_kw = kw_scores.iter().copied().max().unwrap_or(1).max(1) as f32;

        let mut scored: Vec<(f32, &CanonicalExample)> = self
            .examples
            .iter()
            .zip(vectors.iter())
            .zip(kw_scores.iter())
            .map(|((ex, vec), kw)| {
                let cos = cosine(qv, vec);
                let cos_norm = ((cos + 1.0) / 2.0).clamp(0.0, 1.0);
                let kw_norm = *kw as f32 / max_kw;
                (0.65 * cos_norm + 0.35 * kw_norm, ex)
            })
            .collect();
        scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
        scored.truncate(k);
        scored.into_iter().map(|(_, ex)| ex.clone()).collect()
    }

    /// Reconstruye el índice semántico (embeddings de todos los ejemplos).
    /// Llamar tras reload del dataset. Batches de 32 contra /api/embed.
    /// Best-effort: devuelve Err si Ollama o el modelo de embeddings fallan.
    pub async fn rebuild_semantic_index(
        &self,
        base_url: &str,
        model: &str,
    ) -> Result<usize, String> {
        // Guard anti-solapamiento: un solo rebuild a la vez. Los reloads
        // del dataset son frecuentes (la battery crece sola) y cada uno
        // spawnea un intento — sin este flag se acumulan rebuilds
        // paralelos de horas. Si ya hay uno corriendo se omite: el que
        // corre instala el índice para todos.
        static REBUILD_RUNNING: std::sync::atomic::AtomicBool =
            std::sync::atomic::AtomicBool::new(false);
        struct ResetOnDrop;
        impl Drop for ResetOnDrop {
            fn drop(&mut self) {
                REBUILD_RUNNING.store(false, std::sync::atomic::Ordering::SeqCst);
            }
        }
        if REBUILD_RUNNING.swap(true, std::sync::atomic::Ordering::SeqCst) {
            return Err("semantic rebuild already in progress".to_string());
        }
        let _reset = ResetOnDrop;
        set_rebuild_phase("building");
        let result = self.rebuild_semantic_index_inner(base_url, model).await;
        if let Err(e) = &result {
            set_rebuild_error(e);
        }
        result
    }

    async fn rebuild_semantic_index_inner(
        &self,
        base_url: &str,
        model: &str,
    ) -> Result<usize, String> {
        // Camino persistente (feature sqlite): índice en SQLite con
        // rebuild incremental por hash — sobrevive restarts y solo
        // embeddea ejemplos nuevos. Si falla, cae al rebuild full.
        #[cfg(feature = "sqlite")]
        {
            match self.rebuild_semantic_index_store(base_url, model).await {
                Ok(n) => return Ok(n),
                Err(e) => {
                    tracing::warn!(
                        "persistent semantic index failed, fallback to full rebuild: {e}"
                    );
                }
            }
        }
        // Corpus-agnóstico: en modo FTS `examples` está vacío — los
        // pares (domain,query) salen de SQLite en el MISMO orden
        // (ORDER BY id) para que los vectores posicionales alineen.
        let pairs = self.domain_query_pairs()?;
        let texts: Vec<String> = pairs.iter().map(|(d, q)| format!("{} {}", d, q)).collect();
        // Hashes para `hash_pos` del SemanticIndex — solo con feature
        // sqlite (el retrieve híbrido FTS los necesita; example_hash
        // vive en semantic_store, también gated).
        #[cfg(feature = "sqlite")]
        let hashes: Option<Vec<String>> = Some(
            pairs
                .iter()
                .map(|(d, q)| crate::llm::semantic_store::SemanticStore::example_hash(d, q))
                .collect(),
        );
        #[cfg(not(feature = "sqlite"))]
        let hashes: Option<Vec<String>> = None;
        // Chunks de 32 con workers en paralelo (default 4, override
        // BYEBUT_EMBED_WORKERS). Secuencial tardaba ~1 req HTTP por chunk:
        // con 70k+ ejemplos son ~2200 requests — inviable en CPU.
        let workers: usize = std::env::var("BYEBUT_EMBED_WORKERS")
            .ok()
            .and_then(|v| v.parse().ok())
            .filter(|v| *v > 0)
            .unwrap_or(4)
            .min(16);
        let chunks: Vec<&[String]> = texts.chunks(32).collect();
        let base = base_url.to_string();
        let model = model.to_string();
        let mut slots: Vec<Option<Vec<Vec<f32>>>> = Vec::new();
        slots.resize_with(chunks.len(), || None);
        let slots = std::sync::Arc::new(tokio::sync::Mutex::new(slots));
        let total_chunks = chunks.len();
        let done = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let mut set = tokio::task::JoinSet::new();
        for (idx, chunk) in chunks.iter().enumerate() {
            if set.len() >= workers {
                if let Some(res) = set.join_next().await {
                    res.map_err(|e| format!("embed worker join: {e}"))??;
                }
            }
            let base = base.clone();
            let model = model.clone();
            let texts_chunk: Vec<String> = chunk.to_vec();
            let slots = std::sync::Arc::clone(&slots);
            let done = std::sync::Arc::clone(&done);
            set.spawn(async move {
                // Reintentos con backoff: el runner de Ollama muere
                // intermitentemente (EOF/tokenize) bajo carga — un chunk
                // malo NO debe tirar abajo las ~2h de trabajo del índice.
                let mut emb_result = None;
                for attempt in 0..3u32 {
                    match ollama_embed(&base, &model, &texts_chunk).await {
                        Ok(emb) => {
                            emb_result = Some(emb);
                            break;
                        }
                        Err(e) => {
                            if attempt == 2 {
                                tracing::warn!(
                                    "embed chunk {} falló tras 3 intentos: {} — placeholder vacío (keyword sigue cubriendo)",
                                    idx, e
                                );
                            } else {
                                tokio::time::sleep(Duration::from_millis(500 * (attempt as u64 + 1) * 1000)).await;
                            }
                        }
                    }
                }
                // Placeholder: vectores vacíos → cosine 0 → el ejemplo
                // queda cubierto solo por keyword (nunca se descarta,
                // la alineación posicional examples↔vectors se preserva).
                let emb = emb_result.unwrap_or_else(|| vec![Vec::new(); texts_chunk.len()]);
                slots.lock().await[idx] = Some(emb);
                let n = done.fetch_add(1, std::sync::atomic::Ordering::Relaxed) + 1;
                if n.is_multiple_of(250) || n == total_chunks {
                    tracing::info!("semantic index rebuild: {}/{} chunks", n, total_chunks);
                }
                Ok::<(), String>(())
            });
        }
        while let Some(res) = set.join_next().await {
            res.map_err(|e| format!("embed worker join: {e}"))??;
        }
        let mut vectors: Vec<Vec<f32>> = Vec::with_capacity(texts.len());
        {
            let guard = slots.lock().await;
            for slot in guard.iter() {
                let emb = slot
                    .as_ref()
                    .ok_or_else(|| "embed chunk missing".to_string())?;
                vectors.extend(emb.iter().cloned());
            }
        }
        let n = vectors.iter().filter(|v| !v.is_empty()).count();
        // Misma instalación que el camino persistente — una sola verdad
        // para `semantic_index_ready` (incluye cobertura ≥90%).
        self.install_semantic_index(&model, vectors, hashes);
        Ok(n)
    }

    /// Formatear ejemplos como bloque few-shot para el prompt.
    /// Efecto lateral: registra los records inyectados en rag_usage.jsonl
    /// (fire-and-forget) — es el único choke point por el que pasa TODO
    /// conocimiento que llega a un prompt, así el prediction-sidecar puede
    /// correlacionar "qué se inyectó" con "cómo le fue al agente".
    /// `examples` owned — retrieve devuelve `Vec<CanonicalExample>`.
    pub fn format_few_shot(&self, examples: &[CanonicalExample]) -> String {
        self.format_few_shot_for(examples, None)
    }

    /// Igual que `format_few_shot` pero etiqueta el caller (agente que
    /// consume el contexto) en rag_usage.jsonl — habilita correlación
    /// conocimiento↔outcome POR AGENTE en el correlador del observer.
    pub fn format_few_shot_for(
        &self,
        examples: &[CanonicalExample],
        caller: Option<&str>,
    ) -> String {
        self.format_few_shot_task(examples, caller, None)
    }

    /// Igual que `format_few_shot_for` pero graba `task_id` en
    /// rag_usage.jsonl — habilita el join conocimiento↔outcome por task
    /// (battery_sense correlaciona inyección vs agent_perf por task_id).
    pub fn format_few_shot_task(
        &self,
        examples: &[CanonicalExample],
        caller: Option<&str>,
        task_id: Option<&str>,
    ) -> String {
        if examples.is_empty() {
            return String::new();
        }
        self.record_usage(examples, caller, task_id);
        let mut out = String::from("Ejemplos relevantes del dataset canónico ByeBut:\n\n");
        for ex in examples {
            out.push_str(&format!(
                "P: {}\nR ({}): {}\n\n",
                ex.query, ex.domain, ex.output
            ));
        }
        out
    }

    /// Append best-effort de los ejemplos inyectados a rag_usage.jsonl.
    /// Nunca propaga errores: el RAG no debe fallar por telemetría.
    /// `id` = dedup_key del record o `auto:{file}:{fnv(query)}` para docs.
    fn record_usage(
        &self,
        examples: &[CanonicalExample],
        caller: Option<&str>,
        task_id: Option<&str>,
    ) {
        let Some(path) = &self.usage_path else {
            return;
        };
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let mut buf = String::new();
        for ex in examples {
            let id = ex
                .dedup_key
                .clone()
                .unwrap_or_else(|| format!("auto:{}:{}", ex.source_file, fnv1a(&ex.query)));
            // query_head truncado: correlación sin inflar el log.
            let head: String = ex.query.chars().take(160).collect();
            buf.push_str(&format!(
                "{{\"ts\":{},\"id\":{},\"domain\":{},\"source_file\":{},\"caller\":{},\"task_id\":{},\"query_head\":{}}}\n",
                ts,
                serde_json::to_string(&id).unwrap_or_default(),
                serde_json::to_string(&ex.domain).unwrap_or_default(),
                serde_json::to_string(&ex.source_file).unwrap_or_default(),
                serde_json::to_string(&caller.unwrap_or("unknown")).unwrap_or_default(),
                serde_json::to_string(&task_id.unwrap_or("")).unwrap_or_default(),
                serde_json::to_string(&head).unwrap_or_default(),
            ));
        }
        if let Ok(mut f) = fs::OpenOptions::new().create(true).append(true).open(path) {
            use std::io::Write;
            let _ = f.write_all(buf.as_bytes());
        }
    }

    /// Cantidad de ejemplos del corpus — `examples.len()` en memory,
    /// `COUNT(*)` en FTS (incluye pseudo-ejemplos `doc:` — mismo conteo
    /// que el corpus memory con docs).
    pub fn len(&self) -> usize {
        #[cfg(feature = "sqlite")]
        if self.fts.is_some() {
            // Count cacheado en construcción — NO tomar el Mutex del
            // índice FTS acá: una query SQLite lenta (busy_timeout bajo
            // contención cross-process) mantenía el lock y congelaba
            // todos los callers de `canonical_dataset_len()`.
            return self.count;
        }
        self.examples.len()
    }

    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }
}

// ─── Semantic retrieval (Ollama embeddings) ────────────────────────────

#[derive(Debug)]
struct SemanticIndex {
    #[allow(dead_code)]
    model: String,
    /// Arc para que el clone por query del slot sea O(1) — antes se
    /// clonaba el Vec completo (~430MB a 140K×768) en cada retrieval.
    vectors: std::sync::Arc<Vec<Vec<f32>>>,
    /// Vectores no vacíos al instalar — `semantic_index_ready` exige
    /// ≥90% de cobertura para no declarar ready con huecos.
    covered: usize,
    /// hash(domain,query) → posición en `vectors` (primera ocurrencia).
    /// Permite al retrieve híbrido FTS resolver el vector de cada
    /// candidato sin materializar el corpus en RAM. Vacío en builds
    /// sin feature `sqlite` (los callers pasan None).
    hash_pos: std::sync::Arc<std::collections::HashMap<String, usize>>,
}

/// Índice semántico global: (len del dataset al construir, vectores).
/// Se invalida solo comparando len — el caller reconstruye tras reload.
fn semantic_slot() -> &'static RwLock<Option<(usize, SemanticIndex)>> {
    static SLOT: OnceLock<RwLock<Option<(usize, SemanticIndex)>>> = OnceLock::new();
    SLOT.get_or_init(|| RwLock::new(None))
}

/// Último intento de rebuild (epoch secs) — evita reintentar en cada
/// inferencia si el modelo de embeddings no está disponible.
fn last_rebuild_attempt() -> &'static RwLock<u64> {
    static T: OnceLock<RwLock<u64>> = OnceLock::new();
    T.get_or_init(|| RwLock::new(0))
}

/// Segundos mínimos entre intentos de rebuild fallidos.
const REBUILD_RETRY_SECS: u64 = 120;

// ─── Estado del rebuild semántico (observabilidad) ─────────────────────
// Distingue "construyendo" de "trabado": el endpoint /dataset expone
// phase + persisted + last_error para que un rebuild colgado (p.ej.
// embeddings encolados detrás del modelo de chat) sea visible.

#[derive(Debug, Clone, serde::Serialize)]
pub struct SemanticRebuildStatus {
    /// idle | building | ready | failed
    pub phase: &'static str,
    /// Vectores persistidos en SQLite hasta el último checkpoint.
    pub embeddings_persisted: usize,
    /// Hashes únicos totales que el índice debe cubrir.
    pub embeddings_total: usize,
    /// Ejemplos del dataset cubiertos por vectores no vacíos.
    pub covered_examples: usize,
    pub dataset_examples: usize,
    pub last_error: Option<String>,
    pub started_at: Option<String>,
    pub updated_at: String,
}

#[derive(Default)]
struct RebuildInfo {
    phase: &'static str,
    persisted: usize,
    total: usize,
    covered: usize,
    dataset_len: usize,
    last_error: Option<String>,
    started_at: Option<String>,
}

fn rebuild_info() -> &'static RwLock<RebuildInfo> {
    static INFO: OnceLock<RwLock<RebuildInfo>> = OnceLock::new();
    INFO.get_or_init(|| {
        RwLock::new(RebuildInfo {
            phase: "idle",
            persisted: 0,
            total: 0,
            covered: 0,
            dataset_len: 0,
            last_error: None,
            started_at: None,
        })
    })
}

fn set_rebuild_phase(phase: &'static str) {
    if let Ok(mut g) = rebuild_info().write() {
        g.phase = phase;
        if phase == "building" {
            g.started_at = Some(chrono::Utc::now().to_rfc3339());
            g.last_error = None;
        }
    }
}

fn set_rebuild_error(err: &str) {
    if let Ok(mut g) = rebuild_info().write() {
        g.phase = "failed";
        g.last_error = Some(err.chars().take(300).collect());
    }
}

fn set_rebuild_persisted(persisted: usize, total: usize) {
    if let Ok(mut g) = rebuild_info().write() {
        g.persisted = persisted;
        g.total = total;
    }
}

fn set_rebuild_covered(covered: usize, dataset_len: usize) {
    if let Ok(mut g) = rebuild_info().write() {
        g.covered = covered;
        g.dataset_len = dataset_len;
        if g.phase == "building" {
            g.phase = "ready";
        }
    }
}

/// Snapshot del estado del rebuild semántico para observabilidad.
pub fn semantic_rebuild_status() -> SemanticRebuildStatus {
    let g = rebuild_info().read().ok();
    let info = g.as_deref();
    SemanticRebuildStatus {
        phase: info.map(|i| i.phase).unwrap_or("idle"),
        embeddings_persisted: info.map(|i| i.persisted).unwrap_or(0),
        embeddings_total: info.map(|i| i.total).unwrap_or(0),
        covered_examples: info.map(|i| i.covered).unwrap_or(0),
        dataset_examples: info.map(|i| i.dataset_len).unwrap_or(0),
        last_error: info.and_then(|i| i.last_error.clone()),
        started_at: info.and_then(|i| i.started_at.clone()),
        updated_at: chrono::Utc::now().to_rfc3339(),
    }
}

/// ¿Conviene intentar rebuild ahora? (índice inválido + throttle)
pub fn semantic_rebuild_due(dataset_len: usize) -> bool {
    let ready = semantic_slot()
        .read()
        .map(|g| g.as_ref().is_some_and(|(len, _)| *len == dataset_len))
        .unwrap_or(false);
    if ready {
        return false;
    }
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let last = *last_rebuild_attempt()
        .read()
        .unwrap_or_else(|e| e.into_inner());
    now.saturating_sub(last) >= REBUILD_RETRY_SECS
}

/// Marca un intento de rebuild (éxito o fallo) para el throttle.
pub fn mark_rebuild_attempt() {
    if let Ok(mut g) = last_rebuild_attempt().write() {
        *g = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
    }
}

/// Embed batch vía Ollama `POST /api/embed` (modelo tipo nomic-embed-text).
pub async fn ollama_embed(
    base_url: &str,
    model: &str,
    texts: &[String],
) -> Result<Vec<Vec<f32>>, String> {
    #[derive(serde::Serialize)]
    struct EmbedReq<'a> {
        model: &'a str,
        input: &'a [String],
    }
    #[derive(serde::Deserialize)]
    struct EmbedResp {
        embeddings: Vec<Vec<f32>>,
    }
    // Wake-on-demand: si el endpoint de embeddings es un servicio
    // gobernable (:8092 llm-sidecar tras Fase E, u otro :80xx), ensure
    // lo despierta antes del batch. ~1-3ms en caliente; no-op si el
    // governor no responde o la URL no es gobernada (:11434 nativo).
    crate::power::ensure_url(base_url).await;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(300))
        .build()
        .map_err(|e| format!("HTTP client: {e}"))?;
    let raw = client
        .post(format!("{}/api/embed", base_url.trim_end_matches('/')))
        .json(&EmbedReq {
            model,
            input: texts,
        })
        .send()
        .await
        .map_err(|e| format!("Ollama embed request: {e}"))?
        .text()
        .await
        .map_err(|e| format!("Ollama embed body: {e}"))?;
    let resp: EmbedResp = serde_json::from_str(&raw).map_err(|e| {
        format!(
            "Ollama embed parse: {} — body[:200]: {}",
            e,
            &raw[..raw.len().min(200)]
        )
    })?;
    if resp.embeddings.len() != texts.len() {
        return Err(format!(
            "embed count mismatch: {} texts → {} embeddings",
            texts.len(),
            resp.embeddings.len()
        ));
    }
    Ok(resp.embeddings)
}

pub(crate) fn cosine(a: &[f32], b: &[f32]) -> f32 {
    let n = a.len().min(b.len());
    if n == 0 {
        return 0.0;
    }
    let (mut dot, mut na, mut nb) = (0.0f32, 0.0f32, 0.0f32);
    for i in 0..n {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
    }
    if na == 0.0 || nb == 0.0 {
        return 0.0;
    }
    dot / (na.sqrt() * nb.sqrt())
}

/// Score keyword de UN ejemplo: cuántos términos expandidos de la
/// query matchean sus doc_terms (exacto o prefijo >=5 chars para
/// variantes singular/plural). LA lógica histórica del retrieve —
/// compartida por los caminos memory y FTS para paridad de scoring.
fn keyword_score(query_terms: &HashSet<String>, doc_terms: &HashSet<String>) -> usize {
    query_terms
        .iter()
        .filter(|qt| {
            doc_terms.iter().any(|dt| {
                qt.as_str() == dt.as_str()
                    || (qt.len().min(dt.len()) >= 5
                        && (qt.starts_with(dt.as_str()) || dt.starts_with(qt.as_str())))
            })
        })
        .count()
}

/// Términos indexables de un ejemplo (`domain + " " + query`) — mismo
/// criterio que `doc_terms` del corpus memory (el body/output NO se
/// indexa para keyword; en FTS el MATCH puede traer candidatos por
/// body pero el re-score los filtra igual que memory).
fn example_terms(ex: &CanonicalExample) -> HashSet<String> {
    tokenize(&format!("{} {}", ex.domain, ex.query))
}

/// Tamaño del pool de candidatos FTS para un retrieve de `k`.
/// Memory escanea TODO el corpus; FTS rankea por bm25 y trae un pool —
/// 20×k con piso 200 cubre el top-k real en la práctica (bm25 premia
/// más términos matcheados + términos raros). Con `domain_prefix` el
/// pool se agranda ×4 (los docs `doc:` son minoría del corpus).
#[cfg(feature = "sqlite")]
fn fts_pool_size(k: usize, filtered: bool) -> usize {
    let base = k.saturating_mul(20).max(200);
    if filtered {
        base.saturating_mul(4).min(2000)
    } else {
        base.min(1000)
    }
}

/// Hash FNV-1a 64-bit — id sintético estable para examples sin dedup_key.
fn fnv1a(s: &str) -> u64 {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in s.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}

fn tokenize(text: &str) -> HashSet<String> {
    const STOPWORDS: &[&str] = &[
        "para", "con", "los", "las", "del", "una", "uno", "por", "como", "mas", "the", "and",
        "for", "with", "that", "this", "from", "are", "was",
    ];
    text.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| w.len() > 3 && !STOPWORDS.contains(w))
        .map(str::to_string)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn legacy_public_repository_harvest_is_excluded_from_rag() {
        assert!(!rag_include_jsonl("github_repos.jsonl"));
        assert!(rag_include_jsonl("research_learnings.jsonl"));
    }

    #[test]
    fn telemetry_domains_are_excluded_from_rag() {
        let golden = std::collections::HashSet::new();
        let parse = |domain: &str| {
            let line = format!(
                r#"{{"confidence":0.8,"domain":"{domain}","expected_output":{{"was_successful":true}},"input":{{"query":"q"}},"repo":"byebut-remix"}}"#
            );
            parse_record_line(&line, "prediction_feedback.jsonl", "byebut-remix", &golden)
        };
        assert!(parse("selfplay:timing").is_none());
        assert!(parse("prediction:feedback:agent_timing:x").is_none());
        // Dominios legítimos vecinos NO se filtran.
        assert!(parse("prediction:strategic").is_some());
        assert!(parse("gamedev:casino_engine").is_some());
    }

    #[test]
    fn verified_session_turns_are_excluded_from_rag() {
        let golden = std::collections::HashSet::new();
        // Record determinista de verify.mjs (turno de sesión verificado).
        let noisy = r#"{"domain":"General","input":{"query":"devin session turn abc"},"expected_output":"Turno de sesión Devin exitosa. Goal del usuario: x","source":"verified:session_observer","repo":"byebut-remix"}"#;
        assert!(parse_record_line(noisy, "session_learnings.jsonl", "byebut-remix", &golden).is_none());
        // SCRIBE LLM-distilled (mismo archivo) sigue entrando.
        let good = r#"{"domain":"Codebase","input":{"query":"how do I run tests?"},"expected_output":"cargo test -p x; verified","source":"agent:llm_distilled","repo":"byebut-remix"}"#;
        assert!(parse_record_line(good, "session_learnings.jsonl", "byebut-remix", &golden).is_some());
    }

    #[test]
    fn loads_canonical_dataset() {
        let ds = CanonicalDataset::load(".agents/training/canonical")
            .expect("canonical dataset must load");
        assert!(
            ds.len() >= 100,
            "expected >=100 SFT examples, got {}",
            ds.len()
        );
    }

    #[test]
    fn retrieves_relevant_examples() {
        // Memory explícito: assert estricto de domains (el backend FTS
        // tiene su propio test de paridad — bm25 puede ordenar distinto).
        let ds = CanonicalDataset::load_memory(".agents/training/canonical").unwrap();
        let hits = ds.retrieve("litigation history for borrower", 3);
        assert!(!hits.is_empty());
        assert!(hits
            .iter()
            .all(|e| e.domain.contains("legal") || e.query.to_lowercase().contains("litigation")));
    }

    #[test]
    fn load_repo_indexes_docs() {
        // Memory explícito: este test valida el chunking de docs.
        // Desde el crate dir, ".." es la raíz del workspace.
        let ds = CanonicalDataset::load_repo_memory("..").expect("repo corpus must load");
        assert!(ds.len() > 143, "expected docs chunks too, got {}", ds.len());
        for doc in [
            "docs/SOURCE_OF_TRUTH.md",
            "docs/MANUALES/ARQUITECTURA.md",
            "docs/MANUALES/DESARROLLO.md",
            ".harness/steering/tech-stack.md",
        ] {
            assert!(
                ds.examples.iter().any(|example| example.source_file == doc),
                "expected {doc} to be available to canonical retrieval"
            );
        }
        assert!(
            !ds.examples
                .iter()
                .any(|example| example.source_file == "github_repos.jsonl"),
            "legacy repository harvest must not enter canonical retrieval"
        );
        let hits = ds.retrieve("¿cuántos subagentes tiene el autonomous sidecar?", 5);
        // Debe recuperar docs del repo O ejemplos SFT repo:* (ambos son
        // fuentes canónicas de hechos del codebase).
        assert!(
            hits.iter()
                .any(|e| e.domain.starts_with("doc:") || e.domain.starts_with("repo:")),
            "repo-fact questions should retrieve canonical repo sources, got: {:?}",
            hits.iter().map(|e| &e.domain).collect::<Vec<_>>()
        );
    }

    #[test]
    fn formats_few_shot() {
        let ds = CanonicalDataset::load_memory(".agents/training/canonical").unwrap();
        let hits = ds.retrieve("esg certification iso 14001", 2);
        let text = ds.format_few_shot(&hits);
        assert!(text.contains("P:"));
    }

    /// Paridad del backend FTS5 con el corpus memory sobre el golden
    /// set: mismo corpus indexado (len), hit-rate equivalente y
    /// overlap de top-5 por (domain, query). NO exige orden idéntico —
    /// bm25 y el scorer keyword rankean distinto; el criterio es que
    /// las queries esperadas se sigan recuperando.
    #[cfg(feature = "sqlite")]
    #[test]
    fn fts_backend_parity_with_memory() {
        use std::collections::HashSet;
        let mem = CanonicalDataset::load_repo_memory("..").expect("memory corpus must load");
        let fts = CanonicalDataset::load_repo_fts("..").expect("fts corpus must load");

        // Paridad de ingestión: JSONL + docs `doc:` — mismo parser
        // compartido, mismos filtros. Tolerancia chica por si otro
        // proceso appendó al corpus entre ambos loads (la battery
        // crece sola).
        let (ml, fl) = (mem.len(), fts.len());
        eprintln!("parity lens: memory={ml} fts={fl}");
        let diff = ml.abs_diff(fl);
        assert!(
            diff <= (ml / 100).max(10),
            "FTS/memory divergen: memory={ml} fts={fl} diff={diff}"
        );

        let golden = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join(".agents/eval/rag_golden.jsonl");
        let Ok(raw) = std::fs::read_to_string(&golden) else {
            eprintln!("golden set no encontrado — skip parity");
            return;
        };
        let (mut total, mut mem_hits, mut fts_hits, mut overlap_sum) =
            (0usize, 0usize, 0usize, 0f64);
        for line in raw.lines() {
            let line = line.trim();
            if line.is_empty() {
                continue;
            }
            let Ok(rec) = serde_json::from_str::<serde_json::Value>(line) else {
                continue;
            };
            let query = rec["query"].as_str().unwrap_or("");
            let expect: Vec<String> = rec["expect_any"]
                .as_array()
                .map(|a| {
                    a.iter()
                        .filter_map(|v| v.as_str().map(str::to_lowercase))
                        .collect()
                })
                .unwrap_or_default();
            if expect.is_empty() {
                continue; // abstención: la cubre rag_golden_eval
            }
            total += 1;
            let mem_top = mem.retrieve(query, 5);
            let fts_top = fts.retrieve(query, 5);
            let key = |e: &CanonicalExample| format!("{}\u{1}{}", e.domain, e.query);
            let hit = |top: &[CanonicalExample]| {
                top.iter().any(|ex| {
                    let hay = format!("{} {}", ex.domain, ex.query).to_lowercase();
                    expect.iter().any(|e| hay.contains(e.as_str()))
                })
            };
            if hit(&mem_top) {
                mem_hits += 1;
            }
            if hit(&fts_top) {
                fts_hits += 1;
            }
            let mem_set: HashSet<String> = mem_top.iter().map(key).collect();
            let fts_set: HashSet<String> = fts_top.iter().map(key).collect();
            let inter = mem_set.intersection(&fts_set).count() as f64;
            let union = mem_set.union(&fts_set).count().max(1) as f64;
            overlap_sum += inter / union;
            if !hit(&fts_top) {
                eprintln!(
                    "FTS-MISS: {:?} fts_top={:?} mem_top={:?}",
                    query,
                    fts_top.iter().map(|e| &e.domain).collect::<Vec<_>>(),
                    mem_top.iter().map(|e| &e.domain).collect::<Vec<_>>(),
                );
            }
        }
        if total == 0 {
            return;
        }
        let mem_rate = mem_hits as f64 / total as f64;
        let fts_rate = fts_hits as f64 / total as f64;
        let overlap_avg = overlap_sum / total as f64;
        eprintln!(
            "fts_parity: {total} queries | hit mem={mem_rate:.2} fts={fts_rate:.2} | overlap_avg={overlap_avg:.2}"
        );
        // Criterio: FTS no puede perder más de 10pp de hit-rate vs
        // memory ni recuperar menos de la mitad del golden set.
        assert!(
            fts_rate >= mem_rate - 0.10 && fts_rate >= 0.5,
            "FTS hit-rate {fts_rate:.2} vs memory {mem_rate:.2}"
        );
        assert!(
            overlap_avg >= 0.2,
            "overlap top-5 bajo: {overlap_avg:.2} — posible drift de scoring"
        );
    }

    /// Eval del golden set `.agents/eval/rag_golden.jsonl` (keyword path —
    /// sin embeddings). Hit = algún `expect_any` aparece en domain/query
    /// de los top-5 (case-insensitive). Imprime métricas; assert flojo
    /// para no romper CI por deriva del corpus.
    #[test]
    fn rag_golden_eval() {
        let golden = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join(".agents/eval/rag_golden.jsonl");
        let Ok(raw) = std::fs::read_to_string(&golden) else {
            eprintln!("golden set no encontrado: {}", golden.display());
            return;
        };
        let ds = CanonicalDataset::load_repo("..").expect("repo corpus must load");
        let (mut hits, mut total, mut abstain_ok) = (0usize, 0usize, 0usize);
        for line in raw.lines() {
            let line = line.trim();
            if line.is_empty() {
                continue;
            }
            let Ok(rec) = serde_json::from_str::<serde_json::Value>(line) else {
                continue;
            };
            let query = rec["query"].as_str().unwrap_or("");
            let expect: Vec<String> = rec["expect_any"]
                .as_array()
                .map(|a| {
                    a.iter()
                        .filter_map(|v| v.as_str().map(str::to_lowercase))
                        .collect()
                })
                .unwrap_or_default();
            let scored = ds.retrieve_hybrid_scored(query, 5, None, None);
            if expect.is_empty() {
                // Abstención: no debería haber evidencia fuerte.
                let top = scored.first().map(|(s, _)| *s).unwrap_or(0.0);
                if scored.is_empty() || top < 0.34 {
                    abstain_ok += 1;
                } else {
                    eprintln!(
                        "ABSTAIN-FAIL: {:?} top_score={top:.3} top_domain={:?}",
                        query,
                        scored.first().map(|(_, e)| &e.domain)
                    );
                }
                continue;
            }
            total += 1;
            let hit = scored.iter().any(|(_, ex)| {
                let hay = format!("{} {}", ex.domain, ex.query).to_lowercase();
                expect.iter().any(|e| hay.contains(e.as_str()))
            });
            if hit {
                hits += 1;
            } else {
                eprintln!(
                    "MISS: {:?} top_domain={:?}",
                    query,
                    scored.first().map(|(_, e)| &e.domain)
                );
            }
        }
        let rate = if total > 0 {
            hits as f32 / total as f32
        } else {
            0.0
        };
        eprintln!("rag_golden: {hits}/{total} hit-rate={rate:.2} abstain_ok={abstain_ok}");
        assert!(rate >= 0.5, "golden hit-rate {rate:.2} < 0.5");
    }
}

// ─── Retrieve híbrido con scores + filtro de dominio ──────────────────

impl CanonicalDataset {
    /// Retrieve híbrido con scores y filtro de dominio opcional.
    ///
    /// Devuelve `(score, ejemplo)` OWNED ordenado desc. El score es el
    /// mismo combinado de `retrieve_hybrid` (0.65·coseno normalizado +
    /// 0.35·keyword normalizado) cuando hay índice semántico; en el
    /// camino keyword-only el score es `kw/kw_denom` (fracción de
    /// términos expandidos que matchean — escala absoluta comparable
    /// con `BYEBUT_RAG_MIN_SCORE`; ver `semantic_used` del caller).
    /// `domain_prefix` filtra por prefijo de `example.domain` (p.ej.
    /// `"doc:"`, `"knowledge:health"`).
    ///
    /// Owned (no `&CanonicalExample`) porque en modo FTS las filas
    /// viven en SQLite — no hay referencia estable que devolver.
    ///
    /// Sirve para abstención honesta: el caller compara el top score
    /// contra un umbral (`BYEBUT_RAG_MIN_SCORE`) en vez de recibir
    /// siempre k ejemplos aunque la evidencia sea débil.
    /// En modo FTS el score keyword-only es la MISMA fórmula
    /// (`kw/kw_denom`) calculada sobre los candidatos del pool — la
    /// abstención sigue calibrada.
    pub fn retrieve_hybrid_scored(
        &self,
        query: &str,
        k: usize,
        query_vec: Option<&[f32]>,
        domain_prefix: Option<&str>,
    ) -> Vec<(f32, CanonicalExample)> {
        #[cfg(feature = "sqlite")]
        if self.fts.is_some() {
            return match self.retrieve_hybrid_fts(query, k, query_vec, domain_prefix, true) {
                Ok(v) => v,
                Err(e) => {
                    eprintln!(
                        "canonical_rag: retrieve_hybrid_scored FTS falló ({e}) — fallback memory lazy"
                    );
                    self.memory_fallback()
                        .map(|ds| ds.retrieve_hybrid_scored(query, k, query_vec, domain_prefix))
                        .unwrap_or_default()
                }
            };
        }
        let query_terms = expand_query_terms(&tokenize(query));
        self.ensure_doc_terms();
        let doc_terms = self.doc_terms();
        let kw_scores: Vec<usize> = self
            .examples
            .iter()
            .zip(doc_terms.iter())
            .map(|(ex, doc_terms)| {
                if let Some(p) = domain_prefix {
                    if !ex.domain.starts_with(p) {
                        return 0;
                    }
                }
                keyword_score(&query_terms, doc_terms)
            })
            .collect();
        // Score keyword ABSOLUTO: fracción de los términos expandidos de
        // la query que matchean (0..1). NO normalizar por max — si el top
        // siempre diera 1.0, `evidence_score`/`sufficient_evidence` serían
        // triviales y la abstención nunca dispararía (bug detectado en
        // iteración 2026-11-22).
        let kw_denom = query_terms.len().max(1) as f32;

        let Some(qv) = query_vec else {
            // Keyword-only: mismo umbral adaptativo que retrieve() —
            // una sola palabra común no es evidencia.
            let min_raw = if query_terms.len() >= 3 { 2 } else { 1 };
            let mut scored: Vec<(f32, CanonicalExample)> = self
                .examples
                .iter()
                .zip(kw_scores.iter())
                .filter(|(ex, kw)| {
                    **kw >= min_raw && domain_prefix.is_none_or(|p| ex.domain.starts_with(p))
                })
                .map(|(ex, kw)| (*kw as f32 / kw_denom, ex.clone()))
                .collect();
            scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
            scored.truncate(k);
            return scored;
        };

        let index = semantic_slot().read().ok().and_then(|g| {
            g.as_ref()
                .filter(|(len, _)| *len == self.examples.len())
                .map(|(_, idx)| idx.vectors.clone())
        });
        let Some(vectors) = index else {
            return self.retrieve_hybrid_scored(query, k, None, domain_prefix);
        };
        if vectors.len() != self.examples.len() {
            return self.retrieve_hybrid_scored(query, k, None, domain_prefix);
        }

        let mut scored: Vec<(f32, CanonicalExample)> = self
            .examples
            .iter()
            .zip(vectors.iter())
            .zip(kw_scores.iter())
            .filter(|((ex, _), _)| domain_prefix.is_none_or(|p| ex.domain.starts_with(p)))
            .map(|((ex, vec), kw)| {
                let cos = cosine(qv, vec);
                let cos_norm = ((cos + 1.0) / 2.0).clamp(0.0, 1.0);
                let kw_norm = *kw as f32 / kw_denom;
                (0.65 * cos_norm + 0.35 * kw_norm, ex.clone())
            })
            .collect();
        scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
        scored.truncate(k);
        scored
    }

    /// Instala el índice semántico en el slot global ((len del dataset,
    /// vectores posicionales)). Lo usan el rebuild full y el
    /// persistente — una sola verdad para `semantic_index_ready`.
    ///
    /// `hashes` (opcional, alineado posicionalmente con `vectors`) arma
    /// `hash_pos`: hash(domain,query) → posición. Lo usa el retrieve
    /// híbrido FTS para resolver el vector de cada candidato sin
    /// materializar el corpus — en builds sin `sqlite` llega None y el
    /// mapa queda vacío (el modo FTS no existe ahí igual).
    fn install_semantic_index(
        &self,
        model: &str,
        vectors: Vec<Vec<f32>>,
        hashes: Option<Vec<String>>,
    ) {
        let covered = vectors.iter().filter(|v| !v.is_empty()).count();
        let dataset_len = self.len();
        set_rebuild_covered(covered, dataset_len);
        let hash_pos = hashes
            .map(|hs| {
                let mut m = std::collections::HashMap::with_capacity(hs.len());
                for (i, h) in hs.into_iter().enumerate() {
                    // Primer puesto gana: hashes duplicados comparten el
                    // mismo vector en el store persistente.
                    m.entry(h).or_insert(i);
                }
                std::sync::Arc::new(m)
            })
            .unwrap_or_default();
        if let Ok(mut g) = semantic_slot().write() {
            *g = Some((
                dataset_len,
                SemanticIndex {
                    model: model.to_string(),
                    vectors: std::sync::Arc::new(vectors),
                    covered,
                    hash_pos,
                },
            ));
        }
    }
}

// ─── Persistent semantic index (SQLite, feature "sqlite") ─────────────

#[cfg(feature = "sqlite")]
impl CanonicalDataset {
    /// Rebuild incremental del índice semántico persistido en SQLite
    /// (`.agents/data/rag_embeddings.sqlite`; override
    /// `BYEBUT_RAG_VECTOR_DB`). Solo embeddea hashes ausentes — la carga
    /// a memoria es instantánea y el índice sobrevive restarts.
    /// Self-healing: vectores que fallan no se persisten y se reintentan
    /// en la próxima pasada (mejora vs el rebuild full, que los
    /// placeholder-ea hasta el próximo reload completo).
    async fn rebuild_semantic_index_store(
        &self,
        base_url: &str,
        model: &str,
    ) -> Result<usize, String> {
        use crate::llm::semantic_store::SemanticStore;

        let store = SemanticStore::open_default()?;
        store.ensure_model(model)?;

        // hash → texto embedible (mismo formato "domain query" que el
        // rebuild full). Ejemplos duplicados comparten hash y vector.
        // Corpus-agnóstico: en modo FTS los pares salen de SQLite.
        let pairs = self.domain_query_pairs()?;
        let mut hash_text: std::collections::HashMap<String, String> =
            std::collections::HashMap::new();
        let mut order: Vec<String> = Vec::with_capacity(pairs.len());
        let mut hashes: Vec<String> = Vec::with_capacity(pairs.len());
        for (d, q) in &pairs {
            let h = SemanticStore::example_hash(d, q);
            hash_text
                .entry(h.clone())
                .or_insert_with(|| format!("{} {}", d, q));
            order.push(h.clone());
            hashes.push(h);
        }

        let existing = store.load_all(model)?;
        set_rebuild_persisted(existing.len(), hash_text.len());
        let missing: Vec<String> = hash_text
            .keys()
            .filter(|h| !existing.contains_key(*h))
            .cloned()
            .collect();

        // Checkpoint incremental: embed+insert por grupos de 4096
        // hashes únicos. Antes se embeddeaba TODO en memoria y se
        // insertaba una sola vez al final — si el proceso moría a la
        // mitad se perdía horas de embeddings. Ahora cada grupo queda
        // persistido apenas termina (WAL), así un restart retoma desde
        // el último grupo insertado.
        const EMBED_GROUP: usize = 4096;
        let mut persisted = existing.len();
        if !missing.is_empty() {
            for group in missing.chunks(EMBED_GROUP) {
                let texts: Vec<String> = group
                    .iter()
                    .map(|h| hash_text.get(h).cloned().unwrap_or_default())
                    .collect();
                let fresh = embed_texts_parallel(base_url, model, &texts).await?;
                let dim = fresh.iter().map(|v| v.len()).max().unwrap_or(0);
                if dim == 0 {
                    return Err("embed devolvió vectores vacíos".to_string());
                }
                let items: Vec<(String, Vec<f32>)> = group
                    .iter()
                    .cloned()
                    .zip(fresh)
                    .filter(|(_, v)| v.len() == dim)
                    .collect();
                store.insert_batch(model, dim, &items)?;
                persisted += items.len();
                set_rebuild_persisted(persisted, hash_text.len());
            }
        }

        let all = store.load_all(model)?;
        let vectors: Vec<Vec<f32>> = order
            .iter()
            .map(|h| all.get(h).cloned().unwrap_or_default())
            .collect();
        let n = vectors.iter().filter(|v| !v.is_empty()).count();
        self.install_semantic_index(model, vectors, Some(hashes));
        Ok(n)
    }
}

/// Embed paralelo de textos arbitrarios — mismo patrón de workers que
/// el rebuild full inline (chunks de 32, `BYEBUT_EMBED_WORKERS`, 3
/// reintentos con backoff). Lo usa solo el camino persistente; el
/// rebuild full queda intacto como fallback.
#[cfg(feature = "sqlite")]
async fn embed_texts_parallel(
    base_url: &str,
    model: &str,
    texts: &[String],
) -> Result<Vec<Vec<f32>>, String> {
    let workers: usize = std::env::var("BYEBUT_EMBED_WORKERS")
        .ok()
        .and_then(|v| v.parse().ok())
        .filter(|v| *v > 0)
        .unwrap_or(4)
        .min(16);
    let chunks: Vec<&[String]> = texts.chunks(32).collect();
    let total_chunks = chunks.len();
    let base = base_url.to_string();
    let model = model.to_string();
    let mut slots: Vec<Option<Vec<Vec<f32>>>> = Vec::new();
    slots.resize_with(chunks.len(), || None);
    let slots = std::sync::Arc::new(tokio::sync::Mutex::new(slots));
    let done = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let mut set = tokio::task::JoinSet::new();
    for (idx, chunk) in chunks.iter().enumerate() {
        if set.len() >= workers {
            if let Some(res) = set.join_next().await {
                res.map_err(|e| format!("embed worker join: {e}"))??;
            }
        }
        let base = base.clone();
        let model = model.clone();
        let texts_chunk: Vec<String> = chunk.to_vec();
        let slots = std::sync::Arc::clone(&slots);
        let done = std::sync::Arc::clone(&done);
        set.spawn(async move {
            let mut emb_result = None;
            for attempt in 0..3u32 {
                match ollama_embed(&base, &model, &texts_chunk).await {
                    Ok(emb) => {
                        emb_result = Some(emb);
                        break;
                    }
                    Err(e) => {
                        if attempt == 2 {
                            tracing::warn!(
                                "embed chunk {} failed after 3 attempts: {} — empty placeholder",
                                idx,
                                e
                            );
                        } else {
                            tokio::time::sleep(Duration::from_millis(
                                500 * (attempt as u64 + 1) * 1000,
                            ))
                            .await;
                        }
                    }
                }
            }
            let emb = emb_result.unwrap_or_else(|| vec![Vec::new(); texts_chunk.len()]);
            slots.lock().await[idx] = Some(emb);
            let n = done.fetch_add(1, std::sync::atomic::Ordering::Relaxed) + 1;
            if n.is_multiple_of(250) || n == total_chunks {
                tracing::info!("persistent embed: {}/{} chunks", n, total_chunks);
            }
            Ok::<(), String>(())
        });
    }
    while let Some(res) = set.join_next().await {
        res.map_err(|e| format!("embed worker join: {e}"))??;
    }
    let mut vectors: Vec<Vec<f32>> = Vec::with_capacity(texts.len());
    {
        let guard = slots.lock().await;
        for slot in guard.iter() {
            let emb = slot
                .as_ref()
                .ok_or_else(|| "embed chunk missing".to_string())?;
            vectors.extend(emb.iter().cloned());
        }
    }
    Ok(vectors)
}

// ─── Query expansion ES↔EN + MMR ──────────────────────────────────────

/// Glosario bidireccional ES↔EN de dominio: expande los tokens de la
/// query con su equivalente en el otro idioma — una query en español
/// recupera ejemplos en inglés y viceversa. Determinístico, sin LLM.
const QUERY_GLOSSARY: &[(&str, &str)] = &[
    ("precio", "price"),
    ("pricing", "precio"),
    ("costo", "cost"),
    ("cobro", "billing"),
    ("factura", "invoice"),
    ("suscripción", "subscription"),
    ("suscripcion", "subscription"),
    ("agente", "agent"),
    ("agentes", "agents"),
    ("predicción", "prediction"),
    ("predicciones", "predictions"),
    ("prediccion", "prediction"),
    ("verificación", "verification"),
    ("verificar", "verify"),
    ("noticia", "news"),
    ("fuente", "source"),
    ("fuentes", "sources"),
    ("investigación", "research"),
    ("investigacion", "research"),
    ("mercado", "market"),
    ("seguridad", "security"),
    ("rendimiento", "performance"),
    ("almacenamiento", "storage"),
    ("prueba", "test"),
    ("pruebas", "tests"),
    ("error", "bug"),
    ("errores", "bugs"),
    ("generar", "generate"),
    ("generación", "generation"),
    ("imagen", "image"),
    ("imágenes", "images"),
    ("video", "video"),
    ("código", "code"),
    ("codigo", "code"),
    ("documento", "document"),
    ("documentos", "documents"),
    ("cliente", "customer"),
    ("clientes", "customers"),
    ("usuario", "user"),
    ("usuarios", "users"),
    ("ingreso", "revenue"),
    ("ingresos", "revenue"),
    ("herramienta", "tool"),
    ("herramientas", "tools"),
    ("empresa", "company"),
    ("empresas", "companies"),
    ("producto", "product"),
    ("productos", "products"),
    ("análisis", "analysis"),
    ("analisis", "analysis"),
    ("datos", "data"),
    ("modelo", "model"),
    ("modelos", "models"),
    ("estado", "status"),
    ("salud", "health"),
    ("tiempo", "time"),
    ("trabajo", "work"),
    ("sistema", "system"),
    ("sistemas", "systems"),
    ("servicio", "service"),
    ("servicios", "services"),
    ("función", "function"),
    ("funciones", "functions"),
    ("resultado", "result"),
    ("resultados", "results"),
    ("ejemplo", "example"),
    ("ejemplos", "examples"),
    ("pregunta", "question"),
    ("respuesta", "answer"),
    ("búsqueda", "search"),
    ("busqueda", "search"),
    ("consulta", "query"),
    ("consultas", "queries"),
    // "fact-checking" tokeniza a fact+checking; el corpus usa "factcheck"
    // junto — sin este par el miss del golden set persistía.
    ("checking", "factcheck"),
    ("factcheck", "verificación"),
    ("factcheck", "verificacion"),
];

/// Expande un set de tokens con las traducciones del glosario
/// (bidireccional). Mantiene los originales — la expansión solo
/// AGREGA candidatos de match, nunca remueve.
fn expand_query_terms(terms: &HashSet<String>) -> HashSet<String> {
    let mut out = terms.clone();
    for t in terms {
        for &(a, b) in QUERY_GLOSSARY {
            if t == a {
                out.insert(b.to_string());
            } else if t == b {
                out.insert(a.to_string());
            }
        }
    }
    out
}

/// Similitud Jaccard entre dos sets de tokens (para MMR).
fn jaccard(a: &HashSet<String>, b: &HashSet<String>) -> f32 {
    let union = a.union(b).count();
    if union == 0 {
        return 0.0;
    }
    a.intersection(b).count() as f32 / union as f32
}

/// MMR (Maximal Marginal Relevance): dado un ranking por score,
/// selecciona `k` ejemplos diversificando contenido — evita que los
/// top-k sean clones del mismo tema.
///
/// `lambda` ∈ [0,1]: 1.0 = puro ranking por score; 0.0 = máxima
/// diversidad. La similitud entre candidatos es Jaccard de tokens
/// de `domain + query` (barato, sin embeddings extra).
///
/// Devuelve `(score, ejemplo)` OWNED en el orden MMR — el score es el
/// original del retrieval, no el MMR (trazable). Owned porque retrieve
/// devuelve `Vec<CanonicalExample>` (backend FTS incluido).
pub fn mmr_select(
    candidates: &[(f32, CanonicalExample)],
    k: usize,
    lambda: f32,
) -> Vec<(f32, CanonicalExample)> {
    if candidates.len() <= k || k == 0 {
        return candidates.iter().take(k).cloned().collect();
    }
    let lambda = lambda.clamp(0.0, 1.0);
    let tokens: Vec<HashSet<String>> = candidates
        .iter()
        .map(|(_, ex)| tokenize(&format!("{} {}", ex.domain, ex.query)))
        .collect();
    let max_score = candidates
        .iter()
        .map(|(s, _)| *s)
        .fold(0.0f32, f32::max)
        .max(1e-6);
    let mut selected: Vec<usize> = Vec::with_capacity(k);
    let mut remaining: Vec<usize> = (0..candidates.len()).collect();
    while selected.len() < k && !remaining.is_empty() {
        let mut best_pos = 0usize;
        let mut best_val = f32::NEG_INFINITY;
        for (pos, &ci) in remaining.iter().enumerate() {
            let relevance = candidates[ci].0 / max_score;
            let redundancy = selected
                .iter()
                .map(|&si| jaccard(&tokens[ci], &tokens[si]))
                .fold(0.0f32, f32::max);
            let val = lambda * relevance - (1.0 - lambda) * redundancy;
            if val > best_val {
                best_val = val;
                best_pos = pos;
            }
        }
        let ci = remaining.remove(best_pos);
        selected.push(ci);
    }
    selected
        .into_iter()
        .map(|i| candidates[i].clone())
        .collect()
}
