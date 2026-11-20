/**
 * AutoRouter Service
 *
 * Service for routing tasks to optimal agents using NEXUS with feedback loop
 */

import { RustSidecarBridge } from './rustBridge.js';
import type {
  TaskRoutingDecision,
  ExecutionFeedback,
  QueuedTask,
  NexusMeshReport,
  AgentPerformanceMetrics,
  FeedbackLoopStats,
  CoordinatorStats,
  AutoRouterStatus,
  AutoRouterMetrics,
} from '../types/swarmIntelligence.js';

export class AutoRouterService {
  private rustBridge: RustSidecarBridge;
  private startTime: number;

  constructor() {
    this.rustBridge = new RustSidecarBridge();
    this.startTime = Date.now();
  }

  /**
   * Route a task to the optimal agent
   */
  async routeTask(taskId: string, capability: string): Promise<TaskRoutingDecision | null> {
    try {
      const result = await this.rustBridge.proxyRequest('POST', '/api/v1/predictions/nexus/route', {
        task_id: taskId,
        required_capability: capability,
      });

      return result as TaskRoutingDecision;
    } catch (error) {
      console.error('AutoRouter: Failed to route task', error);
      return null;
    }
  }

  /**
   * Get current mesh status
   */
  async getMeshStatus(): Promise<NexusMeshReport | null> {
    try {
      const result = await this.rustBridge.proxyRequest('GET', '/api/v1/predictions/nexus/mesh');

      return result as NexusMeshReport;
    } catch (error) {
      console.error('AutoRouter: Failed to get mesh status', error);
      return null;
    }
  }

  /**
   * Record execution feedback
   */
  async recordFeedback(feedback: ExecutionFeedback): Promise<boolean> {
    try {
      // This would call a new endpoint in rust-sidecar
      // For now, we'll use the prediction sidecar's feedback endpoint
      await this.rustBridge.proxyRequest('POST', '/api/v1/predictions/feedback', feedback);

      return true;
    } catch (error) {
      console.error('AutoRouter: Failed to record feedback', error);
      return false;
    }
  }

  /**
   * Apply learning loop and get adjustments
   */
  async applyLearning(): Promise<Record<string, number>> {
    try {
      // This would call a new endpoint in rust-sidecar
      // For now, return empty object
      return {};
    } catch (error) {
      console.error('AutoRouter: Failed to apply learning', error);
      return {};
    }
  }

  /**
   * Get agent performance metrics
   */
  async getAgentMetrics(agentId?: string): Promise<AgentPerformanceMetrics[]> {
    try {
      const meshStatus = await this.getMeshStatus();
      if (!meshStatus) return [];

      // Mesh heartbeat latency is not agent execution latency. Until this
      // legacy service reads the event-bus capacity endpoint, report the
      // registered nodes without fabricating task counts or success rates.
      return meshStatus.active_nodes
        .filter((node) => !agentId || node.agent_id === agentId)
        .map((node) => ({
          agent_id: node.agent_id,
          total_tasks: 0,
          successful_tasks: 0,
          failed_tasks: 0,
          avg_execution_time_ms: null,
          success_rate: null,
          last_updated_ms: node.last_heartbeat_epoch_ms,
          metrics_status: 'registered_no_data' as const,
        }));
    } catch (error) {
      console.error('AutoRouter: Failed to get agent metrics', error);
      return [];
    }
  }

  /**
   * Get AutoRouter status
   */
  async getStatus(): Promise<AutoRouterStatus> {
    const meshStatus = await this.getMeshStatus();

    return {
      status: meshStatus ? 'healthy' : 'degraded',
      total_agents: meshStatus?.total_agents || 0,
      queued_tasks: meshStatus?.coordinator_stats.queued_tasks || 0,
      pending_approvals: meshStatus?.coordinator_stats.pending_approvals || 0,
      active_conflicts: meshStatus?.coordinator_stats.active_conflicts || 0,
      uptime_ms: Date.now() - this.startTime,
    };
  }

  /**
   * Get AutoRouter metrics
   */
  async getMetrics(): Promise<AutoRouterMetrics> {
    const meshStatus = await this.getMeshStatus();

    return {
      total_routed: meshStatus?.feedback_stats.total_decisions || 0,
      successful_routes: meshStatus?.feedback_stats.successful_feedback || 0,
      failed_routes:
        (meshStatus?.feedback_stats.total_feedback || 0) -
        (meshStatus?.feedback_stats.successful_feedback || 0),
      avg_routing_latency_ms: 0, // Would be tracked internally
      feedback_received: meshStatus?.feedback_stats.total_feedback || 0,
      learning_adjustments: 0, // Would be tracked internally
    };
  }

  /**
   * Enqueue a task with priority
   */
  async enqueueTask(task: QueuedTask): Promise<boolean> {
    try {
      // This would call a new endpoint in rust-sidecar
      // For now, return true
      return true;
    } catch (error) {
      console.error('AutoRouter: Failed to enqueue task', error);
      return false;
    }
  }

  /**
   * Get pending approvals
   */
  async getPendingApprovals(): Promise<Record<string, QueuedTask>> {
    try {
      // This would call a new endpoint in rust-sidecar
      // For now, return empty object
      return {};
    } catch (error) {
      console.error('AutoRouter: Failed to get pending approvals', error);
      return {};
    }
  }

  /**
   * Approve a pending task
   */
  async approveTask(approvalId: string): Promise<QueuedTask | null> {
    try {
      // This would call a new endpoint in rust-sidecar
      // For now, return null
      return null;
    } catch (error) {
      console.error('AutoRouter: Failed to approve task', error);
      return null;
    }
  }

  /**
   * Reject a pending task
   */
  async rejectTask(approvalId: string): Promise<boolean> {
    try {
      // This would call a new endpoint in rust-sidecar
      // For now, return true
      return true;
    } catch (error) {
      console.error('AutoRouter: Failed to reject task', error);
      return false;
    }
  }
}
