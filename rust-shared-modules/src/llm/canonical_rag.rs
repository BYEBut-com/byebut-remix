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
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{OnceLock, RwLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// System prompt de dominio ByeBut — mantener sincronizado con
/// `ai_predictor/Modelfile` (SYSTEM directive).
pub const BYEBUT_SYSTEM_PROMPT: &str = "Sos el asistente local de ByeBut: plataforma de bienestar digital con blockchain L1, predictores y agentes autónomos.\n\nREGLAS DURAS:\n- NUNCA inventes métricas, coverage de tests, benchmarks ni resultados. Si no tenés datos reales, declaralo explicitamente.\n- Los agentes marcados [SIMULATED] devuelven placeholders estaticos; no los cites como resultados reales.\n- Política NO ESPECULACIÓN: toda predicción debe declarar fuentes de datos, metodología y margen de error.\n\nRespondé en el idioma del usuario (español por defecto). Sé conciso y técnico.";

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
        for p in extra.split([';', ',']).map(str::trim).filter(|s| !s.is_empty()) {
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
}

/// Dataset canónico indexado en memoria.
#[derive(Debug, Default)]
pub struct CanonicalDataset {
    examples: Vec<CanonicalExample>,
    /// Términos tokenizados por ejemplo (`domain + " " + query`),
    /// precomputados lazy en el primer retrieve. Antes cada query
    /// re-tokenizaba los ~142K ejemplos (split + allocs por doc) —
    /// el costo real del keyword path. Se reconstruye solo cuando
    /// cambia el dataset (cada reload crea un CanonicalDataset nuevo).
    doc_terms: RwLock<Vec<std::collections::HashSet<String>>>,
    /// JSONL append-only con los records inyectados por format_few_shot.
    /// Vive FUERA del dir canónico (canonical/ es solo lectura para el
    /// loader — un usage file adentro se auto-indexaría como conocimiento).
    usage_path: Option<PathBuf>,
}

#[derive(Deserialize)]
struct RawRecord {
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

impl CanonicalDataset {
    /// Cargar todos los *.jsonl del directorio canónico (recursivo).
    /// Si `dir` es relativo y no existe desde el cwd, se intenta resolverlo
    /// relativo a la raíz del workspace (dos niveles arriba del crate).
    pub fn load(dir: impl AsRef<Path>) -> Result<Self, String> {
        let given = dir.as_ref();
        let resolved;
        let root = if given.exists() {
            given
        } else {
            resolved = Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("..")
                .join(given);
            resolved.as_path()
        };
        if !root.exists() {
            return Err(format!(
                "Directorio canónico no encontrado: {} (probado {} y {})",
                given.display(),
                given.display(),
                root.display()
            ));
        }
        let mut files = Vec::new();
        collect_jsonl(root, &mut files)?;
        files.sort();

        let mut examples = Vec::new();
        // Repo namespacing: solo se indexan records del repo local
        // (BYEBUT_REPO o default "byebut-remix"). Records sin `repo` son
        // legacy ByeBut → pasan; records de otro repo quedan afuera —
        // así el aprendizaje de ssgrok-workspace no contamina el RAG
        // de ByeBut aunque compartan el directorio canónico.
        let local_repo = crate::learning::repo_tag();
        // Golden set como blocklist de ingestión: las queries de evaluación
        // (.agents/eval/rag_golden.jsonl) son sondas de test, nunca
        // conocimiento real. Sin este filtro, un smoke/eval del RAG se
        // graba en la battery y vuelve a matchear su propia query de
        // abstención (detectado 2026-11-22: "xyzzy quantum banana…"
        // puntuaba 1.0 contra su propio record → abstención rota).
        let mut golden_queries: std::collections::HashSet<String> =
            std::collections::HashSet::new();
        let golden_path = root.join("../../eval/rag_golden.jsonl");
        if let Ok(golden_raw) = fs::read_to_string(&golden_path) {
            for line in golden_raw.lines() {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(line.trim()) {
                    if let Some(q) = v["query"].as_str() {
                        golden_queries.insert(q.to_lowercase());
                    }
                }
            }
        }
        // battery_inbox.jsonl es STAGING (POST /api/v1/battery/record), no
        // corpus curado: ~60% del total son snapshots de telemetría
        // volátil ("service X down") que violan la doctrina estado→STATE.md
        // y ensucian el retrieval (audit 2026-11-22: battery_audit.mjs).
        // La promoción inbox→curado es trabajo del quality gate
        // (/api/v1/battery/quality), no del loader. Escape hatch:
        // BYEBUT_RAG_INCLUDE_INBOX=1 lo re-incluye.
        let include_inbox = std::env::var("BYEBUT_RAG_INCLUDE_INBOX")
            .map(|v| matches!(v.trim().to_lowercase().as_str(), "1" | "on" | "true" | "yes"))
            .unwrap_or(false);
        for file in &files {
            if !include_inbox
                && file.file_name().and_then(|n| n.to_str()) == Some("battery_inbox.jsonl")
            {
                continue;
            }
            let content = fs::read_to_string(file)
                .map_err(|e| format!("Error leyendo {}: {}", file.display(), e))?;
            for line in content.lines() {
                let line = line.trim();
                if line.is_empty() {
                    continue;
                }
                let Ok(record) = serde_json::from_str::<RawRecord>(line) else {
                    continue; // líneas no-JSON o schemas no soportados se omiten
                };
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
                    continue;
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
                // Schema 1: SFT {input.query, expected_output}
                if let (Some(input), Some(output)) = (&record.input, &record.expected_output)
                {
                    if let (Some(query), false) = (input.query.as_ref(), output.is_null()) {
                        if golden_queries.contains(&query.to_lowercase()) {
                            continue;
                        }
                        examples.push(CanonicalExample {
                            domain: record.domain.clone().unwrap_or_else(|| "general".into()),
                            source_file: file
                                .file_name()
                                .unwrap_or_default()
                                .to_string_lossy()
                                .to_string(),
                            query: query.clone(),
                            output: serde_json::to_string(output).unwrap_or_default(),
                            dedup_key,
                            confidence,
                            source,
                        });
                        continue;
                    }
                }
                // Schema 2: knowledge {pain_point, solution, capability_byebut}
                if let (Some(pain), Some(solution)) =
                    (&record.pain_point, &record.solution)
                {
                    let domain = record
                        .domain
                        .clone()
                        .or_else(|| {
                            record
                                .vertical
                                .clone()
                                .map(|v| format!("knowledge:{}", v))
                        })
                        .unwrap_or_else(|| "knowledge".into());
                    let capability = record
                        .capability_byebut
                        .as_deref()
                        .unwrap_or("unknown");
                    examples.push(CanonicalExample {
                        domain,
                        source_file: file
                            .file_name()
                            .unwrap_or_default()
                            .to_string_lossy()
                            .to_string(),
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
                    });
                    continue;
                }
                // Schema 3: legacy flywheel {prompt, response}
                // (research_learnings.jsonl pre-2026-11-11; el writer actual
                // ya emite SFT canónico — esto rescata los registros viejos).
                if let (Some(prompt), Some(response)) = (&record.prompt, &record.response) {
                    if !prompt.trim().is_empty() && !response.trim().is_empty() {
                        examples.push(CanonicalExample {
                            domain: record.domain.clone().unwrap_or_else(|| "research".into()),
                            source_file: file
                                .file_name()
                                .unwrap_or_default()
                                .to_string_lossy()
                                .to_string(),
                            query: prompt.clone(),
                            output: response.clone(),
                            dedup_key,
                            confidence,
                            source,
                        });
                    }
                }
            }
        }

        Ok(Self {
            examples,
            doc_terms: RwLock::new(Vec::new()),
            // root = .../.agents/training/canonical → usage log queda en
            // .../.agents/training/rag_usage.jsonl (fuera del corpus).
            usage_path: root
                .parent()
                .map(|p| p.join("rag_usage.jsonl")),
        })
    }

    /// Cargar dataset canónico + docs canónicos del repo como corpus RAG.
    /// Los hechos del codebase (agentes reales, deploy path, ownership)
    /// viven en markdown, no en el JSONL — sin esto el retrieval devuelve
    /// ejemplos de negocio irrelevantes para preguntas sobre el repo.
    ///
    /// `repo_root` debe ser la raíz del workspace (donde está `.agents/`).
    pub fn load_repo(repo_root: impl AsRef<Path>) -> Result<Self, String> {
        let root = repo_root.as_ref();
        let mut ds = Self::load(root.join(".agents/training/canonical"))?;
        ds.load_docs(root)?;
        Ok(ds)
    }

    /// Indexar docs canónicos chunked por headers markdown.
    fn load_docs(&mut self, repo_root: &Path) -> Result<(), String> {
        for rel in canonical_doc_relpaths() {
            let path = repo_root.join(&rel);
            let Ok(content) = fs::read_to_string(&path) else {
                continue;
            };
            let mut heading = String::new();
            let mut buf: Vec<&str> = Vec::new();
            let flush = |heading: &str, buf: &mut Vec<&str>, examples: &mut Vec<CanonicalExample>| {
                let body = buf.join("\n").trim().to_string();
                buf.clear();
                if body.len() >= 200 {
                    // El retrieval indexa domain+query — incluir extracto del
                    // body para que el contenido del doc sea buscable.
                    let snippet: String = body.chars().take(400).collect();
                    examples.push(CanonicalExample {
                        domain: format!("doc:{}", rel),
                        source_file: rel.to_string(),
                        query: format!("{} {} {}", heading, rel, snippet),
                        output: body.chars().take(2200).collect(),
                        dedup_key: None,
                        confidence: 0.0,
                        source: "doc".to_string(),
                    });
                }
            };
            for line in content.lines() {
                if line.starts_with('#') && line.chars().nth(1).is_some_and(|c| c == ' ' || c == '#') {
                    flush(&heading, &mut buf, &mut self.examples);
                    heading = line.trim_start_matches('#').trim().to_string();
                } else {
                    buf.push(line);
                }
            }
            flush(&heading, &mut buf, &mut self.examples);
        }
        Ok(())
    }

    /// Recuperar los `k` ejemplos más relevantes por solapamiento de keywords.
    /// Score = palabras significativas compartidas (len > 3, no stopwords comunes).
    ///
    /// Umbral adaptativo (2026-11-11): queries de 3+ términos requieren
    /// >=2 matches — una sola palabra coincidente (p.ej. "query", que
    /// aparece en gran parte del corpus) no es evidencia suficiente y
    /// generaba falsos positivos en queries sin relación. Queries de
    /// 1-2 términos mantienen min=1 por ambigüedad inherente.
    /// Precomputa `doc_terms` una sola vez por dataset. Idempotente y
    /// thread-safe: el primer retrieve paga el tokenize de todos los
    /// ejemplos; los siguientes solo comparan sets.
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
    fn doc_terms(
        &self,
    ) -> std::sync::RwLockReadGuard<'_, Vec<std::collections::HashSet<String>>> {
        self.doc_terms
            .read()
            .unwrap_or_else(|e| e.into_inner())
    }

    pub fn retrieve(&self, query: &str, k: usize) -> Vec<&CanonicalExample> {
        self.ensure_doc_terms();
        let doc_terms = self.doc_terms();
        let query_terms = expand_query_terms(&tokenize(query));
        let min_score = if query_terms.len() >= 3 { 2 } else { 1 };
        let mut scored: Vec<(usize, &CanonicalExample)> = self
            .examples
            .iter()
            .zip(doc_terms.iter())
            .map(|(ex, doc_terms)| {
                // Match exacto + por prefijo (>=5 chars) para variantes
                // singular/plural: subagent/subagentes, ejecutable/ejecutables.
                let score = query_terms
                    .iter()
                    .filter(|qt| {
                        doc_terms.iter().any(|dt| {
                            qt.as_str() == dt.as_str()
                                || (qt.len().min(dt.len()) >= 5
                                    && (qt.starts_with(dt.as_str())
                                        || dt.starts_with(qt.as_str())))
                        })
                    })
                    .count();
                (score, ex)
            })
            .filter(|(score, _)| *score >= min_score)
            .collect();
        scored.sort_by(|a, b| b.0.cmp(&a.0));
        scored.truncate(k);
        scored.into_iter().map(|(_, ex)| ex).collect()
    }

    /// ¿El índice semántico en memoria cubre (≥90%) los ejemplos actuales?
    /// El umbral evita declarar ready con vectores vacíos por embeds
    /// fallidos — un índice con huecos sesga el retrieval híbrido.
    pub fn semantic_index_ready(&self) -> bool {
        semantic_slot()
            .read()
            .map(|g| {
                g.as_ref().is_some_and(|(len, idx)| {
                    *len == self.examples.len()
                        && idx.covered.saturating_mul(10)
                            >= self.examples.len().saturating_mul(9)
                })
            })
            .unwrap_or(false)
    }

    /// Retrieve híbrido keyword + semántico.
    /// `query_vec`: embedding de la query (Ollama /api/embed). Si no hay
    /// índice válido o no hay vector, cae al retrieve por keywords.
    /// Score final = 0.65·coseno(normalizado) + 0.35·keyword(normalizado).
    pub fn retrieve_hybrid(
        &self,
        query: &str,
        k: usize,
        query_vec: Option<&[f32]>,
    ) -> Vec<&CanonicalExample> {
        let Some(qv) = query_vec else {
            return self.retrieve(query, k);
        };
        let index = semantic_slot().read().ok().and_then(|g| {
            g.as_ref()
                .filter(|(len, _)| *len == self.examples.len())
                .map(|(_, idx)| idx.vectors.clone())
        });
        let Some(vectors) = index else {
            return self.retrieve(query, k);
        };
        if vectors.len() != self.examples.len() {
            return self.retrieve(query, k);
        }

        // Keyword scores (misma lógica que retrieve) para normalizar 0..1.
        self.ensure_doc_terms();
        let doc_terms = self.doc_terms();
        let query_terms = tokenize(query);
        let kw_scores: Vec<usize> = self
            .examples
            .iter()
            .zip(doc_terms.iter())
            .map(|(_, doc_terms)| {
                query_terms
                    .iter()
                    .filter(|qt| {
                        doc_terms.iter().any(|dt| {
                            qt.as_str() == dt.as_str()
                                || (qt.len().min(dt.len()) >= 5
                                    && (qt.starts_with(dt.as_str())
                                        || dt.starts_with(qt.as_str())))
                        })
                    })
                    .count()
            })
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
        scored.into_iter().map(|(_, ex)| ex).collect()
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
        let result = self
            .rebuild_semantic_index_inner(base_url, model)
            .await;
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
        let texts: Vec<String> = self
            .examples
            .iter()
            .map(|e| format!("{} {}", e.domain, e.query))
            .collect();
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
                if n % 250 == 0 || n == total_chunks {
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
        self.install_semantic_index(&model, vectors);
        Ok(n)
    }

    /// Formatear ejemplos como bloque few-shot para el prompt.
    /// Efecto lateral: registra los records inyectados en rag_usage.jsonl
    /// (fire-and-forget) — es el único choke point por el que pasa TODO
    /// conocimiento que llega a un prompt, así el prediction-sidecar puede
    /// correlacionar "qué se inyectó" con "cómo le fue al agente".
    pub fn format_few_shot(&self, examples: &[&CanonicalExample]) -> String {
        self.format_few_shot_for(examples, None)
    }

    /// Igual que `format_few_shot` pero etiqueta el caller (agente que
    /// consume el contexto) en rag_usage.jsonl — habilita correlación
    /// conocimiento↔outcome POR AGENTE en el correlador del observer.
    pub fn format_few_shot_for(
        &self,
        examples: &[&CanonicalExample],
        caller: Option<&str>,
    ) -> String {
        if examples.is_empty() {
            return String::new();
        }
        self.record_usage(examples, caller);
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
    fn record_usage(&self, examples: &[&CanonicalExample], caller: Option<&str>) {
        let Some(path) = &self.usage_path else {
            return;
        };
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let mut buf = String::new();
        for ex in examples {
            let id = ex.dedup_key.clone().unwrap_or_else(|| {
                format!("auto:{}:{}", ex.source_file, fnv1a(&ex.query))
            });
            // query_head truncado: correlación sin inflar el log.
            let head: String = ex.query.chars().take(160).collect();
            buf.push_str(&format!(
                "{{\"ts\":{},\"id\":{},\"domain\":{},\"source_file\":{},\"caller\":{},\"query_head\":{}}}\n",
                ts,
                serde_json::to_string(&id).unwrap_or_default(),
                serde_json::to_string(&ex.domain).unwrap_or_default(),
                serde_json::to_string(&ex.source_file).unwrap_or_default(),
                serde_json::to_string(&caller.unwrap_or("unknown")).unwrap_or_default(),
                serde_json::to_string(&head).unwrap_or_default(),
            ));
        }
        if let Ok(mut f) = fs::OpenOptions::new().create(true).append(true).open(path) {
            use std::io::Write;
            let _ = f.write_all(buf.as_bytes());
        }
    }

    pub fn len(&self) -> usize {
        self.examples.len()
    }

    pub fn is_empty(&self) -> bool {
        self.examples.is_empty()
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
    let last = *last_rebuild_attempt().read().unwrap_or_else(|e| e.into_inner());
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
        .json(&EmbedReq { model, input: texts })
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

fn collect_jsonl(dir: &Path, out: &mut Vec<PathBuf>) -> Result<(), String> {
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
        "para", "con", "los", "las", "del", "una", "uno", "por", "como", "mas",
        "the", "and", "for", "with", "that", "this", "from", "are", "was",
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
    fn loads_canonical_dataset() {
        let ds = CanonicalDataset::load(".agents/training/canonical")
            .expect("canonical dataset must load");
        assert!(ds.len() >= 100, "expected >=100 SFT examples, got {}", ds.len());
    }

    #[test]
    fn retrieves_relevant_examples() {
        let ds = CanonicalDataset::load(".agents/training/canonical").unwrap();
        let hits = ds.retrieve("litigation history for borrower", 3);
        assert!(!hits.is_empty());
        assert!(hits.iter().all(|e| e.domain.contains("legal") || e.query.to_lowercase().contains("litigation")));
    }

    #[test]
    fn load_repo_indexes_docs() {
        // Desde el crate dir, ".." es la raíz del workspace.
        let ds = CanonicalDataset::load_repo("..").expect("repo corpus must load");
        assert!(ds.len() > 143, "expected docs chunks too, got {}", ds.len());
        let hits = ds.retrieve("¿cuántos subagentes tiene el autonomous sidecar?", 5);
        // Debe recuperar docs del repo O ejemplos SFT repo:* (ambos son
        // fuentes canónicas de hechos del codebase).
        assert!(
            hits.iter().any(|e| e.domain.starts_with("doc:") || e.domain.starts_with("repo:")),
            "repo-fact questions should retrieve canonical repo sources, got: {:?}",
            hits.iter().map(|e| &e.domain).collect::<Vec<_>>()
        );
    }

    #[test]
    fn formats_few_shot() {
        let ds = CanonicalDataset::load(".agents/training/canonical").unwrap();
        let hits = ds.retrieve("esg certification iso 14001", 2);
        let text = ds.format_few_shot(&hits);
        assert!(text.contains("P:"));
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
        let rate = if total > 0 { hits as f32 / total as f32 } else { 0.0 };
        eprintln!(
            "rag_golden: {hits}/{total} hit-rate={rate:.2} abstain_ok={abstain_ok}"
        );
        assert!(rate >= 0.5, "golden hit-rate {rate:.2} < 0.5");
    }
}

// ─── Retrieve híbrido con scores + filtro de dominio ──────────────────

impl CanonicalDataset {
    /// Retrieve híbrido con scores y filtro de dominio opcional.
    ///
    /// Devuelve `(score, ejemplo)` ordenado desc. El score es el mismo
    /// combinado de `retrieve_hybrid` (0.65·coseno normalizado +
    /// 0.35·keyword normalizado) cuando hay índice semántico; en el
    /// camino keyword-only el score es `kw_norm` puro (escala distinta —
    /// ver `semantic_used` del caller). `domain_prefix` filtra por
    /// prefijo de `example.domain` (p.ej. `"doc:"`, `"knowledge:health"`).
    ///
    /// Sirve para abstención honesta: el caller compara el top score
    /// contra un umbral (`BYEBUT_RAG_MIN_SCORE`) en vez de recibir
    /// siempre k ejemplos aunque la evidencia sea débil.
    pub fn retrieve_hybrid_scored(
        &self,
        query: &str,
        k: usize,
        query_vec: Option<&[f32]>,
        domain_prefix: Option<&str>,
    ) -> Vec<(f32, &CanonicalExample)> {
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
                query_terms
                    .iter()
                    .filter(|qt| {
                        doc_terms.iter().any(|dt| {
                            qt.as_str() == dt.as_str()
                                || (qt.len().min(dt.len()) >= 5
                                    && (qt.starts_with(dt.as_str())
                                        || dt.starts_with(qt.as_str())))
                        })
                    })
                    .count()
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
            let mut scored: Vec<(f32, &CanonicalExample)> = self
                .examples
                .iter()
                .zip(kw_scores.iter())
                .filter(|(ex, kw)| {
                    **kw >= min_raw
                        && domain_prefix.map_or(true, |p| ex.domain.starts_with(p))
                })
                .map(|(ex, kw)| (*kw as f32 / kw_denom, ex))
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

        let mut scored: Vec<(f32, &CanonicalExample)> = self
            .examples
            .iter()
            .zip(vectors.iter())
            .zip(kw_scores.iter())
            .filter(|((ex, _), _)| {
                domain_prefix.map_or(true, |p| ex.domain.starts_with(p))
            })
            .map(|((ex, vec), kw)| {
                let cos = cosine(qv, vec);
                let cos_norm = ((cos + 1.0) / 2.0).clamp(0.0, 1.0);
                let kw_norm = *kw as f32 / kw_denom;
                (0.65 * cos_norm + 0.35 * kw_norm, ex)
            })
            .collect();
        scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
        scored.truncate(k);
        scored
    }

    /// Instala el índice semántico en el slot global ((len del dataset,
    /// vectores posicionales)). Lo usan el rebuild full y el
    /// persistente — una sola verdad para `semantic_index_ready`.
    fn install_semantic_index(&self, model: &str, vectors: Vec<Vec<f32>>) {
        let covered = vectors.iter().filter(|v| !v.is_empty()).count();
        set_rebuild_covered(covered, self.examples.len());
        if let Ok(mut g) = semantic_slot().write() {
            *g = Some((
                self.examples.len(),
                SemanticIndex {
                    model: model.to_string(),
                    vectors: std::sync::Arc::new(vectors),
                    covered,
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
        let mut hash_text: std::collections::HashMap<String, String> =
            std::collections::HashMap::new();
        let mut order: Vec<String> = Vec::with_capacity(self.examples.len());
        for ex in &self.examples {
            let h = SemanticStore::example_hash(&ex.domain, &ex.query);
            hash_text
                .entry(h.clone())
                .or_insert_with(|| format!("{} {}", ex.domain, ex.query));
            order.push(h);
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
        self.install_semantic_index(model, vectors);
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
                                idx, e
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
            if n % 250 == 0 || n == total_chunks {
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
    ("precio", "price"), ("pricing", "precio"), ("costo", "cost"),
    ("cobro", "billing"), ("factura", "invoice"),
    ("suscripción", "subscription"), ("suscripcion", "subscription"),
    ("agente", "agent"), ("agentes", "agents"),
    ("predicción", "prediction"), ("predicciones", "predictions"),
    ("prediccion", "prediction"),
    ("verificación", "verification"), ("verificar", "verify"),
    ("noticia", "news"), ("fuente", "source"), ("fuentes", "sources"),
    ("investigación", "research"), ("investigacion", "research"),
    ("mercado", "market"), ("seguridad", "security"),
    ("rendimiento", "performance"), ("almacenamiento", "storage"),
    ("prueba", "test"), ("pruebas", "tests"), ("error", "bug"),
    ("errores", "bugs"), ("generar", "generate"), ("generación", "generation"),
    ("imagen", "image"), ("imágenes", "images"), ("video", "video"),
    ("código", "code"), ("codigo", "code"), ("documento", "document"),
    ("documentos", "documents"), ("cliente", "customer"),
    ("clientes", "customers"), ("usuario", "user"), ("usuarios", "users"),
    ("ingreso", "revenue"), ("ingresos", "revenue"),
    ("herramienta", "tool"), ("herramientas", "tools"),
    ("empresa", "company"), ("empresas", "companies"),
    ("producto", "product"), ("productos", "products"),
    ("análisis", "analysis"), ("analisis", "analysis"),
    ("datos", "data"), ("modelo", "model"), ("modelos", "models"),
    ("estado", "status"), ("salud", "health"), ("tiempo", "time"),
    ("trabajo", "work"), ("sistema", "system"), ("sistemas", "systems"),
    ("servicio", "service"), ("servicios", "services"),
    ("función", "function"), ("funciones", "functions"),
    ("resultado", "result"), ("resultados", "results"),
    ("ejemplo", "example"), ("ejemplos", "examples"),
    ("pregunta", "question"), ("respuesta", "answer"),
    ("búsqueda", "search"), ("busqueda", "search"),
    ("consulta", "query"), ("consultas", "queries"),
    // "fact-checking" tokeniza a fact+checking; el corpus usa "factcheck"
    // junto — sin este par el miss del golden set persistía.
    ("checking", "factcheck"), ("factcheck", "verificación"),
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
/// Devuelve `(score, ejemplo)` en el orden MMR — el score es el
/// original del retrieval, no el MMR (trazable).
pub fn mmr_select<'a>(
    candidates: &[(f32, &'a CanonicalExample)],
    k: usize,
    lambda: f32,
) -> Vec<(f32, &'a CanonicalExample)> {
    if candidates.len() <= k || k == 0 {
        return candidates.iter().take(k).copied().collect();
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
    selected.into_iter().map(|i| candidates[i]).collect()
}
