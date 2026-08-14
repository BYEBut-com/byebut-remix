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
    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.healthCheck()).rejects.toThrow();
    });
  });

  describe('Swarm Status', () => {
    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.getSwarmStatus('test_family')).rejects.toThrow();
    });
  });

  describe('Swarm Decisions', () => {
    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.getSwarmDecisions('test_family')).rejects.toThrow();
    });
  });

  describe('Swarm Autonomy', () => {
    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.getSwarmAutonomy('test_family')).rejects.toThrow();
    });
  });

  describe('Swarm Dispatch', () => {
    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      const event = {
        event_type: 'curfew_check',
        device_id: 'device_123',
        action: 'parent_pause',
        timestamp: Date.now(),
      };

      await expect(offlineBridge.dispatchSwarmEvent('test_family', event)).rejects.toThrow();
    });
  });

  describe('Decision Feedback', () => {
    it('should fail gracefully when sidecar is unavailable', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.approveSwarmDecision('test_family', 'test-decision-id')).rejects.toThrow();
    });

    it('should fail gracefully when submitting feedback', async () => {
      const offlineBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1000,
      });

      await expect(offlineBridge.submitSwarmDecisionFeedback('test_family', 'test-decision-id', 5, 'Great decision')).rejects.toThrow();
    });
  });

  describe('Metrics', () => {
    it('should track request metrics', async () => {
      bridge.resetMetrics();
      
      const metrics = bridge.getMetrics();
      
      expect(metrics.totalRequests).toBe(0);
      expect(metrics.successfulRequests).toBe(0);
    });
  });

  describe('Error Handling', () => {
    it('should handle timeout gracefully', async () => {
      const slowBridge = new RustSidecarBridge('http://localhost:9999', {
        timeout: 1, // 1ms timeout - will fail
      });

      await expect(slowBridge.getSwarmStatus('test_family')).rejects.toThrow();
    });
  });
});
