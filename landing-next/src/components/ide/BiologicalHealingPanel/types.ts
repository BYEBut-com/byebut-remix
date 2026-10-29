// === Mitochondrial Types ===

export type MitoHealthStatus = 'Optimal' | 'Healthy' | 'Degraded' | 'Critical';

export interface MitochondrialHealth {
  health_metrics: {
    energy_efficiency: number;
    error_neutralization_rate: number;
    homeostasis_score: number;
    debt_apoptosis_rate: number;
    status: MitoHealthStatus;
    measured_at: string;
  };
  energy_gradient: {
    potential: number;
    leakage: number;
    efficiency: number;
    stages: number;
  };
  stages: StageHealth[];
  bottleneck: string | null;
  apoptosis_queue: ApoptosisDecision[];
  degradation_prediction: string | null;
}

export interface StageHealth {
  name: string;
  efficiency: number;
  error_rate: number;
  total_processed: number;
  input_energy: number;
  output_energy: number;
  leakage: number;
}

export interface ApoptosisDecision {
  component: string;
  reason: string;
  current_efficiency: number;
  threshold: number;
  should_restart: boolean;
  priority: number;
  decided_at: string;
}

// === Octopus Types ===

export interface OctopusStatus {
  tentacles: TentacleStatus[];
  central_decision: CentralDecision | null;
  stats: OctopusBrainStats;
}

export interface TentacleStatus {
  id: string;
  category: string;
  active_tasks: number;
  queue_size: number;
  success_rate: number;
  avg_response_time_ms: number;
}

export interface CentralDecision {
  task_id: string;
  assigned_tentacle: string;
  confidence: number;
  timestamp: string;
}

export interface OctopusBrainStats {
  total_tasks_processed: number;
  total_execution_time_ms: number;
  avg_success_rate: number;
}

// === Shark Types ===

export interface SharkStatus {
  antibody_count: number;
  last_scan: string | null;
  last_scan_results: ScanReport | null;
  custom_antibodies: DebtAntibody[];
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

export interface ImmuneResponse {
  antibody_name: string;
  severity: 'Info' | 'Warning' | 'Error' | 'Critical';
  file_path: string;
  line_number: number;
  matched_content: string;
  fix: FixStrategy;
  energy_cost: number;
  detected_at: string;
}

export interface DebtAntibody {
  name: string;
  description: string;
  pattern: string;
  severity: 'Info' | 'Warning' | 'Error' | 'Critical';
  energy_cost: number;
  file_extensions: string[];
}

export interface SeverityBreakdown {
  info: number;
  warning: number;
  error: number;
  critical: number;
}

export type FixStrategy =
  | { type: 'Refactor'; replacement: string }
  | { type: 'AddTest'; test_template: string }
  | { type: 'ExtractModule'; suggested_name: string }
  | { type: 'Delete' }
  | { type: 'AddDocumentation'; template: string }
  | { type: 'ManualReview'; reason: string };

// === Immune Types ===

export interface ImmuneStatus {
  defense_layers: DefenseLayer[];
  threat_memory: ThreatMemory[];
  overall_status: string;
}

export interface DefenseLayer {
  layer_name: string;
  active: boolean;
  threats_detected: number;
  threats_neutralized: number;
  last_activity: string;
}

export interface ThreatMemory {
  threat_id: string;
  threat_type: string;
  first_seen: string;
  last_seen: string;
  times_detected: number;
  neutralized: boolean;
}

// === Panel State ===

export type BiologicalHealingTab =
  | 'mitochondrial'
  | 'octopus'
  | 'shark'
  | 'immune'
  | 'history'
  | 'trending'
  | 'predictions'
  | 'policies'
  | 'settings'
  | 'audit';

export interface BiologicalHealingPanelState {
  activeTab: BiologicalHealingTab;

  // Mitochondrial
  mitoLoading: boolean;
  mitoHealth: MitochondrialHealth | null;
  mitoError: string | null;
  autoHealingEnabled: boolean;
  autoApoptosisEnabled: boolean;

  // Octopus
  octopusLoading: boolean;
  octopusStatus: OctopusStatus | null;
  octopusError: string | null;

  // Shark
  sharkLoading: boolean;
  sharkStatus: SharkStatus | null;
  sharkError: string | null;

  // Immune
  immuneLoading: boolean;
  immuneStatus: ImmuneStatus | null;
  immuneError: string | null;

  // Settings
  efficiencyThreshold: number;
  errorRateThreshold: number;
  homeostasisTarget: number;
}
