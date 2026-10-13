// === RAG Processing Types ===
export type ProcessingPath =
  | 'LocalOnly'
  | 'LocalWithContext'
  | 'LocalWithLLM'
  | 'LLMOnly'
  | 'HybridCascade';

export interface LatencyBreakdown {
  local_ai_us: number;
  context_retrieval_us: number;
  llm_call_us: number;
  decision_logic_us: number;
  total_overhead_us: number;
}

export type ProcessingDecision =
  | {
      type: 'ImmediateAction';
      evaluation: Record<string, unknown>;
      action: string;
      reasoning: string;
      confidence_path: string;
      latency_us: number;
      estimated_savings_usd: number;
    }
  | {
      type: 'NeedsContext';
      evaluation: Record<string, unknown>;
      retrieved_context: LocalSearchResult[];
      context_quality_score: number;
      suggested_analysis: string;
      confidence_path: string;
      latency_us: number;
      estimated_savings_usd: number;
    }
  | {
      type: 'RequiresLLM';
      evaluation: Record<string, unknown>;
      retrieved_context: LocalSearchResult[];
      llm_query: string;
      estimated_cost_usd: number;
      fallback_reason: string;
      confidence_path: string;
      latency_us: number;
    }
  | {
      type: 'SafeProcessing';
      evaluation: Record<string, unknown>;
      safety_analysis: string;
      confidence_path: string;
      latency_us: number;
      estimated_savings_usd: number;
    };

export interface RAGProcessingResult {
  decision: ProcessingDecision | Record<string, unknown>;
  final_response: string;
  confidence: number;
  processing_path: ProcessingPath;
  cost_usd: number;
  savings_usd: number;
  total_latency_us: number;
  breakdown: LatencyBreakdown;
  timestamp: string;
  request_id: string;
  user_id: string;
}

export interface ProcessingSummary {
  total_latency_ms: number;
  local_ai_latency_us: number;
  context_retrieval_us: number;
  llm_call_us: number;
  decision_logic_us: number;
  cost_usd: number;
  savings_usd: number;
  processing_path: string;
}

// === IAEA Types ===
export type NuclearCategoryType =
  | 'ClimateChange'
  | 'WaterManagement'
  | 'FoodAgriculture'
  | 'NuclearSafety'
  | 'NuclearSecurity'
  | 'EnvironmentalProtection'
  | 'Health'
  | 'Industry'
  | 'Energy';

export interface IsotopicData {
  elements: string[];
  measurement_methods: string[];
  data_quality_score: number;
}

export interface IaeaPublication {
  publication_id: string;
  title: string;
  authors: string[];
  nuclear_category: NuclearCategoryType | string;
  isotopic_data: IsotopicData | null;
  protocols: string[];
  confidence_score: number;
}

export interface NuclearProtocol {
  protocol_id: string;
  name: string;
  category: string;
  description: string;
  implementation_steps: string[];
  compliance_standards: string[];
  effectiveness_score: number;
}

export interface IaeaSyncData {
  sync_id: string;
  source: string;
  status: 'Pending' | 'InProgress' | 'Completed' | 'Failed' | string;
  records_synced: number;
  last_sync: string;
  next_sync: string;
}

// === Local Knowledge Types ===
export interface LocalSearchResult {
  chunk_id: string;
  content: string;
  similarity: number;
  source_document: string;
  metadata: Record<string, unknown>;
}

// === Metrics Types ===
export interface AccuracyMetrics {
  true_positives: number;
  false_positives: number;
  true_negatives: number;
  false_negatives: number;
  precision: number;
  recall: number;
  f1_score: number;
}

export interface PathDistribution {
  local_only: number;
  local_with_context: number;
  local_with_llm: number;
  hybrid_cascade: number;
}

export interface CostEfficiency {
  avg_cost_per_request: number;
  avg_savings_per_request: number;
  cost_percentage_local: number;
  cost_percentage_llm: number;
  roi_multiplier: number;
}

export interface KnowledgeMetrics {
  total_queries_processed: number;
  total_cost_usd: number;
  total_savings_usd: number;
  avg_latency_ms: number;
  accuracy_metrics: AccuracyMetrics;
  path_distribution: PathDistribution;
  cost_efficiency: CostEfficiency;
}

// === Knowledge Graph Types ===
export interface GraphNode {
  id: string;
  label: string;
  type: 'concept' | 'publication' | 'protocol' | 'source';
  confidence?: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  label: string;
  strength?: number;
}

export interface KnowledgeGraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

// === Panel State ===
export type KnowledgeSynthesizerTab = 'query' | 'iaea' | 'local' | 'metrics' | 'graph';

export interface KnowledgeSynthesizerPanelState {
  activeTab: KnowledgeSynthesizerTab;
  // Query tab
  queryInput: string;
  queryLoading: boolean;
  ragResult: RAGProcessingResult | null;
  queryError: string | null;
  forceLLM: boolean;
  contextLimit: number;
  // IAEA tab
  iaeaCategory: string;
  iaeaLoading: boolean;
  iaeaPublications: IaeaPublication[];
  iaeaProtocols: NuclearProtocol[];
  iaeaError: string | null;
  iaeaSyncLoading: boolean;
  iaeaSyncData: IaeaSyncData | null;
  // Local tab
  localQueryInput: string;
  localLoading: boolean;
  localResults: LocalSearchResult[];
  localError: string | null;
  localTopK: number;
  // Metrics tab
  metricsLoading: boolean;
  metrics: KnowledgeMetrics | null;
  metricsError: string | null;
  // Graph tab
  graphLoading: boolean;
  graphError: string | null;
  // Cost tracking
  totalCost: number;
  totalSavings: number;
  costHistory: Array<{ timestamp: string; cost: number; savings: number }>;
}
