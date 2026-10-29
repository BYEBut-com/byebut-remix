// Types for Quantum Swarm Copilot Panel
// Mirrors Rust module types in rust-sidecar/src/modules/biological/

export type DiscoveryDomain =
  | 'dependencies'
  | 'code_patterns'
  | 'build_config'
  | 'file_structure'
  | 'runtime_environment'
  | 'database_layer'
  | 'testing_framework'
  | 'deployment_setup';

export interface Evidence {
  source_file: string;
  description: string;
  confidence: number;
}

export interface Discovery {
  label: string;
  domain: DiscoveryDomain;
  evidence: Evidence[];
}

export interface CandidateSummary {
  label: string;
  domain: DiscoveryDomain;
  vote_count: number;
  avg_quality: number;
}

export interface ConsensusResult {
  winner: Discovery;
  confidence: number;
  total_votes: number;
  winner_votes: number;
  candidates: CandidateSummary[];
  duration_ms: number;
  timestamp: string;
}

export interface SwarmDiscoverResponse {
  consensus_result: ConsensusResult;
  execution_time_ms: number;
}

export type DebtSeverity = 'info' | 'warning' | 'error' | 'critical';

export interface FixStrategy {
  type:
    'refactor' | 'add_test' | 'extract_module' | 'delete' | 'add_documentation' | 'manual_review';
  [key: string]: unknown;
}

export interface ImmuneResponse {
  antibody_name: string;
  severity: DebtSeverity;
  file_path: string;
  line_number: number;
  matched_content: string;
  fix: FixStrategy;
  energy_cost: number;
  detected_at: string;
}

export interface SeverityBreakdown {
  info: number;
  warning: number;
  error: number;
  critical: number;
}

export interface ScanReport {
  files_scanned: number;
  lines_scanned: number;
  responses: ImmuneResponse[];
  by_severity: SeverityBreakdown;
  total_energy_cost: number;
  duration_ms: number;
  timestamp: string;
}

export interface SharkScanResponse {
  scan_report: ScanReport;
  execution_time_ms: number;
}

export interface QuantumPhase {
  dimension_id: string;
  phase_angle: number;
  resonance_vector: number[];
  coherence: number;
}

export interface RealityBranch {
  branch_id: string;
  parent_timeline: string;
  phase: QuantumPhase;
  state_snapshot: unknown;
  entropy_score: number;
  stability_index: number;
  created_at: string;
  execution_log: string[];
  collapsed: boolean;
}

export interface MultiverseForkResponse {
  branch: RealityBranch;
  execution_time_ms: number;
}

export interface MultiverseCollapseResponse {
  winner: RealityBranch;
  execution_time_ms: number;
}

export type MitoHealthStatus = 'optimal' | 'healthy' | 'degraded' | 'critical';

export interface SystemHealthMetrics {
  energy_efficiency: number;
  error_neutralization_rate: number;
  homeostasis_score: number;
  debt_apoptosis_rate: number;
  status: MitoHealthStatus;
  measured_at: string;
}

export interface EnergyGradient {
  potential: number;
  leakage: number;
  efficiency: number;
  stages: number;
}

export interface MitochondrialHealthResponse {
  health_metrics: SystemHealthMetrics;
  energy_gradient: EnergyGradient;
  apoptosis_queue: unknown[];
  bottleneck: string | null;
}

export type QuantumSwarmTab = 'discovery' | 'immunization' | 'multiverse' | 'collapse' | 'health';

export interface QuantumSwarmPanelState {
  activeTab: QuantumSwarmTab;
  isLoading: boolean;
  error: string | null;
  // Discovery tab
  discoverResult: SwarmDiscoverResponse | null;
  // Immunization tab
  scanResult: SharkScanResponse | null;
  // Multiverse tab
  forkedBranches: RealityBranch[];
  selectedBranchIds: string[];
  // Collapse tab
  collapseResult: MultiverseCollapseResponse | null;
  // Health tab
  healthResult: MitochondrialHealthResponse | null;
}
