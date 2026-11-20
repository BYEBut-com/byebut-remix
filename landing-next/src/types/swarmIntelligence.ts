/**
 * Swarm Intelligence Types
 *
 * Type definitions for AI Sovereign Orchestrator and Multi-Agent Swarm Intelligence
 * Copied from server/types/swarmIntelligence.ts for frontend use
 */

export enum TaskPriority {
  Low = 0,
  Medium = 1,
  High = 2,
  Critical = 3,
}

export interface QueuedTask {
  task_id: string;
  capability: string;
  priority: TaskPriority;
  urgency_score: number; // 0.0 - 1.0
  requires_approval: boolean;
  created_at_ms: number;
  metadata?: Record<string, unknown>;
}

export interface ExecutionFeedback {
  task_id: string;
  agent_id: string;
  capability: string;
  success: boolean;
  execution_time_ms: number;
  error_message?: string;
  timestamp_ms: number;
}

export interface AgentPerformanceMetrics {
  agent_id: string;
  total_tasks: number;
  successful_tasks: number;
  failed_tasks: number;
  undecided_tasks?: number;
  avg_execution_time_ms: number | null;
  p95_execution_time_ms?: number | null;
  success_rate: number | null;
  last_updated_ms: number | null;
  last_event_at?: string | null;
  metrics_status?: 'measured' | 'awaiting_outcome' | 'registered_no_data';
}

export interface FeedbackLoopStats {
  total_feedback: number;
  successful_feedback: number;
  total_decisions: number;
  active_agents: number;
}

export interface CoordinatorStats {
  queued_tasks: number;
  active_conflicts: number;
  pending_approvals: number;
  total_feedback: number;
  successful_feedback: number;
  active_agents: number;
}

export interface TaskRoutingDecision {
  task_id: string;
  assigned_agent_id: string;
  candidate_score: number;
  rationale: string;
}

export interface NexusMeshReport {
  engine_version: string;
  timestamp: string;
  total_agents: number;
  load_summary: {
    active_nodes: number;
    average_load_pct: number;
    max_load_pct: number;
    is_rebalance_recommended: boolean;
  };
  active_nodes: Array<{
    agent_id: string;
    name: string;
    capabilities: string[];
    status: string;
    current_load_pct: number;
    avg_latency_ms: number;
    last_heartbeat_epoch_ms: number;
  }>;
  recent_healing_events: Array<{
    node_id: string;
    event_type: string;
    timestamp_ms: number;
  }>;
  deadlocks_resolved: Array<{
    cycle_nodes: string[];
    victim_node: string;
    timestamp_ms: number;
  }>;
  feedback_stats: FeedbackLoopStats;
  coordinator_stats: CoordinatorStats;
}

export interface ConflictType {
  type: 'ResourceConflict' | 'DecisionConflict' | 'TimingConflict' | 'CapabilityConflict';
  resource?: string;
}

export interface AgentConflict {
  conflict_id: string;
  conflicting_decisions: string[];
  conflict_type: ConflictType;
  detected_at_ms: number;
  resolution_strategy?: ResolutionStrategy;
}

export type ResolutionStrategy =
  | { type: 'PrioritizeByAgent'; agent_id: string }
  | { type: 'PrioritizeByPriority' }
  | { type: 'MergeAndExecute' }
  | { type: 'RequestApproval' }
  | { type: 'RollbackAll' };

export interface AutoRouterStatus {
  status: 'healthy' | 'degraded' | 'offline';
  total_agents: number;
  queued_tasks: number;
  pending_approvals: number;
  active_conflicts: number;
  uptime_ms: number;
}

export interface AutoRouterMetrics {
  total_routed: number;
  successful_routes: number;
  failed_routes: number;
  avg_routing_latency_ms: number;
  feedback_received: number;
  learning_adjustments: number;
}
