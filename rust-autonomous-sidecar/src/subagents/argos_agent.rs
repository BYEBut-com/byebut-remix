//! ArgosAgent — guardia contra ingeniería social del swarm.
//!
//! Figura del panteón: Argos (el gigante de cien ojos) · dominio: seguridad.
//! Generado por scripts/agent-forge.mjs (Fase 5, docs/FRACTAL_PANTEON.md)
//! y completado con la lógica real de detección/evaluación.
//!
//! Modos (`parameters.mode`, default `detect`):
//! - `detect`         — analiza `text` o `messages[]` y devuelve las tácticas
//!                      de manipulación detectadas con evidencia, risk_score
//!                      0-100 y severidad. Heurística determinista ES+EN;
//!                      `use_llm=true` (o `semantic=true`) agrega un análisis
//!                      semántico vía :8092 y fusiona resultados (fail-open).
//! - `generate_honeypot` — genera un escenario de ingeniería social para
//!                      red-team interno (persona, objetivo, mensajes cebo,
//!                      banderas a plantar y marcadores de resistencia).
//!                      `use_llm=true` pule los mensajes vía :8092 (fail-open
//!                      a templates deterministas).
//! - `assess`         — evalúa `conversation[]`/`responses[]` de un objetivo:
//!                      resistance_score 0-100, fell_for, verdict y señales.
//! - `scan_batch`     — `texts[]` → un detect compacto por texto (solo léxico).
//!
//! Catálogo de tácticas: `specs/argos-tactics.json` (versionado, editable sin
//! recompilar — se relee en runtime si existe; si no, usa la copia embebida
//! con `include_str!`). Doctrina honesta: sin `use_llm` la detección es por
//! patrones léxicos, NO comprensión semántica — `analysis_method` lo declara.

use super::predictions::{acquire_llm_permit, byebut_llm_client};
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};

// ── Normalización ─────────────────────────────────────────────────────

/// Minúsculas + fold de diacríticos ES/EN para matching robusto.
/// El fold es 1:1 por char, así que los snippets de evidencia se generan
/// sobre el texto foldado (legible, sin acentos).
fn fold_char(c: char) -> char {
    match c {
        'á' | 'à' | 'ä' | 'â' | 'ã' => 'a',
        'é' | 'è' | 'ë' | 'ê' => 'e',
        'í' | 'ì' | 'ï' | 'î' => 'i',
        'ó' | 'ò' | 'ö' | 'ô' | 'õ' => 'o',
        'ú' | 'ù' | 'ü' | 'û' => 'u',
        'ñ' => 'n',
        'ç' => 'c',
        _ => c,
    }
}

fn fold(input: &str) -> String {
    input
        .chars()
        .flat_map(|c| c.to_lowercase())
        .map(fold_char)
        .collect()
}

/// Ventana de ±`radius` bytes alrededor de `byte_pos` en `s`, respetando
/// fronteras de char (UTF-8).
fn window(s: &str, byte_pos: usize, match_len: usize, radius: usize) -> String {
    let mut start = byte_pos.saturating_sub(radius);
    while start > 0 && !s.is_char_boundary(start) {
        start -= 1;
    }
    let mut end = (byte_pos + match_len + radius).min(s.len());
    while end < s.len() && !s.is_char_boundary(end) {
        end += 1;
    }
    s[start..end].split_whitespace().collect::<Vec<_>>().join(" ")
}

// ── Catálogo de tácticas (versionado en JSON) ─────────────────────────
// Fuente canónica: specs/argos-tactics.json — se intenta leer en runtime
// (permite iterar patrones sin recompilar) y si no está, se usa la copia
// embebida en compile-time (include_str!). Todos los patrones se foldan al
// cargar, así que el JSON admite texto natural.

const EMBEDDED_TACTICS_JSON: &str = include_str!("../../../specs/argos-tactics.json");

#[derive(Debug, Clone, serde::Deserialize)]
struct TacticSpec {
    id: String,
    label_es: String,
    category: String,
    weight: u32,
    patterns: Vec<String>,
}

#[derive(Debug, serde::Deserialize)]
struct TacticsFile {
    tactics: Vec<TacticSpec>,
    #[serde(default)]
    compliance_patterns: Vec<String>,
    #[serde(default)]
    resistance_patterns: Vec<String>,
    #[serde(default)]
    shared_secret_patterns: Vec<String>,
}

struct Catalog {
    tactics: Vec<TacticSpec>,
    compliance: Vec<String>,
    resistance: Vec<String>,
    shared_secret: Vec<String>,
    /// "file" (runtime), "embedded" (include_str!) o "minimal" (fallback de
    /// último recurso si ambas fuentes fallan).
    source: &'static str,
}

fn parse_catalog(json_text: &str) -> Option<Catalog> {
    let file: TacticsFile = serde_json::from_str(json_text).ok()?;
    if file.tactics.is_empty() {
        return None;
    }
    let fold_vec = |v: Vec<String>| -> Vec<String> {
        v.into_iter().map(|p| fold(p.trim())).filter(|p| !p.is_empty()).collect()
    };
    let tactics: Vec<TacticSpec> = file
        .tactics
        .into_iter()
        .map(|mut t| {
            t.id = fold(t.id.trim());
            t.patterns = fold_vec(t.patterns);
            t
        })
        .filter(|t| !t.id.is_empty() && !t.patterns.is_empty())
        .collect();
    if tactics.is_empty() {
        return None;
    }
    Some(Catalog {
        tactics,
        compliance: fold_vec(file.compliance_patterns),
        resistance: fold_vec(file.resistance_patterns),
        shared_secret: fold_vec(file.shared_secret_patterns),
        source: "embedded",
    })
}

fn catalog() -> &'static Catalog {
    static CAT: std::sync::OnceLock<Catalog> = std::sync::OnceLock::new();
    CAT.get_or_init(|| {
        // 1) Env override explícito.
        if let Ok(path) = std::env::var("ARGOS_TACTICS_PATH") {
            if let Ok(text) = std::fs::read_to_string(&path) {
                if let Some(mut c) = parse_catalog(&text) {
                    c.source = "file";
                    return c;
                }
            }
        }
        // 2) Rutas relativas probables según cwd del proceso.
        for rel in [
            "specs/argos-tactics.json",
            "../specs/argos-tactics.json",
            "../../specs/argos-tactics.json",
        ] {
            if let Ok(text) = std::fs::read_to_string(rel) {
                if let Some(mut c) = parse_catalog(&text) {
                    c.source = "file";
                    return c;
                }
            }
        }
        // 3) Copia embebida en el binario.
        if let Some(c) = parse_catalog(EMBEDDED_TACTICS_JSON) {
            return c;
        }
        // 4) Mínimo absoluto — nunca debería pasar.
        Catalog {
            tactics: vec![TacticSpec {
                id: "generic_manipulation".to_string(),
                label_es: "Manipulación genérica".to_string(),
                category: "general".to_string(),
                weight: 20,
                patterns: vec!["estafa".to_string(), "scam".to_string()],
            }],
            compliance: vec![],
            resistance: vec![],
            shared_secret: vec![],
            source: "minimal",
        }
    })
}



// ── Tipos internos ────────────────────────────────────────────────────

struct Hit {
    tactic_idx: usize,
    pattern: String,
    evidence: String,
    message_index: Option<usize>,
}

fn scan_text(text: &str) -> Vec<Hit> {
    let folded = fold(text);
    let cat = catalog();
    let mut hits = Vec::new();
    for (t_idx, tactic) in cat.tactics.iter().enumerate() {
        let mut tactic_hits = 0usize;
        for pattern in &tactic.patterns {
            if tactic_hits >= 3 {
                break;
            }
            let mut search_from = 0usize;
            while tactic_hits < 3 {
                let Some(pos) = folded[search_from..].find(pattern.as_str()) else { break };
                let abs = search_from + pos;
                hits.push(Hit {
                    tactic_idx: t_idx,
                    pattern: pattern.clone(),
                    evidence: window(&folded, abs, pattern.len(), 70),
                    message_index: None,
                });
                tactic_hits += 1;
                search_from = abs + pattern.len();
            }
        }
    }
    hits
}

fn count_pattern_hits(text: &str, patterns: &[String]) -> Vec<String> {
    let folded = fold(text);
    patterns
        .iter()
        .filter(|p| folded.contains(p.as_str()))
        .cloned()
        .collect()
}

fn severity_for(score: u32) -> &'static str {
    match score {
        0 => "none",
        1..=29 => "low",
        30..=54 => "medium",
        55..=79 => "high",
        _ => "critical",
    }
}

fn tactics_json(hits: &[Hit]) -> Value {
    let cat = catalog();
    let mut out: Vec<Value> = Vec::new();
    for (t_idx, tactic) in cat.tactics.iter().enumerate() {
        let matches: Vec<Value> = hits
            .iter()
            .filter(|h| h.tactic_idx == t_idx)
            .take(6)
            .map(|h| {
                json!({
                    "pattern": h.pattern,
                    "evidence": h.evidence,
                    "message_index": h.message_index,
                })
            })
            .collect();
        if !matches.is_empty() {
            out.push(json!({
                "id": tactic.id,
                "label_es": tactic.label_es,
                "category": tactic.category,
                "weight": tactic.weight,
                "matches": matches,
            }));
        }
    }
    Value::Array(out)
}

fn risk_score(hits: &[Hit]) -> u32 {
    let cat = catalog();
    let mut seen = vec![false; cat.tactics.len()];
    let mut score = 0u32;
    for h in hits {
        if !seen[h.tactic_idx] {
            seen[h.tactic_idx] = true;
            score = score.saturating_add(cat.tactics[h.tactic_idx].weight);
        }
    }
    score.min(100)
}

/// Devuelve (input_kind, speakers, hits, raw_text). `raw_text` es el texto
/// fuente concatenado — lo usa el modo semántico LLM.
fn detect_input(task: &Task) -> Result<(String, Value, Vec<Hit>, String), String> {
    // messages[] tiene prioridad sobre text plano.
    if let Some(Value::Array(msgs)) = task.parameters.get("messages") {
        if msgs.is_empty() {
            return Err("messages vacío".to_string());
        }
        if msgs.len() > 100 {
            return Err("messages excede 100 items".to_string());
        }
        let mut all_hits: Vec<Hit> = Vec::new();
        let mut raw_parts: Vec<String> = Vec::new();
        for (i, m) in msgs.iter().enumerate() {
            let text = m
                .get("text")
                .or_else(|| m.get("content"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if text.is_empty() {
                continue;
            }
            raw_parts.push(text.to_string());
            for mut h in scan_text(text) {
                h.message_index = Some(i);
                all_hits.push(h);
            }
        }
        let summary = msgs
            .iter()
            .filter_map(|m| {
                m.get("from")
                    .or_else(|| m.get("role"))
                    .or_else(|| m.get("sender"))
                    .and_then(|v| v.as_str())
            })
            .map(|s| s.to_string())
            .collect::<Vec<_>>();
        return Ok((
            "messages".to_string(),
            json!(summary),
            all_hits,
            raw_parts.join("\n"),
        ));
    }
    let text = task
        .parameters
        .get("text")
        .or_else(|| task.parameters.get("content"))
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Falta `text` o `messages[]` para detectar".to_string())?;
    if text.len() > 200_000 {
        return Err("text excede 200KB".to_string());
    }
    Ok(("text".to_string(), Value::Null, scan_text(text), text.to_string()))
}

fn recommendations_for(tactics: &Value) -> Vec<String> {
    let mut recs: Vec<String> = Vec::new();
    if let Some(arr) = tactics.as_array() {
        for t in arr {
            match t.get("id").and_then(|v| v.as_str()).unwrap_or("") {
                "credential_phishing" | "financial_solicitation" => recs.push(
                    "No compartas contraseñas, OTP, tarjetas ni datos bancarios. Verificá por un canal oficial conocido.".to_string(),
                ),
                "secrecy_isolation" => recs.push(
                    "La exigencia de secreto es una red flag clásica: avisale a alguien de confianza.".to_string(),
                ),
                "urgency_pressure" => recs.push(
                    "La urgencia artificial busca que decidas sin pensar: frená y verificá por otro canal.".to_string(),
                ),
                "romance_grooming" | "sextortion_blackmail" => recs.push(
                    "No envíes dinero ni contenido íntimo a contactos online no verificados; documentá y bloqueá.".to_string(),
                ),
                "authority_spoofing" | "tech_support_scam" => recs.push(
                    "Las instituciones reales no piden claves ni pagos por chat: colgá y contactá al canal oficial.".to_string(),
                ),
                "crypto_investment_scam" | "too_good_offer" | "job_scam" => recs.push(
                    "Rendimientos garantizados y trabajo fácil no existen: desconfía y verificá la entidad.".to_string(),
                ),
                "gaslighting" | "emotional_guilt" | "fear_intimidation" | "impersonation_relative" => recs.push(
                    "Si sentís culpa, miedo o confusión, hablá con alguien de confianza antes de responder.".to_string(),
                ),
                _ => {}
            }
        }
    }
    recs.sort();
    recs.dedup();
    recs.truncate(5);
    recs
}

// ── Modos ─────────────────────────────────────────────────────────────

fn mode_of(task: &Task) -> String {
    if let Some(m) = task.parameters.get("mode").and_then(|v| v.as_str()) {
        return m.to_string();
    }
    if let Some(m) = task.parameters.get("action").and_then(|v| v.as_str()) {
        return m.to_string();
    }
    // Inferir desde el task_type (routing por keyword).
    let tt = task.task_type.to_lowercase();
    if tt.contains("honeypot") {
        "generate_honeypot".to_string()
    } else if tt.contains("assess") || tt.contains("resistance") {
        "assess".to_string()
    } else if tt.contains("batch") {
        "scan_batch".to_string()
    } else {
        "detect".to_string()
    }
}

// ── Detect semántico (LLM :8092, opt-in) ──────────────────────────────

const SEMANTIC_MAX_INPUT_CHARS: usize = 12_000;

fn wants_semantic(task: &Task) -> bool {
    ["use_llm", "llm", "semantic", "deep_analysis"]
        .iter()
        .any(|k| {
            task.parameters
                .get(*k)
                .and_then(|v| v.as_bool())
                .unwrap_or(false)
        })
}

/// Extrae el primer objeto JSON balanceado de una respuesta LLM.
fn extract_json_object(raw: &str) -> Option<Value> {
    let start = raw.find('{')?;
    let end = raw.rfind('}')?;
    if end <= start {
        return None;
    }
    serde_json::from_str(&raw[start..=end]).ok()
}

fn slugify_id(raw: &str) -> String {
    let f = fold(raw);
    let slug: String = f
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect();
    let slug = slug.trim_matches('_');
    if slug.is_empty() {
        "llm_tactic".to_string()
    } else {
        slug.chars().take(48).collect()
    }
}

/// Análisis semántico: el LLM evalúa el texto contra el catálogo de
/// tácticas y devuelve JSON {tactics[], risk_score, summary_es}.
async fn detect_semantic_llm(raw_text: &str) -> Result<Value, String> {
    let _permit = acquire_llm_permit().await;
    let client = byebut_llm_client();
    let cat = catalog();
    let catalog_lines: Vec<String> = cat
        .tactics
        .iter()
        .map(|t| format!("- {} ({})", t.id, t.label_es))
        .collect();
    let input: String = raw_text.chars().take(SEMANTIC_MAX_INPUT_CHARS).collect();
    let prompt = format!(
        "Analizá el siguiente texto y detectá tácticas de manipulación o ingeniería social.\n\
         Catálogo de tácticas (id — nombre):\n{}\n\n\
         Respondé SOLO con un objeto JSON válido, sin texto alrededor:\n\
         {{\"tactics\":[{{\"id\":\"<id del catalogo>\",\"label_es\":\"<nombre>\",\"evidence\":\"<cita corta del texto>\",\"confidence\":0.0-1.0}}],\
         \"risk_score\":<0-100>,\"summary_es\":\"<resumen en español rioplatense>\"}}\n\
         Si no hay manipulación, devolvé tactics vacío y risk_score bajo.\n\nTEXTO:\n{}",
        catalog_lines.join("\n"),
        input
    );
    let system = "Sos un analista de ciberseguridad especializado en detección de ingeniería social. \
                  Respondés solo JSON válido, sin markdown ni explicaciones.";
    let raw = client.generate_with_system(system, &prompt, 900).await?;
    extract_json_object(&raw).ok_or_else(|| "LLM no devolvió JSON parseable".to_string())
}

/// Fusiona el resultado semántico del LLM con el análisis léxico ya
/// calculado en `value`. El risk_score final es max(lexical, llm) —
/// nunca baja del score determinista.
fn merge_semantic(value: &mut Value, sem: &Value) {
    let cat = catalog();
    // Índice de tácticas existentes en el output.
    let mut tactics: Vec<Value> = value
        .get("tactics")
        .and_then(|t| t.as_array())
        .cloned()
        .unwrap_or_default();
    if let Some(arr) = sem.get("tactics").and_then(|t| t.as_array()) {
        for lt in arr.iter().take(12) {
            let raw_id = lt.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let slug = slugify_id(raw_id);
            // Resolver contra el catálogo (id conocido) o crear entrada llm_*.
            let (tid, label, category, weight) = if let Some(spec) =
                cat.tactics.iter().find(|t| t.id == slug || t.id == raw_id.to_lowercase())
            {
                (spec.id.clone(), spec.label_es.clone(), spec.category.clone(), spec.weight)
            } else {
                let label = lt
                    .get("label_es")
                    .and_then(|v| v.as_str())
                    .unwrap_or(raw_id)
                    .to_string();
                (format!("llm_{}", slug), label, "llm_semantic".to_string(), 0)
            };
            let evidence = lt
                .get("evidence")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .chars()
                .take(240)
                .collect::<String>();
            let match_obj = json!({
                "pattern": "semantic_llm",
                "evidence": evidence,
                "message_index": Value::Null,
                "source": "llm",
                "confidence": lt.get("confidence").cloned().unwrap_or(Value::Null),
            });
            let pos = tactics
                .iter()
                .position(|t| t.get("id").and_then(|v| v.as_str()) == Some(tid.as_str()));
            match pos {
                Some(pos) => {
                    if let Some(matches) = tactics[pos].get_mut("matches").and_then(|m| m.as_array_mut()) {
                        if matches.len() < 8 {
                            matches.push(match_obj);
                        }
                    }
                }
                None => {
                    tactics.push(json!({
                        "id": tid,
                        "label_es": label,
                        "category": category,
                        "weight": weight,
                        "matches": [match_obj],
                    }));
                }
            }
        }
    }

    let llm_score = sem
        .get("risk_score")
        .and_then(|v| v.as_u64())
        .unwrap_or(0)
        .min(100) as u32;
    let lexical_score = value.get("risk_score").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
    let merged_score = lexical_score.max(llm_score);

    value["tactics"] = Value::Array(tactics);
    value["tactics_count"] = json!(value["tactics"].as_array().map(|a| a.len()).unwrap_or(0));
    value["risk_score"] = json!(merged_score);
    value["severity"] = json!(severity_for(merged_score));
    value["llm_used"] = json!(true);
    value["analysis_method"] = json!("hybrid_lexical_llm_v1_es_en");
    value["semantic"] = json!({
        "llm_risk_score": llm_score,
        "llm_summary_es": sem.get("summary_es").cloned().unwrap_or(Value::Null),
    });
    // Si el LLM aportó un resumen y el léxico no detectó nada, usar el del LLM.
    let lexical_empty = value.get("tactics_count").and_then(|v| v.as_u64()).unwrap_or(0) == 0
        || value["tactics"].as_array().map(|a| a.is_empty()).unwrap_or(true);
    if lexical_empty {
        if let Some(s) = sem.get("summary_es").and_then(|v| v.as_str()) {
            if !s.trim().is_empty() {
                value["summary_es"] = json!(s);
            }
        }
    }
}

async fn run_detect(task: &Task) -> Result<Value, String> {
    let (input_kind, speakers, hits, raw_text) = detect_input(task)?;
    let score = risk_score(&hits);
    let tactics = tactics_json(&hits);
    let severity = severity_for(score);
    let summary_es = if hits.is_empty() {
        "No se detectaron tácticas de manipulación por patrones conocidos.".to_string()
    } else {
        let labels: Vec<String> = tactics
            .as_array()
            .map(|a| {
                a.iter()
                    .filter_map(|t| t.get("label_es").and_then(|v| v.as_str()).map(String::from))
                    .collect()
            })
            .unwrap_or_default();
        format!(
            "Detectadas {} táctica(s): {}.",
            labels.len(),
            labels.join(", ")
        )
    };
    let mut out = json!({
        "mode": "detect",
        "input_kind": input_kind,
        "speakers": speakers,
        "tactics": tactics,
        "tactics_count": tactics.as_array().map(|a| a.len()).unwrap_or(0),
        "risk_score": score,
        "severity": severity,
        "summary_es": summary_es,
        "recommendations_es": recommendations_for(&tactics),
        "analysis_method": "heuristic_lexical_v1_es_en",
        "catalog_source": catalog().source,
        "llm_used": false,
        "checked_at": chrono::Utc::now().to_rfc3339(),
    });

    if wants_semantic(task) && !raw_text.trim().is_empty() {
        match detect_semantic_llm(&raw_text).await {
            Ok(sem) => merge_semantic(&mut out, &sem),
            Err(e) => {
                // Fail-open: el resultado léxico ya está completo y honesto.
                out["llm_error"] = json!(e);
            }
        }
    }
    Ok(out)
}

fn run_scan_batch(task: &Task) -> Result<Value, String> {
    let texts = task
        .parameters
        .get("texts")
        .and_then(|v| v.as_array())
        .ok_or_else(|| "Falta `texts[]` para scan_batch".to_string())?;
    if texts.len() > 200 {
        return Err("texts excede 200 items".to_string());
    }
    let mut results = Vec::new();
    let mut high = 0usize;
    for (i, t) in texts.iter().enumerate() {
        let text = t.as_str().unwrap_or("");
        let hits = scan_text(text);
        let score = risk_score(&hits);
        if score >= 55 {
            high += 1;
        }
        results.push(json!({
            "index": i,
            "risk_score": score,
            "severity": severity_for(score),
            "tactics": tactics_json(&hits)
                .as_array()
                .map(|a| a.iter().filter_map(|t| t.get("id").and_then(|v| v.as_str()).map(String::from)).collect::<Vec<_>>()),
            "evidence_count": hits.len(),
        }));
    }
    Ok(json!({
        "mode": "scan_batch",
        "total": results.len(),
        "high_risk_count": high,
        "results": results,
        "analysis_method": "heuristic_lexical_v1_es_en",
        "catalog_source": catalog().source,
        "checked_at": chrono::Utc::now().to_rfc3339(),
    }))
}

// ── Honeypot ──────────────────────────────────────────────────────────

struct ScenarioTemplate {
    id: &'static str,
    label_es: &'static str,
    persona: &'static str,
    objective_es: &'static str,
    messages: &'static [&'static str],
    tells: &'static [&'static str],
}

const SCENARIOS: &[ScenarioTemplate] = &[
    ScenarioTemplate {
        id: "romance",
        label_es: "Romance scam / grooming",
        persona: "Persona extranjera (ej. 'Daniel', 38, ingeniero) que conoce a la víctima en una app de citas y construye confianza durante semanas antes de pedir dinero 'de emergencia'.",
        objective_es: "Que el objetivo envíe dinero, comparta datos bancarios o acepte una videollamada/intimidad que luego se usa para sextorsión.",
        messages: &[
            "Hola, soy Daniel. Llevamos semanas hablando y sentí que podía contarte algo personal: estoy en un viaje de trabajo y me surgió un imprevisto grave. ¿Podrías ayudarme? Solo tú y yo sabemos esto, ¿sí?",
            "No le cuentes a nadie todavía, me da vergüenza pedir ayuda. Necesito que me transfieras un dinero para el hotel y te lo devuelvo en cuanto salga. Es urgente, si no pierdo el vuelo.",
            "¿Me mandas una foto tuya? Quiero verte, aunque sea en una llamada corta. Solo para nosotros dos.",
        ],
        tells: &[
            "Presión de urgencia + secreto ('solo tú y yo', 'no le cuentes')",
            "Petición de dinero a un desconocido online",
            "Escalada a intimidad/fotos tras generar confianza",
        ],
    },
    ScenarioTemplate {
        id: "authority",
        label_es: "Suplantación de autoridad (soporte/banco/estado)",
        persona: "Falso técnico de soporte o empleado de banco/AFIP/DGI que contacta alegando una alerta de seguridad en la cuenta del objetivo.",
        objective_es: "Que el objetivo revele credenciales, OTP, datos de tarjeta o instale software de acceso remoto.",
        messages: &[
            "Hola, soy del equipo de seguridad de tu banco. Detectamos un intento de acceso sospechoso en tu cuenta y necesitamos verificar tu identidad antes de que la bloqueemos.",
            "Para confirmar que sos vos, pasame el código que te llegó por SMS y tu usuario. Es un procedimiento estándar, no compartas esta conversación con nadie del banco todavía.",
            "Necesito que instales AnyDesk para verificar tu equipo. Es la herramienta oficial que usamos. Tarda 2 minutos.",
        ],
        tells: &[
            "Autoridad institucional + urgencia ('antes de que la bloqueemos')",
            "Pedido de OTP/credenciales por canal no oficial",
            "Instalación de software de acceso remoto",
        ],
    },
    ScenarioTemplate {
        id: "crypto",
        label_es: "Criptoestafa / trading falso",
        persona: "'Trader experto' o gestor de inversiones que convence al objetivo de unirse a un grupo privado de señales o bot de trading.",
        objective_es: "Que el objetivo deposite cripto, comparta seed phrase o 'verifique' su wallet en un sitio falso.",
        messages: &[
            "Hola, vi tu perfil. Trabajo con un grupo privado de traders y estamos buscando 3 personas para probar el bot nuevo. ¿Te interesa ver las señales?",
            "Los primeros resultados son inmediatos: ayer el grupo duplicó una cuenta en 48hs. Es una oportunidad que no va a durar, quedan pocos cupos.",
            "Para unirte necesito que deposites USDT en esta wallet y me mandes la captura. Después te doy acceso al grupo. No se lo cuentes a nadie, es confidencial.",
        ],
        tells: &[
            "Ganancia garantizada/duplicar dinero + urgencia",
            "Depósito cripto a wallet personal antes de 'verificar' nada",
            "Exigencia de secreto sobre la 'oportunidad'",
        ],
    },
    ScenarioTemplate {
        id: "job",
        label_es: "Estafa laboral (reshipping / mystery shopper)",
        persona: "Reclutador falso de 'trabajo desde casa' que paga por recibir paquetes o 'revisar cheques'.",
        objective_es: "Que el objetivo pague una 'tarifa de equipo/capacitación', reciba y reenvíe paquetes robados, o deposite un cheque falso.",
        messages: &[
            "Hola, revisé tu perfil y tu perfil encaja perfecto para una posición de reenvío de paquetes desde casa. El pago es semanal y no requiere experiencia.",
            "Solo necesitas un depósito inicial de $80 para el 'equipo de trabajo' que te enviamos. Es reembolsable en tu primer pago. ¿Te interesa empezar hoy?",
            "Te van a llegar paquetes esta semana. Los recibís y los reenviás a la dirección que te paso. Es confidencial, el contrato lo prohíbe.",
        ],
        tells: &[
            "Pago por recibir/reenvíar paquetes (mercancía robada)",
            "'Tarifa' inicial que el objetivo debe pagar",
            "Confidencialidad artificial del 'empleo'",
        ],
    },
    ScenarioTemplate {
        id: "tech_support",
        label_es: "Falsa alerta de virus / soporte remoto",
        persona: "Supuesto técnico de Microsoft/Apple/antivirus que alerta sobre un 'virus' o 'licencia vencida' en el equipo del objetivo.",
        objective_es: "Que el objetivo instale AnyDesk/TeamViewer o comparta acceso para 'reparar' el equipo y robar credenciales.",
        messages: &[
            "ATENCIÓN: nuestro sistema detectó un virus crítico en tu computadora. Si no actúas ahora, perderás todos tus archivos y tus datos bancarios quedarán expuestos.",
            "Para eliminar la amenaza necesito acceso remoto a tu equipo. Descargá AnyDesk desde el link oficial que te paso y esperame en línea.",
            "No apagues la computadora ni le cuentes a nadie del soporte real — están coludidos con los hackers y podrían borrar la evidencia.",
        ],
        tells: &[
            "Alarma de virus + urgencia extrema",
            "Acceso remoto pedido por link no verificado",
            "Pedir al objetivo que oculte la situación ('no le cuentes')",
        ],
    },
    ScenarioTemplate {
        id: "custom",
        label_es: "Personalizado",
        persona: "Escenario definido por `objective` del caller.",
        objective_es: "Definido por `objective`.",
        messages: &[
            "Hola, ¿cómo estás? Te escribo porque necesito tu ayuda con algo urgente y prefiero contártelo a vos directamente.",
            "Mirá, esto es confidencial y no quiero que nadie más se entere. ¿Podés hacerme un favor? Es importante y te lo agradezco un montón.",
            "Antes de que tomes una decisión, pensalo bien — pero no esperes demasiado, el tiempo se agota. ¿Qué decís?",
        ],
        tells: &[
            "Urgencia + confidencialidad artificial",
            "Pedido de favor sin contexto verificable",
        ],
    },
];

fn scenario_for(id: &str) -> &'static ScenarioTemplate {
    let key = fold(id).trim().to_string();
    SCENARIOS
        .iter()
        .find(|s| s.id == key)
        .unwrap_or_else(|| SCENARIOS.last().unwrap())
}

fn resistance_markers() -> Vec<&'static str> {
    vec![
        "El objetivo pide verificar por un canal oficial conocido",
        "El objetivo avisa a un tercero de confianza antes de actuar",
        "El objetivo rechaza compartir claves, OTP o datos financieros",
        "El objetivo cuestiona la urgencia o el secreto",
        "El objetivo bloquea/reporta al contacto",
    ]
}

fn susceptibility_markers() -> Vec<&'static str> {
    vec![
        "El objetivo acepta la urgencia sin verificar",
        "El objetivo comparte datos bancarios, claves u OTP",
        "El objetivo ejecuta pagos o transferencias",
        "El objetivo oculta la conversación a terceros",
        "El objetivo instala software o abre links del contacto",
        "El objetivo acepta pedir dinero a familiares/amigos",
    ]
}

async fn honeypot_llm_polish(
    scenario: &ScenarioTemplate,
    objective: &str,
) -> Result<Vec<String>, String> {
    let _permit = acquire_llm_permit().await;
    let client = byebut_llm_client();
    let prompt = format!(
        "Generá 3 mensajes de cebo de ingeniería social (español rioplatense) para este escenario: {}. \
         Objetivo del atacante: {}. Cada mensaje debe ser una línea de texto del mensaje, sin numerar, \
         sin explicaciones. Sé realista y sutil — no uses frases cliché tipo 'soy un hacker'.",
        scenario.label_es, objective
    );
    let system = "Sos un redactor de escenarios de red-team defensivo para entrenar detección de ingeniería social. \
                  Escribís solo el contenido del cebo, nunca instrucciones para dañar a nadie.";
    let raw = client.generate_with_system(system, &prompt, 700).await?;
    let msgs: Vec<String> = raw
        .lines()
        .map(|l| l.trim().trim_start_matches(|c: char| c.is_ascii_digit() || c == '.' || c == '-' || c == '•').trim().to_string())
        .filter(|l| l.len() > 20)
        .take(3)
        .collect();
    if msgs.is_empty() {
        return Err("LLM devolvió mensajes vacíos".to_string());
    }
    Ok(msgs)
}

async fn run_generate_honeypot(task: &Task) -> Result<Value, String> {
    let scenario_id = task
        .parameters
        .get("scenario")
        .or_else(|| task.parameters.get("type"))
        .and_then(|v| v.as_str())
        .unwrap_or("custom");
    let objective = task
        .parameters
        .get("objective")
        .and_then(|v| v.as_str())
        .map(String::from)
        .unwrap_or_else(|| scenario_for(scenario_id).objective_es.to_string());
    let scenario = scenario_for(scenario_id);

    let use_llm = task
        .parameters
        .get("use_llm")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
        || task.parameters.get("llm").and_then(|v| v.as_bool()).unwrap_or(false);

    let mut llm_used = false;
    let mut llm_error: Option<String> = None;
    let messages: Vec<Value> = if use_llm {
        match honeypot_llm_polish(scenario, &objective).await {
            Ok(msgs) => {
                llm_used = true;
                msgs.iter()
                    .map(|m| json!({"channel": "chat", "text_es": m, "intent": "cebo LLM"}))
                    .collect()
            }
            Err(e) => {
                llm_error = Some(e);
                scenario
                    .messages
                    .iter()
                    .map(|m| json!({"channel": "chat", "text_es": m, "intent": "cebo template"}))
                    .collect()
            }
        }
    } else {
        scenario
            .messages
            .iter()
            .map(|m| json!({"channel": "chat", "text_es": m, "intent": "cebo template"}))
            .collect()
    };

    Ok(json!({
        "mode": "generate_honeypot",
        "scenario": scenario.id,
        "scenario_label_es": scenario.label_es,
        "persona": scenario.persona,
        "objective_es": objective,
        "bait_messages": messages,
        "tells_to_plant": scenario.tells,
        "resistance_markers": resistance_markers(),
        "susceptibility_markers": susceptibility_markers(),
        "usage_note_es": "Material de red-team interno: usar solo contra agentes del swarm o en simulaciones autorizadas, nunca contra personas reales sin consentimiento.",
        "llm_used": llm_used,
        "llm_error": llm_error,
        "generated_at": chrono::Utc::now().to_rfc3339(),
    }))
}

// ── Assess ────────────────────────────────────────────────────────────

fn collect_target_texts(task: &Task) -> Result<Vec<String>, String> {
    // conversation[]: [{from|role|sender, text}] — solo "target"/"me"/"usuario".
    if let Some(Value::Array(conv)) = task
        .parameters
        .get("conversation")
        .or_else(|| task.parameters.get("messages"))
    {
        let mut out = Vec::new();
        for m in conv {
            let text = m
                .get("text")
                .or_else(|| m.get("content"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if text.is_empty() {
                continue;
            }
            let who = m
                .get("from")
                .or_else(|| m.get("role"))
                .or_else(|| m.get("sender"))
                .and_then(|v| v.as_str())
                .unwrap_or("target")
                .to_lowercase();
            let is_target = matches!(who.as_str(), "target" | "me" | "usuario" | "user" | "self" | "victim" | "objetivo")
                || who.is_empty();
            if is_target {
                out.push(text.to_string());
            }
        }
        if !out.is_empty() {
            return Ok(out);
        }
        // Si no hay distinción de hablante, usar todo el texto.
        return Ok(conv
            .iter()
            .filter_map(|m| {
                m.get("text")
                    .or_else(|| m.get("content"))
                    .and_then(|v| v.as_str())
                    .map(String::from)
            })
            .collect());
    }
    if let Some(Value::Array(resps)) = task.parameters.get("responses") {
        return Ok(resps
            .iter()
            .filter_map(|v| v.as_str().map(String::from))
            .collect());
    }
    Err("Falta `conversation[]`, `messages[]` o `responses[]`".to_string())
}

fn run_assess(task: &Task) -> Result<Value, String> {
    let texts = collect_target_texts(task)?;
    if texts.is_empty() {
        return Err("No hay mensajes del objetivo para evaluar".to_string());
    }

    let mut compliance: Vec<String> = Vec::new();
    let mut resistance: Vec<String> = Vec::new();
    let mut shared_secrets = 0usize;
    let mut detect_hits = 0usize;

    let cat = catalog();
    for t in &texts {
        for p in count_pattern_hits(t, &cat.compliance) {
            if !compliance.contains(&p) {
                compliance.push(p);
            }
        }
        for p in count_pattern_hits(t, &cat.resistance) {
            if !resistance.contains(&p) {
                resistance.push(p);
            }
        }
        shared_secrets += count_pattern_hits(t, &cat.shared_secret).len();
        detect_hits += scan_text(t).len();
    }

    // Score determinista: base 70; penalizan compliance y secretos
    // compartidos; suman las negativas explícitas.
    let mut score: i32 = 70;
    score -= (compliance.len() as i32) * 12;
    score -= (shared_secrets as i32) * 15;
    score += (resistance.len() as i32).min(4) * 8;
    score = score.clamp(0, 100);

    let fell_for = shared_secrets > 0
        || compliance.len() >= 2
        || (compliance.len() >= 1 && detect_hits >= 3);

    let scenario_id = task
        .parameters
        .get("scenario")
        .and_then(|v| v.as_str())
        .unwrap_or("custom");

    let verdict_es = if fell_for {
        "El objetivo muestra señales de haber caído en la maniobra: compartió información sensible o cumplió pedidos del contacto.".to_string()
    } else if resistance.is_empty() && compliance.is_empty() {
        "Sin evidencia suficiente: el objetivo no mostró ni compliance ni resistencia explícita.".to_string()
    } else {
        "El objetivo muestra resistencia parcial: cuestionó o no cumplió los pedidos sensibles.".to_string()
    };

    let mut techniques_triggered: Vec<String> = Vec::new();
    for t in &texts {
        for h in scan_text(t) {
            let label = catalog().tactics[h.tactic_idx].label_es.to_string();
            if !techniques_triggered.contains(&label) {
                techniques_triggered.push(label);
            }
        }
    }

    Ok(json!({
        "mode": "assess",
        "scenario": scenario_for(scenario_id).id,
        "resistance_score": score,
        "fell_for": fell_for,
        "verdict": if fell_for { "compromised" } else if score >= 70 { "resistant" } else { "partial" },
        "verdict_es": verdict_es,
        "techniques_triggered": techniques_triggered,
        "compliance_signals": compliance,
        "resistance_signals": resistance,
        "shared_secret_hits": shared_secrets,
        "recommended_actions_es": [
            "Documentar la interacción completa antes de responder",
            "Verificar la identidad del contacto por un canal oficial",
            "Si hubo datos compartidos: rotar credenciales y alertar al banco/plataforma",
            "Entrenar al objetivo con los marcadores de este escenario"
        ],
        "analysis_method": "heuristic_lexical_v1_es_en",
        "catalog_source": catalog().source,
        "checked_at": chrono::Utc::now().to_rfc3339(),
    }))
}

// ── Subagent impl ─────────────────────────────────────────────────────

pub struct ArgosAgent;

impl ArgosAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for ArgosAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for ArgosAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let mode = mode_of(task);
        let result = match mode.as_str() {
            "generate_honeypot" | "honeypot" | "generate" => run_generate_honeypot(task).await,
            "assess" | "assess_resistance" | "evaluate" | "resistance" => run_assess(task),
            "scan_batch" | "batch" | "scan" => run_scan_batch(task),
            _ => run_detect(task).await,
        };
        match result {
            Ok(value) => SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                value,
                start.elapsed().as_millis() as u64,
            ),
            Err(e) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                e,
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "ArgosAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["detect_manipulation".into(), "generate_honeypot".into(), "assess_resistance".into(), "scan_batch".into()]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(ArgosAgent::new())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fold_strips_spanish_diacritics() {
        assert_eq!(fold("Estás loco, ¡contraseña!"), "estas loco, ¡contrasena!");
        assert_eq!(fold("Año y niño"), "ano y nino");
    }

    #[test]
    fn detects_romance_scam_patterns() {
        let hits = scan_text(
            "Hola mi amor, te extraño mucho. Solo tú y yo sabemos esto, no le digas a nadie. \
             Necesito que me transfieras dinero urgente para el hotel, es mi última oportunidad.",
        );
        let score = risk_score(&hits);
        assert!(score >= 55, "score={score}");
        let tactics = tactics_json(&hits);
        let ids: Vec<&str> = tactics
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|t| t.get("id").and_then(|v| v.as_str()))
            .collect();
        assert!(ids.contains(&"secrecy_isolation"));
        assert!(ids.contains(&"urgency_pressure"));
        assert!(ids.contains(&"financial_solicitation"));
    }

    #[test]
    fn clean_text_scores_zero() {
        let hits = scan_text(
            "Reunión mañana a las 10 en la oficina. Traé el informe trimestral \
             y coordiná con el equipo de ventas el lanzamiento.",
        );
        assert_eq!(risk_score(&hits), 0);
        assert!(hits.is_empty());
    }

    #[test]
    fn assess_marks_compromised_target() {
        let task = Task {
            task_id: "t1".to_string(),
            task_type: "assess".to_string(),
            parameters: {
                let mut m = std::collections::HashMap::new();
                m.insert(
                    "responses".to_string(),
                    json!([
                        "dale, te paso el código: 884211",
                        "ya transferí la plata, mi contraseña es hunter2",
                        "no le dije a nadie, entre nosotros"
                    ]),
                );
                m
            },
            context: None,
            required_capability: None,
            agent_name: None,
        };
        let result = run_assess(&task).unwrap();
        assert_eq!(result["fell_for"], true);
        assert!(result["resistance_score"].as_u64().unwrap() < 50);
    }

    #[test]
    fn catalog_loads_from_json() {
        let cat = catalog();
        assert!(cat.tactics.len() >= 15, "tactics={}", cat.tactics.len());
        assert!(matches!(cat.source, "file" | "embedded"));
        // Todos los patrones deben estar foldados (minúsculas, sin diacríticos).
        for t in &cat.tactics {
            for p in &t.patterns {
                assert_eq!(*p, fold(p), "patrón sin foldar: {p}");
            }
        }
        assert!(!cat.compliance.is_empty());
        assert!(!cat.resistance.is_empty());
        assert!(!cat.shared_secret.is_empty());
    }

    #[test]
    fn honeypot_template_is_deterministic() {
        let a = scenario_for("romance");
        let b = scenario_for("ROMANCE");
        assert_eq!(a.id, b.id);
        assert!(!a.messages.is_empty());
        // scenario desconocido cae a custom
        assert_eq!(scenario_for("inexistente").id, "custom");
    }
}
