/**
 * Types para integración de 7 motores de predicción Rust en IDE Dashboard
 * Mapeados desde structs del Rust Sidecar
 */

// ─────────────────────────────────────────────────────────────────────────
// ENUMS
// ─────────────────────────────────────────────────────────────────────────

export type PredictionCategory =
  | 'performance'
  | 'security'
  | 'maintainability'
  | 'scalability'
  | 'cost_optimization'
  | 'ux_improvement'
  | 'workflow'
  | 'market_opportunity'
  | 'tech_debt'
  | 'innovation'
  | 'revenue_growth'
  | 'customer_retention'
  | 'market_penetration'
  | 'competitive_advantage'
  | 'reliability'
  | 'observability'
  | 'test_coverage'
  | 'documentation'
  | 'coppa_compliance'
  | 'gdprk_compliance'
  | 'esg_reporting'
  | 'parental_control_safety'
  | 'digital_wellness_impact'
  | 'carbon_footprint'
  | 'device_agent_security'
  | 'cloud_cost_optimization'
  | 'database_performance'
  | 'cdn_optimization'
  | 'edge_computing';

export type InsightType =
  'opportunity' | 'warning' | 'suggestion' | 'innovation' | 'market_trend' | 'technology_trend';

export type Urgency = 'critical' | 'high' | 'medium' | 'low';

export type SeverityLevel = 'critical' | 'high' | 'medium' | 'low' | 'info';

export type VulnerabilityType =
  | 'sql_injection'
  | 'xss'
  | 'csrf'
  | 'authentication'
  | 'authorization'
  | 'data_exposure'
  | 'dos'
  | 'dependency_vulnerability'
  | 'logic_flaw'
  | 'other';

// ─────────────────────────────────────────────────────────────────────────
// CODE SCAN & ANALYSIS (ImperialIntelligence)
// ─────────────────────────────────────────────────────────────────────────

export interface CodeScanResult {
  scan_id: string;
  timestamp: string;
  files_scanned: number;
  files_skipped_oversize?: number;
  lines_of_code: number;
  vulnerabilities_found: number;
  opportunities_found: number;
  tech_debt_score: number; // 0-100
  security_score: number; // 0-100
  performance_score: number; // 0-100
  maintainability_score: number; // 0-100
  overall_health_score: number; // 0-100
  duration_ms: number;
  scan_type: 'full' | 'incremental' | 'frontend' | 'backend';
  analysis_method?: 'bounded_static_heuristics';
}

export interface Vulnerability {
  id: string;
  file_path: string;
  line_number: number;
  vulnerability_type: VulnerabilityType;
  title: string;
  description: string;
  severity: SeverityLevel;
  confidence_pct: number;
  cwe_id?: string;
  owasp_category?: string;
  recommended_fix: string;
  code_snippet?: string;
  fix_effort_hours?: number;
  scan_id: string;
}

export interface OptimizationOpportunity {
  id: string;
  file_path: string;
  line_number: number;
  title: string;
  description: string;
  category: PredictionCategory;
  current_performance?: string;
  potential_improvement?: string;
  priority: number; // 1-10
  estimated_impact: string; // "High", "Medium", "Low"
  effort_level: 'quick_win' | 'medium' | 'complex';
  implementation_example?: string;
  scan_id: string;
}

// ─────────────────────────────────────────────────────────────────────────
// PREDICTIONS (PredictionEngine)
// ─────────────────────────────────────────────────────────────────────────

export interface OptimizationPrediction {
  id: string;
  title: string;
  description: string;
  category: PredictionCategory;
  impact_score: number; // 0-100
  risk_score: number; // 0-100
  effort_score: number; // 0-100
  priority_score: number; // 0-100 (computed)
  estimated_cost_usd?: number;
  estimated_time_hours?: number;
  roi_months?: number;
  confidence_pct: number; // 0-100
  implementation_steps: string[];
  related_files?: string[];
  metrics_before?: Record<string, number>;
  metrics_after?: Record<string, number>;
  dependencies?: string[];
  blockers?: string[];
  success_criteria?: string[];
  source: 'code' | 'market' | 'ai';
  generated_at: string;
}

export interface PredictionRequest {
  source: 'code' | 'market' | 'ai';
  limit?: number;
  category?: PredictionCategory;
  min_confidence?: number;
}

// ─────────────────────────────────────────────────────────────────────────
// INSIGHTS & AI (IntelligenceCore con OpenAI)
// ─────────────────────────────────────────────────────────────────────────

export interface ActionableItem {
  action: string;
  priority: Urgency;
  estimated_effort: 'quick' | 'medium' | 'complex';
  expected_benefit: string;
  dependencies?: string[];
  owner?: string;
}

export interface ComprehensiveInsight {
  insight_id: string;
  insight_type: InsightType;
  title: string;
  description: string;
  detailed_analysis: string;
  actionable_items: ActionableItem[];
  related_insights?: string[];
  confidence: number; // 0-100
  urgency: Urgency;
  data_sources: string[]; // e.g., ["code_analysis", "market_trends", "performance_metrics"]
  generated_by: 'rule_engine' | 'openai' | 'heuristic' | 'market_data';
  generated_at: string;
  expires_at?: string;
  tags?: string[];
}

export interface InsightRequest {
  context?: string;
  insight_type?: InsightType;
  focus_area?: string;
}

// ─────────────────────────────────────────────────────────────────────────
// WORKFLOW OPTIMIZER
// ─────────────────────────────────────────────────────────────────────────

export interface WorkflowOptimization {
  optimization_id: string;
  title: string;
  description: string;
  workflow_step: number;
  current_time_hours: number;
  optimized_time_hours: number;
  time_saved_pct: number;
  bottleneck_type: string;
  solution: string;
  implementation_steps: string[];
  tools_suggested?: string[];
  automation_potential: 'high' | 'medium' | 'low';
}

// ─────────────────────────────────────────────────────────────────────────
// CREATIVITY ENGINE
// ─────────────────────────────────────────────────────────────────────────

export interface CreativeIdea {
  idea_id: string;
  title: string;
  description: string;
  domain: string;
  innovation_score: number; // 0-100
  feasibility_score: number; // 0-100
  time_to_implement_days: number;
  potential_impact: string;
  similar_concepts?: string[];
  technical_approach?: string;
  resource_requirements?: string[];
  market_potential?: string;
}

// ─────────────────────────────────────────────────────────────────────────
// TECHNOLOGY RESEARCHER
// ─────────────────────────────────────────────────────────────────────────

export interface TechnologyRecommendation {
  tech_id: string;
  name: string;
  category: string;
  maturity_level: 'experimental' | 'beta' | 'stable' | 'mature';
  pros: string[];
  cons: string[];
  use_cases: string[];
  adoption_timeline_months: number;
  learning_curve: 'low' | 'medium' | 'high';
  integration_complexity: 'low' | 'medium' | 'high';
  community_size: string; // "large", "medium", "small"
  best_for_project?: boolean;
  alternative_technologies?: string[];
  resources?: {
    documentation_url?: string;
    github_url?: string;
    tutorial_url?: string;
  };
}

// ─────────────────────────────────────────────────────────────────────────
// MARKET RESEARCH ENGINE
// ─────────────────────────────────────────────────────────────────────────

export interface MarketOpportunity {
  opportunity_id: string;
  title: string;
  market_segment: string;
  description: string;
  market_size_estimate: string; // e.g., "$10B - $50B"
  growth_rate_pct: number;
  competition_level: 'low' | 'medium' | 'high' | 'very_high';
  barriers_to_entry: string[];
  key_success_factors: string[];
  target_demographics?: string[];
  geographic_focus?: string[];
  time_to_market_months: number;
  estimated_roi_pct?: number;
  risks: string[];
  partnerships_needed?: string[];
  funding_requirements?: string;
  similar_successful_companies?: string[];
}

export interface MarketTrend {
  trend_id: string;
  name: string;
  description: string;
  trend_type: 'emerging' | 'accelerating' | 'mature' | 'declining';
  growth_trajectory: 'exponential' | 'linear' | 'stable' | 'declining';
  relevance_to_byebut: number; // 0-100
  affected_segments: string[];
  timeline_years: number;
  implications: string[];
  opportunities: string[];
  threats: string[];
  data_sources: string[];
  confidence_level: 'high' | 'medium' | 'low';
}

// ─────────────────────────────────────────────────────────────────────────
// COMPREHENSIVE PREDICTIONS (New Extraordinary System)
// ─────────────────────────────────────────────────────────────────────────

export type PredictionScope = 'code' | 'code_knowledge' | 'domain' | 'comprehensive';

export type BusinessSegment =
  | 'families'
  | 'schools'
  | 'government'
  | 'healthcare'
  | 'casino'
  | 'retail'
  | 'office'
  | 'enterprise';

export interface PredictionMetadata {
  sources_used: string[];
  confidence_score: number;
  business_alignment_score: number;
  total_predictions: number;
  generated_at: string;
}

export interface ComprehensivePredictionBatch {
  predictions: OptimizationPrediction[];
  metadata: PredictionMetadata;
}

// ─────────────────────────────────────────────────────────────────────────
// AGENT STATUS & CAPABILITIES
// ─────────────────────────────────────────────────────────────────────────

export interface AgentStatusResponse {
  status: 'connected' | 'connecting' | 'disconnected' | 'error';
  version: string;
  uptime_seconds: number;
  active_modules: string[];
  capabilities: string[];
  openai_configured: boolean;
  last_prediction_at?: string;
  error_message?: string;
}

export interface AgentCapabilities {
  imperial_intelligence: boolean;
  prediction_engine: boolean;
  workflow_optimizer: boolean;
  creativity_engine: boolean;
  technology_researcher: boolean;
  market_research_engine: boolean;
  intelligence_core: boolean;
  openai_integration: boolean;
}

// ─────────────────────────────────────────────────────────────────────────
// FRONTEND ANALYSIS
// ─────────────────────────────────────────────────────────────────────────

export interface FrontendAnalysisResponse {
  analysis_id: string;
  frontend_path: string;
  analysis_type: string;
  components_analyzed: number;
  accessibility_score: number; // 0-100
  performance_score: number; // 0-100
  seo_score: number; // 0-100
  code_quality_score: number; // 0-100
  ux_recommendations: string[];
  performance_issues: string[];
  accessibility_issues: string[];
  seo_improvements: string[];
  metrics: {
    largest_contentful_paint_ms?: number;
    first_input_delay_ms?: number;
    cumulative_layout_shift?: number;
    unused_css_kb?: number;
    unused_js_kb?: number;
  };
  priority_fixes: string[];
  scan_duration_ms: number;
}

// ─────────────────────────────────────────────────────────────────────────
// PREDICTIONS PANEL STATE
// ─────────────────────────────────────────────────────────────────────────

export interface PredictionsPanelState {
  scanResult?: CodeScanResult;
  predictions: OptimizationPrediction[];
  insights: ComprehensiveInsight[];
  vulnerabilities: Vulnerability[];
  opportunities: OptimizationOpportunity[];
  workflowOptimizations?: WorkflowOptimization[];
  creativeIdeas?: CreativeIdea[];
  technologyRecommendations?: TechnologyRecommendation[];
  marketOpportunities?: MarketOpportunity[];
  frontendAnalysis?: FrontendAnalysisResponse;
  agentStatus: AgentStatusResponse;
  loading: {
    scan: boolean;
    predictions: boolean;
    insights: boolean;
    frontend: boolean;
    workflow: boolean;
    creativity: boolean;
    technology: boolean;
    market: boolean;
    autonomous_gen: boolean;
    domain: boolean;
    knowledge: boolean;
    comprehensive: boolean;
  };
  errors: {
    scan?: string;
    predictions?: string;
    insights?: string;
    frontend?: string;
    workflow?: string;
    creativity?: string;
    technology?: string;
    market?: string;
    autonomous_gen?: string;
    domain?: string;
    knowledge?: string;
    comprehensive?: string;
  };
  lastUpdate: {
    scan?: string;
    predictions?: string;
    insights?: string;
  };
}

// ─────────────────────────────────────────────────────────────────────────
// API RESPONSES
// ─────────────────────────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}

export interface ListResponse<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  timestamp: string;
}

// ─────────────────────────────────────────────────────────────────────────
// TAB TYPES
// ─────────────────────────────────────────────────────────────────────────

export type PredictionsTab =
  | 'code_analysis'
  | 'predictions'
  | 'insights'
  | 'workflow'
  | 'creativity'
  | 'technology'
  | 'market'
  | 'autonomous_gen'
  | 'domain'
  | 'knowledge'
  | 'comprehensive';
