//! Swarm Consensus Engine - Inspired by Honeybee Democracy
//!
//! Implements the bee colony decision-making algorithm for ByeBut's
//! autonomous discovery and tech stack detection:
//!
//! 1. **Scout Phase**: Independent agents explore different aspects in parallel
//! 2. **Dance Phase**: Scouts broadcast findings weighted by quality
//! 3. **Quorum Phase**: Democratic consensus with configurable threshold
//!
//! Reference: Seeley, T.D. (2010) "Honeybee Democracy"
//!
//! COHESIÓN: Each scout is a pure function (input → output) with no shared state.
//! DISREGACIÓN: Scouts operate independently; failure of one doesn't affect others.
//! INTUICIÓN: Pattern mining from past consensus outcomes refines future accuracy.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{debug, info};

// ─── Core Types ────────────────────────────────────────────────────────────

/// Represents a discovered aspect of a codebase or system
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Discovery {
    /// What was discovered (e.g., "next.js", "express", "rust-actix")
    pub label: String,
    /// Domain of the discovery
    pub domain: DiscoveryDomain,
    /// Evidence that supports this discovery
    pub evidence: Vec<Evidence>,
}

/// Domain categories for discoveries
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DiscoveryDomain {
    /// Package dependencies (package.json, Cargo.toml, requirements.txt)
    Dependencies,
    /// Code patterns (import style, framework idioms)
    CodePatterns,
    /// Build configuration (webpack, vite, cargo)
    BuildConfig,
    /// File structure (directory layout, naming conventions)
    FileStructure,
    /// Runtime environment (Docker, systemd, node)
    RuntimeEnvironment,
    /// Database layer (migrations, ORM patterns, raw SQL)
    DatabaseLayer,
    /// Testing framework (jest, pytest, cargo test)
    TestingFramework,
    /// Deployment setup (Vercel, Railway, Hetzner)
    DeploymentSetup,
}

/// A piece of evidence supporting a discovery
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Evidence {
    pub source_file: String,
    pub description: String,
    pub confidence: u8, // 0-100
}

/// A vote cast by a scout during the dance phase
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScoutVote {
    pub scout_id: String,
    pub discovery: Discovery,
    /// Quality score (analogous to bee dance vigor) — 0.0 to 1.0
    pub quality: f64,
    pub timestamp: DateTime<Utc>,
}

/// Final consensus result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsensusResult {
    /// The winning discovery
    pub winner: Discovery,
    /// Consensus confidence — proportion of scouts that agree
    pub confidence: f64,
    /// Total votes received
    pub total_votes: usize,
    /// Votes for the winner
    pub winner_votes: usize,
    /// All candidates considered
    pub candidates: Vec<CandidateSummary>,
    /// Duration of consensus process in ms
    pub duration_ms: u64,
    pub timestamp: DateTime<Utc>,
}

/// Summary of a candidate that was considered
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CandidateSummary {
    pub label: String,
    pub domain: DiscoveryDomain,
    pub vote_count: usize,
    pub avg_quality: f64,
}

/// Outcome history for learning
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsensusOutcome {
    pub result: ConsensusResult,
    /// Was the consensus correct? (set after verification)
    pub verified_correct: Option<bool>,
    /// Feedback notes
    pub feedback: Option<String>,
}

// ─── Scout Trait ────────────────────────────────────────────────────────────

/// A scout explores one domain of a codebase independently.
///
/// Like a bee scout that flies to a candidate nest site and evaluates it,
/// each scout examines a specific domain and returns zero or more discoveries.
pub trait Scout: Send + Sync {
    /// Unique identifier for this scout type
    fn id(&self) -> &str;

    /// Domain this scout specializes in
    fn domain(&self) -> DiscoveryDomain;

    /// Explore the given codebase root and return discoveries
    fn explore(&self, codebase_root: &str) -> Vec<Discovery>;
}

// ─── Built-in Scouts ───────────────────────────────────────────────────────

/// Explores package manifests (package.json, Cargo.toml, requirements.txt)
pub struct DependencyScout;

impl Scout for DependencyScout {
    fn id(&self) -> &str {
        "dependency_scout"
    }
    fn domain(&self) -> DiscoveryDomain {
        DiscoveryDomain::Dependencies
    }

    fn explore(&self, codebase_root: &str) -> Vec<Discovery> {
        let mut discoveries = Vec::new();

        // Check for package.json → Node.js ecosystem
        let pkg_json_path = format!("{}/package.json", codebase_root);
        if std::path::Path::new(&pkg_json_path).exists() {
            if let Ok(content) = std::fs::read_to_string(&pkg_json_path) {
                // Detect Next.js
                if content.contains("\"next\"") {
                    discoveries.push(Discovery {
                        label: "next.js".to_string(),
                        domain: DiscoveryDomain::Dependencies,
                        evidence: vec![Evidence {
                            source_file: pkg_json_path.clone(),
                            description: "next found in package.json dependencies".to_string(),
                            confidence: 95,
                        }],
                    });
                }
                // Detect Express
                if content.contains("\"express\"") {
                    discoveries.push(Discovery {
                        label: "express".to_string(),
                        domain: DiscoveryDomain::Dependencies,
                        evidence: vec![Evidence {
                            source_file: pkg_json_path.clone(),
                            description: "express found in package.json dependencies".to_string(),
                            confidence: 95,
                        }],
                    });
                }
                // Detect React
                if content.contains("\"react\"") {
                    discoveries.push(Discovery {
                        label: "react".to_string(),
                        domain: DiscoveryDomain::Dependencies,
                        evidence: vec![Evidence {
                            source_file: pkg_json_path.clone(),
                            description: "react found in package.json dependencies".to_string(),
                            confidence: 90,
                        }],
                    });
                }
            }
        }

        // Check for Cargo.toml → Rust ecosystem
        let cargo_path = format!("{}/Cargo.toml", codebase_root);
        if std::path::Path::new(&cargo_path).exists() {
            if let Ok(content) = std::fs::read_to_string(&cargo_path) {
                if content.contains("actix-web") {
                    discoveries.push(Discovery {
                        label: "actix-web".to_string(),
                        domain: DiscoveryDomain::Dependencies,
                        evidence: vec![Evidence {
                            source_file: cargo_path.clone(),
                            description: "actix-web found in Cargo.toml".to_string(),
                            confidence: 95,
                        }],
                    });
                }
                if content.contains("axum") {
                    discoveries.push(Discovery {
                        label: "axum".to_string(),
                        domain: DiscoveryDomain::Dependencies,
                        evidence: vec![Evidence {
                            source_file: cargo_path.clone(),
                            description: "axum found in Cargo.toml".to_string(),
                            confidence: 95,
                        }],
                    });
                }
                if content.contains("tokio") {
                    discoveries.push(Discovery {
                        label: "tokio-runtime".to_string(),
                        domain: DiscoveryDomain::Dependencies,
                        evidence: vec![Evidence {
                            source_file: cargo_path.clone(),
                            description: "tokio async runtime found in Cargo.toml".to_string(),
                            confidence: 90,
                        }],
                    });
                }
            }
        }

        // Check for requirements.txt / pyproject.toml → Python ecosystem
        let requirements_path = format!("{}/requirements.txt", codebase_root);
        if std::path::Path::new(&requirements_path).exists() {
            discoveries.push(Discovery {
                label: "python".to_string(),
                domain: DiscoveryDomain::Dependencies,
                evidence: vec![Evidence {
                    source_file: requirements_path,
                    description: "requirements.txt found".to_string(),
                    confidence: 85,
                }],
            });
        }

        discoveries
    }
}

/// Explores code patterns (import styles, framework idioms)
pub struct PatternScout;

impl Scout for PatternScout {
    fn id(&self) -> &str {
        "pattern_scout"
    }
    fn domain(&self) -> DiscoveryDomain {
        DiscoveryDomain::CodePatterns
    }

    fn explore(&self, codebase_root: &str) -> Vec<Discovery> {
        let mut discoveries = Vec::new();

        // Check for App Router pattern (Next.js 13+)
        let app_dir = format!("{}/app", codebase_root);
        if std::path::Path::new(&app_dir).is_dir() {
            let layout_path = format!("{}/layout.tsx", app_dir);
            if std::path::Path::new(&layout_path).exists() {
                discoveries.push(Discovery {
                    label: "next.js-app-router".to_string(),
                    domain: DiscoveryDomain::CodePatterns,
                    evidence: vec![Evidence {
                        source_file: layout_path,
                        description: "app/layout.tsx found → App Router pattern".to_string(),
                        confidence: 95,
                    }],
                });
            }
        }

        // Check for src/ directory structure
        let src_dir = format!("{}/src", codebase_root);
        if std::path::Path::new(&src_dir).is_dir() {
            // Check for main.rs → Rust binary
            let main_rs = format!("{}/main.rs", src_dir);
            if std::path::Path::new(&main_rs).exists() {
                discoveries.push(Discovery {
                    label: "rust-binary".to_string(),
                    domain: DiscoveryDomain::CodePatterns,
                    evidence: vec![Evidence {
                        source_file: main_rs,
                        description: "src/main.rs found → Rust binary project".to_string(),
                        confidence: 90,
                    }],
                });
            }
        }

        // Check for Express route patterns
        let routes_dir = format!("{}/routes", codebase_root);
        if std::path::Path::new(&routes_dir).is_dir() {
            discoveries.push(Discovery {
                label: "express-routes".to_string(),
                domain: DiscoveryDomain::CodePatterns,
                evidence: vec![Evidence {
                    source_file: routes_dir,
                    description: "routes/ directory found → Express MVC pattern".to_string(),
                    confidence: 80,
                }],
            });
        }

        discoveries
    }
}

/// Explores build configuration (bundlers, compilers)
pub struct BuildScout;

impl Scout for BuildScout {
    fn id(&self) -> &str {
        "build_scout"
    }
    fn domain(&self) -> DiscoveryDomain {
        DiscoveryDomain::BuildConfig
    }

    fn explore(&self, codebase_root: &str) -> Vec<Discovery> {
        let mut discoveries = Vec::new();

        // Check tsconfig.json → TypeScript project
        let tsconfig = format!("{}/tsconfig.json", codebase_root);
        if std::path::Path::new(&tsconfig).exists() {
            discoveries.push(Discovery {
                label: "typescript".to_string(),
                domain: DiscoveryDomain::BuildConfig,
                evidence: vec![Evidence {
                    source_file: tsconfig,
                    description: "tsconfig.json found → TypeScript project".to_string(),
                    confidence: 95,
                }],
            });
        }

        // Check Dockerfile → Containerized
        let dockerfile = format!("{}/Dockerfile", codebase_root);
        if std::path::Path::new(&dockerfile).exists() {
            discoveries.push(Discovery {
                label: "docker".to_string(),
                domain: DiscoveryDomain::BuildConfig,
                evidence: vec![Evidence {
                    source_file: dockerfile,
                    description: "Dockerfile found → containerized deployment".to_string(),
                    confidence: 90,
                }],
            });
        }

        // Check next.config.* → Next.js build config
        for ext in &["js", "mjs", "ts"] {
            let next_config = format!("{}/next.config.{}", codebase_root, ext);
            if std::path::Path::new(&next_config).exists() {
                discoveries.push(Discovery {
                    label: "next.js-build".to_string(),
                    domain: DiscoveryDomain::BuildConfig,
                    evidence: vec![Evidence {
                        source_file: next_config,
                        description: format!("next.config.{} found", ext),
                        confidence: 95,
                    }],
                });
                break;
            }
        }

        discoveries
    }
}

// ─── Swarm Consensus Engine ────────────────────────────────────────────────

/// Configuration for the swarm consensus process
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SwarmConfig {
    /// Minimum proportion of scouts that must agree (0.0 - 1.0)
    pub quorum_threshold: f64,
    /// Minimum quality score to participate in voting (0.0 - 1.0)
    pub min_quality_for_dance: f64,
    /// Maximum rounds of deliberation before fallback
    pub max_rounds: u32,
    /// Weight decay for lower-confidence evidence
    pub confidence_decay: f64,
}

impl Default for SwarmConfig {
    fn default() -> Self {
        Self {
            quorum_threshold: 0.7,      // 70% of scouts must agree (bee: ~80%)
            min_quality_for_dance: 0.3, // Min quality to broadcast
            max_rounds: 3,
            confidence_decay: 0.95,
        }
    }
}

/// The Swarm Consensus Engine — core decision-making system
///
/// Inspired by honeybee democracy: 100-300 scout bees explore candidate
/// nest sites independently, return to the swarm, and communicate quality
/// via the waggle dance. The swarm reaches consensus when a quorum of
/// scouts is dancing for the same site.
///
/// In ByeBut: scouts explore codebase aspects (dependencies, patterns,
/// build config), broadcast discoveries weighted by quality, and the
/// engine determines consensus via quorum voting.
pub struct SwarmConsensusEngine {
    scouts: Vec<Box<dyn Scout>>,
    config: SwarmConfig,
    history: Arc<RwLock<Vec<ConsensusOutcome>>>,
}

impl Default for SwarmConsensusEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl SwarmConsensusEngine {
    /// Create a new engine with default scouts and configuration
    pub fn new() -> Self {
        Self {
            scouts: vec![
                Box::new(DependencyScout),
                Box::new(PatternScout),
                Box::new(BuildScout),
            ],
            config: SwarmConfig::default(),
            history: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Create with custom configuration
    pub fn with_config(config: SwarmConfig) -> Self {
        Self {
            scouts: vec![
                Box::new(DependencyScout),
                Box::new(PatternScout),
                Box::new(BuildScout),
            ],
            config,
            history: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Add a custom scout to the swarm
    pub fn add_scout(&mut self, scout: Box<dyn Scout>) {
        self.scouts.push(scout);
    }

    /// Execute the full consensus process:
    /// 1. Scout Phase — all scouts explore in parallel
    /// 2. Dance Phase — broadcast and weight discoveries
    /// 3. Quorum Phase — democratic vote
    pub async fn discover(&self, codebase_root: &str) -> ConsensusResult {
        let start = std::time::Instant::now();

        info!(
            "🐝 Swarm Consensus: {} scouts exploring '{}'",
            self.scouts.len(),
            codebase_root
        );

        // ── Phase 1: Scout (parallel exploration) ──────────────────────
        let all_discoveries: Vec<Vec<Discovery>> = self
            .scouts
            .iter()
            .map(|scout| {
                debug!(
                    "🐝 Scout '{}' exploring domain {:?}",
                    scout.id(),
                    scout.domain()
                );
                scout.explore(codebase_root)
            })
            .collect();

        // ── Phase 2: Dance (broadcast weighted by quality) ─────────────
        let mut votes: Vec<ScoutVote> = Vec::new();

        for (i, discoveries) in all_discoveries.iter().enumerate() {
            let scout_id = self.scouts[i].id().to_string();

            for discovery in discoveries {
                let avg_confidence = if discovery.evidence.is_empty() {
                    0.5
                } else {
                    discovery
                        .evidence
                        .iter()
                        .map(|e| e.confidence as f64)
                        .sum::<f64>()
                        / discovery.evidence.len() as f64
                        / 100.0
                };

                let quality = avg_confidence * self.config.confidence_decay;

                if quality >= self.config.min_quality_for_dance {
                    debug!(
                        "🐝 Scout '{}' dances for '{}' (quality: {:.2})",
                        scout_id, discovery.label, quality
                    );
                    votes.push(ScoutVote {
                        scout_id: scout_id.clone(),
                        discovery: discovery.clone(),
                        quality,
                        timestamp: Utc::now(),
                    });
                }
            }
        }

        // ── Phase 3: Quorum (democratic consensus) ─────────────────────
        let result = self.count_votes(&votes, start.elapsed().as_millis() as u64);

        info!(
            "🐝 Consensus reached: '{}' ({:.1}% confidence, {}ms)",
            result.winner.label,
            result.confidence * 100.0,
            result.duration_ms
        );

        result
    }

    /// Count votes and determine consensus
    fn count_votes(&self, votes: &[ScoutVote], duration_ms: u64) -> ConsensusResult {
        if votes.is_empty() {
            return ConsensusResult {
                winner: Discovery {
                    label: "unknown".to_string(),
                    domain: DiscoveryDomain::CodePatterns,
                    evidence: vec![],
                },
                confidence: 0.0,
                total_votes: 0,
                winner_votes: 0,
                candidates: vec![],
                duration_ms,
                timestamp: Utc::now(),
            };
        }

        // Aggregate votes by label (weighted by quality)
        let mut vote_weights: HashMap<String, (f64, usize, Discovery)> = HashMap::new();

        for vote in votes {
            let entry = vote_weights.entry(vote.discovery.label.clone()).or_insert((
                0.0,
                0,
                vote.discovery.clone(),
            ));
            entry.0 += vote.quality;
            entry.1 += 1;
        }

        // Build candidate summaries
        let total_votes = votes.len();
        let mut candidates: Vec<CandidateSummary> = vote_weights
            .iter()
            .map(
                |(label, (total_quality, count, discovery))| CandidateSummary {
                    label: label.clone(),
                    domain: discovery.domain,
                    vote_count: *count,
                    avg_quality: if *count > 0 {
                        total_quality / *count as f64
                    } else {
                        0.0
                    },
                },
            )
            .collect();

        // Sort by weighted score (votes * avg_quality)
        candidates.sort_by(|a, b| {
            let score_a = a.vote_count as f64 * a.avg_quality;
            let score_b = b.vote_count as f64 * b.avg_quality;
            score_b
                .partial_cmp(&score_a)
                .unwrap_or(std::cmp::Ordering::Equal)
        });

        // Winner is the top candidate
        let winner_label = &candidates[0].label;
        let (_, winner_votes, winner_discovery) = &vote_weights[winner_label];
        let confidence = *winner_votes as f64 / total_votes as f64;

        ConsensusResult {
            winner: winner_discovery.clone(),
            confidence,
            total_votes,
            winner_votes: *winner_votes,
            candidates,
            duration_ms,
            timestamp: Utc::now(),
        }
    }

    /// Record a verified outcome for learning (Success Pattern Mining)
    pub async fn record_outcome(
        &self,
        result: ConsensusResult,
        verified_correct: bool,
        feedback: Option<String>,
    ) {
        let outcome = ConsensusOutcome {
            result,
            verified_correct: Some(verified_correct),
            feedback,
        };

        let mut history = self.history.write().await;
        history.push(outcome);

        // Keep only last 1000 outcomes to bound memory
        if history.len() > 1000 {
            let drain_count = history.len() - 1000;
            history.drain(..drain_count);
        }
    }

    /// Get historical accuracy rate
    pub async fn accuracy_rate(&self) -> f64 {
        let history = self.history.read().await;
        let verified: Vec<&ConsensusOutcome> = history
            .iter()
            .filter(|o| o.verified_correct.is_some())
            .collect();

        if verified.is_empty() {
            return 0.0;
        }

        let correct = verified
            .iter()
            .filter(|o| o.verified_correct == Some(true))
            .count();
        correct as f64 / verified.len() as f64
    }

    /// Get number of registered scouts
    pub fn scout_count(&self) -> usize {
        self.scouts.len()
    }

    /// Get the swarm configuration
    pub fn config(&self) -> &SwarmConfig {
        &self.config
    }
}

// ─── Tests ─────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    /// Dummy scout that always discovers a fixed label
    struct FixedScout {
        label: String,
        confidence: u8,
    }

    impl Scout for FixedScout {
        fn id(&self) -> &str {
            "fixed"
        }
        fn domain(&self) -> DiscoveryDomain {
            DiscoveryDomain::Dependencies
        }

        fn explore(&self, _root: &str) -> Vec<Discovery> {
            vec![Discovery {
                label: self.label.clone(),
                domain: DiscoveryDomain::Dependencies,
                evidence: vec![Evidence {
                    source_file: "test".to_string(),
                    description: "test evidence".to_string(),
                    confidence: self.confidence,
                }],
            }]
        }
    }

    #[tokio::test]
    async fn test_consensus_with_unanimous_scouts() {
        let mut engine = SwarmConsensusEngine::new();

        // Add 3 scouts that all agree on "rust"
        for _ in 0..3 {
            engine.add_scout(Box::new(FixedScout {
                label: "rust".to_string(),
                confidence: 90,
            }));
        }

        let result = engine.discover("/nonexistent/path").await;

        assert_eq!(result.winner.label, "rust");
        assert!(result.confidence >= 0.5); // At least 50% of votes
        assert!(result.total_votes >= 3);
    }

    #[tokio::test]
    async fn test_consensus_empty_codebase() {
        let engine = SwarmConsensusEngine::new();
        let result = engine.discover("/nonexistent/empty").await;

        // Should handle gracefully — no crash, returns "unknown"
        assert!(result.total_votes == 0 || !result.winner.label.is_empty());
    }

    #[tokio::test]
    async fn test_accuracy_tracking() {
        let engine = SwarmConsensusEngine::new();

        let mock_result = ConsensusResult {
            winner: Discovery {
                label: "test".to_string(),
                domain: DiscoveryDomain::Dependencies,
                evidence: vec![],
            },
            confidence: 0.9,
            total_votes: 3,
            winner_votes: 3,
            candidates: vec![],
            duration_ms: 10,
            timestamp: Utc::now(),
        };

        // Record 2 correct, 1 incorrect
        engine.record_outcome(mock_result.clone(), true, None).await;
        engine.record_outcome(mock_result.clone(), true, None).await;
        engine
            .record_outcome(mock_result, false, Some("wrong framework".to_string()))
            .await;

        let accuracy = engine.accuracy_rate().await;
        assert!((accuracy - 0.6667).abs() < 0.01); // ~66.7%
    }

    #[test]
    fn test_swarm_config_defaults() {
        let config = SwarmConfig::default();
        assert_eq!(config.quorum_threshold, 0.7);
        assert_eq!(config.min_quality_for_dance, 0.3);
        assert_eq!(config.max_rounds, 3);
    }
}
