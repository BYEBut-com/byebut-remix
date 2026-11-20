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
}

/// Dataset canónico indexado en memoria.
#[derive(Debug, Default)]
pub struct CanonicalDataset {
    examples: Vec<CanonicalExample>,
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
        for file in &files {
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
                // Schema 1: SFT {input.query, expected_output}
                if let (Some(input), Some(output)) = (&record.input, &record.expected_output)
                {
                    if let (Some(query), false) = (input.query.as_ref(), output.is_null()) {
                        examples.push(CanonicalExample {
                            domain: record.domain.clone().unwrap_or_else(|| "general".into()),
                            source_file: file
                                .file_name()
                                .unwrap_or_default()
                                .to_string_lossy()
                                .to_string(),
                            query: query.clone(),
                            output: serde_json::to_string(output).unwrap_or_default(),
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
                        });
                    }
                }
            }
        }

        Ok(Self { examples })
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
    pub fn retrieve(&self, query: &str, k: usize) -> Vec<&CanonicalExample> {
        let query_terms = tokenize(query);
        let min_score = if query_terms.len() >= 3 { 2 } else { 1 };
        let mut scored: Vec<(usize, &CanonicalExample)> = self
            .examples
            .iter()
            .map(|ex| {
                let doc_terms = tokenize(&format!("{} {}", ex.domain, ex.query));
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

    /// ¿El índice semántico en memoria cubre todos los ejemplos actuales?
    pub fn semantic_index_ready(&self) -> bool {
        semantic_slot()
            .read()
            .map(|g| g.as_ref().is_some_and(|(len, _)| *len == self.examples.len()))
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
        let query_terms = tokenize(query);
        let kw_scores: Vec<usize> = self
            .examples
            .iter()
            .map(|ex| {
                let doc_terms = tokenize(&format!("{} {}", ex.domain, ex.query));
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
        let n = vectors.len();
        *semantic_slot().write().map_err(|e| e.to_string())? =
            Some((self.examples.len(), SemanticIndex { model: model.to_string(), vectors }));
        Ok(n)
    }

    /// Formatear ejemplos como bloque few-shot para el prompt.
    pub fn format_few_shot(&self, examples: &[&CanonicalExample]) -> String {
        if examples.is_empty() {
            return String::new();
        }
        let mut out = String::from("Ejemplos relevantes del dataset canónico ByeBut:\n\n");
        for ex in examples {
            out.push_str(&format!(
                "P: {}\nR ({}): {}\n\n",
                ex.query, ex.domain, ex.output
            ));
        }
        out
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
    vectors: Vec<Vec<f32>>,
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

fn cosine(a: &[f32], b: &[f32]) -> f32 {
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
}
