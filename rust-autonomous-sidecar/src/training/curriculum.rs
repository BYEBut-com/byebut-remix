//! Auto-curriculum — "Peso Cero" Loop 3: el predictor decide qué aprender.
//!
//! Cada `BYEBUT_CURRICULUM_INTERVAL_SECS` (default 6h):
//!   1. `gap_analysis()` detecta dominios thin del dataset canónico.
//!   2. `generate_questions()` emite preguntas priorizadas (deterministas,
//!      sin costo LLM — `use_llm=false`).
//!   3. El modelo fast (`BYEBUT_FAST_MODEL`, ~25s en CPU) responde cada
//!      pregunta con RAG sobre el dataset canónico (grounded en evidencia,
//!      no inventa).
//!   4. (opt-in) Los `BYEBUT_CURRICULUM_DUO_TOP` primeros pasan por el Duo
//!      Engine (proposer↔verifier con tools reales) — converge ⇒ confidence
//!      0.8 `curriculum:duo-verified`; si no, quedan en 0.6 `curriculum:auto`.
//!   5. Cada par Q→A se postea a `POST :8087/api/v1/battery/record` en
//!      `curriculum_learnings.jsonl` — append-only, dedup por query.
//!
//! Honestidad: las respuestas del fast model entran con confidence 0.6 —
//! alimentan el RAG few-shot pero NO son servidas por Adaptive Memory
//! (umbral 0.7) ni son fine-tune eligible. Solo el path Duo verificado
//! llega a 0.8. Los dominios thin crecen con material real del repo, no
//! con relleno.
//!
//! Kill-switches: `BYEBUT_CURRICULUM=off` apaga todo.
//! `BYEBUT_CURRICULUM_MAX_Q` (default 10) preguntas por ciclo — cada una
//! puede tardar ~25-60s en CPU; el ciclo corre de corrido pero acotado.

use serde::Serialize;
use std::path::PathBuf;
use std::time::Duration;

use rust_shared_modules::llm::ollama::{OllamaClient, OllamaConfig};

use crate::training::gap_analysis::{generate_questions, TrainingQuestion};

const DEFAULT_BATTERY_URL: &str = "http://127.0.0.1:8087";
const DEFAULT_SELF_URL: &str = "http://127.0.0.1:8084";

fn env_enabled(var: &str, default: bool) -> bool {
    std::env::var(var)
        .map(|v| !matches!(v.trim().to_lowercase().as_str(), "off" | "0" | "false" | "no"))
        .unwrap_or(default)
}

fn env_usize(var: &str, default: usize) -> usize {
    std::env::var(var)
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(default)
}

fn env_secs(var: &str, default: u64) -> u64 {
    std::env::var(var)
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(default)
}

fn battery_url() -> String {
    std::env::var("BYEBUT_BATTERY_URL")
        .or_else(|_| std::env::var("RUST_PREDICTION_SIDECAR_URL"))
        .unwrap_or_else(|_| DEFAULT_BATTERY_URL.to_string())
        .trim_end_matches('/')
        .to_string()
}

fn self_url() -> String {
    std::env::var("BYEBUT_AUTONOMOUS_URL")
        .or_else(|_| std::env::var("AUTONOMOUS_SIDECAR_URL"))
        .unwrap_or_else(|_| DEFAULT_SELF_URL.to_string())
        .trim_end_matches('/')
        .to_string()
}

fn state_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("data")
        .join("curriculum")
        .join("state.json")
}

#[derive(Debug, Default, Serialize)]
pub struct CycleReport {
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_summary: Option<String>,
    pub questions_generated: usize,
    pub answers_recorded: usize,
    pub duo_verified: usize,
    pub duo_attempted: usize,
    pub errors: Vec<String>,
    pub timestamp: String,
}

/// Health check barato del battery API — si :8087 está caído el ciclo se
/// aborta temprano (no gastar CPU generando respuestas que no se pueden
/// persistir).
async fn battery_reachable() -> bool {
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
    {
        Ok(c) => c,
        Err(_) => return false,
    };
    let base = battery_url();
    crate::power::ensure_url(&base).await;
    client
        .get(format!("{}/health", base))
        .send()
        .await
        .map(|r| r.status().is_success())
        .unwrap_or(false)
}

/// Cliente fast-model para responder preguntas del curriculum.
fn fast_client() -> OllamaClient {
    let model = std::env::var("BYEBUT_FAST_MODEL")
        .unwrap_or_else(|_| "qwen2.5:1.5b-instruct".to_string());
    let mut config = OllamaConfig::default();
    config.model = model;
    config.timeout = Duration::from_secs(180);
    OllamaClient::new(config)
}

/// System prompt del path de entrenamiento: las respuestas entran a la
/// battery canónica — son CONTENIDO DE DESARROLLO, no prosa para humanos.
/// Regla del usuario (2026-12-27): el inglés comanda el desarrollo; el
/// español es solo display. NO usar BYEBUT_SYSTEM_PROMPT acá — ese dice
/// "español rioplatense por defecto" y contamina el idioma del dataset.
const CURRICULUM_SYSTEM_PROMPT: &str = "Sos el del curriculum de entrenamiento de ByeBut. Respondé SIEMPRE en inglés técnico: tus respuestas se almacenan como conocimiento canónico reusable por el swarm. Sé concreto, citá evidencia del contexto provisto y declarás limitaciones en vez de inventar.";

/// Responde una pregunta de curriculum con RAG sobre el dataset canónico
/// (grounded). Cae a generate_with_system si el dataset no está disponible.
async fn answer_question(q: &TrainingQuestion) -> Result<String, String> {
    let client = fast_client();
    let prompt = format!(
        "{}\n\nGap context: {}\n\nAnswer concretely and technically, IN ENGLISH (the language of the canonical technical knowledge — English commands development), based on the canonical knowledge of ByeBut. If you lack evidence, declare the limitation instead of inventing.",
        q.question, q.context
    );
    match crate::subagents::predictions::canonical_dataset() {
        Ok(dataset) => {
            client
                .generate_with_rag_semantic_system_for(
                    dataset.as_ref(),
                    &prompt,
                    4,
                    700,
                    Some("curriculum"),
                    CURRICULUM_SYSTEM_PROMPT,
                )
                .await
        }
        Err(_) => {
            client
                .generate_with_system(CURRICULUM_SYSTEM_PROMPT, &prompt, 700)
                .await
        }
    }
}

/// Heurística anti-no-answer: el fast model a veces "declara la
/// limitación" en vez de responder ("no se encuentra documentada en
/// los ejemplos canónicos provistos…"). Esas declaraciones NO son
/// conocimiento — ~2.1K records así entraron a la battery antes del
/// gate (cuarentena `curriculum_nonanswers_2026-12-25.jsonl`). Solo
/// aplica al path `curriculum:auto`: las respuestas Duo-verificadas
/// ya pasaron por el verifier.
fn is_non_answer(answer: &str) -> bool {
    let a = answer.to_lowercase();
    const MARKERS: &[&str] = &[
        "no se encuentra documentada",
        "no está documentada",
        "no se encuentra en los ejemplos",
        "no está en los ejemplos",
        "no contiene registros",
        "no hay evidencia",
        "no tengo evidencia",
        "no puedo responder",
        "dataset canónico no contiene",
        "no se encuentra documentad",
        "no está documentad",
        // English — desde 2026-12-27 las respuestas del curriculum se
        // generan en inglés (contenido de desarrollo, no prosa humana).
        "is not documented",
        "not documented in the",
        "not found in the provided",
        "not found in the canonical",
        "no records found",
        "no supporting evidence",
        "cannot answer",
        "the canonical dataset does not contain",
        "not present in the canonical",
        "insufficient information",
        "i don't have enough information",
    ];
    MARKERS.iter().any(|m| a.contains(m))
}

/// Intento de verificación Duo para una pregunta (opt-in, default off por
/// costo CPU: cada duo corre agentes reales con tools). Devuelve la respuesta
/// verificada del proposer si converge, None si no.
async fn duo_verify(question: &str) -> Option<String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(900))
        .build()
        .ok()?;
    let key = std::env::var("SIDECAR_API_KEY").ok();
    let mut req = client
        .post(format!("{}/api/v1/subagents/duo", self_url()))
        .json(&serde_json::json!({
            "task_type": "duo_facts",
            "task": question,
            "parameters": {"duo": {"pair": "facts-duo"}},
        }));
    if let Some(k) = key {
        req = req.header("x-sidecar-key", k);
    }
    // Firma HMAC por request: el guard del propio sidecar la verifica.
    req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", "/api/v1/subagents/duo");
    let resp = req.send().await.ok()?.json::<serde_json::Value>().await.ok()?;
    let result = resp.get("result")?;
    let converged = result
        .get("converged")
        .and_then(|c| c.as_bool())
        .unwrap_or(false);
    let verdict = result
        .get("final_verdict")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if !converged || verdict != "approve" {
        return None;
    }
    // La respuesta verificada es el output del proposer en la última ronda.
    result
        .pointer("/rounds")
        .and_then(|r| r.as_array())
        .and_then(|rounds| rounds.last())
        .and_then(|last| last.get("proposer_output"))
        .and_then(|o| o.as_str())
        .map(|s| s.to_string())
        .or_else(|| {
            result
                .get("output")
                .and_then(|o| o.as_str())
                .map(|s| s.to_string())
        })
}

/// POST al battery recorder (:8087). Fire-and-forget con retry wake-on-demand
/// (mismo patrón que battery_hook).
async fn record_to_battery(
    question: &TrainingQuestion,
    answer: &str,
    confidence: f64,
    source: &str,
) -> Result<(), String> {
    let url = format!("{}/api/v1/battery/record", battery_url());
    let base = battery_url();
    let dedup_key = format!(
        "curriculum:{}",
        blake3::hash(format!("{}:{}", question.domain, question.question.to_lowercase()).as_bytes())
            .to_hex()
    );
    // Provenance (alloy 4e): linaje declarativo del record — origen =
    // source del answer path, hops = transforms reales del pipeline
    // (gap_analysis → llm_answer|duo_verify). canonical_rag lo levanta
    // a CanonicalExample.provenance vía metadata.provenance.
    let now = chrono::Utc::now().to_rfc3339();
    let answer_step = if source.contains("duo") {
        "duo_verify"
    } else {
        "llm_answer"
    };
    let payload = serde_json::json!({
        "query": question.question,
        "output": answer,
        "domain": question.domain,
        "confidence": confidence,
        "source": source,
        "file": "curriculum_learnings.jsonl",
        "dedup_key": dedup_key,
        "repo": rust_shared_modules::learning::repo_tag(),
        "metadata": {
            "type": "curriculum",
            "question_id": question.id,
            "priority": question.priority,
            "question_source": question.source,
            "provenance": {
                "origin": source,
                "hops": [
                    {"step": "gap_analysis", "detail": question.source, "at": now},
                    {"step": answer_step, "at": now},
                ],
            },
        },
    });
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| format!("client: {e}"))?;
    crate::power::ensure_url(&base).await;
    let mut req = client.post(&url).json(&payload);
    // Este sender no mandaba x-sidecar-key (el endpoint no lo exige), pero
    // sí sumamos la firma HMAC: si el guard de :8087 la verifica cuando
    // viene, el record queda cubierto por SIDECAR_REQUIRE_HMAC.
    req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", "/api/v1/battery/record");
    let resp = req
        .send()
        .await
        .map_err(|e| format!("POST battery/record: {e}"))?;
    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("battery/record HTTP {}: {}", status, &body[..body.len().min(200)]));
    }
    Ok(())
}

/// Un ciclo completo del auto-curriculum. Devuelve el reporte para logs/estado.
pub async fn run_cycle() -> CycleReport {
    let mut report = CycleReport {
        timestamp: chrono::Utc::now().to_rfc3339(),
        ..Default::default()
    };

    if !battery_reachable().await {
        report.errors.push("battery :8087 unreachable — ciclo abortado".into());
        persist_state(&report);
        return report;
    }

    let max_q = env_usize("BYEBUT_CURRICULUM_MAX_Q", 10).clamp(1, 50);
    let duo_top = env_usize("BYEBUT_CURRICULUM_DUO_TOP", 0);

    let questions = generate_questions(max_q, false).await;
    report.questions_generated = questions.len();
    if questions.is_empty() {
        persist_state(&report);
        return report;
    }

    for (idx, q) in questions.iter().enumerate() {
        // Duo opt-in solo para las primeras N preguntas del ciclo.
        let duo_answer = if idx < duo_top {
            report.duo_attempted += 1;
            duo_verify(&q.question).await
        } else {
            None
        };

        let (answer, confidence, source) = match duo_answer {
            Some(a) => {
                report.duo_verified += 1;
                (a, 0.8, "curriculum:duo-verified")
            }
            None => match answer_question(q).await {
                Ok(a) if a.trim().len() >= 40 => {
                    if is_non_answer(&a) {
                        report
                            .errors
                            .push(format!("{}: no-answer rechazado (declara falta de evidencia)", q.id));
                        continue;
                    }
                    (a, 0.6, "curriculum:auto")
                }
                Ok(_) => {
                    report.errors.push(format!("{}: respuesta vacía/corta", q.id));
                    continue;
                }
                Err(e) => {
                    let is_gateway_err = e.contains("502")
                        || e.contains("503")
                        || e.contains("Bad Gateway")
                        || e.contains("Service Unavailable");
                    report.errors.push(format!("{}: {}", q.id, e));
                    if is_gateway_err {
                        report.status = "degraded".to_string();
                        report.error_summary = Some(format!(
                            "abortado en {} por error de upstream LLM: {}",
                            q.id, e
                        ));
                        tracing::warn!(
                            "[Curriculum] fail-fast en {}: upstream Ollama caído ({})",
                            q.id,
                            e
                        );
                        break;
                    }
                    continue;
                }
            },
        };

        match record_to_battery(q, &answer, confidence, source).await {
            Ok(()) => report.answers_recorded += 1,
            Err(e) => report.errors.push(format!("{}: {}", q.id, e)),
        }
    }

    persist_state(&report);
    report
}

fn persist_state(report: &CycleReport) {
    let path = state_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let mut normalized = serde_json::to_value(report).unwrap_or_default();
    if let Some(obj) = normalized.as_object_mut() {
        let status = if report.status.is_empty() {
            if report.answers_recorded == 0 && !report.errors.is_empty() {
                "degraded"
            } else {
                "ok"
            }
        } else {
            report.status.as_str()
        };
        obj.insert("status".to_string(), serde_json::json!(status));
    }
    if let Ok(json) = serde_json::to_string_pretty(&normalized) {
        let _ = std::fs::write(&path, json);
    }
}

/// Scheduler del auto-curriculum. Se llama una vez al boot del sidecar.
/// `BYEBUT_CURRICULUM=off` desactiva. El primer ciclo corre tras un delay
/// inicial (`BYEBUT_CURRICULUM_FIRST_DELAY_SECS`, default 300s) para no
/// competir con el warmup del resto del sistema.
pub fn spawn_scheduler() {
    if !env_enabled("BYEBUT_CURRICULUM", true) {
        tracing::info!("[Curriculum] desactivado vía BYEBUT_CURRICULUM");
        return;
    }
    let interval_secs = env_secs("BYEBUT_CURRICULUM_INTERVAL_SECS", 21_600).max(600);
    let first_delay = env_secs("BYEBUT_CURRICULUM_FIRST_DELAY_SECS", 300);
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_secs(first_delay)).await;
        let mut interval = tokio::time::interval(Duration::from_secs(interval_secs));
        loop {
            interval.tick().await;
            if !env_enabled("BYEBUT_CURRICULUM", true) {
                tracing::info!("[Curriculum] desactivado — scheduler dormido");
                continue;
            }
            tracing::info!("[Curriculum] iniciando ciclo (max_q={})", env_usize("BYEBUT_CURRICULUM_MAX_Q", 10));
            let report = run_cycle().await;
            tracing::info!(
                "[Curriculum] ciclo completo: {} preguntas, {} respuestas grabadas, {} duo-verificadas, {} errores",
                report.questions_generated,
                report.answers_recorded,
                report.duo_verified,
                report.errors.len()
            );
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn env_defaults() {
        // Sin envs seteadas en test: defaults documentados.
        assert_eq!(env_usize("BYEBUT_CURRICULUM_MAX_Q_UNSET_TEST", 10), 10);
        assert_eq!(env_secs("BYEBUT_CURRICULUM_INTERVAL_SECS_UNSET_TEST", 21600), 21600);
    }

    #[test]
    fn non_answer_detection() {
        assert!(is_non_answer(
            "Hallazgos: la predicción x no se encuentra documentada en los ejemplos canónicos provistos."
        ));
        assert!(is_non_answer("No hay evidencia en el dataset canónico sobre este tema."));
        assert!(!is_non_answer(
            "El sidecar corre en :8084 y expone /api/v1/subagents/execute; verificado con curl."
        ));
        // Una respuesta que MENCIONA la falta de datos pero igual aporta
        // conocimiento no es no-answer pura — el marker exige el patrón
        // de declaración de limitación, no cualquier mención.
        assert!(!is_non_answer(
            "No hay datos de producción aún, pero el diseño usa commit-reveal con timeout de 30s."
        ));
        // English markers (respuestas del curriculum ahora en inglés).
        assert!(is_non_answer(
            "Findings: prediction x is not documented in the provided canonical examples."
        ));
        assert!(is_non_answer(
            "I cannot answer this question with the available context."
        ));
        assert!(!is_non_answer(
            "The sidecar runs on :8084 and exposes /api/v1/subagents/execute; verified with curl."
        ));
    }
}
