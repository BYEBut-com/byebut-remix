//! Biological Architecture Patterns Integration Tests
//!
//! Validates the 5 bio-inspired subsystems in ByeBut Sidecar:
//! 1. Honeybee Democracy (`SwarmConsensusEngine`)
//! 2. Shark IgNAR Universal Antibodies (`SharkImmuneSystem`)
//! 3. Mitochondrial Respiration & Apoptosis (`MitochondrialSystem`)
//! 4. Prokaryotic Genome Architecture (`BacterialModule` / `ModuleRegistry`)
//! 5. Distributed Octopus Nervous System (`OctopusBrain`)

use byebut_sidecar::modules::biological::{
    CentralDecision,
    DebtAntibody,
    DebtSeverity,
    Discovery,
    DiscoveryDomain,
    Evidence,
    FixStrategy,
    MitoHealthStatus,
    // Mitochondrial System
    MitochondrialSystem,
    // Bacterial Module
    ModuleGenome,
    ModuleRegistry,
    ModuleStatus,
    // Octopus Brain
    OctopusBrain,
    OctopusTask,
    Scout,
    // Shark Immune
    SharkImmuneSystem,
    SwarmConfig,
    // Swarm Consensus
    SwarmConsensusEngine,
    TaskCategory,
    TentacleOutcome,
};
use chrono::Utc;

// ── 1. HONEYBEE DEMOCRACY (Swarm Consensus) ──────────────────────────────────

struct MockDependencyScout {
    label: String,
    confidence: u8,
}

impl Scout for MockDependencyScout {
    fn id(&self) -> &str {
        "mock-dep-scout"
    }

    fn domain(&self) -> DiscoveryDomain {
        DiscoveryDomain::Dependencies
    }

    fn explore(&self, _codebase_root: &str) -> Vec<Discovery> {
        let mut results = Vec::new();
        results.push(Discovery {
            label: self.label.clone(),
            domain: DiscoveryDomain::Dependencies,
            evidence: vec![Evidence {
                source_file: "package.json".to_string(),
                description: format!("Found dependency: {}", self.label),
                confidence: self.confidence,
            }],
        });
        results
    }
}

struct MockPatternScout {
    label: String,
    confidence: u8,
}

impl Scout for MockPatternScout {
    fn id(&self) -> &str {
        "mock-pattern-scout"
    }

    fn domain(&self) -> DiscoveryDomain {
        DiscoveryDomain::CodePatterns
    }

    fn explore(&self, _codebase_root: &str) -> Vec<Discovery> {
        let mut results = Vec::new();
        results.push(Discovery {
            label: self.label.clone(),
            domain: DiscoveryDomain::CodePatterns,
            evidence: vec![Evidence {
                source_file: "src/index.ts".to_string(),
                description: format!("Found architectural idiom: {}", self.label),
                confidence: self.confidence,
            }],
        });
        results
    }
}

#[tokio::test]
async fn test_honeybee_democracy_quorum_consensus() {
    let mut config = SwarmConfig::default();
    config.quorum_threshold = 0.6; // 60% agreement needed

    let mut engine = SwarmConsensusEngine::with_config(config);

    // 2 scouts vote for Next.js, 1 scout votes for Vite
    engine.add_scout(Box::new(MockDependencyScout {
        label: "next.js".to_string(),
        confidence: 90,
    }));
    engine.add_scout(Box::new(MockPatternScout {
        label: "next.js".to_string(),
        confidence: 85,
    }));
    engine.add_scout(Box::new(MockDependencyScout {
        label: "vite".to_string(),
        confidence: 40,
    }));

    let result = engine.discover("/mock/project").await;

    // Winner should be next.js by democratic quorum
    assert_eq!(result.winner.label, "next.js");
    assert!(
        result.confidence >= 0.6,
        "Confidence should meet or exceed quorum"
    );
    assert!(result.total_votes >= 2);

    // Verify historical outcome tracking (learning feedback loop)
    engine
        .record_outcome(
            result.clone(),
            true,
            Some("Verified by build scan".to_string()),
        )
        .await;
    let accuracy = engine.accuracy_rate().await;
    assert_eq!(accuracy, 1.0);
}

// ── 2. SHARK IMMUNE SYSTEM (Universal IgNAR Antibodies) ─────────────────────

#[test]
fn test_shark_ignar_universal_antibody_scan() {
    let immune = SharkImmuneSystem::new();

    let dirty_typescript_code = r#"
        function processPayment(amount: number) {
            console.log('Processing payment for amount:', amount);
            // TODO: validate card hash before processing

            try {
                chargeCard(amount);
            } catch (err) {}
        }
    "#;

    let responses = immune.scan_code(dirty_typescript_code, "billing.ts");

    assert!(
        !responses.is_empty(),
        "Dirty code must trigger immune response"
    );
    assert!(responses.len() >= 2, "Expected multiple debt detections");

    // Must detect console.log in production with Critical severity
    let console_log_hit = responses
        .iter()
        .find(|r| r.antibody_name == "console-log-in-production");
    assert!(console_log_hit.is_some(), "Should bind to console.log");
    assert_eq!(console_log_hit.unwrap().severity, DebtSeverity::Critical);

    // Check energy cost of remediation
    let total_energy: u32 = responses.iter().map(|r| r.energy_cost).sum();
    assert!(
        total_energy > 0,
        "Remediation energy cost must be calculated"
    );
}

#[test]
fn test_shark_antibody_auto_remediation() {
    let mut immune = SharkImmuneSystem::new();

    // Register a specific antibody with refactor fix
    immune.add_antibody(DebtAntibody {
        name: "untrimmed-debugger".to_string(),
        description: "Hardcoded debugger statement".to_string(),
        pattern: r"\bdebugger;".to_string(),
        severity: DebtSeverity::Critical,
        fix: FixStrategy::Delete,
        energy_cost: 5,
        file_extensions: vec!["js".to_string(), "ts".to_string()],
    });

    let code = "function compute() { debugger; return 42; }";
    let responses = immune.scan_code(code, "compute.ts");

    let debugger_hit = responses
        .iter()
        .find(|r| r.antibody_name == "untrimmed-debugger");
    assert!(debugger_hit.is_some(), "Debugger antibody must trigger");
}

// ── 3. MITOCHONDRIAL SYSTEM (Respiration & Apoptosis) ───────────────────────

#[test]
fn test_mitochondrial_cellular_respiration_efficiency() {
    let mut mito = MitochondrialSystem::new();

    // Healthy cycle: input 100 energy, output 95 ATP, 1 leakage, 0 errors
    mito.process_event(
        100.0,
        &[19.0, 19.0, 19.0, 19.0, 19.0], // 95 ATP total
        &[0.2, 0.2, 0.2, 0.2, 0.2],      // 1.0 leakage
        &[false, false, false, false, false],
    );

    let efficiency = mito.calculate_efficiency();
    assert!(
        efficiency >= 0.90,
        "Healthy mitochondrial efficiency must be >= 90%"
    );

    let gradient = mito.energy_gradient();
    assert_eq!(gradient.stages, 5);
    assert!(gradient.potential >= 90.0);

    let health = mito.health_metrics();
    assert!(
        health.status == MitoHealthStatus::Optimal || health.status == MitoHealthStatus::Healthy,
        "System status should be healthy/optimal"
    );
}

#[test]
fn test_mitochondrial_apoptosis_on_catastrophic_failure() {
    let mut mito = MitochondrialSystem::new();

    // Inject catastrophic failures across 10 cycles (severe leaks, low ATP, errors)
    for _ in 0..10 {
        mito.process_event(
            100.0,
            &[5.0, 5.0, 5.0, 5.0, 5.0], // Only 25 ATP output (25% efficiency)
            &[10.0, 10.0, 10.0, 10.0, 10.0], // Massive leakage
            &[true, true, true, false, true], // High error rate
        );
    }

    mito.checkpoint();
    let pending = mito.pending_apoptosis();
    assert!(
        !pending.is_empty(),
        "Catastrophic mitochondrial failure must trigger apoptosis (controlled self-healing shutdown)"
    );
}

// ── 4. PROKARYOTIC BACTERIAL MODULE ARCHITECTURE ────────────────────────────

#[test]
fn test_bacterial_module_genome_and_registry() {
    let mut registry = ModuleRegistry::new();

    // Register Curfew Engine genome
    let curfew_genome = ModuleGenome::new("curfew_engine", "1.2.0")
        .with_description("Deterministic time curfew blocking AST rules")
        .with_dependency("chrono")
        .with_dependency("serde")
        .with_energy_cost(240)
        .with_input("ScreenTimeEvent")
        .with_output("RuleDecision");

    registry.register(curfew_genome.clone());

    // Register CO2 Tracker genome
    let co2_genome = ModuleGenome::new("co2_tracker", "2.0.1")
        .with_description("Batch carbon emissions computation & Merkle leaf generation")
        .with_dependency("sha2")
        .with_energy_cost(310)
        .with_input("BatchScreenTimeEvent")
        .with_output("CarbonLog");

    registry.register(co2_genome);

    assert_eq!(registry.count(), 2);
    assert!(registry.find("curfew_engine").is_some());
    assert!(registry.find("co2_tracker").is_some());

    // Check query by capability
    let input_consumers: Vec<_> = registry
        .all_modules()
        .iter()
        .filter(|e| e.genome.inputs.contains(&"ScreenTimeEvent".to_string()))
        .collect();
    assert_eq!(input_consumers.len(), 1);
    assert_eq!(input_consumers[0].genome.name, "curfew_engine");

    // Verify complexity ratio calculation
    assert!(curfew_genome.complexity_ratio() < 0.1);

    // Update status
    registry.update_status("curfew_engine", ModuleStatus::Active);
    assert_eq!(
        registry.find("curfew_engine").unwrap().status,
        ModuleStatus::Active
    );
}

// ── 5. OCTOPUS BRAIN (Distributed Semi-Autonomous Routing) ──────────────────

#[test]
fn test_octopus_brain_distributed_delegation() {
    let mut brain = OctopusBrain::new();

    // Total 8 tentacles corresponding to specialized capabilities
    assert_eq!(brain.tentacles().len(), 8);

    // High-autonomy task: FileSystem operation (autonomy default: 0.95)
    let fs_task = OctopusTask {
        task_id: "fs-1".to_string(),
        category: TaskCategory::FileSystem,
        description: "Inspect migrations directory".to_string(),
        payload: String::new(),
        urgency: 0.0,
        submitted_at: Utc::now(),
    };

    let (tentacle_idx, decision) = brain.route_task(&fs_task);

    // High autonomy tentacles are approved for autonomous execution
    assert_eq!(
        decision,
        CentralDecision::Approve,
        "High autonomy tentacle should be approved by central brain"
    );

    // Record outcome
    brain.record_outcome(
        tentacle_idx,
        TentacleOutcome {
            tentacle_id: brain.tentacles()[tentacle_idx].id.clone(),
            category: fs_task.category,
            success: true,
            output: "Migrated successfully".to_string(),
            duration_ms: 12,
            required_central_approval: false,
            completed_at: Utc::now(),
        },
    );

    // Verify stats tracking
    let stats = brain.stats();
    assert_eq!(stats.total_tentacles, 8);
    assert_eq!(stats.total_tasks, 1);
    assert!(stats.overall_success_rate > 0.0);
}

// ── 6. COMPREHENSIVE BIOLOGICAL COHESION TEST ───────────────────────────────

#[tokio::test]
async fn test_cohesive_biological_resilience_loop() {
    // Stage A: Swarm consensus determines optimal tech architecture
    let mut swarm = SwarmConsensusEngine::new();
    swarm.add_scout(Box::new(MockPatternScout {
        label: "rust-actix-tokio".to_string(),
        confidence: 95,
    }));
    let consensus = swarm.discover("/byebut/core").await;
    assert_eq!(consensus.winner.label, "rust-actix-tokio");

    // Stage B: Bacterial module wraps the consensus result as a self-describing genome
    let mut registry = ModuleRegistry::new();
    let runtime_genome = ModuleGenome::new(&consensus.winner.label, "1.0.0")
        .with_energy_cost(500)
        .with_dependency("actix-web")
        .with_dependency("tokio");
    registry.register(runtime_genome);
    assert_eq!(registry.count(), 1);

    // Stage C: Shark immune system validates zero technical debt
    let immune = SharkImmuneSystem::new();
    let clean_code = r#"
        pub async fn handle_request() -> HttpResponse {
            HttpResponse::Ok().json(serde_json::json!({"status": "healthy"}))
        }
    "#;
    let responses = immune.scan_code(clean_code, "handler.rs");
    assert!(
        responses.is_empty(),
        "Clean handler code must have zero debt responses"
    );

    // Stage D: Mitochondrial pipeline confirms >90% processing efficiency
    let mut mito = MitochondrialSystem::new();
    mito.process_event(
        100.0,
        &[19.0, 19.0, 19.0, 19.0, 19.0],
        &[0.1, 0.1, 0.1, 0.1, 0.1],
        &[false, false, false, false, false],
    );
    assert!(mito.calculate_efficiency() >= 0.90);

    mito.checkpoint();
    assert!(mito.pending_apoptosis().is_empty());
}
