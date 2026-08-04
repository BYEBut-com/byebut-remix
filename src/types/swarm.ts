export interface SwarmDecisionExplanation {
  summary: string;
  reasoning_steps: string[];
  threshold_used: number;
  threshold_source: string;
  autonomy_mode: string;
  requires_approval: boolean;
}

export interface SwarmDecision {
  decision_id: string;
  tenant_id: string;
  agent_role: string;
  action_proposed: string;
  rationale: string;
  confidence: number;
  explanation?: SwarmDecisionExplanation;
  autonomy_level: string;
  was_executed: boolean;
  pending_approval: boolean;
  requires_user_approval: boolean;
  approved: boolean;
  created_at_ms: number;
}

export type SwarmAutonomyLevel = 'off' | 'shadow' | 'assisted' | 'full';
