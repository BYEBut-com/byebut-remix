/**
 * Swarm Coordinator Service Tests
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { SwarmCoordinator } from './swarmCoordinator.js';
import type { QueuedTask } from '../types/swarmIntelligence.js';

describe('SwarmCoordinator', () => {
  let coordinator: SwarmCoordinator;

  beforeEach(() => {
    coordinator = new SwarmCoordinator();
  });

  it('should initialize with 3 orchestrators', () => {
    const statuses = coordinator.getOrchestratorStatuses();
    expect(statuses).toHaveLength(3);
  });

  it('should route prediction tasks to AI orchestrator', async () => {
    const task: QueuedTask = {
      task_id: 'test_task',
      capability: 'prediction',
      priority: 1,
      urgency_score: 0.5,
      requires_approval: false,
      created_at_ms: Date.now(),
    };

    const decision = await coordinator.coordinateTask(task);
    expect(decision.orchestrator).toBe('ai');
  });

  it('should route autonomous tasks to Extraordinary orchestrator', async () => {
    const task: QueuedTask = {
      task_id: 'test_task',
      capability: 'autonomous',
      priority: 1,
      urgency_score: 0.5,
      requires_approval: false,
      created_at_ms: Date.now(),
    };

    const decision = await coordinator.coordinateTask(task);
    expect(decision.orchestrator).toBe('extraordinary');
  });

  it('should require approval for critical tasks', async () => {
    const task: QueuedTask = {
      task_id: 'test_task',
      capability: 'test',
      priority: 3, // Critical
      urgency_score: 0.9,
      requires_approval: false,
      created_at_ms: Date.now(),
    };

    const decision = await coordinator.coordinateTask(task);
    expect(decision.requires_approval).toBe(true);
  });

  it('should track coordination history', async () => {
    const task: QueuedTask = {
      task_id: 'test_task',
      capability: 'test',
      priority: 1,
      urgency_score: 0.5,
      requires_approval: false,
      created_at_ms: Date.now(),
    };

    await coordinator.coordinateTask(task);
    const history = coordinator.getCoordinationHistory();

    expect(history).toHaveLength(1);
    expect(history[0].task_id).toBe('test_task');
  });

  it('should update orchestrator status', () => {
    coordinator.updateOrchestratorStatus('ai', 'degraded', 5);

    const statuses = coordinator.getOrchestratorStatuses();
    const aiStatus = statuses.find((s) => s.type === 'ai');

    expect(aiStatus?.status).toBe('degraded');
    expect(aiStatus?.active_tasks).toBe(5);
  });

  it('should detect offline orchestrators', () => {
    coordinator.updateOrchestratorStatus('ai', 'offline', 0);

    expect(coordinator.hasOfflineOrchestrator()).toBe(true);
  });

  it('should return healthy orchestrators', () => {
    coordinator.updateOrchestratorStatus('ai', 'degraded', 0);
    coordinator.updateOrchestratorStatus('extraordinary', 'offline', 0);

    const healthy = coordinator.getHealthyOrchestrators();

    expect(healthy).toHaveLength(1);
    expect(healthy[0]).toBe('swarm');
  });
});
