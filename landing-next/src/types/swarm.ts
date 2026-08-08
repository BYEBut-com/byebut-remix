export type SwarmAutonomyLevel = 'manual' | 'assisted' | 'autonomous' | 'shadow';

export interface SwarmDecision {
  id: string;
  decision_id?: string;
  timestamp: string;
  created_at_ms?: number;
  autonomyLevel: SwarmAutonomyLevel;
  decision: string;
  action_proposed?: string;
  confidence: number;
  explanation?: {
    summary?: string;
    details?: string;
    reasoning?: string;
  };
  pending_approval?: boolean;
  was_executed?: boolean;
  approved?: boolean;
  device_id?: string;
  tenant_id?: string;
}

export interface SwarmDecisionHistory {
  decisions: SwarmDecision[];
  total: number;
  limit: number;
  offset: number;
}

export interface SwarmAutonomyState {
  level: SwarmAutonomyLevel;
  last_updated: string;
  confidence_threshold: number;
}

export interface SwarmError {
  error: string;
  status: number;
  details?: string;
}
