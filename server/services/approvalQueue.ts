/**
 * Approval Queue Service
 *
 * Manages pending approvals for semi-autonomous decisions
 */

import type { QueuedTask } from '../types/swarmIntelligence.js';
import { randomInt, randomUUID } from 'crypto';

export interface ApprovalRequest {
  approval_id: string;
  task: QueuedTask;
  orchestrator: string;
  created_at_ms: number;
  expires_at_ms: number;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  reviewer?: string;
  reviewed_at_ms?: number;
  rejection_reason?: string;
}

export class ApprovalQueue {
  private pendingApprovals: Map<string, ApprovalRequest>;
  private history: ApprovalRequest[];
  private readonly approvalTimeoutMs: number = 5 * 60 * 1000; // 5 minutes

  constructor() {
    this.pendingApprovals = new Map();
    this.history = [];
  }

  /**
   * Add task to approval queue
   */
  requestApproval(task: QueuedTask, orchestrator: string): string {
    const approval_id = `approval_${Date.now()}_${randomUUID().replace(/-/g, '').slice(0, 9)}`;
    const now = Date.now();

    const request: ApprovalRequest = {
      approval_id,
      task,
      orchestrator,
      created_at_ms: now,
      expires_at_ms: now + this.approvalTimeoutMs,
      status: 'pending',
    };

    this.pendingApprovals.set(approval_id, request);

    return approval_id;
  }

  /**
   * Approve a pending request
   */
  approve(approval_id: string, reviewer: string): ApprovalRequest | null {
    const request = this.pendingApprovals.get(approval_id);

    if (!request || request.status !== 'pending') {
      return null;
    }

    request.status = 'approved';
    request.reviewer = reviewer;
    request.reviewed_at_ms = Date.now();

    this.history.push({ ...request });
    this.pendingApprovals.delete(approval_id);

    return request;
  }

  /**
   * Reject a pending request
   */
  reject(approval_id: string, reviewer: string, reason?: string): ApprovalRequest | null {
    const request = this.pendingApprovals.get(approval_id);

    if (!request || request.status !== 'pending') {
      return null;
    }

    request.status = 'rejected';
    request.reviewer = reviewer;
    request.reviewed_at_ms = Date.now();
    request.rejection_reason = reason;

    this.history.push({ ...request });
    this.pendingApprovals.delete(approval_id);

    return request;
  }

  /**
   * Get pending approvals
   */
  getPendingApprovals(): ApprovalRequest[] {
    return Array.from(this.pendingApprovals.values());
  }

  /**
   * Get approval by ID
   */
  getApproval(approval_id: string): ApprovalRequest | null {
    const pending = this.pendingApprovals.get(approval_id);
    if (pending) return pending;

    const history = this.history.find((a) => a.approval_id === approval_id);
    return history || null;
  }

  /**
   * Clean up expired approvals
   */
  cleanupExpired(): number {
    const now = Date.now();
    let cleaned = 0;

    Array.from(this.pendingApprovals.entries()).forEach(([id, request]) => {
      if (request.expires_at_ms < now) {
        request.status = 'expired';
        this.history.push({ ...request });
        this.pendingApprovals.delete(id);
        cleaned++;
      }
    });

    return cleaned;
  }

  /**
   * Get approval history
   */
  getHistory(limit: number = 50): ApprovalRequest[] {
    const len = this.history.length;
    if (len <= limit) {
      return this.history;
    }
    return this.history.slice(len - limit);
  }

  /**
   * Get queue statistics
   */
  getStats() {
    return {
      pending: this.pendingApprovals.size,
      approved: this.history.filter((a) => a.status === 'approved').length,
      rejected: this.history.filter((a) => a.status === 'rejected').length,
      expired: this.history.filter((a) => a.status === 'expired').length,
      total: this.history.length,
    };
  }
}
