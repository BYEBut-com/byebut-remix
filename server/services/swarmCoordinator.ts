/**
 * Swarm Coordinator Service
 *
 * Coordinates between AI Orchestrator, Extraordinary Orchestrator, and Swarm Orchestrator
 * with semi-autonomous decision making and approval queue
 */

import { RustSidecarBridge } from './rustBridge.js';
import type {
  QueuedTask,
  ExecutionFeedback,
  AgentPerformanceMetrics,
  CoordinatorStats,
} from '../types/swarmIntelligence.js';
import { randomUUID } from 'crypto';

export type OrchestratorType = 'ai' | 'extraordinary' | 'swarm';

export interface OrchestratorStatus {
  type: OrchestratorType;
  status: 'healthy' | 'degraded' | 'offline';
  last_heartbeat_ms: number;
  active_tasks: number;
}

export interface CoordinationDecision {
  decision_id: string;
  orchestrator: OrchestratorType;
  task_id: string;
  action: string;
  confidence: number;
  requires_approval: boolean;
  created_at_ms: number;
}

export class SwarmCoordinator {
  private rustBridge: RustSidecarBridge;
  private orchestratorStatuses: Map<OrchestratorType, OrchestratorStatus>;
  private coordinationHistory: CoordinationDecision[];
  private startTime: number;

  constructor() {
    this.rustBridge = new RustSidecarBridge();
    this.orchestratorStatuses = new Map();
    this.coordinationHistory = [];
    this.startTime = Date.now();

    // Initialize orchestrator statuses
    this.orchestratorStatuses.set('ai', {
      type: 'ai',
      status: 'healthy',
      last_heartbeat_ms: Date.now(),
      active_tasks: 0,
    });
    this.orchestratorStatuses.set('extraordinary', {
      type: 'extraordinary',
      status: 'healthy',
      last_heartbeat_ms: Date.now(),
      active_tasks: 0,
    });
    this.orchestratorStatuses.set('swarm', {
      type: 'swarm',
      status: 'healthy',
      last_heartbeat_ms: Date.now(),
      active_tasks: 0,
    });
  }

  /**
   * Get status of all orchestrators
   */
  getOrchestratorStatuses(): OrchestratorStatus[] {
    return Array.from(this.orchestratorStatuses.values());
  }

  /**
   * Update orchestrator status
   */
  updateOrchestratorStatus(
    type: OrchestratorType,
    status: 'healthy' | 'degraded' | 'offline',
    activeTasks: number
  ): void {
    const current = this.orchestratorStatuses.get(type);
    if (current) {
      current.status = status;
      current.last_heartbeat_ms = Date.now();
      current.active_tasks = activeTasks;
    }
  }

  /**
   * Coordinate a task across orchestrators
   */
  async coordinateTask(task: QueuedTask): Promise<CoordinationDecision> {
    // For now, simple routing based on capability
    let orchestrator: OrchestratorType;
    let requires_approval = false;

    // Map capabilities to orchestrators
    if (task.capability.includes('prediction') || task.capability.includes('ml')) {
      orchestrator = 'ai';
    } else if (task.capability.includes('autonomous') || task.capability.includes('self_healing')) {
      orchestrator = 'extraordinary';
    } else {
      orchestrator = 'swarm';
    }

    // High priority or critical tasks require approval
    if (task.priority === 3 || task.requires_approval) {
      requires_approval = true;
    }

    const decision: CoordinationDecision = {
      decision_id: `coord_${Date.now()}_${randomUUID().replace(/-/g, '').slice(0, 9)}`,
      orchestrator,
      task_id: task.task_id,
      action: 'execute',
      confidence: 0.85, // Default confidence
      requires_approval,
      created_at_ms: Date.now(),
    };

    this.coordinationHistory.push(decision);

    // Limit history to 1000 decisions
    if (this.coordinationHistory.length > 1000) {
      this.coordinationHistory.shift();
    }

    return decision;
  }

  /**
   * Record feedback from orchestrator execution
   */
  async recordFeedback(feedback: ExecutionFeedback): Promise<void> {
    // This would be sent to the appropriate orchestrator
    // For now, we just log it
    console.log(
      `[SwarmCoordinator] Feedback received: ${feedback.task_id} - ${feedback.success ? 'SUCCESS' : 'FAILURE'}`
    );
  }

  /**
   * Get coordination history
   */
  getCoordinationHistory(limit: number = 50): CoordinationDecision[] {
    const len = this.coordinationHistory.length;
    if (len <= limit) {
      return this.coordinationHistory;
    }
    return this.coordinationHistory.slice(len - limit);
  }

  /**
   * Get coordinator stats
   */
  getCoordinatorStats(): CoordinatorStats {
    const totalFeedback = this.coordinationHistory.length;
    const successfulFeedback = this.coordinationHistory.filter((d) => !d.requires_approval).length;

    return {
      queued_tasks: 0, // Would come from actual queue
      active_conflicts: 0, // Would come from conflict detection
      pending_approvals: this.coordinationHistory.filter((d) => d.requires_approval).length,
      total_feedback: totalFeedback,
      successful_feedback: successfulFeedback,
      active_agents: this.orchestratorStatuses.size,
    };
  }

  /**
   * Check if any orchestrator is offline
   */
  hasOfflineOrchestrator(): boolean {
    return Array.from(this.orchestratorStatuses.values()).some(
      (status) => status.status === 'offline'
    );
  }

  /**
   * Get healthy orchestrators
   */
  getHealthyOrchestrators(): OrchestratorType[] {
    return Array.from(this.orchestratorStatuses.entries())
      .filter(([_, status]) => status.status === 'healthy')
      .map(([type, _]) => type);
  }

  /**
   * Get uptime in milliseconds
   */
  getUptimeMs(): number {
    return Date.now() - this.startTime;
  }
}
