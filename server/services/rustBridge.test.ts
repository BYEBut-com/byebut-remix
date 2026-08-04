/**
 * Integration test for Rust Sidecar Bridge
 * 
 * This test verifies that the Node.js backend can communicate with the Rust sidecar.
 * Run with: npm test -- rustBridge.test.ts
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { RustSidecarBridge } from './rustBridge.js';

describe('RustSidecarBridge Integration', () => {
  const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://localhost:8080';
  let bridge: RustSidecarBridge;

  beforeAll(() => {
    bridge = new RustSidecarBridge(RUST_SIDECAR_URL, {
      timeout: 3000,
      metricsEnabled: true,
    });
  });

  describe('Health Check', () => {
    it('should successfully ping the Rust sidecar', async () => {
      const health = await bridge.healthCheck();
      
      expect(health).toBeDefined();
      expect(health.status).toBe('ok');
      expect(health.service).toBe('blind-relay');
    });

    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.healthCheck()).rejects.toThrow();
    });
  });

  describe('Swarm Status', () => {
    it('should get swarm status for a tenant', async () => {
      const status = await bridge.getSwarmStatus('test_family');
      
      expect(status).toBeDefined();
      expect(status.tenant_id).toBe('test_family');
      expect(status.agents).toBeInstanceOf(Array);
      expect(status.agents.length).toBeGreaterThan(0);
    });

    it('should include correlation ID in logs', async () => {
      const consoleSpy = vi.spyOn(console, 'log');
      
      await bridge.getSwarmStatus('test_family');
      
      // Verify correlation ID was logged
      const logCalls = consoleSpy.mock.calls;
      const correlationLog = logCalls.find(call => 
        call[0] && typeof call[0] === 'string' && call[0].includes('RustBridge:corr-')
      );
      
      expect(correlationLog).toBeDefined();
      consoleSpy.mockRestore();
    });
  });

  describe('Swarm Decisions', () => {
    it('should get swarm decisions', async () => {
      const decisions = await bridge.getSwarmDecisions('test_family');
      
      expect(decisions).toBeDefined();
      expect(decisions.tenant_id).toBe('test_family');
      expect(decisions.decisions).toBeInstanceOf(Array);
    });
  });

  describe('Swarm Autonomy', () => {
    it('should get current autonomy level', async () => {
      const autonomy = await bridge.getSwarmAutonomy('test_family');
      
      expect(autonomy).toBeDefined();
      expect(autonomy.tenant_id).toBe('test_family');
      expect(autonomy.level).toBeDefined();
    });

    it('should set autonomy level', async () => {
      const result = await bridge.setSwarmAutonomy('test_family', 'assisted');
      
      expect(result).toBeDefined();
      expect(result.tenant_id).toBe('test_family');
      expect(result.level).toBe('assisted');
    });
  });

  describe('Swarm Dispatch', () => {
    it('should dispatch events to swarm and produce decisions', async () => {
      const event = {
        event_type: 'curfew_check',
        device_id: 'device_123',
        action: 'parent_pause',
        timestamp: Date.now(),
      };

      const result = await bridge.dispatchSwarmEvent('test_family', event);
      
      expect(result).toBeDefined();
      expect(result.tenant_id).toBe('test_family');
      expect(result.status).toBe('dispatched');
      expect(result.decisions).toBeInstanceOf(Array);
    });
  });

  describe('Decision Feedback', () => {
    it('should approve a decision', async () => {
      const result = await bridge.approveSwarmDecision('test_family', 'test-decision-id');
      
      expect(result).toBeDefined();
      expect(result.status).toBe('approved');
    });

    it('should submit feedback for a decision', async () => {
      const result = await bridge.submitSwarmDecisionFeedback('test_family', 'test-decision-id', 5, 'Great decision');
      
      expect(result).toBeDefined();
      expect(result.status).toBe('feedback_recorded');
      expect(result.rating).toBe(5);
    });
  });

  describe('Metrics', () => {
    it('should track request metrics', async () => {
      bridge.resetMetrics();
      
      // Make a few requests
      await bridge.getSwarmStatus('test_family');
      await bridge.getSwarmDecisions('test_family');
      
      const metrics = bridge.getMetrics();
      
      expect(metrics.totalRequests).toBeGreaterThan(0);
      expect(metrics.successfulRequests).toBeGreaterThan(0);
      expect(metrics.averageLatencyMs).toBeGreaterThan(0);
    });
  });

  describe('Error Handling', () => {
    it('should handle timeout gracefully', async () => {
      const slowBridge = new RustSidecarBridge(RUST_SIDECAR_URL, {
        timeout: 1, // 1ms timeout - will fail
      });

      await expect(slowBridge.getSwarmStatus('test_family')).rejects.toThrow();
    });
  });
});
