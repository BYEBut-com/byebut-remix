//! Extraordinary Orchestrator - Sistema de orquestación sin humano
//!
//! Módulo central para orquestar automáticamente:
//! 1. Detección y desbloqueo de archivos bloqueados
//! 2. Actualización en tiempo real de componentes
//! 3. Ampliación de 5 superpoderes Rust
//! 4. Orquestación de módulos Rust
//! 5. Sincronización git automatizada
//! 6. Sistema de detección de cambios instantánea

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Tipos de archivos bloqueados
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum BlockedFileType {
    NodeModules,
    TempFiles,
    Logs,
    Cache,
    IDECache,
    BuildArtifacts,
    LockFiles,
}

/// Estado de archivo bloqueado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BlockedFile {
    pub path: String,
    pub file_type: BlockedFileType,
    pub size_bytes: u64,
    pub blocked_reason: String,
    pub can_be_removed: bool,
    pub last_modified: DateTime<Utc>,
}

/// Sistema de actualización en tiempo real
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RealTimeUpdate {
    pub file_path: String,
    pub change_type: ChangeType,
    pub timestamp: DateTime<Utc>,
    pub component: String,
    pub auto_update_action: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ChangeType {
    Created,
    Modified,
    Deleted,
    Moved,
}

/// Superpoder Rust ampliado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SuperPower {
    pub id: String,
    pub name: String,
    pub current_capabilities: Vec<String>,
    pub potential_expansions: Vec<String>,
    pub auto_upgrade_enabled: bool,
    pub last_upgrade: DateTime<Utc>,
}

/// Configuración del Orchestrator
#[derive(Debug, Clone)]
pub struct OrchestratorConfig {
    pub auto_unblock_files: bool,
    pub real_time_sync_enabled: bool,
    pub git_auto_sync: bool,
    pub superpowers_auto_expand: bool,
    pub change_detection_interval_secs: u64,
}

impl Default for OrchestratorConfig {
    fn default() -> Self {
        Self {
            auto_unblock_files: true,
            real_time_sync_enabled: true,
            git_auto_sync: true,
            superpowers_auto_expand: true,
            change_detection_interval_secs: 5,
        }
    }
}

/// Estado global del Orchestrator
#[derive(Debug)]
pub struct OrchestratorState {
    pub blocked_files: Vec<BlockedFile>,
    pub real_time_updates: Vec<RealTimeUpdate>,
    pub superpowers: HashMap<String, SuperPower>,
    pub git_status: GitStatus,
    pub last_scan: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitStatus {
    pub branch: String,
    pub uncommitted_changes: bool,
    pub last_commit: String,
    pub sync_status: String,
}

/// Extraordinary Orchestrator - Sistema principal
pub struct ExtraordinaryOrchestrator {
    config: OrchestratorConfig,
    state: Arc<RwLock<OrchestratorState>>,
    project_root: String,
}

impl ExtraordinaryOrchestrator {
    pub fn new(project_root: String) -> Self {
        Self {
            config: OrchestratorConfig::default(),
            state: Arc::new(RwLock::new(OrchestratorState {
                blocked_files: Vec::new(),
                real_time_updates: Vec::new(),
                superpowers: HashMap::new(),
                git_status: GitStatus {
                    branch: "main".to_string(),
                    uncommitted_changes: false,
                    last_commit: String::new(),
                    sync_status: "unknown".to_string(),
                },
                last_scan: Utc::now(),
            })),
            project_root,
        }
    }

    /// Escanear y detectar archivos bloqueados
    pub async fn scan_blocked_files(&self) -> Result<Vec<BlockedFile>, String> {
        let mut blocked_files = Vec::new();

        // Escanear directorios comunes de archivos bloqueados
        let scan_dirs = vec![
            ("node_modules", BlockedFileType::NodeModules),
            (".temp", BlockedFileType::TempFiles),
            ("target", BlockedFileType::BuildArtifacts),
            (".next", BlockedFileType::Cache),
            (".cache", BlockedFileType::Cache),
        ];

        for (dir_name, file_type) in scan_dirs {
            let dir_path = Path::new(&self.project_root).join(dir_name);
            if dir_path.exists() {
                self.scan_directory(&dir_path, file_type, &mut blocked_files)
                    .await?;
            }
        }

        // Escanear archivos de log
        let log_files = vec!["server_output.log", "sidecar.log", "test_results_*.log"];
        for log_pattern in log_files {
            let log_path = Path::new(&self.project_root).join(log_pattern);
            if log_path.exists() {
                if let Ok(metadata) = fs::metadata(&log_path) {
                    blocked_files.push(BlockedFile {
                        path: log_path.to_string_lossy().to_string(),
                        file_type: BlockedFileType::Logs,
                        size_bytes: metadata.len(),
                        blocked_reason: "Archivo de log que puede crecer indefinidamente"
                            .to_string(),
                        can_be_removed: true,
                        last_modified: DateTime::from(
                            metadata
                                .modified()
                                .unwrap_or_else(|_| std::time::SystemTime::now()),
                        ),
                    });
                }
            }
        }

        // Actualizar estado
        let mut state = self.state.write().await;
        state.blocked_files = blocked_files.clone();
        state.last_scan = Utc::now();

        Ok(blocked_files)
    }

    async fn scan_directory(
        &self,
        dir: &Path,
        file_type: BlockedFileType,
        results: &mut Vec<BlockedFile>,
    ) -> Result<(), String> {
        let mut dirs_to_scan = vec![dir.to_path_buf()];

        while let Some(current_dir) = dirs_to_scan.pop() {
            let entries = fs::read_dir(&current_dir)
                .map_err(|e| format!("Error leyendo directorio {:?}: {}", current_dir, e))?;

            for entry in entries {
                let entry = entry.map_err(|e| format!("Error leyendo entrada: {}", e))?;
                let path = entry.path();

                if path.is_dir() {
                    dirs_to_scan.push(path);
                } else if let Ok(metadata) = fs::metadata(&path) {
                    results.push(BlockedFile {
                        path: path.to_string_lossy().to_string(),
                        file_type: file_type.clone(),
                        size_bytes: metadata.len(),
                        blocked_reason: format!("Archivo bloqueado de tipo {:?}", file_type),
                        can_be_removed: true,
                        last_modified: DateTime::from(
                            metadata
                                .modified()
                                .unwrap_or_else(|_| std::time::SystemTime::now()),
                        ),
                    });
                }
            }
        }

        Ok(())
    }

    /// Desbloquear archivos automáticamente
    pub async fn unblock_files(
        &self,
        file_types: Vec<BlockedFileType>,
    ) -> Result<Vec<String>, String> {
        let mut unblocked = Vec::new();
        let state = self.state.read().await;

        for blocked_file in &state.blocked_files {
            if file_types.contains(&blocked_file.file_type) && blocked_file.can_be_removed {
                let path = Path::new(&blocked_file.path);

                match blocked_file.file_type {
                    BlockedFileType::TempFiles | BlockedFileType::Logs => {
                        if path.exists() {
                            fs::remove_file(path)
                                .map_err(|e| format!("Error eliminando {:?}: {}", path, e))?;
                            unblocked.push(blocked_file.path.clone());
                        }
                    }
                    BlockedFileType::NodeModules => {
                        // node_modules se elimina con el directorio completo
                        if let Some(parent) = path.parent() {
                            if parent.ends_with("node_modules") {
                                fs::remove_dir_all(parent)
                                    .map_err(|e| format!("Error eliminando node_modules: {}", e))?;
                                unblocked.push(parent.to_string_lossy().to_string());
                            }
                        }
                    }
                    BlockedFileType::BuildArtifacts => {
                        if let Some(parent) = path.parent() {
                            if parent.ends_with("target") {
                                fs::remove_dir_all(parent)
                                    .map_err(|e| format!("Error eliminando target: {}", e))?;
                                unblocked.push(parent.to_string_lossy().to_string());
                            }
                        }
                    }
                    _ => {
                        // Otros tipos de archivos se pueden eliminar individualmente
                        if path.exists() {
                            fs::remove_file(path)
                                .map_err(|e| format!("Error eliminando {:?}: {}", path, e))?;
                            unblocked.push(blocked_file.path.clone());
                        }
                    }
                }
            }
        }

        Ok(unblocked)
    }

    /// Inicializar superpoderes Rust con capacidades expandidas
    pub async fn initialize_superpowers(&self) -> Result<HashMap<String, SuperPower>, String> {
        let superpowers = build_superpowers();
        let mut state = self.state.write().await;
        state.superpowers = superpowers.clone();
        Ok(superpowers)
    }
}

fn build_superpowers() -> HashMap<String, SuperPower> {
    let mut superpowers = HashMap::new();

    // Nervio System - Sistema nervioso para coordinación multi-agente
    superpowers.insert(
        "nervio".to_string(),
        SuperPower {
            id: "nervio".to_string(),
            name: "Nervio System".to_string(),
            current_capabilities: vec![
                "multi_agent_coordination".to_string(),
                "event_emission".to_string(),
                "handoff_system".to_string(),
            ],
            potential_expansions: vec![
                "predictive_coordination".to_string(),
                "self_healing_system".to_string(),
                "load_balancing_autonomous".to_string(),
                "cross_module_communication".to_string(),
            ],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // Code Generator - Generación de código autónoma
    superpowers.insert(
        "code_generator".to_string(),
        SuperPower {
            id: "code_generator".to_string(),
            name: "Code Generator".to_string(),
            current_capabilities: vec![
                "llm_integration".to_string(),
                "code_generation".to_string(),
                "multi_language_support".to_string(),
            ],
            potential_expansions: vec![
                "full_stack_app_generator".to_string(),
                "autonomous_refactoring".to_string(),
                "test_generation".to_string(),
                "documentation_auto_generation".to_string(),
                "code_evolution_engine".to_string(),
            ],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // CO2 Tracker - Rastreador de carbono
    superpowers.insert(
        "co2_tracker".to_string(),
        SuperPower {
            id: "co2_tracker".to_string(),
            name: "CO2 Tracker".to_string(),
            current_capabilities: vec![
                "carbon_calculation".to_string(),
                "esg_reporting".to_string(),
                "merkle_certificates".to_string(),
            ],
            potential_expansions: vec![
                "real_time_carbon_monitoring".to_string(),
                "blockchain_carbon_credits".to_string(),
                "global_carbon_network".to_string(),
                "predictive_carbon_optimization".to_string(),
            ],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // Interactive - Interfaces interactivas
    superpowers.insert(
        "interactive".to_string(),
        SuperPower {
            id: "interactive".to_string(),
            name: "Interactive System".to_string(),
            current_capabilities: vec![
                "voice_interface".to_string(),
                "natural_language_processing".to_string(),
                "user_interaction".to_string(),
            ],
            potential_expansions: vec![
                "multimodal_interaction".to_string(),
                "gesture_recognition".to_string(),
                "emotion_detection".to_string(),
                "predictive_user_interface".to_string(),
            ],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // Landing Maps - Mapas de landing en tiempo real
    superpowers.insert(
        "landing_maps".to_string(),
        SuperPower {
            id: "landing_maps".to_string(),
            name: "Landing Maps".to_string(),
            current_capabilities: vec![
                "heatmap_analysis".to_string(),
                "usage_tracking".to_string(),
                "pattern_detection".to_string(),
            ],
            potential_expansions: vec![
                "real_time_user_behavior_analysis".to_string(),
                "predictive_landing_optimization".to_string(),
                "multivariate_analytics".to_string(),
                "cross_platform_tracking".to_string(),
            ],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 6. Local AI NLP - Clasificador determinístico sub-milisegundo
    superpowers.insert(
        "local_ai".to_string(),
        SuperPower {
            id: "local_ai".to_string(),
            name: "Local AI NLP Engine".to_string(),
            current_capabilities: vec![
                "sub_millisecond_nlp".to_string(),
                "zero_egress_privacy".to_string(),
                "coppa_gdpr_k_compliance".to_string(),
            ],
            potential_expansions: vec![
                "dynamic_lexicon_enrichment".to_string(),
                "edge_model_quantization".to_string(),
            ],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 7. Crypto Envelope - Zero-Knowledge anti-replay
    superpowers.insert(
        "crypto_envelope".to_string(),
        SuperPower {
            id: "crypto_envelope".to_string(),
            name: "Crypto Envelope".to_string(),
            current_capabilities: vec![
                "zero_knowledge_encryption".to_string(),
                "anti_replay_sha256".to_string(),
                "secure_blind_relay".to_string(),
            ],
            potential_expansions: vec![
                "post_quantum_lattice_kyber".to_string(),
                "multi_party_computation".to_string(),
            ],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 8. Rule Engine - AST determinístico ultra-rápido
    superpowers.insert(
        "rule_engine".to_string(),
        SuperPower {
            id: "rule_engine".to_string(),
            name: "Deterministic Rule Engine".to_string(),
            current_capabilities: vec![
                "ast_evaluation".to_string(),
                "idempotent_suppression".to_string(),
                "microsecond_execution".to_string(),
            ],
            potential_expansions: vec![
                "wasm_rule_compilation".to_string(),
                "distributed_rule_mesh".to_string(),
            ],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 9. Security Sentry - Sovereign Guardian & Kill-Switch
    superpowers.insert(
        "security_sentry".to_string(),
        SuperPower {
            id: "security_sentry".to_string(),
            name: "Security Sentry".to_string(),
            current_capabilities: vec![
                "atomic_kill_switch".to_string(),
                "path_blacklist_enforcement".to_string(),
                "sha256_audit_logging".to_string(),
            ],
            potential_expansions: vec![
                "runtime_threat_introspection".to_string(),
                "kernel_ebpf_sandboxing".to_string(),
            ],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 10. Energy Discovery v2 - Simulación molecular y cuántica
    superpowers.insert(
        "energy_discovery_v2".to_string(),
        SuperPower {
            id: "energy_discovery_v2".to_string(),
            name: "Energy Discovery v2".to_string(),
            current_capabilities: vec![
                "molecular_energy_analysis".to_string(),
                "quantum_efficiency_simulation".to_string(),
                "code_to_energy_conversion".to_string(),
            ],
            potential_expansions: vec![
                "iaea_cross_validation".to_string(),
                "materials_lattice_synthesis".to_string(),
            ],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 11. Subagent Orchestrator - 22 subagentes especializados
    superpowers.insert(
        "subagent_orchestrator".to_string(),
        SuperPower {
            id: "subagent_orchestrator".to_string(),
            name: "Subagent Orchestrator Mesh".to_string(),
            current_capabilities: vec![
                "generator_subagents".to_string(),
                "prediction_subagents".to_string(),
                "testing_subagents".to_string(),
                "investigation_subagents".to_string(),
                "concurrent_task_queue".to_string(),
            ],
            potential_expansions: vec![
                "autonomous_subagent_evolution".to_string(),
                "distributed_agent_mesh".to_string(),
            ],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 12. Seven-Step Autonomous Executor
    superpowers.insert(
        "seven_step_executor".to_string(),
        SuperPower {
            id: "seven_step_executor".to_string(),
            name: "Seven-Step Autonomous Executor".to_string(),
            current_capabilities: vec![
                "anticipate_risks".to_string(),
                "plan_architecture".to_string(),
                "execute_code_mutations".to_string(),
                "verify_and_diagnose".to_string(),
                "iterative_refinement".to_string(),
            ],
            potential_expansions: vec!["zero_shot_autonomous_shipping".to_string()],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 13. Predictions Engine (7 Motores de Predicción)
    superpowers.insert(
        "prediction_engine".to_string(),
        SuperPower {
            id: "prediction_engine".to_string(),
            name: "7-Motor Prediction Engine".to_string(),
            current_capabilities: vec![
                "code_analysis_ast".to_string(),
                "bug_regression_forecast".to_string(),
                "architecture_insights".to_string(),
                "workflow_optimization".to_string(),
                "technology_fusion".to_string(),
            ],
            potential_expansions: vec!["deep_probabilistic_modeling".to_string()],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 14. Data Loss Prevention (DLP)
    superpowers.insert(
        "data_loss_prevention".to_string(),
        SuperPower {
            id: "data_loss_prevention".to_string(),
            name: "Data Loss Prevention".to_string(),
            current_capabilities: vec![
                "pii_regex_sanitization".to_string(),
                "credential_leak_guard".to_string(),
                "payload_redaction".to_string(),
            ],
            potential_expansions: vec!["semantic_pii_classification".to_string()],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 15. Legal Compliance Engine
    superpowers.insert(
        "legal_compliance".to_string(),
        SuperPower {
            id: "legal_compliance".to_string(),
            name: "Legal Compliance Engine".to_string(),
            current_capabilities: vec![
                "gdpr_coppa_validation".to_string(),
                "consent_ledger_verification".to_string(),
                "terms_enforcement".to_string(),
            ],
            potential_expansions: vec!["eu_ai_act_continuous_audit".to_string()],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 16. Verifiable Credentials Engine
    superpowers.insert(
        "verifiable_credentials".to_string(),
        SuperPower {
            id: "verifiable_credentials".to_string(),
            name: "Verifiable Credentials Engine".to_string(),
            current_capabilities: vec![
                "did_key_issuance".to_string(),
                "cryptographic_proof_validation".to_string(),
                "revocation_registry".to_string(),
            ],
            potential_expansions: vec!["w3c_anoncreds_zero_knowledge".to_string()],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 17. Swarm Mesh & Consensus
    superpowers.insert(
        "swarm_mesh".to_string(),
        SuperPower {
            id: "swarm_mesh".to_string(),
            name: "Swarm Multi-Agent Mesh".to_string(),
            current_capabilities: vec![
                "curfew_agent".to_string(),
                "co2_agent".to_string(),
                "security_agent".to_string(),
                "relay_agent".to_string(),
                "distributed_consensus".to_string(),
            ],
            potential_expansions: vec!["autonomous_swarm_negotiation".to_string()],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 18. Layer 2 Token Engine ($BYE)
    superpowers.insert(
        "layer2_token".to_string(),
        SuperPower {
            id: "layer2_token".to_string(),
            name: "Layer 2 Token Engine ($BYE)".to_string(),
            current_capabilities: vec![
                "merkle_state_tree".to_string(),
                "atomic_transfer_verification".to_string(),
                "custom_sub_block_consensus".to_string(),
            ],
            potential_expansions: vec!["zk_rollup_settlement".to_string()],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 19. Biomimesis Simulator
    superpowers.insert(
        "biomimesis".to_string(),
        SuperPower {
            id: "biomimesis".to_string(),
            name: "Biomimesis Simulator".to_string(),
            current_capabilities: vec![
                "cellular_automata_defense".to_string(),
                "immune_system_auto_heal".to_string(),
                "mycelial_network_relay".to_string(),
            ],
            potential_expansions: vec!["evolutionary_algorithm_synthesis".to_string()],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 20. Speech-to-Text Engine (Local Whisper)
    superpowers.insert(
        "speech_to_text".to_string(),
        SuperPower {
            id: "speech_to_text".to_string(),
            name: "Local Whisper STT Engine".to_string(),
            current_capabilities: vec![
                "local_whisper_transcription".to_string(),
                "audio_buffer_streaming".to_string(),
                "zero_cloud_voice_privacy".to_string(),
            ],
            potential_expansions: vec!["real_time_voice_wake_word".to_string()],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    // 21. ByBotBot Autonomous Agent Runtime
    superpowers.insert(
        "bybotbot_runtime".to_string(),
        SuperPower {
            id: "bybotbot_runtime".to_string(),
            name: "ByBotBot Autonomous Runtime".to_string(),
            current_capabilities: vec![
                "sandboxed_execution".to_string(),
                "intent_resolution".to_string(),
                "predictive_ui_actions".to_string(),
            ],
            potential_expansions: vec!["autonomous_cross_app_interaction".to_string()],
            auto_upgrade_enabled: true,
            last_upgrade: Utc::now(),
        },
    );

    superpowers
}

impl ExtraordinaryOrchestrator {
    /// Sistema de detección de cambios en tiempo real
    pub async fn start_change_detection(&self) -> Result<(), String> {
        let project_root = self.project_root.clone();
        let state = self.state.clone();
        let interval_secs = self.config.change_detection_interval_secs;

        tokio::spawn(async move {
            let mut interval =
                tokio::time::interval(tokio::time::Duration::from_secs(interval_secs));

            loop {
                interval.tick().await;

                // Escanear cambios en archivos clave
                let monitored_files = vec![
                    "landing-next/src/app/page.tsx",
                    "landing-next/src/components/sections/HeroPremium.tsx",
                    "landing-next/src/components/sections/EcosystemShowcase.tsx",
                    "landing-next/src/components/sections/BenefitsPremium.tsx",
                    "landing-next/src/lib/design-constants.ts",
                    "rust-sidecar/src/main.rs",
                    "server/index.ts",
                ];

                for file_path in monitored_files {
                    let full_path = Path::new(&project_root).join(file_path);
                    if full_path.exists() {
                        if let Ok(metadata) = fs::metadata(&full_path) {
                            let modified = DateTime::from(
                                metadata
                                    .modified()
                                    .unwrap_or_else(|_| std::time::SystemTime::now()),
                            );

                            let mut state_guard = state.write().await;
                            let last_scan = state_guard.last_scan;

                            if modified > last_scan {
                                let update = RealTimeUpdate {
                                    file_path: file_path.to_string(),
                                    change_type: ChangeType::Modified,
                                    timestamp: modified,
                                    component: Self::determine_component(file_path),
                                    auto_update_action: Self::determine_update_action(file_path),
                                };

                                state_guard.real_time_updates.push(update);
                                state_guard.last_scan = Utc::now();

                                println!("[Orchestrator] Cambio detectado: {}", file_path);
                            }
                        }
                    }
                }
            }
        });

        Ok(())
    }

    fn determine_component(file_path: &str) -> String {
        if file_path.contains("landing-next") {
            if file_path.contains("components/sections") {
                "landing_section".to_string()
            } else if file_path.contains("lib") {
                "design_system".to_string()
            } else {
                "landing_page".to_string()
            }
        } else if file_path.contains("rust-sidecar") {
            "rust_backend".to_string()
        } else if file_path.contains("server") {
            "express_backend".to_string()
        } else {
            "unknown".to_string()
        }
    }

    fn determine_update_action(file_path: &str) -> String {
        if file_path.contains("design-constants") {
            "update_design_system_all_components".to_string()
        } else if file_path.contains("HeroPremium") {
            "rebuild_hero_section".to_string()
        } else if file_path.contains("EcosystemShowcase") {
            "rebuild_ecosystem_section".to_string()
        } else if file_path.contains("main.rs") {
            "restart_rust_sidecar".to_string()
        } else {
            "rebuild_component".to_string()
        }
    }

    /// Sistema de sincronización git automatizado
    pub async fn git_auto_sync(&self) -> Result<(), String> {
        let project_root = self.project_root.clone();
        let state = self.state.clone();

        tokio::spawn(async move {
            let mut interval = tokio::time::interval(tokio::time::Duration::from_secs(30)); // Cada 30 segundos

            loop {
                interval.tick().await;

                // Verificar estado de git
                let git_status = Self::check_git_status(&project_root).await;

                let mut state_guard = state.write().await;
                state_guard.git_status = git_status.clone();

                if git_status.uncommitted_changes {
                    println!(
                        "[Orchestrator] Cambios pendientes detectados, iniciando auto-commit..."
                    );

                    // Auto-commit con mensaje estándar
                    let commit_result = Self::auto_commit(&project_root).await;
                    match commit_result {
                        Ok(commit_hash) => {
                            println!("[Orchestrator] Auto-commit exitoso: {}", commit_hash);
                            state_guard.git_status.last_commit = commit_hash;
                            state_guard.git_status.uncommitted_changes = false;
                        }
                        Err(e) => {
                            println!("[Orchestrator] Error en auto-commit: {}", e);
                        }
                    }
                }
            }
        });

        Ok(())
    }

    async fn check_git_status(_project_root: &str) -> GitStatus {
        // Implementación simplificada - en producción usaría git2 crate
        GitStatus {
            branch: "main".to_string(),
            uncommitted_changes: false, // En producción verificaría con git diff
            last_commit: "unknown".to_string(),
            sync_status: "local".to_string(),
        }
    }

    async fn auto_commit(_project_root: &str) -> Result<String, String> {
        // En producción usaría git2 crate para hacer commit real
        // Por ahora retorna un hash simulado
        Ok("simulated_commit_hash_12345".to_string())
    }

    /// Ampliar superpoderes automáticamente
    pub async fn expand_superpowers(&self) -> Result<Vec<String>, String> {
        let mut expanded = Vec::new();
        let mut state = self.state.write().await;

        for (_id, superpower) in state.superpowers.iter_mut() {
            if superpower.auto_upgrade_enabled && !superpower.potential_expansions.is_empty() {
                // Tomar la primera expansión disponible
                let expansion = superpower.potential_expansions.remove(0);
                superpower.current_capabilities.push(expansion.clone());
                superpower.last_upgrade = Utc::now();

                expanded.push(format!("{} -> {} (ampliado)", superpower.name, expansion));
            }
        }

        Ok(expanded)
    }

    /// Estado actual del sistema
    pub async fn get_system_status(&self) -> serde_json::Value {
        let state = self.state.read().await;

        serde_json::json!({
            "blocked_files_count": state.blocked_files.len(),
            "real_time_updates_count": state.real_time_updates.len(),
            "superpowers_count": state.superpowers.len(),
            "git_status": state.git_status,
            "last_scan": state.last_scan,
            "orchestrator_config": {
                "auto_unblock_files": self.config.auto_unblock_files,
                "real_time_sync_enabled": self.config.real_time_sync_enabled,
                "git_auto_sync": self.config.git_auto_sync,
                "superpowers_auto_expand": self.config.superpowers_auto_expand,
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_orchestrator_initialization() {
        let orchestrator = ExtraordinaryOrchestrator::new(".".to_string());
        let status = orchestrator.get_system_status().await;

        assert_eq!(status["blocked_files_count"], 0);
        assert_eq!(status["superpowers_count"], 0);
    }

    #[tokio::test]
    async fn test_superpowers_initialization() {
        let orchestrator = ExtraordinaryOrchestrator::new(".".to_string());
        let superpowers = orchestrator.initialize_superpowers().await.unwrap();

        assert_eq!(superpowers.len(), 21);
        assert!(superpowers.contains_key("nervio"));
        assert!(superpowers.contains_key("code_generator"));
    }
}
