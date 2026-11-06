/**
 * Approval Queue Service Tests
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ApprovalQueue } from './approvalQueue.js';
import type { QueuedTask } from '../types/swarmIntelligence.js';

describe('ApprovalQueue', () => {
  let queue: ApprovalQueue;

  beforeEach(() => {
    queue = new ApprovalQueue();
  });

  it('should request approval for a task', () => {
    const task: QueuedTask = {
      task_id: 'test_task',
      capability: 'test',
      priority: 1,
      urgency_score: 0.5,
      requires_approval: true,
      created_at_ms: Date.now(),
    };

    const approvalId = queue.requestApproval(task, 'ai');

    expect(approvalId).toBeDefined();
    expect(approvalId).toMatch(/^approval_/);
  });

  it('should get pending approvals', () => {
    const task: QueuedTask = {
      task_id: 'test_task',
      capability: 'test',
      priority: 1,
      urgency_score: 0.5,
      requires_approval: true,
      created_at_ms: Date.now(),
    };

    queue.requestApproval(task, 'ai');
    const pending = queue.getPendingApprovals();

    expect(pending).toHaveLength(1);
    expect(pending[0].status).toBe('pending');
  });

  it('should approve a pending request', () => {
    const task: QueuedTask = {
      task_id: 'test_task',
      capability: 'test',
      priority: 1,
      urgency_score: 0.5,
      requires_approval: true,
      created_at_ms: Date.now(),
    };

    const approvalId = queue.requestApproval(task, 'ai');
    const approved = queue.approve(approvalId, 'user_123');

    expect(approved).not.toBeNull();
    expect(approved?.status).toBe('approved');
    expect(approved?.reviewer).toBe('user_123');
  });

  it('should reject a pending request', () => {
    const task: QueuedTask = {
      task_id: 'test_task',
      capability: 'test',
      priority: 1,
      urgency_score: 0.5,
      requires_approval: true,
      created_at_ms: Date.now(),
    };

    const approvalId = queue.requestApproval(task, 'ai');
    const rejected = queue.reject(approvalId, 'user_123', 'Not appropriate');

    expect(rejected).not.toBeNull();
    expect(rejected?.status).toBe('rejected');
    expect(rejected?.rejection_reason).toBe('Not appropriate');
  });

  it('should return null for non-existent approval', () => {
    const approved = queue.approve('non_existent', 'user_123');
    expect(approved).toBeNull();
  });

  it('should track approval history', () => {
    const task: QueuedTask = {
      task_id: 'test_task',
      capability: 'test',
      priority: 1,
      urgency_score: 0.5,
      requires_approval: true,
      created_at_ms: Date.now(),
    };

    const approvalId = queue.requestApproval(task, 'ai');
    queue.approve(approvalId, 'user_123');

    const history = queue.getHistory();
    expect(history).toHaveLength(1);
    expect(history[0].status).toBe('approved');
  });

  it('should cleanup expired approvals', () => {
    const task: QueuedTask = {
      task_id: 'test_task',
      capability: 'test',
      priority: 1,
      urgency_score: 0.5,
      requires_approval: true,
      created_at_ms: Date.now() - 10 * 60 * 1000, // 10 minutes ago
    };

    // Manually set expires_at_ms to be in the past
    queue.requestApproval(task, 'ai');
    const pending = queue.getPendingApprovals();
    (pending[0] as any).expires_at_ms = Date.now() - 1000;

    const cleaned = queue.cleanupExpired();
    expect(cleaned).toBeGreaterThan(0);
  });

  it('should get queue statistics', () => {
    const task: QueuedTask = {
      task_id: 'test_task',
      capability: 'test',
      priority: 1,
      urgency_score: 0.5,
      requires_approval: true,
      created_at_ms: Date.now(),
    };

    queue.requestApproval(task, 'ai');
    const stats = queue.getStats();

    expect(stats.pending).toBe(1);
    expect(stats.total).toBe(0); // No history yet
  });
});
