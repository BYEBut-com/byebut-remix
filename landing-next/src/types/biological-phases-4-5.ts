/**
 * Biological Healing System — Phase 4 & 5 Types
 * Phase 4: Historical Metrics & Trending (90-day analysis)
 * Phase 5: Prediction Engine (ARIMA + degradation forecasting)
 */

// ── Phase 4: Historical Data Point ──────────────────────────────────────────

export interface HistoricalDataPoint {
  timestamp: string; // ISO 8601
  efficiency: number; // 0.0 - 1.0
  error_rate: number; // 0.0 - 1.0
  homeostasis: number; // 0.0 - 1.0
}

// ── Phase 4: Anomaly Detection ──────────────────────────────────────────────

export interface Anomaly {
  timestamp: string;
  metric: 'efficiency' | 'error_rate' | 'homeostasis';
  value: number;
  z_score: number;
  severity: 'low' | 'medium' | 'high';
}

// ── Phase 4: Trending Analysis ──────────────────────────────────────────────

export interface TrendingMetrics {
  slope: number;
  r_squared: number; // 0.0 - 1.0, goodness of fit
  forecast_7days: number[]; // Next 7 days predicted values
  anomalies: Anomaly[];
  trend_direction: 'improving' | 'stable' | 'degrading';
}

// ── Phase 4: History Query ──────────────────────────────────────────────────

export interface HistoryQuery {
  system_type?: string;
  days?: number; // 1-90, default 90
  group_by?: 'hour' | 'day'; // Aggregation interval
}

export interface HistoryResponse {
  data: HistoricalDataPoint[];
  count: number;
  days_requested: number;
  group_by: string;
  generated_at: string;
}

// ── Phase 4: Export Request ─────────────────────────────────────────────────

export interface MetricsExportRequest {
  system_type: string;
  format: 'csv' | 'json';
  days: number; // 1-90
  metrics?: string[]; // ['efficiency', 'error_rate', 'homeostasis']
}

// ── Phase 5: Risk Level ─────────────────────────────────────────────────────

export type RiskLevel = 'Stable' | 'Risky' | 'Critical';

// Stable: < 1% degradation/week
// Risky: 1-5% degradation/week
// Critical: > 5% degradation/week

// ── Phase 5: Prediction Query ──────────────────────────────────────────────

export interface PredictionQuery {
  system_type?: string;
  days?: number; // 1-90, default 90
  confidence?: number; // 0.68 or 0.95, default 0.68
}

// ── Phase 5: Prediction Response ────────────────────────────────────────────

export interface PredictionResponse {
  forecast: number[]; // 7 days ahead
  confidence_intervals: Array<[number, number]>; // [lower, upper] bounds
  model: 'arima' | 'linear_regression';
  mae: number; // Mean Absolute Error
  rmse: number; // Root Mean Square Error
  risk_level: RiskLevel;
  estimated_mtbf_hours: number; // Mean Time Between Failures
  recommended_actions: string[]; // Action recommendations based on risk
}

// ── Phase 5: Degradation Analysis ──────────────────────────────────────────

export interface DegradationAnalysis {
  current_efficiency: number;
  degradation_rate: number; // % per day
  mtbf_hours: number;
  risk_level: RiskLevel;
  confidence: number; // 0.0 - 1.0
  message: string;
}

// ── Phase 5: Recovery Estimate ─────────────────────────────────────────────

export interface RecoveryEstimate {
  current_efficiency: number;
  degradation_rate: number;
  estimated_hours: number;
  recovery_trajectory: number[]; // Hourly for next 24h
  confidence: number; // 0.0 - 1.0
  based_on_samples: number;
}

// ── Phase 5: Simulation Scenario ────────────────────────────────────────────

export interface SimulationScenario {
  scenario: 'high_load' | 'gradual_degradation' | 'sudden_failure';
  duration_hours: number; // 1-72
}

export interface SimulationResult {
  scenario: string;
  duration_hours: number;
  hourly_points: number[]; // Efficiency at each hour
  final_efficiency: number;
  risk_during_scenario: RiskLevel;
}

// ── Combined View for Dashboard ────────────────────────────────────────────

export interface BiologicalMetricsView {
  // Phase 4
  historical: HistoricalDataPoint[];
  trending: TrendingMetrics;

  // Phase 5
  prediction: PredictionResponse | null;
  recovery: RecoveryEstimate | null;

  // Metadata
  last_updated: string;
  data_quality: number; // 0-100, percentage of valid data
}

// ── API Client Functions (exported from hooks/useBiologicalMetrics) ────────

export interface UseBiologicalMetricsResult {
  // Queries
  getHistory: (query: HistoryQuery) => Promise<HistoryResponse>;
  getTrending: (query: PredictionQuery) => Promise<TrendingMetrics>;
  exportMetrics: (request: MetricsExportRequest) => Promise<Blob>;

  // Predictions
  predictDegradation: (query: PredictionQuery) => Promise<PredictionResponse>;
  predictRecovery: (query: PredictionQuery) => Promise<RecoveryEstimate>;
  simulateDegradation: (scenario: SimulationScenario) => Promise<SimulationResult>;

  // State
  loading: boolean;
  error: string | null;
}

// ── Chart Data for Recharts ────────────────────────────────────────────────

export interface ChartDataPoint {
  timestamp: string; // For X-axis labels
  efficiency: number;
  error_rate: number;
  homeostasis: number;
  forecast?: number; // For forecast line
  confidence_low?: number; // CI lower bound
  confidence_high?: number; // CI upper bound
}

// ── UI Components State ────────────────────────────────────────────────────

export interface HistoricalMetricsChartProps {
  data: HistoricalDataPoint[];
  loading?: boolean;
  timeRange: 'last7d' | 'last30d' | 'last90d';
  onTimeRangeChange: (range: 'last7d' | 'last30d' | 'last90d') => void;
  onExport: (format: 'csv' | 'json') => void;
}

export interface TrendingAnalysisPanelProps {
  trending: TrendingMetrics | null;
  loading?: boolean;
}

export interface PredictionPanelProps {
  prediction: PredictionResponse | null;
  recovery: RecoveryEstimate | null;
  loading?: boolean;
  onSimulate: (scenario: SimulationScenario) => void;
}

export interface AnomalyBadgeProps {
  anomaly: Anomaly;
  onClick?: () => void;
}

export interface RiskGaugeProps {
  risk_level: RiskLevel;
  mtbf_hours: number;
}

// ── Hooks State ────────────────────────────────────────────────────────────

export interface HistoricalMetricsState {
  data: HistoricalDataPoint[];
  trending: TrendingMetrics | null;
  loaded: boolean;
  error: string | null;
  lastUpdated: Date | null;
}

export interface PredictionState {
  prediction: PredictionResponse | null;
  recovery: RecoveryEstimate | null;
  simulation: SimulationResult | null;
  loaded: boolean;
  error: string | null;
  lastUpdated: Date | null;
}
