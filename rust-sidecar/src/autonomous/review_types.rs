//! Tipos compartidos del pipeline de semantic review.
//!
//! ReviewPacket → ReviewSubagent → Findings → ReviewAggregator → AggregatedReport

use serde::{Deserialize, Serialize};

// ────────────────────────────────────────────────────────────────────────────
// Identidad del reviewer
// ────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ReviewerId {
    /// Rúbrica 1: pre-estado / post-estado — ¿hay un input que disineta?
    LocalState,
    /// Rúbrica 2: contrato observable — firma, status HTTP, campo persistido.
    SecondContract,
}

// ────────────────────────────────────────────────────────────────────────────
// Packet que recibe cada reviewer
// ────────────────────────────────────────────────────────────────────────────

/// Fragmento de un archivo para dar contexto al reviewer.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileSlice {
    pub path: String,
    pub content: String,
    pub start_line: u32,
    pub end_line: u32,
}

/// Lo que se le pasa a un ReviewSubagent. El orchestrator lo construye; el reviewer no lee FS.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReviewPacket {
    pub run_id: String,
    pub reviewer: ReviewerId,
    /// Diff unificado (`git diff --unified=20`). Nunca vacío — el orchestrator falla antes.
    pub diff: String,
    /// Slices de archivos relevantes para contexto adicional.
    pub slices: Vec<FileSlice>,
}

// ────────────────────────────────────────────────────────────────────────────
// Findings de un reviewer
// ────────────────────────────────────────────────────────────────────────────

/// Severidad. Solo tres niveles; style/praise/nit se descartan antes de llegar aquí.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum Severity {
    Minor,
    Major,
    Blocker,
}

/// Un issue reportado por un reviewer.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Issue {
    pub severity: Severity,
    pub category: String,
    pub file: String,
    pub line: u32,
    pub title: String,
    pub why: String,
    pub evidence: String,
    pub suggestion: String,
}

/// Conjunto de issues que retorna un ReviewSubagent.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Findings {
    pub reviewer: ReviewerId,
    pub issues: Vec<Issue>,
}

// ────────────────────────────────────────────────────────────────────────────
// Resultado agregado
// ────────────────────────────────────────────────────────────────────────────

/// APPROVED si no hay ningún Major ni Blocker. CHANGES_REQUESTED si hay al menos uno.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum Verdict {
    Approved,
    ChangesRequested,
}

/// Issue dedupeado que puede haber sido visto por uno o dos reviewers.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MergedIssue {
    #[serde(flatten)]
    pub issue: Issue,
    /// Reviewers que reportaron este issue (por fingerprint).
    pub seen_by: Vec<ReviewerId>,
}

/// Reporte final del pipeline de review para un run_id.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AggregatedReport {
    pub run_id: String,
    pub verdict: Verdict,
    /// Issues dedupeados, ordenados: severity desc → file → line.
    pub issues: Vec<MergedIssue>,
    pub reviewer_count: usize,
}
