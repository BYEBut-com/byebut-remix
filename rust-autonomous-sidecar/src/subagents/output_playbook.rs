//! Playbook de ops de output por agente — espejo de `genre_playbook.rs`
//! (rust-media-sidecar): registry declarativo `agent_type → recommended_ops`.
//!
//! Las ops acá son **advisory/default**: higiene universal segura.
//! `DedupeLines` y los gates (`EnforceNonEmpty`, `EnforceMinBytes`) NO
//! están en ningún default — mutan semántica o pueden falsos-positivos;
//! se declaran por contrato/op explícita (Fase 2).

use super::output_postprocess::OutputOp;

/// Ops base universales — seguras para cualquier string value:
/// - `StripAnsi`: las secuencias ESC nunca son significativas downstream.
/// - `EnsureUtf8`: U+FFFD es siempre residuo de decoding roto.
/// - `RedactSecrets`: un secreto en output es fuga, nunca deseado.
/// - `TruncateToBudget`: cap generoso anti-output-gigante.
fn base_ops(max_bytes: usize) -> Vec<OutputOp> {
    vec![
        OutputOp::StripAnsi,
        OutputOp::EnsureUtf8,
        OutputOp::RedactSecrets,
        OutputOp::TruncateToBudget { max_bytes },
    ]
}

/// Ops recomendadas por agente (substring match case-insensitive sobre
/// agent_name, primer match gana; default = higiene universal).
pub fn recommended_ops(agent_name: &str) -> Vec<OutputOp> {
    let name = agent_name.to_lowercase();

    // Ejecutores shell / tests / VCS: stdout pesado con ANSI y volumen.
    // Truncate más agresivo: los logs pueden ser enormes.
    if [
        "commandexec",
        "testexecution",
        "unittest",
        "integrationtest",
        "performancetest",
        "securitytest",
        "accessibilitytest",
        "releasetester",
        "e2etest",
        "gitagent",
        "browseragent",
        "prshepherd",
    ]
    .iter()
    .any(|k| name.contains(k))
    {
        let mut ops = base_ops(65_536);
        ops.insert(0, OutputOp::StripMarkdownArtifacts);
        return ops;
    }

    // Verificadores / analistas / read-only: outputs JSON-ish —
    // normalize_json convierte strings-JSON en Values reales.
    if [
        "verify",
        "verifier",
        "review",
        "validator",
        "audit",
        "groundtruth",
        "compliance",
        "analyst",
        "inspector",
        "profiler",
        "gap",
        "health",
        "observ",
        "digest",
        "coach",
        "debt",
        "search",
        "context",
        "freshness",
        "sentry",
        "sentinel",
        "guardian",
        "envmesh",
    ]
    .iter()
    .any(|k| name.contains(k))
    {
        let mut ops = base_ops(65_536);
        ops.insert(0, OutputOp::NormalizeJson);
        ops.insert(0, OutputOp::StripMarkdownArtifacts);
        return ops;
    }

    // Orquestación / razonamiento: normalize_json + higiene base.
    if [
        "planning",
        "compass",
        "staff",
        "discovery",
        "market",
        "technology",
        "creativity",
        "predict",
        "sim",
        "fusion",
        "transformer",
        "nexus",
        "chronos",
        "panelrag",
        "mission",
        "deducer",
    ]
    .iter()
    .any(|k| name.contains(k))
    {
        let mut ops = base_ops(65_536);
        ops.insert(0, OutputOp::NormalizeJson);
        ops.insert(0, OutputOp::StripMarkdownArtifacts);
        return ops;
    }

    // Codegen / writers / todo lo demás: redact es crítico (keys en
    // código generado), budget amplio para archivos completos.
    let mut ops = base_ops(131_072);
    ops.insert(0, OutputOp::StripMarkdownArtifacts);
    ops
}
