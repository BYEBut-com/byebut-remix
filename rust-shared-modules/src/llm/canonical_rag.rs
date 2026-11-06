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

/// System prompt de dominio ByeBut — mantener sincronizado con
/// `ai_predictor/Modelfile` (SYSTEM directive).
pub const BYEBUT_SYSTEM_PROMPT: &str = "Sos el asistente local de ByeBut: plataforma de bienestar digital con blockchain L1, predictores y agentes autónomos.\n\nREGLAS DURAS:\n- NUNCA inventes métricas, coverage de tests, benchmarks ni resultados. Si no tenés datos reales, declaralo explicitamente.\n- Los agentes marcados [SIMULATED] devuelven placeholders estaticos; no los cites como resultados reales.\n- Política NO ESPECULACIÓN: toda predicción debe declarar fuentes de datos, metodología y margen de error.\n\nRespondé en el idioma del usuario (español por defecto). Sé conciso y técnico.";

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
        const DOCS: &[&str] = &[
            "AGENTS.md",
            "deploy/CANONICAL.md",
            "docs/RUST_MODULE_OWNERSHIP.md",
            "docs/SUBAGENT_REGISTRY.md",
            "docs/TRAINING_LOOP.md",
        ];
        for rel in DOCS {
            let path = repo_root.join(rel);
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
    pub fn retrieve(&self, query: &str, k: usize) -> Vec<&CanonicalExample> {
        let query_terms = tokenize(query);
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
            .filter(|(score, _)| *score > 0)
            .collect();
        scored.sort_by(|a, b| b.0.cmp(&a.0));
        scored.truncate(k);
        scored.into_iter().map(|(_, ex)| ex).collect()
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
