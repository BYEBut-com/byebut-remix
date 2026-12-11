//! Núcleo 3 — Patent Claim Synthesis & Enablement Compiler.
//!
//! Generates a structured patent draft (title, abstract, description,
//! independent + dependent claims) from the extracted invariants, following
//! USPTO 35 U.S.C. § 101/102/103/112 and PCT/EPO claim conventions.
//! Includes an algorithmic enablement check (PHOSITA sufficiency).

pub mod enablement;
pub mod invention;
pub mod llm;
pub mod synthesis;
pub mod templates;

use serde::{Deserialize, Serialize};

/// Target jurisdiction for claim formatting.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Jurisdiction {
    Uspto,
    Epo,
    /// INPI Uruguay / DNPI — formato equivalente PCT (memoria descriptiva +
    /// reivindicaciones numeradas + resumen ≤100 palabras).
    Inpi,
    /// PCT internacional (WIPO) — formato de solicitud internacional.
    Pct,
}

/// Claim type.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ClaimKind {
    /// Independent claim — defines the monopoly perimeter.
    Independent,
    /// Dependent claim — narrows an independent claim.
    Dependent,
}

/// A single patent claim.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claim {
    pub number: usize,
    pub kind: ClaimKind,
    /// For dependent claims: the claim number this depends on.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub depends_on: Option<usize>,
    pub preamble: String,
    pub body: String,
}

impl Claim {
    /// Full claim text as it would appear in the specification.
    pub fn render(&self, _jurisdiction: Jurisdiction) -> String {
        match self.kind {
            ClaimKind::Independent => {
                let p = self.preamble.trim_end_matches('.');
                format!("{p} {}", self.body)
            }
            ClaimKind::Dependent => format!(
                "The {} of claim {}, {}",
                self.preamble.to_lowercase(),
                self.depends_on.unwrap_or(0),
                self.body
            ),
        }
    }
}

/// Result of the PHOSITA enablement check.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnablementReport {
    /// True when the specification gives enough algorithmic granularity for
    /// a Person Having Ordinary Skill In The Art to implement without undue
    /// experimentation (35 U.S.C. § 112(a) / Art. 83 EPC).
    pub sufficient: bool,
    pub checks: Vec<String>,
    pub warnings: Vec<String>,
}

/// Complete patent draft produced by the synthesis engine.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PatentDraft {
    pub title: String,
    pub abstract_text: String,
    pub background: String,
    pub summary: String,
    pub detailed_description: String,
    pub claims: Vec<Claim>,
    pub enablement: EnablementReport,
    /// CPC/IPC classification codes proposed for the application.
    pub cpc_codes: Vec<String>,
    /// Count of Layer-2 (trade secret) units deliberately excluded.
    pub trade_secret_excluded: usize,
    pub jurisdiction: Jurisdiction,
}

impl PatentDraft {
    /// Render the full draft as a Markdown document.
    pub fn to_markdown(&self) -> String {
        let mut md = String::new();
        md.push_str(&format!("# {}\n\n", self.title));
        md.push_str("## Abstract\n\n");
        md.push_str(&self.abstract_text);
        md.push_str("\n\n## Background\n\n");
        md.push_str(&self.background);
        md.push_str("\n\n## Summary\n\n");
        md.push_str(&self.summary);
        md.push_str("\n\n## Detailed Description\n\n");
        md.push_str(&self.detailed_description);
        md.push_str("\n\n## Claims\n\n");
        for c in &self.claims {
            md.push_str(&format!(
                "{}. {}\n\n",
                c.number,
                c.render(self.jurisdiction)
            ));
        }
        md.push_str("## Enablement Analysis\n\n");
        md.push_str(&format!(
            "Sufficient for PHOSITA implementation: **{}**\n\n",
            if self.enablement.sufficient {
                "YES"
            } else {
                "NO"
            }
        ));
        for w in &self.enablement.warnings {
            md.push_str(&format!("- ⚠️ {w}\n"));
        }
        for c in &self.enablement.checks {
            md.push_str(&format!("- ✅ {c}\n"));
        }
        md
    }
}
